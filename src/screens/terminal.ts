// Home keeps its historical route so saved links open the new frontispiece.
import type { App } from '../app.ts';
import { mountOrb } from '../return/orb.ts';
import { titlePage } from '../edition/title.ts';
import { describePlan } from '../core/covenant.ts';
import { isHeld, LORE, LORE_PER_DAY, nextSequenceIn, personalise, releaseAwaitsTribute, releasedToday, wholeTributes } from '../core/progression.ts';
import { formatDateTime } from '../core/time.ts';
import { murmuredFor } from '../content/murmured.ts';
import { noticeAt } from '../content/notices.ts';
import { arrowSvg } from '../edition/common.ts';
import { RITUALS } from '../puzzles/registry.ts';
import { kindLabel, puzzleKey, puzzleLabel } from '../puzzles/types.ts';
import { ICONS, RITUAL_ART } from '../ui/art.ts';
import { covenantSheet } from '../ui/covenant-sheet.ts';
import { aboutSheet } from '../ui/about-sheet.ts';
import { h } from '../ui/dom.ts';
import { toast } from '../ui/sheet.ts';
import { recordSheet } from './archive.ts';
import { allSealed, appeasedLine } from '../core/seals.ts';
import { glyphSvg } from '../glyphs/glyphs.ts';

const STATUS: Record<string, { word: string; line: string }> = {
  none: { word: 'Unbound', line: 'No covenant.' },
  dormant: { word: 'Unbound', line: 'No covenant.' },
  paused: { word: 'Held', line: 'Covenant paused. Nothing is owed.' },
  stable: { word: 'Contained', line: 'Containment holding. The hull is quiet.' },
  unstable: { word: 'Unstable', line: 'Containment failing. Tribute outstanding.' },
  lapsed: { word: 'Breached', line: 'Lapsed. The next tribute begins it again.' },
};

/**
 * The Crew counter: Section C's roster headcount as the roster office reports
 * it to this terminal (lore bible section 12). Tapping it reads the roster
 * line. Never explained.
 */
function crewCounter(app: App): HTMLElement {
  const m = app.progress.movement;
  const count = m >= 4 ? '38' : '37';
  const pending = m === 3;
  const line =
    m >= 4
      ? personalise('Section C roster. Present: 38. Entry 640: {callsign}, present. Previous status retained: relocated, voluntary.', app.callsign)
      : pending
        ? 'Section C roster. Present: 37. Census pending. Do not recount.'
        : 'Section C roster. Lines: 38. Present: 37. Entry 640: ▒▒▒, relocated, voluntary.';
  const b = h(
    'button',
    {
      class: 'ed-crew',
      type: 'button',
      'aria-label': `Crew ${count}${pending ? ', census pending' : ''}. Section C roster`,
      onclick: () => toast(line, 6000),
    },
    h('span', { class: 'k' }, 'Crew'),
    h('span', { class: 'v' }, count, pending ? h('span', { class: 'ed-census', 'aria-hidden': 'true' }, '*') : ''),
  );
  // Keyboard focus reads it too; a pointer tap is handled by the click.
  b.addEventListener('focus', () => {
    if (b.matches(':focus-visible')) toast(line, 6000);
  });
  return b;
}

/** Where one tap on a ritual's icon goes: its unfinished puzzle, today's if it is today's, else its next unanswered. */
function ritualTarget(app: App, ritualId: string, daily: ReturnType<App['daily']>, sessions: ReturnType<typeof liveSessions>): { route: Parameters<App['go']>[0]; resume: boolean; key?: string } {
  const session = sessions.find(s => s.key.startsWith(ritualId + ':'));
  const open = session?.key.split(':')[1].split('@')[0];
  if (open) return { route: { name: 'play', ritual: ritualId, puzzle: open, daily: daily.ritual.id === ritualId && daily.puzzle.id === open && !daily.solved ? true : undefined }, resume: true, key: session!.key };
  if (daily.ritual.id === ritualId && !daily.solved) return { route: { name: 'play', ritual: ritualId, puzzle: daily.puzzle.id, daily: true }, resume: false };
  const next = app.nextPuzzle(ritualId);
  return next ? { route: { name: 'play', ritual: ritualId, puzzle: next.puzzle.id }, resume: false } : { route: { name: 'rituals', ritual: ritualId }, resume: false };
}

