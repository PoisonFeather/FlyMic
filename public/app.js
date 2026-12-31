import * as R from './js/rules.mjs';
import { checkAnswer, checkArtist } from './js/answer.mjs';

const STORE_KEY = 'flymic.game.v1';
const app = document.getElementById('app');
const audio = document.getElementById('clip');

const LABELS = { pink: 'ROZ', blue: 'ALBASTRU', green: 'VERDE', yellow: 'GALBEN' };
const CHANCE_WORDS = ['', '', 'A doua șansă', 'A treia șansă', 'A patra șansă'];

let songs = [];
let allSongs = [];
const FILTER_KEY = 'flymic.filters.v1';
const DECADES = [1950, 1960, 1970, 1980, 1990, 2000, 2010, 2020];
const GENRES = ['rock', 'metal', 'pop', 'hiphop', 'electronic', 'rnb', 'punk', 'indie', 'country', 'folk', 'jazz', 'blues', 'classical', 'latin', 'film', 'reggae', 'funk', 'schlager', 'world'];
const PRESETS = [
  { name: 'Rock 80–00', genres: ['rock', 'metal'], decades: [1980, 1990, 2000] },
  { name: 'Hip-hop 90–10', genres: ['hiphop', 'rnb'], decades: [1990, 2000, 2010] },
  { name: 'Party mix', genres: ['pop', 'electronic', 'funk', 'latin'], decades: [] },
  { name: 'Oldies 60–80', genres: [], decades: [1960, 1970, 1980] },
  { name: 'Metal', genres: ['metal'], decades: [] },
  { name: 'Manele', genres: [], decades: [], artists: 'florin salam, nicolae guta, adrian minune, babi minune, dani mocanu, tzanca uraganu, jador, ionut cercel, copilul de aur, costel biju, mr juve, adi de la valcea, cristian rizescu, denisa, liviu guta, sorinel pustiu, florinel, play aj, manele, vali vijelie, nicu paleru, vladuta lupau, varu sandel, suzana toader' },
  { name: 'Românești', genres: [], decades: [], artists: 'subcarpati, b.u.g. mafia, parazitii, puya, la familia, carla, inna, voltaj, holograf, directia 5, smiley, delia, andra, the motans, irina rimes, 3 sud est, o-zone, o zone, akcent, edward maya, alexandra stan, dan balan, cargo, phoenix, compact, bucovina, vita de vie, stefan banica, killa fonic, spike, cheloo, grasu xxl, satra b.e.n.z., nane, rava, macanache, ombladon, cedry2k, bitza, maximilian, mihai margineanu, argatu, bosquito, luna amara, alternosfera, dirty shirt, goodbye to gravity, e-an-na, semnal m, valahia, taxi, alb negru, hi-q, suie paparude, vunk, simplu, connect-r, fly project, antonia, gica petrescu, ducu bertzi, vasilica ceterasu, grigore lese, nicu alifantis, mirabela dauer, laura stoica, angela similea, madalina manole, aurelian andreescu, dan spataru, mihaela runceanu, ionela prodan, corina chiriac, paula hriscu, doruksen, robin and the backstabbers, les elephants bizarres, zdob si zdub, taraful din clejani, fanfare ciocarlia, surorile osoianu, oana radu, nicole cherry, ami, vescan, horia brenciu, david ciente, dj sava, david deejay, roa, liviu teodorescu, bianca marincat, theo rose, alex velea, ian, azteca, albertnbn, yny sebi, gheboasa, aerozen, lilcagula, asu, tussin, amuly, dafiend, xeno, bogdan artistu, alex de la cluj, marius babanu, candyboii, faros, fabr1s, mgk666, codrin, kazi ploae, specii, nimeni altu, rares, ursaru, lora, emilia, cezar, ionut, adela, cabron, play aj, florianrus' },
  { name: 'Toate', genres: [], decades: [], artists: '' },
];
let filters = { artists: '', decades: [], genres: [] };
let buzzMode = false;
let openMode = false;   // „toți scriu simultan”: fără prins microfonul, toate telefoanele primesc provocarea
let mix = { hitster: 50, playlist: 40, spotify: 10 };
let spotifySession = { key: null, count: 0 };
let autoMode = false;
let hostName = '';
try { const f = JSON.parse(localStorage.getItem(FILTER_KEY)); if (f && typeof f === 'object') filters = { artists: f.artists || '', decades: f.decades || [], genres: f.genres || [] }; } catch {}
let lobby = { code: null, players: [], timer: null };
function saveFilters() { try { localStorage.setItem(FILTER_KEY, JSON.stringify(filters)); } catch {} }
// CSV cu ghilimele: „Blood, Sweat & Tears" rămâne un singur token (virgula din nume nu sparge filtrul)
function splitArtistCsv(raw) {
  const out = [];
  let cur = '';
  let quoted = false;
  const s = String(raw ?? '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"') {
        if (s[i + 1] === '"') { cur += '"'; i++; } else quoted = false;
      } else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out;
}
function joinArtistCsv(tokens) {
  return tokens
    .filter(Boolean)
    .map((t) => (/[",]/.test(t) ? `"${String(t).replace(/"/g, '""')}"` : t))
    .join(', ');
}
function activeSongs() {
  if (!allSongs.length) return [];
  const f = filterSongs(allSongs, filters);
  return f.length >= 15 ? f : allSongs;
}
function filterSongs(all, f) {
  const artists = splitArtistCsv(f.artists).map((x) => x.trim().toLowerCase()).filter(Boolean);
  return all.filter((s) => {
    if (f.decades.length && !f.decades.includes(Math.floor(s.year / 10) * 10)) return false;
    if (f.genres.length && !f.genres.includes(s.genre || '')) return false;
    if (artists.length) {
      // potrivire pe cuvinte întregi în numele artistului (nu substring: „mira" nu mai prinde „Miracles", „andra" nu mai prinde „Sandra")
      const hay = normName(s.artist);
      const hit = artists.some((a) => {
        const t = normName(a).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        return new RegExp(`(^|[^a-z0-9])${t}([^a-z0-9]|$)`).test(hay);
      });
      if (!hit) return false;
    }
    return true;
  });
}

// ---------- artiști: poze + sugestii în filtrul de artiști ----------
const normName = (s) => String(s ?? '').toLowerCase().normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').replace(/[şș]/g, 's').replace(/[ţț]/g, 't')
  .replace(/\s+/g, ' ').trim();

let artistCache = { src: null, list: [] };
function artistStats() {
  if (artistCache.src === allSongs) return artistCache.list;
  const m = new Map();
  for (const s of allSongs) {
    const e = m.get(s.artist);
    if (e) { e.count++; if (!e.artId && s.art) e.artId = s.id; }
    else m.set(s.artist, { artist: s.artist, count: 1, artId: s.art ? s.id : null });
  }
  const list = [...m.values()].sort((a, b) => b.count - a.count || a.artist.localeCompare(b.artist, 'ro'));
  artistCache = { src: allSongs, list };
  return list;
}

function artistQuery() {
  const raw = String(filters.artists || '');
  const tokens = splitArtistCsv(raw).map((t) => t.trim()).filter(Boolean);
  const endsComma = /,\s*$/.test(raw);
  const partial = endsComma || !tokens.length ? '' : tokens[tokens.length - 1];
  return { tokens, partial };
}

function artistThumbHTML(a, extra = '') {
  const initials = String(a.artist).split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  const fb = a.artId ? ` data-fb="/api/art/${encodeURIComponent(a.artId)}"` : '';
  return `<span class="a-thumb ${extra}"><span class="a-mono" aria-hidden="true">${esc(initials)}</span><img class="a-img" src="/api/artist-art?name=${encodeURIComponent(a.artist)}"${fb} alt="" loading="lazy" decoding="async"></span>`;
}

function artistHitsHTML() {
  const stats = artistStats();
  const byLower = new Map(stats.map((a) => [a.artist.toLowerCase(), a]));
  const { tokens, partial } = artistQuery();
  const chips = tokens.filter((t) => byLower.has(t.toLowerCase()));
  const selSet = new Set(chips.map((t) => t.toLowerCase()));
  const chipsHTML = chips.length
    ? `<div class="artist-sel">${chips.map((t) => {
        const a = byLower.get(t.toLowerCase());
        return `<button type="button" class="a-pick" data-art-rm="${esc(a.artist)}" aria-label="Scoate ${esc(a.artist)} din filtru" title="${esc(a.artist)}">${artistThumbHTML(a, 'sm')}<span class="a-name">${esc(t)}</span><span class="a-x" aria-hidden="true">×</span></button>`;
      }).join('')}</div>`
    : '';
  // doar artiștii care mai au piese după filtrele de deceniu/gen
  const allowed = new Set(filterSongs(allSongs, { ...filters, artists: '' }).map((s) => s.artist));
  const q = normName(partial);
  const qActive = Boolean(q) && !byLower.has(partial.toLowerCase());
  let cand = stats.filter((a) => allowed.has(a.artist) && !selSet.has(a.artist.toLowerCase()));
  if (qActive) {
    cand = cand.filter((a) => normName(a.artist).includes(q));
    cand.sort((a, b) => Number(normName(b.artist).startsWith(q)) - Number(normName(a.artist).startsWith(q)));
  }
  const hits = cand.slice(0, 12);
  const hitsHTML = hits.length
    ? `<div class="artist-hits">${hits.map((a) => `<button type="button" class="a-hit" data-art-add="${esc(a.artist)}">${artistThumbHTML(a)}<span class="a-name">${esc(a.artist)}</span><span class="a-count">${a.count} ${a.count === 1 ? 'piesă' : 'piese'}</span></button>`).join('')}</div>`
    : `<p class="small muted">Niciun artist găsit${qActive ? ` pentru „${esc(partial)}”` : ''} în filtrul curent.</p>`;
  const title = qActive
    ? `Artiști pentru „${esc(partial)}”`
    : (chips.length ? 'Adaugă alt artist' : 'Artiști din bibliotecă — atinge pentru a filtra');
  return `<p class="a-title">${title}</p>${chipsHTML}${hitsHTML}`;
}

function renderArtistHits() {
  const el = $('#fArtHits');
  if (!el) return;
  const sl = el.querySelector('.artist-hits')?.scrollLeft || 0;
  el.innerHTML = artistHitsHTML();
  const h = el.querySelector('.artist-hits');
  if (h && sl) h.scrollLeft = sl;
}

function updateFilterCount() {
  const n = filterSongs(allSongs, filters).length;
  const el = $('#fCount');
  if (el) {
    const act = [];
    if (filters.genres.length) act.push(`genuri: ${filters.genres.join(', ')}`);
    if (filters.decades.length) act.push(`decenii: ${filters.decades.map((d) => `${String(d).slice(2)}s`).join(', ')}`);
    if (filters.artists.trim()) act.push(`artiști: ${filters.artists.trim()}`);
    el.textContent = `${n} piese trec de filtre (din ${allSongs.length}). ` + (n < 15 ? 'Prea puține — slăbește filtrele.' : '')
      + (act.length ? `\nFiltre active: ${act.join(' · ')}` : '');
  }
  renderArtistHits();
}

function syncArtistInput() {
  saveFilters();
  const inp = $('#fArt');
  if (inp) inp.value = filters.artists;
  updateFilterCount();
}

function addArtist(name) {
  const stats = artistStats();
  const { tokens, partial } = artistQuery();
  const low = name.toLowerCase();
  if (tokens.some((t) => t.toLowerCase() === low)) return;
  const exact = (t) => stats.some((a) => a.artist.toLowerCase() === t.toLowerCase());
  const next = partial && !exact(partial) ? [...tokens.slice(0, -1), name] : [...tokens, name];
  filters.artists = joinArtistCsv(next);
  syncArtistInput();
}

function removeArtist(name) {
  const { tokens } = artistQuery();
  const low = name.toLowerCase();
  filters.artists = joinArtistCsv(tokens.filter((t) => t.toLowerCase() !== low));
  syncArtistInput();
}

let byId = new Map();
let game = null;
let spinning = false;
let placeReady = false;
let tempNames = ['Echipa 1', 'Echipa 2', 'Echipa 3', 'Echipa 4'];
let tempCount = 2;
const SETUP_KEY = 'flymic.setup.v1';
try {
  const st = JSON.parse(localStorage.getItem(SETUP_KEY));
  if (st && typeof st === 'object') {
    if (Array.isArray(st.names)) tempNames = [0, 1, 2, 3].map((i) => String(st.names[i] ?? '').trim() || `Echipa ${i + 1}`);
    if ([2, 3, 4].includes(Number(st.count))) tempCount = Number(st.count);
  }
} catch {}
function saveSetup() {
  try { localStorage.setItem(SETUP_KEY, JSON.stringify({ names: tempNames, count: tempCount })); } catch {}
}
let flash = '';
let restartArm = 0;
let launchTimer = null;
let spinTimer = null;

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const songOf = (id) => byId.get(id);
const $ = (sel) => app.querySelector(sel);
const $$ = (sel) => [...app.querySelectorAll(sel)];
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

const SVG = {
  vinyl: `<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="22" fill="#100c0a" stroke="#4a3a2b" stroke-width="1.5"/><circle cx="24" cy="24" r="17" fill="none" stroke="#2e241c" stroke-width="1.5"/><circle cx="24" cy="24" r="13" fill="none" stroke="#2e241c" stroke-width="1.5"/><path d="M11.5 18.5a14 14 0 0 1 8-7.5" stroke="#fff" stroke-opacity=".16" stroke-width="1.6" fill="none" stroke-linecap="round"/><circle cx="24" cy="24" r="9.5" fill="#f4b63f"/><circle cx="24" cy="24" r="2.4" fill="#100c0a"/></svg>`,
  mic: `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0"/><path d="M12 17v4"/><path d="M8 21h8"/></svg>`,
  play: `<svg class="ic" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.2v13.6L19 12z"/></svg>`,
  replay: `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/></svg>`,
  check: `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 12.5l5 5 10-11"/></svg>`,
  xmark: `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>`,
  trophy: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8 21h8"/><path d="M12 17v4"/><path d="M7 4h10v4a5 5 0 0 1-10 0V4z"/><path d="M7 5H4a3 3 0 0 0 3 4"/><path d="M17 5h3a3 3 0 0 1-3 4"/></svg>`,
};

function topbarHTML() {
  const round = game ? Math.max(1, game.used.length - game.names.length) : 1;
  return `<header class="topbar">
    <span class="brand"><span class="brand-mark" aria-hidden="true">${SVG.vinyl}</span><span class="brand-name">FlyMic</span></span>
    <span class="topbar-right">
      ${game && game.phase !== 'won' ? `<span class="round">Runda ${round}</span>` : ''}
      <button class="icon-btn js-help" type="button" aria-label="Cum se joacă">?</button>
    </span>
  </header>`;
}
function stepHTML(n, label) {
  const bars = [1, 2, 3, 4, 5].map((i) => `<i class="${i < n ? 'done' : i === n ? 'on' : ''}"></i>`).join('');
  return `<div class="stepwrap"><div class="stepbar" aria-hidden="true">${bars}</div><p class="steps">${esc(label)}</p></div>`;
}

function save() {
  if (game) localStorage.setItem(STORE_KEY, JSON.stringify(game));
  else localStorage.removeItem(STORE_KEY);
}
function load() {
  try {
    const g = JSON.parse(localStorage.getItem(STORE_KEY));
    if (g && g.phase) return g;
  } catch {}
  return null;
}
function defaultPlaylistShare() {
  const pl = songs.filter((s) => s.source === 'playlist').length;
  return pl >= 100 ? 0.8 : 0;
}

// ---------- audio ----------
// Pe iOS, <audio> simplu e mut când comutatorul de silențios e pornit, iar unele browsere
// (Telegram in-app etc.) blochează play() din afară. Rutând elementul prin Web Audio,
// sesiunea devine "playback" și sună și cu silențiosul pornit.
let actx = null;
try {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (AC) {
    actx = new AC();
    actx.createMediaElementSource(audio).connect(actx.destination);
  }
} catch {}
window.__fmAudio = { audio, get ctx() { return actx; } };
window.__fmDebug = { deck: () => songs.length, filtered: () => filterSongs(allSongs, filters).length, filters: () => filters };
function unlockAudio() {
  if (actx && actx.state !== 'running') {
    const r = actx.resume();
    if (r && r.catch) r.catch(() => {});
  }
}
document.addEventListener('pointerdown', unlockAudio, { capture: true });
document.addEventListener('touchstart', unlockAudio, { capture: true, passive: true });

function stopAudio() {
  audio.pause();
  audio.removeAttribute('src');
  audio.dataset.songId = '';
}
function startAudio() {
  if (!game?.current) return;
  if (audio.dataset.songId !== game.current) {
    audio.dataset.songId = game.current;
    audio.src = `/api/preview/${game.current}`;
  }
  // Safari/WebKit: setting currentTime before metadata loads throws — it would stop play() from running
  unlockAudio();
  try {
    audio.currentTime = 0;
  } catch {}
  const p = audio.play();
  if (p && typeof p.catch === 'function') p.catch(() => {});
}
function playOrReplay() {
  if (game?.current && audio.dataset.songId !== game.current) {
    audio.dataset.songId = game.current;
    audio.src = `/api/preview/${game.current}`;
  }
  unlockAudio();
  if (audio.paused) {
    const p = audio.play();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  } else {
    try {
      audio.currentTime = 0;
      audio.play().catch(() => {});
    } catch {}
  }
}
audio.addEventListener('error', () => {
  if (game?.phase === 'listening' && audio.dataset.songId === game.current) {
    skipToNext('Piesa nu are preview — o sărim.');
  }
});

// textul de stare audio + progress (fără re-render)
setInterval(() => {
  if (game?.phase !== 'listening') return;
  const st = $('#audioStatus');
  const pb = $('#playBtn');
  const pg = $('#pg');
  if (!st || !pb) return;
  const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 30;
  if (audio.error) {
    st.textContent = `Audio eroare ${audio.error.code} — apasă pe buton`;
  } else if (!audio.src || (audio.paused && audio.currentTime === 0)) {
    st.textContent = 'Muzica nu a pornit — apasă pe buton';
  } else {
    st.textContent = `${audio.paused ? 'Pauză' : 'Se aude'} · ${mmss(audio.currentTime)} / ${mmss(dur)}`;
  }
  const playing = !audio.paused;
  const btnState = playing ? 'playing' : 'paused';
  if (pb.dataset.state !== btnState) {
    pb.dataset.state = btnState;
    pb.innerHTML = playing ? `${SVG.replay} Reia de la început` : `${SVG.play} Ascultă piesa`;
    pb.className = 'btn btn-big';
  }
  if (pg) pg.style.width = `${Math.min(100, (audio.currentTime / dur) * 100)}%`;
}, 400);

// poze de artist: /api/artist-art → copertă (data-fb) → monogramă
app.addEventListener('error', (e) => {
  const im = e.target;
  if (!im || im.tagName !== 'IMG' || !im.classList || !im.classList.contains('a-img')) return;
  if (im.dataset.fb) { im.src = im.dataset.fb; delete im.dataset.fb; }
  else im.classList.add('hide');
}, true);

// ---------- „Cum se joacă" (dialog static din index.html) ----------
const helpDlg = document.getElementById('help');
document.addEventListener('click', (e) => {
  const btn = e.target.closest ? e.target.closest('.js-help') : null;
  if (btn && helpDlg) { e.preventDefault(); if (!helpDlg.open) helpDlg.showModal(); }
});
if (helpDlg) {
  helpDlg.addEventListener('click', (e) => {
    if (e.target !== helpDlg) return;
    const r = helpDlg.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) helpDlg.close();
  });
}

// ---------- actions ----------
function startGame() {
  if (lobby.timer) { clearInterval(lobby.timer); lobby.timer = null; }
  if (lobby.code) {
    // oricum ar porni jocul, telefoanele trebuie anunțate: trimite echipele (formate din lobby sau acum)
    if (!lobby.teams && lobby.players.length >= 2) lobby.teams = makeTeams(lobby.players);
    if (lobby.teams) {
      tempCount = lobby.teams.length;
      tempNames = lobby.teams.map((t, i) => teamLabel(t) || `Echipa ${i + 1}`);
      saveSetup();
      fetch(`/api/room/${lobby.code}/teams`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ teams: lobby.teams, names: tempNames }),
      }).catch(() => {});
    }
  }
  songs = filterSongs(allSongs, filters);
  if (songs.length < 15) {
    flash = `Filtrul lasă doar ${songs.length} piese — slăbește filtrul (minim 15).`;
    render();
    return;
  }
  try {
    game = R.createGame({ songs, names: tempNames.slice(0, tempCount), playlistShare: defaultPlaylistShare(), mix: mixForGame() });
  } catch {
    flash = 'Nu am destule piese în pool.';
    render();
    return;
  }
  placeReady = false;
  spinstop();
  save();
  nextSong(); // prima piesă pornește direct, fără un ecran „Gata de o piesă nouă?"
}
function spinstop() {
  clearTimeout(launchTimer);
  clearInterval(spinTimer);
  spinTimer = null;
  spinning = false;
}
function nextSong() {
  if (!game || game.phase !== 'idle') return;
  try {
    game = R.drawSong(game, songs);
  } catch {
    flash = 'Pachetul s-a terminat!';
    render();
    return;
  }
  save();
  placeReady = false;
  render();
  startAudio();
  warmNext();
}
function warmNext(n = 6) {
  if (!game || !songs || !songs.length) return;
  const used = new Set(game.used);
  const cand = [];
  for (let i = 0; i < 200 && cand.length < n; i++) {
    const s = songs[Math.floor(Math.random() * songs.length)];
    if (s && s.id !== game.current && !used.has(s.id) && !cand.includes(s.id)) cand.push(s.id);
  }
  if (!cand.length) return;
  fetch(`/api/warm?ids=${cand.map(encodeURIComponent).join(',')}`).catch(() => {});
}
function skipToNext(msg) {
  if (!game) return;
  spinstop();
  flash = msg || '';
  stopAudio();
  game = R.skipUnavailable(game);
  save();
  render();
  setTimeout(() => {
    flash = '';
    nextSong();
  }, 600);
}
function doLaunch() {
  if (!game || game.phase !== 'listening' || spinning) return;
  spinning = true;
  render();
  const wheel = $('#wheel');
  const lbl = wheel ? wheel.querySelector('.lbl') : null;
  const next = R.launch(game);              // culoarea se trage ACUM, roata doar se oprește pe ea
  if (openMode && next.colour === 'yellow') {
    // „toți scriu" nu are sens cu fredonatul — tragem din nou dintre roz/albastru/verde
    next.colour = ['pink', 'blue', 'green'][Math.floor(Math.random() * 3)];
  }
  const tIdx = Math.max(0, R.COLOURS.indexOf(next.colour));
  let i = Math.floor(Math.random() * R.COLOURS.length);
  spinTimer = setInterval(() => {
    i = (i + 1) % R.COLOURS.length;
    if (wheel) wheel.className = `wheel bg-${R.COLOURS[i]}`;
    if (lbl) lbl.textContent = LABELS[R.COLOURS[i]];
  }, 140);
  launchTimer = setTimeout(() => {
    clearInterval(spinTimer);
    spinTimer = null;
    spinning = false;
    if (!game || game.phase !== 'listening') return; // între timp s-a sărit piesa
    if (wheel) wheel.className = `wheel bg-${R.COLOURS[tIdx]}`;
    if (lbl) lbl.textContent = LABELS[R.COLOURS[tIdx]];
    game = next;
    if (openMode && lobby.code && lobby.teams) {
      game = R.catchBy(game, 0);
      game.answering = null;
      game.catcher = null;
    }
    save();
    render();
  }, 2000);
}

// ---------- componente ----------
function scoreHTML(open = false) {
  if (!game) return '';
  const n = game.names.length;
  const idx = [...Array(n).keys()];
  const chips = idx
    .map((i) => `<span class="sc"><b>${esc(game.names[i])}</b> <span>${game.timelines[i].length}/${R.WIN_CARDS}</span></span>`)
    .join(' ');
  const rows = idx.map((i) => {
    const cards = game.timelines[i]
      .map((id) => {
        const s = songOf(id);
        return `<span class="tl-card"><b>${s.year}</b> ${esc(s.title)} · ${esc(s.artist)}</span>`;
      })
      .join('');
    return `<div class="tl-row">
      <div class="tl-name"><span>${esc(game.names[i])}</span><span>${game.timelines[i].length}/${R.WIN_CARDS}</span></div>
      <div class="tl-cards">${cards}</div>
    </div>`;
  });
  return `<details class="score"${open ? ' open' : ''}>
    <summary><span class="sr-only">Scor: </span><span class="score-chips">${chips}</span></summary>
    <div class="tl-box">${rows.join('')}</div>
  </details>`;
}

function renderJoin(code) {
  app.innerHTML = `
    <header class="hero">
      <span class="hero-mark" aria-hidden="true">${SVG.vinyl}</span>
      <h1>FlyMic</h1>
      <p class="tagline">Intri în jocul gazdei</p>
    </header>
    <div class="card">
      <label class="first">Numele tău</label>
      <input id="jName" autocomplete="off" class="inp">
      <button class="btn btn-primary btn-big" id="jGo">Intră în joc</button>
      <p class="small muted" id="jMsg"></p>
    </div>`;
  $('#jGo').onclick = async () => {
    const name = ($('#jName').value || '').trim();
    const msg = $('#jMsg');
    if (!name) { msg.textContent = 'Scrie-ți numele.'; return; }
    try {
      const r = await fetch(`/api/room/${code}/join`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'eroare');
      localStorage.setItem('flymic.player', name);
      waitJoin(code, name);
    } catch (e) { msg.textContent = 'Eroare: ' + e.message; }
  };
  const saved = localStorage.getItem('flymic.player');
  if (saved) $('#jName').value = saved;
}
let phoneAskKey = '';
function renderPhoneBuzz(code, name, d) {
  const st = d.state;
  const box = $('#jAsk');
  if (!box) return;
  if (d.buzz) {
    const t = d.buzz.team;
    box.innerHTML = `<p class="center muted">A prins <b>${esc((d.teamNames && d.teamNames[t]) || d.buzz.name)}</b> (${esc(d.buzz.name)})</p>`;
    phoneAskKey = '';
    return;
  }
  const key = `buzz|${st.songId}|${st.at}`;
  if (key === phoneAskKey) return;
  phoneAskKey = key;
  const left = Math.max(0, Number(d.buzzIn) || 0);
  const dunnoHtml = `<button class="btn btn-ghost" id="dunnoBtn">🤷 Nu știu piesa</button><p class="small muted center" id="dMsg"></p>`;
  const drawReady = () => {
    if (phoneAskKey !== key) return;
    box.innerHTML = `<button class="btn btn-primary btn-big" id="buzzBtn">🎤 Prinde microfonul!</button>${dunnoHtml}`;
    $('#buzzBtn').onclick = async () => {
      beep(880, 0.18); buzzVib(70);
      const msg = $('#dMsg');
      try {
        const r = await fetch(`/api/room/${code}/buzz`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name }) });
        const res = await r.json();
        if (res.won) box.innerHTML = '<p class="center"><b>Ai prins microfonul!</b> 🎤</p>';
        else if (msg) msg.textContent = r.status === 409 ? (res.error || 'prea devreme') : 'Prea târziu — a prins altcineva.';
      } catch { if (msg) msg.textContent = 'Nu am putut trimite.'; }
    };
    $('#dunnoBtn').onclick = async () => {
      try {
        const r = await fetch(`/api/room/${code}/dunno`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name }) });
        const res = await r.json();
        const msg = $('#dMsg');
        if (msg) msg.textContent = res.all ? 'Nimeni nu știe — urmează piesa următoare.' : 'Am notat.';
      } catch {}
    };
  };
  const showCount = (ms) => {
    if (phoneAskKey !== key) return;
    if (ms <= 0) { beep(990, 0.3); drawReady(); return; }
    box.innerHTML = `<p class="countdown"><b>${Math.ceil(ms / 1000)}</b></p><p class="center muted">Microfonul se deblochează…</p>`;
    beep(440, 0.08);
    setTimeout(() => showCount(ms - 1000), 1000);
  };
  if (left <= 0) drawReady(); else showCount(left);
}
// beep scurt (Web Audio) — nu aruncă dacă nu se poate
let buzzActx = null;
function beep(freq = 660, dur = 0.15, type = 'square') {
  try {
    if (!buzzActx) buzzActx = new (window.AudioContext || window.webkitAudioContext)();
    if (buzzActx.state !== 'running') buzzActx.resume();
    const t0 = buzzActx.currentTime;
    const o = buzzActx.createOscillator();
    const g = buzzActx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.18, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(buzzActx.destination);
    o.start(t0); o.stop(t0 + dur + 0.02);
  } catch {}
}
function renderPhonePlace(code, name, st) {
  const box = $('#jAsk');
  if (!box) return;
  const key = `place|${st.songId}|${st.at}`;
  if (key === phoneAskKey) return;
  phoneAskKey = key;
  const tl = st.timeline || [];
  let html = '';
  for (let i = 0; i <= tl.length; i++) {
    const lbl = i === 0 ? 'înainte de toate' : i === tl.length ? 'după toate' : 'între acestea';
    html += `<button class="btn slot" data-pslot="${i}">+ ${lbl}</button>`;
    if (i < tl.length) html += `<div class="tl-card"><b>${tl[i].year}</b> ${esc(tl[i].title)} · ${esc(tl[i].artist)}</div>`;
  }
  box.innerHTML = `<h2 class="headline">Unde intră piesa?</h2><p class="center muted">Apasă locul potrivit după anul piesei.</p>${html}<p class="small muted center" id="pMsg"></p>`;
  box.querySelectorAll('[data-pslot]').forEach((b) => {
    b.onclick = async () => {
      const msg = $('#pMsg');
      if (msg) msg.textContent = 'Trimit…';
      try {
        const r = await fetch(`/api/room/${code}/answer`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, guess: b.dataset.pslot }) });
        const res = await r.json();
        if (msg) msg.textContent = r.ok ? 'Trimis! Gazda vede poziția.' : (res.error || 'eroare');
      } catch { if (msg) msg.textContent = 'Nu am putut trimite.'; }
    };
  });
}
function renderPhoneListening(name, d) {
  const box = $('#jAsk');
  if (!box) return;
  const key = `listen|${d.state.songId}|${d.state.at}`;
  if (key === phoneAskKey) return;
  phoneAskKey = key;
  box.innerHTML = `<div class="phone-info">🎧 <b>Ascultă piesa</b><p class="small muted">Cine o recunoaște apasă pe microfonul din app.</p></div>`;
}
function renderPhoneRevealed(code, name, d) {
  const box = $('#jAsk');
  if (!box) return;
  const st = d.state;
  const key = `rev|${st.at}`;
  if (key === phoneAskKey) return;
  phoneAskKey = key;
  const so = st.song || {};
  const team = (d.teamNames && d.teamNames[st.team]) || 'Echipa';
  const disc = st.team === d.teams?.findIndex((t) => (t || []).some((n) => String(n).toLowerCase() === name.toLowerCase()));
  const full = st.correct === true && st.placed === true;
  const ico = full ? '✅ Corect! Cardul se pune' : (st.correct ? '❌ Poziție greșită — cardul nu se pune' : '❌ Greșit — cardul nu se pune');
  box.innerHTML = `<div class="reveal ${full ? 'ok' : 'bad'}">
      <p class="reveal-ico">${ico}</p>
      <p class="reveal-team">${esc(team)}${st.correct ? ' a răspuns corect' : ' n-a răspuns corect'}${st.correct ? (st.placed ? ' și a așezat bine piesa' : ' dar a așezat greșit piesa') : ''}${disc ? ' (echipa ta)' : ''}</p>
      <p class="reveal-song"><b>${esc(so.title || '')}</b><br>${esc(so.artist || '')} · <b>${esc(String(so.year || ''))}</b></p>
      <p class="small muted">Vedeți scorul sus${autoMode ? ' — următoarea rundă vine automat.' : '.'}</p>
    </div>`;
}
function renderPhoneAsk(code, name, d) {
  const st = d.state;
  if (st.phase === 'place') { renderPhonePlace(code, name, st); return; }
  const key = `${st.songId}|${st.colour}|${st.at}`;
  if (key === phoneAskKey) return;
  phoneAskKey = key;
  const box = $('#jAsk');
  if (!box) return;
  const ch = R.CHALLENGES[st.colour] || {};
  let body = '';
  if (st.colour === 'pink' || st.colour === 'blue') {
    const ph = st.colour === 'pink' ? 'Titlul piesei…' : 'Artistul / trupa…';
    body = `<input id="pIn" class="inp" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${ph}">
      <button class="btn btn-primary" id="pGo">Trimite</button>
      <p class="small muted" id="pTimer"></p>
      <p class="small muted" id="pMsg"></p>
      <button class="btn btn-ghost" id="pHint">💡 Indiciu: poza artistului</button>
      <div class="hint-art" id="pHintBox" hidden><img id="pHintImg" alt="" decoding="async"></div>`;
  } else if (st.colour === 'green') {
    body = `<div class="row"><button class="btn btn-big" id="pGroup">Grup/Trupă</button><button class="btn btn-big" id="pSolo">Solo artist</button></div>
      <p class="small muted" id="pMsg"></p>`;
  } else {
    body = `<p class="center">Cântă sau fredonează ~5 secunde, apoi spune gazdei.</p>`;
  }
  box.innerHTML = `<div class="chal bg-${st.colour}"><div class="lbl">Rândul echipei tale: ${esc(ch.label || 'Răspunde')}</div><div class="hint">${esc(ch.hint || '')}</div></div>${body}`;
  const send = async (guess) => {
    const msg = $('#pMsg');
    try {
      const r = await fetch(`/api/room/${code}/answer`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, guess }) });
      const res = await r.json();
      if (!r.ok) { if (msg) msg.textContent = res.error || 'eroare'; return; }
      if (res.ok === true) {
        confetti(70); beep(1040, 0.16, 'triangle'); buzzVib(160);
        if (msg) msg.textContent = 'Corect! Urmează: unde intră piesa.';
        const i2 = $('#pIn'); if (i2) i2.disabled = true;
        const b2 = $('#pGo'); if (b2) b2.disabled = true;
        document.querySelectorAll('.chal .btn-big, #pGroup, #pSolo').forEach((b) => { b.disabled = true; });
      } else if (res.ok === false) {
        beep(180, 0.25, 'sawtooth'); buzzVib([40, 60, 40]);
        if (msg) msg.textContent = 'Greșit — microfonul trece la echipa următoare.';
        const i2 = $('#pIn'); if (i2) i2.disabled = true;
        const b2 = $('#pGo'); if (b2) b2.disabled = true;
        const b3 = $('#pGroup'); if (b3) b3.disabled = true;
        const b4 = $('#pSolo'); if (b4) b4.disabled = true;
      }
    } catch { if (msg) msg.textContent = 'Nu am putut trimite.'; }
  };
  const go = $('#pGo');
  if (go) {
    go.onclick = () => send(($('#pIn').value || '').trim());
    const inp = $('#pIn');
    inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); go.click(); } };
  }
  const pTimer = $('#pTimer');
  if (pTimer && d.answerIn > 0) {
    const dl = Date.now() + d.answerIn;
    const upd = () => {
      const el = $('#pTimer');
      if (!el) return;
      const left = Math.max(0, Math.ceil((dl - Date.now()) / 1000));
      el.textContent = left > 0 ? `⏱ ${left}s` : '⏱ timpul a expirat';
      if (left > 0) setTimeout(upd, 500);
    };
    upd();
  }
  const ph = $('#pHint');
  if (ph) {
    const B = [22, 12, 6];
    let lvl = 0;
    ph.onclick = () => {
      const bx = $('#pHintBox');
      const im = $('#pHintImg');
      if (!im.getAttribute('src')) im.src = `/api/room/${code}/hint-art`;
      bx.hidden = false;
      im.style.filter = `blur(${B[Math.min(lvl, B.length - 1)]}px)`;
      lvl++;
      ph.textContent = lvl < B.length ? '💡 Mai puțin blur' : '💡 Indiciu: poza artistului';
    };
  }
  const g = $('#pGroup'); if (g) g.onclick = () => send('group');
  const so = $('#pSolo'); if (so) so.onclick = () => send('solo');
}
function waitJoin(code, name) {
  app.innerHTML = `<header class="hero">
      <span class="hero-mark" aria-hidden="true">${SVG.vinyl}</span>
      <h1>FlyMic</h1>
      <p class="tagline">Salut, <b>${esc(name)}</b>! Ești în cameră <b>${esc(code)}</b>.</p>
    </header>
    <p class="center muted" id="jTeam">Așteaptă să înceapă jocul…</p>
    <p class="score-line" id="jScore"></p>
    <div id="jAsk"></div>`;
  const onTick = (d) => {
          if (d.teams) {
        const my = d.teams.findIndex((t) => (t || []).some((n) => String(n).toLowerCase() === name.toLowerCase()));
        const tn = (d.teamNames && d.teamNames[my]) || (d.teams[my] && d.teams[my][0]) || `Echipa ${my + 1}`;
        const jt = $('#jTeam');
        if (jt) jt.innerHTML = my >= 0
          ? `Ești în <b>${esc(tn)}</b>: ${esc((d.teams[my] || []).join(', '))}`
          : 'Jocul a început!';
        const sc = $('#jScore');
        if (sc && d.score && Array.isArray(d.score.cards) && d.score.cards.length) {
          sc.innerHTML = 'Scor: ' + d.score.cards.map((c, i) => `<b>${esc((d.score.names && d.score.names[i]) || `Echipa ${i + 1}`)}</b> ${c}/${d.score.win}`).join(' · ');
        }
        const ask = $('#jAsk');
        if (ask) {
          if (d.state && d.state.phase === 'won') {
            const box2 = $('#jAsk');
            if (box2 && phoneAskKey !== `won|${d.state.at}`) {
              phoneAskKey = `won|${d.state.at}`;
              const w = (d.teamNames && d.teamNames[d.state.team]) || 'Echipa';
              box2.innerHTML = `<div class="reveal ok"><p class="reveal-ico">🏆 ${esc(w)} câștigă!</p><p class="reveal-team">Scor final sus. Gata de revanșă?</p></div>`;
            }
          } else if (d.state && d.state.phase === 'listening') {
            renderPhoneListening(name, d);
          } else if (d.state && d.state.phase === 'revealed') {
            renderPhoneRevealed(code, name, d);
          } else if (d.state && d.state.phase === 'catch') {
            renderPhoneBuzz(code, name, d);
          } else if (d.state && (d.state.phase === 'challenge' || d.state.phase === 'place')) {
            if (my >= 0 && (d.state.answering == null || my === d.state.answering)) renderPhoneAsk(code, name, d);
            else {
              const k2 = `wait|${d.state.phase}|${d.state.at}`;
              if (k2 !== phoneAskKey) {
                phoneAskKey = k2;
                const act = d.state.phase === 'place' ? 'așează piesa pe timeline' : 'răspunde';
                const dn = d.state.phase === 'challenge' ? `<button class="btn btn-ghost" id="dunnoBtn">🤷 Nu știu piesa</button><p class="small muted center" id="dMsg"></p>` : '';
                ask.innerHTML = `<p class="center muted">${esc((d.teamNames && d.teamNames[d.state.answering]) || `Echipa ${d.state.answering + 1}`)} ${act}…</p>${dn}`;
                const db = $('#dunnoBtn');
                if (db) db.onclick = async () => {
                  try {
                    const r = await fetch(`/api/room/${code}/dunno`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name }) });
                    const res = await r.json();
                    const m = $('#dMsg');
                    if (m) m.textContent = res.all ? 'Nimeni nu știe — urmează piesa următoare.' : 'Am notat.';
                  } catch {}
                };
              }
            }
          } else { ask.innerHTML = ''; phoneAskKey = ''; }
        }
      }
  };
  roomStream(code, onTick, 2000, () => { const jt = $('#jTeam'); if (jt) jt.textContent = 'Camera a expirat (gazda a închis jocul). Cere un cod nou.'; phoneAskKey = 'gone'; const a = $('#jAsk'); if (a) a.innerHTML = ''; });
  fetch(`/api/room/${code}`).then((r) => (r.ok ? r.json() : null)).then((d) => d && onTick(d)).catch(() => {});
}

