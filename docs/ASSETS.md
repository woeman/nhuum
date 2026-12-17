# Artwork and music handoff

Every external asset has a stable id in `src/assets/manifest.ts`. The game never hard-codes an asset path. An entry marked `placeholder` is never fetched, so the build has no broken references, and the game draws its own stand-in: the canvas atmosphere, inline SVG marks, procedural archive plates, or Web Audio synthesis. Delivering an asset therefore needs no code changes.

## Installing a delivered file

1. Convert and optimise it (see the formats below), then save it under `public/` at the entry's `path`. For example, `terminal-bg` goes to `public/art/terminal-bg.webp`.
2. In `src/assets/manifest.ts`, change that entry's `status` from `'placeholder'` to `'final'` and fill in `provenance` (tool, prompt, date, licence notes).
3. Run `npm run build` (or open a PR). The service worker knows every file in `public/` by its content: the smallest size of each image (outside the evidence) is fetched on install, larger sizes when a screen first asks for them, and a changed file is fetched again on the next visit. See docs/PERFORMANCE.md.

## Artwork (ChatGPT or an artist)

The art prompt pack is in the project files (`art/nhuum-chatgpt-prompt-pack.md`), and the slot list is in `nhuum/art-slots.md`. Incoming PNGs are named `<slot-id>.png`.

| id | Format | Where it appears |
|---|---|---|
| terminal-bg | WebP 1080×1920 | Behind the Terminal at about 55% opacity, under the canvas static. Keep the lower half dark. |
| terminal-bg-alt | WebP 1080×1920 | The same room while containment is unstable (optional) |
| exterior-bg, corridor-bg, corridor-bg-figure | WebP 1080×1920 | Atmosphere and archive headers |
| constant-sigil | SVG or transparent PNG | Emblem, Lexicon record |
| glyph-0 … glyph-9 | SVG, viewBox 24×24, stroke 2.4 | Optional redraw of the Lexicon. It must stay legible at 14 px. |
| captain-portrait, captain-portrait-late, crew-portrait-{varga,tolliver,kessler,lind,hart,oyelaran} | WebP 800×1000 | Record headers for that character |
| ritual-order, ritual-tribute, ritual-conduit | SVG, single colour | Ritual cards and the featured tribute |
| archive-* (9 images) | WebP, about 1200 px on the long side | Archive record headers |
| app-icon | Square PNG, 1024+ | Home-screen icon, favicon, maskable and monochrome (themed) icons and the Android adaptive layers, drawn by `scripts/make-app-icon.py`: the Eye numeral as a total eclipse, a black moon in the corona with the ring broken by one flare. The themed icon is a separate silhouette (a thick broken ring and a four-point star) so it survives Android's single-colour themed icons. |

Puzzle boards are opaque panels, so no artwork ever sits behind a board.

Put the original PNG in `art/originals/` and add it to `scripts/make-art.py`, then run `npm run art` (needs Python with Pillow). Scenes are written as WebP at 640 and 1024 px wide; the browser picks the right one through `srcset`. Aim for under 300 KB per background.

## Music and sound (Suno)

| id | Kind | Spec |
|---|---|---|
| terminal-ambient | ambience, loop | 2 to 4 minutes, seamless loop, about -20 LUFS, no percussion, no vocals |
| ritual-ambient | music, loop | Seamless, about -22 LUFS, no stingers or dominant melody (it plays under Sudoku) |
| containment-ambient | ambience, loop | Plays while containment is unstable; its volume rises with severity |
| archive-ambient | music, loop | Seamless, about -20 LUFS |
| tribute-complete | sfx | 3 to 6 seconds, dry ending |
| ui-soft-click | sfx | Under 150 ms, quiet |

Interface sounds (relays, tape, wax seal, teleprinter, CRT hum) each have their own slot too; see `docs/SOUND.md`. Files go in `public/audio/<id>.mp3`, with provenance (Suno clip id, prompt, date, terms) in `docs/audio/PROVENANCE.md`. Sound is off until the player turns it on. Each slot's `gain` in the manifest can match loudness without re-exporting. Check Suno's usage and licensing terms for your plan before release.

