// Shared engine for digit-entry rituals (Sudoku, Kakuro): selection, keypad,
// notes, erase, undo, hints, keyboard control and conflict marking. Each
// ritual supplies its geometry, its rules and how to draw non-entry cells.

import type { NumeralMode } from '../core/storage.ts';
import { numeral } from '../glyphs/numerals.ts';
import { clear, h } from '../ui/dom.ts';
import type { BoardController } from './types.ts';
import { movePlacement, restoreOrder, type ReturnMove } from './return-frame.ts';

// Previous position in the placement order is needed only for an overwritten
// value. The first three fields remain compatible with older undo histories.
type Change = [cell: number, previousValue: number, previousNotes: number, position?: number];

export interface EntryState {
  values: number[];
  notes: number[];
  /** Cells revealed by a hint (drawn differently, never editable afterwards). */
  revealed: number[];
  history: Change[][];
  order?: number[];
}

export interface EntrySpec {
  rows: number;
  cols: number;
  /** Cells the player can write in. */
  editable: (i: number) => boolean;
  /** Fixed given digits (Sudoku). */
  given: (i: number) => number;
  solution: readonly number[];
  conflicts: (values: readonly number[]) => Set<number>;
  isSolved: (values: readonly number[]) => boolean;
  /** Cells that share a constraint with i (for highlighting and auto-notes). */
  peers: (i: number) => number[];
  /** Draw a non-entry cell (Kakuro clue blocks). */
  drawStatic?: (cell: HTMLElement, i: number, mode: NumeralMode) => void;
  /** Extra classes for a cell (box edges). */
  cellClass?: (i: number) => string;
  /** A line about the selected cell (Kakuro run sums). */
  describe?: (i: number, values: readonly number[], mode: NumeralMode) => Node | null;
  /** Accessible name of a cell's position. */
  position: (i: number) => string;
  label: string;
  boardClass?: string;
  /** Highest digit on the keypad (9 unless the grid is smaller, like the 6×6 Order). */
  digits?: number;
  /** A digit is shown as spent once placed this many times (Sudoku); omit for no limit. */
  spentAt?: number;
  /** Draw something over the grid once, such as Futoshiki's signs (aria-hidden). */
  overlay?: (layer: HTMLElement, mode: NumeralMode) => void;
}

export function emptyEntryState(n: number, givens: (i: number) => number): EntryState {
  return {
    values: [...Array(n)].map((_, i) => givens(i)),
    notes: new Array(n).fill(0),
    revealed: [],
    history: [],
  };
}

export function restoreEntryState(n: number, saved: unknown, given: (i: number) => number, editable: (i: number) => boolean): EntryState | null {
  const s = saved as Partial<EntryState> | null;
  if (!s || !Array.isArray(s.values) || s.values.length !== n || !Array.isArray(s.notes) || s.notes.length !== n) return null;
  const values = s.values.map((v, i) => (given(i) ? given(i) : editable(i) && Number.isInteger(v) && v >= 0 && v <= 9 ? v : 0));
  const notes = s.notes.map((v, i) => (editable(i) && Number.isInteger(v) ? v & 0x3fe : 0));
  const revealed = Array.isArray(s.revealed) ? s.revealed.filter((i) => Number.isInteger(i) && editable(i)) : [];
  const history = Array.isArray(s.history) ? s.history.slice(-200) : [];
  const state = { values, notes, revealed, history, order: s.order };
  state.order = restoreOrder(state, editable);
  return state;
}

export interface EntryCtx {
  state: EntryState;
  numerals: NumeralMode;
  showConflicts: boolean;
  notesMode?: boolean;
  onChange(s: EntryState, move?: ReturnMove): void;
  onSolved(s: EntryState): void;
  onFeedback(kind: 'place' | 'erase' | 'note' | 'invalid' | 'step' | 'select'): void;
  announce(text: string): void;
}

