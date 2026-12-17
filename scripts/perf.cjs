// Phone performance check against the built site (npm run build && npx vite preview --port 4173).
// First screen measures time until the Terminal's seals are ready. Artwork timing is separate.
// Measures, on a 390×844 phone viewport:
//   1. first load over a throttled "slow 4G" link: bytes, requests, time to the first screen
//   2. what the service worker would download on install (from dist/sw.js)
//   3. CPU use per screen while idle, summed over every browser process (a battery proxy)
//   4. visible Return canvas redraws and backing pixels per second
//   node scripts/perf.cjs [baseUrl] [--json out.json]
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const base = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'http://localhost:4173/';
const jsonOut = process.argv.includes('--json') ? process.argv[process.argv.indexOf('--json') + 1] : null;
const SECS = Number(process.env.PERF_SECS || 12);

function cpuTicks() {
  if (!fs.existsSync('/proc/self/stat')) return null;
  // Sum utime+stime over every browser process (renderer, GPU, browser).
  const all = fs.readdirSync('/proc').filter((d) => /^\d+$/.test(d));
  const kids = new Map();
  const stat = new Map();
  for (const pid of all) {
    try {
      const s = fs.readFileSync(`/proc/${pid}/stat`, 'utf8');
      const f = s.slice(s.lastIndexOf(')') + 2).split(' ');
      const ppid = Number(f[1]);
      stat.set(Number(pid), Number(f[11]) + Number(f[12]));
      if (!kids.has(ppid)) kids.set(ppid, []);
      kids.get(ppid).push(Number(pid));
    } catch {}
  }
  let sum = 0;
  for (const [pid, t] of stat) {
    let cmd = '';
    try { cmd = fs.readFileSync(`/proc/${pid}/cmdline`, 'utf8'); } catch {}
    if (/chrom|headless_shell/i.test(cmd)) sum += t;
  }
  return sum; // clock ticks (100/s)
}

