// Dialect: the Native glyphs, drawn in this week's variant shapes. In the
// fiction the Constant's script is evolving; every glyph keeps its number, so
// meanings (and the tapping language) never change. Variants ship as data in
// update packages (dialect.json), keyed by the ISO week they start.

import type { DialectVariant } from '../content/archive/schema.ts';
import { GLYPHS, type Glyph } from './glyphs.ts';

/** ISO 8601 week of a local calendar date, as "2026-W48". */
export function isoWeekKey(y: number, m: number, d: number): string {
  // Work in UTC on the calendar date itself, so no zone or DST can shift it.
  const t = new Date(Date.UTC(y, m - 1, d));
  const dow = t.getUTCDay() || 7; // Monday 1 … Sunday 7
  t.setUTCDate(t.getUTCDate() + 4 - dow); // the Thursday of this week decides the year
  const year = t.getUTCFullYear();
  const week = Math.ceil(((t.getTime() - Date.UTC(year, 0, 1)) / 86_400_000 + 1) / 7);
  return `${year}-W${String(week).padStart(2, '0')}`;
}

/** The ISO week of an instant on this device's local calendar. */
export function localIsoWeek(t: number = Date.now()): string {
  const d = new Date(t);
  return isoWeekKey(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

const weekOrd = (k: string): number => {
  const m = /^(\d{4})-W(\d{2})$/.exec(k);
  return m ? Number(m[1]) * 100 + Number(m[2]) : NaN;
};

/** The variant in force for a week: the latest whose `from` is on or before it, else none (base shapes). */
export function variantFor(variants: readonly DialectVariant[], week: string): DialectVariant | null {
  const now = weekOrd(week);
  let best: DialectVariant | null = null;
  for (const v of variants) {
    const f = weekOrd(v.from);
    if (!(f <= now)) continue;
    if (!best || f > weekOrd(best.from)) best = v;
  }
  return best;
}

/** Ten glyphs for a variant: its shapes where given, the base shapes otherwise. Names and values never change. */
export function dialectGlyphs(variant: DialectVariant | null): Glyph[] {
  return GLYPHS.map((g) => {
    const v = variant?.glyphs.find((x) => x.value === g.value);
    return v ? { value: g.value, name: g.name, d: v.d, dots: v.dots } : g;
  });
}
