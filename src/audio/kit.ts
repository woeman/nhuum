// The interface sound kit: small mechanical sounds from a 1980s console that
// has sat in a dusty room for a long time. Relays, tape, felt and wax; nothing
// bright, nothing musical enough to get stuck in your head.
//
// Rules every voice keeps (see docs/SOUND.md):
//  - quiet: peaks well under the score, and the top end is rolled off (dust);
//  - short: under a quarter of a second for anything a player repeats;
//  - never identical twice: pitch, timing and level drift a little each call,
//    so a hundred placements in a row read as a machine, not a sample;
//  - pure: each voice takes any BaseAudioContext, an output node, a start time
//    and a random source, so the same code plays live, renders offline for the
//    demo recording (scripts/sound-demo.cjs) and can be unit-tested.
//
// Every voice has an asset slot in src/assets/manifest.ts (UI_SLOTS below). A
// delivered file replaces the synthesis with no code change.

import type { Theme } from '../core/storage.ts';

export type UiSound = 'tick' | 'place' | 'note' | 'erase' | 'step' | 'refused' | 'seal' | 'teleprinter' | 'hum';

/** The manifest slot that can override each voice. */
export const UI_SLOTS: Record<UiSound, string> = {
  tick: 'ui-soft-click',
  place: 'ui-relay-place',
  note: 'ui-relay-note',
  erase: 'ui-tape-erase',
  step: 'ui-relay-step',
  refused: 'ui-refused-thunk',
  seal: 'ui-wax-seal',
  teleprinter: 'ui-teleprinter',
  hum: 'ui-crt-hum',
};

/** Shortest gap between two of the same sound, in seconds; closer calls are dropped. */
export const MIN_GAP: Record<UiSound, number> = {
  tick: 0.035,
  place: 0.03,
  note: 0.03,
  erase: 0.04,
  step: 0.025,
  refused: 0.12,
  seal: 0.6,
  teleprinter: 1.2,
  hum: 0.5,
};

/** Vibration for the sounds that have one (navigator.vibrate shape; native maps it to the Taptic Engine). */
export const UI_HAPTICS: Partial<Record<UiSound, number | number[]>> = {
  place: 6,
  step: 6,
  refused: 30,
  seal: [10, 90, 28],
  teleprinter: [5, 70, 5, 70, 5, 260, 12],
};

export interface VoiceOpts {
  rand?: () => number;
  theme?: Exclude<Theme, 'auto'>;
  /** Conduit only: how far along the line this step is. */
  step?: number;
}

type Ctx = BaseAudioContext;

const noiseCache = new WeakMap<Ctx, AudioBuffer>();
function noise(c: Ctx): AudioBuffer {
  let b = noiseCache.get(c);
  if (!b) {
    b = c.createBuffer(1, Math.floor(c.sampleRate * 1.5), c.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    noiseCache.set(c, b);
  }
  return b;
}

/** The dust: every voice ends in a gentle low-pass, so nothing is ever crisp. */
function dusty(c: Ctx, out: AudioNode, cutoff = 4200): GainNode {
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = cutoff;
  lp.Q.value = 0.5;
  const g = c.createGain();
  g.connect(lp).connect(out);
  return g;
}

/** A short burst of filtered noise. */
function burst(c: Ctx, out: AudioNode, t: number, o: { freq: number; q?: number; dur: number; level: number; attack?: number; type?: BiquadFilterType; sweepTo?: number }) {
  const src = c.createBufferSource();
  src.buffer = noise(c);
  const f = c.createBiquadFilter();
  f.type = o.type ?? 'bandpass';
  f.frequency.setValueAtTime(o.freq, t);
  if (o.sweepTo) f.frequency.exponentialRampToValueAtTime(o.sweepTo, t + o.dur);
  f.Q.value = o.q ?? 1;
  const g = c.createGain();
  const a = o.attack ?? 0.0008;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(o.level, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + o.dur);
  src.connect(f).connect(g).connect(out);
  // Start somewhere different in the buffer each time.
  src.start(t, Math.random() * 1.2, a + o.dur + 0.02);
}

/** A short enveloped tone, optionally gliding. */
function tone(c: Ctx, out: AudioNode, t: number, o: { freq: number; to?: number; dur: number; level: number; attack?: number; type?: OscillatorType }) {
  const osc = c.createOscillator();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(o.freq, t);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + o.dur);
  const g = c.createGain();
  const a = o.attack ?? 0.002;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(o.level, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + o.dur);
  osc.connect(g).connect(out);
  osc.start(t);
  osc.stop(t + a + o.dur + 0.02);
}

/** ±spread around 1. */
const drift = (rand: () => number, spread: number) => 1 + (rand() * 2 - 1) * spread;

