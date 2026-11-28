// Brings a still painting to life without touching the painting itself. A
// transparent canvas sits exactly over the scene image (same box, same slow
// drift) and adds light on top of it:
//
//   - embers: every warm, bright pixel of the painting (lava, lamps, candles)
//     is lifted into a mask once; it then breathes on a slow cycle, and a
//     moving noise field sends pulses travelling along it, so a rift seems to
//     flow and lamps seem to gutter;
//   - smoke: pale ash drifts across the painting (inside the window, when the
//     painting has one);
//   - a sun or light source on the horizon swells and turns its rays;
//   - consoles: the bright screen pixels in the foreground flicker gently and
//     a scan line sweeps down them.
//
// Nothing flashes: every change takes a second or more, the flicker is a small
// dip in brightness, and with reduced motion it draws one still frame.

import { cloud } from './sky.ts';
import { TurningPlanet, type SphereSpec } from './turning-planet.ts';

interface LiveConfig {
  /** Window region in image fractions [x0, y0, x1, y1]; smoke stays inside it. */
  window?: [number, number, number, number];
  /** A light source on the horizon, in image fractions, with a size (fraction of width). */
  sun?: [number, number, number];
  /** Console screens below this image fraction flicker and scan. */
  consoles?: number;
  /** How strongly the embers glow (1 is normal). */
  ember?: number;
  /** A planet in the painting that should turn (see turning-planet.ts). */
  sphere?: SphereSpec;
  /** Stars in the window twinkle. */
  stars?: boolean;
  /** Canvas resolution per CSS pixel (default 0.5; the turning planet needs more). */
  scale?: number;
  /** No ash in this painting. */
  noSmoke?: boolean;
}

const CONFIG: Record<string, LiveConfig> = {
  'violet-window-bg': {
    window: [0.03, 0.07, 0.97, 0.76],
    consoles: 0.8,
    ember: 1.3,
    stars: true,
    scale: 1.5,
    noSmoke: true,
    sphere: {
      ref: 1672,
      res: 0.7,
      cx: 1198,
      cy: 568,
      a: 534,
      b: 401,
      angle: 167,
      box: [640, 140, 1612, 716],
      // Inside the window: above the sill, left of the right-hand frame and its lower chamfer.
      visible: (x, y) => y <= 708 && x <= 1606 && (x < 1445 || y <= 603 + (1608 - x) * 0.62),
    },
  },
  'window-bg': {
    window: [0.07, 0.03, 0.97, 0.73],
    sun: [0.905, 0.3, 0.09],
    consoles: 0.74,
    ember: 1.25,
  },
  'terminal-bg': { window: [0.1, 0.0, 0.9, 0.55], consoles: 0.6, ember: 1 },
  'exterior-bg': { ember: 1 },
  'ritual-bg': { ember: 1.1 },
  'archive-observatory': { ember: 1 },
};

const MW = 480;

let noiseTex: HTMLCanvasElement | null = null;
let smokeTex: HTMLCanvasElement | null = null;

export class LiveScene {
  readonly canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private cfg: LiveConfig;
  private ember: HTMLCanvasElement | null = null;
  private consoles: HTMLCanvasElement | null = null;
  private flow: HTMLCanvasElement;
  private scan: HTMLCanvasElement;
  private iw = 1;
  private ih = 1;
  private fx = 0.5;
  private fy = 0.25;
  private flicker = 1;
  private planet: TurningPlanet | null = null;
  private planetAt = -1;
  private planetFlow: HTMLCanvasElement | null = null;
  private stars: { x: number; y: number; w: number; p: number; s: number }[] = [];

  static supports(id: string) {
    return id in CONFIG;
  }

  constructor(
    private img: HTMLImageElement,
    id: string,
    focus?: string,
  ) {
    this.cfg = CONFIG[id] ?? {};
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'scene__img scene__live';
    this.canvas.setAttribute('aria-hidden', 'true');
    this.ctx = this.canvas.getContext('2d')!;
    this.flow = document.createElement('canvas');
    this.scan = document.createElement('canvas');
    const m = /(-?[\d.]+)%\s+(-?[\d.]+)%/.exec(focus ?? '');
    if (m) {
      this.fx = Number(m[1]) / 100;
      this.fy = Number(m[2]) / 100;
    }
    noiseTex ??= cloud(41, [255, 255, 255]);
    smokeTex ??= cloud(42, [150, 148, 150]);
    if (img.complete && img.naturalWidth) this.analyse();
    else img.addEventListener('load', () => this.analyse(), { once: true });
  }

