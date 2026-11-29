import { describe, expect, it } from 'vitest';
import { computeProgress, LORE, meets, movementFor, nextSequenceIn, personalise, rankFor, RANKS, REACH_STAGES, sealedHint, updateUnlocks, type LoreRecord } from '../src/core/progression.ts';
import { freshSave, migrate, importSave, exportSave, type CompletionRecord } from '../src/core/storage.ts';
import { evaluate } from '../src/core/covenant.ts';
import { dailyPick } from '../src/core/daily.ts';
import { RITUALS } from '../src/puzzles/registry.ts';
import { puzzleKey } from '../src/puzzles/types.ts';

const rec = (n: number, extra: Partial<CompletionRecord> = {}): CompletionRecord => ({
  sessionId: `s${n}`,
  key: `tribute:tribute-e${String(n).padStart(3, '0')}@1`,
  ritual: 'tribute',
  puzzleId: `tribute-e${String(n).padStart(3, '0')}`,
  v: 1,
  difficulty: 'easy',
  at: 1_800_000_000_000 + n * 1000,
  elapsedMs: 60000 + n,
  hints: 0,
  numerals: 'dual',
  eligible: true,
  ...extra,
});

const tr = (n: number, extra: Partial<CompletionRecord> = {}) => rec(n, extra);
const many = (n: number, f: (k: number) => Partial<CompletionRecord> = () => ({})) => [...Array(n)].map((_, k) => tr(k + 1, f(k + 1)));
const seq = (id: string, movement: 1 | 2 | 3 | 4, s: number): LoreRecord => ({
  id,
  tier: 'backbone',
  movement,
  seq: s,
  kind: 'log',
  title: id,
  from: 'x',
  chrono: 0,
  unlock: { type: 'sequence' },
  body: ['x'],
});
const ruled = (id: string, unlock: unknown, extra: Partial<LoreRecord> = {}): LoreRecord => ({
  id,
  tier: 'texture',
  movement: 1,
  kind: 'log',
  title: id,
  from: 'x',
  chrono: 0,
  unlock: unlock as LoreRecord['unlock'],
  body: ['x'],
  ...extra,
});
const cov0 = evaluate([], [], 0);
/** Replays tributes one at a time, as the app does after each solve. Returns the clearance at which each id opened. */
function play(records: LoreRecord[], n: number, save = freshSave(0), from = 0): Record<string, number> {
  const at: Record<string, number> = {};
  for (let k = from; k <= n; k++) for (const id of updateUnlocks(save, computeProgress(many(k)), cov0, k, records)) at[id] = k;
  return at;
}

describe('progression', () => {
  it('counts clearance once per puzzle version; replays only add reach', () => {
    const p = computeProgress([rec(1), rec(2), rec(1, { sessionId: 'r1', eligible: false })]);
    expect(p.clearance).toBe(2);
    expect(p.replays).toBe(1);
    expect(p.behaviour.replay).toBe(1);
    expect(p.reach).toBe(2 + 2 + 1);
    expect(p.assimilation).toBe(p.reach);
  });
  it('native and dialect solves add reach', () => {
    expect(computeProgress([rec(1, { numerals: 'native' })]).reach).toBe(3);
    expect(computeProgress([rec(1, { numerals: 'dialect' })]).reach).toBe(3);
    expect(computeProgress([rec(1, { numerals: 'translated' })]).reach).toBe(2);
  });
  it('reach stages rise with points', () => {
    expect(REACH_STAGES).toHaveLength(6);
    expect(computeProgress([]).stageName).toBe(REACH_STAGES[0].name);
    const p = computeProgress(many(3)); // 6 points
    expect(p.stage).toBe(1);
    expect(p.nextStageAt).toBe(REACH_STAGES[2].at);
  });
  it('mastery tracks best time and hint-free solves', () => {
    const p = computeProgress([rec(1, { elapsedMs: 5000 }), rec(2, { elapsedMs: 3000, hints: 2 })]);
    expect(p.mastery.tribute.easy).toMatchObject({ solved: 2, bestMs: 3000, noHint: 1, hints: 2 });
  });
  it('personalises the callsign, defaulting to Officer', () => {
    expect(personalise('{CALLSIGN}, {callsign}', '')).toBe('OFFICER, Officer');
    expect(personalise('{callsign}', 'Wren')).toBe('Wren');
  });
});

