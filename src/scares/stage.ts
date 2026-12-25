// Stages a rare event on the screen that is open. One at most per visit to a
// screen; leaving the screen always ends it cleanly. Nothing is ever drawn over
// a puzzle board, and nothing here explains itself.

import type { App } from '../app.ts';
import { buzz } from '../core/haptics.ts';
import { zoned } from '../core/time.ts';
import { h } from '../ui/dom.ts';
import { choose, happened, SCARES_LIVE, type Moment, type Scare } from './plan.ts';

/** How the sphere takes part: see src/return/orb.ts. */
export interface Unwind {
  armed: boolean;
  began(): void;
}

export interface Haunt {
  /** Give to the sphere, so a spin can be undone. */
  unwind: Unwind;
  /** A digit was put down on the board. */
  placed(digit: number): void;
  stop(): void;
}

/** Set by the ?scares preview: the next screen to open stages this one, soon. */
let requested: Scare | null = null;
export function request(kind: Scare) {
  requested = kind;
}

function moment(app: App, screen: Moment['screen']): Moment {
  const solves = app.save.completions.filter((c) => c.eligible).map((c) => c.at);
  const touched = Object.values(app.save.sessions).map((s) => s.updatedAt);
  return {
    screen,
    now: app.now,
    solves,
    lastInput: Math.max(0, ...app.save.completions.map((c) => c.at), ...touched),
    movement: app.progress.movement,
    sound: app.settings.sound.enabled,
    still: app.reducedMotion,
    minimal: app.settings.atmosphere === 'minimal',
  };
}

export function haunt(app: App, screen: Moment['screen'], root: HTMLElement): Haunt {
  const preview = requested !== null;
  let kind = requested;
  requested = null;
  if (!preview && SCARES_LIVE) {
    kind = choose(app.save.flags, moment(app, screen), Math.random);
    app.persist();
  }

  let ended = false;
  let timer = 0;
  let digit = 0;
  let undo: (() => void) | undefined;
  const between = (a: number, b: number) => (a + Math.random() * (b - a)) * 1000;
  const later = (fn: () => void, ms: number) => {
    clearTimeout(timer);
    timer = window.setTimeout(fn, ms);
  };
  const began = () => {
    if (!preview && kind) {
      happened(app.save.flags, kind, app.now, Math.random);
      app.persist();
    }
  };
  /** Only with the page in front of the player: no sheet open, no scrolling away from the title. */
  const watched = () =>
    !document.hidden && !document.querySelector('dialog[open], .reel') && (screen === 'play' || window.scrollY < 80);

  const unwind: Unwind = { armed: kind === 'unwind', began };

  // Events that wait for stillness start over whenever the player does something.
  const waits: Partial<Record<Scare, () => number>> = {
    shadow: () => (preview ? 2500 : between(12, 28)),
    silence: () => (preview ? 3500 : screen === 'home' ? between(12, 22) : between(25, 45)),
    taps: () => (preview ? 3500 : between(12, 25)),
  };
  const acts: Partial<Record<Scare, () => boolean>> = {
    shadow: () => {
      undo = shadow();
      return true;
    },
    silence: () => {
      const cancel = app.sound.silence(() => app.settings.haptics && buzz(60));
      undo = cancel ?? undefined;
      return !!cancel;
    },
    taps: () => {
      if (!digit) return false;
      const cancel = app.sound.taps(digit);
      undo = cancel ?? undefined;
      return !!cancel;
    },
  };
  const wait = () => {
    const act = kind && acts[kind];
    if (ended || !act || undo) return;
    later(() => {
      if (ended) return;
      if (watched() && act()) began();
      else wait();
    }, waits[kind!]!());
  };
  const stir = () => {
    if (!undo) wait();
  };

  if (kind && acts[kind]) {
    window.addEventListener('pointerdown', stir);
    window.addEventListener('keydown', stir);
    wait();
  } else if (kind === 'occupancy' || kind === 'lastinput') {
    const steps: Step[] = kind === 'occupancy'
      ? [['C-7 occupancy', '1', 4600], ['C-7 occupancy', '2', 3000], ['C-7 occupancy', '1', 2600]]
      : [['Last input', `03:14 ${zoned(app.now, app.tz).hh >= 4 ? 'today' : 'yesterday'}`, 6500]];
    const show = () => {
      if (ended) return;
      const line = root.querySelector<HTMLElement>('.ed-subject');
      if (!line || !watched()) return later(show, 3000);
      undo = caption(line, steps);
      began();
    };
    later(show, kind === 'lastinput' ? 1600 : preview ? 2500 : between(6, 14));
  }

  return {
    unwind,
    placed(d) {
      digit = d;
    },
    stop() {
      if (ended) return;
      ended = true;
      unwind.armed = false;
      clearTimeout(timer);
      window.removeEventListener('pointerdown', stir);
      window.removeEventListener('keydown', stir);
      undo?.();
    },
  };
}

