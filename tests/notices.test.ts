import { describe, expect, it } from 'vitest';
import { NOTICE_MS, noticeAt } from '../src/content/notices.ts';
import { NOTICES } from '../src/content/archive/index.ts';

describe('the notice board', () => {
  it('has a pool and shows the same notice within a slot', () => {
    expect(NOTICES.length).toBeGreaterThanOrEqual(40);
    const t = Date.UTC(2026, 10, 28, 12, 3);
    expect(noticeAt(t)?.id).toBe(noticeAt(t + 60_000)?.id);
  });
  it('changes from one slot to the next, and varies over a day', () => {
    const t0 = Date.UTC(2026, 10, 28, 0, 0);
    const seen = new Set<string>();
    let prev = '';
    for (let k = 0; k < 144; k++) {
      const id = noticeAt(t0 + k * NOTICE_MS)!.id;
      expect(id).not.toBe(prev);
      prev = id;
      seen.add(id);
    }
    expect(seen.size).toBeGreaterThan(30);
  });
});
