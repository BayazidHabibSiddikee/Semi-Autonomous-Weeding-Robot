import { EstateFieldId } from './worldLayout';

export type FarmStageNumber = 1 | 2 | 3 | 4 | 5;

export interface FarmStageSpec {
  stage: FarmStageNumber;
  title: string;
  subtitle: string;
  maxFleetBots: number;
  maxPlots: number;
  unlockedFieldIds: EstateFieldId[];
  unlockCostFc: number;
  requiredWeeds: number;
  requiredHarvests: number;
  requiredIntruders: number;
  completionBonusFc: number;
  features: string[];
}

export const FARM_STAGE_SPECS: FarmStageSpec[] = [
  {
    stage: 1,
    title: 'Stage 1 · Backyard Micro-Plot',
    subtitle: 'Single starter patch with manual & prototype rover weeding',
    maxFleetBots: 1,
    maxPlots: 1,
    unlockedFieldIds: ['north'],
    unlockCostFc: 0,
    requiredWeeds: 0,
    requiredHarvests: 0,
    requiredIntruders: 0,
    completionBonusFc: 0,
    features: ['Starter 1-plot tomato bed', '1 custom rover slot', 'Basic market sales'],
  },
  {
    stage: 2,
    title: 'Stage 2 · Homestead Twin Plots',
    subtitle: 'Dual plots, solar charging dock, and articulated tool arms',
    maxFleetBots: 2,
    maxPlots: 2,
    unlockedFieldIds: ['north', 'east'],
    unlockCostFc: 180,
    requiredWeeds: 12,
    requiredHarvests: 3,
    requiredIntruders: 0,
    completionBonusFc: 140,
    features: ['Solar charging pad active', '2 rover deployment slots', 'Mud & slope traction physics'],
  },
  {
    stage: 3,
    title: 'Stage 3 · Valley Cooperative Farm',
    subtitle: '4 crop sectors, neighbor border defense, and LoRa radio telemetry',
    maxFleetBots: 4,
    maxPlots: 4,
    unlockedFieldIds: ['north', 'east', 'south', 'west'],
    unlockCostFc: 420,
    requiredWeeds: 35,
    requiredHarvests: 10,
    requiredIntruders: 0,
    completionBonusFc: 280,
    features: ['Neighbor border crop defense', '4 rover cooperative slots', '915 MHz LoRa link telemetry'],
  },
  {
    stage: 4,
    title: 'Stage 4 · Commercial Automated Estate',
    subtitle: '8 sectors, aquaculture perimeter feeders, and multi-bot scheduling',
    maxFleetBots: 8,
    maxPlots: 8,
    unlockedFieldIds: [
      'north',
      'northeast',
      'east',
      'southeast',
      'south',
      'southwest',
      'west',
      'northwest',
    ],
    unlockCostFc: 920,
    requiredWeeds: 75,
    requiredHarvests: 24,
    requiredIntruders: 2,
    completionBonusFc: 520,
    features: ['8 sectors + pond perimeter', '8 coordinated autonomous bots', 'Bulk supply contracts'],
  },
  {
    stage: 5,
    title: 'Stage 5 · Industrial Robotics Campus',
    subtitle: 'Full 12-sector campus with 12-bot swarm & surveillance network',
    maxFleetBots: 12,
    maxPlots: 12,
    unlockedFieldIds: [
      'north',
      'northeast',
      'east',
      'southeast',
      'south',
      'southwest',
      'west',
      'northwest',
      'far_north',
      'far_east',
      'far_south',
      'far_west',
    ],
    unlockCostFc: 1850,
    requiredWeeds: 140,
    requiredHarvests: 45,
    requiredIntruders: 5,
    completionBonusFc: 1100,
    features: ['All 12 sectors unlocked', '12-bot full autonomous swarm', 'Gateway resilience & full campus'],
  },
];

export function getFarmStageSpec(stage: number): FarmStageSpec {
  const clamped = Math.max(1, Math.min(5, Math.round(stage))) as FarmStageNumber;
  return FARM_STAGE_SPECS[clamped - 1];
}

export function getNextFarmStageSpec(stage: number): FarmStageSpec | null {
  if (stage >= 5) return null;
  return getFarmStageSpec(stage + 1);
}

