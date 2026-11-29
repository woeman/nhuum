// Permanent progression, derived from the completion log. Axes:
// - Clearance: eligible tributes (first solves of a puzzle version), which set
//   the Movement, the Clearance rank and the main story's sequence.
// - Reach: how far the Constant reaches into you (every contact counts).
// - Behaviour: how the player plays ("sealed by circumstance").
// - Mastery: per-ritual tables, plus the optional elite metrics of the upper ranks.
// - Fluency: tributes solved entirely in one numeral mode.
// Counters only ever rise (or unlocks are latched), so unlocks are never revoked.

import { RECORDS, type ArchiveRecord, type Behaviour, type MasteryMetric, type Movement, type UnlockRule } from '../content/archive/index.ts';
import type { CovenantState } from './covenant.ts';
import type { CompletionRecord, NumeralMode, Save } from './storage.ts';
import { dateKey, DAY_MS } from './time.ts';

export type LoreRecord = ArchiveRecord;
export const LORE: LoreRecord[] = RECORDS;

/** Unlock types from the retired lore.json, still accepted in package data. */
type LegacyRule = { type: 'clearance'; n: number } | { type: 'native'; n: number } | { type: 'assimilation'; n: number };
type AnyRule = UnlockRule | LegacyRule;

export interface MasteryCell {
  solved: number;
  bestMs: number | null;
  totalMs: number;
  hints: number;
  noHint: number;
}

export interface RankInfo {
  index: number;
  name: string;
  at: number;
  /** Tributes at which the next rank is granted; null at the last rank. */
  nextAt: number | null;
  nextName: string | null;
}

export interface Progress {
  /** Eligible tributes paid. */
  clearance: number;
  movement: Movement;
  rank: RankInfo;
  /** Reach points: how far the Constant reaches into you. */
  reach: number;
  /** Old name for `reach`. */
  assimilation: number;
  /** Reach stage index (0–5), name and the points at which the next begins. */
  stage: number;
  stageName: string;
  nextStageAt: number | null;
  /** Tributes solved in Native (or Dialect) numerals, start to finish. Same as fluency.native. */
  native: number;
  replays: number;
  mastery: Record<string, Record<string, MasteryCell>>;
  byRitual: Record<string, number>;
  byDifficulty: Record<string, number>;
  behaviour: Record<Behaviour, number>;
  /** The upper ranks' metrics. See computeProgress for the exact thresholds. */
  masteryMetrics: Record<MasteryMetric, number>;
  /** Pure-mode tributes per tier; a higher tier counts toward the lower ones. */
  fluency: { dual: number; native: number; dialect: number };
  solvedKeys: Set<string>;
  /** `ritual:puzzleId` for every puzzle answered at any version (see App.answered). */
  answeredIds: Set<string>;
  /** Set by updateUnlocks: the save's unlock map, so hints can read the sequence without the save. */
  unlocked?: Record<string, number>;
}

// ------------------------------------------------------------------ movements and ranks

export const MOVEMENTS: Array<{ n: Movement; name: string; at: number }> = [
  { n: 1, name: 'The Room', at: 0 },
  { n: 2, name: 'The Voices', at: 10 },
  { n: 3, name: 'The Scale', at: 40 },
  { n: 4, name: 'The Self', at: 120 },
];

export function movementFor(clearance: number): Movement {
  let m: Movement = 1;
  for (const x of MOVEMENTS) if (clearance >= x.at) m = x.n;
  return m;
}

/** Clearance ranks by tributes paid. Gaps widen so the last few take months at any rhythm. */
export const RANKS: Array<{ at: number; name: string }> = [
  { at: 0, name: 'The Unwaking' },
  { at: 3, name: 'Ear Against the Hull' },
  { at: 10, name: 'One Who Counts in the Dark' },
  { at: 20, name: 'Keeper of the Small Sums' },
  { at: 40, name: 'Hollow Bearer' },
  { at: 65, name: 'The Quiet Ledger' },
  { at: 95, name: 'Tongue of Clicks' },
  { at: 130, name: 'Lantern Over Orrin' },
  { at: 180, name: 'The Unfalling' },
  { at: 240, name: 'Bearing Forty-One' },
  { at: 310, name: 'Debt Made Flesh' },
  { at: 400, name: 'Nhuum' },
];

