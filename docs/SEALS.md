# The three seals

The Terminal shows three seals a day, one per ritual slot (src/core/seals.ts).

- An **open** seal is lit and breathes slowly. A **paid** seal is pressed dark: the card art drained, a wax disc stamped with the slot's glyph (1, 2, 3 in the script), the word "Appeased".
- A seal is paid by a **tribute** (a first answer) offered that local day. Practice does not count. Midnight in the player's zone opens them again.
- One tribute still counts fully toward clearance, reach and the covenant. The seals only add a pull toward three; missing them never costs anything.
- **All three paid:** the screen is appeased for the rest of the day. The eyebrow reads "Appeased", the window calms (the tentacle mostly keeps away and the cracks glow lower, `calm` in src/fx/window.ts), and Murmured carries a rarer line (`APPEASED_LINES`). The Log counts "Days appeased". The completion sheet says "Seal N of 3" or "Three of three".

## Slots are data

`SEAL_POOL` in src/puzzles/registry.ts lists the rituals the seals ask for.

- With three in the pool, the lineup is the pool. With more, it rotates three a day (deterministic by date), featured ritual first.
- Since Nov 29 2026 the pool holds four (Tribute, Order, Conduit, Precedence). The lineup is the day's featured ritual plus the next two in pool order, so the featured daily is always the first seal and each ritual rests one day in four. Someone who only ever presses the first seal still gets all four rituals. `sealLineup(pool, key, anchor)` takes the featured ritual as the anchor, because a brand-new player is always featured the Tribute.
- Each lineup ritual takes its own seal first and stand-ins fill what is left, whatever order they were paid in. So playing the resting ritual first never blocks a slot's own ritual later.
- A ritual on today's lineup seals only its own slot, so three Kakuros fill one seal.
- A ritual **not** on the lineup (the one resting today, or a lab ritual) stands in for the first open seal. So any puzzle type can count as one of the three.

Tests: tests/seals.test.ts. The e2e run checks one seal pressed after the first Kakuro and all three after Kakuro, Conduit and the 6×6 Order.
