"""Build the web-ready artwork from the untouched originals in art/originals/.

Scenes become WebP at 640 and 1024 px wide (quality 80): phones with 2x screens
load the 640, 3x screens and tablets the 1024. The icon and emblem are drawn by
scripts/make-icon.py. Originals are never modified.

    python3 scripts/make-art.py   (needs Pillow)
"""
from PIL import Image

SRC = 'art/originals'
SCENES = {
    '01_unmeasured': 'unmeasured',
    '03_communications_officer': 'comms-officer',
    '04_alien_monolith': 'monolith',
    '05_observatory': 'observatory',
    '06_constant_terminal': 'constant-terminal',
}

for src, name in SCENES.items():
    im = Image.open(f'{SRC}/{src}.png').convert('RGB')
    for w in (640, 1024):
        h = round(im.height * w / im.width)
        im.resize((w, h), Image.LANCZOS).save(f'public/art/{name}-{w}.webp', quality=80, method=6)

# Batch 01 (1980s): portraits at 640 and full width, landscape at 960 and full width.
BATCH = {
    'batch-01/01_terminal_containment_alt': ('containment-alt', (640, 941)),
    'batch-01/02_corridor_figure': ('corridor-figure', (640, 941)),
    'batch-01/03_captain_portrait': ('captain', (640, 1024)),
    'batch-01/04_unmeasured_exterior': ('exterior', (960, 1672)),
}
for src, (name, widths) in BATCH.items():
    im = Image.open(f'{SRC}/{src}.png').convert('RGB')
    for w in widths:
        h = round(im.height * w / im.width)
        im.resize((w, h), Image.LANCZOS).save(f'public/art/{name}-{w}.webp', quality=84, method=6)

# The app icon, favicons and the top-bar emblem come from scripts/make-icon.py (Nov 29 2026).
# 02_app_icon.png is kept for provenance only.
