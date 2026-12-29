#!/usr/bin/env node
// Importă un playlist public Spotify / Apple Music în data/playlist.json (fără chei API).
// Usage: node scripts/import-playlist.mjs "<url>" [--data DIR]
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { detectPlaylistUrl, parseSpotifyEmbed, parseAppleMusicPage } from '../server/playlist.mjs';
import { isDubstep } from '../server/lang.mjs';
import { normGenre } from '../server/genres.mjs';

const args = process.argv.slice(2);
const urlArg = args.find((a) => a.startsWith('http'));
const dataIdx = args.indexOf('--data');
const DATA = dataIdx >= 0 ? args[dataIdx + 1] : process.env.FLYMIC_DATA_DIR || 'data';
if (!urlArg) {
  console.error('Usage: node scripts/import-playlist.mjs "<playlist url>" [--data DIR]');
  process.exit(1);
}

const platform = detectPlaylistUrl(urlArg);
if (!platform) {
  console.error('URL necunoscut: accept doar open.spotify.com/playlist/... sau music.apple.com/...');
  process.exit(1);
}

// Spotify: pagina normală e o aplicație JS fără date — varianta /embed/ are __NEXT_DATA__.
const url = platform === 'spotify' ? urlArg.replace('open.spotify.com/playlist/', 'open.spotify.com/embed/playlist/') : urlArg;

const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh) FlyMic' }, signal: AbortSignal.timeout(30000) });
if (!res.ok) {
  console.error(`HTTP ${res.status} la ${url}`);
  process.exit(1);
}
const html = await res.text();
const parsed = platform === 'spotify' ? parseSpotifyEmbed(html) : parseAppleMusicPage(html);
console.log(`playlist „${parsed.name}”: ${parsed.tracks.length} piese`);

// --- iTunes: lookup în bloc pentru id-urile Apple, search cu potrivire pentru restul ---
function tokens(s) {
  return String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(/\s+/).filter(Boolean);
}
function similarity(a, b) {
  const A = new Set(tokens(a));
  const B = new Set(tokens(b));
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const t of A) if (B.has(t)) inter++;
  return inter / (A.size + B.size - inter);
}
const yearOf = (s) => {
  const y = parseInt(String(s ?? '').slice(0, 4), 10);
  return Number.isInteger(y) && y >= 1950 && y <= 2026 ? y : null;
};

async function itunesLookup(ids) {
  const out = new Map();
  for (let i = 0; i < ids.length; i += 150) {
    const chunk = ids.slice(i, i + 150).join(',');
    try {
      const r = await fetch(`https://itunes.apple.com/lookup?id=${chunk}&entity=song&country=US`, { signal: AbortSignal.timeout(10000) });
      const d = await r.json();
      for (const it of d.results ?? []) if (it.trackId) out.set(String(it.trackId), it);
    } catch {}
  }
  return out;
}

async function itunesSearch(track) {
  try {
    const term = encodeURIComponent(`${track.artist} ${track.title}`);
    const r = await fetch(`https://itunes.apple.com/search?term=${term}&entity=song&limit=5&country=US`, { signal: AbortSignal.timeout(8000) });
    const d = await r.json();
    let best = null;
    for (const it of d.results ?? []) {
      const score = 0.6 * similarity(track.title, it.trackName) + 0.4 * similarity(track.artist, it.artistName);
      if (score >= 0.6 && (!best || score > best.score)) best = { it, score };
    }
    return best?.it ?? null;
  } catch {
    return null;
  }
}

// Apple: completăm artist/an/album/art din iTunes după appleId (JSON-LD-ul nu are artist).
let tracks = parsed.tracks;
if (platform === 'apple') {
  const byId = await itunesLookup(tracks.map((t) => t.appleId).filter(Boolean));
  tracks = tracks.map((t) => {
    const it = t.appleId ? byId.get(String(t.appleId)) : null;
    if (!it) return t;
    return {
      ...t,
      artist: t.artist || it.artistName,
      album: t.album || it.collectionName || null,
      year: t.year ?? yearOf(it.releaseDate),
      art: it.artworkUrl100 ? String(it.artworkUrl100).replace('100x100bb', '600x600bb') : null,
      genre: t.genre ?? normGenre(it.primaryGenreName),
    };
  });
}

const isGroupByArtistString = (a) => /,|&|\band\b|\bfeat\b|\bft\.?\b|\sx\s|\bvs\.?\b/i.test(a);

const out = [];
for (const t of tracks) {
  if (!t.artist) {
    console.log(`  sar (fără artist): ${t.title}`);
    continue;
  }
  let year = t.year ?? null;
  let art = t.art ?? null;
  let genre = t.genre ?? null;
  if (!year) {
    const it = await itunesSearch(t);
    if (it) {
      year = yearOf(it.releaseDate);
      art = art || (it.artworkUrl100 ? String(it.artworkUrl100).replace('100x100bb', '600x600bb') : null);
      genre = genre || normGenre(it.primaryGenreName);
    }
  }
  if (!year) {
    console.log(`  sar (fără an): ${t.artist} — ${t.title}`);
    continue;
  }
  out.push({
    title: t.title,
    artist: t.artist,
    year,
    group: t.group ?? isGroupByArtistString(t.artist),
    album: t.album ?? null,
    art,
    genre: normGenre(genre) ?? null,
    spotifyId: t.spotifyId ?? null,
  });
}

if (out.length === 0) {
  console.error('Nicio piesă validă extrasă din playlist — nu scriu playlist.json.');
  process.exit(1);
}

// fără dubstep nici la import
const kept = out.filter((s) => !isDubstep(s));
if (kept.length < out.length) console.log(`sărite ${out.length - kept.length} piese dubstep`);

const outIdx = args.indexOf('--out');
const target = outIdx >= 0 && args[outIdx + 1] ? path.resolve(args[outIdx + 1]) : path.join(DATA, 'playlist.json');
let final = kept;
if (args.includes('--append') && !(outIdx >= 0)) {
  const { readFile } = await import('node:fs/promises');
  try {
    const prev = JSON.parse(await readFile(target, 'utf8'));
    const key = (x) => `${String(x.title).toLowerCase().trim()}|${String(x.artist).toLowerCase().trim()}`;
    const seen = new Set(prev.map(key));
    const add = kept.filter((x) => !seen.has(key(x)));
    final = [...prev, ...add];
    console.log(`append: +${add.length} piese (total ${final.length})`);
  } catch {
    console.log('append: nu am gasit playlist.json, pornesc de la 0');
  }
}

await mkdir(DATA, { recursive: true });
await writeFile(target, JSON.stringify(final, null, 1));
console.log(`scris ${target} cu ${final.length} piese — rulează apoi: npm run pool`);
