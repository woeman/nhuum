// The deep sky, painted once. Modelled on real long-exposure astrophotography:
// a Milky Way band with dark dust lanes; stars with real colour temperatures
// and a steep brightness curve (a few bright ones with glow and diffraction
// spikes, thousands of faint ones); emission nebulae in the hydrogen-alpha,
// oxygen and sulphur colours of narrowband images; and a few distant spiral
// galaxies. It is drawn into one canvas at startup and then only turned
// slowly by CSS, so it costs nothing per frame.

export type Noise = (x: number, y: number, octave: number) => number;

/** Smooth 2D value noise, deterministic per seed. */
export function valueNoise(seed: number): Noise {
  const lattice = (ix: number, iy: number, o: number) => {
    let n = (ix * 374761393 + iy * 668265263 + (seed * 31 + o) * 2147483647) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  };
  const smooth = (v: number) => v * v * (3 - 2 * v);
  return (x, y, o) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = smooth(x - ix);
    const fy = smooth(y - iy);
    const a = lattice(ix, iy, o);
    const b = lattice(ix + 1, iy, o);
    const c = lattice(ix, iy + 1, o);
    const d = lattice(ix + 1, iy + 1, o);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
}

export function fbm(n: Noise, x: number, y: number, octaves: number, base = 0): number {
  let f = 0;
  let amp = 0.5;
  let fr = 1;
  for (let o = 0; o < octaves; o++) {
    f += n(x * fr, y * fr, base + o) * amp;
    amp *= 0.5;
    fr *= 2.03;
  }
  return f / (1 - 0.5 ** octaves);
}

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const smoothstep = (a: number, b: number, v: number) => {
  const x = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return x * x * (3 - 2 * x);
};

/** Star colours by temperature, hot blue to cool red, weighted toward the common ones. */
const STAR_COLOURS: [number, [number, number, number]][] = [
  [0.05, [155, 176, 255]],
  [0.12, [190, 205, 255]],
  [0.2, [235, 238, 255]],
  [0.2, [255, 246, 234]],
  [0.18, [255, 222, 180]],
  [0.15, [255, 196, 130]],
  [0.1, [255, 160, 110]],
];

/** Emission nebulae: where they sit (0..1), how big, and their dominant palette. */
interface Cloud {
  x: number;
  y: number;
  r: number;
  ha: number;
  oiii: number;
  sii: number;
}

