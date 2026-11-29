import bank from '../../content/banks/order.json';
import { mountEntryBoard, emptyEntryState, restoreEntryState, type EntryState } from '../entry-board.ts';
import type { PuzzleBase, Ritual } from '../types.ts';
import { PEERS, boxOf, conflicts, isSolved } from './solver.ts';
import * as G from './grid.ts';

export interface SudokuPuzzle extends PuzzleBase {
  /** 6 for the quick 2×3-box grid; absent for the classic 9×9. */
  size?: 6;
  givens: string;
  solution: string;
  rating: { level: number; advancedSteps?: number; clues?: number; open?: number; choice?: number };
}

const digits = (s: string) => [...s].map(Number);
const sizeOf = (p: SudokuPuzzle) => (p.size === 6 ? 6 : 9);
export const isQuick = (p: SudokuPuzzle) => p.size === 6;

/** Rules for one board size. The classic 9×9 keeps its own long-standing solver. */
function rulesFor(p: SudokuPuzzle) {
  if (!isQuick(p)) return { n: 9, peers: (i: number) => PEERS[i], conflicts, isSolved, box: boxOf, boxRows: 3, boxCols: 3 };
  const g = G.SIX;
  return {
    n: 6,
    peers: (i: number) => g.peers[i],
    conflicts: (v: readonly number[]) => G.conflicts(g, v),
    isSolved: (v: readonly number[]) => G.isSolved(g, v),
    box: g.boxOf,
    boxRows: g.boxRows,
    boxCols: g.boxCols,
  };
}

export const order: Ritual<SudokuPuzzle, EntryState> = {
  id: 'order',
  name: 'The Order',
  standard: 'Sudoku',
  summary: 'No sign may repeat. Quick 6×6 or classic 9×9.',
  rules: [
    'Quick 6×6: fill every empty cell with 1 to 6. Each row, column and 2×3 box holds each digit once.',
    'Classic 9×9: fill every empty cell with 1 to 9. Each row, column and 3×3 box holds each digit once.',
    'Given digits are fixed. There is exactly one solution.',
  ],
  controls: ['Tap a cell, then a digit. Tap the same digit again to clear it.', 'Notes toggles pencil marks. Keyboard: digits, arrows, N for notes, Backspace to erase, Ctrl+Z to undo.'],
  icon: 'ritual-order',
  puzzles: bank.puzzles as SudokuPuzzle[],
  variantOf: (p) => (isQuick(p) ? 'quick' : 'classic'),
  kindOf: (p) => (isQuick(p) ? 'Quick Sudoku 6×6' : 'Classic Sudoku 9×9'),
  initialState: (p) => emptyEntryState(sizeOf(p) ** 2, (i) => Number(p.givens[i])),
  restoreState: (p, saved) => restoreEntryState(sizeOf(p) ** 2, saved, (i) => Number(p.givens[i]), (i) => p.givens[i] === '0'),
  isSolved: (p, s) => rulesFor(p).isSolved(s.values),
  progress: (p, s) => {
    const open = [...p.givens].filter((c) => c === '0').length;
    const filled = s.values.filter((v, i) => v && p.givens[i] === '0').length;
    return open ? filled / open : 1;
  },
  mount(el, ctx) {
    const p = ctx.puzzle;
    const R = rulesFor(p);
    const n = R.n;
    const solution = digits(p.solution);
    return mountEntryBoard(
      el,
      {
        rows: n,
        cols: n,
        digits: n,
        spentAt: n,
        label: n === 6 ? 'Sudoku grid, 6 by 6' : 'Sudoku grid',
        boardClass: n === 6 ? 'board--six' : '',
        editable: (i) => p.givens[i] === '0',
        given: (i) => Number(p.givens[i]),
        solution,
        conflicts: R.conflicts,
        isSolved: R.isSolved,
        peers: R.peers,
        position: (i) => `Row ${Math.floor(i / n) + 1}, column ${(i % n) + 1}`,
        cellClass: (i) => {
          const r = Math.floor(i / n);
          const c = i % n;
          // Boxes alternate like a chessboard (for 9×9 this is the same as box % 2).
          const perRow = n / R.boxCols;
          const b = R.box(i);
          const alt = (Math.floor(b / perRow) + (b % perRow)) % 2 === 1;
          return `${c % R.boxCols === R.boxCols - 1 && c < n - 1 ? 'edge-r' : ''} ${r % R.boxRows === R.boxRows - 1 && r < n - 1 ? 'edge-b' : ''} ${alt ? 'box-alt' : ''}`;
        },
      },
      ctx,
    );
  },
};
