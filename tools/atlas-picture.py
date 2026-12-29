# Ötüken - the picture of an imported building (tools/import-models.mjs): stdin the file's webp, stdout: width, height (uint32), the pixels
# as they came (RGB, for the importer to tell stone from wood). A thousand small pieces share one 512 picture with black between
# them: the black is filled with the colour of the nearest piece (it bled into the walls seen from afar), the picture is drawn twice as
# large and the edges of ornaments and seams made crisp. The grain of stone, wood and cloth comes from tools/make-detail.py.
import sys, io
import numpy as np
from PIL import Image
from scipy import ndimage as nd
# With "new <roof colour>" the input begins with a byte per pixel (1 earth of a yard, 2 cloth, 3 roof, 4 roof of boards) and only the new webp comes out: the ornaments of the
# roofs become quiet, tone on tone (owner 2026-12-28: "çok yoran çatı detayları"), the earth loses the dark prints of the paving.
raw = sys.stdin.buffer.read(); k = raw.rindex(b'RIFF', 0, raw.index(b'WEBP')); mask = np.frombuffer(raw[:k], np.uint8); src = Image.open(io.BytesIO(raw[k:])).convert('RGB')
if len(sys.argv) < 2: sys.stdout.buffer.write(src.size[0].to_bytes(4, 'little') + src.size[1].to_bytes(4, 'little') + src.tobytes()); sys.exit()
a = np.asarray(src).astype(np.float32)
hole = nd.binary_opening(a.max(2) < 9, iterations=1)
if hole.any() and not hole.all():
    ix = nd.distance_transform_edt(hole, return_distances=False, return_indices=True); f = a[ix[0], ix[1]]
else: f = a
mask = mask.reshape(a.shape[:2])
def quiet(f, m, sig, keep):
    q = m.astype(np.float32); d = nd.gaussian_filter(q, sig) + 1e-4; mean = np.stack([nd.gaussian_filter(f[..., c] * q, sig) / d for c in range(3)], 2); return np.where(m[..., None], mean + (f - mean) * keep, f)
hi, lo = f.max(2), f.min(2); blue = (f[..., 2] >= hi) & (hi > 115) & (hi - lo > .55 * hi) & (f[..., 0] < f[..., 1]); on = mask >= 2
if blue.any():   # (the dark sign on the owner's cloth: nearly the cloth's own colour)
    ds, ix = nd.distance_transform_edt(~blue, return_indices=True); dark = on & ~blue & (ds < 14) & (hi < 120) & (nd.uniform_filter(blue.astype(np.float32), 25) > .2); f = np.where(dark[..., None], f * .3 + f[ix[0], ix[1]] * .7, f); blue = blue | dark
f = quiet(f, on & ~blue, 9, .42); f = quiet(f, mask == 1, 16, .22)
# the roofs in the colour of their kind (import-models.mjs ROOF): one calm matt tone, a trace of the tiles, ribs and ornaments left
rh = sys.argv[2]; rc = np.array([int(rh[i:i + 2], 16) for i in (0, 2, 4)] if rh != '-' else (0, 0, 0), np.float32); L = f @ np.array([.299, .587, .114], np.float32)
for v, keep, mix in ((3, .3, .92), (4, .5, .62)) if rh != '-' else ():
    m = (mask == v) & ~blue
    if m.any(): tone = np.clip(1 + (L / max(1., float(np.median(L[m]))) - 1) * keep, .72, 1.24); f = np.where(m[..., None], f * (1 - mix) + rc * tone[..., None] * mix, f)
w, h = src.size; big = np.asarray(Image.fromarray(f.astype(np.uint8)).resize((w * 2, h * 2), Image.LANCZOS)).astype(np.float32)
# a soft step between two colours becomes a short one; a flat painted surface is left as it is
lo, hi = nd.minimum_filter(big, (5, 5, 1)), nd.maximum_filter(big, (5, 5, 1)); d = hi - lo; t = np.clip((big - lo) / np.maximum(d, 1), 0, 1); s = t * t * (3 - 2 * t); s = s * s * (3 - 2 * s)
k = np.clip((d.max(2, keepdims=True) - 26) / 60, 0, 1) * .8; out = big + (lo + s * d - big) * k
buf = io.BytesIO(); Image.fromarray(np.clip(out + .5, 0, 255).astype(np.uint8)).save(buf, 'WEBP', quality=66, method=6)
sys.stdout.buffer.write(buf.getvalue())