let publicUrl = null;   // FLYMIC_PUBLIC_URL (ex. funnel Tailscale) — folosit în linkul/QR-ul invitației
function joinLink(code) {
  const base = (publicUrl || location.origin).replace(/\/+$/, '');
  return `${base}/?join=${code}`;
}
function drawInviteQr() {
  const el = $('#lbQr');
  if (!el || !lobby.code) return;
  const url = joinLink(lobby.code);
  try {
    const qr = window.qrcode(0, 'M');
    qr.addData(url, 'Byte');
    qr.make();
    el.innerHTML = qr.createSvgTag({ cellSize: 5, margin: 2, scalable: true });
  } catch { el.textContent = url; }
}
function lobbyHTML() {
  const link = lobby.code ? joinLink(lobby.code) : '';
  const list = lobby.players.length ? lobby.players.map((n) => esc(n)).join(', ') : '— încă nimeni —';
  return `<p class="small muted">Le dai linkul, fiecare își scrie numele, apoi tragi echipele la întâmplare.</p>
    ${lobby.code ? `<div class="qr" id="lbQr" aria-label="Cod QR pentru a intra în joc"></div>` : ''}
    ${lobby.code ? `<input readonly id="lbLink" value="${esc(link)}">` : ''}
    <button class="btn" id="lbMake">${lobby.code ? 'Link nou' : 'Creează link pentru jucători'}</button>
    <p class="small" id="lbPlayers">Jucători: ${list}</p>
    <button class="btn" id="lbTeams" ${lobby.players.length < 2 ? 'disabled' : ''}>Confirmă echipele (un jucător = o echipă)</button>`;
}
function wireLobby() {
  drawInviteQr();
  const mk = $('#lbMake');
  if (mk) mk.onclick = async () => {
    if (lobby.timer) { clearInterval(lobby.timer); lobby.timer = null; }
    try {
      const r = await fetch('/api/room', { method: 'POST' });
      const d = await r.json();
      lobby = { code: d.code, players: [], timer: null, teams: null };
      try { localStorage.setItem('flymic.room.v1', d.code); } catch {}
      renderSetup();
      lobby.timer = setInterval(async () => {
        if (game && game.phase && game.phase !== 'won' && lobby.teams) return;   // jocul e în curs — nu mai re-randa setup-ul
        try {
          const rr = await fetch(`/api/room/${lobby.code}`);
          if (!rr.ok) return;
          const dd = await rr.json();
          if (dd.players.length !== lobby.players.length) {
            lobby.players = dd.players;
            renderSetup();   // re-randează: cardul trece automat pe „Echipe: Robica · Noel"
          }
        } catch {}
      }, 1500);
    } catch (e) { flash = 'Nu am putut crea camera.'; renderSetup(); }
  };
  const tb = $('#lbTeams');
  if (tb) tb.onclick = async () => {
    const teams = makeTeams(lobby.players);
    if (teams.length < 2) return;
    tempNames = teams.map((t) => teamLabel(t));
    tempCount = teams.length;
    lobby.teams = teams;
    saveSetup();
    try { await fetch(`/api/room/${lobby.code}/teams`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ teams, names: tempNames }) }); } catch {}
    flash = `Echipe: ${teams.map((t) => teamLabel(t)).join(' · ')}`;
    renderSetup();
  };
}

