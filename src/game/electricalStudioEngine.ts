import {
  PlacedRobotModule,
  ROS_MODULE_CATALOG,
  RosLocomotionType,
  RosModuleId,
} from './rosPhysicsEngine';

export type ElectricalBusVoltage = 12 | 24 | 48;

export type ElectricalPresetId =
  | 'blank_electrical_frame'
  | 'solar_24v_weeder'
  | 'heavy_48v_utility'
  | 'lora_12v_scout';

export interface ElectricalPresetMeta {
  id: ElectricalPresetId;
  name: string;
  busVoltage: ElectricalBusVoltage;
  locomotion: RosLocomotionType;
  badge: string;
  summary: string;
}

export const ELECTRICAL_PRESETS: ElectricalPresetMeta[] = [
  {
    id: 'solar_24v_weeder',
    name: '24V Solar AI Weeder',
    busVoltage: 24,
    locomotion: 'differential_4wd',
    badge: '24V · MPPT + E-Stop',
    summary: '15Ah pack + 24W PV wing + MPPT + 40A PDU + DC-DC Buck + E-Stop + STM32H7 + Jetson',
  },
  {
    id: 'heavy_48v_utility',
    name: '48V High-Current Crawler',
    busVoltage: 48,
    locomotion: 'tracked_skid',
    badge: '48V · Tracked Bus',
    summary: 'Dual 15Ah packs + 40A PDU + 15A Buck + E-Stop Contactor + TMC2209 + CAN-FD Hub',
  },
  {
    id: 'lora_12v_scout',
    name: '12V LoRa Telemetry Scout',
    busVoltage: 12,
    locomotion: 'ackermann_steer',
    badge: '12V · Ultra-Low Draw',
    summary: '10Ah 3S pack + BQ25792 PMIC + ESP32-S3 + SX1262 LoRa + INA226 + BNO085',
  },
  {
    id: 'blank_electrical_frame',
    name: 'Blank Electrical Testbed',
    busVoltage: 24,
    locomotion: 'differential_4wd',
    badge: 'Bare Busbar',
    summary: 'Empty deck + 40A PDU + E-Stop Contactor ready for custom rover wiring from scratch',
  },
];

function eMod(
  instanceId: string,
  moduleId: RosModuleId,
  label: string,
  x: number,
  y: number,
  z: number,
  parentLink = 'base_link'
): PlacedRobotModule {
  const spec = ROS_MODULE_CATALOG[moduleId];
  return {
    instanceId,
    moduleId,
    label,
    parentLink,
    linkName: `link_${instanceId}`,
    jointName: `joint_${instanceId}`,
    jointType: spec.defaultJointType,
    jointAxis: spec.defaultAxis,
    jointLower: spec.defaultLimits.lower,
    jointUpper: spec.defaultLimits.upper,
    jointEffortNm: spec.defaultLimits.effortNm,
    jointVelocity: spec.defaultLimits.velocity,
    poseMm: { x, y, z, rollDeg: 0, pitchDeg: 0, yawDeg: 0 },
    scale: 1,
    enabled: true,
  };
}

