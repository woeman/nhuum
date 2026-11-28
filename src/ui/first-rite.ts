// The first time someone opens each ritual, the terminal teaches it: a short
// note in the station's voice, a tiny worked example, the rules in plain
// words, and how to enter answers. Shown once per ritual; the Rules button
// on the play screen shows the plain rules any time after.

import type { App } from '../app.ts';
import type { Ritual } from '../puzzles/types.ts';
import { h } from './dom.ts';
import { openSheet } from './sheet.ts';

const NOTE: Record<string, { voice: string; example: string; caption: string }> = {
  tribute: {
    voice: 'Terminal note: a sum has arrived. It wants to be completed. The first one is small.',
    // A clue of 4 across two cells: 1 and 3.
    example: `<svg viewBox="0 0 150 52" width="150" height="52" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5">
      <rect x="2" y="2" width="48" height="48"/><line x1="2" y1="2" x2="50" y2="50"/>
      <text x="36" y="22" font-size="14" fill="currentColor" stroke="none" text-anchor="middle">4</text>
      <rect x="50" y="2" width="48" height="48"/><rect x="98" y="2" width="48" height="48"/>
      <text x="74" y="34" font-size="20" fill="currentColor" stroke="none" text-anchor="middle">1</text>
      <text x="122" y="34" font-size="20" fill="currentColor" stroke="none" text-anchor="middle">3</text></svg>`,
    caption: 'The clue 4 points along its run. Two cells, two different numbers, adding to 4: so 1 and 3.',
  },
  order: {
    voice: 'Terminal note: a grid has arrived, out of order. Put it back. Every row, column and box holds each number once.',
    // A row of the quick 6×6 grid (the 9×9 works the same way, with 1 to 9).
    example: `<svg viewBox="0 0 160 30" width="160" height="30" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.2">
      ${Array.from({ length: 6 }, (_, i) => `<rect x="${2 + i * 25}" y="2" width="25" height="25"/>`).join('')}
      ${[1, 2, 3, 0, 5, 6].map((n, i) => (n ? `<text x="${14.5 + i * 25}" y="20" font-size="14" fill="currentColor" stroke="none" text-anchor="middle">${n}</text>` : '')).join('')}
      <rect x="77" y="2" width="25" height="25" stroke-width="2.4"/>
      <text x="89.5" y="20" font-size="14" fill="currentColor" stroke="none" text-anchor="middle" opacity="0.55">4</text></svg>`,
    caption: 'This row has every number but one. The empty cell can only be 4.',
  },
  conduit: {
    voice: 'Terminal note: a line must be drawn through every chamber, counting up. It must never cross itself.',
    example: `<svg viewBox="0 0 110 110" width="110" height="110" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.2">
      ${Array.from({ length: 9 }, (_, i) => `<rect x="${2 + (i % 3) * 35}" y="${2 + Math.floor(i / 3) * 35}" width="35" height="35"/>`).join('')}
      <polyline points="19.5,19.5 54.5,19.5 89.5,19.5 89.5,54.5 54.5,54.5 19.5,54.5 19.5,89.5 54.5,89.5 89.5,89.5" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" opacity="0.55"/>
      <circle cx="19.5" cy="19.5" r="10" fill="#0b0a09"/><text x="19.5" y="24.5" font-size="13" fill="currentColor" stroke="none" text-anchor="middle">1</text>
      <circle cx="54.5" cy="54.5" r="10" fill="#0b0a09"/><text x="54.5" y="59.5" font-size="13" fill="currentColor" stroke="none" text-anchor="middle">2</text>
      <circle cx="89.5" cy="89.5" r="10" fill="#0b0a09"/><text x="89.5" y="94.5" font-size="13" fill="currentColor" stroke="none" text-anchor="middle">3</text></svg>`,
    caption: 'Start at 1, pass 2, end at 3, and fill every square on the way. Drag, or tap neighbouring squares.',
  },
  precedence: {
    voice: 'Terminal note: a small grid has arrived with its own chain of command. Every row and column holds each number once. Some numbers outrank their neighbours.',
    // Three cells: 1 < ? < 3 forces 2.
    example: `<svg viewBox="0 0 170 52" width="170" height="52" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5">
      <rect x="2" y="2" width="48" height="48"/><rect x="60" y="2" width="48" height="48"/><rect x="118" y="2" width="48" height="48"/>
      <path d="M57 20 L53 26 L57 32 M115 20 L111 26 L115 32" stroke-width="1.8"/>
      <text x="26" y="34" font-size="20" fill="currentColor" stroke="none" text-anchor="middle">1</text>
      <text x="84" y="34" font-size="20" fill="currentColor" stroke="none" text-anchor="middle" opacity="0.55">2</text>
      <text x="142" y="34" font-size="20" fill="currentColor" stroke="none" text-anchor="middle">3</text></svg>`,
    caption: 'Each sign points at the smaller number. 1 is less than the middle, the middle is less than 3: so the middle is 2.',
  },
};

/** Shows the first-run lesson for a ritual if it has not been shown yet. Returns true if it opened. */
export function firstRite(app: App, ritual: Ritual<any, any>): boolean {
  const flag = `howto:${ritual.id}`;
  if (app.save.flags[flag]) return false;
  // Anyone who has already finished one of these has learned it.
  if (app.save.completions.some((c) => c.ritual === ritual.id)) {
    app.save.flags[flag] = app.now;
    app.persist();
    return false;
  }
  app.save.flags[flag] = app.now;
  app.persist();
  const n = NOTE[ritual.id];
  const body = h('div', { class: 'help first-rite' });
  if (n) body.append(h('p', { class: 'first-rite__voice' }, n.voice), h('figure', { class: 'first-rite__example' }, h('div', { html: n.example }), h('figcaption', { class: 'small' }, n.caption)));
  body.append(h('h3', {}, 'The rules'), h('ul', {}, ...ritual.rules.map((t) => h('li', {}, t))), h('h3', {}, 'How to answer'), h('ul', {}, ...ritual.controls.map((t) => h('li', {}, t))));
  body.append(h('p', { class: 'small' }, 'Stuck? Listen: something in the wall gives you one correct step. It never reduces what you earn. The Rules button brings this back.'));
  const sheet = openSheet({ title: `${ritual.name} · ${ritual.standard}`, body, className: 'sheet--howto' });
  body.append(h('button', { class: 'btn btn--primary first-rite__go', type: 'button', onclick: () => sheet.close() }, 'Begin'));
  return true;
}
