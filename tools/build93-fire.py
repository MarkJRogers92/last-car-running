"""Simulate the Build 93 fireball and paint it into dist/effects.js.

A small fluid solver: hot gas and soot are blown out of a burst near the ground,
rise, roll over themselves and cool. Each frame is then looked at from the side:
how much it covers, how the light falls on it, and how hot it glows.

pip install numpy scipy numba pillow
python3 tools/build93-fire.py WORK_DIR [dist]      (about a minute on four cores)
python3 tools/build93-fire.py WORK_DIR dist --pack  (only repack the pictures)
"""
import base64
import io
import json
import re
import sys
from pathlib import Path

import numpy as np
from numba import njit, prange
from PIL import Image
from scipy.fft import dctn, idctn

work = Path(sys.argv[1])
work.mkdir(parents=True, exist_ok=True)
FRAMES, CELL, SIDE = 64, 192, 8
NX, NY, NZ = 112, 96, 112          # x is across the picture, z is up
STEPS, DT = 2, .55


@njit(parallel=True, fastmath=True, cache=True)
def carry(f, u, v, w, dt):
    """Move a field with the wind, looking back along its path."""
    nx, ny, nz = f.shape
    out = np.empty_like(f)
    for i in prange(nx):
        for j in range(ny):
            for k in range(nz):
                x = min(max(i - dt * u[i, j, k], 0.), nx - 1.001)
                y = min(max(j - dt * v[i, j, k], 0.), ny - 1.001)
                z = min(max(k - dt * w[i, j, k], 0.), nz - 1.001)
                a, b, c = int(x), int(y), int(z)
                p, q, r = x - a, y - b, z - c
                out[i, j, k] = (
                    (1 - p) * ((1 - q) * ((1 - r) * f[a, b, c] + r * f[a, b, c + 1]) + q * ((1 - r) * f[a, b + 1, c] + r * f[a, b + 1, c + 1]))
                    + p * ((1 - q) * ((1 - r) * f[a + 1, b, c] + r * f[a + 1, b, c + 1]) + q * ((1 - r) * f[a + 1, b + 1, c] + r * f[a + 1, b + 1, c + 1])))
    return out


def sharp(f, u, v, w, dt):
    """MacCormack: go there and back, and give back half of what was lost."""
    once = carry(f, u, v, w, dt)
    back = carry(once, u, v, w, -dt)
    out = once + .5 * (f - back)
    lo, hi = np.minimum(once, f.min()), max(f.max(), 1e-6)
    near = np.maximum.reduce([once, np.roll(once, 1, 0), np.roll(once, -1, 0), np.roll(once, 1, 2), np.roll(once, -1, 2), np.roll(once, 1, 1), np.roll(once, -1, 1)])
    return np.clip(out, np.minimum(lo, 0) if f.min() < 0 else 0, np.minimum(near * 1.02 + 1e-4, hi)).astype(np.float32)


def slope(f):
    return [np.gradient(f, axis=a).astype(np.float32) for a in range(3)]


kx = 2 * np.cos(np.pi * np.arange(NX) / NX) - 2
ky = 2 * np.cos(np.pi * np.arange(NY) / NY) - 2
kz = 2 * np.cos(np.pi * np.arange(NZ) / NZ) - 2
K = kx[:, None, None] + ky[None, :, None] + kz[None, None, :]
K[0, 0, 0] = 1


def settle(u, v, w):
    """Take out whatever squeezes the air, so it has to roll instead."""
    w[:, :, 0] = np.maximum(w[:, :, 0], 0)
    div = np.zeros((NX, NY, NZ), np.float32)
    div[1:] += (u[1:] + u[:-1]) * .5
    div[:-1] -= (u[1:] + u[:-1]) * .5
    div[:, 1:] += (v[:, 1:] + v[:, :-1]) * .5
    div[:, :-1] -= (v[:, 1:] + v[:, :-1]) * .5
    div[:, :, 1:] += (w[:, :, 1:] + w[:, :, :-1]) * .5
    div[:, :, :-1] -= (w[:, :, 1:] + w[:, :, :-1]) * .5
    return -div


