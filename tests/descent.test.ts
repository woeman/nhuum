// The descent (core/descent.ts), the Conduit symmetries that align each
// layer's entrance, play routes for layers, and the acceptance timings.
import { describe, expect, it } from 'vitest';
import conduitBank from '../src/content/banks/conduit.json';
import { CHAINS, deeper, layerOf, layersIn } from '../src/core/descent.ts';
import { liveSessions, RITUALS, ritualById } from '../src/puzzles/registry.ts';
import * as C from '../src/puzzles/conduit/solver.ts';
import { puzzleKey } from '../src/puzzles/types.ts';
import { alignEntrance, mapCell, relative, SYMS, transformConduit } from '../src/puzzles/conduit/transform.ts';
import { acceptLine, acceptTimeline, ACCEPT_LINES } from '../src/fx/acceptance.ts';
import { cleanForTest } from './helpers/storage-clean.ts';

const conduit = ritualById('conduit')!;
const order = ritualById('order')!;
const tribute = ritualById('tribute')!;
const none = () => false;

describe('descent chains', () => {
  it('every ritual has three layers, each with puzzles in the bank', () => {
    for (const r of RITUALS) {
      expect(layersIn(r.id)).toBe(3);
      for (const l of CHAINS[r.id]) expect(r.puzzles.some((p) => p.difficulty === l.difficulty && (!l.variant || r.variantOf?.(p) === l.variant))).toBe(true);
    }
  });
  it('the Order goes Quick 6×6 → Classic 9×9 Easy → Classic 9×9 Medium, then stops', () => {
    const quick = order.puzzles.find((p) => (p as { size?: number }).size === 6)!;
    expect(layerOf(order, quick)).toBe(0);
    const d2 = deeper(order, quick, none)!;
    expect(d2.layer).toBe(1);
    expect((d2.puzzle as { size?: number }).size).toBeUndefined();
    expect(d2.puzzle.difficulty).toBe('easy');
    const d3 = deeper(order, d2.puzzle, none)!;
    expect(d3.puzzle.difficulty).toBe('medium');
    expect(deeper(order, d3.puzzle, none)).toBeNull();
    // A classic hard is outside the chain: no way deeper from there.
    expect(deeper(order, order.puzzles.find((p) => p.difficulty === 'hard')!, none)).toBeNull();
  });
  it('the Tribute and Conduit go easy → medium → hard', () => {
    for (const r of [tribute, conduit]) {
      const e = r.puzzles.find((p) => p.difficulty === 'easy')!;
      const m = deeper(r, e, none)!;
      expect(m.puzzle.difficulty).toBe('medium');
      expect(deeper(r, m.puzzle, none)!.puzzle.difficulty).toBe('hard');
    }
  });
  it('is fixed by the puzzle above, and skips puzzles already answered', () => {
    const e = tribute.puzzles[3];
    const a = deeper(tribute, e, none)!;
    expect(deeper(tribute, e, none)!.puzzle.id).toBe(a.puzzle.id);
    const b = deeper(tribute, e, (q) => q.id === a.puzzle.id)!;
    expect(b.puzzle.id).not.toBe(a.puzzle.id);
    expect(b.puzzle.difficulty).toBe('medium');
    // All answered: still offers one (as practice).
    expect(deeper(tribute, e, () => true)!.puzzle.difficulty).toBe('medium');
  });
  it('different puzzles lead to a spread of layers, not all to the same one', () => {
    const targets = new Set(conduit.puzzles.filter((p) => p.difficulty === 'easy').map((p) => deeper(conduit, p, none)!.puzzle.id));
    expect(targets.size).toBeGreaterThan(20);
  });
});

