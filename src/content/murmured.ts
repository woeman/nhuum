// Murmured: one overheard line a day on the home screen. Everyone sees the
// same line on the same local date: the date key is hashed over the whole
// pool (every package's murmured.json, ordered by id so a new package only
// reshuffles, never breaks the rule). The station timestamp is the line's
// own `at`, or derived from the same date, with the small hours likelier.

import { MURMURED, type MurmuredLine } from './archive/index.ts';
import { hash } from '../core/rng.ts';

/** FNV-1a with a murmur-style finaliser, so neighbouring dates land far apart. */
export function mix(s: string): number {
  let h = hash(s);
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

// Hours 00–05 weigh three times the rest: someone is always talking at 03:00.
const HOURS: number[] = [];
for (let hh = 0; hh < 24; hh++) for (let k = 0; k < (hh < 6 ? 3 : 1); k++) HOURS.push(hh);

const pad = (n: number) => String(n).padStart(2, '0');

/** The station time for a date when the line carries none, "HH:MM". */
export function murmuredTime(dateKey: string): string {
  const h = mix(`nhuum:murmured:at:${dateKey}`);
  return `${pad(HOURS[h % HOURS.length])}:${pad(Math.floor(h / HOURS.length) % 60)}`;
}

/** The line overheard on a local date ("YYYY-MM-DD"), and its station time. */
export function murmuredFor(dateKey: string, pool: readonly MurmuredLine[] = MURMURED): { line: MurmuredLine; at: string } | null {
  if (!pool.length) return null;
  const ordered = [...pool].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const line = ordered[mix(`nhuum:murmured:${dateKey}`) % ordered.length];
  return { line, at: line.at ?? murmuredTime(dateKey) };
}