export function rankFor(clearance: number): RankInfo {
  let i = 0;
  for (let k = 0; k < RANKS.length; k++) if (clearance >= RANKS[k].at) i = k;
  const next = RANKS[i + 1];
  return { index: i, name: RANKS[i].name, at: RANKS[i].at, nextAt: next?.at ?? null, nextName: next?.name ?? null };
}

// ------------------------------------------------------------------ reach

/** Reach stages: how far the Constant reaches into you. Narrative and atmospheric only. */
export const REACH_STAGES: Array<{ at: number; name: string; line: string }> = [
  { at: 0, name: 'Untouched', line: 'No contact logged. The scope is clear.' },
  { at: 6, name: 'At the hull', line: 'Tapping noted at the outer plating. Not yours, presumably.' },
  { at: 18, name: 'In the walls', line: 'The walls are counting. Maintenance has been informed.' },
  { at: 40, name: 'In the hands', line: 'You have started tapping. Please log the numbers.' },
  { at: 75, name: 'Behind the eyes', line: 'The glyphs now read faster than the numerals. This is noted.' },
  { at: 130, name: 'Counted', line: 'The census includes you. Nobody filed it.' },
];
/** Old name for REACH_STAGES. */
export const STAGES = REACH_STAGES;

/** Reach points for one completion: +1 per solve, +1 if a tribute, +1 in Native or Dialect numerals. */
export function contact(c: Pick<CompletionRecord, 'eligible' | 'numerals'>): number {
  return (c.eligible ? 2 : 1) + (c.numerals === 'native' || c.numerals === 'dialect' ? 1 : 0);
}

// ------------------------------------------------------------------ the derivation

const FLUENCY_RANK: Record<NumeralMode, number> = { translated: 0, dual: 1, native: 2, dialect: 3 };
const LATE_FROM = 0;
const LATE_TO = 4; // inclusive: 00:00–04:59
const GAP_MS = 7 * DAY_MS;
const SWIFT_MS = 6 * 60_000;
const STEADY_BAND = 0.25;
const STEADY_MIN_SAMPLES = 3;
const upper = (d: string) => d === 'medium' || d === 'hard';

/** The mode a completion was solved in start to finish. Saves from before mode tracking trust the finishing mode. */
const pureOf = (c: CompletionRecord): NumeralMode | null => (c.pureMode === undefined ? c.numerals : c.pureMode);
const hourOf = (c: CompletionRecord) => c.hour ?? new Date(c.at).getHours();

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/**
 * Derive progress from the completion log (in the order it was recorded).
 *
 * Behaviour counters (tributes are eligible first solves):
 * - no-hints: tributes with no hints.
 * - late-hour: tributes finished 00:00–04:59 local time.
 * - replay: solves of puzzles already paid.
 * - streak-gap: returns after 7 or more days with no solve at all.
 * - same-ritual: longest run of consecutive tributes of one ritual.
 *
 * Mastery metrics (the upper ranks):
 * - conduit-clean: Conduit tributes at medium or hard with 0 errors and 0 hints.
 * - order-steady: longest run of consecutive Sudoku (Order) tributes, each with no
 *   hints and within 25% of your median hint-free Sudoku tribute time at that
 *   difficulty (the quick 6×6 counts as its own difficulty). A difficulty needs 3 such tributes before it has a median; until
 *   then its tributes break the run.
 * - tribute-swift: Kakuro (Tribute) tributes at medium or hard under 6 minutes with no hints.
 * - hard-clean: hard tributes of any ritual with 0 hints and 0 errors.
 * Completions recorded before error tracking (errors undefined) never count as clean.
 *
 * Fluency: tributes whose numeral mode never changed during the solve, counted
 * at that tier and every lower one (dialect ⊂ native ⊂ dual).
 */
