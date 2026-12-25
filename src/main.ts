import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
// Free stand-ins for the looks' Apple faces (Helvetica Neue, Didot, Baskerville, Gill Sans, Avenir Next).
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-700.css';
import '@fontsource/bodoni-moda/latin-400.css';
import '@fontsource/libre-baskerville/latin-400.css';
import '@fontsource/libre-baskerville/latin-400-italic.css';
import '@fontsource/lato/latin-400.css';
import '@fontsource/lato/latin-700.css';
import '@fontsource/nunito-sans/latin-300.css';
import '@fontsource/nunito-sans/latin-400.css';
import '@fontsource/nunito-sans/latin-600.css';
import './styles/tokens.css';
import './styles/app.css';
import './styles/boards.css';
import './styles/acceptance.css';
import './styles/reel.css';
import './styles/archive.css';
import './styles/themes.css';
import './return/themes.css';
import './return/ambient.css';
import './return/return.css';
import './edition/common.css';
import './edition/title.css';
import './edition/library.css';
import './edition/levels.css';
import './edition/records.css';
import './edition/board.css';
import './edition/results.css';
import './scares/scares.css';
import { App } from './app.ts';
import { setEphemeral } from './core/storage.ts';
import { installGlyphs } from './glyphs/numerals.ts';
import { loadBanks, loadSolutions } from './puzzles/banks.ts';

// Start fetching the puzzle banks at once; the app waits for them before it starts.
const banks = loadBanks();

// ?fresh plays without reading or writing saved progress (previews, demos).
const params = new URLSearchParams(location.search);
if (params.has('fresh') || params.has('scares')) setEphemeral(true);

installGlyphs();

// Inside the iOS / Android app, Capacitor injects its bridge before any script runs.
// The native module is a separate chunk, so the website never loads it.
const native = !!(window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.();
const root = document.getElementById('app');
if (root) {
  if (native) {
    void (async () => {
      const n = await import('./native/index.ts').catch(() => null);
      await n?.beforeBoot().catch(() => {});
      if (!(await banksOrNotice(root))) return;
      const app = new App(root);
      app.start();
      afterFirstScreen();
      try {
        n?.afterBoot(app);
      } catch {
        /* the game runs without the native extras */
      }
    })();
  } else {
    void banksOrNotice(root).then((ok) => {
      if (!ok) return;
      if (params.has('scares')) return startPreview(root);
      new App(root).start();
      afterFirstScreen();
    });
  }
}

/** Will's preview of the rare events, on a throwaway save (docs/SCARES.md). */
function startPreview(el: HTMLElement) {
  const app = new App(el);
  app.start();
  afterFirstScreen();
  void import('./scares/preview.ts').then((m) => m.preview(app));
}

/** The puzzles' solutions are only needed once a board opens: fetch them once the first screen is up. */
function afterFirstScreen() {
  // After the page's own images (the window plates), so they keep the bandwidth on a slow connection.
  const go = () => void loadSolutions().catch(() => {});
  const idle = () => ('requestIdleCallback' in window ? requestIdleCallback(go, { timeout: 3000 }) : setTimeout(go, 300));
  if (document.readyState === 'complete') idle();
  else window.addEventListener('load', idle, { once: true });
}

/** Waits for the banks. If they cannot be fetched (offline before the first install), says so plainly. */
async function banksOrNotice(el: HTMLElement): Promise<boolean> {
  try {
    await banks;
    return true;
  } catch {
    const message = document.createElement('p');
    message.className = 'ed-offline';
    message.textContent = 'Check your connection and open Nhuum again.';
    el.replaceChildren(message);
    return false;
  }
}

// Offline play once installed. Only on https, so local dev never caches stale builds.
// Not inside a native wrapper (Capacitor ships the files with the app, so there is nothing to cache).
if ('serviceWorker' in navigator && import.meta.env.PROD && location.protocol === 'https:' && !params.has('fresh') && !native) {
  window.addEventListener('load', () => keepCurrent(navigator.serviceWorker));
}

/**
 * Registers the worker and keeps an open app on the newest build. Phones leave
 * the app open for days, so it looks for a new build whenever it comes back to
 * the front (at most every 20 minutes). When a new build takes over and this
 * page is older, it reloads the next time the app goes to the background,
 * after the save is written, so nobody sees it happen.
 */
function keepCurrent(sw: ServiceWorkerContainer) {
  const me = new URL(import.meta.url).pathname.split('/').pop() ?? '';
  let stale = false;
  sw.register('./sw.js', { updateViaCache: 'none' })
    .then((reg) => {
      let checked = Date.now();
      document.addEventListener('visibilitychange', () => {
        if (document.hidden || Date.now() - checked < 20 * 60_000) return;
        checked = Date.now();
        reg.update().catch(() => {});
      });
    })
    .catch(() => {
      /* offline play is a bonus */
    });
  sw.addEventListener('message', (e: MessageEvent) => {
    const d = e.data as { type?: string; shell?: string[] } | null;
    if (d?.type !== 'nhuum:build' || !me) return;
    stale = !(d.shell ?? []).some((f) => f.endsWith(`/${me}`));
  });
  sw.addEventListener('controllerchange', () => sw.controller?.postMessage('nhuum:build?'));
  document.addEventListener('visibilitychange', () => {
    // Every other hidden handler (the save, the puzzle) runs first.
    if (document.hidden && stale) setTimeout(() => document.hidden && location.reload(), 300);
  });
}
