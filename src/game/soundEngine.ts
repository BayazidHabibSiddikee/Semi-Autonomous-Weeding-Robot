import { TreatmentToolType } from './types';

export type ProximityWarningSeverity = 'warning' | 'critical';

export interface ProximityWarningInput {
  targetId: string;
  severity: ProximityWarningSeverity;
  edgeDistanceM: number;
  relBearingDeg?: number;
  isMoving: boolean;
  isHalted?: boolean;
}

interface MotorHumRig {
  baseOsc: OscillatorNode;
  whineOsc: OscillatorNode;
  gearOsc: OscillatorNode;
  lfoOsc: OscillatorNode;
  lfoGain: GainNode;
  filterLfoGain: GainNode;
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
  private lastLaserPulseAtMs = 0;

  // Proximity warning cadence & anti-spam tracking
  private lastProximityBeepAtMs = 0;
  private lastProximityTargetKey: string | null = null;
  private lastProximityEdgeDistM = Infinity;
  private stationaryBeepCount = 0;
  private lastBatteryAlertAtMs = 0;

  private ensureContext(allowCreate = true): AudioContext | null {
    if (this.muted) return null;
    return this.ensureAlertContext(allowCreate, false);
  }

  private ensureAlertContext(
    allowCreate = true,
    bypassGlobalMute = false
  ): AudioContext | null {
    if (this.muted && !bypassGlobalMute) return null;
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
   * Connect a node to ctx.destination with optional gentle stereo panning based on
   * relative bearing in degrees (-180..180, + = right, - = left).
   */
  private connectWithOptionalPan(
    ctx: AudioContext,
    source: AudioNode,
    relBearingDeg = 0
  ) {
    if (
      Math.abs(relBearingDeg) > 4 &&
      typeof ctx.createStereoPanner === 'function'
    ) {
      const panner = ctx.createStereoPanner();
      const pan = Math.max(-0.55, Math.min(0.55, Math.sin((relBearingDeg * Math.PI) / 180) * 0.55));
      panner.pan.setValueAtTime(pan, ctx.currentTime);
      source.connect(panner);
      panner.connect(ctx.destination);
      return;
    }
    source.connect(ctx.destination);
  }

  /**
   * Warm up/unlock the Web Audio context synchronously inside a user gesture
   * so continuous motor hum and proximity chimes can start without autoplay blocks.
   */
  unlock(bypassGlobalMute = false) {
    if ((this.muted && !bypassGlobalMute) || typeof window === 'undefined') return;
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

  isUnlocked(): boolean {
    return Boolean(this.ctx && this.ctx.state === 'running');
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
      this.resetProximityState();
    }
    this.listeners.forEach((fn) => fn(this.muted));
  }

  isMuted(): boolean {
    return this.muted;
  }

  private ensureMotorRig(ctx: AudioContext): MotorHumRig {
    if (this.motorRig) return this.motorRig;

    // 1. Planetary hub drivetrain rumble
    const baseOsc = ctx.createOscillator();
    baseOsc.type = 'triangle';
    baseOsc.frequency.value = 52;

    // 2. Brushless stator inverter whine
    const whineOsc = ctx.createOscillator();
    whineOsc.type = 'sine';
    whineOsc.frequency.value = 210;

    // 3. Reduction gearbox harmonic whir
    const gearOsc = ctx.createOscillator();
    gearOsc.type = 'triangle';
    gearOsc.frequency.value = 320;

    // 4. Wheel-rotation & torque ripple LFO
    const lfoOsc = ctx.createOscillator();
    lfoOsc.type = 'sine';
    lfoOsc.frequency.value = 10.5;

    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 4.8;

    const filterLfoGain = ctx.createGain();
    filterLfoGain.gain.value = 28;

    const baseGain = ctx.createGain();
    baseGain.gain.value = 0.68;

    const whineGain = ctx.createGain();
    whineGain.gain.value = 0.25;

    const gearGain = ctx.createGain();
    gearGain.gain.value = 0.085;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 270;
    filter.Q.value = 1.8;

    const masterGain = ctx.createGain();
    masterGain.gain.value = 0.0001;

    lfoOsc.connect(lfoGain);
    lfoGain.connect(baseOsc.frequency);

    lfoOsc.connect(filterLfoGain);
    filterLfoGain.connect(filter.frequency);

    baseOsc.connect(baseGain);
    whineOsc.connect(whineGain);
    gearOsc.connect(gearGain);

    baseGain.connect(filter);
    whineGain.connect(filter);
    gearGain.connect(filter);
    filter.connect(masterGain);
    masterGain.connect(ctx.destination);

    baseOsc.start();
    whineOsc.start();
    gearOsc.start();
    lfoOsc.start();

    this.motorRig = {
      baseOsc,
      whineOsc,
      gearOsc,
      lfoOsc,
      lfoGain,
      filterLfoGain,
      filter,
      masterGain,
    };
    return this.motorRig;
  }

  /**
   * Updates continuous brushless motor & planetary gearbox whirring smoothly based on
   * rover speed, differential steering rate, and terrain/tool load.
   */
  setMotorHum(
    speedMps: number,
    options?: { turnRateRadS?: number; firing?: boolean; loadFactor?: number }
  ) {
    if (this.muted) {
      this.stopMotorHum();
      return;
    }
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;

    const absSpeed = Math.abs(speedMps);
    const absTurn = Math.abs(options?.turnRateRadS ?? 0);
    const effectiveEffort = Math.min(2.4, absSpeed + absTurn * 0.26);
    const isMoving = effectiveEffort > 0.035;

    if (!isMoving && !this.motorActive) return;

    const rig = this.ensureMotorRig(ctx);
    const now = ctx.currentTime;

    if (!isMoving) {
      this.motorActive = false;
      rig.masterGain.gain.setTargetAtTime(0.0001, now, 0.055);
      return;
    }

    this.motorActive = true;
    const norm = Math.min(1, effectiveEffort / 1.75);
    const steerTorqueBoost = Math.min(0.28, absTurn * 0.14);
    const loadScale = Math.max(0.82, Math.min(1.38, options?.loadFactor ?? 1));

    const baseFreq = (48 + norm * 64 + steerTorqueBoost * 18) * loadScale;
    const whineFreq = (185 + norm * 265 + (options?.firing ? 36 : 0)) * loadScale;
    const gearFreq = (285 + norm * 420 + steerTorqueBoost * 95) * loadScale;
    const lfoFreq = 8.5 + norm * 12.5 + steerTorqueBoost * 4;
    const cutoffHz = 210 + norm * 660 + steerTorqueBoost * 140;
    const targetGain = 0.019 + norm * 0.044 + steerTorqueBoost * 0.01 + (options?.firing ? 0.006 : 0);

    rig.baseOsc.frequency.setTargetAtTime(baseFreq, now, 0.065);
    rig.whineOsc.frequency.setTargetAtTime(whineFreq, now, 0.065);
    rig.gearOsc.frequency.setTargetAtTime(gearFreq, now, 0.065);
    rig.lfoOsc.frequency.setTargetAtTime(lfoFreq, now, 0.075);
    rig.filter.frequency.setTargetAtTime(cutoffHz, now, 0.065);
    rig.masterGain.gain.setTargetAtTime(targetGain, now, 0.055);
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

  resetProximityState() {
    this.lastProximityTargetKey = null;
    this.lastProximityEdgeDistM = Infinity;
    this.stationaryBeepCount = 0;
  }

  /**
   * Distance-graded ultrasonic / LiDAR proximity warning synthesizer.
   * Modulates both repeat cadence and pitch as obstacle clearance shrinks,
   * while suppressing endless beeps when stationary at rest.
   */
  updateProximityWarning(input: ProximityWarningInput | null): boolean {
    if (this.muted || !input) {
      if (!input) {
        this.resetProximityState();
      }
      return false;
    }

    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return false;

    const nowMs = performance.now();
    const targetKey = `${input.targetId}:${input.severity}`;
    const isNewAlert = targetKey !== this.lastProximityTargetKey;
    const isClosing = input.edgeDistanceM < this.lastProximityEdgeDistM - 0.03;

    if (isNewAlert) {
      this.stationaryBeepCount = 0;
    }

    if (!input.isMoving && !isClosing && !isNewAlert) {
      // Allow up to 2 stationary reminder chirps on hold/arrival, then stay silent until motion resumes
      if (this.stationaryBeepCount >= (input.isHalted ? 1 : 2)) {
        this.lastProximityTargetKey = targetKey;
        this.lastProximityEdgeDistM = input.edgeDistanceM;
        return false;
      }
    } else if (input.isMoving || isClosing) {
      this.stationaryBeepCount = 0;
    }

    const intervalMs =
      input.severity === 'critical'
        ? 165 + Math.max(0, Math.min(1, (input.edgeDistanceM - 0.1) / 0.48)) * 145
        : 360 + Math.max(0, Math.min(1, (input.edgeDistanceM - 0.58) / 0.77)) * 420;

    if (!isNewAlert && nowMs - this.lastProximityBeepAtMs < intervalMs) {
      return false;
    }

    this.lastProximityBeepAtMs = nowMs;
    this.lastProximityTargetKey = targetKey;
    this.lastProximityEdgeDistM = input.edgeDistanceM;
    if (!input.isMoving && !isClosing) {
      this.stationaryBeepCount += 1;
    }

    this.playProximityWarning(input.edgeDistanceM, input.severity, input.relBearingDeg ?? 0);
    return true;
  }

  playProximityWarning(
    distanceM: number,
    severity: ProximityWarningSeverity,
    relBearingDeg = 0
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(severity === 'critical' ? 2600 : 1950, now);
    filter.Q.setValueAtTime(1.4, now);

    const masterGain = ctx.createGain();
    filter.connect(masterGain);
    this.connectWithOptionalPan(ctx, masterGain, relBearingDeg);

    if (severity === 'critical') {
      const closeness = 1 - Math.max(0, Math.min(1, distanceM / 0.58));
      const baseHz = 980 + closeness * 280;

      const oscA = ctx.createOscillator();
      oscA.type = 'sine';
      oscA.frequency.setValueAtTime(baseHz, now);
      oscA.frequency.setValueAtTime(baseHz * 1.24, now + 0.032);

      const oscB = ctx.createOscillator();
      oscB.type = 'triangle';
      oscB.frequency.setValueAtTime(baseHz * 0.5, now);
      oscB.frequency.setValueAtTime(baseHz * 0.62, now + 0.032);

      const harmGain = ctx.createGain();
      harmGain.gain.setValueAtTime(0.24, now);

      masterGain.gain.setValueAtTime(0.001, now);
      masterGain.gain.linearRampToValueAtTime(0.078, now + 0.008);
      masterGain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

      oscA.connect(filter);
      oscB.connect(harmGain);
      harmGain.connect(filter);

      oscA.start(now);
      oscB.start(now);
      oscA.stop(now + 0.085);
      oscB.stop(now + 0.085);
    } else {
      const closeness = 1 - Math.max(0, Math.min(1, (distanceM - 0.58) / 0.77));
      const baseHz = 660 + closeness * 210;

      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseHz, now);
      osc.frequency.exponentialRampToValueAtTime(baseHz * 1.08, now + 0.045);

      const subOsc = ctx.createOscillator();
      subOsc.type = 'triangle';
      subOsc.frequency.setValueAtTime(baseHz * 0.5, now);

      const subGain = ctx.createGain();
      subGain.gain.setValueAtTime(0.18, now);

      masterGain.gain.setValueAtTime(0.001, now);
      masterGain.gain.linearRampToValueAtTime(0.048, now + 0.008);
      masterGain.gain.exponentialRampToValueAtTime(0.001, now + 0.062);

      osc.connect(filter);
      subOsc.connect(subGain);
      subGain.connect(filter);

      osc.start(now);
      subOsc.start(now);
      osc.stop(now + 0.07);
      subOsc.stop(now + 0.07);
    }
  }

  /**
   * Distinct mechanical bumper thud + safety halt tone when colliding with a solid obstacle.
   */
  playObstacleCollision() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Mechanical chassis thump
    const thudOsc = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thudOsc.type = 'triangle';
    thudOsc.frequency.setValueAtTime(145, now);
    thudOsc.frequency.exponentialRampToValueAtTime(42, now + 0.12);
    thudGain.gain.setValueAtTime(0.15, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    thudOsc.connect(thudGain);
    thudGain.connect(ctx.destination);
    thudOsc.start(now);
    thudOsc.stop(now + 0.15);

    // Urgent two-tone collision lock alert
    const tones = [760, 510];
    tones.forEach((freq, i) => {
      const t = now + 0.02 + i * 0.085;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1800, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.07, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.075);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.085);
    });
  }

  /**
   * Descending radar lock-hold tone when ToF / obstacle avoidance triggers a safety stop.
   */
  playProximityHalt() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [920, 640];
    notes.forEach((freq, i) => {
      const t = now + i * 0.075;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.075, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.085);
    });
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
   * Dedicated synthetic laser diode capacitor charge + optical excision beam strike.
   */
  playLaserActivation(intensity = 1.0, pulseDurationMs = 65) {
    const nowMs = performance.now();
    if (nowMs - this.lastLaserAtMs < 95) return;
    this.lastLaserAtMs = nowMs;

    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const amp = Math.max(0.5, Math.min(1.4, intensity));
    const durScale = Math.max(0.6, Math.min(1.75, 0.65 + (pulseDurationMs / 250) * 1.1));
    const sweepDur = 0.21 * durScale;

    // Layer 1: Diode capacitor chirp + beam discharge sweep through resonant bandpass
    const beamOsc = ctx.createOscillator();
    beamOsc.type = 'sawtooth';
    beamOsc.frequency.setValueAtTime(520, now);
    beamOsc.frequency.exponentialRampToValueAtTime(1920, now + 0.032);
    beamOsc.frequency.exponentialRampToValueAtTime(250, now + sweepDur);

    const beamFilter = ctx.createBiquadFilter();
    beamFilter.type = 'bandpass';
    beamFilter.frequency.setValueAtTime(1650, now);
    beamFilter.frequency.exponentialRampToValueAtTime(540, now + sweepDur);
    beamFilter.Q.setValueAtTime(2.6, now);

    const beamGain = ctx.createGain();
    beamGain.gain.setValueAtTime(0.001, now);
    beamGain.gain.linearRampToValueAtTime(0.105 * amp, now + 0.014);
    beamGain.gain.exponentialRampToValueAtTime(0.001, now + sweepDur + 0.01);

    beamOsc.connect(beamFilter);
    beamFilter.connect(beamGain);
    beamGain.connect(ctx.destination);
    beamOsc.start(now);
    beamOsc.stop(now + sweepDur + 0.025);

    // Layer 2: High-frequency coherent harmonic shimmer
    const shimmerDur = 0.16 * durScale;
    const shimmerOsc = ctx.createOscillator();
    shimmerOsc.type = 'sine';
    shimmerOsc.frequency.setValueAtTime(2460, now);
    shimmerOsc.frequency.exponentialRampToValueAtTime(1380, now + shimmerDur);

    const shimmerGain = ctx.createGain();
    shimmerGain.gain.setValueAtTime(0.001, now);
    shimmerGain.gain.linearRampToValueAtTime(0.044 * amp, now + 0.012);
    shimmerGain.gain.exponentialRampToValueAtTime(0.001, now + shimmerDur + 0.01);

    shimmerOsc.connect(shimmerGain);
    shimmerGain.connect(ctx.destination);
    shimmerOsc.start(now);
    shimmerOsc.stop(now + shimmerDur + 0.025);

    // Layer 3: Relay/shutter micro-transient punch
    const thumpOsc = ctx.createOscillator();
    thumpOsc.type = 'triangle';
    thumpOsc.frequency.setValueAtTime(195, now);
    thumpOsc.frequency.exponentialRampToValueAtTime(60, now + 0.06);

    const thumpGain = ctx.createGain();
    thumpGain.gain.setValueAtTime(0.085 * amp, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

    thumpOsc.connect(thumpGain);
    thumpGain.connect(ctx.destination);
    thumpOsc.start(now);
    thumpOsc.stop(now + 0.07);
  }

  /**
   * Rhythmic sustained ablation micro-pulse while the laser beam tracks a target weed.
   */
  playLaserPulse(intensity = 0.72, pulseDurationMs = 65) {
    const nowMs = performance.now();
    const minIntervalMs = Math.max(55, Math.min(180, pulseDurationMs * 0.95));
    if (nowMs - this.lastLaserPulseAtMs < minIntervalMs || nowMs - this.lastLaserAtMs < 110) return;
    this.lastLaserPulseAtMs = nowMs;

    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const amp = Math.max(0.4, Math.min(1.1, intensity));
    const pulseDurS = Math.max(0.045, Math.min(0.18, (pulseDurationMs / 1000) * 0.9));

    const pulseOsc = ctx.createOscillator();
    pulseOsc.type = 'sawtooth';
    pulseOsc.frequency.setValueAtTime(1280, now);
    pulseOsc.frequency.exponentialRampToValueAtTime(420, now + pulseDurS);

    const pulseFilter = ctx.createBiquadFilter();
    pulseFilter.type = 'bandpass';
    pulseFilter.frequency.setValueAtTime(1320, now);
    pulseFilter.Q.setValueAtTime(3.1, now);

    const pulseGain = ctx.createGain();
    pulseGain.gain.setValueAtTime(0.001, now);
    pulseGain.gain.linearRampToValueAtTime(0.048 * amp, now + 0.008);
    pulseGain.gain.exponentialRampToValueAtTime(0.001, now + pulseDurS + 0.005);

    pulseOsc.connect(pulseFilter);
    pulseFilter.connect(pulseGain);
    pulseGain.connect(ctx.destination);
    pulseOsc.start(now);
    pulseOsc.stop(now + pulseDurS + 0.015);
  }

  /**
   * Crisp optical lock confirmation chime when laser ablation finishes a weed target.
   */
  playLaserExcisionComplete() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1480, now);
    osc.frequency.exponentialRampToValueAtTime(1960, now + 0.055);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.055, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.11);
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
    this.resetProximityState();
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

  /**
   * Optional Control Center telemetry chime when a rover drops below the
   * configured auto-recharge battery threshold. Uses a gentle lowpass envelope
   * and an anti-spam cooldown so simultaneous low-battery events merge cleanly.
   */
  playBatteryThresholdAlert(options?: {
    critical?: boolean;
    test?: boolean;
    bypassGlobalMute?: boolean;
  }): boolean {
    const nowMs = performance.now();
    if (!options?.test && nowMs - this.lastBatteryAlertAtMs < 1100) {
      return false;
    }

    const ctx = this.ensureAlertContext(true, Boolean(options?.bypassGlobalMute));
    if (!ctx) return false;

    this.lastBatteryAlertAtMs = nowMs;
    const now = ctx.currentTime;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(options?.critical ? 2600 : 2200, now);
    filter.Q.setValueAtTime(1.1, now);
    filter.connect(ctx.destination);

    const sequence = options?.critical
      ? [
          { offset: 0, freq: 932.33, endFreq: 698.46, dur: 0.11, peak: 0.085 },
          { offset: 0.145, freq: 932.33, endFreq: 698.46, dur: 0.11, peak: 0.085 },
          { offset: 0.29, freq: 1046.5, endFreq: 783.99, dur: 0.16, peak: 0.09 },
        ]
      : [
          { offset: 0, freq: 783.99, endFreq: 659.25, dur: 0.105, peak: 0.075 },
          { offset: 0.135, freq: 587.33, endFreq: 880.0, dur: 0.15, peak: 0.08 },
        ];

    for (const step of sequence) {
      const t = now + step.offset;
      const mainOsc = ctx.createOscillator();
      const overtoneOsc = ctx.createOscillator();
      const overtoneGain = ctx.createGain();
      const env = ctx.createGain();

      mainOsc.type = 'triangle';
      mainOsc.frequency.setValueAtTime(step.freq, t);
      mainOsc.frequency.exponentialRampToValueAtTime(step.endFreq, t + step.dur * 0.8);

      overtoneOsc.type = 'sine';
      overtoneOsc.frequency.setValueAtTime(step.freq * 1.5, t);
      overtoneGain.gain.setValueAtTime(0.22, t);

      env.gain.setValueAtTime(0.0008, t);
      env.gain.linearRampToValueAtTime(step.peak, t + 0.014);
      env.gain.exponentialRampToValueAtTime(0.0008, t + step.dur);

      mainOsc.connect(env);
      overtoneOsc.connect(overtoneGain);
      overtoneGain.connect(env);
      env.connect(filter);

      mainOsc.start(t);
      overtoneOsc.start(t);
      mainOsc.stop(t + step.dur + 0.015);
      overtoneOsc.stop(t + step.dur + 0.015);
    }

    return true;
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
