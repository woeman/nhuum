// A month in the life of a player: drives the built site day by day with a
// fake clock, solving real puzzles by tapping and dragging, and writes what
// the player saw each day (screenshots plus a JSON log).
//
//   npx vite preview --port 4173 &
//   node scripts/month-sim.cjs <steady|lapser|binger> <outDir> [days] [baseUrl]
//
// Each player is one long run; start all three at once, in separate processes.
// The same month without a browser, in seconds: tests/pacing.test.ts.
//
// steady  makes a daily covenant and presses the first open seal once a day.
// lapser  makes a daily covenant, then skips days: inside the grace, then past it.
// binger  presses all three seals and goes to the bottom of each descent.
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

const BANKS = Object.fromEntries(['tribute', 'order', 'conduit', 'precedence'].map((r) => [r, require(`../src/content/banks/${r}.json`).puzzles]));
const recs = {};
for (const dir of fs.readdirSync(path.join(__dirname, '../src/content/archive/packages')).sort()) {
  const base = path.join(__dirname, '../src/content/archive/packages', dir);
  for (const f of ['records.json', 'logs.json']) {
    const file = path.join(base, f);
    if (!fs.existsSync(file)) continue;
    const j = require(file);
    for (const r of j.records ?? j.logs ?? []) recs[r.id] = { pkg: dir, title: r.title ?? r.heading ?? r.id, kind: f === 'logs.json' ? 'log' : 'record', unlock: r.unlock };
  }
}

const who = process.argv[2] || 'steady';
const out = process.argv[3] || 'sim-out';
const DAYS = Number(process.argv[4] || 30);
const base = process.argv[5] || 'http://localhost:4173/';
const TZ = 'Australia/Sydney';
// Day 1 is Monday 30 Nov 2026, play at 20:00 Sydney (09:00 UTC).
const DAY1 = Date.UTC(2026, 10, 30, 9, 0, 0);
const DAY = 86_400_000;

// Which days each player opens the app, and how many seals / layers they take.
const PLAN = {
  steady: (d) => ({ play: true, seals: 1, deep: false }),
  // Plays 1–4, misses 5–8 (inside the grace), catches up on 9, plays 10–13,
  // misses 14–24 (past the grace), comes back 25 and plays most days after.
  lapser: (d) => {
    if ((d >= 5 && d <= 8) || (d >= 14 && d <= 24) || d === 28) return { play: false };
    return { play: true, seals: d === 9 ? 3 : 1, deep: d === 9, catchUp: d === 9 };
  },
  binger: (d) => ({ play: true, seals: 3, deep: true }),
}[who];

fs.mkdirSync(out, { recursive: true });

function mapCell(rows, cols, t, r, c) {
  if (t >= 4) c = cols - 1 - c;
  let R = rows;
  let C = cols;
  for (let k = 0; k < t % 4; k++) {
    [r, c] = [c, R - 1 - r];
    [R, C] = [C, R];
  }
  return { r, c, rows: R, cols: C };
}

