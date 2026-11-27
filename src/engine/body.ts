import * as THREE from 'three';
import { loadGLB, type Part, type LabelDef } from './anatomy';
import { materialsFor } from './materials';

export type BodyLayer = 'skin' | 'muscles' | 'skeleton' | 'organs' | 'circulation' | 'nervous';
export interface BodyManifest {
  bounds: [[number, number, number], [number, number, number]];
  centers: Record<'heart' | 'aorticRoot' | 'brain' | 'cordTop' | 'lungR' | 'lungL' | 'gutStart' | 'diaphragm', [number, number, number]>;
  spine: [number, number, number][];
  labels: Record<string, { layer: string; anchors: [number, number, number][] }>;
}
export interface Body {
  root: THREE.Group;
  groups: Record<BodyLayer, THREE.Group>;
  parts: Part[];
  labels: LabelDef[];
  manifest: BodyManifest;
  box: THREE.Box3;
}

// BodyParts3D category -> (layer, tone, physiology kind)
const KIND = { none: 0, heart: 1, lung: 2, diaphragm: 3, rib: 4, artery: 5, vein: 6, nerve: 7, gut: 8, brain: 9 };
const CAT: Record<string, [BodyLayer, string, number]> = {
  skin: ['skin', 'skin', KIND.none], muscle: ['muscles', 'muscle', KIND.none], bone: ['skeleton', 'bone', KIND.none], tooth: ['skeleton', 'tooth', KIND.none],
  heart: ['circulation', 'heart', KIND.heart], artery: ['circulation', 'artery', KIND.artery], vein: ['circulation', 'vein', KIND.vein],
  lung: ['organs', 'lung', KIND.lung], diaphragm: ['organs', 'muscle', KIND.diaphragm], gut: ['organs', 'gut', KIND.gut],
  liver: ['organs', 'liver', KIND.none], kidney: ['organs', 'kidney', KIND.none],
  nerve: ['nervous', 'nerveB', KIND.nerve], brain: ['nervous', 'brainB', KIND.brain], eye: ['nervous', 'eye', KIND.none],
};
const BASE = import.meta.env.BASE_URL + 'models/';

function setPhys(g: THREE.BufferGeometry, fn: (p: THREE.Vector3) => [number, number, THREE.Vector3]) {
  const pos = g.attributes.position, K = new Float32Array(pos.count), D = new Float32Array(pos.count), C = new Float32Array(pos.count * 3);
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i); const [k, d, c] = fn(p);
    K[i] = k; D[i] = d; C[i * 3] = c.x; C[i * 3 + 1] = c.y; C[i * 3 + 2] = c.z;
  }
  g.setAttribute('physKind', new THREE.BufferAttribute(K, 1));
  g.setAttribute('physD', new THREE.BufferAttribute(D, 1));
  g.setAttribute('physC', new THREE.BufferAttribute(C, 3));
}

