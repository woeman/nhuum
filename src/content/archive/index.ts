// Loads every update package under packages/ at build time. Packages are
// applied in folder-name order; ids must be unique across all of them.

import type { ArchiveRecord, ArtItem, DialectVariant, MurmuredLine, Notice, StaticClip, TerminalLog } from './schema.ts';

type Json<T> = Record<string, { default: T } | T>;
const pick = <T>(mods: Json<T>): T[] =>
  Object.keys(mods)
    .sort()
    .map((k) => {
      const m = mods[k] as { default?: T };
      return (m.default ?? m) as T;
    });

const recs = pick(import.meta.glob<{ records: ArchiveRecord[] }>('./packages/*/records.json', { eager: true }) as Json<{ records: ArchiveRecord[] }>);
const murm = pick(import.meta.glob<{ lines: MurmuredLine[] }>('./packages/*/murmured.json', { eager: true }) as Json<{ lines: MurmuredLine[] }>);
const clips = pick(import.meta.glob<{ clips: StaticClip[] }>('./packages/*/clips.json', { eager: true }) as Json<{ clips: StaticClip[] }>);
const art = pick(import.meta.glob<{ art: ArtItem[] }>('./packages/*/art.json', { eager: true }) as Json<{ art: ArtItem[] }>);
const dia = pick(import.meta.glob<{ variants: DialectVariant[] }>('./packages/*/dialect.json', { eager: true }) as Json<{ variants: DialectVariant[] }>);

const notes = pick(import.meta.glob<{ notices: Notice[] }>('./packages/*/notices.json', { eager: true }) as Json<{ notices: Notice[] }>);
const logs = pick(import.meta.glob<{ logs: TerminalLog[] }>('./packages/*/logs.json', { eager: true }) as Json<{ logs: TerminalLog[] }>);

export const RECORDS: ArchiveRecord[] = recs.flatMap((p) => p.records);
export const MURMURED: MurmuredLine[] = murm.flatMap((p) => p.lines);
export const CLIPS: StaticClip[] = clips.flatMap((p) => p.clips);
export const ART: ArtItem[] = art.flatMap((p) => p.art);
export const DIALECTS: DialectVariant[] = dia.flatMap((p) => p.variants);
export const NOTICES: Notice[] = notes.flatMap((p) => p.notices);
export const LOGS: TerminalLog[] = logs.flatMap((p) => p.logs);

export * from './schema.ts';
