// The communications terminal: containment state, covenant progress, the
// featured tribute, the latest transmission and the intercom.

import type { App } from '../app.ts';
import { describePlan } from '../core/covenant.ts';
import { LORE, STAGES, personalise } from '../core/progression.ts';
import { formatDateTime, zoned } from '../core/time.ts';
import { intercomPool } from '../content/intercom.ts';
import { madText } from '../fx/mad.ts';
import { RITUALS } from '../puzzles/registry.ts';
import { puzzleKey, puzzleLabel } from '../puzzles/types.ts';
import { ICONS, RITUAL_ART, SIGIL } from '../ui/art.ts';
import { artImage } from '../assets/manifest.ts';
import { covenantSheet, setupSheet } from '../ui/covenant-sheet.ts';
import { h } from '../ui/dom.ts';
import { recordSheet } from './archive.ts';

const STATUS: Record<string, { word: string; line: string }> = {
  none: { word: 'Unbound', line: 'No covenant has been made. Tributes still count.' },
  dormant: { word: 'Unbound', line: 'Casual play. Every first solve still counts toward clearance.' },
  paused: { word: 'Held', line: 'Covenant paused. Nothing is owed.' },
  stable: { word: 'Contained', line: 'Containment holding.' },
  unstable: { word: 'Unstable', line: 'Containment failing. Tribute outstanding.' },
  lapsed: { word: 'Breached', line: 'The covenant lapsed. Your records are safe.' },
};

