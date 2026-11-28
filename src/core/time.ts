// Calendar maths in a named time zone. Covenant windows are local calendar
// days and Monday–Sunday weeks in the player's chosen zone, never UTC midnight
// and never "24 hours", so they stay right across daylight-saving changes.
//
// A date key is 'YYYY-MM-DD'. Timestamps are epoch milliseconds.

export interface Clock {
  now(): number;
}
export const systemClock: Clock = { now: () => Date.now() };

/** A clock tests can set and advance. */
export function fixedClock(t: number): Clock & { set(t: number): void; advance(ms: number): void } {
  let cur = t;
  return {
    now: () => cur,
    set: (v) => (cur = v),
    advance: (ms) => (cur += ms),
  };
}

export const DAY_MS = 86_400_000;

export function deviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

const fmtCache = new Map<string, Intl.DateTimeFormat>();
function partsFormatter(tz: string): Intl.DateTimeFormat {
  let f = fmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
    fmtCache.set(tz, f);
  }
  return f;
}

/** Local wall-clock fields of an instant in a zone. */
export function zoned(t: number, tz: string): { y: number; m: number; d: number; hh: number; mm: number; ss: number } {
  const p: Record<string, number> = {};
  for (const part of partsFormatter(tz).formatToParts(new Date(t))) if (part.type !== 'literal') p[part.type] = Number(part.value);
  return { y: p.year, m: p.month, d: p.day, hh: p.hour % 24, mm: p.minute, ss: p.second };
}

const pad = (n: number, w = 2) => String(n).padStart(w, '0');

export function dateKey(t: number, tz: string): string {
  const z = zoned(t, tz);
  return `${pad(z.y, 4)}-${pad(z.m)}-${pad(z.d)}`;
}

/** Pure calendar arithmetic on a date key. */
export function addDays(key: string, n: number): string {
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return `${pad(dt.getUTCFullYear(), 4)}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

/** 0 Monday … 6 Sunday. */
export function weekday(key: string): number {
  const [y, m, d] = key.split('-').map(Number);
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
}

/** The Monday that starts the key's week. */
export const weekStart = (key: string) => addDays(key, -weekday(key));

/** Whole days from a to b (b - a). */
export function daysBetween(a: string, b: string): number {
  const [y1, m1, d1] = a.split('-').map(Number);
  const [y2, m2, d2] = b.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / DAY_MS);
}

/**
 * The first instant whose local date is `key`: local midnight, or the first
 * moment after it where a zone skips midnight for daylight saving.
 */
export function startOfDay(key: string, tz: string): number {
  const [y, m, d] = key.split('-').map(Number);
  // Search a window around UTC midnight; offsets are within ±14 h.
  let lo = Date.UTC(y, m - 1, d) - 15 * 3_600_000;
  let hi = Date.UTC(y, m - 1, d) + 15 * 3_600_000;
  // Invariant: dateKey(lo) < key <= dateKey(hi)
  while (hi - lo > 1000) {
    const mid = Math.floor((lo + hi) / 2 / 1000) * 1000;
    if (dateKey(mid, tz) < key) lo = mid;
    else hi = mid;
  }
  return hi;
}

export const startOfNextDay = (t: number, tz: string) => startOfDay(addDays(dateKey(t, tz), 1), tz);

export function formatDateTime(t: number, tz: string): string {
  try {
    return new Intl.DateTimeFormat('en-GB', { timeZone: tz, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(t));
  } catch {
    return new Date(t).toISOString();
  }
}

export function formatDate(key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(Date.UTC(y, m - 1, d)));
}
