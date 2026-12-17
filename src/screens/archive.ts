// The Archive: every recovered record, permanently. Records come from the
// living archive (src/content/archive/packages/*). Sealed records never show
// their contents or their kind: only the next few main-story records, the
// rules a player can see coming, and one quiet line for the rest. The archive
// never states its own size.

import type { App } from '../app.ts';
import { CLIPS, RECORDS, type ArchiveRecord, type StaticClip } from '../content/archive/index.ts';
import { KINDS } from '../content/archive/kinds.ts';
import { personalise, releaseAwaitsTribute, sealedHint, sequenceQueue } from '../core/progression.ts';
import { artById, artImage, assetSrcset, assetUrl, RETIRED_ART, type ArtAsset } from '../assets/manifest.ts';
import { clipDuration, playStaticClip, type ClipPlayback } from '../audio/static-clip.ts';
import { madText } from '../fx/mad.ts';
import { ICONS, RITUAL_ART, SIGIL } from '../ui/art.ts';
import { aboutSheet } from '../ui/about-sheet.ts';
import { h } from '../ui/dom.ts';
import { openSheet, typeLines } from '../ui/sheet.ts';
import { editionHeader } from '../edition/common.ts';

/** Sealed main-story rows shown ahead of the player. */
const SEALED_SEQUENCE_ROWS = 3;

/** Days since the Severance: S+006, or S−400 for records from before it. */
function day(n: number, pad = true): string {
  const v = String(Math.abs(n));
  return `S${n < 0 ? '−' : '+'}${pad ? v.padStart(3, '0') : v}`;
}

/** Portraits by surname in the record's `from` line. None has art yet: people are never shown (Will, Nov 29). */
const PORTRAIT: Array<[RegExp, string]> = [
  [/\bOyelaran\b/, 'crew-portrait-oyelaran'],
  [/\bVarga\b/, 'crew-portrait-varga'],
  [/\bTolliver\b/, 'crew-portrait-tolliver'],
  [/\bKessler\b/, 'crew-portrait-kessler'],
  [/\bLind\b/, 'crew-portrait-lind'],
  [/\bHart\b/, 'crew-portrait-hart'],
];

/** Records without their own art borrow the image that fits their kind. Only 80s-direction art; see RETIRED_ART. */
const BY_KIND: Record<string, string> = { survey: 'archive-window', radar: 'archive-window' };

/** One evidence image, never cropped, sized before it loads so nothing jumps. */
function evidenceImg(a: ArtAsset, sizes: string): HTMLImageElement {
  const img = h('img', { src: assetUrl(a, 1024) ?? '', alt: a.alt, decoding: 'async', loading: 'lazy' }) as HTMLImageElement;
  const set = assetSrcset(a);
  if (set) {
    img.srcset = set;
    img.sizes = sizes;
  }
  if (a.w && a.h) {
    img.width = a.w;
    img.height = a.h;
  }
  return img;
}

/**
 * Recovered evidence: shown whole, so every burned-in label and timestamp
 * survives. A comparison set (the same view at different times) shares one
 * frame; the tabs swap the image in place so the difference is the only thing
 * that moves. Tapping the frame opens it full screen.
 */
function evidencePlate(ids: string[], viewer = false): HTMLElement {
  const assets = ids.map(artById).filter((a): a is ArtAsset => !!a && !!assetUrl(a));
  let shown = 0;
  const a0 = assets[0];
  const sizes = viewer ? '100vw' : 'min(100vw, 640px)';
  const stack = h('div', { class: 'evidence__stack' });
  if (a0.w && a0.h) stack.style.aspectRatio = `${a0.w} / ${a0.h}`;
  const imgs = assets.map((a, i) => {
    const img = evidenceImg(a, sizes);
    img.classList.toggle('is-shown', i === 0);
    if (i) img.setAttribute('aria-hidden', 'true');
    stack.append(img);
    return img;
  });
  const fig = h('figure', { class: `plate plate--evidence${viewer ? ' plate--evidence-full' : ''}` });
  const caption = h('figcaption', { class: 'evidence__caption' });
  const tabs: HTMLButtonElement[] = [];
  const show = (i: number) => {
    shown = i;
    imgs.forEach((img, k) => {
      img.classList.toggle('is-shown', k === i);
      if (k === i) img.removeAttribute('aria-hidden');
      else img.setAttribute('aria-hidden', 'true');
    });
    tabs.forEach((t, k) => t.setAttribute('aria-selected', String(k === i)));
    caption.textContent = [assets[i].caption, assets.length > 1 ? `${i + 1} of ${assets.length}` : ''].filter(Boolean).join(' · ');
  };
  if (viewer) fig.append(stack);
  else
    fig.append(
      h('button', { class: 'evidence__open', type: 'button', 'aria-label': 'Look closer', onclick: () => openEvidence(ids, shown) }, stack),
    );
  if (assets.length > 1) {
    const row = h('div', { class: 'evidence__tabs', role: 'tablist', 'aria-label': 'Compare' });
    assets.forEach((a, i) => {
      const t = h('button', { class: 'evidence__tab', type: 'button', role: 'tab', onclick: () => show(i) }, a.label ?? String(i + 1)) as HTMLButtonElement;
      tabs.push(t);
      row.append(t);
    });
    fig.append(row);
  }
  fig.append(caption);
  show(0);
  (fig as HTMLElement & { show?: (i: number) => void }).show = show;
  return fig;
}

