// The day's three seals: three tributes the Constant would take today, one per
// slot. One tribute still counts fully toward progress and the covenant; the
// seals only add a pull toward all three, and the room is quieter once they
// are all pressed. Nothing here is ever a penalty.
//
// Slots are data: the lineup is drawn from a pool of ritual ids (see
// SEAL_POOL in src/puzzles/registry.ts). A ritual on today's lineup seals only
// its own slot, so three of one kind fill one seal. A ritual that is not on
// the lineup (resting today, or a lab ritual) stands in for the first open
// slot, so any puzzle type can count as one of the three.

import { hash } from './rng.ts';
import { daysBetween, dateKey } from './time.ts';
import { EPOCH } from './daily.ts';

export const SEAL_COUNT = 3;

export interface Seal {
  slot: number;
  /** The ritual this slot asks for today. */
  ritual: string;
  sealed: boolean;
  /** The ritual whose tribute pressed it (differs from `ritual` for a stand-in). */
  by?: string;
  at?: number;
}

interface Tribute {
  ritual: string;
  at: number;
  eligible: boolean;
}

/**
 * Today's lineup: the pool in order when it holds three. A larger pool
 * rotates by day so every ritual takes its turn: the lineup is the day's
 * featured ritual and the ones after it in pool order, so the daily pick
 * (src/core/daily.ts, which rotates the same way) always has a seal.
 * `anchor` names the featured ritual when it differs from the rotation (a
 * brand-new player is always shown the Tribute first). Deterministic per date.
 */
export function sealLineup(pool: readonly string[], key: string, anchor?: string): string[] {
  if (pool.length <= SEAL_COUNT) return [...pool];
  const day = daysBetween(EPOCH, key);
  const at = anchor ? pool.indexOf(anchor) : -1;
  const start = at >= 0 ? at : ((day % pool.length) + pool.length) % pool.length;
  const picked = Array.from({ length: SEAL_COUNT }, (_, k) => pool[(start + k) % pool.length]);
  // Keep the pool's own order on screen, so slots do not jump about.
  return pool.filter((id) => picked.includes(id));
}

/** The seals for one local date, from the tributes offered on it. */
export function sealsFor(lineup: readonly string[], tributes: readonly Tribute[], key: string, tz: string): Seal[] {
  const seals: Seal[] = lineup.slice(0, SEAL_COUNT).map((ritual, slot) => ({ slot, ritual, sealed: false }));
  const today = tributes.filter((t) => t.eligible && dateKey(t.at, tz) === key).sort((a, b) => a.at - b.at);
  // Each ritual on the lineup takes its own seal first; stand-ins then fill
  // what is left. So paying a resting ritual early never blocks a slot's own
  // ritual later that day.
  const own = (t: Tribute) => seals.some((s) => s.ritual === t.ritual);
  for (const t of [...today.filter(own), ...today.filter((t) => !own(t))]) {
    const mine = seals.find((s) => s.ritual === t.ritual);
    const target = mine ? (mine.sealed ? undefined : mine) : seals.find((s) => !s.sealed);
    if (!target) continue;
    target.sealed = true;
    target.by = t.ritual;
    target.at = t.at;
  }
  return seals;
}

export const allSealed = (seals: readonly Seal[]) => seals.length > 0 && seals.every((s) => s.sealed);

/** The ritual a brand-new player is featured (src/core/daily.ts), which anchors their first day's lineup. */
export const FIRST_ANCHOR = 'tribute';

/** Every local date on which all three seals were pressed (the Log's mark). */
export function appeasedDays(pool: readonly string[], tributes: readonly Tribute[], tz: string): string[] {
  const days = [...new Set(tributes.filter((t) => t.eligible).map((t) => dateKey(t.at, tz)))].sort();
  // The first day with a tribute began at clearance 0, so its lineup was anchored on the Tribute.
  return days.filter((k, i) => allSealed(sealsFor(sealLineup(pool, k, i === 0 ? FIRST_ANCHOR : undefined), tributes, k, tz)));
}

/** The rare line Murmured carries on an appeased day, the same for everyone that date. */
export const APPEASED_LINES = [
  'It has stopped counting. For tonight.',
  'The grille is warm and still.',
  'Nobody on C deck dreamed last night. Nobody mentioned it.',
  'The window is only a window.',
  'Quiet on all channels. Do not log the quiet.',
];

export function appeasedLine(key: string): string {
  return APPEASED_LINES[hash(`nhuum:appeased:${key}`) % APPEASED_LINES.length];
}
