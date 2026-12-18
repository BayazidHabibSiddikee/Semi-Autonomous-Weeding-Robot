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

const AUDIO_STORAGE_KEY = 'agrirover_audio_synth_v1';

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

export type SoundEffectWaveform = 'sine' | 'triangle' | 'sawtooth' | 'square';

export interface LaserMixerChannelConfig {
  volume: number; // 0..1.5
  baseFreqHz: number; // 220..1200
  peakFreqHz: number; // 900..3600
  shimmerFreqHz: number; // 1000..4200
  waveform: SoundEffectWaveform;
}

export interface MotorMixerChannelConfig {
  volume: number; // 0..1.5
  baseFreqHz: number; // 28..110
  whineFreqHz: number; // 90..420
  gearFreqHz: number; // 140..600
  filterCutoffHz: number; // 120..1200
  waveform: SoundEffectWaveform;
}

export interface EstopMixerChannelConfig {
  volume: number; // 0..1.5
  highToneHz: number; // 520..1600
  lowToneHz: number; // 320..960
  filterCutoffHz: number; // 800..4200
  waveform: SoundEffectWaveform;
}

export interface AudioEffectsMixerConfig {
  laser: LaserMixerChannelConfig;
  motor: MotorMixerChannelConfig;
  estop: EstopMixerChannelConfig;
}

export const DEFAULT_AUDIO_MIXER_CONFIG: AudioEffectsMixerConfig = {
  laser: {
    volume: 1.0,
    baseFreqHz: 520,
    peakFreqHz: 1920,
    shimmerFreqHz: 2560,
    waveform: 'sawtooth',
  },
  motor: {
    volume: 1.0,
    baseFreqHz: 48,
    whineFreqHz: 185,
    gearFreqHz: 285,
    filterCutoffHz: 270,
    waveform: 'triangle',
  },
  estop: {
    volume: 1.0,
    highToneHz: 880,
    lowToneHz: 620,
    filterCutoffHz: 2100,
    waveform: 'sawtooth',
  },
};

function cloneMixer(cfg: AudioEffectsMixerConfig): AudioEffectsMixerConfig {
  return {
    laser: { ...cfg.laser },
    motor: { ...cfg.motor },
    estop: { ...cfg.estop },
  };
}

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fallback;
}

function validWave(w: unknown, fallback: SoundEffectWaveform): SoundEffectWaveform {
  return w === 'sine' || w === 'triangle' || w === 'sawtooth' || w === 'square' ? w : fallback;
}

export interface AudioSynthStatus {
  muted: boolean;
  volume: number;
  contextState: 'uninitialized' | 'suspended' | 'running' | 'closed';
  motorActive: boolean;
  motorSpeedMps: number;
}

function loadSavedAudioConfig(): {
  muted: boolean;
  volume: number;
  mixer: AudioEffectsMixerConfig;
} {
  const defaults = cloneMixer(DEFAULT_AUDIO_MIXER_CONFIG);
  if (typeof window === 'undefined') return { muted: false, volume: 0.85, mixer: defaults };
  try {
    const raw = window.localStorage.getItem(AUDIO_STORAGE_KEY);
    if (!raw) return { muted: false, volume: 0.85, mixer: defaults };
    const parsed = JSON.parse(raw) as Partial<{
      muted: boolean;
      volume: number;
      mixer: Partial<AudioEffectsMixerConfig>;
    }>;
    const m = parsed.mixer;
    const mixer: AudioEffectsMixerConfig = {
      laser: {
        volume: clampNum(m?.laser?.volume, 0, 1.5, defaults.laser.volume),
        baseFreqHz: clampNum(m?.laser?.baseFreqHz, 220, 1200, defaults.laser.baseFreqHz),
        peakFreqHz: clampNum(m?.laser?.peakFreqHz, 900, 3600, defaults.laser.peakFreqHz),
        shimmerFreqHz: clampNum(m?.laser?.shimmerFreqHz, 1000, 4200, defaults.laser.shimmerFreqHz),
        waveform: validWave(m?.laser?.waveform, defaults.laser.waveform),
      },
      motor: {
        volume: clampNum(m?.motor?.volume, 0, 1.5, defaults.motor.volume),
        baseFreqHz: clampNum(m?.motor?.baseFreqHz, 28, 110, defaults.motor.baseFreqHz),
        whineFreqHz: clampNum(m?.motor?.whineFreqHz, 90, 420, defaults.motor.whineFreqHz),
        gearFreqHz: clampNum(m?.motor?.gearFreqHz, 140, 600, defaults.motor.gearFreqHz),
        filterCutoffHz: clampNum(m?.motor?.filterCutoffHz, 120, 1200, defaults.motor.filterCutoffHz),
        waveform: validWave(m?.motor?.waveform, defaults.motor.waveform),
      },
      estop: {
        volume: clampNum(m?.estop?.volume, 0, 1.5, defaults.estop.volume),
        highToneHz: clampNum(m?.estop?.highToneHz, 520, 1600, defaults.estop.highToneHz),
        lowToneHz: clampNum(m?.estop?.lowToneHz, 320, 960, defaults.estop.lowToneHz),
        filterCutoffHz: clampNum(m?.estop?.filterCutoffHz, 800, 4200, defaults.estop.filterCutoffHz),
        waveform: validWave(m?.estop?.waveform, defaults.estop.waveform),
      },
    };
    return {
      muted: Boolean(parsed.muted),
      volume:
        typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
          ? Math.max(0.05, Math.min(1, parsed.volume))
          : 0.85,
      mixer,
    };
  } catch {
    return { muted: false, volume: 0.85, mixer: defaults };
  }
}

