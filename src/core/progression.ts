// Permanent progression, derived from the completion log. Axes:
// - Clearance: eligible tributes (first solves of a puzzle version), which set
//   the Clearance rank and how much of the main story has been earned.
// - Movement: how far the *released* story has got. Clearance only sets how far
//   it may go, so a long sitting never shows an ending before its beginning.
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
  /** The movement the player has been shown. From computeProgress it is what clearance allows; updateUnlocks holds it to the story. */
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
  /** Reach has passed the next stage, but the story has not caught up with it (set by updateUnlocks). */
  stageHeld?: boolean;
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

const stageFor = (reach: number) => REACH_STAGES.reduce((s, x, k) => (reach >= x.at ? k : s), 0);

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

  const stage = stageFor(reach);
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

/** Every sequence record as authored: movement, then seq, then id. The order they open in is storyAhead's. */
export function sequenceQueue(records: readonly LoreRecord[] = LORE): LoreRecord[] {
  return records.filter((r) => r.unlock.type === 'sequence').sort((a, b) => a.movement - b.movement || (a.seq ?? 1e9) - (b.seq ?? 1e9) || a.id.localeCompare(b.id));
}

/** The records that carry the story. The rest are texture: they give way while the story is behind. */
const isSpine = (r: LoreRecord) => r.tier !== 'texture';

type Opened = Readonly<Record<string, number>>;

/** The furthest movement any opened main-story record belongs to. */
const storyMovement = (q: readonly LoreRecord[], opened: Opened): Movement => q.reduce<Movement>((m, r) => (opened[r.id] && r.movement > m ? r.movement : m), 1);

/**
 * The next main-story record at this clearance.
 *
 * - Caught up: the current movement as authored, then texture left over from
 *   earlier movements. The last movement has no end to wait for, so it takes a
 *   leftover every other time.
 * - Clearance has reached a later movement: the rest of this movement's spine
 *   (backbone and chain records, in order), then the next movement's opening
 *   record. Texture steps aside and comes back as leftovers.
 *
 * So no movement ever opens before the spine of the one before it.
 */
function nextInStory(q: readonly LoreRecord[], opened: Opened, clearance: number): LoreRecord | undefined {
  const reached = movementFor(clearance);
  const at = storyMovement(q, opened);
  const sealed = q.filter((r) => !opened[r.id] && r.movement <= reached);
  if (at < reached) {
    const next = sealed.find((r) => r.movement <= at && isSpine(r)) ?? sealed.find((r) => r.movement > at);
    if (next) return next;
  }
  // A package can add spine to a movement already passed: it goes first.
  const missed = sealed.find((r) => r.movement < at && isSpine(r));
  if (missed) return missed;
  const current = sealed.find((r) => r.movement === at);
  const leftover = sealed.find((r) => r.movement < at);
  if (at === MOVEMENTS.length && leftover && q.filter((r) => opened[r.id]).length % 2) return leftover;
  return current ?? leftover;
}

/**
 * The next `count` sealed main-story records in the order they will open, each
 * with the clearance it needs (sooner than the player's own if already earned).
 */
export function storyAhead(clearance: number, opened: Opened, count = Infinity, records: readonly LoreRecord[] = LORE): Array<{ rec: LoreRecord; at: number }> {
  const q = sequenceQueue(records);
  const open: Record<string, number> = {};
  for (const r of q) if (opened[r.id]) open[r.id] = 1;
  const out: Array<{ rec: LoreRecord; at: number }> = [];
  for (let n = Object.keys(open).length; n < q.length && out.length < count; n++) {
    let at = Math.max(1, 3 * n);
    let rec = nextInStory(q, open, Math.max(clearance, at));
    // Everything reached is open: the next one waits for its movement.
    if (!rec) {
      const m = Math.min(...q.filter((r) => !open[r.id]).map((r) => r.movement));
      at = MOVEMENTS[m - 1].at;
      rec = nextInStory(q, open, at)!;
    }
    open[rec.id] = 1;
    out.push({ rec, at });
  }
  return out;
}

