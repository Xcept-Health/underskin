import * as THREE from 'three';
import type { Anatomy, HandBoneMeta } from './anatomy';
import { materialsFor } from './materials';

/**
 * BodyParts3D hand bones driven by the 21 MediaPipe hand landmarks.
 * - Phalanges and the first metacarpal are stretched between two landmarks (Y = bone axis, X = thumb side).
 * - Carpals and metacarpals 2-5 move as a rigid block: affine transform from wrist / index MCP / little-finger MCP.
 */
interface Seg { mesh: THREE.Mesh; meta: HandBoneMeta }
interface Rig { group: THREE.Group; segs: Seg[]; palm: THREE.Group; meshes: THREE.Mesh[] }

export interface HandFrame { points: THREE.Vector3[]; side: 'right' | 'left'; labels: { name: string; pos: THREE.Vector3 }[] }

export class Hands {
  group = new THREE.Group();
  private rigs: Record<'right' | 'left', Rig>[] = [];
  private depth = [0, 0];
  meshes: THREE.Mesh[] = [];

  constructor(private anat: Anatomy) {
    for (let slot = 0; slot < 2; slot++) {
      const r = { right: this.build('right'), left: this.build('left') };
      this.rigs.push(r);
    }
  }

  private build(side: 'right' | 'left'): Rig {
    const group = new THREE.Group(); group.visible = false; this.group.add(group);
    const palm = new THREE.Group(); palm.matrixAutoUpdate = false; group.add(palm);
    const segs: Seg[] = [], meshes: THREE.Mesh[] = [];
    const metas = this.anat.manifest.hands[side].bones;
    for (const { name, geo } of this.anat.handGeos[side]) {
      const parts = name.split('|');
      const mesh = new THREE.Mesh(geo, materialsFor('hand').xray);
      mesh.frustumCulled = false;
      if (parts[0] === 'seg') {
        mesh.matrixAutoUpdate = false;
        const meta = metas.find((m) => m.id === parts[1]);
        if (!meta) continue;
        group.add(mesh); segs.push({ mesh, meta });
      } else palm.add(mesh);
      meshes.push(mesh); this.meshes.push(mesh);
    }
    return { group, segs, palm, meshes };
  }

  /** Normalized landmarks + worldLandmarks (metres) -> placement in camera space (cm). */
  update(landmarks: { x: number; y: number; z: number }[][], world: { x: number; y: number; z: number }[][],
         handedness: string[], VW: number, VH: number, fovDeg: number): HandFrame[] {
    const f = (VH / 2) / Math.tan(THREE.MathUtils.degToRad(fovDeg / 2));
    const frames: HandFrame[] = [];
    for (let slot = 0; slot < 2; slot++) {
      const L = landmarks[slot], WL = world[slot];
      const pair = this.rigs[slot];
      pair.right.group.visible = pair.left.group.visible = false;
      if (!L || !WL) { this.depth[slot] = 0; continue; }
      // MediaPipe assumes a mirrored image: on an unmirrored webcam feed, "Left" is the right hand.
      const side: 'right' | 'left' = handedness[slot] === 'Left' ? 'right' : 'left';
      const rig = pair[side];
      rig.group.visible = true;

      const pix = Math.hypot((L[0].x - L[9].x) * VW, (L[0].y - L[9].y) * VH);
      const wlen = Math.hypot(WL[0].x - WL[9].x, WL[0].y - WL[9].y, WL[0].z - WL[9].z) * 100;
      const dep = THREE.MathUtils.clamp((f * wlen) / Math.max(pix, 1), 12, 300);
      this.depth[slot] = this.depth[slot] ? this.depth[slot] * 0.7 + dep * 0.3 : dep;
      const D = this.depth[slot];
      const P = L.map((p) => { const d = D + p.z * VW * (D / f); return new THREE.Vector3(((p.x - 0.5) * VW * d) / f, (-(p.y - 0.5) * VH * d) / f, -d); });

      // Palm block: affine basis (P5-P0, P17-P0, n*|P5-P0|); the model is already expressed in this basis.
      const a = P[5].clone().sub(P[0]), b = P[17].clone().sub(P[0]);
      const n = a.clone().cross(b).normalize().multiplyScalar(a.length());
      rig.palm.matrix.set(a.x, b.x, n.x, P[0].x, a.y, b.y, n.y, P[0].y, a.z, b.z, n.z, P[0].z, 0, 0, 0, 1);
      rig.palm.matrixWorldNeedsUpdate = true;

      const handScale = a.length() / this.anat.manifest.hands[side].palmScale;
      const thumbSide = P[5].clone().sub(P[17]).normalize();
      for (const { mesh, meta } of rig.segs) {
        const A = P[meta.a], B = P[meta.b];
        const Y = B.clone().sub(A); const len = Y.length(); Y.divideScalar(len || 1);
        const X = thumbSide.clone().addScaledVector(Y, -thumbSide.dot(Y)).normalize();
        const Z = X.clone().cross(Y);
        const sy = (len / meta.len) * 0.97, s = handScale;
        const o = A.clone().addScaledVector(Y, len * 0.015);
        mesh.matrix.set(X.x * s, Y.x * sy, Z.x * s, o.x, X.y * s, Y.y * sy, Z.y * s, o.y, X.z * s, Y.z * sy, Z.z * s, o.z, 0, 0, 0, 1);
        mesh.matrixWorldNeedsUpdate = true;
      }
      const mid = (i: number, j: number, t = 0.5) => P[i].clone().lerp(P[j], t);
      frames.push({
        points: P, side,
        labels: [
          { name: 'Phalange distale', pos: mid(7, 8) }, { name: 'Phalange moyenne', pos: mid(6, 7) },
          { name: 'Phalange proximale', pos: mid(5, 6) }, { name: 'Métacarpien', pos: mid(0, 9, 0.6) },
          { name: 'Os du carpe (poignet)', pos: mid(0, 9, 0.1) },
        ],
      });
    }
    return frames;
  }
}
