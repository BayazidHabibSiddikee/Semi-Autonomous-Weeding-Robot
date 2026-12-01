import { TreatmentToolType } from './types';
import {
  ALL_CULTIVATED_FIELDS,
  CONTROL_CENTER_BOUNDS,
  ESTATE_FIELD_BY_ID,
  ESTATE_FIELDS,
  ESTATE_HALF_X,
  ESTATE_HALF_Z,
  EstateFieldId,
  findNearestEstateField,
  getFieldForBotIndex,
} from './worldLayout';

export type BotCommandMode = 'auto' | 'patrol' | 'hold' | 'manual' | 'return';

export interface BotManualInput {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  fire: boolean;
}

export interface RadioSimConfig {
  latencyMs: number;
  jitterMs: number;
  packetLoss: number; // 0..1
  rangeM: number; // virtual farm range in meters (e.g. 200..2500m across 2x1.5 km farm)
  interferenceDb: number; // 0..20 dB noise floor degradation
  meshEnabled: boolean;
  gatewayFailed: boolean;
}

export interface SimRobotNode {
  deviceId: string;
  fieldId: EstateFieldId;
  isSupervisory: boolean;
  xM: number; // World 3D scene meters around (0, 0) Control Center
  zM: number;
  headingRad: number;
  speedMps: number;
  nextTurnAt: number;
  commandMode: BotCommandMode;
  roamPhase: 'work' | 'transit';
  targetFieldIdx: number;
  targetX: number;
  targetZ: number;
  phaseUntilS: number;
  tool: TreatmentToolType;
  firing: boolean;
  weedsCleared: number;
  batteryPct: number;
  sequence: number;
  state: 'AUTO' | 'WEEDING' | 'PATROL' | 'SUPERVISORY' | 'HOLD' | 'MANUAL' | 'RETURNING' | 'LOCAL_FALLBACK';
  activityText: string;
  estopOk: boolean;
  watchdogOk: boolean;
  online: boolean;
  linkMode: 'direct' | 'mesh' | 'offline';
  nextHopId: string | null;
  hopCount: number;
  rssiDbm: number;
  snrDb: number;
  lastRxTime: number;
  ageS: number;
}

export interface EnvSensorNode {
  sensorId: string;
  fieldId: EstateFieldId;
  xM: number;
  zM: number;
  moisturePct: number;
  soilTempC: number;
  humidityPct: number;
  online: boolean;
  relayedVia: string | null;
  rssiDbm: number;
}

export interface SecurityAuditEvent {
  id: number;
  time: string;
  kind: 'OK' | 'REPLAY_REJECTED' | 'AUTH_FAILED' | 'CMD_BLOCKED' | 'MESH_REROUTE' | 'TELEOP';
  message: string;
}

export interface FleetDigitalTwinSnapshot {
  ok: boolean;
  security: string;
  configured_devices: string[];
  online_devices: number;
  direct_devices: number;
  mesh_devices: number;
  offline_devices: number;
  rejected_packets: number;
  replay_rejections: number;
  auth_failures: number;
  blocked_commands: number;
  gateway_failed: boolean;
  mesh_enabled: boolean;
  farm_dimensions: string;
  radio: {
    configured: boolean;
    connected: boolean;
    transport: string;
    latency_ms: number;
    jitter_ms: number;
    packet_loss: number;
    range_m: number;
    interference_db: number;
    rx_frames: number;
    tx_frames: number;
    dropped_frames: number;
    mesh_forwarded_frames: number;
  };
  teleop: {
    target_device: string;
    last_rtt_ms: number;
    target_limit_ms: number;
    within_target: boolean;
    last_command: string;
    command_count: number;
  };
  sensors: {
    total: number;
    online: number;
    avg_moisture_pct: number;
    avg_soil_temp_c: number;
    avg_humidity_pct: number;
    items: EnvSensorNode[];
  };
  nodes: Array<{
    device_id: string;
    field_id: EstateFieldId;
    sequence: number;
    online: boolean;
    age_s: number;
    link_mode: 'direct' | 'mesh' | 'offline';
    next_hop: string | null;
    hop_count: number;
    is_supervisory: boolean;
    command_mode: BotCommandMode;
    tool: TreatmentToolType;
    firing: boolean;
    weeds_cleared: number;
    activity: string;
    payload: {
      state: string;
      mission_active: boolean;
      estop_ok: boolean;
      watchdog_ok: boolean;
      battery_pct: number;
      rssi_dbm: number;
      snr_db: number;
      pose_measured: {
        x_cm: number;
        y_cm: number;
        heading_deg: number;
      };
      world_pose: {
        x_m: number;
        z_m: number;
        heading_rad: number;
      };
      farm_coords_m: {
        x: number;
        y: number;
      };
    };
  }>;
  audit_log: SecurityAuditEvent[];
}

const FURROW_Z_LANES = [-1.92, 0, 1.92];
const MIN_BOT_SEPARATION_M = 1.65;

// Virtual farm dimensions from EEE 3287 assignment: 2000 m x 1500 m (2 x 1.5 km)
const VIRTUAL_FARM_W = 2000;
const VIRTUAL_FARM_H = 1500;

