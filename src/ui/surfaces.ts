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
  // The Precedence (lab only) borrows two surfaces until it has its own.
  precedence: ['green-wall', 'formica'],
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

/** `image-set()` over an asset's two widths (1x the smaller, 2x the larger). */
function imageSet(id: string): string | null {
  const a = artById(id);
  if (!a?.widths || !assetUrl(a)) return null;
  const [lo, hi] = a.widths;
  // Absolute, because a url() inside a custom property resolves against the stylesheet, not the page.
  const abs = (w: number) => new URL(assetUrl(a, w)!, document.baseURI).href;
  return `image-set(url("${abs(lo)}") 1x, url("${abs(hi)}") 2x)`;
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

/** Sets `--card-art` on an element to a ritual's card art ('square' or 'hero'); returns whether it did. */
export function withCardArt(el: HTMLElement, ritualId: string, cut: 'square' | 'hero'): boolean {
  const set = imageSet(cut === 'hero' ? `card-${ritualId}-hero` : `card-${ritualId}`);
  if (!set) return false;
  el.style.setProperty('--card-art', set);
  el.classList.add('has-card-art');
  return true;
}