describe('movements and ranks', () => {
  it('maps clearance to movements', () => {
    expect([0, 9, 10, 39, 40, 119, 120, 999].map(movementFor)).toEqual([1, 1, 2, 2, 3, 3, 4, 4]);
  });
  it('has twelve ranks with widening gaps, the last at 400', () => {
    expect(RANKS).toHaveLength(12);
    expect(RANKS[0]).toEqual({ at: 0, name: 'The Unwaking' });
    expect(RANKS.at(-1)).toEqual({ at: 400, name: 'Nhuum' });
    const gaps = RANKS.slice(1).map((r, k) => r.at - RANKS[k].at);
    for (let k = 1; k < gaps.length; k++) expect(gaps[k]).toBeGreaterThanOrEqual(gaps[k - 1]);
    expect(rankFor(9)).toMatchObject({ index: 1, name: 'Ear Against the Hull', nextAt: 10, nextName: 'One Who Counts in the Dark' });
    expect(rankFor(399).index).toBe(10);
    expect(rankFor(400)).toMatchObject({ index: 11, nextAt: null, nextName: null });
  });
});

describe('the sequence', () => {
  const queue = [seq('a1', 1, 1), seq('a2', 1, 2), seq('a3', 1, 3), seq('a4', 1, 4), seq('b1', 2, 1), seq('b2', 2, 2), seq('c1', 3, 1)];
  it('opens one at the first tribute, then one every third, in movement then seq order', () => {
    expect(play(queue, 15)).toEqual({ a1: 1, a2: 3, a3: 6, a4: 9, b1: 12, b2: 15 });
  });
  it('waits at a movement boundary and banks the allowance', () => {
    // At 39 tributes the allowance is 14, but only movements 1 and 2 are open; c1 waits for 40.
    const at = play(queue, 40);
    expect(at.c1).toBe(40);
  });
  it('is count-based: a whole backlog solved at once opens the same records', () => {
    const save = freshSave(0);
    const fresh = updateUnlocks(save, computeProgress(many(9)), cov0, 1, queue);
    expect(fresh).toEqual(['a1', 'a2', 'a3', 'a4']);
  });
  it('keeps opened records when a package inserts earlier ones, and counts them against the allowance', () => {
    const save = freshSave(0);
    play(queue, 6, save); // a1, a2, a3 open
    const grown = [seq('a0', 1, 0), ...queue];
    expect(updateUnlocks(save, computeProgress(many(6)), cov0, 7, grown)).toEqual([]);
    expect(play(grown, 9, save, 7)).toEqual({ a0: 9 });
    expect(Object.keys(save.unlocked).sort()).toEqual(['a0', 'a1', 'a2', 'a3']);
  });
  it('surfaces new records quietly when a dry queue is refilled', () => {
    const save = freshSave(0);
    play([seq('a1', 1, 1)], 7, save);
    const fresh = updateUnlocks(save, computeProgress(many(7)), cov0, 8, [seq('a1', 1, 1), seq('a2', 1, 2), seq('a3', 1, 3), seq('a4', 1, 4)]);
    expect(fresh).toEqual(['a2', 'a3']); // allowance at 7 is 3
  });
  it('tells the home screen how many tributes until the next record', () => {
    const save = freshSave(0);
    expect(nextSequenceIn({ clearance: 0 }, save, queue)).toBe(1);
    play(queue, 1, save);
    expect(nextSequenceIn({ clearance: 1 }, save, queue)).toBe(2);
    play(queue, 4, save, 2);
    expect(nextSequenceIn({ clearance: 4 }, save, queue)).toBe(2);
    expect(nextSequenceIn({ clearance: 4 }, { unlocked: Object.fromEntries(queue.map((r) => [r.id, 1])) }, queue)).toBeNull();
    // Movement gate: everything in movement 1 open at 6, the next lives in movement 3.
    expect(nextSequenceIn({ clearance: 6 }, { unlocked: { a1: 1, a2: 1, a3: 1 } }, [seq('a1', 1, 1), seq('a2', 1, 2), seq('a3', 1, 3), seq('c1', 3, 1)])).toBe(34);
  });
  it('hints the exact tribute count for each sealed sequence record', () => {
    const save = freshSave(0);
    play(queue, 1, save);
    const p = computeProgress(many(1));
    expect(sealedHint(queue[1], p, save, queue)).toBe('2 more tributes');
    expect(sealedHint(queue[2], p, save, queue)).toBe('5 more tributes');
    expect(sealedHint(queue[4], p, save, queue)).toBe('11 more tributes');
    expect(sealedHint(queue[6], p, save, queue)).toBe('39 more tributes'); // movement 3 opens at 40
  });
});

