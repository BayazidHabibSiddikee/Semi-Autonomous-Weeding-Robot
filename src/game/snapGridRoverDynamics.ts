import { loadMechaCore, type MechaCoreRuntime, type MechaCoreState } from '../../mechacore/wasm.mjs';

export interface SnapGridRoverState {
  x: number;
  z: number;
  yaw: number;
  linearVelocityMps: number;
  yawRateRadS: number;
  stepRemainderS: number;
  coreTick?: number;
}

export interface SnapGridRoverDrive {
  throttle: number;
  steering: number;
  toolActive?: boolean;
}

export interface SnapGridRoverPhysics {
  massKg: number;
  wheelTorqueNm: number;
  wheelRadiusM: number;
  wheelTrackM: number;
  wheelBaseM: number;
  maxSpeedMps: number;
  traction: number;
  slopeDeg: number;
  rollingResistanceCoefficient: number;
  poweredAxleCount: number;
  wheelCount: number;
  batteryCapacityWh?: number;
  toolPowerW?: number;
  auxiliaryPowerDrawW?: number;
}

export interface SnapGridRoverStepResult {
  state: SnapGridRoverState;
  motorMechanicalPowerW: number;
  tractionLimited: boolean;
  electricalEnergyWh: number;
}

const MAX_CATCHUP_STEPS = 8;
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
let mechaCoreRuntime: MechaCoreRuntime | null = null;
let mechaCoreInitialization: Promise<void> | null = null;

export function initializeSnapGridRoverDynamics(): Promise<void> {
  if (mechaCoreRuntime) return Promise.resolve();
  if (mechaCoreInitialization) return mechaCoreInitialization;
  mechaCoreInitialization = (async () => {
    const response = await fetch(`${import.meta.env.BASE_URL}mechacore-v3.wasm`);
    if (!response.ok) throw new Error(`MechaCore WebAssembly load failed (${response.status}).`);
    const runtime = await loadMechaCore(await response.arrayBuffer());
    if (runtime.version !== 3) throw new Error(`Unsupported MechaCore runtime version ${runtime.version}.`);
    mechaCoreRuntime = runtime;
  })().catch((error) => {
    mechaCoreInitialization = null;
    throw error;
  });
  return mechaCoreInitialization;
}

export function getMechaCoreRuntime(): MechaCoreRuntime {
  if (!mechaCoreRuntime) throw new Error('MechaCore is not initialized.');
  return mechaCoreRuntime;
}

export function isMechaCoreRoverDynamicsReady(): boolean {
  return mechaCoreRuntime !== null;
}

/**
 * Fixed-step, differential-drive game simulation using the current snap-grid
 * design's mass, wheel geometry, axle torque, and regional traction estimate.
 * Parameters are catalog estimates; they are not measurements of a physical bot.
 */
export function stepSnapGridRover(
  initial: SnapGridRoverState,
  drive: SnapGridRoverDrive,
  physics: SnapGridRoverPhysics,
  deltaSeconds: number
): SnapGridRoverStepResult {
  if (!mechaCoreRuntime) throw new Error('MechaCore is not initialized; the app must load it before stepping a rover.');
  return stepSnapGridRoverMechaCore(initial, drive, physics, deltaSeconds);
}

function stepSnapGridRoverMechaCore(
  initial: SnapGridRoverState,
  drive: SnapGridRoverDrive,
  physics: SnapGridRoverPhysics,
  deltaSeconds: number
): SnapGridRoverStepResult {
  const runtime = mechaCoreRuntime;
  if (!runtime) throw new Error('MechaCore became unavailable while stepping a rover.');
  const state = { ...initial };
  const dt = clamp(Number.isFinite(deltaSeconds) ? deltaSeconds : 0, 0, 0.1);
  state.stepRemainderS = Math.min(0.15, state.stepRemainderS + dt);
  const radius = Math.max(0.04, physics.wheelRadiusM);
  const parameters = {
    massKg: Math.max(0.5, physics.massKg),
    wheelRadiusM: radius,
    wheelTrackM: Math.max(0.18, physics.wheelTrackM),
    wheelbaseM: Math.max(0.18, physics.wheelBaseM),
    peakWheelTorqueNm: Math.max(0.001, physics.wheelTorqueNm * 0.5),
    maxWheelRadPerSecond: Math.max(0.1, physics.maxSpeedMps) / radius,
    tractionCoefficient: clamp(physics.traction, 0, 2),
    slopeDegrees: clamp(physics.slopeDeg, -45, 45),
    rollingResistanceCoefficient: clamp(physics.rollingResistanceCoefficient, 0, 1),
    batteryCapacityWh: Math.max(1, physics.batteryCapacityWh ?? 120),
    motorEfficiency: 0.68,
    toolPowerW: Math.max(0, physics.toolPowerW ?? 0),
  };
  const input = {
    throttle: Math.round(clamp(drive.throttle, -1, 1) * 32_767),
    steering: Math.round(clamp(drive.steering, -1, 1) * 32_767),
    toolActive: drive.toolActive ?? false,
  };
  let coreState: MechaCoreState = {
    tick: state.coreTick ?? 0,
    xM: state.x,
    zM: state.z,
    headingRad: Math.PI / 2 - state.yaw,
    linearVelocityMps: state.linearVelocityMps,
    yawRateRadPerSecond: -state.yawRateRadS,
    batteryWh: parameters.batteryCapacityWh,
  };
  let motorMechanicalPowerW = 0;
  let electricalEnergyWh = 0;
  let tractionLimited = false;
  let steps = 0;

  while (state.stepRemainderS >= runtime.fixedStepSeconds && steps < MAX_CATCHUP_STEPS) {
    const report = runtime.step(
      coreState,
      physics.poweredAxleCount > 0 && physics.wheelCount >= 2 ? input : { ...input, throttle: 0, steering: 0 },
      parameters
    );
    coreState = report.state;
    motorMechanicalPowerW += report.mechanicalPowerW;
    electricalEnergyWh += report.electricalEnergyWh;
    tractionLimited ||= report.tractionLimited;
    state.stepRemainderS -= runtime.fixedStepSeconds;
    steps += 1;
  }

  state.x = coreState.xM;
  state.z = coreState.zM;
  state.yaw = Math.PI / 2 - coreState.headingRad;
  state.linearVelocityMps = coreState.linearVelocityMps;
  state.yawRateRadS = -coreState.yawRateRadPerSecond;
  state.coreTick = coreState.tick;
  if (physics.poweredAxleCount < 1 || physics.wheelCount < 2) {
    state.linearVelocityMps = 0;
    state.yawRateRadS = 0;
  }

  return {
    state,
    motorMechanicalPowerW: steps ? motorMechanicalPowerW / steps : 0,
    tractionLimited,
    electricalEnergyWh,
  };
}
