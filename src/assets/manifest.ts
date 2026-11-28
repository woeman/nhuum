// Asset manifest: every piece of external artwork and music the game can use,
// by stable id. The game never references an asset path directly; it asks this
// manifest. An entry with status 'placeholder' is never fetched, so there are
// no broken references before the real files arrive: the game draws its own
// procedural stand-in (canvas, SVG or Web Audio) instead.
//
// To install a delivered file (see docs/ASSETS.md):
//   1. put it at the `path` shown (under public/), at the suggested size/format
//   2. change `status` to 'final' and fill in `provenance`
//   3. npm run build. The service worker picks it up for offline play.

export type AssetStatus = 'placeholder' | 'final';

export interface ArtAsset {
  id: string;
  kind: 'background' | 'emblem' | 'glyph' | 'portrait' | 'icon' | 'archive';
  /** Path under public/ once delivered. */
  path: string;
  status: AssetStatus;
  alt: string;
  /** What is shown until it arrives. */
  fallback: string;
  spec: string;
  /** Widths available when `path` contains {w}; the largest is the default. */
  widths?: number[];
  /** CSS object-position for crops of portrait art (defaults to centre top). */
  focus?: string;
  provenance?: { source: string; prompt?: string; date?: string; licence?: string; notes?: string };
}

export interface AudioAsset {
  id: string;
  kind: 'ambience' | 'music' | 'sfx';
  path: string;
  status: AssetStatus;
  loop: boolean;
  /** Linear gain applied on top of the player's volume (for loudness matching). */
  gain: number;
  fallback: string;
  spec: string;
  provenance?: { source: string; clipId?: string; prompt?: string; date?: string; licence?: string };
}

const archive = (id: string, alt: string): ArtAsset => ({
  id,
  kind: 'archive',
  path: `art/${id}.webp`,
  status: 'placeholder',
  alt,
  fallback: 'Procedural engraved plate (src/fx/plates.ts)',
  spec: 'WebP, about 1200 px on the long side, any aspect ratio; dark, low-key, no text',
});

