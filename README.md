# FlyMic 🎤

Joc de petrecere în stilul **Hitster: Flying Mic**: se ascultă 30 de secunde dintr-o piesă, cine o
recunoaște „lansează microfonul" (fizic, din baza printată 3D), iar echipa care îl prinde are de
trecut o provocare trasă la culoare (titlu / artist / solo-grupă / cântă-fredonează) și de plasat
cardul pe timeline după anul apariției. Primul la **8 carduri** câștigă.

Demo-ul folosește pool-ul open-source Hitster (4 825 piese, `Dealwirth/hitster-web`) și redă
preview-uri publice de 30s (Deezer / iTunes) direct în browserul telefonului — fără cont, fără
chei API, fără spoilere.

## Pornire locală

```bash
npm install
npm run pool       # descarcă catalogul open-source → data/pool.json (4 825 piese)
npm start          # http://localhost:8901
npm test           # node --test test/
```

## Docker (homelab)

```bash
docker compose up -d --build   # container flymic, port 8901, date în /home/pi/.hermes/projects/flymic/data
```

Se deschide din telefon: `http://192.168.0.192:8901`.

## Cum se joacă

1. **Setup** — alege **2, 3 sau 4 echipe** și numele lor; fiecare primește un card de start (anul
   vizibil). De pe ecranul de joc poți da oricând **„Joc nou"** (2 atingeri).
2. **Ascultă** — „Piesa următoare": pornește un clip de 30s dintr-o piesă random din pool, fără
   titlu pe ecran.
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

## Playlistul personal (când vine linkul)

```bash
node scripts/import-playlist.mjs "https://open.spotify.com/playlist/..."   # sau link Apple Music
npm run pool
```

(parserii de playlist există și sunt testați; importul complet cu an/group se activează când vine
linkul.)

## Microfonul 3D — lansatorul (cad/, stl/)

```bash
npm run cad        # generează stl/*.stl + stl/report.json + stl/launch.json
```

### Cum funcționează tot sistemul

1. **Armare.** Împingi microfonul în jos în baril (ghidaj Ø43.2). Teșitura de la baza mânerului
   (R19→R21) împinge falca zăvorului afară; când canalul inelar al microfonului (R17, înălțime 6 mm)
   ajunge în dreptul falcii, zăvorul se închide singur în canal — „click". Acum microfonul e armat:
   arcul e comprimat de la 150 la 67 mm, talerul (pistonul) stă la z=72, iar microfonul se sprijină pe
   taler, centrat de butucul Ø35 care intră în mâner.
2. **Declanșare.** Butonul lateral (capac Ø24 pe bossul de pe cochilie) împinge 4 mm tija Ø11.8, care
   împinge coada zăvorului. Zăvorul se rotește ~20° pe pinul Ø3.9, falca iese din canal (~4 mm) și
   eliberează microfonul.
3. **Lansare.** Arcul ridică talerul de la z=72 până la treapta de oprire de la z=138 (cursă 61 mm);
   talerul e oprit acolo (e mai lat decât ghidajul de sus Ø43.2), microfonul continuă cu ~3.8 m/s și
   sare ~74 cm peste gura bazei.
4. După lansare zăvorul rămâne liber; următorul microfon împins îl împinge singur în afară (nu are
   arc de revenire — gravitatea + teșitura microfonului se ocupă de ambele direcții).

### Piesele (9 STL)

- `base_shell.stl` — cochilia Ø90×150: baril cu cameră Ø46, treapta de oprire z=138, blocul
  zăvorului cu canal vertical de 9.4 mm, gaura pivotului Ø4.1, bossul butonului cu alezaj Ø12.4.
  **Se printează cu susul pe pat** (discul de sus pe pat, pereții și bossul cresc în sus): zero
  suporturi — canalul e deschis sus, gaurile sunt mici punți interioare.
- `floor_plate.stl` — talpa Ø82.4×8: scaun de arc Ø40.4×3 mm și tijă de ghidare Ø16×58.
- `piston.stl` — fustă Ø32 (intră în arc), taler Ø44.8×5 (se oprește în treapta Ø43.2), butuc
  Ø35×5 (centrează mânerul microfonului), gaură oarbă Ø25 pentru tijă.
- `sear.stl` — zăvorul plat (grosime 8.6 mm): falcă (x 17.2..25.2, z 85.4..90), butuc de pivot
  (34, 101) și coadă până la x=44, z=118.
- `button.stl` — capac Ø24×6 + tijă Ø11.8×12. La repaus vârful tijei atinge fața cozii zăvorului
  (x=44) și tot el oprește zăvorul să „cadă" în gol.
- `pivot_pin.stl` — pin Ø3.9×16 cu capăt Ø7×2; intră prin pereții canalului și prin zăvor.
- `mic_shell_a.stl` / `mic_shell_b.stl` — microfonul (190 mm) tăiat pe X=0 în stânga/dreapta:
  mâner Ø42, canal inelar R17, teșitură R19→R21 la bază, cap elipsoid Ø60, buzunar de lest în cap
  (Ø16×28, se umple înainte de lipire), 4 pini Ø1.8. Se printează cu fața tăiată pe pat.
- `mic_head_ring.stl` — inel din spumă EVA/TPU în jurul capului (protecție la prindere).

### Arc

Arc de compresie **OD 38 mm, sârmă 2.2 mm, 16 spire, L liber 150 mm** → k ≈ 316 N/m (se comandă la
magazin după cifrele astea; un arc mai moale/ tare schimbă direct săritura). Cu microfonul de ~90 g
(PLA gol):
- k 250 N/m → ~55 cm · k 316 N/m → ~74 cm (ales acum) · k 380 N/m → ~90 cm

Arcul stă pe scaun, în jurul tijei tălpii; talerul are fustă care intră în arc și tijă centrală.

### Montaj

1. Printează `base_shell` cu discul de sus pe pat (fără suporturi).
2. Lipește `floor_plate` în cochilie din jos (presiune + adeziv), fundul la z=0; tija iese în sus.
3. Pune arcul peste tijă, pe scaun; pune talerul peste arc (fusta în arc) — trebuie să alunece liber.
4. Introdu zăvorul de sus în canal (falca intră în fereastra barilului, x<25), aliniază gaura de
   pivot și împinge pinul `pivot_pin` prin pereții canalului.
5. Pune butonul în alezajul bossului: la repaus vârful tijei trebuie să atingă coada zăvorului
   (x=44). Dacă zăvorul se balansează, șlefuiește 1–2 zecimi din vârful tijei.
6. Microfon: pune lestul în buzunarul din cap (opțional, 10–15 g), lipește jumătățile, pune inelul.

**Print:** pat 220×220, PLA/PETG, 0.2 mm, 4 pereți, 20% infill. `base_shell` ~225 cm³ (~250 g) —
dacă ești la limită de timp, taie infill-ul la 12%.

⚠️ Arcul mișcă un obiect de ~90 g la ~4 m/s: ține gura bazei liberă, nu privi în ea când armezi,
nu arma jucăria cu microfonul fără capac de spumă.

## Structură

- `server/` — Express: `/api/catalog`, `/api/preview/:id`, `/api/art/:id`; `pool.mjs`, `preview.mjs`, `playlist.mjs`
- `public/` — SPA vanilla JS (`js/rules.mjs` = motorul de reguli, folosit și de teste)
- `scripts/` — `build-pool.mjs`, `cad.mjs`
- `cad/` — modele JSCAD parametrice; `stl/` — livrabilele de print
- `data/` — pool.json, cache previews/art (gitignored)
