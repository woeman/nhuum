// Supply audit: how long each layer of each descent lasts before a puzzle
// repeats. A ritual holds one of the three daily seals three days in four
// (274 days a year). Every sitting opens on the ritual's first layer, and a
// player who goes deeper every time takes one puzzle from each layer below,
// so every layer needs 274 for a year of daily seals without a repeat.
import { describe, expect, it } from 'vitest';
import { CHAINS } from '../src/core/descent.ts';
import { RITUALS } from '../src/puzzles/registry.ts';
import { variantOf } from '../src/puzzles/types.ts';
import { splitBank } from '../src/content/banks/split.ts';
import { readFileSync } from 'node:fs';

const SEAL_DAYS_A_YEAR = Math.ceil((365 * 3) / 4); // 274

const pool = (ritualId: string, layer: number) => {
  const ritual = RITUALS.find((r) => r.id === ritualId)!;
  const l = CHAINS[ritualId][layer];
  return ritual.puzzles.filter((q) => q.difficulty === l.difficulty && (!l.variant || l.variant === variantOf(ritual, q)));
};

describe('puzzle supply per descent layer', () => {
  it('every public ritual has a three-layer descent', () => {
    for (const r of RITUALS) expect(CHAINS[r.id], r.id).toHaveLength(3);
  });
  it('every layer of every ritual lasts a year of daily seals, with no puzzle twice', () => {
    expect(SEAL_DAYS_A_YEAR).toBe(274);
    for (const r of RITUALS) {
      for (let k = 0; k < 3; k++) {
        const ps = pool(r.id, k);
        expect(ps.length, `${r.id} layer ${k + 1}`).toBeGreaterThanOrEqual(SEAL_DAYS_A_YEAR);
        expect(new Set(ps.map((p) => p.id)).size).toBe(ps.length);
        expect(new Set(ps.map((p) => JSON.stringify({ ...p, id: 0, v: 0, rating: 0 }))).size, `${r.id} layer ${k + 1} duplicates`).toBe(ps.length);
      }
    }
  });
});

describe('the banks load in two parts', () => {
  it('the first part carries every puzzle but no solutions or ratings; solutions arrive by id', async () => {
    for (const name of ['tribute', 'order', 'conduit', 'precedence']) {
      const bank = JSON.parse(readFileSync(`src/content/banks/${name}.json`, 'utf8'));
      const core = splitBank(bank, 'core') as { puzzles: Array<Record<string, unknown>> };
      const sols = splitBank(bank, 'solutions') as Record<string, unknown>;
      expect(core.puzzles.map((p) => p.id)).toEqual(bank.puzzles.map((p: { id: string }) => p.id));
      for (const p of core.puzzles) for (const k of ['solution', 'rating', 'passes', 'clues']) expect(p, `${p.id} ${k}`).not.toHaveProperty(k);
      for (const p of bank.puzzles) expect(sols[p.id]).toEqual(p.solution);
      // Everything else survives untouched.
      for (const [k, p] of core.puzzles.entries()) for (const f of Object.keys(p)) expect(p[f]).toEqual(bank.puzzles[k][f]);
    }
  });
  it('after loading, every ritual puzzle has its stored solution', async () => {
    const banks = { tribute: await import('../src/content/banks/tribute.json'), order: await import('../src/content/banks/order.json'), conduit: await import('../src/content/banks/conduit.json'), precedence: await import('../src/content/banks/precedence.json') };
    for (const r of RITUALS) {
      const src = new Map(banks[r.id as keyof typeof banks].default.puzzles.map((p) => [p.id, p.solution] as const));
      expect(r.puzzles.length).toBe(src.size);
      for (const p of r.puzzles) expect((p as { solution?: unknown }).solution, p.id).toEqual(src.get(p.id));
    }
  });
});
