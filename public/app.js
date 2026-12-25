import * as R from './js/rules.mjs';

const STORE_KEY = 'flymic.game.v1';
const app = document.getElementById('app');
const audio = document.getElementById('clip');

const LABELS = { pink: 'ROZ', blue: 'ALBASTRU', green: 'VERDE', yellow: 'GALBEN' };

let songs = [];
let byId = new Map();
let game = null;
let spinning = false;
let placeReady = false;
let tempNames = ['Echipa 1', 'Echipa 2'];
let flash = '';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const songOf = (id) => byId.get(id);
const $ = (sel) => app.querySelector(sel);
const $$ = (sel) => [...app.querySelectorAll(sel)];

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
  return pl >= 100 ? 0.5 : 0;
}

// ---------- audio ----------
function stopAudio() {
  audio.pause();
  audio.removeAttribute('src');
  audio.dataset.songId = '';
}
function startAudio() {
  if (!game?.current) return;
  audio.dataset.songId = game.current;
  audio.src = `/api/preview/${game.current}`;
  audio.currentTime = 0;
  audio.play().catch(() => {});
}
audio.addEventListener('timeupdate', () => {
  const bar = $('#pg');
  if (bar && audio.duration) bar.style.width = `${Math.min(100, (audio.currentTime / audio.duration) * 100)}%`;
  const pp = $('#pp');
  if (pp) pp.textContent = audio.paused ? '▶' : '⏸';
});
audio.addEventListener('error', () => {
  if (game?.phase === 'listening' && audio.dataset.songId === game.current) {
    skipToNext('Piesa nu are preview — o sărim.');
  }
});

// ---------- actions ----------
function startGame() {
  try {
    game = R.createGame({ songs, names: tempNames, playlistShare: defaultPlaylistShare() });
  } catch (e) {
    flash = 'Nu am destule piese în pool.';
    render();
    return;
  }
  save();
  render();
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
}
function skipToNext(msg) {
  if (!game) return;
  flash = msg || '';
  stopAudio();
  game = R.skipUnavailable(game);
  save();
  render();
  setTimeout(() => { flash = ''; nextSong(); }, 500);
}
function doLaunch() {
  if (!game || game.phase !== 'listening' || spinning) return;
  spinning = true;
  render();
  const wheel = $('#wheel');
  let i = 0;
  const t = setInterval(() => {
    i = (i + 1) % R.COLOURS.length;
    if (wheel) {
      wheel.className = `wheel bg-${R.COLOURS[i]}`;
      wheel.textContent = LABELS[R.COLOURS[i]];
    }
  }, 140);
  setTimeout(() => {
    clearInterval(t);
    spinning = false;
    game = R.launch(game);
    save();
    render();
  }, 2000);
}

