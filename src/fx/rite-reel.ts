// The rite reels: a near-wordless, in-world demonstration of each ritual.
// A pale touch (someone else's finger, or yours, it is never said) works a
// tiny board while one short line of the station's voice sits underneath.
// About ten seconds a ritual; the four together run about forty (the lab's
// Redaction adds one more, played only when it is opened).
//
// Everything here is presentation. The numbers are drawn with numeral(), so
// Translated, Dual, Native and Dialect modes all read the way the boards do.
// Adding a ritual means adding one entry to SCENES; an id with no scene is
// skipped, so a new ritual never breaks the reel.

import type { NumeralMode } from '../core/storage.ts';
import { numeral } from '../glyphs/numerals.ts';
import { h } from '../ui/dom.ts';

export interface ReelOptions {
  /** Ritual ids to play, in order. */
  rituals: string[];
  /** Display names by id (e.g. "The Tribute"). */
  names: Record<string, string>;
  mode: NumeralMode;
  reduced: boolean;
  /** Label for the button that ends the reel. */
  doneLabel?: string;
  /** An extra quiet button at the end (e.g. the written rules). */
  extra?: { label: string; onClick: () => void };
}

export interface ReelResult {
  /** True when the player skipped before the end. */
  skipped: boolean;
}

/** A scene builds its board inside the rig and returns its timed beats. */
interface Scene {
  build(ctx: SceneCtx): Beat[];
}
type Beat = [at: number, run: () => void];

interface SceneCtx {
  rig: HTMLElement;
  mode: NumeralMode;
  say(line: string): void;
  touch: Touch;
}

// ---------------------------------------------------------------- the touch

class Touch {
  el = h('div', { class: 'reel__touch', 'aria-hidden': 'true' });
  constructor(private rig: HTMLElement) {
    rig.append(this.el);
  }
  /** Moves to the centre of an element inside the rig. */
  to(target: Element) {
    const r = this.rig.getBoundingClientRect();
    const t = target.getBoundingClientRect();
    this.el.style.transform = `translate(${t.left - r.left + t.width / 2}px, ${t.top - r.top + t.height / 2}px)`;
    this.el.classList.add('is-on');
  }
  tap() {
    this.el.classList.remove('is-tap');
    void this.el.offsetWidth;
    this.el.classList.add('is-tap');
  }
  press(on: boolean) {
    this.el.classList.toggle('is-press', on);
  }
  hide() {
    this.el.classList.remove('is-on', 'is-press');
  }
}

// ---------------------------------------------------------------- helpers

function put(cell: HTMLElement, n: number | null, mode: NumeralMode) {
  cell.replaceChildren();
  if (n !== null) cell.append(numeral(n, mode, { variant: 'board' }));
}

function keypad(values: number[], mode: NumeralMode): { el: HTMLElement; key: (n: number) => HTMLElement } {
  const keys = new Map<number, HTMLElement>();
  const el = h('div', { class: 'reel__keys' });
  for (const v of values) {
    const k = h('span', { class: 'reel__key' }, numeral(v, mode, { variant: 'key' }));
    keys.set(v, k);
    el.append(k);
  }
  return { el, key: (n) => keys.get(n)! };
}

/** Marks a key pressed for a moment, like the real pad. */
function flash(el: HTMLElement, cls = 'is-hit', ms = 260) {
  el.classList.add(cls);
  window.setTimeout(() => el.classList.remove(cls), ms);
}

// ---------------------------------------------------------------- scenes

