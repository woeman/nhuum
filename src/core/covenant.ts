// The Tribute Covenant: the player's chosen cadence, the seven-day Containment
// Grace Period, recovery and lapse.
//
// Everything is derived by replaying two append-only lists (plan changes and
// eligible tributes) up to "now". No timers run in the background; opening the
// app recomputes the state. The same inputs always give the same state, which
// is what the tests in tests/covenant.test.ts rely on.
//
// Rules (docs/COVENANT.md has the full text and boundary cases):
// - Windows are local calendar days (daily plan) or Monday–Sunday weeks (weekly
//   plan) in the covenant's time zone.
// - A plan change takes effect at the next local midnight. Pausing or going
//   casual takes effect at once. Changes never rewrite the past.
// - A window that closes short of its requirement is missed. The first miss
//   opens a grace period ending at local midnight seven days after the window
//   closed. Later misses add arrears but never move that deadline.
// - Each eligible tribute counts once: first towards the open window's
//   requirement, then towards arrears ("catch-up"), otherwise it is extra.
// - Clearing every arrear before the deadline restores containment; the missed
//   windows count as settled and the streak continues.
// - At the deadline with arrears outstanding the streak ends (best streak is
//   kept), arrears are cleared and the next window starts a fresh cycle.
// - Pausing suspends the grace clock; resuming gives back the remaining time.
// - Nothing permanent (lore, mastery, log, totals) is ever taken away.

import { addDays, dateKey, startOfDay, weekStart } from './time.ts';

export type Plan = { kind: 'daily' } | { kind: 'weekly'; target: number } | { kind: 'casual' } | { kind: 'paused' };

export interface PlanChange {
  /** When the change takes effect (not when it was requested). */
  at: number;
  plan: Plan;
  tz: string;
  requestedAt?: number;
}

export interface Credit {
  at: number;
  /** Stable key of the completion (ritual:puzzle@version). */
  key: string;
}

export interface CovenantConfig {
  graceDays: number;
}
export const DEFAULT_CONFIG: CovenantConfig = { graceDays: 7 };

export type Allocation = 'current' | 'catch-up' | 'extra';

export interface Window {
  id: string;
  kind: 'daily' | 'weekly';
  /** Local date key of the window's first day. */
  key: string;
  start: number;
  end: number;
  need: number;
  tz: string;
}

export type CovenantEventKind = 'enrolled' | 'kept' | 'missed' | 'recovered' | 'lapsed' | 'paused' | 'resumed' | 'closed' | 'changed';
export interface CovenantEvent {
  kind: CovenantEventKind;
  at: number;
  window?: string;
  arrears?: number;
  plan?: Plan;
}

export type Condition = 'none' | 'dormant' | 'paused' | 'stable' | 'unstable' | 'lapsed';

export interface CovenantState {
  plan: Plan | null;
  /** A change waiting for its effective time. */
  pending: PlanChange | null;
  tz: string | null;
  condition: Condition;
  streak: number;
  best: number;
  arrears: number;
  /** Missed windows that will count as settled if the grace period is recovered. */
  missedWindows: number;
  graceStart: number | null;
  deadline: number | null;
  /** 0 at the first miss, 1 at the deadline. */
  severity: number;
  current: (Window & { credited: number }) | null;
  allocations: Record<string, Allocation>;
  history: CovenantEvent[];
  kept: number;
  missed: number;
  recoveries: number;
  lapses: number;
}

const active = (p: Plan) => p.kind === 'daily' || p.kind === 'weekly';

const sodCache = new Map<string, number>();
function sod(key: string, tz: string): number {
  const k = `${tz}|${key}`;
  let v = sodCache.get(k);
  if (v === undefined) {
    v = startOfDay(key, tz);
    if (sodCache.size > 20000) sodCache.clear();
    sodCache.set(k, v);
  }
  return v;
}

/** When a plan requested at `now` takes effect. */
export function effectiveTime(plan: Plan, now: number, tz: string): number {
  if (plan.kind === 'paused' || plan.kind === 'casual') return now;
  return sod(addDays(dateKey(now, tz), 1), tz);
}

/** Add a plan request to the change list (dropping any not-yet-effective change it supersedes). */
export function requestPlan(changes: readonly PlanChange[], plan: Plan, now: number, tz: string): PlanChange[] {
  const at = effectiveTime(plan, now, tz);
  const kept = changes.filter((c) => c.at <= now);
  return [...kept, { at, plan, tz, requestedAt: now }];
}

