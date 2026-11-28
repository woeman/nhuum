# Artwork and music handoff

Every external asset has a stable id in `src/assets/manifest.ts`. The game never hard-codes an asset path. An entry marked `placeholder` is never fetched, so the build has no broken references, and the game draws its own stand-in: the canvas atmosphere, inline SVG marks, procedural archive plates, or Web Audio synthesis. Delivering an asset therefore needs no code changes.

## Installing a delivered file

1. Convert and optimise it (see the formats below), then save it under `public/` at the entry's `path`. For example, `terminal-bg` goes to `public/art/terminal-bg.webp`.
2. In `src/assets/manifest.ts`, change that entry's `status` from `'placeholder'` to `'final'` and fill in `provenance` (tool, prompt, date, licence notes).
3. Run `npm run build` (or open a PR). The service worker picks up everything in `public/`, so the file also works offline.

## Artwork (ChatGPT or an artist)

The art prompt pack is in the project files (`art/nhuum-chatgpt-prompt-pack.md`), and the slot list is in `nhuum/art-slots.md`. Incoming PNGs are named `<slot-id>.png`.

| id | Format | Where it appears |
|---|---|---|
| terminal-bg | WebP 1080×1920 | Behind the Terminal at about 55% opacity, under the canvas static. Keep the lower half dark. |
| terminal-bg-alt | WebP 1080×1920 | The same room while containment is unstable (optional) |
| exterior-bg, corridor-bg, corridor-bg-figure | WebP 1080×1920 | Atmosphere and archive headers |
| constant-sigil | SVG or transparent PNG | Emblem, Lexicon record |
| glyph-0 … glyph-9 | SVG, viewBox 24×24, stroke 2.4 | Optional redraw of the Lexicon. It must stay legible at 14 px. |
| captain-portrait, captain-portrait-late, crew-portrait-{varga,tolliver,kessler,lind,hart,oyelaran} | WebP 800×1000 | Record headers for that character |
| ritual-order, ritual-tribute, ritual-conduit | SVG, single colour | Ritual cards and the featured tribute |
| archive-* (9 images) | WebP, about 1200 px on the long side | Archive record headers |
| app-icon | SVG plus 1024 PNG | Home-screen icon. Run `npm run icons` after replacing `public/icons/app-icon.svg`. |

Puzzle boards are opaque panels, so no artwork ever sits behind a board.

To convert a PNG with `cwebp`: `cwebp -q 78 -resize 1080 0 in.png -o public/art/terminal-bg.webp`. Aim for under 300 KB per background.

## Music and sound (Suno)

| id | Kind | Spec |
|---|---|---|
| terminal-ambient | ambience, loop | 2 to 4 minutes, seamless loop, about -20 LUFS, no percussion, no vocals |
| ritual-ambient | music, loop | Seamless, about -22 LUFS, no stingers or dominant melody (it plays under Sudoku) |
| containment-ambient | ambience, loop | Plays while containment is unstable; its volume rises with severity |
| archive-ambient | music, loop | Seamless, about -20 LUFS |
| tribute-complete | sfx | 3 to 6 seconds, dry ending |
| ui-soft-click | sfx | Under 150 ms, quiet |

Files go in `public/audio/<id>.mp3`, with provenance (Suno clip id, prompt, date, terms) in `docs/audio/PROVENANCE.md`. Sound is off until the player turns it on. Each slot's `gain` in the manifest can match loudness without re-exporting. Check Suno's usage and licensing terms for your plan before release.

## Status

All slots are placeholders except `app-icon`, which is drawn in code. Placeholders are deliberate: the game is complete without them.
