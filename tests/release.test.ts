// Nov 29 2026 (Will): one lore release a day, a one-time wipe of every save,
// and no off-style or human art anywhere in the archive.
import { beforeEach, describe, expect, it } from 'vitest';
import { computeProgress, formatClearance, isHeld, LORE, releaseAwaitsTribute, releasedToday, sealedHint, sequenceQueue, updateUnlocks, type LoreRecord } from '../src/core/progression.ts';
import { freshSave, loadSave, migrate, WIPE_EPOCH, type CompletionRecord } from '../src/core/storage.ts';
import { evaluate } from '../src/core/covenant.ts';
import { DAY_MS } from '../src/core/time.ts';
import { LOGS } from '../src/content/archive/index.ts';
import { ART, RETIRED_ART } from '../src/assets/manifest.ts';

const T0 = Date.UTC(2026, 10, 29, 9);
const rec = (n: number, at = T0 + n * 1000): CompletionRecord => ({
  sessionId: `s${n}`,
  key: `tribute:tribute-e${String(n).padStart(3, '0')}@1`,
  ritual: 'tribute',
  puzzleId: `tribute-e${String(n).padStart(3, '0')}`,
  v: 1,
  difficulty: 'easy',
  at,
  elapsedMs: 60000,
  hints: 0,
  numerals: 'dual',
  eligible: true,
});
const many = (n: number) => [...Array(n)].map((_, k) => rec(k + 1));
const cov0 = evaluate([], [], 0);
const seq = (id: string, s: number): LoreRecord => ({ id, tier: 'backbone', movement: 1, seq: s, kind: 'log', title: id, from: 'x', chrono: 0, unlock: { type: 'sequence' }, body: ['x'] });
const ruled = (id: string, unlock: unknown): LoreRecord => ({ id, tier: 'texture', movement: 1, kind: 'log', title: id, from: 'x', chrono: 0, unlock: unlock as LoreRecord['unlock'], body: ['x'] });
const UTC = { tz: 'UTC', perDay: 1 };

describe('one release a day', () => {
  const pool = [seq('a', 1), seq('b', 2), seq('c', 3), ruled('r1', { type: 'tribute', n: 1 }), ruled('lg-x', { type: 'tribute', n: 1 })];

  it('opens one entry however many tributes are offered, the main story first', () => {
    const save = freshSave(T0);
    const opened: string[] = [];
    save.completions = many(12);
    for (let k = 1; k <= 12; k++) opened.push(...updateUnlocks(save, computeProgress(many(k)), cov0, T0 + k * 60_000, pool, UTC));
    expect(opened).toEqual(['a']);
    expect(releasedToday(save, T0 + DAY_MS / 4, 'UTC')).toBe(1);
  });

  it('releases the held queue one a day, oldest due first', () => {
    const save = freshSave(T0);
    const p = computeProgress(many(12));
    const days = [0, 1, 2, 3, 4, 5].map((d) => {
      save.completions.push(rec(100 + d, T0 + d * DAY_MS)); // a tribute each day
      return updateUnlocks(save, p, cov0, T0 + d * DAY_MS, pool, UTC);
    });
    // a, r1 and lg-x fell due together (story, side record, log); b and c were due from the start too.
    expect(days.flat()).toEqual(['a', 'b', 'c', 'r1', 'lg-x']);
    expect(days.every((d) => d.length <= 1)).toBe(true);
  });

  it('opens nothing on a day without a tribute; the held entry waits for one', () => {
    const save = freshSave(T0);
    save.completions = [rec(1, T0)];
    const p = computeProgress(many(12));
    expect(updateUnlocks(save, p, cov0, T0, pool, UTC)).toEqual(['a']);
    // The next day: the app is opened, nothing is played.
    expect(updateUnlocks(save, p, cov0, T0 + DAY_MS, pool, UTC)).toEqual([]);
    expect(isHeld('b', save)).toBe(true);
    expect(releaseAwaitsTribute(save, T0 + DAY_MS, 'UTC')).toBe(true);
    // A tribute that day releases the oldest held entry.
    save.completions.push(rec(2, T0 + DAY_MS + 3_600_000));
    expect(releaseAwaitsTribute(save, T0 + DAY_MS + 3_600_000, 'UTC')).toBe(false);
    expect(updateUnlocks(save, p, cov0, T0 + DAY_MS + 3_600_000, pool, UTC)).toEqual(['b']);
  });

  it('marks held entries so hints say they are waiting', () => {
    const save = freshSave(T0);
    updateUnlocks(save, computeProgress(many(3)), cov0, T0, pool, UTC);
    expect(isHeld('r1', save)).toBe(true);
    expect(sealedHint(pool[3], computeProgress(many(3)), save, pool)).toBe('Another day');
  });

  it('uses the player’s own day, not UTC', () => {
    const save = freshSave(T0);
    const p = computeProgress(many(6));
    // 23:30 and 00:30 in Auckland are different days there.
    const late = Date.UTC(2026, 10, 29, 10, 30);
    save.completions = [rec(1, late), rec(2, late + 60 * 60_000)];
    expect(updateUnlocks(save, p, cov0, late, pool, { tz: 'Pacific/Auckland', perDay: 1 })).toHaveLength(1);
    expect(updateUnlocks(save, p, cov0, late + 60 * 60_000, pool, { tz: 'Pacific/Auckland', perDay: 1 })).toHaveLength(1);
  });

  it('counts terminal logs in the same release, with the real content', () => {
    const save = freshSave(T0);
    const all = [...LORE, ...(LOGS as unknown as LoreRecord[])];
    let opened = 0;
    save.completions = many(30);
    for (let k = 1; k <= 30; k++) opened += updateUnlocks(save, computeProgress(many(k)), cov0, T0 + k * 1000, all, UTC).length;
    expect(opened).toBe(1);
    expect(Object.keys(save.unlocked)).toEqual([sequenceQueue()[0].id]);
  });
});

