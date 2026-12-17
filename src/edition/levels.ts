// The index and the four presentations of a bank share the game's routes,
// puzzle IDs, session state and rule text with the original Terminal.
import type { App } from '../app.ts';
import { numeral } from '../glyphs/numerals.ts';
import { shownRituals } from '../puzzles/registry.ts';
import { DIFFICULTIES, kindLabel, puzzleKey, variantOf, type Difficulty, type PuzzleBase, type Ritual } from '../puzzles/types.ts';
import { h } from '../ui/dom.ts';
import { ICONS, RITUAL_ART } from '../ui/art.ts';
import { openSheet } from '../ui/sheet.ts';
import { withCardArt } from '../ui/surfaces.ts';
import { arrowSvg, editionHeader } from './common.ts';

type Bank = Ritual<any, any>;
const pages = { swiss: 30, ink: 20, glass: 16, archive: 6 };
const label = (n: number) => String(n).padStart(2, '0');
const sequence = (p: PuzzleBase) => Number(p.id.slice(-3));

function read(key: string) {
  try { return sessionStorage.getItem(key); } catch { return null; }
}
function remember(key: string, value: string) {
  try { sessionStorage.setItem(key, value); } catch { /* private browsing */ }
}

function index(app: App, banks: Bank[]) {
  const screen = h('div', { class: 'screen level-index' }, editionHeader('Rituals', '#/terminal', 'settings'));
  const list = h('div', { class: 'level-index__list' });
  for (const r of banks) {
    const count = r.puzzles.filter((p: PuzzleBase) => app.answered(r, p)).length;
    const banner = h('span', { class: 'ritual-card__banner', 'data-ritual': r.id, 'aria-hidden': 'true' });
    if (!withCardArt(banner, r.id, 'square')) banner.innerHTML = RITUAL_ART[r.id] ?? '';
    const open = h('a', { class: 'level-index__link', href: '#/rituals/' + r.id },
      banner,
      h('span', { class: 'level-index__copy' }, h('span', { class: 'level-index__name' }, r.name),
        h('span', { class: 'level-index__kind' }, r.standard, '  ·  ', count, ' / ', r.puzzles.length)),
      h('span', { class: 'level-index__arrow', html: arrowSvg, 'aria-hidden': 'true' }),
    );
    // Leave the index uncluttered while keeping next-unanswered and help for
    // every format, including the experimental bank, one tap away.
    const how = () => {
      const body = h('div', { class: 'level-rules' }, h('p', {}, r.summary),
        h('ul', {}, ...r.rules.map(text => h('li', {}, text))),
        h('ul', {}, ...r.controls.map(text => h('li', {}, text))));
      const variants = [...new Set(r.puzzles.map((p: PuzzleBase) => variantOf(r, p)))];
      for (const v of variants) {
        const pool = r.puzzles.filter((p: PuzzleBase) => variantOf(r, p) === v);
        const next = pool.find((p: PuzzleBase) => !app.answered(r, p));
        const kind = variants.length > 1 ? ' ' + kindLabel(r, pool[0]) : '';
        body.append(h('button', { class: 'btn btn--wide', type: 'button', disabled: !next,
          onclick: () => next && app.go({ name: 'play', ritual: r.id, puzzle: next.id }) },
        (next ? 'Next unanswered' : 'All answered') + kind));
      }
      openSheet({ title: r.name, body });
    };
    list.append(h('section', { class: 'ritual-card', id: 'ritual-' + r.id }, open,
      h('button', { class: 'level-index__info', type: 'button', 'aria-label': 'How to play ' + r.name, onclick: how, html: ICONS.help })));
  }
  screen.append(list);
  return screen;
}

/** Only the public clues are drawn. In particular the archive never needs
 * to fetch or inspect the solutions to render its miniature boards. */
function miniature(p: PuzzleBase & {
  n?: number; size?: number; rows?: number; cols?: number; givens?: string;
  layout?: string; checkpoints?: Record<number, number>; grid?: string;
}) {
  const cols = p.cols ?? p.n ?? p.size ?? 9;
  const rows = p.rows ?? cols;
  const map = h('span', { class: 'level__map', 'aria-hidden': 'true' });
  map.style.gridTemplateColumns = 'repeat(' + cols + ',1fr)';
  for (let i = 0; i < cols * rows; i++) {
    const on = p.givens ? p.givens[i] !== '0' : p.layout ? p.layout[i] === '#' :
      p.checkpoints ? p.checkpoints[i] != null : Number(p.grid?.[i]) % 2;
    map.append(h('i', { class: on ? 'on' : '' }));
  }
  return map;
}

