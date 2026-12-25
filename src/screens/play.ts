// A puzzle session: header, board, autosave, timer, hints, help, legend and the
// completion sheet. The board itself belongs to the ritual module.

import { solveLine } from '../content/solve-lines.ts';
import type { App, CompletionResult, Route } from '../app.ts';
import { formatClearance, LORE, personalise } from '../core/progression.ts';
import { dateKey } from '../core/time.ts';
import { GLYPHS } from '../glyphs/glyphs.ts';
import { numeral } from '../glyphs/numerals.ts';
import { findPuzzle, isLab, ritualById } from '../puzzles/registry.ts';
import { controlsHere, kindLabel, puzzleKey, puzzleLabel, type BoardController } from '../puzzles/types.ts';
import { ICONS } from '../ui/art.ts';
import { fmtDuration, h } from '../ui/dom.ts';
import { openSheet, toast } from '../ui/sheet.ts';
import { showRite } from '../ui/first-rite.ts';
import { hasReel } from '../fx/rite-reel.ts';
import { recordSheet } from './archive.ts';
import { deeper, layersIn } from '../core/descent.ts';
import { acceptance, acceptLine } from '../fx/acceptance.ts';
import { alignEntrance, relative, transformConduit, type Sym } from '../puzzles/conduit/transform.ts';
import { hash } from '../core/rng.ts';
import { buzz } from '../core/haptics.ts';
import { UI_HAPTICS } from '../audio/kit.ts';
import { returnFrame, type ReturnFrame } from '../puzzles/return-frame.ts';
import { mountReturn } from '../return/play.ts';
import { finishPage, openTutorial } from '../edition/results.ts';
import { LOGS } from '../content/archive/index.ts';
import { arrowSvg } from '../edition/common.ts';
import { boardHeading, pauseBoard } from '../edition/board.ts';
import { haunt } from '../scares/stage.ts';

/** Results lines shown this session, newest last, so a run of solves does not repeat. */
const RECENT_LINES: string[] = [];

function nextLine(key: string, movement: number, condition: Parameters<typeof solveLine>[2]): string {
  const line = solveLine(key, movement, condition, RECENT_LINES);
  RECENT_LINES.push(line);
  if (RECENT_LINES.length > 8) RECENT_LINES.shift();
  return line;
}

const newId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `s${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`);

const ALLOCATION_TEXT: Record<CompletionResult['allocation'], string> = {
  current: 'Tribute accepted toward your covenant.',
  'catch-up': 'Tribute accepted. A debt is settled.',
  extra: 'Tribute accepted.',
  practice: 'Practice. Already offered.',
};

