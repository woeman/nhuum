// The window, filmed. A ten-second motion plate made from Will's MASTER window
// painting (Suno Visuals, take "limb tendril", Nov 29): a thin pale tendril
// curls along Orrin's limb and is gone, and the strip light dies for a moment.
// It starts and ends on the painting's own frame.
//
// It is a rare event, not the backdrop. Only on the Terminal, only after the
// player has left the screen alone for a while, at most once every few
// minutes. The live window steps aside under it and comes back after it. Any
// touch ends it at once: it was never there. It never plays with reduced motion,
// on Subdued or Minimal atmosphere, in a puzzle, on a low battery or with
// Save-Data on. The file is fetched only when it is about to play.

const BASE = import.meta.env?.BASE_URL ?? '/';
const SRC = `${BASE}art/window/reel-limb.mp4`;

/** Seconds without a touch before it first plays, and the shortest gap between plays. */
export const REEL_IDLE = 45;
export const REEL_GAP = 360;

export interface ReelGate {
  /** The live window is animating at full atmosphere. */
  animated: boolean;
  full: boolean;
  focus: boolean;
  /** How far the window has stepped back (0 on the Terminal). */
  dim: number;
  lowPower: boolean;
  idleFor: number;
  /** Seconds of window clock now, and when the reel last started (or -Infinity). */
  now: number;
  lastStart: number;
}

/** Whether the reel may start now. */
export function reelMayPlay(g: ReelGate, saveData = false): boolean {
  if (!g.animated || !g.full || g.focus || g.lowPower || saveData) return false;
  if (g.dim > 0.02) return false;
  if (g.idleFor < REEL_IDLE) return false;
  return g.now - g.lastStart >= REEL_GAP;
}

export class WindowReel {
  readonly video: HTMLVideoElement;
  /** Window clock time the last play started. */
  lastStart = -Infinity;
  private playing = false;
  private failed = false;

  constructor(after: HTMLElement) {
    const v = document.createElement('video');
    v.className = 'window-reel';
    v.muted = true;
    v.defaultMuted = true;
    v.playsInline = true;
    v.setAttribute('playsinline', '');
    v.setAttribute('muted', '');
    v.setAttribute('aria-hidden', 'true');
    v.preload = 'none';
    v.disablePictureInPicture = true;
    v.addEventListener('ended', () => this.end());
    v.addEventListener('error', () => {
      this.failed = true;
      this.end(true);
    });
    after.after(v);
    this.video = v;
  }

  get active() {
    return this.playing;
  }

  /** The reel covers the live window completely right now (it can skip drawing). */
  get covering() {
    return this.playing && this.video.classList.contains('window-reel--on') && this.video.currentTime > 2 && this.video.currentTime < this.video.duration - 2.5;
  }

  private saveData() {
    const c = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    return !!c?.saveData;
  }

  step(g: Omit<ReelGate, 'lastStart'>) {
    if (this.failed) return;
    if (this.playing) {
      // The screen changed under it, or the room went quiet: step out.
      if (g.focus || g.dim > 0.02 || !g.animated) this.stop();
      else if (this.video.duration && this.video.currentTime > this.video.duration - 2.2) this.video.classList.remove('window-reel--on');
      return;
    }
    if (reelMayPlay({ ...g, lastStart: this.lastStart }, this.saveData())) this.play(g.now);
  }

  play(now = 0) {
    if (this.failed || this.playing) return;
    this.playing = true;
    this.lastStart = now;
    const v = this.video;
    if (!v.src) v.src = SRC;
    v.currentTime = 0;
    const p = v.play();
    const show = () => requestAnimationFrame(() => v.classList.add('window-reel--on'));
    if (p && typeof p.then === 'function') p.then(show).catch(() => this.end(true));
    else show();
  }

  /** A touch: it was never there. */
  touch() {
    if (this.playing) this.stop();
  }

  private stop() {
    this.video.classList.add('window-reel--quick');
    this.video.classList.remove('window-reel--on');
    window.setTimeout(() => this.end(), 650);
  }

  private end(silent = false) {
    if (!this.playing && !silent) return;
    this.playing = false;
    this.video.classList.remove('window-reel--on');
    window.setTimeout(() => {
      if (this.playing) return;
      this.video.pause();
      this.video.classList.remove('window-reel--quick');
    }, 2200);
  }
}
