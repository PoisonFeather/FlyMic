import express from 'express';
import { gzipSync } from 'node:zlib';
import { mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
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
      songs: currentSongs.map(({ id, title, artist, year, group, art, source }) => ({ id, title, artist, year, group, art, source })),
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
      const r = await fetch(song.art, { signal: AbortSignal.timeout(5000) });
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

  app.use('/api', (req, res) => res.status(404).json({ error: 'not found' }));
  app.use(express.static(PUBLIC_DIR, { extensions: ['html'] }));

  return app;
}
