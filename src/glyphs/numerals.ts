// Rendering numbers in the Constant's script. Game state is always ordinary
// numbers; this module only decides how they look. Numbers above nine use
// positional decimal: one glyph per digit.

// Dialect mode uses the same Native glyphs in this week's variant shapes,
// held as a second set of symbols (nh-d0 … nh-d9) in the same sprite.

import { DIALECTS } from '../content/archive/index.ts';
import type { NumeralMode } from '../core/storage.ts';
import { dialectGlyphs, localIsoWeek, variantFor } from './dialect.ts';
import { GLYPHS, glyphSprite, glyphSymbols } from './glyphs.ts';

const SVGNS = 'http://www.w3.org/2000/svg';
let installed = false;
let sprite: SVGSVGElement | null = null;
let dialectWeek = '';

/** This week's Dialect variant id, or '' while base shapes are in force. */
export let dialectId = '';

/** (Re)draw the Dialect symbols when the local ISO week has changed. Cheap to call often. */
export function refreshDialect(now: number = Date.now()): void {
  if (!sprite) return;
  const week = localIsoWeek(now);
  if (week === dialectWeek) return;
  dialectWeek = week;
  const v = variantFor(DIALECTS, week);
  dialectId = v?.id ?? '';
  sprite.querySelectorAll('symbol[id^="nh-d"]').forEach((s) => s.remove());
  const holder = document.createElementNS(SVGNS, 'svg');
  holder.innerHTML = glyphSymbols(dialectGlyphs(v), 'nh-d');
  sprite.append(...holder.childNodes);
}

export function installGlyphs(): void {
  if (installed || typeof document === 'undefined') return;
  installed = true;
  const holder = document.createElement('div');
  holder.innerHTML = glyphSprite();
  sprite = holder.firstElementChild as SVGSVGElement;
  document.body.prepend(sprite);
  refreshDialect();
}

function glyphEl(d: number, dialect = false): SVGSVGElement {
  const svg = document.createElementNS(SVGNS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'glyph');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(SVGNS, 'use');
  use.setAttribute('href', `#nh-${dialect ? 'd' : 'g'}${d}`);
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
  if (mode === 'dialect') refreshDialect();
  span.setAttribute('role', 'img');
  span.setAttribute('aria-label', text);
  const gl = document.createElement('span');
  gl.className = 'num__glyphs';
  for (const ch of text) gl.append(glyphEl(Number(ch), mode === 'dialect'));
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