export const ART: ArtAsset[] = [
  { id: 'terminal-bg', kind: 'background', path: 'art/constant-terminal-{w}.webp', widths: [640, 1024], status: 'final', alt: 'A communications console under a vast window; beyond it, a black eclipse over a ringed city.', fallback: 'Canvas atmosphere', spec: 'WebP 640/1024 from the original PNG (scripts/make-art.py)', focus: '50% 22%', provenance: { source: 'Nhuum artwork pack 1 (ChatGPT image generation), supplied by Will', date: '2026-11-28', licence: 'Commissioned for Nhuum by The Dismal Studio', notes: 'Original PNG kept in art/originals/06_constant_terminal.png' } },
  { id: 'violet-window-bg', kind: 'background', path: 'art/violet-window-{w}.webp', widths: [960, 1672], status: 'final', alt: 'A dim observation window: a vast cracked planet glowing along a burning rift, a crescent moon and the Milky Way, above a console with a few amber lights and an empty chair.', fallback: 'window-bg', spec: 'WebP 960/1672 from the original PNG (scripts/make-art.py); landscape, cropped around the planet on phones', focus: '72% 50%', provenance: { source: 'Station-window artwork supplied by Will in the project thread (assumed his own ChatGPT generation)', date: '2026-11-28', licence: 'Commissioned for Nhuum by The Dismal Studio', notes: 'Original PNG kept in art/originals/08_station_window_violet.png' } },
  { id: 'window-bg', kind: 'background', path: 'art/station-window-{w}.webp', widths: [960, 1672], status: 'final', alt: 'The observation window of the station: a dark planet split by a burning rift, a moon, and the sun rising on the limb, above a console of glyph screens.', fallback: 'terminal-bg', spec: 'WebP 960/1672 from the original PNG (scripts/make-art.py); landscape, cropped around the rift on phones', focus: '62% 50%', provenance: { source: 'Station-window artwork supplied by Will in the project thread (assumed his own ChatGPT generation)', date: '2026-11-28', licence: 'Commissioned for Nhuum by The Dismal Studio', notes: 'Original PNG kept in art/originals/07_station_window.png' } },
  { id: 'exterior-bg', kind: 'background', path: 'art/unmeasured-{w}.webp', widths: [640, 1024], status: 'final', alt: 'The Unmeasured: a vast stone city of arches and bridges falling away into fog, lit by small amber lamps.', fallback: 'Canvas atmosphere', spec: 'WebP 640/1024 from the original PNG (scripts/make-art.py)', focus: '50% 30%', provenance: { source: 'Nhuum artwork pack 1 (ChatGPT image generation), supplied by Will', date: '2026-11-28', licence: 'Commissioned for Nhuum by The Dismal Studio', notes: 'Original PNG kept in art/originals/01_unmeasured.png' } },
  { id: 'corridor-bg', kind: 'background', path: 'art/corridor-bg.webp', status: 'placeholder', alt: 'An industrial corridor receding too far.', fallback: 'Canvas atmosphere', spec: 'WebP portrait 1080×1920' },
  { id: 'terminal-bg-alt', kind: 'background', path: 'art/terminal-bg-alt.webp', status: 'placeholder', alt: 'The communications chamber during containment failure: red emergency light.', fallback: 'terminal-bg with the canvas warning light', spec: 'WebP portrait 1080×1920, same framing as terminal-bg; shown while containment is unstable' },
  { id: 'corridor-bg-figure', kind: 'background', path: 'art/corridor-bg-figure.webp', status: 'placeholder', alt: 'The corridor again. Someone is standing at the far end.', fallback: 'Canvas figures (src/fx/atmosphere.ts)', spec: 'WebP portrait 1080×1920, same framing as corridor-bg; a rare variant at high Assimilation' },
  { id: 'constant-sigil', kind: 'emblem', path: 'art/emblem-{w}.webp', widths: [96, 256], status: 'final', alt: 'The sigil of the Constant: a cracked stone figure inside a ring of orbits, burning at its centre.', fallback: 'Inline SVG sigil (src/ui/art.ts)', spec: 'Disc cropped from the app icon (scripts/make-art.py)', provenance: { source: 'Nhuum artwork pack 1 (ChatGPT image generation), supplied by Will', date: '2026-11-28', licence: 'Commissioned for Nhuum by The Dismal Studio', notes: 'Original PNG kept in art/originals/02_app_icon.png' } },
  { id: 'ritual-bg', kind: 'background', path: 'art/monolith-{w}.webp', widths: [640, 1024], status: 'final', alt: 'A cracked stone cube hangs above a black lake, circled by glyphs and puzzle grids.', fallback: 'Canvas atmosphere', spec: 'WebP 640/1024 from the original PNG (scripts/make-art.py)', focus: '50% 38%', provenance: { source: 'Nhuum artwork pack 1 (ChatGPT image generation), supplied by Will', date: '2026-11-28', licence: 'Commissioned for Nhuum by The Dismal Studio', notes: 'Original PNG kept in art/originals/04_alien_monolith.png' } },
  ...[...Array(10)].map((_, d) => ({ id: `glyph-${d}`, kind: 'glyph' as const, path: `art/glyph-${d}.svg`, status: 'placeholder' as const, alt: `Glyph for ${d}`, fallback: 'Built-in Lexicon paths (src/glyphs/glyphs.ts)', spec: 'SVG, viewBox 0 0 24 24, stroke 2.4, square caps; must stay legible at 14 px' })),
  { id: 'captain-portrait', kind: 'portrait', path: 'art/captain-portrait.webp', status: 'placeholder', alt: 'Captain Ansel Marrow.', fallback: 'Silhouette plate', spec: 'WebP portrait 800×1000, original character' },
  { id: 'captain-portrait-late', kind: 'portrait', path: 'art/captain-portrait-late.webp', status: 'placeholder', alt: 'Captain Ansel Marrow, later.', fallback: 'captain-portrait', spec: 'WebP portrait 800×1000, same framing as captain-portrait; used for his later announcements' },
  { id: 'crew-portrait-oyelaran', kind: 'portrait', path: 'art/crew-portrait-oyelaran.webp', status: 'placeholder', alt: 'Archivist Femi Oyelaran.', fallback: 'Silhouette plate', spec: 'WebP portrait 800×1000' },
  { id: 'crew-portrait-varga', kind: 'portrait', path: 'art/crew-portrait-varga.webp', status: 'placeholder', alt: 'Dr. Ilse Varga.', fallback: 'Silhouette plate', spec: 'WebP portrait 800×1000' },
  { id: 'crew-portrait-tolliver', kind: 'portrait', path: 'art/crew-portrait-tolliver.webp', status: 'placeholder', alt: 'Chief Engineer Bram Tolliver.', fallback: 'Silhouette plate', spec: 'WebP portrait 800×1000' },
  { id: 'crew-portrait-kessler', kind: 'portrait', path: 'art/crew-portrait-kessler.webp', status: 'placeholder', alt: 'Security Chief Juno Kessler.', fallback: 'Silhouette plate', spec: 'WebP portrait 800×1000' },
  { id: 'crew-portrait-lind', kind: 'portrait', path: 'art/crew-portrait-lind.webp', status: 'placeholder', alt: 'Cartographer Petra Lind.', fallback: 'Silhouette plate', spec: 'WebP portrait 800×1000' },
  { id: 'crew-portrait-hart', kind: 'portrait', path: 'art/crew-portrait-hart.webp', status: 'placeholder', alt: 'Ensign Theo Hart.', fallback: 'Silhouette plate', spec: 'WebP portrait 800×1000' },
  { id: 'ritual-order', kind: 'icon', path: 'art/ritual-order.svg', status: 'placeholder', alt: 'The Order', fallback: 'Inline SVG (src/ui/art.ts)', spec: 'SVG square, single colour' },
  { id: 'ritual-tribute', kind: 'icon', path: 'art/ritual-tribute.svg', status: 'placeholder', alt: 'The Tribute', fallback: 'Inline SVG (src/ui/art.ts)', spec: 'SVG square, single colour' },
  { id: 'ritual-conduit', kind: 'icon', path: 'art/ritual-conduit.svg', status: 'placeholder', alt: 'The Conduit', fallback: 'Inline SVG (src/ui/art.ts)', spec: 'SVG square, single colour' },
  { id: 'archive-transmission', kind: 'archive', path: 'art/comms-officer-{w}.webp', widths: [640, 1024], status: 'final', alt: 'A communications officer, seen from behind, faces a towering wall of glyph-lit panels beneath a black eclipse.', fallback: 'Canvas atmosphere', spec: 'WebP 640/1024 from the original PNG (scripts/make-art.py)', focus: '50% 62%', provenance: { source: 'Nhuum artwork pack 1 (ChatGPT image generation), supplied by Will', date: '2026-11-28', licence: 'Commissioned for Nhuum by The Dismal Studio', notes: 'Original PNG kept in art/originals/03_communications_officer.png' } },
  archive('archive-residential', 'Rows of identical cabin doors, all closed.'),
  { id: 'archive-observatory', kind: 'archive', path: 'art/observatory-{w}.webp', widths: [640, 1024], status: 'final', alt: 'A figure in a long coat stands on a rail, looking out at a colossal ringed tower in the fog.', fallback: 'Canvas atmosphere', spec: 'WebP 640/1024 from the original PNG (scripts/make-art.py)', focus: '50% 40%', provenance: { source: 'Nhuum artwork pack 1 (ChatGPT image generation), supplied by Will', date: '2026-11-28', licence: 'Commissioned for Nhuum by The Dismal Studio', notes: 'Original PNG kept in art/originals/05_observatory.png' } },
  archive('archive-ocean', 'Black water under a ceiling too high to see.'),
  archive('archive-crew-photo', 'A faded crew photograph; one figure at the back has no face.'),
  { id: 'archive-cathedral', kind: 'archive', path: 'art/unmeasured-{w}.webp', widths: [640, 1024], status: 'final', alt: 'A vast nave of stone, walled with carved numerals, receding into fog.', fallback: 'Canvas atmosphere', spec: 'WebP 640/1024 from the original PNG (scripts/make-art.py)', focus: '60% 20%', provenance: { source: 'Nhuum artwork pack 1 (ChatGPT image generation), supplied by Will', date: '2026-11-28', licence: 'Commissioned for Nhuum by The Dismal Studio', notes: 'Original PNG kept in art/originals/01_unmeasured.png' } },
  archive('archive-biological', 'Drawers of labelled sample jars.'),
  { id: 'archive-unplanned', kind: 'archive', path: 'art/unmeasured-{w}.webp', widths: [640, 1024], status: 'final', alt: 'A walkway of carved stone runs out over nothing.', fallback: 'Canvas atmosphere', spec: 'WebP 640/1024 from the original PNG (scripts/make-art.py)', focus: '30% 80%', provenance: { source: 'Nhuum artwork pack 1 (ChatGPT image generation), supplied by Will', date: '2026-11-28', licence: 'Commissioned for Nhuum by The Dismal Studio', notes: 'Original PNG kept in art/originals/01_unmeasured.png' } },
  archive('archive-duplicate-chamber', 'This room, again, from behind your own chair.'),
  { id: 'app-icon', kind: 'icon', path: 'art/icon-512.webp', status: 'final', alt: 'Nhuum', fallback: 'n/a', spec: 'PNG 32/64/180/192/512 + maskable 512 from the original (scripts/make-art.py)', provenance: { source: 'Nhuum artwork pack 1 (ChatGPT image generation), supplied by Will', date: '2026-11-28', licence: 'Commissioned for Nhuum by The Dismal Studio', notes: 'Original PNG kept in art/originals/02_app_icon.png' } },
];