## Artwork pack 1 (2026-11-28): where each piece is used

The six originals are kept untouched in `art/originals/` (in the repo, not deployed) and in the project files at `art/originals/`. `scripts/make-art.py` makes the web versions. Total shipped weight: about 1.6 MB of WebP, of which a phone downloads only the size it needs, as each screen is opened.

| Original | Web files | Manifest ids | Where it appears |
|---|---|---|---|
| `01_unmeasured.png`: the stone city in fog | `unmeasured-640/1024.webp` (99/231 KB) | `exterior-bg`, `archive-cathedral`, `archive-unplanned` | The landing image: top of the first-visit welcome card and of the setup sheet ("You are the communications officer of the Unmeasured"). Backdrop for the Log and Settings screens. Plates for the cathedral and unplanned-district records (different crops). |
| `02_app_icon.png`: the cracked sigil in its stone ring | PNG icons 32/64/180/192/512, maskable 512, `emblem-96/256.webp`, `icon-512.webp` | `app-icon`, `constant-sigil` | Home-screen icon, favicon and PWA icons. A cropped disc of it is the emblem beside the wordmark, with a slow ember glow, and the plate for "The Lexicon" record. |
| `03_communications_officer.png`: the officer at the glyph wall | `comms-officer-640/1024.webp` (74/151 KB) | `archive-transmission` | The thumbnail on the Terminal's "Incoming" and "Latest record" card, and the plate for every transmission and intercept record. |
| `04_alien_monolith.png`: the cube over the black lake | `monolith-640/1024.webp` (65/144 KB) | `ritual-bg` | The banner on the completion card after a puzzle, and the plate for the record on the Order. |
| `05_observatory.png`: the figure on the rail before the tower | `observatory-640/1024.webp` (115/246 KB) | `archive-observatory` | The plate for the observatory district record. |
| `06_constant_terminal.png`: the console under the eclipse | `constant-terminal-640/1024.webp` (139/276 KB) | `terminal-bg` | Not shown at the moment (the observation window replaced the painted backdrops); kept for a future record plate. |
| `07_station_window.png`: an earlier observation-window painting (supplied by Will) | none | none | Superseded by the window layer pack; original kept. |
| `08_station_window_violet.png`: the violet observation window (supplied by Will) | none | none | Superseded by the window layer pack; original kept. |

**How the art sets the interface.** Amber for everything you can press, crimson only for danger, cold cyan only for the puzzle cursor, phosphor green only for the radar. Since the window layer pack the painted backdrops are gone: the observation window is behind every screen, and these paintings appear as record plates and card images, graded as faded archive photographs.

## Art batch 01, 1980s (2026-11-28): where each piece is used

Originals are kept untouched in `art/originals/batch-01/` (with the batch README) and in the project files. `scripts/make-art.py` makes the web versions (WebP q84); the larger width is fetched only on big or dense screens and is not precached.

| Original | Web files | Manifest id | Where it appears |
|---|---|---|---|
| `01_terminal_containment_alt.png`: a dim communications room, a window onto a bridge-city, dark in the middle | `containment-alt-640/941.webp` (42/83 KB) | `terminal-bg-alt` | Behind the daily-rhythm card on the Terminal when containment is unstable or lapsed (30% opacity, the text sits on the dark middle); the plates for the containment-failure and radar-closing records. |
| `02_corridor_figure.png`: a lamp-lit corridor onto an impossible city, a figure at the far end | `corridor-figure-640/941.webp` (128/250 KB) | `corridor-bg-figure` | The plate for the Corridor C engineering report. |
| `03_captain_portrait.png`: Captain Ansel Marrow at the bridge consoles | `captain-640/1024.webp` (50/116 KB) | `captain-portrait` | The plate on every record from the captain (announcements and the standing order on the shutters). |
| `04_unmeasured_exterior.png`: the hull that becomes a city, over a cratered planet | `exterior-960/1672.webp` (80/229 KB) | `exterior-bg` | The first-visit premise card on the Terminal (cropped to the lit hull window and the city) and the hero of the callsign setup sheet. It replaces the old stone-city image in this slot; that painting stays on the cathedral and unplanned-district plates. |

