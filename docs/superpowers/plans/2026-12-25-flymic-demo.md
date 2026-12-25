# FlyMic demo — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Demo funcțional FlyMic — joc web Hitster Flying Mic cu pool din `catalog.json` open-source (4 860 piese), preview 30s în browser, motor de reguli complet, server Node pe homelab + microfon/bază 3D printabile în STL. Playlistul personal se adaugă când vine linkul.

**Architecture:** Node 26 + Express stateless (catalog + proxy preview/art), SPA vanilla JS (ECMAScript modules, zero build), motor de reguli pur partajat între teste Node și browser, CAD parametric JSCAD (`@jscad/modeling`) care exportă STL.

**Tech Stack:** Node 26 (ESM, `node:test`, `node:http`, `node:zlib`), Express 5, vanilla JS/CSS, JSCAD (`@jscad/modeling`, `@jscad/stl-serializer`), Docker.

**Spec:** `docs/superpowers/specs/2026-12-25-flymic-design.md`

## Global Constraints

- Fără chei API, fără conturi, fără login; audio = doar preview-uri publice 30s (Deezer/iTunes).
- Fără spoilere: titlul/artistul/anul nu apar în DOM înainte de faza `revealed`.
- Pool = `data/pool.json` (generat de `scripts/build-pool.mjs` din `catalog.json` + `artist-types.json` + `year-overrides.json` + `data/overrides.json` + opțional `data/playlist.json`).
- Date persistente în `FLYMIC_DATA_DIR` (default `./data`; în container `/app/data`).
- UI numai în română, mobile-first, butoane mari, temă închisă cu accente calde.
- Cod ESM peste tot; importuri relative cu extensie `.mjs`/`.js`.
- Căile din proiect: `server/`, `public/`, `scripts/`, `cad/`, `test/`, `stl/`, `data/` (gitignored).
- Port server: 8901 (env `PORT`), container `flymic`.

## Review Focus

1. Piesă fără preview disponibil → server răspunde 404 JSON `{error:'unavailable'}`; UI trece automat la următoarea piesă (nu blocă jocul).
2. Chei de cale periculoase în `:id` (ex. `../`) → `GET /api/preview/..%2f..%2fx` sau `/api/art/` trebuie să dea 404, nu citi fișiere din afara `data/`.
3. `place` cu slot invalid sau repetat (dublu-tap) → engine respinge (fără card dublat în timeline).
4. Pool cu câmpuri lipsă (`deezerId:null`, `art:null`, playlist fără an) → build-ul și serverul nu crapă.
5. Rotație/refresh în mijlocul rundei → starea din `localStorage` revine fidel (faza și cardul curent se păstrează).

---

### Task 1: Schelet proiect + pool builder

**Files:**
- Create: `package.json`, `.gitignore`
- Create: `server/pool.mjs`
- Create: `scripts/build-pool.mjs`
- Create: `test/pool.test.mjs`
- Create: `data/.gitkeep`

**Interfaces:**
- Produces:
  - `normalizeTitle(s: string) → string` (lowercase, fără diacritice `normalize('NFD')` + strip `\p{M}`, fără `(Remaster…)` / `feat. …`, colaps spații, trim)
  - `buildPool({catalog, artistTypes, yearOverrides, overrides, playlist}) → PoolSong[]`
  - `PoolSong = {id, title, artist, year, group, art, deezerId, isrc, source:'hitster'|'playlist'}`
  - `loadPool(dataDir) → Promise<PoolSong[]>` (citește `<dataDir>/pool.json`; aruncă dacă lipsește)
