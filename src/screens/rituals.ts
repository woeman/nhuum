// The rituals, each with its rules and its bank of verified puzzles.

import type { App } from '../app.ts';
import { levelsScreen } from '../edition/levels.ts';
import { shownRituals } from '../puzzles/registry.ts';
import { DIFFICULTIES, kindLabel, puzzleKey, variantOf, type Difficulty } from '../puzzles/types.ts';
import { ICONS, RITUAL_ART } from '../ui/art.ts';
import { withCardArt } from '../ui/surfaces.ts';
import { h } from '../ui/dom.ts';
import { numeral } from '../glyphs/numerals.ts';

const DIFF_NOTE: Record<string, Record<Difficulty, string>> = {
  tribute: { easy: '6×6, short runs', medium: '8×8', hard: '9×9, long runs' },
  order: { easy: 'Quick 6×6 or classic 9×9', medium: 'Classic 9×9, fewer givens', hard: 'Classic 9×9, needs pairs or more' },
  conduit: { easy: '5×5 to 6×5', medium: '6×6 to 7×6', hard: '7×7 to 8×7, few marks' },
  precedence: { easy: '5×5', medium: '6×6', hard: '7×7, few signs' },
  redaction: { easy: '5×5, by sight', medium: '6×6, keep it joined', hard: '7×7, think a step ahead' },
};

/** Notes for a ritual with more than one board size, by ritual:variant then difficulty. */
const SIZE_NOTE: Record<string, Partial<Record<Difficulty, string>>> = {
  'order:quick': { easy: '6×6 grid, 2×3 boxes, digits 1 to 6. A few minutes.' },
  'order:classic': { easy: '9×9 grid, digits 1 to 9. Singles only.', medium: '9×9, fewer givens', hard: '9×9, needs pairs or more' },
};

