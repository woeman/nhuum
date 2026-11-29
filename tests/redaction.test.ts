import { describe, expect, it } from 'vitest';
import bank from '../src/content/banks/redaction.json';
import { conflicts, countSolutions, isSolved, logicSolve, repeats, solve } from '../src/puzzles/hitori/solver.ts';
import { redaction, repeatsLeft, STRUCK, KEPT, OPEN } from '../src/puzzles/hitori/ritual.ts';
import { LAB_RITUALS, RITUALS, SEAL_POOL, isLab } from '../src/puzzles/registry.ts';
import { deeper, layerOf, layersIn } from '../src/core/descent.ts';
import { BACKDROPS } from '../src/ui/surfaces.ts';
import { artById } from '../src/assets/manifest.ts';
import { RITUAL_ART } from '../src/ui/art.ts';
import { hasReel } from '../src/fx/rite-reel.ts';

const SIZE = { easy: 5, medium: 6, hard: 7 } as const;
const LEVEL = { easy: [1, 2], medium: [2, 2], hard: [3, 3] } as const;

describe('The Redaction (Hitori) bank', () => {
  it('has 280 per difficulty, with stable ids and the right sizes', () => {
    for (const d of ['easy', 'medium', 'hard'] as const) {
      const ps = bank.puzzles.filter((p) => p.difficulty === d);
      expect(ps.length).toBe(280);
      ps.forEach((p, k) => {
        expect(p.id).toBe(`redaction-${d[0]}${String(k + 1).padStart(3, '0')}`);
        expect(p.n).toBe(SIZE[d]);
        expect(p.grid).toMatch(new RegExp(`^[1-${p.n}]{${p.n * p.n}}$`));
        expect(p.solution).toMatch(new RegExp(`^[01]{${p.n * p.n}}$`));
      });
    }
    expect(new Set(bank.puzzles.map((p) => p.grid)).size).toBe(bank.puzzles.length);
  });

  it('every puzzle has exactly one answer under plain Hitori rules, the stored one, reached without guessing', () => {
    for (const p of bank.puzzles) {
      const struck = [...p.solution].map(Number);
      expect(isSolved(p, struck), p.id).toBe(true);
      expect(countSolutions(p, 2), p.id).toBe(1);
      expect(solve(p), p.id).toBe(p.solution);
      const level = logicSolve(p);
      const [lo, hi] = LEVEL[p.difficulty as keyof typeof LEVEL];
      expect(level, p.id).toBeGreaterThanOrEqual(lo);
      expect(level, p.id).toBeLessThanOrEqual(hi);
      // Only figures with a twin are ever struck in the answer.
      const rep = repeats(p);
      struck.forEach((x, i) => x && expect(rep[i], `${p.id} cell ${i}`).toBe(true));
    }
  });
});

