// Hitori ("The Redaction"): an n×n grid of figures 1..n. Strike figures out
// until no figure is left twice in any row or column. Struck cells never touch
// side by side, and every cell left standing stays joined in one piece.
// Plain Hitori rules: any cell may be struck, and every banked puzzle has
// exactly one answer under them.
//
// Pure functions only, so the bank generator, the tests and the board share
// one definition of the rules.
//
// Encoding (strings, row-major):
//   grid      n*n digits 1..n
//   solution  n*n chars, '1' struck and '0' standing

export interface HitoriShape {
  n: number;
  grid: string;
}

const CACHE = new Map<number, { nb: number[][]; lines: number[][]; cellLines: number[][][] }>();

/** Neighbours (up, down, left, right), and the rows and columns as cell lists. */
export function geometry(n: number) {
  const hit = CACHE.get(n);
  if (hit) return hit;
  const N = n * n;
  const nb: number[][] = [...Array(N)].map((_, i) => {
    const r = Math.floor(i / n);
    const c = i % n;
    const out: number[] = [];
    if (r > 0) out.push(i - n);
    if (r < n - 1) out.push(i + n);
    if (c > 0) out.push(i - 1);
    if (c < n - 1) out.push(i + 1);
    return out;
  });
  const lines: number[][] = [];
  for (let k = 0; k < n; k++) lines.push([...Array(n)].map((_, j) => k * n + j));
  for (let k = 0; k < n; k++) lines.push([...Array(n)].map((_, j) => j * n + k));
  const cellLines = [...Array(N)].map((_, i) => [lines[Math.floor(i / n)], lines[n + (i % n)]]);
  const g = { nb, lines, cellLines };
  CACHE.set(n, g);
  return g;
}

export const figures = (s: HitoriShape): number[] => [...s.grid].map(Number);

/** True for each cell whose figure appears again in its row or its column: the only cells that may be struck. */
export function repeats(s: HitoriShape): boolean[] {
  const v = figures(s);
  const { cellLines } = geometry(s.n);
  return v.map((x, i) => cellLines[i].some((line) => line.some((j) => j !== i && v[j] === x)));
}

/** Are all cells where open(i) is true joined orthogonally? (True when there are none.) */
export function joined(n: number, open: (i: number) => boolean): boolean {
  const N = n * n;
  const { nb } = geometry(n);
  let start = -1;
  let total = 0;
  for (let i = 0; i < N; i++)
    if (open(i)) {
      total++;
      if (start < 0) start = i;
    }
  if (start < 0) return true;
  const seen = new Uint8Array(N);
  const stack = [start];
  seen[start] = 1;
  let count = 0;
  while (stack.length) {
    const i = stack.pop()!;
    count++;
    for (const j of nb[i])
      if (!seen[j] && open(j)) {
        seen[j] = 1;
        stack.push(j);
      }
  }
  return count === total;
}

/** Groups of standing cells (each a list of cells), largest first. */
export function standingGroups(n: number, open: (i: number) => boolean): number[][] {
  const N = n * n;
  const { nb } = geometry(n);
  const seen = new Uint8Array(N);
  const groups: number[][] = [];
  for (let s = 0; s < N; s++) {
    if (seen[s] || !open(s)) continue;
    const g: number[] = [];
    const stack = [s];
    seen[s] = 1;
    while (stack.length) {
      const i = stack.pop()!;
      g.push(i);
      for (const j of nb[i])
        if (!seen[j] && open(j)) {
          seen[j] = 1;
          stack.push(j);
        }
    }
    groups.push(g);
  }
  return groups.sort((a, b) => b.length - a.length);
}

/** Checks the rules (never a stored answer). `struck[i]` is truthy for a struck cell. */
export function isSolved(s: HitoriShape, struck: readonly (boolean | number)[]): boolean {
  const { n } = s;
  const N = n * n;
  if (struck.length !== N) return false;
  const v = figures(s);
  const { nb, lines } = geometry(n);
  const x = (i: number) => !!struck[i];
  for (let i = 0; i < N; i++) if (x(i)) for (const j of nb[i]) if (x(j)) return false;
  for (const line of lines) {
    const seen = new Set<number>();
    for (const i of line) {
      if (x(i)) continue;
      if (seen.has(v[i])) return false;
      seen.add(v[i]);
    }
  }
  return joined(n, (i) => !x(i));
}

/**
 * Cells breaking a rule, from the player's marks (0 open, 1 struck, 2 kept):
 * two struck cells side by side, a figure kept twice in one line, and
 * standing cells walled off from the rest.
 */
