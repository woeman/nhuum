"""Builds the puzzle backdrops and the ritual card art (Nov 29 packs) from the
untouched originals in art/originals/backdrops/ and art/originals/rituals/.

Backdrops (dark, glyph-free surfaces behind the boards): portrait at 720 and
1024 px wide, landscape at 1280 and 1672. Ritual art: square card at 320 and
640, landscape hero at 768 and 1280. WebP, never cropped here (CSS crops).

    python3 scripts/make-surfaces.py   (needs Pillow)
"""
from pathlib import Path
from PIL import Image

SRC = Path('art/originals')
OUT_B = Path('public/art/backdrops')
OUT_R = Path('public/art/rituals')
OUT_B.mkdir(parents=True, exist_ok=True)
OUT_R.mkdir(parents=True, exist_ok=True)

BACKDROPS = {'B01_formica': 'formica', 'B02_crt': 'crt', 'B03_corkboard': 'corkboard',
             'B04_brushed_steel': 'steel', 'B05_green_wall': 'green-wall', 'B06_graph_paper': 'graph-paper',
             # The Precedence's own pair (Nov 29 later)
             'B07_wardroom_slate': 'slate', 'B08_oxblood_leatherette': 'leatherette'}
RITUALS = {'R02_the_order': 'order', 'R03_the_conduit': 'conduit'}
# The Tribute revision (Nov 29, alien glyphs on the tokens) came as square and
# portrait only: its hero is a 3:2 cut of the square, centred on the tray.
TRIBUTE = 'R01_the_tribute_alien_glyphs'


def build(src: Path, out: Path, widths, quality, crop=None):
    im = Image.open(src).convert('RGB')
    if crop:
        im = im.crop(crop)
    for w in widths:
        h = round(im.height * w / im.width)
        im.resize((w, h), Image.LANCZOS).save(f'{out}-{w}.webp', quality=quality, method=6)


for src, name in BACKDROPS.items():
    build(SRC / 'backdrops' / f'{src}_portrait.png', OUT_B / f'{name}-portrait', (720, 1024), 86)
    build(SRC / 'backdrops' / f'{src}_landscape.png', OUT_B / f'{name}-landscape', (1280, 1672), 86)

for src, name in RITUALS.items():
    build(SRC / 'rituals' / f'{src}_square.png', OUT_R / f'{name}-square', (320, 640), 80)
    build(SRC / 'rituals' / f'{src}_hero.png', OUT_R / f'{name}-hero', (768, 1280), 80)

build(SRC / 'rituals' / f'{TRIBUTE}_square.png', OUT_R / 'tribute-square', (320, 640), 80)
build(SRC / 'rituals' / f'{TRIBUTE}_square.png', OUT_R / 'tribute-hero', (768, 1254), 80, crop=(0, 60, 1254, 896))

# The Precedence card (Nov 29): square and portrait only; the hero is a 3:2 cut
# of the square, centred on the row of weights.
build(SRC / 'rituals' / 'R04_the_precedence_square.png', OUT_R / 'precedence-square', (320, 640), 80)
build(SRC / 'rituals' / 'R04_the_precedence_square.png', OUT_R / 'precedence-hero', (768, 1254), 80, crop=(0, 260, 1254, 1096))