const tributesTo = (clearance: number, at: number) => Math.max(1, at - clearance);

/** Tributes until the next main-story record opens, or null when the queue is dry (later packages refill it). */
export function nextSequenceIn(p: Pick<Progress, 'clearance'>, save: Pick<Save, 'unlocked'>, records: readonly LoreRecord[] = LORE): number | null {
  const [next] = storyAhead(p.clearance, save.unlocked, 1, records);
  return next ? tributesTo(p.clearance, next.at) : null;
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

const RITUAL_NAMES: Record<string, string> = { tribute: 'the Tribute', order: 'the Order', conduit: 'the Conduit', precedence: 'the Precedence' };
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
  // Side records queue for the day's one release, so a count here would be a promise the day can break.
  const more = (what: string) => `More ${what}`;
  switch (u.type) {
    case 'sequence': {
      const unlocked = save?.unlocked ?? p.unlocked;
      if (!unlocked) return 'Sealed in sequence';
      const next = storyAhead(p.clearance, unlocked, Infinity, records).find((x) => x.rec.id === rec.id);
      return next ? plural(tributesTo(p.clearance, next.at), 'tribute') : 'Sealed in sequence';
    }
    case 'tribute':
    case 'clearance':
      return more('tributes');
    case 'ritual':
      return more(`of ${RITUAL_NAMES[u.ritual] ?? u.ritual}`);
    case 'difficulty':
      return more(`${u.difficulty} tributes`);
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

/** Flag that remembers when a sealed entry first became due, so held side records are first-due, first-out. */
export const dueFlag = (id: string) => `due:${id}`;

/** Entries already released on `now`'s local day. */
export function releasedToday(save: Pick<Save, 'unlocked'>, now: number, tz: string): number {
  const today = dateKey(now, tz);
  return Object.values(save.unlocked).filter((t) => dateKey(t, tz) === today).length;
}

// ------------------------------------------------------------------ what the player has been shown

/** The highest reach stage each movement shows. "Counted" is Movement 4's to say. */
const STAGE_CAP: Record<Movement, number> = { 1: 2, 2: 4, 3: 4, 4: 5 };

/**
 * Hold the movement and the reach stage to the story released so far. A save
 * from before this rule keeps whatever it had already been shown.
 */
function holdToStory(save: Save, p: Progress, q: readonly LoreRecord[]): void {
  const f = save.flags;
  if (f['story:movement'] === undefined) {
    const played = save.completions.some((c) => c.eligible);
    f['story:movement'] = played ? movementFor(p.clearance) : 1;
    if (played) f['story:stage'] = p.stage;
  }
  p.movement = Math.max(f['story:movement'], storyMovement(q, save.unlocked)) as Movement;
  f['story:movement'] = p.movement;
  const cap = Math.max(STAGE_CAP[p.movement], f['story:stage'] ?? 0);
  const reached = stageFor(p.reach);
  p.stageHeld = reached > cap;
  p.stage = Math.min(reached, cap);
  p.stageName = REACH_STAGES[p.stage].name;
  p.nextStageAt = REACH_STAGES[p.stage + 1]?.at ?? null;
}

// ------------------------------------------------------------------ covenant news

/** How long a lapse or a recovery counts as news, from when the player came back to it. */
const NEWS_MS = 7 * DAY_MS;

/**
 * Note a lapse or a recovery the first time the app opens after it. Both are
 * derived from the calendar, so without this a lapse on a daily covenant would
 * pass unseen: the next window opens the moment it happens.
 */
function noteNews(save: Save, cov: CovenantState, now: number): void {
  const f = save.flags;
  for (const kind of ['lapsed', 'recovered'] as const) {
    const count = kind === 'lapsed' ? cov.lapses : cov.recoveries;
    // A save from before this was tracked has already lived through anything up to its last tribute.
    const lastSeen = save.completions.reduce((t, c) => Math.max(t, c.at), 0);
    const known = f[`count:${kind}`] ?? cov.history.filter((e) => e.kind === kind && e.at <= lastSeen).length;
    if (count > known) f[`news:${kind}`] = now;
    f[`count:${kind}`] = count;
  }
}

/** The covenant has lapsed since the app was last open. True for the rest of the local day it is noticed on. */
export const lapseIsNews = (save: Pick<Save, 'flags'>, now: number, tz: string): boolean => {
  const at = save.flags['news:lapsed'];
  return at !== undefined && dateKey(at, tz) === dateKey(now, tz);
};

/** How pressing a condition entry is: 0 is the most, null is old news, which waits until it happens again. */
function newsRank(rec: LoreRecord, save: Save, cov: CovenantState, now: number): number | null {
  if (rec.unlock.type !== 'condition') return null;
  const recent = (kind: string) => now - (save.flags[`news:${kind}`] ?? -Infinity) < NEWS_MS;
  switch (rec.unlock.condition) {
    case 'lapsed':
      return recent('lapsed') ? 0 : null;
    case 'recovered':
      return recent('recovered') && cov.condition !== 'unstable' ? 1 : null;
    default:
      return cov.condition === 'unstable' ? 2 : null;
  }
}

// ------------------------------------------------------------------ releases

/** Main-story records in a row before a waiting side record gets its day. */
const STORY_RUN = 2;

const isLog = (r: LoreRecord) => r.id.startsWith('lg-');

/** Whether the last STORY_RUN releases were all main story. */
function storyHasRun(save: Save, q: readonly LoreRecord[]): boolean {
  const story = new Set(q.map((r) => r.id));
  const last = Object.entries(save.unlocked)
    .sort((a, b) => b[1] - a[1])
    .slice(0, STORY_RUN);
  return last.length === STORY_RUN && last.every(([id]) => story.has(id));
}

/**
 * Latch covenant conditions and mastery sightings, mark every entry whose time
 * has come as due, and release due entries. Returns the newly opened ids.
 * Already-unlocked entries always stay, whatever packages are added later.
 *
 * With a limit, no more than `perDay` entries open on one local day. The day's
 * entry is, in this order:
 * 1. a covenant entry about something that has just happened;
 * 2. the main story, unless it has had the last two days and a side record waits;
 * 3. the side record or terminal log that has been due longest. One from a
 *    movement the story has not reached waits for it.
 */
export function updateUnlocks(save: Save, p: Progress, cov: CovenantState, now: number, records: readonly LoreRecord[] = LORE, limit: ReleaseLimit | null = null): string[] {
  if (cov.condition === 'unstable') save.flags['seen:unstable'] ??= now;
  if (cov.recoveries > 0) save.flags['seen:recovered'] ??= now;
  if (cov.lapses > 0) save.flags['seen:lapsed'] ??= now;
  if (Object.values(p.masteryMetrics).some((v) => v > 0)) save.flags['seen:mastery'] ??= now;
  noteNews(save, cov, now);
  p.unlocked = save.unlocked;
  const fresh: string[] = [];
  // With a limit, nothing opens on a day without a tribute: entries that fall due wait for one.
  let budget = limit ? (tributeToday(save, now, limit.tz) ? Math.max(0, limit.perDay - releasedToday(save, now, limit.tz)) : 0) : Infinity;
  const q = sequenceQueue(records);
  const order = new Map(records.map((r, i) => [r.id, i]));
  const dueAt = (r: LoreRecord) => save.flags[dueFlag(r.id)];
  holdToStory(save, p, q);

  // One entry at a time, so a chain's payoff sees the step before it and the story its own last record.
  for (let guard = 0; guard < records.length + 1; guard++) {
    // Main story earned so far, in the order it will open, up to the movement reached.
    const earned = sequenceAllowance(p.clearance) - q.filter((r) => save.unlocked[r.id]).length;
    const story = storyAhead(p.clearance, save.unlocked, Math.max(0, earned), records)
      .filter((x) => x.at <= p.clearance)
      .map((x) => x.rec);
    // The order shifts as the story moves on, so a record can stop being next.
    for (const r of q) if (!story.includes(r)) delete save.flags[dueFlag(r.id)];
    // Everything else whose rule is met.
    const side = records.filter((r) => !save.unlocked[r.id] && r.unlock.type !== 'sequence' && meets(r, p, save.flags, save.unlocked, records));
    for (const r of [...story, ...side]) {
      // Old news is not waiting for tomorrow, so nothing should say it is.
      if (limit && r.unlock.type === 'condition' && newsRank(r, save, cov, now) === null) delete save.flags[dueFlag(r.id)];
      else save.flags[dueFlag(r.id)] ??= now;
    }
    if (budget <= 0) break;

    side.sort((a, b) => dueAt(a) - dueAt(b) || Number(isLog(a)) - Number(isLog(b)) || order.get(a.id)! - order.get(b.id)!);
    let next: LoreRecord | undefined;
    if (limit) {
      const news = side
        .map((r) => ({ r, rank: newsRank(r, save, cov, now) }))
        .filter((x): x is { r: LoreRecord; rank: number } => x.rank !== null)
        .sort((a, b) => a.rank - b.rank || Number(isLog(a.r)) - Number(isLog(b.r)))[0]?.r;
      const waiting = side.find((r) => r.unlock.type !== 'condition' && (r.movement ?? 1) <= p.movement);
      next = news ?? (waiting && (!story.length || storyHasRun(save, q)) ? waiting : (story[0] ?? waiting));
    } else next = story[0] ?? side[0];
    if (!next) break;
    save.unlocked[next.id] = now;
    delete save.flags[dueFlag(next.id)];
    fresh.push(next.id);
    budget--;
    holdToStory(save, p, q);
  }
  return fresh;
}

/** The entry today's first tribute will open, if one is already waiting and nothing has opened today. Changes nothing. */
export function opensNext(save: Save, p: Progress, cov: CovenantState, now: number, records: readonly LoreRecord[], limit: ReleaseLimit): string | undefined {
  if (releasedToday(save, now, limit.tz) >= limit.perDay || tributeToday(save, now, limit.tz)) return undefined;
  const paid = { eligible: true, at: now } as CompletionRecord;
  const trial = { ...save, unlocked: { ...save.unlocked }, flags: { ...save.flags }, completions: [...save.completions, paid] };
  return updateUnlocks(trial, { ...p }, cov, now, records, limit)[0];
}

/**
 * The hint on a sealed row. It never promises what today cannot deliver: one
 * entry opens a day, so only that one says "After a tribute", and only the next
 * main-story record is ever counted down to.
 */
export function rowHint(rec: LoreRecord, p: Progress, save: Save, now: number, tz: string, next: string | undefined, records: readonly LoreRecord[] = LORE): string {
  if (rec.id === next) return 'After a tribute';
  if (rec.unlock.type !== 'sequence' || isHeld(rec.id, save)) return sealedHint(rec, p, save, records);
  const [first] = storyAhead(p.clearance, save.unlocked, 1, records);
  if (first?.rec.id !== rec.id) return 'Sealed in sequence';
  const spent = releasedToday(save, now, tz) >= LORE_PER_DAY;
  return spent || (next && tributesTo(p.clearance, first.at) > 1) ? 'Another day' : sealedHint(rec, p, save, records);
}

/** Whether a sealed entry has come due but is held back by the daily limit. */
export const isHeld = (id: string, save: Pick<Save, 'flags'>) => dueFlag(id) in save.flags;

export function personalise(text: string, callsign: string): string {
  const name = callsign.trim() || 'Officer';
  return text.replace(/\{CALLSIGN\}/g, name.toUpperCase()).replace(/\{callsign\}/g, name);
}