export function conflicts(s: HitoriShape, marks: readonly number[]): Set<number> {
  const bad = new Set<number>();
  const { n } = s;
  const N = n * n;
  const v = figures(s);
  const { nb, lines } = geometry(n);
  for (let i = 0; i < N; i++) {
    if (marks[i] !== 1) continue;
    for (const j of nb[i]) if (marks[j] === 1) bad.add(i).add(j);
  }
  for (const line of lines) {
    const kept = new Map<number, number>();
    for (const i of line) {
      if (marks[i] !== 2) continue;
      if (kept.has(v[i])) bad.add(i).add(kept.get(v[i])!);
      else kept.set(v[i], i);
    }
  }
  const groups = standingGroups(n, (i) => marks[i] !== 1);
  for (const g of groups.slice(1)) for (const i of g) bad.add(i);
  return bad;
}

// ---------------------------------------------------------------- solving

// Solver cell states (Int8Array): -1 undecided, 0 standing, 1 struck.

/** Sets a cell, queueing it; false if it was already the other way. */
function put(st: Int8Array, i: number, val: 0 | 1, q: number[]): boolean {
  if (st[i] === val) return true;
  if (st[i] !== -1) return false;
  st[i] = val;
  q.push(i);
  return true;
}

/**
 * The two rules every solver uses: a struck cell's neighbours stand, and a
 * standing figure strikes its twins in the same row and column. Finishes with
 * the joining rule (no struck cells may wall anything off). False on a
 * contradiction.
 */
function propagate(n: number, v: number[], st: Int8Array, q: number[]): boolean {
  const { nb, cellLines } = geometry(n);
  while (q.length) {
    const i = q.pop()!;
    if (st[i] === 1) {
      for (const j of nb[i]) if (!put(st, j, 0, q)) return false;
    } else {
      for (const line of cellLines[i]) for (const j of line) if (j !== i && v[j] === v[i] && !put(st, j, 1, q)) return false;
    }
  }
  return joined(n, (i) => st[i] !== 1);
}

/** Undecided everywhere; with `singles`, every figure without a twin already standing. */
function startState(s: HitoriShape, singles: boolean): { st: Int8Array; q: number[] } {
  const st = new Int8Array(s.n * s.n).fill(-1);
  const q: number[] = [];
  if (singles) repeats(s).forEach((r, i) => !r && put(st, i, 0, q));
  return { st, q };
}

/**
 * Counts answers up to `limit` by backtracking with the propagation rules,
 * under the full rules: any cell may be struck, a lone figure included. (In a
 * puzzle with one answer a lone figure always stands, since standing it back
 * up breaks nothing; that is why the human solver may assume it.)
 */
export function countSolutions(s: HitoriShape, limit = 2): number {
  const { n } = s;
  const v = figures(s);
  const { st, q } = startState(s, false);
  if (!propagate(n, v, st, q)) return 0;
  const { nb } = geometry(n);
  let found = 0;
  const go = (cur: Int8Array) => {
    if (found >= limit) return;
    // Branch on the undecided cell with the most decided neighbours.
    let u = -1;
    let best = -1;
    for (let i = 0; i < cur.length; i++) {
      if (cur[i] !== -1) continue;
      let k = 0;
      for (const j of nb[i]) if (cur[j] !== -1) k++;
      if (k > best) {
        best = k;
        u = i;
        if (k === nb[i].length) break;
      }
    }
    if (u < 0) {
      found++;
      return;
    }
    for (const val of [1, 0] as const) {
      const t = cur.slice();
      const tq: number[] = [];
      if (put(t, u, val, tq) && propagate(n, v, t, tq)) go(t);
      if (found >= limit) return;
    }
  };
  go(st);
  return found;
}

/** The one answer as a solution string ('1' struck), or null if there is not exactly one. */
export function solve(s: HitoriShape): string | null {
  const { n } = s;
  const v = figures(s);
  const { st, q } = startState(s, false);
  if (!propagate(n, v, st, q)) return null;
  const { nb } = geometry(n);
  const answers: string[] = [];
  const go = (cur: Int8Array) => {
    if (answers.length > 1) return;
    let u = -1;
    let best = -1;
    for (let i = 0; i < cur.length; i++) {
      if (cur[i] !== -1) continue;
      let k = 0;
      for (const j of nb[i]) if (cur[j] !== -1) k++;
      if (k > best) {
        best = k;
        u = i;
      }
    }
    if (u < 0) {
      answers.push([...cur].map((x) => (x === 1 ? '1' : '0')).join(''));
      return;
    }
    for (const val of [1, 0] as const) {
      const t = cur.slice();
      const tq: number[] = [];
      if (put(t, u, val, tq) && propagate(n, v, t, tq)) go(t);
    }
  };
  go(st);
  return answers.length === 1 ? answers[0] : null;
}

/**
 * Human-style solve, no guessing. Returns the hardest kind of step it needed,
 * or -1 if it gets stuck:
 *
 *   1  sight: a figure with no twin stands; a struck cell's neighbours stand;
 *      a standing figure strikes its twins; between two twins (X ? X) the
 *      middle stands; of two twins side by side one is struck, so every other
 *      twin in that line goes.
 *   2  joining: a cell whose striking would wall standing cells off must stand.
 *   3  one step ahead: suppose a cell struck (or standing), follow 1 and 2;
 *      if that breaks a rule, it is the other way.
 */
