"""Build 96: the Bone Run at Fossil Falls, as real bones.

python3 tools/build96-bones.py WORK_DIR dist/landmark-meshes.js
python3 tools/build54-pack.py WORK_DIR dist/landmark-models.js LCRLandmarkModels landmark-rex landmark-ribs landmark-ribfoot landmark-vertebra landmark-skull

Four pieces, in game units: a pair of ribs, the lit stone they stand in, one
bone of the back, and the skull at the head of it. dist/props.js sets out five
pairs and twenty back bones along the same line as JOINT here. The skull is the one from build77-stunts.py that used to appear only
when the run came down. The same curves, with fewer corners, replace the plain
`ribcage` shape used for shadows, for the fall, and without WebGL.
"""
import json
import sys
from pathlib import Path

import numpy as np

work, plain = Path(sys.argv[1]), Path(sys.argv[2])
work.mkdir(parents=True, exist_ok=True)
text = (plain.parent / 'stunts.js').read_text()
HIDDEN = json.JSONDecoder().raw_decode(text[text.index('\nskull:') + 7:])[0]

# From below the ground up to the backbone: x (along the road), y (across it),
# height, and the two half-widths of the bone there.
PATH = np.array([
    (0, 384, -30, 25, 19), (0, 379, 0, 26, 20), (0, 365, 62, 24, 17), (2, 334, 134, 23, 15.5), (7, 280, 202, 22, 14.5),
    (13, 208, 251, 20, 13.5), (20, 130, 279, 17, 12), (26, 66, 290, 13.5, 11), (30, 30, 289, 13, 12.5), (31, 12, 286, 9, 9)], float)
STEP, FIRST, LAST = 109 / 3, -8, 11
# The neck dips to the skull at one end, and the tail falls away at the other.
JOINT = lambda i: (31 + STEP * i, 286 - 13 * (i / 6) ** 2 - (11 * max(0, -6 - i) ** 1.6 + 4.2 * max(0, i - 6) ** 1.6), 1 - .10 * max(0, i - 6) - .05 * max(0, -6 - i))
SKULL, SIZE, NOD = (-320, 0, 232), 1.45, .24


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def spline(points, n):
    """Catmull-Rom through every point."""
    p = np.vstack([2 * points[0] - points[1], points, 2 * points[-1] - points[-2]])
    out = []
    for t in np.linspace(0, len(points) - 1, n):
        i = min(int(t), len(points) - 2)
        u, (a, b, c, d) = t - i, p[i:i + 4]
        out.append(.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u ** 2 + (3 * b - a - 3 * c + d) * u ** 3))
    return np.array(out)


def noise(seed, *shape):
    """Smooth noise from -1 to 1 that joins up along the second axis."""
    r = np.random.default_rng(seed)
    out = np.zeros(shape)
    h, w = shape
    for k in range(1, 6):
        gw, gh = 2 ** k, max(2, round(2 ** k * h / w))
        g = r.uniform(-1, 1, (gh + 1, gw))
        y, x = np.linspace(0, gh, h, endpoint=False), np.linspace(0, gw, w, endpoint=False)
        i, j = y.astype(int), x.astype(int)
        fy, fx = (y - i)[:, None], (x - j)[None]
        fy, fx = fy * fy * (3 - 2 * fy), fx * fx * (3 - 2 * fx)
        a, b = g[i][:, j], g[i][:, (j + 1) % gw]
        c, d = g[i + 1][:, j], g[i + 1][:, (j + 1) % gw]
        out += ((a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy) / 1.5 ** k
    return out / np.abs(out).max()


class Skin:
    """Grids of points, joined into triangles with rounded shading."""
    def __init__(self):
        self.p, self.n, self.uv = [], [], []

    def grid(self, pts, uv, turn=False):
        """pts: rows x (columns + 1) x 3, the last column meeting the first."""
        du = np.zeros_like(pts)
        du[:, 1:-1] = pts[:, 2:] - pts[:, :-2]
        du[:, 0] = du[:, -1] = pts[:, 1] - pts[:, -2]
        n = np.cross(du, np.gradient(pts, axis=0))
        n = unit(n) * (-1 if turn else 1)
        for a, b, c in (((0, 0), (0, 1), (1, 1)), ((0, 0), (1, 1), (1, 0))):
            corner = [(slice(i, len(pts) - 1 + i), slice(j, pts.shape[1] - 1 + j)) for i, j in ((a, c, b) if turn else (a, b, c))]
            tri = np.stack([pts[q] for q in corner], axis=2).reshape(-1, 3, 3)
            keep = np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1) > 1e-4
            self.p.append(tri[keep].reshape(-1, 3))
            self.n.append(np.stack([n[q] for q in corner], axis=2).reshape(-1, 3, 3)[keep].reshape(-1, 3))
            self.uv.append(np.stack([uv[q] for q in corner], axis=2).reshape(-1, 3, 2)[keep].reshape(-1, 2))

    def arrays(self):
        return [np.concatenate(q) for q in (self.p, self.n, self.uv)]


