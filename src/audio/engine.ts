// Sound for Nhuum. Off until the player switches it on (browsers also require
// a tap before audio can start). Every slot in the asset manifest has a
// synthesised stand-in, so the game sounds complete before any Suno track
// arrives; a delivered file replaces its stand-in with no code change.
//
// Direction: a held breath. Low drones, ventilation, distant metal; a wordless
// choir that slowly comes into tune with itself as Assimilation rises; beating
// dissonance while containment is unstable. No sudden loud events, ever.
//
// Routing: layers → their bus (ambience | music) → master; sfx → sfx bus → master → compressor → out;
// interface sounds (src/audio/kit.ts) → ui bus → master, under their own volume slider.
// Delivered files (the Suno loops and stings) play through the same buses: each
// media element feeds its own gain node, so the sliders, the acceptance's duck
// and the crossfades between screens apply to them too (and iOS, which ignores
// a media element's volume, still mixes them at the right level).

import { assetUrl, audioById } from '../assets/manifest.ts';
import type { Settings, Theme } from '../core/storage.ts';
import { playFinale, type FinaleTheme } from './finale.ts';
import { MIN_GAP, UI_SLOTS, voice, type UiSound } from './kit.ts';
import { heavyKnock, lightTaps } from '../scares/dread.ts';

export type Scene = 'terminal' | 'ritual' | 'archive' | 'silent';
export type Sfx = 'click' | 'place' | 'erase' | 'note' | 'step' | 'invalid' | 'complete' | 'unlock' | 'whisper';

/** A delivered file playing through the graph; `want` is false while it fades out. */
interface FileTrack {
  el: HTMLAudioElement;
  gain: GainNode | null;
  want: boolean;
}

const SCENE_TRACK: Record<Exclude<Scene, 'silent'>, string> = { terminal: 'terminal-ambient', ritual: 'ritual-ambient', archive: 'archive-ambient' };
const SCENE_IDS = new Set(Object.values(SCENE_TRACK));

export class Sound {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private buses!: { ambience: GainNode; music: GainNode; sfx: GainNode; ui: GainNode };
  /** Decoded override files for interface sounds, by slot id (null = could not load). */
  private uiFiles = new Map<string, AudioBuffer | null | 'loading'>();
  private uiLast = new Map<UiSound, number>();
  private uiRecent: number[] = [];
  private layers = new Map<string, { gain: GainNode; stop: () => void }>();
  private containment: { gain: GainNode; stop: () => void } | null = null;
  private score: { gain: GainNode; stop: () => void } | null = null;
  private files = new Map<string, FileTrack>();
  /** Files that would not load (offline before they were ever cached): their synthesised stand-in plays instead. */
  private failed = new Set<string>();
  private scene: Scene = 'silent';
  private severity = 0;
  private stage = 0;
  private settings: Settings['sound'];
  private noise: AudioBuffer | null = null;
  private step = 0;
  private theme: Exclude<Theme, 'auto'> = 'archive';
  private stopFinale?: () => void;
  private hidden = false;

