// The first month's pacing, played by three simulated players against the real
// rules and the real archive. The findings that led here are in
// docs/PACING.md. The browser version is scripts/month-sim.cjs.
import { describe, expect, it } from 'vitest';
import { isHeld, lapseIsNews, movementFor, nextSequenceIn, opensNext, rowHint, sequenceQueue, storyAhead, updateUnlocks, computeProgress, type LoreRecord } from '../src/core/progression.ts';
import { evaluate } from '../src/core/covenant.ts';
import { appeasedLine, APPEASED_LINES } from '../src/core/seals.ts';
import { freshSave, migrate, type CompletionRecord, type Save } from '../src/core/storage.ts';
import { addDays, DAY_MS } from '../src/core/time.ts';
import { byId, DAY1, PLAYERS, POOL, simulate, TZ, type Day } from './helpers/month.ts';

const isStory = (id: string) => byId.get(id)!.unlock.type === 'sequence';
const isSpine = (id: string) => isStory(id) && byId.get(id)!.tier !== 'texture';
const releases = (days: Day[]) => days.flatMap((d) => d.opened.map((id) => ({ id, day: d.day })));
/** What the player was shown each day. `progress` and `save` move on, so take it as it happens. */
const shown = (who: keyof typeof PLAYERS, days: number) => {
  const seen: Array<{ day: number; movement: number; stage: number; clearance: number; lapse: boolean }> = [];
  const log = simulate(PLAYERS[who], days, undefined, 1, (d) =>
    seen.push({ day: d.day, movement: d.progress.movement, stage: d.progress.stage, clearance: d.progress.clearance, lapse: lapseIsNews(d.save, d.now, TZ) }),
  );
  return { log, seen, out: releases(log) };
};
const steady = shown('steady', 30);
const lapser = shown('lapser', 30);
const binger = shown('binger', 60);

describe('the story comes in order', () => {
  for (const [who, run] of Object.entries({ steady, lapser, binger }))
    it(`${who}: no movement shows before its opening record, or opens before the last one's spine`, () => {
      const spine = sequenceQueue().filter((r) => isSpine(r.id));
      const got = run.out.filter((r) => isSpine(r.id)).map((r) => r.id);
      expect(got).toEqual(spine.slice(0, got.length).map((r) => r.id));
      for (const s of run.seen) {
        const opened = run.out.filter((r) => r.day <= s.day && isStory(r.id)).map((r) => byId.get(r.id)!.movement);
        expect(s.movement, `day ${s.day}`).toBe(Math.max(1, ...opened));
      }
    });

  it('First transmission is the second story record: day 2 for a binger, day 3 for a steady player', () => {
    expect(steady.out.find((r) => r.id === 'tr-001')!.day).toBe(3);
    expect(binger.out.find((r) => r.id === 'tr-001')!.day).toBe(2);
  });

  it('a binger still gets ahead, but never to the end before the middle', () => {
    const at = (m: number) => binger.seen.find((s) => s.movement === m)!.day;
    expect(movementFor(binger.seen.find((s) => s.day === 20)!.clearance)).toBe(4); // what clearance alone used to show
    expect(at(2)).toBeLessThan(steady.seen.find((s) => s.movement === 2)!.day);
    expect(at(4)).toBeGreaterThan(30);
    expect(binger.seen.filter((s) => s.stage === 5)[0].day).toBe(at(4)); // "Counted" comes with it
  });

  it('nothing from a later movement slips out early', () => {
    for (const run of [steady, lapser, binger])
      for (const r of run.out) expect(byId.get(r.id)!.movement ?? 1, r.id).toBeLessThanOrEqual(run.seen.find((s) => s.day === r.day)!.movement);
  });

  it('side records keep a place: never more than two story days in a row while one waits', () => {
    let row = 0;
    for (const r of binger.out) {
      row = isStory(r.id) ? row + 1 : 0;
      expect(row, `day ${r.day}`).toBeLessThanOrEqual(2);
    }
  });

  it('still exactly one release on every day played', () => {
    for (const run of [steady, lapser, binger]) for (const d of run.log) expect(d.opened, `day ${d.day}`).toHaveLength(1);
  });

  it('a movement added to later is not skipped, and texture left behind still arrives', () => {
    const seq = (id: string, movement: 1 | 2 | 3 | 4, s: number, tier: 'backbone' | 'texture'): LoreRecord => ({ id, tier, movement, seq: s, kind: 'note', title: id, from: 'x', chrono: 0, unlock: { type: 'sequence' }, body: ['x'] });
    const q = [seq('a1', 1, 1, 'backbone'), seq('a2', 1, 2, 'texture'), seq('a3', 1, 3, 'backbone'), seq('b1', 2, 1, 'texture'), seq('b2', 2, 2, 'backbone')];
    const ids = (clearance: number, opened: Record<string, number>) => storyAhead(clearance, opened, Infinity, q).map((x) => x.rec.id);
    expect(ids(0, {})).toEqual(['a1', 'a2', 'a3', 'b1', 'b2']);
    expect(ids(20, { a1: 1 })).toEqual(['a3', 'b1', 'b2', 'a2']);
    expect(ids(20, { a1: 1, b1: 1 })).toEqual(['a3', 'b2', 'a2']);
    expect(nextSequenceIn({ clearance: 20 }, { unlocked: { a1: 1, a2: 1, a3: 1, b1: 1, b2: 1 } }, q)).toBeNull();
  });
});

