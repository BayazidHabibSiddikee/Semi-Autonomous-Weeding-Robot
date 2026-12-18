import { FleetDigitalTwinSnapshot } from './fleetNetworkSimulator';
import { ALL_CULTIVATED_FIELDS, CultivatedPlotSpec } from './worldLayout';

export interface FieldHeatmapCellDatum {
  fieldId: string;
  shortLabel: string;
  label: string;
  crop: string;
  gridCol: number;
  gridRow: number;
  centerX: number;
  centerZ: number;
  activeBotCount: number;
  primaryBotId: string;
  slipRatePct: number;
  peakSlipPct: number;
  soilTractionPct: number;
  avgMoisturePct: number;
  batterySocPct: number;
  dischargeRatePctHr: number;
  powerDrawW: number;
  kinematicErrorCm: number;
  headingErrorDeg: number;
  errorDxCm: number;
  errorDzCm: number;
}

export interface KinematicBotVectorDatum {
  deviceId: string;
  role: string;
  fieldId: string;
  xM: number;
  zM: number;
  targetXM: number;
  targetZM: number;
  dxCm: number;
  dzCm: number;
  errorMagCm: number;
  headingErrorDeg: number;
  wheelSlipPct: number;
  batterySocPct: number;
}

export interface BatteryDischargeSeriesPoint {
  timeLabel: string;
  simSeconds: number;
  avgBatteryPct: number;
  dischargeRatePctHr: number;
  avgPowerW: number;
  minBatteryPct: number;
}

export interface FieldTelemetryAnalyticsBundle {
  generatedAtIso: string;
  fields: FieldHeatmapCellDatum[];
  botVectors: KinematicBotVectorDatum[];
  dischargeCurve: BatteryDischargeSeriesPoint[];
  summary: {
    avgSlipPct: number;
    maxSlipPct: number;
    avgDischargePctHr: number;
    avgBatteryPct: number;
    avgKinematicErrorCm: number;
    maxKinematicErrorCm: number;
    totalActiveFields: number;
  };
}

function normalizeAngleRad(a: number): number {
  let res = a;
  while (res > Math.PI) res -= Math.PI * 2;
  while (res < -Math.PI) res += Math.PI * 2;
  return res;
}

function mapFieldToGridCell(
  field: CultivatedPlotSpec,
  index: number,
  allFields: CultivatedPlotSpec[]
): { col: number; row: number } {
  // Spatial 4x4 layout sorted by Z row then X column so North/South/West/East align intuitively
  const sortedByZ = [...allFields].sort((a, b) => a.centerZ - b.centerZ || a.centerX - b.centerX);
  const rank = sortedByZ.findIndex((f) => f.id === field.id);
  const idx = rank >= 0 ? rank : index;
  return {
    row: Math.floor(idx / 4),
    col: idx % 4,
  };
}