type Step = [label: string, value: string, ms: number];

/**
 * The line under Continue ("The Order / 01") reports something else for a few
 * seconds, in its own format, then goes back. The button keeps its accessible
 * name and still opens the puzzle throughout.
 */
function caption(line: HTMLElement, steps: Step[]): () => void {
  const button = line.closest('button');
  const was = [...line.childNodes];
  button?.setAttribute('aria-label', button.textContent ?? '');
  line.classList.add('scare-caption');
  let i = -1;
  let timer = 0;
  const restore = () => {
    clearTimeout(timer);
    line.replaceChildren(...was);
    line.classList.remove('scare-caption', 'scare-caption--out');
    button?.removeAttribute('aria-label');
  };
  const next = () => {
    i++;
    // The first and last changes dissolve. A number that changes in between simply changes.
    const put = () => {
      if (i >= steps.length) return restore();
      const [label, value, ms] = steps[i];
      line.replaceChildren(label, h('span', {}, '/'), value);
      line.classList.remove('scare-caption--out');
      timer = window.setTimeout(next, ms);
    };
    if (i > 0 && i < steps.length) return put();
    line.classList.add('scare-caption--out');
    timer = window.setTimeout(put, 700);
  };
  next();
  return restore;
}

/** Something comes between the light and the page, from the player's side of the glass. It has no outline. A touch sends it off. */
function shadow(): () => void {
  const el = h('div', { class: 'scare-shadow', 'aria-hidden': 'true' });
  document.body.append(el);
  const enter = el.animate(
    [
      { transform: 'translate3d(62%,-6%,0)', opacity: 0 },
      { transform: 'translate3d(34%,-3%,0)', opacity: 0.8, offset: 0.45 },
      { transform: 'translate3d(0,0,0)', opacity: 1 },
    ],
    { duration: 9000, easing: 'cubic-bezier(.3,.05,.3,1)', fill: 'forwards' },
  );
  // It stays, and it is not perfectly still.
  const sway = el.animate([{ rotate: '0deg' }, { rotate: '-0.7deg' }, { rotate: '0.3deg' }, { rotate: '0deg' }], { duration: 7000, iterations: Infinity, easing: 'ease-in-out' });
  let leaving = false;
  const remove = () => {
    clearTimeout(timer);
    window.removeEventListener('pointerdown', touched);
    enter.cancel();
    sway.cancel();
    el.remove();
  };
  const leave = (ms: number) => {
    if (leaving) return;
    leaving = true;
    const now = getComputedStyle(el);
    const from = { transform: now.transform, opacity: now.opacity };
    el.animate([from, { transform: 'translate3d(58%,-4%,0)', opacity: 0 }], { duration: ms, easing: 'ease-in', fill: 'forwards' }).finished.then(remove, remove);
  };
  const touched = () => leave(900);
  window.addEventListener('pointerdown', touched);
  const timer = window.setTimeout(() => leave(5000), 16_000);
  return remove;
}
