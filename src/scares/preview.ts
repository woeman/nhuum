// ?scares: a throwaway save with a list of the rare events, so each one can be
// seen and heard on a phone without waiting days for it. Loaded only then.

import type { App } from '../app.ts';
import { THEMES } from '../core/storage.ts';
import { h } from '../ui/dom.ts';
import { openSheet } from '../ui/sheet.ts';
import type { Scare } from './plan.ts';
import { request } from './stage.ts';

const LIST: [Scare, string, string][] = [
  ['unwind', 'It turns back', 'Spin the sphere, let go, and wait for it to settle.'],
  ['shadow', 'Something in the light', 'Do not touch the screen. After a while, touch it.'],
  ['silence', 'The room stops', 'Turn the volume up. Wait about fifteen seconds.'],
  ['taps', 'It counts with you', 'Volume up. Put one number down, then wait.'],
  ['occupancy', 'C-7 occupancy', 'Watch the small line by Continue.'],
  ['lastinput', 'Last input', 'What greets you after days away. Same small line.'],
];

export function preview(app: App) {
  const open = () => {
    const looks = h('div', { class: 'scare-looks' });
    for (const t of THEMES) {
      if (t === 'auto') continue;
      looks.append(h('button', { class: 'btn btn--ghost', type: 'button', onclick: () => { app.updateSettings({ theme: t }); app.render(); } }, t[0].toUpperCase() + t.slice(1)));
    }
    const list = h('div', { class: 'scare-list' });
    const sheet = openSheet({ title: 'Rare events', body: h('div', {}, looks, list) });
    for (const [kind, name, how] of LIST) {
      const start = () => {
        // A tap, so the browser lets the sound start.
        app.updateSettings({ sound: { ...app.settings.sound, enabled: true } });
        sheet.el.close();
        request(kind);
        app.go(kind === 'taps' ? { name: 'play', ritual: 'order', puzzle: 'order-6e001' } : { name: 'terminal' });
      };
      list.append(h('div', {}, h('h3', {}, name), h('p', { class: 'small' }, how), h('button', { class: 'btn', type: 'button', 'data-scare': kind, 'aria-label': `Play: ${name}`, onclick: start }, 'Play')));
    }
  };
  document.body.append(h('button', { class: 'scare-tab', type: 'button', onclick: open }, 'Events'));
  open();
}
