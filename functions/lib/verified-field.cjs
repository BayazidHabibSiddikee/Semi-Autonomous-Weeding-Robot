"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/game/verifiedField.ts
var verifiedField_exports = {};
__export(verifiedField_exports, {
  VERIFIED_FIELD_MAX_TICKS: () => VERIFIED_FIELD_MAX_TICKS,
  VERIFIED_FIELD_PARTS: () => VERIFIED_FIELD_PARTS,
  VERIFIED_FIELD_STEP_MS: () => VERIFIED_FIELD_STEP_MS,
  VERIFIED_FIELD_VERSION: () => VERIFIED_FIELD_VERSION,
  VerifiedField: () => VerifiedField,
  loadMechaCore: () => loadMechaCore,
  replayVerifiedField: () => replayVerifiedField,
  validFieldInput: () => validFieldInput,
  validateFieldTrace: () => validateFieldTrace,
  validateVerifiedRobot: () => validateVerifiedRobot
});
module.exports = __toCommonJS(verifiedField_exports);

// src/game/fieldGeometry.ts
var FIELD_ROW_Z = [-0.84, -0.28, 0.28, 0.84];

// src/game/fieldHarvestAssessment.ts
var FIELD_HARVEST_REQUIREMENTS = {
  minimumWeedClearFraction: 0.5,
  minimumSafeCropFraction: 0.8
};
function assessFieldHarvest(weeds, crops) {
  const clearedWeeds = weeds.filter((weed) => weed.eliminated).length;
  const safeCrops = crops.filter((crop) => !crop.damaged).length;
  const requiredWeeds = Math.max(1, Math.ceil(weeds.length * FIELD_HARVEST_REQUIREMENTS.minimumWeedClearFraction));
  const requiredSafeCrops = Math.max(1, Math.ceil(crops.length * FIELD_HARVEST_REQUIREMENTS.minimumSafeCropFraction));
  const hasField = weeds.length > 0 && crops.length > 0;
  return {
    eligible: hasField && clearedWeeds >= requiredWeeds && safeCrops >= requiredSafeCrops,
    clearedWeeds,
    requiredWeeds,
    safeCrops,
    requiredSafeCrops,
    totalCrops: crops.length,
    hasField
  };
}

// functions/farmBudget.mjs
var FARM_BUDGET_RATES = Object.freeze({
  bangladesh: { labor: 1, water: 1, energy: 1, lease: 24, propertyTax: 6, salesTax: 0.04 },
  india: { labor: 1.5, water: 1.2, energy: 1.5, lease: 30, propertyTax: 8, salesTax: 0.05 },
  nepal: { labor: 1.2, water: 1.1, energy: 1.3, lease: 22, propertyTax: 7, salesTax: 0.045 },
  united_states: { labor: 4, water: 2, energy: 3, lease: 110, propertyTax: 65, salesTax: 0.09 },
  united_kingdom: { labor: 3.5, water: 1.5, energy: 3, lease: 100, propertyTax: 58, salesTax: 0.08 }
});

// functions/cropCatalog.json
var cropCatalog_default = [
  { id: "tomato", label: "Heirloom Tomatoes", minStage: 1, base: 28, demand: 1.05 },
  { id: "chili", label: "Red Chili Peppers", minStage: 2, base: 36, demand: 1.2 },
  { id: "flower", label: "Marigold Flowers", minStage: 2, base: 24, demand: 1 },
  { id: "eggplant", label: "Eggplant / Brinjal", minStage: 3, base: 30, demand: 1.08 },
  { id: "cabbage", label: "Cabbage", minStage: 3, base: 26, demand: 1.02 },
  { id: "corn", label: "Sweet Corn", minStage: 4, base: 24, demand: 1 },
  { id: "strawberry", label: "Strawberries", minStage: 5, base: 45, demand: 1.16 },
  { id: "lettuce", label: "Crisp Lettuce", minStage: 4, base: 22, demand: 0.98 }
];

// functions/farmStages.json
var farmStages_default = {
  "2": { level: 2, plots: 2, cost: 180, weeds: 12, harvests: 3, intruders: 0, bonus: 140 },
  "3": { level: 4, plots: 4, cost: 420, weeds: 35, harvests: 10, intruders: 0, bonus: 280 },
  "4": { level: 6, plots: 8, cost: 920, weeds: 75, harvests: 24, intruders: 2, bonus: 520 },
  "5": { level: 8, plots: 12, cost: 1850, weeds: 140, harvests: 45, intruders: 5, bonus: 1100 }
};

// src/game/farmCareerCatalog.ts
function stageEconomy(stage) {
  const rule = farmStages_default[stage];
  return {
    unlockCostFc: rule.cost,
    requiredWeeds: rule.weeds,
    requiredHarvests: rule.harvests,
    requiredIntruders: rule.intruders,
    completionBonusFc: rule.bonus
  };
}
var FARM_STAGE_SPECS = [
  {
    stage: 1,
    title: "Stage 1 \xB7 Backyard Micro-Plot",
    subtitle: "Single starter patch with manual & prototype rover weeding",
    maxFleetBots: 1,
    maxPlots: 1,
    unlockedFieldIds: ["north"],
    unlockCostFc: 0,
    requiredWeeds: 0,
    requiredHarvests: 0,
    requiredIntruders: 0,
    completionBonusFc: 0,
    features: ["Starter 1-plot tomato bed", "1 custom rover slot", "Basic market sales"]
  },
  {
    stage: 2,
    title: "Stage 2 \xB7 Homestead Twin Plots",
    subtitle: "Dual plots, solar charging dock, and articulated tool arms",
    maxFleetBots: 2,
    maxPlots: 2,
    unlockedFieldIds: ["north", "east"],
    ...stageEconomy(2),
    features: ["Solar charging pad active", "2 rover deployment slots", "Mud & slope traction physics"]
  },
  {
    stage: 3,
    title: "Stage 3 \xB7 Valley Cooperative Farm",
    subtitle: "4 crop sectors, neighbor border defense, and LoRa radio telemetry",
    maxFleetBots: 4,
    maxPlots: 4,
    unlockedFieldIds: ["north", "east", "south", "west"],
    ...stageEconomy(3),
    features: ["Neighbor border crop defense", "4 rover cooperative slots", "915 MHz LoRa link telemetry"]
  },
  {
    stage: 4,
    title: "Stage 4 \xB7 Commercial Automated Estate",
    subtitle: "8 sectors, aquaculture perimeter feeders, and multi-bot scheduling",
    maxFleetBots: 8,
    maxPlots: 8,
    unlockedFieldIds: [
      "north",
      "northeast",
      "east",
      "southeast",
      "south",
      "southwest",
      "west",
      "northwest"
    ],
    ...stageEconomy(4),
    features: ["8 sectors + pond perimeter", "8 coordinated autonomous bots", "Bulk supply contracts"]
  },
  {
    stage: 5,
    title: "Stage 5 \xB7 Industrial Robotics Campus",
    subtitle: "Full 12-sector campus with 12-bot swarm & surveillance network",
    maxFleetBots: 12,
    maxPlots: 12,
    unlockedFieldIds: [
      "north",
      "northeast",
      "east",
      "southeast",
      "south",
      "southwest",
      "west",
      "northwest",
      "far_north",
      "far_east",
      "far_south",
      "far_west"
    ],
    ...stageEconomy(5),
    features: ["All 12 sectors unlocked", "12-bot full autonomous swarm", "Gateway resilience & full campus"]
  }
];
var COUNTRY_MARKETS = {
  bangladesh: { name: "Bangladesh", marketPriceMultiplier: 1, marketName: "Local Co-op Market" },
  india: { name: "India", marketPriceMultiplier: 1.08, marketName: "Regional Mandi" },
  nepal: { name: "Nepal", marketPriceMultiplier: 1.04, marketName: "District Market" },
  united_states: { name: "United States", marketPriceMultiplier: 1.35, marketName: "Farmers Market" },
  united_kingdom: { name: "United Kingdom", marketPriceMultiplier: 1.28, marketName: "County Produce Market" }
};
var FARM_COUNTRY_ECONOMIES = Object.fromEntries(
  Object.keys(COUNTRY_MARKETS).map((id) => {
    const r = FARM_BUDGET_RATES[id];
    return [id, {
      id,
      ...COUNTRY_MARKETS[id],
      dailyLaborPerPlotFc: r.labor,
      dailyWaterPerPlotFc: r.water,
      dailyEnergyPerPlotFc: r.energy,
      monthlyLeasePerPlotFc: r.lease,
      monthlyPropertyTaxPerPlotFc: r.propertyTax,
      salesTaxPct: r.salesTax
    }];
  })
);
var AGRICULTURAL_REGIONS = {
  temperate: {
    id: "temperate",
    name: "Temperate Valley",
    climateTag: "Mild Loam Valley",
    establishCostFc: 0,
    elevationM: 220,
    slopeDeg: 4,
    baseTempC: 19,
    baseRainfallMmHr: 4,
    baseHumidityPct: 58,
    soilType: "Silty Loam",
    soilPh: 6.5,
    baseMoisturePct: 44,
    solarPeakFactor: 1,
    recommendedCrops: ["tomato", "corn", "wheat", "potato"],
    engineeringSummary: "Balanced loam traction, mild temperature, baseline LiDAR & battery response.",
    biomeVisuals: {
      skyTintHex: 13362159,
      fogTintHex: 13953008,
      meadowTintHex: 7576630,
      plainTintHex: 16777215,
      soilTintHex: 8019011,
      ridgeTintHex: 6769461,
      sunColorHex: 16775142,
      sunIntensityScale: 1
    }
  },
  himalayan: {
    id: "himalayan",
    name: "Himalayan Highlands",
    climateTag: "Alpine Terraced Slope",
    establishCostFc: 120,
    elevationM: 1850,
    slopeDeg: 16,
    baseTempC: 6,
    baseRainfallMmHr: 6,
    baseHumidityPct: 52,
    soilType: "Rocky Terrace Silt",
    soilPh: 5.9,
    baseMoisturePct: 38,
    solarPeakFactor: 1.18,
    recommendedCrops: ["potato", "mustard", "cabbage", "wheat"],
    engineeringSummary: "Steep 16\xB0 terraces spike axle torque demand; cold reduces Li-ion discharge capacity (~20%).",
    biomeVisuals: {
      skyTintHex: 12047082,
      fogTintHex: 13360617,
      meadowTintHex: 6584936,
      plainTintHex: 13358799,
      soilTintHex: 7103836,
      ridgeTintHex: 5854027,
      sunColorHex: 16054527,
      sunIntensityScale: 1.06
    }
  },
  tropical: {
    id: "tropical",
    name: "Tropical Monsoon",
    climateTag: "Humid Monsoon Delta",
    establishCostFc: 140,
    elevationM: 38,
    slopeDeg: 3,
    baseTempC: 31,
    baseRainfallMmHr: 22,
    baseHumidityPct: 86,
    soilType: "Alluvial Clay",
    soilPh: 5.6,
    baseMoisturePct: 74,
    solarPeakFactor: 0.78,
    recommendedCrops: ["rice", "chili", "banana", "tomato"],
    engineeringSummary: "Slick clay cuts wheel traction; humidity/rain blurs OpenCV & LiDAR range; weeds surge.",
    biomeVisuals: {
      skyTintHex: 12113099,
      fogTintHex: 12769745,
      meadowTintHex: 4554038,
      plainTintHex: 13887694,
      soilTintHex: 5916472,
      ridgeTintHex: 4798764,
      sunColorHex: 16708828,
      sunIntensityScale: 0.9
    }
  },
  arid: {
    id: "arid",
    name: "Arid & Desert Basin",
    climateTag: "High-Solar Desert Basin",
    establishCostFc: 160,
    elevationM: 540,
    slopeDeg: 7,
    baseTempC: 39,
    baseRainfallMmHr: 0,
    baseHumidityPct: 18,
    soilType: "Sandy Alkaline",
    soilPh: 7.9,
    baseMoisturePct: 16,
    solarPeakFactor: 1.38,
    recommendedCrops: ["wheat", "corn", "chili"],
    engineeringSummary: "High solar generation (+38%), sand slip, heavy irrigation demand, and compute thermal stress.",
    biomeVisuals: {
      skyTintHex: 15456700,
      fogTintHex: 15655111,
      meadowTintHex: 12887149,
      plainTintHex: 15127213,
      soilTintHex: 11833184,
      ridgeTintHex: 10254926,
      sunColorHex: 16770227,
      sunIntensityScale: 1.18
    }
  }
};
var SEASON_TEMP_DELTA = {
  spring: 0,
  summer: 7,
  monsoon: 3,
  winter: -10
};
var SEASON_RAIN_MULT = {
  spring: 1,
  summer: 0.55,
  monsoon: 2.35,
  winter: 0.7
};
function computeEffectiveEnvironment(regionId, season, hazard) {
  const region = AGRICULTURAL_REGIONS[regionId];
  let temp = region.baseTempC + SEASON_TEMP_DELTA[season];
  let rain = region.baseRainfallMmHr * SEASON_RAIN_MULT[season];
  let humidity = region.baseHumidityPct + (season === "monsoon" ? 14 : season === "summer" ? -10 : 0);
  if (hazard === "drought") {
    rain = 0;
    humidity -= 22;
    temp += 5;
  } else if (hazard === "flood") {
    rain = Math.max(28, rain * 2.2 + 18);
    humidity = Math.min(98, humidity + 18);
  } else if (hazard === "heatwave") {
    temp += 10;
    humidity -= 14;
  } else if (hazard === "frost") {
    temp -= 12;
  }
  humidity = Math.max(10, Math.min(99, Math.round(humidity)));
  const soilMoisturePct = Math.round(
    Math.max(8, Math.min(98, region.baseMoisturePct + rain * 1.15 - Math.max(0, temp - 25) * 0.85))
  );
  const moisturePenalty = soilMoisturePct > 70 ? (soilMoisturePct - 70) * 0.011 : soilMoisturePct < 20 ? (20 - soilMoisturePct) * 0.01 : 0;
  const slopePenalty = Math.min(0.24, region.slopeDeg * 0.011);
  const tractionMultiplier = Number(
    Math.max(0.42, Math.min(1, 1 - moisturePenalty - slopePenalty)).toFixed(2)
  );
  const torqueDemandMultiplier = Number(
    (1 + Math.sin(region.slopeDeg * Math.PI / 180) * 2.1 + (soilMoisturePct > 72 ? 0.22 : 0)).toFixed(2)
  );
  const coldPenalty = temp < 12 ? Math.min(0.32, (12 - temp) * 0.016) : 0;
  const heatPenalty = temp > 38 ? Math.min(0.18, (temp - 38) * 0.018) : 0;
  const batteryEfficiencyFactor = Number(Math.max(0.55, 1 - coldPenalty - heatPenalty).toFixed(2));
  const rainCloudAtten = Math.min(0.65, rain * 0.015);
  const solarYieldFactor = Number(
    Math.max(0.25, region.solarPeakFactor * (1 - rainCloudAtten)).toFixed(2)
  );
  const sensorClarityFactor = Number(
    Math.max(0.52, 1 - Math.min(0.38, rain * 9e-3) - Math.max(0, humidity - 82) * 5e-3).toFixed(2)
  );
  const irrigationDemandFactor = Number(
    Math.max(0.2, 1 + Math.max(0, temp - 20) * 0.032 - rain * 0.028).toFixed(2)
  );
  const thermalStress = temp < 4 || temp > 38 ? 0.35 : 0;
  const moistureStress = soilMoisturePct < 18 || soilMoisturePct > 86 ? 0.3 : 0;
  const cropGrowthFactor = Number(Math.max(0.35, 1.08 - thermalStress - moistureStress).toFixed(2));
  const weedGrowthFactor = Number(
    Math.max(0.45, 0.85 + rain * 0.018 + (temp > 20 && temp < 34 ? 0.25 : 0)).toFixed(2)
  );
  const thermalDeratingRisk = temp >= 43 ? "Critical" : temp >= 36 || temp <= 0 ? "Elevated" : "Nominal";
  const elevationAirDensityPct = Math.round(
    Math.max(68, Math.min(102, 100 * Math.exp(-region.elevationM / 8400)))
  );
  const batteryVoltageSagV = Number(((1 - batteryEfficiencyFactor) * 1.45).toFixed(2));
  return {
    region,
    season,
    hazard,
    temperatureC: Math.round(temp),
    humidityPct: humidity,
    rainfallMmHr: Math.round(rain),
    soilMoisturePct,
    soilPh: region.soilPh,
    elevationM: region.elevationM,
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
    modelBasisNote: "Calibrated engineering curves (grade sin-resistance, Li-ion temperature sag, barometric cooling, rain attenuation) combined with multi-factor crop suitability."
  };
}
var CROP_AGRONOMY_PROFILES = {
  tomato: {
    cropId: "tomato",
    label: "Tomato",
    optTempMinC: 17,
    optTempMaxC: 29,
    optRainMinMmHr: 2,
    optRainMaxMmHr: 12,
    optPhMin: 6,
    optPhMax: 6.9,
    maxElevationM: 1350,
    isFieldCrop: true,
    idealRegions: ["temperate"]
  },
  chili: {
    cropId: "chili",
    label: "Chili Pepper",
    optTempMinC: 22,
    optTempMaxC: 37,
    optRainMinMmHr: 2,
    optRainMaxMmHr: 20,
    optPhMin: 5.5,
    optPhMax: 7.4,
    maxElevationM: 1100,
    isFieldCrop: true,
    idealRegions: ["tropical", "arid"]
  },
  flower: {
    cropId: "flower",
    label: "Marigold",
    optTempMinC: 15,
    optTempMaxC: 31,
    optRainMinMmHr: 1,
    optRainMaxMmHr: 14,
    optPhMin: 5.8,
    optPhMax: 7.5,
    maxElevationM: 1650,
    isFieldCrop: true,
    idealRegions: ["temperate", "himalayan"]
  },
  eggplant: {
    cropId: "eggplant",
    label: "Eggplant / Brinjal",
    optTempMinC: 21,
    optTempMaxC: 34,
    optRainMinMmHr: 4,
    optRainMaxMmHr: 26,
    optPhMin: 5.4,
    optPhMax: 6.8,
    maxElevationM: 950,
    isFieldCrop: true,
    idealRegions: ["tropical", "temperate"]
  },
  cabbage: {
    cropId: "cabbage",
    label: "Cabbage",
    optTempMinC: 4,
    optTempMaxC: 22,
    optRainMinMmHr: 3,
    optRainMaxMmHr: 14,
    optPhMin: 5.8,
    optPhMax: 7.1,
    maxElevationM: 2500,
    isFieldCrop: true,
    idealRegions: ["himalayan", "temperate"]
  },
  corn: {
    cropId: "corn",
    label: "Sweet Corn",
    optTempMinC: 18,
    optTempMaxC: 36,
    optRainMinMmHr: 1,
    optRainMaxMmHr: 16,
    optPhMin: 5.8,
    optPhMax: 7.8,
    maxElevationM: 1500,
    isFieldCrop: true,
    idealRegions: ["temperate", "arid"]
  },
  strawberry: {
    cropId: "strawberry",
    label: "Strawberry",
    optTempMinC: 10,
    optTempMaxC: 24,
    optRainMinMmHr: 3,
    optRainMaxMmHr: 12,
    optPhMin: 5.5,
    optPhMax: 6.6,
    maxElevationM: 2100,
    isFieldCrop: true,
    idealRegions: ["temperate", "himalayan"]
  },
  lettuce: {
    cropId: "lettuce",
    label: "Crisp Lettuce",
    optTempMinC: 7,
    optTempMaxC: 21,
    optRainMinMmHr: 3,
    optRainMaxMmHr: 14,
    optPhMin: 5.8,
    optPhMax: 6.9,
    maxElevationM: 2400,
    isFieldCrop: true,
    idealRegions: ["himalayan", "temperate"]
  },
  rice: {
    cropId: "rice",
    label: "Paddy Rice",
    optTempMinC: 22,
    optTempMaxC: 36,
    optRainMinMmHr: 12,
    optRainMaxMmHr: 42,
    optPhMin: 5.2,
    optPhMax: 6.6,
    maxElevationM: 900,
    isFieldCrop: false,
    idealRegions: ["tropical"]
  },
  wheat: {
    cropId: "wheat",
    label: "Winter Wheat",
    optTempMinC: 5,
    optTempMaxC: 34,
    optRainMinMmHr: 0,
    optRainMaxMmHr: 10,
    optPhMin: 6,
    optPhMax: 8.1,
    maxElevationM: 2400,
    isFieldCrop: false,
    idealRegions: ["temperate", "himalayan", "arid"]
  },
  potato: {
    cropId: "potato",
    label: "Highland Potato",
    optTempMinC: 3,
    optTempMaxC: 22,
    optRainMinMmHr: 2,
    optRainMaxMmHr: 14,
    optPhMin: 5.2,
    optPhMax: 6.5,
    maxElevationM: 2900,
    isFieldCrop: false,
    idealRegions: ["himalayan", "temperate"]
  }
};
function scoreRangeMatch(value, optMin, optMax, falloffRate) {
  if (value >= optMin && value <= optMax) return 100;
  const dist = value < optMin ? optMin - value : value - optMax;
  return Math.max(8, Math.round(100 - dist * falloffRate));
}
function evaluateCropSuitability(cropId, env) {
  const profile = CROP_AGRONOMY_PROFILES[cropId] ?? CROP_AGRONOMY_PROFILES.tomato;
  const tempScorePct = scoreRangeMatch(env.temperatureC, profile.optTempMinC, profile.optTempMaxC, 5.2);
  const rainfallScorePct = scoreRangeMatch(env.rainfallMmHr, profile.optRainMinMmHr, profile.optRainMaxMmHr, 3.8);
  const phScorePct = scoreRangeMatch(env.soilPh, profile.optPhMin, profile.optPhMax, 42);
  const elevationScorePct = env.elevationM <= profile.maxElevationM ? 100 : Math.max(15, Math.round(100 - (env.elevationM - profile.maxElevationM) * 0.085));
  const weighted = tempScorePct * 0.34 + rainfallScorePct * 0.24 + phScorePct * 0.26 + elevationScorePct * 0.16;
  const scorePct = Math.max(10, Math.min(100, Math.round(weighted)));
  const tier = scorePct >= 82 ? "Optimal" : scorePct >= 64 ? "Suitable" : scorePct >= 44 ? "Marginal" : "Unsuitable";
  const yieldMultiplier = Number((0.4 + scorePct / 100 * 0.92).toFixed(2));
  const growthRateMultiplier = Number(
    Math.max(0.35, Math.min(1.3, scorePct / 100 * env.cropGrowthFactor * 1.05)).toFixed(2)
  );
  const factors = [
    {
      key: "Temperature",
      score: tempScorePct,
      msg: `${env.temperatureC}\xB0C is outside optimal ${profile.optTempMinC}\u2013${profile.optTempMaxC}\xB0C band`
    },
    {
      key: "Rainfall",
      score: rainfallScorePct,
      msg: `${env.rainfallMmHr} mm/hr rainfall diverges from ${profile.optRainMinMmHr}\u2013${profile.optRainMaxMmHr} mm/hr target`
    },
    {
      key: "Soil pH",
      score: phScorePct,
      msg: `Soil pH ${env.soilPh.toFixed(1)} sits outside optimal pH ${profile.optPhMin.toFixed(1)}\u2013${profile.optPhMax.toFixed(1)}`
    },
    {
      key: "Elevation",
      score: elevationScorePct,
      msg: `Elevation ${env.elevationM} m exceeds ${profile.maxElevationM} m frost/pressure envelope`
    }
  ];
  factors.sort((a, b) => a.score - b.score);
  const weakest = factors[0];
  const limitingFactor = weakest.score < 85 ? weakest.key : "None";
  const advisory = limitingFactor === "None" ? `Well matched to ${env.region.name} (${env.soilPh.toFixed(1)} pH, ${env.temperatureC}\xB0C, ${env.elevationM}m).` : weakest.msg;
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
    isFieldCrop: profile.isFieldCrop
  };
}
var CROP_MARKET_QUOTES = cropCatalog_default.map((crop) => ({
  cropId: crop.id,
  label: crop.label,
  basePriceFc: crop.base,
  demandMultiplier: crop.demand,
  unitLabel: "crate"
}));
var VERIFIED_CROP_CATALOG = cropCatalog_default;

