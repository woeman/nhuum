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
             'B04_brushed_steel': 'steel', 'B05_green_wall': 'green-wall', 'B06_graph_paper': 'graph-paper'}
RITUALS = {'R01_the_tribute': 'tribute', 'R02_the_order': 'order', 'R03_the_conduit': 'conduit'}


def build(src: Path, out: Path, widths, quality):
    im = Image.open(src).convert('RGB')
    for w in widths:
        h = round(im.height * w / im.width)
        im.resize((w, h), Image.LANCZOS).save(f'{out}-{w}.webp', quality=quality, method=6)


for src, name in BACKDROPS.items():
    build(SRC / 'backdrops' / f'{src}_portrait.png', OUT_B / f'{name}-portrait', (720, 1024), 86)
    build(SRC / 'backdrops' / f'{src}_landscape.png', OUT_B / f'{name}-landscape', (1280, 1672), 86)

for src, name in RITUALS.items():
    build(SRC / 'rituals' / f'{src}_square.png', OUT_R / f'{name}-square', (320, 640), 80)
    build(SRC / 'rituals' / f'{src}_hero.png', OUT_R / f'{name}-hero', (768, 1280), 80)

# The Tribute glyph revision (Nov 29): the tokens carry the ten canonical glyphs
# instead of ordinary digits. It came as square and portrait only, so its hero
# is a 3:2 band cut from the square around the token rows (the one exception to
# "never cropped here"). The digit originals stay in art/originals/rituals/.
GLYPH_TRIBUTE = SRC / 'rituals' / 'R01_the_tribute_glyphs_square.png'
build(GLYPH_TRIBUTE, OUT_R / 'tribute-square', (320, 640), 80)
_sq = Image.open(GLYPH_TRIBUTE).convert('RGB')
_band = round(_sq.width * 2 / 3)
_top = 230
_sq = _sq.crop((0, _top, _sq.width, _top + _band))
for w in (768, 1280):
    _sq.resize((w, round(_band * w / _sq.width)), Image.LANCZOS).save(OUT_R / f'tribute-hero-{w}.webp', quality=80, method=6)
