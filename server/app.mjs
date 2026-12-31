import express from 'express';
import { gzipSync } from 'node:zlib';
import { mkdir, writeFile, readFile, readdir, stat, unlink } from 'node:fs/promises';
import { existsSync, mkdirSync, appendFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { checkAnswer, checkArtist } from '../public/js/answer.mjs';
import { promisify } from 'node:util';
import { detectPlaylistUrl } from './playlist.mjs';
import { normGenre } from './genres.mjs';
import { normalizeTitle, normalizeArtist } from './pool.mjs';

const PUBLIC_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const SAFE_ID = /^[a-z0-9_-]+$/i;

export function createApp({ dataDir, songs, previewService }) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '32kb' }));

  // ---- jurnal de evenimente (JSONL, o linie per cerere API relevantă) ----
  const logsDir = path.join(dataDir, 'logs');
  const logEvent = (ev, d = {}) => {
    try {
      mkdirSync(logsDir, { recursive: true });
      const day = new Date().toISOString().slice(0, 10);
      appendFileSync(path.join(logsDir, `events-${day}.jsonl`), JSON.stringify({ ts: new Date().toISOString(), ev, ...d }) + '\n');
    } catch {}
  };
  app.use('/api', (req, res, next) => {
    const p = req.path || '';
    if (!(p.startsWith('/room') || p.startsWith('/spotify') || p.startsWith('/playlist/spotify'))) return next();
    const t0 = Date.now();
    res.on('finish', () => {
      const b = req.body && typeof req.body === 'object' ? req.body : {};
      const extra = {};
      if (Array.isArray(b.timeline)) extra.tl = b.timeline.map((x) => Number(x?.year) || 0).join(',');
      if (b.songId) { const ss = findSong(b.songId); if (ss) extra.year = ss.year; }
      for (const k of ['name', 'guess', 'phase', 'colour', 'answering', 'songId', 'team', 'correct', 'placed', 'url', 'key', 'slot']) {
        if (b[k] !== undefined) extra[k] = typeof b[k] === 'string' ? b[k].slice(0, 80) : b[k];
      }
      logEvent('api', {
        m: req.method, p, st: res.statusCode, ms: Date.now() - t0,
        ip: String(req.ip || '').replace(/\.\d+$/, '.x'),
        ua: String(req.headers['user-agent'] || '').slice(0, 80),
        ...extra,
      });
    });
    next();
  });
  let currentSongs = songs;
  let byId = new Map();
  // piese din playlisturi Spotify „per joc" (nu intră în biblioteca permanentă)
  const sessionById = new Map();
  const findSong = (id) => byId.get(id) ?? sessionById.get(id);
  let catalogBody = '';
  let catalogGz = Buffer.alloc(0);

  const rebuildCatalog = () => {
    byId = new Map(currentSongs.map((s) => [s.id, s]));
    catalogBody = JSON.stringify({
      count: currentSongs.length,
      songs: currentSongs.map(({ id, title, artist, year, group, art, source, genre }) => ({ id, title, artist, year, group, art, source, genre })),
    });
    catalogGz = gzipSync(Buffer.from(catalogBody));
  };
  rebuildCatalog();

  // reîncărcare la cald a pool-ului (pool.json rescris pe host)
  app.locals.reloadPool = (nextSongs) => {
    currentSongs = nextSongs;
    rebuildCatalog();
  };

  app.get('/api/config', (req, res) => {
    res.json({ publicUrl: process.env.FLYMIC_PUBLIC_URL || null });
  });

  app.get('/api/health', (req, res) => {
    res.json({ ok: true, songs: currentSongs.length });
  });

  app.get('/api/catalog', (req, res) => {
    res.set('Cache-Control', 'public, max-age=300');
    res.set('Vary', 'Accept-Encoding');
    if (String(req.headers['accept-encoding'] ?? '').includes('gzip')) {
      res.set('Content-Type', 'application/json; charset=utf-8');
      res.set('Content-Encoding', 'gzip');
      res.send(catalogGz);
    } else {
      res.type('application/json').send(catalogBody);
    }
  });

  // Încălzește preview-urile pentru piesele care vin (clientul trimite 4-8 id-uri).
  app.get('/api/warm', (req, res) => {
    const ids = String(req.query.ids ?? '').split(',').map((x) => x.trim()).filter((x) => SAFE_ID.test(x)).slice(0, 12);
    const list = ids.map((id) => findSong(id)).filter(Boolean);
    if (list.length) previewService.prefetch(list);
    res.json({ ok: true, warming: list.length });
  });

  app.get('/api/preview/:id', async (req, res) => {
    const { id } = req.params;
    if (!SAFE_ID.test(id)) return res.status(404).json({ error: 'unavailable' });
    const song = findSong(id);
    if (!song) return res.status(404).json({ error: 'unavailable' });
    try {
      const r = await previewService.resolve(song);
      if (!r?.available || !existsSync(r.file)) return res.status(404).json({ error: 'unavailable' });
      res.set('Content-Type', r.mime || 'audio/mpeg');
      res.set('Cache-Control', 'public, max-age=86400');
      res.sendFile(path.resolve(r.file));
      // prefetch în fundal pentru următoarele 3 piese (spec 7.2)
      const idx = currentSongs.findIndex((s) => s.id === song.id);
      const next3 = currentSongs.slice(idx + 1, idx + 4);
      if (next3.length) setTimeout(() => previewService.prefetch(next3), 50);
    } catch {
      res.status(404).json({ error: 'unavailable' });
    }
  });

  app.get('/api/art/:id', async (req, res) => {
    const { id } = req.params;
    if (!SAFE_ID.test(id)) return res.status(404).json({ error: 'noart' });
    const song = findSong(id);
    if (!song?.art) return res.status(404).json({ error: 'noart' });
    const dir = path.join(dataDir, 'art');
    const file = path.join(dir, `${id}.bin`);
    const meta = path.join(dir, `${id}.json`);
    try {
      // coperta se afișează la max 240px → cerem varianta de 500px (de ~4x mai puțin de descărcat)
      const artUrl = String(song.art).replace('/1000x1000-', '/500x500-').replace(/1000x1000bb\.jpg$/, '500x500bb.jpg');
      if (existsSync(file) && existsSync(meta)) {
        let m = null;
        try { m = JSON.parse(await readFile(meta, 'utf8')); } catch { m = null; }
        // cache vechi fără `src` (sau de la alt URL) → re-descarcă (prinde trecerea 1000px → 500px)
        if (m && m.src === artUrl) {
          res.set('Content-Type', m.mime || 'image/jpeg');
          res.set('Cache-Control', 'public, max-age=86400');
          return res.sendFile(path.resolve(file));
        }
      }
      const r = await fetch(artUrl, { signal: AbortSignal.timeout(5000) });
      if (!r.ok) return res.status(502).json({ error: 'art source' });
      const buf = Buffer.from(await r.arrayBuffer());
      const mime = (r.headers.get('content-type') || 'image/jpeg').split(';')[0].trim();
      await mkdir(dir, { recursive: true });
      await writeFile(file, buf);
      await writeFile(meta, JSON.stringify({ mime, src: artUrl }));
      res.set('Content-Type', mime);
      res.set('Cache-Control', 'public, max-age=86400');
      res.sendFile(path.resolve(file));
    } catch {
      res.status(502).json({ error: 'art fetch' });
    }
  });

  // poză de artist/trupă (Deezer search → picture_medium), cache pe disc în dataDir/artist-art
  const normArtist = (s) => String(s ?? '').toLowerCase().normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').replace(/[şș]/g, 's').replace(/[ţț]/g, 't')
    .replace(/[^a-z0-9]+/g, ' ').trim();
  const ARTIST_NONE_TTL = 30 * 24 * 3600 * 1000; // cache negativ expiră după 30 zile
  const ARTIST_CACHE_MAX = 4000;
  const artistInflight = new Map();
  const artistReqLog = new Map();

  const artistRateOk = (ip) => {
    const now = Date.now();
    const arr = (artistReqLog.get(ip) || []).filter((t) => now - t < 60000);
    if (arr.length >= 240) { artistReqLog.set(ip, arr); return false; }
    arr.push(now);
    artistReqLog.set(ip, arr);
    if (artistReqLog.size > 2000) artistReqLog.clear();
    return true;
  };

  const pruneArtistCache = async (dir) => {
    try {
      const names = await readdir(dir);
      if (names.length <= ARTIST_CACHE_MAX) return;
      const st = await Promise.all(names.map(async (n) => ({ n, t: (await stat(path.join(dir, n))).mtimeMs })));
      st.sort((a, b) => a.t - b.t);
      for (const e of st.slice(0, st.length - Math.floor(ARTIST_CACHE_MAX * 0.75))) {
        await unlink(path.join(dir, e.n)).catch(() => {});
      }
    } catch {}
  };

  const resolveArtistArt = async ({ name, dir, file, meta }) => {
    const searchDeezer = async (q) => {
      const qs = new URLSearchParams({ q, limit: '5' });
      const r = await fetch(`https://api.deezer.com/search/artist?${qs}`, {
        signal: AbortSignal.timeout(6000), headers: { accept: 'application/json' },
      });
      if (!r.ok) throw new Error('deezer');
      const j = await r.json();
      // Deezer răspunde uneori 200 cu { error: { type: 'Quota limit exceeded' } } → NU cache negativ
      if (j?.error) throw new Error('deezer ' + (j.error.type || j.error.code || 'error'));
      return Array.isArray(j?.data) ? j.data : [];
    };
    const pickHit = (list, qx) => {
      const want = normArtist(qx);
      return list.find((a) => normArtist(a.name) === want)
        || list.find((a) => { const n = normArtist(a.name); return n && (n.includes(want) || want.includes(n)); })
        || list[0];
    };
    // numele de colaborare („X x Y", „X vs. Y", „X & Y") se caută și după primul artist
    const queries = [name];
    const lead = name.split(/\s+(?:x|×|vs\.?|&|feat\.?|ft\.?|with)\s+/i)[0].trim();
    if (normArtist(lead).length >= 2 && lead.toLowerCase() !== name.toLowerCase()) queries.push(lead);
    let hit = null;
    for (const qx of queries) {
      hit = pickHit(await searchDeezer(qx), qx);
      if (hit?.picture_medium || hit?.picture_big || hit?.picture_xl) break;
    }
    const pic = hit?.picture_medium || hit?.picture_big || hit?.picture_xl;
    await mkdir(dir, { recursive: true });
    if (!pic) {
      await writeFile(meta, JSON.stringify({ none: true, at: Date.now() }));
      return { none: true };
    }
    const img = await fetch(pic, { signal: AbortSignal.timeout(8000) });
    if (!img.ok) throw new Error('art source');
    const buf = Buffer.from(await img.arrayBuffer());
    const mime = (img.headers.get('content-type') || 'image/jpeg').split(';')[0].trim();
    await writeFile(file, buf);
    await writeFile(meta, JSON.stringify({ mime, name: hit.name, deezerId: hit.id, at: Date.now() }));
    pruneArtistCache(dir).catch(() => {});
    return { mime };
  };

  app.get('/api/artist-art', async (req, res) => {
    const name = String(req.query.name || '').trim().replace(/\s+/g, ' ').slice(0, 120);
    const norm = normArtist(name);
    if (norm.length < 2) return res.status(400).json({ error: 'name' });
    const ip = req.ip || req.socket?.remoteAddress || '?';
    if (!artistRateOk(ip)) return res.status(429).json({ error: 'rate' });
    const key = createHash('sha1').update(norm).digest('hex');
    const dir = path.join(dataDir, 'artist-art');
    const file = path.join(dir, `${key}.bin`);
    const meta = path.join(dir, `${key}.json`);
    const serve = (mime) => {
      res.set('Content-Type', mime || 'image/jpeg');
      res.set('Cache-Control', 'public, max-age=604800');
      return res.sendFile(path.resolve(file));
    };
    try {
      let m = null;
      if (existsSync(meta)) {
        try { m = JSON.parse(await readFile(meta, 'utf8')); } catch { m = null; }
      }
      if (m && !m.none && existsSync(file)) return serve(m.mime);
      if (m?.none && Date.now() - (m.at || 0) < ARTIST_NONE_TTL) return res.status(404).json({ error: 'noart' });
      if (!artistInflight.has(key)) {
        artistInflight.set(key, resolveArtistArt({ name, dir, file, meta }).finally(() => artistInflight.delete(key)));
      }
      const out = await artistInflight.get(key);
      if (out?.none) return res.status(404).json({ error: 'noart' });
      return serve(out?.mime);
    } catch {
      res.status(502).json({ error: 'art fetch' });
    }
  });

  // adaugă un playlist public Spotify în bibliotecă și reconstruiește pool-ul
  const run = promisify(execFile);
  app.post('/api/playlist/spotify', async (req, res) => {
    const url = String(req.body?.url || '').trim();
    if (detectPlaylistUrl(url) !== 'spotify') {
      return res.status(400).json({ error: 'Link invalid: trebuie open.spotify.com/playlist/...' });
    }
    try {
      const env = { ...process.env, FLYMIC_DATA_DIR: dataDir };
      const imp = await run('node', ['scripts/import-playlist.mjs', url, '--append', '--data', dataDir], {
        env, timeout: 300000, maxBuffer: 4e6,
      });
      const build = await run('node', ['scripts/build-pool.mjs', '--offline', '--data', dataDir], {
        env, timeout: 180000, maxBuffer: 4e6,
      });
      const added = Number((imp.stdout.match(/append: \+(\d+)/) || [])[1] || 0);
      const total = Number((imp.stdout.match(/total (\d+)\)/) || [])[1] || 0);
      const pool = Number((build.stdout.match(/pool: (\d+) piese/) || [])[1] || 0);
      res.json({ ok: true, added, total, pool });
    } catch (e) {
      res.status(500).json({ error: String(e.stderr || e.message || e).slice(0, 400) });
    }
  });

  // ---- playlist Spotify „per joc": salvat separat, NU adăugat în bibliotecă ----
  const spotifyDir = path.join(dataDir, 'spotify');
  // genul se ia la import din iTunes; pentru fișierele vechi (fără genre) sau căutări ratate
  // îl completăm din bibliotecă (titlu|artist, apoi genul dominant al artistului), fără să
  // suprascriem genurile existente (vezi pass-ul de mai jos pentru artistul din sesiune)
  const poolGenres = () => {
    const byKey = new Map(); const counts = new Map();
    for (const s of currentSongs) {
      if (!s.genre) continue;
      const a = normalizeArtist(s.artist);
      const k = `${normalizeTitle(s.title)}|${a}`;
      if (!byKey.has(k)) byKey.set(k, s.genre);
      const m = counts.get(a) ?? new Map();
      m.set(s.genre, (m.get(s.genre) ?? 0) + 1);
      counts.set(a, m);
    }
    const byArtist = new Map();
    for (const [a, m] of counts) {
      let best = null; let bestN = 0;
      for (const [g, n] of m) if (n > bestN) { best = g; bestN = n; }
      byArtist.set(a, best);
    }
    return { byKey, byArtist };
  };
  const registerSpotify = (arr) => {
    const idx = poolGenres();
    const songs = arr.map((x) => {
      const id = SAFE_ID.test(String(x.id || '')) ? x.id : 'sp-' + createHash('sha1').update(`${x.title}|${x.artist}`.toLowerCase()).digest('hex').slice(0, 10);
      const na = normalizeArtist(x.artist);
      const genre = normGenre(x.genre) ?? idx.byKey.get(`${normalizeTitle(x.title)}|${na}`) ?? idx.byArtist.get(na) ?? null;
      return {
        id, title: x.title, artist: x.artist, year: Number(x.year) || 0, group: !!x.group,
        art: x.art ?? null, deezerId: x.deezerId ?? null, isrc: x.isrc ?? null, genre, source: 'spotify',
      };
    });
    // doar genurile lipsă se completează din alte piese ale aceluiași artist din sesiune;
    // genurile existente NU se corectează (o sesiune are prea puține piese pentru un vot pe artist)
    const artGenres = new Map();
    for (const s of songs) {
      if (!s.genre) continue;
      const a = normalizeArtist(s.artist);
      const m = artGenres.get(a) ?? new Map();
      m.set(s.genre, (m.get(s.genre) ?? 0) + 1);
      artGenres.set(a, m);
    }
    for (const s of songs) {
      if (s.genre) continue;
      const m = artGenres.get(normalizeArtist(s.artist));
      if (!m) continue;
      let best = null; let bestN = 0;
      for (const [g, n] of m) if (n > bestN) { best = g; bestN = n; }
      if (best) s.genre = best;
    }
    for (const song of songs) sessionById.set(song.id, song);
    return songs;
  };
  app.post('/api/spotify/session', async (req, res) => {
    const url = String(req.body?.url || '').trim();
    if (detectPlaylistUrl(url) !== 'spotify') return res.status(400).json({ error: 'Link invalid: trebuie open.spotify.com/playlist/...' });
    const key = createHash('sha1').update(url).digest('hex').slice(0, 12);
    try {
      mkdirSync(spotifyDir, { recursive: true });
      const file = path.join(spotifyDir, `${key}.json`);
      const env = { ...process.env, FLYMIC_DATA_DIR: dataDir };
      await run('node', ['scripts/import-playlist.mjs', url, '--out', file, '--data', dataDir], { env, timeout: 300000, maxBuffer: 4e6 });
      const arr = JSON.parse(await readFile(file, 'utf8'));
      const songs = registerSpotify(arr);
      logEvent('spotify_session', { key, url: url.slice(0, 120), n: songs.length });
      res.json({ ok: true, key, count: songs.length, songs });
    } catch (e) {
      res.status(500).json({ error: String(e.stderr || e.message || e).slice(0, 400) });
    }
  });
  app.get('/api/spotify/:key', async (req, res) => {
    const key = String(req.params.key || '');
    if (!/^[a-f0-9]{12}$/.test(key)) return res.status(400).json({ error: 'key invalid' });
    try {
      const arr = JSON.parse(await readFile(path.join(spotifyDir, `${key}.json`), 'utf8'));
      const songs = registerSpotify(arr);
      res.json({ ok: true, key, count: songs.length, songs });
    } catch { res.status(404).json({ error: 'nu exista' }); }
  });

  // ---- cameră pentru jucători (fiecare își pune numele pe telefon, hostul face echipe random) ----
  const rooms = new Map();
  const BUZZ_DELAY = 3000;
