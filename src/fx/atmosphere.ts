// The world behind the glass: a slow canvas drawn under the interface.
//
// Layers, back to front: a dark chamber gradient; a slow, churning nebula of
// bruised crimson, violet and sick teal (two copies of each cloud drift
// against each other, so the shapes keep re-forming); a low red core behind
// the Constant; the Constant itself, as concentric broken rings turning
// against each other, with a faint bloom; black tendrils that reach in from
// the edges of the screen and writhe; eyes that open in the dark margins and
// follow your touch; drifting dust; signal static; a breathing vignette; and
// warning light when containment is unstable. Every so often (never during a
// puzzle) the rings come into alignment and something looks out through
// them, and at higher Assimilation figures stand at the edge of the static.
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

interface Eye {
  x: number;
  y: number;
  size: number;
  level: number;
  /** Seconds left visible; then it fades out. */
  life: number;
  /** Time of the next blink. */
  blinkAt: number;
  blink: number;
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
  private bg: HTMLImageElement | null = null;
  private scale = 0.5;
  private clouds: HTMLCanvasElement[] = [];
  private eyes: Eye[] = [];
  private nextEyeAt = 4 + Math.random() * 4;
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
    this.ctx = this.canvas.getContext('2d', { alpha: false })!;
    this.noise = document.createElement('canvas');
    this.noise.width = 128;
    this.noise.height = 128;
    for (let k = 0; k < 70; k++) this.motes.push(this.mote(true));
    // Bruised crimson, violet, and a sick deep teal.
    this.clouds = [
      cloud(1, [150, 18, 30]),
      cloud(2, [110, 36, 170]),
      cloud(3, [26, 130, 120]),
    ];
    this.tendrils = makeTendrils();
    const url = assetUrl(artById('terminal-bg'));
    if (url) {
      const img = new Image();
      img.decoding = 'async';
      img.src = url;
      img.onload = () => (this.bg = img);
    }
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
    // During a puzzle the world is still there, but quieter.
    const kq = k * (s.focus ? 0.55 : 1);
    if (dt) {
      this.sway.x += (this.sway.tx - this.sway.x) * Math.min(1, dt * 0.4);
      this.sway.y += (this.sway.ty - this.sway.y) * Math.min(1, dt * 0.4);
    }
    this.drawNebula(W, H, t, kq, s.severity, s.stage);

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

    // Tendrils reach in from the edges; they withdraw while you play.
    if (dt) {
      const want = s.focus ? 0.12 : Math.min(1, 0.5 + s.stage * 0.09 + s.severity * 0.3 + att * 0.15);
      this.reach += (want - this.reach) * Math.min(1, dt * 0.08);
    } else if (!this.reach) this.reach = s.focus ? 0.12 : 0.5 + s.stage * 0.09;
    this.drawTendrils(W, H, t, kq);
    if (!s.reducedMotion) this.updateEyes(dt, t, s);
    this.drawEyes(W, H, k);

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
      v.addColorStop(1, `rgba(${Math.round(12 + s.severity * 30)}, 0, 2, ${(0.5 + beat * 0.12) * Math.max(0.5, k)})`);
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
        const boost = i === 0 ? severity * 0.5 : i === 1 ? stage * 0.04 : 0;
        ctx.globalAlpha = Math.min(1, k * (0.5 + boost) * pulse);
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

  private updateEyes(dt: number, t: number, s: AtmosphereState) {
    if (!dt) return;
    const max = Math.min(8, 2 + s.stage + Math.ceil(s.severity * 3));
    if (!s.focus && t > this.nextEyeAt && this.eyes.length < max) {
      const side = Math.random() < 0.5;
      const x = side ? 0.03 + Math.random() * 0.15 : 0.82 + Math.random() * 0.15;
      const y = 0.12 + Math.random() * 0.82;
      const size = 0.014 + Math.random() * 0.02;
      const life = 5 + Math.random() * 7;
      const blinkAt = t + 1.5 + Math.random() * 3;
      this.eyes.push({ x, y, size, level: 0, life, blinkAt, blink: -1 });
      // Sometimes they come in pairs.
      if (Math.random() < 0.45) this.eyes.push({ x: x + (side ? 1 : -1) * size * 2.4, y: y + (Math.random() - 0.5) * 0.004, size, level: 0, life, blinkAt, blink: -1 });
      this.nextEyeAt = t + Math.max(2, 9 - s.stage * 1.2 - s.severity * 4) + Math.random() * 6;
    }
    for (const e of this.eyes) {
      e.life -= dt;
      if (s.focus) e.life = Math.min(e.life, 0);
      e.level += ((e.life > 0 ? 1 : 0) - e.level) * Math.min(1, dt * 0.5);
      if (e.blink < 0 && t > e.blinkAt) e.blink = 0;
      if (e.blink >= 0) {
        e.blink += dt / 0.45;
        if (e.blink >= 1) {
          e.blink = -1;
          e.blinkAt = t + 2.5 + Math.random() * 4;
        }
      }
    }
    this.eyes = this.eyes.filter((e) => e.life > 0 || e.level > 0.01);
  }

  private drawEyes(W: number, H: number, k: number) {
    const ctx = this.ctx;
    const m = Math.min(W, H);
    for (const e of this.eyes) {
      const a = e.level * k;
      if (a < 0.01) continue;
      const open = e.blink >= 0 ? 1 - Math.sin(Math.PI * e.blink) : 1;
      const x = e.x * W;
      const y = e.y * H;
      const w = e.size * m * 2;
      const hh = w * 0.42 * open * Math.min(1, e.level * 1.4);
      const halo = ctx.createRadialGradient(x, y, 0, x, y, w * 2.2);
      halo.addColorStop(0, `rgba(190, 40, 30, ${0.22 * a})`);
      halo.addColorStop(1, 'rgba(190, 40, 30, 0)');
      ctx.fillStyle = halo;
      ctx.fillRect(x - w * 2.2, y - w * 2.2, w * 4.4, w * 4.4);
      if (hh < 0.3) continue;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(x - w, y);
      ctx.quadraticCurveTo(x, y - hh * 2, x + w, y);
      ctx.quadraticCurveTo(x, y + hh * 2, x - w, y);
      ctx.closePath();
      ctx.clip();
      const iris = ctx.createRadialGradient(x, y, 0, x, y, w);
      iris.addColorStop(0, `rgba(240, 200, 110, ${0.85 * a})`);
      iris.addColorStop(0.55, `rgba(200, 90, 40, ${0.7 * a})`);
      iris.addColorStop(1, `rgba(90, 10, 10, ${0.6 * a})`);
      ctx.fillStyle = iris;
      ctx.fillRect(x - w, y - w, w * 2, w * 2);
      // The pupil follows the last place you touched.
      const px = x + (this.gaze.x * W - x) / W * w * 0.9;
      const py = y + (this.gaze.y * H - y) / H * hh * 0.8;
      ctx.fillStyle = `rgba(0, 0, 0, ${0.95 * a})`;
      ctx.beginPath();
      ctx.ellipse(px, py, w * 0.12, w * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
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
