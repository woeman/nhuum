import { describe, expect, it } from 'vitest';
import { movePlacement, restoreOrder, returnFrame } from '../src/puzzles/return-frame.ts';
import type { EntryState } from '../src/puzzles/entry-board.ts';

const base = { id: 'easy-003', v: 1, difficulty: 'easy' as const };
const digits = (): EntryState => ({ values: [2, 0, 3, 1], notes: [0, 4, 0, 0], revealed: [], history: [] });

describe('Final move order', () => {
  it('keeps replacements, erasures, and undo in the exact surviving order', () => {
    const route = [5, 0, 3];
    const at = movePlacement(route, 0, 2);
    expect(route).toEqual([5, 3, 0]);
    const removed = movePlacement(route, 5, 0);
    expect(route).toEqual([3, 0]);
    movePlacement(route, 5, 7, removed);
    movePlacement(route, 0, 1, at);
    expect(route).toEqual([5, 0, 3]);
  });

  it('resumes older saves in recorded order, excluding notes and givens', () => {
    const state = digits();
    state.history = [[[2, 0, 0]], [[1, 0, 4]], [[3, 0, 0]], [[2, 2, 0]]];
    expect(restoreOrder(state, i => i !== 0)).toEqual([3, 2]);
    state.order = [0, 3, 1, 2, 3, -1, 88];
    expect(restoreOrder(state, i => i !== 0)).toEqual([2, 3]);
    state.values = [2, 0, 0, 0];
    expect(restoreOrder(state, i => i !== 0)).toEqual([]);
  });

  it('captures only visible marks and keeps the snapshot independent of future edits', () => {
    const state = digits();
    const puzzle = { ...base, givens: '2000', solution: '2431' };
    state.order = [3, 2];
    const frame = returnFrame('k', 'order', puzzle, state, { kind: 'place', i: 2 });
    state.order.length = 0;
    state.values[1] = 4;
    expect(frame.cells).toEqual([3, 2]);
    expect(frame.values).toEqual([2, 0, 3, 1]);
    expect(frame.givens).toEqual([2, 0, 0, 0]);
    expect(frame).not.toHaveProperty('solution');
  });

  it('keeps the actual path through rectangular Conduit boards, including retractions and reset', () => {
    const puzzle = { ...base, rows: 2, cols: 3, checkpoints: { 0: 1, 4: 2 } };
    const state = { path: [0, 3, 4], history: [], hinted: 0 };
    const mount = returnFrame('k', 'conduit', puzzle, state);
    expect([mount.rows, mount.cols, mount.i]).toEqual([2, 3, 4]);
    expect(mount.values).toEqual([1, 0, 0, 0, 2, 0]);
    state.path.pop();
    expect(returnFrame('k', 'conduit', puzzle, state, { kind: 'retract', i: 4 }).cells).toEqual([0, 3]);
    state.path.length = 0;
    expect(returnFrame('k', 'conduit', puzzle, state, { kind: 'restart', i: -1 }).cells).toEqual([]);
    expect(mount.cells).toEqual([0, 3, 4]);
  });
});