export function computeProgress(completions: readonly CompletionRecord[]): Progress {
  const mastery: Progress['mastery'] = {};
  const byRitual: Record<string, number> = {};
  const byDifficulty: Record<string, number> = {};
  const solvedKeys = new Set<string>();
  const answeredIds = new Set<string>();
  const behaviour: Record<Behaviour, number> = { 'no-hints': 0, 'late-hour': 0, replay: 0, 'streak-gap': 0, 'same-ritual': 0 };
  const metrics: Record<MasteryMetric, number> = { 'conduit-clean': 0, 'order-steady': 0, 'tribute-swift': 0, 'hard-clean': 0 };
  const fluency = { dual: 0, native: 0, dialect: 0 };
  const tributes: CompletionRecord[] = [];
  let clearance = 0;
  let reach = 0;
  let lastAt: number | null = null;
  let runRitual = '';
  let run = 0;

  for (const c of completions) {
    // A lab solve only marks its puzzle answered: no reach, clearance, counters or streaks.
    if (c.lab) {
      solvedKeys.add(c.key);
      answeredIds.add(c.key.split('@')[0]);
      continue;
    }
    reach += contact(c);
    if (lastAt !== null && c.at - lastAt >= GAP_MS) behaviour['streak-gap']++;
    lastAt = lastAt === null ? c.at : Math.max(lastAt, c.at);
    if (!c.eligible) {
      behaviour.replay++;
      continue;
    }
    if (solvedKeys.has(c.key)) continue;
    solvedKeys.add(c.key);
    answeredIds.add(c.key.split('@')[0]);
    tributes.push(c);
    clearance += tributeWeight(c);
    byRitual[c.ritual] = (byRitual[c.ritual] ?? 0) + 1;
    byDifficulty[c.difficulty] = (byDifficulty[c.difficulty] ?? 0) + 1;
    const m = ((mastery[c.ritual] ??= {})[c.difficulty] ??= { solved: 0, bestMs: null, totalMs: 0, hints: 0, noHint: 0 });
    m.solved++;
    m.totalMs += c.elapsedMs;
    m.hints += c.hints;
    if (!c.hints) m.noHint++;
    if (c.elapsedMs > 0 && (m.bestMs === null || c.elapsedMs < m.bestMs)) m.bestMs = c.elapsedMs;

    if (!c.hints) behaviour['no-hints']++;
    const hr = hourOf(c);
    if (hr >= LATE_FROM && hr <= LATE_TO) behaviour['late-hour']++;
    run = c.ritual === runRitual ? run + 1 : 1;
    runRitual = c.ritual;
    behaviour['same-ritual'] = Math.max(behaviour['same-ritual'], run);

    const clean = !c.hints && c.errors === 0;
    if (c.ritual === 'conduit' && upper(c.difficulty) && clean) metrics['conduit-clean']++;
    if (c.ritual === 'tribute' && upper(c.difficulty) && !c.hints && c.elapsedMs > 0 && c.elapsedMs < SWIFT_MS) metrics['tribute-swift']++;
    if (c.difficulty === 'hard' && clean) metrics['hard-clean']++;

    const pure = pureOf(c);
    const tier = pure ? FLUENCY_RANK[pure] : 0;
    if (tier >= 1) fluency.dual++;
    if (tier >= 2) fluency.native++;
    if (tier >= 3) fluency.dialect++;
  }

  // order-steady: runs against the median of each difficulty (the quick 6×6
  // grid keeps its own median, so it never drags the 9×9 one down).
  const steady = tributes.filter((c) => c.ritual === 'order');
  const pace = (c: CompletionRecord) => (c.puzzleId?.startsWith('order-6') ? `${c.difficulty}:6x6` : c.difficulty);
  const samples: Record<string, number[]> = {};
  for (const c of steady) if (!c.hints && c.elapsedMs > 0) (samples[pace(c)] ??= []).push(c.elapsedMs);
  const medians: Record<string, number> = {};
  for (const [d, xs] of Object.entries(samples)) if (xs.length >= STEADY_MIN_SAMPLES) medians[d] = median(xs);
  let steadyRun = 0;
  for (const c of steady) {
    const med = medians[pace(c)];
    const ok = med !== undefined && !c.hints && c.elapsedMs > 0 && Math.abs(c.elapsedMs - med) <= STEADY_BAND * med;
    steadyRun = ok ? steadyRun + 1 : 0;
    metrics['order-steady'] = Math.max(metrics['order-steady'], steadyRun);
  }

  let stage = 0;
  for (let k = 0; k < REACH_STAGES.length; k++) if (reach >= REACH_STAGES[k].at) stage = k;
  return {
    clearance,
    movement: movementFor(clearance),
    rank: rankFor(clearance),
    reach,
    assimilation: reach,
    stage,
    stageName: REACH_STAGES[stage].name,
    nextStageAt: REACH_STAGES[stage + 1]?.at ?? null,
    native: fluency.native,
    replays: behaviour.replay,
    mastery,
    byRitual,
    byDifficulty,
    behaviour,
    masteryMetrics: metrics,
    fluency,
    solvedKeys,
    answeredIds,
  };
}

