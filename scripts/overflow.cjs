const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 360, height: 740 } });
  await p.goto('http://localhost:4173/?fresh#/play/order/order-m001');
  await p.waitForTimeout(500);
  console.log(await p.evaluate(() => [...document.querySelectorAll('*')].map((e) => [e.className && e.className.baseVal === undefined ? e.className : e.tagName, Math.round(e.getBoundingClientRect().right)]).filter(([, r]) => r > 360).slice(0, 10)));
  await b.close();
})();