// src/game/fieldTypesCatalog.ts
var CROP_FIELDS = [
  {
    id: "tomato",
    index: 1,
    name: "Tomato Field",
    shortName: "Tomato",
    modelClass: "crop_tomato",
    dominantWeeds: ["weed_dandelion", "weed_grass", "weed_purslane"],
    description: "Young cherry-tomato rows on raised loam beds with inter-row broadleaf weeds.",
    rowSpacingCm: 60,
    canopyHeightCm: 14,
    soilTintHex: 12754557,
    ridgeTintHex: 11569768,
    meadowTintHex: 7113287,
    skyTintHex: 13361388,
    cropLeafHex: 1993520,
    cropAccentHex: 14427686,
    cropLeafCss: "#1e6b30",
    cropAccentCss: "#dc2626",
    soilCss: "#7c5c40"
  },
  {
    id: "chili",
    index: 2,
    name: "Chili Pepper Field",
    shortName: "Chili",
    modelClass: "crop_chili",
    dominantWeeds: ["weed_grass", "weed_amaranth", "weed_purslane"],
    description: "Compact spicy chili bushes on warm sandy-loam ridges with creeping furrow grass.",
    rowSpacingCm: 60,
    canopyHeightCm: 15,
    soilTintHex: 13805691,
    ridgeTintHex: 12488802,
    meadowTintHex: 8163401,
    skyTintHex: 14214634,
    cropLeafHex: 2454583,
    cropAccentHex: 15680580,
    cropLeafCss: "#257437",
    cropAccentCss: "#ef4444",
    soilCss: "#8f6944"
  },
  {
    id: "flower",
    index: 3,
    name: "Marigold Flower Field",
    shortName: "Marigold",
    modelClass: "crop_flower",
    dominantWeeds: ["weed_dandelion", "weed_grass", "weed_amaranth"],
    description: "Ornamental golden-orange marigold nursery rows requiring careful blossom protection.",
    rowSpacingCm: 60,
    canopyHeightCm: 13,
    soilTintHex: 10780771,
    ridgeTintHex: 9399118,
    meadowTintHex: 6128707,
    skyTintHex: 13624560,
    cropLeafHex: 2254895,
    cropAccentHex: 16096779,
    cropLeafCss: "#22682f",
    cropAccentCss: "#f59e0b",
    soilCss: "#684c37"
  },
  {
    id: "eggplant",
    index: 4,
    name: "Eggplant / Brinjal Field",
    shortName: "Eggplant",
    modelClass: "crop_eggplant",
    dominantWeeds: ["weed_amaranth", "weed_purslane", "weed_grass"],
    description: "Broad-leaved brinjal rows with glossy purple fruit clusters on dark alluvial ridges.",
    rowSpacingCm: 60,
    canopyHeightCm: 16,
    soilTintHex: 10058080,
    ridgeTintHex: 8544842,
    meadowTintHex: 6257985,
    skyTintHex: 13164008,
    cropLeafHex: 2845243,
    cropAccentHex: 7020968,
    cropLeafCss: "#2b6a3b",
    cropAccentCss: "#7e22ce",
    soilCss: "#5e4736"
  },
  {
    id: "cabbage",
    index: 5,
    name: "Cabbage Field",
    shortName: "Cabbage",
    modelClass: "crop_cabbage",
    dominantWeeds: ["weed_purslane", "weed_dandelion", "weed_grass"],
    description: "Dense blue-green cabbage rosettes on moist clay-loam beds with low furrow weeds.",
    rowSpacingCm: 60,
    canopyHeightCm: 11,
    soilTintHex: 10191469,
    ridgeTintHex: 8875610,
    meadowTintHex: 6128210,
    skyTintHex: 13032934,
    cropLeafHex: 3902299,
    cropAccentHex: 8843180,
    cropLeafCss: "#3b8b5b",
    cropAccentCss: "#86efac",
    soilCss: "#625042"
  },
  {
    id: "corn",
    index: 6,
    name: "Sweet Corn Field",
    shortName: "Corn",
    modelClass: "crop_corn",
    dominantWeeds: ["weed_grass", "weed_amaranth", "weed_dandelion"],
    description: "Early-stage upright maize seedlings on golden dry-loam rows testing grass-vs-corn vision.",
    rowSpacingCm: 60,
    canopyHeightCm: 18,
    soilTintHex: 14268556,
    ridgeTintHex: 12885873,
    meadowTintHex: 8753738,
    skyTintHex: 14477550,
    cropLeafHex: 5081905,
    cropAccentHex: 16436245,
    cropLeafCss: "#4d8b31",
    cropAccentCss: "#eab308",
    soilCss: "#93744e"
  },
  {
    id: "strawberry",
    index: 7,
    name: "Strawberry Patch",
    shortName: "Strawberry",
    modelClass: "crop_strawberry",
    dominantWeeds: ["weed_purslane", "weed_dandelion", "weed_grass"],
    description: "Low-canopy strawberry crowns on dark-mulch raised beds with high thermal sensitivity.",
    rowSpacingCm: 60,
    canopyHeightCm: 10,
    soilTintHex: 9137751,
    ridgeTintHex: 4012085,
    meadowTintHex: 6456646,
    skyTintHex: 13689839,
    cropLeafHex: 1930550,
    cropAccentHex: 14753096,
    cropLeafCss: "#1d7536",
    cropAccentCss: "#e11d48",
    soilCss: "#534033"
  },
  {
    id: "lettuce",
    index: 8,
    name: "Crisp Lettuce Field",
    shortName: "Lettuce",
    modelClass: "crop_lettuce",
    dominantWeeds: ["weed_dandelion", "weed_purslane", "weed_amaranth"],
    description: "Bright ruffled crisphead lettuce beds requiring precision DINOv2 weed-vs-leaf separation.",
    rowSpacingCm: 60,
    canopyHeightCm: 11,
    soilTintHex: 11965816,
    ridgeTintHex: 10386786,
    meadowTintHex: 6851659,
    skyTintHex: 13821679,
    cropLeafHex: 6660877,
    cropAccentHex: 12513892,
    cropLeafCss: "#65a30d",
    cropAccentCss: "#bef264",
    soilCss: "#735a44"
  }
];
var CROP_FIELD_BY_ID = Object.fromEntries(
  CROP_FIELDS.map((f) => [f.id, f])
);

// src/game/laserCalibration.ts
var LASER_CALIBRATION_LIMITS = {
  pulseDurationMs: { min: 15, max: 250, step: 5 },
  focalDepthMm: { min: 140, max: 420, step: 5 },
  beamDivergenceMrad: { min: 0.4, max: 6, step: 0.1 }
};
var DEFAULT_LASER_CALIBRATION = {
  pulseDurationMs: 65,
  focalDepthMm: 260,
  beamDivergenceMrad: 1.4
};
function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}
function sanitizeLaserCalibration(raw) {
  const pulseRaw = Number(raw?.pulseDurationMs);
  const focalRaw = Number(raw?.focalDepthMm);
  const divRaw = Number(raw?.beamDivergenceMrad);
  const pulseDurationMs = Number.isFinite(pulseRaw) ? Math.round(
    clamp(
      pulseRaw,
      LASER_CALIBRATION_LIMITS.pulseDurationMs.min,
      LASER_CALIBRATION_LIMITS.pulseDurationMs.max
    ) / LASER_CALIBRATION_LIMITS.pulseDurationMs.step
  ) * LASER_CALIBRATION_LIMITS.pulseDurationMs.step : DEFAULT_LASER_CALIBRATION.pulseDurationMs;
  const focalDepthMm = Number.isFinite(focalRaw) ? Math.round(
    clamp(
      focalRaw,
      LASER_CALIBRATION_LIMITS.focalDepthMm.min,
      LASER_CALIBRATION_LIMITS.focalDepthMm.max
    ) / LASER_CALIBRATION_LIMITS.focalDepthMm.step
  ) * LASER_CALIBRATION_LIMITS.focalDepthMm.step : DEFAULT_LASER_CALIBRATION.focalDepthMm;
  const beamDivergenceMrad = Number.isFinite(divRaw) ? Math.round(
    clamp(
      divRaw,
      LASER_CALIBRATION_LIMITS.beamDivergenceMrad.min,
      LASER_CALIBRATION_LIMITS.beamDivergenceMrad.max
    ) * 10
  ) / 10 : DEFAULT_LASER_CALIBRATION.beamDivergenceMrad;
  return {
    pulseDurationMs,
    focalDepthMm,
    beamDivergenceMrad
  };
}
function computeLaserOpticalMetrics(cfg) {
  const c = sanitizeLaserCalibration(cfg);
  const opticalPowerW = 28;
  const targetPlaneMm = 255;
  const defocusMm = Math.abs(c.focalDepthMm - targetPlaneMm);
  const waistDiameterMm = Number((0.85 + c.beamDivergenceMrad * 0.28).toFixed(2));
  const halfAngleRad = c.beamDivergenceMrad * 1e-3 * 0.5;
  const spreadRadiusMm = defocusMm * Math.tan(halfAngleRad) * 8.2 + (c.beamDivergenceMrad - 0.4) * 0.34;
  const spotDiameterMm = Number(
    clamp(
      Math.hypot(waistDiameterMm, spreadRadiusMm * 2),
      0.9,
      9.8
    ).toFixed(2)
  );
  const spotAreaMm2 = Math.PI * (spotDiameterMm * 0.5) ** 2;
  const irradianceWPerMm2 = Number((opticalPowerW / spotAreaMm2).toFixed(2));
  const pulseEnergyJ = Number((opticalPowerW * c.pulseDurationMs / 1e3).toFixed(2));
  const spotAreaCm2 = spotAreaMm2 / 100;
  const fluenceJPerCm2 = Number((pulseEnergyJ / spotAreaCm2).toFixed(1));
  const interPulseGapMs = clamp(18 + c.pulseDurationMs * 0.36, 22, 110);
  const periodMs = c.pulseDurationMs + interPulseGapMs;
  const pulseFrequencyHz = Number((1e3 / periodMs).toFixed(1));
  const dutyCyclePct = Math.round(c.pulseDurationMs / periodMs * 100);
  const rayleighWindowMm = Number(
    clamp(44 / Math.max(0.55, c.beamDivergenceMrad), 7.5, 68).toFixed(1)
  );
  const focusGain = Math.exp(-(defocusMm * defocusMm) / (2 * 78 * 78));
  const spotConcentration = clamp(2.1 / Math.max(1, spotDiameterMm), 0.52, 1.24);
  const pulseBoost = clamp(0.76 + c.pulseDurationMs / 120 * 0.42, 0.72, 1.26);
  const treatmentRateMultiplier = Number(
    clamp((0.64 + focusGain * 0.42) * spotConcentration * (0.75 + pulseBoost * 0.28), 0.58, 1.38).toFixed(2)
  );
  const beamPowerScale = Number(
    clamp(0.78 + c.pulseDurationMs / 250 * 0.32 + (c.beamDivergenceMrad > 3.8 ? 0.08 : 0), 0.76, 1.18).toFixed(2)
  );
  const waistPositionNorm = Number(clamp(c.focalDepthMm / targetPlaneMm, 0.52, 1.55).toFixed(2));
  let cropMarginStatus = "Optimal";
  if (spotDiameterMm <= 1.85 && defocusMm <= 25) {
    cropMarginStatus = "Pinpoint";
  } else if (spotDiameterMm >= 5.2 || c.beamDivergenceMrad >= 4 && c.pulseDurationMs >= 160) {
    cropMarginStatus = "Thermal Spread";
  } else if (defocusMm >= 75 || spotDiameterMm >= 3.4) {
    cropMarginStatus = "Diffuse";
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
    cropMarginStatus
  };
}

// src/game/weatherPhysics.ts
var DEFAULT_WEATHER_OVERLAY_CONFIG = {
  enabled: true,
  windSpeedKmh: 12,
  windDirectionDeg: 245,
  rainIntensityPct: 20
};
var COMPASS_POINTS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
function formatWindCompassLabel(deg) {
  const norm = (deg % 360 + 360) % 360;
  const idx = Math.round(norm / 45) % 8;
  return COMPASS_POINTS[idx];
}
function computeWeatherSoilTraction(cfg, baseMoisturePct = 32, compactionPct = 45) {
  const clampedBase = Math.max(0, Math.min(100, baseMoisturePct));
  const clampedComp = Math.max(0, Math.min(100, compactionPct));
  const rainNorm = cfg.enabled ? Math.max(0, Math.min(1, cfg.rainIntensityPct / 100)) : 0;
  const rainWetnessAdd = rainNorm * 52;
  const effectiveMoisturePct = Math.round(
    Math.max(0, Math.min(100, clampedBase + rainWetnessAdd * (1 - clampedBase / 180)))
  );
  const dryLoosePenalty = effectiveMoisturePct < 20 ? (20 - effectiveMoisturePct) / 20 * 0.05 : 0;
  const wetSaturationPenalty = effectiveMoisturePct > 35 ? Math.pow((effectiveMoisturePct - 35) / 65, 1.15) * 0.42 : 0;
  const softSoilPenalty = Math.max(0, (48 - clampedComp) / 48) * (0.04 + effectiveMoisturePct / 100 * 0.11);
  const rainFilmPenalty = rainNorm * 0.08;
  const tractionMultiplier = Number(
    Math.max(
      0.46,
      Math.min(1, 1 - dryLoosePenalty - wetSaturationPenalty - softSoilPenalty - rainFilmPenalty)
    ).toFixed(2)
  );
  const soilTractionPct = Math.round(tractionMultiplier * 100);
  const rollingDragFactor = Number(
    Math.max(
      1,
      Math.min(
        1.48,
        1 + Math.max(0, effectiveMoisturePct - 28) * 45e-4 + Math.max(0, 50 - clampedComp) * 22e-4
      )
    ).toFixed(2)
  );
  const slipRiskLabel = soilTractionPct >= 86 ? "Optimal Grip" : soilTractionPct >= 72 ? "Damp Slip" : soilTractionPct >= 58 ? "Slick Mud" : "Hydroplane Slip";
  return {
    soilTractionPct,
    tractionMultiplier,
    effectiveMoisturePct,
    rollingDragFactor,
    slipRiskLabel
  };
}
function computeWeatherPathfindingImpact(cfg, baseMoisturePct = 32, compactionPct = 45) {
  const compassLabel = formatWindCompassLabel(cfg.windDirectionDeg);
  const traction = computeWeatherSoilTraction(cfg, baseMoisturePct, compactionPct);
  if (!cfg.enabled) {
    return {
      pathfindingEfficiencyPct: 100,
      speedMultiplier: 1,
      windDriftDegPerSec: 0,
      lateralSlipCm: 0,
      lidarRangeFactor: 1,
      soilTractionPct: traction.soilTractionPct,
      tractionMultiplier: traction.tractionMultiplier,
      effectiveMoisturePct: traction.effectiveMoisturePct,
      rollingDragFactor: traction.rollingDragFactor,
      slipRiskLabel: traction.slipRiskLabel,
      conditionLabel: "Overlay Off",
      rainLabel: "Dry",
      compassLabel
    };
  }
  const windNorm = Math.max(0, Math.min(1, cfg.windSpeedKmh / 45));
  const rainNorm = Math.max(0, Math.min(1, cfg.rainIntensityPct / 100));
  const speedMultiplier = Number(
    Math.max(
      0.38,
      Math.min(1, 1 - windNorm * 0.24 - rainNorm * 0.36 - windNorm * rainNorm * 0.08)
    ).toFixed(2)
  );
  const lidarRangeFactor = Number(
    Math.max(0.55, Math.min(1, 1 - rainNorm * 0.42 - windNorm * 0.05)).toFixed(2)
  );
  const windDriftDegPerSec = Number((windNorm * 7.5 + windNorm * rainNorm * 3).toFixed(2));
  const lateralSlipCm = Number(
    (rainNorm * 9.5 + windNorm * 2.8 + (1 - traction.tractionMultiplier) * 8.5).toFixed(1)
  );
  const pathfindingEfficiencyPct = Math.round(
    Math.max(36, Math.min(100, 100 - windNorm * 24 - rainNorm * 34 - windNorm * rainNorm * 8))
  );
  const rainLabel = cfg.rainIntensityPct <= 5 ? "Dry" : cfg.rainIntensityPct <= 30 ? "Light Drizzle" : cfg.rainIntensityPct <= 65 ? "Steady Rain" : "Heavy Squall";
  let conditionLabel = "Clear Calm";
  if (cfg.rainIntensityPct >= 65 && cfg.windSpeedKmh >= 28) {
    conditionLabel = "Storm Squall";
  } else if (cfg.rainIntensityPct >= 55) {
    conditionLabel = "Rain Slick";
  } else if (cfg.windSpeedKmh >= 26) {
    conditionLabel = "High Crosswind";
  } else if (cfg.rainIntensityPct > 10 || cfg.windSpeedKmh > 14) {
    conditionLabel = "Moderate Drift";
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
    compassLabel
  };
}