// ------------------------------------------------------------------ clearance weight

/**
 * A layer below the first in a descent (depth 2 or more) counts as half a
 * tribute toward clearance (Will, Nov 29 2026), so one long sitting cannot
 * race through the easy and medium ramp. It still presses a seal, plays the
 * acceptance and counts as answered like any other tribute.
 */
export const LAYER_WEIGHT = 0.5;
export const tributeWeight = (c: Pick<CompletionRecord, 'depth'>) => (c.depth && c.depth > 1 ? LAYER_WEIGHT : 1);

/** Clearance as shown: whole numbers as they are, a half as ½ (7½). */
export function formatClearance(n: number): string {
  const whole = Math.floor(n + 1e-9);
  return n - whole >= 0.25 ? `${whole || ''}½` : String(whole);
}

/** Tributes still owed, counted in whole tributes for display. */
export const wholeTributes = (n: number) => Math.max(1, Math.ceil(n - 1e-9));

// ------------------------------------------------------------------ the sequence (main story)

/** How many sequence records the clearance has earned: one at the first tribute, then one more every third. */
export const sequenceAllowance = (clearance: number) => (clearance >= 1 ? 1 + Math.floor(clearance / 3) : 0);

const MOVE_AT: Record<Movement, number> = { 1: 0, 2: 10, 3: 40, 4: 120 };

/** Every sequence record, in queue order: movement, then seq, then id. */
export function sequenceQueue(records: readonly LoreRecord[] = LORE): LoreRecord[] {
  return records.filter((r) => r.unlock.type === 'sequence').sort((a, b) => a.movement - b.movement || (a.seq ?? 1e9) - (b.seq ?? 1e9) || a.id.localeCompare(b.id));
}

/** Tributes until sealed sequence record `k` (0 = next in the queue) opens, given U sequence records already open. */
function tributesUntil(clearance: number, opened: number, k: number, movement: Movement): number {
  const t = Math.max(clearance + 1, 1, 3 * (opened + k), MOVE_AT[movement] ?? 0);
  return t - clearance;
}

/** Tributes until the next main-story record opens, or null when the queue is dry (later packages refill it). */
export function nextSequenceIn(p: Pick<Progress, 'clearance'>, save: Pick<Save, 'unlocked'>, records: readonly LoreRecord[] = LORE): number | null {
  const q = sequenceQueue(records);
  const opened = q.filter((r) => save.unlocked[r.id]).length;
  const next = q.find((r) => !save.unlocked[r.id]);
  return next ? tributesUntil(p.clearance, opened, 0, next.movement) : null;
}

// ------------------------------------------------------------------ rules

/**
 * Whether a record's rule is met now. Conditions and mastery sightings are latched
 * through flags. `sequence` records depend on the queue, so they are opened only by
 * updateUnlocks (this returns false for them).
 */
