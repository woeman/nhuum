// The living archive's validator core. Pure: it takes file contents, never
// touches the disk, so tests can feed it fixtures. scripts/validate-archive.ts
// reads the packages from disk and prints the result.
//
// Errors block a package (the CLI exits non-zero). Warnings are for a human:
// canon red flags in player-facing text, missing notes, odd but legal data.

import type { ArchiveRecord, ArtItem, DialectVariant, MurmuredLine, StaticClip } from '../src/content/archive/schema.ts';
import { KINDS } from '../src/content/archive/kinds.ts';
import { CLIP_MAX, clipDuration } from '../src/audio/static-clip.ts';

export interface PackageInput {
  /** Folder name, e.g. "000-founding". */
  name: string;
  /** File name → contents, for every file in the folder. */
  files: Record<string, string>;
}

export interface CheckInput {
  packages: PackageInput[];
  /** Source of src/assets/manifest.ts (ids are read from it with a regex). */
  manifest: string;
}

export interface CheckResult {
  errors: string[];
  warnings: string[];
  counts: { records: number; murmured: number; clips: number; art: number; dialect: number; notices: number; logs: number };
}

const DATA_FILES = ['records.json', 'murmured.json', 'clips.json', 'art.json', 'dialect.json', 'notices.json', 'logs.json'] as const;
const NOTE_FILES = ['CHANGELOG.md', 'CANON.md'];
const TIERS = ['texture', 'backbone', 'chain'];
const RITUALS = ['tribute', 'order', 'conduit'];
const DIFFICULTIES = ['easy', 'medium', 'hard'];
const CONDITIONS = ['unstable', 'recovered', 'lapsed'];
const BEHAVIOURS = ['no-hints', 'late-hour', 'replay', 'streak-gap', 'same-ritual'];
const METRICS = ['conduit-clean', 'order-steady', 'tribute-swift', 'hard-clean'];
const FLUENCY = ['dual', 'native', 'dialect'];
const SOURCES = ['photograph', 'portrait', 'schematic', 'scan', 'still', 'painting', 'survey', 'corrupted'];
const ART_STATUS = ['wanted', 'placeholder', 'final'];
const ID = /^[a-z0-9][a-z0-9-]*$/;
const TAPS = /^[0-9]+( [0-9]+)*$/;
const HHMM = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
const ISO_WEEK = /^[0-9]{4}-W(0[1-9]|[1-4][0-9]|5[0-3])$/;
const PACKAGE_NAME = /^[0-9]{3}-[a-z0-9][a-z0-9-]*$/;
/** Words that break canon if used of the Constant in player-facing text. Warnings: a human decides. */
const RED_FLAGS = /\b(gods?|demons?|demonic|deity|deities|monsters?|monstrous|tentacles?|tentacled|worship(?:s|ped|ping|pers)?)\b/i;
const YOU_ARE = /\byou are\b/i;
const PLACEHOLDER = /\{([^}]*)\}/g;

/** Every asset id declared in the manifest source. */
export function manifestIds(src: string): Set<string> {
  const ids = new Set<string>();
  for (const m of src.matchAll(/\bid:\s*'([^']+)'/g)) ids.add(m[1]);
  for (const m of src.matchAll(/\barchive\(\s*'([^']+)'/g)) ids.add(m[1]);
  // evidence.json entries.
  for (const m of src.matchAll(/"id":\s*"([^"]+)"/g)) ids.add(m[1]);
  // Template ids such as `glyph-${d}` over [...Array(10)].
  for (const m of src.matchAll(/\bid:\s*`([a-z0-9-]*)\$\{d\}`/g)) for (let d = 0; d < 10; d++) ids.add(`${m[1]}${d}`);
  return ids;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);
const isPosInt = (v: unknown): v is number => isInt(v) && v >= 1;
const isStrArr = (v: unknown): v is string[] => Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === 'string');