/** Windows of one segment, from `from` until `to` or until the window containing `limit`. */
export function windowsFor(plan: Plan, tz: string, from: number, to: number, limit: number): Window[] {
  const out: Window[] = [];
  if (!active(plan)) return out;
  let key = plan.kind === 'daily' ? dateKey(from, tz) : weekStart(dateKey(from, tz));
  for (let guard = 0; guard < 20000; guard++) {
    const span = plan.kind === 'daily' ? 1 : 7;
    const ws = sod(key, tz);
    const we = sod(addDays(key, span), tz);
    const start = Math.max(ws, from);
    const end = Math.min(we, to);
    if (start >= to || start > limit) break;
    if (end > start) {
      let fullDays = 0;
      for (let d = 0; d < span; d++) {
        const ds = sod(addDays(key, d), tz);
        const de = sod(addDays(key, d + 1), tz);
        if (ds >= start && de <= end) fullDays++;
      }
      const need = plan.kind === 'daily' ? fullDays : fullDays === 7 ? plan.target : Math.floor((plan.target * fullDays) / 7);
      out.push({ id: `${plan.kind[0]}:${key}@${start}`, kind: plan.kind, key, start, end, need, tz });
    }
    key = addDays(key, span);
  }
  return out;
}

export function evaluate(changesIn: readonly PlanChange[], creditsIn: readonly Credit[], now: number, config: CovenantConfig = DEFAULT_CONFIG): CovenantState {
  const changes = [...changesIn].sort((a, b) => a.at - b.at);
  const credits = [...creditsIn].sort((a, b) => a.at - b.at);
  const effective = changes.filter((c) => c.at <= now);
  const pending = changes.find((c) => c.at > now) ?? null;

  const s: CovenantState = {
    plan: null,
    pending,
    tz: null,
    condition: 'none',
    streak: 0,
    best: 0,
    arrears: 0,
    missedWindows: 0,
    graceStart: null,
    deadline: null,
    severity: 0,
    current: null,
    allocations: {},
    history: [],
    kept: 0,
    missed: 0,
    recoveries: 0,
    lapses: 0,
  };
  let lapsed = false;
  let lapsedAt = -Infinity;
  let suspendedRemaining: number | null = null;

  // Segments and their windows.
  const windows: Window[] = [];
  effective.forEach((c, i) => {
    const to = i + 1 < effective.length ? effective[i + 1].at : Infinity;
    windows.push(...windowsFor(c.plan, c.tz, c.at, to, now));
  });
  const credited = new Map<string, number>();
  const windowAt = (t: number) => windows.find((w) => w.start <= t && t < w.end);

  type Ev = { t: number; order: number; run: () => void };
  const evs: Ev[] = [];
  for (const w of windows) if (w.end <= now) evs.push({ t: w.end, order: 0, run: () => close(w) });
  effective.forEach((c, i) => evs.push({ t: c.at, order: 1, run: () => segment(c, effective[i - 1]) }));
  for (const c of credits) if (c.at <= now) evs.push({ t: c.at, order: 2, run: () => credit(c) });
  evs.sort((a, b) => a.t - b.t || a.order - b.order);

  const graceOpen = () => s.graceStart !== null;
  const clearGrace = () => {
    s.graceStart = null;
    s.deadline = null;
    s.arrears = 0;
    s.missedWindows = 0;
    suspendedRemaining = null;
  };
  const checkExpiry = (t: number) => {
    if (graceOpen() && s.deadline !== null && s.deadline <= t && s.arrears > 0) {
      s.history.push({ kind: 'lapsed', at: s.deadline, arrears: s.arrears });
      s.lapses++;
      s.streak = 0;
      lapsed = true;
      lapsedAt = s.deadline!;
      clearGrace();
    }
  };

  function close(w: Window) {
    if (w.need <= 0) return;
    const got = credited.get(w.id) ?? 0;
    if (got >= w.need) {
      s.streak++;
      s.best = Math.max(s.best, s.streak);
      s.kept++;
      lapsed = false;
      s.history.push({ kind: 'kept', at: w.end, window: w.key });
      return;
    }
    // Windows that closed by the lapse belong to the old cycle, which has been cleared.
    if (w.end <= lapsedAt) return;
    s.arrears += w.need - got;
    s.missedWindows++;
    s.missed++;
    s.history.push({ kind: 'missed', at: w.end, window: w.key, arrears: s.arrears });
    if (!graceOpen()) {
      s.graceStart = w.end;
      s.deadline = sod(addDays(dateKey(w.end, w.tz), config.graceDays), w.tz);
    }
  }

  function segment(c: PlanChange, prev?: PlanChange) {
    if (c.plan.kind === 'paused') {
      if (graceOpen() && s.deadline !== null) {
        suspendedRemaining = s.deadline - c.at;
        s.deadline = null;
      }
      s.history.push({ kind: 'paused', at: c.at });
    } else if (c.plan.kind === 'casual') {
      if (prev && active(prev.plan)) s.history.push({ kind: 'closed', at: c.at });
      clearGrace();
      s.streak = 0;
      lapsed = false;
    } else {
      if (prev?.plan.kind === 'paused') {
        if (graceOpen() && suspendedRemaining !== null) {
          s.deadline = c.at + suspendedRemaining;
          suspendedRemaining = null;
        }
        s.history.push({ kind: 'resumed', at: c.at, plan: c.plan });
      } else if (!prev || !active(prev.plan)) s.history.push({ kind: 'enrolled', at: c.at, plan: c.plan });
      else s.history.push({ kind: 'changed', at: c.at, plan: c.plan });
    }
    s.plan = c.plan;
    s.tz = c.tz;
  }

  function credit(c: Credit) {
    if (s.allocations[c.key]) return; // the same completion never counts twice
    const w = windowAt(c.at);
    const got = w ? credited.get(w.id) ?? 0 : 0;
    if (w && got < w.need) {
      credited.set(w.id, got + 1);
      s.allocations[c.key] = 'current';
    } else if (s.arrears > 0) {
      s.arrears--;
      s.allocations[c.key] = 'catch-up';
      if (s.arrears === 0) {
        s.streak += s.missedWindows;
        s.best = Math.max(s.best, s.streak);
        s.recoveries++;
        s.history.push({ kind: 'recovered', at: c.at });
        clearGrace();
      }
    } else s.allocations[c.key] = 'extra';
  }

  for (const e of evs) {
    if (s.plan?.kind !== 'paused') checkExpiry(e.t);
    e.run();
  }
  if (s.plan?.kind !== 'paused') checkExpiry(now);

  const cur = windowAt(now);
  s.current = cur ? { ...cur, credited: credited.get(cur.id) ?? 0 } : null;
  if (!s.plan) s.condition = 'none';
  else if (s.plan.kind === 'casual') s.condition = 'dormant';
  else if (s.plan.kind === 'paused') s.condition = 'paused';
  else if (graceOpen()) s.condition = 'unstable';
  else if (lapsed) s.condition = 'lapsed';
  else s.condition = 'stable';
  if (graceOpen() && s.graceStart !== null) {
    const end = s.deadline ?? (suspendedRemaining !== null ? now + suspendedRemaining : now);
    s.severity = Math.max(0, Math.min(1, (now - s.graceStart) / Math.max(1, end - s.graceStart)));
    if (s.deadline === null && suspendedRemaining !== null) s.severity = Math.max(0, Math.min(1, 1 - suspendedRemaining / (config.graceDays * 86_400_000)));
  }
  return s;
}

