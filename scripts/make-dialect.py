"""Writes further weekly Dialect variants into a package's dialect.json.

Each variant is the base glyphs with every endpoint nudged a little
(deterministic per week and glyph), so the script drifts but every glyph keeps
its shape family and its number. Arc radii and flags are never touched.

  python3 scripts/make-dialect.py 2026-W52 12 src/content/archive/packages/000-founding/dialect.json
"""
import json, re, sys, random

BASE = {
  0: ('M14.75 4.64 A5.5 8.5 0 1 0 17.42 10.52', []),
  1: ('M12 3.5 V20.5 L7.5 17', []),
  2: ('M4.5 7 L19.5 3.5 M10 9.5 L6.5 20.5 M17 8 L12 17', []),
  3: ('M4 6 L11 13 L19.5 3.5 M11 9 V20.5 H15', []),
  4: ('M7 16 L4 12 L12 3.5 L20 12 L17 16 M12 9 V20.5', []),
  5: ('M6.3 17.7 A8 8 0 0 1 17.7 6.3 M19.7 9.6 A8 8 0 0 1 9.6 19.7', [[12, 12, 2.3]]),
  6: ('M16 4.5 A7.5 7.5 0 0 0 16 19.5 M7 12 H20', []),
  7: ('M4 5 H10 V11.5 H15 V18 H20', []),
  8: ('M5 4 H19 L5 20 H19 Z', []),
  9: ('M4 13 A8 7 0 0 0 20 13 M7 14.5 V7 M12 15 V3.5 M17 14.5 V9', []),
}

def weeks(start, n):
  y, w = map(int, start.split('-W'))
  out = []
  for _ in range(n):
    out.append(f'{y}-W{w:02d}')
    w += 1
    last = 53 if y in (2026, 2032, 2037) else 52
    if w > last:
      y, w = y + 1, 1
  return out

def nudge(d, r, amp):
  toks = re.findall(r'[MLHVAZ]|-?\d+(?:\.\d+)?', d)
  out, i, cmd = [], 0, None
  c = lambda v: max(2.5, min(21.5, v))
  j = lambda: (r.random() * 2 - 1) * amp
  while i < len(toks):
    t = toks[i]
    if t.isalpha():
      cmd = t; out.append(t); i += 1; continue
    if cmd in ('M', 'L'):
      x, y = float(toks[i]), float(toks[i + 1]); out += [f'{c(x + j()):.2f}', f'{c(y + j()):.2f}']; i += 2
    elif cmd == 'H' or cmd == 'V':
      out.append(f'{c(float(t) + j()):.2f}'); i += 1
    elif cmd == 'A':
      rx, ry, rot, laf, sf, x, y = toks[i:i + 7]
      out += [rx, ry, rot, laf, sf, f'{c(float(x) + j() * 0.6):.2f}', f'{c(float(y) + j() * 0.6):.2f}']; i += 7
    else:
      out.append(t); i += 1
  return re.sub(r'\.00(?=\s|$)', '', ' '.join(out))

start, n, path = sys.argv[1], int(sys.argv[2]), sys.argv[3]
doc = json.load(open(path))
have = {v['from'] for v in doc['variants']}
for k, wk in enumerate(weeks(start, n)):
  if wk in have: continue
  r = random.Random(f'nhuum-dialect-{wk}')
  # The drift swells and settles over a cycle of weeks, never far from the base.
  amp = 0.55 + 0.45 * abs(((k % 8) - 4) / 4)
  glyphs = []
  for v in range(10):
    d, dots = BASE[v]
    g = {'value': v, 'd': nudge(d, r, amp)}
    if dots:
      g['dots'] = [[round(x + (r.random() - 0.5) * 1.2, 2), round(y + (r.random() - 0.5) * 1.2, 2), rad] for x, y, rad in dots]
    glyphs.append(g)
  doc['variants'].append({'id': f'dialect-{wk.lower()}', 'from': wk, 'glyphs': glyphs})
json.dump(doc, open(path, 'w'), indent=2)
print(len(doc['variants']), 'variants')
