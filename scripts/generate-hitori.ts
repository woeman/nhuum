// Builds the experimental Hitori bank (src/content/banks/redaction.json) for
// The Redaction, from a fixed seed. Every puzzle is proven to have exactly one
// answer under the plain Hitori rules (countSolutions) and to be solvable
// without guessing by the human-style solver (logicSolve).
//
//   node --experimental-strip-types scripts/generate-hitori.ts
//
// Easy 5×5 and Medium 6×6 need only sight and the joining rule (logic level
// 1 or 2). Hard 7×7 needs at least one step of looking ahead (level 3). Each
// difficulty ships gentlest first. Ids are stable for a given seed.

import { writeFileSync } from 'node:fs';
import { rng } from '../src/core/rng.ts';
import { candidate, countSolutions, isSolved, logicSolve, solve } from '../src/puzzles/hitori/solver.ts';

type Diff = 'easy' | 'medium' | 'hard';
// 280 a layer: a year of daily seals without a repeat, ready for the day it leaves the lab (tests/supply.test.ts).
const COUNT: Record<Diff, number> = { easy: 280, medium: 280, hard: 280 };
const SIZE: Record<Diff, number> = { easy: 5, medium: 6, hard: 7 };
/** Logic level a puzzle must need, at least and at most. */
const LEVEL: Record<Diff, [number, number]> = { easy: [1, 2], medium: [2, 2], hard: [3, 3] };
const r = rng(0x4ed4c7);
const pad = (k: number) => String(k).padStart(3, '0');

const puzzles: unknown[] = [];
const seen = new Set<string>();
for (const d of ['easy', 'medium', 'hard'] as Diff[]) {
  const n = SIZE[d];
  const made: Array<{ n: number; grid: string; solution: string; level: number; struck: number }> = [];
  let tries = 0;
  while (made.length < COUNT[d]) {
    tries++;
    const c = candidate(n, r, 0.28 + r() * 0.07);
    if (seen.has(c.grid)) continue;
    const shape = { n, grid: c.grid };
    if (countSolutions(shape, 2) !== 1) continue;
    const level = logicSolve(shape);
    if (level < LEVEL[d][0] || level > LEVEL[d][1]) continue;
    // Belt and braces: the solver's one answer is the one we built.
    if (solve(shape) !== c.solution || !isSolved(shape, [...c.solution].map(Number))) throw new Error(`mismatch at ${d} ${made.length}`);
    seen.add(c.grid);
    made.push({ n, grid: c.grid, solution: c.solution, level, struck: [...c.solution].filter((x) => x === '1').length });
  }
  made.sort((a, b) => a.level - b.level || b.struck - a.struck);
  puzzles.push(...made.map((p, k) => ({ id: `redaction-${d[0]}${pad(k + 1)}`, v: 1, difficulty: d, n: p.n, grid: p.grid, solution: p.solution, passes: p.level })));
  console.log(d, made.length, `(${tries} tried)`);
}
const FILE = new URL('../src/content/banks/redaction.json', import.meta.url);
writeFileSync(FILE, JSON.stringify({ ritual: 'redaction', experimental: true, puzzles }, null, 1) + '\n');
console.log('wrote redaction.json', puzzles.length);
