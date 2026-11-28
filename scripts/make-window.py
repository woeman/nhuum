"""Build the observation-window layers from Will's plates in art/originals/window/.

The plates (MASTER, SKY, PLANET, CABIN-LIT; 2048x1152) were generated
separately, so they are not pixel-registered. The renderer (src/fx/window.ts)
lines them up itself; this script only cuts them into web layers:

  cabin.webp       CABIN-LIT with the green window keyed out (alpha)
  cabin-fx.webp    masks in the cabin's pixels: R the amber strip lamps and sill
                   glow, G the console's lamps, B a soft glow around both
  sky.webp         SKY as it is (moon, mist, stars)
  planet.webp      PLANET cropped to where the planet and its halo are
  planet-fx.webp   the fissure: thin warm cracks, lifted out with a high-pass
  master-*.webp    the still composite, used when WebGL is unavailable

    python3 scripts/make-window.py   (needs Pillow and numpy)
"""
import json
import numpy as np
from PIL import Image, ImageFilter

SRC = 'art/originals/window'
OUT = 'public/art/window'


def arr(im):
    return np.asarray(im).astype(np.float32)


def clip(x):
    return np.clip(x, 0, 1)


def save(a, path, q=84, mode='RGB'):
    im = Image.fromarray(np.clip(a, 0, 255).astype('uint8'), mode)
    im.save(path, quality=q, method=6)
    return im


# Cabin: key the green out, with a soft edge and the green spill removed.
cab = arr(Image.open(f'{SRC}/CABIN-LIT.png').convert('RGB'))
r, g, b = cab[..., 0], cab[..., 1], cab[..., 2]
spill = g - np.maximum(r, b)
alpha = 1 - clip((spill - 18) / 60)
a_img = Image.fromarray((alpha * 255).astype('uint8')).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8))
alpha = arr(a_img) / 255
g2 = np.minimum(g, np.maximum(r, b) * 1.02)
rgba = np.dstack([r, g2, b, alpha * 255])
save(rgba, f'{OUT}/cabin.webp', q=86, mode='RGBA')

# Lamp masks: warm, bright pixels. The console sits in the lower left; the
# strip lamp in the ceiling and its glow on the sill are everything else.
lum = (r * 0.3 + g2 * 0.55 + b * 0.15)
warm = clip((lum - 120) / 70) * clip((r - b - 40) / 60) * alpha
# An opening removes the thin highlights on the frame edges, leaving the lamps.
wi = Image.fromarray((warm * 255).astype('uint8')).filter(ImageFilter.MinFilter(7)).filter(ImageFilter.MaxFilter(7))
warm = np.minimum(warm, arr(wi.filter(ImageFilter.GaussianBlur(1.5))) / 255 * 1.2)
H, W = lum.shape
yy, xx = np.mgrid[0:H, 0:W]
console = (xx < W * 0.24) & (yy > H * 0.62)
amber = np.where(console, 0, warm)
cons = np.where(console, warm, 0)
small = (1024, 576)
A = Image.fromarray((amber * 255).astype('uint8')).resize(small, Image.LANCZOS)
C = Image.fromarray((cons * 255).astype('uint8')).resize(small, Image.LANCZOS)
glow = np.maximum(arr(A), arr(C))
G = Image.fromarray(glow.astype('uint8')).filter(ImageFilter.GaussianBlur(14))
Gn = arr(G)
Gn = Gn / max(1, Gn.max()) * 255
save(np.dstack([arr(A), arr(C), Gn]), f'{OUT}/cabin-fx.webp', q=90)

# Sky as it is.
sky = Image.open(f'{SRC}/SKY.png').convert('RGB')
sky.save(f'{OUT}/sky.webp', quality=82, method=6)

# Planet: the plate's limb is a circle (fitted below), so the renderer can
# treat the face as a sphere and turn it.
pl = Image.open(f'{SRC}/PLANET.png').convert('RGB')
P = arr(pl)
L = P.mean(2)
pts = []
for x in range(0, W, 8):
    col = np.where(L[:, x] > 28)[0]
    if len(col) and col[0] < H - 5:
        pts.append((x, col[0]))
for y in range(0, H, 8):
    row = np.where(L[y, :] > 28)[0]
    if len(row) and row[0] > 2:
        pts.append((row[0], y))
pts = np.array(pts, float)
M = np.c_[2 * pts[:, 0], 2 * pts[:, 1], np.ones(len(pts))]
c = np.linalg.lstsq(M, (pts ** 2).sum(1), rcond=None)[0]
pcx, pcy = c[0], c[1]
pr = float(np.sqrt(c[2] + pcx ** 2 + pcy ** 2))
# The planet never shows anything left of x=200 or above y=120 in the plate.
x0, y0 = 200, 100
crop = pl.crop((x0, y0, W, H))
crop.save(f'{OUT}/planet.webp', quality=86, method=6)
# The fissure: thin, warm, brighter than its surroundings.
Pc = arr(crop)
rr = Pc[..., 0]
blur = arr(Image.fromarray(rr.astype('uint8')).filter(ImageFilter.GaussianBlur(7)))
hp = clip((rr - blur - 6) / 26)
warmth = clip((Pc[..., 0] - Pc[..., 2] - 30) / 50) * clip((Pc[..., 0] - Pc[..., 1] - 20) / 40)
fis = hp * warmth
# Keep only cracks away from the bright lit crescent near the limb.
cy_, cx_ = np.mgrid[0:Pc.shape[0], 0:Pc.shape[1]]
dist = np.sqrt((cx_ + x0 - pcx) ** 2 + (cy_ + y0 - pcy) ** 2)
fis *= clip((pr - dist - 200) / 120)
F = Image.fromarray((clip(fis * 1.6) * 255).astype('uint8')).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(1.2))
Fw = Image.fromarray((clip(fis * 1.6) * 255).astype('uint8')).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(9))
Fw = arr(Fw)
Fw = Fw / max(1, Fw.max()) * 255
half = (crop.width // 2, crop.height // 2)
Fa = arr(F.resize(half, Image.LANCZOS))
Fb = arr(Image.fromarray(Fw.astype('uint8')).resize(half, Image.LANCZOS))
save(np.dstack([Fa, Fb, np.zeros_like(Fa)]), f'{OUT}/planet-fx.webp', q=90)

master = Image.open(f'{SRC}/MASTER.png').convert('RGB')
for w in (960, 2048):
    h = round(master.height * w / master.width)
    master.resize((w, h), Image.LANCZOS).save(f'{OUT}/master-{w}.webp', quality=82, method=6)

geo = {
    'plate': [W, H],
    'planet': {'cx': round(pcx - x0, 1), 'cy': round(pcy - y0, 1), 'r': round(pr, 1), 'size': [crop.width, crop.height]},
}
print(json.dumps(geo))
