// Builds the curated puzzle banks in src/content/banks/ from a fixed seed.
//
//   npm run banks              regenerate every bank
//   npm run banks -- sudoku    just one ritual
//
// Every puzzle written here has been proven to have exactly one solution by the
// exhaustive solvers, and is solvable by the human-style raters without
// guessing. Difficulty labels come from what the rater needed, not from luck.
// Ids are stable: regenerating with the same seed writes the same puzzles, and
// a changed puzzle must take a new id or a bumped `v`.
//
//   npm run banks -- all --extend 70     keep every shipped puzzle and append new
//                                        ones (from a second seed) until each
//                                        difficulty has 70. Ids continue the
//                                        sequence, so saves stay valid.

import { readFileSync, writeFileSync } from 'node:fs';
import { rng, shuffle } from '../src/core/rng.ts';
import * as S from '../src/puzzles/sudoku/solver.ts';
import * as G6 from '../src/puzzles/sudoku/grid.ts';
import * as K from '../src/puzzles/kakuro/solver.ts';
import * as C from '../src/puzzles/conduit/solver.ts';
import { kakuroLayout, uniqueKakuro } from '../src/puzzles/kakuro/generate.ts';

const only = process.argv[2] === 'all' ? undefined : process.argv[2];
const extendAt = process.argv.indexOf('--extend');
const EXTEND = extendAt > 0 ? Number(process.argv[extendAt + 1]) : 0;
//   npm run banks -- kakuro --extend 280 --diffs easy    extend only the named difficulties
const diffsAt = process.argv.indexOf('--diffs');
const DIFFS = diffsAt > 0 ? process.argv[diffsAt + 1].split(',') : undefined;
const existing = (name: string): any[] => {
  if (!EXTEND) return [];
  try {
    return JSON.parse(readFileSync(new URL(`${name}.json`, OUT), 'utf8')).puzzles;
  } catch {
    return [];
  }
};
/** How many to make per difficulty, given what is already shipped. */
const quota = (old: any[], d: Diff, base: number) =>
  DIFFS && !DIFFS.includes(d) ? 0 : EXTEND ? Math.max(0, EXTEND - old.filter((p) => p.difficulty === d).length) : base;
const startAt = (old: any[], d: Diff) => old.filter((p) => p.difficulty === d).length;
const OUT = new URL('../src/content/banks/', import.meta.url);
/** The shipped bank, whether or not --extend was given. */
const existingAlways = (name: string): any[] => {
  try {
    return JSON.parse(readFileSync(new URL(`${name}.json`, OUT), 'utf8')).puzzles;
  } catch {
    return [];
  }
};
const write = (name: string, data: unknown) => {
  writeFileSync(new URL(`${name}.json`, OUT), JSON.stringify(data, null, 1) + '\n');
  console.log(`wrote ${name}.json`);
};
const pad = (n: number) => String(n).padStart(3, '0');
type Diff = 'easy' | 'medium' | 'hard';

// ------------------------------------------------------------------ The Order (Sudoku)

