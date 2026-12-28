import { FieldMissionEngine } from './fieldMissionEngine';
import { evaluateBotLogicGraph } from './botLogicGraphEngine';
import { verifiedRobotReport, type VerifiedRobot } from './verifiedRobot';
import { assessFieldHarvest } from './fieldHarvestAssessment';
import { VERIFIED_CROP_CATALOG } from './farmCareerCatalog';
import type { CropFieldId, PartId } from './types';
import type { MechaCoreRuntime, MechaCoreState } from '../../mechacore/wasm.mjs';
import { createFieldRoverState, stepFieldRover, stepFieldRoverCommand, customFieldParameters, fieldRoverParameters, DEFAULT_FIELD_LOCATION, type VerifiedFieldLocation } from './verifiedFieldPhysics';
export { validateVerifiedRobot } from './verifiedRobot';
export { loadMechaCore } from '../../mechacore/wasm.mjs';

export const VERIFIED_FIELD_VERSION = 5;
export const VERIFIED_FIELD_STEP_MS = 50;
export const VERIFIED_FIELD_MAX_TICKS = 6000;
export const VERIFIED_FIELD_PARTS: readonly PartId[] = ['imu_tof', 'maixsense_cam', 'estop_tool'];
export type VerifiedMissionKind = 'harvest' | 'patrol';

/** The same fixed-step manual field simulation runs in the browser and on the server. */
export class VerifiedField {
  readonly engine: FieldMissionEngine;
  private readonly parts = new Set<PartId>(VERIFIED_FIELD_PARTS);
  private readonly robotReport;
  private readonly footprint?: { radius: number; wheelHalfTrack: number; wheelHalfBase: number };
  private routeIndex = 0;
  private routeDwell = 0;
  private readonly trace: Array<[number, number]> = [];
  readonly patrolTargets: Array<{ x: number; z: number; progress: number; deterred: boolean }>;
  ticks = 0;
  private rover: MechaCoreState;
  private readonly parameters;

