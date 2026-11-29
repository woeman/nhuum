// A very faint fall of the Constant's glyphs over the window, behind every
// panel: tiny, many, nearly transparent, drifting down at different speeds.
// Never during a puzzle (the board stays clean), never with reduced motion or
// Minimal atmosphere, fewer when Subdued, and it stops while the tab is hidden.

import { GLYPHS, STROKE } from '../glyphs/glyphs.ts';

interface Drop {
  x: number;
  y: number;
  v: number;
  g: number;
  size: number;
  a: number;
  /** Seconds until this drop's glyph changes. */
  swap: number;
}

const FPS = 15;

export class GlyphRain {
  readonly canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private sprites: HTMLCanvasElement[] = [];
  private drops: Drop[] = [];
  private raf = 0;
  private timer = 0;
  private last = 0;
  private on = false;
  private density = 1;
  private w = 0;
  private h = 0;

  constructor(host: HTMLElement) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'glyph-rain';
    this.canvas.setAttribute('aria-hidden', 'true');
    host.prepend(this.canvas);
    this.ctx = this.canvas.getContext('2d')!;
    window.addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => (document.hidden ? this.stop() : this.wake()));
  }

  /** One small white sprite per glyph, drawn once. */
  private build(px: number) {
    this.sprites = GLYPHS.map((g) => {
      const c = document.createElement('canvas');
      c.width = c.height = px;
      const x = c.getContext('2d')!;
      x.scale(px / 24, px / 24);
      x.strokeStyle = x.fillStyle = '#d8ffe0';
      x.lineWidth = STROKE * 1.1;
      x.lineCap = 'square';
      x.stroke(new Path2D(g.d));
      for (const [cx, cy, r] of g.dots ?? []) {
        x.beginPath();
        x.arc(cx, cy, r, 0, Math.PI * 2);
        x.fill();
      }
      return c;
    });
  }

  private resize() {
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.canvas.width = Math.round(this.w * dpr);
    this.canvas.height = Math.round(this.h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!this.sprites.length) this.build(Math.round(12 * dpr));
    // Roughly one drop per 2,600 px² of screen: about 120 on a phone, 500 on a desktop.
    const want = Math.round(Math.min(280, (this.w * this.h) / 2600) * this.density);
    while (this.drops.length < want) this.drops.push(this.spawn(true));
    this.drops.length = want;
  }

  private spawn(anywhere: boolean): Drop {
    const far = Math.random();
    return {
      x: Math.random() * this.w,
      y: anywhere ? Math.random() * this.h : -12 - Math.random() * 40,
      v: 6 + far * 22,
      g: (Math.random() * 10) | 0,
      size: 5 + far * 5,
      a: 0.07 + far * 0.1,
      swap: 2 + Math.random() * 8,
    };
  }

  /** on: whether to show at all; density: 1 full, 0.5 subdued. */
  set(on: boolean, density: number) {
    this.density = density;
    if (on !== this.on) {
      this.on = on;
      this.canvas.classList.toggle('glyph-rain--on', on);
    }
    this.resize();
    if (on) this.wake();
    else setTimeout(() => !this.on && this.stop(), 1500);
  }

  private wake() {
    if (this.raf || this.timer || !this.on || document.hidden) return;
    const loop = (now: number) => {
      this.raf = 0;
      if (now - this.last >= 1000 / FPS - 3) {
        const dt = Math.min(0.2, (now - this.last) / 1000);
        this.last = now;
        this.frame(dt);
      }
      if (document.hidden) return;
      // Sleep until just before the next frame rather than waking on every display refresh.
      const wait = 1000 / FPS - 3 - (performance.now() - this.last) - 18;
      if (wait > 4)
        this.timer = window.setTimeout(() => {
          this.timer = 0;
          if (!document.hidden) this.raf = requestAnimationFrame(loop);
        }, wait);
      else this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  private stop() {
    if (this.raf) cancelAnimationFrame(this.raf);
    if (this.timer) clearTimeout(this.timer);
    this.raf = 0;
    this.timer = 0;
  }

  private frame(dt: number) {
    const c = this.ctx;
    c.clearRect(0, 0, this.w, this.h);
    for (let i = 0; i < this.drops.length; i++) {
      const d = this.drops[i];
      d.y += d.v * dt;
      d.swap -= dt;
      if (d.swap < 0) {
        d.g = (d.g + 1 + ((Math.random() * 9) | 0)) % 10;
        d.swap = 2 + Math.random() * 8;
      }
      if (d.y > this.h + 10) this.drops[i] = this.spawn(false);
      c.globalAlpha = d.a;
      c.drawImage(this.sprites[d.g], d.x, d.y, d.size, d.size);
    }
    c.globalAlpha = 1;
  }
}
