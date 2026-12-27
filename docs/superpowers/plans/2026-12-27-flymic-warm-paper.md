# FlyMic „Hartie caldă" + flux simplificat — Implementation Plan

> **For agentic workers:** pașii se execută în ordine; fiecare task e verificabil independent.

**Goal:** temă light caldă (crem/espresso) + flux cu un ecran mai puțin, legendă „Cum se joacă" și echipe ținute minte.

**Architecture:** doar frontend static (`public/`), fără schimbări de server/reguli. Starea setup-ului în `localStorage['flymic.setup.v1']`. Fără ecran `idle` în fluxul normal.

**Spec:** `docs/superpowers/specs/2026-12-27-flymic-warm-paper-design.md`

## Tasks

- [ ] **T1. Tokens + stil warm paper** — rescrie `public/app.css`: paleta din spec (paper/card/ink/edge/accent, culori de provocare), butoane cu umbră de tipar, inputuri cu contur `--edge`, `details.fold` cu `.opt-block/.opt-title`, `.icon-btn`, `.link-btn`, dialog `.help`. Verificat: contrast numeric (text ≥ 4.5, contur ≥ 3), screenshot setup + challenge.
- [ ] **T2. Dialog „Cum se joacă"** — markup static `<dialog id="help">` în `public/index.html` (4 culori + 5 reguli), `.js-help` delegat pe `document` în `app.js`, buton „?" în `topbarHTML` și link pe setup. Verificat: se deschide din ambele locuri, „Am înțeles" și click pe backdrop închid.
- [ ] **T3. Setup cu „Opțiuni"** — `lobbyHTML()` întoarce doar conținutul; `renderSetup` pune Filtre/Jucători/Playlist în `<details class="fold options">`; păstrează toate id-urile (`#fArt`, `#fDec`, `#fGen`, `#fCount`, `#lbMake`, `#lbPlayers`, `#lbTeams`, `#spUrl`, `#spGo`, `#spMsg`). Verificat: handler-ele se leagă, `#fCount` se actualizează, lobby creează cameră.
- [ ] **T4. Flux fără `idle`** — `startGame()` → `nextSong()` după `createGame`; butonul „Runda următoare" din `revealed` → `nextRound` + `nextSong`. Verificat: `#start` duce direct în `listening` cu `audio.src` setat; `revealed → next` duce direct în `listening`; reload în `idle` încă funcționează (fallback).
- [ ] **T5. Persistență setup** — `SETUP_KEY`, `saveSetup()` la `oninput` pe nume, la schimbarea numărului de echipe, la start; se încarcă la boot. Verificat: după reload, numele și numărul de echipe rămân.
- [ ] **T6. Teste + commit** — `npm test` 37/37, `node --check public/app.js`, screenshot pe fiecare fază în browser la 390×844, apoi commit + push.
