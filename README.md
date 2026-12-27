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

## Microfonul 3D — lansatorul v3 (cad/, stl/)

Modelul e scris în **CadQuery** (Python, kernel OCCT — solide BREP exacte): `cad/flymic.py` (toate
cotele în blocul de parametri de sus, o funcție per piesă) și `cad/assembly_check.py` (verificări
de interferență la asamblare). Modelul vechi JSCAD a fost scos.

```bash
npm run cad        # = bash scripts/cad.sh → stl/*.stl + stl/report.json + stl/launch.json
# sub capotă: uv run --python 3.12 --with cadquery python cad/flymic.py
# verificare asamblare: uv run --python 3.12 --with cadquery python cad/assembly_check.py
```

În containerul Hermes `uv` e la `/opt/hermes/tools/uv-0.13.5-linux-x64`, iar libGL lipsește —
`scripts/cad.sh` pune în `LD_LIBRARY_PATH` copiile extrase din pachetele Debian (libglvnd).

### Cum funcționează tot sistemul

1. **Armare.** Împingi microfonul în jos în ghidaj (Ø43.2). Teșitura de la baza mânerului (R19→R21)
   împinge falca zăvorului afară; când canalul inelar al microfonului (R17, 6 mm) ajunge în dreptul
   falcii, zăvorul se închide singur în canal — „click". Microfonul e armat: arcul e comprimat de la
   150 la 67 mm, talerul stă la z=62 (tală 72–77), microfonul se sprijină pe taler, centrat de
   butucul Ø30.8 care intră în priza Ø32×14 din baza mânerului.
2. **Declanșare.** Butonul lateral (capac bombat Ø27 în bezelul Ø30) împinge 3.5 mm tija Ø11.8, care
   împinge coada zăvorului. Zăvorul se rotește ~20–25° pe pinul Ø3.9, falca iese din canal (x>22) și
   eliberează microfonul.
3. **Lansare.** Arcul ridică talerul până la treapta de oprire z=138 (cursă 61 mm — talerul e mai
   lat decât ghidajul de sus Ø43.2); microfonul continuă cu ~3.7 m/s și sare ~70 cm.
4. Fără arcuri de revenire: gravitatea + teșitura următorului microfon rearmă zăvorul; vârful tijei
   butonului e și opritorul zăvorului în repaus.

### Piesele (10 STL)

- `base_a.stl` + `base_b.stl` — baza Ø90×150 **în două jumătăți (clamshell, tăiate pe y=0)**: picior
  evazat Ø97, dom elipsoidal, guler de andocare Ø60 în jurul ghidajului, bezel Ø30 pentru buton pe
  fața +X cu seat Ø28.8, linie decorativă la z=88, 4 pini Ø3 / găuri de aliniere. Baril cu cameră
  Ø46, treapta z=138, blocul zăvorului cu canal ascuns (9.4 mm), gaura pivotului Ø4.1. Fiecare
  jumătate se printează cu fața tăiată pe pat — fără suporturi — și se lipesc pe muchie.
- `floor_plate.stl` — talpa Ø82.4×8: scaun de arc Ø40.4×3 și tijă de ghidare Ø16×58.
- `piston.stl` — fustă Ø32 (intră în arc), taler Ø44.8×5 (se oprește în treapta Ø43.2), butuc
  Ø30.8 (centrează microfonul), gaură oarbă Ø25.
- `sear.stl` — zăvorul plat (8.6 mm): falcă (x 17.2..25.2, z 85.4..90), braț, butuc de pivot
  (34, 101), coadă până la x=44 (z=118).
- `button.stl` — buton bombat: capac Ø27 + tijă Ø11.8×8 (local: vârful tijei la x=0).
- `pivot_pin.stl` — pin Ø3.9×16 cu cap Ø7; intră prin pereții canalului și prin zăvor.
- `mic_a.stl` / `mic_b.stl` — microfonul (190 mm) din două jumătăți (plan X=0): mâner Ø42, cap
  elipsoid Ø64×76, două inele cosmetice pe cap, canal inelar R17 cu față de sarcină plană, teșitură
  R19→R21 la bază, priză Ø32×14 pentru butucul talerului, buzunar de lest Ø16×30 în cap, 4 pini Ø1.8.
  Se printează cu fața tăiată pe pat.
- `mic_head_ring.stl` — inel Ø66×8 (spumă EVA / TPU) peste cap, la echator.

### Arc

Arc de compresie **OD 38 mm, sârmă 2.2 mm, 16 spire, L liber 150 mm** → k ≈ 316 N/m (se comandă
după cifrele astea). Cu microfonul de ~89 g (PLA gol): ~70 cm săritură.
- k 250 N/m → ~52 cm · k 316 N/m → ~70 cm · k 380 N/m → ~85 cm

Arcul stă pe scaun, în jurul tijei tălpii; talerul are fustă care intră în arc.

### Montaj

1. Printează `base_a`/`base_b` cu fața tăiată pe pat (fără suporturi); la fel jumătățile de microfon.
2. Lipește `floor_plate` în bază (prin jos, fundul la z=0); pune arcul peste tijă și talerul peste arc.
3. Pune zăvorul în canalul jumătății `base_a` (falca în fereastra barilului), pune pinul `pivot_pin`
   prin gaura de pivot, apoi lipsește `base_b` (pinii Ø3 din `base_a` intră în găurile din `base_b`).
4. Pune butonul în bezel: la repaus vârful tijei trebuie să atingă fața cozii zăvorului (x=44).
5. Microfon: lest în buzunarul din cap (opțional 10–15 g), lipește jumătățile, pune inelul.
6. Armează: împinge microfonul în jos până la „click"; apasă butonul.

**Print:** pat 220×220, PLA/PETG, 0.2 mm, 4 pereți, 20% infill. Total ~350 g (bază 2×104 cm³,
microfon 2×36 cm³, talpă 50 cm³).

⚠️ Arcul mișcă un obiect de ~89 g la ~3.7 m/s: ține gura bazei liberă, nu privi în ea când armezi,
nu arma jucăria fără inelul de spumă pe cap.

## Structură

- `server/` — Express: `/api/catalog`, `/api/preview/:id`, `/api/art/:id`; `pool.mjs`, `preview.mjs`, `playlist.mjs`, `libraryxml.mjs`
- `public/` — SPA vanilla JS (`js/rules.mjs` = motorul de reguli, folosit și de teste), `model.html` (viewer three.js)
- `scripts/` — `build-pool.mjs`, `import-playlist.mjs`, `import-library-xml.mjs`, `cad.sh`
- `cad/` — `flymic.py` (CadQuery, modelul parametric), `assembly_check.py`; `stl/` — livrabilele de print
- `data/` — pool.json, playlist.json, cache previews/art