// src/game/fieldMissionEngine.ts
function createRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = a + 1831565813 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function normalizeAngleRad(a) {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}
var WHEEL_RADIUS_M = 0.035;
var WHEEL_TRACK_M = 0.174;
var TICKS_PER_REV = 17280;
var ROW_START_X = -1.36;
var ROW_END_X = 1.32;
function getRowOrderForPattern(pattern) {
  if (pattern === "skip_row") return [0, 2, 1, 3];
  if (pattern === "perimeter") return [0, 3];
  return [0, 1, 2, 3];
}
var FieldMissionEngine = class {
  x = ROW_START_X;
  z = FIELD_ROW_Z[0];
  headingRad = 0;
  linearVelMps = 0;
  angularVelRadS = 0;
  leftWheelAngle = 0;
  rightWheelAngle = 0;
  leftEncoderTicks = 0;
  rightEncoderTicks = 0;
  state = "IDLE";
  fieldType = "tomato";
  controlMode = "auto";
  obstaclePolicy = "reroute";
  pathPattern = "serpentine";
  running = false;
  rowSequence = [0, 1, 2, 3];
  sequenceIdx = 0;
  currentRow = 0;
  turnStage = "ROTATE_1";
  turnTargetHeading = 0;
  turnTargetZ = FIELD_ROW_Z[0];
  crops = [];
  weeds = [];
  obstacles = [];
  // Dynamic path planning, collision simulation & trail state
  nominalPath = [];
  activeDetourPath = [];
  detourWaypoints = [];
  detourWaypointIdx = 0;
  drivenTrail = [];
  replanCount = 0;
  collisionCount = 0;
  collisionHalted = false;
  lastCollisionLabel = null;
  inMudPatch = false;
  soilMoisturePct = 32;
  soilCompactionPct = 45;
  weatherConfig = { ...DEFAULT_WEATHER_OVERLAY_CONFIG };
  biomeProfile = computeEffectiveEnvironment(
    "temperate",
    "spring",
    "normal"
  );
  laserCalibration = { ...DEFAULT_LASER_CALIBRATION };
  laserMetrics = computeLaserOpticalMetrics(DEFAULT_LASER_CALIBRATION);
  pathDecision = "Following nominal Boustrophedon row plan";
  activeWeedId = null;
  activeWeedLocal = null;
  stateTimer = 0;
  tofDistanceMm = 1800;
  nozzleTempC = 32;
  piTempC = 54;
  cornerStatus = "CLEAR_CORRIDOR";
  distanceTravelledM = 0;
  missionTimeS = 0;
  score = 0;
  statusNote = "Ready on Row 1 headland. Click Start Mission or switch to Manual Drive.";
  batteryPct = 100;
  batteryPowerW = 8.4;
  batteryDrainPerMin = 0.6;
  batteryCharging = false;
  lowBatteryAlerted = false;
  seed = 42;
  nextObstacleId = 10;
  toolFiring = false;
  sparkPhase = false;
  particleCooldown = 0;
  lastTrailX = ROW_START_X;
  lastTrailZ = FIELD_ROW_Z[0];
  bypassedObstacleIds = /* @__PURE__ */ new Set();
  latchedCollisionObsId = null;
  harvestClaimed = false;
  claimHarvest() {
    const assessment = assessFieldHarvest(this.weeds, this.crops);
    const claimed = assessment.eligible && !this.harvestClaimed;
    if (claimed) this.harvestClaimed = true;
    return { ...assessment, claimed };
  }
  constructor(seed = 42) {
    this.resetField(seed);
  }
  rebuildNominalPath() {
    this.rowSequence = getRowOrderForPattern(this.pathPattern);
    const pts = [];
    this.rowSequence.forEach((rowIdx, seqIdx) => {
      const rz = FIELD_ROW_Z[rowIdx];
      const goingEast = seqIdx % 2 === 0;
      const startX = goingEast ? ROW_START_X : ROW_END_X;
      const endX = goingEast ? ROW_END_X : ROW_START_X;
      pts.push({ x: startX, z: rz });
      pts.push({ x: endX, z: rz });
    });
    this.nominalPath = pts;
  }
  recordTrailPoint() {
    if (Math.hypot(this.x - this.lastTrailX, this.z - this.lastTrailZ) >= 0.055) {
      this.drivenTrail.push({ x: this.x, z: this.z });
      if (this.drivenTrail.length > 420) {
        this.drivenTrail.shift();
      }
      this.lastTrailX = this.x;
      this.lastTrailZ = this.z;
    }
  }
  resetField(seed = this.seed) {
    this.harvestClaimed = false;
    this.seed = seed;
    const rng = createRng(seed);
    this.rebuildNominalPath();
    this.sequenceIdx = 0;
    this.currentRow = this.rowSequence[0];
    this.x = ROW_START_X;
    this.z = FIELD_ROW_Z[this.currentRow];
    this.headingRad = 0;
    this.linearVelMps = 0;
    this.angularVelRadS = 0;
    this.leftEncoderTicks = 0;
    this.rightEncoderTicks = 0;
    this.turnStage = "ROTATE_1";
    this.state = "IDLE";
    this.running = false;
    this.activeWeedId = null;
    this.activeWeedLocal = null;
    this.activeDetourPath = [];
    this.detourWaypoints = [];
    this.detourWaypointIdx = 0;
    this.drivenTrail = [{ x: this.x, z: this.z }];
    this.lastTrailX = this.x;
    this.lastTrailZ = this.z;
    this.replanCount = 0;
    this.collisionCount = 0;
    this.collisionHalted = false;
    this.lastCollisionLabel = null;
    this.latchedCollisionObsId = null;
    this.inMudPatch = false;
    this.bypassedObstacleIds.clear();
    this.pathDecision = `Nominal ${this.pathPattern.replace("_", "-")} route ready`;
    this.stateTimer = 0;
    this.tofDistanceMm = 1850;
    this.nozzleTempC = 32;
    this.piTempC = 54;
    this.cornerStatus = "CLEAR_CORRIDOR";
    this.distanceTravelledM = 0;
    this.missionTimeS = 0;
    this.score = 0;
    this.toolFiring = false;
    this.sparkPhase = false;
    this.batteryPct = 100;
    this.batteryPowerW = 8.4;
    this.batteryDrainPerMin = 0.6;
    this.batteryCharging = false;
    this.lowBatteryAlerted = false;
    const fieldSpec = CROP_FIELD_BY_ID[this.fieldType];
    const crateX = 0.24 + (rng() - 0.5) * 0.42;
    const mudX = -0.1 + (rng() - 0.5) * 0.45;
    this.obstacles = [
      {
        id: 2,
        kind: "crate",
        active: true,
        x: crateX,
        z: FIELD_ROW_Z[1],
        radius: 0.115
      },
      {
        id: 3,
        kind: "mud",
        active: true,
        x: mudX,
        z: FIELD_ROW_Z[2],
        radius: 0.2
      }
    ];
    this.nextObstacleId = 10;
    this.statusNote = `Ready on Row 1 (${fieldSpec.name}, 4 compact rows \xB7 34 surrounding Bangladesh fields). Click Start Mission or drive freely.`;
    this.crops = [];
    let cropId = 1;
    FIELD_ROW_Z.forEach((rz, rowIndex) => {
      for (let cx = -1.16; cx <= 1.18; cx += 0.34) {
        const px = cx + (rng() - 0.5) * 0.035;
        const pz = rz + (rng() - 0.5) * 0.012;
        const blockedBySolid = this.obstacles.some(
          (o) => o.active && o.kind !== "mud" && Math.hypot(o.x - px, o.z - pz) < 0.22
        );
        if (blockedBySolid) continue;
        this.crops.push({
          id: cropId++,
          x: px,
          z: pz,
          rowIndex,
          radius: 0.036,
          damaged: false
        });
      }
    });
    this.weeds = [];
    let weedId = 1;
    const weedPool = fieldSpec.dominantWeeds;
    const densityBoost = [0, 1, -1, 1, 0, 2, -1, 1][fieldSpec.index - 1] ?? 0;
    FIELD_ROW_Z.forEach((rz, rowIndex) => {
      const weedsPerRow = Math.max(3, 4 + rowIndex % 2 + (rowIndex % 2 === 0 ? densityBoost : 0));
      for (let i = 0; i < weedsPerRow; i++) {
        for (let attempt = 0; attempt < 30; attempt++) {
          const wx = -1.12 + (i + 0.5 + (rng() - 0.5) * 0.6) / weedsPerRow * 2.24;
          const lateralSign = rng() > 0.5 ? 1 : -1;
          const wz = rz + lateralSign * (0.045 + rng() * 0.08);
          const nearCrop = this.crops.some((c) => Math.hypot(c.x - wx, c.z - wz) < 0.08);
          const nearWeed = this.weeds.some((w) => Math.hypot(w.x - wx, w.z - wz) < 0.18);
          const nearSolidObs = this.obstacles.some(
            (o) => o.active && o.kind !== "mud" && Math.hypot(o.x - wx, o.z - wz) < 0.24
          );
          if (!nearCrop && !nearWeed && !nearSolidObs) {
            const weedClass = weedPool[(weedId - 1) % weedPool.length];
            this.weeds.push({
              id: weedId++,
              x: wx,
              z: wz,
              rowIndex,
              radius: 0.032,
              weedClass,
              eliminated: false,
              treatProgress: 0
            });
            break;
          }
        }
      }
    });
  }
  setFieldType(nextFieldType) {
    this.fieldType = nextFieldType;
    const seedOffset = CROP_FIELD_BY_ID[nextFieldType].index * 17;
    this.resetField(42 + seedOffset);
  }
  setObstaclePolicy(policy) {
    this.obstaclePolicy = policy;
    if (policy === "reroute") {
      this.pathDecision = "Dynamic obstacle bypass planner armed";
      if (this.state === "OBSTACLE_HOLD") {
        const blocking = this.findNearestBlockingObstacle(0.85, true);
        if (blocking) {
          this.collisionHalted = false;
          this.latchedCollisionObsId = null;
          this.planBypassAroundObstacle(blocking);
        }
      }
    } else {
      this.pathDecision = "Collision Halt policy active (stops & logs Path Blocked on contact)";
    }
  }
  setPathPattern(pattern) {
    this.pathPattern = pattern;
    this.rebuildNominalPath();
    this.sequenceIdx = 0;
    this.currentRow = this.rowSequence[0];
    this.activeDetourPath = [];
    this.detourWaypoints = [];
    this.detourWaypointIdx = 0;
    this.pathDecision = `Switched path plan to ${pattern.replace("_", "-")} (${this.rowSequence.map((r) => `R${r + 1}`).join(" \u2192 ")})`;
    this.statusNote = this.pathDecision;
  }
  setSoilProperties(moisturePct, compactionPct) {
    this.soilMoisturePct = Math.max(0, Math.min(100, moisturePct));
    this.soilCompactionPct = Math.max(0, Math.min(100, compactionPct));
    const traction = computeWeatherSoilTraction(
      this.weatherConfig,
      this.soilMoisturePct,
      this.soilCompactionPct
    );
    this.statusNote = `Soil profile updated \u2014 moisture ${Math.round(this.soilMoisturePct)}%, compaction ${Math.round(this.soilCompactionPct)}%, wheel grip ${traction.soilTractionPct}%.`;
  }
  setWeatherConfig(cfg) {
    this.weatherConfig = { ...cfg };
  }
  setBiomeEnvironment(profile) {
    this.biomeProfile = profile;
  }
  getEffectiveSoilTraction() {
    const weatherTraction = computeWeatherSoilTraction(
      this.weatherConfig,
      this.soilMoisturePct,
      this.soilCompactionPct
    );
    const combinedMult = Number(
      Math.max(
        0.38,
        Math.min(1, weatherTraction.tractionMultiplier * this.biomeProfile.tractionMultiplier)
      ).toFixed(2)
    );
    const soilTractionPct = Math.round(combinedMult * 100);
    const rollingDragFactor = Number(
      Math.max(
        1,
        Math.min(1.85, weatherTraction.rollingDragFactor * this.biomeProfile.torqueDemandMultiplier)
      ).toFixed(2)
    );
    const slipRiskLabel = soilTractionPct >= 84 ? "Optimal Grip" : soilTractionPct >= 70 ? "Moderate Slip" : soilTractionPct >= 54 ? this.biomeProfile.slopeDeg >= 12 ? "Steep Scree Slip" : "Slick Mud / Sand" : "Extreme Traction Loss";
    return {
      ...weatherTraction,
      soilTractionPct,
      tractionMultiplier: combinedMult,
      rollingDragFactor,
      slipRiskLabel
    };
  }
  getCrosswindYawRateRadS(headingRad, tractionMultiplier) {
    if (!this.weatherConfig.enabled || this.weatherConfig.windSpeedKmh <= 1) return 0;
    const impact = computeWeatherPathfindingImpact(
      this.weatherConfig,
      this.soilMoisturePct,
      this.soilCompactionPct
    );
    const windHeadingRad = (90 - this.weatherConfig.windDirectionDeg) * Math.PI / 180;
    const crosswindSin = Math.sin(windHeadingRad - headingRad);
    const slipScale = 1 + (1 - tractionMultiplier) * 0.9;
    return crosswindSin * (impact.windDriftDegPerSec * Math.PI / 180) * 0.42 * slipScale;
  }
  addObstacleAt(kind, x, z) {
    if (x < -1.62 || x > 1.62 || z < -1.28 || z > 1.28) return false;
    const radius = kind === "mud" ? 0.2 : kind === "rock" ? 0.105 : 0.115;
    if (this.obstacles.some((o) => o.active && Math.hypot(o.x - x, o.z - z) < o.radius + radius + 0.06)) {
      this.statusNote = "Placement rejected \u2014 another hazard occupies this location.";
      return false;
    }
    this.obstacles.push({ id: this.nextObstacleId++, kind, active: true, x, z, radius });
    if (this.obstacles.length > 12) this.obstacles.shift();
    this.statusNote = `Placed ${kind} at field coordinate (${x.toFixed(2)}, ${z.toFixed(2)}).`;
    return true;
  }
  dropObstacleAhead(kind = "crate") {
    const dirX = Math.cos(this.headingRad);
    const dirZ = -Math.sin(this.headingRad);
    const dist = kind === "mud" ? 0.56 : 0.64;
    const ox = Math.max(-1.55, Math.min(1.55, this.x + dirX * dist));
    const oz = Math.max(-1.22, Math.min(1.22, this.z + dirZ * dist));
    this.addObstacleAt(kind, ox, oz);
    const label = kind === "mud" ? "wet mud patch" : kind === "rock" ? "field boulder" : "wooden harvest crate";
    this.statusNote = kind === "mud" ? `Added ${label} ahead \u2014 watch traction drop & IMU heading compensation.` : `Dropped ${label} ahead \u2014 MaixSense ToF will ${this.obstaclePolicy === "reroute" ? "replan a live bypass path" : "halt safely"}.`;
  }
  clearObstacles() {
    this.obstacles = [];
    this.activeDetourPath = [];
    this.detourWaypoints = [];
    this.detourWaypointIdx = 0;
    this.inMudPatch = false;
    this.collisionHalted = false;
    this.lastCollisionLabel = null;
    this.latchedCollisionObsId = null;
    this.bypassedObstacleIds.clear();
    if (this.state === "OBSTACLE_HOLD" || this.state === "REROUTING") {
      this.state = "NAVIGATING_ROW";
    }
    this.pathDecision = "All field hazards cleared \u2014 returning to nominal row centerline";
    this.statusNote = "Field obstacles cleared \u2014 VL53L0X + MaixSense ToF corridor clear.";
  }
  // Backward-compatible toggle helper
  toggleObstacleAhead() {
    const solidAhead = this.findNearestBlockingObstacle(0.95);
    if (solidAhead) {
      this.obstacles = this.obstacles.filter((o) => o.id !== solidAhead.id);
      this.statusNote = "Cleared obstacle ahead \u2014 path clear.";
      return;
    }
    this.dropObstacleAhead("crate");
  }
  triggerEstop() {
    this.state = "ESTOP";
    this.running = false;
    this.linearVelMps = 0;
    this.angularVelRadS = 0;
    this.toolFiring = false;
    this.sparkPhase = false;
    this.statusNote = "GPIO 13 E-Stop latched (0 PWM, valve closed). Click Recover to enter PAUSED.";
  }
  setLaserCalibration(cfg) {
    this.laserCalibration = sanitizeLaserCalibration(cfg);
    this.laserMetrics = computeLaserOpticalMetrics(this.laserCalibration);
  }
  recoverFromEstop() {
    if (this.state === "ESTOP") {
      this.state = "PAUSED";
      this.statusNote = "Safety latch cleared into PAUSED. Press Start to resume.";
    }
  }
  startOrPause() {
    if (this.state === "ESTOP") return;
    if (this.state === "DONE") {
      this.resetField(this.seed + 1);
      this.running = true;
      this.state = "NAVIGATING_ROW";
      this.statusNote = "Executing fresh autonomous field mission with dynamic rerouting.";
      return;
    }
    if (this.running) {
      this.running = false;
      this.state = "PAUSED";
      this.linearVelMps = 0;
      this.angularVelRadS = 0;
      this.toolFiring = false;
      this.sparkPhase = false;
      this.statusNote = "Mission paused with checkpoint saved.";
    } else {
      if (this.state === "IDLE" && (Math.abs(this.x) > 2.2 || Math.abs(this.z) > 1.8)) {
        this.resetField(this.seed);
      }
      this.running = true;
      if (this.state === "IDLE" || this.state === "PAUSED") {
        this.state = this.detourWaypoints.length > 0 ? "REROUTING" : "NAVIGATING_ROW";
      }
      this.statusNote = "Autonomous closed-loop row tracking & obstacle bypass active.";
    }
  }
  worldToRoverLocal(wx, wz) {
    const dx = wx - this.x;
    const dz = wz - this.z;
    const c = Math.cos(this.headingRad);
    const s = Math.sin(this.headingRad);
    return {
      x: dx * c - dz * s,
      z: dx * s + dz * c
    };
  }
  formatObstacleLabel(kind) {
    if (kind === "rock") return "field boulder";
    if (kind === "crate") return "harvest crate";
    return "wet mud patch";
  }
  findNearestBlockingObstacle(maxRangeM = 0.65, includeBypassed = false) {
    let best = null;
    let bestDist = Infinity;
    for (const obs of this.obstacles) {
      if (!obs.active || obs.kind === "mud") continue;
      if (!includeBypassed && this.bypassedObstacleIds.has(obs.id)) continue;
      const loc = this.worldToRoverLocal(obs.x, obs.z);
      if (loc.x > 0.04 && loc.x <= maxRangeM && Math.abs(loc.z) < 0.23) {
        if (loc.x < bestDist) {
          bestDist = loc.x;
          best = obs;
        }
      }
    }
    return best;
  }
  /**
   * Swept 2D bumper/chassis collision test against solid field obstacles (rocks & crates).
   * The rover's movement during one simulation step is treated as a segment, not just
   * an endpoint. This prevents fast movement from tunnelling through small stones.
   * Backing away from an existing overlap remains possible so an operator can recover.
   */
  detectSolidObstacleCollision(nextX, nextZ, radius = 0.165) {
    const roverCollisionRadius = radius;
    const moveX = nextX - this.x;
    const moveZ = nextZ - this.z;
    const moveLengthSq = moveX * moveX + moveZ * moveZ;
    for (const obs of this.obstacles) {
      if (!obs.active || obs.kind === "mud") continue;
      const clearance = roverCollisionRadius + obs.radius;
      const fromX = this.x - obs.x;
      const fromZ = this.z - obs.z;
      const toX = nextX - obs.x;
      const toZ = nextZ - obs.z;
      const startDistance = Math.hypot(fromX, fromZ);
      const endDistance = Math.hypot(toX, toZ);
      if (moveLengthSq < 1e-10) continue;
      const projection = Math.max(
        0,
        Math.min(1, -(fromX * moveX + fromZ * moveZ) / moveLengthSq)
      );
      const closestX = fromX + moveX * projection;
      const closestZ = fromZ + moveZ * projection;
      const closestDistanceSq = closestX * closestX + closestZ * closestZ;
      if (startDistance <= clearance + 1e-3) {
        const movingOutward = endDistance > startDistance + 1e-3;
        const segmentInitiallyMovesAway = closestDistanceSq >= startDistance * startDistance - 1e-6;
        if (!movingOutward || !segmentInitiallyMovesAway) return obs;
        continue;
      }
      if (closestDistanceSq <= (clearance + 1e-3) * (clearance + 1e-3)) {
        return obs;
      }
    }
    return null;
  }
  measureTofDistanceMm() {
    let minMm = 1850;
    for (const obs of this.obstacles) {
      if (!obs.active || obs.kind === "mud") continue;
      const loc = this.worldToRoverLocal(obs.x, obs.z);
      if (loc.x > 0.06 && Math.abs(loc.z) < 0.23) {
        const mm = Math.max(40, Math.round((loc.x - 0.14 - obs.radius) * 1e3));
        if (mm < minMm) minMm = mm;
      }
    }
    return minMm;
  }
  planBypassAroundObstacle(obs) {
    const goingEast = this.sequenceIdx % 2 === 0;
    const dirX = goingEast ? 1 : -1;
    const rowZ = FIELD_ROW_Z[this.currentRow];
    const canGoPlus = rowZ + 0.26 <= 1.15;
    const canGoMinus = rowZ - 0.26 >= -1.15;
    let sideSign = 1;
    if (canGoPlus && canGoMinus) {
      sideSign = rowZ >= 0 ? -1 : 1;
    } else if (!canGoPlus) {
      sideSign = -1;
    } else {
      sideSign = 1;
    }
    const offsetZ = sideSign * (0.165 + obs.radius + 0.09);
    const clampX = (v) => Math.max(ROW_START_X + 0.04, Math.min(ROW_END_X - 0.04, v));
    const clampZ = (v) => Math.max(-1.2, Math.min(1.2, v));
    const pts = [
      { x: this.x, z: this.z },
      { x: clampX(obs.x - dirX * 0.42), z: clampZ(rowZ + offsetZ) },
      { x: clampX(obs.x + dirX * 0.42), z: clampZ(rowZ + offsetZ) },
      { x: clampX(obs.x + dirX * 0.58), z: rowZ }
    ];
    this.detourWaypoints = pts.slice(1);
    this.detourWaypointIdx = 0;
    this.activeDetourPath = pts;
    this.bypassedObstacleIds.add(obs.id);
    this.replanCount += 1;
    this.state = "REROUTING";
    this.toolFiring = false;
    this.sparkPhase = false;
    this.activeWeedLocal = null;
    const sideLabel = sideSign > 0 ? "south" : "north";
    const obsLabel = obs.kind === "rock" ? "boulder" : "crate";
    const reason = `Path replanned (#${this.replanCount}): ${Math.round(
      Math.abs(offsetZ) * 100
    )} cm ${sideLabel} furrow bypass around ${obsLabel}`;
    this.pathDecision = reason;
    this.statusNote = `${reason} (MaixSense ToF ${this.tofDistanceMm} mm).`;
    return reason;
  }
  findLookaheadWeedLocal(minX = 0.08, maxX = 0.68, maxLatZ = 0.28, filterRow) {
    let bestLoc = null;
    let bestDist = Infinity;
    for (const w of this.weeds) {
      if (w.eliminated) continue;
      if (filterRow !== void 0 && w.rowIndex !== filterRow) continue;
      const loc = this.worldToRoverLocal(w.x, w.z);
      if (loc.x >= minX && loc.x <= maxX && Math.abs(loc.z) <= maxLatZ) {
        const d = Math.hypot(loc.x - 0.22, loc.z);
        if (d < bestDist) {
          bestDist = d;
          bestLoc = loc;
        }
      }
    }
    return bestLoc;
  }
  checkMudPatch() {
    for (const obs of this.obstacles) {
      if (!obs.active || obs.kind !== "mud") continue;
      if (Math.hypot(this.x - obs.x, this.z - obs.z) <= obs.radius + 0.08) {
        return true;
      }
    }
    return false;
  }
  updateThermalAndCorner(dt, selectedTool) {
    const targetNozzle = this.toolFiring ? selectedTool === "flame" ? this.sparkPhase ? 240 : 535 : selectedTool === "laser" ? 165 : 78 : 31;
    const rate = this.toolFiring ? 3.2 : 0.85;
    this.nozzleTempC += (targetNozzle - this.nozzleTempC) * Math.min(1, dt * rate);
    const targetPi = this.running || this.controlMode !== "auto" ? 58.4 : 52.5;
    this.piTempC += (targetPi - this.piTempC) * Math.min(1, dt * 0.45);
    if (this.state === "REROUTING") {
      this.cornerStatus = "DYNAMIC_BYPASS";
    } else if (this.state === "OBSTACLE_HOLD" || this.tofDistanceMm <= 350) {
      this.cornerStatus = "OBSTACLE_STOP";
    } else if (this.state === "HEADLAND_TURN") {
      this.cornerStatus = "HEADLAND_TURN";
    } else if (this.inMudPatch) {
      this.cornerStatus = "MUD_SLIP_COMP";
    } else if (this.x > ROW_END_X - 0.28 || this.x < ROW_START_X + 0.28) {
      this.cornerStatus = "ROW_END_CORNER";
    } else {
      this.cornerStatus = "CLEAR_CORRIDOR";
    }
  }
  advanceWheelKinematics(dt) {
    const vLeft = this.linearVelMps - this.angularVelRadS * WHEEL_TRACK_M / 2;
    const vRight = this.linearVelMps + this.angularVelRadS * WHEEL_TRACK_M / 2;
    const slipBoost = this.inMudPatch ? 1.38 : 1;
    const dThetaLeft = vLeft * dt * slipBoost / WHEEL_RADIUS_M;
    const dThetaRight = vRight * dt * slipBoost / WHEEL_RADIUS_M;
    this.leftWheelAngle -= dThetaLeft;
    this.rightWheelAngle -= dThetaRight;
    this.leftEncoderTicks += Math.round(dThetaLeft / (Math.PI * 2) * TICKS_PER_REV);
    this.rightEncoderTicks += Math.round(dThetaRight / (Math.PI * 2) * TICKS_PER_REV);
    this.distanceTravelledM += Math.abs(this.linearVelMps * dt);
    this.recordTrailPoint();
  }
  checkCropCollisions(footprint) {
    let hitAny = false;
    for (const crop of this.crops) {
      if (crop.damaged) continue;
      const loc = this.worldToRoverLocal(crop.x, crop.z);
      const underWheelX = Math.abs(loc.x) < (footprint?.wheelHalfBase ?? 0.145);
      const underLeftOrRightWheelZ = Math.abs(Math.abs(loc.z) - (footprint?.wheelHalfTrack ?? 0.087)) < 0.04;
      if (underWheelX && underLeftOrRightWheelZ) {
        crop.damaged = true;
        this.score = Math.max(0, this.score - 40);
        hitAny = true;
      }
    }
    return hitAny;
  }
  damageNearestCropAt(localX, localZ, maxRadiusM = 0.72) {
    let best = null;
    let bestDistSq = maxRadiusM * maxRadiusM;
    for (const crop of this.crops) {
      if (crop.damaged) continue;
      const dx = crop.x - localX;
      const dz = crop.z - localZ;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = crop;
      }
    }
    if (!best) return null;
    best.damaged = true;
    this.score = Math.max(0, this.score - 25);
    return { cropId: best.id, x: best.x, z: best.z };
  }
  rechargeBattery(targetPct = 100) {
    this.batteryPct = Math.max(0, Math.min(100, targetPct));
    if (this.batteryPct > 22) {
      this.lowBatteryAlerted = false;
    }
    this.batteryPowerW = 8.4;
    this.batteryDrainPerMin = 0;
  }
  applyBatteryDynamics(dt, speedMps, turnRadS, firing, selectedTool, isCharging = false) {
    const events = {};
    this.batteryCharging = isCharging;
    if (isCharging) {
      this.batteryPowerW = 0;
      this.batteryDrainPerMin = 0;
      this.batteryPct = Math.min(100, Number((this.batteryPct + dt * 6.5).toFixed(2)));
      if (this.batteryPct > 25) {
        this.lowBatteryAlerted = false;
      }
      return events;
    }
    const absSpeed = Math.abs(speedMps);
    const absTurn = Math.abs(turnRadS);
    const traction = this.getEffectiveSoilTraction();
    const terrainFactor = (this.inMudPatch ? 1.45 : 1) * traction.rollingDragFactor;
    const toolLoadW = firing ? selectedTool === "laser" ? 44 * this.laserMetrics.beamPowerScale : selectedTool === "grinder" ? 34 : 20 : 0;
    const motionPowerW = (absSpeed * 52 + absSpeed * absSpeed * 26 + absTurn * 8.5) * terrainFactor;
    const totalPowerW = 8.4 + motionPowerW + toolLoadW;
    this.batteryPowerW = Math.round(totalPowerW * 10) / 10;
    const biomeBatEff = Math.max(0.52, this.biomeProfile.batteryEfficiencyFactor);
    const rawPctPerSec = absSpeed < 0.015 && absTurn < 0.04 && !firing ? 0.015 : 0.02 + (absSpeed * 1.45 + absSpeed * absSpeed * 0.65 + absTurn * 0.22) * terrainFactor + (firing ? 0.35 : 0);
    const pctPerSec = rawPctPerSec / biomeBatEff;
    this.batteryDrainPerMin = Number((pctPerSec * 60).toFixed(1));
    this.batteryPct = Math.max(0, Number((this.batteryPct - pctPerSec * dt).toFixed(2)));
    if (this.batteryPct <= 20 && !this.lowBatteryAlerted) {
      this.lowBatteryAlerted = true;
      events.lowBatteryAlert = {
        batteryPct: Math.round(this.batteryPct * 10) / 10,
        speedCmS: Math.round(absSpeed * 100),
        powerW: this.batteryPowerW
      };
    }
    return events;
  }
  syncExternalMotionBattery(dt, speedMps, firing, isCharging, selectedTool) {
    const clampedDt = Math.min(0.05, Math.max(1e-3, dt));
    this.linearVelMps = speedMps;
    this.toolFiring = firing;
    return this.applyBatteryDynamics(clampedDt, speedMps, 0, firing, selectedTool, isCharging);
  }
  step(dt, installed, selectedTool, manualInput, externalMotion) {
    const clampedDt = Math.min(0.05, Math.max(1e-3, dt));
    const events = this.stepInternal(clampedDt, installed, selectedTool, manualInput, externalMotion);
    if (externalMotion) return events;
    const batEvents = this.applyBatteryDynamics(
      clampedDt,
      this.linearVelMps,
      this.angularVelRadS,
      this.toolFiring,
      selectedTool,
      false
    );
    if (batEvents.lowBatteryAlert) {
      events.lowBatteryAlert = batEvents.lowBatteryAlert;
    }
    return events;
  }
  stepInternal(clampedDt, installed, selectedTool, manualInput, externalMotion) {
    const events = {};
    this.particleCooldown = Math.max(0, this.particleCooldown - clampedDt);
    const hasImuTof = installed.has("imu_tof");
    const hasCamera = installed.has("maixsense_cam");
    const hasTool = installed.has("estop_tool");
    this.tofDistanceMm = hasImuTof ? this.measureTofDistanceMm() : 1999;
    this.inMudPatch = this.checkMudPatch();
    if (this.state === "ESTOP") {
      this.linearVelMps = 0;
      this.angularVelRadS = 0;
      this.toolFiring = false;
      this.sparkPhase = false;
      this.updateThermalAndCorner(clampedDt, selectedTool);
      return events;
    }
    if (this.controlMode !== "auto") {
      this.missionTimeS += clampedDt;
      const throttle = (manualInput.forward ? 1 : 0) - (manualInput.backward ? 1 : 0);
      const steer = (manualInput.left ? 1 : 0) - (manualInput.right ? 1 : 0);
      const mudFactor = this.inMudPatch ? 0.56 : 1;
      const traction = this.getEffectiveSoilTraction();
      const weatherWindDrag = this.weatherConfig.enabled ? Math.max(0.74, 1 - this.weatherConfig.windSpeedKmh / 45 * 0.18) : 1;
      const maxSpeed = 0.58 * mudFactor * traction.tractionMultiplier * weatherWindDrag;
      const maxTurn = 1.95 * (0.72 + traction.tractionMultiplier * 0.28);
      const assistedClearanceMm = this.controlMode === "assisted" ? 520 : 240;
      const tofNearObstacle = hasImuTof && this.tofDistanceMm <= assistedClearanceMm && throttle > 0;
      const targetLin = tofNearObstacle ? 0 : throttle * maxSpeed;
      const targetAng = steer * maxTurn;
      const accelResponse = 5 + traction.tractionMultiplier * 3.5;
      let nextHeading;
      let nextX;
      let nextZ;
      if (externalMotion) {
        this.linearVelMps = externalMotion.linearVelMps;
        this.angularVelRadS = externalMotion.angularVelRadS;
        nextHeading = normalizeAngleRad(externalMotion.headingRad);
        nextX = Math.max(-33, Math.min(33, externalMotion.x));
        nextZ = Math.max(-18, Math.min(39, externalMotion.z));
      } else {
        this.linearVelMps += (targetLin - this.linearVelMps) * Math.min(1, clampedDt * accelResponse);
        this.angularVelRadS += (targetAng - this.angularVelRadS) * Math.min(1, clampedDt * (6.5 + traction.tractionMultiplier * 3.5));
        const crosswindDrift = Math.abs(this.linearVelMps) > 0.02 ? this.getCrosswindYawRateRadS(this.headingRad, traction.tractionMultiplier) : 0;
        nextHeading = normalizeAngleRad(this.headingRad + (this.angularVelRadS + crosswindDrift) * clampedDt);
        nextX = Math.max(-33, Math.min(33, this.x + Math.cos(nextHeading) * this.linearVelMps * clampedDt));
        nextZ = Math.max(-18, Math.min(39, this.z - Math.sin(nextHeading) * this.linearVelMps * clampedDt));
      }
      const physicalCollision = this.detectSolidObstacleCollision(nextX, nextZ, externalMotion?.footprint?.radius);
      const proximityObstacle = !physicalCollision && tofNearObstacle ? this.findNearestBlockingObstacle(0.55, true) : null;
      const blockedObstacle = physicalCollision ?? proximityObstacle;
      this.headingRad = nextHeading;
      if (blockedObstacle) {
        this.linearVelMps = 0;
        this.state = "OBSTACLE_HOLD";
        this.collisionHalted = Boolean(physicalCollision);
        const obsLabel = this.formatObstacleLabel(blockedObstacle.kind);
        const distMm = Math.max(
          0,
          Math.round((Math.hypot(this.x - blockedObstacle.x, this.z - blockedObstacle.z) - 0.15 - blockedObstacle.radius) * 1e3)
        );
        this.lastCollisionLabel = physicalCollision ? obsLabel : `Proximity stop: ${obsLabel}`;
        this.pathDecision = physicalCollision ? `Path Blocked: physical collision with ${obsLabel} (${distMm} mm)` : `${this.controlMode === "assisted" ? "Assisted" : "Manual"} proximity stop: ${obsLabel} inside the ${assistedClearanceMm} mm sensor envelope.`;
        this.statusNote = physicalCollision ? `PHYSICAL COLLISION \u2014 Rover halted at ${obsLabel} (${distMm} mm). Reverse (S) or clear obstacle.` : `PROXIMITY STOP \u2014 ${obsLabel} detected by simulated ToF. Review clearance, then steer around or reverse.`;
        if (physicalCollision && this.latchedCollisionObsId !== blockedObstacle.id) {
          this.latchedCollisionObsId = blockedObstacle.id;
          this.collisionCount += 1;
          events.obstacleTriggered = true;
          events.obstacleCollision = {
            obstacleId: blockedObstacle.id,
            kind: blockedObstacle.kind,
            label: obsLabel,
            distanceMm: distMm,
            mode: this.controlMode,
            x: blockedObstacle.x,
            z: blockedObstacle.z
          };
        }
      } else {
        this.x = nextX;
        this.z = nextZ;
        this.advanceWheelKinematics(clampedDt);
        this.collisionHalted = false;
        this.latchedCollisionObsId = null;
        this.state = Math.abs(this.linearVelMps) > 0.02 || Math.abs(this.angularVelRadS) > 0.05 ? "NAVIGATING_ROW" : "IDLE";
      }
      if (this.checkCropCollisions(externalMotion?.footprint)) {
        events.cropHit = true;
        this.statusNote = "Crop contact warning! Keep crop stems centered under the arch.";
      }
      this.toolFiring = false;
      this.sparkPhase = false;
      this.activeWeedLocal = this.findLookaheadWeedLocal(0.08, 0.7, 0.28);
      if (manualInput.fire && hasTool) {
        this.toolFiring = true;
        let closest = null;
        let closestScore = 999;
        for (const w of this.weeds) {
          if (w.eliminated) continue;
          const loc = this.worldToRoverLocal(w.x, w.z);
          if (selectedTool === "flame") {
            if (loc.x >= 0.1 && loc.x <= 0.48 && Math.abs(loc.z) <= 0.22) {
              const d = Math.hypot(loc.x - 0.28, loc.z);
              if (d < closestScore) {
                closestScore = d;
                closest = w;
              }
            }
          } else {
            const d = Math.hypot(loc.x - 0.06, loc.z);
            if (d < 0.26 && d < closestScore) {
              closestScore = d;
              closest = w;
            }
          }
        }
        if (closest) {
          this.activeWeedLocal = this.worldToRoverLocal(closest.x, closest.z);
          const laserGain = selectedTool === "laser" ? this.laserMetrics.treatmentRateMultiplier : 1;
          closest.treatProgress = Math.min(1, closest.treatProgress + clampedDt * 1.9 * laserGain);
          if (this.particleCooldown <= 0) {
            events.treatmentTick = { x: closest.x, z: closest.z, tool: selectedTool };
            this.particleCooldown = selectedTool === "laser" ? Math.max(0.045, Math.min(0.14, this.laserCalibration.pulseDurationMs / 1e3)) : 0.09;
          }
          if (closest.treatProgress >= 1) {
            closest.eliminated = true;
            this.score += 100;
            events.weedEliminated = { x: closest.x, z: closest.z, tool: selectedTool };
            this.statusNote = `Eliminated Weed #${closest.id} via ${selectedTool.toUpperCase()}!`;
          }
        } else if (this.particleCooldown <= 0) {
          const fx = this.x + Math.cos(this.headingRad) * (selectedTool === "flame" ? 0.3 : 0.06);
          const fz = this.z - Math.sin(this.headingRad) * (selectedTool === "flame" ? 0.3 : 0.06);
          events.treatmentTick = { x: fx, z: fz, tool: selectedTool };
          this.particleCooldown = 0.14;
        }
      } else if (manualInput.fire && !hasTool) {
        this.statusNote = "Nav-Only build: install Flame Turret in Workshop to treat weeds.";
      }
      this.updateThermalAndCorner(clampedDt, selectedTool);
      return events;
    }
    if (!this.running || this.state === "IDLE" || this.state === "PAUSED" || this.state === "DONE") {
      this.linearVelMps = 0;
      this.angularVelRadS = 0;
      this.toolFiring = false;
      this.sparkPhase = false;
      this.updateThermalAndCorner(clampedDt, selectedTool);
      return events;
    }
    this.missionTimeS += clampedDt;
    if (this.state === "OBSTACLE_HOLD") {
      this.linearVelMps = 0;
      this.angularVelRadS = 0;
      this.toolFiring = false;
      this.sparkPhase = false;
      const stillBlocking = this.findNearestBlockingObstacle(0.42, true) ?? this.detectSolidObstacleCollision(
        this.x + Math.cos(this.headingRad) * 0.05,
        this.z - Math.sin(this.headingRad) * 0.05
      );
      if (!stillBlocking && this.tofDistanceMm > 380) {
        this.state = "NAVIGATING_ROW";
        this.collisionHalted = false;
        this.latchedCollisionObsId = null;
        this.pathDecision = `Resumed Row ${this.currentRow + 1} tracking`;
        this.statusNote = "Obstacle cleared \u2014 resuming closed-loop row tracking.";
      }
      this.updateThermalAndCorner(clampedDt, selectedTool);
      return events;
    }
    if (this.state === "NAVIGATING_ROW") {
      const blocking = this.findNearestBlockingObstacle(
        this.obstaclePolicy === "reroute" ? 0.6 : 0.42
      );
      if (blocking) {
        if (this.obstaclePolicy === "reroute" && hasImuTof) {
          const reason = this.planBypassAroundObstacle(blocking);
          events.pathReplanned = { reason };
          this.updateThermalAndCorner(clampedDt, selectedTool);
          return events;
        }
        const bumperDistM = Math.hypot(this.x - blocking.x, this.z - blocking.z) - 0.165 - blocking.radius;
        if (bumperDistM <= 0.08 || hasImuTof && this.tofDistanceMm <= 260) {
          const obsLabel = this.formatObstacleLabel(blocking.kind);
          const distMm = Math.max(0, Math.round(bumperDistM * 1e3));
          this.state = "OBSTACLE_HOLD";
          this.collisionHalted = true;
          this.lastCollisionLabel = obsLabel;
          this.linearVelMps = 0;
          this.angularVelRadS = 0;
          this.toolFiring = false;
          this.sparkPhase = false;
          this.pathDecision = `Path Blocked: halted at ${obsLabel} (${distMm} mm)`;
          this.statusNote = `PATH BLOCKED \u2014 Rover halted at ${obsLabel} (${distMm} mm). Click Bypass (Reroute) or Clear Obstacle.`;
          if (this.latchedCollisionObsId !== blocking.id) {
            this.latchedCollisionObsId = blocking.id;
            this.collisionCount += 1;
            events.obstacleTriggered = true;
            events.obstacleCollision = {
              obstacleId: blocking.id,
              kind: blocking.kind,
              label: obsLabel,
              distanceMm: distMm,
              mode: "auto",
              x: blocking.x,
              z: blocking.z
            };
          }
          this.updateThermalAndCorner(clampedDt, selectedTool);
          return events;
        }
      }
    }
    if (this.state === "REROUTING") {
      this.toolFiring = false;
      this.sparkPhase = false;
      if (this.detourWaypointIdx >= this.detourWaypoints.length) {
        this.activeDetourPath = [];
        this.detourWaypoints = [];
        this.detourWaypointIdx = 0;
        this.state = "NAVIGATING_ROW";
        this.pathDecision = `Rejoined Row ${this.currentRow + 1} centerline after bypass`;
        this.statusNote = `Obstacle bypassed safely \u2014 rejoined Row ${this.currentRow + 1}.`;
        this.updateThermalAndCorner(clampedDt, selectedTool);
        return events;
      }
      const wp = this.detourWaypoints[this.detourWaypointIdx];
      const dx = wp.x - this.x;
      const dz = wp.z - this.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.025) {
        this.detourWaypointIdx += 1;
        this.updateThermalAndCorner(clampedDt, selectedTool);
        return events;
      }
      const desiredHeading = Math.atan2(-dz, dx);
      const headingErr = normalizeAngleRad(desiredHeading - this.headingRad);
      this.angularVelRadS = Math.max(-2.1, Math.min(2.1, headingErr * 4.8));
      const turnSlowdown = Math.max(0, 1 - Math.abs(headingErr) / 0.22);
      const mudFactor = this.inMudPatch ? 0.6 : 1;
      const traction = this.getEffectiveSoilTraction();
      const windDrag = this.weatherConfig.enabled ? Math.max(0.76, 1 - this.weatherConfig.windSpeedKmh / 45 * 0.16) : 1;
      this.linearVelMps = Math.min(0.36 * turnSlowdown, dist / clampedDt) * mudFactor * traction.tractionMultiplier * windDrag;
      const crosswindDrift = this.getCrosswindYawRateRadS(
        this.headingRad,
        traction.tractionMultiplier
      );
      const nextHeading = normalizeAngleRad(
        this.headingRad + (this.angularVelRadS + crosswindDrift) * clampedDt
      );
      const nextX = this.x + Math.cos(nextHeading) * this.linearVelMps * clampedDt;
      const nextZ = this.z - Math.sin(nextHeading) * this.linearVelMps * clampedDt;
      const hitObs = this.detectSolidObstacleCollision(nextX, nextZ);
      if (hitObs) {
        const obsLabel = this.formatObstacleLabel(hitObs.kind);
        this.state = "OBSTACLE_HOLD";
        this.collisionHalted = true;
        this.lastCollisionLabel = obsLabel;
        this.linearVelMps = 0;
        this.angularVelRadS = 0;
        this.pathDecision = `Path Blocked during bypass: collision with ${obsLabel}`;
        this.statusNote = `PATH BLOCKED \u2014 Collision with ${obsLabel} during bypass. Clear obstacle to resume.`;
        if (this.latchedCollisionObsId !== hitObs.id) {
          this.latchedCollisionObsId = hitObs.id;
          this.collisionCount += 1;
          events.obstacleTriggered = true;
          events.obstacleCollision = {
            obstacleId: hitObs.id,
            kind: hitObs.kind,
            label: obsLabel,
            distanceMm: 0,
            mode: "auto",
            x: hitObs.x,
            z: hitObs.z
          };
        }
        this.updateThermalAndCorner(clampedDt, selectedTool);
        return events;
      }
      this.headingRad = nextHeading;
      this.x = nextX;
      this.z = nextZ;
      this.advanceWheelKinematics(clampedDt);
      this.activeDetourPath = [
        { x: this.x, z: this.z },
        ...this.detourWaypoints.slice(this.detourWaypointIdx)
      ];
      this.updateThermalAndCorner(clampedDt, selectedTool);
      return events;
    }
    if (this.state === "NAVIGATING_ROW") {
      this.toolFiring = false;
      this.sparkPhase = false;
      const goingEast = this.sequenceIdx % 2 === 0;
      const targetHeading = goingEast ? 0 : Math.PI;
      const targetZ = FIELD_ROW_Z[this.currentRow];
      const endX = goingEast ? ROW_END_X : ROW_START_X;
      const zErr = targetZ - this.z;
      const lateralSteer = goingEast ? -zErr * 1.65 : zErr * 1.65;
      const traction = this.getEffectiveSoilTraction();
      const mudSlipYaw = this.inMudPatch ? Math.sin(this.missionTimeS * 7.5) * 0.14 : traction.soilTractionPct < 75 ? Math.sin(this.missionTimeS * 6.2) * ((75 - traction.soilTractionPct) / 100) * 0.18 : 0;
      const crosswindDrift = this.getCrosswindYawRateRadS(
        this.headingRad,
        traction.tractionMultiplier
      );
      const desiredHeading = normalizeAngleRad(
        targetHeading + Math.max(-0.28, Math.min(0.28, lateralSteer))
      );
      const headingErr = normalizeAngleRad(desiredHeading - this.headingRad);
      this.angularVelRadS = Math.max(-1.7, Math.min(1.7, headingErr * (hasImuTof ? 4.4 : 2.2))) + mudSlipYaw + crosswindDrift;
      const windDrag = this.weatherConfig.enabled ? Math.max(0.76, 1 - this.weatherConfig.windSpeedKmh / 45 * 0.16) : 1;
      this.linearVelMps = (this.inMudPatch ? 0.25 : 0.43) * traction.tractionMultiplier * windDrag;
      const nextHeading = normalizeAngleRad(this.headingRad + this.angularVelRadS * clampedDt);
      const nextX = this.x + Math.cos(nextHeading) * this.linearVelMps * clampedDt;
      const nextZ = this.z - Math.sin(nextHeading) * this.linearVelMps * clampedDt;
      const hitObs = this.detectSolidObstacleCollision(nextX, nextZ);
      if (hitObs) {
        const obsLabel = this.formatObstacleLabel(hitObs.kind);
        this.state = "OBSTACLE_HOLD";
        this.collisionHalted = true;
        this.lastCollisionLabel = obsLabel;
        this.linearVelMps = 0;
        this.angularVelRadS = 0;
        this.pathDecision = `Path Blocked: collision with ${obsLabel}`;
        this.statusNote = `PATH BLOCKED \u2014 Rover halted after hitting ${obsLabel}. Click Bypass or Clear Obstacle.`;
        if (this.latchedCollisionObsId !== hitObs.id) {
          this.latchedCollisionObsId = hitObs.id;
          this.collisionCount += 1;
          events.obstacleTriggered = true;
          events.obstacleCollision = {
            obstacleId: hitObs.id,
            kind: hitObs.kind,
            label: obsLabel,
            distanceMm: 0,
            mode: "auto",
            x: hitObs.x,
            z: hitObs.z
          };
        }
        this.updateThermalAndCorner(clampedDt, selectedTool);
        return events;
      }
      this.headingRad = nextHeading;
      this.x = nextX;
      this.z = nextZ;
      this.advanceWheelKinematics(clampedDt);
      if (this.inMudPatch) {
        this.pathDecision = `Mud traction slip on Row ${this.currentRow + 1} \u2014 IMU yaw PID active`;
      }
      this.activeWeedLocal = hasCamera ? this.findLookaheadWeedLocal(0.1, 0.72, 0.25, this.currentRow) : null;
      if (hasCamera) {
        for (const weed of this.weeds) {
          if (weed.eliminated || weed.rowIndex !== this.currentRow) continue;
          const loc = this.worldToRoverLocal(weed.x, weed.z);
          const inTargetZone = selectedTool === "flame" ? loc.x >= 0.2 && loc.x <= 0.36 && Math.abs(loc.z) <= 0.19 : loc.x >= 0 && loc.x <= 0.18 && Math.abs(loc.z) <= 0.19;
          if (inTargetZone && hasTool) {
            this.activeWeedId = weed.id;
            this.activeWeedLocal = loc;
            this.state = "STOP_SCAN";
            this.stateTimer = 0.26;
            this.linearVelMps = 0;
            this.angularVelRadS = 0;
            this.statusNote = `Gantry RGB cam locked Weed #${weed.id} \u2014 servo rotating tank & nozzle.`;
            if (selectedTool === "flame") {
              events.arcIgnite = true;
            }
            this.updateThermalAndCorner(clampedDt, selectedTool);
            return events;
          }
        }
      }
      const reachedEnd = goingEast ? this.x >= endX : this.x <= endX;
      if (reachedEnd) {
        this.x = endX;
        this.linearVelMps = 0;
        this.angularVelRadS = 0;
        this.activeWeedLocal = null;
        if (this.sequenceIdx >= this.rowSequence.length - 1) {
          this.state = "DONE";
          this.running = false;
          this.score += 250;
          this.pathDecision = `Mission complete (${this.replanCount} dynamic path reroutes)`;
          this.statusNote = `Mission Complete! Weeded ${CROP_FIELD_BY_ID[this.fieldType].name} with ${this.replanCount} live obstacle bypasses.`;
          events.missionComplete = true;
          this.updateThermalAndCorner(clampedDt, selectedTool);
          return events;
        }
        const nextRowIdx = this.rowSequence[this.sequenceIdx + 1];
        this.turnStage = "ROTATE_1";
        this.turnTargetZ = FIELD_ROW_Z[nextRowIdx];
        this.turnTargetHeading = this.turnTargetZ > this.z ? -Math.PI / 2 : Math.PI / 2;
        this.state = "HEADLAND_TURN";
        this.pathDecision = `Headland U-turn: Row ${this.currentRow + 1} \u2192 Row ${nextRowIdx + 1}`;
        this.statusNote = `Row ${this.currentRow + 1} complete \u2014 starting 3-stage IMU headland turn to Row ${nextRowIdx + 1}.`;
      }
      this.updateThermalAndCorner(clampedDt, selectedTool);
      return events;
    }
    if (this.state === "STOP_SCAN") {
      this.linearVelMps = 0;
      this.angularVelRadS = 0;
      this.toolFiring = selectedTool === "flame";
      this.sparkPhase = selectedTool === "flame";
      this.stateTimer -= clampedDt;
      if (this.stateTimer <= 0) {
        this.state = "TREATMENT_HOOK";
        this.sparkPhase = false;
        this.stateTimer = selectedTool === "flame" ? 0.78 : selectedTool === "laser" ? Number((0.52 / this.laserMetrics.treatmentRateMultiplier).toFixed(3)) : 0.74;
        const w = this.weeds.find((item) => item.id === this.activeWeedId);
        if (w) {
          this.activeWeedLocal = this.worldToRoverLocal(w.x, w.z);
        }
        this.statusNote = selectedTool === "flame" ? `Spur-gear turret aimed \u2014 scorching Weed #${this.activeWeedId} with forward butane jet!` : `Stationary TREATMENT_HOOK active (${selectedTool.toUpperCase()}) on Weed #${this.activeWeedId}.`;
      }
      this.updateThermalAndCorner(clampedDt, selectedTool);
      return events;
    }
    if (this.state === "TREATMENT_HOOK") {
      this.linearVelMps = 0;
      this.angularVelRadS = 0;
      this.toolFiring = true;
      this.sparkPhase = false;
      const weed = this.weeds.find((item) => item.id === this.activeWeedId);
      if (!weed || weed.eliminated) {
        this.toolFiring = false;
        this.state = "NAVIGATING_ROW";
        this.updateThermalAndCorner(clampedDt, selectedTool);
        return events;
      }
      this.activeWeedLocal = this.worldToRoverLocal(weed.x, weed.z);
      const totalDur = selectedTool === "flame" ? 0.78 : selectedTool === "laser" ? Number((0.52 / this.laserMetrics.treatmentRateMultiplier).toFixed(3)) : 0.74;
      this.stateTimer -= clampedDt;
      weed.treatProgress = Math.max(0, Math.min(1, 1 - this.stateTimer / totalDur));
      if (this.particleCooldown <= 0) {
        events.treatmentTick = { x: weed.x, z: weed.z, tool: selectedTool };
        this.particleCooldown = selectedTool === "laser" ? Math.max(0.045, Math.min(0.14, this.laserCalibration.pulseDurationMs / 1e3)) : 0.075;
      }
      if (this.stateTimer <= 0) {
        weed.eliminated = true;
        weed.treatProgress = 1;
        this.toolFiring = false;
        this.activeWeedId = null;
        this.activeWeedLocal = null;
        this.score += 100;
        events.weedEliminated = { x: weed.x, z: weed.z, tool: selectedTool };
        this.state = "NAVIGATING_ROW";
        this.statusNote = `Weed #${weed.id} eliminated \u2014 valve closed, resuming Row ${this.currentRow + 1}.`;
      }
      this.updateThermalAndCorner(clampedDt, selectedTool);
      return events;
    }
    if (this.state === "HEADLAND_TURN") {
      this.toolFiring = false;
      this.sparkPhase = false;
      this.activeWeedLocal = null;
      const turnRate = 1.65;
      if (this.turnStage === "ROTATE_1") {
        const err = normalizeAngleRad(this.turnTargetHeading - this.headingRad);
        if (Math.abs(err) <= 0.04) {
          this.headingRad = this.turnTargetHeading;
          this.angularVelRadS = 0;
          this.turnStage = "CROSS_GAP";
          const nextRowIdx = this.rowSequence[this.sequenceIdx + 1];
          this.statusNote = `Headland Stage 2/3: Crossing headland apron to Row ${nextRowIdx + 1}.`;
        } else {
          this.angularVelRadS = Math.sign(err) * Math.min(turnRate, Math.abs(err) * 4.5 + 0.35);
          this.headingRad = normalizeAngleRad(this.headingRad + this.angularVelRadS * clampedDt);
          this.linearVelMps = 0;
          this.advanceWheelKinematics(clampedDt);
        }
      } else if (this.turnStage === "CROSS_GAP") {
        const dz = this.turnTargetZ - this.z;
        if (Math.abs(dz) <= 0.018) {
          this.z = this.turnTargetZ;
          this.linearVelMps = 0;
          this.sequenceIdx += 1;
          this.currentRow = this.rowSequence[this.sequenceIdx];
          this.turnTargetHeading = this.sequenceIdx % 2 === 0 ? 0 : Math.PI;
          this.turnStage = "ROTATE_2";
          this.statusNote = `Headland Stage 3/3: Aligning 90\xB0 into Row ${this.currentRow + 1}.`;
        } else {
          const dirZ = Math.sign(dz);
          this.linearVelMps = 0.34;
          this.angularVelRadS = 0;
          this.z += dirZ * this.linearVelMps * clampedDt;
          this.advanceWheelKinematics(clampedDt);
        }
      } else {
        const err = normalizeAngleRad(this.turnTargetHeading - this.headingRad);
        if (Math.abs(err) <= 0.04) {
          this.headingRad = this.turnTargetHeading;
          this.angularVelRadS = 0;
          this.state = "NAVIGATING_ROW";
          this.pathDecision = `Tracking Row ${this.currentRow + 1} (${this.sequenceIdx % 2 === 0 ? "East" : "West"} pass)`;
          this.statusNote = `Aligned on Row ${this.currentRow + 1} \u2014 tracking crop corridor.`;
        } else {
          this.angularVelRadS = Math.sign(err) * Math.min(turnRate, Math.abs(err) * 4.5 + 0.35);
          this.headingRad = normalizeAngleRad(this.headingRad + this.angularVelRadS * clampedDt);
          this.linearVelMps = 0;
          this.advanceWheelKinematics(clampedDt);
        }
      }
      this.updateThermalAndCorner(clampedDt, selectedTool);
      return events;
    }
    this.updateThermalAndCorner(clampedDt, selectedTool);
    return events;
  }
  isToolFiring() {
    return this.toolFiring;
  }
  isSparkPhase() {
    return this.sparkPhase;
  }
  getPathVisualization() {
    return {
      nominalPath: this.nominalPath,
      activeDetourPath: this.activeDetourPath,
      drivenTrail: this.drivenTrail,
      isRerouting: this.state === "REROUTING"
    };
  }
  getCameraViewEntities() {
    const spec = CROP_FIELD_BY_ID[this.fieldType];
    const items = [];
    for (const c of this.crops) {
      const loc = this.worldToRoverLocal(c.x, c.z);
      if (loc.x >= 0.02 && loc.x <= 1.65 && Math.abs(loc.z) <= 0.8) {
        const conf = 91 + c.id * 7 % 8;
        items.push({
          id: c.id,
          kind: "crop",
          label: spec.modelClass,
          confidence: conf,
          worldX: c.x,
          worldY: 0.075,
          worldZ: c.z,
          localX: loc.x,
          localZ: loc.z,
          distanceM: Math.hypot(loc.x, loc.z),
          targeted: false
        });
      }
    }
    for (const w of this.weeds) {
      if (w.eliminated) continue;
      const loc = this.worldToRoverLocal(w.x, w.z);
      if (loc.x >= 0.02 && loc.x <= 1.55 && Math.abs(loc.z) <= 0.72) {
        const conf = 88 + w.id * 11 % 10;
        const isTargeted = this.activeWeedId === w.id || this.activeWeedLocal !== null && Math.hypot(loc.x - this.activeWeedLocal.x, loc.z - this.activeWeedLocal.z) < 0.05;
        items.push({
          id: w.id,
          kind: "weed",
          label: w.weedClass,
          confidence: conf,
          worldX: w.x,
          worldY: 0.032,
          worldZ: w.z,
          localX: loc.x,
          localZ: loc.z,
          distanceM: Math.hypot(loc.x, loc.z),
          targeted: isTargeted
        });
      }
    }
    for (const obs of this.obstacles) {
      if (!obs.active) continue;
      const loc = this.worldToRoverLocal(obs.x, obs.z);
      if (loc.x >= 0.05 && loc.x <= 1.9 && Math.abs(loc.z) <= 0.85) {
        items.push({
          id: 900 + obs.id,
          kind: "obstacle",
          label: obs.kind === "rock" ? "field_rock" : obs.kind === "mud" ? "mud_slip_zone" : "obstacle_crate",
          confidence: obs.kind === "mud" ? 92 : 99,
          worldX: obs.x,
          worldY: obs.kind === "mud" ? 0.02 : 0.1,
          worldZ: obs.z,
          localX: loc.x,
          localZ: loc.z,
          distanceM: Math.hypot(loc.x, loc.z),
          targeted: false
        });
      }
    }
    items.sort((a, b) => b.localX - a.localX);
    return items;
  }
  getFieldAnalyticsSnapshot() {
    const plotAreaM2 = 3 * 2.4;
    const rowAreaM2 = plotAreaM2 / FIELD_ROW_Z.length;
    const totalWeeds = this.weeds.length;
    const eliminatedWeeds = this.weeds.filter((w) => w.eliminated).length;
    const remainingWeeds = Math.max(0, totalWeeds - eliminatedWeeds);
    const cropsSafe = this.crops.filter((c) => !c.damaged).length;
    const cropsSafePct = this.crops.length > 0 ? Math.round(cropsSafe / this.crops.length * 100) : 100;
    const rowMetrics = FIELD_ROW_Z.map((_, idx) => {
      const rowWeeds = this.weeds.filter((w) => w.rowIndex === idx);
      const elim = rowWeeds.filter((w) => w.eliminated).length;
      const rem = rowWeeds.length - elim;
      return {
        rowLabel: `Row ${idx + 1}`,
        remainingPerM2: Math.round(rem / rowAreaM2 * 100) / 100,
        clearedPerM2: Math.round(elim / rowAreaM2 * 100) / 100,
        totalWeeds: rowWeeds.length,
        eliminatedWeeds: elim
      };
    });
    const speciesMap = /* @__PURE__ */ new Map();
    for (const w of this.weeds) {
      const cur = speciesMap.get(w.weedClass) ?? { remaining: 0, cleared: 0 };
      if (w.eliminated) cur.cleared += 1;
      else cur.remaining += 1;
      speciesMap.set(w.weedClass, cur);
    }
    const speciesCounts = Array.from(speciesMap.entries()).map(([species, counts]) => ({
      species,
      remaining: counts.remaining,
      cleared: counts.cleared
    }));
    return {
      fieldType: this.fieldType,
      plotAreaM2,
      totalWeeds,
      eliminatedWeeds,
      remainingWeeds,
      totalDensityPerM2: Math.round(totalWeeds / plotAreaM2 * 100) / 100,
      remainingDensityPerM2: Math.round(remainingWeeds / plotAreaM2 * 100) / 100,
      clearedDensityPerM2: Math.round(eliminatedWeeds / plotAreaM2 * 100) / 100,
      cropsSafePct,
      rowMetrics,
      speciesCounts
    };
  }
  getHudSnapshot(phase, installed, selectedTool, canDeploy, turretYawDeg = 0) {
    const weedsEliminated = this.weeds.filter((w) => w.eliminated).length;
    const cropsSafe = this.crops.filter((c) => !c.damaged).length;
    const headingDeg = (Math.round(-this.headingRad * 180 / Math.PI) % 360 + 360) % 360;
    let activeWeedDistCm = null;
    for (const w of this.weeds) {
      if (w.eliminated) continue;
      const d = Math.hypot(w.x - this.x, w.z - this.z) * 100;
      if (activeWeedDistCm === null || d < activeWeedDistCm) {
        activeWeedDistCm = Math.round(d);
      }
    }
    const activeSolidObstacles = this.obstacles.filter((o) => o.active && o.kind !== "mud").length;
    const traction = this.getEffectiveSoilTraction();
    const suitability = evaluateCropSuitability(this.fieldType, this.biomeProfile);
    return {
      phase,
      fieldType: this.fieldType,
      controlMode: this.controlMode,
      roverState: this.state,
      obstaclePolicy: this.obstaclePolicy,
      pathPattern: this.pathPattern,
      installedCount: installed.size,
      totalParts: 13,
      selectedTool,
      canDeploy,
      hasImuTof: installed.has("imu_tof"),
      hasCamera: installed.has("maixsense_cam"),
      hasTool: installed.has("estop_tool"),
      hasMaixSense: installed.has("maixsense_a075v"),
      hasThermal: installed.has("thermal_sensor"),
      hasCornerGuard: installed.has("corner_guard"),
      speedCmS: Math.round(Math.abs(this.linearVelMps) * 100),
      headingDeg,
      leftEncoderTicks: this.leftEncoderTicks,
      rightEncoderTicks: this.rightEncoderTicks,
      tofDistanceMm: this.tofDistanceMm,
      nozzleTempC: Math.round(this.nozzleTempC),
      piTempC: Math.round(this.piTempC * 10) / 10,
      cornerStatus: this.cornerStatus,
      turretYawDeg: Math.round(turretYawDeg),
      currentRow: this.currentRow + 1,
      totalRows: FIELD_ROW_Z.length,
      weedsEliminated,
      totalWeeds: this.weeds.length,
      cropsSafe,
      totalCrops: this.crops.length,
      distanceTravelledM: this.distanceTravelledM,
      missionTimeS: this.missionTimeS,
      score: this.score,
      obstacleActive: activeSolidObstacles > 0,
      activeObstacleCount: this.obstacles.filter((o) => o.active).length,
      collisionHalted: this.collisionHalted || this.state === "OBSTACLE_HOLD",
      collisionCount: this.collisionCount,
      lastCollisionLabel: this.lastCollisionLabel,
      replanCount: this.replanCount,
      inMudPatch: this.inMudPatch,
      pathDecision: this.pathDecision,
      toolFiring: this.toolFiring,
      activeWeedDistCm,
      statusNote: this.statusNote,
      batteryPct: Number(this.batteryPct.toFixed(1)),
      batteryVoltageV: Number(
        Math.max(
          9.4,
          11.1 + this.batteryPct / 100 * 1.5 - this.biomeProfile.batteryVoltageSagV
        ).toFixed(2)
      ),
      batteryPowerW: this.batteryPowerW,
      batteryDrainPerMin: this.batteryDrainPerMin,
      batteryCharging: this.batteryCharging,
      lowBatteryAlert: this.batteryPct <= 20,
      soilTractionPct: traction.soilTractionPct,
      effectiveMoisturePct: traction.effectiveMoisturePct,
      slipRiskLabel: traction.slipRiskLabel,
      biomeRegionName: this.biomeProfile.region.name,
      biomeTempC: this.biomeProfile.temperatureC,
      biomeRainfallMmHr: this.biomeProfile.rainfallMmHr,
      biomeSoilPh: this.biomeProfile.soilPh,
      biomeElevationM: this.biomeProfile.elevationM,
      biomeBatteryEffPct: Math.round(this.biomeProfile.batteryEfficiencyFactor * 100),
      cropSuitabilityPct: suitability.scorePct,
      cropYieldMultiplier: suitability.yieldMultiplier,
      cropSuitabilityTier: suitability.tier
    };
  }
};

