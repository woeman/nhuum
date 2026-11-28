// The Constant's Lexicon: an original numeral script for 0–9.
//
// Design system (so artists can redraw it consistently):
// - 24×24 viewBox, the figure kept inside 3..21, stroke 2.4 with square caps
//   and mitre joins. No fills except the single "eye" dot of five.
// - Every glyph is built from three primitives: the interrupted ring, the
//   straight stroke, and the angle. Rings are always broken; the Constant
//   never closes a circle.
// - Silhouettes are chosen to stay distinct at 14 px: open vs closed shapes,
//   vertical vs diagonal mass, and one dot only.
// - Values never change during the initial campaign. Rendering is separate
//   from the numbers the game stores.
//
// Final artwork can replace these paths (see docs/ASSETS.md, ids glyph-0 … glyph-9);
// keep the viewBox and stroke weight so the board metrics do not move.

export interface Glyph {
  value: number;
  /** Working name used in lore and the legend. */
  name: string;
  /** SVG path data (stroked) in a 24×24 box. */
  d: string;
  /** Optional filled dots: [cx, cy, r]. */
  dots?: Array<[number, number, number]>;
}

export const GLYPHS: Glyph[] = [
  // 0 · the Hollow: a tall, narrow oval broken at the upper right. Narrower
  //     than the Eye's round ring so the two never read alike at 14 px.
  { value: 0, name: 'Hollow', d: 'M14.75 4.64 A5.5 8.5 0 1 0 17.42 10.52' },
  // 1 · the Spine: one stroke with a foot that turns away.
  { value: 1, name: 'Spine', d: 'M12 3.5 V20.5 L7.5 17' },
  // 2 · the Twin: two unequal slashes under a tilted lintel.
  { value: 2, name: 'Twin', d: 'M4.5 7 L19.5 3.5 M10 9.5 L6.5 20.5 M17 8 L12 17' },
  // 3 · the Fork: an uneven open angle whose stem turns at the foot.
  { value: 3, name: 'Fork', d: 'M4 6 L11 13 L19.5 3.5 M11 9 V20.5 H15' },
  // 4 · the Seal: a diamond with its lowest edge missing.
  { value: 4, name: 'Seal', d: 'M7 16 L4 12 L12 3.5 L20 12 L17 16 M12 9 V20.5' },
  // 5 · the Eye: a broken ring around a single dot.
  { value: 5, name: 'Eye', d: 'M6.3 17.7 A8 8 0 0 1 17.7 6.3 M19.7 9.6 A8 8 0 0 1 9.6 19.7', dots: [[12, 12, 2.3]] },
  // 6 · the Hook: a half ring opening right, cut by a bar.
  { value: 6, name: 'Hook', d: 'M16 4.5 A7.5 7.5 0 0 0 16 19.5 M7 12 H20' },
  // 7 · the Stair: three descending angles.
  { value: 7, name: 'Stair', d: 'M4 5 H10 V11.5 H15 V18 H20' },
  // 8 · the Hourglass: two angles meeting, capped.
  { value: 8, name: 'Hourglass', d: 'M5 4 H19 L5 20 H19 Z' },
  // 9 · the Crown: three uneven teeth on a broken arc.
  { value: 9, name: 'Crown', d: 'M4 13 A8 7 0 0 0 20 13 M7 14.5 V7 M12 15 V3.5 M17 14.5 V9' },
];

export const STROKE = 2.4;

/** One glyph as standalone SVG markup (for the asset manifest and exports). */
export function glyphSvg(value: number, size = 24, color = 'currentColor'): string {
  const g = GLYPHS[value];
  const dots = (g.dots ?? []).map(([cx, cy, r]) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="${color}" stroke-width="${STROKE}" stroke-linecap="square" stroke-linejoin="miter"><path d="${g.d}"/>${dots}</svg>`;
}

/** <symbol> markup for a glyph set, ids `${prefix}0` … `${prefix}9`. */
export function glyphSymbols(set: readonly Glyph[] = GLYPHS, prefix = 'nh-g'): string {
  return set
    .map((g) => {
      const dots = (g.dots ?? []).map(([cx, cy, r]) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="currentColor" stroke="none"/>`).join('');
      return `<symbol id="${prefix}${g.value}" viewBox="0 0 24 24"><path d="${g.d}" fill="none" stroke="currentColor" stroke-width="var(--glyph-stroke, ${STROKE})" stroke-linecap="square" stroke-linejoin="miter"/>${dots}</symbol>`;
    })
    .join('');
}

/** A hidden <svg> holding one <symbol> per glyph, inserted once into the page. */
export function glyphSprite(extra = ''): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false">${glyphSymbols()}${extra}</svg>`;
}
