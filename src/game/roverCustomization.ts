export type ChassisSkinId =
  | 'walnut_heritage'
  | 'brushed_titanium'
  | 'carbon_stealth'
  | 'agritech_emerald'
  | 'arctic_survey'
  | 'crimson_hazard';

export type LidarMountStyleId =
  | 'low_profile_deck'
  | 'elevated_mast'
  | 'cantilever_hood'
  | 'dual_pod_stereo';

export type LaserColorPresetId =
  | 'cyan_450nm'
  | 'emerald_532nm'
  | 'crimson_650nm'
  | 'violet_405nm'
  | 'amber_594nm';

export interface SimulationRoverCustomization {
  chassisSkin: ChassisSkinId;
  lidarMount: LidarMountStyleId;
  laserColor: LaserColorPresetId;
}

export interface ChassisSkinPreset {
  id: ChassisSkinId;
  name: string;
  finishSpec: string;
  deckHex: number;
  legHex: number;
  trimHex: number;
  swatchCss: string;
  accentCss: string;
  roughness: number;
  metalness: number;
  useWoodGrain: boolean;
}

export interface LidarMountPreset {
  id: LidarMountStyleId;
  name: string;
  mountSpec: string;
  elevationMm: number;
  fovLabel: string;
}

export interface LaserColorPreset {
  id: LaserColorPresetId;
  name: string;
  wavelengthLabel: string;
  powerClass: string;
  beamHex: number;
  coreHex: number;
  collarHex: number;
  swatchCss: string;
}

export const CHASSIS_SKIN_PRESETS: ChassisSkinPreset[] = [
  {
    id: 'walnut_heritage',
    name: 'Walnut Fieldcraft',
    finishSpec: 'Hardwood laminate · Brass standoffs',
    deckHex: 0x9c5e34,
    legHex: 0x804623,
    trimHex: 0xd8dee6,
    swatchCss: '#9c5e34',
    accentCss: '#c59b43',
    roughness: 0.62,
    metalness: 0.04,
    useWoodGrain: true,
  },
  {
    id: 'brushed_titanium',
    name: 'Brushed Titanium',
    finishSpec: 'CNC alloy · Anodized satin finish',
    deckHex: 0xd4dde7,
    legHex: 0xa7b4c4,
    trimHex: 0x475569,
    swatchCss: '#cbd5e1',
    accentCss: '#64748b',
    roughness: 0.24,
    metalness: 0.88,
    useWoodGrain: false,
  },
  {
    id: 'carbon_stealth',
    name: 'Carbon Composite',
    finishSpec: 'Matte weave · Low-glare graphite',
    deckHex: 0x262d37,
    legHex: 0x191f26,
    trimHex: 0x334155,
    swatchCss: '#27303c',
    accentCss: '#64748b',
    roughness: 0.36,
    metalness: 0.44,
    useWoodGrain: false,
  },
  {
    id: 'agritech_emerald',
    name: 'Agri-Tech Emerald',
    finishSpec: 'Powder-coated steel · Field green',
    deckHex: 0x257845,
    legHex: 0x185530,
    trimHex: 0xd8dee6,
    swatchCss: '#257845',
    accentCss: '#34d399',
    roughness: 0.32,
    metalness: 0.62,
    useWoodGrain: false,
  },
  {
    id: 'arctic_survey',
    name: 'Survey Ceramic',
    finishSpec: 'High-visibility matte polymer · Slate',
    deckHex: 0xeef2f6,
    legHex: 0xcbd5e1,
    trimHex: 0x1e293b,
    swatchCss: '#e2e8f0',
    accentCss: '#0ea5e9',
    roughness: 0.36,
    metalness: 0.14,
    useWoodGrain: false,
  },
  {
    id: 'crimson_hazard',
    name: 'Crimson Safety',
    finishSpec: 'High-contrast industrial red · Gunmetal',
    deckHex: 0xb91c1c,
    legHex: 0x7f1d1d,
    trimHex: 0x1f2937,
    swatchCss: '#b91c1c',
    accentCss: '#f59e0b',
    roughness: 0.32,
    metalness: 0.46,
    useWoodGrain: false,
  },
];