export function checkArchive(input: CheckInput): CheckResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const err = (where: string, msg: string) => errors.push(`${where}: ${msg}`);
  const warn = (where: string, msg: string) => warnings.push(`${where}: ${msg}`);
  const assets = manifestIds(input.manifest);

  const records: Array<{ r: ArchiveRecord; at: string }> = [];
  const murmured: Array<{ m: MurmuredLine; at: string }> = [];
  const clips: Array<{ c: StaticClip; at: string }> = [];
  const art: Array<{ a: ArtItem; at: string }> = [];
  const dialect: Array<{ v: DialectVariant; at: string }> = [];
  let notices = 0;
  let logs = 0;
  const ids = new Map<string, string>();
  const claim = (id: unknown, at: string) => {
    if (!isStr(id)) return err(at, 'id is missing or not a string');
    if (!ID.test(id)) err(at, `id "${id}" must be lowercase letters, digits and hyphens`);
    const prev = ids.get(id);
    if (prev) err(at, `id "${id}" is already used at ${prev}`);
    else ids.set(id, at);
  };
  const lint = (at: string, text: string, presentDay: boolean) => {
    const m = text.match(RED_FLAGS);
    if (m) warn(at, `canon red flag "${m[0]}" (never name the Constant as a god, demon or monster; check docs/lore-bible.md)`);
    if (presentDay && YOU_ARE.test(text)) warn(at, '"you are" in a present-day source: nobody aboard knows the player exists');
  };

  const names = input.packages.map((p) => p.name);
  if (new Set(names).size !== names.length) err('packages', 'duplicate package folder names');
  for (const pkg of [...input.packages].sort((a, b) => a.name.localeCompare(b.name))) {
    const P = pkg.name;
    if (!PACKAGE_NAME.test(P)) err(P, 'package folder must be named NNN-name (three digits, a hyphen, lowercase name)');
    if (!('CHANGELOG.md' in pkg.files)) warn(P, 'no CHANGELOG.md (a short internal note of what was added)');
    if (!('CANON.md' in pkg.files)) warn(P, 'no CANON.md (canon check notes against docs/lore-bible.md)');
    for (const f of Object.keys(pkg.files)) if (!(DATA_FILES as readonly string[]).includes(f) && !NOTE_FILES.includes(f)) warn(`${P}/${f}`, 'unexpected file in package (ignored by the loader)');
    if (!DATA_FILES.some((f) => f in pkg.files)) warn(P, 'package has no data files');

    const parse = (file: string, key: string): unknown[] | null => {
      if (!(file in pkg.files)) return null;
      let data: unknown;
      try {
        data = JSON.parse(pkg.files[file]);
      } catch (e) {
        err(`${P}/${file}`, `JSON does not parse (${(e as Error).message})`);
        return null;
      }
      if (!isObj(data) || !Array.isArray(data[key])) {
        err(`${P}/${file}`, `must be an object with a "${key}" array`);
        return null;
      }
      return data[key] as unknown[];
    };

    (parse('records.json', 'records') ?? []).forEach((raw, i) => {
      const at = `${P}/records.json[${i}]${isObj(raw) && isStr(raw.id) ? ` ${raw.id}` : ''}`;
      if (!isObj(raw)) return err(at, 'record must be an object');
      claim(raw.id, at);
      if (!TIERS.includes(raw.tier as string)) err(at, `tier must be one of ${TIERS.join(', ')}`);
      if (!isInt(raw.movement) || raw.movement < 1 || raw.movement > 4) err(at, 'movement must be 1, 2, 3 or 4');
      if (raw.seq !== undefined && typeof raw.seq !== 'number') err(at, 'seq must be a number');
      if (!isStr(raw.kind)) err(at, 'kind is required');
      else if (!(raw.kind in KINDS)) err(at, `kind "${raw.kind}" is not in KINDS (src/content/archive/kinds.ts)`);
      if (!isStr(raw.title)) err(at, 'title is required');
      if (!isStr(raw.from)) err(at, 'from is required');
      if (!isInt(raw.chrono)) err(at, 'chrono must be a whole number of days since the Severance');
      if (!isStrArr(raw.body)) err(at, 'body must be a non-empty array of strings');
      if (raw.asset !== undefined && (!isStr(raw.asset) || !assets.has(raw.asset))) err(at, `asset "${String(raw.asset)}" is not in src/assets/manifest.ts`);
      if (raw.compare !== undefined) {
        if (!Array.isArray(raw.compare) || raw.compare.length < 2) err(at, 'compare must list at least two asset ids');
        else for (const c of raw.compare) if (!isStr(c) || !assets.has(c)) err(at, `compare asset "${String(c)}" is not in src/assets/manifest.ts`);
      }
      if (raw.clip !== undefined && !isStr(raw.clip)) err(at, 'clip must be a clip id');
      checkUnlock(raw, at, err);
      if (raw.chain !== undefined) {
        const c = raw.chain;
        if (!isObj(c) || !isStr(c.id) || !isPosInt(c.step) || !isPosInt(c.of) || c.step > c.of) err(at, 'chain must be {id, step, of} with 1 ≤ step ≤ of');
        if (raw.tier !== 'chain') err(at, 'a record with a chain step must have tier "chain"');
      } else if (raw.tier === 'chain' && !(isObj(raw.unlock) && raw.unlock.type === 'chain')) err(at, 'tier "chain" needs a chain step or a chain unlock');
      const text = [raw.title, raw.from, ...(Array.isArray(raw.body) ? raw.body : [])].filter((x): x is string => typeof x === 'string');
      for (const t of text) {
        for (const m of t.matchAll(PLACEHOLDER)) if (m[1] !== 'callsign' && m[1] !== 'CALLSIGN') err(at, `unknown placeholder {${m[1]}} (only {callsign} and {CALLSIGN})`);
        lint(at, t, isInt(raw.chrono) && raw.chrono >= 0);
      }
      records.push({ r: raw as unknown as ArchiveRecord, at });
    });

    (parse('murmured.json', 'lines') ?? []).forEach((raw, i) => {
      const at = `${P}/murmured.json[${i}]${isObj(raw) && isStr(raw.id) ? ` ${raw.id}` : ''}`;
      if (!isObj(raw)) return err(at, 'line must be an object');
      claim(raw.id, at);
      if (!isStr(raw.text)) err(at, 'text is required');
      else {
        if (raw.text.length > 120) err(at, `text is ${raw.text.length} characters (max 120)`);
        lint(at, raw.text, true);
      }
      if (raw.at !== undefined && (typeof raw.at !== 'string' || !HHMM.test(raw.at))) err(at, 'at must be "HH:MM" (00:00–23:59)');
      if (raw.taps !== undefined && (typeof raw.taps !== 'string' || !TAPS.test(raw.taps))) err(at, 'taps must be digit groups separated by single spaces');
      if (raw.echoes !== undefined && !isStr(raw.echoes)) err(at, 'echoes must be a record id');
      murmured.push({ m: raw as unknown as MurmuredLine, at });
    });

    (parse('notices.json', 'notices') ?? []).forEach((raw, i) => {
      const at = `${P}/notices.json[${i}]${isObj(raw) && isStr(raw.id) ? ` ${raw.id}` : ''}`;
      if (!isObj(raw)) return err(at, 'notice must be an object');
      claim(raw.id, at);
      if (!isStr(raw.text)) err(at, 'text is required');
      else {
        if (raw.text.length > 160) err(at, `text is ${raw.text.length} characters (max 160)`);
        lint(at, raw.text, true);
      }
      notices++;
    });

    (parse('logs.json', 'logs') ?? []).forEach((raw, i) => {
      const at = `${P}/logs.json[${i}]${isObj(raw) && isStr(raw.id) ? ` ${raw.id}` : ''}`;
      if (!isObj(raw)) return err(at, 'log must be an object');
      claim(raw.id, at);
      if (!isStr(raw.title)) err(at, 'title is required');
      if (!isStrArr(raw.body)) err(at, 'body must be a non-empty array of strings');
      else for (const t of raw.body) lint(at, t, false);
      if (isObj(raw.unlock) && (raw.unlock.type === 'sequence' || raw.unlock.type === 'chain')) err(at, 'terminal logs cannot use sequence or chain unlocks');
      else checkUnlock(raw, at, err);
      logs++;
    });

    (parse('clips.json', 'clips') ?? []).forEach((raw, i) => {
      const at = `${P}/clips.json[${i}]${isObj(raw) && isStr(raw.id) ? ` ${raw.id}` : ''}`;
      if (!isObj(raw)) return err(at, 'clip must be an object');
      claim(raw.id, at);
      const tapsOk = typeof raw.taps === 'string' && TAPS.test(raw.taps);
      if (!tapsOk) err(at, 'taps must match /^[0-9]+( [0-9]+)*$/ (digit groups, single spaces)');
      if (raw.lead !== undefined && (typeof raw.lead !== 'number' || raw.lead < 0 || raw.lead > 6)) err(at, 'lead must be 0–6 seconds');
      if (!isStrArr(raw.transcript)) err(at, 'transcript must be a non-empty array of strings');
      else for (const t of raw.transcript) lint(at, t, false);
      if (tapsOk) {
        const len = clipDuration({ taps: raw.taps as string, lead: typeof raw.lead === 'number' ? raw.lead : undefined });
        if (len > CLIP_MAX) warn(at, `clip runs ${len.toFixed(1)} s (keep it under ${CLIP_MAX} s; it will be cut off)`);
      }
      clips.push({ c: raw as unknown as StaticClip, at });
    });

    (parse('art.json', 'art') ?? []).forEach((raw, i) => {
      const at = `${P}/art.json[${i}]${isObj(raw) && isStr(raw.id) ? ` ${raw.id}` : ''}`;
      if (!isObj(raw)) return err(at, 'art item must be an object');
      claim(raw.id, at);
      if (!ART_STATUS.includes(raw.status as string)) err(at, `status must be one of ${ART_STATUS.join(', ')}`);
      if (isStr(raw.id) && !assets.has(raw.id)) {
        if (raw.status === 'wanted') warn(at, 'wanted art is not in the manifest yet (add a placeholder entry when it is commissioned)');
        else err(at, `"${raw.id}" is not in src/assets/manifest.ts`);
      }
      if (!isStr(raw.record)) err(at, 'record is required');
      if (!SOURCES.includes(raw.source as string)) err(at, `source must be one of ${SOURCES.join(', ')}`);
      if (!isInt(raw.glyph) || raw.glyph < 0 || raw.glyph > 9) err(at, 'glyph must be a whole number 0–9');
      art.push({ a: raw as unknown as ArtItem, at });
    });

    (parse('dialect.json', 'variants') ?? []).forEach((raw, i) => {
      const at = `${P}/dialect.json[${i}]${isObj(raw) && isStr(raw.id) ? ` ${raw.id}` : ''}`;
      if (!isObj(raw)) return err(at, 'variant must be an object');
      claim(raw.id, at);
      if (typeof raw.from !== 'string' || !ISO_WEEK.test(raw.from)) err(at, 'from must be an ISO week such as "2026-W48"');
      if (!Array.isArray(raw.glyphs)) err(at, 'glyphs must be an array');
      else {
        const seen = new Set<number>();
        raw.glyphs.forEach((g, k) => {
          const gat = `${at} glyphs[${k}]`;
          if (!isObj(g)) return err(gat, 'glyph must be an object');
          if (!isInt(g.value) || g.value < 0 || g.value > 9) err(gat, 'value must be 0–9');
          else if (seen.has(g.value)) err(gat, `value ${g.value} appears twice`);
          else seen.add(g.value);
          if (!isStr(g.d)) err(gat, 'd (SVG path data) must be non-empty');
          if (g.dots !== undefined && (!Array.isArray(g.dots) || !g.dots.every((p) => Array.isArray(p) && p.length === 3 && p.every((x) => typeof x === 'number'))))
            err(gat, 'dots must be [x, y, r] triples');
        });
        const missing = [...Array(10).keys()].filter((v) => !seen.has(v));
        if (missing.length) err(at, `missing glyph values ${missing.join(', ')} (every variant carries all ten)`);
      }
      dialect.push({ v: raw as unknown as DialectVariant, at });
    });
  }

  // Cross-references, once every package is loaded.
  const recIds = new Set(records.map((x) => x.r.id));
  const clipIds = new Set(clips.map((x) => x.c.id));
  for (const { r, at } of records) if (r.clip && !clipIds.has(r.clip)) err(at, `clip "${r.clip}" is not in any clips.json`);
  for (const { a, at } of art) if (isStr(a.record) && !recIds.has(a.record)) err(at, `record "${a.record}" does not exist`);
  for (const { m, at } of murmured) if (m.echoes && !recIds.has(m.echoes)) warn(at, `echoes "${m.echoes}" is not a record id`);
  const weeks = new Map<string, string>();
  for (const { v, at } of dialect) {
    if (typeof v.from !== 'string') continue;
    if (weeks.has(v.from)) warn(at, `another variant also starts ${v.from} (${weeks.get(v.from)}); the later one wins`);
    weeks.set(v.from, at);
  }

  // Sequence queue: every sequence record has a seq; seqs within a movement should not tie.
  const seqs = new Map<string, string>();
  for (const { r, at } of records) {
    if (!isObj(r.unlock) || r.unlock.type !== 'sequence') continue;
    if (typeof r.seq !== 'number') continue; // reported by checkUnlock
    const key = `${r.movement}:${r.seq}`;
    if (seqs.has(key)) warn(at, `seq ${r.seq} ties with ${seqs.get(key)} in movement ${r.movement} (order then falls back to file order)`);
    else seqs.set(key, at);
  }

  // Chains: each chain's steps are 1..of exactly once, `of` agrees, and a chain unlock pays it off.
  const chains = new Map<string, Array<{ step: number; of: number; at: string }>>();
  for (const { r, at } of records) {
    const c = r.chain;
    if (!isObj(c) || !isStr(c.id) || !isPosInt(c.step) || !isPosInt(c.of)) continue;
    if (!chains.has(c.id)) chains.set(c.id, []);
    chains.get(c.id)!.push({ step: c.step, of: c.of, at });
  }
  const complete = new Set<string>();
  for (const [id, steps] of chains) {
    const ofs = new Set(steps.map((s) => s.of));
    if (ofs.size > 1) err(`chain ${id}`, `steps disagree on "of" (${[...ofs].join(', ')})`);
    const of = Math.max(...ofs);
    const bad: string[] = [];
    for (let k = 1; k <= of; k++) {
      const n = steps.filter((s) => s.step === k).length;
      if (n === 0) bad.push(`step ${k} missing`);
      if (n > 1) bad.push(`step ${k} appears ${n} times`);
    }
    if (bad.length) err(`chain ${id}`, bad.join('; '));
    else complete.add(id);
  }
  const paid = new Set<string>();
  for (const { r, at } of records) {
    if (!isObj(r.unlock) || r.unlock.type !== 'chain') continue;
    const c = (r.unlock as { chain?: unknown }).chain;
    if (!isStr(c)) continue;
    paid.add(c);
    if (!chains.has(c)) err(at, `chain unlock references "${c}", which has no steps`);
    else if (!complete.has(c)) err(at, `chain unlock references "${c}", which is incomplete`);
    if (r.chain && r.chain.id === c) err(at, 'a chain payoff cannot be a step of its own chain');
  }
  for (const id of chains.keys()) if (!paid.has(id)) err(`chain ${id}`, 'no record has a chain unlock for this chain (the payoff is missing)');

  return { errors, warnings, counts: { records: records.length, murmured: murmured.length, clips: clips.length, art: art.length, dialect: dialect.length, notices, logs } };
}

