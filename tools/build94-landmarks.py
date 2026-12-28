"""Build 94 airport landmarks, as plain faceted shapes for shadows and Canvas.

python3 tools/build94-landmarks.py dist/landmark-meshes.js

Each one is drawn here in game units and follows the finer model of the same
thing from tools/build94-airport.py, so the shadow fits the picture.
"""
import json
import re
import sys
from math import cos, pi, sin, tau
from pathlib import Path


def sub(a, b): return tuple(p - q for p, q in zip(a, b))
def add(a, b, k=1.): return tuple(p + q * k for p, q in zip(a, b))
def cross(a, b): return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])
def unit(a):
    k = sum(v * v for v in a) ** .5
    return tuple(v / k for v in a)


class Kit:
    def __init__(self, size):
        self.k, self.v, self.p, self.f, self.at = 1000 / size, [], [], [], {}

    def panel(self, points, c):
        ids = []
        for q in points:
            q = tuple(round(v * self.k) for v in q)
            if q not in self.at:
                self.at[q] = len(self.at)
                self.v += q
            if self.at[q] not in ids:
                ids.append(self.at[q])
        if len(ids) < 3:
            return
        if c not in self.p:
            self.p.append(c)
        self.f += [len(ids), self.p.index(c), *ids]

    def join(self, rows, colors, caps=True):
        """Skin between rings of points; a list gives each strip round the ring its colour."""
        for a, b in zip(rows, rows[1:]):
            for i in range(len(a)):
                c = colors if isinstance(colors, str) else colors[i % len(colors)]
                self.panel([a[i - 1], a[i], b[i], b[i - 1]], c)
        if caps:
            c = colors if isinstance(colors, str) else colors[0]
            self.panel(rows[0][::-1], c)
            self.panel(rows[-1], c)

    def bar(self, a, b, r, c, sides=4):
        d = unit(sub(b, a))
        u = unit(cross(d, (0, 0, 1) if abs(d[2]) < .9 else (1, 0, 0)))
        v = cross(d, u)
        self.join([[add(add(p, u, r * cos((i + .5) * tau / sides)), v, r * sin((i + .5) * tau / sides)) for i in range(sides)] for p in (a, b)], c)

    def drum(self, x, y, rows, c, n=12):
        self.join([[(x + r * cos(i * tau / n), y + r * sin(i * tau / n), z) for i in range(n)] for z, r in rows], c)

    def block(self, x, y, z, a, b, h, c):
        self.join([[(x + i * a / 2, y + j * b / 2, z + e) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for e in (0, h)], c)

    def done(self):
        return dict(v=self.v, p=self.p, f=self.f)


white, cream, stripe, red, metal, wing, dark = 'e6e2d8', 'd8d2c4', 'd9622c', 'a5322c', '8b919d', 'b4b9c2', '2a2c36'
warm, lamp, sea, stone, amber = '+ffd98f', '+ff4a35', '+8fdcd0', 'b9b3a6', 'e8b52e'


def airliner():
    k = Kit(600)
    n = 12
    rings = []
    for x, r, z in ((-300, 3, 95), (-250, 15, 89), (-200, 23, 80), (-150, 29, 72), (-100, 34, 67), (100, 34, 67), (225, 32, 67), (262, 25, 65), (285, 14, 62), (300, 3, 60)):
        rings.append([(x, r * cos((i + .5) * tau / n), z + r * sin((i + .5) * tau / n)) for i in range(n)])
    # Strip i lies between corner i-1 and corner i: 0 and 6 are the two sides.
    k.join(rings, [stripe, stripe, white, white, white, stripe, stripe, stripe, metal, metal, metal, stripe])
    for d in (-1, 1):
        for i in range(9):
            x = -150 + i * 41
            k.panel([(x, d * 34.6, 74), (x + 30, d * 34.6, 74), (x + 30, d * 34.2, 79), (x, d * 34.2, 79)], warm)
        k.panel([(258, d * 22, 78), (274, d * 15, 73), (270, d * 9, 81), (256, d * 14, 86)], dark)
        # wing: leading and trailing edge from root to tip
        up = [(104, 30, 50), (42, 124, 58), (-20, 233, 61), (-53, 233, 61), (-29, 124, 58), (-22, 30, 50)]
        lo = [(x, y, z - (9, 6, 2, 2, 6, 9)[i]) for i, (x, y, z) in enumerate(up)]
        up, lo = [[(x, d * y, z) for x, y, z in q] for q in (up, lo)]
        for q, c, flip in ((up, wing, 0), (lo, metal, 1)):
            for part in ((0, 1, 4, 5), (1, 2, 3, 4)):
                pts = [q[i] for i in part]
                k.panel(pts if (d > 0) != bool(flip) else pts[::-1], c)
        for i in range(5):
            k.panel([up[i], up[i + 1], lo[i + 1], lo[i]], wing)
        k.block(-37, d * 232, 61, 26, 3, 3, lamp if d < 0 else '+59e6a0')
        # engine
        m = 10
        ringed = [[(x, d * 92 + r * cos(i * tau / m), 33 + r * sin(i * tau / m)) for i in range(m)] for x, r in ((38, 10), (52, 14), (92, 17), (104, 15))]
        k.join(ringed, cream)
        k.panel([(104.6, d * 92 + 12 * cos(i * tau / m), 33 + 12 * sin(i * tau / m)) for i in range(m)], dark)
        k.block(66, d * 92, 48, 50, 4, 8, wing)
        # tailplane
        q = [(-222, d * 12, 92), (-262, d * 104, 97), (-288, d * 104, 97), (-274, d * 12, 92)]
        k.panel(q, wing)
        k.panel([(x, y, z - 3) for x, y, z in q][::-1], metal)
        for a, b in zip(q, q[1:]):
            k.panel([a, b, add(b, (0, 0, -3)), add(a, (0, 0, -3))], wing)
        # main wheels
        k.bar((0, d * 60, 50), (0, d * 60, 10), 3, metal)
        for x in (-12, 12):
            k.bar((x, d * 60 - 9, 9), (x, d * 60 + 9, 9), 9, dark, 8)
    fin = [(-168, 100), (-262, 196), (-298, 196), (-284, 96)]
    for d in (-1, 1):
        q = [(x, d * 2.5, z) for x, z in fin]
        k.panel(q if d < 0 else q[::-1], red)
    for (a, b), (c, e) in zip(fin, fin[1:]):
        k.panel([(a, -2.5, b), (a, 2.5, b), (c, 2.5, e), (c, -2.5, e)], red)
    k.bar((230, 0, 40), (230, 0, 8), 2.5, metal)
    k.bar((230, -7, 8), (230, 7, 8), 8, dark, 8)
    k.block(0, 0, 100, 8, 5, 4, lamp)
    k.block(20, 0, 30, 8, 5, 3, lamp)
    return k.done()


def tower():
    k = Kit(760)
    ring = lambda z, r, turn=.5, n=8: [(r * cos((i + turn) * tau / n), r * sin((i + turn) * tau / n), z) for i in range(n)]
    k.join([ring(0, 74), ring(230, 62), ring(472, 55)], [stone, 'aca698'], False)
    k.panel(ring(0, 74)[::-1], stone)
    for i in range(4):
        a = i * tau / 4 + .0
        for j, z in enumerate((60, 190, 320, 430)):
            r = (74 - 12 * z / 230 if z < 230 else 62 - 7 * (z - 230) / 242) * cos(pi / 8) + 1.2
            u, v = (cos(a), sin(a)), (-sin(a), cos(a))
            k.panel([(u[0] * r + v[0] * s, u[1] * r + v[1] * s, z + h) for s, h in ((-7, 0), (7, 0), (7, 34), (-7, 34))], warm if (i + j) % 3 else dark)
    k.join([ring(472, 55), ring(548, 118), ring(560, 124)], stone, False)
    k.panel(ring(560, 124), 'aca698')
    k.join([ring(560, 100), ring(572, 101)], dark, False)
    k.join([ring(572, 101), ring(630, 115)], [sea, '+6fbcb8'], False)
    k.join([ring(630, 118), ring(648, 122)], stone, False)
    k.panel(ring(630, 118)[::-1], stone)
    k.panel(ring(648, 122), 'aca698')
    for r, z in ((122, 576), (116, 664)):
        q = ring(z, r)
        for i in range(8):
            k.bar(q[i - 1], q[i], 1.6, white, 3)
            k.bar(q[i], (q[i][0], q[i][1], z - 16), 1.4, white, 3)
    k.bar((0, 0, 648), (0, 0, 690), 7, metal, 6)
    k.block(0, 0, 690, 14, 88, 16, 'd9622c')
    for x, y, z in ((70, 50, 756), (-70, -52, 744), (-60, 62, 736)):
        k.bar((x, y, 648), (x, y, z), 1.8, white, 3)
        k.block(x, y, z, 5, 5, 4, lamp)
    return k.done()


def lattice(k, foot, head, top, steps, r, colors):
    q = ((-1, -1), (1, -1), (1, 1), (-1, 1))
    at = lambda i, z: (q[i % 4][0] * (foot + (head - foot) * z / top), q[i % 4][1] * (foot + (head - foot) * z / top), z)
    for i in range(4):
        k.bar(at(i, 0), at(i, top), r, colors[0])
        for s in range(steps):
            z, w = top * s / steps, top * (s + 1) / steps
            k.bar(at(i, z), at(i + 1, w), r * .5, colors[1 + s % 2], 3)
            k.bar(at(i, w), at(i + 1, w), r * .55, colors[1 + s % 2], 3)


def radar():
    k = Kit(330)
    lattice(k, 34, 21, 190, 5, 2.6, ('d9692c', 'd9692c', white))
    k.block(0, 0, 190, 66, 66, 5, dark)
    k.drum(0, 0, [(195, 15), (211, 12)], metal)
    k.block(-10, 0, 211, 24, 20, 23, metal)
    cols = 8
    at = lambda i, z: (34 - 30 * cos((i / cols - .5) * 1.5), 74 * sin((i / cols - .5) * 1.9), z + 5 * sin(i / cols * pi))
    for i in range(cols):
        a, b, c, d = at(i, 212), at(i + 1, 212), at(i + 1, 272), at(i, 272)
        k.panel([a, b, c, d], 'cf5b43')
        k.panel([add(q, (-1.5, 0, 0)) for q in (d, c, b, a)], '8c3a30')
    k.bar((10, 0, 218), (44, 0, 232), 1.6, metal, 3)
    k.block(46, 0, 228, 8, 14, 9, dark)
    k.block(0, 0, 279, 5, 5, 8, lamp)
    return k.done()


def fueltank():
    k = Kit(200)
    k.drum(0, 0, [(0, 88), (5, 88)], stone, 20)
    k.drum(0, 0, [(5, 80), (39, 80)], cream, 20)
    k.drum(0, 0, [(39, 80.6), (53, 80.6)], stripe, 20)
    k.drum(0, 0, [(53, 80), (104, 80)], cream, 20)
    k.drum(0, 0, [(104, 82), (113, 6)], 'c9c4b8', 20)
    p = [(79 * cos(i * tau / 16), 79 * sin(i * tau / 16)) for i in range(16)]
    for i in range(16):
        k.bar((*p[i - 1], 116), (*p[i], 116), .8, amber, 3)
        k.bar((*p[i], 104), (*p[i], 116), .7, amber, 3)
    for i in range(13):
        a, z = -.5 + i * .17, 8 + i * 7.6
        k.block(86 * cos(a), 86 * sin(a), z, 11, 11, 1.4, metal)
    for i in range(3):
        k.bar((-60 - 6 * i, -60 + 14 * i, 12), (-98, -60 + 14 * i, 12), 3, red)
    k.block(0, 0, 113, 6, 6, 7, dark)
    k.block(0, 0, 120, 5, 5, 4, lamp)
    return k.done()


def mast():
    k = Kit(480)
    lattice(k, 20, 6, 440, 11, 2, (metal, red, white))
    for z, r, t in ((250, 11, 0), (330, 9, 2), (400, 7, 4)):
        k.drum(13 * cos(t), 13 * sin(t), [(z - 9, r), (z + 9, r)], cream, 8)
    k.bar((0, 0, 440), (0, 0, 474), 1.4, white, 3)
    k.block(0, 0, 474, 5, 5, 5, lamp)
    return k.done()


if __name__ == '__main__':
    path = Path(sys.argv[1])
    marker = '\n};})(globalThis);'
    text = path.read_text(encoding='utf-8')
    head = text[:text.rindex(marker)]
    made = dict(airliner=airliner(), tower=tower(), radar=radar(), fueltank=fueltank(), mast=mast())
    for key, m in made.items():
        head = re.sub(r',\n"' + key + r'":\{[^\n]*\}', '', head)
        n, i = 0, 0
        while i < len(m['f']):
            i, n = i + 2 + m['f'][i], n + 1
        print(key, n, 'faces', len(json.dumps(m, separators=(',', ':'))) // 1024, 'KB')
    path.write_text(head + ',\n' + ',\n'.join(json.dumps(k) + ':' + json.dumps(m, separators=(',', ':')) for k, m in made.items()) + marker + '\n', encoding='utf-8')
