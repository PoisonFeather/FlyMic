// Motorul de reguli FlyMic — funcții pure, partajate între teste (Node) și browser.
export const COLOURS = ['pink', 'blue', 'green', 'yellow'];
export const WIN_CARDS = 8;

export const CHALLENGES = {
  pink: { label: 'Titlul piesei', hint: 'Spune titlul piesei' },
  blue: { label: 'Artistul / trupa', hint: 'Spune numele artistului sau al trupei' },
  green: { label: 'Solo sau grup/trupă?', hint: 'Solo artist sau grup/trupă? (duet/feat = grup/trupă)' },
  yellow: { label: 'Cântă sau fredonează', hint: 'Oprește muzica. Cântă o parte recognoscibilă sau fredonează ~5s' },
};

const clone = (s) => structuredClone(s);
const yearOf = (songs, id) => songs.find((s) => s.id === id)?.year;

function pickUnused(songs, used, rng, urn) {
  let pool = songs.filter((s) => !used.includes(s.id));
  if (urn === 'playlist') pool = pool.filter((s) => s.source === 'playlist');
  if (urn === 'hitster') pool = pool.filter((s) => s.source !== 'playlist' && s.source !== 'spotify');
  if (urn === 'spotify') pool = pool.filter((s) => s.source === 'spotify');
  if (pool.length === 0) return null;
  const i = Math.min(pool.length - 1, Math.floor(rng() * pool.length));
  return pool[i];
}

/** Creează o partidă nouă: câte un card de start per echipă (anul vizibil), prioritate = cel mai mic an. */
export function createGame({ songs, rng = Math.random, names = ['Echipa 1', 'Echipa 2'], playlistShare = 0, mix = null }) {
  const safe = (Array.isArray(names) ? names : []).slice(0, 4);
  const teamNames = safe.length >= 2 ? safe.map((n, i) => String(n ?? '').trim() || `Echipa ${i + 1}`) : ['Echipa 1', 'Echipa 2'];
  const n = teamNames.length;
  const start = [];
  for (let i = 0; i < n; i++) {
    const pick = pickUnused(songs, start, rng, null);
    if (!pick) throw new Error(i === 0 ? 'deck empty' : 'deck too small');
    start.push(pick.id);
  }
  const years = start.map((id) => Number(yearOf(songs, id)));
  const priority = years.indexOf(Math.min(...years));
  return {
    phase: 'idle',
    names: teamNames,
    timelines: start.map((id) => [id]),
    priority,
    current: null,
    used: [...start],
    colour: null,
    catcher: null,
    answering: null,
    attempts: 0,
    placementTeam: null,
    last: null,
    winner: null,
    playlistShare,
    mix: mix && typeof mix === 'object' ? { hitster: Number(mix.hitster) || 0, playlist: Number(mix.playlist) || 0, spotify: Number(mix.spotify) || 0 } : null,
  };
}

/** Trage piesa următoare (nefolosită). Respectă playlistShare cât timp urna are piese. */
export function drawSong(state, songs, rng = Math.random) {
  if (state.phase !== 'idle') throw new Error(`drawSong: fază greșită (${state.phase})`);
  let pick = null;
  // mix pe surse (hitster / playlist / spotify) — proporții, normalizate
  const mx = state.mix && typeof state.mix === 'object' ? state.mix : null;
  if (mx) {
    const parts = [
      ['hitster', Number(mx.hitster) || 0],
      ['playlist', Number(mx.playlist) || 0],
      ['spotify', Number(mx.spotify) || 0],
    ].filter(([src, w]) => w > 0 && songs.some((s) => !state.used.includes(s.id) && (src === 'hitster' ? s.source !== 'playlist' && s.source !== 'spotify' : s.source === src)));
    const total = parts.reduce((a, p) => a + p[1], 0);
    if (total > 0) {
      let r = rng() * total;
      let chosen = parts[parts.length - 1][0];
      for (const [src, w] of parts) { r -= w; if (r <= 0) { chosen = src; break; } }
      pick = pickUnused(songs, state.used, rng, chosen);
    }
  }
  const share = Number(state.playlistShare) || 0;
  if (!pick && share > 0 && share < 1) {
    const hasPlaylist = songs.some((s) => s.source === 'playlist' && !state.used.includes(s.id));
    const hasHitster = songs.some((s) => s.source !== 'playlist' && !state.used.includes(s.id));
    if (hasPlaylist && hasHitster) pick = pickUnused(songs, state.used, rng, rng() < share ? 'playlist' : 'hitster');
  } else if (!pick && share >= 1) {
    pick = pickUnused(songs, state.used, rng, 'playlist') ?? pickUnused(songs, state.used, rng, 'hitster');
  }
  if (!pick) pick = pickUnused(songs, state.used, rng, null);
  if (!pick) throw new Error('deck empty');
  const next = clone(state);
  next.current = pick.id;
  next.used.push(pick.id);
  next.colour = null;
  next.catcher = null;
  next.answering = null;
  next.attempts = 0;
  next.placementTeam = null;
  next.last = null;
  next.phase = 'listening';
  return next;
}

