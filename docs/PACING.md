# Pacing

What arrives when, and why. Rules: `src/core/progression.ts` (`storyAhead`, `updateUnlocks`) and `src/core/seals.ts`. Tests: `tests/pacing.test.ts`, which plays three simulated players against the real archive in about a second. `npm run month` plays the same three in a browser.

## The day's release

One entry a day at most, and only on a day with a tribute (Will, Nov 29 2026). Which one, in this order:

1. **Covenant news.** A record about a lapse, a recovery or an open grace period, while it is still news. A lapse or recovery is news for seven days from when the app is next opened. After that the record waits until it happens again, because "Covenant lapsed" three weeks late reads as a mistake.
2. **The main story**, if a record has been earned: one at the first tribute, then one every third. After two story days in a row, a waiting side record takes the next day.
3. **The side record or terminal log** that has been due longest. A record tagged with a later movement waits until the story gets there.

## The story's order

Backbone and chain records are the *spine*. Everything else is *texture*.

- **Caught up:** the current movement as authored, by `seq`.
- **Behind** (clearance has reached a later movement): only the spine of the current movement, then the next movement's opening record. The texture left behind comes back later. In Movement 4 it takes every other story slot, so the archive still ends on Movement 4 records.

No movement opens before the spine of the one before it, however fast someone plays.

## What the player is shown

Clearance (10, 40 and 120 tributes) is the earliest a movement can open. The movement on screen changes when its opening record is released, and with it the Crew counter, the results lines, the Movement in Stats and the ceiling on the reach stage ("Counted" belongs to Movement 4). Clearance ranks still follow tributes alone: they are a count of work done and give nothing away.

A save from before Dec 2026 keeps the movement and reach stage it had already been shown (`story:movement` and `story:stage` in the save's flags).

## What sealed rows say

Only one entry opens a day, so a sealed row never promises what today cannot deliver. The entry today's first tribute will open says "After a tribute". Everything else that is due says "Another day". Only the next main-story record counts down, and only while today's release is still to come. Side records say what they need ("More of the Conduit") without a number. In the test for the first five minutes, two of five new players solved a puzzle for "1 more tribute in the Conduit", got nothing because the day's record had already come, and felt cheated.

## A lapse

On a daily covenant the next window opens the instant the old one lapses, so the lapse itself was never visible. The first day the app is open afterwards, the covenant section moves up under the seals and says "The covenant lapsed. It has begun again." `App.lapseIsNews` is true for that local day.

## Before and after

Three simulated players, 20:00 Sydney time, from 30 Nov 2026. *Steady* presses the first seal each day. *Lapser* misses days 5 to 8 and 14 to 24. *Binger* presses all three seals and goes to the bottom of every descent. Day each thing arrived:

| | Steady | Lapser | Binger |
|---|---|---|---|
| First transmission | 21 → **3** | 39 → **3** | 30 → **2** |
| Movement 2's opening record | 86 → **12** | 109 → **12** | 105 → **4** |
| Movement 3 on screen | 40 → **63** | 51 → **71** | 7 → **22** |
| Crew counter reads 38 | 120 → **138** | 131 → **149** | 20 → **38** |
| Story records in 30 days | 5 → **11** | 2 → **6** | 4 → **20** |
| "Containment failure protocol" (happens day 9) | | 27 → **9** | |
| "Covenant lapsed" (found day 25) | | 51 → **25** | |
| Kakuro, days out of 30 | 23 → **9** | | |

Before, the opening records of Movements 3 and 4 had not arrived by day 150 for any of them, though the screen had already moved on.

The cost: side records give up days to the story, so the first Exterior Plate (Set 05) moves from day 97 to 119 for the steady player and the Welcome Pack from 124 to 145. To bring either forward, lower its unlock number.