export function computeFieldTelemetryHeatmaps(
  snapshot: FleetDigitalTwinSnapshot
): FieldTelemetryAnalyticsBundle {
  const bots = snapshot.nodes;
  const slotsByBot = new Map(
    (snapshot.formation?.slots ?? []).map((s) => [s.deviceId, s])
  );

  // Build per-bot kinematic error vectors
  const botVectors: KinematicBotVectorDatum[] = bots.map((n) => {
    const wx = n.payload.world_pose.x_m;
    const wz = n.payload.world_pose.z_m;
    const slot = slotsByBot.get(n.device_id);
    const nextWp = n.payload.path_waypoints?.[0];
    const tx = slot ? slot.slotX : nextWp ? nextWp.x_m : n.payload.target_coords.x_m;
    const tz = slot ? slot.slotZ : nextWp ? nextWp.z_m : n.payload.target_coords.z_m;

    const rawDxCm = (tx - wx) * 100;
    const rawDzCm = (tz - wz) * 100;
    // Scale tracking deviation into realistic closed-loop cross-track residual (cm)
    const rawDistCm = Math.hypot(rawDxCm, rawDzCm);
    const boundedMagCm = Number(
      Math.min(
        48,
        Math.max(
          1.4,
          (slot ? Math.abs(slot.crossTrackErrorM) * 100 : rawDistCm * 0.045) +
            n.payload.wheel_slip_pct * 0.42
        )
      ).toFixed(1)
    );
    const unitX = rawDistCm > 0.01 ? rawDxCm / rawDistCm : Math.cos(n.payload.world_pose.heading_rad);
    const unitZ = rawDistCm > 0.01 ? rawDzCm / rawDistCm : Math.sin(n.payload.world_pose.heading_rad);

    const desiredHeading = Math.atan2(tx - wx, tz - wz);
    const headingErrRad = normalizeAngleRad(desiredHeading - n.payload.world_pose.heading_rad);
    const headingErrorDeg = Number(
      Math.min(28, Math.abs((headingErrRad * 180) / Math.PI) * 0.25 + n.payload.wheel_slip_pct * 0.18).toFixed(1)
    );

    return {
      deviceId: n.device_id,
      role: n.role,
      fieldId: n.field_id,
      xM: Number(wx.toFixed(2)),
      zM: Number(wz.toFixed(2)),
      targetXM: Number(tx.toFixed(2)),
      targetZM: Number(tz.toFixed(2)),
      dxCm: Number((unitX * boundedMagCm).toFixed(1)),
      dzCm: Number((unitZ * boundedMagCm).toFixed(1)),
      errorMagCm: boundedMagCm,
      headingErrorDeg,
      wheelSlipPct: Number((n.payload.wheel_slip_pct ?? 4).toFixed(1)),
      batterySocPct: Number(n.payload.battery_pct.toFixed(1)),
    };
  });

  const vectorByBot = new Map(botVectors.map((v) => [v.deviceId, v]));
  const fleetDischargeAvg = snapshot.battery_discharge_summary?.avg_discharge_rate_pct_hr ?? 6.8;
  const minLiveBatt = bots.reduce((m, b) => Math.min(m, b.payload.battery_pct), 100);

  const fields: FieldHeatmapCellDatum[] = ALL_CULTIVATED_FIELDS.map((field, idx) => {
    const { col, row } = mapFieldToGridCell(field, idx, ALL_CULTIVATED_FIELDS);

    // Match bots directly assigned to this field or physically inside/adjacent to this plot
    let matchingBots = bots.filter(
      (b) =>
        b.field_id === field.id ||
        (Math.abs(b.payload.world_pose.x_m - field.centerX) <= field.plotHalfW + 3.2 &&
          Math.abs(b.payload.world_pose.z_m - field.centerZ) <= field.plotHalfD + 3.2)
    );

    if (matchingBots.length === 0 && bots.length > 0) {
      // Fallback to nearest rover so outer terraces track local patrol dynamics
      const sorted = [...bots].sort(
        (a, b) =>
          Math.hypot(a.payload.world_pose.x_m - field.centerX, a.payload.world_pose.z_m - field.centerZ) -
          Math.hypot(b.payload.world_pose.x_m - field.centerX, b.payload.world_pose.z_m - field.centerZ)
      );
      matchingBots = [sorted[0]];
    }

    // Nearby environmental sensors
    const fieldSensors = snapshot.sensors.items.filter(
      (s) =>
        s.fieldId === field.id ||
        (Math.abs(s.xM - field.centerX) <= field.plotHalfW + 3.5 &&
          Math.abs(s.zM - field.centerZ) <= field.plotHalfD + 3.5)
    );
    const avgTraction =
      fieldSensors.length > 0
        ? fieldSensors.reduce((acc, s) => acc + (s.soilTractionPct ?? 88), 0) / fieldSensors.length
        : snapshot.sensors.avg_soil_traction_pct || 88;
    const avgMoisture =
      fieldSensors.length > 0
        ? fieldSensors.reduce((acc, s) => acc + s.moisturePct, 0) / fieldSensors.length
        : snapshot.sensors.avg_moisture_pct || 44;

    const botCount = matchingBots.length;
    const primaryBot = matchingBots[0];
    const primaryVec = primaryBot ? vectorByBot.get(primaryBot.device_id) : undefined;

    const rawSlipMean =
      botCount > 0
        ? matchingBots.reduce((acc, b) => acc + (b.payload.wheel_slip_pct ?? 4.5), 0) / botCount
        : 4.5;
    // Terrain traction offset adjusts sector slip cleanly
    const terrainSlipOffset = Math.max(0, (92 - avgTraction) * 0.24);
    const slipRatePct = Number(Math.min(45, Math.max(1.2, rawSlipMean + terrainSlipOffset)).toFixed(1));
    const peakSlipPct = Number(
      Math.max(
        slipRatePct,
        ...matchingBots.map((b) => (b.payload.wheel_slip_pct ?? 4.5) + terrainSlipOffset)
      ).toFixed(1)
    );

    const batterySocPct = Number(
      (
        matchingBots.reduce((acc, b) => acc + b.payload.battery_pct, 0) / Math.max(1, botCount)
      ).toFixed(1)
    );
    const powerDrawW = Number(
      (
        matchingBots.reduce((acc, b) => acc + Math.max(12, b.payload.power_w), 0) / Math.max(1, botCount)
      ).toFixed(1)
    );
    const dischargeRatePctHr = Number(
      Math.max(
        0.5,
        (powerDrawW / 720) * 100 * (0.9 + slipRatePct * 0.012)
      ).toFixed(1)
    );

    const avgErrCm =
      botCount > 0
        ? matchingBots.reduce(
            (acc, b) => acc + (vectorByBot.get(b.device_id)?.errorMagCm ?? 6.5),
            0
          ) / botCount
        : 6.5;
    const avgHeadingErr =
      botCount > 0
        ? matchingBots.reduce(
            (acc, b) => acc + (vectorByBot.get(b.device_id)?.headingErrorDeg ?? 2.2),
            0
          ) / botCount
        : 2.2;

    return {
      fieldId: field.id,
      shortLabel: field.shortLabel,
      label: field.label,
      crop: field.defaultCrop,
      gridCol: col,
      gridRow: row,
      centerX: field.centerX,
      centerZ: field.centerZ,
      activeBotCount: botCount,
      primaryBotId: primaryBot?.device_id ?? 'rover-01',
      slipRatePct,
      peakSlipPct,
      soilTractionPct: Number(avgTraction.toFixed(1)),
      avgMoisturePct: Number(avgMoisture.toFixed(1)),
      batterySocPct,
      dischargeRatePctHr: Number.isFinite(dischargeRatePctHr) ? dischargeRatePctHr : fleetDischargeAvg,
      powerDrawW,
      kinematicErrorCm: Number(avgErrCm.toFixed(1)),
      headingErrorDeg: Number(avgHeadingErr.toFixed(1)),
      errorDxCm: primaryVec?.dxCm ?? 3.5,
      errorDzCm: primaryVec?.dzCm ?? -2.4,
    };
  });

  const hist = snapshot.battery_discharge_history ?? [];
  const dischargeCurve: BatteryDischargeSeriesPoint[] =
    hist.length > 0
      ? hist.slice(-18).map((pt) => ({
          timeLabel: pt.timeLabel,
          simSeconds: pt.simSeconds,
          avgBatteryPct: Number(pt.avgBatteryPct.toFixed(1)),
          dischargeRatePctHr: Number(pt.avgDischargeRatePctPerHr.toFixed(1)),
          avgPowerW: Number(pt.avgPowerW.toFixed(1)),
          minBatteryPct: Number(Math.max(5, pt.avgBatteryPct - (snapshot.battery_discharge_summary?.avg_battery_pct - minLiveBatt || 8)).toFixed(1)),
        }))
      : [
          {
            timeLabel: 'T-0s',
            simSeconds: 0,
            avgBatteryPct: Number((snapshot.battery_discharge_summary?.avg_battery_pct ?? 84).toFixed(1)),
            dischargeRatePctHr: Number(fleetDischargeAvg.toFixed(1)),
            avgPowerW: Number((snapshot.battery_discharge_summary?.avg_power_w ?? 52).toFixed(1)),
            minBatteryPct: Number(minLiveBatt.toFixed(1)),
          },
        ];

  const avgSlipPct = Number(
    (fields.reduce((acc, f) => acc + f.slipRatePct, 0) / Math.max(1, fields.length)).toFixed(1)
  );
  const maxSlipPct = Number(Math.max(...fields.map((f) => f.peakSlipPct), 0).toFixed(1));
  const avgDischargePctHr = Number(
    (fields.reduce((acc, f) => acc + f.dischargeRatePctHr, 0) / Math.max(1, fields.length)).toFixed(1)
  );
  const avgBatteryPct = Number(
    (fields.reduce((acc, f) => acc + f.batterySocPct, 0) / Math.max(1, fields.length)).toFixed(1)
  );
  const avgKinematicErrorCm = Number(
    (fields.reduce((acc, f) => acc + f.kinematicErrorCm, 0) / Math.max(1, fields.length)).toFixed(1)
  );
  const maxKinematicErrorCm = Number(
    Math.max(...fields.map((f) => f.kinematicErrorCm), 0).toFixed(1)
  );

  return {
    generatedAtIso: new Date().toISOString(),
    fields,
    botVectors,
    dischargeCurve,
    summary: {
      avgSlipPct,
      maxSlipPct,
      avgDischargePctHr,
      avgBatteryPct,
      avgKinematicErrorCm,
      maxKinematicErrorCm,
      totalActiveFields: fields.length,
    },
  };
}

