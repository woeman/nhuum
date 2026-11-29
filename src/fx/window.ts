// The observation window: the station's one view out, behind every screen.
// One WebGL canvas draws it from Will's layer plates (sky, planet, cabin) plus
// a little procedural light (see window.glsl.ts for the layers). It runs at
// film speed, 24 frames a second, and lower when the phone struggles; it holds
// one still frame during puzzles, with reduced motion, on Minimal atmosphere
// and while the tab is hidden. Without WebGL the painted master is shown still.

import { FRAG, VERT } from './window.glsl.ts';
import { RadarScreen } from './radar-screen.ts';
import { WindowReel } from './window-reel.ts';
import { Anomalies, TentacleCycle, easeMood, envelope, lighting, type Anomaly } from './window-director.ts';

const BASE = import.meta.env?.BASE_URL ?? '/';
const art = (p: string) => `${BASE}art/window/${p}`;
const PLATE_W = 2048;
const PLATE_H = 1152;
/** The planet plate's circle, in planet.webp pixels (from scripts/make-window.py). */
const PLATE_PLANET = { cx: 1968.7, cy: 2439.1, r: 2328.6, w: 1848, h: 1052 };
const FPS = 24;

/**
 * Film speed, 24 frames a second, while someone is looking straight out of
 * the window. Half that when the window has stepped back behind another
 * screen (once it has finished stepping back), on Subdued atmosphere, after
 * three minutes without a touch, or when the battery is low. Everything in it
 * moves slowly enough that 12 frames carry it; the grain simply turns over
 * less often.
 */
export function framePace(s: { intensity: number; dim: number; settled: boolean; idleFor: number; lowPower: boolean }): number {
  if (s.intensity < 1 || s.lowPower || s.idleFor > 180) return FPS / 2;
  if (s.dim >= 0.25 && s.settled) return FPS / 2;
  return FPS;
}
const MOOD_KEY = 'nhuum.window.mood';
const FIRST_KEY = 'nhuum.window.first';

export interface WindowState {
  mood: number;
  stage: number;
  /** 1 full, 0.5 subdued, 0 minimal. */
  intensity: number;
  reducedMotion: boolean;
  /** How far the window steps back for the current screen, 0..1. */
  dim: number;
  /** A puzzle is on screen. */
  focus: boolean;
  /** 0..1: the day's seals are all pressed. The tentacle recedes and the cracks glow lower. */
  calm?: number;
}

