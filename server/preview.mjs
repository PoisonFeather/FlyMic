import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const DEFAULTS = {
  deezerBase: 'https://api.deezer.com',
  itunesBase: 'https://itunes.apple.com',
  timeoutMs: 3000,
  minScore: 0.55,
};

const normTokens = (s) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

function similarity(a, b) {
  const A = new Set(normTokens(a));
  const B = new Set(normTokens(b));
  if (A.size === 0 || B.size === 0) return 0;
  let inter = 0;
  for (const t of A) if (B.has(t)) inter++;
  return inter / (A.size + B.size - inter);
}

function matchScore(title, artist, candTitle, candArtist) {
  return 0.6 * similarity(title, candTitle) + 0.4 * similarity(artist, candArtist);
}

export function createPreviewService({ dataDir, fetchImpl = fetch, ...opts }) {
  const cfg = { ...DEFAULTS, ...opts };
  const dir = path.join(dataDir, 'previews');
  const inflight = new Map();

  const metaPath = (id) => path.join(dir, `${id}.json`);
  const audioPath = (id, ext) => path.join(dir, `${id}.${ext}`);

  async function readMeta(id) {
    try {
      return JSON.parse(await readFile(metaPath(id), 'utf8'));
    } catch {
      return null;
    }
  }

  async function writeMeta(id, meta) {
    await mkdir(dir, { recursive: true });
    await writeFile(metaPath(id), JSON.stringify(meta));
  }

  async function fetchJson(url) {
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(cfg.timeoutMs) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  async function download(url, dest) {
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(cfg.timeoutMs) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length === 0) throw new Error('răspuns gol');
    await mkdir(dir, { recursive: true });
    const tmp = `${dest}.part`;
    await writeFile(tmp, buf);
    await rename(tmp, dest);
  }

  async function tryDeezerById(song) {
    if (!song.deezerId) return null;
    const d = await fetchJson(`${cfg.deezerBase}/track/${song.deezerId}`);
    if (!d?.preview) return null;
    const file = audioPath(song.id, 'mp3');
    await download(d.preview, file);
    return { available: true, file, mime: 'audio/mpeg', source: 'deezer', matched: `${d.title ?? song.title} — ${d.artist?.name ?? song.artist}` };
  }

  async function tryItunes(song) {
    const term = encodeURIComponent(`${song.artist} ${song.title}`);
    const d = await fetchJson(`${cfg.itunesBase}/search?term=${term}&entity=song&limit=5&country=US`);
    let best = null;
    for (const r of d?.results ?? []) {
      if (!r?.previewUrl) continue;
      const score = matchScore(song.title, song.artist, r.trackName, r.artistName);
      if (score >= cfg.minScore && (!best || score > best.score)) best = { r, score };
    }
    if (!best) return null;
    const file = audioPath(song.id, 'm4a');
    await download(best.r.previewUrl, file);
    return { available: true, file, mime: 'audio/mp4', source: 'itunes', matched: `${best.r.trackName} — ${best.r.artistName}` };
  }

  async function tryDeezerSearch(song) {
    const q = encodeURIComponent(`track:"${song.title}" artist:"${song.artist}"`);
    const d = await fetchJson(`${cfg.deezerBase}/search?q=${q}&limit=5`);
    let best = null;
    for (const r of d?.data ?? []) {
      if (!r?.preview) continue;
      const score = matchScore(song.title, song.artist, r.title, r.artist?.name);
      if (score >= cfg.minScore && (!best || score > best.score)) best = { r, score };
    }
    if (!best) return null;
    const file = audioPath(song.id, 'mp3');
    await download(best.r.preview, file);
    return { available: true, file, mime: 'audio/mpeg', source: 'deezer', matched: `${best.r.title} — ${best.r.artist?.name}` };
  }

  async function doResolve(song) {
    let r = null;
    if (song.deezerId) {
      try { r = await tryDeezerById(song); } catch { r = null; }
    }
    if (!r) {
      // iTunes și căutarea Deezer rulează în paralel: prima potrivire bună câștigă (~½ din timp)
      r = await new Promise((resolve) => {
        let left = 2;
        const done = (v) => { if (v) resolve(v); else if (--left === 0) resolve(null); };
        Promise.resolve().then(() => tryItunes(song)).then(done, () => done(null));
        Promise.resolve().then(() => tryDeezerSearch(song)).then(done, () => done(null));
      });
    }
    if (r) {
      await writeMeta(song.id, { available: true, mime: r.mime, source: r.source, matched: r.matched });
      return r;
    }
    await writeMeta(song.id, { available: false });
    return { available: false };
  }

  function resolve(song) {
    const id = song.id;
    if (!/^[a-z0-9_-]+$/i.test(id)) return Promise.resolve({ available: false });
    if (inflight.has(id)) return inflight.get(id);
    const p = (async () => {
      const meta = await readMeta(id);
      if (meta) {
        if (meta.available) {
          for (const ext of ['mp3', 'm4a']) {
            const file = audioPath(id, ext);
            if (existsSync(file)) return { available: true, file, mime: meta.mime, source: meta.source };
          }
        } else {
          return { available: false };
        }
      }
      return doResolve(song);
    })().finally(() => inflight.delete(id));
    inflight.set(id, p);
    return p;
  }

  function prefetch(songs) {
    for (const s of songs) {
      resolve(s).catch(() => {});
    }
  }

  return { resolve, prefetch };
}
