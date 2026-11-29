// The puzzle banks live outside the main script, in two parts per ritual
// (split at build time from src/content/banks/*.json by vite.config.ts):
//
//   ?core       every puzzle without its stored solution or ratings. The
//               page preloads these, and the app waits for them before it
//               starts, so every pick, seal and count reads `ritual.puzzles`
//               synchronously and sees the whole bank from the first frame.
//   ?solutions  each puzzle's stored solution, by id. Only a board needs one
//               (checking, hints, a Conduit layer's turn), so these load
//               after the first screen is up; opening a board waits for them.
//
// Why: the banks hold 3,430 puzzles and change far less often than the code.
// Kept out of the main script, a code-only deploy downloads only the code; the
// split keeps the first visit as light as it was with a quarter of the puzzles.
// The service worker caches every part like any other built file and the
// native apps ship them in the bundle, so offline play is unchanged.

import { LAB_RITUALS, RITUALS } from './registry.ts';
import type { PuzzleBase } from './types.ts';

type Core = { default: { puzzles: PuzzleBase[] } };
type Solutions = { default: Record<string, unknown> };

const CORE: Record<string, () => Promise<Core>> = {
  tribute: () => import('../content/banks/tribute.json?core') as Promise<Core>,
  order: () => import('../content/banks/order.json?core') as Promise<Core>,
  conduit: () => import('../content/banks/conduit.json?core') as Promise<Core>,
  precedence: () => import('../content/banks/precedence.json?core') as Promise<Core>,
  redaction: () => import('../content/banks/redaction.json?core') as Promise<Core>,
};
const SOLUTIONS: Record<string, () => Promise<Solutions>> = {
  tribute: () => import('../content/banks/tribute.json?solutions') as Promise<Solutions>,
  order: () => import('../content/banks/order.json?solutions') as Promise<Solutions>,
  conduit: () => import('../content/banks/conduit.json?solutions') as Promise<Solutions>,
  precedence: () => import('../content/banks/precedence.json?solutions') as Promise<Solutions>,
  redaction: () => import('../content/banks/redaction.json?solutions') as Promise<Solutions>,
};

/** One retry: a dropped connection on a slow network. */
const fetchOnce = async <T>(load: () => Promise<T>): Promise<T> => {
  try {
    return await load();
  } catch {
    return await load();
  }
};

/** Runs `job` once; a failure lets a later call try again. */
function once(job: () => Promise<void>): () => Promise<void> {
  let ready: Promise<void> | null = null;
  return () =>
    (ready ??= job().catch((e) => {
      ready = null;
      throw e;
    }));
}

const rituals = () => [...RITUALS, ...LAB_RITUALS];
let solved = false;

/** Every ritual's puzzles (without solutions). The app starts after this. */
export const loadBanks = once(async () => {
  await Promise.all(
    rituals().map(async (r) => {
      const load = CORE[r.id];
      if (!load || r.puzzles.length) return;
      r.puzzles.push(...(await fetchOnce(load)).default.puzzles);
    }),
  );
});

/** Every puzzle's stored solution. A board waits for this before it opens. */
export const loadSolutions = once(async () => {
  await loadBanks();
  await Promise.all(
    rituals().map(async (r) => {
      const load = SOLUTIONS[r.id];
      if (!load) return;
      const byId = (await fetchOnce(load)).default;
      for (const p of r.puzzles) (p as PuzzleBase & { solution?: unknown }).solution = byId[p.id];
    }),
  );
  solved = true;
});

/** True once every solution is in (boards can open at once). */
export const solutionsReady = () => solved;