describe('deeper layers count half', () => {
  it('layers 2 and 3 add half a tribute each to clearance; byRitual still counts every answer', () => {
    const c = [rec(1), { ...rec(2), depth: 2 }, { ...rec(3), depth: 3 }];
    const p = computeProgress(c);
    expect(p.clearance).toBe(2);
    expect(p.byRitual.tribute).toBe(3);
    expect(computeProgress(c.slice(0, 2)).clearance).toBe(1.5);
  });

  it('a full day of four descents is 8 clearance, not 12', () => {
    const c: CompletionRecord[] = [];
    for (let r = 0; r < 4; r++) for (let d = 1; d <= 3; d++) c.push({ ...rec(r * 3 + d), depth: d > 1 ? d : undefined });
    expect(computeProgress(c).clearance).toBe(8);
  });

  it('shows halves as ½', () => {
    expect(formatClearance(0)).toBe('0');
    expect(formatClearance(0.5)).toBe('½');
    expect(formatClearance(7)).toBe('7');
    expect(formatClearance(7.5)).toBe('7½');
  });
});

describe('the one-time wipe', () => {
  const old = {
    schema: 1,
    profile: { callsign: 'Will', createdAt: 1, onboarded: true },
    settings: { numerals: 'native', sound: { enabled: true, master: 0.4, ambience: 0.5, music: 0.2, sfx: 0.9 }, largeText: true },
    covenant: { changes: [{ at: 1, tz: 'UTC', plan: { kind: 'daily' } }] },
    completions: [rec(1)],
    sessions: { k: { sessionId: 's', key: 'k', startedAt: 1, elapsedMs: 0, hints: 1, state: null, updatedAt: 1 } },
    unlocked: { 'tr-001': 1, 'lg-001': 1 },
    read: { 'tr-001': 2 },
    flags: { 'seen:lapsed': 3 },
  };

  it('clears progress, covenant, callsign, unlocks and unfinished games, and keeps settings', () => {
    const s = migrate(old, 99);
    expect(s.epoch).toBe(WIPE_EPOCH);
    expect(s.profile).toEqual({ callsign: '', createdAt: 99, onboarded: false });
    expect(s.completions).toEqual([]);
    expect(s.covenant.changes).toEqual([]);
    expect(s.sessions).toEqual({});
    expect(s.unlocked).toEqual({});
    expect(s.read).toEqual({});
    expect(s.flags).toEqual({});
    expect(s.settings.numerals).toBe('native');
    expect(s.settings.sound).toMatchObject({ enabled: true, master: 0.4, sfx: 0.9 });
    expect(s.settings.largeText).toBe(true);
  });

  it('runs once: a save from this epoch loads untouched', () => {
    const once = migrate(old, 99);
    once.completions.push(rec(2));
    once.unlocked['tr-001'] = 5;
    const again = migrate(JSON.parse(JSON.stringify(once)), 200);
    expect(again.completions).toHaveLength(1);
    expect(again.unlocked).toEqual({ 'tr-001': 5 });
  });

  describe('on the device', () => {
    const store = new Map<string, string>();
    beforeEach(() => {
      store.clear();
      (globalThis as { localStorage?: unknown }).localStorage = {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
        removeItem: (k: string) => void store.delete(k),
      };
    });

    it('writes the wiped save back at once and forgets the first visit', () => {
      store.set('nhuum.save.v1', JSON.stringify(old));
      store.set('nhuum.window.first', '1');
      store.set('nhuum.lab', '1');
      const s = loadSave(500);
      expect(s.completions).toEqual([]);
      const written = JSON.parse(store.get('nhuum.save.v1')!);
      expect(written.epoch).toBe(WIPE_EPOCH);
      expect(written.unlocked).toEqual({});
      expect(store.has('nhuum.window.first')).toBe(false);
      expect(store.get('nhuum.lab')).toBe('1');
      // Second load: nothing more happens.
      written.completions = [rec(3)];
      store.set('nhuum.save.v1', JSON.stringify(written));
      expect(loadSave(600).completions).toHaveLength(1);
    });
  });
});

describe('art direction', () => {
  it('no record shows retired art (glossy pack-1 paintings or people)', () => {
    for (const r of LORE) {
      if (r.asset) expect(RETIRED_ART.has(r.asset), `${r.id} uses ${r.asset}`).toBe(false);
      for (const id of r.compare ?? []) expect(RETIRED_ART.has(id), `${r.id} compares ${id}`).toBe(false);
    }
  });
  it('every retired id is a real asset', () => {
    for (const id of RETIRED_ART) expect(ART.some((a) => a.id === id), id).toBe(true);
  });
});
