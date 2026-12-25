import { describe, expect, it } from 'vitest';
import { allowed, choose, happened, SCARES, SCARES_LIVE, settled, type Moment } from '../src/scares/plan.ts';

const DAY = 86_400_000;
const now = Date.UTC(2026, 11, 25, 9);
const rng = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const solves = (n: number, first: number) => Array.from({ length: n }, (_, i) => now - first * DAY + i * 1000);
const m = (over: Partial<Moment> = {}): Moment => ({
  screen: 'home', now, solves: solves(30, 20), lastInput: now - DAY, movement: 4, sound: true, still: false, minimal: false, ...over,
});

describe('rare events', () => {
  it('stay held until Will has seen them', () => {
    expect(SCARES_LIVE).toBe(false);
  });

  it('never reach a new player', () => {
    for (const s of [[], solves(1, 30), solves(4, 30), solves(40, 2)]) {
      const fresh = m({ solves: s, lastInput: s.length ? now - 10 * DAY : 0 });
      expect(settled(fresh)).toBe(false);
      for (const k of SCARES) expect(allowed(k, fresh)).toBe(false);
      for (let i = 1; i < 50; i++) expect(choose({ 'scare:next': 0 }, fresh, rng(i))).toBeNull();
    }
  });

  it('respect the settings', () => {
    for (const k of SCARES) expect(allowed(k, m({ minimal: true, lastInput: now - 9 * DAY }))).toBe(false);
    for (const k of ['unwind', 'shadow'] as const) expect(allowed(k, m({ still: true }))).toBe(false);
    for (const k of ['silence', 'taps'] as const) expect(allowed(k, m({ screen: 'play', sound: false }))).toBe(false);
  });

  it('put only sound over a puzzle', () => {
    expect(SCARES.filter((k) => allowed(k, m({ screen: 'play', lastInput: now - 9 * DAY })))).toEqual(['silence', 'taps']);
  });

  it('keep the terminal free of tells before Movement 3', () => {
    expect(allowed('occupancy', m({ movement: 2 }))).toBe(false);
    expect(allowed('occupancy', m({ movement: 3 }))).toBe(true);
  });

  it('greet a return only after real days away, and not every time', () => {
    expect(allowed('lastinput', m({ lastInput: now - 2.9 * DAY }))).toBe(false);
    const flags: Record<string, number> = {};
    const back = m({ lastInput: now - 4 * DAY });
    expect(choose(flags, back, rng(3))).toBe('lastinput');
    happened(flags, 'lastinput', now, rng(3));
    expect(choose(flags, { ...back, now: now + DAY }, rng(3))).toBeNull();
  });

  it('are days apart, never the same twice running, and vary over a year of daily play', () => {
    const rand = rng(77);
    const flags: Record<string, number> = {};
    const log: { at: number; kind: string }[] = [];
    for (let d = 0; d < 365; d++)
      for (let visit = 0; visit < 6; visit++) {
        const at = now + d * DAY + visit * 600_000;
        const kind = choose(flags, m({ now: at, lastInput: at - 1000, screen: visit % 2 ? 'play' : 'home' }), rand);
        if (kind) {
          happened(flags, kind, at, rand);
          log.push({ at, kind });
        }
      }
    log.slice(1).forEach((e, i) => {
      expect(e.at - log[i].at).toBeGreaterThanOrEqual(2 * DAY);
      expect(e.kind).not.toBe(log[i].kind);
    });
    expect(log.length).toBeGreaterThan(50);
    expect(log.length).toBeLessThan(110);
    expect(new Set(log.map((e) => e.kind)).size).toBe(5);
  });
});