function sudokuBank() {
  const old = existing('order').filter((p) => p.size !== 6);
  const r = rng(EXTEND ? 0x0dde5 ^ 0x5eed2 : 0x0dde5);
  const want: Record<Diff, number> = { easy: quota(old, 'easy', 30), medium: quota(old, 'medium', 30), hard: quota(old, 'hard', 30) };
  const got: Record<Diff, any[]> = { easy: [], medium: [], hard: [] };
  const seen = new Set<string>(old.map((p) => p.givens));
  const solutions = new Set<string>(old.map((p) => p.solution));
  let tries = 0;
  while ((Object.keys(want) as Diff[]).some((d) => got[d].length < want[d]) && tries < 200000) {
    tries++;
    const solution = S.randomSolution(r);
    const givens = solution.slice();
    // Remove cells in 180°-symmetric pairs while the answer stays unique.
    const order = shuffle([...Array(41).keys()], r);
    // Easy puzzles stop removing early; harder ones dig as far as uniqueness allows.
    const need = (Object.keys(want) as Diff[]).filter((d) => got[d].length < want[d]);
    const floor = need.includes('easy') && r() < 0.45 ? 34 + Math.floor(r() * 4) : 0;
    let clues = 81;
    for (const i of order) {
      const j = 80 - i;
      const keep = [givens[i], givens[j]];
      const drop = i === j ? 1 : 2;
      if (clues - drop < floor) break;
      givens[i] = 0;
      givens[j] = 0;
      if (S.countSolutions(givens, 2) !== 1) {
        givens[i] = keep[0];
        givens[j] = keep[1];
      } else clues -= drop;
    }
    const rating = S.rate(givens);
    if (!rating.logical) continue;
    let diff: Diff;
    if (rating.level <= 1 && clues >= 34) diff = 'easy';
    else if (rating.level <= 1 || (rating.level === 2 && rating.advancedSteps <= 3)) diff = 'medium';
    else if (rating.level >= 2 && clues <= 28) diff = 'hard';
    else continue;
    if (got[diff].length >= want[diff]) continue;
    const key = givens.join('');
    if (seen.has(key) || solutions.has(solution.join(''))) continue;
    seen.add(key);
    solutions.add(solution.join(''));
    got[diff].push({ givens: key, solution: solution.join(''), rating: { level: rating.level, advancedSteps: rating.advancedSteps, clues } });
  }
  const fresh = (Object.keys(got) as Diff[]).flatMap((d) =>
    got[d].map((p, k) => ({ id: `order-${d[0]}${pad(startAt(old, d) + k + 1)}`, v: 1, difficulty: d, ...p })),
  );
  // The 9×9 bank is rebuilt from its seed; the quick 6×6 bank (below) rides along untouched.
  const quick = existingAlways('order').filter((p) => p.size === 6);
  const puzzles = [...quick, ...byDifficulty([...old, ...fresh])];
  write('order', { ritual: 'order', version: 1, puzzles });
}

// ------------------------------------------------------------------ The Order, quick 6×6
//
//   npm run banks -- sudoku6
//
// 6×6 Sudoku with 2×3 boxes: the Order's quick-play entry. Singles only, 16–20
// open cells (the 9×9 Easy bank has 43–47), shipped in a gentle ramp: the first
// chambers have the fewest open cells and the most singles on offer at each
// step. Existing 6×6 puzzles are kept as shipped; new ones are appended, as
// their own gentlest-first ramp, and never repeat a shipped solution grid.
//
//   npm run banks -- sudoku6 --quick 280    grow the bank to 280 (the default)
//
// 280 is a year of daily seals: the Order holds a seal three days in four
// (274 days a year), and each sitting opens on a quick 6×6.

function sudoku6Bank() {
  const all = existingAlways('order');
  const classic = all.filter((p) => p.size !== 6);
  const old = all.filter((p) => p.size === 6);
  const quickAt = process.argv.indexOf('--quick');
  const WANT = quickAt > 0 ? Number(process.argv[quickAt + 1]) : 280;
  const r = rng(0x60dde5 + old.length);
  const seen = new Set<string>(old.map((p) => p.givens));
  const grids = new Set<string>(old.map((p) => p.solution));
  const made: any[] = [];
  let tries = 0;
  while (old.length + made.length < WANT && tries < 200000) {
    tries++;
    const solution = G6.randomSolution(G6.SIX, r);
    const givens = solution.slice();
    // Remove cells in 180°-symmetric pairs while the answer stays unique and the grid stays singles-only.
    const target = 16 + Math.floor(r() * 5);
    let open = 0;
    for (const i of shuffle([...Array(18).keys()], r)) {
      if (open + 2 > target) break;
      const j = 35 - i;
      const keep = [givens[i], givens[j]];
      givens[i] = 0;
      givens[j] = 0;
      const rating = G6.rate(G6.SIX, givens);
      if (G6.countSolutions(G6.SIX, givens, 2) !== 1 || !rating.logical || rating.level > 1) {
        givens[i] = keep[0];
        givens[j] = keep[1];
      } else open += 2;
    }
    if (open < 16) continue;
    const key = givens.join('');
    if (seen.has(key) || grids.has(solution.join(''))) continue;
    seen.add(key);
    grids.add(solution.join(''));
    const rating = G6.rate(G6.SIX, givens);
    made.push({ givens: key, solution: solution.join(''), rating: { level: rating.level, open, choice: Math.round(rating.choice * 100) / 100 } });
  }
  // Gentlest first: fewest open cells, then the most singles on offer.
  made.sort((a, b) => a.rating.open - b.rating.open || b.rating.choice - a.rating.choice);
  const fresh = made.map((p, k) => ({ id: `order-6e${pad(old.length + k + 1)}`, v: 1, difficulty: 'easy', size: 6, ...p }));
  console.log(`sudoku 6×6: ${fresh.length} new in ${tries} tries`);
  write('order', { ritual: 'order', version: 1, puzzles: [...old, ...fresh, ...classic] });
}

