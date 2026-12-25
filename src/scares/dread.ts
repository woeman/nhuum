// The two sounds behind the grille, synthesised. Neither is loud: the knock
// is frightening because everything else has stopped (docs/SCARES.md).
// Phone speakers lose everything under about 250 Hz, so each sound carries its
// weight in the low mids and keeps a deeper body for headphones.

function ring(c: BaseAudioContext, out: AudioNode, hz: number, level: number, decay: number, at: number, to = hz) {
  const o = c.createOscillator();
  o.frequency.setValueAtTime(hz, at);
  if (to !== hz) o.frequency.exponentialRampToValueAtTime(to, at + decay);
  const g = c.createGain();
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(level, at + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, at + decay);
  o.connect(g).connect(out);
  o.start(at);
  o.stop(at + decay + 0.02);
}

function thud(c: BaseAudioContext, out: AudioNode, level: number, cutoff: number, length: number, at: number) {
  const n = Math.ceil(c.sampleRate * length);
  const buf = c.createBuffer(1, n, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3;
  const src = c.createBufferSource();
  src.buffer = buf;
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = cutoff;
  const g = c.createGain();
  g.gain.value = level;
  src.connect(lp).connect(g).connect(out);
  src.start(at);
}

/** Hollow: one heavy knock on a steel door, close, with a small room behind it. Returns its length in seconds. */
export function heavyKnock(c: BaseAudioContext, out: AudioNode, at: number): number {
  const strike = (t: number, k: number) => {
    ring(c, out, 104, 0.5 * k, 0.5, t, 56);
    ring(c, out, 187, 0.34 * k, 0.32, t, 171);
    ring(c, out, 296, 0.24 * k, 0.2, t);
    ring(c, out, 433, 0.1 * k, 0.13, t);
    thud(c, out, 0.55 * k, 620, 0.09, t);
  };
  strike(at, 1);
  // The room answers: two short, duller reflections.
  strike(at + 0.047, 0.16);
  strike(at + 0.093, 0.07);
  return 0.75;
}

/** A digit in the tapping language: that many light taps on a pipe, by a patient hand. Returns the length in seconds. */
export function lightTaps(c: BaseAudioContext, out: AudioNode, at: number, count: number): number {
  let t = at;
  for (let i = 0; i < count; i++) {
    const k = 0.85 + Math.random() * 0.15;
    ring(c, out, 540, 0.18 * k, 0.11, t);
    ring(c, out, 1175, 0.1 * k, 0.07, t);
    ring(c, out, 268, 0.13 * k, 0.09, t);
    thud(c, out, 0.15 * k, 1500, 0.025, t);
    t += 0.4 + Math.random() * 0.05;
  }
  return t - at + 0.2;
}
