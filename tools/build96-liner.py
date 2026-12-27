"""Build 96: crisp cabin windows for the airliner.

python3 tools/build96-liner.py AIRPORT_WORK_DIR WORK_DIR
cp -n AIRPORT_WORK_DIR/*.npz WORK_DIR
python3 tools/build54-pack.py WORK_DIR dist/airport-models.js LCRAirportModels air-liner air-tower air-bowser

Works on the model that tools/build94-airport.py left in AIRPORT_WORK_DIR. The
painted windows are too few pixels to pass beside, so the closest level loses
them and gets real panes. The two further levels keep the painted ones.
"""
import sys
from pathlib import Path

import numpy as np

src, out = Path(sys.argv[1]), Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
q = dict(np.load(src / 'air-liner.npz'))
p, n, uv, art = q['p0'].astype(float), q['n0'].astype(float), q['uv0'].astype(float), q['color'].astype(float)
size = len(art)
ROW, HALF, LONG = 77.6, (2.05, 3.35), (-157, 208)  # height of the row, half a pane, and where it runs
DOOR = (51, 66)
tri = p.reshape(-1, 3, 3)
at = np.stack([uv[:, 0], 1 - uv[:, 1]], axis=1).reshape(-1, 3, 2) * size


def weights(t, x, y):
    (ax, ay), (bx, by), (cx, cy) = t
    d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
    if abs(d) < 1e-9:
        return None
    a = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / d
    b = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / d
    return np.stack([a, b, 1 - a - b], axis=-1)


# Repaint the stripe the windows sit in, all of it, between two straight edges,
# and take away a smudge that was once lettering beside the front door.
near = (tri[:, :, 2].max(axis=1) > 60) & (tri[:, :, 2].min(axis=1) < 90) & (np.abs(tri[:, :, 1]).min(axis=1) > 12)
LOW = 68.4
paint, share = np.zeros((size, size, 4)), np.zeros((size, size))
for t, pos in zip(at[near], tri[near]):
    x0, y0 = (np.floor(t.min(axis=0)).astype(int) - 1).clip(0, size - 1)
    x1, y1 = (np.ceil(t.max(axis=0)).astype(int) + 1).clip(1, size)
    gx, gy = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5)
    w = weights(t, gx, gy)
    if w is None:
        continue
    inside = (w > -.12).all(axis=-1)
    x, _, z = np.moveaxis(w @ pos, -1, 0)
    old = art[y0:y1, x0:x1]
    HIGH = np.interp(x, [180, 211], [83.8, 80.7])  # it narrows to meet the door
    door = (x > DOOR[0]) & (x < DOOR[1])
    span = inside & (x > LONG[0] - 3) & (x < LONG[1] + 3) & ~door
    tone = np.interp(x, [-157, -20, 100, 208], [109, 126, 141, 157])[..., None]
    stripe = np.concatenate([np.repeat(tone, 3, axis=2), np.full_like(tone, 255)], axis=2)
    white = np.where((old[..., :1] > 170) & (old[..., :1] > old[..., 2:3] - 9), old, [221, 221, 219, 191])
    cover = (np.clip((z - LOW) / .6 + .5, 0, 1) * np.clip((HIGH - z) / .6 + .5, 0, 1))[..., None]
    new, here = white * (1 - cover) + stripe * cover, span & (z > LOW - 1.6) & (z < HIGH + 1.4)
    smudge = inside & (x > 233) & (x < 253) & (z > 70) & (z < 76.5)
    new = np.where(smudge[..., None], [121, 121, 121, 255], new)
    here |= smudge
    paint[y0:y1, x0:x1][here], share[y0:y1, x0:x1][here] = new[here], 1
rng = np.random.default_rng(96)
print('texels repainted', int(share.sum()))
art = np.where(share[..., None] > 0, paint + rng.normal(0, 1.6, (size, size, 1)) * (1, 1, 1, 0), art)
# Four flat colours, rim, dark glass, lit and blind, in squares no triangle uses.
used = np.zeros((size, size), bool)
for t in at:
    x0, y0 = (np.floor(t.min(axis=0)).astype(int) - 1).clip(0, size - 1)
    x1, y1 = (np.ceil(t.max(axis=0)).astype(int) + 1).clip(1, size)
    gx, gy = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5)
    w = weights(t, gx, gy)
    used[y0:y1, x0:x1] |= True if w is None else (w > -.08).all(axis=-1)