export type AgriRegionId = 'temperate' | 'himalayan' | 'tropical' | 'arid';
export type AgriSeasonId = 'spring' | 'summer' | 'monsoon' | 'winter';
export type EnvironmentalHazardId = 'normal' | 'drought' | 'flood' | 'heatwave' | 'frost';

export interface BiomeVisualPalette {
  skyTintHex: number;
  fogTintHex: number;
  meadowTintHex: number;
  plainTintHex: number;
  soilTintHex: number;
  ridgeTintHex: number;
  sunColorHex: number;
  sunIntensityScale: number;
}

export interface RegionalEnvironmentSpec {
  id: AgriRegionId;
  name: string;
  climateTag: string;
  establishCostFc: number;
  elevationM: number;
  slopeDeg: number;
  baseTempC: number;
  baseRainfallMmHr: number;
  baseHumidityPct: number;
  soilType: string;
  soilPh: number;
  baseMoisturePct: number;
  solarPeakFactor: number;
  recommendedCrops: string[];
  engineeringSummary: string;
  biomeVisuals: BiomeVisualPalette;
}

export const AGRICULTURAL_REGIONS: Record<AgriRegionId, RegionalEnvironmentSpec> = {
  temperate: {
    id: 'temperate',
    name: 'Temperate Valley',
    climateTag: 'Mild Loam Valley',
    establishCostFc: 0,
    elevationM: 220,
    slopeDeg: 4,
    baseTempC: 19,
    baseRainfallMmHr: 4,
    baseHumidityPct: 58,
    soilType: 'Silty Loam',
    soilPh: 6.5,
    baseMoisturePct: 44,
    solarPeakFactor: 1.0,
    recommendedCrops: ['tomato', 'corn', 'wheat', 'potato'],
    engineeringSummary: 'Balanced loam traction, mild temperature, baseline LiDAR & battery response.',
    biomeVisuals: {
      skyTintHex: 0xcbe3ef,
      fogTintHex: 0xd4e7f0,
      meadowTintHex: 0x739c36,
      plainTintHex: 0xffffff,
      soilTintHex: 0x7a5c43,
      ridgeTintHex: 0x674b35,
      sunColorHex: 0xfff7e6,
      sunIntensityScale: 1.0,
    },
  },
  himalayan: {
    id: 'himalayan',
    name: 'Himalayan Highlands',
    climateTag: 'Alpine Terraced Slope',
    establishCostFc: 120,
    elevationM: 1850,
    slopeDeg: 16,
    baseTempC: 6,
    baseRainfallMmHr: 6,
    baseHumidityPct: 52,
    soilType: 'Rocky Terrace Silt',
    soilPh: 5.9,
    baseMoisturePct: 38,
    solarPeakFactor: 1.18,
    recommendedCrops: ['potato', 'mustard', 'cabbage', 'wheat'],
    engineeringSummary: 'Steep 16° terraces spike axle torque demand; cold reduces Li-ion discharge capacity (~20%).',
    biomeVisuals: {
      skyTintHex: 0xb7d2ea,
      fogTintHex: 0xcbdde9,
      meadowTintHex: 0x647a68,
      plainTintHex: 0xcbd6cf,
      soilTintHex: 0x6c655c,
      ridgeTintHex: 0x59534b,
      sunColorHex: 0xf4f8ff,
      sunIntensityScale: 1.06,
    },
  },
  tropical: {
    id: 'tropical',
    name: 'Tropical Monsoon',
    climateTag: 'Humid Monsoon Delta',
    establishCostFc: 140,
    elevationM: 38,
    slopeDeg: 3,
    baseTempC: 31,
    baseRainfallMmHr: 22,
    baseHumidityPct: 86,
    soilType: 'Alluvial Clay',
    soilPh: 5.6,
    baseMoisturePct: 74,
    solarPeakFactor: 0.78,
    recommendedCrops: ['rice', 'chili', 'banana', 'tomato'],
    engineeringSummary: 'Slick clay cuts wheel traction; humidity/rain blurs OpenCV & LiDAR range; weeds surge.',
    biomeVisuals: {
      skyTintHex: 0xb8d4cb,
      fogTintHex: 0xc2d9d1,
      meadowTintHex: 0x457d36,
      plainTintHex: 0xd3e8ce,
      soilTintHex: 0x5a4738,
      ridgeTintHex: 0x49392c,
      sunColorHex: 0xfef4dc,
      sunIntensityScale: 0.9,
    },
  },
  arid: {
    id: 'arid',
    name: 'Arid & Desert Basin',
    climateTag: 'High-Solar Desert Basin',
    establishCostFc: 160,
    elevationM: 540,
    slopeDeg: 7,
    baseTempC: 39,
    baseRainfallMmHr: 0,
    baseHumidityPct: 18,
    soilType: 'Sandy Alkaline',
    soilPh: 7.9,
    baseMoisturePct: 16,
    solarPeakFactor: 1.38,
    recommendedCrops: ['wheat', 'corn', 'chili'],
    engineeringSummary: 'High solar generation (+38%), sand slip, heavy irrigation demand, and compute thermal stress.',
    biomeVisuals: {
      skyTintHex: 0xebd9bc,
      fogTintHex: 0xeee0c7,
      meadowTintHex: 0xc4a46d,
      plainTintHex: 0xe6d2ad,
      soilTintHex: 0xb48f60,
      ridgeTintHex: 0x9c7a4e,
      sunColorHex: 0xffe4b3,
      sunIntensityScale: 1.18,
    },
  },
};