/** Plain-language description of a plan, for confirmation screens. */
export function describePlan(p: Plan | null): string {
  if (!p) return 'No covenant';
  switch (p.kind) {
    case 'daily':
      return 'One tribute every local day';
    case 'weekly':
      return `${p.target} tribute${p.target === 1 ? '' : 's'} each week (Monday to Sunday)`;
    case 'casual':
      return 'Casual: no commitment';
    case 'paused':
      return 'Paused';
  }
}

/** The covenant sheet's options. Custom is any weekly target the presets don't cover. */
export type CovenantChoice = 'daily' | 'w1' | 'w3' | 'w5' | 'custom' | 'casual';

/**
 * Which option the covenant sheet starts on for a plan, and the custom stepper's
 * starting value. The stepper always starts on the same number the summary
 * shows (the plan's weekly target, or the default three), so opening Custom
 * never silently changes the count.
 */
export function covenantChoice(p: Plan | null): { choice: CovenantChoice; custom: number } {
  if (p?.kind === 'weekly') {
    const t = Math.max(1, Math.min(7, Math.round(p.target)));
    return { choice: t === 1 ? 'w1' : t === 3 ? 'w3' : t === 5 ? 'w5' : 'custom', custom: t };
  }
  if (p?.kind === 'daily') return { choice: 'daily', custom: 3 };
  if (p?.kind === 'casual') return { choice: 'casual', custom: 3 };
  return { choice: 'w3', custom: 3 };
}
