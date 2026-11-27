/**
 * Expressions (the 52 ARKit-style blendshapes produced by MediaPipe) -> facial muscles, following FACS
 * (Facial Action Coding System, Ekman & Friesen). Side: Left = subject's left = +x in the canonical frame.
 * Activation index: type * 2 + (0 = left, 1 = right).
 */
type BS = Record<string, number>;
const g = (b: BS, k: string) => b[k] ?? 0;
const side = (b: BS, k: string, s: 'Left' | 'Right') => g(b, k + s);

export interface MuscleType { type: number; label: string; match: RegExp; act: (b: BS, s: 'Left' | 'Right') => number }
export const MUSCLES: MuscleType[] = [
  { type: 1, label: 'Grand et petit zygomatiques (sourire)', match: /zygomaticus/, act: (b, s) => side(b, 'mouthSmile', s) * 1.1 },
  { type: 2, label: 'Orbiculaire de l’œil, partie orbitaire', match: /orbital_part_of.*orbicularis_oculi|orbital part of.*orbicularis oculi/, act: (b, s) => Math.max(side(b, 'cheekSquint', s) * 1.2, side(b, 'eyeSquint', s)) },
  { type: 3, label: 'Orbiculaire de l’œil, paupière', match: /palpebral/, act: (b, s) => side(b, 'eyeBlink', s) },
  { type: 4, label: 'Muscle frontal (lever les sourcils)', match: /frontalis/, act: (b, s) => Math.max(g(b, 'browInnerUp') * 0.9, side(b, 'browOuterUp', s)) },
  { type: 5, label: 'Corrugateur et procérus (froncer)', match: /corrugator|procerus/, act: (b, s) => side(b, 'browDown', s) * 1.2 },
  { type: 6, label: 'Orbiculaire de la bouche', match: /orbicularis_oris|orbicularis oris/, act: (b) => Math.max(g(b, 'mouthPucker'), g(b, 'mouthFunnel'), (g(b, 'mouthPressLeft') + g(b, 'mouthPressRight')) / 2, g(b, 'mouthClose') * 1.5) },
  { type: 7, label: 'Abaisseur de l’angle de la bouche', match: /depressor_anguli|depressor anguli/, act: (b, s) => side(b, 'mouthFrown', s) * 1.3 },
  { type: 8, label: 'Abaisseur de la lèvre inférieure', match: /depressor_labii|depressor labii/, act: (b, s) => side(b, 'mouthLowerDown', s) * 1.2 },
  { type: 9, label: 'Releveur de la lèvre supérieure', match: /levator_labii|levator labii/, act: (b, s) => Math.max(side(b, 'mouthUpperUp', s), side(b, 'noseSneer', s)) * 1.2 },
  { type: 10, label: 'Muscle nasal', match: /nasalis|depressor_septi|depressor septi/, act: (b, s) => side(b, 'noseSneer', s) * 1.3 },
  { type: 11, label: 'Risorius', match: /risorius/, act: (b, s) => side(b, 'mouthStretch', s) * 1.3 },
  { type: 12, label: 'Buccinateur (joue)', match: /buccinator/, act: (b, s) => Math.max(side(b, 'mouthDimple', s) * 1.2, g(b, 'cheekPuff')) },
  { type: 13, label: 'Muscle mentonnier', match: /mentalis/, act: (b) => Math.max(g(b, 'mouthShrugLower'), g(b, 'mouthRollLower')) * 1.2 },
  { type: 14, label: 'Releveur de l’angle de la bouche', match: /levator_anguli|levator anguli/, act: (b, s) => side(b, 'mouthSmile', s) * 0.8 },
  { type: 15, label: 'Masséter (serrer)', match: /masseter/, act: (b) => Math.max(0, g(b, 'mouthClose') * 1.2 + (g(b, 'mouthPressLeft') + g(b, 'mouthPressRight')) * 0.3 - g(b, 'jawOpen')) },
  { type: 16, label: 'Muscle temporal', match: /temporalis/, act: (b) => Math.max(0, g(b, 'mouthClose') * 0.8 - g(b, 'jawOpen')) },
];

export function muscleType(name: string): number {
  for (const m of MUSCLES) if (m.match.test(name)) return m.type;
  return 0;
}

/** Update the (smoothed) activation array and return the most active muscles. */
export function updateActivation(bs: BS, out: number[], smooth = 0.5): { label: string; value: number }[] {
  const top: { label: string; value: number }[] = [];
  for (const m of MUSCLES) {
    let peak = 0;
    for (const [i, s] of [[0, 'Left'], [1, 'Right']] as const) {
      const v = Math.min(1, Math.max(0, m.act(bs, s)));
      const k = m.type * 2 + i;
      out[k] += (v - out[k]) * smooth;
      peak = Math.max(peak, out[k]);
    }
    if (peak > 0.12) top.push({ label: m.label, value: peak });
  }
  return top.sort((a, b) => b.value - a.value).slice(0, 4);
}
