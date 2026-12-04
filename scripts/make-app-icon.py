"""The Nhuum home-screen icon: Orrin, cracked and lit from within, with the limb (Dec 4 2026).

Replaces the broken-ring sigil as the installed app icon, because the thin rings
read weakly on a phone, worst of all under Android's themed (monochrome) icons.
The sigil itself stays as the in-app emblem and splash (scripts/make-icon.py).

The picture: the planet Orrin fills the frame, lit dusty ochre from the upper
left, its night side split by faint amber cracks. A dark limb rises out of the
lower right, crosses the lit face and curls. Muted colour, no neon, no eyes.
Every layer is drawn from a fixed seed, so every build is identical.

The themed icon is a separate drawing, not a recolour: one solid planet disc
with the cracks cut through it and the limb cut free of it by a clean gap, so
the silhouette survives a single flat colour and the circular mask.

Writes:
  art/originals/icon/app-icon-master.png        1024 full square icon (master)
  art/originals/icon/app-icon-monochrome.png    1024 themed silhouette (master)
  public/icons/icon-{192,512}.png, apple-touch-icon.png, favicon-{32,64}.png
  public/icons/icon-maskable-{192,512}.png      content inside the 80% safe circle
  public/icons/icon-monochrome-{192,512}.png    white on transparent, for themed icons
  public/art/icon-512.webp                      the icon for in-app use
  assets/icon-*.png                             sources for capacitor-assets
  android/app/src/main/res/mipmap-*/            launcher PNGs + monochrome layer

    python3 scripts/make-app-icon.py   (needs Pillow and numpy)
"""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageChops

S = 1024
SS = 3  # supersampling for the vector parts
rng = np.random.default_rng(1986)

# Layout in units of the frame (0..1). Everything that matters sits inside r 0.40.
PC = np.array([0.5, 0.515])  # planet centre
PR = 0.335                    # planet radius
LIGHT = np.array([-0.70, -0.62, 0.30])
LIGHT = LIGHT / np.linalg.norm(LIGHT)


def noise(n: int, scale: float, seed_rng=rng) -> np.ndarray:
    cells = max(2, int(n / scale))
    a = seed_rng.random((cells, cells))
    im = Image.fromarray((a * 255).astype(np.uint8)).resize((n, n), Image.BICUBIC)
    im = im.filter(ImageFilter.GaussianBlur(max(0.5, scale / 5)))
    a = np.asarray(im, dtype=np.float32) / 255
    return (a - a.min()) / max(1e-6, a.max() - a.min())


def fbm(n: int) -> np.ndarray:
    out = np.zeros((n, n), np.float32)
    amp, tot = 1.0, 0.0
    for scale in (n / 3, n / 7, n / 16, n / 40, n / 110):
        out += amp * noise(n, scale)
        tot += amp
        amp *= 0.55
    return out / tot


# ---------- the limb ----------

def catmull(pts: np.ndarray, per: int = 60) -> np.ndarray:
    p = np.vstack([pts[0], pts, pts[-1]])
    out = []
    for i in range(1, len(p) - 2):
        p0, p1, p2, p3 = p[i - 1], p[i], p[i + 1], p[i + 2]
        for t in np.linspace(0, 1, per, endpoint=False):
            t2, t3 = t * t, t * t * t
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3))
    out.append(p[-2])
    return np.array(out)


def limb_path() -> tuple[np.ndarray, np.ndarray]:
    """Centreline and half-widths. Rises from the lower right, crosses the face, curls at the upper left."""
    body = catmull(np.array([
        [0.93, 1.02], [0.80, 0.84], [0.70, 0.66], [0.58, 0.52], [0.44, 0.42], [0.33, 0.33],
    ]), 80)
    # The curl: a tightening spiral that continues the body's heading.
    end = body[-1]
    d = body[-1] - body[-8]
    a0 = np.arctan2(d[1], d[0])
    # Curl turns left (counter-clockwise on screen means decreasing angle with y down).
    r0 = 0.085
    turns = np.linspace(0, 1.55 * np.pi, 160)
    radius = r0 * np.exp(-turns / 3.4)
    centre = end + r0 * np.array([np.cos(a0 - np.pi / 2), np.sin(a0 - np.pi / 2)])
    ang = a0 + np.pi / 2 - turns
    curl = centre + np.stack([radius * np.cos(ang), radius * np.sin(ang)], 1)
    path = np.vstack([body, curl[1:]])
    seg = np.linalg.norm(np.diff(path, axis=0), axis=1)
    s = np.concatenate([[0], np.cumsum(seg)])
    s /= s[-1]
    half = 0.086 * (1 - s) ** 1.1 + 0.005
    return path, half


