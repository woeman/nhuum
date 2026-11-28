// Renders the PNG app icons from public/icons/app-icon.svg (needs Playwright's Chromium).
const { chromium } = require('playwright');
const { readFileSync } = require('node:fs');
const svg = readFileSync('public/icons/app-icon.svg', 'utf8');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  const sizes = [['icon-192.png', 192, 1], ['icon-512.png', 512, 1], ['icon-maskable-512.png', 512, 0.78], ['apple-touch-icon.png', 180, 1], ['favicon-32.png', 32, 1]];
  for (const [name, size, scale] of sizes) {
    await p.setViewportSize({ width: size, height: size });
    await p.setContent(`<html><body style="margin:0;background:#0b0c0e;display:grid;place-items:center;width:${size}px;height:${size}px">${svg.replace('<svg ', `<svg width="${size * scale}" height="${size * scale}" `)}</body></html>`);
    await p.screenshot({ path: `public/icons/${name}`, omitBackground: false });
  }
  await b.close();
})();