export function ritualsScreen(app: App, el: HTMLElement, focus?: string): () => void {
  if (app.theme !== 'terminal') return levelsScreen(app, el, focus);
  const screen = h('div', { class: 'screen rituals' });
  screen.append(h('header', { class: 'topbar topbar--plain' }, h('h1', { class: 'page-title' }, 'Rituals'), h('a', { class: 'icon-btn', href: '#/settings', 'aria-label': 'Settings', html: ICONS.settings })));
  screen.append(h('p', { class: 'lede' }, 'One answer each. The first counts as tribute.'));
  const remembered = (id: string): Difficulty => {
    try {
      const v = sessionStorage.getItem(`nhuum.diff.${id}`);
      if (v === 'easy' || v === 'medium' || v === 'hard') return v;
    } catch {
      /* ignore */
    }
    return 'easy';
  };

  for (const r of shownRituals()) {
    const solvedCount = r.puzzles.filter((p) => app.answered(r, p)).length;
    const card = h('section', { class: 'panel ritual-card', id: `ritual-${r.id}`, 'aria-labelledby': `rh-${r.id}` });
    const banner = h('div', { class: 'ritual-card__banner', 'data-ritual': r.id, 'aria-hidden': 'true' });
    if (withCardArt(banner, r.id, 'hero')) card.append(banner);
    card.append(
      h(
        'div',
        { class: 'ritual-card__head' },
        h('div', { class: 'ritual-card__art', html: RITUAL_ART[r.id] ?? '' }),
        h('div', {}, h('h2', { id: `rh-${r.id}` }, r.name), h('p', { class: 'sub' }, r.standard), h('p', { class: 'small' }, `${solvedCount} of ${r.puzzles.length} answered`)),
      ),
      h('p', { class: 'ritual-card__summary' }, r.summary),
    );
    // A ritual with more than one board size (the Order) gets a size switch
    // first, so the two never blur: Quick 6×6 (the default) or Classic 9×9.
    const variants = [...new Set(r.puzzles.map((p) => variantOf(r, p)))];
    const multi = variants.length > 1;
    const store = (k: string, v: string) => {
      try {
        sessionStorage.setItem(k, v);
      } catch {
        /* ignore */
      }
    };
    const recall = (k: string) => {
      try {
        return sessionStorage.getItem(k);
      } catch {
        return null;
      }
    };
    let variant = multi && variants.includes(recall(`nhuum.size.${r.id}`) ?? '') ? recall(`nhuum.size.${r.id}`)! : variants[0];
    const inVariant = () => r.puzzles.filter((p) => variantOf(r, p) === variant);
    const sizeTabs = h('div', { class: 'seg seg--size', role: 'tablist', 'aria-label': `${r.name} board size` });
    if (multi)
      for (const v of variants) {
        const first = r.puzzles.find((p) => variantOf(r, p) === v)!;
        sizeTabs.append(
          h(
            'button',
            { class: 'seg__btn', type: 'button', role: 'tab', 'data-v': v, onclick: () => ((variant = v), store(`nhuum.size.${r.id}`, v), draw()) },
            kindLabel(r, first),
          ),
        );
      }

    // Rules for the chosen size only (each rule line that names a size belongs to that size).
    const how = h('details', { class: 'how' }, h('summary', {}, 'How to play'));
    const rulesList = h('ul', {});
    how.append(rulesList, h('ul', { class: 'small' }, ...r.controls.map((t) => h('li', {}, t))));

    let diff = remembered(r.id);
    const tabs = h('div', { class: 'seg', role: 'tablist', 'aria-label': `${r.name} difficulty` });
    const grid = h('div', { class: 'puzzle-grid', role: 'list' });
    const note = h('p', { class: 'small seg-note' });
    const row = h('div', { class: 'row' });
    // Thirty at a time, so the grid stays calm; more on request.
    const PAGE = 30;
    const shown: Record<string, number> = {};
    const draw = () => {
      const pool = inVariant();
      const diffs = DIFFICULTIES.filter((d) => pool.some((p) => p.difficulty === d));
      if (!diffs.includes(diff)) diff = diffs[0];
      sizeTabs.querySelectorAll('button').forEach((b) => {
        const on = b.dataset.v === variant;
        b.setAttribute('aria-selected', String(on));
        b.classList.toggle('seg--on', on);
      });
      tabs.hidden = diffs.length < 2;
      tabs.querySelectorAll('button').forEach((b) => {
        const on = b.dataset.d === diff;
        b.hidden = !diffs.includes(b.dataset.d as Difficulty);
        b.setAttribute('aria-selected', String(on));
        b.classList.toggle('seg--on', on);
      });
      const sizeWord = /6×6/.test(kindLabel(r, pool[0])) ? 'Quick' : 'Classic';
      rulesList.replaceChildren(...r.rules.filter((t) => !multi || !/^(Quick|Classic) /.test(t) || t.startsWith(sizeWord)).map((t) => h('li', {}, t)));
      note.textContent = (multi ? SIZE_NOTE[`${r.id}:${variant}`]?.[diff] : DIFF_NOTE[r.id]?.[diff]) ?? '';
      grid.replaceChildren();
      const all = pool.filter((p) => p.difficulty === diff);
      const sk = `${variant}:${diff}`;
      // Open far enough to show the first unanswered puzzle.
      const firstOpen = all.findIndex((p) => !app.answered(r, p));
      shown[sk] ??= Math.max(PAGE, Math.ceil((firstOpen + 1) / PAGE) * PAGE);
      const limit = shown[sk];
      all.slice(0, limit).forEach((p) => {
        const k = puzzleKey(r.id, p);
        const solved = app.answered(r, p);
        const session = app.save.sessions[k];
        const n = Number(p.id.slice(-3));
        const b = h(
          'button',
          {
            class: `chip ${solved ? 'chip--solved' : ''} ${session ? 'chip--open' : ''}`,
            type: 'button',
            role: 'listitem',
            'aria-label': `${r.name} ${multi ? `${kindLabel(r, p)} ` : ''}${diff} ${n}${solved ? ', answered' : session ? ', in progress' : ''}`,
            onclick: () => app.go({ name: 'play', ritual: r.id, puzzle: p.id }),
          },
          numeral(n, app.settings.numerals, { variant: 'key' }),
        );
        if (solved) b.append(h('span', { class: 'chip__mark', html: ICONS.check }));
        grid.append(b);
      });
      if (all.length > limit) {
        const left = all.length - limit;
        grid.append(
          h('button', { class: 'link puzzle-grid__more', type: 'button', onclick: () => ((shown[sk] = limit + PAGE), draw()) }, `Show ${Math.min(PAGE, left)} more`),
        );
      }
      // "Next unanswered" stays in the chosen size.
      const next = pool.find((p) => !app.answered(r, p));
      row.replaceChildren(
        h(
          'button',
          { class: 'btn btn--primary', type: 'button', disabled: !next, onclick: () => next && app.go({ name: 'play', ritual: r.id, puzzle: next.id }) },
          next ? (multi ? `Next unanswered ${kindLabel(r, next)}` : 'Next unanswered') : 'All answered',
        ),
      );
    };
    for (const d of DIFFICULTIES) {
      tabs.append(
        h(
          'button',
          {
            class: 'seg__btn',
            type: 'button',
            role: 'tab',
            'data-d': d,
            onclick: () => {
              diff = d;
              store(`nhuum.diff.${r.id}`, d);
              draw();
            },
          },
          d[0].toUpperCase() + d.slice(1),
        ),
      );
    }
    if (multi) card.append(sizeTabs);
    card.append(how, tabs, note, grid, row);
    draw();
    screen.append(card);
  }
  el.append(screen);
  if (focus) document.getElementById(`ritual-${focus}`)?.scrollIntoView({ block: 'start' });
  return () => {};
}
