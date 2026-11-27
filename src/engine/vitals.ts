/**
 * Webcam-based vital sign estimates (not a medical device).
 * - Pulse: remote photoplethysmography (rPPG) with the POS "Plane-Orthogonal-to-Skin" method
 *   (Wang, den Brinker, Stuijk, de Haan, IEEE TBME 2017) on forehead and cheeks, then a 0.7-3.5 Hz spectral peak.
 * - Breathing: vertical head micro-motion, 0.1-0.7 Hz spectral peak.
 * - Blinks: hysteresis threshold on the eyeBlink blendshapes.
 */
const FS = 30;            // resampling rate (Hz)
const WIN = 300;          // 10 s of history
const FOREHEAD = [10, 338, 297, 332, 333, 299, 337, 151, 108, 69, 104, 103, 67, 109];
const CHEEK_L = [425, 411, 352, 346, 347, 330, 266, 371, 355];
const CHEEK_R = [205, 187, 123, 117, 118, 101, 36, 142, 126];

function fft(re: Float64Array, im: Float64Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (-2 * Math.PI) / len, wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const ur = re[i + k], ui = im[i + k], vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci, vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
        re[i + k] = ur + vr; im[i + k] = ui + vi; re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}

/** Dominant frequency in [lo, hi] Hz and its signal-to-noise ratio (dB). */
function spectrum(x: Float64Array, lo: number, hi: number, harmonic = true) {
  const N = 1024, re = new Float64Array(N), im = new Float64Array(N);
  const m = x.reduce((a, b) => a + b, 0) / x.length;
  for (let i = 0; i < x.length; i++) re[i] = (x[i] - m) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (x.length - 1))); // Hann
  fft(re, im);
  const P = new Float64Array(N / 2); for (let k = 0; k < N / 2; k++) P[k] = re[k] ** 2 + im[k] ** 2;
  const kLo = Math.ceil((lo * N) / FS), kHi = Math.floor((hi * N) / FS);
  let kb = kLo; for (let k = kLo; k <= kHi; k++) if (P[k] > P[kb]) kb = k;
  const a = P[kb - 1] ?? 0, b = P[kb], c = P[kb + 1] ?? 0, d = (a - c) / (2 * (a - 2 * b + c) || 1); // parabolic peak interpolation
  const f = ((kb + (Number.isFinite(d) ? Math.max(-0.5, Math.min(0.5, d)) : 0)) * FS) / N;
  let sig = 0, tot = 0; const w = Math.round((0.12 * N) / FS);
  for (let k = kLo; k <= Math.min(N / 2 - 1, kHi * 2); k++) {
    tot += P[k];
    if (Math.abs(k - kb) <= w || (harmonic && Math.abs(k - 2 * kb) <= w)) sig += P[k];
  }
  return { f, snr: 10 * Math.log10(sig / Math.max(tot - sig, 1e-12)) };
}

export interface VitalsState {
  bpm: number | null; bpmQuality: number; rpm: number | null; rpmQuality: number; blinks: number | null;
  wave: Float32Array; samples: number;
}

export class Vitals {
  private t: number[] = []; private rgb: [number, number, number][] = []; private headY: number[] = []; private headT: number[] = [];
  private canvas = document.createElement('canvas'); private ctx = this.canvas.getContext('2d', { willReadFrequently: true })!;
  private bpmHist: number[] = []; private lastCalc = 0; private blinkTimes: number[] = []; private blinkClosed = false; private t0 = performance.now();
  readonly state: VitalsState = { bpm: null, bpmQuality: 0, rpm: null, rpmQuality: 0, blinks: null, wave: new Float32Array(WIN), samples: 0 };
  onBeat?: () => void;
  private lastPeak = 0;

  constructor() { this.canvas.width = 192; this.canvas.height = 108; }

  reset() { this.t = []; this.rgb = []; this.headY = []; this.headT = []; this.bpmHist = []; this.state.bpm = null; this.state.rpm = null; }

  /** Mean skin RGB (forehead + cheeks) on the current frame. Landmarks are normalized image coordinates. */
  sampleVideo(video: HTMLVideoElement, lm: { x: number; y: number }[], now: number) {
    const W = this.canvas.width, H = this.canvas.height;
    this.ctx.drawImage(video, 0, 0, W, H);
    const img = this.ctx.getImageData(0, 0, W, H).data;
    let r = 0, g = 0, b = 0, n = 0;
    for (const poly of [FOREHEAD, CHEEK_L, CHEEK_R]) {
      const P = poly.map((i) => [lm[i].x * W, lm[i].y * H]);
      let x0 = W, x1 = 0, y0 = H, y1 = 0;
      for (const [x, y] of P) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(H - 1, Math.ceil(y1)); y++)
        for (let x = Math.max(0, Math.floor(x0)); x <= Math.min(W - 1, Math.ceil(x1)); x++) {
          let inside = false; // point-in-polygon test
          for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
            if ((P[i][1] > y) !== (P[j][1] > y) && x < ((P[j][0] - P[i][0]) * (y - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) inside = !inside;
          }
          if (!inside) continue;
          const o = (y * W + x) * 4; r += img[o]; g += img[o + 1]; b += img[o + 2]; n++;
        }
    }
    if (n > 20) this.push(now, r / n, g / n, b / n);
  }

