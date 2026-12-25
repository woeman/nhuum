import type { App, Route } from '../app.ts';
import { glyphSvg } from '../glyphs/glyphs.ts';
import { h } from '../ui/dom.ts';
import { adjustSvg, arrowSvg, editionMark } from './common.ts';

/** The front page has one route into play. It says Continue only for a puzzle
 * already under way, and names the kind of puzzle in plain words, because the
 * ritual names alone mean nothing to a stranger. The seal list and covenant continue
 * under it (Today) and stay independently accessible, including when a plan is overdue. */
export function titlePage(app: App, host: HTMLElement, route: Route, name: string, kind: string, resume: boolean) {
  const folio = h('section', { class: 'ed-front', 'aria-label': 'Nhuum' });
  const brand = h('a', { class: 'ed-brand', href: '#/log', 'aria-label': 'Stats and career' },
    editionMark(), h('span', {}, 'The Dismal Studio'));
  const settings = h('a', { class: 'ed-settings', href: '#/settings', 'aria-label': 'Settings', html: adjustSvg });
  const title = h('h1', { class: 'ed-signature' }, 'Nhuum');
  const legend = h('div', { class: 'ed-notation', 'aria-hidden': 'true', html: [2,6,1].map(n => glyphSvg(n)).join('') });
  const art = h('div', { class: 'ed-figure' }, host);
  const play = h('button', {
    type: 'button', class: 'ed-title-action', onclick: () => { app.sound.play('click'); app.go(route); },
  },
    h('span', { class: 'ed-continue' }, resume ? 'Continue' : 'Begin', h('span', { html: arrowSvg, 'aria-hidden': 'true' })),
    h('span', { class: 'ed-subject' }, name, h('span', {}, '/'), kind));
  const links = h('nav', { class: 'ed-links', 'aria-label': 'Explore' },
    h('a', { href: '#/rituals' }, 'Rituals'),
    h('button', { type: 'button', 'aria-label': 'Today’s tributes and Covenant', onclick: () => {
      const first = folio.nextElementSibling as HTMLElement;
      first.focus({ preventScroll: true });
      first.scrollIntoView({ behavior: app.reducedMotion ? 'instant' : 'smooth' });
    } }, 'Today'),
    h('a', { href: '#/archive' }, 'Archive'));
  folio.append(art, title, legend, brand, settings, play, links);
  return folio;
}
