# The descent and the acceptance (Nov 29, 2026)

## Going deeper

After any puzzle that sits in a ritual's chain, the results panel offers **Go deeper**: a harder layer of the same ritual, linked to the one just answered (`src/core/descent.ts`).

| Ritual | Layer 1 | Layer 2 | Layer 3 |
|---|---|---|---|
| The Order | Quick Sudoku 6×6 | Classic Sudoku 9×9, Easy | Classic Sudoku 9×9, Medium |
| The Tribute | Kakuro 6×6, Easy | Kakuro 8×8, Medium | Kakuro 9×9, Hard |
| The Conduit | Easy | Medium | Hard |
| The Precedence | Futoshiki 5×5, Easy | 6×6, Medium | 7×7, Hard |

- **Linked:** the layer below is fixed by a hash of the puzzle above, so the same quick puzzle always leads to the same place. Puzzles already answered are skipped while any remain.
- **Conduit layers are chained:** each layer is turned or mirrored (one of the board's 8 symmetries, `src/puzzles/conduit/transform.ts`) so that its entrance, checkpoint 1, sits where the last line ran out. A symmetry maps cells, walls and steps one-to-one, so uniqueness is unchanged. `tests/descent.test.ts` re-proves it for every turn on a sample of the bank. A session remembers the turn it started with, so a saved line always fits.
- **Real puzzles, real tributes:** each layer is an ordinary verified puzzle from the bank. Uniqueness, hints, saves and covenant credit work as they do everywhere else. A layer answered for the first time is a tribute in its own right (it presses a seal and plays the acceptance), but layers 2 and 3 add only half a tribute to clearance (`LAYER_WEIGHT` in `src/core/progression.ts`; Will, Nov 29 2026), so one long sitting cannot race through the easy and medium ramp. Clearance shows halves as ½. The bonus is the depth. Depth is stored on the session and the completion (`depth`), shown on the results panel ("Layer 2 of 3") and in the Log ("Deepest descent"), and it makes the acceptance heavier.
- **Why not literally extend the board:** a solved 6×6 Sudoku cannot become part of a valid 9×9 (the digits and boxes don't carry over), and grafting cells onto a solved Kakuro or Conduit would mean generating and proving new puzzles on the fly. Linked, pre-verified layers keep every uniqueness guarantee.

## The acceptance

When a tribute is taken (`src/fx/acceptance.ts`, `src/styles/acceptance.css`):

1. The room goes black (0.7 s) while the board collapses inward and goes dark.
2. One glyph swells out of the dark: the last digit you put down, or the checkpoint a Conduit line ended on. It comes in smeared red and cyan, blooming like hot phosphor over a low ember, with faint afterimages of other glyphs at the edges.
3. It beats twice like a pulse. On phones that support it, the haptics beat with it.
4. Full length only: for a moment the smear snaps away and the glyph goes sharp and still, as if it had noticed you, while the vignette closes in. A short line is typed underneath ("Received.", "Taken in.", and others).
5. It lets go slowly (1.7 s) and the results panel appears.

- **Sound:** `engine.accept()` synthesises a huge low groan: a 41 Hz sine and a soft-clipped saw sagging about a third down like stretched tape, a throat rattle of noise through two low formants pulsed at 5–8 Hz, and a long dark echo tail. Music and ambience duck under it. Deeper layers are lower and longer. A delivered `audio/acceptance-groan.mp3` (manifest id `acceptance-groan`, the Suno slot) replaces the synthesis.
- **Length:** full (about 5 s) on the day's first tribute and on every deeper layer, which are heavier: longer, redder, more beats, echoes of the glyph. Short (about 2.3 s) otherwise.
- **Settings:** Settings → Atmosphere and motion → "When a tribute is taken" offers full the first time each day (the default), always full, always short, or off. Off restores the old chime and results.
- **Accessibility:** tap or press any key to skip. Reduced motion gives a plain fade to black and back, with the glyph still. Muted sound means no groan.

## Supply (Nov 29, 2026)

Every sitting at a seal opens on a ritual's first layer, a player who goes deeper takes one puzzle from each layer below, and a ritual holds a seal three days in four. So every layer needs **274 puzzles for a year of daily seals without a repeat**. Every layer now holds 280. Audited in `tests/supply.test.ts`.

| Ritual | Layer 1 | Layer 2 | Layer 3 |
|---|---|---|---|
| The Order | 280 quick 6×6 (was 40) | 280 classic Easy (was 70) | 280 classic Medium (was 70) |
| The Tribute | 280 Easy 6×6 (was 70) | 280 Medium (was 70) | 280 Hard (was 70) |
| The Conduit | 280 Easy (was 70) | 280 Medium (was 70) | 280 Hard (was 70) |
| The Precedence | 280 Easy 5×5 (was 30) | 280 Medium 6×6 (was 30) | 280 Hard 7×7 (was 30) |

Classic Hard Order (70) sits outside the descent; only weekend dailies use it, about 26 a year.

- **Additive only.** Every shipped puzzle keeps its id, version and content, and the new ones continue each id sequence from a second seed. Each is proven unique, solvable without guessing, rated like the shipped ones for its difficulty, and never repeats a shipped puzzle. New quick 6×6 and Futoshiki batches ship gentlest first.
  - `npm run banks -- sudoku6 --quick 280`
  - `npm run banks -- sudoku --extend 280 --diffs easy,medium` (and the same for `kakuro` and `conduit` with `medium,hard`)
  - `node --experimental-strip-types scripts/extend-conduit-easy.ts 280`: appends Easy chambers, tunes them into the decisions band (docs/BALANCE.md) with the retune script, drops any it cannot tune or whose route another chamber already uses, and keeps new chambers at v1.
  - `node --experimental-strip-types scripts/generate-futoshiki.ts --extend`
- **Pick shift.** The daily and descent picks hash over the pool size, so the puzzle a given date or link lands on changed once with each extension. Answered puzzles are still skipped.
- **The banks load on their own, in two parts** (`src/puzzles/banks.ts`, split at build time by `src/content/banks/split.ts`). Each ritual's puzzles, without solutions or ratings, are a separate file that index.html preloads. They're loaded into the ritual before the app starts, so every pick sees the whole bank from the first frame. The solutions load once the page has finished loading, and a board waits for them if it opens first (a deep link on a slow first visit). A code-only deploy no longer downloads the banks again. The service worker caches every part with the rest of the code, and the native apps ship them in the bundle, so offline play is unchanged.
- **First visit, slow 4G** (`npm run perf`, same machine): first screen 2.01 s and 280 KB on this build, against 1.98 s and 251 KB on main with a quarter of the puzzles. The live window shows about 0.5 s later (5.0 s against 4.4 s), and the whole visit moves 656 KB against about 555 KB, because the solutions follow the first screen.
