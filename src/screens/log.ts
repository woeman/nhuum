// The performance log: Reach (the main tracker), Clearance rank, lifetime
// totals, fluency, the upper ranks' metrics once any is met, covenant history,
// mastery by ritual and difficulty, and every completed puzzle. No rankings
// between cadences.

import type { App } from '../app.ts';
import { describePlan } from '../core/covenant.ts';
import { LOGS } from '../content/archive/index.ts';
import { MOVEMENTS, REACH_STAGES, meets, sealedHint, type LoreRecord } from '../core/progression.ts';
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
  screen.append(
    h('header', { class: 'topbar topbar--plain' }, h('h1', { class: 'page-title' }, 'The Measure of You'), h('a', { class: 'icon-btn', href: '#/settings', 'aria-label': 'Settings', html: ICONS.settings })),
  );

  // Reach: how far it reaches into you. Stages reached keep their line; the next stays unnamed.
  const st = REACH_STAGES[p.stage];
  const next = REACH_STAGES[p.stage + 1];
  const frac = next ? (p.reach - st.at) / (next.at - st.at) : 1;
  const reach = h(
    'section',
    { class: 'panel reach' },
    h('p', { class: 'eyebrow' }, 'Reach'),
    h('h2', { class: 'reach__stage' }, st.name),
    h('p', { class: 'reach__line' }, st.line),
    h(
      'div',
      { class: 'meter', role: 'meter', 'aria-label': 'Reach to the next stage', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.round(frac * 100)) },
      h('span', { style: `width:${Math.round(Math.max(0, Math.min(1, frac)) * 100)}%` }),
    ),
    h('p', { class: 'small' }, next ? `Reach ${p.reach}. Next stage at ${next.at}.` : `Reach ${p.reach}. There is no further stage on record.`),
  );
  if (p.stage > 0)
    reach.append(h('ol', { class: 'reach__stages' }, ...REACH_STAGES.slice(0, p.stage).map((x) => h('li', {}, h('span', { class: 'reach__name' }, x.name), h('span', { class: 'small' }, x.line)))));
  screen.append(reach);

  // The terminal's own log of the one using it: entries unseal as you play and stay.
  const asRec = (l: (typeof LOGS)[number]) => l as unknown as LoreRecord;
  let fresh = false;
  for (const l of LOGS) {
    if (!app.save.unlocked[l.id] && meets(asRec(l), p, app.save.flags)) {
      app.save.unlocked[l.id] = app.now;
      fresh = true;
    }
  }
  if (fresh) app.persist();
  const open = LOGS.filter((l) => app.save.unlocked[l.id]).sort((a, b) => app.save.unlocked[b.id] - app.save.unlocked[a.id] || b.id.localeCompare(a.id));
  const sealed = LOGS.filter((l) => !app.save.unlocked[l.id]);
  const tlog = h('section', { class: 'panel tlog' }, h('p', { class: 'eyebrow' }, 'Terminal log'), h('h2', {}, open.length ? `${open.length} ${open.length === 1 ? 'entry' : 'entries'}` : 'Nothing logged yet'));
  const list = h('ul', { class: 'tlog__list' });
  for (const l of open) {
    const unread = !app.save.read[l.id];
    const item = h(
      'details',
      { class: `tlog__item${unread ? ' tlog__item--new' : ''}` },
      h('summary', {}, h('span', { class: 'tlog__no' }, l.id.replace('lg-', 'LOG ')), h('span', { class: 'tlog__title' }, l.title), unread ? h('span', { class: 'dot', 'aria-label': 'unread' }) : ''),
      ...l.body.map((b) => h('p', { class: 'tlog__body' }, b)),
    );
    item.addEventListener('toggle', () => {
      if ((item as HTMLDetailsElement).open && !app.save.read[l.id]) {
        app.save.read[l.id] = app.now;
        app.persist();
        item.classList.remove('tlog__item--new');
        item.querySelector('.dot')?.remove();
      }
    });
    list.append(h('li', {}, item));
  }
  // The next two sealed entries the player can see coming; the rest stay unmentioned.
  const visible = sealed.filter((l) => !['condition', 'behaviour', 'mastery'].includes(l.unlock.type)).slice(0, 2);
  for (const l of visible)
    list.append(h('li', { class: 'tlog__sealed' }, h('span', { class: 'tlog__no' }, 'LOG ▒▒▒'), h('span', { class: 'tlog__title redacted', 'aria-hidden': 'true' }, '██████████'), h('span', { class: 'small' }, sealedHint(asRec(l), p))));
  tlog.append(list);
  if (sealed.length > visible.length) tlog.append(h('p', { class: 'small' }, 'Some entries are sealed by circumstance.'));
  screen.append(tlog);

  // Clearance rank.
  const rank = h('section', { class: 'panel' }, h('h2', {}, 'Clearance'));
  const rdl = h('dl', { class: 'stats stats--grid' });
  const rstat = (k: string, v: string) => rdl.append(h('div', {}, h('dt', {}, k), h('dd', {}, v)));
  rstat('Rank', p.rank.name);
  rstat('Tributes offered', String(p.clearance));
  rstat('Movement', MOVEMENTS[p.movement - 1]?.name ?? '');
  rstat('Next rank', p.rank.nextAt === null ? 'None on record' : `${p.rank.nextAt - p.clearance} more`);
  rank.append(rdl, h('p', { class: 'small' }, p.rank.nextName ? `Next: ${p.rank.nextName}, at ${p.rank.nextAt} tributes.` : 'The ranks end here.'));
  screen.append(rank);

  const totals = h('section', { class: 'panel' }, h('h2', {}, 'Lifetime'));
  const dl = h('dl', { class: 'stats stats--grid' });
  const stat = (k: string, v: string) => dl.append(h('div', {}, h('dt', {}, k), h('dd', {}, v)));
  stat('Practice solves', String(p.replays));
  stat('Without hints', String(p.behaviour['no-hints']));
  stat('Current streak', String(c.streak));
  stat('Best streak', String(c.best));
  stat('Windows kept', String(c.kept));
  // The descent: the deepest layer ever answered (1 until you go deeper).
  stat('Deepest descent', `Layer ${Math.max(1, ...app.save.completions.map((x) => x.depth ?? 1))}`);
  stat('Recoveries', String(c.recoveries));
  totals.append(dl, h('p', { class: 'small' }, `Covenant: ${describePlan(c.plan)}. Streaks count windows of your own chosen rhythm; they are never compared with other rhythms.`));
  screen.append(totals);

  // Fluency: pure-mode tributes. Higher tiers count toward lower ones.
  const flu = h('section', { class: 'panel' }, h('h2', {}, 'Fluency'));
  const fdl = h('dl', { class: 'stats stats--grid stats--three' });
  for (const [k, v] of [
    ['Dual', p.fluency.dual],
    ['Native', p.fluency.native],
    ['Dialect', p.fluency.dialect],
  ] as const)
    fdl.append(h('div', {}, h('dt', {}, k), h('dd', {}, String(v))));
  flu.append(fdl, h('p', { class: 'small' }, 'A tribute counts only if the numerals never changed during the solve. Native counts toward Dual; Dialect toward both.'));
  screen.append(flu);

  // The upper ranks: hidden until any of their metrics has been met once.
  if (app.save.flags['seen:mastery']) {
    const m = p.masteryMetrics;
    const up = h('section', { class: 'panel' }, h('h2', {}, 'Upper ranks'));
    const udl = h('dl', { class: 'stats stats--grid' });
    const ustat = (k: string, v: number) => udl.append(h('div', {}, h('dt', {}, k), h('dd', {}, String(v))));
    ustat('Clean Conduits', m['conduit-clean']);
    ustat('Steady Order run', m['order-steady']);
    ustat('Swift Tributes', m['tribute-swift']);
    ustat('Clean hard tributes', m['hard-clean']);
    up.append(
      udl,
      h('p', { class: 'small' }, 'Kept for the upper ranks. Medium or hard, no hints, no wrong moves; steady means within a quarter of your usual Order time; swift means under six minutes.'),
    );
    screen.append(up);
  }

  const mastery = h('section', { class: 'panel' }, h('h2', {}, 'By ritual'));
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
  const events = c.history
    .filter((e) => e.kind !== 'kept')
    .slice(-20)
    .reverse();
  if (events.length) {
    hist.append(
      h(
        'ul',
        { class: 'events' },
        ...events.map((e) =>
          h(
            'li',
            { class: `event event--${e.kind}` },
            h(
              'span',
              { class: 'event__what' },
              `${EVENT_TEXT[e.kind] ?? e.kind}${e.plan ? `: ${describePlan(e.plan)}` : ''}${e.window ? ` (${e.window})` : ''}${e.arrears ? ` · owed ${e.arrears}` : ''}`,
            ),
            h('span', { class: 'event__when' }, formatDateTime(e.at, tz)),
          ),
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
          const alloc = r.eligible ? (c.allocations[r.sessionId] ?? 'extra') : 'practice';
          const tag = { current: 'tribute', 'catch-up': 'catch-up', extra: 'extra', practice: 'practice' }[alloc];
          return h(
            'li',
            {},
            h('span', { class: 'c__name' }, `${ritual?.name ?? r.ritual} · ${r.puzzleId.startsWith('order-6') ? '6×6 ' : ''}${r.difficulty} ${Number(r.puzzleId.slice(-3))}`),
            h(
              'span',
              { class: 'c__meta' },
              `${formatDateTime(r.at, tz)} · ${fmtDuration(r.elapsedMs)}${r.hints ? ` · ${r.hints} hint${r.hints === 1 ? '' : 's'}` : ''} · ${tag}${r.daily ? ' · daily' : ''}`,
            ),
          );
        }),
      ),
    );
  } else done.append(h('p', { class: 'small' }, 'No tributes yet.'));
  screen.append(done);
  el.append(screen);
  return () => {};
}