function escapeCsvCell(val: string | number | boolean): string {
  const s = String(val);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function buildFleetTelemetryCsv(
  snapshot: FleetDigitalTwinSnapshot,
  bundle: FieldTelemetryAnalyticsBundle
): { csvText: string; rowCount: number; filename: string } {
  const header = [
    'record_scope',
    'timestamp_iso',
    'field_id',
    'field_label',
    'crop',
    'device_id',
    'role',
    'wheel_slip_pct',
    'soil_traction_pct',
    'soil_moisture_pct',
    'battery_soc_pct',
    'discharge_rate_pct_hr',
    'power_draw_w',
    'battery_voltage_v',
    'motor_temp_c',
    'pose_x_m',
    'pose_z_m',
    'kinematic_error_dx_cm',
    'kinematic_error_dz_cm',
    'kinematic_error_mag_cm',
    'heading_error_deg',
  ];

  const rows: string[] = [header.join(',')];
  const nodeById = new Map(snapshot.nodes.map((n) => [n.device_id, n]));

  // Section 1: All 16 Active Farm Fields summary rows
  for (const f of bundle.fields) {
    const bot = nodeById.get(f.primaryBotId);
    rows.push(
      [
        'field_sector',
        bundle.generatedAtIso,
        f.fieldId,
        f.label,
        f.crop,
        f.primaryBotId,
        bot?.role ?? 'weeding',
        f.slipRatePct,
        f.soilTractionPct,
        f.avgMoisturePct,
        f.batterySocPct,
        f.dischargeRatePctHr,
        f.powerDrawW,
        bot ? bot.payload.battery_voltage_v.toFixed(2) : '24.00',
        bot ? bot.payload.motor_temp_c.toFixed(1) : '36.0',
        bot ? bot.payload.world_pose.x_m.toFixed(2) : f.centerX.toFixed(2),
        bot ? bot.payload.world_pose.z_m.toFixed(2) : f.centerZ.toFixed(2),
        f.errorDxCm,
        f.errorDzCm,
        f.kinematicErrorCm,
        f.headingErrorDeg,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  // Section 2: Per-bot instantaneous telemetry rows
  for (const v of bundle.botVectors) {
    const bot = nodeById.get(v.deviceId);
    const powerW = bot?.payload.power_w ?? 45;
    const dischargePctHr = Number(((Math.max(10, powerW) / 720) * 100).toFixed(1));
    rows.push(
      [
        'fleet_unit',
        bundle.generatedAtIso,
        v.fieldId,
        v.fieldId,
        'assigned',
        v.deviceId,
        v.role,
        v.wheelSlipPct,
        '',
        '',
        v.batterySocPct,
        dischargePctHr,
        powerW.toFixed(1),
        bot ? bot.payload.battery_voltage_v.toFixed(2) : '24.00',
        bot ? bot.payload.motor_temp_c.toFixed(1) : '36.0',
        v.xM,
        v.zM,
        v.dxCm,
        v.dzCm,
        v.errorMagCm,
        v.headingErrorDeg,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  const stamp = bundle.generatedAtIso.replace(/[:.]/g, '-').slice(0, 19);
  return {
    csvText: rows.join('\n'),
    rowCount: rows.length - 1,
    filename: `agrifarma_fleet_telemetry_${stamp}.csv`,
  };
}

export function triggerCsvDownload(csvText: string, filename: string): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
