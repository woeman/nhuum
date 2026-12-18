// Local persistence. Everything lives in this browser on this device; nothing
// is synced. Every access is guarded because storage can be missing or throw
// (private windows, blocked site data, previews). The save is one versioned
// JSON document, migrated forward on load and cleaned field by field so a
// damaged save degrades instead of crashing the game.

import type { PlanChange } from './covenant.ts';
import { readReturns, type Returns } from '../return/memory.ts';

export const SCHEMA = 1;
const KEY = 'nhuum.save.v1';

/**
 * Raise to wipe every player's progress once, on their next load. A save from
 * an earlier epoch keeps only its settings (sound, numerals, motion and the
 * rest); callsign, covenant, tributes, unfinished games, flags and every
 * unlocked record and log go. The new save carries the new epoch, so it runs
 * once. Epoch 1: Nov 29 2026, all progress and log access wiped (Will).
 */
export const WIPE_EPOCH = 1;
/** Device keys that belong to progress rather than settings, cleared with a wipe. */
const WIPE_KEYS = ['nhuum.window.first'];

/** 'dialect' is Native glyphs in this week's variant shapes. */
export type NumeralMode = 'translated' | 'dual' | 'native' | 'dialect';
export const NUMERAL_MODES: readonly NumeralMode[] = ['translated', 'dual', 'native', 'dialect'];
export type MotionPref = 'auto' | 'on' | 'off';
export type Atmosphere = 'full' | 'subdued' | 'minimal';
/** The look. Auto resolves to Ink on light devices and Archive on dark ones. */
export type Theme = 'auto' | 'ink' | 'archive' | 'swiss' | 'glass';
export const THEMES: readonly Theme[] = ['auto', 'ink', 'archive', 'swiss', 'glass'];

export interface Settings {
  numerals: NumeralMode;
  sound: { enabled: boolean; master: number; ambience: number; music: number; sfx: number; ui: number };
  reducedMotion: MotionPref;
  atmosphere: Atmosphere;
  theme: Theme;
  conflicts: boolean;
  /** Start digit-entry boards with pencil marks enabled. */
  notesMode: boolean;
  haptics: boolean;
  timer: boolean;
  largeText: boolean;
  /** The acceptance sequence after a solve: full on the day's first tribute and deeper layers, short otherwise (auto). */
  acceptance: AcceptancePref;
}

export type AcceptancePref = 'auto' | 'full' | 'short' | 'off';

export interface CompletionRecord {
  sessionId: string;
  /** ritual:puzzleId@version */
  key: string;
  ritual: string;
  puzzleId: string;
  v: number;
  difficulty: string;
  at: number;
  elapsedMs: number;
  hints: number;
  numerals: NumeralMode;
  /** First completion of this puzzle version: the only kind that counts as a tribute. */
  eligible: boolean;
  /** Local date key when it was the featured daily tribute. */
  daily?: string;
  /**
   * Wrong moves during the solve. Conduit: steps refused by the board (a cell
   * not next to the line's end, a checkpoint out of order, starting off
   * checkpoint 1). Sudoku and Kakuro: digits entered that differ from the
   * solution. Undefined on completions recorded before this was tracked.
   */
  errors?: number;
  /** The numeral mode if it never changed during the solve, else null. Undefined on older completions. */
  pureMode?: NumeralMode | null;
  /** Local hour (0–23, covenant time zone) when it was finished. */
  hour?: number;
  /** Answered as a layer of a descent, this far down (2 or more). */
  depth?: number;
  /** A lab ritual's solve (src/puzzles/registry.ts): kept only so the puzzle shows as answered; it counts for nothing. */
  lab?: boolean;
}

