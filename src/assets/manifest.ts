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
  { id: 'terminal-bg', kind: 'background', path: 'art/terminal-bg.webp', status: 'placeholder', alt: 'The communications chamber: a single CRT terminal in a cramped steel room.', fallback: 'Canvas atmosphere (src/fx/atmosphere.ts)', spec: 'WebP portrait, 1080×1920 source, important detail in the top 40%, dark lower half for UI' },
  { id: 'exterior-bg', kind: 'background', path: 'art/exterior-bg.webp', status: 'placeholder', alt: 'An obscured exterior view: a black disc eclipsing the stars.', fallback: 'Canvas atmosphere', spec: 'WebP, portrait 1080×1920 and landscape 1920×1080 crops' },
  { id: 'corridor-bg', kind: 'background', path: 'art/corridor-bg.webp', status: 'placeholder', alt: 'An industrial corridor receding too far.', fallback: 'Canvas atmosphere', spec: 'WebP portrait 1080×1920' },
  { id: 'terminal-bg-alt', kind: 'background', path: 'art/terminal-bg-alt.webp', status: 'placeholder', alt: 'The communications chamber during containment failure: red emergency light.', fallback: 'terminal-bg with the canvas warning light', spec: 'WebP portrait 1080×1920, same framing as terminal-bg; shown while containment is unstable' },
  { id: 'corridor-bg-figure', kind: 'background', path: 'art/corridor-bg-figure.webp', status: 'placeholder', alt: 'The corridor again. Someone is standing at the far end.', fallback: 'Canvas figures (src/fx/atmosphere.ts)', spec: 'WebP portrait 1080×1920, same framing as corridor-bg; a rare variant at high Assimilation' },
  { id: 'constant-sigil', kind: 'emblem', path: 'art/constant-sigil.svg', status: 'placeholder', alt: 'The sigil of the Constant: concentric broken rings.', fallback: 'Inline SVG sigil (src/ui/art.ts)', spec: 'SVG or transparent PNG, square, single colour on transparent' },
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
  archive('archive-transmission', 'A waveform printout with one spike that is too regular.'),
  archive('archive-residential', 'Rows of identical cabin doors, all closed.'),
  archive('archive-observatory', 'An observatory telescope pointing down into the floor.'),
  archive('archive-ocean', 'Black water under a ceiling too high to see.'),
  archive('archive-crew-photo', 'A faded crew photograph; one figure at the back has no face.'),
  archive('archive-cathedral', 'A vast nave walled with carved numerals.'),
  archive('archive-biological', 'Drawers of labelled sample jars.'),
  archive('archive-unplanned', 'A corridor numbered in chalk, receding.'),
  archive('archive-duplicate-chamber', 'This room, again, from behind your own chair.'),
  { id: 'app-icon', kind: 'icon', path: 'icons/app-icon.svg', status: 'final', alt: 'Nhuum', fallback: 'n/a', spec: 'SVG + PNG 192/512 + maskable; generated by scripts/make-icons.mjs', provenance: { source: 'Drawn in code for the prototype (scripts/make-icons.mjs)' } },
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

/** URL for a delivered asset, or null while it is a placeholder. */
export function assetUrl(asset: { path: string; status: AssetStatus } | undefined): string | null {
  if (!asset || asset.status !== 'final') return null;
  return `${import.meta.env.BASE_URL}${asset.path}`;
}
