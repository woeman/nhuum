// Inline SVG art used until (and alongside) delivered artwork: ritual marks,
// navigation icons, the Constant's sigil and the wordmark. All original.

const svg = (body: string, vb = '0 0 24 24', cls = 'icon') =>
  `<svg class="${cls}" viewBox="${vb}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square" stroke-linejoin="miter">${body}</svg>`;

export const ICONS = {
  terminal: svg('<rect x="3" y="4" width="18" height="13"/><path d="M7 21h10M12 17v4M6.5 8.5l3 2.5-3 2.5M11.5 13.5h5"/>'),
  rituals: svg('<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4z"/><path d="M14 14l5 5M19 14l-5 5"/>'),
  archive: svg('<path d="M3 6h18v4H3zM5 10v10h14V10M10 14h4"/>'),
  log: svg('<path d="M5 3h11l3 3v15H5z M8 9h8M8 13h8M8 17h5"/>'),
  settings: svg('<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>'),
  back: svg('<path d="M15 5l-7 7 7 7"/>'),
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  help: svg('<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7v.5M12 17.2v.3"/>'),
  hint: svg('<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>'),
  legend: svg('<path d="M4 5h6v14H4zM14 5h6v14h-6z M6.5 9h1M6.5 13h1M16.5 9h1M16.5 13h1"/>'),
  restart: svg('<path d="M4 12a8 8 0 1 0 2.3-5.7M4 4v5h5"/>'),
  sound: svg('<path d="M4 9h4l5-4v14l-5-4H4z M16.5 9a4 4 0 0 1 0 6M19 6.5a7.5 7.5 0 0 1 0 11"/>'),
  muted: svg('<path d="M4 9h4l5-4v14l-5-4H4z M17 9.5l4 5M21 9.5l-4 5"/>'),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7"/>'),
  lock: svg('<rect x="5" y="10.5" width="14" height="10"/><path d="M8 10.5V7a4 4 0 0 1 8 0v3.5"/>'),
  play: svg('<path d="M8 5v14l11-7z"/>'),
  pause: svg('<path d="M8 5v14M16 5v14"/>'),
};

/** Ritual marks (placeholders for ritual-* artwork). */
export const RITUAL_ART: Record<string, string> = {
  order: svg(
    '<rect x="6" y="6" width="36" height="36"/><path d="M18 6v36M30 6v36M6 18h36M6 30h36" stroke-width="1"/><path d="M10 10h4v4h-4zM34 34h4v4h-4z" fill="currentColor" stroke="none"/><circle cx="24" cy="24" r="3.2" fill="currentColor" stroke="none"/>',
    '0 0 48 48',
    'ritual-art',
  ),
  tribute: svg(
    '<path d="M6 6h36v36H6z"/><path d="M6 18h36M6 30h36M18 6v36M30 6v36" stroke-width="1"/><path d="M6 6l12 12M18 18L6 6" /><path d="M6 6h12v12H6z" fill="currentColor" fill-opacity=".25" stroke="none"/><path d="M30 18h12v12H30z" fill="currentColor" fill-opacity=".25" stroke="none"/><path d="M30 18l12 12" />',
    '0 0 48 48',
    'ritual-art',
  ),
  precedence: svg(
    '<rect x="6" y="6" width="36" height="36"/><path d="M18 6v36M30 6v36M6 18h36M6 30h36" stroke-width="1"/><path d="M20 10l-4 2l4 2M28 34l4 2l-4 2M10 28l2-4l2 4" stroke-width="1.6"/><circle cx="24" cy="24" r="3" fill="currentColor" stroke="none"/>',
    '0 0 48 48',
    'ritual-art',
  ),
  // The Redaction (lab): a grid with two bars struck across it, corner to corner, never side by side.
  redaction: svg(
    '<rect x="6" y="6" width="36" height="36"/><path d="M18 6v36M30 6v36M6 18h36M6 30h36" stroke-width="1"/><path d="M8.5 11.5h7M32.5 23.5h7M20.5 35.5h7" stroke-width="5" stroke-linecap="butt"/><circle cx="24" cy="12" r="3.6" stroke-width="1.2"/>',
    '0 0 48 48',
    'ritual-art',
  ),
  conduit: svg(
    '<path d="M10 10h10v10H10v10h20V10h8v28H10" stroke-width="2.4"/><circle cx="10" cy="10" r="3.5" fill="currentColor" stroke="none"/><circle cx="10" cy="38" r="3.5"/>',
    '0 0 48 48',
    'ritual-art',
  ),
};

/** The Constant's sigil: broken concentric rings, never closed. */
export const SIGIL = svg(
  '<path d="M38.5 16 A16 16 0 1 0 40 26" stroke-width="2"/><path d="M14.5 31.5 A11 11 0 0 1 33 15.5" stroke-width="2"/><path d="M29.5 27.5 A6 6 0 0 1 18.5 24" stroke-width="2"/><circle cx="24" cy="24" r="1.8" fill="currentColor" stroke="none"/><path d="M24 2v5M24 41v5M2 24h5M41 24h5" stroke-width="1.2"/>',
  '0 0 48 48',
  'sigil',
);
