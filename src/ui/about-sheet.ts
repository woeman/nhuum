// The story and the optional covenant, accessible from Home, Archive and Settings.

import type { App } from '../app.ts';
import { covenantSheet, setupSheet } from './covenant-sheet.ts';
import { h } from './dom.ts';
import { openSheet } from './sheet.ts';

export const PREMISE = [
  'You woke here with no name, a headache and a door that does not open. Did you try knocking? Something in the walls knocked back. In numbers.',
  'Something still answers. It wants numbers, put in their proper places. Solve what it sends. Each answer is a tribute, and each tribute appeases the Constant. Appeases it into what, exactly? Quiet, so far.',
  'While it is appeased, the room keeps still and gives back what it remembers. Is that a fair trade? Nobody asked you. Nobody knows to.',
];

export const COVENANT_NOTE =
  'A covenant sets a rhythm of tribute, daily or weekly. Keep it and containment holds. Break it and the lights go red. Nothing recovered is ever taken back. Even without a covenant, every tribute counts.';

export function aboutSheet(app: App, onDone?: () => void): void {
  const body = h('div', { class: 'about' });
  body.append(...PREMISE.map((t) => h('p', {}, t)));
  const sheet = openSheet({ title: 'Explanation', body, className: 'sheet--about', onClose: onDone });
  if (!app.save.profile.onboarded)
    body.append(
      h(
        'button',
        {
          class: 'btn btn--quiet',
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
