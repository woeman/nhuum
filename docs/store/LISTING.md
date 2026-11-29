# Store listing copy

Drafts for the App Store and Google Play. Byte counts are checked against each store's limit. The voice follows `docs/lore-bible.md`: a sealed room, the planet Orrin, the Constant, nothing explained. Every block still says plainly that this is a logic-puzzle game.

Words kept out on purpose: pay, paid, debt, free, premium, unlock, reward, earn, coins, buy. (Will's rule: nothing that reads like money.) "Tribute", "offer", "answer" and "owed" are fine; they are the game's own words.

## Names

| Field | Limit | Text | Length |
|---|---|---|---|
| App Store name | 30 | **Nhuum** | 5 |
| ...if "Nhuum" is taken | 30 | Nhuum: Number Rituals | 21 |
| App Store subtitle | 30 | **Sudoku, Kakuro and the rest** | 27 |
| ...alternative | 30 | Logic puzzles in a sealed room | 30 |
| Google Play title | 30 | **Nhuum: Logic Puzzles** | 20 |
| Home-screen name (both) | — | Nhuum | already set in `capacitor.config.json` |

Play recommends a short descriptive word in the title for search, which is why it gets "Logic Puzzles". Apple's subtitle does that job instead.

## Google Play short description (80)

> Kakuro, Sudoku, path and Futoshiki puzzles in a sealed room. Owed in numbers.

77 characters.

## App Store promotional text (170)

> Four kinds of logic puzzle, set in an alien numeral script, in a room above a planet that is coming up to meet the glass. Each day it expects three answers.

156 characters. This field can be changed at any time without a new review, so it is the place for a seasonal line later.

## App Store keywords (100 bytes, comma separated, no spaces)

```
futoshiki,logic,number,puzzle,daily,horror,cosmic,brain,grid,path,glyph,cipher,offline,mystery,eerie
```

100 bytes. Apple already indexes the name and subtitle, so "nhuum", "sudoku" and "kakuro" are left out here. Google Play has no keyword field; it reads the title and descriptions.

## Long description (both stores, under 4,000)

Use the same text for the App Store description and the Play full description.

```
You are in a room above Orrin. The door is sealed. Nobody knows you are here.

Something called the Constant sends numbers. You answer them. That is the whole of the work, and it is a good, honest logic puzzle every time.

FOUR RITUALS
• The Tribute: Kakuro. Fill the cells so each run adds up to its clue. The gentle way in.
• The Order: Sudoku, a quick 6×6 or the classic 9×9.
• The Conduit: a number path. Draw one unbroken line through every chamber, visiting the numbers in order.
• The Precedence: Futoshiki. Every row and column holds each number once, and the signs between neighbours must hold.

Over 700 hand-checked puzzles, easy to hard. Every one has exactly one solution and can be solved by reasoning alone, never by guessing.

THE NUMERALS ARE NOT OURS
Every board is written in the Constant's own script. Learn it as you go, or keep a small conventional numeral beside each glyph, or switch to plain numbers whenever you like. The puzzle is the same either way.

THREE SEALS A DAY
Each day, three seals wait on the terminal. Answer a puzzle and one is pressed. Press all three and the room goes quiet for a while. Miss a day and nothing is taken from you. If you like a rhythm, you can promise one: a covenant with a seven-day grace period, kept or not as you choose.

GO DEEPER
Finish a puzzle and a harder layer is waiting underneath, if you want it. Each layer is a full puzzle of its own.

WHAT THE DARK KEPT
Every so often an answer recovers a record: a photograph, a note, a fragment of the room's history. One a day at most. They are yours to keep. They do not explain themselves.

FOR A PUZZLE APP, IT IS VERY QUIET
• No account, no sign-in, no internet needed.
• No adverts, no tracking, no data collected. Your progress stays on this device.
• Notes, undo, conflict marking, hints that cost nothing but pride.
• Large, clear boards built for one thumb. Reduced-motion and sound settings respected.
• A slow, dusty atmosphere that never gets in the way of the grid.

The window is not a screen. Do not look at it for too long.

Owed in numbers.
```

Puzzle count: 210 Kakuro + 250 Sudoku + 210 Conduit + 90 Futoshiki = 760 (README, Nov 29), so "over 700" stays true. Update it if the banks change.

## Other fields

| Field | Value |
|---|---|
| Primary category | Games › Puzzle (Apple). Game › Puzzle (Play). |
| Secondary category (Apple) | Games › Board, or Entertainment |
| Play tags (pick up to 5) | Logic, Sudoku, Number, Brain games, Single player |
| Price | Free to download, with no in-app purchases (this is a price setting in each console, not listing copy; the word "free" stays out of the text) |
| Copyright (Apple) | © 2026 The Dismal Studio |
| Developer name | The Dismal Studio (or your legal name on a personal Play account; Google shows that publicly) |
| Support URL | https://github.com/woeman/nhuum/issues (until a studio site or email exists) |
| Marketing URL | https://woeman.github.io/nhuum/ |
| Privacy policy URL | https://woeman.github.io/nhuum/privacy.html |
| Version | 0.1.0 (raise to 1.0.0 for the first public release) |

## "What's new" for the first release

```
The room is open. Four rituals, three seals a day, and a planet that has not stopped rising.
```
