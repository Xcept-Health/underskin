/**
 * Simplified physiology of a healthy adult, driven by activity level.
 * Targets follow textbook orders of magnitude (rest: HR ~70/min, RR ~14/min,
 * BP ~120/80 mmHg, stroke volume ~70 mL, cardiac output ~5 L/min).
 * Variables approach their targets with a time constant of a few seconds,
 * the way heart rate and breathing adapt gradually to exercise. Educational, not clinical.
 */
export type Activity = 'sleep' | 'rest' | 'walk' | 'run';
interface Target { hr: number; rr: number; sys: number; dia: number; sv: number; tv: number; spo2: number }
export const ACTIVITY: Record<Activity, Target & { label: string }> = {
  sleep: { label: 'Sommeil', hr: 54, rr: 11, sys: 104, dia: 64, sv: 66, tv: 0.45, spo2: 97 },
  rest:  { label: 'Repos',   hr: 68, rr: 14, sys: 118, dia: 76, sv: 72, tv: 0.5,  spo2: 98 },
  walk:  { label: 'Marche',  hr: 102, rr: 20, sys: 134, dia: 78, sv: 88, tv: 1.0, spo2: 98 },
  run:   { label: 'Course',  hr: 158, rr: 34, sys: 168, dia: 80, sv: 104, tv: 2.2, spo2: 97 },
};

export interface Systems { heart: boolean; breath: boolean; circulation: boolean; nerve: boolean; gut: boolean }

export class Physio {
  hr = 68; rr = 14; sys = 118; dia = 76; sv = 72; tv = 0.5; spo2 = 98;
  activity: Activity = 'rest';
  beat = 0;          // cardiac cycle phase 0..1 (0 = R wave)
  breath = 0;        // respiratory phase 0..1
  sinceR = 0;        // seconds since the last R wave
  time = 0;
  onBeat?: (strength: number) => void;
  // trace histories (sampled at 120 Hz)
  readonly ecgHist = new Float32Array(600);   // 5 s
  readonly respHist = new Float32Array(1800); // 15 s
  histPos = 0; respPos = 0; private acc = 0; private accR = 0;

  get co() { return (this.hr * this.sv) / 1000; }              // L/min
  get mve() { return this.rr * this.tv; }                        // minute ventilation, L/min
  get map() { return this.dia + (this.sys - this.dia) / 3; }     // mean arterial pressure

  step(dt: number) {
    dt = Math.min(dt, 0.1);
    this.time += dt;
    const t = ACTIVITY[this.activity], k = 1 - Math.exp(-dt / 4); // time constant ~4 s
    this.hr += (t.hr - this.hr) * k; this.rr += (t.rr - this.rr) * k;
    this.sys += (t.sys - this.sys) * k; this.dia += (t.dia - this.dia) * k;
    this.sv += (t.sv - this.sv) * k; this.tv += (t.tv - this.tv) * k; this.spo2 += (t.spo2 - this.spo2) * k;
    // Sinus variability: HR rises slightly on inspiration (respiratory sinus arrhythmia).
    const hrNow = this.hr * (1 + 0.04 * Math.sin(this.breath * Math.PI * 2));
    const prev = this.beat;
    this.beat = (this.beat + (dt * hrNow) / 60) % 1;
    this.sinceR += dt;
    if (this.beat < prev) { this.sinceR = 0; this.onBeat?.(Math.min(1, 0.55 + (this.hr - 50) / 220)); }
    this.breath = (this.breath + (dt * this.rr) / 60) % 1;
    // samples for the traces
    this.acc += dt;
    while (this.acc >= 1 / 120) {
      this.acc -= 1 / 120;
      this.ecgHist[this.histPos] = this.ecg(this.beat); this.histPos = (this.histPos + 1) % this.ecgHist.length;
    }
    this.accR += dt;
    while (this.accR >= 1 / 120) { this.accR -= 1 / 120; this.respHist[this.respPos] = this.volume; this.respPos = (this.respPos + 1) % this.respHist.length; }
  }

  /** Synthetic ECG (mV): P, QRS and T waves as a function of phase, with realistic durations in seconds. */
  ecg(phase: number) {
    const T = 60 / this.hr, s = phase * T; // time since R
    const g = (mu: number, sd: number, a: number) => a * Math.exp(-0.5 * ((s - mu) / sd) ** 2);
    const tw = Math.min(0.3, 0.16 + 0.1 * T); // QT shortens as HR increases
    const sP = s > T * 0.75 ? s - T : s;       // P wave just before the next QRS
    const gp = (mu: number, sd: number, a: number) => a * Math.exp(-0.5 * ((sP - mu) / sd) ** 2);
    return gp(-0.16, 0.025, 0.15) + g(-0.025, 0.008, -0.12) + g(0, 0.011, 1.25) + g(0.028, 0.01, -0.3) + g(tw, 0.045, 0.32);
  }

  /** Relative lung volume 0..1: active inspiration (~40 % of the cycle), passive expiration. */
  get volume() {
    const p = this.breath;
    return p < 0.4 ? 0.5 - 0.5 * Math.cos((p / 0.4) * Math.PI) : 0.5 + 0.5 * Math.cos(((p - 0.4) / 0.6) * Math.PI);
  }
  /** Atrial contraction (0..1), just before the QRS. */
  get atrial() { const T = 60 / this.hr, s = this.beat * T, sp = s > T * 0.75 ? s - T : s; return Math.exp(-0.5 * ((sp + 0.1) / 0.05) ** 2); }
  /** Ventricular contraction (0..1): systole, from R to the end of the T wave. */
  get ventricular() {
    const T = 60 / this.hr, s = this.beat * T, sys = Math.min(0.36, 0.2 + 0.12 * T);
    if (s < 0.02 || s > sys + 0.08) return 0;
    return Math.sin(Math.min(1, (s - 0.02) / sys) * Math.PI) ** 0.8;
  }
}
