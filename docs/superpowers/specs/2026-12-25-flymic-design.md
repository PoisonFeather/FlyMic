# FlyMic — design (Hitster Flying Mic în regie proprie)

Data: 2026-12-25 · Status: draft pentru aprobare Andrei

## 1. Intent și de ce

Andrei vrea un joc de petrecere în stilul **Hitster: Flying Mic** (Jumbo): se ascultă o piesă,
cine o recunoaște apasă pe buton și microfonul sare din bază, cel care îl prinde ia provocarea
(culoarea aleasă de bază), iar echipa care răspunde bine pune cardul pe timeline-ul ei după an.
Primul la 8 carduri câștigă.

Față de original:
- pool-ul de piese nu vine din cardurile Hitster, ci din **playlistul lui Andrei + datele open
  source ale clonelor Hitster** (hitster-db / hitster-web / gameset_database);
- muzica se aude ca **clip de 30s în browserul telefonului**, fără cont și fără spoilere
  (titlul nu apare nicăieri înainte de reveal);
- **microfonul și baza se modelează 3D și se printează** (mecanic, fără electronică în MVP).

Scop: joc de acasă, pentru seara cu prietenii/familia. Personal, nu comercial. Proiectul se
numește `FlyMic` (Hitster e marcă Jumbo; nu folosim numele în cod/UI).

## 2. Goals

1. Regulile Flying Mic complete: 2 echipe, timeline pe ani, 4 provocări pe culori, prinderea
   microfonului, 8 carduri pentru victorie, regulă de egalitate la ani identici.
2. Pool de piese = playlistul Andrei (link public Spotify sau Apple Music) + 2 612 piese din
   `hitster-db.json` (title, artist, year, group, art, spotify id) → catalog normalizat.
3. Audio: preview 30s în browser, fără cont/chei API, fără spoilere, cache local pe server.
4. Model 3D parametric + STL pentru microfon + bază cu arc și zăvor pe buton (fără electronice).
5. Rulează pe homelab: container `flymic` pe port 8901, accesibil din telefon pe LAN/Tailscale.

## 3. Non-goals (MVP)

