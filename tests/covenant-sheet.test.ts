import { describe, expect, it } from 'vitest';
import { covenantChoice, describePlan } from '../src/core/covenant.ts';

// Regression: the custom stepper showed 4 while the summary said 3 a week.
describe('covenant sheet starting choice', () => {
  it('starts the stepper on the same count the summary shows', () => {
    for (const plan of [null, { kind: 'daily' as const }, { kind: 'casual' as const }, { kind: 'paused' as const }]) {
      const c = covenantChoice(plan);
      expect(c.custom).toBe(3);
    }
    expect(covenantChoice(null).choice).toBe('w3');
  });
  it('maps weekly targets to presets or custom with the same number', () => {
    for (let t = 1; t <= 7; t++) {
      const c = covenantChoice({ kind: 'weekly', target: t });
      expect(c.custom).toBe(t);
      expect(c.choice).toBe(t === 1 ? 'w1' : t === 3 ? 'w3' : t === 5 ? 'w5' : 'custom');
      expect(describePlan({ kind: 'weekly', target: c.custom })).toContain(`${t} tribute`);
    }
  });
});
