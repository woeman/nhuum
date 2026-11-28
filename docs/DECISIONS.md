# Implementation decisions

## Stack: following Cthulhoo

I read the studio's Cthulhoo repo first and followed its conventions rather than inventing new ones: Vite and TypeScript with no UI framework, a tiny `h()` DOM helper, Vitest tests in `tests/`, guarded `localStorage` that falls back to memory, a build-time service worker for offline play, a relative `base` so one build runs on GitHub Pages or inside a native wrapper, the same Pages workflow, and synthesised Web Audio instead of shipping placeholder audio files. I took Cthulhoo's motion rules too (slow, heavy, nothing bounces, idle things breathe on a seven-second cycle). No backend, accounts, paid dependencies or network calls. The only dependencies are fonts (IBM Plex Mono and Plex Sans Condensed, Latin subsets, SIL OFL).

## Rituals

Will asked to swap Killer Sudoku for **Kakuro**, as the easy entry ritual, with Sudoku and the Conduit a step harder. So the three rituals are the Tribute (Kakuro), the Order (Sudoku) and the Conduit (number path). The Tribute is listed first, and a new player's first featured tribute is always an easy Kakuro.

**Verified banks, not runtime generation.** `scripts/generate-banks.ts` builds each bank from a fixed seed. A puzzle is written only if an exhaustive solver proves exactly one solution and a human-style rater solves it without guessing. `tests/banks.test.ts` re-proves all 270 on every test run.

- **Sudoku:** cells are removed in symmetric pairs while the solution stays unique. The rater applies singles, then locked candidates, pairs, triples and X-wing. *Easy* means singles only with 34+ givens. *Medium* means singles with fewer givens, or one or two locked-candidate steps. *Hard* means four or more advanced steps with 28 or fewer givens.
- **Kakuro:** random symmetric shapes, with runs of 2 to 6 cells. A random fill is then repaired until unique: while a second solution exists, change one digit where the two solutions disagree, favouring extreme digits, and recompute the clues. The rater uses whole-run combination reasoning. Difficulty is by grid size (6×6, 8×8, 9×9), and hard puzzles need 7 or more reasoning passes. The strip above the board lists the sums that fit the selected runs. This is a deliberate aid for the gentle ritual.
- **Conduit:** a random Hamiltonian path made by "backbite" moves from a serpentine, plus walls the path never crosses. Checkpoints are added until the path is unique, then removed while it stays unique. Every Conduit has exactly one solution, so the daily challenge is always unique. Completion is checked by the rules (start on 1, orthogonal steps, no walls, ascending checkpoints, full coverage, end on the highest checkpoint), so a valid alternative would be accepted if one ever existed.

**Input.** Digit rituals share `entry-board.ts`: tap a cell then a digit (tap the same digit again to clear), notes, erase, undo (200 steps), hints, conflict marking with a line as well as colour, auto-clearing of notes, and keyboard control (1 to 9, arrows, N, Backspace, Ctrl+Z). The Conduit supports drag-to-draw, tap-by-tap building, tap-to-cut, drag-back-to-retract, arrow keys, step back, undo and clear. Hints reveal one correct step from the stored solution. They are logged and never reduce rewards. Everything autosaves after each move and resumes after a refresh.

## The Constant's Lexicon

Ten original stroked glyphs (`src/glyphs/glyphs.ts`) built from three primitives: the interrupted ring, the straight stroke and the angle. The Constant never closes a circle, and only five (the Eye) has anything inside it. I checked them at 14 to 64 px and adjusted 2 and 3 so they look less like real scripts. Values never change. Game state is always plain numbers, and rendering is separate (`numerals.ts`). Numbers above nine are positional decimal. Every glyph number has an accessible numeric label.

There are three modes, switchable at any time. **Dual** is the default: glyphs with a small numeral in the corner. **Translated** uses familiar digits. **Native** shows glyphs only, with a Legend button always on the puzzle screen. Notes in Dual mode use small numerals, because two scripts do not fit in a ninth of a cell. In Kakuro clue cells, Dual shows glyphs only, and the selected-run strip spells out the sums with numerals.

## Covenant and progression

See [COVENANT.md](COVENANT.md). The covenant is a pure, replayed state machine with an injectable clock and time-zone-aware calendar maths.

There are four separate axes (`src/core/progression.ts`):

- **Mastery:** per ritual and difficulty, counting solves, best time and solves without hints.
- **Covenant:** current and best streak, kept windows and recoveries.
- **Clearance:** tributes paid. Each one unlocks a record at configured thresholds: 1 transmission, 3 crew report, 5 architectural fragment, 10 district record, and onward to 90.
- **Assimilation:** contact points. A first solve gives 2, a replay 1, and a Native solve +1. Six stages from *Uncontacted* to *Counted* drive the atmosphere and narrative, never difficulty. Higher Assimilation is not a punishment.

All counters only rise, and unlocks are latched with a timestamp, so nothing is ever revoked. The milestone thresholds live in `lore.json`, not in the UI.

## Horror, kept off the board

Will asked for it to be "as scary as possible". The rule I kept is that the dread lives around the puzzle, never on it:

