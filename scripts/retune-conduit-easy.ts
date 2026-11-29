// Retunes the Easy Conduit progression (npm run retune:conduit).
//
// The original Easy generator kept at least a quarter of the cells as
// checkpoints, so many chambers drew themselves: the marks handed over the
// route. This pass keeps every chamber's board, size, walls and solution path,
// and only moves its checkpoints, so the line has to be thought about:
//
//   - Chambers 1–5 are the approachable opening and are never touched.
//   - Every later chamber must leave the player a band of real decisions
//     (src/puzzles/conduit/rate.ts): 5–8 for chambers 6–15, then 6–9.
//     Medium chambers sit around 10.
//   - A chamber already in its band is left exactly as shipped (v1).
//   - A retuned chamber is still proven unique, and its version is bumped so
//     saves and records keyed by the old version stay valid.
//
// Deterministic: the same bank in gives the same bank out.

import { readFileSync, writeFileSync } from 'node:fs';
import { rng, shuffle } from '../src/core/rng.ts';
import * as C from '../src/puzzles/conduit/solver.ts';
import { conduitDecisions } from '../src/puzzles/conduit/rate.ts';

const FILE = new URL('../src/content/banks/conduit.json', import.meta.url);
const bank = JSON.parse(readFileSync(FILE, 'utf8'));
export const band = (n: number): [number, number] => (n <= 5 ? [0, 99] : n <= 15 ? [5, 8] : [6, 9]);
const MIN_MARKS = 5;
const MAX_MARKS = 10;
const seenPaths = new Set<string>(bank.puzzles.map((q: any) => JSON.stringify(q.solution)));

let changed = 0;
for (const p of bank.puzzles) {
  if (p.difficulty !== 'easy') continue;
  const num = Number(p.id.slice(-3));
  const [lo, hi] = band(num);
  const now = conduitDecisions(p).decisions;
  if (now >= lo && now <= hi) continue;
  const r = rng(0xc0d0 + num);
  const n = p.rows * p.cols;
  let path: number[] = p.solution;
  let walls: Array<[number, number]> = p.walls;
  const build = (m: Set<number>) => {
    const checkpoints: Record<number, number> = {};
    [...m].sort((a, b) => a - b).forEach((pos, idx) => (checkpoints[path[pos]] = idx + 1));
    return { rows: p.rows, cols: p.cols, walls, checkpoints, solution: path };
  };
  const unique = (m: Set<number>) => {
    try {
      return C.countSolutions(build(m), 2, undefined, 2_000_000) === 1;
    } catch {
      return false;
    }
  };
  const score = (m: Set<number>) => conduitDecisions(build(m)).decisions;
  let current = new Set<number>(Object.keys(p.checkpoints).map((c) => path.indexOf(Number(c))));
  const before = current.size;
  let best: Set<number> | null = null;
  let newRoute = false;
  for (let attempt = 0; attempt < 1200 && !best; attempt++) {
    // Some routes are forced by the board's shape whatever the marks say. After
    // 200 tries on the shipped route, draw a fresh route on the same board size.
    if (attempt >= 200 && attempt % 20 === 0) {
      path = C.randomHamiltonianPath(p.rows, p.cols, r);
      if (seenPaths.has(JSON.stringify(path))) continue;
      walls = C.randomWalls(p.rows, p.cols, path, Math.floor(r() * 3), r);
      current = new Set([0, n - 1]);
      newRoute = true;
    }
    // Start from the shipped marks (or, later, a fresh spread), then remove marks
    // one at a time while the answer stays unique, stopping inside the band.
    let marks = new Set(current);
    if (attempt >= 40 && attempt % 20 !== 0) {
      marks = new Set([0, n - 1]);
      const gap = 3 + Math.floor(r() * 2);
      for (let k = gap; k < n - 1; k += gap) marks.add(Math.min(n - 2, k + Math.floor(r() * 2)));
      let guard = 0;
      while (!unique(marks) && guard++ < n) marks.add(1 + Math.floor(r() * (n - 2)));
      if (!unique(marks)) continue;
    }
    if (score(marks) > hi) {
      // Too hard for Easy: add marks where they cut the most decisions.
      for (const k of shuffle([...Array(n - 2).keys()].map((x) => x + 1), r)) {
        if (marks.has(k)) continue;
        const next = new Set(marks).add(k);
        if (score(next) < score(marks)) marks = next;
        if (score(marks) <= hi) break;
      }
    }
    for (const k of shuffle([...marks].filter((x) => x !== 0 && x !== n - 1), r)) {
      const s = score(marks);
      if (s >= lo) break;
      if (marks.size <= MIN_MARKS) break;
      const next = new Set(marks);
      next.delete(k);
      if (score(next) <= hi && unique(next)) marks = next;
    }
    const s = score(marks);
    if (s >= lo && s <= hi && marks.size >= MIN_MARKS && marks.size <= MAX_MARKS && unique(marks)) best = marks;
  }
  if (!best) {
    console.log(`${p.id}: no retune found (decisions ${now}), left as shipped`);
    continue;
  }
  const g = build(best);
  p.checkpoints = g.checkpoints;
  p.walls = walls;
  p.solution = path;
  seenPaths.add(JSON.stringify(path));
  p.v += 1;
  p.rating = { ...p.rating, checkpoints: best.size, walls: walls.length, decisions: score(best) };
  changed++;
  console.log(`${p.id}: ${before} marks/${now} decisions -> ${best.size} marks/${score(best)} decisions${newRoute ? ', new route' : ''} (v${p.v})`);
}
// Record the measured effort on every Easy chamber, retuned or not.
for (const p of bank.puzzles) if (p.difficulty === 'easy') p.rating.decisions = conduitDecisions(p).decisions;
writeFileSync(FILE, JSON.stringify(bank, null, 1) + '\n');
console.log(`retuned ${changed} easy chambers`);
