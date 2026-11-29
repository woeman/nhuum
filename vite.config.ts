import { defineConfig, type Plugin } from 'vitest/config';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { planCache } from './src/sw/plan.ts';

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
 * The puzzle banks are separate chunks (src/puzzles/banks.ts loads them with
 * import()). Preload them from the page so they download alongside the main
 * script instead of after it.
 */
function preloadBanks(): Plugin {
  return {
    name: 'nhuum-preload-banks',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        const banks = Object.values(ctx.bundle ?? {}).filter(
          (c) => c.type === 'chunk' && /[\\/]content[\\/]banks[\\/][^\\/]+\.json$/.test(c.facadeModuleId ?? ''),
        );
        return banks.map((c) => ({ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: '', href: `./${c.fileName}` }, injectTo: 'head' as const }));
      },
    },
  };
}

// Relative base: the same build works on GitHub Pages (/nhuum/), in a native wrapper or any static host.
export default defineConfig({
  base: './',
  plugins: [serviceWorker(), preloadBanks()],
  build: { target: 'es2020', outDir: 'dist', assetsInlineLimit: 0, sourcemap: false },
  server: { host: true },
  test: { environment: 'node', include: ['tests/**/*.test.ts'], setupFiles: ['tests/helpers/banks-setup.ts'], testTimeout: 60_000 },
});