const restartHTML = () => `<div class="footer-restart"><button class="btn btn-ghost btn-restart" id="restart">↺ Joc nou (restart)</button></div>`;
function wireRestart() {
  const b = $('#restart');
  if (!b) return;
  b.onclick = () => {
    const now = Date.now();
    if (restartArm && now - restartArm < 3000) {
      restartArm = 0;
      game = null;
      songs = activeSongs();
      placeReady = false;
      flash = '';
      spinstop();
      stopAudio();
      save();
      render();
      return;
    }
    restartArm = now;
    b.textContent = '↺ Sigur? Apasă din nou';
    b.classList.add('btn-bad');
    setTimeout(() => {
      restartArm = 0;
      if (b.isConnected) {
        b.textContent = '↺ Joc nou (restart)';
        b.classList.remove('btn-bad');
      }
    }, 3000);
  };
}

function renderSetup() {
  const optsOpen = !!app.querySelector('details.options[open]');
  const fixedTeams = !!lobby.code && Array.isArray(lobby.teams) && lobby.teams.length >= 2;
  const autoTeams = fixedTeams || (lobby.code && lobby.players.length >= 2 && !lobby.teams);
  const preTeams = fixedTeams ? lobby.teams : (autoTeams ? makeTeams(lobby.players) : null);
  if (autoTeams) { tempCount = preTeams.length; tempNames = preTeams.map((t) => teamLabel(t)); }
  const inputs = autoTeams
    ? `<p class="auto-teams">${fixedTeams ? 'Echipe' : `${lobby.players.length} jucători → <b>${preTeams.length} echipe</b>`}: ${preTeams.map((t) => esc(teamLabel(t))).join(' · ')}</p>${lobby.players.length > 8 ? `<p class="small muted">Primii 8 intră în echipe; restul se alătură la o echipă.</p>` : ''}`
    : [...Array(tempCount).keys()]
      .map((i) => `<label for="n${i}">Echipa ${i + 1}</label>
      <input type="text" id="n${i}" value="${esc(tempNames[i])}" maxlength="16">`)
      .join('');
  const seg = autoTeams ? '' : [2, 3, 4]
    .map((n) => `<button type="button" class="seg-btn${n === tempCount ? ' seg-on' : ''}" data-count="${n}">${n} echipe</button>`)
    .join('');
  app.innerHTML = `
    <header class="hero">
      <span class="hero-mark" aria-hidden="true">${SVG.vinyl}</span>
      <h1>FlyMic</h1>
      <p class="tagline">Hitster Flying Mic cu muzica ta</p>
      <p class="count-pill">${songs.length} piese</p>
    </header>
    ${flash ? `<p class="flash">${esc(flash)}</p>` : ''}
    <div class="card">
      ${autoTeams ? '' : `<label class="first">Câte echipe jucător?</label>\n      <div class="seg" id="teamCount">${seg}</div>`}
      ${inputs}
      <button class="btn btn-primary btn-big" id="start">Începe jocul</button>
      <p class="hint">Fiecare echipă primește o piesă de start cu anul vizibil. Primul la ${R.WIN_CARDS} piese ordonate corect câștigă.</p>
      <button type="button" class="link-btn js-help">Cum se joacă?</button>
    </div>
    <details class="fold options"${optsOpen ? ' open' : ''}>
      <summary>Opțiuni</summary>
      <div class="opt-block filters">
        <h3 class="opt-title">Filtre</h3>
        <label class="small">Artiști (despărțiți cu virgulă)</label>
        <input id="fArt" class="inp" autocomplete="off" value="${esc(filters.artists)}" placeholder="Eminem, AC/DC, Biggie">
        <div id="fArtHits" class="artist-box"></div>
        <label class="small">Preseturi rapide</label>
        <div class="chips" id="fPre">${PRESETS.map((p, i) => `<button type="button" class="btn chip" data-preset="${i}">${esc(p.name)}</button>`).join('')}</div>
        <div class="chips" id="fDec">${DECADES.map((d) => `<button type="button" class="btn chip ${filters.decades.includes(d) ? 'on' : ''}" data-dec="${d}">${String(d).slice(2)}s</button>`).join('')}</div>
        <div class="chips" id="fGen">${GENRES.map((g) => `<button type="button" class="btn chip ${filters.genres.includes(g) ? 'on' : ''}" data-gen="${g}">${g}</button>`).join('')}</div>
        <p class="small muted" id="fCount"></p>
      </div>
      <div class="opt-block mix">
        <h3 class="opt-title">Mix piese</h3>
        <p class="small muted">Proporția surselor în joc (se normalizează; 0 = scoate sursa).</p>
        <div class="mix-row"><span>Hitster (open-source)</span><input type="number" id="mxH" class="inp" min="0" max="100" value="${mix.hitster}"></div>
        <div class="mix-row"><span>Biblioteca mea</span><input type="number" id="mxP" class="inp" min="0" max="100" value="${mix.playlist}"></div>
        <div class="mix-row"><span>Spotify (sesiune)</span><input type="number" id="mxS" class="inp" min="0" max="100" value="${mix.spotify}"></div>
        <p class="small muted" id="mxInfo"></p>
      </div>
      <div class="opt-block lobby">
        <h3 class="opt-title">Jucători pe telefoanele lor</h3>
        ${lobbyHTML()}
      </div>
      <div class="opt-block buzz">
        <h3 class="opt-title">Mod de joc</h3>
        <label class="check-row"><input type="checkbox" id="buzzChk"${buzzMode ? ' checked' : ''}> Fără lansator fizic — apasă pe microfon în app</label>
        <p class="small muted">Primul care apasă „🎤 Prinde microfonul" pe telefonul lui primește microfonul. Merge cu cameră + echipe formate.</p>
        <label class="check-row"><input type="checkbox" id="autoChk"${autoMode ? ' checked' : ''}> Auto-pilot — rundele merg singure (lansare + runda următoare)</label>
        <label class="check-row"><input type="checkbox" id="openChk"${openMode ? ' checked' : ''}> Toți scriu simultan (fără prins microfonul și fără cântat/fredonat)</label>
        <label class="small">Numele tău (joci și tu, de pe telefonul acesta)</label>
        <div class="row"><input id="lbMe" class="inp" autocomplete="off" value="${esc(hostName)}" placeholder="ex: Andrei"><button class="btn" id="lbMeGo">Intru și eu</button></div>
        <p class="small muted" id="lbMeMsg"></p>
      </div>
      <div class="opt-block addpl">
        <h3 class="opt-title">Playlist Spotify</h3>
        <p class="small muted">Lipește linkul unui playlist public (open.spotify.com/playlist/...). Piesele se adaugă la bibliotecă (dubstep-ul e sărit automat) și intră pe loc în pool.</p>
        <input id="spUrl" class="inp" autocomplete="off" placeholder="https://open.spotify.com/playlist/...">
        <div class="row"><button class="btn" id="spGo">Importă doar pentru jocul ăsta</button><button class="btn btn-ghost" id="spLib">Adaugă permanent în bibliotecă</button></div>
        <p class="small" id="spMsg">${spotifySession.key ? `Playlist Spotify în joc: <b>${spotifySession.count}</b> piese — doar sesiunea asta.` : ''}</p>
        ${spotifySession.key ? '<button class="btn btn-ghost" id="spDrop">Scoate playlistul Spotify</button>' : ''}
      </div>
    </details>`;
  const readNames = () => {
    for (let i = 0; i < tempCount; i++) {
      const el = $(`#n${i}`);
      if (el) tempNames[i] = el.value.trim() || `Echipa ${i + 1}`;
    }
    saveSetup();
  };
  for (let i = 0; i < tempCount; i++) {
    const el = $(`#n${i}`);
    if (el) el.oninput = () => { tempNames[i] = el.value.trim() || `Echipa ${i + 1}`; saveSetup(); };
  }
  $$('[data-count]').forEach((b) => {
    b.onclick = () => {
      readNames();
      tempCount = Number(b.dataset.count);
      saveSetup();
      renderSetup();
    };
  });
  $('#start').onclick = () => {
    readNames();
    startGame();
  };
  const updCount = updateFilterCount;
  const hitsEl = $('#fArtHits');
  if (hitsEl) hitsEl.addEventListener('click', (e) => {
    const add = e.target.closest('[data-art-add]');
    if (add) { addArtist(add.dataset.artAdd); return; }
    const rm = e.target.closest('[data-art-rm]');
    if (rm) removeArtist(rm.dataset.artRm);
  });
  $('#fArt') && ($('#fArt').oninput = (e) => { filters.artists = e.target.value; saveFilters(); updCount(); });
  const openChk = $('#openChk');
  if (openChk) openChk.onchange = () => {
    openMode = openChk.checked;
    try { localStorage.setItem('flymic.open.v1', openMode ? '1' : '0'); } catch {}
  };
  const autoChk = $('#autoChk');
  if (autoChk) autoChk.onchange = () => {
    autoMode = autoChk.checked;
    try { localStorage.setItem('flymic.auto.v1', autoMode ? '1' : '0'); } catch {}
  };
  const lbMeGo = $('#lbMeGo');
  if (lbMeGo) lbMeGo.onclick = async () => {
    const nm = ($('#lbMe').value || '').trim();
    if (!nm) return;
    if (!lobby.code) return ($('#lbMeMsg').textContent = 'Creează întâi camera.');
    hostName = nm;
    try { localStorage.setItem('flymic.hostname.v1', nm); } catch {}
    const r = await fetch(`/api/room/${lobby.code}/join`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: nm }) });
    if (r.ok) {
      if (!lobby.players.some((x) => x.toLowerCase() === nm.toLowerCase())) lobby.players.push(nm);
      $('#lbMeMsg').textContent = `Okay, ${nm} — ești în joc.`;
      setTimeout(() => renderSetup(), 500);
    } else $('#lbMeMsg').textContent = 'Nu am putut intra.';
  };
  const buzzChk = $('#buzzChk');
  if (buzzChk) buzzChk.onchange = () => {
    buzzMode = buzzChk.checked;
    try { localStorage.setItem('flymic.buzz.v1', buzzMode ? '1' : '0'); } catch {}
  };
  $$('[data-preset]').forEach((b) => {
    b.onclick = () => {
      const pr = PRESETS[Number(b.dataset.preset)];
      if (!pr) return;
      filters.genres = pr.genres.slice();
      filters.decades = pr.decades.slice();
      filters.artists = pr.artists || '';
      saveFilters();
      renderSetup();
    };
  });
  $$('[data-dec]').forEach((b) => {
    b.onclick = () => {
      const d = Number(b.dataset.dec);
      filters.decades = filters.decades.includes(d) ? filters.decades.filter((x) => x !== d) : [...filters.decades, d];
      b.classList.toggle('on', filters.decades.includes(d));
      saveFilters();
      updCount();
    };
  });
  $$('[data-gen]').forEach((b) => {
    b.onclick = () => {
      const g = b.dataset.gen;
      filters.genres = filters.genres.includes(g) ? filters.genres.filter((x) => x !== g) : [...filters.genres, g];
      b.classList.toggle('on', filters.genres.includes(g));
      saveFilters();
      updCount();
    };
  });
  updCount();
  wireLobby();
  const saveMix = () => { try { localStorage.setItem('flymic.mix.v1', JSON.stringify(mix)); } catch {} };
  for (const [id, key] of [['mxH', 'hitster'], ['mxP', 'playlist'], ['mxS', 'spotify']]) {
    const el = $(`#${id}`);
    if (el) el.oninput = () => { mix[key] = Math.max(0, Math.min(100, Number(el.value) || 0)); saveMix(); };
  }
  const mxInfo = $('#mxInfo');
  if (mxInfo) {
    const c = { hitster: allSongs.filter((s) => s.source !== 'playlist' && s.source !== 'spotify').length, playlist: allSongs.filter((s) => s.source === 'playlist').length, spotify: allSongs.filter((s) => s.source === 'spotify').length };
    mxInfo.textContent = `Disponibil: ${c.hitster} hitster · ${c.playlist} bibliotecă · ${c.spotify} spotify`;
  }
  const spImport = async (mode) => {
    const url = ($('#spUrl')?.value || '').trim();
    const msg = $('#spMsg');
    if (!/spotify\.com\/playlist\//.test(url)) { msg.textContent = 'Pune un link de playlist Spotify.'; return; }
    msg.textContent = 'Import… poate dura până la un minut.';
    try {
      const r = await fetch(mode === 'session' ? '/api/spotify/session' : '/api/playlist/spotify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ url }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'eroare');
      if (mode === 'session') {
        mergeSpotify(d.songs);
        spotifySession = { key: d.key, count: d.count };
        try { localStorage.setItem('flymic.spotify.v1', JSON.stringify(spotifySession)); } catch {}
        msg.textContent = `${d.count} piese din Spotify — doar jocul ăsta.`;
        flash = `Playlist Spotify în joc: ${d.count} piese (sesiune)`;
        setTimeout(() => render(), 600);
      } else {
        msg.textContent = `+${d.added} piese adăugate · bibliotecă ${d.total} · pool ${d.pool}`;
        const c = await fetch('/api/catalog');
        const data = await c.json();
        allSongs = data.songs;
        songs = activeSongs();
        byId = new Map(allSongs.map((s) => [s.id, s]));
        flash = `Bibliotecă actualizată: ${songs.length} piese în pool`;
        setTimeout(() => render(), 800);
      }
    } catch (e) {
      msg.textContent = 'Eroare: ' + e.message;
    }
  };
  const spGo = $('#spGo');
  if (spGo) spGo.onclick = () => { spGo.disabled = true; spImport('session').finally(() => { spGo.disabled = false; }); };
  const spLib = $('#spLib');
  if (spLib) spLib.onclick = () => { spLib.disabled = true; spImport('library').finally(() => { spLib.disabled = false; }); };
  const spDrop = $('#spDrop');
  if (spDrop) spDrop.onclick = () => {
    allSongs = allSongs.filter((s) => s.source !== 'spotify');
    songs = activeSongs();
    byId = new Map(allSongs.map((s) => [s.id, s]));
    spotifySession = { key: null, count: 0 };
    try { localStorage.removeItem('flymic.spotify.v1'); } catch {}
    renderSetup();
  };
}

function renderIdle() {
  app.innerHTML = `
    ${topbarHTML()}
    ${scoreHTML()}
    <h2 class="headline">Gata de o piesă nouă?</h2>
    ${flash ? `<p class="flash">${esc(flash)}</p>` : ''}
    <button class="btn btn-primary btn-big" id="next">${SVG.play} Piesa următoare</button>
    <p class="lead">Muzica pornește imediat. Cine o recunoaște apasă pe butonul de pe bază.</p>
    ${restartHTML()}`;
  $('#next').onclick = nextSong;
  wireRestart();
}

function renderListening() {
  app.innerHTML = `
    ${topbarHTML()}
    ${scoreHTML()}
    ${stepHTML(1, 'Pasul 1 din 5')}
    <h2 class="headline">Ascultă piesa</h2>
    <p class="lead">${autoPilot() && buzzMode ? 'Ascultă — când se lansează, primul care apasă pe microfon în app prinde piesa.' : 'Cine o recunoaște apasă pe butonul de pe bază.'}</p>
    <div class="card player">
      <div class="progress"><i id="pg"></i></div>
      <p class="status" id="audioStatus">…</p>
      <button class="btn btn-big" id="playBtn">${SVG.play} Ascultă piesa</button>
    </div>
    ${spinning ? `<div class="wheel bg-pink" id="wheel"><div class="record"><span class="lbl">ROZ</span></div></div>` : autoPilot() ? `<p class="center muted" id="autoWait">🎡 Se lansează automat…</p>` : `<button class="btn btn-primary btn-big" id="launch">${SVG.mic} Am recunoscut — LANSAT!</button>`}
    ${spinning || autoPilot() ? '' : `<button class="btn btn-ghost" id="skip">Nimeni nu recunoaște — piesa următoare</button>`}
    ${restartHTML()}`;

  // după reload în mijlocul rundei, audio nu are src: îl pregătim pentru butonul „Ascultă piesa”
  if (game.current && audio.dataset.songId !== game.current) {
    audio.dataset.songId = game.current;
    audio.src = `/api/preview/${game.current}`;
  }
  if (!spinning) pushListeningState();
  $('#playBtn').onclick = playOrReplay;
  if (autoPilot() && !spinning) {
    if (audio.paused) setTimeout(() => { if (game && game.phase === 'listening' && audio.paused) playOrReplay(); }, 300);
    setTimeout(() => { if (game && game.phase === 'listening' && !spinning) doLaunch(); }, 2500);
  }
  const launch = $('#launch');
  if (launch) launch.onclick = doLaunch;
  const skip = $('#skip');
  if (skip) skip.onclick = () => skipToNext('');
  wireRestart();
}

function renderCatch() {
  const ch = R.CHALLENGES[game.colour];
  const buttons = game.names
    .map((name, i) => `<button class="btn btn-big team-btn" data-team="${i}"><span class="team-idx">${i + 1}</span><span class="team-name">${esc(name)}</span><span class="team-cards">${game.timelines[i].length}/${R.WIN_CARDS}</span></button>`)
    .join('');
  app.innerHTML = `
    ${topbarHTML()}
    ${scoreHTML()}
    ${stepHTML(2, 'Pasul 2 din 5')}
    <h2 class="headline">Cine a prins microfonul?</h2>
    <p class="center"><span class="pill bg-${game.colour}">${LABELS[game.colour]}</span></p>
    <p class="lead">Culoarea bazei → provocarea: <b>${esc(ch.label)}</b></p>
    ${buzzMode && lobby.code && lobby.teams ? '<p class="center"><span class="pill">🎤 Pe telefoane: primul care apasă „Prinde microfonul"</span></p>' : ''}
    ${buzzMode && lobby.code && lobby.teams && hostName && myTeamIndex() >= 0 ? `<button class="btn btn-primary btn-big" id="hostBuzz">🎤 Prinde microfonul (${esc(hostName)})</button>` : ''}
    ${buzzMode && lobby.code && lobby.teams ? `<p class="small muted center" id="dunnoLine">🤷 Nu știu piesa: 0/${(lobby.teams || []).flat().length}</p><button class="btn btn-ghost" id="hostDunno">🤷 Nu știu piesa</button><p class="small muted center" id="hostBuzzMsg"></p>` : ''}
    ${buttons}
    <button class="btn btn-ghost" id="miss">Microfonul a căzut — reia lansarea</button>
    ${restartHTML()}`;
  $$('[data-team]').forEach((b) => {
    b.onclick = () => {
      game = R.catchBy(game, Number(b.dataset.team));
      save();
      render();
    };
  });
  pushCatchState();
  const hd = $('#hostDunno');
  if (hd) hd.onclick = async () => {
    if (!hostName) return;
    try { await fetch(`/api/room/${lobby.code}/dunno`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: hostName }) }); } catch {}
    const m = $('#hostBuzzMsg'); if (m) m.textContent = 'Am notat.';
  };
  const hb = $('#hostBuzz');
  if (hb) {
    const armAt = (roomStateAt || Date.now()) + 3000;
    const updHb = () => {
      const left = Math.max(0, armAt - Date.now());
      if (left > 0) {
        hb.disabled = true;
        hb.textContent = `🎤 Se deblochează în ${Math.ceil(left / 1000)}…`;
        setTimeout(updHb, 250);
      } else if (hb.disabled) {
        hb.disabled = false;
        hb.textContent = `🎤 Prinde microfonul (${hostName})`;
      }
    };
    updHb();
  }
  if (hb) hb.onclick = async () => {
    try {
      const r = await fetch(`/api/room/${lobby.code}/buzz`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: hostName }) });
      const d = await r.json();
      if (!r.ok) { $('#hostBuzzMsg').textContent = d.error || 'nope'; return; }
      if (d.won) { $('#hostBuzzMsg').textContent = 'Ai prins microfonul!'; }
      else $('#hostBuzzMsg').textContent = `A prins ${d.buzz.name}.`;
    } catch {}
  };
  $('#miss').onclick = () => {
    game = R.missedCatch(game);
    save();
    render();
  };
  wireRestart();
}