/**
 * Unfinished sessions on puzzles as they are now. A session saved on an
 * earlier version of a retuned puzzle stays in the save (nothing is deleted)
 * but cannot be resumed onto the new board, so it is not offered.
 */
function liveSessions(app: App) {
  const live = new Map(RITUALS.flatMap((r) => r.puzzles.map((p) => [puzzleKey(r.id, p), { r, p }] as const)));
  return Object.values(app.save.sessions).filter((s) => {
    const hit = live.get(s.key);
    if (!hit) return false;
    // A puzzle that was only opened (older saves kept these) is not a game in progress.
    const state = hit.r.restoreState(hit.p, s.state);
    return !!s.hints || (!!state && hit.r.progress(hit.p, state) > 0);
  });
}

function untilText(ms: number): string {
  const m = Math.max(0, Math.round(ms / 60000));
  const d = Math.floor(m / 1440);
  const hh = Math.floor((m % 1440) / 60);
  const mm = m % 60;
  if (d) return `${d} day${d === 1 ? '' : 's'} ${hh} h`;
  if (hh) return `${hh} h ${mm} min`;
  return `${mm} min`;
}

export function terminalScreen(app: App, el: HTMLElement): () => void {
  const cov = app.covenant;
  const prog = app.progress;
  const screen = h('div', { class: 'screen terminal' });
  const viewport = h('div', { class: 'ed-orb', 'aria-hidden': 'true' });
  const daily = app.daily();
  const sessions = liveSessions(app).sort((a, b) => b.updatedAt - a.updatedAt);
  const seals = app.seals();
  const last = sessions[0]?.key.split(':')[0];
  // A first visit starts with the small Order board. The featured daily
  // and its seals stay independent, and a real saved session always wins.
  const first = !last && !app.save.completions.length
    ? RITUALS.find(r => r.id === 'order')?.puzzles.find(p => p.id === 'order-6e001')
    : undefined;
  const target = first ? 'order' : last ?? (!daily.solved ? daily.ritual.id :
    seals.find(s => !s.sealed)?.ritual ?? daily.ritual.id);
  const route: Parameters<App['go']>[0] = first
    ? { name: 'play', ritual: target, puzzle: first.id }
    : ritualTarget(app, target, daily, sessions).route;
  const name = RITUALS.find(r => r.id === target)?.name ?? 'Rituals';
  const index = route.name === 'play' ? String(Number(route.puzzle.slice(-3))).padStart(2, '0') : 'All';

  // The front page fills the safe viewport. Its middle control scrolls to
  // this focusable section, which is also reachable by a normal swipe.
  const today = h('section', { class: 'ed-today', tabindex: -1, 'aria-label': 'Today' });
  screen.append(titlePage(app, viewport, route, name, index), today);
  const arrow = () => h('span', { class: 'ed-next', 'aria-hidden': 'true', html: arrowSvg });
  const label = (value: string) => h('span', { class: 'ed-aside' }, value);
  const openCovenant = () => covenantSheet(app, () => app.render());

  const appeased = allSealed(seals);
  if (appeased) screen.classList.add('terminal--appeased');
  const paid = seals.filter((x) => x.sealed).length;
  const sealNav = h('nav', { class: `seals${appeased ? ' seals--appeased' : ''}`, 'aria-label': `Today's tributes, ${paid} of ${seals.length} paid` });
  sealNav.append(h('div', { class: 'ed-today-heading' },
    h('h2', {}, appeased ? 'Appeased' : 'Tributes'),
    label(`${paid} / ${seals.length}`),
    h('a', { href: '#/rituals' }, 'All puzzles', arrow())));
  const row = h('div', { class: 'seals__row' });
  const continued = new Set<string>();
  for (const seal of seals) {
    const r = RITUALS.find((x) => x.id === seal.ritual);
    if (!r) continue;
    const { route, resume, key: openKey } = ritualTarget(app, r.id, daily, sessions);
    if (openKey) continued.add(openKey);
    const target = route.name === 'play' ? r.puzzles.find((p) => p.id === route.puzzle) : undefined;
    // A ritual with two sizes names the size this tap opens ("Sudoku 6×6").
    const kind = r.variantOf && target ? kindLabel(r, target).replace(/^(Quick|Classic) /, '') : r.standard;
    const sub = seal.sealed ? 'Appeased' : resume ? 'Continue' : kind;
    row.append(
      h(
        'button',
        {
          class: `seal${seal.sealed ? ' seal--sealed' : ' seal--open'}${resume ? ' seal--resume' : ''}`,
          type: 'button',
          'data-ritual': r.id,
          'aria-label': `${r.name}, ${kind}. ${seal.sealed ? 'Paid today' : resume ? 'Continue' : 'Open'}.`,
          onclick: () => {
            app.sound.play('click');
            app.go(route);
          },
        },
        h('span', { class: 'ed-seal-icon', 'aria-hidden': 'true', html: RITUAL_ART[r.id] ?? '' }),
        h('span', { class: 'ed-ritual' }, h('span', { class: 'seal__name' }, r.name), label(sub)),
        seal.sealed ? h('span', { class: 'ed-sealed', 'aria-hidden': 'true', html: glyphSvg(seal.slot + 1, 24) }) : arrow(),
      ),
    );
  }
  sealNav.append(row);
  today.append(sealNav);

  // An unfinished puzzle from before.
  const others = sessions.filter((s) => !continued.has(s.key));
  if (others.length) {
    const s = others[0];
    const [rid, rest] = s.key.split(':');
    const pid = rest.split('@')[0];
    const ritual = RITUALS.find((r) => r.id === rid);
    const puzzle = ritual?.puzzles.find((p) => p.id === pid);
    if (ritual && puzzle) {
      today.append(h('div', { class: 'ed-unfinished' },
        h('button', { type: 'button', onclick: () => app.go({ name: 'play', ritual: rid, puzzle: pid }) },
          label('Unfinished'),
          h('span', {}, `${ritual.name} · ${kindLabel(ritual, puzzle)} · ${puzzleLabel(puzzle)}`)),
        wipeButton(app, others.map((o) => o.key), others.length > 1 ? `Wipe all ${others.length}` : 'Wipe')));
    }
  }

  const fresh = app.save.completions.length < 3;
  const unread = LORE.filter((r) => app.save.unlocked[r.id] && !app.save.read[r.id]).length;
  // The main story opens one record at the first tribute, then one every third (null: the queue is dry for now).
  const toNext = nextSequenceIn(prog, app.save);
  // One release a day: once today's has come (or one is waiting), the rest keep until tomorrow.
  const resting = releasedToday(app.save, app.now, app.tz) >= LORE_PER_DAY || LORE.some((r) => isHeld(r.id, app.save));
  const awaits = releaseAwaitsTribute(app.save, app.now, app.tz);
  const archiveStatus = unread ? `${unread} unread` : awaits && LORE.some((r) => isHeld(r.id, app.save))
    ? 'After a tribute' : resting ? 'Another day' : toNext !== null ? `Next in ${wholeTributes(toNext)}` : 'All recovered';
  const journal = h('nav', { class: 'ed-journal', 'aria-label': 'Progress' },
    h('a', { href: '#/log', onclick: () => app.sound.play('click') }, 'Stats', label(prog.clearance ? prog.rank.name : 'Untouched')),
    h('a', { href: '#/archive', onclick: () => app.sound.play('click') }, 'Archive', label(archiveStatus)),
  );

  // The latest record, for anyone who has started.
  const unlocked = LORE.filter((r) => app.save.unlocked[r.id]).sort((a, b) => app.save.unlocked[b.id] - app.save.unlocked[a.id] || b.chrono - a.chrono);
  const latest = unlocked[0];
  // Only an unread record appears here. The Archive holds the rest.
  if (latest && !fresh && !app.save.read[latest.id]) {
    journal.append(h('button', { class: 'ed-latest', type: 'button',
      onclick: () => recordSheet(app, latest.id, () => app.render()) },
      label('New record'), latest.title, arrow()));
  }

  // A covenant made today starts at midnight.
  const st = cov.condition === 'none' && cov.pending && cov.pending.plan.kind !== 'casual' ? { word: 'Sworn', line: 'Made. It begins at midnight.' } : STATUS[cov.condition];
  const now = app.now;
  const urgent = cov.condition === 'unstable' || cov.condition === 'lapsed';
  const hasPlan = !!(cov.plan || cov.pending) && cov.condition !== 'dormant';
  const plan = h('section', { class: 'containment', 'aria-label': 'Covenant', 'data-condition': cov.condition });
  plan.append(h('button', { class: 'ed-plan', type: 'button', onclick: openCovenant },
    h('span', {}, 'Covenant'), label(hasPlan ? st.word : 'Optional'), arrow()));
  if (hasPlan) {
    const lines = h('div', { class: 'ed-terms' });
    if (cov.condition === 'unstable' && (cov.deadline || cov.graceStart)) {
      const deadline = cov.deadline;
      lines.append(
        h('p', { class: 'ed-arrears' }, `${cov.arrears} tribute${cov.arrears === 1 ? '' : 's'} outstanding.`),
        deadline ? h('p', {}, `Offer tribute within ${untilText(deadline - now)}.`) : h('p', {}, 'Grace clock paused.'),
      );
      const meter = h('div', {
        class: 'ed-grace',
        role: 'meter',
        'aria-label': 'Grace period used',
        'aria-valuemin': 0,
        'aria-valuemax': 100,
        'aria-valuenow': Math.round(cov.severity * 100),
      });
      meter.append(h('span', { style: `width:${Math.round(cov.severity * 100)}%` }));
      lines.append(meter);
    } else lines.append(h('p', {}, st.line));
    if (cov.current && cov.current.need > 0) {
      const c = cov.current;
      const period = c.kind === 'daily' ? 'Owed today' : 'Owed this week';
      const done = c.credited >= c.need;
      lines.append(
        h('p', {}, `${period}: ${Math.min(c.credited, c.need)} of ${c.need}${done ? '' : ` · ${untilText(c.end - now)} left`}`),
      );
      const pips = h('div', { class: 'ed-credits', 'aria-hidden': 'true' });
      for (let k = 0; k < c.need; k++) pips.append(h('span', { class: k < c.credited ? 'on' : '' }));
      lines.append(pips);
    } else if (cov.pending) {
      lines.append(h('p', {}, `${describePlan(cov.pending.plan)} begins ${formatDateTime(cov.pending.at, cov.pending.tz)}.`));
    }
    plan.append(lines, h('div', { class: 'ed-plan-foot' },
      cov.plan ? label(describePlan(cov.plan)) : '',
      cov.streak || cov.best ? label(`Streak ${cov.streak} · best ${cov.best}`) : '',
      h('button', { type: 'button', onclick: openCovenant }, 'Change')));
  }
  if (urgent) sealNav.after(plan);
  else today.append(plan);
  today.append(journal, h('div', { class: 'ed-instruments' }, crewCounter(app),
    h('button', { type: 'button', onclick: () => aboutSheet(app) }, 'Explanation'), soundToggle(app)));

  // One line per local date, the same for everyone (src/content/murmured.ts).
  // On an appeased day the line is a rarer one.
  const found = murmuredFor(daily.key);
  const heard = found && appeased ? { ...found, line: { ...found.line, text: appeasedLine(daily.key) } } : found;
  if (heard) {
    today.append(
      h(
        'p',
        { class: 'ed-overheard', 'aria-label': `Murmured at ${heard.at}: ${heard.line.text}` },
        h('span', { class: 'ed-aside', 'aria-hidden': 'true' }, 'Murmured', ' · ', h('time', { class: 'ed-time' }, heard.at)),
        h('span', { 'aria-hidden': 'true' }, heard.line.text),
      ),
    );
  }

  // The notice board: absurd, cryptic, a new one every ten minutes.
  // Set exactly like Murmured (Will, Nov 29): same tag, line, rule and spacing.
  const board = h('p', { class: 'ed-overheard ed-notice' });
  const drawNotice = () => {
    const n = noticeAt(Date.now());
    if (!n || board.dataset.id === n.id) return;
    board.dataset.id = n.id;
    const stamp = new Date(Math.floor(Date.now() / 600_000) * 600_000);
    const at = `${String(stamp.getHours()).padStart(2, '0')}:${String(stamp.getMinutes()).padStart(2, '0')}`;
    board.classList.remove('ed-notice--on');
    board.replaceChildren(
      h('span', { class: 'ed-aside' }, 'Notice board', ' · ', h('time', { class: 'ed-time' }, at)),
      h('span', { class: 'ed-quotation' }, n.text),
    );
    requestAnimationFrame(() => board.classList.add('ed-notice--on'));
  };
  drawNotice();
  today.append(board);
  const noticeTimer = window.setInterval(drawNotice, 30_000);

  // Someone else at the terminal: after a long idle, a line appears (not during a puzzle).
  let idle = 0;
  const presence = h('p', { class: 'ed-presence', 'aria-hidden': 'true' });
  today.append(presence);
  const bump = () => (idle = 0);
  window.addEventListener('pointerdown', bump);
  window.addEventListener('keydown', bump);
  const idleTimer = window.setInterval(() => {
    idle += 5;
    if (idle === 45 && app.settings.atmosphere !== 'minimal') {
      // Absence, never a person and never addressed to the player.
      const lines = ['The chair is warm.', 'Something in the grille counted to nine and stopped.', 'Input received while idle. None recorded.', 'The lamp in the corridor is swaying.'];
      presence.textContent = lines[Math.floor(Math.random() * lines.length)];
      presence.classList.add('ed-presence--on');
      app.sound.play('whisper');
    }
    if (idle === 55) presence.classList.remove('ed-presence--on');
  }, 5000);

  el.append(screen);
  const releaseOrb = mountOrb(app, viewport);
  return () => {
    releaseOrb();
    clearInterval(idleTimer);
    clearInterval(noticeTimer);
    window.removeEventListener('pointerdown', bump);
    window.removeEventListener('keydown', bump);
  };
}

