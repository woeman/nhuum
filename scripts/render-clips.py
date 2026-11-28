#!/usr/bin/env python3
"""Render static clips to small audio files: pure noise and taps, no voices.

    python3 scripts/render-clips.py [package-dir ...]

For every clip in a package's clips.json this writes audio/<clip-id>.ogg and
audio/<clip-id>.mp3 next to it. The bed (what the hiss sounds like) comes from
audio/recipes.json in the same package; a clip without a recipe gets plain hiss.

The tap timing is exactly src/audio/static-clip.ts (tapSchedule, CLIP_LEAD,
CLIP_TAIL), so the file and the in-browser synthesis say the same numbers:
a digit d (1-9) is d light taps 0.16 s apart, Hollow (0) is one heavy low knock,
0.6 s between digits, 1.4 s between groups. scripts/decode-clips.py listens to
the encoded files and checks the taps decode back to the clip's digits.

Only numpy and ffmpeg are needed. Output is deterministic (seeded by clip id).

Recipe fields (all optional):
  bed:      list of layers: hiss, crackle, hum, hum60, vent, carrier, water,
            pages, creak, thuds, steps, rattle, tone, wind, drone
  surface:  metal (default), pipe, wood, glass, wall (light taps only)
  distance: 0 (close) to 1 (far): quieter, duller taps
  hands:    1 (default) to 6: copies of each tap, a few ms apart ("many hands")
  level:    overall gain multiplier (default 1)
"""
import hashlib
import json
import subprocess
import sys
import tempfile
import wave
from pathlib import Path

import numpy as np

SR = 22050
GAP_IN, GAP_DIGIT, GAP_GROUP = 0.16, 0.6, 1.4
LEAD, TAIL = 1.5, 1.6


def tap_schedule(taps: str):
    """Mirror of tapSchedule() in src/audio/static-clip.ts."""
    out, t, first = [], 0.0, True
    for gi, g in enumerate(taps.split()):
        first_in_group = True
        for ch in g:
            if not ch.isdigit():
                continue
            d = int(ch)
            if not first:
                t += GAP_GROUP if first_in_group else GAP_DIGIT
            first = first_in_group = False
            if d == 0:
                out.append((round(t, 3), 'heavy', 0, gi))
                continue
            for k in range(d):
                if k:
                    t += GAP_IN
                out.append((round(t, 3), 'light', d, gi))
    return out


def duration(clip) -> float:
    ev = tap_schedule(clip['taps'])
    last = ev[-1][0] + (0.3 if ev[-1][1] == 'heavy' else 0.05) if ev else 0
    return round(clip.get('lead', LEAD) + last + TAIL, 3)


# --- small DSP helpers (numpy only) -------------------------------------------------

def fft_filter(x, lo=None, hi=None):
    """Brick-ish band filter with soft edges, in the frequency domain."""
    n = len(x)
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(n, 1 / SR)
    g = np.ones_like(f)
    if lo:
        g *= 1 / (1 + (lo / np.maximum(f, 1e-3)) ** 4)
    if hi:
        g *= 1 / (1 + (f / hi) ** 4)
    return np.fft.irfft(X * g, n)


def resonator(x, freq, q):
    """Two-pole resonant band-pass (biquad), sample by sample on a short buffer."""
    w = 2 * np.pi * freq / SR
    alpha = np.sin(w) / (2 * q)
    b0, b2 = alpha, -alpha
    a0, a1, a2 = 1 + alpha, -2 * np.cos(w), 1 - alpha
    b0, b2, a1, a2 = b0 / a0, b2 / a0, a1 / a0, a2 / a0
    y = np.zeros_like(x)
    x1 = x2 = y1 = y2 = 0.0
    for i, xi in enumerate(x):
        yi = b0 * xi + b2 * x2 - a1 * y1 - a2 * y2
        x2, x1, y2, y1 = x1, xi, y1, yi
        y[i] = yi
    return y


def norm(x):
    m = np.max(np.abs(x)) or 1
    return x / m


def lfo(n, rate, depth, rng):
    t = np.arange(n) / SR
    return 1 + depth * np.sin(2 * np.pi * rate * t + rng.uniform(0, 6.28))


# --- bed layers ------------------------------------------------------------------------

