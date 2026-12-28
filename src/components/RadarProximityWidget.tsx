import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Compass,
  Crosshair,
  Radar,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { FleetDigitalTwinSnapshot } from '../game/fleetNetworkSimulator';
import { gridCellToWorld } from '../game/gridPathfinder';
import {
  AQUACULTURE_FEED_SILO,
  AQUACULTURE_PONDS,
  CHARGING_STATION_BOUNDS,
  CONTROL_CENTER_BOUNDS,
  ESTATE_HALF_X,
  ESTATE_HALF_Z,
} from '../game/worldLayout';

interface RadarProximityWidgetProps {
  snapshot: FleetDigitalTwinSnapshot;
  selectedBotId: string;
  onSelectBot: (deviceId: string) => void;
  estopActive: boolean;
}

type ObstacleCategory = 'dynamic' | 'barrier' | 'peer' | 'structure';
type CategoryFilter = 'all' | ObstacleCategory;
type RadarOrientation = 'heading_up' | 'north_up';
type ScopeRadiusM = 12 | 18 | 24 | 36;
type CollisionTier = 'critical' | 'caution' | 'clear';

interface RadarContact {
  id: string;
  label: string;
  shortLabel: string;
  category: ObstacleCategory;
  subKind: string;
  worldX: number;
  worldZ: number;
  distanceM: number;
  bearingDeg: number; // 0 = top of scope (Heading-Up: forward; North-Up: North)
  inLidarFov: boolean;
  tier: CollisionTier;
  relX: number; // +right on radar scope (meters)
  relY: number; // +down on radar scope (meters); negative is up (0 deg)
}

const SVG_SIZE = 360;
const CENTER = SVG_SIZE / 2;
const SCOPE_PX_RADIUS = 136;