export function buildElectricalRoverPreset(presetId: ElectricalPresetId): {
  locomotion: RosLocomotionType;
  busVoltage: ElectricalBusVoltage;
  modules: PlacedRobotModule[];
} {
  if (presetId === 'blank_electrical_frame') {
    return {
      locomotion: 'differential_4wd',
      busVoltage: 24,
      modules: [
        eMod('deck_elec', 'armored_deck_plate', 'Electrical Breadboard Deck', 0, 0, 96),
        eMod('rail_l', 'chassis_rail_300', 'Left Bus Frame Rail', 0, 76, 78),
        eMod('rail_r', 'chassis_rail_300', 'Right Bus Frame Rail', 0, -76, 78),
        eMod('pdu_main', 'pdu_fuse_block', '40A Smart Blade PDU', -20, 0, 120),
        eMod('estop_sw', 'estop_contactor_40a', '40A E-Stop Contactor', -85, 36, 120),
      ],
    };
  }

  if (presetId === 'lora_12v_scout') {
    return {
      locomotion: 'ackermann_steer',
      busVoltage: 12,
      modules: [
        eMod('deck_elec', 'armored_deck_plate', 'Scout Avionics Deck', 0, 0, 92),
        eMod('batt_3s', 'battery_3s_10ah', '10Ah 3S 12V Pack', -56, 0, 70),
        eMod('pmic_bq', 'bq25792_bms_pmic', 'BQ25792 Smart BMS PMIC', -10, 42, 118),
        eMod('ina_mon', 'ina226_power_mon', 'INA226 Shunt Monitor', -10, -42, 118),
        eMod('mcu_esp', 'esp32_s3_mcu', 'ESP32-S3 Host MCU', 46, 36, 118),
        eMod('rf_lora', 'sx1262_lora_rf', 'SX1262 LoRa + CAN IC', 46, -36, 122),
        eMod('imu_bno', 'bno085_imu_ic', 'BNO085 9-DOF IMU', 92, 0, 118),
        eMod('wheel_fl', 'wheel_hub_75', 'FL Steer Hub Motor', 115, 92, 38),
        eMod('wheel_fr', 'wheel_hub_75', 'FR Steer Hub Motor', 115, -92, 38),
        eMod('wheel_rl', 'wheel_hub_75', 'RL Drive Hub Motor', -115, 92, 38),
        eMod('wheel_rr', 'wheel_hub_75', 'RR Drive Hub Motor', -115, -92, 38),
        eMod('cam_fwd', 'stereo_depth_cam', 'Stereo RGB-D Vision', 150, 0, 108),
      ],
    };
  }

  if (presetId === 'heavy_48v_utility') {
    return {
      locomotion: 'tracked_skid',
      busVoltage: 48,
      modules: [
        eMod('deck_elec', 'armored_deck_plate', '48V Heavy Utility Deck', 0, 0, 108),
        eMod('track_l', 'track_pod_280', 'Port 48V Track Pod', 0, 128, 44),
        eMod('track_r', 'track_pod_280', 'Starboard 48V Track Pod', 0, -128, 44),
        eMod('batt_a', 'battery_4s_15ah', 'Primary 15Ah Pack A', -70, 38, 134),
        eMod('batt_b', 'battery_4s_15ah', 'Series 15Ah Pack B', -70, -38, 134),
        eMod('pdu_40', 'pdu_fuse_block', '40A High-Side Blade PDU', 12, 42, 132),
        eMod('estop_40', 'estop_contactor_40a', '40A Safety Contactor', 12, -42, 132),
        eMod('buck_15', 'dcdc_buck_24_5', '15A Isolated DC-DC Buck', 76, 40, 132),
        eMod('can_hub', 'canfd_dist_hub', '8-Port CAN-FD Hub', 76, -40, 132),
        eMod('stm_rt', 'stm32h7_rt_mcu', 'STM32H7 Safety MCU', 116, 0, 132),
        eMod('drv_tmc', 'tmc2209_stepper_drv', 'TMC2209 Dual Driver', -12, 0, 132),
        eMod('radar_bow', 'mmwave_radar_bar', '24GHz mmWave Radar', 162, 0, 122),
      ],
    };
  }

  // Default: solar_24v_weeder
  return {
    locomotion: 'differential_4wd',
    busVoltage: 24,
    modules: [
      eMod('deck_elec', 'armored_deck_plate', '24V Main Power Deck', 0, 0, 112),
      eMod('arch_gantry', 'arch_gantry_straddle', 'Crop-Clearance Arch', 0, 0, 128),
      eMod('wheel_fl', 'wheel_hub_75', 'FL 24V Hub Motor', 120, 98, 38),
      eMod('wheel_fr', 'wheel_hub_75', 'FR 24V Hub Motor', 120, -98, 38),
      eMod('wheel_rl', 'wheel_hub_75', 'RL 24V Hub Motor', -120, 98, 38),
      eMod('wheel_rr', 'wheel_hub_75', 'RR 24V Hub Motor', -120, -98, 38),
      eMod('batt_4s', 'battery_4s_15ah', '15Ah Endurance Pack', -62, 0, 136),
      eMod('solar_pv', 'solar_canopy_24w', '24W Solar Wing', -18, 0, 206),
      eMod('mppt_pv', 'mppt_solar_ctrl', '20A MPPT Solar Ctrl', -16, 44, 136),
      eMod('pdu_40', 'pdu_fuse_block', '40A Smart Blade PDU', -16, -44, 136),
      eMod('estop_40', 'estop_contactor_40a', '40A E-Stop Contactor', 46, 44, 136),
      eMod('buck_15', 'dcdc_buck_24_5', '15A DC-DC 24→12/5V', 46, -44, 136),
      eMod('stm_rt', 'stm32h7_rt_mcu', 'STM32H7 Safety MCU', 96, 36, 136),
      eMod('jetson_ai', 'jetson_orin_stack', 'Jetson Orin ROS2 Core', 96, -34, 140),
      eMod('can_hub', 'canfd_dist_hub', '8-Port CAN-FD Hub', 18, 0, 136),
      eMod('ina_mon', 'ina226_power_mon', 'INA226 Shunt Sensor', -68, 44, 136),
      eMod('turret_laser', 'turret_pan_laser', 'Weeding Laser Turret', 132, 0, 92),
      eMod('cam_stereo', 'stereo_depth_cam', 'Stereo Vision Camera', 155, 0, 165),
    ],
  };
}

