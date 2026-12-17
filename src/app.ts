// The app shell: owns the save, derives covenant and progression state, routes
// between screens and handles puzzle sessions and completions.

import { loadSolutions, solutionsReady } from './puzzles/banks.ts';
import { Sound } from './audio/engine.ts';
import { evaluate, requestPlan, type CovenantState, type Plan } from './core/covenant.ts';
import { dailyPick } from './core/daily.ts';
import { computeProgress, LORE, LORE_PER_DAY, updateUnlocks, type LoreRecord, type Progress } from './core/progression.ts';
import { LOGS } from './content/archive/index.ts';

const LORE_IDS = new Set(LORE.map((r) => r.id));
import { loadSave, writeSave, type CompletionRecord, type Save, type Settings, type Theme } from './core/storage.ts';

/** The browser bar colour for each look. */
const THEME_COLOR: Record<Exclude<Theme, 'auto'>, string> = { ink: '#f4e5ca', archive: '#0c0c0c', swiss: '#f6f6f1', glass: '#04232b', terminal: '#0b0c0e' };
import { dateKey, deviceTimeZone, startOfDay, systemClock, zoned, type Clock } from './core/time.ts';
import { Atmosphere } from './fx/atmosphere.ts';
import { setMadness } from './fx/mad.ts';
import { RITUALS, SEAL_POOL, isLab, ritualById } from './puzzles/registry.ts';
import { allSealed, sealLineup, sealsFor, type Seal } from './core/seals.ts';
import type { PuzzleBase, Ritual } from './puzzles/types.ts';
import { puzzleKey, variantOf } from './puzzles/types.ts';
import { archiveScreen } from './screens/archive.ts';
import { logScreen } from './screens/log.ts';
import { playScreen } from './screens/play.ts';
import { ritualsScreen } from './screens/rituals.ts';
import { settingsScreen } from './screens/settings.ts';
import { terminalScreen } from './screens/terminal.ts';
import { ICONS } from './ui/art.ts';
import { clear, h } from './ui/dom.ts';
import { closeReel } from './fx/rite-reel.ts';
import { closeSheets, toast } from './ui/sheet.ts';

/** Everything that unseals over time: archive records, then the terminal's own logs. */
const RELEASE_POOL: readonly LoreRecord[] = [...LORE, ...(LOGS as unknown as LoreRecord[])];

export type Route =
  | { name: 'terminal' }
  | { name: 'rituals'; ritual?: string }
  /** depth: how far down a descent this layer is (2 or more; see core/descent.ts). t: the Conduit board's symmetry. */
  | { name: 'play'; ritual: string; puzzle: string; daily?: boolean; depth?: number; t?: number }
  | { name: 'archive'; record?: string }
  | { name: 'log' }
  | { name: 'settings' };

export interface Daily {
  key: string;
  ritual: Ritual<any, any>;
  puzzle: PuzzleBase;
  standIn: boolean;
  solved: boolean;
}

export interface CompletionResult {
  record: CompletionRecord;
  allocation: 'current' | 'catch-up' | 'extra' | 'practice';
  unlocked: string[];
  before: { clearance: number; stage: number; rank: number };
}

const HAUNT = (() => {
  if (typeof location === 'undefined') return null;
  const v = new URLSearchParams(location.search).get('haunt');
  if (v === null) return null;
  const [st, sev] = v.split(',').map(Number);
  return { stage: Math.max(0, Math.min(5, st || 0)), severity: Math.max(0, Math.min(1, sev || 0)) };
})();

export class App {
  readonly root: HTMLElement;
  readonly clock: Clock;
  save: Save;
  covenant!: CovenantState;
  progress!: Progress;
  sound: Sound;
  atmosphere: Atmosphere;
  private main: HTMLElement;
  private nav: HTMLElement;
  private cleanup: (() => void) | null = null;
  private lastScreen: Route['name'] | null = null;
  route: Route = { name: 'terminal' };
  private saveTimer = 0;
  private motionQuery = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  private darkQuery = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;