total = np.pad(used.astype(int).cumsum(axis=0).cumsum(axis=1), ((1, 0), (1, 0)))
TONES, SPOTS = [(196, 202, 206, 190), (20, 31, 44, 190), (255, 212, 146, 90), (226, 220, 204, 190)], []
for c in TONES:
    for PATCH in range(16, 5, -1):
        held = total[PATCH:, PATCH:] - total[:-PATCH, PATCH:] - total[PATCH:, :-PATCH] + total[:-PATCH, :-PATCH]
        free = np.argwhere(held == 0)
        if len(free):
            break
    y, x = free[0]
    art[y:y + PATCH, x:x + PATCH] = c
    used[y:y + PATCH, x:x + PATCH] = True
    total = np.pad(used.astype(int).cumsum(axis=0).cumsum(axis=1), ((1, 0), (1, 0)))
    SPOTS.append(((x + PATCH / 2) / size, 1 - (y + PATCH / 2) / size))
    print('patch', PATCH, 'at', x, y)

def skin(x, z, side):
    """The hull's outermost point at x, z."""
    best = 0.
    for t in hull:
        w = weights(t[:, [0, 2]], np.array(x), np.array(z))
        if w is not None and (w > -1e-6).all():
            best = max(best, float(w @ t[:, 1]) * side)
    return best * side


hull = tri[near]
points, normals, spots = [], [], []


CORNER = .45
RING = np.array([(-1 + CORNER, -1), (1 - CORNER, -1), (1, -1 + CORNER * .6), (1, 1 - CORNER * .6),
                 (1 - CORNER, 1), (-1 + CORNER, 1), (-1, 1 - CORNER * .6), (-1, -1 + CORNER * .6)])


def window(x, side, layers):
    """Eight-sided panes, one on another, on a flat that just clears the hull."""
    spots_on = [(x + u * 2.8, ROW + v * 4.1) for u, v in [*RING, (0, 0), (0, .5), (0, -.5)]]
    seen = np.array([(X, skin(X, Z, side), Z) for X, Z in spots_on])
    lean, _, _, _ = np.linalg.lstsq(np.c_[seen[:, 0] - x, seen[:, 2] - ROW, np.ones(len(seen))], seen[:, 1], rcond=None)
    normal = np.array([-lean[0], 1, -lean[1]]) * side
    normal /= np.linalg.norm(normal)
    over = max((seen[:, 1] - (seen[:, 0] - x) * lean[0] - (seen[:, 2] - ROW) * lean[1] - lean[2]) * side)
    for level, (tone, w, h, low) in enumerate(layers):
        put = []
        for u, v in RING:
            X, Z = u * w, max(low, v) * h
            put.append((x + X, X * lean[0] + Z * lean[1] + lean[2] + side * (over + .25 + .3 * level), ROW + Z))
        put = np.array(put)[::-side]
        for i in range(1, 7):
            if np.linalg.norm(np.cross(put[i] - put[0], put[i + 1] - put[0])) < 1e-6:
                continue
            for k in (0, i, i + 1):
                points.append(put[k])
                normals.append(normal)
                spots.append(SPOTS[tone])


count = 0
for side in (-1, 1):
    for i, x in enumerate(np.arange(LONG[0] + 3, LONG[1] - 1, 10.4)):
        if DOOR[0] - 3 < x < DOOR[1] + 3:
            continue
        lit, shut = rng.random() < .42, rng.random()
        layers = [(0, HALF[0] + .75, HALF[1] + .75, -1), (2 if lit else 1, *HALF, -1)]
        if shut < (.25 if lit else .5):
            layers.append((3, *HALF, rng.uniform(-1, .5)))
        window(x, side, layers)
        count += 1
print(count, 'windows', len(points) // 3, 'faces')
extra = np.array(normals)
if q['n0'].shape[1] > 3:
    extra = np.concatenate([extra, np.ones((len(extra), q['n0'].shape[1] - 3))], axis=1)
q['p0'] = np.concatenate([q['p0'], np.array(points)]).astype(q['p0'].dtype)
q['n0'] = np.concatenate([q['n0'], extra]).astype(q['n0'].dtype)
q['uv0'] = np.concatenate([q['uv0'], np.array(spots)]).astype(q['uv0'].dtype)
q['color'] = art.clip(0, 255).round().astype(np.uint8)
np.savez(out / 'air-liner.npz', **q)
