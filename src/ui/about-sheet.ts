// "What is this place?": the premise and the covenant, in full, one tap from
// the Terminal (and from the Archive). The Terminal itself stays short: name,
// tagline, today's puzzle, the three rituals. The words here are the ones that
// used to sit on the Terminal, unchanged.

import type { App } from '../app.ts';
import { covenantSheet, setupSheet } from './covenant-sheet.ts';
import { h } from './dom.ts';
import { openSheet } from './sheet.ts';

export const PREMISE = [
  'You woke here: no name, a headache, a door that does not open. Did you try knocking? Something in the walls knocked back. In numbers.',
  'One terminal still answers. It wants numbers, put in their proper places. Solve what it sends. Each answer is a tribute, and each tribute appeases the Constant. Appeases it into what, exactly? Quiet, so far.',
  'While it is appeased, the room keeps still and the terminal gives back what it remembers. Is that a fair trade? Nobody asked you. Nobody knows to.',
];

export const COVENANT_NOTE =
  'A covenant binds you to a rhythm of tribute: daily, or so many a week. Keep it and containment holds. Break it and the lights go red. Nothing recovered is ever taken back. It is optional: without one, every tribute still counts.';

export function aboutSheet(app: App, onDone?: () => void): void {
  const body = h('div', { class: 'help about premise__text' });
  body.append(...PREMISE.map((t) => h('p', {}, t)));
  const sheet = openSheet({ title: 'What is this place?', body, className: 'sheet--about', onClose: onDone });
  if (!app.save.profile.onboarded)
    body.append(
      h(
        'button',
        {
          class: 'link',
          type: 'button',
          onclick: () => {
            sheet.close();
            setupSheet(app, () => app.render());
          },
        },
        'Choose your callsign (optional)',
      ),
    );
  const hasPlan = !!(app.covenant.plan || app.covenant.pending) && app.covenant.condition !== 'dormant';
  body.append(
    h('h3', {}, 'The covenant'),
    h('p', {}, COVENANT_NOTE),
    h(
      'button',
      {
        class: 'btn btn--quiet',
        type: 'button',
        onclick: () => {
          sheet.close();
          covenantSheet(app, () => app.render());
        },
      },
      hasPlan ? 'Change the covenant' : 'Make a covenant',
    ),
  );
}
