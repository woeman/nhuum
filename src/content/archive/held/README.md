# Held archive drops

Unreleased living-archive packages. Same format as `../packages/` (see `docs/living-archive.md`), but **nothing here ships**: `src/content/archive/index.ts` only globs `./packages/*/`, so held drops are never loaded, never unlock and never reach players.

| Drop | Theme | Chain (unlock) |
|---|---|---|
| `002-the-grille` | the C-7 ventilation grille, air | `grille-orders` (late-hour tributes) |
| `003-channel-nine` | Hart's radio desk, channel nine | `radio-desk` (Kakuro tributes) |
| `004-the-doors` | the shared dream of numbered doors | `varga-doors` (Order tributes) |
| `005-the-tithe` | the Tithe Office ledger | `tithe-ledger` (reach) |
| `006-the-accessions` | the archive and the FO stamp | `fo-stamps` (Native tributes) |
| `007-unclaimed` | lost property that matches C-7 | `unclaimed` (Conduit tributes) |
| `008-the-watch` | the scope watch, contact 041, the port | `scope-rota` (no-hint tributes) |
| `009-the-concourse` | the Long Concourse signposts | `concourse-signs` (tribute counts) |
| `010-the-inspection` | second readings of the 29 evidence images (`asset`/`compare`) | `inspection` (tributes, Movement 1) |
| `011-the-recount` | the census recount | `recount` |
| `012-the-hymn-board` | the Cathedral of Sums | `hymn-board` |
| `013-the-tide-tables` | the Inner Ocean | `tide-tables` (medium tributes) |
| `014-the-second-session` | the second session, the other you through paperwork | `second-session` (tribute counts) |
| `015-the-unplanned` | Lind's numbered corridors | `unplanned` (hard tributes) |
| `016-the-briefing-room` | the nine upper ranks | `briefing-room` (order-steady) |
| `017-the-count-continues` | open-ended Movement 4: lost things return to C-7 | `count-continues` (tribute counts) |
| `022-the-second-copy` | the paperwork: 27 records edited from the co-writer's forty logs (Nov 29) | none (all sequence, slotted into free gaps) |

Drop 022 is smaller and differently shaped: no chain, Murmured, notices or logs, its seqs chosen by hand beside the records they answer (see its CHANGELOG.md), and its canon already appended to the bible. Its comparison rewards are in `HIDDEN.md` too.

Drops 010 to 017 carry a hidden layer across all eight: see `HIDDEN.md` (writers only, never explain it in game).

Each drop: about 27 records (16 in the sequence queue, a 5-step chain and its payoff, 5 sealed by other rules), 12 Murmured lines, 6 static clips, 8 notices, 4 terminal logs, `CANON.md` (canon check plus the lines to append to the bible's New canon log) and `CHANGELOG.md`. Ids carry the drop prefix (`d2-`, `d3-`, ...), so they never collide with shipped ids.

## Sequence slots

New sequence records never tie with the shipped queue (whose seqs are multiples of 10). Drop *k* uses Movement 2 seqs `100+k` and `160+k`, Movement 3 `400+k`, `470+k`, `560+k`, Movement 4 gap slots `760+k` and `1000+k`, and nine Movement 4 records after the shipped queue at `1300 + 100(k−2) + 10..90`. Release them in number order so the tail of the queue stays in order. Drops 010 and later (k ≥ 10) use extra gap slots: Movement 2 `120+j` and `180+j`, Movement 3 `440+j`, `510+j`, `600+j`, `620+j`, Movement 4 `850+j`, `930+j`, `1150+j`, `1250+j` with j = k − 9.

## Validate

```
node --experimental-strip-types scripts/validate-held.ts        # shipped + every held drop
node --experimental-strip-types scripts/validate-held.ts 004    # shipped + held drops up to 004
```

## Audio

Every clip still plays through the in-browser synthesis from its `taps` (`src/audio/static-clip.ts`). Each drop also carries rendered files in `audio/` (`<clip-id>.ogg`, `<clip-id>.mp3`, mono, 22.05 kHz, about 30 to 60 KB each): pure synthesised noise and taps, no recordings, no voices. `audio/recipes.json` says what each clip's bed is made of (hiss, vent, hum, carrier, water, pages, creak, thuds, steps, rattle, tone, wind, drone), the tapping surface, distance and number of hands. Nothing in the app references these files yet; they are ready if the clips ever play from files, or for trailers and socials.

```
python3 scripts/render-clips.py [drop-dir ...]   # needs numpy and ffmpeg; deterministic
python3 scripts/decode-clips.py [drop-dir ...]   # listens to the .ogg and .mp3 and checks the taps decode back
```

The tap timing is identical to `tapSchedule()`: a digit d is d light taps 0.16 s apart, Hollow (0) is one heavy low knock, 0.6 s between digits, 1.4 s between groups.

## Releasing a drop

1. `git mv src/content/archive/held/NNN-name src/content/archive/packages/NNN-name`
2. The loader and validator ignore subfolders, so `audio/` can travel with it. Copy the files to `public/` only if the app starts playing clips from files.
3. Append the drop's "New canon" lines from its `CANON.md` to the New canon log in `docs/lore-bible.md`.
4. `npm run archive`, `npm test`, `npm run build`, ship as an ordinary update. Never announce it.
