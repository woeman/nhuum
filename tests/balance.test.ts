// The Easy balance pass: the quick 6×6 Order, the retuned Easy Conduit
// progression, and the guarantees that keep old saves and records valid.
import { describe, expect, it } from 'vitest';
import order from '../src/content/banks/order.json';
import conduit from '../src/content/banks/conduit.json';
import * as G from '../src/puzzles/sudoku/grid.ts';
import * as S from '../src/puzzles/sudoku/solver.ts';
import * as C from '../src/puzzles/conduit/solver.ts';
import { conduitDecisions } from '../src/puzzles/conduit/rate.ts';
import { computeProgress } from '../src/core/progression.ts';
import { dailyPick } from '../src/core/daily.ts';
import { RITUALS } from '../src/puzzles/registry.ts';
import { order as orderRitual } from '../src/puzzles/sudoku/ritual.ts';
import { kindLabel, puzzleKey } from '../src/puzzles/types.ts';
import type { CompletionRecord } from '../src/core/storage.ts';

const quick = order.puzzles.filter((p) => 'size' in p) as Array<{ id: string; v: number; givens: string; solution: string; size: number }>;
const classic = order.puzzles.filter((p) => !('size' in p));
const digits = (s: string) => [...s].map(Number);

describe('6×6 Sudoku rules (2×3 boxes)', () => {
  const sol = digits(quick[0].solution);
  it('has 6 rows, 6 columns and 6 boxes of two rows by three columns', () => {
    expect(G.SIX.units).toHaveLength(18);
    for (const u of G.SIX.units) expect(u).toHaveLength(6);
    expect(G.SIX.units[12]).toEqual([0, 1, 2, 6, 7, 8]);
    expect(G.SIX.units[13]).toEqual([3, 4, 5, 9, 10, 11]);
    for (const p of G.SIX.peers) expect(p).toHaveLength(12);
  });
  it('accepts a valid grid and rejects invalid ones', () => {
    expect(G.isSolved(G.SIX, sol)).toBe(true);
    const row = sol.slice();
    row[1] = row[0];
    expect(G.isSolved(G.SIX, row)).toBe(false);
    expect(G.isSolved(G.SIX, sol.map((v) => (v === 6 ? 7 : v)))).toBe(false);
    expect(G.isSolved(G.SIX, sol.slice(0, 35))).toBe(false);
    const empty = sol.slice();
    empty[10] = 0;
    expect(G.isSolved(G.SIX, empty)).toBe(false);
  });
  it('marks a box conflict that is in neither the same row nor column', () => {
    const g = new Array(36).fill(0);
    g[0] = 4;
    g[8] = 4; // row 1, column 3: same 2×3 box as cell 0
    expect([...G.conflicts(G.SIX, g)].sort((a, b) => a - b)).toEqual([0, 8]);
    const h = new Array(36).fill(0);
    h[0] = 4;
    h[15] = 4; // row 2, column 3: a different box
    expect(G.conflicts(G.SIX, h).size).toBe(0);
  });
  it('finds no solution for contradictory givens and many for an empty grid', () => {
    const bad = new Array(36).fill(0);
    bad[0] = 1;
    bad[7] = 1;
    expect(G.countSolutions(G.SIX, bad)).toBe(0);
    expect(G.countSolutions(G.SIX, new Array(36).fill(0), 2)).toBe(2);
  });
  it('agrees with the classic solver on 9×9 grids (cross-check of the generic engine)', () => {
    const NINE = G.geometry(9, 3, 3);
    for (const p of classic.filter((_, k) => k % 15 === 0)) {
      const g = digits(p.givens);
      expect(G.countSolutions(NINE, g, 2)).toBe(S.countSolutions(g, 2));
      const broken = g.slice();
      broken[broken.indexOf(0)] = 0; // unchanged copy still unique
      broken[g.findIndex((v) => v)] = 0; // one given removed: may stop being unique
      expect(G.countSolutions(NINE, broken, 2)).toBe(S.countSolutions(broken, 2));
      expect(G.isSolved(NINE, digits(p.solution))).toBe(true);
    }
  });
});

