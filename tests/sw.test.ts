// The service worker, run against a fake browser: what it downloads on
// install, what a second deploy downloads again, what it throws away, and
// what it answers with while offline.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { planCache, type CachePlan } from '../src/sw/plan.ts';

const SCOPE = 'https://example.test/nhuum/';
const WORKER = readFileSync('src/sw/worker.js', 'utf8');
const bytes = (s: string) => new TextEncoder().encode(s);

class FakeResponse {
  constructor(
    public body: string,
    public status = 200,
  ) {}
  get ok() {
    return this.status >= 200 && this.status < 300;
  }
  clone() {
    return new FakeResponse(this.body, this.status);
  }
  headers = { get: (_: string): string | null => null };
  async arrayBuffer() {
    return bytes(this.body).buffer;
  }
}

class FakeCache {
  store = new Map<string, FakeResponse>();
  async match(k: string | { url: string }) {
    return this.store.get(typeof k === 'string' ? k : k.url);
  }
  async put(k: string, r: FakeResponse) {
    this.store.set(k, r);
  }
  async keys() {
    return [...this.store.keys()].map((url) => ({ url }));
  }
  async delete(k: string | { url: string }) {
    return this.store.delete(typeof k === 'string' ? k : k.url);
  }
}

/** One browser: caches survive between workers, like on a phone. */
function browser(server: Map<string, string>) {
  const caches = new Map<string, FakeCache>();
  const log: Array<{ url: string; cache?: string }> = [];
  let online = true;
  const fake = {
    caches: {
      open: async (n: string) => {
        if (!caches.has(n)) caches.set(n, new FakeCache());
        return caches.get(n)!;
      },
      keys: async () => [...caches.keys()],
      delete: async (n: string) => caches.delete(n),
    },
    fetch: async (req: string | { url: string }, init?: { cache?: string }) => {
      const url = typeof req === 'string' ? req : req.url;
      log.push({ url, cache: init?.cache });
      if (!online) throw new Error('offline');
      const path = new URL(url).pathname.replace('/nhuum/', '');
      const body = server.get(path === '' ? 'index.html' : path);
      return body === undefined ? new FakeResponse('', 404) : new FakeResponse(body);
    },
  };
  /** Starts a worker for a build, runs install and activate. */
  async function deploy(plan: CachePlan) {
    const handlers: Record<string, (e: unknown) => void> = {};
    const self = {
      __NHUUM_PLAN__: plan,
      registration: { scope: SCOPE },
      location: { href: `${SCOPE}sw.js` },
      clients: { claim: async () => {} },
      skipWaiting: async () => {},
      addEventListener: (t: string, f: (e: unknown) => void) => (handlers[t] = f),
    };
    new Function('self', 'caches', 'fetch', WORKER)(self, fake.caches, fake.fetch);
    const run = async (type: string) => {
      let p: Promise<unknown> = Promise.resolve();
      handlers[type]({ waitUntil: (x: Promise<unknown>) => (p = x) });
      await p;
    };
    await run('install');
    await run('activate');
    return {
      async get(path: string, mode = 'no-cors') {
        let out: Promise<FakeResponse> | undefined;
        handlers.fetch({ request: { method: 'GET', url: SCOPE + path, mode }, respondWith: (r: Promise<FakeResponse>) => (out = r) });
        return out ? out : 'passed through';
      },
      /** A media element's byte-range request; resolves once background work (waitUntil) is done too. */
      async range(path: string, range: string) {
        let out: Promise<FakeResponse | Response> | undefined;
        const later: Promise<unknown>[] = [];
        handlers.fetch({
          request: { method: 'GET', url: SCOPE + path, mode: 'no-cors', headers: { get: (h: string) => (h === 'range' ? range : null) } },
          respondWith: (r: Promise<FakeResponse>) => (out = r),
          waitUntil: (p: Promise<unknown>) => later.push(p),
        });
        const res = await out!;
        await Promise.all(later);
        return res;
      },
    };
  }
  return {
    caches,
    log,
    deploy,
    offline: (v: boolean) => (online = !v),
    keys: () => [...(caches.get('nhuum-files')?.store.keys() ?? [])],
  };
}

function build(files: Record<string, string>, code = ['assets/index-aaa.js', 'assets/index-aaa.css', 'assets/font-1.woff2', 'assets/font-1.woff', 'index.html']) {
  const pub = Object.entries(files).map(([path, s]) => ({ path, bytes: bytes(s) }));
  return planCache(code, pub);
}

const PUBLIC = {
  'manifest.webmanifest': '{}',
  'art/window/sky.webp': 'sky',
  'art/rituals/order-square-320.webp': 'o320',
  'art/rituals/order-square-640.webp': 'o640',
  'art/evidence/ev-01-door-640.webp': 'e640',
  'art/evidence/ev-01-door-1024.webp': 'e1024',
  'art/backdrops/steel-landscape-1280.webp': 'sl',
  'icons/icon-512.png': 'big',
  'icons/favicon-32.png': 'fav',
  'art/README.md': 'notes',
  'audio/terminal-ambient.mp3': 'LOOPLOOPLOOP',
};

function server(files: Record<string, string>, code: Record<string, string> = {}) {
  return new Map(Object.entries({ 'index.html': '<html>', 'assets/index-aaa.js': 'js', 'assets/index-aaa.css': 'css', 'assets/font-1.woff2': 'f', ...code, ...files }));
}

