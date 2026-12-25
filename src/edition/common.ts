import { h } from '../ui/dom.ts';

function symbol(content: string, size = 24) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" aria-hidden="true">${content}</svg>`;
}
export const arrowSvg = symbol('<path d="M2 12h19m-8-8 8 8-8 8"/>');
export const backSvg = symbol('<path d="M22 12H3m7-7-7 7 7 7"/>');
export const adjustSvg = symbol('<path d="M2 5h4m5 0h11M2 12h12m5 0h3M2 19h7m5 0h8"/><circle cx="8.5" cy="5" r="2.2"/><circle cx="16.5" cy="12" r="2.2"/><circle cx="11.5" cy="19" r="2.2"/>');

export function editionMark() {
  return h('span', { class: 'ed-mark', 'aria-hidden': 'true', html: symbol(
    '<path d="M12 1v2m0 18v2M1 12h2m18 0h2M20.5 12a8.5 8.5 0 1 1-1.8-5.2M7.5 15.4A5.7 5.7 0 0 1 16.4 8.3M15.4 14a3.9 3.9 0 0 1-7.2-2" stroke-width="1"/><circle cx="12" cy="12" r=".9" fill="currentColor" stroke="none"/>', 26) });
}

/** Shared navigation for the four illustrated editions. All links have full-size hit areas. */
export function editionHeader(title: string, href = '#/terminal', action: 'settings' | 'stats' | 'mark' | 'empty' = 'mark') {
  return h('header', { class: 'ed-head' },
    h('a', { href, class: 'ed-back', 'aria-label': 'Back', html: backSvg }),
    h('h1', {}, title),
    action === 'settings' ? h('a', { href: '#/settings', class: 'ed-options', 'aria-label': 'Settings', html: adjustSvg })
      : action === 'stats' ? h('a', { href: '#/log', class: 'ed-crest', 'aria-label': 'Stats and career' }, editionMark())
      : action === 'mark' ? editionMark() : h('span'));
}
