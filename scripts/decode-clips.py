#!/usr/bin/env python3
"""Listen to rendered static clips and decode their taps back into glyph numbers.

    python3 scripts/decode-clips.py [package-dir ...]

For each clip in clips.json it decodes audio/<id>.ogg and audio/<id>.mp3 (after
lossy encoding, as a player would hear them) and checks the result equals the
clip's `taps`. Exits non-zero on any mismatch.

Method: spectral flux onsets in a low band (heavy knocks) and a high band
(light taps); each onset is classed heavy or light by its low/high energy
ratio; gaps split digits (> 0.38 s) and groups (> 1.0 s). A digit is the count
of light taps, or 0 for one heavy knock. This is the tapping language from
docs/lore-bible.md section 6, nothing more.
"""
import json
import subprocess
import sys
from pathlib import Path

import numpy as np

SR = 22050
HOP = 64
WIN = 512
THRESH = 6.0
ABS = 0.04
ABS_LO = 0.15


def load(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-f', 's16le', '-ac', '1', '-ar', str(SR), '-'], check=True, capture_output=True).stdout
    return np.frombuffer(raw, '<i2').astype(float) / 32768


def onsets(x):
    """Onsets where a band's energy jumps well above its own running background."""
    frames = 1 + (len(x) - WIN) // HOP
    idx = np.arange(WIN)[None, :] + HOP * np.arange(frames)[:, None]
    S = np.abs(np.fft.rfft(x[idx] * np.hanning(WIN), axis=1)) ** 2
    f = np.fft.rfftfreq(WIN, 1 / SR)
    e_lo = S[:, (f > 75) & (f < 300)].sum(axis=1)
    e_hi = S[:, (f > 700) & (f < 4500)].sum(axis=1)
    half = int(0.4 * SR / HOP)

    def contrast(e):
        pad = np.pad(e, half, mode='edge')
        bg = np.median(np.lib.stride_tricks.sliding_window_view(pad, 2 * half + 1), axis=1)[: len(e)]
        return e / (bg + 1e-9)

    # A tap must stand out from its band's background (ratio) and be loud in
    # absolute terms against the loudest event in either band (so a band that
    # is almost silent cannot turn its own noise into taps).
    top = max(e_lo.max(), e_hi.max())
    r_lo = np.where(e_lo > ABS_LO * top, contrast(e_lo), 0)
    r_hi = np.where(e_hi > ABS * top, contrast(e_hi), 0)
    act = np.maximum(r_lo, r_hi)
    peaks = []
    i = int(0.8 * SR / HOP)  # skip the fade-in: every clip leads with at least 1.5 s of bed
    while i < len(act) - 1:
        if act[i] > THRESH and act[i] >= act[i - 1] and act[i] >= act[i + 1]:
            # Look a few frames on for the strongest point of this event, then class it.
            heavy = e_lo[i:i + 8].sum() > e_hi[i:i + 8].sum()
            peaks.append(((i * HOP + WIN / 2) / SR, 'heavy' if heavy else 'light'))
            i += int((0.3 if heavy else 0.08) * SR / HOP)
        else:
            i += 1
    return peaks


def decode(x):
    ev = onsets(x)
    groups, digits, cur = [], [], None
    last_t = None
    def close_digit():
        nonlocal cur
        if cur is not None:
            digits.append(cur)
        cur = None
    for t, kind in ev:
        gap = None if last_t is None else t - last_t
        if gap is not None and gap > 1.0:
            close_digit()
            groups.append(''.join(map(str, digits)))
            digits.clear()
        elif gap is not None and gap > 0.38:
            close_digit()
        if kind == 'heavy':
            close_digit()
            digits.append(0)
        else:
            cur = (cur or 0) + 1
        last_t = t
    close_digit()
    if digits:
        groups.append(''.join(map(str, digits)))
    return ' '.join(groups)


def main(dirs):
    bad = 0
    total = 0
    for d in map(Path, dirs):
        cf = d / 'clips.json'
        if not cf.exists():
            continue
        for clip in json.loads(cf.read_text())['clips']:
            for ext in ('ogg', 'mp3'):
                p = d / 'audio' / f'{clip["id"]}.{ext}'
                total += 1
                if not p.exists():
                    print(f'missing  {p}')
                    bad += 1
                    continue
                got = decode(load(p))
                ok = got == clip['taps']
                bad += not ok
                print(f'{"ok      " if ok else "MISMATCH"} {d.name}/{p.name}: {got!r}' + ('' if ok else f' (expected {clip["taps"]!r})'))
    print(f'\n{total - bad} of {total} files decode to their taps.')
    sys.exit(1 if bad else 0)


if __name__ == '__main__':
    main(sys.argv[1:] or sorted(str(p) for p in Path(__file__).resolve().parent.parent.joinpath('src/content/archive/held').iterdir() if p.is_dir()))