describe('other unlock rules', () => {
  const check = (unlock: unknown, cs: CompletionRecord[], flags: Record<string, number> = {}) => meets(ruled('x', unlock), computeProgress(cs), flags);
  it('supports legacy aliases from lore.json', () => {
    expect(check({ type: 'clearance', n: 3 }, many(2))).toBe(false);
    expect(check({ type: 'clearance', n: 3 }, many(3))).toBe(true);
    expect(
      check(
        { type: 'native', n: 1 },
        many(1, () => ({ numerals: 'native' })),
      ),
    ).toBe(true);
    expect(check({ type: 'native', n: 1 }, many(1))).toBe(false);
    expect(check({ type: 'assimilation', n: 6 }, many(3))).toBe(true);
    expect(check({ type: 'reach', n: 7 }, many(3))).toBe(false);
  });
  it('tribute, ritual and difficulty counts', () => {
    expect(check({ type: 'tribute', n: 2 }, many(2))).toBe(true);
    expect(check({ type: 'ritual', ritual: 'tribute', n: 2 }, many(2))).toBe(true);
    expect(check({ type: 'ritual', ritual: 'order', n: 1 }, many(2))).toBe(false);
    expect(
      check(
        { type: 'difficulty', difficulty: 'hard', n: 1 },
        many(2, () => ({ difficulty: 'hard' })),
      ),
    ).toBe(true);
  });
  it('conditions latch once experienced', () => {
    expect(check({ type: 'condition', condition: 'unstable' }, [])).toBe(false);
    expect(check({ type: 'condition', condition: 'unstable' }, [], { 'seen:unstable': 1 })).toBe(true);
  });
  it('fluency counts only pure-mode tributes, and higher tiers count toward lower ones', () => {
    const p = computeProgress([
      tr(1, { numerals: 'native', pureMode: 'native' }),
      tr(2, { numerals: 'native', pureMode: null }), // changed mode mid-solve
      tr(3, { numerals: 'dialect', pureMode: 'dialect' }),
      tr(4, { numerals: 'dual', pureMode: 'dual' }),
      tr(5, { numerals: 'translated', pureMode: 'translated' }),
      tr(6, { numerals: 'native' }), // before tracking: trusted
    ]);
    expect(p.fluency).toEqual({ dual: 4, native: 3, dialect: 1 });
    expect(p.native).toBe(3);
    expect(check({ type: 'fluency', tier: 'dialect', n: 1 }, [tr(1, { numerals: 'dialect', pureMode: null })])).toBe(false);
  });
  it('behaviour counters', () => {
    const DAY = 86_400_000;
    const p = computeProgress([
      tr(1, { hour: 2 }),
      tr(2, { hour: 5, hints: 1 }),
      tr(3, { hour: 0, at: rec(2).at + 8 * DAY }),
      tr(1, { sessionId: 'again', eligible: false, at: rec(2).at + 9 * DAY }),
      tr(4, { ritual: 'order', at: rec(2).at + 10 * DAY }),
    ]);
    expect(p.behaviour).toEqual({ 'no-hints': 3, 'late-hour': 2, replay: 1, 'streak-gap': 1, 'same-ritual': 3 });
    expect(check({ type: 'behaviour', behaviour: 'late-hour', n: 2 }, [tr(1, { hour: 2 }), tr(2, { hour: 4 })])).toBe(true);
    expect(check({ type: 'behaviour', behaviour: 'late-hour', n: 2 }, [tr(1, { hour: 2 }), tr(2, { hour: 23 })])).toBe(false);
  });
  it('chains open when every step is recovered', () => {
    const steps = [ruled('s1', { type: 'tribute', n: 1 }, { chain: { id: 'k', step: 1, of: 3 } }), ruled('s2', { type: 'tribute', n: 2 }, { chain: { id: 'k', step: 2, of: 3 } })];
    const end = ruled('end', { type: 'chain', chain: 'k' }, { chain: { id: 'k', step: 3, of: 3 } });
    const save = freshSave(0);
    expect(updateUnlocks(save, computeProgress(many(1)), cov0, 1, [...steps, end])).toEqual(['s1']);
    expect(updateUnlocks(save, computeProgress(many(2)), cov0, 2, [...steps, end])).toEqual(['s2', 'end']);
  });
});

