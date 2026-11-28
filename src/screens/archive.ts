// The Archive: every recovered record, permanently. Sealed records show only a
// silhouette and how to unseal them, never their contents.

import type { App } from '../app.ts';
import { LORE, personalise, sealedHint, type LoreRecord } from '../core/progression.ts';
import { artById, artImage, assetUrl } from '../assets/manifest.ts';
import { madText } from '../fx/mad.ts';
import { ICONS, RITUAL_ART, SIGIL } from '../ui/art.ts';
import { h } from '../ui/dom.ts';
import { openSheet, typeLines } from '../ui/sheet.ts';

const KINDS: Record<string, string> = {
  transmission: 'Transmissions',
  announcement: 'Announcements',
  crew: 'Crew reports',
  medical: 'Medical',
  security: 'Security',
  architecture: 'Architecture',
  district: 'Districts',
  census: 'Census',
  photograph: 'Photographs',
  intercept: 'Intercepts',
  survey: 'Survey',
  radar: 'Radar',
};

/** Days since the Severance: S+006, or S−400 for records from before it. */
function day(n: number, pad = true): string {
  const v = String(Math.abs(n));
  return `S${n < 0 ? '−' : '+'}${pad ? v.padStart(3, '0') : v}`;
}

const PORTRAIT: Record<string, string> = {
  'Captain Ansel Marrow': 'captain-portrait',
  'Dr. Ilse Varga, Chief Medical Officer': 'crew-portrait-varga',
  'Chief Engineer Bram Tolliver': 'crew-portrait-tolliver',
  'Security Chief Juno Kessler': 'crew-portrait-kessler',
  'Cartographer Petra Lind': 'crew-portrait-lind',
  'Ensign Theo Hart (voice)': 'crew-portrait-hart',
};

/** The record's image: delivered art if it has arrived, else a procedural plate. */
function plate(rec: LoreRecord): HTMLElement {
  // Records without their own art borrow the painting that fits their kind.
  const byKind: Record<string, string> = { transmission: 'archive-transmission', intercept: 'archive-transmission', survey: 'archive-window', radar: 'archive-window' };
  const own = rec.asset ?? PORTRAIT[rec.from];
  const id = own && assetUrl(artById(own)) ? own : (byKind[rec.kind] ?? own);
  const img = id ? artImage(id, '', 'min(100vw, 640px)') : null;
  if (img) return h('figure', { class: `plate plate--art plate--${id}` }, img);
  const fig = h('figure', { class: `plate plate--placeholder plate--${rec.kind}`, 'aria-hidden': 'true' });
  const mark = id?.startsWith('ritual-') ? RITUAL_ART[id.slice(7)] : SIGIL;
  fig.append(h('div', { class: 'plate__mark', html: mark ?? SIGIL }), h('span', { class: 'plate__id' }, `${rec.id.toUpperCase()} · ${day(rec.chrono)}`));
  return fig;
}

export function recordSheet(app: App, id: string, onClose?: () => void) {
  const rec = LORE.find((r) => r.id === id);
  if (!rec || !app.save.unlocked[id]) return;
  app.save.read[id] ??= app.now;
  app.persist();
  const body = h('article', { class: `record record--${rec.kind}` });
  const text = h('div', { class: 'record__text' });
  body.append(
    plate(rec),
    h('p', { class: 'record__meta' }, `${KINDS[rec.kind] ?? rec.kind} · Day ${day(rec.chrono, false)}`),
    h('p', { class: 'record__from' }, rec.from),
    text,
  );
  const stop = typeLines(text, rec.body.map((l) => personalise(l, app.callsign)), app.reducedMotion);
  openSheet({
    title: rec.title,
    body,
    className: 'sheet--record',
    onClose: () => {
      stop();
      onClose?.();
    },
  });
}

export function archiveScreen(app: App, el: HTMLElement, open?: string): () => void {
  const screen = h('div', { class: 'screen archive' });
  const title = madText(h('h1', { class: 'page-title' }), 'Archive');
  screen.append(h('header', { class: 'topbar topbar--plain' }, title, h('a', { class: 'icon-btn', href: '#/settings', 'aria-label': 'Settings', html: ICONS.settings })));
  const found = LORE.filter((r) => app.save.unlocked[r.id]).length;
  screen.append(h('p', { class: 'lede' }, `${found} of ${LORE.length} records recovered. Recovered records are permanent.`));

  let kind = 'all';
  let query = '';
  const search = h('input', { type: 'search', class: 'search', placeholder: 'Search recovered records', 'aria-label': 'Search recovered records' }) as HTMLInputElement;
  const chips = h('div', { class: 'filters', role: 'group', 'aria-label': 'Filter by kind' });
  const list = h('ul', { class: 'records' });
  const kinds = ['all', ...Object.keys(KINDS).filter((k) => LORE.some((r) => r.kind === k))];
  const draw = () => {
    chips.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.k === kind)));
    list.replaceChildren();
    const q = query.trim().toLowerCase();
    const recs = LORE.filter((r) => kind === 'all' || r.kind === kind).sort((a, b) => a.chrono - b.chrono);
    for (const r of recs) {
      const open = !!app.save.unlocked[r.id];
      if (q && (!open || ![r.title, r.from, ...r.body].join(' ').toLowerCase().includes(q))) continue;
      if (open) {
        const unread = !app.save.read[r.id];
        list.append(
          h(
            'li',
            {},
            h(
              'button',
              { class: `record-row ${unread ? 'record-row--new' : ''}`, type: 'button', onclick: () => recordSheet(app, r.id, () => draw()) },
              h('span', { class: 'record-row__day' }, day(r.chrono)),
              h('span', { class: 'record-row__main' }, h('span', { class: 'record-row__title' }, r.title), h('span', { class: 'record-row__from' }, r.from)),
              unread ? h('span', { class: 'dot', 'aria-label': 'unread' }) : '',
            ),
          ),
        );
      } else {
        list.append(
          h(
            'li',
            {},
            h(
              'div',
              { class: 'record-row record-row--sealed', 'aria-label': `Sealed record. ${sealedHint(r, app.progress)}` },
              h('span', { class: 'record-row__day' }, 'S+???'),
              h('span', { class: 'record-row__main' }, h('span', { class: 'record-row__title redacted', 'aria-hidden': 'true' }, '█'.repeat(Math.min(18, Math.max(6, r.title.length - 4)))), h('span', { class: 'record-row__from' }, sealedHint(r, app.progress))),
              h('span', { class: 'record-row__lock', html: ICONS.lock }),
            ),
          ),
        );
      }
    }
    if (!list.children.length) list.append(h('li', { class: 'empty' }, 'Nothing recovered matches.'));
  };
  for (const k of kinds) chips.append(h('button', { class: 'filter', type: 'button', 'data-k': k, onclick: () => ((kind = k), draw()) }, k === 'all' ? 'All' : KINDS[k]));
  search.addEventListener('input', () => {
    query = search.value;
    draw();
  });
  screen.append(search, chips, list);
  draw();
  el.append(screen);
  if (open) setTimeout(() => recordSheet(app, open), 50);
  return () => {};
}
