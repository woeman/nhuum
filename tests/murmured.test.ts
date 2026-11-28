// Murmured: one overheard line per local date, the same for everyone.
import { describe, expect, it } from 'vitest';
import { murmuredFor, murmuredTime } from '../src/content/murmured.ts';
import { MURMURED } from '../src/content/archive/index.ts';
import { addDays } from '../src/core/time.ts';

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const days = (n: number, from = '2026-11-23') => [...Array(n)].map((_, i) => addDays(from, i));

describe('murmured', () => {
  it('has a starting pool of at least 60 short lines with unique ids', () => {
    expect(MURMURED.length).toBeGreaterThanOrEqual(60);
    expect(new Set(MURMURED.map((m) => m.id)).size).toBe(MURMURED.length);
    for (const m of MURMURED) {
      expect(m.text.length).toBeLessThanOrEqual(120);
      expect(m.text).not.toMatch(/!/);
      expect(m.text).not.toMatch(/\{callsign\}/i);
    }
  });

  it('is deterministic: the same date always gives the same line and time', () => {
    for (const d of days(30)) {
      const a = murmuredFor(d)!;
      const b = murmuredFor(d)!;
      expect(a.line.id).toBe(b.line.id);
      expect(a.at).toBe(b.at);
    }
  });

  it('does not depend on the order the pool arrives in', () => {
    const shuffled = [...MURMURED].reverse();
    for (const d of days(20)) expect(murmuredFor(d, shuffled)!.line.id).toBe(murmuredFor(d)!.line.id);
  });

  it('varies across dates and reaches much of the pool', () => {
    const ids = days(365).map((d) => murmuredFor(d)!.line.id);
    expect(new Set(ids.slice(0, 14)).size).toBeGreaterThan(9);
    expect(new Set(ids).size).toBeGreaterThan(MURMURED.length * 0.8);
  });

  it('shows the time as HH:MM, preferring the line’s own time', () => {
    for (const d of days(60)) {
      const m = murmuredFor(d)!;
      expect(m.at).toMatch(HHMM);
      if (m.line.at) expect(m.at).toBe(m.line.at);
    }
    const pool = [{ id: 'x-1', text: 'Hull noise nominal.' }];
    expect(murmuredFor('2026-12-01', pool)!.at).toBe(murmuredTime('2026-12-01'));
    expect(murmuredFor('2026-12-01', [{ id: 'x-2', text: 'Hull noise nominal.', at: '03:12' }])!.at).toBe('03:12');
  });

  it('derives times that lean toward the small hours', () => {
    const hours = days(1000, '2026-01-01').map((d) => Number(murmuredTime(d).slice(0, 2)));
    const small = hours.filter((h) => h < 6).length / hours.length;
    expect(small).toBeGreaterThan(0.35);
    expect(small).toBeLessThan(0.65);
  });

  it('returns null for an empty pool', () => {
    expect(murmuredFor('2026-12-01', [])).toBeNull();
  });
});
