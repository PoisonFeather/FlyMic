#!/usr/bin/env node
// Construiește data/pool.json din sursele open-source + opțional data/playlist.json.
// Usage: node scripts/build-pool.mjs [--data DIR] [--refresh] [--offline]
import { mkdir, readFile, writeFile, access } from 'node:fs/promises';
import path from 'node:path';
import { buildPool } from '../server/pool.mjs';
import { isGerman, isDubstep } from '../server/lang.mjs';

const args = process.argv.slice(2);
const arg = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const DATA = arg('--data') || process.env.FLYMIC_DATA_DIR || 'data';
const REFRESH = args.includes('--refresh');
const OFFLINE = args.includes('--offline');

const SOURCES = {
  'catalog.json': 'https://raw.githubusercontent.com/Dealwirth/hitster-web/main/data/catalog.json',
  'artist-types.json': 'https://raw.githubusercontent.com/Dealwirth/hitster-web/main/data/artist-types.json',
  'year-overrides.json': 'https://raw.githubusercontent.com/Dealwirth/hitster-web/main/data/year-overrides.json',
};

async function exists(p) {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}

async function fetchSource(name, url, dir) {
  const file = path.join(dir, name);
  if (!REFRESH && (await exists(file))) return file;
  if (OFFLINE) throw new Error(`--offline: lipsește ${file}`);
  const res = await fetch(url, { signal: AbortSignal.timeout(60000) });
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  await writeFile(file, buf);
  console.log(`descărcat ${name} (${buf.length} B)`);
  return file;
}

async function readJson(file, fallback) {
  if (!(await exists(file))) return fallback;
  return JSON.parse(await readFile(file, 'utf8'));
}

const srcDir = path.join(DATA, 'src');
await mkdir(srcDir, { recursive: true });

const files = {};
for (const [name, url] of Object.entries(SOURCES)) files[name] = await fetchSource(name, url, srcDir);

const catalog = await readJson(files['catalog.json']);
const artistTypes = await readJson(files['artist-types.json'], { artists: {} });
const yearOverrides = await readJson(files['year-overrides.json'], { songs: {} });
const artistExtra = await readJson(path.join(DATA, 'src', 'artist-types-extra.json'), {});
const overrides = await readJson(path.join(DATA, 'overrides.json'), {});
const playlist = await readJson(path.join(DATA, 'playlist.json'), []);

// filtre: scoate piesele in germana din catalogul public si dubstep din biblioteca personala
const catSongs = Array.isArray(catalog) ? catalog : catalog.songs;
const catKept = catSongs.filter((s) => !isGerman(s));
const catalogF = Array.isArray(catalog) ? catKept : { ...catalog, songs: catKept, count: catKept.length };
const plKept = playlist.filter((s) => !isDubstep(s));
console.log(`filtre: -${catSongs.length - catKept.length} germane (hitster), -${playlist.length - plKept.length} dubstep (playlist)`);

const pool = buildPool({ catalog: catalogF, artistTypes, artistExtra, yearOverrides, overrides, playlist: plKept });
await writeFile(path.join(DATA, 'pool.json'), JSON.stringify(pool));

const bySource = pool.reduce((acc, s) => ((acc[s.source] = (acc[s.source] ?? 0) + 1), acc), {});
const years = pool.map((s) => s.year);
console.log(
  `pool: ${pool.length} piese (hitster ${bySource.hitster ?? 0}, playlist ${bySource.playlist ?? 0}), ani ${Math.min(...years)}..${Math.max(...years)}`,
);
