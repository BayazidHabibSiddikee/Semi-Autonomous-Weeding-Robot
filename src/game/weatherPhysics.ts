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
  conditionLabel: string;
  rainLabel: string;
  compassLabel: string;
}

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

export function computeWeatherPathfindingImpact(
  cfg: WeatherOverlayConfig
): WeatherPathfindingImpact {
  const compassLabel = formatWindCompassLabel(cfg.windDirectionDeg);

  if (!cfg.enabled) {
    return {
      pathfindingEfficiencyPct: 100,
      speedMultiplier: 1.0,
      windDriftDegPerSec: 0,
      lateralSlipCm: 0,
      lidarRangeFactor: 1.0,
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
  const lateralSlipCm = Number((rainNorm * 9.5 + windNorm * 2.8).toFixed(1));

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
