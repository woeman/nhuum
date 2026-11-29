// Builds docs/audio/sound-kit.html (a tap-to-hear page for every interface
// sound, synthesised by src/audio/kit.ts) and, with --render, an offline
// recording of the whole kit plus a loudness report.
//   node scripts/sound-demo.cjs [--render out.wav]
const { stripTypeScriptTypes } = require('node:module');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
// The kit has no imports, so a plain transpile is enough to inline it.
const kit = stripTypeScriptTypes(fs.readFileSync(path.join(root, 'src/audio/kit.ts'), 'utf8')).replace(/^export /gm, '');
const js = `window.NhuumKit = (function () {\n${kit}\nreturn { voice, UI_SLOTS, UI_HAPTICS, MIN_GAP };\n})();`;
const page = fs.readFileSync(path.join(__dirname, 'sound-demo/page.html'), 'utf8').replace('/*KIT*/', () => js);
const outHtml = path.join(root, 'docs/audio/sound-kit.html');
fs.writeFileSync(outHtml, page);
console.log('wrote', path.relative(root, outHtml));

const i = process.argv.indexOf('--render');
if (i < 0) process.exit(0);
const wavPath = process.argv[i + 1] || 'sound-kit.wav';

(async () => {
  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  const p = await browser.newPage();
  await p.setContent(page);
  const res = await p.evaluate(async () => {
    const SR = 44100;
    // Each sound three times (to hear the drift), with a gap, then the short session.
    const ORDER = ['tick', 'place', 'note', 'erase', 'step', 'refused', 'seal', 'teleprinter', 'hum'];
    const plan = [];
    let t = 0.5;
    for (const k of ORDER) {
      const start = t;
      const reps = k === 'seal' || k === 'teleprinter' || k === 'hum' ? 2 : k === 'step' ? 6 : 3;
      for (let r = 0; r < reps; r++) {
        plan.push([k, t]);
        t += k === 'teleprinter' ? 2.2 : k === 'seal' || k === 'hum' ? 1.3 : k === 'step' ? 0.3 : 0.45;
      }
      plan.push(['@' + k, start, t]);
      t += 1.2;
    }
    const sess = t;
    for (const [k, d] of [['tick',0],['hum',0.08],['tick',1.1],['place',1.5],['place',2.1],['note',2.6],['place',3.0],['erase',3.6],['place',4.1],['refused',4.8],['place',5.5],['place',5.9],['place',6.6],['seal',8.0],['teleprinter',9.2],['tick',11.6],['hum',11.68]]) plan.push([k, sess + d]);
    plan.push(['@session', sess, sess + 13]);
    const len = sess + 14;
    const ctx = new OfflineAudioContext(1, Math.ceil(SR * len), SR);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 3;
    const bus = ctx.createGain();
    // Default settings: master 0.8 × 0.9, Interface 0.6.
    bus.gain.value = 0.8 * 0.9 * 0.6;
    bus.connect(comp).connect(ctx.destination);
    let step = 0;
    for (const [k, at] of plan) if (k[0] !== '@') NhuumKit.voice(ctx, bus, k, at, { step: k === 'step' ? step++ : undefined });
    const buf = await ctx.startRendering();
    const d = buf.getChannelData(0);
    const report = [];
    for (const [k, a, b] of plan) {
      if (k[0] !== '@') continue;
      let peak = 0, sum = 0;
      const s0 = Math.floor(a * SR), s1 = Math.floor(b * SR);
      for (let i = s0; i < s1; i++) { peak = Math.max(peak, Math.abs(d[i])); sum += d[i] * d[i]; }
      report.push({ sound: k.slice(1), at: a.toFixed(1), peakDb: (20 * Math.log10(peak)).toFixed(1) });
    }
    // 16-bit WAV.
    const n = d.length, bytes = new DataView(new ArrayBuffer(44 + n * 2));
    const w = (o, s) => [...s].forEach((ch, j) => bytes.setUint8(o + j, ch.charCodeAt(0)));
    w(0, 'RIFF'); bytes.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
    bytes.setUint32(16, 16, true); bytes.setUint16(20, 1, true); bytes.setUint16(22, 1, true);
    bytes.setUint32(24, SR, true); bytes.setUint32(28, SR * 2, true); bytes.setUint16(32, 2, true); bytes.setUint16(34, 16, true);
    w(36, 'data'); bytes.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) bytes.setInt16(44 + i * 2, Math.max(-1, Math.min(1, d[i])) * 32767, true);
    const u8 = new Uint8Array(bytes.buffer);
    let bin = '';
    for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return { report, wav: btoa(bin) };
  });
  fs.writeFileSync(wavPath, Buffer.from(res.wav, 'base64'));
  console.table(res.report);
  console.log('wrote', wavPath);
  await browser.close();
})();
