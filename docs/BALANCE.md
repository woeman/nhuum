# Easy balance (Nov 29, 2026)

Goal: the three Easy entry points should feel like comparable quick plays, measured by solve effort rather than raw cell count, without making the rituals mechanically identical. Run `npm run rate:easy` for the numbers below.

## Measured before the pass

| Easy ritual | Board | What the player enters | Effort measure |
|---|---|---|---|
| The Tribute (Kakuro) | 6×6 | 13 cells (median; 13–18) | runs of 2–4 cells; 3–6 passes of run reasoning |
| The Order (Sudoku) | 9×9 | 45 cells (43–47) | singles only, but four times the entry and scanning of the others |
| The Conduit | 5×5 or 6×5 | one line through 25–30 cells | 2–11 decisions, in no particular order (median 6) |

## What changed

**The Order: quick 6×6.** 40 new 6×6 puzzles (extended to 280 on Nov 29, see docs/DESCENT.md, "Supply") with 2×3 boxes (`order-6e001`…`order-6e040`, `size: 6` in `order.json`). Each is proven unique by the exhaustive solver in `src/puzzles/sudoku/grid.ts`, solvable with singles only, has 16–20 open cells (median 18) and 180°-symmetric givens. They ship as a ramp: 16 open cells first, 20 last, and within each count the grids with the most singles on offer come first. The classic 9×9 bank is byte-for-byte unchanged (same ids, versions and content) and still has Easy, Medium and Hard.

- An Easy Order daily is always the quick 6×6; Medium and Hard Order dailies are classic 9×9 (`src/core/daily.ts`).
- Labels name the size everywhere a puzzle is named: "Quick Sudoku 6×6" or "Classic Sudoku 9×9". The Rituals screen shows the two as separate labelled groups under Easy.
- The keypad shows 1–6 on a 6×6 board, and keys 7–9 are refused.
- Hints (Listen), conflicts, notes, undo, restart and autosave are the shared entry board, unchanged.
- The order-steady mastery metric keeps a separate pace for the 6×6, so quick grids never drag the 9×9 median down.
- The 9×9 solver is left as it was. The generic solver is cross-checked against it on the 9×9 bank in `tests/balance.test.ts`.

**The Tribute: content unchanged.** The Easy bank is already compact and consistent: 6×6, 13–18 white cells, runs of 2–4 cells, 3–6 passes. The one legibility problem was on the board. In the default Dual numeral mode, the clue cells showed only the alien glyph, so the sums the puzzle is built on could not be read at a glance. On 6×6 boards the clue now shows the conventional number beside the glyph. Bigger boards keep glyph-only clues because there is no room; their strip above the board shows the number.

**The Conduit: Easy chambers 6–70 retuned.** The original generator kept at least a quarter of the cells as checkpoints, so many chambers drew themselves. `src/puzzles/conduit/rate.ts` counts decisions: steps on the solution where a player tracing from 1 still has more than one move after the checks they can see (walls, out-of-order checkpoints, and moves that strand a cell or cut off a region). `scripts/retune-conduit-easy.ts` (`npm run retune:conduit`):

- leaves chambers 1–5 exactly as shipped (the approachable opening);
- requires 5–8 decisions in chambers 6–15 and 6–9 from chamber 16 (Medium sits around 10);
- leaves a chamber already in its band untouched (37 of 70);
- otherwise moves only the checkpoints on the same route and walls (17 chambers), or, where the board shape forces the route whatever the marks say, draws a new route on the same board size with at most 2 walls (16 chambers);
- keeps every retuned chamber unique (exhaustive solver), at 5–10 checkpoints, and bumps its `v` to 2.

Result: Easy decisions now run 5–9 (median 6) instead of 2–11, with no automatic chambers after the opening. Sizes are unchanged and there are no new rules.

## Saves and records

- Completions, tributes, streaks, covenant state, callsign and the archive are untouched. No storage key changed, so no migration was needed.
- Completions are keyed by `id@v`. A Conduit chamber answered at v1 still counts in your record and clearance, and still shows as answered in the Rituals grid; the daily and "next" never send you back to it (`Progress.answeredIds`, `App.answered`). If you choose to open it, the v2 board is a new puzzle, and answering it counts as a fresh first answer.
- An unfinished line saved on a v1 Conduit chamber that has since been retuned stays in the save, but is not offered as Unfinished, because it cannot fit the v2 board. Opening that chamber starts the v2 board fresh.
