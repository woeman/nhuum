"""The Nhuum home-screen icon: the Eye as a total eclipse (Dec 17 2026, Will's pick).

The Eye is the Lexicon's numeral for five, a ring that never closes around one dot.
Here the dot is a black moon, the ring is the sun's corona round it, and the ring is
broken at the upper right by one burst of light (the "diamond ring" of an eclipse).
It replaces cracked Orrin with the limb (Dec 4), which is in git history.
Every layer is drawn from a fixed seed, so every build is identical.

The themed icon is a separate silhouette: a thick ring broken at the upper right,
with a four-point star where the light breaks through.

Writes:
  art/originals/icon/app-icon-master.png        1024 full square icon (master)
  art/originals/icon/app-icon-monochrome.png    1024 themed silhouette (master)
  public/icons/icon-{192,512}.png, apple-touch-icon.png, favicon-{32,64}.png
  public/icons/icon-maskable-{192,512}.png      content inside the 80% safe circle
  public/icons/icon-monochrome-{192,512}.png    white on transparent, for themed icons
  public/art/icon-512.webp                      the icon for in-app use
  assets/icon-*.png                             sources for capacitor-assets
  android/app/src/main/res/mipmap-*/            launcher PNGs + monochrome layer
  ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png

    python3 scripts/make-app-icon.py   (needs Pillow and numpy)
"""
import math, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

N = 1024
BG = (6, 7, 12)

def to_img(a):
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))

# ── 3. Eclipse: the Eye as a total eclipse, its ring broken by one flare ──────
def eclipse(scale):
    n = N
    y, x = np.mgrid[0:n, 0:n].astype(np.float32)
    cx = cy = n / 2
    rr = np.sqrt((x - cx) ** 2 + (y - cy) ** 2) / n
    ang = np.arctan2(y - cy, x - cx)
    bg = np.zeros((n, n, 3), np.float32) + np.array([6, 7, 12], np.float32)
    bg += np.array([18, 10, 30], np.float32) * np.clip(1 - rr * 1.6, 0, 1)[..., None]
    stars = (np.random.default_rng(11).random((n, n)) > 0.9993).astype(np.float32)
    stars = np.asarray(Image.fromarray((stars * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8)), np.float32) / 255 * 3
    bg += stars[..., None] * 160 * np.clip((rr - 0.3) * 4, 0, 1)[..., None]
    Rm = 0.24 * scale
    # corona: streamers that fade with distance from the rim
    pol = np.cos(ang * 7 + 0.4) * 0.5 + 0.5
    ray = 0.6 + 0.4 * (np.sin(ang * 37) * 0.5 + 0.5) * pol
    dist = np.clip(rr - Rm, 0, None)
    corona = np.exp(-dist / (0.045 * scale * (0.6 + 0.8 * pol))) * ray
    corona *= (rr > Rm * 0.98)
    rim = np.exp(-((rr - Rm) / (0.006 * scale)) ** 2)
    # the break: the ring is dark over a short arc, and the flare bursts at its edge
    ga = math.radians(-50)
    dang = np.angle(np.exp(1j * (ang - ga)))
    gap = np.clip((np.abs(dang) - 0.5) / 0.18, 0, 1)
    corona *= 0.03 + 0.97 * gap; rim *= gap
    fx, fy = cx + math.cos(ga + 0.6) * Rm * n, cy + math.sin(ga + 0.6) * Rm * n
    fd = np.sqrt((x - fx) ** 2 + (y - fy) ** 2) / n
    flare = np.exp(-fd / (0.016 * scale)) * 1.8 + np.exp(-fd / (0.05 * scale)) * 0.35
    # four-point star spikes on the flare
    sx, sy = np.abs(x - fx) / n, np.abs(y - fy) / n
    spikes = (np.exp(-sy / 0.002) * np.exp(-sx / (0.085 * scale)) + np.exp(-sx / 0.002) * np.exp(-sy / (0.085 * scale))) * 0.9
    warm = np.array([255, 150, 70], np.float32); hot = np.array([255, 236, 205], np.float32)
    out = bg + warm * corona[..., None] * 0.9 + hot * rim[..., None] * 1.0 + hot * (flare + spikes)[..., None]
    moon = rr < Rm
    edge = np.clip((Rm - rr) * n / 1.5, 0, 1)
    out = out * (1 - edge[..., None]) + np.array([4, 4, 6], np.float32) * edge[..., None]
    return to_img(out)


