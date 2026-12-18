// Demonstrations are available on demand from Pause, Rules and Settings.
// Old per-ritual markers still describe which lessons the player has seen.
import type { App } from '../app.ts';
import type { Save } from '../core/storage.ts';
import { playReel, hasReel, type ReelResult } from '../fx/rite-reel.ts';
import { LAB_RITUALS, RITUALS } from '../puzzles/registry.ts';

export const riteFlag = (id: string) => `rite:${id}`;

/** The rituals that were live when the reels arrived: the only ones a veteran is excused. */
const VETERAN_KNOWN = new Set(['tribute', 'order', 'conduit']);

/**
 * Check whether the lesson is new, including saves made before reels were
 * added. This only records the one-time veteran marker. It never starts a reel.
 */
export function riteDue(save: Save, ritualId: string, now: number): boolean {
  const f = save.flags;
  if (!('rites:seen' in f)) {
    f['rites:seen'] = now;
    if (save.completions.length > 0) f['rites:veteran'] = now;
  }
  if (!hasReel(ritualId)) return false;
  if ((f['rites:veteran'] && VETERAN_KNOWN.has(ritualId)) || f[riteFlag(ritualId)] || f[`howto:${ritualId}`]) return false;
  return !save.completions.some((c) => c.ritual === ritualId);
}

const names = () => Object.fromEntries([...RITUALS, ...LAB_RITUALS].map((r) => [r.id, r.name]));

/** Plays one ritual's reel (or several). */
export function showRite(app: App, ids: string[], opts: { doneLabel?: string; extra?: { label: string; onClick: () => void } } = {}): Promise<ReelResult> {
  return playReel({ rituals: ids, names: names(), mode: app.settings.numerals, reduced: app.reducedMotion, ...opts });
}