- Fără electronică în bază (fără ESP32, fără LED-uri, fără server → hardware).
- Fără coduri QR, fără cameră.
- Fără camere multi-ecran (fiecare participant pe telefonul lui) — un singur telefon gazdă
  („consola DJ") ține jocul; ceilalți se uită la ecran.
- Fără playback full prin Spotify / Apple Music (preview 30s doar).
- Fără login / conturi / baze de date de utilizatori.
- Fără distribuție comercială.

## 4. Anti-goals

- Zero spoilere: titlul/artistul/anul nu apar în UI înainte de reveal (nici în audio player).
- Fără chei API și fără abonamente plătite: preview-urile vin din iTunes Search API / Deezer.
- Fără piese fără preview: dacă nu se găsește clip, piesa se scoate din rundă și se trage alta.
- Fără piesă repetată în aceeași partidă.
- Fizic: piese înlocuibile, arc standard de la magazin, cap moale (spumă), fără muchii tăioase.

## 5. Constraints

- Containerul Hermes nu are `pip`; are node 26 + npm 12 (rețea OK). Deci: server Node, CAD în JS
  (JSCAD) — ambele fără dependențe native.
- Spotify Web API nu mai oferă `preview_url` pentru app-urile noi (din 27 nov 2024) și cere
  Premium pentru playback; Apple Music (MusicKit) cere Apple Developer Program 99$/an → nu se
  folosesc.
- Preview-uri 30s gratuite: **iTunes Search API** (`previewUrl`, m4a 30s) — testat 8/8 pe un
  sample din hitster-db; fallback **Deezer API** (preview mp3 30s).
- Spotify embed (web, fără cheie) întoarce JSON cu `trackList` (title, subtitle, audioPreview)
  → import playlist public după link, fără OAuth. Prima pagină = 50 piese; pentru playlisturi
  mari se ia restul prin paginare sau se acceptă primele ~100.
- Anul: pentru hitster-db e deja corect (an de referință Hitster). Pentru playlistul propriu:
  MusicBrainz (`first-release-date`, rate limit 1 req/s, cache) cu fallback iTunes `releaseDate`.
- `group` (solo/grupă) pentru playlist: MusicBrainz artist type (Person vs Group); fallback
  „>1 artist la track = grupă".
- Date persistente pe host: `/home/pi/.hermes/flymic/data` → în container `/data`, cu env
  `FLYMIC_HOST_DATA` în compose (aceeași capcană ca la PrintQuote: altfel Docker creează dir
  root-owned și sqlite nu poate scrie).

## 6. Approaches (decise cu Andrei, 25 dec 2026)

1. **Audio**: (A) preview 30s în browserul nostru — **ales**; (B) piesă întreagă prin link
   Spotify — respins (Premium + spoilere); (C) hybrid cu buton „deschide în Spotify" — amânat.
2. **Sursa pool-ului**: (A) playlist public Andrei + datele open-source ale clonelor Hitster,
   fără login — **ales**; (B) OAuth Spotify / Apple dev account — respins acum.
3. **Culoarea provocării**: (A) ESP32 + WS2812 în bază, comandate de server — amânat (faza 2);
   (B) standalone cu LED random — amânat; (C) doar în app — **ales pentru MVP**.
4. **QR**: (A) QR de cameră + buton DJ — amânat; (B) carduri QR printate — amânat;
   (C) fără QR în prima iterație — **ales**.
5. **Model de joc**: un singur telefon gazdă (consola DJ) — **alegerea mea** pentru MVP;
   camere cu cod + telefoane multiple = faza 2.

## 7. Design pe componente

### 7.1 Catalog și pool (`server/pool.mjs`, `data/pool.json`)

- `scripts/build-pool.mjs`:
  - sursa 1: `catalog.json` din repo-ul open-source `Dealwirth/hitster-web` (4 860 piese:
    `id, title, artist, year, genre, group, deezerId, spotifyId, isrc, art, album`) +
    `artist-types.json` (1 306 artiști cu `group` din Hitster oficial + MusicBrainz) +
    `year-overrides.json`. Download la build, cache în `data/src/`.
  - sursa 2: playlistul Andrei (link public Spotify sau Apple Music) → `title, artist, album,
    releaseDate, audioPreview` (Spotify: JSON-ul embed; Apple Music: JSON-LD-ul paginii
    `music.apple.com` + `attributes.releaseDate` / `attributes.artistName`). Ambele fără cheie.
  - normalizare: `{id, title, artist, year, group:true|false, art, deezerId?, isrc?, source}`;
    dedupe pe `slug(title)+slug(artist)`; filtru an 1950–2026.
  - **igienizare metadate**: `group` se ia per artist din `artist-types.json` (rezolvă
    Michael Jackson / Elvis / Blondie etc. din datele Hitster); `year` din catalog + 
    `year-overrides.json`; corecții manuale în `data/overrides.json` (`id → {year?, group?}`).
    `scripts/enrich.mjs` (MusicBrainz, 1 req/s, cache) rămâne pentru piesele din playlistul
    personal care nu au an/group.
  - surse ponderate: în Setup, slider „cât din joc să fie playlistul tău" (0–100%; default 50%
    dacă playlistul are ≥ 100 piese, altfel proporțional cu mărimea lui). Pool-ul Hitster +
    playlistul formează două urne separate din care se trage conform ponderii.
- Catalogul e imutabil la runtime; se poate rula re-importul oricând (suprapune pool-ul).

### 7.2 Preview audio (`server/preview.mjs`)

- `GET /api/preview/:songId` → audio 30s din cache `data/previews/<songId>.<ext>`.
- Rezolvare (dacă nu e în cache):
  1. dacă piesa are `deezerId` → `https://api.deezer.com/track/<id>` → `preview` (mp3 30s);
  2. fallback iTunes Search `term=<artist title>&entity=song&limit=5` → cel mai bun rezultat
     (potrivire titlu + artist) → `previewUrl` (m4a 30s);
  3. fallback Deezer search după nume.
  Timeout 3s; eșec → `{unavailable:true}` → jocul trage altă piesă. Rezultatele negative se
  țin minte în cache (`data/previews/<id>.json` cu `{mime, source, matched}`).
