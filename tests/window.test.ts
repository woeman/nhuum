import { describe, expect, it } from 'vitest';
import { Anomalies, TentacleCycle, easeMood, envelope, lighting, moodTarget } from '../src/fx/window-director.ts';
import { framePace, layout, tentaclePoints } from '../src/fx/window.ts';

const seq = (vals: number[]) => {
  let i = 0;
  return () => vals[i++ % vals.length];
};

describe('mood of the room', () => {
  it('follows the covenant', () => {
    expect(moodTarget({ condition: 'stable', severity: 0, stage: 0 })).toBe(0);
    expect(moodTarget({ condition: 'none', severity: 0, stage: 3 })).toBe(0);
    expect(moodTarget({ condition: 'unstable', severity: 0, stage: 0 })).toBeCloseTo(0.35);
    expect(moodTarget({ condition: 'unstable', severity: 1, stage: 0 })).toBeLessThan(1);
    expect(moodTarget({ condition: 'lapsed', severity: 0, stage: 0 })).toBe(1);
  });

  it('worsens quickly and recovers slowly', () => {
    let m = 0;
    for (let k = 0; k < 20; k++) m = easeMood(m, 1, 1);
    const worse = m;
    let r = 1;
    for (let k = 0; k < 20; k++) r = easeMood(r, 0, 1);
    expect(worse).toBeGreaterThan(0.6);
    expect(r).toBeGreaterThan(0.75); // after 20 s a restored room is still mostly dark
  });

  it('lights warm when stable and red when critical', () => {
    const calm = lighting(0, 0);
    const crit = lighting(1, 0);
    expect(calm.strip[0]).toBeGreaterThan(calm.strip[2]);
    expect(crit.tint[0]).toBeGreaterThan(crit.tint[1] * 1.5);
    const cold = lighting(0.5, 0);
    expect(cold.tint[2]).toBeGreaterThan(cold.tint[0]);
  });
});

describe('the tentacle', () => {
  it('only gathers while nobody is touching, and scatters when touched', () => {
    const c = new TentacleCycle(seq([0.5]), 10);
    let t = 0;
    const run = (secs: number, idle: number) => {
      for (let k = 0; k < secs * 10; k++) {
        t += 0.1;
        c.step(t, 0.1, idle, 0, 0);
      }
    };
    run(15, 0); // busy: never forms
    expect(c.phase).toBe('rest');
    run(5, 30);
    expect(c.phase).toBe('form');
    run(14, 30);
    const peak = c.level;
    expect(peak).toBeGreaterThan(TentacleCycle.base(0, 0) * 3);
    c.touch(t);
    expect(c.phase).toBe('scatter');
    run(3, 0);
    expect(c.level).toBeLessThan(peak * 0.4);
  });
});

describe('anomalies', () => {
  it('are rare and never in the first minute', () => {
    const a = new Anomalies(seq([0.4]), 90);
    let seen = 0;
    let first = -1;
    let last: unknown = null;
    for (let t = 0; t < 1800; t += 1) {
      const cur = a.step(t, 0, 0);
      if (cur && cur !== last) {
        seen++;
        if (first < 0) first = t;
      }
      last = cur;
    }
    expect(first).toBeGreaterThanOrEqual(90);
    expect(seen).toBeGreaterThan(2);
    expect(seen).toBeLessThan(12);
  });

  it('fade in and out instead of snapping', () => {
    const an = { kind: 'moon' as const, start: 10, dur: 10 };
    expect(envelope(an, 10.1)).toBeLessThan(0.1);
    expect(envelope(an, 15)).toBe(1);
    expect(envelope(an, 19.9)).toBeLessThan(0.1);
  });
});

describe('layout', () => {
  it('looks out of the left corner of the window on a phone and the whole window on a desktop', () => {
    const phone = layout(390, 844);
    const desk = layout(1440, 900);
    expect(phone.u0).toBeGreaterThan(50);
    expect(phone.visW).toBeLessThan(700);
    expect(desk.visW).toBeGreaterThan(1400);
    // The planet's limb crosses the visible part of the window on both.
    for (const l of [phone, desk]) {
      const x = l.u0 + l.visW * 0.5;
      const y = l.planet.cy - Math.sqrt(l.planet.r ** 2 - (x - l.planet.cx) ** 2);
      expect(y).toBeGreaterThan(150);
      expect(y).toBeLessThan(900);
    }
  });

  it('brings the planet closer as days pass', () => {
    expect(layout(390, 844, 0.05).planet.r).toBeGreaterThan(layout(390, 844, 0).planet.r);
  });

  it('builds tentacles from behind the limb up into the sky', () => {
    const l = layout(390, 844);
    const pts = tentaclePoints(l.tentacles[0], 100, 1);
    expect(pts.length).toBe(24);
    expect(pts[pts.length - 2]).toBeLessThan(pts[1]); // the tip is above the base
  });
});

describe('frame pace', () => {
  const base = { intensity: 1, dim: 0, settled: true, idleFor: 5, lowPower: false };
  it('runs at film speed while someone looks out of the window', () => {
    expect(framePace(base)).toBe(24);
    // Stepping back behind another screen stays smooth until it has settled.
    expect(framePace({ ...base, dim: 0.42, settled: false })).toBe(24);
  });
  it('halves behind other screens, on Subdued, after three idle minutes and on a low battery', () => {
    expect(framePace({ ...base, dim: 0.32 })).toBe(12);
    expect(framePace({ ...base, intensity: 0.5 })).toBe(12);
    expect(framePace({ ...base, idleFor: 181 })).toBe(12);
    expect(framePace({ ...base, lowPower: true })).toBe(12);
  });
});
