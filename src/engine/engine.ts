import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { FilesetResolver, FaceLandmarker, HandLandmarker, type FaceLandmarkerResult, type HandLandmarkerResult } from '@mediapipe/tasks-vision';
import { loadAnatomy, applyLook, type Anatomy } from './anatomy';
import { Hands, type HandFrame } from './hands';
import { rigUniform, globals, setOpacity, materialsFor, applyDepth, setClip, highlightMaterial, TONES } from './materials';
import { frenchName, systemOf, noteFor } from './anatomyInfo';
import { loadBody, BODY_LABEL_DEPTH, BODY_LABEL_LAYER, type Body } from './body';
import { Physio } from './physio';
import { physU } from './materials';
import { sound } from './audio';
import type { Part } from './anatomy';
import { FaceTwin } from './twin';
import { Vitals } from './vitals';
import { updateActivation } from './facs';
import { actU, warpU } from './materials';
import { CANON } from './faceTopology';
import type { Settings } from '../settings';

export interface Stats {
  face: boolean; points: number; distance: number; yaw: number; pitch: number; roll: number; jaw: number;
  hands: string; finger: [number, number] | null; fps: number; vitals: VitalsInfo;
}
export interface VitalsInfo {
  bpm: number | null; bpmQ: number; rpm: number | null; rpmQ: number; blinks: number | null; wave: Float32Array;
  muscles: { label: string; value: number }[]; calib: number | null; calibrated: boolean;
  props: { width: number; height: number; jaw: number; depth: number } | null;
}
export interface PartInfo { index: number; name: string; raw: string; system: string; note: string }
export type EngineEvent = 'camera-on' | 'face-found' | 'face-lost' | 'hand-found';
export interface Callbacks { stats(s: Stats): void; event(e: EngineEvent): void; select(p: PartInfo | null): void }

