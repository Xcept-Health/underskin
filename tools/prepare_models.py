"""
Prepare BodyParts3D head and hand models (STL, millimetres) for the mirror.

- Head: aligned to MediaPipe's canonical face model frame (centimetres) with a
  least-squares fit on bony landmarks.
- Hands: every bone is expressed in a local frame (Y = proximal-to-distal axis,
  X = thumb side) so it can be stretched between two MediaPipe landmarks at runtime;
  carpals and metacarpals 2-5 are stored in a "palm" frame (affine on wrist / MCP2 / MCP5).
- Meshes are decimated (fast-simplification) and exported as one GLB per layer,
  plus a JSON manifest (labels, jaw pivot, hand metadata).

Usage: python3 tools/prepare_models.py <stl_dir> <output_dir>
"""
import json, sys, os, re
import numpy as np, trimesh, fast_simplification

STL, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)

def load(fid):
    m = trimesh.load(os.path.join(STL, fid + '.stl'), force='mesh')
    m.merge_vertices()
    v = m.vertices / 10.0                        # mm -> cm
    v = np.c_[v[:, 0], v[:, 2], -v[:, 1]]        # BodyParts3D (x, y=posterior, z=up) -> (x, y=up, z=anterior)
    return v, np.asarray(m.faces)

def simplify(v, f, target):
    if len(f) <= target: return v, f
    red = 1 - target / len(f)
    v2, f2 = fast_simplification.simplify(v.astype(np.float32), f.astype(np.int32), target_reduction=red)
    return v2, f2

# --------------------------------------------------------------- head frame
# Least-squares fit (see README): BodyParts3D bony landmarks -> canonical face model (cm)
SX, SY, SZ = 1.17, 1.14, 1.0
src = np.array([[2.71,152.73,15.87],[-2.86,152.72,15.88],[0.42,143.57,17.16],[-0.72,146.48,18.57],[0.07,154.13,17.51],
                [3.8,146.09,11.45],[-3.8,146.09,11.45],[5.97,151.0,13.3],[-6.11,150.98,13.3],[-0.71,155.73,18.23]])
dst = np.array([[3.15,2.6,2.3],[-3.15,2.6,2.3],[0,-8.7,3.7],[0,-4.05,4.2],[0,3.27,4.6],[5.3,-5.9,-0.9],[-5.3,-5.9,-0.9],
                [7.0,0.3,-1.5],[-7.0,0.3,-1.5],[0,4.89,4.85]])
S = np.array([SX, SY, SZ]); T = (dst - src * S).mean(0)
head_tf = lambda v: v * S + T

# --------------------------------------------------------------- part selection
names = {}
for l in open(os.path.join(STL, '..', 'parts_list_e.txt')):
    p = l.rstrip('\n').split('\t')
    if len(p) >= 2: names[p[0].strip('"')] = p[1]
ids = [f[:-4] for f in os.listdir(STL) if f.endswith('.stl')]

def cat(n):
    if 'toe' in n or re.search(r'radius|ulna|vertebra|atlas|^axis|disk|lung|thymus|coronary|papillary|veins|septal|hyoid|levatores|eyebrow', n): return None
    if re.search(r'phalanx|metacarpal|scaphoid|lunate|triquetral|pisiform|trapezi|trapezoid|capitate|hamate', n): return 'hands'
    if re.search(r'mandible|lower .*tooth', n): return 'jaw'
    if re.search(r'tooth|bone|ethmoid|maxilla|vomer', n): return 'skull'
    if re.search(r'eyeball|optic', n): return 'eyes'
    if re.search(r'frontalis|occipitalis|orbicularis|corrugator|levator|zygomaticus|depressor|mentalis|buccinator|risorius|masseter|temporalis|nasalis|procerus', n): return 'muscles'
    if re.search(r'gyrus|gyri|lobule|lobe|insula|cerebell|pons|medulla|midbrain|thalamus|corpus callosum|white matter|hippocampus|caudate|putamen|ventricle', n): return 'brain'
    return None

BUDGET = {'skull': 9000, 'jaw': 9000, 'tooth': 900, 'brain': 7000, 'brain_small': 2000, 'eyes': 3000,
          'muscles': 2500, 'hands': 900}