def bed_layer(kind, n, rng, taps_span):
    t = np.arange(n) / SR
    if kind == 'hiss':
        return 0.05 * norm(fft_filter(rng.standard_normal(n), 350, 3800)) * lfo(n, 0.23, 0.25, rng)
    if kind == 'crackle':
        c = np.zeros(n)
        for i in np.nonzero(rng.random(n) < 3 / SR)[0]:
            m = int(SR * rng.uniform(0.002, 0.008))
            k = np.arange(min(m, n - i))
            c[i:i + len(k)] += rng.uniform(0.3, 0.8) * rng.standard_normal(len(k)) * np.exp(-k / (m / 3))
        return 0.012 * fft_filter(c, 1800, 3400)
    if kind in ('hum', 'hum60'):
        f0 = 60 if kind == 'hum60' else 50
        drift = 1 + 0.002 * np.sin(2 * np.pi * 0.07 * t)
        h = sum((0.6 / k) * np.sin(2 * np.pi * f0 * k * drift * t + rng.uniform(0, 6.28)) for k in (1, 2, 3, 5, 7))
        return 0.05 * norm(h) * lfo(n, 0.11, 0.15, rng)
    if kind == 'vent':
        b = np.cumsum(rng.standard_normal(n))
        b = fft_filter(b - np.convolve(b, np.ones(2000) / 2000, 'same'), 30, 150)
        return 0.05 * norm(b) * lfo(n, 0.09, 0.35, rng)
    if kind == 'carrier':
        f = rng.choice([700.0, 830.0, 910.0])
        c = np.sin(2 * np.pi * f * t) * (1 + 0.3 * np.sin(2 * np.pi * 3.1 * t))
        return 0.014 * c + 0.02 * norm(fft_filter(rng.standard_normal(n), 600, 1200))
    if kind == 'water':
        w = norm(fft_filter(rng.standard_normal(n), 60, 500))
        swell = 0.5 + 0.5 * np.sin(2 * np.pi * (9 / 60) * t) ** 2  # nine slow swells a minute
        return 0.06 * w * swell
    if kind == 'pages':
        p = np.zeros(n)
        for at in rng.uniform(0, n / SR, size=max(1, int(n / SR / 5))):
            i, m = int(at * SR), int(SR * rng.uniform(0.35, 0.7))
            k = np.arange(min(m, n - i))
            env = np.sin(np.pi * k / max(m, 1)) ** 2
            p[i:i + len(k)] += env * rng.standard_normal(len(k))
        return 0.012 * fft_filter(p, 2500, 7000)
    if kind == 'creak':
        out = np.zeros(n)
        for at in rng.uniform(0, n / SR, size=max(1, int(n / SR / 7))):
            i, m = int(at * SR), int(SR * rng.uniform(0.8, 1.6))
            m = min(m, n - i)
            if m < 100:
                continue
            k = np.arange(m)
            f = np.linspace(rng.uniform(90, 140), rng.uniform(160, 260), m)
            saw = 2 * ((np.cumsum(f) / SR) % 1) - 1
            env = np.sin(np.pi * k / m) ** 3
            out[i:i + m] += env * saw
        return 0.02 * fft_filter(out, 60, 700)
    if kind == 'thuds':
        # Distant, slow-attack low thuds: felt rather than heard, kept out of the tap span.
        out = np.zeros(n)
        spots = [s for s in rng.uniform(0.2, n / SR - 0.8, size=6) if not (taps_span[0] - 0.8 < s < taps_span[1] + 0.8)][:3]
        for at in spots:
            i, m = int(at * SR), int(SR * 0.9)
            m = min(m, n - i)
            k = np.arange(m)
            env = (1 - np.exp(-k / (SR * 0.06))) * np.exp(-k / (SR * 0.25))
            out[i:i + m] += env * np.sin(2 * np.pi * rng.uniform(30, 40) * k / SR)
        return 0.18 * out
    if kind == 'steps':
        # Soft, low footfalls, kept to the lead-in so they never read as taps.
        out = np.zeros(n)
        at, end = 0.4, taps_span[0] - 0.7
        while at < end:
            i, m = int(at * SR), int(SR * 0.25)
            k = np.arange(min(m, n - i))
            env = (1 - np.exp(-k / (SR * 0.04))) * np.exp(-k / (SR * 0.07))
            out[i:i + len(k)] += env * np.sin(2 * np.pi * rng.uniform(38, 48) * k / SR)
            at += rng.uniform(0.52, 0.6)
        fade = np.clip((np.arange(n) / SR) / max(end, 0.1), 0, 1)
        return 0.05 * norm(out) * fade
    if kind == 'rattle':
        r = norm(fft_filter(rng.standard_normal(n), 300, 1200)) * (0.5 + 0.5 * np.sin(2 * np.pi * 7.3 * t) ** 8)
        return 0.008 * r
    if kind == 'tone':
        # A faint, unwavering sine, slightly beating against itself.
        f = rng.choice([97.0, 131.0, 174.6])
        return 0.02 * (np.sin(2 * np.pi * f * t) + 0.6 * np.sin(2 * np.pi * (f * 1.003) * t))
    if kind == 'wind':
        w = norm(fft_filter(rng.standard_normal(n), 200, 900)) * lfo(n, 0.05, 0.6, rng)
        return 0.03 * w
    if kind == 'drone':
        # Kept below the knock's band so it is felt, never counted.
        b = norm(fft_filter(rng.standard_normal(n), 20, 50))
        return 0.07 * b * lfo(n, 0.03, 0.3, rng)
    raise SystemExit(f'unknown bed layer "{kind}"')


# --- taps ------------------------------------------------------------------------------

