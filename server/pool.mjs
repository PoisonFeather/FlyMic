import { normGenre } from './genres.mjs';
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

/** Mai mulți interpreți în câmpul artist (feat./&/duet) → conform regulilor, e „grupă". */
export function looksMultiArtist(artist) {
  return /,|&|\+|\band\b|\bfeat\b|\bft\.?\b|\bvs\.?\b|\sx\s/i.test(String(artist ?? ''));
}

/** Heuristică prudentă pentru artiști fără date: „The X", trupe cu sufix cunoscut. */
export function looksLikeGroup(artist) {
  const n = normalizeArtist(artist);
  if (/^(the|les|los|las|die|de)\s/.test(n)) return true;
  return /\b(band|orchestra|choir|chorus|quartet|quintet|trio|ensemble|collective|crew|brothers|sisters|boys|all stars|experience|gang|mob|family)\b/.test(n);
}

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
    genre: normGenre(entry.genre) ?? null,
    source,
  };
}

/**
 * Construiește pool-ul normalizat din sursele descărcate + playlist + overrides.
 * @param {{catalog:{songs:object[]}, artistTypes:{artists?:object}, yearOverrides:{songs?:object}, overrides?:object, playlist?:object[]}} src
 * @returns {object[]}
 */
export function buildPool({ catalog, artistTypes = {}, artistExtra = {}, yearOverrides = {}, overrides = {}, playlist = [] }) {
  const artists = artistTypes.artists ?? {};
  const yearOv = yearOverrides.songs ?? {};
  const artistOv = overrides._artists ?? {};
  const seen = new Set();
  const out = [];

  // voturi per artist din datele sursă (raw.group poate fi inconsistent)
  const votes = new Map();
  for (const raw of catalog?.songs ?? []) {
    if (!raw?.artist) continue;
    const k = normalizeArtist(raw.artist);
    const v = votes.get(k) ?? { t: 0, f: 0 };
    if (raw.group) v.t++;
    else v.f++;
    votes.set(k, v);
  }

  for (const raw of catalog?.songs ?? []) {
    if (!raw?.id || !raw.title || !raw.artist) continue;
    const key = dedupeKey(raw.title, raw.artist);
    if (seen.has(key)) continue;
    const artKey = normalizeArtist(raw.artist);
    const ov = overrides[raw.id] ?? {};
    const at = artists[artKey];
    const ex = artistExtra[artKey];
    const yr = Number(ov.year ?? yearOv[key] ?? raw.year);
    const v = votes.get(artKey);
    let group;
    if (ov.group !== undefined) group = Boolean(ov.group);
    else if (artistOv[artKey]?.group !== undefined) group = Boolean(artistOv[artKey].group);
    else if (looksMultiArtist(raw.artist)) group = true;
    else if (at?.group !== undefined) group = Boolean(at.group);
    else if (ex?.group !== undefined) group = Boolean(ex.group);
    else if (looksLikeGroup(raw.artist)) group = true;
    else if (v && v.t !== v.f) group = v.t > v.f;
    else group = Boolean(raw.group);
    if (!Number.isInteger(yr) || yr < YEAR_MIN || yr > YEAR_MAX) continue;
    seen.add(key);
    out.push(toSong({ ...raw, year: yr, group }, 'hitster'));
  }

  for (const raw of playlist ?? []) {
    if (!raw?.title || !raw?.artist) continue;
    const key = dedupeKey(raw.title, raw.artist);
    if (seen.has(key)) continue;
    const id = raw.id ?? playlistId(raw.title, raw.artist);
    const ov = overrides[id] ?? {};
    const year = Number(ov.year ?? raw.year);
    // override-urile explicite pot coborî sub YEAR_MIN (ex. piese clasice: Mozart 1783)
    const minY = ov.year !== undefined ? 1500 : YEAR_MIN;
    if (!Number.isInteger(year) || year < minY || year > YEAR_MAX) continue;
    const artKey = normalizeArtist(raw.artist);
    const ex = artistExtra[artKey];
    const at = artists[artKey];
    const group = Boolean(ov.group ?? artistOv[artKey]?.group ?? ex?.group ?? at?.group ?? (looksMultiArtist(raw.artist) ? true : raw.group ?? false));
    seen.add(key);
    out.push(toSong({ ...raw, id, year, group, art: raw.art ?? null }, 'playlist'));
  }

  out.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return out;
}

/** Uniformizează genul pe artist: umple null-urile și corectează minoritățile cu genul dominant. */
export function unifyArtistGenres(pool) {
  const byArt = new Map();
  for (const s of pool) {
    const k = normalizeArtist(s.artist);
    const m = byArt.get(k) ?? new Map();
    if (s.genre) m.set(s.genre, (m.get(s.genre) ?? 0) + 1);
    byArt.set(k, m);
  }
  for (const s of pool) {
    const m = byArt.get(normalizeArtist(s.artist));
    if (!m || m.size === 0) continue;
    let best = null; let bestN = 0; let total = 0;
    for (const [g, n] of m) { total += n; if (n > bestN) { best = g; bestN = n; } }
    if (best && bestN / total >= 0.5) s.genre = best;
  }
  return pool;
}

export async function loadPool(dataDir) {
  const file = path.join(dataDir, 'pool.json');
  const pool = JSON.parse(await readFile(file, 'utf8'));
  if (!Array.isArray(pool) || pool.length === 0) {
    throw new Error(`pool.json gol sau invalid: ${file}`);
  }
  return unifyArtistGenres(pool);
}
