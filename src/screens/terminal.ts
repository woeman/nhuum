// The communications terminal: containment state, covenant progress, the
// featured tribute, the tribute picker, the latest record and Murmured.

import type { App } from '../app.ts';
import { describePlan } from '../core/covenant.ts';
import { LORE, nextSequenceIn, personalise } from '../core/progression.ts';
import { formatDateTime } from '../core/time.ts';
import { murmuredFor } from '../content/murmured.ts';
import { noticeAt } from '../content/notices.ts';
import { madText } from '../fx/mad.ts';
import { RITUALS } from '../puzzles/registry.ts';
import { puzzleKey, puzzleLabel } from '../puzzles/types.ts';
import { ICONS, RITUAL_ART, SIGIL } from '../ui/art.ts';
import { artImage } from '../assets/manifest.ts';
import { covenantSheet, setupSheet } from '../ui/covenant-sheet.ts';
import { h } from '../ui/dom.ts';
import { toast } from '../ui/sheet.ts';
import { recordSheet } from './archive.ts';
import { scope } from '../ui/scope.ts';

const STATUS: Record<string, { word: string; line: string }> = {
  none: { word: 'Unbound', line: 'No covenant has been made. Tributes still count.' },
  dormant: { word: 'Unbound', line: 'No covenant is held. Every first answer still counts.' },
  paused: { word: 'Held', line: 'Covenant paused. Nothing is owed.' },
  stable: { word: 'Contained', line: 'Containment holding. The hull is quiet.' },
  unstable: { word: 'Unstable', line: 'Containment failing. Tribute outstanding.' },
  lapsed: { word: 'Breached', line: 'The covenant lapsed. Your records are safe. The next tribute begins it again.' },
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
      class: `topbar__crew${pending ? ' topbar__crew--pending' : ''}`,
      type: 'button',
      'aria-label': `Crew ${count}${pending ? ', census pending' : ''}. Section C roster`,
      onclick: () => toast(line, 6000),
    },
    h('span', { class: 'k' }, 'Crew'),
    h('span', { class: 'v' }, count, pending ? h('span', { class: 'topbar__crew-mark', 'aria-hidden': 'true' }, '*') : ''),
  );
  // Keyboard focus reads it too; a pointer tap is handled by the click.
  b.addEventListener('focus', () => {
    if (b.matches(':focus-visible')) toast(line, 6000);
  });
  return b;
}

