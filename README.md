# FlyMic 🎤

Joc de petrecere în stilul **Hitster: Flying Mic**: se ascultă 30 de secunde dintr-o piesă, cine o
recunoaște „lansează microfonul" (fizic, din baza printată 3D), iar echipa care îl prinde are de
trecut o provocare trasă la culoare (titlu / artist / solo-grupă / cântă-fredonează) și de plasat
cardul pe timeline după anul apariției. Primul la **8 carduri** câștigă.

Pool-ul curent are **6 738 de piese**: 4 497 din baza open-source Hitster (`Dealwirth/hitster-web`,
fără piesele germane) + 2 241 din biblioteca personală (Apple Music / `Library.xml`, fără dubstep).
Preview-urile de 30 s vin public din Deezer / iTunes, direct în browser — fără cont, fără chei API,
fără spoilere. Gazda joacă pe un ecran, iar telefoanele din cameră (prin cod QR) sunt butoanele,
provocările și locul de așezare al cardului.

## Pornire locală

```bash
npm install
npm run pool -- --offline   # construiește data/pool.json (Hitster + playlist)
npm start                   # http://localhost:8901
npm test                    # node --test test/ (50 teste)
```

## Docker (homelab)

```bash
docker compose up -d --build   # container flymic, port 8901, date în /home/pi/.hermes/projects/flymic/data
```

- LAN: `http://192.168.0.192:8901` · afară (Tailscale Funnel, portul 8443):
  `https://raspberrypi.tailc8a975.ts.net:8443` — `FLYMIC_PUBLIC_URL` din compose e baza linkului
  din QR (`GET /api/config`); 443 rămâne pe Jellyfin.
- `public/` e montat read-only în container → CSS/JS/HTML se servesc imediat după editare;
  **`server/` și `scripts/` sunt în imagine** → orice schimbare acolo cere `docker compose up -d --build`.
- `data/pool.json` se reîncarcă la cald (serverul îl urmărește la 3 s), deci după `build-pool` nu
  trebuie restart.
- Pagini utile: `/` (jocul), `/model.html` + `?asm=1` (viewer 3D), `/how.html` (animația
  mecanismului), `/step/flymic-step.zip` (STEP-urile pentru Fusion).

## Cum se joacă

1. **Setup** — scrii numele echipelor (2–4) sau, dacă ai cameră, fiecare jucător intră de pe
   telefon și echipele se fac singure (vezi mai jos). Restul opțiunilor (Filtre, Jucători pe
   telefoane, Playlist Spotify) stau sub un singur „Opțiuni". Apasă **„Începe jocul"**.
2. **Ascultă** — pornește direct un clip de 30 s dintr-o piesă random (fără titlu pe ecran).
3. **Cine a prins microfonul?** — în app apeși pe echipa care a prins microfonul (sau pe butonul
   🎤 din modul buzz / auto-pilot) → roata de culori alege provocarea:
   - **roz** = titlul piesei
   - **albastru** = artistul / trupa
   - **verde** = solo sau grup/trupă (duet/feat = grup/trupă)
   - **galben** = cântă sau fredonează ~5 secunde (muzica se oprește)
4. **Provocarea** — echipa răspunde; la roz/albastru **scrie** răspunsul (potrivire aproximativă:
   fără diacritice/paranteze, tolerantă la typo-uri), la verde apasă **Grup/Trupă** sau **Solo**,
   la galben validarea e umană (Corect/Greșit). Există „Arată răspunsul" (arată doar ce cere
   culoarea, la tap — zero spoilere), un **indiciu** cu poza artistului blurată progresiv, iar
   provocarea are **30 s** cronometru — la expirare e „a doua șansă" (rotație la echipa
   următoare; dacă ratează toate echipele, cardul se aruncă). „🤷 Nu știu piesa" — când toate
   echipele apasă, se sare automat la piesa următoare.
5. **Unde intră piesa?** — echipa care a răspuns corect alege poziția pe timeline-ul ei, apoi se
   dezvăluie anul, titlul, artistul și coperta. Poziție corectă → cardul rămâne; greșit → se aruncă.
6. **Câștigă** primul care ajunge la 8 carduri (cardul de start contează). Final cu confetti,
   fanfară și **Rematch** (aceleași echipe).

Reguli rezolvate în app: microfon scăpat → aceeași piesă, se reia lansarea cu aceeași culoare;
an egal → cardul poate sta înainte sau după; „Joc nou"/restart → două atingeri în 3 s; filtrele
rămân aplicate și după reload / la reluarea unui joc salvat.

