import PLOTS from '../../functions/fieldPlots.json';
import SOILS from '../../functions/fieldSoils.json';
import type { SnapGridEngineeringReport } from './snapGridBuilderEngine';
import type { EstateFieldId } from './worldLayout';
import type { FarmCountryId } from './farmCareerCatalog';
import type { MechaCoreParameters, MechaCoreRuntime, MechaCoreState } from '../../mechacore/wasm.mjs';

// Catalog estimates for the fixed verified-field rover. These require hardware calibration.
export const FIELD_ROVER_PARAMETERS: Readonly<MechaCoreParameters> = Object.freeze({
  massKg: 18, wheelRadiusM: 0.09, wheelTrackM: 0.42, wheelbaseM: 0.5,
  peakWheelTorqueNm: 1.8, maxWheelRadPerSecond: 0.58 / 0.09,
  tractionCoefficient: 0.55, slopeDegrees: 0, rollingResistanceCoefficient: 0.04,
  batteryCapacityWh: 120, motorEfficiency: 0.78, toolPowerW: 18,
});

export type VerifiedPlotId = EstateFieldId;
export interface VerifiedFieldLocation { plotId: VerifiedPlotId; countryId: FarmCountryId }
export const VERIFIED_FIELD_PLOTS = PLOTS as Array<{
  id: VerifiedPlotId; shortLabel: string; minStage: number; x: number; z: number;
  tractionMultiplier: number; rollingMultiplier: number;
}>;
export const DEFAULT_FIELD_LOCATION: VerifiedFieldLocation = { plotId: 'north', countryId: 'bangladesh' };

export function fieldRoverParameters(location: VerifiedFieldLocation): MechaCoreParameters {
  const plot = VERIFIED_FIELD_PLOTS.find(item => item.id === location.plotId);
  const soil = Object.hasOwn(SOILS, location.countryId) ? SOILS[location.countryId] : null;
  if (!plot || !soil) throw new Error('Invalid field location.');
  return { ...FIELD_ROVER_PARAMETERS,
    tractionCoefficient: FIELD_ROVER_PARAMETERS.tractionCoefficient * plot.tractionMultiplier * soil.tractionMultiplier,
    rollingResistanceCoefficient: FIELD_ROVER_PARAMETERS.rollingResistanceCoefficient * plot.rollingMultiplier * soil.rollingMultiplier,
  };
}

export function customFieldParameters(base: MechaCoreParameters, report: SnapGridEngineeringReport): MechaCoreParameters {
  const radius = report.wheelRadiusM;
  return { ...base, massKg: report.totalMassKg, wheelRadiusM: radius, wheelTrackM: report.wheelTrackM,
    wheelbaseM: report.wheelBaseM, peakWheelTorqueNm: report.availableTorqueNm * 0.5,
    maxWheelRadPerSecond: Math.min(2.4, report.topSpeedMps) / radius,
    tractionCoefficient: Math.min(1.5, report.effectiveTraction * base.tractionCoefficient / 0.55),
    batteryCapacityWh: report.effectiveBatteryWh, motorEfficiency: 0.68, toolPowerW: report.toolPowerW };
}

export function createFieldRoverState(x: number, z: number, heading: number, capacity = FIELD_ROVER_PARAMETERS.batteryCapacityWh): MechaCoreState {
  return { tick: 0, xM: x, zM: z, headingRad: -heading, linearVelocityMps: 0,
    yawRateRadPerSecond: 0, batteryWh: capacity };
}

/** Three 60 Hz physics steps per field input. Steering feedback brakes residual yaw. */
export function stepFieldRover(runtime: MechaCoreRuntime, initial: MechaCoreState, mask: number, toolActive: boolean, parameters: MechaCoreParameters = FIELD_ROVER_PARAMETERS): MechaCoreState {
  if (runtime.version !== 3 || Math.abs(runtime.fixedStepSeconds - 1 / 60) > 1e-9) {
    throw new Error('Unsupported field physics runtime.');
  }
  const throttle = Number(Boolean(mask & 1)) - Number(Boolean(mask & 2));
  const steer = Number(Boolean(mask & 4)) - Number(Boolean(mask & 8));
  return stepFieldRoverCommand(runtime, initial, throttle, steer, toolActive, parameters);
}

export function stepFieldRoverCommand(runtime: MechaCoreRuntime, initial: MechaCoreState, throttle: number, steer: number,
  toolActive: boolean, parameters: MechaCoreParameters): MechaCoreState {
  if (runtime.version !== 3 || Math.abs(runtime.fixedStepSeconds - 1 / 60) > 1e-9) throw new Error('Unsupported field physics runtime.');
  const clamp = (v: number) => Math.max(-1, Math.min(1, Number.isFinite(v) ? v : 0));
  let state = initial;
  throttle = clamp(throttle);
  steer = clamp(steer);
  for (let i = 0; i < 3; i++) {
    const targetYaw = -steer * 1.7;
    const steering = Math.max(-1, Math.min(1, (state.yawRateRadPerSecond - targetYaw) * 0.35));
    const powered = state.batteryWh > 0;
    state = runtime.step(state, {
      throttle: powered ? Math.round(throttle * 32767) : 0,
      steering: powered ? Math.round(steering * 32767) : 0,
      toolActive: powered && toolActive,
    }, parameters).state;
  }
  return state;
}
