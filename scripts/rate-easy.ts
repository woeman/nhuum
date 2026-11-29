// Representative-effort report for the Easy banks (npm run rate-easy).
import { readFileSync } from 'node:fs';
import * as K from '../src/puzzles/kakuro/solver.ts';
import { conduitDecisions } from '../src/puzzles/conduit/rate.ts';
const load = (n: string) => JSON.parse(readFileSync(new URL(`../src/content/banks/${n}.json`, import.meta.url), 'utf8')).puzzles;
const stat = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return `min ${s[0]} med ${s[Math.floor(s.length / 2)]} max ${s[s.length - 1]}`; };
for (const d of ['easy', 'medium']) {
  const o = load('order').filter((p: any) => p.difficulty === d);
  const groups: Record<string, any[]> = {};
  for (const p of o) (groups[p.givens.length] ??= []).push(p);
  for (const [len, ps] of Object.entries(groups)) console.log(`order ${d} ${len === '81' ? '9x9' : '6x6'} n=${ps.length} open cells ${stat(ps.map((p) => [...p.givens].filter((c: string) => c === '0').length))}`);
  const t = load('tribute').filter((p: any) => p.difficulty === d);
  console.log(`tribute ${d} n=${t.length} white ${stat(t.map((p: any) => [...p.layout].filter((c) => c === '.').length))} runs ${stat(t.map((p: any) => K.runsOf(p).length))} maxRun ${stat(t.map((p: any) => Math.max(...K.runsOf(p).map((r) => r.cells.length))))} passes ${stat(t.map((p: any) => p.rating.passes))}`);
  const c = load('conduit').filter((p: any) => p.difficulty === d);
  console.log(`conduit ${d} n=${c.length} cells ${stat(c.map((p: any) => p.rows * p.cols))} marks ${stat(c.map((p: any) => Object.keys(p.checkpoints).length))} walls ${stat(c.map((p: any) => p.walls.length))} decisions ${stat(c.map((p: any) => conduitDecisions(p).decisions))}`);
}
