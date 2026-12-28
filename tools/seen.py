"""Which triangles of a building can be seen at all (used by tools/pack-models.py).

The far copy of a building and its shadow must look exactly like the building (owner 2026-12-28: "alakasiz bozuk duran
detaylar var"), so no corner is moved and no roof tile is melted: only triangles that no camera angle of the game shows
are left out. The model is drawn from all round, from low to straight above, and every triangle that wins no picture
point (or only a speck of one) is marked. The shadow map is drawn from the back faces (three.js, front sided materials),
so what the sun sees is looked up on its own.
"""
import math
import numpy as np
from numba import njit
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

SIZE = 200          # picture points across the model: about as big as it is on the screen when the far copy starts to show
CAM_EL = (7, 18, 32, 46, 60, 78)      # degrees over the ground: the game's camera and its slant to the edge of the screen
SUN_EL = (40, 53, 66)            # (renderer.js: the sun stands still at 53; walls are stretched a little, corners and docks are turned)
AROUND = 16


@njit(cache=True)
def _draw(q, tri, back, size, out, total):
    """q: corners as (x, y, depth), depth grows towards the viewer; out: the best count of a triangle, total: all its counts"""
    n = len(tri)
    zb = np.full((size, size), -1e30)
    ib = np.full((size, size), -1, np.int32)
    for t in range(n):
        a, b, c = tri[t]
        x0, y0, z0 = q[a]; x1, y1, z1 = q[b]; x2, y2, z2 = q[c]
        d = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
        if abs(d) < 1e-9 or (d < 0) != back:
            continue
        i0 = max(0, int(math.ceil(min(x0, x1, x2) - .5))); i1 = min(size - 1, int(math.floor(max(x0, x1, x2) - .5)))
        j0 = max(0, int(math.ceil(min(y0, y1, y2) - .5))); j1 = min(size - 1, int(math.floor(max(y0, y1, y2) - .5)))
        for j in range(j0, j1 + 1):
            py = j + .5
            for i in range(i0, i1 + 1):
                px = i + .5
                u = ((px - x0) * (y2 - y0) - (x2 - x0) * (py - y0)) / d
                v = ((x1 - x0) * (py - y0) - (px - x0) * (y1 - y0)) / d
                if u < 0 or v < 0 or u + v > 1:
                    continue
                z = z0 + u * (z1 - z0) + v * (z2 - z0)
                if z > zb[j, i]:
                    zb[j, i] = z; ib[j, i] = t
    cnt = np.zeros(n, np.int32)
    for j in range(size):
        for i in range(size):
            if ib[j, i] >= 0:
                cnt[ib[j, i]] += 1
    for t in range(n):
        total[t] += cnt[t]
        if cnt[t] > out[t]:
            out[t] = cnt[t]


def seen(P, tri, back=False, elevations=CAM_EL):
    """most picture points each triangle ever gets, and all of them together"""
    mid = (P.min(0) + P.max(0)) / 2
    p = P - mid
    k = (SIZE / 2 - 2) / max(1e-6, float(np.sqrt((p * p).sum(1)).max()))
    out = np.zeros(len(tri), np.int32); total = np.zeros(len(tri), np.int64)
    for e, el in enumerate(elevations):
        ce, se = math.cos(math.radians(el)), math.sin(math.radians(el))
        for a in range(AROUND):
            az = (a + (e % 2) * .5) * 2 * math.pi / AROUND
            to = np.array([ce * math.sin(az), se, ce * math.cos(az)])          # towards the viewer
            right = np.array([math.cos(az), 0., -math.sin(az)])
            up = np.cross(to, right)
            q = np.stack([p @ right * k + SIZE / 2, p @ up * k + SIZE / 2, p @ to * k], 1)
            _draw(q, tri, back, SIZE, out, total)
    return out, total


def pieces(P, tri):
    """the loose piece (tile, post, jar) each triangle belongs to"""
    _, at = np.unique(np.round(P * 2048).astype(np.int64), axis=0, return_inverse=True)
    t = at.reshape(-1)[tri]; n = int(t.max()) + 1
    g = coo_matrix((np.ones(len(t) * 2, np.int8), (np.r_[t[:, 0], t[:, 1]], np.r_[t[:, 1], t[:, 2]])), shape=(n, n))
    return connected_components(g, directed=False)[1][t[:, 0]]


def needed(P, tri, piece, back, elevations, loss=.1):
    """what wins more than a single point; a piece that would lose more than a tenth of what is seen of it keeps all"""
    best, total = seen(P, tri, back, elevations)
    keep = best >= 2
    n = int(piece.max()) + 1
    whole, left = np.bincount(piece, total, n), np.bincount(piece, total * keep, n)
    return keep | ((best >= 1) & (left < whole * (1 - loss))[piece])


def masks(P, tri, tails):
    """(far, shadow) marks; tails: triangle counts at the end that the game may leave out (wolf heads, a wall's roof),
    what lies behind them counts as seen too"""
    n = len(tri); far = np.zeros(n, bool); sh = np.zeros(n, bool); piece = pieces(P, tri)
    for cut in [0] + [t for t in tails if t]:
        m = n - cut
        far[:m] |= needed(P, tri[:m], piece[:m], False, CAM_EL)
        sh[:m] |= needed(P, tri[:m], piece[:m], True, SUN_EL)
    return far, sh
