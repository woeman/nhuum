// A month (or a year) of play worked out from the real rules and the real
// archive, with no browser: who released what, on which day. The browser
// version is scripts/month-sim.cjs.
import { computeProgress, LORE, updateUnlocks, type LoreRecord, type Progress } from '../../src/core/progression.ts';
import { evaluate, requestPlan, type CovenantState } from '../../src/core/covenant.ts';
import { freshSave, type CompletionRecord, type Save } from '../../src/core/storage.ts';
import { FIRST_ANCHOR, sealLineup } from '../../src/core/seals.ts';
import { addDays, dateKey, DAY_MS, zoned } from '../../src/core/time.ts';
import { LOGS } from '../../src/content/archive/index.ts';
import { SEAL_POOL } from '../../src/puzzles/registry.ts';

export const TZ = 'Australia/Sydney';
/** Day 1 is Monday 30 Nov 2026, 20:00 in Sydney. */
export const DAY1 = Date.UTC(2026, 10, 30, 9);
export const POOL: readonly LoreRecord[] = [...LORE, ...(LOGS as unknown as LoreRecord[])];
export const byId = new Map(POOL.map((r) => [r.id, r]));

export interface Player {
  covenant: boolean;
  /** Seals taken on this day, first seal first (0: the app is not opened). */
  seals: (day: number) => number;
  /** Layers played under each seal. */
  layers: number;
  /** Extra catch-up tributes on this day. */
  extra?: (day: number) => number;
}

export const PLAYERS: Record<'steady' | 'lapser' | 'binger', Player> = {
  steady: { covenant: true, seals: () => 1, layers: 1 },
  lapser: {
    covenant: true,
    seals: (d) => ((d >= 5 && d <= 8) || (d >= 14 && d <= 24) || d === 28 ? 0 : d === 9 ? 3 : 1),
    extra: (d) => (d === 9 ? 3 : 0),
    layers: 1,
  },
  binger: { covenant: false, seals: () => 3, layers: 3 },
};

export interface Day {
  day: number;
  opened: string[];
  rituals: string[];
  progress: Progress;
  covenant: CovenantState;
  save: Save;
  now: number;
}

export function simulate(player: Player, days: number, save: Save = freshSave(DAY1), from = 1, each?: (d: Day) => void): Day[] {
  const out: Day[] = [];
  const refresh = (now: number) => {
    const covenant = evaluate(
      save.covenant.changes,
      save.completions.filter((c) => c.eligible).map((c) => ({ at: c.at, key: c.sessionId })),
      now,
    );
    const progress = computeProgress(save.completions);
    const opened = updateUnlocks(save, progress, covenant, now, POOL, { tz: TZ, perDay: 1 });
    return { covenant, progress, opened };
  };
  for (let day = from; day <= days; day++) {
    const n = player.seals(day);
    if (!n) continue;
    // By calendar day, so it stays 20:00 across the clock changes.
    let now = DAY1 + (day - 1) * DAY_MS;
    now += (20 - zoned(now, TZ).hh) * 3_600_000;
    const key = dateKey(now, TZ);
    if (key !== addDays(dateKey(DAY1, TZ), day - 1)) throw new Error(`day ${day} fell on ${key}`);
    let state = refresh(now);
    const opened = [...state.opened];
    if (day === 1 && player.covenant) save.covenant.changes = requestPlan(save.covenant.changes, { kind: 'daily' }, now, TZ);
    const line = sealLineup(SEAL_POOL, key, save.completions.length ? undefined : FIRST_ANCHOR);
    const rituals: string[] = [];
    const solve = (ritual: string, depth: number) => {
      now += 180_000;
      const id = `${ritual}-${String(save.completions.length).padStart(4, '0')}`;
      const difficulty = depth > 1 ? (depth === 2 ? 'medium' : 'hard') : 'easy';
      const c: CompletionRecord = { sessionId: id, key: `${ritual}:${id}@1`, ritual, puzzleId: id, v: 1, difficulty, at: now, elapsedMs: 170_000 + (save.completions.length % 7) * 9_000, hints: 0, numerals: 'dual', eligible: true, errors: 0, pureMode: 'dual', hour: 20, depth: depth > 1 ? depth : undefined };
      save.completions.push(c);
      rituals.push(ritual);
      state = refresh(now);
      opened.push(...state.opened);
    };
    for (let k = 0; k < n; k++) for (let depth = 1; depth <= player.layers; depth++) solve(line[k], depth);
    for (let k = 0; k < (player.extra?.(day) ?? 0); k++) solve(line[k % 3], 1);
    const d = { day, opened, rituals, progress: state.progress, covenant: state.covenant, save, now };
    each?.(d);
    out.push(d);
  }
  return out;
}