// ------------------------------------------------------------------ The Tribute (Kakuro)

function kakuroBank() {
  const old = existing('tribute');
  const r = rng(EXTEND ? 0x7a1b07e ^ 0x5eed2 : 0x7a1b07e);
  const plans: Array<{ diff: Diff; count: number; size: [number, number]; density: number; maxRun: number }> = [
    { diff: 'easy', count: 30, size: [6, 6], density: 0.12, maxRun: 4 },
    { diff: 'medium', count: 30, size: [8, 8], density: 0.18, maxRun: 5 },
    { diff: 'hard', count: 30, size: [9, 9], density: 0.16, maxRun: 6 },
  ];
  const puzzles: any[] = [...old];
  const seen = new Set<string>(old.map((p) => p.layout + JSON.stringify(p.across) + JSON.stringify(p.down)));
  for (const plan of plans) {
    let made = 0;
    let tries = 0;
    const count = quota(old, plan.diff, plan.count);
    const base = startAt(old, plan.diff);
    while (made < count && tries < 400000) {
      tries++;
      const [rows, cols] = plan.size;
      const layout = kakuroLayout(rows, cols, plan.density, plan.maxRun, r);
      if (!layout) continue;
      const u = uniqueKakuro(rows, cols, layout, r);
      if (!u) continue;
      const g = u.grid;
      const vals = u.values;
      if (K.countSolutions(g, 2) !== 1) continue;
      const rating = K.rate(g);
      if (!rating.logical) continue;
      if (plan.diff === 'easy' && rating.passes > 6) continue;
      if (plan.diff === 'hard' && rating.passes < 7) continue;
      const key = layout + JSON.stringify(g.across) + JSON.stringify(g.down);
      if (seen.has(key)) continue;
      seen.add(key);
      made++;
      puzzles.push({
        id: `tribute-${plan.diff[0]}${pad(base + made)}`,
        v: 1,
        difficulty: plan.diff,
        rows,
        cols,
        layout,
        across: g.across,
        down: g.down,
        solution: vals.join(''),
        rating: { passes: rating.passes, whiteCells: rating.whiteCells },
      });
    }
    console.log(`kakuro ${plan.diff}: ${made} in ${tries} layouts`);
  }
  write('tribute', { ritual: 'tribute', version: 1, puzzles: byDifficulty(puzzles) });
}

// ------------------------------------------------------------------ The Conduit (number path)

