// Parser pentru exportul Apple Music / iTunes „Library.xml" (plist XML) → piese pentru playlist.
// Fără dependențe: parser plist minimal + filtrare/curățare + dedupe.

export function parsePlist(str) {
  let i = 0;
  const skip = () => {
    while (i < str.length) {
      if (/\s/.test(str[i])) i++;
      else if (str.startsWith('<!--', i)) i = str.indexOf('-->', i) + 3;
      else break;
    }
  };
  const unesc = (t) => t
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
  const text = () => {
    const end = str.indexOf('<', i);
    const t = str.slice(i, end);
    i = end;
    return unesc(t);
  };
  const val = () => {
    skip();
    if (str.startsWith('<dict>', i)) {
      i += 6;
      const o = {};
      for (;;) {
        skip();
        if (str.startsWith('</dict>', i)) { i += 7; return o; }
        if (!str.startsWith('<key>', i)) throw new Error('plist: expected <key> at ' + i);
        i += 5;
        const k = text();
        i += 6;
        o[k] = val();
      }
    }
    if (str.startsWith('<array>', i)) {
      i += 7;
      const a = [];
      for (;;) {
        skip();
        if (str.startsWith('</array>', i)) { i += 8; return a; }
        a.push(val());
      }
    }
    if (str.startsWith('<string>', i)) { i += 8; const t = text(); i += 9; return t; }
    if (str.startsWith('<integer>', i)) { i += 9; const t = text(); i += 10; return Number(t); }
    if (str.startsWith('<real>', i)) { i += 6; const t = text(); i += 7; return Number(t); }
    if (str.startsWith('<date>', i)) { i += 6; const t = text(); i += 7; return t; }
    if (str.startsWith('<true', i)) { i = str.indexOf('>', i) + 1; return true; }
    if (str.startsWith('<false', i)) { i = str.indexOf('>', i) + 1; return false; }
    if (str.startsWith('<data>', i)) { i += 6; const t = text(); i += 7; return t; }
    throw new Error('plist: unknown tag at ' + i + ': ' + str.slice(i, i + 40));
  };
  const start = str.indexOf('<plist');
  if (start < 0) throw new Error('plist: lipsește <plist>');
  i = str.indexOf('>', start) + 1;
  return val();
}

const norm = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

function cleanTitle(t) {
  return String(t ?? '')
    .replace(/\s*[\[(](official(\s+video|\s+audio|\s+videoclip)?|videoclip oficial|lyrics?|with lyrics|w\/ lyrics|audio|video|hd|hq|4k|visuali[sz]er|music video|remaster(ed)?)[^)\]]*[\])]/gi, '')
    .replace(/\s*\|\s*[^|]*(videoclip|official|lyrics?|audio|video|hd|4k)[^|]*$/i, '')
    .replace(/\s*-\s*topic$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}
function cleanArtist(a) {
  return String(a ?? '')
    .replace(/\s*-\s*topic$/i, '')
    .replace(/\s*(official|vevo)$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function libraryTracks(xml, { artistTypes = {}, overrides = {} } = {}) {
  const lib = parsePlist(xml);
  const artists = artistTypes.artists ?? {};
  const artistOv = overrides._artists ?? {};
  const multi = (a) => /,|&|\+|\band\b|\bfeat\b|\bft\.?\b|\bvs\.?\b|\sx\s/i.test(a);
  const looksGroup = (a) => {
    const n = norm(a);
    if (/^(the|les|los|las|die|de)\s/.test(n)) return true;
    return /\b(band|orchestra|choir|chorus|quartet|quintet|trio|ensemble|collective|crew|brothers|sisters|boys|all stars|experience|gang|mob|family)\b/.test(n);
  };

  const seen = new Set();
  const out = [];
  let skippedNoYear = 0, skippedOther = 0;

  for (const t of Object.values(lib.Tracks ?? {})) {
    const title = cleanTitle(t.Name);
    const artist = cleanArtist(t.Artist);
    if (!title || !artist) { skippedOther++; continue; }
    if (/video|podcast|pdf/i.test(String(t.Kind ?? ''))) { skippedOther++; continue; }
    let year = Number(t.Year);
    if (!Number.isInteger(year) || year < 1950 || year > 2026) {
      const m = String(t['Release Date'] ?? '').slice(0, 4);
      year = /^\d{4}$/.test(m) ? Number(m) : NaN;
    }
    if (!Number.isInteger(year) || year < 1950 || year > 2026) { skippedNoYear++; continue; }
    const key = `${norm(title)}|${norm(artist)}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const artKey = norm(artist);
    let group;
    if (overrides.track?.[key]?.group !== undefined) group = Boolean(overrides.track[key].group);
    else if (artistOv[artKey]?.group !== undefined) group = Boolean(artistOv[artKey].group);
    else if (multi(artist)) group = true;
    else if (artists[artKey]?.group !== undefined) group = Boolean(artists[artKey].group);
    else group = looksGroup(artist);

    out.push({ title, artist, year, group, album: t.Album ?? null, genre: t.Genre ?? null });
  }
  return { tracks: out, stats: { total: Object.keys(lib.Tracks ?? {}).length, kept: out.length, skippedNoYear, skippedOther } };
}
