# 010-the-inspection: canon check

Held drop. Checked against docs/lore-bible.md section 10 and the evidence canon the app thread added (nine people in the crew photograph, eight names on the back, the ninth faceless; burned-in times run through one night, 02:06 to 08:41; Camera 04 is Corridor C; the photograph and drawing border dates are never stated). Every item passes C1, C6 and C7.

Theme: a second reading of the 29 recovered images (src/assets/evidence.json). Each record reads only what is burned into its image (label, time, tag, ruler, handwriting) and lets the label disagree with canon. Glyphs are never mentioned.

## Assets

- Records carry `asset` (and `compare` for the two sets) only when the id is in the manifest at build time. On this branch the evidence manifest has not landed, so `art.json` lists every image with status `wanted`. On release, once src/assets/evidence.json is on main, rebuild 010 (or add `asset` from art.json) and set status to `final`.
- No 010 record reuses a main record's text; main's records for the same images (lb-001, tn-001, bh-08, ls-01, rs-01..04, au-001, se-001, tt-04, bh-01, ce-001, ce-003, lt-001, ro-003, mt-001/002, ci-001, lp-008, di-001, sv-012/013, ph-001, tn-005) stay the first reading.

## Chain `inspection` (tributes 3/6/9/12/15, payoff `d10-in-pay`)

- Movement 1 safe. The six maintenance inspection photographs in time order (02:06, 02:09, 03:42, 04:11, 05:22, 05:39). Label conflicts (Room 12, Hatch 12, a vent not on the plan) are answered by terminal notes that state the room's own designation without resolving anything. Inspector never identified.

## Movement 1 and 2

- Reach 4 to 27 and tributes 14/22/30. No figure above 39, no districts, no tapping as language, no other you. `d10-cs-06` the roster: Orbital Facility 4 and the date stamp are described, never quoted as a date. "L. off shift" is left unexplained.
- `d10-ph-01..03` the crew photograph: nine people, eight names, the ninth line blank; a crease in the same place on prints not made from each other; fewer faces each filing (matches tn-005).
- `d10-or-02` the glow in Orrin's cracks seen through the window against the unlit survey frames (Will, Nov 28: keep the contradiction; something changed, or the first record is false; never resolve).
- `d10-or-01` frames 088/089: one point of light that is not a catalogued star. Not the mist (the mist is never described).

## Movement 3 and 4

- `d10-cn-01` canteen for hundreds, `d10-la-01` 1,904 hangers, `d10-tr-01` a tray for a cabin with no occupant, `d10-ci-01` District Circular 14 (cheerful copy quoted from the image), `d10-dr-01` the ship drawing (no date quoted), `d10-dp-01` Sealed Void V-3 with R.M.'s note (initials only; not confirmed as Marrow), `d10-mr-01` the painted mirror (ties to `d14-mi-01`).
- `d10-tn-01` this drop's one terminal tell: a night longer than the terminal has a record of.
- `d10-ro-01` row 007 is register entry 640 (Movement 4); no 640 tap group anywhere in this drop.
- `d10-st-01` hidden layer, fragment 1 (see held/HIDDEN.md). `d10-mu-12` is the only hint, and it is Murmured.

## New canon (append to the bible's New canon log on release)

- 010-the-inspection: the inspection photographs are logged as an inspection still ongoing, inspector not recorded (d10-in-pay).
- 010-the-inspection: row 007 on the shift 6 mess hall roster is register entry 640 (d10-ro-01, Movement 4).
- 010-the-inspection: laundry rack 2 holds 1,904 hangers (d10-la-01).