describe('the covenant speaks when it happens', () => {
  const dayOf = (id: string) => lapser.out.find((r) => r.id === id)?.day;
  it('failure, recovery and lapse records arrive on the day, or the next one played', () => {
    expect(dayOf('cf-unstable')).toBe(9); // first day back inside the grace period
    expect(dayOf('cf-recovered')).toBe(10); // caught up on day 9, whose release had gone
    expect(dayOf('cf-lapsed')).toBe(25); // first day back after the deadline
  });
  it('the lapse line shows on the first day the app is open after a lapse, and only then', () => {
    expect(lapser.seen.filter((s) => s.lapse).map((s) => s.day)).toEqual([25, 30]); // two lapses: away past the deadline, then arrears never cleared
    expect(steady.seen.some((s) => s.lapse)).toBe(false);
  });
  it('old news waits until it is news again', () => {
    const T0 = Date.UTC(2026, 10, 30, 9);
    const save = freshSave(T0);
    const c = (n: number, at: number): CompletionRecord => ({ sessionId: `s${n}`, key: `order:x${n}@1`, ritual: 'order', puzzleId: `x${n}`, v: 1, difficulty: 'easy', at, elapsedMs: 1, hints: 0, numerals: 'dual', eligible: true });
    const pool = [{ id: 'cf-recovered', tier: 'backbone', movement: 1, kind: 'note', title: 'x', from: 'x', chrono: 0, unlock: { type: 'condition', condition: 'recovered' }, body: ['x'] }] as LoreRecord[];
    const calm = evaluate([], [], T0);
    const once = { ...calm, recoveries: 1, history: [{ kind: 'recovered' as const, at: T0 }] };
    save.completions.push(c(1, T0));
    updateUnlocks(save, computeProgress(save.completions), calm, T0 - 1, pool, { tz: 'UTC', perDay: 1 });
    updateUnlocks(save, computeProgress([]), once, T0 - 1, pool, { tz: 'UTC', perDay: 0 });
    const late = T0 + 20 * DAY_MS;
    save.completions.push(c(2, late));
    expect(updateUnlocks(save, computeProgress(save.completions), once, late, pool, { tz: 'UTC', perDay: 1 })).toEqual([]);
    expect(isHeld('cf-recovered', save)).toBe(false); // or the home would say "Another day" for good
    expect(updateUnlocks(save, computeProgress(save.completions), { ...once, recoveries: 2 }, late, pool, { tz: 'UTC', perDay: 1 })).toEqual(['cf-recovered']);
  });
});

