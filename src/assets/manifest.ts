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

import EVIDENCE from './evidence.json';

export type AssetStatus = 'placeholder' | 'final';

export interface ArtAsset {
  id: string;
  kind: 'background' | 'emblem' | 'glyph' | 'portrait' | 'icon' | 'archive' | 'evidence';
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
  /** Recovered evidence only: shown whole (never cropped) so burned-in labels survive. */
  fit?: 'contain';
  /** Pixel size of the original, for a stable aspect ratio before load. */
  w?: number;
  h?: number;
  /** Source filename in art/originals/evidence/ (kept for provenance). */
  file?: string;
  /** Comparison set this image belongs to (corridor, orrin, crew) and its tab label. */
  pair?: string;
  label?: string;
  /** In-world source line for the caption (Security still, Survey frame...). */
  caption?: string;
  /** The Lexicon glyph hidden somewhere in the image (0-9). */
  glyph?: number;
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

const evidence = (): ArtAsset[] =>
  EVIDENCE.evidence.map((e) => ({
    id: e.id,
    kind: 'evidence',
    path: `art/evidence/${e.id}-{w}.webp`,
    widths: e.widths,
    status: 'final',
    alt: e.alt,
    fallback: 'Procedural engraved plate (src/fx/plates.ts)',
    spec: 'WebP 640/1024/full width, never cropped (scripts/make-evidence.py)',
    fit: 'contain',
    w: e.w,
    h: e.h,
    file: e.file,
    pair: e.pair,
    label: e.label,
    caption: e.source,
    glyph: e.glyph,
    provenance: { source: `Nhuum recovered-evidence art, ${e.pack} pack (image generation), supplied by Will`, date: '2026-11-28', licence: 'Commissioned for Nhuum by The Dismal Studio', notes: `${e.source}. Original kept as art/originals/evidence/${e.file}` },
  }));

/**
 * Art that no longer fits and must never appear in the archive or the app's
 * surfaces (Will, Nov 29 2026): the glossy fantasy paintings of artwork pack 1
 * (not the dusty 80s direction) and anything that shows a person. The files
 * stay for provenance; nothing may reference these ids (tests/art-direction.test.ts).
 */
export const RETIRED_ART = new Set([
  'terminal-bg', // 06_constant_terminal
  'ritual-bg', // 04_alien_monolith
  'archive-transmission', // 03_communications_officer: glossy, and a person
  'archive-observatory', // 05_observatory: glossy, and a person
  'archive-cathedral', // 01_unmeasured
  'archive-unplanned', // 01_unmeasured
  'captain-portrait', // batch-01 captain: a person
  'corridor-bg-figure', // batch-01: someone standing at the far end
]);

export const ART: ArtAsset[] = [
  { id: 'terminal-bg', kind: 'background', path: 'art/constant-terminal-{w}.webp', widths: [640, 1024], status: 'final', alt: 'A communications console under a vast window; beyond it, a black eclipse over a ringed city.', fallback: 'Canvas atmosphere', spec: 'WebP 640/1024 from the original PNG (scripts/make-art.py)', focus: '50% 22%', provenance: { source: 'Nhuum artwork pack 1 (ChatGPT image generation), supplied by Will', date: '2026-11-28', licence: 'Commissioned for Nhuum by The Dismal Studio', notes: 'Original PNG kept in art/originals/06_constant_terminal.png' } },
  { id: 'window-layers', kind: 'background', path: 'art/window/master-{w}.webp', widths: [960, 2048], status: 'final', alt: 'The observation deck: a long window over a cracked, glowing planet and a thin moon, a console with a green radar scope, two empty chairs.', fallback: 'Still master image when WebGL is unavailable', spec: 'Layers in public/art/window/ (cabin, cabin-fx, sky, planet, planet-fx, master) built by scripts/make-window.py and composited live by src/fx/window.ts', focus: '10% 50%', provenance: { source: 'Nhuum animation layer pack (ChatGPT image generation), supplied by Will', date: '2026-11-28', licence: 'Commissioned for Nhuum by The Dismal Studio', notes: 'Originals kept in art/originals/window/' } },
  { id: 'exterior-bg', kind: 'background', path: 'art/exterior-{w}.webp', widths: [960, 1672], status: 'final', alt: 'The Unmeasured from outside: an industrial hull that becomes a city of towers, domes and arches, hanging over a cratered planet.', fallback: 'Canvas atmosphere', spec: 'WebP 960/1672 from the original PNG (scripts/make-art.py); landscape, keep the lit hull window and the city in frame', focus: '38% 50%', provenance: { source: 'Nhuum 80s sci-fi art batch 01 (OpenAI image generation), supplied by Will', date: '2026-11-28', licence: 'Commissioned for Nhuum by The Dismal Studio', notes: 'Original PNG kept in art/originals/batch-01/04_unmeasured_exterior.png' } },
  { id: 'corridor-bg', kind: 'background', path: 'art/corridor-bg.webp', status: 'placeholder', alt: 'An industrial corridor receding too far.', fallback: 'Canvas atmosphere', spec: 'WebP portrait 1080×1920' },
  { id: 'terminal-bg-alt', kind: 'background', path: 'art/containment-alt-{w}.webp', widths: [640, 941], status: 'final', alt: 'A dim communications room: a long window onto a bridge-city and a cracked planet, consoles and lamps at the edges, darkness in the middle.', fallback: 'The observation window', spec: 'WebP 640/941 from the original PNG (scripts/make-art.py); the dark middle carries text', focus: '50% 30%', provenance: { source: 'Nhuum 80s sci-fi art batch 01 (OpenAI image generation), supplied by Will', date: '2026-11-28', licence: 'Commissioned for Nhuum by The Dismal Studio', notes: 'Original PNG kept in art/originals/batch-01/01_terminal_containment_alt.png' } },
  { id: 'corridor-bg-figure', kind: 'background', path: 'art/corridor-figure-{w}.webp', widths: [640, 941], status: 'final', alt: 'A worn, lamp-lit corridor opening onto an impossible city of arches. Someone is standing at the far end.', fallback: 'corridor-bg', spec: 'WebP 640/941 from the original PNG (scripts/make-art.py)', focus: '50% 45%', provenance: { source: 'Nhuum 80s sci-fi art batch 01 (OpenAI image generation), supplied by Will', date: '2026-11-28', licence: 'Commissioned for Nhuum by The Dismal Studio', notes: 'Original PNG kept in art/originals/batch-01/02_corridor_figure.png' } },
  { id: 'constant-sigil', kind: 'emblem', path: 'art/emblem-{w}.webp', widths: [96, 256], status: 'final', alt: 'The sigil: the Eye glyph inside a wider broken ring, stamped in faded bone.', fallback: 'Inline SVG sigil (src/ui/art.ts)', spec: 'Transparent WebP 96/256 from the sigil master (scripts/make-icon.py)', provenance: { source: 'Drawn in-house from the Lexicon (scripts/make-icon.py)', date: '2026-11-29', licence: 'The Dismal Studio', notes: 'Master kept in art/originals/icon/sigil-master.png. Replaces the pack-1 disc (02_app_icon.png).' } },
  { id: 'ritual-bg', kind: 'background', path: 'art/monolith-{w}.webp', widths: [640, 1024], status: 'final', alt: 'A cracked stone cube hangs above a black lake, circled by glyphs and puzzle grids.', fallback: 'Canvas atmosphere', spec: 'WebP 640/1024 from the original PNG (scripts/make-art.py)', focus: '50% 38%', provenance: { source: 'Nhuum artwork pack 1 (ChatGPT image generation), supplied by Will', date: '2026-11-28', licence: 'Commissioned for Nhuum by The Dismal Studio', notes: 'Original PNG kept in art/originals/04_alien_monolith.png' } },
  ...[...Array(10)].map((_, d) => ({ id: `glyph-${d}`, kind: 'glyph' as const, path: `art/glyph-${d}.svg`, status: 'placeholder' as const, alt: `Glyph for ${d}`, fallback: 'Built-in Lexicon paths (src/glyphs/glyphs.ts)', spec: 'SVG, viewBox 0 0 24 24, stroke 2.4, square caps; must stay legible at 14 px' })),
  { id: 'captain-portrait', kind: 'portrait', path: 'art/captain-{w}.webp', widths: [640, 1024], status: 'final', alt: 'Captain Ansel Marrow in a worn uniform, seated at the bridge consoles under a lamp, a window of stars behind.', fallback: 'Silhouette plate', spec: 'WebP 640/1024 from the original PNG (scripts/make-art.py); original character', focus: '62% 28%', provenance: { source: 'Nhuum 80s sci-fi art batch 01 (OpenAI image generation), supplied by Will', date: '2026-11-28', licence: 'Commissioned for Nhuum by The Dismal Studio', notes: 'Original PNG kept in art/originals/batch-01/03_captain_portrait.png' } },
  { id: 'captain-portrait-late', kind: 'portrait', path: 'art/captain-portrait-late.webp', status: 'placeholder', alt: 'Captain Ansel Marrow, later.', fallback: 'captain-portrait', spec: 'WebP portrait 800×1000, same framing as captain-portrait; used for the captain\'s later announcements' },
  { id: 'crew-portrait-oyelaran', kind: 'portrait', path: 'art/crew-portrait-oyelaran.webp', status: 'placeholder', alt: 'Archivist Femi Oyelaran.', fallback: 'Silhouette plate', spec: 'WebP portrait 800×1000' },
  { id: 'crew-portrait-varga', kind: 'portrait', path: 'art/crew-portrait-varga.webp', status: 'placeholder', alt: 'Dr. Ilse Varga.', fallback: 'Silhouette plate', spec: 'WebP portrait 800×1000' },
  { id: 'crew-portrait-tolliver', kind: 'portrait', path: 'art/crew-portrait-tolliver.webp', status: 'placeholder', alt: 'Chief Engineer Bram Tolliver.', fallback: 'Silhouette plate', spec: 'WebP portrait 800×1000' },
  { id: 'crew-portrait-kessler', kind: 'portrait', path: 'art/crew-portrait-kessler.webp', status: 'placeholder', alt: 'Security Chief Juno Kessler.', fallback: 'Silhouette plate', spec: 'WebP portrait 800×1000' },
  { id: 'crew-portrait-lind', kind: 'portrait', path: 'art/crew-portrait-lind.webp', status: 'placeholder', alt: 'Cartographer Petra Lind.', fallback: 'Silhouette plate', spec: 'WebP portrait 800×1000' },
  { id: 'crew-portrait-hart', kind: 'portrait', path: 'art/crew-portrait-hart.webp', status: 'placeholder', alt: 'Ensign Theo Hart.', fallback: 'Silhouette plate', spec: 'WebP portrait 800×1000' },
  { id: 'ritual-order', kind: 'icon', path: 'art/ritual-order.svg', status: 'placeholder', alt: 'The Order', fallback: 'Inline SVG (src/ui/art.ts)', spec: 'SVG square, single colour' },
  { id: 'ritual-tribute', kind: 'icon', path: 'art/ritual-tribute.svg', status: 'placeholder', alt: 'The Tribute', fallback: 'Inline SVG (src/ui/art.ts)', spec: 'SVG square, single colour' },
  { id: 'ritual-conduit', kind: 'icon', path: 'art/ritual-conduit.svg', status: 'placeholder', alt: 'The Conduit', fallback: 'Inline SVG (src/ui/art.ts)', spec: 'SVG square, single colour' },
  // Puzzle backdrops (Nov 29): dark, glyph-free surfaces behind the boards, two per ritual (src/ui/surfaces.ts). Built by scripts/make-surfaces.py.
  { id: 'backdrop-formica', kind: 'background', path: 'art/backdrops/formica-portrait-{w}.webp', widths: [720, 1024], status: 'final', alt: 'Worn dark Formica desk surface.', fallback: 'The observation window', spec: 'WebP 720/1024 portrait 2:3 (scripts/make-surfaces.py); centre kept quiet', provenance: { source: 'Nhuum puzzle backdrop pack (ChatGPT image generation), supplied by Will', date: '2026-11-29', licence: 'Commissioned for Nhuum by The Dismal Studio', notes: 'Original PNG kept in art/originals/backdrops/B01_formica_portrait.png' } },
  { id: 'backdrop-formica-wide', kind: 'background', path: 'art/backdrops/formica-landscape-{w}.webp', widths: [1280, 1672], status: 'final', alt: 'Worn dark Formica desk surface.', fallback: 'backdrop-formica', spec: 'WebP 1280/1672 landscape (scripts/make-surfaces.py)', provenance: { source: 'Nhuum puzzle backdrop pack (ChatGPT image generation), supplied by Will', date: '2026-11-29', licence: 'Commissioned for Nhuum by The Dismal Studio', notes: 'Original PNG kept in art/originals/backdrops/B01_formica_landscape.png' } },
  { id: 'backdrop-crt', kind: 'background', path: 'art/backdrops/crt-portrait-{w}.webp', widths: [720, 1024], status: 'final', alt: 'Dead CRT glass inside its bezel.', fallback: 'The observation window', spec: 'WebP 720/1024 portrait 2:3 (scripts/make-surfaces.py); centre kept quiet', provenance: { source: 'Nhuum puzzle backdrop pack (ChatGPT image generation), supplied by Will', date: '2026-11-29', licence: 'Commissioned for Nhuum by The Dismal Studio', notes: 'Original PNG kept in art/originals/backdrops/B02_crt_portrait.png' } },
  { id: 'backdrop-crt-wide', kind: 'background', path: 'art/backdrops/crt-landscape-{w}.webp', widths: [1280, 1672], status: 'final', alt: 'Dead CRT glass inside its bezel.', fallback: 'backdrop-crt', spec: 'WebP 1280/1672 landscape (scripts/make-surfaces.py)', provenance: { source: 'Nhuum puzzle backdrop pack (ChatGPT image generation), supplied by Will', date: '2026-11-29', licence: 'Commissioned for Nhuum by The Dismal Studio', notes: 'Original PNG kept in art/originals/backdrops/B02_crt_landscape.png' } },
  { id: 'backdrop-corkboard', kind: 'background', path: 'art/backdrops/corkboard-portrait-{w}.webp', widths: [720, 1024], status: 'final', alt: 'A dark cork notice board.', fallback: 'The observation window', spec: 'WebP 720/1024 portrait 2:3 (scripts/make-surfaces.py); centre kept quiet', provenance: { source: 'Nhuum puzzle backdrop pack (ChatGPT image generation), supplied by Will', date: '2026-11-29', licence: 'Commissioned for Nhuum by The Dismal Studio', notes: 'Original PNG kept in art/originals/backdrops/B03_corkboard_portrait.png' } },
  { id: 'backdrop-corkboard-wide', kind: 'background', path: 'art/backdrops/corkboard-landscape-{w}.webp', widths: [1280, 1672], status: 'final', alt: 'A dark cork notice board.', fallback: 'backdrop-corkboard', spec: 'WebP 1280/1672 landscape (scripts/make-surfaces.py)', provenance: { source: 'Nhuum puzzle backdrop pack (ChatGPT image generation), supplied by Will', date: '2026-11-29', licence: 'Commissioned for Nhuum by The Dismal Studio', notes: 'Original PNG kept in art/originals/backdrops/B03_corkboard_landscape.png' } },
  { id: 'backdrop-steel', kind: 'background', path: 'art/backdrops/steel-portrait-{w}.webp', widths: [720, 1024], status: 'final', alt: 'A brushed steel bulkhead.', fallback: 'The observation window', spec: 'WebP 720/1024 portrait 2:3 (scripts/make-surfaces.py); centre kept quiet', provenance: { source: 'Nhuum puzzle backdrop pack (ChatGPT image generation), supplied by Will', date: '2026-11-29', licence: 'Commissioned for Nhuum by The Dismal Studio', notes: 'Original PNG kept in art/originals/backdrops/B04_brushed_steel_portrait.png' } },
  { id: 'backdrop-steel-wide', kind: 'background', path: 'art/backdrops/steel-landscape-{w}.webp', widths: [1280, 1672], status: 'final', alt: 'A brushed steel bulkhead.', fallback: 'backdrop-steel', spec: 'WebP 1280/1672 landscape (scripts/make-surfaces.py)', provenance: { source: 'Nhuum puzzle backdrop pack (ChatGPT image generation), supplied by Will', date: '2026-11-29', licence: 'Commissioned for Nhuum by The Dismal Studio', notes: 'Original PNG kept in art/originals/backdrops/B04_brushed_steel_landscape.png' } },
  { id: 'backdrop-green-wall', kind: 'background', path: 'art/backdrops/green-wall-portrait-{w}.webp', widths: [720, 1024], status: 'final', alt: 'Institutional green wall paint.', fallback: 'The observation window', spec: 'WebP 720/1024 portrait 2:3 (scripts/make-surfaces.py); centre kept quiet', provenance: { source: 'Nhuum puzzle backdrop pack (ChatGPT image generation), supplied by Will', date: '2026-11-29', licence: 'Commissioned for Nhuum by The Dismal Studio', notes: 'Original PNG kept in art/originals/backdrops/B05_green_wall_portrait.png' } },
  { id: 'backdrop-green-wall-wide', kind: 'background', path: 'art/backdrops/green-wall-landscape-{w}.webp', widths: [1280, 1672], status: 'final', alt: 'Institutional green wall paint.', fallback: 'backdrop-green-wall', spec: 'WebP 1280/1672 landscape (scripts/make-surfaces.py)', provenance: { source: 'Nhuum puzzle backdrop pack (ChatGPT image generation), supplied by Will', date: '2026-11-29', licence: 'Commissioned for Nhuum by The Dismal Studio', notes: 'Original PNG kept in art/originals/backdrops/B05_green_wall_landscape.png' } },
  { id: 'backdrop-graph-paper', kind: 'background', path: 'art/backdrops/graph-paper-portrait-{w}.webp', widths: [720, 1024], status: 'final', alt: 'Faded engineering graph paper under smoked plastic.', fallback: 'The observation window', spec: 'WebP 720/1024 portrait 2:3 (scripts/make-surfaces.py); centre kept quiet', provenance: { source: 'Nhuum puzzle backdrop pack (ChatGPT image generation), supplied by Will', date: '2026-11-29', licence: 'Commissioned for Nhuum by The Dismal Studio', notes: 'Original PNG kept in art/originals/backdrops/B06_graph_paper_portrait.png' } },
  { id: 'backdrop-graph-paper-wide', kind: 'background', path: 'art/backdrops/graph-paper-landscape-{w}.webp', widths: [1280, 1672], status: 'final', alt: 'Faded engineering graph paper under smoked plastic.', fallback: 'backdrop-graph-paper', spec: 'WebP 1280/1672 landscape (scripts/make-surfaces.py)', provenance: { source: 'Nhuum puzzle backdrop pack (ChatGPT image generation), supplied by Will', date: '2026-11-29', licence: 'Commissioned for Nhuum by The Dismal Studio', notes: 'Original PNG kept in art/originals/backdrops/B06_graph_paper_landscape.png' } },
  { id: 'backdrop-slate', kind: 'background', path: 'art/backdrops/slate-portrait-{w}.webp', widths: [720, 1024], status: 'final', alt: 'A wiped black wardroom slate, faint chalk haze.', fallback: 'The observation window', spec: 'WebP 720/1024 portrait 2:3 (scripts/make-surfaces.py); centre kept quiet', provenance: { source: 'Nhuum puzzle backdrop pack B07/B08 (ChatGPT image generation), supplied by Will', date: '2026-11-29', licence: 'Commissioned for Nhuum by The Dismal Studio', notes: 'Original PNG kept in art/originals/backdrops/B07_wardroom_slate_portrait.png' } },
  { id: 'backdrop-slate-wide', kind: 'background', path: 'art/backdrops/slate-landscape-{w}.webp', widths: [1280, 1672], status: 'final', alt: 'A wiped black wardroom slate, faint chalk haze.', fallback: 'backdrop-slate', spec: 'WebP 1280/1672 landscape (scripts/make-surfaces.py)', provenance: { source: 'Nhuum puzzle backdrop pack B07/B08 (ChatGPT image generation), supplied by Will', date: '2026-11-29', licence: 'Commissioned for Nhuum by The Dismal Studio', notes: 'Original PNG kept in art/originals/backdrops/B07_wardroom_slate_landscape.png' } },
  { id: 'backdrop-leatherette', kind: 'background', path: 'art/backdrops/leatherette-portrait-{w}.webp', widths: [720, 1024], status: 'final', alt: 'Worn oxblood vinyl bench upholstery, quilted.', fallback: 'The observation window', spec: 'WebP 720/1024 portrait 2:3 (scripts/make-surfaces.py); centre kept quiet', provenance: { source: 'Nhuum puzzle backdrop pack B07/B08 (ChatGPT image generation), supplied by Will', date: '2026-11-29', licence: 'Commissioned for Nhuum by The Dismal Studio', notes: 'Original PNG kept in art/originals/backdrops/B08_oxblood_leatherette_portrait.png' } },
  { id: 'backdrop-leatherette-wide', kind: 'background', path: 'art/backdrops/leatherette-landscape-{w}.webp', widths: [1280, 1672], status: 'final', alt: 'Worn oxblood vinyl bench upholstery, quilted.', fallback: 'backdrop-leatherette', spec: 'WebP 1280/1672 landscape (scripts/make-surfaces.py)', provenance: { source: 'Nhuum puzzle backdrop pack B07/B08 (ChatGPT image generation), supplied by Will', date: '2026-11-29', licence: 'Commissioned for Nhuum by The Dismal Studio', notes: 'Original PNG kept in art/originals/backdrops/B08_oxblood_leatherette_landscape.png' } },
  // Ritual card art (Nov 29): square for the home picker, landscape hero for Today's puzzle and the Rituals cards.
  { id: 'card-tribute', kind: 'background', path: 'art/rituals/tribute-square-{w}.webp', widths: [320, 640], status: 'final', alt: 'A brass offering tray under a desk lamp: ten tokens stamped with the glyphs in two sealed rows, and one empty recess.', fallback: 'ritual-tribute icon', spec: 'WebP 320/640 square (scripts/make-surfaces.py)', provenance: { source: 'Nhuum ritual card art (ChatGPT image generation), supplied by Will', date: '2026-11-29', licence: 'Commissioned for Nhuum by The Dismal Studio', notes: 'Original PNG kept in art/originals/rituals/R01_the_tribute_alien_glyphs_square.png' } },
  { id: 'card-tribute-hero', kind: 'background', path: 'art/rituals/tribute-hero-{w}.webp', widths: [768, 1254], status: 'final', alt: 'A brass offering tray under a desk lamp: ten tokens stamped with the glyphs in two sealed rows, and one empty recess.', fallback: 'ritual-tribute icon', spec: 'WebP 768/1280 landscape 3:2 (scripts/make-surfaces.py)', provenance: { source: 'Nhuum ritual card art (ChatGPT image generation), supplied by Will', date: '2026-11-29', licence: 'Commissioned for Nhuum by The Dismal Studio', notes: 'Original PNG kept in art/originals/rituals/R01_the_tribute_alien_glyphs_square.png (3:2 cut)' } },
  { id: 'card-order', kind: 'background', path: 'art/rituals/order-square-{w}.webp', widths: [320, 640], status: 'final', alt: 'Nine pigeonholes, each holding one object; one drawer stands slightly open.', fallback: 'ritual-order icon', spec: 'WebP 320/640 square (scripts/make-surfaces.py)', provenance: { source: 'Nhuum ritual card art (ChatGPT image generation), supplied by Will', date: '2026-11-29', licence: 'Commissioned for Nhuum by The Dismal Studio', notes: 'Original PNG kept in art/originals/rituals/R02_the_order_square.png' } },
  { id: 'card-order-hero', kind: 'background', path: 'art/rituals/order-hero-{w}.webp', widths: [768, 1280], status: 'final', alt: 'Nine pigeonholes, each holding one object; one drawer stands slightly open.', fallback: 'ritual-order icon', spec: 'WebP 768/1280 landscape 3:2 (scripts/make-surfaces.py)', provenance: { source: 'Nhuum ritual card art (ChatGPT image generation), supplied by Will', date: '2026-11-29', licence: 'Commissioned for Nhuum by The Dismal Studio', notes: 'Original PNG kept in art/originals/rituals/R02_the_order_hero.png' } },
  { id: 'card-conduit', kind: 'background', path: 'art/rituals/conduit-square-{w}.webp', widths: [320, 640], status: 'final', alt: 'A single copper cable runs through blank junction plates into a dark wall aperture.', fallback: 'ritual-conduit icon', spec: 'WebP 320/640 square (scripts/make-surfaces.py)', provenance: { source: 'Nhuum ritual card art (ChatGPT image generation), supplied by Will', date: '2026-11-29', licence: 'Commissioned for Nhuum by The Dismal Studio', notes: 'Original PNG kept in art/originals/rituals/R03_the_conduit_square.png' } },
  { id: 'card-conduit-hero', kind: 'background', path: 'art/rituals/conduit-hero-{w}.webp', widths: [768, 1280], status: 'final', alt: 'A single copper cable runs through blank junction plates into a dark wall aperture.', fallback: 'ritual-conduit icon', spec: 'WebP 768/1280 landscape 3:2 (scripts/make-surfaces.py)', provenance: { source: 'Nhuum ritual card art (ChatGPT image generation), supplied by Will', date: '2026-11-29', licence: 'Commissioned for Nhuum by The Dismal Studio', notes: 'Original PNG kept in art/originals/rituals/R03_the_conduit_hero.png' } },
  { id: 'card-precedence', kind: 'background', path: 'art/rituals/precedence-square-{w}.webp', widths: [320, 640], status: 'final', alt: 'Five tarnished brass weights stamped with glyphs on worn Formica under an amber lamp, a small chevron tile between each pair.', fallback: 'ritual-order icon', spec: 'WebP 320/640 square (scripts/make-surfaces.py)', provenance: { source: 'Nhuum ritual card art (ChatGPT image generation), supplied by Will', date: '2026-11-29', licence: 'Commissioned for Nhuum by The Dismal Studio', notes: 'Original PNG kept in art/originals/rituals/R04_the_precedence_square.png' } },
  { id: 'card-precedence-hero', kind: 'background', path: 'art/rituals/precedence-hero-{w}.webp', widths: [768, 1254], status: 'final', alt: 'Five tarnished brass weights stamped with glyphs on worn Formica under an amber lamp, a small chevron tile between each pair.', fallback: 'ritual-order icon', spec: 'WebP 768/1254 landscape 3:2, cut from the square (scripts/make-surfaces.py)', provenance: { source: 'Nhuum ritual card art (ChatGPT image generation), supplied by Will', date: '2026-11-29', licence: 'Commissioned for Nhuum by The Dismal Studio', notes: 'Original PNG kept in art/originals/rituals/R04_the_precedence_square.png (3:2 cut)' } },
  { id: 'card-redaction', kind: 'background', path: 'art/rituals/redaction-square-{w}.webp', widths: [320, 640], status: 'final', alt: 'A faded typed sheet pinned to a corkboard, rows of glyphs with black redaction bars struck across some of them.', fallback: 'ritual-order icon', spec: 'WebP 320/640 square. TEMPORARY until R05_the_redaction_square.png arrives (then add it to scripts/make-surfaces.py)', provenance: { source: 'TEMPORARY in-house composite (scripts/make-temp-redaction-card.ts) from the corkboard backdrop; replace with a commissioned R05 card', date: '2026-11-29', licence: 'The Dismal Studio', notes: 'Generated PNG kept in art/originals/rituals/R05_the_redaction_square_TEMP.png. Lab ritual.' } },
  { id: 'card-redaction-hero', kind: 'background', path: 'art/rituals/redaction-hero-{w}.webp', widths: [768, 1280], status: 'final', alt: 'A faded typed sheet pinned to a corkboard, rows of glyphs with black redaction bars struck across some of them.', fallback: 'ritual-order icon', spec: 'WebP 768/1280 landscape 3:2. TEMPORARY until R05_the_redaction_hero.png arrives', provenance: { source: 'TEMPORARY in-house composite (scripts/make-temp-redaction-card.ts) from the corkboard backdrop; replace with a commissioned R05 card', date: '2026-11-29', licence: 'The Dismal Studio', notes: 'Generated PNG kept in art/originals/rituals/R05_the_redaction_hero_TEMP.png. Lab ritual.' } },
  { id: 'archive-transmission', kind: 'archive', path: 'art/comms-officer-{w}.webp', widths: [640, 1024], status: 'final', alt: 'A communications officer, seen from behind, faces a towering wall of glyph-lit panels beneath a black eclipse.', fallback: 'Canvas atmosphere', spec: 'WebP 640/1024 from the original PNG (scripts/make-art.py)', focus: '50% 62%', provenance: { source: 'Nhuum artwork pack 1 (ChatGPT image generation), supplied by Will', date: '2026-11-28', licence: 'Commissioned for Nhuum by The Dismal Studio', notes: 'Original PNG kept in art/originals/03_communications_officer.png' } },
  { id: 'archive-window', kind: 'archive', path: 'art/window/master-{w}.webp', widths: [960, 2048], status: 'final', alt: 'The observation deck: two empty chairs before a long window, a cracked planet glowing below, a thin moon beyond.', fallback: 'Canvas atmosphere', spec: 'WebP 960/2048 from MASTER.png (scripts/make-window.py)', focus: '55% 45%', provenance: { source: 'Nhuum animation layer pack (ChatGPT image generation), supplied by Will', date: '2026-11-28', licence: 'Commissioned for Nhuum by The Dismal Studio', notes: 'Originals kept in art/originals/window/' } },
  archive('archive-residential', 'Rows of identical cabin doors, all closed.'),
  { id: 'archive-observatory', kind: 'archive', path: 'art/observatory-{w}.webp', widths: [640, 1024], status: 'final', alt: 'A figure in a long coat stands on a rail, looking out at a colossal ringed tower in the fog.', fallback: 'Canvas atmosphere', spec: 'WebP 640/1024 from the original PNG (scripts/make-art.py)', focus: '50% 40%', provenance: { source: 'Nhuum artwork pack 1 (ChatGPT image generation), supplied by Will', date: '2026-11-28', licence: 'Commissioned for Nhuum by The Dismal Studio', notes: 'Original PNG kept in art/originals/05_observatory.png' } },
  archive('archive-ocean', 'Black water under a ceiling too high to see.'),
  archive('archive-crew-photo', 'A faded crew photograph; one figure at the back has no face.'),
  { id: 'archive-cathedral', kind: 'archive', path: 'art/unmeasured-{w}.webp', widths: [640, 1024], status: 'final', alt: 'A vast nave of stone, walled with carved numerals, receding into fog.', fallback: 'Canvas atmosphere', spec: 'WebP 640/1024 from the original PNG (scripts/make-art.py)', focus: '60% 20%', provenance: { source: 'Nhuum artwork pack 1 (ChatGPT image generation), supplied by Will', date: '2026-11-28', licence: 'Commissioned for Nhuum by The Dismal Studio', notes: 'Original PNG kept in art/originals/01_unmeasured.png' } },
  archive('archive-biological', 'Drawers of labelled sample jars.'),
  { id: 'archive-unplanned', kind: 'archive', path: 'art/unmeasured-{w}.webp', widths: [640, 1024], status: 'final', alt: 'A walkway of carved stone runs out over nothing.', fallback: 'Canvas atmosphere', spec: 'WebP 640/1024 from the original PNG (scripts/make-art.py)', focus: '30% 80%', provenance: { source: 'Nhuum artwork pack 1 (ChatGPT image generation), supplied by Will', date: '2026-11-28', licence: 'Commissioned for Nhuum by The Dismal Studio', notes: 'Original PNG kept in art/originals/01_unmeasured.png' } },
  archive('archive-duplicate-chamber', 'This room, again, from behind your own chair.'),
  { id: 'app-icon', kind: 'icon', path: 'art/icon-512.webp', status: 'final', alt: 'Nhuum', fallback: 'n/a', spec: 'PNG 32/64/180/192/512, maskable + monochrome 192/512, Android adaptive layers with a themed layer (scripts/make-app-icon.py)', provenance: { source: 'Drawn in-house: the Eye as a total eclipse (scripts/make-app-icon.py)', date: '2026-12-17', licence: 'The Dismal Studio', notes: 'Masters in art/originals/icon/app-icon-master.png and app-icon-monochrome.png. Chosen by Will on 17 Dec 2026, replacing cracked Orrin with the limb. The sigil (make-icon.py) stays as the emblem and splash.' } },
  ...evidence(),
];

export const AUDIO: AudioAsset[] = [
  { id: 'terminal-ambient', kind: 'ambience', path: 'audio/terminal-ambient.mp3', status: 'final', loop: true, gain: 1, fallback: 'Synthesised drone and ventilation (src/audio/engine.ts)', spec: 'MP3 or M4A, seamless loop 2–4 min, about -20 LUFS, no percussion, no vocals', provenance: { source: 'Suno (The Severance)', clipId: '0959a07b-34a3-4ef2-b896-1eac301c4d9d', prompt: 'See docs/audio/PROVENANCE.md', date: '2026-11-28', licence: 'Generated on a Suno Pro subscription; confirm the Suno commercial-use terms before release' } },
  { id: 'ritual-ambient', kind: 'music', path: 'audio/ritual-ambient.mp3', status: 'final', loop: true, gain: 1, fallback: 'Synthesised harmonic bed', spec: 'Seamless loop 2–4 min, about -22 LUFS, no stingers, no dominant melody', provenance: { source: 'Suno (The Constant (Deeper))', clipId: '489de153-4b10-4583-9879-ec9bae8f2985', prompt: 'See docs/audio/PROVENANCE.md', date: '2026-11-28', licence: 'Generated on a Suno Pro subscription; confirm the Suno commercial-use terms before release' } },
  { id: 'containment-ambient', kind: 'ambience', path: 'audio/containment-ambient.mp3', status: 'final', loop: true, gain: 1, fallback: 'Synthesised dissonant layer', spec: 'Seamless loop, about -22 LUFS, restrained dynamics, no sudden events', provenance: { source: 'Suno (Containment Failure)', clipId: '72a9d79d-6830-4075-93ec-41df35f9eead', prompt: 'See docs/audio/PROVENANCE.md', date: '2026-11-28', licence: 'Generated on a Suno Pro subscription; confirm the Suno commercial-use terms before release' } },
  { id: 'score', kind: 'music', path: 'audio/score.mp3', status: 'placeholder', loop: true, gain: 1, fallback: 'Synthesised interim score: distant detuned pads in D minor, a low drone, far-off tones through a long echo, tape wow, flutter and hiss (src/audio/engine.ts)', spec: 'Seamless loop 3–6 min, about -22 LUFS; eerie, distant, dusty 1980s film score; plays under every screen, quieter during puzzles' },
  { id: 'archive-ambient', kind: 'music', path: 'audio/archive-ambient.mp3', status: 'final', loop: true, gain: 1, fallback: 'Synthesised low strings', spec: 'Seamless loop, about -20 LUFS', provenance: { source: 'Suno (The Unmeasured)', clipId: '99afa566-7941-4f52-bbae-5f4331a76d6d', prompt: 'See docs/audio/PROVENANCE.md', date: '2026-11-28', licence: 'Generated on a Suno Pro subscription; confirm the Suno commercial-use terms before release' } },
  { id: 'tribute-complete', kind: 'sfx', path: 'audio/tribute-complete.mp3', status: 'final', loop: false, gain: 1, fallback: 'Synthesised choir swell', spec: '3–6 s, dry ending, no clipping', provenance: { source: 'Suno (Tribute Accepted)', clipId: 'a5d733e1-336e-4741-a74b-05aba727705a', prompt: 'See docs/audio/PROVENANCE.md', date: '2026-11-28', licence: 'Generated on a Suno Pro subscription; confirm the Suno commercial-use terms before release' } },
  { id: 'acceptance-groan', kind: 'sfx', path: 'audio/acceptance-groan.mp3', status: 'placeholder', loop: false, gain: 1, fallback: 'Synthesised sub-bass groan with a throat rattle and a tape-stretched tail (engine.accept)', spec: '5–7 s, enormous and low (fundamental 30–50 Hz), guttural and organic, slowly pitching down like stretched tape; long dark tail; no melody, no clipping. Played once as each tribute is accepted.' },
  // Interface sounds (src/audio/kit.ts). Each plays through the Interface slider; files are decoded once and played with a slight pitch drift.
  { id: 'ui-soft-click', kind: 'sfx', path: 'audio/ui-soft-click.mp3', status: 'placeholder', loop: false, gain: 1, fallback: 'Synthesised tape-counter tick (kit: tick)', spec: 'Navigation and selection. Under 60 ms, very quiet, dry; a tape counter clicking over, no tone' },
  { id: 'ui-relay-place', kind: 'sfx', path: 'audio/ui-relay-place.mp3', status: 'placeholder', loop: false, gain: 1, fallback: 'Synthesised relay closing with a contact bounce (kit: place)', spec: 'Placing a number. Under 100 ms, dry, a small 1980s relay closing; dull top end, no pitch' },
  { id: 'ui-relay-note', kind: 'sfx', path: 'audio/ui-relay-note.mp3', status: 'placeholder', loop: false, gain: 1, fallback: 'Synthesised light relay (kit: note)', spec: 'Pencil marks and hints. Under 60 ms, lighter and quieter than the place relay' },
  { id: 'ui-tape-erase', kind: 'sfx', path: 'audio/ui-tape-erase.mp3', status: 'placeholder', loop: false, gain: 1, fallback: 'Synthesised tape drag and relay release (kit: erase)', spec: 'Erasing. Under 150 ms, a short tape scrub backwards ending in a soft release click' },
  { id: 'ui-relay-step', kind: 'sfx', path: 'audio/ui-relay-step.mp3', status: 'placeholder', loop: false, gain: 1, fallback: 'Synthesised relay with a faint climbing resonance (kit: step)', spec: 'Each Conduit step. Under 250 ms; a file loses the climbing scale, so keep it tonally neutral' },
  { id: 'ui-refused-thunk', kind: 'sfx', path: 'audio/ui-refused-thunk.mp3', status: 'placeholder', loop: false, gain: 1, fallback: 'Synthesised dull felt thunk (kit: refused)', spec: 'A refused move. Under 250 ms, low and muffled, a key that will not go down; never a buzzer or alarm' },
  { id: 'ui-wax-seal', kind: 'sfx', path: 'audio/ui-wax-seal.mp3', status: 'placeholder', loop: false, gain: 1, fallback: 'Synthesised press, wax give and sticky lift (kit: seal)', spec: 'A daily seal pressed. 0.5–1 s: a heavy stamp landing in warm wax, then lifting away' },
  { id: 'ui-teleprinter', kind: 'sfx', path: 'audio/ui-teleprinter.mp3', status: 'placeholder', loop: false, gain: 1, fallback: 'Synthesised teleprinter line and line feed (kit: teleprinter)', spec: 'An archive record recovered. 1–2 s, a teleprinter heard through a wall typing a few words, then a line feed; dry ending' },
  { id: 'ui-crt-hum', kind: 'sfx', path: 'audio/ui-crt-hum.mp3', status: 'placeholder', loop: false, gain: 1, fallback: 'Synthesised CRT thump, mains hum and static (kit: hum)', spec: 'A screen opening. Under 1 s, very quiet: an old monitor warming up; no high whine' },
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
