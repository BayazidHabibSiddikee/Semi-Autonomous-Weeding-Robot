import type { MechaCoreParameters, MechaCoreRuntime, MechaCoreState } from '../../mechacore/wasm.mjs';

export const TRACE_HEADER = 'time_s,x_m,z_m,heading_rad,velocity_mps,yaw_rate_rad_s,battery_wh,throttle,steering,tool_active';
export interface HardwareSample {
  time: number; x: number; z: number; heading: number; velocity: number; yawRate: number;
  battery: number; throttle: number; steering: number; tool: boolean; tick: number;
}
export interface ErrorMetric { rmse: number; maxAbsolute: number }
export interface TraceMetrics {
  positionM: ErrorMetric; headingRad: ErrorMetric; velocityMps: ErrorMetric;
  yawRateRadS: ErrorMetric; batteryWh: ErrorMetric;
}
export interface TraceTolerances {
  positionM: number; headingRad: number; velocityMps: number; yawRateRadS: number; batteryWh: number;
}

export function parseHardwareTrace(csv: string): HardwareSample[] {
  if (csv.length > 1_000_000) throw new Error('Trace exceeds the 1 MB limit.');
  const lines = csv.trim().split(/\r?\n/).filter(line => line.trim());
  if (lines[0]?.trim() !== TRACE_HEADER || lines.length < 3 || lines.length > 2001) {
    throw new Error('Use the exact CSV header and 2–2,000 data rows.');
  }
  let previousTick = -1;
  return lines.slice(1).map((line, index) => {
    const fields = line.split(',').map(field => field.trim());
    if (fields.length !== 10 || fields.some(field => !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(field))) {
      throw new Error('Invalid numeric row ' + (index + 2) + '.');
    }
    const [time,x,z,heading,velocity,yawRate,battery,throttle,steering,tool] = fields.map(Number);
    const tick = Math.round(time * 60);
    if (fields.some(field => !Number.isFinite(Number(field))) || time < 0 || tick > 18000 ||
        Math.abs(time - tick / 60) > 0.00001 || tick <= previousTick || (index === 0 && tick !== 0) ||
        fields.some(field => Math.abs(Number(field)) > 1e9) || battery < 0 || Math.abs(throttle) > 1 || Math.abs(steering) > 1 || ![0,1].includes(tool)) {
      throw new Error('Invalid time, battery or control at row ' + (index + 2) + '.');
    }
    previousTick = tick;
    return { time,x,z,heading,velocity,yawRate,battery,throttle,steering,tool: Boolean(tool),tick };
  });
}

export function compareHardwareTrace(runtime: MechaCoreRuntime, samples: HardwareSample[], parameters: MechaCoreParameters): TraceMetrics {
  if (runtime.version !== 3 || Math.abs(runtime.fixedStepSeconds - 1 / 60) > 1e-9 || samples.length < 2) {
    throw new Error('Unsupported runtime or trace.');
  }
  if (Object.values(parameters).some(value => !Number.isFinite(value))) throw new Error('Enter finite hardware parameters.');
  if (samples.some(sample => sample.battery > parameters.batteryCapacityWh)) throw new Error('Measured battery exceeds configured capacity.');
  const first = samples[0];
  let state: MechaCoreState = { tick: 0, xM:first.x, zM:first.z, headingRad:first.heading,
    linearVelocityMps:first.velocity, yawRateRadPerSecond:first.yawRate, batteryWh:first.battery };
  const errors: Record<keyof TraceMetrics, number[]> = {
    positionM: [], headingRad: [], velocityMps: [], yawRateRadS: [], batteryWh: [],
  };
  for (let i = 1; i < samples.length; i++) {
    const command = samples[i - 1], measured = samples[i];
    if (measured.tick <= command.tick || measured.tick > runtime.maxReplaySteps) throw new Error('Invalid trace timing.');
    const input = { throttle: Math.round(command.throttle * 32767), steering: Math.round(command.steering * 32767), toolActive: command.tool };
    for (let tick = command.tick; tick < measured.tick; tick++) {
      const poweredInput = state.batteryWh > 0 ? input : { throttle:0, steering:0, toolActive:false };
      state = runtime.step(state, poweredInput, parameters).state;
    }
    errors.positionM.push(Math.hypot(state.xM - measured.x, state.zM - measured.z));
    errors.headingRad.push(Math.atan2(Math.sin(state.headingRad - measured.heading), Math.cos(state.headingRad - measured.heading)));
    errors.velocityMps.push(state.linearVelocityMps - measured.velocity);
    errors.yawRateRadS.push(state.yawRateRadPerSecond - measured.yawRate);
    errors.batteryWh.push(state.batteryWh - measured.battery);
  }
  const metric = (values: number[]): ErrorMetric => ({
    rmse: Math.sqrt(values.reduce((sum, v) => sum + v * v, 0) / values.length),
    maxAbsolute: Math.max(...values.map(Math.abs)),
  });
  return { positionM: metric(errors.positionM), headingRad: metric(errors.headingRad), velocityMps: metric(errors.velocityMps),
    yawRateRadS: metric(errors.yawRateRadS), batteryWh: metric(errors.batteryWh) };
}