describe('The Redaction rules', () => {
  // 3 2 2 2 / 2 1 4 3 / 2 3 3 2 / 1 2 3 2, the reel's grid.
  const p = { n: 4, grid: '3222214323321232' };
  const answer = '0101000010100001';
  const marks = (struck: number[], kept: number[] = []) => [...Array(16)].map((_, i) => (struck.includes(i) ? STRUCK : kept.includes(i) ? KEPT : OPEN));

  it('accepts the answer and refuses near misses', () => {
    expect(countSolutions(p)).toBe(1);
    expect(solve(p)).toBe(answer);
    expect(isSolved(p, [...answer].map(Number))).toBe(true);
    // A figure still read twice.
    expect(isSolved(p, marks([1, 3, 8, 10]).map((m) => m === STRUCK))).toBe(false);
    // Struck side by side.
    expect(isSolved(p, marks([1, 2, 3, 8, 10, 15]).map((m) => m === STRUCK))).toBe(false);
  });

  it('marks struck neighbours, twice-kept figures and walled-off cells', () => {
    expect([...conflicts(p, marks([1, 2]))].sort()).toEqual([1, 2]);
    expect([...conflicts(p, marks([], [1, 2]))].sort()).toEqual([1, 2]);
    // Striking 1 and 4 walls in the corner cell 0.
    expect([...conflicts(p, marks([1, 4]))]).toEqual([0]);
    expect(conflicts(p, marks([1, 3, 8, 10, 15])).size).toBe(0);
  });

  it('counts what is still read twice', () => {
    expect(repeatsLeft(p, marks([]))).toBeGreaterThan(0);
    expect(repeatsLeft(p, marks([1, 3, 8, 10, 15]))).toBe(0);
  });

  it('restores a save, dropping anything that does not fit', () => {
    const q = { id: 'x', v: 1, difficulty: 'easy' as const, ...p, solution: answer };
    expect(redaction.restoreState(q, { marks: [1, 2, 9, 0] })).toBeNull();
    const s = redaction.restoreState(q, { marks: [...Array(16)].map((_, i) => (i === 1 ? 1 : i === 2 ? 7 : 0)), revealed: [1, 99], history: [[1]] })!;
    expect(s.marks[1]).toBe(STRUCK);
    expect(s.marks[2]).toBe(OPEN);
    expect(s.revealed).toEqual([1]);
    expect(s.history).toEqual([]);
    expect(redaction.isSolved(q, { marks: [...answer].map(Number), revealed: [], history: [] })).toBe(true);
    expect(redaction.progress(q, redaction.initialState(q))).toBe(0);
  });
});

describe('The Redaction stays in the lab', () => {
  const none = () => false;
  it('is a lab ritual only: not public, not in the seal pool', () => {
    expect(LAB_RITUALS.map((r) => r.id)).toEqual(['redaction']);
    expect(RITUALS.map((r) => r.id)).not.toContain('redaction');
    expect(SEAL_POOL).not.toContain('redaction');
    expect(isLab('redaction')).toBe(true);
    expect(isLab('precedence')).toBe(false);
  });

  it('goes deeper 5×5 → 6×6 → 7×7, then stops', () => {
    const ritual = LAB_RITUALS.find((r) => r.id === 'redaction')!;
    expect(layersIn('redaction')).toBe(3);
    const e = ritual.puzzles.find((q) => q.difficulty === 'easy')!;
    expect(layerOf(ritual, e)).toBe(0);
    const m = deeper(ritual, e, none)!;
    expect((m.puzzle as unknown as { n: number }).n).toBe(6);
    const hd = deeper(ritual, m.puzzle, none)!;
    expect((hd.puzzle as unknown as { n: number }).n).toBe(7);
    expect(deeper(ritual, hd.puzzle, none)).toBeNull();
  });

  it('has a reel, a card mark and borrowed backdrops', () => {
    expect(hasReel('redaction')).toBe(true);
    expect(RITUAL_ART.redaction).toContain('<svg');
    expect(BACKDROPS.redaction).toHaveLength(2);
    for (const name of BACKDROPS.redaction) expect(artById(`backdrop-${name}`)?.status).toBe('final');
  });
});

describe('The Redaction card art', () => {
  it('has a (temporary) card in both cuts, on disk', async () => {
    const { existsSync } = await import('node:fs');
    for (const id of ['card-redaction', 'card-redaction-hero']) {
      const a = artById(id)!;
      expect(a.status).toBe('final');
      for (const w of a.widths!) expect(existsSync(`public/${a.path.replace('{w}', String(w))}`)).toBe(true);
    }
  });
});

describe('A lab solve counts for nothing', () => {
  it('marks the puzzle answered but adds no reach, clearance or replay', async () => {
    const { computeProgress } = await import('../src/core/progression.ts');
    const rec = { sessionId: 's', key: 'redaction:redaction-e001@1', ritual: 'redaction', puzzleId: 'redaction-e001', v: 1, difficulty: 'easy', at: 1_800_000_000_000, elapsedMs: 5000, hints: 0, numerals: 'native', eligible: false, lab: true } as const;
    const p = computeProgress([rec as never]);
    expect(p.solvedKeys.has(rec.key)).toBe(true);
    expect(p.reach).toBe(0);
    expect(p.clearance).toBe(0);
    expect(p.behaviour.replay).toBe(0);
  });
});