def tube(path, sides, bumps=0., seed=0, square=1.):
    """Rings along a path of x, y, z and two half-widths. The wide one lies along x."""
    mid = path[:, :3]
    ahead = unit(np.gradient(mid, axis=0))
    wide = unit(np.array([1., 0, 0]) - ahead * ahead[:, :1])
    thick = np.cross(ahead, wide)
    a = np.linspace(0, 2 * np.pi, sides + 1)
    c, s = np.cos(a), np.sin(a)
    c, s = np.sign(c) * np.abs(c) ** square, np.sign(s) * np.abs(s) ** square
    r = 1 + bumps * noise(seed, len(path), sides) if bumps else np.ones((len(path), sides))
    r = np.concatenate([r, r[:, :1]], axis=1)[..., None]
    return mid[:, None] + r * (path[:, None, 3:4] * c[None, :, None] * wide[:, None] + path[:, None, 4:5] * s[None, :, None] * thick[:, None])


def chart(rows, cols, box=(0, 0, 1, 1), at=None):
    u, v = np.linspace(0, 1, cols), np.linspace(0, 1, rows) if at is None else at
    return np.stack([np.broadcast_to(box[0] + u * (box[2] - box[0]), (rows, cols)),
                     np.broadcast_to((box[1] + v * (box[3] - box[1]))[:, None], (rows, cols))], axis=-1)


def mirrored(pts):
    return pts * (1, -1, 1)


def ribs(level):
    long, sides = ((30, 14), (20, 10), (8, 5))[level]
    s, line = Skin(), spline(PATH, long)
    line = np.vstack([line, line[-1:] * (1, 1, 1, .02, .02)])
    pts = tube(line, sides, .055 if level < 2 else 0, 4)
    uv = chart(len(line), sides + 1, (.01, .01, .99, .99))
    s.grid(pts, uv)
    s.grid(mirrored(pts), uv, True)
    return s.arrays()


def lathe(rows, sides, x, y, phase=0.):
    a = np.linspace(0, 2 * np.pi, sides + 1) + phase
    return np.array([[(x + r * np.cos(q), y + r * np.sin(q), z) for q in a] for z, r in rows])


# The footing's picture is four strips: stone, dark metal, blue light, amber light.
STONE, METAL, BLUE, AMBER = (.02, .03, .98, .47), (.02, .53, .98, .72), (.02, .78, .98, .84), (.02, .90, .98, .96)


def flat(s, rows, sides, box, x=0, y=378, tilt=None):
    """Every band of a turned shape has its own edge, so corners stay crisp."""
    for i, (a, b) in enumerate(zip(rows, rows[1:])):
        pts = lathe([a, b], sides, x, y)
        if tilt is not None:
            pts = tilt(pts)
        total = len(rows) - 1
        uv = chart(2, sides + 1, (box[0], box[1] + (box[3] - box[1]) * i / total, box[2], box[1] + (box[3] - box[1]) * (i + 1) / total))
        s.grid(pts, uv)
        s.grid(mirrored(pts), uv, True)


