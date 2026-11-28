import { describe, expect, it } from 'vitest';
import { evaluate, requestPlan, windowsFor, type Credit, type PlanChange, type Plan } from '../src/core/covenant.ts';
import { startOfDay, addDays } from '../src/core/time.ts';

const TZ = 'Australia/Sydney';
const at = (key: string, hh = 12, tz = TZ) => startOfDay(key, tz) + hh * 3_600_000;
const mid = (key: string, tz = TZ) => startOfDay(key, tz);
let n = 0;
const tribute = (t: number): Credit => ({ at: t, key: `p${n++}` });

function enrol(plan: Plan, requestedOn: string, tz = TZ): PlanChange[] {
  return requestPlan([], plan, at(requestedOn, 10, tz), tz);
}

describe('enrolment', () => {
  it('takes effect at the next local midnight and never penalises before it', () => {
    const ch = enrol({ kind: 'daily' }, '2026-11-30');
    expect(ch[0].at).toBe(mid('2026-12-01'));
    const s = evaluate(ch, [], at('2026-11-30', 23));
    expect(s.plan).toBeNull();
    expect(s.pending?.plan.kind).toBe('daily');
    expect(s.condition).toBe('none');
  });

  it('daily: no miss is recognised until the day has closed', () => {
    const ch = enrol({ kind: 'daily' }, '2026-11-30');
    const s = evaluate(ch, [], at('2026-12-01', 23));
    expect(s.condition).toBe('stable');
    expect(s.arrears).toBe(0);
    expect(s.current?.need).toBe(1);
    expect(s.current?.credited).toBe(0);
  });
});

describe('daily plan', () => {
  const ch = enrol({ kind: 'daily' }, '2026-11-30');

  it('keeps a streak across consecutive days', () => {
    const credits = ['2026-12-01', '2026-12-02', '2026-12-03'].map((d) => tribute(at(d)));
    const s = evaluate(ch, credits, at('2026-12-04', 9));
    expect(s.streak).toBe(3);
    expect(s.best).toBe(3);
    expect(s.condition).toBe('stable');
  });

  it('first miss opens a seven-day grace period with an exact deadline', () => {
    const credits = [tribute(at('2026-12-01'))];
    const s = evaluate(ch, credits, at('2026-12-03', 9));
    expect(s.condition).toBe('unstable');
    expect(s.arrears).toBe(1);
    expect(s.graceStart).toBe(mid('2026-12-03'));
    expect(s.deadline).toBe(mid('2026-12-10'));
    expect(s.streak).toBe(1);
  });

  it('later misses add arrears without moving the deadline', () => {
    const credits = [tribute(at('2026-12-01'))];
    const s = evaluate(ch, credits, at('2026-12-06', 9));
    expect(s.arrears).toBe(4); // 2, 3, 4, 5 Dec
    expect(s.deadline).toBe(mid('2026-12-10'));
  });

  it('a single solve is either current credit or catch-up, never both', () => {
    const credits = [tribute(at('2026-12-01')), tribute(at('2026-12-03', 8)), tribute(at('2026-12-03', 9))];
    const s = evaluate(ch, credits, at('2026-12-03', 10));
    const alloc = Object.values(s.allocations);
    expect(alloc).toEqual(['current', 'current', 'catch-up']);
    expect(s.arrears).toBe(0);
    expect(s.condition).toBe('stable');
    expect(s.recoveries).toBe(1);
  });

  it('recovering preserves streak continuity and counts the settled day', () => {
    const credits = [tribute(at('2026-12-01')), tribute(at('2026-12-03', 8)), tribute(at('2026-12-03', 9))];
    const s = evaluate(ch, credits, at('2026-12-04', 10));
    // 1 Dec kept, 2 Dec settled, 3 Dec kept
    expect(s.streak).toBe(3);
  });

  it('the same completion key is never counted twice', () => {
    const c = tribute(at('2026-12-01'));
    const s = evaluate(ch, [c, { ...c }, { ...c, at: c.at + 1000 }], at('2026-12-02', 10));
    expect(Object.keys(s.allocations)).toHaveLength(1);
    expect(s.streak).toBe(1);
  });

  it('extra tributes with nothing owed are recorded as extra', () => {
    const s = evaluate(ch, [tribute(at('2026-12-01', 9)), tribute(at('2026-12-01', 10))], at('2026-12-01', 11));
    expect(Object.values(s.allocations)).toEqual(['current', 'extra']);
  });

  it('expires at the deadline: streak ends, best kept, arrears cleared, fresh cycle next day', () => {
    const credits = ['2026-12-01', '2026-12-02'].map((d) => tribute(at(d)));
    const s = evaluate(ch, credits, mid('2026-12-11') + 1000);
    expect(s.lapses).toBe(1);
    expect(s.streak).toBe(0);
    expect(s.best).toBe(2);
    expect(s.arrears).toBe(0);
    expect(s.graceStart).toBeNull();
    expect(s.condition).toBe('lapsed');
  });

  it('does not expire one second before the deadline', () => {
    const credits = [tribute(at('2026-12-01'))];
    const s = evaluate(ch, credits, mid('2026-12-10') - 1000);
    expect(s.lapses).toBe(0);
    expect(s.condition).toBe('unstable');
  });

  it('after a lapse a kept day returns to stable and the next miss opens a new grace period', () => {
    const credits = [tribute(at('2026-12-01')), tribute(at('2026-12-10')), tribute(at('2026-12-11'))];
    let s = evaluate(ch, credits, at('2026-12-12', 9));
    expect(s.condition).toBe('stable');
    expect(s.streak).toBe(2);
    s = evaluate(ch, credits, at('2026-12-13', 9));
    expect(s.condition).toBe('unstable');
    expect(s.deadline).toBe(mid('2026-12-20'));
    expect(s.arrears).toBe(1);
  });

  it('catch-up after the deadline does not count', () => {
    const credits = [tribute(at('2026-12-01')), tribute(at('2026-12-10', 1)), tribute(at('2026-12-10', 2))];
    const s = evaluate(ch, credits, at('2026-12-10', 3));
    expect(s.lapses).toBe(1);
    expect(s.allocations[credits[1].key]).toBe('current');
    expect(s.allocations[credits[2].key]).toBe('extra');
  });
});

