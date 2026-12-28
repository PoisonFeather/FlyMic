# FlyMic 🎤

Joc de petrecere în stilul **Hitster: Flying Mic**: se ascultă 30 de secunde dintr-o piesă, cine o
recunoaște „lansează microfonul" (fizic, din baza printată 3D), iar echipa care îl prinde are de
trecut o provocare trasă la culoare (titlu / artist / solo-grupă / cântă-fredonează) și de plasat
cardul pe timeline după anul apariției. Primul la **8 carduri** câștigă.

Demo-ul folosește pool-ul open-source Hitster (4 825 piese, `Dealwirth/hitster-web`), biblioteca
personală importată din Apple Music (`Library.xml`) și redă preview-uri publice de 30 s
(Deezer / iTunes) direct în browserul telefonului — fără cont, fără chei API, fără spoilere.

## Pornire locală

```bash
npm install
npm run pool -- --offline   # construiește data/pool.json (Hitster + playlist)
npm start                   # http://localhost:8901
npm test                    # node --test test/
```

## Docker (homelab)

```bash
docker compose up -d --build   # container flymic, port 8901, date în /home/pi/.hermes/projects/flymic/data
```

Se deschide din telefon: `http://192.168.0.192:8901`. Modelul 3D rotibil: `/model.html`
(și `/model.html?asm=1` pentru vederea asamblată).

## Cum se joacă

1. **Setup** — alege **2, 3 sau 4 echipe** și numele lor; fiecare primește un card de start (anul
   vizibil). De pe ecranul de joc poți da oricând **„Joc nou"** (2 atingeri).
2. **Ascultă** — „Piesa următoare": pornește un clip de 30s dintr-o piesă random din pool, fără
   titlu pe ecran. Pool-ul amestecă 80% biblioteca personală / 20% Hitster.
3. **Lansează** — cine recunoaște apasă pe butonul bazei (microfonul sare); în app apeși „LANSAT"
   în același moment → roata de culori alege provocarea:
   - **roz** = titlul piesei
   - **albastru** = artistul / trupa
   - **verde** = solo sau grupă
   - **galben** = cântă sau fredonează (pune muzica pe pauză)
4. **Prinde** — cine a prins microfonul răspunde. Greșit → a doua șansă trece în rotație la
   următoarea echipă (fiecare echipă are câte o încercare); dacă niciuna nu nimerește → cardul se aruncă.
