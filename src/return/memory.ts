// Pure data used by the animation layer. No rule engine or puzzle solution is loaded here.
import type { Save } from '../core/storage.ts';
import type { ReturnFrame } from '../puzzles/return-frame.ts';

export const themes = ['swiss', 'archive', 'ink', 'glass'] as const;
export type Look = (typeof themes)[number];
const rituals = ['tribute', 'order', 'conduit', 'precedence'];

export interface World {
  seed: number;
  count: number;
  weights: number[];
  trace: number[];
  etch: number[];
  dominant: number;
  flow: number;
  pace: number;
  undo: number;
  notes: number;
  help: number;
  night: number;
  challenge: number;
}

export interface Scene extends World {
  theme: Look;
  kind: number;
  ritual: string;
  rows: number;
  cols: number;
  order: number[];
  values: number[];
  givens: number[];
  across?: Record<number, number>;
  down?: Record<number, number>;
  numbers: boolean;
  weather: number;
  wind: number;
  intensity: number;
}

export interface Returns {
  counters: number[];
  etch: number[];
  trace: number[];
  undo: number;
  notes: number;
  history: Scene[];
}

export const unit = (v: number) => Math.max(0, Math.min(1, v));
export function hash(n: number, salt: number): number {
  let x = Math.imul(n ^ salt, 0x9e3779b1);
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return (x ^ (x >>> 16)) >>> 0;
}
const rnd = (n: number, k: number) => hash(n, k) / 4294967296;

export function emptyReturns(seed: number): Returns {
  return {
    counters: [0, 0, 0, 0], etch: Array(60).fill(0),
    trace: Array.from({ length: 12 }, (_, i) => rnd(seed, 13 + i)),
    undo: 0, notes: 0, history: [],
  };
}

// Only the first two cards can swap. The last card is therefore stable,
// so checking the previous round needs no recursion or additional save state.
export function choice(seed: number, theme: Look, turn: number): number {
  function deck(round: number) {
    const s = hash(hash(seed, themes.indexOf(theme)), round);
    const cards = [0, 1, 2, 3, 4, 5];
    for (let i = 5; i > 0; i--) {
      const j = hash(s, i) % (i + 1);
      [cards[i], cards[j]] = [cards[j], cards[i]];
    }
    return cards;
  }
  const round = Math.floor(turn / 6);
  const d = deck(round);
  if (round && d[0] === deck(round - 1)[5]) [d[0], d[1]] = [d[1], d[0]];
  return d[turn % 6];
}

export function world(save: Save): World {
  const id = save.profile.createdAt;
  const h = save.returns ?? emptyReturns(id);
  const weights = [0, 0, 0, 0];
  let count = 0, pace = 0, flow = 0, help = 0, night = 0, challenge = 0;
  for (const r of save.completions) {
    if (!r.eligible || r.lab) continue;
    const i = rituals.indexOf(r.ritual);
    if (i < 0) continue;
    count++;
    weights[i]++;
    pace += 1 / (1 + r.elapsedMs / 125000);
    flow += 1 / (1 + (r.errors || 0) + r.hints);
    help += r.hints ? 1 : 0;
    night += r.hour != null && (r.hour < 6 || r.hour > 18) ? 1 : 0;
    challenge += r.difficulty === 'hard' ? 1 : r.difficulty === 'medium' ? .5 : .1;
  }
  const n = count || 1;
  return {
    seed: hash(id, 502), count, weights, dominant: weights.indexOf(Math.max(...weights)),
    pace: count ? pace / n : .48, flow: count ? flow / n : .5, night: night / n,
    challenge: challenge / n, help: help / n,
    trace: h.trace.slice(), etch: h.etch.slice(), undo: h.undo, notes: h.notes,
  };
}

export function weather(w: World, theme: Look, now: number) {
  // One front spans the journey from the home sphere into the board.
  const span = Math.floor(now / 90000);
  const i = themes.indexOf(theme);
  const s = hash(hash(w.seed, i), span);
  const weights = [w.flow, w.pace, w.undo, w.notes].map(v => .25 + v * .75);
  weights[(w.dominant + i) % 4] += .38;
  weights[3] += .22 * w.night;
  let p = rnd(s, 4) * weights.reduce((a, b) => a + b, 0);
  let k = 0;
  while (k < 3 && p >= weights[k]) p -= weights[k++];
  return { weather: k, intensity: .42 + rnd(s, 2) * .24 + .2 * w.challenge, wind: rnd(s, 3) * 1.7 - .85 };
}