  constructor(seed: number, readonly kind: VerifiedMissionKind, private readonly runtime: MechaCoreRuntime, readonly cropId: CropFieldId = 'tomato', readonly location: VerifiedFieldLocation = DEFAULT_FIELD_LOCATION, readonly robot: VerifiedRobot | null = null) {
    if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff) throw new Error('Invalid field seed.');
    if (kind !== 'harvest' && kind !== 'patrol') throw new Error('Invalid mission kind.');
    if (!VERIFIED_CROP_CATALOG.some(crop => crop.id === cropId) || (kind === 'patrol' && cropId !== 'tomato')) {
      throw new Error('Invalid field crop.');
    }
    const base = fieldRoverParameters(location);
    this.robotReport = robot ? verifiedRobotReport(robot) : null;
    this.parameters = this.robotReport ? customFieldParameters(base, this.robotReport) : base;
    if (this.robotReport) {
      this.parts.clear();
      const caps = this.robotReport.capabilities;
      if (caps.includes('opencv')) this.parts.add('maixsense_cam');
      if (caps.includes('lidar')) this.parts.add('imu_tof');
      if (caps.includes('laser')) this.parts.add('estop_tool');
      const halfTrack = this.robotReport.wheelTrackM / 8;
      const halfBase = this.robotReport.wheelBaseM / 8;
      this.footprint = { radius: Math.hypot(halfTrack, halfBase) + this.robotReport.wheelRadiusM / 4,
        wheelHalfTrack: halfTrack, wheelHalfBase: halfBase };
    }
    this.engine = new FieldMissionEngine(seed);
    if (cropId !== 'tomato') {
      this.engine.fieldType = cropId;
      this.engine.resetField(seed);
    }
    this.engine.controlMode = 'manual';
    this.rover = createFieldRoverState(this.engine.x, this.engine.z, this.engine.headingRad, this.parameters.batteryCapacityWh);
    const shift = ((seed % 11) - 5) * 0.01;
    this.patrolTargets = kind === 'patrol' ? [
      { x: -0.72 + shift, z: -0.56, progress: 0, deterred: false },
      { x: 0.72 + shift, z: 0.56, progress: 0, deterred: false },
    ] : [];
  }

  step(mask: number) {
    if (!validFieldInput(mask) || this.ticks >= VERIFIED_FIELD_MAX_TICKS) throw new Error('Invalid field input or tick limit reached.');
    const scale = this.robot ? 4 : 1;
    let throttle = Number(Boolean(mask & 1)) - Number(Boolean(mask & 2));
    let steer = Number(Boolean(mask & 4)) - Number(Boolean(mask & 8));
    let toolActive = Boolean(mask & 16);
    if (this.robot?.mode === 'program' || this.robot?.mode === 'assist') {
      if (this.robot.mode === 'program' && mask !== 0 && mask !== 16) throw new Error('Program mode accepts only enable or stop.');
      const frame = this.sensorFrame(Boolean(mask & 16) && this.robot.mode === 'program');
      const output = evaluateBotLogicGraph(this.robot.graph, this.robotReport!.capabilities, frame);
      const enabled = Boolean(mask & 16);
      if (this.robot.mode === 'program') {
        throttle = enabled ? output.axleThrottle : 0;
        steer = enabled ? output.steerNorm : 0;
      }
      toolActive = enabled && (this.kind === 'harvest' ? output.fireLaser : output.deterrentActive);
    } else if (this.robot && (mask & 16)) {
      toolActive = this.kind === 'harvest' ? this.robotReport!.capabilities.includes('laser') : this.robotReport!.capabilities.includes('deterrent');
    }
    toolActive = toolActive && this.rover.batteryWh > 0;
    const physical = { ...this.rover, xM: this.rover.xM * scale, zM: this.rover.zM * scale,
      linearVelocityMps: this.rover.linearVelocityMps * scale };
    const proposed = this.robot
      ? stepFieldRoverCommand(this.runtime, physical, throttle, steer, toolActive, this.parameters)
      : stepFieldRover(this.runtime, physical, mask, toolActive && this.kind === 'harvest', this.parameters);
    const motion = { ...proposed, xM: proposed.xM / scale, zM: proposed.zM / scale,
      linearVelocityMps: proposed.linearVelocityMps / scale };
    this.engine.step(VERIFIED_FIELD_STEP_MS / 1000, this.parts, 'laser', {
      forward: throttle > 0, backward: throttle < 0, left: steer > 0, right: steer < 0,
      fire: this.kind === 'harvest' && toolActive,
    }, { x: motion.xM, z: motion.zM, headingRad: -motion.headingRad,
      linearVelMps: motion.linearVelocityMps, angularVelRadS: -motion.yawRateRadPerSecond, footprint: this.footprint });
    const x = Math.max(-1.5, Math.min(1.5, this.engine.x));
    const z = Math.max(-1.1, Math.min(1.1, this.engine.z));
    if (x !== this.engine.x || z !== this.engine.z) {
      this.engine.x = x; this.engine.z = z; this.engine.linearVelMps = 0;
    }
    this.rover = { ...motion, xM: this.engine.x, zM: this.engine.z, headingRad: -this.engine.headingRad,
      linearVelocityMps: this.engine.linearVelMps, yawRateRadPerSecond: -this.engine.angularVelRadS };
    this.engine.batteryPct = this.rover.batteryWh / this.parameters.batteryCapacityWh * 100;
    for (const target of this.patrolTargets) {
      if (target.deterred) continue;
      const nearby = Math.hypot(this.engine.x - target.x, this.engine.z - target.z) <= 0.4;
      target.progress = nearby && this.rover.batteryWh > 0 && toolActive ? target.progress + 1 : 0;
      if (target.progress >= 20) target.deterred = true;
    }
    this.ticks++;
    const last = this.trace[this.trace.length - 1];
    if (last && last[0] === mask) last[1]++;
    else this.trace.push([mask, 1]);
  }

  private sensorFrame(advanceRoute: boolean) {
    const e = this.engine, c = Math.cos(e.headingRad), s = Math.sin(e.headingRad);
    const local = (x: number, z: number) => ({ x: (x-e.x)*c - (z-e.z)*s, z: (x-e.x)*s + (z-e.z)*c });
    let weed: { x:number; z:number } | null = null;
    for (const w of e.weeds) {
      if (w.eliminated) continue;
      const p = local(w.x,w.z);
      if (p.x > 0 && p.x < (this.robot?.mode === 'program' ? .46 : .7) && Math.abs(p.z) < (this.robot?.mode === 'program' ? .20 : .35) && (!weed || Math.hypot(p.x,p.z) < Math.hypot(weed.x,weed.z))) weed = p;
    }
    let obstacleDist = 2.8, clearSteer = 0;
    for (const o of e.obstacles) {
      if (!o.active || o.kind === 'mud') continue;
      const p = local(o.x,o.z);
      if (p.x > 0 && Math.abs(p.z) < .4 && p.x < obstacleDist) {
        obstacleDist = Math.max(0,p.x-o.radius-(this.footprint?.radius ?? .165));
        clearSteer = p.z >= 0 ? .8 : -.8;
      }
    }
    const target = this.patrolTargets.filter(t => !t.deterred).map(t => local(t.x,t.z))
      .sort((a,b) => Math.hypot(a.x,a.z)-Math.hypot(b.x,b.z))[0];
    const alert = Boolean(target && Math.hypot(target.x,target.z) <= .4);
    const route = advanceRoute && this.robot?.graph.nodes.some(n => n.kind === 'logic_field_route') ? this.fieldRoute() : { throttle:0, steer:0 };
    return { fieldRouteThrottle:route.throttle, fieldRouteSteer:route.steer, timeSec:this.ticks*.05, batteryPct:e.batteryPct, speedMps:Math.abs(this.rover.linearVelocityMps)*4,
      weedDetected:Boolean(weed), weedOffsetX:weed ? Math.max(-1,Math.min(1,-weed.z/Math.max(.1,weed.x))) : 0,
      weedConfidencePct:weed ? 95 : 0, frontObstacleDistM:obstacleDist, clearSteer,
      intruderAlert:alert, intruderBearing:alert && target ? Math.max(-1,Math.min(1,target.z/.4)) : 0,
      soilMoisturePct:e.soilMoisturePct, cropReady:e.crops.some(p => !p.damaged && Math.hypot(p.x-e.x,p.z-e.z)<.9) };
  }

  /** Idealized localization for the optional field route controller. */
  private fieldRoute(): { throttle: number; steer: number } {
    const e = this.engine;
    const route: Array<{ x: number; z: number; dwell?: boolean }> = this.kind === 'harvest'
      ? [{x:1.48,z:-.84},{x:1.48,z:.28},{x:-1.48,z:.28},{x:-1.48,z:.84},{x:1.48,z:.84}]
      : [{x:this.patrolTargets[0].x,z:this.patrolTargets[0].z,dwell:true},
        {x:-1.42,z:-1.05},{x:1.42,z:-1.05},{x:1.42,z:1.05},
        {x:this.patrolTargets[1].x,z:this.patrolTargets[1].z,dwell:true}];
    const point = route[this.routeIndex];
    if (!point) return { throttle:0, steer:0 };
    const dx = point.x-e.x, dz = point.z-e.z, distance = Math.hypot(dx,dz);
    if (point.dwell && distance < .22) {
      if (++this.routeDwell >= 25) { this.routeIndex++; this.routeDwell = 0; }
      return { throttle:0, steer:0 };
    }
    if (!point.dwell && distance < .06) { this.routeIndex++; return { throttle:0, steer:0 }; }
    this.routeDwell = 0;
    const desired = Math.atan2(-dz,dx);
    const error = Math.atan2(Math.sin(desired-e.headingRad),Math.cos(desired-e.headingRad));
    const steer = Math.max(-1,Math.min(1,2*error-.4*e.angularVelRadS));
    const throttle = Math.abs(error) > .24 ? 0 : Math.max(0,Math.min(.65, (.075-e.linearVelMps)*8+.12));
    return { throttle, steer };
  }

  getTrace(): Array<[number, number]> { return this.trace.map(([mask, count]) => [mask, count]); }

  getResult() {
    const harvest = assessFieldHarvest(this.engine.weeds, this.engine.crops);
    const deterredIntruders = this.patrolTargets.filter(target => target.deterred).length;
    return { ticks: this.ticks, clearedWeeds: harvest.clearedWeeds, safeCrops: harvest.safeCrops,
      deterredIntruders, eligible: this.kind === 'patrol' ? deterredIntruders === this.patrolTargets.length : harvest.eligible };
  }

  /** Diagnostic digest for comparing browser and server builds. Rewards never trust a client digest. */
  getReplayResult() {
    const quantize = (n: number) => Math.round(n * 1e6);
    const e = this.engine;
    const state = JSON.stringify([this.robot?.revision ?? null, this.robot?.mode ?? null, this.routeIndex, this.routeDwell, this.cropId, this.location.plotId, this.location.countryId, this.runtime.stateHash(this.rover).toString(16), this.ticks, quantize(e.x), quantize(e.z), quantize(e.headingRad),
      quantize(e.linearVelMps), quantize(e.angularVelRadS), quantize(e.batteryPct),
      e.weeds.map(w => [w.eliminated, quantize(w.treatProgress)]), e.crops.map(c => c.damaged),
      this.patrolTargets.map(t => [t.progress, t.deterred])]);
    let hash = 2166136261;
    for (let i = 0; i < state.length; i++) hash = Math.imul(hash ^ state.charCodeAt(i), 16777619) >>> 0;
    return { ...this.getResult(), stateHash: hash.toString(16).padStart(8, '0') };
  }
}

