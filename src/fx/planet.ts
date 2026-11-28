// The world below. The station hangs over a vast dead planet: dark basalt
// under a thin pale atmosphere, cracked by rifts that glow like embers, with
// one great wound running across its face. On the far horizon something is
// coming: a black body with a burning rim (the crew call it the Severance),
// trailing debris down toward the planet. It rises a little higher and the
// rifts burn a little brighter as Assimilation deepens.
//
// Rendered per pixel at low resolution into its own canvas, upscaled by CSS so
// it reads as distant and hazy. The surface texture is generated once; each
// redraw only re-projects it onto the sphere (a few milliseconds), and the
// atmosphere loop redraws it a few times a second because it turns so slowly.

import { fbm, valueNoise } from './sky.ts';

export interface PlanetState {
  stage: number;
  severity: number;
  /** 0..1 overall strength from the atmosphere setting and focus. */
  k: number;
}

/** The surface map covers a quarter turn of longitude (it repeats) and the band of latitude we can see. */
const TW = 1024;
const TH = 256;
const LAT = 0.55;
/** Internal width of the planet canvas; height follows the screen's aspect. */
const PW = 300;

export class Planet {
  readonly canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private img: ImageData | null = null;
  private albedo = new Float32Array(TW * TH);
  private ember = new Float32Array(TW * TH);
  private cloud = new Float32Array(TW * TH);
  private ready = false;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'planet';
    this.canvas.setAttribute('aria-hidden', 'true');
    this.ctx = this.canvas.getContext('2d')!;
    this.resize();
  }

  resize() {
    const aspect = window.innerHeight / Math.max(1, window.innerWidth);
    this.canvas.width = PW;
    this.canvas.height = Math.max(1, Math.round(PW * aspect));
    this.img = this.ctx.createImageData(this.canvas.width, this.canvas.height);
  }

  /** Builds the surface maps. Heavy (~100 ms), so it runs once, after first paint. */
  build(seed = 23) {
    const n = valueNoise(seed);
    for (let y = 0; y < TH; y++) {
      const v = y / TH;
      for (let x = 0; x < TW; x++) {
        const u = x / TW;
        // Wrap horizontally by sampling noise on a cylinder.
        const a = u * Math.PI * 2;
        const cx = Math.cos(a) * 2.6;
        const cz = Math.sin(a) * 2.6;
        const px = cx + 4;
        const py = v * 3.2;
        const warp = fbm(n, px * 0.8 + cz, py * 0.8, 3, 70) * 1.5;
        const rock = fbm(n, px * 1.3 + warp + cz * 0.7, py * 1.3, 5, 0);
        this.albedo[y * TW + x] = 0.18 + rock * 0.5;
        // Fine rifts: thin ridges of a second noise.
        const r = 1 - Math.abs(fbm(n, px * 2.2 + cz * 1.3 + warp, py * 2.2, 4, 20) * 2 - 1);
        let e = Math.max(0, (r - 0.9) / 0.1) ** 2 * 0.75;
        // The great wound: one long crack meandering across the face.
        const path = 0.52 + 0.09 * Math.sin(a * 1 + 0.7) + 0.035 * Math.sin(a * 3.3 + 1.9) + (fbm(n, px * 3, 1, 3, 90) - 0.5) * 0.05;
        const dist = Math.abs(v - path);
        const span = Math.max(0, Math.cos(a - 1.2)); // the wound covers only part of the planet
        e += Math.exp(-((dist / 0.009) ** 2)) * span * 1.4 + Math.exp(-((dist / 0.045) ** 2)) * span * 0.35;
        // Lava basins.
        e += Math.max(0, (fbm(n, px * 0.6 + cz, py * 0.6, 4, 40) - 0.68) / 0.12) * 0.5;
        this.ember[y * TW + x] = Math.min(1.6, e);
        // Ash cloud.
        this.cloud[y * TW + x] = Math.max(0, (fbm(n, px * 1.1 + cz * 0.9, py * 1.7 + 9, 5, 50) - 0.52) / 0.3);
      }
    }
    this.ready = true;
  }

  draw(t: number, s: PlanetState) {
    const img = this.img;
    if (!img || !this.ready) return;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const d = img.data;
    // Geometry in canvas pixels: a huge sphere whose horizon crosses the lower screen at a slant.
    const R = W * 1.9;
    const cx = W * 0.18;
    const cy = H * 0.62 + R;
    const spin = t * 0.004;
    const tilt = 0.12;
    // The light is the distant star, low and to the right; most of what we see is in shadow.
    const lx = 0.55;
    const ly = -0.35;
    const lz = 0.42;
    const doomLift = Math.min(1, s.stage / 5);
    const burn = 0.75 + s.stage * 0.08 + s.severity * 0.35 + 0.08 * Math.sin(t * 0.25);
    const k = s.k;
    // The doom on the horizon. It is rising from behind the limb: the planet hides its lower part.
    const dx0 = W * 0.74;
    const dr = W * (0.11 + doomLift * 0.04);
    const horizon = cy - Math.sqrt(R * R - (dx0 - cx) ** 2);
    const dy0 = horizon - dr * (0.25 + doomLift * 0.55);

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        const ux = (x - cx) / R;
        const uy = (y - cy) / R;
        const d2 = ux * ux + uy * uy;
        let r = 0;
        let g = 0;
        let b = 0;
        let a = 0;
        const dist = Math.sqrt(d2);
        // Anti-aliased limb: how much of this pixel the planet covers.
        const cov = Math.min(1, Math.max(0, (1 - dist) * R + 0.5));
        // Space behind: thin atmosphere above the limb, and the Severance.
        let sr = 150;
        let sg = 160;
        let sb = 175;
        let sa = dist > 1 ? Math.min(1, Math.exp(-(dist - 1) * 240) * 0.8) : 0.8;
        const ddx = x - dx0;
        const ddy = y - dy0;
        const dd = Math.sqrt(ddx * ddx + ddy * ddy) / dr;
        if (dd < 4.5 && cov < 1) {
          if (dd < 1) {
            const edge = Math.min(1, (1 - dd) * dr);
            sr = sr * (1 - edge) + 2 * edge;
            sg = sg * (1 - edge) + 1 * edge;
            sb = sb * (1 - edge) + 1 * edge;
            sa = Math.max(sa, edge);
          } else {
            const ang = Math.atan2(ddy, ddx);
            const rays = 0.65 + 0.35 * Math.sin(ang * 7 + t * 0.21) * Math.sin(ang * 3 - t * 0.13);
            const ring = Math.exp(-(((dd - 1) / 0.05) ** 2)) * 1.25 + Math.exp(-(dd - 1) * 1.5) * 0.45 * rays;
            // Add the corona's light (premultiplied), then back to straight colour.
            const na = Math.min(1, Math.max(sa, ring));
            const inv = 1 / Math.max(na, 1e-3);
            sr = Math.min(255, (sr * sa + ring * 255) * inv);
            sg = Math.min(255, (sg * sa + ring * 112) * inv);
            sb = Math.min(255, (sb * sa + ring * 56) * inv);
            sa = na;
          }
        }
        if (cov > 0) {
          const z = Math.sqrt(Math.max(0, 1 - d2));
          // The spin axis lies across the screen (tilted a little), so the visible
          // cap is near the equator and the ground flows slowly toward the horizon.
          const ax = ux * Math.cos(tilt) - uy * Math.sin(tilt);
          const ay = ux * Math.sin(tilt) + uy * Math.cos(tilt);
          const lat = Math.asin(Math.max(-1, Math.min(1, ax)));
          const lon = Math.atan2(ay, z) - spin;
          let tu = (lon / (Math.PI / 2)) % 1;
          if (tu < 0) tu += 1;
          const tv = Math.min(0.999, Math.max(0, (lat / LAT) * 0.5 + 0.5));
          const ti = Math.floor(tv * TH) * TW + Math.floor(tu * TW);
          const ci = Math.floor(tv * TH) * TW + Math.floor((((tu + t * 0.0009) % 1) + 1) % 1 * TW);
          const light = Math.max(0, ux * lx + uy * ly + z * lz);
          const alb = this.albedo[ti];
          const cl = this.cloud[ci];
          // Lit rock: cold grey-blue, very dim.
          const lit = light * (0.32 + alb * 0.6);
          r = lit * 120;
          g = lit * 132;
          b = lit * 150;
          // Ash cloud: pale where lit, dark where not; it smothers the glow beneath.
          const cover = Math.min(1, cl * 0.9);
          r = r * (1 - cover) + cover * (light * 150 + 6);
          g = g * (1 - cover) + cover * (light * 155 + 6);
          b = b * (1 - cover) + cover * (light * 165 + 8);
          // Embers, glowing through on the night side too.
          const e = this.ember[ti] * burn * (1 - cover * 0.75);
          r += e * 230;
          g += e * 84;
          b += e * 26;
          // Rim: haze thickens toward the limb.
          const rim = (1 - z) ** 3;
          r += rim * 95;
          g += rim * 80;
          b += rim * 78;
          // Blend over space by coverage.
          r = r * cov + sr * (1 - cov);
          g = g * cov + sg * (1 - cov);
          b = b * cov + sb * (1 - cov);
          a = 255 * (cov + sa * (1 - cov));
        } else {
          r = sr;
          g = sg;
          b = sb;
          a = sa * 255;
        }
        d[i] = Math.min(255, r);
        d[i + 1] = Math.min(255, g);
        d[i + 2] = Math.min(255, b);
        d[i + 3] = a * k;
      }
    }
    const ctx = this.ctx;
    ctx.putImageData(img, 0, 0);
    // Debris falling from the Severance toward the planet: faint burning streaks.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let j = 0; j < 14; j++) {
      const ph = (t * (0.008 + (j % 5) * 0.002) + j * 0.137) % 1;
      const sx = dx0 - dr * 0.5 + ((j * 53) % 17) * dr * 0.06;
      const sy = dy0 + dr * 0.8;
      const ex = sx - W * (0.12 + (j % 3) * 0.05);
      const ey = sy + H * (0.16 + (j % 4) * 0.03);
      const px = sx + (ex - sx) * ph;
      const py = sy + (ey - sy) * ph;
      const len = 0.06;
      const qx = sx + (ex - sx) * Math.max(0, ph - len);
      const qy = sy + (ey - sy) * Math.max(0, ph - len);
      const fade = Math.sin(ph * Math.PI) * 0.55 * k * (0.5 + doomLift * 0.5);
      ctx.strokeStyle = `rgba(255, 150, 80, ${fade})`;
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(qx, qy);
      ctx.lineTo(px, py);
      ctx.stroke();
    }
    ctx.restore();
  }
}