- A deep-sky backdrop (`src/fx/sky.ts`), painted once at startup and turned by CSS (one turn an hour), modelled on long-exposure astrophotography: a Milky Way band with dark dust lanes; about 17,000 stars with real colour temperatures and a steep brightness curve, a handful with diffraction spikes; emission nebulae in narrowband colours (hydrogen red, oxygen teal, sulphur gold) with ridged filaments; and distant spiral galaxies.
- A live canvas over it (`src/fx/atmosphere.ts`): loud, saturated kaleidoscopic colour that slowly folds and shifts hue, rendered at 72 px and blown up across the whole screen so it is only ever soft and distant; a grey fog veil drifting over that; drifting emission gas; a low red core; the Constant as broken rings with tick marks and a faint bloom; black tendrils reaching in from the screen edges; dust; static; a rolling interference band; a vignette that tightens with a slow double pulse; and a crimson breath while containment is unstable. The colour grows louder with Assimilation and instability. During a puzzle everything drops to about half strength and the tendrils withdraw.
- Will then asked for far less colour: the sky is drained to a mostly grey photograph, the kaleidoscope is desaturated and only rises with Assimilation, and the drifting gas is lamp amber and stone grey, with crimson only when unstable. Artwork pack 1 now paints each screen (see [ASSETS.md](ASSETS.md) for where each image is used), and the procedural layers step back behind it.
- **The world below** (`src/fx/planet.ts`): from Will's mood references (a ship over a glowing planet, volcanic worlds, a planet split by a lava rift), an original rendered scene, not copied from any of them. The station hangs over a vast dead planet: dark basalt under a thin pale atmosphere and drifting ash, cracked by ember-glowing rifts, with one great wound across its face. It turns so slowly that the ground seems to drift toward the horizon. Rising from behind the far limb is the Severance: a black body with a burning, rayed corona, shedding faint streaks of debris toward the planet. It climbs higher and grows as Assimilation deepens, and the rifts burn brighter with Assimilation and instability. The paintings dissolve toward the bottom of the screen so the planet takes over there. It is rendered per pixel at 300 px wide and blown up so it is hazy, and redrawn once a second; puzzles show it at about half strength under an opaque board.
- Will supplied a station-window painting (a dark planet split by a burning rift) and asked for the background to "live and breathe". It is now the Terminal backdrop, and every painting is animated by an overlay canvas that only adds light: breathing, flowing embers, rolling ash, a swelling sun and flickering consoles (see ASSETS.md).
- Will then sent a violet station-window painting (a cracked planet with a moon and the Milky Way) and asked for it to "live and breathe". It is the Terminal backdrop now, and its planet actually turns: the painted surface is remapped onto a sphere and swung slowly back and forth, with the rift glowing as it moves. The earlier station window moved to the Log screen.
- Will asked for the margin eyes to go, so there are none. During an attention event the rings swing into line toward your last touch and the core brightens.
- Type: headings use IM Fell English SC (old press letters, wrong for a starship) with an SVG turbulence filter so large headings slowly crawl; narrative copy, records and the intercom use Special Elite (a worn typewriter). Puzzle boards, numbers and controls stay in IBM Plex for legibility. Both fonts are SIL OFL via Fontsource.
- **Attention.** Now and then the rings swing into line toward where you last touched the screen, and an iris with a slit pupil opens behind the terminal for a few seconds. This never happens during a puzzle.
- From Assimilation stage 2, tall figures stand at the edge of the static, at the far left or right, and fade if you wait.
- Corrupted headings: letters briefly become glyphs or look-alikes. This applies only to headings, never puzzle content or long text, and the real text stays available to screen readers.
- The intercom ticker and crew count drift with stage (38, then sometimes 39, then 4,859). If you are idle on the terminal, "Someone else is using this terminal." fades in with a whisper. The tab title becomes "∴ still counting" while you are away.
- The archive: 35 original records with an original cast (Captain Ansel Marrow, Dr. Ilse Varga, Chief Engineer Bram Tolliver, Security Chief Juno Kessler, Cartographer Petra Lind, Ensign Theo Hart, Archivist Femi Oyelaran). Some use your callsign, and the late ones are signed by you before the Severance. The structure is never explained.
- Sound (off by default): a drone a hair flat of A, ventilation, metal settling, a wordless "oo" choir whose detune narrows as Assimilation rises, beating tritones and whispers while unstable, and a step tone in the Conduit that climbs a dark scale.

The limits: no flashing (every change takes seconds), no jump scares or loud events, and no gore. With reduced motion the canvas draws one still frame and headings stop changing. Settings → Atmosphere has Full, Subdued and Minimal. The board is an opaque high-contrast panel with non-colour cues for every state. The containment copy never implies real harm, and nothing is taken away. The cast, symbols and setting are original, with no Doctor Who material.

## Accessibility and mobile

The layout is portrait-first and was checked at 360, 390 and 430 CSS px with no horizontal overflow. Boards size themselves to the viewport width and height. Keypad keys are at least 58 px tall and tools 46 px. Navigation uses landmarks and the play screen has a live status line. Cells are labelled ("Row 3, column 4, 7, conflicts"). Sheets are native `<dialog>` elements. There are options for larger text, conflict marking, the timer and vibration. Safe-area insets are respected. It installs as a PWA and works offline after the first visit.

## Implemented vs deferred

**Implemented:** the three rituals with 270 verified puzzles; the Lexicon with three numeral modes; the daily featured tribute plus unrestricted play and practice replays; covenant plans (daily, weekly 1/3/5, custom 1 to 7, casual, pause); the seven-day grace period with recovery and lapse; four progression axes; 35 archive records with search and filters; the performance log; settings with export, import and reset; the atmosphere and synthesised sound; the asset manifest with 43 slots (37 art, 6 audio); PWA and offline play; unit tests and a browser end-to-end script.

**Deferred** (out of scope for this prototype, or waiting on assets): final artwork and music (the slots are ready); specific-weekday scheduling (custom weekly targets cover it for now); the future ritual catalogue; a narrative chapter system beyond threshold records; cloud sync and accounts; notifications; native app wrappers; and puzzle banks larger than 90 per ritual.

**Not verified:** I have not tested on a physical phone. Layout checks were done in headless Chromium at phone sizes.
