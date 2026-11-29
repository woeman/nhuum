"""The Nhuum sigil and app icon, drawn from the Lexicon (Nov 29 2026).

Replaces the glossy pack-1 app icon (art/originals/02_app_icon.png, kept for
provenance). The mark is the Eye (glyph 5: a broken ring around a single dot,
the only glyph with something inside) set inside a wider broken ring. Every ring is broken: the Constant never closes a
circle. It is stamped in faded bone on near-black and worn by a fixed-seed
texture (ink loss, speckle, a few scratches), so every build is identical.

Writes:
  art/originals/icon/sigil-master.png   2048 transparent sigil (master)
  art/originals/icon/icon-master.png    1024 full square icon (master)
  public/icons/*                        PWA, apple-touch and favicon PNGs, maskable
  public/art/emblem-{96,256}.webp       the top-bar sigil (transparent)
  public/art/icon-512.webp              the icon for in-app use
  assets/*.png                          sources for `npm run native:assets`

    python3 scripts/make-icon.py   (needs Pillow and numpy)
"""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

BG = (11, 9, 7)
INK = (214, 184, 128)  # faded bone-amber
SS = 4  # supersampling

rng = np.random.default_rng(1979)


def smooth_noise(n: int, scale: int) -> np.ndarray:
    """Low-frequency noise in [0, 1], n×n, by blurring and upscaling random cells."""
    cells = max(2, n // scale)
    im = Image.fromarray((rng.random((cells, cells)) * 255).astype(np.uint8)).resize((n, n), Image.BICUBIC)
    a = np.asarray(im.filter(ImageFilter.GaussianBlur(scale / 6)), dtype=np.float32) / 255
    return (a - a.min()) / max(1e-6, a.max() - a.min())


def sigil_mask(n: int, extent: float = 1.0) -> Image.Image:
    """The mark as an L mask, n×n, drawn at SS× and reduced. extent scales it about the centre."""
    N = n * SS
    m = Image.new('L', (N, N), 0)
    d = ImageDraw.Draw(m)
    c = N / 2
    u = N / 1024 * extent  # one unit of the 1024 design grid

    def arc(r: float, w: float, a0: float, a1: float):
        d.arc((c - r, c - r, c + r, c + r), a0, a1, fill=255, width=round(w))

    # Outer ring, broken at the upper right (the gap the Hollow keeps).
    arc(420 * u, 34 * u, -28, 302)
    # The Eye: glyph 5 at 24 units → 28.75 px a unit, so ring r 8 → 230, stroke 2.4 → 69, dot 2.3 → 66.
    g = 28.75 * u
    arc(8 * g, 2.4 * g, 135, 315)
    arc(8 * g, 2.4 * g, 343, 467)
    r = 2.3 * g
    d.ellipse((c - r, c - r, c + r, c + r), fill=255)
    return m.resize((n, n), Image.LANCZOS)


def wear(n: int) -> np.ndarray:
    """Multiplier in [0, 1]: where the stamp took ink. Same seed, same wear."""
    blot = smooth_noise(n, max(8, n // 9))
    fine = smooth_noise(n, max(3, n // 60))
    take = np.clip((blot * 0.65 + fine * 0.35 - 0.12) * 3.6, 0, 1)  # patchy ink loss
    speck = rng.random((n, n)) > 0.06  # pinholes
    out = (0.35 + 0.65 * take) * speck * (0.78 + 0.22 * fine)
    # A few scratches across the face.
    im = Image.fromarray((out * 255).astype(np.uint8))
    d = ImageDraw.Draw(im)
    for _ in range(7):
        x0, y0 = rng.random(2) * n
        ang = rng.random() * np.pi
        L = n * (0.15 + rng.random() * 0.35)
        d.line((x0, y0, x0 + L * np.cos(ang), y0 + L * np.sin(ang)), fill=0, width=max(1, n // 400))
    return np.asarray(im, dtype=np.float32) / 255


def sigil(n: int, extent: float = 1.0, worn: bool = True) -> Image.Image:
    """The worn sigil in ink on transparent, n×n."""
    m = np.asarray(sigil_mask(n, extent), dtype=np.float32) / 255
    if worn:
        m = m * np.clip(wear(n) * 1.1, 0, 1)
    rgba = np.zeros((n, n, 4), dtype=np.uint8)
    rgba[..., :3] = INK
    rgba[..., 3] = (m * 255).astype(np.uint8)
    im = Image.fromarray(rgba, 'RGBA')
    # Ink spread: a soft halo under the stamp.
    halo = im.filter(ImageFilter.GaussianBlur(n / 180))
    halo.putalpha(halo.getchannel('A').point(lambda a: int(a * 0.35)))
    return Image.alpha_composite(halo, im)


def ground(n: int) -> Image.Image:
    """Near-black, faintly mottled and vignetted, like old enamel."""
    mott = smooth_noise(n, max(8, n // 6))
    grain = rng.random((n, n))
    yy, xx = np.mgrid[0:n, 0:n] / n - 0.5
    vig = 1 - np.clip((xx**2 + yy**2) * 1.6, 0, 1) * 0.5
    lum = (0.86 + 0.2 * mott + 0.08 * grain) * vig
    arr = np.clip(np.array(BG, dtype=np.float32)[None, None, :] * lum[..., None] * 1.35, 0, 255).astype(np.uint8)
    return Image.fromarray(arr, 'RGB').convert('RGBA')


def icon(n: int, extent: float = 1.0) -> Image.Image:
    base = ground(n)
    base.alpha_composite(sigil(n, extent))
    return base.convert('RGB')


os.makedirs('art/originals/icon', exist_ok=True)
os.makedirs('public/icons', exist_ok=True)
os.makedirs('assets', exist_ok=True)

master_sigil = sigil(2048)
master_sigil.save('art/originals/icon/sigil-master.png', optimize=True)
master = icon(1024)
master.save('art/originals/icon/icon-master.png', optimize=True)

# Web icons. Small sizes are drawn fresh at their own size, without the fine wear, so they stay crisp.
for size, name in [(192, 'icon-192.png'), (512, 'icon-512.png'), (180, 'apple-touch-icon.png')]:
    master.resize((size, size), Image.LANCZOS).save(f'public/icons/{name}', optimize=True)
for size, name in [(32, 'favicon-32.png'), (64, 'favicon-64.png')]:
    small = ground(size)
    small.alpha_composite(sigil(size, 1.08, worn=False))
    small.convert('RGB').save(f'public/icons/{name}', optimize=True)
icon(512, 0.78).save('public/icons/icon-maskable-512.png', optimize=True)  # inside the 80% safe circle
master.resize((512, 512), Image.LANCZOS).save('public/art/icon-512.webp', quality=86, method=6)
for size in (96, 256):
    master_sigil.resize((size, size), Image.LANCZOS).save(f'public/art/emblem-{size}.webp', quality=90, method=6)

# Native sources: full icon, adaptive foreground inside the 66% safe zone, plain ground behind, splash.
master.save('assets/icon-only.png', optimize=True)
fg = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0))
fg.alpha_composite(sigil(1024, 0.62))
fg.save('assets/icon-foreground.png', optimize=True)
ground(1024).convert('RGB').save('assets/icon-background.png', optimize=True)
for name in ['splash.png', 'splash-dark.png']:
    sp = Image.new('RGBA', (2732, 2732), BG + (255,))
    s = sigil(560)
    s.putalpha(s.getchannel('A').point(lambda a: int(a * 0.85)))
    sp.alpha_composite(s, ((2732 - 560) // 2, (2732 - 560) // 2))
    sp.convert('RGB').save(f'assets/{name}', optimize=True)
print('sigil and icons written')