/** Piesa curentă nu are preview: rămâne folosită, întoarce la idle. */
export function skipUnavailable(state) {
  const next = clone(state);
  next.current = null;
  next.phase = 'idle';
  return next;
}

/** Microfonul pleacă: se alege (sau se păstrează, la re-lansare) culoarea. */
export function launch(state, rng = Math.random) {
  if (state.phase !== 'listening') throw new Error(`launch: fază greșită (${state.phase})`);
  const next = clone(state);
  if (!next.colour) next.colour = COLOURS[Math.min(COLOURS.length - 1, Math.floor(rng() * COLOURS.length))];
  next.phase = 'catch';
  return next;
}

export function missedCatch(state) {
  if (state.phase !== 'catch') throw new Error(`missedCatch: fază greșită (${state.phase})`);
  const next = clone(state);
  next.phase = 'listening';
  return next; // păstrează colour
}

export function catchBy(state, teamIndex) {
  if (state.phase !== 'catch') throw new Error(`catchBy: fază greșită (${state.phase})`);
  const next = clone(state);
  next.catcher = teamIndex;
  next.answering = teamIndex;
  next.attempts = 1;
  next.phase = 'challenge';
  return next;
}

/** Răspuns greșit → „a doua șansă" trece în rotație la echipa următoare; fiecare echipă are o încercare. */
export function answer(state, correct) {
  if (state.phase !== 'challenge') throw new Error(`answer: fază greșită (${state.phase})`);
  const next = clone(state);
  if (correct) {
    next.placementTeam = next.answering;
    next.phase = 'place';
    return next;
  }
  const n = next.timelines.length;
  if (next.attempts < n) {
    next.attempts += 1;
    next.answering = (next.answering + 1) % n;
    return next;
  }
  next.placementTeam = null;
  next.last = { songId: next.current, correct: false, placed: false };
  next.phase = 'revealed';
  return next;
}

/** E validă inserarea piesei curente la slotIndex în timeline-ul echipei care plasează? */
export function validSlot(state, songs, slotIndex) {
  if (!Number.isInteger(slotIndex) || slotIndex < 0) return false;
  const team = state.placementTeam;
  if (!Number.isInteger(team) || team < 0 || team >= state.timelines.length) return false;
  const timeline = state.timelines[team];
  if (slotIndex > timeline.length) return false;
  const year = yearOf(songs, state.current);
  if (year == null) return false;
  const prevId = slotIndex > 0 ? timeline[slotIndex - 1] : null;
  const nextId = slotIndex < timeline.length ? timeline[slotIndex] : null;
  // anul vecinului trebuie să existe în lista de piese: dacă lipsește, NU acceptăm (înainte se sărea verificarea → plasări greșite „acceptate")
  if (prevId != null) {
    const prev = yearOf(songs, prevId);
    if (prev == null || prev > year) return false;
  }
  if (nextId != null) {
    const next = yearOf(songs, nextId);
    if (next == null || next < year) return false;
  }
  return true;
}

export function place(state, songs, slotIndex) {
  if (state.phase !== 'place') throw new Error(`place: fază greșită (${state.phase})`);
  const next = clone(state);
  const team = next.placementTeam;
  const ok = validSlot(next, songs, slotIndex);
  if (ok) next.timelines[team].splice(slotIndex, 0, next.current);
  next.last = { songId: next.current, correct: true, placed: ok };
  if (ok && next.timelines[team].length >= WIN_CARDS) {
    next.phase = 'won';
    next.winner = team;
  } else {
    next.phase = 'revealed';
  }
  return next;
}

export function nextRound(state) {
  if (state.phase !== 'revealed') throw new Error(`nextRound: fază greșită (${state.phase})`);
  const next = clone(state);
  next.current = null;
  next.colour = null;
  next.catcher = null;
  next.answering = null;
  next.attempts = 0;
  next.placementTeam = null;
  next.last = null;
  next.phase = 'idle';
  return next;
}