export function playScreen(app: App, el: HTMLElement, route: Extract<Route, { name: 'play' }>): () => void {
  const found = findPuzzle(route.ritual, route.puzzle);
  if (!found) {
    el.append(h('div', { class: 'screen' }, h('p', {}, 'That tribute could not be found. It may have been withdrawn.'), h('a', { class: 'btn', href: '#/rituals' }, 'Back to rituals')));
    return () => {};
  }
  const { ritual } = found;
  const key = puzzleKey(ritual.id, found.puzzle);
  // A descent layer: how deep, and (Conduit) the turn of the board that puts its entrance where the last line ran out.
  // A saved session keeps the turn it was started with, so its line still fits.
  const prior = app.save.sessions[key];
  const depth = prior?.depth ?? route.depth ?? 1;
  const sym = (ritual.id === 'conduit' ? (prior ? (prior.t ?? 0) : (route.t ?? 0)) : 0) as Sym;
  const puzzle = sym ? transformConduit(found.puzzle as never, sym) : found.puzzle;
  const alreadyPaid = app.progress.solvedKeys.has(key);
  const todayKey = dateKey(app.now, app.tz);
  const isDaily = !!route.daily && app.daily().puzzle.id === puzzle.id && app.daily().ritual.id === ritual.id;

  // Session: resume a saved one or start fresh.
  let saved = app.save.sessions[key];
  let state = saved ? ritual.restoreState(puzzle, saved.state) : null;
  if (!saved || !state) {
    state = ritual.initialState(puzzle);
    saved = { sessionId: newId(), key, startedAt: app.now, elapsedMs: 0, hints: 0, state, updatedAt: app.now, depth: depth > 1 ? depth : undefined, t: sym || undefined };
  }
  const session = saved;
  // Fluency: the mode the session started in; any change marks it mixed (see App.updateSettings).
  session.mode ??= app.settings.numerals;
  if (session.mode !== app.settings.numerals) session.mixed = true;
  // Wrong moves (CompletionRecord.errors): refused Conduit steps; Sudoku and Kakuro digits that differ from the solution.
  session.errors ??= 0;
  session.moves ??= state.order?.length ?? state.path?.length ?? state.history?.length ?? 0;
  const solString = (puzzle as { solution?: unknown }).solution;
  const sol = typeof solString === 'string' ? [...solString].map(Number) : null;
  const valuesOf = (s: unknown) => ((s as { values?: unknown })?.values instanceof Array ? [...(s as { values: number[] }).values] : []);
  let lastValues = valuesOf(state);
  /** The last digit put down: the glyph the acceptance shows. */
  let lastPlaced = 0;
  let placing = false;
  let elapsed = session.elapsedMs;
  let tickFrom = performance.now();
  let finished = false;

  const screen = h('div', { class: `screen play ed-play${depth > 1 ? ` play--deep play--depth-${Math.min(3, depth)}` : ''}${route.depth && !prior ? ' play--descended' : ''}` });
  screen.dataset.ritual = ritual.id;
  const timerEl = h('span', { class: 'timer', 'aria-label': 'Elapsed time' });
  const actions = h('div', { class: 'play__actions' });
  const layer = depth > 1 ? `Layer ${depth} of ${layersIn(ritual.id)}` : '';
  const flag = isLab(ritual.id) ? 'lab' : alreadyPaid ? 'practice' : isDaily ? "today's tribute" : '';
  const kind = kindLabel(ritual, puzzle);
  const detail = [layer, kind, puzzleLabel(puzzle), flag].filter(Boolean).join(' · ');
  const header = boardHeading({
    name: ritual.name, kind, detail,
    number: String(Number(puzzle.id.slice(-3))).padStart(2, '0'),
    timer: app.settings.timer ? timerEl : undefined,
    flag: [layer, flag].filter(Boolean).join(' · '),
    actions, leave, pause,
    lesson: app.save.completions.some((c) => c.ritual === ritual.id) ? undefined : () => watch(openTutorial(app, ritual.id, help)),
  });
  const status = h('p', { class: 'sr-only', role: 'status', 'aria-live': 'polite' });
  const legend = h('div', { class: 'legend legend--strip', hidden: true, 'aria-label': 'Glyph legend' });
  for (const g of GLYPHS) legend.append(h('span', { class: 'legend__item' }, numeral(g.value, app.settings.numerals === 'dialect' ? 'dialect' : 'native', { variant: 'key' }), h('span', { class: 'legend__num' }, String(g.value))));
  const boardWrap = h('div', { class: 'board-wrap' });
  const hintBtn = h('button', { class: 'tool', type: 'button', 'aria-label': 'Listen: a hint reveals one correct step', onclick: () => doHint() }, h('span', { class: 'tool__icon', html: ICONS.hint }), h('span', {}, 'Listen'));
  const legendBtn = h(
    'button',
    { class: 'tool', type: 'button', 'aria-pressed': 'false', onclick: () => toggleLegend() },
    h('span', { class: 'tool__icon', html: ICONS.legend }),
    h('span', {}, 'Legend'),
  );
  const helpBtn = h('button', { class: 'tool', type: 'button', onclick: () => help() }, h('span', { class: 'tool__icon', html: ICONS.help }), h('span', {}, 'Rules'));
  const restartBtn = h('button', { class: 'tool', type: 'button', onclick: () => restart() }, h('span', { class: 'tool__icon', html: ICONS.restart }), h('span', {}, 'Restart'));
  restartBtn.setAttribute('aria-label', 'Restart or wipe this game');
  actions.append(hintBtn, legendBtn, helpBtn, restartBtn);
  if (app.settings.numerals === 'translated') legendBtn.hidden = true;
  screen.append(header, actions, legend, boardWrap, status);
  el.append(screen);

  let wiped = false;
  const persist = () => {
    if (finished || wiped) return;
    // A puzzle only opened and looked at is not an unfinished game: nothing is
    // saved until the first move (or hint), and clearing the board back to empty
    // forgets it again.
    if (ritual.progress(puzzle, state) === 0 && !session.hints) {
      if (app.save.sessions[key]) {
        delete app.save.sessions[key];
        app.persist();
      }
      return;
    }
    session.elapsedMs = elapsed;
    session.state = state;
    session.updatedAt = app.now;
    app.save.sessions[key] = session;
    app.persist();
  };

  const vibrate = (ms: number | number[]) => {
    if (app.settings.haptics) buzz(ms);
  };

  // The surface is optional. If rendering fails, keep the puzzle and its save
  // intact and fall back to the original acceptance.
  let scene: ReturnType<typeof mountReturn> | undefined;
  function visual<T>(draw: () => T): T | undefined {
    try {
      return draw();
    } catch (error) {
      console.warn('Nhuum could not render the board effect.', error);
      scene?.destroy();
      scene = undefined;
      return undefined;
    }
  }
  // Sound only during a puzzle: nothing is ever drawn on the board (docs/SCARES.md).
  const event = haunt(app, 'play', screen);
  let frame: ReturnFrame | undefined;
  const board: BoardController = ritual.mount(boardWrap, {
    puzzle,
    state,
    numerals: app.settings.numerals,
    showConflicts: app.settings.conflicts,
    notesMode: app.settings.notesMode,
    reducedMotion: app.reducedMotion,
    onChange: (s, move) => {
      state = s;
      if (sol) {
        const v = valuesOf(s);
        for (let i = 0; i < v.length; i++) if (v[i] && v[i] !== lastValues[i]) event.placed((lastPlaced = v[i]));
        if (placing) for (let i = 0; i < v.length; i++) if (v[i] && v[i] !== lastValues[i] && v[i] !== sol[i]) session.errors = (session.errors ?? 0) + 1;
        lastValues = v;
      }
      placing = false;
      if (move?.kind === 'restart') session.moves = 0;
      else if (move?.kind !== 'resume' && move?.kind !== 'note') session.moves = (session.moves ?? 0) + 1;
      persist();
      if (scene && !finished) {
        frame = returnFrame(key, ritual.id, puzzle, s, move);
        visual(() => scene?.update(frame!));
      }
    },
    onSolved: () => solved(),
    onFeedback: (kind) => {
      placing = kind === 'place';
      if (kind === 'invalid' && !sol) session.errors = (session.errors ?? 0) + 1;
      const haptic = UI_HAPTICS[kind === 'invalid' ? 'refused' : kind === 'select' ? 'tick' : kind];
      if (haptic) vibrate(haptic);
      app.sound.play(kind === 'select' ? 'click' : kind);
    },
    announce: (t) => (status.textContent = t),
  });

  const grid = boardWrap.querySelector<HTMLElement>('.board');
  if (grid && !isLab(ritual.id)) {
    frame = returnFrame(key, ritual.id, puzzle, state);
    scene = visual(() => mountReturn(app, screen, grid, frame!));
    if (frame.i >= 0) lastPlaced = frame.values[frame.i];
  }

  // A session saved already solved (the page closed mid-celebration) completes now.
  const resumeSolved = ritual.isSolved(puzzle, state) ? window.setTimeout(solved, 0) : 0;

  // Timer: counts only while the page is visible, and not while a reel plays.
  let watching = false;
  let paused = false;
  const tick = () => {
    const nowT = performance.now();
    if (!document.hidden && !finished && !watching && !paused) elapsed += nowT - tickFrom;
    tickFrom = nowT;
    timerEl.textContent = fmtDuration(elapsed);
  };
  tick();
  const timer = window.setInterval(() => {
    tick();
    if (Math.round(elapsed / 1000) % 10 === 0) persist();
  }, 1000);
  const onVis = () => {
    tickFrom = performance.now();
    if (document.hidden) persist();
  };
  document.addEventListener('visibilitychange', onVis);

  function pause() {
    if (paused || watching || finished) return;
    tick();
    paused = true;
    persist();
    pauseBoard({
      resume: () => { tick(); paused = false; },
      restart,
      tutorial: () => watch(openTutorial(app, ritual.id, help)),
      numerals: { label: app.settings.numerals === 'translated' ? 'Station numerals' : 'Plain numbers', swap: swapNumerals },
      quit: leave,
    });
  }

  /** Plain numbers from the pause menu, where people look for them, and back. Settings has every mode. */
  function swapNumerals() {
    const mode = app.settings.numerals === 'translated' ? 'dual' : 'translated';
    app.updateSettings({ numerals: mode });
    session.mixed = true;
    board.setNumerals(mode);
    legendBtn.hidden = mode === 'translated';
    if (legendBtn.hidden) {
      legend.hidden = true;
      legendBtn.setAttribute('aria-pressed', 'false');
    }
    persist();
  }

  function toggleLegend() {
    legend.hidden = !legend.hidden;
    legendBtn.setAttribute('aria-pressed', String(!legend.hidden));
  }

  function doHint() {
    if (finished) return;
    // The board may synchronously finish inside hint(), so count it before
    // the final placement is persisted and the completion record is written.
    session.hints++;
    if (board.hint()) {
      if (finished) return;
      persist();
      app.sound.play('note');
      // The hint arrives through the wall. Never explained.
      const HEARD = [
        'Something in the wall tapped it out. You wrote it down.',
        'A knock, then the number. It was right.',
        'The grille whispered a digit. Logged as a hint.',
        'A mark appeared where you were looking.',
        'Someone on the other side counted it for you.',
        'The answer was already written there, faintly. You traced it.',
      ];
      toast(HEARD[(session.hints - 1) % HEARD.length], 2600);
    } else {
      session.hints--;
      toast('The wall is silent. Nothing left to hear.');
    }
  }

  function help() {
    const body = h('div', { class: 'help' }, h('p', { class: 'lede' }, ritual.summary), h('h3', {}, 'Rules'), h('ul', {}, ...ritual.rules.map((t) => h('li', {}, t))), h('h3', {}, 'Controls'), h('ul', {}, ...controlsHere(ritual.controls).map((t) => h('li', {}, t))));
    body.prepend(h('div', { class: 'row' },
      h('button', { class: 'btn', type: 'button', onclick: () => { sheet.close(); doHint(); } }, 'Listen'),
      !legendBtn.hidden && h('button', { class: 'btn', type: 'button', onclick: () => { sheet.close(); toggleLegend(); } }, 'Legend')));
    body.append(h('p', { class: 'small' }, 'Listen reveals one correct step.'));
    const sheet = openSheet({ title: ritual.name, className: 'sheet--rules', body });
    if (hasReel(ritual.id))
      body.append(h('button', { class: 'btn', type: 'button', onclick: () => (sheet.close(), watch(showRite(app, [ritual.id], { doneLabel: 'Back to puzzle' }))) }, 'Watch it done'));
  }

  function restart() {
    if (finished) return;
    const body = h(
      'div',
      {},
      h('p', {}, 'Restart clears this board. Wipe removes the saved game. Your past solves are safe.'),
    );
    const sheet = openSheet({ title: 'Restart or wipe?', className: 'sheet--reset', body });
    body.append(
      h(
        'div',
        { class: 'row' },
        h('button', { class: 'btn btn--ghost', type: 'button', onclick: () => sheet.close() }, 'Keep going'),
        h(
          'button',
          {
            class: 'btn btn--danger',
            type: 'button',
            onclick: () => {
              board.restart();
              elapsed = 0;
              tickFrom = performance.now();
              session.errors = 0;
              session.moves = 0;
              tick();
              persist();
              sheet.close();
            },
          },
          'Restart',
        ),
        h(
          'button',
          {
            class: 'btn btn--danger',
            type: 'button',
            onclick: () => {
              wiped = true;
              delete app.save.sessions[key];
              app.persist();
              app.flush();
              sheet.close();
              toast('Saved game removed.', 3500);
              app.go({ name: 'terminal' }, true);
            },
          },
          'Wipe this game',
        ),
      ),
    );
  }

  function leave() {
    persist();
    app.flush();
    if (history.length > 1) history.back();
    else app.go({ name: 'terminal' }, true);
  }

  // Only a requested lesson or replay can cover the puzzle.
  const watch = (p: Promise<unknown>) => {
    tick();
    watching = true;
    p.finally(() => {
      tick();
      watching = false;
    });
  };
  let resultsTimer = 0;
  function solved() {
    if (finished) return;
    tick();
    finished = true;
    event.stop();
    const pureMode = !session.mixed && session.mode === app.settings.numerals ? session.mode : null;
    const firstToday = !app.save.completions.some((c) => c.eligible && c.at < app.now && dateKey(c.at, app.tz) === todayKey && c.sessionId !== session.sessionId);
    const result = app.complete(ritual, puzzle, { sessionId: session.sessionId, elapsedMs: elapsed, hints: session.hints, daily: isDaily ? todayKey : undefined, errors: session.errors, pureMode, depth });
    screen.classList.add('play--solved');
    const showResults = () => completionSheet(app, result, ritual.id, found!.puzzle, { depth, exit: exitPoint(), grid, moves: session.moves ?? 0 });
    const pref = app.settings.acceptance;
    // Full on the day's first tribute and on every deeper layer; short otherwise (Settings can fix it either way).
    const eligible = result.allocation !== 'practice';
    const length = pref === 'full' ? 'full' : pref === 'short' ? 'short' : (eligible && firstToday) || depth > 1 ? 'full' : 'short';
    const onBeat = () => vibrate(depth > 1 ? [18, 70, 12] : 18);
    const done = () => {
      if (!accepted) return;
      app.sound.play('complete');
      showResults();
    };
    // Record the solved route immediately after the gameplay save, even for
    // quiet sessions. A missing effect can never block the next puzzle.
    const motionOff = pref === 'off' || app.reducedMotion;
    const sequence = frame && visual(() => scene?.finish(frame!, {
      length: motionOff ? 'off' : length,
      durationMs: motionOff ? 0 : length === 'full' ? 4800 : 1550,
      depth,
      practice: !eligible,
      onBeat,
    }));
    if (motionOff) {
      vibrate([20, 80, 20]);
      done();
      return;
    }
    if (sequence) {
      vibrate(length === 'full' ? 18 : 10);
      void sequence.then(done, done);
      return;
    }
    const conduitEnd = (puzzle as { checkpoints?: Record<number, number> }).checkpoints;
    const glyph = lastPlaced || (conduitEnd ? Math.max(...Object.values(conduitEnd)) : 0) || 1;
    resultsTimer = window.setTimeout(() => {
      app.sound.accept(depth, length);
      vibrate(length === 'full' ? [30, 60, 90] : [20, 60, 40]);
      acceptance({
        glyph,
        dialect: app.settings.numerals === 'dialect',
        length,
        depth,
        reduced: app.reducedMotion,
        board: grid,
        line: acceptLine(depth, hash(key)),
        onBeat,
      }).then(done, done);
    }, 280);
  }
  let accepted = true;

  /** Where the Conduit line ran out, 0–1 each way (the next layer's entrance goes there). */
  function exitPoint(): [number, number] | undefined {
    const p = puzzle as { rows?: number; cols?: number; solution?: unknown };
    if (ritual.id !== 'conduit' || !Array.isArray(p.solution)) return undefined;
    return relative(p.rows!, p.cols!, (p.solution as number[])[(p.solution as number[]).length - 1]);
  }

  return () => {
    // Leaving before the results panel appears must not leave it to open over the next screen.
    clearTimeout(resultsTimer);
    clearTimeout(resumeSolved);
    accepted = false;
    event.stop();
    scene?.destroy();
    persist();
    board.destroy();
    clearInterval(timer);
    document.removeEventListener('visibilitychange', onVis);
  };
}