  /** Lift the warm highlights and the console screens out of the painting, once. */
  private analyse() {
    try {
      this.iw = this.img.naturalWidth;
      this.ih = this.img.naturalHeight;
      if (this.cfg.sphere) {
        this.planet = new TurningPlanet(this.img, this.cfg.sphere);
        this.planetFlow = document.createElement('canvas');
        this.planetFlow.width = Math.ceil(this.planet.w / 2);
        this.planetFlow.height = Math.ceil(this.planet.h / 2);
      }
      const toN = this.iw / MW;
      const MH = Math.round((MW * this.ih) / this.iw);
      const c = document.createElement('canvas');
      c.width = MW;
      c.height = MH;
      const g = c.getContext('2d', { willReadFrequently: true })!;
      g.drawImage(this.img, 0, 0, MW, MH);
      const src = g.getImageData(0, 0, MW, MH);
      const em = g.createImageData(MW, MH);
      const co = g.createImageData(MW, MH);
      const cy = (this.cfg.consoles ?? 2) * MH;
      for (let y = 0; y < MH; y++) {
        for (let x = 0; x < MW; x++) {
          const i = (y * MW + x) * 4;
          const r = src.data[i];
          const gg = src.data[i + 1];
          const b = src.data[i + 2];
          const warm = Math.max(0, Math.min(1, (r - 120) / 110)) * Math.max(0, Math.min(1, (r - b - 50) / 90));
          if (warm > 0.02 && !this.planet?.covers(x * toN * this.planet.res, y * toN * this.planet.res)) {
            em.data[i] = Math.min(255, r * 1.1 + 10);
            em.data[i + 1] = Math.min(255, gg * 0.95);
            em.data[i + 2] = b * 0.6;
            em.data[i + 3] = warm * 255;
          }
          if (y > cy) {
            const lum = r * 0.3 + gg * 0.59 + b * 0.11;
            const v = Math.max(0, Math.min(1, (lum - 70) / 90));
            if (v > 0.02) {
              co.data[i] = r;
              co.data[i + 1] = gg;
              co.data[i + 2] = b;
              co.data[i + 3] = v * 255;
            }
          }
        }
      }
      // Stars in the window, away from the planet: the brightest small points.
      const win = this.cfg.window;
      if (this.cfg.stars && win) {
        const L = (xx: number, yy: number) => {
          const k = (yy * MW + xx) * 4;
          return src.data[k] * 0.3 + src.data[k + 1] * 0.59 + src.data[k + 2] * 0.11;
        };
        const cand: { x: number; y: number; v: number }[] = [];
        for (let y = Math.ceil(win[1] * MH) + 2; y < win[3] * MH - 2; y++) {
          for (let x = Math.ceil(win[0] * MW) + 2; x < win[2] * MW - 2; x++) {
            const v = L(x, y);
            if (v < 70 || this.planet?.covers(x * toN * this.planet.res, y * toN * this.planet.res)) continue;
            // Stars sit on dark sky: skip highlights on the planet's rim or the window frame.
            if ((L(x - 2, y - 2) + L(x + 2, y - 2) + L(x - 2, y + 2) + L(x + 2, y + 2)) / 4 > 42) continue;
            if (v > L(x - 1, y) && v > L(x + 1, y) && v > L(x, y - 1) && v > L(x, y + 1) && v - (L(x - 2, y) + L(x + 2, y)) / 2 > 18) cand.push({ x, y, v });
          }
        }
        cand.sort((p, q) => q.v - p.v);
        this.stars = cand.slice(0, 70).map((c, i) => ({
          x: c.x / MW,
          y: c.y / MH,
          w: 0.4 + ((i * 37) % 11) / 9,
          p: i * 1.7,
          s: 0.6 + c.v / 255,
        }));
      }
      this.ember = document.createElement('canvas');
      this.ember.width = MW;
      this.ember.height = MH;
      this.ember.getContext('2d')!.putImageData(em, 0, 0);
      if (this.cfg.consoles) {
        this.consoles = document.createElement('canvas');
        this.consoles.width = MW;
        this.consoles.height = MH;
        this.consoles.getContext('2d')!.putImageData(co, 0, 0);
      }
      this.flow.width = this.scan.width = MW;
      this.flow.height = this.scan.height = MH;
    } catch {
      this.ember = null; // a tainted or failed image: the painting simply stays still
    }
  }

  /** Where the painting lands inside the canvas (object-fit: cover with the focus point). */
  private cover(W: number, H: number) {
    const s = Math.max(W / this.iw, H / this.ih);
    const dw = this.iw * s;
    const dh = this.ih * s;
    return { x: (W - dw) * this.fx, y: (H - dh) * this.fy, w: dw, h: dh };
  }

