import type { App } from '../app.ts';
import { linkTitle, orbWidth } from '../edition/orbit.ts';
import { buzz } from '../core/haptics.ts';
import { unit, weather, world, type Look } from './memory.ts';
import { surface } from './surface.ts';
import type { Unwind } from '../scares/stage.ts';

// An installed web app can load the previous offline renderer during an
// update. Keep the full-screen layer alive even when it lacks pigments().
function cachedTint(dx: number, dy: number) {
  const wheel = [[255,154,189], [255,179,148], [255,219,144], [218,242,155],
    [133,239,197], [112,216,252], [166,179,255], [224,161,255]];
  const angle = (Math.atan2(dy, dx) * 4 / Math.PI + 8) % 8;
  const i = Math.floor(angle);
  return wheel[i].map((v, j) => v + (wheel[(i + 1) % 8][j] - v) * (angle - i));
}

// Match the outer stop in overscroll and in browsers that honour theme-color.
const edges: Record<Look, { alpha: number; base: number[] }> = {
  swiss: { alpha: .76, base: [246,246,241] }, ink: { alpha: .55, base: [248,228,198] },
  archive: { alpha: .17, base: [0,0,0] }, glass: { alpha: .17, base: [12,46,51] },
};
function edgeColour(theme: Look, dye: number[], strength: number) {
  const { alpha, base } = edges[theme];
  const light = theme === 'swiss' || theme === 'ink';
  return '#' + base.map((value, i) => {
    const change = light ? value * (dye[i] / 255 - 1) : (255 - value) * dye[i] / 255;
    return Math.round(value + change * alpha * strength).toString(16).padStart(2, '0');
  }).join('');
}