export function logicSolve(s: HitoriShape): number {
  const { n } = s;
  const N = n * n;
  const v = figures(s);
  const { lines } = geometry(n);
  const { st, q } = startState(s, true);
  // The two sight patterns depend only on the figures, so they are read once.
  for (const line of lines) {
    for (let k = 0; k + 2 < n; k++) if (v[line[k]] === v[line[k + 2]] && !put(st, line[k + 1], 0, q)) return -1;
    for (let k = 0; k + 1 < n; k++) {
      if (v[line[k]] !== v[line[k + 1]]) continue;
      for (let m = 0; m < n; m++) if (m !== k && m !== k + 1 && v[line[m]] === v[line[k]] && !put(st, line[m], 1, q)) return -1;
    }
  }
  if (!propagate(n, v, st, q)) return -1;

  // Joining: undecided cells whose striking would split the standing cells.
  const cuts = (cur: Int8Array): number[] => {
    const out: number[] = [];
    for (let u = 0; u < N; u++) if (cur[u] === -1 && !joined(n, (i) => i !== u && cur[i] !== 1)) out.push(u);
    return out;
  };
  /** Levels 1 and 2 to a fixed point; false on a contradiction. */
  const settle = (cur: Int8Array): boolean => {
    for (;;) {
      const c = cuts(cur);
      if (!c.length) return true;
      const cq: number[] = [];
      for (const u of c) if (!put(cur, u, 0, cq)) return false;
      if (!propagate(n, v, cur, cq)) return false;
    }
  };

  let level = 1;
  for (let guard = 0; guard < N * 4; guard++) {
    if (!st.includes(-1)) return isSolved(s, [...st].map((x) => x === 1)) ? level : -1;
    const c = cuts(st);
    if (c.length) {
      level = Math.max(level, 2);
      const cq: number[] = [];
      for (const u of c) put(st, u, 0, cq);
      if (!propagate(n, v, st, cq)) return -1;
      continue;
    }
    let moved = false;
    for (let u = 0; u < N && !moved; u++) {
      if (st[u] !== -1) continue;
      for (const val of [1, 0] as const) {
        const t = st.slice();
        const tq: number[] = [];
        const ok = put(t, u, val, tq) && propagate(n, v, t, tq) && settle(t);
        if (ok) continue;
        const other = val === 1 ? 0 : 1;
        const cq: number[] = [];
        if (!put(st, u, other, cq) || !propagate(n, v, st, cq)) return -1;
        level = 3;
        moved = true;
        break;
      }
    }
    if (!moved) return -1;
  }
  return -1;
}

/** A random Latin square of order n (row-major figures). */
export function randomLatin(n: number, rand: () => number): number[] {
  const v = new Array(n * n).fill(0);
  const fill = (i: number): boolean => {
    if (i === n * n) return true;
    const r = Math.floor(i / n);
    const c = i % n;
    const opts = [...Array(n)].map((_, k) => k + 1);
    for (let k = opts.length - 1; k > 0; k--) {
      const j = Math.floor(rand() * (k + 1));
      [opts[k], opts[j]] = [opts[j], opts[k]];
    }
    for (const d of opts) {
      let ok = true;
      for (let k = 0; k < c && ok; k++) if (v[r * n + k] === d) ok = false;
      for (let k = 0; k < r && ok; k++) if (v[k * n + c] === d) ok = false;
      if (!ok) continue;
      v[i] = d;
      if (fill(i + 1)) return true;
      v[i] = 0;
    }
    return false;
  };
  fill(0);
  return v;
}

/**
 * One candidate puzzle: a Latin square, a scatter of struck cells that never
 * touch and never wall anything off, and each struck cell's figure replaced
 * by a twin of a standing figure in its row or column. Not yet checked for a
 * single answer.
 */
export function candidate(n: number, rand: () => number, density: number): { grid: string; solution: string } {
  const N = n * n;
  const { nb, cellLines } = geometry(n);
  const sol = randomLatin(n, rand);
  const struck = new Uint8Array(N);
  const order = [...Array(N)].map((_, i) => i);
  for (let k = N - 1; k > 0; k--) {
    const j = Math.floor(rand() * (k + 1));
    [order[k], order[j]] = [order[j], order[k]];
  }
  const target = Math.round(N * density);
  let count = 0;
  for (const i of order) {
    if (count >= target) break;
    if (nb[i].some((j) => struck[j])) continue;
    struck[i] = 1;
    if (!joined(n, (j) => !struck[j])) {
      struck[i] = 0;
      continue;
    }
    count++;
  }
  const grid = sol.slice();
  for (let i = 0; i < N; i++) {
    if (!struck[i]) continue;
    const pool: number[] = [];
    for (const line of cellLines[i]) for (const j of line) if (j !== i && !struck[j]) pool.push(sol[j]);
    grid[i] = pool[Math.floor(rand() * pool.length)];
  }
  return { grid: grid.join(''), solution: [...struck].join('') };
}
