// Futoshiki: an n×n Latin square (each row and column holds 1..n once) with
// inequality signs between some neighbouring cells. Pure functions only, so the
// bank generator, the tests and the board share one definition of the rules.
//
// Encoding (all strings, row-major):
//   givens    n*n digits, '0' for empty
//   across    n*(n-1) chars for the gap between (r,c) and (r,c+1): '<', '>' or '.'
//   down      n*(n-1) chars for the gap between (r,c) and (r+1,c): '<' (top smaller), '>' or '.'
//   solution  n*n digits

export interface FutoshikiShape {
  n: number;
  across: string;
  down: string;
}

export type Relation = { a: number; b: number }; // value[a] < value[b]

/** Every "less than" pair implied by the signs. */
export function relations(s: FutoshikiShape): Relation[] {
  const { n } = s;
  const out: Relation[] = [];
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n - 1; c++) {
      const ch = s.across[r * (n - 1) + c];
      const a = r * n + c;
      if (ch === '<') out.push({ a, b: a + 1 });
      else if (ch === '>') out.push({ a: a + 1, b: a });
    }
  for (let r = 0; r < n - 1; r++)
    for (let c = 0; c < n; c++) {
      const ch = s.down[r * n + c];
      const a = r * n + c;
      if (ch === '<') out.push({ a, b: a + n });
      else if (ch === '>') out.push({ a: a + n, b: a });
    }
  return out;
}

/** Cells in the same row or column. */
export function peersOf(n: number): number[][] {
  return [...Array(n * n)].map((_, i) => {
    const r = Math.floor(i / n);
    const c = i % n;
    const p: number[] = [];
    for (let k = 0; k < n; k++) {
      if (k !== c) p.push(r * n + k);
      if (k !== r) p.push(k * n + c);
    }
    return p;
  });
}

/** Cells breaking a rule: a repeated digit in a row or column, or a sign the digits contradict. */
export function conflicts(s: FutoshikiShape, values: readonly number[]): Set<number> {
  const bad = new Set<number>();
  const { n } = s;
  for (let line = 0; line < n; line++) {
    for (const cells of [[...Array(n)].map((_, k) => line * n + k), [...Array(n)].map((_, k) => k * n + line)]) {
      const seen = new Map<number, number>();
      for (const i of cells) {
        const v = values[i];
        if (!v) continue;
        if (seen.has(v)) {
          bad.add(i);
          bad.add(seen.get(v)!);
        } else seen.set(v, i);
      }
    }
  }
  for (const { a, b } of relations(s)) if (values[a] && values[b] && !(values[a] < values[b])) bad.add(a).add(b);
  return bad;
}

export function isSolved(s: FutoshikiShape, values: readonly number[]): boolean {
  return values.length === s.n * s.n && values.every((v) => v >= 1 && v <= s.n) && conflicts(s, values).size === 0;
}

/**
 * Counts solutions up to `limit` by backtracking with bitmask candidates and
 * inequality bounds. Fast enough for n ≤ 7.
 */
export function countSolutions(s: FutoshikiShape, givens: readonly number[], limit = 2): number {
  const { n } = s;
  const N = n * n;
  const full = ((1 << (n + 1)) - 1) & ~1; // bits 1..n
  const rows = new Array(n).fill(0);
  const cols = new Array(n).fill(0);
  const v = givens.slice();
  const less: number[][] = [...Array(N)].map(() => []); // cells that must be less than i
  const more: number[][] = [...Array(N)].map(() => []); // cells that must be greater than i
  for (const { a, b } of relations(s)) {
    more[a].push(b);
    less[b].push(a);
  }
  for (let i = 0; i < N; i++) {
    if (!v[i]) continue;
    const bit = 1 << v[i];
    const r = Math.floor(i / n);
    const c = i % n;
    if (rows[r] & bit || cols[c] & bit) return 0;
    rows[r] |= bit;
    cols[c] |= bit;
  }
  // Chain lengths bound each cell: a cell with k cells forced below it is at least k+1.
  const depth = (i: number, dir: number[][], memo: number[]): number => {
    if (memo[i] >= 0) return memo[i];
    memo[i] = 0;
    let d = 0;
    for (const j of dir[i]) d = Math.max(d, 1 + depth(j, dir, memo));
    return (memo[i] = d);
  };
  const mBelow = new Array(N).fill(-1);
  const mAbove = new Array(N).fill(-1);
  const lo = [...Array(N)].map((_, i) => 1 + depth(i, less, mBelow));
  const hi = [...Array(N)].map((_, i) => n - depth(i, more, mAbove));
  let found = 0;
  const cand = (i: number): number => {
    const r = Math.floor(i / n);
    const c = i % n;
    let m = full & ~rows[r] & ~cols[c];
    let lower = lo[i];
    let upper = hi[i];
    for (const j of less[i]) if (v[j]) lower = Math.max(lower, v[j] + 1);
    for (const j of more[i]) if (v[j]) upper = Math.min(upper, v[j] - 1);
    for (let d = 1; d <= n; d++) if (d < lower || d > upper) m &= ~(1 << d);
    return m;
  };
  const popcount = (x: number) => {
    let k = 0;
    while (x) {
      x &= x - 1;
      k++;
    }
    return k;
  };
  const go = (): void => {
    if (found >= limit) return;
    // Most constrained empty cell first.
    let best = -1;
    let bestMask = 0;
    let bestCount = 99;
    for (let i = 0; i < N; i++) {
      if (v[i]) continue;
      const m = cand(i);
      const k = popcount(m);
      if (k === 0) return;
      if (k < bestCount) {
        best = i;
        bestMask = m;
        bestCount = k;
        if (k === 1) break;
      }
    }
    if (best < 0) {
      // Every cell filled: check the signs between givens too.
      for (let i = 0; i < N; i++) for (const j of more[i]) if (!(v[i] < v[j])) return;
      found++;
      return;
    }
    const r = Math.floor(best / n);
    const c = best % n;
    for (let d = 1; d <= n; d++) {
      if (!(bestMask & (1 << d))) continue;
      const bit = 1 << d;
      v[best] = d;
      rows[r] |= bit;
      cols[c] |= bit;
      go();
      rows[r] &= ~bit;
      cols[c] &= ~bit;
      v[best] = 0;
      if (found >= limit) return;
    }
  };
  go();
  return found;
}

