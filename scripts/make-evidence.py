"""Builds the recovered-evidence images (src/assets/evidence.json) into
public/art/evidence/<id>-<w>.webp from the originals in art/originals/evidence/.
Never crops: every burned-in label, timestamp and note stays in frame.
Widths: 640, 1024 and the original width (capped at 1536). Also refreshes w/h."""
import json
from pathlib import Path
from PIL import Image

SRC = Path('art/originals/evidence')
OUT = Path('public/art/evidence')
OUT.mkdir(parents=True, exist_ok=True)
meta_path = Path('src/assets/evidence.json')
meta = json.loads(meta_path.read_text())
for e in meta['evidence']:
    im = Image.open(SRC / e['file']).convert('RGB')
    e['w'], e['h'] = im.size
    widths = sorted({640, 1024, min(1536, im.size[0])})
    for w in widths:
        h = round(im.size[1] * w / im.size[0])
        im.resize((w, h), Image.LANCZOS).save(OUT / f"{e['id']}-{w}.webp", quality=80, method=6)
    e['widths'] = widths
meta_path.write_text(json.dumps(meta, indent=1, ensure_ascii=False) + '\n')