/** One relay closing: the contact snap, a tiny metallic body, the armature's thock and a bounce. */
function relay(c: Ctx, out: AudioNode, t: number, rand: () => number, weight: number, pitch = 1) {
  const p = pitch * drift(rand, 0.05);
  burst(c, out, t, { freq: 2600 * p, q: 1.4, dur: 0.006, level: 0.07 * weight });
  tone(c, out, t, { freq: 1850 * p, dur: 0.022, level: 0.008 * weight, type: 'triangle' });
  tone(c, out, t, { freq: 2740 * p, dur: 0.014, level: 0.005 * weight });
  tone(c, out, t + 0.001, { freq: 190 * p, to: 120 * p, dur: 0.045, level: 0.05 * weight });
  // The contact bounces once, a few milliseconds later, softer.
  const bounce = 0.008 + rand() * 0.006;
  burst(c, out, t + bounce, { freq: 3100 * p, q: 1.8, dur: 0.004, level: 0.022 * weight * drift(rand, 0.3) });
}

/** Plays one voice at time t. Returns its length in seconds. */
/**
 * Loudness trim per voice, so the set sits together: repeated sounds (tick,
 * note) quietest, events (seal, refused) a little forward. Measured with
 * `node scripts/sound-demo.cjs --render`; targets are in docs/SOUND.md.
 */
const TRIM: Record<UiSound, number> = { tick: 2, place: 1.6, note: 2.8, erase: 1.7, step: 1.5, refused: 1, seal: 1, teleprinter: 1.4, hum: 1.5 };

// Keep the same contact under every placement, but let the material respond.
const CONTACT = {
  swiss: { cutoff: 4000, pitch: 1.04, hz: 330, tail: .045 },
  archive: { cutoff: 2450, pitch: .77, hz: 146.83, tail: .125 },
  ink: { cutoff: 1900, pitch: .89, hz: 220, tail: .069 },
  glass: { cutoff: 4400, pitch: 1.07, hz: 587.33, tail: .145 },
};