function renderChallenge() {
  warmArt(game && game.current);
  const ch = R.CHALLENGES[game.colour];
  const word = CHANCE_WORDS[game.attempts] || `Șansa ${game.attempts}`;
  const open = game.answering == null;
  const who = open ? 'toți' : esc(game.names[game.answering]);
  app.innerHTML = `
    ${topbarHTML()}
    ${scoreHTML()}
    ${stepHTML(3, 'Pasul 3 din 5')}
    ${flash ? `<p class="flash">${esc(flash)}</p>` : ''}
    <h2 class="headline">${open ? 'Toți scriu răspunsul' : (game.attempts === 1 ? `Răspunde: ${who}` : `${word}: ${who}`)}</h2>
    ${open ? '<p class="center muted small">Fiecare echipă scrie pe telefonul ei — prima echipă cu răspunsul corect câștigă piesa.</p>' : ''}
    <div class="chal bg-${game.colour}">
      <div class="lbl">${esc(ch.label)}</div>
      <div class="hint">${esc(ch.hint)}</div>
    </div>
    <div class="answerbar">${answerUIHTML()}</div>
    <button class="btn btn-ghost btn-answer" id="showAnswer" aria-expanded="false" aria-controls="answerBox">Arată răspunsul</button>
    <div class="answer-box" id="answerBox" role="status" aria-live="polite" hidden></div>
    <button class="btn btn-ghost" id="hintBtn">Indiciu: poza artistului</button>
    <div class="hint-art" id="hintArt" hidden><img id="hintImg" alt="" decoding="async"></div>
    ${game.colour === 'yellow' ? `<button class="btn" id="pause">Pauză muzică</button>` : ''}
    ${restartHTML()}`;
  if (game.colour === 'yellow') {
    audio.pause(); // regula: muzica se oprește înainte de a cânta/fredona
    $('#pause').onclick = () => audio.pause();
  }
  // „Arată răspunsul" — îl apasă doar cine validează; textul se pune în DOM abia la tap (fără spoilere)
  const showAns = $('#showAnswer');
  const ansBox = $('#answerBox');
  if (showAns && ansBox) {
    showAns.onclick = () => {
      if (!ansBox.hidden) {
        ansBox.hidden = true;
        ansBox.innerHTML = '';
        showAns.textContent = 'Arată răspunsul';
        showAns.setAttribute('aria-expanded', 'false');
        return;
      }
      const s = songOf(game.current);
      if (!s) return;
      let label = 'Răspunsul';
      let value = '';
      if (game.colour === 'pink') { label = 'Titlul piesei'; value = s.title; }
      else if (game.colour === 'blue') { label = 'Artistul'; value = s.artist; }
      else if (game.colour === 'green') { label = 'Răspunsul'; value = s.group ? 'Grup/Trupă' : 'Solo artist'; }
      else { label = 'Piesa'; value = `${s.title} — ${s.artist}`; }
      showAns.textContent = 'Ascunde răspunsul';
      showAns.setAttribute('aria-expanded', 'true');
      ansBox.innerHTML = `<p class="answer-label">${esc(label)}</p><p class="answer-text">${esc(value)}</p>`;
      ansBox.hidden = false;
    };
  }
  const hintBtn = $('#hintBtn');
  const hintBox = $('#hintArt');
  const hintImg = $('#hintImg');
  if (hintBtn && hintBox && hintImg) {
    const song = songOf(game.current);
    const B = [18, 11, 5, 0];
    let lvl = 0;
    hintImg.dataset.fb = song && song.art ? `/api/art/${encodeURIComponent(song.art)}` : '';
    hintImg.onerror = () => {
      if (hintImg.dataset.fb && hintImg.src.indexOf(hintImg.dataset.fb) < 0) { hintImg.src = hintImg.dataset.fb; return; }
      hintBtn.hidden = true;
      hintBox.hidden = true;
    };
    hintBtn.onclick = () => {
      if (!hintImg.getAttribute('src')) hintImg.src = `/api/artist-art?name=${encodeURIComponent(song.artist)}`;
      lvl = Math.min(B.length, lvl + 1);
      hintBox.hidden = false;
      hintImg.style.filter = `blur(${B[lvl - 1]}px)`;
      hintBtn.textContent = lvl < B.length ? 'Mai puțin blur' : 'Indiciu: poza artistului';
    };
  }
  if (lobby.code && lobby.teams) {
    const ht = document.createElement('p');
    ht.id = 'hTimer';
    ht.className = 'small muted center';
    app.appendChild(ht);
    const line = document.createElement('p');
    line.id = 'roomAns';
    line.className = 'small muted center';
    app.appendChild(line);
    pushChallengeState();
    const hT = $('#hTimer');
    if (hT) {
      let left = Math.ceil(CHAL_MS / 1000);
      hT.textContent = `⏱ ${left}s`;
      const iv = setInterval(() => {
        const el = $('#hTimer');
        if (!el || !game || game.phase !== 'challenge') { clearInterval(iv); return; }
        left -= 1;
        el.textContent = left > 0 ? `⏱ ${left}s` : '⏱ timpul a expirat';
        if (left <= 0) clearInterval(iv);
      }, 1000);
    }
    chalTimer = setTimeout(() => {
      chalTimer = null;
      if (!game || game.phase !== 'challenge') return;
      const out = game.answering == null ? 'toți' : game.names[game.answering];
      game = game.answering == null
        ? R.answer({ ...game, attempts: game.timelines.length }, false)
        : R.answer(game, false);
      save();
      if (game.phase === 'challenge') flash = `⏱ Timpul a expirat pentru ${out} — a doua șansă: ${game.names[game.answering]}`;
      else flash = `⏱ Timpul a expirat pentru ${out}`;
      render();
    }, CHAL_MS);
  } else {
    clearRoomState();
  }
  wireAnswer();
  wireRestart();
}

