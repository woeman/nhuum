// Kakuro: white cells take 1–9; each run of white cells (across or down) must
// add up to its clue and never repeat a digit.
//
// A board is `rows × cols` cells, row-major. `layout[i]` is '#' for a block and
// '.' for a white cell. Clue sums live on blocks: `across[i]` is the sum of the
// run to the right of block i, `down[i]` the run below it.

import { popcount, shuffle } from '../../core/rng.ts';

export interface KakuroGrid {
  rows: number;
  cols: number;
  layout: string;
  across: Record<number, number>;
  down: Record<number, number>;
}

export interface Run {
  dir: 'across' | 'down';
  clue: number; // index of the block holding the sum
  sum: number;
  cells: number[];
}

const bit = (d: number) => 1 << d;

/** masks[k][s]: every set of k distinct digits (as a bitmask) summing to s. */
export const COMBOS: number[][][] = (() => {
  const t: number[][][] = [...Array(10)].map(() => [...Array(46)].map(() => [] as number[]));
  for (let m = 0; m < 512; m++) {
    const mask = m << 1;
    let s = 0;
    for (let d = 1; d <= 9; d++) if (mask & bit(d)) s += d;
    t[popcount(mask)][s].push(mask);
  }
  return t;
})();

export const isWhite = (g: { layout: string }, i: number) => g.layout[i] === '.';

/** The runs of a layout, with the sums from the clues (0 when a clue is missing). */
export function runsOf(g: KakuroGrid): Run[] {
  const runs: Run[] = [];
  const { rows, cols } = g;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      if (isWhite(g, i)) continue;
      const a: number[] = [];
      for (let cc = c + 1; cc < cols && isWhite(g, r * cols + cc); cc++) a.push(r * cols + cc);
      if (a.length) runs.push({ dir: 'across', clue: i, sum: g.across[i] ?? 0, cells: a });
      const d: number[] = [];
      for (let rr = r + 1; rr < rows && isWhite(g, rr * cols + c); rr++) d.push(rr * cols + c);
      if (d.length) runs.push({ dir: 'down', clue: i, sum: g.down[i] ?? 0, cells: d });
    }
  }
  return runs;
}

/** Problems with the shape itself: white cells off the board's clue edge, short runs, missing clues. */
export function structuralErrors(g: KakuroGrid): string[] {
  const errs: string[] = [];
  if (g.layout.length !== g.rows * g.cols) errs.push('layout size');
  const runs = runsOf(g);
  const inA = new Map<number, Run>();
  const inD = new Map<number, Run>();
  for (const run of runs) {
    if (run.cells.length < 2) errs.push(`run at ${run.clue} ${run.dir} shorter than 2`);
    if (run.cells.length > 9) errs.push(`run at ${run.clue} ${run.dir} longer than 9`);
    if (!COMBOS[run.cells.length]?.[run.sum]?.length) errs.push(`impossible sum ${run.sum} for ${run.cells.length} cells`);
    for (const c of run.cells) (run.dir === 'across' ? inA : inD).set(c, run);
  }
  for (let i = 0; i < g.layout.length; i++) {
    if (!isWhite(g, i)) continue;
    if (!inA.has(i) || !inD.has(i)) errs.push(`cell ${i} not in both runs`);
  }
  return errs;
}

/** Cells that break a rule right now: a repeated digit in a run, or a full run with the wrong sum. */
export function conflicts(g: KakuroGrid, values: readonly number[]): Set<number> {
  const bad = new Set<number>();
  for (const run of runsOf(g)) {
    const seen = new Map<number, number>();
    let sum = 0;
    let full = true;
    for (const c of run.cells) {
      const v = values[c];
      if (!v) {
        full = false;
        continue;
      }
      sum += v;
      const prev = seen.get(v);
      if (prev !== undefined) {
        bad.add(prev);
        bad.add(c);
      } else seen.set(v, c);
    }
    if (full && sum !== run.sum) for (const c of run.cells) bad.add(c);
    if (!full && sum >= run.sum) for (const c of run.cells) if (values[c]) bad.add(c);
  }
  return bad;
}

export function isSolved(g: KakuroGrid, values: readonly number[]): boolean {
  for (let i = 0; i < g.layout.length; i++) {
    if (isWhite(g, i) && !(values[i] >= 1 && values[i] <= 9)) return false;
  }
  return conflicts(g, values).size === 0 && structuralErrors(g).length === 0;
}

/** Digits that can still go in a run given what is used and what is left. */
function feasibleDigits(remainingSum: number, remainingCells: number, used: number): number {
  if (remainingCells === 0) return 0;
  if (remainingSum < 0 || remainingSum > 45) return 0;
  let m = 0;
  for (const c of COMBOS[remainingCells][remainingSum]) if (!(c & used)) m |= c;
  return m;
}

