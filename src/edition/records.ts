import type { App } from '../app.ts';
import type { CompletionRecord } from '../core/storage.ts';
import { addDays, dateKey, weekday } from '../core/time.ts';
import { h } from '../ui/dom.ts';
import { backSvg, editionHeader } from './common.ts';

// Native disclosure keeps the whole heading tappable and the content in place
// when the user returns from a picker or a sheet.
export function recordSection(title: string, ...children: HTMLElement[]) {
  return h('details', { class: 'record-section' },
    h('summary', {}, title, h('span', { 'aria-hidden': 'true', html: backSvg })),
    ...children);
}

// Count one completion per puzzle. Practice and lab puzzles don't change the
// calendar. The streak here is consecutive local play days, distinct from the
// Covenant's "windows kept" streak (which may be weekly).
export function playDays(records: readonly CompletionRecord[], today: string, zone: string) {
  const days = new Set<string>();
  const quick = new Set<string>();
  const classic = new Set<string>();
  for (const r of records) {
    if (!r.eligible || r.lab || !Number.isFinite(new Date(r.at).getTime())) continue;
    days.add(dateKey(r.at, zone));
    if (r.ritual === 'order') (r.puzzleId.startsWith('order-6') ? quick : classic).add(r.key);
  }
  let streak = 0;
  for (let day = days.has(today) ? today : addDays(today, -1); days.has(day); day = addDays(day, -1)) streak++;
  return { days, streak, quick: quick.size, classic: classic.size };
}

function calendar(today: string, days: Set<string>) {
  let month = today.slice(0, 7) + '-01';
  const label = h('span', { class: 'month-label', 'aria-live': 'polite' });
  const dates = h('div', { class: 'month-dates' });
  const fmt = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const draw = () => {
    label.textContent = fmt.format(new Date(month + 'T00:00:00Z'));
    dates.replaceChildren();
    const offset = weekday(month);
    for (let i = 0; i < offset; i++) dates.append(h('span', { 'aria-hidden': 'true' }));
    for (let i = 0; i < 31; i++) {
      const date = addDays(month, i);
      if (!date.startsWith(month.slice(0, 7))) break;
      dates.append(h('time', {
        class: 'month-day' + (days.has(date) ? ' has-solve' : '') + (date > today ? ' later' : ''),
        datetime: date, 'aria-current': date === today ? 'date' : undefined,
        'aria-label': (i + 1) + ' ' + label.textContent + (days.has(date) ? ', solved' : ''),
      }, h('span', {}, i + 1)));
    }
    while (dates.childElementCount % 7) dates.append(h('span', { 'aria-hidden': 'true' }));
  };
  const shift = (delta: number) => {
    month = addDays(month, delta < 0 ? -1 : 31).slice(0, 7) + '-01';
    draw();
  };
  const arrow = (direction: number) => h('button', {
    type: 'button', html: backSvg, 'aria-label': direction < 0 ? 'Previous month' : 'Next month',
    onclick: () => shift(direction),
  });
  draw();
  return h('section', { class: 'record-calendar', 'aria-label': 'Solved by day' },
    h('div', { class: 'month-bar' }, arrow(-1), label, arrow(1)),
    h('div', { class: 'month-week', 'aria-hidden': 'true' }, ...[...'MTWTFSS'].map((d) => h('span', {}, d))),
    dates, h('div', { class: 'month-key' }, h('span', { class: 'has-solve', 'aria-hidden': 'true' }), 'Solved'),
  );
}

function orderRow(size: 6 | 9, count: number) {
  const box = size === 6 ? 2 : 3;
  const lines = Array.from({length: size - 1}, (_, n) => {
    const i = n + 1;
    return `<path d="M${i} 0v${size}" stroke-width="${i % 3 ? .09 : .23}"/><path d="M0 ${i}h${size}" stroke-width="${i % box ? .09 : .23}"/>`;
  }).join('');
  return h('div', { class: 'order-result' },
    h('span', { 'aria-hidden': 'true', html: `<svg viewBox="0 0 ${size} ${size}" stroke="currentColor" fill="none">${lines}</svg>` }),
    h('span', {}, size === 6 ? 'Quick' : 'Classic'), h('span', {}, `${size} × ${size}`), h('span', {}, count),
  );
}

const BRUSH = `<svg viewBox="0 0 100 100" aria-hidden="true" fill="none">
  <g stroke="currentColor">
    <path d="M65 10a42 42 0 1 1-33 2" stroke-width="3"/>
    <path d="M72 14a41 40 0 1 1-38-4" stroke-width=".7"/>
    <path d="M61 13a38 38 0 1 1-32 4" stroke-width="1.6"/>
    <path d="M66 15a37 37 0 1 1-29 0" stroke-width="2.6"/>
    <path d="M73 9a46 44 0 1 1-51 4" stroke-width="1"/>
    <path d="M40 41h8v8h8v8h8" stroke-width="2.6"/>
  </g><circle r="9" cx="80" cy="17" fill="var(--t-accent)"/>
</svg>`;

export function statistics(app: App) {
  const today = dateKey(app.now, app.tz);
  const { days, streak, quick, classic } = playDays(app.save.completions, today, app.tz);
  return h('div', { class: 'stats-intro' },
    editionHeader('Stats', '#/terminal', 'settings'),
    h('div', { class: 'record-main' },
      h('div', { class: 'streak-box' },
        h('div', {}, h('div', { class: 'streak-label' }, 'Current streak'),
          h('div', { class: 'streak-value' }, h('span', {}, streak), streak === 1 ? ' day' : ' days')),
        h('div', { class: 'streak-art', 'aria-hidden': 'true', html: BRUSH })),
      h('div', { class: 'order-heading' }, h('span', {}, 'The Order'), h('span', {}, 'Solved')),
      h('div', { class: 'order-results' }, orderRow(6, quick), orderRow(9, classic)),
      calendar(today, days),
    ),
  );
}