# French display labels (UI language); the first matching rule wins
def label_of(n):
    rules = [
        (r'^frontal bone', 'Os frontal'), (r'parietal bone', 'Os pariétal'), (r'occipital bone', 'Os occipital'),
        (r'temporal bone', 'Os temporal'), (r'zygomatic bone', 'Os zygomatique (pommette)'), (r'maxilla', 'Maxillaire (mâchoire sup.)'),
        (r'nasal bone', 'Os nasal'), (r'mandible', 'Mandibule (mâchoire inf.)'), (r'central secondary incisor', 'Dents'),
        (r'superior frontal gyrus', 'Lobe frontal'), (r'postcentral gyrus', 'Lobe pariétal'), (r'middle temporal gyrus', 'Lobe temporal'),
        (r'occipital lobe', 'Lobe occipital'), (r'cerebellum', 'Cervelet'), (r'^pons', 'Pont (tronc cérébral)'), (r'medulla', 'Bulbe rachidien'),
        (r'eyeball', 'Globe oculaire'), (r'frontalis', 'Muscle frontal'), (r'temporalis', 'Muscle temporal'),
        (r'orbital part of .*orbicularis oculi', 'Orbiculaire de l’œil'), (r'orbicularis oris', 'Orbiculaire de la bouche'),
        (r'zygomaticus major', 'Grand zygomatique'), (r'superficial part of .*masseter', 'Masséter'),
        (r'depressor anguli', 'Abaisseur de l’angle de la bouche'), (r'nasalis', 'Muscle nasal'), (r'mentalis', 'Muscle mentonnier'),
    ]
    for r, lab in rules:
        if re.search(r, n): return lab
    return None

layers = {k: [] for k in ['skull', 'jaw', 'brain', 'eyes', 'muscles']}
labels = {}
stats = {}
hand_raw = {}

for fid in sorted(ids):
    n = names.get(fid, '')
    c = cat(n)
    if not c: continue
    v, f = load(fid)
    if c != 'hands' and v[:, 1].mean() < 140:      # keep head structures only (BodyParts3D height > 1.40 m)
        continue
    if c == 'hands':
        hand_raw[fid] = (n, v, f); continue
    v = head_tf(v)
    if c in ('skull', 'jaw'): b = BUDGET['tooth'] if 'tooth' in n else BUDGET[c]
    elif c == 'brain': b = BUDGET['brain'] if re.search(r'gyrus|lobe|cerebell|lobule|gyri|white', n) else BUDGET['brain_small']
    else: b = BUDGET[c]
    v, f = simplify(v, f, b)
    sub = 'deep' if re.search(r'white matter|thalamus|hippocampus|caudate|putamen|ventricle|corpus callosum', n) else ''
    layers[c].append((fid, n, v, f, sub))
    stats[c] = stats.get(c, 0) + len(f)
    lab = label_of(n)
    if lab:
        # Label anchor: the most outward surface vertex relative to the head centre
        centre = np.array([0, 1.5, -3.0])
        d = (v - centre)
        cen = v.mean(0)
        score = -np.linalg.norm(v - cen, axis=1) * 0.6 + np.linalg.norm(d, axis=1) * 0.4
        a = v[score.argmax()]
        labels.setdefault(lab, {'layer': 'skull' if c == 'jaw' else c, 'jaw': c == 'jaw', 'anchors': []})
        labels[lab]['anchors'].append([round(float(x), 3) for x in a])

# Jaw pivot: top of the mandibular condyles
md = [x for x in layers['jaw'] if 'mandible' in x[1]][0][2]
top = md[md[:, 1] > md[:, 1].max() - 0.6]
pivot = [0.0, float(top[:, 1].mean()), float(top[:, 2].mean())]

def export_layer(name, items):
    scene = trimesh.Scene()
    for fid, n, v, f, sub in items:
        m = trimesh.Trimesh(v.astype(np.float32), f, process=False)
        scene.add_geometry(m, node_name=f'{fid}|{sub}|{n}', geom_name=fid)
    scene.export(os.path.join(OUT, f'{name}.glb'))

for k, items in layers.items(): export_layer(k, items)

# Head outline: convex hull of skull + jaw + muscles, smoothed and inflated
allv = np.vstack([x[2] for k in ('skull', 'jaw', 'muscles') for x in layers[k]])
hull = trimesh.convex.convex_hull(allv)
for _ in range(3): hull = hull.subdivide()
trimesh.smoothing.filter_taubin(hull, iterations=25)
hull.vertices += hull.vertex_normals * 0.55
hv, hf = simplify(np.asarray(hull.vertices), np.asarray(hull.faces), 6000)
sc = trimesh.Scene(); sc.add_geometry(trimesh.Trimesh(hv.astype(np.float32), hf, process=False), node_name='outline||head outline', geom_name='outline')
sc.export(os.path.join(OUT, 'outline.glb'))

# --------------------------------------------------------------- mains
def pca_axis(v):
    c = v.mean(0); u, s, vt = np.linalg.svd(v - c, full_matrices=False); return c, vt[0]