describe('weekly plan', () => {
  // Requested Monday 30 Nov -> effective Tuesday 1 Dec; first week is partial (6 days).
  const ch = enrol({ kind: 'weekly', target: 3 }, '2026-11-30');

  it('prorates the partial first week down, never up', () => {
    const w = windowsFor({ kind: 'weekly', target: 3 }, TZ, mid('2026-12-01'), Infinity, mid('2026-12-01'));
    expect(w[0].need).toBe(2); // floor(3 * 6 / 7)
  });

  it('measures completions across the week, not per day', () => {
    const credits = [tribute(at('2026-12-02')), tribute(at('2026-12-02', 13))];
    const s = evaluate(ch, credits, at('2026-12-08'));
    expect(s.streak).toBe(1);
    expect(s.condition).toBe('stable');
  });

  it('a short week is recognised only after Sunday closes', () => {
    const credits = [tribute(at('2026-12-02'))];
    let s = evaluate(ch, credits, at('2026-12-06', 23));
    expect(s.condition).toBe('stable');
    s = evaluate(ch, credits, at('2026-12-07', 1));
    expect(s.condition).toBe('unstable');
    expect(s.arrears).toBe(1);
    expect(s.deadline).toBe(mid('2026-12-14'));
  });

  it('weekly deficit counts the shortfall', () => {
    const s = evaluate(ch, [], at('2026-12-07', 1));
    expect(s.arrears).toBe(2);
  });

  it('surplus in the following week pays arrears', () => {
    const credits = [tribute(at('2026-12-02'))];
    const more = [8, 9, 10, 11].map((d) => tribute(at(`2026-12-${String(d).padStart(2, '0')}`)));
    const s = evaluate(ch, [...credits, ...more], at('2026-12-11', 13));
    expect(s.arrears).toBe(0);
    expect(s.recoveries).toBe(1);
    expect(s.condition).toBe('stable');
  });
});

