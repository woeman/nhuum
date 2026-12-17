import { describe, expect, it } from 'vitest';
import { exportSave, freshSave, importSave, migrate, type CompletionRecord } from '../src/core/storage.ts';
import { playDays } from '../src/edition/records.ts';

const done = (puzzleId: string, date: string): CompletionRecord => ({
  key: 'order:' + puzzleId + '@1', sessionId: puzzleId, ritual: 'order', puzzleId,
  v: 1, difficulty: 'easy', at: Date.parse(date), elapsedMs: 1500, hints: 0, numerals: 'dual', eligible: true,
});

describe('Edition stats and preferences', () => {
  it('counts distinct first solves and consecutive local days across the new year', () => {
    const a = done('order-6e001', '2026-12-31T12:45:00Z');
    const b = done('order-e001', '2026-12-31T13:05:00Z');
    const records = [a, b, done('order-e002', '2026-12-31T13:25:00Z'), { ...a, lab: true, at: a.at - 86400000 },
      { ...b, eligible: false, at: b.at + 86400000 }];
    const zone = 'Australia/Sydney';
    const result = playDays(records, '2027-01-02', zone);
    expect(result).toEqual({ days: new Set(['2026-12-31', '2027-01-01']), quick: 1, classic: 2, streak: 2 });
    expect(playDays(records, '2027-01-03', zone).streak).toBe(0);
    expect(playDays([], '2027-01-03', zone).streak).toBe(0);
  });

  it('keeps prior timer preferences and restores moves and default notes from export', () => {
    const s = freshSave(10);
    expect(s.settings.timer).toBe(false);
    expect(s.settings.notesMode).toBe(false);
    expect(migrate({ ...s, settings: { timer: true } }, 11).settings).toMatchObject({ timer: true, notesMode: false });
    s.settings.notesMode = true;
    s.sessions.sample = { key: 'sample', sessionId: 'a', startedAt: 10, updatedAt: 10, elapsedMs: 0, hints: 0, state: {}, moves: 27 };
    const copy = importSave(exportSave(s), 11);
    expect(copy?.settings.notesMode).toBe(true);
    expect(copy?.sessions.sample.moves).toBe(27);
    s.sessions.sample.moves = -1;
    expect(migrate(s, 11).sessions.sample.moves).toBeUndefined();
  });
});