def mono(scale):
    """White on transparent: the broken ring and the star where light breaks through."""
    S = 4; big = N * S; c = big / 2
    im = Image.new('L', (big, big), 0); d = ImageDraw.Draw(im)
    R = 0.255 * scale * big; w = 0.075 * scale * big
    # gap centred on -50 degrees (PIL angles run clockwise from 3 o'clock)
    d.arc([c - R - w / 2, c - R - w / 2, c + R + w / 2, c + R + w / 2], -50 + 36, -50 - 36 + 360, fill=255, width=int(w))
    a = math.radians(-50 + 34)
    fx, fy = c + math.cos(a) * (R + w * 0.1), c + math.sin(a) * (R + w * 0.1)
    L, t = 0.16 * scale * big, 0.035 * scale * big
    d.polygon([(fx, fy - L), (fx + t, fy - t), (fx + L, fy), (fx + t, fy + t), (fx, fy + L), (fx - t, fy + t), (fx - L, fy), (fx - t, fy - t)], fill=255)
    a8 = im.resize((N, N), Image.LANCZOS)
    out = Image.new('RGBA', (N, N), (255, 255, 255, 0)); out.putalpha(a8)
    return out

if __name__ == '__main__':
    for p in ('art/originals/icon', 'public/icons', 'assets'):
        os.makedirs(p, exist_ok=True)
    master = eclipse(1.0).convert('RGB')
    safe = eclipse(0.82).convert('RGB')      # maskable: everything that matters inside the 80% circle
    small = eclipse(1.3).convert('RGB')      # favicons: tighter, so the moon reads at 32 px
    m = mono(1.0)
    master.save('art/originals/icon/app-icon-master.png', optimize=True)
    m.save('art/originals/icon/app-icon-monochrome.png', optimize=True)
    for size, name, im in [(192, 'icon-192.png', master), (512, 'icon-512.png', master), (180, 'apple-touch-icon.png', master), (64, 'favicon-64.png', small), (32, 'favicon-32.png', small)]:
        im.resize((size, size), Image.LANCZOS).save(f'public/icons/{name}', optimize=True)
    for size in (192, 512):
        safe.resize((size, size), Image.LANCZOS).save(f'public/icons/icon-maskable-{size}.png', optimize=True)
        mono(0.8).resize((size, size), Image.LANCZOS).save(f'public/icons/icon-monochrome-{size}.png', optimize=True)
    master.resize((512, 512), Image.LANCZOS).save('public/art/icon-512.webp', quality=88, method=6)

    # Native. The adaptive canvas is 108dp and shows ~72dp; keep the art inside the 66dp safe circle.
    fg = eclipse(0.62).convert('RGB')        # opaque: its own dark sky covers the background layer
    bg = Image.new('RGB', (N, N), BG)
    mono_fg = mono(0.6)
    master.save('assets/icon-only.png', optimize=True)
    fg.save('assets/icon-foreground.png', optimize=True)
    bg.save('assets/icon-background.png', optimize=True)
    mono_fg.save('assets/icon-monochrome.png', optimize=True)
    ios = 'ios/App/App/Assets.xcassets/AppIcon.appiconset'
    if os.path.isdir(ios):
        master.save(f'{ios}/AppIcon-512@2x.png', optimize=True)
    res = 'android/app/src/main/res'
    if os.path.isdir(res):
        for dname, k in {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}.items():
            d = f'{res}/mipmap-{dname}'
            os.makedirs(d, exist_ok=True)
            legacy, layer = round(48 * k), round(108 * k)
            master.resize((legacy, legacy), Image.LANCZOS).save(f'{d}/ic_launcher.png', optimize=True)
            circ = master.resize((legacy, legacy), Image.LANCZOS).convert('RGBA')
            mask = Image.new('L', (legacy * 4, legacy * 4), 0)
            ImageDraw.Draw(mask).ellipse((0, 0, legacy * 4 - 1, legacy * 4 - 1), fill=255)
            circ.putalpha(mask.resize((legacy, legacy), Image.LANCZOS))
            circ.save(f'{d}/ic_launcher_round.png', optimize=True)
            fg.resize((layer, layer), Image.LANCZOS).save(f'{d}/ic_launcher_foreground.png', optimize=True)
            bg.resize((layer, layer), Image.LANCZOS).save(f'{d}/ic_launcher_background.png', optimize=True)
            mono_fg.resize((layer, layer), Image.LANCZOS).save(f'{d}/ic_launcher_monochrome.png', optimize=True)
    print('app icon written')
