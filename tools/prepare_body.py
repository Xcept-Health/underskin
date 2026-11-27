"""
Whole-body BodyParts3D models -> one GLB per organ system + a manifest
(reference points used by the physiology animation, labels).
Frame: centimetres, y up, z anterior, BodyParts3D origin (floor at y ~ 0).
Usage: python3 tools/prepare_body.py <stl_dir> <output_dir>
"""
import json, os, re, sys
import numpy as np, trimesh, fast_simplification
sys.path.insert(0, os.path.dirname(__file__))
from body_categories import categorize

STL, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)
names = {}
for l in open(os.path.join(STL, '..', 'parts_list_e.txt')):
    p = l.rstrip('\n').split('\t')
    if len(p) >= 2: names[p[0].strip('"')] = p[1]

def load(fid):
    m = trimesh.load(os.path.join(STL, fid + '.stl'), force='mesh'); m.merge_vertices()
    v = m.vertices / 10.0
    return np.c_[v[:, 0], v[:, 2], -v[:, 1]], np.asarray(m.faces)

def simplify(v, f, target):
    if len(f) <= target: return v, f
    return fast_simplification.simplify(v.astype(np.float32), f.astype(np.int32), target_reduction=1 - target / len(f))

BUDGET = {'skin': 60000, 'muscle': 520, 'bone': 900, 'tooth': 160, 'brain': 1300, 'eye': 800, 'heart': 1500, 'artery': 1400,
          'vein': 1200, 'lung': 5000, 'diaphragm': 3000, 'gut': 3500, 'liver': 4000, 'kidney': 2000, 'nerve': 1200}
BIG = {'wall of heart': 9000, 'liver': 7000, 'colon, nsn': 6000, 'skin': 60000}
FILE = {'skin': 'skin', 'muscle': 'muscles', 'bone': 'skeleton', 'tooth': 'skeleton', 'brain': 'nervous', 'eye': 'nervous', 'nerve': 'nervous',
        'heart': 'heart', 'artery': 'vessels', 'vein': 'vessels', 'lung': 'respiratory', 'diaphragm': 'respiratory',
        'gut': 'digestive', 'liver': 'digestive', 'kidney': 'urinary'}

groups, info, stats = {}, {}, {}
for fid in sorted(f[:-4] for f in os.listdir(STL) if f.endswith('.stl')):
    n = names.get(fid, ''); c = categorize(n)
    if c == 'skip': continue
    v, f = load(fid)
    v, f = simplify(v, f, BIG.get(n, BUDGET[c]))
    groups.setdefault(FILE[c], []).append((fid, c, n, v, f))
    info[n] = (c, v)
    stats[FILE[c]] = stats.get(FILE[c], 0) + len(f)

for file, items in groups.items():
    sc = trimesh.Scene()
    for fid, c, n, v, f in items:
        sc.add_geometry(trimesh.Trimesh(v.astype(np.float32), f, process=False), node_name=f'{fid}|{c}|{n}', geom_name=fid)
    sc.export(os.path.join(OUT, f'body_{file}.glb'))

def centroid(pat):
    vs = [v for n, (c, v) in info.items() if re.search(pat, n)]
    return np.vstack(vs).mean(0) if vs else None
heart = centroid(r'^wall of heart$')
asc = info.get('ascending aorta', (None, None))[1]
aortic_root = asc[asc[:, 1].argmin()] if asc is not None else heart
brain = centroid(r'gyrus|cerebell')
med = info.get('medulla oblongata', (None, None))[1]
cord_top = med[med[:, 1].argmin()] if med is not None else brain
lungR = centroid(r'of right lung|middle lobe of lung'); lungL = centroid(r'of left lung')
diaph = info['diaphragm'][1] if 'diaphragm' in info else None
eso = info.get('esophagus', (None, None))[1]
gut_start = eso[eso[:, 1].argmax()] if eso is not None else heart
allv = np.vstack([v for c, v in info.values()])
bounds = [allv.min(0).round(2).tolist(), allv.max(0).round(2).tolist()]