export function voice(c: Ctx, dest: AudioNode, kind: UiSound, t: number, opts: VoiceOpts = {}): number {
  const rand = opts.rand ?? Math.random;
  const material = opts.theme && opts.theme !== 'terminal' ? CONTACT[opts.theme] : undefined;
  const out = c.createGain();
  out.gain.value = TRIM[kind];
  out.connect(dest);
  switch (kind) {
    case 'tick': {
      // A tape counter clicking over: barely there.
      const o = dusty(c, out, 3600);
      burst(c, o, t, { freq: 2100 * drift(rand, 0.06), q: 1.6, dur: 0.005, level: 0.045 });
      tone(c, o, t, { freq: 1350 * drift(rand, 0.04), dur: 0.016, level: 0.009, type: 'triangle' });
      return 0.03;
    }
    case 'place': {
      const o = dusty(c, out, material?.cutoff);
      relay(c, o, t, rand, material ? .86 : 1, material?.pitch);
      if (!material) return .07;
      const p = material.hz * drift(rand, .015);
      if (opts.theme === 'ink') {
        burst(c, o, t, { freq: 1600, sweepTo: 680, dur: .055, level: .021, attack: .009 });
      } else {
        tone(c, o, t + .004, { freq: p, dur: material.tail, level: .012, attack: .004 });
      }
      return Math.max(.07, material.tail + .03);
    }
    case 'note': {
      // A pencil mark: a smaller, lighter relay with no armature.
      const o = dusty(c, out, 4800);
      const p = drift(rand, 0.05);
      burst(c, o, t, { freq: 3300 * p, q: 2, dur: 0.004, level: 0.038 });
      tone(c, o, t, { freq: 2300 * p, dur: 0.012, level: 0.005, type: 'triangle' });
      return 0.03;
    }
    case 'erase': {
      // Tape dragged backwards past the head, then the relay letting go.
      const o = dusty(c, out, 3400);
      burst(c, o, t, { freq: 2800 * drift(rand, 0.08), sweepTo: 700, q: 1.2, dur: 0.07, level: 0.028, attack: 0.018 });
      relay(c, o, t + 0.05, rand, 0.45, 0.72);
      return 0.12;
    }
    case 'step': {
      // The Conduit line: a relay, and under it a faint resonance that climbs a dark scale as the line grows.
      const o = dusty(c, out, material?.cutoff ?? 3800);
      relay(c, o, t, rand, 0.75, 0.9 * (material?.pitch ?? 1));
      const scale = [0, 1, 3, 5, 6, 8, 10];
      const n = opts.step ?? 0;
      const semis = scale[n % 7] + 12 * Math.floor((n % 21) / 7);
      tone(c, o, t + 0.004, { freq: 196 * Math.pow(2, semis / 12), dur: 0.2, level: 0.018, attack: 0.006, type: 'triangle' });
      return 0.22;
    }
    case 'refused': {
      // A dull thunk: a key that will not go down. Felt, not alarm.
      const o = dusty(c, out, 900);
      const p = drift(rand, 0.04);
      tone(c, o, t, { freq: 96 * p, to: 52 * p, dur: 0.2, level: 0.17, attack: 0.003 });
      tone(c, o, t, { freq: 188 * p, to: 120 * p, dur: 0.07, level: 0.05, attack: 0.002 });
      burst(c, o, t, { freq: 420, type: 'lowpass', q: 0.7, dur: 0.035, level: 0.09 });
      return 0.24;
    }
    case 'seal': {
      // A wax press: the weight lands, the wax gives under it, and the stamp lifts away with a small sticky tick.
      const o = dusty(c, out, 2600);
      const p = drift(rand, 0.03);
      tone(c, o, t, { freq: 72 * p, to: 44 * p, dur: 0.32, level: 0.15, attack: 0.004 });
      burst(c, o, t, { freq: 320, type: 'lowpass', q: 0.8, dur: 0.06, level: 0.08 });
      // The give: low noise, slowly pressed, with a viscous wobble.
      const src = c.createBufferSource();
      src.buffer = noise(c);
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 2.2;
      bp.frequency.setValueAtTime(640, t + 0.02);
      bp.frequency.exponentialRampToValueAtTime(260, t + 0.45);
      const g = c.createGain();
      g.gain.setValueAtTime(0, t + 0.02);
      g.gain.linearRampToValueAtTime(0.05, t + 0.07);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      const am = c.createGain();
      am.gain.value = 0.6;
      const lfo = c.createOscillator();
      lfo.frequency.value = 22 * p;
      const depth = c.createGain();
      depth.gain.value = 0.4;
      lfo.connect(depth).connect(am.gain);
      src.connect(bp).connect(am).connect(g).connect(o);
      src.start(t + 0.02, rand(), 0.5);
      lfo.start(t + 0.02);
      lfo.stop(t + 0.55);
      // The lift.
      const lift = t + 0.62 + rand() * 0.06;
      burst(c, o, lift, { freq: 1300, q: 2.5, dur: 0.012, level: 0.026, attack: 0.004 });
      burst(c, o, lift + 0.018, { freq: 900, q: 2, dur: 0.02, level: 0.012, attack: 0.006 });
      return 0.72;
    }
    case 'teleprinter': {
      // A record arriving: a teleprinter in the next room types a line, and the carriage feeds.
      const o = dusty(c, out, 3200);
      const motor = c.createOscillator();
      motor.type = 'sawtooth';
      motor.frequency.value = 50;
      const mlp = c.createBiquadFilter();
      mlp.type = 'lowpass';
      mlp.frequency.value = 180;
      const mg = c.createGain();
      mg.gain.setValueAtTime(0, t);
      mg.gain.linearRampToValueAtTime(0.012, t + 0.12);
      let at = t + 0.1;
      const words = 3 + Math.floor(rand() * 2);
      for (let w = 0; w < words; w++) {
        const chars = 3 + Math.floor(rand() * 5);
        for (let k = 0; k < chars; k++) {
          const p = drift(rand, 0.12);
          burst(c, o, at, { freq: 2900 * p, q: 1.5, dur: 0.005, level: 0.05 * drift(rand, 0.25) });
          tone(c, o, at, { freq: 1050 * p, dur: 0.018, level: 0.006, type: 'square' });
          tone(c, o, at, { freq: 230 * p, to: 160, dur: 0.03, level: 0.028 });
          at += 0.062 + rand() * 0.03;
        }
        at += 0.09 + rand() * 0.08;
      }
      // Line feed: a ratchet of three, then the platen settles.
      for (let k = 0; k < 3; k++) burst(c, o, at + k * 0.028, { freq: 1700, q: 2, dur: 0.006, level: 0.03 });
      tone(c, o, at + 0.1, { freq: 120, to: 70, dur: 0.12, level: 0.06 });
      const end = at + 0.3;
      mg.gain.setValueAtTime(0.012, end - 0.15);
      mg.gain.linearRampToValueAtTime(0, end);
      motor.connect(mlp).connect(mg).connect(o);
      motor.start(t);
      motor.stop(end + 0.02);
      return end - t;
    }
    case 'hum': {
      // A CRT warming as a screen opens: a soft thump, mains hum swelling and settling, static on the glass.
      const o = dusty(c, out, 2400);
      tone(c, o, t, { freq: 62, to: 40, dur: 0.14, level: 0.045, attack: 0.004 });
      const hum = c.createOscillator();
      hum.type = 'sawtooth';
      hum.frequency.value = 50 * drift(rand, 0.01);
      const hlp = c.createBiquadFilter();
      hlp.type = 'lowpass';
      hlp.frequency.setValueAtTime(140, t);
      hlp.frequency.linearRampToValueAtTime(420, t + 0.12);
      hlp.frequency.linearRampToValueAtTime(160, t + 0.7);
      const hg = c.createGain();
      hg.gain.setValueAtTime(0, t);
      hg.gain.linearRampToValueAtTime(0.026, t + 0.09);
      hg.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
      hum.connect(hlp).connect(hg).connect(o);
      hum.start(t);
      hum.stop(t + 0.82);
      burst(c, o, t + 0.02, { freq: 2600, type: 'highpass', q: 0.5, dur: 0.28, level: 0.007, attack: 0.03 });
      return 0.82;
    }
  }
}