  draw(t: number, k: number, still: boolean) {
    const el = this.canvas;
    const sc = Math.min(this.cfg.scale ?? 0.5, window.devicePixelRatio || 1);
    const W = Math.max(1, Math.round(el.clientWidth * sc));
    const H = Math.max(1, Math.round(el.clientHeight * sc));
    if (el.width !== W || el.height !== H) {
      el.width = W;
      el.height = H;
    }
    const ctx = this.ctx;
    ctx.clearRect(0, 0, W, H);
    if (!this.ember || k <= 0) return;
    const R = this.cover(W, H);
    const breath = still ? 0.5 : 0.5 + 0.5 * Math.sin((t / 5) * Math.PI * 2);
    const e = this.cfg.ember ?? 1;

    // The planet turns: a slow swing about its axis, a few degrees each way.
    const P = this.planet;
    if (P) {
      if (this.planetAt < 0 || (!still && t - this.planetAt > 0.25)) {
        this.planetAt = t;
        P.update(still ? 0 : 0.09 * Math.sin((t / 80) * Math.PI * 2), 1);
      }
      const kx = R.w / this.iw / P.res;
      const px = R.x + P.x * kx;
      const py = R.y + P.y * kx;
      const pw = P.w * kx;
      const ph = P.h * kx;
      ctx.drawImage(P.canvas, px, py, pw, ph);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(1, (0.2 + 0.35 * breath) * e * k);
      ctx.drawImage(P.ember, px, py, pw, ph);
      const pf = this.planetFlow!;
      const g2 = pf.getContext('2d')!;
      g2.globalCompositeOperation = 'source-over';
      g2.clearRect(0, 0, pf.width, pf.height);
      g2.drawImage(P.ember, 0, 0, pf.width, pf.height);
      g2.globalCompositeOperation = 'destination-in';
      const nsz = pf.width * 0.6;
      for (const [vx, vy, scl] of [
        [-30, 11, 1],
        [21, -16, 0.6],
      ] as const) {
        const size = nsz * scl;
        const ox = (t * vx) % size;
        const oy = (t * vy) % size;
        for (let gx = ox - size; gx < pf.width; gx += size) for (let gy = oy - size; gy < pf.height; gy += size) g2.drawImage(noiseTex!, gx, gy, size, size);
      }
      ctx.globalAlpha = Math.min(1, 1.15 * e * k);
      ctx.drawImage(pf, px, py, pw, ph);
      ctx.restore();
    }

    // Stars twinkle, slowly.
    if (this.stars.length) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const rr = Math.max(1, R.w / 900);
      for (const st of this.stars) {
        const tw = still ? 0.5 : (0.5 + 0.5 * Math.sin(t * st.w + st.p)) ** 3;
        const sx = R.x + st.x * R.w;
        const sy = R.y + st.y * R.h;
        const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, rr * 3 * st.s);
        g.addColorStop(0, `rgba(235, 225, 255, ${0.75 * tw * k})`);
        g.addColorStop(1, 'rgba(235, 225, 255, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(sx - rr * 3, sy - rr * 3, rr * 6, rr * 6);
      }
      ctx.restore();
    }

    // Embers: a steady breath, plus pulses travelling through a moving noise field.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.min(1, (0.18 + 0.32 * breath) * e * k);
    ctx.drawImage(this.ember, R.x, R.y, R.w, R.h);
    const f = this.flow.getContext('2d')!;
    f.globalCompositeOperation = 'source-over';
    f.clearRect(0, 0, this.flow.width, this.flow.height);
    f.drawImage(this.ember, 0, 0);
    f.globalCompositeOperation = 'destination-in';
    const n = noiseTex!;
    const ns = this.flow.width * 0.9;
    // Two noise fields sliding against each other: pulses run along the rift and lamps gutter.
    for (const [vx, vy, sc] of [
      [-24, 9, 1],
      [17, -13, 0.6],
    ] as const) {
      const size = ns * sc;
      const ox = (t * vx) % size;
      const oy = (t * vy) % size;
      for (let gx = ox - size; gx < this.flow.width; gx += size) for (let gy = oy - size; gy < this.flow.height; gy += size) f.drawImage(n, gx, gy, size, size);
    }
    ctx.globalAlpha = Math.min(1, 1.1 * e * k);
    ctx.drawImage(this.flow, R.x, R.y, R.w, R.h);
    ctx.restore();

