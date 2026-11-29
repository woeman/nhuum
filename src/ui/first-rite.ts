// The first time someone opens each ritual, the terminal shows it being done:
// a short, near-wordless reel (src/fx/rite-reel.ts) over the dimmed board.
// It plays once per ritual. The Rules sheet on the play screen can play it
// again, and Settings can play all of them back to back.
//
// Who never sees it uninvited:
//  - anyone who has finished that ritual before;
//  - anyone who saw the older written lesson for it (flag howto:<id>);
//  - anyone who already had tributes on this device when the reels arrived
//    (flag rites:veteran, stamped once), for the rituals they already knew
//    then. A ritual added later (The Precedence) still plays once for them.
//    They can watch any of them from Settings.

import type { App } from '../app.ts';
import type { Save } from '../core/storage.ts';
import { playReel, hasReel, type ReelResult } from '../fx/rite-reel.ts';
import type { Ritual } from '../puzzles/types.ts';
import { LAB_RITUALS, RITUALS } from '../puzzles/registry.ts';

export const riteFlag = (id: string) => `rite:${id}`;

/** The rituals that were live when the reels arrived: the only ones a veteran is excused. */
const VETERAN_KNOWN = new Set(['tribute', 'order', 'conduit']);

/**
 * Decides whether a ritual's reel should play by itself, stamping the
 * one-time veteran check on the save as a side effect. Pure apart from that.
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

/**
 * Plays the reel for a ritual if it is due. Resolves true if it played.
 * `rules` opens the written rules, offered at the end of the reel.
 */
export async function firstRite(app: App, ritual: Ritual<any, any>, rules?: () => void): Promise<boolean> {
  if (!riteDue(app.save, ritual.id, app.now)) {
    app.persist();
    return false;
  }
  app.save.flags[riteFlag(ritual.id)] = app.now;
  app.persist();
  await showRite(app, [ritual.id], { extra: rules ? { label: 'Rules', onClick: rules } : undefined });
  return true;
}
