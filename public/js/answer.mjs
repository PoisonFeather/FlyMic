// Potrivire „aproape" pentru răspunsurile scrise (titlu / artist):
// fără diacritice, fără paranteze/punctuație, toleranță la greșeli de tastare.

export function stripDiacritics(s) {
  return String(s ?? '').toLowerCase().normalize('NFD').replace(/\p{M}+/gu, '');
}

const clean = (s) => stripDiacritics(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export function normTitle(s) {
  let t = stripDiacritics(s);
  t = t.replace(/\s*[([][^)\]]*[)\]]/g, ' ');          // (Remastered 2011), [Live]
  t = t.replace(/\s+[-–—]\s+.*$/, ' ');                 // „ - Radio Edit"
  t = t.replace(/\b(feat\.?|featuring|ft\.?|with)\s+.*$/, ' ');
  return clean(t);
}

export function normArtist(s) {
  return clean(s);
}

export function lev(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(
        prev[j] + 1,
        cur[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    prev = cur;
  }
  return prev[b.length];
}

export function similarity(a, b) {
  if (!a && !b) return 1;
  return 1 - lev(a, b) / Math.max(a.length, b.length);
}

/** Cât de aproape e răspunsul de țintă: 0..1. */
export function scoreAnswer(kind, guess, target) {
  const norm = kind === 'artist' ? normArtist : normTitle;
  const g = norm(guess);
  const t = norm(target);
  if (!g || !t) return 0;
  const direct = similarity(g, t);
  const compact = similarity(g.replace(/ /g, ''), t.replace(/ /g, ''));
  const tg = t.split(' ').filter((w) => w.length >= 2);
  const tk = g.split(' ');
  let hit = 0;
  for (const w of tg) {
    if (tk.some((x) => x === w || lev(x, w) <= (w.length >= 5 ? 2 : 1))) hit++;
  }
  const cov = tg.length ? hit / tg.length : 0;
  const extra = Math.max(0, tk.length - tg.length);
  return Math.max(direct, compact, cov - 0.1 * extra);
}

export const PASS = 0.75;

export function checkAnswer(kind, guess, target) {
  return scoreAnswer(kind, guess, target) >= PASS;
}

/** Artistul poate fi o listă („X & Y", „X feat. Z") — e suficient să nimerești unul. */
export function checkArtist(guess, target) {
  if (checkAnswer('artist', guess, target)) return true;
  const parts = String(target ?? '').split(/,|&|\+|\bfeat\.?\b|\bft\.?\b|\bwith\b|\band\b|\bx\b/i);
  return parts.some((p) => p.trim() && checkAnswer('artist', guess, p));
}
