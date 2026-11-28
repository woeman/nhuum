import { defineConfig, type Plugin } from 'vitest/config';
import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

function fnv(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

function walk(dir: string): string[] {
  let out: string[] = [];
  try {
    for (const f of readdirSync(dir)) {
      const p = join(dir, f);
      if (statSync(p).isDirectory()) out = out.concat(walk(p));
      else out.push(p);
    }
  } catch {
    /* no such folder */
  }
  return out;
}

/**
 * Writes sw.js at build time with the exact list of built files (and every
 * delivered file in public/), so an installed copy plays offline and updates
 * itself on the next visit. Same approach as Cthulhoo.
 */
function serviceWorker(): Plugin {
  return {
    name: 'nhuum-service-worker',
    apply: 'build',
    generateBundle(_o, bundle) {
      const built = Object.keys(bundle).filter((f) => !f.endsWith('.map'));
      const pub = walk('public')
        .map((p) => relative('public', p).split('\\').join('/'))
        .filter((p) => !p.endsWith('.md') && !p.startsWith('.'))
        // Large art sizes are cached the first time a screen asks for them, not up front.
        .filter((p) => !/-(1024|941|1672|2048)\.webp$/.test(p));
      const files = ['./', ...[...built, ...pub].map((f) => `./${f}`)];
      const version = fnv(files.join('|'));
      const source = `// Generated at build time. Network first for the page, cache first for hashed files.
const CACHE = 'nhuum-${version}';
const FILES = ${JSON.stringify(files)};
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('nhuum-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
const MATCH = { ignoreVary: true };
const slow = (ms) => new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), ms));
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith(Promise.race([fetch(req), slow(4000)]).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put('./', copy)); }
      return res;
    }).catch(() => caches.match('./', MATCH)));
    return;
  }
  e.respondWith(caches.match(req, MATCH).then((hit) => hit || fetch(req).then((res) => {
    if (res.ok && (url.pathname.includes('/assets/') || url.pathname.includes('/art/'))) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return res;
  })));
});
`;
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

// Relative base: the same build works on GitHub Pages (/nhuum/), in a native wrapper or any static host.
export default defineConfig({
  base: './',
  plugins: [serviceWorker()],
  build: { target: 'es2020', outDir: 'dist', assetsInlineLimit: 0, sourcemap: false },
  server: { host: true },
  test: { environment: 'node', include: ['tests/**/*.test.ts'], testTimeout: 60_000 },
});
