// The solvable board and its controller stay on the play screen. Only the
// cells the player actually finished are copied into the read-only review.
import type { App } from '../app.ts';
import type { CompletionRecord } from '../core/storage.ts';
import { numeral } from '../glyphs/numerals.ts';
import { ritualById } from '../puzzles/registry.ts';
import { fmtDuration, h } from '../ui/dom.ts';
import { showRite } from '../ui/first-rite.ts';
import { openSheet } from '../ui/sheet.ts';
import { arrowSvg, editionHeader } from './common.ts';

const two = (n: number) => String(n).padStart(2, '0');

function action(label: string, button = h('button', { type: 'button' }), kind = '') {
  button.className = 'ed-primary';
  const arrow = h('span', { html: arrowSvg });
  button.replaceChildren(h('span', {}, label), kind ? h('span', { class: 'ed-primary__kind' }, kind) : '', arrow.firstElementChild!);
  return button;
}

function reviewBoard(grid: HTMLElement) {
  const copy = grid.cloneNode(true) as HTMLElement;
  copy.inert = true;
  for (const cell of copy.querySelectorAll('.cell')) {
    cell.classList.remove('cell--selected', 'cell--peer', 'cell--same', 'cell--cursor');
    cell.removeAttribute('aria-selected');
  }
  return h('div', { class: 'play ed-play ed-review', role: 'img', 'aria-label': 'Completed puzzle' }, copy);
}

function heading(label: string, index: string, kind: string) {
  return h('div', { class: 'ed-lesson-heading' },
    h('div', { class: 'ed-lesson-meta' }, h('span', {}, label), h('span', {}, index)),
    h('div', { class: 'ed-lesson-title', role: 'heading', 'aria-level': '2' }, kind));
}

export function finishPage(app: App, record: CompletionRecord, grid: HTMLElement, moves: number,
  details: HTMLElement, dialog: HTMLDialogElement, next?: HTMLButtonElement, found?: HTMLElement) {
  const ritual = ritualById(record.ritual);
  if (!ritual) return;
  const size = grid.style.getPropertyValue('--cols') + ' × ' + grid.style.getPropertyValue('--rows');
  const label = record.ritual === 'order' ? (size === '6 × 6' ? 'Quick' : 'Classic') : record.difficulty;
  const index = two(Number(record.puzzleId.slice(-3)));
  const header = editionHeader(ritual.name, '#/rituals', 'stats');
  // Back returns to wherever this puzzle was opened from, as it does on the board.
  header.querySelector('a')!.addEventListener('click', (e) => {
    if (history.length < 2) return;
    e.preventDefault();
    history.back();
  });
  const chapter = heading(label + '    /    ' + size, index, 'Puzzle solved');
  // A best time belongs to the same board version, including any repeat plays.
  const best = app.save.completions.reduce((ms, c) => c.key === record.key ? Math.min(ms, c.elapsedMs) : ms, record.elapsedMs);
  const times = h('dl', { class: 'ed-measures' });
  for (const [name, value] of [
    ['Time', fmtDuration(record.elapsedMs).padStart(5, '0')], ['Moves', String(moves)], ['Best time', fmtDuration(best).padStart(5, '0')],
  ]) times.append(h('div', {}, h('dt', {}, name), h('dd', { class: value.length > 5 ? 'long-time' : undefined }, value)));

  // Keep the original next-puzzle action. The descent, live seal, recovered
  // records and full allocation details remain on the same scroll surface.
  const forward = next ? action('Next', next, next.dataset.kind) : action('Rituals');
  if (!next) forward.addEventListener('click', () => app.go({ name: 'rituals' }, true));
  const page = h('section', { class: 'ed-ending', tabindex: -1, 'aria-label': 'Puzzle solved' }, header, chapter, reviewBoard(grid), times, found, forward);
  // What the solve recovered is the reason to solve the next one: keep it in the first view.
  if (found) page.classList.add('ed-ending--found');
  details.before(page);
  dialog.classList.add('ed-full');
  page.focus({ preventScroll: true });
  dialog.scrollTop = 0;
}

const lessons = [
  { title: 'Rows', rule: 'Each sign appears once per row.', target: 5 },
  { title: 'Columns', rule: 'Each sign appears once per column.', target: 13 },
  { title: 'Boxes', rule: 'Each sign appears once per box.', target: 15 },
];

// A tiny valid Order grid. Each tap reveals the marks required for the
// following example. The animated demonstration remains available on request.
function example(app: App, step: number) {
  const grid = h('div', { class: 'ed-mini', role: 'img' });
  const values = [1, 0, 3, 0, 3, 4, 1, 2, 0, 1, 0, 3, 4, 0, 2, 0];
  if (step >= 1) { values[1] = 2; values[13] = 3; }
  if (step >= 2) { values[10] = 4; values[15] = 1; }
  const target = lessons[step].target;
  grid.setAttribute('aria-label', `4 by 4. Row ${Math.floor(target / 4) + 1}, column ${target % 4 + 1}, highlighted ${values[target]}.`);
  values.forEach((v, i) => grid.append(h('span', { class: i === target ? 'ed-mini-hint' : '' },
    v ? numeral(v, app.settings.numerals, { variant: 'board' }) : null)));
  return grid;
}

export function openTutorial(app: App, id: string, rules: () => void): Promise<unknown> {
  if (id !== 'order') {
    return showRite(app, [id], { doneLabel: 'Back to puzzle', extra: { label: 'Rules', onClick: rules } });
  }
  return new Promise<void>((resolve) => {
    let step = 0;
    const header = editionHeader('How to play');
    const back = header.querySelector('a')!;
    back.setAttribute('aria-label', 'Back');
    const page = h('div', { class: 'ed-lesson', tabindex: -1 });
    const sheet = openSheet({ title: 'How to play', body: page, className: 'ed-full', noClose: true });
    // Keep the timer paused through an optional animated demonstration.
    let replay = false;
    const route = app.route;
    sheet.el.addEventListener('close', () => {
      if (!replay || app.route !== route) return resolve();
      void showRite(app, [id], { doneLabel: 'Back to puzzle', extra: { label: 'Rules', onClick: rules } })
        .then(() => resolve(), () => resolve());
    }, { once: true });
    const dots = h('div', { class: 'ed-steps', 'aria-label': 'Lesson steps' });
    const update = (n: number) => {
      step = n;
      const item = lessons[n];
      const title = heading('The Order', two(n + 1) + (app.theme === 'swiss' ? '  /  ' : '   of   ') + '03', item.title);
      title.setAttribute('aria-live', 'polite');
      const last = n === lessons.length - 1;
      const button = action(last ? 'Done' : 'Next');
      button.addEventListener('click', () => last ? sheet.close() : update(n + 1));
      dots.replaceChildren(...lessons.map((l, i) => h('button', {
        type: 'button', 'aria-label': l.title, 'aria-current': i === n ? 'step' : undefined,
        onclick: () => update(i),
      })));
      page.replaceChildren(header, title, example(app, n), h('div', { class: 'ed-rule' }, item.rule), dots, button);
      if (last) page.append(h('nav', { class: 'ed-lesson-links', 'aria-label': 'More help' },
        h('button', { type: 'button', onclick: () => { replay = true; sheet.close(); } }, 'Watch it done'),
        h('button', { type: 'button', onclick: () => { sheet.close(); rules(); } }, 'Rules')));
      if (n) button.focus({ preventScroll: true });
    };
    back.addEventListener('click', (e) => {
      e.preventDefault();
      if (step > 0) update(step - 1);
      else sheet.close();
    });
    update(0);
    page.focus({ preventScroll: true });
  });
}