def foot(level):
    s, sides = Skin(), (16, 11, 6)[level]
    # Up close, from further off, and the last mostly for puddles, where the
    # thin collars cannot be made out.
    if level == 1:
        flat(s, [(-30, 47), (4, 45.5), (38, 39.5)], sides, STONE)
        flat(s, [(38, 39.5), (39, 42), (43, 42), (43.4, 39)], sides, METAL)
        flat(s, [(43, 39), (50, 39)], sides, BLUE)
        flat(s, [(49.6, 39), (50, 42), (54.5, 42), (56, 0)], sides, METAL)
    elif level:
        flat(s, [(-30, 47), (43, 40)], sides, STONE)
        flat(s, [(43, 39), (50, 39)], sides, BLUE)
        flat(s, [(50, 40), (55, 0)], sides, METAL)
    else:
        flat(s, [(-30, 47), (0, 46), (5, 45), (30, 41), (37, 39.5)], sides, STONE)
        flat(s, [(37, 39.5), (38.5, 42), (42, 42), (43, 40)], sides, METAL)
        flat(s, [(43, 40), (43.4, 38.6), (49, 38.6), (49.4, 40)], sides, BLUE)
        flat(s, [(49.4, 40), (50.5, 42), (54, 42), (56, 39), (56, 0)], sides, METAL)
    # The clamp goes round the rib a third of the way up, square to it.
    line = spline(PATH, 200)
    i = int(np.argmin(np.abs(line[:, 2] - 172)))
    mid, ahead = line[i, :3], unit(line[i + 1, :3] - line[i - 1, :3])
    wide = unit(np.array([1., 0, 0]) - ahead * ahead[0])
    thick = np.cross(ahead, wide)
    a, b = line[i, 3] + 2.2, line[i, 4] + 2.2

    def round_rib(pts):
        q = pts - (0, 378, 0)
        return mid + q[..., :1] * wide * a + q[..., 1:2] * thick * b + q[..., 2:] * ahead
    sides = (14, 9, 5)[level]
    if level < 2:
        flat(s, [(-9, .86), (-8, 1.06), (-4.5, 1.06), (-4, .99)], sides, METAL, tilt=round_rib)
    flat(s, [(-4, 1.), (4, 1.)], sides, AMBER, tilt=round_rib)
    if level < 2:
        flat(s, [(4, .99), (4.5, 1.06), (8, 1.06), (9, .86)], sides, METAL, tilt=round_rib)
    return s.arrays()


def vertebra(level):
    s, sides = Skin(), (14, 9, 6)[level]
    for i, x, z, k in ((0, 0, 0, 1),):
        # A spool, waisted in the middle and flared where it meets the next one.
        drum = [(-17.4, 5), (-17, 12), (-13, 15.5), (-6, 12.6), (2, 12), (9, 13), (14, 15.5), (17, 12), (17.4, 5)]
        drum = drum if level == 0 else drum[1::2] + drum[-2:-1] if level == 1 else [drum[1], drum[4], drum[7]]
        a = np.linspace(0, 2 * np.pi, sides + 1)
        pts = np.array([[(x + u * k, -r * k * np.sin(q), z + r * k * np.cos(q)) for q in a] for u, r in drum])
        s.grid(pts, chart(len(drum), sides + 1, (.02, .04, .48, .46)), True)
        # The fin on its back leans towards the tail, and is taller mid-body.
        tall = (52 - 1.1 * abs(i) ** 1.35) * k
        fin = [(2, 8, 11, 6), (0, 16, 10.5, 4.2), (-3, 16 + tall * .45, 9.5, 3.2), (-9, 16 + tall * .8, 9.5, 3.6), (-13, 16 + tall, 7, 3.6), (-14, 18 + tall, .3, .2)]
        fin = fin if level < 2 else [fin[0], fin[2], fin[4], fin[5]]
        path = np.array([(x + u * k, 0, z + h * k, w * k, t * k) for u, h, w, t in fin])
        s.grid(tube(path, (8, 6, 4)[level]), chart(len(fin), (8, 6, 4)[level] + 1, (.52, .04, .98, .46)))
        # Short arms at the sides, where a rib is held.
        arm = np.array([(x, 7 * k, z + 4 * k, 6.5 * k, 6 * k), (x - 2, 19 * k, z + 9 * k, 5 * k, 4.4 * k), (x - 5, 28 * k, z + 13 * k, 5 * k, 4.4 * k), (x - 5.4, 30 * k, z + 14 * k, .3, .3)])
        pts, uv = tube(arm, (7, 5, 4)[level]), chart(4, (7, 5, 4)[level] + 1, (.02, .54, .48, .96))
        s.grid(pts, uv)
        s.grid(mirrored(pts), uv, True)
    return s.arrays()


