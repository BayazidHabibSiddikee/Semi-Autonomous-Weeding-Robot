export type WeatherDisasterId =
  | 'none'
  | 'monsoon_flash_flood'
  | 'desert_sandstorm'
  | 'alpine_blizzard'
  | 'temperate_squall';

export interface WeatherOverlayConfig {
  enabled: boolean;
  windSpeedKmh: number; // 0..45 km/h
  windDirectionDeg: number; // 0..359 compass heading toward which wind flows (0=N, 90=E, 180=S, 270=W)
  rainIntensityPct: number; // 0..100 %
  dustStormPct?: number; // 0..100 % airborne sand/dust/snow particulate density
  disasterId?: WeatherDisasterId;
  disasterSeverityPct?: number; // 0..100 %
}

export interface WeatherDisasterSpec {
  id: Exclude<WeatherDisasterId, 'none'>;
  name: string;
  shortLabel: string;
  recommendedRegion: 'tropical' | 'arid' | 'himalayan' | 'temperate';
  hazardDescription: string;
  config: Required<WeatherOverlayConfig>;
  suggestedMoisturePct: number;
  suggestedCompactionPct: number;
  defaultHazardKind: 'mud' | 'rock' | 'crate';
  secondaryHazardKind: 'mud' | 'rock' | 'crate';
}

export const WEATHER_DISASTER_SPECS: Record<
  Exclude<WeatherDisasterId, 'none'>,
  WeatherDisasterSpec
> = {
  monsoon_flash_flood: {
    id: 'monsoon_flash_flood',
    name: 'Monsoon Flash Flood',
    shortLabel: 'Flash Flood',
    recommendedRegion: 'tropical',
    hazardDescription:
      'Torrential downpour saturates alluvial clay into hydroplane mud and washes debris onto crop rows.',
    config: {
      enabled: true,
      windSpeedKmh: 36,
      windDirectionDeg: 215,
      rainIntensityPct: 95,
      dustStormPct: 18,
      disasterId: 'monsoon_flash_flood',
      disasterSeverityPct: 92,
    },
    suggestedMoisturePct: 86,
    suggestedCompactionPct: 32,
    defaultHazardKind: 'mud',
    secondaryHazardKind: 'crate',
  },
  desert_sandstorm: {
    id: 'desert_sandstorm',
    name: 'Haboob Sandstorm',
    shortLabel: 'Sandstorm',
    recommendedRegion: 'arid',
    hazardDescription:
      'Dry gale-force dust wall blinds LiDAR backscatter, pushes rover crosswind drift, and drops boulders/crates.',
    config: {
      enabled: true,
      windSpeedKmh: 44,
      windDirectionDeg: 285,
      rainIntensityPct: 0,
      dustStormPct: 92,
      disasterId: 'desert_sandstorm',
      disasterSeverityPct: 90,
    },
    suggestedMoisturePct: 10,
    suggestedCompactionPct: 28,
    defaultHazardKind: 'rock',
    secondaryHazardKind: 'crate',
  },
  alpine_blizzard: {
    id: 'alpine_blizzard',
    name: 'Alpine Blizzard & Scree',
    shortLabel: 'Blizzard',
    recommendedRegion: 'himalayan',
    hazardDescription:
      'Freezing whiteout sleet glazes terrace soil and triggers scree rockfalls across sloped rows.',
    config: {
      enabled: true,
      windSpeedKmh: 41,
      windDirectionDeg: 330,
      rainIntensityPct: 48,
      dustStormPct: 78,
      disasterId: 'alpine_blizzard',
      disasterSeverityPct: 86,
    },
    suggestedMoisturePct: 58,
    suggestedCompactionPct: 40,
    defaultHazardKind: 'rock',
    secondaryHazardKind: 'mud',
  },
  temperate_squall: {
    id: 'temperate_squall',
    name: 'Derecho Gale & Squall',
    shortLabel: 'Severe Squall',
    recommendedRegion: 'temperate',
    hazardDescription:
      'Violent crosswind gusts and heavy squall rain scatter harvest crates and soften furrow edges.',
    config: {
      enabled: true,
      windSpeedKmh: 40,
      windDirectionDeg: 255,
      rainIntensityPct: 80,
      dustStormPct: 24,
      disasterId: 'temperate_squall',
      disasterSeverityPct: 82,
    },
    suggestedMoisturePct: 68,
    suggestedCompactionPct: 38,
    defaultHazardKind: 'crate',
    secondaryHazardKind: 'mud',
  },
};

