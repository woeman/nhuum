# 000-founding

Internal note. Never shown to players, never quoted in release notes.

## 2026-11-28: migration

- Moved the 46 records from the retired `src/content/lore.json` into `records.json`, in the living-archive schema. Ids, titles, bodies, `chrono` and `asset` unchanged.
- `clearance n` became `{ type: 'sequence' }` with `movement` from n (1: 0–9, 2: 10–39, 3: 40–119, 4: 120+) and `seq = n × 10` (ties broken by the old file order, gaps left for new records to slot in).
- `native n` became `{ type: 'fluency', tier: 'native', n }`; `assimilation n` became `{ type: 'reach', n }`. `ritual`, `difficulty` and `condition` rules kept as they were.
- Tiers assigned roughly: transmissions, announcements, census and the crew photograph are `backbone`; everything else is `texture`. To be revised in the first big batch.
- Non-sequence records were given the movement their rule usually lands in (ritual and condition: 1; hard and Native 1: 2; Native 10 and reach: 3).

## 2026-11-28: writer pass

- Bible reframes applied to `ar-001`, `tr-003`, `ph-001`, `me-003`, `cr-003`, `di-006`, `tr-004`, `cf-recovered`, `cf-lapsed`, `cf-unstable`, `as-030`, `nt-010`, `ov-hard`, `ca-001`. Ids unchanged.
- Movements, seq and tiers reset for the four movements. Seven survey records moved to reach unlocks and `me-001` to behaviour late-hour 3, so each movement's window holds the right number of sequence records. Details in CANON.md.
