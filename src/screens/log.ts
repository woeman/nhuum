// The performance log: lifetime totals, covenant history, mastery by ritual
// and difficulty, and every completed puzzle. No rankings between cadences.

import type { App } from '../app.ts';
import { describePlan } from '../core/covenant.ts';
import { STAGES } from '../core/progression.ts';
import { formatDateTime } from '../core/time.ts';
import { RITUALS } from '../puzzles/registry.ts';
import { DIFFICULTIES } from '../puzzles/types.ts';
import { ICONS } from '../ui/art.ts';
import { fmtDuration, h } from '../ui/dom.ts';

const EVENT_TEXT: Record<string, string> = {
  enrolled: 'Covenant made',
  kept: 'Kept',
  missed: 'Missed',
  recovered: 'Containment restored',
  lapsed: 'Covenant lapsed',
  paused: 'Paused',
  resumed: 'Resumed',
  closed: 'Covenant closed',
  changed: 'Covenant changed',
};

export function logScreen(app: App, el: HTMLElement): () => void {
  const p = app.progress;
  const c = app.covenant;
  const tz = app.tz;
  const screen = h('div', { class: 'screen log' });
  screen.append(h('header', { class: 'topbar topbar--plain' }, h('h1', { class: 'page-title' }, 'Log'), h('a', { class: 'icon-btn', href: '#/settings', 'aria-label': 'Settings', html: ICONS.settings })));

  const totals = h('section', { class: 'panel' }, h('h2', {}, 'Lifetime'));
  const dl = h('dl', { class: 'stats stats--grid' });
  const stat = (k: string, v: string) => dl.append(h('div', {}, h('dt', {}, k), h('dd', {}, v)));
  stat('Tributes paid', String(p.clearance));
  stat('Practice solves', String(p.replays));
  stat('Native solves', String(p.native));
  stat('Contact', `${STAGES[p.stage].name} (${p.assimilation})`);
  stat('Current streak', String(c.streak));
  stat('Best streak', String(c.best));
  stat('Windows kept', String(c.kept));
  stat('Recoveries', String(c.recoveries));
  totals.append(dl, h('p', { class: 'small' }, `Covenant: ${describePlan(c.plan)}. Streaks count windows of your own chosen rhythm; they are never compared with other rhythms.`));
  screen.append(totals);

  const mastery = h('section', { class: 'panel' }, h('h2', {}, 'Mastery'));
  const table = h('table', { class: 'mastery' });
  table.append(h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Ritual'), ...DIFFICULTIES.map((d) => h('th', { scope: 'col' }, d[0].toUpperCase() + d.slice(1))))));
  const tb = h('tbody');
  for (const r of RITUALS) {
    const row = h('tr', {}, h('th', { scope: 'row' }, h('span', {}, r.name), h('span', { class: 'small' }, r.standard)));
    for (const d of DIFFICULTIES) {
      const m = p.mastery[r.id]?.[d];
      const total = r.puzzles.filter((x) => x.difficulty === d).length;
      row.append(
        h(
          'td',
          {},
          h('span', { class: 'mastery__n' }, `${m?.solved ?? 0}/${total}`),
          m?.bestMs ? h('span', { class: 'small' }, `best ${fmtDuration(m.bestMs)}`) : '',
          m?.solved ? h('span', { class: 'small' }, `${m.noHint} without hints`) : '',
        ),
      );
    }
    tb.append(row);
  }
  table.append(tb);
  mastery.append(h('div', { class: 'table-scroll' }, table));
  screen.append(mastery);

  const hist = h('section', { class: 'panel' }, h('h2', {}, 'Covenant history'));
  const events = c.history.filter((e) => e.kind !== 'kept').slice(-20).reverse();
  if (events.length) {
    hist.append(
      h(
        'ul',
        { class: 'events' },
        ...events.map((e) =>
          h('li', { class: `event event--${e.kind}` }, h('span', { class: 'event__what' }, `${EVENT_TEXT[e.kind] ?? e.kind}${e.plan ? `: ${describePlan(e.plan)}` : ''}${e.window ? ` (${e.window})` : ''}${e.arrears ? ` · owed ${e.arrears}` : ''}`), h('span', { class: 'event__when' }, formatDateTime(e.at, tz))),
        ),
      ),
    );
  } else hist.append(h('p', { class: 'small' }, 'Nothing yet.'));
  screen.append(hist);

  const done = h('section', { class: 'panel' }, h('h2', {}, 'Completed'));
  const recs = [...app.save.completions].reverse().slice(0, 100);
  if (recs.length) {
    done.append(
      h(
        'ul',
        { class: 'completions' },
        ...recs.map((r) => {
          const ritual = RITUALS.find((x) => x.id === r.ritual);
          const alloc = r.eligible ? c.allocations[r.sessionId] ?? 'extra' : 'practice';
          const tag = { current: 'tribute', 'catch-up': 'catch-up', extra: 'extra', practice: 'practice' }[alloc];
          return h(
            'li',
            {},
            h('span', { class: 'c__name' }, `${ritual?.name ?? r.ritual} · ${r.difficulty} ${Number(r.puzzleId.slice(-3))}`),
            h('span', { class: 'c__meta' }, `${formatDateTime(r.at, tz)} · ${fmtDuration(r.elapsedMs)}${r.hints ? ` · ${r.hints} hint${r.hints === 1 ? '' : 's'}` : ''} · ${tag}${r.daily ? ' · daily' : ''}`),
          );
        }),
      ),
    );
  } else done.append(h('p', { class: 'small' }, 'No tributes yet.'));
  screen.append(done);
  el.append(screen);
  return () => {};
}
