import {
  BatteryPackId,
  ChassisFinishId,
  CustomRoverHardwareConfig,
  PartId,
  ShopToolModuleId,
  WheelKitId,
} from './types';
import { ROVER_PARTS } from './roverPartsCatalog';
import {
  PlacedRobotModule,
  RosLocomotionType,
  buildPresetModulesForKind,
  computeRosRigidBodyPhysics,
} from './rosPhysicsEngine';

export type BotArchetypeId =
  | 'weeding_rover'
  | 'surveillance_scout'
  | 'pest_guard'
  | 'water_feeder'
  | 'cargo_carrier';

export type CadRenderMode = 'shaded' | 'edges' | 'wireframe' | 'xray';
export type CadEnvironmentMode = 'cad_studio' | 'workbench';
export type CadCameraPreset = 'iso' | 'top' | 'front' | 'side';

export type CadPayloadOptionId =
  // weeding_rover payloads
  | 'flame'
  | 'grinder'
  | 'laser'
  | 'pest_scoop'
  // surveillance_scout payloads
  | 'multispectral_gimbal'
  | 'thermal_lidar_pod'
  // pest_guard payloads
  | 'ultrasonic_dome'
  | 'strobe_deterrent'
  // water_feeder payloads
  | 'centrifugal_slinger'
  | 'auger_chute'
  // cargo_carrier payloads
  | 'feed_sack_rack'
  | 'harvest_crate_bay';

export interface CadFeaturePartSpec {
  id: string;
  step: number;
  partNumber: string;
  name: string;
  shortName: string;
  category: 'Structure' | 'Drivetrain' | 'Electronics' | 'Perception' | 'Payload';
  materialNote: string;
  massG: number;
  dimensionsMm: string;
  explodeOffset: [number, number, number];
  description: string;
}

export interface CadBotArchetypeMeta {
  id: BotArchetypeId;
  name: string;
  shortName: string;
  code: string;
  roleBadge: string;
  domain: 'Row Crops' | 'Perimeter' | 'Aquaculture' | 'Logistics';
  tagline: string;
  baseLengthMm: number;
  baseWidthMm: number;
  baseHeightMm: number;
  clearanceLabel: string;
  reachLabel: string;
  widthLabel: string;
  defaultFinish: ChassisFinishId;
  defaultAccentHex: string;
  defaultPayload: CadPayloadOptionId;
  payloadOptions: Array<{
    id: CadPayloadOptionId;
    label: string;
    spec: string;
    powerW: number;
    massG: number;
  }>;
  features: CadFeaturePartSpec[];
}

export interface CadBotBlueprint {
  id: string;
  name: string;
  archetype: BotArchetypeId;
  chassisFinish: ChassisFinishId;
  accentHex: string;
  wheelKit: WheelKitId;
  batteryPack: BatteryPackId;
  payloadModule: CadPayloadOptionId;
  lengthScalePct: number; // 85..125
  widthMm: number; // parametric track/beam width
  clearanceMm: number; // parametric deck/hull clearance
  mastHeightMm: number; // parametric mast/gantry/hopper elevation
  enabledWeedingParts: PartId[];
  hiddenFeatureIds: string[];
  rosLocomotion?: RosLocomotionType;
  rosModules?: PlacedRobotModule[];
  jointPositions?: Record<string, number>;
  customAssemblyActive?: boolean;
  updatedAt: string;
}

export const CAD_BLUEPRINTS_STORAGE_KEY = 'agrirover_cad_bot_blueprints_v1';

export const CAD_FINISH_PALETTE: Array<{
  id: ChassisFinishId;
  label: string;
  spec: string;
  massFactor: number;
  swatch: string;
  primaryHex: number;
  secondaryHex: number;
  roughness: number;
  metalness: number;
}> = [
  {
    id: 'walnut',
    label: 'Walnut Birch',
    spec: '4.5mm laser ply',
    massFactor: 0.92,
    swatch: '#9c5e34',
    primaryHex: 0x9c5e34,
    secondaryHex: 0x804623,
    roughness: 0.62,
    metalness: 0.05,
  },
  {
    id: 'aluminum',
    label: '6061 Aluminum',
    spec: 'CNC brushed plate',
    massFactor: 1.15,
    swatch: '#cbd5e1',
    primaryHex: 0xd8e0ea,
    secondaryHex: 0x94a3b8,
    roughness: 0.25,
    metalness: 0.85,
  },
  {
    id: 'carbon',
    label: 'Carbon Composite',
    spec: '3mm twill weave',
    massFactor: 0.78,
    swatch: '#1f2937',
    primaryHex: 0x28303b,
    secondaryHex: 0x1b2129,
    roughness: 0.34,
    metalness: 0.42,
  },
  {
    id: 'forest_alloy',
    label: 'Anodized Green',
    spec: 'Field-coat alloy',
    massFactor: 1.06,
    swatch: '#1f6e43',
    primaryHex: 0x2d7a47,
    secondaryHex: 0x1f5c35,
    roughness: 0.32,
    metalness: 0.6,
  },
];