// functions/careerGraphPorts.json
var careerGraphPorts_default = {
  sensor_opencv: { inputs: {}, outputs: { weedDetected: "boolean", weedOffsetX: "number", confidence: "number" } },
  sensor_lidar: { inputs: {}, outputs: { frontDistM: "number", clearSteer: "number", hazardClose: "boolean" } },
  sensor_surveillance: { inputs: {}, outputs: { intruderAlert: "boolean", intruderBearing: "number" } },
  sensor_soil: { inputs: {}, outputs: { soilDry: "boolean", cropReady: "boolean", moisturePct: "number" } },
  sensor_motion: { inputs: {}, outputs: { batteryPct: "number", speedMps: "number", lowBattery: "boolean" } },
  logic_threshold: { inputs: { value: "number" }, outputs: { passed: "boolean", inverted: "boolean" } },
  logic_gate: { inputs: { a: "boolean", b: "boolean" }, outputs: { out: "boolean", notOut: "boolean" } },
  logic_pid: { inputs: { error: "number", enable: "boolean" }, outputs: { control: "number" } },
  logic_field_route: { inputs: {}, outputs: { throttle: "number", steer: "number" } },
  logic_patrol: { inputs: { pause: "boolean" }, outputs: { throttle: "number", sweepSteer: "number" } },
  logic_state: { inputs: { primary: "number", overrideSig: "number", useOverride: "boolean" }, outputs: { out: "number" } },
  act_axle_drive: { inputs: { throttle: "number", brake: "boolean" }, outputs: {} },
  act_steering: { inputs: { steer: "number" }, outputs: {} },
  act_hinge_servo: { inputs: { extend: "boolean" }, outputs: {} },
  act_laser_weeder: { inputs: { fire: "boolean" }, outputs: {} },
  act_irrigation_pump: { inputs: { irrigate: "boolean" }, outputs: {} },
  act_harvester: { inputs: { harvest: "boolean" }, outputs: {} },
  act_deterrent: { inputs: { alarm: "boolean" }, outputs: {} }
};

