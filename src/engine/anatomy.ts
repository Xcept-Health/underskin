import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { materialsFor, occluderMaterial } from './materials';
import { muscleType } from './facs';

export interface LabelDef { name: string; layer: string; jaw: boolean; anchors: THREE.Vector3[] }
export interface HandBoneMeta { id: string; name: string; label: string; a: number; b: number; len: number }
export interface Manifest {
  source: string;
  jawPivot: [number, number, number];
  labels: Record<string, { layer: string; jaw: boolean; anchors: [number, number, number][] }>;
  hands: Record<'right' | 'left', { bones: HandBoneMeta[]; palmScale: number }>;
}

/** An anatomical mesh with its tone (colour family), layer, BodyParts3D id and source name. */
export interface Part { mesh: THREE.Mesh; tone: string; layer: string; id: string; name: string }

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const BASE = import.meta.env.BASE_URL + 'models/';

/** Load a GLB and return its meshes with geometry baked to Float32 in the file frame (de-quantized). */
export async function loadGLB(file: string): Promise<{ name: string; geo: THREE.BufferGeometry }[]> {
  // Hosted/single-file builds embed models as base64 in models.js (some hosts do not serve .glb).
  const packed = (globalThis as unknown as { __USK_MODELS?: Record<string, string> }).__USK_MODELS?.[file];
  const gltf = packed
    ? await new Promise<Awaited<ReturnType<typeof loader.loadAsync>>>((res, rej) => {
        const bin = Uint8Array.from(atob(packed), (c) => c.charCodeAt(0));
        loader.parse(bin.buffer, '', res, rej);
      })
    : await loader.loadAsync(BASE + file);
  gltf.scene.updateMatrixWorld(true);
  const out: { name: string; geo: THREE.BufferGeometry }[] = [];
  gltf.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const src = m.geometry, pos = src.attributes.position;
    const g = new THREE.BufferGeometry();
    const P = new Float32Array(pos.count * 3);
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld); P.set([v.x, v.y, v.z], i * 3); }
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    if (src.index) g.setIndex(Array.from(src.index.array as ArrayLike<number>));
    g.computeVertexNormals();
    // Use the parent node name when the mesh is a child of the named node.
    const name = (m.name.includes('|') ? m.name : m.parent?.name) || m.name;
    out.push({ name, geo: g });
  });
  return out;
}

function smooth(e0: number, e1: number, x: number) { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); }

/** Per-vertex jaw weight: how much a structure follows the mandible (e.g. lower-face muscles). */
function jawWeight(name: string, y: number, pivotY: number): number {
  if (/masseter/.test(name)) return smooth(pivotY - 1.0, pivotY - 6.0, y);
  if (/temporalis/.test(name)) return smooth(pivotY - 1.0, pivotY - 3.5, y) * 0.8;
  if (/orbicularis_oris|orbicularis oris/.test(name)) return smooth(-3.95, -4.6, y);
  if (/depressor|mentalis|platysma/.test(name)) return smooth(-3.9, -5.6, y);
  if (/buccinator|risorius/.test(name)) return smooth(-3.6, -5.2, y) * 0.7;
  if (/zygomaticus|levator_anguli|levator anguli/.test(name)) return smooth(-3.6, -4.6, y) * 0.5;
  return 0;
}

function setRig(g: THREE.BufferGeometry, idx: (x: number, y: number, z: number) => [number, number]) {
  const p = g.attributes.position, I = new Float32Array(p.count), W = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) { const [a, b] = idx(p.getX(i), p.getY(i), p.getZ(i)); I[i] = a; W[i] = b; }
  g.setAttribute('rigIdx', new THREE.BufferAttribute(I, 1));
  g.setAttribute('rigW', new THREE.BufferAttribute(W, 1));
}

function toneFor(layer: string, name: string, sub: string): string {
  if (layer === 'skull' || layer === 'jaw') return /tooth/.test(name) ? 'tooth' : 'bone';
  if (layer === 'brain' && /pons|medulla|midbrain|peduncle/.test(name)) return 'deep';
  if (layer === 'brain') return sub === 'deep' && !/white_matter|white matter/.test(name) ? 'deep' : /cerebell|pons|medulla|midbrain/.test(name) ? 'cereb' : 'brain';
  if (layer === 'eyes') return /eyeball/.test(name) ? 'eye' : 'nerve';
  if (layer === 'muscles') return 'muscle';
  return 'outline';
}