const FOV = 63; // MediaPipe face-geometry virtual camera (63 deg vertical FOV, centimetres)
const WASM_LOCAL = import.meta.env.BASE_URL + 'mediapipe/wasm';
const WASM_CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/wasm';
const FACE_TASK = ['mediapipe/face_landmarker.task', 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task'];
const HAND_TASK = ['mediapipe/hand_landmarker.task', 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'];
const HEAD_CENTER = new THREE.Vector3(0, 1.5, -4);
const VIEWS = { head: { target: HEAD_CENTER, pos: new THREE.Vector3(26, 8, 46) }, body: { target: new THREE.Vector3(0, 92, 8), pos: new THREE.Vector3(120, 125, 270) } };
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

async function firstReachable(urls: string[]) {
  for (const u of urls) {
    const url = u.startsWith('http') ? u : import.meta.env.BASE_URL + u;
    try { const r = await fetch(url, { method: 'HEAD' }); if (r.ok && !(r.headers.get('content-type') ?? '').includes('text/html')) return url; } catch { /* try next */ }
  }
  return urls[urls.length - 1];
}

export interface Elements { stage: HTMLDivElement; video: HTMLVideoElement; anat: HTMLCanvasElement; ui: HTMLCanvasElement; dark: HTMLDivElement }

export class AnatomyEngine {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private mirrorCam = new THREE.PerspectiveCamera(FOV, 16 / 9, 1, 10000);
  private exploreCam = new THREE.PerspectiveCamera(34, 16 / 9, 0.05, 2000);
  private controls: OrbitControls;
  private tracked = new THREE.Group();
  private anat!: Anatomy;
  private hands!: Hands;
  private face?: FaceLandmarker;
  private handLm?: HandLandmarker;
  private g2: CanvasRenderingContext2D;
  private W = 1280; private H = 720; private VW = 1280; private VH = 720;
  private raf = 0; private stopped = false;
  private camOn = false; private demo = false; private t0 = performance.now();
  private faceRes: FaceLandmarkerResult | null = null;
  private handRes: HandLandmarkerResult | null = null;
  private handFrames: HandFrame[] = [];
  private bs: Record<string, number> = {};
  private sPos = new THREE.Vector3(); private sQuat = new THREE.Quaternion(); private sScl = new THREE.Vector3(1, 1, 1);
  private haveFace = false; private faceAlpha = 0; private lostSince = 0; private faceLostSent = true; private handSeen = false;
  private lastVT = -1; private frame = 0; private fps = 60; private lastT = performance.now(); private lastStats = 0;
  private pointer: { x: number; y: number; inside: boolean } = { x: 0, y: 0, inside: false };
  private down: { x: number; y: number } | null = null;
  private lastMask = ''; private lastLook = ''; private lastMode = ''; private ro: ResizeObserver;
  private jawSmooth = 0;
  private ray = new THREE.Raycaster();
  private hoverHL: THREE.Mesh; private selectHL: THREE.Mesh;
  private hover = -1; private selected = -1; private hoverDirty = false;
  private tween: { t0: number; dur: number; p0: THREE.Vector3; p1: THREE.Vector3; q0: THREE.Vector3; q1: THREE.Vector3 } | null = null;

  // HDR pipeline: additive accumulation in a float target, then tone mapping (prevents white clipping).
  private rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  private post = new THREE.ShaderMaterial({
    uniforms: { tSrc: { value: null }, uExposure: { value: 1 }, uTone: { value: 1 }, uBg: { value: new THREE.Vector4(0, 0, 0, 0) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform sampler2D tSrc; uniform float uExposure; uniform float uTone; uniform vec4 uBg; varying vec2 vUv;
      void main(){
        vec4 c = texture2D(tSrc, vUv);
        vec3 m = c.rgb;
        if (uTone > 0.5) { m = 1.0 - exp(-c.rgb * uExposure); m = pow(m, vec3(0.92)); }
        float a = clamp(max(c.a, max(m.r, max(m.g, m.b))), 0.0, 1.0);
        if (uBg.a > 0.0) { gl_FragColor = vec4(min(m, vec3(1.0)) + uBg.rgb * (1.0 - a), 1.0); return; }
        gl_FragColor = vec4(min(m, vec3(a)), a);
      }`,
    depthTest: false, depthWrite: false, blending: THREE.NoBlending,
  });
  private postScene = new THREE.Scene();
  private postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  interactive = true;
  /** Capture mode (?capture): frames are rendered on demand at explicit timestamps, used to record README animations. */
  readonly capture = new URLSearchParams(location.search).has('capture');
  twin!: FaceTwin;
  readonly vitals = new Vitals();
  private topMuscles: { label: string; value: number }[] = [];
  private calibUntil = 0; private calibStart = 0; private calibDone?: (ok: boolean) => void;
  twinView = { yaw: 0.7, pitch: 0.1, dist: 60 };
  private rt2 = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  private twinCam = new THREE.PerspectiveCamera(28, 1, 1, 1000);

  /** Calibration: 3 s of neutral face, then the skull and brain are warped to the face shape. */
  calibrate(): Promise<boolean> {
    return new Promise((res) => {
      this.twin.startCalibration(); this.calibStart = performance.now(); this.calibUntil = this.calibStart + 3000; this.calibDone = res;
    });
  }
  resetCalibration() { this.twin.neutral = null; this.twin.applyWarp(false); }
  body?: Body;
  private bodyP?: Promise<Body>;
  readonly physio = new Physio();
  private lastScope = '';
  private get bodyActive() { const s = this.get(); return s.mode === 'explore' && s.scope === 'body' && !!this.body; }
  private get activeParts(): Part[] { return this.bodyActive ? this.body!.parts : this.anat.parts; }
  private get activeRoot(): THREE.Object3D { return this.bodyActive ? this.body!.root : this.anat.root; }

  /** Whole body: loaded on first request. */
  ensureBody(progress: (t: string) => void = () => undefined) {
    if (!this.bodyP) this.bodyP = loadBody(progress).then((b) => {
      this.body = b; this.scene.add(b.root); b.root.add(this.bodyHover, this.bodySelect);
      if (this.get().scope === 'body') { this.lastScope = ''; }
      return b;
    });
    return this.bodyP;
  }
  private bodyHover = new THREE.Mesh(undefined, highlightMaterial());
  private bodySelect = new THREE.Mesh(undefined, highlightMaterial());

  constructor(private el: Elements, private get: () => Settings, private cb: Callbacks) {
    this.renderer = new THREE.WebGLRenderer({ canvas: el.anat, alpha: true, antialias: true, premultipliedAlpha: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setClearColor(0, 0);
    this.g2 = el.ui.getContext('2d')!;
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x2a2e36, 1.25));
    const key = new THREE.DirectionalLight(0xffffff, 1.7); key.position.set(0.4, 0.7, 1); this.scene.add(key);
    const rim = new THREE.DirectionalLight(0xbfd0ff, 0.6); rim.position.set(-0.6, 0.2, -1); this.scene.add(rim);
    this.tracked.matrixAutoUpdate = false; this.scene.add(this.tracked);
    this.postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.post));

    this.exploreCam.position.set(26, 8, 46);
    this.controls = new OrbitControls(this.exploreCam, el.stage);
    Object.assign(this.controls, { enableDamping: true, dampingFactor: 0.08, minDistance: 0.6, maxDistance: 140, zoomToCursor: true, rotateSpeed: 0.7, zoomSpeed: 0.9 });
    this.controls.target.copy(HEAD_CENTER); this.controls.enabled = false;

    const hl = highlightMaterial(), hs = highlightMaterial();
    (hl.uniforms.uStrength as { value: number }).value = 0.55;
    this.hoverHL = new THREE.Mesh(undefined, hl); this.selectHL = new THREE.Mesh(undefined, hs);
    for (const m of [this.hoverHL, this.selectHL]) { m.visible = false; m.renderOrder = 50; m.frustumCulled = false; }

    (this.bodyHover.material as THREE.ShaderMaterial).uniforms.uStrength.value = 0.55;
    for (const m of [this.bodyHover, this.bodySelect]) { m.visible = false; m.renderOrder = 50; m.frustumCulled = false; }
    this.physio.onBeat = (k) => { const st = this.get(); if (this.bodyActive && st.systems.heart) sound.beat(k); };
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(el.stage);
    el.stage.addEventListener('pointermove', this.onMove);
    el.stage.addEventListener('pointerleave', this.onLeave);
    el.stage.addEventListener('pointerdown', this.onDown);
    el.stage.addEventListener('pointerup', this.onUp);
  }

  // -------------------------------------------------------------- lifecycle
  async load(progress: (t: string) => void) {
    this.anat = await loadAnatomy(progress);
    this.tracked.add(this.anat.root);
    this.anat.root.add(this.hoverHL, this.selectHL);
    this.twin = new FaceTwin(this.el.video);
    this.tracked.add(this.twin.skin, this.twin.wire);
    this.vitals.onBeat = () => { const st = this.get(); if (st.mode === 'mirror' && st.hearPulse) sound.pulse(); };
    this.hands = new Hands(this.anat);
    this.scene.add(this.hands.group);
    this.resize();
    if (this.capture) {
      this.lastT = 0;
      (window as unknown as { __usk: unknown }).__usk = {
        frame: (ms: number) => this.loop(ms),
        view: (t: [number, number, number], p: [number, number, number]) => this.setView(t, p),
      };
    } else this.raf = requestAnimationFrame(this.loop);
  }

  /** Place the explore camera immediately (no animation). */
  setView(target: [number, number, number], position: [number, number, number]) {
    this.tween = null; this.controls.target.set(...target); this.exploreCam.position.set(...position); this.controls.update();
  }

  async startCamera(progress: (t: string) => void) {
    if (this.camOn) return;
    progress('Chargement du suivi du visage et des mains…');
    let fs;
    try { fs = await FilesetResolver.forVisionTasks(WASM_LOCAL); } catch { fs = await FilesetResolver.forVisionTasks(WASM_CDN); }
    const faceUrl = await firstReachable(FACE_TASK), handUrl = await firstReachable(HAND_TASK);
    const mk = async (delegate: 'GPU' | 'CPU') => {
      this.face = await FaceLandmarker.createFromOptions(fs, {
        baseOptions: { modelAssetPath: faceUrl, delegate }, runningMode: 'VIDEO', numFaces: 1,
        outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true,
      });
      this.handLm = await HandLandmarker.createFromOptions(fs, { baseOptions: { modelAssetPath: handUrl, delegate }, runningMode: 'VIDEO', numHands: 2 });
    };
    try { await mk('GPU'); } catch { await mk('CPU'); }
    progress('Accès à la caméra…');
    const stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' }, audio: false });
    this.el.video.srcObject = stream; await this.el.video.play();
    this.VW = this.el.video.videoWidth; this.VH = this.el.video.videoHeight;
    this.camOn = true; this.resize();
    this.cb.event('camera-on');
  }

  /** Simulated head and hand pose (tests, or a mirror demo without a webcam). */
  startDemo() { this.demo = true; this.VW = 1280; this.VH = 720; this.resize(); }
  get hasCamera() { return this.camOn || this.demo; }

  dispose() {
    this.stopped = true; cancelAnimationFrame(this.raf); this.ro.disconnect(); this.controls.dispose();
    const s = this.el.stage;
    s.removeEventListener('pointermove', this.onMove); s.removeEventListener('pointerleave', this.onLeave);
    s.removeEventListener('pointerdown', this.onDown); s.removeEventListener('pointerup', this.onUp);
    (this.el.video.srcObject as MediaStream | null)?.getTracks().forEach((t) => t.stop());
    this.face?.close(); this.handLm?.close(); this.rt.dispose(); this.renderer.dispose();
  }

  /** The video is displayed with object-fit: cover, so the virtual camera is cropped the same way (setViewOffset). */
  private cover = { s: 1, ox: 0, oy: 0 };
  private lm(x: number, y: number) { const c = this.cover; return { x: x * this.VW * c.s - c.ox, y: y * this.VH * c.s - c.oy }; }

  private resize() {
    const r = this.el.stage.getBoundingClientRect(); this.W = r.width; this.H = r.height;
    this.renderer.setSize(this.W, this.H, false);
    const pr = this.renderer.getPixelRatio(); this.rt.setSize(Math.round(this.W * pr), Math.round(this.H * pr));
    const sc = Math.max(this.W / this.VW, this.H / this.VH);
    this.cover = { s: sc, ox: (this.VW * sc - this.W) / 2, oy: (this.VH * sc - this.H) / 2 };
    this.mirrorCam.aspect = this.VW / this.VH;
    this.mirrorCam.setViewOffset(this.VW * sc, this.VH * sc, this.cover.ox, this.cover.oy, this.W, this.H);
    this.mirrorCam.updateProjectionMatrix();
    this.exploreCam.aspect = this.W / Math.max(this.H, 1); this.exploreCam.updateProjectionMatrix();
    this.el.ui.width = Math.round(this.W * devicePixelRatio); this.el.ui.height = Math.round(this.H * devicePixelRatio);
  }

  // -------------------------------------------------------------- pointer
  private local(e: PointerEvent) { const r = this.el.stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  private onMove = (e: PointerEvent) => { const p = this.local(e); this.pointer = { ...p, inside: true }; this.hoverDirty = true; };
  private onLeave = () => { this.pointer.inside = false; this.hoverDirty = true; };
  private onDown = (e: PointerEvent) => { this.down = this.local(e); this.tween = null; };
  private onUp = (e: PointerEvent) => {
    const p = this.local(e), d = this.down; this.down = null;
    if (!d || !this.interactive || Math.hypot(p.x - d.x, p.y - d.y) > 5 || this.get().mode !== 'explore') return;
    if ((e.target as HTMLElement).closest('.glass')) return;
    const hit = this.pick(p.x, p.y);
    this.select(hit);
  };

  private pick(x: number, y: number): number {
    const s = this.get();
    this.ray.setFromCamera(new THREE.Vector2((x / this.W) * 2 - 1, -(y / this.H) * 2 + 1), this.exploreCam);
    const meshes = this.activeParts.filter((p) => {
      if (p.tone === 'outline' || p.tone === 'skin' || !p.mesh.parent?.visible || !p.mesh.parent.parent?.visible) return false;
      const t = TONES[p.tone]; return t.depth >= 4 || 1 - (s.depth - t.depth) > 0.35;
    }).map((p) => p.mesh);
    const inv = new THREE.Matrix4().copy(this.activeRoot.matrixWorld).invert(), c = globals.clip.value;
    for (const h of this.ray.intersectObjects(meshes, false)) {
      if (s.cut !== 'none') { const l = h.point.clone().applyMatrix4(inv); if (l.x * c.x + l.y * c.y + l.z * c.z > c.w) continue; }
      return h.object.userData.partIndex as number;
    }
    return -1;
  }

  select(index: number, fly = true) {
    this.selected = index;
    const hl = this.bodyActive ? this.bodySelect : this.selectHL;
    this.selectHL.visible = this.bodySelect.visible = false;
    if (index < 0) { this.cb.select(null); return; }
    const p = this.activeParts[index];
    hl.geometry = p.mesh.geometry; hl.visible = true;
    this.cb.select({ index, raw: p.name, name: frenchName(p.name), system: systemOf(p.tone), note: noteFor(p.name) });
    if (fly) {
      p.mesh.geometry.computeBoundingSphere();
      const bs = p.mesh.geometry.boundingSphere!;
      const c = this.activeRoot.localToWorld(bs.center.clone());
      const dir = this.exploreCam.position.clone().sub(this.controls.target).normalize();
      this.flyTo(c, c.clone().addScaledVector(dir, Math.max(bs.radius * 3.2, this.bodyActive ? 30 : 14)), 1100);
    }
  }

  flyTo(target: THREE.Vector3, position: THREE.Vector3, ms = 1600) {
    this.tween = { t0: this.capture ? this.lastT : performance.now(), dur: ms, p0: this.exploreCam.position.clone(), p1: position.clone(), q0: this.controls.target.clone(), q1: target.clone() };
  }
  /** Intro-screen showcase: the head slowly turns in the lower part of the frame. */
  setShowcase(on: boolean) {
    this.showcase = on;
    this.controls.autoRotate = on; this.controls.autoRotateSpeed = 0.55; this.controls.enabled = !on && this.get().mode === 'explore';
    if (on) { this.controls.target.set(0, 13, -4); this.exploreCam.position.set(0, 16, 62); }
    else this.resetView();
  }
  private showcase = false;

  resetView() { const v = VIEWS[this.get().scope === 'body' ? 'body' : 'head']; this.select(-1, false); this.flyTo(v.target.clone(), v.pos.clone(), 1200); }

  // -------------------------------------------------------------- frame loop
  private loop = (now: number) => {
    if (this.stopped) return;
    if (!this.capture) this.raf = requestAnimationFrame(this.loop);
    const dt = now - this.lastT; this.lastT = now; this.fps = this.fps * 0.95 + (1000 / Math.max(dt, 1)) * 0.05;
    const s = this.get();
    if (this.bodyActive) {
      const ph = this.physio; ph.activity = s.activity; ph.step(dt / 1000);
      physU.uTime.value = ph.time; physU.uAtr.value = ph.atrial; physU.uVen.value = ph.ventricular;
      physU.uSinceR.value = ph.sinceR; physU.uBreath.value = ph.volume; physU.uPWV.value = 140 + (ph.hr - 60) * 0.9;
      physU.uSys.value.set(+s.systems.heart, +s.systems.breath, +s.systems.circulation, +s.systems.nerve); physU.uGut.value = +s.systems.gut;
      if (s.systems.breath) sound.breath(ph.volume);
    }
    if (s.mode === 'mirror') {
      const v = this.el.video;
      if (this.demo) this.demoFrame(now);
      else if (this.camOn && v.readyState >= 2 && v.currentTime !== this.lastVT) {
        this.lastVT = v.currentTime; this.frame++;
        this.faceRes = this.face!.detectForVideo(v, now);
        if (s.layers.hands || s.reveal === 'lens-hand') { if (this.frame % 2 === 0 || !this.handRes) this.handRes = this.handLm!.detectForVideo(v, now); }
        else this.handRes = null;
      }
    }
    this.applySettings(s);
    if (s.mode === 'mirror') this.updateMirror(s); else this.updateExplore(now);
    if (s.mode === 'mirror' && s.twin && this.twin.valid && this.tracked.visible) this.renderTwin(s);
    const cam = s.mode === 'mirror' ? this.mirrorCam : this.exploreCam;
    this.renderer.setRenderTarget(this.rt); this.renderer.setClearColor(0, 0); this.renderer.clear();
    this.renderer.render(this.scene, cam);
    this.renderer.setRenderTarget(null);
    this.post.uniforms.tSrc.value = this.rt.texture;
    this.post.uniforms.uTone.value = s.look === 'xray' ? 1 : 0;
    this.post.uniforms.uExposure.value = s.mode === 'mirror' ? 1.9 : 1.35;
    this.post.uniforms.uBg.value.set(0, 0, 0, 0);
    this.renderer.render(this.postScene, this.postCam);
    this.draw2D(s);
    if (now - this.lastStats > 250) { this.lastStats = now; this.emitStats(); }
  };

  private applySettings(s: Settings) {
    const g = this.anat.groups, explore = s.mode === 'explore';
    g.skull.visible = s.layers.skull; g.brain.visible = s.layers.brain; g.muscles.visible = s.layers.muscles;
    g.eyes.visible = s.layers.eyes; g.outline.visible = s.layers.outline;
    this.hands.group.visible = s.layers.hands && !explore;
    this.anat.occluder.visible = !explore;
    const bodyOn = explore && s.scope === 'body' && !!this.body;
    this.anat.root.visible = !bodyOn;
    if (this.body) { this.body.root.visible = bodyOn; for (const [k, g] of Object.entries(this.body.groups)) g.visible = s.bodyLayers[k as keyof Settings['bodyLayers']]; }
    if (explore && s.scope + (this.body ? '1' : '0') !== this.lastScope) {
      this.lastScope = s.scope + (this.body ? '1' : '0');
      this.select(-1, false); this.hoverHL.visible = this.bodyHover.visible = false;
      this.controls.maxDistance = s.scope === 'body' ? 600 : 140;
      if (!this.showcase && (s.scope === 'head' || this.body)) this.resetView();
    }
    if (s.mode !== this.lastMode) {
      this.el.stage.classList.toggle('explore', explore);
      this.controls.enabled = explore && !this.showcase;
      if (!explore) { this.select(-1, false); this.hoverHL.visible = false; }
      this.lastMode = s.mode;
    }
    if (s.look !== this.lastLook) {
      applyLook(this.anat.parts, s.look);
      const hm = materialsFor('hand');
      for (const m of this.hands.meshes) m.material = s.look === 'xray' ? hm.xray : hm.solid;
      this.lastLook = s.look;
    }
    globals.bright.value = s.brightness;
    globals.fade.value = explore ? 1 : 1 - s.realMe * 0.55;
    setOpacity(explore ? 1 : 1 - s.realMe * 0.75);
    globals.dark.value = !explore && s.reveal === 'head' ? (1 - s.realMe) * (s.look === 'xray' ? 0.92 : 0.55) : 0;
    globals.feather.value = Math.max(0.02, s.feather);
    this.twin.wire.visible = !explore && s.layers.face;
    this.twin.skin.visible = false;
    if (explore) { warpU.uWarpOn.value = 0; actU.uAct.value.fill(0); } else this.twin.applyWarp(s.autoFit);
    applyDepth(s.depth);
    const cuts = { sagittal: [new THREE.Vector3(1, 0, 0), s.cutPos * 8], coronal: [new THREE.Vector3(0, 0, 1), -4 + s.cutPos * 11], axial: [new THREE.Vector3(0, 1, 0), 1.5 + s.cutPos * 12] } as const;
    if (s.cut === 'none') setClip(false); else setClip(true, cuts[s.cut][0], cuts[s.cut][1]);
    const root = this.anat.root;
    if (explore) { root.scale.set(1, 1, 1); root.position.set(0, 0, 0); }
    else {
      const f = s.fit, P = new THREE.Vector3(0, 1.5, -3);
      root.scale.set(f.scale * f.w, f.scale * f.h, f.scale * f.d);
      root.position.set(P.x - P.x * root.scale.x + f.x, P.y - P.y * root.scale.y + f.y, P.z - P.z * root.scale.z + f.z);
    }
  }

  private updateExplore(now: number) {
    this.tracked.matrix.identity(); this.tracked.matrixWorldNeedsUpdate = true; this.tracked.visible = true;
    this.jawSmooth *= 0.9; this.setRig(this.jawSmooth, {});
    if (this.tween) {
      const k = Math.min(1, (now - this.tween.t0) / this.tween.dur), e = ease(k);
      this.exploreCam.position.lerpVectors(this.tween.p0, this.tween.p1, e);
      this.controls.target.lerpVectors(this.tween.q0, this.tween.q1, e);
      if (k >= 1) this.tween = null;
    }
    this.controls.update();
    this.scene.updateMatrixWorld(true);
    const hov = this.bodyActive ? this.bodyHover : this.hoverHL;
    if (!this.interactive) { this.hover = -1; this.hoverHL.visible = this.bodyHover.visible = false; }
    else if (this.hoverDirty && !this.down) {
      this.hoverDirty = false;
      this.hover = this.pointer.inside ? this.pick(this.pointer.x, this.pointer.y) : -1;
      const p = this.activeParts[this.hover];
      this.hoverHL.visible = this.bodyHover.visible = false;
      hov.visible = !!p && this.hover !== this.selected;
      if (p) hov.geometry = p.mesh.geometry;
      this.el.stage.style.cursor = p ? 'pointer' : '';
    }
  }

  private setRig(jaw: number, bs: Record<string, number>) {
    const pv = this.anat.pivot;
    const rot = (c: THREE.Vector3, r: THREE.Matrix4) => new THREE.Matrix4().makeTranslation(c.x, c.y, c.z).multiply(r).multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z));
    rigUniform.value[0].copy(rot(pv, new THREE.Matrix4().makeRotationX(jaw * 0.36)).multiply(new THREE.Matrix4().makeTranslation(0, 0, jaw * 0.35)));
    this.anat.eyeCenters.forEach((c, i) => {
      const side = i === 0 ? 'Left' : 'Right', sgn = i === 0 ? 1 : -1;
      const yaw = ((bs['eyeLookOut' + side] ?? 0) - (bs['eyeLookIn' + side] ?? 0)) * 0.55 * sgn;
      const pitch = ((bs['eyeLookDown' + side] ?? 0) - (bs['eyeLookUp' + side] ?? 0)) * 0.4;
      rigUniform.value[i + 1].copy(rot(c, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'))));
    });
  }

  private updateMirror(s: Settings) {
    const res = this.faceRes, m = res?.facialTransformationMatrixes?.[0];
    if (m) {
      const M = new THREE.Matrix4().fromArray(m.data), p = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
      M.decompose(p, q, sc);
      if (!this.haveFace) { this.sPos.copy(p); this.sQuat.copy(q); this.sScl.copy(sc); }
      else {
        const a = THREE.MathUtils.clamp(0.25 + p.distanceTo(this.sPos) * 0.35, 0.25, 0.85); // adaptive smoothing
        this.sPos.lerp(p, a); this.sQuat.slerp(q, a); this.sScl.lerp(sc, a);
      }
      this.haveFace = true;
      this.bs = {}; for (const c of res!.faceBlendshapes?.[0]?.categories ?? []) this.bs[c.categoryName] = c.score;
    } else this.haveFace = false;
    // face lost / found events (with hysteresis)
    const now = performance.now();
    if (this.hasCamera) {
      if (this.haveFace) { this.lostSince = 0; if (this.faceLostSent) { this.faceLostSent = false; this.cb.event('face-found'); } }
      else { if (!this.lostSince) this.lostSince = now; if (!this.faceLostSent && now - this.lostSince > 1500) { this.faceLostSent = true; this.cb.event('face-lost'); } }
    }
    this.faceAlpha += ((this.haveFace ? 1 : 0) - this.faceAlpha) * 0.2;
    this.tracked.matrix.compose(this.sPos, this.sQuat, this.sScl); this.tracked.matrixWorldNeedsUpdate = true;
    this.tracked.visible = this.faceAlpha > 0.05;
    this.jawSmooth += (Math.min(1, (this.bs.jawOpen ?? 0) * 1.2) - this.jawSmooth) * 0.6;
    this.setRig(this.jawSmooth, this.bs);
    const now2 = performance.now(), FLm = this.faceRes?.faceLandmarks?.[0];
    if (FLm && FLm.length >= 468 && this.haveFace) {
      this.tracked.updateMatrixWorld(true);
      const neutral = (this.bs.jawOpen ?? 0) < 0.15 && (this.bs.mouthSmileLeft ?? 0) < 0.35 && (this.bs.mouthSmileRight ?? 0) < 0.35;
      this.twin.update(FLm, this.tracked.matrix, this.VW, this.VH, FOV, neutral);
      if (this.camOn) this.vitals.sampleVideo(this.el.video, FLm, now2);
      this.vitals.head(now2, this.sPos.y);
      this.vitals.blink(now2, this.bs.eyeBlinkLeft ?? 0, this.bs.eyeBlinkRight ?? 0);
    }
    if (this.calibUntil && now2 > this.calibUntil && (this.twin.calibFrames >= 6 || now2 - this.calibStart > 10000)) {
      const ok = this.twin.finishCalibration(); this.calibUntil = 0; this.twin.applyWarp(ok && s.autoFit);
      this.calibDone?.(ok); this.calibDone = undefined;
    }
    this.vitals.update(now2);
    this.topMuscles = this.haveFace ? updateActivation(this.bs, actU.uAct.value) : (actU.uAct.value.fill(0), []);
    const hr = this.handRes;
    this.handFrames = s.layers.hands && hr
      ? this.hands.update(hr.landmarks, hr.worldLandmarks, hr.handedness.map((h) => h[0]?.categoryName ?? 'Left'), this.VW, this.VH, FOV)
      : (this.hands.update([], [], [], this.VW, this.VH, FOV), []);
    if (this.handFrames.length && !this.handSeen) { this.handSeen = true; this.cb.event('hand-found'); }
  }

  private demoFrame(now: number) {
    const t = (now - this.t0) / 1000, sp = new URLSearchParams(location.search);
    const yaw = sp.has('yaw') ? +sp.get('yaw')! : Math.sin(t * 0.6) * 0.45;
    const jaw = sp.has('jaw') ? +sp.get('jaw')! : Math.max(0, Math.sin(t * 1.3)) * 0.7;
    const M = new THREE.Matrix4().compose(new THREE.Vector3(+(sp.get('dx') ?? 3), 1, -(+(sp.get('dist') ?? 48))), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.05, yaw, 0.03)), new THREE.Vector3(1, 1, 1));
    const curl = sp.has('curl') ? +sp.get('curl')! : (Math.sin(t * 0.9) * 0.5 + 0.5) * 0.6;
    const T: [number, number, number][] = [[0.25,0.80,0],[0.20,0.76,-0.01],[0.165,0.70,-0.02],[0.14,0.645,-0.03],[0.12,0.60,-0.035],
      [0.215,0.62,-0.01],[0.205,0.54,-0.02],[0.20,0.49,-0.025],[0.195,0.45,-0.03],[0.25,0.61,-0.01],[0.25,0.52,-0.02],[0.25,0.465,-0.025],[0.25,0.42,-0.03],
      [0.283,0.62,-0.01],[0.29,0.54,-0.02],[0.295,0.49,-0.025],[0.30,0.45,-0.03],[0.31,0.645,-0.01],[0.322,0.58,-0.02],[0.33,0.545,-0.025],[0.337,0.51,-0.03]];
    const L = T.map(([x, y, z], i) => {
      const f = i % 4, base = i === 0 ? 0 : Math.floor((i - 1) / 4) * 4 + 1;
      if (i === 0 || f === 1) return { x, y, z };
      const k = curl * (f === 0 ? 0.55 : f === 3 ? 0.35 : 0.2);
      return { x: x + (T[base][0] - x) * k * 0.3, y: y + (T[base][1] - y) * k, z: z - k * 0.06 };
    });
    const sc = 0.09 / Math.hypot((L[0].x - L[9].x) * 1280, (L[0].y - L[9].y) * 720);
    const Wl = L.map((p) => ({ x: (p.x - L[0].x) * 1280 * sc, y: (p.y - L[0].y) * 720 * sc, z: p.z * 1280 * sc }));
    // Synthetic face: widened canonical model ("another person"), smile, brows and blinks.
    const smile = sp.has('smile') ? +sp.get('smile')! : Math.max(0, Math.sin(t * 0.7)) * 0.85;
    const brow = sp.has('brow') ? +sp.get('brow')! : Math.max(0, Math.sin(t * 0.45 + 1)) * 0.7;
    const wide = +(sp.get('wide') ?? 1.08), blink = (t % 4) < 0.15 ? 1 : 0;
    const f = 360 / Math.tan(THREE.MathUtils.degToRad(FOV / 2)), D0 = -new THREE.Vector3().applyMatrix4(M).z;
    const FL: { x: number; y: number; z: number }[] = [];
    for (let i = 0; i < 468; i++) {
      const p = new THREE.Vector3(CANON[i * 3] * wide, CANON[i * 3 + 1], CANON[i * 3 + 2]);
      const mouth = Math.exp(-((p.y + 4.3) ** 2) / 3) * Math.min(1, Math.max(0, (Math.abs(p.x) - 0.8) / 2));
      p.x += Math.sign(p.x) * 0.35 * smile * mouth; p.y += 0.45 * smile * mouth;
      if (p.y < -4.4) p.y -= jaw * 1.6 * Math.min(1, (-4.4 - p.y) / 1.5);
      if (p.y > 3.8) p.y += 0.5 * brow * Math.min(1, (p.y - 3.8) / 1.5);
      const c = p.applyMatrix4(M), d = -c.z;
      FL.push({ x: (c.x * f) / d / 1280 + 0.5, y: 0.5 - (c.y * f) / d / 720, z: ((d - D0) * f) / (1280 * D0) });
    }
    for (let i = 468; i < 478; i++) FL.push({ ...FL[i === 473 ? 473 % 468 : 468 - 1] });
    const bsx = { jawOpen: jaw, mouthSmileLeft: smile, mouthSmileRight: smile, cheekSquintLeft: smile * 0.6, cheekSquintRight: smile * 0.6,
      browInnerUp: brow, browOuterUpLeft: brow * 0.8, browOuterUpRight: brow * 0.8, eyeBlinkLeft: blink, eyeBlinkRight: blink };
    // Synthetic skin colour: a 74 bpm pulse buried in noise, to exercise the rPPG pipeline.
    const pulse = Math.sin(2 * Math.PI * (74 / 60) * (now / 1000)), nz = () => (Math.random() - 0.5) * 0.5;
    this.vitals.push(now, 150 + 0.08 * pulse + nz(), 110 + 0.25 * pulse + nz(), 90 + 0.15 * pulse + nz());
    this.faceRes = { facialTransformationMatrixes: [{ rows: 4, columns: 4, data: M.toArray() }],
      faceBlendshapes: [{ categories: Object.entries(bsx).map(([categoryName, score], index) => ({ categoryName, score, index, displayName: '' })), headIndex: 0, headName: '' }],
      faceLandmarks: [FL] } as unknown as FaceLandmarkerResult;
    this.handRes = { landmarks: [L], worldLandmarks: [Wl], handedness: [[{ categoryName: 'Left', score: 1, index: 0, displayName: '' }]], handednesses: [] } as unknown as HandLandmarkerResult;
  }

  // -------------------------------------------------------------- 2D overlay: mask, labels, tooltip, tracking
  private get cam() { return this.get().mode === 'mirror' ? this.mirrorCam : this.exploreCam; }
  private proj(v: THREE.Vector3) { const p = v.clone().project(this.cam); return { x: ((p.x + 1) / 2) * this.W, y: ((1 - p.y) / 2) * this.H, z: p.z }; }

  private headRect() {
    if (!this.tracked.visible) return null;
    const body = this.bodyActive, root = body ? this.body!.root : this.anat.root;
    const b = body ? this.body!.box : this.anat.outlineBox; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) {
      const p = this.proj(root.localToWorld(new THREE.Vector3(x, y, z)));
      x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
    }
    return { x0, y0, x1, y1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
  }

  private lensCenter(s: Settings) {
    if (s.mode !== 'mirror') return null;
    const mouse = this.pointer.inside ? { x: this.W - this.pointer.x, y: this.pointer.y } : null; // unmirrored coordinates
    if (s.reveal === 'lens-mouse') return mouse;
    if (s.reveal === 'lens-hand') { const L = this.handRes?.landmarks?.[0]; return L ? this.lm(L[8].x, L[8].y) : mouse; }
    return null;
  }

  private draw2D(s: Settings) {
    const g = this.g2, W = this.W, H = this.H, dpr = devicePixelRatio, mirror = s.mode === 'mirror';
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const mx = (x: number) => (mirror ? W - x : x);
    this.scene.updateMatrixWorld(true);

    const inner = Math.round((1 - s.feather) * 100), lens = this.lensCenter(s), R = s.lens * W;
    let mask = 'none';
    if (mirror && (s.reveal === 'lens-hand' || s.reveal === 'lens-mouse'))
      mask = lens ? `radial-gradient(circle ${R.toFixed(0)}px at ${lens.x.toFixed(0)}px ${lens.y.toFixed(0)}px, #000 ${inner}%, transparent 100%)` : 'linear-gradient(transparent, transparent)';
    if (mask !== this.lastMask) {
      for (const e of [this.el.anat, this.el.dark]) { e.style.maskImage = mask; (e.style as unknown as Record<string, string>).webkitMaskImage = mask; }
      this.lastMask = mask;
    }
    this.el.dark.style.opacity = !mirror || s.reveal === 'head' ? '0' : ((1 - s.realMe) * (s.look === 'xray' ? 0.85 : 0.5)).toFixed(3);
    if (lens) { g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 1; g.beginPath(); g.arc(mx(lens.x), lens.y, R, 0, Math.PI * 2); g.stroke(); }

    const FL = this.faceRes?.faceLandmarks?.[0];
    if (mirror && s.tracking) {
      g.fillStyle = 'rgba(255,255,255,.55)';
      if (FL) for (const p of FL) { const q = this.lm(p.x, p.y); g.fillRect(mx(q.x) - 0.75, q.y - 0.75, 1.5, 1.5); }
      g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 1;
      for (const L of this.handRes?.landmarks ?? []) {
        g.beginPath();
        for (const c of HandLandmarker.HAND_CONNECTIONS) { const a = this.lm(L[c.start].x, L[c.start].y), b = this.lm(L[c.end].x, L[c.end].y); g.moveTo(mx(a.x), a.y); g.lineTo(mx(b.x), b.y); }
        g.stroke();
      }
    }

    // hover tooltip (explore mode)
    if (!mirror && this.hover >= 0 && this.pointer.inside && !this.down) {
      const p = this.activeParts[this.hover]; if (!p) return; const text = frenchName(p.name);
      g.font = '500 12px "Inter Variable", system-ui, sans-serif';
      const w = g.measureText(text).width + 20, x = Math.min(this.pointer.x + 14, W - w - 8), y = Math.max(this.pointer.y - 34, 8);
      g.fillStyle = 'rgba(20,20,22,.82)'; g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 1;
      g.beginPath(); g.roundRect(x, y, w, 26, 8); g.fill(); g.stroke();
      g.fillStyle = '#f5f5f7'; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(text, x + 10, y + 13);
    }

    if (!s.labels || (!mirror && this.selected >= 0)) return;
    const head = this.headRect();
    const inReveal = (x: number, y: number) => !lens || Math.hypot(x - lens.x, y - lens.y) < R;
    const camInv = this.cam.matrixWorldInverse;
    const layerDepth: Record<string, number> = { muscles: 1, skull: 2, eyes: 2, brain: 3 };
    type Item = { name: string; x: number; y: number; ly?: number };
    const headItems: Item[] = [];
    const onBody = this.bodyActive, lroot = this.activeRoot;
    if (head) for (const l of onBody ? this.body!.labels : this.anat.labels) {
      if (onBody ? !s.bodyLayers[BODY_LABEL_LAYER[l.layer] ?? 'organs'] : !s.layers[l.layer as keyof Settings['layers']]) continue;
      const ld = onBody ? BODY_LABEL_DEPTH[l.layer] ?? 3 : layerDepth[l.layer] ?? 2;
      if (1 - (s.depth - ld) < 0.5) continue;
      if (s.look === 'solid' && ld > 2 && s.depth < ld - 0.5) continue; // hidden behind bone in solid mode
      let best: THREE.Vector3 | null = null, bz = -Infinity;
      for (const a of l.anchors) {
        const p = a.clone(); if (l.jaw) p.applyMatrix4(rigUniform.value[0]);
        if (!onBody) FaceTwin.warpPoint(p);
        if (s.cut !== 'none') { const c = globals.clip.value; if (p.x * c.x + p.y * c.y + p.z * c.z > c.w) continue; }
        const w = lroot.localToWorld(p), z = w.clone().applyMatrix4(camInv).z;
        if (z > bz) { bz = z; best = w; }
      }
      if (!best) continue;
      const p = this.proj(best); if (p.z > 1) continue;
      if (!inReveal(p.x, p.y)) continue; // unmirrored coordinates, like the lens
      headItems.push({ name: l.name, x: mx(p.x), y: p.y });
    }
    g.font = '500 10.5px "Inter Variable", system-ui, sans-serif'; g.textBaseline = 'middle';
    const column = (list: Item[], colX: number, align: 'left' | 'right') => {
      list.sort((a, b) => a.y - b.y);
      let last = -1e9; for (const it of list) { it.ly = Math.max(it.y, last + 14); last = it.ly; }
      const over = last - (H - 90); if (over > 0) for (const it of list) it.ly! -= over;
      for (const it of list) {
        const ex = align === 'right' ? colX + 8 : colX - 8;
        g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = 0.75;
        g.beginPath(); g.moveTo(it.x, it.y); g.lineTo(ex, it.ly!); g.stroke();
        g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.arc(it.x, it.y, 1.5, 0, 7); g.fill();
        g.textAlign = align; g.fillStyle = 'rgba(245,245,247,.92)';
        g.shadowColor = 'rgba(0,0,0,.8)'; g.shadowBlur = 6; g.fillText(it.name, colX, it.ly!); g.shadowBlur = 0;
      }
    };
    if (head) {
      const cx = mx(head.cx), half = Math.max((head.x1 - head.x0) / 2 + 48, 120);
      const leftItems = headItems.filter((i) => i.x < cx);
      const panel = (mirror && s.vitals) || (onBody && s.physio) ? 336 : 16; // keep labels clear of the left panel
      const maxW = leftItems.reduce((m, i) => Math.max(m, g.measureText(i.name).width), 0);
      column(leftItems, Math.max(panel + maxW, 90, cx - half), 'right');
      column(headItems.filter((i) => i.x >= cx), Math.min(W - 90, cx + half), 'left');
    }
    if (mirror) for (const fr of this.handFrames) {
      const items: Item[] = [];
      for (const l of fr.labels) { const p = this.proj(l.pos); if (inReveal(p.x, p.y)) items.push({ name: l.name, x: mx(p.x), y: p.y }); }
      if (!items.length) continue;
      const hx = items.reduce((a, b) => a + b.x, 0) / items.length, toLeft = head ? hx < mx(head.cx) : hx < W / 2, xs = items.map((i) => i.x);
      column(items, toLeft ? Math.max(8, Math.min(...xs) - 60) : Math.min(W - 8, Math.max(...xs) + 60), toLeft ? 'left' : 'right');
    }
  }

  private emitStats() {
    const e = new THREE.Euler().setFromQuaternion(this.sQuat, 'YXZ'), d = THREE.MathUtils.radToDeg, L = this.handRes?.landmarks?.[0];
    this.cb.stats({
      face: this.haveFace, points: this.faceRes?.faceLandmarks?.[0]?.length ?? 0, distance: this.sPos.length(),
      yaw: d(e.y), pitch: d(e.x), roll: d(e.z), jaw: this.bs.jawOpen ?? 0,
      hands: this.handFrames.map((h) => (h.side === 'right' ? 'droite' : 'gauche')).join(', ') || 'aucune',
      finger: L ? [1 - L[8].x, L[8].y] : null, fps: this.fps,
      vitals: {
        bpm: this.vitals.state.bpm, bpmQ: this.vitals.state.bpmQuality, rpm: this.vitals.state.rpm, rpmQ: this.vitals.state.rpmQuality,
        blinks: this.vitals.state.blinks, wave: this.vitals.state.wave, muscles: this.topMuscles,
        calib: this.calibUntil ? Math.min(1, (performance.now() - this.calibStart) / 3000) : null,
        calibrated: !!this.twin?.neutral, props: this.twin?.proportions() ?? null,
      },
    });
  }

  /** Twin view: the head (3D skin + anatomy) in its own frame with an orbit camera, copied into a 2D canvas. */
  private renderTwin(s: Settings) {
    const cv = this.el.stage.querySelector<HTMLCanvasElement>('#twin-canvas'); if (!cv) return;
    const w = cv.clientWidth, h = cv.clientHeight, pr = this.renderer.getPixelRatio();
    if (w < 20 || h < 20 || w > this.W || h > this.H) return;
    if (cv.width !== Math.round(w * pr)) { cv.width = Math.round(w * pr); cv.height = Math.round(h * pr); }
    this.rt2.setSize(Math.round(w * pr), Math.round(h * pr));
    const v = this.twinView, tgt = new THREE.Vector3(0, 1.2, -3);
    this.twinCam.aspect = w / h;
    this.twinCam.position.set(tgt.x + v.dist * Math.sin(v.yaw) * Math.cos(v.pitch), tgt.y + v.dist * Math.sin(v.pitch), tgt.z + v.dist * Math.cos(v.yaw) * Math.cos(v.pitch));
    this.twinCam.lookAt(tgt); this.twinCam.updateProjectionMatrix();
    const saved = this.tracked.matrix.clone(), hv = this.hands.group.visible, ov = this.anat.occluder.visible, wv = this.twin.wire.visible;
    this.tracked.matrix.identity(); this.tracked.matrixWorldNeedsUpdate = true;
    this.hands.group.visible = false; this.anat.occluder.visible = false; this.twin.wire.visible = false;
    this.twin.skin.visible = s.skin > 0.01; this.twin.skinMat.uniforms.uOpacity.value = s.skin; this.twin.skinMat.uniforms.uExp.value = 1.6;
    this.twin.skinMat.uniforms.uHasVideo.value = this.camOn && this.el.video.readyState >= 2 ? 1 : 0;
    const fade = globals.fade.value; globals.fade.value = 1;
    this.renderer.setRenderTarget(this.rt2); this.renderer.setClearColor(0, 0); this.renderer.clear();
    this.renderer.render(this.scene, this.twinCam);
    this.renderer.setRenderTarget(null);
    this.renderer.setScissorTest(true); this.renderer.setViewport(0, 0, w, h); this.renderer.setScissor(0, 0, w, h);
    this.post.uniforms.tSrc.value = this.rt2.texture; this.post.uniforms.uTone.value = s.look === 'xray' ? 1 : 0; this.post.uniforms.uExposure.value = 1.6;
    this.post.uniforms.uBg.value.set(0.035, 0.037, 0.045, 1);
    this.renderer.render(this.postScene, this.postCam);
    this.renderer.setScissorTest(false); this.renderer.setViewport(0, 0, this.W, this.H);
    const g = cv.getContext('2d')!, src = this.renderer.domElement;
    g.drawImage(src, 0, src.height - Math.round(h * pr), Math.round(w * pr), Math.round(h * pr), 0, 0, cv.width, cv.height);
    this.tracked.matrix.copy(saved); this.tracked.matrixWorldNeedsUpdate = true;
    this.hands.group.visible = hv; this.anat.occluder.visible = ov; this.twin.wire.visible = wv; this.twin.skin.visible = false;
    globals.fade.value = fade;
  }
  orbitTwin(dx: number, dy: number) { const v = this.twinView; v.yaw -= dx * 0.008; v.pitch = THREE.MathUtils.clamp(v.pitch + dy * 0.006, -1.2, 1.2); }
  zoomTwin(d: number) { this.twinView.dist = THREE.MathUtils.clamp(this.twinView.dist * (1 + d * 0.001), 25, 140); }

  /** Reference point (head frame) used by the guided tour. */
  static readonly HEAD_CENTER = HEAD_CENTER;
}