export interface SessionSave {
  sessionId: string;
  key: string;
  startedAt: number;
  elapsedMs: number;
  hints: number;
  moves?: number;
  state: unknown;
  updatedAt: number;
  /** Wrong moves so far (see CompletionRecord.errors). */
  errors?: number;
  /** The numeral mode the session started in. */
  mode?: NumeralMode;
  /** Set once the numeral mode changes during the session. */
  mixed?: boolean;
  /** A layer of a descent: its depth, and the Conduit board's symmetry it was opened with. */
  depth?: number;
  t?: number;
}

export interface Save {
  /** Optional visual history. Older saves start with no replays. */
  returns?: Returns;
  schema: number;
  /** The wipe epoch this save was made in (see WIPE_EPOCH). */
  epoch: number;
  profile: { callsign: string; createdAt: number; onboarded: boolean };
  settings: Settings;
  covenant: { changes: PlanChange[] };
  completions: CompletionRecord[];
  sessions: Record<string, SessionSave>;
  unlocked: Record<string, number>;
  read: Record<string, number>;
  flags: Record<string, number>;
}

export const DEFAULT_SETTINGS: Settings = {
  numerals: 'dual',
  sound: { enabled: false, master: 0.8, ambience: 0.7, music: 0.6, sfx: 0.7, ui: 0.6 },
  reducedMotion: 'auto',
  atmosphere: 'full',
  theme: 'auto',
  conflicts: true,
  notesMode: false,
  haptics: true,
  timer: false,
  largeText: false,
  acceptance: 'auto',
};

export function freshSave(now: number): Save {
  return {
    schema: SCHEMA,
    epoch: WIPE_EPOCH,
    profile: { callsign: '', createdAt: now, onboarded: false },
    settings: structuredClone(DEFAULT_SETTINGS),
    covenant: { changes: [] },
    completions: [],
    sessions: {},
    unlocked: {},
    read: {},
    flags: {},
  };
}

type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : {});
const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const unit = (v: unknown, d: number) => Math.max(0, Math.min(1, num(v, d)));
const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);
const str = (v: unknown, d: string) => (typeof v === 'string' ? v : d);
const oneOf = <T extends string>(v: unknown, opts: readonly T[], d: T): T => (opts.includes(v as T) ? (v as T) : d);
const numRecord = (v: unknown): Record<string, number> => {
  const out: Record<string, number> = {};
  for (const [k, x] of Object.entries(obj(v))) if (typeof x === 'number' && Number.isFinite(x)) out[k] = x;
  return out;
};

function cleanSettings(v: unknown): Settings {
  const s = obj(v);
  const snd = obj(s.sound);
  const D = DEFAULT_SETTINGS;
  return {
    numerals: oneOf(s.numerals, ['translated', 'dual', 'native', 'dialect'] as const, D.numerals),
    sound: {
      enabled: bool(snd.enabled, D.sound.enabled),
      master: unit(snd.master, D.sound.master),
      ambience: unit(snd.ambience, D.sound.ambience),
      music: unit(snd.music, D.sound.music),
      sfx: unit(snd.sfx, D.sound.sfx),
      ui: unit(snd.ui, D.sound.ui),
    },
    reducedMotion: oneOf(s.reducedMotion, ['auto', 'on', 'off'] as const, D.reducedMotion),
    atmosphere: oneOf(s.atmosphere, ['full', 'subdued', 'minimal'] as const, D.atmosphere),
    // Preserve a dark appearance when upgrading an older Terminal save.
    theme: s.theme === 'terminal' ? 'archive' : oneOf(s.theme, THEMES, D.theme),
    conflicts: bool(s.conflicts, D.conflicts),
    notesMode: bool(s.notesMode, D.notesMode),
    haptics: bool(s.haptics, D.haptics),
    timer: bool(s.timer, D.timer),
    largeText: bool(s.largeText, D.largeText),
    acceptance: oneOf(s.acceptance, ['auto', 'full', 'short', 'off'] as const, D.acceptance),
  };
}

