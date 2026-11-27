import * as THREE from 'three';

/**
 * Skeleton-free rig: each vertex carries rigIdx (1 = jaw, 2 = left eye, 3 = right eye) and rigW (0..1).
 * Section plane in the model frame (uClip.xyz = normal, uClip.w = offset); everything beyond it is discarded.
 */
export const rigUniform = { value: [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4()] };
export const globals = {
  bright: { value: 1 },
  fade: { value: 1 },
  dark: { value: 0.5 },
  feather: { value: 0.17 },
  clip: { value: new THREE.Vector4(1, 0, 0, 1e6) },
};

/** Physiology uniforms shared by every material (updated every frame). */
export const physU = {
  uTime: { value: 0 }, uAtr: { value: 0 }, uVen: { value: 0 }, uSinceR: { value: 9 }, uBreath: { value: 0 },
  uPWV: { value: 160 }, uSys: { value: new THREE.Vector4(1, 1, 1, 1) }, uGut: { value: 1 }, uGlow: { value: 1 },
};

/** "Estimated skull" warp: control points (canonical frame) and their offsets, blended with bounded Shepard interpolation. */
export const NCTL = 48;
export const warpU = {
  uWarpOn: { value: 0 }, uCtl: { value: Array.from({ length: NCTL }, () => new THREE.Vector3()) },
  uDisp: { value: Array.from({ length: NCTL }, () => new THREE.Vector3()) },
};
const warpOff = { value: 0 };
/** Facial muscle activation (FACS): index = type * 2 + side. */
export const NACT = 40;
export const actU = { uAct: { value: new Array(NACT).fill(0) } };

const WARP = /* glsl */ `
uniform float uWarpOn; uniform vec3 uCtl[${48}]; uniform vec3 uDisp[${48}];
vec3 warpPos(vec3 p){
  if (uWarpOn < 0.5) return p;
  vec3 acc = vec3(0.0); float ws = 0.12;
  for (int i = 0; i < ${48}; i++) { vec3 d = p - uCtl[i]; float k = exp(-dot(d, d) / 18.0); acc += uDisp[i] * k; ws += k; }
  return p + acc / ws;
}
attribute float actId; uniform float uAct[${40}]; varying float vAct;
`;

const PHYS = /* glsl */ `
attribute float physKind; attribute float physD; attribute vec3 physC;
uniform float uTime; uniform float uAtr; uniform float uVen; uniform float uSinceR; uniform float uBreath; uniform float uPWV;
uniform vec4 uSys; uniform float uGut;
varying float vGlow; varying float vKind;
vec3 physPos(vec3 p, vec3 n){
  float k = physKind; vGlow = 0.0; vKind = k;
  if (k < 0.5) return p;
  if (k < 1.5) { if (uSys.x < 0.5) return p;               // heart: atria, then ventricles
    float atr = smoothstep(-0.5, 2.0, p.y - physC.y);
    float c = mix(uVen * 0.085, uAtr * 0.06, atr);
    vGlow = c * 7.0; return physC + (p - physC) * (1.0 - c); }
  if (k < 2.5) { if (uSys.y < 0.5) return p;               // lungs
    vec3 d = p - physC; float e = uBreath * 0.075; vGlow = uBreath * 0.25;
    return physC + d * vec3(1.0 + e, 1.0 + e * 0.5, 1.0 + e) - vec3(0.0, uBreath * 0.9 * smoothstep(0.0, -7.0, d.y), 0.0); }
  if (k < 3.5) { if (uSys.y < 0.5) return p;               // diaphragm: descends on inspiration
    return p - vec3(0.0, uBreath * 1.7 * smoothstep(-6.0, 2.0, p.y - physC.y), 0.0); }
  if (k < 4.5) { if (uSys.y < 0.5) return p;               // ribs and sternum: chest expansion
    vec3 d = p - physC; return p + vec3(d.x * 0.6, 0.0, d.z) * uBreath * 0.03; }
  if (k < 5.5) { if (uSys.z < 0.5) return p;               // arteries: pulse wave from the aortic root
    float w = exp(-pow((physD - uSinceR * uPWV) / 7.0, 2.0)); vGlow = w; return p + n * w * 0.14; }
  if (k < 6.5) { if (uSys.z < 0.5) return p;               // veins: slow return flow to the heart
    vGlow = 0.28 + 0.28 * sin(physD * 0.5 + uTime * 3.0); return p; }
  if (k < 7.5) { if (uSys.w < 0.5) return p;               // spinal cord and nerves: descending impulses
    float f = fract(uTime * 0.55); vGlow = exp(-pow((physD - f * 70.0) / 4.0, 2.0)) + exp(-pow((physD - fract(uTime * 0.55 + 0.5) * 70.0) / 4.0, 2.0)) + 0.12; return p; }
  if (k < 8.5) { if (uGut < 0.5) return p;                 // gut: peristalsis
    float w = max(sin(physD * 0.7 - uTime * 1.1), 0.0); vGlow = w * 0.45; return p + n * w * 0.18; }
  if (k < 9.5) { if (uSys.w < 0.5) return p;               // brain: diffuse activity
    vGlow = 0.18 + 0.32 * max(0.0, sin(physD * 0.9 + uTime * 3.1) * sin(physD * 0.37 - uTime * 1.9)); return p; }
  return p;
}
`;
const GLOW = /* glsl */ `
uniform float uGlow; varying float vGlow; varying float vKind; varying float vAct;
vec3 glowColor(){
  float k = vKind;
  return k < 1.5 ? vec3(1.0, 0.32, 0.36) : k < 2.5 ? vec3(0.95, 0.75, 0.85) : k < 4.5 ? vec3(0.0) : k < 5.5 ? vec3(1.0, 0.22, 0.2)
       : k < 6.5 ? vec3(0.32, 0.5, 1.0) : k < 7.5 ? vec3(1.0, 0.86, 0.45) : k < 8.5 ? vec3(1.0, 0.7, 0.35) : vec3(0.75, 0.6, 1.0);
}
`;