/** Where one tap on a ritual's icon goes: its unfinished puzzle, today's if it is today's, else its next unanswered. */
function ritualTarget(app: App, ritualId: string, daily: ReturnType<App['daily']>): { route: Parameters<App['go']>[0]; resume: boolean } {
  const open = Object.values(app.save.sessions)
    .filter((s) => s.key.split(':')[0] === ritualId)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .map((s) => s.key.split(':')[1].split('@')[0])
    .find((pid) => !!RITUALS.find((r) => r.id === ritualId)?.puzzles.some((p) => p.id === pid));
  if (open) return { route: { name: 'play', ritual: ritualId, puzzle: open, daily: daily.ritual.id === ritualId && daily.puzzle.id === open && !daily.solved ? true : undefined }, resume: true };
  if (daily.ritual.id === ritualId && !daily.solved) return { route: { name: 'play', ritual: ritualId, puzzle: daily.puzzle.id, daily: true }, resume: false };
  const next = app.nextPuzzle(ritualId);
  return next ? { route: { name: 'play', ritual: ritualId, puzzle: next.puzzle.id }, resume: false } : { route: { name: 'rituals', ritual: ritualId }, resume: false };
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
  const tz = app.tz;
  const screen = h('div', { class: 'screen terminal' });

  // Header.
  const title = madText(h('h1', { class: 'wordmark' }), 'NHUUM');
  const head = h(
    'header',
    { class: 'topbar' },
    h('div', { class: 'topbar__brand' }, emblem(), title),
    crewCounter(app),
    soundToggle(app),
    h('a', { class: 'icon-btn', href: '#/settings', 'aria-label': 'Settings', html: ICONS.settings }),
  );
  screen.append(head, h('div', { class: 'terminal__window', 'aria-hidden': 'true' }));
  // The survey readout under the window: the instruments, read out in phosphor.
  const readout = h('div', { class: 'readout crt', 'aria-hidden': 'true' });
  const read = () => {
    const sv = app.atmosphere.window.survey();
    readout.replaceChildren(
      h('span', { class: 'readout__orbit' }, `ORBIT ${sv.orbit.toLocaleString('en-GB')}`),
      h('span', {}, `ALT ${sv.altitude.toLocaleString('en-GB')} KM`),
      h('span', {}, `FILL ${sv.fill}°`),
      h('span', { class: 'readout__scope' }, sv.contact ? 'CONTACT 041°' : 'SCOPE CLEAR'),
    );
    readout.classList.toggle('readout--contact', sv.contact);
  };
  read();
  const readTimer = window.setInterval(read, 2000);

  // The tagline, set into the bottom of the window.
  screen.append(h('div', { class: 'tagline' }, 'The debt must be paid in numbers.'));
  // Before the first tribute, one line of why above the fold (the full premise sits lower down).
  if (!app.save.completions.length) screen.append(h('p', { class: 'premise-hook' }, 'A sealed room. A terminal. Something in the walls, counting. Solve what it sends and it stays quiet. Why would you stop?'));

  // 1. Today's puzzle: the one thing to do.
  const daily = app.daily();
  const key = puzzleKey(daily.ritual.id, daily.puzzle);
  const inProgress = app.save.sessions[key];
  const diff = daily.puzzle.difficulty[0].toUpperCase() + daily.puzzle.difficulty.slice(1);
  const hero = h('section', { class: 'panel hero', 'aria-labelledby': 'hero-h' });
  hero.append(
    h(
      'div',
      { class: 'hero__head' },
      h('div', { class: 'hero__art', html: RITUAL_ART[daily.ritual.id] ?? '' }),
      h(
        'div',
        { class: 'hero__text' },
        h('p', { class: 'eyebrow' }, daily.solved ? "Today's puzzle · solved" : "Today's puzzle"),
        h('h2', { id: 'hero-h' }, daily.ritual.name),
        h('p', { class: 'hero__kind' }, `${daily.ritual.standard} · ${diff}`),
      ),
    ),
  );
  if (!daily.solved) {
    hero.append(
      h(
        'button',
        { class: 'btn btn--primary btn--hero', type: 'button', onclick: () => app.go({ name: 'play', ritual: daily.ritual.id, puzzle: daily.puzzle.id, daily: true }) },
        h('span', { class: 'btn__icon', html: ICONS.play }),
        inProgress ? "Continue today's puzzle" : "Play today's puzzle",
      ),
    );
    if (inProgress) hero.append(wipeButton(app, key, "Wipe today's progress"));
  } else {
    const next = app.nextPuzzle(daily.ritual.id, daily.puzzle) ?? app.nextPuzzle(RITUALS[0].id);
    hero.append(h('p', { class: 'hero__note' }, 'Solved. The signal is quiet for now; a new puzzle arrives tomorrow.'));
    if (next)
      hero.append(
        h(
          'button',
          { class: 'btn btn--primary btn--hero', type: 'button', onclick: () => app.go({ name: 'play', ritual: next.ritual.id, puzzle: next.puzzle.id }) },
          h('span', { class: 'btn__icon', html: ICONS.play }),
          'Play another puzzle',
        ),
        h('p', { class: 'hero__sub' }, `${next.ritual.name} · ${next.ritual.standard} · ${puzzleLabel(next.puzzle)}`),
      );
  }
  screen.append(hero);

  // The tribute picker: the three rituals, one tap each, straight into a puzzle.
  const picker = h('nav', { class: 'picker', 'aria-label': 'Offer a tribute' });
  picker.append(h('div', { class: 'picker__head' }, h('span', { class: 'eyebrow' }, 'Offer a tribute'), h('a', { class: 'picker__all', href: '#/rituals' }, 'All puzzles')));
  const row = h('div', { class: 'picker__row' });
  for (const r of RITUALS) {
    const { route, resume } = ritualTarget(app, r.id, daily);
    const all = route.name === 'rituals';
    row.append(
      h(
        'button',
        {
          class: `picker__btn${resume ? ' picker__btn--open' : ''}`,
          type: 'button',
          'data-ritual': r.id,
          'aria-label': `${resume ? 'Continue' : all ? 'Browse' : 'Play'} ${r.name} (${r.standard})`,
          onclick: () => {
            app.sound.play('click');
            app.go(route);
          },
        },
        h('span', { class: 'picker__icon', html: RITUAL_ART[r.id] ?? '' }),
        h('span', { class: 'picker__name' }, r.name),
        h('span', { class: 'picker__sub' }, resume ? 'Continue' : r.standard),
      ),
    );
  }
  picker.append(row);
  screen.append(picker);

  // An unfinished puzzle from before.
  const others = Object.values(app.save.sessions)
    .filter((s) => s.key !== key)
    .sort((a, b) => b.updatedAt - a.updatedAt);
  if (others.length) {
    const s = others[0];
    const [rid, rest] = s.key.split(':');
    const pid = rest.split('@')[0];
    const ritual = RITUALS.find((r) => r.id === rid);
    const puzzle = ritual?.puzzles.find((p) => p.id === pid);
    if (ritual && puzzle) {
      screen.append(
        h(
          'button',
          { class: 'panel resume', type: 'button', onclick: () => app.go({ name: 'play', ritual: rid, puzzle: pid }) },
          h('span', { class: 'eyebrow' }, 'Unfinished'),
          h('span', { class: 'resume__name' }, `${ritual.name} · ${ritual.standard} · ${puzzleLabel(puzzle)}`),
          h('span', { class: 'resume__go', html: ICONS.play }),
        ),
        wipeButton(app, s.key, 'Wipe this unfinished puzzle', 'resume__wipe'),
      );
    }
  }

  // 2. The premise, in plain sentences, for anyone new. Only the room, the
  // terminal and the voices: nothing about the station's size (no exterior art).
  const fresh = app.save.completions.length < 3;
  if (fresh) {
    const intro = h('section', { class: 'panel premise premise--room', 'aria-label': 'About Nhuum' });
    intro.append(
      h(
        'div',
        { class: 'premise__text' },
        h('p', {}, 'You woke here: no name, a headache, a door that does not open. Did you try knocking? Something in the walls knocked back. In numbers.'),
        h('p', {}, 'One terminal still answers. It wants numbers, put in their proper places. Solve what it sends. Each answer is a tribute, and each tribute appeases the Constant. Appeases it into what, exactly? Quiet, so far.'),
        h('p', {}, 'While it is appeased, the room keeps still and the terminal gives back what it remembers. Is that a fair trade? Nobody asked you. Nobody knows to.'),
        !app.save.profile.onboarded ? h('button', { class: 'link', type: 'button', onclick: () => setupSheet(app, () => app.render()) }, 'Choose your callsign (optional)') : '',
      ),
    );
    screen.append(intro);
  }

  // 3. Everything else, one tap away.
  const unread = LORE.filter((r) => app.save.unlocked[r.id] && !app.save.read[r.id]).length;
  // The main story opens one record at the first tribute, then one every third (null: the queue is dry for now).
  const toNext = nextSequenceIn(prog, app.save);
  const tile = (route: 'log' | 'archive', icon: string, label: string, sub: string, badge = '') =>
    h(
      'a',
      {
        class: 'tile',
        href: `#/${route}`,
        onclick: (e: Event) => {
          e.preventDefault();
          app.sound.play('click');
          app.go({ name: route } as never);
        },
      },
      h('span', { class: 'tile__icon', html: icon }),
      h('span', { class: 'tile__label' }, label),
      h('span', { class: 'tile__sub' }, sub),
      badge ? h('span', { class: 'tile__badge' }, badge) : '',
    );
  screen.append(
    h(
      'nav',
      { class: 'tiles tiles--two', 'aria-label': 'More' },
      tile(
        'archive',
        ICONS.archive,
        'What the Dark Kept',
        unread ? `${unread} unread` : toNext !== null ? `Another surfaces in ${toNext} ${toNext === 1 ? 'answer' : 'answers'}` : 'All recovered, for now',
        unread ? String(unread) : '',
      ),
      tile('log', ICONS.log, 'The Measure of You', prog.clearance ? `${prog.clearance} answered · ${prog.rank.name}` : 'How far it reaches'),
    ),
  );

  // The latest record, for anyone who has started.
  const unlocked = LORE.filter((r) => app.save.unlocked[r.id]).sort((a, b) => app.save.unlocked[b.id] - app.save.unlocked[a.id] || b.chrono - a.chrono);
  const latest = unlocked[0];
  if (latest && !fresh) {
    const isNew = !app.save.read[latest.id];
    screen.append(
      h(
        'button',
        { class: `panel transmission ${isNew ? 'transmission--new' : ''}`, type: 'button', onclick: () => recordSheet(app, latest.id, () => app.render()) },
        commsArt(),
        h(
          'span',
          { class: 'transmission__text' },
          h('span', { class: 'eyebrow' }, isNew ? 'New record' : 'Latest record'),
          h('span', { class: 'transmission__title' }, latest.title),
          h('span', { class: 'transmission__body' }, personalise(latest.body[0], app.callsign)),
        ),
      ),
    );
  }

  // 4. The daily rhythm (the covenant): clearly optional, never a warning when absent.
  // A covenant made today starts at the next midnight: say so rather than "no covenant".
  const st = cov.condition === 'none' && cov.pending && cov.pending.plan.kind !== 'casual' ? { word: 'Sworn', line: 'The covenant is made. It is not yet watching. Tributes before then still count.' } : STATUS[cov.condition];
  const now = app.now;
  const urgent = cov.condition === 'unstable' || cov.condition === 'lapsed';
  const panel = h('section', { class: `panel containment containment--${cov.condition}`, 'aria-labelledby': 'cont-h' });
  if (urgent) {
    const bg = artImage('terminal-bg-alt', 'containment__bg', 'min(100vw, 640px)');
    if (bg) {
      bg.alt = '';
      panel.append(bg);
    }
  }
  const hasPlan = !!(cov.plan || cov.pending) && cov.condition !== 'dormant';
  const word = h('div', { class: 'containment__word', id: 'cont-h' });
  madText(word, st.word.toUpperCase());
  panel.append(h('div', { class: 'containment__label' }, hasPlan ? 'Containment · covenant' : 'Containment · optional'));
  const lines = h('div', { class: 'containment__lines' });
  if (!hasPlan) {
    lines.append(
      h('p', { class: 'containment__title' }, 'Unbound'),
      h('p', {}, 'No covenant has been made. Tributes still count.'),
      h('p', { class: 'small' }, 'A covenant binds you to a rhythm of tribute: daily, or so many a week. Keep it and containment holds. Break it and the lights go red. Nothing recovered is ever taken back.'),
    );
  } else {
    panel.append(word);
    if (cov.condition === 'unstable' && (cov.deadline || cov.graceStart)) {
      const deadline = cov.deadline;
      lines.append(
        h('p', { class: 'strong' }, `${cov.arrears} tribute${cov.arrears === 1 ? '' : 's'} outstanding.`),
        deadline ? h('p', {}, `Offer tribute within ${untilText(deadline - now)} and containment holds (by ${formatDateTime(deadline, tz)}).`) : h('p', {}, 'Grace clock paused.'),
        h('p', { class: 'small' }, 'Nothing recovered is ever taken back.'),
      );
      const meter = h('div', {
        class: 'meter meter--grace',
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
      const label = c.kind === 'daily' ? 'Owed today' : 'Owed this week';
      const done = c.credited >= c.need;
      lines.append(
        h('p', { class: done ? 'ok' : '' }, `${label}: ${Math.min(c.credited, c.need)} of ${c.need}${done ? '. Received.' : `. The window closes in ${untilText(c.end - now)}.`}`),
      );
      const pips = h('div', { class: 'pips', 'aria-hidden': 'true' });
      for (let k = 0; k < c.need; k++) pips.append(h('span', { class: k < c.credited ? 'on' : '' }));
      lines.append(pips);
    } else if (cov.pending) {
      lines.append(h('p', {}, `${describePlan(cov.pending.plan)} begins ${formatDateTime(cov.pending.at, cov.pending.tz)}.`));
    }
  }
  panel.append(
    lines,
    h(
      'div',
      { class: 'containment__foot' },
      h('span', {}, hasPlan && cov.plan ? describePlan(cov.plan) : ''),
      cov.streak || cov.best ? h('span', {}, `Streak ${cov.streak} · best ${cov.best}`) : '',
      h('button', { class: hasPlan ? 'link' : 'btn btn--quiet', type: 'button', onclick: () => covenantSheet(app, () => app.render()) }, hasPlan ? 'Change' : 'Make a covenant'),
    ),
  );
  if (urgent) hero.after(panel);
  else screen.append(panel);

  // The quiet strip at the bottom: instruments, then the day's overheard line.
  // One line per local date, the same for everyone (src/content/murmured.ts).
  const sc = scope(app.atmosphere.window);
  screen.append(h('div', { class: 'instruments' }, sc.el, readout));
  const heard = murmuredFor(daily.key);
  if (heard) {
    screen.append(
      h(
        'p',
        { class: 'murmured', 'aria-label': `Murmured at ${heard.at}: ${heard.line.text}` },
        h('span', { class: 'murmured__tag', 'aria-hidden': 'true' }, 'Murmured', h('span', { class: 'murmured__dot' }, ' · '), h('time', { class: 'murmured__at' }, heard.at)),
        h('span', { class: 'murmured__line', 'aria-hidden': 'true' }, heard.line.text),
      ),
    );
  }

  // The notice board: absurd, cryptic, a new one every ten minutes.
  const board = h('p', { class: 'notice-board' });
  const drawNotice = () => {
    const n = noticeAt(Date.now());
    if (!n || board.dataset.id === n.id) return;
    board.dataset.id = n.id;
    const stamp = new Date(Math.floor(Date.now() / 600_000) * 600_000);
    const at = `${String(stamp.getHours()).padStart(2, '0')}:${String(stamp.getMinutes()).padStart(2, '0')}`;
    board.classList.remove('notice-board--on');
    board.replaceChildren(h('span', { class: 'notice-board__tag' }, `Notice board · ${at}`), h('span', { class: 'notice-board__line' }, n.text));
    requestAnimationFrame(() => board.classList.add('notice-board--on'));
  };
  drawNotice();
  screen.append(board);
  const noticeTimer = window.setInterval(drawNotice, 30_000);

  // Someone else at the terminal: after a long idle, a line appears (not during a puzzle).
  let idle = 0;
  const presence = h('p', { class: 'presence', 'aria-hidden': 'true' });
  screen.append(presence);
  const bump = () => (idle = 0);
  window.addEventListener('pointerdown', bump);
  window.addEventListener('keydown', bump);
  const idleTimer = window.setInterval(() => {
    idle += 5;
    if (idle === 45 && app.settings.atmosphere !== 'minimal') {
      // Absence, never a person and never addressed to the player.
      const lines = ['The chair is warm.', 'Something in the grille counted to nine and stopped.', 'Terminal note: input received while idle. None recorded.', 'The lamp in the corridor is swaying.'];
      presence.textContent = lines[Math.floor(Math.random() * lines.length)];
      presence.classList.add('presence--on');
      app.sound.play('whisper');
    }
    if (idle === 55) presence.classList.remove('presence--on');
  }, 5000);

  el.append(screen);
  return () => {
    clearInterval(idleTimer);
    clearInterval(readTimer);
    sc.stop();
    clearInterval(noticeTimer);
    window.removeEventListener('pointerdown', bump);
    window.removeEventListener('keydown', bump);
  };
}

/** Sound on or off, right on the first screen (it starts off; browsers need a tap first). */
function soundToggle(app: App): HTMLElement {
  const b = h('button', { class: 'icon-btn sound-toggle', type: 'button' });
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

/** The Constant's sigil from the artwork, or the drawn one if the art is missing. */
function emblem(): HTMLElement {
  const img = artImage('constant-sigil', 'topbar__emblem', '40px');
  if (img) {
    img.alt = '';
    img.loading = 'eager';
    return h('span', { class: 'topbar__sigil topbar__sigil--art', 'aria-hidden': 'true' }, img);
  }
  return h('span', { class: 'topbar__sigil', html: SIGIL });
}

/** The communications officer at the signal wall: the face of every incoming record. */
function commsArt(): HTMLElement | string {
  const img = artImage('archive-transmission', 'transmission__art', '96px');
  if (!img) return '';
  img.alt = '';
  return h('span', { class: 'transmission__thumb', 'aria-hidden': 'true' }, img);
}

/** Wipes an unfinished puzzle's progress. The first tap asks; the second wipes. Tributes already offered are untouched. */
function wipeButton(app: App, key: string, label: string, cls = 'hero__wipe'): HTMLElement {
  let armed = 0;
  const b = h('button', { class: `link ${cls}`, type: 'button' }, label) as HTMLButtonElement;
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!armed) {
      b.textContent = 'Tap again to wipe it. The answers so far will be lost.';
      b.classList.add('link--armed');
      armed = window.setTimeout(() => {
        armed = 0;
        b.textContent = label;
        b.classList.remove('link--armed');
      }, 4000);
      return;
    }
    clearTimeout(armed);
    delete app.save.sessions[key];
    app.persist();
    toast('Wiped. The terminal has forgotten it. Mostly.', 3500);
    app.render();
  });
  return b;
}