function crewCount(app: App): string {
  const st = app.progress.stage;
  if (st >= 4) return '4,859';
  if (st >= 3) return Math.random() < 0.5 ? '39' : '38';
  if (st >= 2 && Math.random() < 0.25) return '39';
  return '38';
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
    h('div', { class: 'topbar__crew', 'aria-label': 'Crew aboard' }, h('span', { class: 'k' }, 'Crew aboard'), h('span', { class: 'v' }, crewCount(app))),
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
  screen.append(readout);

  // Containment.
  const st = STATUS[cov.condition];
  const panel = h('section', { class: `panel containment containment--${cov.condition}`, 'aria-labelledby': 'cont-h' });
  const word = h('div', { class: 'containment__word', id: 'cont-h' });
  madText(word, st.word.toUpperCase());
  panel.append(h('div', { class: 'containment__label' }, 'Containment'), word);
  const lines = h('div', { class: 'containment__lines' });
  const now = app.now;
  if (cov.condition === 'unstable' && (cov.deadline || cov.graceStart)) {
    const deadline = cov.deadline;
    lines.append(
      h('p', { class: 'strong' }, `${cov.arrears} tribute${cov.arrears === 1 ? '' : 's'} outstanding.`),
      deadline ? h('p', {}, `Grace period: ${untilText(deadline - now)} left. Deadline ${formatDateTime(deadline, tz)} (${tz.replace(/_/g, ' ')}).`) : h('p', {}, 'Grace clock paused.'),
      h('p', { class: 'small' }, 'Paying the outstanding tributes in time restores containment and keeps your streak. Puzzles, records and progress are never taken away.'),
    );
    const meter = h('div', { class: 'meter meter--grace', role: 'meter', 'aria-label': 'Grace period used', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(cov.severity * 100) });
    meter.append(h('span', { style: `width:${Math.round(cov.severity * 100)}%` }));
    lines.append(meter);
  } else lines.append(h('p', {}, st.line));
  if (cov.current && cov.current.need > 0) {
    const c = cov.current;
    const label = c.kind === 'daily' ? 'Today' : 'This week';
    const done = c.credited >= c.need;
    lines.append(
      h(
        'p',
        { class: done ? 'ok' : '' },
        `${label}: ${Math.min(c.credited, c.need)} of ${c.need} tribute${c.need === 1 ? '' : 's'}${done ? ' paid.' : `. Closes in ${untilText(c.end - now)}.`}`,
      ),
    );
    const pips = h('div', { class: 'pips', 'aria-hidden': 'true' });
    for (let k = 0; k < c.need; k++) pips.append(h('span', { class: k < c.credited ? 'on' : '' }));
    lines.append(pips);
  } else if (cov.pending) {
    lines.append(h('p', {}, `${describePlan(cov.pending.plan)} begins ${formatDateTime(cov.pending.at, cov.pending.tz)}.`));
  }
  const covRow = h(
    'div',
    { class: 'containment__foot' },
    h('span', {}, cov.plan ? describePlan(cov.plan) : 'No covenant'),
    cov.streak || cov.best ? h('span', {}, `Streak ${cov.streak} · best ${cov.best}`) : '',
    h('button', { class: 'link', type: 'button', onclick: () => covenantSheet(app, () => app.render()) }, cov.plan || cov.pending ? 'Change' : 'Make a covenant'),
  );
  panel.append(lines, covRow);
  screen.append(panel);

  // Featured tribute.
  const daily = app.daily();
  const key = puzzleKey(daily.ritual.id, daily.puzzle);
  const inProgress = app.save.sessions[key];
  const feat = h('section', { class: 'panel featured', 'aria-labelledby': 'feat-h' });
  feat.append(
    h('div', { class: 'featured__art', html: RITUAL_ART[daily.ritual.id] ?? '' }),
    h(
      'div',
      { class: 'featured__text' },
      h('p', { class: 'eyebrow', id: 'feat-h' }, daily.solved ? "Today's tribute · paid" : "Today's tribute"),
      h('h2', {}, `${daily.ritual.name}`),
      h('p', { class: 'sub' }, `${daily.ritual.standard} · ${puzzleLabel(daily.puzzle)}`),
    ),
  );
  if (!daily.solved) {
    feat.append(
      h(
        'button',
        { class: 'btn btn--primary btn--wide', type: 'button', onclick: () => app.go({ name: 'play', ritual: daily.ritual.id, puzzle: daily.puzzle.id, daily: true }) },
        inProgress ? 'Continue tribute' : 'Begin tribute',
      ),
    );
  } else {
    const next = app.nextPuzzle(daily.ritual.id, daily.puzzle) ?? app.nextPuzzle(RITUALS[0].id);
    feat.append(h('p', { class: 'small' }, 'The Constant is satisfied for now. More tributes are always accepted.'));
    if (next) feat.append(h('button', { class: 'btn btn--wide', type: 'button', onclick: () => app.go({ name: 'play', ritual: next.ritual.id, puzzle: next.puzzle.id }) }, `Another: ${next.ritual.name} · ${puzzleLabel(next.puzzle)}`));
  }
  screen.append(feat);

  // Continue any other unfinished session.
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
          h('span', { class: 'resume__name' }, `${ritual.name} · ${puzzleLabel(puzzle)}`),
          h('span', { class: 'resume__go', html: ICONS.play }),
        ),
      );
    }
  }

  // Latest transmission.
  const unlocked = LORE.filter((r) => app.save.unlocked[r.id]).sort((a, b) => app.save.unlocked[b.id] - app.save.unlocked[a.id] || b.chrono - a.chrono);
  const latest = unlocked[0];
  if (latest) {
    const unread = !app.save.read[latest.id];
    screen.append(
      h(
        'button',
        { class: `panel transmission ${unread ? 'transmission--new' : ''}`, type: 'button', onclick: () => recordSheet(app, latest.id, () => app.render()) },
        commsArt(),
        h(
          'span',
          { class: 'transmission__text' },
          h('span', { class: 'eyebrow' }, unread ? 'New record' : 'Latest record'),
          h('span', { class: 'transmission__title' }, latest.title),
          h('span', { class: 'transmission__body' }, personalise(latest.body[0], app.callsign)),
        ),
      ),
    );
  } else {
    screen.append(h('section', { class: 'panel transmission transmission--empty' }, commsArt(), h('span', { class: 'transmission__text' }, h('span', { class: 'eyebrow' }, 'Incoming'), h('span', { class: 'transmission__body' }, 'A signal is waiting. Pay your first tribute to decode it.'))));
  }

  // Clearance and contact.
  const nextRecord = LORE.filter((r) => r.unlock.type === 'clearance' && (r.unlock.n ?? 0) > prog.clearance).sort((a, b) => (a.unlock.n ?? 0) - (b.unlock.n ?? 0))[0];
  const clr = h('section', { class: 'panel clearance', 'aria-label': 'Clearance' });
  const pct = nextRecord ? Math.round((prog.clearance / (nextRecord.unlock.n ?? 1)) * 100) : 100;
  clr.append(
    h('div', { class: 'clearance__row' }, h('span', { class: 'k' }, 'Clearance'), h('span', { class: 'v' }, String(prog.clearance))),
    h('div', { class: 'meter', role: 'meter', 'aria-label': 'Progress to next record', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': pct }, h('span', { style: `width:${pct}%` })),
    h('p', { class: 'small' }, nextRecord ? `Next sealed record at ${nextRecord.unlock.n} tributes.` : 'Every clearance record recovered. More are being written.'),
    h('div', { class: 'clearance__row' }, h('span', { class: 'k' }, 'Contact'), h('span', { class: 'v' }, STAGES[prog.stage].name)),
  );
  screen.append(clr);

  // First visit: a gentle welcome, never a wall.
  if (!app.save.profile.onboarded) {
    const welcome = h(
      'section',
      { class: 'panel welcome' },
      artImage('exterior-bg', 'welcome__art', 'min(100vw, 640px)') ?? '',
      h('p', { class: 'eyebrow' }, 'Terminal online'),
      h('p', {}, 'Since the Severance, something has been sending numbers. Each correct answer quiets the hull. Begin with today\'s tribute, or set up the terminal first.'),
      h('div', { class: 'row' }, h('button', { class: 'btn', type: 'button', onclick: () => setupSheet(app, () => app.render()) }, 'Set up terminal')),
    );
    panel.after(welcome);
  }

  // Intercom.
  const intercom = h('div', { class: 'intercom', role: 'status', 'aria-live': 'off' }, h('span', { class: 'intercom__tag' }, 'Intercom'));
  const line = h('span', { class: 'intercom__line' });
  intercom.append(line);
  screen.append(intercom);
  const hour = zoned(now, tz).hh;
  const pool = intercomPool(prog.stage, cov.condition, hour);
  let idx = Math.floor(Math.random() * pool.length);
  const say = () => {
    idx = (idx + 1 + Math.floor(Math.random() * 3)) % pool.length;
    line.classList.remove('intercom__line--on');
    void line.offsetWidth;
    line.textContent = personalise(pool[idx], app.callsign);
    line.classList.add('intercom__line--on');
  };
  say();
  const timer = window.setInterval(say, 9000);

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
      const lines = ['Someone else is using this terminal.', 'You stopped. We did not.', 'Still counting?', `${app.callsign}, the other chair is occupied.`];
      presence.textContent = lines[Math.floor(Math.random() * lines.length)];
      presence.classList.add('presence--on');
      app.sound.play('whisper');
    }
    if (idle === 55) presence.classList.remove('presence--on');
  }, 5000);

  el.append(screen);
  return () => {
    clearInterval(timer);
    clearInterval(idleTimer);
    clearInterval(readTimer);
    window.removeEventListener('pointerdown', bump);
    window.removeEventListener('keydown', bump);
  };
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