function picker(app: App, bank: Bank) {
  const look = app.theme;
  const limit = look === 'terminal' ? 30 : pages[look];
  const puzzles: PuzzleBase[] = bank.puzzles;
  const variants = [...new Set(puzzles.map(p => variantOf(bank, p)))];
  const sizeKey = 'nhuum.size.' + bank.id;
  const difficultyKey = 'nhuum.diff.' + bank.id;
  const recent = (pool: PuzzleBase[]) => {
    const time = (p: PuzzleBase) => app.save.sessions[puzzleKey(bank.id, p)]?.updatedAt ?? -1;
    return pool.filter(p => time(p) >= 0).sort((a, b) => time(b) - time(a))[0];
  };
  const last = recent(puzzles);
  const savedSize = read(sizeKey);
  const savedDifficulty = read(difficultyKey);
  let size = variants.find(v => v === savedSize) ?? (last ? variantOf(bank, last) : variants[0]);
  let difficulty = DIFFICULTIES.find(d => d === savedDifficulty) ?? last?.difficulty ?? 'easy';
  const screen = h('div', { class: 'screen levels', 'data-ritual': bank.id }, editionHeader('Rituals', '#/rituals', 'settings'));
  const title = h('div', { class: 'levels__title', role: 'heading', 'aria-level': '2' }, bank.name);
  const controls = h('div', { class: 'levels__controls' });
  const grid = h('div', { class: 'levels__grid', role: 'group', 'aria-label': bank.name + ' puzzles' });
  const pager = h('nav', { class: 'levels__pager', 'aria-label': 'Puzzle pages' });
  const range = h('span', { class: 'levels__range', 'aria-live': 'polite', 'aria-atomic': 'true' });
  const previous = h('button', { class: 'levels__previous', 'aria-label': 'Previous page', type: 'button', html: ICONS.back });
  const more = h('button', { class: 'levels__next', 'aria-label': 'Next page', type: 'button', html: ICONS.back });
  pager.append(previous, range, more);
  screen.append(title, controls, grid, pager);

  const choice = (name: string, values: string[], value: string, text: (v: string) => string, select: (v: string) => void) => {
    const row = h('div', { class: 'levels__choice', role: 'group', 'aria-label': name });
    for (const v of values) {
      const b = h('button', { type: 'button', 'aria-pressed': String(value === v), onclick: () => {
        if (v === value) return;
        select(v);
        redraw();
        const group = [...controls.children].find(g => g.getAttribute('aria-label') === name);
        group?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
      } }, text(v));
      row.append(b);
    }
    return row;
  };

  const redraw = () => {
    const pool = puzzles.filter(p => variantOf(bank, p) === size);
    const diffs = DIFFICULTIES.filter(d => pool.some(p => p.difficulty === d));
    const activeDiff = diffs.includes(difficulty) ? difficulty : diffs[0];
    controls.replaceChildren();
    if (variants.length > 1) {
      controls.append(choice('Board size', variants, size, v => {
        const example = puzzles.find(p => variantOf(bank, p) === v)!;
        return kindLabel(bank, example).replace(' Sudoku ', '  ').replace('×', ' × ');
      }, v => { size = v; remember(sizeKey, size); }));
    }
    if (diffs.length > 1) {
      controls.append(choice('Difficulty', diffs, activeDiff, v => v[0].toUpperCase() + v.slice(1),
        v => { difficulty = v as Difficulty; remember(difficultyKey, v); }));
    }
    screen.classList.toggle('levels--two', controls.childElementCount > 1);
    const all = pool.filter(p => p.difficulty === activeDiff);
    const current = recent(all) ?? all.find(p => !app.answered(bank, p));
    const at = current ? all.indexOf(current) : 0;
    // Archive centres the continuation among its six rows; a short first
    // page keeps every earlier puzzle available and navigation reversible.
    const start = look === 'archive' ? Math.max(0, Math.min(at - 3, all.length - limit)) : at - at % limit;
    const first = start % limit;
    let offset = start;
    const drawPage = () => {
      const stop = Math.min(all.length, offset === 0 && first ? first : offset + limit);
      previous.disabled = offset === 0;
      more.disabled = stop === all.length;
      range.textContent = label(offset + 1) + ' – ' + label(stop) + '    /    ' + all.length;
      const items = all.slice(offset, stop).map(p => {
        const n = sequence(p);
        const done = app.answered(bank, p);
        const saved = !!app.save.sessions[puzzleKey(bank.id, p)];
        const on = p === current;
        const mode = app.settings.numerals;
        const text = mode === 'native' || mode === 'dialect' ? numeral(n, mode) : label(n);
        const b = h('button', { type: 'button', class: 'level' + (done ? ' is-solved' : '') + (saved ? ' is-open' : ''),
          'aria-current': on ? 'step' : undefined,
          'aria-label': [bank.name, kindLabel(bank, p), activeDiff, n, done ? 'answered' : saved ? 'in progress' : ''].join(' ').trim(),
          onclick: () => app.go({ name: 'play', ritual: bank.id, puzzle: p.id }) },
        h('span', { class: 'level__number', 'data-digits': label(n).length }, text));
        if (look === 'archive') {
          b.append(h('span', { class: 'level__glyph', 'aria-hidden': 'true' }, numeral(n, mode === 'dialect' ? mode : 'native')),
            miniature(p));
          if (on) b.append(h('span', { class: 'level__action' }, 'Continue'));
        }
        if (on || done || saved || look === 'archive') {
          b.append(h('span', { class: 'level__mark', 'aria-hidden': 'true',
            html: on || saved ? arrowSvg : done ? ICONS.check : ICONS.back }));
        }
        return b;
      });
      grid.replaceChildren(...items);
      previous.onclick = () => { offset = Math.max(0, offset - limit); drawPage(); };
      more.onclick = () => { offset = stop; drawPage(); };
    };
    drawPage();
  };
  redraw();
  return screen;
}

export function levelsScreen(app: App, el: HTMLElement, focus?: string) {
  const banks = shownRituals();
  const selected = banks.find(r => r.id === focus);
  if (!selected) {
    el.append(index(app, banks));
    return () => {};
  }
  el.append(picker(app, selected));
  // In Automatic, the system may change from Ink's twenty cells to Archive's
  // six rows while this route is open. Rebuild the bank along with the skin.
  const preference = app.settings.theme === 'auto' && typeof matchMedia === 'function'
    ? matchMedia('(prefers-color-scheme: dark)') : undefined;
  const redraw = () => el.replaceChildren(picker(app, selected));
  preference?.addEventListener?.('change', redraw);
  return () => preference?.removeEventListener?.('change', redraw);
}
