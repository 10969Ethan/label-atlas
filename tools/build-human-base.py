"""Prepare the MakeHuman CC0 base mesh for the 3D fitting room.

Input : MakeHuman base.obj (CC0, https://github.com/makehumancommunity/makehuman,
        makehuman/data/3dobjs/base.obj)
Output: assets/fit/human/base-mesh.bin + base-mesh.json
        - positions in cm (floor at y=0, +z = front), quantised to int16 (1/50 cm)
        - triangle indices (uint16)
        - two bone influences per vertex (uint8 ids, uint8 weight of the first)
        - base joints and torso cross-section stations used by human.js to fit the mesh
Usage : python3 tools/build-human-base.py path/to/base.obj [m|f path/to/targets/macrodetails]
        With a sex and MakeHuman's macrodetails folder (CC0 targets) the neutral base is morphed into a
        young adult male or female (the three race targets mixed equally, plus some "ideal proportions")
        and written as base-mesh-m / base-mesh-f. The viewer draws its own mannequin head (drape.js),
        so the face of this mesh is never shown.
"""
import json, sys, os, numpy as np
from scipy.spatial import ConvexHull

src = sys.argv[1] if len(sys.argv) > 1 else 'base.obj'
V, groups, cur = [], {}, None
for line in open(src):
    if line.startswith('v '): V.append([float(x) for x in line.split()[1:4]])
    elif line.startswith('g '): cur = line.split()[1]
    elif line.startswith('f '): groups.setdefault(cur, []).append([int(t.split('/')[0]) - 1 for t in line.split()[1:]])
V = np.array(V)
SEX = sys.argv[2] if len(sys.argv) > 2 else None
if SEX:
    tdir = sys.argv[3]
    def apply_target(path, w):
        for line in open(path):
            if not line.strip() or line.startswith('#'): continue
            i, dx, dy, dz = line.split()[:4]; V[int(i)] += w * np.array([float(dx), float(dy), float(dz)])
    g = 'male' if SEX == 'm' else 'female'
    for race in ('african', 'asian', 'caucasian'): apply_target(os.path.join(tdir, f'{race}-{g}-young.target'), 1 / 3)
    apply_target(os.path.join(tdir, 'proportions', f'{g}-young-averagemuscle-averageweight-idealproportions.target'), 0.6)
body_faces = groups['body'] + groups.get('helper-l-eye', []) + groups.get('helper-r-eye', [])
used = sorted(set(i for f in body_faces for i in f))
floor = V[sorted(set(i for f in groups['body'] for i in f)), 1].min()
V = (V - [0, floor, 0]) * 10.0                                   # dm -> cm, floor at 0
def joint(n): idx = sorted(set(i for f in groups[n] for i in f)); return V[idx].mean(0)
remap = {o: n for n, o in enumerate(used)}
P = V[used]
tris = []
for f in body_faces:
    f = [remap[i] for i in f]
    for k in range(1, len(f) - 1): tris.append([f[0], f[k], f[k + 1]])
tris = np.array(tris)
H = P[:, 1].max()
eye_verts = set(remap[i] for g in ('helper-l-eye', 'helper-r-eye') for f in groups.get(g, []) for i in f)

J = {}
for side, s in (('l', 1), ('r', -1)):
    J[side] = dict(shoulder=joint(f'joint-{side}-shoulder'), elbow=joint(f'joint-{side}-elbow'), wrist=joint(f'joint-{side}-hand'),
                   tip=joint(f'joint-{side}-finger-3-4'), hip=joint(f'joint-{side}-upper-leg'), knee=joint(f'joint-{side}-knee'),
                   ankle=joint(f'joint-{side}-ankle'), toe=joint(f'joint-{side}-foot-2'))
pelvis, neck, headJ = joint('joint-pelvis'), joint('joint-neck'), joint('joint-head')
crotch = P[(abs(P[:, 0]) < 1.0) & (P[:, 1] > 60) & (P[:, 1] < 100), 1].min()