export function meets(rec: LoreRecord, p: Progress, flags: Record<string, number>, unlocked: Record<string, number> = {}, records: readonly LoreRecord[] = LORE): boolean {
  const u = rec.unlock as AnyRule;
  const n = 'n' in u && typeof u.n === 'number' ? u.n : 1;
  switch (u.type) {
    case 'sequence':
      return false;
    case 'tribute':
    case 'clearance':
      return p.clearance >= n;
    case 'ritual':
      return (p.byRitual[u.ritual] ?? 0) >= n;
    case 'difficulty':
      return (p.byDifficulty[u.difficulty] ?? 0) >= n;
    case 'condition':
      return !!flags[`seen:${u.condition}`];
    case 'behaviour':
      return (p.behaviour[u.behaviour] ?? 0) >= n;
    case 'mastery':
      return (p.masteryMetrics[u.metric] ?? 0) >= n;
    case 'fluency':
      return (p.fluency[u.tier] ?? 0) >= n;
    case 'native':
      return p.fluency.native >= n;
    case 'reach':
    case 'assimilation':
      return p.reach >= n;
    case 'chain': {
      const steps = records.filter((r) => r.id !== rec.id && r.chain?.id === u.chain);
      return steps.length > 0 && steps.every((r) => unlocked[r.id]);
    }
    default:
      return false;
  }
}

const RITUAL_NAMES: Record<string, string> = { tribute: 'the Tribute', order: 'the Order', conduit: 'the Conduit' };
const plural = (x: number, one: string, many = `${one}s`) => {
  const n = wholeTributes(x);
  return `${n} more ${n === 1 ? one : many}`;
};

/** A short "how to unlock" hint for a sealed record, without spoilers. Pass the save for exact sequence counts. */
export function sealedHint(rec: LoreRecord, p: Progress, save?: Pick<Save, 'unlocked'> & Partial<Pick<Save, 'flags'>>, records: readonly LoreRecord[] = LORE): string {
  const u = rec.unlock as AnyRule;
  // Due, but today's release has gone.
  if (save?.flags && isHeld(rec.id, { flags: save.flags })) return 'Another day';
  const n = 'n' in u && typeof u.n === 'number' ? u.n : 1;
  const left = (have: number) => Math.max(1, n - have);
  switch (u.type) {
    case 'sequence': {
      const unlocked = save?.unlocked ?? p.unlocked;
      if (!unlocked) return 'Sealed in sequence';
      const q = sequenceQueue(records);
      const opened = q.filter((r) => unlocked[r.id]).length;
      const k = q.filter((r) => !unlocked[r.id]).findIndex((r) => r.id === rec.id);
      if (k < 0) return 'Sealed in sequence';
      return plural(tributesUntil(p.clearance, opened, k, rec.movement), 'tribute');
    }
    case 'tribute':
    case 'clearance':
      return plural(left(p.clearance), 'tribute');
    case 'ritual':
      return `${plural(left(p.byRitual[u.ritual] ?? 0), 'tribute')} in ${RITUAL_NAMES[u.ritual] ?? u.ritual}`;
    case 'difficulty':
      return plural(left(p.byDifficulty[u.difficulty] ?? 0), `${u.difficulty} tribute`);
    case 'condition':
    case 'behaviour':
      return 'Sealed by circumstance';
    case 'mastery':
      return 'Kept by the upper ranks';
    case 'fluency':
    case 'native': {
      const tier = u.type === 'native' ? 'native' : u.tier;
      const what = tier === 'dialect' ? "This week's dialect" : tier === 'native' ? 'Native numerals' : 'Dual numerals';
      const k = left(p.fluency[tier]);
      return k > 1 ? `${what}, start to finish (${k})` : `${what}, start to finish`;
    }
    case 'reach':
    case 'assimilation':
      return 'When it reaches further';
    case 'chain':
      return 'Follows the rest of its chain';
    default:
      return 'Sealed';
  }
}

/** How lore is released: at most `perDay` new entries per local day in `tz`. */
export interface ReleaseLimit {
  tz: string;
  perDay: number;
}

/** Lore released per local day, whatever the number of tributes (Will, Nov 29 2026: "don't crowd it out"). */
export const LORE_PER_DAY = 1;

/** Whether a first answer (any tribute) was paid on `now`'s local day. A day's release waits for one (Will, Nov 29 2026). */
export function tributeToday(save: Pick<Save, 'completions'>, now: number, tz: string): boolean {
  const today = dateKey(now, tz);
  return save.completions.some((c) => c.eligible && dateKey(c.at, tz) === today);
}