export interface BiomeAdjustmentModifiers {
  tempOffsetC: number;
  phOffset: number;
  elevationOffsetM: number;
  rainfallOffsetMmHr: number;
  irrigationBoostPct: number;
}

export const DEFAULT_BIOME_MODIFIERS: BiomeAdjustmentModifiers = {
  tempOffsetC: 0,
  phOffset: 0,
  elevationOffsetM: 0,
  rainfallOffsetMmHr: 0,
  irrigationBoostPct: 0,
};

export interface BiomeTuningPreset {
  id: string;
  label: string;
  summary: string;
  modifiers: BiomeAdjustmentModifiers;
}

export const BIOME_TUNING_PRESETS: BiomeTuningPreset[] = [
  {
    id: 'baseline',
    label: 'Regional Baseline',
    summary: 'Unmodified climate, native soil pH, and natural seasonal rainfall.',
    modifiers: { ...DEFAULT_BIOME_MODIFIERS },
  },
  {
    id: 'drip_buffered',
    label: 'Drip & pH Buffer',
    summary: 'Precision drip moisture (+16% soil moisture) with balanced loam conditioning.',
    modifiers: {
      tempOffsetC: -1,
      phOffset: 0.3,
      elevationOffsetM: 0,
      rainfallOffsetMmHr: 5,
      irrigationBoostPct: 16,
    },
  },
  {
    id: 'thermal_shelter',
    label: 'Microclimate Shelter',
    summary: 'Moderates thermal spikes (-4°C) and stabilizes root-zone humidity.',
    modifiers: {
      tempOffsetC: -4,
      phOffset: 0.2,
      elevationOffsetM: 0,
      rainfallOffsetMmHr: 3,
      irrigationBoostPct: 10,
    },
  },
  {
    id: 'drain_mineral',
    label: 'Drainage & Lime Trench',
    summary: 'Drains excess monsoon water (-10 mm/h) and lifts acidic soil pH (+0.6) for high traction.',
    modifiers: {
      tempOffsetC: 0,
      phOffset: 0.6,
      elevationOffsetM: 0,
      rainfallOffsetMmHr: -10,
      irrigationBoostPct: 0,
    },
  },
];

export interface EffectiveEnvironmentPhysics {
  region: RegionalEnvironmentSpec;
  season: AgriSeasonId;
  hazard: EnvironmentalHazardId;
  modifiers: BiomeAdjustmentModifiers;
  temperatureC: number;
  humidityPct: number;
  rainfallMmHr: number;
  soilMoisturePct: number;
  soilPh: number;
  elevationM: number;
  elevationAirDensityPct: number;
  slopeDeg: number;
  tractionMultiplier: number;
  torqueDemandMultiplier: number;
  batteryEfficiencyFactor: number;
  batteryVoltageSagV: number;
  solarYieldFactor: number;
  sensorClarityFactor: number;
  irrigationDemandFactor: number;
  cropGrowthFactor: number;
  weedGrowthFactor: number;
  thermalDeratingRisk: 'Nominal' | 'Elevated' | 'Critical';
  modelBasisNote: string;
}

