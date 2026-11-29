/**
 * One vibration call for the whole app. Patterns use the navigator.vibrate
 * shape: a number, or [buzz, pause, buzz, ...] in milliseconds.
 *
 * On the web this is navigator.vibrate (Android browsers; iOS Safari has none).
 * The native wrapper installs a driver that plays the same pattern through the
 * Taptic Engine / Android haptics, so iPhones finally feel the board.
 */
export type Pattern = number | number[];
export type HapticDriver = (pattern: number[]) => void;

let driver: HapticDriver | null = null;
export function setHapticDriver(d: HapticDriver | null) {
  driver = d;
}

export function buzz(pattern: Pattern): void {
  const steps = typeof pattern === 'number' ? [pattern] : pattern;
  if (!steps.length) return;
  if (driver) {
    try {
      driver(steps);
    } catch {
      /* the board still works without it */
    }
    return;
  }
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate(steps);
    } catch {
      /* unsupported */
    }
  }
}

/** How hard a single pulse of this length should land. */
export function weight(ms: number): 'light' | 'medium' | 'heavy' {
  if (ms < 15) return 'light';
  if (ms < 45) return 'medium';
  return 'heavy';
}

/** Splits a pattern into pulses with the time each starts at. */
export function schedule(steps: number[]): { at: number; ms: number }[] {
  const out: { at: number; ms: number }[] = [];
  let t = 0;
  steps.forEach((ms, i) => {
    if (i % 2 === 0 && ms > 0) out.push({ at: t, ms });
    t += Math.max(0, ms);
  });
  return out;
}
