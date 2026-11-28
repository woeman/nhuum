import { describe, expect, it } from 'vitest';
import { computeProgress, LORE, meets, personalise, updateUnlocks } from '../src/core/progression.ts';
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

describe('progression', () => {
  it('counts clearance once per puzzle version; replays only add contact', () => {
    const p = computeProgress([rec(1), rec(2), rec(1, { sessionId: 'r1', eligible: false })]);
    expect(p.clearance).toBe(2);
    expect(p.replays).toBe(1);
    expect(p.assimilation).toBe(2 + 2 + 1);
  });
  it('native solves add contact and count toward native records', () => {
    const p = computeProgress([rec(1, { numerals: 'native' })]);
    expect(p.native).toBe(1);
    expect(p.assimilation).toBe(3);
  });
  it('unlocks the milestone records at 1, 3, 5 and 10 tributes and never revokes them', () => {
    const save = freshSave(0);
    const cov = evaluate([], [], 0);
    const at = (n: number) => updateUnlocks(save, computeProgress([...Array(n)].map((_, k) => rec(k + 1))), cov, n);
    expect(at(1)).toContain('tr-001');
    expect(at(3)).toContain('cr-001');
    expect(at(5)).toContain('ar-001');
    expect(at(10)).toContain('di-001');
    // Fewer completions later (e.g. an import of an older save) never removes an unlock.
    at(0);
    expect(save.unlocked['di-001']).toBeDefined();
  });
  it('mastery tracks best time and hint-free solves', () => {
    const p = computeProgress([rec(1, { elapsedMs: 5000 }), rec(2, { elapsedMs: 3000, hints: 2 })]);
    expect(p.mastery.tribute.easy).toMatchObject({ solved: 2, bestMs: 3000, noHint: 1, hints: 2 });
  });
  it('condition records latch once experienced', () => {
    const r = LORE.find((x) => x.id === 'cf-unstable')!;
    expect(meets(r, computeProgress([]), {})).toBe(false);
    expect(meets(r, computeProgress([]), { 'seen:unstable': 1 })).toBe(true);
  });
  it('every lore record has a known unlock type and unique id', () => {
    const ids = LORE.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const r of LORE) expect(['clearance', 'ritual', 'difficulty', 'native', 'assimilation', 'condition']).toContain(r.unlock.type);
  });
  it('personalises the callsign, defaulting to Officer', () => {
    expect(personalise('{CALLSIGN}, {callsign}', '')).toBe('OFFICER, Officer');
    expect(personalise('{callsign}', 'Wren')).toBe('Wren');
  });
});

describe('storage', () => {
  it('migrates damaged saves field by field', () => {
    const s = migrate({ settings: { numerals: 'klingon', sound: { master: 5 } }, completions: [{ nope: 1 }, rec(1)], covenant: { changes: [{ at: 1, tz: 'UTC', plan: { kind: 'weekly', target: 99 } }] } }, 0);
    expect(s.settings.numerals).toBe('dual');
    expect(s.settings.sound.master).toBe(1);
    expect(s.completions).toHaveLength(1);
    expect(s.covenant.changes).toHaveLength(0);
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
