// Grows the Easy Conduit bank to a year of daily seals (280) without touching
// a shipped chamber:
//
//   node --experimental-strip-types scripts/extend-conduit-easy.ts [280]
//
// Each round appends new chambers (npm run banks -- conduit --extend N
// --diffs easy), tunes their checkpoints into the Easy decisions band with
// scripts/retune-conduit-easy.ts, then drops any new chamber the tuner could
// not bring into the band and renumbers the new ones so ids stay continuous.
// New chambers have never shipped, so they keep v1 whatever the tuner did.

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { conduitDecisions } from '../src/puzzles/conduit/rate.ts';

const WANT = Number(process.argv[2] ?? 280);
const FILE = new URL('../src/content/banks/conduit.json', import.meta.url);
const SHIPPED = 70; // chambers e001..e070 shipped before this script existed
// The Easy band for chambers after 15 (scripts/retune-conduit-easy.ts).
const LO = 6;
const HI = 9;
const pad = (k: number) => String(k).padStart(3, '0');
const num = (p: { id: string }) => Number(p.id.slice(-3));
const run = (args: string[]) => execFileSync('npm', ['run', '-s', ...args], { stdio: 'inherit' });

for (let round = 1; round <= 8; round++) {
  run(['banks', '--', 'conduit', '--extend', String(WANT), '--diffs', 'easy']);
  run(['retune:conduit']);
  const bank = JSON.parse(readFileSync(FILE, 'utf8'));
  const easy = bank.puzzles.filter((p: any) => p.difficulty === 'easy');
  const rest = bank.puzzles.filter((p: any) => p.difficulty !== 'easy');
  // A retuned chamber can land on a route another chamber already uses: drop it.
  const routes = new Set<string>(bank.puzzles.filter((p: any) => p.difficulty !== 'easy' || num(p) <= SHIPPED).map((p: any) => JSON.stringify(p.solution)));
  const kept = easy.filter((p: any) => {
    if (num(p) <= SHIPPED) return true;
    const d = conduitDecisions(p).decisions;
    const route = JSON.stringify(p.solution);
    if (d < LO || d > HI || routes.has(route)) return false;
    routes.add(route);
    return true;
  });
  let k = SHIPPED;
  for (const p of kept) {
    if (num(p) <= SHIPPED) continue;
    p.id = `conduit-e${pad(++k)}`;
    p.v = 1;
  }
  bank.puzzles = [...kept, ...rest];
  writeFileSync(FILE, JSON.stringify(bank, null, 1) + '\n');
  console.log(`round ${round}: ${kept.length} easy (${easy.length - kept.length} dropped)`);
  if (kept.length >= WANT) break;
}
