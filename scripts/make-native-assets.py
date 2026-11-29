"""Source images for the native app icons and splash screens.

Reads the master app icon (art/originals/02_app_icon.png, or the project
files copy) and writes assets/*.png, which `npm run native:assets` turns into
every iOS and Android size with @capacitor/assets.

  icon-only.png        1024  full square icon (iOS masks it to its own squircle)
  icon-foreground.png  1024  Android adaptive foreground: the sigil disc, inside the 66% safe zone
  icon-background.png  1024  Android adaptive background: the stone frame, darkened and blurred
  splash.png / splash-dark.png 2732  the disc, small, on the app's own near-black
"""
import os
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance

SRC = next(p for p in ['art/originals/02_app_icon.png', '/mnt/project-files/art/originals/02_app_icon.png'] if os.path.exists(p))
BG = (7, 6, 5)
os.makedirs('assets', exist_ok=True)

icon = Image.open(SRC).convert('RGB')
W = icon.width
icon.resize((1024, 1024), Image.LANCZOS).save('assets/icon-only.png', optimize=True)

# The sigil disc, cut round so no square stone corners show under any launcher mask.
disc = icon.crop((int(W * 0.12), int(W * 0.12), int(W * 0.88), int(W * 0.88)))

def round_disc(size: int) -> Image.Image:
    d = disc.resize((size, size), Image.LANCZOS).convert('RGBA')
    m = Image.new('L', (size * 4, size * 4), 0)
    ImageDraw.Draw(m).ellipse((0, 0, size * 4 - 1, size * 4 - 1), fill=255)
    d.putalpha(m.resize((size, size), Image.LANCZOS))
    return d

fg = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0))
s = 660
fg.alpha_composite(round_disc(s), ((1024 - s) // 2, (1024 - s) // 2))
fg.save('assets/icon-foreground.png', optimize=True)

bg = icon.resize((1024, 1024), Image.LANCZOS).filter(ImageFilter.GaussianBlur(28))
bg = ImageEnhance.Brightness(bg).enhance(0.35)
bg.save('assets/icon-background.png', optimize=True)

for name in ['splash.png', 'splash-dark.png']:
    sp = Image.new('RGBA', (2732, 2732), BG + (255,))
    s = 520
    d = round_disc(s)
    d.putalpha(d.getchannel('A').point(lambda a: int(a * 0.82)))
    sp.alpha_composite(d, ((2732 - s) // 2, (2732 - s) // 2))
    sp.convert('RGB').save(f'assets/{name}', optimize=True)
print('assets/ written from', SRC)