const SEASON_TEMP_DELTA: Record<AgriSeasonId, number> = {
  spring: 0,
  summer: 7,
  monsoon: 3,
  winter: -10,
};

const SEASON_RAIN_MULT: Record<AgriSeasonId, number> = {
  spring: 1.0,
  summer: 0.55,
  monsoon: 2.35,
  winter: 0.7,
};

export function computeEffectiveEnvironment(
  regionId: AgriRegionId,
  season: AgriSeasonId,
  hazard: EnvironmentalHazardId,
  modifiers: Partial<BiomeAdjustmentModifiers> = {}
): EffectiveEnvironmentPhysics {
  const region = AGRICULTURAL_REGIONS[regionId];
  const appliedMods: BiomeAdjustmentModifiers = {
    tempOffsetC: Math.max(-15, Math.min(15, Number(modifiers.tempOffsetC ?? 0))),
    phOffset: Math.max(-2, Math.min(2, Number(modifiers.phOffset ?? 0))),
    elevationOffsetM: Math.max(-600, Math.min(1200, Number(modifiers.elevationOffsetM ?? 0))),
    rainfallOffsetMmHr: Math.max(-35, Math.min(35, Number(modifiers.rainfallOffsetMmHr ?? 0))),
    irrigationBoostPct: Math.max(-30, Math.min(40, Number(modifiers.irrigationBoostPct ?? 0))),
  };

  let temp = region.baseTempC + SEASON_TEMP_DELTA[season] + appliedMods.tempOffsetC;
  let rain = Math.max(0, region.baseRainfallMmHr * SEASON_RAIN_MULT[season] + appliedMods.rainfallOffsetMmHr);
  let humidity = region.baseHumidityPct + (season === 'monsoon' ? 14 : season === 'summer' ? -10 : 0);

  if (hazard === 'drought') {
    rain = Math.max(0, appliedMods.rainfallOffsetMmHr);
    humidity -= 22;
    temp += 5;
  } else if (hazard === 'flood') {
    rain = Math.max(18, rain * 2.1 + 16);
    humidity = Math.min(98, humidity + 18);
  } else if (hazard === 'heatwave') {
    temp += 10;
    humidity -= 14;
  } else if (hazard === 'frost') {
    temp -= 12;
  }

  temp = Math.max(-18, Math.min(52, temp));
  rain = Math.max(0, Math.min(60, rain));
  const soilPh = Number(Math.max(4.2, Math.min(9.0, region.soilPh + appliedMods.phOffset)).toFixed(1));
  const elevationM = Math.max(0, Math.min(4200, Math.round(region.elevationM + appliedMods.elevationOffsetM)));

  humidity = Math.max(10, Math.min(99, Math.round(humidity + appliedMods.rainfallOffsetMmHr * 0.45)));
  const soilMoisturePct = Math.round(
    Math.max(
      8,
      Math.min(
        98,
        region.baseMoisturePct +
          rain * 1.15 +
          appliedMods.irrigationBoostPct -
          Math.max(0, temp - 25) * 0.85
      )
    )
  );

  // Rolling/slip traction drops in loose dry sand (<20% moisture) or saturated mud (>70% moisture)
  const moisturePenalty =
    soilMoisturePct > 70
      ? (soilMoisturePct - 70) * 0.011
      : soilMoisturePct < 20
      ? (20 - soilMoisturePct) * 0.01
      : 0;
  const slopePenalty = Math.min(0.24, region.slopeDeg * 0.011);
  const tractionMultiplier = Number(
    Math.max(0.42, Math.min(1.0, 1.0 - moisturePenalty - slopePenalty)).toFixed(2)
  );

  // Sin(slope) grade resistance scales drivetrain torque needed
  const torqueDemandMultiplier = Number(
    (1 + Math.sin((region.slopeDeg * Math.PI) / 180) * 2.1 + (soilMoisturePct > 72 ? 0.22 : 0)).toFixed(2)
  );

  // Li-ion cold-temperature internal resistance curve (<12°C reduces usable Wh) + extreme heat derate
  const coldPenalty = temp < 12 ? Math.min(0.32, (12 - temp) * 0.016) : 0;
  const heatPenalty = temp > 38 ? Math.min(0.18, (temp - 38) * 0.018) : 0;
  const batteryEfficiencyFactor = Number(Math.max(0.55, 1.0 - coldPenalty - heatPenalty).toFixed(2));

  // Solar irradiance scales with cloud/rain attenuation and regional peak factor
  const rainCloudAtten = Math.min(0.65, rain * 0.015);
  const solarYieldFactor = Number(
    Math.max(0.25, region.solarPeakFactor * (1 - rainCloudAtten)).toFixed(2)
  );

  // Optical & LiDAR atmospheric clarity drops in heavy rain / fog humidity
  const sensorClarityFactor = Number(
    Math.max(0.52, 1.0 - Math.min(0.38, rain * 0.009) - Math.max(0, humidity - 82) * 0.005).toFixed(2)
  );

  const irrigationDemandFactor = Number(
    Math.max(0.2, 1.0 + Math.max(0, temp - 20) * 0.032 - rain * 0.028).toFixed(2)
  );

  const thermalStress = temp < 4 || temp > 38 ? 0.35 : 0;
  const moistureStress = soilMoisturePct < 18 || soilMoisturePct > 86 ? 0.3 : 0;
  const cropGrowthFactor = Number(Math.max(0.35, 1.08 - thermalStress - moistureStress).toFixed(2));
  const weedGrowthFactor = Number(
    Math.max(0.45, 0.85 + rain * 0.018 + (temp > 20 && temp < 34 ? 0.25 : 0)).toFixed(2)
  );

  const thermalDeratingRisk: 'Nominal' | 'Elevated' | 'Critical' =
    temp >= 43 ? 'Critical' : temp >= 36 || temp <= 0 ? 'Elevated' : 'Nominal';

  // Barometric air density drop at high altitude slightly cools motors less via convection above 1,500m
  const elevationAirDensityPct = Math.round(
    Math.max(62, Math.min(104, 100 * Math.exp(-elevationM / 8400)))
  );
  const batteryVoltageSagV = Number(((1 - batteryEfficiencyFactor) * 1.45).toFixed(2));

  return {
    region,
    season,
    hazard,
    modifiers: appliedMods,
    temperatureC: Math.round(temp),
    humidityPct: humidity,
    rainfallMmHr: Math.round(rain),
    soilMoisturePct,
    soilPh,
    elevationM,
    elevationAirDensityPct,
    slopeDeg: region.slopeDeg,
    tractionMultiplier,
    torqueDemandMultiplier,
    batteryEfficiencyFactor,
    batteryVoltageSagV,
    solarYieldFactor,
    sensorClarityFactor,
    irrigationDemandFactor,
    cropGrowthFactor,
    weedGrowthFactor,
    thermalDeratingRisk,
    modelBasisNote:
      'Calibrated engineering curves (grade sin-resistance, Li-ion temperature sag, barometric cooling, rain attenuation) combined with multi-factor crop suitability.',
  };
}

