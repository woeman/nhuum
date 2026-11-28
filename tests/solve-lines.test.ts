import { describe, expect, it } from 'vitest';
import pool from '../src/content/solve-lines.json';
import { solveLine } from '../src/content/solve-lines.ts';

describe('solve lines', () => {
  it('has 5 to 8 lines per bucket, in the house voice', () => {
    for (const lines of [...Object.values(pool.movement), ...Object.values(pool.covenant)]) {
      expect(lines.length).toBeGreaterThanOrEqual(5);
      expect(lines.length).toBeLessThanOrEqual(8);
      for (const l of lines) {
        expect(l).not.toMatch(/!/);
        expect(l).not.toMatch(/\b(god|demon)\b/i);
      }
    }
  });
  it('is fixed per puzzle key and state', () => {
    const a = solveLine('tribute:k-001@1', 1, 'stable');
    for (let i = 0; i < 5; i++) expect(solveLine('tribute:k-001@1', 1, 'stable')).toBe(a);
  });
  it('draws from the movement and covenant buckets', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) seen.add(solveLine(`conduit:c-${i}@1`, 3, 'lapsed'));
    const allowed = new Set([...pool.movement['3'], ...pool.covenant.lapsed]);
    for (const l of seen) expect(allowed.has(l)).toBe(true);
    expect(seen.size).toBeGreaterThan(6);
    expect(solveLine('x', 99, 'dormant')).toBeTruthy();
  });
});
