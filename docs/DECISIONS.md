# Implementation decisions

## Stack: following Cthulhoo

I read the studio's Cthulhoo repo first and followed its conventions rather than inventing new ones: Vite and TypeScript with no UI framework, a tiny `h()` DOM helper, Vitest tests in `tests/`, guarded `localStorage` that falls back to memory, a build-time service worker for offline play, a relative `base` so one build runs on GitHub Pages or inside a native wrapper, the same Pages workflow, and synthesised Web Audio instead of shipping placeholder audio files. I took Cthulhoo's motion rules too (slow, heavy, nothing bounces, idle things breathe on a seven-second cycle). No backend, accounts, paid dependencies or network calls. The only dependencies are fonts (IBM Plex Mono and Plex Sans Condensed, Latin subsets, SIL OFL).

## Rituals

Will asked to swap Killer Sudoku for **Kakuro**, as the easy entry ritual, with Sudoku and the Conduit a step harder. So the three rituals are the Tribute (Kakuro), the Order (Sudoku) and the Conduit (number path). The Tribute is listed first, and a new player's first featured tribute is always an easy Kakuro.

**Verified banks, not runtime generation.** `scripts/generate-banks.ts` builds each bank from a fixed seed. A puzzle is written only if an exhaustive solver proves exactly one solution and a human-style rater solves it without guessing. `tests/banks.test.ts` re-proves all of them (630 since the Nov 28 extension) on every test run.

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

All counters only rise, and unlocks are latched with a timestamp, so nothing is ever revoked. The unlock rules live in the archive packages (`src/content/archive/packages/`), not in the UI.

## The first screen

The Terminal is written for someone who has never heard of Nhuum. From top to bottom: the window, with the tagline "The debt must be paid in numbers." set into it; one card with today's puzzle ("The Tribute · Kakuro · Easy") and a single large amber button, "Play today's puzzle" (or Continue, or Play another once solved); for the first few visits, the exterior of The Unmeasured and two plain sentences of premise, with an optional link to choose a callsign; three tiles for all puzzles, story records (with what's new or how close the next one is) and progress; the latest record for returning players; then the daily rhythm (the covenant), labelled optional and explained in everyday words, with no warning tone when there is none. Containment only climbs above the tiles, with its red room behind it, when it actually needs attention. The crew count, instrument readout and intercom sit at the edges, quieter. A sound toggle is on the first screen, since sound starts off.

## Horror, kept off the board

Will asked for it to be "as scary as possible". The rule I kept is that the dread lives around the puzzle, never on it:

- **The observation window** (`src/fx/window.ts`, `window.glsl.ts`, `window-director.ts`). Will set the direction: dusty, faded 1980s science fiction, looking out of a window at a ruined planet, with something enormous in the mist beyond it that you are never quite sure you saw. It is built from his layer pack (sky, planet, cabin), composited live in one WebGL pass and seen from every screen: full on the Terminal, stepped back into the dark elsewhere, dim and still under a puzzle. On phones it looks out of the left corner of the window, past the console and its radar.
  - The planet plate's limb is a circle, so its face is mapped onto a sphere that turns a few degrees back and forth over two and a half minutes while ash drifts over it continuously. It grows slowly over the days since the first visit (about 0.3% a day, up to 9%) and a little more when things are bad: it is "coming up to meet the glass".
  - The fissure is lifted out of the planet plate as a mask and breathes, flows and brightens with instability and Assimilation.
  - The tentacle is only ever mist: a curve that rises from behind the limb and hooks over, drawn as streaks of mist. Most of the time it is barely there. Every few minutes, while nobody touches the screen, it gathers for half a minute; touch the screen and it scatters. A second, fainter one reaches in from the right. The radar shows a contact while it is gathering, and the Terminal's readout changes from SCOPE CLEAR to CONTACT 041°.
  - The cabin is relit by code: the ceiling strip, the console's amber, red and blue lamps (each with its own slow life), cold instrument light on the left wall, ember light from the planet on the metal. The glass carries dust, smudges, the strip's reflection and a faint mirror of the console.
  - Rare anomalies (roughly one every three to six minutes when stable, every minute or so when critical, never in the first ninety seconds): the moon lit from the wrong side, a star that goes out, a ghost contact walking in across the radar, the lamps dying for three seconds, and, only when you have been still for a while, someone sitting in the chair behind you, visible only in the glass. Touching the screen ends that one.
  - Covenant mood: stable is warm amber and a calm sky; the grace period cools the light, quickens the sky and brings the mist together more often; a lapsed covenant is dim red emergency light with a slow pulse. It worsens over about twenty seconds and recovers over a minute and a half, so a restored covenant feels like the room coming back to itself. The last mood is remembered between visits.
  - The film: lifted blacks, a faded warm grade, grain at 24 frames a second, a tiny gate weave and projector flicker (under 1%), and a vignette. Slow aurora and mist streams give the sky colour without neon.
  - Cost: it renders at the plates' own resolution (never finer), at 24 fps (12 on Subdued), and drops resolution if a phone cannot keep up. It holds one still frame for puzzles, reduced motion and Minimal atmosphere, and stops when the tab is hidden. Without WebGL the painted master is shown still.
