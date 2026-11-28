// The world behind the glass: a slow canvas drawn under the interface.
//
// Layers, back to front: a deep-sky photograph painted once at startup
// (sky.ts: Milky Way, real star colours, narrowband nebulae, galaxies) and
// turned slowly by CSS; on this canvas, loud kaleidoscopic colour rendered tiny
// and blown up so it is only ever fog; a grey veil drifting over it; drifting
// emission gas; a distant solar system; a low red core behind the Constant;
// the Constant itself, broken rings turning against each other; black
// tendrils from the screen edges; dust; static; a breathing vignette; and
// warning light while containment is unstable. Every so often (never during a
// puzzle) the rings swing into line toward your last touch and the core
// brightens, and at higher Assimilation figures stand at the edge of the static.
//
// Rules it keeps: nothing here sits over the puzzle board (the board is an
// opaque panel above this canvas); nothing flashes (all changes take seconds);
// with reduced motion it draws one still frame; it stops when the tab is
// hidden. Final background artwork (terminal-bg) is drawn over the sky when the
// manifest says it has arrived.

import { artImage } from '../assets/manifest.ts';
import { renderSky } from './sky.ts';

/** Resolution of the psychedelic layer: tiny on purpose, it is drawn many times larger. */
const PSY = 72;

const PLANETS: { r: number; size: number; c: [number, number, number]; phase: number; ring?: boolean }[] = [
  { r: 0.22, size: 0.006, c: [190, 175, 160], phase: 0.4 },
  { r: 0.34, size: 0.009, c: [210, 180, 140], phase: 2.1 },
  { r: 0.48, size: 0.01, c: [150, 160, 175], phase: 4.0 },
  { r: 0.64, size: 0.008, c: [190, 130, 100], phase: 1.2 },
  { r: 0.86, size: 0.019, c: [205, 180, 145], phase: 5.3, ring: true },
  { r: 1.1, size: 0.014, c: [150, 165, 165], phase: 3.1 },
];

function hsv(h: number, s: number, v: number): [number, number, number] {
  const i = Math.floor(h * 6);
  const f = h * 6 - i;
  const p = v * (1 - s);
  const q = v * (1 - f * s);
  const u = v * (1 - (1 - f) * s);
  const [r, g, b] = [[v, u, p], [q, v, p], [p, v, u], [p, q, v], [u, p, v], [v, p, q]][((i % 6) + 6) % 6];
  return [r * 255, g * 255, b * 255];
}

export interface AtmosphereState {
  /** 0 stable … 1 at the grace deadline. */
  severity: number;
  /** Assimilation stage 0..5. */
  stage: number;
  /** 'full' | 'subdued' | 'minimal' from settings. */
  intensity: number;
  reducedMotion: boolean;
  /** A puzzle is on screen: keep the world quiet. */
  focus: boolean;
  lapsed: boolean;
}

interface Tendril {
  /** Root on the screen edge, as a fraction of width/height. */
  x: number;
  y: number;
  /** Direction it reaches, in radians. */
  dir: number;
  len: number;
  width: number;
  phase: number;
  speed: number;
}

interface Mote {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
}

export class Atmosphere {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private noise: HTMLCanvasElement;
  private state: AtmosphereState;
  private raf = 0;
  private last = 0;
  private t = 0;
  private motes: Mote[] = [];
  private gaze = { x: 0.5, y: 0.35, tx: 0.5, ty: 0.35 };
  private attention = { level: 0, target: 0, nextAt: 12 + Math.random() * 10 };
  private figure = { level: 0, x: 0.1, nextAt: 60 + Math.random() * 60, side: 0 };
  private scene: HTMLElement;
  private sceneId = '';
  /** 0..1: how much a painted scene covers the sky, so the far layers can step back. */
  private cover = 0;
  private scale = 0.6;
  private clouds: HTMLCanvasElement[] = [];
  private fog: HTMLCanvasElement | null = null;
  private sky: HTMLCanvasElement | null = null;
  private psy = document.createElement('canvas');
  private psyMid = document.createElement('canvas');
  private psyImg: ImageData | null = null;
  private tendrils: Tendril[] = [];
  /** How far the tendrils have reached in, 0..1; they withdraw during a puzzle. */
  private reach = 0;
  /** Pointer position for parallax, -1..1, eased. */
  private sway = { x: 0, y: 0, tx: 0, ty: 0 };

