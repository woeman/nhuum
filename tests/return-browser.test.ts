import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { createServer } from 'vite';
import { expect, it } from 'vitest';

const chrome = [process.env.CHROME_BIN ?? '', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);

// Injected by the test server only. A real iframe avoids desktop Chrome's minimum
// window width. Use the game's own input, route, save and restore paths.
const scenario = String.raw`
async function exercise(app) {
  const q = s => document.querySelector(s);
  const frame = window.frameElement;
  const check = (ok, why) => { if (!ok) throw new Error(app.theme + ': ' + why); };
  async function waitFor(fn, name) {
    const start = performance.now();
    while (!fn()) {
      check(performance.now() - start < 13500, 'waiting for ' + name);
      await new Promise(resolve => setTimeout(resolve, 45));
    }
  }
  const sample = document.createElement('canvas');
  sample.width = sample.height = 48;
  const ctx = sample.getContext('2d', { willReadFrequently: true });
  function painted(selector) {
    const c = q(selector);
    if (!c || !c.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
    const r = c.getBoundingClientRect();
    if (!r.width || !r.height || r.top >= innerHeight || r.bottom <= 0) return false;
    ctx.clearRect(0, 0, 48, 48);
    ctx.drawImage(c, 0, 0, 48, 48);
    const pixels = ctx.getImageData(0, 0, 48, 48).data;
    return new Set(new Uint32Array(pixels.buffer)).size > 4;
  }
  const route = {name:'play', ritual:'order', puzzle:'order-6e001'};
  app.save.flags['rite:order'] = Date.now();
  // Desktop artwork can cross the menu column without stretching the
  // sphere, intercepting a control or overflowing a narrow window.
  const rect = sel => q(sel).getBoundingClientRect();
  function checkInkCentre() {
    const plate = getComputedStyle(q('.ed-orb'), '::before');
    const host = rect('.ed-orb'), disc = rect('.ed-grip');
    // The moon is above the foothills in ink-orrin.webp. Its position
    // within that image, not the image centre, must meet the live disc.
    const scale = parseFloat(plate.width) / 720;
    const x = host.left + parseFloat(plate.left) + 353 * scale;
    const y = host.top + parseFloat(plate.top) + 306 * scale;
    check(Math.hypot(x - disc.left - disc.width/2, y - disc.top - disc.height/2) < 1 &&
      Math.abs(285 * scale - disc.width / 2) < 2, 'Ink moon jumps on contact');
  }
  for (const [theme,w,h] of [['ink',1440,900],['archive',1920,1200],['glass',1024,480],['swiss',740,1080]]) {
    frame.width = w;
    frame.height = h;
    await waitFor(() => innerWidth === w && innerHeight === h, 'desktop viewport ' + w);
    app.updateSettings({theme, reducedMotion:'off', acceptance:'full', haptics:false});
    app.go({name:'terminal'}, true);
    await waitFor(() => painted('.return-orb') && painted('.ed-orbit'), 'desktop art');
    if (theme === 'ink') checkInkCentre();
    const art = rect('.return-orb'), grip = rect('.ed-grip'), column = rect('.ed-front');
    const cx = art.left + art.width / 2, cy = art.top + art.height / 2;
    check(getComputedStyle(q('.ed-front')).overflowX === 'visible' &&
      art.width > column.width && rect('.ed-orbit').width > column.width, 'art clipped to menu');
    check(art.left >= -1 && art.top >= -1 && art.right <= w + 1 && art.bottom <= h + 1, 'orb outside viewport');
    check(Math.abs(grip.width - art.width * 678 / 1620) < 1 &&
      Math.abs(grip.left + grip.width / 2 - cx) < 1 && Math.abs(grip.top + grip.height / 2 - cy) < 1 &&
      document.elementFromPoint(cx,cy) === q('.ed-grip'), 'desktop grip misaligned');
    check(rect('.ed-links').bottom <= h && document.documentElement.scrollWidth <= w + 1, 'desktop title overflow');
  }
  for (const [theme,w,h] of [['swiss',360,780],['archive',390,844],['glass',430,932],['ink',390,844]]) {
    frame.width = w;
    frame.height = h;
    await waitFor(() => innerWidth === w, 'viewport ' + w);
    app.updateSettings({theme, reducedMotion:'off', acceptance:'full', haptics:false});
    app.go({ name:'terminal' }, true);
    await waitFor(() => painted('.return-orb'), 'terminal art');
    await waitFor(() => painted('.ed-orbit'), 'orbit reaches the controls');
    check(getComputedStyle(q('.ed-orbit')).pointerEvents === 'none', 'orbit intercepted input');
    const play = q('.ed-title-action');
    const orb = q('.return-orb');
    const bar = q('meta[name="theme-color"]');
    const idle = bar.content;
    const grip = q('.ed-grip');
    const sphere = rect('.return-orb');
    check(document.elementFromPoint(sphere.x + sphere.width / 2, sphere.y + sphere.height / 2) === grip &&
      getComputedStyle(grip).touchAction === 'pinch-zoom' && getComputedStyle(orb).touchAction === 'pan-y',
      'vertical drag must stay on the sphere, with scrolling outside');
    // The whole portrait drawing surface must fit, including the wisps.
    const title = rect('.ed-front');
    const disc = rect('.ed-grip');
    if (theme === 'ink') checkInkCentre();
    check(sphere.height > sphere.width && sphere.left >= title.left - 1 && sphere.right <= title.right + 1 &&
      sphere.top >= title.top - 1 && sphere.bottom <= title.bottom + 1, 'phone orbit cropped');
    check(Math.abs(disc.width - sphere.height * 678 / 1404) < 1 &&
      Math.abs(disc.left + disc.width / 2 - sphere.left - sphere.width / 2) < 1 &&
      Math.abs(disc.top + disc.height / 2 - sphere.top - sphere.height / 2) < 1, 'wrong spin area');
    check(getComputedStyle(orb).pointerEvents === 'none' && disc.width >= title.width * .5,
      'phone effects blocked input or shrank the sphere too far');
    const press = el => el.dispatchEvent(new PointerEvent('pointerdown', {
      pointerId: 23, button: 0, isPrimary: true, bubbles: true, pointerType: 'touch'
    }));
    const cancel = () => window.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 23 }));
    for (const el of [play, q('.ed-links a'), q('.ed-settings')]) {
      press(el);
      check(el.hasAttribute('data-lit'), 'control did not receive contact');
      await waitFor(() => Number(orb.style.getPropertyValue('--energy')) > .55 &&
        Number(play.style.getPropertyValue('--shine')) > .23, 'button did not reach the sphere');
      const wash = q('.ed-wash');
      const edges = rect('.ed-wash');
      check(wash.parentElement === document.body && getComputedStyle(wash).pointerEvents === 'none' &&
        Number(wash.style.opacity) > 0 && wash.style.getPropertyValue('--dye') &&
        getComputedStyle(wash).backgroundImage !== 'none' &&
        Number(wash.style.getPropertyValue('--edge')) > 0 && bar.content !== idle, 'missing touch colour');
      // Classic scrollbars are included in innerWidth but outside the painted viewport.
      const { clientWidth, clientHeight } = document.documentElement;
      check(edges.left < 0 && edges.top < 0 && edges.right > clientWidth &&
        edges.bottom > clientHeight, 'touch colour clipped');
      cancel();
      check(!el.hasAttribute('data-lit'), 'cancelled press stuck');
    }
    check(rect('.ed-title-action').bottom <= h && rect('.ed-links').bottom <= h, 'title action outside first view');
    check(rect('.seals').top >= h && rect('.containment').top >= h, 'instruments covered the title');
    check(!q('.tabs, .terminal__window, .window-scene, .glyph-rain, .window-still'), 'legacy UI mounted');
    check([...document.querySelectorAll('.seal__name')].every(n => n.scrollWidth <= n.clientWidth + 1), 'clipped tribute');
    check(document.documentElement.scrollWidth <= w + 1, 'terminal overflow');
    app.go({ name:'rituals', ritual:'order' },true);
    check(bar.content === idle, 'browser bar kept the spin colour');
    check(!q('.ed-orbit, .ed-wash, .ed-grip') && !play.style.getPropertyValue('--drift'), 'orbit leaked on navigation');
    check(document.querySelectorAll('.levels__grid .level').length === {swiss:30,archive:6,ink:20,glass:16}[theme], 'wrong picker');
    app.go(route, true);
    await waitFor(() => painted('.return-sky'), 'board weather');
    const box = q('.board').getBoundingClientRect();
    check(box.width > 0 && box.left >= -1 && box.right <= w + 1 && document.documentElement.scrollWidth <= w + 1, 'board overflow');
    check(getComputedStyle(q('.return-sky')).pointerEvents === 'none', 'blocked input');
  }
  // Native Back must resume the active board. Returning from the background
  // while paused must keep the very same clock, board and dialog callbacks.
  const { handleAndroidBack } = await import('./native/index.ts');
  const board = q('.board');
  const pause = q('[aria-label="Pause"]');
  pause.click();
  const paused = q('dialog.sheet--pause[open]');
  check(paused, 'pause did not open');
  for (const hidden of [true, false]) {
    Object.defineProperty(document, 'hidden', { configurable:true, value:hidden });
    document.dispatchEvent(new Event('visibilitychange'));
  }
  delete document.hidden;
  check(q('.board') === board && q('dialog[open]') === paused, 'foreground replaced the paused puzzle');
  handleAndroidBack(app);
  await waitFor(() => !q('dialog[open]'), 'Back to close Pause');
  await waitFor(() => {
    if (!q('dialog[open]')) pause.click();
    return q('dialog.sheet--pause[open]');
  }, 'pause again after Back');
  // Exercise the WebView fallback too.
  Object.defineProperty(q('dialog[open]'), 'requestClose', {value:undefined});
  handleAndroidBack(app);
  await waitFor(() => !q('dialog[open]'), 'legacy Back to close Pause');
  check(q('.board') === board, 'Back left the puzzle');
  q('.ed-spec').click();
  const hint = q('[aria-label^="Listen:"]');
  check(hint.getClientRects().length > 0, 'inaccessible hints');
  hint.click();
  app.flush();
  const read = () => reloadForTest(Date.now());
  check(Object.values(read().sessions).some(s => s.hints === 1), 'unfinished board lost');
  for (let i = 0; i < 36 && !app.save.completions.length; i++) hint.click();
  await waitFor(() => painted('.return-finale canvas'), 'finale');
  check(read().returns?.history?.length === 1, 'missing saved finale');
  q('.return-skip').click();
  await waitFor(() => q('.sheet--complete'), 'results');
  check(q('.ed-ending .ed-primary') && q('.ed-measures'), 'missing result details');
  check(read().completions.length === 1 && !q('.return-finale'), 'skip changed the award');
  app.go({ name:'log' }, true);
  await waitFor(() => q('.return-history-link'), 'replay entry');
  q('.return-history-link').click();
  await waitFor(() => painted('.return-replay'), 'saved replay');
  q('.return-history .return-row:last-child button').click();
  check(read().completions.length === 1 && read().returns.history[0].theme === 'ink', 'replay changed original');
  app.updateSettings({ reducedMotion:'on' });
  app.go({name:'terminal'}, true);
  await waitFor(() => q('.return-orb-ready'), 'reduced motion title');
  const home = q('.ed-title-action');
  home.dispatchEvent(new PointerEvent('pointerdown', { button:0, isPrimary:true, pointerId:21 }));
  check(!home.hasAttribute('data-lit') && !home.style.getPropertyValue('--drift') &&
    !painted('.ed-orbit') && getComputedStyle(q('.ed-grip')).display === 'none' &&
    getComputedStyle(q('.ed-wash')).visibility === 'hidden', 'decorative motion in reduced mode');
  app.go(route, true);
  await waitFor(() => q('.board'), 'reopened puzzle');
  check(!q('.return-sky, .return-finale, .return-replay'), 'motion persisted in quiet mode');
  check(!localStorage.getItem('nhuum.save.v1'), 'fresh run leaked a save');
}
const report = status => fetch('/__result', {method:'POST', body:status});
window.addEventListener('error', event => report(event.message));
window.addEventListener('unhandledrejection', event => report(String(event.reason)));
const game = new App(root);
game.start();
exercise(game).then(() => report('ok'), error => report(String(error)));
`;