/** The Tribute (Kakuro): a clue of 4 over two cells. 2 and 2 is refused; 1 and 3 is paid. */
const tribute: Scene = {
  build({ rig, mode, say, touch }) {
    const clue = h('div', { class: 'reel__cell reel__clue' }, h('span', { class: 'clue__slash' }), h('span', { class: 'reel__clue-n' }, numeral(4, mode, { variant: 'clue' })));
    const a = h('div', { class: 'reel__cell' });
    const b = h('div', { class: 'reel__cell' });
    const row = h('div', { class: 'reel__board reel__board--tribute' }, clue, a, b);
    const sum = h('div', { class: 'reel__sum', 'aria-hidden': 'true' });
    const pad = keypad([1, 2, 3, 4, 5, 6, 7, 8, 9], mode);
    rig.append(row, sum, pad.el);
    const enter = (cell: HTMLElement, n: number, t: number): Beat[] => [
      [t, () => touch.to(cell)],
      [t + 320, () => (touch.tap(), cell.classList.add('is-sel'))],
      [t + 620, () => touch.to(pad.key(n))],
      [t + 940, () => (touch.tap(), flash(pad.key(n)), put(cell, n, mode), cell.classList.remove('is-sel'))],
    ];
    return [
      [300, () => say('A sum, owed along its line.')],
      [700, () => clue.classList.add('is-call')],
      [1000, () => a.classList.add('is-run')],
      [1250, () => b.classList.add('is-run')],
      ...enter(a, 2, 1900),
      ...enter(b, 2, 3000),
      [4050, () => (a.classList.add('is-clash'), b.classList.add('is-clash'), say('Never the same one twice.'))],
      [5100, () => (put(a, null, mode), put(b, null, mode), a.classList.remove('is-clash'), b.classList.remove('is-clash'))],
      ...enter(a, 1, 5300),
      ...enter(b, 3, 6400),
      [7450, () => {
        touch.hide();
        sum.replaceChildren(numeral(1, mode), h('span', {}, '+'), numeral(3, mode), h('span', {}, '='), numeral(4, mode));
        sum.classList.add('is-on');
        for (const c of [clue, a, b]) c.classList.add('is-paid');
        say('Paid in full.');
      }],
      [9600, () => {}],
    ];
  },
};

// A valid 6×6 (boxes two rows by three columns).
const ORDER_GRID = [
  [1, 2, 3, 4, 5, 6],
  [4, 5, 6, 1, 2, 3],
  [2, 3, 1, 5, 6, 4],
  [5, 6, 4, 2, 3, 1],
  [3, 1, 2, 6, 4, 5],
  [6, 4, 5, 3, 1, 2],
];

/** The Order (6×6 Sudoku): a row, then a column, then a box, each short of one. */
const order: Scene = {
  build({ rig, mode, say, touch }) {
    const rowT = [1, 4];
    const colT = [4, 1];
    const boxT = [3, 5];
    const given = new Set<string>();
    for (let c = 0; c < 6; c++) given.add(`1,${c}`);
    for (let r = 0; r < 6; r++) given.add(`${r},1`);
    for (let r = 2; r < 4; r++) for (let c = 3; c < 6; c++) given.add(`${r},${c}`);
    for (const k of ['0,0', '0,4', '5,3', '4,4', '5,0', '2,0']) given.add(k);
    for (const [r, c] of [rowT, colT, boxT]) given.delete(`${r},${c}`);
    const cells: HTMLElement[][] = [];
    const board = h('div', { class: 'reel__board reel__board--order' });
    for (let r = 0; r < 6; r++) {
      cells.push([]);
      for (let c = 0; c < 6; c++) {
        const cell = h('div', { class: `reel__cell${c === 2 ? ' is-edge-r' : ''}${r % 2 === 1 && r < 5 ? ' is-edge-b' : ''}` });
        if (given.has(`${r},${c}`)) put(cell, ORDER_GRID[r][c], mode);
        cells[r].push(cell);
        board.append(cell);
      }
    }
    const pad = keypad([1, 2, 3, 4, 5, 6], mode);
    rig.append(board, pad.el);
    const all = cells.flat();
    const clear = () => {
      for (const c of all) c.classList.remove('is-lit', 'is-glow');
      for (const v of [1, 2, 3, 4, 5, 6]) pad.key(v).classList.remove('is-spent');
    };
    const group = (t: number, members: Array<[number, number]>, [tr, tc]: number[], line: string): Beat[] => {
      const n = ORDER_GRID[tr][tc];
      const beats: Beat[] = [
        [t, () => (clear(), say(line), members.forEach(([r, c]) => cells[r][c].classList.add('is-lit')))],
      ];
      members
        .filter(([r, c]) => r !== tr || c !== tc)
        .forEach(([r, c], k) =>
          beats.push([t + 250 + k * 110, () => (cells[r][c].classList.add('is-glow'), pad.key(ORDER_GRID[r][c]).classList.add('is-spent'))]),
        );
      beats.push(
        [t + 1000, () => touch.to(cells[tr][tc])],
        [t + 1300, () => (touch.tap(), cells[tr][tc].classList.add('is-sel'))],
        [t + 1650, () => touch.to(pad.key(n))],
        [t + 1950, () => (touch.tap(), flash(pad.key(n)), put(cells[tr][tc], n, mode), cells[tr][tc].classList.remove('is-sel'), cells[tr][tc].classList.add('is-glow'))],
      );
      return beats;
    };
    const row = Array.from({ length: 6 }, (_, c) => [rowT[0], c] as [number, number]);
    const col = Array.from({ length: 6 }, (_, r) => [r, colT[1]] as [number, number]);
    const box: Array<[number, number]> = [];
    for (let r = 2; r < 4; r++) for (let c = 3; c < 6; c++) box.push([r, c]);
    return [
      ...group(400, row, rowT, 'Once in every row.'),
      ...group(3200, col, colT, 'Once in every column.'),
      ...group(6000, box, boxT, 'Once in every box.'),
      [8500, () => (clear(), touch.hide(), board.classList.add('is-settled'))],
      [9600, () => {}],
    ];
  },
};

