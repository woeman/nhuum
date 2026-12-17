// Final-move audio is a short, quiet phrase on the existing effects bus.
// The seed is the same one used to draw the solve. Replays keep that voicing.
import type { Theme } from '../core/storage.ts';

export type FinaleTheme = Exclude<Theme, 'auto' | 'terminal'>;

// Fundamental in Hz, overtone ratio, attack, ringing time and a small pitch bend.
const VOICES = {
  swiss:   { hz: 220,    ratio: 2,    attack: .006, ring: .23, bend: 1.015 },
  archive: { hz: 110,    ratio: 3.02, attack: .075, ring: .89, bend: 1.04 },
  ink:     { hz: 146.83, ratio: 1.5,  attack: .034, ring: .47, bend: .98 },
  glass:   { hz: 293.66, ratio: 2.01, attack: .019, ring: 1.1, bend: .996 },
};

// Six contours in the same D minor palette as the underlying score.
const FIGURES = [
  [0, 7, 12, 7, 0],
  [12, 10, 7, 3, 0],
  [0, 3, 7, 10, 12],
  [7, 0, 3, 12, 7],
  [3, 7, 3, -5, 0],
  [-5, 0, 7, 3, 12],
];

export function playFinale(
  ctx: BaseAudioContext, bus: AudioNode, theme: FinaleTheme, kind: number, seed: number, durationMs: number,
): () => void {
  const v = VOICES[theme];
  const figure = FIGURES[kind];
  if (!v || !figure || !Number.isFinite(durationMs) || durationMs < 180) return () => {};
  const span = Math.min(durationMs / 1000, 10);
  const start = ctx.currentTime;
  const out = ctx.createGain();
  out.connect(bus);
  const notes: OscillatorNode[] = [];
  const note = (hz: number, offset: number, length: number, attack: number, volume: number) => {
    const at = start + offset;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.frequency.setValueAtTime(hz * v.bend, at);
    osc.frequency.exponentialRampToValueAtTime(hz, at + length * .44);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(volume, at + Math.min(attack, length * .28));
    g.gain.exponentialRampToValueAtTime(.0001, at + length * .94);
    g.gain.linearRampToValueAtTime(0, at + length);
    osc.connect(g).connect(out);
    notes.push(osc);
    osc.start(at);
    osc.stop(at + length);
  };

  // Short solves keep just three notes. The last one lands on the image's crest.
  const short = span < 2;
  figure.forEach((semitones, i) => {
    if (short && i % 2) return;
    const variation = ((seed >>> (i * 6)) & 63) / 63 - .5;
    const hz = v.hz * 2 ** (semitones / 12) * (1 + variation * .006);
    const offset = span * (.035 + i * .126 + variation * .024);
    const ring = Math.min(span - offset, v.ring * (1 + variation * .24));
    const level = (i === 4 ? .045 : .031) * (1 + variation * .18);
    note(hz, offset, ring, v.attack, level);
    note(hz * v.ratio, offset, ring * .59, v.attack * .6, level * .21);
  });
  note(110, span * .29, span * .71, span * .23, .043);

  // Skip, navigation and suspension all release the same envelope. Stopping
  // scheduled sources also prevents a delayed note when a phone wakes up.
  let stopped = false;
  return () => {
    if (stopped) return;
    stopped = true;
    const now = ctx.currentTime;
    if (now >= start + span || ctx.state !== 'running') {
      out.disconnect();
    } else {
      out.gain.setValueAtTime(1, now);
      out.gain.linearRampToValueAtTime(0, now + .025);
    }
    for (const osc of notes) osc.stop(now + .03);
  };
}