it.skipIf(!chrome)('paints four looks and preserves the award at phone sizes', async () => {
  let report!: (result: string) => void;
  const done = new Promise<string>(resolve => { report = resolve; });
  const server = await createServer({
    server: { host: '127.0.0.1', port: 0, hmr: false, cors: false },
    plugins: [{
      name: 'nhuum-browser-smoke',
      enforce: 'pre',
      transform(code, id) {
        if (id.endsWith('/src/main.ts')) return "import { loadSave as reloadForTest } from './core/storage.ts';\n" +
          code.replace('new App(root).start();', () => scenario);
      },
      configureServer(vite) {
        vite.middlewares.use('/__screen', (_req, res) => {
          res.setHeader('Content-Type', 'text/html');
          res.end('<!doctype html><body style="margin:0"><iframe width="360" height="780" src="/?fresh#/terminal"></iframe>');
        });
        vite.middlewares.use('/__result', (req, res) => {
          if (req.method !== 'POST') { res.writeHead(405).end(); return; }
          let message = '';
          req.on('data', (chunk: Buffer) => { message += String(chunk).slice(0, 600 - message.length); });
          req.on('end', () => { res.end(); report(message); });
        });
      },
    }],
  });
  const profile = mkdtempSync(join(tmpdir(), 'nhuum-return-'));
  try {
    await server.listen();
    const address = server.httpServer?.address();
    if (!address || typeof address === 'string') throw new Error('Vite did not start');
    const child = spawn(chrome!, ['--headless', '--no-first-run', '--user-data-dir=' + profile,
      'http://127.0.0.1:' + address.port + '/__screen'], { stdio: 'ignore' });
    const closed = once(child, 'close');
    const timeout = setTimeout(() => report('Browser timed out'), 55000);
    try {
      expect(await Promise.race([done, closed.then(([code]) => 'Chromium exited ' + code)])).toBe('ok');
    } finally {
      clearTimeout(timeout);
      child.kill();
      await closed;
    }
  } finally {
    await server.close();
    // The Chrome parent can exit before its last profile writer. Retry
    // the entire private profile, including any files written during cleanup.
    for (let attempt = 0; ; attempt++) {
      try {
        await rm(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 125 });
        break;
      } catch (error) {
        if (attempt >= 5 || !['EBUSY', 'ENOTEMPTY', 'EPERM'].includes((error as NodeJS.ErrnoException).code ?? '')) throw error;
        await delay(180 * (attempt + 1));
      }
    }
  }
}, 75000);
