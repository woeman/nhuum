import type { Look } from './memory.ts';

type Paint = (ctx: CanvasRenderingContext2D, options: object) => void;
export interface Art {
  preload(theme: Look): Promise<unknown>;
  board: Paint;
  pigments?(dx: number, dy: number): number[];
  wideOrb?: boolean;
  orb: Paint;
  finale: Paint;
  names: string[][];
}
declare global {
  interface Window { NhuumArt?: Art }
}

let pending: Promise<Art | undefined> | undefined;

/** The original look and initial game load don't depend on this script or its two textures. */
export function loadArt(): Promise<Art | undefined> {
  if (window.NhuumArt) return Promise.resolve(window.NhuumArt);
  if (pending) return pending;
  pending = new Promise<Art | undefined>(resolve => {
    const tag = document.createElement('script');
    tag.src = new URL(import.meta.env.BASE_URL + 'return/engine.js', document.baseURI).href;
    tag.async = true;
    tag.onload = () => resolve(window.NhuumArt);
    tag.onerror = () => { tag.remove(); resolve(undefined); };
    document.head.append(tag);
  }).then(art => {
    if (!art) pending = undefined;
    return art;
  });
  return pending;
}

export function size(canvas: HTMLCanvasElement, rect: DOMRect, cap: number) {
  const scale = Math.min(window.devicePixelRatio || 1, 2, cap / Math.max(1, Math.min(rect.width, rect.height)),
    Math.sqrt(1250000 / Math.max(1, rect.width * rect.height)));
  const w = Math.max(1, Math.round(rect.width * scale)), h = Math.max(1, Math.round(rect.height * scale));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  return scale;
}

export function bounds(board: HTMLElement, area: DOMRect, scale: number) {
  const r = board.getBoundingClientRect();
  return { x: (r.left - area.left) * scale, y: (r.top - area.top) * scale, w: r.width * scale, h: r.height * scale };
}

// A single scheduled callback per surface. Idle clocks are deliberately slow.
// A hidden tab, covered board or offscreen home sphere requires no frames.
export function surface(canvas: HTMLCanvasElement, cap: number,
  draw: (ctx: CanvasRenderingContext2D, art: Art, t: number, dt: number, box: DOMRect, scale: number) => number,
  failure: () => void, onPause?: () => void) {
  const ctx = canvas.getContext('2d');
  let disposed = false, visible = true, covered = false, timer = 0, raf = 0, last = 0, t = 0;
  let renderer: Art | undefined;
  let ceiling = 36;
  const running = () => !disposed && visible && !document.hidden && !covered && canvas.isConnected;
  const pause = () => {
    clearTimeout(timer);
    cancelAnimationFrame(raf);
    timer = raf = last = 0;
    onPause?.();
  };
  function wake() {
    if (!running() || !renderer) return;
    clearTimeout(timer);
    if (!raf) raf = requestAnimationFrame(render);
  }
  function render(now: number) {
    raf = 0;
    if (!running() || !renderer || !ctx) return;
    const dt = last ? Math.min(.15, (now - last) / 1000) : 0;
    t += dt;
    last = now;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const start = performance.now();
    let fps: number;
    try {
      fps = draw(ctx, renderer, t, dt, rect, size(canvas, rect, cap));
    } catch {
      destroy();
      failure();
      return;
    }
    const cost = performance.now() - start;
    ceiling = .87 * ceiling + .13 * Math.min(40, 600 / Math.max(1, cost));
    if (fps > 0) timer = window.setTimeout(wake, Math.max(0, 1000 / Math.max(4, Math.min(fps, ceiling)) - cost - 8));
  }
  const change = () => {
    covered = !!document.querySelector('dialog[open], .reel, .return-finale');
    if (running()) wake();
    else pause();
  };
  const watch = new MutationObserver(change);
  watch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-motion', 'data-atmosphere'] });
  watch.observe(document.body, { childList: true });
  const view = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    change();
  }) : null;
  view?.observe(canvas);
  const resize = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(wake) : null;
  resize?.observe(canvas);
  document.addEventListener('visibilitychange', change);
  window.addEventListener('resize', wake);
  function destroy() {
    disposed = true;
    pause();
    view?.disconnect();
    watch.disconnect();
    resize?.disconnect();
    document.removeEventListener('visibilitychange', change);
    window.removeEventListener('resize', wake);
    canvas.remove();
    canvas.width = canvas.height = 1;
  }
  void loadArt().then(art => {
    if (disposed) return;
    if (!art || !ctx) {
      destroy();
      failure();
      return;
    }
    renderer = art;
    change();
    const theme = document.documentElement.dataset.theme;
    if (theme) void art.preload(theme as Look).then(wake, wake);
  });
  return { wake, destroy };
}
