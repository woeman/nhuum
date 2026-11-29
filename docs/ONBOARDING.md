# First-run reels (onboarding)

The first time a player opens each ritual, a short reel plays over the dimmed
board before they start. It is near-wordless: a pale touch works a tiny board,
and one short line of the station's voice sits underneath. It never explains
why. About ten seconds a ritual, about thirty for all three.

| Ritual | What the reel shows | Lines |
|---|---|---|
| The Tribute (Kakuro) | A clue of 4 over two cells. 2 and 2 is refused (repeat), 1 and 3 is paid, with the sum spelled out under it. | "A sum, owed along its line." / "Never the same one twice." / "Paid in full." |
| The Order (6×6 Sudoku) | A row, a column and a 2×3 box, each short of one. The pad dims the numbers already used; the touch places the last one. | "Once in every row." / "…column." / "…box." |
| The Conduit | A shortcut from 1 to 3 that skips 2 and leaves cells dark is refused; then the full snake through every cell. | "Count up. Leave no chamber dark." / "Not like that." / "Every chamber. In order." |

All numbers are drawn with `numeral()`, so Translated, Dual, Native and Dialect
look exactly like the boards. Reduced motion keeps the same beats with no travel
or flicker. Skip, Escape, or any route change ends it. The puzzle timer does not
run while a reel plays.

## Who sees it

`riteDue()` in `src/ui/first-rite.ts`:

- Plays once per ritual (flag `rite:<id>`).
- Never plays for a ritual the player has finished, or whose older written
  lesson they saw (`howto:<id>`).
- Players who already had tributes when the reels shipped are stamped
  `rites:veteran` on their first visit and never get one uninvited.
- Nothing but flags is written; progress is never touched.

## Replaying

- Settings → "How it is done" → "Watch them again" plays all three.
- The Rules sheet on the play screen has "Watch it done" for that ritual.
- The end of a first-run reel offers "Again", "Rules" and "Begin".

## Adding a ritual

Add a scene to `SCENES` in `src/fx/rite-reel.ts` (build a tiny board in the rig,
return timed beats). A ritual without a scene is skipped silently; the test in
`tests/rites.test.ts` fails until every shipped ritual has one.