function completionSheet(app: App, res: CompletionResult, ritualId: string, puzzle: { id: string; difficulty: string; v: number }, run: { depth: number; exit?: [number, number]; grid: HTMLElement | null; moves: number }) {
  const r = res.record;
  const body = h('div', { class: 'complete' });
  body.append(
    // The line varies with Movement and covenant state, fixed per puzzle key (src/content/solve-lines.json).
    h('p', { class: 'complete__sub' }, isLab(ritualId) ? 'Practice complete.' : res.allocation === 'practice' ? 'The Constant has seen this one before.' : nextLine(r.key, app.progress.movement, app.covenant.condition)),
  );
  const stats = h('dl', { class: 'stats' });
  const stat = (k: string, v: string) => stats.append(h('div', {}, h('dt', {}, k), h('dd', {}, v)));
  if (!run.grid) stat('Time', fmtDuration(r.elapsedMs));
  stat('Hints', String(r.hints));
  if (run.depth > 1) stat('Depth', `Layer ${run.depth} of ${layersIn(ritualId)}`);
  stat('Clearance', res.allocation === 'practice' ? formatClearance(app.progress.clearance) : `${formatClearance(res.before.clearance)} → ${formatClearance(app.progress.clearance)}`);
  if (app.covenant.plan && (app.covenant.plan.kind === 'daily' || app.covenant.plan.kind === 'weekly')) stat('Streak', String(app.covenant.streak));
  const sworn = (p: { kind: string } | null | undefined) => p?.kind === 'daily' || p?.kind === 'weekly';
  const bound = sworn(app.covenant.plan) || sworn(app.covenant.pending?.plan);
  const allocText = res.allocation === 'extra' && !bound ? 'Tribute received.' : ALLOCATION_TEXT[res.allocation];
  body.append(stats, h('p', { class: 'complete__alloc' }, isLab(ritualId) ? 'Lab puzzles do not count as tributes.' : allocText));
  // The day's seals: which one this pressed, and the quiet when all three are.
  const seals = app.seals();
  const pressed = seals.find((x) => x.at === res.record.at && x.by === ritualId);
  if (res.record.eligible && pressed) {
    const n = seals.filter((x) => x.sealed).length;
    body.append(h('p', { class: 'complete__seal' }, n === seals.length ? 'Three of three. It is appeased, for today.' : `Seal ${n} of ${seals.length}.`));
  }
  // The seal is pressed a beat after the panel opens; any recovered record types itself out after that.
  const feel = (p: number | number[] | undefined) => p && app.settings.haptics && buzz(p);
  const sealAt = app.reducedMotion ? 0 : 320;
  const sealed = !!(res.record.eligible && pressed);
  if (sealed)
    window.setTimeout(() => {
      app.sound.ui('seal');
      feel(UI_HAPTICS.seal);
    }, sealAt);
  if (app.covenant.condition === 'unstable') body.append(h('p', { class: 'warn' }, `${app.covenant.arrears} tribute${app.covenant.arrears === 1 ? '' : 's'} still outstanding.`));
  if (app.progress.stage > res.before.stage) body.append(h('p', { class: 'complete__stage' }, `Reach · ${app.progress.stageName}`));
  if (app.progress.rank.index > res.before.rank) body.append(h('p', { class: 'complete__stage' }, `Clearance · ${app.progress.rank.name}`));
  let found: HTMLElement | undefined;
  if (res.unlocked.length) {
    window.setTimeout(() => {
      app.sound.ui('teleprinter');
      feel(UI_HAPTICS.teleprinter);
    }, sealed ? sealAt + 850 : sealAt);
    // The day's release, record or log, sits on the solved page itself. Anything more stays below.
    const firstId = run.grid ? res.unlocked[0] : undefined;
    const others = run.grid ? res.unlocked.slice(1) : res.unlocked;
    const log = LOGS.find((x) => x.id === firstId);
    const first = LORE.find((x) => x.id === firstId) ?? log;
    if (first)
      found = h('button', { class: 'ed-found', type: 'button', onclick: () => (log ? app.go({ name: 'log' }) : recordSheet(app, first.id)) },
        h('span', { class: 'ed-found__tag' }, log ? 'Log recovered' : 'Record recovered'),
        h('span', { class: 'ed-found__title' }, first.title),
        h('span', { class: 'ed-found__go', html: arrowSvg, 'aria-hidden': 'true' }));
    const list = h('div', { class: 'unlocks' }, h('p', { class: 'eyebrow' }, others.length === 1 ? 'Record recovered' : 'Records recovered'));
    for (const id of others) {
      const rec = LORE.find((x) => x.id === id);
      if (!rec) continue;
      list.append(
        h(
          'button',
          { class: 'unlock', type: 'button', onclick: () => recordSheet(app, id) },
          h('span', { class: 'unlock__title' }, rec.title),
          h('span', { class: 'unlock__line' }, personalise(rec.body[0], app.callsign)),
        ),
      );
    }
    if (list.children.length > 1) body.append(list);
  }
  // The first of a kind today leads on to the day's next open seal, so a new
  // player meets a different puzzle rather than the same one again. After that,
  // Next stays with the kind being played.
  const same = app.nextPuzzle(ritualId, puzzle as never);
  const openSeal = r.eligible && pressed && run.depth === 1 ? seals.find((x) => !x.sealed) : undefined;
  const today = app.daily();
  const turn = !openSeal ? null : today.ritual.id === openSeal.ritual && !today.solved ? { ...today, daily: true } : app.nextPuzzle(openSeal.ritual);
  const next = turn ?? same;
  const row = h('div', { class: 'row row--stack' });
  const sheet = openSheet({ title: 'Puzzle solved', body, className: 'sheet--complete' });
  // The descent: a harder layer of the same ritual, linked to this one.
  const ritual = ritualById(ritualId);
  const down = ritual ? deeper(ritual, puzzle as never, (q) => app.answered(ritual, q)) : null;
  if (ritual && down) {
    const depth = run.depth + 1;
    const t = ritualId === 'conduit' && run.exit ? alignEntrance(down.puzzle as never, run.exit) : 0;
    row.append(
      h(
        'button',
        {
          class: 'btn btn--primary btn--deeper',
          type: 'button',
          onclick: () => {
            sheet.close();
            descend(app, depth, () => app.go({ name: 'play', ritual: ritualId, puzzle: down.puzzle.id, depth, t: t || undefined }, true));
          },
        },
        h('span', { class: 'btn__eyebrow' }, `Go deeper · layer ${depth} of ${layersIn(ritualId)}`),
        h('span', {}, `${ritual.variantOf ? kindLabel(ritual, down.puzzle) : ritual.standard} · ${puzzleLabel(down.puzzle)}${app.answered(ritual, down.puzzle) ? ' · practice' : ''}`),
      ),
    );
  } else if (run.depth > 1) body.append(h('p', { class: 'complete__stage' }, 'The lowest layer.'));
  const forward = next ? h(
        'button',
        {
          class: down ? 'btn' : 'btn btn--primary',
          type: 'button',
          onclick: () => {
            sheet.close();
            app.go({ name: 'play', ritual: next.ritual.id, puzzle: next.puzzle.id, daily: (next as { daily?: boolean }).daily }, true);
          },
        },
        `Next: ${next.ritual.name} · ${next.ritual.variantOf ? `${kindLabel(next.ritual, next.puzzle)} · ` : ''}${puzzleLabel(next.puzzle)}`,
      ) : undefined;
  if (forward && next) {
    forward.dataset.kind = kindLabel(next.ritual, next.puzzle).replace(/^(Quick|Classic) /, '');
    row.append(forward);
  }
  if (turn && same)
    row.append(h('button', { class: 'btn', type: 'button', onclick: () => {
      sheet.close();
      app.go({ name: 'play', ritual: same.ritual.id, puzzle: same.puzzle.id }, true);
    } }, `Another ${kindLabel(same.ritual, same.puzzle).replace(/^(Quick|Classic) /, '')}`));
  row.append(
    h(
      'button',
      {
        class: 'btn',
        type: 'button',
        onclick: () => {
          sheet.close();
          app.go({ name: 'terminal' }, true);
        },
      },
      'Home',
    ),
  );
  // The main action moves onto the solved board. Keep the other routes before any records.
  body.insertBefore(row, body.querySelector('.unlocks'));
  if (run.grid) finishPage(app, r, run.grid, run.moves, body, sheet.el, forward, found);
}

/**
 * Going down a layer: the room drops away under you and the next board rises
 * out of the dark (the rise is the .play--descended class on the new screen).
 */
function descend(app: App, depth: number, go: () => void) {
  if (app.reducedMotion) return go();
  const veil = h('div', { class: 'descend', 'aria-hidden': 'true' }, h('span', { class: 'descend__mark' }, `LAYER ${depth}`));
  document.body.append(veil);
  app.sound.play('unlock');
  document.querySelector('.screen.play')?.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(-6%) scale(0.94)', opacity: 0 }], { duration: 700, easing: 'cubic-bezier(0.55, 0, 0.9, 0.4)', fill: 'forwards' });
  veil.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 650, fill: 'forwards' }).finished.then(() => {
    go();
    veil.animate([{ opacity: 1 }, { opacity: 0 }], { delay: 350, duration: 900, fill: 'forwards' }).finished.then(() => veil.remove());
  });
}