/** The Conduit: one line through every chamber, passing the marks in order. A shortcut is refused. */
const conduit: Scene = {
  build({ rig, mode, say, touch }) {
    const N = 3;
    const marks: Record<string, number> = { '0,0': 1, '1,1': 2, '2,2': 3 };
    const board = h('div', { class: 'reel__board reel__board--conduit' });
    const cells: HTMLElement[][] = [];
    for (let r = 0; r < N; r++) {
      cells.push([]);
      for (let c = 0; c < N; c++) {
        const cell = h('div', { class: 'reel__cell' });
        const m = marks[`${r},${c}`];
        if (m) cell.append(h('span', { class: 'reel__mark' }, numeral(m, mode, { variant: 'board' })));
        cells[r].push(cell);
        board.append(cell);
      }
    }
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('class', 'reel__wire');
    svg.setAttribute('viewBox', `0 0 ${N} ${N}`);
    svg.setAttribute('aria-hidden', 'true');
    const line = document.createElementNS(svgNS, 'polyline');
    svg.append(line);
    board.prepend(svg);
    rig.append(board);
    let path: Array<[number, number]> = [];
    const draw = () => {
      line.setAttribute('points', path.map(([r, c]) => `${c + 0.5},${r + 0.5}`).join(' '));
      for (const row of cells) for (const c of row) c.classList.remove('is-on');
      for (const [r, c] of path) cells[r][c].classList.add('is-on');
    };
    const trace = (t: number, route: Array<[number, number]>, step: number): Beat[] => [
      [t, () => (path = [], board.classList.remove('is-bad', 'is-whole'), touch.to(cells[route[0][0]][route[0][1]]))],
      [t + 300, () => (touch.press(true), (path = [route[0]]), draw())],
      ...route.slice(1).map((p, k): Beat => [t + 300 + (k + 1) * step, () => (touch.to(cells[p[0]][p[1]]), path.push(p), draw())]),
    ];
    const wrong: Array<[number, number]> = [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2]];
    const right: Array<[number, number]> = [[0, 0], [0, 1], [0, 2], [1, 2], [1, 1], [1, 0], [2, 0], [2, 1], [2, 2]];
    const wEnd = 900 + 300 + 4 * 300;
    const rStart = wEnd + 1500;
    const rEnd = rStart + 300 + 8 * 340;
    return [
      [300, () => say('Count up. Leave no chamber dark.')],
      ...trace(900, wrong, 300),
      [wEnd + 150, () => (touch.press(false), board.classList.add('is-bad'), say('Not like that.'))],
      [wEnd + 1100, () => ((path = []), draw(), board.classList.remove('is-bad'))],
      ...trace(rStart, right, 340),
      [rEnd + 200, () => (touch.press(false), touch.hide(), board.classList.add('is-whole'), say('Every chamber. In order.'))],
      [rEnd + 2000, () => {}],
    ];
  },
};