describe('The quick 6×6 Order bank', () => {
  it('ids are stable and unique, and none collide with the 9×9 bank', () => {
    const ids = order.puzzles.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    quick.forEach((p, k) => expect(p.id).toBe(`order-6e${String(k + 1).padStart(3, '0')}`));
  });
  for (const p of quick) {
    it(`${p.id}: exactly one solution, matching the stored one; singles only; 16–20 open cells`, () => {
      const g = digits(p.givens);
      expect(g).toHaveLength(36);
      const sols: number[][] = [];
      expect(G.countSolutions(G.SIX, g, 2, (s) => sols.push(s))).toBe(1);
      expect(sols[0].join('')).toBe(p.solution);
      expect(G.isSolved(G.SIX, digits(p.solution))).toBe(true);
      g.forEach((v, i) => v && expect(v).toBe(Number(p.solution[i])));
      const r = G.rate(G.SIX, g);
      expect(r.logical).toBe(true);
      expect(r.level).toBe(1);
      const open = g.filter((v) => !v).length;
      expect(open).toBeGreaterThanOrEqual(16);
      expect(open).toBeLessThanOrEqual(20);
      // Givens are 180°-symmetric, like the 9×9 bank.
      g.forEach((v, i) => expect(!!v).toBe(!!g[35 - i]));
    });
  }
  it('is labelled with its size wherever a puzzle is named', () => {
    expect(kindLabel(orderRitual, quick[0] as never)).toBe('Quick Sudoku 6×6');
    expect(kindLabel(orderRitual, classic[0] as never)).toBe('Classic Sudoku 9×9');
  });
  it('board state is 36 cells for 6×6 and 81 for 9×9, and saves of the wrong size are refused', () => {
    const q = orderRitual.initialState(quick[0] as never);
    expect(q.values).toHaveLength(36);
    expect(orderRitual.initialState(classic[0] as never).values).toHaveLength(81);
    expect(orderRitual.restoreState(quick[0] as never, orderRitual.initialState(classic[0] as never))).toBeNull();
    expect(orderRitual.restoreState(quick[0] as never, q)).not.toBeNull();
    expect(orderRitual.isSolved(quick[0] as never, { ...q, values: digits(quick[0].solution) })).toBe(true);
  });
});

describe('daily pick: quick play on Easy days', () => {
  // EPOCH 2026-11-23 is day 0 (Tribute); with four rituals 2026-11-24 (Tuesday, easy) is an Order day; 2026-12-02 (Wednesday, medium) too.
  it('an Easy Order daily is always the quick 6×6', () => {
    for (const key of ['2026-11-24', '2026-12-01', '2026-12-08', '2027-01-05']) {
      const pick = dailyPick(RITUALS, key, new Set());
      if (pick.ritual.id !== 'order' || pick.puzzle.difficulty !== 'easy') continue;
      expect((pick.puzzle as { size?: number }).size).toBe(6);
    }
    expect((dailyPick(RITUALS, '2026-11-24', new Set()).puzzle as { size?: number }).size).toBe(6);
  });
  it('Medium and Hard Order dailies stay classic 9×9', () => {
    const p = dailyPick(RITUALS, '2026-12-02', new Set());
    expect(p.ritual.id).toBe('order');
    expect(p.puzzle.difficulty).toBe('medium');
    expect((p.puzzle as { size?: number }).size).toBeUndefined();
  });
  it('never features a puzzle answered at an earlier version', () => {
    const first = dailyPick(RITUALS, '2026-11-24', new Set());
    const again = dailyPick(RITUALS, '2026-11-24', new Set(), Infinity, new Set([`order:${first.puzzle.id}`]));
    expect(again.puzzle.id).not.toBe(first.puzzle.id);
  });
});