export interface ElectricalAuditReport {
  busVoltage: ElectricalBusVoltage;
  steadyLoadW: number;
  peakLoadW: number;
  solarHarvestW: number;
  netDrawW: number;
  steadyCurrentA: number;
  peakCurrentA: number;
  batteryWh: number;
  estRuntimeMin: number;
  recommendedFuseA: number;
  recommendedAwg: number;
  awgMaxAmps: number;
  voltageDropV: number;
  voltageDropPct: number;
  rail3v3Ma: number;
  cap3v3Ma: number;
  rail5vMa: number;
  cap5vMa: number;
  rail12vW: number;
  cap12vW: number;
  tractionW: number;
  capTractionW: number;
  hasBattery: boolean;
  hasSolarPanel: boolean;
  hasMppt: boolean;
  hasPdu: boolean;
  hasBuckOrPmic: boolean;
  hasEstopRelay: boolean;
  hasCanHub: boolean;
  hasHostMcu: boolean;
  i2cCollisions: string[];
  checks: Array<{
    id: string;
    label: string;
    status: 'pass' | 'warn' | 'fail';
    detail: string;
  }>;
  hardwareBomSubtotalUsd: number;
  harnessKitEstimateUsd: number;
  activeModuleCount: number;
}

const COPPER_AWG_TABLE: Array<{ awg: number; ohmsPerMeter: number; maxContinuousA: number }> = [
  { awg: 18, ohmsPerMeter: 0.02095, maxContinuousA: 10 },
  { awg: 16, ohmsPerMeter: 0.01318, maxContinuousA: 16 },
  { awg: 14, ohmsPerMeter: 0.00829, maxContinuousA: 25 },
  { awg: 12, ohmsPerMeter: 0.00521, maxContinuousA: 35 },
  { awg: 10, ohmsPerMeter: 0.00328, maxContinuousA: 55 },
  { awg: 8, ohmsPerMeter: 0.00206, maxContinuousA: 80 },
];