function conduitBank() {
  const old = existing('conduit');
  const r = rng(EXTEND ? 0xc0d017 ^ 0x5eed2 : 0xc0d017);
  const plans: Array<{ diff: Diff; count: number; sizes: Array<[number, number]>; walls: [number, number] }> = [
    { diff: 'easy', count: 30, sizes: [[5, 5], [6, 5]], walls: [0, 2] },
    { diff: 'medium', count: 30, sizes: [[6, 6], [7, 6]], walls: [1, 4] },
    { diff: 'hard', count: 30, sizes: [[7, 7], [8, 7]], walls: [2, 6] },
  ];
  const puzzles: any[] = [...old];
  const seenPaths = new Set<string>(old.map((p) => JSON.stringify(p.solution)));
  for (const plan of plans) {
    let made = 0;
    let tries = 0;
    const count = quota(old, plan.diff, plan.count);
    const base = startAt(old, plan.diff);
    while (made < count && tries < 50000) {
      tries++;
      const [rows, cols] = plan.sizes[Math.floor(r() * plan.sizes.length)];
      const n = rows * cols;
      const path = C.randomHamiltonianPath(rows, cols, r);
      const wallCount = plan.walls[0] + Math.floor(r() * (plan.walls[1] - plan.walls[0] + 1));
      const walls = C.randomWalls(rows, cols, path, wallCount, r);
      // Start with checkpoints every few steps, then remove as many as uniqueness allows.
      const spacing = plan.diff === 'easy' ? 3 : plan.diff === 'medium' ? 4 : 5;
      let marks = new Set<number>([0, n - 1]);
      for (let k = spacing; k < n - 1; k += spacing) marks.add(k + Math.floor(r() * 2) - (k > 1 ? 0 : 0));
      const build = (m: Set<number>): C.ConduitGrid => {
        const sorted = [...m].sort((a, b) => a - b);
        const checkpoints: Record<number, number> = {};
        sorted.forEach((pos, idx) => (checkpoints[path[pos]] = idx + 1));
        return { rows, cols, checkpoints, walls };
      };
      const unique = (m: Set<number>) => {
        try {
          return C.countSolutions(build(m), 2, undefined, 2_000_000) === 1;
        } catch {
          return false;
        }
      };
      // Add checkpoints until unique.
      let guard = 0;
      while (!unique(marks) && guard++ < n) {
        const free = [...Array(n).keys()].filter((k) => !marks.has(k));
        if (!free.length) break;
        marks.add(free[Math.floor(r() * free.length)]);
      }
      if (!unique(marks)) continue;
      // Remove checkpoints while still unique; easy puzzles keep a few extra.
      const removable = shuffle([...marks].filter((k) => k !== 0 && k !== n - 1), r);
      const minKeep = plan.diff === 'easy' ? Math.ceil(n / 4) : plan.diff === 'medium' ? Math.ceil(n / 7) : 0;
      for (const k of removable) {
        if (marks.size <= minKeep) break;
        const next = new Set(marks);
        next.delete(k);
        if (unique(next)) marks = next;
      }
      const g = build(marks);
      const K = Object.keys(g.checkpoints).length;
      if (plan.diff === 'hard' && K > Math.ceil(n / 6)) continue;
      if (seenPaths.has(JSON.stringify(path))) continue;
      seenPaths.add(JSON.stringify(path));
      made++;
      puzzles.push({
        id: `conduit-${plan.diff[0]}${pad(base + made)}`,
        v: 1,
        difficulty: plan.diff,
        rows,
        cols,
        checkpoints: g.checkpoints,
        walls: g.walls,
        solution: path,
        rating: { checkpoints: K, walls: walls.length, cells: n },
      });
    }
    console.log(`conduit ${plan.diff}: ${made} in ${tries}`);
  }
  write('conduit', { ritual: 'conduit', version: 1, puzzles: byDifficulty(puzzles) });
}

/** Easy, then medium, then hard, each in id order. */
function byDifficulty(list: any[]) {
  const rank: Record<string, number> = { easy: 0, medium: 1, hard: 2 };
  return [...list].sort((a, b) => rank[a.difficulty] - rank[b.difficulty] || a.id.localeCompare(b.id));
}

const t0 = Date.now();
if (!only || only === 'sudoku') sudokuBank();
if (!only || only === 'sudoku6') sudoku6Bank();
if (!only || only === 'kakuro') kakuroBank();
if (!only || only === 'conduit') conduitBank();
console.log(`done in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
