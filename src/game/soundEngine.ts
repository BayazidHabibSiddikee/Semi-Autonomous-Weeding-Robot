import { TreatmentToolType } from './types';

interface MotorHumRig {
  baseOsc: OscillatorNode;
  whineOsc: OscillatorNode;
  lfoOsc: OscillatorNode;
  lfoGain: GainNode;
  filter: BiquadFilterNode;
  masterGain: GainNode;
}

class RoverSoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private listeners = new Set<(muted: boolean) => void>();
  private motorRig: MotorHumRig | null = null;
  private motorActive = false;
  private lastLaserAtMs = 0;

  private ensureContext(allowCreate = true): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      if (!allowCreate) return null;
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      if (!allowCreate) return null;
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx.state === 'running' || allowCreate ? this.ctx : null;
  }

  /**
   * Warm up/unlock the Web Audio context synchronously inside a user gesture
   * so continuous motor hum can start without browser autoplay warnings.
   */
  unlock() {
    if (this.muted || typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }

  subscribe(listener: (muted: boolean) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  setMuted(muted: boolean) {
    if (this.muted === muted) return;
    this.muted = muted;
    if (muted) {
      this.stopMotorHum();
    }
    this.listeners.forEach((fn) => fn(this.muted));
  }

  isMuted(): boolean {
    return this.muted;
  }

  private ensureMotorRig(ctx: AudioContext): MotorHumRig {
    if (this.motorRig) return this.motorRig;

    const baseOsc = ctx.createOscillator();
    baseOsc.type = 'triangle';
    baseOsc.frequency.value = 54;

    const whineOsc = ctx.createOscillator();
    whineOsc.type = 'sine';
    whineOsc.frequency.value = 210;

    const lfoOsc = ctx.createOscillator();
    lfoOsc.type = 'sine';
    lfoOsc.frequency.value = 11;

    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 5.5;

    const baseGain = ctx.createGain();
    baseGain.gain.value = 0.72;

    const whineGain = ctx.createGain();
    whineGain.gain.value = 0.24;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 260;
    filter.Q.value = 1.65;

    const masterGain = ctx.createGain();
    masterGain.gain.value = 0.0001;

    lfoOsc.connect(lfoGain);
    lfoGain.connect(baseOsc.frequency);

    baseOsc.connect(baseGain);
    whineOsc.connect(whineGain);
    baseGain.connect(filter);
    whineGain.connect(filter);
    filter.connect(masterGain);
    masterGain.connect(ctx.destination);

    baseOsc.start();
    whineOsc.start();
    lfoOsc.start();

    this.motorRig = {
      baseOsc,
      whineOsc,
      lfoOsc,
      lfoGain,
      filter,
      masterGain,
    };
    return this.motorRig;
  }

  /**
   * Updates continuous brushless motor & drivetrain hum smoothly based on rover speed,
   * steering rate, and tool load. Automatically idles silent when speed is ~0 or muted.
   */
  setMotorHum(
    speedMps: number,
    options?: { turnRateRadS?: number; firing?: boolean; loadFactor?: number }
  ) {
    if (this.muted) {
      this.stopMotorHum();
      return;
    }
    // Only spin up continuous audio once the AudioContext is unlocked & running
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;

    const absSpeed = Math.abs(speedMps);
    const absTurn = Math.abs(options?.turnRateRadS ?? 0);
    const effectiveEffort = Math.min(2.4, absSpeed + absTurn * 0.22);
    const isMoving = effectiveEffort > 0.04;

    if (!isMoving && !this.motorActive) return;

    const rig = this.ensureMotorRig(ctx);
    const now = ctx.currentTime;

    if (!isMoving) {
      this.motorActive = false;
      rig.masterGain.gain.setTargetAtTime(0.0001, now, 0.06);
      return;
    }

    this.motorActive = true;
    const norm = Math.min(1, effectiveEffort / 1.85);
    const loadScale = Math.max(0.8, Math.min(1.35, options?.loadFactor ?? 1));
    const baseFreq = (48 + norm * 62) * loadScale;
    const whineFreq = (175 + norm * 245 + (options?.firing ? 42 : 0)) * loadScale;
    const lfoFreq = 8.5 + norm * 11.5;
    const cutoffHz = 190 + norm * 640;
    const targetGain = 0.018 + norm * 0.046 + (options?.firing ? 0.008 : 0);

    rig.baseOsc.frequency.setTargetAtTime(baseFreq, now, 0.07);
    rig.whineOsc.frequency.setTargetAtTime(whineFreq, now, 0.07);
    rig.lfoOsc.frequency.setTargetAtTime(lfoFreq, now, 0.08);
    rig.filter.frequency.setTargetAtTime(cutoffHz, now, 0.07);
    rig.masterGain.gain.setTargetAtTime(targetGain, now, 0.06);
  }

  stopMotorHum() {
    if (!this.ctx || !this.motorRig) {
      this.motorActive = false;
      return;
    }
    const now = this.ctx.currentTime;
    this.motorRig.masterGain.gain.setTargetAtTime(0.0001, now, 0.04);
    this.motorActive = false;
  }

  playPartSnap(stepIndex: number) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const baseFreq = 240 + stepIndex * 34;
    osc.frequency.setValueAtTime(baseFreq * 0.72, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.45, now + 0.08);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  playBuildComplete() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [392.0, 493.88, 587.33, 783.99];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = now + idx * 0.085;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  playArcIgniter() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (let i = 0; i < 4; i++) {
      const t = now + i * 0.042;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(1450 + i * 160, t);
      osc.frequency.exponentialRampToValueAtTime(420, t + 0.028);
      gain.gain.setValueAtTime(0.06, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.032);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.035);
    }
  }

  /**
   * Dedicated synthetic laser diode capacitor charge + optical excision beam pulse.
   */
  playLaserActivation(intensity = 1.0) {
    const nowMs = performance.now();
    if (nowMs - this.lastLaserAtMs < 95) return;
    this.lastLaserAtMs = nowMs;

    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const amp = Math.max(0.5, Math.min(1.4, intensity));

    // Layer 1: Diode capacitor chirp + beam discharge sweep through resonant bandpass
    const beamOsc = ctx.createOscillator();
    beamOsc.type = 'sawtooth';
    beamOsc.frequency.setValueAtTime(460, now);
    beamOsc.frequency.exponentialRampToValueAtTime(1780, now + 0.032);
    beamOsc.frequency.exponentialRampToValueAtTime(240, now + 0.21);

    const beamFilter = ctx.createBiquadFilter();
    beamFilter.type = 'bandpass';
    beamFilter.frequency.setValueAtTime(1550, now);
    beamFilter.frequency.exponentialRampToValueAtTime(520, now + 0.21);
    beamFilter.Q.setValueAtTime(2.6, now);

    const beamGain = ctx.createGain();
    beamGain.gain.setValueAtTime(0.001, now);
    beamGain.gain.linearRampToValueAtTime(0.095 * amp, now + 0.015);
    beamGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    beamOsc.connect(beamFilter);
    beamFilter.connect(beamGain);
    beamGain.connect(ctx.destination);
    beamOsc.start(now);
    beamOsc.stop(now + 0.23);

    // Layer 2: High-frequency coherent harmonic shimmer
    const shimmerOsc = ctx.createOscillator();
    shimmerOsc.type = 'sine';
    shimmerOsc.frequency.setValueAtTime(2320, now);
    shimmerOsc.frequency.exponentialRampToValueAtTime(1320, now + 0.16);

    const shimmerGain = ctx.createGain();
    shimmerGain.gain.setValueAtTime(0.001, now);
    shimmerGain.gain.linearRampToValueAtTime(0.04 * amp, now + 0.012);
    shimmerGain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);

    shimmerOsc.connect(shimmerGain);
    shimmerGain.connect(ctx.destination);
    shimmerOsc.start(now);
    shimmerOsc.stop(now + 0.18);

    // Layer 3: Relay/shutter micro-transient punch
    const thumpOsc = ctx.createOscillator();
    thumpOsc.type = 'triangle';
    thumpOsc.frequency.setValueAtTime(185, now);
    thumpOsc.frequency.exponentialRampToValueAtTime(62, now + 0.06);

    const thumpGain = ctx.createGain();
    thumpGain.gain.setValueAtTime(0.08 * amp, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

    thumpOsc.connect(thumpGain);
    thumpGain.connect(ctx.destination);
    thumpOsc.start(now);
    thumpOsc.stop(now + 0.07);
  }

  playTreatment(tool: TreatmentToolType) {
    if (tool === 'laser') {
      this.playLaserActivation(1.0);
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (tool === 'grinder') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.linearRampToValueAtTime(215, now + 0.14);
      osc.frequency.linearRampToValueAtTime(125, now + 0.34);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.38);
      return;
    }

    // Flame jet whoosh (low-mid roaring butane torch after arc ignition)
    const bufferSize = Math.floor(ctx.sampleRate * 0.42);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      const env = Math.min(1, i / (bufferSize * 0.12)) * Math.exp(-i / (bufferSize * 0.65));
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(320, now);
    filter.frequency.exponentialRampToValueAtTime(580, now + 0.14);
    filter.frequency.exponentialRampToValueAtTime(240, now + 0.4);
    filter.Q.setValueAtTime(0.95, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
  }

  /**
   * Industrial dual-tone safety klaxon + contactor latch sound for Software E-Stop activation.
   */
  playEstopAlert() {
    this.stopMotorHum();
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Contactor relay snap
    const latchOsc = ctx.createOscillator();
    const latchGain = ctx.createGain();
    latchOsc.type = 'triangle';
    latchOsc.frequency.setValueAtTime(220, now);
    latchOsc.frequency.exponentialRampToValueAtTime(55, now + 0.055);
    latchGain.gain.setValueAtTime(0.14, now);
    latchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    latchOsc.connect(latchGain);
    latchGain.connect(ctx.destination);
    latchOsc.start(now);
    latchOsc.stop(now + 0.07);

    // Three-pulse high-contrast safety klaxon (880 Hz / 620 Hz / 880 Hz)
    const pulses = [
      { offset: 0.015, freq: 880, dur: 0.13 },
      { offset: 0.165, freq: 620, dur: 0.13 },
      { offset: 0.315, freq: 880, dur: 0.18 },
    ];
    for (const p of pulses) {
      const t = now + p.offset;
      const oscA = ctx.createOscillator();
      const oscB = ctx.createOscillator();
      oscA.type = 'sawtooth';
      oscB.type = 'square';
      oscA.frequency.setValueAtTime(p.freq, t);
      oscB.frequency.setValueAtTime(p.freq * 1.008, t);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2100, t);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.075, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, t + p.dur);

      oscA.connect(filter);
      oscB.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      oscA.start(t);
      oscB.start(t);
      oscA.stop(t + p.dur + 0.01);
      oscB.stop(t + p.dur + 0.01);
    }
  }

  /**
   * Clean two-tone ascending confirmation when Software E-Stop is cleared.
   */
  playEstopClear() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const tones = [523.25, 783.99];
    tones.forEach((freq, idx) => {
      const t = now + idx * 0.08;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.09, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  playAlert() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.setValueAtTime(420, now + 0.08);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  playMissionComplete() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.1;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.12, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.45);
    });
  }
}

export const soundEngine = new RoverSoundEngine();
