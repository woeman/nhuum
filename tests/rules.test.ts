// Rule engines against deliberately invalid and unsolvable fixtures.
import { describe, expect, it } from 'vitest';
import * as S from '../src/puzzles/sudoku/solver.ts';
import * as K from '../src/puzzles/kakuro/solver.ts';
import * as C from '../src/puzzles/conduit/solver.ts';
import order from '../src/content/banks/order.json';
import conduit from '../src/content/banks/conduit.json';

// A classic 9×9 grid (the quick 6×6 grids, which come first in the bank, are tested in balance.test.ts).
const solved = [...order.puzzles.find((p) => !('size' in p))!.solution].map(Number);

describe('Sudoku rules', () => {
  it('accepts a valid grid and rejects every kind of invalid one', () => {
    expect(S.isSolved(solved)).toBe(true);
    const dupRow = solved.slice();
    [dupRow[0], dupRow[1]] = [dupRow[1], dupRow[1]];
    expect(S.isSolved(dupRow)).toBe(false);
    const empty = solved.slice();
    empty[40] = 0;
    expect(S.isSolved(empty)).toBe(false);
    const outOfRange = solved.slice();
    outOfRange[3] = 10;
    expect(S.isSolved(outOfRange)).toBe(false);
    expect(S.isSolved(solved.slice(0, 80))).toBe(false);
  });
  it('marks both cells of a conflict in a row, column or box', () => {
    const g = new Array(81).fill(0);
    g[0] = 5;
    g[8] = 5; // row
    g[72] = 5; // column
    g[10] = 5; // box
    expect([...S.conflicts(g)].sort((a, b) => a - b)).toEqual([0, 8, 10, 72]);
  });
  it('finds no solution for contradictory givens and many for an empty grid', () => {
    const bad = new Array(81).fill(0);
    bad[0] = 1;
    bad[1] = 1;
    expect(S.countSolutions(bad)).toBe(0);
    expect(S.countSolutions(new Array(81).fill(0), 2)).toBe(2);
  });
  it('a valid alternative is impossible for a unique puzzle, but rules accept any valid fill', () => {
    // Rules, not the stored answer, decide completion: swapping two digits everywhere keeps a grid valid.
    const swapped = solved.map((v) => (v === 1 ? 2 : v === 2 ? 1 : v));
    expect(S.isSolved(swapped)).toBe(true);
  });
});

describe('Kakuro rules', () => {
  // 3×3: one block corner, a 2×2 of white cells.
  const g: K.KakuroGrid = { rows: 3, cols: 3, layout: '####..#..', across: { 3: 3, 6: 7 }, down: { 1: 4, 2: 6 } };
  it('solves a tiny board uniquely', () => {
    const sols: number[][] = [];
    expect(K.countSolutions(g, 2, (s) => sols.push(s))).toBe(1);
    expect([sols[0][4], sols[0][5], sols[0][7], sols[0][8]]).toEqual([1, 2, 3, 4]);
  });
  it('rejects repeats and wrong sums', () => {
    const v = new Array(9).fill(0);
    v[4] = 1;
    v[5] = 1;
    expect(K.conflicts(g, v).has(4)).toBe(true);
    const full = [0, 0, 0, 0, 2, 1, 0, 2, 5];
    expect(K.isSolved(g, full)).toBe(false);
    expect(K.isSolved(g, [0, 0, 0, 0, 1, 2, 0, 3, 4])).toBe(true);
  });
  it('flags impossible sums and length-one runs as structural errors', () => {
    expect(K.structuralErrors({ ...g, across: { 3: 2, 6: 7 } })).not.toEqual([]);
    expect(K.structuralErrors({ rows: 2, cols: 2, layout: '###.', across: { 2: 1 }, down: { 1: 1 } })).not.toEqual([]);
  });
  it('an unsolvable clue set has no solutions', () => {
    expect(K.countSolutions({ ...g, across: { 3: 3, 6: 17 } })).toBe(0);
  });
});

describe('Conduit rules', () => {
  const p = conduit.puzzles[0] as unknown as C.ConduitGrid & { solution: number[] };
  it('accepts the solution', () => expect(C.isSolved(p, p.solution)).toBe(true));
  it('rejects a path that skips a cell', () => expect(C.pathProblems(p, p.solution.slice(0, -1))).toContain('coverage'));
  it('rejects a repeat', () => expect(C.pathProblems(p, [...p.solution.slice(0, 3), p.solution[1], ...p.solution.slice(3)])).toContain('repeat'));
  it('rejects a jump or diagonal', () => {
    const jumped = p.solution.slice();
    [jumped[2], jumped[5]] = [jumped[5], jumped[2]];
    expect(C.pathProblems(p, jumped)).toContain('adjacency');
  });
  it('rejects a path that does not start on 1', () => expect(C.pathProblems(p, p.solution.slice().reverse())).toContain('start'));
  it('rejects passing through a wall', () => {
    const g: C.ConduitGrid = { rows: 1, cols: 3, checkpoints: { 0: 1, 2: 2 }, walls: [[0, 1]] };
    expect(C.pathProblems(g, [0, 1, 2])).toContain('adjacency');
    expect(C.countSolutions(g)).toBe(0);
  });
  it('rejects checkpoints out of order', () => {
    const g: C.ConduitGrid = { rows: 1, cols: 4, checkpoints: { 0: 1, 1: 3, 2: 2, 3: 4 }, walls: [] };
    expect(C.pathProblems(g, [0, 1, 2, 3])).toContain('order');
    expect(C.countSolutions(g)).toBe(0);
  });
  it('accepts every valid path where several exist', () => {
    // 2×2 with only start and end marked: both routes around are valid... here exactly one exists, then a 2×3 with two.
    const g: C.ConduitGrid = { rows: 2, cols: 3, checkpoints: { 0: 1, 3: 2 }, walls: [] };
    const sols: number[][] = [];
    C.countSolutions(g, 10, (s) => sols.push(s));
    expect(sols.length).toBeGreaterThanOrEqual(1);
    for (const s of sols) expect(C.isSolved(g, s)).toBe(true);
  });
  it('generates Hamiltonian paths that are valid', () => {
    let seed = 1;
    const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let k = 0; k < 20; k++) {
      const path = C.randomHamiltonianPath(5, 6, r);
      expect(new Set(path).size).toBe(30);
      for (let i = 1; i < path.length; i++) expect(C.neighbours({ rows: 5, cols: 6 }, path[i - 1])).toContain(path[i]);
    }
  });
});