export interface Anatomy {
  root: THREE.Group;
  groups: Record<string, THREE.Group>;
  parts: Part[];
  occluder: THREE.Mesh;
  outlineBox: THREE.Box3;
  labels: LabelDef[];
  manifest: Manifest;
  pivot: THREE.Vector3;
  eyeCenters: [THREE.Vector3, THREE.Vector3];
  handGeos: Record<'right' | 'left', { name: string; geo: THREE.BufferGeometry }[]>;
}

export async function loadAnatomy(onProgress: (t: string) => void): Promise<Anatomy> {
  const embedded = (globalThis as unknown as { __USK_MANIFEST?: Manifest }).__USK_MANIFEST;
  const manifest: Manifest = embedded ?? await (await fetch(BASE + 'manifest.json')).json();
  const pivot = new THREE.Vector3(...manifest.jawPivot);
  const root = new THREE.Group();
  const groups: Record<string, THREE.Group> = {};
  for (const k of ['skull', 'brain', 'muscles', 'eyes', 'outline']) { groups[k] = new THREE.Group(); groups[k].name = k; root.add(groups[k]); }
  const parts: Part[] = [];
  const eyeAcc = [new THREE.Vector3(), new THREE.Vector3()], eyeN = [0, 0];

  const files: [string, string][] = [['skull', 'skull'], ['jaw', 'skull'], ['brain', 'brain'], ['eyes', 'eyes'], ['muscles', 'muscles'], ['outline', 'outline']];
  let outlineGeo: THREE.BufferGeometry | null = null;
  for (const [file, layer] of files) {
    onProgress(`Chargement des modèles 3D : ${file}…`);
    for (const { name, geo } of await loadGLB(file + '.glb')) {
      const [id, sub = '', label = name] = name.split('|');
      const tone = toneFor(file, label, sub);
      if (file === 'jaw') setRig(geo, () => [1, 1]);
      else if (file === 'muscles') {
        setRig(geo, (_x, y) => [1, jawWeight(label, y, pivot.y)]);
        const t = muscleType(label), pos = geo.attributes.position, A = new Float32Array(pos.count);
        if (t) for (let i = 0; i < pos.count; i++) A[i] = t * 2 + (pos.getX(i) > 0 ? 0 : 1);
        geo.setAttribute('actId', new THREE.BufferAttribute(A, 1));
      }
      else if (file === 'outline') setRig(geo, (_x, y) => [1, smooth(pivot.y - 3.0, pivot.y - 7.5, y) * 0.85]);
      else if (/eyeball/.test(label)) {
        const p = geo.attributes.position;
        for (let i = 0; i < p.count; i++) { const s = p.getX(i) > 0 ? 0 : 1; eyeAcc[s].x += p.getX(i); eyeAcc[s].y += p.getY(i); eyeAcc[s].z += p.getZ(i); eyeN[s]++; }
        setRig(geo, (x) => [x > 0 ? 2 : 3, 1]);
      } else setRig(geo, () => [0, 0]);
      const mesh = new THREE.Mesh(geo, materialsFor(tone).xray);
      mesh.name = id; mesh.frustumCulled = false;
      groups[layer].add(mesh);
      mesh.userData.partIndex = parts.length;
      parts.push({ mesh, tone, layer, id, name: label });
      if (file === 'outline') outlineGeo = geo;
    }
  }
  const eyeCenters: [THREE.Vector3, THREE.Vector3] = [eyeAcc[0].divideScalar(eyeN[0] || 1), eyeAcc[1].divideScalar(eyeN[1] || 1)];

  const occluder = new THREE.Mesh(outlineGeo!, occluderMaterial);
  occluder.renderOrder = -10; occluder.frustumCulled = false;
  root.add(occluder);
  outlineGeo!.computeBoundingBox();

  const labels: LabelDef[] = Object.entries(manifest.labels).map(([name, l]) => ({
    name, layer: l.layer, jaw: l.jaw, anchors: l.anchors.map((a) => new THREE.Vector3(...a)),
  }));

  onProgress('Chargement des modèles 3D : mains…');
  const handGeos = {
    right: await loadGLB('hand_right.glb'),
    left: await loadGLB('hand_left.glb'),
  };
  return { root, groups, parts, occluder, outlineBox: outlineGeo!.boundingBox!.clone(), labels, manifest, pivot, eyeCenters, handGeos };
}

export function applyLook(parts: Part[], look: 'xray' | 'solid') {
  for (const p of parts) { const m = materialsFor(p.tone); p.mesh.material = look === 'xray' ? m.xray : m.solid; }
}