function sceneToVirtualDistanceM(x1: number, z1: number, x2: number, z2: number): number {
  const dx = ((x1 - x2) / (ESTATE_HALF_X * 2)) * VIRTUAL_FARM_W;
  const dz = ((z1 - z2) / (ESTATE_HALF_Z * 2)) * VIRTUAL_FARM_H;
  return Math.hypot(dx, dz);
}

function sceneToFarmCoords(xM: number, zM: number): { x: number; y: number } {
  const x = Math.round(((xM + ESTATE_HALF_X) / (ESTATE_HALF_X * 2)) * VIRTUAL_FARM_W);
  const y = Math.round(((zM + ESTATE_HALF_Z) / (ESTATE_HALF_Z * 2)) * VIRTUAL_FARM_H);
  return {
    x: Math.max(0, Math.min(VIRTUAL_FARM_W, x)),
    y: Math.max(0, Math.min(VIRTUAL_FARM_H, y)),
  };
}

export class FleetDigitalTwinSimulator {
  private robots: SimRobotNode[] = [];
  private sensors: EnvSensorNode[] = [];
  private auditLog: SecurityAuditEvent[] = [];
  private nextAuditId = 1;
  private simTimeS = 0;
  private lastTelemetryS = -10;
  private rxFrames = 0;
  private txFrames = 0;
  private droppedFrames = 0;
  private meshForwardedFrames = 0;
  private replayRejections = 0;
  private authFailures = 0;
  private blockedCommands = 0;
  private lastTeleopRttMs = 45;
  private lastTeleopCommand = 'ROOM_LINK_SYNC';
  private teleopCount = 0;
  private rngState = 1337;
  private manualBotId: string | null = null;
  private manualInput: BotManualInput = {
    forward: false,
    backward: false,
    left: false,
    right: false,
    fire: false,
  };
  private heroSyncActive = false;

  public config: RadioSimConfig = {
    latencyMs: 45,
    jitterMs: 12,
    packetLoss: 0.02,
    rangeM: 1200,
    interferenceDb: 0,
    meshEnabled: true,
    gatewayFailed: false,
  };

  constructor() {
    this.reset();
  }

  private rand(): number {
    this.rngState = (this.rngState * 1664525 + 1013904223) >>> 0;
    return this.rngState / 4294967296;
  }

  public reset(): void {
    this.simTimeS = 0;
    this.lastTelemetryS = -10;
    this.rxFrames = 0;
    this.txFrames = 0;
    this.droppedFrames = 0;
    this.meshForwardedFrames = 0;
    this.replayRejections = 0;
    this.authFailures = 0;
    this.blockedCommands = 0;
    this.robots = [];
    this.sensors = [];
    this.auditLog = [];
    this.manualBotId = null;

    const tools: TreatmentToolType[] = ['flame', 'grinder', 'laser'];

    // Initialize 12 autonomous bots distributed across all 12 primary zones, ready to roam all fields
    for (let i = 0; i < 12; i++) {
      const field = getFieldForBotIndex(i);
      const nextTargetIdx = (i + 3) % ALL_CULTIVATED_FIELDS.length;
      const nextField = ALL_CULTIVATED_FIELDS[nextTargetIdx];
      const id = `rover-${String(i + 1).padStart(2, '0')}`;
      const tool = tools[i % tools.length];
      const startPhase: 'work' | 'transit' = i === 0 ? 'work' : i % 2 === 1 ? 'transit' : 'work';
      this.robots.push({
        deviceId: id,
        fieldId: field.id,
        isSupervisory: i === 0,
        xM: field.centerX + (this.rand() - 0.5) * 3.4,
        zM: field.centerZ + (this.rand() - 0.5) * 2.2,
        headingRad: (i * 1.1) % (Math.PI * 2),
        speedMps: startPhase === 'transit' ? 1.15 : 0.52 + this.rand() * 0.16,
        nextTurnAt: 1.4 + this.rand() * 2.4,
        commandMode: 'auto',
        roamPhase: startPhase,
        targetFieldIdx: startPhase === 'transit' ? nextTargetIdx : i,
        targetX:
          (startPhase === 'transit' ? nextField.centerX : field.centerX) +
          (this.rand() - 0.5) * 4.4,
        targetZ:
          (startPhase === 'transit' ? nextField.centerZ : field.centerZ) +
          (this.rand() - 0.5) * 3.0,
        phaseUntilS: 4.0 + this.rand() * 5.0,
        tool,
        firing: false,
        weedsCleared: 4 + (i % 5) * 2,
        batteryPct: Math.round(78 + this.rand() * 21),
        sequence: 100 + i * 7,
        state: i === 0 ? 'SUPERVISORY' : i % 2 === 0 ? 'WEEDING' : 'AUTO',
        activityText:
          startPhase === 'transit'
            ? `Roaming to ${nextField.shortLabel} (${nextField.defaultCrop})`
            : `Weeding ${field.shortLabel} (${tool})`,
        estopOk: true,
        watchdogOk: true,
        online: true,
        linkMode: 'direct',
        nextHopId: null,
        hopCount: 1,
        rssiDbm: -64,
        snrDb: 12.4,
        lastRxTime: 0,
        ageS: 0,
      });
    }

    // Initialize 50 soil & climate environmental sensors across all 12 primary zones (4-5 per zone)
    for (let i = 0; i < 50; i++) {
      const field = ESTATE_FIELDS[i % ESTATE_FIELDS.length];
      const slot = Math.floor(i / ESTATE_FIELDS.length); // 0..4
      const offsets: Array<[number, number]> = [
        [-2.8, -1.9],
        [2.8, -1.9],
        [-2.8, 1.9],
        [2.8, 1.9],
        [0, 0],
      ];
      const [ox, oz] = offsets[slot % offsets.length];
      const localX = ox + (this.rand() - 0.5) * 0.65;
      const localZ = oz + (this.rand() - 0.5) * 0.55;
      this.sensors.push({
        sensorId: `sns-${String(i + 1).padStart(2, '0')}`,
        fieldId: field.id,
        xM: field.centerX + localX,
        zM: field.centerZ + localZ,
        moisturePct: Number((29 + this.rand() * 24).toFixed(1)),
        soilTempC: Number((23.5 + this.rand() * 6.0).toFixed(1)),
        humidityPct: Number((58 + this.rand() * 22).toFixed(1)),
        online: true,
        relayedVia: null,
        rssiDbm: -72,
      });
    }

    this.pushAudit(
      'OK',
      'Control Center LoRa Gateway online across 16 crop fields (12 free-roaming rovers & 50 IoT sensors).'
    );
  }