export const CAD_ACCENT_SWATCHES: Array<{ label: string; hex: string }> = [
  { label: 'Emerald', hex: '#10b981' },
  { label: 'Amber Safety', hex: '#f59e0b' },
  { label: 'Cyan Marine', hex: '#06b6d4' },
  { label: 'Cobalt', hex: '#3b82f6' },
  { label: 'Crimson', hex: '#ef4444' },
  { label: 'Slate Alloy', hex: '#94a3b8' },
];

export const CAD_WHEEL_KITS: Array<{
  id: WheelKitId;
  label: string;
  spec: string;
  massG: number;
  gradeDeg: number;
}> = [
  { id: 'ag_lug_70', label: '70mm Ag Lug', spec: 'Standard furrow traction', massG: 190, gradeDeg: 23 },
  { id: 'mud_wide_85', label: '85mm Mud Wide', spec: 'Deep-soil high flotation', massG: 280, gradeDeg: 28 },
  { id: 'speed_tread_65', label: '65mm Speed Tread', spec: 'Low-drag lane sprint', massG: 155, gradeDeg: 18 },
];

export const CAD_BATTERY_PACKS: Array<{
  id: BatteryPackId;
  label: string;
  spec: string;
  capacityMah: number;
  cells: number;
  massG: number;
}> = [
  { id: '5ah_2s', label: '5Ah 2S Compact', spec: '37 Wh light pack', capacityMah: 5000, cells: 2, massG: 165 },
  { id: '10ah_3s', label: '10Ah 3S Field', spec: '111 Wh standard pack', capacityMah: 10000, cells: 3, massG: 310 },
  { id: '15ah_4s', label: '15Ah 4S Heavy', spec: '222 Wh endurance pack', capacityMah: 15000, cells: 4, massG: 465 },
];

