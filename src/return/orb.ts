import type { App } from '../app.ts';
import { linkTitle } from '../edition/orbit.ts';
import { buzz } from '../core/haptics.ts';
import { unit, weather, world } from './memory.ts';
import { surface } from './surface.ts';

export function mountOrb(app: App, host: HTMLElement): () => void {
  const state = world(app.save);
  const canvas = document.createElement('canvas');
  canvas.className = 'return-orb';
  host.append(canvas);
  let turn = state.trace[0] * 6.28, pitch = .12, force = 0, velocity = 0;
  let active = -1, x = 0, y = 0, dx = 0, dy = 0, stamp = 0;
  let rare = -1, start = 0, pressed = 0, lastTouch = -30000;
  const quiet = () => app.reducedMotion || app.settings.atmosphere === 'minimal';
  const title = linkTitle(host, canvas, () => layer.wake(), quiet);
  // Keep the touch target and ink/particle masks on the sphere. Light alone
  // escapes the title's width, overflow clip, transforms and safe-area padding.
  const wash = document.createElement('div');
  wash.className = 'ed-wash';
  wash.setAttribute('aria-hidden', 'true');
  document.body.append(wash);
  const clearWash = () => {
    wash.style.opacity = '0';
    active = rare = -1;
    velocity = force = pressed = 0;
  };
  const reset = () => {
    wash.remove();
    title?.destroy();
    host.classList.remove('return-orb-ready');
    host.removeAttribute('style');
  };
  const layer = surface(canvas, 960, (ctx, art, t, dt, box) => {
    const theme = app.theme;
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
      if (active === -1) {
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
      host.style.setProperty('--print', (calm ? 1 : 1 - unit(energy * 1.5)).toFixed(2));
    }
    // Reuse the renderer's colour wheel, including the Glass refraction.
    // Inertia carries the last touch colour, then the clock settles to idle.
    const strength = calm ? 0 : Math.max(force, unit(Math.abs(velocity) * .29));
    const pageTint = strength > .01 ? art.pigments?.(dx, dy) : undefined;
    if (pageTint) {
      const cx = box.left + box.width / 2, cy = box.top + box.height / 2;
      const radius = box.width * 339 / 1080;
      wash.style.setProperty('--dye', pageTint.map(Math.round).join(' '));
      wash.style.setProperty('--light', (cx + dx * radius).toFixed(1) + 'px ' + (cy + dy * radius).toFixed(1) + 'px');
      wash.style.setProperty('--centre', cx.toFixed(1) + 'px ' + cy.toFixed(1) + 'px');
      wash.style.setProperty('--radius', radius.toFixed(1) + 'px');
      wash.style.opacity = (strength * (muted ? .45 : 1)).toFixed(3);
    } else if (wash.style.opacity !== '0') {
      wash.style.opacity = '0';
    }
    art.orb(ctx, { ...state, ...sky, pageTint, theme, t: calm ? 3.2 : t, turn, pitch, force, dx, dy,
      speed: unit(Math.abs(velocity) / 4), rare, rareProgress: unit((t - start) / 8),
      intensity: calm ? .14 : sky.intensity * (muted ? .45 : 1) });
    title?.paint({ theme, t, turn, velocity, force, dx, gain: muted ? .45 : 1, calm });
    host.classList.add('return-orb-ready');
    if (calm) return 0;
    if (active !== -1 || Math.abs(velocity) > .23 || force > .05) return 36;
    if (rare >= 0) return 24;
    return muted || (t > 16 && now - lastTouch > 10000) ? 7 : 16;
  }, reset, clearWash);

  const touch = (e: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    dx = Math.max(-1, Math.min(1, 2.5 * ((e.clientX - box.left) / box.width - .5)));
    dy = Math.max(-1, Math.min(1, 2.5 * ((e.clientY - box.top) / box.height - .5)));
    x = e.clientX;
    y = e.clientY;
    lastTouch = stamp = performance.now();
    layer.wake();
  };
  canvas.onpointerdown = e => {
    if (e.button !== 0 || active !== -1 || app.reducedMotion || app.settings.atmosphere === 'minimal') return;
    title?.stop();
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
