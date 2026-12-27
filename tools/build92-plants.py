"""Grow the leafy plants and put them into the two scenery files.

python3 tools/build92-plants.py [dist]

Needs numpy and Pillow, nothing else. Hedges, maples, bushes and ground cover
used to be folded sheets of one flat colour. Firs were the same. Here every plant is a few hundred
small cards that carry a painted cluster of leaves with real gaps between them,
around a dark core that stops you seeing through. The normals point out from
the plant, not off the card, so light rolls round it as it does on a real bush.

The pictures are painted below too. One sheet serves each file (`leaf`). Its
alpha is a cut-out, and never drops under a tenth so that every browser keeps
the colour under it. `leafy` marks these models for the renderer: 1 is ground
cover, 2 a bush and 3 a tree. On bushes and trees a card you see edge-on fades
away. The right quarter of the sheet holds what is solid: the cores, and the
bark of trees in its lower right corner, which is never tinted.

Build 93 added a bottom row to the yard sheet for what grows in pots and along
the promenade (`leafy` 4): palm fronds, trunk, staves, clay, blossom and bulbs.
There only the blossom takes a tint, and the bulbs in the last corner glow.

Each file keeps its other models untouched. A file that changes needs a new
?v= number: see tests/build60.test.cjs.
"""
import base64
import io
import json
import re
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

DIST = Path(sys.argv[1] if len(sys.argv) > 1 else 'dist')
TAU = 2 * np.pi
SS = 4  # each picture is painted four times too big, then shrunk


def b64(data):
    return base64.b64encode(data).decode()


# ---------------------------------------------------------------- pictures

MAPLE = [(.02, -.55), (.03, -.30), (.36, -.36), (.31, -.22), (.72, .10), (.60, .16), (.67, .40), (.44, .36), (.38, .47), (.18, .24), (.27, .68), (.14, .62), (0, .92)]
OVATE = [(0, -.62), (.12, -.52), (.30, -.22), (.36, .06), (.29, .36), (.14, .66), (0, .92)]
LANCE = [(0, -.80), (.10, -.60), (.19, -.20), (.18, .20), (.09, .62), (0, .95)]


def blur(a, r):
    k = np.exp(-np.arange(-int(3 * r), int(3 * r) + 1) ** 2 / (2 * r * r))
    k /= k.sum()
    n = len(k) // 2
    for axis in (0, 1):
        a = np.apply_along_axis(lambda v: np.convolve(np.pad(v, n, 'edge'), k, 'valid'), axis, a)
    return a


class Tile:
    """One painted square: colour, and where there is anything at all."""

    def __init__(self, w, h, ground=(30, 40, 26), wrap=False):
        self.w, self.h, self.wrap = w, h, wrap
        self.rgb = Image.new('RGB', (w * SS, h * SS), ground)
        self.mask = Image.new('L', (w * SS, h * SS), 255 if wrap else 0)
        self.ink, self.cut = ImageDraw.Draw(self.rgb, 'RGBA'), ImageDraw.Draw(self.mask)

    def shape(self, pts, color, alpha=255, solid=True):
        spots = [(0, 0)] if not self.wrap else [(i, j) for i in (-1, 0, 1) for j in (-1, 0, 1)]
        for i, j in spots:
            q = [((x + i * self.w) * SS, (y + j * self.h) * SS) for x, y in pts]
            self.ink.polygon(q, fill=tuple(int(np.clip(c, 0, 255)) for c in color) + (alpha,))
            if solid and not self.wrap:
                self.cut.polygon(q, fill=255)

    def leaf(self, x, y, size, turn, color, outline=MAPLE, squash=1., shade=True):
        """A leaf lit across its midrib, with its own small shadow below it."""
        half = np.array(outline) * [squash, 1]
        c, s = np.cos(turn), np.sin(turn)
        at = lambda p, dx=0, dy=0: [(x + dx + size * (c * a - s * b), y + dy - size * (s * a + c * b)) for a, b in p]
        whole = np.concatenate([half, (half * [-1, 1])[::-1]])
        color = np.array(color, float)
        if shade:
            self.shape(at(whole, size * .10, size * .16), (6, 10, 8), 105, solid=False)
        self.shape(at(whole), color)
        self.shape(at(half), color * 1.17 + 4)
        rib = size * .028
        self.shape([(x + size * (c * a - s * b), y - size * (s * a + c * b)) for a, b in [(-rib / size, half[0][1]), (rib / size, half[0][1]), (0, half[-1][1] * .93)]], color * 1.34 + 10, 200)

    def blade(self, x, y, long, lean, wide, dark, light, bend=.5):
        """Grass: narrow, curved, pale at the tip."""
        n = 7
        t = np.linspace(0, 1, n + 1)
        cx, cy = x + lean * long * (t * (1 - bend) + t * t * bend), y - long * (t - .18 * abs(lean) * t * t)
        w = wide * (1 - t ** 1.7) * .5
        for i in range(n):
            tone = np.array(dark) * (1 - t[i]) + np.array(light) * t[i]
            self.shape([(cx[i] - w[i], cy[i]), (cx[i] + w[i], cy[i]), (cx[i + 1] + w[i + 1], cy[i + 1] - .4), (cx[i + 1] - w[i + 1], cy[i + 1] - .4)], tone)
            self.shape([(cx[i], cy[i]), (cx[i] + w[i], cy[i]), (cx[i + 1] + w[i + 1], cy[i + 1]), (cx[i + 1], cy[i + 1])], tone * 1.18, 150, solid=False)

    def done(self):
        rgb = np.asarray(self.rgb.resize((self.w, self.h), Image.LANCZOS), float)
        mask = np.asarray(self.mask.resize((self.w, self.h), Image.BOX), float) / 255
        # Spread the leaf colour out under the gaps, so no edge picks up a dark rim.
        fill, have = rgb * 0, mask * 0
        for r in (1.5, 4, 12, 40):
            m = blur(mask, r) + 1e-6
            layer = np.stack([blur(rgb[..., i] * mask, r) for i in range(3)], -1) / m[..., None]
            k = (np.clip(m * 40, 0, 1) * (1 - have))[..., None]
            fill += layer * k
            have += k[..., 0]
        fill += rgb.reshape(-1, 3).mean(0) * (1 - have)[..., None]
        out = np.where(mask[..., None] > .02, rgb * mask[..., None] + fill * (1 - mask[..., None]), fill)
        return np.dstack([out, 26 + mask * 229]).clip(0, 255)


def tones(rng, base, spread=.16, warm=.10):
    k = 1 + rng.uniform(-spread, spread)
    h = rng.uniform(-warm, warm)
    return np.array(base, float) * k * [1 + h, 1 + h * .25, 1 - h]


def cluster(rng, size, base, outline, leaf, count, light, squash=1., droop=0.):
    """A spray of leaves with a ragged edge. Painted from the shaded back to the lit front."""
    t = Tile(size, size)
    mid = size / 2
    for i in range(count):
        front = i / (count - 1)
        r = np.sqrt(rng.random()) * size * (.40 - .10 * front)
        a = rng.random() * TAU
        x, y = mid + np.cos(a) * r, mid + np.sin(a) * r * .94
        turn = np.arctan2(-(x - mid), mid - y) + rng.uniform(-.8, .8) + droop
        up = 1 + .16 * (mid - y) / mid
        t.leaf(x, y, leaf * rng.uniform(.78, 1.15), turn, tones(rng, base) * light * (.50 + .62 * front) * up, outline, squash * rng.uniform(.72, 1.05))
    return t.done()


def thicket(rng, size, base, outline, leaf, count, light, squash=1.):
    """The same leaves from edge to edge, for the core behind the cards."""
    t = Tile(size, size, tuple(int(c * .25 * light) for c in base), wrap=True)
    for i in range(count):
        front = i / (count - 1)
        t.leaf(rng.random() * size, rng.random() * size, leaf * rng.uniform(.8, 1.1), rng.random() * TAU, tones(rng, base) * light * (.42 + .46 * front), outline, squash * rng.uniform(.75, 1.05))
    return t.done()