export const LIDAR_MOUNT_PRESETS: LidarMountPreset[] = [
  {
    id: 'low_profile_deck',
    name: 'Center Deck Puck',
    mountSpec: 'Compact 360° puck · Center riser',
    elevationMm: 148,
    fovLabel: '360° Horizon',
  },
  {
    id: 'elevated_mast',
    name: 'Elevated RTK Mast',
    mountSpec: 'Carbon tower · Over-canopy clearance',
    elevationMm: 256,
    fovLabel: '360° Clear Sky',
  },
  {
    id: 'cantilever_hood',
    name: 'Gantry Hood Gimbal',
    mountSpec: 'Forward bridge · Roll-cage guard',
    elevationMm: 288,
    fovLabel: '270° Forward+',
  },
  {
    id: 'dual_pod_stereo',
    name: 'Dual Side Pods',
    mountSpec: 'Twin wing brackets · Furrow lateral',
    elevationMm: 165,
    fovLabel: 'Dual 180° Wings',
  },
];

export const LASER_COLOR_PRESETS: LaserColorPreset[] = [
  {
    id: 'cyan_450nm',
    name: 'Cobalt Cyan',
    wavelengthLabel: '450 nm',
    powerClass: '12W Diode',
    beamHex: 0x38bdf8,
    coreHex: 0xbae6fd,
    collarHex: 0x0284c7,
    swatchCss: '#38bdf8',
  },
  {
    id: 'emerald_532nm',
    name: 'Emerald DPSS',
    wavelengthLabel: '532 nm',
    powerClass: '10W Optical',
    beamHex: 0x22c55e,
    coreHex: 0xbbf7d0,
    collarHex: 0x15803d,
    swatchCss: '#22c55e',
  },
  {
    id: 'crimson_650nm',
    name: 'Thermal Crimson',
    wavelengthLabel: '650 nm',
    powerClass: '15W Ablation',
    beamHex: 0xef4444,
    coreHex: 0xfecaca,
    collarHex: 0xb91c1c,
    swatchCss: '#ef4444',
  },
  {
    id: 'violet_405nm',
    name: 'Actinic Violet',
    wavelengthLabel: '405 nm',
    powerClass: '11W Fine Spot',
    beamHex: 0xa855f7,
    coreHex: 0xe9d5ff,
    collarHex: 0x7e22ce,
    swatchCss: '#a855f7',
  },
  {
    id: 'amber_594nm',
    name: 'Amber Gold',
    wavelengthLabel: '594 nm',
    powerClass: '14W Pulsed',
    beamHex: 0xf59e0b,
    coreHex: 0xfef08a,
    collarHex: 0xb45309,
    swatchCss: '#f59e0b',
  },
];

export const DEFAULT_SIM_ROVER_CUSTOMIZATION: SimulationRoverCustomization = {
  chassisSkin: 'walnut_heritage',
  lidarMount: 'low_profile_deck',
  laserColor: 'cyan_450nm',
};

export const SIM_ROVER_CUSTOMIZATION_STORAGE_KEY = 'robofarma_sim_customization_v1';

export function getChassisSkinPreset(id: ChassisSkinId): ChassisSkinPreset {
  return CHASSIS_SKIN_PRESETS.find((p) => p.id === id) ?? CHASSIS_SKIN_PRESETS[0];
}

export function getLidarMountPreset(id: LidarMountStyleId): LidarMountPreset {
  return LIDAR_MOUNT_PRESETS.find((p) => p.id === id) ?? LIDAR_MOUNT_PRESETS[0];
}

export function getLaserColorPreset(id: LaserColorPresetId): LaserColorPreset {
  return LASER_COLOR_PRESETS.find((p) => p.id === id) ?? LASER_COLOR_PRESETS[0];
}

export function loadSavedSimulationCustomization(): SimulationRoverCustomization {
  if (typeof window === 'undefined') return DEFAULT_SIM_ROVER_CUSTOMIZATION;
  try {
    const raw = window.localStorage.getItem(SIM_ROVER_CUSTOMIZATION_STORAGE_KEY);
    if (!raw) return DEFAULT_SIM_ROVER_CUSTOMIZATION;
    const parsed = JSON.parse(raw) as Partial<SimulationRoverCustomization>;
    return {
      chassisSkin: CHASSIS_SKIN_PRESETS.some((p) => p.id === parsed.chassisSkin)
        ? (parsed.chassisSkin as ChassisSkinId)
        : DEFAULT_SIM_ROVER_CUSTOMIZATION.chassisSkin,
      lidarMount: LIDAR_MOUNT_PRESETS.some((p) => p.id === parsed.lidarMount)
        ? (parsed.lidarMount as LidarMountStyleId)
        : DEFAULT_SIM_ROVER_CUSTOMIZATION.lidarMount,
      laserColor: LASER_COLOR_PRESETS.some((p) => p.id === parsed.laserColor)
        ? (parsed.laserColor as LaserColorPresetId)
        : DEFAULT_SIM_ROVER_CUSTOMIZATION.laserColor,
    };
  } catch {
    return DEFAULT_SIM_ROVER_CUSTOMIZATION;
  }
}
