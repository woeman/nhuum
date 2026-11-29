// How the build splits a bank (vite.config.ts, plugin nhuum-split-banks):
// `core` is every puzzle without its stored solution or ratings, `solutions`
// the solutions by id. See src/puzzles/banks.ts.

const RATINGS = ['rating', 'passes', 'clues'];

type Bank = { puzzles: Array<Record<string, unknown>> };

export function splitBank(bank: Bank, part: 'core' | 'solutions'): unknown {
  if (part === 'solutions') return Object.fromEntries(bank.puzzles.map((p) => [p.id, p.solution]));
  return { puzzles: bank.puzzles.map((p) => Object.fromEntries(Object.entries(p).filter(([k]) => k !== 'solution' && !RATINGS.includes(k)))) };
}