  constructor(root: HTMLElement, clock: Clock = systemClock) {
    this.root = root;
    this.clock = clock;
    this.save = loadSave(clock.now());
    this.sound = new Sound(this.save.settings.sound);
    this.main = h('main', { id: 'main', class: 'main', tabindex: -1 });
    this.nav = h('nav', { class: 'tabs', 'aria-label': 'Sections' });
    root.append(this.main, this.nav);
    this.atmosphere = new Atmosphere(document.body, {
      severity: 0,
      stage: 0,
      intensity: 1,
      reducedMotion: this.reducedMotion,
      focus: false,
      lapsed: false,
    });
    this.motionQuery?.addEventListener?.('change', () => this.applySettings());
    this.darkQuery?.addEventListener?.('change', () => this.applySettings());
    window.addEventListener('hashchange', () => this.fromHash());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.flush();
        this.originalTitle = document.title;
        document.title = '∴ still counting';
      } else {
        if (this.originalTitle) document.title = this.originalTitle;
        this.refresh();
        this.render();
      }
    });
    window.addEventListener('pagehide', () => this.flush());
  }

  private originalTitle = '';

  get now() {
    return this.clock.now();
  }

  get settings(): Settings {
    return this.save.settings;
  }

  get reducedMotion(): boolean {
    const pref = this.save.settings.reducedMotion;
    if (pref === 'on') return true;
    if (pref === 'off') return false;
    return !!this.motionQuery?.matches;
  }

  get tz(): string {
    return this.covenant?.tz ?? this.save.covenant.changes.at(-1)?.tz ?? deviceTimeZone();
  }

  get callsign(): string {
    return this.save.profile.callsign.trim() || 'Officer';
  }

  start() {
    this.refresh();
    this.applySettings();
    this.renderNav();
    this.fromHash();
    // Re-evaluate at least once a minute so windows close on time while the app is open.
    setInterval(() => {
      const before = `${this.covenant.condition}|${this.covenant.arrears}|${this.covenant.current?.id}|${dateKey(this.now, this.tz)}`;
      this.refresh();
      const after = `${this.covenant.condition}|${this.covenant.arrears}|${this.covenant.current?.id}|${dateKey(this.now, this.tz)}`;
      if (before !== after && this.route.name === 'terminal') this.render();
    }, 60_000);
  }

  /** Recompute derived state from the save. */
  refresh(): string[] {
    const credits = this.save.completions.filter((c) => c.eligible).map((c) => ({ at: c.at, key: c.sessionId }));
    this.covenant = evaluate(this.save.covenant.changes, credits, this.now);
    this.progress = computeProgress(this.save.completions);
    // Archive records and terminal logs share one release: at most LORE_PER_DAY a day.
    const fresh = updateUnlocks(this.save, this.progress, this.covenant, this.now, RELEASE_POOL, { tz: this.tz, perDay: LORE_PER_DAY });
    if (fresh.length) this.persist();
    this.applyAtmosphere();
    return fresh;
  }

  applyAtmosphere() {
    // The four new looks are calm: the observation window, the glyph rain and the
    // corrupted headings belong to the original Terminal look only.
    const intensity = this.theme === 'terminal' ? { full: 1, subdued: 0.5, minimal: 0 }[this.settings.atmosphere] : 0;
    let severity = this.covenant.condition === 'unstable' ? 0.15 + this.covenant.severity * 0.85 : 0;
    let stage = this.progress.stage;
    // ?haunt=STAGE[,SEVERITY] previews the later atmosphere without touching the save.
    if (HAUNT) {
      stage = HAUNT.stage;
      severity = HAUNT.severity;
    }
    this.atmosphere.set({
      severity,
      stage,
      intensity,
      reducedMotion: this.reducedMotion,
      lapsed: this.covenant.condition === 'lapsed',
      condition: HAUNT ? (severity >= 1 ? 'lapsed' : severity > 0 ? 'unstable' : 'stable') : this.covenant.condition,
      focus: this.route.name === 'play',
      // All three seals pressed today: the window calms and the tentacle keeps away.
      calm: allSealed(this.seals()) ? 1 : 0,
    });
    this.sound.setAtmosphere(severity, stage);
    setMadness(intensity * Math.min(1, 0.15 + stage * 0.15 + severity * 0.5), this.reducedMotion);
    const html = document.documentElement;
    html.dataset.condition = this.covenant.condition;
    html.dataset.stage = String(stage);
    html.dataset.unstable = severity > 0 ? 'yes' : 'no';
  }

  /** The look in use: Auto follows the device, Ink when light and Archive when dark. */
  get theme(): Exclude<Theme, 'auto'> {
    const t = this.settings.theme;
    if (t !== 'auto') return t;
    return this.darkQuery?.matches ? 'archive' : 'ink';
  }

  applySettings() {
    const s = this.settings;
    const html = document.documentElement;
    const theme = this.theme;
    html.dataset.theme = theme;
    this.sound.setTheme(theme);
    try {
      // Read by the inline script in index.html, so the first paint is already in this look.
      localStorage.setItem('nhuum.theme', theme);
    } catch {
      /* storage blocked: the page still themes once the app starts */
    }
    const dark = theme !== 'ink' && theme !== 'swiss';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[theme]);
    document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', dark ? 'dark' : 'light');
    html.dataset.numerals = s.numerals;
    html.dataset.motion = this.reducedMotion ? 'reduced' : 'full';
    html.dataset.atmosphere = s.atmosphere;
    html.classList.toggle('large-text', s.largeText);
    this.sound.configure(s.sound);
    this.applyAtmosphere();
  }

  updateSettings(patch: Partial<Settings>) {
    // A numeral change mid-solve means those sessions no longer count for a fluency tier.
    if (patch.numerals && patch.numerals !== this.save.settings.numerals) for (const s of Object.values(this.save.sessions)) s.mixed = true;
    this.save.settings = { ...this.save.settings, ...patch };
    this.persist();
    this.applySettings();
  }

  persist(immediate = false) {
    clearTimeout(this.saveTimer);
    if (immediate) this.flush();
    else this.saveTimer = window.setTimeout(() => this.flush(), 250);
  }

  flush() {
    clearTimeout(this.saveTimer);
    if (!writeSave(this.save) && !this.warnedStorage) {
      this.warnedStorage = true;
      toast('This browser is not keeping saved progress. Play continues, but it will be lost when the page closes.');
    }
  }
  private warnedStorage = false;

  // ------------------------------------------------------------------ covenant

  setPlan(plan: Plan, tz = this.tz) {
    this.save.covenant.changes = requestPlan(this.save.covenant.changes, plan, this.now, tz);
    this.persist(true);
    this.refresh();
  }

  // ------------------------------------------------------------------ daily

  /** Today's three seals (src/core/seals.ts). */
  seals(): Seal[] {
    const key = dateKey(this.now, this.tz);
    return sealsFor(sealLineup(SEAL_POOL, key, this.daily().ritual.id), this.save.completions, key, this.tz);
  }

  daily(): Daily {
    const key = dateKey(this.now, this.tz);
    // Solved today counts: once the day's featured tribute is paid, it stays featured as paid.
    const paidToday = this.save.completions.find((c) => c.daily === key && c.eligible);
    if (paidToday) {
      const ritual = RITUALS.find((r) => r.id === paidToday.ritual)!;
      const puzzle = ritual.puzzles.find((p) => p.id === paidToday.puzzleId)!;
      if (ritual && puzzle) return { key, ritual, puzzle, standIn: false, solved: true };
    }
    // The day's pick is settled by the clearance the day started with, so it
    // (and the seal lineup anchored on it) never changes mid-day: a new player
    // who answers an Order first still keeps the Tribute featured until midnight.
    const dawn = startOfDay(key, this.tz);
    const atDawn = computeProgress(this.save.completions.filter((c) => c.at < dawn)).clearance;
    const pick = dailyPick(RITUALS, key, this.progress.solvedKeys, atDawn, this.progress.answeredIds);
    return { key, ...pick, solved: this.progress.solvedKeys.has(puzzleKey(pick.ritual.id, pick.puzzle)) };
  }

  /**
   * Has this puzzle been answered? A puzzle whose content was retuned (its
   * version bumped) still counts as answered if any earlier version was, so a
   * rebalance never makes old answers look undone. Answering the new version
   * is still a fresh first answer (see completePuzzle).
   */
  answered(ritual: Ritual<any, any>, p: PuzzleBase): boolean {
    return this.progress.solvedKeys.has(puzzleKey(ritual.id, p)) || this.progress.answeredIds.has(`${ritual.id}:${p.id}`);
  }

  /** The next unsolved puzzle after this one: same ritual and difficulty, then gentler kinds. */
  nextPuzzle(ritualId: string, after?: PuzzleBase): { ritual: Ritual<any, any>; puzzle: PuzzleBase } | null {
    const ritual = ritualById(ritualId);
    if (!ritual) return null;
    const list = ritual.puzzles;
    const start = after ? list.findIndex((p) => p.id === after.id) + 1 : 0;
    const order = [...list.slice(start), ...list.slice(0, start)];
    const open = (p: PuzzleBase) => !this.answered(ritual, p);
    // Same board format first (a quick 6×6 Order leads to another 6×6), then same difficulty, then anything.
    const kind = after ? variantOf(ritual, after) : '';
    const same = order.find((p) => (!after || (p.difficulty === after.difficulty && variantOf(ritual, p) === kind)) && open(p));
    const sameDiff = after ? order.find((p) => p.difficulty === after.difficulty && open(p)) : undefined;
    const any = order.find(open);
    const puzzle = same ?? sameDiff ?? any;
    return puzzle ? { ritual, puzzle } : null;
  }

  // ------------------------------------------------------------------ completions

  /** Record a solved session. Idempotent: the same session never counts twice. */
  complete(
    ritual: Ritual<any, any>,
    puzzle: PuzzleBase,
    session: { sessionId: string; elapsedMs: number; hints: number; daily?: string; errors?: number; pureMode?: CompletionRecord['pureMode']; depth?: number },
  ): CompletionResult {
    const key = puzzleKey(ritual.id, puzzle);
    const before = { clearance: this.progress.clearance, stage: this.progress.stage, rank: this.progress.rank.index };
    const existing = this.save.completions.find((c) => c.sessionId === session.sessionId);
    if (existing) {
      return { record: existing, allocation: existing.eligible ? (this.covenant.allocations[existing.sessionId] ?? 'extra') : 'practice', unlocked: [], before };
    }
    // A lab ritual is a preview: its solves are practice, so they never touch tributes, seals or the covenant.
    const eligible = !isLab(ritual.id) && !this.save.completions.some((c) => c.key === key && c.eligible);
    const record: CompletionRecord = {
      sessionId: session.sessionId,
      key,
      ritual: ritual.id,
      puzzleId: puzzle.id,
      v: puzzle.v,
      difficulty: puzzle.difficulty,
      at: this.now,
      elapsedMs: Math.round(session.elapsedMs),
      hints: session.hints,
      numerals: this.settings.numerals,
      eligible,
      daily: eligible && session.daily ? session.daily : undefined,
      errors: session.errors,
      pureMode: session.pureMode === undefined ? this.settings.numerals : session.pureMode,
      hour: zoned(this.now, this.tz).hh,
      depth: session.depth && session.depth > 1 ? session.depth : undefined,
      lab: isLab(ritual.id) || undefined,
    };
    this.save.completions.push(record);
    delete this.save.sessions[key];
    const unlocked = this.refresh();
    this.persist(true);
    const allocation = eligible ? (this.covenant.allocations[record.sessionId] ?? 'extra') : 'practice';
    return { record, allocation, unlocked, before };
  }

  // ------------------------------------------------------------------ routing

  go(route: Route, replace = false) {
    const hash = routeToHash(route);
    if (location.hash !== hash) {
      if (replace) history.replaceState(null, '', hash);
      else history.pushState(null, '', hash);
    }
    this.route = route;
    // Sheets live on <body>, outside the routed screen: a route change dismisses them.
    closeSheets();
    closeReel();
    this.render();
  }

  private fromHash() {
    this.route = hashToRoute(location.hash);
    closeSheets();
    closeReel();
    this.render();
  }

  render() {
    this.cleanup?.();
    this.cleanup = null;
    clear(this.main);
    const r = this.route;
    document.documentElement.dataset.route = r.name;
    this.nav.hidden = r.name === 'play';
    this.renderNav();
    this.applyAtmosphere();
    let scene: 'terminal' | 'ritual' | 'archive' = 'terminal';
    switch (r.name) {
      case 'terminal':
        this.cleanup = terminalScreen(this, this.main);
        break;
      case 'rituals':
        this.cleanup = ritualsScreen(this, this.main, r.ritual);
        break;
      case 'play':
        scene = 'ritual';
        if (!solutionsReady()) {
          // A board needs its solution; on a first visit they may still be on the way.
          this.main.append(h('p', { class: 'small', role: 'status', style: 'padding:2rem;opacity:.6' }, 'Listening\u2026'));
          loadSolutions().then(
            () => this.route === r && this.render(),
            () => this.route === r && (this.main.textContent = 'The room is not answering. Check the connection and try again.'),
          );
          break;
        }
        this.cleanup = playScreen(this, this.main, r);
        break;
      case 'archive':
        scene = 'archive';
        this.cleanup = archiveScreen(this, this.main, r.record);
        break;
      case 'log':
        this.cleanup = logScreen(this, this.main);
        break;
      case 'settings':
        this.cleanup = settingsScreen(this, this.main);
        break;
    }
    this.sound.setScene(scene);
    // A different screen warms up like an old monitor (not on a re-render of the same one).
    if (this.lastScreen && this.lastScreen !== r.name) this.sound.ui('hum');
    if (this.lastScreen && this.lastScreen !== r.name) this.main.firstElementChild?.classList.add('return-arrive');
    this.lastScreen = r.name;
    // The observation window is behind every screen (see docs/ASSETS.md).
    this.atmosphere.setRoute(r.name);
    this.main.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }

  private renderNav() {
    clear(this.nav);
    // Only archive records count; terminal logs latch into `unlocked` too but live in the Log.
    const unread = Object.keys(this.save.unlocked).filter((id) => !this.save.read[id] && LORE_IDS.has(id)).length;
    const tabs: Array<[Route['name'], string, string]> = [
      ['terminal', 'Terminal', ICONS.terminal],
      ['rituals', 'Rituals', ICONS.rituals],
      ['archive', 'Archive', ICONS.archive],
      ['log', 'Log', ICONS.log],
    ];
    for (const [name, label, icon] of tabs) {
      const current = this.route.name === name || (name === 'terminal' && this.route.name === 'settings' && false);
      const b = h(
        'a',
        { class: `tab ${current ? 'tab--on' : ''}`, href: routeToHash({ name } as Route), 'aria-current': current ? 'page' : undefined },
        h('span', { class: 'tab__icon', html: icon }),
        h('span', { class: 'tab__label' }, label),
      );
      if (name === 'archive' && unread) b.append(h('span', { class: 'tab__badge', 'aria-label': `${unread} unread` }, String(unread)));
      b.addEventListener('click', (e) => {
        e.preventDefault();
        this.sound.play('click');
        this.go({ name } as Route);
      });
      this.nav.append(b);
    }
  }
}