function precache() {
  const dist = path.join(__dirname, '..', 'dist');
  const sw = fs.readFileSync(path.join(dist, 'sw.js'), 'utf8');
  let urls;
  const plan = /self\.__NHUUM_PLAN__ = (\{.*\});/.exec(sw);
  if (plan) urls = JSON.parse(plan[1]).shell;
  else urls = JSON.parse(/const FILES = (\[.*?\]);/.exec(sw)[1]); // builds before Nov 29
  let bytes = 0;
  for (const u of urls) {
    const f = path.join(dist, u === './' ? 'index.html' : u.replace(/^\.\//, ''));
    try { if (fs.statSync(f).isFile()) bytes += fs.statSync(f).size; } catch {}
  }
  return { files: urls.length, mb: +(bytes / 1e6).toFixed(2) };
}

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const out = { precache: precache() };

  // 1. Cold first load, slow 4G (Lighthouse mobile: 150 ms RTT, 1.6 Mb/s down).
  {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, reducedMotion: 'no-preference', colorScheme: 'light' });
    const p = await ctx.newPage();
    const cdp = await ctx.newCDPSession(p);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (1.6e6 / 8) * 0.9, uploadThroughput: (750e3 / 8) * 0.9 });
    let bytes = 0;
    let reqs = 0;
    const byType = {};
    cdp.on('Network.loadingFinished', (e) => { bytes += e.encodedDataLength; reqs++; });
    cdp.on('Network.responseReceived', (e) => { byType[e.response.url] = e.type; });
    const t0 = Date.now();
    await p.goto(base + '?fresh#/terminal', { waitUntil: 'commit' });
    await p.waitForSelector('.seals__row', { timeout: 60000 });
    const firstScreen = Date.now() - t0;
    const kbFirstScreen = Math.round(bytes / 1024);
    await p.waitForSelector('.return-orb:visible, .window-scene--on:visible', { timeout: 60000 }).catch(() => null);
    const windowOn = Date.now() - t0;
    await p.waitForLoadState('networkidle', { timeout: 60000 }).catch(() => null);
    const idle = Date.now() - t0;
    const lcp = await p.evaluate(() => new Promise((res) => {
      let v = 0;
      let el = '';
      new PerformanceObserver((l) => { for (const e of l.getEntries()) { v = e.startTime; el = (e.element?.className || e.element?.tagName || '') + (e.url ? ' ' + e.url.split('/').pop() : ''); } }).observe({ type: 'largest-contentful-paint', buffered: true });
      setTimeout(() => res([Math.round(v), el]), 300);
    }));
    out.firstLoad = { firstScreenMs: firstScreen, windowMs: windowOn, networkIdleMs: idle, lcpMs: lcp[0], lcpElement: lcp[1], kb: Math.round(bytes / 1024), kbFirstScreen, requests: reqs };
    await ctx.close();
  }

  // 2. CPU while idle on each screen, and while the app is in the background.
  {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, reducedMotion: 'no-preference', colorScheme: 'light' });
    // Count the window's frames and the pixels it shades: the GPU work, whatever the hardware.
    // This machine draws WebGL in software, far slower than a phone's GPU, which would
    // make the window drop frames and resolution. So by default the draw call itself is
    // skipped and the numbers show the work the app asks a phone to do.
    // PERF_DRAW=1 really draws (CPU then includes software rendering).
    await ctx.addInitScript((real) => {
      const w = (window.__perf = { frames: 0, px: 0, returnFrames: 0, returnPx: 0 });
      // The art engine clears once per draw. Ignore offscreen texture buffers,
      // scrolled-out canvases and hidden tabs. Keep the real 2D work enabled.
      const clear = CanvasRenderingContext2D.prototype.clearRect;
      CanvasRenderingContext2D.prototype.clearRect = function (x, y, width, height) {
        const c = this.canvas;
        if (!document.hidden && x === 0 && y === 0 && width === c.width && height === c.height &&
            c.isConnected && c.closest('.return-orb, .return-sky, .return-finale')) {
          const rect = c.getBoundingClientRect();
          if (rect.width && rect.height && rect.top < innerHeight && rect.bottom > 0 &&
              rect.left < innerWidth && rect.right > 0 &&
              (c.checkVisibility ? c.checkVisibility({ opacityProperty: true, visibilityProperty: true }) : getComputedStyle(c).visibility === 'visible')) {
            w.returnFrames++;
            w.returnPx += width * height;
          }
        }
        return clear.apply(this, arguments);
      };
      const draw = WebGLRenderingContext.prototype.drawArrays;
      WebGLRenderingContext.prototype.drawArrays = function (...a) {
        w.frames++;
        w.px += this.drawingBufferWidth * this.drawingBufferHeight;
        return real ? draw.apply(this, a) : undefined;
      };
    }, !!process.env.PERF_DRAW);
    const p = await ctx.newPage();
    const cdp = await ctx.newCDPSession(p);
    await cdp.send('Performance.enable');
    const mainMs = async () => (await cdp.send('Performance.getMetrics')).metrics.find((m) => m.name === 'TaskDuration').value * 1000;
    await p.goto(base + '?fresh#/terminal');
    await p.waitForSelector('.seals__row');
    await p.waitForSelector('.return-orb:visible, .window-scene--on:visible', { timeout: 20000 }).catch(() => null);
    await p.waitForTimeout(2500);
    const measure = async () => {
      const a = cpuTicks();
      const m0 = await mainMs();
      const g0 = await p.evaluate(() => ({ ...window.__perf }));
      const t = Date.now();
      await p.waitForTimeout(SECS * 1000);
      const secs = (Date.now() - t) / 1000;
      const g1 = await p.evaluate(() => ({ ...window.__perf }));
      return {
        cpuPct: a === null ? null : +((cpuTicks() - a) / secs).toFixed(1), // % of one core, every browser process
        mainMsPerSec: +(((await mainMs()) - m0) / secs).toFixed(1), // main-thread busy time
        returnFps: +((g1.returnFrames - g0.returnFrames) / secs).toFixed(1),
        returnMpxPerSec: +((g1.returnPx - g0.returnPx) / secs / 1e6).toFixed(2),
        windowFps: +((g1.frames - g0.frames) / secs).toFixed(1),
        windowMpxPerSec: +((g1.px - g0.px) / secs / 1e6).toFixed(2), // shader work
      };
    };
    const cpu = {};
    cpu.terminal = await measure();
    for (const r of ['rituals', 'archive']) {
      await p.evaluate((r) => (location.hash = `#/${r}`), r);
      await p.waitForTimeout(2500);
      cpu[r] = await measure();
    }
    // A puzzle on screen.
    await p.evaluate(() => (location.hash = '#/terminal'));
    await p.waitForSelector('.seal--open');
    await p.click('.seal--open');
    await p.waitForSelector('.board');
    const lesson = await p.waitForSelector('.reel__skip, .sheet--howto .first-rite__go', { timeout: 4000 }).catch(() => null);
    if (lesson) await lesson.click();
    await p.waitForSelector('.reel', { state: 'detached' });
    await p.waitForSelector('.return-sky');
    await p.waitForTimeout(2500);
    cpu.puzzle = await measure();
    // Background: another tab in front.
    await p.evaluate(() => (location.hash = '#/terminal'));
    await p.waitForTimeout(1500);
    // Headless pages never become hidden, so stand in for the switch the page code listens to.
    await p.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await p.waitForTimeout(1500);
    cpu.hidden = await measure();
    // Reduced motion.
    await p.emulateMedia({ reducedMotion: 'reduce' });
    await p.reload();
    await p.waitForSelector('.seals__row');
    await p.waitForTimeout(2500);
    cpu.reducedMotion = await measure();
    out.idle = cpu;
    await ctx.close();
  }
  await b.close();
  console.log(JSON.stringify(out, null, 2));
  if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(out, null, 2));
})().catch((e) => { console.error(e); process.exit(1); });