- Reguli build:
  - hitster: un rând din `catalog.songs`; `id = song.id`; `group`: dacă `artistTypes.artists[normalizeArtist(artist)]` există → valoarea lui, altfel `song.group`; `year`: `yearOverrides.songs[normalizeTitle(title)+'|'+normalizeArtist(artist)]` dacă există, altfel `song.year`; apoi `overrides[id]` peste tot.
  - playlist: `id = 'p-' + sha1(normalizeTitle(title)+'|'+normalizeArtist(artist)).slice(0,10)`; sare dacă `(title,artist)` există deja; `year` obligatoriu (int) — altfel rândul se exclude; `group = e.group ?? false`; `source:'playlist'`.
  - dedupe pe `normalizeTitle(title)+'|'+normalizeArtist(artist)` (primul câștigă); păstrează doar `1950 <= year <= 2026`; sortare crescătoare după `id`.
  - `normalizeArtist(s)` = lowercase, păstrează diacriticele (doar trim + colaps spații).

- [ ] **Step 1: package.json + .gitignore**

`package.json`:
```json
{
  "name": "flymic",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "start": "node server/index.mjs",
    "test": "node --test test/",
    "pool": "node scripts/build-pool.mjs",
    "cad": "node scripts/cad.mjs"
  },
  "dependencies": {
    "express": "^5.1.0",
    "@jscad/modeling": "^2.12.4",
    "@jscad/stl-serializer": "^2.1.21"
  }
}
```
`.gitignore`: `node_modules/`, `data/`, `!data/.gitkeep`, `.env`.

- [ ] **Step 2: Testul care pică (`test/pool.test.mjs`)**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeTitle, buildPool } from '../server/pool.mjs';

test('normalizeTitle curăță diacritice, remaster și feat', () => {
  assert.equal(normalizeTitle('  Cântec (Remastered 2011) feat. X '), 'cantec');
});

test('buildPool: group din artistTypes, year din yearOverrides, overrides manuale, dedupe, filtru an, playlist', () => {
  const catalog = { songs: [
    { id: 's1', title: 'Call Me', artist: 'Blondie', year: 1980, group: false, art: 'a', deezerId: 1, isrc: 'I1' },
    { id: 's2', title: 'Make It Easy on Yourself', artist: 'The Walker Brothers', year: 1951, group: true, art: 'b', deezerId: 2, isrc: 'I2' },
    { id: 's3', title: 'Fara an', artist: 'X', year: 1900, group: false, art: null, deezerId: null, isrc: null },
    { id: 's4', title: 'Duplicat', artist: 'Y', year: 2000, group: false, art: null, deezerId: null, isrc: null },
  ]};
  const artistTypes = { artists: { 'blondie': { group: true } } };
  const yearOverrides = { songs: { 'make it easy on yourself|the walker brothers': 1965 } };
  const overrides = { s4: { year: 2001 } };
  const playlist = [
    { title: 'Duplicat', artist: 'Y', year: 2000, group: false },
    { title: 'Piesa Mea', artist: 'Ar', year: 2010, group: true },
    { title: 'Fara an', artist: 'Z', year: null, group: false },
  ];
  const pool = buildPool({ catalog, artistTypes, yearOverrides, overrides, playlist });
  const byId = Object.fromEntries(pool.map(s => [s.id, s]));
  assert.equal(pool.length, 4); // s1, s2, s4(2001), + piesa playlist
  assert.equal(byId.s1.group, true);
  assert.equal(byId.s2.year, 1965);
  assert.equal(byId.s4.year, 2001);
  const mine = pool.find(s => s.source === 'playlist');
  assert.equal(mine.title, 'Piesa Mea');
  assert.equal(mine.year, 2010);
  assert.ok(mine.id.startsWith('p-'));
  assert.equal(pool.filter(s => s.title === 'Duplicat').length, 1);
});
```

- [ ] **Step 3: Rulează testul → FAIL** (`npm test` → `ERR_MODULE_NOT_FOUND`/`normalizeTitle is not a function`).

- [ ] **Step 4: Implementează `server/pool.mjs`**

Semnături ca în Interfaces. `createHash('sha1')` din `node:crypto`. `loadPool(dataDir)` citește `path.join(dataDir,'pool.json')`.

- [ ] **Step 5: `scripts/build-pool.mjs`**

CLI: `node scripts/build-pool.mjs [--data DIR] [--offline]`:
1. `DATA = --data || process.env.FLYMIC_DATA_DIR || 'data'`; mkdir `DATA/src`.
2. Descarcă în `data/src/` dacă nu există (sau `--refresh`): `catalog.json`, `artist-types.json`, `year-overrides.json` de la `https://raw.githubusercontent.com/Dealwirth/hitster-web/main/data/<file>` (fetch global, timeout 60s).
2b. `--offline` folosește doar ce e deja în `data/src/`.
3. Citește `data/playlist.json` și `data/overrides.json` dacă există (altfel `[]`/`{}`).
4. `pool = buildPool(...)` → scrie `data/pool.json`; printează: `pool: N piese (hitster X, playlist Y), ani 1950..2026`.