- Prefetch: la fiecare `draw`, serverul rezolvă clipul curent și următoarele 3 (background).
- Previews pornesc la ~0s din clip (Deezer/iTunes taie refrenul — OK pentru recunoaștere).

### 7.3 Motorul de reguli (`public/js/rules.mjs`, pur, testat)

State `{phase, teams:[{name, timeline:[cardId]}], deck:[], used:[], current, colour, catcher, attempts}`.

- Setup: 2 echipe; fiecare trage o piesă de start (anul vizibil); echipa cu anul mai mic are
  prioritatea și începe ca **DJ** (ține consola în prima rundă). Timeline-ul = listă ordonată
  crescător după `year`. **Cardul de start contează la 8** → fiecare echipă are nevoie de 7
  plasări corecte.
- Rundă:
  1. `draw` — piesă random din `deck` (nefolosită); pornește preview-ul; identitate ascunsă.
  2. `launch` — DJ-ul apasă butonul mare „🎤 Lansat" în același moment cu butonul fizic de pe
     bază; roata de culori se invârte ~2s cât e microfonul în aer și se oprește pe o culoare
     înainte de „Cine a prins?" (uniform random din 4, seed-uit pentru teste). Muzica continuă
     până la `answer`; la provocarea galben, app-ul pune pe pauză clipul înainte de a cânta.
  3. `catch` — se alege echipa care a prins microfonul.
  4. `challenge` — culoarea:
     - roz = titlul piesei
     - albastru = artistul / trupa
     - verde = solo sau grupă (după `group` din catalog; orice feat./duet = grupă)
     - galben = cântă sau fredonează (se oprește muzica; ~5s; cealaltă echipă validează)
  5. `answer` — gazda marchează „Corect"/„Greșit". Greșit → cealaltă echipă are ultima șansă la
     aceeași provocare. Ambele greșit → cardul se aruncă, rundă nouă.
  6. `place` — echipa câștigătoare alege poziția pe timeline (slot între carduri); abia apoi
     se dezvăluie anul + titlul + artistul. Poziția e corectă dacă anii rămân ne-descrescători;
     la an egal, atât înainte cât și după e corect. Greșit → cardul se aruncă.
  7. Dacă microfonul nu e prins (cade pe masă/jos): aceeași piesă, se re-armează baza și se
     reia `launch` (culoarea deja ieșită se păstrează). Dacă nimeni nu apasă butonul, DJ-ul
     trage piesa următoare (regula din original).
  8. Victorie: primul la 8 carduri pe timeline.

### 7.4 UI (`public/`, o pagină, mobile-first)

- Temă închisă (charcoal) cu accente calde, contrast mare, butoane mari (ecranul se vede de pe
  toată masa): Acasă → Setup echipe → Joc → Reveal → Victorie.
- Consola e un singur telefon, ținut de DJ sau pasat: la `place` există ecranul „Dă telefonul
  echipei" care arată DOAR timeline-ul + sloturile de inserare (fără titlu/artist/an), apoi
  „Dezvăluie".
- Acasă: statistici pool, „Joc nou". Setup: nume echipe, „Împarte cardurile".
- Joc: card curent mare (fără titlu), player audio (play/pause/replay 30s), buton
  „🎤 Lansat", rotativă culori, „Cine a prins?" (2 butoane), card provocare, „Corect/Greșit",
  timeline-uri vizibile cu slot-uri de inserare, „Dezvăluie".
- Toate textele în română.

### 7.5 Backend (`server/index.mjs`, Express)

- Static `public/` + API: `/api/catalog` (gzip+etag), `/api/preview/:id`, `/api/art/:id`
  (proxy cache pentru cover), `/api/playlist?url=` (import, doar la build, nu expus public),
  `/api/health`.
- Stateless: starea jocului stă în browser (`localStorage` + URL state), serverul dă doar
  catalog + audio.
- Docker: `Dockerfile` (node:26-alpine), `docker-compose.yml` cu `flymic` :8901 și volum
  host `/home/pi/.hermes/flymic/data:/data`, env `FLYMIC_HOST_DATA=/home/pi/.hermes/flymic/data`.

