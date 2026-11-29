// Supply audit: how long each layer of each descent lasts before a puzzle
// repeats. A ritual holds one of the three daily seals three days in four
// (274 days a year), and every sitting opens on the ritual's first layer, so
// a first layer needs 274 to give a year of daily seals without a repeat.
// Deeper layers are optional (Go deeper) and count half a tribute; they hold
// 70 each for now (see docs/DESCENT.md, "Supply").
import { describe, expect, it } from 'vitest';
import { CHAINS } from '../src/core/descent.ts';
import { RITUALS } from '../src/puzzles/registry.ts';
import { variantOf } from '../src/puzzles/types.ts';

const SEAL_DAYS_A_YEAR = Math.ceil((365 * 3) / 4); // 274
/** First layers that already hold a year of daily seals. */
const YEAR_READY = ['order', 'tribute', 'precedence'];

const pool = (ritualId: string, layer: number) => {
  const ritual = RITUALS.find((r) => r.id === ritualId)!;
  const l = CHAINS[ritualId][layer];
  return ritual.puzzles.filter((q) => q.difficulty === l.difficulty && (!l.variant || l.variant === variantOf(ritual, q)));
};

describe('puzzle supply per descent layer', () => {
  it('every public ritual has a three-layer descent', () => {
    for (const r of RITUALS) expect(CHAINS[r.id], r.id).toHaveLength(3);
  });
  it('every layer of every ritual holds at least 70 distinct puzzles', () => {
    for (const r of RITUALS) {
      for (let k = 0; k < 3; k++) {
        const ps = pool(r.id, k);
        expect(ps.length, `${r.id} layer ${k + 1}`).toBeGreaterThanOrEqual(70);
        expect(new Set(ps.map((p) => p.id)).size).toBe(ps.length);
        expect(new Set(ps.map((p) => JSON.stringify({ ...p, id: 0, v: 0, rating: 0 }))).size, `${r.id} layer ${k + 1} duplicates`).toBe(ps.length);
      }
    }
  });
  it('the first layers of the Order, the Tribute and the Precedence last a year of daily seals', () => {
    expect(SEAL_DAYS_A_YEAR).toBe(274);
    for (const id of YEAR_READY) expect(pool(id, 0).length, id).toBeGreaterThanOrEqual(SEAL_DAYS_A_YEAR);
  });
});