  constructor(host: HTMLElement, state: AtmosphereState) {
    this.state = state;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'atmosphere';
    this.canvas.setAttribute('aria-hidden', 'true');
    host.prepend(this.canvas);
    this.ctx = this.canvas.getContext('2d')!;
    this.psy.width = this.psy.height = PSY;
    this.psyMid.width = this.psyMid.height = PSY * 2;
    this.psyImg = this.psy.getContext('2d')!.createImageData(PSY, PSY);
    // Paint the sky after first render so the interface appears at once.
    setTimeout(() => this.paintSky(host), 30);
    this.noise = document.createElement('canvas');
    this.noise.width = 128;
    this.noise.height = 128;
    for (let k = 0; k < 70; k++) this.motes.push(this.mote(true));
    // Drifting gas in the artwork's colours: lamp amber, stone grey, and one
    // crimson that only really shows when containment is unstable. A grey fog
    // veil keeps everything behind it distant.
    this.clouds = [
      cloud(1, [120, 18, 26]),
      cloud(2, [110, 72, 34]),
      cloud(3, [64, 62, 60]),
    ];
    this.fog = cloud(4, [22, 20, 20]);
    this.tendrils = makeTendrils();
    this.scene = document.createElement('div');
    this.scene.className = 'scene';
    this.scene.setAttribute('aria-hidden', 'true');
    host.prepend(this.scene); // under the canvas, over the sky
    window.addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => (document.hidden ? this.stop() : this.start()));
    const look = (e: PointerEvent) => {
      this.gaze.tx = e.clientX / window.innerWidth;
      this.gaze.ty = e.clientY / window.innerHeight;
      this.sway.tx = this.gaze.tx * 2 - 1;
      this.sway.ty = this.gaze.ty * 2 - 1;
    };
    window.addEventListener('pointerdown', look);
    window.addEventListener('pointermove', look, { passive: true });
    this.resize();
    this.start();
  }

  set(next: Partial<AtmosphereState>) {
    const motionChanged = next.reducedMotion !== undefined && next.reducedMotion !== this.state.reducedMotion;
    this.state = { ...this.state, ...next };
    this.applySkyStyle();
    if (motionChanged) {
      this.stop();
      this.start();
    }
    if (this.state.reducedMotion) this.frame(0);
  }

  private mote(anywhere: boolean): Mote {
    return {
      x: Math.random(),
      y: anywhere ? Math.random() : -0.02,
      z: 0.2 + Math.random() * 0.8,
      vx: (Math.random() - 0.5) * 0.004,
      vy: 0.002 + Math.random() * 0.006,
    };
  }

  private resize() {
    const w = Math.max(1, Math.round(window.innerWidth * this.scale));
    const h = Math.max(1, Math.round(window.innerHeight * this.scale));
    this.canvas.width = w;
    this.canvas.height = h;
    this.frame(0);
  }

  private start() {
    if (this.raf || document.hidden) return;
    if (this.state.reducedMotion) {
      this.frame(0);
      return;
    }
    this.last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - this.last) / 1000);
      // About 24 frames a second is plenty for something this slow.
      if (dt >= 1 / 24) {
        this.last = now;
        this.frame(dt);
      }
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  private stop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  private refreshNoise(amount: number) {
    const n = this.noise.getContext('2d')!;
    const img = n.createImageData(128, 128);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const v = Math.random() * 255;
      d[i] = v;
      d[i + 1] = v * 0.96;
      d[i + 2] = v * 0.92;
      d[i + 3] = Math.random() < amount ? 255 : 0;
    }
    n.putImageData(img, 0, 0);
  }

  private frame(dt: number) {
    const { ctx } = this;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const s = this.state;
    const k = s.intensity; // 0..1
    this.t += dt;
    const t = this.t;

    // The sky is its own canvas underneath; this one starts clear each frame.
    ctx.clearRect(0, 0, W, H);
    if (k <= 0) return;
    // During a puzzle the world is still there, but quieter.
    const kq = k * (s.focus ? 0.55 : 1);
    if (dt) {
      this.sway.x += (this.sway.tx - this.sway.x) * Math.min(1, dt * 0.4);
      this.sway.y += (this.sway.ty - this.sway.y) * Math.min(1, dt * 0.4);
    }
    // Far back: loud colour, then fog over it, then drifting emission gas.
    const far = kq * (1 - this.cover * 0.55);
    this.drawPsyche(W, H, t, far, s.stage, s.severity);
    this.drawFog(W, H, t, k);
    this.drawNebula(W, H, t, far, s.severity, s.stage);
    this.drawSolarSystem(W, H, t, kq * (1 - this.cover * 0.75));

    // Attention events: the rings align and something looks out.
    if (!s.reducedMotion && dt) {
      const a = this.attention;
      if (t > a.nextAt && !s.focus && a.target === 0) {
        a.target = 1;
        a.nextAt = t + 7 + Math.random() * 3; // hold, then release
      } else if (a.target === 1 && t > a.nextAt) {
        a.target = 0;
        a.nextAt = t + Math.max(25, 80 - s.stage * 10 - s.severity * 30) + Math.random() * 40;
      }
      if (s.focus) a.target = 0;
      a.level += (a.target - a.level) * Math.min(1, dt * 0.45);
      this.gaze.x += (this.gaze.tx - this.gaze.x) * Math.min(1, dt * 0.25);
      this.gaze.y += (this.gaze.ty - this.gaze.y) * Math.min(1, dt * 0.25);
    }
    const att = this.attention.level;

    // The Constant: broken concentric rings.
    const cx = W * 0.5;
    const cy = H * 0.21;
    const R = Math.min(W, H) * 0.62;
    const rings = 7;
    const baseAlpha = (0.11 + s.stage * 0.018 + s.severity * 0.05) * k;
    // A low red core behind the Constant, breathing.
    const coreBreath = s.reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin((t / 7) * Math.PI * 2);
    const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 0.75);
    core.addColorStop(0, `rgba(150, 16, 26, ${(0.2 + att * 0.2 + s.severity * 0.15 + coreBreath * 0.06) * kq})`);
    core.addColorStop(0.5, `rgba(90, 10, 40, ${(0.08 + att * 0.08) * kq})`);
    core.addColorStop(1, 'rgba(60, 0, 30, 0)');
    ctx.fillStyle = core;
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.lineCap = 'butt';
    ctx.shadowColor = 'rgba(212, 42, 50, 0.7)';
    ctx.shadowBlur = this.scale * 2 * (4 + s.stage * 1.5 + att * 6);
    for (let i = 0; i < rings; i++) {
      const rr = R * (0.18 + (i / rings) * 0.95);
      const dir = i % 2 ? 1 : -1;
      const speed = (0.008 + i * 0.003) * dir;
      // During attention the gaps swing into line, pointing at the gaze.
      const aim = Math.atan2(this.gaze.y * H - cy, this.gaze.x * W - cx);
      const free = t * speed + i * 1.7;
      const ang = free * (1 - att) + aim * att;
      const gap = 0.35 + (i % 3) * 0.18;
      ctx.strokeStyle = `rgba(214, 204, 186, ${baseAlpha * (1 - i * 0.07) + att * 0.05 * k})`;
      ctx.lineWidth = Math.max(1, (1.2 + (i % 2) * 1.6) * this.scale * 2);
      ctx.beginPath();
      ctx.arc(cx, cy, rr, ang + gap / 2, ang + Math.PI * 2 - gap / 2);
      ctx.stroke();
      // Tick marks: the Constant counts.
      const ticks = 9 + i * 4;
      ctx.lineWidth = Math.max(1, this.scale * 1.5);
      ctx.beginPath();
      for (let m = 0; m < ticks; m++) {
        const ta = ang + gap / 2 + (m / ticks) * (Math.PI * 2 - gap);
        const len = m % 9 === 0 ? 10 : 4;
        ctx.moveTo(cx + Math.cos(ta) * rr, cy + Math.sin(ta) * rr);
        ctx.lineTo(cx + Math.cos(ta) * (rr - len * this.scale * 2), cy + Math.sin(ta) * (rr - len * this.scale * 2));
      }
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
    ctx.restore();

    // Tendrils reach in from the edges; they withdraw while you play.
    if (dt) {
      const want = s.focus ? 0.1 : Math.min(1, 0.3 + s.stage * 0.1 + s.severity * 0.3 + att * 0.15);
      this.reach += (want - this.reach) * Math.min(1, dt * 0.08);
    } else if (!this.reach) this.reach = s.focus ? 0.1 : 0.3 + s.stage * 0.1;
    this.drawTendrils(W, H, t, kq);

    // Dust.
    ctx.fillStyle = `rgba(220, 210, 190, ${0.22 * k})`;
    for (const m of this.motes) {
      if (dt) {
        m.x += m.vx * dt * m.z;
        m.y += m.vy * dt * m.z;
        if (m.y > 1.02 || m.x < -0.02 || m.x > 1.02) Object.assign(m, this.mote(false));
      }
      const sz = Math.max(1, m.z * 2.2 * this.scale * 2);
      ctx.globalAlpha = 0.25 + m.z * 0.6;
      ctx.fillRect(m.x * W, m.y * H, sz, sz);
    }
    ctx.globalAlpha = 1;

    // Figures at the edge of the static (stage 2 and up, never during a puzzle).
    if (s.stage >= 2 && !s.reducedMotion && dt) {
      const f = this.figure;
      if (t > f.nextAt && f.level < 0.01 && !s.focus) {
        f.side = Math.random() < 0.5 ? 0 : 1;
        f.x = f.side ? 0.82 + Math.random() * 0.12 : 0.05 + Math.random() * 0.12;
        f.nextAt = t + 6 + Math.random() * 4;
        f.level = 0.011;
      }
      const target = t < f.nextAt && f.level > 0.01 && !s.focus ? 1 : 0;
      f.level += (target - f.level) * Math.min(1, dt * 0.35);
      if (target === 0 && f.level < 0.01 && t >= f.nextAt) f.nextAt = t + Math.max(40, 140 - s.stage * 18) + Math.random() * 60;
      if (f.level > 0.01) this.drawFigure(f.x * W, H * 0.98, H * (0.42 + s.stage * 0.02), f.level * 0.55 * k);
    }

    // Static.
    const staticAmt = (0.05 + s.severity * 0.22 + (s.lapsed ? 0.06 : 0) + att * 0.05) * k;
    if (dt || s.reducedMotion) {
      this.refreshNoise(0.5);
      ctx.globalAlpha = staticAmt * 0.35;
      ctx.globalCompositeOperation = 'lighter';
      const pat = ctx.createPattern(this.noise, 'repeat');
      if (pat) {
        ctx.fillStyle = pat;
        ctx.save();
        ctx.translate(Math.random() * 128, Math.random() * 128);
        ctx.fillRect(-128, -128, W + 256, H + 256);
        ctx.restore();
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    }
    // Rolling interference band.
    if (!s.reducedMotion) {
      const by = ((t * 0.045) % 1.3) * H - H * 0.15;
      const band = ctx.createLinearGradient(0, by - H * 0.08, 0, by + H * 0.08);
      band.addColorStop(0, 'rgba(255,255,255,0)');
      band.addColorStop(0.5, `rgba(255,255,255,${0.025 * k + s.severity * 0.03})`);
      band.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = band;
      ctx.fillRect(0, by - H * 0.08, W, H * 0.16);
    }

    // A vignette that tightens with a slow pulse, like something breathing in the walls.
    {
      const ph = ((t / (4.2 - s.severity * 1.4)) % 1);
      const beat = s.reducedMotion ? 0 : Math.exp(-(((ph - 0.05) / 0.06) ** 2)) + 0.6 * Math.exp(-(((ph - 0.2) / 0.06) ** 2));
      const v = ctx.createRadialGradient(W * 0.5, H * 0.42, Math.min(W, H) * (0.42 - beat * 0.04), W * 0.5, H * 0.45, Math.max(W, H) * 0.78);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, `rgba(${Math.round(12 + s.severity * 30)}, 0, 2, ${(0.42 + beat * 0.1) * Math.max(0.5, k)})`);
      ctx.fillStyle = v;
      ctx.fillRect(0, 0, W, H);
    }

    // Warning light: a slow crimson breath from above while unstable.
    if (s.severity > 0 || s.lapsed) {
      const breath = s.reducedMotion ? 0.6 : 0.5 + 0.5 * Math.sin((t / 7) * Math.PI * 2);
      const level = (s.lapsed ? 0.18 : 0.12 + s.severity * 0.3) * (0.55 + 0.45 * breath) * Math.max(0.4, k);
      const w = ctx.createRadialGradient(W * 0.5, -H * 0.1, 0, W * 0.5, -H * 0.1, H * 0.8);
      w.addColorStop(0, `rgba(170, 18, 24, ${level})`);
      w.addColorStop(1, 'rgba(170, 18, 24, 0)');
      ctx.fillStyle = w;
      ctx.fillRect(0, 0, W, H);
    }
  }

  /** Cross-fade to a painted scene from the asset manifest (or none). */
  setScene(id: string | null, opacity = 0.7) {
    this.scene.style.setProperty('--scene-opacity', String(opacity));
    this.cover = id ? opacity : 0;
    if ((id ?? '') === this.sceneId) return;
    this.sceneId = id ?? '';
    const old = [...this.scene.children] as HTMLElement[];
    for (const o of old) {
      o.classList.remove('scene__img--on');
      setTimeout(() => o.remove(), 2000);
    }
    if (!id) return;
    const img = artImage(id, 'scene__img', '100vw');
    if (!img) {
      this.cover = 0;
      return;
    }
    img.loading = 'eager';
    img.alt = '';
    const show = () => requestAnimationFrame(() => img.classList.add('scene__img--on'));
    img.addEventListener('load', show, { once: true });
    this.scene.append(img);
    if (img.complete) show();
  }

  private paintSky(host: HTMLElement) {
    const side = Math.hypot(window.innerWidth, window.innerHeight) * 1.04;
    const ratio = Math.min(2, Math.max(1, window.devicePixelRatio || 1) * 0.75);
    try {
      const sky = renderSky(side * ratio);
      sky.className = 'atmosphere-sky';
      sky.setAttribute('aria-hidden', 'true');
      sky.style.width = sky.style.height = `${side}px`;
      sky.style.marginLeft = sky.style.marginTop = `${-side / 2}px`;
      // Clipped by a fixed frame so the oversized, turning sky never widens the page.
      const frame = document.createElement('div');
      frame.className = 'atmosphere-sky-frame';
      frame.setAttribute('aria-hidden', 'true');
      frame.append(sky);
      host.prepend(frame);
      this.sky = sky;
      this.applySkyStyle();
      requestAnimationFrame(() => sky.classList.add('atmosphere-sky--on'));
    } catch {
      /* the sky is decoration */
    }
  }

  private applySkyStyle() {
    if (!this.sky) return;
    const s = this.state;
    this.sky.style.setProperty('--sky-opacity', String(s.intensity <= 0 ? 0.35 : 0.45 + s.intensity * 0.55 * (s.focus ? 0.8 : 1)));
    this.sky.classList.toggle('atmosphere-sky--still', s.reducedMotion);
  }

  /** Psychedelic colour, kaleidoscopic and slowly folding, rendered tiny and blown up huge so it is all fog. */
  private drawPsyche(W: number, H: number, t: number, k: number, stage: number, severity: number) {
    const img = this.psyImg;
    if (!img) return;
    const d = img.data;
    const seg = 6;
    for (let y = 0; y < PSY; y++) {
      for (let x = 0; x < PSY; x++) {
        const u = (x / PSY - 0.5) * 2;
        const v = (y / PSY - 0.5) * 2;
        const r = Math.hypot(u, v);
        const a0 = Math.atan2(v, u) / (Math.PI * 2) * seg + t * 0.012;
        const a = Math.abs((a0 - Math.floor(a0)) - 0.5) * (Math.PI * 2 / seg);
        const px = r * Math.cos(a);
        const py = r * Math.sin(a);
        const w1 = Math.sin(px * 3.6 + t * 0.21) + Math.sin(py * 4.4 - t * 0.17) + Math.sin((px + py) * 2.6 + Math.sin(r * 3.2 - t * 0.3) * 1.6);
        const w2 = Math.sin(r * 6.5 - t * 0.45 + w1 * 1.1);
        const hue = (w1 * 0.09 + r * 0.4 + t * 0.018) % 1;
        const light = (0.5 + 0.5 * w2) ** 1.8 * Math.max(0, 1 - r * 0.9) ** 1.1;
        const [R, G, B] = hsv(hue < 0 ? hue + 1 : hue, 0.45, light);
        const i = (y * PSY + x) * 4;
        d[i] = R;
        d[i + 1] = G;
        d[i + 2] = B;
        d[i + 3] = 255;
      }
    }
    this.psy.getContext('2d')!.putImageData(img, 0, 0);
    // Upscale in two soft steps (half-pixel offsets average neighbours) so no blocks show.
    const mid = this.psyMid.getContext('2d')!;
    mid.imageSmoothingEnabled = true;
    mid.clearRect(0, 0, PSY * 2, PSY * 2);
    mid.globalAlpha = 0.5;
    mid.drawImage(this.psy, 0, 0, PSY * 2, PSY * 2);
    mid.globalCompositeOperation = 'lighter';
    mid.globalAlpha = 0.25;
    mid.drawImage(this.psy, 1.5, 0.5, PSY * 2, PSY * 2);
    mid.drawImage(this.psy, -1.5, -0.5, PSY * 2, PSY * 2);
    mid.globalCompositeOperation = 'source-over';
    mid.globalAlpha = 1;
    const ctx = this.ctx;
    const D = Math.max(W, H) * 1.55;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.min(0.3, k * (0.05 + stage * 0.035 + severity * 0.08));
    ctx.translate(W * 0.5 + this.sway.x * W * 0.02, H * 0.3 + this.sway.y * H * 0.02);
    ctx.rotate(t * 0.006);
    ctx.drawImage(this.psyMid, -D / 2, -D / 2, D, D);
    ctx.restore();
  }

  /** A grey veil drifting over the far layers. */
  private drawFog(W: number, H: number, t: number, k: number) {
    if (!this.fog) return;
    const ctx = this.ctx;
    const D = Math.hypot(W, H) * 1.5;
    ctx.save();
    for (let j = 0; j < 2; j++) {
      const dir = j ? 1 : -1;
      ctx.globalAlpha = 0.32 * Math.min(1, k + 0.2);
      ctx.setTransform(1, 0, 0, 1, W / 2 + Math.cos(t * 0.017 * dir + j) * W * 0.15, H * 0.4 + Math.sin(t * 0.013 * dir) * H * 0.08);
      ctx.rotate(t * 0.004 * dir + j * 2);
      ctx.drawImage(this.fog, -D / 2, -D / 2, D, D);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.restore();
  }

  /** A distant star with its planets, seen at an angle, turning far too slowly to notice. */
  private drawSolarSystem(W: number, H: number, t: number, k: number) {
    const ctx = this.ctx;
    const m = Math.min(W, H);
    const sx = W * 0.28 + this.sway.x * W * 0.01;
    const sy = H * 0.7 + this.sway.y * H * 0.01;
    const Rm = m * 0.5;
    const tilt = 0.3;
    const plane = -0.32;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(plane);
    const sun = ctx.createRadialGradient(0, 0, 0, 0, 0, Rm * 0.16);
    sun.addColorStop(0, `rgba(255, 250, 230, ${0.95 * k})`);
    sun.addColorStop(0.12, `rgba(255, 200, 120, ${0.75 * k})`);
    sun.addColorStop(0.4, `rgba(255, 120, 60, ${0.22 * k})`);
    sun.addColorStop(1, 'rgba(255, 90, 40, 0)');
    ctx.fillStyle = sun;
    ctx.fillRect(-Rm * 0.16, -Rm * 0.16, Rm * 0.32, Rm * 0.32);
    ctx.lineWidth = Math.max(0.6, this.scale);
    for (const p of PLANETS) {
      const rr = p.r * Rm;
      ctx.strokeStyle = `rgba(220, 200, 170, ${0.1 * k})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, rr, rr * tilt, 0, 0, Math.PI * 2);
      ctx.stroke();
      const ang = p.phase + t * 0.05 / p.r ** 1.5;
      const px = Math.cos(ang) * rr;
      const py = Math.sin(ang) * rr * tilt;
      const ps = Math.max(1, p.size * m);
      // Lit from the star.
      const lx = -Math.cos(ang) * ps * 0.5;
      const ly = -Math.sin(ang) * ps * 0.5 * tilt;
      const body = ctx.createRadialGradient(px + lx, py + ly, ps * 0.1, px, py, ps);
      body.addColorStop(0, `rgba(${p.c[0]}, ${p.c[1]}, ${p.c[2]}, ${0.95 * k})`);
      body.addColorStop(1, `rgba(${p.c[0] * 0.15}, ${p.c[1] * 0.15}, ${p.c[2] * 0.2}, ${0.9 * k})`);
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.arc(px, py, ps, 0, Math.PI * 2);
      ctx.fill();
      if (p.ring) {
        ctx.strokeStyle = `rgba(230, 210, 170, ${0.55 * k})`;
        ctx.lineWidth = Math.max(0.6, ps * 0.22);
        ctx.beginPath();
        ctx.ellipse(px, py, ps * 2.1, ps * 0.55, -0.25, 0, Math.PI * 2);
        ctx.stroke();
        ctx.lineWidth = Math.max(0.6, this.scale);
      }
    }
    ctx.restore();
  }

  /** Each cloud is drawn twice, drifting against itself, so its shapes keep re-forming. */
  private drawNebula(W: number, H: number, t: number, k: number, severity: number, stage: number) {
    const ctx = this.ctx;
    const D = Math.hypot(W, H) * 1.35;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    this.clouds.forEach((c, i) => {
      for (let j = 0; j < 2; j++) {
        const dir = j ? 1 : -1;
        const a = t * (0.011 + i * 0.004) * dir + i * 2.1 + j * 1.3;
        const ox = Math.cos(a) * W * 0.14 + this.sway.x * W * 0.025 * (i + 1);
        const oy = Math.sin(a * 0.8) * H * 0.09 + this.sway.y * H * 0.025 * (i + 1);
        const pulse = 0.7 + 0.3 * Math.sin(t * 0.12 + i * 2 + j * 3);
        const boost = i === 0 ? severity * 0.22 : i === 1 ? stage * 0.03 : 0;
        ctx.globalAlpha = Math.min(1, k * (i === 0 ? 0.06 + boost * 2 : 0.16 + boost) * pulse);
        ctx.setTransform(1, 0, 0, 1, W / 2 + ox, H * 0.38 + oy);
        ctx.rotate(t * 0.005 * dir * (i + 1) + i * 1.9 + j * 2.4);
        ctx.drawImage(c, -D / 2, -D / 2, D, D);
      }
    });
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.restore();
  }

  private drawTendrils(W: number, H: number, t: number, k: number) {
    const ctx = this.ctx;
    const m = Math.min(W, H);
    const N = 22;
    ctx.save();
    ctx.lineCap = 'round';
    for (const T of this.tendrils) {
      const L = T.len * m * this.reach * (0.92 + 0.08 * Math.sin(t * 0.2 + T.phase));
      const pts: [number, number][] = [];
      let x = T.x * W;
      let y = T.y * H;
      let ang = T.dir;
      pts.push([x, y]);
      for (let i = 1; i <= N; i++) {
        const f = i / N;
        ang = T.dir + Math.sin(t * T.speed + T.phase + f * 3.4) * 0.7 * f + Math.sin(t * T.speed * 1.9 + f * 8 + T.phase) * 0.22 * f;
        x += Math.cos(ang) * (L / N);
        y += Math.sin(ang) * (L / N);
        pts.push([x, y]);
      }
      for (let pass = 0; pass < 2; pass++) {
        ctx.strokeStyle = pass ? `rgba(3, 2, 4, ${0.92 * k})` : `rgba(140, 18, 28, ${0.32 * k})`;
        for (let i = 0; i < N; i++) {
          const f = i / N;
          ctx.lineWidth = Math.max(0.6, T.width * m * (1 - f) ** 1.3 + (pass ? 0 : this.scale * 3));
          ctx.beginPath();
          ctx.moveTo(pts[i][0], pts[i][1]);
          ctx.lineTo(pts[i + 1][0], pts[i + 1][1]);
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  /** A tall, thin standing shape: head, shoulders, nothing more. Too tall. */
  private drawFigure(x: number, foot: number, height: number, alpha: number) {
    const c = this.ctx;
    const w = height * 0.16;
    c.save();
    c.fillStyle = `rgba(0, 0, 0, ${alpha})`;
    c.beginPath();
    c.ellipse(x, foot - height, w * 0.34, w * 0.46, 0, 0, Math.PI * 2);
    c.moveTo(x - w * 0.5, foot - height + w * 0.7);
    c.quadraticCurveTo(x, foot - height + w * 0.45, x + w * 0.5, foot - height + w * 0.7);
    c.lineTo(x + w * 0.42, foot);
    c.lineTo(x - w * 0.42, foot);
    c.closePath();
    c.fill();
    c.restore();
  }
}

/** A soft, wispy cloud texture (fractal value noise), coloured and faded at the edges. */
function cloud(seed: number, rgb: [number, number, number]): HTMLCanvasElement {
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

function makeTendrils(): Tendril[] {
  // Roots on the edges, reaching inward.
  const roots: [number, number, number][] = [
    [-0.02, 1.02, -0.9],
    [0.18, 1.04, -1.35],
    [1.02, 1.02, -2.25],
    [0.8, 1.04, -1.8],
    [-0.04, 0.62, -0.2],
    [1.04, 0.5, Math.PI + 0.25],
    [-0.04, 0.08, 0.5],
    [1.04, 0.14, Math.PI - 0.5],
  ];
  return roots.map(([x, y, dir], i) => ({
    x,
    y,
    dir,
    len: 0.35 + ((i * 37) % 10) / 30,
    width: 0.03 + ((i * 13) % 7) / 300,
    phase: i * 1.7,
    speed: 0.18 + ((i * 7) % 5) * 0.05,
  }));
}
