// The eight symmetries of a Conduit board (four turns, each optionally
// mirrored). A symmetry maps every cell, wall and step one-to-one, so a
// puzzle with exactly one path still has exactly one path afterwards. The
// descent uses this to turn the next layer so that its entrance (checkpoint
// 1) sits where the last layer's line ran out.

import type { ConduitGrid } from './solver.ts';

export type Sym = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
export const SYMS: Sym[] = [0, 1, 2, 3, 4, 5, 6, 7];

interface Board extends ConduitGrid {
  solution: number[];
}

/** Where cell (r, c) of a rows×cols board lands under symmetry t, and the new board's size. */
export function mapCell(rows: number, cols: number, t: Sym, r: number, c: number): { r: number; c: number; rows: number; cols: number } {
  // Mirror left-right first (t ≥ 4), then turn clockwise (t % 4) quarter turns.
  if (t >= 4) c = cols - 1 - c;
  let R = rows;
  let C = cols;
  for (let k = 0; k < t % 4; k++) {
    [r, c] = [c, R - 1 - r];
    [R, C] = [C, R];
  }
  return { r, c, rows: R, cols: C };
}

/** Keep IDs, versions and ratings. Home validates saved paths from the
 * public clues before the separate solutions bank has necessarily loaded. */
export function transformConduit<P extends ConduitGrid & { solution?: number[] }>(p: P, t: Sym): P {
  if (!t) return p;
  const { rows, cols } = mapCell(p.rows, p.cols, t, 0, 0);
  const at = (i: number) => {
    const m = mapCell(p.rows, p.cols, t, Math.floor(i / p.cols), i % p.cols);
    return m.r * cols + m.c;
  };
  const checkpoints: Record<number, number> = {};
  for (const [k, v] of Object.entries(p.checkpoints)) checkpoints[at(Number(k))] = v;
  const walls = p.walls.map(([a, b]) => {
    const x = at(a);
    const y = at(b);
    return (x < y ? [x, y] : [y, x]) as [number, number];
  });
  return { ...p, rows, cols, checkpoints, walls, solution: p.solution?.map(at) };
}

/** Where a cell sits on its board, from 0 to 1 each way (a 1-wide board sits in the middle). */
export function relative(rows: number, cols: number, i: number): [number, number] {
  return [rows > 1 ? Math.floor(i / cols) / (rows - 1) : 0.5, cols > 1 ? (i % cols) / (cols - 1) : 0.5];
}

/** The symmetry that puts this puzzle's entrance closest to a point (0–1 each way). Ties go to the lowest t. */
export function alignEntrance(p: Board, target: [number, number]): Sym {
  let best: Sym = 0;
  let bestD = Infinity;
  for (const t of SYMS) {
    const q = transformConduit(p, t);
    const [r, c] = relative(q.rows, q.cols, q.solution[0]);
    const d = (r - target[0]) ** 2 + (c - target[1]) ** 2;
    if (d < bestD - 1e-9) {
      best = t;
      bestD = d;
    }
  }
  return best;
}