describe('mastery metrics', () => {
  const m = (cs: CompletionRecord[]) => computeProgress(cs).masteryMetrics;
  it('conduit-clean: medium or hard Conduit tributes with no errors and no hints', () => {
    const c = (n: number, x: Partial<CompletionRecord>) => tr(n, { ritual: 'conduit', key: `conduit:c${n}@1`, difficulty: 'medium', errors: 0, ...x });
    expect(m([c(1, {}), c(2, { difficulty: 'easy' }), c(3, { errors: 1 }), c(4, { hints: 1 }), c(5, { errors: undefined }), c(6, { difficulty: 'hard' })])['conduit-clean']).toBe(2);
  });
  it('order-steady: longest run of Sudoku tributes within 25% of the median at that difficulty', () => {
    const o = (n: number, ms: number, x: Partial<CompletionRecord> = {}) => tr(n, { ritual: 'order', key: `order:o${n}@1`, elapsedMs: ms, ...x });
    // Median 100s: 80–125s are steady.
    expect(m([o(1, 100_000), o(2, 90_000), o(3, 200_000), o(4, 110_000), o(5, 100_000), o(6, 124_000)])['order-steady']).toBe(3);
    // Fewer than three samples: no median yet.
    expect(m([o(1, 100_000), o(2, 100_000)])['order-steady']).toBe(0);
    // Other rituals in between do not break the run; hints do.
    expect(m([o(1, 100_000), tr(50), o(2, 100_000), o(3, 100_000)])['order-steady']).toBe(3);
    expect(m([o(1, 100_000), o(2, 100_000, { hints: 1 }), o(3, 100_000), o(4, 100_000)])['order-steady']).toBe(2);
  });
  it('tribute-swift: medium or hard Kakuro tributes under six minutes with no hints', () => {
    const k = (n: number, x: Partial<CompletionRecord>) => tr(n, { difficulty: 'medium', ...x });
    expect(m([k(1, { elapsedMs: 359_000 }), k(2, { elapsedMs: 360_000 }), k(3, { elapsedMs: 100_000, hints: 1 }), k(4, { elapsedMs: 100_000, difficulty: 'easy' })])['tribute-swift']).toBe(1);
  });
  it('hard-clean: hard tributes with no hints and no errors; latches the upper ranks for the Log', () => {
    const cs = [tr(1, { difficulty: 'hard', errors: 0 }), tr(2, { difficulty: 'hard', errors: 2 }), tr(3, { difficulty: 'hard' })];
    expect(m(cs)['hard-clean']).toBe(1);
    const save = freshSave(0);
    const rule = ruled('elite', { type: 'mastery', metric: 'hard-clean', n: 1 });
    expect(updateUnlocks(save, computeProgress(cs), cov0, 5, [rule])).toEqual(['elite']);
    expect(save.flags['seen:mastery']).toBe(5);
    expect(sealedHint(rule, computeProgress([]))).toBe('Kept by the upper ranks');
  });
});

describe('sealed hints', () => {
  const p = computeProgress(many(2));
  const hint = (unlock: unknown) => sealedHint(ruled('x', unlock), p);
  it('are short and spoiler-free for every rule', () => {
    expect(hint({ type: 'tribute', n: 5 })).toBe('3 more tributes');
    expect(hint({ type: 'clearance', n: 3 })).toBe('1 more tribute');
    expect(hint({ type: 'ritual', ritual: 'order', n: 1 })).toBe('1 more tribute in the Order');
    expect(hint({ type: 'difficulty', difficulty: 'hard', n: 2 })).toBe('2 more hard tributes');
    expect(hint({ type: 'condition', condition: 'lapsed' })).toBe('Sealed by circumstance');
    expect(hint({ type: 'behaviour', behaviour: 'replay', n: 1 })).toBe('Sealed by circumstance');
    expect(hint({ type: 'fluency', tier: 'native', n: 1 })).toBe('Native numerals, start to finish');
    expect(hint({ type: 'fluency', tier: 'dialect', n: 3 })).toBe("This week's dialect, start to finish (3)");
    expect(hint({ type: 'reach', n: 100 })).toBe('When it reaches further');
    expect(hint({ type: 'chain', chain: 'k' })).toBe('Follows the rest of its chain');
    expect(hint({ type: 'sequence' })).toBe('Sealed in sequence');
  });
});

