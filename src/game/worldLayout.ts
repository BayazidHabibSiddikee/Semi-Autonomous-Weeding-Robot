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

export function isInsideExclusionZone(x: number, z: number, margin = 0.25): boolean {
  // Central Control Center courtyard
  if (
    Math.abs(x) < CONTROL_CENTER_BOUNDS.courtyardHalfW + margin &&
    Math.abs(z) < CONTROL_CENTER_BOUNDS.courtyardHalfD + margin
  ) {
    return true;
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