describe('sealed rows promise only what the day can deliver', () => {
  const calm = evaluate([], [], 0);
  const limit = { tz: TZ, perDay: 1 };
  const hints = (save: Save, now: number) => {
    const p = computeProgress(save.completions);
    updateUnlocks(save, p, calm, now, POOL, limit);
    const next = opensNext(save, p, calm, now, POOL, limit);
    const rows = [...storyAhead(p.clearance, save.unlocked, 3).map((x) => x.rec), ...POOL.filter((r) => r.unlock.type !== 'sequence' && !save.unlocked[r.id])];
    return { next, rows: rows.map((r) => ({ id: r.id, hint: rowHint(r, p, save, now, TZ, next) })) };
  };
  it('a new player is told one tribute opens the first record', () => {
    expect(hints(freshSave(DAY1), DAY1).rows.slice(0, 3).map((r) => r.hint)).toEqual(['1 more tribute', 'Sealed in sequence', 'Sealed in sequence']);
  });
  it('once the day is spent, nothing gives a number of tributes', () => {
    const d = simulate(PLAYERS.steady, 1).at(-1)!;
    const { rows } = hints(d.save, d.now + 60_000);
    expect(rows[0].hint).toBe('Another day');
    for (const r of rows) expect(r.hint, r.id).not.toMatch(/\d+ more|After a tribute/);
  });
  it('the next day, the one row that says "After a tribute" is the one that opens, and looking changes nothing', () => {
    for (const days of [2, 3, 5, 12, 20]) {
      const d = simulate(PLAYERS.steady, days).at(-1)!;
      const now = d.now + DAY_MS;
      const { next, rows } = hints(d.save, now);
      expect(rows.filter((r) => r.hint === 'After a tribute').map((r) => r.id), `day ${days}`).toEqual([next]);
      expect(d.save.unlocked[next!]).toBeUndefined();
      const p = computeProgress(d.save.completions);
      d.save.completions.push({ ...d.save.completions[0], sessionId: 'n', key: 'order:n@1', at: now });
      expect(updateUnlocks(d.save, p, calm, now, POOL, limit)).toEqual([next]);
    }
  });
});

describe('the first seal', () => {
  it('one seal a day, first seal first, takes the four rituals evenly', () => {
    const count: Record<string, number> = {};
    for (const d of steady.log) count[d.rituals[0]] = (count[d.rituals[0]] ?? 0) + 1;
    expect(Object.keys(count).sort()).toEqual(['conduit', 'order', 'precedence', 'tribute']);
    for (const n of Object.values(count)) expect(n).toBeLessThanOrEqual(9);
  });
});

describe('a save from before the story set the pace', () => {
  /** The same save as the version before would have left it: none of the flags added since. */
  const older = (who: keyof typeof PLAYERS, days: number): Save => {
    const raw = JSON.parse(JSON.stringify(simulate(PLAYERS[who], days).at(-1)!.save)) as Save;
    for (const k of Object.keys(raw.flags)) if (/^(story|count|news):/.test(k)) delete raw.flags[k];
    return migrate(raw, 0);
  };
  it('keeps every record, and the movement and reach it had already been shown', () => {
    const save = older('binger', 24); // clearance had already shown Movement 4 and "Counted"
    const had = { ...save.unlocked };
    simulate(PLAYERS.binger, 34, save, 25, (d) => {
      expect(d.progress.movement).toBe(4);
      expect(d.progress.stage).toBe(5);
      expect(d.opened).toHaveLength(1);
    });
    expect(save.unlocked).toMatchObject(had);
  });
  it('is not told about a lapse it has already lived through, but is told about a new one', () => {
    const lived = older('lapser', 27);
    expect(simulate(PLAYERS.lapser, 27, lived, 27).map((d) => lapseIsNews(d.save, d.now, TZ))).toEqual([false]);
    const away = older('lapser', 13);
    expect(simulate(PLAYERS.lapser, 25, away, 14).map((d) => d.opened)).toEqual([['cf-lapsed']]);
  });
});

describe('the appeased line', () => {
  it('goes through every line before one comes round again', () => {
    const month = Array.from({ length: APPEASED_LINES.length }, (_, k) => appeasedLine(addDays('2026-12-25', k)));
    expect(new Set(month).size).toBe(APPEASED_LINES.length);
  });
});