def bough(rng):
    """A fir branch, tip at the top: a stem, side twigs, and needles on all of them."""
    t = Tile(128, 256, (24, 48, 42))

    def twig(x, y, turn, long, front):
        d, e = np.array([np.sin(turn), -np.cos(turn)]), np.array([np.cos(turn), np.sin(turn)])
        at = np.array([x, y])
        for j in range(max(4, int(long / 2.1))):
            q = j / max(3, int(long / 2.1) - 1)
            r = 8.6 * (1 - .45 * q) * rng.uniform(.85, 1.15)
            for k in (-1, 1):
                a, b = at + d * long * q, at + d * (long * q + r * .80) + e * k * r * .72
                tone = tones(rng, (28, 58, 50), .16, .05) * (.62 + .50 * front) * (1 + .38 * q)
                t.shape([a - d * 1.15, a + d * 1.15, b], tone)
        t.shape([at - e * 1.0, at + e * 1.0, at + d * long], np.array((70, 62, 48)) * (.6 + .4 * front))

    for layer in range(2):
        for j in range(17):
            q = j / 16
            y = 250 - 226 * q
            for k in (-1, 1):
                long = (57 * np.sin(np.pi * min(1, .16 + q * .84)) ** .7 + 8) * rng.uniform(.80, 1.08) * (1 - .12 * layer)
                twig(64, y, k * (1.06 - .52 * q) + rng.uniform(-.12, .12), min(long, 58), (layer + q) / 2)
    twig(64, 252, 0, 238, 1)
    return t.done()


def needles(rng, size, want):
    t = Tile(size, size, (8, 18, 16), wrap=True)
    for i in range(1500):
        x, y, turn, long = rng.random() * size, rng.random() * size, rng.uniform(-1.1, 1.1), rng.uniform(8, 17)
        d, e = np.array([np.sin(turn), np.cos(turn)]) * long, np.array([np.cos(turn), -np.sin(turn)]) * 1.1
        t.shape([(x - e[0], y - e[1]), (x + e[0], y + e[1]), (x + d[0], y + d[1])], tones(rng, (24, 50, 45), .3) * (.35 + .65 * i / 1500))
    return match(t.done(), want)


def bark(rng, size):
    t = Tile(size, size, (74, 52, 40), wrap=True)
    for i in range(150):
        x, y, long, wide = rng.random() * size, rng.random() * size, rng.uniform(30, 120), rng.uniform(2, 7)
        wob = rng.uniform(-4, 4)
        tone = np.array([92, 66, 49]) * rng.uniform(.45, 1.28)
        t.shape([(x, y), (x + wide, y + long * .3), (x + wide * .7 + wob, y + long), (x - wide * .4 + wob, y + long * .6)], tone, 190)
    return t.done()


def paste(sheet, x, y, tile):
    h, w = tile.shape[:2]
    sheet[y:y + h, x:x + w] = tile


def match(tile, want):
    """Shift a picture to an average colour, so tints from props.js still land right."""
    m = (tile[..., 3:] - 26) / 229
    have = (tile[..., :3] * m).sum((0, 1)) / m.sum()
    tile[..., :3] = (tile[..., :3] * (np.array(want) / have)).clip(0, 255)
    return tile


def picture(sheet, quality):
    f = io.BytesIO()
    Image.fromarray(sheet.round().astype(np.uint8), 'RGBA').save(f, 'WEBP', method=6, exact=True, quality=quality, alpha_quality=80)
    return 'data:image/webp;base64,' + b64(f.getvalue())


# ------------------------------------------------------------------ shapes

