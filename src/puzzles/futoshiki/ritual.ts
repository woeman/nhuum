// The Precedence (Futoshiki), the fourth ritual (public since Nov 29 2026;
// it began in the lab, see src/puzzles/registry.ts). A Latin square with signs between some
// neighbours; the sign's point always faces the smaller sign.

import bank from '../../content/banks/precedence.json';
import { mountEntryBoard, emptyEntryState, restoreEntryState, type EntryState } from '../entry-board.ts';
import type { PuzzleBase, Ritual } from '../types.ts';
import { conflicts, isSolved, peersOf, type FutoshikiShape } from './solver.ts';

export interface FutoshikiPuzzle extends PuzzleBase, FutoshikiShape {
  givens: string;
  solution: string;
  clues: number;
  passes: number;
}

const PEERS = new Map<number, number[][]>();
const peers = (n: number) => PEERS.get(n) ?? (PEERS.set(n, peersOf(n)), PEERS.get(n)!);

// A thin chevron, drawn pointing left; rotated for the other three directions.
const CHEVRON = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M8.5 2 L3.5 6 L8.5 10" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square"/></svg>';

function drawSigns(layer: HTMLElement, p: FutoshikiPuzzle) {
  const n = p.n;
  const put = (x: number, y: number, rot: number) => {
    const s = document.createElement('span');
    s.className = 'sign';
    s.style.left = `${x * 100}%`;
    s.style.top = `${y * 100}%`;
    s.style.transform = `translate(-50%, -50%) rotate(${rot}deg)`;
    s.innerHTML = CHEVRON;
    layer.append(s);
  };
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n - 1; c++) {
      const ch = p.across[r * (n - 1) + c];
      if (ch === '<') put((c + 1) / n, (r + 0.5) / n, 0);
      else if (ch === '>') put((c + 1) / n, (r + 0.5) / n, 180);
    }
  for (let r = 0; r < n - 1; r++)
    for (let c = 0; c < n; c++) {
      const ch = p.down[r * n + c];
      // '<': the top is smaller, so the point faces up.
      if (ch === '<') put((c + 0.5) / n, (r + 1) / n, 90);
      else if (ch === '>') put((c + 0.5) / n, (r + 1) / n, -90);
    }
}

export const precedence: Ritual<FutoshikiPuzzle, EntryState> = {
  id: 'precedence',
  name: 'The Precedence',
  standard: 'Futoshiki',
  summary: 'Every sign has its place. Some outrank others.',
  rules: [
    'Fill the grid so every row and every column holds each number once.',
    'A sign between two cells points at the smaller number.',
    'Given numbers are fixed. There is exactly one solution, and it can be reached without guessing.',
  ],
  controls: ['Tap a cell, then a number. Tap the same number again to clear it.', 'Notes toggles pencil marks. Keyboard: digits, arrows, N for notes, Backspace to erase, Ctrl+Z to undo.'],
  icon: 'ritual-order',
  puzzles: bank.puzzles as FutoshikiPuzzle[],
  initialState: (p) => emptyEntryState(p.n * p.n, (i) => Number(p.givens[i])),
  restoreState: (p, saved) => restoreEntryState(p.n * p.n, saved, (i) => Number(p.givens[i]), (i) => p.givens[i] === '0'),
  isSolved: (p, s) => isSolved(p, s.values),
  progress: (p, s) => {
    const open = [...p.givens].filter((c) => c === '0').length;
    const filled = s.values.filter((v, i) => v && p.givens[i] === '0').length;
    return open ? filled / open : 1;
  },
  mount(el, ctx) {
    const p = ctx.puzzle;
    const n = p.n;
    return mountEntryBoard(
      el,
      {
        rows: n,
        cols: n,
        label: 'Futoshiki grid',
        boardClass: `board--futoshiki board--n${n}`,
        digits: n,
        spentAt: n,
        editable: (i) => p.givens[i] === '0',
        given: (i) => Number(p.givens[i]),
        solution: [...p.solution].map(Number),
        conflicts: (v) => conflicts(p, v),
        isSolved: (v) => isSolved(p, v),
        peers: (i) => peers(n)[i],
        position: (i) => `Row ${Math.floor(i / n) + 1}, column ${(i % n) + 1}`,
        overlay: (layer) => drawSigns(layer, p),
      },
      ctx,
    );
  },
};
