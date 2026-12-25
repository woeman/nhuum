# Rare events

Six small things that go wrong, days apart, without comment. **Held for Will's review**: `SCARES_LIVE` in `src/scares/plan.ts` is `false`, so none can happen in normal play.

**See them:** open the app with `?scares` (https://woeman.github.io/nhuum/?scares). It uses a throwaway save, so real progress is untouched, and lists every event with a Play button.

| Event | What happens | Where | Needs |
|---|---|---|---|
| `unwind` | After a spin settles, the sphere stops dead, then turns back to exactly where it was before it was touched | Home | Motion on |
| `shadow` | Something comes between the light and the page, from the player's side of the glass. No outline. It leaves when touched | Home | Motion on |
| `silence` | Every loop stops for seven seconds. One heavy knock, close by. The sound returns slowly | Home, puzzle | Sound on |
| `taps` | Faint taps through the grille count out the last digit placed | Puzzle | Sound on |
| `occupancy` | The line under Continue reads "C-7 occupancy / 1", then 2, then 1 | Home | Movement 3 |
| `lastinput` | After three or more days away, the same line reads "Last input / 03:14 today" | Home | A real absence |

## Rules

- Never on a first visit: five tributes, and three full days since the first.
- Two to seven days between events, never the same one twice running, and even then most screens pass without one. `lastinput` ignores the spacing, at most once in 21 days.
- Nothing is ever drawn on or over a puzzle board. In a puzzle, events are sound only.
- Atmosphere: Minimal turns all of them off. Reduced motion turns off `unwind` and `shadow`. Sound off turns off `silence` and `taps`.
- No flashing and no loud sound. The knock works because everything else has stopped.
- Nothing acknowledges an event afterwards: no toast, record, log or counter.

## Canon

Checked against the lore bible. No event shows a person, addresses the player or gives a cause.

- `taps`: record as-030 already has taps matching the player's entries. The taps repeat the last digit whether it was right or wrong, so they are never a hint, and could be coincidence.
- `occupancy`: a terminal tell (section 11), so it waits for Movement 3. It never settles who, or whether.
- `lastinput`: 03:14 is channel nine's hour. It keys off a real absence, not a covenant lapse, because a covenant can lapse for someone who plays daily.

## Going live

Set `SCARES_LIVE` to `true`, update the first test in `tests/scares.test.ts`, and add the events to the bible's New canon log. To cut one, remove it from `SCARES`.
