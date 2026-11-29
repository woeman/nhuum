import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
import './styles/fonts.css';
import '@fontsource/vt323/latin-400.css';
import './styles/tokens.css';
import './styles/app.css';
import './styles/boards.css';
import './styles/home.css';
import './styles/acceptance.css';
import './styles/archive.css';
import './styles/surfaces.css';
import { App } from './app.ts';
import { setEphemeral } from './core/storage.ts';
import { installGlyphs } from './glyphs/numerals.ts';
import { installInk } from './fx/ink.ts';

// ?fresh plays without reading or writing saved progress (previews, demos).
const params = new URLSearchParams(location.search);
if (params.has('fresh')) setEphemeral(true);

installGlyphs();
installInk(matchMedia('(prefers-reduced-motion: reduce)').matches);

// Inside the iOS / Android app, Capacitor injects its bridge before any script runs.
// The native module is a separate chunk, so the website never loads it.
const native = !!(window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.();
const root = document.getElementById('app');
if (root) {
  if (native) {
    void (async () => {
      const n = await import('./native/index.ts').catch(() => null);
      await n?.beforeBoot().catch(() => {});
      const app = new App(root);
      app.start();
      try {
        n?.afterBoot(app);
      } catch {
        /* the game runs without the native extras */
      }
    })();
  } else {
    new App(root).start();
  }
}

// Offline play once installed. Only on https, so local dev never caches stale builds.
// Not inside a native wrapper (Capacitor ships the files with the app, so there is nothing to cache).
if ('serviceWorker' in navigator && import.meta.env.PROD && location.protocol === 'https:' && !params.has('fresh') && !native) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      /* offline play is a bonus */
    });
  });
}
