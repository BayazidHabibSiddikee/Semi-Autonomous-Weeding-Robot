export interface WeatherOverlayConfig {
  enabled: boolean;
  windSpeedKmh: number; // 0..45 km/h
  windDirectionDeg: number; // 0..359 compass heading toward which wind flows (0=N, 90=E, 180=S, 270=W)
  rainIntensityPct: number; // 0..100 %
}

export const WEATHER_OVERLAY_STORAGE_KEY = 'agrirover_weather_overlay_v1';

export const DEFAULT_WEATHER_OVERLAY_CONFIG: WeatherOverlayConfig = {
  enabled: true,
  windSpeedKmh: 12,
  windDirectionDeg: 245,
  rainIntensityPct: 20,
};

export interface WeatherPathfindingImpact {
  pathfindingEfficiencyPct: number; // 36..100
  speedMultiplier: number; // 0.38..1.00
  windDriftDegPerSec: number;
  lateralSlipCm: number;
  lidarRangeFactor: number; // 0.55..1.00
  soilTractionPct: number; // 46..100
  tractionMultiplier: number; // 0.46..1.00
  effectiveMoisturePct: number; // 0..100
  rollingDragFactor: number; // 1.00..1.48
  slipRiskLabel: string;
  conditionLabel: string;
  rainLabel: string;
  compassLabel: string;
}

export interface SoilTractionResult {
  soilTractionPct: number;
  tractionMultiplier: number;
  effectiveMoisturePct: number;
  rollingDragFactor: number;
  slipRiskLabel: string;
}

export const WEATHER_SYNC_EVENT = 'agrirover-weather-updated';

const COMPASS_POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;

export function formatWindCompassLabel(deg: number): string {
  const norm = ((deg % 360) + 360) % 360;
  const idx = Math.round(norm / 45) % 8;
  return COMPASS_POINTS[idx];
}

export function normalizeWeatherConfig(
  raw: Partial<WeatherOverlayConfig> | null | undefined
): WeatherOverlayConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_WEATHER_OVERLAY_CONFIG };
  }
  const windSpeedKmh =
    typeof raw.windSpeedKmh === 'number' && Number.isFinite(raw.windSpeedKmh)
      ? Math.max(0, Math.min(45, Math.round(raw.windSpeedKmh)))
      : DEFAULT_WEATHER_OVERLAY_CONFIG.windSpeedKmh;
  const windDirectionDeg =
    typeof raw.windDirectionDeg === 'number' && Number.isFinite(raw.windDirectionDeg)
      ? ((Math.round(raw.windDirectionDeg) % 360) + 360) % 360
      : DEFAULT_WEATHER_OVERLAY_CONFIG.windDirectionDeg;
  const rainIntensityPct =
    typeof raw.rainIntensityPct === 'number' && Number.isFinite(raw.rainIntensityPct)
      ? Math.max(0, Math.min(100, Math.round(raw.rainIntensityPct)))
      : DEFAULT_WEATHER_OVERLAY_CONFIG.rainIntensityPct;

  return {
    enabled:
      typeof raw.enabled === 'boolean' ? raw.enabled : DEFAULT_WEATHER_OVERLAY_CONFIG.enabled,
    windSpeedKmh,
    windDirectionDeg,
    rainIntensityPct,
  };
}

export function loadSavedWeatherConfig(): WeatherOverlayConfig {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(WEATHER_OVERLAY_STORAGE_KEY);
      if (raw) {
        return normalizeWeatherConfig(JSON.parse(raw) as Partial<WeatherOverlayConfig>);
      }
    }
  } catch {
    // ignore invalid storage payload
  }
  return { ...DEFAULT_WEATHER_OVERLAY_CONFIG };
}

