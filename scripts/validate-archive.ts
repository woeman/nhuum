// Validates every living-archive package under src/content/archive/packages/.
//   npm run archive
//   node --experimental-strip-types scripts/validate-archive.ts
// Exits non-zero on errors; prints warnings for a human to judge.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkArchive, type PackageInput } from './archive-check.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Every package folder with every file in it, read from disk. */
export function readPackages(dir = join(root, 'src/content/archive/packages')): PackageInput[] {
  return readdirSync(dir)
    .filter((n) => !n.startsWith('.') && statSync(join(dir, n)).isDirectory())
    .sort()
    .map((name) => {
      const files: Record<string, string> = {};
      for (const f of readdirSync(join(dir, name))) if (statSync(join(dir, name, f)).isFile() && !f.startsWith('.')) files[f] = readFileSync(join(dir, name, f), 'utf8');
      return { name, files };
    });
}

export function readManifest(): string {
  // The evidence images are listed in evidence.json and spread into ART.
  return readFileSync(join(root, 'src/assets/manifest.ts'), 'utf8') + '\n' + readFileSync(join(root, 'src/assets/evidence.json'), 'utf8');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const packages = readPackages();
  const { errors, warnings, counts } = checkArchive({ packages, manifest: readManifest() });
  for (const w of warnings) console.log(`warning  ${w}`);
  for (const e of errors) console.log(`error    ${e}`);
  console.log(
    `\n${packages.length} package${packages.length === 1 ? '' : 's'}: ${counts.records} records, ${counts.murmured} murmured lines, ${counts.clips} clips, ${counts.art} art items, ${counts.dialect} dialect variants, ${counts.notices} notices, ${counts.logs} terminal logs. ${errors.length} error${errors.length === 1 ? '' : 's'}, ${warnings.length} warning${warnings.length === 1 ? '' : 's'}.`,
  );
  process.exit(errors.length ? 1 : 0);
}