export const AUDIO: AudioAsset[] = [
  { id: 'terminal-ambient', kind: 'ambience', path: 'audio/terminal-ambient.mp3', status: 'placeholder', loop: true, gain: 1, fallback: 'Synthesised drone and ventilation (src/audio/engine.ts)', spec: 'MP3 or M4A, seamless loop 2–4 min, about -20 LUFS, no percussion, no vocals' },
  { id: 'ritual-ambient', kind: 'music', path: 'audio/ritual-ambient.mp3', status: 'placeholder', loop: true, gain: 1, fallback: 'Synthesised harmonic bed', spec: 'Seamless loop 2–4 min, about -22 LUFS, no stingers, no dominant melody' },
  { id: 'containment-ambient', kind: 'ambience', path: 'audio/containment-ambient.mp3', status: 'placeholder', loop: true, gain: 1, fallback: 'Synthesised dissonant layer', spec: 'Seamless loop, about -22 LUFS, restrained dynamics, no sudden events' },
  { id: 'archive-ambient', kind: 'music', path: 'audio/archive-ambient.mp3', status: 'placeholder', loop: true, gain: 1, fallback: 'Synthesised low strings', spec: 'Seamless loop, about -20 LUFS' },
  { id: 'tribute-complete', kind: 'sfx', path: 'audio/tribute-complete.mp3', status: 'placeholder', loop: false, gain: 1, fallback: 'Synthesised choir swell', spec: '3–6 s, dry ending, no clipping' },
  { id: 'ui-soft-click', kind: 'sfx', path: 'audio/ui-soft-click.mp3', status: 'placeholder', loop: false, gain: 1, fallback: 'Synthesised tick', spec: 'Under 150 ms, quiet, dry' },
];