// A valid 3×3 for the Precedence. Row 0's first two cells are decided by the
// sign alone: either order is legal by row and column.
const PREC_GRID = [
  [2, 1, 3],
  [3, 2, 1],
  [1, 3, 2],
];
// The same thin chevron the real board draws, pointing left (at the smaller).
const CHEVRON = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M8.5 2 L3.5 6 L8.5 10" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square"/></svg>';

/** The Precedence (Futoshiki): once in every row and column; a sign's point faces the lesser. Defying it is refused. */
const precedence: Scene = {
  build({ rig, mode, say, touch }) {
    const N = 3;
    const given = new Set(['0,2', '1,0', '2,2']);
    const board = h('div', { class: 'reel__board reel__board--precedence' });
    const cells: HTMLElement[][] = [];
    for (let r = 0; r < N; r++) {
      cells.push([]);
      for (let c = 0; c < N; c++) {
        const cell = h('div', { class: 'reel__cell' });
        if (given.has(`${r},${c}`)) put(cell, PREC_GRID[r][c], mode);
        cells[r].push(cell);
        board.append(cell);
      }
    }
    // x, y on the board in cells; rot as on the real board (0 points left).
    const sign = (x: number, y: number, rot: number) => {
      const s = h('span', { class: 'reel__sign', 'aria-hidden': 'true', html: CHEVRON });
      s.style.left = `${(x / N) * 100}%`;
      s.style.top = `${(y / N) * 100}%`;
      s.style.transform = `translate(-50%, -50%) rotate(${rot}deg)`;
      board.append(s);
      return s;
    };
    const key = sign(1, 0.5, 180); // 2 > 1: the point faces right, at the lesser.
    sign(1.5, 2, 90); // 2 above 3: the point faces up.
    sign(1, 2.5, 0); // 1 < 3: the point faces left.
    const pad = keypad([1, 2, 3], mode);
    rig.append(board, pad.el);
    const all = cells.flat();
    const a = cells[0][0];
    const b = cells[0][1];
    const enter = (cell: HTMLElement, n: number, t: number): Beat[] => [
      [t, () => touch.to(cell)],
      [t + 300, () => (touch.tap(), cell.classList.add('is-sel'))],
      [t + 600, () => touch.to(pad.key(n))],
      [t + 900, () => (touch.tap(), flash(pad.key(n)), put(cell, n, mode), cell.classList.remove('is-sel'))],
    ];
    const lit = [cells[1][0], cells[1][1], cells[1][2], cells[0][2], cells[2][2]];
    return [
      // Once in every row and column: row 1 holds a 3, column 2 a 3 and a 2.
      [300, () => (say('Once in every row and column.'), lit.forEach((c) => c.classList.add('is-lit')))],
      [700, () => [cells[1][0], cells[0][2], cells[2][2]].forEach((c) => c.classList.add('is-glow'))],
      [900, () => (pad.key(3).classList.add('is-spent'), pad.key(2).classList.add('is-spent'))],
      ...enter(cells[1][2], 1, 1300),
      [2200, () => cells[1][2].classList.add('is-glow')],
      [3100, () => {
        for (const c of all) c.classList.remove('is-lit', 'is-glow');
        for (const v of [1, 2, 3]) pad.key(v).classList.remove('is-spent');
        key.classList.add('is-call');
        a.classList.add('is-lit');
        b.classList.add('is-lit');
        say('The point faces the lesser.');
      }],
      ...enter(a, 1, 3700),
      ...enter(b, 2, 4800),
      [5800, () => {
        for (const c of [a, b]) c.classList.remove('is-lit');
        for (const c of [a, b, key]) c.classList.add('is-clash');
        say('Never against the sign.');
      }],
      [6800, () => {
        put(a, null, mode);
        put(b, null, mode);
        for (const c of [a, b, key]) c.classList.remove('is-clash');
      }],
      ...enter(a, 2, 6900),
      ...enter(b, 1, 7900),
      [8900, () => {
        touch.hide();
        key.classList.remove('is-call');
        for (const [r, c] of [[1, 1], [2, 0], [2, 1]]) put(cells[r][c], PREC_GRID[r][c], mode);
        for (const c of all) c.classList.remove('is-lit');
        board.classList.add('is-kept');
        say('Every sign kept.');
      }],
      [10600, () => {}],
    ];
  },
};

