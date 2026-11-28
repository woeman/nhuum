// The Archive: every recovered record, permanently. Records come from the
// living archive (src/content/archive/packages/*). Sealed records never show
// their contents or their kind: only the next few main-story records, the
// rules a player can see coming, and one quiet line for the rest. The archive
// never states its own size.

import type { App } from '../app.ts';
import { CLIPS, RECORDS, type ArchiveRecord, type StaticClip } from '../content/archive/index.ts';
import { KINDS } from '../content/archive/kinds.ts';
import { personalise, sealedHint, sequenceQueue } from '../core/progression.ts';
import { artById, artImage, assetUrl } from '../assets/manifest.ts';
import { clipDuration, playStaticClip, type ClipPlayback } from '../audio/static-clip.ts';
import { madText } from '../fx/mad.ts';
import { ICONS, RITUAL_ART, SIGIL } from '../ui/art.ts';
import { h } from '../ui/dom.ts';
import { openSheet, typeLines } from '../ui/sheet.ts';

/** Sealed main-story rows shown ahead of the player. */
const SEALED_SEQUENCE_ROWS = 3;

/** Days since the Severance: S+006, or S−400 for records from before it. */
function day(n: number, pad = true): string {
  const v = String(Math.abs(n));
  return `S${n < 0 ? '−' : '+'}${pad ? v.padStart(3, '0') : v}`;
}

/** Portraits by surname in the record's `from` line. */
const PORTRAIT: Array<[RegExp, string]> = [
  [/\bMarrow\b/, 'captain-portrait'],
  [/\bOyelaran\b/, 'crew-portrait-oyelaran'],
  [/\bVarga\b/, 'crew-portrait-varga'],
  [/\bTolliver\b/, 'crew-portrait-tolliver'],
  [/\bKessler\b/, 'crew-portrait-kessler'],
  [/\bLind\b/, 'crew-portrait-lind'],
  [/\bHart\b/, 'crew-portrait-hart'],
];

/** Records without their own art borrow the painting that fits their kind. */
const BY_KIND: Record<string, string> = { transmission: 'archive-transmission', intercept: 'archive-transmission', static: 'archive-transmission', survey: 'archive-window', radar: 'archive-window' };

/** The record's image: delivered art if it has arrived, else a procedural plate. */
function plate(rec: ArchiveRecord): HTMLElement {
  const own = rec.asset ?? PORTRAIT.find(([re]) => re.test(rec.from))?.[1];
  const id = own && assetUrl(artById(own)) ? own : (BY_KIND[rec.kind] ?? own);
  const img = id ? artImage(id, '', 'min(100vw, 640px)') : null;
  if (img) return h('figure', { class: `plate plate--art plate--${id}` }, img);
  const fig = h('figure', { class: `plate plate--placeholder plate--${rec.kind}`, 'aria-hidden': 'true' });
  const mark = id?.startsWith('ritual-') ? RITUAL_ART[id.slice(7)] : SIGIL;
  fig.append(h('div', { class: 'plate__mark', html: mark ?? SIGIL }), h('span', { class: 'plate__id' }, `${rec.id.toUpperCase()} · ${day(rec.chrono)}`));
  return fig;
}

const chainLabel = (rec: ArchiveRecord) => (rec.chain ? `${rec.chain.step} of ${rec.chain.of}` : '');
const fmtSecs = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

/** Transcript lines, with "▒▒▒" runs set apart so they read as lost, not as text. */
function transcriptLine(line: string): HTMLElement {
  const p = h('p', { class: 'clip__line' });
  for (const part of line.split(/(▒+)/)) {
    if (!part) continue;
    p.append(part.startsWith('▒') ? h('span', { class: 'clip__lost', 'aria-label': 'unrecoverable' }, part) : part);
  }
  return p;
}

