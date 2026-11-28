// Classic 9×9 Sudoku: exhaustive solver (for uniqueness), rule checks and a
// human-technique rater used to label difficulty honestly.
//
// A grid is 81 numbers, row-major, 0 for an empty cell.

import { popcount, shuffle } from '../../core/rng.ts';

export const ALL = 0x3fe; // bits 1..9
export const rowOf = (i: number) => Math.floor(i / 9);
export const colOf = (i: number) => i % 9;
export const boxOf = (i: number) => Math.floor(rowOf(i) / 3) * 3 + Math.floor(colOf(i) / 3);

/** The 27 units (rows, columns, boxes) as lists of cell indexes. */
export const UNITS: number[][] = (() => {
  const u: number[][] = [];
  for (let r = 0; r < 9; r++) u.push([...Array(9)].map((_, c) => r * 9 + c));
  for (let c = 0; c < 9; c++) u.push([...Array(9)].map((_, r) => r * 9 + c));
  for (let b = 0; b < 9; b++) {
    const br = Math.floor(b / 3) * 3;
    const bc = (b % 3) * 3;
    u.push([...Array(9)].map((_, k) => (br + Math.floor(k / 3)) * 9 + bc + (k % 3)));
  }
  return u;
})();

/** For each cell, the 20 other cells that share a unit with it. */
export const PEERS: number[][] = [...Array(81)].map((_, i) => {
  const s = new Set<number>();
  for (const u of UNITS) if (u.includes(i)) for (const j of u) if (j !== i) s.add(j);
  return [...s];
});

const bit = (d: number) => 1 << d;
const digitsOf = (mask: number): number[] => {
  const out: number[] = [];
  for (let d = 1; d <= 9; d++) if (mask & bit(d)) out.push(d);
  return out;
};