export function mountOrb(app: App, host: HTMLElement, unwind?: Unwind): () => void {
  const state = world(app.save);
  const canvas = document.createElement('canvas');
  canvas.className = 'return-orb';
  const grip = document.createElement('span');
  grip.className = 'ed-grip';
  host.append(canvas, grip);
  let turn = state.trace[0] * 6.28, pitch = .12, force = 0, velocity = 0;
  let active = -1, x = 0, y = 0, dx = 0, dy = 0, stamp = 0;
  let rare = -1, start = 0, pressed = 0, lastTouch = -30000;
  // A rare event (docs/SCARES.md): once a spin has settled, the sphere goes
  // back, unasked, to where it was before it was touched.
  let origin: { turn: number; pitch: number } | undefined;
  let back: { turn: number; pitch: number; age: number; length: number } | undefined;
  let held = 0;
  const quiet = () => app.reducedMotion || app.settings.atmosphere === 'minimal';
  const title = linkTitle(host, canvas, () => layer.wake(), quiet);
  // Keep the touch target and ink/particle masks on the sphere. Light alone
  // escapes the title's width, overflow clip, transforms and safe-area padding.
  const wash = document.createElement('div');
  // Fractional device scales can leave the last row or column partly
  // uncovered. Overscan the paint only, keeping the origin under the touch.
  const bleed = 2;
  wash.className = 'ed-wash';
  wash.style.setProperty('--bleed', bleed + 'px');
  wash.setAttribute('aria-hidden', 'true');
  document.body.append(wash);
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  const root = document.documentElement;
  const baseColour = root.style.backgroundColor;
  let resting = meta?.content, lastColour = '', lastUpdate = -Infinity;
  const unpaint = () => {
    if (!lastColour) return;
    wash.style.opacity = '0';
    root.style.backgroundColor = baseColour;
    if (meta && resting && meta.content === lastColour) meta.content = resting;
    lastColour = '';
  };
  const clearWash = () => {
    unpaint();
    active = rare = -1;
    velocity = force = pressed = 0;
  };
  const reset = () => {
    unpaint();
    grip.remove();
    wash.remove();
    title?.destroy();
    host.classList.remove('return-orb-ready');
    host.removeAttribute('style');
  };
  const layer = surface(canvas, 960, (ctx, art, t, dt, box) => {
    const theme = app.theme;
    // Size the canvas before its first visible frame. A cached square-only
    // renderer keeps the original geometry until it updates.
    if (art.wideOrb && !canvas.classList.contains('ed-room')) {
      canvas.classList.add('ed-room');
      if (canvas.offsetWidth !== Math.round(box.width)) return 36;
    }
    const calm = quiet();
    const muted = app.settings.atmosphere === 'subdued';
    const now = performance.now();
    const sky = weather(state, theme, app.now);
    const pull = !calm && active === -1 ? title?.pull() : undefined;
    if (calm) {
      velocity = force = 0;
      rare = -1;
    } else {
      // A control can steer the light, but never triggers a hold encounter.
      if (pull) {
        dx = pull.x;
        dy = pull.y;
        const impulse = Math.exp(-pull.age * 4);
        const direction = pull.primary ? .48 : pull.x;
        velocity += (direction * (1 + 4 * impulse) - velocity) * (1 - Math.exp(-dt * 14));
        pitch += (-.48 * dy - pitch) * (1 - Math.exp(-dt * 8));
        force = Math.max(force, .28 + .34 * impulse);
      } else {
        force += ((active === -1 ? 0 : 1) - force) * (1 - Math.exp(-dt * 4.8));
      }
      if (origin && active === -1 && !pull && rare < 0 && Math.abs(velocity) < .05) {
        if (!back && Math.abs(turn - origin.turn) > .9) {
          back = { turn, pitch, age: 0, length: Math.max(4, Math.min(9, 1.15 * Math.abs(turn - origin.turn))) };
          unwind?.began();
        }
        if (!back) origin = undefined;
      }
      if (back && origin) {
        // Dead still, then the same way back, then dead still again.
        const q = unit((back.age - 2.4) / back.length), e = q * q * (3 - 2 * q);
        back.age += dt;
        held += dt;
        velocity = force = 0;
        turn = back.turn + (origin.turn - back.turn) * e;
        pitch = back.pitch + (origin.pitch - back.pitch) * e;
        if (back.age > back.length + 4.4) {
          back = origin = undefined;
          if (unwind) unwind.armed = false;
        }
      } else if (active === -1) {
        turn += dt * (velocity + .064);
        velocity *= Math.exp(-dt * 1.38);
        pitch *= Math.exp(-dt * .44);
      } else if (pressed && now - pressed > 560 && rare < 0 && !muted) {
        rare = (state.count + sky.weather + Math.floor(app.now / 45000)) % 2;
        start = t;
        pressed = 0;
        if (app.settings.haptics) buzz(16);
      }
    }
    if (t - start > 8) rare = -1;
    // At rest the printed texture shows through the live weather. The same
    // renderer takes over on contact and stays vivid through the entire spin.
    const rest = { swiss: .057, archive: .145, ink: .15, glass: .17 }[theme];
    const energy = Math.max(force * 1.9, Math.abs(velocity) * .82, rare >= 0 ? 1 : 0);
    canvas.style.setProperty('--energy', (calm ? 0 : unit(rest + energy)).toFixed(2));
    // Fade the printed sun with its animated counterpart instead of doubling it.
    if (theme === 'swiss' || theme === 'ink') {
      // The Ink plate and canvas share one fade, including on quick taps.
      const mix = theme === 'ink' ? energy / (1 - rest) : energy * 1.5;
      host.style.setProperty('--print', (calm ? 1 : 1 - unit(mix)).toFixed(2));
    }
    // Reuse the renderer's colour wheel, including the Glass refraction.
    // Inertia carries the last touch colour, then the clock settles to idle.
    const strength = calm ? 0 : Math.max(force, unit(Math.abs(velocity) * .29));
    const pageTint = strength > .01 ? (art.pigments?.(dx, dy) ?? cachedTint(dx, dy)) : undefined;
    if (pageTint) {
      const cx = bleed + box.left + box.width / 2, cy = bleed + box.top + box.height / 2;
      const radius = orbWidth(box) * 339 / 1080;
      const opacity = strength * (muted ? .45 : 1);
      // Keep the far corners colourful in the dark themes without lifting
      // the blacks throughout the sphere. Keep the renderer's original dye.
      const dark = theme === 'archive' || theme === 'glass';
      const dye = dark ? pageTint.map(v => Math.min(255, Math.max(0, 1.5 * v - 115))) : pageTint;
      wash.style.setProperty('--edge', String(edges[theme].alpha));
      wash.style.setProperty('--dye', dye.map(Math.round).join(' '));
      wash.style.setProperty('--light', (cx + dx * radius).toFixed(1) + 'px ' + (cy + dy * radius).toFixed(1) + 'px');
      wash.style.setProperty('--centre', cx.toFixed(1) + 'px ' + cy.toFixed(1) + 'px');
      wash.style.setProperty('--radius', radius.toFixed(1) + 'px');
      wash.style.opacity = opacity.toFixed(3);
      if (!lastColour || now - lastUpdate > 64) {
        const colour = edgeColour(theme, dye, opacity);
        if (meta && meta.content !== lastColour) resting = meta.content;
        if (colour !== lastColour) {
          root.style.backgroundColor = colour;
          if (meta) meta.content = colour;
          lastColour = colour;
        }
        lastUpdate = now;
      }
    } else unpaint();
    art.orb(ctx, { ...state, ...sky, pageTint, theme, frame: orbWidth(box) / box.width, t: calm ? 3.2 : t - held, turn, pitch, force, dx, dy,
      speed: unit(Math.abs(velocity) / 4), rare, rareProgress: unit((t - start) / 8),
      intensity: calm ? .14 : sky.intensity * (muted ? .45 : 1) });
    title?.paint({ theme, t: t - held, turn, velocity, force, dx, gain: muted ? .45 : 1, calm });
    host.classList.add('return-orb-ready');
    if (calm) return 0;
    if (back) return 30;
    if (active !== -1 || Math.abs(velocity) > .23 || force > .05) return 36;
    if (rare >= 0) return 24;
    return muted || (t > 16 && now - lastTouch > 10000) ? 7 : 16;
  }, reset, clearWash);

  const touch = (e: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    dx = Math.max(-1, Math.min(1, 2.5 * (e.clientX - box.left - box.width / 2) / orbWidth(box)));
    dy = Math.max(-1, Math.min(1, 2.5 * (e.clientY - box.top - box.height / 2) / orbWidth(box)));
    x = e.clientX;
    y = e.clientY;
    lastTouch = stamp = performance.now();
    layer.wake();
  };
  grip.onpointerdown = canvas.onpointerdown = e => {
    if (e.button !== 0 || active !== -1 || app.reducedMotion || app.settings.atmosphere === 'minimal') return;
    title?.stop();
    back = undefined;
    origin = unwind?.armed ? { turn, pitch } : undefined;
    active = e.pointerId;
    canvas.setPointerCapture(active);
    touch(e);
    pressed = stamp;
    force = .58;
    velocity = (dx > 0 ? 1 : -1) * .61;
    if (app.settings.haptics) buzz(7);
  };
  canvas.onpointermove = e => {
    if (e.pointerId !== active) return;
    const ax = e.clientX - x, ay = e.clientY - y;
    if (Math.abs(ax) + Math.abs(ay) > 2) pressed = 0;
    turn += ax * .016;
    pitch = Math.max(-1.35, Math.min(1.35, pitch - ay * .012));
    velocity = .32 * velocity + .68 * Math.max(-8, Math.min(8, ax * 16 / Math.max(8, performance.now() - stamp)));
    touch(e);
  };
  const lift = (e: PointerEvent) => {
    if (active !== e.pointerId) return;
    active = -1;
    if (performance.now() - stamp > 140) velocity *= .15;
    pressed = 0;
    layer.wake();
  };
  canvas.onpointerup = canvas.onpointercancel = canvas.onlostpointercapture = lift;
  return () => { layer.destroy(); reset(); };
}