  private pushAudit(kind: SecurityAuditEvent['kind'], message: string): void {
    const time = new Date().toLocaleTimeString();
    this.auditLog = [{ id: this.nextAuditId++, time, kind, message }, ...this.auditLog.slice(0, 14)];
  }

  public getManualBotId(): string | null {
    return this.manualBotId;
  }

  public getRobotCommandMode(deviceId: string): BotCommandMode | null {
    return this.robots.find((r) => r.deviceId === deviceId)?.commandMode ?? null;
  }

  private computeActivityText(r: SimRobotNode): string {
    if (!r.online && r.commandMode !== 'manual' && r.commandMode !== 'hold') {
      return 'Local fallback (no radio)';
    }
    if (r.commandMode === 'manual') {
      return r.firing ? `Manual drive · Firing ${r.tool}` : 'Manual teleop ready';
    }
    if (r.commandMode === 'hold') {
      return 'Holding position (standby)';
    }
    const targetPlot = ALL_CULTIVATED_FIELDS[r.targetFieldIdx % ALL_CULTIVATED_FIELDS.length];
    const curField = ESTATE_FIELD_BY_ID[r.fieldId];
    if (r.commandMode === 'return') {
      const distHub = Math.hypot(r.xM, r.zM);
      return distHub <= 4.6 ? 'Docked near Control Hub' : `Recalling from ${curField.shortLabel}`;
    }
    if (r.commandMode === 'patrol') {
      return `Roaming -> ${targetPlot.shortLabel} (${targetPlot.defaultCrop})`;
    }
    if (r.roamPhase === 'transit') {
      return `Crossing to ${targetPlot.shortLabel} (${targetPlot.defaultCrop})`;
    }
    if (r.firing) {
      return `Firing ${r.tool} in ${curField.shortLabel}`;
    }
    return r.isSupervisory
      ? `Weeding ${curField.shortLabel} (${r.tool})`
      : `Roaming ${curField.shortLabel} (${r.tool})`;
  }

  public syncHeroRobotPose(
    worldXM: number,
    worldZM: number,
    headingRad: number,
    firing: boolean,
    weedsCleared: number
  ): void {
    this.heroSyncActive = true;
    const hero = this.robots[0];
    if (!hero || hero.commandMode === 'manual' || hero.commandMode === 'return') return;
    hero.xM = worldXM;
    hero.zM = worldZM;
    hero.headingRad = headingRad;
    hero.firing = firing;
    hero.weedsCleared = weedsCleared;
    hero.activityText = this.computeActivityText(hero);
  }

  public setManualControl(deviceId: string | null, input?: BotManualInput): void {
    if (this.manualBotId && this.manualBotId !== deviceId) {
      const prev = this.robots.find((r) => r.deviceId === this.manualBotId);
      if (prev && prev.commandMode === 'manual') {
        prev.commandMode = 'auto';
        prev.firing = false;
        prev.state = prev.isSupervisory ? 'SUPERVISORY' : 'AUTO';
        prev.activityText = this.computeActivityText(prev);
      }
    }
    this.manualBotId = deviceId;
    if (deviceId) {
      const target = this.robots.find((r) => r.deviceId === deviceId);
      if (target) {
        target.commandMode = 'manual';
        target.state = 'MANUAL';
        target.activityText = this.computeActivityText(target);
      }
    }
    if (input) {
      this.manualInput = { ...input };
    }
  }

  public updateManualInput(input: BotManualInput): void {
    this.manualInput = { ...input };
  }

