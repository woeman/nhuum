import { describe, expect, it } from 'vitest';
import { RadarDirector } from '../src/fx/radar-screen.ts';

const seq = (vals: number[]) => {
  let i = 0;
  return () => vals[i++ % vals.length];
};

describe('the console screen', () => {
  it('is mostly radar, with short interludes', () => {
    const d = new RadarDirector(seq([0.3, 0.7, 0.5, 0.1, 0.9]), 20);
    let radar = 0;
    const modes = new Set<string>();
    for (let t = 0; t < 600; t += 0.5) {
      const m = d.step(t, 0.5, 0, 0);
      modes.add(m);
      if (m === 'radar') radar++;
    }
    expect(radar / 1200).toBeGreaterThan(0.6);
    expect(modes.size).toBeGreaterThan(2);
    expect(modes.has('stare')).toBe(false); // never while someone is touching the screen
  });

  it('stares only when nobody has touched anything, and a touch ends it', () => {
    const d = new RadarDirector(seq([0.01]), 1);
    d.step(2, 0.1, 60, 1);
    expect(d.mode).toBe('stare');
    d.touch(2.1);
    expect(d.mode).toBe('radar');
  });
});
