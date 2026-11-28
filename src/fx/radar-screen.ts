// What the little green screen on the console shows. Mostly the radar sweep
// (drawn in the window shader); every half a minute or so it drops into
// something else for a few seconds: a terminal printing code nobody typed,
// numbers running down the glass, or the Constant's glyphs surfacing one at a
// time. Very rarely, while nobody is touching anything, one glyph fills the
// screen for a breath and is gone. Each change fades; nothing strobes.
//
// The screen is drawn into a small 2D canvas that the window uploads as a
// texture; the shader mixes it over the sweep.

import { GLYPHS, STROKE } from '../glyphs/glyphs.ts';

export type RadarMode = 'radar' | 'code' | 'rain' | 'glyphs' | 'stare';

export const RADAR_W = 256;
export const RADAR_H = 144;

const CODE = [
  'LOAD 041 ;BEARING',
  'CMP R7, #38',
  'BNE .RECOUNT',
  '> SECTION C: 38 LINES',
  '> PRESENT: 37',
  'MOV R0, #640',
  'TAP R0',
  'TAP R0',
  '; DO NOT RECOUNT',
  'JSR LISTEN',
  'ALT 1904 KM .. OK',
  'CORRIDOR C 41.2 .. 44.0 .. 46.0',
  'READ CH9',
  '> NO CARRIER',
  '> CARRIER',
  'SUM TRIBUTE, R1',
  'CLR DOOR_C7',
  '; WHO WROTE THIS',
  'HOLD',
  'HOLD',
  'HOLD',
  '0000 0000 0005',
  'RET',
];

const RAIN_CHARS = '0123456789';

export type Rand = () => number;

/** Pure: how long each mode lasts and which comes next. */
export class RadarDirector {
  mode: RadarMode = 'radar';
  /** 0..1 how strongly the current non-radar mode shows. */
  level = 0;
  private at = 0;
  private until: number;
  constructor(
    private rand: Rand = Math.random,
    first = 24 + Math.random() * 20,
  ) {
    this.until = first;
  }

  /** Seconds of radar between interludes. */
  gap(mood: number) {
    return 22 + this.rand() * 26 - mood * 10;
  }

  step(t: number, dt: number, idleFor: number, mood: number) {
    if (t >= this.until) {
      if (this.mode === 'radar') {
        const pool: RadarMode[] = ['code', 'rain', 'glyphs', 'code', 'rain', 'glyphs'];
        // The stare only when nobody is touching anything, and rarely.
        if (idleFor > 25 && this.rand() < 0.18 + mood * 0.2) this.mode = 'stare';
        else this.mode = pool[Math.floor(this.rand() * pool.length)];
        this.at = t;
        this.until = t + (this.mode === 'stare' ? 1.6 : 7 + this.rand() * 6);
      } else {
        this.mode = 'radar';
        this.at = t;
        this.until = t + this.gap(mood);
      }
    }
    const target = this.mode === 'radar' ? 0 : 1;
    const tau = this.mode === 'stare' ? 0.12 : 0.5;
    this.level += (target - this.level) * (1 - Math.exp(-dt / tau));
    return this.mode;
  }

  /** Seconds into the current mode. */
  since(t: number) {
    return t - this.at;
  }

  /** Previews: show one mode now (?window=code|rain|glyphs|stare). */
  force(mode: RadarMode, t: number) {
    this.mode = mode;
    this.at = t;
    this.until = t + (mode === 'stare' ? 1.6 : 30);
  }

  /** Touching the screen ends a stare at once. */
  touch(t: number) {
    if (this.mode === 'stare') {
      this.mode = 'radar';
      this.at = t;
      this.until = t + this.gap(0);
    }
  }
}

let paths: Array<{ p: Path2D; dots: Array<[number, number, number]> }> = [];
const glyphPaths = () => (paths.length ? paths : (paths = GLYPHS.map((g) => ({ p: new Path2D(g.d), dots: g.dots ?? [] }))));

/** Draws the current mode into a small canvas. */
export class RadarScreen {
  readonly canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  readonly director: RadarDirector;
  private drops: Array<{ x: number; y: number; v: number; c: string }> = [];
  private codeSeed = 0;
  private glyphAt: Array<{ x: number; y: number; g: number; t0: number; s: number }> = [];
  private stareGlyph = 5;
  private last: RadarMode = 'radar';

