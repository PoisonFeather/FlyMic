import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const YEAR_MIN = 1950;
const YEAR_MAX = 2026;

function stripMarks(s) {
  return s.normalize('NFD').replace(/\p{M}/gu, '');
}

/** Titlu normalizat pentru potriviri/dedupe: fără diacritice, paranteze, „remaster”, „feat.”. */
export function normalizeTitle(s) {
  let t = stripMarks(String(s ?? '')).toLowerCase();
  t = t.replace(/\s*[\(\[][^\)\]]*[\)\]]/g, ' '); // (Remastered 2011), [Live]
  t = t.replace(/\s+-\s+.*$/, ' '); // " - Remaster 2011" / " - Radio Edit"
  t = t.replace(/\b(feat\.?|featuring|ft\.?)\s+.*$/, ' ');
  t = t.replace(/[^\p{L}\p{N}]+/gu, ' ');
  return t.replace(/\s+/g, ' ').trim();
}

/** Artist normalizat ca cheile din artist-types.json („Guns N' Roses” → „guns n roses”). */
export function normalizeArtist(s) {
  let t = stripMarks(String(s ?? '')).toLowerCase();
  t = t.replace(/[^\p{L}\p{N}]+/gu, ' ');
  return t.replace(/\s+/g, ' ').trim();
}

const dedupeKey = (title, artist) => `${normalizeTitle(title)}|${normalizeArtist(artist)}`;

function playlistId(title, artist) {
  const h = createHash('sha1').update(dedupeKey(title, artist)).digest('hex');
  return `p-${h.slice(0, 10)}`;
}

function toSong(entry, source) {
  const year = Number(entry.year);
  return {
    id: entry.id,
    title: String(entry.title ?? '').trim(),
    artist: String(entry.artist ?? '').trim(),
    year,
    group: Boolean(entry.group),
    art: entry.art ?? null,
    deezerId: entry.deezerId ?? null,
    isrc: entry.isrc ?? null,
    source,
  };
}

/**
 * Construiește pool-ul normalizat din sursele descărcate + playlist + overrides.
 * @param {{catalog:{songs:object[]}, artistTypes:{artists?:object}, yearOverrides:{songs?:object}, overrides?:object, playlist?:object[]}} src
 * @returns {object[]}
 */
export function buildPool({ catalog, artistTypes = {}, yearOverrides = {}, overrides = {}, playlist = [] }) {
  const artists = artistTypes.artists ?? {};
  const yearOv = yearOverrides.songs ?? {};
  const seen = new Set();
  const out = [];

  for (const raw of catalog?.songs ?? []) {
    if (!raw?.id || !raw.title || !raw.artist) continue;
    const key = dedupeKey(raw.title, raw.artist);
    if (seen.has(key)) continue;
    const artKey = normalizeArtist(raw.artist);
    const ov = overrides[raw.id] ?? {};
    const at = artists[artKey];
    const year = Number(ov.year ?? yearOv[key] ?? raw.year);
    const group = Boolean(ov.group ?? at?.group ?? raw.group);
    if (!Number.isInteger(year) || year < YEAR_MIN || year > YEAR_MAX) continue;
    seen.add(key);
    out.push(toSong({ ...raw, year, group }, 'hitster'));
  }

  for (const raw of playlist ?? []) {
    if (!raw?.title || !raw?.artist) continue;
    const key = dedupeKey(raw.title, raw.artist);
    if (seen.has(key)) continue;
    const year = Number(raw.year);
    if (!Number.isInteger(year) || year < YEAR_MIN || year > YEAR_MAX) continue;
    const id = raw.id ?? playlistId(raw.title, raw.artist);
    const ov = overrides[id] ?? {};
    seen.add(key);
    out.push(
      toSong(
        {
          ...raw,
          id,
          year: Number(ov.year ?? year),
          group: Boolean(ov.group ?? raw.group ?? false),
          art: raw.art ?? null,
        },
        'playlist',
      ),
    );
  }

  out.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return out;
}

export async function loadPool(dataDir) {
  const file = path.join(dataDir, 'pool.json');
  const pool = JSON.parse(await readFile(file, 'utf8'));
  if (!Array.isArray(pool) || pool.length === 0) {
    throw new Error(`pool.json gol sau invalid: ${file}`);
  }
  return pool;
}
