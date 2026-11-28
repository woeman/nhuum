// The living archive's data format. Everything the station "transmits" after
// launch arrives as an update package: one folder under packages/ holding JSON
// files in this shape. Code never hard-codes story content; it reads these.
// scripts/validate-archive.ts checks every package against this file and
// docs/lore-bible.md is the canon each item is checked against.

/** 1 The Room · 2 The Voices · 3 The Scale · 4 The Self. */
export type Movement = 1 | 2 | 3 | 4;
export type Tier = 'texture' | 'backbone' | 'chain';

/**
 * How an item unseals. Main-story records use `sequence`: every third tribute
 * opens the next sealed sequence record whose movement has been reached.
 */
export type UnlockRule =
  /** Next in the main queue (ordered by movement, then `seq`). */
  | { type: 'sequence' }
  /** A fixed tribute count (eligible first solves). Use sparingly; `sequence` is the norm. */
  | { type: 'tribute'; n: number }
  /** n tributes of one ritual. */
  | { type: 'ritual'; ritual: 'tribute' | 'order' | 'conduit'; n: number }
  /** n tributes at one difficulty. */
  | { type: 'difficulty'; difficulty: string; n: number }
  /** Covenant condition latched once experienced. */
  | { type: 'condition'; condition: 'unstable' | 'recovered' | 'lapsed' }
  /** "Sealed by circumstance": how the player plays. */
  | { type: 'behaviour'; behaviour: Behaviour; n: number }
  /** Optional elite layer. Never gates the main story. */
  | { type: 'mastery'; metric: MasteryMetric; n: number }
  /** Tributes solved entirely in one numeral mode (or above). */
  | { type: 'fluency'; tier: 'dual' | 'native' | 'dialect'; n: number }
  /** How far the Constant reaches into you (reach points). */
  | { type: 'reach'; n: number }
  /** Every step of a chain recovered. */
  | { type: 'chain'; chain: string };

export type Behaviour =
  | 'no-hints' // tributes with no hints
  | 'late-hour' // tributes finished between 00:00 and 04:59 local
  | 'replay' // solves of puzzles already paid (not tributes)
  | 'streak-gap' // came back after 7+ days away
  | 'same-ritual'; // n tributes in a row of one ritual

export type MasteryMetric =
  | 'conduit-clean' // Conduit tributes (medium+) with no wrong moves
  | 'order-steady' // Sudoku tributes in a run each within 25% of your median time
  | 'tribute-swift' // Kakuro tributes (medium+) under 6 minutes with no hints
  | 'hard-clean'; // hard tributes, no hints, no wrong moves

export interface ArchiveRecord {
  /** Permanent once shipped. */
  id: string;
  tier: Tier;
  movement: Movement;
  /** Order inside the sequence queue (lower first). Required for `sequence` records. */
  seq?: number;
  /** Archive filter category; see KINDS in src/screens/archive.ts. */
  kind: string;
  title: string;
  /** Author or source line. Present-day sources never name a person the player could meet. */
  from: string;
  /** Days since the Severance; negative is before it. */
  chrono: number;
  unlock: UnlockRule;
  /** For chain records: which chain and which step (1-based). */
  chain?: { id: string; step: number; of: number };
  /** Archive image id in src/assets/manifest.ts. */
  asset?: string;
  /** Several images of the same view, shown in one frame with tabs to switch between them (in this order). */
  compare?: string[];
  /** A static clip id (clips.json) played with this record. */
  clip?: string;
  /** Lines; {callsign} is replaced. Use "▒▒▒" for unrecoverable text. */
  body: string[];
}

export interface MurmuredLine {
  id: string;
  text: string;
  /** Station time shown with it, "HH:MM". If missing, derived from the date. */
  at?: string;
  /** Glyph numbers the line carries, for the bible (never shown). */
  taps?: string;
  /** A record id this quietly echoes (never shown). */
  echoes?: string;
}

/**
 * A static clip: hiss with a tapping rhythm, synthesised in the browser.
 * `taps` is digits in groups separated by spaces, e.g. "640 640".
 * Tapping language: a digit d (1–9) is d light taps; Hollow (0) is one
 * heavy knock. Short gap inside a digit, longer between digits, long
 * pause between groups.
 */
export interface StaticClip {
  id: string;
  taps: string;
  /** Seconds of hiss before the first tap. */
  lead?: number;
  /** Partly recovered transcript; "▒▒▒" marks lost words. */
  transcript: string[];
}

export interface ArtItem {
  /** Manifest id. */
  id: string;
  record: string;
  source: 'photograph' | 'portrait' | 'schematic' | 'scan' | 'still' | 'painting' | 'survey' | 'corrupted';
  /** The glyph hidden somewhere in the image (0–9). */
  glyph: number;
  status: 'wanted' | 'placeholder' | 'final';
  note?: string;
}

/** A weekly drift of the glyph shapes. Each glyph keeps its number. */
export interface DialectVariant {
  id: string;
  /** ISO week this variant starts, "2026-W48". */
  from: string;
  glyphs: Array<{ value: number; d: string; dots?: Array<[number, number, number]> }>;
}

/**
 * A notice from the station's notice board: absurd, cryptic, never explained.
 * Rotates every few minutes on the Terminal.
 */
export interface Notice {
  id: string;
  text: string;
}

/**
 * A terminal log: the terminal's own dry record of the one using it, shown in
 * the Log as it unseals. Never a sequence rule (that is the archive's queue).
 */
export interface TerminalLog {
  id: string;
  title: string;
  unlock: Exclude<UnlockRule, { type: 'sequence' } | { type: 'chain'; chain: string }>;
  body: string[];
}

/** What each package file holds. Every file is optional. */
export interface PackageFiles {
  'records.json': { records: ArchiveRecord[] };
  'murmured.json': { lines: MurmuredLine[] };
  'clips.json': { clips: StaticClip[] };
  'art.json': { art: ArtItem[] };
  'dialect.json': { variants: DialectVariant[] };
  'notices.json': { notices: Notice[] };
  'logs.json': { logs: TerminalLog[] };
}
