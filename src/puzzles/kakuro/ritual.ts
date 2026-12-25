import { numeral } from '../../glyphs/numerals.ts';
import { h } from '../../ui/dom.ts';
import { mountEntryBoard, emptyEntryState, restoreEntryState, type EntryState } from '../entry-board.ts';
import type { PuzzleBase, Ritual } from '../types.ts';
import { COMBOS, conflicts, isSolved, runsOf, type KakuroGrid, type Run } from './solver.ts';

export interface KakuroPuzzle extends PuzzleBase, KakuroGrid {
  solution: string;
  rating: { passes: number; whiteCells: number };
}

const comboText = (mask: number) => {
  const ds: number[] = [];
  for (let d = 1; d <= 9; d++) if (mask & (1 << d)) ds.push(d);
  return ds;
};

export const tribute: Ritual<KakuroPuzzle, EntryState> = {
  id: 'tribute',
  name: 'The Tribute',
  standard: 'Kakuro',
  summary: 'Every offering must add up. No sign may be offered twice.',
  rules: [
    'Fill each white cell with a digit from 1 to 9.',
    'Each run of white cells adds up to the clue at its start: across clues sit to the left, down clues above.',
    'No digit repeats within a run. There is exactly one solution.',
  ],
  controls: ['Tap a cell, then a digit. The strip above the board lists the sums that fit the selected runs.', 'Keyboard: 1–9, arrows, N for notes, Backspace, Ctrl+Z.'],
  icon: 'ritual-tribute',
  puzzles: [] as KakuroPuzzle[],
  initialState: (p) => emptyEntryState(p.rows * p.cols, () => 0),
  restoreState: (p, saved) => restoreEntryState(p.rows * p.cols, saved, () => 0, (i) => p.layout[i] === '.'),
  isSolved: (p, s) => isSolved(p, s.values),
  progress: (p, s) => {
    const open = [...p.layout].filter((c) => c === '.').length;
    return s.values.filter((v, i) => v && p.layout[i] === '.').length / open;
  },
  mount(el, ctx) {
    const p = ctx.puzzle;
    const runs = runsOf(p);
    const runsOfCell = new Map<number, Run[]>();
    for (const run of runs) for (const c of run.cells) runsOfCell.set(c, [...(runsOfCell.get(c) ?? []), run]);
    const solution = [...p.solution].map(Number);
    const describeRun = (run: Run, values: readonly number[], mode: typeof ctx.numerals) => {
      const placed = run.cells.map((c) => values[c]).filter((v) => v);
      const used = placed.reduce((a, v) => a | (1 << v), 0);
      const combos = COMBOS[run.cells.length][run.sum].filter((m) => (m & used) === used);
      const total = placed.reduce((a, v) => a + v, 0);
      const line = h('span', { class: 'run' }, h('span', { class: 'run__dir' }, run.dir === 'across' ? 'Across' : 'Down'), ' ');
      line.append(numeral(run.sum, mode), ` in ${run.cells.length} · `);
      const list = h('span', { class: 'run__combos' });
      // Long sums take more room each, so fewer are listed: the strip keeps to two lines a run.
      const listed = run.cells.length === 2 ? 4 : run.cells.length === 3 ? 3 : 2;
      combos.slice(0, listed).forEach((m, k) => {
        if (k) list.append(h('span', { class: 'run__sep' }, ' or '));
        list.append(comboText(m).join('+'));
      });
      if (combos.length > listed) list.append(` (+${combos.length - listed})`);
      if (!combos.length) list.append('no sum fits');
      line.append(list);
      if (placed.length) line.append(h('span', { class: 'run__total' }, ` · so far ${total}`));
      return line;
    };
    return mountEntryBoard(
      el,
      {
        rows: p.rows,
        cols: p.cols,
        label: 'Kakuro grid',
        boardClass: 'board--kakuro',
        editable: (i) => p.layout[i] === '.',
        given: () => 0,
        solution,
        conflicts: (v) => conflicts(p, v),
        isSolved: (v) => isSolved(p, v),
        peers: (i) => [...new Set((runsOfCell.get(i) ?? []).flatMap((r) => r.cells))].filter((c) => c !== i),
        position: (i) => `Row ${Math.floor(i / p.cols) + 1}, column ${(i % p.cols) + 1}`,
        cellClass: (i) => (p.layout[i] === '#' ? (p.across[i] || p.down[i] ? 'clue' : 'block') : ''),
        drawStatic(cell, i, mode) {
          const a = p.across[i];
          const d = p.down[i];
          if (!a && !d) {
            cell.setAttribute('aria-hidden', 'true');
            return;
          }
          cell.append(h('span', { class: 'clue__slash', 'aria-hidden': 'true' }));
          // On the compact 6×6 boards (Easy), Dual mode keeps the conventional number
          // beside the glyph: the sums are the puzzle, so they must read at a glance
          // on a phone. Bigger boards have no room; their strip above shows the number.
          const noLabel = p.cols > 6;
          if (d) cell.append(h('span', { class: 'clue__down' }, numeral(d, mode, { variant: 'clue', noLabel })));
          if (a) cell.append(h('span', { class: 'clue__across' }, numeral(a, mode, { variant: 'clue', noLabel })));
          cell.setAttribute('aria-label', [d ? `down sum ${d}` : '', a ? `across sum ${a}` : ''].filter(Boolean).join(', '));
        },
        describe(i, values, mode) {
          const rs = runsOfCell.get(i);
          if (!rs) return null;
          const wrap = h('div', { class: 'runs' });
          for (const r of rs) wrap.append(describeRun(r, values, mode));
          return wrap;
        },
      },
      ctx,
    );
  },
};