// src/game/botLogicGraphEngine.ts
var careerGraphPorts = careerGraphPorts_default;
var LOGIC_NODE_SPECS = {
  sensor_opencv: {
    kind: "sensor_opencv",
    title: "OpenCV Weed Vision",
    category: "Sensors",
    requiredCapability: "opencv",
    inputs: [],
    outputs: [
      { id: "weedDetected", label: "Weed Found", type: "boolean" },
      { id: "weedOffsetX", label: "Weed Offset (-1..1)", type: "number" },
      { id: "confidence", label: "Confidence %", type: "number" }
    ],
    defaultParams: { minConfidencePct: 68 },
    description: "Reads live RGB-D weed target lock and horizontal centering offset."
  },
  sensor_lidar: {
    kind: "sensor_lidar",
    title: "LiDAR 360\xB0 Scanner",
    category: "Sensors",
    requiredCapability: "lidar",
    inputs: [],
    outputs: [
      { id: "frontDistM", label: "Front Dist (m)", type: "number" },
      { id: "clearSteer", label: "Clear Steer (-1..1)", type: "number" },
      { id: "hazardClose", label: "Obstacle Near", type: "boolean" }
    ],
    defaultParams: { safetyRadiusM: 1.4 },
    description: "Emits shortest forward obstacle distance and obstacle-avoidance turn vector."
  },
  sensor_surveillance: {
    kind: "sensor_surveillance",
    title: "Surveillance Perimeter",
    category: "Sensors",
    requiredCapability: "surveillance",
    inputs: [],
    outputs: [
      { id: "intruderAlert", label: "Intruder Alert", type: "boolean" },
      { id: "intruderBearing", label: "Bearing (-1..1)", type: "number" }
    ],
    defaultParams: { alertRangeM: 9 },
    description: "Monitors estate borders for crop-snatching neighbor intrusions."
  },
  sensor_soil: {
    kind: "sensor_soil",
    title: "Soil & Crop Sensor",
    category: "Sensors",
    requiredCapability: "soil",
    inputs: [],
    outputs: [
      { id: "soilDry", label: "Needs Water", type: "boolean" },
      { id: "cropReady", label: "Harvest Ready", type: "boolean" },
      { id: "moisturePct", label: "Moisture %", type: "number" }
    ],
    defaultParams: { dryThresholdPct: 38 },
    description: "Measures root-zone moisture and mature crop readiness."
  },
  sensor_motion: {
    kind: "sensor_motion",
    title: "IMU & Battery Telemetry",
    category: "Sensors",
    inputs: [],
    outputs: [
      { id: "batteryPct", label: "Battery %", type: "number" },
      { id: "speedMps", label: "Speed m/s", type: "number" },
      { id: "lowBattery", label: "Low Battery", type: "boolean" }
    ],
    defaultParams: { lowBatteryPct: 22 },
    description: "Onboard MCU telemetry available on all assembled rovers."
  },
  logic_threshold: {
    kind: "logic_threshold",
    title: "Comparator Threshold",
    category: "Logic & Control",
    inputs: [{ id: "value", label: "Value", type: "number" }],
    outputs: [
      { id: "passed", label: "Condition Met", type: "boolean" },
      { id: "inverted", label: "Inverted", type: "boolean" }
    ],
    defaultParams: { op: "<", threshold: 1.5 },
    description: "Compares numeric telemetry against a threshold (>, <, >=)."
  },
  logic_gate: {
    kind: "logic_gate",
    title: "Boolean Logic Gate",
    category: "Logic & Control",
    inputs: [
      { id: "a", label: "Input A", type: "boolean" },
      { id: "b", label: "Input B", type: "boolean" }
    ],
    outputs: [
      { id: "out", label: "Result", type: "boolean" },
      { id: "notOut", label: "NOT Result", type: "boolean" }
    ],
    defaultParams: { mode: "AND" },
    description: "Combines two boolean signals via AND, OR, or XOR."
  },
  logic_pid: {
    kind: "logic_pid",
    title: "PID Steering Controller",
    category: "Logic & Control",
    inputs: [
      { id: "error", label: "Error (-1..1)", type: "number" },
      { id: "enable", label: "Active", type: "boolean" }
    ],
    outputs: [{ id: "control", label: "Steer Out (-1..1)", type: "number" }],
    defaultParams: { kp: 1.15, maxOut: 0.9 },
    description: "Proportional-integral steering scaler for smooth tracking without oscillation."
  },
  logic_field_route: {
    kind: "logic_field_route",
    title: "Field Route Controller",
    category: "Logic & Control",
    inputs: [],
    outputs: [
      { id: "throttle", label: "Drive Throttle", type: "number" },
      { id: "steer", label: "Steer", type: "number" }
    ],
    defaultParams: {},
    description: "Follows the verified field route using simulated localization. Available in Verified Field."
  },
  logic_patrol: {
    kind: "logic_patrol",
    title: "Row Patrol Sequencer",
    category: "Logic & Control",
    inputs: [
      { id: "pause", label: "Pause", type: "boolean" }
    ],
    outputs: [
      { id: "throttle", label: "Drive Throttle", type: "number" },
      { id: "sweepSteer", label: "Sweep Turn", type: "number" }
    ],
    defaultParams: { cruiseThrottle: 0.72 },
    description: "Generates steady field-row patrol throttle and row-end sweep turns."
  },
  logic_state: {
    kind: "logic_state",
    title: "Priority Override Latch",
    category: "Logic & Control",
    inputs: [
      { id: "primary", label: "Primary (num)", type: "number" },
      { id: "overrideSig", label: "Override (num)", type: "number" },
      { id: "useOverride", label: "Select Override", type: "boolean" }
    ],
    outputs: [{ id: "out", label: "Selected Signal", type: "number" }],
    defaultParams: {},
    description: "Switches cleanly between patrol control and LiDAR/OpenCV override steering."
  },
  act_axle_drive: {
    kind: "act_axle_drive",
    title: "Motorized Axle Drive",
    category: "Actuators",
    requiredCapability: "axles",
    inputs: [
      { id: "throttle", label: "Throttle (-1..1)", type: "number" },
      { id: "brake", label: "Hold Brake", type: "boolean" }
    ],
    outputs: [],
    defaultParams: { maxPowerPct: 95 },
    description: "Drives wheel/track axles forward or slows when Hold Brake triggers."
  },
  act_steering: {
    kind: "act_steering",
    title: "Rover Steering Control",
    category: "Actuators",
    inputs: [{ id: "steer", label: "Steer (-1..1)", type: "number" }],
    outputs: [],
    defaultParams: { sensitivity: 1 },
    description: "Applies differential or Ackermann hinge steering angle to the bot."
  },
  act_hinge_servo: {
    kind: "act_hinge_servo",
    title: "Tool Hinge Servo",
    category: "Actuators",
    requiredCapability: "hinges",
    inputs: [
      { id: "extend", label: "Deploy Tool", type: "boolean" }
    ],
    outputs: [],
    defaultParams: { deployAngleDeg: 32 },
    description: "Articulates mounted tool hinges downward during field operations."
  },
  act_laser_weeder: {
    kind: "act_laser_weeder",
    title: "Optical Laser Zapper",
    category: "Actuators",
    requiredCapability: "laser",
    inputs: [
      { id: "fire", label: "Fire Beam", type: "boolean" }
    ],
    outputs: [],
    defaultParams: { pulseMs: 65 },
    description: "Fires precision optical laser bursts onto locked weed targets."
  },
  act_irrigation_pump: {
    kind: "act_irrigation_pump",
    title: "Irrigation Pump Valve",
    category: "Actuators",
    requiredCapability: "pump",
    inputs: [{ id: "irrigate", label: "Pump On", type: "boolean" }],
    outputs: [],
    defaultParams: { flowRateLpm: 6.5 },
    description: "Activates moisture pump over dry crop patches."
  },
  act_harvester: {
    kind: "act_harvester",
    title: "Crop Harvester Pod",
    category: "Actuators",
    requiredCapability: "harvester",
    inputs: [{ id: "harvest", label: "Harvest Now", type: "boolean" }],
    outputs: [],
    defaultParams: { cycleSec: 2 },
    description: "Collects ripe crops into market crates to earn Farm Coins."
  },
  act_deterrent: {
    kind: "act_deterrent",
    title: "Deterrent Alarm Beacon",
    category: "Actuators",
    requiredCapability: "deterrent",
    inputs: [{ id: "alarm", label: "Trigger Deterrent", type: "boolean" }],
    outputs: [],
    defaultParams: {},
    description: "Sounds acoustic klaxon and strobe to scare away crop-snatching intruders."
  }
};
var LOGIC_NODE_LIST = Object.values(LOGIC_NODE_SPECS);
function auditCareerProgramGraph(graph) {
  if (!graph || !Array.isArray(graph.nodes) || !Array.isArray(graph.wires)) {
    return { validWireCount: 0, hasSensorToActuatorPath: false };
  }
  const nodes = new Map(graph.nodes.filter((node) => Boolean(node?.id && careerGraphPorts[node.kind])).map((node) => [node.id, node]));
  const edges = /* @__PURE__ */ new Map();
  const uniqueWires = /* @__PURE__ */ new Set();
  let validWireCount = 0;
  for (const wire of graph.wires) {
    const from = nodes.get(wire?.fromNodeId);
    const to = nodes.get(wire?.toNodeId);
    const fromPortType = from && careerGraphPorts[from.kind]?.outputs[wire?.fromPortId];
    const toPortType = to && careerGraphPorts[to.kind]?.inputs[wire?.toPortId];
    if (!from || !to || from.id === to.id || !fromPortType || !toPortType || fromPortType !== toPortType) continue;
    const wireKey = `${from.id}:${wire.fromPortId}->${to.id}:${wire.toPortId}`;
    if (uniqueWires.has(wireKey)) continue;
    uniqueWires.add(wireKey);
    validWireCount += 1;
    const outgoing = edges.get(from.id) ?? [];
    outgoing.push(to.id);
    edges.set(from.id, outgoing);
  }
  const sensorIds = [...nodes.values()].filter((node) => node.kind.startsWith("sensor_")).map((node) => node.id);
  const actuatorIds = new Set([...nodes.values()].filter((node) => node.kind.startsWith("act_")).map((node) => node.id));
  const visited = /* @__PURE__ */ new Set();
  const queue = sensorIds.slice();
  while (queue.length > 0) {
    const nodeId = queue.shift();
    if (actuatorIds.has(nodeId)) return { validWireCount, hasSensorToActuatorPath: true };
    if (visited.has(nodeId)) continue;
    visited.add(nodeId);
    for (const targetId of edges.get(nodeId) ?? []) if (!visited.has(targetId)) queue.push(targetId);
  }
  return { validWireCount, hasSensorToActuatorPath: false };
}
function evaluateBotLogicGraph(graph, capabilities, sensorFrame) {
  const capSet = new Set(capabilities);
  const nodeMap = /* @__PURE__ */ new Map();
  for (const n of graph.nodes) nodeMap.set(n.id, n);
  const missingHardwareWarnings = [];
  const nodeOutputs = {};
  const visited = /* @__PURE__ */ new Set();
  const evalNode = (nodeId, depth = 0) => {
    if (nodeOutputs[nodeId]) return nodeOutputs[nodeId];
    const node = nodeMap.get(nodeId);
    if (!node || depth > 16 || visited.has(nodeId)) return {};
    visited.add(nodeId);
    const spec = LOGIC_NODE_SPECS[node.kind];
    if (spec?.requiredCapability && !capSet.has(spec.requiredCapability)) {
      missingHardwareWarnings.push(
        `${spec.title} blocked: missing "${spec.requiredCapability}" block on rover.`
      );
      nodeOutputs[nodeId] = {};
      visited.delete(nodeId);
      return {};
    }
    const readInput = (portId, fallback) => {
      const wire = graph.wires.find((w) => w.toNodeId === nodeId && w.toPortId === portId);
      if (!wire) return fallback;
      const srcOutputs = evalNode(wire.fromNodeId, depth + 1);
      const val = srcOutputs[wire.fromPortId];
      return val !== void 0 ? val : fallback;
    };
    const out = {};
    switch (node.kind) {
      case "sensor_opencv": {
        const minConf = Number(node.params.minConfidencePct ?? 68);
        const locked = sensorFrame.weedDetected && sensorFrame.weedConfidencePct >= minConf;
        out.weedDetected = locked;
        out.weedOffsetX = locked ? sensorFrame.weedOffsetX : 0;
        out.confidence = sensorFrame.weedConfidencePct;
        break;
      }
      case "sensor_lidar": {
        const safetyM = Number(node.params.safetyRadiusM ?? 1.4);
        out.frontDistM = sensorFrame.frontObstacleDistM;
        out.clearSteer = sensorFrame.clearSteer;
        out.hazardClose = sensorFrame.frontObstacleDistM < safetyM;
        break;
      }
      case "sensor_surveillance": {
        out.intruderAlert = sensorFrame.intruderAlert;
        out.intruderBearing = sensorFrame.intruderAlert ? sensorFrame.intruderBearing : 0;
        break;
      }
      case "sensor_soil": {
        const dryThresh = Number(node.params.dryThresholdPct ?? 38);
        out.moisturePct = sensorFrame.soilMoisturePct;
        out.soilDry = sensorFrame.soilMoisturePct < dryThresh;
        out.cropReady = sensorFrame.cropReady;
        break;
      }
      case "sensor_motion": {
        const lowBat = Number(node.params.lowBatteryPct ?? 22);
        out.batteryPct = sensorFrame.batteryPct;
        out.speedMps = sensorFrame.speedMps;
        out.lowBattery = sensorFrame.batteryPct < lowBat;
        break;
      }
      case "logic_threshold": {
        const v = Number(readInput("value", 0));
        const thresh = Number(node.params.threshold ?? 1.5);
        const op = String(node.params.op ?? "<");
        const passed = op === ">" ? v > thresh : op === ">=" ? v >= thresh : v < thresh;
        out.passed = passed;
        out.inverted = !passed;
        break;
      }
      case "logic_gate": {
        const a = Boolean(readInput("a", false));
        const b = Boolean(readInput("b", false));
        const mode = String(node.params.mode ?? "AND");
        const res = mode === "OR" ? a || b : mode === "XOR" ? a !== b : a && b;
        out.out = res;
        out.notOut = !res;
        break;
      }
      case "logic_pid": {
        const err = Number(readInput("error", 0));
        const active = Boolean(readInput("enable", true));
        const kp = Number(node.params.kp ?? 1.15);
        const maxOut = Number(node.params.maxOut ?? 0.9);
        out.control = active ? Math.max(-maxOut, Math.min(maxOut, err * kp)) : 0;
        break;
      }
      case "logic_field_route": {
        out.throttle = sensorFrame.fieldRouteThrottle ?? 0;
        out.steer = sensorFrame.fieldRouteSteer ?? 0;
        break;
      }
      case "logic_patrol": {
        const pause = Boolean(readInput("pause", false));
        const cruise = Number(node.params.cruiseThrottle ?? 0.72);
        out.throttle = pause ? 0 : cruise;
        out.sweepSteer = Math.sin(sensorFrame.timeSec * 0.45) * 0.25;
        break;
      }
      case "logic_state": {
        const primary = Number(readInput("primary", 0));
        const ov = Number(readInput("overrideSig", 0));
        const useOv = Boolean(readInput("useOverride", false));
        out.out = useOv ? ov : primary;
        break;
      }
      case "act_axle_drive": {
        const throttle = Number(readInput("throttle", 0));
        const brake = Boolean(readInput("brake", false));
        const maxPct = Math.max(0.1, Math.min(1, Number(node.params.maxPowerPct ?? 95) / 100));
        out.throttleCmd = brake ? 0 : Math.max(-1, Math.min(1, throttle * maxPct));
        break;
      }
      case "act_steering": {
        const steer = Number(readInput("steer", 0));
        const sens = Number(node.params.sensitivity ?? 1);
        out.steerCmd = Math.max(-1, Math.min(1, steer * sens));
        break;
      }
      case "act_hinge_servo": {
        const ext = Boolean(readInput("extend", false));
        const deployDeg = Number(node.params.deployAngleDeg ?? 32);
        out.angleDeg = ext ? deployDeg : 0;
        break;
      }
      case "act_laser_weeder": {
        out.fireCmd = Boolean(readInput("fire", false));
        break;
      }
      case "act_irrigation_pump": {
        out.irrigateCmd = Boolean(readInput("irrigate", false));
        break;
      }
      case "act_harvester": {
        out.harvestCmd = Boolean(readInput("harvest", false));
        break;
      }
      case "act_deterrent": {
        out.deterrentCmd = Boolean(readInput("alarm", false));
        break;
      }
    }
    nodeOutputs[nodeId] = out;
    visited.delete(nodeId);
    return out;
  };
  let axleThrottle = 0;
  let steerNorm = 0;
  let avoidanceActive = false;
  let hingeDeployDeg = 0;
  let fireLaser = false;
  let irrigateActive = false;
  let harvestActive = false;
  let deterrentActive = false;
  for (const node of graph.nodes) {
    const out = evalNode(node.id, 0);
    if (node.kind === "sensor_lidar" && Boolean(out.hazardClose)) avoidanceActive = true;
    if (node.kind === "act_axle_drive" && typeof out.throttleCmd === "number") {
      axleThrottle = out.throttleCmd;
    }
    if (node.kind === "act_steering" && typeof out.steerCmd === "number") {
      steerNorm = out.steerCmd;
    }
    if (node.kind === "act_hinge_servo" && typeof out.angleDeg === "number") {
      hingeDeployDeg = out.angleDeg;
    }
    if (node.kind === "act_laser_weeder" && Boolean(out.fireCmd)) {
      fireLaser = true;
    }
    if (node.kind === "act_irrigation_pump" && Boolean(out.irrigateCmd)) {
      irrigateActive = true;
    }
    if (node.kind === "act_harvester" && Boolean(out.harvestCmd)) {
      harvestActive = true;
    }
    if (node.kind === "act_deterrent" && Boolean(out.deterrentCmd)) {
      deterrentActive = true;
    }
  }
  return {
    axleThrottle,
    steerNorm,
    avoidanceActive,
    hingeDeployDeg,
    fireLaser,
    irrigateActive,
    harvestActive,
    deterrentActive,
    nodeOutputs,
    missingHardwareWarnings: Array.from(new Set(missingHardwareNodesWarnings(missingHardwareWarnings)))
  };
}
function missingHardwareNodesWarnings(list) {
  return list;
}

