// The featured tribute for a local day. Deterministic from the date, so the
// same day always features the same puzzle; if the player has already solved
// it, the next unsolved puzzle of the same ritual and difficulty stands in.
//
// Rotation: the ritual cycles Tribute → Order → Conduit by day number.
// Difficulty follows the week: Monday–Tuesday easy, Wednesday–Friday medium,
// weekends hard, so the week builds. Kakuro is never harder than medium on a
// weekday, keeping it the gentle entry ritual.

import { hash } from './rng.ts';
import { daysBetween, weekday } from './time.ts';
import type { Difficulty, PuzzleBase, Ritual } from '../puzzles/types.ts';
import { puzzleKey } from '../puzzles/types.ts';

export const EPOCH = '2026-11-23'; // a Monday: day 0 of the rotation

const RANK: Record<Difficulty, number> = { easy: 0, medium: 1, hard: 2 };

/**
 * New players are eased in: their very first tribute is always an easy
 * Tribute (Kakuro), then difficulty is capped at easy until 5 tributes and at
 * medium until 15. `clearance` is the player's count of paid tributes.
 */
export function dailyPick(
  rituals: Ritual<any, any>[],
  key: string,
  solved: Set<string>,
  clearance = Infinity,
): { ritual: Ritual<any, any>; puzzle: PuzzleBase; standIn: boolean } {
  const day = daysBetween(EPOCH, key);
  const first = clearance === 0 ? rituals.find((r) => r.id === 'tribute') : undefined;
  const ritual = first ?? rituals[((day % rituals.length) + rituals.length) % rituals.length];
  const wd = weekday(key);
  let diff: Difficulty = wd <= 1 ? 'easy' : wd <= 4 ? 'medium' : 'hard';
  const cap: Difficulty = clearance < 5 ? 'easy' : clearance < 15 ? 'medium' : 'hard';
  if (RANK[diff] > RANK[cap]) diff = cap;
  const pool = ritual.puzzles.filter((p) => p.difficulty === diff);
  const list = pool.length ? pool : ritual.puzzles;
  const start = hash(`nhuum:${key}`) % list.length;
  for (let k = 0; k < list.length; k++) {
    const p = list[(start + k) % list.length];
    if (!solved.has(puzzleKey(ritual.id, p))) return { ritual, puzzle: p, standIn: k > 0 };
  }
  // Every puzzle of this kind is solved: try the rest of the ritual's bank.
  const rest = ritual.puzzles.find((p) => !solved.has(puzzleKey(ritual.id, p)));
  return { ritual, puzzle: rest ?? list[start], standIn: true };
}
