# Nhuum

*Every solution brings you closer to becoming one.*

A mobile-first premium logic-puzzle app from The Dismal Studio, with a cosmic-horror mythology underneath. You are the communications officer of the Unmeasured, a structure that may or may not be a ship. Since the Severance, something called the Constant has been sending numbers. Each correct answer quiets the hull. Each one also teaches you to think a little more like it.

The game is meant to be enjoyable as an everyday puzzle app even if you ignore the story completely.

**Play:** https://woeman.github.io/nhuum/ (published from `main`). On a phone, use *Add to Home Screen* to install it. It then works offline.

## The rituals

| Ritual | Standard name | Bank |
|---|---|---|
| The Tribute | Kakuro, the gentle entry ritual | 840 puzzles: 280 easy (6×6), 280 medium (8×8), 280 hard (9×9) |
| The Order | Sudoku: quick 6×6 (2×3 boxes) or classic 9×9 | 910 puzzles: 280 quick 6×6 easy, plus the classic 9×9 bank of 280 easy, 280 medium, 70 hard |
| The Conduit | Sequential number path | 840 puzzles: 280 easy (5×5 and 6×5), 280 medium (6×6 and 7×6), 280 hard (7×7 and 8×7). Easy chambers 6–280 are tuned to need real decisions (see docs/BALANCE.md) |
| The Precedence | Futoshiki (signs between neighbours) | 840 puzzles: 280 easy (5×5), 280 medium (6×6), 280 hard (7×7, few signs) |

Every puzzle has been proven to have exactly one solution, and can be solved by a human-style solver without guessing. Each ritual also has its own "how to play" guide. `npm test` re-verifies every puzzle.

## Run it

You need Node.js 22 or newer.

```sh
npm install
npm run dev        # http://localhost:5173, live reload
```

Add `?fresh` to the address to play without saving progress. Add `?haunt=4,0.8` to preview the late-game atmosphere: the first number is the Assimilation stage (0 to 5) and the second is how unstable containment is (0 to 1). It changes only what you see, not your save.

| Command | What it does |
|---|---|
| `npm test` | Unit tests: verifies all 3,430 puzzles, rule engines, covenant state machine, progression, storage, daily pick |
| `npm run build` | Type-checks and builds the site into `dist/`, including the offline service worker |
| `npm run preview` | Serves the built site on port 4173 |
| `npm run month -- <steady\|lapser\|binger> <outDir>` | Plays 30 days as one of three players against `npm run preview`, with a log and screenshots |
| `npm run e2e` | Browser end-to-end checks against `npm run preview` (Playwright) |
| `npm run perf` | Phone performance check against `npm run preview`: first-load bytes and timings on slow 4G, install size, the window's frame rate and shader work per screen (docs/PERFORMANCE.md) |
| `npm run shots` | Screenshots of every screen at phone widths (`WIDTHS=360,390,430`) |
| `npm run banks` | Regenerates the puzzle banks from fixed seeds (about 4 minutes) |
| `npm run icons` | Renders PNG app icons from `public/icons/app-icon.svg` |

## Where things live

| Path | What |
|---|---|
| `src/puzzles/<ritual>/solver.ts` | Rules, exhaustive solvers (uniqueness), human-style raters (difficulty) |
| `src/puzzles/<ritual>/ritual.ts` | The ritual's board, controls and metadata |
| `src/puzzles/entry-board.ts` | Shared digit-entry engine (selection, notes, undo, hints, keyboard) |
| `src/puzzles/registry.ts` | The list of rituals. New puzzle types are added here |
| `src/content/banks/*.json` | Verified puzzle banks (stable ids, versioned) |
| `src/content/archive/packages/*/` | The living archive: records, murmured lines, clips, art, dialects (see docs/living-archive.md) |
| `src/content/murmured.ts` | The daily Murmured line (pool in `src/content/archive/packages/*/murmured.json`) |
| `src/core/covenant.ts` | Tribute Covenant and grace period state machine |
| `src/core/progression.ts` | Mastery, clearance, assimilation, unlocks |
| `src/core/storage.ts` | Versioned local save, migration, export and import |
| `src/core/time.ts` | Time-zone-aware calendar maths (injectable clock) |
| `src/glyphs/` | The Constant's Lexicon (numerals 0 to 9) and the numeral renderer |
| `src/assets/manifest.ts` | Every artwork and music slot, with placeholder or final status |
| `src/audio/engine.ts` | Synthesised stand-in audio, plus playback of delivered tracks |
| `src/fx/` | Atmosphere canvas and corrupted headings |
| `src/screens/` | Terminal, Rituals, Play, Archive, Log, Settings |
| `docs/` | Decisions, covenant rules, asset handoff |
| `ios/`, `android/`, `src/native/` | The Capacitor app wrappers and the native-only code (see docs/NATIVE.md) |

## Docs

- [docs/DECISIONS.md](docs/DECISIONS.md): implementation decisions, what is implemented and what is deferred
- [docs/COVENANT.md](docs/COVENANT.md): the covenant, grace period and boundary cases
- [docs/ASSETS.md](docs/ASSETS.md): how to deliver ChatGPT artwork and Suno music
- [docs/RITUALS.md](docs/RITUALS.md): how to add a new puzzle type, puzzles or lore
- [docs/SCARES.md](docs/SCARES.md): the rare events (held), their rules, and the `?scares` preview
- [docs/NATIVE.md](docs/NATIVE.md): the iOS and Android apps, installing the APK, and the account steps for TestFlight and Play

## Data

All progress is stored in this browser on this device (`localStorage`, one versioned document). It is not synced, and there are no accounts. Settings → Your data can export a copy and import it on another device.
