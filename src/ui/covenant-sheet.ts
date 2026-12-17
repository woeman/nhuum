// Choosing, changing and pausing the Tribute Covenant, plus first-run setup
// (callsign, numeral mode, covenant). Every step can be skipped.

import { artImage } from '../assets/manifest.ts';
import type { App } from '../app.ts';
import { covenantChoice, describePlan, effectiveTime, type CovenantChoice, type Plan } from '../core/covenant.ts';
import type { NumeralMode } from '../core/storage.ts';
import { deviceTimeZone, formatDateTime, isValidTimeZone } from '../core/time.ts';
import { GLYPHS } from '../glyphs/glyphs.ts';
import { numeral } from '../glyphs/numerals.ts';
import { drawCadence } from '../return/ambient.ts';
import { h } from './dom.ts';
import { openSheet } from './sheet.ts';

type Choice = CovenantChoice;

function planFor(choice: Choice, custom: number): Plan {
  switch (choice) {
    case 'daily':
      return { kind: 'daily' };
    case 'w1':
      return { kind: 'weekly', target: 1 };
    case 'w3':
      return { kind: 'weekly', target: 3 };
    case 'w5':
      return { kind: 'weekly', target: 5 };
    case 'custom':
      return { kind: 'weekly', target: custom };
    case 'casual':
      return { kind: 'casual' };
  }
}

function explain(plan: Plan, app: App, tz: string): string[] {
  const starts = effectiveTime(plan, app.now, tz);
  const when = formatDateTime(starts, tz);
  const zone = `Times use ${tz.replace(/_/g, ' ')}.`;
  switch (plan.kind) {
    case 'daily':
      return [
        `Offer one tribute each local day, from ${when}. Today is free.`,
        'Miss a day and containment becomes unstable for seven days. Catch up within that week and nothing is lost. If the week runs out, the streak closes; your best streak, archive and records stay.',
        zone,
      ];
    case 'weekly':
      return [
        `Offer ${plan.target} tribute${plan.target === 1 ? '' : 's'} in each Monday-to-Sunday week, on any days you like, from ${when}. A partial first week asks for a fair share, rounded down.`,
        'A short week is only counted once Sunday ends. Then you have seven days to make up the difference.',
        zone,
      ];
    case 'casual':
      return ['No commitment and no streak. Play whenever you like; every first solve still earns clearance, records and mastery.', 'You can make a covenant at any time.'];
    case 'paused':
      return ['Nothing is owed while paused, and any grace period stops its clock until you resume.'];
  }
}

