import * as THREE from 'three';
import { CANON, TRIS } from './faceTopology';
import { NCTL, warpU } from './materials';

/** Skin landmarks (MediaPipe indices) that drive the skull warp. */
export const CONTROL = [10, 151, 9, 105, 334, 70, 300, 33, 133, 362, 263, 1, 6, 168, 4, 94, 50, 280, 123, 352, 205, 425, 116, 345,
  21, 251, 54, 284, 234, 454, 127, 356, 93, 323, 172, 397, 136, 365, 150, 379, 152, 199, 61, 291, 0, 17, 67, 297].slice(0, NCTL);

const SKIN_VS = /* glsl */ `
varying vec2 vUv; varying vec3 vN; varying vec3 vV;
void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`;
const SKIN_FS = /* glsl */ `
uniform sampler2D tVideo; uniform float uOpacity; uniform float uExp; uniform float uHasVideo; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
void main(){
  vec3 c = uHasVideo > 0.5 ? texture2D(tVideo, vUv).rgb : vec3(0.78, 0.6, 0.5) * (0.55 + 0.45 * abs(dot(normalize(vN), vec3(0.3, 0.5, 0.8))));
  float ndv = abs(dot(normalize(vN), normalize(vV)));
  float a = uOpacity * smoothstep(0.05, 0.45, ndv);
  vec3 lin = -log(1.0 - min(c, vec3(0.97))) / uExp; // pre-compensate the final tone mapping
  gl_FragColor = vec4(lin, a);
}`;

export class FaceTwin {
  readonly geo = new THREE.BufferGeometry();
  readonly skin: THREE.Mesh;
  readonly wire: THREE.LineSegments;
  readonly local = new Float32Array(468 * 3);   // head (canonical) frame
  readonly skinMat: THREE.ShaderMaterial;
  valid = false;
  private calib: { sum: Float32Array; n: number } | null = null;
  neutral: Float32Array | null = null;