def solve(u, v, w, push):
    div = settle(u, v, w) - push
    p = dctn(div, type=2, workers=4) / K
    p[0, 0, 0] = 0
    p = idctn(p, type=2, workers=4).astype(np.float32)
    a, b, c = slope(p)
    return u - a, v - b, w - c


def curl(u, v, w, strength):
    ux, uy, uz = slope(u)
    vx, vy, vz = slope(v)
    wx, wy, wz = slope(w)
    a, b, c = wy - vz, uz - wx, vx - uy
    m = np.sqrt(a * a + b * b + c * c)
    x, y, z = slope(m)
    n = np.sqrt(x * x + y * y + z * z) + 1e-4
    x, y, z = x / n, y / n, z / n
    return u + strength * (y * c - z * b), v + strength * (z * a - x * c), w + strength * (x * b - y * a)


def noise(rng, cells):
    small = rng.standard_normal((cells,) * 3)
    axes = [np.linspace(0, cells - 1.001, n) for n in (NX, NY, NZ)]
    from scipy.ndimage import map_coordinates
    return map_coordinates(small, np.meshgrid(*axes, indexing='ij'), order=1).astype(np.float32)


def fireball(seed, SWELL, RISE, COOL):
    rng = np.random.default_rng(seed)
    X, Y, Z = np.meshgrid(np.arange(NX), np.arange(NY), np.arange(NZ), indexing='ij')
    X, Y = X - NX / 2, Y - NY / 2
    u, v, w, soot, hot = (np.zeros((NX, NY, NZ), np.float32) for _ in range(5))
    # A handful of bursts of different sizes, thrown up and out.
    lobes = [(0, 0, 11, 11.5, 0, 0, 1.6)]
    for i in range(9):
        a = i * 2.399 + rng.random()
        r = rng.uniform(6, 14)
        lobes.append((r * np.cos(a), r * np.sin(a), rng.uniform(7, 20), rng.uniform(5, 9), np.cos(a), np.sin(a), rng.uniform(.5, 1.5)))
    rough = noise(rng, 14) * .28 + noise(rng, 26) * .22
    shape = np.zeros_like(u)
    for x, y, z, r, dx, dy, up in lobes:
        d = np.sqrt((X - x) ** 2 + (Y - y) ** 2 + ((Z - z) * 1.05) ** 2) / r + rough
        s = np.clip(1.6 - 1.6 * d, 0, 1)
        shape = np.maximum(shape, s)
        u += s * dx * 2.1
        v += s * dy * 2.1
        w += s * up * 1.1
    frames = []
    for f in range(FRAMES):
        for step in range(STEPS):
            t = f + step / STEPS
            burn = max(0., 1 - t / 9.)
            # The burst keeps feeding hot gas for the first few frames.
            soot = np.maximum(soot, shape * min(1, burn * 2.4))
            hot = np.maximum(hot, shape * min(1, burn * 2.2) * 1.12)
            swell = shape * burn * burn * SWELL
            u, v, w = curl(u, v, w, .34 if t < 30 else .20)
            w = w + DT * (RISE * hot + .010 * soot)
            u, v, w = solve(u, v, w, swell)
            drag = .988 if t < 8 else .982
            u, v, w = u * drag, v * drag, w * drag
            u, v, w = (carry(q, u, v, w, DT) for q in (u, v, w))
            soot = sharp(soot, u, v, w, DT)
            hot = sharp(hot, u, v, w, DT)
            # Thin edges cool first, the middle glows on.
            edge = np.clip(1 - soot, 0, 1)
            hot = np.maximum(0, hot * (1 - COOL - .016 * edge) - .0022)
            if t > 26:
                soot *= 1 - .0022 * (t - 26) ** .7
                soot = np.maximum(0, soot - .00035 * (t - 26) ** .8)
        frames.append((soot.copy(), hot.copy()))
        if f % 16 == 15:
            print('frame', f + 1, 'soot', round(float(soot.max()), 2), 'heat', round(float(hot.max()), 2),
                  'top', int(np.argwhere(soot.max((0, 1)) > .05).max(initial=0)), flush=True)
    return frames


