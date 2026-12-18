import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  RotateCcw,
  ShieldAlert,
  Sliders,
  Volume2,
  VolumeX,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import {
  AudioEffectsMixerConfig,
  AudioSynthStatus,
  DEFAULT_AUDIO_MIXER_CONFIG,
  SoundEffectWaveform,
  soundEngine,
} from '../game/soundEngine';

interface AudioEffectsMixerPanelProps {
  variant?: 'card' | 'modal';
  onClose?: () => void;
  onLogEvent?: (msg: string) => void;
}

type ChannelFocus = 'laser' | 'motor' | 'estop';

interface SynthPreset {
  id: string;
  label: string;
  description: string;
  masterVolume: number;
  config: AudioEffectsMixerConfig;
}

const WAVEFORMS: { id: SoundEffectWaveform; label: string }[] = [
  { id: 'sine', label: 'Sine' },
  { id: 'triangle', label: 'Triangle' },
  { id: 'sawtooth', label: 'Sawtooth' },
  { id: 'square', label: 'Square' },
];

const SYNTH_PRESETS: SynthPreset[] = [
  {
    id: 'factory',
    label: 'Factory Default',
    description: 'Balanced field telemetry mix',
    masterVolume: 0.85,
    config: DEFAULT_AUDIO_MIXER_CONFIG,
  },
  {
    id: 'crisp_lab',
    label: 'Crisp Lab Optics',
    description: 'High-clarity beam & clean stator',
    masterVolume: 0.9,
    config: {
      laser: {
        volume: 1.15,
        baseFreqHz: 680,
        peakFreqHz: 2540,
        shimmerFreqHz: 3200,
        waveform: 'sine',
      },
      motor: {
        volume: 0.75,
        baseFreqHz: 54,
        whineFreqHz: 210,
        gearFreqHz: 320,
        filterCutoffHz: 340,
        waveform: 'sine',
      },
      estop: {
        volume: 1.05,
        highToneHz: 960,
        lowToneHz: 680,
        filterCutoffHz: 2600,
        waveform: 'triangle',
      },
    },
  },
  {
    id: 'heavy_industrial',
    label: 'Heavy Industrial',
    description: 'Deep torque rumble & punchy klaxon',
    masterVolume: 0.95,
    config: {
      laser: {
        volume: 1.25,
        baseFreqHz: 380,
        peakFreqHz: 1620,
        shimmerFreqHz: 2240,
        waveform: 'square',
      },
      motor: {
        volume: 1.3,
        baseFreqHz: 36,
        whineFreqHz: 145,
        gearFreqHz: 240,
        filterCutoffHz: 460,
        waveform: 'sawtooth',
      },
      estop: {
        volume: 1.25,
        highToneHz: 780,
        lowToneHz: 510,
        filterCutoffHz: 1850,
        waveform: 'square',
      },
    },
  },
  {
    id: 'stealth_quiet',
    label: 'Stealth Quiet',
    description: 'Low-fatigue acoustic profile',
    masterVolume: 0.45,
    config: {
      laser: {
        volume: 0.65,
        baseFreqHz: 440,
        peakFreqHz: 1380,
        shimmerFreqHz: 1750,
        waveform: 'triangle',
      },
      motor: {
        volume: 0.5,
        baseFreqHz: 42,
        whineFreqHz: 130,
        gearFreqHz: 205,
        filterCutoffHz: 180,
        waveform: 'sine',
      },
      estop: {
        volume: 0.8,
        highToneHz: 740,
        lowToneHz: 540,
        filterCutoffHz: 1350,
        waveform: 'sine',
      },
    },
  },
];

function evaluateWave(waveform: SoundEffectWaveform, phaseCycles: number): number {
  const frac = ((phaseCycles % 1) + 1) % 1;
  switch (waveform) {
    case 'sine':
      return Math.sin(frac * Math.PI * 2);
    case 'square':
      return frac < 0.5 ? 0.92 : -0.92;
    case 'sawtooth':
      return 2 * frac - 1;
    case 'triangle':
      return frac < 0.5 ? 4 * frac - 1 : 3 - 4 * frac;
  }
}