  constructor(video: HTMLVideoElement) {
    const tex = new THREE.VideoTexture(video); tex.colorSpace = THREE.NoColorSpace;
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(CANON), 3));
    this.geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(468 * 2), 2));
    this.geo.setIndex(new THREE.BufferAttribute(TRIS, 1));
    this.geo.computeVertexNormals();
    this.skinMat = new THREE.ShaderMaterial({
      vertexShader: SKIN_VS, fragmentShader: SKIN_FS, transparent: true, depthWrite: false, side: THREE.FrontSide,
      uniforms: { tVideo: { value: tex }, uOpacity: { value: 0.6 }, uExp: { value: 1.9 }, uHasVideo: { value: 0 } },
    });
    this.skin = new THREE.Mesh(this.geo, this.skinMat); this.skin.renderOrder = 60; this.skin.frustumCulled = false; this.skin.visible = false;
    // unique mesh edges: the holographic wireframe
    const seen = new Set<number>(), E: number[] = [];
    for (let t = 0; t < TRIS.length; t += 3) for (let k = 0; k < 3; k++) {
      const a = TRIS[t + k], b = TRIS[t + ((k + 1) % 3)], key = Math.min(a, b) * 1000 + Math.max(a, b);
      if (!seen.has(key)) { seen.add(key); E.push(a, b); }
    }
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', this.geo.attributes.position); wg.setIndex(E);
    this.wire = new THREE.LineSegments(wg, new THREE.LineBasicMaterial({
      color: 0x8fb4ff, transparent: true, opacity: 0.35, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.wire.renderOrder = 70; this.wire.frustumCulled = false; this.wire.visible = false;
  }

  /**
   * Rebuild the skin from image landmarks: each point is placed on its camera ray at an estimated depth
   * (MediaPipe z blended with the canonical model depth), then brought back into the head frame.
   */
  update(lm: { x: number; y: number; z: number }[], tracked: THREE.Matrix4, VW: number, VH: number, fovDeg: number, neutral = true) {
    const f = (VH / 2) / Math.tan(THREE.MathUtils.degToRad(fovDeg / 2));
    const inv = new THREE.Matrix4().copy(tracked).invert();
    const D0 = -new THREE.Vector3(0, 0, 0).applyMatrix4(tracked).z;
    const pos = this.geo.attributes.position as THREE.BufferAttribute, uv = this.geo.attributes.uv as THREE.BufferAttribute;
    const c = new THREE.Vector3(), p = new THREE.Vector3();
    for (let i = 0; i < 468; i++) {
      const L = lm[i];
      c.set(CANON[i * 3], CANON[i * 3 + 1], CANON[i * 3 + 2]).applyMatrix4(tracked);
      const dEst = D0 + L.z * VW * (D0 / f), d = 0.5 * -c.z + 0.5 * dEst;
      p.set(((L.x - 0.5) * VW * d) / f, (-(L.y - 0.5) * VH * d) / f, -d).applyMatrix4(inv);
      this.local[i * 3] = p.x; this.local[i * 3 + 1] = p.y; this.local[i * 3 + 2] = p.z;
      pos.setXYZ(i, p.x, p.y, p.z); uv.setXY(i, L.x, 1 - L.y);
    }
    pos.needsUpdate = true; uv.needsUpdate = true; this.geo.computeVertexNormals();
    this.valid = true;
    if (this.calib && neutral) { for (let i = 0; i < this.local.length; i++) this.calib.sum[i] += this.local[i]; this.calib.n++; }
  }

  startCalibration() { this.calib = { sum: new Float32Array(468 * 3), n: 0 }; }
  get calibrating() { return !!this.calib; }
  /** Finish calibration: average neutral shape -> skull warp. */
  finishCalibration(): boolean {
    const c = this.calib; this.calib = null;
    if (!c || c.n < 6) return false;
    this.neutral = c.sum.map((v) => v / c.n);
    this.applyWarp(true);
    return true;
  }
  /** Number of neutral frames collected so far. */
  get calibFrames() { return this.calib?.n ?? 0; }

  applyWarp(on: boolean) {
    warpU.uWarpOn.value = on && this.neutral ? 1 : 0;
    if (!this.neutral) return;
    CONTROL.forEach((idx, k) => {
      const cx = CANON[idx * 3], cy = CANON[idx * 3 + 1], cz = CANON[idx * 3 + 2];
      warpU.uCtl.value[k].set(cx, cy, cz);
      // bone follows the skin, with depth attenuated (soft tissue is not bone)
      warpU.uDisp.value[k].set(this.neutral![idx * 3] - cx, this.neutral![idx * 3 + 1] - cy, (this.neutral![idx * 3 + 2] - cz) * 0.6);
    });
  }

  /** Same warp as the shader, on the CPU (for label anchors). */
  static warpPoint(p: THREE.Vector3) {
    if (warpU.uWarpOn.value < 0.5) return p;
    const acc = new THREE.Vector3(); let ws = 0.12;
    for (let i = 0; i < NCTL; i++) {
      const d2 = p.distanceToSquared(warpU.uCtl.value[i]), k = Math.exp(-d2 / 18);
      acc.addScaledVector(warpU.uDisp.value[i], k); ws += k;
    }
    return p.add(acc.divideScalar(ws));
  }

  /** Measured proportions relative to the average model (width, height, jaw, depth). */
  proportions() {
    const n = this.neutral; if (!n) return null;
    const d = (a: Float32Array, i: number, j: number, ax: number) => Math.abs(a[i * 3 + ax] - a[j * 3 + ax]);
    return { width: d(n, 234, 454, 0) / d(CANON, 234, 454, 0), height: d(n, 10, 152, 1) / d(CANON, 10, 152, 1),
      jaw: d(n, 172, 397, 0) / d(CANON, 172, 397, 0), depth: d(n, 1, 234, 2) / d(CANON, 1, 234, 2) };
  }
}
