import { CropFieldId } from './types';

export type EstateFieldId =
  | 'north'
  | 'northeast'
  | 'east'
  | 'southeast'
  | 'south'
  | 'southwest'
  | 'west'
  | 'northwest'
  | 'far_north'
  | 'far_east'
  | 'far_south'
  | 'far_west';

export interface EstateFieldSpec {
  id: EstateFieldId;
  label: string;
  shortLabel: string;
  defaultCrop: CropFieldId;
  centerX: number;
  centerZ: number;
  plotHalfW: number;
  plotHalfD: number;
  botIds: [string];
}

export interface CultivatedPlotSpec {
  id: string;
  label: string;
  shortLabel: string;
  defaultCrop: CropFieldId;
  centerX: number;
  centerZ: number;
  plotHalfW: number;
  plotHalfD: number;
}

export interface FarmRoadSegment {
  id: string;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  width: number;
}

export const ESTATE_HALF_X = 34.0;
export const ESTATE_HALF_Z = 29.0;

export const HERO_FIELD_OFFSET = {
  x: 0,
  z: -10.5,
} as const;

export const CONTROL_CENTER_BOUNDS = {
  halfW: 2.05,
  halfD: 1.55,
  height: 2.35,
  doorHalfW: 0.62,
  courtyardHalfW: 3.0,
  courtyardHalfD: 2.5,
} as const;

export interface FlowerGardenSpec {
  id: string;
  label: string;
  centerX: number;
  centerZ: number;
  halfW: number;
  halfD: number;
}

// 6 flower garden pockets positioned cleanly in open estate meadows away from roads & crop fields
export const FLOWER_GARDENS: FlowerGardenSpec[] = [
  { id: 'garden_ne_annex', label: 'NE Floral Bed', centerX: 12.6, centerZ: -22.5, halfW: 3.1, halfD: 1.4 },
  { id: 'garden_nw_annex', label: 'NW Floral Bed', centerX: -12.6, centerZ: -22.5, halfW: 3.1, halfD: 1.4 },
  { id: 'garden_se_annex', label: 'SE Floral Bed', centerX: 12.6, centerZ: 22.5, halfW: 3.1, halfD: 1.4 },
  { id: 'garden_sw_annex', label: 'SW Floral Bed', centerX: -12.6, centerZ: 22.5, halfW: 3.1, halfD: 1.4 },
  { id: 'garden_w_meadow', label: 'West Floral Sanctuary', centerX: -12.8, centerZ: -6.2, halfW: 3.1, halfD: 1.4 },
  { id: 'garden_e_meadow', label: 'East Floral Sanctuary', centerX: 15.2, centerZ: 6.2, halfW: 2.4, halfD: 1.4 },
];

export interface ChargingDockSlot {
  bayId: number;
  dockX: number;
  dockZ: number;
  facingRad: number;
  covered: boolean;
}

export const CHARGING_DOCK_SLOTS: ChargingDockSlot[] = [
  // 6 covered inductive charging bays under the solar canopy
  { bayId: 1, dockX: 7.65, dockZ: 5.52, facingRad: -Math.PI / 2, covered: true },
  { bayId: 2, dockX: 9.0, dockZ: 5.52, facingRad: -Math.PI / 2, covered: true },
  { bayId: 3, dockX: 10.35, dockZ: 5.52, facingRad: -Math.PI / 2, covered: true },
  { bayId: 4, dockX: 7.65, dockZ: 6.88, facingRad: Math.PI / 2, covered: true },
  { bayId: 5, dockX: 9.0, dockZ: 6.88, facingRad: Math.PI / 2, covered: true },
  { bayId: 6, dockX: 10.35, dockZ: 6.88, facingRad: Math.PI / 2, covered: true },
  // 6 overflow rapid-staging charging pads along the adjacent concrete apron
  { bayId: 7, dockX: 7.4, dockZ: 8.18, facingRad: Math.PI / 2, covered: false },
  { bayId: 8, dockX: 8.85, dockZ: 8.18, facingRad: Math.PI / 2, covered: false },
  { bayId: 9, dockX: 10.3, dockZ: 8.18, facingRad: Math.PI / 2, covered: false },
  { bayId: 10, dockX: 11.75, dockZ: 5.2, facingRad: Math.PI, covered: false },
  { bayId: 11, dockX: 11.75, dockZ: 6.35, facingRad: Math.PI, covered: false },
  { bayId: 12, dockX: 11.75, dockZ: 7.5, facingRad: Math.PI, covered: false },
];