describe('service worker cache plan', () => {
  it('keeps the install small', () => {
    const plan = build(PUBLIC);
    expect(plan.shell).toContain('./');
    expect(plan.shell).toContain('./assets/index-aaa.js');
    expect(plan.shell).toContain('./art/window/sky.webp');
    expect(plan.shell).toContain('./art/rituals/order-square-320.webp');
    expect(plan.shell).toContain('./icons/favicon-32.png');
    // Larger sizes, evidence, landscape cuts, home-screen icons, woff twins and notes wait.
    for (const lazy of ['./art/rituals/order-square-640.webp', './art/evidence/ev-01-door-640.webp', './art/backdrops/steel-landscape-1280.webp', './icons/icon-512.png', './assets/font-1.woff', './index.html', './art/README.md'])
      expect(plan.shell).not.toContain(lazy);
    expect(plan.revs['./art/evidence/ev-01-door-1024.webp']).toBeTruthy();
  });

  it('names a new build only when something changed', () => {
    expect(build(PUBLIC).version).toBe(build({ ...PUBLIC }).version);
    expect(build(PUBLIC).version).not.toBe(build({ ...PUBLIC, 'art/window/sky.webp': 'sky2' }).version);
  });
});

describe('service worker', () => {
  it('installs the shell, then a deploy fetches only what changed and drops what is gone', async () => {
    const b = browser(server(PUBLIC));
    await b.deploy(build(PUBLIC));
    const first = b.log.length;
    expect(first).toBe(build(PUBLIC).shell.length);
    // Every install fetch goes past the HTTP cache, so it is this build's copy.
    expect(b.log.every((l) => l.cache === 'no-cache')).toBe(true);

    // Next deploy: the sky plate changed, the JS was renamed, the 320 card was removed.
    const next = { ...PUBLIC, 'art/window/sky.webp': 'sky-v2' } as Record<string, string>;
    delete next['art/rituals/order-square-320.webp'];
    const code = ['assets/index-bbb.js', 'assets/index-aaa.css', 'assets/font-1.woff2', 'index.html'];
    const srv = server(next, { 'assets/index-bbb.js': 'js2' });
    const nb = browser(srv);
    // Same phone (same caches), new server.
    nb.caches.clear();
    for (const [k, v] of b.caches) nb.caches.set(k, v);
    await nb.deploy(planCache(code, Object.entries(next).map(([path, s]) => ({ path, bytes: bytes(s) }))));
    const fetched = nb.log.map((l) => l.url.replace(SCOPE, ''));
    // The page, the changed plate, the new code, and the 640 card (now the smallest size).
    expect(fetched.sort()).toEqual(['', 'art/rituals/order-square-640.webp', 'art/window/sky.webp', 'assets/index-bbb.js'].sort());
    const keys = nb.keys().map((k) => k.replace(SCOPE, ''));
    expect(keys.some((k) => k.startsWith('assets/index-aaa.js'))).toBe(false);
    expect(keys.some((k) => k.startsWith('art/rituals/order-square-320.webp'))).toBe(false);
    expect(keys.filter((k) => k.startsWith('art/window/sky.webp'))).toHaveLength(1);
  });

  it('caches art on first use and answers offline with another size', async () => {
    const b = browser(server(PUBLIC));
    const w = await b.deploy(build(PUBLIC));
    const r = (await w.get('art/evidence/ev-01-door-640.webp')) as FakeResponse;
    expect(r.body).toBe('e640');
    b.offline(true);
    // Cached now.
    expect(((await w.get('art/evidence/ev-01-door-640.webp')) as FakeResponse).body).toBe('e640');
    // Never fetched at 1024: the 640 stands in.
    expect(((await w.get('art/evidence/ev-01-door-1024.webp')) as FakeResponse).body).toBe('e640');
    // The 640 card was never fetched either: the 320 from the shell stands in.
    expect(((await w.get('art/rituals/order-square-640.webp')) as FakeResponse).body).toBe('o320');
  });

  it('keeps an ambient loop the first time it plays and slices it into ranges offline', async () => {
    const b = browser(server(PUBLIC));
    const w = await b.deploy(build(PUBLIC));
    expect(build(PUBLIC).shell).not.toContain('./audio/terminal-ambient.mp3');
    expect(b.keys().some((k) => k.includes('terminal-ambient'))).toBe(false);
    await w.range('audio/terminal-ambient.mp3', 'bytes=0-1');
    expect(b.keys().filter((k) => k.includes('terminal-ambient'))).toHaveLength(1);
    b.offline(true);
    const r = (await w.range('audio/terminal-ambient.mp3', 'bytes=4-7')) as Response;
    expect(r.status).toBe(206);
    expect(r.headers.get('Content-Range')).toBe('bytes 4-7/12');
    expect(await r.text()).toBe('LOOP');
  });

  it('serves the page from the network past the HTTP cache, and from the cache offline', async () => {
    const b = browser(server(PUBLIC));
    const w = await b.deploy(build(PUBLIC));
    b.log.length = 0;
    expect(((await w.get('?x', 'navigate')) as FakeResponse).body).toBe('<html>');
    expect(b.log[0].cache).toBe('no-cache');
    b.offline(true);
    expect(((await w.get('', 'navigate')) as FakeResponse).body).toBe('<html>');
    expect(await w.get('sw.js')).toBe('passed through');
  });
});
