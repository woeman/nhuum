import type { App } from '../app.ts';
import type { ReturnFrame } from '../puzzles/return-frame.ts';
import { capture, unit, weather, world, type Scene } from './memory.ts';
import { bounds, loadArt, size, surface, type Art } from './surface.ts';

interface Finish {
  length: 'off' | 'short' | 'full';
  durationMs: number;
  depth: number;
  practice: boolean;
  onBeat: () => void;
}

function animate(app: App, art: Art, board: HTMLElement, scene: Scene, options: Finish) {
  const dialog = document.createElement('dialog');
  const canvas = document.createElement('canvas');
  const skip = document.createElement('button');
  const ctx = canvas.getContext('2d');
  if (!ctx || typeof dialog.showModal !== 'function') return null;
  dialog.className = 'return-finale';
  dialog.setAttribute('aria-label', 'Puzzle solved');
  skip.type = 'button';
  skip.className = 'return-skip';
  skip.textContent = 'Continue';
  dialog.append(canvas, skip);
  document.body.append(dialog);
  try { dialog.showModal(); } catch { dialog.remove(); return null; }

  let finished = false, beat = false, raf = 0, guard = 0, last = 0;
  let stop: (() => void) | undefined;
  let resolve!: () => void;
  const done = new Promise<void>(r => { resolve = r; });
  const hold = options.length === 'short' ? 115 : 225;
  const duration = options.durationMs + (options.length === 'full' ? Math.min(2, options.depth - 1) * 260 : 0);
  const budget = options.length === 'short' ? 640 : 824;
  const start = performance.now() + hold;

  function end() {
    if (finished) return;
    finished = true;
    clearTimeout(guard);
    cancelAnimationFrame(raf);
    window.removeEventListener('keydown', key, true);
    document.removeEventListener('visibilitychange', end);
    if (dialog.open) dialog.close();
    dialog.remove();
    canvas.width = canvas.height = 1;
    resolve();
    stop?.();
  }
  function key(event: KeyboardEvent) {
    if (['Escape', 'Enter', ' '].includes(event.key)) {
      event.preventDefault();
      event.stopPropagation();
      end();
    }
  }
  function paint(now: number) {
    if (finished) return;
    const age = now - start;
    if (age >= duration || app.reducedMotion || document.hidden || !dialog.open) { end(); return; }
    if (age < 0 || now - last < 1000 / 40) { raf = requestAnimationFrame(paint); return; }
    last = now;
    const p = unit(age / duration);
    try {
      if (!stop) stop = app.sound.finale(scene.theme, scene.kind, scene.seed, duration);
      if (!beat && p >= .53) { beat = true; options.onBeat(); }
      const box = canvas.getBoundingClientRect();
      const scale = size(canvas, box, budget);
      // Keep the board's real centre and cell aspect ratio at lift-off.
      art.finale(ctx!, { ...scene, ...bounds(board, box, scale), p, t: p * 4.8 });
      canvas.style.opacity = String(unit((1 - p) / .085));
      skip.style.opacity = String(unit((p - .09) / .08) * unit((1 - p) / .1));
      raf = requestAnimationFrame(paint);
    } catch {
      end();
    }
  }

  dialog.addEventListener('click', end);
  dialog.addEventListener('cancel', end);
  dialog.addEventListener('close', end);
  window.addEventListener('keydown', key, true);
  document.addEventListener('visibilitychange', end);
  guard = window.setTimeout(end, duration + hold + 350);
  raf = requestAnimationFrame(paint);
  return { end, done };
}

export function mountReturn(app: App, screen: HTMLElement, board: HTMLElement, initial: ReturnFrame) {
  let frame = initial;
  let played = false;
  const portrait = world(app.save);
  const changes = { notes: 0, undo: 0, moves: 0 };
  const started = app.now;
  let moved = -Infinity;
  let animation: ReturnType<typeof animate> = null;
  let sky: ReturnType<typeof surface> | undefined;
  if (app.theme !== 'terminal') {
    if (app.settings.atmosphere !== 'minimal' && !app.reducedMotion) {
      const canvas = document.createElement('canvas');
      canvas.className = 'return-sky';
      canvas.setAttribute('aria-hidden', 'true');
      screen.prepend(canvas);
      sky = surface(canvas, 635, (ctx, art, t, _dt, box, scale) => {
        const theme = app.theme;
        if (app.reducedMotion || theme === 'terminal' || app.settings.atmosphere === 'minimal') {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          return 0;
        }
        const front = weather(portrait, theme, started);
        const age = (performance.now() - moved) / 1000;
        const subdued = app.settings.atmosphere === 'subdued';
        art.board(ctx, { ...portrait, ...front, ...bounds(board, box, scale), theme, t,
          intensity: front.intensity * (subdued ? .45 : 1),
          ritual: frame.ritual, rows: frame.rows, cols: frame.cols, order: frame.cells,
          values: frame.values, givens: frame.givens, across: frame.across, down: frame.down,
          last: frame.i, note: frame.kind === 'note', age,
          reverse: frame.kind === 'undo' || frame.kind === 'erase' || frame.kind === 'retract' });
        if (age < 1.55) return subdued ? 18 : 30;
        return subdued ? 4 : age < 8 ? 12 : 6;
      }, () => {});
    } else if (!app.reducedMotion && app.settings.acceptance !== 'off') {
      void loadArt().then(art => {
        const look = app.theme;
        if (art && look !== 'terminal') void art.preload(look).catch(() => {});
      });
    }
  }

  return {
    update(next: ReturnFrame) {
      frame = next;
      if (next.kind === 'restart') {
        changes.notes = changes.undo = changes.moves = 0;
      } else if (next.kind !== 'resume') {
        changes.moves++;
        if (next.kind === 'undo' || next.kind === 'erase' || next.kind === 'retract') changes.undo++;
        if (next.kind === 'note') changes.notes++;
      }
      moved = next.i >= 0 ? performance.now() : -Infinity;
      sky?.wake();
    },
    finish(final: ReturnFrame, options: Finish): Promise<void> | null {
      if (played) return animation?.done ?? null;
      played = true;
      const theme = app.theme;
      if (theme === 'terminal') return null;
      const scene = capture(app.save, final, theme, options.practice, weather(portrait, theme, started), changes);
      app.persist(true);
      if (options.length === 'off' || app.reducedMotion || !window.NhuumArt || !scene.order.length) return null;
      animation = animate(app, window.NhuumArt, board, scene, options);
      return animation?.done ?? null;
    },
    destroy() {
      sky?.destroy();
      animation?.end();
    },
  };
}
