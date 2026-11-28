import { describe, expect, it } from 'vitest';
import { DIALECTS } from '../src/content/archive/index.ts';
import type { DialectVariant } from '../src/content/archive/schema.ts';
import { dialectGlyphs, isoWeekKey, variantFor } from '../src/glyphs/dialect.ts';
import { GLYPHS } from '../src/glyphs/glyphs.ts';

const v = (id: string, from: string): DialectVariant => ({ id, from, glyphs: [] });

describe('ISO weeks', () => {
  it('numbers weeks the ISO way, across year ends', () => {
    expect(isoWeekKey(2026, 11, 23)).toBe('2026-W48'); // Monday
    expect(isoWeekKey(2026, 11, 29)).toBe('2026-W48'); // Sunday
    expect(isoWeekKey(2026, 11, 30)).toBe('2026-W49');
    expect(isoWeekKey(2026, 1, 1)).toBe('2026-W01'); // a Thursday
    expect(isoWeekKey(2025, 12, 29)).toBe('2026-W01'); // Monday before it
    expect(isoWeekKey(2027, 1, 1)).toBe('2026-W53'); // 2026 has 53 weeks
    expect(isoWeekKey(2027, 1, 4)).toBe('2027-W01');
  });
});

describe('weekly variant selection', () => {
  const vs = [v('c', '2026-W50'), v('a', '2026-W48'), v('b', '2026-W49'), v('z', '2027-W02')];
  it('uses base shapes before the first variant', () => {
    expect(variantFor(vs, '2026-W47')).toBeNull();
    expect(variantFor([], '2026-W48')).toBeNull();
  });
  it('picks the latest variant whose week has started, whatever the file order', () => {
    expect(variantFor(vs, '2026-W48')?.id).toBe('a');
    expect(variantFor(vs, '2026-W49')?.id).toBe('b');
    expect(variantFor(vs, '2026-W50')?.id).toBe('c');
    expect(variantFor(vs, '2026-W53')?.id).toBe('c');
    expect(variantFor(vs, '2027-W01')?.id).toBe('c');
    expect(variantFor(vs, '2027-W02')?.id).toBe('z');
  });
  it('ignores malformed weeks', () => {
    expect(variantFor([v('bad', 'soon')], '2026-W48')).toBeNull();
  });
});

describe('shipped dialect data', () => {
  it('has at least four weekly variants from 2026-W48, each keeping every number', () => {
    const weeks = DIALECTS.map((d) => d.from);
    expect(DIALECTS.length).toBeGreaterThanOrEqual(4);
    expect(weeks).toContain('2026-W48');
    expect(new Set(DIALECTS.map((d) => d.id)).size).toBe(DIALECTS.length);
    expect(new Set(weeks).size).toBe(weeks.length);
    for (const d of DIALECTS) {
      expect(d.from).toMatch(/^\d{4}-W\d{2}$/);
      for (const g of d.glyphs) {
        expect(g.value).toBeGreaterThanOrEqual(0);
        expect(g.value).toBeLessThanOrEqual(9);
        expect(g.d).toMatch(/^M[\d.\sMLHVAZ-]+$/);
      }
      const set = dialectGlyphs(d);
      expect(set.map((g) => g.value)).toEqual(GLYPHS.map((g) => g.value));
      expect(set.map((g) => g.name)).toEqual(GLYPHS.map((g) => g.name));
    }
  });
  it('falls back to the base shapes for glyphs a variant leaves out', () => {
    expect(dialectGlyphs(null)).toEqual(GLYPHS);
    expect(dialectGlyphs(v('empty', '2026-W48'))[0].d).toBe(GLYPHS[0].d);
  });
});
