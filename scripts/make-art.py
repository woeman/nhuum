"""Build the web-ready artwork from the untouched originals in art/originals/.

Scenes become WebP at 640 and 1024 px wide (quality 80): phones with 2x screens
load the 640, 3x screens and tablets the 1024. The icon becomes the PWA and
favicon PNGs plus a maskable version padded to the safe zone, and a cropped
emblem for the interface. Originals are never modified.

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

icon = Image.open(f'{SRC}/02_app_icon.png').convert('RGB')
for size, name in [(192, 'icon-192.png'), (512, 'icon-512.png'), (180, 'apple-touch-icon.png'), (32, 'favicon-32.png'), (64, 'favicon-64.png')]:
    icon.resize((size, size), Image.LANCZOS).save(f'public/icons/{name}', optimize=True)
mask = Image.new('RGB', (512, 512), (8, 7, 6))
mask.paste(icon.resize((420, 420), Image.LANCZOS), (46, 46))
mask.save('public/icons/icon-maskable-512.png', optimize=True)
W = icon.width
disc = icon.crop((int(W * 0.14), int(W * 0.14), int(W * 0.86), int(W * 0.86)))
for size in (96, 256):
    disc.resize((size, size), Image.LANCZOS).save(f'public/art/emblem-{size}.webp', quality=82, method=6)
icon.resize((512, 512), Image.LANCZOS).save('public/art/icon-512.webp', quality=82, method=6)
