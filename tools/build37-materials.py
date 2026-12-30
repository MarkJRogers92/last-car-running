#!/usr/bin/env python3
"""Generate 12 tileable surface textures (height + tone strips) as materials.js.

Usage: python3 build37-materials.py OUT_JS [PREVIEW_DIR]
Every field is periodic: noise is FFT filtered and shapes are drawn modulo 512.
The last four are roads (Build 107). Add new ones at the end: a layer's place
sets its seed, so inserting one changes every layer after it.
"""
import base64, io, json, os, sys
os.environ.setdefault("OMP_NUM_THREADS", "1")
os.environ.setdefault("VECLIB_MAXIMUM_THREADS", "1")
import numpy as np
from PIL import Image, ImageDraw

N = 512
NAMES = ["asphalt", "tiles", "concrete", "brick", "corrugated", "stucco", "siding", "ground",
         "slab", "chippings", "blacktop", "setts"]
SPAN = [110, 112, 120, 96, 64, 90, 60, 130, 118, 124, 96, 132]

Y, X = np.mgrid[0:N, 0:N].astype(np.float32) + 0.5
FY = np.fft.fftfreq(N)[:, None] * N          # cycles per tile
FX = np.fft.rfftfreq(N)[None, :] * N


# ---------------------------------------------------------------- primitives
def noise(rng, fx, fy=None, lo=0.0):
    """Periodic filtered noise, unit std. fx/fy = cut-off in cycles per tile."""
    fy = fx if fy is None else fy
    f = np.exp(-((FX / fx) ** 2 + (FY / fy) ** 2))
    if lo:
        f = f * (1 - np.exp(-((FX ** 2 + FY ** 2) / lo ** 2)))
    f[0, 0] = 0
    a = np.fft.irfft2(np.fft.rfft2(rng.standard_normal((N, N))) * f, s=(N, N))
    return (a / a.std()).astype(np.float32)


def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def sample(a, x, y):
    """Bilinear periodic lookup (x, y are pixel-centre coordinates)."""
    x, y = x - 0.5, y - 0.5
    xi, yi = np.floor(x).astype(np.int64), np.floor(y).astype(np.int64)
    tx, ty = x - xi, y - yi
    x0, y0, x1, y1 = xi % N, yi % N, (xi + 1) % N, (yi + 1) % N
    return ((a[y0, x0] * (1 - tx) + a[y0, x1] * tx) * (1 - ty)
            + (a[y1, x0] * (1 - tx) + a[y1, x1] * tx) * ty)


def blur(a, s):
    g = np.exp(-2 * (np.pi * s / N) ** 2 * (FX ** 2 + FY ** 2))
    return np.fft.irfft2(np.fft.rfft2(a) * g, s=(N, N)).astype(np.float32)


def stamp(cx, cy, rx, ry, ang, val, profile="dome", rough=0.0, rng=None):
    """Draw many ellipses at once (wrapping).

    Returns (cover, value): cover is the max profile per pixel, value is the
    val of the stamp that won that pixel.
    """
    cx, cy = np.asarray(cx, np.float32), np.asarray(cy, np.float32)
    n = cx.size
    rx, ry, ang, val = (np.broadcast_to(np.asarray(v, np.float32), (n,)) for v in (rx, ry, ang, val))
    R = int(np.ceil(max(rx.max(), ry.max()) * (1 + rough))) + 1
    oy, ox = np.mgrid[-R:R + 1, -R:R + 1]
    ox, oy = ox.ravel(), oy.ravel()
    ix = np.floor(cx).astype(np.int64)[:, None] + ox
    iy = np.floor(cy).astype(np.int64)[:, None] + oy
    dx = ix + 0.5 - cx[:, None]
    dy = iy + 0.5 - cy[:, None]
    c, s = np.cos(ang)[:, None], np.sin(ang)[:, None]
    u = (dx * c + dy * s) / rx[:, None]
    v = (-dx * s + dy * c) / ry[:, None]
    d = np.sqrt(u * u + v * v)
    if rough:
        th = np.arctan2(v, u)
        p = rng.uniform(0, 6.28, (n, 2))
        d = d / (1 + rough * (0.6 * np.sin(3 * th + p[:, :1]) + 0.4 * np.sin(5 * th + p[:, 1:])))
    if profile == "dome":
        a = np.sqrt(np.clip(1 - d * d, 0, 1))
    elif profile == "flat":
        a = np.clip((1 - d) * np.minimum(rx, ry)[:, None] + 0.5, 0, 1)
    else:  # soft
        a = np.clip(1 - d * d, 0, 1)
    idx = ((iy % N) * N + ix % N).ravel()
    a = a.ravel().astype(np.float32)
    vals = np.repeat(val, ox.size)
    keep = a > 0
    idx, a, vals = idx[keep], a[keep], vals[keep]
    order = np.argsort(a, kind="stable")
    cov = np.zeros(N * N, np.float32)
    out = np.zeros(N * N, np.float32)
    cov[idx[order]] = a[order]
    out[idx[order]] = vals[order]
    return cov.reshape(N, N), out.reshape(N, N)


def walk(rng, x, y, ang, length, wander, pull=0.04):
    """A meandering polyline, one point per pixel of travel."""
    n = int(length)
    turn = np.zeros(n)
    k = 0.0
    a = 0.0
    for i, r in enumerate(rng.standard_normal(n)):
        k = 0.85 * k + wander * r
        a = a * (1 - pull) + k
        turn[i] = a
    th = ang + turn
    return x + np.cumsum(np.cos(th)), y + np.cumsum(np.sin(th))


