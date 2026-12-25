import type { NumeralMode } from '../../core/storage.ts';
import { numeral } from '../../glyphs/numerals.ts';
import { clear, h } from '../../ui/dom.ts';
import { ICON_UNDO } from '../entry-board.ts';
import type { BoardController, PuzzleBase, Ritual } from '../types.ts';
import { adjacency, cellOfCheckpoint, checkpointCount, isSolved, pathProblems, wallKey, type ConduitGrid } from './solver.ts';

export interface ConduitPuzzle extends PuzzleBase, ConduitGrid {
  solution: number[];
  rating: { checkpoints: number; walls: number; cells: number };
}

export interface ConduitState {
  path: number[];
  history: number[][];
  hinted: number;
}

const SVGNS = 'http://www.w3.org/2000/svg';

export const conduit: Ritual<ConduitPuzzle, ConduitState> = {
  id: 'conduit',
  name: 'The Conduit',
  standard: 'Number path',
  summary: 'One line through every chamber, counting upward. Never cross yourself.',
  rules: [
    'Draw one path starting at 1 that passes through every cell exactly once.',
    'Move up, down, left or right; never diagonally, never through a sealed wall.',
    'Pass the numbered checkpoints in ascending order and finish on the highest.',
  ],
  controls: [
    'Drag from 1, or tap cells one at a time next to the end of the line.',
    'Tap any cell on the line to cut it back there. Drag back over the line to retract.',
    'Keyboard: arrows extend or retract, Backspace steps back, Ctrl+Z undoes.',
  ],
  icon: 'ritual-conduit',
  puzzles: [] as ConduitPuzzle[],
  initialState: () => ({ path: [], history: [], hinted: 0 }),
  restoreState(p, saved) {
    const s = saved as Partial<ConduitState> | null;
    if (!s || !Array.isArray(s.path)) return null;
    const n = p.rows * p.cols;
    const adj = adjacency(p);
    const path: number[] = [];
    // Keep only the valid prefix of a saved path.
    for (const c of s.path) {
      if (!Number.isInteger(c) || c < 0 || c >= n || path.includes(c)) break;
      if (path.length === 0 && p.checkpoints[c] !== 1) break;
      if (path.length && !adj[path[path.length - 1]].includes(c)) break;
      path.push(c);
    }
    return { path, history: Array.isArray(s.history) ? s.history.slice(-100) : [], hinted: Number(s.hinted) || 0 };
  },
  isSolved: (p, s) => isSolved(p, s.path),
  progress: (p, s) => s.path.length / (p.rows * p.cols),
  mount(el, ctx) {
    return mountConduit(el, ctx.puzzle, ctx);
  },
};

