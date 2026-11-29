import { describe, expect, it } from 'vitest';
import { allSealed, appeasedDays, sealLineup, sealsFor } from '../src/core/seals.ts';
import { SEAL_POOL } from '../src/puzzles/registry.ts';
import { startOfDay } from '../src/core/time.ts';

const tz = 'Europe/London';
const day = '2026-11-29';
const at = (h: number, k = day) => startOfDay(k, tz) + h * 3_600_000;
const t = (ritual: string, h: number, eligible = true, k = day) => ({ ritual, at: at(h, k), eligible });
const lineup = ['tribute', 'order', 'conduit'];

describe('seals', () => {
  it('the pool today is the three MVP rituals, in order', () => {
    expect(SEAL_POOL).toEqual(lineup);
    expect(sealLineup(SEAL_POOL, day)).toEqual(lineup);
  });

  it('a fresh day has three open seals', () => {
    const s = sealsFor(lineup, [], day, tz);
    expect(s.map((x) => x.sealed)).toEqual([false, false, false]);
    expect(allSealed(s)).toBe(false);
  });

  it('one tribute presses its own seal only, and three of one kind still press one', () => {
    const s = sealsFor(lineup, [t('tribute', 9), t('tribute', 10), t('tribute', 11)], day, tz);
    expect(s.map((x) => x.sealed)).toEqual([true, false, false]);
  });

  it('practice and other days do not count', () => {
    const s = sealsFor(lineup, [t('order', 9, false), t('conduit', 9, true, '2026-11-28')], day, tz);
    expect(s.some((x) => x.sealed)).toBe(false);
  });

  it('all three rituals appease the day', () => {
    const tr = [t('conduit', 8), t('tribute', 9), t('order', 22)];
    expect(allSealed(sealsFor(lineup, tr, day, tz))).toBe(true);
    expect(appeasedDays(lineup, [...tr, t('order', 9, true, '2026-11-28')], tz)).toEqual([day]);
  });

  it('a ritual off the lineup stands in for the first open seal', () => {
    const s = sealsFor(lineup, [t('order', 8), t('precedence', 9)], day, tz);
    expect(s[0]).toMatchObject({ ritual: 'tribute', sealed: true, by: 'precedence' });
    expect(s[1]).toMatchObject({ ritual: 'order', sealed: true, by: 'order' });
    expect(s[2].sealed).toBe(false);
  });

  it('a larger pool rotates three a day and keeps pool order', () => {
    const pool = ['a', 'b', 'c', 'd'];
    const seen = new Set<string>();
    for (let d = 23; d <= 30; d++) {
      const l = sealLineup(pool, `2026-11-${d}`);
      expect(l).toHaveLength(3);
      expect([...l].sort()).toEqual(l.filter(() => true).sort());
      expect(pool.filter((x) => l.includes(x))).toEqual(l);
      l.forEach((x) => seen.add(x));
    }
    expect(seen.size).toBe(4);
  });
});