export interface CropAgronomyProfile {
  cropId: string;
  label: string;
  optTempMinC: number;
  optTempMaxC: number;
  optRainMinMmHr: number;
  optRainMaxMmHr: number;
  optPhMin: number;
  optPhMax: number;
  maxElevationM: number;
  isFieldCrop: boolean;
  idealRegions: AgriRegionId[];
}

export const CROP_AGRONOMY_PROFILES: Record<string, CropAgronomyProfile> = {
  tomato: {
    cropId: 'tomato',
    label: 'Tomato',
    optTempMinC: 17,
    optTempMaxC: 29,
    optRainMinMmHr: 2,
    optRainMaxMmHr: 12,
    optPhMin: 6.0,
    optPhMax: 6.9,
    maxElevationM: 1350,
    isFieldCrop: true,
    idealRegions: ['temperate'],
  },
  chili: {
    cropId: 'chili',
    label: 'Chili Pepper',
    optTempMinC: 22,
    optTempMaxC: 37,
    optRainMinMmHr: 2,
    optRainMaxMmHr: 20,
    optPhMin: 5.5,
    optPhMax: 7.4,
    maxElevationM: 1100,
    isFieldCrop: true,
    idealRegions: ['tropical', 'arid'],
  },
  flower: {
    cropId: 'flower',
    label: 'Marigold',
    optTempMinC: 15,
    optTempMaxC: 31,
    optRainMinMmHr: 1,
    optRainMaxMmHr: 14,
    optPhMin: 5.8,
    optPhMax: 7.5,
    maxElevationM: 1650,
    isFieldCrop: true,
    idealRegions: ['temperate', 'himalayan'],
  },
  eggplant: {
    cropId: 'eggplant',
    label: 'Eggplant / Brinjal',
    optTempMinC: 21,
    optTempMaxC: 34,
    optRainMinMmHr: 4,
    optRainMaxMmHr: 26,
    optPhMin: 5.4,
    optPhMax: 6.8,
    maxElevationM: 950,
    isFieldCrop: true,
    idealRegions: ['tropical', 'temperate'],
  },
  cabbage: {
    cropId: 'cabbage',
    label: 'Cabbage',
    optTempMinC: 4,
    optTempMaxC: 22,
    optRainMinMmHr: 3,
    optRainMaxMmHr: 14,
    optPhMin: 5.8,
    optPhMax: 7.1,
    maxElevationM: 2500,
    isFieldCrop: true,
    idealRegions: ['himalayan', 'temperate'],
  },
  corn: {
    cropId: 'corn',
    label: 'Sweet Corn',
    optTempMinC: 18,
    optTempMaxC: 36,
    optRainMinMmHr: 1,
    optRainMaxMmHr: 16,
    optPhMin: 5.8,
    optPhMax: 7.8,
    maxElevationM: 1500,
    isFieldCrop: true,
    idealRegions: ['temperate', 'arid'],
  },
  strawberry: {
    cropId: 'strawberry',
    label: 'Strawberry',
    optTempMinC: 10,
    optTempMaxC: 24,
    optRainMinMmHr: 3,
    optRainMaxMmHr: 12,
    optPhMin: 5.5,
    optPhMax: 6.6,
    maxElevationM: 2100,
    isFieldCrop: true,
    idealRegions: ['temperate', 'himalayan'],
  },
  lettuce: {
    cropId: 'lettuce',
    label: 'Crisp Lettuce',
    optTempMinC: 7,
    optTempMaxC: 21,
    optRainMinMmHr: 3,
    optRainMaxMmHr: 14,
    optPhMin: 5.8,
    optPhMax: 6.9,
    maxElevationM: 2400,
    isFieldCrop: true,
    idealRegions: ['himalayan', 'temperate'],
  },
  rice: {
    cropId: 'rice',
    label: 'Paddy Rice',
    optTempMinC: 22,
    optTempMaxC: 36,
    optRainMinMmHr: 12,
    optRainMaxMmHr: 42,
    optPhMin: 5.2,
    optPhMax: 6.6,
    maxElevationM: 900,
    isFieldCrop: false,
    idealRegions: ['tropical'],
  },
  wheat: {
    cropId: 'wheat',
    label: 'Winter Wheat',
    optTempMinC: 5,
    optTempMaxC: 34,
    optRainMinMmHr: 0,
    optRainMaxMmHr: 10,
    optPhMin: 6.0,
    optPhMax: 8.1,
    maxElevationM: 2400,
    isFieldCrop: false,
    idealRegions: ['temperate', 'himalayan', 'arid'],
  },
  potato: {
    cropId: 'potato',
    label: 'Highland Potato',
    optTempMinC: 3,
    optTempMaxC: 22,
    optRainMinMmHr: 2,
    optRainMaxMmHr: 14,
    optPhMin: 5.2,
    optPhMax: 6.5,
    maxElevationM: 2900,
    isFieldCrop: false,
    idealRegions: ['himalayan', 'temperate'],
  },
};

