import { describe, expect, it } from 'vitest';
import { REEL_GAP, REEL_IDLE, reelMayPlay } from '../src/fx/window-reel.ts';

const base = { animated: true, full: true, focus: false, dim: 0, lowPower: false, idleFor: REEL_IDLE + 1, now: 1000, lastStart: -Infinity };

describe('the filmed window', () => {
  it('plays only on the Terminal, left alone, at full atmosphere', () => {
    expect(reelMayPlay(base)).toBe(true);
    expect(reelMayPlay({ ...base, idleFor: REEL_IDLE - 1 })).toBe(false);
    expect(reelMayPlay({ ...base, dim: 0.32 })).toBe(false);
    expect(reelMayPlay({ ...base, focus: true })).toBe(false);
    expect(reelMayPlay({ ...base, full: false })).toBe(false);
    expect(reelMayPlay({ ...base, animated: false })).toBe(false);
    expect(reelMayPlay({ ...base, lowPower: true })).toBe(false);
    expect(reelMayPlay(base, true)).toBe(false);
  });
  it('is rare', () => {
    expect(reelMayPlay({ ...base, lastStart: base.now - REEL_GAP + 5 })).toBe(false);
    expect(reelMayPlay({ ...base, lastStart: base.now - REEL_GAP })).toBe(true);
  });
});
