export type LayerKey = 'skull' | 'brain' | 'muscles' | 'eyes' | 'outline' | 'hands' | 'face';
export type Reveal = 'head' | 'lens-hand' | 'lens-mouse' | 'all';
export type Mode = 'mirror' | 'explore';
export type Cut = 'none' | 'sagittal' | 'coronal' | 'axial';
export type Scope = 'head' | 'body';
export type Activity = 'sleep' | 'rest' | 'walk' | 'run';
export type BodyLayerKey = 'skin' | 'muscles' | 'skeleton' | 'organs' | 'circulation' | 'nervous';
export interface Systems { heart: boolean; breath: boolean; circulation: boolean; nerve: boolean; gut: boolean }
export interface Fit { scale: number; w: number; h: number; d: number; x: number; y: number; z: number }
export interface Settings {
  mode: Mode;
  layers: Record<LayerKey, boolean>;
  labels: boolean;
  look: 'xray' | 'solid';
  brightness: number;
  realMe: number;
  feather: number;
  reveal: Reveal;
  lens: number;
  tracking: boolean;
  depth: number;     // 0..4: peeled layers (outline, muscles, bone, cortex)
  cut: Cut;
  cutPos: number;    // -1..1
  sound: boolean;
  voice: boolean;
  fit: Fit;
  scope: Scope;
  bodyLayers: Record<BodyLayerKey, boolean>;
  activity: Activity;
  systems: Systems;
  physio: boolean;   // physiology panel expanded
  twin: boolean;     // show the 3D twin view
  vitals: boolean;   // vital signs panel expanded
  autoFit: boolean;  // warp the skull to the calibrated face shape
  skin: number;      // skin opacity in the twin view
  hearPulse: boolean;
}
export const DEFAULT_FIT: Fit = { scale: 1, w: 1, h: 1, d: 1, x: 0, y: 0, z: 0 };
export const DEFAULTS: Settings = {
  mode: 'mirror',
  layers: { skull: true, brain: true, muscles: true, eyes: true, outline: true, hands: true, face: false },
  labels: true, look: 'xray', brightness: 1, realMe: 0.6, feather: 0.17, reveal: 'head', lens: 0.28, tracking: false,
  depth: 0, cut: 'none', cutPos: 0, sound: true, voice: true,
  fit: { ...DEFAULT_FIT },
  scope: 'head',
  bodyLayers: { skin: true, muscles: true, skeleton: true, organs: true, circulation: true, nervous: true },
  activity: 'rest',
  systems: { heart: true, breath: true, circulation: true, nerve: true, gut: true },
  physio: true,
  twin: true, vitals: true, autoFit: true, skin: 0.55, hearPulse: false,
};
const KEY = 'underskin-v5';
export function loadSettings(): Settings {
  const q = new URLSearchParams(location.search);
  let s: Settings = structuredClone(DEFAULTS);
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (saved && !q.has('demo')) s = { ...s, ...saved, layers: { ...s.layers, ...saved.layers }, fit: { ...DEFAULT_FIT, ...saved.fit },
      bodyLayers: { ...s.bodyLayers, ...saved.bodyLayers }, systems: { ...s.systems, ...saved.systems } };
  } catch { /* storage unavailable */ }
  // URL parameters, used by tests and shareable links
  const look = q.get('look'); if (look === 'xray' || look === 'solid') s.look = look;
  const mode = q.get('mode'); if (mode === 'mirror' || mode === 'explore') s.mode = mode;
  if (q.has('depth')) s.depth = +q.get('depth')!;
  const cut = q.get('cut'); if (cut === 'sagittal' || cut === 'coronal' || cut === 'axial') s.cut = cut;
  if (q.has('cutPos')) s.cutPos = +q.get('cutPos')!;
  const scope = q.get('scope'); if (scope === 'head' || scope === 'body') s.scope = scope;
  const act = q.get('activity'); if (act === 'sleep' || act === 'rest' || act === 'walk' || act === 'run') s.activity = act;
  return s;
}
export function saveSettings(s: Settings) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ } }
