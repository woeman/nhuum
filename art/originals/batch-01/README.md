# Nhuum — 1980s Science-Fiction Art Batch 01

Four original, AI-generated concept paintings for the Nhuum prototype. These are source PNGs for Claude Code to review and integrate; preserve the originals and make optimized WebP derivatives through the existing art pipeline.

## Assets and suggested slots

| File | Suggested use | Existing slot |
|---|---|---|
| `01_terminal_containment_alt.png` | Unstable-containment terminal / welcome-card background; central area intentionally dark for readable UI | `terminal-bg-alt` (or new welcome-card slot if more appropriate) |
| `02_corridor_figure.png` | Archive corridor plate; distant figure makes scale uncanny | `corridor-bg-figure` |
| `03_captain_portrait.png` | Captain record portrait; original character, not based on an actor | `captain-portrait` |
| `04_unmeasured_exterior.png` | Exterior/setting plate for onboarding, archive, or terminal feature card | `exterior-bg` |

## Art direction

Original 1980s science-fiction paperback and practical-miniature film-still sensibility: painterly matte realism, analog grain, faded print, lifted blacks, industrial detail, restrained amber/violet/cold blue-gray palette. The Unmeasured should read at once as inhabited industrial spacecraft and impossible civic structure. Crimson is reserved for danger. No text or logos are embedded in the images.

## Integration notes

- Keep all puzzle boards opaque and fully readable; do not put this art behind active puzzle cells or controls.
- Use image crops that retain the observation window / distant city and keep text panels over low-detail dark areas.
- Maintain the game's warm amber interaction color, crimson danger color, cyan puzzle cursor, and phosphor-green radar conventions.
- Follow `docs/ASSETS.md`: keep original PNGs in `art/originals/`, add them to `scripts/make-art.py`, produce responsive WebP derivatives, update only the corresponding manifest entries with provenance, and verify the build.
- These are proposed handoff assets, not yet installed in the GitHub repository or published site.

## Provenance

Generated with OpenAI image generation on 2026-11-28 for The Dismal Studio's original Nhuum project. Prompts specified original characters and designs and excluded franchise references, text, logos, and actor likenesses. Review before release and record final integration details in `docs/ASSETS.md` / the asset manifest.