- [ ] **Step 6: `npm test` → PASS; rulează `node scripts/build-pool.mjs` → pool.json ≥ 4 800 piese (fără playlist).**

- [ ] **Step 7: Commit** (`git add` fișierele task-ului; mesaj `feat: pool builder + catalog import`).

---

### Task 2: Preview service (audio 30s cu cache)

**Files:**
- Create: `server/preview.mjs`
- Test: `test/preview.test.mjs`

**Interfaces:**
- `createPreviewService({dataDir, fetchImpl = fetch, deezerBase = 'https://api.deezer.com', itunesBase = 'https://itunes.apple.com'}) →
  { resolve(song): Promise<{available:true, file:string, mime:string, source:'deezer'|'itunes'} | {available:false}>, prefetch(songs: PoolSong[]): void }`
- Fișiere cache: `dataDir/previews/<songId>.<mp3|m4a>` + `dataDir/previews/<songId>.json` (`{available, mime, source, matched}`).
- Ordine rezolvare: (1) `deezerId` → `GET {deezerBase}/track/<id>` → câmp `preview` → mp3; (2) iTunes Search `{itunesBase}/search?term=<artist> <title>&entity=song&limit=5&country=US` → scor = 0.6·similitudineTitle + 0.4·similitudineArtist (normalizate, token-based Jaccard pe cuvinte) → accept doar ≥ 0.55 → `previewUrl` → m4a; (3) Deezer Search `{deezerBase}/search?q=track:"<title>" artist:"<artist>"&limit=5` → același prag → `preview`. Orice eroare HTTP/timeout (AbortSignal.timeout(5000)) → pasul următor; dacă niciunul → `{available:false}`.
- Dedupe: promisiuni in-flight per songId; `prefetch` aruncă în gol.

- [ ] **Step 1: Teste (`test/preview.test.mjs`)** — 4 teste:
  1. deezerId prezent + răspuns `{preview:'https://cdn/p.mp3'}` și al doilea fetch întoarce bytes `mp3bytes` → `resolve` întoarce `{available:true, source:'deezer', mime:'audio/mpeg'}`; fișierul conține `mp3bytes`; al doilea apel NU mai face fetch.
  2. deezerId lipsă/eroare → iTunes Search cu 2 rezultate, unul potrivit (`trackName:'Call Me'`, `artistName:'Blondie'`, `previewUrl`) → `{source:'itunes', mime:'audio/mp4'}`.
  3. nimic găsit → `{available:false}` + `data/previews/<id>.json` cu `available:false`.
  4. rezultat iTunes cu titlu complet diferit (`Another Song`) → respins, `{available:false}`.
  Implementare test: `fakeFetch(url)` care întoarce `new Response(JSON.stringify(...))` / `new Response(Buffer.from('mp3bytes'))`; `dataDir = fs.mkdtempSync(path.join(os.tmpdir(),'flymic-'))`.

- [ ] **Step 2: Rulează → FAIL.**
- [ ] **Step 3: Implementează `server/preview.mjs`** (clase/serve; fără dependențe noi).
- [ ] **Step 4: `npm test` → PASS.**
- [ ] **Step 5: Verificare live pe o piesă reală** (snippet Node cu `fetchImpl=fetch` pe `{id:'s0002', artist:'The Walker Brothers', title:'Make It Easy on Yourself', deezerId:105362644}` → `available:true`, fișier > 10 KB).
- [ ] **Step 6: Commit.**

