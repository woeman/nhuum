# Artwork and music handoff

Every external asset has a stable id in `src/assets/manifest.ts`. The game never hard-codes an asset path. An entry marked `placeholder` is never fetched, so the build has no broken references, and the game draws its own stand-in: the canvas atmosphere, inline SVG marks, procedural archive plates, or Web Audio synthesis. Delivering an asset therefore needs no code changes.

## Installing a delivered file

1. Convert and optimise it (see the formats below), then save it under `public/` at the entry's `path`. For example, `terminal-bg` goes to `public/art/terminal-bg.webp`.
2. In `src/assets/manifest.ts`, change that entry's `status` from `'placeholder'` to `'final'` and fill in `provenance` (tool, prompt, date, licence notes).
3. Run `npm run build` (or open a PR). The service worker picks up everything in `public/`, so the file also works offline.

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
| app-icon | Square PNG, 1024+ | Home-screen icon, favicon and maskable icon, built by `npm run art`. |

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

Files go in `public/audio/<id>.mp3`, with provenance (Suno clip id, prompt, date, terms) in `docs/audio/PROVENANCE.md`. Sound is off until the player turns it on. Each slot's `gain` in the manifest can match loudness without re-exporting. Check Suno's usage and licensing terms for your plan before release.

## Artwork pack 1 (2026-11-28): where each piece is used

The six originals are kept untouched in `art/originals/` (in the repo, not deployed) and in the project files at `art/originals/`. `scripts/make-art.py` makes the web versions. Total shipped weight: about 1.6 MB of WebP, of which a phone downloads only the size it needs, as each screen is opened.

| Original | Web files | Manifest ids | Where it appears |
|---|---|---|---|
| `01_unmeasured.png`: the stone city in fog | `unmeasured-640/1024.webp` (99/231 KB) | `exterior-bg`, `archive-cathedral`, `archive-unplanned` | The landing image: top of the first-visit welcome card and of the setup sheet ("You are the communications officer of the Unmeasured"). Backdrop for the Log and Settings screens. Plates for the cathedral and unplanned-district records (different crops). |
| `02_app_icon.png`: the cracked sigil in its stone ring | PNG icons 32/64/180/192/512, maskable 512, `emblem-96/256.webp`, `icon-512.webp` | `app-icon`, `constant-sigil` | Home-screen icon, favicon and PWA icons. A cropped disc of it is the emblem beside the wordmark, with a slow ember glow, and the plate for "The Lexicon" record. |
| `03_communications_officer.png`: the officer at the glyph wall | `comms-officer-640/1024.webp` (74/151 KB) | `archive-transmission` | The thumbnail on the Terminal's "Incoming" and "Latest record" card, and the plate for every transmission and intercept record. |
| `04_alien_monolith.png`: the cube over the black lake | `monolith-640/1024.webp` (65/144 KB) | `ritual-bg` | Backdrop of the Rituals screen, a faint backdrop behind puzzles (22% opacity, under an opaque board), the banner on the "Tribute complete" sheet, and the plate for "On the Order". |
| `05_observatory.png`: the figure on the rail before the tower | `observatory-640/1024.webp` (115/246 KB) | `archive-observatory` | Backdrop of the Archive screen, and the plate for the observatory district record and the late "Synchrony" intercept. |
| `06_constant_terminal.png`: the console under the eclipse | `constant-terminal-640/1024.webp` (139/276 KB) | `terminal-bg` | Backdrop of the Log screen (it was the Terminal backdrop until the station window arrived). While containment is unstable a crimson cast bleeds down over it. |
| `07_station_window.png`: the observation window over the burning planet (supplied by Will on 2026-11-28) | `station-window-960/1672.webp` (85/198 KB) | `window-bg` | Backdrop of the Log screen, full height (it was the Terminal backdrop until the violet window replaced it). The procedural planet is hidden on this screen because the painting already shows it. |
| `08_station_window_violet.png`: the violet observation window, a cracked planet, a moon and the Milky Way over a console (supplied by Will on 2026-11-28; assumed to be his own ChatGPT image) | `violet-window-960/1672.webp` (50/145 KB) | `violet-window-bg` | The Terminal (home) backdrop, full height. On a phone it is cropped around the planet and its rift; wider screens show the moon and the console. The planet in this painting turns (see below). |

**How the art sets the interface.** The paintings are weathered stone and fog lit by small amber lamps, with red only around the Constant. The interface follows: graphite stone panels with bronze hairlines and amber corner marks; amber for everything you can press (primary buttons, links, tabs, selections, progress); crimson kept for instability, conflicts and the Conduit's path; cold cyan only for the puzzle cursor. Headings carry a faint lamp glow. Scenes fade in over 1.8 s and drift very slowly (a 70 s push-in), the lower part of every screen sinks into shadow so text stays legible, and the canvas layers (fog, rings, tendrils, static) still move over them. The procedural sky and colour layers step back wherever a painting is showing. With reduced motion the scenes and emblem are still; Minimal atmosphere dims them.

**Living paintings** (`src/fx/live-scene.ts`). Every painting has a transparent canvas laid exactly over it. The warm, bright pixels of each painting (lava, lamps, candles) are lifted into a mask once, then breathe on a five-second cycle while two noise fields slide through them, so the rift seems to flow and lamps gutter. Ash rolls across the view (inside the window on the station painting), the rising sun swells and turns its rays, and the console screens flicker slightly with a scan line sweeping down them. Paintings also push in slowly (45 s).

**The turning planet** (`src/fx/turning-planet.ts`). On the violet window the planet itself turns. Its outline was measured as an ellipse, everything inside is treated as the near face of a sphere, and a few times a second that face is rotated a few degrees and resampled from the painting, so the craters and the burning rift slide slowly across the globe and back over about 80 seconds. The rift glows as it moves, stars outside the planet twinkle, and the console lamps flicker. The maths is precomputed into lookup tables so each update is cheap; while a card covers most of the screen the far canvas layers are skipped. Nothing flashes; reduced motion freezes it all; during a puzzle the painting holds still.

**The planet.** Below the paintings, every screen now looks down on a rendered planet with glowing rifts and the Severance rising on its horizon (`src/fx/planet.ts`, no image file). Each painting fades out over the lower third of the screen to reveal it. A painted version could replace it later through a new `planet-bg` slot.

**Readability.** No art sits behind a puzzle board, which stays an opaque panel. Behind the play screen the scene is at 22%, under the board, keypad and tools.

## Status

Artwork pack 1 is installed (above). Remaining art slots (`terminal-bg-alt`, `corridor-bg`, `corridor-bg-figure`, the portraits, ritual icons, glyph redraws and six archive plates) are still placeholders, as are all audio slots. Placeholders are deliberate: the game is complete without them.
