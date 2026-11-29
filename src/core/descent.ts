// The descent: after a puzzle, "Go deeper" opens a harder layer of the same
// ritual, linked to the one just answered.
//
//   The Order    Quick 6×6  →  Classic 9×9 Easy  →  Classic 9×9 Medium
//   The Tribute  Easy 6×6   →  Medium 8×8        →  Hard 9×9
//   The Conduit  Easy       →  Medium            →  Hard, and each layer is
//                turned so that its entrance (1) sits where the last line ran out.
//   The Precedence  Easy 5×5  →  Medium 6×6  →  Hard 7×7
//   The Redaction   Easy 5×5  →  Medium 6×6  →  Hard 7×7 (lab only for now)
//
// Every layer is an ordinary, verified puzzle from the bank, so uniqueness,
// hints, saves and tributes work exactly as they do anywhere else: a layer
// answered for the first time is a tribute in its own right, though layers
// below the first add only half a tribute to clearance. The descent adds
// the depth reached (shown on results and in the Log) and a heavier
// acceptance as it goes down.
//
// Which puzzle a layer opens is fixed by the puzzle above it (a hash of its
// id), skipping puzzles already answered, so the same quick puzzle always
// leads to the same place until you have been there.

import { hash } from './rng.ts';
import type { Difficulty, PuzzleBase, Ritual } from '../puzzles/types.ts';
import { variantOf } from '../puzzles/types.ts';

export interface Layer {
  difficulty: Difficulty;
  /** Board format within the ritual ('' for any). */
  variant: string;
}

export const CHAINS: Record<string, Layer[]> = {
  order: [
    { variant: 'quick', difficulty: 'easy' },
    { variant: 'classic', difficulty: 'easy' },
    { variant: 'classic', difficulty: 'medium' },
  ],
  tribute: [
    { variant: '', difficulty: 'easy' },
    { variant: '', difficulty: 'medium' },
    { variant: '', difficulty: 'hard' },
  ],
  conduit: [
    { variant: '', difficulty: 'easy' },
    { variant: '', difficulty: 'medium' },
    { variant: '', difficulty: 'hard' },
  ],
  // The Precedence: 5×5 → 6×6 → 7×7.
  precedence: [
    { variant: '', difficulty: 'easy' },
    { variant: '', difficulty: 'medium' },
    { variant: '', difficulty: 'hard' },
  ],
  // The Redaction (lab): 5×5 → 6×6 → 7×7, the last needing a step of looking ahead.
  redaction: [
    { variant: '', difficulty: 'easy' },
    { variant: '', difficulty: 'medium' },
    { variant: '', difficulty: 'hard' },
  ],
};

/** Which layer of its ritual's chain a puzzle belongs to (0 = the top), or -1. */
export function layerOf(ritual: Ritual<any, any>, p: PuzzleBase): number {
  const chain = CHAINS[ritual.id];
  if (!chain) return -1;
  return chain.findIndex((l) => l.difficulty === p.difficulty && (!l.variant || l.variant === variantOf(ritual, p)));
}

/** How many layers the ritual's descent has. */
export const layersIn = (ritualId: string) => CHAINS[ritualId]?.length ?? 1;

/**
 * The layer below this puzzle, or null at the bottom. `answered` says whether
 * a puzzle has been answered before; those are skipped while any remain.
 */
export function deeper(ritual: Ritual<any, any>, p: PuzzleBase, answered: (q: PuzzleBase) => boolean): { puzzle: PuzzleBase; layer: number } | null {
  const at = layerOf(ritual, p);
  const below = CHAINS[ritual.id]?.[at + 1];
  if (at < 0 || !below) return null;
  const pool = ritual.puzzles.filter((q) => q.difficulty === below.difficulty && (!below.variant || below.variant === variantOf(ritual, q)));
  if (!pool.length) return null;
  const start = hash(`nhuum:descent:${ritual.id}:${p.id}`) % pool.length;
  for (let k = 0; k < pool.length; k++) {
    const q = pool[(start + k) % pool.length];
    if (!answered(q)) return { puzzle: q, layer: at + 1 };
  }
  return { puzzle: pool[start], layer: at + 1 };
}