// ---------- sincronizare cu telefoanele (camera) ----------
let roomAnswerTimer = null;
let chalTimer = null;
const CHAL_MS = 30000;
let roomStateAt = 0;
// abonare la cameră: SSE dacă e disponibil (instant — toți văd provocarea în același moment), altfel polling
function roomStream(code, onData, fallbackMs, onGone) {
  let es = null; let iv = null; let stopped = false;
  const stop = () => { stopped = true; if (es) { try { es.close(); } catch {} es = null; } if (iv) { clearInterval(iv); iv = null; } };
  const poll = async () => {
    try {
      const r = await fetch(`/api/room/${code}`);
      if (r.status === 404) { stop(); if (onGone) onGone(); return; }
      if (r.ok) onData(await r.json());
    } catch {}
  };
  const startFallback = () => {
    if (iv || stopped) return;
    iv = setInterval(poll, fallbackMs || 2000);
  };
  if (window.EventSource) {
    try {
      es = new EventSource(`/api/room/${code}/events`);
      es.onmessage = (e) => { try { onData(JSON.parse(e.data)); } catch {} };
      es.onerror = () => {
        // SSE căzut: verificăm dacă mai există camera — dacă da, trecem pe polling; dacă nu, ne oprim
        if (!es) return;
        poll();
        if (!stopped) startFallback();
      };
    } catch { startFallback(); }
  } else startFallback();
  return { stop };
}
function stopRoomAnswerPoll() {
  if (roomAnswerTimer) { if (typeof roomAnswerTimer.stop === 'function') roomAnswerTimer.stop(); else clearInterval(roomAnswerTimer); roomAnswerTimer = null; }
}
function clearRoomState() {
  stopRoomAnswerPoll();
  if (!lobby.code || !roomStateAt) return;
  roomStateAt = 0;
  fetch(`/api/room/${lobby.code}/state`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ clear: true }) }).catch(() => {});
}
let lastScoreSent = '';
function pushRoomScore() {
  if (!lobby.code || !game || !Array.isArray(game.timelines)) return;
  const payload = { names: game.names, cards: game.timelines.map((t) => t.length), win: R.WIN_CARDS };
  const key = JSON.stringify(payload);
  if (key === lastScoreSent) return;
  lastScoreSent = key;
  fetch(`/api/room/${lobby.code}/score`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) }).catch(() => { lastScoreSent = ''; });
}
function roomPollStart() {
  stopRoomAnswerPoll();
  if (!lobby.code) return;
  const onData = (d) => {
    if (!game || !lobby.code) { stopRoomAnswerPoll(); return; }
    if (game.phase !== 'challenge' && game.phase !== 'place' && game.phase !== 'catch') { stopRoomAnswerPoll(); return; }
      const dl = $('#dunnoLine');
      if (dl) {
        const total = (lobby.teams || []).flat().length || 0;
        dl.textContent = total ? `🤷 Nu știu piesa: ${(d.dunno || []).length}/${total}` : '';
      }
      if (d.dunnoAll) {
        clearRoomState();
        skipToNext('Nimeni nu știe piesa — urmează piesa următoare');
        return;
      }
      if (game.phase === 'catch') {
        if (!d.buzz || typeof d.buzz.team !== 'number') return;
        clearRoomState();
        game = R.catchBy(game, d.buzz.team);
        save();
        render();
        return;
      }
      const since = d.state?.at || roomStateAt;
      const list = (d.answers || []).filter((a) => a.at > since);
      const last = list.find((a) => a.ok === true) || list[list.length - 1];
      if (!last) return;
      roomStateAt = last.at;
      if (game.phase === 'place') {
        if (last.slot == null) return;
        clearRoomState();
        game = R.place(game, allSongs, Number(last.slot));
        save();
        placeReady = false;
        render();
        return;
      }
      const line = $('#roomAns');
      const team = game.names[game.answering];
      if (last.ok === true) {
        if (line) line.textContent = `${team} a răspuns „${last.guess}" — corect!`;
        clearRoomState();
        if (game.answering == null) {
          const t = Number.isInteger(last.team) ? last.team : (lobby.teams || []).findIndex((x) => (x || []).some((n) => String(n).toLowerCase() === String(last.name).toLowerCase()));
          game = { ...game, answering: t >= 0 ? t : 0 };
        }
        answerAndRender(true);
      } else if (game.answering == null && last.ok === false) {
        if (line) line.textContent = `${team} a răspuns „${last.guess}" — greșit.`;
      } else if (last.ok === false && game.phase === 'challenge') {
        clearRoomState();
        game = R.answer(game, false);
        save();
        flash = game.phase === 'challenge'
          ? `❌ ${team}: „${last.guess}" — greșit. A doua șansă: ${game.names[game.answering]}`
          : `❌ ${team}: „${last.guess}" — greșit.`;
        render();
      }
  };
  roomAnswerTimer = roomStream(lobby.code, onData, 1500, () => { stopRoomAnswerPoll(); lobby.code = null; try { localStorage.removeItem('flymic.room.v1'); } catch {} });
}
function pushChallengeState() {
  if (!lobby.code) return;
  roomStateAt = Date.now();
  fetch(`/api/room/${lobby.code}/state`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ phase: 'challenge', colour: game.colour, answering: game.answering, songId: game.current }),
  }).catch(() => {});
  roomPollStart();
}
const autoPilot = () => autoMode && !!lobby.code && !!lobby.teams;
// jucătorii din cameră → echipe: câte 2 pe echipă, 2..4 echipe (7 jucători → 3 echipe: 3/2/2)
function makeTeams(players) {
  const list = players.slice(0, 8);
  const n = Math.max(2, Math.min(4, Math.floor(list.length / 2) || 2));
  const teams = Array.from({ length: n }, () => []);
  list.forEach((nm, i) => teams[i % n].push(nm));
  return teams;
}
const teamLabel = (t) => (t || []).join(' & ').slice(0, 24) || 'Echipa';
function myTeamIndex() {
  if (!hostName || !lobby.teams) return -1;
  return lobby.teams.findIndex((t) => (t || []).some((n) => String(n).toLowerCase() === hostName.toLowerCase()));
}
function pushListeningState() {
  if (!lobby.code || !lobby.teams) return;
  stopRoomAnswerPoll();
  roomStateAt = Date.now();
  fetch(`/api/room/${lobby.code}/state`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ phase: 'listening', songId: game.current }),
  }).catch(() => {});
}
function pushRevealedState() {
  if (!lobby.code || !lobby.teams || !game.last) return;
  stopRoomAnswerPoll();
  roomStateAt = Date.now();
  fetch(`/api/room/${lobby.code}/state`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ phase: 'revealed', songId: game.last.songId, colour: game.colour, team: game.placementTeam ?? game.catcher, correct: game.last.correct, placed: game.last.placed }),
  }).catch(() => {});
}
function pushCatchState() {
  if (!lobby.code || !lobby.teams || !buzzMode) return;
  stopRoomAnswerPoll();
  roomStateAt = Date.now();
  fetch(`/api/room/${lobby.code}/state`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ phase: 'catch', colour: game.colour, songId: game.current }),
  }).catch(() => {});
  roomPollStart();
}
function pushPlaceState() {
  if (!lobby.code || !lobby.teams) return;
  const team = game.placementTeam;
  const tl = (game.timelines[team] || []).map((id) => { const x = songOf(id) || {}; return { year: x.year || 0, title: x.title || '', artist: x.artist || '' }; });
  clearRoomState();
  roomStateAt = Date.now();
  fetch(`/api/room/${lobby.code}/state`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ phase: 'place', answering: team, songId: game.current, slots: tl.length + 1, timeline: tl }),
  }).catch(() => {});
  roomPollStart();
}