# ---- bones: 0 torso, 1 head, 2-4 L arm (upper, fore, hand), 5-7 R arm, 8-10 L leg (thigh, shin, foot), 11-13 R leg
def seg(p, a, b):
    ab = b - a; t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1)
    return t, np.linalg.norm(p - (a + np.outer(t, ab)), axis=1)
def smooth(e0, e1, x): t = np.clip((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t)
n = len(P); W = np.zeros((n, 14))
x, y = P[:, 0], P[:, 1]
side_l = x > 0
# arms: beyond the shoulder along the arm, and close to the arm axis
arm_w = np.zeros(n)
for side, b0, sgn in (('l', 2, 1), ('r', 5, -1)):
    j = J[side]; dU = (j['elbow'] - j['shoulder']); dU /= np.linalg.norm(dU)
    rel = P - j['shoulder']; u = rel @ dU; perp = np.linalg.norm(rel - np.outer(u, dU), axis=1)
    on = (np.sign(x) == sgn)
    w = smooth(-3.5, 3.0, u) * (1 - smooth(9.0, 12.0, perp)) * on
    # hand/forearm region far down the arm is always arm
    t2, d2 = seg(P, j['elbow'], j['tip']); w = np.maximum(w, ((d2 < 9) & on & (u > 8)).astype(float))
    arm_w = np.where(on, w, arm_w)
    tu, _ = seg(P, j['shoulder'], j['elbow']); tf, _ = seg(P, j['elbow'], j['wrist'])
    ue = np.linalg.norm(j['elbow'] - j['shoulder']); uw = ue + np.linalg.norm(j['wrist'] - j['elbow'])
    # arc position along the arm
    along = np.where(np.linalg.norm(P - j['elbow'], axis=1) < np.linalg.norm(P - j['shoulder'], axis=1), ue + ((P - j['elbow']) @ ((j['wrist'] - j['elbow']) / (uw - ue))), u)
    fore = smooth(ue - 3, ue + 3, along); hand = smooth(uw - 2, uw + 1.5, along)
    W[:, b0] += w * (1 - fore); W[:, b0 + 1] += w * fore * (1 - hand); W[:, b0 + 2] += w * hand
# legs: below a crease running from the crotch up to the outer hip
leg_w = np.zeros(n)
for side, b0, sgn in (('l', 8, 1), ('r', 11, -1)):
    j = J[side]; on = (np.sign(x) == sgn) & (arm_w < 0.5)
    crease = crotch + np.abs(x) * 0.42
    w = (1 - smooth(crease - 4, crease + 3, y)) * on
    leg_w = np.where(on, w, leg_w)
    knee = smooth(j['knee'][1] + 4, j['knee'][1] - 4, y); foot = smooth(j['ankle'][1] + 1, j['ankle'][1] - 3, y) * (1 - smooth(0, 6, np.abs(P[:, 2] - j['ankle'][2]) - 8) * 0)
    W[:, b0] += w * (1 - knee); W[:, b0 + 1] += w * knee * (1 - foot); W[:, b0 + 2] += w * foot
rest = 1 - W.sum(1)
headw = smooth(neck[1] - 2, neck[1] + 5, y)
W[:, 0] += rest * (1 - headw); W[:, 1] += rest * headw
for v in eye_verts: W[v] = 0; W[v, 1] = 1
# smooth along the mesh a little so blends follow the surface
adj = [[] for _ in range(n)]
for a, b, c in tris: adj[a] += [b, c]; adj[b] += [a, c]; adj[c] += [a, b]
adj = [np.unique(a) for a in adj]
for _ in range(4):
    W = 0.5 * W + 0.5 * np.array([W[a].mean(0) for a in adj])
W /= W.sum(1, keepdims=True)
order = np.argsort(-W, axis=1)[:, :2]
w0 = W[np.arange(n), order[:, 0]]; w1 = W[np.arange(n), order[:, 1]]
wn = w0 / (w0 + w1)

# ---- torso stations: convex-hull girth of torso-dominant vertices
tor = (order[:, 0] == 0) & (wn > 0.6)
def girth(yv, band=2.0):
    s = P[tor & (np.abs(y - yv) < band)][:, [0, 2]]
    if len(s) < 8: return None
    h = ConvexHull(s); pts = s[h.vertices]
    return dict(C=float(np.sum(np.linalg.norm(np.roll(pts, -1, 0) - pts, axis=1))), a=float(np.abs(s[:, 0]).max()), zf=float(s[:, 1].max()), zb=float(s[:, 1].min()))
ys = np.arange(round(crotch) + 1, round(neck[1]) + 1, 1.0)
G = {float(v): girth(v) for v in ys}
hipY = max((v for v in ys if 80 < v < 96 and G[v]), key=lambda v: G[v]['C'])
waistY = min((v for v in ys if hipY + 6 < v < 115 and G[v]), key=lambda v: G[v]['C'])
chestY = max((v for v in ys if 112 < v < 124 and G[v]), key=lambda v: G[v]['zf'])
def limb_girth(a, b, t, ids):
    ab = b - a; L = np.linalg.norm(ab); d = ab / L
    rel = P[ids] - a; u = rel @ d; m = np.abs(u - t * L) < 2.0
    s = rel[m] - np.outer(u[m], d)
    # project onto a plane perpendicular to the bone
    e1 = np.cross(d, [0, 0, 1.0]); e1 /= np.linalg.norm(e1); e2 = np.cross(d, e1)
    q = np.c_[s @ e1, s @ e2]; h = ConvexHull(q); pts = q[h.vertices]
    return float(np.sum(np.linalg.norm(np.roll(pts, -1, 0) - pts, axis=1)))
lj = J['l']; ids = lambda b: np.where((order[:, 0] == b) & (wn > 0.8))[0]
meas = dict(
    height=float(H), crotch=float(crotch), hip=G[hipY]['C'], hipY=float(hipY), waist=G[waistY]['C'], waistY=float(waistY),
    chest=G[chestY]['C'], chestY=float(chestY), shoulder=float(2 * lj['shoulder'][0] + 6.5), neck=float(np.pi * 2 * np.abs(P[(np.abs(y - neck[1] - 3) < 1.5) & (np.abs(x) < 9), 0]).max() * 0.95),
    thigh=limb_girth(lj['hip'], lj['knee'], 0.18, ids(8)), knee=limb_girth(lj['hip'], lj['knee'], 0.96, ids(8)),
    calf=limb_girth(lj['knee'], lj['ankle'], 0.3, ids(9)), ankle=limb_girth(lj['knee'], lj['ankle'], 0.9, ids(9)),
    bicep=limb_girth(lj['shoulder'], lj['elbow'], 0.45, ids(2)), elbow=limb_girth(lj['shoulder'], lj['elbow'], 0.95, ids(2)),
    forearm=limb_girth(lj['elbow'], lj['wrist'], 0.25, ids(3)), wrist=limb_girth(lj['elbow'], lj['wrist'], 0.92, ids(3)),
)
meta = dict(
    source='MakeHuman base.obj (CC0) — https://github.com/makehumancommunity/makehuman', vertices=n, triangles=len(tris), posScale=50,
    joints=dict(pelvis=pelvis.round(2).tolist(), neck=neck.round(2).tolist(), head=headJ.round(2).tolist(),
                **{f'{k}_{s}': v.round(2).tolist() for s in ('l', 'r') for k, v in J[s].items()}),
    measures={k: round(v, 2) for k, v in meas.items()},
    torso=[[float(v), round(G[v]['C'], 2), round(G[v]['a'], 2), round(G[v]['zf'], 2), round(G[v]['zb'], 2)] for v in ys if G[v]],
)
out = '/'.join(__file__.split('/')[:-2] or ['.']) + '/assets/fit/human/'
name = 'base-mesh' + ('-' + SEX if SEX else '')
q = np.round(P * 50).astype(np.int16)
with open(out + name + '.bin', 'wb') as fh:
    fh.write(q.tobytes()); fh.write(tris.astype(np.uint16).tobytes())
    fh.write(order.astype(np.uint8).tobytes()); fh.write(np.round(wn * 255).astype(np.uint8).tobytes())
json.dump(meta, open(out + name + '.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print(json.dumps(meta['measures'], ensure_ascii=False)); print('bytes', q.nbytes + tris.size * 2 + n * 3)