def unit(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


class Plant:
    def __init__(self, w, h):
        self.p, self.n, self.uv, self.size, self.room = [], [], [], np.array([w, h], float), None

    def tri(self, p, n, uv):
        self.p += list(p)
        self.n += list(n)
        self.uv += list(uv)

    def rect(self, cell, flip=False):
        x, y, w, h = cell
        a, b = np.array([x + 1.5, y + 1.5]) / self.size, np.array([x + w - 1.5, y + h - 1.5]) / self.size
        q = [(a[0], b[1]), (b[0], b[1]), (b[0], a[1]), (a[0], a[1])]
        return [q[1], q[0], q[3], q[2]] if flip else q

    def quad(self, p, n, uv):
        for i, j, k in ((0, 1, 2), (0, 2, 3)):
            self.tri([p[i], p[j], p[k]], [n[i], n[j], n[k]], [uv[i], uv[j], uv[k]])

    def card(self, at, right, up, w, h, normal, cell, flip=False, splay=.35):
        at, right, up = np.array(at, float), unit(right), unit(up)
        p = [at + right * w / 2 * a + up * h / 2 * b for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        if self.room is not None:  # the same outline at every distance
            lo, hi = np.min(p, axis=0), np.max(p, axis=0)
            by = np.maximum(self.room[0] - lo, 0) - np.maximum(hi - self.room[1], 0)
            p, at = [q + by for q in p], at + by
        n = [unit(np.array(normal) + splay * unit(q - at)) for q in p]
        self.quad(p, n, self.rect(cell, flip))

    def ball(self, at, r, cell, middle=None):
        """A twenty-sided core. The leaves in front hide its corners."""
        g = (1 + 5 ** .5) / 2
        v = unit([(-1, g, 0), (1, g, 0), (-1, -g, 0), (1, -g, 0), (0, -1, g), (0, 1, g), (0, -1, -g), (0, 1, -g), (g, 0, -1), (g, 0, 1), (-g, 0, -1), (-g, 0, 1)])
        f = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
        uv = self.rect(cell)
        r = np.array(r) * np.ones(3)
        for i, (a, b, c) in enumerate(f):
            q = np.array(at) + v[[a, b, c]] * r
            q[:, 2] = np.maximum(q[:, 2], 0)
            self.tri(q, v[[a, b, c]] if middle is None else unit(q - middle), [uv[i % 4], uv[(i + 1) % 4], uv[(i + 2) % 4]])

    def tube(self, a, b, ra, rb, cell, sides=6):
        a, b = np.array(a, float), np.array(b, float)
        d = unit(b - a)
        u = unit(np.cross(d, [0, 0, 1] if abs(d[2]) < .9 else [1, 0, 0]))
        v = np.cross(d, u)
        uv = self.rect(cell)
        for i in range(sides):
            c = [(np.cos(t) * u + np.sin(t) * v) for t in (i * TAU / sides, (i + 1) * TAU / sides)]
            self.quad([a + c[0] * ra, a + c[1] * ra, b + c[1] * rb, b + c[0] * rb], [c[0], c[1], c[1], c[0]], uv)


def spiral(n, rng):
    i = np.arange(n) + .5
    z, a = 1 - 2 * i / n, i * 2.399963 + rng.random() * TAU
    r = np.sqrt(1 - z * z)
    return np.stack([np.cos(a) * r, np.sin(a) * r, z], -1)


def crown(plant, rng, balls, centre, cells, dense, card, cover, floor=None, stand=.34, bottom=-9):
    """Leaf clusters over a heap of balls: most lie along the surface, some stand out from it."""
    balls = np.array(balls, float)
    centre = np.array(centre, float)
    low, high = (balls[:, 2] - balls[:, 3]).min(), (balls[:, 2] + balls[:, 3]).max()
    for x, y, z, r in balls:
        plant.ball((x, y, z), r * .80, dense, centre - [0, 0, r * .4])
    for k, (x, y, z, r) in enumerate(balls):
        for d in spiral(max(4, round(4 * np.pi * r * r * cover / (card * card))), rng):
            d = unit(d + rng.normal(0, .10, 3))
            at = np.array([x, y, z]) + d * r * rng.uniform(.88, 1.02)
            if d[2] < -.80 or at[2] < bottom:
                continue
            if any(np.linalg.norm(at - q[:3]) < q[3] * .84 for j, q in enumerate(balls) if j != k):
                continue
            out = unit(unit(at - centre) + d * .7 + [0, 0, .16])
            face = unit(d + rng.normal(0, .34, 3))
            if rng.random() < stand:
                face = unit(np.cross(d, rng.normal(0, 1, 3)))
                at = at + d * card * .10
            up = unit(np.array([0, 0, 1.]) - face * face[2] + rng.normal(0, .25, 3))
            up = unit(up - face * np.dot(up, face))
            size = card * rng.uniform(.82, 1.18)
            lit = (at[2] - low) / (high - low) * .75 + .25 * (d[2] + 1) / 2 + rng.normal(0, .09)
            cell = cells[0 if lit > .60 else 1 if lit > .33 else 2]
            if floor is not None:
                at[2] = max(at[2], floor + size * .34)
            plant.card(at, np.cross(up, face), up, size, size, out, cell, rng.random() < .5)


CLIP, NEEDLES, BARK = (768, 256, 128, 128), (768, 384, 128, 128), (896, 256, 128, 256)
BOUGH = [(512, 256, 128, 256), (640, 256, 128, 256)]


def maple(level):
    rng = np.random.default_rng(92)
    a = Plant(1024, 512)
    a.room = np.array([[-52, -60, 26], [52, 60, 123]])
    lit, mid, dim, dense, bk = (0, 0, 256, 256), (256, 0, 256, 256), (512, 0, 256, 256), (768, 0, 256, 256), BARK
    balls = [(0, 0, 80, 33), (19, 12, 90, 24), (-20, -9, 87, 25), (6, -31, 73, 23), (-9, 32, 72, 24), (26, -13, 66, 20), (-27, 15, 63, 20), (1, 3, 101, 18), (17, 32, 62, 15), (-15, -33, 60, 15)]
    sides = (9, 6, 4)[level]
    a.tube((0, 0, -2), (.6, .4, 7), 8.4, 5.4, bk, sides)
    a.tube((.6, .4, 7), (1.6, -1, 34), 5.4, 4.2, bk, sides)
    a.tube((1.6, -1, 34), (0, 1, 66), 4.2, 2.4, bk, sides)
    for tip in [(24, -12, 60), (-24, 14, 58), (5, -28, 64), (-8, 29, 62)][:(4, 4, 2)[level]]:
        a.tube((1.2, -.5, 27 + rng.uniform(0, 8)), tip, 2.6, 1.1, bk, max(4, sides - 4))
    if level == 2:
        balls = [(x, y, z, r * 1.06) for x, y, z, r in balls[:7]]
    crown(a, rng, balls, (0, 0, 62), (lit, mid, dim), dense, (21, 28, 38)[level], (2.5, 1.9, 1.4)[level], stand=(.36, .32, .22)[level])
    return a


def fir(level):
    rng = np.random.default_rng(64)
    a = Plant(1024, 512)
    sides = (9, 7, 5)[level]
    a.tube((0, 0, -2), (0, 0, 9), 8, 5.6, BARK, sides)
    a.tube((0, 0, 9), (0, 0, 60), 5.6, 3.8, BARK, sides)
    skirt = lambda z: 47 * max(0, 1 - (z - 20) / 146) ** .80 + 3
    core = [(26, 4), (34, .56 * skirt(34)), (70, .56 * skirt(70)), (112, .54 * skirt(112)), (150, 1)]
    uv = a.rect(NEEDLES)
    for (z0, r0), (z1, r1) in zip(core, core[1:]):
        for i in range(sides):
            t = [i * TAU / sides, (i + 1) * TAU / sides]
            ring = lambda z, r, q: (np.cos(q) * r, np.sin(q) * r, z)
            n = [unit((np.cos(q), np.sin(q), .35 if z0 > 30 else -.5)) for q in t]
            a.quad([ring(z0, r0, t[0]), ring(z0, r0, t[1]), ring(z1, r1, t[1]), ring(z1, r1, t[0])], [n[0], n[1], n[1], n[0]], uv)
    tiers = (15, 11, 8)[level]
    for i in range(tiers):
        q = (i + .5) / tiers
        z = 30 + 124 * q ** .94
        reach = skirt(z - 6)
        long = min(40, reach * .95 + 7)
        count = max(4, round(TAU * reach / (long * (.30, .37, .48)[level])))
        turn = rng.random() * TAU
        for j in range(count):
            t = turn + (j + rng.uniform(-.25, .25)) * TAU / count
            d, side = np.array([np.cos(t), np.sin(t), 0]), np.array([-np.sin(t), np.cos(t), 0])
            size = long * rng.uniform(.86, 1.12)
            wide = size * .56
            drop = rng.uniform(.48, .80)
            tip = d * reach * rng.uniform(.92, 1.10) + [0, 0, z - size * drop * .62]
            axis = unit(d * np.sqrt(1 - drop * drop) - [0, 0, drop])
            root = tip - axis * size
            roll = (1 if j % 2 else -1) * rng.uniform(.25, .75)
            flat = unit(np.cross(side, axis))
            across = side * np.cos(roll) + flat * np.sin(roll)
            shade = BOUGH[0 if rng.random() < .35 + .6 * q else 1]
            n0, n1 = unit(d * .7 + [0, 0, .75]), unit(d + [0, 0, .55])
            x0, x1 = a.rect(shade)[0][0], a.rect(shade)[1][0]
            y0, y1 = a.rect(shade)[0][1], a.rect(shade)[2][1]
            if level < 2:  # the end of a bough lifts again
                bend = root + axis * size * .55 - [0, 0, size * .07]
                tip = tip + [0, 0, size * .09]
                mid = unit(n0 + n1)
                half = (y0 + y1 * 1.2) / 2.2
                a.quad([root - across * wide / 2, root + across * wide / 2, bend + across * wide / 2, bend - across * wide / 2], [n0, n0, unit(mid + across * .4), unit(mid - across * .4)], [(x0, y0), (x1, y0), (x1, half), (x0, half)])
                a.quad([bend - across * wide / 2, bend + across * wide / 2, tip + across * wide / 2, tip - across * wide / 2], [unit(mid - across * .4), unit(mid + across * .4), n1, n1], [(x0, half), (x1, half), (x1, y1), (x0, y1)])
            else:
                a.quad([root - across * wide / 2, root + across * wide / 2, tip + across * wide / 2, tip - across * wide / 2], [n0, n0, n1, n1], [(x0, y0), (x1, y0), (x1, y1), (x0, y1)])
    for i in range((3, 3, 2)[level]):  # the leader
        t = i * np.pi / 3
        a.card((0, 0, 151), (np.cos(t), np.sin(t), 0), (0, 0, 1), 11, 24, (0, 0, 1), BOUGH[0], splay=.8)
    return a


def hedge(level):
    rng = np.random.default_rng(7)
    a = Plant(1024, 512)
    a.room = np.array([[-11, -32.6, -1.4], [11, 32.6, 23]])
    lit, mid, dense = (0, 256, 256, 256), (256, 256, 256, 256), CLIP
    X, Y, Z = 5.9, 30, 17.4
    cells = (4, 3, 2)[level]
    out = lambda p: unit([p[0] * .13, max(0, abs(p[1]) - 27) * np.sign(p[1]) * .18, max(0, p[2] - 7) * .11 + .10])
    face = lambda q, flip: a.quad(q, [out(p) for p in q], a.rect(dense, flip))
    for i in range(cells):
        y0, y1 = -Y + 2 * Y * i / cells, -Y + 2 * Y * (i + 1) / cells
        face([(X, y0, 0), (X, y1, 0), (X - .7, y1, Z), (X - .7, y0, Z)], i % 2)
        face([(-X, y1, 0), (-X, y0, 0), (.7 - X, y0, Z), (.7 - X, y1, Z)], i % 2)
        face([(X - .7, y0, Z), (X - .7, y1, Z), (.7 - X, y1, Z), (.7 - X, y0, Z)], i % 2)
    for s in (-1, 1):
        face([(-s * X, s * Y, 0), (s * X, s * Y, 0), (s * (X - .7), s * Y, Z), (s * (.7 - X), s * Y, Z)], False)
    card, step = (8.6, 11.5, 15)[level], (5.7, 8.6, 13)[level]
    spots = []
    for s in (-1, 1):
        for y in np.arange(-Y + step * .4, Y, step):
            spots += [((s * X, y, z), (s, 0, .12)) for z in np.arange(card * .36, Z, step)]
    for y in np.arange(-Y + step * .3, Y, step):
        spots += [((x, y, Z), (0, 0, 1)) for x in ((-4.4, 0, 4.4), (-3.6, 3.6), (0,))[level]]
    for s in (-1, 1):
        spots += [((x, s * Y, z), (0, s, .1)) for x in ((-3.5, 3.5) if level == 0 else (0,)) for z in np.arange(card * .4, Z, step)]
    for at, d in spots:
        at, d = np.array(at, float) + rng.uniform(-1.4, 1.4, 3), np.array(d, float)
        lift = unit(d + rng.normal(0, .42, 3))
        up = unit(np.array([.01, rng.uniform(-.5, .5), 1]) - lift * lift[2]) if abs(d[2]) < .5 else unit(np.cross(lift, rng.normal(0, 1, 3)))
        up = unit(up - lift * np.dot(up, lift))
        size = card * rng.uniform(.82, 1.15)
        at[1] = np.clip(at[1], -Y - .4 + size * .32, Y + .4 - size * .32)
        at = at + d * .5
        at[2] = np.clip(at[2], size * .40, 20.4 - size * (.12 if d[2] > .5 else .34))
        a.card(at, np.cross(up, lift), up, size, size, out(at) + d * .25, lit if at[2] > 11 + rng.uniform(-3, 3) else mid, rng.random() < .5)
    return a


# ------------- the yard file: 1024 square
GRASS, SEED, WEED = [(0, 0, 256, 256), (256, 0, 256, 256)], (768, 0, 256, 256), (512, 0, 256, 256)
FROND = [(0, 256, 384, 128), (0, 384, 384, 128)]
FALLEN = [(384 + 128 * (i % 4), 256 + 128 * (i // 4), 128, 128) for i in range(7)]
STEM, DAISY, GOLD = (768, 384, 128, 128), (896, 256, 128, 128), (896, 384, 128, 128)
BUSH, THICK = [(0, 512, 256, 256), (256, 512, 256, 256), (512, 512, 256, 256)], (768, 512, 256, 256)


def shrub(level):
    rng = np.random.default_rng(3)
    a = Plant(1024, 1024)
    a.room = np.array([[-22.5, -22.5, -2], [22.5, 22.5, 26]])
    crown(a, rng, SHRUB, (0, 0, 2), BUSH, THICK, (9.5, 12.5, 17)[level], (2.5, 1.9, 1.5)[level], floor=0, stand=(.34, .3, .2)[level], bottom=1)
    return a


def tuft(a, rng, x, y, w, h, cell, count=3, lean=.16):
    """A few upright cards crossing in one clump. Lit from above, like the ground they grow from."""
    turn = rng.random() * TAU
    for i in range(count):
        t = turn + i * np.pi / count + rng.uniform(-.2, .2)
        d = np.array([np.cos(t), np.sin(t), 0])
        side = np.array([-d[1], d[0], 0])
        up = unit([side[0] * rng.uniform(-lean, lean), side[1] * rng.uniform(-lean, lean), 1])
        k = rng.uniform(.82, 1.08)
        at = np.array([x, y, 0]) + side * rng.uniform(-.12, .12) * w + up * h * k / 2 - [0, 0, .25]
        a.card(at, d, up, w * k, h * k, (d[0] * .1, d[1] * .1, 1), cell, rng.random() < .5, splay=.28)


def scatter(rng, n, w, h, apart):
    spots = []
    for _ in range(4000):
        p = np.array([rng.uniform(-w, w), rng.uniform(-h, h)])
        if (p[0] / w) ** 2 + (p[1] / h) ** 2 < 1 and all(np.linalg.norm(p - q) > apart for q in spots):
            spots.append(p)
            if len(spots) == n:
                break
    return spots


def turf():
    rng = np.random.default_rng(11)
    a = Plant(1024, 1024)
    for x, y in scatter(rng, 13, 25, 20, 9):
        tuft(a, rng, x, y, 12.5 * rng.uniform(.85, 1.1), 8.4 * rng.uniform(.75, 1.02), GRASS[rng.integers(2)])
    return a


def meadow():
    rng = np.random.default_rng(23)
    a = Plant(1024, 1024)
    for x, y in scatter(rng, 11, 21, 19, 9):
        tuft(a, rng, x, y, 12 * rng.uniform(.85, 1.1), 8.2 * rng.uniform(.75, 1.), GRASS[rng.integers(2)])
    for i, (x, y) in enumerate(scatter(rng, 17, 23, 20, 6)):
        h = rng.uniform(6.6, 11.2)
        top = np.array([x + rng.uniform(-1.6, 1.6), y + rng.uniform(-1.6, 1.6), h])
        t = rng.random() * TAU
        d = np.array([np.cos(t), np.sin(t), 0]) * .17
        foot = np.array([x, y, -.2])
        n = [(0, 0, 1)] * 4
        a.quad([foot - d, foot + d, top + d, top - d], n, a.rect(STEM))
        e = np.array([d[1], -d[0], 0])
        a.quad([foot - e, foot + e, top + e, top - e], n, a.rect(STEM))
        face = unit([rng.normal(0, .34), rng.normal(0, .34), 1])
        r = unit(np.cross(face, [np.cos(t), np.sin(t), .1]))
        size = rng.uniform(3.4, 4.5) * (.8 if i % 4 == 3 else 1)
        a.card(top, r, np.cross(face, r), size, size, (0, 0, 1), GOLD if i % 4 == 3 else DAISY)
    return a


def fern():
    rng = np.random.default_rng(31)
    a = Plant(1024, 1024)
    for x, y, size, count in [(-2, -13, 15.2, 10), (6, 12, 16, 11), (-9, 15, 9.5, 8)]:
        turn = rng.random() * TAU
        for i in range(count):
            t = turn + i * TAU / count + rng.uniform(-.16, .16)
            long, high = size * rng.uniform(.82, 1.06), size * rng.uniform(.34, .43)
            d, s = np.array([np.cos(t), np.sin(t), 0]), np.array([-np.sin(t), np.cos(t), 0])
            wide = long * .38
            k = np.array([0, .30, .64, 1])
            path = [np.array([x, y, .1]) + d * long * (.05 + .95 * q) + [0, 0, high * (2.55 * q - 2.15 * q * q)] for q in k]
            u0, v1, u1, v0 = *a.rect(FROND[i % 2])[0], *a.rect(FROND[i % 2])[2]
            for j in range(3):
                p0, p1 = path[j], path[j + 1]
                for e in (-1, 1):
                    edge = s * e * wide / 2 - np.array([0, 0, .13 * wide])
                    uv = [(u0 + (u1 - u0) * q, v0 + (v1 - v0) * w) for q, w in ((k[j], .5), (k[j + 1], .5), (k[j + 1], .5 + e / 2), (k[j], .5 + e / 2))]
                    n = [unit(d * .25 + np.array([0, 0, 1])), unit(d * .5 + np.array([0, 0, 1])), unit(d * .5 + s * e * .5 + np.array([0, 0, 1])), unit(d * .25 + s * e * .5 + np.array([0, 0, 1]))]
                    a.quad([p0, p1, p1 + edge, p0 + edge], n, uv)
    return a


def leaves():
    rng = np.random.default_rng(41)
    a = Plant(1024, 1024)
    for i, (x, y) in enumerate(scatter(rng, 46, 25, 26, 3.1)):
        face = unit([rng.normal(0, .22), rng.normal(0, .22), 1])
        t = rng.random() * TAU
        r = unit(np.cross(face, [np.cos(t), np.sin(t), 0]))
        size = rng.uniform(3.2, 5.1)
        lift = size / 2 * (abs(face[0]) + abs(face[1])) + .35
        a.card((x, y, lift + rng.uniform(0, .5)), r, np.cross(face, r), size, size, unit(face + np.array([0, 0, .8])), FALLEN[i % 7], splay=.1)
    return a


def weeds():
    rng = np.random.default_rng(53)
    a = Plant(1024, 1024)
    for i, (x, y) in enumerate(scatter(rng, 10, 20, 18, 9)):
        tall = i % 3 == 0
        tuft(a, rng, x, y, (8 if tall else 11) * rng.uniform(.85, 1.1), (7.1 if tall else 5.2) * rng.uniform(.8, 1.), SEED if tall else WEED, 3 if tall else 4, .5)
    return a


# -------------- palms, pots and tubs, from the bottom row of the yard sheet
PALM = [(0, 768, 512, 128), (0, 896, 512, 128)]
TRUNK, STAVES, CLAY, SOIL = (512, 768, 128, 256), (640, 768, 128, 256), (768, 768, 64, 128), (832, 768, 64, 128)
IRONS, HUSK = (768, 896, 64, 128), (832, 896, 64, 128)
BLOSSOM = (896, 768, 128, 128)
BULB = [(896, 896 + 40 * i, 128, 40) for i in range(3)]


def frond(a, rng, root, turn, lift, droop, long, wide, cell, parts, fold=.55, roll=0.):
    """One long leaf that arches over, folded along its rib so both halves hang.

    Its normals lean away from the plant. A leaf on the near side shows you its
    underneath, and would be lit as if you looked at it from behind.
    """
    d, s = np.array([np.cos(turn), np.sin(turn), 0]), np.array([-np.sin(turn), np.cos(turn), 0])
    up = np.array([0, 0, 1.])
    k = np.linspace(0, 1, parts + 1)
    fine = np.linspace(0, 1, 41)
    tilt = lift - droop * fine ** 1.25
    run = np.concatenate([[0], np.cumsum((np.cos(tilt[1:]) + np.cos(tilt[:-1])) / 80)]) * long
    rise = np.concatenate([[0], np.cumsum((np.sin(tilt[1:]) + np.sin(tilt[:-1])) / 80)]) * long
    x0, y1 = a.rect(cell)[0]
    x1, y0 = a.rect(cell)[2]
    rows = []
    for q in k:
        t, r, z = np.interp(q, fine, tilt), np.interp(q, fine, run), np.interp(q, fine, rise)
        mid = np.array(root) + d * r + up * z
        over = up * np.cos(t) - d * np.sin(t)
        side = unit(s * np.cos(roll * q) + over * np.sin(roll * q))
        over = unit(np.cross(d * np.cos(t) + up * np.sin(t), side))
        over = over if over[2] > -.2 else -over
        rows.append((q, mid, over, side))
    for (q0, p0, o0, s0), (q1, p1, o1, s1) in zip(rows, rows[1:]):
        for e in (-1, 1):
            edge = lambda o, v, q: v * e * np.cos(fold * (.6 + .6 * q)) * wide / 2 - o * np.sin(fold * (.6 + .6 * q)) * wide / 2
            n = lambda o, v, w: unit(o + v * e * w + up * .35 + d * .6)
            u = lambda q: x0 + (x1 - x0) * q
            m, v = (y0 + y1) / 2, y0 if e < 0 else y1
            a.quad([p0, p1, p1 + edge(o1, s1, q1), p0 + edge(o0, s0, q0)], [n(o0, s0, .1), n(o1, s1, .1), n(o1, s1, .75), n(o0, s0, .75)], [(u(q0), m), (u(q1), m), (u(q1), v), (u(q0), v)])


def lathe(a, rings, cell, sides, at=(0, 0), cap=None):
    """A turned shape. The picture wraps round it four times, so staves stay narrow."""
    uv = a.rect(cell)
    turn = [(np.cos(i * TAU / sides), np.sin(i * TAU / sides)) for i in range(sides + 1)]
    top, bottom = max(z for z, r in rings), min(z for z, r in rings)
    for (z0, r0), (z1, r1) in zip(rings, rings[1:]):
        lean = unit([z1 - z0, 0, r0 - r1])
        v = [uv[0][1] + (uv[2][1] - uv[0][1]) * (z - bottom) / (top - bottom) for z in (z0, z1)]
        for i in range(sides):
            f = [(i * 4 / sides) % 1, (i * 4 / sides) % 1 + 4 / sides]
            u = [uv[0][0] + (uv[1][0] - uv[0][0]) * min(1, q) for q in f]
            c = turn[i:i + 2]
            n = [(x * lean[0], y * lean[0], lean[2]) for x, y in c]
            ring = lambda q, r, z: (at[0] + q[0] * r, at[1] + q[1] * r, z)
            a.quad([ring(c[0], r0, z0), ring(c[1], r0, z0), ring(c[1], r1, z1), ring(c[0], r1, z1)], [n[0], n[1], n[1], n[0]], [(u[0], v[0]), (u[1], v[0]), (u[1], v[1]), (u[0], v[1])])
    if cap:
        z, r, cell = cap
        x, y, w, h = cell
        middle = (np.array([x + w / 2, y + h / 2])) / a.size
        for i in range(sides):
            c = turn[i:i + 2]
            a.tri([(at[0], at[1], z), (at[0] + c[0][0] * r, at[1] + c[0][1] * r, z), (at[0] + c[1][0] * r, at[1] + c[1][1] * r, z)], [(0, 0, 1)] * 3, [middle] + [middle + np.array(q) * [w * .44, h * .44] / a.size for q in c])


def palm(level):
    """A promenade palm. Its trunk leans as the plain one did, so the bulbs strung between palms still meet it."""
    rng = np.random.default_rng(93)
    a = Plant(1024, 1024)
    spine = lambda t: np.array([13.3 * t * t, 4.56 * np.sin(t * 2.4), 152 * t])
    thick = lambda t: 7.4 - 3.3 * t + 3.2 * max(0, 1 - t / .09) ** 2
    sides, parts = (12, 8, 6)[level], (12, 7, 4)[level]
    marks = np.concatenate([[0, .045], np.linspace(.11, 1.02, parts)])
    for q0, q1 in zip(marks, marks[1:]):
        a.tube(spine(q0), spine(q1), thick(q0), thick(q1), TRUNK, sides)
    for i in range(5):
        t = .2 * i + .1
        m, r = (spine(.2 * i) + spine(.2 * i + .2)) / 2, thick(t) + 1.0
        for z0, z1, r0, r1 in ((-1.5, -.6, r - .8, r), (-.6, .6, r, r), (.6, 1.5, r, r - .8))[slice(None) if level == 0 else slice(1, 2)]:
            a.tube(m + [0, 0, z0 * (1 if level == 0 else 1.6)], m + [0, 0, z1 * (1 if level == 0 else 1.6)], r0, r1, BULB[i % 3], sides)
    top = spine(1.02)
    for i in range((5, 4, 0)[level]):
        t = i * 2.4
        a.ball(top + [np.cos(t) * 5.2, np.sin(t) * 5.2, -3.4 - (i % 3) * 1.6], (2.7, 2.7, 3.2), HUSK)
    a.tube(top - [0, 0, 3], top + [0, 0, 7], 4.4, 1.6, HUSK, max(5, sides - 4))
    count = (30, 21, 14)[level]
    for i in range(count):
        q = (i + .5) / count  # from the new spears in the middle to the old leaves underneath
        turn = i * 2.399963 + rng.uniform(-.12, .12)
        lift = 1.32 - 1.62 * q ** .85 + rng.uniform(-.08, .08)
        droop = .55 + 1.05 * np.sin(np.pi * min(1, q * .75 + .1)) + rng.uniform(-.1, .1)
        long = (50 + 24 * np.sin(np.pi * min(1, .22 + q * .62))) * rng.uniform(.92, 1.06)
        root = top + [np.cos(turn) * 2.4, np.sin(turn) * 2.4, 5 - 6 * q]
        frond(a, rng, root, turn, lift, droop, long, 25 * (1, 1.1, 1.25)[level], PALM[0 if q < .62 else 1], (5, 3, 2)[level], .42 + .5 * q, rng.uniform(-.5, .5))
    return a


def palmpot(level):
    rng = np.random.default_rng(38)
    a = Plant(1024, 1024)
    sides = (18, 12, 8)[level]
    pot = [(0, 5.4), (1, 6.4), (7.6, 8.0), (7.8, 8.9), (10, 9.1), (10.2, 8.2), (8.9, 7.7)]
    lathe(a, pot if level < 2 else [(0, 5.8), (7.8, 8.2), (10, 9.1)], CLAY, sides, cap=(8.9, 7.8, SOIL))
    stems = [(0, 0, 0, 0, 20), (1.8, 1.2, 2.6, 1.0, 16), (-1.6, 1.5, -2.8, 1.8, 14.5), (.2, -2, .6, -3, 17)][:(4, 4, 3)[level]]
    for j, (x, y, u, v, h) in enumerate(stems):
        foot, top = np.array([x, y, 8.6]), np.array([x + u, y + v, 8.8 + h * .62])
        a.tube(foot, top, 1.05, .6, TRUNK, max(4, sides // 3))
        n = (6, 4, 3)[level] - (j > 0)
        for i in range(n):
            q = (i + .5) / n
            turn = i * 2.399963 + j * 1.3 + rng.uniform(-.2, .2)
            frond(a, rng, top, turn, 1.36 - .95 * q + rng.uniform(-.08, .08), .75 + .85 * q, h * (1.02 + .20 * np.sin(np.pi * q)), 6.8 * (1, 1.1, 1.4)[level], PALM[0 if (i + j) % 3 else 1], (4, 3, 2)[level], .38, rng.uniform(-.4, .4))
    return a


def cycad(level):
    """The stiff old-world plant in the pots round the Rex. It grows from the soil at its foot."""
    rng = np.random.default_rng(66)
    a = Plant(1024, 1024)
    a.tube((0, 0, -1), (0, 0, 7), 8, 6.4, HUSK, (10, 8, 6)[level])
    a.ball((0, 0, 7.5), (6.4, 6.4, 4), HUSK)
    count = (30, 21, 14)[level]
    for i in range(count):
        q = (i + .5) / count
        frond(a, rng, (0, 0, 8 - 3 * q), i * 2.399963 + rng.uniform(-.1, .1), 1.30 - 1.0 * q, .55 + .95 * q, (31 + 17 * q ** .6) * rng.uniform(.9, 1.06), 14.5 * (1, 1.1, 1.3)[level], PALM[0 if q < .7 else 1], (4, 3, 2)[level], .16, rng.uniform(-.2, .2))
    return a


def blooms(level):
    """Half a barrel of flowers. The blossom takes its colour from where it stands."""
    rng = np.random.default_rng(14)
    a = Plant(1024, 1024)
    sides = (18, 12, 8)[level]
    lathe(a, [(0, 6.7), (4.4, 7.8), (9, 8.1), (9.2, 7.3), (8.2, 7.2)] if level < 2 else [(0, 6.8), (9, 8.1)], STAVES, sides, cap=(8.3, 7.3, SOIL))
    for z, r in ((1.5, 7.3), (6.6, 8.15)) if level < 2 else ():
        lathe(a, [(z, r), (z + 1.1, r + .2)], IRONS, sides)
    core = [(0, 0, 9.2, 5.4), (3.4, 2.2, 8.8, 4), (-3.2, 2.6, 8.8, 4), (.4, -3.8, 8.8, 4)]
    crown(a, rng, core, (0, 0, 5), BUSH, THICK, (5.2, 6.8, 9)[level], (2.2, 1.7, 1.3)[level], stand=.3, bottom=9)
    n = (21, 14, 8)[level]
    for i, d in enumerate(spiral(n * 2, rng)[:n]):
        d = unit(d + rng.normal(0, .06, 3) + [0, 0, .10])
        at = np.array([0, 0, 8.6]) + d * [8.3, 8.3, 7.0] * rng.uniform(.96, 1.08)
        face = unit(d + [0, 0, .45] + rng.normal(0, .15, 3))
        r = unit(np.cross(face, [np.cos(i), np.sin(i), .2]))
        a.card(at, r, np.cross(face, r), *(2 * [(3.9, 4.7, 6.6)[level] * rng.uniform(.85, 1.15)]), unit(face + [0, 0, .3]), BLOSSOM, i % 2 == 0, splay=.25)
    return a


# --------------------------------------------------------------- painting

def prop_sheet():
    rng = np.random.default_rng(1)
    s = np.zeros((512, 1024, 4))
    base = (58, 80, 37)
    for i, (light, want) in enumerate([(1.16, (60, 84, 38)), (.92, (45, 64, 29)), (.62, (30, 44, 21))]):
        paste(s, 256 * i, 0, match(cluster(rng, 256, base, MAPLE, 25, 120, light, .95), want))
    paste(s, 768, 0, match(thicket(rng, 256, base, MAPLE, 26, 260, .5, .95), (29, 42, 20)))
    green = (66, 112, 66)
    for i, (light, want) in enumerate([(1.1, (76, 124, 72)), (.85, (54, 92, 56))]):
        paste(s, 256 * i, 256, match(cluster(rng, 256, green, OVATE, 27, 120, light, 1.05), want))
    paste(s, CLIP[0], CLIP[1], match(thicket(rng, 256, green, OVATE, 25, 330, .6, 1.05), (31, 54, 33))[:128, :128])
    paste(s, NEEDLES[0], NEEDLES[1], needles(rng, 128, (13, 29, 27)))
    paste(s, BARK[0], BARK[1], bark(rng, 256)[:, :128])
    for cell, want in zip(BOUGH, [(30, 60, 53), (19, 39, 36)]):
        paste(s, cell[0], cell[1], match(bough(rng), want))
    return s


def yard_sheet():
    rng = np.random.default_rng(2)
    s = np.zeros((1024, 1024, 4))
    for i in range(2):  # grass
        t = Tile(256, 256, (60, 84, 44))
        for j in range(64):
            front = j / 63
            x = rng.normal(0, 17)
            t.blade(128 + x, 256, rng.uniform(110, 244) * (.72 + .28 * front), np.clip(x * .011 + rng.normal(0, .20), -.62, .62), rng.uniform(5, 9.5), np.array([16, 30, 15]) * (.8 + .4 * front), np.array(tones(rng, (124, 150, 84))) * (.72 + .36 * front), rng.uniform(.4, 1))
        paste(s, 256 * i, 0, match(t.done(), (60, 80, 43)))
    t = Tile(256, 256, (76, 84, 52))  # broad weeds
    for j in range(34):
        front, side = j / 33, rng.uniform(-1, 1)
        long = rng.uniform(70, 125) * (1.05 - .4 * abs(side))
        x, turn = 128 + side * 74, -side * 1.15 + rng.uniform(-.2, .2)
        t.leaf(x, 256 - long * .55 * np.cos(turn), long * .62, turn, tones(rng, (92, 104, 62)) * (.55 + .6 * front), LANCE, rng.uniform(.9, 1.35))
    paste(s, 512, 0, match(t.done(), (74, 82, 52)))
    t = Tile(256, 256, (100, 96, 66))  # tall seed heads
    for j in range(20):
        lean, long, x = rng.normal(0, .17), rng.uniform(120, 236), 128 + rng.normal(0, 26)
        t.blade(x, 256, long, lean, 4.6, (62, 66, 42), (142, 132, 88), .7)
        for q in np.linspace(.62, 1.02, 13):
            y = 256 - long * (q - .18 * abs(lean) * q * q)
            cx = x + lean * long * (q * .3 + q * q * .7)
            t.leaf(cx + rng.uniform(-4, 4), y, 10 * (1.25 - q * .55), rng.uniform(-.9, .9) - lean, tones(rng, (164, 146, 98)), LANCE, 1.5, shade=False)
    for j in range(18):
        x = rng.normal(0, 16)
        t.blade(128 + x, 256, rng.uniform(60, 130), np.clip(x * .016 + rng.normal(0, .3), -.8, .8), 7, (34, 42, 24), (112, 116, 72))
    paste(s, 768, 0, match(t.done(), (96, 92, 64)))
    for i in range(2):  # fern fronds, root on the left
        t = Tile(384, 128, (62, 96, 62))
        for j in range(27):
            q = .05 + .94 * j / 26
            for e in (-1, 1):
                long = 60 * np.sin(np.pi * min(1, q * .82 + .20)) ** .75 * (1.03 - .30 * q)
                x, lean = q * 372, .32 + .45 * q
                pts = 9
                w = 11.5 * (1.05 - .5 * q)
                top, under = [], []
                for z in np.linspace(0, 1, pts):
                    cx, cy = x + long * z * lean + 5 * z * z, 64 + e * long * z * (1 - .10 * z)
                    half = w * (1 - z ** 2.2) * (.74 + .26 * (int(z * 8) % 2))
                    top.append((cx - half * .5, cy))
                    under.append((cx + half * .5, cy))
                tone = tones(rng, (78, 122, 76), .12, .06) * (.86 + .22 * q) * (1.06 if e < 0 else .92)
                t.shape(top + under[::-1], tone)
                t.shape([(x - .5, 64), (x + .8, 64), top[-1]], tone * 1.3, 170)
        t.shape([(0, 61.6), (0, 66.4), (380, 64.4), (380, 63.6)], (104, 126, 74))
        paste(s, 0, 256 + 128 * i, match(t.done(), (72, 110, 72)))
    for cell, tone in zip(FALLEN, [(206, 120, 48), (226, 164, 62), (170, 84, 42), (196, 140, 86), (190, 66, 40), (222, 142, 52), (158, 140, 66)]):
        t = Tile(128, 128, tone)
        t.shape([(62.5, 90), (65.5, 90), (69, 123), (66.5, 124)], np.array(tone) * .62)
        t.leaf(64, 66, 60, rng.uniform(-.1, .1), np.array(tone) * .94, MAPLE, 1., shade=False)
        for a in (-1.02, -.48, .48, 1.02):  # veins
            r = 30 if abs(a) > .8 else 38
            t.shape([(63.4, 76), (64.6, 76), (64 + np.sin(a) * r, 76 - np.cos(a) * r)], np.array(tone) * .66, 200, solid=False)
        for j in range(12):
            x, y, r = rng.uniform(30, 98), rng.uniform(26, 90), rng.uniform(1, 3.4)
            t.shape([(x + r * np.cos(b), y + r * np.sin(b)) for b in np.arange(6)], np.array(tone) * .55, 120, solid=False)
        paste(s, cell[0], cell[1], t.done())
    t = Tile(128, 128, (70, 98, 54), wrap=True)
    paste(s, STEM[0], STEM[1], t.done())
    for cell, petal, eye, n in [(DAISY, (238, 232, 240), (232, 176, 58), 15), (GOLD, (240, 190, 62), (150, 88, 36), 11)]:
        t = Tile(128, 128, petal)
        for ring, (long, k) in enumerate([(59, .80), (54, 1.)]):
            for j in range(n):
                a = (j + ring * .5) * TAU / n + rng.uniform(-.07, .07)
                d, e = np.array([np.cos(a), np.sin(a)]), np.array([-np.sin(a), np.cos(a)])
                line = [(12, 2.5), (30, 6.6), (long - 8, 7.4), (long, 3.2)]
                pts = [64 + d * r + e * w for r, w in line] + [64 + d * r - e * w for r, w in line[::-1]]
                t.shape(pts, np.array(petal) * k * rng.uniform(.92, 1.03))
                t.shape([64 + d * 14 - e * .8, 64 + d * 14 + e * .8, 64 + d * (long - 9)], np.array(petal) * k * .8, 160)
        for r, k in ((16, .72), (13, 1.), (7, 1.14)):
            t.shape([(64 + r * np.cos(b), 64 + r * np.sin(b) - (1.5 if r < 16 else 0)) for b in np.arange(0, TAU, .3)], np.array(eye) * k)
        paste(s, cell[0], cell[1], t.done())
    leaf = SHRUB_TONE
    for i, (light, k) in enumerate([(1.14, 1.22), (.9, .92), (.62, .62)]):
        paste(s, 256 * i, 512, match(cluster(rng, 256, leaf, OVATE, 28, 112, light, 1.1), np.array(leaf) * k))
    paste(s, 768, 512, match(thicket(rng, 256, leaf, OVATE, 26, 320, .55, 1.1), np.array(leaf) * .56))
    potted(s)
    return s


def potted(s):
    """The bottom row."""
    rng = np.random.default_rng(93)
    for i, (green, tip, want) in enumerate([((58, 112, 62), (128, 160, 74), (64, 112, 62)), ((44, 84, 52), (122, 128, 62), (46, 82, 50))]):
        t = Tile(512, 128, (46, 84, 50))
        for layer in range(2):  # the far row of leaflets shows darker through the near one
            for j in range(43):
                q = .055 + .93 * (j + .5 * layer) / 43
                for e in (-1, 1):
                    long = (45, 62)[layer] * np.sin(np.pi * min(1, .16 + q * .72)) ** .62 * (1 - .62 * q ** 4) * rng.uniform(.90, 1.04)
                    lean = .42 + .75 * q + rng.uniform(-.07, .07)
                    x, y = q * 478, 64 + e * 1.2
                    z = np.linspace(0, 1, 8)
                    cx, cy = x + long * z * lean + 9 * z ** 2.4, y + e * long * z * (1 - .13 * z * lean)
                    w = (4.4 - 1.2 * q) * (1 - z ** 2.6) + .25
                    tone = tones(rng, green, .13, .06) * (.70 + .34 * layer)
                    for a in range(7):
                        hue = tone * (1 - z[a] ** 1.6) + np.array(tip) * (.72 + .30 * layer) * z[a] ** 1.6
                        t.shape([(cx[a] - w[a], cy[a]), (cx[a], cy[a] - e * .3), (cx[a + 1], cy[a + 1]), (cx[a + 1] - w[a + 1], cy[a + 1])], hue * 1.10)
                        t.shape([(cx[a], cy[a]), (cx[a] + w[a] * .75, cy[a]), (cx[a + 1] + w[a + 1] * .75, cy[a + 1]), (cx[a + 1], cy[a + 1])], hue * .84)
        t.shape([(0, 59.5), (0, 68.5), (300, 65.6), (486, 64.4), (486, 63.6), (300, 62.4)], (134, 146, 84))
        t.shape([(0, 61.5), (0, 64), (400, 63.6), (400, 63)], (172, 176, 112), 200)
        paste(s, 0, 768 + 128 * i, match(t.done(), want))
    t = Tile(128, 256, (112, 86, 68), wrap=True)  # ringed trunk
    for j in range(17):
        y, x = j * 256 / 17 + rng.uniform(-2, 2), np.linspace(0, 128, 13)
        wob = 2.4 * np.sin(x / 128 * TAU + j) + 1.6 * np.sin(x / 128 * 2 * TAU + j * 2.3)
        band = lambda up, low: [(a, y + b + up) for a, b in zip(x, wob)] + [(a, y + b + low) for a, b in zip(x[::-1], wob[::-1])]
        t.shape(band(0, 4.2), np.array((62, 45, 36)))
        t.shape(band(4.2, 8), np.array((146, 116, 90)) * rng.uniform(.9, 1.08))
    for j in range(230):
        x, y, long = rng.random() * 128, rng.random() * 256, rng.uniform(4, 13)
        t.shape([(x, y), (x + rng.uniform(.6, 1.6), y), (x + rng.uniform(-1, 1), y + long)], np.array((92, 70, 54)) * rng.uniform(.55, 1.45), 150)
    paste(s, TRUNK[0], TRUNK[1], t.done())
    t = Tile(128, 256, (112, 74, 46), wrap=True)  # barrel staves
    for j in range(6):
        x = j * 128 / 6
        t.shape([(x, 0), (x + 21.3, 0), (x + 21.3, 256), (x, 256)], np.array((126, 84, 52)) * rng.uniform(.80, 1.16))
        for _ in range(16):
            u, y, long = x + rng.uniform(2, 19), rng.uniform(0, 200), rng.uniform(30, 90)
            t.shape([(u, y), (u + 1.1, y + long * .5), (u + rng.uniform(-.8, .8), y + long)], np.array((74, 48, 32)), 130)
        t.shape([(x, 0), (x + 1.5, 0), (x + 1.5, 256), (x, 256)], (40, 27, 22))
        t.shape([(x + 1.5, 0), (x + 2.7, 0), (x + 2.7, 256), (x + 1.5, 256)], (166, 118, 78), 170)
    paste(s, STAVES[0], STAVES[1], t.done())
    t = Tile(64, 128, (190, 104, 74), wrap=True)  # clay, paler where salts have dried
    for j in range(60):
        x, y, r = rng.random() * 64, rng.random() * 128, rng.uniform(2, 11)
        t.shape([(x + r * 1.7 * np.cos(b), y + r * .7 * np.sin(b)) for b in np.arange(0, TAU, .6)], np.array((196, 112, 80)) * rng.uniform(.84, 1.14) + (4 if j % 3 else 14), 70)
    paste(s, CLAY[0], CLAY[1], t.done())
    for cell, base, chips in ((SOIL, (52, 38, 31), 420), (HUSK, (104, 76, 50), 260)):
        t = Tile(64, 128, base, wrap=True)
        for j in range(chips):
            x, y, r, b = rng.random() * 64, rng.random() * 128, rng.uniform(1, 3.4), rng.random() * TAU
            t.shape([(x + r * np.cos(b + c), y + r * (1.7 if cell is HUSK else 1) * np.sin(b + c)) for c in (0, 1.9, 4)], np.array(base) * rng.uniform(.5, 1.7), 200)
        paste(s, cell[0], cell[1], t.done())
    t = Tile(64, 128, (74, 74, 82), wrap=True)
    for j in range(40):
        x, y = rng.random() * 64, rng.random() * 128
        t.shape([(x, y), (x + 9, y + 1), (x + 5, y + 4)], np.array((92, 84, 84)) * rng.uniform(.7, 1.3), 90)
    paste(s, IRONS[0], IRONS[1], t.done())
    t = Tile(128, 128, (176, 156, 168))  # a head of blossom, almost white: it is tinted
    heads = [(64, 64, 23), (34, 40, 20), (92, 38, 20), (30, 82, 19), (95, 84, 20), (62, 100, 18), (63, 28, 17)]
    for x, y, r in heads:
        t.shape([(x + r * .9 * np.cos(b), y + r * .9 * np.sin(b) + 3) for b in np.arange(0, TAU, .5)], (92, 70, 82))
    for x, y, r in heads:
        t0 = rng.random() * TAU
        for ring, (k, light) in enumerate(((1., .82), (.72, 1.))):
            for j in range(6):
                b = t0 + ring * .52 + j * TAU / 6
                cx, cy = x + np.cos(b) * r * k * .56, y + np.sin(b) * r * k * .56
                pts = [(cx + r * k * (.56 * np.cos(c) * np.cos(b) - .42 * np.sin(c) * np.sin(b)), cy + r * k * (.56 * np.cos(c) * np.sin(b) + .42 * np.sin(c) * np.cos(b))) for c in np.arange(0, TAU, .55)]
                t.shape(pts, np.array((186, 168, 178)) * light * rng.uniform(.90, 1.04))
                t.shape([(x, y), (cx - 1, cy), (cx + 1, cy)], np.array((150, 116, 134)) * light, 150)
        t.shape([(x + r * .20 * np.cos(b), y + r * .20 * np.sin(b)) for b in np.arange(0, TAU, .7)], (206, 160, 84))
    paste(s, BLOSSOM[0], BLOSSOM[1], t.done())
    for cell, glow in zip(BULB, [(255, 180, 94), (255, 111, 145), (89, 230, 212)]):
        t = Tile(128, 40, glow, wrap=True)
        for j in range(4):
            t.shape([(j * 32 + 16 + 11 * np.cos(b), 20 + 15 * np.sin(b)) for b in np.arange(0, TAU, .5)], np.minimum(255, np.array(glow) * 1.12 + 26))
        paste(s, cell[0], cell[1], t.done())


# ---------------------------------------------------------------- packing

def level(plant, size):
    p, n, uv = np.array(plant.p), unit(plant.n), np.array(plant.uv)
    rows = np.zeros(len(p), dtype=[('p', '<i2', 3), ('n', 'i1', 2), ('uv', '<u2', 2)])
    rows['p'] = (p / size).round().clip(-32767, 32767)
    fold = n[:, :2] / np.maximum(np.abs(n).sum(axis=1, keepdims=True), 1e-6)
    under = n[:, 2] < 0
    turned = (1 - np.abs(fold[:, ::-1])) * np.where(fold >= 0, 1, -1)
    fold[under] = turned[under]
    rows['n'] = (fold * 127).round()
    rows['uv'] = (uv.clip(0, 1) * 65535).round()
    data, order = np.unique(rows.view(np.dtype((np.void, rows.dtype.itemsize))), return_inverse=True)
    order = order.reshape(-1)
    first = np.full(len(data), len(order))
    np.minimum.at(first, order, np.arange(len(order)))
    place = np.argsort(first)
    where = np.empty(len(data), int)
    where[place] = np.arange(len(data))
    return [b64(data[place].tobytes()), b64(where[order].astype('<u2').tobytes()), len(order)]


def same(levels):
    """Fewer, wider leaves do not reach quite as far. Stretch the tips of the
    lighter versions to the outline of the first, and leave the middle alone."""
    near = np.array(levels[0].p)
    lo, hi = near.min(axis=0), near.max(axis=0)
    for q in levels[1:]:
        p = np.array(q.p)
        for end, to in ((p.min(axis=0), lo), (p.max(axis=0), hi)):
            for k in range(3):
                keep = to[k] * .45
                far = p[:, k] < keep if to[k] < 0 else p[:, k] > keep
                if abs(to[k]) > 5 and abs(end[k]) > abs(keep):
                    p[far, k] = keep + (p[far, k] - keep) * (to[k] - keep) / (end[k] - keep)
        q.p = list(p)
    return levels


def model(levels, leafy):
    p = np.array(levels[0].p)
    size = float(max(np.abs(np.array(q.p)).max() for q in levels)) / 32000
    side = lambda v: [round(float(x), 1) for x in v]
    return dict(unit=round(size, 8), lo=side(p.min(axis=0)), hi=side(p.max(axis=0)), lod=[level(q, size) for q in levels], leafy=leafy)


def swap(path, sheet, quality, made):
    lines = path.read_text().split('\n')
    leaf = 'leaf:' + json.dumps(picture(sheet, quality)) + ','
    at = next((i for i, l in enumerate(lines) if l.startswith('leaf:')), None)
    if at is None:
        lines.insert(next(i for i, l in enumerate(lines) if l.startswith('kit:')) + 1, leaf)
    else:
        lines[at] = leaf
    for name, m in made.items():
        i = next((i for i, l in enumerate(lines) if l.startswith(f'"{name}":')), None)
        if i is None:  # a new model goes in at the end
            i = next(i for i, l in enumerate(lines) if l.startswith('}}'))
            lines[i - 1] = lines[i - 1].rstrip(',') + ','
            lines.insert(i, f'"{name}":')
        lines[i] = json.dumps(name) + ':' + json.dumps(m, separators=(',', ':')) + (',' if lines[i].endswith(',') else '')
        print(f'{name:7}', 'faces', [l[2] // 3 for l in m['lod']], 'lo', m['lo'], 'hi', m['hi'], 'KB', sum(len(l[0]) + len(l[1]) for l in m['lod']) >> 10)
    lines[1] = re.sub(r'( Plants by tools/build92-plants\.py\.)*$', ' Plants by tools/build92-plants.py.', lines[1], count=1)
    path.write_text('\n'.join(lines))
    print(path.name, 'sheet KB', len(leaf) >> 10, 'file KB', path.stat().st_size >> 10)


SHRUB = [(0, 0, 7, 12.5), (9.5, 3.5, 6, 9.5), (-9, 5.5, 6, 9.5), (2, -10, 6, 9.5), (-8, -7.5, 5.5, 8.5), (8.5, -7.5, 5, 8), (1.5, 10.5, 5.5, 8.5), (.5, .5, 13, 8.5)]
SHRUB_TONE = (38, 60, 31)

if __name__ == '__main__':
    props, yard = prop_sheet(), yard_sheet()
    if len(sys.argv) > 2:  # look at the pictures on their own
        for name, sheet in (('prop', props), ('yard', yard)):
            Image.fromarray(sheet.round().astype(np.uint8), 'RGBA').save(Path(sys.argv[2]) / f'{name}-leaf.png')
    swap(DIST / 'prop-models.js', props, 90, {'fir': model([fir(i) for i in range(3)], 3), 'hedge': model([hedge(i) for i in range(3)], 2), 'maple': model([maple(i) for i in range(3)], 3)})
    swap(DIST / 'yard-models.js', yard, 80, {'shrub': model([shrub(i) for i in range(3)], 2), **{f.__name__: model([f()], 1) for f in (turf, meadow, fern, leaves, weeds)},
         **{name: model(same([f(i) for i in range(3)]), 4) for name, f in (('palmpot', palmpot), ('landmark-palm', palm), ('cycad', cycad), ('blooms', blooms))}})