// răspunsul pe culori: roz// răspunsul pe culori: roz = scrie titlul, albastru = scrie artistul, verde = alege Grup/Trupă sau Solo
function answerUIHTML() {
  if (game.colour === 'green') {
    return `<div class="row">
      <button class="btn btn-big" id="pickGroup">Grup/Trupă</button>
      <button class="btn btn-big" id="pickSolo">Solo artist</button>
    </div>`;
  }
  if (game.colour === 'pink' || game.colour === 'blue') {
    const ph = game.colour === 'pink' ? 'Scrie titlul piesei…' : 'Scrie numele artistului…';
    return `<div class="answer-in">
        <input id="ansIn" class="inp" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="${ph}">
        <button class="btn btn-primary" id="ansGo">Verifică</button>
      </div>
      <p class="small muted" id="ansMsg"></p>
      <button class="btn btn-bad" id="no">${SVG.xmark} Nu știm — Greșit</button>`;
  }
  return `<div class="row">
      <button class="btn btn-big btn-good" id="ok">${SVG.check} Corect</button>
      <button class="btn btn-big btn-bad" id="no">${SVG.xmark} Greșit</button>
    </div>`;
}

function answerAndRender(ok) {
  if (ok) { confetti(80); beep(1040, 0.14, 'triangle'); } else { beep(180, 0.25, 'sawtooth'); }
  if (ok && game.phase === 'challenge' && game.answering == null) {
    // „toți scriu" + răspuns dat direct pe laptopul gazdei: echipa gazdei e cea care a răspuns
    const t = myTeamIndex();
    game = { ...game, answering: t >= 0 ? t : 0 };
  }
  game = R.answer(game, ok);
  save();
  render();
}