export function saveWeatherOverlayConfig(cfg: WeatherOverlayConfig, broadcast = true): WeatherOverlayConfig {
  const normalized = normalizeWeatherConfig(cfg);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(WEATHER_OVERLAY_STORAGE_KEY, JSON.stringify(normalized));
    }
    if (broadcast && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent<WeatherOverlayConfig>(WEATHER_SYNC_EVENT, { detail: normalized }));
    }
  } catch {
    // ignore storage quota errors
  }
  return normalized;
}

export function computeWeatherSoilTraction(
  cfg: WeatherOverlayConfig,
  baseMoisturePct = 32,
  compactionPct = 45
): SoilTractionResult {
  const clampedBase = Math.max(0, Math.min(100, baseMoisturePct));
  const clampedComp = Math.max(0, Math.min(100, compactionPct));
  const rainNorm = cfg.enabled ? Math.max(0, Math.min(1, cfg.rainIntensityPct / 100)) : 0;

  const rainWetnessAdd = rainNorm * 52;
  const effectiveMoisturePct = Math.round(
    Math.max(0, Math.min(100, clampedBase + rainWetnessAdd * (1 - clampedBase / 180)))
  );

  // Optimal firmness near 25-35% moisture & higher compaction; loose dry or wet saturated mud drops wheel grip
  const dryLoosePenalty =
    effectiveMoisturePct < 20
      ? ((20 - effectiveMoisturePct) / 20) * 0.05
      : 0;
  const wetSaturationPenalty =
    effectiveMoisturePct > 35
      ? Math.pow((effectiveMoisturePct - 35) / 65, 1.15) * 0.42
      : 0;
  const softSoilPenalty =
    Math.max(0, (48 - clampedComp) / 48) * (0.04 + (effectiveMoisturePct / 100) * 0.11);
  const rainFilmPenalty = rainNorm * 0.08;

  const tractionMultiplier = Number(
    Math.max(
      0.46,
      Math.min(1.0, 1.0 - dryLoosePenalty - wetSaturationPenalty - softSoilPenalty - rainFilmPenalty)
    ).toFixed(2)
  );
  const soilTractionPct = Math.round(tractionMultiplier * 100);
  const rollingDragFactor = Number(
    Math.max(
      1.0,
      Math.min(
        1.48,
        1.0 + Math.max(0, effectiveMoisturePct - 28) * 0.0045 + Math.max(0, 50 - clampedComp) * 0.0022
      )
    ).toFixed(2)
  );

  const slipRiskLabel =
    soilTractionPct >= 86
      ? 'Optimal Grip'
      : soilTractionPct >= 72
      ? 'Damp Slip'
      : soilTractionPct >= 58
      ? 'Slick Mud'
      : 'Hydroplane Slip';

  return {
    soilTractionPct,
    tractionMultiplier,
    effectiveMoisturePct,
    rollingDragFactor,
    slipRiskLabel,
  };
}