export function covenantSheet(app: App, onDone?: () => void) {
  const current = app.covenant.pending?.plan ?? app.covenant.plan;
  // The stepper starts on the number the summary shows (it used to start on 4 under a "3 a week" summary).
  let { choice, custom } = covenantChoice(current);
  let tz = app.tz;

  const body = h('div', { class: 'covenant' });
  const lead = 'The Constant asks for tribute. You decide how often.';
  const detail = 'It does not care which rhythm you choose. It cares when you break it.';
  const note = h('p', { class: 'small' }, 'Keep it and containment holds. Break it and the lights go red. Nothing recovered is ever taken back.');
  const intro = app.theme === 'terminal'
    ? h('div', {}, h('p', { class: 'lede' }, lead + ' ' + detail), note)
    : h('details', {}, h('summary', { class: 'lede' }, lead), h('p', {}, detail), note);
  const options = h('div', { class: 'choices', role: 'radiogroup', 'aria-label': 'Covenant' });
  const opts: Array<[Choice, string, string]> = [
    ['daily', 'Daily', 'One tribute every day'],
    ['w5', 'Weekly · 5', 'Five tributes a week'],
    ['w3', 'Weekly · 3', 'Three tributes a week'],
    ['w1', 'Weekly · 1', 'One tribute a week'],
    ['custom', 'Custom', 'Choose 1 to 7 a week'],
    ['casual', 'Casual', 'No commitment'],
  ];
  const customRow = h('label', { class: 'custom-row' }, 'Tributes per week ');
  const customInput = h('input', { type: 'range', min: 1, max: 7, step: 1, value: custom, 'aria-label': 'Tributes per week' }) as HTMLInputElement;
  const customOut = h('output', { class: 'custom-out' }, String(custom));
  customRow.append(customInput, customOut);
  const cadence = h('div', { class: 'covenant-cadence', 'aria-hidden': 'true' });
  const explanation = h('div', { class: 'explain', 'aria-live': 'polite' });
  const tzRow = h('p', { class: 'small tz-row' });
  const confirm = h('button', { class: 'btn btn--primary', type: 'button' }, 'Make this covenant');

  const draw = () => {
    options.querySelectorAll('button').forEach((b) => {
      const on = b.dataset.c === choice;
      b.setAttribute('aria-checked', String(on));
      b.classList.toggle('choice--on', on);
    });
    customRow.hidden = choice !== 'custom';
    customInput.value = String(custom);
    customOut.textContent = String(custom);
    const plan = planFor(choice, custom);
    if (app.theme !== 'terminal') drawCadence(cadence, app.theme, plan);
    explanation.replaceChildren(...explain(plan, app, tz).map((t) => h('p', {}, t)));
    tzRow.replaceChildren(
      `Time zone: ${tz.replace(/_/g, ' ')}. `,
      tz !== deviceTimeZone() && isValidTimeZone(deviceTimeZone())
        ? h('button', { class: 'link', type: 'button', onclick: () => ((tz = deviceTimeZone()), draw()) }, `Use this device (${deviceTimeZone().replace(/_/g, ' ')})`)
        : '',
    );
    // The daily and weekly notices already name the active zone. Keep the
    // second line when it offers an action, or in the original Terminal.
    tzRow.hidden = app.theme !== 'terminal' && (plan.kind === 'daily' || plan.kind === 'weekly') && !tzRow.querySelector('button');
    confirm.textContent = plan.kind === 'casual' ? 'Play casually' : 'Make this covenant';
  };
  for (const [c, label, sub] of opts) {
    options.append(
      h('button', { class: 'choice', type: 'button', role: 'radio', 'data-c': c, onclick: () => ((choice = c), draw()) }, h('span', { class: 'choice__label' }, label), h('span', { class: 'choice__sub' }, sub)),
    );
  }
  customInput.addEventListener('input', () => {
    custom = Number(customInput.value);
    draw();
  });

  const extra = h('div', { class: 'covenant__extra' });
  if (app.covenant.plan && (app.covenant.plan.kind === 'daily' || app.covenant.plan.kind === 'weekly')) {
    extra.append(
      h(
        'button',
        {
          class: 'btn btn--ghost',
          type: 'button',
          onclick: () => {
            app.setPlan({ kind: 'paused' }, tz);
            sheet.close();
            onDone?.();
          },
        },
        'Pause the covenant (holiday, illness, anything)',
      ),
    );
  }
  if (app.covenant.plan?.kind === 'paused') extra.append(h('p', { class: 'small' }, 'The covenant is paused. Choose a plan above to resume it from the next local midnight.'));

  body.append(intro, options, customRow, cadence, explanation, tzRow, confirm, extra);
  const sheet = openSheet({ title: 'Tribute Covenant', body, className: 'sheet--covenant', onClose: onDone });
  confirm.addEventListener('click', () => {
    app.setPlan(planFor(choice, custom), tz);
    sheet.close();
  });
  draw();
  return sheet;
}

/** Native tributes needed before the optional Dialect tier opens. */
export const DIALECT_UNLOCK = 5;
const nativeSolves = (app: App): number => app.progress.fluency?.native ?? app.progress.native ?? 0;

export function numeralChooser(app: App, onPick?: (m: NumeralMode) => void, opts: { dialect?: boolean } = {}): HTMLElement {
  const wrap = h('div', { class: 'numeral-choice' });
  const legend = h('div', { class: 'legend legend--big', 'aria-label': 'Glyph legend' });
  for (const g of GLYPHS) {
    legend.append(h('span', { class: 'legend__item' }, numeral(g.value, 'native', { variant: 'key' }), h('span', { class: 'legend__num' }, String(g.value)), h('span', { class: 'legend__name' }, g.name)));
  }
  const group = h('div', { class: 'choices choices--3', role: 'radiogroup', 'aria-label': 'Numerals' });
  const modes: Array<[NumeralMode, string, string]> = [
    ['translated', 'Translated', 'Familiar numerals'],
    ['dual', 'Dual', 'Glyphs with small numerals'],
    ['native', 'Native', 'Glyphs only; legend on request'],
  ];
  const draw = () =>
    wrap.querySelectorAll<HTMLButtonElement>('button[data-m]').forEach((b) => {
      const on = b.dataset.m === app.settings.numerals;
      b.setAttribute('aria-checked', String(on));
      b.classList.toggle('choice--on', on);
    });
  for (const [m, label, sub] of modes) {
    const sample = h('span', { class: 'choice__sample' }, numeral(7, m, { variant: 'key' }), ' ', numeral(15, m, { variant: 'key' }));
    group.append(
      h(
        'button',
        {
          class: 'choice',
          type: 'button',
          role: 'radio',
          'data-m': m,
          onclick: () => {
            app.updateSettings({ numerals: m });
            draw();
            onPick?.(m);
          },
        },
        sample,
        h('span', { class: 'choice__label' }, label),
        h('span', { class: 'choice__sub' }, sub),
      ),
    );
  }
  wrap.append(legend, group);
  // Dialect: an optional tier above Native. The same glyphs in this week's shapes.
  if (opts.dialect) {
    const have = nativeSolves(app);
    const open = have >= DIALECT_UNLOCK || app.settings.numerals === 'dialect';
    const sample = h('span', { class: 'choice__sample' }, numeral(7, 'dialect', { variant: 'key' }), ' ', numeral(15, 'dialect', { variant: 'key' }));
    wrap.append(
      h(
        'div',
        { class: 'choices choices--1', role: 'radiogroup', 'aria-label': 'Optional numeral tier' },
        h(
          'button',
          {
            class: `choice choice--dialect ${open ? '' : 'choice--locked'}`,
            type: 'button',
            role: 'radio',
            'data-m': 'dialect',
            disabled: !open,
            'aria-disabled': open ? undefined : 'true',
            onclick: () => {
              if (!open) return;
              app.updateSettings({ numerals: 'dialect' });
              draw();
              onPick?.('dialect');
            },
          },
          open ? sample : '',
          h('span', { class: 'choice__label' }, 'Dialect · optional'),
          h(
            'span',
            { class: 'choice__sub' },
            open
              ? 'Above Native. Glyphs only, in this week’s shapes. The shapes drift each week; every glyph keeps its number.'
              : `Above Native. Opens after ${DIALECT_UNLOCK} tributes solved entirely in Native (${Math.min(have, DIALECT_UNLOCK)} of ${DIALECT_UNLOCK}).`,
          ),
        ),
      ),
    );
  }
  draw();
  wrap.append(h('p', { class: 'small' }, 'Each glyph always means the same number. Switch modes at any time; nothing about the puzzles changes.'));
  return wrap;
}