export type CropSuitabilityTier = 'Optimal' | 'Suitable' | 'Marginal' | 'Unsuitable';

export interface CropSuitabilityEvaluation {
  cropId: string;
  label: string;
  scorePct: number;
  tier: CropSuitabilityTier;
  tempScorePct: number;
  rainfallScorePct: number;
  phScorePct: number;
  elevationScorePct: number;
  yieldMultiplier: number;
  growthRateMultiplier: number;
  limitingFactor: 'Temperature' | 'Rainfall' | 'Soil pH' | 'Elevation' | 'None';
  advisory: string;
  isFieldCrop: boolean;
}

function scoreRangeMatch(value: number, optMin: number, optMax: number, falloffRate: number): number {
  if (value >= optMin && value <= optMax) return 100;
  const dist = value < optMin ? optMin - value : value - optMax;
  return Math.max(8, Math.round(100 - dist * falloffRate));
}

export function evaluateCropSuitability(
  cropId: string,
  env: EffectiveEnvironmentPhysics
): CropSuitabilityEvaluation {
  const profile = CROP_AGRONOMY_PROFILES[cropId] ?? CROP_AGRONOMY_PROFILES.tomato;
  const tempScorePct = scoreRangeMatch(env.temperatureC, profile.optTempMinC, profile.optTempMaxC, 5.2);
  const rainfallScorePct = scoreRangeMatch(env.rainfallMmHr, profile.optRainMinMmHr, profile.optRainMaxMmHr, 3.8);
  const phScorePct = scoreRangeMatch(env.soilPh, profile.optPhMin, profile.optPhMax, 42);
  const elevationScorePct =
    env.elevationM <= profile.maxElevationM
      ? 100
      : Math.max(15, Math.round(100 - (env.elevationM - profile.maxElevationM) * 0.085));

  const weighted =
    tempScorePct * 0.34 +
    rainfallScorePct * 0.24 +
    phScorePct * 0.26 +
    elevationScorePct * 0.16;
  const scorePct = Math.max(10, Math.min(100, Math.round(weighted)));

  const tier: CropSuitabilityTier =
    scorePct >= 82
      ? 'Optimal'
      : scorePct >= 64
      ? 'Suitable'
      : scorePct >= 44
      ? 'Marginal'
      : 'Unsuitable';

  const yieldMultiplier = Number((0.4 + (scorePct / 100) * 0.92).toFixed(2));
  const growthRateMultiplier = Number(
    Math.max(0.35, Math.min(1.3, (scorePct / 100) * env.cropGrowthFactor * 1.05)).toFixed(2)
  );

  const factors: Array<{ key: CropSuitabilityEvaluation['limitingFactor']; score: number; msg: string }> = [
    {
      key: 'Temperature',
      score: tempScorePct,
      msg: `${env.temperatureC}°C is outside optimal ${profile.optTempMinC}–${profile.optTempMaxC}°C band`,
    },
    {
      key: 'Rainfall',
      score: rainfallScorePct,
      msg: `${env.rainfallMmHr} mm/hr rainfall diverges from ${profile.optRainMinMmHr}–${profile.optRainMaxMmHr} mm/hr target`,
    },
    {
      key: 'Soil pH',
      score: phScorePct,
      msg: `Soil pH ${env.soilPh.toFixed(1)} sits outside optimal pH ${profile.optPhMin.toFixed(1)}–${profile.optPhMax.toFixed(1)}`,
    },
    {
      key: 'Elevation',
      score: elevationScorePct,
      msg: `Elevation ${env.elevationM} m exceeds ${profile.maxElevationM} m frost/pressure envelope`,
    },
  ];
  factors.sort((a, b) => a.score - b.score);
  const weakest = factors[0];
  const limitingFactor = weakest.score < 85 ? weakest.key : 'None';
  const advisory =
    limitingFactor === 'None'
      ? `Well matched to ${env.region.name} (${env.soilPh.toFixed(1)} pH, ${env.temperatureC}°C, ${env.elevationM}m).`
      : weakest.msg;

  return {
    cropId: profile.cropId,
    label: profile.label,
    scorePct,
    tier,
    tempScorePct,
    rainfallScorePct,
    phScorePct,
    elevationScorePct,
    yieldMultiplier,
    growthRateMultiplier,
    limitingFactor,
    advisory,
    isFieldCrop: profile.isFieldCrop,
  };
}