Slots still open for the next batch (they show a drawn plate or the window until art arrives): `corridor-bg`, `captain-portrait-late`, the five crew portraits, the archive plates for the residential district, inner ocean, crew photograph, biological archive and duplicate chamber, and the ritual icons. The music slots, including the new `score`, are synthesised until Suno tracks arrive.

## The observation window (layer pack, 2026-11-28)

Will's layer pack is kept untouched in `art/originals/window/` (MASTER, SKY, PLANET, PLANET-DARK, CABIN, CABIN-LIT, RADAR, REFERENCE-SHEET). `scripts/make-window.py` (Pillow and numpy) cuts them into the web layers in `public/art/window/`, about 340 KB in all:

| File | From | What it is |
|---|---|---|
| `cabin.webp` | CABIN-LIT | The cabin with the green window keyed out (soft edge, spill removed). |
| `cabin-fx.webp` | CABIN-LIT | Masks: R the ceiling strip and sill glow, G the console lamps, B a soft glow around both. |
| `sky.webp` | SKY | The moon, the mist and the stars, as painted. |
| `planet.webp` | PLANET | Cropped to the planet and its halo. Its limb is a circle (centre 1968.7, 2439.1, radius 2328.6 in this file), which the renderer uses to turn it. |
| `planet-fx.webp` | PLANET | The fissure, lifted out with a high-pass (R sharp, G glow). |
| `master-960/2048.webp` | MASTER | The still shown without WebGL, and the plate for Survey and Radar records (`archive-window`). |

Not used: PLANET-DARK and CABIN do not line up with the other plates (different limb, different window), so the unlit looks are made by relighting instead; RADAR is a 512 px crop too soft to use, so the radar is drawn live. A NEBULA plate can be added later as another sky layer. See DECISIONS.md for how the window behaves.

### The filmed window (Suno Visuals, Nov 29 2026)

`art/originals/motion/window-limb-tendril.mp4` is a 5-second Suno Visuals clip (video-1, 480p) made from MASTER, with MASTER as both its first and last frame, so it starts and ends on the painting. In it a thin pale tendril curls along Orrin's limb and dissolves, and the strip light dies for a moment. Will picked this take from two. `public/art/window/reel-limb.mp4` (about 250 KB) is the same clip slowed to 10 seconds with blended frames.

`src/fx/window-reel.ts` plays it as a rare event over the live window. It plays only on the Terminal, after 45 seconds without a touch, and at most once every 6 minutes. It never plays with reduced motion, on Subdued or Minimal atmosphere, on a low battery or with Save-Data on. Any touch fades it out at once. It is fetched only when it is about to play, is never precached, and the service worker leaves video to the network because Safari needs byte ranges. Preview it with `?window=reel`. Raw takes and graded previews are in the project files under `nhuum/suno-visuals/`.

**Readability.** No art sits behind a puzzle board, which stays an opaque panel. Behind the play screen the window is dimmed to about a quarter and held still, under the board, keypad and tools.

## Status

Artwork pack 1 is installed (above). Remaining art slots (`terminal-bg-alt`, `corridor-bg`, `corridor-bg-figure`, the portraits, ritual icons, glyph redraws and six archive plates) are still placeholders, as are all audio slots. Placeholders are deliberate: the game is complete without them.

## Recovered evidence (Nov 28 2026)

29 images from three art packs (Movements 1–2, Movement 3, Movement 4 and photos). Originals are in `art/originals/evidence/` under their source filenames, with each pack's handoff README. They're listed in `src/assets/evidence.json`, built by `python3 scripts/make-evidence.py` into `public/art/evidence/<id>-<w>.webp`, and spread into `ART` with `kind: 'evidence'`.

- They are shown only as a record's plate in the Archive, never over a puzzle board.
- They are always shown whole (`fit: 'contain'`, no crop), so burned-in labels, timestamps and handwriting survive at every width. Tap one to see it full screen.
- A record can name a comparison set with `compare: [ids]`. The images share one frame, and the tabs swap them in place.
  - The corridor pair is on mt-001.
  - The Orrin frames 088 and 089 are on sv-012.
  - The four crew-photo variants (ev-26 to ev-29) are withheld for now, because some faces may resemble real actors. Their originals are kept in art/originals/evidence/ and listed under `withheld` in evidence.json. They're not built and no record uses them.
