// Validates held (unreleased) archive drops under src/content/archive/held/
// together with every shipped package, as if they had all been released.
//   node --experimental-strip-types scripts/validate-held.ts            all held drops
//   node --experimental-strip-types scripts/validate-held.ts 004        shipped + held drops up to 004
// Held drops are not loaded by the app (src/content/archive/index.ts only
// globs packages/). Releasing one is `git mv held/NNN-name packages/NNN-name`.
// Exits non-zero on errors; prints warnings for a human to judge. Warnings
// about the audio/ folder are expected (the loader ignores subfolders).

import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkArchive } from './archive-check.ts';
import { readManifest, readPackages } from './validate-archive.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const heldDir = join(root, 'src/content/archive/held');
const upTo = process.argv[2];

const shipped = readPackages();
const held = existsSync(heldDir) ? readPackages(heldDir).filter((p) => /^[0-9]{3}-/.test(p.name) && (!upTo || p.name.slice(0, 3) <= upTo)) : [];
const clash = held.filter((h) => shipped.some((s) => s.name.slice(0, 3) === h.name.slice(0, 3)));
const { errors, warnings, counts } = checkArchive({ packages: [...shipped, ...held], manifest: readManifest() });
for (const c of clash) errors.push(`${c.name}: package number ${c.name.slice(0, 3)} is already shipped`);
for (const w of warnings) console.log(`warning  ${w}`);
for (const e of errors) console.log(`error    ${e}`);
console.log(
  `\n${shipped.length} shipped + ${held.length} held: ${counts.records} records, ${counts.murmured} murmured, ${counts.clips} clips, ${counts.notices} notices, ${counts.logs} logs, ${counts.art} art, ${counts.dialect} dialect. ${errors.length} error${errors.length === 1 ? '' : 's'}, ${warnings.length} warning${warnings.length === 1 ? '' : 's'}.`,
);
process.exit(errors.length ? 1 : 0);
