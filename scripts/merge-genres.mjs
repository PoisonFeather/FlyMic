#!/usr/bin/env node
// Adaugă `genre` în data/playlist.json pe baza coloanei Genre din Library.xml (o singură dată).
// Usage: node scripts/merge-genres.mjs <Library.xml> [--data DIR]
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { libraryTracks } from '../server/libraryxml.mjs';
import { normGenre } from '../server/genres.mjs';

const args = process.argv.slice(2);
const xmlPath = args.find((a) => a.endsWith('.xml'));
const dataIdx = args.indexOf('--data');
const DATA = dataIdx >= 0 ? args[dataIdx + 1] : process.env.FLYMIC_DATA_DIR || 'data';
if (!xmlPath) {
  console.error('Usage: node scripts/merge-genres.mjs <Library.xml> [--data DIR]');
  process.exit(1);
}

const norm = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

const xml = await readFile(xmlPath, 'utf8');
const { tracks } = libraryTracks(xml);
const byKey = new Map();
for (const t of tracks) {
  const g = normGenre(t.genre);
  byKey.set(`${norm(t.title)}|${norm(t.artist)}`, { raw: t.genre ?? null, genre: g });
}

const file = path.join(DATA, 'playlist.json');
const list = JSON.parse(await readFile(file, 'utf8'));
let hit = 0;
const dist = {};
for (const s of list) {
  const hitRow = byKey.get(`${norm(s.title)}|${norm(s.artist)}`);
  const g = hitRow?.genre ?? s.genre ?? null;
  if (hitRow) hit++;
  s.genre = g;
  dist[g ?? 'none'] = (dist[g ?? 'none'] ?? 0) + 1;
}
await writeFile(file, JSON.stringify(list, null, 1));
console.log(`Library.xml: ${tracks.length} piese cu metadate → potrivite în playlist: ${hit}/${list.length}`);
console.log(Object.entries(dist).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}:${v}`).join(' | '));