describe('The Easy Conduit progression', () => {
  const easy = conduit.puzzles.filter((p) => p.difficulty === 'easy') as unknown as Array<C.ConduitGrid & { id: string; v: number; solution: number[]; rating: { decisions: number } }>;
  it('keeps the approachable opening (chambers 1–5) exactly as shipped', () => {
    for (const p of easy.slice(0, 5)) expect(p.v).toBe(1);
  });
  it('asks for real decisions from chamber 6 on, without reaching Medium', () => {
    for (const p of easy) {
      const n = Number(p.id.slice(-3));
      const d = conduitDecisions(p).decisions;
      expect(p.rating.decisions).toBe(d);
      if (n > 5 && n <= 15) expect([n, d >= 5 && d <= 8]).toEqual([n, true]);
      if (n > 15) expect([n, d >= 6 && d <= 9]).toEqual([n, true]);
    }
    const medium = (conduit.puzzles.filter((p) => p.difficulty === 'medium') as never[]).map((p) => conduitDecisions(p).decisions).sort((a, b) => a - b);
    const easyLater = easy.slice(5).map((p) => conduitDecisions(p).decisions).sort((a, b) => a - b);
    expect(easyLater[easyLater.length >> 1]).toBeLessThan(medium[medium.length >> 1]);
  });
  it('keeps board sizes (5×5 and 6×5) and at most 2 walls', () => {
    for (const p of easy) {
      expect([25, 30]).toContain(p.rows * p.cols);
      expect(p.walls.length).toBeLessThanOrEqual(2);
    }
  });
  it('the rater sees no decisions on a corridor and some on an open board', () => {
    // A 1×5 corridor: the line can only go one way.
    expect(conduitDecisions({ rows: 1, cols: 5, walls: [], checkpoints: { 0: 1, 4: 2 }, solution: [0, 1, 2, 3, 4] }).decisions).toBe(0);
    // A 3×3 snake from a corner with only the ends marked: the first steps are open choices.
    expect(conduitDecisions({ rows: 3, cols: 3, walls: [], checkpoints: { 0: 1, 8: 2 }, solution: [0, 1, 2, 5, 4, 3, 6, 7, 8] }).decisions).toBeGreaterThan(0);
  });
});

describe('saves and records survive the rebalance', () => {
  const rec = (key: string, extra: Partial<CompletionRecord> = {}): CompletionRecord => {
    const [ritual, rest] = key.split(':');
    const [puzzleId, v] = rest.split('@');
    return { sessionId: key, key, ritual, puzzleId, v: Number(v), difficulty: 'easy', at: 1_800_000_000_000, elapsedMs: 60_000, hints: 0, numerals: 'dual', eligible: true, ...extra };
  };
  it('a retuned chamber answered at v1 still counts as answered, and the tribute still counts', () => {
    const retuned = conduit.puzzles.find((p) => p.difficulty === 'easy' && p.v === 2)!;
    const prog = computeProgress([rec(`conduit:${retuned.id}@1`)]);
    expect(prog.clearance).toBe(1);
    expect(prog.solvedKeys.has(`conduit:${retuned.id}@1`)).toBe(true);
    expect(prog.answeredIds.has(`conduit:${retuned.id}`)).toBe(true);
    // The new version is a different puzzle: answering it is a fresh first answer.
    expect(prog.solvedKeys.has(puzzleKey('conduit', retuned as never))).toBe(false);
    const both = computeProgress([rec(`conduit:${retuned.id}@1`), rec(`conduit:${retuned.id}@2`, { sessionId: 'b' })]);
    expect(both.clearance).toBe(2);
  });
  it('every 9×9 Order puzzle keeps its id and version, so old 9×9 answers still match', () => {
    for (const p of classic) expect(p.v).toBe(1);
  });
  it('order-steady keeps a separate pace for the 6×6 grid', () => {
    const o = (n: number, id: string, ms: number) => rec(`order:${id}@1`, { sessionId: `o${n}`, elapsedMs: ms, at: 1_800_000_000_000 + n });
    // Three 9×9 at 10 min, then three 6×6 at 2 min: each within its own median.
    const list = [o(1, 'order-e001', 600_000), o(2, 'order-e002', 600_000), o(3, 'order-e003', 600_000), o(4, 'order-6e001', 120_000), o(5, 'order-6e002', 120_000), o(6, 'order-6e003', 120_000)];
    expect(computeProgress(list).masteryMetrics['order-steady']).toBe(6);
  });
});