  constructor(rand: Rand = Math.random) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = RADAR_W;
    this.canvas.height = RADAR_H;
    this.ctx = this.canvas.getContext('2d')!;
    this.director = new RadarDirector(rand);
  }

  /** Returns [texture mix, sweep visibility]. */
  update(t: number, dt: number, idleFor: number, mood: number): [number, number] {
    const d = this.director;
    const mode = d.step(t, dt, idleFor, mood);
    if (mode !== this.last) this.enter(mode, t);
    this.last = mode;
    const lv = d.level;
    if (lv > 0.01) this.paint(mode === 'radar' ? this.lastShown : mode, t);
    if (mode !== 'radar') this.lastShown = mode;
    return [lv, 1 - lv * (this.lastShown === 'stare' ? 1 : 0.85)];
  }
  private lastShown: RadarMode = 'code';

  private enter(mode: RadarMode, t: number) {
    if (mode === 'rain') {
      this.drops = [];
      for (let x = 4; x < RADAR_W; x += 9) this.drops.push({ x, y: -Math.random() * RADAR_H, v: 30 + Math.random() * 60, c: RAIN_CHARS[(Math.random() * 10) | 0] });
    }
    if (mode === 'code') this.codeSeed = (Math.random() * CODE.length) | 0;
    if (mode === 'glyphs') this.glyphAt = [];
    if (mode === 'stare') this.stareGlyph = [5, 0, 4, 9][(Math.random() * 4) | 0];
    void t;
  }

  private paint(mode: RadarMode, t: number) {
    const c = this.ctx;
    const s = this.director.since(t);
    c.fillStyle = '#000';
    c.fillRect(0, 0, RADAR_W, RADAR_H);
    c.fillStyle = '#fff';
    c.strokeStyle = '#fff';
    if (mode === 'code') {
      c.font = '13px VT323, monospace';
      c.textBaseline = 'top';
      const chars = Math.floor(s * 38);
      let used = 0;
      const lines: string[] = [];
      for (let k = 0; used < chars; k++) {
        const line = CODE[(this.codeSeed + k) % CODE.length];
        lines.push(line.slice(0, Math.max(0, chars - used)));
        used += line.length + 4;
      }
      const shown = lines.slice(-10);
      shown.forEach((ln, i) => {
        c.globalAlpha = 0.55 + 0.45 * (i / shown.length);
        c.fillText(ln, 20, 14 + i * 12);
      });
      // The cursor.
      if (Math.floor(t * 2) % 2 === 0) {
        const lastLine = shown[shown.length - 1] ?? '';
        c.globalAlpha = 1;
        c.fillRect(20 + c.measureText(lastLine).width + 1, 14 + (shown.length - 1) * 12, 6, 11);
      }
    } else if (mode === 'rain') {
      c.font = '11px VT323, monospace';
      c.textBaseline = 'top';
      for (const d of this.drops) {
        d.y += d.v / 24;
        if (d.y > RADAR_H + 40) {
          d.y = -20;
          d.c = RAIN_CHARS[(Math.random() * 10) | 0];
        }
        for (let k = 0; k < 6; k++) {
          c.globalAlpha = (1 - k / 6) * 0.9;
          const ch = RAIN_CHARS[(((d.y / 10) | 0) + k * 3 + d.x) % 10];
          c.fillText(k === 0 ? d.c : ch, d.x, d.y - k * 10);
        }
      }
    } else if (mode === 'glyphs') {
      // One glyph surfaces every 0.6 s somewhere on the glass and fades.
      const due = Math.floor(s / 0.6);
      while (this.glyphAt.length < due) this.glyphAt.push({ x: 24 + Math.random() * (RADAR_W - 60), y: 16 + Math.random() * (RADAR_H - 50), g: (Math.random() * 10) | 0, t0: t, s: 1 + Math.random() * 0.6 });
      for (const g of this.glyphAt) {
        const age = t - g.t0;
        const a = Math.min(1, age / 0.15) * Math.max(0, 1 - age / 1.8);
        if (a <= 0) continue;
        this.glyph(g.g, g.x, g.y, g.s, a);
      }
    } else if (mode === 'stare') {
      // One glyph fills the screen. The level envelope (fast in, quick out) does the rest.
      c.globalAlpha = 0.25;
      c.fillRect(0, 0, RADAR_W, RADAR_H);
      this.glyph(this.stareGlyph, RADAR_W / 2 - 60, RADAR_H / 2 - 60, 5, 1);
    }
    c.globalAlpha = 1;
  }

  private glyph(v: number, x: number, y: number, scale: number, alpha: number) {
    const c = this.ctx;
    const g = glyphPaths()[v];
    c.save();
    c.globalAlpha = alpha;
    c.translate(x, y);
    c.scale(scale, scale);
    c.lineWidth = STROKE;
    c.lineCap = 'square';
    c.lineJoin = 'miter';
    c.stroke(g.p);
    for (const [cx, cy, r] of g.dots) {
      c.beginPath();
      c.arc(cx, cy, r, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  }
}