/** The play control and partial transcript for a record's static clip. Returns a stop function. */
function clipBlock(app: App, clip: StaticClip, into: HTMLElement): () => void {
  const length = clipDuration(clip);
  let playing: ClipPlayback | null = null;
  let raf = 0;
  const bar = h('span', { class: 'clip__bar' });
  const time = h('span', { class: 'clip__time' }, fmtSecs(length));
  const label = h('span', { class: 'clip__label' }, 'Play recording');
  const icon = h('span', { class: 'clip__icon', html: ICONS.play });
  const note = h('p', { class: 'clip__note', role: 'status', 'aria-live': 'polite' });
  const btn = h('button', { class: 'clip__btn', type: 'button', 'aria-pressed': 'false' }, icon, label, time);
  const reset = () => {
    cancelAnimationFrame(raf);
    playing = null;
    btn.setAttribute('aria-pressed', 'false');
    icon.innerHTML = ICONS.play;
    label.textContent = 'Play recording';
    time.textContent = fmtSecs(length);
    bar.style.transform = 'scaleX(0)';
  };
  const stop = () => {
    const p = playing;
    reset();
    p?.stop();
  };
  btn.addEventListener('click', () => {
    if (playing) return stop();
    const sfx = app.sound.sfxOut();
    if (!sfx) {
      note.textContent = 'Sound is off. The transcript is below.';
      return;
    }
    note.textContent = '';
    const p = playStaticClip(sfx.ctx, sfx.out, clip);
    playing = p;
    btn.setAttribute('aria-pressed', 'true');
    icon.innerHTML = ICONS.pause;
    label.textContent = 'Stop';
    const t0 = performance.now();
    const tick = () => {
      if (playing !== p) return;
      const f = Math.min(1, (performance.now() - t0) / 1000 / p.duration);
      bar.style.transform = `scaleX(${f})`;
      time.textContent = fmtSecs(Math.max(0, p.duration * (1 - f)));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    p.done.then(() => playing === p && reset());
  });
  into.append(
    h(
      'section',
      { class: 'clip', 'aria-label': 'Static recording' },
      btn,
      h('span', { class: 'clip__track', 'aria-hidden': 'true' }, bar),
      note,
      h('p', { class: 'clip__head' }, 'Transcript, partly recovered'),
      h('div', { class: 'clip__transcript' }, ...clip.transcript.map((l) => transcriptLine(personalise(l, app.callsign)))),
    ),
  );
  return stop;
}

export function recordSheet(app: App, id: string, onClose?: () => void) {
  const rec = RECORDS.find((r) => r.id === id);
  if (!rec || !app.save.unlocked[id]) return;
  app.save.read[id] ??= app.now;
  app.persist();
  const body = h('article', { class: `record record--${rec.kind} record--${rec.tier}` });
  const text = h('div', { class: 'record__text' });
  const meta = [KINDS[rec.kind] ?? rec.kind, `Day ${day(rec.chrono, false)}`, chainLabel(rec)].filter(Boolean).join(' · ');
  body.append(plate(rec), h('p', { class: 'record__meta' }, meta), h('p', { class: 'record__from' }, rec.from));
  const clip = rec.clip ? CLIPS.find((c) => c.id === rec.clip) : undefined;
  const stopClip = clip ? clipBlock(app, clip, body) : () => {};
  body.append(text);
  const stop = typeLines(
    text,
    rec.body.map((l) => personalise(l, app.callsign)),
    app.reducedMotion,
  );
  openSheet({
    title: rec.title,
    body,
    className: 'sheet--record',
    onClose: () => {
      stop();
      stopClip();
      onClose?.();
    },
  });
}

/** Rules a player can see coming are shown sealed; circumstance and the elite layer are not listed. */
function visibleRuleKey(r: ArchiveRecord, app: App): string | null {
  const u = r.unlock;
  switch (u.type) {
    case 'tribute':
    case 'reach':
      return u.type;
    case 'ritual':
      return `ritual:${u.ritual}`;
    case 'difficulty':
      return `difficulty:${u.difficulty}`;
    case 'fluency':
      // Dialect is an optional tier: only listed once the player has started on it.
      return u.tier === 'dialect' && !(app.progress.fluency?.dialect > 0) ? null : `fluency:${u.tier}`;
    default:
      return null;
  }
}
const ruleN = (r: ArchiveRecord) => ('n' in r.unlock ? r.unlock.n : 0);
const isCircumstance = (r: ArchiveRecord) => ['condition', 'behaviour', 'mastery'].includes(r.unlock.type);

/** The sealed rows the player may see, in display order, plus whether circumstance still holds records back. */
function sealedView(app: App): { rows: Array<{ rec: ArchiveRecord; hint: string }>; circumstance: boolean } {
  const open = (r: ArchiveRecord) => !!app.save.unlocked[r.id];
  const rows: Array<{ rec: ArchiveRecord; hint: string }> = [];
  for (const r of sequenceQueue(RECORDS)
    .filter((r) => !open(r))
    .slice(0, SEALED_SEQUENCE_ROWS))
    rows.push({ rec: r, hint: sealedHint(r, app.progress, app.save) });
  const nearest = new Map<string, ArchiveRecord>();
  for (const r of RECORDS) {
    if (open(r)) continue;
    const key = visibleRuleKey(r, app);
    if (!key) continue;
    const have = nearest.get(key);
    if (!have || ruleN(r) < ruleN(have)) nearest.set(key, r);
  }
  for (const r of nearest.values()) rows.push({ rec: r, hint: sealedHint(r, app.progress, app.save) });
  // A chain's payoff shows once one of its steps is recovered, with how far along it is.
  for (const r of RECORDS) {
    if (open(r) || r.unlock.type !== 'chain') continue;
    const chain = r.unlock.chain;
    const steps = RECORDS.filter((s) => s.chain?.id === chain);
    const got = steps.filter(open).length;
    if (got > 0) rows.push({ rec: r, hint: `${got} of ${steps.length} recovered` });
  }
  return { rows, circumstance: RECORDS.some((r) => !open(r) && isCircumstance(r)) };
}

function sealedRow(rec: ArchiveRecord, hint: string): HTMLElement {
  // Fixed-width bars: the title's length would leak something too.
  return h(
    'li',
    {},
    h(
      'div',
      { class: 'record-row record-row--sealed', 'aria-label': `Sealed record. ${hint}` },
      h('span', { class: 'record-row__day' }, 'S+???'),
      h(
        'span',
        { class: 'record-row__main' },
        h('span', { class: 'record-row__title redacted', 'aria-hidden': 'true' }, '█'.repeat(10 + (rec.id.length % 5))),
        h('span', { class: 'record-row__from' }, hint),
      ),
      h('span', { class: 'record-row__lock', html: ICONS.lock }),
    ),
  );
}

export function archiveScreen(app: App, el: HTMLElement, open?: string): () => void {
  const screen = h('div', { class: 'screen archive' });
  const title = madText(h('h1', { class: 'page-title' }), 'What the Dark Kept');
  screen.append(h('header', { class: 'topbar topbar--plain' }, title, h('a', { class: 'icon-btn', href: '#/settings', 'aria-label': 'Settings', html: ICONS.settings })));
  const recovered = RECORDS.filter((r) => app.save.unlocked[r.id]);
  const found = recovered.length;
  screen.append(
    h('p', { class: 'lede' }, found ? `${found} record${found === 1 ? '' : 's'} recovered. Recovered records are permanent.` : 'No records recovered yet. Recovered records are permanent.'),
  );

  let kind = 'all';
  let query = '';
  const search = h('input', { type: 'search', class: 'search', placeholder: 'Search recovered records', 'aria-label': 'Search recovered records' }) as HTMLInputElement;
  const chips = h('div', { class: 'filters', role: 'group', 'aria-label': 'Filter by kind' });
  const list = h('ul', { class: 'records' });
  // A kind's chip appears only once one of its records is recovered.
  const known = new Set(recovered.map((r) => r.kind));
  const kinds = ['all', ...Object.keys(KINDS).filter((k) => known.has(k)), ...[...known].filter((k) => !(k in KINDS))];
  const draw = () => {
    chips.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.k === kind)));
    list.replaceChildren();
    const q = query.trim().toLowerCase();
    const recs = RECORDS.filter((r) => app.save.unlocked[r.id] && (kind === 'all' || r.kind === kind)).sort((a, b) => a.chrono - b.chrono || a.id.localeCompare(b.id));
    for (const r of recs) {
      if (q && ![r.title, r.from, ...r.body].join(' ').toLowerCase().includes(q)) continue;
      const unread = !app.save.read[r.id];
      const chain = chainLabel(r);
      list.append(
        h(
          'li',
          {},
          h(
            'button',
            { class: `record-row ${unread ? 'record-row--new' : ''}`, type: 'button', onclick: () => recordSheet(app, r.id, () => draw()) },
            h('span', { class: 'record-row__day' }, day(r.chrono)),
            h('span', { class: 'record-row__main' }, h('span', { class: 'record-row__title' }, r.title), h('span', { class: 'record-row__from' }, r.from)),
            h(
              'span',
              { class: 'record-row__side' },
              chain ? h('span', { class: 'record-row__chain' }, chain) : '',
              r.clip ? h('span', { class: 'record-row__clip', 'aria-label': 'recording', html: ICONS.sound }) : '',
              unread ? h('span', { class: 'dot', 'aria-label': 'unread' }) : '',
            ),
          ),
        ),
      );
    }
    if (q && !list.children.length) list.append(h('li', { class: 'empty' }, 'Nothing recovered matches.'));
    // Sealed rows only under All and with no search: a sealed row never reveals its kind.
    if (kind === 'all' && !q) {
      const { rows, circumstance } = sealedView(app);
      for (const { rec, hint } of rows) list.append(sealedRow(rec, hint));
      if (circumstance) list.append(h('li', { class: 'archive__quiet' }, 'Some records are sealed by circumstance.'));
    }
    if (!list.children.length) list.append(h('li', { class: 'empty' }, 'Nothing recovered yet.'));
  };
  for (const k of kinds) chips.append(h('button', { class: 'filter', type: 'button', 'data-k': k, onclick: () => ((kind = k), draw()) }, k === 'all' ? 'All' : (KINDS[k] ?? k)));
  search.addEventListener('input', () => {
    query = search.value;
    draw();
  });
  screen.append(search, chips, list);
  draw();
  el.append(screen);
  if (open) setTimeout(() => recordSheet(app, open), 50);
  return () => {};
}