function openEvidence(ids: string[], at: number) {
  const fig = evidencePlate(ids, true) as HTMLElement & { show?: (i: number) => void };
  fig.show?.(at);
  const first = artById(ids[at]);
  openSheet({ title: first?.caption ?? 'Recovered', body: fig, className: 'sheet--evidence' });
}

/** The record's image: delivered art if it has arrived, else a procedural plate. */
function plate(rec: ArchiveRecord): HTMLElement {
  const ev = rec.compare ?? (rec.asset && artById(rec.asset)?.kind === 'evidence' ? [rec.asset] : null);
  if (ev && ev.every((id) => assetUrl(artById(id)))) return evidencePlate(ev);
  const own0 = rec.asset ?? PORTRAIT.find(([re]) => re.test(rec.from))?.[1];
  const own = own0 && RETIRED_ART.has(own0) ? undefined : own0;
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
  // A held entry on a day with no tribute yet waits for one, not just for tomorrow.
  const owed = (hint: string) => (hint === 'Another day' && releaseAwaitsTribute(app.save, app.now, app.tz) ? 'After a tribute' : hint);
  const open = (r: ArchiveRecord) => !!app.save.unlocked[r.id];
  const rows: Array<{ rec: ArchiveRecord; hint: string }> = [];
  for (const r of sequenceQueue(RECORDS)
    .filter((r) => !open(r))
    .slice(0, SEALED_SEQUENCE_ROWS))
    rows.push({ rec: r, hint: owed(sealedHint(r, app.progress, app.save)) });
  const nearest = new Map<string, ArchiveRecord>();
  for (const r of RECORDS) {
    if (open(r)) continue;
    const key = visibleRuleKey(r, app);
    if (!key) continue;
    const have = nearest.get(key);
    if (!have || ruleN(r) < ruleN(have)) nearest.set(key, r);
  }
  for (const r of nearest.values()) rows.push({ rec: r, hint: owed(sealedHint(r, app.progress, app.save)) });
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
  const recovered = RECORDS.filter((r) => app.save.unlocked[r.id]);
  const found = recovered.length;
  const about = h('button', { class: 'link about-link about-link--archive', type: 'button', onclick: () => aboutSheet(app) }, 'Explanation');
  const terminal = app.theme === 'terminal';
  const catalogue = terminal ? screen : h('section', { class: 'catalogue' });
  if (terminal) {
    const title = madText(h('h1', { class: 'page-title' }), 'What the Dark Kept');
    screen.append(
      h('header', { class: 'topbar topbar--plain' }, title, h('a', { class: 'icon-btn', href: '#/settings', 'aria-label': 'Settings', html: ICONS.settings })),
      h('p', { class: 'lede' }, found ? `${found} recovered. They are yours to keep.` : 'Nothing recovered yet.'),
      about,
    );
  } else {
    screen.append(editionHeader('Archive', '#/terminal', 'settings'), catalogue);
    catalogue.append(
      madText(h('h2', { class: 'catalogue__title' }), 'What the Dark Kept'),
      h('div', { class: 'catalogue__meta' }, h('span', {}, found ? `${found} recovered` : 'Nothing recovered yet'), about),
    );
  }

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
  search.addEventListener('input', () => {
    query = search.value;
    draw();
  });
  if (terminal) {
    for (const k of kinds) chips.append(h('button', { class: 'filter', type: 'button', 'data-k': k, onclick: () => ((kind = k), draw()) }, k === 'all' ? 'All' : (KINDS[k] ?? k)));
    catalogue.append(search, chips);
  } else if (found) {
    // At high clearance there can be twenty kinds. Use the mobile picker
    // instead of scrolling past the entire index to find the first entry.
    search.placeholder = 'Search';
    const filter = h('select', { 'aria-label': 'Filter by kind' },
      ...kinds.map(k => h('option', { value: k }, k === 'all' ? 'All kinds' : (KINDS[k] ?? k))));
    filter.addEventListener('change', () => {
      kind = filter.value;
      draw();
    });
    catalogue.append(h('div', { class: 'catalogue__inputs' }, search, filter));
  }
  catalogue.append(list);
  draw();
  el.append(screen);
  if (open) setTimeout(() => recordSheet(app, open), 50);
  return () => {};
}