def limb_polygon(path: np.ndarray, half: np.ndarray, grow: float = 0.0) -> list:
    t = np.gradient(path, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    nrm = np.stack([-t[:, 1], t[:, 0]], 1)
    h = (half + grow)[:, None]
    left = path + nrm * h
    right = path - nrm * h
    # Round tip.
    tip = path[-1]
    a = np.arctan2(nrm[-1, 1], nrm[-1, 0])
    cap = [tip + (half[-1] + grow) * np.array([np.cos(a - k), np.sin(a - k)]) for k in np.linspace(0, np.pi, 12)]
    return [tuple(p) for p in np.vstack([left, np.array(cap), right[::-1]])]


def raster_poly(poly, n: int) -> np.ndarray:
    N = n * SS
    m = Image.new('L', (N, N), 0)
    ImageDraw.Draw(m).polygon([(x * N, y * N) for x, y in poly], fill=255)
    return np.asarray(m.resize((n, n), Image.LANCZOS), dtype=np.float32) / 255


def disc(n: int, c, r) -> np.ndarray:
    yy, xx = (np.mgrid[0:n, 0:n] + 0.5) / n
    d = np.sqrt((xx - c[0]) ** 2 + (yy - c[1]) ** 2)
    return np.clip((r - d) * n + 0.5, 0, 1)


# ---------- the cracks ----------

def crack_lines():
    """Branching fractures from a wound on the night side. Returns [(points, width)] in frame units."""
    crng = np.random.default_rng(41)
    lines = []

    def walk(p, ang, length, w, depth):
        pts = [p]
        steps = int(length / 0.012)
        for _ in range(steps):
            ang += crng.normal(0, 0.30)
            p = p + 0.012 * np.array([np.cos(ang), np.sin(ang)])
            if np.linalg.norm(p - PC) > PR * 0.985:
                break
            pts.append(p)
            if depth < 2 and crng.random() < 0.07:
                walk(p, ang + crng.choice([-1, 1]) * crng.uniform(0.5, 1.1), length * 0.5, w * 0.6, depth + 1)
        if len(pts) > 1:
            lines.append((np.array(pts), w, depth))

    origin = PC + np.array([0.11, 0.095])
    for k, a in enumerate(np.linspace(0, 2 * np.pi, 5, endpoint=False)):
        walk(origin, a + crng.uniform(-0.3, 0.3), crng.uniform(0.24, 0.40), 0.020, 0)
    return lines, origin


def raster_cracks(lines, n: int, scale: float = 1.0, max_depth: int = 9) -> np.ndarray:
    N = n * SS
    m = Image.new('L', (N, N), 0)
    d = ImageDraw.Draw(m)
    for pts, w, depth in lines:
        if depth > max_depth:
            continue
        k = len(pts)
        for i in range(k - 1):
            taper = 1 - 0.75 * (i / max(1, k - 1))
            width = max(1, round(w * taper * scale * N))
            a, b = pts[i] * N, pts[i + 1] * N
            d.line((tuple(a), tuple(b)), fill=255, width=width)
            r = width / 2
            d.ellipse((b[0] - r, b[1] - r, b[0] + r, b[1] + r), fill=255)
    return np.asarray(m.resize((n, n), Image.LANCZOS), dtype=np.float32) / 255


# ---------- full-colour icon ----------

def blur(a: np.ndarray, r: float) -> np.ndarray:
    im = Image.fromarray(np.clip(a * 255, 0, 255).astype(np.uint8))
    return np.asarray(im.filter(ImageFilter.GaussianBlur(r)), dtype=np.float32) / 255


def colour_icon(n: int = S, background: bool = True, subject: bool = True) -> Image.Image:
    yy, xx = (np.mgrid[0:n, 0:n] + 0.5) / n
    img = np.zeros((n, n, 3), np.float32)

    if background:
        # Deep space: near-black brown, a faint violet-grey haze, dim dusty stars.
        haze = fbm(n)
        vig = np.clip(1 - ((xx - 0.5) ** 2 + (yy - 0.5) ** 2) * 1.9, 0, 1)
        img[:] = np.array([10, 9, 9], np.float32)
        img += (haze[..., None] * vig[..., None]) * np.array([22, 17, 22], np.float32)
        stars = (rng.random((n, n)) > 0.9985).astype(np.float32)
        stars = blur(stars, 0.6) * 6 + blur(stars, 2.0) * 0.8
        img += np.clip(stars, 0, 1)[..., None] * np.array([170, 160, 145], np.float32) * 0.7

    if not subject:
        return Image.fromarray(np.clip(img + rng.normal(0, 1, (n, n, 1)) * 3.2, 0, 255).astype(np.uint8), 'RGB')

    # Planet shading.
    dx, dy = (xx - PC[0]) / PR, (yy - PC[1]) / PR
    rr = dx * dx + dy * dy
    inside = disc(n, PC, PR)
    z = np.sqrt(np.clip(1 - rr, 0, 1))
    lam = np.clip(dx * LIGHT[0] + dy * LIGHT[1] + z * LIGHT[2], 0, 1)
    # Terrain: banded, mottled dust.
    terr = fbm(n)
    bands = 0.5 + 0.5 * np.sin((dy * 5.5 + terr * 2.2) * np.pi)
    albedo = 0.62 + 0.30 * terr + 0.10 * bands
    lit = np.array([206, 166, 118], np.float32)  # faded ochre
    dark = np.array([16, 12, 14], np.float32)    # bruised umber
    shade = np.clip(lam ** 1.1 * albedo * 1.45, 0, 1)
    surf = dark[None, None] * (1 - shade[..., None]) + lit[None, None] * shade[..., None]
    surf *= (0.82 + 0.18 * terr)[..., None]
    # Limb darkening and a thin dusty atmosphere on the lit edge.
    surf *= (0.55 + 0.45 * z ** 0.4)[..., None]
    img = img * (1 - inside[..., None]) + surf * inside[..., None]
    rim_d = np.sqrt((xx - PC[0]) ** 2 + (yy - PC[1]) ** 2) - PR
    rim = np.exp(-np.clip(rim_d, 0, None) * n / (0.012 * n)) * (rim_d > -0.004)
    rimlit = np.clip(-(dx * LIGHT[0] + dy * LIGHT[1]) / np.maximum(1e-3, np.sqrt(rr)) * -1, 0, 1)
    img += (rim * (0.25 + 0.75 * rimlit))[..., None] * np.array([120, 92, 70], np.float32) * 0.9

    # Cracks: dull amber, brighter at the wound, glowing harder on the night side.
    lines, origin = crack_lines()
    cr = raster_cracks(lines, n) * inside
    core = raster_cracks(lines, n, 0.38) * inside
    od = np.sqrt((xx - origin[0]) ** 2 + (yy - origin[1]) ** 2)
    heat = np.exp(-od / 0.16)
    night = np.clip(1 - lam * 1.6, 0.25, 1)
    glow = (blur(cr, n / 70) * 0.9 + blur(cr, n / 22) * 0.55) * inside
    amber = np.array([188, 112, 52], np.float32)
    ember = np.array([226, 168, 104], np.float32)
    img = img * (1 - cr[..., None] * 0.85) + cr[..., None] * amber * (0.55 + 0.45 * heat)[..., None] * night[..., None] * 0.9
    img += glow[..., None] * amber * 0.22 * (night * (0.5 + heat))[..., None]
    img += core[..., None] * ember * (0.25 + 0.75 * heat)[..., None] * 0.40
    # A low warm bloom over the wound, as if the light comes up from inside.
    img += (np.exp(-od / 0.09) * inside)[..., None] * np.array([90, 50, 22], np.float32) * 0.35

    # The limb: a shadow cast on the planet, then the limb itself, dark and wet, lit at the edge.
    path, half = limb_path()
    lm = raster_poly(limb_polygon(path, half), n)
    shadow = raster_poly(limb_polygon(path + np.array([0.022, 0.026]), half * 1.12), n)
    shadow = blur(shadow, n / 60) * inside
    img *= (1 - shadow * 0.55)[..., None]
    inner = raster_poly(limb_polygon(path + np.array([0.007, 0.010]), half * 0.78), n)
    edge = np.clip(lm - blur(inner, n / 200), 0, 1)
    skin = np.array([20, 15, 17], np.float32) + blur(np.asarray(Image.fromarray((fbm(n) * 255).astype(np.uint8)), np.float32) / 255, 1)[..., None] * np.array([18, 12, 14], np.float32)
    limb_col = skin + edge[..., None] * np.array([150, 116, 84], np.float32) * 0.85
    # Suckers along the underside of the body and curl: dull, small, barely there.
    sk = Image.new('L', (n * SS, n * SS), 0)
    d = ImageDraw.Draw(sk)
    t = np.gradient(path, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True)
    nrm = np.stack([-t[:, 1], t[:, 0]], 1)
    for i in range(40, len(path) - 40, 17):
        p = (path[i] - nrm[i] * half[i] * 0.55) * n * SS
        r = half[i] * 0.30 * n * SS
        d.ellipse((p[0] - r, p[1] - r, p[0] + r, p[1] + r), fill=255)
    suck = np.asarray(sk.resize((n, n), Image.LANCZOS), np.float32) / 255 * lm
    limb_col += suck[..., None] * np.array([70, 54, 50], np.float32) * 0.45
    img = img * (1 - lm[..., None]) + limb_col * lm[..., None]

    # Dust, grain and a faint scan of old film over everything.
    grain = rng.normal(0, 1, (n, n)).astype(np.float32)
    img += grain[..., None] * 3.2
    img *= (0.97 + 0.03 * np.sin(yy * n * np.pi / 2.0))[..., None]
    out = np.clip(img, 0, 255).astype(np.uint8)
    if background:
        return Image.fromarray(out, 'RGB')
    alpha = np.clip(np.maximum(inside, lm) * 255, 0, 255).astype(np.uint8)
    return Image.fromarray(np.dstack([out, alpha]), 'RGBA')


# ---------- themed silhouette ----------

def mono_mask(n: int = S) -> np.ndarray:
    """1 where the themed icon is drawn. Planet minus cracks, limb cut free by a gap."""
    path, half = limb_path()
    planet = disc(n, PC, PR)
    lines, _ = crack_lines()
    cracks = raster_cracks(lines, n, 2.6, max_depth=0)
    cracks = np.clip(cracks * 1.6, 0, 1)
    limb = raster_poly(limb_polygon(path, half), n)
    gap = raster_poly(limb_polygon(path, half, 0.024), n)
    m = planet * (1 - cracks) * (1 - gap)
    return np.clip(np.maximum(m, limb), 0, 1)


def mono_image(n: int, extent: float = 1.0) -> Image.Image:
    m = mono_mask(1024)
    a = Image.fromarray((m * 255).astype(np.uint8))
    if extent != 1.0:
        k = round(1024 * extent)
        a2 = Image.new('L', (1024, 1024), 0)
        a2.paste(a.resize((k, k), Image.LANCZOS), ((1024 - k) // 2, (1024 - k) // 2))
        a = a2
    a = a.resize((n, n), Image.LANCZOS)
    white = Image.new('RGBA', (n, n), (255, 255, 255, 0))
    white.putalpha(a)
    return white


def scaled(im: Image.Image, extent: float, bg=None) -> Image.Image:
    """Shrink the picture about its centre (to fit a safe zone), padding with bg or transparency."""
    n = im.width
    k = round(n * extent)
    mode = 'RGBA'
    out = Image.new(mode, (n, n), bg + (255,) if bg else (0, 0, 0, 0))
    out.alpha_composite(im.convert('RGBA').resize((k, k), Image.LANCZOS), ((n - k) // 2, (n - k) // 2))
    return out


if __name__ == '__main__':
    os.makedirs('art/originals/icon', exist_ok=True)
    os.makedirs('public/icons', exist_ok=True)
    os.makedirs('assets', exist_ok=True)

    master = colour_icon(S)
    master.save('art/originals/icon/app-icon-master.png', optimize=True)
    mono = mono_image(S)
    mono.save('art/originals/icon/app-icon-monochrome.png', optimize=True)

    for size, name in [(192, 'icon-192.png'), (512, 'icon-512.png'), (180, 'apple-touch-icon.png'), (64, 'favicon-64.png'), (32, 'favicon-32.png')]:
        master.resize((size, size), Image.LANCZOS).save(f'public/icons/{name}', optimize=True)
    # The composition already keeps planet and limb inside r 0.40, so the maskable icon is the master itself.
    for size in (192, 512):
        master.resize((size, size), Image.LANCZOS).save(f'public/icons/icon-maskable-{size}.png', optimize=True)
        mono.resize((size, size), Image.LANCZOS).save(f'public/icons/icon-monochrome-{size}.png', optimize=True)
    master.resize((512, 512), Image.LANCZOS).save('public/art/icon-512.webp', quality=88, method=6)

    # Native. The adaptive canvas is 108dp and shows ~72dp; keep the art inside the 66dp safe circle.
    fg_extent = 0.30 / 0.40
    master.save('assets/icon-only.png', optimize=True)
    fg = scaled(colour_icon(S, background=False), fg_extent)
    fg.save('assets/icon-foreground.png', optimize=True)
    bg = colour_icon(S, subject=False)  # starfield only; the planet and limb are the foreground layer
    bg.save('assets/icon-background.png', optimize=True)
    mono_fg = mono_image(S, fg_extent)
    mono_fg.save('assets/icon-monochrome.png', optimize=True)

    res = 'android/app/src/main/res'
    if os.path.isdir(res):
        dens = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}
        for dname, k in dens.items():
            d = f'{res}/mipmap-{dname}'
            os.makedirs(d, exist_ok=True)
            legacy = round(48 * k)
            layer = round(108 * k)
            circ = master.resize((legacy, legacy), Image.LANCZOS).convert('RGBA')
            master.resize((legacy, legacy), Image.LANCZOS).save(f'{d}/ic_launcher.png', optimize=True)
            mask = Image.new('L', (legacy * 4, legacy * 4), 0)
            ImageDraw.Draw(mask).ellipse((0, 0, legacy * 4 - 1, legacy * 4 - 1), fill=255)
            circ.putalpha(mask.resize((legacy, legacy), Image.LANCZOS))
            circ.save(f'{d}/ic_launcher_round.png', optimize=True)
            fg.resize((layer, layer), Image.LANCZOS).save(f'{d}/ic_launcher_foreground.png', optimize=True)
            bg.resize((layer, layer), Image.LANCZOS).convert('RGB').save(f'{d}/ic_launcher_background.png', optimize=True)
            mono_fg.resize((layer, layer), Image.LANCZOS).save(f'{d}/ic_launcher_monochrome.png', optimize=True)
        # Adaptive icon with a monochrome layer, so Android's themed icons get the silhouette.
        xml = '''<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@mipmap/ic_launcher_background" />
    <foreground android:drawable="@mipmap/ic_launcher_foreground" />
    <monochrome android:drawable="@mipmap/ic_launcher_monochrome" />
</adaptive-icon>
'''
        for name in ('ic_launcher.xml', 'ic_launcher_round.xml'):
            with open(f'{res}/mipmap-anydpi-v26/{name}', 'w') as f:
                f.write(xml)
    print('app icon written')
