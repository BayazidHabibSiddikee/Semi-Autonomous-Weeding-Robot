import { FleetDigitalTwinSnapshot } from './fleetNetworkSimulator';
import { getCellWorldBounds } from './gridPathfinder';
import { FieldObstacle3D, FieldPlant3D } from './types';
import {
  AQUACULTURE_PONDS,
  CHARGING_STATION_BOUNDS,
  CONTROL_CENTER_BOUNDS,
  HERO_FIELD_OFFSET,
} from './worldLayout';

export type LidarTargetCategory =
  | 'solid_hazard'
  | 'mud_zone'
  | 'dynamic_hazard'
  | 'fleet_unit'
  | 'structure'
  | 'pond_bank'
  | 'crop_row';

export type LidarAlertSeverity = 'critical' | 'warning' | 'caution';

export interface LidarScanPoint {
  beamIdx: number;
  worldAngleRad: number;
  relBearingDeg: number; // -180..180 relative to rover nose (+ = right, - = left)
  distanceM: number;
  localForwardM: number;
  localRightM: number;
  worldX: number;
  worldZ: number;
  category: LidarTargetCategory;
  severity: LidarAlertSeverity;
  intensity: number; // 0.25..1.0
  targetId: string;
  label: string;
}

export interface LidarProximityAlert {
  id: string;
  label: string;
  category: LidarTargetCategory;
  severity: LidarAlertSeverity;
  distanceM: number;
  edgeDistanceM: number;
  relBearingDeg: number; // -180..180 (+ right, - left)
  localForwardM: number;
  localRightM: number;
  worldX: number;
  worldZ: number;
  quadrant: string;
}

export interface LidarScanFrame {
  points: LidarScanPoint[];
  alerts: LidarProximityAlert[];
  nearestAlert: LidarProximityAlert | null;
  criticalCount: number;
  warningCount: number;
  totalPoints: number;
  rangeM: number;
  heroWorldX: number;
  heroWorldZ: number;
  heroHeadingRad: number;
}

interface CircleTarget {
  id: string;
  label: string;
  category: LidarTargetCategory;
  x: number;
  z: number;
  radius: number;
  intensity: number;
}

interface BoxTarget {
  id: string;
  label: string;
  category: LidarTargetCategory;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  intensity: number;
}

function intersectRayCircle(
  ox: number,
  oz: number,
  dx: number,
  dz: number,
  cx: number,
  cz: number,
  r: number
): number | null {
  const fx = ox - cx;
  const fz = oz - cz;
  const b = 2 * (fx * dx + fz * dz);
  const c = fx * fx + fz * fz - r * r;
  if (c <= 0) {
    // Origin inside or on circle edge: return small surface return
    return 0.08;
  }
  const disc = b * b - 4 * c;
  if (disc < 0) return null;
  const sqrtD = Math.sqrt(disc);
  const t1 = (-b - sqrtD) * 0.5;
  const t2 = (-b + sqrtD) * 0.5;
  if (t1 >= 0.04) return t1;
  if (t2 >= 0.04) return t2;
  return null;
}