/** Count solutions up to `limit`. Values are indexed like the layout. */
export function countSolutions(g: KakuroGrid, limit = 2, onSolution?: (v: number[]) => void, order?: () => number): number {
  const runs = runsOf(g);
  const n = g.layout.length;
  const vals = new Array(n).fill(0);
  const cellRuns: number[][] = [...Array(n)].map(() => []);
  runs.forEach((run, k) => run.cells.forEach((c) => cellRuns[c].push(k)));
  const used = runs.map(() => 0);
  const left = runs.map((r) => r.sum);
  const open = runs.map((r) => r.cells.length);
  const whites = [...Array(n).keys()].filter((i) => isWhite(g, i));
  let found = 0;

  const candidates = (i: number): number => {
    let m = 0x3fe;
    for (const k of cellRuns[i]) m &= feasibleDigits(left[k], open[k], used[k]);
    return m;
  };

  const step = (): boolean => {
    let best = -1;
    let bestMask = 0;
    let bestCount = 10;
    for (const i of whites) {
      if (vals[i]) continue;
      const m = candidates(i);
      const c = popcount(m);
      if (c < bestCount) {
        best = i;
        bestMask = m;
        bestCount = c;
        if (c <= 1) break;
      }
    }
    if (best < 0) {
      found++;
      onSolution?.(vals.slice());
      return found >= limit;
    }
    if (bestCount === 0) return false;
    const ds: number[] = [];
    for (let d = 1; d <= 9; d++) if (bestMask & bit(d)) ds.push(d);
    if (order) shuffle(ds, order);
    for (const d of ds) {
      vals[best] = d;
      for (const k of cellRuns[best]) {
        used[k] |= bit(d);
        left[k] -= d;
        open[k]--;
      }
      if (step()) return true;
      for (const k of cellRuns[best]) {
        used[k] &= ~bit(d);
        left[k] += d;
        open[k]++;
      }
      vals[best] = 0;
    }
    return false;
  };
  if (structuralErrors(g).length) return 0;
  step();
  return found;
}

/**
 * Fill a layout with random digits that never repeat within a run (sums ignored).
 * Used by the generator; returns null if the shape cannot be filled.
 */
export function randomFill(g: Pick<KakuroGrid, 'rows' | 'cols' | 'layout'>, r: () => number): number[] | null {
  const shape: KakuroGrid = { ...g, across: {}, down: {} };
  const runs = runsOf(shape);
  const n = g.layout.length;
  const vals = new Array(n).fill(0);
  const cellRuns: number[][] = [...Array(n)].map(() => []);
  runs.forEach((run, k) => run.cells.forEach((c) => cellRuns[c].push(k)));
  const used = runs.map(() => 0);
  const whites = shuffle([...Array(n).keys()].filter((i) => g.layout[i] === '.'), r);
  let nodes = 0;
  const step = (idx: number): boolean => {
    if (++nodes > 20000) return false;
    if (idx === whites.length) return true;
    const i = whites[idx];
    const ds = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9], r);
    for (const d of ds) {
      if (cellRuns[i].some((k) => used[k] & bit(d))) continue;
      vals[i] = d;
      for (const k of cellRuns[i]) used[k] |= bit(d);
      if (step(idx + 1)) return true;
      for (const k of cellRuns[i]) used[k] &= ~bit(d);
      vals[i] = 0;
    }
    return false;
  };
  return step(0) ? vals : null;
}

/** Clues for a filled layout. */
export function cluesFor(g: Pick<KakuroGrid, 'rows' | 'cols' | 'layout'>, vals: readonly number[]): KakuroGrid {
  const out: KakuroGrid = { ...g, across: {}, down: {} };
  for (const run of runsOf(out)) {
    const s = run.cells.reduce((a, c) => a + vals[c], 0);
    (run.dir === 'across' ? out.across : out.down)[run.clue] = s;
  }
  return out;
}

export interface KakuroRating {
  logical: boolean;
  /** Passes of whole-run reasoning needed. */
  passes: number;
  /** Cells that needed a cross-run deduction (more than one pass). */
  whiteCells: number;
}

/**
 * Human-style solve: for every run, keep only digits that appear in some
 * assignment of the run consistent with every cell's candidates. Repeat until
 * nothing changes. Solving this way needs no guessing.
 */
export function rate(g: KakuroGrid): KakuroRating {
  const runs = runsOf(g);
  const n = g.layout.length;
  const cand = new Array(n).fill(0);
  const whites = [...Array(n).keys()].filter((i) => isWhite(g, i));
  for (const i of whites) cand[i] = 0x3fe;
  let passes = 0;
  for (;;) {
    passes++;
    let changed = false;
    for (const run of runs) {
      const possible = run.cells.map(() => 0);
      const k = run.cells.length;
      const assign = (idx: number, usedMask: number, sum: number, picks: number[]) => {
        if (sum > run.sum) return;
        if (idx === k) {
          if (sum === run.sum) picks.forEach((d, j) => (possible[j] |= bit(d)));
          return;
        }
        const m = cand[run.cells[idx]] & ~usedMask;
        for (let d = 1; d <= 9; d++) {
          if (!(m & bit(d))) continue;
          picks.push(d);
          assign(idx + 1, usedMask | bit(d), sum + d, picks);
          picks.pop();
        }
      };
      assign(0, 0, 0, []);
      run.cells.forEach((c, j) => {
        const next = cand[c] & possible[j];
        if (next !== cand[c]) {
          cand[c] = next;
          changed = true;
        }
      });
    }
    if (!changed || passes > 60) break;
  }
  const logical = whites.every((i) => popcount(cand[i]) === 1);
  return { logical, passes, whiteCells: whites.length };
}
