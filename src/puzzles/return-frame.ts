// A snapshot of visible marks, never a copy of a bank solution.
import type { EntryState } from './entry-board.ts';
import type { ConduitState, ConduitPuzzle } from './conduit/ritual.ts';
import type { KakuroPuzzle } from './kakuro/ritual.ts';
import type { PuzzleBase } from './types.ts';

export interface ReturnMove {
  kind: 'resume' | 'place' | 'erase' | 'undo' | 'step' | 'retract' | 'hint' | 'restart' | 'note';
  /** Zero-based row-major cell, or -1 when no move is being animated. */
  i: number;
}

export interface ReturnFrame extends ReturnMove {
  key: string;
  ritual: string;
  rows: number;
  cols: number;
  /** Ordered occupied cells excluding fixed clues, or the current Conduit path. */
  cells: number[];
  values: number[];
  givens: number[];
  across?: Record<number, number>;
  down?: Record<number, number>;
}

/** Replacing a digit moves its cell to the tail. Undo inserts it at the old
 * position, without reviving cells erased in later steps or moving hints. */
export function movePlacement(order: number[], i: number, value: number, at = order.length): number {
  const old = order.indexOf(i);
  if (old >= 0) order.splice(old, 1);
  if (value) order.splice(at, 0, i);
  return old;
}

/** Old saves only recorded undo operations. Retain their recoverable suffix in
 * chronological order and put any older cells before it in reading order. */
export function restoreOrder(state: EntryState, editable: (i: number) => boolean): number[] {
  const { values, history, order } = state;
  const saved = Array.isArray(order) ? order : history.map((turn) => turn?.[0]?.[0]);
  const seen = new Set<number>();
  for (let k = saved.length - 1; k >= 0; k--) {
    const i = saved[k];
    if (Number.isInteger(i) && i >= 0 && i < values.length && values[i] && editable(i)) seen.add(i);
  }
  const earlier: number[] = [];
  values.forEach((value, i) => {
    if (value && editable(i) && !seen.has(i)) earlier.push(i);
  });
  return earlier.concat([...seen].reverse());
}

export function returnFrame(key: string, ritual: string, puzzle: PuzzleBase, state: EntryState | ConduitState, move?: ReturnMove): ReturnFrame {
  if ('path' in state) {
    const { rows, cols, checkpoints } = puzzle as ConduitPuzzle;
    const values = Array.from({ length: rows * cols }, (_, i) => checkpoints[i] ?? 0);
    return { key, ritual, rows, cols, values, givens: values.slice(), cells: state.path.slice(),
      ...(move ?? { kind: 'resume' as const, i: state.path.at(-1) ?? -1 }) };
  }
  const values = state.values.slice();
  const glyphs = (puzzle as { givens?: string }).givens;
  const givens = glyphs ? [...glyphs].map(Number) : values.map(() => 0);
  const size = Math.sqrt(values.length);
  const cells = state.order?.slice() ?? restoreOrder(state, (i) => !givens[i]);
  const base = { key, ritual, cells, values, givens, ...(move ?? { kind: 'resume' as const, i: cells.at(-1) ?? -1 }) };
  if (ritual === 'tribute') {
    const { rows, cols, across, down } = puzzle as KakuroPuzzle;
    return { ...base, rows, cols, across, down };
  }
  return { ...base, rows: size, cols: size };
}