5. **Plasează** — echipa care a răspuns corect alege poziția pe timeline („dă telefonul echipei"),
   apoi se dezvăluie anul, titlul și artistul. Poziție corectă → cardul rămâne; greșit → se aruncă.
6. **Câștigă** primul care ajunge la 8 carduri pe timeline (cardul de start contează).

Reguli rezolvate în app: microfon scăpat → aceeași piesă, se reia lansarea cu aceeași culoare;
an egal → cardul poate sta înainte sau după; nimeni nu apasă → piesa următoare.

## Playlistul personal

```bash
# Apple Music: File → Library → Export Library → Library.xml
node scripts/import-library-xml.mjs Library.xml --data data [--only]

# sau link public Spotify / Apple Music (fără chei API)
node scripts/import-playlist.mjs "https://open.spotify.com/playlist/..."   # sau link Apple Music

npm run pool -- --offline
```

## Microfonul 3D — lansatorul v5 (cad/, stl/)

Două semifabricate cu o **baie deschisă** în bază, ca totul să se poată pune cu mâna și să fie
printabil fără suporturi:

- `base` — puck 200×130×56, gol pe dinăuntru, baie deschisă SUS (pereți 5, fund 4). În baie stau:
  **scaunul arcului** (adâncitură Ø30.8 × 2 mm în fund) și **4 stâlpi Ø10 cu gaură M3** (Ø3 × 12 mm
  de sus, pentru șuruburi).
- `lid` — capac 200×130×6 + **piedestal Ø48×34** (teacă Ø40 în care culisează platforma, gaură Ø21
  pentru tija pistonului) + 2 găuri Ø50.6 pentru butoane + 4 găuri cu scaun pentru M3. Pe dedesubt
  atârnă stâlpii: 2 pentru pinul zăvorului (6×5), 4 pentru pinii pârghiilor (5×2.4) și 2 cârlige „T"
  pentru varianta cu bandă elastică (tijă Ø8×10 + pin Ø3.5 pe X, la y = ±42).
- `piston` — taler Ø36×8 cu canal R16.8 (z 2..6 local), tijă Ø20×28 și **tijă filetată Ø11.5 × 11**
  (filet rotund, pas 1.75, ~6 spire). Armat la z 26..73.
- `platform` — disc Ø39×5 + **butuc Ø24×10 cu filet interior**; se înșurubează pe tija pistonului
  (armat 62..77). Piston + platformă = 51 mm; **cursă 22 mm** (piston 26→48, platforma 77→99).
- `latch` (zăvor) — placă în plan X–Z, 5.8 mm groasă: dinte 2.4 mm în canalul talerului (x 16.8..19.2,
  muchia teșită), pin Ø4 la (21.5, 38), pad de 60 mm lat (y ±30) la x 30..40, apăsat de pârghii.
  Se rotește ~12° ca să elibereze.
- `lever_l` / `lever_r` — pârghii **în L**, plate, 8 mm (z 32..40): pad sub buton + grindă pe lângă
  taler (y ±23..31), pin Ø4 la (x=−8.1, z=36) respectiv (x=47, z=36); capătul din x=38 ridică pad-ul
  zăvorului ~2.7 mm.
- `pin` (×3) — Ø3.9×22: `pin_latch`, `pin_lever_l`, `pin_lever_r`
- `button` (×2) — cap Ø50×7 (teșit 1.4) + tijă Ø10×22 = 29 mm
- `mic` — mâner conic Ø53 + cap sferic Ø67 cu grilaj (22 fante), **tijă Ø34×18 mm pe dedesubt**
  (golă Ø30) care intră în țeava Ø40 a piedestalului și stă pe platformă; 193 mm, ~73 g
- `spring` — **cumpărat**: compresie OD 30, sârmă 2.5, 5 spire, liber 44 mm → armat 22 mm
  (k≈3724 N/m, ~82 N la armat, ~0.90 J)

### Cum se asamblează (2 minute)
1. arcul în scaun (fundul băii); pistonul deasupra, cu talerul pe arc;
2. zăvorul între cei 2 stâlpi + pinul Ø4 (apeși pistonul ca dintele să intre în canal);
3. pui pârghiile pe apăsatul butonului și capacul cu pârghiile prinse pe urechi (pinii Ø4);
   bagi tija pistonului prin gaura Ø21 din capac și strângi cele 4 șuruburi M3;
4. platforma se înșurubează pe tijă din țeava piedestalului; butoanele în găurile Ø50.6; microfonul
   peste piedestal — apeși până face „clic".

### Ce se întâmplă
buton 4 mm → pârghia se basculează → pad-ul zăvorului se ridică ~2.7 mm → zăvorul se rotește ~12° →
dintele iese din canalul talerului → arcul se destinde (22 mm geometric, **19.6 mm util**) → platforma
izbește microfonul cu ≈3.7 m/s → **vârf ≈69 cm** (`stl/launch.json`; masă microfon ~73 g, piston +
platformă ~32 g).

Verificat numeric cu `cad/assembly_check.py` (toate interferențele 0 mm³ în stare armată, la apăsare
și la rotire).

Animație: `/how.html` · viewer: `/model.html` și `/model.html?asm=1`.

### Printarea — setul curent

Ultimele retușuri (filete, jocuri, filetul nou) au fost făcute de Andrei în Fusion 360 și sunt acum
portate în `cad/flymic.py`; `stl/*.stl` sunt exporturile CadQuery curente (aceeași geometrie ±1% la
volum). Exporturile originale din Fusion stau ca referință în `stl/fusion/` (13 STL în coordonate de
asamblare + `base.f3d` + 2 proiecte 3MF cu setările de print). Ce s-a schimbat față de v5-ul inițial:

- `base` — filet **R10** la rădăcina celor 4 stâlpi M3 (nu mai crapă la strângere);
- `lid` — filet R5 la rădăcina stâlpilor zăvorului și R7.5 la cârligele „T";
- `lever_l` — filet **R15** la colțul interior + colțurile pad-ului rotunjite R4;
- `lever_r` — pad 1 mm mai îngust (50.5..68), filet R2 la colțul interior, grindă cu 0.2 mm mai subțire;
- `latch` — 5.8 mm gros (0.2 mm joc între stâlpi), dintele cu racord R3, gâtul cu filet R8 spre corp;
- `piston` + `platform` — **filet nou, mai fin** (≈ M12×1.75: creastă Ø11.55, miez Ø9.84, pas 1.75,
  11 mm / ~6 spire), butuc Ø24×10; tija Ø20 scurtată la 28 mm; filet R2 la rădăcina tije și la butuc;
- `button_l` / `button_r` și `pin_latch` / `pin_lever_l` / `pin_lever_r` — aceleași piese, despărțite
  pe rol; `mic` neschimbat.

Print (setările sunt deja în 3MF-urile din `stl/fusion/`):
- `mic.3mf` — **Bambu Lab P1S**, PETG, 0.24 Draft, 15% grid, 2 pereți, brim 5 mm, suport tree(auto);
  3 plăci: 1) lid + mic, 2) base, 3) restul (piston, platformă, butoane, pârghii, zăvor, pini).
