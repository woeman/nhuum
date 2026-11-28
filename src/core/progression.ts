// Permanent progression, derived from the completion log. Four axes:
// Mastery (per ritual and difficulty), Covenant (from covenant.ts),
// Clearance (eligible tributes) and Assimilation (every contact with the
// Constant). Counters only ever rise, so unlocks never need to be revoked.

import lore from '../content/lore.json';
import type { CovenantState } from './covenant.ts';
import type { CompletionRecord, Save } from './storage.ts';

export interface LoreRecord {
  id: string;
  kind: string;
  title: string;
  from: string;
  chrono: number;
  unlock: { type: string; n?: number; ritual?: string; difficulty?: string; condition?: string };
  asset?: string;
  body: string[];
}
export const LORE: LoreRecord[] = lore.records as LoreRecord[];

export interface MasteryCell {
  solved: number;
  bestMs: number | null;
  totalMs: number;
  hints: number;
  noHint: number;
}

export interface Progress {
  clearance: number;
  assimilation: number;
  stage: number;
  stageName: string;
  nextStageAt: number | null;
  native: number;
  replays: number;
  mastery: Record<string, Record<string, MasteryCell>>;
  byRitual: Record<string, number>;
  byDifficulty: Record<string, number>;
  solvedKeys: Set<string>;
}

/** Assimilation stages: how deep the contact runs. Purely narrative and atmospheric. */
export const STAGES: Array<{ at: number; name: string }> = [
  { at: 0, name: 'Uncontacted' },
  { at: 6, name: 'Listening' },
  { at: 18, name: 'Receptive' },
  { at: 40, name: 'Attuned' },
  { at: 75, name: 'Synchronised' },
  { at: 130, name: 'Counted' },
];

/** Points of contact for one completion. */
export function contact(c: Pick<CompletionRecord, 'eligible' | 'numerals'>): number {
  return (c.eligible ? 2 : 1) + (c.numerals === 'native' ? 1 : 0);
}

export function computeProgress(completions: readonly CompletionRecord[]): Progress {
  const mastery: Progress['mastery'] = {};
  const byRitual: Record<string, number> = {};
  const byDifficulty: Record<string, number> = {};
  const solvedKeys = new Set<string>();
  let clearance = 0;
  let assimilation = 0;
  let native = 0;
  let replays = 0;
  for (const c of completions) {
    assimilation += contact(c);
    if (!c.eligible) {
      replays++;
      continue;
    }
    if (solvedKeys.has(c.key)) continue;
    solvedKeys.add(c.key);
    clearance++;
    if (c.numerals === 'native') native++;
    byRitual[c.ritual] = (byRitual[c.ritual] ?? 0) + 1;
    byDifficulty[c.difficulty] = (byDifficulty[c.difficulty] ?? 0) + 1;
    const m = ((mastery[c.ritual] ??= {})[c.difficulty] ??= { solved: 0, bestMs: null, totalMs: 0, hints: 0, noHint: 0 });
    m.solved++;
    m.totalMs += c.elapsedMs;
    m.hints += c.hints;
    if (!c.hints) m.noHint++;
    if (c.elapsedMs > 0 && (m.bestMs === null || c.elapsedMs < m.bestMs)) m.bestMs = c.elapsedMs;
  }
  let stage = 0;
  for (let k = 0; k < STAGES.length; k++) if (assimilation >= STAGES[k].at) stage = k;
  return {
    clearance,
    assimilation,
    stage,
    stageName: STAGES[stage].name,
    nextStageAt: STAGES[stage + 1]?.at ?? null,
    native,
    replays,
    mastery,
    byRitual,
    byDifficulty,
    solvedKeys,
  };
}

/** Whether a record's rule is met now. Conditions are latched through save.flags. */
export function meets(rec: LoreRecord, p: Progress, flags: Record<string, number>): boolean {
  const u = rec.unlock;
  switch (u.type) {
    case 'clearance':
      return p.clearance >= (u.n ?? 1);
    case 'ritual':
      return (p.byRitual[u.ritual ?? ''] ?? 0) >= (u.n ?? 1);
    case 'difficulty':
      return (p.byDifficulty[u.difficulty ?? ''] ?? 0) >= (u.n ?? 1);
    case 'native':
      return p.native >= (u.n ?? 1);
    case 'assimilation':
      return p.assimilation >= (u.n ?? 1);
    case 'condition':
      return !!flags[`seen:${u.condition}`];
    default:
      return false;
  }
}

/** A short "how to unlock" hint for a sealed record, without spoilers. */
export function sealedHint(rec: LoreRecord, p: Progress): string {
  const u = rec.unlock;
  const left = (have: number) => Math.max(1, (u.n ?? 1) - have);
  switch (u.type) {
    case 'clearance': {
      const n = left(p.clearance);
      return `${n} more tribute${n === 1 ? '' : 's'}`;
    }
    case 'ritual':
      return `Complete ${u.ritual === 'order' ? 'the Order' : u.ritual === 'tribute' ? 'the Tribute' : 'the Conduit'}`;
    case 'difficulty':
      return `Complete a ${u.difficulty} tribute`;
    case 'native': {
      const n = left(p.native);
      return `${n} tribute${n === 1 ? '' : 's'} in Native numerals`;
    }
    case 'assimilation':
      return 'Deeper contact';
    case 'condition':
      return 'Sealed by circumstance';
    default:
      return 'Sealed';
  }
}

/** Latch covenant conditions the player has experienced, and unlock every record now due. Returns new ids. */
export function updateUnlocks(save: Save, p: Progress, cov: CovenantState, now: number): string[] {
  if (cov.condition === 'unstable') save.flags['seen:unstable'] ??= now;
  if (cov.recoveries > 0) save.flags['seen:recovered'] ??= now;
  if (cov.lapses > 0) save.flags['seen:lapsed'] ??= now;
  const fresh: string[] = [];
  for (const rec of LORE) {
    if (save.unlocked[rec.id]) continue;
    if (meets(rec, p, save.flags)) {
      save.unlocked[rec.id] = now;
      fresh.push(rec.id);
    }
  }
  return fresh;
}

export function personalise(text: string, callsign: string): string {
  const name = callsign.trim() || 'Officer';
  return text.replace(/\{CALLSIGN\}/g, name.toUpperCase()).replace(/\{callsign\}/g, name);
}