export interface Layout {
  /** The sky is lifted on phones so the moon clears the planet. */
  skyY: number;
  k: number;
  ox: number;
  oy: number;
  u0: number;
  visW: number;
  visH: number;
  planet: { cx: number; cy: number; r: number };
  /** Tentacle bases on the limb, with direction (radians) and length, in scene px. */
  tentacles: Array<{ x: number; y: number; dir: number; len: number; curl: number }>;
  star: [number, number];
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Where everything sits for a render size: phones look out of the left corner of the window. */
export function layout(w: number, h: number, approach = 0): Layout {
  const k = Math.max(w / PLATE_W, h / PLATE_H);
  const t = smooth(0.6, 1.5, w / h);
  const fx = lerp(0.1, 0.5, t);
  const ox = (w - PLATE_W * k) * fx;
  const oy = (h - PLATE_H * k) * 0.45;
  const visW = w / k;
  const visH = h / k;
  const u0 = -ox / k;
  const cx = lerp(u0 + 1.48 * visW, 2023, t);
  const cy = lerp(1650, 2296, t);
  const r = lerp(1400, 2000, t) * (1 + approach);
  const limb = (x: number) => cy - Math.sqrt(Math.max(0, r * r - (x - cx) ** 2));
  const b1 = u0 + lerp(0.62, 0.7, t) * visW;
  const y1 = limb(b1) + 26;
  const b2 = u0 + lerp(1.02, 0.95, t) * visW;
  const y2 = limb(b2) + 20;
  return {
    skyY: lerp(110, 0, t),
    k,
    ox,
    oy,
    u0,
    visW,
    visH,
    planet: { cx, cy, r },
    tentacles: [
      { x: b1, y: y1, dir: lerp(-1.45, -1.75, t), len: lerp(470, 400, t), curl: -3.4 },
      { x: b2, y: y2, dir: -2.0, len: lerp(330, 420, t), curl: 2.6 },
    ],
    star: [u0 + 0.56 * visW, 168],
  };
}

/** Eight points along a tentacle at time t: [x, y, s] each. */
export function tentaclePoints(b: Layout['tentacles'][number], t: number, seed: number): number[] {
  const out: number[] = [];
  let x = b.x;
  let y = b.y;
  const seg = b.len / 7;
  for (let i = 0; i < 8; i++) {
    const s = i / 7;
    out.push(x, y, s);
    // A slow S along its length, curling over toward the tip.
    const curl = b.curl * Math.pow(s, 1.6) * (1 + 0.22 * Math.sin(t * 0.045 + seed));
    const sway = 0.35 * Math.sin(s * 3.4 - t * 0.05 + seed) * (1 - s * 0.5) + 0.08 * Math.sin(t * 0.071 + s * 7 + seed * 2);
    const th = b.dir + curl + sway;
    x += Math.cos(th) * seg;
    y += Math.sin(th) * seg;
  }
  return out;
}

function load(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const im = new Image();
    im.decoding = 'async';
    // Behind the placeholder still; the art on the screen in front comes first.
    (im as HTMLImageElement & { fetchPriority?: string }).fetchPriority = 'low';
    im.onload = () => res(im);
    im.onerror = () => rej(new Error(`could not load ${src}`));
    im.src = src;
  });
}

const store = {
  get(k: string): string | null {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set(k: string, v: string) {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* private mode: fine */
    }
  },
};

/** Calls back with whether the battery is low and not charging, where the browser can tell (not Safari). */
export function watchBattery(cb: (low: boolean) => void) {
  const nav = navigator as Navigator & { getBattery?: () => Promise<{ level: number; charging: boolean; addEventListener: (t: string, f: () => void) => void }> };
  nav.getBattery?.()
    .then((b) => {
      const check = () => cb(!b.charging && b.level <= 0.2);
      check();
      b.addEventListener('levelchange', check);
      b.addEventListener('chargingchange', check);
    })
    .catch(() => {});
}

export class WindowScene {
  readonly canvas: HTMLCanvasElement;
  readonly still: HTMLImageElement;
  private gl: WebGLRenderingContext | null = null;
  private u: Record<string, WebGLUniformLocation | null> = {};
  private ready = false;
  private raf = 0;
  private timer = 0;
  /** The battery is low and not charging (where the browser says so). */
  private lowPower = false;
  private lastDraw = 0;
  private clock = 0;
  private frame = 0;
  private quality = 1;
  private slow = 0;
  private state: WindowState;
  private mood: number;
  private calm = 0;
  private dim: number;
  private tentacle = new TentacleCycle();
  private anomalies = new Anomalies();
  private radar = new RadarScreen();
  private radarMix: [number, number] = [0, 1];
  private radarTex: WebGLTexture | null = null;
  private anomaly: Anomaly | null = null;
  private lastInput = 0;
  private approach = 0;
  private sessionStart = performance.now();
  private savedAt = 0;
  private lay: Layout | null = null;
  private seed = Math.random() * 100;
  private boost = 1;
  /** No mood remembered from last time: take the first real one as it is. */
  private moodFresh = false;
  /** The filmed window: a rare ten-second plate over the live one (window-reel.ts). */
  private reel: WindowReel;

