// Corrupted text for decorative headings: now and then a letter is briefly
// replaced by a glyph of the Constant's script or a look-alike from another
// alphabet. The real text stays available to screen readers, and with reduced
// motion nothing changes. Never used on puzzle content or long copy.

const LOOKALIKES: Record<string, string> = { A: 'Λ', E: 'Ξ', N: 'И', O: 'Ø', R: 'Я', S: 'Ƨ', T: 'Ŧ', U: 'Ʉ', H: 'Ħ', M: 'Ɱ', C: 'Ͼ', I: 'Ɨ', L: 'Ⱡ', D: 'Đ' };

const live = new Set<HTMLElement>();
let timer = 0;
let level = 0;
let reduced = false;

export function madText(el: HTMLElement, text: string): HTMLElement {
  el.textContent = '';
  el.setAttribute('aria-label', text);
  el.classList.add('mad');
  const vis = document.createElement('span');
  vis.setAttribute('aria-hidden', 'true');
  // Letters are grouped per word, so a heading only ever breaks between words.
  text.split(' ').forEach((word, i) => {
    if (i) vis.append(' ');
    const w = document.createElement('span');
    w.className = 'mad__word';
    for (const ch of word) {
      const s = document.createElement('span');
      s.className = 'mad__ch';
      s.textContent = ch;
      s.dataset.ch = ch;
      w.append(s);
    }
    vis.append(w);
  });
  el.append(vis);
  live.add(el);
  ensure();
  return el;
}

export function setMadness(l: number, reducedMotion: boolean) {
  level = Math.max(0, Math.min(1, l));
  reduced = reducedMotion;
  ensure();
}

function ensure() {
  if (timer || typeof window === 'undefined') return;
  timer = window.setInterval(tick, 900);
}

function tick() {
  for (const el of live) if (!el.isConnected) live.delete(el);
  if (reduced || level <= 0 || document.hidden) return;
  for (const el of live) {
    if (Math.random() > 0.15 + level * 0.5) continue;
    const chars = [...el.querySelectorAll<HTMLElement>('.mad__ch')].filter((c) => c.dataset.ch && c.dataset.ch.trim());
    if (!chars.length) continue;
    const c = chars[Math.floor(Math.random() * chars.length)];
    const orig = c.dataset.ch!;
    const up = orig.toUpperCase();
    if (Math.random() < 0.35 + level * 0.3) {
      c.textContent = '';
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('class', 'glyph mad__glyph');
      const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
      use.setAttribute('href', `#nh-g${Math.floor(Math.random() * 10)}`);
      svg.append(use);
      c.append(svg);
    } else c.textContent = LOOKALIKES[up] ?? orig;
    c.classList.add('mad__ch--wrong');
    setTimeout(() => {
      c.textContent = orig;
      c.classList.remove('mad__ch--wrong');
    }, 160 + Math.random() * 400 * (0.5 + level));
  }
}