/** Sound starts off. Browsers need a tap first. */
function soundToggle(app: App): HTMLElement {
  const b = h('button', { class: 'sound-toggle', type: 'button' });
  const draw = () => {
    const on = app.settings.sound.enabled;
    b.innerHTML = on ? ICONS.sound : ICONS.muted;
    b.setAttribute('aria-pressed', String(on));
    b.setAttribute('aria-label', on ? 'Sound on' : 'Sound off');
  };
  b.addEventListener('click', () => {
    app.updateSettings({ sound: { ...app.settings.sound, enabled: !app.settings.sound.enabled } });
    draw();
  });
  draw();
  return b;
}

/** Wipes an unfinished puzzle's progress. The first tap asks; the second wipes. Tributes already offered are untouched. */
function wipeButton(app: App, keys: string[], label: string): HTMLElement {
  let armed = 0;
  const b = h('button', { class: 'ed-clear', type: 'button' }, label) as HTMLButtonElement;
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!armed) {
      b.textContent = 'Tap again to wipe';
      b.classList.add('ed-clear--armed');
      armed = window.setTimeout(() => {
        armed = 0;
        b.textContent = label;
        b.classList.remove('ed-clear--armed');
      }, 4000);
      return;
    }
    clearTimeout(armed);
    for (const k of keys) delete app.save.sessions[k];
    app.persist();
    app.flush();
    toast('Wiped.', 2500);
    app.render();
  });
  return b;
}