export const BOT_ARCHETYPES: Record<BotArchetypeId, CadBotArchetypeMeta> = {
  weeding_rover: {
    id: 'weeding_rover',
    name: 'Straddle Weeding Rover',
    shortName: 'Weeder',
    code: 'AGR-WD-01',
    roleBadge: 'Precision Weeder',
    domain: 'Row Crops',
    tagline: '45° high-clearance arch straddler with servo-aimed turret & forward stereo vision gantry.',
    baseLengthMm: 340,
    baseWidthMm: 204,
    baseHeightMm: 295,
    clearanceLabel: 'Arch Clearance',
    reachLabel: 'Gantry Overhang',
    widthLabel: 'Track Stance',
    defaultFinish: 'walnut',
    defaultAccentHex: '#f59e0b',
    defaultPayload: 'flame',
    payloadOptions: [
      { id: 'flame', label: 'Butane Flame Turret', spec: '26T servo gear · thermal pulse', powerW: 22, massG: 340 },
      { id: 'grinder', label: 'Rotary Weed Grinder', spec: 'High-RPM steel disc cutter', powerW: 48, massG: 390 },
      { id: 'laser', label: 'UV-Laser Gimbal', spec: 'Zero-contact dual-axis diode', powerW: 62, massG: 260 },
      { id: 'pest_scoop', label: 'Mouse Guard Scoop', spec: 'Ultrasonic dome + tine scoop', powerW: 28, massG: 310 },
    ],
    features: ROVER_PARTS.map((p) => ({
      id: p.id,
      step: p.step,
      partNumber: p.partNumber,
      name: p.name,
      shortName: p.shortName,
      category: p.category === 'Safety & Tool' ? 'Payload' : p.category,
      materialNote: p.specs[0]?.value ?? p.specLine,
      massG: p.id === 'power_driver' ? 310 : p.id === 'estop_tool' ? 340 : 120,
      dimensionsMm: p.specLine,
      explodeOffset: p.explodeOffset,
      description: p.description,
    })),
  },
  surveillance_scout: {
    id: 'surveillance_scout',
    name: 'Agro Surveillance Scout',
    shortName: 'Scout',
    code: 'AGR-SC-04',
    roleBadge: 'Canopy Recon',
    domain: 'Row Crops',
    tagline: 'Narrow-track high-speed 4WD scout with telescoping RTK/LiDAR mast & dual optical gimbal.',
    baseLengthMm: 310,
    baseWidthMm: 180,
    baseHeightMm: 410,
    clearanceLabel: 'Frame Clearance',
    reachLabel: 'RTK Mast Height',
    widthLabel: 'Track Width',
    defaultFinish: 'carbon',
    defaultAccentHex: '#10b981',
    defaultPayload: 'multispectral_gimbal',
    payloadOptions: [
      { id: 'multispectral_gimbal', label: 'Multispectral + RGB Gimbal', spec: '5-band NDVI + optical zoom', powerW: 26, massG: 245 },
      { id: 'thermal_lidar_pod', label: '360° Solid-State LiDAR Pod', spec: 'Dual-return canopy profiler', powerW: 34, massG: 290 },
    ],
    features: [
      {
        id: 'scout_chassis',
        step: 1,
        partNumber: 'SCT-FRM-310',
        name: 'Tapered Monocoque Tub & Skid Plate',
        shortName: 'Monocoque Tub',
        category: 'Structure',
        materialNote: 'CNC milled composite + aluminum belly skid',
        massG: 260,
        dimensionsMm: '310 × 126 × 52 mm',
        explodeOffset: [0, 0.08, 0],
        description: 'Aerodynamic narrow-profile chassis engineered to slip between dense row foliage without snagging.',
      },
      {
        id: 'scout_suspension',
        step: 2,
        partNumber: 'SCT-SUS-4X',
        name: 'Independent Rocker Suspension Arms',
        shortName: 'Rocker Arms',
        category: 'Drivetrain',
        materialNote: '6061-T6 wishbones + bronze bushings',
        massG: 210,
        dimensionsMm: '4× articulated swing arms',
        explodeOffset: [0, -0.04, 0],
        description: 'Passive cross-linked rocker arms keeping all four narrow row wheels planted over deep tractor ruts.',
      },
      {
        id: 'scout_wheels',
        step: 3,
        partNumber: 'SCT-WHL-4X',
        name: 'High-Speed Row-Crop Drive Wheels',
        shortName: '4× Hub Wheels',
        category: 'Drivetrain',
        materialNote: 'In-hub brushless motors + high-grip tread',
        massG: 280,
        dimensionsMm: 'Ø 74 × 24 mm narrow profile',
        explodeOffset: [0, -0.02, 0.08],
        description: 'Sealed direct-drive hub motors rated for rapid 2.2 m/s autonomous scouting loops.',
      },
      {
        id: 'scout_avionics',
        step: 4,
        partNumber: 'SCT-AVN-JET',
        name: 'Saddle Li-Ion Pack & Edge Compute Bay',
        shortName: 'Compute + Pack',
        category: 'Electronics',
        materialNote: 'Finned anodized heat-spreader shell',
        massG: 420,
        dimensionsMm: '140 × 86 × 38 mm',
        explodeOffset: [-0.06, 0.16, 0],
        description: 'Hot-swappable battery bank paired with an edge-AI vision processor running real-time NDVI inference.',
      },
      {
        id: 'scout_mast',
        step: 5,
        partNumber: 'SCT-MST-RTK',
        name: 'Telescoping Carbon RTK + 360° LiDAR Mast',
        shortName: 'RTK/LiDAR Mast',
        category: 'Perception',
        materialNote: 'Pultruded carbon tube + dual GNSS puck',
        massG: 185,
        dimensionsMm: 'Adjustable 180–280 mm elevation',
        explodeOffset: [-0.08, 0.24, 0],
        description: 'Elevates the spinning 360° LiDAR scanner and dual-band RTK dome clearly above mature crop canopies.',
      },
      {
        id: 'scout_gimbal',
        step: 6,
        partNumber: 'SCT-PAY-GMB',
        name: '2-Axis Forward Multispectral Gimbal',
        shortName: 'Optical Gimbal',
        category: 'Payload',
        materialNote: 'Brushless pitch/yaw + sapphire lens windows',
        massG: 245,
        dimensionsMm: '84 × 62 × 54 mm front pod',
        explodeOffset: [0.15, 0.12, 0],
        description: 'Stabilized stereo RGB + thermal infrared nose pod capturing plant vigor and weed density maps.',
      },
    ],
  },
  pest_guard: {
    id: 'pest_guard',
    name: 'Perimeter Pest Guard',
    shortName: 'Pest Guard',
    code: 'AGR-PG-02',
    roleBadge: 'Bio-Acoustic Deterrent',
    domain: 'Perimeter',
    tagline: 'Low-CG armored patrol UGV with 360° ultrasonic emitter dome & articulated front tine scoop.',
    baseLengthMm: 360,
    baseWidthMm: 240,
    baseHeightMm: 265,
    clearanceLabel: 'Armor Clearance',
    reachLabel: 'Emitter Height',
    widthLabel: 'Stance Width',
    defaultFinish: 'forest_alloy',
    defaultAccentHex: '#f59e0b',
    defaultPayload: 'ultrasonic_dome',
    payloadOptions: [
      { id: 'ultrasonic_dome', label: '360° Ultrasonic Deterrent Dome', spec: '22–65 kHz variable sweep', powerW: 24, massG: 295 },
      { id: 'strobe_deterrent', label: 'Strobe + Acoustic Repeller', spec: 'Optical pulse + directional horn', powerW: 32, massG: 335 },
    ],
    features: [
      {
        id: 'pest_hull',
        step: 1,
        partNumber: 'PST-HUL-360',
        name: 'Beveled Armored Patrol Chassis',
        shortName: 'Armored Hull',
        category: 'Structure',
        materialNote: '2.5mm formed alloy armor + louver vents',
        massG: 410,
        dimensionsMm: '360 × 178 × 82 mm',
        explodeOffset: [0, 0.1, 0],
        description: 'Weather-sealed faceted outer shell protecting actuators against mud, thorns, and wildlife impacts.',
      },
      {
        id: 'pest_drivetrain',
        step: 2,
        partNumber: 'PST-DRV-4WD',
        name: 'High-Torque 4WD Planetary Hubs',
        shortName: '4WD Hubs',
        category: 'Drivetrain',
        materialNote: 'Wide-stance balloon treads + steel axles',
        massG: 360,
        dimensionsMm: 'Ø 88 × 38 mm balloon lugs',
        explodeOffset: [0, -0.04, 0.09],
        description: 'Wide-footprint flotation tires delivering quiet, low-vibration perimeter patrol across uneven headlands.',
      },
      {
        id: 'pest_power',
        step: 3,
        partNumber: 'PST-PWR-BUS',
        name: 'Rear Battery Bay & Relay Busbar',
        shortName: 'Power Bay',
        category: 'Electronics',
        materialNote: 'IP65 fuse block + CAN motor controller',
        massG: 430,
        dimensionsMm: '148 × 112 × 44 mm',
        explodeOffset: [-0.09, 0.16, 0],
        description: 'High-current power distribution core supplying uninterrupted acoustic and drive bursts on night patrols.',
      },
      {
        id: 'pest_radar',
        step: 4,
        partNumber: 'PST-SNS-MMW',
        name: '24 GHz mmWave Radar & IR Vision Bar',
        shortName: 'mmWave Radar',
        category: 'Perception',
        materialNote: 'Dual IR illuminators + radar radome',
        massG: 170,
        dimensionsMm: '124 × 32 × 28 mm brow bar',
        explodeOffset: [0.1, 0.15, 0],
        description: 'Detects nocturnal rodents and burrowing pests through dense grass and dust up to 18 m away.',
      },
      {
        id: 'pest_emitter',
        step: 5,
        partNumber: 'PST-PAY-USN',
        name: 'Ultrasonic Deterrence Turret & Beacon',
        shortName: 'Ultrasonic Dome',
        category: 'Payload',
        materialNote: '8-transducer CNC crown + amber strobe',
        massG: 295,
        dimensionsMm: 'Ø 92 × 78 mm crown turret',
        explodeOffset: [0, 0.25, 0],
        description: 'Omnidirectional frequency-sweeping piezo array paired with optical deterrent pulse rings.',
      },
      {
        id: 'pest_scoop',
        step: 6,
        partNumber: 'PST-SCP-ARM',
        name: 'Articulated Front Deflector & Tine Scoop',
        shortName: 'Deflector Scoop',
        category: 'Payload',
        materialNote: 'Spring-steel tines + servo linkage',
        massG: 240,
        dimensionsMm: '190 mm wide front apron',
        explodeOffset: [0.18, 0.04, 0],
        description: 'Servo-actuated mechanical deflection rake clearing debris and humane capture traps along field margins.',
      },
    ],
  },
  water_feeder: {
    id: 'water_feeder',
    name: 'Aqua Feeder USV Boat',
    shortName: 'Aqua Boat',
    code: 'AQA-USV-03',
    roleBadge: 'Aquaculture Vessel',
    domain: 'Aquaculture',
    tagline: 'Twin-pontoon solar catamaran with sealed feed hopper, bow rotary slinger & water-quality probe.',
    baseLengthMm: 520,
    baseWidthMm: 360,
    baseHeightMm: 340,
    clearanceLabel: 'Hull Freeboard',
    reachLabel: 'Hopper / Mast Height',
    widthLabel: 'Pontoon Beam',
    defaultFinish: 'aluminum',
    defaultAccentHex: '#06b6d4',
    defaultPayload: 'centrifugal_slinger',
    payloadOptions: [
      { id: 'centrifugal_slinger', label: 'Rotary Pellet Slinger', spec: '180° centrifugal broadcast', powerW: 36, massG: 320 },
      { id: 'auger_chute', label: 'Precision Drop Auger', spec: 'Low-splash metered dosing', powerW: 28, massG: 350 },
    ],
    features: [
      {
        id: 'usv_pontoons',
        step: 1,
        partNumber: 'AQA-HUL-CAT',
        name: 'Twin Hydrodynamic Catamaran Pontoons',
        shortName: 'Twin Pontoons',
        category: 'Structure',
        materialNote: 'HDPE/composite hulls + rub strakes',
        massG: 620,
        dimensionsMm: '520 × 94 mm Ø twin hulls',
        explodeOffset: [0, -0.05, 0.1],
        description: 'Self-righting displacement catamaran hulls engineered for stable pond navigation in crosswinds.',
      },
      {
        id: 'usv_deck_solar',
        step: 2,
        partNumber: 'AQA-SOL-CAN',
        name: 'Cross-Bridge Deck & Solar Wing Canopy',
        shortName: 'Solar Canopy',
        category: 'Electronics',
        materialNote: 'IP68 avionics bay + 24W monocrystalline deck',
        massG: 480,
        dimensionsMm: '380 × 280 × 34 mm',
        explodeOffset: [0, 0.14, 0],
        description: 'Watertight main electronics bridge topped with a trickle-charging photovoltaic deck array.',
      },
      {
        id: 'usv_thrusters',
        step: 3,
        partNumber: 'AQA-THR-2X',
        name: 'Twin Shrouded Stern Azimuth Thrusters',
        shortName: 'Stern Thrusters',
        category: 'Drivetrain',
        materialNote: 'Anti-fouling Kort nozzles + 3-blade props',
        massG: 310,
        dimensionsMm: '2× 24V brushless water thrusters',
        explodeOffset: [-0.16, 0.02, 0.08],
        description: 'Differential vector thrusters mounted behind protective weed-guard shrouds for zero-radius pond turns.',
      },
      {
        id: 'usv_hopper',
        step: 4,
        partNumber: 'AQA-HOP-20L',
        name: 'Graduated Translucent Feed Silo Hopper',
        shortName: 'Feed Hopper',
        category: 'Structure',
        materialNote: 'UV-stabilized polycarbonate drum + gasket cap',
        massG: 390,
        dimensionsMm: 'Ø 165 × 175 mm (20 kg nominal)',
        explodeOffset: [0, 0.24, 0],
        description: 'Gravity-fed conical hopper with optical level window keeping aquaculture pellets bone-dry.',
      },
      {
        id: 'usv_spreader',
        step: 5,
        partNumber: 'AQA-SPREAD-BOW',
        name: 'Bow Pellet Chute & Centrifugal Slinger',
        shortName: 'Rotary Slinger',
        category: 'Payload',
        materialNote: 'Marine 316 stainless slinger disc',
        massG: 320,
        dimensionsMm: 'Ø 96 mm variable-RPM disc',
        explodeOffset: [0.18, 0.1, 0],
        description: 'Broadcasts fish feed pellets evenly across a 3.5 m arc ahead of the bow wake.',
      },
      {
        id: 'usv_probes',
        step: 6,
        partNumber: 'AQA-SNS-DO2',
        name: 'Dissolved-O₂ Sonde & GNSS Telemetry Mast',
        shortName: 'DO₂ + GPS Mast',
        category: 'Perception',
        materialNote: 'Optical DO/pH probe + LoRa beacon',
        massG: 195,
        dimensionsMm: '240 mm mast + retractable probe',
        explodeOffset: [-0.12, 0.28, 0],
        description: 'Logs pond dissolved oxygen, water temperature, and turbidity while streaming GNSS telemetry to Control Center.',
      },
    ],
  },
  cargo_carrier: {
    id: 'cargo_carrier',
    name: '6WD Heavy Cargo Carrier',
    shortName: 'Cargo 6×6',
    code: 'LOG-CG-06',
    roleBadge: 'Logistics Hauler',
    domain: 'Logistics',
    tagline: 'Six-wheel rocker-bogie autonomous flatbed hauler with load-cell pallet deck & forward LiDAR cab.',
    baseLengthMm: 620,
    baseWidthMm: 420,
    baseHeightMm: 340,
    clearanceLabel: 'Chassis Lift',
    reachLabel: 'Bed Rail Height',
    widthLabel: 'Axle Track',
    defaultFinish: 'aluminum',
    defaultAccentHex: '#3b82f6',
    defaultPayload: 'feed_sack_rack',
    payloadOptions: [
      { id: 'feed_sack_rack', label: 'Aquaculture Feed Sack Bay', spec: '50 kg 4-sack load-cell cradle', powerW: 42, massG: 520 },
      { id: 'harvest_crate_bay', label: 'Modular ISO Harvest Crates', spec: 'Stackable produce bins + latch', powerW: 38, massG: 480 },
    ],
    features: [
      {
        id: 'cargo_spine',
        step: 1,
        partNumber: 'CRG-FRM-620',
        name: 'Twin-Rail Ladder Chassis Spine',
        shortName: 'Ladder Spine',
        category: 'Structure',
        materialNote: '20×40 extruded aluminum + CNC gussets',
        massG: 680,
        dimensionsMm: '620 × 260 × 65 mm frame',
        explodeOffset: [0, 0.06, 0],
        description: 'Torsion-resistant twin-spar ladder frame rated for up to 50 kg autonomous payload transport.',
      },
      {
        id: 'cargo_bogies',
        step: 2,
        partNumber: 'CRG-BOG-6WD',
        name: '6-Wheel Rocker-Bogie Drive Train',
        shortName: '6×6 Bogies',
        category: 'Drivetrain',
        materialNote: '6× high-torque geared hubs + wide lugs',
        massG: 740,
        dimensionsMm: '3 axles · Ø 110 mm tires',
        explodeOffset: [0, -0.05, 0.12],
        description: 'Articulated triple-axle bogie assembly climbing embankments and wet pond levees smoothly.',
      },
      {
        id: 'cargo_cab',
        step: 3,
        partNumber: 'CRG-CAB-LIDAR',
        name: 'Autonomous Avionics Cab & 360° LiDAR',
        shortName: 'Avionics Cab',
        category: 'Perception',
        materialNote: 'Powder-coated cowl + LED work bar',
        massG: 420,
        dimensionsMm: '180 × 300 × 150 mm front cab',
        explodeOffset: [0.16, 0.16, 0],
        description: 'Weatherproof nose enclosure housing high-current ESCs, dual-band RTK, and rooftop 3D LiDAR scanner.',
      },
      {
        id: 'cargo_flatbed',
        step: 4,
        partNumber: 'CRG-BED-RAIL',
        name: 'Slatted Flatbed Deck & Containment Rails',
        shortName: 'Flatbed Rails',
        category: 'Structure',
        materialNote: 'Anodized deck slats + drop tailgate',
        massG: 460,
        dimensionsMm: '420 × 380 × 95 mm tray',
        explodeOffset: [-0.06, 0.18, 0],
        description: 'Modular side rails and hinged rear tailgate with integrated four-corner strain-gauge load cells.',
      },
      {
        id: 'cargo_payload',
        step: 5,
        partNumber: 'CRG-PAY-LOAD',
        name: 'Payload Cargo Modules (Sacks / Crates)',
        shortName: 'Cargo Payload',
        category: 'Payload',
        materialNote: 'Weatherproof feed sacks / slotted crates',
        massG: 520,
        dimensionsMm: '50 kg dynamic capacity',
        explodeOffset: [-0.08, 0.28, 0],
        description: 'Swappable cargo payload cradle monitored in real time by the Logistics Manager dispatch planner.',
      },
      {
        id: 'cargo_hitch',
        step: 6,
        partNumber: 'CRG-UNL-CHUTE',
        name: 'Motorized Rear Unload Ramp & Beacon',
        shortName: 'Unload Gate',
        category: 'Payload',
        materialNote: 'Linear actuator + amber beacon',
        massG: 230,
        dimensionsMm: '12V tilt actuator + safety LED',
        explodeOffset: [-0.2, 0.12, 0],
        description: 'Servo-actuated rear tipping gate & optical silo-docking beacon for autonomous hopper refills.',
      },
    ],
  },
};