export async function loadBody(progress: (t: string) => void): Promise<Body> {
  const embedded = (globalThis as unknown as { __USK_BODY?: BodyManifest }).__USK_BODY;
  const manifest: BodyManifest = embedded ?? await (await fetch(BASE + 'body_manifest.json')).json();
  const V = (a: [number, number, number]) => new THREE.Vector3(...a);
  const c = Object.fromEntries(Object.entries(manifest.centers).map(([k, v]) => [k, V(v)])) as Record<keyof BodyManifest['centers'], THREE.Vector3>;
  const root = new THREE.Group(); root.name = 'body';
  const groups = Object.fromEntries((['skin', 'muscles', 'skeleton', 'organs', 'circulation', 'nervous'] as BodyLayer[])
    .map((k) => { const g = new THREE.Group(); g.name = k; root.add(g); return [k, g]; })) as Record<BodyLayer, THREE.Group>;
  const parts: Part[] = [];
  const thorax = c.heart.clone().setX(0);

  for (const file of ['skin', 'skeleton', 'muscles', 'respiratory', 'heart', 'vessels', 'digestive', 'urinary', 'nervous']) {
    progress(`Corps entier : ${file}…`);
    for (const { name, geo } of await loadGLB('body_' + file + '.glb')) {
      const [id, cat, label = name] = name.split('|');
      const def = CAT[cat]; if (!def) continue;
      const [layer, tone, kind] = def;
      const n = label.replace(/_/g, ' ');
      let k = kind;
      if (cat === 'bone' && /rib$|sternum|costal cartilage|manubrium|xiphoid/.test(n)) k = KIND.rib;
      if (cat === 'lung' && /trachea|bronch|larynx|cartilage/.test(n)) k = KIND.none;
      if (cat === 'eye' || /optic/.test(n)) k = cat === 'eye' ? KIND.none : KIND.nerve;
      setPhys(geo, (p) => {
        switch (k) {
          case KIND.heart: return [k, 0, c.heart];
          case KIND.lung: return [k, 0, p.x < 0 ? c.lungR : c.lungL];
          case KIND.diaphragm: return [k, 0, c.diaphragm];
          case KIND.rib: return [k, 0, new THREE.Vector3(0, p.y, thorax.z - 2)];
          case KIND.artery: return [k, p.distanceTo(c.aorticRoot), c.heart];
          case KIND.vein: return [k, p.distanceTo(c.heart), c.heart];
          case KIND.nerve: return [k, Math.max(0, c.cordTop.y - p.y), c.cordTop];
          case KIND.gut: return [k, p.distanceTo(c.gutStart), c.gutStart];
          case KIND.brain: return [k, p.x * 3.1 + p.y * 1.7 + p.z * 2.3, c.brain];
          default: return [0, 0, c.heart];
        }
      });
      const mesh = new THREE.Mesh(geo, materialsFor(tone).xray);
      mesh.name = id; mesh.frustumCulled = false;
      mesh.userData.partIndex = parts.length;
      groups[layer].add(mesh);
      parts.push({ mesh, tone, layer, id, name: label });
    }
  }

  // The spinal cord is missing from the dataset: rebuild it along the vertebral canal.
  const sp = [c.cordTop.clone(), ...manifest.spine.map(V).filter((p) => p.y < c.cordTop.y - 0.5)];
  const cordEnd = sp.findIndex((p) => p.y < 104); // the cord ends around L1-L2; the cauda equina continues below
  const cordPts = sp.slice(0, cordEnd > 2 ? cordEnd + 1 : sp.length);
  const cord = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cordPts), 160, 0.55, 12, false);
  const cauda = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(sp.slice(Math.max(0, cordPts.length - 2))), 60, 0.32, 8, false);
  for (const [g, nm] of [[cord, 'spinal_cord'], [cauda, 'cauda_equina']] as const) {
    setPhys(g, (p) => [KIND.nerve, Math.max(0, c.cordTop.y - p.y), c.cordTop]);
    const mesh = new THREE.Mesh(g, materialsFor('nerveB').xray); mesh.frustumCulled = false;
    mesh.userData.partIndex = parts.length; groups.nervous.add(mesh);
    parts.push({ mesh, tone: 'nerveB', layer: 'nervous', id: nm, name: nm });
  }

  const labels: LabelDef[] = Object.entries(manifest.labels).filter(([n]) => n !== 'Moelle épinière').map(([name, l]) => ({ name, layer: l.layer, jaw: false, anchors: l.anchors.map((a) => V(a)) }));
  labels.push({ name: 'Moelle épinière', layer: 'nerve', jaw: false, anchors: [cordPts[Math.floor(cordPts.length * 0.45)].clone().add(new THREE.Vector3(0, 0, -0.6))] });
  const box = new THREE.Box3(V(manifest.bounds[0]), V(manifest.bounds[1]));
  return { root, groups, parts, labels, manifest, box };
}

/** Label layer -> peel depth (hides labels of removed layers). */
export const BODY_LABEL_DEPTH: Record<string, number> = { muscle: 1, bone: 2, lung: 3, gut: 3, liver: 3, kidney: 3, diaphragm: 3, heart: 4, artery: 4, vein: 4, nerve: 4, brain: 4 };
export const BODY_LABEL_LAYER: Record<string, BodyLayer> = { muscle: 'muscles', bone: 'skeleton', lung: 'organs', gut: 'organs', liver: 'organs', kidney: 'organs', diaphragm: 'organs', heart: 'circulation', artery: 'circulation', vein: 'circulation', nerve: 'nervous', brain: 'nervous' };