function cleanPlanChange(v: unknown): PlanChange | null {
  const c = obj(v);
  const p = obj(c.plan);
  if (typeof c.at !== 'number' || typeof c.tz !== 'string') return null;
  let plan: PlanChange['plan'] | null = null;
  if (p.kind === 'daily' || p.kind === 'casual' || p.kind === 'paused') plan = { kind: p.kind };
  else if (p.kind === 'weekly' && Number.isInteger(p.target) && (p.target as number) >= 1 && (p.target as number) <= 7) plan = { kind: 'weekly', target: p.target as number };
  if (!plan) return null;
  return { at: c.at, plan, tz: c.tz, requestedAt: typeof c.requestedAt === 'number' ? c.requestedAt : undefined };
}

function cleanCompletion(v: unknown): CompletionRecord | null {
  const c = obj(v);
  if (typeof c.sessionId !== 'string' || typeof c.key !== 'string' || typeof c.at !== 'number') return null;
  return {
    sessionId: c.sessionId,
    key: c.key,
    ritual: str(c.ritual, ''),
    puzzleId: str(c.puzzleId, ''),
    v: num(c.v, 1),
    difficulty: str(c.difficulty, ''),
    at: c.at,
    elapsedMs: Math.max(0, num(c.elapsedMs, 0)),
    hints: Math.max(0, num(c.hints, 0)),
    numerals: oneOf(c.numerals, NUMERAL_MODES, 'dual'),
    eligible: bool(c.eligible, false),
    daily: typeof c.daily === 'string' ? c.daily : undefined,
    errors: typeof c.errors === 'number' && Number.isFinite(c.errors) && c.errors >= 0 ? Math.round(c.errors) : undefined,
    pureMode: c.pureMode === null ? null : NUMERAL_MODES.includes(c.pureMode as NumeralMode) ? (c.pureMode as NumeralMode) : undefined,
    hour: Number.isInteger(c.hour) && (c.hour as number) >= 0 && (c.hour as number) <= 23 ? (c.hour as number) : undefined,
    depth: Number.isInteger(c.depth) && (c.depth as number) >= 2 && (c.depth as number) <= 9 ? (c.depth as number) : undefined,
    lab: c.lab === true ? true : undefined,
  };
}

/** Bring any older or damaged document up to the current schema. */
export function migrate(raw: unknown, now: number): Save {
  const r = obj(raw);
  const base = freshSave(now);
  // A save from before the last wipe: settings survive, nothing else does.
  if (num(r.epoch, 0) < WIPE_EPOCH) {
    base.settings = cleanSettings(r.settings);
    return base;
  }
  // Schema 1 is the first; future versions add steps here, oldest first.
  const prof = obj(r.profile);
  const sessions: Record<string, SessionSave> = {};
  for (const [k, v] of Object.entries(obj(r.sessions))) {
    const s = obj(v);
    if (typeof s.sessionId === 'string' && typeof s.key === 'string') {
      sessions[k] = {
        sessionId: s.sessionId,
        key: s.key,
        startedAt: num(s.startedAt, now),
        elapsedMs: Math.max(0, num(s.elapsedMs, 0)),
        hints: Math.max(0, num(s.hints, 0)),
        moves: typeof s.moves === 'number' && Number.isSafeInteger(s.moves) && s.moves >= 0 ? s.moves : undefined,
        state: s.state,
        updatedAt: num(s.updatedAt, now),
        errors: typeof s.errors === 'number' && Number.isFinite(s.errors) && s.errors >= 0 ? Math.round(s.errors) : undefined,
        mode: NUMERAL_MODES.includes(s.mode as NumeralMode) ? (s.mode as NumeralMode) : undefined,
        mixed: s.mixed === true ? true : undefined,
        depth: Number.isInteger(s.depth) && (s.depth as number) >= 2 && (s.depth as number) <= 9 ? (s.depth as number) : undefined,
        t: Number.isInteger(s.t) && (s.t as number) >= 1 && (s.t as number) <= 7 ? (s.t as number) : undefined,
      };
    }
  }
  return {
    schema: SCHEMA,
    epoch: WIPE_EPOCH,
    profile: {
      callsign: str(prof.callsign, '').slice(0, 24),
      createdAt: num(prof.createdAt, base.profile.createdAt),
      onboarded: bool(prof.onboarded, false),
    },
    settings: cleanSettings(r.settings),
    covenant: { changes: (Array.isArray(obj(r.covenant).changes) ? (obj(r.covenant).changes as unknown[]) : []).map(cleanPlanChange).filter((c): c is PlanChange => !!c) },
    completions: (Array.isArray(r.completions) ? r.completions : []).map(cleanCompletion).filter((c): c is CompletionRecord => !!c),
    sessions,
    returns: readReturns(r.returns),
    unlocked: numRecord(r.unlocked),
    read: numRecord(r.read),
    flags: numRecord(r.flags),
  };
}

