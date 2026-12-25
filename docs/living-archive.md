# The living archive

Everything the station "transmits" after launch arrives as an **update package**: one folder of data files under `src/content/archive/packages/`. Code never hard-codes story content. Drop in a folder, validate it, build, ship. Nothing else changes.

Packages are internal. Players are never told that packages exist, when the next one lands or how many there will be. New records surface quietly, as if the station is still transmitting.

- Types: `src/content/archive/schema.ts` (the source of truth for every field below)
- Loader: `src/content/archive/index.ts` (exports `RECORDS`, `MURMURED`, `CLIPS`, `ART`, `DIALECTS`)
- Archive categories: `src/content/archive/kinds.ts`
- Validator: `npm run archive` (`scripts/validate-archive.ts`, core in `scripts/archive-check.ts`, also run by `tests/archive.test.ts`)
- Canon: `docs/lore-bible.md`

## A package

```
src/content/archive/packages/
  000-founding/
    records.json     archive records
    murmured.json    daily overheard lines
    clips.json       static clips (hiss and taps)
    art.json         artwork tied to records
    dialect.json     weekly glyph variants
    CANON.md         canon check notes (internal)
    CHANGELOG.md     what was added (internal)
```

- **Folder name:** `NNN-name`, three digits then a short lowercase name: `001-hull-notes`, `002-the-census`. Packages load in folder-name order. Never rename or renumber a shipped folder.
- Every data file is optional. A package can be a single `murmured.json`.
- **Ids are permanent once shipped** and unique across every package and every file type (a murmured line cannot share an id with a record). Lowercase letters, digits and hyphens.
- Never edit a shipped item to change its meaning. Fixing a typo is fine. A record a player has read stays readable.

## records.json

```json
{ "records": [ { "id": "rm-014", "tier": "texture", "movement": 2, "seq": 140, "kind": "rambling", "title": "…", "from": "…", "chrono": 212, "unlock": { "type": "sequence" }, "body": ["…"] } ] }
```

| field | required | notes |
|---|---|---|
| `id` | yes | Permanent. |
| `tier` | yes | `texture` (plentiful: static logs, ramblings, corrupted fragments), `backbone` (key hand-written entries) or `chain` (a step or payoff of a Vault-style chain). |
| `movement` | yes | 1 The Room, 2 The Voices, 3 The Scale, 4 The Self. |
| `seq` | for `sequence` | Order inside the main queue. Lower first. Leave gaps (the founding records use n × 10) so later packages can slot records in between. |
| `kind` | yes | One of the keys in `kinds.ts`. Its chip appears in the Archive only once a record of that kind is recovered. |
| `title`, `from` | yes | `from` is the author or source. Present-day sources never name a person the player could meet. |
| `chrono` | yes | Whole days since the Severance; negative is before it. Sets the Archive order. |
| `unlock` | yes | See below. |
| `chain` | chain steps | `{ "id": "fifteen-ramblings", "step": 4, "of": 15 }`. |
| `asset` | no | A manifest image id (`src/assets/manifest.ts`). |
| `clip` | no | A clip id from any `clips.json`. Adds a play button and the transcript to the record. |
| `body` | yes | Lines. `{callsign}` / `{CALLSIGN}` are replaced; no other `{…}` placeholders. Use `▒▒▒` for unrecoverable text. |

**Kinds** (`kinds.ts`, chip order): transmission, announcement, note, crew, roster, rambling, static, fragment, intercept, medical, security, survey, radar, photograph, architecture, schematic, district, census, newsletter. Add a kind there (short label) before using it.

## Unlock rules

| `type` | fields | opens when |
|---|---|---|
| `sequence` | (needs `seq`) | Main story. The first tribute opens one, then every third tribute earns another, by total count. Records open in movement then `seq` order while the player keeps pace. When their tributes run ahead of the story, `texture` steps aside for `backbone` and `chain` records until it catches up, so tag tiers with care. The daily limit applies (one new entry a day across the whole archive and the terminal logs). See `docs/PACING.md`. |
| `tribute` | `n` | n tributes (eligible first solves). Use sparingly; `sequence` is the norm. |
| `ritual` | `ritual` (`tribute`, `order`, `conduit`), `n` | n tributes of one ritual. |
| `difficulty` | `difficulty` (`easy`, `medium`, `hard`), `n` | n tributes at that difficulty. |
| `condition` | `condition` (`unstable`, `recovered`, `lapsed`) | The covenant state is happening or has just happened. It takes that day's release; missed, it waits for the next time. |
| `behaviour` | `behaviour`, `n` | "Sealed by circumstance": `no-hints`, `late-hour`, `replay`, `streak-gap`, `same-ritual`. |
| `mastery` | `metric`, `n` | Optional elite layer, never gates the main story: `conduit-clean`, `order-steady`, `tribute-swift`, `hard-clean`. |
| `fluency` | `tier` (`dual`, `native`, `dialect`), `n` | n tributes solved entirely in that numeral mode (a higher tier counts for lower ones). |
| `reach` | `n` | Reach points: how far the Constant reaches into you. |
| `chain` | `chain` | Every step of that chain is recovered. Every chain needs exactly one payoff. |

Movement thresholds (tributes): 1 from 0, 2 from 10, 3 from 40, 4 from 120. A movement opens once its number is reached *and* the backbone and chain records of the one before are out. A `sequence` record never opens before its movement, and a side record waits for the movement it is tagged with, so a package can safely add Movement 4 records early: they wait.