describe('plan changes', () => {
  it('a change waits until the next midnight and keeps lifetime counters', () => {
    let ch = enrol({ kind: 'daily' }, '2026-11-30');
    const credits = [tribute(at('2026-12-01')), tribute(at('2026-12-02'))];
    ch = requestPlan(ch, { kind: 'weekly', target: 1 }, at('2026-12-02', 15), TZ);
    const s = evaluate(ch, credits, at('2026-12-03', 10));
    expect(s.plan).toEqual({ kind: 'weekly', target: 1 });
    expect(s.streak).toBe(2);
    expect(s.best).toBe(2);
  });

  it('a second request before midnight replaces the first', () => {
    let ch = enrol({ kind: 'daily' }, '2026-11-30');
    ch = requestPlan(ch, { kind: 'weekly', target: 5 }, at('2026-11-30', 11), TZ);
    expect(ch).toHaveLength(1);
    expect(ch[0].plan).toEqual({ kind: 'weekly', target: 5 });
  });

  it('casual closes the covenant gently: no arrears, no grace', () => {
    let ch = enrol({ kind: 'daily' }, '2026-11-30');
    ch = requestPlan(ch, { kind: 'casual' }, at('2026-12-03', 10), TZ);
    const s = evaluate(ch, [tribute(at('2026-12-01'))], at('2026-12-20'));
    expect(s.condition).toBe('dormant');
    expect(s.arrears).toBe(0);
    expect(s.best).toBe(1);
    expect(s.lapses).toBe(0);
  });

  it('pausing suspends the grace clock and resuming gives the remaining time back', () => {
    let ch = enrol({ kind: 'daily' }, '2026-11-30');
    const credits = [tribute(at('2026-12-01'))];
    // Miss 2 Dec -> grace from 3 Dec 00:00, deadline 10 Dec 00:00. Pause at 4 Dec 00:00 (6 days left).
    ch = requestPlan(ch, { kind: 'paused' }, mid('2026-12-04'), TZ);
    let s = evaluate(ch, credits, at('2026-12-25'));
    expect(s.condition).toBe('paused');
    expect(s.lapses).toBe(0);
    expect(s.arrears).toBe(2); // 2 Dec and 3 Dec
    // Resume requested 25 Dec, effective 26 Dec 00:00; deadline 6 days later.
    ch = requestPlan(ch, { kind: 'daily' }, at('2026-12-25'), TZ);
    s = evaluate(ch, credits, at('2026-12-26'));
    expect(s.condition).toBe('unstable');
    expect(s.deadline).toBe(mid('2026-12-26') + (mid('2026-12-10') - mid('2026-12-04')));
  });

  it('a pause mid-day removes that day\'s obligation', () => {
    let ch = enrol({ kind: 'daily' }, '2026-11-30');
    ch = requestPlan(ch, { kind: 'paused' }, at('2026-12-01', 15), TZ);
    const s = evaluate(ch, [], at('2026-12-05'));
    expect(s.arrears).toBe(0);
    expect(s.condition).toBe('paused');
  });
});

describe('time zones and daylight saving', () => {
  it('Sydney: the day DST starts (23 h) and ends (25 h) are each one window', () => {
    // DST starts 4 Oct 2026 in Sydney, ends 5 Apr 2026.
    const ch = enrol({ kind: 'daily' }, '2026-10-02');
    const credits = ['2026-10-03', '2026-10-04', '2026-10-05'].map((d) => tribute(at(d, 12)));
    const s = evaluate(ch, credits, at('2026-10-06', 1));
    expect(s.streak).toBe(3);
    expect(s.condition).toBe('stable');
    expect(mid('2026-10-05') - mid('2026-10-04')).toBe(23 * 3_600_000);
  });

  it('New York: tributes at 23:30 local count for that local day, including the 23-hour DST day', () => {
    const tz = 'America/New_York';
    const ch = enrol({ kind: 'daily' }, '2026-03-06', tz);
    const credits = [tribute(mid('2026-03-07', tz) + 23.5 * 3_600_000), tribute(mid('2026-03-08', tz) + 22.5 * 3_600_000)];
    const s = evaluate(ch, credits, mid('2026-03-09', tz) + 3_600_000);
    expect(s.streak).toBe(2);
    expect(mid('2026-03-09', tz) - mid('2026-03-08', tz)).toBe(23 * 3_600_000);
  });

  it('the grace deadline is local midnight seven calendar days on, even across DST', () => {
    const ch = enrol({ kind: 'daily' }, '2026-09-30');
    const s = evaluate(ch, [tribute(at('2026-10-01'))], at('2026-10-03'));
    expect(s.deadline).toBe(mid('2026-10-10'));
    expect(s.deadline! - s.graceStart!).toBe(7 * 86_400_000 - 3_600_000);
  });

  it('week boundaries follow Monday in the covenant zone', () => {
    const w = windowsFor({ kind: 'weekly', target: 3 }, TZ, mid('2026-12-07'), Infinity, mid('2026-12-20'));
    expect(w.map((x) => x.key)).toEqual(['2026-12-07', '2026-12-14']);
    expect(w[0].end).toBe(mid(addDays('2026-12-07', 7)));
  });
});