export function computeWeatherPathfindingImpact(
  cfg: WeatherOverlayConfig,
  baseMoisturePct = 32,
  compactionPct = 45
): WeatherPathfindingImpact {
  const compassLabel = formatWindCompassLabel(cfg.windDirectionDeg);
  const traction = computeWeatherSoilTraction(cfg, baseMoisturePct, compactionPct);

  if (!cfg.enabled) {
    return {
      pathfindingEfficiencyPct: 100,
      speedMultiplier: 1.0,
      windDriftDegPerSec: 0,
      lateralSlipCm: 0,
      lidarRangeFactor: 1.0,
      soilTractionPct: traction.soilTractionPct,
      tractionMultiplier: traction.tractionMultiplier,
      effectiveMoisturePct: traction.effectiveMoisturePct,
      rollingDragFactor: traction.rollingDragFactor,
      slipRiskLabel: traction.slipRiskLabel,
      conditionLabel: 'Overlay Off',
      rainLabel: 'Dry',
      compassLabel,
    };
  }

  const windNorm = Math.max(0, Math.min(1, cfg.windSpeedKmh / 45));
  const rainNorm = Math.max(0, Math.min(1, cfg.rainIntensityPct / 100));

  const speedMultiplier = Number(
    Math.max(
      0.38,
      Math.min(1.0, 1.0 - windNorm * 0.24 - rainNorm * 0.36 - windNorm * rainNorm * 0.08)
    ).toFixed(2)
  );

  const lidarRangeFactor = Number(
    Math.max(0.55, Math.min(1.0, 1.0 - rainNorm * 0.42 - windNorm * 0.05)).toFixed(2)
  );

  const windDriftDegPerSec = Number((windNorm * 7.5 + windNorm * rainNorm * 3.0).toFixed(2));
  const lateralSlipCm = Number(
    (rainNorm * 9.5 + windNorm * 2.8 + (1 - traction.tractionMultiplier) * 8.5).toFixed(1)
  );

  const pathfindingEfficiencyPct = Math.round(
    Math.max(36, Math.min(100, 100 - windNorm * 24 - rainNorm * 34 - windNorm * rainNorm * 8))
  );

  const rainLabel =
    cfg.rainIntensityPct <= 5
      ? 'Dry'
      : cfg.rainIntensityPct <= 30
      ? 'Light Drizzle'
      : cfg.rainIntensityPct <= 65
      ? 'Steady Rain'
      : 'Heavy Squall';

  let conditionLabel = 'Clear Calm';
  if (cfg.rainIntensityPct >= 65 && cfg.windSpeedKmh >= 28) {
    conditionLabel = 'Storm Squall';
  } else if (cfg.rainIntensityPct >= 55) {
    conditionLabel = 'Rain Slick';
  } else if (cfg.windSpeedKmh >= 26) {
    conditionLabel = 'High Crosswind';
  } else if (cfg.rainIntensityPct > 10 || cfg.windSpeedKmh > 14) {
    conditionLabel = 'Moderate Drift';
  }

  return {
    pathfindingEfficiencyPct,
    speedMultiplier,
    windDriftDegPerSec,
    lateralSlipCm,
    lidarRangeFactor,
    soilTractionPct: traction.soilTractionPct,
    tractionMultiplier: traction.tractionMultiplier,
    effectiveMoisturePct: traction.effectiveMoisturePct,
    rollingDragFactor: traction.rollingDragFactor,
    slipRiskLabel: traction.slipRiskLabel,
    conditionLabel,
    rainLabel,
    compassLabel,
  };
}

/**
 * Computes per-weeding-robot pathfinding efficiency based on simulated weather conditions,
 * crosswind heading alignment, onboard LiDAR availability, and A* barrier detours.
 */
export function computeBotWeatherEfficiency(
  cfg: WeatherOverlayConfig,
  headingRad: number,
  lidarEnabled: boolean,
  rerouteCount: number
): number {
  const baseImpact = computeWeatherPathfindingImpact(cfg);
  if (!cfg.enabled) {
    return Math.max(78, 100 - Math.min(5, rerouteCount) * 2 - (lidarEnabled ? 0 : 4));
  }

  // Convert wind compass angle (0=N/-Z, 90=E/+X) to math XZ flow angle matching headingRad (0=+X, +PI/2=-Z)
  const windScreenAngle = ((90 - cfg.windDirectionDeg) * Math.PI) / 180;
  const crosswindRatio = Math.abs(Math.sin(headingRad - windScreenAngle));
  const windNorm = Math.max(0, Math.min(1, cfg.windSpeedKmh / 45));

  const crosswindPenalty = crosswindRatio * windNorm * 9;
  const lidarBonus = lidarEnabled ? 2 : -5;
  const detourPenalty = Math.min(6, rerouteCount * 1.5);

  return Math.round(
    Math.max(
      32,
      Math.min(100, baseImpact.pathfindingEfficiencyPct - crosswindPenalty + lidarBonus - detourPenalty)
    )
  );
}
