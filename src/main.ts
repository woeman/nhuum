import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
import '@fontsource/ibm-plex-sans-condensed/latin-500.css';
import '@fontsource/ibm-plex-sans-condensed/latin-600.css';
import '@fontsource/im-fell-english-sc/latin-400.css';
import '@fontsource/special-elite/latin-400.css';
import './styles/tokens.css';
import './styles/app.css';
import './styles/boards.css';
import { App } from './app.ts';
import { setEphemeral } from './core/storage.ts';
import { installGlyphs } from './glyphs/numerals.ts';
import { installInk } from './fx/ink.ts';

// ?fresh plays without reading or writing saved progress (previews, demos).
const params = new URLSearchParams(location.search);
if (params.has('fresh')) setEphemeral(true);

installGlyphs();
installInk(matchMedia('(prefers-reduced-motion: reduce)').matches);
const root = document.getElementById('app');
if (root) new App(root).start();

// Offline play once installed. Only on https, so local dev never caches stale builds.
if ('serviceWorker' in navigator && import.meta.env.PROD && location.protocol === 'https:' && !params.has('fresh')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      /* offline play is a bonus */
    });
  });
}