const RIG = /* glsl */ `
attribute float rigIdx;
attribute float rigW;
uniform mat4 uRig[3];
mat4 rigMat(){ return rigIdx < 1.5 ? uRig[0] : (rigIdx < 2.5 ? uRig[1] : uRig[2]); }
vec3 rigPos(vec3 p){ return rigW <= 0.0 ? p : mix(p, (rigMat() * vec4(p, 1.0)).xyz, rigW); }
vec3 rigNrm(vec3 n){ return rigW <= 0.0 ? n : normalize(mix(n, mat3(rigMat()) * n, rigW)); }
`;

const XRAY_VS = /* glsl */ `${RIG}${WARP}${PHYS}
varying vec3 vN; varying vec3 vV; varying vec3 vLocal;
void main(){
  vAct = actId > 0.5 ? uAct[int(actId + 0.5)] : 0.0;
  vec3 p = physPos(warpPos(rigPos(position)), normal) + normal * vAct * 0.09; vLocal = p;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vN = normalize(normalMatrix * rigNrm(normal)); vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const XRAY_FS = /* glsl */ `${GLOW}
uniform vec3 uColor; uniform vec3 uCore; uniform float uBright; uniform float uFade; uniform float uLayer;
uniform float uPow; uniform float uBase; uniform vec4 uClip; uniform float uClipOn;
varying vec3 vN; varying vec3 vV; varying vec3 vLocal;
void main(){
  if (uClipOn > 0.5 && dot(vLocal, uClip.xyz) > uClip.w) discard;
  float ndv = abs(dot(normalize(vN), normalize(vV)));
  vec3 c = uColor * pow(1.0 - ndv, uPow) + uCore * uBase * ndv;
  c *= uBright * uFade * uLayer;
  c += glowColor() * vGlow * uGlow * uLayer * 0.9;
  c += vec3(1.0, 0.62, 0.38) * vAct * (0.35 + 0.9 * pow(1.0 - ndv, 1.2)) * uLayer;
  gl_FragColor = vec4(c, clamp(max(c.r, max(c.g, c.b)) * 0.5, 0.0, 1.0));
}`;

/**
 * Palette: desaturated, one hue family per system, contrast carried by luminance.
 * Bone = cool white, muscle = terracotta, brain = dusty mauve, deep structures = lavender, outline = steel grey.
 */
export interface Tone { x: number; core: number; s: number; pow: number; base: number; rough?: number; depth: number }
export const TONES: Record<string, Tone> = {
  outline: { x: 0x8c9bb0, core: 0x000000, s: 0x8c9bb0, pow: 3.4, base: 0.0, depth: 0 },
  muscle:  { x: 0xb8604e, core: 0x3c1a14, s: 0xa5523f, pow: 1.7, base: 0.16, rough: 0.55, depth: 1 },
  bone:    { x: 0xdbe4ee, core: 0x4e5a6c, s: 0xe4ddcf, pow: 2.0, base: 0.14, depth: 2 },
  tooth:   { x: 0xf1f3f6, core: 0x8a96a8, s: 0xf1ede3, pow: 1.4, base: 0.3, depth: 2 },
  eye:     { x: 0xe2dccb, core: 0x5a5444, s: 0xefebe2, pow: 1.8, base: 0.16, depth: 2 },
  nerve:   { x: 0xcdbb92, core: 0x4a3e24, s: 0xdccb9c, pow: 1.6, base: 0.12, depth: 2 },
  brain:   { x: 0x8c6278, core: 0x2a1a24, s: 0xd4adb2, pow: 2.4, base: 0.08, depth: 3 },
  cereb:   { x: 0x94707a, core: 0x2a1a1e, s: 0xc89da1, pow: 2.2, base: 0.08, depth: 3 },
  deep:    { x: 0x8a86b2, core: 0x24223a, s: 0xb3a8c6, pow: 1.8, base: 0.1, depth: 4 },
  skin:    { x: 0x7d8ea5, core: 0x000000, s: 0xd9b9a3, pow: 3.2, base: 0.0, depth: 0 },
  heart:   { x: 0xc85a62, core: 0x4a1418, s: 0x9e3a40, pow: 1.6, base: 0.2, rough: 0.5, depth: 4 },
  artery:  { x: 0xc8504a, core: 0x4a1210, s: 0xb3403a, pow: 1.6, base: 0.2, rough: 0.45, depth: 4 },
  vein:    { x: 0x5a74c0, core: 0x161e40, s: 0x4a5c9e, pow: 1.6, base: 0.2, rough: 0.45, depth: 4 },
  lung:    { x: 0xc79aa4, core: 0x3a2228, s: 0xd9a3aa, pow: 2.2, base: 0.08, depth: 3 },
  gut:     { x: 0xc89a6a, core: 0x3a2814, s: 0xcf9f7c, pow: 2.0, base: 0.1, depth: 3 },
  liver:   { x: 0xa4685a, core: 0x341a14, s: 0x8c4a3c, pow: 2.0, base: 0.12, depth: 3 },
  kidney:  { x: 0x9a6a9e, core: 0x2a1a2c, s: 0x8c4a52, pow: 2.0, base: 0.12, depth: 3 },
  nerveB:  { x: 0xe0c98a, core: 0x4a3e20, s: 0xead79a, pow: 1.6, base: 0.2, depth: 4 },
  brainB:  { x: 0x9c78a6, core: 0x2a1a2c, s: 0xd4adb2, pow: 2.2, base: 0.1, depth: 4 },
  hand:    { x: 0xdbe4ee, core: 0x4e5a6c, s: 0xe4ddcf, pow: 1.9, base: 0.18, depth: -1 },
};

export interface MatPair { xray: THREE.ShaderMaterial; solid: THREE.MeshStandardMaterial | THREE.ShaderMaterial; layer: { value: number }; tone: Tone }
const cache = new Map<string, MatPair>();
const clipOn = { value: 0 };
const handClipOff = { value: 0 };

export function setClip(on: boolean, normal?: THREE.Vector3, d?: number) {
  clipOn.value = on ? 1 : 0;
  if (on && normal) globals.clip.value.set(normal.x, normal.y, normal.z, d ?? 0);
}

export function materialsFor(tone: string): MatPair {
  const hit = cache.get(tone); if (hit) return hit;
  const t = TONES[tone];
  const layer = { value: 1 };
  const xray = new THREE.ShaderMaterial({
    vertexShader: XRAY_VS, fragmentShader: XRAY_FS,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    uniforms: {
      uRig: rigUniform, uBright: globals.bright, uFade: globals.fade, uLayer: layer,
      uColor: { value: new THREE.Color(t.x) }, uCore: { value: new THREE.Color(t.core) },
      uPow: { value: t.pow }, uBase: { value: t.base },
      uClip: globals.clip, uClipOn: tone === 'hand' ? handClipOff : clipOn, ...physU, ...warpU, ...actU,
      ...(tone === 'hand' ? { uWarpOn: warpOff } : {}),
    },
  });
  let solid: MatPair['solid'];
  if (tone === 'outline') solid = xray;
  else {
    const m = new THREE.MeshStandardMaterial({ color: t.s, roughness: t.rough ?? 0.7, metalness: 0, side: THREE.DoubleSide, transparent: true });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uRig: rigUniform, uLayer: layer, uClip: globals.clip, uClipOn: tone === 'hand' ? handClipOff : clipOn, ...physU, ...warpU, ...actU,
        ...(tone === 'hand' ? { uWarpOn: warpOff } : {}) });
      sh.vertexShader = RIG + WARP + PHYS + 'varying vec3 vLocal;\n' + sh.vertexShader
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = rigNrm(vec3(normal));')
        .replace('#include <begin_vertex>', 'vAct = actId > 0.5 ? uAct[int(actId + 0.5)] : 0.0;\n vec3 transformed = physPos(warpPos(rigPos(vec3(position))), objectNormal) + objectNormal * vAct * 0.09; vLocal = transformed;');
      sh.fragmentShader = GLOW + 'uniform float uLayer; uniform vec4 uClip; uniform float uClipOn; varying vec3 vLocal;\n' + sh.fragmentShader
        .replace('void main() {', 'void main() {\n if (uClipOn > 0.5 && dot(vLocal, uClip.xyz) > uClip.w) discard;')
        .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.a *= uLayer;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += glowColor() * vGlow * uGlow * 0.7 + vec3(1.0, 0.5, 0.3) * vAct * 0.9;');
    };
    m.customProgramCacheKey = () => 'rig-' + tone;
    solid = m;
  }
  const pair = { xray, solid, layer, tone: t };
  cache.set(tone, pair);
  return pair;
}

export function allMaterials() { return [...cache.values()]; }

/** Peelable layers: depth 0 shows everything; 1 removes the outline, 2 muscles, 3 bone, 4 cortex. */
export function applyDepth(depth: number) {
  for (const p of cache.values()) {
    if (p.tone.depth < 0) { p.layer.value = 1; continue; }
    p.layer.value = p.tone.depth >= 4 ? 1 : THREE.MathUtils.clamp(1 - (depth - p.tone.depth), 0, 1);
  }
}

export function setOpacity(solidOpacity: number) {
  for (const p of cache.values()) if (p.solid !== p.xray) (p.solid as THREE.MeshStandardMaterial).opacity = solidOpacity;
}

/** Glowing rim for the hovered / selected structure (drawn on top). */
export function highlightMaterial() {
  return new THREE.ShaderMaterial({
    vertexShader: XRAY_VS,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uStrength; uniform vec4 uClip; uniform float uClipOn;
      varying vec3 vN; varying vec3 vV; varying vec3 vLocal;
      void main(){
        if (uClipOn > 0.5 && dot(vLocal, uClip.xyz) > uClip.w) discard;
        float ndv = abs(dot(normalize(vN), normalize(vV)));
        float a = (pow(1.0 - ndv, 1.6) * 0.9 + 0.12) * uStrength;
        gl_FragColor = vec4(uColor * a, a * 0.5);
      }`,
    uniforms: { uRig: rigUniform, uColor: { value: new THREE.Color(0xffffff) }, uStrength: { value: 1 }, uClip: globals.clip, uClipOn: clipOn, ...physU, ...warpU, ...actU },
    transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  });
}

/** Darkens the video inside the head outline (mirror mode), with feathered edges. */
export const occluderMaterial = new THREE.ShaderMaterial({
  vertexShader: /* glsl */ `${RIG}${WARP}
    varying vec3 vN; varying vec3 vV;
    void main(){ vec4 mv = modelViewMatrix * vec4(warpPos(rigPos(position)),1.0); vN = normalize(normalMatrix*rigNrm(normal)); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
  fragmentShader: /* glsl */ `
    uniform float uDark; uniform float uFeather; varying vec3 vN; varying vec3 vV;
    void main(){ float ndv = abs(dot(normalize(vN), normalize(vV)));
      gl_FragColor = vec4(0.0, 0.0, 0.0, uDark * smoothstep(0.0, max(uFeather, 0.001) * 0.9, ndv)); }`,
  uniforms: { uRig: rigUniform, uDark: globals.dark, uFeather: globals.feather, ...warpU, ...actU },
  transparent: true, depthWrite: false, depthTest: false, side: THREE.FrontSide,
});