  /** Raw RGB sample (also used by the demo mode). */
  push(now: number, r: number, g: number, b: number) {
    this.t.push(now / 1000); this.rgb.push([r, g, b]);
    while (this.t.length && this.t[this.t.length - 1] - this.t[0] > WIN / FS + 1) { this.t.shift(); this.rgb.shift(); }
  }

  head(now: number, y: number) {
    this.headT.push(now / 1000); this.headY.push(y);
    while (this.headT.length && this.headT[this.headT.length - 1] - this.headT[0] > 30) { this.headT.shift(); this.headY.shift(); }
  }

  blink(now: number, left: number, right: number) {
    const v = (left + right) / 2;
    if (!this.blinkClosed && v > 0.55) { this.blinkClosed = true; this.blinkTimes.push(now); }
    if (this.blinkClosed && v < 0.3) this.blinkClosed = false;
    while (this.blinkTimes.length && now - this.blinkTimes[0] > 60000) this.blinkTimes.shift();
    const span = Math.min(60000, now - this.t0);
    this.state.blinks = span > 15000 ? (this.blinkTimes.length * 60000) / span : null;
  }

  private resample(t: number[], v: number[], n: number) {
    const out = new Float64Array(n), tEnd = t[t.length - 1], tStart = tEnd - (n - 1) / FS;
    let j = 0;
    for (let i = 0; i < n; i++) {
      const ti = tStart + i / FS; while (j < t.length - 2 && t[j + 1] < ti) j++;
      const a = (ti - t[j]) / Math.max(t[j + 1] - t[j], 1e-6); out[i] = v[j] + (v[j + 1] - v[j]) * Math.max(0, Math.min(1, a));
    }
    return out;
  }

  /** Call every frame; estimates are recomputed every 0.5 s. */
  update(now: number) {
    const st = this.state;
    st.samples = this.t.length;
    if (now - this.lastCalc < 500) { this.beatCheck(now); return; }
    this.lastCalc = now;
    const span = this.t.length > 1 ? this.t[this.t.length - 1] - this.t[0] : 0;
    if (span > 5) {
      const n = Math.min(WIN, Math.floor(span * FS));
      const R = this.resample(this.t, this.rgb.map((c) => c[0]), n), G = this.resample(this.t, this.rgb.map((c) => c[1]), n), B = this.resample(this.t, this.rgb.map((c) => c[2]), n);
      // POS: 1.6 s windows, temporal normalization, projection orthogonal to skin tone, overlap-add.
      const L = Math.round(1.6 * FS), h = new Float64Array(n);
      for (let s = 0; s + L <= n; s++) {
        let mr = 0, mg = 0, mb = 0; for (let i = s; i < s + L; i++) { mr += R[i]; mg += G[i]; mb += B[i]; }
        mr /= L; mg /= L; mb /= L;
        const s1 = new Float64Array(L), s2 = new Float64Array(L);
        for (let i = 0; i < L; i++) { const r = R[s + i] / mr, g = G[s + i] / mg, b = B[s + i] / mb; s1[i] = g - b; s2[i] = -2 * r + g + b; }
        const sd = (a: Float64Array) => { const m = a.reduce((x, y) => x + y, 0) / a.length; return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length); };
        const alpha = sd(s1) / (sd(s2) || 1);
        let mh = 0; const hh = new Float64Array(L); for (let i = 0; i < L; i++) { hh[i] = s1[i] + alpha * s2[i]; mh += hh[i]; }
        mh /= L; for (let i = 0; i < L; i++) h[s + i] += hh[i] - mh;
      }
      const { f, snr } = spectrum(h, 0.7, 3.5);
      const q = Math.max(0, Math.min(1, (snr + 4) / 10));
      if (q > 0.25) { this.bpmHist.push(f * 60); if (this.bpmHist.length > 7) this.bpmHist.shift(); }
      const sorted = [...this.bpmHist].sort((a, b) => a - b);
      st.bpm = sorted.length >= 3 ? sorted[sorted.length >> 1] : null;
      st.bpmQuality = st.bpmQuality * 0.6 + q * 0.4;
      // display trace: POS signal, 3-tap moving average, normalized
      const wv = st.wave; wv.fill(0); let mx = 1e-9;
      for (let i = 0; i < n; i++) mx = Math.max(mx, Math.abs(h[i]));
      for (let i = 0; i < n; i++) wv[WIN - n + i] = ((h[i - 1] ?? h[i]) + h[i] + (h[i + 1] ?? h[i])) / 3 / mx;
    }
    const hs = this.headT.length > 1 ? this.headT[this.headT.length - 1] - this.headT[0] : 0;
    if (hs > 12) {
      const n = Math.min(900, Math.floor(hs * FS));
      const { f, snr } = spectrum(this.resample(this.headT, this.headY, n), 0.12, 0.7, false);
      const q = Math.max(0, Math.min(1, (snr + 2) / 9));
      st.rpmQuality = st.rpmQuality * 0.6 + q * 0.4;
      st.rpm = q > 0.3 ? f * 60 : st.rpm;
    }
    this.beatCheck(now);
  }

  /** Audible beat paced on the measured pulse. */
  private beatCheck(now: number) {
    const st = this.state; if (!st.bpm || st.bpmQuality < 0.35) return;
    if (now - this.lastPeak > 60000 / st.bpm) { this.lastPeak = now; this.onBeat?.(); }
  }
}
