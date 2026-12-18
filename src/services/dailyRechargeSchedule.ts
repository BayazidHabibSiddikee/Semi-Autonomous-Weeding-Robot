import {
  BatteryPhysicsConfig,
  BotRole,
  FleetDigitalTwinSnapshot,
} from '../game/fleetNetworkSimulator';

export type DailyEnergySource = 'Solar Canopy' | 'Off-Peak Grid' | 'Hybrid';
export type DailySlotRecurrence = 'daily' | 'weekdays' | 'weekends';
export type DailyFleetScope = 'all' | BotRole;

export interface DailyRechargeSlot {
  id: string;
  label: string;
  startTime: string; // HH:MM (24h)
  endTime: string; // HH:MM (24h)
  targetSocPct: number; // 75..100
  maxDockKw: number; // 1.2..12.0 kW
  energySource: DailyEnergySource;
  scope: DailyFleetScope;
  recurrence: DailySlotRecurrence;
  enabled: boolean;
  lastRunDate?: string; // YYYY-MM-DD
  lastRunTime?: string; // HH:MM
}

export interface DailyRechargeScheduleState {
  autoDispatchEnabled: boolean;
  slots: DailyRechargeSlot[];
}

export const DAILY_RECHARGE_STORAGE_KEY = 'agrirover_daily_recharge_schedule_v1';

export const DEFAULT_DAILY_RECHARGE_SLOTS: DailyRechargeSlot[] = [
  {
    id: 'daily-predawn-topoff',
    label: 'Pre-Dawn Mission Top-Off',
    startTime: '04:30',
    endTime: '05:45',
    targetSocPct: 95,
    maxDockKw: 7.2,
    energySource: 'Off-Peak Grid',
    scope: 'all',
    recurrence: 'daily',
    enabled: true,
  },
  {
    id: 'daily-solar-peak',
    label: 'Solar Canopy Opportunity Charge',
    startTime: '11:30',
    endTime: '13:30',
    targetSocPct: 92,
    maxDockKw: 9.6,
    energySource: 'Solar Canopy',
    scope: 'weeding',
    recurrence: 'daily',
    enabled: true,
  },
  {
    id: 'daily-afternoon-scouts',
    label: 'Afternoon Scout Reserve Boost',
    startTime: '16:15',
    endTime: '17:15',
    targetSocPct: 88,
    maxDockKw: 4.8,
    energySource: 'Hybrid',
    scope: 'surveillance',
    recurrence: 'daily',
    enabled: true,
  },
  {
    id: 'daily-overnight-balance',
    label: 'Overnight Cell Balancing & SoH Calib.',
    startTime: '22:00',
    endTime: '01:30',
    targetSocPct: 100,
    maxDockKw: 5.4,
    energySource: 'Off-Peak Grid',
    scope: 'all',
    recurrence: 'daily',
    enabled: true,
  },
];

export function loadDailyRechargeSchedule(): DailyRechargeScheduleState {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(DAILY_RECHARGE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<DailyRechargeScheduleState>;
        if (Array.isArray(parsed.slots) && parsed.slots.length > 0) {
          return {
            autoDispatchEnabled:
              typeof parsed.autoDispatchEnabled === 'boolean'
                ? parsed.autoDispatchEnabled
                : true,
            slots: parsed.slots,
          };
        }
      }
    }
  } catch {
    // fallback to defaults
  }
  return {
    autoDispatchEnabled: true,
    slots: DEFAULT_DAILY_RECHARGE_SLOTS.map((s) => ({ ...s })),
  };
}

export function saveDailyRechargeSchedule(state: DailyRechargeScheduleState): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(DAILY_RECHARGE_STORAGE_KEY, JSON.stringify(state));
    }
  } catch {
    // ignore storage errors
  }
}

export function parseTimeToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return ((h % 24) * 60 + (m % 60) + 1440) % 1440;
}

export function isMinuteInSlot(minuteOfDay: number, slot: DailyRechargeSlot): boolean {
  const start = parseTimeToMinutes(slot.startTime);
  const end = parseTimeToMinutes(slot.endTime);
  if (start === end) return false;
  if (start < end) {
    return minuteOfDay >= start && minuteOfDay < end;
  }
  // Wraps past midnight (e.g. 22:00 - 01:30)
  return minuteOfDay >= start || minuteOfDay < end;
}

