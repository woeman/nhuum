// Sudoku of any box shape: the quick 6×6 Order (2×3 boxes) uses this. The
// classic 9×9 bank keeps its own solver (solver.ts), which is untouched; the
// tests cross-check the two on the 9×9 bank so neither can drift.
//
// A grid is size² numbers, row-major, 0 for an empty cell. Digits run 1..size.

import { popcount, shuffle } from '../../core/rng.ts';

export interface Geometry {
  size: number;
  boxRows: number;
  boxCols: number;
  cells: number;
  /** Bits 1..size set. */
  all: number;
  /** Rows, then columns, then boxes. */
  units: number[][];
  peers: number[][];
  boxOf: (i: number) => number;
}

const cache = new Map<string, Geometry>();

/** The geometry for a size×size grid with boxRows×boxCols boxes. */
export function geometry(size: number, boxRows: number, boxCols: number): Geometry {
  const id = `${size}:${boxRows}x${boxCols}`;
  const hit = cache.get(id);
  if (hit) return hit;
  if (boxRows * boxCols !== size) throw new Error(`boxes ${boxRows}×${boxCols} do not tile ${size}`);
  const cells = size * size;
  const boxOf = (i: number) => Math.floor(Math.floor(i / size) / boxRows) * (size / boxCols) + Math.floor((i % size) / boxCols);
  const units: number[][] = [];
  for (let r = 0; r < size; r++) units.push([...Array(size)].map((_, c) => r * size + c));
  for (let c = 0; c < size; c++) units.push([...Array(size)].map((_, r) => r * size + c));
  for (let b = 0; b < size; b++) units.push([...Array(cells).keys()].filter((i) => boxOf(i) === b));
  const peers = [...Array(cells)].map((_, i) => {
    const s = new Set<number>();
    for (const u of units) if (u.includes(i)) for (const j of u) if (j !== i) s.add(j);
    return [...s];
  });
  let all = 0;
  for (let d = 1; d <= size; d++) all |= 1 << d;
  const g: Geometry = { size, boxRows, boxCols, cells, all, units, peers, boxOf };
  cache.set(id, g);
  return g;
}

/** The quick Order: 6×6, boxes two rows tall and three columns wide. */
export const SIX = geometry(6, 2, 3);

const bit = (d: number) => 1 << d;
const digitsOf = (mask: number, size: number) => {
  const out: number[] = [];
  for (let d = 1; d <= size; d++) if (mask & bit(d)) out.push(d);
  return out;
};

/** Cells whose value repeats in a row, column or box. */
export function conflicts(G: Geometry, grid: readonly number[]): Set<number> {
  const bad = new Set<number>();
  for (const u of G.units) {
    const seen = new Map<number, number>();
    for (const i of u) {
      const v = grid[i];
      if (!v) continue;
      const prev = seen.get(v);
      if (prev !== undefined) {
        bad.add(prev);
        bad.add(i);
      } else seen.set(v, i);
    }
  }
  return bad;
}

export function isSolved(G: Geometry, grid: readonly number[]): boolean {
  if (grid.length !== G.cells) return false;
  for (const v of grid) if (!(Number.isInteger(v) && v >= 1 && v <= G.size)) return false;
  return conflicts(G, grid).size === 0;
}

/** Exhaustive count of solutions up to `limit` (2 proves uniqueness). */
export function countSolutions(G: Geometry, givens: readonly number[], limit = 2, onSolution?: (g: number[]) => void, order?: () => number): number {
  if (givens.length !== G.cells) return 0;
  const g = givens.slice();
  const used = new Array(G.units.length).fill(0);
  const unitsOf = [...Array(G.cells)].map((_, i) => [Math.floor(i / G.size), G.size + (i % G.size), 2 * G.size + G.boxOf(i)]);
  for (let i = 0; i < G.cells; i++) {
    const v = g[i];
    if (!v) continue;
    if (!(v >= 1 && v <= G.size)) return 0;
    for (const u of unitsOf[i]) {
      if (used[u] & bit(v)) return 0;
      used[u] |= bit(v);
    }
  }
  let found = 0;
  const step = (): boolean => {
    let best = -1;
    let bestMask = 0;
    let bestCount = 99;
    for (let i = 0; i < G.cells; i++) {
      if (g[i]) continue;
      const [a, b, c] = unitsOf[i];
      const m = G.all & ~(used[a] | used[b] | used[c]);
      const n = popcount(m);
      if (n < bestCount) {
        best = i;
        bestMask = m;
        bestCount = n;
        if (n <= 1) break;
      }
    }
    if (best < 0) {
      found++;
      onSolution?.(g.slice());
      return found >= limit;
    }
    if (bestCount === 0) return false;
    const ds = digitsOf(bestMask, G.size);
    if (order) shuffle(ds, order);
    for (const d of ds) {
      g[best] = d;
      for (const u of unitsOf[best]) used[u] |= bit(d);
      if (step()) return true;
      for (const u of unitsOf[best]) used[u] &= ~bit(d);
      g[best] = 0;
    }
    return false;
  };
  step();
  return found;
}

