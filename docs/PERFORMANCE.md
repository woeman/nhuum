# Phone performance

Nov 29 polish pass: offline caching, first-load speed and battery use, with
no change to what the game looks like. `npm run perf` measures it (build
first, then `npx vite preview --port 4173`).

## How it is measured

- **Phone:** 390×844 viewport at 3× density (an iPhone 13–15).
- **First load:** a cold visit over throttled "slow 4G" (Lighthouse's mobile
  profile: 150 ms round trip, 1.6 Mb/s down). Bytes are what crossed the
  wire; the first screen is the Terminal's Today's puzzle panel; the window is
  the live WebGL scene fading in.
- **Install:** what the service worker downloads after the first visit.
- **Idle work:** 10 seconds on each screen without touching anything. The
  container draws WebGL in software, far slower than any phone GPU, so the
  script skips the draw call itself and reports what the app asks a phone's
  GPU to do: frames a second and megapixels shaded a second. (`PERF_DRAW=1`
  draws for real.)

## Results

Before is main at a60965e; after is this pass. Same machine, same run.

| | Before | After |
|---|---|---|
| First visit, bytes for the first screen (slow 4G) | 769 KB | 620 KB |
| Today's puzzle panel on screen (largest paint) | 3.2 s | 3.2 s |
| Live window on screen | 6.1 s | 4.8 s |
| Service worker install, downloaded after the first visit | 9.2 MB (141 files) | 2.2 MB (42 files) |
| A later deploy that changes only code | everything again (9.2 MB) | the changed files (about 170 KB) |
| Window frames a second, Terminal | 20 | 20 (unchanged) |
| Window frames a second, Rituals and Archive | 20 | 12 |
| Shader work, Rituals and Archive (megapixels a second) | 12.3 | 7.4 (−40%) |
| During a puzzle, with reduced motion, in the background | 0 | 0 |

The Terminal's window is deliberately left at full speed. (It runs at 20 on
a 60 Hz screen and 24 on a 120 Hz one, as before.)

## What changed

**Service worker (src/sw/plan.ts, src/sw/worker.js).**
- One cache that survives deploys. Hashed code is stored under its own name
  and every public file under its content hash, so a new build downloads only
  what changed (a code-only change is about 170 KB, not the whole 9 MB again) and
  deletes what the build no longer lists.
- The install is the shell only: the page, code, fonts, window plates and the
  smallest size of each piece of art. The evidence (9 MB), larger sizes,
  landscape backdrops and the home-screen icons are cached when first shown.
  Offline, a size that was never fetched is answered with another cached size
  of the same image, so nothing shows broken.
- The page is fetched past the HTTP cache (GitHub Pages caches it for ten
  minutes), so a deploy shows on the next open.
- An open app checks for a new build when it comes back to the front (at most
  every 20 minutes). If a new build takes over while an older page is open,
  the page reloads the next time the app goes to the background, after the
  save and any puzzle in progress are written, so nobody sees it happen.
  No more hard refreshes.
- Tests: tests/sw.test.ts runs the worker against a fake browser (install,
  a second deploy, pruning, offline answers).

**First load.**
- The still shown while the window's plates load is the 960 px master
  (24 KB) instead of the 2048 px one (96 KB); the sharp one is fetched only if
  WebGL is missing. The plates load at low priority, behind the art on screen.
- Card art is chosen for the size it is shown at and the screen's density
  (the home picker's 112 px cards no longer fetch the 640 px cut), and cards
  below the fold fetch their art as they come near the screen. Today's
  puzzle panel still fetches at once.

**Battery (src/fx/window.ts, src/fx/glyph-rain.ts).**
- The window's shader is about 85% of the app's idle work. It keeps film speed
  (24 frames a second) on the Terminal, and drops to 12 once it has stepped
  back behind the Rituals, Archive, Log and Settings screens, after three
  minutes without a touch, and when the battery is low and not charging
  (Chrome and Android only; Safari does not say). Everything in it moves
  slowly enough that 12 frames carry it.
- Between frames the window and the falling glyphs sleep on a timer instead
  of waking on every display refresh (60 or 120 times a second).
- Unchanged: the window holds a still frame during puzzles, with reduced
  motion and on Minimal; everything stops while the app is in the
  background, and the sound suspends.

## Left for later

- The code is one 553 KB file (158 KB compressed), much of it the puzzle
  banks. Loading each ritual's bank when it is first needed would shrink the
  first download, but it touches the daily pick and most
  screens.
- The two large home-screen icons are 433 KB and 298 KB PNGs; they are no
  longer precached, and could be recompressed.
