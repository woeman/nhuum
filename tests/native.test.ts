import { afterEach, describe, expect, it, vi } from 'vitest';
import { buzz, schedule, setHapticDriver, weight } from '../src/core/haptics.ts';
import { clearSave, freshSave, loadSave, restoreSave, SAVE_KEY, THEMES, setSaveMirror, writeSave } from '../src/core/storage.ts';

describe('haptic patterns', () => {
  it('turns a vibrate pattern into timed pulses, skipping the pauses', () => {
    expect(schedule([6])).toEqual([{ at: 0, ms: 6 }]);
    expect(schedule([20, 80, 20])).toEqual([
      { at: 0, ms: 20 },
      { at: 100, ms: 20 },
    ]);
    expect(schedule([30, 60, 90])).toEqual([
      { at: 0, ms: 30 },
      { at: 90, ms: 90 },
    ]);
  });

  it('weights pulses by length', () => {
    expect(weight(6)).toBe('light');
    expect(weight(30)).toBe('medium');
    expect(weight(90)).toBe('heavy');
  });

  it('sends every buzz to the native driver when one is installed', () => {
    const seen: number[][] = [];
    setHapticDriver((p) => seen.push(p));
    buzz(6);
    buzz([20, 80, 20]);
    setHapticDriver(null);
    expect(seen).toEqual([[6], [20, 80, 20]]);
  });
});

function fakeStorage() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    map: m,
  };
}

describe('native save mirror', () => {
  afterEach(() => {
    setSaveMirror(null);
    vi.unstubAllGlobals();
  });

  it('mirrors every write and clear', () => {
    const ls = fakeStorage();
    vi.stubGlobal('localStorage', ls);
    const writes: string[] = [];
    let cleared = 0;
    setSaveMirror({ write: (r) => writes.push(r), clear: () => cleared++ });
    const save = freshSave(Date.UTC(2026, 10, 29));
    writeSave(save);
    expect(writes).toHaveLength(1);
    expect(JSON.parse(writes[0]!)).toEqual(JSON.parse(ls.map.get(SAVE_KEY)!));
    clearSave();
    expect(cleared).toBe(1);
  });

  it('upgrades the former Terminal preference exactly once in both copies, keeping progress', () => {
    const ls = fakeStorage();
    vi.stubGlobal('localStorage', ls);
    const write = vi.fn();
    setSaveMirror({ write, clear: vi.fn() });
    const save = freshSave(1000);
    save.profile.callsign = 'Kept';
    save.flags['rite:order'] = 875;
    save.settings.notesMode = true;
    save.settings.timer = true;
    save.sessions.sample = {
      sessionId: 'test', key: 'sample', state: { values: [0, 4, 0] },
      startedAt: 100, updatedAt: 900, elapsedMs: 800, hints: 0, moves: 1,
    };
    const old = { ...save, settings: { ...save.settings, theme: 'terminal' } };
    expect(restoreSave(JSON.stringify(old))).toBe(true);
    const restored = loadSave(1100);
    expect(restored.settings).toEqual({ ...save.settings, theme: 'archive' });
    expect(restored.profile).toEqual(save.profile);
    expect(restored.flags).toEqual(save.flags);
    expect(restored.sessions.sample).toMatchObject(save.sessions.sample);
    expect(JSON.parse(ls.getItem(SAVE_KEY)!).settings.theme).toBe('archive');
    expect(write).toHaveBeenCalledWith(ls.getItem(SAVE_KEY));
    expect(loadSave(1200).settings.theme).toBe('archive');
    expect(write).toHaveBeenCalledTimes(1);
    expect(THEMES.filter(t => t !== 'auto').sort()).toEqual(['archive', 'glass', 'ink', 'swiss']);
  });

  it('restores a mirrored save only when the WebView lost its own copy', () => {
    const now = Date.UTC(2026, 10, 29);
    const ls = fakeStorage();
    vi.stubGlobal('localStorage', ls);
    const save = freshSave(now);
    save.profile.callsign = 'Kept';
    const raw = JSON.stringify(save);

    expect(restoreSave(raw)).toBe(true);
    expect(loadSave(now).profile.callsign).toBe('Kept');

    const newer = { ...save, profile: { ...save.profile, callsign: 'Newer' } };
    ls.setItem(SAVE_KEY, JSON.stringify(newer));
    expect(restoreSave(raw)).toBe(false);
    expect(loadSave(now).profile.callsign).toBe('Newer');

    expect(restoreSave(null)).toBe(false);
    ls.removeItem(SAVE_KEY);
    expect(restoreSave('not json')).toBe(false);
    expect(ls.getItem(SAVE_KEY)).toBeNull();
  });
});

describe('Android permissions', () => {
  it('asks for none: the bundled game never goes online', async () => {
    const { readFileSync } = await import('node:fs');
    const manifest = readFileSync('android/app/src/main/AndroidManifest.xml', 'utf8').replace(/<!--[\s\S]*?-->/g, '');
    expect(manifest).not.toMatch(/<uses-permission/);
  });
});
