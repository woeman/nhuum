// The puzzle banks live in their own script files, outside the main bundle,
// one per ritual (src/content/banks/*.json). They are fetched in parallel with
// the rest of the page (index.html preloads them, see vite.config.ts) and
// loaded into each ritual before the app starts, so every pick, seal and count
// still reads `ritual.puzzles` synchronously.
//
// Why: the banks are about two thirds of the code by weight and change far
// less often than the code. In their own files, a deploy that changes only
// code downloads only the code; the service worker caches them like any other
// built file, and the native apps ship them in the bundle, so offline play is
// unchanged.

import { LAB_RITUALS, RITUALS } from './registry.ts';
import type { PuzzleBase } from './types.ts';

type Bank = { default: { puzzles: unknown[] } };
const SOURCES: Record<string, () => Promise<Bank>> = {
  tribute: () => import('../content/banks/tribute.json') as Promise<Bank>,
  order: () => import('../content/banks/order.json') as Promise<Bank>,
  conduit: () => import('../content/banks/conduit.json') as Promise<Bank>,
  precedence: () => import('../content/banks/precedence.json') as Promise<Bank>,
};

let ready: Promise<void> | null = null;

/** Loads every ritual's bank once; later calls return the same promise. */
export function loadBanks(): Promise<void> {
  ready ??= Promise.all(
    [...RITUALS, ...LAB_RITUALS].map(async (r) => {
      const source = SOURCES[r.id];
      if (!source || r.puzzles.length) return;
      let bank: Bank;
      try {
        bank = await source();
      } catch {
        bank = await source(); // one retry: a dropped connection on a slow network
      }
      r.puzzles.push(...(bank.default.puzzles as PuzzleBase[]));
    }),
  ).then(
    () => undefined,
    (e) => {
      ready = null; // let a later call try again
      throw e;
    },
  );
  return ready;
}
