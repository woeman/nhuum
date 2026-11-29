// Every ritual the app knows, in the order they are shown. Add new puzzle types here.
import { conduit } from './conduit/ritual.ts';
import { tribute } from './kakuro/ritual.ts';
import { order } from './sudoku/ritual.ts';
import { precedence } from './futoshiki/ritual.ts';
import type { PuzzleBase, Ritual } from './types.ts';

// Kakuro first: it is the gentlest way in. These three drive the daily pick,
// the terminal tiles and every count; experimental rituals never do.
export const RITUALS: Ritual<any, any>[] = [tribute, order, conduit];

/**
 * Experimental rituals, shown only in the lab: open the game once with ?lab
 * (remembered on this device) and they appear at the end of Rituals; ?lab=off
 * hides them again. Not linked from anywhere in the live game.
 */
export const LAB_RITUALS: Ritual<any, any>[] = [precedence];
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

export function ritualById(id: string): Ritual<any, any> | undefined {
  return shownRituals().find((r) => r.id === id);
}

export function findPuzzle(ritualId: string, puzzleId: string): { ritual: Ritual<any, any>; puzzle: PuzzleBase } | null {
  const ritual = ritualById(ritualId);
  const puzzle = ritual?.puzzles.find((p) => p.id === puzzleId);
  return ritual && puzzle ? { ritual, puzzle } : null;
}

/**
 * The rituals the day's three seals ask for (src/core/seals.ts). With more
 * than three here the lineup rotates by day. A ritual left out can still fill
 * an open seal as a stand-in.
 */
export const SEAL_POOL: string[] = RITUALS.map((r) => r.id);
