#!/usr/bin/env node
// Completează data/src/artist-types-extra.json cu tipul artistului (Grupă / Solo) din MusicBrainz,
// pentru interpreții din pool care lipsesc din artist-types.json (mai ales cei din playlistul personal).
// Usage: node scripts/fetch-artist-types.mjs [--data DIR] [--rate 1100] [--only "Lamb of God,Gojira"]
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const args = process.argv.slice(2);
const arg = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const DATA = arg('--data') || process.env.FLYMIC_DATA_DIR || 'data';
const RATE = Number(arg('--rate') || 1200);
const ONLY = arg('--only');
const UA = 'FlyMic/1.0 (homelab party game; https://github.com/PoisonFeather/FlyMic)';

const norm = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const readJson = async (file, fb) => { try { return JSON.parse(await readFile(file, 'utf8')); } catch { return fb; } };

const types = (await readJson(path.join(DATA, 'src/artist-types.json'), { artists: {} })).artists ?? {};
const extraFile = path.join(DATA, 'src/artist-types-extra.json');
const extra = await readJson(extraFile, {});
const catalog = (await readJson(path.join(DATA, 'src/catalog.json'), { songs: [] })).songs ?? [];
const playlist = await readJson(path.join(DATA, 'playlist.json'), []);

const display = new Map(); // cheie normalizată → nume afișat
for (const s of [...catalog, ...playlist]) {
  if (!s?.artist) continue;
  const k = norm(s.artist);
  if (!display.has(k)) display.set(k, String(s.artist));
}

let todo = [...display.entries()].filter(([k]) => !types[k] && extra[k]?.group === undefined);
if (ONLY) {
  const want = ONLY.split(',').map((x) => norm(x)).filter(Boolean);
  todo = [...display.entries()].filter(([k]) => want.includes(k));
}
console.log(`de completat: ${todo.length} artiști (din ${display.size}), rate ${RATE} ms`);

async function lookup(name) {
  const q = encodeURIComponent(`artist:"${name}"`);
  const res = await fetch(`https://musicbrainz.org/ws/2/artist?query=${q}&limit=5&fmt=json`, {
    headers: { 'User-Agent': UA, Accept: 'application/json' },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const d = await res.json();
  const cands = (d?.artists ?? []).filter((a) => a?.name && typeof a.type === 'string');
  const key = norm(name);
  let best = null;
  for (const a of cands) {
    const same = norm(a.name) === key;
    const score = Number(a.score) || 0;
    if (same && (!best || score > best.score)) best = { a, score };
  }
  if (!best && cands.length) {
    // nume ușor diferit (ex. „Subcarpați" vs „Subcarpați" cu diacritice): acceptă scor mare
    const c = cands.reduce((x, a) => ((Number(a.score) || 0) > (Number(x.score) || 0) ? a : x), cands[0]);
    if (Number(c.score) >= 95) best = { a: c, score: Number(c.score) || 0 };
  }
  if (!best) return null;
  const t = best.a.type;
  if (t === 'Group' || t === 'Orchestra' || t === 'Choir') return true;
  if (t === 'Person') return false;
  return null;
}

let done = 0;
let changed = 0;
for (const [k, name] of todo) {
  try {
    let g = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      try { g = await lookup(name); break; } catch (e) { if (attempt === 2) throw e; await sleep(4000 * (attempt + 1)); }
    }
    if (g !== null) {
      extra[k] = { group: g, name };
      changed++;
    }
  } catch (e) {
    console.error(`  ${name}: ${e.message}`);
    await sleep(2000);
  }
  done++;
  if (done % 25 === 0) {
    await writeFile(extraFile, JSON.stringify(extra, null, 1));
    console.log(`  ${done}/${todo.length} (${changed} complete)`);
  }
  await sleep(RATE);
}
await writeFile(extraFile, JSON.stringify(extra, null, 1));
const g = Object.values(extra).filter((x) => x.group === true).length;
const s = Object.values(extra).filter((x) => x.group === false).length;
console.log(`gata: ${todo.length} încercări, ${changed} completări; fișier: grupuri ${g}, solo ${s}`);