export const BOT_ARCHETYPE_LIST: CadBotArchetypeMeta[] = [
  BOT_ARCHETYPES.weeding_rover,
  BOT_ARCHETYPES.surveillance_scout,
  BOT_ARCHETYPES.pest_guard,
  BOT_ARCHETYPES.water_feeder,
  BOT_ARCHETYPES.cargo_carrier,
];

export function getDefaultRosPresetIdForArchetype(
  archetype: BotArchetypeId
): 'weeding_4wd' | 'scout_ackermann' | 'tracked_hauler' | 'marine_usv' | 'cargo_6wd' {
  if (archetype === 'surveillance_scout') return 'scout_ackermann';
  if (archetype === 'pest_guard') return 'tracked_hauler';
  if (archetype === 'water_feeder') return 'marine_usv';
  if (archetype === 'cargo_carrier') return 'cargo_6wd';
  return 'weeding_4wd';
}

export function normalizeBlueprintRosFields(bp: CadBotBlueprint): CadBotBlueprint {
  if (bp.rosLocomotion && Array.isArray(bp.rosModules) && bp.rosModules.length > 0) {
    return {
      ...bp,
      jointPositions: bp.jointPositions ?? {},
      customAssemblyActive: Boolean(bp.customAssemblyActive),
    };
  }
  const preset = buildPresetModulesForKind(getDefaultRosPresetIdForArchetype(bp.archetype));
  return {
    ...bp,
    rosLocomotion: preset.locomotion,
    rosModules: preset.modules,
    jointPositions: bp.jointPositions ?? {},
    customAssemblyActive: Boolean(bp.customAssemblyActive),
  };
}