export function getRegionalDisasterForRegion(
  regionId: 'temperate' | 'himalayan' | 'tropical' | 'arid'
): Exclude<WeatherDisasterId, 'none'> {
  if (regionId === 'tropical') return 'monsoon_flash_flood';
  if (regionId === 'arid') return 'desert_sandstorm';
  if (regionId === 'himalayan') return 'alpine_blizzard';
  return 'temperate_squall';
}

export const WEATHER_OVERLAY_STORAGE_KEY = 'agrirover_weather_overlay_v1';

export const DEFAULT_WEATHER_OVERLAY_CONFIG: WeatherOverlayConfig = {
  enabled: true,
  windSpeedKmh: 12,
  windDirectionDeg: 245,
  rainIntensityPct: 20,
  dustStormPct: 0,
  disasterId: 'none',
  disasterSeverityPct: 0,
};

export interface WeatherPathfindingImpact {
  pathfindingEfficiencyPct: number; // 32..100
  speedMultiplier: number; // 0.35..1.00
  windDriftDegPerSec: number;
  lateralSlipCm: number;
  lidarRangeFactor: number; // 0.40..1.00
  wheelSlipPct: number; // 0..68
  soilTractionPct: number; // 36..100
  tractionMultiplier: number; // 0.36..1.00
  effectiveMoisturePct: number; // 0..100
  rollingDragFactor: number; // 1.00..1.65
  slipRiskLabel: string;
  conditionLabel: string;
  rainLabel: string;
  particulateLabel: string;
  disasterId: WeatherDisasterId;
  disasterName: string;
  compassLabel: string;
}

export interface SoilTractionResult {
  soilTractionPct: number;
  tractionMultiplier: number;
  effectiveMoisturePct: number;
  rollingDragFactor: number;
  wheelSlipPct: number;
  slipRiskLabel: string;
}

export const WEATHER_SYNC_EVENT = 'agrirover-weather-updated';

const COMPASS_POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;

export function formatWindCompassLabel(deg: number): string {
  const norm = ((deg % 360) + 360) % 360;
  const idx = Math.round(norm / 45) % 8;
  return COMPASS_POINTS[idx];
}