hands_meta = {}
for side in ('right', 'left'):
    parts = {fid: (n, v, f) for fid, (n, v, f) in hand_raw.items() if f' {side} ' in f' {n} ' or n.startswith(side + ' ') or f'of {side} ' in n}
    thumb_dir = np.array([-1.0, 0, 0]) if side == 'right' else np.array([1.0, 0, 0])   # anatomical position, palms facing forward
    def find(pat): return [k for k, (n, _, _) in parts.items() if re.search(pat, n)]
    def ends(v):
        c, ax = pca_axis(v)
        if ax[1] > 0: ax = -ax                    # distal points down (arms hang in anatomical position)
        t = (v - c) @ ax
        return c + ax * t.min(), c + ax * t.max(), ax
    # palm reference points
    sc = parts[find(r'scaphoid')[0]][1]; lu = parts[find(r'lunate')[0]][1]
    wrist = np.r_[(sc.mean(0) + lu.mean(0)) / 2]; wrist[1] = max(sc[:, 1].max(), lu[:, 1].max()) - 0.25
    def mc_head(k):
        p, d, ax = ends(parts[find(fr'{k} metacarpal')[0]][1]); return d - ax * 0.45
    m2, m5 = mc_head('second'), mc_head('fifth')
    nrm = np.cross(m2 - wrist, m5 - wrist); nrm /= np.linalg.norm(nrm)
    palm_basis = np.c_[m2 - wrist, m5 - wrist, nrm * np.linalg.norm(m2 - wrist)]   # columns
    bones = []
    palm_items = []
    seq = {'thumb': ['first metacarpal', 'proximal phalanx of .* thumb', 'distal phalanx of .* thumb'],
           'index': ['proximal phalanx of .* index', 'middle phalanx of .* index', 'distal phalanx of .* index'],
           'middle': ['proximal phalanx of .* middle', 'middle phalanx of .* middle', 'distal phalanx of .* middle'],
           'ring': ['proximal phalanx of .* ring', 'middle phalanx of .* ring', 'distal phalanx of .* ring'],
           'little': ['proximal phalanx of .* little', 'middle phalanx of .* little', 'distal phalanx of .* little']}
    LM = {'thumb': [1, 2, 3, 4], 'index': [5, 6, 7, 8], 'middle': [9, 10, 11, 12], 'ring': [13, 14, 15, 16], 'little': [17, 18, 19, 20]}
    scene = trimesh.Scene()
    used = set()
    for finger, pats in seq.items():
        for j, pat in enumerate(pats):
            fid = find(pat)[0]; used.add(fid); n, v, f = parts[fid]
            p, d, ax = ends(v)
            X = thumb_dir - ax * (thumb_dir @ ax); X /= np.linalg.norm(X); Z = np.cross(X, ax)
            R = np.c_[X, ax, Z]                          # local -> world
            L = (v - p) @ R                               # local coordinates, Y in [0, length]
            length = float(np.linalg.norm(d - p))
            v2, f2 = simplify(L, f, BUDGET['hands'])
            kind = 'Phalange distale' if 'distal' in n else 'Phalange moyenne' if 'middle phalanx' in n else 'Phalange proximale' if 'proximal' in n else 'Métacarpien'
            scene.add_geometry(trimesh.Trimesh(v2.astype(np.float32), f2, process=False), node_name=f'seg|{fid}|{finger}|{j}', geom_name=fid)
            bones.append({'id': fid, 'name': n, 'label': kind, 'a': LM[finger][j], 'b': LM[finger][j + 1], 'len': round(length, 3)})
    # Rigid palm: carpals + metacarpals 2-5 in the (wrist, MCP2, MCP5, normal) basis
    inv = np.linalg.inv(palm_basis)
    for fid, (n, v, f) in parts.items():
        if fid in used: continue
        L = (v - wrist) @ inv.T
        v2, f2 = simplify(L, f, BUDGET['hands'])
        lab = 'Métacarpien' if 'metacarpal' in n else 'Os du carpe'
        scene.add_geometry(trimesh.Trimesh(v2.astype(np.float32), f2, process=False), node_name=f'palm|{fid}|{lab}', geom_name=fid)
    scene.export(os.path.join(OUT, f'hand_{side}.glb'))
    hands_meta[side] = {'bones': bones, 'palmScale': round(float(np.linalg.norm(m2 - wrist)), 3)}

manifest = {
    'source': 'BodyParts3D, © The Database Center for Life Science, CC BY-SA 2.1 Japan',
    'units': 'cm, repère canonical face model MediaPipe',
    'jawPivot': [round(x, 3) for x in pivot],
    'labels': labels,
    'hands': hands_meta,
    'triangles': stats,
}
json.dump(manifest, open(os.path.join(OUT, 'manifest.json'), 'w'), ensure_ascii=False, indent=1)
print(json.dumps(stats), 'pivot', pivot, 'labels', len(labels))