  constructor(host: HTMLElement, state: WindowState) {
    this.state = state;
    const stored = Number(store.get(MOOD_KEY));
    this.moodFresh = store.get(MOOD_KEY) === null || !Number.isFinite(stored);
    this.mood = this.moodFresh ? state.mood : Math.max(0, Math.min(1, stored));
    this.dim = state.dim;
    let first = Number(store.get(FIRST_KEY));
    if (!first) {
      first = Date.now();
      store.set(FIRST_KEY, String(first));
    }
    const days = (Date.now() - first) / 86_400_000;
    this.approach = Math.min(0.09, days * 0.003);

    this.still = document.createElement('img');
    this.still.className = 'window-still';
    this.still.alt = '';
    this.still.setAttribute('aria-hidden', 'true');
    // Only a placeholder while the plates load; the sharp master is fetched only if WebGL fails.
    this.still.src = art('master-960.webp');
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'window-scene';
    this.canvas.setAttribute('aria-hidden', 'true');
    host.prepend(this.canvas);
    host.prepend(this.still);
    this.reel = new WindowReel(this.canvas);

    const touch = () => {
      this.lastInput = this.clock;
      this.tentacle.touch(this.clock);
      this.anomalies.touch(this.clock);
      this.radar.director.touch(this.clock);
      this.reel.touch();
    };
    for (const ev of ['pointerdown', 'keydown', 'wheel', 'touchmove'] as const) window.addEventListener(ev, touch, { passive: true });
    window.addEventListener('scroll', touch, { passive: true });
    window.addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => (document.hidden ? this.stop() : this.wake()));
    watchBattery((low) => (this.lowPower = low));
    this.init().catch((e) => {
      console.warn('window:', e);
      this.fail();
    });
  }

  private async init() {
    const gl = this.canvas.getContext('webgl', { alpha: false, antialias: false, premultipliedAlpha: false, preserveDrawingBuffer: false, powerPreference: 'low-power' });
    if (!gl) throw new Error('no webgl');
    this.gl = gl;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
      return s;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'link');
    gl.useProgram(p);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(p, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const names = [
      'uRes',
      'uFit',
      'uTime',
      'uFrame',
      'uWeave',
      'uFlicker',
      'uPl',
      'uPlate',
      'uPlateSize',
      'uFis',
      'uTint',
      'uStrip',
      'uMood',
      'uT',
      'uTBox',
      'uTent',
      'uAnom',
      'uStar',
      'uRadar',
      'uBlip',
      'uDim',
      'uGrain',
      'uGrainOff',
      'uSkyY',
      'uRadarMix',
    ];
    for (const n of names) this.u[n] = gl.getUniformLocation(p, n);
    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.fail();
    });

    const [cabin, cabinFx, sky, planet, planetFx] = await Promise.all(['cabin.webp', 'cabin-fx.webp', 'sky.webp', 'planet.webp', 'planet-fx.webp'].map((f) => load(art(f))));
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    const tex = (unit: number, name: string, src: TexImageSource | null, repeat = false, data?: Uint8Array, size = 0) => {
      const t = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, t);
      if (src) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, data!);
      const wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.uniform1i(gl.getUniformLocation(p, name), unit);
    };
    tex(0, 'tCabin', cabin);
    tex(1, 'tCabinFx', cabinFx);
    tex(2, 'tSky', sky);
    tex(3, 'tPlanet', planet);
    tex(4, 'tPlanetFx', planetFx);
    const noise = new Uint8Array(256 * 256 * 4);
    for (let i = 0; i < noise.length; i++) noise[i] = (Math.random() * 256) | 0;
    tex(5, 'tNoise', null, true, noise, 256);
    tex(6, 'tRadar', this.radar.canvas);
    this.radarTex = gl.getParameter(gl.TEXTURE_BINDING_2D);
    this.ready = true;
    this.resize();
    this.draw(performance.now());
    this.canvas.classList.add('window-scene--on');
    this.wake();
  }

  private fail() {
    this.ready = false;
    this.stop();
    this.canvas.remove();
    this.still.sizes = 'max(100vw, 178vh)';
    this.still.srcset = `${art('master-960.webp')} 960w, ${art('master-2048.webp')} 2048w`;
    document.documentElement.classList.add('no-webgl');
  }

  set(next: Partial<WindowState>) {
    this.state = { ...this.state, ...next };
    if (this.moodFresh && next.mood !== undefined) {
      this.mood = next.mood;
      this.moodFresh = false;
    }
    // Arriving already appeased (or with no motion to ease it): no slow fade in.
    if (next.calm !== undefined && (this.clock < 1 || !this.animated)) this.calm = next.calm;
    this.wake();
  }

  private get animated() {
    return !this.state.reducedMotion && this.state.intensity > 0;
  }

  private resize() {
    if (!this.gl) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const kCss = Math.max(vw / PLATE_W, vh / PLATE_H);
    const dpr = window.devicePixelRatio || 1;
    // Never finer than the plates themselves, nor than the screen; fewer pixels on struggling phones.
    let scale = Math.min(dpr, 1 / kCss) * this.quality;
    const max = 1_400_000;
    if (vw * vh * scale * scale > max) scale = Math.sqrt(max / (vw * vh));
    const w = Math.max(2, Math.round(vw * scale));
    const h = Math.max(2, Math.round(vh * scale));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
      this.gl.viewport(0, 0, w, h);
    }
    if (this.ready && !this.raf && !this.timer) this.draw(performance.now());
  }

  private wake() {
    if (!this.ready || this.raf || this.timer || document.hidden) return;
    const loop = (now: number) => {
      this.raf = 0;
      const fps = this.fps();
      if (now - this.lastDraw >= 1000 / fps - 4) {
        const gap = now - this.lastDraw;
        this.lastDraw = now;
        // A phone that cannot keep up gets fewer pixels.
        if (gap > 1000 / fps + 40 && this.frame > 10) {
          if (++this.slow > 12 && this.quality > 0.55) {
            this.quality *= 0.85;
            this.slow = 0;
            this.resize();
          }
        } else this.slow = Math.max(0, this.slow - 1);
        this.tick(gap / 1000);
        this.draw(now);
      }
      if (!this.keepRunning()) return;
      // Sleep until shortly before the next frame is due instead of waking on
      // every refresh of the display, so the phone can idle in between.
      const wait = 1000 / fps - 4 - (performance.now() - this.lastDraw) - 18;
      if (wait > 4)
        this.timer = window.setTimeout(() => {
          this.timer = 0;
          if (!document.hidden) this.raf = requestAnimationFrame(loop);
        }, wait);
      else this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  /** Frames a second for now (see framePace). */
  private fps() {
    return framePace({
      intensity: this.state.intensity,
      dim: this.state.dim,
      settled: Math.abs(this.dim - this.state.dim) < 0.01,
      idleFor: this.clock - this.lastInput,
      lowPower: this.lowPower,
    });
  }

  private keepRunning() {
    if (document.hidden) return false;
    const settled = Math.abs(this.dim - this.state.dim) < 0.002;
    if (!this.animated || this.state.focus) return !settled;
    return true;
  }

  private stop() {
    if (this.raf) cancelAnimationFrame(this.raf);
    if (this.timer) clearTimeout(this.timer);
    this.raf = 0;
    this.timer = 0;
  }

  private tick(step: number) {
    const dt = Math.min(0.5, step);
    this.dim += (this.state.dim - this.dim) * (1 - Math.exp(-dt / 0.45));
    this.mood = easeMood(this.mood, this.state.mood, dt);
    // The calm settles in slowly, over about half a minute.
    this.calm += ((this.state.calm ?? 0) - this.calm) * (1 - Math.exp(-dt / 12));
    if (!this.animated || this.state.focus) return;
    this.clock += dt;
    this.frame++;
    const idle = this.clock - this.lastInput;
    this.tentacle.step(this.clock, dt, idle, this.mood, this.state.stage);
    this.anomaly = this.anomalies.step(this.clock, idle, this.mood);
    this.radarMix = this.radar.update(this.clock, dt, idle, this.mood);
    this.reel.step({ animated: this.animated, full: this.state.intensity >= 1, focus: this.state.focus, dim: this.dim, lowPower: this.lowPower, idleFor: idle, now: this.clock });
    if (this.clock - this.savedAt > 10) {
      this.savedAt = this.clock;
      store.set(MOOD_KEY, this.mood.toFixed(3));
    }
  }

  private draw(now: number) {
    const gl = this.gl;
    if (!gl || !this.ready) return;
    // Under the filmed window there is nothing to draw.
    if (this.reel.covering) return;
    const t = this.clock + this.seed * 10;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const creep = Math.min(0.006, ((now - this.sessionStart) / 600_000) * 0.006);
    const lay = layout(W, H, this.approach + creep + this.mood * 0.015);
    this.lay = lay;
    const u = this.u;
    gl.uniform2f(u.uRes, W, H);
    gl.uniform3f(u.uFit, lay.k, lay.ox, lay.oy);
    gl.uniform1f(u.uTime, t);
    gl.uniform1f(u.uFrame, this.animated ? this.frame : 0);
    const moving = this.animated && !this.state.focus;
    gl.uniform2f(u.uWeave, moving ? (Math.random() - 0.5) * 0.6 : 0, moving ? (Math.random() - 0.5) * 0.6 : 0);
    gl.uniform1f(u.uFlicker, moving ? (Math.random() - 0.5) * 0.012 : 0);
    gl.uniform1f(u.uSkyY, lay.skyY);
    gl.uniform3f(u.uPl, lay.planet.cx, lay.planet.cy, lay.planet.r);
    gl.uniform4f(u.uPlate, PLATE_PLANET.cx, PLATE_PLANET.cy, PLATE_PLANET.r, 0.07 * Math.sin((t / 150) * Math.PI * 2));
    gl.uniform2f(u.uPlateSize, PLATE_PLANET.w, PLATE_PLANET.h);
    const mood = this.mood;
    const calm = this.calm;
    gl.uniform1f(u.uFis, (0.85 - calm * 0.25) + mood * 0.55 + this.state.stage * 0.06 + 0.12 * Math.sin(t * 0.043));
    const light = lighting(mood, t);
    const lampsOut = this.anomaly?.kind === 'lamps' ? envelope(this.anomaly, this.clock) : 0;
    gl.uniform3f(u.uTint, ...light.tint);
    gl.uniform3f(u.uStrip, ...light.strip);
    gl.uniform1f(u.uMood, mood);
    // The tentacles.
    const pts = [...tentaclePoints(lay.tentacles[0], t, this.seed), ...tentaclePoints(lay.tentacles[1], t, this.seed + 5)];
    gl.uniform3fv(u.uT, new Float32Array(pts));
    let x0 = 1e9;
    let y0 = 1e9;
    let x1 = -1e9;
    let y1 = -1e9;
    for (let i = 0; i < pts.length; i += 3) {
      x0 = Math.min(x0, pts[i]);
      x1 = Math.max(x1, pts[i]);
      y0 = Math.min(y0, pts[i + 1]);
      y1 = Math.max(y1, pts[i + 1]);
    }
    gl.uniform4f(u.uTBox, x0 - 120, y0 - 120, x1 + 120, y1 + 120);
    const lv = (this.state.reducedMotion ? TentacleCycle.base(mood, this.state.stage) : this.tentacle.level) * (1 - 0.85 * calm);
    gl.uniform3f(u.uTent, lv * this.boost, lv * 0.55 * this.boost, this.tentacle.scatter);
    const a = this.anomaly;
    const env = a ? envelope(a, this.clock) : 0;
    gl.uniform4f(u.uAnom, a?.kind === 'moon' ? env : 0, a?.kind === 'figure' ? env : 0, a?.kind === 'star' ? env : 0, lampsOut);
    gl.uniform2f(u.uStar, lay.star[0], lay.star[1]);
    gl.uniform1f(u.uRadar, ((t / 6) * Math.PI * 2) % (Math.PI * 2));
    // The radar contact: the tentacle shows up there as it gathers; the ghost walks in from the rim.
    const base = TentacleCycle.base(mood, this.state.stage);
    const contact = Math.max(0, (lv - base) / Math.max(0.01, TentacleCycle.peak(mood, this.state.stage) - base));
    if (a?.kind === 'ghost') {
      const p = (this.clock - a.start) / a.dur;
      gl.uniform4f(u.uBlip, 0.86 - p * 0.3, 0.8 - p * 0.24, env, 1);
    } else gl.uniform4f(u.uBlip, 0.74, 0.3, contact * 0.9, 0);
    // The console screen: the sweep, or whatever it is showing instead.
    gl.uniform2f(u.uRadarMix, this.radarMix[0], this.radarMix[1]);
    if (this.radarMix[0] > 0.01 && this.radarTex) {
      gl.activeTexture(gl.TEXTURE6);
      gl.bindTexture(gl.TEXTURE_2D, this.radarTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.radar.canvas);
    }
    gl.uniform1f(u.uDim, this.dim);
    gl.uniform2f(u.uGrainOff, moving ? Math.random() * 256 : 0, moving ? Math.random() * 256 : 0);
    gl.uniform1f(u.uGrain, this.state.intensity >= 1 ? 0.055 : 0.035);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** The console screen, for the small scope on the Terminal: its canvas, how much it is showing, and the sweep angle. */
  radarView() {
    return { canvas: this.radar.canvas, level: this.ready ? this.radarMix[0] : 0, sweep: ((this.clock / 6) * Math.PI * 2) % (Math.PI * 2), moving: this.animated };
  }

  /**
   * What the station's instruments say. Altitude never changes (Navigation
   * reports no decay); the planet simply fills more of the window. The scope
   * shows the contact only while the mist is gathering, which is to say only
   * while nobody is touching anything.
   */
  survey() {
    const first = Number(store.get(FIRST_KEY)) || Date.now();
    const days = Math.max(0, (Date.now() - first) / 86_400_000);
    const ph = this.tentacle.phase;
    return {
      orbit: 2206 + Math.floor(days * 11.6 + (performance.now() - this.sessionStart) / 7_440_000),
      altitude: 1904,
      fill: Math.round(54 + this.approach * 80 + this.mood * 1.5),
      contact: ph === 'form' || ph === 'hold' || this.anomaly?.kind === 'ghost',
    };
  }

  /** For tests and the preview hooks: what is going on outside. */
  debug() {
    return {
      mood: this.mood,
      tentacle: this.tentacle.phase,
      level: this.tentacle.level,
      anomaly: this.anomaly?.kind ?? null,
      quality: this.quality,
      size: [this.canvas.width, this.canvas.height],
      layout: this.lay,
    };
  }

  /** Preview hook (?window=...): force a tentacle or an anomaly now. */
  force(what: string) {
    if (what.endsWith('!')) {
      this.boost = 6;
      what = what.slice(0, -1);
    }
    if (what === 'reel') {
      this.lastInput = this.clock - 60;
      this.reel.play(this.clock);
    } else if (['code', 'rain', 'glyphs', 'stare'].includes(what)) {
      this.radar.director.force(what as 'code', this.clock);
    } else if (what === 'tentacle') {
      this.tentacle = new TentacleCycle(Math.random, this.clock);
      this.lastInput = -100;
    } else {
      this.anomaly = null;
      (this.anomalies as unknown as { current: Anomaly | null }).current = {
        kind: what as Anomaly['kind'],
        start: this.clock,
        dur: { moon: 9, star: 14, ghost: 18, lamps: 3.2, figure: 11 }[what as Anomaly['kind']] ?? 10,
      };
    }
  }
}
