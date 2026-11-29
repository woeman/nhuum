// Store screenshots from the built site, at each store's required size.
//   npm run build && npx vite preview --port 4173 &
//   node scripts/store-shots.cjs [baseUrl] [outDir]
// Plays a real first day (Kakuro seal, then the Order, the Conduit and the
// Precedence) so every frame is the shipping game, not a mock-up.
const { chromium } = require('playwright');
const tribute = require('../src/content/banks/tribute.json');
const order = require('../src/content/banks/order.json');
const conduit = require('../src/content/banks/conduit.json');
const precedence = require('../src/content/banks/precedence.json');
const base = process.argv[2] || 'http://localhost:4173/';
const out = process.argv[3] || 'docs/store/screenshots';

// CSS viewport × scale = the pixel size each store asks for.
const DEVICES = [
  { id: 'ios-6.9', w: 440, h: 956, s: 3 },   // 1320 × 2868 (iPhone 6.9", required)
  { id: 'ios-6.5', w: 428, h: 926, s: 3 },   // 1284 × 2778 (iPhone 6.5")
  { id: 'ipad-13', w: 1032, h: 1376, s: 2 }, // 2064 × 2752 (iPad 13", needed while the app is universal)
  { id: 'play-phone', w: 360, h: 640, s: 3 },// 1080 × 1920 (Google Play phone, 9:16)
];
const only = process.env.DEVICES ? process.env.DEVICES.split(',') : null;

(async () => {
  const b = await chromium.launch();
  for (const d of DEVICES.filter((x) => !only || only.includes(x.id))) {
    const ctx = await b.newContext({ viewport: { width: d.w, height: d.h }, deviceScaleFactor: d.s, hasTouch: false });
    const p = await ctx.newPage();
    const snap = async (name) => p.screenshot({ path: `${out}/${d.id}/${name}.jpg`, type: 'jpeg', quality: 90 });
    const skipReel = async () => {
      const r = await p.waitForSelector('.reel', { timeout: 2500 }).catch(() => null);
      if (!r) return;
      await p.click('.reel__skip');
      await p.waitForSelector('.reel', { state: 'detached' });
    };
    const fill = async (cells, frac, viaKeypad = true) => {
      const n = Math.floor(cells.length * frac);
      for (const [i, v] of cells.slice(0, n)) {
        await p.click(`.board [data-i="${i}"]`);
        if (viaKeypad) await p.click(`.keypad [data-d="${v}"]`);
        else await p.keyboard.press(String(v));
      }
    };
    require('node:fs').mkdirSync(`${out}/${d.id}`, { recursive: true });

    // 1. Home: three open seals on a fresh day.
    await p.goto(base + '#/terminal');
    await p.waitForSelector('.seals');
    await p.waitForTimeout(2500);
    await snap('01-home-seals');

    // 2. The Tribute (Kakuro), half paid, then 3. the acceptance glyph.
    await p.click('.seal[data-ritual="tribute"]');
    await p.waitForSelector('.board--kakuro');
    await skipReel();
    const pid = (await p.evaluate(() => location.hash)).split('/')[3].split('?')[0];
    const kp = tribute.puzzles.find((x) => x.id === pid);
    const kc = [...kp.layout].map((c, i) => (c === '.' ? [i, kp.solution[i]] : null)).filter(Boolean);
    await fill(kc, 0.55);
    await p.click(`.board [data-i="${kc[Math.floor(kc.length * 0.55)][0]}"]`);
    await p.waitForTimeout(800);
    await snap('02-tribute-kakuro');
    await fill(kc.slice(Math.floor(kc.length * 0.55)), 1);
    await p.waitForSelector('.accept__veil', { timeout: 4000 });
    await p.waitForTimeout(2300);
    await snap('03-acceptance');
    await p.waitForSelector('.sheet--complete', { timeout: 12000 });
    await p.waitForTimeout(600);
    await snap('08-tribute-accepted');
    await p.click('.sheet--complete .btn:has-text("Return to terminal")');
    await p.waitForSelector('.terminal');

    // 4. The Order (Sudoku), with a conflict-free partial board and notes.
    const sp = order.puzzles.find((x) => x.id === 'order-m001');
    await p.goto(base + '#/play/order/order-m001');
    await p.waitForSelector('.board--entry');
    await skipReel();
    const sc = [...sp.givens].map((c, i) => (c === '0' ? [i, sp.solution[i]] : null)).filter(Boolean);
    await fill(sc, 0.35);
    await p.click(`.board [data-i="${sc[Math.floor(sc.length * 0.35)][0]}"]`);
    await p.waitForTimeout(800);
    await snap('04-order-sudoku');

    // 5. The Conduit, path half drawn and held.
    const cp = conduit.puzzles.find((x) => x.id === 'conduit-m001') || conduit.puzzles.find((x) => x.id === 'conduit-e001');
    await p.goto(base + `#/play/conduit/${cp.id}`);
    await p.waitForSelector('.board--conduit');
    await skipReel();
    await p.waitForTimeout(400);
    const box = await p.locator('.board--conduit').boundingBox();
    const at = (i) => ({ x: box.x + ((i % cp.cols) + 0.5) * (box.width / cp.cols), y: box.y + (Math.floor(i / cp.cols) + 0.5) * (box.height / cp.rows) });
    const st = at(cp.solution[0]);
    await p.mouse.move(st.x, st.y);
    await p.mouse.down();
    for (const c of cp.solution.slice(1, Math.floor(cp.solution.length * 0.6))) {
      const pt = at(c);
      await p.mouse.move(pt.x, pt.y, { steps: 2 });
    }
    await p.mouse.up();
    await p.waitForTimeout(800);
    await snap('05-conduit');

    // 6. The Precedence (Futoshiki).
    const fp = precedence.puzzles.find((x) => x.id === 'precedence-m001') || precedence.puzzles.find((x) => x.id === 'precedence-e001');
    await p.goto(base + `#/play/precedence/${fp.id}`);
    await p.waitForSelector('.board--futoshiki');
    await skipReel();
    const fc = [...fp.givens].map((c, i) => (c === '0' ? [i, fp.solution[i]] : null)).filter(Boolean);
    await fill(fc, 0.4);
    await p.waitForTimeout(800);
    await snap('06-precedence-futoshiki');

    // 7. The archive after the first day, and the record it released.
    await p.goto(base + '#/archive');
    await p.waitForSelector('.records');
    await p.waitForTimeout(1200);
    await snap('07-archive');
    await p.click('.record-row:not(.record-row--sealed)');
    await p.waitForSelector('.sheet--record');
    await p.waitForTimeout(1800);
    await snap('09-record');

    // 10. Home with the first seal pressed.
    await p.goto(base + '#/terminal');
    await p.waitForSelector('.seals');
    await p.waitForTimeout(2500);
    await snap('10-home-one-sealed');
    console.log(d.id, 'done');
    await ctx.close();
  }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