export function createDefaultBlueprintForArchetype(
  archetype: BotArchetypeId,
  name?: string
): CadBotBlueprint {
  const meta = BOT_ARCHETYPES[archetype];
  const rosPreset = buildPresetModulesForKind(getDefaultRosPresetIdForArchetype(archetype));
  return {
    id: `bp-${archetype}-${Date.now().toString(36)}`,
    name: name ?? `${meta.name} Rev A`,
    archetype,
    chassisFinish: meta.defaultFinish,
    accentHex: meta.defaultAccentHex,
    wheelKit: archetype === 'cargo_carrier' ? 'mud_wide_85' : archetype === 'surveillance_scout' ? 'speed_tread_65' : 'ag_lug_70',
    batteryPack: archetype === 'cargo_carrier' || archetype === 'water_feeder' ? '15ah_4s' : '10ah_3s',
    payloadModule: meta.defaultPayload,
    lengthScalePct: 100,
    widthMm: meta.baseWidthMm,
    clearanceMm: archetype === 'weeding_rover' ? 110 : archetype === 'water_feeder' ? 52 : 92,
    mastHeightMm: archetype === 'weeding_rover' ? 184 : archetype === 'surveillance_scout' ? 235 : 195,
    enabledWeedingParts: ROVER_PARTS.map((p) => p.id),
    hiddenFeatureIds: [],
    rosLocomotion: rosPreset.locomotion,
    rosModules: rosPreset.modules,
    jointPositions: {},
    customAssemblyActive: false,
    updatedAt: new Date().toISOString(),
  };
}