def stroke(rng, paths, widths, soft=1.0):
    """Anti-aliased coverage mask for polylines with tapering widths."""
    xs, ys, rs = [], [], []
    for (px, py), w in zip(paths, widths):
        n = px.size
        taper = smooth(0, 0.18, np.linspace(0, 1, n)) * smooth(0, 0.18, np.linspace(1, 0, n))
        r = w * (0.35 + 0.65 * taper) * (1 + 0.25 * np.sin(np.arange(n) * 0.11 + rng.uniform(0, 6)))
        xs.append(px); ys.append(py); rs.append(r)
    px, py, r = map(np.concatenate, (xs, ys, rs))
    R = int(np.ceil(r.max() + soft)) + 1
    oy, ox = np.mgrid[-R:R + 1, -R:R + 1]
    ix = np.floor(px).astype(np.int64)[:, None] + ox.ravel()
    iy = np.floor(py).astype(np.int64)[:, None] + oy.ravel()
    d = np.hypot(ix + 0.5 - px[:, None], iy + 0.5 - py[:, None])
    a = np.clip((r[:, None] + soft * 0.5 - d) / soft, 0, 1).astype(np.float32)
    idx = ((iy % N) * N + ix % N).ravel()
    out = np.zeros(N * N, np.float32)
    np.maximum.at(out, idx, a.ravel())
    return out.reshape(N, N)


