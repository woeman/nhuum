# Interface sounds

Small mechanical sounds from a 1980s console that has sat in a dusty room for a long time. They live in `src/audio/kit.ts` and play through `Sound.ui()` in `src/audio/engine.ts`.

Hear them all: open `docs/audio/sound-kit.html` (one self-contained file, works on a phone), or render a recording with `npm run sound-demo -- --render kit.wav`, which also prints each sound's peak level.

| Sound | When | Voice | Override slot |
|---|---|---|---|
| tick | Tabs, selecting a cell | A tape counter clicking over | `ui-soft-click` |
| place | Placing a number | A small relay closing, with a contact bounce | `ui-relay-place` |
| note | Pencil marks, hints | A lighter relay, no armature | `ui-relay-note` |
| erase | Erasing | Tape scrubbed backwards, then the relay letting go | `ui-tape-erase` |
| step | Each Conduit step | A relay, with a faint resonance climbing a dark scale | `ui-relay-step` |
| refused | A move the board refuses | A dull felt thunk, never a buzzer | `ui-refused-thunk` |
| seal | A daily seal pressed (results panel) | A stamp landing in wax, the wax giving, a sticky lift | `ui-wax-seal` |
| teleprinter | An archive record recovered | A teleprinter through the wall types a line, then a line feed | `ui-teleprinter` |
| hum | Opening a different screen | A CRT warming: soft thump, mains hum, static | `ui-crt-hum` |

The acceptance groan, the tribute-complete swell and the layer descent are unchanged.

## Rules

- **Quiet.** At default settings the repeated sounds peak around -37 dBFS (tick) to -28 dBFS (place); events like the seal and the thunk reach about -23 dBFS. The score and ambience sit above all of them.
- **Dusty.** Every voice ends in a low-pass between 900 Hz and 4.8 kHz. No bright transients, no high whine on the CRT.
- **Never identical.** Pitch, bounce timing and level drift a few percent per call. Delivered files get a ±2.5% playback-rate drift.
- **Never a machine gun.** Each sound has a minimum gap (`MIN_GAP`); a closer repeat is dropped. Past four interface sounds in two seconds, each further one is turned down 5%, to a floor of 60%.
- **Mute wins.** Nothing plays while Sound is off, or with the Interface slider at 0.

## Settings

Settings > Sound has an **Interface** slider (default 60%), separate from Effects (which keeps the groan, the swell and the descent). Moving it plays a relay at the new level. Older saves pick up the default.

## Haptics

`UI_HAPTICS` in the kit: place and step 6 ms, refused 30 ms, seal a light-then-medium press, teleprinter three light taps and a line-feed tap. They follow the Vibration setting. On the native apps the patterns go through the Taptic Engine / Android haptics (`src/native/index.ts`); on the web, Android browsers vibrate and iOS Safari has none.

## Replacing a sound with a file

1. Put the file at `public/audio/<slot>.mp3` (dry, no leading silence, specs in `src/assets/manifest.ts`).
2. Set that entry's `status` to `'final'`, fill in `provenance`, and use `gain` to match the level of the synthesised set.
3. Record it in `docs/audio/PROVENANCE.md`.

The file is fetched and decoded the first time it is needed; until it is ready the synthesis plays, so there is never a gap. A file for `ui-relay-step` loses the climbing scale, so keep it tonally neutral.