export interface ComputedCadEngineeringSpecs {
  totalMassG: number;
  peakPowerW: number;
  batteryWh: number;
  estRuntimeMin: number;
  maxGradeDeg: number;
  lengthMm: number;
  widthMm: number;
  heightMm: number;
  comMm: { x: number; y: number; z: number };
  stabilityMarginDeg: number;
  bomLines: Array<{
    partNumber: string;
    name: string;
    category: string;
    qty: number;
    massG: number;
    material: string;
  }>;
}

export function computeCadEngineeringSpecs(bp: CadBotBlueprint): ComputedCadEngineeringSpecs {
  const normalized = normalizeBlueprintRosFields(bp);
  const meta = BOT_ARCHETYPES[normalized.archetype];
  const finish = CAD_FINISH_PALETTE.find((f) => f.id === normalized.chassisFinish) ?? CAD_FINISH_PALETTE[0];
  const wheel = CAD_WHEEL_KITS.find((w) => w.id === normalized.wheelKit) ?? CAD_WHEEL_KITS[0];
  const batt = CAD_BATTERY_PACKS.find((b) => b.id === normalized.batteryPack) ?? CAD_BATTERY_PACKS[1];
  const payload = meta.payloadOptions.find((p) => p.id === normalized.payloadModule) ?? meta.payloadOptions[0];

  if (normalized.customAssemblyActive && normalized.rosModules && normalized.rosModules.length > 0) {
    const rosReport = computeRosRigidBodyPhysics(
      normalized.rosLocomotion ?? 'differential_4wd',
      normalized.rosModules,
      normalized.jointPositions ?? {}
    );
    const activeMods = normalized.rosModules.filter((m) => m.enabled);
    const bomLines = activeMods.map((m) => {
      const linkPose = rosReport.linkPoses.find((lp) => lp.instanceId === m.instanceId);
      const spec = linkPose?.spec;
      return {
        partNumber: spec?.partNumber ?? 'ROS-MOD',
        name: m.label,
        category: spec?.category ?? 'Structure',
        qty: 1,
        massG: Math.round((linkPose?.massKg ?? 0.2) * 1000),
        material: `${m.jointType.toUpperCase()} (${m.parentLink} → ${m.linkName})`,
      };
    });

    let minX = -150;
    let maxX = 150;
    let minY = -100;
    let maxY = 100;
    let maxZ = 180;
    for (const lp of rosReport.linkPoses) {
      const halfX = (lp.spec.sizeMm.x * lp.placed.scale) / 2;
      const halfY = (lp.spec.sizeMm.y * lp.placed.scale) / 2;
      const halfZ = (lp.spec.sizeMm.z * lp.placed.scale) / 2;
      const px = lp.worldPosM.x * 1000;
      const py = lp.worldPosM.y * 1000;
      const pz = lp.worldPosM.z * 1000;
      minX = Math.min(minX, px - halfX);
      maxX = Math.max(maxX, px + halfX);
      minY = Math.min(minY, py - halfY);
      maxY = Math.max(maxY, py + halfY);
      maxZ = Math.max(maxZ, pz + halfZ);
    }

    return {
      totalMassG: Math.round(rosReport.totalMassKg * 1000),
      peakPowerW: rosReport.peakPowerW,
      batteryWh: rosReport.batteryWh,
      estRuntimeMin: rosReport.estRuntimeMin,
      maxGradeDeg: rosReport.maxClimbSlopeDeg,
      lengthMm: Math.max(120, Math.round(maxX - minX)),
      widthMm: Math.max(100, Math.round(maxY - minY)),
      heightMm: Math.max(80, Math.round(maxZ)),
      // Map ROS (+X fwd, +Z up, +Y left) into CAD viewport display (+X fwd, +Y up, +Z right)
      comMm: {
        x: rosReport.comMm.x,
        y: rosReport.comMm.z,
        z: -rosReport.comMm.y,
      },
      stabilityMarginDeg: Math.min(rosReport.leftRollLimitDeg, rosReport.rightRollLimitDeg),
      bomLines,
    };
  }

  const hiddenSet = new Set(normalized.hiddenFeatureIds);
  const activeFeatures = meta.features.filter((f) => {
    if (normalized.archetype === 'weeding_rover') {
      return normalized.enabledWeedingParts.includes(f.id as PartId) && !hiddenSet.has(f.id);
    }
    return !hiddenSet.has(f.id);
  });

  const bomLines = activeFeatures.map((f) => {
    let partMass = f.massG;
    if (f.category === 'Structure') partMass = Math.round(partMass * finish.massFactor);
    if (f.category === 'Drivetrain' && normalized.archetype !== 'water_feeder') {
      partMass = Math.round(partMass * (wheel.massG / 190));
    }
    if (f.category === 'Electronics') {
      partMass = Math.round(partMass * 0.55 + batt.massG * 0.65);
    }
    if (f.category === 'Payload') {
      partMass = payload.massG;
    }
    return {
      partNumber: f.partNumber,
      name: f.shortName,
      category: f.category,
      qty: f.id.includes('wheel') || f.id.includes('motor') ? (normalized.archetype === 'cargo_carrier' ? 6 : 4) : 1,
      massG: partMass,
      material: f.category === 'Structure' ? finish.label : f.materialNote,
    };
  });

  const totalMassG = Math.max(
    180,
    bomLines.reduce((sum, item) => sum + item.massG, 0) + batt.massG
  );

  const drivePowerW =
    normalized.archetype === 'cargo_carrier'
      ? 36
      : normalized.archetype === 'water_feeder'
      ? 42
      : normalized.archetype === 'pest_guard'
      ? 22
      : 16;
  const peakPowerW = drivePowerW + payload.powerW;
  const batteryWh = Number((batt.capacityMah * 0.0037 * batt.cells).toFixed(1));
  const estRuntimeMin = Math.max(12, Math.round((batteryWh / Math.max(8, peakPowerW)) * 60));

  const lengthMm = Math.round(meta.baseLengthMm * (normalized.lengthScalePct / 100));
  const widthMm = Math.round(normalized.widthMm);
  const heightMm = Math.round(
    meta.baseHeightMm +
      (normalized.clearanceMm - (normalized.archetype === 'weeding_rover' ? 110 : 80)) * 0.65 +
      (normalized.mastHeightMm - 184) * 0.55
  );

  const comY = Math.round(Math.max(48, Math.min(heightMm * 0.52, normalized.clearanceMm * 0.88 + 38)));
  const comX = normalized.archetype === 'water_feeder' ? 14 : normalized.archetype === 'cargo_carrier' ? -18 : -8;
  const comZ = 0;

  const halfTrack = Math.max(60, widthMm * 0.5);
  const stabilityMarginDeg = Math.round((Math.atan2(halfTrack, comY) * 180) / Math.PI);

  return {
    totalMassG,
    peakPowerW,
    batteryWh,
    estRuntimeMin,
    maxGradeDeg: normalized.archetype === 'water_feeder' ? 0 : wheel.gradeDeg,
    lengthMm,
    widthMm,
    heightMm,
    comMm: { x: comX, y: comY, z: comZ },
    stabilityMarginDeg,
    bomLines,
  };
}

export function blueprintToWeedingHwConfig(bp: CadBotBlueprint): CustomRoverHardwareConfig {
  const validTool: ShopToolModuleId =
    bp.payloadModule === 'grinder' ||
    bp.payloadModule === 'laser' ||
    bp.payloadModule === 'pest_scoop'
      ? bp.payloadModule
      : 'flame';

  return {
    chassisFinish: bp.chassisFinish,
    wheelKit: bp.wheelKit,
    batteryPack: bp.batteryPack,
    toolModule: validTool,
    archClearanceMm: Math.min(135, Math.max(95, bp.clearanceMm)),
    gantryReachMm: Math.min(215, Math.max(150, bp.mastHeightMm)),
    trackWidthMm: Math.min(204, Math.max(156, bp.widthMm)),
    enabledParts: bp.enabledWeedingParts,
    updatedAt: bp.updatedAt || new Date().toISOString(),
  };
}
