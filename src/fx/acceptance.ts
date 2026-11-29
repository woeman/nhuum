// The acceptance: the moment a tribute is taken. The room goes black, the
// board falls away, and one glyph (the last number you put down, or the
// checkpoint the line ended on) swells out of the dark: smeared, blooming,
// beating like something with a pulse. For a moment it sharpens and holds
// still, as if it had noticed you. Then it lets go, slowly, and the room comes
// back. A deep groan sounds under it (src/audio/engine.ts, `accept`).
//
//   full   about 5 s, deeper layers longer and heavier
//   short  about 2.3 s (practice, and every tribute after the day's first)
//   reduced motion: a plain fade to black and back with the glyph still
//
// Tap or press any key to skip. Never runs over an open sheet.

import { numeral } from '../glyphs/numerals.ts';
import { h } from '../ui/dom.ts';

export interface AcceptanceOptions {
  /** The number to show (1–9 reads as one glyph; larger numbers show every glyph). */
  glyph: number;
  /** Draw it in this week's Dialect rather than the base script. */
  dialect: boolean;
  length: 'full' | 'short';
  /** 1 for an ordinary puzzle; 2 or more for a deeper layer of a descent. */
  depth: number;
  reduced: boolean;
  /** The board, which collapses inward as the room goes dark. */
  board?: HTMLElement | null;
  /** A short line typed under the glyph (full length only). */
  line?: string;
  /** Called at each heartbeat (haptics). */
  onBeat?: () => void;
}

const EASE_IN = 'cubic-bezier(0.55, 0, 0.9, 0.4)';
const EASE_OUT = 'cubic-bezier(0.15, 0.7, 0.2, 1)';

/** Lines for the full acceptance, by depth. In-world, short, never explained. */
export const ACCEPT_LINES: Record<number, string[]> = {
  1: ['Received.', 'It is counted.', 'Taken in.', 'Accepted. For now.', 'It has what it asked for.'],
  2: ['Received, further down.', 'Something lower took it.', 'It was waiting at this depth.'],
  3: ['Received at the lowest layer.', 'Nothing answers below this.', 'It knows the way up now.'],
};

export function acceptLine(depth: number, seed: number): string {
  const pool = ACCEPT_LINES[Math.min(3, Math.max(1, depth))];
  return pool[Math.abs(seed) % pool.length];
}

/** Timings in ms for one run, so tests can check them. */
export function acceptTimeline(length: 'full' | 'short', depth: number, reduced: boolean) {
  if (reduced) return { dark: 400, swell: 400, hold: length === 'full' ? 1600 : 900, fade: 700, beats: [] as number[] };
  if (length === 'short') return { dark: 320, swell: 700, hold: 600, fade: 800, beats: [1050] };
  const extra = Math.max(0, Math.min(2, depth - 1));
  const hold = 2300 + extra * 900;
  const beats = [2100, 3300, ...(extra ? [4500] : []), ...(extra > 1 ? [5400] : [])].filter((b) => b < 700 + 1500 + hold);
  return { dark: 700, swell: 1500, hold, fade: 1700 + extra * 300, beats };
}

