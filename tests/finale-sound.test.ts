import { afterEach, describe, expect, it, vi } from 'vitest';
import { playFinale, type FinaleTheme } from '../src/audio/finale.ts';
import { buzz, setHapticDriver } from '../src/core/haptics.ts';

function render(theme: FinaleTheme, kind: number, seed: number, duration: number) {
  const pitch: number[] = [];
  const ends: number[] = [];
  const fade = vi.fn();
  let first = true;
  const param = () => ({
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
  });
  const gain = () => {
    const p = param();
    if (first) p.linearRampToValueAtTime = fade;
    first = false;
    return { gain: p, connect() { return this; }, disconnect() {} };
  };
  const ctx = {
    currentTime: 0,
    state: 'running',
    createGain: gain,
    createOscillator: () => ({
      frequency: { ...param(), setValueAtTime(hz: number) { pitch.push(hz); } },
      connect(node: AudioNode) { return node; },
      start() {},
      stop(at: number) { ends.push(at); },
    }),
  };
  const stop = playFinale(ctx as unknown as BaseAudioContext, {} as AudioNode, theme, kind, seed, duration);
  return { pitch, ends, fade, stop, ctx };
}

describe('final move feedback', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    setHapticDriver(null);
  });

  it('gives all 24 finales distinct, replayable voices that finish inside their animation', () => {
    const contours = new Set<string>();
    for (const theme of ['swiss', 'archive', 'ink', 'glass'] as const) {
      for (let kind = 0; kind < 6; kind++) {
        const { pitch, ends } = render(theme, kind, 17, 4800);
        expect(pitch).toEqual(render(theme, kind, 17, 4800).pitch);
        expect(pitch).not.toEqual(render(theme, kind, 18, 4800).pitch);
        expect(pitch.every((hz) => hz > 30 && hz < 2200)).toBe(true);
        expect(ends.every((t) => t > 0 && t < 4.801)).toBe(true);
        contours.add(pitch.join(','));
      }
    }
    expect(contours.size).toBe(24);
  });

  it('uses fewer notes for a short solve and releases them only once on skip', () => {
    const { ctx, pitch, ends, fade, stop } = render('ink', 1, 1, 900);
    expect(pitch.length).toBeLessThan(render('ink', 1, 1, 4800).pitch.length);
    ctx.currentTime = .2;
    stop();
    stop();
    expect(fade).toHaveBeenCalledTimes(1);
    expect(ends).toHaveLength(pitch.length * 2);
    expect(ends.slice(pitch.length).every((t) => t <= .24)).toBe(true);
  });

  it('limits repeated vibration while leaving composed patterns intact', () => {
    const driver = vi.fn();
    setHapticDriver(driver);
    let ms = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => ms);
    buzz(6);
    ms = 30;
    buzz(6);
    ms = 70;
    buzz(6);
    buzz(30);
    buzz(30);
    buzz([10, 90, 28]);
    expect(driver.mock.calls).toEqual([[[6]], [[6]], [[30]], [[10, 90, 28]]]);
  });
});