/**
 * The Redaction (Hitori, lab): a 4×4 grid already full of figures. A twin is
 * struck; a strike beside it is refused; a strike that walls a corner off is
 * refused; the rest is struck and nothing is read twice.
 */
const RED_GRID = [3, 2, 2, 2, 2, 1, 4, 3, 2, 3, 3, 2, 1, 2, 3, 2];
const RED_STRUCK = [1, 3, 8, 10, 15];
const redaction: Scene = {
  build({ rig, mode, say, touch }) {
    const board = h('div', { class: 'reel__board reel__board--redaction' });
    const cells = RED_GRID.map((v, i) => {
      const bar = h('span', { class: 'reel__bar', 'aria-hidden': 'true', style: `--tilt:${(((i * 37) % 7) - 3) * 0.4}deg` });
      const cell = h('div', { class: 'reel__cell' }, numeral(v, mode, { variant: 'board' }), bar);
      board.append(cell);
      return cell;
    });
    rig.append(board);
    const strike = (i: number, t: number): Beat[] => [
      [t, () => touch.to(cells[i])],
      [t + 320, () => (touch.tap(), cells[i].classList.add('is-struck'))],
    ];
    const refuse = (i: number, others: number[], t: number): Beat[] => [
      ...strike(i, t),
      [t + 700, () => [i, ...others].forEach((j) => cells[j].classList.add('is-clash'))],
      [t + 1600, () => [i, ...others].forEach((j) => cells[j].classList.remove('is-clash', 'is-struck'))],
    ];
    const row0 = [1, 2, 3];
    return [
      // Each figure is read once: the top row reads its middle figure three times.
      [300, () => (say('Each figure is read once.'), row0.forEach((i) => cells[i].classList.add('is-lit')))],
      ...strike(1, 900),
      [1500, () => cells[1].classList.remove('is-lit')],
      // Beside a struck cell: refused, then struck one further on.
      [2600, () => say('The struck never touch.')],
      ...refuse(2, [1], 2800),
      ...strike(3, 4600),
      [5100, () => row0.forEach((i) => cells[i].classList.remove('is-lit'))],
      // A strike that would wall the corner in: refused.
      [5900, () => (say('Nothing is walled in.'), cells[0].classList.add('is-lit'))],
      ...refuse(4, [0], 6100),
      [7800, () => cells[0].classList.remove('is-lit')],
      ...strike(8, 8000),
      ...strike(10, 8500),
      ...strike(15, 9000),
      [9800, () => {
        touch.hide();
        for (const i of RED_STRUCK) cells[i].classList.add('is-struck');
        board.classList.add('is-kept');
        say('Nothing read twice.');
      }],
      [11600, () => {}],
    ];
  },
};

export const SCENES: Record<string, Scene> = { tribute, order, conduit, precedence, redaction };

/** Ritual ids that have a reel. */
export const hasReel = (id: string) => id in SCENES;

// ---------------------------------------------------------------- the reel

let active: ((skipped: boolean) => void) | null = null;

/** Ends any reel on screen at once (route changes call this). */
export function closeReel(): void {
  active?.(true);
}