export function doesSlotMatchDay(slot: DailyRechargeSlot, now: Date): boolean {
  const day = now.getDay(); // 0=Sun, 6=Sat
  if (slot.recurrence === 'weekdays') return day >= 1 && day <= 5;
  if (slot.recurrence === 'weekends') return day === 0 || day === 6;
  return true;
}

export interface HourlyCircadianDatum {
  hour: number;
  label: string;
  solarKw: number;
  scheduledDemandKw: number;
  gridBackupKw: number;
  activeSlotLabel: string | null;
}

/**
 * Generates a 24-hour Solar Canopy generation vs. automated fleet recharge demand curve.
 */
export function buildCircadianRechargeCurve(slots: DailyRechargeSlot[]): HourlyCircadianDatum[] {
  const enabledSlots = slots.filter((s) => s.enabled);

  return Array.from({ length: 24 }, (_, hour) => {
    const midMinute = hour * 60 + 30;
    // Realistic daytime PV array curve peaking around 12:30 at ~10.8 kW
    const solarAngle = ((hour + 0.5 - 6) / 12.5) * Math.PI;
    const rawSolar = hour >= 6 && hour <= 18 ? Math.max(0, Math.sin(solarAngle)) * 10.8 : 0;
    const solarKw = Number(rawSolar.toFixed(1));

    const matchingSlots = enabledSlots.filter((s) => isMinuteInSlot(midMinute, s));
    const scheduledDemandKw = Number(
      Math.min(
        14,
        matchingSlots.reduce((sum, s) => sum + s.maxDockKw, 0)
      ).toFixed(1)
    );
    const gridBackupKw = Number(Math.max(0, scheduledDemandKw - solarKw).toFixed(1));

    return {
      hour,
      label: `${String(hour).padStart(2, '0')}:00`,
      solarKw,
      scheduledDemandKw,
      gridBackupKw,
      activeSlotLabel: matchingSlots[0]?.label ?? null,
    };
  });
}

export type PackHealthStatus = 'Optimal' | 'Aging Watch' | 'Service Soon';

export interface RobotBatteryHealthPrediction {
  deviceId: string;
  role: BotRole;
  socPct: number;
  sohPct: number;
  effectiveWh: number;
  nominalWh: number;
  cycles: number;
  esrMohm: number;
  voltageV: number;
  motorTempC: number;
  thermalStressFactor: number;
  dailyFadePct: number;
  predictedRulDays: number;
  predictedRulCycles: number;
  voltageSagRiskPct: number;
  healthStatus: PackHealthStatus;
  recommendedAction: string;
}

export interface SohForecastPoint {
  dayOffset: number;
  label: string;
  fleetMeanSohPct: number;
  focusPackSohPct: number;
  solarBalancedSohPct: number;
}

export interface FleetBatteryHealthForecast {
  meanSohPct: number;
  minSohPct: number;
  minSohBotId: string;
  meanEsrMohm: number;
  elevatedEsrCount: number;
  serviceSoonCount: number;
  agingWatchCount: number;
  optimalCount: number;
  earliestRulDays: number;
  earliestRulBotId: string;
  solarExtensionDays: number;
  recommendedFleetAction: string;
  robots: RobotBatteryHealthPrediction[];
  buildHorizonCurve: (horizonDays: 90 | 180 | 365, focusBotId?: string) => SohForecastPoint[];
}

/**
 * Predictive LiFePO4 Battery Health & Remaining Useful Life (RUL to 80% EoL) Analyzer.
 * Uses real live per-rover telemetry (SoH, ESR mOhm, cycles, pack temperature, voltage)
 * combined with the simulator's active degradation physics config.
 */
