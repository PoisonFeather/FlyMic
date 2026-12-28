import express from 'express';
import { gzipSync } from 'node:zlib';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { detectPlaylistUrl } from './playlist.mjs';

const PUBLIC_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const SAFE_ID = /^[a-z0-9_-]+$/i;

export function createApp({ dataDir, songs, previewService }) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '32kb' }));
  let currentSongs = songs;
  let byId = new Map();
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

  app.get('/api/preview/:id', async (req, res) => {
    const { id } = req.params;
    if (!SAFE_ID.test(id)) return res.status(404).json({ error: 'unavailable' });
    const song = byId.get(id);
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
    const song = byId.get(id);
    if (!song?.art) return res.status(404).json({ error: 'noart' });
    const dir = path.join(dataDir, 'art');
    const file = path.join(dir, `${id}.bin`);
    const meta = path.join(dir, `${id}.json`);
    try {
      if (existsSync(file) && existsSync(meta)) {
        const { mime } = JSON.parse(await (await import('node:fs/promises')).readFile(meta, 'utf8'));
        res.set('Content-Type', mime);
        res.set('Cache-Control', 'public, max-age=86400');
        return res.sendFile(path.resolve(file));
      }
      // coperta se afișează la max 240px → cerem varianta de 500px (de ~4x mai puțin de descărcat)
      const artUrl = String(song.art).replace('/1000x1000-', '/500x500-').replace(/1000x1000bb\.jpg$/, '500x500bb.jpg');
      const r = await fetch(artUrl, { signal: AbortSignal.timeout(5000) });
      if (!r.ok) return res.status(502).json({ error: 'art source' });
      const buf = Buffer.from(await r.arrayBuffer());
      const mime = r.headers.get('content-type') || 'image/jpeg';
      await mkdir(dir, { recursive: true });
      await writeFile(file, buf);
      await writeFile(meta, JSON.stringify({ mime }));
      res.set('Content-Type', mime);
      res.set('Cache-Control', 'public, max-age=86400');
      res.sendFile(path.resolve(file));
    } catch {
      res.status(502).json({ error: 'art fetch' });
    }
  });

  // poză de artist/trupă (Deezer search → picture_big), cache pe disc în dataDir/artist-art
  const normArtist = (s) => String(s ?? '').toLowerCase().normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').replace(/[şș]/g, 's').replace(/[ţț]/g, 't')
    .replace(/[^a-z0-9]+/g, ' ').trim();

  app.get('/api/artist-art', async (req, res) => {
    const name = String(req.query.name || '').trim().replace(/\s+/g, ' ').slice(0, 120);
    if (name.length < 2) return res.status(400).json({ error: 'name' });
    const key = createHash('sha1').update(normArtist(name)).digest('hex');
    const dir = path.join(dataDir, 'artist-art');
    const file = path.join(dir, `${key}.bin`);
    const meta = path.join(dir, `${key}.json`);
    try {
      if (existsSync(file) && existsSync(meta)) {
        const m = JSON.parse(await readFile(meta, 'utf8'));
        res.set('Content-Type', m.mime || 'image/jpeg');
        res.set('Cache-Control', 'public, max-age=604800');
        return res.sendFile(path.resolve(file));
      }
      if (existsSync(meta)) return res.status(404).json({ error: 'noart' }); // negativ cache
      const searchDeezer = async (q) => {
        const qs = new URLSearchParams({ q, limit: '5' });
        const r = await fetch(`https://api.deezer.com/search/artist?${qs}`, {
          signal: AbortSignal.timeout(6000), headers: { accept: 'application/json' },
        });
        if (!r.ok) throw new Error('deezer');
        const j = await r.json();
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
      if (lead.length >= 2 && lead.toLowerCase() !== name.toLowerCase()) queries.push(lead);
      let hit = null;
      for (const qx of queries) {
        hit = pickHit(await searchDeezer(qx), qx);
        if (hit?.picture_medium || hit?.picture_big || hit?.picture_xl) break;
      }
      const pic = hit?.picture_medium || hit?.picture_big || hit?.picture_xl;
      await mkdir(dir, { recursive: true });
      if (!pic) {
        await writeFile(meta, JSON.stringify({ none: true }));
        return res.status(404).json({ error: 'noart' });
      }
      const img = await fetch(pic, { signal: AbortSignal.timeout(8000) });
      if (!img.ok) return res.status(502).json({ error: 'art source' });
      const buf = Buffer.from(await img.arrayBuffer());
      const mime = (img.headers.get('content-type') || 'image/jpeg').split(';')[0].trim();
      await writeFile(file, buf);
      await writeFile(meta, JSON.stringify({ mime, name: hit.name, deezerId: hit.id }));
      res.set('Content-Type', mime);
      res.set('Cache-Control', 'public, max-age=604800');
      res.sendFile(path.resolve(file));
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

  // ---- cameră pentru jucători (fiecare își pune numele pe telefon, hostul face echipe random) ----
  const rooms = new Map();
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
    return r;
  };
  const roomView = (r) => ({ players: r.players.map((p) => p.name), started: r.started, teams: r.teams });
  app.post('/api/room', (req, res) => {
    const code = mkCode();
    rooms.set(code, { at: Date.now(), players: [], started: false, teams: null });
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
    res.json(roomView(r));
  });
  app.post('/api/room/:code/teams', (req, res) => {
    const r = getRoom(req.params.code);
    if (!r) return res.status(404).json({ error: 'camera nu exista' });
    r.teams = Array.isArray(req.body?.teams) ? req.body.teams : null;
    r.started = Boolean(r.teams?.length);
    res.json({ ok: true, ...roomView(r) });
  });

  app.use('/api', (req, res) => res.status(404).json({ error: 'not found' }));
  app.use(express.static(PUBLIC_DIR, { extensions: ['html'] }));

  return app;
}