    // Smoke and ash drifting across the view.
    const win = this.cfg.window;
    if (!this.cfg.noSmoke) {
      ctx.save();
      if (win) {
        ctx.beginPath();
        ctx.rect(R.x + win[0] * R.w, R.y + win[1] * R.h, (win[2] - win[0]) * R.w, (win[3] - win[1]) * R.h);
        ctx.clip();
      }
      ctx.globalCompositeOperation = 'screen';
      const sm = smokeTex!;
      for (let j = 0; j < 2; j++) {
        const size = R.w * (0.9 + j * 0.4);
        // Ash rolls steadily across the view and wraps around.
        const span = R.w + size;
        const sx = R.x - size + ((t * R.w * (0.012 + j * 0.008) + j * span * 0.5) % span);
        const sy = R.y + R.h * (win ? (win[1] + win[3]) / 2 : 0.4) - size / 2 + Math.sin(t * 0.017 + j) * R.h * 0.04;
        ctx.globalAlpha = (0.2 + 0.08 * Math.sin(t * 0.09 + j * 3)) * k;
        ctx.drawImage(sm, sx, sy, size, size);
      }
      ctx.restore();
    }

    // A light rising on the horizon: it swells, and its rays turn.
    const sun = this.cfg.sun;
    if (sun) {
      const sx = R.x + sun[0] * R.w;
      const sy = R.y + sun[1] * R.h;
      const sr = sun[2] * R.w * (0.9 + 0.15 * breath);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr);
      g.addColorStop(0, `rgba(255, 240, 210, ${0.55 * k})`);
      g.addColorStop(0.25, `rgba(255, 190, 120, ${0.22 * k})`);
      g.addColorStop(1, 'rgba(255, 160, 90, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
      ctx.translate(sx, sy);
      ctx.rotate(still ? 0 : t * 0.02);
      for (let r = 0; r < 6; r++) {
        ctx.rotate(Math.PI / 3);
        const len = sr * (2.2 + 0.6 * Math.sin(t * 0.3 + r));
        const lg = ctx.createLinearGradient(0, 0, len, 0);
        lg.addColorStop(0, `rgba(255, 220, 170, ${0.16 * k})`);
        lg.addColorStop(1, 'rgba(255, 220, 170, 0)');
        ctx.fillStyle = lg;
        ctx.fillRect(0, -sr * 0.025, len, sr * 0.05);
      }
      // A long horizontal flare along the limb.
      const fl = ctx.createLinearGradient(-sr * 5, 0, sr * 5, 0);
      fl.addColorStop(0, 'rgba(255, 200, 150, 0)');
      fl.addColorStop(0.5, `rgba(255, 210, 160, ${0.12 * k * (0.7 + 0.3 * breath)})`);
      fl.addColorStop(1, 'rgba(255, 200, 150, 0)');
      ctx.rotate(-(still ? 0 : t * 0.02) - Math.PI * 2);
      ctx.fillStyle = fl;
      ctx.fillRect(-sr * 5, -sr * 0.04, sr * 10, sr * 0.08);
      ctx.restore();
    }

    // Console screens: a slight unsteady flicker and a scan line sweeping down.
    if (this.consoles) {
      if (!still) {
        // A gentle random walk, now and then dipping: never a flash.
        this.flicker += (0.85 + Math.random() * 0.3 - this.flicker) * 0.25;
        if (Math.random() < 0.01) this.flicker *= 0.75;
      }
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(1, 0.32 * this.flicker * k);
      ctx.drawImage(this.consoles, R.x, R.y, R.w, R.h);
      const sc = this.scan.getContext('2d')!;
      const SH = this.scan.height;
      sc.globalCompositeOperation = 'source-over';
      sc.clearRect(0, 0, this.scan.width, SH);
      sc.drawImage(this.consoles, 0, 0);
      sc.globalCompositeOperation = 'source-in';
      const top = (this.cfg.consoles ?? 0.7) * SH;
      const by = top + ((t * 0.12) % 1) * (SH - top);
      const band = sc.createLinearGradient(0, by - 10, 0, by + 10);
      band.addColorStop(0, 'rgba(255, 220, 170, 0)');
      band.addColorStop(0.5, 'rgba(255, 220, 170, 1)');
      band.addColorStop(1, 'rgba(255, 220, 170, 0)');
      sc.fillStyle = band;
      sc.fillRect(0, by - 10, this.scan.width, 20);
      ctx.globalAlpha = (still ? 0 : 0.5) * k;
      ctx.drawImage(this.scan, R.x, R.y, R.w, R.h);
      ctx.restore();
    }
  }
}
