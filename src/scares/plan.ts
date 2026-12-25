// When a rare event may happen. Pure rules: no timers, no DOM (see docs/SCARES.md).
//
// The events only frighten if nobody can predict or provoke them, so they are
// kept away from new players, spaced days apart, and never announced.

/**
 * The switch for all of them. Set to false and nothing here can happen in
 * normal play. `?scares` previews every event on a throwaway save either way.
 */
export const SCARES_LIVE: boolean = true;

export const SCARES = ['unwind', 'shadow', 'silence', 'taps', 'occupancy', 'lastinput'] as const;
export type Scare = (typeof SCARES)[number];

export interface Moment {
  screen: 'home' | 'play';
  now: number;
  /** When each tribute was finished, any order. */
  solves: readonly number[];
  /** The last thing the player did on a board, finished or not. 0 if never. */
  lastInput: number;
  movement: number;
  sound: boolean;
  /** Reduced motion: nothing may move. */
  still: boolean;
  /** Atmosphere set to Minimal: the player has asked for none of this. */
  minimal: boolean;
}

type Flags = Record<string, number>;
const DAY = 86_400_000;
const NEXT = 'scare:next';
const LAST = 'scare:last';
const RETURNED = 'scare:returned';

/** Long enough away that "03:14 today" cannot have been the player. */
export const AWAY = 3 * DAY;

/** A player who knows what normal is: five tributes, on or after the fourth day. */
export function settled(m: Moment): boolean {
  return m.solves.length >= 5 && m.now - Math.min(...m.solves) >= 3 * DAY;
}

export function allowed(kind: Scare, m: Moment): boolean {
  if (m.minimal || !settled(m)) return false;
  switch (kind) {
    case 'unwind':
    case 'shadow':
      return m.screen === 'home' && !m.still;
    case 'silence':
      return m.sound;
    case 'taps':
      return m.screen === 'play' && m.sound;
    case 'occupancy':
      // The terminal shows no tells before Movement 3 (lore bible, section 11).
      return m.screen === 'home' && m.movement >= 3;
    case 'lastinput':
      return m.screen === 'home' && m.lastInput > 0 && m.now - m.lastInput >= AWAY;
  }
}

/** The event to stage on this screen, or null (nearly always). Schedules the first one when the player settles. */
export function choose(flags: Flags, m: Moment, rand: () => number): Scare | null {
  if (m.minimal || !settled(m)) return null;
  // Coming back after days away is its own occasion, whatever the spacing says.
  if (allowed('lastinput', m) && m.now - (flags[RETURNED] ?? -Infinity) >= 21 * DAY) return 'lastinput';
  if (flags[NEXT] === undefined) {
    flags[NEXT] = m.now + (0.5 + rand() * 2.5) * DAY;
    return null;
  }
  // Even when one is due, most screens pass without it.
  if (m.now < flags[NEXT] || rand() < 0.6) return null;
  const open = SCARES.filter((k, i) => k !== 'lastinput' && i !== flags[LAST] && allowed(k, m));
  return open.length ? open[Math.floor(rand() * open.length)] : null;
}

/** Called once an event has really begun: the next is two to seven days off. */
export function happened(flags: Flags, kind: Scare, now: number, rand: () => number): void {
  flags[NEXT] = now + (2 + rand() * 5) * DAY;
  flags[LAST] = SCARES.indexOf(kind);
  if (kind === 'lastinput') flags[RETURNED] = now;
}