  constructor(settings: Settings['sound']) {
    this.settings = { ...settings };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => this.background(document.hidden));
      // Sound left on from last time: the page loads before any tap, so the browser
      // holds the audio back until one. Start it on the first, whatever it lands on.
      const wake = () => {
        if (this.ctx && this.ctx.state !== 'running' && this.settings.enabled && !this.hidden) this.background(false);
      };
      for (const type of ['pointerup', 'click', 'keydown']) document.addEventListener(type, wake, true);
    }
  }

  /** Silences everything while the app is out of sight; the native wrapper calls this on pause and resume too. */
  background(hidden: boolean) {
    this.hidden = hidden;
    if (hidden) this.stopFinale?.();
    if (!this.ctx) return;
    if (hidden) {
      this.ctx.suspend().catch(() => {});
      this.files.forEach((f) => f.el.pause());
    } else if (this.settings.enabled) {
      this.ctx.resume().catch(() => {});
      this.files.forEach((f) => f.want && f.el.loop && f.el.play().catch(() => {}));
    }
  }

  setTheme(theme: Exclude<Theme, 'auto'>) {
    this.theme = theme;
  }

  get enabled() {
    return this.settings.enabled;
  }

  /** The context and sfx bus for one-off synthesised sounds (static clips), or null when sound is off. Call from a user gesture. */
  sfxOut(): { ctx: AudioContext; out: AudioNode } | null {
    if (!this.settings.enabled || !this.ensure() || !this.ctx) return null;
    this.ctx.resume().catch(() => {});
    return { ctx: this.ctx, out: this.buses.sfx };
  }

  /** Must be called from a user gesture the first time. */
  private ensure(): boolean {
    if (this.ctx) return true;
    try {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
    } catch {
      return false;
    }
    const c = this.ctx;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 3;
    this.master = c.createGain();
    this.master.connect(comp).connect(c.destination);
    this.buses = { ambience: c.createGain(), music: c.createGain(), sfx: c.createGain(), ui: c.createGain() };
    Object.values(this.buses).forEach((b) => b.connect(this.master));
    // Brown noise, reused by every noise source.
    const len = c.sampleRate * 4;
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      d[i] = last * 3.5;
    }
    this.applyVolumes();
    return true;
  }

  configure(s: Settings['sound']) {
    const was = this.settings.enabled;
    this.settings = { ...s };
    if (!s.enabled) {
      this.stopFinale?.();
      this.ctx?.suspend().catch(() => {});
      this.files.forEach((f) => f.el.pause());
      return;
    }
    if (!this.ensure()) return;
    this.ctx!.resume().catch(() => {});
    this.applyVolumes();
    if (!was) {
      const sc = this.scene;
      this.scene = 'silent';
      this.setScene(sc === 'silent' ? 'terminal' : sc);
    }
  }

  private applyVolumes() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const s = this.settings;
    this.master.gain.setTargetAtTime(s.master * 0.9, t, 0.1);
    this.buses.ambience.gain.setTargetAtTime(s.ambience, t, 0.1);
    this.buses.music.gain.setTargetAtTime(s.music, t, 0.1);
    this.buses.sfx.gain.setTargetAtTime(s.sfx, t, 0.05);
    this.buses.ui.gain.setTargetAtTime(s.ui, t, 0.05);
    // Unrouted elements (no Web Audio graph for media) follow the sliders by volume.
    this.files.forEach((f, id) => !f.gain && (f.el.volume = this.fileVolume(id)));
  }

  /** The URL of a delivered file, unless it already failed to load this session. */
  private fileUrl(id: string): string | null {
    return this.failed.has(id) ? null : assetUrl(audioById(id));
  }

  /**
   * A delivered file wired into its bus, silent until faded in. If the element
   * cannot be routed it plays on its own at the computed volume.
   */
  private openFile(id: string, url: string, loop: boolean, onFail?: () => void): FileTrack {
    const c = this.ctx!;
    const el = new Audio(url);
    el.loop = loop;
    el.preload = 'auto';
    const kind = audioById(id)?.kind;
    const bus = kind === 'sfx' ? this.buses.sfx : kind === 'music' ? this.buses.music : this.buses.ambience;
    let gain: GainNode | null = c.createGain();
    gain.gain.value = 0;
    try {
      c.createMediaElementSource(el).connect(gain).connect(bus);
    } catch {
      gain = null;
      el.volume = this.fileVolume(id);
    }
    const track: FileTrack = { el, gain, want: true };
    el.addEventListener('error', () => {
      this.failed.add(id);
      if (this.files.get(id) === track) this.files.delete(id);
      gain?.disconnect();
      onFail?.();
    });
    return track;
  }

  /** Fade a file to `level` (0 to 1, times its manifest gain), playing it if that is above zero. */
  private fadeFile(id: string, f: FileTrack, level: number, tau = 0.8) {
    const g = (audioById(id)?.gain ?? 1) * level;
    f.want = level > 0;
    if (f.gain && this.ctx) {
      const t = this.ctx.currentTime;
      f.gain.gain.cancelScheduledValues(t);
      f.gain.gain.setTargetAtTime(g, t, tau);
    } else f.el.volume = Math.max(0, Math.min(1, this.fileVolume(id) * level));
    if (f.want) f.el.play().catch(() => {});
    else window.setTimeout(() => !f.want && f.el.pause(), f.gain ? tau * 5000 : 0);
  }

  private fileVolume(id: string) {
    const a = audioById(id);
    const s = this.settings;
    const bus = a?.kind === 'sfx' ? s.sfx : a?.kind === 'music' ? s.music : s.ambience;
    return Math.max(0, Math.min(1, s.master * bus * (a?.gain ?? 1)));
  }

  setAtmosphere(severity: number, stage: number) {
    this.severity = severity;
    this.stage = stage;
    if (!this.ctx || !this.settings.enabled) return;
    this.updateContainment();
  }

  setScene(scene: Scene) {
    if (scene === this.scene) return;
    this.stopFinale?.();
    this.scene = scene;
    if (!this.settings.enabled || !this.ensure()) return;
    const want = scene === 'silent' ? null : SCENE_TRACK[scene];
    for (const [id, layer] of this.layers) if (id !== want) this.fadeOut(id, layer);
    for (const [id, f] of this.files) if (id !== want && SCENE_IDS.has(id)) this.fadeFile(id, f, 0, 0.6);
    if (want && !this.layers.has(want) && !this.files.has(want)) this.startTrack(want);
    else if (want && this.files.has(want)) this.fadeFile(want, this.files.get(want)!, 1);
    this.updateScore();
    this.updateContainment();
  }

  private fadeOut(id: string, layer: { gain: GainNode; stop: () => void }) {
    const t = this.ctx!.currentTime;
    layer.gain.gain.cancelScheduledValues(t);
    layer.gain.gain.setTargetAtTime(0, t, 1.2);
    setTimeout(() => layer.stop(), 6000);
    this.layers.delete(id);
  }

  private startTrack(id: string) {
    const asset = audioById(id);
    const url = this.fileUrl(id);
    if (url) {
      const f = this.openFile(id, url, !!asset?.loop, () => {
        // Offline before this loop was ever cached: the stand-in takes over.
        if (this.scene !== 'silent' && SCENE_TRACK[this.scene] === id && !this.layers.has(id)) this.startTrack(id);
        this.updateScore();
      });
      this.files.set(id, f);
      this.fadeFile(id, f, 1, 1.2);
      return;
    }
    const bus = asset?.kind === 'music' ? this.buses.music : this.buses.ambience;
    const layer = id === 'ritual-ambient' ? this.synthRitual(bus) : id === 'archive-ambient' ? this.synthArchive(bus) : this.synthTerminal(bus);
    this.layers.set(id, layer);
  }

  // ------------------------------------------------------------------ synthesised stand-ins

  private noiseSource(): AudioBufferSourceNode {
    const src = this.ctx!.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    return src;
  }

  private lfo(freq: number, depth: number, target: AudioParam): OscillatorNode {
    const c = this.ctx!;
    const o = c.createOscillator();
    o.frequency.value = freq;
    const g = c.createGain();
    g.gain.value = depth;
    o.connect(g).connect(target);
    o.start();
    return o;
  }

  private layer(bus: GainNode, build: (out: GainNode, nodes: AudioScheduledSourceNode[], timers: number[]) => void, level: number) {
    const c = this.ctx!;
    const gain = c.createGain();
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(level, c.currentTime, 2.5);
    gain.connect(bus);
    const nodes: AudioScheduledSourceNode[] = [];
    const timers: number[] = [];
    build(gain, nodes, timers);
    return {
      gain,
      stop: () => {
        nodes.forEach((n) => {
          try {
            n.stop();
          } catch {
            /* already stopped */
          }
        });
        timers.forEach((t) => clearInterval(t));
        gain.disconnect();
      },
    };
  }

  /** Terminal: sub drone a hair flat of A, ventilation, distant metal settling. */
  private synthTerminal(bus: GainNode) {
    return this.layer(
      bus,
      (out, nodes, timers) => {
        const c = this.ctx!;
        const lp = c.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 180;
        lp.Q.value = 0.7;
        lp.connect(out);
        nodes.push(this.lfo(0.031, 60, lp.frequency));
        for (const [f, g] of [[54.6, 0.32], [55.3, 0.28], [82.0, 0.12], [109.1, 0.06]] as const) {
          const o = c.createOscillator();
          o.type = 'sawtooth';
          o.frequency.value = f;
          const og = c.createGain();
          og.gain.value = g;
          o.connect(og).connect(lp);
          o.start();
          nodes.push(o);
        }
        const vent = this.noiseSource();
        const bp = c.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 420;
        bp.Q.value = 0.6;
        const vg = c.createGain();
        vg.gain.value = 0.22;
        vent.connect(bp).connect(vg).connect(out);
        vent.start();
        nodes.push(vent, this.lfo(0.07, 0.08, vg.gain), this.lfo(0.013, 140, bp.frequency));
        timers.push(window.setInterval(() => Math.random() < 0.35 && this.groan(out), 9000));
        // An analog pad under it all: detuned saws in a slow-opening filter, the way 1980s film scores breathe.
        const pf = c.createBiquadFilter();
        pf.type = 'lowpass';
        pf.frequency.value = 520;
        pf.Q.value = 3;
        const pg = c.createGain();
        pg.gain.value = 0.05;
        pf.connect(pg).connect(out);
        nodes.push(this.lfo(0.021, 380, pf.frequency), this.lfo(0.009, 0.035, pg.gain));
        for (const f of [110, 110.6, 164.8, 130.4, 196.3]) {
          const o = c.createOscillator();
          o.type = 'sawtooth';
          o.frequency.value = f;
          o.connect(pf);
          o.start();
          nodes.push(o);
        }
        // The long-range scope pings once a sweep or two; the console chatters to itself now and then.
        timers.push(window.setInterval(() => Math.random() < 0.5 && this.ping(out), 6000));
        timers.push(window.setInterval(() => Math.random() < 0.3 && this.chatter(out), 7000));
      },
      0.55,
    );
  }

  /** Ritual: a quiet wordless "oo" choir on a cluster that drifts into tune as Assimilation rises. */
  private synthRitual(bus: GainNode) {
    return this.layer(
      bus,
      (out, nodes, timers) => {
        const c = this.ctx!;
        const f1 = c.createBiquadFilter();
        f1.type = 'bandpass';
        f1.frequency.value = 320;
        f1.Q.value = 4;
        const f2 = c.createBiquadFilter();
        f2.type = 'bandpass';
        f2.frequency.value = 800;
        f2.Q.value = 6;
        const fg = c.createGain();
        fg.gain.value = 0.5;
        f1.connect(out);
        f2.connect(fg).connect(out);
        const roots = [146.83, 174.61, 207.65, 220];
        const voices = roots.map((f, k) => {
          const o = c.createOscillator();
          o.type = 'sawtooth';
          o.frequency.value = f;
          // Detune shrinks with stage: the choir synchronises.
          o.detune.value = (k % 2 ? 1 : -1) * Math.max(2, 18 - this.stage * 3);
          const g = c.createGain();
          g.gain.value = 0.05;
          o.connect(g);
          g.connect(f1);
          g.connect(f2);
          o.start();
          nodes.push(o, this.lfo(0.05 + k * 0.013, 0.025, g.gain));
          return o;
        });
        // The pulse: a soft low knock every seven seconds, irregular by a few hundred ms.
        timers.push(
          window.setInterval(() => {
            if (Math.random() < 0.8) this.knock(out, 0.12);
            const chords = [
              [146.83, 174.61, 207.65, 220],
              [138.59, 174.61, 196, 233.08],
              [146.83, 185, 207.65, 246.94],
            ];
            const ch = chords[Math.floor(Math.random() * chords.length)];
            voices.forEach((v, k) => v.frequency.setTargetAtTime(ch[k], c.currentTime, 3));
          }, 7000),
        );
      },
      0.5,
    );
  }

  /** Archive: low strings, slowly unfolding. */
  private synthArchive(bus: GainNode) {
    return this.layer(
      bus,
      (out, nodes) => {
        const c = this.ctx!;
        const lp = c.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 700;
        lp.connect(out);
        for (const [f, g] of [[73.42, 0.12], [110, 0.08], [174.61, 0.05], [220.5, 0.03]] as const) {
          const o = c.createOscillator();
          o.type = 'sawtooth';
          o.frequency.value = f;
          const og = c.createGain();
          og.gain.value = g;
          o.connect(og).connect(lp);
          o.start();
          nodes.push(o, this.lfo(0.04 + f / 4000, g * 0.5, og.gain));
        }
        nodes.push(this.lfo(0.02, 300, lp.frequency));
      },
      0.45,
    );
  }

  /**
   * The score: one long piece under every screen, quieter during puzzles. Until
   * Will's Suno track arrives at the 'score' slot it is synthesised here: a slow
   * 1980s film-score pad heard from a long way off, through worn tape.
   */
  private updateScore() {
    if (!this.ctx) return;
    // Under a delivered Suno loop the interim score stays silent (Will, Nov 29): the loops stand alone.
    // It still plays on a screen whose loop is synthesised, or failed to load.
    const sceneFile = this.scene !== 'silent' && !!this.fileUrl(SCENE_TRACK[this.scene]);
    const level = sceneFile ? 0 : { terminal: 1, archive: 0.8, ritual: 0.42, silent: 0 }[this.scene];
    const id = 'score';
    const url = this.fileUrl(id);
    if (url) {
      let f = this.files.get(id);
      if (!f && level) {
        f = this.openFile(id, url, true, () => this.updateScore());
        this.files.set(id, f);
      }
      if (f) this.fadeFile(id, f, level, 1.5);
      return;
    }
    if (!level) {
      if (this.score) {
        const sc = this.score;
        sc.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 1.5);
        setTimeout(() => sc.stop(), 7000);
        this.score = null;
      }
      return;
    }
    if (!this.score) this.score = this.synthScore(this.buses.music);
    this.score.gain.gain.setTargetAtTime(0.5 * level, this.ctx.currentTime, 2.5);
  }

  private synthScore(bus: GainNode) {
    return this.layer(
      bus,
      (out, nodes, timers) => {
        const c = this.ctx!;
        // Distance: everything passes through a dark filter and a long, soft echo.
        const far = c.createBiquadFilter();
        far.type = 'lowpass';
        far.frequency.value = 2200;
        far.Q.value = 0.4;
        far.connect(out);
        const echo = c.createDelay(2);
        echo.delayTime.value = 0.62;
        const fb = c.createGain();
        fb.gain.value = 0.5;
        const echoTone = c.createBiquadFilter();
        echoTone.type = 'lowpass';
        echoTone.frequency.value = 1400;
        echo.connect(echoTone).connect(fb).connect(echo);
        echoTone.connect(far);
        // Worn tape: a slow wow and a quick flutter bend every voice together.
        const wow = c.createGain();
        wow.gain.value = 1;
        for (const [f, depth] of [[0.31, 7], [6.3, 2.2]] as const) {
          const o = c.createOscillator();
          o.frequency.value = f;
          const g = c.createGain();
          g.gain.value = depth;
          o.connect(g).connect(wow);
          o.start();
          nodes.push(o);
        }
        // Hiss.
        const white = c.createBuffer(1, c.sampleRate * 3, c.sampleRate);
        const wd = white.getChannelData(0);
        for (let i = 0; i < wd.length; i++) wd[i] = Math.random() * 2 - 1;
        const hiss = c.createBufferSource();
        hiss.buffer = white;
        hiss.loop = true;
        const hp = c.createBiquadFilter();
        hp.type = 'bandpass';
        hp.frequency.value = 5200;
        hp.Q.value = 0.5;
        const hg = c.createGain();
        hg.gain.value = 0.012;
        hiss.connect(hp).connect(hg).connect(out);
        hiss.start();
        nodes.push(hiss, this.lfo(0.05, 0.004, hg.gain));
        // A low drone on D, never quite steady.
        for (const [f, g] of [[36.7, 0.16], [73.4, 0.07], [73.9, 0.05]] as const) {
          const o = c.createOscillator();
          o.type = 'sine';
          o.frequency.value = f;
          wow.connect(o.detune);
          const og = c.createGain();
          og.gain.value = g;
          o.connect(og).connect(far);
          o.start();
          nodes.push(o);
        }
        // Slow chords: each swells over seconds and fades into the next. D minor, never resolving.
        const CHORDS = [
          [146.8, 174.6, 220.0, 329.6],
          [116.5, 174.6, 233.1, 293.7],
          [130.8, 155.6, 196.0, 311.1],
          [110.0, 164.8, 207.7, 277.2],
        ];
        let k = 0;
        const chord = () => {
          const t = c.currentTime;
          const lp = c.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.setValueAtTime(380, t);
          lp.frequency.linearRampToValueAtTime(900, t + 8);
          lp.frequency.linearRampToValueAtTime(420, t + 20);
          const g = c.createGain();
          g.gain.setValueAtTime(0, t);
          g.gain.linearRampToValueAtTime(0.05, t + 6);
          g.gain.setValueAtTime(0.05, t + 12);
          g.gain.linearRampToValueAtTime(0, t + 21);
          lp.connect(g);
          g.connect(far);
          g.connect(echo);
          for (const f of CHORDS[k % CHORDS.length]) {
            for (const d of [-7, 6]) {
              const o = c.createOscillator();
              o.type = 'sawtooth';
              o.frequency.value = f;
              o.detune.value = d;
              wow.connect(o.detune);
              o.connect(lp);
              o.start(t);
              o.stop(t + 22);
            }
          }
          k++;
        };
        chord();
        timers.push(window.setInterval(chord, 14000));
        // Far-off tones: a single high note now and then, mostly heard as its echo.
        const NOTES = [587.3, 698.5, 880, 932.3, 1174.7, 1396.9];
        const bell = () => {
          if (Math.random() < 0.45) return;
          const t = c.currentTime;
          const o = c.createOscillator();
          o.type = 'triangle';
          o.frequency.value = NOTES[Math.floor(Math.random() * NOTES.length)];
          wow.connect(o.detune);
          const g = c.createGain();
          g.gain.setValueAtTime(0, t);
          g.gain.linearRampToValueAtTime(0.018, t + 0.4);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 4.5);
          o.connect(g);
          g.connect(echo);
          g.connect(far);
          o.start(t);
          o.stop(t + 5);
        };
        timers.push(window.setInterval(bell, 5200));
      },
      0,
    );
  }

  private updateContainment() {
    if (!this.ctx) return;
    const want = this.severity > 0 && this.scene !== 'silent';
    const id = 'containment-ambient';
    const asset = audioById(id);
    const url = this.fileUrl(id);
    if (url) {
      let f = this.files.get(id);
      if (want && !f) {
        f = this.openFile(id, url, !!asset?.loop, () => this.updateContainment());
        this.files.set(id, f);
      }
      if (f) this.fadeFile(id, f, want ? 0.4 + this.severity * 0.6 : 0, 1.5);
      return;
    }
    if (want && !this.containment) {
      this.containment = this.layer(
        this.buses.ambience,
        (out, nodes, timers) => {
          const c = this.ctx!;
          // Two tones a tritone apart, each beating against a twin.
          for (const f of [77.78, 78.9, 110, 111.3]) {
            const o = c.createOscillator();
            o.type = 'triangle';
            o.frequency.value = f;
            const g = c.createGain();
            g.gain.value = 0.09;
            o.connect(g).connect(out);
            o.start();
            nodes.push(o);
          }
          timers.push(window.setInterval(() => Math.random() < 0.5 && this.whisper(out), 11000));
        },
        0,
      );
    }
    if (this.containment) {
      const t = this.ctx.currentTime;
      this.containment.gain.gain.setTargetAtTime(want ? 0.25 + this.severity * 0.5 : 0, t, 3);
    }
  }

  private groan(out: AudioNode) {
    const c = this.ctx!;
    const t = c.currentTime;
    const o = c.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(70 + Math.random() * 40, t);
    o.frequency.exponentialRampToValueAtTime(30 + Math.random() * 10, t + 4);
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 240 + Math.random() * 200;
    f.Q.value = 12;
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.16, t + 1.5);
    g.gain.linearRampToValueAtTime(0, t + 4.5);
    o.connect(f).connect(g).connect(out);
    o.start(t);
    o.stop(t + 5);
  }

  /** Sonar-style ping with a short echo. */
  private ping(out: AudioNode) {
    const c = this.ctx!;
    const t = c.currentTime;
    for (const [at, lv] of [[0, 0.035], [0.32, 0.012], [0.64, 0.005]] as const) {
      const o = c.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(1180, t + at);
      o.frequency.exponentialRampToValueAtTime(1120, t + at + 0.9);
      const g = c.createGain();
      g.gain.setValueAtTime(0, t + at);
      g.gain.linearRampToValueAtTime(lv, t + at + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + at + 0.9);
      o.connect(g).connect(out);
      o.start(t + at);
      o.stop(t + at + 1);
    }
  }

  /** A burst of quiet square-wave data blips, as the console talks to itself. */
  private chatter(out: AudioNode) {
    const c = this.ctx!;
    const t = c.currentTime;
    const n = 3 + Math.floor(Math.random() * 6);
    for (let k = 0; k < n; k++) {
      const at = t + k * (0.07 + Math.random() * 0.06);
      const o = c.createOscillator();
      o.type = 'square';
      o.frequency.value = [880, 1320, 1760, 660, 1174][Math.floor(Math.random() * 5)];
      const g = c.createGain();
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(0.008, at + 0.004);
      g.gain.linearRampToValueAtTime(0, at + 0.05);
      o.connect(g).connect(out);
      o.start(at);
      o.stop(at + 0.06);
    }
  }

  private knock(out: AudioNode, level: number) {
    const c = this.ctx!;
    const t = c.currentTime + Math.random() * 0.3;
    const o = c.createOscillator();
    o.frequency.setValueAtTime(62, t);
    o.frequency.exponentialRampToValueAtTime(38, t + 0.5);
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + 1);
  }

  private whisper(out: AudioNode) {
    const c = this.ctx!;
    const t = c.currentTime;
    const src = this.noiseSource();
    const hp = c.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.value = 2400 + Math.random() * 1600;
    hp.Q.value = 3;
    const pan = c.createStereoPanner();
    pan.pan.value = Math.random() * 2 - 1;
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    const dur = 1.2 + Math.random() * 1.5;
    // Syllable-like flutter.
    for (let k = 0; k < 6; k++) g.gain.linearRampToValueAtTime(k % 2 ? 0.02 : 0.11, t + (dur * (k + 1)) / 7);
    g.gain.linearRampToValueAtTime(0, t + dur);
    src.connect(hp).connect(pan).connect(g).connect(out);
    src.start(t);
    src.stop(t + dur + 0.1);
  }

  /** The four visual finales have a gentler response than the Terminal's groan. */
  finale(theme: FinaleTheme, kind: number, seed: number, durationMs: number): () => void {
    this.stopFinale?.();
    this.step = 0;
    if (this.hidden || !this.settings.enabled || !this.settings.master || !this.settings.sfx ||
        !this.ensure() || !this.ctx || this.ctx.state !== 'running') return () => {};
    const stop = playFinale(this.ctx, this.buses.sfx, theme, kind, seed, durationMs);
    const release = () => {
      stop();
      if (this.stopFinale === release) this.stopFinale = undefined;
    };
    this.stopFinale = release;
    return release;
  }

  // ------------------------------------------------------------------ the acceptance

  /**
   * The groan under the acceptance sequence (src/fx/acceptance.ts): a huge,
   * low, organic sound that sags in pitch like stretched tape, with a rattle
   * in its throat and a long dark tail. Deeper layers are lower and longer.
   * Music and ambience duck under it. A delivered `acceptance-groan` file
   * replaces the synthesis.
   */
  accept(depth = 1, length: 'full' | 'short' = 'full') {
    if (!this.settings.enabled || !this.ensure() || !this.ctx || this.ctx.state !== 'running') return;
    const c = this.ctx;
    const t = c.currentTime;
    const heavy = Math.max(0, Math.min(2, depth - 1));
    const dur = length === 'full' ? 5.2 + heavy * 1.4 : 2.6;
    // Duck everything else, then let it back.
    for (const bus of [this.buses.music, this.buses.ambience]) {
      const g = bus.gain;
      const was = g.value;
      g.cancelScheduledValues(t);
      g.setValueAtTime(was, t);
      g.linearRampToValueAtTime(was * 0.12, t + 0.6);
      g.setValueAtTime(was * 0.12, t + dur - 1.2);
      g.linearRampToValueAtTime(was, t + dur + 1.5);
    }
    const url = this.fileUrl('acceptance-groan');
    if (url) {
      this.oneShot('acceptance-groan', url, 1 - heavy * 0.08);
      return;
    }
    const out = c.createGain();
    out.gain.value = length === 'full' ? 1 : 0.7;
    // A long dark tail: a feedback echo through a low filter.
    const delay = c.createDelay(2);
    delay.delayTime.value = 0.37 + heavy * 0.08;
    const fb = c.createGain();
    fb.gain.value = 0.5;
    const tailLp = c.createBiquadFilter();
    tailLp.type = 'lowpass';
    tailLp.frequency.value = 320;
    out.connect(this.buses.sfx);
    out.connect(delay);
    delay.connect(tailLp).connect(fb).connect(delay);
    tailLp.connect(this.buses.sfx);
    const base = 41 / (1 + 0.14 * heavy);
    const env = (g: GainNode, peak: number, attack: number) => {
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + attack);
      g.gain.setValueAtTime(peak, t + dur * 0.55);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    };
    // The body: a sine sub and a filtered saw, sagging a third down over the sound.
    const sag = (o: OscillatorNode) => {
      o.detune.setValueAtTime(60, t);
      o.detune.linearRampToValueAtTime(-380 - heavy * 120, t + dur);
    };
    const sub = c.createOscillator();
    sub.type = 'sine';
    sub.frequency.value = base;
    sag(sub);
    const subG = c.createGain();
    env(subG, 0.5, 0.5);
    sub.connect(subG).connect(out);
    const saw = c.createOscillator();
    saw.type = 'sawtooth';
    saw.frequency.value = base * 1.003;
    sag(saw);
    const sawLp = c.createBiquadFilter();
    sawLp.type = 'lowpass';
    sawLp.Q.value = 7;
    sawLp.frequency.setValueAtTime(90, t);
    sawLp.frequency.linearRampToValueAtTime(260, t + dur * 0.35);
    sawLp.frequency.linearRampToValueAtTime(70, t + dur);
    const sawG = c.createGain();
    env(sawG, 0.22, 0.8);
    // A soft clip makes it sound like a throat rather than a speaker.
    const shaper = c.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < curve.length; i++) {
      const x = (i / (curve.length - 1)) * 2 - 1;
      curve[i] = Math.tanh(x * 2.6);
    }
    shaper.curve = curve;
    saw.connect(sawLp).connect(shaper).connect(sawG).connect(out);
    // The rattle: noise through two low formants, pulsed at a slow, uneven rate.
    const noise = c.createBufferSource();
    const buf = c.createBuffer(1, Math.ceil(c.sampleRate * (dur + 0.2)), c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    noise.buffer = buf;
    const rattleG = c.createGain();
    env(rattleG, 0.12 + heavy * 0.03, 1.1);
    const am = c.createGain();
    am.gain.value = 0.5;
    const lfo = c.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(8.5, t);
    lfo.frequency.linearRampToValueAtTime(5.5 - heavy, t + dur);
    const lfoDepth = c.createGain();
    lfoDepth.gain.value = 0.5;
    lfo.connect(lfoDepth).connect(am.gain);
    for (const [f, q] of [[95, 5], [210, 6]] as const) {
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(f, t);
      bp.frequency.linearRampToValueAtTime(f * 0.78, t + dur);
      bp.Q.value = q;
      noise.connect(bp).connect(am);
    }
    am.connect(rattleG).connect(out);
    for (const n of [sub, saw, noise, lfo]) {
      n.start(t);
      n.stop(t + dur + 0.1);
    }
    // Disconnect the echo loop once it has died away.
    window.setTimeout(() => {
      try {
        out.disconnect();
        delay.disconnect();
        tailLp.disconnect();
        fb.disconnect();
      } catch {
        /* already gone */
      }
    }, (dur + 6) * 1000);
  }

  // ------------------------------------------------------------------ rare events (docs/SCARES.md)

  /**
   * Every loop falls away, the room is empty for seven seconds, there is one
   * heavy knock, and the sound comes back slowly. Returns a cancel function,
   * or null if nothing can be heard right now.
   */
  silence(onKnock?: () => void): (() => void) | null {
    const s = this.settings;
    if (!this.audible() || !s.sfx || !(s.ambience || s.music)) return null;
    const c = this.ctx!;
    const t = c.currentTime;
    const knock = t + 9;
    const loops = [[this.buses.music, s.music], [this.buses.ambience, s.ambience]] as const;
    for (const [bus, level] of loops) {
      bus.gain.cancelScheduledValues(t);
      bus.gain.setValueAtTime(bus.gain.value, t);
      bus.gain.linearRampToValueAtTime(0, t + 2);
      bus.gain.setValueAtTime(0, knock + 3.5);
      bus.gain.linearRampToValueAtTime(level, knock + 11);
    }
    const out = c.createGain();
    out.connect(this.buses.sfx);
    heavyKnock(c, out, knock);
    const felt = window.setTimeout(() => onKnock?.(), 9000);
    const over = window.setTimeout(() => out.disconnect(), 21_000);
    return () => {
      clearTimeout(felt);
      clearTimeout(over);
      out.disconnect();
      if (c.currentTime < knock + 11) {
        for (const [bus] of loops) bus.gain.cancelScheduledValues(c.currentTime);
        this.applyVolumes();
      }
    };
  }

  /** That many light taps through the grille, off to one side. Returns a cancel function, or null if nothing can be heard. */
  taps(count: number): (() => void) | null {
    if (!this.audible() || !this.settings.sfx) return null;
    const c = this.ctx!;
    const wall = c.createBiquadFilter();
    wall.type = 'lowpass';
    wall.frequency.value = 1600;
    const pan = c.createStereoPanner();
    pan.pan.value = -0.45;
    wall.connect(pan).connect(this.buses.sfx);
    const length = lightTaps(c, wall, c.currentTime + 0.05, count);
    const over = window.setTimeout(() => pan.disconnect(), (length + 0.5) * 1000);
    return () => {
      clearTimeout(over);
      pan.disconnect();
    };
  }

  private audible(): boolean {
    return !this.hidden && this.settings.enabled && !!this.settings.master && this.ensure() && this.ctx?.state === 'running';
  }

  // ------------------------------------------------------------------ effects

  /**
   * One interface sound from the kit (src/audio/kit.ts), or its delivered file.
   * Respects the Sound switch and the Interface slider; repeats closer than the
   * voice's minimum gap are dropped, and a burst of rapid input is gently
   * turned down so a long session never wears on the ear.
   */
  ui(kind: UiSound) {
    if (this.hidden || !this.settings.enabled || !this.settings.ui || !this.ensure() || !this.ctx || this.ctx.state !== 'running') return;
    const c = this.ctx;
    const t = c.currentTime;
    if (t - (this.uiLast.get(kind) ?? -1) < MIN_GAP[kind]) return;
    this.uiLast.set(kind, t);
    this.uiRecent = this.uiRecent.filter((x) => t - x < 2);
    this.uiRecent.push(t);
    const fatigue = Math.max(0.6, 1 - Math.max(0, this.uiRecent.length - 4) * 0.05);
    const out = c.createGain();
    out.gain.value = fatigue;
    out.connect(this.buses.ui);
    const slot = UI_SLOTS[kind];
    const file = this.uiFile(slot);
    let len: number;
    if (file) {
      const src = c.createBufferSource();
      src.buffer = file;
      src.playbackRate.value = 1 + (Math.random() * 2 - 1) * 0.025;
      const g = c.createGain();
      g.gain.value = audioById(slot)?.gain ?? 1;
      src.connect(g).connect(out);
      src.start(t);
      len = file.duration;
    } else {
      len = voice(c, out, kind, t, { theme: this.theme, step: kind === 'step' ? this.step++ : undefined });
    }
    window.setTimeout(() => out.disconnect(), (len + 0.5) * 1000);
  }

  /** A delivered override, decoded once; null (use the synthesis) until it is ready or if there is none. */
  private uiFile(id: string): AudioBuffer | null {
    const have = this.uiFiles.get(id);
    if (have !== undefined) return have === 'loading' ? null : have;
    const url = assetUrl(audioById(id));
    if (!url || !this.ctx) {
      this.uiFiles.set(id, null);
      return null;
    }
    this.uiFiles.set(id, 'loading');
    const c = this.ctx;
    fetch(url)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((b) => c.decodeAudioData(b))
      .then((buf) => this.uiFiles.set(id, buf))
      .catch(() => this.uiFiles.set(id, null));
    return null;
  }

  /** A delivered sting, once, through its bus; released when it ends. */
  private oneShot(id: string, url: string, rate = 1) {
    const f = this.openFile(id, url, false);
    f.el.playbackRate = rate;
    if (f.gain) f.gain.gain.value = audioById(id)?.gain ?? 1;
    f.el.addEventListener('ended', () => f.gain?.disconnect(), { once: true });
    f.el.play().catch(() => {});
  }

  play(kind: Sfx) {
    const KIT: Partial<Record<Sfx, UiSound>> = { click: 'tick', place: 'place', note: 'note', erase: 'erase', step: 'step', invalid: 'refused' };
    const k = KIT[kind];
    if (this.hidden) return;
    if (k) return this.ui(k);
    if (!this.settings.enabled || !this.ensure() || !this.ctx || this.ctx.state !== 'running') return;
    const fileId = kind === 'complete' ? 'tribute-complete' : null;
    const url = fileId ? this.fileUrl(fileId) : null;
    if (url && fileId) {
      this.oneShot(fileId, url);
      return;
    }
    const c = this.ctx;
    const t = c.currentTime;
    const out = this.buses.sfx;
    const tone = (freq: number, dur: number, level: number, type: OscillatorType = 'sine', at = t) => {
      const o = c.createOscillator();
      o.type = type;
      o.frequency.value = freq;
      const g = c.createGain();
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(level, at + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      o.connect(g).connect(out);
      o.start(at);
      o.stop(at + dur + 0.05);
      return o;
    };
    switch (kind) {
      case 'complete': {
        this.step = 0;
        [146.83, 220, 293.66, 349.23, 440].forEach((f, k) => {
          const o = c.createOscillator();
          o.type = 'sawtooth';
          o.frequency.value = f;
          const bp = c.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.value = 500;
          bp.Q.value = 2;
          const g = c.createGain();
          g.gain.setValueAtTime(0, t);
          g.gain.linearRampToValueAtTime(0.06, t + 1.2 + k * 0.15);
          g.gain.linearRampToValueAtTime(0, t + 5);
          o.connect(bp).connect(g).connect(out);
          o.start(t);
          o.stop(t + 5.2);
        });
        tone(73.42, 4, 0.12, 'sine', t + 0.1);
        break;
      }
      case 'unlock':
        tone(98, 5, 0.12);
        tone(196.7, 4, 0.05);
        tone(293.1, 3, 0.03);
        break;
      case 'whisper':
        this.whisper(out);
        break;
    }
  }
}
