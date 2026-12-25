// The featured tribute for a local day. Deterministic from the date, so the
// same day always features the same puzzle; if the player has already solved
// it, the next unsolved puzzle of the same ritual and difficulty stands in.
//
// Rotation: the ritual cycles Tribute → Order → Conduit by day number.
// Difficulty follows the week: Monday–Tuesday easy, Wednesday–Friday medium,
// weekends hard, so the week builds. Kakuro is never harder than medium on a
// weekday, keeping it the gentle entry ritual.
//
// Easy days are quick play: an Easy Order is always the quick 6×6 grid. The
// classic 9×9 Easy grids stay in the Rituals screen for a longer sitting.

import { hash } from './rng.ts';
import { daysBetween, weekday } from './time.ts';
import type { Difficulty, PuzzleBase, Ritual } from '../puzzles/types.ts';
import { puzzleKey, variantOf } from '../puzzles/types.ts';

/** The board format a daily of this ritual and difficulty uses ('' for any). */
export function dailyVariant(ritualId: string, diff: Difficulty): string {
  if (ritualId === 'order') return diff === 'easy' ? 'quick' : 'classic';
  return '';
}

/** The ritual a brand-new player is featured. */
export const FIRST_RITUAL = 'order';

export const EPOCH = '2026-11-23'; // a Monday: day 0 of the rotation

const RANK: Record<Difficulty, number> = { easy: 0, medium: 1, hard: 2 };

/**
 * New players are eased in: their very first tribute is always the first quick
 * 6×6 Order (Sudoku), the kind most people already know, so the title page, the
 * first seal and the daily all open the same board. Then difficulty is capped at easy until 5 tributes and at
 * medium until 15. `clearance` is the player's count of paid tributes.
 */
export function dailyPick(
  rituals: Ritual<any, any>[],
  key: string,
  solved: Set<string>,
  clearance = Infinity,
  /** `ritual:id` answered at any version: never re-featured after a retune. */
  answeredIds: Set<string> = new Set(),
): { ritual: Ritual<any, any>; puzzle: PuzzleBase; standIn: boolean } {
  const done = (p: PuzzleBase) => solved.has(puzzleKey(ritual.id, p)) || answeredIds.has(`${ritual.id}:${p.id}`);
  const day = daysBetween(EPOCH, key);
  const first = clearance === 0 ? rituals.find((r) => r.id === FIRST_RITUAL) : undefined;
  const ritual = first ?? rituals[((day % rituals.length) + rituals.length) % rituals.length];
  const wd = weekday(key);
  let diff: Difficulty = wd <= 1 ? 'easy' : wd <= 4 ? 'medium' : 'hard';
  const cap: Difficulty = clearance < 5 ? 'easy' : clearance < 15 ? 'medium' : 'hard';
  if (RANK[diff] > RANK[cap]) diff = cap;
  const kind = dailyVariant(ritual.id, diff);
  const pool = ritual.puzzles.filter((p) => p.difficulty === diff && (!kind || variantOf(ritual, p) === kind));
  const list = pool.length ? pool : ritual.puzzles;
  const start = first ? 0 : hash(`nhuum:${key}`) % list.length;
  for (let k = 0; k < list.length; k++) {
    const p = list[(start + k) % list.length];
    if (!done(p)) return { ritual, puzzle: p, standIn: k > 0 };
  }
  // Every puzzle of this kind is solved: try the rest of the ritual's bank.
  const rest = ritual.puzzles.find((p) => !done(p));
  return { ritual, puzzle: rest ?? list[start], standIn: true };
}