function intersectRayAABB(
  ox: number,
  oz: number,
  dx: number,
  dz: number,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number
): number | null {
  let tmin = -Infinity;
  let tmax = Infinity;

  if (Math.abs(dx) < 1e-8) {
    if (ox < minX || ox > maxX) return null;
  } else {
    const invDx = 1 / dx;
    let t1 = (minX - ox) * invDx;
    let t2 = (maxX - ox) * invDx;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  if (Math.abs(dz) < 1e-8) {
    if (oz < minZ || oz > maxZ) return null;
  } else {
    const invDz = 1 / dz;
    let t1 = (minZ - oz) * invDz;
    let t2 = (maxZ - oz) * invDz;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  if (tmax < 0.04) return null;
  return tmin >= 0.04 ? tmin : 0.08;
}

function closestPointOnAABB(
  px: number,
  pz: number,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number
): { x: number; z: number } {
  return {
    x: Math.max(minX, Math.min(maxX, px)),
    z: Math.max(minZ, Math.min(maxZ, pz)),
  };
}

function formatBearingQuadrant(relBearingDeg: number): string {
  const b = ((relBearingDeg % 360) + 360) % 360;
  if (b < 22.5 || b >= 337.5) return 'FWD';
  if (b < 67.5) return 'FWD-R';
  if (b < 112.5) return 'RIGHT';
  if (b < 157.5) return 'REAR-R';
  if (b < 202.5) return 'REAR';
  if (b < 247.5) return 'REAR-L';
  if (b < 292.5) return 'LEFT';
  return 'FWD-L';
}

function classifySeverity(
  edgeDistM: number,
  category: LidarTargetCategory
): LidarAlertSeverity {
  if (category === 'crop_row') {
    return edgeDistM <= 0.32 ? 'warning' : 'caution';
  }
  if (category === 'mud_zone') {
    return edgeDistM <= 0.35 ? 'critical' : edgeDistM <= 0.95 ? 'warning' : 'caution';
  }
  if (edgeDistM <= 0.58) return 'critical';
  if (edgeDistM <= 1.35) return 'warning';
  return 'caution';
}

export interface ScanLidarOptions {
  heroEngineX: number;
  heroEngineZ: number;
  heroHeadingRad: number;
  obstacles: FieldObstacle3D[];
  crops: FieldPlant3D[];
  fleetSnapshot: FleetDigitalTwinSnapshot;
  rangeM: number;
  includeCrops: boolean;
  beamCount?: number;
  roverRadiusM?: number;
}

export function scanLidarPointCloud360(opts: ScanLidarOptions): LidarScanFrame {
  const {
    heroEngineX,
    heroEngineZ,
    heroHeadingRad,
    obstacles,
    crops,
    fleetSnapshot,
    rangeM,
    includeCrops,
    beamCount = 240,
    roverRadiusM = 0.16,
  } = opts;

  const ox = HERO_FIELD_OFFSET.x + heroEngineX;
  const oz = HERO_FIELD_OFFSET.z + heroEngineZ;
  const cosH = Math.cos(heroHeadingRad);
  const sinH = Math.sin(heroHeadingRad);

  const circles: CircleTarget[] = [];
  const boxes: BoxTarget[] = [];
  const alerts: LidarProximityAlert[] = [];

  const toLocal = (wx: number, wz: number) => {
    const dx = wx - ox;
    const dz = wz - oz;
    return {
      fwd: dx * cosH - dz * sinH,
      right: dx * sinH + dz * cosH,
    };
  };

  // 1. Active Hero Field Obstacles (rocks, harvest crates, wet mud slip zones)
  for (const obs of obstacles) {
    if (!obs.active) continue;
    const wx = HERO_FIELD_OFFSET.x + obs.x;
    const wz = HERO_FIELD_OFFSET.z + obs.z;
    const centerDist = Math.hypot(wx - ox, wz - oz);
    if (centerDist - obs.radius > rangeM) continue;

    const category: LidarTargetCategory = obs.kind === 'mud' ? 'mud_zone' : 'solid_hazard';
    const label =
      obs.kind === 'rock'
        ? 'Field Boulder'
        : obs.kind === 'crate'
        ? 'Harvest Crate'
        : 'Mud Slip Zone';

    circles.push({
      id: `obs-${obs.id}`,
      label,
      category,
      x: wx,
      z: wz,
      radius: obs.radius,
      intensity: obs.kind === 'mud' ? 0.68 : 0.98,
    });

    const edgeDistM = Math.max(0.02, centerDist - obs.radius - roverRadiusM);
    const loc = toLocal(wx, wz);
    const relBearingDeg = Number(((Math.atan2(loc.right, loc.fwd) * 180) / Math.PI).toFixed(0));
    alerts.push({
      id: `obs-${obs.id}`,
      label,
      category,
      severity: classifySeverity(edgeDistM, category),
      distanceM: Number(centerDist.toFixed(2)),
      edgeDistanceM: Number(edgeDistM.toFixed(2)),
      relBearingDeg,
      localForwardM: loc.fwd,
      localRightM: loc.right,
      worldX: wx,
      worldZ: wz,
      quadrant: formatBearingQuadrant(relBearingDeg),
    });
  }

  // 2. Estate Static Barriers (from Control Center / Obstacle Map grid)
  for (const barrier of fleetSnapshot.static_barriers) {
    const b = getCellWorldBounds(barrier.col, barrier.row);
    const closest = closestPointOnAABB(ox, oz, b.minX, b.maxX, b.minZ, b.maxZ);
    const edgeDist = Math.hypot(closest.x - ox, closest.z - oz);
    if (edgeDist > rangeM) continue;

    const label =
      barrier.kind === 'trench'
        ? 'Drainage Trench'
        : barrier.kind === 'fence'
        ? 'Perimeter Fence'
        : 'Mapped Stone Barrier';
    boxes.push({
      id: `bar-${barrier.col}-${barrier.row}`,
      label,
      category: 'solid_hazard',
      minX: b.minX,
      maxX: b.maxX,
      minZ: b.minZ,
      maxZ: b.maxZ,
      intensity: 0.94,
    });

    const edgeDistM = Math.max(0.02, edgeDist - roverRadiusM);
    const loc = toLocal(closest.x, closest.z);
    const relBearingDeg = Number(((Math.atan2(loc.right, loc.fwd) * 180) / Math.PI).toFixed(0));
    alerts.push({
      id: `bar-${barrier.col}-${barrier.row}`,
      label,
      category: 'solid_hazard',
      severity: classifySeverity(edgeDistM, 'solid_hazard'),
      distanceM: Number(edgeDist.toFixed(2)),
      edgeDistanceM: Number(edgeDistM.toFixed(2)),
      relBearingDeg,
      localForwardM: loc.fwd,
      localRightM: loc.right,
      worldX: closest.x,
      worldZ: closest.z,
      quadrant: formatBearingQuadrant(relBearingDeg),
    });
  }

  // 3. Estate Dynamic Obstacles
  for (const dyn of fleetSnapshot.dynamic_obstacles) {
    const b = getCellWorldBounds(dyn.col, dyn.row);
    const closest = closestPointOnAABB(ox, oz, b.minX, b.maxX, b.minZ, b.maxZ);
    const edgeDist = Math.hypot(closest.x - ox, closest.z - oz);
    if (edgeDist > rangeM) continue;

    const label = `Dynamic Hazard (${dyn.kind})`;
    boxes.push({
      id: dyn.id,
      label,
      category: 'dynamic_hazard',
      minX: b.minX,
      maxX: b.maxX,
      minZ: b.minZ,
      maxZ: b.maxZ,
      intensity: 0.96,
    });

    const edgeDistM = Math.max(0.02, edgeDist - roverRadiusM);
    const loc = toLocal(closest.x, closest.z);
    const relBearingDeg = Number(((Math.atan2(loc.right, loc.fwd) * 180) / Math.PI).toFixed(0));
    alerts.push({
      id: dyn.id,
      label,
      category: 'dynamic_hazard',
      severity: classifySeverity(edgeDistM, 'dynamic_hazard'),
      distanceM: Number(edgeDist.toFixed(2)),
      edgeDistanceM: Number(edgeDistM.toFixed(2)),
      relBearingDeg,
      localForwardM: loc.fwd,
      localRightM: loc.right,
      worldX: closest.x,
      worldZ: closest.z,
      quadrant: formatBearingQuadrant(relBearingDeg),
    });
  }

  // 4. Nearby Peer Fleet Robots (excluding hero rover-01)
  for (const node of fleetSnapshot.nodes) {
    if (node.device_id === 'rover-01') continue;
    const nx = node.payload.world_pose.x_m;
    const nz = node.payload.world_pose.z_m;
    const radius = node.role === 'transport' ? 0.36 : 0.24;
    const centerDist = Math.hypot(nx - ox, nz - oz);
    if (centerDist - radius > rangeM) continue;

    const label = `${node.device_id} (${node.role.replace('_', ' ')})`;
    circles.push({
      id: `bot-${node.device_id}`,
      label,
      category: 'fleet_unit',
      x: nx,
      z: nz,
      radius,
      intensity: 0.88,
    });

    const edgeDistM = Math.max(0.02, centerDist - radius - roverRadiusM);
    const loc = toLocal(nx, nz);
    const relBearingDeg = Number(((Math.atan2(loc.right, loc.fwd) * 180) / Math.PI).toFixed(0));
    alerts.push({
      id: `bot-${node.device_id}`,
      label,
      category: 'fleet_unit',
      severity: classifySeverity(edgeDistM, 'fleet_unit'),
      distanceM: Number(centerDist.toFixed(2)),
      edgeDistanceM: Number(edgeDistM.toFixed(2)),
      relBearingDeg,
      localForwardM: loc.fwd,
      localRightM: loc.right,
      worldX: nx,
      worldZ: nz,
      quadrant: formatBearingQuadrant(relBearingDeg),
    });
  }

  // 5. Major Estate Structures (Control Center, Solar Charging Canopy) & Aquaculture Ponds
  const staticStructures: Array<{
    id: string;
    label: string;
    category: LidarTargetCategory;
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
  }> = [
    {
      id: 'ctrl-center',
      label: 'Control Center Building',
      category: 'structure',
      minX: -CONTROL_CENTER_BOUNDS.halfW,
      maxX: CONTROL_CENTER_BOUNDS.halfW,
      minZ: -CONTROL_CENTER_BOUNDS.halfD,
      maxZ: CONTROL_CENTER_BOUNDS.halfD,
    },
    {
      id: 'solar-station',
      label: 'Solar Charging Canopy',
      category: 'structure',
      minX: CHARGING_STATION_BOUNDS.centerX - CHARGING_STATION_BOUNDS.halfW,
      maxX: CHARGING_STATION_BOUNDS.centerX + CHARGING_STATION_BOUNDS.halfW,
      minZ: CHARGING_STATION_BOUNDS.centerZ - CHARGING_STATION_BOUNDS.halfD,
      maxZ: CHARGING_STATION_BOUNDS.centerZ + CHARGING_STATION_BOUNDS.halfD,
    },
    ...AQUACULTURE_PONDS.map((p) => ({
      id: `pond-${p.id}`,
      label: `${p.shortLabel} Bank`,
      category: 'pond_bank' as const,
      minX: p.centerX - p.halfW,
      maxX: p.centerX + p.halfW,
      minZ: p.centerZ - p.halfD,
      maxZ: p.centerZ + p.halfD,
    })),
  ];

  for (const s of staticStructures) {
    const closest = closestPointOnAABB(ox, oz, s.minX, s.maxX, s.minZ, s.maxZ);
    const edgeDist = Math.hypot(closest.x - ox, closest.z - oz);
    if (edgeDist > rangeM) continue;

    boxes.push({
      id: s.id,
      label: s.label,
      category: s.category,
      minX: s.minX,
      maxX: s.maxX,
      minZ: s.minZ,
      maxZ: s.maxZ,
      intensity: 0.82,
    });

    const edgeDistM = Math.max(0.02, edgeDist - roverRadiusM);
    const loc = toLocal(closest.x, closest.z);
    const relBearingDeg = Number(((Math.atan2(loc.right, loc.fwd) * 180) / Math.PI).toFixed(0));
    alerts.push({
      id: s.id,
      label: s.label,
      category: s.category,
      severity: classifySeverity(edgeDistM, s.category),
      distanceM: Number(edgeDist.toFixed(2)),
      edgeDistanceM: Number(edgeDistM.toFixed(2)),
      relBearingDeg,
      localForwardM: loc.fwd,
      localRightM: loc.right,
      worldX: closest.x,
      worldZ: closest.z,
      quadrant: formatBearingQuadrant(relBearingDeg),
    });
  }

  // 6. Optional Crop Row Stem Echoes (distinguished as low-priority green canopy scatter)
  if (includeCrops) {
    for (const c of crops) {
      const wx = HERO_FIELD_OFFSET.x + c.x;
      const wz = HERO_FIELD_OFFSET.z + c.z;
      const dist = Math.hypot(wx - ox, wz - oz);
      if (dist > rangeM) continue;
      circles.push({
        id: `crop-${c.id}`,
        label: 'Crop Stem',
        category: 'crop_row',
        x: wx,
        z: wz,
        radius: 0.045,
        intensity: 0.45,
      });
    }
  }

  // 360° Raycast Sweep across beamCount angular bins
  const points: LidarScanPoint[] = [];
  for (let b = 0; b < beamCount; b++) {
    const relRad = (b / beamCount) * Math.PI * 2 - Math.PI; // -PI..PI relative to rover forward
    const worldAngleRad = heroHeadingRad - relRad; // world direction (+relRad = clockwise right)
    const dx = Math.cos(worldAngleRad);
    const dz = -Math.sin(worldAngleRad);

    let bestDist = Infinity;
    let bestTarget: {
      id: string;
      label: string;
      category: LidarTargetCategory;
      intensity: number;
    } | null = null;

    for (const c of circles) {
      const hitT = intersectRayCircle(ox, oz, dx, dz, c.x, c.z, c.radius);
      if (hitT !== null && hitT <= rangeM && hitT < bestDist) {
        bestDist = hitT;
        bestTarget = c;
      }
    }

    for (const box of boxes) {
      const hitT = intersectRayAABB(ox, oz, dx, dz, box.minX, box.maxX, box.minZ, box.maxZ);
      if (hitT !== null && hitT <= rangeM && hitT < bestDist) {
        bestDist = hitT;
        bestTarget = box;
      }
    }

    if (bestTarget && bestDist <= rangeM) {
      const hitX = ox + dx * bestDist;
      const hitZ = oz + dz * bestDist;
      const loc = toLocal(hitX, hitZ);
      const relBearingDeg = Number(((relRad * 180) / Math.PI).toFixed(1));
      const edgeDistM = Math.max(0.02, bestDist - roverRadiusM);
      points.push({
        beamIdx: b,
        worldAngleRad,
        relBearingDeg,
        distanceM: Number(bestDist.toFixed(2)),
        localForwardM: loc.fwd,
        localRightM: loc.right,
        worldX: hitX,
        worldZ: hitZ,
        category: bestTarget.category,
        severity: classifySeverity(edgeDistM, bestTarget.category),
        intensity: bestTarget.intensity,
        targetId: bestTarget.id,
        label: bestTarget.label,
      });
    }
  }

  alerts.sort((a, b) => a.edgeDistanceM - b.edgeDistanceM);

  const criticalCount = alerts.filter((a) => a.severity === 'critical').length;
  const warningCount = alerts.filter((a) => a.severity === 'warning').length;

  return {
    points,
    alerts,
    nearestAlert: alerts[0] ?? null,
    criticalCount,
    warningCount,
    totalPoints: points.length,
    rangeM,
    heroWorldX: ox,
    heroWorldZ: oz,
    heroHeadingRad,
  };
}
