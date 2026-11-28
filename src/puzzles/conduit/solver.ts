// The Conduit: draw one orthogonal path from checkpoint 1 to the highest
// checkpoint, through every checkpoint in ascending order, visiting every cell
// exactly once. Walls block the step between two neighbouring cells.

import { shuffle } from '../../core/rng.ts';

export interface ConduitGrid {
  rows: number;
  cols: number;
  /** cell index → checkpoint number (1..K) */
  checkpoints: Record<number, number>;
  /** pairs of neighbouring cells with a wall between them, smaller index first */
  walls: Array<[number, number]>;
}

export const wallKey = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);

export function neighbours(g: Pick<ConduitGrid, 'rows' | 'cols'>, i: number): number[] {
  const r = Math.floor(i / g.cols);
  const c = i % g.cols;
  const out: number[] = [];
  if (r > 0) out.push(i - g.cols);
  if (c < g.cols - 1) out.push(i + 1);
  if (r < g.rows - 1) out.push(i + g.cols);
  if (c > 0) out.push(i - 1);
  return out;
}

/** Neighbour lists with walls removed. */
export function adjacency(g: ConduitGrid): number[][] {
  const walls = new Set(g.walls.map(([a, b]) => wallKey(a, b)));
  return [...Array(g.rows * g.cols)].map((_, i) => neighbours(g, i).filter((j) => !walls.has(wallKey(i, j))));
}

export function checkpointCount(g: ConduitGrid): number {
  return Math.max(0, ...Object.values(g.checkpoints));
}

export function cellOfCheckpoint(g: ConduitGrid, n: number): number {
  for (const [k, v] of Object.entries(g.checkpoints)) if (v === n) return Number(k);
  return -1;
}

export type PathProblem = 'empty' | 'start' | 'adjacency' | 'repeat' | 'order' | 'coverage' | 'end';

/** Every rule the player's path breaks; an empty list means the path is a complete, valid solution. */
export function pathProblems(g: ConduitGrid, path: readonly number[]): PathProblem[] {
  const out = new Set<PathProblem>();
  const n = g.rows * g.cols;
  if (!path.length) return ['empty'];
  if (g.checkpoints[path[0]] !== 1) out.add('start');
  const adj = adjacency(g);
  const seen = new Set<number>();
  let expect = 1;
  path.forEach((cell, k) => {
    if (!(cell >= 0 && cell < n)) out.add('adjacency');
    if (seen.has(cell)) out.add('repeat');
    seen.add(cell);
    if (k > 0 && !adj[path[k - 1]]?.includes(cell)) out.add('adjacency');
    const cp = g.checkpoints[cell];
    if (cp !== undefined) {
      if (cp !== expect) out.add('order');
      else expect++;
    }
  });
  if (seen.size !== n) out.add('coverage');
  const last = checkpointCount(g);
  if (g.checkpoints[path[path.length - 1]] !== last) out.add('end');
  return [...out];
}

export const isSolved = (g: ConduitGrid, path: readonly number[]) => pathProblems(g, path).length === 0;

/** Count complete paths up to `limit`. */
export function countSolutions(g: ConduitGrid, limit = 2, onSolution?: (p: number[]) => void, budget = 5_000_000): number {
  const n = g.rows * g.cols;
  const adj = adjacency(g);
  const K = checkpointCount(g);
  const start = cellOfCheckpoint(g, 1);
  const end = cellOfCheckpoint(g, K);
  if (start < 0 || end < 0 || K < 2) return 0;
  const visited = new Uint8Array(n);
  const path: number[] = [start];
  visited[start] = 1;
  let found = 0;
  let nodes = 0;
  const queue = new Int32Array(n);
  const mark = new Uint32Array(n);
  let stamp = 0;

  // Can the remaining cells still be covered? They must be connected to the head,
  // and only the end cell may be a dead end.
  const viable = (head: number, left: number): boolean => {
    for (let i = 0; i < n; i++) {
      if (visited[i] || i === end) continue;
      let deg = 0;
      for (const j of adj[i]) if (!visited[j] || j === head) deg++;
      if (deg < 2) return false;
    }
    stamp++;
    let qh = 0;
    let qt = 0;
    let reached = 0;
    for (const j of adj[head]) if (!visited[j] && mark[j] !== stamp) {
      mark[j] = stamp;
      queue[qt++] = j;
    }
    while (qh < qt) {
      const c = queue[qh++];
      reached++;
      for (const j of adj[c]) if (!visited[j] && mark[j] !== stamp) {
        mark[j] = stamp;
        queue[qt++] = j;
      }
    }
    return reached === left;
  };

  const step = (head: number, expect: number, left: number): boolean => {
    if (++nodes > budget) throw new Error('conduit solver budget exceeded');
    if (left === 0) {
      if (head === end) {
        found++;
        onSolution?.(path.slice());
        return found >= limit;
      }
      return false;
    }
    if (!viable(head, left)) return false;
    for (const j of adj[head]) {
      if (visited[j]) continue;
      const cp = g.checkpoints[j];
      let nextExpect = expect;
      if (cp !== undefined) {
        if (cp !== expect) continue;
        if (cp === K && left !== 1) continue;
        nextExpect = expect + 1;
      }
      visited[j] = 1;
      path.push(j);
      if (step(j, nextExpect, left - 1)) return true;
      path.pop();
      visited[j] = 0;
    }
    return false;
  };
  step(start, 2, n - 1);
  return found;
}

/**
 * A random Hamiltonian path over the full grid, by "backbite" moves from a
 * serpentine: repeatedly join an end to one of its neighbours and reverse the
 * loop that forms. Thousands of moves mix the path thoroughly.
 */
export function randomHamiltonianPath(rows: number, cols: number, r: () => number, moves = rows * cols * 60): number[] {
  const g = { rows, cols };
  let path: number[] = [];
  for (let row = 0; row < rows; row++) {
    for (let k = 0; k < cols; k++) path.push(row * cols + (row % 2 ? cols - 1 - k : k));
  }
  for (let m = 0; m < moves; m++) {
    if (r() < 0.5) path.reverse();
    const end = path[path.length - 1];
    const nbrs = neighbours(g, end).filter((x) => x !== path[path.length - 2]);
    const pick = nbrs[Math.floor(r() * nbrs.length)];
    const idx = path.indexOf(pick);
    // Reverse the part after `pick`, so `pick`'s old successor becomes the new end.
    path = [...path.slice(0, idx + 1), ...path.slice(idx + 1).reverse()];
  }
  return path;
}

/** Walls that the given path never crosses, picked at random. */
export function randomWalls(rows: number, cols: number, path: number[], count: number, r: () => number): Array<[number, number]> {
  const used = new Set<string>();
  for (let k = 1; k < path.length; k++) used.add(wallKey(path[k - 1], path[k]));
  const free: Array<[number, number]> = [];
  for (let i = 0; i < rows * cols; i++) {
    for (const j of neighbours({ rows, cols }, i)) if (i < j && !used.has(wallKey(i, j))) free.push([i, j]);
  }
  return shuffle(free, r).slice(0, count);
}