/** A random Latin square of order n (row-major digits). */
export function randomLatin(n: number, rand: () => number): number[] {
  const v = new Array(n * n).fill(0);
  const order = [...Array(n)].map((_, k) => k + 1);
  const fill = (i: number): boolean => {
    if (i === n * n) return true;
    const r = Math.floor(i / n);
    const c = i % n;
    const opts = order.slice().sort(() => rand() - 0.5);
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

/** The sign every gap would carry for this solution. */
export function allSigns(n: number, sol: readonly number[]): { across: string[]; down: string[] } {
  const across: string[] = [];
  const down: string[] = [];
  for (let r = 0; r < n; r++) for (let c = 0; c < n - 1; c++) across.push(sol[r * n + c] < sol[r * n + c + 1] ? '<' : '>');
  for (let r = 0; r < n - 1; r++) for (let c = 0; c < n; c++) down.push(sol[r * n + c] < sol[(r + 1) * n + c] ? '<' : '>');
  return { across, down };
}

/**
 * Human-style solve with no guessing: candidates narrowed by rows, columns and
 * the signs (a cell must sit above the smallest candidate of every cell below
 * it, and under the largest of every cell above it), then naked and hidden
 * singles. Returns the number of passes it needed, or -1 if it gets stuck.
 */
export function logicSolve(s: FutoshikiShape, givens: readonly number[]): number {
  const { n } = s;
  const N = n * n;
  const full = ((1 << (n + 1)) - 1) & ~1;
  const cand = givens.map((g) => (g ? 1 << g : full));
  const rel = relations(s);
  const lowest = (m: number) => {
    for (let d = 1; d <= n; d++) if (m & (1 << d)) return d;
    return 0;
  };
  const highest = (m: number) => {
    for (let d = n; d >= 1; d--) if (m & (1 << d)) return d;
    return 0;
  };
  const single = (m: number) => m && !(m & (m - 1));
  const lines: number[][] = [];
  for (let k = 0; k < n; k++) {
    lines.push([...Array(n)].map((_, j) => k * n + j));
    lines.push([...Array(n)].map((_, j) => j * n + k));
  }
  for (let pass = 1; pass < 200; pass++) {
    let changed = false;
    const narrow = (i: number, m: number) => {
      const next = cand[i] & m;
      if (next !== cand[i]) {
        cand[i] = next;
        changed = true;
      }
    };
    // Placed digits leave their row and column.
    for (const line of lines)
      for (const i of line)
        if (single(cand[i])) for (const j of line) if (j !== i) narrow(j, ~cand[i]);
    // Signs bound each side by the other side's extremes.
    for (const { a, b } of rel) {
      const maxB = highest(cand[b]);
      const minA = lowest(cand[a]);
      let ma = 0;
      for (let d = 1; d < maxB; d++) ma |= 1 << d;
      let mb = 0;
      for (let d = minA + 1; d <= n; d++) mb |= 1 << d;
      narrow(a, ma);
      narrow(b, mb);
    }
    // Hidden singles: a digit with one home in a line.
    for (const line of lines)
      for (let d = 1; d <= n; d++) {
        const homes = line.filter((i) => cand[i] & (1 << d));
        if (homes.length === 1 && !single(cand[homes[0]])) narrow(homes[0], 1 << d);
      }
    if (cand.some((m) => m === 0)) return -1;
    if (cand.every(single)) return pass;
    if (!changed) return -1;
  }
  return -1;
  void N;
}