# The skull, nose towards +x, in the units of the plain one.
HEAD = np.array([(-50, .3, 14, .3), (-49, 14, 14, 12), (-47, 22, 14, 21), (-38, 29, 13.5, 28), (-30, 32, 13, 32), (-11, 35, 12, 36), (9, 25, 8, 23), (24, 22, 7.5, 18.5), (40, 21, 7, 16), (54, 18.5, 5.4, 14), (63, 14, 4, 11), (65.5, 9, 3.6, 7), (66.5, .3, 3.4, .3)], float)
JAW = np.array([(-31, .3, -7, .3), (-30, 11, -7, 5.5), (-26, 18, -8, 10), (-6, 26, -25, 7), (18, 20, -36, 7), (42, 12, -45, 5), (45.5, 7, -46.4, 3), (46.4, .3, -46.5, .3)], float)


def loft(rows, long, sides):
    line = spline(rows, long)
    a = np.linspace(0, 2 * np.pi, sides + 1)
    c, s = np.cos(a), np.sin(a)
    c, s = np.sign(c) * np.abs(c) ** .8, np.sign(s) * np.abs(s) ** .86
    return np.stack([np.broadcast_to(line[:, :1], (long, sides + 1)), line[:, 1:2] * c, line[:, 2:3] + line[:, 3:4] * s], axis=-1)


def hollow(p):
    """How deep in an eye socket or a nostril each point lies, from 0 to 1."""
    eye = np.clip(1 - ((p[..., 0] + 10) / 15.5) ** 2 - ((p[..., 2] - 17) / 15.5) ** 2, 0, 1)
    nose = np.clip(1 - ((p[..., 0] - 43) / 8) ** 2 - ((p[..., 2] - 11) / 4.6) ** 2, 0, 1)
    return eye, nose


def head(level):
    s = Skin()
    pts = loft(HEAD, (32, 20, 9)[level], (34, 20, 10)[level])
    eye, nose = hollow(pts)
    side = np.sign(np.round(pts[..., 1], 3))
    pts[..., 1] -= side * (11 * eye ** .6 + 4 * nose ** .6)
    # A ridge over each eye, and a dip between them.
    pts[..., 2] += 5 * np.exp(-((pts[..., 0] + 12) / 15) ** 2 - ((np.abs(pts[..., 1]) - 25) / 8) ** 2) * (pts[..., 2] > 25)
    s.grid(pts * SIZE, chart(*pts.shape[:2], (.01, .01, .99, .60)), True)
    pts = loft(JAW, (13, 8, 5)[level], (12, 8, 5)[level])
    s.grid(pts * SIZE, chart(*pts.shape[:2], (.01, .63, .48, .97)), True)

    def pipe(a, b, r, q, box, sides, bend=(0, 0, 0)):
        a, b = np.array(a, float), np.array(b, float)
        rows = [(*(a + (b - a) * t + np.array(bend) * 4 * t * (1 - t)), r + (q - r) * t, r + (q - r) * t) for t in np.linspace(0, 1, 3 if level < 2 else 2)]
        rows = np.array(rows + [(*b, .02, .02)])
        # A pipe that runs along x needs its wide side turned another way.
        for d in (1, -1):
            out = tube(rows, sides) if abs((b - a)[0]) < .8 * np.linalg.norm(b - a) else tube(rows[:, [1, 0, 2, 3, 4]], sides)[..., [1, 0, 2]]
            flip = (abs((b - a)[0]) >= .8 * np.linalg.norm(b - a)) ^ (d < 0)
            s.grid(out * (1, d, 1) * SIZE, chart(len(rows), sides + 1, box), flip)
    TOOTH, HORN = (.53, .64, .73, .96), (.77, .64, .97, .96)
    n = (6, 5, 4)[level]
    pipe((-31, 27, 30), (0, 34, 36), 6, 3.4, HORN, n, (0, 1, 3))
    pipe((-28, 26, -6), (8, 23, -30), 6.5, 4, HORN, n)
    for i in range(8):
        if level < 2 or i % 2 == 0:
            y = 21 - i * .8
            pipe((5 + i * 7, y, -1), (7 + i * 7, y, -17 - 3 * (i % 3)), 3.4, .4, TOOTH, n)
            if i < 6:
                pipe((-2 + i * 7, y - 1, -29 - i * 3), (-1 + i * 7, y - 1, -20 - i * 2.8), 2.7, .3, TOOTH, n)
    for x, y, z in ((-40, 13, 26), (-28, 19, 33), (-17, 17, 40)):
        pipe((x, y, z), (x - 13, y + 5, z + 23), 6.4, .5, HORN, n, (3, 0, 4))
    # Eyes: two lit beads deep in their sockets.
    ball = lathe([(-5, .1), (-3.6, 3.6), (0, 5), (3.6, 3.6), (5, .1)][:: 1 if level < 2 else 2], (10, 8, 6)[level], 0, 0) + (-9, 24.5, 17)
    for d in (1, -1):
        s.grid(ball * (1, d, 1) * SIZE, chart(*ball.shape[:2], (.90, .985, .98, .995)), d < 0)
    return s.arrays()


