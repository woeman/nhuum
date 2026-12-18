import { unit, type Look } from '../return/memory.ts';

type Frame = {
  theme: Look; t: number; turn: number; velocity: number; force: number;
  dx: number; gain: number; calm: boolean;
};
type Point = { x: number; y: number };
const tau = 2 * Math.PI;
const { sin, cos } = Math;

// The art extends above and below the original square on both screens.
// Keep the disc, input and lighting in the original 1080-unit coordinates.
export function orbWidth(box: { width: number; height: number }) {
  if (box.height > box.width + 1) return box.height / 1.3;
  return box.width > box.height + 1 ? box.width / 1.5 : box.width;
}

/** A transparent extension of the live renderer. No second clock, animation
 * loop, hit targets or navigation. All measurements are local to the title. */
export function linkTitle(host: HTMLElement, sphere: HTMLCanvasElement, wake: () => void, quiet: () => boolean) {
  const page = host.closest<HTMLElement>('.ed-front');
  const play = page?.querySelector<HTMLElement>('.ed-title-action');
  const word = play?.querySelector<HTMLElement>('.ed-continue');
  const subject = play?.querySelector<HTMLElement>('.ed-subject');
  if (!page || !play || !word || !subject) return;
  const sheet = document.createElement('canvas');
  const pen = sheet.getContext('2d');
  if (!pen) return;
  sheet.setAttribute('aria-hidden', 'true');
  sheet.className = 'ed-orbit';
  play.before(sheet);
  const controls = [...page.querySelectorAll<HTMLElement>('a,button')];
  let box: ReturnType<typeof measure> | undefined;
  const measure = () => {
    const frame = sheet.getBoundingClientRect();
    const offset = (el: HTMLElement) => {
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2 - frame.left, y: r.top + r.height / 2 - frame.top,
        top: r.top - frame.top, w: r.width, h: r.height };
    };
    const w = frame.width, h = frame.height;
    const scale = Math.min(devicePixelRatio || 1, 2, Math.sqrt(1400000 / Math.max(1, w*h)));
    sheet.width = Math.round(w * scale);
    sheet.height = Math.round(h * scale);
    pen.setTransform(scale, 0, 0, scale, 0, 0);
    return { w, h, column: page.getBoundingClientRect().width, globe: offset(sphere), action: offset(play), label: offset(word),
      caption: offset(subject), anchors: controls.map(offset) };
  };

  let selected: HTMLElement | undefined;
  let pointer = -1, downAt = 0;
  const cancel = new AbortController();
  const options = { signal: cancel.signal, passive: true };
  function stop() {
    if (!selected) return;
    selected.removeAttribute('data-lit');
    selected = undefined;
    pointer = -1;
    wake();
  }
  function choose(el: HTMLElement, id: number) {
    if (quiet() || pointer !== -1) return;
    stop();
    selected = el;
    pointer = id;
    downAt = performance.now();
    selected.setAttribute('data-lit', '');
    wake();
  }
  for (const button of controls) {
    button.addEventListener('pointerdown', e => {
      if (e.button === 0 && e.isPrimary) choose(button, e.pointerId);
    }, options);
    button.addEventListener('focus', () => {
      if (button.matches(':focus-visible')) choose(button, -1);
    }, options);
    button.addEventListener('blur', () => { if (button === selected) stop(); }, options);
  }
  window.addEventListener('resize', () => { box = undefined; }, options);
  const release = (e: PointerEvent) => { if (pointer === e.pointerId) stop(); };
  window.addEventListener('pointerup', release, options);
  window.addEventListener('pointercancel', release, options);
  window.addEventListener('blur', stop, options);
  document.addEventListener('visibilitychange', stop, options);
  const resize = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(() => { box = undefined; wake(); });
  for (const el of [page, sheet, sphere, word, subject, ...controls]) resize?.observe(el);

  function pull() {
    if (!selected) return;
    const { globe, anchors } = box ??= measure();
    const target = anchors[controls.indexOf(selected)];
    const a = Math.atan2(target.y - globe.y, target.x - globe.x);
    const age = (performance.now() - downAt) / 1000;
    return { x: cos(a), y: sin(a), age, target, primary: selected === play };
  }

  const paint = (f: Frame) => {
    const p = pen;
    const { w: sheetWidth, column: w, h, globe, action, label, caption, anchors } = box ??= measure();
    p.clearRect(0, 0, sheetWidth, h);
    if (f.calm) { stop(); clearMotion(); return; }
    const { theme, t, turn, velocity, force, dx, gain } = f;
    const touch = pull();
    const energy = unit(Math.abs(velocity) * .32 + force);
    const phase = turn * 1.5 + t * .64;
    const swing = .23 * sin(phase) + .51 * energy * dx + .26 * Math.tanh(velocity);
    const {x,y} = globe;
    const r = orbWidth({ width: globe.w, height: globe.h }) * 339 / 1080;
    const rim = y + r;
    const contact = theme === 'swiss' ? action.top : theme === 'archive'
      ? caption.top - 8 : label.top - (theme === 'ink' ? 5 : 0);
    const span = Math.max(1, contact - rim);
    const ink = theme === 'ink', swiss = theme === 'swiss', glass = theme === 'glass';
    const accent = swiss ? '#ed360e' : ink ? '#a32c15' : glass ? '#b4fff0' : '#f3bb69';
    const fg = swiss || ink ? '#231e19' : accent;
    const hot = glass ? '#effffe' : '#fff0c5';
    // Buttons stay fixed under the finger. The arrow and the light move.
    play.style.setProperty('--drift', (swing * 4 + 5 * energy).toFixed(1) + 'px');
    play.style.setProperty('--lift', (energy * 2.5).toFixed(1) + 'px');
    play.style.setProperty('--shine', (gain * (.12 + energy * .75)).toFixed(2));
    play.style.setProperty('--glint', (50 + swing * 45).toFixed(1) + '%');

    function stroke(colour: string, opacity: number, width: number) {
      p.lineWidth = width;
      p.globalAlpha = unit(opacity * gain);
      p.strokeStyle = colour;
      p.stroke();
    }
    function spot(a: number, b: number, radius: number, colour: string, opacity: number) {
      p.beginPath(); p.arc(a,b,radius,0,tau);
      p.fillStyle = colour; p.globalAlpha = unit(opacity * gain); p.fill();
    }
    function glow(a: number, b: number, width: number, height: number, colour: string, opacity: number) {
      p.save(); p.translate(a,b); p.scale(width, height);
      const light = p.createRadialGradient(0,0,0,0,0,1);
      light.addColorStop(0, colour); light.addColorStop(1, colour + '00');
      p.globalAlpha = unit(opacity * gain); p.fillStyle = light; p.fillRect(-1,-1,2,2); p.restore();
    }
    p.lineCap = 'round';
    const landing = x + swing * w * .32;
    const crest = .5 + .5 * sin(phase * 1.75);
    if (swiss) {
      // The last contour of the globe becomes the rule above Continue.
      for (let i = 0; i < 9; i++) {
        const q = i / 8, half = action.w * (.25 + q * .25);
        const base = rim + span * q;
        p.beginPath();
        for (let j = -36; j <= 36; j++) {
          const u = j / 36, a = x + half * u;
          const lift = (1 - u*u) * (1 - q) * (.46 + .19 * sin(phase + u * 5 - q * 2));
          p.lineTo(a, Math.min(contact,base - lift * span + (1-q) * 14 * (1 - u*u)));
        }
        stroke(fg, .12 + q*.28 + .23*energy, .7);
      }
      p.beginPath(); p.moveTo(landing - 11, contact); p.lineTo(landing + 11, contact);
      stroke(accent, 1, 2.4);
      spot(landing, contact, 2.6 + energy * 1.4, accent, 1);
    } else if (ink) {
      // Fine brush hairs follow the existing wisp into the landscape.
      const end = x + swing * 37;
      for (let i = 0; i < 10; i++) {
        const a = (i - 4.5) / 4.5, wave = sin(phase * 1.12 + i * .23);
        p.beginPath(); p.moveTo(x + a*6, rim - 16);
        p.bezierCurveTo(x+wave*32+a*27, rim+span*.26, end-wave*28+a*20, contact-span*.27, end + a*2, contact);
        stroke(i === 5 ? accent : fg, i === 5 ? .48 : .14 + .11*energy, i === 5 ? 1.1 : .56);
      }
      for (let i = 0; i < 9; i++) {
        const q = (i / 9 + t * .14) % 1;
        spot(end + sin(i*35 + phase) * 20*q, contact - q*span*.64, .4 + (i%3)*.36, fg, .56*(1-q));
      }
      spot(end,contact,1.65 + energy,accent,.95);
    } else if (glass) {
      // The water narrows at the underside of the globe and opens onto the lens.
      glow(landing,contact, label.w*.62, span*.9, accent,.18 + .17*energy);
      for (let i = 0; i < 12; i++) {
        const q = i/11, side = 2*q-1;
        const wave = sin(phase * 1.63 + q * 4);
        p.beginPath();
        p.moveTo(x + side*r*.58, rim-r*.21);
        p.bezierCurveTo(x+side*r*.2,rim+span*.25, landing+wave*25,contact-span*.31, label.x+side*label.w*.34,contact+2);
        stroke(accent,.09 + .1*energy + .06*wave,.65 + (i%3)*.3);
      }
      for (let i = 0; i < 13; i++) {
        const q = (i/13 + t * (.21 + (i%3)*.06)) % 1;
        const a = landing + cos(i*18.2 + phase*.6)*r*(.39 - .26*q);
        spot(a, contact - q * span, .55 + i%3*.35,hot, sin(q*Math.PI)*.8);
      }
      glow(landing,contact,28,4,hot,.54 + crest*.25);
    } else {
      // Brass graduations orbit the same axis as the globe.
      const radius = r + Math.max(4,span * .35);
      const angle = Math.PI / 2 - swing * .65;
      for (let i = -40; i <= 40; i++) {
        const a = Math.PI/2 + i * .022;
        const k = Math.exp(-Math.abs(angle - a)*12);
        const length = (i%5 ? 2 : 6) + 5*k;
        p.beginPath(); p.moveTo(x+cos(a)*radius,y+sin(a)*radius);
        p.lineTo(x+cos(a)*(radius+length),y+sin(a)*(radius+length));
        stroke(accent, (.24 + k*.74)*(1 - Math.abs(i)/43),.85);
      }
      const ax = x + cos(angle)*radius, ay = y + sin(angle)*radius;
      p.beginPath(); p.arc(x,y,radius, .76,Math.PI-.76); stroke(accent,.4,.6);
      p.beginPath(); p.moveTo(ax,ay); p.quadraticCurveTo(ax,contact-4,x,contact); stroke(accent,.65,.8);
      glow(ax,ay,24,18,accent,.52); spot(ax,ay,1.75,hot,1);
      glow(x,contact,64,20,accent,.12 + .09*crest);
      p.beginPath(); p.moveTo(x-6,contact); p.lineTo(x+6,contact);
      p.moveTo(x,contact-5); p.lineTo(x,contact+5); stroke(accent,.8,.9);
      spot(x,contact,1.6,hot,1);
    }
    // A turn sends a reflection along the controls. A press reverses it.
    const trace = (to: Point, heading: number, elapsed: number, amount: number) => {
      const side = Math.sign(to.x - x);
      const from = {x:x + r*cos(heading), y:y + r*sin(heading)};
      // Stay in the margin through the text and join the link at the last turn.
      const edge = x + side*w*(swiss ? .501 : .465);
      const y1 = Math.min(contact - 34, from.y + r*.44);
      const y2 = to.y - 18;
      p.beginPath(); p.moveTo(from.x,from.y);
      p.bezierCurveTo(edge,y1,edge,y2,to.x,to.y);
      stroke(accent,amount * .58,.86);
      for (let i=0; i<12; i++) {
        const q = unit(elapsed + i * .013);
        const a = (1-q)**3, b = 3*q*(1-q)**2, c = 3*q*q*(1-q), d = q**3;
        spot(a*from.x+(b+c)*edge+d*to.x,a*from.y+b*y1+c*y2+d*to.y,1.9-i*.12,
          glass || theme==='archive' ? hot : accent, amount * (1-i/12));
      }
    };
    if (touch) {
      const { x:tx, y:ty, age, target } = touch;
      const angle = Math.atan2(ty,tx);
      const a = x+r*tx, b = y+r*ty;
      glow(a,b,38,38,accent, swiss || ink ? .18 : .48);
      p.beginPath(); p.arc(x,y,r,angle-.28,angle+.28); stroke(accent,.93,1.8);
      if (ty < 0 || Math.abs(tx) < .1 && !touch.primary) {
        glow(target.x,target.y,Math.max(20,target.w*.65),28,accent,.19);
        spot(target.x,target.y+target.h*.4,1.6,accent,.94);
      } else if (!touch.primary) {
        const end = { x: target.x, y: target.y - Math.sign(ty) * target.h * .42 };
        trace(end, angle, 1 - unit(age*3.5), 1);
      } else {
        const q = unit(age*3.5);
        const s = contact - q*(contact-rim);
        glow(x,s,32,16,accent,swiss || ink ? .13 : .4);
        spot(x,s,2.4,accent,.95);
      }
    } else if (energy > .05) {
      const side = velocity ? Math.sign(velocity) : Math.sign(dx);
      const link = controls.findIndex(el => el.getAttribute('href') === (side < 0 ? '#/rituals' : '#/archive'));
      if (link >= 0) {
        const anchor = anchors[link];
        trace({x:anchor.x,y:anchor.top},Math.PI/2-side*.84, (turn*side / Math.PI + t*.6 + 10)%1,energy*.87);
      }
    }
  };
  const clearMotion = () => {
    for (const key of ['--drift','--shine','--lift','--glint']) play.style.removeProperty(key);
  };
  return { paint, pull, stop, destroy() {
    cancel.abort();
    resize?.disconnect();
    stop();
    sheet.remove();
    clearMotion();
  } };
}
