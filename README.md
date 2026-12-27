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
  scaunul arcului, 2 stâlpi pentru zăvor, 4 stâlpi cu filet M3 pentru șuruburi.
- `lid` — capac 200×130×4 + **piedestal Ø48×34** (teacă Ø40 în care culisează platforma) +
  2 găuri Ø50.6 pentru butoane + 2 perechi de urechi care țin pinii pârghiilor. Se pune de sus,
  4 șuruburi M3.
- `piston` — o singură piesă: taler Ø36×8 cu canal R16 (z 16..20), tijă Ø20×39, platformă Ø39×5.
  Cursă **18 mm** (taler 14..22 când e armat → 32..40 când e liber).
- `latch` (zăvor) — piesă plată în plan X–Z: dinte 2 mm în canalul talerului, pin Ø4 la (21.5, 33),
  pad lat de 54 mm la x 30..40 (apăsat de pârghii). Se rotește ~12° ca să elibereze.
- `lever_l` / `lever_r` — pârghii **în L**, plate, 6 mm: pad sub buton (y −17..17) + grindă pe lângă
  tijă (y ±14..22), pin Ø4 la (x=−2, z=27), capătul din x=38 ridică pad-ul zăvorului ~2.7 mm.
- `pin` (×2-3) — Ø3.9 (22 mm pentru zăvor, ~12 mm pentru pârghii)
- `button` (×2) — Ø50×8.5 + tijă Ø10×16
- `mic` — mâner conic Ø53 + cap sferic Ø67 cu grilaj (22 fante), **tijă Ø38×18 mm pe dedesubt** care intră în țeava Ø40 a piedestalului și stă pe platformă; lungime totală 193 mm, ~104 g
- `spring` — **cumpărat**: compresie OD 32, sârmă 2.2, 4 spire, liber 28 mm → armat 10 mm (k≈2190 N/m,
  ~40 N la armat)

### Cum se asamblează (2 minute)
1. arcul în scaun (fundul băii); pistonul deasupra, cu talerul pe arc;
2. zăvorul între cei 2 stâlpi + pinul Ø4 (apeși pistonul ca dintele să intre în canal);
3. pui pârghiile pe apăsatul butonului și capacul cu pârghiile prinse pe urechi (pinii Ø4);
   strângi cele 4 șuruburi M3;
4. butoanele în găurile Ø50.6; microfonul peste piedestal — apasă până face „clic".

### Ce se întâmplă
buton 4 mm → pârghia se basculează (braț 60/40) → capătul ridică pad-ul zăvorului 2.7 mm → zăvorul
se rotește 12° → dintele iese din canalul talerului → arcul se destinde 18 mm → platforma izbește
microfonul cu ≈2.1 m/s → **vârf ≈23 cm** (`stl/launch.json`).

Verificat numeric cu `cad/assembly_check.py` (toate interferențele 0 mm³ în stare armată, la apăsare
și la rotire).

Animație: `/how.html` · viewer: `/model.html` și `/model.html?asm=1`.

### Editare în Fusion 360 (STEP)

`stl/` sunt doar plase pentru print. Pentru Fusion se exportă STEP (solide BREP, editabile cu
Direct Modeling): `bash scripts/cad.sh` scrie `step/<piesă>.step` (11 piese, coordonatele lor locale)
+ `step/flymic_assembly.step` (asamblarea armată, 14 componente cu nume și culori: piston z=26,
platformă z=73, microfon z=78, arc pe fund, pinii și butoanele la locul lor). Aceleași fișiere sunt
servite și în `public/step/`, plus arhiva `public/step/flymic-step.zip`:
`http://192.168.0.192:8901/step/flymic-step.zip`.

În Fusion: **Insert → Insert from my computer** (sau deschide fișierul) — fiecare piesă devine
component separat; nu există istoric de feature-uri (nu e parametrizat ca în CadQuery), dar se
editează direct (Push/Pull, găuri, mutări). Pentru schimbări dimensionale mari, editează parametrii
din `cad/flymic.py` și re-exportă.


## Structură

- `server/` — Express: `/api/catalog`, `/api/preview/:id`, `/api/art/:id`; `pool.mjs`, `preview.mjs`, `playlist.mjs`, `libraryxml.mjs`
- `public/` — SPA vanilla JS (`js/rules.mjs` = motorul de reguli, folosit și de teste), `model.html` (viewer three.js)
- `scripts/` — `build-pool.mjs`, `import-playlist.mjs`, `import-library-xml.mjs`, `cad.sh`
- `cad/` — `flymic.py` (CadQuery, modelul parametric), `assembly_check.py`; `stl/` — livrabilele de print; `step/` — STEP pentru Fusion (piese + asamblare)
- `data/` — pool.json, playlist.json, cache previews/art