export const artById = (id: string) => ART.find((a) => a.id === id);
export const audioById = (id: string) => AUDIO.find((a) => a.id === id);

/** URL for a delivered asset (its largest size), or null while it is a placeholder. */
export function assetUrl(asset: { path: string; status: AssetStatus; widths?: number[] } | undefined, width?: number): string | null {
  if (!asset || asset.status !== 'final') return null;
  const ws = asset.widths;
  const w = ws ? (width ? (ws.find((x) => x >= width) ?? ws[ws.length - 1]) : ws[ws.length - 1]) : 0;
  return `${import.meta.env.BASE_URL}${asset.path.replace('{w}', String(w))}`;
}

/** srcset for a delivered asset with several widths, or '' otherwise. */
export function assetSrcset(asset: ArtAsset | undefined): string {
  if (!asset || asset.status !== 'final' || !asset.widths) return '';
  return asset.widths.map((w) => `${import.meta.env.BASE_URL}${asset.path.replace('{w}', String(w))} ${w}w`).join(', ');
}

/** An <img> for a delivered asset, sized responsively, or null. */
export function artImage(id: string, className = '', sizes = '100vw'): HTMLImageElement | null {
  const a = artById(id);
  const url = assetUrl(a);
  if (!a || !url) return null;
  const img = document.createElement('img');
  img.src = url;
  const set = assetSrcset(a);
  if (set) {
    img.srcset = set;
    img.sizes = sizes;
  }
  img.alt = a.alt;
  img.decoding = 'async';
  img.loading = 'lazy';
  if (className) img.className = className;
  if (a.focus) img.style.objectPosition = a.focus;
  return img;
}
