import { describe, expect, it } from 'vitest';
import { MIN_GAP, UI_HAPTICS, UI_SLOTS, type UiSound } from '../src/audio/kit.ts';
import { audioById } from '../src/assets/manifest.ts';
import { migrate } from '../src/core/storage.ts';

const KINDS = Object.keys(UI_SLOTS) as UiSound[];

describe('interface sound kit', () => {
  it('gives every sound its own override slot in the asset manifest', () => {
    const slots = KINDS.map((k) => UI_SLOTS[k]);
    expect(new Set(slots).size).toBe(slots.length);
    for (const id of slots) {
      const a = audioById(id);
      expect(a, id).toBeTruthy();
      expect(a!.kind).toBe('sfx');
      expect(a!.loop).toBe(false);
      expect(a!.path).toBe(`audio/${id}.mp3`);
    }
  });

  it('rate-limits every sound, and keeps haptics short', () => {
    for (const k of KINDS) expect(MIN_GAP[k]).toBeGreaterThan(0);
    for (const p of Object.values(UI_HAPTICS)) {
      const steps = typeof p === 'number' ? [p] : p!;
      expect(steps.reduce((a, b) => a + b, 0)).toBeLessThan(600);
    }
  });

  it('keeps an Interface volume, defaulting older saves', () => {
    const old = migrate({ epoch: 1, settings: { sound: { enabled: true, master: 0.4, ambience: 0.5, music: 0.2, sfx: 0.9 } } }, 0);
    expect(old.settings.sound.ui).toBe(0.6);
    const set = migrate({ epoch: 1, settings: { sound: { enabled: true, ui: 0.25 } } }, 0);
    expect(set.settings.sound.ui).toBe(0.25);
  });
});
