# The Redaction (Hitori), lab ritual

A candidate fifth ritual, added Nov 29 2026. It is in the lab only: open the
game once with `?lab` (remembered on the device, `?lab=off` hides it again) and
it appears last on the Rituals screen. It is not in `RITUALS`, the daily pick,
the seal pool, the Log or the Settings reel replay.

## Why Hitori

The four public rituals all write numbers into empty cells (Kakuro, Sudoku,
Futoshiki) or draw a line (Conduit). Hitori adds a new verb: the grid is
already full and you take figures away. That suits phones (one tap per move,
no keypad) and the archive's own convention for lost text, the ▒▒▒ block, so
a struck cell is drawn as a dithered redaction block with the figure ghosting
through. Every cell shows a glyph, so the board is also the best showcase yet
for the Native numerals: finding twins means reading the script.

Rejected: KenKen and Skyscrapers are both Latin squares again (three of five
rituals would share that core), and Hidato is too close to the Conduit.

## Rules (plain Hitori)

1. Strike out cells until no figure appears twice in any row or column.
2. Struck cells never touch side by side (corners may meet).
3. The cells left standing stay joined in one piece.

Every banked puzzle has exactly one answer under these rules as written, with
no house rule (`countSolutions` lets any cell be struck, lone figures
included). `isSolved` checks the rules, never the stored answer.

## Bank and layers

`scripts/generate-hitori.ts` (fixed seed) writes `src/content/banks/redaction.json`:
280 puzzles per layer, so it is already a year of seals deep if it launches.

| Layer | Size | Logic needed (`logicSolve`) |
|---|---|---|
| Easy | 5×5 | sight only, or sight plus joining |
| Medium | 6×6 | joining (a cell whose strike would wall others off must stand) |
| Hard | 7×7 | one step of looking ahead (suppose a cell struck, follow the rules, find a contradiction) |

Sight is: a figure with no twin stands; a struck cell's neighbours stand; a
standing figure strikes its twins; between two twins (X ? X) the middle stands;
of two twins side by side one goes, so every other twin in that line goes.
Nothing deeper than one step ahead is ever needed.

## Board

`src/puzzles/hitori/ritual.ts` mounts its own board. A tap cycles open → struck
→ kept → open. The Keep tool makes taps place and clear kept rings only, and a
drag from a freshly kept cell spreads kept marks (strikes never spread, since
two struck neighbours are never right). Undo, Clear, hints (fixes a wrong mark
first, else settles a twin), conflicts (struck neighbours, a figure kept twice,
standing cells walled off) and keyboard control (arrows, Space, X, K,
Backspace, Ctrl+Z) all work. The info line counts figures still read twice.

The first open plays a reel (`redaction` in `src/fx/rite-reel.ts`): "Each
figure is read once." / "The struck never touch." / "Nothing is walled in." /
"Nothing read twice."

## Kept out of the live game

`App.complete` makes any lab ritual's solve practice and tags the record
`lab: true`. It never counts as tribute, presses a seal, moves the covenant,
clearance or reach, or opens a record; `computeProgress` only uses it to show
the puzzle as answered. The Log lists it as "lab".
The play title says "lab" and the results say "Lab preview: never counted as
tribute." So the bank, ids and rules can still change before launch.

## Temporary pieces

- Card art: `scripts/make-temp-redaction-card.ts` (a typed glyph sheet with
  redaction bars on the corkboard backdrop). Replace with a commissioned
  `R05_the_redaction_{square,hero}.png` via `scripts/make-surfaces.py`.
- Backdrops: borrowed corkboard and graph paper (`BACKDROPS` in `src/ui/surfaces.ts`).

## To launch it

Move `redaction` from `LAB_RITUALS` to `RITUALS` in `src/puzzles/registry.ts`.
It then joins the daily rotation and the seal pool (five rituals: each rests
two days in five), so the featured ritual per date shifts, as it did for the
Precedence. Add `redaction` to `VETERAN_KNOWN` only if veterans should skip its
reel (they should not). Update `tests/redaction.test.ts`, `tests/seals.test.ts`,
the e2e lab block, `docs/SEALS.md` and `docs/DESCENT.md`.