/** Cells whose value repeats in a row, column or box (empty cells never conflict). */
export function conflicts(grid: readonly number[]): Set<number> {
  const bad = new Set<number>();
  for (const u of UNITS) {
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

/** True when every cell holds 1–9 and no unit repeats a digit. */
export function isSolved(grid: readonly number[]): boolean {
  if (grid.length !== 81) return false;
  for (const v of grid) if (!(v >= 1 && v <= 9 && Number.isInteger(v))) return false;
  return conflicts(grid).size === 0;
}

/**
 * Count solutions up to `limit` (2 is enough to prove uniqueness).
 * `onSolution` receives each solution found. Digit order can be randomised for generation.
 */
export function countSolutions(
  givens: readonly number[],
  limit = 2,
  onSolution?: (g: number[]) => void,
  order?: () => number,
): number {
  const g = givens.slice();
  const rows = new Array(9).fill(0);
  const cols = new Array(9).fill(0);
  const boxes = new Array(9).fill(0);
  for (let i = 0; i < 81; i++) {
    const v = g[i];
    if (!v) continue;
    const b = bit(v);
    if (rows[rowOf(i)] & b || cols[colOf(i)] & b || boxes[boxOf(i)] & b) return 0;
    rows[rowOf(i)] |= b;
    cols[colOf(i)] |= b;
    boxes[boxOf(i)] |= b;
  }
  let found = 0;
  const step = (): boolean => {
    // Most-constrained empty cell first.
    let best = -1;
    let bestMask = 0;
    let bestCount = 10;
    for (let i = 0; i < 81; i++) {
      if (g[i]) continue;
      const m = ALL & ~(rows[rowOf(i)] | cols[colOf(i)] | boxes[boxOf(i)]);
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
      onSolution?.(g.slice());
      return found >= limit;
    }
    if (bestCount === 0) return false;
    const ds = digitsOf(bestMask);
    if (order) shuffle(ds, order);
    const r = rowOf(best);
    const c = colOf(best);
    const bx = boxOf(best);
    for (const d of ds) {
      const b = bit(d);
      g[best] = d;
      rows[r] |= b;
      cols[c] |= b;
      boxes[bx] |= b;
      if (step()) return true;
      rows[r] &= ~b;
      cols[c] &= ~b;
      boxes[bx] &= ~b;
      g[best] = 0;
    }
    return false;
  };
  step();
  return found;
}

export function solve(givens: readonly number[]): number[] | null {
  let out: number[] | null = null;
  const n = countSolutions(givens, 2, (s) => {
    if (!out) out = s;
  });
  return n >= 1 ? out : null;
}

/** A random complete grid. */
export function randomSolution(r: () => number): number[] {
  let out: number[] = [];
  countSolutions(new Array(81).fill(0), 1, (s) => (out = s), r);
  return out;
}

// ------------------------------------------------------------------ rating

export type Technique = 'naked-single' | 'hidden-single' | 'locked-candidates' | 'naked-pair' | 'hidden-pair' | 'naked-triple' | 'x-wing';
export const TECHNIQUE_LEVEL: Record<Technique, number> = {
  'naked-single': 1,
  'hidden-single': 1,
  'locked-candidates': 2,
  'naked-pair': 2,
  'hidden-pair': 3,
  'naked-triple': 3,
  'x-wing': 4,
};

export interface Rating {
  /** Solved by the logical techniques below, without guessing. */
  logical: boolean;
  /** Hardest technique level needed (1 singles … 4 x-wing). */
  level: number;
  /** How many times a technique above singles was needed. */
  advancedSteps: number;
  used: Partial<Record<Technique, number>>;
}

/**
 * Solve like a person: always take the simplest available step. The hardest step
 * needed is the puzzle's honest difficulty.
 */
export function rate(givens: readonly number[]): Rating {
  const g = givens.slice();
  const cand = new Array(81).fill(0);
  for (let i = 0; i < 81; i++) {
    if (g[i]) continue;
    let m = ALL;
    for (const p of PEERS[i]) if (g[p]) m &= ~bit(g[p]);
    cand[i] = m;
  }
  const used: Partial<Record<Technique, number>> = {};
  let level = 0;
  let advancedSteps = 0;
  const note = (t: Technique) => {
    used[t] = (used[t] ?? 0) + 1;
    level = Math.max(level, TECHNIQUE_LEVEL[t]);
    if (TECHNIQUE_LEVEL[t] > 1) advancedSteps++;
  };
  const place = (i: number, d: number) => {
    g[i] = d;
    cand[i] = 0;
    for (const p of PEERS[i]) cand[p] &= ~bit(d);
  };

  const singles = (): boolean => {
    for (let i = 0; i < 81; i++) {
      if (!g[i] && popcount(cand[i]) === 1) {
        place(i, digitsOf(cand[i])[0]);
        note('naked-single');
        return true;
      }
    }
    for (const u of UNITS) {
      for (let d = 1; d <= 9; d++) {
        let where = -1;
        let n = 0;
        for (const i of u) {
          if (g[i] === d) {
            n = -1;
            break;
          }
          if (!g[i] && cand[i] & bit(d)) {
            n++;
            where = i;
          }
        }
        if (n === 1) {
          place(where, d);
          note('hidden-single');
          return true;
        }
      }
    }
    return false;
  };

  const lockedCandidates = (): boolean => {
    // Pointing: within a box, a digit confined to one row/col removes it from the rest of that line.
    // Claiming: within a line, a digit confined to one box removes it from the rest of the box.
    for (let b = 18; b < 27; b++) {
      const box = UNITS[b];
      for (let d = 1; d <= 9; d++) {
        const cells = box.filter((i) => !g[i] && cand[i] & bit(d));
        if (cells.length < 2) continue;
        for (const line of [rowOf, colOf]) {
          const l = line(cells[0]);
          if (!cells.every((i) => line(i) === l)) continue;
          const unit = line === rowOf ? UNITS[l] : UNITS[9 + l];
          let changed = false;
          for (const i of unit) if (!box.includes(i) && !g[i] && cand[i] & bit(d)) {
            cand[i] &= ~bit(d);
            changed = true;
          }
          if (changed) {
            note('locked-candidates');
            return true;
          }
        }
      }
    }
    for (let u = 0; u < 18; u++) {
      const unit = UNITS[u];
      for (let d = 1; d <= 9; d++) {
        const cells = unit.filter((i) => !g[i] && cand[i] & bit(d));
        if (cells.length < 2) continue;
        const bx = boxOf(cells[0]);
        if (!cells.every((i) => boxOf(i) === bx)) continue;
        let changed = false;
        for (const i of UNITS[18 + bx]) if (!unit.includes(i) && !g[i] && cand[i] & bit(d)) {
          cand[i] &= ~bit(d);
          changed = true;
        }
        if (changed) {
          note('locked-candidates');
          return true;
        }
      }
    }
    return false;
  };

  const nakedSubset = (size: 2 | 3): boolean => {
    for (const unit of UNITS) {
      const open = unit.filter((i) => !g[i] && popcount(cand[i]) >= 2 && popcount(cand[i]) <= size);
      const combos = (start: number, picked: number[]): boolean => {
        if (picked.length === size) {
          const m = picked.reduce((a, i) => a | cand[i], 0);
          if (popcount(m) !== size) return false;
          let changed = false;
          for (const i of unit) if (!g[i] && !picked.includes(i) && cand[i] & m) {
            cand[i] &= ~m;
            changed = true;
          }
          return changed;
        }
        for (let k = start; k < open.length; k++) if (combos(k + 1, [...picked, open[k]])) return true;
        return false;
      };
      if (combos(0, [])) {
        note(size === 2 ? 'naked-pair' : 'naked-triple');
        return true;
      }
    }
    return false;
  };

  const hiddenPair = (): boolean => {
    for (const unit of UNITS) {
      const where: number[][] = [];
      for (let d = 1; d <= 9; d++) where[d] = unit.filter((i) => !g[i] && cand[i] & bit(d));
      for (let a = 1; a <= 9; a++) {
        if (where[a].length !== 2) continue;
        for (let b = a + 1; b <= 9; b++) {
          if (where[b].length !== 2 || where[b][0] !== where[a][0] || where[b][1] !== where[a][1]) continue;
          const keep = bit(a) | bit(b);
          let changed = false;
          for (const i of where[a]) if (cand[i] & ~keep) {
            cand[i] &= keep;
            changed = true;
          }
          if (changed) {
            note('hidden-pair');
            return true;
          }
        }
      }
    }
    return false;
  };

  const xWing = (): boolean => {
    for (const byRow of [true, false]) {
      for (let d = 1; d <= 9; d++) {
        const lines: number[][] = [];
        for (let l = 0; l < 9; l++) {
          const unit = UNITS[byRow ? l : 9 + l];
          lines[l] = unit.filter((i) => !g[i] && cand[i] & bit(d)).map((i) => (byRow ? colOf(i) : rowOf(i)));
        }
        for (let a = 0; a < 9; a++) {
          if (lines[a].length !== 2) continue;
          for (let b = a + 1; b < 9; b++) {
            if (lines[b].length !== 2 || lines[b][0] !== lines[a][0] || lines[b][1] !== lines[a][1]) continue;
            let changed = false;
            for (const cross of lines[a]) {
              const unit = UNITS[byRow ? 9 + cross : cross];
              for (const i of unit) {
                const l = byRow ? rowOf(i) : colOf(i);
                if (l !== a && l !== b && !g[i] && cand[i] & bit(d)) {
                  cand[i] &= ~bit(d);
                  changed = true;
                }
              }
            }
            if (changed) {
              note('x-wing');
              return true;
            }
          }
        }
      }
    }
    return false;
  };

  const steps = [singles, lockedCandidates, () => nakedSubset(2), hiddenPair, () => nakedSubset(3), xWing];
  for (;;) {
    if (g.every((v) => v)) break;
    if (cand.some((m, i) => !g[i] && m === 0)) break;
    let progressed = false;
    for (const s of steps) {
      if (s()) {
        progressed = true;
        break;
      }
    }
    if (!progressed) break;
  }
  return { logical: isSolved(g), level, advancedSteps, used };
}
