export type LaserCalibrationPresetId =
  | 'balanced_row'
  | 'pinpoint_micro'
  | 'high_energy_burst';

export interface LaserCalibrationConfig {
  pulseDurationMs: number;
  focalDepthMm: number;
  beamDivergenceMrad: number;
}

export interface LaserCalibrationPreset {
  id: LaserCalibrationPresetId;
  name: string;
  specLabel: string;
  config: LaserCalibrationConfig;
}

export interface LaserOpticalMetrics {
  targetPlaneMm: number;
  defocusMm: number;
  waistPositionNorm: number;
  waistDiameterMm: number;
  spotDiameterMm: number;
  rayleighWindowMm: number;
  pulseEnergyJ: number;
  fluenceJPerCm2: number;
  irradianceWPerMm2: number;
  pulseFrequencyHz: number;
  dutyCyclePct: number;
  treatmentRateMultiplier: number;
  beamPowerScale: number;
  cropMarginStatus: 'Pinpoint' | 'Optimal' | 'Diffuse' | 'Thermal Spread';
}

export const LASER_CALIBRATION_LIMITS = {
  pulseDurationMs: { min: 15, max: 250, step: 5 },
  focalDepthMm: { min: 140, max: 420, step: 5 },
  beamDivergenceMrad: { min: 0.4, max: 6.0, step: 0.1 },
} as const;

export const DEFAULT_LASER_CALIBRATION: LaserCalibrationConfig = {
  pulseDurationMs: 65,
  focalDepthMm: 260,
  beamDivergenceMrad: 1.4,
};

export const LASER_CALIBRATION_PRESETS: LaserCalibrationPreset[] = [
  {
    id: 'pinpoint_micro',
    name: 'Pinpoint Micro-Spot',
    specLabel: '45 ms · 255 mm · 0.7 mrad',
    config: {
      pulseDurationMs: 45,
      focalDepthMm: 255,
      beamDivergenceMrad: 0.7,
    },
  },
  {
    id: 'balanced_row',
    name: 'Balanced Field',
    specLabel: '65 ms · 260 mm · 1.4 mrad',
    config: {
      pulseDurationMs: 65,
      focalDepthMm: 260,
      beamDivergenceMrad: 1.4,
    },
  },
  {
    id: 'high_energy_burst',
    name: 'Wide Canopy Burst',
    specLabel: '145 ms · 225 mm · 3.6 mrad',
    config: {
      pulseDurationMs: 145,
      focalDepthMm: 225,
      beamDivergenceMrad: 3.6,
    },
  },
];

export const LASER_CALIBRATION_STORAGE_KEY = 'agrirover-laser-calibration-v1';

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function sanitizeLaserCalibration(
  raw: Partial<LaserCalibrationConfig> | null | undefined
): LaserCalibrationConfig {
  const pulseRaw = Number(raw?.pulseDurationMs);
  const focalRaw = Number(raw?.focalDepthMm);
  const divRaw = Number(raw?.beamDivergenceMrad);

  const pulseDurationMs = Number.isFinite(pulseRaw)
    ? Math.round(
        clamp(
          pulseRaw,
          LASER_CALIBRATION_LIMITS.pulseDurationMs.min,
          LASER_CALIBRATION_LIMITS.pulseDurationMs.max
        ) / LASER_CALIBRATION_LIMITS.pulseDurationMs.step
      ) * LASER_CALIBRATION_LIMITS.pulseDurationMs.step
    : DEFAULT_LASER_CALIBRATION.pulseDurationMs;

  const focalDepthMm = Number.isFinite(focalRaw)
    ? Math.round(
        clamp(
          focalRaw,
          LASER_CALIBRATION_LIMITS.focalDepthMm.min,
          LASER_CALIBRATION_LIMITS.focalDepthMm.max
        ) / LASER_CALIBRATION_LIMITS.focalDepthMm.step
      ) * LASER_CALIBRATION_LIMITS.focalDepthMm.step
    : DEFAULT_LASER_CALIBRATION.focalDepthMm;

  const beamDivergenceMrad = Number.isFinite(divRaw)
    ? Math.round(
        clamp(
          divRaw,
          LASER_CALIBRATION_LIMITS.beamDivergenceMrad.min,
          LASER_CALIBRATION_LIMITS.beamDivergenceMrad.max
        ) * 10
      ) / 10
    : DEFAULT_LASER_CALIBRATION.beamDivergenceMrad;

  return {
    pulseDurationMs,
    focalDepthMm,
    beamDivergenceMrad,
  };
}

export function loadSavedLaserCalibration(): LaserCalibrationConfig {
  try {
    if (typeof window === 'undefined') return { ...DEFAULT_LASER_CALIBRATION };
    const raw = window.localStorage.getItem(LASER_CALIBRATION_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_LASER_CALIBRATION };
    return sanitizeLaserCalibration(JSON.parse(raw) as Partial<LaserCalibrationConfig>);
  } catch {
    return { ...DEFAULT_LASER_CALIBRATION };
  }
}