// src/game/snapGridBuilderEngine.ts
var SNAP_GRID_PART_CATALOG = {
  chassis_core_hub: {
    id: "chassis_core_hub",
    name: "Central Chassis Spine",
    shortName: "Core Chassis",
    category: "Structure",
    costFc: 0,
    starterUnlocked: true,
    massKg: 3.2,
    powerDrawW: 2,
    jointKind: "fixed",
    colorHex: "#1F4D3A",
    dimensionsCells: [1, 1, 1],
    description: "Primary load-bearing structural hub with 6 orthogonal snap sockets."
  },
  frame_beam_1u: {
    id: "frame_beam_1u",
    name: "Aluminum Rail Block",
    shortName: "Frame Rail",
    category: "Structure",
    costFc: 0,
    starterUnlocked: true,
    massKg: 0.95,
    powerDrawW: 0,
    jointKind: "fixed",
    colorHex: "#64748B",
    dimensionsCells: [1, 0.55, 1],
    description: "Lightweight extruded aluminum frame cell for extending wheelbase or mounts."
  },
  armored_bumper: {
    id: "armored_bumper",
    name: "Field Guard Bumper",
    shortName: "Guard Bumper",
    category: "Structure",
    costFc: 40,
    starterUnlocked: false,
    massKg: 1.8,
    powerDrawW: 0,
    jointKind: "fixed",
    colorHex: "#D97706",
    dimensionsCells: [1, 0.65, 0.7],
    description: "Impact-absorbing front bar that protects sensors from crop stalks and rocks."
  },
  sensor_mast_tall: {
    id: "sensor_mast_tall",
    name: "Elevated Sensor Tower",
    shortName: "Sensor Mast",
    category: "Structure",
    costFc: 50,
    starterUnlocked: false,
    massKg: 0.85,
    powerDrawW: 0,
    jointKind: "fixed",
    colorHex: "#94A3B8",
    dimensionsCells: [0.45, 1.35, 0.45],
    description: "Raises LiDAR, OpenCV, or surveillance domes above tall crop canopies."
  },
  powered_axle: {
    id: "powered_axle",
    name: "Motorized Drive Axle",
    shortName: "Drive Axle",
    category: "Axles & Hinges",
    costFc: 0,
    starterUnlocked: true,
    massKg: 1.6,
    powerDrawW: 34,
    torqueNm: 14,
    jointKind: "axle",
    capability: "axles",
    colorHex: "#334155",
    dimensionsCells: [0.85, 0.5, 0.5],
    description: "Brushless planetary drive axle delivering rotational torque to mounted wheels."
  },
  steering_hinge: {
    id: "steering_hinge",
    name: "Ackermann Steering Hinge",
    shortName: "Steer Hinge",
    category: "Axles & Hinges",
    costFc: 65,
    starterUnlocked: false,
    massKg: 1.1,
    powerDrawW: 12,
    torqueNm: 10,
    jointKind: "hinge",
    capability: "steering",
    colorHex: "#0284C7",
    dimensionsCells: [0.7, 0.6, 0.7],
    description: "Programmable \xB135\xB0 steering pivot controlled by Robot Studio steering nodes."
  },
  tool_arm_hinge: {
    id: "tool_arm_hinge",
    name: "Articulated Tool Hinge",
    shortName: "Tool Hinge",
    category: "Axles & Hinges",
    costFc: 85,
    starterUnlocked: false,
    massKg: 1.25,
    powerDrawW: 18,
    torqueNm: 18,
    jointKind: "hinge",
    capability: "hinges",
    colorHex: "#EA580C",
    dimensionsCells: [0.65, 0.65, 0.9],
    description: "High-torque servo hinge for raising/lowering weeders, scoops, and probes."
  },
  field_wheel_std: {
    id: "field_wheel_std",
    name: "All-Terrain Lug Wheel",
    shortName: "Field Wheel",
    category: "Wheels & Tracks",
    costFc: 0,
    starterUnlocked: true,
    massKg: 1.2,
    powerDrawW: 0,
    tractionBonus: 0,
    wheelRadiusM: 0.16,
    jointKind: "axle",
    colorHex: "#1E293B",
    dimensionsCells: [0.55, 0.95, 0.95],
    description: "Standard agricultural lug tire sized for loam and dry soil beds."
  },
  mud_cleat_wheel: {
    id: "mud_cleat_wheel",
    name: "Deep-Mud Paddle Wheel",
    shortName: "Mud Wheel",
    category: "Wheels & Tracks",
    costFc: 75,
    starterUnlocked: false,
    massKg: 1.7,
    powerDrawW: 0,
    tractionBonus: 0.18,
    wheelRadiusM: 0.2,
    jointKind: "axle",
    colorHex: "#0F172A",
    dimensionsCells: [0.65, 1.05, 1.05],
    description: "High-cleat paddle tire boosting wet monsoon clay and sand traction."
  },
  heavy_track_pod: {
    id: "heavy_track_pod",
    name: "Crawler Track Pod",
    shortName: "Track Pod",
    category: "Wheels & Tracks",
    costFc: 165,
    starterUnlocked: false,
    massKg: 3.8,
    powerDrawW: 8,
    tractionBonus: 0.28,
    wheelRadiusM: 0.18,
    jointKind: "axle",
    colorHex: "#27272A",
    dimensionsCells: [0.72, 0.75, 1.25],
    description: "Heavy-duty rubber crawler track built for steep Himalayan terraces and mud."
  },
  battery_pack_24v: {
    id: "battery_pack_24v",
    name: "24V 15Ah LiFePO4 Pack",
    shortName: "24V Battery",
    category: "Power & Compute",
    costFc: 0,
    starterUnlocked: true,
    massKg: 2.6,
    powerDrawW: 0,
    batteryWh: 360,
    jointKind: "fixed",
    colorHex: "#15803D",
    dimensionsCells: [0.9, 0.65, 0.85],
    description: "Reliable 360 Wh field battery powering starter motors and optics."
  },
  battery_pack_48v: {
    id: "battery_pack_48v",
    name: "48V 30Ah High-Output Pack",
    shortName: "48V Heavy Pack",
    category: "Power & Compute",
    costFc: 150,
    starterUnlocked: false,
    massKg: 4.9,
    powerDrawW: 0,
    batteryWh: 1440,
    jointKind: "fixed",
    colorHex: "#047857",
    dimensionsCells: [1, 0.8, 0.95],
    description: "Industrial 1.44 kWh battery supporting continuous lasers, pumps, and tracks."
  },
  solar_panel_wing: {
    id: "solar_panel_wing",
    name: "Solar Canopy Array",
    shortName: "Solar Wing",
    category: "Power & Compute",
    costFc: 120,
    starterUnlocked: false,
    massKg: 1.9,
    powerDrawW: 0,
    solarChargeW: 48,
    jointKind: "fixed",
    colorHex: "#1D4ED8",
    dimensionsCells: [1.2, 0.2, 1.1],
    description: "Top-mounted PV array extending runtime strongly in high-sunlight arid zones."
  },
  esp32_controller: {
    id: "esp32_controller",
    name: "MCU Control Core",
    shortName: "MCU Core",
    category: "Power & Compute",
    costFc: 0,
    starterUnlocked: true,
    massKg: 0.25,
    powerDrawW: 4,
    jointKind: "fixed",
    colorHex: "#0F766E",
    dimensionsCells: [0.65, 0.25, 0.65],
    description: "Real-time microcontroller running deterministic node-graph control ticks."
  },
  jetson_ai_core: {
    id: "jetson_ai_core",
    name: "Edge AI Compute Stack",
    shortName: "AI Compute",
    category: "Power & Compute",
    costFc: 210,
    starterUnlocked: false,
    massKg: 0.75,
    powerDrawW: 22,
    jointKind: "fixed",
    colorHex: "#0369A1",
    dimensionsCells: [0.8, 0.38, 0.8],
    description: "High-throughput vision co-processor lowering OpenCV/ML latency at extra power draw."
  },
  opencv_stereo_cam: {
    id: "opencv_stereo_cam",
    name: "OpenCV RGB-D Vision Pod",
    shortName: "OpenCV Cam",
    category: "Sensors & Vision",
    costFc: 0,
    starterUnlocked: true,
    massKg: 0.45,
    powerDrawW: 6,
    jointKind: "fixed",
    capability: "opencv",
    colorHex: "#38BDF8",
    dimensionsCells: [0.8, 0.42, 0.55],
    description: "Detects weed species, crop rows, and offset steering vectors for Robot Studio."
  },
  lidar_360_unit: {
    id: "lidar_360_unit",
    name: "360\xB0 Solid-State LiDAR",
    shortName: "LiDAR 360\xB0",
    category: "Sensors & Vision",
    costFc: 140,
    starterUnlocked: false,
    massKg: 0.65,
    powerDrawW: 11,
    jointKind: "fixed",
    capability: "lidar",
    colorHex: "#6366F1",
    dimensionsCells: [0.62, 0.52, 0.62],
    description: "Measures 360\xB0 obstacle distance and clear turn corridors in Robot Studio."
  },
  surveillance_dome: {
    id: "surveillance_dome",
    name: "360\xB0 Security Patrol Dome",
    shortName: "Surveillance",
    category: "Sensors & Vision",
    costFc: 130,
    starterUnlocked: false,
    massKg: 0.7,
    powerDrawW: 9,
    jointKind: "fixed",
    capability: "surveillance",
    colorHex: "#E11D48",
    dimensionsCells: [0.62, 0.62, 0.62],
    description: "Detects crop-snatching neighbor intruders and outputs intruder distance/bearing."
  },
  soil_probe_sensor: {
    id: "soil_probe_sensor",
    name: "NPK & Moisture Soil Probe",
    shortName: "Soil Probe",
    category: "Sensors & Vision",
    costFc: 95,
    starterUnlocked: false,
    massKg: 0.55,
    powerDrawW: 4,
    jointKind: "fixed",
    capability: "soil",
    colorHex: "#A16207",
    dimensionsCells: [0.42, 0.85, 0.42],
    description: "Reads soil moisture %, crop harvest readiness, and irrigation demand."
  },
  laser_zapper_head: {
    id: "laser_zapper_head",
    name: "Optical Laser Weeder Head",
    shortName: "Laser Zapper",
    category: "Agri Tools",
    costFc: 0,
    starterUnlocked: true,
    massKg: 1.4,
    powerDrawW: 45,
    jointKind: "fixed",
    capability: "laser",
    colorHex: "#EF4444",
    dimensionsCells: [0.65, 0.55, 0.85],
    description: "Precision optical weed eliminator triggered by OpenCV or manual nodes."
  },
  irrigation_pump_nozzle: {
    id: "irrigation_pump_nozzle",
    name: "Variable Irrigation Pump",
    shortName: "Water Pump",
    category: "Agri Tools",
    costFc: 115,
    starterUnlocked: false,
    massKg: 1.6,
    powerDrawW: 28,
    jointKind: "fixed",
    capability: "pump",
    colorHex: "#0EA5E9",
    dimensionsCells: [0.75, 0.65, 0.85],
    description: "Dispenses controlled irrigation mist when soil moisture drops."
  },
  crop_harvester_scoop: {
    id: "crop_harvester_scoop",
    name: "Automated Harvest Harvester",
    shortName: "Harvester Pod",
    category: "Agri Tools",
    costFc: 155,
    starterUnlocked: false,
    massKg: 2.3,
    powerDrawW: 32,
    jointKind: "fixed",
    capability: "harvester",
    colorHex: "#F59E0B",
    dimensionsCells: [0.95, 0.68, 0.9],
    description: "Harvests mature crop rows directly into market crates for Farm Coins."
  },
  deterrent_horn_beacon: {
    id: "deterrent_horn_beacon",
    name: "Acoustic & Strobe Deterrent",
    shortName: "Deterrent",
    category: "Agri Tools",
    costFc: 90,
    starterUnlocked: false,
    massKg: 0.75,
    powerDrawW: 12,
    jointKind: "fixed",
    capability: "deterrent",
    colorHex: "#DC2626",
    dimensionsCells: [0.52, 0.68, 0.52],
    description: "Emits warning audio & light strobe to repel crop-snatching intruders."
  }
};
var SNAP_GRID_PART_LIST = Object.values(SNAP_GRID_PART_CATALOG);
var GRID_CELL_SIZE_M = 0.28;
function findDisconnectedBlockIds(blocks) {
  if (blocks.length === 0) return [];
  const byCoord = /* @__PURE__ */ new Map();
  for (const b of blocks) {
    byCoord.set(`${b.gx},${b.gy},${b.gz}`, b);
  }
  const root = blocks.find((b) => b.partId === "chassis_core_hub") ?? blocks.find((b) => b.partId === "frame_beam_1u") ?? blocks[0];
  const visited = /* @__PURE__ */ new Set([root.id]);
  const queue = [root];
  const dirs = [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1]
  ];
  while (queue.length > 0) {
    const cur = queue.shift();
    for (const [dx, dy, dz] of dirs) {
      const nb = byCoord.get(`${cur.gx + dx},${cur.gy + dy},${cur.gz + dz}`);
      if (nb && !visited.has(nb.id)) {
        visited.add(nb.id);
        queue.push(nb);
      }
    }
  }
  return blocks.filter((b) => !visited.has(b.id)).map((b) => b.id);
}
function solveSnapGridEngineering(blocks, env) {
  let totalMassKg = 0;
  let weightedX = 0;
  let weightedY = 0;
  let weightedZ = 0;
  let continuousPowerDrawW = 0;
  let continuousMotorPowerW = 0;
  let toolPowerW = 0;
  let solarChargeW = 0;
  let batteryCapacityWh = 0;
  let poweredAxleCount = 0;
  let trackCount = 0;
  let armDofCount = 0;
  let wheelCount = 0;
  let hingeCount = 0;
  let availableTorqueNm = 0;
  let bestWheelRadiusM = 0.16;
  let tractionSum = 0;
  const capsSet = /* @__PURE__ */ new Set();
  const groundSupportXs = [];
  const groundSupportZs = [];
  for (const b of blocks) {
    const spec = SNAP_GRID_PART_CATALOG[b.partId];
    if (!spec) continue;
    totalMassKg += spec.massKg;
    weightedX += b.gx * spec.massKg;
    weightedY += b.gy * spec.massKg;
    weightedZ += b.gz * spec.massKg;
    const duty = spec.category === "Agri Tools" ? 0.35 : spec.id === "powered_axle" ? 0.65 : 1;
    continuousPowerDrawW += spec.powerDrawW * duty;
    if (spec.id === "powered_axle") continuousMotorPowerW += spec.powerDrawW * duty;
    if (spec.category === "Agri Tools") toolPowerW += spec.powerDrawW;
    if (spec.solarChargeW) solarChargeW += spec.solarChargeW;
    if (spec.batteryWh) batteryCapacityWh += spec.batteryWh;
    if (spec.jointKind === "hinge") hingeCount += 1;
    if (spec.id === "tool_arm_hinge") armDofCount += 1;
    if (spec.id === "heavy_track_pod") trackCount += 1;
    if (spec.id === "powered_axle") {
      poweredAxleCount += 1;
      availableTorqueNm += spec.torqueNm ?? 14;
    }
    if (spec.id === "field_wheel_std" || spec.id === "mud_cleat_wheel" || spec.id === "heavy_track_pod") {
      wheelCount += 1;
      bestWheelRadiusM = Math.max(bestWheelRadiusM, spec.wheelRadiusM ?? 0.16);
      tractionSum += spec.tractionBonus ?? 0;
      groundSupportXs.push(b.gx);
      groundSupportZs.push(b.gz);
    }
    if (spec.capability) {
      capsSet.add(spec.capability);
    }
  }
  if (poweredAxleCount >= 2) {
    capsSet.add("axles");
  }
  const safeMass = Math.max(0.5, totalMassKg);
  const comX = Number((weightedX / safeMass).toFixed(2));
  const comY = Number((weightedY / safeMass).toFixed(2));
  const comZ = Number((weightedZ / safeMass).toFixed(2));
  const minX = groundSupportXs.length > 0 ? Math.min(...groundSupportXs) : 0;
  const maxX = groundSupportXs.length > 0 ? Math.max(...groundSupportXs) : 0;
  const minZ = groundSupportZs.length > 0 ? Math.min(...groundSupportZs) : 0;
  const maxZ = groundSupportZs.length > 0 ? Math.max(...groundSupportZs) : 0;
  const wheelTrackM = Number(Math.max(0.2, (maxX - minX) * GRID_CELL_SIZE_M).toFixed(2));
  const wheelBaseM = Number(Math.max(0.2, (maxZ - minZ) * GRID_CELL_SIZE_M).toFixed(2));
  const halfSpanX = Math.max(0.18, (maxX - minX) * GRID_CELL_SIZE_M / 2);
  const halfSpanZ = Math.max(0.18, (maxZ - minZ) * GRID_CELL_SIZE_M / 2);
  const comOffsetXM = Math.abs(comX - (maxX + minX) / 2) * GRID_CELL_SIZE_M;
  const comOffsetZM = Math.abs(comZ - (maxZ + minZ) / 2) * GRID_CELL_SIZE_M;
  const effectiveSupportM = Math.max(0.08, Math.min(halfSpanX - comOffsetXM, halfSpanZ - comOffsetZM));
  const comHeightM = Math.max(0.2, (comY + 0.5) * GRID_CELL_SIZE_M);
  const stabilityMarginDeg = wheelCount >= 2 ? Number((Math.atan2(effectiveSupportM, comHeightM) * 180 / Math.PI).toFixed(1)) : 4.5;
  const envSlopeDeg = env ? env.slopeDeg : 4;
  const envTraction = env ? env.tractionMultiplier : 0.94;
  const envTorqueMult = env ? env.torqueDemandMultiplier : 1.08;
  const envBattEff = env ? env.batteryEfficiencyFactor : 1;
  const envSolarMult = env ? env.solarYieldFactor : 1;
  const effectiveTraction = Number(
    Math.min(1, Math.max(0.32, envTraction + (wheelCount > 0 ? tractionSum / wheelCount : 0))).toFixed(2)
  );
  const sinSlope = Math.sin(envSlopeDeg * Math.PI / 180);
  const requiredTorqueNm = Number(
    Math.max(4, totalMassKg * 9.81 * (sinSlope + 0.09) * bestWheelRadiusM * envTorqueMult).toFixed(1)
  );
  const torqueHeadroomRatio = Number(
    (availableTorqueNm / Math.max(1, requiredTorqueNm)).toFixed(2)
  );
  const effectiveSolarW = Number((solarChargeW * envSolarMult).toFixed(1));
  const netPowerDrawW = Number(Math.max(4, continuousPowerDrawW - effectiveSolarW).toFixed(1));
  const auxiliaryPowerDrawW = Number(Math.max(0, continuousPowerDrawW - continuousMotorPowerW - toolPowerW * 0.35 - effectiveSolarW).toFixed(1));
  const effectiveBatteryWh = Number((batteryCapacityWh * envBattEff).toFixed(1));
  const estRuntimeMin = batteryCapacityWh > 0 ? Math.round(effectiveBatteryWh / netPowerDrawW * 60) : 0;
  const disconnectedBlockIds = findDisconnectedBlockIds(blocks);
  const isStable = stabilityMarginDeg >= Math.max(16, envSlopeDeg + 8) && wheelCount >= 3;
  const climbingGradeOk = torqueHeadroomRatio >= 1.15 && effectiveTraction >= 0.45;
  const topSpeedMps = poweredAxleCount === 0 || wheelCount < 2 ? 0 : Number(
    Math.max(
      0.6,
      Math.min(3.8, 1.35 * Math.min(2.1, torqueHeadroomRatio) * effectiveTraction)
    ).toFixed(2)
  );
  const warnings = [];
  if (disconnectedBlockIds.length > 0) {
    warnings.push(
      `${disconnectedBlockIds.length} floating block(s) are not attached to the main chassis frame.`
    );
  }
  if (batteryCapacityWh <= 0) {
    warnings.push("No battery pack installed \u2014 robot cannot supply electrical power.");
  }
  if (poweredAxleCount < 2 || wheelCount < 2) {
    warnings.push("Install at least 2 powered axles and wheels/tracks for mobility.");
  }
  if (!climbingGradeOk && env) {
    warnings.push(
      `Drivetrain torque headroom (${torqueHeadroomRatio}x) is tight for ${env.region.name} ${env.slopeDeg}\xB0 slopes.`
    );
  }
  if (!isStable) {
    warnings.push(`Narrow stance or shifted CoM (${stabilityMarginDeg}\xB0 tip margin). Widen wheel track.`);
  }
  return {
    blockCount: blocks.length,
    totalMassKg: Number(totalMassKg.toFixed(2)),
    centerOfMassGrid: { x: comX, y: comY, z: comZ },
    stabilityMarginDeg,
    isStable,
    disconnectedBlockIds,
    poweredAxleCount,
    trackedBaseCount: trackCount > 0 ? 1 : 0,
    trackCount,
    armDofCount,
    wheelCount,
    hingeCount,
    availableTorqueNm: Number(availableTorqueNm.toFixed(1)),
    wheelRadiusM: bestWheelRadiusM,
    wheelTrackM,
    wheelBaseM,
    requiredTorqueNm,
    torqueHeadroomRatio,
    continuousPowerDrawW: Number(continuousPowerDrawW.toFixed(1)),
    auxiliaryPowerDrawW,
    toolPowerW: Number(toolPowerW.toFixed(1)),
    solarChargeW: effectiveSolarW,
    netPowerDrawW,
    batteryCapacityWh,
    effectiveBatteryWh,
    estRuntimeMin,
    topSpeedMps,
    effectiveTraction,
    climbingGradeOk,
    capabilities: Array.from(capsSet),
    warnings
  };
}