/** Plays the reels over everything. Resolves when the player begins, skips or closes. */
export function playReel(opts: ReelOptions): Promise<ReelResult> {
  const ids = opts.rituals.filter(hasReel);
  return new Promise((resolve) => {
    if (!ids.length) return resolve({ skipped: true });
    const title = h('p', { class: 'reel__title' });
    const rig = h('div', { class: 'reel__rig' });
    const line = h('p', { class: 'reel__line', 'aria-live': 'polite' });
    const ticks = h('div', { class: 'reel__ticks', 'aria-hidden': 'true' }, ...ids.map(() => h('span', { class: 'reel__tick' })));
    const skip = h('button', { class: 'reel__skip', type: 'button' }, 'Skip');
    const end = h('div', { class: 'reel__end', hidden: true });
    const label = ids.length === 1 ? `How ${opts.names[ids[0]] ?? 'this ritual'} works` : 'How the rituals work';
    const root = h(
      'div',
      { class: `reel${opts.reduced ? ' reel--still' : ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': label },
      h('div', { class: 'reel__veil' }),
      h('div', { class: 'reel__grain' }),
      h('div', { class: 'reel__frame' }, h('header', { class: 'reel__head' }, title, ticks), h('div', { class: 'reel__stage' }, rig), line, h('footer', { class: 'reel__foot' }, skip, end)),
    );
    document.body.append(root);
    const prevFocus = document.activeElement as HTMLElement | null;

    let timers: number[] = [];
    let finished = false;
    const stopTimers = () => {
      timers.forEach((t) => clearTimeout(t));
      timers = [];
    };
    const finish = (skipped: boolean, instant = false) => {
      if (finished) return;
      finished = true;
      active = null;
      stopTimers();
      document.removeEventListener('keydown', onKey, true);
      root.classList.add('reel--out');
      const gone = () => {
        root.remove();
        prevFocus?.focus?.();
        resolve({ skipped });
      };
      if (opts.reduced || instant) gone();
      else window.setTimeout(gone, 380);
    };
    active?.(true);
    active = (skipped) => finish(skipped, true);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        finish(end.hidden === true);
      }
    };
    document.addEventListener('keydown', onKey, true);
    skip.addEventListener('click', () => finish(true));

    const say = (t: string) => {
      line.classList.remove('is-on');
      void line.offsetWidth;
      line.textContent = t;
      line.classList.add('is-on');
    };

    const showEnd = () => {
      skip.hidden = true;
      end.hidden = false;
      const again = h('button', { class: 'btn', type: 'button', onclick: () => ((end.hidden = true), (skip.hidden = false), end.replaceChildren(), playFrom(0)) }, 'Again');
      const go = h('button', { class: 'btn btn--primary reel__go', type: 'button', onclick: () => finish(false) }, opts.doneLabel ?? 'Begin');
      end.replaceChildren(again);
      if (opts.extra) {
        const x = opts.extra;
        end.append(h('button', { class: 'btn', type: 'button', onclick: () => (finish(false), x.onClick()) }, x.label));
      }
      end.append(go);
      go.focus();
    };

    const playFrom = (i: number) => {
      stopTimers();
      if (i >= ids.length) return showEnd();
      const id = ids[i];
      ticks.querySelectorAll('.reel__tick').forEach((t, k) => t.classList.toggle('is-on', k <= i));
      title.textContent = opts.names[id] ?? '';
      line.textContent = '';
      line.classList.remove('is-on');
      rig.replaceChildren();
      rig.className = `reel__rig reel__rig--${id}`;
      const touch = new Touch(rig);
      const beats = SCENES[id].build({ rig, mode: opts.mode, say, touch });
      const last = Math.max(...beats.map((b) => b[0]));
      // Wait a frame so the board has a size before the touch measures it.
      requestAnimationFrame(() => {
        if (finished) return;
        for (const [at, run] of beats) timers.push(window.setTimeout(() => !finished && run(), at));
        timers.push(window.setTimeout(() => !finished && playFrom(i + 1), last + 200));
      });
    };
    skip.focus();
    playFrom(0);
  });
}