class RoverSoundEngine {
  private ctx: AudioContext | null = null;
  private outputBus: GainNode | null = null;
  private muted = loadSavedAudioConfig().muted;
  private volume = loadSavedAudioConfig().volume;
  private mixer: AudioEffectsMixerConfig = loadSavedAudioConfig().mixer;
  private listeners = new Set<(muted: boolean) => void>();
  private stateListeners = new Set<(status: AudioSynthStatus) => void>();
  private mixerListeners = new Set<(mixer: AudioEffectsMixerConfig) => void>();
  private motorRig: MotorHumRig | null = null;
  private motorActive = false;
  private lastMotorSpeedMps = 0;
  private motorTestUntilMs = 0;
  private autoUnlockInstalled = false;
  private lastLaserAtMs = 0;
  private lastLaserPulseAtMs = 0;
  private lastEstopAlertAtMs = 0;
  private lastEstopClearAtMs = 0;

  // Proximity warning cadence & anti-spam tracking
  private lastProximityBeepAtMs = 0;
  private lastProximityTargetKey: string | null = null;
  private lastProximityEdgeDistM = Infinity;
  private stationaryBeepCount = 0;
  private lastBatteryAlertAtMs = 0;
  private lastDiagnosticsAlertAtMs = 0;

  private persistConfig() {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(
        AUDIO_STORAGE_KEY,
        JSON.stringify({ muted: this.muted, volume: this.volume, mixer: this.mixer })
      );
    } catch {
      // ignore storage quota failures
    }
  }

  private emitStatus() {
    const snap = this.getAudioStatus();
    this.stateListeners.forEach((fn) => fn(snap));
  }

  private emitMixer() {
    const snap = this.getMixerConfig();
    this.mixerListeners.forEach((fn) => fn(snap));
  }

  private getOutputDest(ctx: AudioContext): AudioNode {
    if (this.outputBus) {
      return this.outputBus;
    }
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(this.muted ? 0.0001 : this.volume, ctx.currentTime);
    if (typeof ctx.createDynamicsCompressor === 'function') {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.setValueAtTime(-16, ctx.currentTime);
      comp.knee.setValueAtTime(18, ctx.currentTime);
      comp.ratio.setValueAtTime(4, ctx.currentTime);
      comp.attack.setValueAtTime(0.004, ctx.currentTime);
      comp.release.setValueAtTime(0.14, ctx.currentTime);
      masterGain.connect(comp);
      comp.connect(ctx.destination);
    } else {
      masterGain.connect(ctx.destination);
    }
    this.outputBus = masterGain;
    return masterGain;
  }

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
      this.outputBus = null;
      this.motorRig = null;
      this.getOutputDest(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      if (!allowCreate) return null;
      void this.ctx.resume().then(() => this.emitStatus()).catch(() => {});
    }
    if (this.outputBus) {
      this.outputBus.gain.setTargetAtTime(
        this.muted && !bypassGlobalMute ? 0.0001 : this.volume,
        this.ctx.currentTime,
        0.02
      );
    }
    return this.ctx.state === 'running' || allowCreate ? this.ctx : null;
  }

  /**
   * Connect a node to the master output bus with optional gentle stereo panning based on
   * relative bearing in degrees (-180..180, + = right, - = left).
   */
  private connectWithOptionalPan(
    ctx: AudioContext,
    source: AudioNode,
    relBearingDeg = 0
  ) {
    const dest = this.getOutputDest(ctx);
    if (
      Math.abs(relBearingDeg) > 4 &&
      typeof ctx.createStereoPanner === 'function'
    ) {
      const panner = ctx.createStereoPanner();
      const pan = Math.max(-0.55, Math.min(0.55, Math.sin((relBearingDeg * Math.PI) / 180) * 0.55));
      panner.pan.setValueAtTime(pan, ctx.currentTime);
      source.connect(panner);
      panner.connect(dest);
      return;
    }
    source.connect(dest);
  }

  /**
   * Install an idempotent global first-gesture listener so Web Audio unlocks seamlessly
   * whenever the user interacts with buttons or keyboard driving controls.
   */
  installAutoUnlock() {
    if (this.autoUnlockInstalled || typeof window === 'undefined') return;
    this.autoUnlockInstalled = true;
    const handleGesture = () => {
      if (!this.muted) {
        this.unlock();
      }
    };
    window.addEventListener('pointerdown', handleGesture, { passive: true });
    window.addEventListener('keydown', handleGesture, { passive: true });
  }

  /**
   * Warm up/unlock the Web Audio context synchronously inside a user gesture
   * so continuous motor hum, laser zapping, and E-Stop chimes start without autoplay blocks.
   */
  unlock(bypassGlobalMute = false) {
    if ((this.muted && !bypassGlobalMute) || typeof window === 'undefined') return;
    const ctx = this.ensureAlertContext(true, bypassGlobalMute);
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().then(() => this.emitStatus()).catch(() => {});
    } else {
      this.emitStatus();
    }
  }

  isUnlocked(): boolean {
    return Boolean(this.ctx && this.ctx.state === 'running');
  }

  getMasterVolume(): number {
    return this.volume;
  }

  setMasterVolume(nextVolume: number) {
    const clamped = Math.max(0.05, Math.min(1, nextVolume));
    this.volume = clamped;
    this.persistConfig();
    if (this.ctx && this.outputBus && !this.muted) {
      this.outputBus.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
    }
    this.emitStatus();
  }

  getAudioStatus(): AudioSynthStatus {
    return {
      muted: this.muted,
      volume: this.volume,
      contextState: this.ctx ? (this.ctx.state as AudioSynthStatus['contextState']) : 'uninitialized',
      motorActive: this.motorActive,
      motorSpeedMps: this.lastMotorSpeedMps,
    };
  }

  subscribe(listener: (muted: boolean) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  subscribeStatus(listener: (status: AudioSynthStatus) => void): () => void {
    this.stateListeners.add(listener);
    return () => {
      this.stateListeners.delete(listener);
    };
  }

  getMixerConfig(): AudioEffectsMixerConfig {
    return cloneMixer(this.mixer);
  }

  subscribeMixer(listener: (mixer: AudioEffectsMixerConfig) => void): () => void {
    this.mixerListeners.add(listener);
    return () => {
      this.mixerListeners.delete(listener);
    };
  }

  updateMixerConfig(patch: {
    laser?: Partial<LaserMixerChannelConfig>;
    motor?: Partial<MotorMixerChannelConfig>;
    estop?: Partial<EstopMixerChannelConfig>;
  }): AudioEffectsMixerConfig {
    const cur = this.mixer;
    this.mixer = {
      laser: {
        volume: clampNum(patch.laser?.volume, 0, 1.5, cur.laser.volume),
        baseFreqHz: clampNum(patch.laser?.baseFreqHz, 220, 1200, cur.laser.baseFreqHz),
        peakFreqHz: clampNum(patch.laser?.peakFreqHz, 900, 3600, cur.laser.peakFreqHz),
        shimmerFreqHz: clampNum(patch.laser?.shimmerFreqHz, 1000, 4200, cur.laser.shimmerFreqHz),
        waveform: validWave(patch.laser?.waveform, cur.laser.waveform),
      },
      motor: {
        volume: clampNum(patch.motor?.volume, 0, 1.5, cur.motor.volume),
        baseFreqHz: clampNum(patch.motor?.baseFreqHz, 28, 110, cur.motor.baseFreqHz),
        whineFreqHz: clampNum(patch.motor?.whineFreqHz, 90, 420, cur.motor.whineFreqHz),
        gearFreqHz: clampNum(patch.motor?.gearFreqHz, 140, 600, cur.motor.gearFreqHz),
        filterCutoffHz: clampNum(patch.motor?.filterCutoffHz, 120, 1200, cur.motor.filterCutoffHz),
        waveform: validWave(patch.motor?.waveform, cur.motor.waveform),
      },
      estop: {
        volume: clampNum(patch.estop?.volume, 0, 1.5, cur.estop.volume),
        highToneHz: clampNum(patch.estop?.highToneHz, 520, 1600, cur.estop.highToneHz),
        lowToneHz: clampNum(patch.estop?.lowToneHz, 320, 960, cur.estop.lowToneHz),
        filterCutoffHz: clampNum(patch.estop?.filterCutoffHz, 800, 4200, cur.estop.filterCutoffHz),
        waveform: validWave(patch.estop?.waveform, cur.estop.waveform),
      },
    };
    if (this.motorRig) {
      this.motorRig.baseOsc.type = this.mixer.motor.waveform;
      this.motorRig.gearOsc.type = this.mixer.motor.waveform;
    }
    this.persistConfig();
    this.emitMixer();
    return this.getMixerConfig();
  }

  resetMixerConfig(): AudioEffectsMixerConfig {
    this.mixer = cloneMixer(DEFAULT_AUDIO_MIXER_CONFIG);
    if (this.motorRig) {
      this.motorRig.baseOsc.type = this.mixer.motor.waveform;
      this.motorRig.gearOsc.type = this.mixer.motor.waveform;
    }
    this.persistConfig();
    this.emitMixer();
    return this.getMixerConfig();
  }

  setMuted(muted: boolean) {
    if (this.muted === muted) return;
    this.muted = muted;
    this.persistConfig();
    if (muted) {
      this.stopMotorHum();
      this.resetProximityState();
      if (this.ctx && this.outputBus) {
        this.outputBus.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.02);
      }
    } else if (this.ctx && this.outputBus) {
      this.outputBus.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
    }
    this.listeners.forEach((fn) => fn(this.muted));
    this.emitStatus();
  }

  isMuted(): boolean {
    return this.muted;
  }

  private ensureMotorRig(ctx: AudioContext): MotorHumRig {
    if (this.motorRig) return this.motorRig;

    // 1. Planetary hub drivetrain rumble
    const baseOsc = ctx.createOscillator();
    baseOsc.type = this.mixer.motor.waveform;
    baseOsc.frequency.value = this.mixer.motor.baseFreqHz;

    // 2. Brushless stator inverter whine
    const whineOsc = ctx.createOscillator();
    whineOsc.type = 'sine';
    whineOsc.frequency.value = this.mixer.motor.whineFreqHz;

    // 3. Reduction gearbox harmonic whir
    const gearOsc = ctx.createOscillator();
    gearOsc.type = this.mixer.motor.waveform;
    gearOsc.frequency.value = this.mixer.motor.gearFreqHz;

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
    masterGain.connect(this.getOutputDest(ctx));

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
   * Auditions a synthesized rover acceleration + cruise + regenerative brake motor sweep.
   */
  playMotorTestSweep(durationMs = 920) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const mc = this.mixer.motor;
    if (mc.volume <= 0.01) return;
    const rig = this.ensureMotorRig(ctx);
    rig.baseOsc.type = mc.waveform;
    rig.gearOsc.type = mc.waveform;

    const now = ctx.currentTime;
    const durS = Math.max(0.45, Math.min(2.0, durationMs / 1000));
    this.motorTestUntilMs = performance.now() + durS * 1000 + 80;
    this.motorActive = true;
    this.lastMotorSpeedMps = 1.25;

    rig.baseOsc.frequency.cancelScheduledValues(now);
    rig.whineOsc.frequency.cancelScheduledValues(now);
    rig.gearOsc.frequency.cancelScheduledValues(now);
    rig.filter.frequency.cancelScheduledValues(now);
    rig.masterGain.gain.cancelScheduledValues(now);

    rig.baseOsc.frequency.setValueAtTime(mc.baseFreqHz, now);
    rig.baseOsc.frequency.exponentialRampToValueAtTime(mc.baseFreqHz * 2.45, now + durS * 0.45);
    rig.baseOsc.frequency.exponentialRampToValueAtTime(mc.baseFreqHz * 1.08, now + durS);

    rig.whineOsc.frequency.setValueAtTime(mc.whineFreqHz, now);
    rig.whineOsc.frequency.exponentialRampToValueAtTime(mc.whineFreqHz * 2.5, now + durS * 0.48);
    rig.whineOsc.frequency.exponentialRampToValueAtTime(mc.whineFreqHz * 1.05, now + durS);

    rig.gearOsc.frequency.setValueAtTime(mc.gearFreqHz, now);
    rig.gearOsc.frequency.exponentialRampToValueAtTime(mc.gearFreqHz * 2.48, now + durS * 0.48);
    rig.gearOsc.frequency.exponentialRampToValueAtTime(mc.gearFreqHz * 1.02, now + durS);

    rig.filter.frequency.setValueAtTime(Math.max(100, mc.filterCutoffHz * 0.82), now);
    rig.filter.frequency.exponentialRampToValueAtTime(mc.filterCutoffHz * 3.25, now + durS * 0.45);
    rig.filter.frequency.exponentialRampToValueAtTime(Math.max(100, mc.filterCutoffHz * 0.8), now + durS);

    rig.masterGain.gain.setValueAtTime(0.001, now);
    rig.masterGain.gain.linearRampToValueAtTime(0.068 * mc.volume, now + 0.08);
    rig.masterGain.gain.setValueAtTime(0.064 * mc.volume, now + durS * 0.65);
    rig.masterGain.gain.exponentialRampToValueAtTime(0.0001, now + durS);

    window.setTimeout(() => {
      if (performance.now() >= this.motorTestUntilMs - 30) {
        this.motorActive = false;
        this.lastMotorSpeedMps = 0;
        this.emitStatus();
      }
    }, Math.round(durS * 1000) + 90);
    this.emitStatus();
  }

  /**
   * Updates continuous brushless motor & planetary gearbox whirring smoothly based on
   * rover speed, differential steering rate, and terrain/tool load.
   */
  setMotorHum(
    speedMps: number,
    options?: { turnRateRadS?: number; firing?: boolean; loadFactor?: number }
  ) {
    const mc = this.mixer.motor;
    if (this.muted || mc.volume <= 0.01) {
      this.stopMotorHum();
      return;
    }
    if (performance.now() < this.motorTestUntilMs) return;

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
      this.lastMotorSpeedMps = 0;
      rig.masterGain.gain.setTargetAtTime(0.0001, now, 0.055);
      return;
    }

    this.motorActive = true;
    this.lastMotorSpeedMps = Number(absSpeed.toFixed(2));
    const norm = Math.min(1, effectiveEffort / 1.75);
    const steerTorqueBoost = Math.min(0.28, absTurn * 0.14);
    const loadScale = Math.max(0.82, Math.min(1.38, options?.loadFactor ?? 1));

    const baseFreq = (mc.baseFreqHz + norm * (mc.baseFreqHz * 1.33) + steerTorqueBoost * 18) * loadScale;
    const whineFreq = (mc.whineFreqHz + norm * (mc.whineFreqHz * 1.43) + (options?.firing ? 36 : 0)) * loadScale;
    const gearFreq = (mc.gearFreqHz + norm * (mc.gearFreqHz * 1.47) + steerTorqueBoost * 95) * loadScale;
    const lfoFreq = 8.5 + norm * 12.5 + steerTorqueBoost * 4;
    const cutoffHz = mc.filterCutoffHz * (0.78 + norm * 2.45) + steerTorqueBoost * 140;
    const targetGain =
      (0.022 + norm * 0.048 + steerTorqueBoost * 0.012 + (options?.firing ? 0.007 : 0)) *
      mc.volume;

    rig.baseOsc.frequency.setTargetAtTime(baseFreq, now, 0.065);
    rig.whineOsc.frequency.setTargetAtTime(whineFreq, now, 0.065);
    rig.gearOsc.frequency.setTargetAtTime(gearFreq, now, 0.065);
    rig.lfoOsc.frequency.setTargetAtTime(lfoFreq, now, 0.075);
    rig.filter.frequency.setTargetAtTime(cutoffHz, now, 0.065);
    rig.masterGain.gain.setTargetAtTime(targetGain, now, 0.055);
  }

  stopMotorHum() {
    this.lastMotorSpeedMps = 0;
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
    thudGain.connect(this.getOutputDest(ctx));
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
      gain.connect(this.getOutputDest(ctx));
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
      gain.connect(this.getOutputDest(ctx));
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
    gain.connect(this.getOutputDest(ctx));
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
      gain.connect(this.getOutputDest(ctx));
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
      gain.connect(this.getOutputDest(ctx));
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

    const lc = this.mixer.laser;
    if (lc.volume <= 0.01) return;

    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const amp = Math.max(0.45, Math.min(1.4, intensity)) * lc.volume;
    const durScale = Math.max(0.6, Math.min(1.75, 0.65 + (pulseDurationMs / 250) * 1.1));
    const sweepDur = 0.21 * durScale;

    // Layer 1: Diode capacitor chirp + beam discharge sweep through resonant bandpass
    const beamOsc = ctx.createOscillator();
    beamOsc.type = lc.waveform;
    beamOsc.frequency.setValueAtTime(lc.baseFreqHz, now);
    beamOsc.frequency.exponentialRampToValueAtTime(lc.peakFreqHz, now + 0.032);
    beamOsc.frequency.exponentialRampToValueAtTime(Math.max(120, lc.baseFreqHz * 0.48), now + sweepDur);

    const beamFilter = ctx.createBiquadFilter();
    beamFilter.type = 'bandpass';
    beamFilter.frequency.setValueAtTime(lc.peakFreqHz * 0.86, now);
    beamFilter.frequency.exponentialRampToValueAtTime(Math.max(220, lc.baseFreqHz * 1.04), now + sweepDur);
    beamFilter.Q.setValueAtTime(2.6, now);

    const beamGain = ctx.createGain();
    beamGain.gain.setValueAtTime(0.001, now);
    beamGain.gain.linearRampToValueAtTime(0.105 * amp, now + 0.014);
    beamGain.gain.exponentialRampToValueAtTime(0.001, now + sweepDur + 0.01);

    beamOsc.connect(beamFilter);
    beamFilter.connect(beamGain);
    beamGain.connect(this.getOutputDest(ctx));
    beamOsc.start(now);
    beamOsc.stop(now + sweepDur + 0.025);

    // Layer 2: High-frequency coherent FM harmonic zap shimmer
    const shimmerDur = 0.16 * durScale;
    const shimmerOsc = ctx.createOscillator();
    shimmerOsc.type = 'sine';
    shimmerOsc.frequency.setValueAtTime(lc.shimmerFreqHz, now);
    shimmerOsc.frequency.exponentialRampToValueAtTime(Math.max(420, lc.shimmerFreqHz * 0.46), now + shimmerDur);

    const fmMod = ctx.createOscillator();
    fmMod.type = 'triangle';
    fmMod.frequency.setValueAtTime(92, now);
    const fmGain = ctx.createGain();
    fmGain.gain.setValueAtTime(185, now);
    fmGain.gain.exponentialRampToValueAtTime(12, now + shimmerDur);
    fmMod.connect(fmGain);
    fmGain.connect(shimmerOsc.frequency);

    const shimmerGain = ctx.createGain();
    shimmerGain.gain.setValueAtTime(0.001, now);
    shimmerGain.gain.linearRampToValueAtTime(0.048 * amp, now + 0.012);
    shimmerGain.gain.exponentialRampToValueAtTime(0.001, now + shimmerDur + 0.01);

    shimmerOsc.connect(shimmerGain);
    shimmerGain.connect(this.getOutputDest(ctx));
    fmMod.start(now);
    shimmerOsc.start(now);
    fmMod.stop(now + shimmerDur + 0.025);
    shimmerOsc.stop(now + shimmerDur + 0.025);

    // Layer 3: Relay/shutter micro-transient punch
    const thumpOsc = ctx.createOscillator();
    thumpOsc.type = 'triangle';
    thumpOsc.frequency.setValueAtTime(Math.max(95, lc.baseFreqHz * 0.37), now);
    thumpOsc.frequency.exponentialRampToValueAtTime(60, now + 0.06);

    const thumpGain = ctx.createGain();
    thumpGain.gain.setValueAtTime(0.085 * amp, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

    thumpOsc.connect(thumpGain);
    thumpGain.connect(this.getOutputDest(ctx));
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

    const lc = this.mixer.laser;
    if (lc.volume <= 0.01) return;

    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const amp = Math.max(0.4, Math.min(1.1, intensity)) * lc.volume;
    const pulseDurS = Math.max(0.045, Math.min(0.18, (pulseDurationMs / 1000) * 0.9));

    const pulseOsc = ctx.createOscillator();
    pulseOsc.type = lc.waveform;
    pulseOsc.frequency.setValueAtTime(lc.peakFreqHz * 0.67, now);
    pulseOsc.frequency.exponentialRampToValueAtTime(Math.max(180, lc.baseFreqHz * 0.8), now + pulseDurS);

    const pulseFilter = ctx.createBiquadFilter();
    pulseFilter.type = 'bandpass';
    pulseFilter.frequency.setValueAtTime(lc.peakFreqHz * 0.69, now);
    pulseFilter.Q.setValueAtTime(3.1, now);

    const pulseGain = ctx.createGain();
    pulseGain.gain.setValueAtTime(0.001, now);
    pulseGain.gain.linearRampToValueAtTime(0.048 * amp, now + 0.008);
    pulseGain.gain.exponentialRampToValueAtTime(0.001, now + pulseDurS + 0.005);

    pulseOsc.connect(pulseFilter);
    pulseFilter.connect(pulseGain);
    pulseGain.connect(this.getOutputDest(ctx));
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
    gain.connect(this.getOutputDest(ctx));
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
      gain.connect(this.getOutputDest(ctx));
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
    gain.connect(this.getOutputDest(ctx));
    noise.start(now);
  }

  /**
   * Industrial dual-tone safety klaxon + contactor latch sound for Software E-Stop activation.
   */
  playEstopAlert() {
    this.stopMotorHum();
    this.resetProximityState();
    const nowMs = performance.now();
    if (nowMs - this.lastEstopAlertAtMs < 140) return;
    this.lastEstopAlertAtMs = nowMs;

    const ec = this.mixer.estop;
    if (ec.volume <= 0.01) return;

    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Contactor relay snap
    const latchOsc = ctx.createOscillator();
    const latchGain = ctx.createGain();
    latchOsc.type = 'triangle';
    latchOsc.frequency.setValueAtTime(220, now);
    latchOsc.frequency.exponentialRampToValueAtTime(55, now + 0.055);
    latchGain.gain.setValueAtTime(0.14 * ec.volume, now);
    latchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    latchOsc.connect(latchGain);
    latchGain.connect(this.getOutputDest(ctx));
    latchOsc.start(now);
    latchOsc.stop(now + 0.07);

    // Three-pulse high-contrast safety klaxon
    const pulses = [
      { offset: 0.015, freq: ec.highToneHz, dur: 0.13 },
      { offset: 0.165, freq: ec.lowToneHz, dur: 0.13 },
      { offset: 0.315, freq: ec.highToneHz, dur: 0.18 },
    ];
    for (const p of pulses) {
      const t = now + p.offset;
      const oscA = ctx.createOscillator();
      const oscB = ctx.createOscillator();
      oscA.type = ec.waveform;
      oscB.type = ec.waveform === 'square' ? 'sawtooth' : 'square';
      oscA.frequency.setValueAtTime(p.freq, t);
      oscB.frequency.setValueAtTime(p.freq * 1.008, t);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(ec.filterCutoffHz, t);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.075 * ec.volume, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, t + p.dur);

      oscA.connect(filter);
      oscB.connect(filter);
      filter.connect(gain);
      gain.connect(this.getOutputDest(ctx));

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
    const nowMs = performance.now();
    if (nowMs - this.lastEstopClearAtMs < 140) return;
    this.lastEstopClearAtMs = nowMs;

    const ec = this.mixer.estop;
    if (ec.volume <= 0.01) return;

    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const tones = [Math.max(280, ec.lowToneHz * 0.84), Math.max(400, ec.highToneHz * 0.89)];
    tones.forEach((freq, idx) => {
      const t = now + idx * 0.08;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.09 * ec.volume, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain);
      gain.connect(this.getOutputDest(ctx));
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
    gain.connect(this.getOutputDest(ctx));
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
    filter.connect(this.getOutputDest(ctx));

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

  /**
   * Industrial diagnostics alarm when hardware motor temperature or torque load
   * exceeds critical thresholds inside Control Center diagnostics.
   */
  playDiagnosticsCriticalAlert(options?: {
    kind?: 'thermal' | 'load' | 'combined';
    test?: boolean;
    bypassGlobalMute?: boolean;
  }): boolean {
    const nowMs = performance.now();
    if (!options?.test && nowMs - this.lastDiagnosticsAlertAtMs < 1500) {
      return false;
    }

    const ctx = this.ensureAlertContext(true, Boolean(options?.bypassGlobalMute));
    if (!ctx) return false;

    this.lastDiagnosticsAlertAtMs = nowMs;
    const now = ctx.currentTime;
    const kind = options?.kind ?? 'combined';

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(kind === 'load' ? 2100 : 2800, now);
    filter.Q.setValueAtTime(1.4, now);
    filter.connect(this.getOutputDest(ctx));

    const sequence =
      kind === 'thermal'
        ? [
            { offset: 0, freq: 1046.5, endFreq: 783.99, dur: 0.11, wave: 'sawtooth' as OscillatorType, peak: 0.068 },
            { offset: 0.145, freq: 1046.5, endFreq: 783.99, dur: 0.11, wave: 'sawtooth' as OscillatorType, peak: 0.068 },
            { offset: 0.295, freq: 1174.66, endFreq: 880.0, dur: 0.16, wave: 'triangle' as OscillatorType, peak: 0.085 },
          ]
        : kind === 'load'
        ? [
            { offset: 0, freq: 659.25, endFreq: 493.88, dur: 0.115, wave: 'square' as OscillatorType, peak: 0.055 },
            { offset: 0.15, freq: 880.0, endFreq: 659.25, dur: 0.145, wave: 'sawtooth' as OscillatorType, peak: 0.068 },
          ]
        : [
            { offset: 0, freq: 987.77, endFreq: 739.99, dur: 0.105, wave: 'sawtooth' as OscillatorType, peak: 0.068 },
            { offset: 0.135, freq: 1174.66, endFreq: 880.0, dur: 0.105, wave: 'sawtooth' as OscillatorType, peak: 0.072 },
            { offset: 0.27, freq: 1318.51, endFreq: 987.77, dur: 0.17, wave: 'triangle' as OscillatorType, peak: 0.088 },
          ];

    for (const step of sequence) {
      const t = now + step.offset;
      const mainOsc = ctx.createOscillator();
      const subOsc = ctx.createOscillator();
      const subGain = ctx.createGain();
      const env = ctx.createGain();

      mainOsc.type = step.wave;
      mainOsc.frequency.setValueAtTime(step.freq, t);
      mainOsc.frequency.exponentialRampToValueAtTime(step.endFreq, t + step.dur * 0.85);

      subOsc.type = 'triangle';
      subOsc.frequency.setValueAtTime(step.freq * 0.5, t);
      subGain.gain.setValueAtTime(0.35, t);

      env.gain.setValueAtTime(0.0008, t);
      env.gain.linearRampToValueAtTime(step.peak, t + 0.012);
      env.gain.exponentialRampToValueAtTime(0.0008, t + step.dur);

      mainOsc.connect(env);
      subOsc.connect(subGain);
      subGain.connect(env);
      env.connect(filter);

      mainOsc.start(t);
      subOsc.start(t);
      mainOsc.stop(t + step.dur + 0.015);
      subOsc.stop(t + step.dur + 0.015);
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
      gain.connect(this.getOutputDest(ctx));
      osc.start(t);
      osc.stop(t + 0.45);
    });
  }
}

export const soundEngine = new RoverSoundEngine();