describe('Conduit symmetries', () => {
  const sample = conduitBank.puzzles.filter((_, k) => k % 23 === 0) as unknown as Array<C.ConduitGrid & { solution: number[]; id: string }>;
  it('map cells one-to-one and swap the board size on quarter turns', () => {
    for (const t of SYMS) {
      const seen = new Set<string>();
      for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) {
        const m = mapCell(3, 5, t, r, c);
        expect(m.rows * m.cols).toBe(15);
        expect([t % 2 ? 5 : 3, t % 2 ? 3 : 5]).toEqual([m.rows, m.cols]);
        seen.add(`${m.r},${m.c}`);
      }
      expect(seen.size).toBe(15);
    }
  });
  for (const p of sample) {
    it(`${p.id}: every turn keeps exactly one path, and it is the turned solution`, () => {
      for (const t of SYMS) {
        const q = transformConduit(p, t);
        expect(C.pathProblems(q, q.solution)).toEqual([]);
        const sols: number[][] = [];
        expect(C.countSolutions(q, 2, (s) => sols.push(s))).toBe(1);
        expect(sols[0]).toEqual(q.solution);
        expect(q.id).toBe(p.id);
      }
    });
  }
  it('alignEntrance puts the next entrance in the corner the last line left from', () => {
    const p = sample[1];
    for (const target of [[0, 0], [0, 1], [1, 0], [1, 1]] as Array<[number, number]>) {
      const q = transformConduit(p, alignEntrance(p, target));
      const [r, c] = relative(q.rows, q.cols, q.solution[0]);
      // Never worse than leaving it as it was.
      const [r0, c0] = relative(p.rows, p.cols, p.solution[0]);
      expect((r - target[0]) ** 2 + (c - target[1]) ** 2).toBeLessThanOrEqual((r0 - target[0]) ** 2 + (c0 - target[1]) ** 2 + 1e-9);
    }
  });
});

describe('the acceptance', () => {
  it('full runs about five seconds, deeper layers longer; short and reduced are brief', () => {
    const total = (x: ReturnType<typeof acceptTimeline>) => x.dark + x.swell + x.hold + x.fade;
    const f1 = total(acceptTimeline('full', 1, false));
    const f2 = total(acceptTimeline('full', 2, false));
    const f3 = total(acceptTimeline('full', 3, false));
    expect(f1).toBeGreaterThan(4500);
    expect(f1).toBeLessThan(7000);
    expect(f2).toBeGreaterThan(f1);
    expect(f3).toBeGreaterThan(f2);
    expect(total(acceptTimeline('short', 1, false))).toBeLessThan(3000);
    expect(acceptTimeline('full', 1, true).beats).toEqual([]);
    expect(acceptTimeline('full', 3, false).beats.length).toBeGreaterThan(acceptTimeline('full', 1, false).beats.length);
  });
  it('lines come from the pool for their depth, deterministically', () => {
    for (const d of [1, 2, 3]) expect(ACCEPT_LINES[d]).toContain(acceptLine(d, 12345));
    expect(acceptLine(9, 1)).toBe(acceptLine(3, 1));
    expect(acceptLine(1, 77)).toBe(acceptLine(1, 77));
  });
});

describe('saves for layers', () => {
  it('offers Continue on every Conduit turn before and after solutions load', () => {
    const p = conduit.puzzles[0];
    const { solution, ...clues } = p;
    const key = puzzleKey(conduit.id, p);
    for (const t of SYMS) {
      const path = transformConduit(p, t).solution.slice(0, 3);
      const { session } = cleanForTest({ key, depth: 2, t, state: { path } }, {});
      for (const puzzle of [clues, p]) {
        expect(liveSessions({ [key]: session }, [{ ...conduit, puzzles: [puzzle] }])).toEqual([session]);
      }
    }
    expect(p.solution).toBe(solution);
  });

  it('skips empty, invalid, misplaced and obsolete Conduit saves', () => {
    const p = conduit.puzzles[0];
    const key = puzzleKey(conduit.id, p);
    const oldKey = puzzleKey(conduit.id, { ...p, v: p.v + 1 });
    const { session } = cleanForTest({ key, depth: 2, t: 1, state: { path: [14, 8, 7] } }, {});
    expect(liveSessions({ [key]: session })).toEqual([session]);
    for (const state of [null, { path: [] }, { path: [-1] }, { path: p.solution.slice(0, 3) }]) {
      expect(liveSessions({ [key]: { ...session, state } })).toEqual([]);
    }
    expect(liveSessions({ [oldKey]: session })).toEqual([]);
    expect(liveSessions({ [oldKey]: { ...session, key: oldKey } })).toEqual([]);
  });

  it('keeps depth and turn on sessions and depth on completions, and drops nonsense', () => {
    const { session, completion } = cleanForTest({ depth: 2, t: 3 }, { depth: 3 });
    expect(session.depth).toBe(2);
    expect(session.t).toBe(3);
    expect(completion.depth).toBe(3);
    const bad = cleanForTest({ depth: 40, t: 9 }, { depth: -1 });
    expect(bad.session.depth).toBeUndefined();
    expect(bad.session.t).toBeUndefined();
    expect(bad.completion.depth).toBeUndefined();
  });
});