export const CHARGING_STATION_BOUNDS = {
  centerX: 9.0,
  centerZ: 6.2,
  halfW: 2.1,
  halfD: 1.35,
  canopyHeight: 2.25,
  pillarOffsets: [
    [-1.92, -1.2],
    [1.92, -1.2],
    [-1.92, 1.2],
    [1.92, 1.2],
  ] as ReadonlyArray<readonly [number, number]>,
  dockSlots: CHARGING_DOCK_SLOTS,
} as const;

export interface FishPondSpec {
  id: 'pond_east' | 'pond_south' | 'pond_west';
  label: string;
  shortLabel: string;
  fishSpecies: string;
  fishCount: number;
  centerX: number;
  centerZ: number;
  halfW: number;
  halfD: number;
  /** Land-side dock position inside A* walkable grid where transport bots unload feed */
  landDockX: number;
  landDockZ: number;
  /** Pier hopper platform position on bank edge */
  hopperX: number;
  hopperZ: number;
  /** Water-side berth where aquatic feeder bot docks to reload pellets */
  waterDockX: number;
  waterDockZ: number;
  assignedWaterBotId: string;
  waterTintHex: number;
  fishColors: number[];
}

// 3 large aquaculture fish ponds situated immediately after the cultivated crop fields
export const AQUACULTURE_PONDS: FishPondSpec[] = [
  {
    id: 'pond_east',
    label: 'East Pond · Tilapia & Rohu',
    shortLabel: 'POND-E',
    fishSpecies: 'Tilapia & Rohu',
    fishCount: 18,
    centerX: 39.2,
    centerZ: 0,
    halfW: 5.2,
    halfD: 8.2,
    landDockX: 31.8,
    landDockZ: 0,
    hopperX: 33.8,
    hopperZ: 0,
    waterDockX: 35.4,
    waterDockZ: 0,
    assignedWaterBotId: 'aqua-01',
    waterTintHex: 0x0f766e,
    fishColors: [0xf97316, 0x94a3b8, 0xe2e8f0, 0xfbbf24],
  },
  {
    id: 'pond_south',
    label: 'South Pond · Koi & Catfish',
    shortLabel: 'POND-S',
    fishSpecies: 'Golden Koi & Catfish',
    fishCount: 16,
    centerX: 0,
    centerZ: 34.0,
    halfW: 9.0,
    halfD: 4.6,
    landDockX: 0,
    landDockZ: 27.6,
    hopperX: 0,
    hopperZ: 29.2,
    waterDockX: 0,
    waterDockZ: 30.8,
    assignedWaterBotId: 'aqua-02',
    waterTintHex: 0x0e7490,
    fishColors: [0xf97316, 0xef4444, 0xfacc15, 0xf8fafc],
  },
  {
    id: 'pond_west',
    label: 'West Pond · Carp & Pangas',
    shortLabel: 'POND-W',
    fishSpecies: 'Silver Carp & Pangas',
    fishCount: 16,
    centerX: -39.2,
    centerZ: 0,
    halfW: 5.2,
    halfD: 8.2,
    landDockX: -31.8,
    landDockZ: 0,
    hopperX: -33.8,
    hopperZ: 0,
    waterDockX: -35.4,
    waterDockZ: 0,
    assignedWaterBotId: 'aqua-03',
    waterTintHex: 0x0369a1,
    fishColors: [0x38bdf8, 0xe2e8f0, 0xf59e0b, 0xcbd5e1],
  },
];

export const AQUACULTURE_POND_BY_ID: Record<FishPondSpec['id'], FishPondSpec> = Object.fromEntries(
  AQUACULTURE_PONDS.map((p) => [p.id, p])
) as Record<FishPondSpec['id'], FishPondSpec>;

export const AQUACULTURE_FEED_SILO = {
  centerX: 8.4,
  centerZ: -7.6,
  halfW: 1.35,
  halfD: 1.15,
  loadDockX: 6.75,
  loadDockZ: -7.6,
} as const;

