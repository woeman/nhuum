// Static clips: hiss with a tapping rhythm, synthesised in Web Audio from a
// StaticClip (see src/content/archive/schema.ts). No recordings, no voices.
//
// Tapping language: digit d (1–9) is d light taps; Hollow (0) is one heavy,
// lower knock. Short gap inside a digit, longer between digits, long pause
// between groups. `tapSchedule` is pure so the rhythm is testable and the
// validator can bound a clip's length.

import type { StaticClip } from '../content/archive/schema.ts';

export interface TapEvent {
  /** Seconds after the first tap. */
  t: number;
  kind: 'light' | 'heavy';
  /** The digit this tap belongs to. */
  digit: number;
  /** Which space-separated group (0-based). */
  group: number;
}

export const TAP_GAPS = { inDigit: 0.16, betweenDigits: 0.6, betweenGroups: 1.4 } as const;
export const CLIP_LEAD = 1.5;
export const CLIP_TAIL = 1.6;
export const CLIP_MAX = 20;

/** Tap times and kinds for a taps string such as "640 640". Invalid characters are ignored. */
export function tapSchedule(taps: string): TapEvent[] {
  const groups = taps.trim().split(/\s+/).filter(Boolean);
  const out: TapEvent[] = [];
  let t = 0;
  let first = true;
  groups.forEach((g, gi) => {
    let firstInGroup = true;
    for (const ch of g) {
      if (ch < '0' || ch > '9') continue;
      const d = Number(ch);
      if (!first) t += firstInGroup ? TAP_GAPS.betweenGroups : TAP_GAPS.betweenDigits;
      first = false;
      firstInGroup = false;
      if (d === 0) {
        out.push({ t: round(t), kind: 'heavy', digit: 0, group: gi });
        continue;
      }
      for (let k = 0; k < d; k++) {
        if (k) t += TAP_GAPS.inDigit;
        out.push({ t: round(t), kind: 'light', digit: d, group: gi });
      }
    }
  });
  return out;
}

const round = (x: number) => Math.round(x * 1000) / 1000;

/** Total length in seconds: lead hiss, the taps, and a tail of hiss. */
export function clipDuration(clip: Pick<StaticClip, 'taps' | 'lead'>): number {
  const ev = tapSchedule(clip.taps);
  const last = ev.length ? ev[ev.length - 1].t + (ev[ev.length - 1].kind === 'heavy' ? 0.3 : 0.05) : 0;
  return round((clip.lead ?? CLIP_LEAD) + last + CLIP_TAIL);
}

export interface ClipPlayback {
  duration: number;
  stop: () => void;
  /** Resolves when the clip ends or is stopped. */
  done: Promise<void>;
}

/** Play a clip into `out` (the sfx bus). Volume follows whatever `out` is routed through. */
export function playStaticClip(ctx: AudioContext, out: AudioNode, clip: Pick<StaticClip, 'taps' | 'lead'>): ClipPlayback {
  const lead = clip.lead ?? CLIP_LEAD;
  const duration = Math.min(CLIP_MAX + 2, clipDuration(clip));
  const t0 = ctx.currentTime + 0.05;
  const end = t0 + duration;
  const nodes: AudioScheduledSourceNode[] = [];

  const bus = ctx.createGain();
  bus.gain.value = 0.9;
  bus.connect(out);

  // Hiss: white noise, band-limited like an old intercom line, breathing slowly.
  const len = Math.ceil(ctx.sampleRate * (duration + 0.5));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  // Slow crackle: sparse decaying spikes, thinner than the taps so the two never blur.
  const crk = ctx.createBuffer(1, len, ctx.sampleRate);
  const c = crk.getChannelData(0);
  for (let i = 0; i < len; i++) {
    if (Math.random() < 3 / ctx.sampleRate) {
      const amp = 0.3 + Math.random() * 0.5;
      const n = Math.floor(ctx.sampleRate * (0.002 + Math.random() * 0.006));
      for (let k = 0; k < n && i + k < len; k++) c[i + k] += amp * (Math.random() * 2 - 1) * Math.exp(-k / (n / 3));
    }
  }
  const hiss = ctx.createBufferSource();
  hiss.buffer = buf;
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 350;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 3800;
  const hg = ctx.createGain();
  hg.gain.setValueAtTime(0, t0);
  hg.gain.linearRampToValueAtTime(0.045, t0 + 0.6);
  hg.gain.setValueAtTime(0.045, end - 0.8);
  hg.gain.linearRampToValueAtTime(0, end);
  const wob = ctx.createOscillator();
  wob.frequency.value = 0.23;
  const wobG = ctx.createGain();
  wobG.gain.value = 0.25;
  const breathe = ctx.createGain();
  breathe.gain.value = 1;
  wob.connect(wobG).connect(breathe.gain);
  hiss.connect(hp).connect(lp).connect(breathe).connect(hg).connect(bus);
  const crackle = ctx.createBufferSource();
  crackle.buffer = crk;
  const cbp = ctx.createBiquadFilter();
  cbp.type = 'bandpass';
  cbp.frequency.value = 2600;
  cbp.Q.value = 0.8;
  const cg = ctx.createGain();
  cg.gain.value = 0.05;
  crackle.connect(cbp).connect(cg).connect(hg);
  for (const n of [hiss, crackle, wob]) {
    n.start(t0);
    n.stop(end + 0.1);
    nodes.push(n);
  }

  // Taps: a light tap is a short filtered click on metal; Hollow is a heavy, low knock.
  const burst = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.3), ctx.sampleRate);
  const b = burst.getChannelData(0);
  for (let i = 0; i < b.length; i++) b[i] = Math.random() * 2 - 1;
  const light = (at: number) => {
    const s = ctx.createBufferSource();
    s.buffer = burst;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1900 + Math.random() * 300;
    f.Q.value = 5;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(0.5, at + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.05);
    s.connect(f).connect(g).connect(bus);
    s.start(at);
    s.stop(at + 0.08);
    nodes.push(s);
  };
  const heavy = (at: number) => {
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(110, at);
    o.frequency.exponentialRampToValueAtTime(52, at + 0.18);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(0.35, at + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.32);
    o.connect(g).connect(bus);
    o.start(at);
    o.stop(at + 0.35);
    nodes.push(o);
    const s = ctx.createBufferSource();
    s.buffer = burst;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 420;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0, at);
    ng.gain.linearRampToValueAtTime(0.4, at + 0.003);
    ng.gain.exponentialRampToValueAtTime(0.0001, at + 0.12);
    s.connect(f).connect(ng).connect(bus);
    s.start(at);
    s.stop(at + 0.15);
    nodes.push(s);
  };
  for (const e of tapSchedule(clip.taps)) {
    const at = t0 + lead + e.t;
    if (at > end - 0.3) break;
    (e.kind === 'heavy' ? heavy : light)(at);
  }

  let resolve!: () => void;
  const done = new Promise<void>((r) => (resolve = r));
  let stopped = false;
  const timer = setTimeout(() => finish(), (end - ctx.currentTime + 0.15) * 1000);
  function finish() {
    if (stopped) return;
    stopped = true;
    clearTimeout(timer);
    const now = ctx.currentTime;
    bus.gain.cancelScheduledValues(now);
    bus.gain.setValueAtTime(bus.gain.value, now);
    bus.gain.linearRampToValueAtTime(0, now + 0.12);
    setTimeout(() => {
      for (const n of nodes) {
        try {
          n.stop();
        } catch {
          /* already stopped */
        }
      }
      bus.disconnect();
      resolve();
    }, 160);
  }
  return { duration, stop: finish, done };
}
