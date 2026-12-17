import type { App } from '../app.ts';
import { h } from '../ui/dom.ts';
import { openSheet } from '../ui/sheet.ts';
import { themes, unit } from './memory.ts';
import { loadArt, size, type Art } from './surface.ts';

// Only accepted boards from this save. Switching looks never writes to the game.
export function historyButton(app: App): HTMLButtonElement | null {
  const records = app.save.returns?.history;
  if (!records?.length || app.theme === 'terminal') return null;
  const history = records.slice();
  const open = () => {
    let index = 0;
    let theme = history[0].theme;
    let t = app.reducedMotion ? .55 : 0;
    let playing = !app.reducedMotion;
    let last = 0, raf = 0;
    let renderer: Art | undefined;
    const canvas = h('canvas', { class: 'return-replay', 'aria-hidden': 'true' });
    const ctx = canvas.getContext('2d');
    const name = h('p', { class: 'return-caption', 'aria-live': 'polite' });
    const scrub = h('input', { type: 'range', min: 0, max: 1000, value: Math.round(1000 * t),
      class: 'return-range', 'aria-label': 'Animation position' });
    const button = (label: string, action: () => void) =>
      h('button', { type: 'button', class: 'btn btn--ghost', onclick: action }, label);
    const choose = (step: number) => {
      index = (index + step + history.length) % history.length;
      theme = history[index].theme;
      t = app.reducedMotion ? .55 : 0;
      playing = !app.reducedMotion;
      last = 0;
      refresh();
    };
    const earlier = button('Earlier', () => choose(1));
    const later = button('Later', () => choose(-1));
    const play = button('Pause', () => {
      if (t >= 1) t = 0;
      playing = !playing;
      last = 0;
      refresh();
    });
    const looks = themes.map(look => button(look[0].toUpperCase() + look.slice(1), () => {
      theme = look;
      refresh();
    }));
    const controls = h('div', { class: 'return-row' }, earlier, play, later);
    earlier.disabled = later.disabled = history.length < 2;
    const body = h('div', { class: 'return-history' }, name, canvas, scrub, controls, h('div', { class: 'return-row' }, ...looks));
    const sheet = openSheet({ title: 'Recent finishes', body });
    const stop = () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', pause);
      canvas.width = canvas.height = 1;
    };
    const pause = () => {
      if (document.hidden) {
        playing = false;
        cancelAnimationFrame(raf);
        play.textContent = 'Play';
      }
    };
    sheet.el.addEventListener('close', stop, { once: true });
    document.addEventListener('visibilitychange', pause);
    const failed = () => {
      stop();
      body.replaceChildren(h('p', {}, 'This replay could not be loaded.'));
    };
    function update(now: number) {
      if (!sheet.el.isConnected || !renderer || !ctx) return;
      if (last && playing) t = unit(t + Math.min(160, now - last) / 4800);
      last = now;
      const scene = history[index];
      const box = canvas.getBoundingClientRect();
      size(canvas, box, 624);
      const factor = Math.min(canvas.width / scene.cols, canvas.height / scene.rows) * .83;
      try {
        renderer.finale(ctx, { ...scene, theme, p: .055 + .945 * t, t: (.055 + .945 * t) * 4.8,
          w: factor * scene.cols, h: factor * scene.rows });
      } catch { failed(); return; }
      scrub.value = String(Math.round(1000 * t));
      if (t >= 1) playing = false;
      play.textContent = playing ? 'Pause' : t === 1 ? 'Replay' : 'Play';
      if (playing) raf = requestAnimationFrame(update);
    }
    function refresh() {
      if (!renderer || !sheet.el.isConnected) return;
      const scene = history[index];
      earlier.disabled = index === history.length - 1;
      later.disabled = index === 0;
      looks.forEach((b, i) => b.setAttribute('aria-pressed', String(themes[i] === theme)));
      name.textContent = renderer.names[themes.indexOf(theme)][scene.kind] + ' · ' + scene.count;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(update);
      void renderer.preload(theme).then(() => {
        if (!playing && sheet.el.isConnected) {
          cancelAnimationFrame(raf);
          raf = requestAnimationFrame(update);
        }
      }, () => {});
    }
    scrub.oninput = () => { playing = false; t = Number(scrub.value) / 1000; refresh(); };
    void loadArt().then(art => {
      if (!sheet.el.isConnected) return;
      if (!ctx || !art) { failed(); return; }
      renderer = art;
      refresh();
    });
  };
  return h('button', { class: 'btn btn--ghost return-history-link', type: 'button', onclick: open }, 'Recent finishes');
}
