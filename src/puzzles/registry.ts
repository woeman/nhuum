// Every ritual the app knows, in the order they are shown. Add new puzzle types here.
import { conduit } from './conduit/ritual.ts';
import { tribute } from './kakuro/ritual.ts';
import { order } from './sudoku/ritual.ts';
import type { PuzzleBase, Ritual } from './types.ts';

// Kakuro first: it is the gentlest way in.
export const RITUALS: Ritual<any, any>[] = [tribute, order, conduit];

export function ritualById(id: string): Ritual<any, any> | undefined {
  return RITUALS.find((r) => r.id === id);
}

export function findPuzzle(ritualId: string, puzzleId: string): { ritual: Ritual<any, any>; puzzle: PuzzleBase } | null {
  const ritual = ritualById(ritualId);
  const puzzle = ritual?.puzzles.find((p) => p.id === puzzleId);
  return ritual && puzzle ? { ritual, puzzle } : null;
}
