// At phone size, only actual page overflow or a clipped control is a failure.
// The sphere's animated canvas intentionally extends past its clipped wrapper.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = process.argv[2] || 'http://localhost:4173/';
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME_BIN });
  try {
    const width = 360, height = 719;
    const p = await b.newPage({ viewport: { width, height }, hasTouch: true, isMobile: true });
    for (const theme of ['swiss', 'archive', 'ink', 'glass']) {
      await p.goto(base + '?fresh#/settings');
      await p.click('.theme-preview.look--' + theme);
      for (const [route, ready] of [['terminal', '.ed-front'], ['rituals', '.level-index__link'], ['play/order/order-m001', '.board--entry']]) {
        await p.goto(base + '?fresh#/' + route);
        await p.waitForSelector(ready);
        await p.evaluate(() => document.fonts.ready);
        const scope = theme + ' ' + route;
        assert.equal(await p.getAttribute('html', 'data-theme'), theme, scope);
        assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, scope + ' scrolls horizontally');
        const clipped = await p.locator('.ed-front a, .ed-front button, .seal, .level-index__link, .board, .keypad, .tools').evaluateAll((els) => els.filter(el => {
          const rect = el.getBoundingClientRect();
          return rect.width && (rect.left < -1 || rect.right > innerWidth + 1 ||
            (el.closest('.ed-front') && (rect.top < -1 || rect.bottom > innerHeight + 1)));
        }).map(el => el.className));
        assert.deepEqual(clipped, [], scope + ' clipped controls');
      }
    }
    console.log('All four looks fit at 360 × 719');
  } finally {
    await b.close();
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
