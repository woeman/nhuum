// Views here deliberately receive callbacks, never a copy of the puzzle state.
import { h } from '../ui/dom.ts';
import { openSheet } from '../ui/sheet.ts';
import { arrowSvg, backSvg, editionMark } from './common.ts';

const dots = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><circle cx="5" cy="12" r="1.45"/><circle cx="12" cy="12" r="1.45"/><circle cx="19" cy="12" r="1.45"/></svg>';

interface BoardCaption {
  name: string;
  kind: string;
  detail: string;
  number: string;
  timer?: HTMLElement;
  flag?: string;
  actions: HTMLElement;
  /** Offered until this ritual has been solved once. Never opens by itself. */
  lesson?: () => void;
  leave: () => void;
  pause: () => void;
}

export function boardHeading(c: BoardCaption) {
  const info = c.kind.match(/^(Quick|Classic) Sudoku (\d+×\d+)$/);
  const size = info?.[2].replace('×', ' × ');
  const slash = () => h('span', { class: 'ed-spec__slash', 'aria-hidden': 'true' }, '/');
  const index = () => h('span', { class: 'ed-spec__index' }, c.number);
  const row = h('div', { class: 'ed-playing' },
    h('button', { class: 'ed-playing__icon', type: 'button', 'aria-label': 'Leave (progress is saved)', html: backSvg, onclick: c.leave }),
    h('div', { class: 'play__title' },
      h('h1', {}, c.name),
      h('span', { class: 'sr-only' }, c.detail)),
    index(),
    h('button', { class: 'ed-playing__icon', type: 'button', 'aria-label': 'Pause', html: dots, onclick: c.pause }),
  );
  // Expanding the short caption reveals the original hint, legend and rules
  // controls. The visible digit keys and the board keep their full tap area.
  c.actions.id = 'puzzle-actions';
  c.actions.hidden = true;
  const tools = h('button', {
    class: 'ed-spec', type: 'button', 'aria-label': c.detail + '. Puzzle tools, hint and rules',
    'aria-controls': c.actions.id, 'aria-expanded': 'false', title: 'Puzzle tools',
    onclick: () => {
      c.actions.hidden = !c.actions.hidden;
      tools.setAttribute('aria-expanded', String(!c.actions.hidden));
    },
  },
  h('span', { class: 'ed-spec__kind' }, info ? info[1] : c.kind, info && h('span', { class: 'ed-spec__sudoku' }, ' Sudoku')),
  size && slash(), size && h('span', { class: 'ed-spec__size' }, size), slash(), index());
  return h('header', { class: 'play__head' }, row, tools,
    h('div', { class: 'ed-playing__tail' },
      c.flag && h('span', {}, c.flag),
      c.lesson && h('button', { class: 'ed-first-lesson', type: 'button', onclick: c.lesson }, 'How to play'),
      !c.timer && !c.flag && !c.lesson && editionMark(), c.timer));
}

interface PauseActions {
  resume: () => void;
  restart: () => void;
  tutorial: () => void;
  /** What the numerals item does now: 'Plain numbers' or back to the symbols. */
  numerals: { label: string; swap: () => void };
  quit: () => void;
}

export function pauseBoard(opts: PauseActions) {
  const body = h('div', { class: 'ed-pause' });
  // Dismiss the native modal before entering another dialog or demonstration.
  let afterClose: (() => void) | undefined;
  const sheet = openSheet({ title: 'Paused', body, className: 'sheet--pause', noClose: true,
    onClose: () => { opts.resume(); afterClose?.(); } });
  sheet.el.querySelector('.sheet__head')?.append(editionMark());
  const item = (label: string, action?: () => void) =>
    h('button', { type: 'button', class: 'ed-pause__item', onclick: () => {
      if (sheet.el.classList.contains('sheet--closing')) return;
      afterClose = action;
      sheet.close();
    } }, label, !action && h('span', { class: 'ed-pause__arrow', html: arrowSvg }));
  body.append(item('Resume'), item('Restart', opts.restart), item('How to play', opts.tutorial), item(opts.numerals.label, opts.numerals.swap), item('Quit', opts.quit));
  body.querySelector('button')?.focus({ preventScroll: true });
}