function buildWavePath(
  waveform: SoundEffectWaveform,
  cycles: number,
  amplitudeScale: number,
  width: number,
  height: number
): string {
  const midY = height / 2;
  const maxAmp = (height / 2 - 6) * Math.max(0.08, Math.min(1, amplitudeScale));
  const steps = 140;
  let d = '';
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = t * width;
    const y = midY - evaluateWave(waveform, t * cycles) * maxAmp;
    d += `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
  }
  return d;
}

export const AudioEffectsMixerPanel: React.FC<AudioEffectsMixerPanelProps> = ({
  variant = 'card',
  onClose,
  onLogEvent,
}) => {
  const [mixer, setMixer] = useState<AudioEffectsMixerConfig>(() =>
    soundEngine.getMixerConfig()
  );
  const [status, setStatus] = useState<AudioSynthStatus>(() =>
    soundEngine.getAudioStatus()
  );
  const [muted, setMuted] = useState<boolean>(() => soundEngine.isMuted());
  const [focusChannel, setFocusChannel] = useState<ChannelFocus>('laser');

  useEffect(() => {
    const unsubMixer = soundEngine.subscribeMixer((next) => setMixer(next));
    const unsubStatus = soundEngine.subscribeStatus((next) => setStatus(next));
    const unsubMute = soundEngine.subscribe((next) => setMuted(next));
    return () => {
      unsubMixer();
      unsubStatus();
      unsubMute();
    };
  }, []);

  const isDark = variant === 'modal';

  const activeWaveformMeta = useMemo(() => {
    if (focusChannel === 'laser') {
      return {
        label: 'Laser Zapping Oscillator',
        waveform: mixer.laser.waveform,
        primaryHz: mixer.laser.peakFreqHz,
        secondaryHz: mixer.laser.baseFreqHz,
        gain: mixer.laser.volume,
        cycles: Math.max(2.2, Math.min(7.5, mixer.laser.peakFreqHz / 450)),
        stroke: isDark ? '#38bdf8' : '#0284c7',
      };
    }
    if (focusChannel === 'motor') {
      return {
        label: 'Motor Drivetrain Oscillator',
        waveform: mixer.motor.waveform,
        primaryHz: mixer.motor.whineFreqHz,
        secondaryHz: mixer.motor.baseFreqHz,
        gain: mixer.motor.volume,
        cycles: Math.max(1.5, Math.min(5.2, mixer.motor.whineFreqHz / 75)),
        stroke: isDark ? '#34d399' : '#174D36',
      };
    }
    return {
      label: 'E-Stop Klaxon Oscillator',
      waveform: mixer.estop.waveform,
      primaryHz: mixer.estop.highToneHz,
      secondaryHz: mixer.estop.lowToneHz,
      gain: mixer.estop.volume,
      cycles: Math.max(2.0, Math.min(6.4, mixer.estop.highToneHz / 220)),
      stroke: isDark ? '#fb7185' : '#e11d48',
    };
  }, [focusChannel, mixer, isDark]);

  const scopePath = useMemo(() => {
    return buildWavePath(
      activeWaveformMeta.waveform,
      activeWaveformMeta.cycles,
      (activeWaveformMeta.gain / 1.5) * (muted ? 0.22 : status.volume),
      380,
      68
    );
  }, [activeWaveformMeta, muted, status.volume]);

  const harmonicPath = useMemo(() => {
    const harmonicCycles = activeWaveformMeta.cycles * 0.5;
    return buildWavePath(
      'sine',
      harmonicCycles,
      0.32 * (activeWaveformMeta.gain / 1.5),
      380,
      68
    );
  }, [activeWaveformMeta]);

  const activePresetId = useMemo(() => {
    const match = SYNTH_PRESETS.find((preset) => {
      const c = preset.config;
      return (
        Math.abs(status.volume - preset.masterVolume) < 0.03 &&
        c.laser.waveform === mixer.laser.waveform &&
        c.laser.baseFreqHz === mixer.laser.baseFreqHz &&
        c.laser.peakFreqHz === mixer.laser.peakFreqHz &&
        c.laser.shimmerFreqHz === mixer.laser.shimmerFreqHz &&
        Math.abs(c.laser.volume - mixer.laser.volume) < 0.03 &&
        c.motor.waveform === mixer.motor.waveform &&
        c.motor.baseFreqHz === mixer.motor.baseFreqHz &&
        c.motor.whineFreqHz === mixer.motor.whineFreqHz &&
        c.motor.gearFreqHz === mixer.motor.gearFreqHz &&
        c.motor.filterCutoffHz === mixer.motor.filterCutoffHz &&
        Math.abs(c.motor.volume - mixer.motor.volume) < 0.03 &&
        c.estop.waveform === mixer.estop.waveform &&
        c.estop.highToneHz === mixer.estop.highToneHz &&
        c.estop.lowToneHz === mixer.estop.lowToneHz &&
        c.estop.filterCutoffHz === mixer.estop.filterCutoffHz &&
        Math.abs(c.estop.volume - mixer.estop.volume) < 0.03
      );
    });
    return match ? match.id : 'custom';
  }, [mixer, status.volume]);

  const applyPreset = (preset: SynthPreset) => {
    soundEngine.unlock(true);
    soundEngine.setMasterVolume(preset.masterVolume);
    soundEngine.updateMixerConfig(preset.config);
    onLogEvent?.(`[Audio Mixer] Applied preset: ${preset.label}.`);
  };

  const handleReset = () => {
    soundEngine.unlock(true);
    soundEngine.setMasterVolume(0.85);
    soundEngine.resetMixerConfig();
    onLogEvent?.('[Audio Mixer] Restored factory oscillator frequencies and channel gains.');
  };

  const ensureAudible = () => {
    if (muted) soundEngine.setMuted(false);
    soundEngine.unlock();
  };

  const surfaceCls = isDark
    ? 'bg-[#111917] border border-white/15 rounded-xl p-5 text-white shadow-2xl space-y-4'
    : 'bg-white border border-[#174D36]/12 rounded-lg p-5 text-[#17211D] space-y-4';

  const mutedTextCls = isDark ? 'text-slate-400' : 'text-[#526457]';
  const subCardCls = isDark
    ? 'bg-[#0b1210] border border-white/10 rounded-lg p-3.5'
    : 'bg-[#F6FAF7] border border-[#174D36]/12 rounded-lg p-3.5';
  const dividerCls = isDark ? 'border-white/10' : 'border-[#174D36]/10';

  const sliderCls = isDark
    ? 'w-full accent-emerald-400 cursor-pointer'
    : 'w-full accent-[#174D36] cursor-pointer';

  return (
    <section aria-label="Audio Effects Synthesizer and Mixer" className={surfaceCls}>
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Sliders
              className={`w-4 h-4 shrink-0 ${
                isDark ? 'text-emerald-300' : 'text-[#174D36]'
              }`}
            />
            <h2
              className={`text-base font-semibold ${
                isDark ? 'text-white' : 'text-[#17211D]'
              }`}
            >
              Audio Effects Synthesizer &amp; Mixer
            </h2>
          </div>
          <p className={`text-xs mt-0.5 font-mono tabular-nums ${mutedTextCls}`}>
            {status.contextState === 'running' ? 'DSP Running' : 'DSP Standby'} · Master{' '}
            {muted ? 'Muted' : `${Math.round(status.volume * 100)}%`} ·{' '}
            {status.motorActive
              ? `Motor ${status.motorSpeedMps.toFixed(2)} m/s`
              : 'Drive Idle'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const next = !muted;
              soundEngine.setMuted(next);
              if (!next) soundEngine.unlock();
              onLogEvent?.(
                next
                  ? '[Audio Mixer] Muted Web Audio synthesizer output.'
                  : '[Audio Mixer] Unmuted Web Audio synthesizer output.'
              );
            }}
            aria-pressed={!muted}
            className={`px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 border cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
              muted
                ? isDark
                  ? 'border-white/20 bg-white/5 text-slate-300 hover:bg-white/10'
                  : 'border-[#174D36]/20 bg-white text-[#526457] hover:bg-[#F3F8F5]'
                : isDark
                ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                : 'border-[#174D36] bg-[#174D36] text-white hover:bg-[#123d2b]'
            }`}
          >
            {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            <span>{muted ? 'Audio Muted' : 'Audio Active'}</span>
          </button>

          <button
            type="button"
            onClick={handleReset}
            className={`px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 border cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
              isDark
                ? 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
                : 'border-[#174D36]/20 bg-white text-[#17211D] hover:bg-[#F3F8F5]'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Defaults</span>
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close audio effects mixer"
              className={`p-1.5 rounded-md border cursor-pointer shrink-0 ${
                isDark
                  ? 'border-white/15 bg-white/5 text-slate-300 hover:text-white hover:bg-white/10'
                  : 'border-[#174D36]/15 bg-white text-[#526457] hover:text-[#17211D]'
              }`}
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Master Bus + Oscilloscope Preview + Presets */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className={`lg:col-span-5 ${subCardCls} flex flex-col justify-between gap-3`}>
          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-medium">Master Output Bus Gain</span>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  isDark ? 'text-emerald-300' : 'text-[#174D36]'
                }`}
              >
                {muted ? 'Muted' : `${Math.round(status.volume * 100)}%`}
              </span>
            </div>
            <input
              type="range"
              min={5}
              max={100}
              step={5}
              value={Math.round(status.volume * 100)}
              onChange={(e) => {
                ensureAudible();
                soundEngine.setMasterVolume(Number(e.target.value) / 100);
              }}
              aria-label="Master output bus gain"
              className={sliderCls}
            />
          </div>

          <div className={`pt-2 border-t ${dividerCls}`}>
            <div className={`text-[11px] font-medium mb-1.5 ${mutedTextCls}`}>
              Acoustic Presets
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {SYNTH_PRESETS.map((preset) => {
                const selected = activePresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    title={preset.description}
                    className={`px-2.5 py-1.5 rounded-md text-left border cursor-pointer transition-colors ${
                      selected
                        ? isDark
                          ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-100'
                          : 'border-[#174D36] bg-[#174D36] text-white'
                        : isDark
                        ? 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                        : 'border-[#174D36]/15 bg-white text-[#17211D] hover:bg-[#ECF5EF]'
                    }`}
                  >
                    <div className="text-[11px] font-semibold truncate">{preset.label}</div>
                    <div
                      className={`text-[10px] truncate ${
                        selected
                          ? isDark
                            ? 'text-emerald-200/80'
                            : 'text-white/80'
                          : mutedTextCls
                      }`}
                    >
                      {preset.description}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className={`lg:col-span-7 ${subCardCls} flex flex-col justify-between gap-2`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-medium">
              <Activity
                className={`w-3.5 h-3.5 ${isDark ? 'text-emerald-300' : 'text-[#174D36]'}`}
              />
              <span>{activeWaveformMeta.label}</span>
              <span className={`font-mono tabular-nums ${mutedTextCls}`}>
                ({activeWaveformMeta.waveform} · {activeWaveformMeta.secondaryHz}–
                {activeWaveformMeta.primaryHz} Hz · {Math.round(activeWaveformMeta.gain * 100)}%)
              </span>
            </div>

            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'laser', label: 'Laser' },
                  { id: 'motor', label: 'Motor' },
                  { id: 'estop', label: 'E-Stop' },
                ] as const
              ).map((tab) => {
                const active = focusChannel === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFocusChannel(tab.id)}
                    className={`px-2 py-1 rounded text-[11px] font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? isDark
                          ? 'bg-emerald-500 text-[#0c1d15]'
                          : 'bg-[#174D36] text-white'
                        : isDark
                        ? 'bg-white/10 text-slate-300 hover:text-white'
                        : 'bg-white border border-[#174D36]/15 text-[#526457] hover:text-[#17211D]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div
            className={`rounded-md border overflow-hidden ${
              isDark ? 'bg-[#070c0b] border-white/10' : 'bg-white border-[#174D36]/12'
            }`}
          >
            <svg
              viewBox="0 0 380 68"
              className="w-full h-[76px] block"
              role="img"
              aria-label={`Oscillator waveform preview for ${activeWaveformMeta.label}`}
            >
              <line
                x1={0}
                y1={34}
                x2={380}
                y2={34}
                stroke={isDark ? 'rgba(255,255,255,0.1)' : 'rgba(23,77,54,0.12)'}
                strokeDasharray="3 3"
              />
              <line
                x1={190}
                y1={0}
                x2={190}
                y2={68}
                stroke={isDark ? 'rgba(255,255,255,0.08)' : 'rgba(23,77,54,0.08)'}
              />
              <path
                d={harmonicPath}
                fill="none"
                stroke={isDark ? 'rgba(148,163,184,0.35)' : 'rgba(82,100,87,0.32)'}
                strokeWidth={1.25}
                strokeDasharray="4 3"
              />
              <path
                d={scopePath}
                fill="none"
                stroke={activeWaveformMeta.stroke}
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            </svg>
          </div>
        </div>
      </div>

      {/* Three Channel Mixer Strips */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Channel 1: Laser Zapping */}
        <div
          onPointerDown={() => setFocusChannel('laser')}
          className={`${subCardCls} flex flex-col justify-between gap-3`}
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <Zap className={`w-4 h-4 shrink-0 ${isDark ? 'text-sky-300' : 'text-sky-700'}`} />
                <h3 className="text-sm font-semibold truncate">Laser Zapping</h3>
              </div>
              <span
                className={`text-xs font-mono font-semibold tabular-nums ${
                  isDark ? 'text-sky-300' : 'text-sky-700'
                }`}
              >
                {Math.round(mixer.laser.volume * 100)}%
              </span>
            </div>

            <div className="grid grid-cols-4 gap-1">
              {WAVEFORMS.map((wf) => (
                <button
                  key={wf.id}
                  type="button"
                  onClick={() => {
                    setFocusChannel('laser');
                    soundEngine.updateMixerConfig({ laser: { waveform: wf.id } });
                  }}
                  className={`py-1 rounded text-[11px] font-medium cursor-pointer transition-colors ${
                    mixer.laser.waveform === wf.id
                      ? isDark
                        ? 'bg-sky-500 text-slate-950 font-semibold'
                        : 'bg-sky-700 text-white font-semibold'
                      : isDark
                      ? 'bg-white/10 text-slate-300 hover:bg-white/15'
                      : 'bg-white border border-[#174D36]/15 text-[#526457] hover:text-[#17211D]'
                  }`}
                >
                  {wf.label}
                </button>
              ))}
            </div>

            <label className="block space-y-1 text-xs">
              <span className="flex items-center justify-between">
                <span className={mutedTextCls}>Channel Volume</span>
                <span className="font-mono tabular-nums font-medium">
                  {Math.round(mixer.laser.volume * 100)}%
                </span>
              </span>
              <input
                type="range"
                min={0}
                max={150}
                step={5}
                value={Math.round(mixer.laser.volume * 100)}
                onChange={(e) => {
                  setFocusChannel('laser');
                  soundEngine.updateMixerConfig({
                    laser: { volume: Number(e.target.value) / 100 },
                  });
                }}
                className={sliderCls}
              />
            </label>

            <label className="block space-y-1 text-xs">
              <span className="flex items-center justify-between">
                <span className={mutedTextCls}>Diode Start Freq</span>
                <span className="font-mono tabular-nums font-medium">
                  {Math.round(mixer.laser.baseFreqHz)} Hz
                </span>
              </span>
              <input
                type="range"
                min={220}
                max={1200}
                step={10}
                value={Math.round(mixer.laser.baseFreqHz)}
                onChange={(e) => {
                  setFocusChannel('laser');
                  soundEngine.updateMixerConfig({
                    laser: { baseFreqHz: Number(e.target.value) },
                  });
                }}
                className={sliderCls}
              />
            </label>

            <label className="block space-y-1 text-xs">
              <span className="flex items-center justify-between">
                <span className={mutedTextCls}>Beam Peak Freq</span>
                <span className="font-mono tabular-nums font-medium">
                  {Math.round(mixer.laser.peakFreqHz)} Hz
                </span>
              </span>
              <input
                type="range"
                min={900}
                max={3600}
                step={20}
                value={Math.round(mixer.laser.peakFreqHz)}
                onChange={(e) => {
                  setFocusChannel('laser');
                  soundEngine.updateMixerConfig({
                    laser: { peakFreqHz: Number(e.target.value) },
                  });
                }}
                className={sliderCls}
              />
            </label>

            <label className="block space-y-1 text-xs">
              <span className="flex items-center justify-between">
                <span className={mutedTextCls}>FM Shimmer Freq</span>
                <span className="font-mono tabular-nums font-medium">
                  {Math.round(mixer.laser.shimmerFreqHz)} Hz
                </span>
              </span>
              <input
                type="range"
                min={1000}
                max={4200}
                step={20}
                value={Math.round(mixer.laser.shimmerFreqHz)}
                onChange={(e) => {
                  setFocusChannel('laser');
                  soundEngine.updateMixerConfig({
                    laser: { shimmerFreqHz: Number(e.target.value) },
                  });
                }}
                className={sliderCls}
              />
            </label>
          </div>

          <button
            type="button"
            onClick={() => {
              setFocusChannel('laser');
              ensureAudible();
              soundEngine.playLaserActivation(1.1, 75);
              onLogEvent?.(
                `[Audio Mixer] Tested laser zap (${mixer.laser.waveform} ${Math.round(
                  mixer.laser.baseFreqHz
                )}->${Math.round(mixer.laser.peakFreqHz)} Hz).`
              );
            }}
            className={`w-full py-2 rounded-md text-xs font-semibold border cursor-pointer whitespace-nowrap transition-colors ${
              isDark
                ? 'bg-sky-500/20 border-sky-400/45 text-sky-100 hover:bg-sky-500/30'
                : 'bg-sky-700 border-sky-700 text-white hover:bg-sky-800'
            }`}
          >
            Test Laser Zap
          </button>
        </div>

        {/* Channel 2: Motor Hums */}
        <div
          onPointerDown={() => setFocusChannel('motor')}
          className={`${subCardCls} flex flex-col justify-between gap-3`}
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <Wrench
                  className={`w-4 h-4 shrink-0 ${
                    isDark ? 'text-emerald-300' : 'text-[#174D36]'
                  }`}
                />
                <h3 className="text-sm font-semibold truncate">Motor Drivetrain Hum</h3>
              </div>
              <span
                className={`text-xs font-mono font-semibold tabular-nums ${
                  isDark ? 'text-emerald-300' : 'text-[#174D36]'
                }`}
              >
                {Math.round(mixer.motor.volume * 100)}%
              </span>
            </div>

            <div className="grid grid-cols-4 gap-1">
              {WAVEFORMS.map((wf) => (
                <button
                  key={wf.id}
                  type="button"
                  onClick={() => {
                    setFocusChannel('motor');
                    soundEngine.updateMixerConfig({ motor: { waveform: wf.id } });
                  }}
                  className={`py-1 rounded text-[11px] font-medium cursor-pointer transition-colors ${
                    mixer.motor.waveform === wf.id
                      ? isDark
                        ? 'bg-emerald-500 text-slate-950 font-semibold'
                        : 'bg-[#174D36] text-white font-semibold'
                      : isDark
                      ? 'bg-white/10 text-slate-300 hover:bg-white/15'
                      : 'bg-white border border-[#174D36]/15 text-[#526457] hover:text-[#17211D]'
                  }`}
                >
                  {wf.label}
                </button>
              ))}
            </div>

            <label className="block space-y-1 text-xs">
              <span className="flex items-center justify-between">
                <span className={mutedTextCls}>Channel Volume</span>
                <span className="font-mono tabular-nums font-medium">
                  {Math.round(mixer.motor.volume * 100)}%
                </span>
              </span>
              <input
                type="range"
                min={0}
                max={150}
                step={5}
                value={Math.round(mixer.motor.volume * 100)}
                onChange={(e) => {
                  setFocusChannel('motor');
                  soundEngine.updateMixerConfig({
                    motor: { volume: Number(e.target.value) / 100 },
                  });
                }}
                className={sliderCls}
              />
            </label>

            <label className="block space-y-1 text-xs">
              <span className="flex items-center justify-between">
                <span className={mutedTextCls}>Drivetrain Base Freq</span>
                <span className="font-mono tabular-nums font-medium">
                  {Math.round(mixer.motor.baseFreqHz)} Hz
                </span>
              </span>
              <input
                type="range"
                min={28}
                max={110}
                step={2}
                value={Math.round(mixer.motor.baseFreqHz)}
                onChange={(e) => {
                  setFocusChannel('motor');
                  soundEngine.updateMixerConfig({
                    motor: { baseFreqHz: Number(e.target.value) },
                  });
                }}
                className={sliderCls}
              />
            </label>

            <label className="block space-y-1 text-xs">
              <span className="flex items-center justify-between">
                <span className={mutedTextCls}>Stator Inverter Freq</span>
                <span className="font-mono tabular-nums font-medium">
                  {Math.round(mixer.motor.whineFreqHz)} Hz
                </span>
              </span>
              <input
                type="range"
                min={90}
                max={420}
                step={5}
                value={Math.round(mixer.motor.whineFreqHz)}
                onChange={(e) => {
                  setFocusChannel('motor');
                  soundEngine.updateMixerConfig({
                    motor: { whineFreqHz: Number(e.target.value) },
                  });
                }}
                className={sliderCls}
              />
            </label>

            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1 text-xs">
                <span className="flex items-center justify-between">
                  <span className={mutedTextCls}>Gear Harm.</span>
                  <span className="font-mono tabular-nums font-medium">
                    {Math.round(mixer.motor.gearFreqHz)} Hz
                  </span>
                </span>
                <input
                  type="range"
                  min={140}
                  max={600}
                  step={5}
                  value={Math.round(mixer.motor.gearFreqHz)}
                  onChange={(e) => {
                    setFocusChannel('motor');
                    soundEngine.updateMixerConfig({
                      motor: { gearFreqHz: Number(e.target.value) },
                    });
                  }}
                  className={sliderCls}
                />
              </label>

              <label className="block space-y-1 text-xs">
                <span className="flex items-center justify-between">
                  <span className={mutedTextCls}>Filter Cutoff</span>
                  <span className="font-mono tabular-nums font-medium">
                    {Math.round(mixer.motor.filterCutoffHz)} Hz
                  </span>
                </span>
                <input
                  type="range"
                  min={120}
                  max={1200}
                  step={10}
                  value={Math.round(mixer.motor.filterCutoffHz)}
                  onChange={(e) => {
                    setFocusChannel('motor');
                    soundEngine.updateMixerConfig({
                      motor: { filterCutoffHz: Number(e.target.value) },
                    });
                  }}
                  className={sliderCls}
                />
              </label>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setFocusChannel('motor');
              ensureAudible();
              soundEngine.playMotorTestSweep(960);
              onLogEvent?.(
                `[Audio Mixer] Tested motor sweep (${mixer.motor.waveform} ${Math.round(
                  mixer.motor.baseFreqHz
                )} Hz base · ${Math.round(mixer.motor.whineFreqHz)} Hz stator).`
              );
            }}
            className={`w-full py-2 rounded-md text-xs font-semibold border cursor-pointer whitespace-nowrap transition-colors ${
              isDark
                ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-100 hover:bg-emerald-500/30'
                : 'bg-[#174D36] border-[#174D36] text-white hover:bg-[#123d2b]'
            }`}
          >
            Test Motor Drive Sweep
          </button>
        </div>

        {/* Channel 3: E-Stop Alarms */}
        <div
          onPointerDown={() => setFocusChannel('estop')}
          className={`${subCardCls} flex flex-col justify-between gap-3`}
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <ShieldAlert
                  className={`w-4 h-4 shrink-0 ${isDark ? 'text-rose-300' : 'text-rose-700'}`}
                />
                <h3 className="text-sm font-semibold truncate">E-Stop Klaxon Alarm</h3>
              </div>
              <span
                className={`text-xs font-mono font-semibold tabular-nums ${
                  isDark ? 'text-rose-300' : 'text-rose-700'
                }`}
              >
                {Math.round(mixer.estop.volume * 100)}%
              </span>
            </div>

            <div className="grid grid-cols-4 gap-1">
              {WAVEFORMS.map((wf) => (
                <button
                  key={wf.id}
                  type="button"
                  onClick={() => {
                    setFocusChannel('estop');
                    soundEngine.updateMixerConfig({ estop: { waveform: wf.id } });
                  }}
                  className={`py-1 rounded text-[11px] font-medium cursor-pointer transition-colors ${
                    mixer.estop.waveform === wf.id
                      ? isDark
                        ? 'bg-rose-500 text-white font-semibold'
                        : 'bg-rose-700 text-white font-semibold'
                      : isDark
                      ? 'bg-white/10 text-slate-300 hover:bg-white/15'
                      : 'bg-white border border-[#174D36]/15 text-[#526457] hover:text-[#17211D]'
                  }`}
                >
                  {wf.label}
                </button>
              ))}
            </div>

            <label className="block space-y-1 text-xs">
              <span className="flex items-center justify-between">
                <span className={mutedTextCls}>Channel Volume</span>
                <span className="font-mono tabular-nums font-medium">
                  {Math.round(mixer.estop.volume * 100)}%
                </span>
              </span>
              <input
                type="range"
                min={0}
                max={150}
                step={5}
                value={Math.round(mixer.estop.volume * 100)}
                onChange={(e) => {
                  setFocusChannel('estop');
                  soundEngine.updateMixerConfig({
                    estop: { volume: Number(e.target.value) / 100 },
                  });
                }}
                className={sliderCls}
              />
            </label>

            <label className="block space-y-1 text-xs">
              <span className="flex items-center justify-between">
                <span className={mutedTextCls}>Klaxon High Tone</span>
                <span className="font-mono tabular-nums font-medium">
                  {Math.round(mixer.estop.highToneHz)} Hz
                </span>
              </span>
              <input
                type="range"
                min={520}
                max={1600}
                step={10}
                value={Math.round(mixer.estop.highToneHz)}
                onChange={(e) => {
                  setFocusChannel('estop');
                  soundEngine.updateMixerConfig({
                    estop: { highToneHz: Number(e.target.value) },
                  });
                }}
                className={sliderCls}
              />
            </label>

            <label className="block space-y-1 text-xs">
              <span className="flex items-center justify-between">
                <span className={mutedTextCls}>Klaxon Low Tone</span>
                <span className="font-mono tabular-nums font-medium">
                  {Math.round(mixer.estop.lowToneHz)} Hz
                </span>
              </span>
              <input
                type="range"
                min={320}
                max={960}
                step={10}
                value={Math.round(mixer.estop.lowToneHz)}
                onChange={(e) => {
                  setFocusChannel('estop');
                  soundEngine.updateMixerConfig({
                    estop: { lowToneHz: Number(e.target.value) },
                  });
                }}
                className={sliderCls}
              />
            </label>

            <label className="block space-y-1 text-xs">
              <span className="flex items-center justify-between">
                <span className={mutedTextCls}>Lowpass Filter Cutoff</span>
                <span className="font-mono tabular-nums font-medium">
                  {Math.round(mixer.estop.filterCutoffHz)} Hz
                </span>
              </span>
              <input
                type="range"
                min={800}
                max={4200}
                step={25}
                value={Math.round(mixer.estop.filterCutoffHz)}
                onChange={(e) => {
                  setFocusChannel('estop');
                  soundEngine.updateMixerConfig({
                    estop: { filterCutoffHz: Number(e.target.value) },
                  });
                }}
                className={sliderCls}
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setFocusChannel('estop');
                ensureAudible();
                soundEngine.playEstopAlert();
                onLogEvent?.(
                  `[Audio Mixer] Tested E-Stop klaxon (${Math.round(
                    mixer.estop.highToneHz
                  )}/${Math.round(mixer.estop.lowToneHz)} Hz).`
                );
              }}
              className={`py-2 rounded-md text-xs font-semibold border cursor-pointer whitespace-nowrap transition-colors ${
                isDark
                  ? 'bg-rose-500/20 border-rose-400/45 text-rose-100 hover:bg-rose-500/30'
                  : 'bg-rose-700 border-rose-700 text-white hover:bg-rose-800'
              }`}
            >
              Test Klaxon
            </button>
            <button
              type="button"
              onClick={() => {
                setFocusChannel('estop');
                ensureAudible();
                soundEngine.playEstopClear();
                onLogEvent?.('[Audio Mixer] Tested E-Stop release chime.');
              }}
              className={`py-2 rounded-md text-xs font-medium border cursor-pointer whitespace-nowrap transition-colors ${
                isDark
                  ? 'bg-white/5 border-white/15 text-slate-200 hover:bg-white/10'
                  : 'bg-white border-[#174D36]/20 text-[#17211D] hover:bg-[#F3F8F5]'
              }`}
            >
              Test Clear
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
