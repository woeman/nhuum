import bank from '../../content/banks/order.json';
import { mountEntryBoard, emptyEntryState, restoreEntryState, type EntryState } from '../entry-board.ts';
import type { PuzzleBase, Ritual } from '../types.ts';
import { PEERS, boxOf, conflicts, isSolved } from './solver.ts';

export interface SudokuPuzzle extends PuzzleBase {
  givens: string;
  solution: string;
  rating: { level: number; advancedSteps: number; clues: number };
}

const digits = (s: string) => [...s].map(Number);

export const order: Ritual<SudokuPuzzle, EntryState> = {
  id: 'order',
  name: 'The Order',
  standard: 'Classic Sudoku',
  summary: 'Nine signs. Nine places. No sign may repeat.',
  rules: [
    'Fill every empty cell with a digit from 1 to 9.',
    'Each row, each column and each 3×3 box contains every digit exactly once.',
    'Given digits are fixed. There is exactly one solution.',
  ],
  controls: ['Tap a cell, then a digit. Tap the same digit again to clear it.', 'Notes toggles pencil marks. Keyboard: 1–9, arrows, N for notes, Backspace to erase, Ctrl+Z to undo.'],
  icon: 'ritual-order',
  puzzles: bank.puzzles as SudokuPuzzle[],
  initialState: (p) => emptyEntryState(81, (i) => Number(p.givens[i])),
  restoreState: (p, saved) => restoreEntryState(81, saved, (i) => Number(p.givens[i]), (i) => p.givens[i] === '0'),
  isSolved: (_p, s) => isSolved(s.values),
  progress: (p, s) => {
    const open = [...p.givens].filter((c) => c === '0').length;
    const filled = s.values.filter((v, i) => v && p.givens[i] === '0').length;
    return open ? filled / open : 1;
  },
  mount(el, ctx) {
    const p = ctx.puzzle;
    const solution = digits(p.solution);
    return mountEntryBoard(
      el,
      {
        rows: 9,
        cols: 9,
        label: 'Sudoku grid',
        editable: (i) => p.givens[i] === '0',
        given: (i) => Number(p.givens[i]),
        solution,
        conflicts,
        isSolved,
        peers: (i) => PEERS[i],
        position: (i) => `Row ${Math.floor(i / 9) + 1}, column ${(i % 9) + 1}`,
        cellClass: (i) => {
          const r = Math.floor(i / 9);
          const c = i % 9;
          return `${c % 3 === 2 && c < 8 ? 'edge-r' : ''} ${r % 3 === 2 && r < 8 ? 'edge-b' : ''} ${boxOf(i) % 2 ? 'box-alt' : ''}`;
        },
      },
      ctx,
    );
  },
};
