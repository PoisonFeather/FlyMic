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

1. **Setup** — două echipe, nume; fiecare primește un card de start (anul vizibil). Echipa cu anul
   mai mic începe.
2. **Ascultă** — „Piesa următoare": pornește un clip de 30s dintr-o piesă random din pool, fără
   titlu pe ecran.
3. **Lansează** — cine recunoaște apasă pe butonul bazei (microfonul sare); în app apeși „LANSAT"
   în același moment → roata de culori alege provocarea:
   - **roz** = titlul piesei
   - **albastru** = artistul / trupa
   - **verde** = solo sau grupă
   - **galben** = cântă sau fredonează (pune muzica pe pauză)
4. **Prinde** — cine a prins microfonul răspunde. Greșit → a doua șansă pentru cealaltă echipă;
   ambele greșesc → cardul se aruncă.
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

## Microfonul 3D (cad/, stl/)

```bash
npm run cad        # generează stl/*.stl + stl/report.json
```

Piese: două jumătăți de microfon (~190 mm, cap elipsoid + buzunar de lest + guler pentru zăvor),
baza cu tub de ghidaj, scaun de arc și fereastră de zăvor, piston, zăvor basculant și buton.
Jumătățile de microfon se aliniază cu 4 pini Ø1.8 și se lipesc (superglue / PC-ABS); zăvorul,
levierul și butonul se montează cu șuruburi M3 sau adeziv în fereastra bazei. Capul microfonului
primește inelul din spumă EVA (șablonul `mic_head_ring.stl`).
Țintă de print: pat 220×220 mm, PLA/PETG, 0.2 mm, 4 pereți, 20% infill. Lest: ~10 monede sau
4–6 piulițe M8 în buzunarul de la baza microfonului (total ~130 g).

**Arc de compresie** (de la magazin de piese): OD 36–40 mm, sârmă 1.8–2.2 mm, L liber 140–160 mm,
~10–14 spire, k ≈ 250–320 N/m. Cu microfon de ~130 g și ~100 mm compresie → sare ~0.8 m.

## Structură

- `server/` — Express: `/api/catalog`, `/api/preview/:id`, `/api/art/:id`; `pool.mjs`, `preview.mjs`, `playlist.mjs`
- `public/` — SPA vanilla JS (`js/rules.mjs` = motorul de reguli, folosit și de teste)
- `scripts/` — `build-pool.mjs`, `cad.mjs`
- `cad/` — modele JSCAD parametrice; `stl/` — livrabilele de print
- `data/` — pool.json, cache previews/art (gitignored)