// 12 primary agricultural zones blanketing the central, diagonal, and outer estate
export const ESTATE_FIELDS: EstateFieldSpec[] = [
  {
    id: 'north',
    label: 'North · Tomato Zone',
    shortLabel: 'N',
    defaultCrop: 'tomato',
    centerX: 0,
    centerZ: -10.5,
    plotHalfW: 4.4,
    plotHalfD: 3.2,
    botIds: ['rover-01'],
  },
  {
    id: 'northeast',
    label: 'NE · Marigold Zone',
    shortLabel: 'NE',
    defaultCrop: 'flower',
    centerX: 13.5,
    centerZ: -12.5,
    plotHalfW: 4.4,
    plotHalfD: 3.2,
    botIds: ['rover-02'],
  },
  {
    id: 'east',
    label: 'East · Chili Zone',
    shortLabel: 'E',
    defaultCrop: 'chili',
    centerX: 12.0,
    centerZ: 0,
    plotHalfW: 4.4,
    plotHalfD: 3.2,
    botIds: ['rover-03'],
  },
  {
    id: 'southeast',
    label: 'SE · Eggplant Zone',
    shortLabel: 'SE',
    defaultCrop: 'eggplant',
    centerX: 13.5,
    centerZ: 12.5,
    plotHalfW: 4.4,
    plotHalfD: 3.2,
    botIds: ['rover-04'],
  },
  {
    id: 'south',
    label: 'South · Cabbage Zone',
    shortLabel: 'S',
    defaultCrop: 'cabbage',
    centerX: 0,
    centerZ: 11.0,
    plotHalfW: 4.4,
    plotHalfD: 3.2,
    botIds: ['rover-05'],
  },
  {
    id: 'southwest',
    label: 'SW · Strawberry Zone',
    shortLabel: 'SW',
    defaultCrop: 'strawberry',
    centerX: -13.5,
    centerZ: 12.5,
    plotHalfW: 4.4,
    plotHalfD: 3.2,
    botIds: ['rover-06'],
  },
  {
    id: 'west',
    label: 'West · Sweet Corn Zone',
    shortLabel: 'W',
    defaultCrop: 'corn',
    centerX: -12.0,
    centerZ: 0,
    plotHalfW: 4.4,
    plotHalfD: 3.2,
    botIds: ['rover-07'],
  },
  {
    id: 'northwest',
    label: 'NW · Crisp Lettuce Zone',
    shortLabel: 'NW',
    defaultCrop: 'lettuce',
    centerX: -13.5,
    centerZ: -12.5,
    plotHalfW: 4.4,
    plotHalfD: 3.2,
    botIds: ['rover-08'],
  },
  {
    id: 'far_north',
    label: 'North Annex · Sweet Corn',
    shortLabel: 'FN',
    defaultCrop: 'corn',
    centerX: 0,
    centerZ: -22.2,
    plotHalfW: 4.4,
    plotHalfD: 3.2,
    botIds: ['rover-09'],
  },
  {
    id: 'far_east',
    label: 'East Terrace · Strawberry',
    shortLabel: 'FE',
    defaultCrop: 'strawberry',
    centerX: 25.5,
    centerZ: 0,
    plotHalfW: 4.4,
    plotHalfD: 3.2,
    botIds: ['rover-10'],
  },
  {
    id: 'far_south',
    label: 'South Annex · Marigold',
    shortLabel: 'FS',
    defaultCrop: 'flower',
    centerX: 0,
    centerZ: 22.5,
    plotHalfW: 4.4,
    plotHalfD: 3.2,
    botIds: ['rover-11'],
  },
  {
    id: 'far_west',
    label: 'West Terrace · Chili',
    shortLabel: 'FW',
    defaultCrop: 'chili',
    centerX: -25.5,
    centerZ: 0,
    plotHalfW: 4.4,
    plotHalfD: 3.2,
    botIds: ['rover-12'],
  },
];