// src/game/verifiedRobot.ts
var ports = careerGraphPorts_default;
var validId = (id) => typeof id === "string" && /^[a-zA-Z0-9_-]{1,48}$/.test(id) && !["__proto__", "prototype", "constructor"].includes(id);
var record = (v) => Boolean(v && typeof v === "object" && !Array.isArray(v));
function fail(message) {
  throw new Error(message);
}
function integer(v, low, high) {
  return typeof v === "number" && Number.isInteger(v) && v >= low && v <= high;
}
function validateVerifiedRobot(designId, mode, rawBlocks, rawGraph, ownedParts, mission) {
  if (typeof designId !== "string" || !/^[a-zA-Z0-9_-]{1,64}$/.test(designId) || ["__proto__", "prototype", "constructor"].includes(designId) || !["manual", "assist", "program"].includes(mode)) fail("Invalid robot selection.");
  if (!Array.isArray(rawBlocks) || rawBlocks.length < 3 || rawBlocks.length > 64) fail("Use 3\u201364 robot blocks.");
  const ids = /* @__PURE__ */ new Set(), cells = /* @__PURE__ */ new Set(), owned = new Set(ownedParts);
  const blocks = rawBlocks.map((b) => {
    if (!record(b) || !validId(b.id) || ids.has(b.id) || typeof b.partId !== "string" || !Object.hasOwn(SNAP_GRID_PART_CATALOG, b.partId) || !owned.has(b.partId) || !integer(b.gx, -5, 5) || !integer(b.gy, 0, 6) || !integer(b.gz, -6, 6) || !integer(b.rotY90, 0, 3)) {
      fail("Invalid, duplicate, or unowned robot block.");
    }
    const cell = [b.gx, b.gy, b.gz].join(",");
    if (cells.has(cell)) fail("Robot blocks overlap.");
    ids.add(b.id);
    cells.add(cell);
    const block = {
      id: b.id,
      partId: b.partId,
      gx: b.gx,
      gy: b.gy,
      gz: b.gz,
      rotY90: b.rotY90
    };
    if (b.hingeAngleDeg !== void 0) {
      if (typeof b.hingeAngleDeg !== "number" || !Number.isFinite(b.hingeAngleDeg) || Math.abs(b.hingeAngleDeg) > 180) fail("Invalid hinge angle.");
      block.hingeAngleDeg = b.hingeAngleDeg;
    }
    return block;
  });
  if (!blocks.some((b) => b.partId === "chassis_core_hub")) fail("Install a chassis core.");
  const report = solveSnapGridEngineering(blocks);
  if (report.disconnectedBlockIds.length || report.poweredAxleCount < 2 || report.wheelCount < 2 || report.batteryCapacityWh <= 0) {
    fail("Connect the chassis, at least two powered axles, wheels and a battery.");
  }
  if (!report.isStable) fail("Widen the wheel stance before deploying.");
  if (!report.capabilities.includes(mission === "harvest" ? "laser" : "deterrent")) {
    fail(mission === "harvest" ? "Install a laser weeder for harvest." : "Install a deterrent beacon for patrol.");
  }
  if (!record(rawGraph) || !Array.isArray(rawGraph.nodes) || rawGraph.nodes.length > 32 || !Array.isArray(rawGraph.wires) || rawGraph.wires.length > 64) fail("Invalid robot program size.");
  const nodes = [];
  const nodeMap = /* @__PURE__ */ new Map();
  for (const n of rawGraph.nodes) {
    if (!record(n) || !validId(n.id) || nodeMap.has(n.id) || typeof n.kind !== "string" || !Object.hasOwn(LOGIC_NODE_SPECS, n.kind) || !Object.hasOwn(ports, n.kind) || typeof n.x !== "number" || !Number.isFinite(n.x) || Math.abs(n.x) > 1e4 || typeof n.y !== "number" || !Number.isFinite(n.y) || Math.abs(n.y) > 1e4 || !record(n.params)) fail("Invalid program node.");
    const kind = n.kind;
    const defaults = LOGIC_NODE_SPECS[kind].defaultParams;
    const params = { ...defaults };
    for (const [key, value] of Object.entries(n.params)) {
      if (!Object.hasOwn(defaults, key)) fail("Unknown program parameter.");
      if (typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= 1e3 && typeof defaults[key] === "number") params[key] = value;
      else if (typeof value === "string" && (key === "mode" && ["AND", "OR", "XOR"].includes(value) || key === "op" && ["<", ">", ">="].includes(value))) params[key] = value;
      else fail("Invalid program parameter.");
    }
    nodeMap.set(n.id, kind);
    nodes.push({ id: n.id, kind, x: n.x, y: n.y, params });
  }
  const wires = [];
  const wireIds = /* @__PURE__ */ new Set(), inputs = /* @__PURE__ */ new Set();
  const outgoing = /* @__PURE__ */ new Map();
  for (const w of rawGraph.wires) {
    if (!record(w) || !validId(w.id) || wireIds.has(w.id) || !validId(w.fromNodeId) || !validId(w.toNodeId) || typeof w.fromPortId !== "string" || typeof w.toPortId !== "string") fail("Invalid program wire.");
    const from = nodeMap.get(w.fromNodeId), to = nodeMap.get(w.toNodeId);
    if (!from || !to || w.fromNodeId === w.toNodeId || !Object.hasOwn(ports[from].outputs, w.fromPortId) || !Object.hasOwn(ports[to].inputs, w.toPortId) || ports[from].outputs[w.fromPortId] !== ports[to].inputs[w.toPortId]) fail("Incompatible program ports.");
    const input = w.toNodeId + ":" + w.toPortId;
    if (inputs.has(input)) fail("Each program input accepts one wire.");
    inputs.add(input);
    wireIds.add(w.id);
    outgoing.set(w.fromNodeId, [...outgoing.get(w.fromNodeId) ?? [], w.toNodeId]);
    wires.push({ id: w.id, fromNodeId: w.fromNodeId, fromPortId: w.fromPortId, toNodeId: w.toNodeId, toPortId: w.toPortId });
  }
  const visiting = /* @__PURE__ */ new Set(), depths = /* @__PURE__ */ new Map();
  function visit(id) {
    if (visiting.has(id)) fail("Program contains a cycle.");
    const cached = depths.get(id);
    if (cached !== void 0) return cached;
    visiting.add(id);
    let depth = 0;
    for (const target of outgoing.get(id) ?? []) depth = Math.max(depth, 1 + visit(target));
    visiting.delete(id);
    if (depth > 16) fail("Program exceeds 16 connections in a path.");
    depths.set(id, depth);
    return depth;
  }
  for (const id of nodeMap.keys()) visit(id);
  const graph = { nodes, wires };
  if (mode !== "manual") {
    const capabilities = new Set(report.capabilities);
    if (nodes.some((n) => LOGIC_NODE_SPECS[n.kind].requiredCapability && !capabilities.has(LOGIC_NODE_SPECS[n.kind].requiredCapability))) {
      fail("Install the hardware required by every program node.");
    }
    const audit = auditCareerProgramGraph(graph);
    const toolKind = mission === "harvest" ? "act_laser_weeder" : "act_deterrent";
    const upstream = /* @__PURE__ */ new Map();
    for (const w of wires) upstream.set(w.toNodeId, [...upstream.get(w.toNodeId) ?? [], w.fromNodeId]);
    const sensorPath = (id) => {
      const kind = nodeMap.get(id);
      return Boolean(kind && (LOGIC_NODE_SPECS[kind].category === "Sensors" || (upstream.get(id) ?? []).some(sensorPath)));
    };
    const toolWired = nodes.some((n) => n.kind === toolKind && (upstream.get(n.id) ?? []).some(sensorPath));
    const driveWired = wires.some((w) => nodeMap.get(w.toNodeId) === "act_axle_drive" && w.toPortId === "throttle");
    if (!audit.hasSensorToActuatorPath || !toolWired || mode === "program" && !driveWired)
      fail("Wire a sensor to the mission tool and, for autonomous mode, wire the axle throttle.");
  }
  return { designId, mode, blocks, graph };
}
function verifiedRobotReport(robot) {
  return solveSnapGridEngineering(robot.blocks);
}

// functions/fieldPlots.json
var fieldPlots_default = [
  {
    id: "north",
    shortLabel: "N",
    minStage: 1,
    x: 0,
    z: -10.5,
    tractionMultiplier: 1,
    rollingMultiplier: 1.047
  },
  {
    id: "northeast",
    shortLabel: "NE",
    minStage: 4,
    x: 13.5,
    z: -12.5,
    tractionMultiplier: 0.947,
    rollingMultiplier: 1.056
  },
  {
    id: "east",
    shortLabel: "E",
    minStage: 2,
    x: 12,
    z: 0,
    tractionMultiplier: 0.953,
    rollingMultiplier: 1
  },
  {
    id: "southeast",
    shortLabel: "SE",
    minStage: 4,
    x: 13.5,
    z: 12.5,
    tractionMultiplier: 0.947,
    rollingMultiplier: 1.056
  },
  {
    id: "south",
    shortLabel: "S",
    minStage: 3,
    x: 0,
    z: 11,
    tractionMultiplier: 1,
    rollingMultiplier: 1.05
  },
  {
    id: "southwest",
    shortLabel: "SW",
    minStage: 4,
    x: -13.5,
    z: 12.5,
    tractionMultiplier: 0.947,
    rollingMultiplier: 1.056
  },
  {
    id: "west",
    shortLabel: "W",
    minStage: 3,
    x: -12,
    z: 0,
    tractionMultiplier: 0.953,
    rollingMultiplier: 1
  },
  {
    id: "northwest",
    shortLabel: "NW",
    minStage: 4,
    x: -13.5,
    z: -12.5,
    tractionMultiplier: 0.947,
    rollingMultiplier: 1.056
  },
  {
    id: "far_north",
    shortLabel: "FN",
    minStage: 5,
    x: 0,
    z: -22.2,
    tractionMultiplier: 1,
    rollingMultiplier: 1.1
  },
  {
    id: "far_east",
    shortLabel: "FE",
    minStage: 5,
    x: 25.5,
    z: 0,
    tractionMultiplier: 0.9,
    rollingMultiplier: 1
  },
  {
    id: "far_south",
    shortLabel: "FS",
    minStage: 5,
    x: 0,
    z: 22.5,
    tractionMultiplier: 1,
    rollingMultiplier: 1.101
  },
  {
    id: "far_west",
    shortLabel: "FW",
    minStage: 5,
    x: -25.5,
    z: 0,
    tractionMultiplier: 0.9,
    rollingMultiplier: 1
  }
];

// functions/fieldSoils.json
var fieldSoils_default = {
  bangladesh: { label: "Bangladesh", tractionMultiplier: 1, rollingMultiplier: 1 },
  india: { label: "India", tractionMultiplier: 0.96, rollingMultiplier: 1.08 },
  nepal: { label: "Nepal", tractionMultiplier: 0.91, rollingMultiplier: 1.12 },
  united_states: { label: "United States", tractionMultiplier: 1.04, rollingMultiplier: 0.96 },
  united_kingdom: { label: "United Kingdom", tractionMultiplier: 0.94, rollingMultiplier: 1.1 }
};