- `art.json` in 001-first-light records each image's record, source and hidden glyph.

**Likeness check:** before any incoming image goes in, check that no face resembles a real person (actors especially). If one might, withhold it and ask Will.

## Set 01, Set 02, backdrops and ritual card art (Nov 29 2026)

- **Archive stills.** Set 01 The Room (ev-30 to ev-39, Movement 1) and Set 02 Beyond the Door (ev-40 to ev-49, Movement 2) are evidence plates, built by `scripts/make-evidence.py` like the others. Set 01 frames 07 (tally wall) and 10 (Orrin view) are the repaired versions with fainter glyphs; the first versions are not in the repo. Records: `src/content/archive/packages/018-the-room-photographed/` (one texture record per image, opening at tributes 2 to 47). Handoff tables: `art/originals/evidence/README_set_*.md`.
- **Puzzle backdrops** (`backdrop-<name>` portrait 720/1024 and `backdrop-<name>-wide` landscape 1280/1672, `public/art/backdrops/`). Two per ritual, fixed per puzzle by its id (`src/ui/surfaces.ts`): Tribute = Formica, corkboard; Order = graph paper, green wall; Conduit = brushed steel, dead CRT; Precedence = wardroom slate, oxblood leatherette. A fixed, darkened layer behind the play screen; the board stays opaque, so numerals never sit on the texture. Landscape art is used when the screen is wider than 5:4. Square tile candidates are not used.
- **Ritual card art** (`card-<ritual>` square 320/640 and `card-<ritual>-hero` 768/1280, `public/art/rituals/`): the square cut on the home picker buttons, the hero still behind Today's puzzle and as a banner on each Rituals card.
- Build: `python3 scripts/make-surfaces.py` (originals in `art/originals/backdrops/` and `art/originals/rituals/`, with their handoff READMEs).
- Source zips: `1.zip` in project files is a second copy of the Set 01 repairs, `11.zip` is the Formica backdrop (B01, only delivered there), `111.zip` is a second copy of the corkboard backdrop.
- Tribute card art revised (Nov 29 later): the tokens now carry the ten glyphs, not digits. Supplied as square and portrait only; the hero (`tribute-hero`, 768/1254) is a 3:2 cut of the square. The portrait original is kept in `art/originals/rituals/` but not used yet.
- Set 03 The Long Corridor (Nov 29): ev-50 to ev-59, package `019-the-long-corridor` (lc-01 to lc-09, tributes 22 to 46). Frames 01 and 10 are one record with a 05:13 / 07:48 toggle (pair `service-corridor`).
- Set 04 The Signal Room (Nov 29): ev-60 to ev-69, package `020-the-signal-room` (sr-01 to sr-09, tributes 41 to 65, Movement 3). Frames 05 and 10 are one record with a 09:13 / 10:37 toggle (pair `tapping-desk`).
- Set 05 Exterior Plates (Nov 29): ev-70 to ev-79, package `021-exterior-plates` (xp-01 to xp-09, tributes 68 to 92, Movement 3); xp-01 has an 11:04 / 11:18 toggle (pair `bearing-018`). Frame 10 (the port backdrop) is an archive plate only; the live window stays on its layers. The Precedence card is now the commissioned R04 art (square and portrait; the hero is a 3:2 cut of the square); the temporary composite is gone.
- Set 06 The Ninth Residential (Nov 29): ev-80 to ev-89, package `024-the-ninth-residential` (nr-01 to nr-09, tributes 95 to 119, Movement 3). Frames 01 and 10 are one record with a 14:06 / 16:41 toggle (pair `cabin-gallery`).
- Precedence backdrops (Nov 29): B07 wardroom slate (`backdrop-slate`) and B08 oxblood leatherette (`backdrop-leatherette`), built by `scripts/make-surfaces.py`. The Precedence no longer borrows green wall and Formica.
