import { describe, expect, it } from 'vitest';
import bank from '../src/content/banks/precedence.json';
import { conflicts, countSolutions, isSolved, logicSolve } from '../src/puzzles/futoshiki/solver.ts';
import { RITUALS, shownRituals } from '../src/puzzles/registry.ts';

const SIZE = { easy: 5, medium: 6, hard: 7 } as const;

describe('The Precedence (experimental Futoshiki) bank', () => {
  it('has 30 per difficulty with stable ids and the right sizes', () => {
    for (const d of ['easy', 'medium', 'hard'] as const) {
      const ps = bank.puzzles.filter((p) => p.difficulty === d);
      expect(ps.length).toBe(30);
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
  it('stays out of the live game unless the lab is on', () => {
    expect(RITUALS.map((r) => r.id)).not.toContain('precedence');
    expect(shownRituals().map((r) => r.id)).not.toContain('precedence');
  });
});
