// End-to-end checks in a real browser against the built site:
// solve a Kakuro by tapping, solve a Conduit by dragging, confirm the
// completion is recorded once, records unlock, and progress survives reload.
//   npx vite preview --port 4173 & node scripts/e2e.cjs [baseUrl] [shotDir]
const { chromium } = require('playwright');
const assert = require('node:assert');
const tribute = require('../src/content/banks/tribute.json');
const conduit = require('../src/content/banks/conduit.json');
const order = require('../src/content/banks/order.json');
const precedenceBank = require('../src/content/banks/precedence.json');
const redactionBank = require('../src/content/banks/redaction.json');
const base = process.argv[2] || 'http://localhost:4173/';
const shots = process.argv[3];

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME_BIN });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: false, colorScheme: 'light', reducedMotion: 'no-preference' });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  // First play goes straight to the board. Lessons are available in Pause.
  const pause = async () => {
    assert.equal(await p.locator('.reel, .ed-lesson').count(), 0, 'no forced lesson');
    await p.click('.ed-playing__icon[aria-label="Pause"]');
    await p.waitForSelector('.sheet--pause');
  };
  const tutorial = async () => {
    await pause();
    await p.click('.ed-pause__item:has-text("How to play")');
  };
  const swapNumerals = async (label) => {
    await pause();
    await p.click(`.ed-pause__item:has-text("${label}")`);
    await p.waitForSelector('.sheet--pause', { state: 'detached' });
  };
  const skipTutorial = async () => {
    await tutorial();
    await p.click('.reel__skip');
    await p.waitForSelector('.reel', { state: 'detached' });
  };
  const snap = async (name) => shots && p.screenshot({ path: `${shots}/e2e-${name}.png` });

  const returnArt = (selector) => p.waitForFunction((selector) => {
    const el = document.querySelector(selector);
    if (!el) return false;
    const c = el.matches('canvas') ? el : el.querySelector('canvas');
    if (!c || !c.width || !c.height || !c.getClientRects().length) return false;
    const box = c.getBoundingClientRect();
    return box.width > 0 && box.height > 0 && getComputedStyle(el).opacity !== '0' && getComputedStyle(c).visibility === 'visible';
  }, selector, { timeout: 8000 });

  // 1. First visit: the title, the first seal and the daily are all the first 6×6 Order.
  await p.goto(base + '#/terminal');
  await p.waitForSelector('.seals');
  assert.equal(await p.locator('.seal--open').count(), 3, 'three open seals on a fresh day');
  assert.equal(await p.getAttribute('.seal >> nth=0', 'data-ritual'), 'order', 'Sudoku first');
  assert.equal(await p.locator('.seal[data-ritual="tribute"]').count(), 0, 'Kakuro rests on day one');
  assert.equal(await p.getAttribute('html', 'data-theme'), 'ink', 'light device defaults to Ink');
  // A stranger is told what the first tap opens, and is not told to continue something.
  assert.match(await p.textContent('.ed-title-action'), /Begin[\s\S]*The Order[\s\S]*Sudoku 6×6/);
  assert.equal((await p.textContent('.ed-links button')).trim(), 'Today');
  await returnArt('.return-orb');
  await snap('terminal-fresh');
  await p.click('.ed-title-action');
  await p.waitForSelector('.board--six');
  assert.match(await p.evaluate(() => location.hash), /order-6e001.*daily/, 'the title opens the featured daily');
  // A Kakuro, resting today, still counts: it stands in for the first open seal.
  await p.goto(base + '#/play/tribute/tribute-e001');
  await p.waitForSelector('.board--kakuro');
  await returnArt('.return-sky');
  assert.equal(await p.locator('.return-sky').first().evaluate((el) => getComputedStyle(el).pointerEvents), 'none', 'weather leaves gestures to the board');
  const hash = await p.evaluate(() => location.hash);
  assert.equal(await p.locator('.ed-first-lesson').count(), 1, 'help offered on a first board');
  const keysAt = async () => (await p.locator('.keypad').boundingBox()).y;
  const keysTop = await keysAt();
  const pid = hash.split('/')[3].split('?')[0];
  const kp = tribute.puzzles.find((x) => x.id === pid);
  // Tap each white cell, then the digit.
  for (let i = 0; i < kp.layout.length; i++) {
    if (kp.layout[i] !== '.') continue;
    await p.click(`.board [data-i="${i}"]`);
    await p.click(`.keypad [data-d="${kp.solution[i]}"]`);
    if (i === kp.layout.indexOf('.')) {
      // Pausing persists the session. Compare its elapsed time across the
      // whole reel, including when the display timer is hidden by default.
      const elapsed = () => p.evaluate(() => Object.values(JSON.parse(localStorage.getItem('nhuum.save.v1')).sessions)[0].elapsedMs);
      await tutorial();
      await p.waitForSelector('.reel .reel__line.is-on', { timeout: 4000 });
      const before = await elapsed();
      await snap('reel-mid');
      await p.waitForSelector('.reel__go', { state: 'visible', timeout: 16000 });
      await snap('reel-end');
      await p.click('.reel__go');
      await p.waitForSelector('.reel', { state: 'detached' });
      await pause();
      await p.waitForTimeout(400); // save debounce
      const after = await elapsed();
      assert.ok(after >= before && after - before < 3000, 'watching the reel did not count as solve time');
      await p.click('.ed-pause__item:has-text("Resume")');
      await p.waitForSelector('.sheet--pause', { state: 'detached' });
    }
  }
  assert.equal(await keysAt(), keysTop, 'the keys stay put while the sums change');
  // The award must already be durable when the player skips the finale.
  await returnArt('.return-finale');
  const credited = await p.evaluate(() => JSON.parse(localStorage.getItem('nhuum.save.v1')).completions);
  assert.equal(credited.length, 1, 'committed before the finale exits');
  await p.keyboard.press('Escape');
  await p.waitForSelector('.return-finale', { state: 'detached', timeout: 3000 });
  await p.waitForSelector('.sheet--complete', { timeout: 3000 });
  const done = await p.textContent('.sheet--complete');
  assert.match(done, /Puzzle solved/);
  // The solved board is really there, at a readable size, on every results page.
  const reviewed = async () => (await p.locator('.ed-review .board').boundingBox()).width;
  assert.ok(await reviewed() > 180, 'solved board shown');
  // The first of a kind today leads on to a different puzzle, and says which.
  assert.match(await p.textContent('.ed-ending .ed-primary'), /Next[\s\S]*Number path/);
  await p.waitForSelector('.ed-ending .ed-measures');
  assert.match(done, /Record recovered/);
  const foundBox = await p.locator('.ed-found').boundingBox();
  assert.ok(foundBox && foundBox.y + foundBox.height < 844, 'the recovered record is in the first view');
  await p.click('.ed-found');
  await p.waitForSelector('.sheet--record');
  await p.keyboard.press('Escape');
  await p.waitForSelector('.sheet--record', { state: 'detached' });
  assert.match(done, /0 → 1/);
  await snap('kakuro-complete');
  await p.click('.sheet--complete .btn:has-text("Home")');
  await p.waitForSelector('.terminal');
  assert.equal(await p.locator('.seal--sealed[data-ritual="order"]').count(), 1, 'Kakuro pressed the first open seal');
  assert.equal(await p.locator('.seal--open').count(), 2, 'two seals still open');
  assert.match(await p.textContent('.ed-title-action'), /Begin/, 'nothing open, nothing to continue');
  await snap('terminal-after');
  const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('nhuum.save.v1')));
  assert.equal(saved.completions.length, 1, 'one completion recorded');
  assert.equal(saved.completions[0].sessionId, credited[0].sessionId, 'skip preserves the original award');
  assert.equal(await p.locator('.return-sky, .return-finale').count(), 0, 'no puzzle layers left on the terminal');
  assert.equal(saved.completions[0].eligible, true);
  assert.ok(saved.unlocked['tn-001'], 'first story record unlocked');
  assert.ok(!saved.unlocked['ri-tribute'], 'one release a day: the ritual record waits');
  assert.equal(Object.keys(saved.unlocked).length, 1, 'only one entry released today');
  assert.equal(saved.epoch, 1, 'save carries the wipe epoch');

  // 2. Replaying the same puzzle is practice and does not count twice.
  await p.goto(base + `#/play/tribute/${pid}`);
  await p.waitForSelector('.board--kakuro');
  assert.match(await p.textContent('.ed-playing__tail'), /practice/i);
  for (let i = 0; i < kp.layout.length; i++) {
    if (kp.layout[i] !== '.') continue;
    await p.click(`.board [data-i="${i}"]`);
    await p.keyboard.press(String(kp.solution[i]));
  }
  await p.waitForSelector('.sheet--complete', { timeout: 12000 });
  assert.match(await p.textContent('.sheet--complete'), /Practice/);
  const saved2 = await p.evaluate(() => JSON.parse(localStorage.getItem('nhuum.save.v1')));
  assert.equal(saved2.completions.filter((c) => c.eligible).length, 1, 'replay not eligible');
  await p.keyboard.press('Escape');

  // 3. Conduit by dragging along the solution.
  const cp = conduit.puzzles.find((x) => x.id === 'conduit-e001');
  await p.goto(base + '#/play/conduit/conduit-e001');
  await p.waitForSelector('.board--conduit');
  await skipTutorial();
  await p.waitForTimeout(400);
  const box = await p.locator('.board--conduit').boundingBox();
  const at = (i) => ({ x: box.x + ((i % cp.cols) + 0.5) * (box.width / cp.cols), y: box.y + (Math.floor(i / cp.cols) + 0.5) * (box.height / cp.rows) });
  const start = at(cp.solution[0]);
  await p.mouse.move(start.x, start.y);
  await p.mouse.down();
  for (const c of cp.solution.slice(1)) {
    const pt = at(c);
    await p.mouse.move(pt.x, pt.y, { steps: 3 });
  }
  await p.mouse.up();
  await snap('conduit-drawn');
  await p.waitForSelector('.sheet--complete', { timeout: 12000 }); // after the acceptance (about 5–7 s)
  assert.equal(await p.locator('.ed-found').count(), 0, 'one release a day');
  assert.ok(await reviewed() > 180, 'solved board shown without a record too');
  await snap('conduit-complete');
  await p.keyboard.press('Escape');

  // 4. Sudoku progress survives a reload; conflicts are marked.
  const sp = order.puzzles.find((x) => x.id === 'order-e001');
  await p.goto(base + '#/play/order/order-e001');
  await p.waitForSelector('.board--entry');
  await tutorial();
  await p.waitForSelector('.ed-lesson .ed-mini-hint');
  for (let step = 0; step < 3; step++) await p.click('.ed-lesson .ed-primary');
  await p.waitForSelector('.ed-lesson', { state: 'detached' });
  const empties = [...sp.givens].map((c, i) => (c === '0' ? i : -1)).filter((i) => i >= 0);
  await p.click(`.board [data-i="${empties[0]}"]`);
  await p.keyboard.press(sp.solution[empties[0]]);
  await p.click(`.board [data-i="${empties[1]}"]`);
  await p.keyboard.press('n');
  await p.keyboard.press('3');
  await p.keyboard.press('5');
  await p.waitForTimeout(400);
  await p.reload();
  await p.waitForSelector('.board--entry');
  const label0 = await p.getAttribute(`.board [data-i="${empties[0]}"]`, 'aria-label');
  const label1 = await p.getAttribute(`.board [data-i="${empties[1]}"]`, 'aria-label');
  assert.match(label0, new RegExp(`, ${sp.solution[empties[0]]}$`));
  assert.match(label1, /notes 3 5/);
  // A deliberate conflict: place a given's digit in its row.
  const row0 = empties.find((i) => Math.floor(i / 9) === Math.floor(empties[2] / 9) && i !== empties[2]);
  const givenInRow = [...sp.givens].find((c, i) => c !== '0' && Math.floor(i / 9) === Math.floor(empties[2] / 9));
  await p.click(`.board [data-i="${empties[2]}"]`);
  await p.keyboard.press(givenInRow);
  assert.ok(await p.locator('.cell--conflict').count() >= 2, 'conflict marked');
  await p.keyboard.press('Control+z');
  assert.equal(await p.locator('.cell--conflict').count(), 0, 'undo removes conflict');
  await snap('sudoku-progress');
  void row0;

  // 4b. The quick 6×6 Order: a six-key keypad, 7–9 refused, solved by tapping, recorded once.
  const q = order.puzzles.find((x) => x.id === 'order-6e001');
  await p.goto(base + '#/play/order/order-6e001');
  await p.waitForSelector('.board--six');
  // Plain numbers are one tap from the pause menu, and so is the way back.
  const glyphs = () => p.locator('.board .cell .glyph').count();
  assert.ok(await glyphs() > 0, 'symbols by default');
  await swapNumerals('Plain numbers');
  assert.equal(await glyphs(), 0, 'plain numbers on the board');
  await swapNumerals('Station numerals');
  assert.ok(await glyphs() > 0, 'symbols again');
  assert.equal(await p.locator('.keypad .key').count(), 6, 'six keys');
  assert.match(await p.textContent('.play__title'), /Quick Sudoku 6×6/);
  const before6 = await p.evaluate(() => JSON.parse(localStorage.getItem('nhuum.save.v1')).completions.length);
  const open6 = [...q.givens].map((c, i) => (c === '0' ? i : -1)).filter((i) => i >= 0);
  await p.click(`.board [data-i="${open6[0]}"]`);
  await p.keyboard.press('8');
  assert.match(await p.getAttribute(`.board [data-i="${open6[0]}"]`, 'aria-label'), /empty/, '8 is not a 6×6 digit');
  for (const i of open6) {
    await p.click(`.board [data-i="${i}"]`);
    await p.click(`.keypad .key[data-d="${q.solution[i]}"]`);
  }
  await p.waitForSelector('.sheet--complete', { timeout: 12000 });
  await snap('sudoku6-complete');
  const after6 = await p.evaluate(() => JSON.parse(localStorage.getItem('nhuum.save.v1')).completions);
  assert.equal(after6.length, before6 + 1, '6×6 completion recorded once');
  assert.equal(after6[after6.length - 1].key, 'order:order-6e001@1');
  // The descent: a quick 6×6 leads down to a classic 9×9, layer 2 of 3.
  assert.match(await p.textContent('.sheet--complete .btn--deeper'), /layer 2 of 3[\s\S]*Classic Sudoku 9×9/i);
  await p.keyboard.press('Escape');

  // 4c. Kakuro, Conduit and Order all paid today: all three seals pressed, the day appeased.
  await p.goto(base + '#/terminal');
  await p.waitForSelector('.seals');
  assert.equal(await p.locator('.seal--sealed').count(), 3, 'three seals pressed');
  assert.ok(await p.locator('.terminal--appeased').count(), 'terminal appeased');
  await snap('terminal-appeased');

  // 4d. The Precedence, the fourth ritual: listed in Rituals, its optional reel, symbol, animated board and finale and the descent 5×5 → 6×6.
  await p.goto(base + '#/rituals');
  await p.waitForSelector('#ritual-precedence .level-index__symbol');
  assert.equal(await p.locator('.level-index__link').count(), 4, 'four rituals listed');
  const fp = precedenceBank.puzzles.find((x) => x.id === 'precedence-e001');
  await p.goto(base + '#/play/precedence/precedence-e001');
  {
    await tutorial();
    await p.waitForSelector('.reel .reel__board--precedence', { timeout: 2500 });
    assert.match(await p.textContent('.reel__title'), /Precedence/);
    await p.waitForSelector('.reel .reel__sign.is-clash', { timeout: 8000 });
    await snap('reel-precedence-clash');
    await p.waitForSelector('.reel__go', { state: 'visible', timeout: 12000 });
    await snap('reel-precedence-end');
    await p.click('.reel__go');
    await p.waitForSelector('.reel', { state: 'detached', timeout: 3000 });
  }
  await p.waitForSelector('.board--futoshiki');
  await returnArt('.return-sky');
  assert.equal(await p.locator('.keypad .key').count(), 5, 'five keys on a 5×5');
  assert.ok((await p.locator('.board__overlay .sign').count()) > 0, 'signs drawn');
  for (const [i, c] of [...fp.givens].entries()) {
    if (c !== '0') continue;
    await p.click(`.board [data-i="${i}"]`);
    await p.click(`.keypad .key[data-d="${fp.solution[i]}"]`);
  }
  await returnArt('.return-finale');
  await p.waitForSelector('.sheet--complete', { timeout: 12000 });
  assert.match(await p.textContent('.sheet--complete .btn--deeper'), /layer 2 of 3/i);
  await snap('precedence-complete');
  await p.click('.sheet--complete .btn--deeper');
  await p.waitForSelector('.board--n6', { timeout: 8000 });
  assert.match(await p.textContent('.play__title'), /Layer 2 of 3/);
  await snap('precedence-layer2');

  // 4e. The Redaction (Hitori) is a lab ritual: shown with ?lab, solved by striking, never counted.
  await p.goto(base + '?lab#/rituals');
  await p.waitForSelector('#ritual-redaction');
  const sealsBefore = await p.evaluate(() => JSON.parse(localStorage.getItem('nhuum.save.v1') || '{}').completions?.filter((c) => c.eligible).length ?? -1);
  const rp = redactionBank.puzzles[0];
  await p.goto(base + `?lab#/play/redaction/${rp.id}`);
  await p.waitForSelector('.board--redaction');
  await skipTutorial();
  assert.match(await p.textContent('.play__title'), /· lab/);
  // A wrong strike first (a lone figure), then undo, then the answer.
  const lone = [...rp.solution].findIndex((x) => x === '0');
  await p.click(`.board [data-i="${lone}"]`);
  assert.match(await p.getAttribute(`.board [data-i="${lone}"]`, 'aria-label'), /struck/);
  await p.click('.tool:has-text("Undo")');
  assert.match(await p.getAttribute(`.board [data-i="${lone}"]`, 'aria-label'), /open/);
  await snap('redaction-start');
  const strikes = [...rp.solution].map((x, i) => (x === '1' ? i : -1)).filter((i) => i >= 0);
  for (const i of strikes.slice(0, -1)) await p.click(`.board [data-i="${i}"]`);
  await snap('redaction-mid');
  await p.click(`.board [data-i="${strikes[strikes.length - 1]}"]`);
  await p.waitForSelector('.sheet--complete', { timeout: 12000 });
  assert.match(await p.textContent('.sheet--complete'), /Lab puzzles do not count as tributes/);
  assert.match(await p.textContent('.sheet--complete .btn--deeper'), /layer 2 of 3/i);
  await snap('redaction-complete');
  const sealsAfter = await p.evaluate(() => JSON.parse(localStorage.getItem('nhuum.save.v1') || '{}').completions?.filter((c) => c.eligible).length ?? -1);
  assert.equal(sealsAfter, sealsBefore, 'a lab solve is not a tribute');
  await p.click('.sheet--complete .btn--deeper');
  await p.waitForSelector('.board--redaction.board--n6', { timeout: 8000 });
  await snap('redaction-layer2');

  await p.goto(base + '?lab=off#/rituals');
  await p.waitForSelector('.level-index__link');
  assert.equal(await p.locator('#ritual-precedence').count(), 1, 'no longer a lab ritual');
  assert.equal(await p.locator('#ritual-redaction').count(), 0, 'the Redaction hides without ?lab');

  // 5. Archive shows recovered records and sealed ones.
  await p.goto(base + '#/archive');
  await p.waitForSelector('.records');
  // Several tributes today, but only one record released.
  assert.equal(await p.locator('.record-row:not(.record-row--sealed)').count(), 1, 'one release a day');
  assert.match(await p.textContent('body'), /Another day/, 'the held queue says so');
  await p.click('.record-row:not(.record-row--sealed)');
  await p.waitForSelector('.sheet--record');
  await p.waitForTimeout(1500);
  await snap('record');

  // 6. Settings replays all four reels; Escape closes; the board reels never replay by themselves.
  await p.goto(base + '#/settings');
  await p.click('summary:has-text("How to play")');
  await p.click('button:has-text("Watch the rituals")');
  await p.waitForSelector('.reel');
  assert.equal(await p.locator('.reel__tick').count(), 4, 'four reels queued');
  await p.keyboard.press('Escape');
  await p.waitForSelector('.reel', { state: 'detached' });
  await p.goto(base + '#/play/conduit/conduit-e002');
  await p.waitForSelector('.board--conduit');
  assert.equal(await p.waitForSelector('.reel', { timeout: 1200 }).catch(() => null), null, 'reel plays only once');

  // Exercise all four looks at phone widths from the actual Settings picker.
  for (const [look, width, height] of [['swiss', 360, 780], ['archive', 390, 844], ['glass', 430, 932], ['ink', 390, 844]]) {
    await p.setViewportSize({ width, height });
    await p.goto(base + '#/settings');
    await p.waitForSelector('.theme-preview');
    assert.equal(await p.locator('.theme-preview').count(), 4, 'exactly four looks');
    assert.equal(await p.locator('.look--terminal').count(), 0);
    await p.click('.theme-preview.look--' + look);
    await p.goto(base + '#/terminal');
    await returnArt('.return-orb');
    await returnArt('.ed-orbit');
    assert.equal(await p.locator('.tabs, .terminal__window').count(), 0, 'legacy dashboard removed');
    assert.equal(await p.getAttribute('html', 'data-theme'), look);
    await p.goto(base + '#/play/conduit/conduit-e002');
    await returnArt('.return-sky');
    const bounds = await p.locator('.board--conduit').boundingBox();
    assert.ok(bounds && bounds.x >= -1 && bounds.x + bounds.width <= width + 1, look + ' board fits horizontally');
    await snap(look + '-' + width);
  }

  console.log(errors.length ? errors : 'e2e passed with no page errors');
  await b.close();
  if (errors.length) process.exit(1);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
