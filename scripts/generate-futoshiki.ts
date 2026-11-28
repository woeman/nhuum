// Builds the experimental Futoshiki bank (src/content/banks/precedence.json)
// from a fixed seed. Every puzzle is proven unique by the exhaustive solver
// and solvable without guessing by the human-style solver (logicSolve).
//
//   npx tsx scripts/generate-futoshiki.ts [perDifficulty=30]
//
// Easy 5×5, medium 6×6, hard 7×7. Clues (signs and givens) are removed in a
// random order while the answer stays unique; easy puzzles keep back some of
// what could be removed so they stay gentle. Ids are stable for a given seed.

import { writeFileSync } from 'node:fs';
import { rng } from '../src/core/rng.ts';
import { allSigns, countSolutions, logicSolve, randomLatin } from '../src/puzzles/futoshiki/solver.ts';

type Diff = 'easy' | 'medium' | 'hard';
const PER = Number(process.argv[2] ?? 30);
const SIZE: Record<Diff, number> = { easy: 5, medium: 6, hard: 7 };
/** Share of removable clues an easy/medium/hard puzzle keeps anyway. */
const KEEP: Record<Diff, number> = { easy: 0.35, medium: 0.12, hard: 0 };
const r = rng(0xf07051);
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

const puzzles: unknown[] = [];
const seen = new Set<string>();
for (const d of ['easy', 'medium', 'hard'] as Diff[]) {
  let k = 0;
  while (k < PER) {
    const p = make(d);
    const sig = p.givens + p.across + p.down;
    if (seen.has(sig)) continue;
    seen.add(sig);
    // Belt and braces: prove it again from the stored strings.
    if (countSolutions({ n: p.n, across: p.across, down: p.down }, [...p.givens].map(Number), 2) !== 1) continue;
    k++;
    puzzles.push({ id: `precedence-${d[0]}${pad(k)}`, v: 1, difficulty: d, ...p });
  }
  console.log(d, k);
}
writeFileSync(new URL('../src/content/banks/precedence.json', import.meta.url), JSON.stringify({ ritual: 'precedence', experimental: true, puzzles }, null, 1) + '\n');
console.log('wrote precedence.json', puzzles.length);
