import {
  BotLogicGraph,
  EvaluatedActuatorCommands,
  SensorRuntimeFrame,
  evaluateBotLogicGraph,
} from './botLogicGraphEngine';
import { EffectiveEnvironmentPhysics } from './farmCareerCatalog';
import {
  BotHardwareCapability,
  SnapGridEngineeringReport,
} from './snapGridBuilderEngine';

export type AvoidanceScenarioId =
  | 'boulder_crate_row'
  | 'double_slalom'
  | 'narrow_choke'
  | 'staggered_field_hazards';

export interface SimFieldObstacle {
  id: string;
  kind: 'boulder' | 'crate' | 'mud_trench' | 'peer_bot';
  label: string;
  xM: number;
  yM: number;
  radiusM: number;
}

export interface AvoidanceScenarioPreset {
  id: AvoidanceScenarioId;
  label: string;
  description: string;
  targetRowY: number;
  obstacles: SimFieldObstacle[];
}

export const FIELD_CORRIDOR_LENGTH_M = 16.0;
export const FIELD_CORRIDOR_HALF_W_M = 2.8;
export const FIELD_GOAL_X_M = 14.6;
export const ROVER_RADIUS_M = 0.28;

export const AVOIDANCE_SCENARIO_PRESETS: AvoidanceScenarioPreset[] = [
  {
    id: 'boulder_crate_row',
    label: 'Boulder + Harvest Crate',
    description: 'Head-on boulder on row centerline followed by offset harvest crate.',
    targetRowY: 0,
    obstacles: [
      { id: 'obs_1', kind: 'boulder', label: 'Field Boulder', xM: 5.2, yM: 0.08, radiusM: 0.48 },
      { id: 'obs_2', kind: 'crate', label: 'Harvest Crate', xM: 9.6, yM: -0.68, radiusM: 0.44 },
      { id: 'obs_3', kind: 'boulder', label: 'Edge Stone', xM: 12.2, yM: 0.72, radiusM: 0.42 },
    ],
  },
  {
    id: 'double_slalom',
    label: 'Alternating Slalom',
    description: 'Staggered crop crates forcing alternating left/right path correction and row recovery.',
    targetRowY: 0,
    obstacles: [
      { id: 'obs_s1', kind: 'crate', label: 'North Crate', xM: 4.1, yM: 0.35, radiusM: 0.44 },
      { id: 'obs_s2', kind: 'boulder', label: 'South Boulder', xM: 7.4, yM: -0.38, radiusM: 0.46 },
      { id: 'obs_s3', kind: 'crate', label: 'Center Crate', xM: 10.8, yM: 0.22, radiusM: 0.42 },
    ],
  },
  {
    id: 'narrow_choke',
    label: 'Narrow Choke Gate',
    description: 'Twin flanking hazards forming a tight 1.35m navigable corridor.',
    targetRowY: 0,
    obstacles: [
      { id: 'obs_g1', kind: 'boulder', label: 'Left Gate Rock', xM: 6.2, yM: 1.08, radiusM: 0.5 },
      { id: 'obs_g2', kind: 'boulder', label: 'Right Gate Rock', xM: 6.3, yM: -0.96, radiusM: 0.5 },
      { id: 'obs_g3', kind: 'peer_bot', label: 'Idle Peer Hauler', xM: 10.9, yM: -0.1, radiusM: 0.45 },
    ],
  },
  {
    id: 'staggered_field_hazards',
    label: 'Heavy Clutter Estate',
    description: 'Dense multi-hazard agricultural alley testing combined LiDAR + sonar fusion.',
    targetRowY: 0,
    obstacles: [
      { id: 'obs_h1', kind: 'mud_trench', label: 'Mud Sink', xM: 3.8, yM: -0.25, radiusM: 0.45 },
      { id: 'obs_h2', kind: 'boulder', label: 'Ridge Boulder', xM: 6.8, yM: 0.22, radiusM: 0.48 },
      { id: 'obs_h3', kind: 'crate', label: 'Crate Stack', xM: 9.8, yM: -0.45, radiusM: 0.46 },
      { id: 'obs_h4', kind: 'peer_bot', label: 'Scout Rover', xM: 12.1, yM: 0.15, radiusM: 0.42 },
    ],
  },
];

export interface LidarRayHit {
  relAngleDeg: number;
  worldAngleRad: number;
  distanceM: number;
  hit: boolean;
  hitX: number;
  hitY: number;
  kind: SimFieldObstacle['kind'] | 'boundary' | 'clear';
}

export interface UltrasonicConeReading {
  sector: 'left' | 'center' | 'right';
  centerAngleDeg: number;
  halfAngleDeg: number;
  distanceM: number;
  maxRangeM: number;
  triggered: boolean;
}

