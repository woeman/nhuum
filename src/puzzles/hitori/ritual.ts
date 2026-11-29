// The Redaction (Hitori), an experimental fifth ritual: shown only in the lab
// (?lab, see src/puzzles/registry.ts). Every cell already holds a figure; the
// player strikes figures out (a redaction bar, as in the archive's ▒▒▒) until
// none is read twice in a row or column, with struck cells never side by side
// and the standing cells all joined.
//
// It mounts its own board, like the Conduit: there is nothing to write, only
// cells to strike or keep.

import type { NumeralMode } from '../../core/storage.ts';
import { numeral } from '../../glyphs/numerals.ts';
import { clear, h } from '../../ui/dom.ts';
import { ICON_UNDO } from '../entry-board.ts';
import type { BoardContext, BoardController, PuzzleBase, Ritual } from '../types.ts';
import { conflicts, figures, geometry, isSolved, type HitoriShape } from './solver.ts';

export interface HitoriPuzzle extends PuzzleBase, HitoriShape {
  /** '1' struck, '0' standing. Loaded after the first screen (src/puzzles/banks.ts). */
  solution: string;
  passes?: number;
}

/** Per cell: 0 open, 1 struck, 2 kept (a mark for the player only). */
export const OPEN = 0;
export const STRUCK = 1;
export const KEPT = 2;

export interface RedactionState {
  marks: number[];
  /** Cells set by a hint. */
  revealed: number[];
  history: number[][];
}

const ICON_KEEP = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="7.5" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>';
const ICON_CLEAR = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>';

/** Twins of a figure still unstruck, counted per row and column: how much is left to redact. */
export function repeatsLeft(p: HitoriShape, marks: readonly number[]): number {
  const v = figures(p);
  let left = 0;
  for (const line of geometry(p.n).lines) {
    const count = new Map<number, number>();
    for (const i of line) if (marks[i] !== STRUCK) count.set(v[i], (count.get(v[i]) ?? 0) + 1);
    for (const k of count.values()) left += k - 1;
  }
  return left;
}

export const redaction: Ritual<HitoriPuzzle, RedactionState> = {
  id: 'redaction',
  name: 'The Redaction',
  standard: 'Hitori',
  summary: 'Each figure may be read once. Strike out the rest.',
  rules: [
    'Strike out cells until no figure appears twice in any row or column.',
    'Struck cells never touch side by side. Corners may meet.',
    'Every cell left standing stays joined to the rest, in one piece.',
    'There is exactly one answer, and it can be reached without guessing.',
  ],
  controls: [
    'Tap a cell to strike it. Tap again to mark it kept, and once more to clear it.',
    'Keep turns taps into kept marks. A kept mark is a note for you: anything not struck stands.',
    'Keyboard: arrows move, Space cycles, X strikes, K keeps, Backspace clears, Ctrl+Z undoes.',
  ],
  icon: 'ritual-order',
  puzzles: [] as HitoriPuzzle[],
  initialState: (p) => ({ marks: new Array(p.n * p.n).fill(OPEN), revealed: [], history: [] }),
  restoreState(p, saved) {
    const s = saved as Partial<RedactionState> | null;
    const N = p.n * p.n;
    if (!s || !Array.isArray(s.marks) || s.marks.length !== N) return null;
    const marks = s.marks.map((m) => (m === STRUCK || m === KEPT ? m : OPEN));
    const revealed = Array.isArray(s.revealed) ? s.revealed.filter((i) => Number.isInteger(i) && i >= 0 && i < N) : [];
    const history = Array.isArray(s.history) ? s.history.filter((x) => Array.isArray(x) && x.length === N).slice(-100) : [];
    return { marks, revealed, history };
  },
  isSolved: (p, s) => isSolved(p, s.marks.map((m) => m === STRUCK)),
  progress(p, s) {
    const marked = s.marks.filter((m) => m !== OPEN).length;
    return Math.min(1, marked / (p.n * p.n));
  },
  mount(el, ctx) {
    return mountRedaction(el, ctx.puzzle, ctx);
  },
};

