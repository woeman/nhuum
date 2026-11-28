import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import EVIDENCE from '../src/assets/evidence.json';
import { ART } from '../src/assets/manifest.ts';
import { RECORDS } from '../src/content/archive/index.ts';

describe('recovered evidence', () => {
  it('has every size built and the original kept under its source filename', () => {
    for (const e of EVIDENCE.evidence) {
      expect(existsSync(`art/originals/evidence/${e.file}`), e.file).toBe(true);
      for (const w of e.widths) expect(existsSync(`public/art/evidence/${e.id}-${w}.webp`), `${e.id}-${w}`).toBe(true);
    }
  });
  it('is shown whole and used by a record', () => {
    const used = new Set(RECORDS.flatMap((r) => [r.asset, ...(r.compare ?? [])]));
    for (const a of ART.filter((x) => x.kind === 'evidence')) {
      expect(a.fit).toBe('contain');
      expect(a.file).toBeTruthy();
      expect(used.has(a.id), a.id).toBe(true);
    }
  });
  it('keeps comparison sets in one record with matching sizes', () => {
    for (const r of RECORDS.filter((x) => x.compare)) {
      const set = r.compare!.map((id) => ART.find((a) => a.id === id)!);
      expect(new Set(set.map((a) => `${a.w}x${a.h}`)).size).toBe(1);
      expect(new Set(set.map((a) => a.pair)).size).toBe(1);
    }
  });
});