- Earlier experiments (a procedural deep sky, a psychedelic fog layer, a rendered planet with the Severance on its horizon, animated paintings) were replaced by the window and removed from the code.
- **Type, 1980s:** headings, labels and archive text are Share Tech Mono (an OCR-style terminal face; Michroma retired in the story rework); instruments, the intercom, labels and transmissions are VT323 (a 1980s terminal face) with a phosphor glow; reading copy and puzzles stay in IBM Plex Mono and Plex Sans for legibility. All SIL OFL via Fontsource. Panels are console bezels with faint scan lines; the old paintings from pack 1 are treated as faded archive photographs.
- **The explanation, in fragments.** The station was put in orbit to measure a dead world (survey body ORRIN). At the Severance the fissure opened. Since then the planet fills more of the window every day while Navigation insists there is no decay, the long-range scope logs a contact at bearing 041 only when nobody is watching, and the mist beyond the planet gathers into lines. The captain's standing order keeps the shutters open: if it cannot see us counting, it comes closer to look. Eleven new records (Survey, Radar and a final unsent transmission) and new intercom lines carry this; nothing states it outright.
- Corrupted headings: letters briefly become glyphs or look-alikes. This applies only to headings, never puzzle content or long text, and the real text stays available to screen readers.
- (Superseded by the story rework: the intercom ticker is now the daily Murmured line, and the crew count is your section's roster.) If you are idle on the terminal, "Someone else is using this terminal." fades in with a whisper. The tab title becomes "∴ still counting" while you are away.
- The archive: 46 original records with an original cast (Captain Ansel Marrow, Dr. Ilse Varga, Chief Engineer Bram Tolliver, Security Chief Juno Kessler, Cartographer Petra Lind, Ensign Theo Hart, Archivist Femi Oyelaran). Some use your callsign, and the late ones are signed by you before the Severance. The structure is never explained.
- Interim score (until the Suno track for the `score` slot arrives): one long piece under every screen, quieter during puzzles. Slow detuned saw chords in D minor that swell and fade every fourteen seconds and never resolve, a low drone, a far-off high note now and then heard mostly through a long dark echo, all bent together by tape wow and flutter, under a thin hiss.
- Sound (off by default): a drone a hair flat of A under a slow analog synth pad, ventilation, metal settling, a sonar ping from the scope and quiet console chatter, square-wave key chirps, a wordless "oo" choir whose detune narrows as Assimilation rises, beating tritones and whispers while unstable, and a step tone in the Conduit that climbs a dark scale.

The limits: no flashing (every change takes seconds), no jump scares or loud events, and no gore. With reduced motion the canvas draws one still frame and headings stop changing. Settings → Atmosphere has Full, Subdued and Minimal. The board is an opaque high-contrast panel with non-colour cues for every state. The containment copy never implies real harm, and nothing is taken away. The cast, symbols and setting are original, with no Doctor Who material.

## Accessibility and mobile

The layout is portrait-first and was checked at 360, 390 and 430 CSS px with no horizontal overflow. Boards size themselves to the viewport width and height. Keypad keys are at least 58 px tall and tools 46 px. Navigation uses landmarks and the play screen has a live status line. Cells are labelled ("Row 3, column 4, 7, conflicts"). Sheets are native `<dialog>` elements. There are options for larger text, conflict marking, the timer and vibration. Safe-area insets are respected. It installs as a PWA and works offline after the first visit.

## Implemented vs deferred

**Implemented:** the three rituals with 270 verified puzzles; the Lexicon with three numeral modes; the daily featured tribute plus unrestricted play and practice replays; covenant plans (daily, weekly 1/3/5, custom 1 to 7, casual, pause); the seven-day grace period with recovery and lapse; four progression axes; 35 archive records with search and filters; the performance log; settings with export, import and reset; the atmosphere and synthesised sound; the asset manifest with 43 slots (37 art, 6 audio); PWA and offline play; unit tests and a browser end-to-end script.

**Deferred** (out of scope for this prototype, or waiting on assets): final artwork and music (the slots are ready); specific-weekday scheduling (custom weekly targets cover it for now); the future ritual catalogue; a narrative chapter system beyond threshold records; cloud sync and accounts; notifications; and puzzle banks larger than 90 per ritual.

**Not verified:** I have not tested on a physical phone. Layout checks were done in headless Chromium at phone sizes.


## The story rework (Nov 28)

Canon lives in `docs/lore-bible.md`; every record and Murmured line is checked against it. The story now arrives as living-archive update packages (`src/content/archive/packages/`, format in `docs/living-archive.md`, validated by `npm run archive` and the test suite). No schedule is ever announced to players.

- **Premise:** you wake alone in a sealed room (C-7) aboard the Unmeasured. One terminal works. Nobody aboard knows you exist; the rosters list you as relocated, voluntary. Present-day content shows absence, never people.
- **Movements by tributes paid:** The Room 0–9, The Voices 10–39, The Scale 40–119, The Self 120+.
- **Story cadence:** the first tribute opens one record, then every third tribute (3, 6, 9…) opens the next sealed record of the reached movement. Count-based, so every covenant rhythm works. Founding + first-light packages fill the queue to tribute 300.
- **One release a day (Nov 29 2026, Will):** however many tributes are offered, at most one new entry (archive record or terminal log) opens per local day (`LORE_PER_DAY`, `updateUnlocks` with a `ReleaseLimit`). Entries whose rule is met wait in a first-due, first-out queue (`due:<id>` flags); ties go main story, then side records, then logs. Sealed rows that are due show "Another day".
- **Retired art (Nov 29 2026, Will):** the glossy fantasy paintings of artwork pack 1 and any image of a person are listed in `RETIRED_ART` (src/assets/manifest.ts) and never shown; their records keep their text over the drawn plate. tests/release.test.ts guards it.
- **Wipe epoch (Nov 29 2026, Will):** `WIPE_EPOCH` in src/core/storage.ts. A save from an earlier epoch loads as a fresh save with only its settings kept, is written back at once, and so wipes once. Raise it to wipe everyone again.
- **Clearance ranks:** The Unwaking 0, Ear Against the Hull 3, One Who Counts in the Dark 10, Keeper of the Small Sums 20, Hollow Bearer 40, The Quiet Ledger 65, Tongue of Clicks 95, Lantern Over Orrin 130, The Unfalling 180, Bearing Forty-One 240, Debt Made Flesh 310, Nhuum 400 (over a year at one a day).
- **Reach** replaces Contact as the Log's main tracker: Untouched, At the hull, In the walls, In the hands, Behind the eyes, Counted.
- **Mastery (optional elite layer, never gates the story):** conduit-clean (medium+ Conduit, no wrong moves, no hints), order-steady (run of Sudoku tributes within 25% of your median), tribute-swift (medium+ Kakuro under 6 minutes, no hints), hard-clean (hard, no hints, no wrong moves).
- **Fluency:** counts only when solved entirely in one numeral mode. Dual < Native < Dialect. Dialect unlocks after 5 pure Native tributes and draws this week's glyph variant (`dialect.json`).
- **The terminal assistant:** a neutral system voice, never confirmed compromised; small deniable tells from Movement 3.
- **Crew counter:** your section's roster. 37 in Movements 1–2, 37 with census pending in 3, 38 in 4. Tapping shows one roster line.
- **Look:** Share Tech Mono for headings, labels and archive; boards keep Plex Mono. The Conduit path is dim copper. Hollow (0) is now a tall narrow oval so it can't be mistaken for the Eye (5) at phone size. The home premise mentions only the room, the terminal and the voices; the exterior image is gone from it. Archive filter chips appear only once their first record is recovered, and the archive never shows a total.

## Overnight batch (Nov 28, evening)

- **Type:** Courier Prime (typewriter) replaces Share Tech Mono for headings, labels and archive text: 1970s station paperwork rather than OCR. Bold for headings. VT323 stays for instruments; boards keep Plex Mono.
- **Names:** the archive is "What the Dark Kept" and the log is "The Measure of You" (tiles and page titles); the bottom tabs keep Archive and Log for wayfinding. "Pay a tribute" became "Offer a tribute"; "unpaid/paid" became "unanswered/answered/offered/received" everywhere a player reads it. The tagline keeps "paid".
- **Containment** is back to its covenant wording: "Containment · optional", Unbound, "No covenant has been made. Tributes still count.", "Make a covenant".
- **Home premise:** cryptic but says what to do: solve what the terminal gives you; each answer is a tribute that appeases the Constant.
- **Wipe:** "Wipe today's progress" under the hero and on the Unfinished card; two taps, never touches tributes already offered.
- **Notice board:** 50 goofy-cryptic notices, a new one every ten minutes.
- **Terminal logs:** 35 entries in the Log that unseal with tributes, rituals, behaviour, mastery, fluency and Reach.
- **Console screen:** the green radar now drops into auto-typing code, falling numbers or surfacing glyphs every half a minute or so, and very rarely (only when idle) one glyph fills it for a breath. A copy of it sits beside the readout on the Terminal so it can be seen on phones. Changes fade over 0.1–0.5 s; nothing strobes. ?window=code|rain|glyphs|stare previews them.
- **Falling glyphs:** a very faint fall of tiny glyphs over the window, behind every panel; off during puzzles, with reduced motion and with Minimal atmosphere; half density when Subdued.
- **First-run lessons:** the first time each ritual is opened, a short in-world note with a tiny worked example, the rules and the controls.

## Overnight batch, part 2 (Nov 28)

- **Banks extended to 210 per ritual (630 total).** Every shipped puzzle kept with its id; 40 new per difficulty from a second seed, each proven unique by the exhaustive solvers and rated without guessing, with duplicates of shipped grids, solutions and paths rejected. New puzzles sit in the same rating ranges as the old ones per difficulty. The daily pick hashes over the bigger pool, so the featured puzzle on the day of the extension changed once; an in-progress daily stays on the Terminal as Unfinished.
- **Rituals grid** shows thirty at a time, opening far enough to show your first unanswered puzzle, with "Show more".
- **Hints are "Listen":** something in the wall gives you one correct step, with a rotating line saying so. Same rules as before: noted in the log, never reduces anything.
- **Dialect:** 14 more weekly variants (to 2027-W12), generated by `scripts/make-dialect.py` as small deterministic drifts of the base shapes; arc radii never change, so every glyph stays itself.
- **Large text** now scales the whole interface (it only scaled body text before).
- **Native apps:** Capacitor 8 wrappers for iOS and Android (`ios/`, `android/`), built by `.github/workflows/native.yml`. See `docs/NATIVE.md`. Nothing is signed for a store or published.

- **Type (Nov 28, later):** Will found Courier Prime too friendly and asked for sharp and threatening, still retro. Headings and labels now use Big Shoulders Stencil Display (condensed military stencil, OFL). Reading text uses Special Elite (worn typewriter, Apache 2.0). Both are self-hosted from src/assets/fonts/. Share Tech Mono stays out because it read as futuristic. VT323 stays on the instruments and Plex Mono on the boards.
- **Results lines:** the pool grew to 22 or 23 lines per state, and none repeats within 8 solves in a session. The covenant explainer on the results panel shows only for the first 3 tributes; after that it says "Counted toward clearance."

- **Type (Nov 29):** Will wanted it properly terminal. Headings, labels and short lines now use VT323 (a DEC VT320 face, OFL); reading text uses IBM Plex Mono (OFL). Both come from @fontsource. Special Elite and Big Shoulders Stencil are removed. VT323 has one weight, so it is set larger and never bolded (src/styles/type.css). Boards and the keypad keep Plex.
- **Harsher type (Nov 29, later):** VT323 still read as friendly. Headings, labels and Murmured now use Workbench (OFL bitmap face, self-hosted, 5 KB) with its bleed and scanline axes, phosphor bloom, a slight horizontal smear and a rare jolt on big headings (src/styles/crt.css). Reading text, boards and the keypad stay Plex. Large text mode falls back to plain VT323 with no effects.
- **Three seals (Nov 29):** the home's ritual tiles are now the day's three seals. See docs/SEALS.md. The "Today's puzzle" hero is gone: the seal of the featured ritual opens the featured daily. The radar scope and survey readout are gone from the home. Copy trimmed across the app.

## Nov 29 2026: after the fresh-player playtest (Will)

- **Deeper layers count half.** Layers 2 and 3 of a descent add 0.5 each to clearance (rank, movement, difficulty ramp and story allowance). They still press seals, play the acceptance and count as answered. A full first day of four descents is 8 clearance, not 12.
- **A lore release needs that day's tribute.** Entries still fall due on time, but nothing opens on a day with no first answer; the oldest held entry opens with the day's first tribute. Hints say "After a tribute" on such a day.
- **Archive filter chips wrap** onto a second row on narrow screens instead of scrolling off the edge.
- **The day's featured ritual is fixed at dawn** (clearance the day began with), so a new player's seals never reshuffle mid-day.
- **First layers hold a year of daily seals.** Quick 6×6 Order 40 → 280, Easy Kakuro 70 → 280, Futoshiki 90 → 420 (280 easy, 70 medium, 70 hard). Purely additive; audit and remaining gaps in docs/DESCENT.md, "Supply".
- **Every descent layer holds a year (280).** Easy Conduit, every deeper layer, and classic Easy and Medium Order grow to 280. The banks move out of the main script. Puzzles without solutions are preloaded and loaded before the app starts; the solutions follow the first screen (`src/puzzles/banks.ts`), so the first screen is as fast as before. See docs/DESCENT.md, "Supply".

## Dec 25 2026: the first month's pacing

From the 30-day simulation of 29 Nov (three players). Full rules and a before-and-after table in docs/PACING.md.

- **The story sets the movement, not clearance.** Clearance is the earliest a movement can open; the Crew counter, results lines and top reach stage wait for its opening record. Ranks still follow tributes. Older saves keep what they had been shown.
- **Main story first,** with a side record after every two story days. When tributes outrun the story, backbone and chain records go ahead of texture.
- **Covenant records arrive when they are news** and take that day's release. Old news waits for the next time.
- **A lapse is said once,** on the first day the app is open after it.
- **The featured ritual is the first seal.** The pool's fixed order had made Kakuro the first seal three days in four.
- **"Quiz night, answer sheet" moves after "First transmission"** (seq 6 → 16; the chair instructions 9 → 11).
- **Eighteen appeased lines instead of five,** and none repeats until all have been used.
