// Importă exportul Apple Music „Library.xml" în data/playlist.json (se adaugă peste ce există).
// Usage: node scripts/import-library-xml.mjs <Library.xml> [--data DIR] [--only]  (--only = înlocuiește playlist.json)
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { libraryTracks } from '../server/libraryxml.mjs';

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--') && a !== args[args.indexOf('--data') + 1]);
const dataIdx = args.indexOf('--data');
const DATA = dataIdx >= 0 ? args[dataIdx + 1] : process.env.FLYMIC_DATA_DIR || 'data';
const only = args.includes('--only');
if (!file) {
  console.error('Usage: node scripts/import-library-xml.mjs <Library.xml> [--data DIR] [--only]');
  process.exit(1);
}

const readJson = async (p, fallback) => {
  try { return JSON.parse(await readFile(p, 'utf8')); } catch { return fallback; }
};
const artistTypes = await readJson(path.join(DATA, 'src', 'artist-types.json'), {});
const overrides = await readJson(path.join(DATA, 'overrides.json'), {});

const xml = await readFile(file, 'utf8');
const { tracks, stats } = libraryTracks(xml, { artistTypes, overrides });
console.log(`Library.xml: ${stats.total} piese în bibliotecă → ${stats.kept} păstrate (fără an: ${stats.skippedNoYear}, fără titlu/artist sau video: ${stats.skippedOther})`);

const existing = only ? [] : await readJson(path.join(DATA, 'playlist.json'), []);
const normKey = (s) => `${String(s.title).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()}|${String(s.artist).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()}`;
const have = new Set(existing.map(normKey));
const merged = [...existing];
let added = 0;
for (const t of tracks) {
  const k = normKey(t);
  if (have.has(k)) continue;
  have.add(k);
  merged.push(t);
  added++;
}
await mkdir(DATA, { recursive: true });
await writeFile(path.join(DATA, 'playlist.json'), JSON.stringify(merged, null, 1));
console.log(`playlist.json: +${added} din Library.xml, total ${merged.length} piese — rulează: node scripts/build-pool.mjs --offline`);
