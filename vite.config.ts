import { defineConfig, type Plugin } from 'vitest/config';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { planCache } from './src/sw/plan.ts';
import { splitBank } from './src/content/banks/split.ts';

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
 * Writes sw.js at build time from src/sw/worker.js and the cache plan in
 * src/sw/plan.ts: a small shell fetched on install, everything else cached
 * when first used, and only changed files fetched again after a deploy.
 */
function serviceWorker(): Plugin {
  return {
    name: 'nhuum-service-worker',
    apply: 'build',
    generateBundle(_o, bundle) {
      const pub = walk('public').map((p) => ({ path: relative('public', p).split('\\').join('/'), bytes: readFileSync(p) }));
      const plan = planCache(Object.keys(bundle), pub);
      const worker = readFileSync('src/sw/worker.js', 'utf8');
      const source = `// Generated at build time from src/sw/worker.js. Build ${plan.version}.\nself.__NHUUM_PLAN__ = ${JSON.stringify(plan)};\n${worker}`;
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

/**
 * Splits each puzzle bank (src/content/banks/*.json) into two modules:
 * `?core`, every puzzle without its stored solution or ratings, and
 * `?solutions`, the solutions by id (see src/puzzles/banks.ts). Applies to
 * tests too, so they load the banks exactly as the app does.
 */
function splitBanks(): Plugin {
  return {
    name: 'nhuum-split-banks',
    enforce: 'pre',
    async resolveId(source, importer) {
      const m = /^(.*\.json)\?(core|solutions)$/.exec(source);
      if (!m) return null;
      const r = await this.resolve(m[1], importer, { skipSelf: true });
      return r ? `${r.id}?${m[2]}` : null;
    },
    load(id) {
      const m = /^(.*[\\/]content[\\/]banks[\\/][^\\/]+\.json)\?(core|solutions)$/.exec(id);
      if (!m) return null;
      this.addWatchFile(m[1]);
      const out = splitBank(JSON.parse(readFileSync(m[1], 'utf8')), m[2] as 'core' | 'solutions');
      return `export default JSON.parse(${JSON.stringify(JSON.stringify(out))});`;
    },
  };
}

/**
 * Preload the banks' core parts from the page so they download alongside the
 * main script instead of after it. The solutions are left to load after the
 * first screen.
 */
function preloadBanks(): Plugin {
  return {
    name: 'nhuum-preload-banks',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        const banks = Object.values(ctx.bundle ?? {}).filter((c) => c.type === 'chunk' && /[\\/]content[\\/]banks[\\/][^\\/]+\.json\?core$/.test(c.facadeModuleId ?? ''));
        return banks.map((c) => ({ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: '', href: `./${c.fileName}` }, injectTo: 'head' as const }));
      },
    },
  };
}

// Relative base: the same build works on GitHub Pages (/nhuum/), in a native wrapper or any static host.
export default defineConfig({
  base: './',
  plugins: [splitBanks(), serviceWorker(), preloadBanks()],
  build: { target: 'es2020', outDir: 'dist', assetsInlineLimit: 0, sourcemap: false },
  server: { host: true },
  test: { environment: 'node', include: ['tests/**/*.test.ts'], setupFiles: ['tests/helpers/banks-setup.ts'], testTimeout: 60_000 },
});
