// The line on the results panel after a solve. It shifts with the Movement
// (by Clearance) and the covenant's state, and is fixed per puzzle key, so a
// re-render never changes it.

import pool from './solve-lines.json';
import type { Condition } from '../core/covenant.ts';

export type CovenantBucket = 'stable' | 'unstable' | 'lapsed' | 'none';

export function covenantBucket(c: Condition): CovenantBucket {
  return c === 'stable' || c === 'unstable' || c === 'lapsed' ? c : 'none';
}

function fnv(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** One line for this puzzle, from its movement's lines plus its covenant state's lines. */
export function solveLine(key: string, movement: number, condition: Condition): string {
  const m = String(Math.max(1, Math.min(4, Math.floor(movement) || 1))) as '1' | '2' | '3' | '4';
  const bucket = covenantBucket(condition);
  const lines = [...pool.movement[m], ...pool.covenant[bucket]];
  return lines[fnv(`${key}|${m}|${bucket}`) % lines.length];
}
