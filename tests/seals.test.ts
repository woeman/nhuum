import { describe, expect, it } from 'vitest';
import { FIRST_ANCHOR, allSealed, appeasedDays, sealLineup, sealsFor } from '../src/core/seals.ts';
import { SEAL_POOL } from '../src/puzzles/registry.ts';
import { dailyPick } from '../src/core/daily.ts';
import { startOfDay } from '../src/core/time.ts';

const tz = 'Europe/London';
const day = '2026-11-29';
const at = (h: number, k = day) => startOfDay(k, tz) + h * 3_600_000;
const t = (ritual: string, h: number, eligible = true, k = day) => ({ ritual, at: at(h, k), eligible });
const lineup = ['tribute', 'order', 'conduit'];

describe('seals', () => {
  it('the pool is the four rituals, in order, and the lineup follows the featured daily', () => {
    expect(SEAL_POOL).toEqual(['tribute', 'order', 'conduit', 'precedence']);
    const r = { rituals: SEAL_POOL.map((id) => ({ id, puzzles: [{ id: 'x', difficulty: 'easy' }] })) } as never as { rituals: Parameters<typeof dailyPick>[0] };
    for (let d = 1; d <= 28; d++) {
      const key = `2026-11-${String(d).padStart(2, '0')}`;
      const l = sealLineup(SEAL_POOL, key);
      expect(l).toHaveLength(3);
      // The featured ritual (rotating the same way) always has the first seal.
      expect(l[0]).toBe(dailyPick(r.rituals, key, new Set()).ritual.id);
    }
    // Any ritual can anchor the lineup and then comes first.
    for (const key of ['2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29']) expect(sealLineup(SEAL_POOL, key, 'tribute')[0]).toBe('tribute');
    expect(sealLineup(SEAL_POOL, day, 'conduit')).toEqual(['conduit', 'precedence', 'tribute']);
  });

  it('a resting ritual paid first never blocks a lineup ritual paid later', () => {
    const l = ['order', 'conduit', 'precedence'];
    const s = sealsFor(l, [t('tribute', 8), t('tribute', 8.5), t('order', 9), t('conduit', 10)], day, tz);
    expect(s.map((x) => x.by)).toEqual(['order', 'conduit', 'tribute']);
    expect(allSealed(s)).toBe(true);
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

  it('a larger pool rotates three a day, starting from the featured ritual', () => {
    const pool = ['a', 'b', 'c', 'd'];
    const seen = new Set<string>();
    for (let d = 23; d <= 30; d++) {
      const l = sealLineup(pool, `2026-11-${d}`);
      expect(l).toHaveLength(3);
      const at = pool.indexOf(l[0]);
      expect(l).toEqual([0, 1, 2].map((k) => pool[(at + k) % 4]));
      l.forEach((x) => seen.add(x));
    }
    expect(seen.size).toBe(4);
  });

  it("a new player's first day from Dec 26 is judged on the Order-anchored lineup", () => {
    const at = (r: string, hh: number) => t(r, hh, true, '2026-12-27');
    expect(sealLineup(SEAL_POOL, '2026-12-27', FIRST_ANCHOR)).toEqual(['order', 'conduit', 'precedence']);
    expect(appeasedDays(SEAL_POOL, [at('order', 8), at('conduit', 9), at('precedence', 10)], tz)).toEqual(['2026-12-27']);
  });
  it("an older first day is judged on the Tribute-anchored lineup they were shown", () => {
    // Nov 29 rotates to the Conduit (conduit, precedence, tribute); a first day shows tribute, order, conduit.
    const first = [t('tribute', 8), t('order', 9), t('conduit', 10)];
    expect(appeasedDays(SEAL_POOL, first, tz)).toEqual([day]);
    // Two Orders and a Precedence pressed two of the three seals that player saw (Order, and the Precedence standing in).
    // Judged on the rotated lineup instead, both Orders would stand in and the day would read as appeased.
    expect(appeasedDays(SEAL_POOL, [t('order', 8), t('order', 9), t('precedence', 10)], tz)).toEqual([]);
  });
});
