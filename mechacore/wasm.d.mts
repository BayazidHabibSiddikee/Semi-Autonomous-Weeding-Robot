export interface MechaCoreParameters {
  massKg: number;
  wheelRadiusM: number;
  wheelTrackM: number;
  wheelbaseM: number;
  peakWheelTorqueNm: number;
  maxWheelRadPerSecond: number;
  tractionCoefficient: number;
  slopeDegrees: number;
  rollingResistanceCoefficient: number;
  batteryCapacityWh: number;
  motorEfficiency: number;
  toolPowerW: number;
}

export interface MechaCoreInput {
  throttle: number;
  steering: number;
  toolActive: boolean;
}

export interface MechaCoreState {
  tick: number;
  xM: number;
  zM: number;
  headingRad: number;
  linearVelocityMps: number;
  yawRateRadPerSecond: number;
  batteryWh: number;
}

export interface MechaCoreStepReport {
  state: MechaCoreState;
  leftWheelForceN: number;
  rightWheelForceN: number;
  tractionLimited: boolean;
  electricalEnergyWh: number;
  mechanicalPowerW: number;
}

export interface MechaCoreRuntime {
  version: number;
  maxReplaySteps: number;
  fixedStepSeconds: number;
  step(initial: MechaCoreState, input: MechaCoreInput, parameters: MechaCoreParameters): MechaCoreStepReport;
  replay(initial: MechaCoreState, inputs: MechaCoreInput[], parameters: MechaCoreParameters): MechaCoreState;
  stateHash(state: MechaCoreState): bigint;
}

export function loadMechaCore(source: BufferSource | Promise<BufferSource>): Promise<MechaCoreRuntime>;