export function saveLaserCalibration(cfg: LaserCalibrationConfig): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(
      LASER_CALIBRATION_STORAGE_KEY,
      JSON.stringify(sanitizeLaserCalibration(cfg))
    );
  } catch {
    // ignore storage quota errors
  }
}

export function matchingLaserCalibrationPreset(
  cfg: LaserCalibrationConfig
): LaserCalibrationPresetId | null {
  const match = LASER_CALIBRATION_PRESETS.find(
    (p) =>
      p.config.pulseDurationMs === cfg.pulseDurationMs &&
      p.config.focalDepthMm === cfg.focalDepthMm &&
      Math.abs(p.config.beamDivergenceMrad - cfg.beamDivergenceMrad) < 0.05
  );
  return match ? match.id : null;
}

export function computeLaserOpticalMetrics(
  cfg: LaserCalibrationConfig
): LaserOpticalMetrics {
  const c = sanitizeLaserCalibration(cfg);
  const opticalPowerW = 28; // Effective coherent output from 44 W diode assembly
  const targetPlaneMm = 255; // Nominal slant distance from emitter lens to weed crown
  const defocusMm = Math.abs(c.focalDepthMm - targetPlaneMm);

  const waistDiameterMm = Number((0.85 + c.beamDivergenceMrad * 0.28).toFixed(2));
  const halfAngleRad = (c.beamDivergenceMrad * 0.001) * 0.5;
  const spreadRadiusMm =
    defocusMm * Math.tan(halfAngleRad) * 8.2 + (c.beamDivergenceMrad - 0.4) * 0.34;
  const spotDiameterMm = Number(
    clamp(
      Math.hypot(waistDiameterMm, spreadRadiusMm * 2),
      0.9,
      9.8
    ).toFixed(2)
  );

  const spotAreaMm2 = Math.PI * (spotDiameterMm * 0.5) ** 2;
  const irradianceWPerMm2 = Number((opticalPowerW / spotAreaMm2).toFixed(2));

  const pulseEnergyJ = Number(((opticalPowerW * c.pulseDurationMs) / 1000).toFixed(2));
  const spotAreaCm2 = spotAreaMm2 / 100;
  const fluenceJPerCm2 = Number((pulseEnergyJ / spotAreaCm2).toFixed(1));

  // Duty cadence scales smoothly so short pulses fire faster bursts and long pulses dwell deeper
  const interPulseGapMs = clamp(18 + c.pulseDurationMs * 0.36, 22, 110);
  const periodMs = c.pulseDurationMs + interPulseGapMs;
  const pulseFrequencyHz = Number((1000 / periodMs).toFixed(1));
  const dutyCyclePct = Math.round((c.pulseDurationMs / periodMs) * 100);

  const rayleighWindowMm = Number(
    clamp(44 / Math.max(0.55, c.beamDivergenceMrad), 7.5, 68).toFixed(1)
  );

  // Physics multiplier feeding FieldMissionEngine weed treatment speed & diode draw
  const focusGain = Math.exp(-(defocusMm * defocusMm) / (2 * 78 * 78));
  const spotConcentration = clamp(2.1 / Math.max(1.0, spotDiameterMm), 0.52, 1.24);
  const pulseBoost = clamp(0.76 + (c.pulseDurationMs / 120) * 0.42, 0.72, 1.26);
  const treatmentRateMultiplier = Number(
    clamp((0.64 + focusGain * 0.42) * spotConcentration * (0.75 + pulseBoost * 0.28), 0.58, 1.38).toFixed(2)
  );

  const beamPowerScale = Number(
    clamp(0.78 + (c.pulseDurationMs / 250) * 0.32 + (c.beamDivergenceMrad > 3.8 ? 0.08 : 0), 0.76, 1.18).toFixed(2)
  );

  const waistPositionNorm = Number(clamp(c.focalDepthMm / targetPlaneMm, 0.52, 1.55).toFixed(2));

  let cropMarginStatus: LaserOpticalMetrics['cropMarginStatus'] = 'Optimal';
  if (spotDiameterMm <= 1.85 && defocusMm <= 25) {
    cropMarginStatus = 'Pinpoint';
  } else if (spotDiameterMm >= 5.2 || (c.beamDivergenceMrad >= 4.0 && c.pulseDurationMs >= 160)) {
    cropMarginStatus = 'Thermal Spread';
  } else if (defocusMm >= 75 || spotDiameterMm >= 3.4) {
    cropMarginStatus = 'Diffuse';
  }

  return {
    targetPlaneMm,
    defocusMm,
    waistPositionNorm,
    waistDiameterMm,
    spotDiameterMm,
    rayleighWindowMm,
    pulseEnergyJ,
    fluenceJPerCm2,
    irradianceWPerMm2,
    pulseFrequencyHz,
    dutyCyclePct,
    treatmentRateMultiplier,
    beamPowerScale,
    cropMarginStatus,
  };
}