---

### Task 3: Parserii de playlist (Spotify embed + Apple Music)

**Files:**
- Create: `server/playlist.mjs`
- Create: `test/playlist.test.mjs`, `test/fixtures/spotify-embed.html`, `test/fixtures/apple-playlist.html`

**Interfaces:**
- `parseSpotifyEmbed(html: string) → {name:string, tracks:[{title, artist, spotifyId}]}`
  - extrage JSON-ul din `<script id="__NEXT_DATA__" type="application/json">…</script>`, găsește recursiv primul `trackList`; fiecare: `title`, `subtitle` → artist, `uri` (`spotify:track:<id>` → `spotifyId`).
- `parseAppleMusicPage(html: string) → {name:string, tracks:[{title, artist, album, year}]}`
  - extrage blocurile `<script type="application/ld+json">…</script>`; ia obiectul cu `@type` în `MusicPlaylist`/`MusicAlbum`/`ItemList`; `name` = numele playlistului; `tracks` din `track.itemListElement` sau `tracks` (obiecte cu `name`, `byArtist[0].name`, `album`…); `year` = primele 4 cifre din `datePublished` (sau null).
- `detectPlaylistUrl(url: string) → 'spotify'|'apple'|null` (`open.spotify.com/playlist/` sau `music.apple.com/`).

- [ ] **Step 1: Fixtures** — `test/fixtures/spotify-embed.html`: minimal, `<script id="__NEXT_DATA__" type="application/json">{"props":{"pageProps":{"state":{"data":{"entity":{"name":"Test List","trackList":[{"title":"Song A","subtitle":"Artist A","uri":"spotify:track:abc123"},{"title":"Song B","subtitle":"Artist B","uri":"spotify:track:def456"}]}}}}}}</script>` (fără rest de HTML).
  `test/fixtures/apple-playlist.html`: `<script type="application/ld+json">{"@type":"MusicPlaylist","name":"Apple Test","track":[{"@type":"MusicRecording","name":"Song C","byArtist":[{"@type":"MusicGroup","name":"Band C"}],"album":{"name":"Alb","datePublished":"1987-05-01"}}]}</script>`
  (parserul acceptă și `tracks`/`itemListElement`/`track` — normalizare `const arr = obj.tracks || obj.track || obj.itemListElement || []`).
- [ ] **Step 2: Testele** (3): spotify embed → 2 track-uri cu artist/spotifyId; apple → 1 track cu year 1987; `detectPlaylistUrl` pentru ambele + un URL necunoscut → null. Rulează → FAIL.
- [ ] **Step 3: Implementează `server/playlist.mjs`.** Rulează → PASS.
- [ ] **Step 4: Commit.**

---

### Task 4: Motorul de reguli (pur, TDD)

**Files:**
- Create: `public/js/rules.mjs`
- Create: `test/rules.test.mjs`

