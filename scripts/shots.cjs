// Screenshots of every screen at phone widths, for visual checks.
//   node scripts/shots.cjs [baseUrl] [outDir]
const { chromium } = require('playwright');
const base = process.argv[2] || 'http://localhost:4173/';
const out = process.argv[3] || 'shots';
const widths = (process.env.WIDTHS || '390').split(',').map(Number);
(async () => {
  const b = await chromium.launch();
  for (const w of widths) {
    const ctx = await b.newContext({ viewport: { width: w, height: 844 }, deviceScaleFactor: 1, hasTouch: true });
    const p = await ctx.newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    const shot = async (name, hash, wait = 600) => {
      await p.goto(base + hash);
      await p.waitForTimeout(wait);
      await p.screenshot({ path: `${out}/${w}-${name}.png`, fullPage: true });
      const overflow = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (overflow > 0) errors.push(`${name}: horizontal overflow ${overflow}px`);
    };
    await shot('terminal', '#/terminal');
    await shot('rituals', '#/rituals');
    await shot('kakuro', '#/play/tribute/tribute-e001');
    await shot('sudoku', '#/play/order/order-m001');
    await shot('conduit', '#/play/conduit/conduit-e001');
    await shot('archive', '#/archive');
    await shot('log', '#/log');
    await shot('settings', '#/settings');
    console.log(w, errors.length ? errors : 'no errors');
    await ctx.close();
  }
  await b.close();
})();
