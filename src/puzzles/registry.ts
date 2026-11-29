// Every ritual the app knows, in the order they are shown. Add new puzzle types here.
import { conduit } from './conduit/ritual.ts';
import { tribute } from './kakuro/ritual.ts';
import { order } from './sudoku/ritual.ts';
import { precedence } from './futoshiki/ritual.ts';
import { redaction } from './hitori/ritual.ts';
import type { PuzzleBase, Ritual } from './types.ts';

// Kakuro first: it is the gentlest way in. These drive the daily pick, the
// seals and every count; experimental rituals never do. The Precedence
// (Futoshiki) left the lab on Nov 29 2026 as the fourth.
export const RITUALS: Ritual<any, any>[] = [tribute, order, conduit, precedence];

/**
 * Experimental rituals, shown only in the lab: open the game once with ?lab
 * (remembered on this device) and they appear at the end of Rituals; ?lab=off
 * hides them again. Not linked from anywhere in the live game. A lab solve is
 * practice only (App.complete): it never counts as tribute, presses a seal or
 * moves the covenant, so a preview can change freely before it launches.
 *
 * The Redaction (Hitori) joined the lab on Nov 29 2026 as a candidate fifth.
 */
export const LAB_RITUALS: Ritual<any, any>[] = [redaction];
const LAB_KEY = 'nhuum.lab';
export function labOn(): boolean {
  try {
    if (typeof location !== 'undefined') {
      const q = new URLSearchParams(location.search).get('lab');
      if (q === 'off') localStorage.removeItem(LAB_KEY);
      else if (q !== null) localStorage.setItem(LAB_KEY, '1');
    }
    return typeof localStorage !== 'undefined' && localStorage.getItem(LAB_KEY) === '1';
  } catch {
    return false;
  }
}
/** What the Rituals screen lists. */
export const shownRituals = (): Ritual<any, any>[] => (labOn() ? [...RITUALS, ...LAB_RITUALS] : RITUALS);

/** True for a ritual that is only in the lab. */
export const isLab = (id: string): boolean => LAB_RITUALS.some((r) => r.id === id);

export function ritualById(id: string): Ritual<any, any> | undefined {
  return shownRituals().find((r) => r.id === id);
}

export function findPuzzle(ritualId: string, puzzleId: string): { ritual: Ritual<any, any>; puzzle: PuzzleBase } | null {
  const ritual = ritualById(ritualId);
  const puzzle = ritual?.puzzles.find((p) => p.id === puzzleId);
  return ritual && puzzle ? { ritual, puzzle } : null;
}

/**
 * The rituals the day's three seals ask for (src/core/seals.ts). With four
 * here the lineup is the day's featured ritual and the two after it, so each
 * ritual rests one day in four. A resting ritual still fills an open seal as a
 * stand-in.
 */
export const SEAL_POOL: string[] = RITUALS.map((r) => r.id);
