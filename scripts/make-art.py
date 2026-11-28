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

# Landscape art: limited by its height, so it ships at full width for tall phones.
LANDSCAPE = {'07_station_window': 'station-window', '08_station_window_violet': 'violet-window'}
for src, name in LANDSCAPE.items():
    im = Image.open(f'{SRC}/{src}.png').convert('RGB')
    for w in (960, im.width):
        h = round(im.height * w / im.width)
        # Dark scenes band easily, so these keep a higher quality.
        im.resize((w, h), Image.LANCZOS).save(f'public/art/{name}-{w if w != im.width else 1672}.webp', quality=90, method=6)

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