function formatShortPeerId(deviceId: string): string {
  return deviceId
    .replace('rover-0', 'R')
    .replace('rover-', 'R')
    .replace('scout-0', 'S')
    .replace('scout-', 'S')
    .replace('pest-0', 'P')
    .replace('pest-', 'P')
    .replace('aqua-0', 'A')
    .replace('aqua-', 'A')
    .replace('cargo-0', 'T')
    .replace('cargo-', 'T');
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function getTierColor(tier: CollisionTier): string {
  if (tier === 'critical') return '#EF4444';
  if (tier === 'caution') return '#F59E0B';
  return '#10B981';
}

function getCategoryColor(cat: ObstacleCategory): string {
  if (cat === 'dynamic') return '#FB7185';
  if (cat === 'barrier') return '#F97316';
  if (cat === 'peer') return '#38BDF8';
  return '#94A3B8';
}

function computeContactsForBot(
  egoNode: FleetDigitalTwinSnapshot['nodes'][number],
  snapshot: FleetDigitalTwinSnapshot,
  orientation: RadarOrientation,
  criticalThresholdM: number,
  cautionThresholdM: number
): RadarContact[] {
  const rx = egoNode.payload.world_pose.x_m;
  const rz = egoNode.payload.world_pose.z_m;
  const h = egoNode.payload.world_pose.heading_rad;
  const halfFov = ((snapshot.lidar.fovDeg || 360) * Math.PI) / 360;
  const lidarOn = snapshot.lidar.enabled && egoNode.lidar_enabled;

  const projectPoint = (
    tx: number,
    tz: number,
    edgeSubtractM: number
  ): {
    distanceM: number;
    bearingDeg: number;
    inLidarFov: boolean;
    relX: number;
    relY: number;
  } => {
    const dx = tx - rx;
    const dz = tz - rz;
    const rawDist = Math.hypot(dx, dz);
    const distanceM = Number(Math.max(0.15, rawDist - edgeSubtractM).toFixed(2));

    // Rover-relative coordinates (always used for true LiDAR FOV check)
    const fwdDist = dx * Math.cos(h) - dz * Math.sin(h);
    const rightDist = dx * Math.sin(h) + dz * Math.cos(h);
    const relAngle = Math.abs(Math.atan2(rightDist, fwdDist));
    const inLidarFov = lidarOn && (snapshot.lidar.fovDeg >= 360 || relAngle <= halfFov + 0.02);

    // Scope display coordinates
    let scopeX = rightDist;
    let scopeY = -fwdDist; // up on radar = negative SVG y
    if (orientation === 'north_up') {
      scopeX = dx; // East (+x) is right
      scopeY = dz; // North (-z) is up (-y)
    }
    const bearingDeg = Math.round(((Math.atan2(scopeX, -scopeY) * 180) / Math.PI + 360) % 360);
    // Re-scale display vector slightly if edgeSubtractM shifted center vs surface
    const scale = rawDist > 1e-4 ? distanceM / rawDist : 1;

    return {
      distanceM,
      bearingDeg,
      inLidarFov,
      relX: scopeX * scale,
      relY: scopeY * scale,
    };
  };

  const tierForDist = (d: number): CollisionTier => {
    if (d <= criticalThresholdM) return 'critical';
    if (d <= cautionThresholdM) return 'caution';
    return 'clear';
  };

  const contacts: RadarContact[] = [];

  // 1. Dynamic Moving Obstacles (livestock, tractors, field crew, irrigation rigs)
  for (const dyn of snapshot.dynamic_obstacles) {
    const p = projectPoint(dyn.xM, dyn.zM, 0.55);
    const kindLabels = {
      vehicle: { label: 'Field vehicle', short: 'VEH' },
      wildlife: { label: 'Wildlife', short: 'WILD' },
      equipment: { label: 'Farm equipment', short: 'RIG' },
    } as const;
    const display = kindLabels[dyn.kind];
    contacts.push({
      id: `dyn-${dyn.id}`,
      label: display.label,
      shortLabel: display.short,
      category: 'dynamic',
      subKind: dyn.kind,
      worldX: dyn.xM,
      worldZ: dyn.zM,
      ...p,
      tier: tierForDist(p.distanceM),
    });
  }

  // 2. Static Obstacle Grid Barriers (barriers, trenches, fences)
  for (const bar of snapshot.static_barriers) {
    const wc = gridCellToWorld(bar.col, bar.row);
    const p = projectPoint(wc.xM, wc.zM, 0.65);
    contacts.push({
      id: `bar-${bar.col}-${bar.row}`,
      label: `${bar.kind.charAt(0).toUpperCase()}${bar.kind.slice(1)} (${bar.col},${bar.row})`,
      shortLabel: bar.kind === 'trench' ? 'TRN' : bar.kind === 'fence' ? 'FNC' : 'BAR',
      category: 'barrier',
      subKind: bar.kind,
      worldX: wc.xM,
      worldZ: wc.zM,
      ...p,
      tier: tierForDist(p.distanceM),
    });
  }

  // 3. Peer Fleet Robots
  for (const peer of snapshot.nodes) {
    if (peer.device_id === egoNode.device_id) continue;
    const p = projectPoint(peer.payload.world_pose.x_m, peer.payload.world_pose.z_m, 0.45);
    contacts.push({
      id: `peer-${peer.device_id}`,
      label: `${peer.device_id} (${peer.role.replace('_', ' ')})`,
      shortLabel: formatShortPeerId(peer.device_id),
      category: 'peer',
      subKind: peer.payload.recharging ? 'charging' : peer.role.replace('_', ' '),
      worldX: peer.payload.world_pose.x_m,
      worldZ: peer.payload.world_pose.z_m,
      ...p,
      tier: tierForDist(p.distanceM),
    });
  }

  // 4. Permanent Estate Structures & Water Hazards (closest surface point)
  const rectStructures: Array<{
    id: string;
    label: string;
    shortLabel: string;
    subKind: string;
    cx: number;
    cz: number;
    hw: number;
    hd: number;
  }> = [
    {
      id: 'struct-hub',
      label: 'Control Center Building',
      shortLabel: 'HUB',
      subKind: 'structure',
      cx: 0,
      cz: 0,
      hw: CONTROL_CENTER_BOUNDS.halfW,
      hd: CONTROL_CENTER_BOUNDS.halfD,
    },
    {
      id: 'struct-chg',
      label: 'Charging Station Canopy',
      shortLabel: 'CHG',
      subKind: 'structure',
      cx: CHARGING_STATION_BOUNDS.centerX,
      cz: CHARGING_STATION_BOUNDS.centerZ,
      hw: CHARGING_STATION_BOUNDS.halfW,
      hd: CHARGING_STATION_BOUNDS.halfD,
    },
    {
      id: 'struct-silo',
      label: 'Aquaculture Feed Silo',
      shortLabel: 'SILO',
      subKind: 'structure',
      cx: AQUACULTURE_FEED_SILO.centerX,
      cz: AQUACULTURE_FEED_SILO.centerZ,
      hw: AQUACULTURE_FEED_SILO.halfW,
      hd: AQUACULTURE_FEED_SILO.halfD,
    },
    ...AQUACULTURE_PONDS.map((pond) => ({
      id: `struct-${pond.id}`,
      label: pond.label,
      shortLabel: pond.shortLabel,
      subKind: 'water hazard',
      cx: pond.centerX,
      cz: pond.centerZ,
      hw: pond.halfW,
      hd: pond.halfD,
    })),
  ];

  for (const s of rectStructures) {
    const edgeX = clamp(rx, s.cx - s.hw, s.cx + s.hw);
    const edgeZ = clamp(rz, s.cz - s.hd, s.cz + s.hd);
    const p = projectPoint(edgeX, edgeZ, 0.15);
    contacts.push({
      id: s.id,
      label: s.label,
      shortLabel: s.shortLabel,
      category: 'structure',
      subKind: s.subKind,
      worldX: edgeX,
      worldZ: edgeZ,
      ...p,
      tier: tierForDist(p.distanceM),
    });
  }

  // Nearest perimeter fence point (only add closest boundary wall)
  const fenceDistances = [
    { label: 'East Estate Fence', fx: ESTATE_HALF_X, fz: rz, d: Math.abs(ESTATE_HALF_X - rx) },
    { label: 'West Estate Fence', fx: -ESTATE_HALF_X, fz: rz, d: Math.abs(rx + ESTATE_HALF_X) },
    { label: 'South Estate Fence', fx: rx, fz: ESTATE_HALF_Z, d: Math.abs(ESTATE_HALF_Z - rz) },
    { label: 'North Estate Fence', fx: rx, fz: -ESTATE_HALF_Z, d: Math.abs(rz + ESTATE_HALF_Z) },
  ].sort((a, b) => a.d - b.d);
  const nearestFence = fenceDistances[0];
  if (nearestFence) {
    const p = projectPoint(nearestFence.fx, nearestFence.fz, 0.1);
    contacts.push({
      id: 'struct-fence',
      label: nearestFence.label,
      shortLabel: 'WALL',
      category: 'structure',
      subKind: 'perimeter',
      worldX: nearestFence.fx,
      worldZ: nearestFence.fz,
      ...p,
      tier: tierForDist(p.distanceM),
    });
  }

  return contacts.sort((a, b) => a.distanceM - b.distanceM);
}

export const RadarProximityWidget: React.FC<RadarProximityWidgetProps> = ({
  snapshot,
  selectedBotId,
  onSelectBot,
  estopActive,
}) => {
  const [orientation, setOrientation] = useState<RadarOrientation>('heading_up');
  const [scopeRadiusM, setScopeRadiusM] = useState<ScopeRadiusM>(18);
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [criticalThresholdM, setCriticalThresholdM] = useState<number>(2.5);
  const [cautionThresholdM, setCautionThresholdM] = useState<number>(6.0);
  const [inspectedContactId, setInspectedContactId] = useState<string | null>(null);
  const [hoveredContactId, setHoveredContactId] = useState<string | null>(null);
  const [sweepDeg, setSweepDeg] = useState<number>(0);

  const sweepRafRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number>(0);

  const egoNode = useMemo(
    () => snapshot.nodes.find((n) => n.device_id === selectedBotId) ?? snapshot.nodes[0],
    [selectedBotId, snapshot.nodes]
  );

  const lidarEnabled = Boolean(
    snapshot.lidar.enabled && egoNode?.lidar_enabled && !estopActive
  );
  const effectiveLidarReachM = useMemo(
    () =>
      lidarEnabled
        ? Number((snapshot.lidar.rangeM * snapshot.weather.lidar_range_factor).toFixed(1))
        : 0,
    [lidarEnabled, snapshot.lidar.rangeM, snapshot.weather.lidar_range_factor]
  );

  // Smooth radar sweep rotation synchronized to LiDAR scanHz
  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion || !lidarEnabled) {
      if (sweepRafRef.current) cancelAnimationFrame(sweepRafRef.current);
      return;
    }

    lastFrameTimeRef.current = performance.now();
    const degPerSec = clamp((snapshot.lidar.scanHz || 10) * 18, 90, 260);
    const animate = (now: number) => {
      const dt = Math.min(0.08, Math.max(0.001, (now - lastFrameTimeRef.current) / 1000));
      lastFrameTimeRef.current = now;
      setSweepDeg((prev) => (prev + degPerSec * dt) % 360);
      sweepRafRef.current = requestAnimationFrame(animate);
    };
    sweepRafRef.current = requestAnimationFrame(animate);
    return () => {
      if (sweepRafRef.current) cancelAnimationFrame(sweepRafRef.current);
    };
  }, [lidarEnabled, snapshot.lidar.scanHz]);

  const allContacts = useMemo(() => {
    if (!egoNode) return [];
    return computeContactsForBot(
      egoNode,
      snapshot,
      orientation,
      criticalThresholdM,
      cautionThresholdM
    );
  }, [cautionThresholdM, criticalThresholdM, egoNode, orientation, snapshot]);

  const contactsInScope = useMemo(
    () =>
      allContacts.filter((c) => {
        if (c.distanceM > scopeRadiusM) return false;
        if (categoryFilter !== 'all' && c.category !== categoryFilter) return false;
        return true;
      }),
    [allContacts, categoryFilter, scopeRadiusM]
  );

  const criticalContacts = useMemo(
    () => allContacts.filter((c) => c.tier === 'critical'),
    [allContacts]
  );
  const cautionContacts = useMemo(
    () => allContacts.filter((c) => c.tier === 'caution'),
    [allContacts]
  );
  const nearestContact = allContacts[0] ?? null;

  // Build 360-degree 72-beam polar proximity returns (closest distance per 5 deg wedge)
  const polarScanPath = useMemo(() => {
    const bins = 72;
    const binSize = 360 / bins;
    const binRanges = new Array<number>(bins).fill(scopeRadiusM);

    for (const c of contactsInScope) {
      if (!c.inLidarFov && lidarEnabled) continue;
      const bin = Math.floor(((c.bearingDeg + binSize * 0.5) % 360) / binSize);
      if (c.distanceM < binRanges[bin]) {
        binRanges[bin] = c.distanceM;
      }
    }

    const pts: Array<[number, number]> = [];
    for (let i = 0; i < bins; i++) {
      const angRad = ((i * binSize - 90) * Math.PI) / 180;
      const rPx = (clamp(binRanges[i], 0, scopeRadiusM) / scopeRadiusM) * SCOPE_PX_RADIUS;
      pts.push([CENTER + Math.cos(angRad) * rPx, CENTER + Math.sin(angRad) * rPx]);
    }

    return (
      pts
        .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`)
        .join(' ') + ' Z'
    );
  }, [contactsInScope, lidarEnabled, scopeRadiusM]);

  // Identify which fleet unit currently has the tightest collision clearance so operator can jump right to it
  const fleetClosestHazard = useMemo(() => {
    let bestBotId: string | null = null;
    let bestDist = Infinity;
    for (const n of snapshot.nodes) {
      const list = computeContactsForBot(
        n,
        snapshot,
        'heading_up',
        criticalThresholdM,
        cautionThresholdM
      );
      if (list[0] && list[0].distanceM < bestDist) {
        bestDist = list[0].distanceM;
        bestBotId = n.device_id;
      }
    }
    return bestBotId ? { deviceId: bestBotId, distanceM: bestDist } : null;
  }, [cautionThresholdM, criticalThresholdM, snapshot]);

  const activeContact = useMemo(() => {
    const targetId = hoveredContactId ?? inspectedContactId;
    if (targetId) {
      const found = contactsInScope.find((c) => c.id === targetId);
      if (found) return found;
    }
    return nearestContact;
  }, [contactsInScope, hoveredContactId, inspectedContactId, nearestContact]);

  const toScopeXY = (relX: number, relY: number): { x: number; y: number } => {
    const pxPerM = SCOPE_PX_RADIUS / scopeRadiusM;
    return {
      x: CENTER + relX * pxPerM,
      y: CENTER + relY * pxPerM,
    };
  };

  const criticalRingPx = clamp(
    (criticalThresholdM / scopeRadiusM) * SCOPE_PX_RADIUS,
    6,
    SCOPE_PX_RADIUS
  );
  const cautionRingPx = clamp(
    (cautionThresholdM / scopeRadiusM) * SCOPE_PX_RADIUS,
    8,
    SCOPE_PX_RADIUS
  );
  const lidarReachRingPx =
    effectiveLidarReachM > 0 && effectiveLidarReachM < scopeRadiusM
      ? (effectiveLidarReachM / scopeRadiusM) * SCOPE_PX_RADIUS
      : null;

  // Sweep wedge SVG arc (34 deg trail behind sweepDeg)
  const sweepWedgePath = useMemo(() => {
    const trailDeg = 34;
    const startRad = ((sweepDeg - trailDeg - 90) * Math.PI) / 180;
    const endRad = ((sweepDeg - 90) * Math.PI) / 180;
    const x1 = CENTER + Math.cos(startRad) * SCOPE_PX_RADIUS;
    const y1 = CENTER + Math.sin(startRad) * SCOPE_PX_RADIUS;
    const x2 = CENTER + Math.cos(endRad) * SCOPE_PX_RADIUS;
    const y2 = CENTER + Math.sin(endRad) * SCOPE_PX_RADIUS;
    return `M ${CENTER} ${CENTER} L ${x1.toFixed(1)} ${y1.toFixed(1)} A ${SCOPE_PX_RADIUS} ${SCOPE_PX_RADIUS} 0 0 1 ${x2.toFixed(
      1
    )} ${y2.toFixed(1)} Z`;
  }, [sweepDeg]);

  // Heading nose angle inside radar SVG (0 deg = up)
  const roverNoseSvgDeg =
    orientation === 'heading_up'
      ? 0
      : (((90 - ((egoNode?.payload.world_pose.heading_rad ?? 0) * 180) / Math.PI) % 360) + 360) %
        360;

  // Blind spot wedge when LiDAR FOV < 360 deg
  const blindSectorPath = useMemo(() => {
    if (!lidarEnabled || snapshot.lidar.fovDeg >= 360) return null;
    const fov = snapshot.lidar.fovDeg;
    const blindDeg = 360 - fov;
    const centerBlindDeg = (roverNoseSvgDeg + 180) % 360;
    const startRad = ((centerBlindDeg - blindDeg / 2 - 90) * Math.PI) / 180;
    const endRad = ((centerBlindDeg + blindDeg / 2 - 90) * Math.PI) / 180;
    const x1 = CENTER + Math.cos(startRad) * SCOPE_PX_RADIUS;
    const y1 = CENTER + Math.sin(startRad) * SCOPE_PX_RADIUS;
    const x2 = CENTER + Math.cos(endRad) * SCOPE_PX_RADIUS;
    const y2 = CENTER + Math.sin(endRad) * SCOPE_PX_RADIUS;
    const largeArc = blindDeg > 180 ? 1 : 0;
    return `M ${CENTER} ${CENTER} L ${x1.toFixed(1)} ${y1.toFixed(1)} A ${SCOPE_PX_RADIUS} ${SCOPE_PX_RADIUS} 0 ${largeArc} 1 ${x2.toFixed(
      1
    )} ${y2.toFixed(1)} Z`;
  }, [lidarEnabled, roverNoseSvgDeg, snapshot.lidar.fovDeg]);

  const activeVector = useMemo(() => {
    if (!activeContact || activeContact.distanceM > scopeRadiusM) return null;
    return toScopeXY(activeContact.relX, activeContact.relY);
  }, [activeContact, scopeRadiusM]);

  const handleCriticalChange = (next: number) => {
    const clamped = clamp(Number(next.toFixed(1)), 1.0, 4.5);
    setCriticalThresholdM(clamped);
    if (cautionThresholdM <= clamped + 0.5) {
      setCautionThresholdM(clamp(Number((clamped + 1.0).toFixed(1)), 2.0, 12.0));
    }
  };

  const handleCautionChange = (next: number) => {
    const clamped = clamp(Number(next.toFixed(1)), Math.max(2.0, criticalThresholdM + 0.5), 12.0);
    setCautionThresholdM(clamped);
  };

  const overallTier: CollisionTier =
    criticalContacts.length > 0
      ? 'critical'
      : cautionContacts.length > 0
      ? 'caution'
      : 'clear';

  return (
    <section
      aria-label="360-Degree LiDAR Proximity Radar"
      className="bg-white border border-[#174D36]/12 rounded-lg p-5 space-y-4"
    >
      {/* Header & Robot / Scope Controls */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3 border-b border-[#174D36]/10 pb-3.5">
        <div className="space-y-0.5 min-w-0">
          <div className="flex items-center gap-2">
            <Radar className="w-4 h-4 text-[#174D36] shrink-0" />
            <h2 className="text-base font-semibold text-[#17211D]">
              360° LiDAR Proximity Radar &amp; Collision Warning Scope
            </h2>
          </div>
          <div className="text-xs text-[#526457] flex flex-wrap items-center gap-x-2 tabular-nums">
            <span>Unit {egoNode?.device_id ?? '—'}</span>
            <span aria-hidden="true">·</span>
            <span>
              {lidarEnabled
                ? `${snapshot.lidar.fovDeg}° FOV · ${effectiveLidarReachM}m reach · ${snapshot.lidar.scanHz}Hz`
                : estopActive
                ? 'E-Stop Latched (Scanner Halted)'
                : 'LiDAR Disabled (Optical Rangefinding Only)'}
            </span>
            <span aria-hidden="true">·</span>
            <span
              className={
                overallTier === 'critical'
                  ? 'text-rose-700 font-semibold'
                  : overallTier === 'caution'
                  ? 'text-amber-700 font-semibold'
                  : 'text-emerald-700 font-medium'
              }
            >
              {criticalContacts.length > 0
                ? `${criticalContacts.length} critical (<${criticalThresholdM.toFixed(1)}m)`
                : cautionContacts.length > 0
                ? `${cautionContacts.length} caution (<${cautionThresholdM.toFixed(1)}m)`
                : 'Clear perimeter'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <label className="flex items-center gap-1.5 text-xs text-[#526457]">
            <span>Inspect Unit:</span>
            <select
              aria-label="Select robot for 360-degree radar scope"
              value={egoNode?.device_id ?? ''}
              onChange={(e) => {
                onSelectBot(e.target.value);
                setInspectedContactId(null);
              }}
              className="rounded-md border border-[#174D36]/15 bg-[#FAFDFB] px-2 py-1 text-xs font-mono text-[#17211D] cursor-pointer"
            >
              {snapshot.nodes.map((n) => (
                <option key={n.device_id} value={n.device_id}>
                  {n.device_id} ({n.role.replace('_', ' ')})
                </option>
              ))}
            </select>
          </label>

          {fleetClosestHazard && fleetClosestHazard.deviceId !== egoNode?.device_id && (
            <button
              type="button"
              onClick={() => {
                onSelectBot(fleetClosestHazard.deviceId);
                setInspectedContactId(null);
              }}
              className="px-2.5 py-1.5 rounded-md text-xs font-medium border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Crosshair className="w-3.5 h-3.5 text-amber-700" />
              <span>
                Closest Hazard: {fleetClosestHazard.deviceId} ({fleetClosestHazard.distanceM.toFixed(1)}m)
              </span>
            </button>
          )}

          <div
            role="group"
            aria-label="Radar orientation mode"
            className="flex items-center rounded-md bg-[#F5F2E8] p-0.5 text-[11px]"
          >
            <button
              type="button"
              onClick={() => setOrientation('heading_up')}
              className={`px-2.5 py-1 rounded font-medium cursor-pointer whitespace-nowrap transition-colors ${
                orientation === 'heading_up'
                  ? 'bg-white text-[#17211D] shadow-xs'
                  : 'text-[#526457] hover:text-[#17211D]'
              }`}
            >
              Heading-Up
            </button>
            <button
              type="button"
              onClick={() => setOrientation('north_up')}
              className={`px-2.5 py-1 rounded font-medium cursor-pointer whitespace-nowrap transition-colors ${
                orientation === 'north_up'
                  ? 'bg-white text-[#17211D] shadow-xs'
                  : 'text-[#526457] hover:text-[#17211D]'
              }`}
            >
              North-Up
            </button>
          </div>

          <div
            role="group"
            aria-label="Radar scope radius in meters"
            className="flex items-center rounded-md bg-[#F5F2E8] p-0.5 text-[11px] font-mono tabular-nums"
          >
            {([12, 18, 24, 36] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setScopeRadiusM(r)}
                className={`px-2 py-1 rounded font-medium cursor-pointer whitespace-nowrap transition-colors ${
                  scopeRadiusM === r
                    ? 'bg-[#174D36] text-white'
                    : 'text-[#526457] hover:text-[#17211D]'
                }`}
              >
                {r}m
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Real-time Collision Warning Threshold Banner */}
      {overallTier !== 'clear' ? (
        <div
          role="status"
          className={`rounded-md border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
            overallTier === 'critical'
              ? 'border-rose-300 bg-rose-50/80 text-rose-900'
              : 'border-amber-300 bg-amber-50/80 text-amber-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {overallTier === 'critical' ? (
              <ShieldAlert className="w-4 h-4 text-rose-700 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
            )}
            <span className="font-semibold">
              {overallTier === 'critical'
                ? `Critical Collision Proximity (<${criticalThresholdM.toFixed(1)}m): ${criticalContacts.length} obstacle${
                    criticalContacts.length === 1 ? '' : 's'
                  } inside stop envelope.`
                : `Caution Proximity Warning (<${cautionThresholdM.toFixed(1)}m): ${cautionContacts.length} obstacle${
                    cautionContacts.length === 1 ? '' : 's'
                  } inside slow-down zone.`}
            </span>
          </div>
          {nearestContact && (
            <span className="font-mono tabular-nums text-[11px]">
              Nearest: {nearestContact.label} · {nearestContact.distanceM.toFixed(2)}m @{' '}
              {String(nearestContact.bearingDeg).padStart(3, '0')}°
            </span>
          )}
        </div>
      ) : (
        <div className="rounded-md border border-emerald-200 bg-emerald-50/55 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-900">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
            <span className="font-medium">
              Clear Proximity Envelope: No obstacles within {cautionThresholdM.toFixed(1)}m caution threshold.
            </span>
          </div>
          {nearestContact && (
            <span className="font-mono tabular-nums text-[11px] text-emerald-800">
              Nearest contact {nearestContact.distanceM.toFixed(1)}m ({nearestContact.shortLabel})
            </span>
          )}
        </div>
      )}

      {/* Main Split: Left = 360-Degree PPI Radar Scope; Right = Threshold Controls + Contact Ledger */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left: Dark High-Contrast 360-Deg LiDAR Radar PPI Scope */}
        <div className="lg:col-span-5 rounded-lg bg-[#0B1410] border border-[#174D36]/25 p-3.5 flex flex-col justify-between gap-3">
          <div className="relative flex items-center justify-center">
            <svg
              viewBox={`0 0 ${SVG_SIZE} ${SVG_SIZE}`}
              className="w-full max-w-[360px] h-auto select-none"
              role="img"
              aria-label={`360 degree LiDAR proximity radar for ${egoNode?.device_id ?? 'robot'}`}
            >
              <defs>
                <radialGradient id="radarScopeBgGrad" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#12271D" />
                  <stop offset="72%" stopColor="#0C1B14" />
                  <stop offset="100%" stopColor="#08120D" />
                </radialGradient>
              </defs>

              {/* Outer Scope Housing & Dial */}
              <circle
                cx={CENTER}
                cy={CENTER}
                r={SCOPE_PX_RADIUS}
                fill="url(#radarScopeBgGrad)"
                stroke="rgba(16, 185, 129, 0.35)"
                strokeWidth={1.3}
              />

              {/* Azimuth Degree Tick Marks (every 15°) & Cardinal Labels (every 45°) */}
              {Array.from({ length: 24 }, (_, idx) => {
                const deg = idx * 15;
                const rad = ((deg - 90) * Math.PI) / 180;
                const isMajor = deg % 45 === 0;
                const rInner = isMajor ? SCOPE_PX_RADIUS - 6 : SCOPE_PX_RADIUS - 3;
                const x1 = CENTER + Math.cos(rad) * rInner;
                const y1 = CENTER + Math.sin(rad) * rInner;
                const x2 = CENTER + Math.cos(rad) * SCOPE_PX_RADIUS;
                const y2 = CENTER + Math.sin(rad) * SCOPE_PX_RADIUS;
                const tx = CENTER + Math.cos(rad) * (SCOPE_PX_RADIUS + 14);
                const ty = CENTER + Math.sin(rad) * (SCOPE_PX_RADIUS + 14);

                const cardinalLabel =
                  orientation === 'heading_up'
                    ? deg === 0
                      ? 'FWD'
                      : deg === 90
                      ? 'STBD'
                      : deg === 180
                      ? 'AFT'
                      : deg === 270
                      ? 'PORT'
                      : `${deg}°`
                    : deg === 0
                    ? 'N'
                    : deg === 90
                    ? 'E'
                    : deg === 180
                    ? 'S'
                    : deg === 270
                    ? 'W'
                    : `${deg}°`;

                return (
                  <g key={deg}>
                    <line
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke={isMajor ? 'rgba(110, 231, 183, 0.55)' : 'rgba(110, 231, 183, 0.22)'}
                      strokeWidth={isMajor ? 1.2 : 0.8}
                    />
                    {isMajor && (
                      <text
                        x={tx}
                        y={ty + 3.5}
                        textAnchor="middle"
                        fontFamily="IBM Plex Mono, monospace"
                        fontSize="9.5px"
                        fontWeight={deg === 0 ? '700' : '500'}
                        fill={deg === 0 ? '#6EE7B7' : '#94A3B8'}
                      >
                        {cardinalLabel}
                      </text>
                    )}
                  </g>
                );
              })}

              {/* Crosshair Axis Lines */}
              <line
                x1={CENTER - SCOPE_PX_RADIUS}
                y1={CENTER}
                x2={CENTER + SCOPE_PX_RADIUS}
                y2={CENTER}
                stroke="rgba(148, 163, 184, 0.16)"
                strokeWidth={0.8}
              />
              <line
                x1={CENTER}
                y1={CENTER - SCOPE_PX_RADIUS}
                x2={CENTER}
                y2={CENTER + SCOPE_PX_RADIUS}
                stroke="rgba(148, 163, 184, 0.16)"
                strokeWidth={0.8}
              />

              {/* Subtle Distance Reference Rings (1/3 & 2/3 of Scope Radius) */}
              {[0.333, 0.667].map((frac) => {
                const distLabel = (scopeRadiusM * frac).toFixed(0);
                const rPx = SCOPE_PX_RADIUS * frac;
                return (
                  <g key={frac}>
                    <circle
                      cx={CENTER}
                      cy={CENTER}
                      r={rPx}
                      fill="none"
                      stroke="rgba(148, 163, 184, 0.18)"
                      strokeWidth={0.75}
                    />
                    <text
                      x={CENTER + 4}
                      y={CENTER - rPx + 9}
                      fontFamily="IBM Plex Mono, monospace"
                      fontSize="8px"
                      fill="rgba(148, 163, 184, 0.68)"
                    >
                      {distLabel}m
                    </text>
                  </g>
                );
              })}

              {/* Outer Scope Horizon Distance Tag */}
              <text
                x={CENTER + 4}
                y={CENTER - SCOPE_PX_RADIUS + 11}
                fontFamily="IBM Plex Mono, monospace"
                fontSize="8.5px"
                fill="rgba(110, 231, 183, 0.78)"
              >
                {scopeRadiusM}m
              </text>

              {/* Polar 72-Ray LiDAR Free-Space Envelope */}
              {lidarEnabled && (
                <path
                  d={polarScanPath}
                  fill="rgba(16, 185, 129, 0.08)"
                  stroke="rgba(52, 211, 153, 0.35)"
                  strokeWidth={1}
                />
              )}

              {/* Effective Weather-Limited LiDAR Reach Ring */}
              {lidarReachRingPx !== null && (
                <g>
                  <circle
                    cx={CENTER}
                    cy={CENTER}
                    r={lidarReachRingPx}
                    fill="none"
                    stroke="#06B6D4"
                    strokeWidth={1.1}
                    strokeDasharray="2,3"
                    strokeOpacity={0.7}
                  />
                  <text
                    x={CENTER - 4}
                    y={CENTER + lidarReachRingPx - 4}
                    textAnchor="end"
                    fontFamily="IBM Plex Mono, monospace"
                    fontSize="8px"
                    fill="#67E8F9"
                  >
                    LiDAR {effectiveLidarReachM}m
                  </text>
                </g>
              )}

              {/* Caution Warning Threshold Ring */}
              <circle
                cx={CENTER}
                cy={CENTER}
                r={cautionRingPx}
                fill="rgba(245, 158, 11, 0.05)"
                stroke="#F59E0B"
                strokeWidth={1.25}
                strokeDasharray="4,3"
                strokeOpacity={0.85}
              />
              <text
                x={CENTER + cautionRingPx * 0.68}
                y={CENTER - cautionRingPx * 0.68 - 2}
                fontFamily="IBM Plex Mono, monospace"
                fontSize="8px"
                fontWeight="600"
                fill="#FCD34D"
              >
                WARN {cautionThresholdM.toFixed(1)}m
              </text>

              {/* Critical Stop Collision Warning Threshold Ring */}
              <circle
                cx={CENTER}
                cy={CENTER}
                r={criticalRingPx}
                fill="rgba(239, 68, 68, 0.11)"
                stroke="#EF4444"
                strokeWidth={1.5}
                strokeDasharray="3,2"
              />
              <text
                x={CENTER + 3}
                y={CENTER + criticalRingPx - 3}
                fontFamily="IBM Plex Mono, monospace"
                fontSize="7.8px"
                fontWeight="700"
                fill="#FCA5A5"
              >
                CRIT {criticalThresholdM.toFixed(1)}m
              </text>

              {/* FOV Blind Sector Mask if LiDAR FOV < 360° */}
              {blindSectorPath && (
                <path d={blindSectorPath} fill="rgba(15, 23, 42, 0.62)" />
              )}

              {/* Animated Rotating Radar Sweep Wedge */}
              {lidarEnabled && (
                <path
                  d={sweepWedgePath}
                  fill="rgba(16, 185, 129, 0.22)"
                  stroke="rgba(110, 231, 183, 0.65)"
                  strokeWidth={0.8}
                />
              )}

              {/* Highlighted Vector Line to Hovered/Selected Contact */}
              {activeVector && activeContact && (
                <line
                  x1={CENTER}
                  y1={CENTER}
                  x2={activeVector.x}
                  y2={activeVector.y}
                  stroke={getTierColor(activeContact.tier)}
                  strokeWidth={1.4}
                  strokeDasharray="3,2"
                  strokeOpacity={0.9}
                />
              )}

              {/* Obstacle & Peer Contact Blips */}
              {contactsInScope.map((c) => {
                const pos = toScopeXY(c.relX, c.relY);
                const isSelected = activeContact?.id === c.id;
                const catColor = getCategoryColor(c.category);
                const tierColor = getTierColor(c.tier);

                return (
                  <g
                    key={c.id}
                    transform={`translate(${pos.x.toFixed(1)},${pos.y.toFixed(1)})`}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredContactId(c.id)}
                    onMouseLeave={() => setHoveredContactId(null)}
                    onClick={() =>
                      setInspectedContactId((prev) => (prev === c.id ? null : c.id))
                    }
                  >
                    {/* Collision threshold halo ring when inside critical or caution envelope */}
                    {c.tier !== 'clear' && (
                      <circle
                        r={isSelected ? 10 : 8}
                        fill="none"
                        stroke={tierColor}
                        strokeWidth={isSelected ? 1.6 : 1.15}
                        strokeOpacity={0.9}
                      />
                    )}

                    {/* Category-specific marker glyph */}
                    {c.category === 'dynamic' ? (
                      <path
                        d="M 0 -5 L 5 0 L 0 5 L -5 0 Z"
                        fill={catColor}
                        stroke="#FFFFFF"
                        strokeWidth={1}
                      />
                    ) : c.category === 'barrier' ? (
                      <rect
                        x={-4}
                        y={-4}
                        width={8}
                        height={8}
                        rx={1.5}
                        fill={catColor}
                        stroke="#FFFFFF"
                        strokeWidth={1}
                      />
                    ) : c.category === 'peer' ? (
                      <circle
                        r={4}
                        fill={catColor}
                        stroke="#FFFFFF"
                        strokeWidth={1}
                      />
                    ) : (
                      <rect
                        x={-3.5}
                        y={-3.5}
                        width={7}
                        height={7}
                        fill={catColor}
                        fillOpacity={0.85}
                        stroke="#CBD5E1"
                        strokeWidth={0.8}
                      />
                    )}

                    {/* Compact label for hazards or selected contact */}
                    {(c.tier !== 'clear' || isSelected || c.category === 'dynamic') && (
                      <text
                        y={-7.5}
                        textAnchor="middle"
                        fontFamily="IBM Plex Mono, monospace"
                        fontSize="8px"
                        fontWeight="600"
                        fill={c.tier === 'critical' ? '#FCA5A5' : c.tier === 'caution' ? '#FDE68A' : '#E2E8F0'}
                      >
                        {c.shortLabel} {c.distanceM.toFixed(1)}m
                      </text>
                    )}
                  </g>
                );
              })}

              {/* Center Ego Robot Marker & Heading Pointer */}
              <g transform={`translate(${CENTER},${CENTER}) rotate(${roverNoseSvgDeg})`}>
                <polygon
                  points="0,-8 5,5 0,2.5 -5,5"
                  fill="#10B981"
                  stroke="#ECFDF5"
                  strokeWidth={1.1}
                />
              </g>
            </svg>
          </div>

          {/* Active Vector Readout & Radar Legend */}
          <div className="pt-2 border-t border-white/10 space-y-2 text-[11px] text-slate-300">
            <div className="flex flex-wrap items-center justify-between gap-2 font-mono tabular-nums">
              {activeContact ? (
                <div className="truncate">
                  <span className="font-semibold text-white">{activeContact.label}</span>
                  <span aria-hidden="true" className="mx-1.5 text-slate-500">·</span>
                  <span
                    className={
                      activeContact.tier === 'critical'
                        ? 'text-rose-300 font-semibold'
                        : activeContact.tier === 'caution'
                        ? 'text-amber-300 font-semibold'
                        : 'text-emerald-300'
                    }
                  >
                    {activeContact.distanceM.toFixed(2)}m @{' '}
                    {String(activeContact.bearingDeg).padStart(3, '0')}°
                  </span>
                </div>
              ) : (
                <span className="text-slate-400">Hover or click any radar blip to inspect vector</span>
              )}
              <span className="text-slate-400">
                {contactsInScope.length} in {scopeRadiusM}m scope
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-400">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rotate-45 bg-[#FB7185] inline-block" />
                  Dynamic
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-xs bg-[#F97316] inline-block" />
                  Barriers
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-[#38BDF8] inline-block" />
                  Peer Bots
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 bg-[#94A3B8] inline-block" />
                  Structures
                </span>
              </div>
              <span className="inline-flex items-center gap-1 text-slate-300">
                <Compass className="w-3 h-3 text-emerald-400" />
                {orientation === 'heading_up' ? '0° = Rover Nose' : '0° = North'}
              </span>
            </div>
          </div>
        </div>

        {/* Right: Threshold Controls + Ranked Proximity Contacts Ledger */}
        <div className="lg:col-span-7 flex flex-col justify-between gap-4">
          {/* Interactive Threshold Sliders & Category Filters */}
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-md border border-[#174D36]/12 bg-[#FAFDFB] p-3.5 text-xs">
              <label className="space-y-1.5 text-[#526457]">
                <span className="flex justify-between font-mono tabular-nums">
                  <span className="font-medium text-rose-800">Critical Stop Threshold</span>
                  <span className="text-rose-700 font-semibold">
                    {criticalThresholdM.toFixed(1)} m
                  </span>
                </span>
                <input
                  type="range"
                  aria-label="Critical collision warning threshold in meters"
                  min={1.0}
                  max={4.5}
                  step={0.5}
                  value={criticalThresholdM}
                  onChange={(e) => handleCriticalChange(Number(e.target.value))}
                  className="w-full accent-rose-600 cursor-pointer"
                />
              </label>

              <label className="space-y-1.5 text-[#526457]">
                <span className="flex justify-between font-mono tabular-nums">
                  <span className="font-medium text-amber-800">Caution Warning Threshold</span>
                  <span className="text-amber-700 font-semibold">
                    {cautionThresholdM.toFixed(1)} m
                  </span>
                </span>
                <input
                  type="range"
                  aria-label="Caution collision warning threshold in meters"
                  min={Math.max(2.0, criticalThresholdM + 0.5)}
                  max={12.0}
                  step={0.5}
                  value={cautionThresholdM}
                  onChange={(e) => handleCautionChange(Number(e.target.value))}
                  className="w-full accent-amber-600 cursor-pointer"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                role="group"
                aria-label="Filter radar contacts by obstacle category"
                className="flex items-center rounded-md bg-[#F5F2E8] p-0.5 text-[11px]"
              >
                {(
                  [
                    { id: 'all', label: `All (${allContacts.filter((c) => c.distanceM <= scopeRadiusM).length})` },
                    { id: 'dynamic', label: 'Dynamic' },
                    { id: 'barrier', label: 'Barriers' },
                    { id: 'peer', label: 'Peer Bots' },
                    { id: 'structure', label: 'Structures' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setCategoryFilter(opt.id)}
                    className={`px-2.5 py-1 rounded font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                      categoryFilter === opt.id
                        ? 'bg-white text-[#17211D] shadow-xs'
                        : 'text-[#526457] hover:text-[#17211D]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <span className="text-[11px] text-[#526457] font-mono tabular-nums">
                Click any contact to lock bearing vector
              </span>
            </div>
          </div>

          {/* Ranked Proximity Contact Ledger */}
          <div className="rounded-md border border-[#174D36]/12 bg-[#FAFDFB] overflow-hidden flex-1">
            <div className="max-h-72 overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-[#F2F6F3] border-b border-[#174D36]/12 text-[11px] text-[#526457]">
                  <tr>
                    <th className="py-2 px-2.5 font-semibold">Detected Obstacle</th>
                    <th className="py-2 px-2 font-semibold">Category</th>
                    <th className="py-2 px-2 font-semibold text-right">Bearing</th>
                    <th className="py-2 px-2 font-semibold text-right">Range</th>
                    <th className="py-2 px-2.5 font-semibold text-right">Threshold</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#174D36]/8 font-mono tabular-nums">
                  {contactsInScope.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center font-sans text-xs text-[#526457]">
                        No obstacles detected within {scopeRadiusM}m for the selected category filter.
                      </td>
                    </tr>
                  ) : (
                    contactsInScope.map((c) => {
                      const isLocked = activeContact?.id === c.id;
                      return (
                        <tr
                          key={c.id}
                          onMouseEnter={() => setHoveredContactId(c.id)}
                          onMouseLeave={() => setHoveredContactId(null)}
                          onClick={() =>
                            setInspectedContactId((prev) => (prev === c.id ? null : c.id))
                          }
                          className={`cursor-pointer transition-colors ${
                            c.tier === 'critical'
                              ? isLocked
                                ? 'bg-rose-100/80 text-slate-900'
                                : 'bg-rose-50/55 hover:bg-rose-50 text-slate-900'
                              : c.tier === 'caution'
                              ? isLocked
                                ? 'bg-amber-100/75 text-slate-900'
                                : 'bg-amber-50/45 hover:bg-amber-50 text-slate-900'
                              : isLocked
                              ? 'bg-emerald-50/90 text-slate-900'
                              : 'hover:bg-white text-slate-700'
                          }`}
                        >
                          <td className="py-1.5 px-2.5 font-sans font-semibold text-slate-900">
                            {c.label}
                          </td>
                          <td className="py-1.5 px-2 font-sans text-[11px] text-slate-600 capitalize">
                            {c.subKind}
                          </td>
                          <td className="py-1.5 px-2 text-right text-slate-700">
                            {String(c.bearingDeg).padStart(3, '0')}°
                          </td>
                          <td
                            className={`py-1.5 px-2 text-right font-semibold ${
                              c.tier === 'critical'
                                ? 'text-rose-700'
                                : c.tier === 'caution'
                                ? 'text-amber-700'
                                : 'text-slate-800'
                            }`}
                          >
                            {c.distanceM.toFixed(2)} m
                          </td>
                          <td className="py-1.5 px-2.5 font-sans text-[11px] text-right font-semibold">
                            {c.tier === 'critical' ? (
                              <span className="text-rose-700">Critical</span>
                            ) : c.tier === 'caution' ? (
                              <span className="text-amber-700">Caution</span>
                            ) : (
                              <span className="text-emerald-700">Clear</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