export function compareAllRegions(
  season: AgriSeasonId,
  hazard: EnvironmentalHazardId
): Array<{
  env: EffectiveEnvironmentPhysics;
  avgFieldSuitabilityPct: number;
  topCropLabel: string;
}> {
  const fieldCropIds = Object.values(CROP_AGRONOMY_PROFILES)
    .filter((p) => p.isFieldCrop)
    .map((p) => p.cropId);

  return (Object.keys(AGRICULTURAL_REGIONS) as AgriRegionId[]).map((regionId) => {
    const env = computeEffectiveEnvironment(regionId, season, hazard);
    const evals = fieldCropIds.map((cid) => evaluateCropSuitability(cid, env));
    const avg = Math.round(evals.reduce((sum, e) => sum + e.scorePct, 0) / Math.max(1, evals.length));
    const best = [...evals].sort((a, b) => b.scorePct - a.scorePct)[0];
    return {
      env,
      avgFieldSuitabilityPct: avg,
      topCropLabel: best ? `${best.label} (${best.scorePct}%)` : 'Tomato',
    };
  });
}

export interface MarketCropQuote {
  cropId: string;
  label: string;
  basePriceFc: number;
  demandMultiplier: number;
  unitLabel: string;
}

export const CROP_MARKET_QUOTES: MarketCropQuote[] = [
  { cropId: 'tomato', label: 'Heirloom Tomatoes', basePriceFc: 28, demandMultiplier: 1.05, unitLabel: 'crate' },
  { cropId: 'corn', label: 'Sweet Corn', basePriceFc: 24, demandMultiplier: 1.0, unitLabel: 'crate' },
  { cropId: 'rice', label: 'Paddy Rice', basePriceFc: 32, demandMultiplier: 1.12, unitLabel: 'sack' },
  { cropId: 'wheat', label: 'Winter Wheat', basePriceFc: 22, demandMultiplier: 0.95, unitLabel: 'sack' },
  { cropId: 'chili', label: 'Red Chili Peppers', basePriceFc: 36, demandMultiplier: 1.2, unitLabel: 'crate' },
  { cropId: 'potato', label: 'Highland Potatoes', basePriceFc: 26, demandMultiplier: 1.08, unitLabel: 'sack' },
];

