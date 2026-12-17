// Small, finite strokes. No animation loop or screen-sized compositor layers.
import type { App } from '../app.ts';
import type { Plan } from '../core/covenant.ts';
import { h } from '../ui/dom.ts';

type Theme = App['theme'];
const repeat = (n: number, draw: (i: number) => string) => Array.from({ length: n }, (_, i) => draw(i)).join('');

// A rotating secondary engraving in the Reach dial. Its number of contours
// grows with the stage. Outer ticks are reserved for actual solved puzzles.
function engraving(theme: Theme, stage: number): string {
  const count = stage + 4;
  switch (theme) {
    case 'swiss':
      return repeat(count, (i) => `<rect x="-15" y="-15" width="30" height="30" transform="rotate(${90 * i / count})"/>`);
    case 'archive':
      return repeat(count, (i) => `<ellipse rx="8" ry="21" transform="rotate(${180 * i / count})"/>`) +
        '<path d="M0-9 2-2 9 0 2 2 0 9-2 2-9 0-2-2Z" fill="currentColor"/>';
    case 'ink':
      return repeat(count, (i) => `<path d="M-18 4C-20 -19 15 -24 17 1S-11 23 -16 12" transform="rotate(${360 * i / count}) scale(${1 - i * 0.054})"/>`);
    case 'glass':
      return repeat(count, (i) => `<path d="M0-21Q-22 0 0 8Q22 0 0-21Z" transform="rotate(${360 * i / count})"/>`);
    default:
      return '';
  }
}

export function reachDial(app: App, fraction: number): HTMLElement | null {
  if (app.theme === 'terminal') return null;
  const marks = app.save.completions.filter((entry) => !entry.lab).slice(-24);
  const ticks = marks.map((entry, i) => {
    const end = entry.eligible ? 34 : 31;
    return `<path d="M0-28V-${end}" transform="rotate(${i * 15})" opacity="${entry.eligible ? 1 : 0.5}"/>`;
  }).join('');
  const progress = Math.max(0, Math.min(100, fraction * 100));
  const svg = `<svg viewBox="-37 -37 74 74" fill="none" stroke="currentColor" focusable="false">
    <g class="dial-engraving" stroke-width=".85">${engraving(app.theme, app.progress.stage)}</g>
    <circle r="25" opacity=".25"/>
    <circle class="dial-trace" r="25" stroke-width="2" transform="rotate(-90)" pathLength="100" stroke-dasharray="${progress} 100"/>
    <g class="dial-ticks" stroke-width="1.6">${ticks}</g>
    <circle r="2" fill="currentColor"/>
  </svg>`;
  return h('span', { class: 'reach-dial', 'aria-hidden': 'true', html: svg });
}

// A plan names a count, never particular weekdays. Casual has no marks.
export function drawCadence(el: HTMLElement, theme: Theme, plan: Plan) {
  const count = plan.kind === 'daily' ? 1 : plan.kind === 'weekly' ? Math.max(1, Math.min(7, plan.target)) : 0;
  const stamp = theme + plan.kind + count;
  if (stamp === el.dataset.cadence) return;
  el.dataset.cadence = stamp;
  const wave = {
    archive: 'M3 20Q75-2 150 20T297 20M3 20Q75 42 150 20T297 20',
    swiss: 'M3 20H297M25 16V24M275 16V24',
    ink: 'M3 23C70 28 72 6 141 19S222 32 297 16M5 21C69 24 91 5 151 20S222 30 292 14',
    glass: 'M3 20C73 -14 114 52 167 20S254 6 297 20M3 20C73 54 114 -12 167 20S254 34 297 20',
    terminal: '',
  }[theme];
  const point = {
    archive: '<path d="M0-9 2-2 7 0 2 2 0 9-2 2-7 0-2-2Z" fill="currentColor"/>',
    swiss: '<rect x="-5" y="-5" width="10" height="10"/><path d="M0-2V2" stroke-width="2"/>',
    ink: '<path d="M-5-2Q1-9 5-3T-1 5Q-7 5-5-2Z" fill="currentColor"/><path d="M-8 2Q-5 10 3 6"/>',
    glass: '<circle r="7"/><circle r="4" fill="currentColor" fill-opacity=".35"/><path d="M-4-2Q-3-5 1-5"/>',
    terminal: '',
  }[theme];
  const marks = repeat(count, (i) => {
    const x = 150 + (i - (count - 1) / 2) * 36;
    return `<g transform="translate(${x} 20)"><g class="beat-mark" style="animation-delay:${i * 42}ms">${point}</g></g>`;
  });
  const daily = plan.kind === 'daily' ? '<circle cx="150" cy="20" r="15" opacity=".6"/>' : '';
  el.innerHTML = `<svg viewBox="0 0 300 40" fill="none" stroke="currentColor" focusable="false">
    <path class="cadence-line" d="${wave}" pathLength="1" opacity=".43"/>${daily}${marks}
  </svg>`;
}

// Introduce each group once, only when a player scrolls to it.
export function revealMeasures(screen: HTMLElement, app: App): () => void {
  if (app.reducedMotion || app.settings.atmosphere === 'minimal' || app.theme === 'terminal' || typeof IntersectionObserver === 'undefined') return () => {};
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('measured');
      observer.unobserve(entry.target);
    }
  });
  screen.querySelectorAll('.reach, .stats, .mastery').forEach((part) => observer.observe(part));
  return () => observer.disconnect();
}