LABELS = [
    (r'^wall of heart$', 'Cœur', 'heart'), (r'^upper lobe of right lung$', 'Poumon droit', 'lung'), (r'^upper lobe of left lung$', 'Poumon gauche', 'lung'),
    (r'^liver$', 'Foie', 'liver'), (r'^stomach$', 'Estomac', 'gut'), (r'^spleen$', 'Rate', 'liver'), (r'^pancreas', 'Pancréas', 'liver'),
    (r'^(right|left) kidney$', 'Rein', 'kidney'), (r'^urinary bladder$', 'Vessie', 'kidney'), (r'^colon', 'Côlon', 'gut'), (r'^jejunum$', 'Intestin grêle', 'gut'),
    (r'^arch of aorta$', 'Aorte', 'artery'), (r'^inferior vena cava$', 'Veine cave inférieure', 'vein'), (r'^trachea$', 'Trachée', 'lung'),
    (r'^diaphragm$', 'Diaphragme', 'diaphragm'), (r'^(right|left) femur$', 'Fémur', 'bone'), (r'^(right|left) humerus$', 'Humérus', 'bone'),
    (r'^(right|left) hip bone$', 'Os coxal (bassin)', 'bone'), (r'^body of sternum$', 'Sternum', 'bone'), (r'^(right|left) seventh rib$', 'Côtes', 'bone'),
    (r'^third lumbar vertebra$', 'Colonne vertébrale', 'bone'), (r'^frontal bone$', 'Crâne', 'bone'), (r'^(right|left) tibia$', 'Tibia', 'bone'),
    (r'^(right|left) pectoralis major', 'Grand pectoral', 'muscle'), (r'^(right|left) rectus abdominis$', 'Grand droit de l’abdomen', 'muscle'),
    (r'^(right|left) deltoid', 'Deltoïde', 'muscle'), (r'^(right|left) gluteus maximus$', 'Grand fessier', 'muscle'),
    (r'^(right|left) rectus femoris$', 'Droit fémoral (quadriceps)', 'muscle'), (r'^(right|left) sartorius$', 'Sartorius', 'muscle'),
    (r'^(right|left) gastrocnemius|^lateral head of (right|left) gastrocnemius', 'Gastrocnémien (mollet)', 'muscle'),
    (r'^(right|left) biceps brachii|^long head of (right|left) biceps brachii', 'Biceps brachial', 'muscle'),
    (r'^superior frontal gyrus$', 'Cerveau', 'brain'), (r'^spinal cord|central canal of spinal cord', 'Moelle épinière', 'nerve'),
]
labels = {}
axis_y = (bounds[0][1] + bounds[1][1]) / 2
for n, (c, v) in info.items():
    for pat, lab, layer in LABELS:
        if re.search(pat, n):
            cen = v.mean(0)
            out = v - np.array([0, cen[1], 0]); out[:, 1] *= 0.2
            a = v[(np.linalg.norm(out[:, [0, 2]], axis=1) * 0.7 + out[:, 2] * 0.3).argmax()]
            labels.setdefault(lab, {'layer': layer, 'anchors': []})['anchors'].append([round(float(x), 2) for x in a])

r = lambda a: [round(float(x), 2) for x in a]
# Spinal cord path: vertebra centroids, shifted towards the vertebral canal (behind the vertebral body)
ORD = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth']
spine = []
for kind, cnt in (('cervical', 7), ('thoracic', 12), ('lumbar', 5)):
    for k in range(cnt):
        n = {('cervical', 0): 'atlas', ('cervical', 1): 'axis'}.get((kind, k), f'{ORD[k]} {kind} vertebra')
        if n in info:
            v = info[n][1]; c = v.mean(0); back = v[:, 2].min(); spine.append(r([0.0, c[1], (c[2] + back) / 2 + 0.3]))

manifest = {'source': 'BodyParts3D, © DBCLS, CC BY-SA 2.1 Japon', 'bounds': bounds, 'triangles': stats,
            'centers': {'heart': r(heart), 'aorticRoot': r(aortic_root), 'brain': r(brain), 'cordTop': r(cord_top),
                        'lungR': r(lungR), 'lungL': r(lungL), 'gutStart': r(gut_start),
                        'diaphragm': r(diaph.mean(0)) if diaph is not None else r(heart)},
            'spine': spine,
            'labels': labels}
json.dump(manifest, open(os.path.join(OUT, 'body_manifest.json'), 'w'), ensure_ascii=False, indent=1)
print(json.dumps(stats), 'total', sum(stats.values()), 'labels', len(labels))
print('heart', r(heart), 'root', r(aortic_root), 'bounds', bounds)