// ------------------------------------------------------------------ the device store

let memory: string | null = null;
let ephemeral = false;

/**
 * A second home for the save, outside the WebView. The native wrapper sets this
 * (Capacitor Preferences), because iOS can clear a WebView's localStorage under
 * storage pressure. The web build never sets it.
 */
export interface SaveMirror {
  write(raw: string): void;
  clear(): void;
}
let mirror: SaveMirror | null = null;
export function setSaveMirror(m: SaveMirror | null) {
  mirror = m;
}
export const SAVE_KEY = KEY;

/** Puts a mirrored save back into localStorage when the WebView lost its copy. Returns true if it restored one. */
export function restoreSave(raw: string | null): boolean {
  if (!raw || ephemeral) return false;
  try {
    JSON.parse(raw);
  } catch {
    return false;
  }
  try {
    if (localStorage.getItem(KEY)) return false;
    localStorage.setItem(KEY, raw);
    return true;
  } catch {
    // Storage blocked: play from the mirrored copy in memory instead.
    memory ??= raw;
    return true;
  }
}
export function setEphemeral(on: boolean) {
  ephemeral = on;
}
export const isEphemeral = () => ephemeral;

export function loadSave(now: number): Save {
  let raw: string | null = null;
  if (!ephemeral) {
    try {
      raw = localStorage.getItem(KEY);
    } catch {
      raw = null;
    }
  }
  raw ??= memory;
  if (!raw) return freshSave(now);
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return freshSave(now);
  }
  const save = migrate(parsed, now);
  const old = obj(parsed);
  if (num(old.epoch, 0) < WIPE_EPOCH) {
    // Write the wiped save straight away (and over the native mirror), so the wipe happens once and sticks.
    writeSave(save);
    for (const k of WIPE_KEYS) {
      try {
        localStorage.removeItem(k);
      } catch {
        /* nothing to clear */
      }
    }
  } else if (obj(old.settings).theme === 'terminal') {
    // Update the local copy and the native mirror together, without changing the save epoch.
    writeSave(save);
  }
  return save;
}

/** Returns false when the save reached memory only (storage blocked or full). */
export function writeSave(save: Save): boolean {
  const raw = JSON.stringify(save);
  memory = raw;
  if (ephemeral) return true;
  mirror?.write(raw);
  try {
    localStorage.setItem(KEY, raw);
    return true;
  } catch {
    return false;
  }
}

export function clearSave(): void {
  memory = null;
  if (!ephemeral) mirror?.clear();
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* nothing to clear */
  }
}

/** A portable copy of the save, for moving to another device by hand. */
export function exportSave(save: Save): string {
  return JSON.stringify({ app: 'nhuum', exportedAt: new Date().toISOString(), save }, null, 1);
}

export function importSave(text: string, now: number): Save | null {
  try {
    const parsed = obj(JSON.parse(text));
    if (parsed.app !== 'nhuum') return null;
    return migrate(parsed.save, now);
  } catch {
    return null;
  }
}