(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  // Reduced motion skips the finales: this run is about what arrives when, and they take most of its time.
  const ctx = await b.newContext({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, timezoneId: TZ, locale: 'en-AU' });
  const p = await ctx.newPage();
  const log = [];
  let today = null;
  const errors = [];
  p.on('pageerror', (e) => errors.push(`${today?.day}: ${e.message}`));
  p.on('console', (m) => m.type() === 'error' && errors.push(`${today?.day} console: ${m.text()}`));
  p.on('request', (r) => {
    const u = r.url();
    if (today && /\/(audio|art\/window)\/[^?]+\.(mp3|m4a|mp4|ogg|webm)/.test(u)) today.media.add(u.replace(/^.*\/(audio|art)\//, '$1/'));
  });
  await p.clock.install({ time: DAY1 });

  const save = () => p.evaluate(() => JSON.parse(localStorage.getItem('nhuum.save.v1') || 'null'));
  const shot = async (name, full = false) => {
    const f = `d${String(today.day).padStart(2, '0')}-${name}.png`;
    await p.screenshot({ path: path.join(out, f), fullPage: full });
    today.shots.push(f);
  };
  const text = (sel) => p.locator(sel).first().innerText({ timeout: 1500 }).catch(() => '');

  async function solveHere() {
    const hash = await p.evaluate(() => location.hash);
    const m = hash.match(/#\/play\/([^/]+)\/([^?]+)(?:\?(.*))?/);
    if (!m) throw new Error(`not on a board: ${hash}`);
    const [, ritual, pid, q] = m;
    const qs = new URLSearchParams(q || '');
    await p.waitForSelector('.board', { timeout: 8000 });
    // A deeper layer rises into place: wait until the board stops moving, or a drag misses its cells.
    await p.waitForFunction(() => {
      const box = document.querySelector('.board').getBoundingClientRect();
      const at = `${box.x},${box.y},${box.width}`;
      const still = window.__boardAt === at;
      window.__boardAt = at;
      return still && !document.querySelector('.descend');
    }, null, { polling: 150, timeout: 10000 });
    const pz = BANKS[ritual].find((x) => x.id === pid);
    const title = await text('.play__title');
    if (ritual === 'conduit') {
      const t = Number(qs.get('t') || 0);
      let rows = pz.rows;
      let cols = pz.cols;
      let sol = pz.solution;
      if (t) {
        const s0 = mapCell(pz.rows, pz.cols, t, 0, 0);
        rows = s0.rows;
        cols = s0.cols;
        sol = pz.solution.map((i) => {
          const mm = mapCell(pz.rows, pz.cols, t, Math.floor(i / pz.cols), i % pz.cols);
          return mm.r * cols + mm.c;
        });
      }
      const box = await p.locator('.board--conduit').boundingBox();
      const at = (i) => ({ x: box.x + ((i % cols) + 0.5) * (box.width / cols), y: box.y + (Math.floor(i / cols) + 0.5) * (box.height / rows) });
      const s = at(sol[0]);
      await p.mouse.move(s.x, s.y);
      await p.mouse.down();
      for (const c of sol.slice(1)) {
        const pt = at(c);
        await p.mouse.move(pt.x, pt.y, { steps: 3 });
      }
      await p.mouse.up();
    } else {
      const cells = ritual === 'tribute' ? [...pz.layout].map((c, i) => (c === '.' ? i : -1)) : [...pz.givens].map((c, i) => (c === '0' ? i : -1));
      for (const i of cells.filter((i) => i >= 0)) {
        await p.click(`.board [data-i="${i}"]`);
        await p.keyboard.press(String(pz.solution[i]));
      }
    }
    // The finale plays over the solved board; Escape goes straight to the results.
    await p.waitForSelector('.return-finale, .sheet--complete', { timeout: 20000 });
    if (await p.locator('.return-finale').count()) await p.keyboard.press('Escape');
    await p.waitForSelector('.sheet--complete', { timeout: 20000 });
    await p.waitForTimeout(400);
    const sheet = await text('.sheet--complete');
    return { ritual, pid, title: title.replace(/\s+/g, ' ').trim(), sheet };
  }

  async function terminalState() {
    await p.waitForSelector('.seals__row', { timeout: 10000 });
    await p.waitForTimeout(300);
    return p.evaluate(() => {
      const t = (s) => document.querySelector(s)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
      return {
        seals: [...document.querySelectorAll('.seal')].map((s) => `${s.dataset.ritual}${s.classList.contains('seal--sealed') ? ':sealed' : ''}`),
        title: t('.ed-title-action'),
        head: t('.ed-today-heading'),
        containment: t('.containment'),
        lapse: t('.ed-lapse'),
        crew: t('.ed-crew .v'),
        journal: t('.ed-journal'),
        murmured: t('.ed-overheard:not(.ed-notice)'),
        notice: t('.ed-notice'),
        condition: document.documentElement.dataset.condition,
        stage: document.documentElement.dataset.stage,
        appeased: !!document.querySelector('.terminal--appeased'),
      };
    });
  }

  async function makeCovenant() {
    await p.click('.ed-plan');
    await p.waitForSelector('.covenant');
    await p.click('.choice[data-c="daily"]');
    await shot('covenant-sheet');
    await p.click('.covenant .btn--primary');
    await p.waitForTimeout(400);
    today.events.push('made a daily covenant');
  }

  let lastUnlocked = {};
  for (let day = 1; day <= DAYS; day++) {
    const plan = PLAN(day);
    const at = DAY1 + (day - 1) * DAY;
    await p.clock.setSystemTime(at);
    if (!plan.play) {
      log.push({ day, date: new Date(at).toISOString().slice(0, 10), played: false });
      continue;
    }
    today = { day, date: new Date(at + 11 * 3600e3).toISOString().slice(0, 10), played: true, media: new Set(), shots: [], events: [], solves: [] };
    await p.goto(base + '#/terminal');
    if (day > 1) await p.reload();
    const s0 = await save();
    if (day === 1 && s0) throw new Error('expected a fresh save');
    today.before = await terminalState();
    await shot('home');
    // The home below the title page: seals, covenant, records.
    await shot('home-full', true);

    // Every player turns the sound on the first time (it starts off).
    if (day === 1) {
      await p.click('.sound-toggle');
      today.events.push('sound on');
    }
    // Player B and A swear a daily covenant on day 1, after looking around.
    if (day === 1 && who !== 'binger') await makeCovenant();

    const sealsToPay = plan.seals;
    for (let k = 0; k < sealsToPay; k++) {
      await p.goto(base + '#/terminal');
      await p.waitForSelector('.seals__row');
      const open = p.locator('.seal--open').first();
      if (!(await open.count())) {
        // All three pressed: the lapser catches up with puzzles from the Rituals screen.
        break;
      }
      await open.click();
      let depth = 1;
      for (;;) {
        const r = await solveHere();
        r.depth = depth;
        today.solves.push(r);
        if (today.solves.length === 1) await shot('results-first');
        const deeper = p.locator('.sheet--complete .btn--deeper');
        if (plan.deep && (await deeper.count())) {
          await deeper.click();
          depth++;
          await p.waitForFunction((d) => location.hash.includes(`depth=${d}`), depth, { timeout: 8000 });
          continue;
        }
        break;
      }
      await p.keyboard.press('Escape');
    }
    // Catching up arrears: one more of each ritual from the Rituals screen.
    if (plan.catchUp) {
      for (const rid of ['tribute', 'order', 'conduit']) {
        const sv = await save();
        const done = new Set(sv.completions.map((c) => `${c.ritual}:${c.puzzleId}`));
        const pz = BANKS[rid].find((x) => x.difficulty === 'easy' && !done.has(`${rid}:${x.id}`) && (rid !== 'order' || x.id.startsWith('order-6')));
        await p.goto(base + `#/play/${rid}/${pz.id}`);
        const r = await solveHere();
        r.depth = 1;
        r.catchUp = true;
        today.solves.push(r);
        await p.keyboard.press('Escape');
      }
    }

    await p.goto(base + '#/terminal');
    today.after = await terminalState();
    await shot('home-after');
    const sv = await save();
    const fresh = Object.keys(sv.unlocked).filter((id) => !lastUnlocked[id]);
    today.released = fresh.map((id) => ({ id, ...recs[id] }));
    lastUnlocked = { ...sv.unlocked };
    today.held = Object.keys(sv.flags).filter((f) => f.startsWith('due:')).map((f) => f.slice(4));
    today.clearance = sv.completions.filter((c) => c.eligible).reduce((a, c) => a + (c.depth > 1 ? 0.5 : 1), 0);
    today.completions = sv.completions.length;

    // Read the new record, if any, the way a player would (marks it read).
    const rec = today.released.find((r) => r.kind === 'record');
    if (rec) {
      await p.goto(base + `#/archive/${rec.id}`);
      await p.waitForSelector('.sheet--record', { timeout: 5000 }).catch(() => {});
      await p.waitForTimeout(300);
      await shot('record');
      today.recordText = (await text('.sheet--record')).slice(0, 1200);
    }
    if (today.released.some((r) => r.kind === 'log') || day % 10 === 0 || day === 1) {
      await p.goto(base + '#/log');
      await p.waitForTimeout(700);
      await shot('log');
      if (day % 10 === 0) today.logText = (await text('#main')).slice(0, 3000);
    }
    if (day % 10 === 0 || day === 1) {
      await p.goto(base + '#/archive');
      await p.waitForSelector('.records', { timeout: 5000 }).catch(() => {});
      await p.waitForTimeout(500);
      await shot('archive');
      today.archiveText = (await text('#main')).slice(0, 4000);
    }
    today.media = [...today.media];
    log.push(today);
    fs.writeFileSync(path.join(out, `${who}.json`), JSON.stringify({ who, errors, log }, null, 1));
    console.log(`day ${day}: ${today.solves.length} solves, clearance ${today.clearance}, released ${today.released.map((r) => r.id).join(',') || '-'}, cond ${today.after.condition}, crew ${today.after.crew}, stage ${today.after.stage}, ${today.after.seals.join(' ')}${today.before.lapse ? ' LAPSE LINE' : ''}`);
  }

  fs.writeFileSync(path.join(out, `${who}.json`), JSON.stringify({ who, errors, log }, null, 1));
  console.log(errors.length ? errors.slice(0, 20) : 'no page errors');
  await b.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