describe('the founding archive', () => {
  it('every record has a known unlock type and unique id', () => {
    const ids = LORE.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    const known = ['sequence', 'tribute', 'ritual', 'difficulty', 'condition', 'behaviour', 'mastery', 'fluency', 'reach', 'chain', 'clearance', 'native', 'assimilation'];
    for (const r of LORE) expect(known).toContain(r.unlock.type);
  });
  it('the first tribute opens a record', () => {
    expect(updateUnlocks(freshSave(0), computeProgress(many(1)), cov0, 1).length).toBeGreaterThan(0);
  });
});

describe('storage', () => {
  it('migrates damaged saves field by field', () => {
    const s = migrate(
      { epoch: 1, settings: { numerals: 'klingon', sound: { master: 5 } }, completions: [{ nope: 1 }, rec(1)], covenant: { changes: [{ at: 1, tz: 'UTC', plan: { kind: 'weekly', target: 99 } }] } },
      0,
    );
    expect(s.settings.numerals).toBe('dual');
    expect(s.settings.sound.master).toBe(1);
    expect(s.completions).toHaveLength(1);
    expect(s.covenant.changes).toHaveLength(0);
  });
  it('keeps old completions loading and cleans the new fields', () => {
    const s = migrate({ epoch: 1, completions: [rec(1), { ...rec(2), errors: -3, pureMode: 'klingon', hour: 25 }, { ...rec(3), errors: 2, pureMode: null, hour: 3, numerals: 'dialect' }] }, 0);
    expect(s.completions[0]).not.toHaveProperty('errors', expect.anything());
    expect(s.completions[1]).toMatchObject({ errors: undefined, pureMode: undefined, hour: undefined });
    expect(s.completions[2]).toMatchObject({ errors: 2, pureMode: null, hour: 3, numerals: 'dialect' });
  });
  it('round-trips an export', () => {
    const s = freshSave(5);
    s.completions.push(rec(1));
    s.profile.callsign = 'Wren';
    const back = importSave(exportSave(s), 6)!;
    expect(back.completions).toHaveLength(1);
    expect(back.profile.callsign).toBe('Wren');
    expect(importSave('{"app":"other"}', 0)).toBeNull();
    expect(importSave('not json', 0)).toBeNull();
  });
});

describe('daily tribute', () => {
  it('is deterministic for a date', () => {
    const a = dailyPick(RITUALS, '2026-12-03', new Set());
    const b = dailyPick(RITUALS, '2026-12-03', new Set());
    expect(a.puzzle.id).toBe(b.puzzle.id);
  });
  it('starts a new player on an easy Kakuro', () => {
    const a = dailyPick(RITUALS, '2026-12-06', new Set(), 0);
    expect(a.ritual.id).toBe('tribute');
    expect(a.puzzle.difficulty).toBe('easy');
  });
  it('caps difficulty while a player is new, and follows the week after', () => {
    expect(dailyPick(RITUALS, '2026-12-06', new Set(), 3).puzzle.difficulty).toBe('easy'); // Sunday
    expect(dailyPick(RITUALS, '2026-12-06', new Set(), 8).puzzle.difficulty).toBe('medium');
    expect(dailyPick(RITUALS, '2026-12-06', new Set(), 20).puzzle.difficulty).toBe('hard');
    expect(dailyPick(RITUALS, '2026-12-07', new Set(), 20).puzzle.difficulty).toBe('easy'); // Monday
  });
  it('stands in an unsolved puzzle when the featured one is already paid', () => {
    const a = dailyPick(RITUALS, '2026-12-03', new Set(), 20);
    const solved = new Set([puzzleKey(a.ritual.id, a.puzzle)]);
    const b = dailyPick(RITUALS, '2026-12-03', solved, 20);
    expect(b.puzzle.id).not.toBe(a.puzzle.id);
    expect(b.standIn).toBe(true);
  });
});