  public setBotCommand(
    target: string | 'all' | EstateFieldId,
    mode: BotCommandMode
  ): void {
    // Only one bot at a time can hold manual steering control so commands stay isolated
    if (mode === 'manual' && this.manualBotId && this.manualBotId !== target) {
      const prev = this.robots.find((r) => r.deviceId === this.manualBotId);
      if (prev && prev.commandMode === 'manual') {
        prev.commandMode = 'auto';
        prev.firing = false;
        prev.state = prev.isSupervisory ? 'SUPERVISORY' : 'AUTO';
        prev.activityText = this.computeActivityText(prev);
      }
      this.manualBotId = null;
    }

    let count = 0;
    for (const r of this.robots) {
      const matches =
        target === 'all' || r.deviceId === target || r.fieldId === target;
      if (!matches) continue;
      if (mode === 'manual' && target === 'all') continue;
      r.commandMode = mode;
      if (mode !== 'manual' && this.manualBotId === r.deviceId) {
        this.manualBotId = null;
      }
      if (mode === 'hold') {
        r.firing = false;
        r.state = 'HOLD';
      } else if (mode === 'return') {
        r.firing = false;
        r.state = 'RETURNING';
      } else if (mode === 'patrol') {
        r.firing = false;
        r.state = 'PATROL';
      } else if (mode === 'manual') {
        this.manualBotId = r.deviceId;
        r.state = 'MANUAL';
      } else {
        r.state = r.isSupervisory ? 'SUPERVISORY' : 'AUTO';
      }
      r.activityText = this.computeActivityText(r);
      count++;
    }
    this.txFrames += 1;
    this.lastTeleopCommand = `${mode.toUpperCase()} -> ${target}`;
    this.pushAudit('TELEOP', `Control Room dispatched [${mode.toUpperCase()}] to ${count} rover(s) (${target}).`);
  }

  public setBotTool(target: string | 'all' | EstateFieldId, tool: TreatmentToolType): void {
    for (const r of this.robots) {
      if (target === 'all' || r.deviceId === target || r.fieldId === target) {
        r.tool = tool;
        r.activityText = this.computeActivityText(r);
      }
    }
    this.pushAudit('TELEOP', `Control Room switched attachment tool to ${tool.toUpperCase()} (${target}).`);
  }

  public triggerReplayAttack(): void {
    const victim = this.robots[Math.floor(this.rand() * this.robots.length)];
    this.replayRejections += 1;
    this.pushAudit(
      'REPLAY_REJECTED',
      `Rejected stale packet from ${victim.deviceId} (seq ${Math.max(1, victim.sequence - 4)} <= ${victim.sequence}).`
    );
  }

  public triggerAuthFailure(): void {
    const victim = this.robots[Math.floor(this.rand() * this.robots.length)];
    this.authFailures += 1;
    this.pushAudit(
      'AUTH_FAILED',
      `Dropped spoofed frame claiming ${victim.deviceId}: AES-256-GCM tag verification failed.`
    );
  }

  public triggerBlockedMotionCommand(): void {
    this.blockedCommands += 1;
    this.pushAudit(
      'CMD_BLOCKED',
      'Rejected raw motor drive command over unverified channel: Control Room session required.'
    );
  }

  public sendSupervisoryTeleop(commandLabel: string): void {
    const sup = this.robots[0];
    this.teleopCount += 1;
    this.txFrames += 1;
    const jitter = (this.rand() * 2 - 1) * this.config.jitterMs;
    const interferencePenalty = this.config.interferenceDb * 3.8;
    const meshPenalty = sup.linkMode === 'mesh' ? 28 : 0;
    const rtt = Math.max(
      12,
      Math.round(this.config.latencyMs * 1.35 + jitter + interferencePenalty + meshPenalty)
    );
    this.lastTeleopRttMs = rtt;
    this.lastTeleopCommand = commandLabel;

    if (this.config.gatewayFailed || !sup.online) {
      this.pushAudit('TELEOP', `Teleop [${commandLabel}] to ${sup.deviceId} timed out (no gateway path).`);
    } else {
      sup.headingRad = (sup.headingRad + (this.rand() - 0.5) * 0.9) % (Math.PI * 2);
      const status = rtt <= 150 ? 'WITHIN 150ms TARGET' : 'EXCEEDS 150ms TARGET';
      this.pushAudit('TELEOP', `Teleop [${commandLabel}] -> ${sup.deviceId} ACK in ${rtt} ms (${status}).`);
    }
  }

  private pickNextRoamTarget(r: SimRobotNode, idx: number): void {
    const count = ALL_CULTIVATED_FIELDS.length;
    let nextIdx = Math.floor(this.rand() * count);
    if (nextIdx === r.targetFieldIdx) {
      nextIdx = (nextIdx + 1 + (idx % 3)) % count;
    }
    const targetPlot = ALL_CULTIVATED_FIELDS[nextIdx];
    r.targetFieldIdx = nextIdx;
    r.targetX = targetPlot.centerX + (this.rand() - 0.5) * (targetPlot.plotHalfW * 1.45);
    r.targetZ = targetPlot.centerZ + (this.rand() - 0.5) * (targetPlot.plotHalfD * 1.4);
  }

