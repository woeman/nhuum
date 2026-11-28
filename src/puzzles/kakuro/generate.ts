// Random Kakuro shapes for the bank generator (scripts/generate-banks.ts).

import * as K from './solver.ts';
import { neighbours } from '../conduit/solver.ts';

export function kakuroLayout(rows: number, cols: number, density: number, maxRun: number, r: () => number): string | null {
  const n = rows * cols;
  const L = new Array(n).fill('.');
  for (let c = 0; c < cols; c++) L[c] = '#';
  for (let rr = 0; rr < rows; rr++) L[rr * cols] = '#';
  // 180° symmetry around the white area (rows 1.., cols 1..).
  const mirror = (i: number) => {
    const rr = Math.floor(i / cols);
    const cc = i % cols;
    return (rows - rr) * cols + (cols - cc);
  };
  for (let rr = 1; rr < rows; rr++) {
    for (let cc = 1; cc < cols; cc++) {
      const i = rr * cols + cc;
      if (r() < density) {
        L[i] = '#';
        L[mirror(i)] = '#';
      }
    }
  }
  // Repair: break long runs, remove length-1 runs, until stable.
  for (let pass = 0; pass < 40; pass++) {
    let changed = false;
    const g: K.KakuroGrid = { rows, cols, layout: L.join(''), across: {}, down: {} };
    const runs = K.runsOf(g);
    const inRun = new Map<number, number>();
    for (const run of runs) {
      if (run.cells.length > maxRun) {
        const cut = run.cells[1 + Math.floor(r() * (run.cells.length - 2))];
        L[cut] = '#';
        L[mirror(cut)] = '#';
        changed = true;
        break;
      }
      for (const c of run.cells) inRun.set(c, (inRun.get(c) ?? 0) + (run.cells.length >= 2 ? 1 : 0));
    }
    if (changed) continue;
    for (let i = 0; i < n; i++) {
      if (L[i] === '.' && (inRun.get(i) ?? 0) < 2) {
        L[i] = '#';
        L[mirror(i)] = '#';
        changed = true;
      }
    }
    if (!changed) break;
  }
  const layout = L.join('');
  const g: K.KakuroGrid = { rows, cols, layout, across: {}, down: {} };
  const errs = K.runsOf(g).filter((x) => x.cells.length < 2 || x.cells.length > maxRun);
  if (errs.length) return null;
  const whites = [...layout].filter((ch) => ch === '.').length;
  if (whites < (rows - 1) * (cols - 1) * 0.5) return null;
  // White cells must form one connected area.
  const start = layout.indexOf('.');
  const seen = new Set([start]);
  const q = [start];
  while (q.length) {
    const i = q.pop()!;
    for (const j of neighbours({ rows, cols }, i)) if (layout[j] === '.' && !seen.has(j)) {
      seen.add(j);
      q.push(j);
    }
  }
  return seen.size === whites ? layout : null;
}


/**
 * Fill a shape and repair it until its clues have exactly one solution: while a
 * second solution exists, change one digit of the fill where the two disagree
 * (keeping runs free of repeats) and recompute the clues.
 */
export function uniqueKakuro(
  rows: number,
  cols: number,
  layout: string,
  r: () => number,
  maxIter = 120,
): { grid: K.KakuroGrid; values: number[] } | null {
  const vals = K.randomFill({ rows, cols, layout }, r);
  if (!vals) return null;
  const runs = K.runsOf({ rows, cols, layout, across: {}, down: {} });
  const cellRuns: number[][] = [...Array(rows * cols)].map(() => []);
  runs.forEach((run, k) => run.cells.forEach((c) => cellRuns[c].push(k)));
  for (let it = 0; it < maxIter; it++) {
    const g = K.cluesFor({ rows, cols, layout }, vals);
    const sols: number[][] = [];
    const n = K.countSolutions(g, 2, (s) => sols.push(s));
    if (n === 1) return { grid: g, values: vals };
    const other = sols.find((s) => s.some((v, i) => v !== vals[i]));
    if (!other) return null;
    const diff = [...vals.keys()].filter((i) => vals[i] !== other[i]);
    const cell = diff[Math.floor(r() * diff.length)];
    const usedByRuns = new Set<number>();
    for (const k of cellRuns[cell]) for (const c of runs[k].cells) if (c !== cell) usedByRuns.add(vals[c]);
    const options = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => d !== vals[cell] && !usedByRuns.has(d));
    if (!options.length) continue;
    // Prefer extreme digits: they push sums towards combinations with fewer alternatives.
    options.sort((a, b) => Math.abs(b - 5) - Math.abs(a - 5) || r() - 0.5);
    vals[cell] = r() < 0.7 ? options[0] : options[Math.floor(r() * options.length)];
  }
  return null;
}