export function computeFleetBatteryHealthForecast(
  nodes: FleetDigitalTwinSnapshot['nodes'],
  batteryPhysics: FleetDigitalTwinSnapshot['battery_physics'],
  slots: DailyRechargeSlot[]
): FleetBatteryHealthForecast {
  const nominalWh = Math.max(600, batteryPhysics.nominal_pack_wh || 1200);
  const cfg: BatteryPhysicsConfig = batteryPhysics.config;
  const solarArmed = slots.some((s) => s.enabled && s.energySource === 'Solar Canopy');
  const overnightBalanceArmed = slots.some(
    (s) => s.enabled && s.targetSocPct >= 98
  );
  // Solar opportunity charging + overnight cell balancing lowers DoD cycle stress by ~18-24%
  const schedulePreservationFactor =
    (solarArmed ? 0.86 : 1.0) * (overnightBalanceArmed ? 0.91 : 1.0);

  const robots: RobotBatteryHealthPrediction[] = nodes.map((n) => {
    const p = n.payload;
    const sohPct = Number((p.battery_soh_pct ?? cfg.baselineSohPct).toFixed(1));
    const effectiveWh = Math.round(
      p.effective_capacity_wh ?? (nominalWh * sohPct) / 100
    );
    const cycles = Math.round(p.battery_cycles ?? 0);
    const esrMohm = Math.round(p.internal_resistance_mohm ?? cfg.internalResistanceMohm);
    const voltageV = Number((p.battery_voltage_v ?? 25.4).toFixed(2));
    const motorTempC = Number((p.motor_temp_c ?? 42).toFixed(1));

    // Arrhenius-inspired thermal stress multiplier (>45 C accelerates SEI growth)
    const tempExcess = Math.max(0, motorTempC - 42);
    const thermalStressFactor = Number((1 + tempExcess * 0.018).toFixed(2));

    // Role-based daily equivalent full cycles (EFC/day)
    const dailyCycles =
      n.role === 'weeding'
        ? 2.25
        : n.role === 'transport'
        ? 1.95
        : n.role === 'pest_control'
        ? 1.7
        : 1.45;

    const esrStressFactor = 1 + Math.max(0, esrMohm - 60) / 260;
    const dailyFadePct = Number(
      (
        (cfg.cycleFadePer100Pct / 100) *
        dailyCycles *
        thermalStressFactor *
        esrStressFactor *
        Math.max(0.75, cfg.dischargeMultiplier * 0.88)
      ).toFixed(4)
    );

    // Remaining margin down to standard 80.0% End-of-Life (EoL) threshold
    const sohMargin = Math.max(0, sohPct - 80.0);
    const predictedRulDays =
      sohMargin <= 0
        ? 0
        : Math.min(999, Math.round(sohMargin / Math.max(0.01, dailyFadePct)));
    const predictedRulCycles =
      sohMargin <= 0
        ? 0
        : Math.min(
            3500,
            Math.round((sohMargin / Math.max(0.02, cfg.cycleFadePer100Pct)) * 100)
          );

    // Voltage sag index under peak load: I_peak * ESR / V_nom
    const sagDropV = (18 * esrMohm) / 1000;
    const voltageSagRiskPct = Math.min(
      99,
      Math.round((sagDropV / 2.4) * 100)
    );

    let healthStatus: PackHealthStatus = 'Optimal';
    let recommendedAction = 'Nominal · Continue daily solar top-offs';
    if (sohPct < 82 || esrMohm >= 130 || predictedRulDays < 45) {
      healthStatus = 'Service Soon';
      recommendedAction =
        sohPct < 82
          ? 'Schedule pack replacement / bench reconditioning'
          : 'High ESR sag — run overnight CC-CV balance';
    } else if (sohPct < 90 || esrMohm >= 95 || predictedRulDays < 140) {
      healthStatus = 'Aging Watch';
      recommendedAction = 'Enable shallow solar top-ups (<40% DoD)';
    }

    return {
      deviceId: n.device_id,
      role: n.role,
      socPct: Math.round(p.battery_pct),
      sohPct,
      effectiveWh,
      nominalWh,
      cycles,
      esrMohm,
      voltageV,
      motorTempC,
      thermalStressFactor,
      dailyFadePct,
      predictedRulDays,
      predictedRulCycles,
      voltageSagRiskPct,
      healthStatus,
      recommendedAction,
    };
  });

  robots.sort((a, b) => a.predictedRulDays - b.predictedRulDays || a.sohPct - b.sohPct);

  const count = Math.max(1, robots.length);
  const meanSohPct = Number(
    (robots.reduce((s, r) => s + r.sohPct, 0) / count).toFixed(1)
  );
  const meanEsrMohm = Math.round(
    robots.reduce((s, r) => s + r.esrMohm, 0) / count
  );
  const minSohBot = robots.reduce(
    (min, r) => (r.sohPct < min.sohPct ? r : min),
    robots[0] ?? {
      deviceId: 'n/a',
      sohPct: cfg.baselineSohPct,
      predictedRulDays: 0,
    }
  );
  const earliestRulBot = robots[0] ?? {
    deviceId: 'n/a',
    predictedRulDays: 0,
  };

  const serviceSoonCount = robots.filter((r) => r.healthStatus === 'Service Soon').length;
  const agingWatchCount = robots.filter((r) => r.healthStatus === 'Aging Watch').length;
  const optimalCount = robots.filter((r) => r.healthStatus === 'Optimal').length;
  const elevatedEsrCount = robots.filter((r) => r.esrMohm >= 95).length;

  const meanDailyFade =
    robots.reduce((s, r) => s + r.dailyFadePct, 0) / count;
  const baseFleetRulDays =
    meanSohPct <= 80
      ? 0
      : Math.round((meanSohPct - 80) / Math.max(0.01, meanDailyFade));
  const optimizedFleetRulDays =
    meanSohPct <= 80
      ? 0
      : Math.round(
          (meanSohPct - 80) /
            Math.max(0.01, meanDailyFade * schedulePreservationFactor)
        );
  const solarExtensionDays = Math.max(0, optimizedFleetRulDays - baseFleetRulDays);

  let recommendedFleetAction = 'Nominal · All packs within optimal LiFePO4 SoH envelope';
  if (serviceSoonCount > 0) {
    recommendedFleetAction = `${serviceSoonCount} pack(s) near 80% EoL or high ESR — queue ${earliestRulBot.deviceId} for balancing`;
  } else if (agingWatchCount > 0) {
    recommendedFleetAction = `${agingWatchCount} pack(s) on aging watch — keep Solar Opportunity slot armed`;
  }

  const buildHorizonCurve = (
    horizonDays: 90 | 180 | 365,
    focusBotId?: string
  ): SohForecastPoint[] => {
    const focusBot =
      (focusBotId ? robots.find((r) => r.deviceId === focusBotId) : undefined) ??
      robots[0];
    const startFocusSoh = focusBot?.sohPct ?? meanSohPct;
    const focusDailyFade = focusBot?.dailyFadePct ?? meanDailyFade;

    const steps = 10;
    const points: SohForecastPoint[] = [];
    for (let i = 0; i <= steps; i++) {
      const dayOffset = Math.round((i / steps) * horizonDays);
      // Slight non-linear knee acceleration as SoH approaches 80%
      const accel = 1 + (dayOffset / 365) * 0.14;
      const fleetMeanSohPct = Number(
        Math.max(60, meanSohPct - meanDailyFade * dayOffset * accel).toFixed(1)
      );
      const focusPackSohPct = Number(
        Math.max(58, startFocusSoh - focusDailyFade * dayOffset * accel).toFixed(1)
      );
      const solarBalancedSohPct = Number(
        Math.max(
          62,
          meanSohPct -
            meanDailyFade *
              schedulePreservationFactor *
              dayOffset *
              (1 + (dayOffset / 365) * 0.08)
        ).toFixed(1)
      );

      points.push({
        dayOffset,
        label: dayOffset === 0 ? 'Today' : `+${dayOffset}d`,
        fleetMeanSohPct,
        focusPackSohPct,
        solarBalancedSohPct,
      });
    }
    return points;
  };

  return {
    meanSohPct,
    minSohPct: minSohBot.sohPct,
    minSohBotId: minSohBot.deviceId,
    meanEsrMohm,
    elevatedEsrCount,
    serviceSoonCount,
    agingWatchCount,
    optimalCount,
    earliestRulDays: earliestRulBot.predictedRulDays,
    earliestRulBotId: earliestRulBot.deviceId,
    solarExtensionDays,
    recommendedFleetAction,
    robots,
    buildHorizonCurve,
  };
}
