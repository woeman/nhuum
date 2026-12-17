import { describe, it, expect } from 'vitest';
import { freshSave, migrate } from '../src/core/storage.ts';
import { capture, choice, themes, world, weather } from '../src/return/memory.ts';
import type { ReturnFrame } from '../src/puzzles/return-frame.ts';

const frame: ReturnFrame = {
  key: 'conduit:test@1', ritual: 'conduit', rows: 5, cols: 6, kind: 'step', i: 29,
  cells: Array.from({ length: 30 }, (_, i) => i + (Math.floor(i / 6) % 2 ? 5 - 2 * (i % 6) : 0)),
  values: [1, ...Array(28).fill(0), 2], givens: [1, ...Array(28).fill(0), 2],
};
const changes = { moves: 43, notes: 1, undo: 3 };
const sky = { weather: 1, wind: -.25, intensity: .6 };

describe('Return', () => {
  it('deals each theme without repeats within a pack or across the seam', () => {
    for (const look of themes) for (let seed = 1; seed <= 24; seed++) {
      let last = -1;
      for (let i = 0; i < 60; i += 6) {
        const pack = Array.from({ length: 6 }, (_, j) => choice(seed, look, i + j));
        expect(pack[0]).not.toBe(last);
        last = pack[5];
        expect(pack.sort()).toEqual([0, 1, 2, 3, 4, 5]);
      }
    }
  });

  it('restores the last twelve solves and preserves the original board and world', () => {
    const s = freshSave(555);
    const copy = structuredClone(frame);
    const first = capture(s, copy, 'glass', false, sky, changes);
    const snapshot = structuredClone(first);
    copy.cells.length = 0;
    for (let j = 0; j < 20; j++) capture(s, frame, 'glass', false, sky, changes);
    expect(first).toEqual(snapshot);
    const restored = migrate(JSON.parse(JSON.stringify(s)), 556);
    expect(restored.returns).toEqual(s.returns);
    expect(restored.returns?.history).toHaveLength(12);
    expect(restored.returns?.history[0].order).toEqual(frame.cells);
    expect(restored.completions).toHaveLength(0);
  });

  it('does not grant progression for practice or replays', () => {
    const s = freshSave(7);
    const before = world(s);
    capture(s, frame, 'ink', true, weather(before, 'ink', 61), changes);
    expect(world(s)).toEqual(before);
    expect(s.returns?.history).toEqual([]);
    expect(s.completions).toEqual([]);
  });

  it('keeps legacy and damaged saves playable', () => {
    const s = freshSave(8);
    expect(migrate(s, 13).returns).toBeUndefined();
    capture(s, frame, 'archive', false, sky, changes);
    s.returns!.history[0].order = [301, 301];
    expect(migrate(s, 14).returns?.history).toHaveLength(0);
    expect(migrate({ ...s, returns: { counters: null } }, 14).returns).toBeUndefined();
  });
});
