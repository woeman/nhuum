// Builds the experimental Futoshiki bank (src/content/banks/precedence.json)
// from a fixed seed. Every puzzle is proven unique by the exhaustive solver
// and solvable without guessing by the human-style solver (logicSolve).
//
//   npx tsx scripts/generate-futoshiki.ts [perDifficulty=30]
//
// Easy 5×5, medium 6×6, hard 7×7. Clues (signs and givens) are removed in a
// random order while the answer stays unique; easy puzzles keep back some of
// what could be removed so they stay gentle. Ids are stable for a given seed.
//
//   node --experimental-strip-types scripts/generate-futoshiki.ts --extend
//
// keeps every shipped puzzle exactly as it is and appends new ones (from a
// second seed) until each difficulty reaches EXTEND_TO. Ids continue the
// sequence, so saves stay valid. Each new batch is shipped gentlest first
// (fewest logic passes, then the most clues). Easy 5×5 is the first layer of
// the descent and the one daily seals open on, so it holds a year of them
// (the Precedence holds a seal three days in four: 274 days a year).

import { readFileSync, writeFileSync } from 'node:fs';
import { rng } from '../src/core/rng.ts';
import { allSigns, countSolutions, logicSolve, randomLatin } from '../src/puzzles/futoshiki/solver.ts';

type Diff = 'easy' | 'medium' | 'hard';
const EXTEND = process.argv.includes('--extend');
const PER = EXTEND ? 0 : Number(process.argv[2] ?? 30);
const EXTEND_TO: Record<Diff, number> = { easy: 280, medium: 280, hard: 280 };
const SIZE: Record<Diff, number> = { easy: 5, medium: 6, hard: 7 };
/** Share of removable clues an easy/medium/hard puzzle keeps anyway. */
const KEEP: Record<Diff, number> = { easy: 0.35, medium: 0.12, hard: 0 };
const r = rng(EXTEND ? 0xf07051 ^ 0x5eed2 : 0xf07051);
const pad = (k: number) => String(k).padStart(3, '0');

function make(d: Diff) {
  const n = SIZE[d];
  const sol = randomLatin(n, r);
  const signs = allSigns(n, sol);
  const across = signs.across.slice();
  const down = signs.down.slice();
  const givens = sol.slice();
  const shape = () => ({ n, across: across.join(''), down: down.join('') });
  // Every clue, shuffled: ['g', i] a given, ['a', i] an across sign, ['d', i] a down sign.
  const clues: Array<['g' | 'a' | 'd', number]> = [
    ...givens.map((_, i) => ['g', i] as ['g', number]),
    ...across.map((_, i) => ['a', i] as ['a', number]),
    ...down.map((_, i) => ['d', i] as ['d', number]),
  ];
  for (let i = clues.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [clues[i], clues[j]] = [clues[j], clues[i]];
  }
  // A clue goes only if the answer stays unique AND a person can still reach it
  // without guessing (logicSolve), so every puzzle is calm to solve.
  for (const [kind, i] of clues) {
    if (r() < KEEP[d]) continue;
    const arr = kind === 'g' ? givens : kind === 'a' ? across : down;
    const old = arr[i];
    arr[i] = (kind === 'g' ? 0 : '.') as never;
    if (countSolutions(shape(), givens, 2) !== 1 || logicSolve(shape(), givens) < 0) arr[i] = old as never;
  }
  const s = shape();
  const clueCount = givens.filter(Boolean).length + [...s.across, ...s.down].filter((c) => c !== '.').length;
  return { n, givens: givens.join(''), across: s.across, down: s.down, solution: sol.join(''), clues: clueCount, passes: logicSolve(s, givens) };
}

const FILE = new URL('../src/content/banks/precedence.json', import.meta.url);
const shipped: any[] = EXTEND ? JSON.parse(readFileSync(FILE, 'utf8')).puzzles : [];
const puzzles: unknown[] = [];
const seen = new Set<string>(shipped.map((p) => p.givens + p.across + p.down));
const grids = new Set<string>(shipped.map((p) => p.solution));
for (const d of ['easy', 'medium', 'hard'] as Diff[]) {
  const old = shipped.filter((p) => p.difficulty === d);
  const want = EXTEND ? Math.max(0, EXTEND_TO[d] - old.length) : PER;
  const made: ReturnType<typeof make>[] = [];
  while (made.length < want) {
    const p = make(d);
    const sig = p.givens + p.across + p.down;
    if (seen.has(sig) || (EXTEND && grids.has(p.solution))) continue;
    // Belt and braces: prove it again from the stored strings.
    if (countSolutions({ n: p.n, across: p.across, down: p.down }, [...p.givens].map(Number), 2) !== 1) continue;
    seen.add(sig);
    grids.add(p.solution);
    made.push(p);
  }
  if (EXTEND) made.sort((a, b) => a.passes - b.passes || b.clues - a.clues);
  puzzles.push(...old, ...made.map((p, k) => ({ id: `precedence-${d[0]}${pad(old.length + k + 1)}`, v: 1, difficulty: d, ...p })));
  console.log(d, old.length, '+', made.length);
}
writeFileSync(FILE, JSON.stringify({ ritual: 'precedence', experimental: true, puzzles }, null, 1) + '\n');
console.log('wrote precedence.json', puzzles.length);