// src/game/verifiedFieldPhysics.ts
var FIELD_ROVER_PARAMETERS = Object.freeze({
  massKg: 18,
  wheelRadiusM: 0.09,
  wheelTrackM: 0.42,
  wheelbaseM: 0.5,
  peakWheelTorqueNm: 1.8,
  maxWheelRadPerSecond: 0.58 / 0.09,
  tractionCoefficient: 0.55,
  slopeDegrees: 0,
  rollingResistanceCoefficient: 0.04,
  batteryCapacityWh: 120,
  motorEfficiency: 0.78,
  toolPowerW: 18
});
var VERIFIED_FIELD_PLOTS = fieldPlots_default;
var DEFAULT_FIELD_LOCATION = { plotId: "north", countryId: "bangladesh" };
function fieldRoverParameters(location) {
  const plot = VERIFIED_FIELD_PLOTS.find((item) => item.id === location.plotId);
  const soil = Object.hasOwn(fieldSoils_default, location.countryId) ? fieldSoils_default[location.countryId] : null;
  if (!plot || !soil) throw new Error("Invalid field location.");
  return {
    ...FIELD_ROVER_PARAMETERS,
    tractionCoefficient: FIELD_ROVER_PARAMETERS.tractionCoefficient * plot.tractionMultiplier * soil.tractionMultiplier,
    rollingResistanceCoefficient: FIELD_ROVER_PARAMETERS.rollingResistanceCoefficient * plot.rollingMultiplier * soil.rollingMultiplier
  };
}
function customFieldParameters(base, report) {
  const radius = report.wheelRadiusM;
  return {
    ...base,
    massKg: report.totalMassKg,
    wheelRadiusM: radius,
    wheelTrackM: report.wheelTrackM,
    wheelbaseM: report.wheelBaseM,
    peakWheelTorqueNm: report.availableTorqueNm * 0.5,
    maxWheelRadPerSecond: Math.min(2.4, report.topSpeedMps) / radius,
    tractionCoefficient: Math.min(1.5, report.effectiveTraction * base.tractionCoefficient / 0.55),
    batteryCapacityWh: report.effectiveBatteryWh,
    motorEfficiency: 0.68,
    toolPowerW: report.toolPowerW
  };
}
function createFieldRoverState(x, z, heading, capacity = FIELD_ROVER_PARAMETERS.batteryCapacityWh) {
  return {
    tick: 0,
    xM: x,
    zM: z,
    headingRad: -heading,
    linearVelocityMps: 0,
    yawRateRadPerSecond: 0,
    batteryWh: capacity
  };
}
function stepFieldRover(runtime, initial, mask, toolActive, parameters = FIELD_ROVER_PARAMETERS) {
  if (runtime.version !== 3 || Math.abs(runtime.fixedStepSeconds - 1 / 60) > 1e-9) {
    throw new Error("Unsupported field physics runtime.");
  }
  const throttle = Number(Boolean(mask & 1)) - Number(Boolean(mask & 2));
  const steer = Number(Boolean(mask & 4)) - Number(Boolean(mask & 8));
  return stepFieldRoverCommand(runtime, initial, throttle, steer, toolActive, parameters);
}
function stepFieldRoverCommand(runtime, initial, throttle, steer, toolActive, parameters) {
  if (runtime.version !== 3 || Math.abs(runtime.fixedStepSeconds - 1 / 60) > 1e-9) throw new Error("Unsupported field physics runtime.");
  const clamp2 = (v) => Math.max(-1, Math.min(1, Number.isFinite(v) ? v : 0));
  let state = initial;
  throttle = clamp2(throttle);
  steer = clamp2(steer);
  for (let i = 0; i < 3; i++) {
    const targetYaw = -steer * 1.7;
    const steering = Math.max(-1, Math.min(1, (state.yawRateRadPerSecond - targetYaw) * 0.35));
    const powered = state.batteryWh > 0;
    state = runtime.step(state, {
      throttle: powered ? Math.round(throttle * 32767) : 0,
      steering: powered ? Math.round(steering * 32767) : 0,
      toolActive: powered && toolActive
    }, parameters).state;
  }
  return state;
}

// mechacore/wasm.mjs
var STATE_PTR = 4096;
var INPUT_PTR = 4160;
var PARAMS_PTR = 4224;
var OUTPUT_PTR = 4320;
var STATE_BYTES = 56;
var REPORT_BYTES = 96;
var PARAMETER_VALUES = [
  "massKg",
  "wheelRadiusM",
  "wheelTrackM",
  "wheelbaseM",
  "peakWheelTorqueNm",
  "maxWheelRadPerSecond",
  "tractionCoefficient",
  "slopeDegrees",
  "rollingResistanceCoefficient",
  "batteryCapacityWh",
  "motorEfficiency",
  "toolPowerW"
];
function viewFor(memory) {
  if (memory.buffer.byteLength < OUTPUT_PTR + REPORT_BYTES) {
    memory.grow(Math.ceil((OUTPUT_PTR + REPORT_BYTES - memory.buffer.byteLength) / 65536));
  }
  return new DataView(memory.buffer);
}
function writeState(view, ptr, state) {
  view.setBigUint64(ptr, BigInt(state.tick), true);
  view.setFloat64(ptr + 8, state.xM, true);
  view.setFloat64(ptr + 16, state.zM, true);
  view.setFloat64(ptr + 24, state.headingRad, true);
  view.setFloat64(ptr + 32, state.linearVelocityMps, true);
  view.setFloat64(ptr + 40, state.yawRateRadPerSecond, true);
  view.setFloat64(ptr + 48, state.batteryWh, true);
}
function readState(view, ptr) {
  return {
    tick: Number(view.getBigUint64(ptr, true)),
    xM: view.getFloat64(ptr + 8, true),
    zM: view.getFloat64(ptr + 16, true),
    headingRad: view.getFloat64(ptr + 24, true),
    linearVelocityMps: view.getFloat64(ptr + 32, true),
    yawRateRadPerSecond: view.getFloat64(ptr + 40, true),
    batteryWh: view.getFloat64(ptr + 48, true)
  };
}
function errorMessage(code) {
  return {
    1: "Invalid MechaCore rover parameters.",
    2: "Invalid MechaCore initial state.",
    3: "MechaCore replay exceeds its maximum tick count.",
    4: "MechaCore simulation tick overflowed.",
    5: "MechaCore received an invalid memory pointer."
  }[code] ?? `MechaCore failed with error ${code}.`;
}
async function loadMechaCore(source) {
  const bytes = await source;
  const { instance } = await WebAssembly.instantiate(bytes);
  const exports2 = instance.exports;
  const {
    memory,
    mechacore_runtime_version: runtimeVersion,
    mechacore_max_replay_steps: maxReplaySteps,
    mechacore_fixed_step_seconds: fixedStepSeconds,
    mechacore_step: rawStep,
    mechacore_state_hash: rawHash
  } = exports2;
  if (!(memory instanceof WebAssembly.Memory) || typeof runtimeVersion !== "function" || typeof maxReplaySteps !== "function" || typeof fixedStepSeconds !== "function" || typeof rawStep !== "function" || typeof rawHash !== "function") {
    throw new Error("The MechaCore WebAssembly module is missing required exports.");
  }
  const step = (initial, input, parameters) => {
    if (!Number.isInteger(input.throttle) || input.throttle < -32768 || input.throttle > 32767 || !Number.isInteger(input.steering) || input.steering < -32768 || input.steering > 32767 || typeof input.toolActive !== "boolean") {
      throw new Error("MechaCore input must use signed 16-bit controls and a boolean tool state.");
    }
    const view = viewFor(memory);
    writeState(view, STATE_PTR, initial);
    view.setInt16(INPUT_PTR, input.throttle, true);
    view.setInt16(INPUT_PTR + 2, input.steering, true);
    view.setUint8(INPUT_PTR + 4, input.toolActive ? 1 : 0);
    PARAMETER_VALUES.forEach((key, index) => view.setFloat64(PARAMS_PTR + index * 8, parameters[key], true));
    const code = rawStep(STATE_PTR, INPUT_PTR, PARAMS_PTR, OUTPUT_PTR);
    if (code !== 0) throw new Error(errorMessage(code));
    const state = readState(view, OUTPUT_PTR);
    return {
      state,
      leftWheelForceN: view.getFloat64(OUTPUT_PTR + STATE_BYTES, true),
      rightWheelForceN: view.getFloat64(OUTPUT_PTR + STATE_BYTES + 8, true),
      tractionLimited: view.getUint8(OUTPUT_PTR + STATE_BYTES + 16) !== 0,
      electricalEnergyWh: view.getFloat64(OUTPUT_PTR + STATE_BYTES + 24, true),
      mechanicalPowerW: view.getFloat64(OUTPUT_PTR + STATE_BYTES + 32, true)
    };
  };
  const stateHash = (state) => {
    const view = viewFor(memory);
    const stateBits = [state.xM, state.zM, state.headingRad, state.linearVelocityMps, state.yawRateRadPerSecond, state.batteryWh].map((value) => {
      view.setFloat64(OUTPUT_PTR, value, true);
      return view.getBigUint64(OUTPUT_PTR, true);
    });
    return BigInt.asUintN(64, rawHash(BigInt(state.tick), ...stateBits));
  };
  const replay = (initial, inputs, parameters) => {
    if (!Array.isArray(inputs) || inputs.length > maxReplaySteps()) throw new Error(errorMessage(3));
    let state = initial;
    for (const input of inputs) state = step(state, input, parameters).state;
    return state;
  };
  return { version: runtimeVersion(), maxReplaySteps: maxReplaySteps(), fixedStepSeconds: fixedStepSeconds(), step, replay, stateHash };
}

// src/game/verifiedField.ts
var VERIFIED_FIELD_VERSION = 5;
var VERIFIED_FIELD_STEP_MS = 50;
var VERIFIED_FIELD_MAX_TICKS = 6e3;
var VERIFIED_FIELD_PARTS = ["imu_tof", "maixsense_cam", "estop_tool"];
var VerifiedField = class {
  constructor(seed, kind, runtime, cropId = "tomato", location = DEFAULT_FIELD_LOCATION, robot = null) {
    this.kind = kind;
    this.runtime = runtime;
    this.cropId = cropId;
    this.location = location;
    this.robot = robot;
    if (!Number.isSafeInteger(seed) || seed < 0 || seed > 4294967295) throw new Error("Invalid field seed.");
    if (kind !== "harvest" && kind !== "patrol") throw new Error("Invalid mission kind.");
    if (!VERIFIED_CROP_CATALOG.some((crop) => crop.id === cropId) || kind === "patrol" && cropId !== "tomato") {
      throw new Error("Invalid field crop.");
    }
    const base = fieldRoverParameters(location);
    this.robotReport = robot ? verifiedRobotReport(robot) : null;
    this.parameters = this.robotReport ? customFieldParameters(base, this.robotReport) : base;
    if (this.robotReport) {
      this.parts.clear();
      const caps = this.robotReport.capabilities;
      if (caps.includes("opencv")) this.parts.add("maixsense_cam");
      if (caps.includes("lidar")) this.parts.add("imu_tof");
      if (caps.includes("laser")) this.parts.add("estop_tool");
      const halfTrack = this.robotReport.wheelTrackM / 8;
      const halfBase = this.robotReport.wheelBaseM / 8;
      this.footprint = {
        radius: Math.hypot(halfTrack, halfBase) + this.robotReport.wheelRadiusM / 4,
        wheelHalfTrack: halfTrack,
        wheelHalfBase: halfBase
      };
    }
    this.engine = new FieldMissionEngine(seed);
    if (cropId !== "tomato") {
      this.engine.fieldType = cropId;
      this.engine.resetField(seed);
    }
    this.engine.controlMode = "manual";
    this.rover = createFieldRoverState(this.engine.x, this.engine.z, this.engine.headingRad, this.parameters.batteryCapacityWh);
    const shift = (seed % 11 - 5) * 0.01;
    this.patrolTargets = kind === "patrol" ? [
      { x: -0.72 + shift, z: -0.56, progress: 0, deterred: false },
      { x: 0.72 + shift, z: 0.56, progress: 0, deterred: false }
    ] : [];
  }
  kind;
  runtime;
  cropId;
  location;
  robot;
  engine;
  parts = new Set(VERIFIED_FIELD_PARTS);
  robotReport;
  footprint;
  routeIndex = 0;
  routeDwell = 0;
  trace = [];
  patrolTargets;
  ticks = 0;
  rover;
  parameters;
  step(mask) {
    if (!validFieldInput(mask) || this.ticks >= VERIFIED_FIELD_MAX_TICKS) throw new Error("Invalid field input or tick limit reached.");
    const scale = this.robot ? 4 : 1;
    let throttle = Number(Boolean(mask & 1)) - Number(Boolean(mask & 2));
    let steer = Number(Boolean(mask & 4)) - Number(Boolean(mask & 8));
    let toolActive = Boolean(mask & 16);
    if (this.robot?.mode === "program" || this.robot?.mode === "assist") {
      if (this.robot.mode === "program" && mask !== 0 && mask !== 16) throw new Error("Program mode accepts only enable or stop.");
      const frame = this.sensorFrame(Boolean(mask & 16) && this.robot.mode === "program");
      const output = evaluateBotLogicGraph(this.robot.graph, this.robotReport.capabilities, frame);
      const enabled = Boolean(mask & 16);
      if (this.robot.mode === "program") {
        throttle = enabled ? output.axleThrottle : 0;
        steer = enabled ? output.steerNorm : 0;
      }
      toolActive = enabled && (this.kind === "harvest" ? output.fireLaser : output.deterrentActive);
    } else if (this.robot && mask & 16) {
      toolActive = this.kind === "harvest" ? this.robotReport.capabilities.includes("laser") : this.robotReport.capabilities.includes("deterrent");
    }
    toolActive = toolActive && this.rover.batteryWh > 0;
    const physical = {
      ...this.rover,
      xM: this.rover.xM * scale,
      zM: this.rover.zM * scale,
      linearVelocityMps: this.rover.linearVelocityMps * scale
    };
    const proposed = this.robot ? stepFieldRoverCommand(this.runtime, physical, throttle, steer, toolActive, this.parameters) : stepFieldRover(this.runtime, physical, mask, toolActive && this.kind === "harvest", this.parameters);
    const motion = {
      ...proposed,
      xM: proposed.xM / scale,
      zM: proposed.zM / scale,
      linearVelocityMps: proposed.linearVelocityMps / scale
    };
    this.engine.step(VERIFIED_FIELD_STEP_MS / 1e3, this.parts, "laser", {
      forward: throttle > 0,
      backward: throttle < 0,
      left: steer > 0,
      right: steer < 0,
      fire: this.kind === "harvest" && toolActive
    }, {
      x: motion.xM,
      z: motion.zM,
      headingRad: -motion.headingRad,
      linearVelMps: motion.linearVelocityMps,
      angularVelRadS: -motion.yawRateRadPerSecond,
      footprint: this.footprint
    });
    const x = Math.max(-1.5, Math.min(1.5, this.engine.x));
    const z = Math.max(-1.1, Math.min(1.1, this.engine.z));
    if (x !== this.engine.x || z !== this.engine.z) {
      this.engine.x = x;
      this.engine.z = z;
      this.engine.linearVelMps = 0;
    }
    this.rover = {
      ...motion,
      xM: this.engine.x,
      zM: this.engine.z,
      headingRad: -this.engine.headingRad,
      linearVelocityMps: this.engine.linearVelMps,
      yawRateRadPerSecond: -this.engine.angularVelRadS
    };
    this.engine.batteryPct = this.rover.batteryWh / this.parameters.batteryCapacityWh * 100;
    for (const target of this.patrolTargets) {
      if (target.deterred) continue;
      const nearby = Math.hypot(this.engine.x - target.x, this.engine.z - target.z) <= 0.4;
      target.progress = nearby && this.rover.batteryWh > 0 && toolActive ? target.progress + 1 : 0;
      if (target.progress >= 20) target.deterred = true;
    }
    this.ticks++;
    const last = this.trace[this.trace.length - 1];
    if (last && last[0] === mask) last[1]++;
    else this.trace.push([mask, 1]);
  }
  sensorFrame(advanceRoute) {
    const e = this.engine, c = Math.cos(e.headingRad), s = Math.sin(e.headingRad);
    const local = (x, z) => ({ x: (x - e.x) * c - (z - e.z) * s, z: (x - e.x) * s + (z - e.z) * c });
    let weed = null;
    for (const w of e.weeds) {
      if (w.eliminated) continue;
      const p = local(w.x, w.z);
      if (p.x > 0 && p.x < (this.robot?.mode === "program" ? 0.46 : 0.7) && Math.abs(p.z) < (this.robot?.mode === "program" ? 0.2 : 0.35) && (!weed || Math.hypot(p.x, p.z) < Math.hypot(weed.x, weed.z))) weed = p;
    }
    let obstacleDist = 2.8, clearSteer = 0;
    for (const o of e.obstacles) {
      if (!o.active || o.kind === "mud") continue;
      const p = local(o.x, o.z);
      if (p.x > 0 && Math.abs(p.z) < 0.4 && p.x < obstacleDist) {
        obstacleDist = Math.max(0, p.x - o.radius - (this.footprint?.radius ?? 0.165));
        clearSteer = p.z >= 0 ? 0.8 : -0.8;
      }
    }
    const target = this.patrolTargets.filter((t) => !t.deterred).map((t) => local(t.x, t.z)).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0];
    const alert = Boolean(target && Math.hypot(target.x, target.z) <= 0.4);
    const route = advanceRoute && this.robot?.graph.nodes.some((n) => n.kind === "logic_field_route") ? this.fieldRoute() : { throttle: 0, steer: 0 };
    return {
      fieldRouteThrottle: route.throttle,
      fieldRouteSteer: route.steer,
      timeSec: this.ticks * 0.05,
      batteryPct: e.batteryPct,
      speedMps: Math.abs(this.rover.linearVelocityMps) * 4,
      weedDetected: Boolean(weed),
      weedOffsetX: weed ? Math.max(-1, Math.min(1, -weed.z / Math.max(0.1, weed.x))) : 0,
      weedConfidencePct: weed ? 95 : 0,
      frontObstacleDistM: obstacleDist,
      clearSteer,
      intruderAlert: alert,
      intruderBearing: alert && target ? Math.max(-1, Math.min(1, target.z / 0.4)) : 0,
      soilMoisturePct: e.soilMoisturePct,
      cropReady: e.crops.some((p) => !p.damaged && Math.hypot(p.x - e.x, p.z - e.z) < 0.9)
    };
  }
  /** Idealized localization for the optional field route controller. */
  fieldRoute() {
    const e = this.engine;
    const route = this.kind === "harvest" ? [{ x: 1.48, z: -0.84 }, { x: 1.48, z: 0.28 }, { x: -1.48, z: 0.28 }, { x: -1.48, z: 0.84 }, { x: 1.48, z: 0.84 }] : [
      { x: this.patrolTargets[0].x, z: this.patrolTargets[0].z, dwell: true },
      { x: -1.42, z: -1.05 },
      { x: 1.42, z: -1.05 },
      { x: 1.42, z: 1.05 },
      { x: this.patrolTargets[1].x, z: this.patrolTargets[1].z, dwell: true }
    ];
    const point = route[this.routeIndex];
    if (!point) return { throttle: 0, steer: 0 };
    const dx = point.x - e.x, dz = point.z - e.z, distance = Math.hypot(dx, dz);
    if (point.dwell && distance < 0.22) {
      if (++this.routeDwell >= 25) {
        this.routeIndex++;
        this.routeDwell = 0;
      }
      return { throttle: 0, steer: 0 };
    }
    if (!point.dwell && distance < 0.06) {
      this.routeIndex++;
      return { throttle: 0, steer: 0 };
    }
    this.routeDwell = 0;
    const desired = Math.atan2(-dz, dx);
    const error = Math.atan2(Math.sin(desired - e.headingRad), Math.cos(desired - e.headingRad));
    const steer = Math.max(-1, Math.min(1, 2 * error - 0.4 * e.angularVelRadS));
    const throttle = Math.abs(error) > 0.24 ? 0 : Math.max(0, Math.min(0.65, (0.075 - e.linearVelMps) * 8 + 0.12));
    return { throttle, steer };
  }
  getTrace() {
    return this.trace.map(([mask, count]) => [mask, count]);
  }
  getResult() {
    const harvest = assessFieldHarvest(this.engine.weeds, this.engine.crops);
    const deterredIntruders = this.patrolTargets.filter((target) => target.deterred).length;
    return {
      ticks: this.ticks,
      clearedWeeds: harvest.clearedWeeds,
      safeCrops: harvest.safeCrops,
      deterredIntruders,
      eligible: this.kind === "patrol" ? deterredIntruders === this.patrolTargets.length : harvest.eligible
    };
  }
  /** Diagnostic digest for comparing browser and server builds. Rewards never trust a client digest. */
  getReplayResult() {
    const quantize = (n) => Math.round(n * 1e6);
    const e = this.engine;
    const state = JSON.stringify([
      this.robot?.revision ?? null,
      this.robot?.mode ?? null,
      this.routeIndex,
      this.routeDwell,
      this.cropId,
      this.location.plotId,
      this.location.countryId,
      this.runtime.stateHash(this.rover).toString(16),
      this.ticks,
      quantize(e.x),
      quantize(e.z),
      quantize(e.headingRad),
      quantize(e.linearVelMps),
      quantize(e.angularVelRadS),
      quantize(e.batteryPct),
      e.weeds.map((w) => [w.eliminated, quantize(w.treatProgress)]),
      e.crops.map((c) => c.damaged),
      this.patrolTargets.map((t) => [t.progress, t.deterred])
    ]);
    let hash = 2166136261;
    for (let i = 0; i < state.length; i++) hash = Math.imul(hash ^ state.charCodeAt(i), 16777619) >>> 0;
    return { ...this.getResult(), stateHash: hash.toString(16).padStart(8, "0") };
  }
};
function validFieldInput(mask) {
  return Number.isInteger(mask) && mask >= 0 && mask <= 31 && (mask & 3) !== 3 && (mask & 12) !== 12;
}
function validateFieldTrace(trace) {
  if (!Array.isArray(trace) || trace.length < 1 || trace.length > VERIFIED_FIELD_MAX_TICKS) throw new Error("Invalid field trace length.");
  let ticks = 0;
  for (const run of trace) {
    if (!Array.isArray(run) || run.length !== 2 || !validFieldInput(run[0]) || !Number.isSafeInteger(run[1]) || run[1] < 1) throw new Error("Invalid field trace run.");
    ticks += run[1];
    if (ticks > VERIFIED_FIELD_MAX_TICKS) throw new Error("Field trace exceeds the tick limit.");
  }
  return ticks;
}
function replayVerifiedField(seed, trace, kind, runtime, cropId = "tomato", location = DEFAULT_FIELD_LOCATION, robot = null) {
  validateFieldTrace(trace);
  const field = new VerifiedField(seed, kind, runtime, cropId, location, robot);
  for (const [mask, count] of trace) {
    for (let i = 0; i < count; i++) field.step(mask);
  }
  return field.getReplayResult();
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  VERIFIED_FIELD_MAX_TICKS,
  VERIFIED_FIELD_PARTS,
  VERIFIED_FIELD_STEP_MS,
  VERIFIED_FIELD_VERSION,
  VerifiedField,
  loadMechaCore,
  replayVerifiedField,
  validFieldInput,
  validateFieldTrace,
  validateVerifiedRobot
});
