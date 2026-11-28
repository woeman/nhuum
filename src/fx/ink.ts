// The ink crawls. An SVG filter that very slightly displaces heading letters
// with slow turbulence, so the edges of words seem to move when you are not
// looking at them directly. Only applied to decorative headings (never puzzle
// content). With reduced motion the distortion is fixed, not animated.

export function installInk(reducedMotion: boolean) {
  if (typeof document === 'undefined' || document.getElementById('nh-ink')) return;
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('id', 'nh-ink');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('width', '0');
  svg.setAttribute('height', '0');
  svg.style.position = 'absolute';
  const anim = reducedMotion
    ? ''
    : `<animate attributeName="baseFrequency" dur="11s" values="0.018 0.06;0.026 0.09;0.016 0.05;0.018 0.06" repeatCount="indefinite"/>`;
  const anim2 = reducedMotion ? '' : `<animate attributeName="seed" dur="9s" values="1;2;3;4;5;6;7;8;9" calcMode="discrete" repeatCount="indefinite"/>`;
  svg.innerHTML = `<defs>
    <filter id="nh-crawl" x="-5%" y="-25%" width="110%" height="150%">
      <feTurbulence type="fractalNoise" baseFrequency="0.018 0.06" numOctaves="2" seed="1" result="n">${anim}</feTurbulence>
      <feDisplacementMap in="SourceGraphic" in2="n" scale="3.2" xChannelSelector="R" yChannelSelector="G"/>
    </filter>
    <filter id="nh-bleed" x="-5%" y="-25%" width="110%" height="150%">
      <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="1" seed="4" result="n">${anim2}</feTurbulence>
      <feDisplacementMap in="SourceGraphic" in2="n" scale="1.3" xChannelSelector="R" yChannelSelector="G"/>
    </filter>
  </defs>`;
  document.body.prepend(svg);
}
