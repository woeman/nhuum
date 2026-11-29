import { migrate } from '../../src/core/storage.ts';

/** Run a session and a completion with extra fields through the save cleaner. */
export function cleanForTest(sessionExtra: Record<string, unknown>, completionExtra: Record<string, unknown>) {
  const save = migrate({
    schema: 1,
    epoch: 1,
    profile: { callsign: '', createdAt: 1, onboarded: true },
    covenant: { changes: [] },
    completions: [{ sessionId: 'c', key: 'tribute:tribute-e001@1', ritual: 'tribute', puzzleId: 'tribute-e001', v: 1, difficulty: 'easy', at: 5, elapsedMs: 1, hints: 0, numerals: 'dual', eligible: true, ...completionExtra }],
    sessions: { 'tribute:tribute-e001@1': { sessionId: 's', key: 'tribute:tribute-e001@1', startedAt: 1, elapsedMs: 0, hints: 0, state: null, updatedAt: 1, ...sessionExtra } },
    unlocked: {},
    read: {},
    flags: {},
  } as never, 10);
  return { session: save.sessions['tribute:tribute-e001@1'], completion: save.completions[0] };
}
