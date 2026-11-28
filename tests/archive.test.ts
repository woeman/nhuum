// The living archive: every shipped package passes the validator, the
// validator catches what it should, and the tapping rhythm is exact.
import { describe, expect, it } from 'vitest';
import { checkArchive, manifestIds, type PackageInput } from '../scripts/archive-check.ts';
import { readManifest, readPackages } from '../scripts/validate-archive.ts';
import { CLIP_LEAD, CLIP_TAIL, clipDuration, tapSchedule, TAP_GAPS } from '../src/audio/static-clip.ts';

const manifest = readManifest();
const NOTES = { 'CHANGELOG.md': '# x', 'CANON.md': '# x' };

const rec = (over: Record<string, unknown> = {}) => ({
  id: 'zz-001',
  tier: 'texture',
  movement: 1,
  seq: 1,
  kind: 'crew',
  title: 'A title',
  from: 'Someone',
  chrono: 4,
  unlock: { type: 'sequence' },
  body: ['A line.'],
  ...over,
});
const pkg = (files: Record<string, unknown>, name = '900-test'): PackageInput => ({
  name,
  files: { ...NOTES, ...Object.fromEntries(Object.entries(files).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)])) },
});
const run = (...packages: PackageInput[]) => checkArchive({ packages, manifest });
const has = (list: string[], text: string) => list.some((e) => e.includes(text));

describe('shipped packages', () => {
  it('have zero errors', () => {
    const r = checkArchive({ packages: readPackages(), manifest });
    expect(r.errors).toEqual([]);
    expect(r.counts.records).toBeGreaterThan(0);
  });
});

