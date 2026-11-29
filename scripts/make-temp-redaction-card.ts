// TEMPORARY card art for The Redaction (Hitori, lab ritual) until a
// commissioned R05 card arrives. Composited in the headless browser from the
// corkboard backdrop original: a faded typed sheet pinned to the board, rows
// of the Constant's glyphs struck through with black redaction bars, lit by
// the same warm lamp as the other cards, then grained and vignetted. No
// digits or letters.
//
// Writes art/originals/rituals/R05_the_redaction_{square,hero}_TEMP.png and
// the WebP cuts public/art/rituals/redaction-{square,hero}-{w}.webp.
//
//   node --experimental-strip-types scripts/make-temp-redaction-card.ts   (needs Playwright and Pillow)

import { execFileSync } from 'node:child_process';
import { readFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { GLYPHS } from '../src/glyphs/glyphs.ts';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const ORIG = 'art/originals/rituals';
const OUT = 'public/art/rituals';
mkdirSync(OUT, { recursive: true });
const cork = readFileSync('art/originals/backdrops/B03_corkboard_landscape.png').toString('base64');

// A fixed scatter so the card never changes between runs.
let seed = 0x5ed;
const rand = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);

const glyph = (v: number, size: number) => {
  const g = GLYPHS[v];
  const dots = (g.dots ?? []).map(([cx, cy, r]) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="currentColor"/>`).join('');
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square" stroke-linejoin="miter"><path d="${g.d}"/>${dots}</svg>`;
};

function sheet(w: number, h: number): string {
  const rows = 11;
  const cols = 9;
  const gs = Math.round(Math.min(w, h) * 0.042);
  let body = '';
  for (let r = 0; r < rows; r++) {
    const indent = r % 4 === 0 ? 0 : Math.round(rand() * 2);
    const len = cols - Math.round(rand() * 3) - indent;
    let row = `<div class="row" style="padding-left:${indent * gs * 1.25}px">`;
    for (let c = 0; c < len; c++) row += `<span class="g" style="opacity:${0.62 + rand() * 0.3};transform:translateY(${(rand() - 0.5) * 2}px)">${glyph(1 + Math.floor(rand() * 9), gs)}</span>`;
    // Some rows lose a run of figures to a bar; never two bars side by side in one row.
    if (rand() < 0.62) {
      const at = Math.floor(rand() * Math.max(1, len - 3));
      const span = 2 + Math.floor(rand() * 3);
      row += `<i class="bar" style="left:${indent * gs * 1.25 + at * gs * 1.25 - 4}px;width:${span * gs * 1.25 + 6}px;transform:rotate(${(rand() - 0.5) * 1.4}deg)"></i>`;
    }
    body += row + '</div>';
  }
  return `<!doctype html><html><head><style>
  html,body{margin:0;width:${w}px;height:${h}px;overflow:hidden;background:#0b0a08}
  .bg{position:absolute;inset:0;background:url(data:image/png;base64,${cork}) center/cover;filter:brightness(.7) saturate(.8)}
  .paper{position:absolute;left:50%;top:52%;width:${Math.round(Math.min(w, h) * 0.66)}px;height:${Math.round(Math.min(w, h) * 0.78)}px;
    transform:translate(-50%,-50%) perspective(1400px) rotateX(9deg) rotate(-2.6deg);filter:saturate(.85) brightness(.88);background:
      radial-gradient(14% 10% at 72% 64%, rgba(90,60,20,.28), transparent 70%), radial-gradient(20% 12% at 22% 82%, rgba(90,60,20,.22), transparent 70%), radial-gradient(120% 90% at 30% 20%, #a8946c 0, #8c7a55 55%, #5e4f35 100%);
    box-shadow:0 ${Math.round(h * 0.02)}px ${Math.round(h * 0.05)}px rgba(0,0,0,.75), inset 0 0 ${Math.round(w * 0.04)}px rgba(70,50,20,.55);
    padding:${Math.round(Math.min(w, h) * 0.07)}px ${Math.round(Math.min(w, h) * 0.06)}px; box-sizing:border-box}
  .paper::before{content:'';position:absolute;inset:0;background:repeating-linear-gradient(0deg, rgba(60,40,10,.05) 0 1px, transparent 1px 5px)}
  .pin{position:absolute;left:50%;top:${Math.round(Math.min(w, h) * 0.022)}px;width:${Math.round(w * 0.022)}px;aspect-ratio:1;border-radius:50%;
    background:radial-gradient(circle at 35% 30%, #d9c7a0, #6d5a3a 55%, #2a2014);box-shadow:2px 4px 6px rgba(0,0,0,.6);transform:translateX(-50%)}
  .rule{height:2px;background:rgba(40,28,12,.55);margin:0 0 ${Math.round(gs * 0.7)}px}
  .row{position:relative;display:flex;gap:${Math.round(gs * 0.25)}px;height:${Math.round(gs * 1.32)}px;align-items:center;color:#241b10}
  .g{display:inline-block;filter:blur(.35px)}
  .bar{position:absolute;top:${Math.round(gs * 0.08)}px;height:${Math.round(gs * 1.08)}px;background:linear-gradient(180deg,#141210,#050404 50%,#0d0b09);
    box-shadow:0 0 0 1px rgba(0,0,0,.4), 0 1px 2px rgba(0,0,0,.5)}
  .lamp{position:absolute;inset:0;background:radial-gradient(75% 75% at 28% 22%, rgba(255,170,90,.55), rgba(120,70,30,.15) 60%, rgba(0,0,0,.25) 100%);mix-blend-mode:multiply}
  .lamp2{position:absolute;inset:0;background:radial-gradient(55% 55% at 30% 25%, rgba(255,186,110,.14), transparent 70%);mix-blend-mode:screen}
  .vig{position:absolute;inset:0;background:radial-gradient(85% 85% at 50% 48%, transparent 45%, rgba(0,0,0,.78) 100%)}
  </style></head><body><div class="bg"></div><div class="paper"><div class="pin"></div><div class="rule"></div>${body}</div><div class="lamp"></div><div class="lamp2"></div><div class="vig"></div></body></html>`;
}

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const [name, w, h] of [['square', 1254, 1254], ['hero', 1536, 1024]] as const) {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(sheet(w, h));
  const png = `${ORIG}/R05_the_redaction_${name}_TEMP.png`;
  await page.screenshot({ path: png });
  const widths = name === 'square' ? [320, 640] : [768, 1280];
  // Faded film in Pillow: lift the blacks, take some colour out, add grain; then the WebP cuts.
  const py = `
from PIL import Image, ImageChops, ImageEnhance
im = Image.open(${JSON.stringify(png)}).convert('RGB')
im = ImageEnhance.Color(im).enhance(0.74)
im = im.point(lambda v: int(14 + v * 0.9))
grain = Image.effect_noise(im.size, 22).convert('RGB')
im = ImageChops.blend(im, ImageChops.overlay(im, grain), 0.35)
im.save(${JSON.stringify(png)})
for wd in ${JSON.stringify(widths)}:
    hh = round(im.height * wd / im.width)
    im.resize((wd, hh), Image.LANCZOS).save(f'${OUT}/redaction-${name}-{wd}.webp', quality=80, method=6)
`;
  execFileSync('python3', ['-c', py], { stdio: 'inherit' });
  console.log('wrote', png);
}
await browser.close();
