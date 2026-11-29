# Audio provenance

Five slots use Suno tracks. All other slots still use the synthesised placeholders in `src/audio/engine.ts` and `src/audio/kit.ts`.

All five were generated on 2026-11-28 on Will's Suno Pro subscription (instrumental, model v6), approved by Will on 2026-11-28 and downloaded as WAV on 2026-11-29. They are also in the private Suno playlist "Nhuum soundtrack drafts". **Licence:** they were made while on a paid plan, which Suno's terms generally tie to commercial use. Confirm the current terms before release.

## Processing (all four ambients)

1. Trimmed the fade-in and the fade-out (start S and end E below).
2. Made the loop seamless by fading the last 8 s into the first 8 s with an equal-power crossfade. The file then ends exactly where it begins, so `loop = true` wraps cleanly. Processing script: an inline numpy routine (`out = a[S+8 : E-8] + xfade(a[E-8 : E], a[S : S+8])`).
3. Applied a linear gain to the manifest's loudness target, with a peak limiter at -1 dBFS.
4. Encoded as MP3, 96 kbps stereo at 48 kHz, to keep each file under about 2.7 MB for mobile.

Browsers may leave a few milliseconds of MP3 encoder padding at the loop point. On these drones the gap is inaudible. If it ever matters, play the files through Web Audio (`AudioBufferSourceNode.loop`, with `loopStart`/`loopEnd`) instead.

## How they play (Nov 29 playtest fixes)

- Each file plays through a media element routed into the Web Audio graph (`createMediaElementSource` → its own gain → the ambience, music or sfx bus). The volume sliders, the acceptance's duck and the 0.6 to 1.5 s crossfades between screens therefore apply to the Suno files, and iOS (which ignores a media element's `volume`) mixes them at the right level.
- The synthesised interim score is silent on any screen whose Suno loop plays (Will, Nov 29). It returns only where a loop is synthesised or failed to load.
- `tribute-complete` plays as the results panel rises after the acceptance. Before this fix it only played with the acceptance set to Off.
- The service worker stores each ambient loop whole the first time it plays (the long loops are not precached), then answers later range requests from the cache, so music works offline after one play. A loop that cannot load (offline, never played) falls back to its synthesised stand-in.

| id | file | Suno title | clip id | trim (S → E) | length | loudness | size |
|---|---|---|---|---|---|---|---|
| terminal-ambient | public/audio/terminal-ambient.mp3 | The Severance | 0959a07b-34a3-4ef2-b896-1eac301c4d9d | 0 → 236 s | 3:48 | -20.5 LUFS | 2.6 MB |
| ritual-ambient | public/audio/ritual-ambient.mp3 | The Constant (Deeper) | 489de153-4b10-4583-9879-ec9bae8f2985 | 0 → 233 s | 3:45 | -22.4 LUFS | 2.6 MB |
| containment-ambient | public/audio/containment-ambient.mp3 | Containment Failure | 72a9d79d-6830-4075-93ec-41df35f9eead | 3 → 175 s | 2:44 | -22.4 LUFS | 1.9 MB |
| archive-ambient | public/audio/archive-ambient.mp3 | The Unmeasured | 99afa566-7941-4f52-bbae-5f4331a76d6d | 4 → 200 s | 3:08 | -20.5 LUFS | 2.2 MB |
| tribute-complete | public/audio/tribute-complete.mp3 | Tribute Accepted (Suno Sounds) | a5d733e1-336e-4741-a74b-05aba727705a | trailing silence removed, 80 ms end fade | 6.0 s | -19.1 LUFS | 96 KB |

## Prompts (style tags / negative tags)

- **The Severance** (weirdness 0.7, style influence 0.85): dark ambient, cosmic horror soundscape, sub-bass drone, distant industrial ventilation hum, cold metallic resonance, bowed metal, sparse dissonant sustained strings, cluster chords, deep space isolation, dread, slow, no drums, seamless loopable. *Avoid:* drums, percussion, beat, vocals, lyrics, melody, epic, cinematic climax, synthwave, uplifting.
- **The Constant (Deeper)** (weirdness 0.75, style influence 0.9): quiet horror dark ambient, deep sub-bass dread drone, slow dissonant tritone harmonics, faint clock-like counting pulse, distant breathing textures, whispered wordless choir far away, something watching, claustrophobic, steady low dynamics, background for concentration, no melody. *Avoid:* drums, beat, loud, stingers, jump scare, lead melody, lyrics, sung words, epic, bright, major key.
- **Containment Failure** (weirdness 0.8, style influence 0.85): horror ambient, sparse distorted wordless choir, detuned, distant mechanical pulse, failing machinery, unstable wavering harmonics, low-frequency tension, creeping dread, restrained dynamics, warning, something is wrong, no drums. *Avoid:* drums, beat, lyrics, sudden loud hits, jump scare, epic, melody, rock.
- **The Unmeasured** (weirdness 0.6, style influence 0.85): vast melancholic cosmic ambient, low cello and contrabass strings, distant reverberant metallic tones, slowly unfolding minor scale, enormous space, awe and unease, ancient, abyssal, no drums. *Avoid:* drums, beat, lyrics, uplifting, major key, pop, epic trailer.
- **Tribute Accepted** (Suno Sounds): short dark ritual completion sting, deep resonant gong swell with a low inhuman wordless choir chord resolving, eerie and satisfying, cosmic horror, 4 seconds.

## Not downloaded

To save download credits, these approved takes were left in Suno and not downloaded. The synthesised interface kit covers both slots. **Soft Click** (e40dc10d-89b2-41d2-a793-f8a43dbc3716, 2.6 s, too long for the 60 ms `ui-soft-click` spec as it stands) and **Grace Warning** (b2b2b36e-83d9-498e-a294-5c27cb159ec7, 4.8 s, no slot yet).