describe('validator', () => {
  it('accepts a minimal good package', () => {
    const r = run(pkg({ 'records.json': { records: [rec()] } }));
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
  });

  it('reports JSON that does not parse', () => {
    expect(has(run(pkg({ 'records.json': '{"records": [' })).errors, 'does not parse')).toBe(true);
  });

  it('reports missing fields, bad movement, bad tier and unknown kinds', () => {
    const { errors } = run(pkg({ 'records.json': { records: [rec({ title: undefined, movement: 5, tier: 'lore', kind: 'gossip' })] } }));
    expect(has(errors, 'title is required')).toBe(true);
    expect(has(errors, 'movement must be')).toBe(true);
    expect(has(errors, 'tier must be')).toBe(true);
    expect(has(errors, 'not in KINDS')).toBe(true);
  });

  it('reports duplicate ids across packages and across kinds', () => {
    const a = pkg({ 'records.json': { records: [rec()] } }, '900-a');
    const b = pkg({ 'murmured.json': { lines: [{ id: 'zz-001', text: 'Hello.' }] } }, '901-b');
    expect(has(run(a, b).errors, 'already used')).toBe(true);
  });

  it('needs seq on sequence records and valid unlock fields', () => {
    const { errors } = run(
      pkg({
        'records.json': {
          records: [
            rec({ seq: undefined }),
            rec({ id: 'zz-002', unlock: { type: 'ritual', ritual: 'sums', n: 1 } }),
            rec({ id: 'zz-003', unlock: { type: 'behaviour', behaviour: 'late-hour' } }),
            rec({ id: 'zz-004', unlock: { type: 'clearance', n: 3 } }),
          ],
        },
      }),
    );
    expect(has(errors, 'need a seq')).toBe(true);
    expect(has(errors, 'unlock ritual must be')).toBe(true);
    expect(has(errors, 'needs a whole n')).toBe(true);
    expect(has(errors, 'unknown unlock type "clearance"')).toBe(true);
  });

  it('checks chains: every step once, and a payoff', () => {
    const step = (k: number, of = 3) => rec({ id: `ch-${k}`, tier: 'chain', unlock: { type: 'tribute', n: k }, chain: { id: 'ramble', step: k, of } });
    const payoff = rec({ id: 'ch-pay', tier: 'chain', unlock: { type: 'chain', chain: 'ramble' } });
    expect(run(pkg({ 'records.json': { records: [step(1), step(2), step(3), payoff] } })).errors).toEqual([]);
    const gap = run(pkg({ 'records.json': { records: [step(1), step(3), payoff] } })).errors;
    expect(has(gap, 'step 2 missing')).toBe(true);
    expect(has(gap, 'incomplete')).toBe(true);
    expect(has(run(pkg({ 'records.json': { records: [step(1), step(2), step(3)] } })).errors, 'payoff is missing')).toBe(true);
    expect(has(run(pkg({ 'records.json': { records: [step(1), step(2, 4), step(3), payoff] } })).errors, 'disagree')).toBe(true);
  });

  it('checks assets, clips and art references', () => {
    const { errors } = run(
      pkg({
        'records.json': { records: [rec({ asset: 'no-such-art', clip: 'cl-missing' })] },
        'art.json': { art: [{ id: 'archive-ocean', record: 'nope', source: 'photograph', glyph: 11, status: 'placeholder' }] },
      }),
    );
    expect(has(errors, 'not in src/assets/manifest.ts')).toBe(true);
    expect(has(errors, 'not in any clips.json')).toBe(true);
    expect(has(errors, 'record "nope" does not exist')).toBe(true);
    expect(has(errors, 'glyph must be')).toBe(true);
  });

  it('checks murmured lines and clips', () => {
    const { errors } = run(
      pkg({
        'murmured.json': { lines: [{ id: 'mu-1', text: 'x'.repeat(121), at: '25:00' }] },
        'clips.json': { clips: [{ id: 'cl-1', taps: '64  0', transcript: [] }] },
      }),
    );
    expect(has(errors, 'max 120')).toBe(true);
    expect(has(errors, 'HH:MM')).toBe(true);
    expect(has(errors, 'taps must match')).toBe(true);
    expect(has(errors, 'transcript')).toBe(true);
  });

  it('checks dialect variants', () => {
    const glyphs = [...Array(9).keys()].map((value) => ({ value, d: 'M0 0h1' }));
    const { errors } = run(pkg({ 'dialect.json': { variants: [{ id: 'di-w1', from: '2026-48', glyphs: [...glyphs, { value: 3, d: '' }] }] } }));
    expect(has(errors, 'ISO week')).toBe(true);
    expect(has(errors, 'missing glyph values 9')).toBe(true);
    expect(has(errors, 'appears twice')).toBe(true);
  });

  it('warns on canon red flags, present-day "you are" and missing notes', () => {
    const p: PackageInput = { name: '900-x', files: { 'records.json': JSON.stringify({ records: [rec({ body: ['The god in the hull.', 'You are late again.'] })] }) } };
    const { errors, warnings } = run(p);
    expect(errors).toEqual([]);
    expect(has(warnings, 'red flag "god"')).toBe(true);
    expect(has(warnings, '"you are"')).toBe(true);
    expect(has(warnings, 'no CHANGELOG.md')).toBe(true);
  });

  it('reads ids from the manifest, including templated glyph ids', () => {
    const ids = manifestIds(manifest);
    expect(ids.has('archive-ocean')).toBe(true);
    expect(ids.has('terminal-bg')).toBe(true);
    expect(ids.has('glyph-0')).toBe(true);
  });
});

describe('tapping language', () => {
  it('"640" is six light taps, four light taps, then one heavy knock', () => {
    const ev = tapSchedule('640');
    expect(ev.map((e) => e.kind)).toEqual([...Array(10).fill('light'), 'heavy']);
    expect(ev.map((e) => e.digit)).toEqual([6, 6, 6, 6, 6, 6, 4, 4, 4, 4, 0]);
    const t = ev.map((e) => e.t);
    for (let k = 1; k < 6; k++) expect(t[k] - t[k - 1]).toBeCloseTo(TAP_GAPS.inDigit, 6);
    expect(t[6] - t[5]).toBeCloseTo(TAP_GAPS.betweenDigits, 6);
    expect(t[10] - t[9]).toBeCloseTo(TAP_GAPS.betweenDigits, 6);
    expect(t[0]).toBe(0);
  });

  it('puts a long pause between groups', () => {
    const ev = tapSchedule('1 1');
    expect(ev).toHaveLength(2);
    expect(ev[1].t - ev[0].t).toBeCloseTo(TAP_GAPS.betweenGroups, 6);
    expect(ev[1].group).toBe(1);
  });

  it('bounds the clip length', () => {
    expect(clipDuration({ taps: '1' })).toBeCloseTo(CLIP_LEAD + 0.05 + CLIP_TAIL, 6);
    expect(clipDuration({ taps: '640 640' })).toBeLessThan(20);
  });
});