/** First-run setup. Three short steps; any can be skipped, and the first puzzle is always one tap away. */
export function setupSheet(app: App, onDone: () => void) {
  let step = 0;
  const body = h('div', { class: 'setup' });
  const steps = h('ol', { class: 'steps', 'aria-label': 'Setup steps' });
  const panel = h('div', { class: 'setup__panel' });
  const foot = h('div', { class: 'setup__foot' });
  body.append(steps, panel, foot);
  const sheet = openSheet({
    title: 'Terminal setup',
    className: 'sheet--setup',
    body,
    onClose: () => {
      app.save.profile.onboarded = true;
      app.persist(true);
      onDone();
    },
  });
  const names = ['Sign in', 'The Lexicon', 'Covenant'];
  const draw = () => {
    steps.replaceChildren(...names.map((n, k) => h('li', { class: k === step ? 'on' : k < step ? 'done' : '', 'aria-current': k === step ? 'step' : undefined }, n)));
    panel.replaceChildren();
    foot.replaceChildren();
    const next = h('button', { class: 'btn btn--primary', type: 'button', onclick: () => (step < 2 ? ((step++), draw()) : sheet.close()) }, step < 2 ? 'Continue' : 'Done');
    const skip = h('button', { class: 'btn btn--ghost', type: 'button', onclick: () => sheet.close() }, 'Skip setup');
    if (step === 0) {
      const input = h('input', { type: 'text', maxlength: 24, autocomplete: 'nickname', placeholder: 'Officer', value: app.save.profile.callsign, 'aria-label': 'Callsign' }) as HTMLInputElement;
      input.addEventListener('input', () => {
        app.save.profile.callsign = input.value.slice(0, 24);
        app.persist();
      });
      const hero = artImage('exterior-bg', 'setup__hero', 'min(100vw, 560px)');
      if (hero) hero.loading = 'eager';
      panel.append(
        hero ?? '',
        h('p', { class: 'lede' }, 'You are the communications and cryptography officer of the Unmeasured. Since the Severance, something has been sending numbers. Solving them quiets the hull.'),
        h('label', { class: 'field' }, h('span', {}, 'Sign the terminal log (optional)'), input),
        h('p', { class: 'small' }, 'Your callsign stays on this device. The archive may use it.'),
      );
    } else if (step === 1) {
      panel.append(h('p', { class: 'lede' }, 'The Constant counts in its own script. Learn it as you play, or keep the translation on.'), numeralChooser(app));
    } else {
      const plan = app.covenant.pending?.plan ?? app.covenant.plan;
      panel.append(
        h('p', { class: 'lede' }, 'Choose how often you will offer tribute. Daily is not required; a weekly or unbound rhythm recovers just as much, just as permanently.'),
        h('p', {}, `Current: ${describePlan(plan)}.`),
        h('button', { class: 'btn', type: 'button', onclick: () => covenantSheet(app, () => draw()) }, plan ? 'Change covenant' : 'Choose a covenant'),
      );
    }
    foot.append(skip, next);
  };
  draw();
}
