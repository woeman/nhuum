// The world behind the glass: a slow canvas drawn under the interface.
//
// Layers, back to front: a dark chamber gradient; the Constant, as concentric
// broken rings far behind everything, turning against each other; drifting
// dust; signal static; warning light when containment is unstable. Every so
// often (never during a puzzle) the rings come into alignment and something
// looks out through them, and at higher Assimilation figures stand at the
// edge of the static.
//
// Rules it keeps: nothing here sits over the puzzle board (the board is an
// opaque panel above this canvas); nothing flashes (all changes take seconds);
// with reduced motion it draws one still frame; it stops when the tab is
// hidden. Final background artwork (terminal-bg) is drawn underneath when the
// manifest says it has arrived.

import { artById, assetUrl } from '../assets/manifest.ts';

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
  private bg: HTMLImageElement | null = null;
  private scale = 0.5;

  constructor(host: HTMLElement, state: AtmosphereState) {
    this.state = state;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'atmosphere';
    this.canvas.setAttribute('aria-hidden', 'true');
    host.prepend(this.canvas);
    this.ctx = this.canvas.getContext('2d', { alpha: false })!;
    this.noise = document.createElement('canvas');
    this.noise.width = 128;
    this.noise.height = 128;
    for (let k = 0; k < 70; k++) this.motes.push(this.mote(true));
    const url = assetUrl(artById('terminal-bg'));
    if (url) {
      const img = new Image();
      img.decoding = 'async';
      img.src = url;
      img.onload = () => (this.bg = img);
    }
    window.addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => (document.hidden ? this.stop() : this.start()));
    window.addEventListener('pointerdown', (e) => {
      this.gaze.tx = e.clientX / window.innerWidth;
      this.gaze.ty = e.clientY / window.innerHeight;
    });
    this.resize();
    this.start();
  }

  set(next: Partial<AtmosphereState>) {
    const motionChanged = next.reducedMotion !== undefined && next.reducedMotion !== this.state.reducedMotion;
    this.state = { ...this.state, ...next };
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

    // Chamber.
    const g = ctx.createRadialGradient(W * 0.5, H * 0.3, 0, W * 0.5, H * 0.45, Math.max(W, H) * 0.9);
    g.addColorStop(0, '#15161a');
    g.addColorStop(0.55, '#0b0c0f');
    g.addColorStop(1, '#040405');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    if (this.bg) {
      const r = Math.max(W / this.bg.width, H / this.bg.height);
      ctx.globalAlpha = 0.55;
      ctx.drawImage(this.bg, (W - this.bg.width * r) / 2, (H - this.bg.height * r) / 2, this.bg.width * r, this.bg.height * r);
      ctx.globalAlpha = 1;
    }
    if (k <= 0) return;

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
    const baseAlpha = (0.085 + s.stage * 0.015 + s.severity * 0.05) * k;
    ctx.save();
    ctx.lineCap = 'butt';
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
    // The eye, only during attention: an iris of the innermost rings, a vertical pupil.
    if (att > 0.02) {
      const ex = cx + (this.gaze.x - 0.5) * W * 0.04;
      const ey = cy + (this.gaze.y - 0.35) * H * 0.03;
      const ir = R * 0.16;
      const iris = ctx.createRadialGradient(ex, ey, ir * 0.1, ex, ey, ir * 1.4);
      iris.addColorStop(0, `rgba(120, 20, 24, ${0.0 * att})`);
      iris.addColorStop(0.45, `rgba(150, 26, 30, ${0.32 * att * k})`);
      iris.addColorStop(1, 'rgba(150, 26, 30, 0)');
      ctx.fillStyle = iris;
      ctx.beginPath();
      ctx.arc(ex, ey, ir * 1.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(2, 2, 3, ${0.92 * att})`;
      ctx.beginPath();
      ctx.ellipse(ex, ey, ir * 0.12 * (1 + s.severity * 0.6), ir * 0.8, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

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