// 4 additional corner crop fields so every corner of the wide agricultural plain is cultivated
export const OUTER_CORNER_FIELDS: CultivatedPlotSpec[] = [
  {
    id: 'corner_ne',
    label: 'Outer NE · Eggplant Terrace',
    shortLabel: 'CNE',
    defaultCrop: 'eggplant',
    centerX: 24.5,
    centerZ: -17.5,
    plotHalfW: 4.4,
    plotHalfD: 3.2,
  },
  {
    id: 'corner_se',
    label: 'Outer SE · Lettuce Beds',
    shortLabel: 'CSE',
    defaultCrop: 'lettuce',
    centerX: 24.5,
    centerZ: 17.5,
    plotHalfW: 4.4,
    plotHalfD: 3.2,
  },
  {
    id: 'corner_sw',
    label: 'Outer SW · Tomato Reserve',
    shortLabel: 'CSW',
    defaultCrop: 'tomato',
    centerX: -24.5,
    centerZ: 17.5,
    plotHalfW: 4.4,
    plotHalfD: 3.2,
  },
  {
    id: 'corner_nw',
    label: 'Outer NW · Cabbage Terrace',
    shortLabel: 'CNW',
    defaultCrop: 'cabbage',
    centerX: -24.5,
    centerZ: -17.5,
    plotHalfW: 4.4,
    plotHalfD: 3.2,
  },
];

export const ALL_CULTIVATED_FIELDS: CultivatedPlotSpec[] = [
  ...ESTATE_FIELDS,
  ...OUTER_CORNER_FIELDS,
];

// Clean agricultural farm track network connecting Control Center, inner ring, and outer fields without cutting across crop beds
export const FARM_ROAD_SEGMENTS: FarmRoadSegment[] = [
  // Hub doorway & cardinal approaches to inner ring
  { id: 'hub-n', x1: 0, z1: -2.4, x2: 0, z2: -7.1, width: 1.15 },
  { id: 'hub-s', x1: 0, z1: 2.4, x2: 0, z2: 7.6, width: 1.15 },
  { id: 'hub-e', x1: 2.8, z1: 0, x2: 7.4, z2: 0, width: 1.15 },
  { id: 'hub-w', x1: -2.8, z1: 0, x2: -7.4, z2: 0, width: 1.15 },
  // Inner bypass loop around Control Center (x = +-6.0, z = +-5.2)
  { id: 'ring-n', x1: -6.0, z1: -5.2, x2: 6.0, z2: -5.2, width: 1.05 },
  { id: 'ring-s', x1: -6.0, z1: 5.2, x2: 6.0, z2: 5.2, width: 1.05 },
  { id: 'ring-w', x1: -6.0, z1: -17.5, x2: -6.0, z2: 17.5, width: 1.05 },
  { id: 'ring-e', x1: 6.0, z1: -17.5, x2: 6.0, z2: 17.5, width: 1.05 },
  { id: 'spur-charge', x1: 6.0, z1: 6.2, x2: 7.0, z2: 6.2, width: 1.25 },
  // Spurs to diagonal fields (NE, SE, SW, NW) & far North/South annexes
  { id: 'spur-ne', x1: 6.0, z1: -12.5, x2: 9.0, z2: -12.5, width: 0.95 },
  { id: 'spur-se', x1: 6.0, z1: 12.5, x2: 9.0, z2: 12.5, width: 0.95 },
  { id: 'spur-sw', x1: -6.0, z1: 12.5, x2: -9.0, z2: 12.5, width: 0.95 },
  { id: 'spur-nw', x1: -6.0, z1: -12.5, x2: -9.0, z2: -12.5, width: 0.95 },
  { id: 'spur-fn', x1: -6.0, z1: -17.5, x2: 6.0, z2: -17.5, width: 0.95 },
  { id: 'spur-fs', x1: -6.0, z1: 17.5, x2: 6.0, z2: 17.5, width: 0.95 },
  { id: 'spur-fn-entry', x1: 0, z1: -17.5, x2: 0, z2: -18.9, width: 0.95 },
  { id: 'spur-fs-entry', x1: 0, z1: 17.5, x2: 0, z2: 19.2, width: 0.95 },
  // Outer cross-avenues to Far East, Far West & 4 corner terraces (x = +-19.2)
  { id: 'outer-e-link', x1: 6.0, z1: -5.2, x2: 19.2, z2: -5.2, width: 0.95 },
  { id: 'outer-w-link', x1: -19.2, z1: 5.2, x2: -6.0, z2: 5.2, width: 0.95 },
  { id: 'outer-e-spine', x1: 19.2, z1: -17.5, x2: 19.2, z2: 17.5, width: 1.0 },
  { id: 'outer-w-spine', x1: -19.2, z1: -17.5, x2: -19.2, z2: 17.5, width: 1.0 },
  { id: 'spur-fe', x1: 19.2, z1: 0, x2: 21.0, z2: 0, width: 0.95 },
  { id: 'spur-fw', x1: -19.2, z1: 0, x2: -21.0, z2: 0, width: 0.95 },
  { id: 'spur-cne', x1: 19.2, z1: -17.5, x2: 20.0, z2: -17.5, width: 0.95 },
  { id: 'spur-cse', x1: 19.2, z1: 17.5, x2: 20.0, z2: 17.5, width: 0.95 },
  { id: 'spur-csw', x1: -19.2, z1: 17.5, x2: -20.0, z2: 17.5, width: 0.95 },
  { id: 'spur-cnw', x1: -19.2, z1: -17.5, x2: -20.0, z2: -17.5, width: 0.95 },
  // Aquaculture Feed Silo & Pond Feeder Pier logistics lanes
  { id: 'spur-silo', x1: 6.0, z1: -7.6, x2: 7.4, z2: -7.6, width: 1.05 },
  { id: 'spur-pond-e-1', x1: 19.2, z1: -5.2, x2: 31.8, z2: -5.2, width: 0.95 },
  { id: 'spur-pond-e-2', x1: 31.8, z1: -5.2, x2: 31.8, z2: 0, width: 0.95 },
  { id: 'spur-pond-e-3', x1: 31.8, z1: 0, x2: 33.4, z2: 0, width: 1.0 },
  { id: 'spur-pond-w-1', x1: -19.2, z1: 5.2, x2: -31.8, z2: 5.2, width: 0.95 },
  { id: 'spur-pond-w-2', x1: -31.8, z1: 5.2, x2: -31.8, z2: 0, width: 0.95 },
  { id: 'spur-pond-w-3', x1: -31.8, z1: 0, x2: -33.4, z2: 0, width: 1.0 },
  { id: 'spur-pond-s-1', x1: 6.0, z1: 17.5, x2: 6.0, z2: 27.6, width: 0.95 },
  { id: 'spur-pond-s-2', x1: 6.0, z1: 27.6, x2: 0, z2: 27.6, width: 1.0 },
];

