// The build splits each bank into ?core and ?solutions (see vite.config.ts and src/puzzles/banks.ts).
declare module '*.json?core' {
  const bank: { puzzles: import('../../puzzles/types.ts').PuzzleBase[] };
  export default bank;
}
declare module '*.json?solutions' {
  const solutions: Record<string, unknown>;
  export default solutions;
}
