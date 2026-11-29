// Surfaces from the Nov 29 art packs: the dark backdrops behind puzzle boards
// and the ritual card art on the home picker, Today's puzzle and the Rituals
// cards. Assets live in src/assets/manifest.ts (backdrop-*, card-*); the
// images are built by scripts/make-surfaces.py.
//
// The board itself stays an opaque panel, so a backdrop never sits under a
// numeral; it only replaces the window behind the screen, darkened.

import { artById, assetUrl } from '../assets/manifest.ts';

/** Two surfaces per ritual; each puzzle keeps the same one every time it opens. */
export const BACKDROPS: Record<string, [string, string]> = {
  tribute: ['formica', 'corkboard'],
  order: ['graph-paper', 'green-wall'],
  conduit: ['steel', 'crt'],
  precedence: ['slate', 'leatherette'],
  // Borrowed until the Redaction has its own pair (lab).
  redaction: ['corkboard', 'graph-paper'],
};

function hash(s: string): number {
  let x = 2166136261;
  for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 16777619);
  return x >>> 0;
}

/** The backdrop name for a puzzle (stable per puzzle id), or null for a ritual without one. */
export function backdropFor(ritualId: string, puzzleId: string): string | null {
  const pair = BACKDROPS[ritualId];
  return pair ? pair[hash(puzzleId) % pair.length] : null;
}

/**
 * `image-set()` over an asset's widths. Without a display width: 1x the
 * smaller, 2x the larger. With one: for each density the smallest width that
 * still covers the box at that density, so a small card on a phone never
 * downloads the big cut it would only shrink.
 */
function imageSet(id: string, cssWidth = 0): string | null {
  const a = artById(id);
  if (!a?.widths || !assetUrl(a)) return null;
  const ws = [...a.widths].sort((x, y) => x - y);
  // Absolute, because a url() inside a custom property resolves against the stylesheet, not the page.
  const abs = (w: number) => new URL(assetUrl(a, w)!, document.baseURI).href;
  if (!cssWidth) return `image-set(url("${abs(ws[0])}") 1x, url("${abs(ws[ws.length - 1])}") 2x)`;
  const pick = (d: number) => ws.find((w) => w >= cssWidth * d * 0.95) ?? ws[ws.length - 1];
  return `image-set(${[1, 2, 3].map((d) => `url("${abs(pick(d))}") ${d}x`).join(', ')})`;
}

/** A fixed layer behind the play screen: portrait art, or the landscape cut on wide screens. */
export function backdropLayer(ritualId: string, puzzleId: string): HTMLElement | null {
  const name = backdropFor(ritualId, puzzleId);
  const tall = name && imageSet(`backdrop-${name}`);
  if (!name || !tall) return null;
  const el = document.createElement('div');
  el.className = 'play__backdrop';
  el.dataset.backdrop = name;
  el.setAttribute('aria-hidden', 'true');
  el.style.setProperty('--bd-tall', tall);
  el.style.setProperty('--bd-wide', imageSet(`backdrop-${name}-wide`) ?? tall);
  return el;
}

let lazy: IntersectionObserver | null = null;
const pending = new WeakMap<Element, string>();

/**
 * Sets `--card-art` on an element to a ritual's card art ('square' or 'hero');
 * returns whether it will. The image is chosen and fetched when the card comes
 * near the screen, at the size it is actually shown; `eager` for the card
 * that opens the screen.
 */
export function withCardArt(el: HTMLElement, ritualId: string, cut: 'square' | 'hero', eager = false): boolean {
  const id = cut === 'hero' ? `card-${ritualId}-hero` : `card-${ritualId}`;
  if (!imageSet(id)) return false;
  el.classList.add('has-card-art');
  if (eager || typeof IntersectionObserver === 'undefined') {
    // Eager: the first thing on screen, fetched with the page (its width is the column's, at most 640 px).
    el.style.setProperty('--card-art', imageSet(id, eager ? Math.min(640, window.innerWidth - 32) : 0)!);
    return true;
  }
  el.style.setProperty('--card-art', 'none');
  pending.set(el, id);
  lazy ??= new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const target = e.target as HTMLElement;
        const art = pending.get(target);
        lazy!.unobserve(target);
        if (!art) continue;
        pending.delete(target);
        target.style.setProperty('--card-art', imageSet(art, Math.round(e.boundingClientRect.width)) ?? 'none');
      }
    },
    { rootMargin: '300px 0px' },
  );
  lazy.observe(el);
  return true;
}