function normalizeDisasterId(raw: unknown): WeatherDisasterId {
  if (
    raw === 'monsoon_flash_flood' ||
    raw === 'desert_sandstorm' ||
    raw === 'alpine_blizzard' ||
    raw === 'temperate_squall'
  ) {
    return raw;
  }
  return 'none';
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
  const dustStormPct =
    typeof raw.dustStormPct === 'number' && Number.isFinite(raw.dustStormPct)
      ? Math.max(0, Math.min(100, Math.round(raw.dustStormPct)))
      : 0;
  const disasterId = normalizeDisasterId(raw.disasterId);
  const disasterSeverityPct =
    typeof raw.disasterSeverityPct === 'number' && Number.isFinite(raw.disasterSeverityPct)
      ? Math.max(0, Math.min(100, Math.round(raw.disasterSeverityPct)))
      : disasterId === 'none'
      ? 0
      : 85;

  return {
    enabled:
      typeof raw.enabled === 'boolean' ? raw.enabled : DEFAULT_WEATHER_OVERLAY_CONFIG.enabled,
    windSpeedKmh,
    windDirectionDeg,
    rainIntensityPct,
    dustStormPct,
    disasterId,
    disasterSeverityPct,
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
  const dustNorm = cfg.enabled ? Math.max(0, Math.min(1, (cfg.dustStormPct ?? 0) / 100)) : 0;
  const disasterId = cfg.enabled ? normalizeDisasterId(cfg.disasterId) : 'none';

  const floodSurgeAdd = disasterId === 'monsoon_flash_flood' ? 14 : 0;
  const rainWetnessAdd = rainNorm * 52 + floodSurgeAdd;
  const effectiveMoisturePct = Math.round(
    Math.max(0, Math.min(100, clampedBase + rainWetnessAdd * (1 - clampedBase / 190)))
  );

  // Optimal firmness near 25-35% moisture & higher compaction; loose dry sand or wet saturated mud drops wheel grip
  const dryLoosePenalty =
    effectiveMoisturePct < 20
      ? ((20 - effectiveMoisturePct) / 20) * (0.06 + dustNorm * 0.14)
      : 0;
  const wetSaturationPenalty =
    effectiveMoisturePct > 35
      ? Math.pow((effectiveMoisturePct - 35) / 65, 1.15) * 0.42
      : 0;
  const softSoilPenalty =
    Math.max(0, (48 - clampedComp) / 48) * (0.04 + (effectiveMoisturePct / 100) * 0.11 + dustNorm * 0.08);
  const rainFilmPenalty = rainNorm * 0.09 + (disasterId === 'monsoon_flash_flood' ? 0.08 : 0);
  const sandDriftPenalty = dustNorm * 0.16 + (disasterId === 'alpine_blizzard' ? 0.12 : 0);

  const tractionMultiplier = Number(
    Math.max(
      0.36,
      Math.min(
        1.0,
        1.0 - dryLoosePenalty - wetSaturationPenalty - softSoilPenalty - rainFilmPenalty - sandDriftPenalty
      )
    ).toFixed(2)
  );
  const soilTractionPct = Math.round(tractionMultiplier * 100);
  const rollingDragFactor = Number(
    Math.max(
      1.0,
      Math.min(
        1.65,
        1.0 +
          Math.max(0, effectiveMoisturePct - 28) * 0.0045 +
          Math.max(0, 50 - clampedComp) * 0.0022 +
          dustNorm * 0.18 +
          (disasterId === 'monsoon_flash_flood' ? 0.14 : 0)
      )
    ).toFixed(2)
  );
  const wheelSlipPct = Math.round(
    Math.max(0, Math.min(68, (1 - tractionMultiplier) * 86 + (disasterId === 'monsoon_flash_flood' ? 6 : 0)))
  );

  const slipRiskLabel =
    soilTractionPct >= 86
      ? 'Optimal Grip'
      : soilTractionPct >= 72
      ? 'Damp Slip'
      : disasterId === 'desert_sandstorm' || (dustNorm >= 0.45 && effectiveMoisturePct < 30)
      ? 'Loose Sand Slip'
      : disasterId === 'alpine_blizzard'
      ? 'Blizzard Ice Slip'
      : soilTractionPct >= 56
      ? 'Slick Mud'
      : 'Hydroplane Slip';

  return {
    soilTractionPct,
    tractionMultiplier,
    effectiveMoisturePct,
    rollingDragFactor,
    wheelSlipPct,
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
  const disasterId = cfg.enabled ? normalizeDisasterId(cfg.disasterId) : 'none';
  const disasterName =
    disasterId !== 'none' ? WEATHER_DISASTER_SPECS[disasterId].name : 'Normal Weather';

  if (!cfg.enabled) {
    return {
      pathfindingEfficiencyPct: 100,
      speedMultiplier: 1.0,
      windDriftDegPerSec: 0,
      lateralSlipCm: 0,
      lidarRangeFactor: 1.0,
      wheelSlipPct: traction.wheelSlipPct,
      soilTractionPct: traction.soilTractionPct,
      tractionMultiplier: traction.tractionMultiplier,
      effectiveMoisturePct: traction.effectiveMoisturePct,
      rollingDragFactor: traction.rollingDragFactor,
      slipRiskLabel: traction.slipRiskLabel,
      conditionLabel: 'Overlay Off',
      rainLabel: 'Dry',
      particulateLabel: 'Clear Air',
      disasterId: 'none',
      disasterName: 'Overlay Off',
      compassLabel,
    };
  }

  const windNorm = Math.max(0, Math.min(1, cfg.windSpeedKmh / 45));
  const rainNorm = Math.max(0, Math.min(1, cfg.rainIntensityPct / 100));
  const dustNorm = Math.max(0, Math.min(1, (cfg.dustStormPct ?? 0) / 100));

  const speedMultiplier = Number(
    Math.max(
      0.35,
      Math.min(
        1.0,
        1.0 - windNorm * 0.22 - rainNorm * 0.34 - dustNorm * 0.26 - windNorm * rainNorm * 0.06
      )
    ).toFixed(2)
  );

  // Heavy rain AND airborne sandstorm/blizzard particulate scatter ToF/LiDAR pulses
  const lidarRangeFactor = Number(
    Math.max(0.4, Math.min(1.0, 1.0 - rainNorm * 0.38 - dustNorm * 0.44 - windNorm * 0.05)).toFixed(2)
  );

  const windDriftDegPerSec = Number(
    (windNorm * 7.5 + windNorm * (rainNorm * 2.8 + dustNorm * 3.4)).toFixed(2)
  );
  const lateralSlipCm = Number(
    (
      rainNorm * 8.5 +
      dustNorm * 7.2 +
      windNorm * 2.8 +
      (1 - traction.tractionMultiplier) * 9.5
    ).toFixed(1)
  );

  const pathfindingEfficiencyPct = Math.round(
    Math.max(
      32,
      Math.min(100, 100 - windNorm * 20 - rainNorm * 30 - dustNorm * 28 - windNorm * rainNorm * 6)
    )
  );

  const rainLabel =
    cfg.rainIntensityPct <= 5
      ? 'Dry'
      : cfg.rainIntensityPct <= 30
      ? 'Light Drizzle'
      : cfg.rainIntensityPct <= 65
      ? 'Steady Rain'
      : 'Heavy Squall';

  const dustPct = Math.round(dustNorm * 100);
  const particulateLabel =
    dustPct <= 10
      ? 'Clear Air'
      : dustPct <= 40
      ? 'Light Haze'
      : dustPct <= 70
      ? 'Dense Grit'
      : 'Whiteout / Haboob';

  let conditionLabel = 'Clear Calm';
  if (disasterId !== 'none') {
    conditionLabel = WEATHER_DISASTER_SPECS[disasterId].shortLabel;
  } else if (dustPct >= 60 && cfg.windSpeedKmh >= 30) {
    conditionLabel = 'Sandstorm Wall';
  } else if (cfg.rainIntensityPct >= 65 && cfg.windSpeedKmh >= 28) {
    conditionLabel = 'Storm Squall';
  } else if (cfg.rainIntensityPct >= 55) {
    conditionLabel = 'Rain Slick';
  } else if (cfg.windSpeedKmh >= 26) {
    conditionLabel = 'High Crosswind';
  } else if (cfg.rainIntensityPct > 10 || cfg.windSpeedKmh > 14 || dustPct > 15) {
    conditionLabel = 'Moderate Drift';
  }

  return {
    pathfindingEfficiencyPct,
    speedMultiplier,
    windDriftDegPerSec,
    lateralSlipCm,
    lidarRangeFactor,
    wheelSlipPct: traction.wheelSlipPct,
    soilTractionPct: traction.soilTractionPct,
    tractionMultiplier: traction.tractionMultiplier,
    effectiveMoisturePct: traction.effectiveMoisturePct,
    rollingDragFactor: traction.rollingDragFactor,
    slipRiskLabel: traction.slipRiskLabel,
    conditionLabel,
    rainLabel,
    particulateLabel,
    disasterId,
    disasterName,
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