/** Nothing released yet today, and nothing will be until a tribute is paid. */
export const releaseAwaitsTribute = (save: Pick<Save, 'completions' | 'unlocked'>, now: number, tz: string) => releasedToday(save, now, tz) === 0 && !tributeToday(save, now, tz);

/** Flag that remembers when a sealed entry first became due, so the held queue is first-due, first-out. */
export const dueFlag = (id: string) => `due:${id}`;

/** Entries already released on `now`'s local day. */
export function releasedToday(save: Pick<Save, 'unlocked'>, now: number, tz: string): number {
  const today = dateKey(now, tz);
  return Object.values(save.unlocked).filter((t) => dateKey(t, tz) === today).length;
}

/**
 * Latch covenant conditions and mastery sightings, mark every entry whose time
 * has come as due, and release due entries in queue order. With a limit, no
 * more than `perDay` entries open on one local day; the rest wait, oldest due
 * first (main story before side records before terminal logs when they fell
 * due together). Returns the newly opened ids. Already-unlocked entries always
 * stay, whatever packages are added later.
 */
export function updateUnlocks(save: Save, p: Progress, cov: CovenantState, now: number, records: readonly LoreRecord[] = LORE, limit: ReleaseLimit | null = null): string[] {
  if (cov.condition === 'unstable') save.flags['seen:unstable'] ??= now;
  if (cov.recoveries > 0) save.flags['seen:recovered'] ??= now;
  if (cov.lapses > 0) save.flags['seen:lapsed'] ??= now;
  if (Object.values(p.masteryMetrics).some((v) => v > 0)) save.flags['seen:mastery'] ??= now;
  p.unlocked = save.unlocked;
  const fresh: string[] = [];
  // With a limit, nothing opens on a day without a tribute: entries that fall due wait for one.
  let budget = limit ? (tributeToday(save, now, limit.tz) ? Math.max(0, limit.perDay - releasedToday(save, now, limit.tz)) : 0) : Infinity;
  const q = sequenceQueue(records);
  const order = new Map(records.map((r, i) => [r.id, i]));
  const tier = (r: LoreRecord) => (r.unlock.type === 'sequence' ? 0 : r.id.startsWith('lg-') ? 2 : 1);
  const move = movementFor(p.clearance);

  // Repeat so chain finales see steps opened in this pass.
  for (let guard = 0; guard < records.length + 1; guard++) {
    const due: LoreRecord[] = [];
    // Main story: allowance minus what is already open, in queue order, up to the movement reached.
    let slots = sequenceAllowance(p.clearance) - q.filter((r) => save.unlocked[r.id]).length;
    for (const r of q) {
      if (slots <= 0 || r.movement > move) break;
      if (save.unlocked[r.id]) continue;
      due.push(r);
      slots--;
    }
    // Everything else whose rule is met.
    for (const rec of records) if (!save.unlocked[rec.id] && rec.unlock.type !== 'sequence' && meets(rec, p, save.flags, save.unlocked, records)) due.push(rec);
    for (const r of due) save.flags[dueFlag(r.id)] ??= now;
    if (!due.length || budget <= 0) break;
    due.sort((a, b) => save.flags[dueFlag(a.id)] - save.flags[dueFlag(b.id)] || tier(a) - tier(b) || (tier(a) === 0 ? q.indexOf(a) - q.indexOf(b) : order.get(a.id)! - order.get(b.id)!));
    const take = limit ? due.slice(0, budget) : due;
    for (const r of take) {
      save.unlocked[r.id] = now;
      delete save.flags[dueFlag(r.id)];
      fresh.push(r.id);
    }
    budget -= take.length;
  }
  return fresh;
}

/** Whether a sealed entry has come due but is held back by the daily limit. */
export const isHeld = (id: string, save: Pick<Save, 'flags'>) => dueFlag(id) in save.flags;

export function personalise(text: string, callsign: string): string {
  const name = callsign.trim() || 'Officer';
  return text.replace(/\{CALLSIGN\}/g, name.toUpperCase()).replace(/\{callsign\}/g, name);
}
