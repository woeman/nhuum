"""TEMPORARY card art for The Precedence (Futoshiki, lab ritual) until a
commissioned R04 card arrives. Composited from the Formica backdrop original:
five worn brass discs of rising size in a row, thin incised chevrons between
them, lit by the same warm lamp glow as the other cards, then grained and
vignetted. No digits or letters.

Writes art/originals/rituals/R04_the_precedence_{square,hero}_TEMP.png and the
WebP cuts in public/art/rituals/precedence-{square,hero}-{w}.webp.

    python3 scripts/make-temp-precedence-card.py   (needs Pillow)
"""
import math
import random
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageChops, ImageEnhance

SRC = Path('art/originals/backdrops/B01_formica_landscape.png')
ORIG = Path('art/originals/rituals')
OUT = Path('public/art/rituals')
OUT.mkdir(parents=True, exist_ok=True)
random.seed(4)


def disc(r):
    """A worn brass coin, lit from the upper left, as RGBA."""
    s = r * 2 + 8
    im = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    px = im.load()
    c = s / 2
    for y in range(s):
        for x in range(s):
            dx, dy = (x - c) / r, (y - c) / r
            d = math.hypot(dx, dy)
            if d > 1:
                continue
            light = 0.5 + 0.5 * max(0, -(dx * 0.6 + dy * 0.8))
            if d > 0.86:  # bevelled rim: bright toward the lamp, dark away from it
                light *= 1 + 0.35 * (-(dx * 0.6 + dy * 0.8) / max(d, 1e-6))
            light *= 1 - 0.25 * d * d  # worn, slightly domed face
            n = random.uniform(0.85, 1.08)
            k = light * n
            px[x, y] = (int(min(255, 168 * k)), int(min(255, 124 * k)), int(min(255, 66 * k)), 255)
    return im.filter(ImageFilter.GaussianBlur(0.6))


def chevron(draw, x, y, size, width, color):
    # '<' : the point faces the smaller disc on the left
    draw.line([(x + size * 0.5, y - size), (x - size * 0.5, y), (x + size * 0.5, y + size)], fill=color, width=width, joint='curve')


def compose(w, h, scale):
    base = Image.open(SRC).convert('RGB')
    # cover-crop the backdrop to w×h
    k = max(w / base.width, h / base.height)
    base = base.resize((math.ceil(base.width * k), math.ceil(base.height * k)), Image.LANCZOS)
    base = base.crop(((base.width - w) // 2, (base.height - h) // 2, (base.width - w) // 2 + w, (base.height - h) // 2 + h))
    base = ImageEnhance.Brightness(base).enhance(0.8)

    # warm lamp pool from upper left
    glow = Image.new('L', (w, h), 0)
    ImageDraw.Draw(glow).ellipse([-w * 0.3, -h * 0.4, w * 0.8, h * 0.95], fill=255)
    glow = glow.filter(ImageFilter.GaussianBlur(w * 0.16))
    warm = Image.new('RGB', (w, h), (255, 176, 96))
    base = Image.composite(ImageChops.blend(base, ImageChops.multiply(base, warm).point(lambda v: min(255, int(v * 1.9))), 0.85), base, glow)

    layer = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    shadow = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    radii = [0.042, 0.05, 0.058, 0.066, 0.074]
    gap = w * 0.17 * scale
    x0 = w / 2 - gap * 2
    cy = h * 0.56
    for i, rr in enumerate(radii):
        r = int(rr * w * scale)
        d = disc(r)
        cx = int(x0 + gap * i)
        ImageDraw.Draw(shadow).ellipse([cx - r + r * 0.25, cy - r + r * 0.35, cx + r + r * 0.25, cy + r + r * 0.35], fill=(0, 0, 0, 170))
        layer.alpha_composite(d, (cx - d.width // 2, int(cy - d.height / 2)))
    shadow = shadow.filter(ImageFilter.GaussianBlur(w * 0.012))
    incised = ImageDraw.Draw(layer)
    for i in range(4):
        cx = x0 + gap * i + gap / 2
        sz = w * 0.022 * scale
        lw = max(3, int(w * 0.006 * scale))
        chevron(incised, cx + lw * 0.6, cy + lw * 0.6, sz, lw, (20, 12, 6, 200))
        chevron(incised, cx, cy, sz, lw, (178, 136, 78, 235))
    out = base.convert('RGBA')
    out.alpha_composite(shadow)
    out.alpha_composite(layer)
    out = out.convert('RGB')

    # faded film: lift blacks, desaturate, grain, vignette
    out = ImageEnhance.Color(out).enhance(0.72)
    out = out.point(lambda v: int(14 + v * 0.9))
    grain = Image.effect_noise((w, h), 22).convert('RGB')
    out = ImageChops.blend(out, ImageChops.overlay(out, grain), 0.35)
    vig = Image.new('L', (w, h), 0)
    ImageDraw.Draw(vig).ellipse([-w * 0.15, -h * 0.2, w * 1.15, h * 1.2], fill=255)
    vig = vig.filter(ImageFilter.GaussianBlur(w * 0.12))
    out = Image.composite(out, out.point(lambda v: int(v * 0.35)), vig)
    return out


def save(im, stem, widths, name):
    im.save(ORIG / f'R04_the_precedence_{name}_TEMP.png')
    for wd in widths:
        hh = round(im.height * wd / im.width)
        im.resize((wd, hh), Image.LANCZOS).save(OUT / f'{stem}-{wd}.webp', quality=80, method=6)


save(compose(1254, 1254, 1.1), 'precedence-square', (320, 640), 'square')
save(compose(1536, 1024, 1.0), 'precedence-hero', (768, 1280), 'hero')