function mountRedaction(el: HTMLElement, p: HitoriPuzzle, ctx: BoardContext<HitoriPuzzle, RedactionState>): BoardController {
  const n = p.n;
  const N = n * n;
  const v = figures(p);
  let st = ctx.state;
  let mode: NumeralMode = ctx.numerals;
  let showConflicts = ctx.showConflicts;
  let keepMode = false;
  let solved = isSolved(p, st.marks.map((m) => m === STRUCK));
  let cursor = 0;

  const root = h('div', { class: 'redaction' });
  const info = h('div', { class: 'board-info' });
  const board = h('div', { class: `board board--redaction board--n${n}`, role: 'grid', 'aria-label': 'Hitori grid', style: `--rows:${n};--cols:${n}` });
  const cells: HTMLElement[] = [];
  for (let r = 0; r < n; r++) {
    const row = h('div', { class: 'board__row', role: 'row' });
    for (let c = 0; c < n; c++) {
      const i = r * n + c;
      const fig = h('span', { class: 'redact__fig' });
      fig.append(numeral(v[i], mode, { variant: 'board' }));
      // The bar is drawn per cell with a slight, fixed wobble so a struck row reads as ink, not a fill.
      const bar = h('span', { class: 'redact__bar', 'aria-hidden': 'true', style: `--tilt:${(((i * 37) % 7) - 3) * 0.35}deg;--inset:${6 + ((i * 53) % 5)}%` });
      const cell = h('button', { class: 'cell cell--redact', type: 'button', role: 'gridcell', 'data-i': i, tabindex: -1 }, fig, bar);
      cells.push(cell);
      row.append(cell);
    }
    board.append(row);
  }

  const tools = h('div', { class: 'tools', role: 'group', 'aria-label': 'Tools' });
  const undoBtn = h('button', { class: 'tool', type: 'button', onclick: () => undo() }, h('span', { class: 'tool__icon', html: ICON_UNDO }), h('span', {}, 'Undo'));
  const keepBtn = h(
    'button',
    { class: 'tool', type: 'button', 'aria-pressed': 'false', onclick: () => setKeep(!keepMode) },
    h('span', { class: 'tool__icon', html: ICON_KEEP }),
    h('span', {}, 'Keep'),
  );
  const clearBtn = h('button', { class: 'tool', type: 'button', onclick: () => clearAll() }, h('span', { class: 'tool__icon', html: ICON_CLEAR }), h('span', {}, 'Clear'));
  tools.append(undoBtn, keepBtn, clearBtn);
  root.append(info, board, tools);
  clear(el);
  el.append(root);

  const STATE_WORD = ['open', 'struck', 'kept'];
  function draw() {
    const bad = showConflicts && !solved ? conflicts(p, st.marks) : new Set<number>();
    for (let i = 0; i < N; i++) {
      const cell = cells[i];
      const m = st.marks[i];
      cell.classList.toggle('cell--struck', m === STRUCK);
      cell.classList.toggle('cell--kept', m === KEPT);
      cell.classList.toggle('cell--conflict', bad.has(i));
      cell.classList.toggle('cell--revealed', st.revealed.includes(i));
      cell.classList.toggle('cell--cursor', i === cursor);
      cell.tabIndex = i === cursor ? 0 : -1;
      cell.setAttribute(
        'aria-label',
        `Row ${Math.floor(i / n) + 1}, column ${(i % n) + 1}, ${v[i]}, ${STATE_WORD[m]}${bad.has(i) ? ', conflicts' : ''}${st.revealed.includes(i) ? ', revealed' : ''}`,
      );
    }
    board.classList.toggle('board--solved', solved);
    board.classList.toggle('board--keeping', keepMode);
    clear(info);
    if (solved) info.append(h('span', {}, 'Nothing is read twice.'));
    else {
      const left = repeatsLeft(p, st.marks);
      const msg = h('span', {}, left ? 'Read twice: ' : 'Nothing is read twice');
      if (left) msg.append(numeral(left, mode));
      if (!left) msg.append(h('span', { class: 'warn' }, bad.size ? ' · but a rule is broken' : ' · but something is wrong'));
      info.append(msg);
    }
    undoBtn.disabled = !st.history.length || solved;
    clearBtn.disabled = solved || st.marks.every((m) => m === OPEN);
    keepBtn.disabled = solved;
  }

  function setKeep(on: boolean) {
    keepMode = on;
    keepBtn.classList.toggle('tool--on', on);
    keepBtn.setAttribute('aria-pressed', String(on));
    ctx.onFeedback('select');
    draw();
  }

  function commit(next: number[]) {
    if (solved) return;
    st.history.push(st.marks.slice());
    if (st.history.length > 100) st.history.shift();
    st.marks = next;
    if (isSolved(p, next.map((m) => m === STRUCK))) {
      solved = true;
      draw();
      ctx.onChange(st);
      ctx.onSolved(st);
      return;
    }
    draw();
    ctx.onChange(st);
  }

  /** Set one cell's mark. */
  function mark(i: number, m: number) {
    if (solved || st.marks[i] === m) return;
    const next = st.marks.slice();
    next[i] = m;
    // A hint's answer stays put until the player changes it themselves.
    st.revealed = st.revealed.filter((j) => j !== i);
    commit(next);
    ctx.onFeedback(m === STRUCK ? 'place' : m === KEPT ? 'note' : 'erase');
    ctx.announce(`${v[i]} ${STATE_WORD[m]}`);
  }

  /** A tap: strike → kept → open, or (Keep on) kept ↔ open. */
  function cycle(i: number) {
    if (solved) return;
    cursor = i;
    const m = st.marks[i];
    if (keepMode) mark(i, m === KEPT ? OPEN : KEPT);
    else mark(i, m === OPEN ? STRUCK : m === STRUCK ? KEPT : OPEN);
  }

  function undo() {
    if (solved) return;
    const prev = st.history.pop();
    if (!prev) return;
    st.marks = prev;
    draw();
    ctx.onChange(st);
    ctx.onFeedback('erase');
  }

  function clearAll() {
    if (solved || st.marks.every((m) => m === OPEN)) return;
    st.revealed = [];
    commit(new Array(N).fill(OPEN));
    ctx.onFeedback('erase');
  }

  // ---- pointer: a tap marks. A drag from a cell just marked kept carries kept marks over open cells
  // (strikes never spread: two struck cells side by side are never right), and a drag from a kept
  // cell just cleared clears the other kept cells it crosses.
  let painting = -1;
  let from = -1;
  let downCell = -1;
  const cellAt = (x: number, y: number): number => {
    const rect = board.getBoundingClientRect();
    const c = Math.floor(((x - rect.left) / rect.width) * n);
    const r = Math.floor(((y - rect.top) / rect.height) * n);
    if (r < 0 || c < 0 || r >= n || c >= n) return -1;
    return r * n + c;
  };
  board.addEventListener('pointerdown', (e) => {
    if (solved) return;
    const i = cellAt(e.clientX, e.clientY);
    if (i < 0) return;
    e.preventDefault();
    board.setPointerCapture(e.pointerId);
    downCell = i;
    from = st.marks[i];
    cycle(i);
    painting = st.marks[i];
  });
  board.addEventListener('pointermove', (e) => {
    if (painting < 0 || solved) return;
    const i = cellAt(e.clientX, e.clientY);
    if (i < 0 || i === downCell) return;
    if (painting === KEPT && st.marks[i] === OPEN) {
      cursor = i;
      mark(i, KEPT);
    } else if (painting === OPEN && from === KEPT && st.marks[i] === KEPT) {
      cursor = i;
      mark(i, OPEN);
    }
  });
  const endDrag = () => {
    painting = -1;
    from = -1;
    downCell = -1;
  };
  board.addEventListener('pointerup', endDrag);
  board.addEventListener('pointercancel', endDrag);
  board.addEventListener('click', (e) => {
    // Keyboard "click" (Enter on a focused cell) acts like a tap.
    if ((e as PointerEvent).pointerType) return;
    const target = (e.target as HTMLElement).closest('[data-i]') as HTMLElement | null;
    if (target) cycle(Number(target.dataset.i));
  });

  const onKey = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
    if (document.querySelector('.sheet[open], dialog[open]')) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      undo();
      return;
    }
    const r = Math.floor(cursor / n);
    const c = cursor % n;
    const moves: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    if (e.key in moves) {
      e.preventDefault();
      const [dr, dc] = moves[e.key];
      const nr = Math.min(n - 1, Math.max(0, r + dr));
      const nc = Math.min(n - 1, Math.max(0, c + dc));
      cursor = nr * n + nc;
      draw();
      cells[cursor].focus({ preventScroll: true });
      ctx.onFeedback('select');
      return;
    }
    const k = e.key.toLowerCase();
    if (k === ' ' && document.activeElement?.closest('.board--redaction')) {
      e.preventDefault();
      cycle(cursor);
    } else if (k === 'x') mark(cursor, st.marks[cursor] === STRUCK ? OPEN : STRUCK);
    else if (k === 'k' || k === 'o') mark(cursor, st.marks[cursor] === KEPT ? OPEN : KEPT);
    else if (k === 'backspace' || k === 'delete') {
      e.preventDefault();
      mark(cursor, OPEN);
    }
  };
  window.addEventListener('keydown', onKey);
  draw();

  return {
    destroy: () => window.removeEventListener('keydown', onKey),
    undo,
    canUndo: () => st.history.length > 0,
    hint() {
      if (solved || typeof p.solution !== 'string') return false;
      const want = (i: number) => (p.solution[i] === '1' ? STRUCK : KEPT);
      // A wrong mark first (a strike that should stand, or a keep that should go), else the first open cell
      // that has a twin to settle; lone figures last, since they are plain to see.
      const wrong = (i: number) => st.marks[i] !== OPEN && (st.marks[i] === STRUCK) !== (p.solution[i] === '1');
      let target = -1;
      for (let i = 0; i < N && target < 0; i++) if (wrong(i)) target = i;
      for (let i = 0; i < N && target < 0; i++) if (st.marks[i] === OPEN && p.solution[i] === '1') target = i;
      for (let i = 0; i < N && target < 0; i++) if (st.marks[i] === OPEN) target = i;
      if (target < 0) return false;
      const fixing = wrong(target);
      const next = st.marks.slice();
      next[target] = want(target);
      st.revealed = [...st.revealed.filter((j) => j !== target), target];
      cursor = target;
      commit(next);
      ctx.announce(fixing ? 'One mark was wrong. It has been set right.' : next[target] === STRUCK ? 'One figure struck.' : 'One figure kept.');
      return true;
    },
    restart() {
      solved = false;
      st.marks = new Array(N).fill(OPEN);
      st.history = [];
      st.revealed = [];
      draw();
      ctx.onChange(st);
    },
    setNumerals(m) {
      mode = m;
      cells.forEach((cell, i) => cell.querySelector('.redact__fig')!.replaceChildren(numeral(v[i], mode, { variant: 'board' })));
      draw();
    },
    setConflicts(on) {
      showConflicts = on;
      draw();
    },
  };
}