export function renderSky(side: number, seed = 9): HTMLCanvasElement {
  const N = Math.max(256, Math.round(side));
  const sky = document.createElement('canvas');
  sky.width = N;
  sky.height = N;
  const ctx = sky.getContext('2d')!;
  ctx.fillStyle = '#020207';
  ctx.fillRect(0, 0, N, N);
  const r = rng(seed);
  const n = valueNoise(seed);

  // The galactic band runs corner to corner.
  const theta = -0.62;
  const sn = Math.sin(theta);
  const cs = Math.cos(theta);
  const bandDist = (x: number, y: number) => Math.abs((x - 0.5) * sn - (y - 0.5) * cs + 0.04 * Math.sin(x * 5));

  const clouds: Cloud[] = [
    { x: 0.36, y: 0.3, r: 0.22, ha: 1, oiii: 0.35, sii: 0.2 },
    { x: 0.64, y: 0.62, r: 0.2, ha: 0.55, oiii: 1, sii: 0.15 },
    { x: 0.22, y: 0.72, r: 0.16, ha: 0.9, oiii: 0.2, sii: 0.9 },
    { x: 0.78, y: 0.24, r: 0.14, ha: 0.8, oiii: 0.6, sii: 0.1 },
    { x: 0.5, y: 0.47, r: 0.3, ha: 0.6, oiii: 0.5, sii: 0.4 },
  ];

  // Gas and dust, at low resolution then smoothed up.
  const L = 300;
  const gas = document.createElement('canvas');
  gas.width = L;
  gas.height = L;
  const g = gas.getContext('2d')!;
  const img = g.createImageData(L, L);
  const dustMap = new Float32Array(L * L);
  for (let y = 0; y < L; y++) {
    for (let x = 0; x < L; x++) {
      const u = x / L;
      const v = y / L;
      const wx = u * 5 + fbm(n, u * 3, v * 3, 3, 40) * 2.2;
      const wy = v * 5 + fbm(n, u * 3 + 7, v * 3, 3, 50) * 2.2;
      const f1 = fbm(n, wx, wy, 6, 0);
      const f2 = fbm(n, wx * 1.3 + 3, wy * 1.3, 5, 10);
      const f3 = fbm(n, wx * 0.8, wy * 0.8 + 5, 5, 20);
      const fil = 1 - Math.abs(fbm(n, wx * 2, wy * 2, 4, 30) * 2 - 1); // ridged filaments
      const b = Math.exp(-((bandDist(u, v) / 0.17) ** 2));
      let R = 0;
      let G = 0;
      let B = 0;
      // Diffuse starlight of the band itself, warm at the core.
      const glow = b * (0.1 + 0.55 * f1 * f1);
      R += glow * 200;
      G += glow * 175;
      B += glow * 190;
      for (const c of clouds) {
        const d = Math.hypot(u - c.x, v - c.y) / c.r;
        const m = Math.exp(-d * d * 1.6);
        if (m < 0.01) continue;
        const ha = smoothstep(0.38, 0.85, f1) * c.ha * m;
        const oi = smoothstep(0.42, 0.85, f2) * c.oiii * m;
        const si = smoothstep(0.45, 0.9, f3) * c.sii * m;
        const fl = fil ** 4 * m * 0.8;
        R += ha * 255 + si * 255 + oi * 30 + fl * 255 * c.ha;
        G += ha * 40 + si * 150 + oi * 200 + fl * 120;
        B += ha * 95 + si * 40 + oi * 220 + fl * 200 * c.oiii;
      }
      // Dark dust lanes, strongest along the band.
      const dust = smoothstep(0.48, 0.72, fbm(n, wx * 1.6 + 11, wy * 1.6, 5, 60)) * (0.35 + 0.6 * b);
      dustMap[y * L + x] = dust;
      const k = 1 - dust * 0.9;
      const i = (y * L + x) * 4;
      img.data[i] = Math.min(255, R * k * 0.62);
      img.data[i + 1] = Math.min(255, G * k * 0.62);
      img.data[i + 2] = Math.min(255, B * k * 0.62 + 6);
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.globalCompositeOperation = 'lighter';
  ctx.drawImage(gas, 0, 0, N, N);
  ctx.globalCompositeOperation = 'source-over';
  const dustAt = (u: number, v: number) => dustMap[Math.min(L - 1, Math.floor(v * L)) * L + Math.min(L - 1, Math.floor(u * L))] ?? 0;

  const pickColour = () => {
    let p = r();
    for (const [w, c] of STAR_COLOURS) {
      if ((p -= w) <= 0) return c;
    }
    return STAR_COLOURS[2][1];
  };

  // Stars: most are faint; the band is crowded.
  const count = Math.round((N * N) / 55);
  ctx.globalCompositeOperation = 'lighter';
  for (let s = 0; s < count; s++) {
    let u: number;
    let v: number;
    if (r() < 0.55) {
      const along = r() - 0.5;
      const across = (r() + r() + r() - 1.5) * 0.16;
      u = 0.5 + along * 1.6 * cs - across * sn;
      v = 0.5 + along * 1.6 * sn + across * cs;
    } else {
      u = r();
      v = r();
    }
    if (u < 0 || u > 1 || v < 0 || v > 1) continue;
    const vis = 1 - dustAt(u, v) * 0.95;
    const mag = r() ** 10; // steep: few bright stars
    const a = Math.min(1, (0.2 + r() * r() * 0.7 + mag * 0.5) * vis);
    if (a < 0.03) continue;
    const [cr, cg, cb] = pickColour();
    const x = u * N;
    const y = v * N;
    const size = (0.8 + mag * 1.4) * Math.max(1, N / 1100);
    if (mag < 0.9) {
      ctx.fillStyle = `rgba(${cr},${cg},${cb},${a})`;
      ctx.fillRect(x, y, size, size);
    } else {
      const glow = size * (1.8 + mag * 2.2);
      const gr = ctx.createRadialGradient(x, y, 0, x, y, glow);
      gr.addColorStop(0, `rgba(255,255,255,${a})`);
      gr.addColorStop(0.12, `rgba(${cr},${cg},${cb},${a * 0.8})`);
      gr.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
      ctx.fillStyle = gr;
      ctx.fillRect(x - glow, y - glow, glow * 2, glow * 2);
    }
  }

  // A handful of bright foreground stars with diffraction spikes.
  for (let k = 0; k < 14; k++) {
    const x = r() * N;
    const y = r() * N;
    const [cr, cg, cb] = pickColour();
    const sz = N * (0.0015 + r() * 0.003);
    const gr = ctx.createRadialGradient(x, y, 0, x, y, sz * 6);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.15, `rgba(${cr},${cg},${cb},0.7)`);
    gr.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
    ctx.fillStyle = gr;
    ctx.fillRect(x - sz * 6, y - sz * 6, sz * 12, sz * 12);
    const len = sz * (10 + r() * 14);
    for (const [dx, dy] of [[1, 0], [0, 1]]) {
      const sp = ctx.createLinearGradient(x - dx * len, y - dy * len, x + dx * len, y + dy * len);
      sp.addColorStop(0, `rgba(${cr},${cg},${cb},0)`);
      sp.addColorStop(0.5, `rgba(${cr},${cg},${cb},0.55)`);
      sp.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
      ctx.strokeStyle = sp;
      ctx.lineWidth = Math.max(0.7, sz * 0.25);
      ctx.beginPath();
      ctx.moveTo(x - dx * len, y - dy * len);
      ctx.lineTo(x + dx * len, y + dy * len);
      ctx.stroke();
    }
  }

  // Distant spiral galaxies.
  for (let k = 0; k < 4; k++) {
    const gx = (0.1 + r() * 0.8) * N;
    const gy = (0.1 + r() * 0.8) * N;
    const gs = N * (0.018 + r() * 0.03);
    const tilt = 0.3 + r() * 0.5;
    const rot = r() * Math.PI;
    ctx.save();
    ctx.translate(gx, gy);
    ctx.rotate(rot);
    ctx.scale(1, tilt);
    const core = ctx.createRadialGradient(0, 0, 0, 0, 0, gs * 0.5);
    core.addColorStop(0, 'rgba(255,236,200,0.9)');
    core.addColorStop(1, 'rgba(255,220,180,0)');
    ctx.fillStyle = core;
    ctx.fillRect(-gs, -gs, gs * 2, gs * 2);
    for (let p = 0; p < 500; p++) {
      const arm = p % 2;
      const tt = r() * 3.2;
      const rad = gs * 0.12 * Math.exp(tt * 0.68);
      const ang = tt * 1.9 + arm * Math.PI + (r() - 0.5) * 0.5;
      const px = Math.cos(ang) * rad;
      const py = Math.sin(ang) * rad;
      ctx.fillStyle = r() < 0.3 ? 'rgba(255,140,180,0.35)' : 'rgba(170,200,255,0.28)';
      ctx.fillRect(px, py, 1.2, 1.2);
    }
    ctx.restore();
  }
  ctx.globalCompositeOperation = 'source-over';
  // Drain most of the colour: the sky reads as a dim, mostly grey photograph
  // with only a trace of warmth left in it.
  const all = ctx.getImageData(0, 0, N, N);
  const d = all.data;
  for (let i = 0; i < d.length; i += 4) {
    const l = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
    d[i] = l + (d[i] - l) * 0.28 + l * 0.04;
    d[i + 1] = l + (d[i + 1] - l) * 0.28;
    d[i + 2] = l + (d[i + 2] - l) * 0.28 - l * 0.04;
  }
  ctx.putImageData(all, 0, 0);
  return sky;
}

/** A soft, wispy cloud texture (fractal value noise), coloured and faded at the edges. */
export function cloud(seed: number, rgb: [number, number, number]): HTMLCanvasElement {
  const S = 128;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const g = c.getContext('2d')!;
  const img = g.createImageData(S, S);
  const lattice = (ix: number, iy: number, o: number) => {
    let n = (ix * 374761393 + iy * 668265263 + (seed * 31 + o) * 2147483647) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  };
  const smooth = (v: number) => v * v * (3 - 2 * v);
  const value = (x: number, y: number, o: number) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = smooth(x - ix);
    const fy = smooth(y - iy);
    const a = lattice(ix, iy, o);
    const b = lattice(ix + 1, iy, o);
    const cc = lattice(ix, iy + 1, o);
    const d = lattice(ix + 1, iy + 1, o);
    return a + (b - a) * fx + (cc - a) * fy + (a - b - cc + d) * fx * fy;
  };
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      let f = 0;
      let amp = 0.5;
      let fr = 3 / S;
      // Warp the domain a little so the clouds curl instead of blobbing.
      const wx = x + value(x * 0.03, y * 0.03, 90) * 24;
      const wy = y + value(x * 0.03 + 5, y * 0.03, 91) * 24;
      for (let o = 0; o < 5; o++) {
        f += value(wx * fr, wy * fr, o) * amp;
        amp *= 0.5;
        fr *= 2;
      }
      const dx = x / S - 0.5;
      const dy = y / S - 0.5;
      const fall = Math.max(0, 1 - (dx * dx + dy * dy) * 4);
      const v = Math.max(0, Math.min(1, (f - 0.4) / 0.38)) ** 1.6 * fall;
      const i = (y * S + x) * 4;
      img.data[i] = rgb[0];
      img.data[i + 1] = rgb[1];
      img.data[i + 2] = rgb[2];
      img.data[i + 3] = Math.round(v * 255);
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

