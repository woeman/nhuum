# Adding rituals, puzzles and lore

## A new puzzle type

1. `src/puzzles/<name>/solver.ts`: the rules (an `isSolved` that checks rules, never just compares against a stored answer), an exhaustive `countSolutions(limit)`, and ideally a human-style `rate()`.
2. Generation: add a section to `scripts/generate-banks.ts` with a fixed seed. Only write puzzles that are proven unique and logically solvable. Label difficulty from what the rater measured.
3. `src/puzzles/<name>/ritual.ts`: implement the `Ritual` interface in `src/puzzles/types.ts`, which covers metadata, rules and controls text, `initialState`, `restoreState`, `isSolved`, `progress` and `mount`. Digit-entry puzzles can reuse `entry-board.ts`. Path or shading puzzles mount their own board (see `conduit/ritual.ts`).
4. Register it in `src/puzzles/registry.ts`, add `ritual-<name>` to the asset manifest, and add a card mark in `src/ui/art.ts`.
5. Add a verification block to `tests/banks.test.ts`.

A ritual with more than one board format (the Order's quick 6×6 and classic 9×9) sets `variantOf` and `kindOf` on its `Ritual`: the Rituals screen groups its puzzles by format, labels show the size, and "next puzzle" stays in the same format. See `docs/BALANCE.md`.

The catalogue in the brief (Slitherlink, Nonograms, Hitori, Nurikabe, Futoshiki) fits this shape. Nonograms would mount their own board. Futoshiki could reuse the entry board with inequality marks drawn by `drawStatic`.

## Lab rituals

A ritual can be previewed before launch by listing it in `LAB_RITUALS` (`src/puzzles/registry.ts`): it shows only with `?lab`, never joins the daily pick or seals, and its solves count for nothing. The Redaction (Hitori) is there now: see `docs/REDACTION.md`.

## Layers

A new ritual joins the descent by adding its chain to `CHAINS` in `src/core/descent.ts` (see `docs/DESCENT.md`).

## More puzzles

Append to a bank with new ids. Never change a shipped puzzle in place: give it a new `v`, because completions are keyed by `id@v`. A puzzle answered at an earlier version still shows as answered (`App.answered`), and answering the new version counts as a fresh first answer.

## Lore

Records now live in the living archive: see `docs/living-archive.md` for the package format and the current unlock rules (the table below is the retired lore.json format, kept for history). Ids are permanent once shipped.

| type | fields | met when |
|---|---|---|
| clearance | n | n tributes paid |
| ritual | ritual, n | n tributes of one ritual |
| difficulty | difficulty, n | n tributes at that difficulty |
| native | n | n tributes solved in Native numerals |
| assimilation | n | contact points ≥ n |
| condition | condition (`unstable`, `recovered`, `lapsed`) | the player has experienced it |

`{callsign}` and `{CALLSIGN}` are replaced with the player's callsign. `chrono` is days since the Severance and sets the archive order. `asset` names a manifest image.

Narrative chapters arrive as living-archive update packages (records, Murmured lines, clips, art, dialect): see `docs/living-archive.md` and the canon in `docs/lore-bible.md`.