export function mountEntryBoard(el: HTMLElement, spec: EntrySpec, ctx: EntryCtx): BoardController {
  const n = spec.rows * spec.cols;
  const D = spec.digits ?? 9;
  const st = ctx.state;
  const order = (st.order = restoreOrder(st, spec.editable));
  let mode = ctx.numerals;
  let showConflicts = ctx.showConflicts;
  let notesMode = ctx.notesMode ?? false;
  let solved = false;
  let selected = [...Array(n).keys()].find((i) => spec.editable(i) && !st.values[i]) ?? [...Array(n).keys()].find((i) => spec.editable(i)) ?? 0;

  const root = h('div', { class: 'entry' });
  const info = h('div', { class: 'board-info', 'aria-live': 'polite' });
  const board = h('div', {
    class: `board board--entry ${spec.boardClass ?? ''}`,
    role: 'grid',
    'aria-label': spec.label,
    style: `--rows:${spec.rows};--cols:${spec.cols}`,
  });
  const cells: HTMLElement[] = [];
  for (let r = 0; r < spec.rows; r++) {
    const row = h('div', { class: 'board__row', role: 'row' });
    for (let c = 0; c < spec.cols; c++) {
      const i = r * spec.cols + c;
      const editable = spec.editable(i);
      const cell = h(editable ? 'button' : 'div', {
        class: `cell ${editable ? 'cell--entry' : 'cell--static'} ${spec.given(i) ? 'cell--given' : ''} ${spec.cellClass?.(i) ?? ''}`,
        role: 'gridcell',
        'data-i': i,
        tabindex: editable ? -1 : undefined,
        type: editable ? 'button' : undefined,
      });
      if (editable) {
        cell.addEventListener('click', () => select(i, true));
      }
      cells.push(cell);
      row.append(cell);
    }
    board.append(row);
  }

  if (spec.overlay) {
    const layer = h('div', { class: 'board__overlay', 'aria-hidden': 'true' });
    spec.overlay(layer, mode);
    board.append(layer);
  }
  const keypad = h('div', { class: 'keypad', role: 'group', 'aria-label': 'Digits', style: `--keys:${D}` });
  const keys: HTMLButtonElement[] = [];
  for (let d = 1; d <= D; d++) {
    const b = h('button', { class: 'key', type: 'button', 'data-d': d, onclick: () => input(d) });
    keys.push(b);
    keypad.append(b);
  }
  const original = document.documentElement.dataset.theme === 'terminal';
  const tools = h('div', { class: 'tools', role: 'group', 'aria-label': 'Tools' });
  const notesBtn = h('button', { class: 'tool', type: 'button', 'aria-pressed': 'false', onclick: () => toggleNotes() }, h('span', { class: 'tool__icon', html: original ? ICON_NOTES : PENCIL }), h('span', {}, 'Notes'));
  const eraseBtn = h('button', { class: 'tool', type: 'button', onclick: () => erase() }, h('span', { class: 'tool__icon', html: original ? ICON_ERASE : ERASER }), h('span', {}, 'Erase'));
  const undoBtn = h('button', { class: 'tool', type: 'button', onclick: () => undo() }, h('span', { class: 'tool__icon', html: original ? ICON_UNDO : UNDO }), h('span', {}, 'Undo'));
  if (original) tools.append(notesBtn, eraseBtn, undoBtn);
  else tools.append(undoBtn, notesBtn, eraseBtn);
  root.append(info, board, tools, keypad);
  clear(el);
  el.append(root);

  function drawKeys() {
    const counts = new Array(10).fill(0);
    for (let i = 0; i < n; i++) if (spec.editable(i) || spec.given(i)) counts[st.values[i]]++;
    // A digit is "spent" in Sudoku once every row holds it; Kakuro has no such limit.
    const limit = spec.spentAt ?? Infinity;
    keys.forEach((b, k) => {
      const d = k + 1;
      clear(b);
      b.append(numeral(d, mode, { variant: 'key' }));
      const spent = counts[d] >= limit;
      b.classList.toggle('key--spent', spent);
      b.setAttribute('aria-label', `${notesMode ? 'Note' : 'Place'} ${d}${spent ? ', all placed' : ''}`);
    });
    notesBtn.setAttribute('aria-pressed', String(notesMode));
    notesBtn.classList.toggle('tool--on', notesMode);
    undoBtn.disabled = !st.history.length || solved;
  }

  function drawCell(i: number, bad: Set<number>) {
    const cell = cells[i];
    if (!spec.editable(i)) {
      if (spec.given(i)) {
        clear(cell);
        cell.append(numeral(spec.given(i), mode, { variant: 'board' }));
        cell.setAttribute('aria-label', `${spec.position(i)}, given ${spec.given(i)}`);
      } else if (spec.drawStatic) {
        clear(cell);
        spec.drawStatic(cell, i, mode);
      }
      cell.classList.toggle('cell--conflict', showConflicts && bad.has(i));
      return;
    }
    clear(cell);
    const v = st.values[i];
    const revealed = st.revealed.includes(i);
    if (v) cell.append(numeral(v, mode, { variant: 'board' }));
    else if (st.notes[i]) {
      const grid = h('span', { class: `notes${D <= 6 ? ' notes--six' : ''}`, 'aria-hidden': 'true' });
      for (let d = 1; d <= D; d++) {
        const slot = h('span', { class: 'note' });
        if (st.notes[i] & (1 << d)) slot.append(numeral(d, mode === 'native' || mode === 'dialect' ? mode : 'translated', { variant: 'inline' }));
        grid.append(slot);
      }
      cell.append(grid);
    }
    const conflict = showConflicts && bad.has(i);
    cell.classList.toggle('cell--conflict', conflict);
    cell.classList.toggle('cell--revealed', revealed);
    cell.classList.toggle('cell--filled', !!v);
    const noteList = [...Array(D)].map((_, k) => k + 1).filter((d) => st.notes[i] & (1 << d));
    cell.setAttribute(
      'aria-label',
      `${spec.position(i)}, ${v ? v : noteList.length ? `notes ${noteList.join(' ')}` : 'empty'}${conflict ? ', conflicts' : ''}${revealed ? ', revealed' : ''}`,
    );
  }

  function draw() {
    const bad = spec.conflicts(st.values);
    const selV = st.values[selected];
    const peers = new Set(spec.peers(selected));
    for (let i = 0; i < n; i++) {
      drawCell(i, bad);
      const cell = cells[i];
      cell.classList.toggle('cell--selected', i === selected);
      cell.classList.toggle('cell--peer', peers.has(i));
      cell.classList.toggle('cell--same', !!selV && st.values[i] === selV && i !== selected);
      if (spec.editable(i)) cell.tabIndex = i === selected ? 0 : -1;
      cell.setAttribute('aria-selected', String(i === selected));
    }
    clear(info);
    const d = spec.describe?.(selected, st.values, mode);
    if (d) info.append(d);
    drawKeys();
  }

  function select(i: number, focus = false) {
    if (i < 0 || i >= n) return;
    selected = i;
    draw();
    if (focus) cells[i].focus({ preventScroll: true });
    ctx.onFeedback('select');
  }

  function commit(changes: Change[], kind: 'note' | 'place' | 'erase' | 'hint') {
    if (!changes.length) return;
    // Only the target's value changes. The other edits clear peer notes.
    const [i, previous] = changes[0];
    if (st.values[i] !== previous) {
      const pos = movePlacement(order, i, st.values[i]);
      if (pos >= 0) changes[0][3] = pos;
    }
    if (kind !== 'hint') {
      st.history.push(changes);
      if (st.history.length > 200) st.history.shift();
    }
    draw();
    ctx.onChange(st, { kind, i });
    if (!solved && spec.isSolved(st.values)) {
      solved = true;
      draw();
      ctx.onSolved(st);
    }
  }

  function setCell(i: number, value: number, notes: number, changes: Change[]) {
    if (st.values[i] === value && st.notes[i] === notes) return;
    changes.push([i, st.values[i], st.notes[i]]);
    st.values[i] = value;
    st.notes[i] = notes;
  }

  function locked(i: number) {
    return solved || !spec.editable(i) || st.revealed.includes(i);
  }

  function input(d: number) {
    if (locked(selected)) {
      ctx.onFeedback('invalid');
      return;
    }
    const changes: Change[] = [];
    if (notesMode) {
      if (st.values[selected]) return;
      setCell(selected, 0, st.notes[selected] ^ (1 << d), changes);
      ctx.onFeedback('note');
    } else {
      const next = st.values[selected] === d ? 0 : d;
      setCell(selected, next, 0, changes);
      // Placing a digit clears it from the notes of every cell it constrains.
      if (next) for (const p of spec.peers(selected)) if (spec.editable(p) && st.notes[p] & (1 << d)) setCell(p, st.values[p], st.notes[p] & ~(1 << d), changes);
      ctx.onFeedback(next ? 'place' : 'erase');
      ctx.announce(next ? `${spec.position(selected)}: ${next}` : `${spec.position(selected)} cleared`);
    }
    commit(changes, notesMode ? 'note' : st.values[selected] ? 'place' : 'erase');
  }

  function erase() {
    if (locked(selected)) return;
    const changes: Change[] = [];
    setCell(selected, 0, 0, changes);
    ctx.onFeedback('erase');
    commit(changes, 'erase');
  }

  function toggleNotes() {
    notesMode = !notesMode;
    drawKeys();
    ctx.announce(notesMode ? 'Notes on' : 'Notes off');
  }

  function undo() {
    if (solved) return;
    const last = st.history.pop();
    if (!last) return;
    for (let k = last.length - 1; k >= 0; k--) {
      const [i, v, nn, pos] = last[k];
      if (st.revealed.includes(i)) continue;
      if (st.values[i] !== v) movePlacement(order, i, v, pos ?? 0);
      st.values[i] = v;
      st.notes[i] = nn;
    }
    draw();
    ctx.onChange(st, { kind: 'undo', i: last[0]?.[0] ?? -1 });
    ctx.onFeedback('erase');
  }

  function hint(): boolean {
    if (solved) return false;
    const wrong = (i: number) => spec.editable(i) && st.values[i] !== spec.solution[i];
    let target = wrong(selected) && !st.revealed.includes(selected) ? selected : -1;
    if (target < 0) {
      // The open cell with the fewest possibilities is the most useful one to reveal.
      let best = Infinity;
      for (let i = 0; i < n; i++) {
        if (!wrong(i) || st.revealed.includes(i)) continue;
        const used = new Set(spec.peers(i).map((p) => st.values[p]));
        const options = D - [...used].filter((x) => x).length;
        if (options < best) {
          best = options;
          target = i;
        }
      }
    }
    if (target < 0) return false;
    const changes: Change[] = [];
    setCell(target, spec.solution[target], 0, changes);
    st.revealed.push(target);
    selected = target;
    ctx.announce(`Revealed ${spec.position(target)}: ${spec.solution[target]}`);
    commit(changes, 'hint');
    return true;
  }

  function restart() {
    for (let i = 0; i < n; i++) {
      if (!spec.editable(i)) continue;
      st.values[i] = 0;
      st.notes[i] = 0;
    }
    st.revealed = [];
    st.history = [];
    order.length = 0;
    solved = false;
    draw();
    ctx.onChange(st, { kind: 'restart', i: -1 });
  }

  function move(dr: number, dc: number) {
    let r = Math.floor(selected / spec.cols);
    let c = selected % spec.cols;
    for (let k = 0; k < Math.max(spec.rows, spec.cols); k++) {
      r = (r + dr + spec.rows) % spec.rows;
      c = (c + dc + spec.cols) % spec.cols;
      const i = r * spec.cols + c;
      if (spec.editable(i)) return select(i, true);
    }
  }

  const onKey = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement) return;
    if (document.querySelector('.sheet[open], dialog[open]')) return;
    const k = e.key;
    if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'z') {
      e.preventDefault();
      undo();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^[1-9]$/.test(k)) {
      e.preventDefault();
      if (Number(k) <= D) input(Number(k));
      else ctx.onFeedback('invalid');
    } else if (k === 'Backspace' || k === 'Delete' || k === '0') {
      e.preventDefault();
      erase();
    } else if (k === 'n' || k === 'N') {
      e.preventDefault();
      toggleNotes();
    } else if (k === 'ArrowUp') {
      e.preventDefault();
      move(-1, 0);
    } else if (k === 'ArrowDown') {
      e.preventDefault();
      move(1, 0);
    } else if (k === 'ArrowLeft') {
      e.preventDefault();
      move(0, -1);
    } else if (k === 'ArrowRight') {
      e.preventDefault();
      move(0, 1);
    }
  };
  window.addEventListener('keydown', onKey);
  solved = spec.isSolved(st.values);
  draw();

  return {
    destroy: () => window.removeEventListener('keydown', onKey),
    undo,
    canUndo: () => st.history.length > 0,
    hint,
    restart,
    setNumerals: (m) => {
      mode = m;
      draw();
    },
    setConflicts: (on) => {
      showConflicts = on;
      draw();
    },
  };
}

export const ICON_NOTES = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z M13.5 6.5l4 4" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>';
export const ICON_ERASE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 20h11 M5 15l9-9 5 5-6 6H9z M10 10l5 5" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>';
export const ICON_UNDO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 7H4v-5 M4 7a8.5 8.5 0 1 1-1 7" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>';


const toolIcon = (path: string) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
const UNDO = toolIcon('M7 3 2 8l5 5M2 8h13a6 6 0 1 1 0 12H7');
const PENCIL = toolIcon('m3 21 1-5L17 3l4 4L8 20zM14 6l4 4');
const ERASER = toolIcon('M7.5 20 2 14.5 13.5 3l7 7L10.5 20ZM8 8.5l7 7M8 20h14');
