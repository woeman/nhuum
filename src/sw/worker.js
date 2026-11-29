// Nhuum's service worker. vite.config.ts fills in PLAN (see src/sw/plan.ts) and
// writes this file to dist/sw.js. Plain JavaScript: it runs as written.
//
// - The page: network first (past the HTTP cache, so a deploy shows at once),
//   the cached copy if the network is down or slower than 4 s.
// - Hashed code and public files: from the cache, else the network, then kept.
// - One cache across deploys; a new build fetches only what changed, then
//   drops whatever it no longer lists.
// - Offline, an image size that was never fetched is answered with another
//   size of the same image that was.

const PLAN = self.__NHUUM_PLAN__;
const CACHE = 'nhuum-files';
const PAGE = './';
const MATCH = { ignoreVary: true, ignoreSearch: false };

const scope = () => new URL(self.registration ? self.registration.scope : self.location.href);
/** `./art/x.webp` for a request inside the scope, or null. */
function rel(url) {
  const base = scope();
  if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname)) return null;
  return './' + url.pathname.slice(base.pathname.length);
}
/** The cache key for a scope path: hashed files as they are, public files by content. */
function keyFor(path) {
  const rev = PLAN.revs[path];
  const abs = new URL(path, scope()).href;
  return rev ? `${abs}?v=${rev}` : abs;
}
function wanted() {
  const keys = new Set([new URL(PAGE, scope()).href]);
  for (const p of PLAN.shell) keys.add(keyFor(p));
  for (const p of Object.keys(PLAN.revs)) keys.add(keyFor(p));
  return keys;
}
const sizedRe = /^(.*)-(\d{2,4})\.webp$/;

self.addEventListener('install', (e) => {
  e.waitUntil(
    (async () => {
      const c = await caches.open(CACHE);
      await Promise.all(
        PLAN.shell.map(async (p) => {
          const key = p === PAGE ? new URL(PAGE, scope()).href : keyFor(p);
          if (p !== PAGE && (await c.match(key, MATCH))) return; // unchanged since the last build
          // Past the HTTP cache: an unhashed file must be this build's copy.
          const res = await fetch(new URL(p, scope()).href, { cache: 'no-cache' });
          if (!res.ok) throw new Error(`precache ${p}: ${res.status}`);
          await c.put(key, res);
        }),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    (async () => {
      // Caches from the old one-cache-per-build scheme.
      for (const k of await caches.keys()) if (k.startsWith('nhuum-') && k !== CACHE) await caches.delete(k);
      const keep = wanted();
      const c = await caches.open(CACHE);
      for (const req of await c.keys()) if (!keep.has(req.url)) await c.delete(req);
      await self.clients.claim();
    })(),
  );
});

// The page asks which build this worker serves, to decide whether it is out of date.
self.addEventListener('message', (e) => {
  if (e.data === 'nhuum:build?' && e.source) e.source.postMessage({ type: 'nhuum:build', version: PLAN.version, shell: PLAN.shell });
});

const slow = (ms) => new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), ms));

async function page(req) {
  const c = await caches.open(CACHE);
  const net = fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then((res) => {
    if (res.status === 200) c.put(new URL(PAGE, scope()).href, res.clone()).catch(() => {});
    return res;
  });
  try {
    return await Promise.race([net, slow(4000)]);
  } catch {
    const hit = await c.match(new URL(PAGE, scope()).href, MATCH);
    return hit || net;
  }
}

/** Another cached size of the same image, largest first. */
async function sibling(c, path) {
  const m = sizedRe.exec(path);
  if (!m) return null;
  const others = Object.keys(PLAN.revs)
    .map((p) => [p, sizedRe.exec(p)])
    .filter(([p, s]) => s && s[1] === m[1] && p !== path)
    .sort((a, b) => Number(b[1][2]) - Number(a[1][2]));
  for (const [p] of others) {
    const hit = await c.match(keyFor(p), MATCH);
    if (hit) return hit;
  }
  return null;
}

async function file(req, path) {
  const c = await caches.open(CACHE);
  const key = keyFor(path);
  const hit = await c.match(key, MATCH);
  if (hit) return hit;
  const known = path in PLAN.revs || PLAN.shell.includes(path);
  try {
    const res = await fetch(req.url, known && PLAN.revs[path] ? { cache: 'no-cache' } : undefined);
    if (res.status === 200 && known) c.put(key, res.clone()).catch(() => {});
    return res;
  } catch (err) {
    const near = await sibling(c, path);
    if (near) return near;
    throw err;
  }
}

/** Paths being stored whole in the background, so a burst of range requests fetches once. */
const storing = new Set();

/** Fetch a known audio file whole and keep it, so later plays (and offline ones) come from the cache. */
async function storeWhole(path) {
  if (storing.has(path) || !(path in PLAN.revs)) return;
  storing.add(path);
  try {
    const c = await caches.open(CACHE);
    if (await c.match(keyFor(path), MATCH)) return;
    const res = await fetch(new URL(path, scope()).href, { cache: 'no-cache' });
    if (res.status === 200) await c.put(keyFor(path), res);
  } catch {
    /* next play tries again */
  } finally {
    storing.delete(path);
  }
}

/**
 * A media element asks for byte ranges, and Safari will not play audio
 * answered with a whole-file 200. From the cache, slice the stored copy into a
 * 206. On a miss the network answers the range, and the whole file is fetched
 * once in the background and kept: the long loops are not precached (sound is
 * off by default), so this is where they enter the cache.
 */
async function ranged(e, req, path, range) {
  const c = await caches.open(CACHE);
  const hit = await c.match(keyFor(path), MATCH);
  if (!hit) {
    e.waitUntil(storeWhole(path));
    return fetch(req);
  }
  const buf = await hit.arrayBuffer();
  const size = buf.byteLength;
  const m = /bytes=(\d*)-(\d*)/.exec(range);
  let start = 0;
  let end = size - 1;
  if (m && m[1]) {
    start = Number(m[1]);
    if (m[2]) end = Math.min(Number(m[2]), size - 1);
  } else if (m && m[2]) {
    start = Math.max(0, size - Number(m[2]));
  }
  if (start >= size) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  return new Response(buf.slice(start, end + 1), {
    status: 206,
    headers: {
      'Content-Type': hit.headers.get('Content-Type') || 'audio/mpeg',
      'Content-Range': `bytes ${start}-${end}/${size}`,
      'Content-Length': String(end - start + 1),
      'Accept-Ranges': 'bytes',
    },
  });
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const path = rel(url);
  if (path === null) return;
  if (req.mode === 'navigate') return e.respondWith(page(req));
  if (path === './sw.js') return;
  // The filmed window: leave video to the network (it is never precached).
  if (path.endsWith('.mp4')) return;
  const range = req.headers && req.headers.get ? req.headers.get('range') : null;
  if (range && path.startsWith('./audio/')) return e.respondWith(ranged(e, req, path, range));
  e.respondWith(file(req, path));
});
