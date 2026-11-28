// Archive filter categories: record `kind` → chip label. Pure data, shared by
// the Archive screen and scripts/archive-check.ts. A record's kind must be one
// of these. Order here is the chip order. Keep labels short (phone width).
export const KINDS: Record<string, string> = {
  transmission: 'Transmissions',
  announcement: 'Announcements',
  note: 'Notes',
  crew: 'Crew',
  roster: 'Rosters',
  rambling: 'Ramblings',
  static: 'Static',
  fragment: 'Fragments',
  intercept: 'Intercepts',
  medical: 'Medical',
  security: 'Security',
  survey: 'Survey',
  radar: 'Radar',
  photograph: 'Photographs',
  architecture: 'Architecture',
  schematic: 'Schematics',
  district: 'Districts',
  census: 'Census',
  newsletter: 'Newsletters',
};
