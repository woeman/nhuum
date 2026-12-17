import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

// Exercise the same script that ships in the offline shell, with no network,
// image decoder or DOM. Browser tests cover its integration with real boards.
type Paint = (context: object, options: object) => void;
const art = runInNewContext(readFileSync('public/return/engine.js', 'utf8') + '\n;globalThis.NhuumArt', {}) as {
  names: string[][];
  orb: Paint;
  board: Paint;
  finale: Paint;
};

function surface() {
  let depth = 0;
  let paints = 0;
  let clears = 0;
  const check = (...args: unknown[]) => {
    for (const v of args) if (typeof v === 'number' && !Number.isFinite(v)) throw new Error('Non-finite canvas coordinate');
  };
  const paint = (...args: unknown[]) => { check(...args); paints++; };
  const gradient = (...args: unknown[]) => { check(...args); return { addColorStop: check }; };
  const ctx = new Proxy({
    canvas: { width: 720, height: 1500 },
    save: () => { depth++; },
    restore: () => { if (--depth < 0) throw new Error('Unbalanced restore'); },
    clearRect: () => { clears++; },
    createRadialGradient: gradient,
    createLinearGradient: gradient,
    measureText: (s: string) => ({ width: String(s).length * 16 }),
    fill: paint, stroke: paint, fillRect: paint, fillText: paint,
  }, {
    get: (target, key) => Reflect.has(target, key) ? Reflect.get(target, key) : check,
  });

  return (draw: Paint, input: object) => {
    paints = clears = 0;
    draw(ctx, input);
    expect(depth).toBe(0);
    expect(clears).toBe(1);
    expect(paints).toBeGreaterThan(5);
  };
}

describe('Return artwork', () => {
  it('gives each of the four looks six different finales', () => {
    expect(Array.from(art.names, (row) => new Set(row).size)).toEqual([6, 6, 6, 6]);
  });
  for (const [i, theme] of ['swiss', 'archive', 'ink', 'glass'].entries()) {
    it('draws ' + theme + ' from a rectangular Conduit path without changing the solve', () => {
      const draw = surface();
      const order = Array.from({ length: 30 }, (_, n) => {
        const row = Math.floor(n / 6);
        const col = n % 6;
        return row * 6 + (row % 2 ? 5 - col : col);
      });
      const values = order.map(() => 0);
      for (const [n, at] of [0, 8, 17, 29].entries()) values[order[at]] = n + 1;
      const opts = {
        theme, seed: i + 230, count: 23, t: 3.4, force: 0.68, turn: 1.1, pitch: -0.3,
        ritual: 'conduit', weather: i, wind: 0.22, intensity: 0.63,
        x: 36, y: 440, w: 648, h: 540, cols: 6, rows: 5,
        values: Object.freeze(values), order: Object.freeze(order), last: 29, age: 0.13,
      };
      draw(art.orb, opts);
      draw(art.board, opts);
      for (let kind = 0; kind < 6; kind++) draw(art.finale, { ...opts, kind, p: 0.48 + kind * 0.015 });
    }, 15000);
  }
});
