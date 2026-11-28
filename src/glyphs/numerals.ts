// Rendering numbers in the Constant's script. Game state is always ordinary
// numbers; this module only decides how they look. Numbers above nine use
// positional decimal: one glyph per digit.

import type { NumeralMode } from '../core/storage.ts';
import { GLYPHS, glyphSprite } from './glyphs.ts';

let installed = false;
export function installGlyphs(): void {
  if (installed || typeof document === 'undefined') return;
  installed = true;
  const holder = document.createElement('div');
  holder.innerHTML = glyphSprite();
  document.body.prepend(holder.firstElementChild!);
}

const SVGNS = 'http://www.w3.org/2000/svg';

function glyphEl(d: number): SVGSVGElement {
  const svg = document.createElementNS(SVGNS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'glyph');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(SVGNS, 'use');
  use.setAttribute('href', `#nh-g${d}`);
  svg.append(use);
  return svg;
}

export interface NumeralOptions {
  /** 'board' puts the conventional label in a corner; 'inline' sits beside text. */
  variant?: 'board' | 'inline' | 'key' | 'clue';
  /** In dual mode, leave the small numeral out (for tight spots that show it elsewhere). */
  noLabel?: boolean;
}

/** A number as an element: glyphs, numerals or both, always with an accessible label. */
export function numeral(n: number, mode: NumeralMode, opts: NumeralOptions = {}): HTMLSpanElement {
  const span = document.createElement('span');
  const variant = opts.variant ?? 'inline';
  span.className = `num num--${mode} num--${variant}`;
  const text = String(n);
  if (mode === 'translated') {
    span.textContent = text;
    return span;
  }
  span.setAttribute('role', 'img');
  span.setAttribute('aria-label', text);
  const gl = document.createElement('span');
  gl.className = 'num__glyphs';
  for (const ch of text) gl.append(glyphEl(Number(ch)));
  span.append(gl);
  if (mode === 'dual' && !opts.noLabel) {
    const lab = document.createElement('span');
    lab.className = 'num__label';
    lab.setAttribute('aria-hidden', 'true');
    lab.textContent = text;
    span.append(lab);
  }
  return span;
}

export const glyphName = (d: number) => GLYPHS[d]?.name ?? '';
