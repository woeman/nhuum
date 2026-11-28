const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  await p.goto(`http://localhost:4173/?fresh&haunt=${process.argv[2] || '4,0.8'}#/terminal`);
  // Let the atmosphere run long enough for an attention event.
  await p.evaluate(() => {});
  await p.waitForTimeout(Number(process.argv[4] || 2000));
  await p.screenshot({ path: process.argv[3] });
  await b.close();
})();