  public step(dt: number): void {
    const clampedDt = Math.min(0.1, Math.max(0.001, dt));
    this.simTimeS += clampedDt;

    // 1. Advance all 12 robots roaming freely across all 16 crop fields & open farm paths
    for (let idx = 0; idx < this.robots.length; idx++) {
      const r = this.robots[idx];

      // Skip rover-01 movement only when controlled locally by FieldMissionEngine
      if (
        idx === 0 &&
        this.heroSyncActive &&
        r.commandMode === 'auto'
      ) {
        r.fieldId = findNearestEstateField(r.xM, r.zM).id;
        r.batteryPct = Math.max(12, Number((r.batteryPct - clampedDt * 0.012).toFixed(1)));
        r.activityText = this.computeActivityText(r);
        continue;
      }

      if (r.commandMode === 'hold') {
        r.firing = false;
        r.activityText = this.computeActivityText(r);
        continue;
      }

      if (r.commandMode === 'manual' && this.manualBotId === r.deviceId) {
        const turn = (this.manualInput.left ? 1 : 0) - (this.manualInput.right ? 1 : 0);
        r.headingRad += turn * 2.4 * clampedDt;
        const drive = (this.manualInput.forward ? 1 : 0) - (this.manualInput.backward ? 1 : 0);
        const manualSpeed = 1.05;
        r.xM += Math.cos(r.headingRad) * drive * manualSpeed * clampedDt;
        r.zM -= Math.sin(r.headingRad) * drive * manualSpeed * clampedDt;
        r.firing = this.manualInput.fire;
        if (r.firing && this.rand() < clampedDt * 1.4) {
          r.weedsCleared += 1;
        }
        r.xM = Math.max(-(ESTATE_HALF_X - 0.8), Math.min(ESTATE_HALF_X - 0.8, r.xM));
        r.zM = Math.max(-(ESTATE_HALF_Z - 0.8), Math.min(ESTATE_HALF_Z - 0.8, r.zM));
        r.fieldId = findNearestEstateField(r.xM, r.zM).id;
        r.batteryPct = Math.max(12, Number((r.batteryPct - clampedDt * 0.02).toFixed(1)));
        r.activityText = this.computeActivityText(r);
        continue;
      }

      if (r.commandMode === 'return') {
        // Steer back toward spaced docking ring around the central Control Center
        const dockAngle = (idx / 12) * Math.PI * 2;
        const dockRadius = 4.55;
        const dirX = Math.cos(dockAngle) * dockRadius;
        const dirZ = Math.sin(dockAngle) * dockRadius;
        const dx = dirX - r.xM;
        const dz = dirZ - r.zM;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.24) {
          r.headingRad = Math.atan2(-dz, dx);
          r.xM += (dx / dist) * 1.35 * clampedDt;
          r.zM += (dz / dist) * 1.35 * clampedDt;
        } else {
          r.firing = false;
        }
        r.fieldId = findNearestEstateField(r.xM, r.zM).id;
        r.activityText = this.computeActivityText(r);
        continue;
      }

      // Free-roaming state machine: travel across the estate between fields, weave & weed inside fields
      const curTargetPlot = ALL_CULTIVATED_FIELDS[r.targetFieldIdx % ALL_CULTIVATED_FIELDS.length];
      const distToTarget = Math.hypot(r.targetX - r.xM, r.targetZ - r.zM);

      if (r.commandMode === 'patrol') {
        r.roamPhase = 'transit';
        r.firing = false;
        if (distToTarget < 1.35 || this.simTimeS >= r.phaseUntilS) {
          this.pickNextRoamTarget(r, idx);
          r.phaseUntilS = this.simTimeS + 14.0 + this.rand() * 8.0;
        }
      } else if (r.roamPhase === 'transit') {
        r.firing = false;
        if (distToTarget < 1.15 || this.simTimeS >= r.phaseUntilS) {
          r.roamPhase = 'work';
          r.phaseUntilS = this.simTimeS + 5.0 + this.rand() * 4.5;
          r.nextTurnAt = this.simTimeS + 0.4;
        }
      } else {
        // Working inside current crop field for a few seconds before wandering off to another field
        if (this.simTimeS >= r.phaseUntilS) {
          r.roamPhase = 'transit';
          this.pickNextRoamTarget(r, idx);
          r.phaseUntilS = this.simTimeS + 18.0 + this.rand() * 10.0;
        } else if (this.simTimeS >= r.nextTurnAt) {
          const laneZ = curTargetPlot.centerZ + FURROW_Z_LANES[Math.floor(this.rand() * FURROW_Z_LANES.length)];
          r.targetX = curTargetPlot.centerX + (this.rand() - 0.5) * 6.4;
          r.targetZ = laneZ + (this.rand() - 0.5) * 0.45;
          r.nextTurnAt = this.simTimeS + 1.8 + this.rand() * 2.0;
          if (this.rand() < 0.58) {
            r.firing = true;
            r.weedsCleared += 1;
          } else {
            r.firing = false;
          }
        }
      }

      // Steer smoothly toward target waypoint while curving around central Control Center building
      let desiredHeading = Math.atan2(-(r.targetZ - r.zM), r.targetX - r.xM);
      const distHub = Math.hypot(r.xM, r.zM);
      if (distHub < 4.8) {
        const awayFromHub = Math.atan2(-r.zM, r.xM);
        const blend = Math.max(0, (4.8 - distHub) / 2.2);
        const hubDiff = Math.atan2(
          Math.sin(awayFromHub - desiredHeading),
          Math.cos(awayFromHub - desiredHeading)
        );
        desiredHeading += hubDiff * Math.min(1, blend);
      }
      const turnDelta = Math.atan2(
        Math.sin(desiredHeading - r.headingRad),
        Math.cos(desiredHeading - r.headingRad)
      );
      r.headingRad += turnDelta * Math.min(1, clampedDt * 3.4);

      const targetSpeed =
        r.commandMode === 'patrol'
          ? 1.45
          : r.roamPhase === 'transit'
          ? 1.15 + (idx % 3) * 0.14
          : r.firing
          ? 0.28
          : 0.62 + (idx % 2) * 0.1;
      r.speedMps = targetSpeed;

      // Soft repulsion steering so bots curve cleanly past neighboring bots
      for (let j = 0; j < this.robots.length; j++) {
        if (j === idx) continue;
        const other = this.robots[j];
        const dx = r.xM - other.xM;
        const dz = r.zM - other.zM;
        const d = Math.hypot(dx, dz);
        if (d > 0.001 && d < MIN_BOT_SEPARATION_M * 1.6) {
          const awayHeading = Math.atan2(-dz, dx);
          const diff = Math.atan2(
            Math.sin(awayHeading - r.headingRad),
            Math.cos(awayHeading - r.headingRad)
          );
          r.headingRad += diff * Math.min(1, clampedDt * 3.2);
        }
      }

      r.xM += Math.cos(r.headingRad) * r.speedMps * clampedDt;
      r.zM -= Math.sin(r.headingRad) * r.speedMps * clampedDt;

      // Keep bots roaming freely anywhere inside the wide 68m x 58m agricultural estate
      const outerMaxX = ESTATE_HALF_X - 1.2;
      const outerMaxZ = ESTATE_HALF_Z - 1.2;
      if (r.xM < -outerMaxX || r.xM > outerMaxX) {
        r.xM = Math.max(-outerMaxX, Math.min(outerMaxX, r.xM));
        r.headingRad = Math.PI - r.headingRad;
      }
      if (r.zM < -outerMaxZ || r.zM > outerMaxZ) {
        r.zM = Math.max(-outerMaxZ, Math.min(outerMaxZ, r.zM));
        r.headingRad = -r.headingRad;
      }

      r.fieldId = findNearestEstateField(r.xM, r.zM).id;
      r.batteryPct = Math.max(12, Number((r.batteryPct - clampedDt * 0.012).toFixed(1)));
      r.activityText = this.computeActivityText(r);
    }