export interface SensorArrayScanResult {
  lidarRays: LidarRayHit[];
  frontDistM: number;
  leftSectorDistM: number;
  rightSectorDistM: number;
  clearSteer: number;
  ultrasonicCones: [UltrasonicConeReading, UltrasonicConeReading, UltrasonicConeReading];
  ultrasonicLeftDistM: number;
  ultrasonicCenterDistM: number;
  ultrasonicRightDistM: number;
}

export interface AvoidanceTrailSample {
  xM: number;
  yM: number;
  headingRad: number;
  avoidanceActive: boolean;
}

export interface AvoidanceTelemetryPoint {
  timeSec: number;
  frontDistM: number;
  ultrasonicMinM: number;
  crossTrackCm: number;
  steerDeg: number;
  speedMps: number;
  avoidanceActive: boolean;
}

export interface AvoidanceLoopState {
  scenarioId: AvoidanceScenarioId;
  roverX: number;
  roverY: number;
  roverHeadingRad: number;
  targetRowY: number;
  timeSec: number;
  obstacles: SimFieldObstacle[];
  trail: AvoidanceTrailSample[];
  telemetry: AvoidanceTelemetryPoint[];
  lastScan: SensorArrayScanResult;
  lastEval: EvaluatedActuatorCommands | null;
  minObstacleClearanceM: number;
  maxCrossTrackCm: number;
  avoidanceTicks: number;
  totalTicks: number;
  collisionCount: number;
  goalReached: boolean;
  statusNote: string;
}

