"""Pack the cars made by build37-cars.py into one script the game can load.

A car with nothing in WORK_DIR keeps the model and garage picture it already has.

python3 tools/build37-pack.py WORK_DIR dist/car-meshes.js [LINEUP_DIR dist/garage-lineup.webp]

Everything is inline: pictures loaded from separate files would be refused by
WebGL when the game is opened straight from disk.
"""
import base64
import io
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

work, out = Path(sys.argv[1]), Path(sys.argv[2])
ORDER = ['tapedeck', 'repotruck', 'freesample', 'switchback', 'flatliner', 'ironclad', 'undertow', 'hotwire']
fresh = [name for name in ORDER if (work / f'{name}.json').exists()]
kept = {}
if len(fresh) < len(ORDER):
    # one car to a line, copied as it stands
    kept = {name: line.rstrip(',') for name, line in zip(ORDER, [row for row in out.read_text().split('\n') if row.startswith('{')])}


def b64(data):
    return base64.b64encode(data).decode()


def picture(pixels, kind, **options):
    f = io.BytesIO()
    Image.fromarray(pixels).save(f, kind, **options)
    return f'data:image/{kind.lower()};base64,' + b64(f.getvalue())


def share(pixels, kind, room, qualities, **options):
    """The best quality that fits, so a busy car downloads no more than the others."""
    for quality in qualities:
        data = picture(pixels, kind, quality=quality, **options)
        if len(data) <= room * 1024:
            break
    return data


def indexed(rows):
    data, order = np.unique(rows.view(np.dtype((np.void, rows.dtype.itemsize))), return_inverse=True)
    assert len(data) < 65536
    return b64(data.tobytes()), b64(order.astype('<u2').tobytes()), len(order)


cars = []
for name in ORDER:
    if name not in fresh:
        cars.append(kept[name])
        continue
    m, t = np.load(work / f'{name}-mesh.npz'), np.load(work / f'{name}.npz')
    info = json.load(open(work / f'{name}.json'))
    body = np.zeros(len(m['body']), dtype=[('p', '<i2', 3), ('pad', '<i2'), ('uv', '<u2', 2)])
    body['p'] = (m['body'] * 400).round()
    body['uv'] = (np.stack([m['uv'][:, 0], 1 - m['uv'][:, 1]], axis=1).clip(0, 1) * 65535).round()
    wheel = np.zeros(len(m['wheel']), dtype=[('p', '<i2', 3), ('n', 'i1', 3), ('c', 'u1', 3)])
    wheel['p'] = (m['wheel'] * 16000).round()
    wheel['n'] = (m['wheelN'] * 127).round()
    wheel['c'] = m['tint']
    car = {k: ([round(v, 2) for v in info[k]] if isinstance(info[k], list) else round(info[k], 3)) for k in ('ref', 'radius', 'width', 'axles', 'plate', 'tail', 'head', 'lo', 'hi')}
    car['body'] = indexed(body)
    car['wheel'] = indexed(wheel)
    car['color'] = share(t['color'], 'WEBP', 290, range(88, 70, -2), method=6)
    car['normal'] = share(t['normal'], 'JPEG', 490, range(74, 54, -2), subsampling=0, optimize=True)
    car['mask'] = picture(t['mask'] // 51 * 51, 'WEBP', lossless=True, method=6)
    cars.append(json.dumps(car, separators=(',', ':')))
    print(name, {k: len(car[k]) // 1024 for k in ('color', 'normal', 'mask')}, 'triangles', car['body'][2] // 3, car['wheel'][2] // 3)
out.write_text("'use strict';\n// Car models for the WebGL renderer. Built by tools/build37-cars.py and tools/build37-pack.py.\nwindow.LCRCars=[\n" + ',\n'.join(cars) + '\n];\n')
print('KB', out.stat().st_size // 1024)

if len(sys.argv) > 4:
    # one row per car, drawn at three times its size on the garage cards
    strip = Image.new('RGBA', (360, 90 * len(ORDER)))
    before = Image.open(sys.argv[4]).convert('RGBA') if kept else None
    for i, name in enumerate(ORDER):
        if name not in fresh:
            strip.paste(before.crop((0, 90 * i, 360, 90 * i + 90)), (0, 90 * i))
            continue
        car = Image.open(Path(sys.argv[3]) / f'{name}.png')
        car = car.crop(car.getbbox())
        k = min(330 / car.width, 88 / car.height)
        car = car.resize((round(car.width * k), round(car.height * k)), Image.LANCZOS)
        strip.alpha_composite(car, ((360 - car.width) // 2, 90 * i + 89 - car.height))
    strip.save(sys.argv[4], 'WEBP', quality=90, method=6)
