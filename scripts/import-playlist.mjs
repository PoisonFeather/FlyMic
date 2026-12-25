#!/usr/bin/env node
// Importă un playlist public Spotify / Apple Music în data/playlist.json (fără chei API).
// Usage: node scripts/import-playlist.mjs "<url>" [--data DIR]
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { detectPlaylistUrl, parseSpotifyEmbed, parseAppleMusicPage } from '../server/playlist.mjs';

const args = process.argv.slice(2);
const url = args.find((a) => a.startsWith('http'));
const dataIdx = args.indexOf('--data');
const DATA = dataIdx >= 0 ? args[dataIdx + 1] : process.env.FLYMIC_DATA_DIR || 'data';
if (!url) {
  console.error('Usage: node scripts/import-playlist.mjs "<playlist url>" [--data DIR]');
  process.exit(1);
}

const platform = detectPlaylistUrl(url);
if (!platform) {
  console.error('URL necunoscut: accept doar open.spotify.com/playlist/... sau music.apple.com/...');
  process.exit(1);
}

const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 FlyMic' }, signal: AbortSignal.timeout(30000) });
if (!res.ok) {
  console.error(`HTTP ${res.status} la ${url}`);
  process.exit(1);
}
const html = await res.text();
const parsed = platform === 'spotify' ? parseSpotifyEmbed(html) : parseAppleMusicPage(html);
console.log(`playlist „${parsed.name}”: ${parsed.tracks.length} piese`);

const isGroupByArtistString = (a) => /,|&|\band\b|\bfeat\b|\bft\.?\b|\bx\b|\bvs\.?\b/i.test(a);

async function yearFromItunes(track) {
  if (track.year) return track.year;
  try {
    const term = encodeURIComponent(`${track.artist} ${track.title}`);
    const r = await fetch(`https://itunes.apple.com/search?term=${term}&entity=song&limit=3&country=US`, { signal: AbortSignal.timeout(8000) });
    const d = await r.json();
    for (const it of d.results ?? []) {
      const y = parseInt(String(it.releaseDate ?? '').slice(0, 4), 10);
      if (Number.isInteger(y) && y >= 1950 && y <= 2026) return y;
    }
  } catch {}
  return null;
}

const out = [];
for (const t of parsed.tracks) {
  const year = await yearFromItunes(t);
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
    spotifyId: t.spotifyId ?? null,
  });
}

await mkdir(DATA, { recursive: true });
await writeFile(path.join(DATA, 'playlist.json'), JSON.stringify(out, null, 1));
console.log(`scris ${path.join(DATA, 'playlist.json')} cu ${out.length} piese — rulează apoi: npm run pool`);