function mountConduit(el: HTMLElement, p: ConduitPuzzle, ctx: Parameters<Ritual<ConduitPuzzle, ConduitState>['mount']>[1]): BoardController {
  const n = p.rows * p.cols;
  const adj = adjacency(p);
  const K = checkpointCount(p);
  const endCell = cellOfCheckpoint(p, K);
  const walls = new Set(p.walls.map(([a, b]) => wallKey(a, b)));
  let st = ctx.state;
  let mode: NumeralMode = ctx.numerals;
  let solved = isSolved(p, st.path);
  let cursor = st.path.length ? st.path[st.path.length - 1] : cellOfCheckpoint(p, 1);

  const root = h('div', { class: 'conduit' });
  const info = h('div', { class: 'board-info' });
  const board = h('div', { class: 'board board--conduit', role: 'grid', 'aria-label': 'Conduit grid', style: `--rows:${p.rows};--cols:${p.cols}` });
  const cells: HTMLElement[] = [];
  for (let r = 0; r < p.rows; r++) {
    const row = h('div', { class: 'board__row', role: 'row' });
    for (let c = 0; c < p.cols; c++) {
      const i = r * p.cols + c;
      const cls = ['cell', 'cell--path'];
      if (c < p.cols - 1 && walls.has(wallKey(i, i + 1))) cls.push('wall-r');
      if (r < p.rows - 1 && walls.has(wallKey(i, i + p.cols))) cls.push('wall-b');
      const cell = h('button', { class: cls.join(' '), type: 'button', role: 'gridcell', 'data-i': i, tabindex: -1 });
      cells.push(cell);
      row.append(cell);
    }
    board.append(row);
  }
  const svg = document.createElementNS(SVGNS, 'svg');
  svg.setAttribute('class', 'conduit__line');
  svg.setAttribute('viewBox', `0 0 ${p.cols} ${p.rows}`);
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  const line = document.createElementNS(SVGNS, 'polyline');
  svg.append(line);
  board.append(svg);

  const tools = h('div', { class: 'tools', role: 'group', 'aria-label': 'Tools' });
  const backBtn = h('button', { class: 'tool', type: 'button', onclick: () => retract() }, h('span', { class: 'tool__icon', html: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>' }), h('span', {}, 'Step back'));
  const undoBtn = h('button', { class: 'tool', type: 'button', onclick: () => undo() }, h('span', { class: 'tool__icon', html: ICON_UNDO }), h('span', {}, 'Undo'));
  const clearBtn = h('button', { class: 'tool', type: 'button', onclick: () => setPath([], true) }, h('span', { class: 'tool__icon', html: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>' }), h('span', {}, 'Clear'));
  tools.append(backBtn, undoBtn, clearBtn);
  root.append(info, board, tools);
  clear(el);
  el.append(root);

  const center = (i: number) => `${(i % p.cols) + 0.5},${Math.floor(i / p.cols) + 0.5}`;
  const expected = () => {
    let e = 1;
    for (const c of st.path) if (p.checkpoints[c] === e) e++;
    return e;
  };

  function draw() {
    const onPath = new Map(st.path.map((c, k) => [c, k]));
    const head = st.path[st.path.length - 1];
    const exp = expected();
    for (let i = 0; i < n; i++) {
      const cell = cells[i];
      clear(cell);
      cell.classList.remove('cell--barred');
      const cp = p.checkpoints[i];
      if (cp !== undefined) {
        const mark = h('span', { class: `checkpoint ${cp < exp ? 'checkpoint--passed' : ''} ${cp === exp ? 'checkpoint--next' : ''}` });
        mark.append(numeral(cp, mode, { variant: 'board' }));
        cell.append(mark);
      }
      cell.classList.toggle('cell--visited', onPath.has(i));
      cell.classList.toggle('cell--head', i === head);
      cell.classList.toggle('cell--cursor', i === cursor);
      cell.tabIndex = i === cursor ? 0 : -1;
      const k = onPath.get(i);
      cell.setAttribute(
        'aria-label',
        `Row ${Math.floor(i / p.cols) + 1}, column ${(i % p.cols) + 1}${cp !== undefined ? `, checkpoint ${cp}` : ''}${k !== undefined ? `, step ${k + 1}${i === head ? ', end of line' : ''}` : ', open'}`,
      );
    }
    line.setAttribute('points', st.path.map(center).join(' '));
    board.classList.toggle('board--solved', solved);
    clear(info);
    const left = n - st.path.length;
    const msg = h('span', {}, `${st.path.length} of ${n} chambers · next `);
    if (exp <= K) msg.append(numeral(exp, mode));
    else msg.append('—');
    if (st.path.length === n && !solved) {
      const probs = pathProblems(p, st.path);
      msg.append(h('span', { class: 'warn' }, probs.includes('end') ? ' · the line must end on the highest checkpoint' : ' · the order is wrong'));
    } else if (left === 0 && solved) msg.textContent = 'The conduit holds.';
    else if (st.path[st.path.length - 1] === endCell) msg.append(h('span', { class: 'warn' }, ` · ${left} left dark`));
    info.append(msg);
    undoBtn.disabled = !st.history.length || solved;
    backBtn.disabled = !st.path.length || solved;
    clearBtn.disabled = !st.path.length || solved;
  }

  function setPath(next: number[], record: boolean, hint = false) {
    if (solved) return;
    const shorter = next.length < st.path.length;
    const kind = hint ? 'hint' : shorter ? 'retract' : 'step';
    const i = (shorter ? st.path : next).at(-1) ?? -1;
    if (record) {
      st.history.push(st.path.slice());
      if (st.history.length > 100) st.history.shift();
    }
    st.path = next;
    if (next.length) cursor = next[next.length - 1];
    if (!solved && isSolved(p, st.path)) {
      solved = true;
      draw();
      ctx.onChange(st, { kind, i });
      ctx.onSolved(st);
      return;
    }
    draw();
    ctx.onChange(st, { kind, i });
  }

  /** Can the line step from its end into cell j? */
  function canExtend(j: number): boolean {
    if (solved) return false;
    if (!st.path.length) return p.checkpoints[j] === 1;
    const head = st.path[st.path.length - 1];
    if (head === endCell) return false;
    if (st.path.includes(j) || !adj[head].includes(j)) return false;
    const cp = p.checkpoints[j];
    if (cp !== undefined && cp !== expected()) return false;
    return true;
  }

  /** Running into a wall says so and lights it, and so does a number out of turn. Wordless refusals read as a broken board. */
  function strike(j: number) {
    const head = st.path[st.path.length - 1];
    if (head === undefined || !walls.has(wallKey(head, j))) {
      // A number met too early is a different mistake: do not leave the wall to blame.
      const cp = p.checkpoints[j];
      if (head === undefined || cp === undefined || cp === expected() || st.path.includes(j) || !adj[head].includes(j)) return;
      draw();
      info.append(h('span', { class: 'warn' }, ' · out of order'));
      return;
    }
    const cell = cells[Math.min(head, j)];
    if (cell.classList.contains('cell--barred')) return;
    draw();
    cell.classList.add('cell--barred');
    info.append(h('span', { class: 'warn' }, ' · sealed wall'));
    ctx.announce('A sealed wall.');
  }

  function extend(j: number, record = true): boolean {
    if (!canExtend(j)) return false;
    setPath([...st.path, j], record);
    ctx.onFeedback('step');
    return true;
  }

  function retract() {
    if (!st.path.length) return;
    setPath(st.path.slice(0, -1), true);
    ctx.onFeedback('erase');
  }

  function cutTo(j: number, record = true) {
    const k = st.path.indexOf(j);
    if (k < 0) return;
    setPath(st.path.slice(0, k + 1), record);
  }

  function undo() {
    if (solved) return;
    const prev = st.history.pop();
    if (!prev) return;
    st.path = prev;
    cursor = prev.length ? prev[prev.length - 1] : cellOfCheckpoint(p, 1);
    draw();
    ctx.onChange(st, { kind: 'undo', i: cursor });
  }

  // ---- pointer: drag to draw, tap to step or cut
  let dragging = false;
  let moved = false;
  let downCell = -1;
  const cellAt = (x: number, y: number): number => {
    const rect = board.getBoundingClientRect();
    const c = Math.floor(((x - rect.left) / rect.width) * p.cols);
    const r = Math.floor(((y - rect.top) / rect.height) * p.rows);
    if (r < 0 || c < 0 || r >= p.rows || c >= p.cols) return -1;
    // Ignore the outer quarter of a cell while dragging so diagonal swipes don't skip.
    const cx = ((x - rect.left) / rect.width) * p.cols - c - 0.5;
    const cy = ((y - rect.top) / rect.height) * p.rows - r - 0.5;
    if (dragging && Math.abs(cx) > 0.38 && Math.abs(cy) > 0.38) return -1;
    return r * p.cols + c;
  };
  board.addEventListener('pointerdown', (e) => {
    if (solved) return;
    const i = cellAt(e.clientX, e.clientY);
    if (i < 0) return;
    e.preventDefault();
    board.setPointerCapture(e.pointerId);
    dragging = true;
    moved = false;
    downCell = i;
    cursor = i;
    if (!st.path.length) {
      if (!extend(i)) {
        ctx.onFeedback('invalid');
        ctx.announce('Start the line on checkpoint 1.');
      }
    } else if (st.path.includes(i)) {
      if (i !== st.path[st.path.length - 1]) cutTo(i);
    } else if (!extend(i)) {
      ctx.onFeedback('invalid');
      draw();
      strike(i);
    }
  });
  board.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const i = cellAt(e.clientX, e.clientY);
    if (i < 0 || i === st.path[st.path.length - 1]) return;
    moved = moved || i !== downCell;
    const k = st.path.indexOf(i);
    if (k >= 0 && k === st.path.length - 2) {
      // Dragging back over the line retracts it.
      setPath(st.path.slice(0, -1), false);
      ctx.onFeedback('erase');
    } else if (k < 0) {
      if (!extend(i, false)) strike(i);
    }
  });
  const endDrag = () => {
    dragging = false;
  };
  board.addEventListener('pointerup', endDrag);
  board.addEventListener('pointercancel', endDrag);
  board.addEventListener('click', (e) => {
    // Keyboard "click" (Enter/Space on a focused cell) acts like a tap.
    if ((e as PointerEvent).pointerType) return;
    const target = (e.target as HTMLElement).closest('[data-i]') as HTMLElement | null;
    if (!target) return;
    const i = Number(target.dataset.i);
    if (st.path.includes(i)) cutTo(i);
    else if (!extend(i)) ctx.onFeedback('invalid');
  });

  const onKey = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
    if (document.querySelector('.sheet[open], dialog[open]')) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      undo();
      return;
    }
    const dirs: Record<string, number> = { ArrowUp: -p.cols, ArrowDown: p.cols, ArrowLeft: -1, ArrowRight: 1 };
    if (e.key in dirs) {
      e.preventDefault();
      const head = st.path.length ? st.path[st.path.length - 1] : -1;
      if (head < 0) {
        extend(cellOfCheckpoint(p, 1));
        cells[cursor]?.focus({ preventScroll: true });
        return;
      }
      const d = dirs[e.key];
      const r = Math.floor(head / p.cols);
      const j = head + d;
      if ((d === 1 || d === -1) && Math.floor(j / p.cols) !== r) return;
      if (j < 0 || j >= n) return;
      if (st.path.length >= 2 && st.path[st.path.length - 2] === j) retract();
      else if (!extend(j)) ctx.onFeedback('invalid');
      cells[cursor]?.focus({ preventScroll: true });
    } else if (e.key === 'Backspace') {
      e.preventDefault();
      retract();
    }
  };
  window.addEventListener('keydown', onKey);
  draw();

  return {
    destroy: () => window.removeEventListener('keydown', onKey),
    undo,
    canUndo: () => st.history.length > 0,
    hint() {
      if (solved) return false;
      // Keep the longest prefix that matches the stored solution, then add one step.
      let k = 0;
      while (k < st.path.length && st.path[k] === p.solution[k]) k++;
      const next = p.solution.slice(0, Math.min(p.solution.length, Math.max(k, 0) + 1));
      st.hinted++;
      setPath(next, true, true);
      ctx.announce(k < st.path.length ? 'The line strayed. It has been cut back and extended one step.' : 'One step revealed.');
      return true;
    },
    restart() {
      solved = false;
      st.path = [];
      st.history = [];
      cursor = cellOfCheckpoint(p, 1);
      draw();
      ctx.onChange(st, { kind: 'restart', i: -1 });
    },
    setNumerals(m) {
      mode = m;
      draw();
    },
  };
}
