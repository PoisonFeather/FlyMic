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

## Microfonul 3D — lansatorul v4 (cad/, stl/)

Aspect ca jucăria originală: **bază tip puck** (200×130×46, colțuri R42, fante LED pe contur) cu
**două butoane rotunde Ø50 pe capac**, un **piedestal Ø48×60** la mijloc și **microfonul Ø54×175**
(capsulă Ø56 cu 3 canale și dom) care se lasă peste piedestal.

Mecanismul stă în piedestal și e cuplat pe **taler** (nu pe microfon):
- arcul (OD 31, sârmă 2.2, 6 spire, liber 46 mm → armat 20 mm, k≈1620 N/m, ~42 N la armat) stă în
  camera Ø34 din piedestal și împinge talerul (R16.6, 6 gros, cu canal R14.6);
- **zăvorul** (piesă plată în plan X-Z, pin Ø4 la z=80.2) intră cu dinte în canalul talerului;
- fiecare buton apasă o **pârghie basculantă** sub capac (pivoturi la x=6.75 / 28.4) care ridică
  o **tijă** (Ø4.2, cap Ø7.2) prin capac → ridică coada zăvorului ~0.8 mm → dintele iese din canal
  → arcul aruncă talerul (cursă 24 mm, 74→98) care lansează microfonul;
- zăvorul are o **lamele flexibilă** pe coadă (0.9×4×5.5) care ține dintele spre canal (armează la
  apăsarea microfonului: talerul coboară, muchia teșită împinge zăvorul, apoi canalul se prinde);
- microfonul are **dop** (`mic_plug`, Ø49.2×5) cu priză Ø19.2×3.6 în care intră boss-ul talerului.

Lansare estimată (`stl/launch.json`): taler+microfon ~100 g, v≈2.9 m/s, **vârf ~42 cm**.
Verificat numeric cu `cad/assembly_check.py` (toate interferențele 0 mm³; zăvor rotit 17° eliberează
talerul fără să atingă nimic; butonul apasat 4 mm nu atinge capacul).

### Piesele (10 STL)
- `base_a.stl` / `base_b.stl` — baza puck în două jumătăți (plan Y=0), 4 pini de aliniere
- `button.stl` (×2) — buton Ø50×8.5 + tijă Ø10, în gaura din capac
- `lever_l.stl` / `lever_r.stl` — pârghiile basculante (pivoturi Ø3.2)
- `push_rod.stl` — tija verticală (cap + stem 42)
- `sear.stl` — zăvorul (dinte + coadă + lamă)
- `piston.stl` — talerul cu canal (R16.6×6, boss Ø18)
- `mic.stl` — microfonul, o singură piesă goală (fund deschis, dom închis la vârf)
- `mic_plug.stl` — dopul cu priză pentru taler (opțional: monede de 10–15 g deasupra lui = lest)

Viewer: `/model.html` (piese separate) și `/model.html?asm=1` (asamblat).
**Animație „cum se asamblează și cum funcționează":** `/how.html` — timeline de 9.4 s (armare → buton → zăvor → lansare → zbor), cu secțiune prin bază/microfon, zoom pe mecanism și legendă de culori (arc portocaliu, taler verde, zăvor albastru, tijă galbenă). Model în CadQuery:
`cad/flymic.py`; verificări: `cad/assembly_check.py`. Build: `bash scripts/cad.sh`.


## Structură

- `server/` — Express: `/api/catalog`, `/api/preview/:id`, `/api/art/:id`; `pool.mjs`, `preview.mjs`, `playlist.mjs`, `libraryxml.mjs`
- `public/` — SPA vanilla JS (`js/rules.mjs` = motorul de reguli, folosit și de teste), `model.html` (viewer three.js)
- `scripts/` — `build-pool.mjs`, `import-playlist.mjs`, `import-library-xml.mjs`, `cad.sh`
- `cad/` — `flymic.py` (CadQuery, modelul parametric), `assembly_check.py`; `stl/` — livrabilele de print
- `data/` — pool.json, playlist.json, cache previews/art