## murmured.json

```json
{ "lines": [ { "id": "mu-061", "text": "Hook, Seal, Hollow. Hook, Seal, Hollow.", "at": "03:12", "taps": "640", "echoes": "rm-003" } ] }
```

`text` at most 120 characters, overheard, never addressed as a quote. `at` is the station time shown ("HH:MM"); omitted, it is derived from the date. `taps` (glyph numbers it carries) and `echoes` (a record id) are for the bible and never shown. One line is chosen per local date by hashing the date over the whole pool, so adding lines reshuffles future days, never past ones a player has seen (they are not stored).

## clips.json

```json
{ "clips": [ { "id": "cl-007", "taps": "640 640", "lead": 1.5, "transcript": ["…can you hear ▒▒▒ in the wall", "▒▒▒ answer it"] } ] }
```

Synthesised in the browser (`src/audio/static-clip.ts`): hiss with a slow crackle, then the taps, then a tail of hiss. No recordings, no voices.

- `taps`: digit groups separated by single spaces (`/^[0-9]+( [0-9]+)*$/`).
- Tapping language: a digit d (1–9) is d light taps; Hollow (0) is one heavy, lower knock. 0.16 s between taps inside a digit, 0.6 s between digits, 1.4 s between groups.
- `lead`: seconds of hiss before the first tap (default 1.5, max 6).
- Keep a clip under 20 s in total; the validator warns past that. Roughly: 25 taps across three groups is about 12 s.
- `transcript` is partly recovered: mark lost words with `▒▒▒`.

## art.json

```json
{ "art": [ { "id": "archive-ocean", "record": "di-003", "source": "photograph", "glyph": 5, "status": "placeholder", "note": "Eye in the reflection, lower left" } ] }
```

`id` is a manifest id. `status: wanted` may name an id not yet in the manifest (warning); `placeholder` and `final` must exist there. `source`: photograph, portrait, schematic, scan, still, painting. `glyph`: the glyph (0–9) hidden somewhere in the image. Follow the bible's visual rules.

## dialect.json

```json
{ "variants": [ { "id": "dl-2026-w49", "from": "2026-W49", "glyphs": [ { "value": 0, "d": "M…" } ] } ] }
```

Each variant carries all ten values, each once, with non-empty SVG path data (`d`, optional `dots` as `[x, y, r]`). `from` is an ISO week; the current variant is the latest whose `from` is this week or earlier. Every glyph keeps its number, so meanings and the tapping language never change.

## Adding a weekly package

1. **Make the folder.** Next free number: `003-name`. Copy only the files you need.
2. **Write the items** in the house voice (see the bible's style guide). Tag every record with its movement and tier. Give every item an unlock rule.
3. **Validate:** `npm run archive`. Fix every error. Read every warning: canon red flags (god, demon, deity, monster, tentacle, worship) and "you are" in present-day text are warnings because a human decides, not because they are fine.
4. **Canon check** every item against `docs/lore-bible.md`. Write one line per item that needed a decision in the package's `CANON.md`. Never confirm what the bible says is never confirmed.
5. **New canon:** anything the package adds to canon (a name, a date, a place, a rule) is appended to the bible's **New canon log**, with the package name.
6. **Changelog:** a short internal note in the package's `CHANGELOG.md` of what was added. It is never shown to players and never quoted in release notes.
7. `npm test` and `npm run build`, then ship as an ordinary update.

**Never announce a schedule.** No "new records every week", no dates, no countdowns, no "more coming soon". The station does not promise anything.

## How records surface

- On load the app recomputes progress and opens every record now due. Already-opened records always stay open, whatever packages arrive later.
- When the sequence queue has run dry, the earned openings are not lost: the next package's sequence records fill them at the player's next visit, up to the movement reached. A package that adds many records to a movement players are already deep in will open several at once for them; that is acceptable, but prefer slotting most new records into later movements. To the player it looks like the station is still transmitting.
- The Archive lede counts only what is recovered ("41 records recovered."), never "of N". The necropolis has no knowable size.
- Sealed rows show under All only, never under a kind chip, with a fixed-width bar for the title, so a sealed record reveals neither its kind nor its length: at most the next three main-story records; the nearest record for each rule the player can see coming (a ritual, a difficulty, Dual or Native numerals, reach); a chain's payoff once one of its steps is recovered ("4 of 15 recovered"). Condition, behaviour and mastery records are not listed: one quiet line, "Some records are sealed by circumstance.", stands for all of them.
- Recovered chain steps show "n of m".

## Notices and terminal logs (added Nov 28)

Two more optional package files:

- `notices.json` — `{ "notices": [{ "id", "text" }] }`. The home screen's notice board: absurd, cryptic station notices (max 160 characters), one at a time, changing every ten minutes (`src/content/notices.ts`). Same notice for everyone in the same ten minutes. Goofy is welcome; explaining is not. Notices must still pass the canon check (nobody aboard knows the player exists: never mention C-7 as occupied).
- `logs.json` — `{ "logs": [{ "id", "title", "unlock", "body": [] }] }`. The terminal's own dry log of the one using it, shown in the Log ("The Measure of You"). Any unlock rule except `sequence` and `chain`. Condition, behaviour and mastery logs are never listed while sealed.