const CHAL_MS = 30000;
const ROOM_TTL = 4 * 3600 * 1000;
  const mkCode = () => {
    let c;
    do c = Math.random().toString(36).slice(2, 6).toUpperCase(); while (rooms.has(c));
    return c;
  };
  const getRoom = (code) => {
    const k = String(code || '').toUpperCase();
    const r = rooms.get(k);
    if (!r) return null;
    if (Date.now() - r.at > ROOM_TTL) { rooms.delete(k); return null; }
    r.at = Date.now();   // TTL pe activitate, nu pe ultimul join
    return r;
  };
  const stateView = (r) => {
    if (!r.state) return null;
    const st = { ...r.state };
    if (st.phase === 'revealed' && st.songId) {
      const so = findSong(st.songId);
      if (so) st.song = { title: so.title, artist: so.artist, year: so.year };
    }
    return st;
  };
  const roomView = (r) => ({ players: r.players.map((p) => p.name), started: r.started, teams: r.teams, teamNames: r.teamNames ?? null, score: r.score ?? null, buzz: r.buzz ?? null, dunno: r.dunno ?? [], dunnoAll: (r.teams ?? []).length > 0 && (r.teams ?? []).every((t) => (t ?? []).length > 0 && (t ?? []).every((n) => (r.dunno ?? []).some((d) => String(d).toLowerCase() === String(n).toLowerCase()))), buzzIn: r.state?.phase === 'catch' ? Math.max(0, (r.state.at + BUZZ_DELAY) - Date.now()) : 0, answerIn: r.state?.phase === 'challenge' ? Math.max(0, (r.state.at + CHAL_MS) - Date.now()) : 0, state: stateView(r), answers: (r.answers ?? []).slice(-5) });
  // ---- SSE: abonare la cameră — toți primesc schimbarea în același moment (fără polling de 1.5–2 s) ----
  const roomSubs = new Map();
  const publish = (code) => {
    const k = String(code || '').toUpperCase();
    const set = roomSubs.get(k);
    const r = rooms.get(k);
    if (!set || !set.size || !r) return;
    const payload = `data: ${JSON.stringify(roomView(r))}\n\n`;
    for (const res of set) { try { res.write(payload); } catch {} }
  };
  app.get('/api/room/:code/events', (req, res) => {
    const k = String(req.params.code || '').toUpperCase();
    const r = getRoom(k);
    if (!r) return res.status(404).end();
    res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-cache, no-transform', connection: 'keep-alive', 'x-accel-buffering': 'no' });
    res.write('retry: 1500\n\n');
    res.write(`data: ${JSON.stringify(roomView(r))}\n\n`);
    let set = roomSubs.get(k);
    if (!set) roomSubs.set(k, (set = new Set()));
    set.add(res);
    const ping = setInterval(() => { try { res.write(': ping\n\n'); } catch {} }, 20000);
    req.on('close', () => { clearInterval(ping); set.delete(res); if (!set.size) roomSubs.delete(k); });
  });
  app.post('/api/room', (req, res) => {
    const code = mkCode();
    rooms.set(code, { at: Date.now(), players: [], started: false, teams: null, teamNames: null, score: null, buzz: null, dunno: [], state: null, answers: [] });
    res.json({ code });
  });
  app.get('/api/room/:code', (req, res) => {
    const r = getRoom(req.params.code);
    if (!r) return res.status(404).json({ error: 'camera nu exista' });
    res.json(roomView(r));
  });
  app.post('/api/room/:code/join', (req, res) => {
    const r = getRoom(req.params.code);
    if (!r) return res.status(404).json({ error: 'camera nu exista (link greșit?)' });
    const name = String(req.body?.name || '').trim().slice(0, 24);
    if (!name) return res.status(400).json({ error: 'scrie-ți numele' });
    if (!r.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) r.players.push({ name, at: Date.now() });
    r.at = Date.now();
    publish(req.params.code);
    res.json(roomView(r));
  });
  app.post('/api/room/:code/teams', (req, res) => {
    const r = getRoom(req.params.code);
    if (!r) return res.status(404).json({ error: 'camera nu exista' });
    r.teams = Array.isArray(req.body?.teams) ? req.body.teams : null;
    r.teamNames = Array.isArray(req.body?.names) ? req.body.names.slice(0, 4).map((x) => String(x)) : null;
    r.started = Boolean(r.teams?.length);
    publish(req.params.code);
    res.json({ ok: true, ...roomView(r) });
  });

  // poza artistului pentru indiciu, prin cameră (telefonul nu află numele artistului din URL)
  app.get('/api/room/:code/hint-art', async (req, res) => {
    const r = getRoom(req.params.code);
    const song = r?.state?.songId ? findSong(r.state.songId) : null;
    if (!song) return res.status(404).end();
    try {
      const rr = await fetch(`http://127.0.0.1:${process.env.PORT || 8901}/api/artist-art?name=${encodeURIComponent(song.artist)}`);
      if (!rr.ok) return res.status(404).end();
      res.set('content-type', rr.headers.get('content-type') || 'image/jpeg');
      res.set('cache-control', 'no-store');
      res.send(Buffer.from(await rr.arrayBuffer()));
    } catch { res.status(404).end(); }
  });

  // „nu știu piesa" de pe telefoane: dacă toți jucătorii au zis nu știu → se sare piesa
  app.post('/api/room/:code/dunno', (req, res) => {
    const r = getRoom(req.params.code);
    if (!r) return res.status(404).json({ error: 'camera nu exista' });
    const name = String(req.body?.name || '').trim();
    const known = (r.teams ?? []).flat().some((n) => String(n).toLowerCase() === name.toLowerCase());
    if (!known) return res.status(403).json({ error: 'nu ești în joc' });
    if (!(r.dunno ?? []).some((d) => String(d).toLowerCase() === name.toLowerCase())) r.dunno = [...(r.dunno ?? []), name];
    const view = roomView(r);
    publish(req.params.code);
    res.json({ all: view.dunnoAll, ...view });
  });

  // buzz: prima echipă care apasă pe microfon din telefon câștigă microfonul
  app.post('/api/room/:code/buzz', (req, res) => {
    const r = getRoom(req.params.code);
    if (!r) return res.status(404).json({ error: 'camera nu exista' });
    const name = String(req.body?.name || '').trim();
    const team = (r.teams ?? []).findIndex((t) => (t ?? []).some((n) => String(n).toLowerCase() === name.toLowerCase()));
    if (team < 0) return res.status(403).json({ error: 'nu ești într-o echipă' });
    if (r.state?.phase === 'catch' && Date.now() - r.state.at < BUZZ_DELAY) return res.status(409).json({ error: 'prea devreme — numărătoarea nu s-a terminat' });
    if (!r.buzz) r.buzz = { name, team, at: Date.now() };
    if (r.buzz.name === name) publish(req.params.code);
    res.json({ won: r.buzz.name === name && r.buzz.team === team, buzz: r.buzz, ...roomView(r) });
  });

  // scorul (cardurile fiecărei echipe) — afișat pe telefoane
  app.post('/api/room/:code/score', (req, res) => {
    const r = getRoom(req.params.code);
    if (!r) return res.status(404).json({ error: 'camera nu exista' });
    const b = req.body ?? {};
    r.score = {
      names: Array.isArray(b.names) ? b.names.slice(0, 4).map((x) => String(x)) : [],
      cards: Array.isArray(b.cards) ? b.cards.slice(0, 4).map((x) => Number(x) || 0) : [],
      win: Number(b.win) || 8,
    };
    publish(req.params.code);
    res.json({ ok: true, ...roomView(r) });
  });

  // gazda anunță ce provocare e în curs (fără spoilere: doar culoarea + echipa care răspunde + id-ul piesei)
  app.post('/api/room/:code/state', (req, res) => {
    const r = getRoom(req.params.code);
    if (!r) return res.status(404).json({ error: 'camera nu exista' });
    const b = req.body ?? {};
    if (b.clear) { r.buzz = null; r.dunno = []; r.state = null; r.answers = []; publish(req.params.code); return res.json({ ok: true, ...roomView(r) }); }
    const next = {
      phase: String(b.phase || ''),
      colour: ['pink', 'blue', 'green', 'yellow'].includes(b.colour) ? b.colour : null,
      answering: Number.isInteger(b.answering) ? b.answering : null,
      songId: String(b.songId || ''),
      slots: Number.isInteger(b.slots) ? b.slots : null,
      team: Number.isInteger(b.team) ? b.team : null,
      placed: b.placed === true || b.placed === 1 ? true : b.placed === false || b.placed === 0 ? false : null,
      correct: b.correct === true || b.correct === 1 || b.correct === '1' ? true : b.correct === false || b.correct === 0 || b.correct === '0' ? false : null,
      timeline: Array.isArray(b.timeline) ? b.timeline.slice(0, 40).map((x) => ({ year: Number(x?.year) || 0, title: String(x?.title || ''), artist: String(x?.artist || '') })) : null,
      at: 0,
    };
    const prev = r.state;
    const sameRound = !!prev && prev.phase === next.phase && prev.songId === next.songId && prev.answering === next.answering && prev.team === next.team;
    next.at = sameRound ? prev.at : Date.now();
    r.state = next;
    if (!sameRound) { r.buzz = null; r.dunno = []; r.answers = []; }
    publish(req.params.code);
    res.json({ ok: true, ...roomView(r) });
  });
  // răspunsul trimis de pe telefon: serverul validează (are piesa în catalog) și îl pune în listă pentru gazdă
  app.post('/api/room/:code/answer', (req, res) => {
    const r = getRoom(req.params.code);
    if (!r) return res.status(404).json({ error: 'camera nu exista' });
    const st = r.state;
    if (!st || !st.phase) return res.status(409).json({ error: 'nu e nimic de răspuns acum' });
    const name = String(req.body?.name || '').trim();
    const guess = String(req.body?.guess || '').trim().slice(0, 120);
    const myTeam = (r.teams ?? []).findIndex((t) => (t ?? []).some((n) => String(n).toLowerCase() === name.toLowerCase()));
    if (myTeam < 0) return res.status(403).json({ error: 'nu ești într-o echipă' });
    if (st.answering != null && myTeam !== st.answering) return res.status(403).json({ error: 'răspunde altă echipă' });
    const song = findSong(st.songId);
    if (!song) return res.status(409).json({ error: 'piesa nu e în catalog' });
    if (st.phase === 'place') {
      const slot = Number(guess);
      if (!Number.isInteger(slot) || slot < 0 || (st.slots != null && slot >= st.slots)) return res.status(400).json({ error: 'loc invalid' });
      r.answers = [...(r.answers ?? []), { name, guess: String(slot), slot, ok: null, at: Date.now() }].slice(-10);
      publish(req.params.code);
      return res.json({ ok: null, slot, ...roomView(r) });
    }
    if (st.phase !== 'challenge') return res.status(409).json({ error: 'nu e nimic de răspuns acum' });
    let ok = null;
    if (st.colour === 'pink') ok = checkAnswer('title', guess, song.title);
    else if (st.colour === 'blue') ok = checkArtist(guess, song.artist);
    else if (st.colour === 'green') ok = (guess === 'group') === Boolean(song.group);
    r.answers = [...(r.answers ?? []), { name, team: myTeam, guess, ok, at: Date.now() }].slice(-10);
    logEvent('challenge_answer', { code: req.params.code, name, team: myTeam, colour: st.colour, songId: st.songId, guess: guess.slice(0, 40), ok });
    publish(req.params.code);
    res.json({ ok, ...roomView(r) });
  });

  app.use('/api', (req, res) => res.status(404).json({ error: 'not found' }));
  app.use(express.static(PUBLIC_DIR, { extensions: ['html'] }));

  return app;
}