// ---------- render helpers ----------
function timelinesHTML() {
  if (!game) return '';
  const rows = [0, 1].map((i) => {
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
  return `<div class="timelines">${rows.join('')}</div>`;
}

function renderSetup() {
  app.innerHTML = `
    <div class="center">
      <h1>🎤 FlyMic</h1>
      <p class="muted">Hitster Flying Mic cu muzica ta — ${songs.length} piese în pool</p>
    </div>
    ${flash ? `<p class="center muted">${esc(flash)}</p>` : ''}
    <div class="card">
      <label for="n1">Echipa 1</label>
      <input type="text" id="n1" value="${esc(tempNames[0])}" maxlength="16">
      <label for="n2">Echipa 2</label>
      <input type="text" id="n2" value="${esc(tempNames[1])}" maxlength="16">
      <button class="btn btn-primary btn-big" id="start">Împarte cardurile</button>
      <p class="small muted">Fiecare echipă primește un card de start, cu anul vizibil. Echipa cu anul mai mic începe.</p>
    </div>`;
  $('#start').onclick = () => {
    tempNames = [$('#n1').value.trim() || 'Echipa 1', $('#n2').value.trim() || 'Echipa 2'];
    startGame();
  };
}

function renderIdle() {
  const round = Math.max(1, game.used.length - 1);
  app.innerHTML = `
    <h2 class="center">Runda ${round}</h2>
    ${flash ? `<p class="center muted">${esc(flash)}</p>` : ''}
    ${timelinesHTML()}
    <button class="btn btn-primary btn-big" id="next">🎤 Piesa următoare</button>`;
  $('#next').onclick = nextSong;
}

function renderListening() {
  const dur = audio.duration && Number.isFinite(audio.duration) ? '' : '';
  app.innerHTML = `
    ${timelinesHTML()}
    ${flash ? `<p class="center muted">${esc(flash)}</p>` : ''}
    <div class="card center">
      <p class="muted small">Ascultă piesa. Cine o recunoaște apasă pe buton!</p>
      <div class="audio-bar">
        <button class="btn" id="pp" style="width:64px;flex:none">▶</button>
        <div class="progress"><i id="pg"></i></div>
        <button class="btn" id="re" style="width:64px;flex:none">↻</button>
      </div>
      <p class="muted small">${dur}clip de 30 de secunde · fără titlu, fără spoilere</p>
    </div>
    ${spinning ? `<div class="wheel bg-pink" id="wheel">ROZ</div>` : `<button class="btn btn-primary btn-big" id="launch">🎤 LANSAT!</button>`}
    ${spinning ? '' : `<button class="btn btn-ghost" id="skip">Nimeni nu apasă — piesa următoare</button>`}`;

  const pp = $('#pp');
  if (pp) pp.textContent = audio.paused ? '▶' : '⏸';
  if (pp) pp.onclick = () => (audio.paused ? audio.play().catch(() => {}) : audio.pause());
  const re = $('#re');
  if (re) re.onclick = () => { audio.currentTime = 0; audio.play().catch(() => {}); };
  const launch = $('#launch');
  if (launch) launch.onclick = doLaunch;
  const skip = $('#skip');
  if (skip) skip.onclick = () => skipToNext('');
}

function renderCatch() {
  app.innerHTML = `
    ${timelinesHTML()}
    <div class="wheel bg-${game.colour}" id="colourBox">${LABELS[game.colour]}</div>
    <h2 class="center">Cine a prins microfonul?</h2>
    <button class="btn btn-big" data-team="0">${esc(game.names[0])}</button>
    <button class="btn btn-big" data-team="1">${esc(game.names[1])}</button>
    <button class="btn btn-ghost" id="miss">A căzut microfonul — reia</button>`;
  $$('[data-team]').forEach((b) => {
    b.onclick = () => {
      game = R.catchBy(game, Number(b.dataset.team));
      save();
      render();
    };
  });
  $('#miss').onclick = () => {
    game = R.missedCatch(game);
    save();
    render();
  };
}

function renderChallenge() {
  const ch = R.CHALLENGES[game.colour];
  const second = game.attempts === 2;
  app.innerHTML = `
    ${timelinesHTML()}
    <div class="chal bg-${game.colour}">
      <div class="lbl">${esc(ch.label)}</div>
      <div class="hint">${esc(ch.hint)}</div>
    </div>
    <p class="center muted">${second ? 'A doua șansă' : 'Răspunde'}: <b>${esc(game.names[game.answering])}</b></p>
    ${game.colour === 'yellow' ? `<button class="btn" id="pause">⏸ Pauză muzică</button>` : ''}
    <div class="row">
      <button class="btn btn-good" id="ok">✅ Corect</button>
      <button class="btn btn-bad" id="no">❌ Greșit</button>
    </div>`;
  if (game.colour === 'yellow') $('#pause').onclick = () => audio.pause();
  $('#ok').onclick = () => { game = R.answer(game, true); save(); render(); };
  $('#no').onclick = () => { game = R.answer(game, false); save(); render(); };
}

function renderPlace() {
  const team = game.placementTeam;
  if (!placeReady) {
    app.innerHTML = `
      ${timelinesHTML()}
      <div class="card center">
        <h2>Dă telefonul echipei ${esc(game.names[team])}</h2>
        <p class="muted">Fără să se uite la titlu — doar la anii de pe timeline!</p>
        <button class="btn btn-primary btn-big" id="ready">Gata → alege poziția</button>
      </div>`;
    $('#ready').onclick = () => { placeReady = true; render(); };
    return;
  }
  const tl = game.timelines[team];
  let html = '';
  for (let i = 0; i <= tl.length; i++) {
    const label = i === 0 ? 'înainte de toate' : i === tl.length ? 'după toate' : 'între acestea';
    html += `<button class="slot" data-slot="${i}">▲ ${label}</button>`;
    if (i < tl.length) {
      const s = songOf(tl[i]);
      html += `<div class="tl-card" style="font-size:16px;padding:10px 12px"><b>${s.year}</b> ${esc(s.title)} · ${esc(s.artist)}</div>`;
    }
  }
  app.innerHTML = `
    <h2 class="center">Unde intră piesa? <span class="muted small">(${esc(game.names[team])})</span></h2>
    ${html}`;
  $$('[data-slot]').forEach((b) => {
    b.onclick = () => {
      game = R.place(game, songs, Number(b.dataset.slot));
      save();
      placeReady = false;
      render();
    };
  });
}

function renderRevealed() {
  const s = songOf(game.last.songId);
  const good = game.last.correct && game.last.placed;
  const msg = !game.last.correct
    ? '❌ Nimeni nu a răspuns corect — cardul se aruncă'
    : game.last.placed
      ? '✅ Corect — cardul intră pe timeline!'
      : '❌ Poziție greșită — cardul se aruncă';
  app.innerHTML = `
    <div class="card reveal center">
      <span class="badge ${good ? 'badge-good' : 'badge-bad'}">${good ? 'Card câștigat' : 'Aruncat'}</span>
      <img class="cover" src="/api/art/${s.id}" alt="" onerror="this.style.display='none'">
      <h2>${esc(s.title)}</h2>
      <div class="artist">${esc(s.artist)}</div>
      <div class="year">${s.year}</div>
      <p class="muted">${msg}</p>
    </div>
    ${timelinesHTML()}
    <button class="btn btn-primary btn-big" id="next">Runda următoare</button>`;
  $('#next').onclick = () => {
    game = R.nextRound(game);
    save();
    render();
  };
}

function renderWon() {
  const s = game.last ? songOf(game.last.songId) : null;
  app.innerHTML = `
    <h1 class="center">🏆</h1>
    <h2 class="center">${esc(game.names[game.winner])} câștigă!</h2>
    ${s ? `<div class="card center"><b>${s.year}</b> · ${esc(s.title)} — ${esc(s.artist)}</div>` : ''}
    ${timelinesHTML()}
    <button class="btn btn-primary btn-big" id="newgame">Joc nou</button>`;
  $('#newgame').onclick = () => {
    game = null;
    save();
    stopAudio();
    render();
  };
}

function render() {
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
    const r = await fetch('/api/catalog');
    const data = await r.json();
    songs = data.songs;
    byId = new Map(songs.map((s) => [s.id, s]));
  } catch (e) {
    app.innerHTML = '<p class="center">Nu am putut încărca catalogul.</p>';
    return;
  }
  game = load();
  if (game) {
    const ids = [...game.timelines.flat(), ...(game.current ? [game.current] : [])];
    if (ids.some((id) => !byId.has(id))) {
      game = null;
      save();
    }
  }
  render();
})();