    // 1b. Enforce hard pairwise bot-to-bot distancing (MIN_BOT_SEPARATION_M) + keep clear of Control Center building
    const ccClearHalfW = CONTROL_CENTER_BOUNDS.halfW + 0.52;
    const ccClearHalfD = CONTROL_CENTER_BOUNDS.halfD + 0.52;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < this.robots.length; i++) {
        const a = this.robots[i];
        const aPinned =
          (i === 0 && this.heroSyncActive && a.commandMode === 'auto') ||
          a.commandMode === 'hold';
        for (let j = i + 1; j < this.robots.length; j++) {
          const b = this.robots[j];
          const bPinned = b.commandMode === 'hold';
          const dx = b.xM - a.xM;
          const dz = b.zM - a.zM;
          const dist = Math.hypot(dx, dz);
          if (dist < MIN_BOT_SEPARATION_M) {
            const nx = dist > 1e-4 ? dx / dist : Math.cos(j * 1.1);
            const nz = dist > 1e-4 ? dz / dist : Math.sin(j * 1.1);
            const overlap = MIN_BOT_SEPARATION_M - dist;
            if (aPinned && !bPinned) {
              b.xM += nx * overlap;
              b.zM += nz * overlap;
            } else if (!aPinned && bPinned) {
              a.xM -= nx * overlap;
              a.zM -= nz * overlap;
            } else if (!aPinned && !bPinned) {
              a.xM -= nx * overlap * 0.5;
              a.zM -= nz * overlap * 0.5;
              b.xM += nx * overlap * 0.5;
              b.zM += nz * overlap * 0.5;
            }
          }
        }

        // Keep robots out of the Control Center walls & interior
        if (Math.abs(a.xM) < ccClearHalfW && Math.abs(a.zM) < ccClearHalfD) {
          const penX = ccClearHalfW - Math.abs(a.xM);
          const penZ = ccClearHalfD - Math.abs(a.zM);
          if (penX < penZ) {
            a.xM = (a.xM >= 0 ? 1 : -1) * ccClearHalfW;
          } else {
            a.zM = (a.zM >= 0 ? 1 : -1) * ccClearHalfD;
          }
        }
      }
    }

    // 2. Evaluate radio propagation to the central Control Center Gateway at (0, 0)
    if (this.simTimeS - this.lastTelemetryS >= 1.0) {
      this.lastTelemetryS = this.simTimeS;
      const effectiveRangeM = Math.max(180, this.config.rangeM - this.config.interferenceDb * 45);

      if (this.config.gatewayFailed) {
        for (const r of this.robots) {
          r.online = false;
          r.linkMode = 'offline';
          r.nextHopId = null;
          r.hopCount = 0;
          r.state = 'LOCAL_FALLBACK';
          r.activityText = this.computeActivityText(r);
          r.ageS = Number((this.simTimeS - r.lastRxTime).toFixed(1));
          this.droppedFrames += 1;
        }
        for (const s of this.sensors) {
          s.online = false;
          s.relayedVia = null;
        }
      } else {
        for (const r of this.robots) {
          const distM = sceneToVirtualDistanceM(r.xM, r.zM, 0, 0);
          const lossDrop = this.rand() < this.config.packetLoss + this.config.interferenceDb * 0.008;
          const rssi = Math.round(-48 - (distM / 2000) * 58 - this.config.interferenceDb * 1.4);
          const snr = Number((16 - (distM / 2000) * 14 - this.config.interferenceDb * 0.6).toFixed(1));
          r.rssiDbm = rssi;
          r.snrDb = snr;

          if (distM <= effectiveRangeM && !lossDrop) {
            r.online = true;
            r.linkMode = 'direct';
            r.nextHopId = null;
            r.hopCount = 1;
            r.sequence += 1;
            r.lastRxTime = this.simTimeS;
            r.ageS = 0;
            r.state =
              r.commandMode === 'hold'
                ? 'HOLD'
                : r.commandMode === 'manual'
                ? 'MANUAL'
                : r.commandMode === 'return'
                ? 'RETURNING'
                : r.commandMode === 'patrol'
                ? 'PATROL'
                : r.isSupervisory
                ? 'SUPERVISORY'
                : r.firing
                ? 'WEEDING'
                : 'AUTO';
            r.activityText = this.computeActivityText(r);
            this.rxFrames += 1;
          } else {
            r.online = false;
            r.linkMode = 'offline';
            r.nextHopId = null;
            r.hopCount = 0;
          }
        }

        if (this.config.meshEnabled) {
          const hopRangeM = effectiveRangeM * 0.85;
          for (let hop = 2; hop <= 3; hop++) {
            for (const r of this.robots) {
              if (r.online) continue;
              let bestRelay: SimRobotNode | null = null;
              let bestDist = Infinity;
              for (const candidate of this.robots) {
                if (!candidate.online || candidate.hopCount >= hop) continue;
                const d = sceneToVirtualDistanceM(r.xM, r.zM, candidate.xM, candidate.zM);
                if (d <= hopRangeM && d < bestDist) {
                  bestDist = d;
                  bestRelay = candidate;
                }
              }
              if (bestRelay && this.rand() >= this.config.packetLoss) {
                r.online = true;
                r.linkMode = 'mesh';
                r.nextHopId = bestRelay.deviceId;
                r.hopCount = bestRelay.hopCount + 1;
                r.sequence += 1;
                r.lastRxTime = this.simTimeS;
                r.ageS = 0;
                r.rssiDbm = Math.round(-54 - (bestDist / 1200) * 40 - this.config.interferenceDb);
                r.snrDb = Number((12 - (bestDist / 1200) * 9 - this.config.interferenceDb * 0.5).toFixed(1));
                r.state =
                  r.commandMode === 'hold'
                    ? 'HOLD'
                    : r.commandMode === 'manual'
                    ? 'MANUAL'
                    : r.commandMode === 'return'
                    ? 'RETURNING'
                    : r.commandMode === 'patrol'
                    ? 'PATROL'
                    : r.isSupervisory
                    ? 'SUPERVISORY'
                    : r.firing
                    ? 'WEEDING'
                    : 'AUTO';
                r.activityText = this.computeActivityText(r);
                this.rxFrames += 1;
                this.meshForwardedFrames += 1;
              }
            }
          }
        }

        for (const r of this.robots) {
          if (!r.online) {
            r.state = 'LOCAL_FALLBACK';
            r.activityText = this.computeActivityText(r);
            r.ageS = Number((this.simTimeS - r.lastRxTime).toFixed(1));
            this.droppedFrames += 1;
          }
        }

        for (const s of this.sensors) {
          s.moisturePct = Number(
            Math.max(15, Math.min(75, s.moisturePct + (this.rand() - 0.5) * 0.25)).toFixed(1)
          );
          const distGw = sceneToVirtualDistanceM(s.xM, s.zM, 0, 0);
          if (distGw <= effectiveRangeM && this.rand() >= this.config.packetLoss) {
            s.online = true;
            s.relayedVia = null;
            s.rssiDbm = Math.round(-52 - (distGw / 2000) * 55 - this.config.interferenceDb);
          } else if (this.config.meshEnabled) {
            let relayRobot: SimRobotNode | null = null;
            let minD = Infinity;
            for (const r of this.robots) {
              if (!r.online) continue;
              const d = sceneToVirtualDistanceM(s.xM, s.zM, r.xM, r.zM);
              if (d <= effectiveRangeM * 0.65 && d < minD) {
                minD = d;
                relayRobot = r;
              }
            }
            if (relayRobot && this.rand() >= this.config.packetLoss) {
              s.online = true;
              s.relayedVia = relayRobot.deviceId;
              s.rssiDbm = Math.round(-60 - (minD / 1200) * 35);
            } else {
              s.online = false;
              s.relayedVia = null;
            }
          } else {
            s.online = false;
            s.relayedVia = null;
          }
        }
      }
    }
  }

  public getSnapshot(): FleetDigitalTwinSnapshot {
    const onlineRobots = this.robots.filter((r) => r.online);
    const directCount = this.robots.filter((r) => r.linkMode === 'direct').length;
    const meshCount = this.robots.filter((r) => r.linkMode === 'mesh').length;
    const offlineCount = this.robots.length - onlineRobots.length;
    const onlineSensors = this.sensors.filter((s) => s.online);

    const avgMoisture =
      this.sensors.reduce((acc, s) => acc + s.moisturePct, 0) / Math.max(1, this.sensors.length);
    const avgTemp =
      this.sensors.reduce((acc, s) => acc + s.soilTempC, 0) / Math.max(1, this.sensors.length);
    const avgHumidity =
      this.sensors.reduce((acc, s) => acc + s.humidityPct, 0) / Math.max(1, this.sensors.length);

    return {
      ok: !this.config.gatewayFailed,
      security:
        'AES-256-GCM + HMAC-SHA256 directional keys · Central Control Room Gateway · 16 Crop Fields',
      configured_devices: this.robots.map((r) => r.deviceId),
      online_devices: onlineRobots.length,
      direct_devices: directCount,
      mesh_devices: meshCount,
      offline_devices: offlineCount,
      rejected_packets: this.replayRejections + this.authFailures + this.blockedCommands,
      replay_rejections: this.replayRejections,
      auth_failures: this.authFailures,
      blocked_commands: this.blockedCommands,
      gateway_failed: this.config.gatewayFailed,
      mesh_enabled: this.config.meshEnabled,
      farm_dimensions: '2.0 × 1.5 km (16 Crop Fields · Free-Roaming Fleet)',
      radio: {
        configured: true,
        connected: !this.config.gatewayFailed,
        transport: this.config.meshEnabled ? 'simulated_lora_mesh' : 'simulated_lora_star',
        latency_ms: this.config.latencyMs,
        jitter_ms: this.config.jitterMs,
        packet_loss: this.config.packetLoss,
        range_m: this.config.rangeM,
        interference_db: this.config.interferenceDb,
        rx_frames: this.rxFrames,
        tx_frames: this.txFrames,
        dropped_frames: this.droppedFrames,
        mesh_forwarded_frames: this.meshForwardedFrames,
      },
      teleop: {
        target_device: this.manualBotId ?? 'rover-01',
        last_rtt_ms: this.lastTeleopRttMs,
        target_limit_ms: 150,
        within_target: this.lastTeleopRttMs <= 150 && !this.config.gatewayFailed && this.robots[0].online,
        last_command: this.lastTeleopCommand,
        command_count: this.teleopCount,
      },
      sensors: {
        total: this.sensors.length,
        online: onlineSensors.length,
        avg_moisture_pct: Number(avgMoisture.toFixed(1)),
        avg_soil_temp_c: Number(avgTemp.toFixed(1)),
        avg_humidity_pct: Number(avgHumidity.toFixed(1)),
        items: this.sensors,
      },
      nodes: this.robots.map((r) => {
        // Map estate world coordinates -> D3 canvas cm (0..240, 0..160)
        const xCm = Math.round(((r.xM + ESTATE_HALF_X) / (ESTATE_HALF_X * 2)) * 240);
        const yCm = Math.round(((r.zM + ESTATE_HALF_Z) / (ESTATE_HALF_Z * 2)) * 160);
        const headingDeg = Math.round(((r.headingRad * 180) / Math.PI + 360) % 360);

        const boundaryExceeded = Math.abs(r.xM) >= ESTATE_HALF_X - 1.15 || Math.abs(r.zM) >= ESTATE_HALF_Z - 1.15;
        const zoneSensors = this.sensors.filter((s) => s.fieldId === r.fieldId);
        const sensorCritical = zoneSensors.some((s) => s.moisturePct < 16 || s.soilTempC > 40 || !s.online);
        const alertRed = boundaryExceeded || sensorCritical || r.batteryPct < 22 || !r.watchdogOk;

        return {
          device_id: r.deviceId,
          field_id: r.fieldId,
          sequence: r.sequence,
          online: r.online,
          age_s: r.ageS,
          link_mode: r.linkMode,
          next_hop: r.nextHopId,
          hop_count: r.hopCount,
          is_supervisory: r.isSupervisory,
          command_mode: r.commandMode,
          tool: r.tool,
          firing: r.firing,
          weeds_cleared: r.weedsCleared,
          activity: r.activityText,
          boundary_exceeded: boundaryExceeded,
          sensor_critical: sensorCritical,
          alert_red: alertRed,
          payload: {
            state: r.state,
            mission_active: r.commandMode !== 'hold',
            estop_ok: r.estopOk,
            watchdog_ok: r.watchdogOk,
            battery_pct: Math.round(r.batteryPct),
            rssi_dbm: r.rssiDbm,
            snr_db: r.snrDb,
            pose_measured: {
              x_cm: xCm,
              y_cm: yCm,
              heading_deg: headingDeg,
            },
            world_pose: {
              x_m: r.xM,
              z_m: r.zM,
              heading_rad: r.headingRad,
            },
            farm_coords_m: sceneToFarmCoords(r.xM, r.zM),
          },
        };
      }),
      audit_log: this.auditLog,
    };
  }
}
