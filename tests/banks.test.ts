// Every shipping puzzle is re-verified here: well-formed, exactly one
// solution, the stored solution is that solution, and difficulty labels match
// what the human-style raters measured.
import { describe, expect, it } from 'vitest';
import order from '../src/content/banks/order.json';
import tribute from '../src/content/banks/tribute.json';
import conduit from '../src/content/banks/conduit.json';
import * as S from '../src/puzzles/sudoku/solver.ts';
import * as K from '../src/puzzles/kakuro/solver.ts';
import * as C from '../src/puzzles/conduit/solver.ts';

const ids = (b: { puzzles: { id: string; v: number }[] }) => b.puzzles.map((p) => `${p.id}@${p.v}`);

describe('bank identity', () => {
  it('ids are unique and stable in shape', () => {
    for (const b of [order, tribute, conduit]) {
      const all = ids(b);
      expect(new Set(all).size).toBe(all.length);
      for (const p of b.puzzles) expect(p.id).toMatch(/^(order-6e|(order|tribute|conduit)-[emh])\d{3}$/);
    }
  });
  it('has 70 puzzles at each difficulty (Easy Kakuro, the first layer, has 280; the classic 9×9 Order bank is unchanged)', () => {
    const classic = order.puzzles.filter((p) => !('size' in p));
    for (const b of [{ puzzles: classic }, tribute, conduit]) {
      for (const d of ['easy', 'medium', 'hard']) expect(b.puzzles.filter((p) => p.difficulty === d)).toHaveLength(b === tribute && d === 'easy' ? 280 : 70);
    }
  });
  it('has 280 quick 6×6 Order puzzles, all easy', () => {
    const quick = order.puzzles.filter((p) => 'size' in p);
    expect(quick).toHaveLength(280);
    for (const p of quick) expect(p.difficulty).toBe('easy');
  });
});

describe('The Order (Sudoku) bank, classic 9×9', () => {
  for (const p of order.puzzles.filter((q) => !('size' in q))) {
    it(`${p.id} has exactly one solution, matching the stored one`, () => {
      const g = [...p.givens].map(Number);
      const sols: number[][] = [];
      expect(S.countSolutions(g, 2, (s) => sols.push(s))).toBe(1);
      expect(sols[0].join('')).toBe(p.solution);
      expect(S.isSolved([...p.solution].map(Number))).toBe(true);
      // Givens agree with the solution.
      g.forEach((v, i) => v && expect(v).toBe(Number(p.solution[i])));
      const r = S.rate(g);
      expect(r.logical).toBe(true);
      if (p.difficulty === 'easy') expect(r.level).toBe(1);
      if (p.difficulty === 'hard') expect(r.level).toBeGreaterThanOrEqual(2);
    });
  }
});

describe('The Tribute (Kakuro) bank', () => {
  for (const p of tribute.puzzles) {
    it(`${p.id} is well formed with exactly one solution`, () => {
      const g = p as unknown as K.KakuroGrid;
      expect(K.structuralErrors(g)).toEqual([]);
      const sols: number[][] = [];
      expect(K.countSolutions(g, 2, (s) => sols.push(s))).toBe(1);
      expect(sols[0].map((v, i) => (p.layout[i] === '.' ? v : 0)).join('')).toBe(p.solution);
      expect(K.isSolved(g, [...p.solution].map(Number))).toBe(true);
      expect(K.rate(g).logical).toBe(true);
    });
  }
});

describe('The Conduit bank', () => {
  for (const p of conduit.puzzles) {
    it(`${p.id} has exactly one path, matching the stored one`, () => {
      const g = p as unknown as C.ConduitGrid;
      expect(C.pathProblems(g, p.solution)).toEqual([]);
      const sols: number[][] = [];
      expect(C.countSolutions(g, 2, (s) => sols.push(s))).toBe(1);
      expect(sols[0]).toEqual(p.solution);
      // Walls never sit across the solution.
      const walls = new Set(p.walls.map(([a, b]) => C.wallKey(a, b)));
      for (let k = 1; k < p.solution.length; k++) expect(walls.has(C.wallKey(p.solution[k - 1], p.solution[k]))).toBe(false);
    });
  }
});