def tone(stops, t):
    t = np.clip(t, 0, 1)
    at, colours = [q[0] for q in stops], np.array([[int(q[1][i:i + 2], 16) for i in (0, 2, 4)] for q in stops], float)
    return np.stack([np.interp(t, at, colours[:, i]) for i in range(3)], axis=-1)


def bone(h, w, seed, grime, along=True):
    """Old ivory: long fine cracks, pits, stains that gather low down and in dips."""
    big, mid = noise(seed, h, w), noise(seed + 1, h, w)
    grain = noise(seed + 2, h // 8 if along else h, w if along else w // 8)
    grain = np.repeat(grain, 8, axis=0) if along else np.repeat(grain, 8, axis=1)
    grain = grain[:h, :w]
    value = .66 + .17 * big + .10 * mid + .10 * grain - .55 * grime
    c = tone([(0, '4a3a2b'), (.25, '86694a'), (.5, 'bd9d70'), (.72, 'dcc698'), (1, 'f3e6c4')], value)
    # Cracks follow the bone. Each is a dark line with a pale lip beside it.
    r = np.random.default_rng(seed + 3)
    dark, lip = np.zeros((h, w)), np.zeros((h, w))
    for _ in range(26):
        u, v, length, drift = r.uniform(0, w), r.uniform(0, h), r.integers(h // 14, h // 4), 0.
        for k in range(length):
            drift += r.normal(0, .32)
            i, j = (int(v + k) % h, int(u + drift) % w) if along else (int(u + drift) % h, int(v + k) % w)
            fade = min(1, k / 9, (length - k) / 9)
            dark[i, j] = max(dark[i, j], fade)
            if along:
                lip[i, (j + 1) % w] = max(lip[i, (j + 1) % w], fade)
            else:
                lip[(i + 1) % h, j] = max(lip[(i + 1) % h, j], fade)
    for _ in range(300):
        i, j, q = r.integers(0, h - 3), r.integers(0, w - 3), r.uniform(.15, .5)
        dark[i:i + r.integers(1, 4), j:j + r.integers(1, 3)] = q
    return c * (1 - .52 * dark[..., None]) + 20 * lip[..., None]


def sheet(rgb, alpha):
    return np.dstack([rgb.clip(0, 255), np.broadcast_to(alpha, rgb.shape[:2])]).round().astype(np.uint8)


def small(q, n):
    k = len(q) // n
    return q.reshape(n, k, n, k, 4).astype(float).mean(axis=(1, 3)).round().astype(np.uint8)


def save(name, make, picture, far):
    out = dict(color=picture, far=small(picture, far))
    for i in range(3):
        p, n, uv = make(i)
        # A picture is stored top row first.
        out |= {f'p{i}': p, f'n{i}': n, f'uv{i}': np.stack([uv[:, 0], 1 - uv[:, 1]], axis=1)}
    np.savez(work / f'{name}.npz', **out)
    print(name, [len(out[f'p{i}']) // 3 for i in range(3)], out['p0'].min(axis=0).round(1), out['p0'].max(axis=0).round(1))


N = 512
v = np.linspace(0, 1, N)[:, None]
# Mud and moss have climbed the foot of each rib; its head is stained by the joint.
grime = (np.clip(1 - v / .34, 0, 1) ** 1.5 * .9 + np.clip((v - .93) / .07, 0, 1) * .5) * (1 + .4 * noise(7, N, N))
rib = bone(N, N, 10, grime)
moss = (np.clip(1 - v / .26, 0, 1) * np.clip(noise(8, N, N) * 1.6 + .25, 0, 1))[..., None]
rib = rib * (1 - .62 * moss) + .62 * moss * np.array([70, 92, 58.])
save('landmark-ribs', ribs, sheet(rib, 255), 128)

back = np.zeros((N, N, 3))
half = N // 2
t = np.linspace(0, 1, half)
ends = (np.abs(t * 2 - 1) ** 3)[:, None] * .5
back[:half, :half] = bone(half, half, 30, np.broadcast_to(ends, (half, half)), False)
back[:half, half:] = bone(half, half, 40, np.broadcast_to((np.clip(1 - t / .3, 0, 1) * .6)[:, None], (half, half)))
back[half:, :half] = bone(half, half, 50, np.broadcast_to((np.clip(1 - t / .4, 0, 1) * .6)[:, None], (half, half)))
back[half:, half:] = back[:half, :half]
save('landmark-vertebra', vertebra, sheet(back, 255), 128)

face = np.zeros((N, N, 3))
face[:] = bone(N, N, 70, np.zeros((N, N)), False)
rows, cols = int(N * .60), N
u, w = (np.arange(cols) + .5) / N, (np.arange(int(N * .615)) + .5) / N
line = spline(HEAD, 400)
at = np.clip((w - .01) / .59, 0, 1) * 399
line = np.stack([np.interp(at, np.arange(400), line[:, i]) for i in range(4)], axis=1)
a = np.clip((u - .01) / .98, 0, 1) * 2 * np.pi
c, q = np.cos(a), np.sin(a)
c, q = np.sign(c) * np.abs(c) ** .8, np.sign(q) * np.abs(q) ** .86
place = np.stack([np.broadcast_to(line[:, :1], (len(w), cols)), line[:, 1:2] * c, line[:, 2:3] + line[:, 3:4] * q], axis=-1)
eye, nose = hollow(place)
dark = np.clip(np.maximum(eye, nose) * 3.2, 0, 1)
rim = np.exp(-((eye - .02) / .05) ** 2) * (eye > 0)
under = np.clip((4 - place[..., 2]) / 16, 0, 1) * .42 + np.clip((-34 - place[..., 0]) / 14, 0, 1) * .4
top = face[:len(w)] * (1 - under[..., None] * (1 - np.array([.62, .50, .40])))
face[:len(w)] = (top + 18 * rim[..., None]) * (1 - .93 * dark[..., None]) + np.array([30, 19, 22]) * .93 * dark[..., None]
fade = np.linspace(0, 1, int(N * .98) - int(N * .62))[:, None, None]
face[int(N * .62):int(N * .98), int(N * .51):] *= .60 + .46 * fade
alpha = np.full((N, N), 255.)
face[int(N * .982):, int(N * .86):] = (255, 178, 58)
alpha[int(N * .982):, int(N * .86):] = 90
save('landmark-skull', head, sheet(face, alpha), 128)

M = 256
foot_art, alpha = np.zeros((M, M, 3)), np.full((M, M), 255.)
rock = .5 + .28 * noise(60, M, M) + .16 * noise(61, M, M)
row = np.linspace(0, 1, M)[:, None]
stone = tone([(0, '23262a'), (.5, '4c5254'), (1, '7f8580')], rock - .3 * np.clip(1 - row / .2, 0, 1))
metal = tone([(0, '17191d'), (.6, '363a40'), (1, '70757a')], .42 + .22 * noise(62, M, M) + .25 * (np.sin(np.linspace(0, 2 * np.pi * 12, M, endpoint=False)) > .96))
foot_art[:] = np.where((row < .5)[..., None], stone, metal)
foot_art[int(M * .76):int(M * .86)] = (86, 237, 207)
foot_art[int(M * .88):] = (255, 190, 84)
alpha[int(M * .76):int(M * .86)] = alpha[int(M * .88):] = 90
save('landmark-ribfoot', foot, sheet(foot_art, alpha), 64)

# The plain one: flat facets in thousandths, colours as names.
colours, faces, verts = [], [], {}


def panel(pts, c):
    ids = []
    for q in pts:
        q = tuple(int(round(k)) for k in q)
        i = verts.setdefault(q, len(verts))
        if i not in ids:
            ids.append(i)
    if len(ids) < 3:
        return
    if c not in colours:
        colours.append(c)
    faces.extend([len(ids), colours.index(c), *ids])


def skin_of(pts, pick, flip):
    for i in range(len(pts) - 1):
        for j in range(pts.shape[1] - 1):
            q = [pts[i, j], pts[i, j + 1], pts[i + 1, j + 1], pts[i + 1, j]]
            panel(q[::-1] if flip else q, pick(i))


for n in range(-2, 3):
    k = 1 - .0125 * abs(n) ** 1.25
    line = spline(PATH[1:], 801)[[0, 100, 200, 300, 400, 500, 588, 800]]
    limb = tube(line, 6) * k + (109 * n, 0, 0)
    base = lathe([(0, 46), (43, 40)], 8, 0, 378) * k + (109 * n, 0, 0)
    ring = lathe([(43, 41), (51, 41)], 8, 0, 378) * k + (109 * n, 0, 0)
    near = spline(PATH, 200)
    i = int(np.argmin(np.abs(near[:, 2] - 172)))
    band = near[[i - 3, i + 3]].copy()
    band[:, 3:] += 2.4
    band = tube(band, 6) * k + (109 * n, 0, 0)
    for side in (0, 1):
        turn = mirrored if side else (lambda q: q)
        skin_of(turn(limb), lambda i: ['8f7655', 'b99c70', 'd3bb8b', 'dfcb9f', 'dfcb9f', 'e6d5ac', 'dfcb9f'][i], side)
        skin_of(turn(base), lambda i: '474d4c', side)
        skin_of(turn(ring), lambda i: '+56edcf', side)
        skin_of(turn(band), lambda i: '+ffbe54', side)
        top = turn(ring)[-1][:-1]
        panel(top[::-1] if side else top, '2c3034')
for i in range(FIRST, LAST + 1):
    x, z, k = JOINT(i)
    a = np.linspace(0, 2 * np.pi, 7)
    drum = np.array([[(x + u * k, r * k * np.cos(q), z + r * k * np.sin(q)) for q in a] for u, r in ((-17, 14), (17, 14))])
    skin_of(drum, lambda i: 'cdb385', False)
    tall = (52 - 1.1 * abs(i) ** 1.35) * k
    fin = tube(np.array([(x, 0, z + 9 * k, 10 * k, 4 * k), (x - 13 * k, 0, z + (17 * k + tall), 7 * k, 3 * k)]), 4)
    skin_of(fin, lambda i: 'dfcb9f', False)
head_v = np.array(HIDDEN['v'], float).reshape(-1, 3) * .1 * SIZE
# Nose down, then turned to face the traffic, as dist/props.js does it.
x, y, z = head_v.T
x, z = x * np.cos(NOD) + z * np.sin(NOD), z * np.cos(NOD) - x * np.sin(NOD)
head_v = np.stack([-x, -y, z], axis=1) + SKULL
i = 0
while i < len(HIDDEN['f']):
    n, c = HIDDEN['f'][i:i + 2]
    panel(head_v[HIDDEN['f'][i + 2:i + 2 + n]], HIDDEN['p'][c])
    i += 2 + n
row = json.dumps(dict(v=[k for q in verts for k in q], p=colours, f=faces), separators=(',', ':'))
text = plain.read_text()
start = text.index('"ribcage":') + len('"ribcage":')
_, length = json.JSONDecoder().raw_decode(text[start:])
plain.write_text(text[:start] + row + text[start + length:])
count = 0
i = 0
while i < len(faces):
    count, i = count + 1, i + 2 + faces[i]
print('plain ribcage', count, 'faces', len(row) // 1024, 'KB')
