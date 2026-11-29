// The world behind the interface: the observation window (window.ts), seen
// from every screen. The Terminal looks straight out; the other screens let it
// step back into the dark; during a puzzle it holds still and dim under an
// opaque board. The state of the covenant sets the mood of the room.
//
// Rules it keeps: nothing sits over the puzzle board; nothing flashes (every
// change takes seconds); reduced motion and Minimal atmosphere get one still
// frame; it stops while the tab is hidden.

import { GlyphRain } from './glyph-rain.ts';
import { WindowScene } from './window.ts';
import { moodTarget } from './window-director.ts';

export interface AtmosphereState {
  /** 0 stable … 1 at the grace deadline. */
  severity: number;
  /** Assimilation stage 0..5. */
  stage: number;
  /** 1 full, 0.5 subdued, 0 minimal (from settings). */
  intensity: number;
  reducedMotion: boolean;
  /** A puzzle is on screen: keep the world quiet. */
  focus: boolean;
  lapsed: boolean;
  /** Covenant condition, for the mood of the room. */
  condition?: string;
  /** 1 once all three of today's seals are pressed: the window quietens. */
  calm?: number;
}

/** How far the window steps back on each screen. */
const DIM: Record<string, number> = { terminal: 0, rituals: 0.32, archive: 0.42, log: 0.36, settings: 0.5, play: 0.72 };

export class Atmosphere {
  private state: AtmosphereState;
  private route = 'terminal';
  readonly window: WindowScene;
  private rain: GlyphRain;

  constructor(host: HTMLElement, state: AtmosphereState) {
    this.state = state;
    this.window = new WindowScene(host, this.windowState());
    this.rain = new GlyphRain(host);
    this.applyRain();
    (window as unknown as { __nhuumWindow?: WindowScene }).__nhuumWindow = this.window;
    // ?window=tentacle|moon|figure|star|lamps|ghost|reel previews the rare things without waiting for them.
    const force = new URLSearchParams(location.search).get('window');
    if (force) setTimeout(() => this.window.force(force), 1200);
  }

  private windowState() {
    const s = this.state;
    const condition = s.condition ?? (s.lapsed ? 'lapsed' : s.severity > 0 ? 'unstable' : 'stable');
    return {
      mood: moodTarget({ condition, severity: s.severity, stage: s.stage }),
      stage: s.stage,
      intensity: s.intensity,
      reducedMotion: s.reducedMotion,
      focus: s.focus,
      dim: DIM[this.route] ?? 0.4,
      calm: s.calm ?? 0,
    };
  }

  set(next: Partial<AtmosphereState>) {
    this.state = { ...this.state, ...next };
    this.window.set(this.windowState());
    this.applyRain();
  }

  setRoute(name: string) {
    this.route = name;
    this.window.set(this.windowState());
    this.applyRain();
  }

  /** The faint fall of glyphs: never over a puzzle, never with reduced motion or Minimal atmosphere. */
  private applyRain() {
    const s = this.state;
    const on = !s.reducedMotion && s.intensity > 0 && !s.focus && this.route !== 'play';
    this.rain.set(on, s.intensity >= 1 ? 1 : 0.5);
  }
}
