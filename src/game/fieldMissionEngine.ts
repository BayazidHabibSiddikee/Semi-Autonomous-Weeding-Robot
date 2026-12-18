import { FIELD_ROW_Z } from './environmentBuilder';
import {
  EffectiveEnvironmentPhysics,
  computeEffectiveEnvironment,
  evaluateCropSuitability,
} from './farmCareerCatalog';
import { CROP_FIELD_BY_ID } from './fieldTypesCatalog';
import {
  computeLaserOpticalMetrics,
  DEFAULT_LASER_CALIBRATION,
  LaserCalibrationConfig,
  LaserOpticalMetrics,
  sanitizeLaserCalibration,
} from './laserCalibration';
import {
  DEFAULT_WEATHER_OVERLAY_CONFIG,
  WEATHER_DISASTER_SPECS,
  WeatherDisasterId,
  WeatherOverlayConfig,
  computeWeatherPathfindingImpact,
  computeWeatherSoilTraction,
} from './weatherPhysics';
import {
  ControlMode,
  CropFieldId,
  FieldObstacle3D,
  FieldObstacleKind,
  FieldPlant3D,
  FieldRoverState,
  FieldWeed3D,
  GameHudSnapshot,
  GamePhase,
  ObstaclePolicy,
  PartId,
  PathPatternMode,
  PathPoint2D,
  TreatmentToolType,
} from './types';

export interface CameraViewEntity {
  id: number;
  kind: 'crop' | 'weed' | 'obstacle';
  label: string;
  confidence: number;
  worldX: number;
  worldY: number;
  worldZ: number;
  localX: number;
  localZ: number;
  distanceM: number;
  targeted: boolean;
  eliminated?: boolean;
}

export interface RowDensityMetric {
  rowLabel: string;
  remainingPerM2: number;
  clearedPerM2: number;
  totalWeeds: number;
  eliminatedWeeds: number;
}

export interface FieldAnalyticsSnapshot {
  fieldType: CropFieldId;
  plotAreaM2: number;
  totalWeeds: number;
  eliminatedWeeds: number;
  remainingWeeds: number;
  totalDensityPerM2: number;
  remainingDensityPerM2: number;
  clearedDensityPerM2: number;
  cropsSafePct: number;
  rowMetrics: RowDensityMetric[];
  speciesCounts: { species: string; remaining: number; cleared: number }[];
}

export interface PathVisualizationData {
  nominalPath: PathPoint2D[];
  activeDetourPath: PathPoint2D[];
  drivenTrail: PathPoint2D[];
  isRerouting: boolean;
}

function createRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normalizeAngleRad(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

export interface ManualInputState {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  fire: boolean;
}

export interface MissionStepEvents {
  arcIgnite?: boolean;
  weedEliminated?: { x: number; z: number; tool: TreatmentToolType };
  treatmentTick?: { x: number; z: number; tool: TreatmentToolType };
  obstacleTriggered?: boolean;
  obstacleCollision?: {
    obstacleId: number;
    kind: FieldObstacleKind;
    label: string;
    distanceMm: number;
    mode: ControlMode;
    x: number;
    z: number;
  };
  pathReplanned?: { reason: string };
  cropHit?: boolean;
  missionComplete?: boolean;
  disasterHazardSpawned?: {
    kind: FieldObstacleKind;
    disasterId: WeatherDisasterId;
    label: string;
  };
  disasterCleared?: {
    disasterId: WeatherDisasterId;
  };
  lowBatteryAlert?: {
    batteryPct: number;
    speedCmS: number;
    powerW: number;
  };
}

const WHEEL_RADIUS_M = 0.035;
const WHEEL_TRACK_M = 0.174;
const TICKS_PER_REV = 17280;
const ROW_START_X = -1.36;
const ROW_END_X = 1.32;

type TurnStage = 'ROTATE_1' | 'CROSS_GAP' | 'ROTATE_2';

function getRowOrderForPattern(pattern: PathPatternMode): number[] {
  if (pattern === 'skip_row') return [0, 2, 1, 3];
  if (pattern === 'perimeter') return [0, 3];
  return [0, 1, 2, 3];
}

export class FieldMissionEngine {
  x = ROW_START_X;
  z = FIELD_ROW_Z[0];
  headingRad = 0;

  linearVelMps = 0;
  angularVelRadS = 0;
  leftWheelAngle = 0;
  rightWheelAngle = 0;
  leftEncoderTicks = 0;
  rightEncoderTicks = 0;

  state: FieldRoverState = 'IDLE';
  fieldType: CropFieldId = 'tomato';
  controlMode: ControlMode = 'auto';
  obstaclePolicy: ObstaclePolicy = 'hold';
  pathPattern: PathPatternMode = 'serpentine';
  running = false;

  rowSequence: number[] = [0, 1, 2, 3];
  sequenceIdx = 0;
  currentRow = 0;
  turnStage: TurnStage = 'ROTATE_1';
  turnTargetHeading = 0;
  turnTargetZ = FIELD_ROW_Z[0];

  crops: FieldPlant3D[] = [];
  weeds: FieldWeed3D[] = [];
  obstacles: FieldObstacle3D[] = [];

  // Dynamic path planning, collision simulation & trail state
  nominalPath: PathPoint2D[] = [];
  activeDetourPath: PathPoint2D[] = [];
  detourWaypoints: PathPoint2D[] = [];
  detourWaypointIdx = 0;
  drivenTrail: PathPoint2D[] = [];
  replanCount = 0;
  collisionCount = 0;
  collisionHalted = false;
  lastCollisionLabel: string | null = null;
  inMudPatch = false;
  soilMoisturePct = 32;
  soilCompactionPct = 45;
  weatherConfig: WeatherOverlayConfig = { ...DEFAULT_WEATHER_OVERLAY_CONFIG };
  biomeProfile: EffectiveEnvironmentPhysics = computeEffectiveEnvironment(
    'temperate',
    'spring',
    'normal'
  );
  laserCalibration: LaserCalibrationConfig = { ...DEFAULT_LASER_CALIBRATION };
  laserMetrics: LaserOpticalMetrics = computeLaserOpticalMetrics(DEFAULT_LASER_CALIBRATION);
  pathDecision = 'Following nominal Boustrophedon row plan';

  activeWeedId: number | null = null;
  activeWeedLocal: { x: number; z: number } | null = null;
  stateTimer = 0;
  tofDistanceMm = 1800;
  nozzleTempC = 32;
  piTempC = 54;
  cornerStatus = 'CLEAR_CORRIDOR';
  distanceTravelledM = 0;
  missionTimeS = 0;
  score = 0;
  statusNote = 'Ready on Row 1 headland. Click Start Mission or switch to Manual Drive.';
  batteryPct = 100;
  batteryPowerW = 8.4;
  batteryDrainPerMin = 0.6;
  batteryCharging = false;
  lowBatteryAlerted = false;

  private seed = 42;
  private nextObstacleId = 10;
  private toolFiring = false;
  private sparkPhase = false;
  private particleCooldown = 0;
  private lastTrailX = ROW_START_X;
  private lastTrailZ = FIELD_ROW_Z[0];
  private bypassedObstacleIds = new Set<number>();
  private disasterObstacleIds = new Set<number>();
  private latchedCollisionObsId: number | null = null;
  disasterElapsedS = 0;
  disasterDurationS = 0;
  private disasterHazardTimerS = 0;
  disasterAvoidanceCount = 0;
  tractionLossEvents = 0;
  private lastTractionEventS = -10;

  constructor(seed = 42) {
    this.resetField(seed);
  }

  private rebuildNominalPath() {
    this.rowSequence = getRowOrderForPattern(this.pathPattern);
    const pts: PathPoint2D[] = [];
    this.rowSequence.forEach((rowIdx, seqIdx) => {
      const rz = FIELD_ROW_Z[rowIdx];
      const goingEast = seqIdx % 2 === 0;
      const startX = goingEast ? ROW_START_X : ROW_END_X;
      const endX = goingEast ? ROW_END_X : ROW_START_X;
      pts.push({ x: startX, z: rz });
      pts.push({ x: endX, z: rz });
    });
    this.nominalPath = pts;
  }

  private recordTrailPoint() {
    if (Math.hypot(this.x - this.lastTrailX, this.z - this.lastTrailZ) >= 0.055) {
      this.drivenTrail.push({ x: this.x, z: this.z });
      if (this.drivenTrail.length > 420) {
        this.drivenTrail.shift();
      }
      this.lastTrailX = this.x;
      this.lastTrailZ = this.z;
    }
  }

  resetField(seed = this.seed) {
    this.seed = seed;
    const rng = createRng(seed);

    this.rebuildNominalPath();
    this.sequenceIdx = 0;
    this.currentRow = this.rowSequence[0];
    this.x = ROW_START_X;
    this.z = FIELD_ROW_Z[this.currentRow];
    this.headingRad = 0;
    this.linearVelMps = 0;
    this.angularVelRadS = 0;
    this.leftEncoderTicks = 0;
    this.rightEncoderTicks = 0;
    this.turnStage = 'ROTATE_1';
    this.state = 'IDLE';
    this.running = false;
    this.activeWeedId = null;
    this.activeWeedLocal = null;
    this.activeDetourPath = [];
    this.detourWaypoints = [];
    this.detourWaypointIdx = 0;
    this.drivenTrail = [{ x: this.x, z: this.z }];
    this.lastTrailX = this.x;
    this.lastTrailZ = this.z;
    this.replanCount = 0;
    this.collisionCount = 0;
    this.collisionHalted = false;
    this.lastCollisionLabel = null;
    this.latchedCollisionObsId = null;
    this.inMudPatch = false;
    this.bypassedObstacleIds.clear();
    this.disasterObstacleIds.clear();
    this.disasterElapsedS = 0;
    this.disasterDurationS = 0;
    this.disasterHazardTimerS = 0;
    this.disasterAvoidanceCount = 0;
    this.tractionLossEvents = 0;
    this.lastTractionEventS = -10;
    this.pathDecision = `Nominal ${this.pathPattern.replace('_', '-')} route ready`;
    this.stateTimer = 0;
    this.tofDistanceMm = 1850;
    this.nozzleTempC = 32;
    this.piTempC = 54;
    this.cornerStatus = 'CLEAR_CORRIDOR';
    this.distanceTravelledM = 0;
    this.missionTimeS = 0;
    this.score = 0;
    this.toolFiring = false;
    this.sparkPhase = false;
    this.batteryPct = 100;
    this.batteryPowerW = 8.4;
    this.batteryDrainPerMin = 0.6;
    this.batteryCharging = false;
    this.lowBatteryAlerted = false;

    const fieldSpec = CROP_FIELD_BY_ID[this.fieldType];

    // Spawn realistic agricultural field hazards across the rows (no stones in the road)
    const crateX = 0.24 + (rng() - 0.5) * 0.42;
    const mudX = -0.1 + (rng() - 0.5) * 0.45;
    this.obstacles = [
      {
        id: 2,
        kind: 'crate',
        active: true,
        x: crateX,
        z: FIELD_ROW_Z[1],
        radius: 0.115,
      },
      {
        id: 3,
        kind: 'mud',
        active: true,
        x: mudX,
        z: FIELD_ROW_Z[2],
        radius: 0.2,
      },
    ];
    this.nextObstacleId = 10;

    this.statusNote = `Ready on Row 1 (${fieldSpec.name}, 4 compact rows · 34 surrounding Bangladesh fields). Click Start Mission or drive freely.`;

    this.crops = [];
    let cropId = 1;
    FIELD_ROW_Z.forEach((rz, rowIndex) => {
      for (let cx = -1.16; cx <= 1.18; cx += 0.34) {
        const px = cx + (rng() - 0.5) * 0.035;
        const pz = rz + (rng() - 0.5) * 0.012;
        const blockedBySolid = this.obstacles.some(
          (o) => o.active && o.kind !== 'mud' && Math.hypot(o.x - px, o.z - pz) < 0.22
        );
        if (blockedBySolid) continue;
        this.crops.push({
          id: cropId++,
          x: px,
          z: pz,
          rowIndex,
          radius: 0.036,
          damaged: false,
        });
      }
    });

    this.weeds = [];
    let weedId = 1;
    const weedPool = fieldSpec.dominantWeeds;
    const densityBoost = [0, 1, -1, 1, 0, 2, -1, 1][fieldSpec.index - 1] ?? 0;
    FIELD_ROW_Z.forEach((rz, rowIndex) => {
      const weedsPerRow = Math.max(3, 4 + (rowIndex % 2) + (rowIndex % 2 === 0 ? densityBoost : 0));
      for (let i = 0; i < weedsPerRow; i++) {
        for (let attempt = 0; attempt < 30; attempt++) {
          const wx = -1.12 + ((i + 0.5 + (rng() - 0.5) * 0.6) / weedsPerRow) * 2.24;
          const lateralSign = rng() > 0.5 ? 1 : -1;
          const wz = rz + lateralSign * (0.045 + rng() * 0.08);
          const nearCrop = this.crops.some((c) => Math.hypot(c.x - wx, c.z - wz) < 0.08);
          const nearWeed = this.weeds.some((w) => Math.hypot(w.x - wx, w.z - wz) < 0.18);
          const nearSolidObs = this.obstacles.some(
            (o) => o.active && o.kind !== 'mud' && Math.hypot(o.x - wx, o.z - wz) < 0.24
          );
          if (!nearCrop && !nearWeed && !nearSolidObs) {
            const weedClass = weedPool[(weedId - 1) % weedPool.length];
            this.weeds.push({
              id: weedId++,
              x: wx,
              z: wz,
              rowIndex,
              radius: 0.032,
              weedClass,
              eliminated: false,
              treatProgress: 0,
            });
            break;
          }
        }
      }
    });
  }

  setFieldType(nextFieldType: CropFieldId) {
    this.fieldType = nextFieldType;
    const seedOffset = CROP_FIELD_BY_ID[nextFieldType].index * 17;
    this.resetField(42 + seedOffset);
  }

  setObstaclePolicy(policy: ObstaclePolicy) {
    this.obstaclePolicy = policy;
    if (policy === 'reroute') {
      this.pathDecision = 'Dynamic obstacle bypass planner armed';
      if (this.state === 'OBSTACLE_HOLD') {
        // Immediately replan around whichever obstacle caused the hold
        const blocking = this.findNearestBlockingObstacle(0.85, true);
        if (blocking) {
          this.collisionHalted = false;
          this.latchedCollisionObsId = null;
          this.planBypassAroundObstacle(blocking);
        }
      }
    } else {
      this.pathDecision = 'Collision Halt policy active (stops & logs Path Blocked on contact)';
    }
  }

  setPathPattern(pattern: PathPatternMode) {
    this.pathPattern = pattern;
    this.rebuildNominalPath();
    this.sequenceIdx = 0;
    this.currentRow = this.rowSequence[0];
    this.activeDetourPath = [];
    this.detourWaypoints = [];
    this.detourWaypointIdx = 0;
    this.pathDecision = `Switched path plan to ${pattern.replace('_', '-')} (${this.rowSequence
      .map((r) => `R${r + 1}`)
      .join(' → ')})`;
    this.statusNote = this.pathDecision;
  }

  setSoilProperties(moisturePct: number, compactionPct: number) {
    this.soilMoisturePct = Math.max(0, Math.min(100, moisturePct));
    this.soilCompactionPct = Math.max(0, Math.min(100, compactionPct));
    const traction = computeWeatherSoilTraction(
      this.weatherConfig,
      this.soilMoisturePct,
      this.soilCompactionPct
    );
    this.statusNote = `Soil profile updated — moisture ${Math.round(this.soilMoisturePct)}%, compaction ${Math.round(this.soilCompactionPct)}%, wheel grip ${traction.soilTractionPct}%.`;
  }

  setWeatherConfig(cfg: WeatherOverlayConfig) {
    const prevId = this.weatherConfig.disasterId ?? 'none';
    const nextId = cfg.enabled ? cfg.disasterId ?? 'none' : 'none';
    this.weatherConfig = { ...cfg };
    if (nextId !== 'none' && prevId !== nextId) {
      this.disasterElapsedS = 0;
      this.disasterDurationS = 50;
      this.disasterHazardTimerS = 2.0;
    } else if (nextId === 'none') {
      this.disasterElapsedS = 0;
      this.disasterDurationS = 0;
      this.disasterHazardTimerS = 0;
    }
  }

  triggerWeatherDisaster(
    disasterId: WeatherDisasterId,
    durationS = 50
  ): WeatherOverlayConfig {
    if (disasterId === 'none') {
      return this.clearWeatherDisaster();
    }
    const spec = WEATHER_DISASTER_SPECS[disasterId];
    this.weatherConfig = { ...spec.config };
    this.soilMoisturePct = spec.suggestedMoisturePct;
    this.soilCompactionPct = spec.suggestedCompactionPct;
    this.disasterElapsedS = 0;
    this.disasterDurationS = Math.max(10, durationS);
    this.disasterHazardTimerS = 0;

    // Immediately inject a storm hazard ahead along the active row to test traction & avoidance
    const spawnedPrimary = this.spawnDisasterHazardAhead(spec.defaultHazardKind);
    if (!spawnedPrimary || spec.secondaryHazardKind !== spec.defaultHazardKind) {
      this.spawnDisasterHazardFurther(spec.secondaryHazardKind);
    }

    const impact = computeWeatherPathfindingImpact(
      this.weatherConfig,
      this.soilMoisturePct,
      this.soilCompactionPct
    );
    this.pathDecision = `[${spec.shortLabel}] Storm active (${impact.soilTractionPct}% grip, ${Math.round(
      impact.lidarRangeFactor * 100
    )}% LiDAR)`;
    this.statusNote = `${spec.name} active — ${spec.hazardDescription} Grip ${impact.soilTractionPct}%, Slip ${impact.wheelSlipPct}%.`;
    return { ...this.weatherConfig };
  }

  clearWeatherDisaster(): WeatherOverlayConfig {
    this.weatherConfig = {
      ...DEFAULT_WEATHER_OVERLAY_CONFIG,
      enabled: true,
      windSpeedKmh: 8,
      rainIntensityPct: 0,
      dustStormPct: 0,
      disasterId: 'none',
      disasterSeverityPct: 0,
    };
    this.soilMoisturePct = 32;
    this.soilCompactionPct = 45;
    this.disasterElapsedS = 0;
    this.disasterDurationS = 0;
    this.disasterHazardTimerS = 0;

    // Clear dynamically injected storm obstacles while keeping baseline field obstacles intact
    if (this.disasterObstacleIds.size > 0) {
      this.obstacles = this.obstacles.filter((o) => !this.disasterObstacleIds.has(o.id));
      this.disasterObstacleIds.clear();
      this.inMudPatch = this.checkMudPatch();
      if (this.state === 'OBSTACLE_HOLD') {
        this.collisionHalted = false;
        this.latchedCollisionObsId = null;
        this.state = this.running ? 'NAVIGATING_ROW' : 'IDLE';
      }
    }

    this.pathDecision = 'Storm cleared — nominal traction & LiDAR horizon restored';
    this.statusNote = 'Weather disaster cleared — optimal soil grip and 100% LiDAR reach restored.';
    return { ...this.weatherConfig };
  }

  private spawnDisasterHazardAhead(kind: FieldObstacleKind): boolean {
    const dirX = Math.cos(this.headingRad);
    const dirZ = -Math.sin(this.headingRad);
    const offsets = [0.64, 0.86, 0.52];
    for (const dist of offsets) {
      const ox = Math.max(-1.42, Math.min(1.42, this.x + dirX * dist));
      const oz = Math.max(-1.12, Math.min(1.12, this.z + dirZ * dist));
      const radius = kind === 'mud' ? 0.2 : kind === 'rock' ? 0.105 : 0.115;
      const overlaps = this.obstacles.some(
        (o) => o.active && Math.hypot(o.x - ox, o.z - oz) < o.radius + radius + 0.08
      );
      if (!overlaps) {
        const id = this.nextObstacleId++;
        this.obstacles.push({ id, kind, active: true, x: ox, z: oz, radius });
        this.disasterObstacleIds.add(id);
        if (this.obstacles.length > 14) {
          const removed = this.obstacles.shift();
          if (removed) this.disasterObstacleIds.delete(removed.id);
        }
        return true;
      }
    }
    return false;
  }

  private spawnDisasterHazardFurther(kind: FieldObstacleKind): boolean {
    const nextRowIdx = this.rowSequence[Math.min(this.rowSequence.length - 1, this.sequenceIdx + 1)];
    const targetZ = FIELD_ROW_Z[nextRowIdx] ?? FIELD_ROW_Z[this.currentRow];
    const candidatesX = [0.35, -0.35, 0.72, -0.72];
    const radius = kind === 'mud' ? 0.2 : kind === 'rock' ? 0.105 : 0.115;
    for (const ox of candidatesX) {
      const overlaps = this.obstacles.some(
        (o) => o.active && Math.hypot(o.x - ox, o.z - targetZ) < o.radius + radius + 0.12
      );
      if (!overlaps) {
        const id = this.nextObstacleId++;
        this.obstacles.push({ id, kind, active: true, x: ox, z: targetZ, radius });
        this.disasterObstacleIds.add(id);
        return true;
      }
    }
    return false;
  }

  setBiomeEnvironment(profile: EffectiveEnvironmentPhysics) {
    this.biomeProfile = profile;
  }

  private getEffectiveSoilTraction() {
    const weatherTraction = computeWeatherSoilTraction(
      this.weatherConfig,
      this.soilMoisturePct,
      this.soilCompactionPct
    );
    const combinedMult = Number(
      Math.max(
        0.38,
        Math.min(1.0, weatherTraction.tractionMultiplier * this.biomeProfile.tractionMultiplier)
      ).toFixed(2)
    );
    const soilTractionPct = Math.round(combinedMult * 100);
    const rollingDragFactor = Number(
      Math.max(
        1.0,
        Math.min(1.85, weatherTraction.rollingDragFactor * this.biomeProfile.torqueDemandMultiplier)
      ).toFixed(2)
    );
    const slipRiskLabel =
      soilTractionPct >= 84
        ? 'Optimal Grip'
        : soilTractionPct >= 70
        ? 'Moderate Slip'
        : soilTractionPct >= 54
        ? this.biomeProfile.slopeDeg >= 12
          ? 'Steep Scree Slip'
          : 'Slick Mud / Sand'
        : 'Extreme Traction Loss';
    return {
      ...weatherTraction,
      soilTractionPct,
      tractionMultiplier: combinedMult,
      rollingDragFactor,
      slipRiskLabel,
    };
  }

  private getCrosswindYawRateRadS(headingRad: number, tractionMultiplier: number): number {
    if (!this.weatherConfig.enabled || this.weatherConfig.windSpeedKmh <= 1) return 0;
    const impact = computeWeatherPathfindingImpact(
      this.weatherConfig,
      this.soilMoisturePct,
      this.soilCompactionPct
    );
    const gustPulse =
      impact.disasterId !== 'none'
        ? 0.85 + 0.3 * Math.sin(this.disasterElapsedS * 1.45)
        : 1.0;
    const windHeadingRad = ((90 - this.weatherConfig.windDirectionDeg) * Math.PI) / 180;
    const crosswindSin = Math.sin(windHeadingRad - headingRad);
    const slipScale = 1 + (1 - tractionMultiplier) * 0.95;
    return crosswindSin * ((impact.windDriftDegPerSec * Math.PI) / 180) * 0.44 * slipScale * gustPulse;
  }

  addObstacleAt(kind: FieldObstacleKind, x: number, z: number): boolean {
    if (x < -1.62 || x > 1.62 || z < -1.28 || z > 1.28) return false;
    const radius = kind === 'mud' ? 0.2 : kind === 'rock' ? 0.105 : 0.115;
    if (this.obstacles.some((o) => o.active && Math.hypot(o.x - x, o.z - z) < o.radius + radius + 0.06)) {
      this.statusNote = 'Placement rejected — another hazard occupies this location.';
      return false;
    }
    this.obstacles.push({ id: this.nextObstacleId++, kind, active: true, x, z, radius });
    if (this.obstacles.length > 12) this.obstacles.shift();
    this.statusNote = `Placed ${kind} at field coordinate (${x.toFixed(2)}, ${z.toFixed(2)}).`;
    return true;
  }

  dropObstacleAhead(kind: FieldObstacleKind = 'crate') {
    const dirX = Math.cos(this.headingRad);
    const dirZ = -Math.sin(this.headingRad);
    const dist = kind === 'mud' ? 0.56 : 0.64;
    const ox = Math.max(-1.55, Math.min(1.55, this.x + dirX * dist));
    const oz = Math.max(-1.22, Math.min(1.22, this.z + dirZ * dist));
    this.addObstacleAt(kind, ox, oz);

    const label =
      kind === 'mud' ? 'wet mud patch' : kind === 'rock' ? 'field boulder' : 'wooden harvest crate';
    this.statusNote =
      kind === 'mud'
        ? `Added ${label} ahead — watch traction drop & IMU heading compensation.`
        : `Dropped ${label} ahead — MaixSense ToF will ${
            this.obstaclePolicy === 'reroute' ? 'replan a live bypass path' : 'halt safely'
          }.`;
  }

  clearObstacles() {
    this.obstacles = [];
    this.activeDetourPath = [];
    this.detourWaypoints = [];
    this.detourWaypointIdx = 0;
    this.inMudPatch = false;
    this.collisionHalted = false;
    this.lastCollisionLabel = null;
    this.latchedCollisionObsId = null;
    this.bypassedObstacleIds.clear();
    if (this.state === 'OBSTACLE_HOLD' || this.state === 'REROUTING') {
      this.state = 'NAVIGATING_ROW';
    }
    this.pathDecision = 'All field hazards cleared — returning to nominal row centerline';
    this.statusNote = 'Field obstacles cleared — VL53L0X + MaixSense ToF corridor clear.';
  }

  // Backward-compatible toggle helper
  toggleObstacleAhead() {
    const solidAhead = this.findNearestBlockingObstacle(0.95);
    if (solidAhead) {
      this.obstacles = this.obstacles.filter((o) => o.id !== solidAhead.id);
      this.statusNote = 'Cleared obstacle ahead — path clear.';
      return;
    }
    this.dropObstacleAhead('crate');
  }

  triggerEstop() {
    this.state = 'ESTOP';
    this.running = false;
    this.linearVelMps = 0;
    this.angularVelRadS = 0;
    this.toolFiring = false;
    this.sparkPhase = false;
    this.statusNote = 'GPIO 13 E-Stop latched (0 PWM, valve closed). Click Recover to enter PAUSED.';
  }

  setLaserCalibration(cfg: LaserCalibrationConfig) {
    this.laserCalibration = sanitizeLaserCalibration(cfg);
    this.laserMetrics = computeLaserOpticalMetrics(this.laserCalibration);
  }

  recoverFromEstop() {
    if (this.state === 'ESTOP') {
      this.state = 'PAUSED';
      this.statusNote = 'Safety latch cleared into PAUSED. Press Start to resume.';
    }
  }

  startOrPause() {
    if (this.state === 'ESTOP') return;
    if (this.state === 'DONE') {
      this.resetField(this.seed + 1);
      this.running = true;
      this.state = 'NAVIGATING_ROW';
      this.statusNote = 'Executing fresh autonomous field mission with dynamic rerouting.';
      return;
    }
    if (this.running) {
      this.running = false;
      this.state = 'PAUSED';
      this.linearVelMps = 0;
      this.angularVelRadS = 0;
      this.toolFiring = false;
      this.sparkPhase = false;
      this.statusNote = 'Mission paused with checkpoint saved.';
    } else {
      if (this.state === 'IDLE' && (Math.abs(this.x) > 2.2 || Math.abs(this.z) > 1.8)) {
        this.resetField(this.seed);
      }
      this.running = true;
      if (this.state === 'IDLE' || this.state === 'PAUSED') {
        this.state = this.detourWaypoints.length > 0 ? 'REROUTING' : 'NAVIGATING_ROW';
      }
      this.statusNote = 'Autonomous closed-loop row tracking & obstacle bypass active.';
    }
  }

  private worldToRoverLocal(wx: number, wz: number): { x: number; z: number } {
    const dx = wx - this.x;
    const dz = wz - this.z;
    const c = Math.cos(this.headingRad);
    const s = Math.sin(this.headingRad);
    return {
      x: dx * c - dz * s,
      z: dx * s + dz * c,
    };
  }

  private formatObstacleLabel(kind: FieldObstacleKind): string {
    if (kind === 'rock') return 'field boulder';
    if (kind === 'crate') return 'harvest crate';
    return 'wet mud patch';
  }

  private findNearestBlockingObstacle(
    maxRangeM = 0.65,
    includeBypassed = false
  ): FieldObstacle3D | null {
    let best: FieldObstacle3D | null = null;
    let bestDist = Infinity;
    for (const obs of this.obstacles) {
      if (!obs.active || obs.kind === 'mud') continue;
      if (!includeBypassed && this.bypassedObstacleIds.has(obs.id)) continue;
      const loc = this.worldToRoverLocal(obs.x, obs.z);
      if (loc.x > 0.04 && loc.x <= maxRangeM && Math.abs(loc.z) < 0.23) {
        if (loc.x < bestDist) {
          bestDist = loc.x;
          best = obs;
        }
      }
    }
    return best;
  }

  /**
   * Swept 2D bumper/chassis collision test against solid field obstacles (rocks & crates).
   * The rover's movement during one simulation step is treated as a segment, not just
   * an endpoint. This prevents fast movement from tunnelling through small stones.
   * Backing away from an existing overlap remains possible so an operator can recover.
   */
  private detectSolidObstacleCollision(nextX: number, nextZ: number): FieldObstacle3D | null {
    const roverCollisionRadius = 0.165;
    const moveX = nextX - this.x;
    const moveZ = nextZ - this.z;
    const moveLengthSq = moveX * moveX + moveZ * moveZ;

    for (const obs of this.obstacles) {
      if (!obs.active || obs.kind === 'mud') continue;

      const clearance = roverCollisionRadius + obs.radius;
      const fromX = this.x - obs.x;
      const fromZ = this.z - obs.z;
      const toX = nextX - obs.x;
      const toZ = nextZ - obs.z;
      const startDistance = Math.hypot(fromX, fromZ);
      const endDistance = Math.hypot(toX, toZ);

      if (moveLengthSq < 1e-10) continue;

      // Closest point on the complete movement segment to the obstacle centre.
      const projection = Math.max(
        0,
        Math.min(1, -((fromX * moveX) + (fromZ * moveZ)) / moveLengthSq)
      );
      const closestX = fromX + moveX * projection;
      const closestZ = fromZ + moveZ * projection;
      const closestDistanceSq = closestX * closestX + closestZ * closestZ;

      // If already touching/overlapping, allow only a monotonic move away from the obstacle.
      // This also prevents a recovery movement from tunnelling through the obstacle centre.
      if (startDistance <= clearance + 0.001) {
        const movingOutward = endDistance > startDistance + 0.001;
        const segmentInitiallyMovesAway = closestDistanceSq >= startDistance * startDistance - 1e-6;
        if (!movingOutward || !segmentInitiallyMovesAway) return obs;
        continue;
      }

      // Include a tiny numerical tolerance so exact tangencies are resolved consistently.
      if (closestDistanceSq <= (clearance + 0.001) * (clearance + 0.001)) {
        return obs;
      }
    }
    return null;
  }

  private measureTofDistanceMm(): number {
    const impact = computeWeatherPathfindingImpact(
      this.weatherConfig,
      this.soilMoisturePct,
      this.soilCompactionPct
    );
    const maxRangeMm = Math.max(720, Math.round(1850 * impact.lidarRangeFactor));
    let minMm = maxRangeMm;
    for (const obs of this.obstacles) {
      if (!obs.active || obs.kind === 'mud') continue;
      const loc = this.worldToRoverLocal(obs.x, obs.z);
      if (loc.x > 0.06 && Math.abs(loc.z) < 0.23) {
        const mm = Math.max(40, Math.round((loc.x - 0.14 - obs.radius) * 1000));
        if (mm < minMm) minMm = mm;
      }
    }
    return minMm;
  }

  private planBypassAroundObstacle(obs: FieldObstacle3D): string {
    const goingEast = this.sequenceIdx % 2 === 0;
    const dirX = goingEast ? 1 : -1;
    const rowZ = FIELD_ROW_Z[this.currentRow];

    // Pick the safer lateral furrow side (staying well inside 4-row plot Z bounds [-1.18, 1.18])
    const canGoPlus = rowZ + 0.26 <= 1.15;
    const canGoMinus = rowZ - 0.26 >= -1.15;
    let sideSign = 1;
    if (canGoPlus && canGoMinus) {
      sideSign = rowZ >= 0 ? -1 : 1;
    } else if (!canGoPlus) {
      sideSign = -1;
    } else {
      sideSign = 1;
    }

    const offsetZ = sideSign * 0.26;
    const clampX = (v: number) => Math.max(ROW_START_X + 0.04, Math.min(ROW_END_X - 0.04, v));
    const clampZ = (v: number) => Math.max(-1.2, Math.min(1.2, v));

    const pts: PathPoint2D[] = [
      { x: this.x, z: this.z },
      { x: clampX(obs.x - dirX * 0.28), z: clampZ(rowZ + offsetZ * 0.62) },
      { x: clampX(obs.x - dirX * 0.08), z: clampZ(rowZ + offsetZ) },
      { x: clampX(obs.x + dirX * 0.22), z: clampZ(rowZ + offsetZ) },
      { x: clampX(obs.x + dirX * 0.42), z: clampZ(rowZ + offsetZ * 0.45) },
      { x: clampX(obs.x + dirX * 0.58), z: rowZ },
    ];

    this.detourWaypoints = pts.slice(1);
    this.detourWaypointIdx = 0;
    this.activeDetourPath = pts;
    this.bypassedObstacleIds.add(obs.id);
    this.replanCount += 1;
    if (this.disasterObstacleIds.has(obs.id)) {
      this.disasterAvoidanceCount += 1;
      this.score += 25;
    }
    this.state = 'REROUTING';
    this.toolFiring = false;
    this.sparkPhase = false;
    this.activeWeedLocal = null;

    const sideLabel = sideSign > 0 ? 'south' : 'north';
    const obsLabel = obs.kind === 'rock' ? 'boulder' : 'crate';
    const reason = `Path replanned (#${this.replanCount}): ${Math.round(
      Math.abs(offsetZ) * 100
    )} cm ${sideLabel} furrow bypass around ${obsLabel}`;
    this.pathDecision = reason;
    this.statusNote = `${reason} (MaixSense ToF ${this.tofDistanceMm} mm).`;
    return reason;
  }

  private findLookaheadWeedLocal(
    minX = 0.08,
    maxX = 0.68,
    maxLatZ = 0.28,
    filterRow?: number
  ): { x: number; z: number } | null {
    let bestLoc: { x: number; z: number } | null = null;
    let bestDist = Infinity;
    for (const w of this.weeds) {
      if (w.eliminated) continue;
      if (filterRow !== undefined && w.rowIndex !== filterRow) continue;
      const loc = this.worldToRoverLocal(w.x, w.z);
      if (loc.x >= minX && loc.x <= maxX && Math.abs(loc.z) <= maxLatZ) {
        const d = Math.hypot(loc.x - 0.22, loc.z);
        if (d < bestDist) {
          bestDist = d;
          bestLoc = loc;
        }
      }
    }
    return bestLoc;
  }

  private checkMudPatch(): boolean {
    for (const obs of this.obstacles) {
      if (!obs.active || obs.kind !== 'mud') continue;
      if (Math.hypot(this.x - obs.x, this.z - obs.z) <= obs.radius + 0.08) {
        return true;
      }
    }
    return false;
  }

  private updateThermalAndCorner(dt: number, selectedTool: TreatmentToolType) {
    const targetNozzle = this.toolFiring
      ? selectedTool === 'flame'
        ? this.sparkPhase
          ? 240
          : 535
        : selectedTool === 'laser'
        ? 165
        : 78
      : 31;
    const rate = this.toolFiring ? 3.2 : 0.85;
    this.nozzleTempC += (targetNozzle - this.nozzleTempC) * Math.min(1, dt * rate);

    const targetPi = this.running || this.controlMode !== 'auto' ? 58.4 : 52.5;
    this.piTempC += (targetPi - this.piTempC) * Math.min(1, dt * 0.45);

    if (this.state === 'REROUTING') {
      this.cornerStatus = 'DYNAMIC_BYPASS';
    } else if (this.state === 'OBSTACLE_HOLD' || this.tofDistanceMm <= 350) {
      this.cornerStatus = 'OBSTACLE_STOP';
    } else if (this.state === 'HEADLAND_TURN') {
      this.cornerStatus = 'HEADLAND_TURN';
    } else if (this.inMudPatch) {
      this.cornerStatus = 'MUD_SLIP_COMP';
    } else if (this.x > ROW_END_X - 0.28 || this.x < ROW_START_X + 0.28) {
      this.cornerStatus = 'ROW_END_CORNER';
    } else {
      this.cornerStatus = 'CLEAR_CORRIDOR';
    }
  }

  private advanceWheelKinematics(dt: number) {
    const vLeft = this.linearVelMps - (this.angularVelRadS * WHEEL_TRACK_M) / 2;
    const vRight = this.linearVelMps + (this.angularVelRadS * WHEEL_TRACK_M) / 2;

    const traction = this.getEffectiveSoilTraction();
    const slipBoost =
      (this.inMudPatch ? 1.38 : 1.0) *
      (1 + Math.max(0, 1 - traction.tractionMultiplier) * 0.72);
    const dThetaLeft = (vLeft * dt * slipBoost) / WHEEL_RADIUS_M;
    const dThetaRight = (vRight * dt * slipBoost) / WHEEL_RADIUS_M;

    this.leftWheelAngle -= dThetaLeft;
    this.rightWheelAngle -= dThetaRight;

    this.leftEncoderTicks += Math.round((dThetaLeft / (Math.PI * 2)) * TICKS_PER_REV);
    this.rightEncoderTicks += Math.round((dThetaRight / (Math.PI * 2)) * TICKS_PER_REV);

    this.distanceTravelledM += Math.abs(this.linearVelMps * dt);
    this.recordTrailPoint();
  }

  private checkCropCollisions(): boolean {
    let hitAny = false;
    for (const crop of this.crops) {
      if (crop.damaged) continue;
      const loc = this.worldToRoverLocal(crop.x, crop.z);
      const underWheelX = Math.abs(loc.x) < 0.145;
      const underLeftOrRightWheelZ = Math.abs(Math.abs(loc.z) - 0.087) < 0.04;
      if (underWheelX && underLeftOrRightWheelZ) {
        crop.damaged = true;
        this.score = Math.max(0, this.score - 40);
        hitAny = true;
      }
    }
    return hitAny;
  }

  public damageNearestCropAt(
    localX: number,
    localZ: number,
    maxRadiusM = 0.72
  ): { cropId: number; x: number; z: number } | null {
    let best: FieldPlant3D | null = null;
    let bestDistSq = maxRadiusM * maxRadiusM;
    for (const crop of this.crops) {
      if (crop.damaged) continue;
      const dx = crop.x - localX;
      const dz = crop.z - localZ;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = crop;
      }
    }
    if (!best) return null;
    best.damaged = true;
    this.score = Math.max(0, this.score - 25);
    return { cropId: best.id, x: best.x, z: best.z };
  }

  rechargeBattery(targetPct = 100) {
    this.batteryPct = Math.max(0, Math.min(100, targetPct));
    if (this.batteryPct > 22) {
      this.lowBatteryAlerted = false;
    }
    this.batteryPowerW = 8.4;
    this.batteryDrainPerMin = 0;
  }

  private applyBatteryDynamics(
    dt: number,
    speedMps: number,
    turnRadS: number,
    firing: boolean,
    selectedTool: TreatmentToolType,
    isCharging = false
  ): MissionStepEvents {
    const events: MissionStepEvents = {};
    this.batteryCharging = isCharging;
    if (isCharging) {
      this.batteryPowerW = 0;
      this.batteryDrainPerMin = 0;
      this.batteryPct = Math.min(100, Number((this.batteryPct + dt * 6.5).toFixed(2)));
      if (this.batteryPct > 25) {
        this.lowBatteryAlerted = false;
      }
      return events;
    }

    const absSpeed = Math.abs(speedMps);
    const absTurn = Math.abs(turnRadS);
    const traction = this.getEffectiveSoilTraction();
    const terrainFactor =
      (this.inMudPatch ? 1.45 : 1.0) * traction.rollingDragFactor;
    const toolLoadW = firing
      ? selectedTool === 'laser'
        ? 44 * this.laserMetrics.beamPowerScale
        : selectedTool === 'grinder'
        ? 34
        : 20
      : 0;
    const motionPowerW =
      (absSpeed * 52 + absSpeed * absSpeed * 26 + absTurn * 8.5) * terrainFactor;
    const totalPowerW = 8.4 + motionPowerW + toolLoadW;
    this.batteryPowerW = Math.round(totalPowerW * 10) / 10;

    const biomeBatEff = Math.max(0.52, this.biomeProfile.batteryEfficiencyFactor);

    // Drain %/sec scales directly with movement speed, slope/traction drag, and biome battery efficiency
    const rawPctPerSec =
      absSpeed < 0.015 && absTurn < 0.04 && !firing
        ? 0.015
        : 0.02 +
          (absSpeed * 1.45 + absSpeed * absSpeed * 0.65 + absTurn * 0.22) * terrainFactor +
          (firing ? 0.35 : 0);
    const pctPerSec = rawPctPerSec / biomeBatEff;

    this.batteryDrainPerMin = Number((pctPerSec * 60).toFixed(1));
    this.batteryPct = Math.max(0, Number((this.batteryPct - pctPerSec * dt).toFixed(2)));

    if (this.batteryPct <= 20 && !this.lowBatteryAlerted) {
      this.lowBatteryAlerted = true;
      events.lowBatteryAlert = {
        batteryPct: Math.round(this.batteryPct * 10) / 10,
        speedCmS: Math.round(absSpeed * 100),
        powerW: this.batteryPowerW,
      };
    }
    return events;
  }

  syncExternalMotionBattery(
    dt: number,
    speedMps: number,
    firing: boolean,
    isCharging: boolean,
    selectedTool: TreatmentToolType
  ): MissionStepEvents {
    const clampedDt = Math.min(0.05, Math.max(0.001, dt));
    this.linearVelMps = speedMps;
    this.toolFiring = firing;
    return this.applyBatteryDynamics(clampedDt, speedMps, 0, firing, selectedTool, isCharging);
  }

  step(
    dt: number,
    installed: Set<PartId>,
    selectedTool: TreatmentToolType,
    manualInput: ManualInputState
  ): MissionStepEvents {
    const clampedDt = Math.min(0.05, Math.max(0.001, dt));
    const events = this.stepInternal(clampedDt, installed, selectedTool, manualInput);
    const batEvents = this.applyBatteryDynamics(
      clampedDt,
      this.linearVelMps,
      this.angularVelRadS,
      this.toolFiring,
      selectedTool,
      false
    );
    if (batEvents.lowBatteryAlert) {
      events.lowBatteryAlert = batEvents.lowBatteryAlert;
    }
    return events;
  }

  private stepInternal(
    clampedDt: number,
    installed: Set<PartId>,
    selectedTool: TreatmentToolType,
    manualInput: ManualInputState
  ): MissionStepEvents {
    const events: MissionStepEvents = {};
    this.particleCooldown = Math.max(0, this.particleCooldown - clampedDt);

    const hasImuTof = installed.has('imu_tof');
    const hasCamera = installed.has('maixsense_cam');
    const hasTool = installed.has('estop_tool');

    this.tofDistanceMm = hasImuTof ? this.measureTofDistanceMm() : 1999;
    this.inMudPatch = this.checkMudPatch();

    // Dynamic Weather Disaster timeline, storm hazard spawning & traction loss telemetry
    const activeDisasterId: WeatherDisasterId = this.weatherConfig.enabled
      ? this.weatherConfig.disasterId ?? 'none'
      : 'none';
    if (activeDisasterId !== 'none') {
      this.disasterElapsedS += clampedDt;
      if (this.disasterDurationS > 0 && this.disasterElapsedS >= this.disasterDurationS) {
        const clearedId = activeDisasterId;
        this.clearWeatherDisaster();
        events.disasterCleared = { disasterId: clearedId };
      } else {
        const liveTraction = this.getEffectiveSoilTraction();
        if (
          Math.abs(this.linearVelMps) > 0.05 &&
          liveTraction.soilTractionPct < 65 &&
          this.missionTimeS - this.lastTractionEventS >= 3.0
        ) {
          this.lastTractionEventS = this.missionTimeS;
          this.tractionLossEvents += 1;
        }
        if (this.running && this.state === 'NAVIGATING_ROW') {
          this.disasterHazardTimerS += clampedDt;
          const activeStormCount = this.obstacles.filter(
            (o) => o.active && this.disasterObstacleIds.has(o.id)
          ).length;
          if (this.disasterHazardTimerS >= 6.5 && activeStormCount < 4) {
            this.disasterHazardTimerS = 0;
            const spec = WEATHER_DISASTER_SPECS[activeDisasterId];
            const kind =
              activeStormCount % 2 === 0 ? spec.defaultHazardKind : spec.secondaryHazardKind;
            if (this.spawnDisasterHazardAhead(kind)) {
              const label = this.formatObstacleLabel(kind);
              events.disasterHazardSpawned = {
                kind,
                disasterId: activeDisasterId,
                label,
              };
              this.statusNote = `[${spec.shortLabel}] Incoming ${label} on Row ${
                this.currentRow + 1
              } — testing LiDAR & traction control.`;
            }
          }
        }
      }
    }

    if (this.state === 'ESTOP') {
      this.linearVelMps = 0;
      this.angularVelRadS = 0;
      this.toolFiring = false;
      this.sparkPhase = false;
      this.updateThermalAndCorner(clampedDt, selectedTool);
      return events;
    }

    // =========================================================================
    // MANUAL OPERATOR DRIVE MODE
    // =========================================================================
    if (this.controlMode !== 'auto') {
      this.missionTimeS += clampedDt;
      const throttle = (manualInput.forward ? 1 : 0) - (manualInput.backward ? 1 : 0);
      const steer = (manualInput.left ? 1 : 0) - (manualInput.right ? 1 : 0);

      const mudFactor = this.inMudPatch ? 0.56 : 1.0;
      const traction = this.getEffectiveSoilTraction();
      const weatherWindDrag = this.weatherConfig.enabled
        ? Math.max(0.74, 1 - (this.weatherConfig.windSpeedKmh / 45) * 0.18)
        : 1.0;
      const maxSpeed = 0.58 * mudFactor * traction.tractionMultiplier * weatherWindDrag;
      const maxTurn = 1.95 * (0.72 + traction.tractionMultiplier * 0.28);

      const assistedClearanceMm = this.controlMode === 'assisted' ? 520 : 240;
      const tofNearObstacle = hasImuTof && this.tofDistanceMm <= assistedClearanceMm && throttle > 0;
      const targetLin = tofNearObstacle ? 0 : throttle * maxSpeed;
      const targetAng = steer * maxTurn;

      const accelResponse = 5 + traction.tractionMultiplier * 3.5;
      this.linearVelMps += (targetLin - this.linearVelMps) * Math.min(1, clampedDt * accelResponse);
      this.angularVelRadS += (targetAng - this.angularVelRadS) * Math.min(1, clampedDt * (6.5 + traction.tractionMultiplier * 3.5));

      const crosswindDrift =
        Math.abs(this.linearVelMps) > 0.02
          ? this.getCrosswindYawRateRadS(this.headingRad, traction.tractionMultiplier)
          : 0;
      const nextHeading = normalizeAngleRad(
        this.headingRad + (this.angularVelRadS + crosswindDrift) * clampedDt
      );
      const nextX = Math.max(
        -33,
        Math.min(33, this.x + Math.cos(nextHeading) * this.linearVelMps * clampedDt)
      );
      const nextZ = Math.max(
        -18,
        Math.min(39, this.z - Math.sin(nextHeading) * this.linearVelMps * clampedDt)
      );

      // Keep physical contact separate from a simulated ToF proximity stop.
      const physicalCollision = this.detectSolidObstacleCollision(nextX, nextZ);
      const proximityObstacle =
        !physicalCollision && tofNearObstacle
          ? this.findNearestBlockingObstacle(0.55, true)
          : null;
      const blockedObstacle = physicalCollision ?? proximityObstacle;

      this.headingRad = nextHeading;

      if (blockedObstacle) {
        this.linearVelMps = 0;
        this.state = 'OBSTACLE_HOLD';
        this.collisionHalted = Boolean(physicalCollision);
        const obsLabel = this.formatObstacleLabel(blockedObstacle.kind);
        const distMm = Math.max(
          0,
          Math.round((Math.hypot(this.x - blockedObstacle.x, this.z - blockedObstacle.z) - 0.15 - blockedObstacle.radius) * 1000)
        );
        this.lastCollisionLabel = physicalCollision ? obsLabel : `Proximity stop: ${obsLabel}`;
        this.pathDecision = physicalCollision
          ? `Path Blocked: physical collision with ${obsLabel} (${distMm} mm)`
          : `${this.controlMode === 'assisted' ? 'Assisted' : 'Manual'} proximity stop: ${obsLabel} inside the ${assistedClearanceMm} mm sensor envelope.`;
        this.statusNote = physicalCollision
          ? `PHYSICAL COLLISION — Rover halted at ${obsLabel} (${distMm} mm). Reverse (S) or clear obstacle.`
          : `PROXIMITY STOP — ${obsLabel} detected by simulated ToF. Review clearance, then steer around or reverse.`;

        if (physicalCollision && this.latchedCollisionObsId !== blockedObstacle.id) {
          this.latchedCollisionObsId = blockedObstacle.id;
          this.collisionCount += 1;
          events.obstacleTriggered = true;
          events.obstacleCollision = {
            obstacleId: blockedObstacle.id,
            kind: blockedObstacle.kind,
            label: obsLabel,
            distanceMm: distMm,
            mode: this.controlMode,
            x: blockedObstacle.x,
            z: blockedObstacle.z,
          };
        }
      } else {
        this.x = nextX;
        this.z = nextZ;
        this.advanceWheelKinematics(clampedDt);
        this.collisionHalted = false;
        this.latchedCollisionObsId = null;
        this.state =
          Math.abs(this.linearVelMps) > 0.02 || Math.abs(this.angularVelRadS) > 0.05
            ? 'NAVIGATING_ROW'
            : 'IDLE';
      }

      if (this.checkCropCollisions()) {
        events.cropHit = true;
        this.statusNote = 'Crop contact warning! Keep crop stems centered under the arch.';
      }

      this.toolFiring = false;
      this.sparkPhase = false;
      this.activeWeedLocal = this.findLookaheadWeedLocal(0.08, 0.7, 0.28);

      if (manualInput.fire && hasTool) {
        this.toolFiring = true;
        let closest: FieldWeed3D | null = null;
        let closestScore = 999;
        for (const w of this.weeds) {
          if (w.eliminated) continue;
          const loc = this.worldToRoverLocal(w.x, w.z);
          if (selectedTool === 'flame') {
            if (loc.x >= 0.1 && loc.x <= 0.48 && Math.abs(loc.z) <= 0.22) {
              const d = Math.hypot(loc.x - 0.28, loc.z);
              if (d < closestScore) {
                closestScore = d;
                closest = w;
              }
            }
          } else {
            const d = Math.hypot(loc.x - 0.06, loc.z);
            if (d < 0.26 && d < closestScore) {
              closestScore = d;
              closest = w;
            }
          }
        }
        if (closest) {
          this.activeWeedLocal = this.worldToRoverLocal(closest.x, closest.z);
          const laserGain = selectedTool === 'laser' ? this.laserMetrics.treatmentRateMultiplier : 1.0;
          closest.treatProgress = Math.min(1, closest.treatProgress + clampedDt * 1.9 * laserGain);
          if (this.particleCooldown <= 0) {
            events.treatmentTick = { x: closest.x, z: closest.z, tool: selectedTool };
            this.particleCooldown =
              selectedTool === 'laser'
                ? Math.max(0.045, Math.min(0.14, this.laserCalibration.pulseDurationMs / 1000))
                : 0.09;
          }
          if (closest.treatProgress >= 1) {
            closest.eliminated = true;
            this.score += 100;
            events.weedEliminated = { x: closest.x, z: closest.z, tool: selectedTool };
            this.statusNote = `Eliminated Weed #${closest.id} via ${selectedTool.toUpperCase()}!`;
          }
        } else if (this.particleCooldown <= 0) {
          const fx = this.x + Math.cos(this.headingRad) * (selectedTool === 'flame' ? 0.3 : 0.06);
          const fz = this.z - Math.sin(this.headingRad) * (selectedTool === 'flame' ? 0.3 : 0.06);
          events.treatmentTick = { x: fx, z: fz, tool: selectedTool };
          this.particleCooldown = 0.14;
        }
      } else if (manualInput.fire && !hasTool) {
        this.statusNote = 'Nav-Only build: install Flame Turret in Workshop to treat weeds.';
      }

      this.updateThermalAndCorner(clampedDt, selectedTool);
      return events;
    }

    // =========================================================================
    // AUTONOMOUS FIELD NAVIGATION + REAL-TIME DYNAMIC PATH REPLANNING
    // =========================================================================
    if (!this.running || this.state === 'IDLE' || this.state === 'PAUSED' || this.state === 'DONE') {
      this.linearVelMps = 0;
      this.angularVelRadS = 0;
      this.toolFiring = false;
      this.sparkPhase = false;
      this.updateThermalAndCorner(clampedDt, selectedTool);
      return events;
    }

    this.missionTimeS += clampedDt;

    if (this.state === 'OBSTACLE_HOLD') {
      this.linearVelMps = 0;
      this.angularVelRadS = 0;
      this.toolFiring = false;
      this.sparkPhase = false;
      const stillBlocking =
        this.findNearestBlockingObstacle(0.42, true) ??
        this.detectSolidObstacleCollision(
          this.x + Math.cos(this.headingRad) * 0.05,
          this.z - Math.sin(this.headingRad) * 0.05
        );
      if (!stillBlocking && this.tofDistanceMm > 380) {
        this.state = 'NAVIGATING_ROW';
        this.collisionHalted = false;
        this.latchedCollisionObsId = null;
        this.pathDecision = `Resumed Row ${this.currentRow + 1} tracking`;
        this.statusNote = 'Obstacle cleared — resuming closed-loop row tracking.';
      }
      this.updateThermalAndCorner(clampedDt, selectedTool);
      return events;
    }

    // Check for blocking solid obstacles during NAVIGATING_ROW
    if (this.state === 'NAVIGATING_ROW') {
      const blocking = this.findNearestBlockingObstacle(
        this.obstaclePolicy === 'reroute' ? 0.6 : 0.42
      );
      if (blocking) {
        if (this.obstaclePolicy === 'reroute' && hasImuTof) {
          const reason = this.planBypassAroundObstacle(blocking);
          events.pathReplanned = { reason };
          this.updateThermalAndCorner(clampedDt, selectedTool);
          return events;
        }
        const bumperDistM = Math.hypot(this.x - blocking.x, this.z - blocking.z) - 0.165 - blocking.radius;
        if (bumperDistM <= 0.08 || (hasImuTof && this.tofDistanceMm <= 260)) {
          const obsLabel = this.formatObstacleLabel(blocking.kind);
          const distMm = Math.max(0, Math.round(bumperDistM * 1000));
          this.state = 'OBSTACLE_HOLD';
          this.collisionHalted = true;
          this.lastCollisionLabel = obsLabel;
          this.linearVelMps = 0;
          this.angularVelRadS = 0;
          this.toolFiring = false;
          this.sparkPhase = false;
          this.pathDecision = `Path Blocked: halted at ${obsLabel} (${distMm} mm)`;
          this.statusNote = `PATH BLOCKED — Rover halted at ${obsLabel} (${distMm} mm). Click Bypass (Reroute) or Clear Obstacle.`;
          if (this.latchedCollisionObsId !== blocking.id) {
            this.latchedCollisionObsId = blocking.id;
            this.collisionCount += 1;
            events.obstacleTriggered = true;
            events.obstacleCollision = {
              obstacleId: blocking.id,
              kind: blocking.kind,
              label: obsLabel,
              distanceMm: distMm,
              mode: 'auto',
              x: blocking.x,
              z: blocking.z,
            };
          }
          this.updateThermalAndCorner(clampedDt, selectedTool);
          return events;
        }
      }
    }

    // =========================================================================
    // DYNAMIC BYPASS SPLINE FOLLOWING STATE ('REROUTING')
    // =========================================================================
    if (this.state === 'REROUTING') {
      this.toolFiring = false;
      this.sparkPhase = false;

      if (this.detourWaypointIdx >= this.detourWaypoints.length) {
        this.activeDetourPath = [];
        this.detourWaypoints = [];
        this.detourWaypointIdx = 0;
        this.state = 'NAVIGATING_ROW';
        this.pathDecision = `Rejoined Row ${this.currentRow + 1} centerline after bypass`;
        this.statusNote = `Obstacle bypassed safely — rejoined Row ${this.currentRow + 1}.`;
        this.updateThermalAndCorner(clampedDt, selectedTool);
        return events;
      }

      const wp = this.detourWaypoints[this.detourWaypointIdx];
      const dx = wp.x - this.x;
      const dz = wp.z - this.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 0.065) {
        this.detourWaypointIdx += 1;
        this.updateThermalAndCorner(clampedDt, selectedTool);
        return events;
      }

      // Compute pure-pursuit heading to current bypass waypoint (note: +Z is -sin(heading))
      const desiredHeading = Math.atan2(-dz, dx);
      const headingErr = normalizeAngleRad(desiredHeading - this.headingRad);

      this.angularVelRadS = Math.max(-2.1, Math.min(2.1, headingErr * 4.8));
      const turnSlowdown = Math.max(0.42, 1 - Math.abs(headingErr) * 0.6);
      const mudFactor = this.inMudPatch ? 0.6 : 1.0;
      const traction = this.getEffectiveSoilTraction();
      const windDrag = this.weatherConfig.enabled
        ? Math.max(0.76, 1 - (this.weatherConfig.windSpeedKmh / 45) * 0.16)
        : 1.0;
      this.linearVelMps = 0.36 * turnSlowdown * mudFactor * traction.tractionMultiplier * windDrag;

      const crosswindDrift = this.getCrosswindYawRateRadS(
        this.headingRad,
        traction.tractionMultiplier
      );
      const nextHeading = normalizeAngleRad(
        this.headingRad + (this.angularVelRadS + crosswindDrift) * clampedDt
      );
      const nextX = this.x + Math.cos(nextHeading) * this.linearVelMps * clampedDt;
      const nextZ = this.z - Math.sin(nextHeading) * this.linearVelMps * clampedDt;

      // Rigid-body collision safety guard even during dynamic bypass!
      const hitObs = this.detectSolidObstacleCollision(nextX, nextZ);
      if (hitObs) {
        const obsLabel = this.formatObstacleLabel(hitObs.kind);
        this.state = 'OBSTACLE_HOLD';
        this.collisionHalted = true;
        this.lastCollisionLabel = obsLabel;
        this.linearVelMps = 0;
        this.angularVelRadS = 0;
        this.pathDecision = `Path Blocked during bypass: collision with ${obsLabel}`;
        this.statusNote = `PATH BLOCKED — Collision with ${obsLabel} during bypass. Clear obstacle to resume.`;
        if (this.latchedCollisionObsId !== hitObs.id) {
          this.latchedCollisionObsId = hitObs.id;
          this.collisionCount += 1;
          events.obstacleTriggered = true;
          events.obstacleCollision = {
            obstacleId: hitObs.id,
            kind: hitObs.kind,
            label: obsLabel,
            distanceMm: 0,
            mode: 'auto',
            x: hitObs.x,
            z: hitObs.z,
          };
        }
        this.updateThermalAndCorner(clampedDt, selectedTool);
        return events;
      }

      this.headingRad = nextHeading;
      this.x = nextX;
      this.z = nextZ;
      this.advanceWheelKinematics(clampedDt);

      // Keep remaining detour ribbon anchored cleanly from the live rover position
      this.activeDetourPath = [
        { x: this.x, z: this.z },
        ...this.detourWaypoints.slice(this.detourWaypointIdx),
      ];

      this.updateThermalAndCorner(clampedDt, selectedTool);
      return events;
    }

    if (this.state === 'NAVIGATING_ROW') {
      this.toolFiring = false;
      this.sparkPhase = false;
      const goingEast = this.sequenceIdx % 2 === 0;
      const targetHeading = goingEast ? 0 : Math.PI;
      const targetZ = FIELD_ROW_Z[this.currentRow];
      const endX = goingEast ? ROW_END_X : ROW_START_X;

      const zErr = targetZ - this.z;
      const lateralSteer = goingEast ? -zErr * 1.65 : zErr * 1.65;
      const traction = this.getEffectiveSoilTraction();
      const mudSlipYaw = this.inMudPatch
        ? Math.sin(this.missionTimeS * 7.5) * 0.14
        : traction.soilTractionPct < 75
        ? Math.sin(this.missionTimeS * 6.2) * ((75 - traction.soilTractionPct) / 100) * 0.18
        : 0;
      const crosswindDrift = this.getCrosswindYawRateRadS(
        this.headingRad,
        traction.tractionMultiplier
      );
      const desiredHeading = normalizeAngleRad(
        targetHeading + Math.max(-0.28, Math.min(0.28, lateralSteer))
      );
      const headingErr = normalizeAngleRad(desiredHeading - this.headingRad);

      this.angularVelRadS =
        Math.max(-1.7, Math.min(1.7, headingErr * (hasImuTof ? 4.4 : 2.2))) +
        mudSlipYaw +
        crosswindDrift;
      const windDrag = this.weatherConfig.enabled
        ? Math.max(0.76, 1 - (this.weatherConfig.windSpeedKmh / 45) * 0.16)
        : 1.0;
      this.linearVelMps = (this.inMudPatch ? 0.25 : 0.43) * traction.tractionMultiplier * windDrag;

      const nextHeading = normalizeAngleRad(this.headingRad + this.angularVelRadS * clampedDt);
      const nextX = this.x + Math.cos(nextHeading) * this.linearVelMps * clampedDt;
      const nextZ = this.z - Math.sin(nextHeading) * this.linearVelMps * clampedDt;

      // Hard physical chassis collision guard
      const hitObs = this.detectSolidObstacleCollision(nextX, nextZ);
      if (hitObs) {
        const obsLabel = this.formatObstacleLabel(hitObs.kind);
        this.state = 'OBSTACLE_HOLD';
        this.collisionHalted = true;
        this.lastCollisionLabel = obsLabel;
        this.linearVelMps = 0;
        this.angularVelRadS = 0;
        this.pathDecision = `Path Blocked: collision with ${obsLabel}`;
        this.statusNote = `PATH BLOCKED — Rover halted after hitting ${obsLabel}. Click Bypass or Clear Obstacle.`;
        if (this.latchedCollisionObsId !== hitObs.id) {
          this.latchedCollisionObsId = hitObs.id;
          this.collisionCount += 1;
          events.obstacleTriggered = true;
          events.obstacleCollision = {
            obstacleId: hitObs.id,
            kind: hitObs.kind,
            label: obsLabel,
            distanceMm: 0,
            mode: 'auto',
            x: hitObs.x,
            z: hitObs.z,
          };
        }
        this.updateThermalAndCorner(clampedDt, selectedTool);
        return events;
      }

      this.headingRad = nextHeading;
      this.x = nextX;
      this.z = nextZ;
      this.advanceWheelKinematics(clampedDt);

      if (this.inMudPatch) {
        this.pathDecision = `Mud traction slip on Row ${this.currentRow + 1} — IMU yaw PID active`;
      }

      // Pre-aim servo turret toward nearest upcoming weed in the current row
      this.activeWeedLocal = hasCamera
        ? this.findLookaheadWeedLocal(0.1, 0.72, 0.25, this.currentRow)
        : null;

      // Detect weed in the front camera overhang zone (directly in front of the flame barrel!)
      if (hasCamera) {
        for (const weed of this.weeds) {
          if (weed.eliminated || weed.rowIndex !== this.currentRow) continue;
          const loc = this.worldToRoverLocal(weed.x, weed.z);
          const inTargetZone =
            selectedTool === 'flame'
              ? loc.x >= 0.2 && loc.x <= 0.36 && Math.abs(loc.z) <= 0.19
              : loc.x >= 0.0 && loc.x <= 0.18 && Math.abs(loc.z) <= 0.19;
          if (inTargetZone && hasTool) {
            this.activeWeedId = weed.id;
            this.activeWeedLocal = loc;
            this.state = 'STOP_SCAN';
            this.stateTimer = 0.26;
            this.linearVelMps = 0;
            this.angularVelRadS = 0;
            this.statusNote = `Gantry RGB cam locked Weed #${weed.id} — servo rotating tank & nozzle.`;
            if (selectedTool === 'flame') {
              events.arcIgnite = true;
            }
            this.updateThermalAndCorner(clampedDt, selectedTool);
            return events;
          }
        }
      }

      const reachedEnd = goingEast ? this.x >= endX : this.x <= endX;
      if (reachedEnd) {
        this.x = endX;
        this.linearVelMps = 0;
        this.angularVelRadS = 0;
        this.activeWeedLocal = null;
        if (this.sequenceIdx >= this.rowSequence.length - 1) {
          this.state = 'DONE';
          this.running = false;
          this.score += 250;
          this.pathDecision = `Mission complete (${this.replanCount} dynamic path reroutes)`;
          this.statusNote = `Mission Complete! Weeded ${CROP_FIELD_BY_ID[this.fieldType].name} with ${this.replanCount} live obstacle bypasses.`;
          events.missionComplete = true;
          this.updateThermalAndCorner(clampedDt, selectedTool);
          return events;
        }
        const nextRowIdx = this.rowSequence[this.sequenceIdx + 1];
        this.turnStage = 'ROTATE_1';
        this.turnTargetZ = FIELD_ROW_Z[nextRowIdx];
        this.turnTargetHeading = this.turnTargetZ > this.z ? -Math.PI / 2 : Math.PI / 2;
        this.state = 'HEADLAND_TURN';
        this.pathDecision = `Headland U-turn: Row ${this.currentRow + 1} → Row ${nextRowIdx + 1}`;
        this.statusNote = `Row ${this.currentRow + 1} complete — starting 3-stage IMU headland turn to Row ${nextRowIdx + 1}.`;
      }
      this.updateThermalAndCorner(clampedDt, selectedTool);
      return events;
    }

    if (this.state === 'STOP_SCAN') {
      this.linearVelMps = 0;
      this.angularVelRadS = 0;
      this.toolFiring = selectedTool === 'flame';
      this.sparkPhase = selectedTool === 'flame';
      this.stateTimer -= clampedDt;
      if (this.stateTimer <= 0) {
        this.state = 'TREATMENT_HOOK';
        this.sparkPhase = false;
        this.stateTimer =
          selectedTool === 'flame'
            ? 0.78
            : selectedTool === 'laser'
            ? Number((0.52 / this.laserMetrics.treatmentRateMultiplier).toFixed(3))
            : 0.74;
        const w = this.weeds.find((item) => item.id === this.activeWeedId);
        if (w) {
          this.activeWeedLocal = this.worldToRoverLocal(w.x, w.z);
        }
        this.statusNote =
          selectedTool === 'flame'
            ? `Spur-gear turret aimed — scorching Weed #${this.activeWeedId} with forward butane jet!`
            : `Stationary TREATMENT_HOOK active (${selectedTool.toUpperCase()}) on Weed #${this.activeWeedId}.`;
      }
      this.updateThermalAndCorner(clampedDt, selectedTool);
      return events;
    }

    if (this.state === 'TREATMENT_HOOK') {
      this.linearVelMps = 0;
      this.angularVelRadS = 0;
      this.toolFiring = true;
      this.sparkPhase = false;

      const weed = this.weeds.find((item) => item.id === this.activeWeedId);
      if (!weed || weed.eliminated) {
        this.toolFiring = false;
        this.state = 'NAVIGATING_ROW';
        this.updateThermalAndCorner(clampedDt, selectedTool);
        return events;
      }

      this.activeWeedLocal = this.worldToRoverLocal(weed.x, weed.z);
      const totalDur =
        selectedTool === 'flame'
          ? 0.78
          : selectedTool === 'laser'
          ? Number((0.52 / this.laserMetrics.treatmentRateMultiplier).toFixed(3))
          : 0.74;
      this.stateTimer -= clampedDt;
      weed.treatProgress = Math.max(0, Math.min(1, 1 - this.stateTimer / totalDur));

      if (this.particleCooldown <= 0) {
        events.treatmentTick = { x: weed.x, z: weed.z, tool: selectedTool };
        this.particleCooldown =
          selectedTool === 'laser'
            ? Math.max(0.045, Math.min(0.14, this.laserCalibration.pulseDurationMs / 1000))
            : 0.075;
      }

      if (this.stateTimer <= 0) {
        weed.eliminated = true;
        weed.treatProgress = 1;
        this.toolFiring = false;
        this.activeWeedId = null;
        this.activeWeedLocal = null;
        this.score += 100;
        events.weedEliminated = { x: weed.x, z: weed.z, tool: selectedTool };
        this.state = 'NAVIGATING_ROW';
        this.statusNote = `Weed #${weed.id} eliminated — valve closed, resuming Row ${this.currentRow + 1}.`;
      }
      this.updateThermalAndCorner(clampedDt, selectedTool);
      return events;
    }

    if (this.state === 'HEADLAND_TURN') {
      this.toolFiring = false;
      this.sparkPhase = false;
      this.activeWeedLocal = null;
      const turnRate = 1.65;

      if (this.turnStage === 'ROTATE_1') {
        const err = normalizeAngleRad(this.turnTargetHeading - this.headingRad);
        if (Math.abs(err) <= 0.04) {
          this.headingRad = this.turnTargetHeading;
          this.angularVelRadS = 0;
          this.turnStage = 'CROSS_GAP';
          const nextRowIdx = this.rowSequence[this.sequenceIdx + 1];
          this.statusNote = `Headland Stage 2/3: Crossing headland apron to Row ${nextRowIdx + 1}.`;
        } else {
          this.angularVelRadS = Math.sign(err) * Math.min(turnRate, Math.abs(err) * 4.5 + 0.35);
          this.headingRad = normalizeAngleRad(this.headingRad + this.angularVelRadS * clampedDt);
          this.linearVelMps = 0;
          this.advanceWheelKinematics(clampedDt);
        }
      } else if (this.turnStage === 'CROSS_GAP') {
        const dz = this.turnTargetZ - this.z;
        if (Math.abs(dz) <= 0.018) {
          this.z = this.turnTargetZ;
          this.linearVelMps = 0;
          this.sequenceIdx += 1;
          this.currentRow = this.rowSequence[this.sequenceIdx];
          this.turnTargetHeading = this.sequenceIdx % 2 === 0 ? 0 : Math.PI;
          this.turnStage = 'ROTATE_2';
          this.statusNote = `Headland Stage 3/3: Aligning 90° into Row ${this.currentRow + 1}.`;
        } else {
          const dirZ = Math.sign(dz);
          this.linearVelMps = 0.34;
          this.angularVelRadS = 0;
          this.z += dirZ * this.linearVelMps * clampedDt;
          this.advanceWheelKinematics(clampedDt);
        }
      } else {
        const err = normalizeAngleRad(this.turnTargetHeading - this.headingRad);
        if (Math.abs(err) <= 0.04) {
          this.headingRad = this.turnTargetHeading;
          this.angularVelRadS = 0;
          this.state = 'NAVIGATING_ROW';
          this.pathDecision = `Tracking Row ${this.currentRow + 1} (${
            this.sequenceIdx % 2 === 0 ? 'East' : 'West'
          } pass)`;
          this.statusNote = `Aligned on Row ${this.currentRow + 1} — tracking crop corridor.`;
        } else {
          this.angularVelRadS = Math.sign(err) * Math.min(turnRate, Math.abs(err) * 4.5 + 0.35);
          this.headingRad = normalizeAngleRad(this.headingRad + this.angularVelRadS * clampedDt);
          this.linearVelMps = 0;
          this.advanceWheelKinematics(clampedDt);
        }
      }
      this.updateThermalAndCorner(clampedDt, selectedTool);
      return events;
    }

    this.updateThermalAndCorner(clampedDt, selectedTool);
    return events;
  }

  isToolFiring(): boolean {
    return this.toolFiring;
  }

  isSparkPhase(): boolean {
    return this.sparkPhase;
  }

  getPathVisualization(): PathVisualizationData {
    return {
      nominalPath: this.nominalPath,
      activeDetourPath: this.activeDetourPath,
      drivenTrail: this.drivenTrail,
      isRerouting: this.state === 'REROUTING',
    };
  }

  getCameraViewEntities(): CameraViewEntity[] {
    const spec = CROP_FIELD_BY_ID[this.fieldType];
    const items: CameraViewEntity[] = [];

    for (const c of this.crops) {
      const loc = this.worldToRoverLocal(c.x, c.z);
      if (loc.x >= 0.02 && loc.x <= 1.65 && Math.abs(loc.z) <= 0.8) {
        const conf = 91 + ((c.id * 7) % 8);
        items.push({
          id: c.id,
          kind: 'crop',
          label: spec.modelClass,
          confidence: conf,
          worldX: c.x,
          worldY: 0.075,
          worldZ: c.z,
          localX: loc.x,
          localZ: loc.z,
          distanceM: Math.hypot(loc.x, loc.z),
          targeted: false,
        });
      }
    }

    for (const w of this.weeds) {
      if (w.eliminated) continue;
      const loc = this.worldToRoverLocal(w.x, w.z);
      if (loc.x >= 0.02 && loc.x <= 1.55 && Math.abs(loc.z) <= 0.72) {
        const conf = 88 + ((w.id * 11) % 10);
        const isTargeted =
          this.activeWeedId === w.id ||
          (this.activeWeedLocal !== null &&
            Math.hypot(loc.x - this.activeWeedLocal.x, loc.z - this.activeWeedLocal.z) < 0.05);
        items.push({
          id: w.id,
          kind: 'weed',
          label: w.weedClass,
          confidence: conf,
          worldX: w.x,
          worldY: 0.032,
          worldZ: w.z,
          localX: loc.x,
          localZ: loc.z,
          distanceM: Math.hypot(loc.x, loc.z),
          targeted: isTargeted,
        });
      }
    }

    for (const obs of this.obstacles) {
      if (!obs.active) continue;
      const loc = this.worldToRoverLocal(obs.x, obs.z);
      if (loc.x >= 0.05 && loc.x <= 1.9 && Math.abs(loc.z) <= 0.85) {
        items.push({
          id: 900 + obs.id,
          kind: 'obstacle',
          label:
            obs.kind === 'rock'
              ? 'field_rock'
              : obs.kind === 'mud'
              ? 'mud_slip_zone'
              : 'obstacle_crate',
          confidence: obs.kind === 'mud' ? 92 : 99,
          worldX: obs.x,
          worldY: obs.kind === 'mud' ? 0.02 : 0.1,
          worldZ: obs.z,
          localX: loc.x,
          localZ: loc.z,
          distanceM: Math.hypot(loc.x, loc.z),
          targeted: false,
        });
      }
    }

    items.sort((a, b) => b.localX - a.localX);
    return items;
  }

  getFieldAnalyticsSnapshot(): FieldAnalyticsSnapshot {
    const plotAreaM2 = 3.0 * 2.4;
    const rowAreaM2 = plotAreaM2 / FIELD_ROW_Z.length;
    const totalWeeds = this.weeds.length;
    const eliminatedWeeds = this.weeds.filter((w) => w.eliminated).length;
    const remainingWeeds = Math.max(0, totalWeeds - eliminatedWeeds);
    const cropsSafe = this.crops.filter((c) => !c.damaged).length;
    const cropsSafePct =
      this.crops.length > 0 ? Math.round((cropsSafe / this.crops.length) * 100) : 100;

    const rowMetrics: RowDensityMetric[] = FIELD_ROW_Z.map((_, idx) => {
      const rowWeeds = this.weeds.filter((w) => w.rowIndex === idx);
      const elim = rowWeeds.filter((w) => w.eliminated).length;
      const rem = rowWeeds.length - elim;
      return {
        rowLabel: `Row ${idx + 1}`,
        remainingPerM2: Math.round((rem / rowAreaM2) * 100) / 100,
        clearedPerM2: Math.round((elim / rowAreaM2) * 100) / 100,
        totalWeeds: rowWeeds.length,
        eliminatedWeeds: elim,
      };
    });

    const speciesMap = new Map<string, { remaining: number; cleared: number }>();
    for (const w of this.weeds) {
      const cur = speciesMap.get(w.weedClass) ?? { remaining: 0, cleared: 0 };
      if (w.eliminated) cur.cleared += 1;
      else cur.remaining += 1;
      speciesMap.set(w.weedClass, cur);
    }

    const speciesCounts = Array.from(speciesMap.entries()).map(([species, counts]) => ({
      species,
      remaining: counts.remaining,
      cleared: counts.cleared,
    }));

    return {
      fieldType: this.fieldType,
      plotAreaM2,
      totalWeeds,
      eliminatedWeeds,
      remainingWeeds,
      totalDensityPerM2: Math.round((totalWeeds / plotAreaM2) * 100) / 100,
      remainingDensityPerM2: Math.round((remainingWeeds / plotAreaM2) * 100) / 100,
      clearedDensityPerM2: Math.round((eliminatedWeeds / plotAreaM2) * 100) / 100,
      cropsSafePct,
      rowMetrics,
      speciesCounts,
    };
  }

  getHudSnapshot(
    phase: GamePhase,
    installed: Set<PartId>,
    selectedTool: TreatmentToolType,
    canDeploy: boolean,
    turretYawDeg = 0
  ): GameHudSnapshot {
    const weedsEliminated = this.weeds.filter((w) => w.eliminated).length;
    const cropsSafe = this.crops.filter((c) => !c.damaged).length;
    const headingDeg = ((Math.round((-this.headingRad * 180) / Math.PI) % 360) + 360) % 360;

    let activeWeedDistCm: number | null = null;
    for (const w of this.weeds) {
      if (w.eliminated) continue;
      const d = Math.hypot(w.x - this.x, w.z - this.z) * 100;
      if (activeWeedDistCm === null || d < activeWeedDistCm) {
        activeWeedDistCm = Math.round(d);
      }
    }

    const activeSolidObstacles = this.obstacles.filter((o) => o.active && o.kind !== 'mud').length;

    const traction = this.getEffectiveSoilTraction();
    const weatherImpact = computeWeatherPathfindingImpact(
      this.weatherConfig,
      this.soilMoisturePct,
      this.soilCompactionPct
    );
    const suitability = evaluateCropSuitability(this.fieldType, this.biomeProfile);
    const activeDisasterId: WeatherDisasterId = this.weatherConfig.enabled
      ? this.weatherConfig.disasterId ?? 'none'
      : 'none';
    const disasterRemainingS =
      activeDisasterId !== 'none' && this.disasterDurationS > 0
        ? Math.max(0, Math.round(this.disasterDurationS - this.disasterElapsedS))
        : 0;

    return {
      phase,
      fieldType: this.fieldType,
      controlMode: this.controlMode,
      roverState: this.state,
      obstaclePolicy: this.obstaclePolicy,
      pathPattern: this.pathPattern,
      installedCount: installed.size,
      totalParts: 13,
      selectedTool,
      canDeploy,
      hasImuTof: installed.has('imu_tof'),
      hasCamera: installed.has('maixsense_cam'),
      hasTool: installed.has('estop_tool'),
      hasMaixSense: installed.has('maixsense_a075v'),
      hasThermal: installed.has('thermal_sensor'),
      hasCornerGuard: installed.has('corner_guard'),
      speedCmS: Math.round(Math.abs(this.linearVelMps) * 100),
      headingDeg,
      leftEncoderTicks: this.leftEncoderTicks,
      rightEncoderTicks: this.rightEncoderTicks,
      tofDistanceMm: this.tofDistanceMm,
      nozzleTempC: Math.round(this.nozzleTempC),
      piTempC: Math.round(this.piTempC * 10) / 10,
      cornerStatus: this.cornerStatus,
      turretYawDeg: Math.round(turretYawDeg),
      currentRow: this.currentRow + 1,
      totalRows: FIELD_ROW_Z.length,
      weedsEliminated,
      totalWeeds: this.weeds.length,
      cropsSafe,
      totalCrops: this.crops.length,
      distanceTravelledM: this.distanceTravelledM,
      missionTimeS: this.missionTimeS,
      score: this.score,
      obstacleActive: activeSolidObstacles > 0,
      activeObstacleCount: this.obstacles.filter((o) => o.active).length,
      collisionHalted: this.collisionHalted || this.state === 'OBSTACLE_HOLD',
      collisionCount: this.collisionCount,
      lastCollisionLabel: this.lastCollisionLabel,
      replanCount: this.replanCount,
      inMudPatch: this.inMudPatch,
      pathDecision: this.pathDecision,
      toolFiring: this.toolFiring,
      activeWeedDistCm,
      statusNote: this.statusNote,
      batteryPct: Number(this.batteryPct.toFixed(1)),
      batteryVoltageV: Number(
        Math.max(
          9.4,
          11.1 + (this.batteryPct / 100) * 1.5 - this.biomeProfile.batteryVoltageSagV
        ).toFixed(2)
      ),
      batteryPowerW: this.batteryPowerW,
      batteryDrainPerMin: this.batteryDrainPerMin,
      batteryCharging: this.batteryCharging,
      lowBatteryAlert: this.batteryPct <= 20,
      soilTractionPct: traction.soilTractionPct,
      effectiveMoisturePct: traction.effectiveMoisturePct,
      slipRiskLabel: traction.slipRiskLabel,
      wheelSlipPct: traction.wheelSlipPct,
      windDriftDegPerSec: weatherImpact.windDriftDegPerSec,
      lateralSlipCm: weatherImpact.lateralSlipCm,
      lidarReachPct: Math.round(weatherImpact.lidarRangeFactor * 100),
      activeDisasterId,
      activeDisasterName: weatherImpact.disasterName,
      disasterRemainingS,
      disasterAvoidanceCount: this.disasterAvoidanceCount,
      tractionLossEvents: this.tractionLossEvents,
      biomeRegionName: this.biomeProfile.region.name,
      biomeTempC: this.biomeProfile.temperatureC,
      biomeRainfallMmHr: this.biomeProfile.rainfallMmHr,
      biomeSoilPh: this.biomeProfile.soilPh,
      biomeElevationM: this.biomeProfile.elevationM,
      biomeBatteryEffPct: Math.round(this.biomeProfile.batteryEfficiencyFactor * 100),
      cropSuitabilityPct: suitability.scorePct,
      cropYieldMultiplier: suitability.yieldMultiplier,
      cropSuitabilityTier: suitability.tier,
    };
  }
}
