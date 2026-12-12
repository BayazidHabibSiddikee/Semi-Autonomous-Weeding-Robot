import React from 'react';
import {
  AlertTriangle,
  Check,
  Crosshair,
  RotateCcw,
  ShieldCheck,
  X,
  Zap,
} from 'lucide-react';
import {
  computeLaserOpticalMetrics,
  LASER_CALIBRATION_LIMITS,
  LASER_CALIBRATION_PRESETS,
  LaserCalibrationConfig,
  matchingLaserCalibrationPreset,
} from '../game/laserCalibration';
import { getLaserColorPreset, LaserColorPresetId } from '../game/roverCustomization';
import { TreatmentToolType } from '../game/types';

interface LaserCalibrationOverlayProps {
  open: boolean;
  calibration: LaserCalibrationConfig;
  laserColorId: LaserColorPresetId;
  activeTool: TreatmentToolType;
  laserModuleInstalled: boolean;
  laserPreviewActive: boolean;
  onChangeCalibration: (next: LaserCalibrationConfig) => void;
  onSelectLaserTool: () => void;
  onTriggerCalibrationPulse: () => void;
  onResetDefaults: () => void;
  onClose: () => void;
}

export const LaserCalibrationOverlay: React.FC<LaserCalibrationOverlayProps> = ({
  open,
  calibration,
  laserColorId,
  activeTool,
  laserModuleInstalled,
  laserPreviewActive,
  onChangeCalibration,
  onSelectLaserTool,
  onTriggerCalibrationPulse,
  onResetDefaults,
  onClose,
}) => {
  if (!open) return null;

  const metrics = computeLaserOpticalMetrics(calibration);
  const activePreset = matchingLaserCalibrationPreset(calibration);
  const laserSwatch = getLaserColorPreset(laserColorId);

  // Compute real-time SVG cross-section coordinates (viewBox 0 0 340 132)
  const svgW = 340;
  const centerX = svgW / 2;
  const emitterY = 14;
  const maxPlaneMm = 440;
  const mmToY = (mm: number) => emitterY + (mm / maxPlaneMm) * 108;
  const targetY = mmToY(metrics.targetPlaneMm);
  const waistY = mmToY(calibration.focalDepthMm);
  const lensHalfW = 14;
  const waistHalfW = Math.max(2.2, (metrics.waistDiameterMm / 2) * 3.4);
  const divNorm =
    (calibration.beamDivergenceMrad - LASER_CALIBRATION_LIMITS.beamDivergenceMrad.min) /
    (LASER_CALIBRATION_LIMITS.beamDivergenceMrad.max -
      LASER_CALIBRATION_LIMITS.beamDivergenceMrad.min);

  const halfWidthAtY = (y: number) => {
    const dy = y - waistY;
    if (y <= waistY) {
      const span = Math.max(10, waistY - emitterY);
      const t = Math.max(0, (y - emitterY) / span);
      const curve = 1 - Math.pow(1 - t, 1.35);
      return lensHalfW * (1 - curve) + waistHalfW * curve;
    }
    const flareSlope = 0.08 + divNorm * 0.68;
    return Math.min(82, Math.hypot(waistHalfW, dy * flareSlope));
  };

  const sampleYValues: number[] = [];
  for (let y = emitterY; y <= 122; y += 6) {
    sampleYValues.push(y);
  }
  const rightEdge = sampleYValues.map((y) => `${(centerX + halfWidthAtY(y)).toFixed(1)},${y}`);
  const leftEdge = [...sampleYValues]
    .reverse()
    .map((y) => `${(centerX - halfWidthAtY(y)).toFixed(1)},${y}`);
  const beamPolygonPoints = [...rightEdge, ...leftEdge].join(' ');
  const targetHalfW = halfWidthAtY(targetY);

  // Pulse duty waveform bar blocks (normalized across 280 ms window)
  const gapMs = Math.max(22, Math.min(110, 18 + calibration.pulseDurationMs * 0.36));
  const periodMs = calibration.pulseDurationMs + gapMs;
  const dutyPct = Math.round((calibration.pulseDurationMs / periodMs) * 100);

  const marginToneClass =
    metrics.cropMarginStatus === 'Thermal Spread'
      ? 'text-rose-300'
      : metrics.cropMarginStatus === 'Diffuse'
      ? 'text-amber-300'
      : 'text-emerald-300';

  return (
    <aside
      aria-label="Simulation Lab Laser Calibration"
      className="absolute top-16 right-4 z-20 w-[min(392px,calc(100vw-2rem))] max-h-[calc(100%-132px)] flex flex-col rounded-xl border border-white/15 bg-[#111917]/95 text-white shadow-2xl pointer-events-auto overflow-hidden"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-white/10 shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Crosshair className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="truncate">Laser Optics Calibration</span>
          </div>
          <p className="text-[11px] font-mono tabular-nums text-slate-400 mt-0.5 truncate">
            {laserSwatch.wavelengthLabel} · Spot Ø {metrics.spotDiameterMm.toFixed(2)} mm ·{' '}
            {metrics.pulseFrequencyHz.toFixed(1)} Hz
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close laser calibration overlay"
          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-4">
        {/* Live Cross-Section Beam Profile Visualizer */}
        <section aria-label="Optical Beam Waist Diagram" className="space-y-2">
          <div className="flex items-baseline justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-100">Beam Envelope Profile</span>
            <span className="font-mono tabular-nums text-[11px] text-slate-400">
              Canopy plane {metrics.targetPlaneMm} mm
            </span>
          </div>

          <div className="rounded-lg border border-white/10 bg-[#0b110f] px-2 pt-2 pb-1.5">
            <svg
              viewBox={`0 0 ${svgW} 132`}
              className="w-full h-32 block"
              role="img"
              aria-label={`Laser focal waist at ${calibration.focalDepthMm} millimeters with ${calibration.beamDivergenceMrad.toFixed(1)} milliradian divergence`}
            >
              {/* Collimator aperture nozzle */}
              <rect
                x={centerX - 18}
                y={4}
                width={36}
                height={10}
                rx={2}
                fill="#1e293b"
                stroke="#64748b"
                strokeWidth={1}
              />
              <line
                x1={centerX - lensHalfW}
                y1={emitterY}
                x2={centerX + lensHalfW}
                y2={emitterY}
                stroke={laserSwatch.swatchCss}
                strokeWidth={2}
              />

              {/* Optical axis centerline */}
              <line
                x1={centerX}
                y1={emitterY}
                x2={centerX}
                y2={126}
                stroke="rgba(255,255,255,0.12)"
                strokeDasharray="3 3"
                strokeWidth={1}
              />

              {/* Outer beam envelope */}
              <polygon
                points={beamPolygonPoints}
                fill={laserSwatch.swatchCss}
                fillOpacity={0.22}
                stroke={laserSwatch.swatchCss}
                strokeWidth={1.3}
                strokeOpacity={0.85}
              />

              {/* High-intensity inner core line */}
              <line
                x1={centerX}
                y1={emitterY}
                x2={centerX}
                y2={122}
                stroke="#f8fafc"
                strokeWidth={1.2}
                strokeOpacity={0.75}
              />

              {/* Target weed crown / soil reference plane (255 mm) */}
              <line
                x1={22}
                y1={targetY}
                x2={svgW - 22}
                y2={targetY}
                stroke="#34d399"
                strokeDasharray="4 3"
                strokeWidth={1}
                strokeOpacity={0.65}
              />
              <text
                x={24}
                y={targetY - 4}
                fill="#6ee7b7"
                fontSize={9}
                fontFamily="ui-monospace, monospace"
              >
                TARGET {metrics.targetPlaneMm} mm
              </text>
              <line
                x1={centerX - targetHalfW}
                y1={targetY}
                x2={centerX + targetHalfW}
                y2={targetY}
                stroke="#ffffff"
                strokeWidth={2.5}
              />

              {/* Calibrated focal waist plane marker */}
              <line
                x1={centerX - waistHalfW - 14}
                y1={waistY}
                x2={centerX + waistHalfW + 14}
                y2={waistY}
                stroke="#fbbf24"
                strokeWidth={1.25}
              />
              <circle cx={centerX} cy={waistY} r={3} fill="#fbbf24" />
              <text
                x={svgW - 24}
                y={Math.min(124, Math.max(24, waistY + 3))}
                textAnchor="end"
                fill="#fde68a"
                fontSize={9}
                fontFamily="ui-monospace, monospace"
              >
                WAIST {calibration.focalDepthMm} mm
              </text>
            </svg>

            {/* Pulse Duty Cycle Bar */}
            <div className="flex items-center justify-between gap-2 pt-1.5 mt-1 border-t border-white/10 text-[10.5px] font-mono tabular-nums text-slate-300">
              <span className="text-slate-400">Pulse Envelope</span>
              <div className="flex-1 h-2 rounded-sm bg-white/8 overflow-hidden flex">
                <div
                  className="h-full transition-[width] duration-150"
                  style={{
                    width: `${dutyPct}%`,
                    backgroundColor: laserSwatch.swatchCss,
                  }}
                />
              </div>
              <span>
                {calibration.pulseDurationMs} ms ON · {dutyPct}% duty
              </span>
            </div>
          </div>
        </section>

        {/* Calibration Presets */}
        <section aria-labelledby="laser-preset-heading" className="space-y-1.5">
          <div className="flex items-baseline justify-between gap-2">
            <h3 id="laser-preset-heading" className="text-xs font-semibold text-slate-100">
              Optics Presets
            </h3>
            <span className="text-[11px] font-mono tabular-nums text-slate-400">
              {activePreset ? 'Preset active' : 'Custom calibration'}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {LASER_CALIBRATION_PRESETS.map((preset) => {
              const selected = activePreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onChangeCalibration({ ...preset.config })}
                  aria-pressed={selected}
                  className={`rounded-lg border px-2 py-1.5 text-left transition-colors cursor-pointer ${
                    selected
                      ? 'border-emerald-400/75 bg-emerald-500/16 text-white'
                      : 'border-white/10 bg-white/5 text-slate-200 hover:bg-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-medium truncate">{preset.name}</span>
                    {selected && <Check className="w-3 h-3 text-emerald-300 shrink-0" />}
                  </div>
                  <div className="text-[9.5px] font-mono tabular-nums text-slate-400 truncate mt-0.5">
                    {preset.specLabel}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Calibration Parameter Sliders */}
        <section
          aria-labelledby="laser-params-heading"
          className="pt-3 border-t border-white/10 space-y-3.5"
        >
          <h3 id="laser-params-heading" className="text-xs font-semibold text-slate-100">
            Optics & Timing Parameters
          </h3>

          {/* 1. Laser Pulse Duration (ms) */}
          <div className="space-y-1">
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <label htmlFor="laser-pulse-duration" className="font-medium text-slate-200">
                Pulse Duration
              </label>
              <span className="font-mono tabular-nums text-emerald-300">
                {calibration.pulseDurationMs} ms · {metrics.pulseEnergyJ.toFixed(2)} J
              </span>
            </div>
            <input
              id="laser-pulse-duration"
              type="range"
              min={LASER_CALIBRATION_LIMITS.pulseDurationMs.min}
              max={LASER_CALIBRATION_LIMITS.pulseDurationMs.max}
              step={LASER_CALIBRATION_LIMITS.pulseDurationMs.step}
              value={calibration.pulseDurationMs}
              onChange={(e) =>
                onChangeCalibration({
                  ...calibration,
                  pulseDurationMs: Number(e.target.value),
                })
              }
              className="w-full accent-emerald-400 cursor-pointer"
            />
            <div className="flex justify-between text-[10px] font-mono tabular-nums text-slate-400">
              <span>{LASER_CALIBRATION_LIMITS.pulseDurationMs.min} ms staccato</span>
              <span>{LASER_CALIBRATION_LIMITS.pulseDurationMs.max} ms dwell</span>
            </div>
          </div>

          {/* 2. Focal Depth (mm) */}
          <div className="space-y-1">
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <label htmlFor="laser-focal-depth" className="font-medium text-slate-200">
                Focal Depth
              </label>
              <div className="flex items-center gap-2">
                {metrics.defocusMm > 10 && (
                  <button
                    type="button"
                    onClick={() =>
                      onChangeCalibration({
                        ...calibration,
                        focalDepthMm: 255,
                      })
                    }
                    className="text-[10.5px] font-medium text-amber-300 hover:text-amber-200 cursor-pointer whitespace-nowrap"
                  >
                    Snap 255 mm
                  </button>
                )}
                <span className="font-mono tabular-nums text-amber-300">
                  {calibration.focalDepthMm} mm (Δ {metrics.defocusMm} mm)
                </span>
              </div>
            </div>
            <input
              id="laser-focal-depth"
              type="range"
              min={LASER_CALIBRATION_LIMITS.focalDepthMm.min}
              max={LASER_CALIBRATION_LIMITS.focalDepthMm.max}
              step={LASER_CALIBRATION_LIMITS.focalDepthMm.step}
              value={calibration.focalDepthMm}
              onChange={(e) =>
                onChangeCalibration({
                  ...calibration,
                  focalDepthMm: Number(e.target.value),
                })
              }
              className="w-full accent-amber-400 cursor-pointer"
            />
            <div className="flex justify-between text-[10px] font-mono tabular-nums text-slate-400">
              <span>{LASER_CALIBRATION_LIMITS.focalDepthMm.min} mm near</span>
              <span>255 mm weed crown</span>
              <span>{LASER_CALIBRATION_LIMITS.focalDepthMm.max} mm deep</span>
            </div>
          </div>

          {/* 3. Beam Divergence Angle (mrad) */}
          <div className="space-y-1">
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <label htmlFor="laser-beam-divergence" className="font-medium text-slate-200">
                Beam Divergence Angle
              </label>
              <span className="font-mono tabular-nums text-sky-300">
                {calibration.beamDivergenceMrad.toFixed(1)} mrad · DoF ±{metrics.rayleighWindowMm} mm
              </span>
            </div>
            <input
              id="laser-beam-divergence"
              type="range"
              min={LASER_CALIBRATION_LIMITS.beamDivergenceMrad.min}
              max={LASER_CALIBRATION_LIMITS.beamDivergenceMrad.max}
              step={LASER_CALIBRATION_LIMITS.beamDivergenceMrad.step}
              value={calibration.beamDivergenceMrad}
              onChange={(e) =>
                onChangeCalibration({
                  ...calibration,
                  beamDivergenceMrad: Number(e.target.value),
                })
              }
              className="w-full accent-sky-400 cursor-pointer"
            />
            <div className="flex justify-between text-[10px] font-mono tabular-nums text-slate-400">
              <span>{LASER_CALIBRATION_LIMITS.beamDivergenceMrad.min.toFixed(1)} mrad collimated</span>
              <span>{LASER_CALIBRATION_LIMITS.beamDivergenceMrad.max.toFixed(1)} mrad wide flare</span>
            </div>
          </div>
        </section>

        {/* Computed Optical Telemetry Strip (hairline dividers, no nested cards) */}
        <section
          aria-label="Computed Optical Telemetry"
          className="grid grid-cols-3 divide-x divide-white/10 border-t border-b border-white/10 py-2.5 text-center"
        >
          <div className="px-1.5">
            <div className="text-[10.5px] text-slate-400">Irradiance</div>
            <div className="text-xs font-mono tabular-nums font-semibold text-white mt-0.5">
              {metrics.irradianceWPerMm2.toFixed(2)} W/mm²
            </div>
          </div>
          <div className="px-1.5">
            <div className="text-[10.5px] text-slate-400">Fluence / Shot</div>
            <div className="text-xs font-mono tabular-nums font-semibold text-white mt-0.5">
              {metrics.fluenceJPerCm2.toFixed(1)} J/cm²
            </div>
          </div>
          <div className="px-1.5">
            <div className="text-[10.5px] text-slate-400">Crop Margin</div>
            <div
              className={`text-xs font-semibold mt-0.5 flex items-center justify-center gap-1 ${marginToneClass}`}
            >
              {metrics.cropMarginStatus === 'Thermal Spread' ? (
                <AlertTriangle className="w-3 h-3 shrink-0" />
              ) : (
                <ShieldCheck className="w-3 h-3 shrink-0" />
              )}
              <span>{metrics.cropMarginStatus}</span>
            </div>
          </div>
        </section>

        {activeTool !== 'laser' && (
          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-300">
            <span>
              Active attachment is <strong className="capitalize text-white">{activeTool}</strong>.
            </span>
            <button
              type="button"
              onClick={onSelectLaserTool}
              className="text-xs font-medium text-emerald-300 hover:text-emerald-200 cursor-pointer whitespace-nowrap"
            >
              Switch to Laser
            </button>
          </div>
        )}
      </div>

      {/* Footer Actions */}
      <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-t border-white/10 bg-[#0d1412] shrink-0">
        <button
          type="button"
          onClick={onTriggerCalibrationPulse}
          disabled={!laserModuleInstalled}
          title={
            laserModuleInstalled
              ? 'Equip diode laser and fire a calibrated 3D test pulse'
              : 'Install Step 9 (Attachment Tool) in Workshop to fire calibration pulse'
          }
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap ${
            laserPreviewActive
              ? 'bg-amber-500 text-slate-950'
              : 'bg-emerald-600 hover:bg-emerald-500 text-white'
          }`}
        >
          <Zap className="w-3.5 h-3.5" />
          <span>{laserPreviewActive ? 'Pulsing Optics…' : 'Fire Calibration Pulse'}</span>
        </button>

        <button
          type="button"
          onClick={onResetDefaults}
          className="px-3 py-2 rounded-lg text-xs font-medium bg-white/8 hover:bg-white/15 text-slate-200 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset</span>
        </button>
      </div>
    </aside>
  );
};
