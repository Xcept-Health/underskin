/**
 * Fully synthesized sound (Web Audio), no audio files.
 * - UI: short, discreet clicks
 * - Ambience: low drone + filtered breath noise + "lub-dub" heartbeat whose intensity follows depth
 * - Voice: the browser speech synthesis (French), preferring on-device voices so it works offline
 */
export class Sound {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private ambGain!: GainNode;
  private heartGain!: GainNode;
  private noiseFilter!: BiquadFilterNode;
  private beatTimer = 0;
  private bpm = 62;
  enabled = true;
  voice = true;
  ambientOn = false;

  private ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return this.ctx; }
    const ctx = new AudioContext(); this.ctx = ctx;
    this.master = ctx.createGain(); this.master.gain.value = this.enabled ? 0.8 : 0; this.master.connect(ctx.destination);
    // Drone: slightly detuned oscillators plus breath noise.
    this.ambGain = ctx.createGain(); this.ambGain.gain.value = 0; this.ambGain.connect(this.master);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420; lp.Q.value = 0.3; lp.connect(this.ambGain);
    for (const [f, g] of [[55, 0.16], [55.4, 0.16], [82.4, 0.06], [110.2, 0.03]] as const) {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      const og = ctx.createGain(); og.gain.value = g; o.connect(og).connect(lp); o.start();
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.05 + Math.random() * 0.05;
      const lg = ctx.createGain(); lg.gain.value = g * 0.5; lfo.connect(lg).connect(og.gain); lfo.start();
    }
    const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let last = 0; for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; } // brown noise
    const noise = ctx.createBufferSource(); noise.buffer = buf; noise.loop = true;
    this.noiseFilter = ctx.createBiquadFilter(); this.noiseFilter.type = 'bandpass'; this.noiseFilter.frequency.value = 300; this.noiseFilter.Q.value = 0.6;
    const ng = ctx.createGain(); ng.gain.value = 0.25;
    noise.connect(this.noiseFilter).connect(ng).connect(this.ambGain); noise.start();
    const breath = ctx.createOscillator(); breath.frequency.value = 0.18;
    const bg = ctx.createGain(); bg.gain.value = 0.15; breath.connect(bg).connect(ng.gain); breath.start();
    // heartbeat bus
    this.heartGain = ctx.createGain(); this.heartGain.gain.value = 0; this.heartGain.connect(this.master);
    return ctx;
  }

  setEnabled(on: boolean) {
    this.enabled = on;
    if (this.ctx) this.master.gain.setTargetAtTime(on ? 0.8 : 0, this.ctx.currentTime, 0.08);
    if (!on) speechSynthesis?.cancel();
  }

  /** Short UI feedback sound. */
  ui(kind: 'tap' | 'on' | 'off' | 'open' | 'notify' = 'tap') {
    if (!this.enabled) return;
    const ctx = this.ensure(), t = ctx.currentTime;
    const notes: Record<string, [number, number][]> = {
      tap: [[1320, 0]], on: [[880, 0], [1320, 0.05]], off: [[1100, 0], [740, 0.05]], open: [[660, 0], [990, 0.06]], notify: [[988, 0], [1318, 0.08]],
    };
    for (const [f, dt] of notes[kind]) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0, t + dt); g.gain.linearRampToValueAtTime(0.045, t + dt + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dt + 0.09);
      o.connect(g).connect(this.master); o.start(t + dt); o.stop(t + dt + 0.1);
    }
  }

  private external = false;
  /** Heartbeat driven by the physiology model (in sync with the rendered heart). */
  beat(strength = 0.7) {
    if (!this.ctx || !this.ambientOn || !this.external) return;
    const ctx = this.ctx, t = ctx.currentTime + 0.01;
    const thump = (at: number, f: number, amp: number) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(f, at); o.frequency.exponentialRampToValueAtTime(f * 0.55, at + 0.12);
      g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(amp, at + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.22);
      o.connect(g).connect(this.heartGain); o.start(at); o.stop(at + 0.25);
    };
    thump(t, 62, 0.5 * strength); thump(t + 0.26, 54, 0.32 * strength);
  }
  /** Breath noise follows lung volume (0..1). */
  breath(v: number) {
    if (!this.ctx || !this.ambientOn) return;
    this.noiseFilter.frequency.setTargetAtTime(260 + v * 520, this.ctx.currentTime, 0.15);
    this.ambGain.gain.setTargetAtTime(0.3 + v * 0.35, this.ctx.currentTime, 0.2);
  }

  /** Immersive ambience. intensity: 0..1 (depth); external: heartbeats are supplied through beat(). */
  ambient(on: boolean, intensity = 0.5, external = false) {
    this.external = external;
    if (!on && !this.ctx) return;
    if (!this.ctx && !(navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive) return; // wait for a user gesture (autoplay policy)
    const ctx = this.ensure(), t = ctx.currentTime;
    this.ambientOn = on;
    this.ambGain.gain.setTargetAtTime(on ? 0.35 + intensity * 0.45 : 0, t, 0.6);
    this.noiseFilter.frequency.setTargetAtTime(500 - intensity * 330, t, 0.8);
    this.heartGain.gain.setTargetAtTime(on ? 0.15 + intensity * 0.85 : 0, t, 0.6);
    this.bpm = 60 + intensity * 8;
    if (on && !external && !this.beatTimer) this.scheduleBeat();
    if (external && this.beatTimer) { clearTimeout(this.beatTimer); this.beatTimer = 0; }
    if (!on && this.beatTimer) { clearTimeout(this.beatTimer); this.beatTimer = 0; }
  }

  private scheduleBeat() {
    const ctx = this.ctx!; const t = ctx.currentTime + 0.02;
    const thump = (at: number, f: number, amp: number) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(f, at); o.frequency.exponentialRampToValueAtTime(f * 0.55, at + 0.12);
      g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(amp, at + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.22);
      o.connect(g).connect(this.heartGain); o.start(at); o.stop(at + 0.25);
    };
    thump(t, 62, 0.5); thump(t + 0.28, 54, 0.32);
    this.beatTimer = window.setTimeout(() => { this.beatTimer = 0; if (this.ambientOn) this.scheduleBeat(); }, 60000 / this.bpm);
  }

  /** Single heartbeat (the pulse measured by the camera). */
  pulse() {
    if (!this.enabled) return;
    const ctx = this.ensure(), t = ctx.currentTime + 0.01;
    for (const [dt, f, amp] of [[0, 62, 0.42], [0.24, 54, 0.26]] as const) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(f, t + dt); o.frequency.exponentialRampToValueAtTime(f * 0.55, t + dt + 0.12);
      g.gain.setValueAtTime(0, t + dt); g.gain.linearRampToValueAtTime(amp, t + dt + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dt + 0.22);
      o.connect(g).connect(this.master); o.start(t + dt); o.stop(t + dt + 0.25);
    }
  }

  /** Voice: on-device (offline) French voices take priority over network voices. */
  onNoVoice?: () => void;
  private warned = false;
  speak(text: string) {
    if (!this.enabled || !this.voice || !('speechSynthesis' in window)) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'fr-FR'; u.rate = 0.98; u.pitch = 0.95; u.volume = 0.9;
    const v = speechSynthesis.getVoices().filter((v) => v.lang?.toLowerCase().startsWith('fr'));
    const score = (x: SpeechSynthesisVoice) => (x.localService ? 10 : 0) + (/Natural|Neural|Premium|Enhanced/i.test(x.name) ? 4 : 0) + (/fr-FR/i.test(x.lang) ? 2 : 0);
    const pick = [...v].sort((a, b) => score(b) - score(a))[0];
    if (pick) u.voice = pick;
    else if (!this.warned && speechSynthesis.getVoices().length) { this.warned = true; this.onNoVoice?.(); }
    speechSynthesis.speak(u);
  }
  stopVoice() { if ('speechSynthesis' in window) speechSynthesis.cancel(); }
}

export const sound = new Sound();
