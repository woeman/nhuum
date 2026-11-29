import { describe, expect, it } from 'vitest';
import { freshSave, type CompletionRecord } from '../src/core/storage.ts';
import { SCENES, hasReel } from '../src/fx/rite-reel.ts';
import { LAB_RITUALS, RITUALS } from '../src/puzzles/registry.ts';
import { riteDue, riteFlag } from '../src/ui/first-rite.ts';

const NOW = 1_800_000_000_000;
const done = (ritual: string): CompletionRecord =>
  ({ sessionId: 's1', key: `${ritual}:x@1`, ritual, puzzleId: 'x', v: 1, difficulty: 'easy', at: NOW - 1000, elapsedMs: 1, hints: 0, numerals: 'dual', eligible: true }) as CompletionRecord;

describe('first-run reels', () => {
  it('has a reel for every shipped ritual, and for each lab ritual', () => {
    for (const r of [...RITUALS, ...LAB_RITUALS]) expect(hasReel(r.id), r.id).toBe(true);
    expect(hasReel('nonesuch')).toBe(false);
    expect(Object.keys(SCENES).sort()).toEqual([...RITUALS, ...LAB_RITUALS].map((r) => r.id).sort());
  });

  it('plays for a brand-new player, once per ritual', () => {
    const s = freshSave(NOW);
    expect(riteDue(s, 'tribute', NOW)).toBe(true);
    s.flags[riteFlag('tribute')] = NOW;
    expect(riteDue(s, 'tribute', NOW)).toBe(false);
    expect(riteDue(s, 'order', NOW)).toBe(true);
  });

  it('still teaches a new player each ritual after their first tribute', () => {
    const s = freshSave(NOW);
    riteDue(s, 'tribute', NOW); // first open stamps them as new
    s.completions.push(done('tribute'));
    expect(riteDue(s, 'tribute', NOW)).toBe(false);
    expect(riteDue(s, 'conduit', NOW)).toBe(true);
  });

  it('never plays uninvited for players who already had tributes', () => {
    const s = freshSave(NOW);
    s.completions.push(done('tribute'));
    expect(riteDue(s, 'conduit', NOW)).toBe(false);
    expect(s.flags['rites:veteran']).toBe(NOW);
    expect(riteDue(s, 'order', NOW + 1)).toBe(false);
  });

  it('still teaches a veteran the Precedence once, unless they answered one in the lab', () => {
    const s = freshSave(NOW);
    s.completions.push(done('tribute'));
    expect(riteDue(s, 'order', NOW)).toBe(false);
    expect(riteDue(s, 'precedence', NOW)).toBe(true);
    s.flags[riteFlag('precedence')] = NOW;
    expect(riteDue(s, 'precedence', NOW)).toBe(false);
    const lab = freshSave(NOW);
    lab.completions.push(done('precedence'));
    expect(riteDue(lab, 'precedence', NOW)).toBe(false);
  });

  it('skips a ritual whose older written lesson was already shown', () => {
    const s = freshSave(NOW);
    s.flags['howto:order'] = NOW - 5;
    expect(riteDue(s, 'order', NOW)).toBe(false);
    expect(riteDue(s, 'tribute', NOW)).toBe(true);
  });

  it('touches nothing but flags', () => {
    const s = freshSave(NOW);
    s.completions.push(done('order'));
    const before = JSON.stringify({ ...s, flags: {} });
    riteDue(s, 'tribute', NOW);
    expect(JSON.stringify({ ...s, flags: {} })).toBe(before);
  });
});
