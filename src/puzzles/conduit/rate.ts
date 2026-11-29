// A human-style effort rater for the Conduit. A player tracing the line from 1
// can see three things without searching: a sealed wall, a checkpoint that is
// not next, and a move that strands part of the board (a cell left with only
// one way in, or a region cut off from the line). Walking the solution, any step
// where those visible checks still leave more than one move is a decision the
// player has to think through. A board with almost no decisions draws itself.

import { adjacency, cellOfCheckpoint, checkpointCount, type ConduitGrid } from './solver.ts';

export interface ConduitEffort {
  /** Steps where more than one move survives the visible checks. */
  decisions: number;
  /** Steps where more than two moves survive (a real fork). */
  forks: number;
  /** Cells on the path (steps after the start). */
  steps: number;
}

export function conduitDecisions(g: ConduitGrid & { solution: readonly number[] }): ConduitEffort {
  const n = g.rows * g.cols;
  const adj = adjacency(g);
  const K = checkpointCount(g);
  const end = cellOfCheckpoint(g, K);
  const visited = new Uint8Array(n);
  const path = g.solution;
  visited[path[0]] = 1;
  let expect = 2;
  let decisions = 0;
  let forks = 0;

  const viable = (head: number, left: number): boolean => {
    if (left === 0) return head === end;
    for (let i = 0; i < n; i++) {
      if (visited[i] || i === end) continue;
      let deg = 0;
      for (const j of adj[i]) if (!visited[j] || j === head) deg++;
      if (deg < 2) return false;
    }
    const seen = new Uint8Array(n);
    const q: number[] = [];
    for (const j of adj[head]) if (!visited[j] && !seen[j]) (seen[j] = 1), q.push(j);
    let reached = 0;
    while (q.length) {
      const c = q.pop()!;
      reached++;
      for (const j of adj[c]) if (!visited[j] && !seen[j]) (seen[j] = 1), q.push(j);
    }
    return reached === left;
  };

  for (let k = 1; k < path.length; k++) {
    const head = path[k - 1];
    const left = n - k; // cells still unvisited before this step
    let options = 0;
    for (const j of adj[head]) {
      if (visited[j]) continue;
      const cp = g.checkpoints[j];
      if (cp !== undefined && (cp !== expect || (cp === K && left !== 1))) continue;
      visited[j] = 1;
      if (viable(j, left - 1)) options++;
      visited[j] = 0;
    }
    if (options > 1) decisions++;
    if (options > 2) forks++;
    visited[path[k]] = 1;
    if (g.checkpoints[path[k]] === expect) expect++;
  }
  return { decisions, forks, steps: path.length - 1 };
}
