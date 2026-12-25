# The Tribute Covenant

Implementation: `src/core/covenant.ts`. Tests: `tests/covenant.test.ts` (27 cases, including the daylight-saving changes in Sydney and New York).

The state is always *derived*: the game replays two append-only lists (plan changes and eligible tributes) up to "now", every time the app opens or changes. Nothing runs in the background and nothing is simulated. Given the same inputs, the result is always the same.

## Plans

| Plan | Window | Requirement |
|---|---|---|
| Daily | each local calendar day | 1 tribute |
| Weekly 1, 3 or 5 | each Monday-to-Sunday local week | 1, 3 or 5 tributes, on any days |
| Custom | each Monday-to-Sunday local week | 1 to 7 tributes |
| Casual | none | none; no streak |
| Paused | none | none; the grace clock stops |

A **tribute** is the first completion of a puzzle version (`ritual:id@v`). Replays are practice: they add Assimilation but are never tributes.

## Rules

1. **Effective time.** A new or changed plan takes effect at the next local midnight in the covenant's time zone. Today is always free, so there is never a penalty before enrolment. Pausing and going casual take effect immediately, because they only reduce what is owed. A second request before midnight replaces the first.
2. **Windows.** Days and weeks are local calendar periods (`startOfDay` finds the first instant of each local date), never 24-hour blocks or UTC midnight. A 23-hour or 25-hour daylight-saving day is still one day.
3. **Partial windows.** If a weekly plan starts mid-week, the first week asks for `floor(target × fullDays / 7)`: a fair share, rounded down. A daily window cut short by a pause asks for nothing.
4. **Allocation.** Each tribute counts exactly once. It goes first to the open window's requirement (*current*), then to outstanding arrears (*catch-up*), and otherwise it is *extra*. The log shows which.
5. **A miss** is recognised only when a window closes short. Daily: +1 arrear. Weekly: +(requirement − paid).
6. **Grace period.** The first miss opens a 7-day Containment Grace Period, ending at local midnight seven calendar days after the window closed (for example, if 2 Dec is missed, the window closes at 3 Dec 00:00 and the deadline is 10 Dec 00:00). Later misses add arrears but never move the deadline. The terminal shows the arrears, the time left and the exact deadline with its time zone.
7. **Recovery.** Clearing every arrear before the deadline restores containment. The missed windows count as settled, so the streak continues as if they had been kept.
8. **Lapse.** At the deadline, if arrears remain: the streak closes (best streak is kept), arrears are cleared, and windows that closed at or before the deadline belong to the old cycle. The next window starts fresh. The condition shows *Breached* until a window is kept. On a daily plan the next window opens at the same instant, so the first day the app is open after a lapse also says so in a line (docs/PACING.md).
9. **Pause.** Pausing during a grace period suspends its clock. Resuming (effective at the next midnight) gives back exactly the time that was left.
10. **Casual** closes an active covenant gently: no arrears, no grace period, streak 0, best streak kept.
11. **Never taken away:** records, mastery, clearance, the log, best streak and access to puzzles. Containment changes only the atmosphere: red light, static, unsettling intercom lines and the *Unstable* status. The puzzle board is untouched.

Parameters live in `DEFAULT_CONFIG` (`graceDays: 7`).

## Boundary cases (all tested)

- One second before the deadline: still unstable. At the deadline: lapsed.
- A catch-up tribute after the deadline counts as current or extra, never as catch-up.
- A window that closes at the same instant as the deadline is part of the old cycle and adds no new arrears.
- The same completion key submitted twice (refresh, double event) is allocated once.
- A weekly shortfall is recognised only after Sunday's local midnight.
- Plan changes keep lifetime counters and best streak.

## Time zone

The covenant records the zone it was made in (the device's zone by default) and shows it wherever times appear. Travelling does not move your windows. Choosing a new plan in Settings offers the device's current zone, and the change takes effect going forward.

## The daily tribute

`src/core/daily.ts`. The featured puzzle is chosen from the local date: rituals rotate Tribute, Order, Conduit by day number, and difficulty follows the week (Monday and Tuesday easy, Wednesday to Friday medium, weekends hard). New players are eased in: their first ever tribute is an easy Kakuro, difficulty is capped at easy until 5 tributes and at medium until 15. If the featured puzzle has already been paid, the next unpaid one of the same kind stands in. Any first solve pays a tribute, not just the featured one.

## Puzzle bank rotation

Puzzles are keyed by `id@v`. To fix a puzzle, bump its `v`: old completions stay in the log, and the new version can be offered again. To add puzzles, append them with new ids (`npm run banks -- all --extend N` keeps every shipped puzzle and appends verified new ones up to N per difficulty). When every puzzle of a kind has been answered, the featured tribute falls back to any unanswered puzzle in that ritual, and replays are always available as practice. The bank is a fixed size (3,430 puzzles), not unlimited; `tests/supply.test.ts` audits how long each descent layer lasts.