export interface FarmSubZoneSpec {
  id: 'zone_a' | 'zone_b' | 'zone_c';
  label: string;
  shortCode: string;
  description: string;
  assignedBotIds: string[];
  fieldIds: EstateFieldId[];
}

export const FARM_SUB_ZONES: FarmSubZoneSpec[] = [
  {
    id: 'zone_a',
    label: 'Zone A: Wheat & Grain',
    shortCode: 'ZA',
    description: 'Cereal grains & sweet corn production',
    assignedBotIds: ['rover-01', 'rover-07', 'rover-09'],
    fieldIds: ['north', 'west', 'far_north'],
  },
  {
    id: 'zone_b',
    label: 'Zone B: Vegetable Crops',
    shortCode: 'ZB',
    description: 'Precision vegetable plots (Tomatoes, Cabbage, Lettuce, Chili, Eggplant)',
    assignedBotIds: ['rover-03', 'rover-04', 'rover-05', 'rover-08', 'rover-10', 'rover-12'],
    fieldIds: ['east', 'southeast', 'south', 'northwest', 'far_east', 'far_west'],
  },
  {
    id: 'zone_c',
    label: 'Zone C: Floral Garden',
    shortCode: 'ZC',
    description: 'Vibrant marigold & specialty floral garden sanctuary',
    assignedBotIds: ['rover-02', 'rover-06', 'rover-11'],
    fieldIds: ['northeast', 'southwest', 'far_south'],
  },
];

export const ESTATE_FIELD_BY_ID: Record<EstateFieldId, EstateFieldSpec> = Object.fromEntries(
  ESTATE_FIELDS.map((f) => [f.id, f])
) as Record<EstateFieldId, EstateFieldSpec>;