## Jucători pe telefoane (camera)

- **Opțiuni → Jucători pe telefoane** → se creează o cameră cu cod de 4 litere + **link și cod QR**
  (`public/js/qrcode.js`, generat local). Telefonul intră pe `/join` (sau `?join=COD`), scrie
  numele, iar camera se ține minte în `localStorage['flymic.room.v1']`.
- **Echipe automate**: când în cameră sunt ≥2 jucători, echipele se fac singure din numele lor —
  primii 8 jucători, `n = clamp(floor(N/2), 2, 4)` echipe, distribuite rotativ (7 jucători → 3
  echipe 3/2/2, nume „Andrei & Ana & Sofia"). Gazda poate intra și el în joc cu „Numele tău".
- **Ce vezi pe telefon** (poll la 2 s; gazda la 1,5 s):
  - fazele rundei: „Ascultă piesa", „Cine o recunoaște apasă pe microfonul din app", provocarea
    echipei tale cu input/butoane + cronometru ⏱, alegerea slotului pe timeline, rezultatul
    (✅ Corect! Cardul se pune / ❌ Poziție greșită / an/titlu/artist), scorul
    („Scor: Echipa 1 3/8 · …") și ecranul de câștigător.
  - **mod buzz** (Opțiuni → Mod de joc, bifă): fără lansator fizic — în faza `catch` telefoanele
    au butonul 🎤 cu numărătoare 3-2-1 (beep-uri Web Audio; serverul refuză buzz-ul mai devreme
    de 3 s cu 409, primul câștigă). Gazda poate apăsa 🎤 din propriul telefon.
  - „🤷 Nu știu piesa" pe orice telefon; când toate echipele au apăsat, gazda sare la piesa următoare.
  - indiciu cu poza artistului pe telefon (`/api/room/:code/hint-art`, blur 22→12→6) la roz/albastru.
- **Auto-pilot** (Opțiuni → Mod de joc): cu cameră + echipe, runda curge singură — play automat,
  lansare automată după 2,5 s, buzz, provocare/așezare de pe telefoane, „Runda următoare"
  automată după 5 s.
- Camerele sunt **in-memory** (un rebuild/restart le șterge; TTL 4 h pe activitate). Starea vine
  în `roomView` (fără spoilere: datele piesei apar doar la `revealed`); serverul validează
  răspunsurile cu `public/js/answer.mjs` și sloturile (0..slots−1).

## Filtre, genuri, mix

- **Filtre** (se salvează în `localStorage['flymic.filters.v1']`, aplicate și după reload):
  artiști (CSV cu suport pentru ghilimele; chip-uri cu poze de artist din Deezer
  `/api/artist-art`, fallback copertă → monogramă), decenii și genuri (chips, OR).
- **Preseturi**: `Rock 80–00` (rock, metal, 1980–2000), `Hip-hop 90–10` (hiphop, rnb, 1990–2010),
  `Party mix` (pop, electronic, funk, latin), `Oldies 60–80` (1960–1980), `Metal`, `Toate`.
- **Genuri**: `server/genres.mjs` (`normGenre`) mapează etichete iTunes în 20 de genuri
  normalizate (ex. `Hip-Hop/Rap` → hiphop, `Dance` → electronic, `R&B/Soul` → rnb,
  `Música Mexicana`/corridos → latin); `unifyArtistGenres` (la `loadPool`) dă genul dominant pe
  artist când ≥50% din piesele lui îl au (6 072/6 738 cu gen). Fără gen în bibliotecă → piesa e
  exclusă de un filtru pe genuri (de aceea genul se aduce la import, vezi mai jos).
- **Mix pe surse**: în Opțiuni trei proporții (hitster / bibliotecă / Spotify, 0–100, normalizate;
  0 scoate sursa) → `createGame({mix})`, `rules.drawSong` trage după ponderile lor. Implicit: 80%
  biblioteca personală / 20% Hitster când ai ≥100 piese importate; o sursă fără piese în catalog
  are pondere 0.
- Sub filtre e rezumatul `Filtre active: …` și numărul de piese rămase.

## Playlisturi

```bash
# Apple Music: File → Library → Export Library → Library.xml
node scripts/import-library-xml.mjs Library.xml --data data [--only]

# link public Spotify / Apple Music (fără chei API; --out scrie într-un fișier separat)
node scripts/import-playlist.mjs "https://open.spotify.com/playlist/..." [--data data] [--out FILE] [--append]

npm run pool -- --offline     # rebuild data/pool.json
```

- `import-playlist.mjs` parsează pagina embed Spotify (`__NEXT_DATA__`) sau JSON-LD-ul Apple Music,
  completează anul și coperta din iTunes și **aduce și genul** (`primaryGenreName` → `normGenre`);
  dedupe după `titlu|artist`, sare peste dubstep, sare peste piesele fără an/artist.
- Corecțiile de ani/artiști stau în `data/overrides.json` (per-id `{year, note}` + `_artists`
  pentru solo/grupă); `scripts/merge-genres.mjs` a adăugat genurile din `Library.xml`;
  `scripts/fetch-artist-types.mjs` ia tipul artistului (grup/solo) din MusicBrainz.
- **Playlist Spotify per joc** (Opțiuni → Playlist Spotify → „Importă doar pentru jocul ăsta"):
  `POST /api/spotify/session` salvează în `data/spotify/<key>.json` (nu atinge biblioteca),
  piesele primesc `source:'spotify'` și intră în `sessionById` pentru preview/art/indiciu/validare;
  se restaurează după refresh cu `GET /api/spotify/:key` (cheia în `localStorage['flymic.spotify.v1']`)
  și se scot cu „Scoate playlistul". Pentru sesiunile vechi fără gen, genul se completează din
  bibliotecă (titlu|artist, apoi genul dominant al artistului; doar null-urile, niciodată peste
  un gen existent).
- **Adaugă permanent în bibliotecă**: `POST /api/playlist/spotify` → append în `data/playlist.json`
  + rebuild pool.

## Jurnal și statistici

Fiecare cerere relevantă (`/api/room/*`, `/api/spotify/*`, `/api/playlist/spotify`) și fiecare
eveniment explicit (`challenge_answer`, `place_slot`, `spotify_session`, `buzz`, `dunno`) se scrie
ca o linie JSON în `data/logs/events-YYYY-MM-DD.jsonl` (IP cu ultimul octet mascat, user-agent
scurtat, fără secrete). Sumar:

```bash
node scripts/log-stats.mjs --data data [--room ABCD] [--day 2026-12-29]
```

## API (Express)

- `GET /api/health`, `/api/config`, `/api/catalog` (gzip), `/api/warm?ids=…` (max 12, prefetch)
- `GET /api/preview/:id` (30 s, cache), `GET /api/art/:id`, `GET /api/artist-art?name=`
- `POST /api/playlist/spotify` (bibliotecă), `POST /api/spotify/session`, `GET /api/spotify/:key`
- `POST /api/room` (cod), `GET /api/room/:code`, `POST /api/room/:code/join|teams|state|answer|buzz|dunno|score`,
  `GET /api/room/:code/hint-art`

## UI — tema „Hârtie caldă"

Light, cerneală pe crem (`--paper #f6efe4`, `--card #fcf7ee`, `--ink #2a2118`, `--accent #8a5d0e`),
fonturi self-hosted **Bricolage Grotesque** (display, cu subset separat pentru ș/ț) + **DM Sans**
(body), iconițe SVG inline (fără emoji), disc vinyl animat la lansare, butoane cu muchie 3D,
dialog „Cum se joacă" (legenda culorilor + 5 reguli), ținte de tap ≥44 px, contrast ≥4.5:1 pe
text. Fluxul normal nu are ecran `idle` (prima piesă pornește din „Începe jocul"); intrări noi se
inserează în lanțul `listening → catch → challenge → place → revealed`.

Feedback (respectă `prefers-reduced-motion`): fadeUp între ecrane, buton buzz pulsant, countdown cu
pop, reveal ok pop / greșit shake, trofeu bounce, confetti canvas la răspuns corect / reveal corect
/ victorie, vibrație la buzz și răspuns, beep-uri Web Audio (1040 Hz corect / 180 Hz greșit),
fanfară la final. Audio-ul trece prin Web Audio ca să sune și cu comutatorul de silențiu pus (iOS).

## Microfonul 3D — lansatorul v5 (cad/, stl/, step/)

Două semifabricate cu o **baie deschisă** în bază, ca totul să se monteze cu mâna și să fie
printabil fără suporturi:

- `base` — puck 200×130×56, gol pe dinăuntru, baie deschisă SUS (pereți 5, fund 4). În baie stau:
  **scaunul arcului** și **4 stâlpi Ø10 cu gaură M3** (filet R10 la rădăcină).
- `lid` — capac 200×130×6 + **piedestal Ø48×34** (teacă Ø40, gaură Ø21 pentru tija pistonului)
  + 2 găuri pentru butoane + 4 găuri M3. Pe dedesubt: 2 stâlpi pentru pinul zăvorului (filet R5),
  4 stâlpi pentru pinii pârghiilor (3.6×6.0 mm, filet R3), 2 cârlige „T" pentru banda elastică
  (filet R7.5) și, în ultima variantă: **buzunar Ø50.6×4 + guler de ghidaj Ø12.6 + buză elastică de
  reținere** pentru butoane (8 limbi, Ø48.6 — capul nu mai iese din capac), **gulere de ghidaj
  microfon Ø35.2** sus și jos în piedestal (joc 6 → 1.2 mm), **tije de ghidare pentru bandă**
  coborâte la z=26 și o **lamelă de 0.8 mm** care împinge zăvorul spre canal.
- `piston` — taler Ø36×8 cu canal R16.8 (z 2..6 local), tijă Ø20×28 și **tijă filetată ≈M12×1.75**
  (creastă Ø11.55, miez Ø9.84, pas 1.75, 11 mm / ~6 spire). Armat la z 26..73.
- `platform` — disc Ø39×5 + **butuc Ø24×10 cu filet interior**; se înșurubează pe tijă
  (armat 72..77). Cursă 22 mm (piston 26→48, platforma 77→99).
- `latch` (zăvor) — placă 5.8 mm în plan X–Z: **dinte 3 mm** (x 17..19.4, z 28.6..31.4) cu joc
  0.6 mm sus/jos în canalul talerului și teșitură de ghidare 0.7 mm pe muchia de jos, racord R3
  dinte→corp, gât cu filet R8, pad de 60 mm lat (y ±30) la x 30..40 / z 40..44, apăsat de pârghii.
  Stâlpii din capac sunt la ±3.2 (joc 6.4 − 5.8 = 0.6 mm) ca zăvorul să basculeze liber. Se rotește
  ~12° ca să elibereze.
- `lever_l` / `lever_r` — pârghii **în L**, 8 mm (z 32..40): pad sub buton + grindă pe lângă taler
  (y ±23..31); pin Ø4 la (x=−8.1, z=36) respectiv (x=47, z=36); capătul din x=38 ridică pad-ul
  zăvorului ~2.7 mm. `lever_l` are filet R15 + colțuri R4; `lever_r` pad 1 mm mai îngust + R2.
- `pin` (×3) — Ø3.9×22: `pin_latch`, `pin_lever_l`, `pin_lever_r`
- `button` (×2) — cap Ø50×8.5 (teșit) + tijă Ø10×22
- `mic` — mâner conic Ø53 + cap sferic Ø67 cu grilaj (22 fante), **tijă Ø34×18 mm pe dedesubt**
  care intră în țeava Ø40 și stă pe platformă; 193 mm, ~72.7 g
- `spring` — **cumpărat**: compresie OD 30, sârmă 2.5, 5 spire, liber 44 → armat 22 mm
  (k≈3 724 N/m, ~82 N la armat, ~0.90 J). Varianta cu **bandă elastică** e implementată în paralel
  (cele 2 cârlige T + canal 9×2.5 pe dedesubtul talerului; șnur siliconic Ø6–8, buclă liberă
  ~115 mm întinsă ~1.5× → 35–60 N → ~20–25 cm, mai puțin decât arcul). Arcul **printat** în PETG
  a fost încercat și scos (prea slab).

### Cum se asamblează (2 minute)
1. arcul în scaun (fundul băii); pistonul deasupra, cu talerul pe arc;
2. zăvorul între cei 2 stâlpi + pinul Ø4 (apeși pistonul ca dintele să intre în canal);
3. pârghiile pe apăsatul butonului + capacul cu pârghiile prinse pe urechi (pinii Ø4);
   bagi tija pistonului prin gaura Ø21 din capac și strângi cele 4 șuruburi M3;
4. platforma se înșurubează pe tijă din țeava piedestalului; butoanele în buzunare (intră pe
   limbi până face „clic"); microfonul peste piedestal, pe ghidaje — apeși până face „clic".

### Ce se întâmplă
buton 4 mm → pârghia se basculează → pad-ul zăvorului se ridică ~2.7 mm → zăvorul se rotește ~12° →
dintele iese din canalul talerului → arcul se destinde (22 mm geometric, **19.6 mm util**) → platforma
izbește microfonul cu ≈3.7 m/s → **vârf ≈69 cm** (`stl/launch.json`: k 3 723.7 N/m, 81.9 N armat,
0.901 J, microfon 72.7 g, piston+platformă 32 g).

Cursa utilă e 19.6 mm din 22: talerul atinge filetele R5 de la stâlpii zăvorului din capac
(`cad/assembly_check.py` scanează contactul și tipărește `contact taler-capac`); se pierde <2% din
energie. Cursa e singura pârghie reală pe energie (E = ½·k·x²): ca să sară mai sus se mărește
`PUCK_H`, nu se inventează arce.

Verificat numeric cu `cad/assembly_check.py` — **27/27 OK, 0 coliziuni** (stare armată, la apăsare,
la rotirea zăvorului, piston eliberat ∩ capac, microfon eliberat ∩ capac, cârligele din capac ∩
bază). Animație: `/how.html` (`PISTON_UP = 45.6`) · viewer: `/model.html` și `/model.html?asm=1`.

### Printarea — setul curent

Retușurile au fost făcute de Andrei în Fusion 360 și sunt portate în `cad/flymic.py`; `stl/*.stl`
sunt exporturile CadQuery curente. Exporturile originale din Fusion stau ca referință în
`stl/fusion/` (13 STL în coordonate de asamblare + `base.f3d` + 2 proiecte 3MF cu setările de
print). Ultima rundă (după setul Fusion) a atins doar `lid` și `latch` — **doar aceste două piese
se reprintă**: zăvor 3 mm cu joc 0.6 și teșitură, buzunare + buze elastice la butoane, ghidaje
microfon, stâlpi de pârghii mai groși, ghidaj pentru bandă.

Setări (în 3MF-urile din `stl/fusion/`):
- `mic.3mf` — **Bambu Lab P1S**, PETG, 0.24 Draft, 15% grid, 2 pereți, brim 5 mm, suport tree(auto);
  3 plăci: 1) lid + mic, 2) base, 3) restul (piston, platformă, butoane, pârghii, zăvor, pini).
- `button_r.3mf` — **Creality Ender-3 V3 KE**, PETG, 0.20 Standard, 15% crosshatch, tree(auto);
  toate piesele mărunte pe o singură placă.

### Editare în Fusion 360 (STEP)

`bash scripts/cad.sh` scrie `step/<piesă>.step` (11 piese, coordonate locale) +
`step/flymic_assembly.step` (asamblarea armată, 14 componente numite/colorate: piston z=26,
platformă z=72..77, microfon z=78, arc pe fund, pini și butoane la locul lor). Aceleași fișiere
sunt servite în `public/step/`, plus `public/step/flymic-step.zip`.
În Fusion: **Insert → Insert from my computer** — fiecare piesă devine component separat; nu e
istoric de feature-uri (nu e parametrizat ca în CadQuery), dar se editează direct. Pentru
schimbări dimensionale mari, editează parametrii din `cad/flymic.py` și re-exportă.

## Structură

- `server/` — Express: `app.mjs` (rute + camere + sesiuni Spotify + jurnal), `index.mjs` (boot +
  watch pool), `pool.mjs`, `preview.mjs`, `playlist.mjs`, `libraryxml.mjs`, `genres.mjs`, `lang.mjs`
- `public/` — SPA vanilla JS (`app.js`, `app.css`), `js/rules.mjs` (motorul de reguli, folosit și de
  server), `js/answer.mjs` (potrivirea răspunsurilor), `js/qrcode.js`, `model.html` (viewer
  three.js), `how.html` (animație), `fonts/`, `stl/`, `step/`
- `scripts/` — `build-pool.mjs`, `import-playlist.mjs`, `import-library-xml.mjs`,
  `merge-genres.mjs`, `fetch-artist-types.mjs`, `log-stats.mjs`, `cad.sh`
- `cad/` — `flymic.py` (CadQuery, modelul parametric), `assembly_check.py`; `stl/` — livrabilele de
  print + `report.json`/`launch.json`; `stl/fusion/` — exporturile originale din Fusion + 3MF +
  `base.f3d`; `step/` — STEP pentru Fusion (piese + asamblare)
- `data/` — `pool.json`, `playlist.json`, `overrides.json`, `spotify/` (sesiuni), `logs/` (JSONL),
  `previews/`, `art/`, `artist-art/`, `src/`
- `test/` — `rules`, `answer`, `pool`, `playlist`, `libraryxml`, `preview`, `server`, `genres`,
  `spotify-session`
- `docs/` — spec-ul de design (`docs/superpowers/specs/`), planul temei „Hârtie caldă", auditul și
  planul din 29 dec (`docs/plan-2026-12-29.md`)
