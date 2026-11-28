// The notice board: one absurd, cryptic notice at a time on the Terminal,
// changing every ten minutes. The same notice for everyone in the same ten
// minutes; never explained.

import { NOTICES, type Notice } from './archive/index.ts';
import { mix } from './murmured.ts';

export const NOTICE_MS = 10 * 60_000;

/** The notice on the board at a moment (ms since epoch). Neighbouring slots never repeat. */
export function noticeAt(now: number, pool: readonly Notice[] = NOTICES): Notice | null {
  if (!pool.length) return null;
  const ordered = [...pool].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const slot = Math.floor(now / NOTICE_MS);
  const pick = (s: number) => mix(`nhuum:notice:${s}`) % ordered.length;
  let i = pick(slot);
  if (ordered.length > 1 && i === pick(slot - 1)) i = (i + 1) % ordered.length;
  return ordered[i];
}
