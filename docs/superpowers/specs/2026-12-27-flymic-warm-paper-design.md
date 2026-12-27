# FlyMic — redesign „Hartie caldă" + flux simplificat (design)

## De ce

După trecerea la „Vinyl Night" (temă închisă, alamă saturată, umbre 3D, panouri colorate mari)
Andrei a cerut o interfață „mai ușor la ochi, mai gândit", cu accent pe flux: mai puțini pași,
mai clar ce ai de făcut. A ales direcția **B — Warm paper** (crem cald ca la Hermes) și
prioritatea pe **flux**, nu doar vizual.

## Non-goals

- Fără schimbări în `rules.mjs` / server / API / pool.
- Fără eliminarea pașilor din fluxul de joc (pașii rămân o bară discretă; le-a cerut Andrei
  mai devreme: „nu știi ce se întâmplă").
- Fără temă dublă (light/dark auto).

## Tokens

| rol | valoare |
|---|---|
| `--paper` fundal | `#F6EFE4` |
| `--card` | `#FCF7EE` |
| `--card2` (chips, seg track, tl-card) | `#EFE6D6` |
| `--line` (hairline decorativ) | `#DDCDB6` |
| `--edge` (contur interactiv, ≥3:1) | `#9C8972` |
| `--ink` / `--text` | `#2A2118` |
| `--muted` | `#6A5B4A` |
| `--faint` | `#7A6A57` |
| `--accent` (text: an, scor, trofeu) | `#8A5D0E` |
| roz / albastru / verde / galben | `#E05C8A` / `#5B8FD6` / `#5FA56E` / `#E9BC4A` |

- Tipografie neschimbată: Bricolage Grotesque (display) + DM Sans (body), self-hosted.
- Butoane: primar = cerneală plină, text crem, umbră tare de 2px (efect de tipar);
  secundar = card + contur `--edge` + umbră 2px pal; active = coboară 2px și umbra dispare.
- Adâncime discretă: umbre scurte, max 1–2 straturi; zero glow.
- Contrast verificat numeric: text ≥ 4.5:1, contururi interactive ≥ 3:1.

## Flux (schimbări concrete)

1. **Fără ecranul „Gata de o piesă nouă?"** — `startGame()` cheamă `nextSong()` direct după
   `createGame` (prima piesă + audio în același tap); butonul „Runda următoare" din `revealed`
   cheamă `nextRound` + `nextSong` (piesa următoare pornește din tap-ul respectiv).
   `renderIdle` rămâne doar ca fallback pentru stări vechi salvate / reload în `idle`.
2. **„Cum se joacă"** — `<dialog id="help">` static în `index.html` cu cele 4 culori + regulile
   pe scurt; se deschide din butonul „?" din topbar (toate ecranele de joc) și din linkul
   „Cum se joacă?" de pe setup. Click pe fundal închide; butonul „Am înțeles" e `method="dialog"`.
   Delegare pe `click` la nivel de document (`.js-help`), ca să meargă după orice re-render.
3. **Echipele se țin minte** — `localStorage['flymic.setup.v1'] = {names, count}`; se salvează
   la tastare în inputuri, la schimbarea numărului de echipe și la „Începe jocul".
4. **Setup** — cardul cu echipe + „Începe jocul" + linkul „Cum se joacă?"; restul
   (Filtre, Jucători pe telefoane, Playlist Spotify) intră sub un singur `<details class="fold options">`
   cu trei blocuri `.opt-block`.
5. `public/index.html`: `theme-color` = `#f6efe4`.

## Fișiere atinse

- `public/app.css` — tokens + tot stilul pe tema paper.
- `public/app.js` — `SETUP_KEY`/`saveSetup`, `topbarHTML` cu „?", `lobbyHTML` doar conținutul,
  template `renderSetup`, `startGame`/`renderRevealed` merg direct în `nextSong`, wiring dialog.
- `public/index.html` — dialogul „Cum se joacă", `theme-color`.