// Called only after the real board has been accepted by App.complete.
// A replay or practice run cannot create an engraving or change the player's portrait.
export function capture(save: Save, frame: ReturnFrame, theme: Look, practice: boolean,
  sky: ReturnType<typeof weather>, changes: { notes: number; undo: number; moves: number }): Scene {
  const id = save.profile.createdAt;
  const h = save.returns ??= emptyReturns(id);
  const index = themes.indexOf(theme);
  const turn = h.counters[index]++;
  const kind = choice(id, theme, turn);
  let mark = hash(id, frame.rows * 100 + frame.cols);
  for (const ch of frame.key) mark = hash(mark, ch.charCodeAt(0));
  for (const i of frame.cells) mark = hash(mark, i * 83 + (frame.values[i] || 0));
  const seed = hash(hash(mark, turn), index);
  if (!practice) {
    h.etch[mark % 60] += 1 + rnd(mark, 715) * .96;
    const n = Math.max(1, changes.moves);
    h.notes = .7 * h.notes + .3 * unit(changes.notes * 5 / n);
    h.undo = .7 * h.undo + .3 * unit(changes.undo * 9 / n);
    frame.cells.forEach((v, j) => {
      const k = (v + j * 3) % 12;
      h.trace[k] = .62 * h.trace[k] + .38 * rnd(mark, j + v);
    });
  }
  const scene: Scene = {
    ...world(save), ...sky, seed, theme, kind, ritual: frame.ritual,
    rows: frame.rows, cols: frame.cols, order: frame.cells.slice(), values: frame.values.slice(),
    givens: frame.givens.slice(), across: frame.across, down: frame.down,
    numbers: save.settings.numerals === 'translated',
  };
  if (!practice) {
    h.history.unshift(scene);
    if (h.history.length > 12) h.history.length = 12;
  }
  return scene;
}

const natural = (v: unknown, max = 4294967295): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max;
const vector = (v: unknown, n: number, max: number): v is number[] =>
  Array.isArray(v) && v.length === n && v.every(x => Number.isFinite(x) && x >= 0 && x <= max);
const fraction = (x: unknown) => typeof x === 'number' && x >= 0 && x <= 1;
function validScene(x: unknown): x is Scene {
  if (!x || typeof x !== 'object') return false;
  const a = x as Scene;
  if (!natural(a.rows, 9) || a.rows < 4 || !natural(a.cols, 9) || a.cols < 4) return false;
  const n = a.cols * a.rows;
  const digits = (v: number[]) => vector(v, n, 81) && v.every(Number.isInteger);
  const sums = (v: Scene['across']) => v == null || (typeof v === 'object' &&
    Object.keys(v).length <= n && Object.entries(v).every(([k, value]) => natural(+k, n - 1) && natural(value, 45)));
  return themes.includes(a.theme) && rituals.includes(a.ritual) && natural(a.kind, 5) &&
    natural(a.weather, 3) && natural(a.seed) && natural(a.count) && natural(a.dominant, 3) &&
    vector(a.weights, 4, 1e7) && vector(a.etch, 60, 1e7) && vector(a.trace, 12, 1) &&
    Array.isArray(a.order) && a.order.length > 0 && a.order.length <= n &&
    a.order.every(i => natural(i, n - 1)) && new Set(a.order).size === a.order.length &&
    digits(a.values) && digits(a.givens) && sums(a.across) && sums(a.down) && typeof a.numbers === 'boolean' &&
    Number.isFinite(a.wind) && Math.abs(a.wind) <= 1 &&
    [a.flow, a.pace, a.notes, a.undo, a.help, a.night, a.challenge, a.intensity].every(fraction);
}

export function readReturns(raw: unknown): Returns | undefined {
  if (!raw || typeof raw !== 'object') return;
  const h = raw as Returns;
  if (!vector(h.counters, 4, 1e8) || !h.counters.every(Number.isInteger) ||
      !vector(h.etch, 60, 1e7) || !vector(h.trace, 12, 1) || !fraction(h.notes) || !fraction(h.undo)) return;
  return { counters: h.counters, etch: h.etch, trace: h.trace, notes: h.notes, undo: h.undo,
    history: Array.isArray(h.history) ? h.history.slice(0, 12).filter(validScene) : [] };
}