SURFACES = {
    'metal': (1900, 2200, 5, 0.050),
    'pipe': (2350, 2500, 14, 0.090),
    'wood': (850, 1050, 3, 0.040),
    'glass': (3000, 3400, 9, 0.060),
    'wall': (1300, 1500, 4, 0.045),
}


def light_tap(rng, surface, dist):
    lo, hi, q, dec = SURFACES[surface]
    m = int(SR * (dec * 3 + 0.02))
    k = np.arange(m)
    burst = rng.standard_normal(m) * np.exp(-k / (SR * dec / 4))
    y = resonator(burst, rng.uniform(lo, hi), q)
    y = norm(y) * 0.55
    if dist > 0:
        y = fft_filter(np.pad(y, (0, 256)), None, 5000 - 3000 * dist)[:m] * (1 - 0.35 * dist)
    return y


def heavy_knock(rng, dist):
    m = int(SR * 0.36)
    t = np.arange(m) / SR
    f = 110 * (52 / 110) ** np.minimum(t / 0.18, 1)
    ph = 2 * np.pi * np.cumsum(f) / SR
    env = np.minimum(t / 0.004, 1) * np.exp(-t / 0.07)
    body = 0.6 * np.sin(ph) * env
    nz = fft_filter(rng.standard_normal(m), None, 420) * np.minimum(t / 0.003, 1) * np.exp(-t / 0.03)
    y = body + 0.5 * norm(nz) * 0.6
    return y * (1 - 0.35 * dist)


def render(clip, recipe):
    rng = np.random.default_rng(int(hashlib.sha1(clip['id'].encode()).hexdigest()[:8], 16))
    lead = clip.get('lead', LEAD)
    total = duration(clip)
    n = int(SR * (total + 0.05))
    ev = tap_schedule(clip['taps'])
    span = (lead, lead + (ev[-1][0] if ev else 0))
    x = np.zeros(n)
    for layer in recipe.get('bed', ['hiss', 'crackle']):
        x += bed_layer(layer, n, rng, span)
    surface = recipe.get('surface', 'metal')
    dist = float(recipe.get('distance', 0))
    hands = int(recipe.get('hands', 1))
    for (t, kind, _d, _g) in ev:
        for h in range(hands):
            jitter = 0 if h == 0 else rng.uniform(0.002, 0.012)
            gain = 1 if h == 0 else rng.uniform(0.35, 0.7)
            y = heavy_knock(rng, dist) if kind == 'heavy' else light_tap(rng, surface, dist)
            i = int((lead + t + jitter) * SR)
            j = min(n, i + len(y))
            x[i:j] += gain * y[: j - i] / max(1, hands ** 0.5)
    # A short diffuse room so it sounds like it came through a wall, not a microphone.
    room = rng.standard_normal(int(SR * 0.25)) * np.exp(-np.arange(int(SR * 0.25)) / (SR * 0.05))
    wet = np.convolve(x, room / np.sum(np.abs(room)) * 6, 'full')[:n]
    x = x + 0.18 * wet
    fade = int(SR * 0.6)
    x[:fade] *= np.linspace(0, 1, fade)
    x[-int(SR * 0.8):] *= np.linspace(1, 0, int(SR * 0.8))
    x *= float(recipe.get('level', 1))
    peak = np.max(np.abs(x))
    if peak > 0.89:
        x *= 0.89 / peak
    return x


def write_wav(path, x):
    with wave.open(str(path), 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((np.clip(x, -1, 1) * 32767).astype('<i2').tobytes())


def encode(wav, out_ogg, out_mp3, clip):
    meta = ['-metadata', f'title={clip["id"]}', '-metadata', 'artist=The Dismal Studio', '-metadata', 'comment=Nhuum static clip. Synthesised noise, no voices.']
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(wav), '-c:a', 'libvorbis', '-q:a', '1', *meta, str(out_ogg)], check=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(wav), '-c:a', 'libmp3lame', '-b:a', '48k', *meta, str(out_mp3)], check=True)


def main(dirs):
    for d in map(Path, dirs):
        cf = d / 'clips.json'
        if not cf.exists():
            continue
        clips = json.loads(cf.read_text())['clips']
        audio = d / 'audio'
        audio.mkdir(exist_ok=True)
        rf = audio / 'recipes.json'
        recipes = json.loads(rf.read_text())['recipes'] if rf.exists() else {}
        for clip in clips:
            x = render(clip, recipes.get(clip['id'], {}))
            with tempfile.TemporaryDirectory() as tmp:
                wav = Path(tmp) / 'c.wav'
                write_wav(wav, x)
                encode(wav, audio / f'{clip["id"]}.ogg', audio / f'{clip["id"]}.mp3', clip)
            print(f'{d.name}/{clip["id"]}: {duration(clip):.1f} s, taps {clip["taps"]}')


if __name__ == '__main__':
    main(sys.argv[1:] or sorted(str(p) for p in Path(__file__).resolve().parent.parent.joinpath('src/content/archive/held').iterdir() if p.is_dir()))
