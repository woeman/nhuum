// Settings: numerals, sound, motion and atmosphere, board aids, covenant,
// callsign, and local data (export, import, reset).

import { recordSection } from '../edition/records.ts';
import { aboutSheet } from '../ui/about-sheet.ts';
import { editionHeader } from '../edition/common.ts';
import { hasReel } from '../fx/rite-reel.ts';
import { RITUALS } from '../puzzles/registry.ts';
import { showRite } from '../ui/first-rite.ts';
import type { App } from '../app.ts';
import { describePlan } from '../core/covenant.ts';
import { clearSave, exportSave, importSave, isEphemeral, type Atmosphere, type MotionPref, type AcceptancePref } from '../core/storage.ts';
import { ICONS } from '../ui/art.ts';
import { covenantSheet, numeralChooser } from '../ui/covenant-sheet.ts';
import { h } from '../ui/dom.ts';
import { openSheet, toast } from '../ui/sheet.ts';

function toggle(label: string, on: boolean, change: (v: boolean) => void, note?: string) {
  const input = h('input', { type: 'checkbox', role: 'switch' }) as HTMLInputElement;
  input.checked = on;
  input.addEventListener('change', () => change(input.checked));
  return h('label', { class: 'setting' }, h('span', { class: 'setting__text' }, h('span', {}, label), note ? h('span', { class: 'small' }, note) : ''), input);
}

function slider(label: string, value: number, change: (v: number) => void, disabled = false) {
  const input = h('input', { type: 'range', min: 0, max: 100, step: 5, value: Math.round(value * 100), disabled }) as HTMLInputElement;
  const fill = () => input.style.setProperty('--volume', input.value + '%');
  fill();
  input.addEventListener('input', () => {
    fill();
    change(Number(input.value) / 100);
  });
  return h('label', { class: 'setting setting--slider' }, h('span', {}, label), input);
}

function select<T extends string>(label: string, value: T, options: Array<[T, string]>, change: (v: T) => void, note?: string) {
  const sel = h('select', {}) as HTMLSelectElement;
  for (const [v, t] of options) {
    const o = h('option', { value: v }, t);
    if (v === value) o.selected = true;
    sel.append(o);
  }
  sel.addEventListener('change', () => change(sel.value as T));
  return h('label', { class: 'setting setting--value' }, h('span', { class: 'setting__text' }, h('span', {}, label), note ? h('span', { class: 'small' }, note) : ''), sel);
}

function editionPicker(app: App) {
  const grid = h('div', { class: 'theme-pictures', role: 'group', 'aria-label': 'Theme' });
  for (const id of ['swiss', 'archive', 'ink', 'glass'] as const) {
    const name = id[0].toUpperCase() + id.slice(1);
    const preview = h('button', {
      class: 'theme-preview look--' + id, type: 'button', 'aria-pressed': String(app.theme === id),
      onclick: () => {
        app.updateSettings({ theme: id });
        for (const item of grid.children) item.setAttribute('aria-pressed', String(item === preview));
        const automatic = document.querySelector<HTMLInputElement>('.auto-appearance input');
        if (automatic) automatic.checked = false;
      },
    },
      h('span', { class: 'theme-art', 'aria-hidden': 'true' }),
      h('span', { class: 'theme-name' }, h('span', { html: ICONS.check }), name));
    grid.append(preview);
  }
  return grid;
}