### 7.6 Fizic: microfon + bază (JSCAD, `cad/`)

- `cad/*.mjs` parametrice (dimensiuni în `cad/dims.mjs`), `npm run cad` → `stl/*.stl`.
- Piese:
  1. `mic_shell_a/b.stl` — corp microfon în 2 jumătăți, L≈200 mm, mâner Ø42, cap elipsoid Ø58;
     pereți 2.5 mm, ghidaje + 4× boss M3, buzunar de lest (monede/piulițe M8) la bază,
     guler cu degajare pentru zăvor.
  2. `mic_head_sleeve.stl` — manșetă din TPU (sau inel din spumă EVA decupat) pe cap.
  3. `base_body.stl` — carcasă Ø95 × H150, tub de ghidaj Ø46 interior, scaun de arc Ø40,
     fereastră zăvor + gaură buton, picioare.
  4. `base_piston.stl` — taler de lansare între arc și microfon.
  5. `latch_hook.stl`, `latch_lever.stl`, `button.stl` — zăvor basculant (PETG) acționat de buton.
  6. `spring.md` — arc de compresie: OD 36–40, sârmă 1.8–2.2, L liber 140–160, ~10–14 spire;
     k ≈ 250–320 N/m (calcul: m=0.13 kg, apex 0.8 m → v0=3.96 m/s, E=1.02 J; x=100 mm →
     k=204 N/m fără pierderi, ×1.35 pierderi ≈ 275 N/m; Fmax ≈ 20–28 N).
- Siguranță: toate piesele zburătoare < 150 g, cap moale, fără colțuri; se printează PLA/PETG,
  0.2 mm, 4 pereți, 20% infill. Se armează apăsând microfonul în bază până face click.
- Țintă de print: pat 220×220×250 (Ender 3 / Prusa MK3, 0.4 mm); toate piesele încap pe pat
  așa; capul microfonului primește inel din spumă EVA decupat (TPU opțional), deci nu e
  nevoie de material flexibil.
- Verificare: STL-urile exportate + script care raportează bounding box/volum/solid; test de
  print (fit arc/zăvor) după prima piesă.

### 7.7 Testare și calitate

- `node --test`: motor reguli (plasare, egalități, victorie, fără repetiții), pool (dedupe,
  group, fallback an), preview resolver (fetch mock), playlist parser (fixture HTML/JSON).
- Integrare: pornește serverul, `curl /api/catalog`, `curl /api/preview/:id` (bytes audio).
- Smoke UI cu browser (telefon viewport): o partidă completă cu screenshot.
- Flux de lucru: implementez + testez, apoi deleg reviewer subagent (skill code-review-loop).
- Criterii de acceptanță:
  1. pool ≥ 4 800 piese cu an + group; playlistul Andrei inclus (când vine linkul).
  2. rundă completă funcțională în browser pe telefon (draw → launch → culoare → prindere →
     provocare → plasare → reveal), fără spoilere.
  3. preview audio se aude din server (cache) fără cont, < 1.5s la a doua ascultare.
  4. victorie la 8 carduri; an egal acceptat pe ambele părți.
  5. STL-uri pentru toate piesele + BOM arc + note de print.
  6. `docker compose up` pe homelab → http://192.168.0.192:8901.

## 8. Ce rămâne de decis / builder

- Linkul playlistului Andrei (public Spotify sau Apple Music) — de la Andrei.
- Tema vizuală exactă, textele în română — la latitudinea builderului.
- Toleranțele de print (joc zăvor/arc), sursa arcului — după primul print de test.
- Structura de fișiere exactă.

## 9. Riscuri

- Match preview iTunes greșit (piesă cu același nume) → verificare titlu+artist + fallback
  Deezer; dacă tot nu e sigur, piesa se exclude.
- Playlist embed limitat la 50–100 piese fără paginare → acceptat în MVP.
- Arc prea slab/tare → parametru `dims.mjs` + 2-3 arce de test.
- Copyright: pool-ul conține doar metadate + preview-uri publice 30s de la Apple/Deezer;
  joc privat.