def scatter(rng, n):
    """Evenly spread random points (jittered grid) so nothing bunches up."""
    g = int(np.ceil(np.sqrt(n)))
    cells = rng.permutation(g * g)[:n]
    return ((cells % g + rng.random(n)) * N / g, (cells // g + rng.random(n)) * N / g)


# ---------------------------------------------------------------- layers
# each returns (height roughly 0..1, tone around 128)
def asphalt(rng):
    h = 0.42 + 0.020 * noise(rng, 7) + 0.010 * noise(rng, 120)
    t = 122 + 5 * noise(rng, 5) + 4 * noise(rng, 24) + 5 * noise(rng, 170)
    for count, r0, r1, amp in ((5200, 1.7, 3.0, 0.07), (1300, 3.0, 4.6, 0.11)):
        x, y = scatter(rng, count)
        r = rng.uniform(r0, r1, count)
        cov, tv = stamp(x, y, r, r * rng.uniform(0.6, 0.95, count), rng.uniform(0, 3.14, count),
                        rng.normal(5, 17, count), "dome", 0.18, rng)
        m = smooth(0.0, 0.55, cov)
        h = np.maximum(h, 0.42 + amp * cov + 0.0005 * tv)
        t = t * (1 - m) + (125 + tv) * m
    # wheel polish: broad, soft, flattened lanes
    lane = 0.0
    for c in (132, 372):
        dx = (X - c + N / 2) % N - N / 2
        lane = lane + np.exp(-dx ** 2 / (2 * 38 ** 2))
    lane = lane * (1 + 0.3 * noise(rng, 6))
    h = h - (h - 0.5) * 0.3 * lane
    t = t + 6 * lane
    # patched repairs
    wx, wy = 2.2 * noise(rng, 22), 2.2 * noise(rng, 22)
    for cx, cy, hw, hh, shade in ((376, 118, 72, 50, -15), (116, 372, 38, 66, 7)):
        dx = np.abs((X + wx - cx + N / 2) % N - N / 2) - hw
        dy = np.abs((Y + wy - cy + N / 2) % N - N / 2) - hh
        sd = np.hypot(np.maximum(dx, 0), np.maximum(dy, 0)) + np.minimum(np.maximum(dx, dy), 0)
        m = smooth(1.5, -1.5, sd)
        fine = 0.5 + 0.018 * noise(rng, 90) + 0.008 * noise(rng, 180)
        h = h * (1 - 0.7 * m) + fine * 0.7 * m
        t = t + m * shade
        seam = np.exp(-(sd / 2.4) ** 2)
        h = h * (1 - seam) + 0.52 * seam
        t = t * (1 - 0.8 * seam) + 82 * 0.8 * seam
    # sealed tar cracks
    paths, widths = [], []
    for x, y, a, ln, w in ((20, 40, 0.35, 420, 3.2), (250, 260, 1.75, 380, 3.0), (400, 330, -0.3, 260, 2.4),
                           (60, 200, 2.6, 200, 2.2), (300, 470, 0.1, 230, 2.0)):
        px, py = walk(rng, x, y, a, ln, 0.017, 0.08)
        paths.append((px, py)); widths.append(w)
        i = int(rng.uniform(0.3, 0.7) * px.size)
        paths.append(walk(rng, px[i], py[i], a + rng.choice([-1, 1]) * 1.2, ln * 0.3, 0.03))
        widths.append(w * 0.6)
    tar = stroke(rng, paths, widths, 1.6)
    halo = blur(tar, 3.5)
    h = h - 0.035 * halo
    h = h * (1 - tar) + (0.515 + 0.012 * noise(rng, 40)) * tar
    t = t * (1 - tar) + (68 + 3 * noise(rng, 50)) * tar + 9 * halo * (1 - tar)
    return h, t


def tiles(rng):
    T = 128
    dx = np.abs((X + T / 2) % T - T / 2)          # distance to nearest joint line
    dy = np.abs((Y + T / 2) % T - T / 2)
    d = np.minimum(dx, dy)
    ix = (X // T).astype(int); iy = (Y // T).astype(int)
    per = rng.permutation(np.linspace(-8, 8, 16)).reshape(4, 4)
    t = 132 + per[iy, ix] + 3.5 * noise(rng, 7) + 2.5 * noise(rng, 36)
    for count, r0, r1, sd in ((3600, 1.0, 2.2, 20), (750, 2.2, 4.4, 22), (90, 4.4, 6.5, 14)):
        x, y = scatter(rng, count)
        r = rng.uniform(r0, r1, count)
        cov, tv = stamp(x, y, r, r * rng.uniform(0.45, 0.9, count), rng.uniform(0, 3.14, count),
                        rng.normal(0, sd, count), "flat", 0.35, rng)
        t = t + cov * tv
    h = 0.84 + 0.006 * noise(rng, 9)
    for j in range(4):                            # tiny per-tile lippage
        for i in range(4):
            m = (ix == i) & (iy == j)
            a, b = rng.normal(0, 0.012, 2)
            h[m] += a * ((X[m] % T) / T - 0.5) + b * ((Y[m] % T) / T - 0.5)
    bevel = smooth(1.8, 6.5, d)
    h = h * bevel + (1 - bevel) * (0.34 + 0.5 * smooth(1.2, 6.5, d))
    h = np.where(d < 1.8, 0.18 + 0.02 * noise(rng, 100), h)
    arris = np.exp(-((d - 5.0) / 1.5) ** 2)
    t = t + 20 * arris
    grout = smooth(3.0, 1.6, d)
    t = t * (1 - grout) + (80 + 6 * noise(rng, 60)) * grout
    t = t - 5 * smooth(20, 3, d) * np.clip(noise(rng, 14) + 0.5, 0, 2)
    return h, t


def concrete(rng):
    T = 256
    dx = np.abs((X + T / 2) % T - T / 2)
    dy = np.abs((Y + T / 2) % T - T / 2)
    d = np.minimum(dx, dy)
    ix = (X // T).astype(int); iy = (Y // T).astype(int)
    per = np.array([[5.0, -4.0], [-6.0, 3.0]])[iy, ix]
    mott = noise(rng, 5)
    t = 133 + per * smooth(0.5, 3.5, d) + 5 * mott + 5 * noise(rng, 16) + 3.5 * noise(rng, 70) + 2.5 * noise(rng, 180)
    h = 0.74 + 0.022 * noise(rng, 6) + 0.012 * noise(rng, 30) + 0.008 * noise(rng, 120)
    # vertical water streaks (several strengths, spread over the tile)
    s = noise(rng, 55, 2.2, lo=6)
    s2 = noise(rng, 130, 5, lo=10)
    fade = 0.55 + 0.45 * smooth(-0.8, 0.9, noise(rng, 7, 4))
    t = t - (24 * smooth(0.2, 2.2, s) + 9 * smooth(0.5, 2.2, s2)) * fade + 6 * smooth(0.9, 2.4, -s)
    # pitting
    for count, r0, r1 in ((520, 1.0, 2.2), (90, 2.2, 3.8)):
        x, y = scatter(rng, count)
        r = rng.uniform(r0, r1, count)
        cov, _ = stamp(x, y, r, r * rng.uniform(0.6, 1, count), rng.uniform(0, 3, count), 0, "dome", 0.3, rng)
        h = h - 0.13 * cov
        t = t - 30 * cov
    # panel grooves
    groove = smooth(6.5, 2.0, d)
    h = h * (1 - groove) + 0.36 * groove
    t = t - 46 * smooth(4.5, 1.5, d) + 17 * np.exp(-((d - 7.2) / 1.7) ** 2)
    # grime runs under the horizontal joints
    below = (Y % T)
    run = smooth(-0.6, 1.8, noise(rng, 60, 3, lo=8))
    t = t - 20 * np.exp(-below / 46) * smooth(0.5, 3.5, below) * run
    # form-tie holes, 4 per panel, each with a short drip
    hx = np.array([56, 200, 312, 456] * 4, float)
    hy = np.repeat([54, 202, 310, 458], 4).astype(float)
    rim, _ = stamp(hx, hy, 10, 10, 0, 0, "flat")
    cone, _ = stamp(hx, hy, 8, 8, 0, 0, "soft")
    h = h + 0.02 * rim - 0.34 * smooth(0, 0.6, cone)
    t = t + 9 * rim - 48 * smooth(0, 0.5, cone)
    for x, y in zip(hx, hy):
        ex = (X - x + N / 2) % N - N / 2
        ey = (Y - y) % N
        ln = rng.uniform(22, 70)
        w = rng.uniform(3, 6)
        drip = np.exp(-(ex / (w * (1 + ey / 90))) ** 2) * smooth(5, 11, ey) * np.exp(-ey / ln) * (ey < 200)
        t = t - rng.uniform(22, 44) * drip
    return h, t


def brick(rng):
    cols, rows = 16, 48
    bw, bh = N / cols, N / rows
    wx, wy = 0.7 * noise(rng, 45), 0.6 * noise(rng, 45)
    xx, yy = X + wx, Y + wy + bh * 0.5
    row = np.floor(yy / bh).astype(int) % rows
    sx = xx + (row % 2) * bw / 2 + bw * 0.25
    col = np.floor(sx / bw).astype(int) % cols
    u = sx % bw - bw / 2
    v = yy % bh - bh / 2
    ex = bw / 2 - np.abs(u)
    ey = bh / 2 - np.abs(v)
    d = np.minimum(ex, ey) + 0.55 * noise(rng, 110)    # ragged arris
    face = smooth(0.9, 2.1, d)
    k = (row, col)
    base = rng.normal(0, 10, (rows, cols))
    odd = rng.random((rows, cols))
    base[odd < 0.07] -= 20
    base[odd > 0.95] += 17
    bt = 137 + base
    t = bt[k] + 5 * noise(rng, 40) + 6 * noise(rng, 150) + 2 * noise(rng, 9)
    lift = rng.normal(0, 0.035, (rows, cols))[k]
    tx = rng.normal(0, 0.05, (rows, cols))[k]
    ty = rng.normal(0, 0.05, (rows, cols))[k]
    top = 0.73 + lift + tx * u / (bw / 2) + ty * v / (bh / 2) + 0.022 * noise(rng, 70) + 0.015 * noise(rng, 160)
    top = top - 0.09 * smooth(3.2, 1.2, d)
    mortar = 0.3 + 0.025 * noise(rng, 130)
    h = mortar * (1 - face) + top * face
    t = (100 + 7 * noise(rng, 140) + 4 * noise(rng, 8)) * (1 - face) + t * face
    t = t + 11 * face * np.exp(-((v + bh / 2 - 2.4) / 1.3) ** 2)   # worn top edge
    # pits and chipped corners
    x, y = scatter(rng, 650)
    r = rng.uniform(0.9, 2.0, 650)
    cov, _ = stamp(x, y, r, r, 0, 0, "dome")
    h = h - 0.09 * cov * face
    t = t - 24 * cov * face
    nc = 70
    cr = rng.choice(rows * cols, nc, replace=False)
    r_, c_ = cr // cols, cr % cols
    cxp = (c_ + rng.integers(0, 2, nc)) * bw - (r_ % 2) * bw / 2 - bw * 0.25
    cyp = (r_ + rng.integers(0, 2, nc)) * bh - bh * 0.5
    chip, _ = stamp(cxp % N, cyp % N, rng.uniform(4, 9, nc), rng.uniform(2.5, 5, nc),
                    rng.uniform(-0.5, 0.5, nc), 0, "flat", 0.35, rng)
    cm = chip * face
    h = h * (1 - cm) + (0.5 + 0.05 * noise(rng, 90)) * cm
    t = t + 14 * cm - 4
    t = t - 7 * smooth(0.6, 2.0, noise(rng, 36, 3, lo=8))     # damp runs
    return h, t


def corrugated(rng):
    P = 32.0
    ph = 2 * np.pi * (X - P / 2) / P               # crests at x = 16 + 32k
    c = np.cos(ph)
    rib = np.sign(c) * np.abs(c) ** 0.8
    h = 0.5 + 0.31 * rib + 0.006 * noise(rng, 12) + 0.007 * noise(rng, 100)
    sheet_h = 256
    lap_y = 150
    rel = (Y - lap_y) % sheet_h                    # 0 at the lower edge of the upper sheet
    idx = (((Y - lap_y) % N) // sheet_h).astype(int)

    per = np.array([4.0, -4.0])[idx]
    t = 134 + per + 5 * noise(rng, 6) + 3 * noise(rng, 30, 8) + 2.5 * noise(rng, 160) + 7 * rib
    t = t + 4 * noise(rng, 90, 3, lo=8)
    # lap: upper sheet sits proud just above its edge, shadow below it
    above = (lap_y - Y) % sheet_h                  # distance above the edge
    proud = smooth(30, 0, above) * (above > 0)
    h = h + 0.11 * proud
    under = np.exp(-rel / 5.0)
    h = h - 0.07 * under
    t = t - 46 * np.exp(-rel / 3.5) + 24 * np.exp(-((above - 2.0) / 1.6) ** 2)
    t = t - 17 * np.exp(-rel / 40) * smooth(-0.5, 1.5, noise(rng, 70, 4, lo=8))
    # screws through every second crest, plus rust beneath
    sx, sy = [], []
    for k in range(2):
        y0 = lap_y + k * sheet_h - 9
        for i in range(8):
            sx.append(16 + 64 * i + 32 * k)
            sy.append(y0 + rng.uniform(-1.5, 1.5))
    sx, sy = np.array(sx, float), np.array(sy, float)
    rust = np.zeros((N, N), np.float32)
    jag = 2.0 * noise(rng, 40, 10)
    for x, y in zip(sx, sy):
        ex = (X - x + jag * 0.6 + N / 2) % N - N / 2
        ey = (Y - y) % N
        ln = rng.uniform(30, 110)
        w = rng.uniform(3.5, 6.5)
        s = np.exp(-(ex / (w * (1 - 0.4 * np.clip(ey / 150, 0, 1)))) ** 2) * smooth(1, 6, ey) * np.exp(-ey / ln) * (ey < 250)
        rust = np.maximum(rust, s * rng.uniform(0.65, 1.0))
    t = t - 60 * rust * (1 + 0.3 * noise(rng, 150))
    h = h + 0.012 * rust * noise(rng, 110)
    halo, _ = stamp(sx, sy, 8, 8, 0, 0, "soft", 0.3, rng)
    washer, _ = stamp(sx, sy, 5.5, 5.5, 0, 0, "flat")
    head, _ = stamp(sx, sy, 3.6, 3.6, 0, 0, "dome")
    t = t - 34 * halo
    t = t * (1 - washer) + 90 * washer
    h = h * (1 - washer) + 0.96 * washer
    h = h + 0.09 * head
    t = t + 80 * head
    # scratches and dents
    x, y = scatter(rng, 45)
    dent, _ = stamp(x, y, rng.uniform(5, 14, 45), rng.uniform(4, 9, 45), rng.uniform(0, 3, 45), 0, "soft")
    h = h - 0.035 * dent
    grime = smooth(-0.3, 2.0, noise(rng, 9, 5))
    t = t - 9 * grime * (1 - rib) * 0.7
    return h, t


def stucco(rng):
    wx, wy = 14 * noise(rng, 6), 14 * noise(rng, 6)
    soft = sample(noise(rng, 7, 11), X + wx * 0.4, Y + wy * 0.4)
    h = 0.55 + 0.085 * soft
    # trowel dabs: overlapping flat-topped smears, each leaving a ridge
    x, y = scatter(rng, 650)
    n = x.size
    dab, lvl = stamp(x, y, rng.uniform(16, 34, n), rng.uniform(7, 14, n), rng.normal(0.35, 0.8, n),
                     rng.uniform(-1, 1, n), "soft", 0.3, rng)
    dabm = smooth(0.05, 0.4, dab)
    plate = blur(dabm * (0.6 + 0.4 * lvl), 1.2)
    h = h + 0.11 * plate + 0.017 * noise(rng, 48, lo=18) + 0.010 * noise(rng, 120)
    pits, _ = stamp(*scatter(rng, 900), 1.6, 1.3, rng.uniform(0, 3, 900), 0, "dome")
    h = h - 0.035 * pits
    t = 135 + 5 * noise(rng, 5) + 3 * noise(rng, 20) + 4.5 * noise(rng, 130) - 13 * pits + 3 * plate
    # stains running down
    s = noise(rng, 38, 2.0, lo=5)
    s2 = noise(rng, 100, 5, lo=12)
    patch = smooth(-0.7, 1.1, noise(rng, 6, 4))
    sm = sample(s, X + 2.5 * noise(rng, 14), Y)
    t = t - (31 * smooth(0.3, 2.3, sm) + 11 * smooth(0.4, 2.2, s2)) * (0.3 + 0.7 * patch)
    t = t - 8 * smooth(0.3, 1.8, sample(noise(rng, 8), X + wx, Y + wy))
    # hairline cracks
    paths, widths = [], []
    px_, py_ = scatter(rng, 9)
    for i, (x0, y0) in enumerate(zip(px_, py_)):
        a = rng.choice([1.57, 1.1, 2.1, 0.3, 2.9]) + rng.normal(0, 0.2)
        px, py = walk(rng, x0, y0, a, rng.uniform(70, 170), 0.035, 0.1)
        paths.append((px, py)); widths.append(rng.uniform(0.9, 1.4))
        j = px.size // 2
        paths.append(walk(rng, px[j], py[j], a + rng.choice([-1, 1]), rng.uniform(20, 50), 0.05))
        widths.append(0.7)
    cr = stroke(rng, paths, widths, 1.2)
    h = h - 0.09 * cr
    t = t - 58 * cr
    return h, t


def siding(rng):
    boards = 12
    bh = N / boards
    off = 13.0                                     # keeps a board edge off the wrap
    yy = (Y - off) % N
    b = (yy // bh).astype(int) % boards
    v = (yy % bh) / bh                             # 0 top, 1 lower edge
    py = v * bh
    # joints per board
    jx = (rng.permutation(boards) * N / boards + rng.uniform(0, 30, boards)) % N
    seg = ((X - jx[b]) % N) / N                    # position along board from its joint
    ex = (X - jx[b] + N / 2) % N - N / 2
    shift_x = rng.uniform(0, N, boards)[b]
    shift_y = rng.uniform(0, N, boards)[b]
    warp = 4.5 * noise(rng, 5, 14) + 1.2 * noise(rng, 20, 30)
    kx = rng.uniform(0, N, 14)
    kb = rng.permutation(np.arange(14) % boards)
    ky = off + (kb + rng.uniform(0.25, 0.75, 14)) * bh
    knot = np.zeros((N, N), np.float32)
    ring = np.zeros((N, N), np.float32)
    for x0, y0 in zip(kx, ky % N):
        dx = (X - x0 + N / 2) % N - N / 2
        dy = (Y - y0 + N / 2) % N - N / 2
        r = np.hypot(dx / 2.4, dy)
        warp = warp + 5 * np.sign(dy) * np.exp(-((dx / 26) ** 2 + (dy / 12) ** 2))
        knot = np.maximum(knot, smooth(4.6, 2.4, r))
        ring = np.maximum(ring, np.exp(-((r - 6) / 1.3) ** 2))
    gy = Y + warp
    g1 = sample(noise(rng, 5, 95, lo=0), X + shift_x, gy + shift_y)
    g2 = sample(noise(rng, 12, 190, lo=0), X + shift_x * 0.5, gy + shift_y * 0.7)
    lines = smooth(0.35, 1.5, g1)
    per = rng.permutation(np.linspace(-12, 12, boards))[b]
    t = 136 + per - 17 * lines - 7 * smooth(0.2, 1.6, g2) + 5 * g2 * 0.5 + 4 * noise(rng, 8)
    t = t - 42 * knot - 20 * ring
    h = 0.50 + 0.30 * v - 0.028 * lines + 0.010 * g2 + 0.010 * noise(rng, 6) - 0.02 * knot
    # lower edge: rounded nose, then deep shadow gap at the top of the next board
    h = h - 0.07 * smooth(bh - 4, bh, py)
    gap = smooth(5.5, 2.5, py)
    h = h * (1 - gap) + 0.14 * gap
    t = t - 58 * smooth(9, 2, py) + 30 * np.exp(-((py - (bh - 2.6)) / 1.7) ** 2)
    # weathering below each lap
    t = t - 12 * smooth(0.45, 1.0, v) * smooth(-0.2, 1.8, noise(rng, 50, 6, lo=6))
    # butt joints
    jm = smooth(2.6, 0.9, np.abs(ex))
    h = h * (1 - jm) + 0.24 * jm
    t = t - 62 * jm + 12 * np.exp(-((np.abs(ex) - 3.6) / 1.3) ** 2)
    # nail heads either side of each joint
    nx = np.concatenate([jx - 10, jx + 10])
    ny = np.tile(off + (np.arange(boards) + 0.72) * bh, 2)
    nail, _ = stamp(nx % N, ny % N, 2.7, 2.7, 0, 0, "dome")
    stain, _ = stamp(nx % N, (ny + 6) % N, 2.4, 9, 0, 0, "soft")
    m = smooth(0, 0.5, nail)
    t = t - 20 * stain
    t = t * (1 - m) + (66 + 80 * smooth(0.75, 1.0, nail)) * m
    h = h + 0.05 * nail
    return h, t


def ground(rng):
    wx, wy = 18 * noise(rng, 9), 18 * noise(rng, 9)
    cover = sample(noise(rng, 4.5, lo=1.5), X + wx, Y + wy)
    h = 0.30 + 0.030 * noise(rng, 14) + 0.012 * noise(rng, 60) + 0.006 * noise(rng, 150)
    t = 121 + 6 * noise(rng, 8) + 5 * noise(rng, 45) + 5 * noise(rng, 160)
    # stones
    for count, r0, r1 in ((2200, 1.2, 2.6), (240, 3.0, 5.5)):
        x, y = scatter(rng, count)
        r = rng.uniform(r0, r1, count)
        cov, tv = stamp(x, y, r, r * rng.uniform(0.55, 0.9, count), rng.uniform(0, 3.14, count),
                        rng.normal(22, 13, count), "dome", 0.22, rng)
        shadow = np.roll(cov, (2, 2), (0, 1))
        t = t - 20 * shadow * (cov == 0)
        m = smooth(0, 0.45, cov)
        t = t * (1 - m) + (124 + tv) * m
        h = h + cov * (0.07 + 0.022 * r1)
    # tyre tracks pressed into the dirt (two parallel ruts that wrap diagonally)
    bend = 26 * np.sin(2 * np.pi * Y / N) + 6 * noise(rng, 6)
    q = (X - Y + bend) % N                          # wraps in both axes
    press = np.zeros((N, N), np.float32)
    tread = np.zeros((N, N), np.float32)
    for c in (150, 262):
        d = (q - c + N / 2) % N - N / 2
        m = smooth(27, 19, np.abs(d))
        press = np.maximum(press, m)
        chev = np.sin(2 * np.pi * (X + Y + np.abs(d) * 1.3) * 32 / N)
        tread = np.maximum(tread, m * smooth(-0.1, 0.5, chev) * smooth(1.5, 5, np.abs(d)))
    broken = smooth(-1.1, 0.4, noise(rng, 5))
    press, tread = press * broken, tread * broken
    h = h * (1 - 0.55 * press) + 0.25 * 0.55 * press - 0.065 * tread
    t = t + 7 * press - 18 * tread
    # grass tufts: clumps of short blades
    cx, cy = scatter(rng, 800)
    cvals = sample(cover, cx, cy)
    pr = sample(press, cx, cy)
    keep = (cvals + rng.normal(0, 0.2, cx.size) > 0.05) & (pr < 0.35)
    cx, cy, cvals = cx[keep], cy[keep], cvals[keep]
    nc = cx.size
    per = 20
    ang = rng.uniform(0, 6.283, (nc, per))
    ln = rng.uniform(6.0, 13.0, (nc, per)) * np.clip(0.9 + 0.2 * cvals, 0.6, 1.35)[:, None]
    bx = cx[:, None] + np.cos(ang) * ln * 0.75 + rng.normal(0, 2.2, (nc, per))
    by = cy[:, None] + np.sin(ang) * ln * 0.75 + rng.normal(0, 2.2, (nc, per))
    tone_c = rng.normal(0, 9, nc)[:, None] + rng.normal(0, 13, (nc, per))
    # clump shadow first
    sh, _ = stamp(cx + 4, cy + 4, 15, 15, 0, 0, "soft", 0.3, rng)
    t = t - 34 * sh
    h = h + 0.10 * sh
    # three layers along each blade: thick dark root to thin light tip
    for f, wid, lift, dt in ((-0.45, 2.3, 0.25, -24), (0.0, 1.8, 0.37, 2), (0.45, 1.2, 0.48, 36)):
        cov, tv = stamp((bx + np.cos(ang) * ln * f).ravel(), (by + np.sin(ang) * ln * f).ravel(),
                        (ln * 0.45).ravel(), wid, ang.ravel(), (tone_c + dt).ravel(), "soft")
        m = smooth(0.0, 0.5, cov)
        t = t * (1 - m) + (127 + tv) * m
        h = np.maximum(h, (lift + 0.0022 * tv) * smooth(0, 0.8, cov) + h * (1 - smooth(0, 0.8, cov)))
    return h, t


def slab(rng):
    """Poured road concrete: a dragged finish worn down to its stones."""
    worn = smooth(-0.5, 1.3, noise(rng, 5, lo=1.5))
    drag = noise(rng, 7, 150, lo=20)               # bristle marks, along x
    h = 0.50 + 0.020 * noise(rng, 8) + 0.016 * drag * (1 - 0.75 * worn) + 0.010 * noise(rng, 150)
    t = 134 + 5 * noise(rng, 6) + 4 * noise(rng, 22) + 4 * noise(rng, 150) + 5 * drag * (1 - worn)
    for count, r0, r1 in ((2600, 1.0, 2.1), (520, 2.1, 3.6)):
        x, y = scatter(rng, count)
        r = rng.uniform(r0, r1, count)
        cov, tv = stamp(x, y, r, r * rng.uniform(0.6, 0.95, count), rng.uniform(0, 3.14, count),
                        rng.normal(-4, 19, count), "flat", 0.3, rng)
        m = cov * worn
        t = t * (1 - m) + (128 + tv) * m
        h = h + 0.030 * m
    x, y = scatter(rng, 420)
    r = rng.uniform(0.9, 2.6, 420)
    pit, _ = stamp(x, y, r, r * 0.8, rng.uniform(0, 3, 420), 0, "dome", 0.3, rng)
    h = h - 0.13 * pit
    t = t - 34 * pit
    return h, t


def chippings(rng):
    """Sprayed tar with coarse pale chippings, some of them long gone."""
    bare = smooth(0.55, 1.5, noise(rng, 6, lo=2))
    h = 0.30 + 0.020 * noise(rng, 9) + 0.010 * noise(rng, 130)
    t = 98 + 5 * noise(rng, 8) + 5 * noise(rng, 150)
    for count, r0, r1, amp in ((6200, 2.0, 3.2, 0.16), (2400, 3.0, 4.8, 0.24)):
        x, y = scatter(rng, count)
        r = rng.uniform(r0, r1, count)
        keep = rng.random(count) > 0.9 * sample(bare, x, y)
        x, y, r = x[keep], y[keep], r[keep]
        n = x.size
        cov, tv = stamp(x, y, r, r * rng.uniform(0.55, 0.95, n), rng.uniform(0, 3.14, n),
                        rng.normal(12, 17, n), "dome", 0.24, rng)
        m = smooth(0.0, 0.45, cov)
        h = np.maximum(h, 0.30 + amp * cov + 0.0008 * tv * m)
        t = t * (1 - m) + (124 + tv) * m
    return h, t + 4 * noise(rng, 6)


def blacktop(rng):
    """Fresh, fine, rolled tarmac with nothing in it to notice twice."""
    h = 0.50 + 0.016 * noise(rng, 10) + 0.012 * noise(rng, 60) + 0.020 * noise(rng, 190)
    t = 126 + 3.5 * noise(rng, 7) + 3 * noise(rng, 40) + 6 * noise(rng, 200)
    x, y = scatter(rng, 5200)
    r = rng.uniform(1.0, 2.0, 5200)
    cov, tv = stamp(x, y, r, r * rng.uniform(0.6, 0.95, 5200), rng.uniform(0, 3.14, 5200),
                    rng.normal(4, 13, 5200), "dome", 0.2, rng)
    m = smooth(0.0, 0.5, cov)
    return np.maximum(h, 0.47 + 0.075 * cov), t * (1 - 0.7 * m) + (126 + tv) * 0.7 * m


def setts(rng):
    """Small paving blocks laid herringbone, so a road may run either way."""
    W = 16
    wx, wy = 0.8 * noise(rng, 40), 0.8 * noise(rng, 40)
    xx, yy = (X + wx) % N, (Y + wy) % N
    i, j = np.floor(xx / W).astype(int), np.floor(yy / W).astype(int)
    k = (i - j) % 4                                # 0,1 a flat block; 3,2 an upright one
    flat = k < 2
    a, b = np.where(k == 1, i - 1, i), np.where(k == 2, j - 1, j)
    u, v = xx - a * W, yy - b * W                  # place inside the block
    lw, lh = np.where(flat, 2 * W, W), np.where(flat, W, 2 * W)
    d = np.minimum(np.minimum(u, lw - u), np.minimum(v, lh - v)) + 0.45 * noise(rng, 90)
    n = N // W
    key = (a % n, b % n)
    per = rng.normal(0, 11, (n, n))
    odd = rng.random((n, n))
    per[odd < 0.06] -= 20
    per[odd > 0.94] += 18
    lift = rng.normal(0, 0.045, (n, n))[key]
    tx, ty = rng.normal(0, 0.05, (n, n))[key], rng.normal(0, 0.05, (n, n))[key]
    face = smooth(0.9, 2.3, d)
    crown = 0.10 * smooth(0.8, 5.5, d)
    top = 0.60 + lift + tx * (u / lw - 0.5) + ty * (v / lh - 0.5) + crown + 0.016 * noise(rng, 90)
    h = (0.30 + 0.02 * noise(rng, 120)) * (1 - face) + top * face
    t = (92 + 6 * noise(rng, 120)) * (1 - face) + (134 + per[key] + 5 * noise(rng, 45) + 5 * noise(rng, 160)) * face
    x, y = scatter(rng, 700)
    r = rng.uniform(0.8, 1.8, 700)
    pit, _ = stamp(x, y, r, r, 0, 0, "dome")
    return h - 0.07 * pit * face, t - 20 * pit * face


LAYERS = [asphalt, tiles, concrete, brick, corrugated, stucco, siding, ground,
          slab, chippings, blacktop, setts]
COUNT = len(LAYERS)


# ---------------------------------------------------------------- output
def finish(h, t):
    lo, hi = np.percentile(h, (0.3, 99.7))
    h = np.clip(10 + (h - lo) * (236 / (hi - lo)), 0, 255)
    t = np.asarray(t, np.float32)
    # soft knee so extremes keep detail instead of clipping
    d = t - 128
    a = np.abs(d)
    t = 128 + np.sign(d) * np.where(a > 40, 40 + 28 * np.tanh((a - 40) / 28), a)
    for _ in range(3):
        t = np.clip(t + (128 - t.mean()), 40, 210)
    return np.rint(h).astype(np.uint8), np.rint(t).astype(np.uint8)


def encode(a, q):
    buf = io.BytesIO()
    Image.fromarray(a).save(buf, "WEBP", quality=q, method=4)
    return "data:image/webp;base64," + base64.b64encode(buf.getvalue()).decode()


def decode(uri):
    return np.asarray(Image.open(io.BytesIO(base64.b64decode(uri.split(",", 1)[1]))).convert("L"))


def seam_ratio(a):
    a = a.astype(np.float32)
    out = []
    for ax in (0, 1):
        d = np.abs(a - np.roll(a, 1, ax)).mean(axis=1 - ax)   # d[0] is the wrap pair
        out.append(float(d[0] / d[1:].mean()))
    return out


def shade(h, t, depth=9.0):
    hf = h.astype(np.float32) / 255 * depth
    gx = (np.roll(hf, -1, 1) - np.roll(hf, 1, 1)) / 2
    gy = (np.roll(hf, -1, 0) - np.roll(hf, 1, 0)) / 2
    n = np.stack([-gx, -gy, np.ones_like(hf)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    L = np.array([-0.55, -0.65, 0.52]); L /= np.linalg.norm(L)     # from upper left, low
    lit = 0.35 + 0.65 * np.clip(n @ L, 0, None) / L[2]
    return np.clip(112 * lit * (t.astype(np.float32) / 128), 0, 255).astype(np.uint8)


def previews(outdir, hs, ts):
    os.makedirs(outdir, exist_ok=True)
    sheet = Image.new("L", (1600, 412 * ((COUNT + 3) // 4)), 20)
    dr = ImageDraw.Draw(sheet)
    for i, name in enumerate(NAMES):
        img = Image.fromarray(np.tile(shade(hs[i], ts[i]), (2, 2)))
        img.save(os.path.join(outdir, name + ".png"), compress_level=3)
        x, y = (i % 4) * 400, (i // 4) * 412
        sheet.paste(img.resize((398, 398), Image.LANCZOS), (x + 1, y + 13))
        dr.text((x + 4, y + 1), f"{i} {name}  span {SPAN[i]}", fill=235)
    sheet.save(os.path.join(outdir, "sheet.png"), compress_level=3)


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    out_js = sys.argv[1]
    hs, ts = [], []
    for i, fn in enumerate(LAYERS):
        h, t = finish(*fn(np.random.default_rng(3700 + i)))
        hs.append(h); ts.append(t)
    hstrip, tstrip = np.concatenate(hs), np.concatenate(ts)
    # lossy blocks add ~1 grey level of noise at layer borders: take the first
    # quality (per strip) that still wraps cleanly after decoding
    data, quality = {}, {}
    for key, strip in (("height", hstrip), ("tone", tstrip)):
        for q in (90, 91, 92, 89, 93, 88, 94, 87, 95, 86):
            data[key], quality[key] = encode(strip, q), q
            if max(r for layer in np.split(decode(data[key]), COUNT) for r in seam_ratio(layer)) <= 1.5:
                break
    js = ("window.LCRMaterials={size:%d,names:%s,span:%s,height:'%s',tone:'%s'};"
          % (N, json.dumps(NAMES, separators=(",", ":")).replace('"', "'"),
             json.dumps(SPAN, separators=(",", ":")), data["height"], data["tone"]))
    with open(out_js, "w") as f:
        f.write(js)

    # verify what was actually written
    text = open(out_js).read()
    dh = decode(text.split("height:'")[1].split("'")[0])
    dt = decode(text.split("tone:'")[1].split("'")[0])
    assert dh.shape == (N * COUNT, N) and dt.shape == (N * COUNT, N), (dh.shape, dt.shape)
    assert text.count(";base64,") == 2 and text.endswith("'};")
    print(f"quality {quality}  file {len(text)} bytes")
    dhs, dts = np.split(dh, COUNT), np.split(dt, COUNT)
    for i, name in enumerate(NAMES):
        sh, st = seam_ratio(dhs[i]), seam_ratio(dts[i])
        mean = dts[i].mean()
        inside = ((dts[i] >= 80) & (dts[i] <= 176)).mean()
        p = np.percentile(dhs[i], (1, 99))
        print(f"{name:11s} seam h {sh[0]:.2f}/{sh[1]:.2f} t {st[0]:.2f}/{st[1]:.2f}  "
              f"tone mean {mean:.2f} in80-176 {inside:.3f}  height p1-99 {p[0]:.0f}-{p[1]:.0f}")
        assert max(sh + st) <= 1.5, (name, sh, st)
        assert 124 <= mean <= 132, (name, mean)
    if len(sys.argv) > 2:
        previews(sys.argv[2], dhs, dts)


if __name__ == "__main__":
    main()