**Interfaces:**
- `COLOURS = ['pink','blue','green','yellow']`; `CHALLENGES = {pink:{label:'Titlul piesei',hint:'Spune titlul piesei'}, blue:{label:'Artistul / trupa',hint:'Spune numele artistului sau al trupei'}, green:{label:'Solo sau grupă?',hint:'Solo artist sau grupă? (duet/feat = grupă)'}, yellow:{label:'Cântă sau fredonează',hint:'Oprește muzica. Cântă o parte recognoscibilă sau fredonează ~5s'}}`; `WIN_CARDS = 8`.
- `createGame({songs, rng = Math.random, names = ['Echipa 1','Echipa 2']}) → State`
- `drawSong(state, songs, rng = Math.random) → State` (aruncă `Error('deck empty')` dacă nu mai sunt piese; dacă piesa n-are preview, UI reapelează cu `skip` — vezi `skipUnavailable`)
- `skipUnavailable(state) → State` (aceeași piesă rămâne `used`, faza revine la `'idle'`, `current=null`)
- `launch(state, rng = Math.random) → State` (doar `phase==='listening'`; dacă `state.colour` e deja setat — re-lansare după miss — păstrează culoarea, altfel o alege cu `rng`) 
- `catchBy(state, teamIndex) → State`
- `answer(state, correct: boolean) → State`
- `place(state, songs, slotIndex: number) → State`
- `nextRound(state) → State`
- `missedCatch(state) → State` (doar `phase==='catch'` → `phase='listening'` păstrând `colour`; UI reia „LANSAT")
- `validSlot(state, songs, slotIndex) → boolean`
- `State = {phase:'idle'|'listening'|'catch'|'challenge'|'place'|'revealed'|'won', names:[string,string], timelines:[[songId],[songId]], priority:0|1, current:string|null, used:string[], colour:string|null, catcher:0|1|null, answering:0|1|null, attempts:0|1|2, placementTeam:0|1|null, last:{songId, correct:boolean, placed:boolean}|null, winner:0|1|null, playlistShare:number}`
- Tranziții:
  - `createGame`: două piese distincte random (start cards), `timelines=[[a],[b]]`, `used=[a,b]`, `priority` = echipa cu anul mai mic, `phase='idle'`.
  - `drawSong`: doar din `phase==='idle'`; alege random piesă nefolosită (cu pondere pe sursă: dacă `playlistShare = state.playlistShare` în (0,1) și există ambele surse și urnă playlist are piese → extrage din sursa aleasă cu `rng()`; altfel uniform); `used.push`, `current`, `phase='listening'`, resetează `colour/catcher/answering/attempts/placementTeam/last`, `attempts=0`.
  - `launch`: doar `phase==='listening'`; dacă `colour` e deja setat (re-lansare după miss) îl păstrează, altfel `colour = COLOURS[Math.floor(rng()*4)]`; `phase='catch'`.
  - `catchBy`: doar `phase==='catch'`; `catcher=teamIndex`, `answering=teamIndex`, `attempts=1`, `phase='challenge'`.
  - `answer`: doar `phase==='challenge'`; `correct` → `placementTeam=answering`, `phase='place'`; greșit și `attempts===1` → `attempts=2`, `answering=1-answering` (rămâne `'challenge'`); greșit și `attempts===2` → `phase='revealed'`, `last={songId:current, correct:false, placed:false}`, `placementTeam=null`.
  - `place`: doar `phase==='place'`; `team=placementTeam`; `ok = validSlot(state, songs, slotIndex)`; dacă `ok` → inserează `current` în `timelines[team]` la `slotIndex`; `last={songId:current, correct:true, placed:ok}`; dacă `ok && timelines[team].length >= WIN_CARDS` → `phase='won'`, `winner=team`; altfel `phase='revealed'`.
  - `validSlot`: `year = yearOf(songs, state.current)`; anii vecini: `prev = yearOf(songs, timeline[slotIndex-1])` dacă există, `next = yearOf(songs, timeline[slotIndex])` dacă există; valid ⇔ `(prev==null || prev <= year) && (next==null || year <= next)`.
  - `nextRound`: doar din `'revealed'`; resetează `current/colour/catcher/answering/attempts/placementTeam/last` → `phase='idle'`.
  - `missedCatch`: doar `phase==='catch'`; `phase='listening'` păstrând `colour` (UI reia „LANSAT" → `launch` păstrează culoarea).
  - `songs` e array de PoolSong; helper intern `yearOf(songs, id)`.
  - `state.playlistShare` (număr 0..1, default 0) e opțional.
- Funcțiile întorc `state` nou (imutabil: clone ușor `structuredClone`), nu mută argumentul.

- [ ] **Step 1: Teste (`test/rules.test.mjs`)** — minim 12 teste: createGame (2 pieze distincte, priority după an), drawSong (nu repetă `used`, faza), drawSong pe deck gol → aruncă, launch cu rng fix → culoare deterministă + faza `catch`, catchBy, answer corect → `place`, answer greșit → a doua șansă pentru cealaltă echipă, answer greșit de două ori → `revealed` cu `placed:false`, place valid între doi ani → acceptat + `last.placed:true`, place invalid → `placed:false` + timeline neschimbat, an egal acceptat pe ambele părți, victorie la 8 carduri (timeline de start + 7 plasări), `nextRound` resetează, `missedCatch` → `phase='listening'` cu culoarea păstrată și `launch` ulterior păstrează culoarea, `validSlot` pe margini (0 și length), `drawSong` cu `playlistShare:1` alege doar din sursa `playlist`.
- [ ] **Step 2: Rulează → FAIL.** 
- [ ] **Step 3: Implementează `public/js/rules.mjs`.** 
- [ ] **Step 4: `npm test` → PASS.**
- [ ] **Step 5: Commit.**

---

### Task 5: Server Express + API

**Files:**
- Create: `server/app.mjs`, `server/index.mjs`
- Create: `test/server.test.mjs`

**Interfaces:**
- `createApp({dataDir, songs, previewService}) → express app` (fără listen; testabil).
- `GET /api/health` → `{ok:true, songs:n}`
- `GET /api/catalog` → `{count, songs:[{id,title,artist,year,group,art,source}]}` (fără deezerId/isrc), gzip dacă `Accept-Encoding: gzip`, header `Cache-Control: public, max-age=300`.
- `GET /api/preview/:id` → 200 fișier audio cu `Content-Type` din cache; 404 `{error:'unavailable'}` dacă piesa nu există sau n-are preview; 404 și pentru id cu caractere în afară de `[a-z0-9_-]`.
- `GET /api/art/:id` → proxy imagine cover: există `song.art` → fetch (timeout 5s) → cache `dataDir/art/<id>` → trimite `image/*`; lipsă → 404 `{error:'noart'}`; id invalid → 404. (Nu bloca răspunsul dacă sursa e lente > 5s → 502.)
- `GET /*` → static `public/` (index.html pentru `/`).
- `server/index.mjs`: `PORT=process.env.PORT||8901`, `dataDir=process.env.FLYMIC_DATA_DIR||'data'`, `loadPool`, `createPreviewService`, ascultă pe `0.0.0.0`, log `FlyMic pe :PORT (N piese)`.

- [ ] **Step 1: Teste (`test/server.test.mjs`)** folosind `app.listen(0)` + `fetch`: health 200; catalog 200 JSON cu count; catalog cu `Accept-Encoding: gzip` întoarce `content-encoding: gzip`; preview id inexistent 404 JSON; preview `..%2F..%2Fetc%2Fpasswd` → 404; preview pentru piesă cu serviciu fake (injectat `previewService` cu `resolve` care scrie un fișier `audio/mpeg`) → 200 `content-type: audio/mpeg`; art id inexistent → 404.
- [ ] **Step 2: Rulează → FAIL.**
- [ ] **Step 3: Implementează `server/app.mjs` + `server/index.mjs`.** Atenție: Express 5 (`app.get('/api/preview/:id')` cu validare regex pe `req.params.id`).
- [ ] **Step 4: Teste → PASS.**
- [ ] **Step 5: Smoke manual**: `FLYMIC_DATA_DIR=data node server/index.mjs` în background, `curl /api/health` și `curl -o /tmp/x.mp3 /api/preview/s0002` (~ >10KB audio), apoi oprește.
- [ ] **Step 6: Commit.**

---

### Task 6: UI (SPA vanilla, mobile-first)

**Files:**
- Create: `public/index.html`, `public/app.css`, `public/app.js`

**Interfaces (consumă):** `rules.mjs` (Task 4), `/api/catalog`, `/api/preview/:id`, `/api/art/:id`.
- State UI: `state` din rules + `screen` derivat din `state.phase`; persistat în `localStorage['flymic.state']` (+ `names`), restaurat la încărcare. Cheile `songs` se țin în memorie după `/api/catalog`.
- Ecrane după `phase`:
  - `setup` (local, dacă nu există state): titlu FlyMic, 2 inputuri nume echipe, „Împarte cardurile" → `createGame`.
  - `idle`: buton mare „🎤 Piesa următoare" → `drawSong` → pornește audio.
  - `listening`: buton mare accent „🎤 LANSAT" → la apăsare: pornește animația roții de culori 2s (CSS, 4 culori), apoi `launch(state)` și afișează „Cine a prins?"; sub: link „Nimeni nu apasă — piesa următoare" → `nextRound`+`drawSong`; player audio minimal (buton ▶/⏸/↻, fără titlu); dacă `/api/preview/:id` dă 404 → mesaj „Piesa nu are preview — o sărim", `skipUnavailable`, apoi trage următoarea automat.
  - `catch`: „Cine a prins microfonul?" + 2 butoane cu numele echipelor (+ mic link „A căzut microfonul — reia" → `missedCatch` → faza `listening` cu culoarea păstrată; la apăsarea „🎤 LANSAT" din nou, `launch` păstrează culoarea și întoarce în `catch`).
  - `challenge`: card colorat cu culoarea + textul provocării; dacă `yellow`: buton „Pauză muzică" (audio.pause); butoane „✅ Corect" / „❌ Greșit" → `answer`; dacă e a doua șansă, arată „Rândul echipei X".
  - `place`: „Dă telefonul echipei X" → buton „Gata" → timeline-ul echipei (carduri cu an vizibil) cu butoane-slot „▲ inserează aici" între/la capete → la click `place(state, songs, slotIndex)`.
  - `revealed`: card mare cu titlu, artist, an, cover (`/api/art/:id`), badge corect/greșit; buton „Runda următoare" (sau „Vezi rezultatul" la victorie) → `nextRound` sau ecran victorie.
  - `won`: „🏆 <Echipa> câștigă!" + timeline completă + „Joc nou".
- Layout: container max 480px, butoane ≥ 64px înălțime, font ≥ 18px, fundal `#14110f`, accent `#f5b942`, carduri `#221c18`; cardurile din timeline afișează mereu `year` + `title` + `artist` (după reveal; cardurile de start au anul vizibil, dar titlul poate fi ascuns — original: start card face-up cu anul vizibil → afișăm an + titlu + artist, e ok).
- `index.html`: `<meta name="viewport">`, link manifest?, fără dependențe externe.

- [ ] **Step 1: `index.html` + `app.css`.** 
- [ ] **Step 2: `app.js`** — importă `* as rules from './js/rules.mjs'`; funcții `render()` + event handlers; audio element unic.
- [ ] **Step 3: Verificare cu browser real (browser_exec, viewport 390×844):** deschide `http://127.0.0.1:8901`, pornește joc → parcurge o rundă completă (draw → launch → catch → challenge → place → reveal) — cu server pornit local; salvează screenshot la fiecare fază în `/opt/data/cache/scratch/flymic-*.png`; verifică prin JS evaluat că textul titlului NU apare în DOM în fazele `listening`/`catch`/`challenge`, și că apare la `revealed`.
- [ ] **Step 4: Commit.**

---

### Task 7: Docker + deploy pe homelab

**Files:**
- Create: `Dockerfile`, `docker-compose.yml`, `README.md`

**Interfaces:** container `flymic`, port 8901, volume host `/home/pi/.hermes/projects/flymic/data:/app/data`, env `FLYMIC_DATA_DIR=/app/data`.

- [ ] **Step 1: `Dockerfile`**: `FROM node:26-alpine`; `WORKDIR /app`; `COPY package*.json ./`; `RUN npm install --omit=dev`; `COPY server public scripts package.json ./`; `ENV NODE_ENV=production PORT=8901 FLYMIC_DATA_DIR=/app/data`; `EXPOSE 8901`; `CMD ["node","server/index.mjs"]`.
- [ ] **Step 2: `docker-compose.yml`**: serviciul `flymic`, `build: .`, `image: flymic:latest`, `container_name: flymic`, `ports: ["8901:8901"]`, volume `/home/pi/.hermes/projects/flymic/data:/app/data`, `environment: FLYMIC_DATA_DIR=/app/data TZ=Europe/Bucharest`, `restart: unless-stopped`.
- [ ] **Step 3: `README.md`**: ce e, cum se pornește (`npm run pool`, `npm start`), cum se importă playlistul (când există), Docker, regulile jocului în 6 pași, note print 3D + BOM arc.
- [ ] **Step 4: Deploy**: data dir pe host `/opt/data/projects/flymic/data` (≈ `/home/pi/.hermes/projects/flymic/data`); copiază `data/pool.json` (+ `data/src/`); `docker compose up -d --build`; verifică `curl http://192.168.0.192:8901/api/health` și `/api/catalog`; testează din browser `http://192.168.0.192:8901` (browser_exec).
- [ ] **Step 5: Commit.**

---

### Task 8: CAD — microfon + bază (JSCAD → STL)

**Files:**
- Create: `cad/dims.mjs`, `cad/mic.mjs`, `cad/base.mjs`, `scripts/cad.mjs`
- Test: `test/cad.test.mjs`
- Generate: `stl/*.stl` (comise)

**Interfaces:**
- `cad/dims.mjs`: exportă obiect `D` cu dimensiunile (mm): mic `{len:190, handleR:21, wall:2.5, collar: {z0:6, z1:12, r:24}, weightPocket:{r:9, h:20}, splitZ:[...]}`, base `{outerR:47.5, h:150, tubeR:25.5, tubeWall:3, floor:15, seatZ:15, armedPistonZ:65, spring:{od:38, wire:2, free:150, compressed:50}}`, latch/buton dimensiuni.
- `cad/mic.mjs`: `micHalf(side: 'a'|'b')`, `micHeadRing()` → geom3 JSCAD.
- `cad/base.mjs`: `baseBody()`, `piston()`, `latchHook()`, `latchLever()`, `buttonCap()`.
- `scripts/cad.mjs`: `node scripts/cad.mjs` → scrie `stl/<name>.stl` pentru fiecare și `stl/report.json` `{name, bbox:{min,max}, volume}`.
- `test/cad.test.mjs`: pentru fiecare piesă: funcția întoarce geom3 cu ≥ 1 poligon; bbox max ≤ 220 pe toate axele (încape pe pat); mic half volume între 30 000 și 250 000 mm³; `baseBody` înalt ≈ 150 (±10); `piston` diametru ≤ 2·tubeR.

- [ ] **Step 1: Teste → FAIL.**
- [ ] **Step 2: Implementare dims + mic (JSCAD: cylinder/ellipsoid + subtract tunel, split pe y, pini, boss-uri M3, buzunar lest, guler zăng).**
- [ ] **Step 3: Implementare bază (tub ghidaj, scaun arc cu tijă centrală r=8, fereastră zăvor, gaură buton, picioare) + piston + zăvor + buton.**
- [ ] **Step 4: `npm test` → PASS; `npm run cad` → STL-uri; verifică volume/bbox în `stl/report.json`; commit.**

---

### Task 9: Verificare finală + review

- [ ] **Step 1:** `npm test` complet → toate PASS.
- [ ] **Step 2:** Smoke end-to-end din container/telefon (browser_exec) pe `http://192.168.0.192:8901` — o rundă completă + screenshot.
- [ ] **Step 3:** Deleg reviewer subagent (skill `code-review-loop`): task, diff (`git diff HEAD~N`), teste, fișiere; repar ce semnalează.
- [ ] **Step 4:** Actualizează `README.md` + criteriile de acceptanță din spec bifate; commit final.