export function getFieldForBotIndex(index: number): EstateFieldSpec {
  return ESTATE_FIELDS[index % ESTATE_FIELDS.length];
}

export function findNearestEstateField(x: number, z: number): EstateFieldSpec {
  let best = ESTATE_FIELDS[0];
  let bestDistSq = Infinity;
  for (const f of ESTATE_FIELDS) {
    const dx = x - f.centerX;
    const dz = z - f.centerZ;
    const dSq = dx * dx + dz * dz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      best = f;
    }
  }
  return best;
}

function pointToSegmentDistSq(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): number {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-6) return (px - ax) * (px - ax) + (pz - az) * (pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq));
  const projX = ax + t * dx;
  const projZ = az + t * dz;
  return (px - projX) * (px - projX) + (pz - projZ) * (pz - projZ);
}

export interface NeighborFarmSpec {
  id: 'neighbor_nw' | 'neighbor_ne' | 'neighbor_north' | 'neighbor_sw';
  farmName: string;
  farmerNames: [string, string];
  farmingStyle: string;
  cropFocus: string;
  centerX: number;
  centerZ: number;
  halfW: number;
  halfD: number;
  shedSide: 'west' | 'east' | 'north';
  targetFieldIds: EstateFieldId[];
  accentHex: number;
}

// 4 neighboring manual farms situated right outside our autonomous estate perimeter
export const NEIGHBOR_FARMS: NeighborFarmSpec[] = [
  {
    id: 'neighbor_nw',
    farmName: "Rahman's Manual Homestead",
    farmerNames: ['Rahman Mia', 'Tariq'],
    farmingStyle: 'Hand Hoe & Bamboo Basket',
    cropFocus: 'Chili & Cabbage',
    centerX: -43.5,
    centerZ: -19.5,
    halfW: 5.5,
    halfD: 4.6,
    shedSide: 'west',
    targetFieldIds: ['northwest', 'far_west', 'north'],
    accentHex: 0xc2410c,
  },
  {
    id: 'neighbor_ne',
    farmName: 'Karim & Sons Plot',
    farmerNames: ['Karim Uddin', 'Sajib'],
    farmingStyle: 'Wooden Wheelbarrow & Sickle',
    cropFocus: 'Marigold & Eggplant',
    centerX: 43.5,
    centerZ: -20.5,
    halfW: 5.5,
    halfD: 4.6,
    shedSide: 'east',
    targetFieldIds: ['northeast', 'far_east', 'east'],
    accentHex: 0xb45309,
  },
  {
    id: 'neighbor_north',
    farmName: "Begum's Market Garden",
    farmerNames: ['Halima Begum', 'Rashed'],
    farmingStyle: 'Manual Spade & Hand-Cart',
    cropFocus: 'Tomatoes & Sweet Corn',
    centerX: 14.5,
    centerZ: -36.5,
    halfW: 5.8,
    halfD: 4.2,
    shedSide: 'north',
    targetFieldIds: ['far_north', 'north', 'northeast'],
    accentHex: 0x0f766e,
  },
  {
    id: 'neighbor_sw',
    farmName: 'Das Manual Paddy Farm',
    farmerNames: ['Bimal Das', 'Nitu'],
    farmingStyle: 'Hand Threshing & Carrying Pole',
    cropFocus: 'Strawberry & Corn',
    centerX: -42.5,
    centerZ: 20.5,
    halfW: 5.5,
    halfD: 4.6,
    shedSide: 'west',
    targetFieldIds: ['southwest', 'south', 'far_west'],
    accentHex: 0x9333ea,
  },
];