def shaded(soot, thick):
    """Light from above and to the left, through the smoke in its way."""
    deep = np.zeros_like(soot)
    lean = .42
    layer = np.zeros(soot.shape[:2], np.float32)
    for k in range(soot.shape[2] - 1, -1, -1):
        deep[:, :, k] = layer
        moved = layer + soot[:, :, k] * thick
        a = np.roll(moved, 1, 0)
        a[0] = 0
        layer = (moved * (1 - lean) + a * lean).astype(np.float32)
    return np.exp(-deep)


def look(soot, hot, i):
    d = np.clip(soot * 1.35 - .05, 0, 1) ** 1.25
    sun = shaded(d, .115)
    absorb = 1 - np.exp(-d * .42)
    glow = np.clip(hot, 0, 1.3) ** 1.45
    through = np.ones((NX, NZ), np.float32)
    cover, light, heat = (np.zeros((NX, NZ), np.float32) for _ in range(3))
    for j in range(NY):
        a = absorb[:, j]
        light += through * a * sun[:, j]
        heat += through * (a * 1.0 + .012) * glow[:, j] * 1.8
        through = through * (1 - a)
    cover = 1 - through
    light = np.where(cover > .004, light / np.maximum(cover, .004), .5)
    return cover, light, heat


def upright(a):
    im = Image.fromarray(np.uint8(np.clip(a, 0, 1).T[::-1] * 255 + .5))
    return im.resize((CELL, CELL), Image.LANCZOS)


def film():
    frames = fireball(12, 1.7, .42, .0045)
    sheets = {k: Image.new('L', (CELL * SIDE,) * 2, 128 if k == 'Light' else 0) for k in ('Cover', 'Light', 'Heat')}
    fade = np.minimum(1, np.minimum(np.arange(NX), np.arange(NX)[::-1]) / 9)[:, None] * np.minimum(1, np.arange(NZ)[::-1] / 9)[None]
    for i, (soot, hot) in enumerate(frames):
        c, l, h = look(soot, hot, i)
        out = min(1, (FRAMES - 1 - i) / 14)
        at = (i % SIDE * CELL, i // SIDE * CELL)
        for k, a in (('Cover', c * fade * out), ('Light', .10 + .90 * l), ('Heat', h * fade)):
            sheets[k].paste(upright(a), at)
    for k, im in sheets.items():
        im.save(work / f'blast{k}.png')


def pack(dist):
    path = Path(dist) / 'effects.js'
    text = path.read_text()
    size = CELL * SIDE
    for name in re.findall(r'"?(\w+(?:Cover|Light|Heat))"?:', text):
        ours = work / f'{name}.png'
        def put(m):
            im = Image.open(ours) if ours.exists() else Image.open(io.BytesIO(base64.b64decode(m.group(2).split(',')[1])))
            im = im.convert('L').resize((size, size), Image.LANCZOS)
            f = io.BytesIO()
            im.convert('RGB').save(f, 'WEBP', quality=74 if ours.exists() else 66, method=6)
            return m.group(1) + 'data:image/webp;base64,' + base64.b64encode(f.getvalue()).decode()
        text = re.sub(r'("?' + name + r'"?:")(data:[^"]+)', put, text, count=1)
    text = re.sub(r'^// Fire and smoke.*$', '// Fire and smoke, simulated by tools/build93-fire.py. Generated file.', text, count=1, flags=re.M)
    path.write_text(text)
    print('effects.js', len(text))


if __name__ == '__main__':
    if '--pack' not in sys.argv:
        film()
    if len(sys.argv) > 2 and sys.argv[2] != '--pack':
        pack(sys.argv[2])
