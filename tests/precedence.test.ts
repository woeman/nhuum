import { describe, expect, it } from 'vitest';
import bank from '../src/content/banks/precedence.json';
import { conflicts, countSolutions, isSolved, logicSolve } from '../src/puzzles/futoshiki/solver.ts';
import { existsSync } from 'node:fs';
import { LAB_RITUALS, RITUALS, SEAL_POOL, shownRituals } from '../src/puzzles/registry.ts';
import { sealLineup, sealsFor } from '../src/core/seals.ts';
import { deeper, layerOf, layersIn } from '../src/core/descent.ts';
import { BACKDROPS } from '../src/ui/surfaces.ts';
import { artById } from '../src/assets/manifest.ts';

const SIZE = { easy: 5, medium: 6, hard: 7 } as const;

describe('The Precedence (Futoshiki) bank', () => {
  it('has 280 easy, 70 medium and 70 hard, with stable ids and the right sizes', () => {
    const COUNT = { easy: 280, medium: 70, hard: 70 } as const;
    for (const d of ['easy', 'medium', 'hard'] as const) {
      const ps = bank.puzzles.filter((p) => p.difficulty === d);
      expect(ps.length).toBe(COUNT[d]);
      ps.forEach((p, k) => {
        expect(p.id).toBe(`precedence-${d[0]}${String(k + 1).padStart(3, '0')}`);
        expect(p.n).toBe(SIZE[d]);
        expect(p.givens.length).toBe(p.n * p.n);
        expect(p.across.length).toBe(p.n * (p.n - 1));
        expect(p.down.length).toBe(p.n * (p.n - 1));
      });
    }
  });
  it('every puzzle has exactly one solution, the stored one, reachable without guessing', () => {
    for (const p of bank.puzzles) {
      const givens = [...p.givens].map(Number);
      const sol = [...p.solution].map(Number);
      expect(isSolved(p, sol), p.id).toBe(true);
      givens.forEach((g, i) => g && expect(sol[i]).toBe(g));
      expect(countSolutions(p, givens, 2), p.id).toBe(1);
      expect(logicSolve(p, givens), p.id).toBeGreaterThan(0);
    }
  });
  it('marks broken signs and repeats as conflicts', () => {
    const p = { n: 2, across: '<.', down: '..' };
    expect(conflicts(p, [2, 1, 0, 0]).size).toBe(2);
    expect(conflicts(p, [1, 1, 0, 0]).size).toBe(2);
    expect(conflicts(p, [1, 2, 2, 1]).size).toBe(0);
  });
  it('is the fourth public ritual, out of the lab', () => {
    expect(RITUALS.map((r) => r.id)).toEqual(['tribute', 'order', 'conduit', 'precedence']);
    expect(shownRituals().map((r) => r.id)).toContain('precedence');
    expect(LAB_RITUALS.map((r) => r.id)).not.toContain('precedence');
  });
});

describe('The Precedence alongside the other rituals', () => {
  const ritual = RITUALS.find((r) => r.id === 'precedence')!;
  const none = () => false;
  it('goes deeper 5×5 → 6×6 → 7×7, then stops', () => {
    expect(layersIn('precedence')).toBe(3);
    const e = ritual.puzzles.find((p) => p.difficulty === 'easy')!;
    expect(layerOf(ritual, e)).toBe(0);
    const m = deeper(ritual, e, none)!;
    expect(m.layer).toBe(1);
    expect((m.puzzle as unknown as { n: number }).n).toBe(6);
    const hd = deeper(ritual, m.puzzle, none)!;
    expect((hd.puzzle as unknown as { n: number }).n).toBe(7);
    expect(deeper(ritual, hd.puzzle, none)).toBeNull();
  });
  it('has a backdrop and (temporary) card art like the others', () => {
    expect(BACKDROPS.precedence).toHaveLength(2);
    for (const name of BACKDROPS.precedence) expect(artById(`backdrop-${name}`)?.status).toBe('final');
    for (const id of ['card-precedence', 'card-precedence-hero']) {
      const a = artById(id)!;
      expect(a.status).toBe('final');
      for (const w of a.widths!) expect(existsSync(`public/${a.path.replace('{w}', String(w))}`)).toBe(true);
    }
  });
});

describe('The Precedence and the daily seals', () => {
  it('is in the seal pool, and on a day it rests a solve still stands in for an open seal', () => {
    expect(SEAL_POOL).toContain('precedence');
    const days = Array.from({ length: 8 }, (_, d) => `2026-12-0${d + 1}`);
    expect(days.some((k) => sealLineup(SEAL_POOL, k).includes('precedence'))).toBe(true);
    const key = days.find((k) => !sealLineup(SEAL_POOL, k).includes('precedence'))!;
    const lineup = sealLineup(SEAL_POOL, key);
    const t0 = Date.parse(`${key}T12:00:00Z`);
    const seals = sealsFor(lineup, [{ ritual: lineup[0], at: t0, eligible: true }, { ritual: 'precedence', at: t0 + 1000, eligible: true }], key, 'UTC');
    expect(seals.map((s) => s.sealed)).toEqual([true, true, false]);
    expect(seals[1].by).toBe('precedence');
  });
});