function checkUnlock(raw: Record<string, unknown>, at: string, err: (at: string, msg: string) => void) {
  const u = raw.unlock;
  if (!isObj(u)) return err(at, 'unlock is required');
  const n = () => isPosInt(u.n) || err(at, `unlock ${String(u.type)} needs a whole n ≥ 1`);
  switch (u.type) {
    case 'sequence':
      if (typeof raw.seq !== 'number') err(at, 'sequence records need a seq');
      break;
    case 'tribute':
    case 'reach':
      n();
      break;
    case 'ritual':
      if (!RITUALS.includes(u.ritual as string)) err(at, `unlock ritual must be one of ${RITUALS.join(', ')}`);
      n();
      break;
    case 'difficulty':
      if (!DIFFICULTIES.includes(u.difficulty as string)) err(at, `unlock difficulty must be one of ${DIFFICULTIES.join(', ')}`);
      n();
      break;
    case 'condition':
      if (!CONDITIONS.includes(u.condition as string)) err(at, `unlock condition must be one of ${CONDITIONS.join(', ')}`);
      break;
    case 'behaviour':
      if (!BEHAVIOURS.includes(u.behaviour as string)) err(at, `unlock behaviour must be one of ${BEHAVIOURS.join(', ')}`);
      n();
      break;
    case 'mastery':
      if (!METRICS.includes(u.metric as string)) err(at, `unlock metric must be one of ${METRICS.join(', ')}`);
      n();
      break;
    case 'fluency':
      if (!FLUENCY.includes(u.tier as string)) err(at, `unlock fluency tier must be one of ${FLUENCY.join(', ')}`);
      n();
      break;
    case 'chain':
      if (!isStr(u.chain)) err(at, 'unlock chain needs a chain id');
      break;
    default:
      err(at, `unknown unlock type "${String(u.type)}"`);
  }
}