export function settingsScreen(app: App, el: HTMLElement): () => void {
  const s = app.settings;
  const root = h('div', { class: 'screen settings' });
  const screen = h('div', { class: 'record-more' });
  const snd = () => app.settings.sound;
  const sliders = h('div', {});

  const drawSliders = () => {
    const off = !snd().enabled;
    sliders.replaceChildren(
      slider('Ambience', snd().ambience, (v) => app.updateSettings({ sound: { ...snd(), ambience: v } }), off),
      slider('Music', snd().music, (v) => app.updateSettings({ sound: { ...snd(), music: v } }), off),
      slider('Effects', snd().sfx, (v) => app.updateSettings({ sound: { ...snd(), sfx: v } }), off),
      slider('Interface', snd().ui, (v) => {
        app.updateSettings({ sound: { ...snd(), ui: v } });
        app.sound.ui('place');
      }, off),
    );
  };
  const soundSwitch = toggle('Sound', s.sound.enabled, (v) => {
    app.updateSettings({ sound: { ...snd(), enabled: v } });
    drawSliders();
    volume.disabled = !v;
  });
  drawSliders();

  const volume = h('input', { class: 'main-volume', 'aria-label': 'Master volume', type: 'range', min: 0, max: 100, step: 5, value: Math.round(snd().master * 100) });
  const fill = () => volume.style.setProperty('--volume', volume.value + '%');
  volume.addEventListener('input', () => {
    fill();
    app.updateSettings({ sound: { ...snd(), master: Number(volume.value) / 100 } });
  });
  fill();
  volume.disabled = !s.sound.enabled;
  const picker = editionPicker(app);
  root.append(
    h('div', { class: 'settings-intro' },
      editionHeader('Settings'),
      h('div', { class: 'settings-quick' },
        soundSwitch,
        volume,
        toggle('Haptics', s.haptics, (v) => app.updateSettings({ haptics: v })),
        toggle('Notes mode', s.notesMode, (v) => app.updateSettings({ notesMode: v })),
      ),
      h('div', { class: 'theme-head' }, 'Theme'), picker),
    screen,
  );
  const auto = toggle('Automatic', s.theme === 'auto', (v) => {
    app.updateSettings({ theme: v ? 'auto' : app.theme });
    for (const item of picker.children) item.setAttribute('aria-pressed', String(item.classList.contains('look--' + app.theme)));
  }, 'Ink in light mode, Archive in dark mode.');
  auto.classList.add('auto-appearance');
  const reels = RITUALS.filter((r) => hasReel(r.id)).map((r) => r.id);
  screen.append(
    h('nav', { class: 'settings-links', 'aria-label': 'Explore' },
      h('a', { href: '#/log' }, 'Stats'),
      h('button', { type: 'button', onclick: () => covenantSheet(app, () => app.render()) }, 'Covenant'),
      h('a', { href: '#/rituals' }, 'Rituals')),
    auto,
    recordSection('Sound mix', sliders),
    recordSection('Numerals', numeralChooser(app, undefined, { dialect: true })),
    recordSection('Board',
      toggle('Mark conflicts', s.conflicts, (v) => app.updateSettings({ conflicts: v }), 'Use a line as well as colour.'),
      toggle('Show timer', s.timer, (v) => app.updateSettings({ timer: v })),
      toggle('Larger text', s.largeText, (v) => app.updateSettings({ largeText: v }))),
    recordSection('Motion',
      select<Atmosphere>('Atmosphere', s.atmosphere,
        [['full', 'Full'], ['subdued', 'Subdued'], ['minimal', 'Minimal']],
        (v) => app.updateSettings({ atmosphere: v }), 'Minimal keeps the sky still.'),
      select<MotionPref>('Reduce motion', s.reducedMotion,
        [['auto', 'Device setting'], ['on', 'Reduce motion'], ['off', 'Allow motion']],
        (v) => app.updateSettings({ reducedMotion: v })),
      select<AcceptancePref>('Final move', s.acceptance,
        [['auto', 'First tribute and deeper layers'], ['full', 'Always full'], ['short', 'Always short'], ['off', 'Off']],
        (v) => app.updateSettings({ acceptance: v }), 'Tap to skip the animation.')),
    recordSection('How to play',
      h('button', { class: 'btn', type: 'button', onclick: () => showRite(app, reels, { doneLabel: 'Close' }) }, 'Watch the rituals'),
      h('button', { class: 'btn', type: 'button', onclick: () => aboutSheet(app) }, 'Explanation')),
  );

  const cov = app.covenant;
  const callsign = h('input', { type: 'text', maxlength: 24, value: app.save.profile.callsign, placeholder: 'Officer', autocomplete: 'nickname' });
  callsign.addEventListener('change', () => {
    app.save.profile.callsign = callsign.value.slice(0, 24);
    app.persist(true);
    toast('Callsign saved.');
  });
  const plan = recordSection('Covenant',
    h('p', {}, describePlan(cov.pending?.plan ?? cov.plan)),
    h('p', { class: 'small' }, app.tz.replace(/_/g, ' ') + ' · Monday to Sunday'),
    h('button', { class: 'btn', type: 'button', onclick: () => covenantSheet(app, () => app.render()) }, 'Manage covenant'),
    h('label', { class: 'field' }, h('span', {}, 'Callsign'), callsign));
  if (cov.pending) plan.append(h('p', { class: 'small' }, 'Changes take effect at local midnight.'));
  screen.append(plan);

  const data = recordSection('Your data');
  data.append(
    h('p', { class: 'small' }, isEphemeral() ? 'Progress in this preview is temporary.' : 'Saved on this device only. Export a copy to move it.'),
    h(
      'div',
      { class: 'row' },
      h(
        'button',
        {
          class: 'btn',
          type: 'button',
          onclick: () => {
            const blob = new Blob([exportSave(app.save)], { type: 'application/json' });
            const a = h('a', { href: URL.createObjectURL(blob), download: `nhuum-save-${new Date().toISOString().slice(0, 10)}.json` });
            document.body.append(a);
            a.click();
            a.remove();
            window.setTimeout(() => URL.revokeObjectURL(a.href), 1000);
          },
        },
        'Export',
      ),
      (() => {
        const file = h('input', { type: 'file', accept: 'application/json,.json', class: 'sr-only', id: 'import-file' }) as HTMLInputElement;
        file.addEventListener('change', async () => {
          const f = file.files?.[0];
          if (!f) return;
          const next = importSave(await f.text(), app.now);
          if (!next) return toast('That file is not a Nhuum save.');
          app.save = next;
          app.persist(true);
          app.refresh();
          app.applySettings();
          app.render();
          toast('Save imported.');
        });
        return h('label', { class: 'btn', for: 'import-file' }, 'Import', file);
      })(),
      h(
        'button',
        {
          class: 'btn btn--danger',
          type: 'button',
          onclick: () => {
            const input = h('input', { type: 'text', placeholder: 'FORGET', 'aria-label': 'Type FORGET to confirm' }) as HTMLInputElement;
            const go = h('button', { class: 'btn btn--danger', type: 'button', disabled: true }, 'Erase everything');
            input.addEventListener('input', () => (go.disabled = input.value.trim().toUpperCase() !== 'FORGET'));
            const body = h('div', {}, h('p', {}, 'This erases every tribute, record and setting on this device. It cannot be undone. Type FORGET to confirm.'), input, h('div', { class: 'row' }, go));
            const sheet = openSheet({ title: 'Erase local data?', body, className: 'sheet--forget' });
            go.addEventListener('click', () => {
              clearSave();
              sheet.close();
              location.hash = '';
              location.reload();
            });
          },
        },
        'Reset',
      ),
    ),
  );
  screen.append(data);
  screen.append(h('p', { class: 'small credits' }, 'Nhuum · The Dismal Studio'));
  el.append(root);
  return () => {};
}