export function computeElectricalStudioReport(
  modules: PlacedRobotModule[],
  busVoltage: ElectricalBusVoltage,
  harnessLengthM: number
): ElectricalAuditReport {
  const enabled = modules.filter((m) => m.enabled);

  let loadW = 4; // baseline backplane & indicator quiescent draw
  let solarHarvestW = 0;
  let batteryWh = 0;
  let rail3v3Ma = 60;
  let rail5vMa = 100;
  let rail12vW = 0;
  let tractionW = 0;
  let hardwareBomSubtotalUsd = 0;

  let hasBattery = false;
  let hasSolarPanel = false;
  let hasMppt = false;
  let hasPdu = false;
  let hasBuckOrPmic = false;
  let hasEstopRelay = false;
  let hasCanHub = false;
  let hasHostMcu = false;

  const i2cMap = new Map<string, string[]>();

  for (const modItem of enabled) {
    const spec = ROS_MODULE_CATALOG[modItem.moduleId];
    if (!spec) continue;
    hardwareBomSubtotalUsd += spec.unitPriceUsd;

    if (spec.batteryWh) {
      batteryWh += spec.batteryWh;
      hasBattery = true;
    }
    if (modItem.moduleId === 'solar_canopy_24w') hasSolarPanel = true;
    if (modItem.moduleId === 'mppt_solar_ctrl') hasMppt = true;
    if (modItem.moduleId === 'pdu_fuse_block') hasPdu = true;
    if (modItem.moduleId === 'dcdc_buck_24_5' || modItem.moduleId === 'bq25792_bms_pmic') {
      hasBuckOrPmic = true;
    }
    if (modItem.moduleId === 'estop_contactor_40a') hasEstopRelay = true;
    if (modItem.moduleId === 'canfd_dist_hub') hasCanHub = true;
    if (
      modItem.moduleId === 'stm32h7_rt_mcu' ||
      modItem.moduleId === 'esp32_s3_mcu' ||
      modItem.moduleId === 'jetson_orin_stack'
    ) {
      hasHostMcu = true;
    }

    if (spec.powerDrawW < 0) {
      solarHarvestW += Math.abs(spec.powerDrawW);
    } else {
      loadW += spec.powerDrawW;
    }

    if (spec.electronicsMeta) {
      const meta = spec.electronicsMeta;
      if (meta.supplyVoltage === '3.3V') rail3v3Ma += meta.railDrawMa;
      else if (meta.supplyVoltage === '5V') rail5vMa += meta.railDrawMa;
      else if (meta.supplyVoltage === '12V') rail12vW += Math.max(0, spec.powerDrawW);
      else tractionW += Math.max(0, spec.powerDrawW);

      if (meta.i2cAddress) {
        const prev = i2cMap.get(meta.i2cAddress) ?? [];
        prev.push(spec.shortName);
        i2cMap.set(meta.i2cAddress, prev);
      }
    } else if (modItem.moduleId === 'jetson_orin_stack') {
      rail5vMa += 2200;
      rail12vW += 6;
    } else if (spec.category === 'Perception') {
      rail5vMa += Math.round((spec.powerDrawW / 5) * 1000);
    } else if (spec.category === 'Drivetrain' || spec.category === 'Actuators & Payload') {
      tractionW += Math.max(0, spec.powerDrawW);
    }
  }

  const hasDedicatedBuck = enabled.some((m) => m.moduleId === 'dcdc_buck_24_5');
  const hasPmic = enabled.some((m) => m.moduleId === 'bq25792_bms_pmic');

  const cap3v3Ma = hasDedicatedBuck || hasPmic ? 4000 : 1200;
  const cap5vMa = (hasDedicatedBuck ? 7000 : 1500) + (hasPmic ? 3000 : 800);
  const cap12vW = (hasDedicatedBuck ? 96 : 18) + (hasPmic ? 36 : 0);
  const capTractionW =
    (hasPdu ? 960 : 280) * (busVoltage === 48 ? 1.5 : busVoltage === 24 ? 1 : 0.6);

  const steadyLoadW = Math.round(loadW);
  const peakLoadW = Math.round(loadW * 1.48);
  const netDrawW = Math.max(4, Math.round(loadW - solarHarvestW * 0.72));

  const steadyCurrentA = Number((steadyLoadW / busVoltage).toFixed(2));
  const peakCurrentA = Number((peakLoadW / busVoltage).toFixed(2));

  const standardFuses = [5, 7.5, 10, 15, 20, 25, 30, 40, 50, 60, 80];
  const targetFuse = Math.max(5, peakCurrentA * 1.25);
  const recommendedFuseA = standardFuses.find((f) => f >= targetFuse) ?? 80;

  // Choose copper AWG keeping ampacity >= peakCurrentA * 1.2 AND voltage drop <= 3%
  const safeLengthM = Math.max(0.2, Math.min(8, harnessLengthM));
  let selectedWire = COPPER_AWG_TABLE[0];
  for (const candidate of COPPER_AWG_TABLE) {
    const dropV = peakCurrentA * 2 * safeLengthM * candidate.ohmsPerMeter;
    const dropPct = (dropV / busVoltage) * 100;
    selectedWire = candidate;
    if (candidate.maxContinuousA >= peakCurrentA * 1.2 && dropPct <= 3.0) {
      break;
    }
  }

  const voltageDropV = Number(
    (peakCurrentA * 2 * safeLengthM * selectedWire.ohmsPerMeter).toFixed(3)
  );
  const voltageDropPct = Number(((voltageDropV / busVoltage) * 100).toFixed(2));

  const i2cCollisions = Array.from(i2cMap.entries())
    .filter(([, names]) => names.length > 1)
    .map(([addr, names]) => `${addr} (${names.join(' + ')})`);

  const checks: ElectricalAuditReport['checks'] = [
    {
      id: 'battery',
      label: 'Primary Energy Source',
      status: hasBattery ? 'pass' : 'fail',
      detail: hasBattery
        ? `${batteryWh} Wh pack mounted on ${busVoltage}V main bus`
        : 'Mount a 10Ah 3S or 15Ah 4S battery pack to energize rails.',
    },
    {
      id: 'estop',
      label: 'Hardware E-Stop Contactor',
      status: hasEstopRelay ? 'pass' : 'warn',
      detail: hasEstopRelay
        ? '40A fail-safe contactor isolates motor & laser rails (<4 ms).'
        : 'Missing 40A E-Stop Contactor for ISO-13849 high-side cutoff.',
    },
    {
      id: 'pdu_reg',
      label: 'Power Distribution & Regulation',
      status:
        rail3v3Ma <= cap3v3Ma && rail5vMa <= cap5vMa && hasBuckOrPmic && hasPdu
          ? 'pass'
          : !hasBuckOrPmic || !hasPdu
          ? 'warn'
          : 'fail',
      detail:
        rail3v3Ma > cap3v3Ma || rail5vMa > cap5vMa
          ? 'Logic rail current exceeds onboard regulator rating — add 15A DC-DC Buck.'
          : hasBuckOrPmic && hasPdu
          ? `40A Blade PDU + Buck stage feeding 3.3V / 5V / ${busVoltage}V rails cleanly.`
          : 'Add 40A Smart PDU & 15A DC-DC Buck for clean multi-rail distribution.',
    },
    {
      id: 'bus_mcu',
      label: 'CAN-FD / MCU Bus Integrity',
      status:
        i2cCollisions.length > 0
          ? 'fail'
          : hasHostMcu && hasCanHub
          ? 'pass'
          : hasHostMcu
          ? 'warn'
          : 'fail',
      detail:
        i2cCollisions.length > 0
          ? `I2C bus address conflict: ${i2cCollisions.join(', ')}`
          : hasHostMcu && hasCanHub
          ? 'Host MCU & 8-Port CAN-FD 120Ω trunk verified.'
          : hasHostMcu
          ? 'MCU active — mount 8-Port CAN-FD Hub for star-harness routing.'
          : 'No STM32H7, ESP32-S3, or Jetson Orin host controller mounted.',
    },
    {
      id: 'solar_mppt',
      label: 'Solar MPPT Coupling',
      status: hasSolarPanel && !hasMppt && !hasPmic ? 'warn' : 'pass',
      detail:
        hasSolarPanel && !hasMppt && !hasPmic
          ? '24W Solar Wing mounted without MPPT or BQ25792 charger.'
          : hasSolarPanel
          ? `Harvesting ${solarHarvestW}W solar via regulated MPPT path.`
          : 'Grid/dock charging mode (optional solar PV not fitted).',
    },
  ];

  const usableWh = Math.max(40, batteryWh);
  const estRuntimeMin = Math.max(12, Math.round((usableWh / netDrawW) * 60));
  const harnessKitEstimateUsd = Math.round(18 + safeLengthM * 7 + enabled.length * 2.5);

  return {
    busVoltage,
    steadyLoadW,
    peakLoadW,
    solarHarvestW,
    netDrawW,
    steadyCurrentA,
    peakCurrentA,
    batteryWh,
    estRuntimeMin,
    recommendedFuseA,
    recommendedAwg: selectedWire.awg,
    awgMaxAmps: selectedWire.maxContinuousA,
    voltageDropV,
    voltageDropPct,
    rail3v3Ma,
    cap3v3Ma,
    rail5vMa,
    cap5vMa,
    rail12vW: Math.round(rail12vW),
    cap12vW,
    tractionW: Math.round(tractionW),
    capTractionW: Math.round(capTractionW),
    hasBattery,
    hasSolarPanel,
    hasMppt,
    hasPdu,
    hasBuckOrPmic,
    hasEstopRelay,
    hasCanHub,
    hasHostMcu,
    i2cCollisions,
    checks,
    hardwareBomSubtotalUsd,
    harnessKitEstimateUsd,
    activeModuleCount: enabled.length,
  };
}