export function acceptance(opts: AcceptanceOptions): Promise<void> {
  return new Promise((resolve) => {
    const T = acceptTimeline(opts.length, opts.depth, opts.reduced);
    const heavy = Math.max(0, Math.min(2, opts.depth - 1));
    const mode = opts.dialect ? 'dialect' : 'native';
    const glyph = () => numeral(opts.glyph, mode, { variant: 'board', noLabel: true });

    const root = h('div', { class: `accept accept--d${1 + heavy} ${opts.reduced ? 'accept--still' : ''}`, role: 'status', 'aria-live': 'polite', 'aria-label': `Tribute received. Tap to continue.` });
    const veil = h('div', { class: 'accept__veil' });
    const vignette = h('div', { class: 'accept__vignette' });
    const grain = h('div', { class: 'accept__grain' });
    const ghosts = h('div', { class: 'accept__ghosts', 'aria-hidden': 'true' });
    const core = h('div', { class: 'accept__core', 'aria-hidden': 'true' });
    const red = h('div', { class: 'accept__layer accept__layer--red' }, glyph());
    const cyan = h('div', { class: 'accept__layer accept__layer--cyan' }, glyph());
    const bone = h('div', { class: 'accept__layer accept__layer--bone' }, glyph());
    const echoes = [...Array(heavy)].map((_, k) => h('div', { class: `accept__layer accept__echo accept__echo--${k + 1}` }, glyph()));
    core.append(...echoes, red, cyan, bone);
    const text = h('p', { class: 'accept__line' });
    root.append(veil, ghosts, core, vignette, grain, text);

    // Faint other glyphs at the edges, like afterimages.
    if (!opts.reduced) {
      const others = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => d !== opts.glyph % 10);
      const spots = [
        [8, 12], [84, 9], [6, 70], [88, 76], [46, 4], [52, 92], [18, 40], [80, 44],
      ];
      spots.slice(0, opts.length === 'full' ? 8 : 4).forEach(([x, y], k) => {
        ghosts.append(h('span', { class: 'accept__ghost', style: `left:${x}%;top:${y}%;--k:${k}` }, numeral(others[(k * 5 + opts.glyph) % others.length], mode, { variant: 'board', noLabel: true })));
      });
    }
    document.body.append(root);

    const anims: Animation[] = [];
    const timers: number[] = [];
    const later = (ms: number, f: () => void) => timers.push(window.setTimeout(f, ms));
    const run = (el: Element, frames: Keyframe[], o: KeyframeAnimationOptions) => {
      const a = el.animate(frames, { fill: 'forwards', ...o });
      anims.push(a);
      return a;
    };
    const board = opts.board;
    const swellAt = T.dark - (opts.reduced ? 0 : 200);
    const fadeAt = swellAt + T.swell + T.hold;

    // 1. The dark comes in; the board falls away into it.
    run(veil, [{ opacity: 0 }, { opacity: 1 }], { duration: T.dark, easing: opts.reduced ? 'linear' : EASE_IN });
    if (board && !opts.reduced)
      run(board, [{ transform: 'none', filter: 'none' }, { transform: 'scale(0.84) translateY(2%)', filter: 'brightness(0.12) blur(5px) saturate(0.4)' }], { duration: T.dark + 200, easing: EASE_IN });

    // 2. The glyph swells out of it.
    if (opts.reduced) run(core, [{ opacity: 0 }, { opacity: 1 }], { delay: swellAt, duration: T.swell });
    else {
      run(core, [
        { opacity: 0, transform: 'scale(0.12)', filter: 'blur(22px) brightness(2.2)' },
        { opacity: 1, transform: 'scale(1)', filter: 'blur(0) brightness(1)' },
      ], { delay: swellAt, duration: T.swell, easing: EASE_OUT });
      // The colours slide apart and only slowly come back together.
      const smear = opts.length === 'full' ? 14 : 8;
      run(red, [{ transform: `translate(${-smear}px, ${smear / 3}px)` }, { transform: 'translate(-2px, 0)' }], { delay: swellAt, duration: T.swell + T.hold * 0.4, easing: EASE_OUT });
      run(cyan, [{ transform: `translate(${smear}px, ${-smear / 3}px)` }, { transform: 'translate(2px, 0)' }], { delay: swellAt, duration: T.swell + T.hold * 0.4, easing: EASE_OUT });
      echoes.forEach((e, k) =>
        run(e, [{ opacity: 0, transform: 'scale(1)' }, { opacity: 0.5, transform: `scale(${1.25 + k * 0.25})`, offset: 0.4 }, { opacity: 0.22, transform: `scale(${1.45 + k * 0.35})` }], { delay: swellAt + 300 + k * 250, duration: T.swell + T.hold, easing: EASE_OUT }),
      );
      ghosts.querySelectorAll<HTMLElement>('.accept__ghost').forEach((g, k) =>
        run(g, [{ opacity: 0, transform: 'translate(0,0)' }, { opacity: 0.13, offset: 0.35 }, { opacity: 0, transform: `translate(${(k % 2 ? 1 : -1) * 10}px, ${k % 3 ? -8 : 8}px)` }], { delay: 200 + k * 140, duration: fadeAt - 200, easing: 'ease-in-out' }),
      );
      // 3. Heartbeats.
      for (const b of T.beats) {
        run(core, [{ scale: '1' }, { scale: '1.07', offset: 0.12 }, { scale: '1' , offset: 0.32 }, { scale: '1.045', offset: 0.46 }, { scale: '1' }], { delay: b, duration: 1000, easing: 'ease-out', composite: 'add', fill: 'none' });
        run(vignette, [{ opacity: 0.85 }, { opacity: 1, offset: 0.14 }, { opacity: 0.85 }], { delay: b, duration: 1000, fill: 'none' });
        later(b, () => opts.onBeat?.());
      }
      // 4. Full length only: for a moment it sharpens and holds still, as if it noticed you.
      if (opts.length === 'full') {
        const look = swellAt + T.swell + Math.round(T.hold * 0.3);
        run(bone, [{ filter: 'brightness(1)' }, { filter: 'brightness(1.9) contrast(1.4)', offset: 0.2 }, { filter: 'brightness(1)' }], { delay: look, duration: 420, fill: 'none' });
        run(red, [{ opacity: 1 }, { opacity: 0, offset: 0.2 }, { opacity: 1 }], { delay: look, duration: 420, fill: 'none' });
        run(cyan, [{ opacity: 1 }, { opacity: 0, offset: 0.2 }, { opacity: 1 }], { delay: look, duration: 420, fill: 'none' });
        run(vignette, [{ transform: 'scale(1)' }, { transform: 'scale(0.82)', offset: 0.25 }, { transform: 'scale(1)' }], { delay: look, duration: 900, fill: 'none', easing: 'ease-out' });
        // Jitter while it waits.
        run(core, [{ translate: '0 0' }, { translate: '1px -1px' }, { translate: '-1px 0' }, { translate: '0 1px' }, { translate: '0 0' }], { delay: swellAt + T.swell, duration: 180, iterations: Math.floor(T.hold / 180), composite: 'add', fill: 'none' });
      }
    }

    // The line, typed out in the hold.
    const line = opts.length === 'full' ? opts.line : undefined;
    if (line)
      later(swellAt + T.swell + Math.round(T.hold * 0.42), () => {
        let k = 0;
        const tick = window.setInterval(() => {
          text.textContent = line.slice(0, ++k);
          if (k >= line.length) clearInterval(tick);
        }, opts.reduced ? 0 : 55);
        timers.push(tick);
        text.classList.add('accept__line--on');
      });

    // 5. It lets go, slowly.
    let done = false;
    const finish = (fast: boolean) => {
      if (done) return;
      done = true;
      timers.forEach((t) => (clearTimeout(t), clearInterval(t)));
      window.removeEventListener('pointerdown', skip, true);
      window.removeEventListener('keydown', skip, true);
      const dur = fast ? 420 : T.fade;
      const rest = anims.filter((a) => a.effect && (a.effect as KeyframeEffect).target !== board);
      rest.forEach((a) => a.pause());
      const out = [
        root.animate([{ opacity: 1 }, { opacity: 0 }], { duration: dur, easing: 'ease-in', fill: 'forwards' }),
        ...(opts.reduced ? [] : [core.animate([{ transform: 'scale(1)', filter: 'blur(0)' }, { transform: 'scale(1.18)', filter: 'blur(14px)' }], { duration: dur, easing: 'ease-in', fill: 'forwards', composite: 'add' })]),
      ];
      if (board && !opts.reduced) board.animate([{ transform: 'none', filter: 'none' }], { duration: dur, easing: 'ease-out', fill: 'forwards' }).finished.then(() => anims.filter((a) => (a.effect as KeyframeEffect).target === board).forEach((a) => a.cancel()));
      Promise.all(out.map((a) => a.finished.catch(() => undefined))).then(() => {
        root.remove();
        anims.forEach((a) => {
          if ((a.effect as KeyframeEffect).target !== board) a.cancel();
        });
        resolve();
      });
    };
    const skip = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      finish(true);
    };
    // A short grace period so the tap that finished the puzzle does not also skip this.
    later(350, () => {
      window.addEventListener('pointerdown', skip, true);
      window.addEventListener('keydown', skip, true);
    });
    later(fadeAt, () => finish(false));
  });
}
