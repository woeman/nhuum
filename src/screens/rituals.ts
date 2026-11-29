// The three rituals, each with its rules and its bank of verified puzzles.

import type { App } from '../app.ts';
import { RITUALS } from '../puzzles/registry.ts';
import { DIFFICULTIES, kindLabel, puzzleKey, variantOf, type Difficulty, type PuzzleBase } from '../puzzles/types.ts';
import { ICONS, RITUAL_ART } from '../ui/art.ts';
import { h } from '../ui/dom.ts';
import { numeral } from '../glyphs/numerals.ts';

const DIFF_NOTE: Record<string, Record<Difficulty, string>> = {
  tribute: { easy: '6×6, short runs', medium: '8×8', hard: '9×9, long runs' },
  order: { easy: 'Quick 6×6 (2×3 boxes) or classic 9×9. Singles only.', medium: 'Classic 9×9, fewer givens', hard: 'Classic 9×9, needs pairs or more' },
  conduit: { easy: '5×5 to 6×5', medium: '6×6 to 7×6', hard: '7×7 to 8×7, few marks' },
};

export function ritualsScreen(app: App, el: HTMLElement, focus?: string): () => void {
  const screen = h('div', { class: 'screen rituals' });
  screen.append(h('header', { class: 'topbar topbar--plain' }, h('h1', { class: 'page-title' }, 'Rituals'), h('a', { class: 'icon-btn', href: '#/settings', 'aria-label': 'Settings', html: ICONS.settings })));
  screen.append(h('p', { class: 'lede' }, 'Every puzzle here has been proven to have exactly one solution. Your first answer to each is offered as tribute; answering again is practice.'));
  const remembered = (id: string): Difficulty => {
    try {
      const v = sessionStorage.getItem(`nhuum.diff.${id}`);
      if (v === 'easy' || v === 'medium' || v === 'hard') return v;
    } catch {
      /* ignore */
    }
    return 'easy';
  };

  for (const r of RITUALS) {
    const solvedCount = r.puzzles.filter((p) => app.answered(r, p)).length;
    const card = h('section', { class: 'panel ritual-card', id: `ritual-${r.id}`, 'aria-labelledby': `rh-${r.id}` });
    card.append(
      h(
        'div',
        { class: 'ritual-card__head' },
        h('div', { class: 'ritual-card__art', html: RITUAL_ART[r.id] ?? '' }),
        h('div', {}, h('h2', { id: `rh-${r.id}` }, r.name), h('p', { class: 'sub' }, r.standard), h('p', { class: 'small' }, `${solvedCount} of ${r.puzzles.length} answered`)),
      ),
      h('p', { class: 'ritual-card__summary' }, r.summary),
    );
    const how = h('details', { class: 'how' }, h('summary', {}, 'How to play'));
    how.append(h('ul', {}, ...r.rules.map((t) => h('li', {}, t))), h('ul', { class: 'small' }, ...r.controls.map((t) => h('li', {}, t))));
    card.append(how);

    let diff = remembered(r.id);
    const tabs = h('div', { class: 'seg', role: 'tablist', 'aria-label': `${r.name} difficulty` });
    const grid = h('div', { class: 'puzzle-grid', role: 'list' });
    const note = h('p', { class: 'small seg-note' });
    // Thirty at a time, so the grid stays calm; more on request.
    const PAGE = 30;
    const shown: Record<string, number> = {};
    const draw = () => {
      tabs.querySelectorAll('button').forEach((b) => {
        const on = b.dataset.d === diff;
        b.setAttribute('aria-selected', String(on));
        b.classList.toggle('seg--on', on);
      });
      note.textContent = DIFF_NOTE[r.id]?.[diff] ?? '';
      grid.replaceChildren();
      const inDiff = r.puzzles.filter((p) => p.difficulty === diff);
      // A ritual with more than one board format (the Order) shows each as its own labelled group.
      const groups = new Map<string, PuzzleBase[]>();
      for (const p of inDiff) groups.set(variantOf(r, p), [...(groups.get(variantOf(r, p)) ?? []), p]);
      for (const [variant, all] of groups) {
        const sk = `${diff}:${variant}`;
        if (groups.size > 1) grid.append(h('p', { class: 'puzzle-grid__group', role: 'presentation' }, kindLabel(r, all[0]), h('span', { class: 'small' }, ` · ${all.length}`)));
        // Open far enough to show the first unanswered puzzle.
        const firstOpen = all.findIndex((p) => !app.answered(r, p));
        shown[sk] ??= Math.max(PAGE, Math.ceil((firstOpen + 1) / PAGE) * PAGE);
        const limit = shown[sk];
        all
          .slice(0, limit)
          .forEach((p) => {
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
                'aria-label': `${r.name} ${groups.size > 1 ? `${kindLabel(r, p)} ` : ''}${diff} ${n}${solved ? ', answered' : session ? ', in progress' : ''}`,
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
            h(
              'button',
              { class: 'link puzzle-grid__more', type: 'button', onclick: () => ((shown[sk] = limit + PAGE), draw()) },
              `Show ${Math.min(PAGE, left)} more (${left} unseen)`,
            ),
          );
        }
      }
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
              try {
                sessionStorage.setItem(`nhuum.diff.${r.id}`, d);
              } catch {
                /* ignore */
              }
              draw();
            },
          },
          d[0].toUpperCase() + d.slice(1),
        ),
      );
    }
    const next = app.nextPuzzle(r.id);
    const start = h(
      'button',
      { class: 'btn btn--primary', type: 'button', disabled: !next, onclick: () => next && app.go({ name: 'play', ritual: r.id, puzzle: next.puzzle.id }) },
      next ? 'Next unanswered' : 'All answered',
    );
    card.append(tabs, note, grid, h('div', { class: 'row' }, start));
    draw();
    screen.append(card);
  }
  el.append(screen);
  if (focus) document.getElementById(`ritual-${focus}`)?.scrollIntoView({ block: 'start' });
  return () => {};
}