function normalizeAngle(rad: number): number {
  let r = rad;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

function rayCircleDist(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  cx: number,
  cy: number,
  r: number
): number | null {
  const fx = ox - cx;
  const fy = oy - cy;
  const b = 2 * (fx * dx + fy * dy);
  const c = fx * fx + fy * fy - r * r;
  if (c <= 0) return 0.05;
  const disc = b * b - 4 * c;
  if (disc < 0) return null;
  const sq = Math.sqrt(disc);
  const t1 = (-b - sq) * 0.5;
  const t2 = (-b + sq) * 0.5;
  if (t1 >= 0.04) return t1;
  if (t2 >= 0.04) return t2;
  return null;
}

/**
 * Simulates a 360° LiDAR raycast sweep (72 beams) and 3 forward 40kHz ultrasonic cones
 * relative to the rover's current pose in (x forward, y left) field coordinates.
 */
export function simulateFieldLidarAndUltrasonic(
  roverX: number,
  roverY: number,
  roverHeadingRad: number,
  obstacles: SimFieldObstacle[],
  options?: {
    lidarRangeM?: number;
    ultrasonicRangeM?: number;
    ultrasonicTriggerM?: number;
    sensorClarityFactor?: number;
    timeSec?: number;
  }
): SensorArrayScanResult {
  const lidarRangeM = options?.lidarRangeM ?? 4.5;
  const ultrasonicRangeM = options?.ultrasonicRangeM ?? 3.2;
  const ultrasonicTriggerM = options?.ultrasonicTriggerM ?? 1.25;
  const clarity = Math.max(0.45, Math.min(1.0, options?.sensorClarityFactor ?? 1.0));
  const timeSec = options?.timeSec ?? 0;

  const beamCount = 72;
  const lidarRays: LidarRayHit[] = [];

  let frontDistM = lidarRangeM;
  let leftSectorDistM = lidarRangeM;
  let rightSectorDistM = lidarRangeM;
  let clearSteerNum = 0;
  let clearSteerDen = 0;

  const castSingleRay = (
    relRad: number,
    maxRange: number,
    beamIdx: number
  ): {
    dist: number;
    hit: boolean;
    kind: SimFieldObstacle['kind'] | 'boundary' | 'clear';
    worldAngleRad: number;
  } => {
    const worldAngleRad = roverHeadingRad + relRad;
    const dx = Math.cos(worldAngleRad);
    const dy = Math.sin(worldAngleRad);

    let bestDist = maxRange;
    let bestKind: SimFieldObstacle['kind'] | 'boundary' | 'clear' = 'clear';
    let didHit = false;

    for (const obs of obstacles) {
      const hitT = rayCircleDist(roverX, roverY, dx, dy, obs.xM, obs.yM, obs.radiusM);
      if (hitT !== null && hitT < bestDist) {
        bestDist = hitT;
        bestKind = obs.kind;
        didHit = true;
      }
    }

    // Lateral crop-corridor boundaries at y = ±FIELD_CORRIDOR_HALF_W_M
    if (Math.abs(dy) > 1e-5) {
      const wallY = dy > 0 ? FIELD_CORRIDOR_HALF_W_M : -FIELD_CORRIDOR_HALF_W_M;
      const wallT = (wallY - roverY) / dy;
      if (wallT > 0.05 && wallT < bestDist) {
        bestDist = wallT;
        bestKind = 'boundary';
        didHit = true;
      }
    }

    // Deterministic atmospheric scatter jitter scaled by weather/biome clarity
    const jitterAmp = (1 - clarity) * 0.09;
    const jitter = didHit ? Math.sin(timeSec * 3.7 + beamIdx * 1.9) * jitterAmp : 0;
    const noisyDist = Math.max(0.05, Math.min(maxRange, bestDist + jitter));
    return { dist: noisyDist, hit: didHit, kind: bestKind, worldAngleRad };
  };

  for (let i = 0; i < beamCount; i++) {
    const relAngleDeg = -180 + i * (360 / beamCount);
    const relRad = (relAngleDeg * Math.PI) / 180;
    const res = castSingleRay(relRad, lidarRangeM, i);

    const hitX = roverX + Math.cos(res.worldAngleRad) * res.dist;
    const hitY = roverY + Math.sin(res.worldAngleRad) * res.dist;
    lidarRays.push({
      relAngleDeg,
      worldAngleRad: res.worldAngleRad,
      distanceM: Number(res.dist.toFixed(2)),
      hit: res.hit,
      hitX,
      hitY,
      kind: res.kind,
    });

    if (Math.abs(relAngleDeg) <= 24) {
      frontDistM = Math.min(frontDistM, res.dist);
    } else if (relAngleDeg > 18 && relAngleDeg <= 82) {
      leftSectorDistM = Math.min(leftSectorDistM, res.dist);
    } else if (relAngleDeg < -18 && relAngleDeg >= -82) {
      rightSectorDistM = Math.min(rightSectorDistM, res.dist);
    }

    if (Math.abs(relAngleDeg) <= 78) {
      // +relRad = left side of rover, so wider clearance on left yields positive steer (+left)
      const weight = Math.pow(res.dist, 1.45);
      clearSteerNum += Math.sin(relRad) * weight;
      clearSteerDen += weight;
    }
  }

  const rawClearSteer = clearSteerDen > 0 ? (clearSteerNum / clearSteerDen) * 2.2 : 0;
  const clearSteer = Number(Math.max(-1, Math.min(1, rawClearSteer)).toFixed(3));

  // Triple-cone Ultrasonic Acoustic Sonar sweep (Left +32°, Center 0°, Right -32°)
  const buildCone = (
    sector: 'left' | 'center' | 'right',
    centerAngleDeg: number,
    halfAngleDeg: number
  ): UltrasonicConeReading => {
    let minD = ultrasonicRangeM;
    const samples = 9;
    for (let s = 0; s < samples; s++) {
      const frac = (s / (samples - 1)) * 2 - 1;
      const deg = centerAngleDeg + frac * halfAngleDeg;
      const res = castSingleRay((deg * Math.PI) / 180, ultrasonicRangeM, 100 + s);
      if (res.dist < minD) minD = res.dist;
    }
    const distanceM = Number(minD.toFixed(2));
    return {
      sector,
      centerAngleDeg,
      halfAngleDeg,
      distanceM,
      maxRangeM: ultrasonicRangeM,
      triggered: distanceM < ultrasonicTriggerM,
    };
  };

  const leftCone = buildCone('left', 32, 22);
  const centerCone = buildCone('center', 0, 20);
  const rightCone = buildCone('right', -32, 22);

  return {
    lidarRays,
    frontDistM: Number(frontDistM.toFixed(2)),
    leftSectorDistM: Number(leftSectorDistM.toFixed(2)),
    rightSectorDistM: Number(rightSectorDistM.toFixed(2)),
    clearSteer,
    ultrasonicCones: [leftCone, centerCone, rightCone],
    ultrasonicLeftDistM: leftCone.distanceM,
    ultrasonicCenterDistM: centerCone.distanceM,
    ultrasonicRightDistM: rightCone.distanceM,
  };
}

export function createAvoidanceLoopState(
  scenarioId: AvoidanceScenarioId = 'boulder_crate_row',
  envPhysics?: EffectiveEnvironmentPhysics
): AvoidanceLoopState {
  const preset =
    AVOIDANCE_SCENARIO_PRESETS.find((p) => p.id === scenarioId) ??
    AVOIDANCE_SCENARIO_PRESETS[0];
  const obstacles = preset.obstacles.map((o) => ({ ...o }));
  const roverX = 1.0;
  const roverY = preset.targetRowY;
  const roverHeadingRad = 0;
  const lastScan = simulateFieldLidarAndUltrasonic(roverX, roverY, roverHeadingRad, obstacles, {
    sensorClarityFactor: envPhysics?.sensorClarityFactor ?? 1.0,
    timeSec: 0,
  });

  return {
    scenarioId: preset.id,
    roverX,
    roverY,
    roverHeadingRad,
    targetRowY: preset.targetRowY,
    timeSec: 0,
    obstacles,
    trail: [{ xM: roverX, yM: roverY, headingRad: roverHeadingRad, avoidanceActive: false }],
    telemetry: [
      {
        timeSec: 0,
        frontDistM: lastScan.frontDistM,
        ultrasonicMinM: Math.min(
          lastScan.ultrasonicLeftDistM,
          lastScan.ultrasonicCenterDistM,
          lastScan.ultrasonicRightDistM
        ),
        crossTrackCm: 0,
        steerDeg: 0,
        speedMps: 0,
        avoidanceActive: false,
      },
    ],
    lastScan,
    lastEval: null,
    minObstacleClearanceM: lastScan.frontDistM,
    maxCrossTrackCm: 0,
    avoidanceTicks: 0,
    totalTicks: 0,
    collisionCount: 0,
    goalReached: false,
    statusNote: `Ready at row start (${preset.label}). Press Run Loop to test LiDAR + ultrasonic avoidance.`,
  };
}

export function stepAvoidanceLoopSimulation(
  state: AvoidanceLoopState,
  graph: BotLogicGraph,
  capabilities: BotHardwareCapability[],
  physics: SnapGridEngineeringReport,
  envPhysics: EffectiveEnvironmentPhysics,
  dt = 0.08
): AvoidanceLoopState {
  if (state.goalReached) return state;

  const nextTime = Number((state.timeSec + dt).toFixed(2));
  const lidarNode = graph.nodes.find((n) => n.kind === 'sensor_lidar');
  const sonarNode = graph.nodes.find((n) => n.kind === 'sensor_ultrasonic');
  const lidarRangeM = Number(lidarNode?.params.scanRangeM ?? 4.5);
  const sonarRangeM = Number(sonarNode?.params.maxRangeM ?? 3.2);
  const sonarTrigM = Number(sonarNode?.params.minTriggerM ?? 1.25);

  const scan = simulateFieldLidarAndUltrasonic(
    state.roverX,
    state.roverY,
    state.roverHeadingRad,
    state.obstacles,
    {
      lidarRangeM,
      ultrasonicRangeM: sonarRangeM,
      ultrasonicTriggerM: sonarTrigM,
      sensorClarityFactor: envPhysics.sensorClarityFactor,
      timeSec: nextTime,
    }
  );

  const crossTrackErrM = state.roverY - state.targetRowY;
  const headingErrRad = normalizeAngle(state.roverHeadingRad - 0);

  const sensorFrame: SensorRuntimeFrame = {
    timeSec: nextTime,
    batteryPct: 86,
    speedMps: Math.max(0.4, physics.topSpeedMps * 0.65),
    weedDetected: false,
    weedOffsetX: 0,
    weedConfidencePct: Math.round(90 * envPhysics.sensorClarityFactor),
    frontObstacleDistM: scan.frontDistM,
    clearSteer: scan.clearSteer,
    leftSectorDistM: scan.leftSectorDistM,
    rightSectorDistM: scan.rightSectorDistM,
    ultrasonicLeftDistM: scan.ultrasonicLeftDistM,
    ultrasonicCenterDistM: scan.ultrasonicCenterDistM,
    ultrasonicRightDistM: scan.ultrasonicRightDistM,
    crossTrackErrorM: crossTrackErrM,
    headingErrorRad: headingErrRad,
    intruderAlert: false,
    intruderBearing: 0,
    soilMoisturePct: 45,
    cropReady: false,
    slopeDeg: envPhysics.slopeDeg,
  };

  const logicEval = evaluateBotLogicGraph(graph, capabilities, sensorFrame);

  // Differential / Ackermann rover kinematics
  const baseTopSpeed = Math.max(0.85, Math.min(2.6, physics.topSpeedMps || 1.4));
  const gripFactor = 0.58 + 0.42 * Math.min(1, envPhysics.tractionMultiplier);
  const driveSpeedMps = logicEval.axleThrottle * baseTopSpeed * gripFactor;
  const steerYawRate = logicEval.steerNorm * 1.42 * gripFactor;

  const nextHeading = normalizeAngle(state.roverHeadingRad + steerYawRate * dt);
  const nextX = Math.max(
    0.4,
    Math.min(FIELD_CORRIDOR_LENGTH_M - 0.5, state.roverX + Math.cos(nextHeading) * driveSpeedMps * dt)
  );
  const nextY = Math.max(
    -FIELD_CORRIDOR_HALF_W_M + 0.25,
    Math.min(FIELD_CORRIDOR_HALF_W_M - 0.25, state.roverY + Math.sin(nextHeading) * driveSpeedMps * dt)
  );

  // Compute nearest physical hull-to-obstacle clearance & check bumper collisions
  let hullClearanceM = scan.frontDistM;
  let collidedThisStep = false;
  for (const obs of state.obstacles) {
    const edgeGap = Math.hypot(nextX - obs.xM, nextY - obs.yM) - obs.radiusM - ROVER_RADIUS_M;
    if (edgeGap < hullClearanceM) hullClearanceM = edgeGap;
    if (edgeGap <= 0) collidedThisStep = true;
  }

  const nextCrossTrackCm = Math.round(Math.abs(nextY - state.targetRowY) * 100);
  const nextGoalReached = nextX >= FIELD_GOAL_X_M;
  const avoidanceActive = logicEval.avoidanceActive;
  const ultrasonicMinM = Math.min(
    scan.ultrasonicLeftDistM,
    scan.ultrasonicCenterDistM,
    scan.ultrasonicRightDistM
  );

  const trail =
    state.trail.length === 0 ||
    Math.hypot(
      nextX - state.trail[state.trail.length - 1].xM,
      nextY - state.trail[state.trail.length - 1].yM
    ) >= 0.1
      ? [
          ...state.trail.slice(-260),
          {
            xM: Number(nextX.toFixed(3)),
            yM: Number(nextY.toFixed(3)),
            headingRad: nextHeading,
            avoidanceActive,
          },
        ]
      : state.trail;

  const telemetry = [
    ...state.telemetry.slice(-119),
    {
      timeSec: nextTime,
      frontDistM: scan.frontDistM,
      ultrasonicMinM: Number(ultrasonicMinM.toFixed(2)),
      crossTrackCm: nextCrossTrackCm,
      steerDeg: Number((logicEval.steerNorm * 35).toFixed(1)),
      speedMps: Number(Math.abs(driveSpeedMps).toFixed(2)),
      avoidanceActive,
    },
  ];

  const statusNote = nextGoalReached
    ? `Goal reached in ${nextTime.toFixed(1)}s · ${state.collisionCount} collision(s) · Max row offset ${Math.max(state.maxCrossTrackCm, nextCrossTrackCm)} cm.`
    : collidedThisStep
    ? `Bumper impact detected! Check LiDAR/Ultrasonic wiring or safetyDistM.`
    : avoidanceActive
    ? `Path correction active (Front ${scan.frontDistM.toFixed(2)} m · Sonar min ${ultrasonicMinM.toFixed(2)} m · Steer ${(logicEval.steerNorm * 35).toFixed(0)}°).`
    : `Nominal row tracking (Offset ${nextCrossTrackCm} cm · Speed ${Math.abs(driveSpeedMps).toFixed(2)} m/s).`;

  return {
    ...state,
    roverX: nextX,
    roverY: nextY,
    roverHeadingRad: nextHeading,
    timeSec: nextTime,
    trail,
    telemetry,
    lastScan: scan,
    lastEval: logicEval,
    minObstacleClearanceM: Number(
      Math.max(0, Math.min(state.minObstacleClearanceM, hullClearanceM)).toFixed(2)
    ),
    maxCrossTrackCm: Math.max(state.maxCrossTrackCm, nextCrossTrackCm),
    avoidanceTicks: state.avoidanceTicks + (avoidanceActive ? 1 : 0),
    totalTicks: state.totalTicks + 1,
    collisionCount: state.collisionCount + (collidedThisStep ? 1 : 0),
    goalReached: nextGoalReached,
    statusNote,
  };
}

export function runAvoidanceLoopBatch(
  scenarioId: AvoidanceScenarioId,
  graph: BotLogicGraph,
  capabilities: BotHardwareCapability[],
  physics: SnapGridEngineeringReport,
  envPhysics: EffectiveEnvironmentPhysics,
  maxSteps = 220,
  dt = 0.08
): AvoidanceLoopState {
  let sim = createAvoidanceLoopState(scenarioId, envPhysics);
  for (let i = 0; i < maxSteps; i++) {
    sim = stepAvoidanceLoopSimulation(sim, graph, capabilities, physics, envPhysics, dt);
    if (sim.goalReached) break;
  }
  return sim;
}
