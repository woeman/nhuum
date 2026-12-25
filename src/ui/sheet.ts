// Bottom sheets (native <dialog>, so focus is trapped and Escape closes) and toasts.

import { ICONS } from './art.ts';
import { h } from './dom.ts';

export interface SheetOptions {
  title: string;
  body: Node;
  onClose?: () => void;
  className?: string;
  /** Hide the close button (the body provides its own way out). */
  noClose?: boolean;
}

// Every sheet still on screen. A sheet lives on <body>, outside the routed
// screen, so a route change has to dismiss it explicitly (see closeSheets).
const openSheets = new Set<{ dialog: HTMLDialogElement; silent: () => void }>();

/** Dismiss every open sheet at once, without running their onClose callbacks. Called on every route change. */
export function closeSheets(): void {
  for (const s of [...openSheets]) s.silent();
}

export function openSheet(opts: SheetOptions): { el: HTMLDialogElement; close: () => void } {
  const dialog = h('dialog', { class: `sheet ${opts.className ?? ''}`, 'aria-label': opts.title });
  let quiet = false;
  const entry = {
    dialog,
    silent: () => {
      quiet = true;
      openSheets.delete(entry);
      if (dialog.open) dialog.close();
      dialog.remove();
    },
  };
  openSheets.add(entry);
  const head = h('header', { class: 'sheet__head' }, h('h2', { class: 'sheet__title' }, opts.title));
  const close = () => {
    if (!dialog.open || dialog.classList.contains('sheet--closing')) return;
    dialog.classList.add('sheet--closing');
    const done = () => {
      dialog.close();
      dialog.remove();
    };
    if (document.documentElement.dataset.motion === 'reduced') done();
    else setTimeout(done, 220);
  };
  if (!opts.noClose) head.append(h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Close', onclick: close, html: ICONS.close }));
  dialog.append(head, h('div', { class: 'sheet__body' }, opts.body));
  dialog.addEventListener('close', () => {
    openSheets.delete(entry);
    dialog.remove();
    if (!quiet) opts.onClose?.();
  });
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    close();
  });
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) close();
  });
  document.body.append(dialog);
  try {
    dialog.showModal();
  } catch {
    dialog.setAttribute('open', '');
  }
  return { el: dialog, close };
}

let toastEl: HTMLElement | null = null;
let toastTimer = 0;
export function toast(text: string, ms = 4200) {
  if (!toastEl) {
    toastEl = h('div', { class: 'toast', role: 'status', 'aria-live': 'polite' });
    document.body.append(toastEl);
  }
  toastEl.textContent = text;
  toastEl.classList.add('toast--on');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl?.classList.remove('toast--on'), ms);
}

/** A typed-out reveal of lines, instant with reduced motion. Returns a cancel function. */
export function typeLines(el: HTMLElement, lines: string[], reduced: boolean, cps = 55): () => void {
  el.textContent = '';
  const ps = lines.map((l) => {
    const p = h('p', { class: 'typed' });
    p.dataset.full = l;
    el.append(p);
    return p;
  });
  if (reduced) {
    ps.forEach((p) => (p.textContent = p.dataset.full!));
    return () => {};
  }
  // The rest of each line is laid out but unseen, so the sheet keeps one size
  // and its close button never moves under a finger.
  const show = (p: HTMLElement, n: number) => {
    const full = p.dataset.full!;
    p.replaceChildren(h('span', {}, full.slice(0, n)), h('span', { class: 'typed__rest' }, full.slice(n)));
  };
  ps.forEach((p) => show(p, 0));
  let li = 0;
  let ci = 0;
  let stopped = false;
  const tick = () => {
    if (stopped || li >= ps.length) return;
    const full = ps[li].dataset.full!;
    ci = Math.min(full.length, ci + 2);
    show(ps[li], ci);
    ps[li].classList.add('typed--live');
    if (ci >= full.length) {
      ps[li].classList.remove('typed--live');
      li++;
      ci = 0;
      setTimeout(tick, 380);
    } else setTimeout(tick, 2000 / cps);
  };
  tick();
  // Tapping the text finishes it at once.
  const finish = () => {
    stopped = true;
    ps.forEach((p) => {
      p.textContent = p.dataset.full!;
      p.classList.remove('typed--live');
    });
  };
  el.addEventListener('click', finish, { once: true });
  return finish;
}