function wireAnswer() {
  const okBtn = $('#ok');
  if (okBtn) okBtn.onclick = () => answerAndRender(true);
  const noBtn = $('#no');
  if (noBtn) noBtn.onclick = () => answerAndRender(false);
  const groupBtn = $('#pickGroup');
  if (groupBtn) {
    const s = songOf(game.current);
    groupBtn.onclick = () => answerAndRender(Boolean(s && s.group));
    $('#pickSolo').onclick = () => answerAndRender(Boolean(s && !s.group));
    return;
  }
  const goBtn = $('#ansGo');
  if (goBtn) {
    const input = $('#ansIn');
    const msg = $('#ansMsg');
    const kind = game.colour === 'pink' ? 'title' : 'artist';
    const run = () => {
      const s = songOf(game.current);
      if (!s) return;
      const guess = input.value.trim();
      if (!guess) { msg.textContent = 'Scrie un răspuns.'; input.focus(); return; }
      const ok = kind === 'artist' ? checkArtist(guess, s.artist) : checkAnswer('title', guess, s.title);
      if (ok) { answerAndRender(true); return; }
      msg.textContent = 'Nu e destul de aproape — mai încearcă.';
      input.select();
      input.focus();
    };
    goBtn.onclick = run;
    input.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); run(); } };
    setTimeout(() => { if (!game.answeredTyping) { try { input.focus(); } catch {} } }, 60);
  }
}

