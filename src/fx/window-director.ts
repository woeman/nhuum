// What happens outside the window, and when. Pure logic (no DOM), so it can be
// tested: the mood of the room, the tentacle's comings and goings, and the
// rare anomalies.
//
// Mood: 0 is stable (warm amber light, a quiet sky), about 0.5 deteriorating
// (cooler light, the sky busier, the mist gathering more often), 1 critical
// (dim red emergency light, the sky restless). It always eases: worse over
// about twenty seconds, better over a minute and a half, so a restored covenant
// feels like the room slowly coming back to itself.

export interface MoodInput {
  condition: 'none' | 'dormant' | 'paused' | 'stable' | 'unstable' | 'lapsed' | string;
  /** 0..1 inside the grace period. */
  severity: number;
  /** Assimilation stage 0..5. */
  stage: number;
}

export function moodTarget(m: MoodInput): number {
  if (m.condition === 'lapsed') return 1;
  if (m.condition === 'unstable') return Math.min(0.9, 0.35 + 0.5 * Math.max(0, Math.min(1, m.severity)));
  return 0;
}

/** Eases mood toward its target: quick to worsen, slow to recover. */
export function easeMood(current: number, target: number, dt: number): number {
  const tau = target > current ? 20 : 90;
  const k = 1 - Math.exp(-dt / tau);
  const next = current + (target - current) * k;
  return Math.abs(next - target) < 1e-4 ? target : next;
}

type Rgb = [number, number, number];
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const WARM: Rgb = [1.0, 0.9, 0.8];
const COOL: Rgb = [0.72, 0.82, 1.02];
const RED: Rgb = [0.95, 0.42, 0.38];
const STRIP_WARM: Rgb = [1.25, 0.86, 0.55];
const STRIP_COOL: Rgb = [0.85, 0.95, 1.15];
const STRIP_RED: Rgb = [1.3, 0.3, 0.22];

/** The room's light and the ceiling strip for a mood, with the slow emergency pulse when critical. */
export function lighting(mood: number, t: number): { tint: Rgb; strip: Rgb } {
  const pulse = mood > 0.6 ? 1 - (mood - 0.6) * 0.75 * (0.5 - 0.5 * Math.cos((t / 7) * Math.PI * 2)) : 1;
  const tint = mood < 0.5 ? mix(WARM, COOL, mood / 0.5) : mix(COOL, RED, (mood - 0.5) / 0.5);
  const strip = mood < 0.5 ? mix(STRIP_WARM, STRIP_COOL, mood / 0.5) : mix(STRIP_COOL, STRIP_RED, (mood - 0.5) / 0.5);
  return { tint: tint.map((v) => v * (0.6 + 0.4 * pulse)) as Rgb, strip: strip.map((v) => v * pulse) as Rgb };
}

export type TentaclePhase = 'rest' | 'form' | 'hold' | 'fade' | 'scatter';

export interface Rand {
  (): number;
}

/**
 * The tentacle. Mostly it is not there at all, only a faint stream of mist.
 * Every few minutes, while you are not touching anything, the mist gathers
 * along one curve and holds; touch the screen and it comes apart.
 */
export class TentacleCycle {
  phase: TentaclePhase = 'rest';
  /** 0..1 how gathered the mist is. */
  level = 0;
  /** 0..1 how hard it is being scattered. */
  scatter = 0;
  private at = 0;
  private holdFor = 15;
  private next: number;
  constructor(
    private rand: Rand = Math.random,
    first = 40 + Math.random() * 30,
  ) {
    this.next = first;
  }

  /** Base level: always a little there, more so as things get worse. */
  static base(mood: number, stage: number) {
    return 0.1 + mood * 0.12 + stage * 0.015;
  }

  static peak(mood: number, stage: number) {
    return Math.min(1, 0.55 + mood * 0.35 + stage * 0.03);
  }

  /** Seconds of rest between gatherings. */
  rest(mood: number) {
    const lo = 150 - mood * 110;
    const hi = 260 - mood * 180;
    return lo + this.rand() * (hi - lo);
  }

  /** Someone touched the screen: if it was forming, it comes apart now. */
  touch(t: number) {
    if (this.phase === 'form' || this.phase === 'hold') {
      this.phase = 'scatter';
      this.at = t;
    }
  }

  step(t: number, dt: number, idleFor: number, mood: number, stage: number) {
    const base = TentacleCycle.base(mood, stage);
    const peak = TentacleCycle.peak(mood, stage);
    const since = t - this.at;
    const go = (p: TentaclePhase) => {
      this.phase = p;
      this.at = t;
    };
    let target = base;
    let tau = 6;
    switch (this.phase) {
      case 'rest':
        if (t >= this.next && idleFor > 6) go('form');
        break;
      case 'form':
        target = peak;
        tau = 7;
        if (since > 18) {
          go('hold');
          this.holdFor = 12 + this.rand() * 8;
        }
        break;
      case 'hold':
        target = peak;
        if (since > this.holdFor) go('fade');
        break;
      case 'fade':
        tau = 6;
        if (since > 14) {
          go('rest');
          this.next = t + this.rest(mood);
        }
        break;
      case 'scatter':
        tau = 1.4;
        if (since > 4) {
          go('rest');
          this.next = t + this.rest(mood) * 0.6;
        }
        break;
    }
    this.level += (target - this.level) * (1 - Math.exp(-dt / tau));
    const sTarget = this.phase === 'scatter' ? 1 : 0;
    this.scatter += (sTarget - this.scatter) * (1 - Math.exp(-dt / (sTarget ? 0.6 : 5)));
  }
}

export type AnomalyKind = 'moon' | 'figure' | 'star' | 'lamps' | 'ghost';
export interface Anomaly {
  kind: AnomalyKind;
  start: number;
  dur: number;
}

/** Envelope 0..1 for an anomaly: slow in, hold, slow out. Nothing snaps. */
export function envelope(a: Anomaly, t: number): number {
  const u = (t - a.start) / a.dur;
  if (u <= 0 || u >= 1) return 0;
  const edge = a.kind === 'lamps' ? 0.25 : 0.3;
  return Math.min(1, u / edge, (1 - u) / edge);
}

/**
 * The rare things. Roughly one every few minutes when stable, every minute or
 * so when critical; never in the first minute and a half; the figure only
 * when you have not touched anything for a while.
 */
export class Anomalies {
  current: Anomaly | null = null;
  private next: number;
  constructor(
    private rand: Rand = Math.random,
    first = 90 + Math.random() * 90,
  ) {
    this.next = first;
  }

  gap(mood: number) {
    const lo = 200 - mood * 150;
    const hi = 420 - mood * 320;
    return lo + this.rand() * (hi - lo);
  }

  step(t: number, idleFor: number, mood: number): Anomaly | null {
    if (this.current && t > this.current.start + this.current.dur) {
      this.current = null;
      this.next = t + this.gap(mood);
    }
    if (!this.current && t >= this.next) {
      const kinds: AnomalyKind[] = ['moon', 'star', 'ghost', 'lamps'];
      if (idleFor > 20) kinds.push('figure', 'figure');
      const kind = kinds[Math.floor(this.rand() * kinds.length)];
      const dur = { moon: 9, star: 14, ghost: 18, lamps: 3.2, figure: 11 }[kind];
      this.current = { kind, start: t, dur };
    }
    return this.current;
  }

  /** Touching the screen ends a figure early (it was never there). */
  touch(t: number) {
    if (this.current?.kind === 'figure') this.current.dur = Math.min(this.current.dur, t - this.current.start + 0.8);
  }
}
