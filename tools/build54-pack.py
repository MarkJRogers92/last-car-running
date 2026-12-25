"""Pack the scenery made by build54-props.py into one script the game can load.

python3 tools/build54-pack.py WORK_DIR dist/prop-models.js [GLOBAL name ...]

Everything is inline, as for the cars: pictures from separate files would be
refused by WebGL when the game is opened straight from disk. Twelve bytes to a
corner: place, picture position, and direction folded onto a square.

A named model with nothing in WORK_DIR keeps what the file already holds, so the
kit can be rebuilt without the Tripo sources. A file that changes needs a new ?v=
number: see tests/build60.test.cjs.

A placed model has three levels. `skin` is the picture for the first and `far`
the smaller one shared by the other two. Street furniture has one level and
takes its colours from the shared `kit` sheet.
"""
import base64
import io
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

work, out = Path(sys.argv[1]), Path(sys.argv[2])
NAMES = ['house', 'bungalow', 'cabin', 'diner', 'sedan', 'van', 'caravan', 'cart', 'booth', 'dumpster', 'planter', 'tank', 'scrap', 'rocks', 'fir', 'maple', 'cactus']
ROOT = sys.argv[3] if len(sys.argv) > 3 else 'LCRPropModels'
NAMES = sys.argv[4:] if len(sys.argv) > 3 else NAMES


def b64(data):
    return base64.b64encode(data).decode()


def picture(pixels, **options):
    f = io.BytesIO()
    Image.fromarray(pixels).save(f, 'WEBP', method=6, exact=True, **options)
    return 'data:image/webp;base64,' + b64(f.getvalue())


def level(p, n, uv, unit):
    rows = np.zeros(len(p), dtype=[('p', '<i2', 3), ('n', 'i1', 2), ('uv', '<u2', 2)])
    rows['p'] = (p / unit).round()
    fold = n[:, :2] / np.maximum(np.abs(n).sum(axis=1, keepdims=True), 1e-6)
    under = n[:, 2] < 0
    turned = (1 - np.abs(fold[:, ::-1])) * np.where(fold >= 0, 1, -1)
    fold[under] = turned[under]
    rows['n'] = (fold * 127).round()
    rows['uv'] = (uv.clip(0, 1) * 65535).round()
    data, order = np.unique(rows.view(np.dtype((np.void, rows.dtype.itemsize))), return_inverse=True)
    assert len(data) < 65536
    order = order.reshape(-1)
    # Neighbouring corners sit together, which the graphics card prefers.
    first = np.full(len(data), len(order))
    np.minimum.at(first, order, np.arange(len(order)))
    place = np.argsort(first)
    where = np.empty(len(data), int)
    where[place] = np.arange(len(data))
    return [b64(data[place].tobytes()), b64(where[order].astype('<u2').tobytes()), len(order)]


def model(q, count, cell=None):
    levels = [(q[f'p{i}'], q[f'n{i}'], q[f'uv{i}']) for i in range(count)]
    p = levels[0][0]
    unit = float(np.abs(p).max()) / 32000
    made = []
    for p1, n, uv in levels:
        uv = np.stack([uv[:, 0], 1 - uv[:, 1]], axis=1)
        if cell:  # each flat colour is a strip from shaded to open
            uv[:, 0] += (n[:, 3] - .5) * .72 / cell
        made.append(level(p1.clip(-unit * 32000, unit * 32000), n[:, :3], uv, unit))
    return dict(unit=round(unit, 8), lo=[round(float(v), 1) for v in p.min(axis=0)], hi=[round(float(v), 1) for v in p.max(axis=0)], lod=made)


def row(name, m):
    return json.dumps(name) + ':' + json.dumps(m, separators=(',', ':'))


if ROOT == 'LCRCombatModels':
    from combat_models import pack
    pack(work, out, model, picture)
    sys.exit(0)

kept = {line.split('"')[1]: line.rstrip(',') for line in out.read_text().split('\n') if line.startswith('"')} if out.exists() else {}
rows = []
for name in NAMES:
    if not (work / f'{name}.npz').exists():
        rows.append(kept[name])
        continue
    q = np.load(work / f'{name}.npz')
    m = model(q, 3)
    big = q['color'].shape[0]
    m['skin'] = picture(q['color'], quality=70 if big > 800 else 80, alpha_quality=70)
    m['far'] = picture(q['far'], quality=82, alpha_quality=80)
    rows.append(row(name, m))
    print(name, 'faces', [l[2] // 3 for l in m['lod']], 'KB', [sum(map(len, l[:2])) // 1024 for l in m['lod']], 'pictures', len(m['skin']) // 1024, len(m['far']) // 1024)
OWN = {'LCRSignalModels': 'Bus 13 scenery from tools/build76-signal.py', 'LCRLandmarkModels': 'Finer landmarks from tools/build87-rex.py'}
if ROOT in OWN:
    text = f"'use strict';\n// {OWN[ROOT]} and tools/build54-pack.py.\nwindow.{ROOT}={{models:{{\n"
    text += ',\n'.join(rows) + '\n}};\n'
    out.write_text(text)
    print('pieces', len(rows), 'KB', len(text) // 1024)
    sys.exit(0)
sheet = np.load(work / 'kit.npz')
flat = sheet['color'].astype(float)
strip = .30 + .70 * ((np.arange(flat.shape[1]) % 16 + .5) / 16 - .14).clip(0, .72) / .72
flat[..., :3] *= np.where(flat[..., 3:4] == 128, 1, strip[None, :, None])
kit = picture(flat.round().astype(np.uint8), lossless=True)
for name in sheet['names']:
    rows.append(row(str(name), model(np.load(work / f'{name}.npz'), 1, flat.shape[1] // 16)))
text = "'use strict';\n// Scenery models for the WebGL renderer. Built by tools/build54-props.py and tools/build54-pack.py.\nwindow." + ROOT + "={\nkit:" + json.dumps(kit) + ',\nmodels:{\n'
text += ',\n'.join(rows) + '\n}};\n'
out.write_text(text)
print('pieces', len(rows), 'KB', len(text) // 1024)
