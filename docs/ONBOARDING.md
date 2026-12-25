# Onboarding

## The first five minutes (Dec 25 2026)

Tested with thirteen AI players who saw only the running game at phone size,
in three rounds. They are good at finding where a newcomer gets stuck. They say
nothing about whether real people come back.

- The title says **Begin**, or **Continue** only when a puzzle is under way, and
  always names the kind of puzzle in plain words ("The Order / Sudoku 6×6").
- **Today** in the title's links goes to the three daily tributes. It replaced an unlabelled dot.
- Day one features the first 6×6 Order (`FIRST_RITUAL` in src/core/daily.ts), so
  the title, the daily and the first seal agree. The seals are Order, Conduit and
  Precedence. Kakuro, which stopped three newcomers, starts from day two.
- Nothing opens over a first board. **How to play** sits under the heading until
  that ritual has been solved once.
- The day's recovered record or log sits **above Next** on the solved page. The
  first record offers the Explanation.
- **Next** names what it opens. The first solve of a kind today leads to the
  day's next open seal; "Another ..." below keeps to the same kind.
- **Plain numbers** is in the pause menu.
- The Conduit says why it stopped: a sealed wall, out of order, or squares left dark.
- The Kakuro sums have a fixed slot, so the board and keys never move.
- The studio mark always opens Stats, and the sliders always open Settings.

# The reels

Since Dec 18 2026 a reel plays only when asked for (How to play, Rules, Settings).
A short reel plays over the dimmed board. It is near-wordless: a pale touch works a tiny board,
and one short line of the station's voice sits underneath. It never explains
why. About ten seconds a ritual, about forty for all four.

| Ritual | What the reel shows | Lines |
|---|---|---|
| The Tribute (Kakuro) | A clue of 4 over two cells. 2 and 2 is refused (repeat), 1 and 3 is paid, with the sum spelled out under it. | "A sum, owed along its line." / "Never the same one twice." / "Paid in full." |
| The Order (6×6 Sudoku) | A row, a column and a 2×3 box, each short of one. The pad dims the numbers already used; the touch places the last one. | "Once in every row." / "…column." / "…box." |
| The Precedence (Futoshiki) | A 3×3. Row 1 and column 2 light up and the touch places their missing 1. Then a sign between the top two cells calls: 1 then 2 defies it and is refused (sign and cells go red), 2 then 1 is kept and the rest of the board settles. | "Once in every row and column." / "The point faces the lesser." / "Never against the sign." / "Every sign kept." |
| The Conduit | A shortcut from 1 to 3 that skips 2 and leaves cells dark is refused; then the full snake through every cell. | "Count up. Leave no chamber dark." / "Not like that." / "Every chamber. In order." |

All numbers are drawn with `numeral()`, so Translated, Dual, Native and Dialect
look exactly like the boards. Reduced motion keeps the same beats with no travel
or flicker. Skip, Escape, or any route change ends it. The puzzle timer does not
run while a reel plays.

## Who sees it

`riteDue()` in `src/ui/first-rite.ts`:

The rules below are kept for the flags they record; nothing plays uninvited now.

- Plays once per ritual (flag `rite:<id>`).
- Never plays for a ritual the player has finished, or whose older written
  lesson they saw (`howto:<id>`).
- Players who already had tributes when the reels shipped are stamped
  `rites:veteran` on their first visit and never get one uninvited for the
  three rituals that existed then. The Precedence arrived later, so it still
  plays once for them (unless they already answered one in the lab).
- Nothing but flags is written; progress is never touched.

## Replaying

- Settings → "How it is done" → "Watch them again" plays all four.
- The Rules sheet on the play screen has "Watch it done" for that ritual.
- The end of a first-run reel offers "Again", "Rules" and "Begin".

## Adding a ritual

Add a scene to `SCENES` in `src/fx/rite-reel.ts` (build a tiny board in the rig,
return timed beats). A ritual without a scene is skipped silently; the test in
`tests/rites.test.ts` fails until every shipped ritual has one.