export function isInsideExclusionZone(x: number, z: number, margin = 0.25): boolean {
  // Central Control Center courtyard
  if (
    Math.abs(x) < CONTROL_CENTER_BOUNDS.courtyardHalfW + margin &&
    Math.abs(z) < CONTROL_CENTER_BOUNDS.courtyardHalfD + margin
  ) {
    return true;
  }
  // Solar EV Charging Station pad & apron
  if (
    Math.abs(x - CHARGING_STATION_BOUNDS.centerX) < CHARGING_STATION_BOUNDS.halfW + 0.35 + margin &&
    Math.abs(z - CHARGING_STATION_BOUNDS.centerZ) < CHARGING_STATION_BOUNDS.halfD + 0.35 + margin
  ) {
    return true;
  }
  // Aquaculture Feed Silo pad
  if (
    Math.abs(x - AQUACULTURE_FEED_SILO.centerX) < AQUACULTURE_FEED_SILO.halfW + 0.25 + margin &&
    Math.abs(z - AQUACULTURE_FEED_SILO.centerZ) < AQUACULTURE_FEED_SILO.halfD + 0.25 + margin
  ) {
    return true;
  }
  // Aquaculture Fish Ponds & embankment berms after the fields
  for (const pond of AQUACULTURE_PONDS) {
    if (
      Math.abs(x - pond.centerX) < pond.halfW + 1.15 + margin &&
      Math.abs(z - pond.centerZ) < pond.halfD + 1.15 + margin
    ) {
      return true;
    }
  }
  // Neighboring Manual Farms outside perimeter
  for (const nf of NEIGHBOR_FARMS) {
    if (
      Math.abs(x - nf.centerX) < nf.halfW + 0.65 + margin &&
      Math.abs(z - nf.centerZ) < nf.halfD + 0.65 + margin
    ) {
      return true;
    }
  }
  // 6 Dedicated Flower Gardens
  for (const g of FLOWER_GARDENS) {
    if (
      Math.abs(x - g.centerX) < g.halfW + 0.22 + margin &&
      Math.abs(z - g.centerZ) < g.halfD + 0.22 + margin
    ) {
      return true;
    }
  }
  // All 16 cultivated crop fields (12 primary zones + 4 outer corner terraces)
  for (const f of ALL_CULTIVATED_FIELDS) {
    if (
      Math.abs(x - f.centerX) < f.plotHalfW + 0.22 + margin &&
      Math.abs(z - f.centerZ) < f.plotHalfD + 0.22 + margin
    ) {
      return true;
    }
  }
  // Structured farm road network
  for (const seg of FARM_ROAD_SEGMENTS) {
    const halfW = seg.width * 0.5 + 0.2 + margin;
    if (pointToSegmentDistSq(x, z, seg.x1, seg.z1, seg.x2, seg.z2) < halfW * halfW) {
      return true;
    }
  }
  return false;
}

/**
 * Splits a bund ("ail") line segment into clean sub-segments that stay strictly outside
 * crop fields, farm roads, flower gardens, the Control Center, and the Charging Station.
 */
export function getClearBundSubSegments(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  margin = 0.24,
  stepM = 0.45
): Array<{ a: { x: number; z: number }; b: { x: number; z: number } }> {
  const totalLen = Math.hypot(bx - ax, bz - az);
  if (totalLen < 0.05) return [];
  const steps = Math.max(1, Math.ceil(totalLen / Math.max(0.15, stepM)));
  const out: Array<{ a: { x: number; z: number }; b: { x: number; z: number } }> = [];
  let runStart: { x: number; z: number } | null = null;
  let runEnd: { x: number; z: number } | null = null;

  for (let i = 0; i < steps; i++) {
    const t0 = i / steps;
    const t1 = (i + 1) / steps;
    const x0 = ax + (bx - ax) * t0;
    const z0 = az + (bz - az) * t0;
    const x1 = ax + (bx - ax) * t1;
    const z1 = az + (bz - az) * t1;
    const xm = (x0 + x1) * 0.5;
    const zm = (z0 + z1) * 0.5;

    const clear =
      !isInsideExclusionZone(xm, zm, margin) &&
      !isInsideExclusionZone(x0, z0, margin * 0.8) &&
      !isInsideExclusionZone(x1, z1, margin * 0.8);

    if (clear) {
      if (!runStart) {
        runStart = { x: x0, z: z0 };
      }
      runEnd = { x: x1, z: z1 };
    } else if (runStart && runEnd) {
      if (Math.hypot(runEnd.x - runStart.x, runEnd.z - runStart.z) >= 0.22) {
        out.push({ a: runStart, b: runEnd });
      }
      runStart = null;
      runEnd = null;
    }
  }

  if (runStart && runEnd && Math.hypot(runEnd.x - runStart.x, runEnd.z - runStart.z) >= 0.22) {
    out.push({ a: runStart, b: runEnd });
  }
  return out;
}