export function routeToHash(r: Route): string {
  switch (r.name) {
    case 'play':
      {
        const q = new URLSearchParams();
        if (r.daily) q.set('daily', '');
        if (r.depth && r.depth > 1) q.set('depth', String(r.depth));
        if (r.t) q.set('t', String(r.t));
        const s = q.toString().replace(/=(&|$)/g, '$1');
        return `#/play/${r.ritual}/${r.puzzle}${s ? `?${s}` : ''}`;
      }
    case 'rituals':
      return r.ritual ? `#/rituals/${r.ritual}` : '#/rituals';
    case 'archive':
      return r.record ? `#/archive/${r.record}` : '#/archive';
    default:
      return `#/${r.name}`;
  }
}

export function hashToRoute(hash: string): Route {
  const [path, query] = hash.replace(/^#\/?/, '').split('?');
  const parts = path.split('/').filter(Boolean);
  switch (parts[0]) {
    case 'play':
      if (parts[1] && parts[2]) {
        const q = new URLSearchParams(query ?? '');
        const depth = Math.round(Number(q.get('depth')));
        const t = Math.round(Number(q.get('t')));
        return {
          name: 'play',
          ritual: parts[1],
          puzzle: parts[2],
          daily: q.has('daily'),
          depth: depth >= 2 && depth <= 9 ? depth : undefined,
          t: t >= 1 && t <= 7 ? t : undefined,
        };
      }
      return { name: 'rituals' };
    case 'rituals':
      return { name: 'rituals', ritual: parts[1] };
    case 'archive':
      return { name: 'archive', record: parts[1] };
    case 'log':
      return { name: 'log' };
    case 'settings':
      return { name: 'settings' };
    default:
      return { name: 'terminal' };
  }
}
