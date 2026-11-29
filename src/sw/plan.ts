// Build-time plan for the service worker (used by vite.config.ts; node only).
//
// One cache that survives deploys. Every file is stored under a key that
// changes only when its content does: Vite's hashed files under their own
// names, everything from public/ under `path?v=<content hash>`. A new build
// therefore downloads only what actually changed, and the worker deletes
// whatever the new build no longer lists.
//
// What is fetched on install (the shell) is kept small: the page, the code,
// the fonts it uses, the window plates and the smallest size of each piece of
// art outside the evidence (landscape backdrops wait for a wide screen). Larger sizes and the recovered evidence are cached
// the first time a screen asks for them; offline, a missing size is answered
// with any other size of the same image that is already cached.

export interface CachePlan {
  /** Built files and public files fetched on install, as `./path`. */
  shell: string[];
  /** Every public file with its content hash, as `./path` → rev. */
  revs: Record<string, string>;
  /** Changes whenever anything above changes; names the worker. */
  version: string;
}

/**
 * Never fetched on install: video (the worker leaves it to the network), the archive's evidence, the landscape cuts only
 * wide screens use, and the large home-screen icons (the phone fetches those
 * itself when the app is installed). Also the long ambient loops (2–3 MB
 * each): sound is off by default, so a phone downloads them only once a player
 * turns sound on.
 */
const LAZY = [/\.mp4$/, /^art\/evidence\//, /-landscape-\d+\.webp$/, /^icons\/icon-/, /^audio\/[a-z-]+-ambient\.mp3$/];

export function fnv(s: string | Uint8Array): string {
  let h = 0x811c9dc5;
  if (typeof s === 'string') {
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
  } else {
    for (let i = 0; i < s.length; i++) {
      h ^= s[i];
      h = Math.imul(h, 0x01000193);
    }
  }
  return (h >>> 0).toString(36);
}

/** `art/x-640.webp` → ['art/x', 640]; files without a width give null. */
export function sized(path: string): [string, number] | null {
  const m = /^(.*)-(\d{2,4})\.webp$/.exec(path);
  return m ? [m[1], Number(m[2])] : null;
}

/**
 * built: Vite's output file names (hashed). pub: public/ files relative to
 * public/, with their bytes. Returns what the worker needs.
 */
export function planCache(built: string[], pub: Array<{ path: string; bytes: Uint8Array }>): CachePlan {
  const files = pub.filter((f) => !f.path.endsWith('.md') && !f.path.split('/').some((s) => s.startsWith('.')));
  // The smallest width of each sized image.
  const smallest = new Map<string, number>();
  for (const f of files) {
    const s = sized(f.path);
    if (s) smallest.set(s[0], Math.min(smallest.get(s[0]) ?? Infinity, s[1]));
  }
  const revs: Record<string, string> = {};
  const shellPub: string[] = [];
  for (const f of [...files].sort((a, b) => (a.path < b.path ? -1 : 1))) {
    revs[`./${f.path}`] = fnv(f.bytes);
    if (LAZY.some((re) => re.test(f.path))) continue;
    const s = sized(f.path);
    if (s && smallest.get(s[0]) !== s[1]) continue;
    shellPub.push(`./${f.path}`);
  }
  const code = built
    .filter((f) => !f.endsWith('.map') && f !== 'sw.js' && f !== 'index.html')
    // Every browser that runs a service worker takes the woff2; the woff twins stay on the network.
    .filter((f) => !f.endsWith('.woff'))
    .sort()
    .map((f) => `./${f}`);
  const shell = ['./', ...code, ...shellPub];
  const version = fnv(JSON.stringify([shell, revs]));
  return { shell, revs, version };
}