function renderPlace() {
  warmArt(game && game.current);
  const team = game.placementTeam;
  if (!placeReady) {
    app.innerHTML = `
      ${topbarHTML()}
      ${scoreHTML()}
      ${stepHTML(4, 'Pasul 4 din 5')}
      <h2 class="headline">Dă telefonul echipei ${esc(game.names[team])}</h2>
      <p class="lead">${lobby.code && lobby.teams ? 'Aleg locul pe telefonul lor (sau apasă aici pe „Suntem gata").' : 'Doar ei aleg locul piesei pe timeline — nimeni nu vede titlul încă.'}</p>
      <button class="btn btn-primary btn-big" id="ready">Suntem gata</button>
      ${restartHTML()}`;
    pushPlaceState();
    $('#ready').onclick = () => {
      placeReady = true;
      render();
    };
    wireRestart();
    return;
  }
  const tl = game.timelines[team];
  let html = '';
  for (let i = 0; i <= tl.length; i++) {
    const label = i === 0 ? 'înainte de toate' : i === tl.length ? 'după toate' : 'între acestea';
    html += `<button class="slot" data-slot="${i}"><span class="slot-plus">+</span>${label}</button>`;
    if (i < tl.length) {
      const s = songOf(tl[i]);
      html += `<div class="tl-card tl-big"><b>${s.year}</b> ${esc(s.title)} · ${esc(s.artist)}</div>`;
    }
  }
  if (lobby.code && lobby.teams) pushPlaceState();
  app.innerHTML = `
    ${topbarHTML()}
    ${stepHTML(4, `Pasul 4 din 5 · ${game.names[team]}`)}
    <h2 class="headline">Unde intră piesa?</h2>
    <p class="lead">Apasă pe locul potrivit după anul piesei.</p>
    <div class="timeline-pick">${html}</div>
    ${restartHTML()}`;
  $$('[data-slot]').forEach((b) => {
    b.onclick = () => {
      game = R.place(game, allSongs, Number(b.dataset.slot));
      save();
      placeReady = false;
      render();
    };
  });
  wireRestart();
}

const warmedArt = new Set();
function warmArt(id) {
  const s = id ? songOf(id) : null;
  if (!s || !s.art || warmedArt.has(s.id)) return;
  warmedArt.add(s.id);
  const im = new Image();
  im.src = `/api/art/${encodeURIComponent(s.id)}`;
}

function renderRevealed() {
  const s = songOf(game.last.songId);
  const good = game.last.correct && game.last.placed;
  const msg = !game.last.correct
    ? 'Nimeni nu a răspuns corect'
    : game.last.placed
      ? 'Poziție corectă — cardul rămâne!'
      : 'Poziție greșită — cardul se aruncă';
  app.innerHTML = `
    ${topbarHTML()}
    ${stepHTML(5, 'Pasul 5 din 5')}
    <h2 class="headline">Rezultatul rundei</h2>
    <div class="card reveal center">
      <span class="badge ${good ? 'badge-good' : 'badge-bad'}">${good ? SVG.check : SVG.xmark} ${msg}</span>
      ${s.art ? `<div class="cover-wrap"><span class="cover-ph" aria-hidden="true">${SVG.vinyl}</span><img class="cover" src="/api/art/${s.id}" alt="" onload="this.parentNode.classList.add('loaded')" onerror="this.parentNode.classList.add('failed')"></div>` : ''}
      <h2>${esc(s.title)}</h2>
      <div class="artist">${esc(s.artist)}</div>
      <div class="type">${s.group ? 'Grup/Trupă' : 'Solo artist'}</div>
      <div class="year">${s.year}</div>
    </div>
    ${scoreHTML()}
    <button class="btn btn-primary btn-big" id="next">Runda următoare</button>
    ${restartHTML()}`;
  pushRevealedState();
  $('#next').onclick = () => {
    game = R.nextRound(game);
    save();
    nextSong(); // trage piesa următoare și pornește muzica din același tap
  };
  if (autoPilot()) {
    setTimeout(() => {
      const b = $('#next');
      if (b && game && game.phase === 'revealed') b.click();
    }, 5000);
  }
  wireRestart();
}

function pushWonState() {
  if (!lobby.code || !lobby.teams || game.winner == null) return;
  stopRoomAnswerPoll();
  fetch(`/api/room/${lobby.code}/state`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ phase: 'won', team: game.winner }),
  }).catch(() => {});
}
function renderWon() {
  pushWonState();
  const s = game.last ? songOf(game.last.songId) : null;
  app.innerHTML = `
    ${topbarHTML()}
    <div class="trophy" aria-hidden="true">${SVG.trophy}</div>
    <h2 class="headline">${esc(game.names[game.winner])} câștigă!</h2>
    ${s ? `<div class="card center win-song"><b>${s.year}</b> · ${esc(s.title)} — ${esc(s.artist)}</div>` : ''}
    ${scoreHTML(true)}
    <button class="btn btn-primary btn-big" id="rematch">Rematch — aceleași echipe</button>
    <button class="btn" id="newgame">Joc nou (alt setup)</button>`;
  const winKey = `${game.winner}:${game.timelines.map((t) => t.length).join('-')}`;
  if (winSounded !== winKey) { winSounded = winKey; playFanfare(); }
  $('#rematch').onclick = () => {
    tempNames = game.names.slice();
    tempCount = game.names.length;
    saveSetup();
    game = null;
    save();
    stopAudio();
    startGame();
  };
  $('#newgame').onclick = () => {
    game = null;
    songs = activeSongs();
    save();
    stopAudio();
    render();
  };
}

// mică fanfară (Web Audio, fără fișiere) la ecranul de victorie
let winSounded = null;
function playFanfare() {
  try {
    if (!actx) return;
    if (actx.state !== 'running') actx.resume();
    const t0 = actx.currentTime + 0.03;
    [523.25, 659.25, 783.99, 1046.5].forEach((fr, i) => {
      const o = actx.createOscillator();
      const g = actx.createGain();
      o.type = 'triangle';
      o.frequency.value = fr;
      g.gain.setValueAtTime(0.0001, t0 + i * 0.15);
      g.gain.exponentialRampToValueAtTime(0.22, t0 + i * 0.15 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.15 + 0.55);
      o.connect(g).connect(actx.destination);
      o.start(t0 + i * 0.15);
      o.stop(t0 + i * 0.15 + 0.6);
    });
  } catch {}
}

function render() {
  if (chalTimer) { clearTimeout(chalTimer); chalTimer = null; }
  if (!game || !['challenge', 'catch', 'listening', 'revealed', 'won'].includes(game.phase)) clearRoomState();
  pushRoomScore();
  restartArm = 0;
  if (!game) return renderSetup();
  switch (game.phase) {
    case 'idle': return renderIdle();
    case 'listening': return renderListening();
    case 'catch': return renderCatch();
    case 'challenge': return renderChallenge();
    case 'place': return renderPlace();
    case 'revealed': return renderRevealed();
    case 'won': return renderWon();
    default: return renderSetup();
  }
}

// ---------- boot ----------
(async function boot() {
  try {
    try {
      const c = await fetch('/api/config');
      if (c.ok) publicUrl = (await c.json()).publicUrl || null;
    } catch {}
    try {
      const savedCode = localStorage.getItem('flymic.room.v1');
      if (savedCode) {
        const rr = await fetch(`/api/room/${savedCode}`);
        if (rr.ok) {
          const d = await rr.json();
          lobby = { code: savedCode, players: d.players || [], timer: null, teams: d.teams || null };
        } else localStorage.removeItem('flymic.room.v1');
      }
    } catch {}
    const r = await fetch('/api/catalog');
    const data = await r.json();
    allSongs = data.songs;
    songs = activeSongs();          // filtrul salvat se aplică și după reload / la reluarea unui joc
    byId = new Map(allSongs.map((s) => [s.id, s]));
    const joinCode = new URLSearchParams(location.search).get('join');
    if (joinCode) { renderJoin(joinCode.toUpperCase()); return; }
    // playlistul Spotify de sesiune se re-încarcă după refresh (pieselor le vine și genul de la server)
    try {
      const sp = JSON.parse(localStorage.getItem('flymic.spotify.v1') || 'null');
      if (sp?.key) {
        const sr = await fetch(`/api/spotify/${sp.key}`);
        if (sr.ok) {
          const d = await sr.json();
          mergeSpotify(d.songs);
          spotifySession = { key: d.key, count: d.count };
        } else {
          localStorage.removeItem('flymic.spotify.v1');
        }
      }
    } catch {}
  } catch {
    app.innerHTML = '<p class="center">Nu am putut încărca catalogul.</p>';
    return;
  }
  try {
    buzzMode = localStorage.getItem('flymic.buzz.v1') === '1';
    openMode = localStorage.getItem('flymic.open.v1') === '1';
    autoMode = localStorage.getItem('flymic.auto.v1') === '1';
    hostName = localStorage.getItem('flymic.hostname.v1') || '';
    try { const mm = JSON.parse(localStorage.getItem('flymic.mix.v1') || 'null'); if (mm) mix = { hitster: Number(mm.hitster) || 0, playlist: Number(mm.playlist) || 0, spotify: Number(mm.spotify) || 0 }; } catch {}
  } catch {}
  game = load();
  if (game) {
    let ok = false;
    try {
      const n = Array.isArray(game.names) ? game.names.length : 0;
      ok =
        n >= 2 &&
        n <= 4 &&
        Array.isArray(game.timelines) &&
        game.timelines.length === n &&
        game.timelines.every((t) => Array.isArray(t)) &&
        Array.isArray(game.used);
      if (ok) {
        const ids = [...game.timelines.flat(), ...(game.current ? [game.current] : [])];
        ok = ids.every((id) => byId.has(id));
      }
    } catch {
      ok = false;
    }
    if (!ok) {
      game = null;
      songs = activeSongs();
      save();
    }
  }
  render();
  if (game?.phase === 'listening') startAudio();
})();

// ===== dopamină: confetti + vibrație =====
function confetti(n = 90) {
  try {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let c = document.getElementById('confetti');
    if (!c) { c = document.createElement('canvas'); c.id = 'confetti'; document.body.appendChild(c); }
    c.width = window.innerWidth; c.height = window.innerHeight;
    const ctx = c.getContext('2d');
    const cols = ['#ff5d8f', '#4f9dff', '#35c26b', '#ffc93c', '#b07cff', '#ff8a3c'];
    const P = Array.from({ length: n }, () => ({
      x: c.width / 2 + (Math.random() - 0.5) * c.width * 0.5,
      y: c.height * 0.42 + (Math.random() - 0.5) * 60,
      vx: (Math.random() - 0.5) * 9, vy: -6 - Math.random() * 8,
      s: 4 + Math.random() * 7, r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.35,
      col: cols[Math.floor(Math.random() * cols.length)], life: 70 + Math.random() * 40,
    }));
    const step = () => {
      ctx.clearRect(0, 0, c.width, c.height);
      let alive = 0;
      for (const p of P) {
        p.vy += 0.42; p.x += p.vx; p.y += p.vy; p.vx *= 0.992; p.r += p.vr; p.life -= 1;
        if (p.life > 0 && p.y < c.height + 30) alive++;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.globalAlpha = Math.max(0, Math.min(1, p.life / 40));
        ctx.fillStyle = p.col; ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * 0.6); ctx.restore();
      }
      if (alive > 0) requestAnimationFrame(step);
      else { ctx.clearRect(0, 0, c.width, c.height); c.remove(); }
    };
    requestAnimationFrame(step);
  } catch {}
}
const buzzVib = (pat) => { try { if (navigator.vibrate) navigator.vibrate(pat); } catch {} };

function mergeSpotify(list) {
  const have = new Set(allSongs.map((s) => s.id));
  allSongs = [...allSongs, ...(list || []).filter((s) => !have.has(s.id))];
  songs = activeSongs();
  byId = new Map(allSongs.map((s) => [s.id, s]));
}
function mixForGame() {
  const has = (src) => allSongs.some((s) => (src === 'hitster' ? s.source !== 'playlist' && s.source !== 'spotify' : s.source === src));
  const m = {
    hitster: has('hitster') ? Math.max(0, Number(mix.hitster) || 0) : 0,
    playlist: has('playlist') ? Math.max(0, Number(mix.playlist) || 0) : 0,
    spotify: has('spotify') ? Math.max(0, Number(mix.spotify) || 0) : 0,
  };
  const tot = m.hitster + m.playlist + m.spotify;
  if (tot <= 0) return null;
  return { hitster: m.hitster / tot, playlist: m.playlist / tot, spotify: m.spotify / tot };
}
