// The little scope on the Terminal: a copy of the console's green screen, so
// it can be seen on a phone where the console sits behind the cards. Mostly a
// sweep; sometimes whatever the console is showing instead.

import type { WindowScene } from '../fx/window.ts';
import { h } from './dom.ts';

const PHOS = '#6cff8c';

export function scope(win: WindowScene): { el: HTMLElement; stop: () => void } {
  const W = 128;
  const H = 72;
  const c = h('canvas', { class: 'scope__screen', width: W * 2, height: H * 2, 'aria-hidden': 'true' }) as HTMLCanvasElement;
  const el = h('div', { class: 'scope crt', 'aria-hidden': 'true' }, c);
  const x = c.getContext('2d')!;
  x.scale(2, 2);
  let last = -1;
  const paint = () => {
    const v = win.radarView();
    x.globalCompositeOperation = 'source-over';
    x.fillStyle = '#020604';
    x.fillRect(0, 0, W, H);
    const sweep = 1 - v.level;
    if (sweep > 0.02) {
      x.globalAlpha = sweep;
      x.strokeStyle = PHOS;
      x.lineWidth = 0.8;
      x.globalAlpha = 0.35 * sweep;
      for (const r of [11, 22, 32]) {
        x.beginPath();
        x.arc(W / 2, H / 2, r, 0, Math.PI * 2);
        x.stroke();
      }
      x.beginPath();
      x.moveTo(W / 2 - 34, H / 2);
      x.lineTo(W / 2 + 34, H / 2);
      x.moveTo(W / 2, H / 2 - 34);
      x.lineTo(W / 2, H / 2 + 34);
      x.stroke();
      // The beam and its fading trail.
      for (let k = 0; k < 14; k++) {
        const a = v.sweep - k * 0.06;
        x.globalAlpha = sweep * 0.7 * (1 - k / 14);
        x.beginPath();
        x.moveTo(W / 2, H / 2);
        x.lineTo(W / 2 + Math.cos(a) * 32, H / 2 + Math.sin(a) * 32);
        x.stroke();
      }
    }
    if (v.level > 0.02) {
      x.globalAlpha = v.level;
      x.drawImage(v.canvas, 0, 0, W, H);
      x.globalAlpha = 1;
      x.globalCompositeOperation = 'multiply';
      x.fillStyle = PHOS;
      x.fillRect(0, 0, W, H);
    }
    x.globalAlpha = 1;
  };
  paint();
  const loop = window.setInterval(() => {
    const v = win.radarView();
    if (document.hidden || (!v.moving && last >= 0)) return;
    last = v.sweep;
    paint();
  }, 1000 / 12);
  return { el, stop: () => clearInterval(loop) };
}