export function validFieldInput(mask: number): boolean {
  return Number.isInteger(mask) && mask >= 0 && mask <= 31 && (mask & 3) !== 3 && (mask & 12) !== 12;
}

/** Validate the complete trace before doing any simulation work. */
export function validateFieldTrace(trace: unknown): number {
  if (!Array.isArray(trace) || trace.length < 1 || trace.length > VERIFIED_FIELD_MAX_TICKS) throw new Error('Invalid field trace length.');
  let ticks = 0;
  for (const run of trace) {
    if (!Array.isArray(run) || run.length !== 2 || !validFieldInput(run[0]) || !Number.isSafeInteger(run[1]) || run[1] < 1) throw new Error('Invalid field trace run.');
    ticks += run[1];
    if (ticks > VERIFIED_FIELD_MAX_TICKS) throw new Error('Field trace exceeds the tick limit.');
  }
  return ticks;
}

export function replayVerifiedField(seed: number, trace: unknown, kind: VerifiedMissionKind, runtime: MechaCoreRuntime, cropId: CropFieldId = 'tomato', location: VerifiedFieldLocation = DEFAULT_FIELD_LOCATION, robot: VerifiedRobot | null = null) {
  validateFieldTrace(trace);
  const field = new VerifiedField(seed, kind, runtime, cropId, location, robot);
  for (const [mask, count] of trace as Array<[number, number]>) {
    for (let i = 0; i < count; i++) field.step(mask);
  }
  return field.getReplayResult();
}