export interface FarmContractSpec {
  id: string;
  minStage: FarmStageNumber;
  title: string;
  description: string;
  metric: 'weedsCleared' | 'cropsHarvested' | 'intrudersDeterred';
  targetValue: number;
  rewardFc: number;
}

export const FARM_CONTRACTS: FarmContractSpec[] = [
  {
    id: 'contract_first_clean_row',
    minStage: 1,
    title: 'Starter Plot Weed Sweep',
    description: 'Clear 12 weeds in your Backyard Starter Plot to earn a clean-field bonus.',
    metric: 'weedsCleared',
    targetValue: 12,
    rewardFc: 110,
  },
  {
    id: 'contract_first_harvest_crate',
    minStage: 1,
    title: 'First Market Harvest',
    description: 'Harvest and sell 3 crop crates at the Farm Market.',
    metric: 'cropsHarvested',
    targetValue: 3,
    rewardFc: 135,
  },
  {
    id: 'contract_homestead_expansion',
    minStage: 2,
    title: 'Homestead Precision Quota',
    description: 'Eliminate 35 weeds across your Homestead Twin Plots.',
    metric: 'weedsCleared',
    targetValue: 35,
    rewardFc: 220,
  },
  {
    id: 'contract_border_guard',
    minStage: 3,
    title: 'Perimeter Snatch Deterrence',
    description: 'Detect and deter 2 neighboring crop snatchers before loss.',
    metric: 'intrudersDeterred',
    targetValue: 2,
    rewardFc: 260,
  },
  {
    id: 'contract_commercial_supply',
    minStage: 4,
    title: 'Regional Co-op Supply',
    description: 'Deliver 24 harvested crop crates across all estate zones.',
    metric: 'cropsHarvested',
    targetValue: 24,
    rewardFc: 480,
  },
];