export function randomSolution(G: Geometry, r: () => number): number[] {
  let out: number[] = [];
  countSolutions(G, new Array(G.cells).fill(0), 1, (s) => (out = s), r);
  return out;
}

export interface GridRating {
  /** Solved without guessing by the steps below. */
  logical: boolean;
  /** 1: singles only. 2: needed locked candidates or a naked pair. */
  level: number;
  advancedSteps: number;
  /** How many singles were on offer, on average, each time one was taken. A higher number is a gentler grid. */
  choice: number;
}

/** Solve like a person, simplest step first; the hardest step needed is the honest difficulty. */
export function rate(G: Geometry, givens: readonly number[]): GridRating {
  const g = givens.slice();
  const cand = new Array(G.cells).fill(0);
  for (let i = 0; i < G.cells; i++) {
    if (g[i]) continue;
    let m = G.all;
    for (const p of G.peers[i]) if (g[p]) m &= ~bit(g[p]);
    cand[i] = m;
  }
  let level = 0;
  let advancedSteps = 0;
  let offered = 0;
  let taken = 0;
  const place = (i: number, d: number) => {
    g[i] = d;
    cand[i] = 0;
    for (const p of G.peers[i]) cand[p] &= ~bit(d);
  };
  const singles = (): Array<[number, number]> => {
    const out = new Map<number, number>();
    for (let i = 0; i < G.cells; i++) if (!g[i] && popcount(cand[i]) === 1) out.set(i, digitsOf(cand[i], G.size)[0]);
    for (const u of G.units) {
      for (let d = 1; d <= G.size; d++) {
        if (u.some((i) => g[i] === d)) continue;
        const where = u.filter((i) => !g[i] && cand[i] & bit(d));
        if (where.length === 1) out.set(where[0], d);
      }
    }
    return [...out];
  };
  const locked = (): boolean => {
    for (const box of G.units.slice(2 * G.size)) {
      for (let d = 1; d <= G.size; d++) {
        const cells = box.filter((i) => !g[i] && cand[i] & bit(d));
        if (cells.length < 2) continue;
        for (const lineOf of [(i: number) => Math.floor(i / G.size), (i: number) => G.size + (i % G.size)]) {
          const l = lineOf(cells[0]);
          if (!cells.every((i) => lineOf(i) === l)) continue;
          let changed = false;
          for (const i of G.units[l]) if (!box.includes(i) && !g[i] && cand[i] & bit(d)) (cand[i] &= ~bit(d)), (changed = true);
          if (changed) return true;
        }
      }
    }
    for (const line of G.units.slice(0, 2 * G.size)) {
      for (let d = 1; d <= G.size; d++) {
        const cells = line.filter((i) => !g[i] && cand[i] & bit(d));
        if (cells.length < 2) continue;
        const b = G.boxOf(cells[0]);
        if (!cells.every((i) => G.boxOf(i) === b)) continue;
        let changed = false;
        for (const i of G.units[2 * G.size + b]) if (!line.includes(i) && !g[i] && cand[i] & bit(d)) (cand[i] &= ~bit(d)), (changed = true);
        if (changed) return true;
      }
    }
    for (const u of G.units) {
      const pairs = u.filter((i) => !g[i] && popcount(cand[i]) === 2);
      for (let a = 0; a < pairs.length; a++)
        for (let b = a + 1; b < pairs.length; b++) {
          if (cand[pairs[a]] !== cand[pairs[b]]) continue;
          const m = cand[pairs[a]];
          let changed = false;
          for (const i of u) if (i !== pairs[a] && i !== pairs[b] && !g[i] && cand[i] & m) (cand[i] &= ~m), (changed = true);
          if (changed) return true;
        }
    }
    return false;
  };
  for (;;) {
    if (g.every((v) => v)) break;
    if (cand.some((m, i) => !g[i] && m === 0)) break;
    const s = singles();
    if (s.length) {
      offered += s.length;
      taken++;
      level = Math.max(level, 1);
      place(s[0][0], s[0][1]);
      continue;
    }
    if (locked()) {
      level = 2;
      advancedSteps++;
      continue;
    }
    break;
  }
  return { logical: isSolved(G, g), level, advancedSteps, choice: taken ? offered / taken : 0 };
}