- `button_r.3mf` — **Creality Ender-3 V3 KE**, PETG, 0.20 Standard, 15% crosshatch, tree(auto);
  toate piesele mărunte pe o singură placă.

Cursa utilă e **19.6 mm** din 22: talerul atinge filetele R5 de la stâlpii zăvorului din capac
(`cad/assembly_check.py` scanează contactul și tipărește `contact taler-capac`). Arcul rămâne
comprimat 2.4 mm → se pierde <2% din energie, deci vârful rămâne ~69 cm; animația din `how.html`
folosește `PISTON_UP = 45.6`.

### Editare în Fusion 360 (STEP)

`stl/` sunt doar plase pentru print. Pentru Fusion se exportă STEP (solide BREP, editabile cu
Direct Modeling): `bash scripts/cad.sh` scrie `step/<piesă>.step` (11 piese, coordonatele lor locale)
+ `step/flymic_assembly.step` (asamblarea armată, 14 componente cu nume și culori: piston z=26,
platformă z=62..77, microfon z=78, arc pe fund, pinii și butoanele la locul lor). Aceleași fișiere sunt
servite și în `public/step/`, plus arhiva `public/step/flymic-step.zip`:
`http://192.168.0.192:8901/step/flymic-step.zip`.

În Fusion: **Insert → Insert from my computer** (sau deschide fișierul) — fiecare piesă devine
component separat; nu există istoric de feature-uri (nu e parametrizat ca în CadQuery), dar se
editează direct (Push/Pull, găuri, mutări). Așa au apărut retușurile curente de print (fileuri la
rădăcina stâlpilor și cârligelor, jocuri, filetul nou) — `base.f3d` e exemplul de sursă Fusion.
Pentru schimbări dimensionale mari, editează parametrii din `cad/flymic.py` și re-exportă STEP-ul.


## Structură

- `server/` — Express: `/api/catalog`, `/api/preview/:id`, `/api/art/:id`; `pool.mjs`, `preview.mjs`, `playlist.mjs`, `libraryxml.mjs`
- `public/` — SPA vanilla JS (`js/rules.mjs` = motorul de reguli, folosit și de teste), `model.html` (viewer three.js)
- `scripts/` — `build-pool.mjs`, `import-playlist.mjs`, `import-library-xml.mjs`, `cad.sh`
- `cad/` — `flymic.py` (CadQuery, modelul parametric), `assembly_check.py`; `stl/` — livrabilele de print (CadQuery); `stl/fusion/` — exporturile originale din Fusion + 3MF + `base.f3d`; `step/` — STEP pentru Fusion (piese + asamblare)
- `data/` — pool.json, playlist.json, cache previews/art
