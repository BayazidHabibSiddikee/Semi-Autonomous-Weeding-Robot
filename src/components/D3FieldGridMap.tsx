import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import {
  CloudRain,
  Compass,
  Crosshair,
  Layers,
  LocateFixed,
  Maximize2,
  Radar,
  RotateCcw,
  Users,
} from 'lucide-react';
import {
  generateBangladeshPlainLayout,
  SubfieldKind,
  SubfieldPolygon,
} from '../game/bangladeshPlain';
import { CROP_FIELDS, CropFieldSpec } from '../game/fieldTypesCatalog';
import { ESTATE_HALF_X, ESTATE_HALF_Z } from '../game/worldLayout';
import {
  CollaborativeLinkRecord,
  CollaborativePathMode,
} from '../game/fleetNetworkSimulator';
import {
  DEFAULT_WEATHER_OVERLAY_CONFIG,
  WeatherOverlayConfig,
  computeWeatherPathfindingImpact,
} from '../game/weatherPhysics';
import { FieldMissionQueueItem } from './FieldMissionQueuePanel';

export type LidarScanMode = '360' | 'forward' | 'sector_240';

export interface WorkbenchLidarConfig {
  enabled: boolean;
  mode: LidarScanMode;
  rangeM: number;
  densityPct: number;
}

export const DEFAULT_WORKBENCH_LIDAR_CONFIG: WorkbenchLidarConfig = {
  enabled: true,
  mode: '360',
  rangeM: 8.5,
  densityPct: 75,
};

export interface LidarScanMetrics {
  fovDeg: number;
  rayCount: number;
  samplesPerRay: number;
  pointsPerSec: number;
  angularStepDeg: number;
  modeLabel: string;
}

export function computeLidarScanMetrics(cfg: WorkbenchLidarConfig): LidarScanMetrics {
  const fovDeg = cfg.mode === 'forward' ? 90 : cfg.mode === 'sector_240' ? 240 : 360;
  const modeLabel =
    cfg.mode === 'forward' ? 'Forward-Only' : cfg.mode === 'sector_240' ? '240° Sector' : '360-Deg';
  if (!cfg.enabled) {
    return {
      fovDeg,
      rayCount: 0,
      samplesPerRay: 0,
      pointsPerSec: 0,
      angularStepDeg: 0,
      modeLabel,
    };
  }

  const densityNorm = Math.max(0.25, Math.min(1, cfg.densityPct / 100));
  const concentration = cfg.mode === 'forward' ? 1.85 : cfg.mode === 'sector_240' ? 1.25 : 1.0;
  const baseRays = Math.round((fovDeg / 360) * 64 * densityNorm * concentration);
  const rayCount = Math.max(10, Math.min(72, baseRays));
  const samplesPerRay = Math.max(2, Math.round(2 + densityNorm * (cfg.mode === 'forward' ? 4 : 3)));
  const angularStepDeg = Number((fovDeg / Math.max(1, rayCount)).toFixed(1));
  const pointsPerSec = Math.round(9600 * densityNorm * (cfg.mode === 'forward' ? 1.15 : 1.0));

  return {
    fovDeg,
    rayCount,
    samplesPerRay,
    pointsPerSec,
    angularStepDeg,
    modeLabel,
  };
}

function rayIntersectSegmentDist(
  ox: number,
  oz: number,
  dx: number,
  dz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): number | null {
  const sx = bx - ax;
  const sz = bz - az;
  const denom = dx * sz - dz * sx;
  if (Math.abs(denom) < 1e-6) return null;
  const qx = ax - ox;
  const qz = az - oz;
  const t = (qx * sz - qz * sx) / denom;
  const u = (qx * dz - qz * dx) / denom;
  if (t > 0.08 && u >= 0 && u <= 1) {
    return t;
  }
  return null;
}

export interface FleetWeedingBotOverlay {
  deviceId: string;
  xM: number;
  zM: number;
  headingRad: number;
  pathWaypoints: Array<{ x_m: number; z_m: number }>;
  efficiencyPct: number;
  firing: boolean;
  targetCoords?: { x_m: number; z_m: number };
  targetFieldLabel?: string;
  coordinationPartnerId?: string | null;
  userSpawned?: boolean;
}

export interface D3FieldGridMapProps {
  /** Rover pose inside NavigationWorkbench local coordinates (meters) */
  roverX: number;
  roverY: number;
  roverYawDeg: number;
  worldW: number;
  worldH: number;
  phase: string;
  currentRow: number;
  totalRows: number;
  coveragePct: number;
  fieldQueue?: FieldMissionQueueItem[];
  lidarConfig?: WorkbenchLidarConfig;
  onChangeLidarConfig?: (next: WorkbenchLidarConfig) => void;
  weatherConfig?: WeatherOverlayConfig;
  onChangeWeatherConfig?: (next: WeatherOverlayConfig) => void;
  fleetWeedingBots?: FleetWeedingBotOverlay[];
  collaborativeLinks?: CollaborativeLinkRecord[];
  coordinationMode?: CollaborativePathMode;
  showCollaborativeRoutes?: boolean;
  showCoordinationLinks?: boolean;
  spawnOnMapClick?: boolean;
  onToggleSpawnOnMapClick?: () => void;
  onSpawnBotAtGrid?: (xM: number, zM: number) => void;
}

type MapExtentMode = 'sector' | 'focus' | 'plain';

interface AnnotatedField {
  polygon: SubfieldPolygon;
  areaM2: number;
  cropSpec: CropFieldSpec | null;
  fieldCode: string;
  displayName: string;
  status: 'Active Mission' | 'Active Field' | 'Completed Field' | 'Adjacent Parcel';
  priorityRank: number | null;
}

const SVG_W = 760;
const SVG_H = 360;
const MARGIN = { top: 18, right: 18, bottom: 32, left: 42 };
const INNER_W = SVG_W - MARGIN.left - MARGIN.right;
const INNER_H = SVG_H - MARGIN.top - MARGIN.bottom;

const KIND_STYLE: Record<SubfieldKind, { fill: string; stroke: string; label: string }> = {
  lush_crop_bright: { fill: '#D9F2C9', stroke: '#84B867', label: 'Lush Crop' },
  lush_crop_deep: { fill: '#C2E5B4', stroke: '#6EA358', label: 'Dense Canopy' },
  ripening_yellow_green: { fill: '#E9F0B8', stroke: '#A8B659', label: 'Ripening Crop' },
  harvested_stubble: { fill: '#EFE4CC', stroke: '#C2A87A', label: 'Harvested Stubble' },
  wet_paddy: { fill: '#CBE7E2', stroke: '#6FA99E', label: 'Wet Paddy' },
  mustard_gold: { fill: '#F7EAB3', stroke: '#CAAB45', label: 'Mustard Gold' },
  maize_tall: { fill: '#CDE5BE', stroke: '#77A15E', label: 'Tall Maize' },
  ploughed_loam: { fill: '#E3D5C5', stroke: '#A38A70', label: 'Ploughed Loam' },
};

function computePolygonAreaM2(pts: Array<{ x: number; z: number }>): number {
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    sum += a.x * b.z - b.x * a.z;
  }
  return Math.abs(sum) * 0.5;
}

function extentForMode(mode: MapExtentMode): { xHalf: number; zHalf: number } {
  if (mode === 'focus') return { xHalf: 9.5, zHalf: 5.2 };
  if (mode === 'plain') return { xHalf: 70, zHalf: 36 };
  return { xHalf: 24, zHalf: 13 };
}

export const D3FieldGridMap = ({
  roverX,
  roverY,
  roverYawDeg,
  worldW,
  worldH,
  phase,
  currentRow,
  totalRows,
  coveragePct,
  fieldQueue,
  lidarConfig = DEFAULT_WORKBENCH_LIDAR_CONFIG,
  onChangeLidarConfig,
  weatherConfig = DEFAULT_WEATHER_OVERLAY_CONFIG,
  onChangeWeatherConfig,
  fleetWeedingBots = [] as FleetWeedingBotOverlay[],
  collaborativeLinks = [] as CollaborativeLinkRecord[],
  coordinationMode = 'sector_split',
  showCollaborativeRoutes = true,
  showCoordinationLinks = true,
  spawnOnMapClick = false,
  onToggleSpawnOnMapClick,
  onSpawnBotAtGrid,
}: D3FieldGridMapProps) => {
  const lidarMetrics = useMemo(() => computeLidarScanMetrics(lidarConfig), [lidarConfig]);
  const weatherImpact = useMemo(
    () => computeWeatherPathfindingImpact(weatherConfig),
    [weatherConfig]
  );
  const svgRef = useRef<SVGSVGElement | null>(null);
  const zoomBehaviorRef = useRef<d3.ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const trailRef = useRef<Array<{ x: number; z: number }>>([]);
  const fleetTrailsRef = useRef<Map<string, Array<{ x: number; z: number }>>>(new Map());

  const [extentMode, setExtentMode] = useState<MapExtentMode>('sector');
  const [showOnlyActive, setShowOnlyActive] = useState<boolean>(false);
  const [selectedFieldId, setSelectedFieldId] = useState<number | null>(null);
  const [hoveredInfo, setHoveredInfo] = useState<{
    field: AnnotatedField;
    px: number;
    py: number;
  } | null>(null);

  // Build deterministic field layout once and assign the 8 active crop fields
  // to the central mission plot + 7 nearest surrounding agricultural plots.
  const { annotatedFields, activePlotBounds, activeCropFields } = useMemo(() => {
    const layout = generateBangladeshPlainLayout();
    const activePoly = layout.subfields.find((sf) => sf.isActivePlot) ?? layout.subfields[0];

    let minX = -1.96;
    let maxX = 1.96;
    let minZ = -1.48;
    let maxZ = 1.48;
    if (activePoly) {
      minX = Math.min(...activePoly.points.map((p) => p.x));
      maxX = Math.max(...activePoly.points.map((p) => p.x));
      minZ = Math.min(...activePoly.points.map((p) => p.z));
      maxZ = Math.max(...activePoly.points.map((p) => p.z));
    }

    // Pick 7 nearest distinct neighboring parcels around the central plot for F2..F8
    const neighborsByDist = layout.subfields
      .filter((sf) => !sf.isActivePlot)
      .map((sf) => ({
        sf,
        dist: Math.hypot(sf.center.x, sf.center.z),
      }))
      .sort((a, b) => a.dist - b.dist);

    const cropAssignMap = new Map<number, CropFieldSpec>();
    if (activePoly) {
      cropAssignMap.set(activePoly.id, CROP_FIELDS[0]); // F1: Tomato (Active Mission Plot)
    }
    for (let i = 1; i < CROP_FIELDS.length; i++) {
      const candidate = neighborsByDist[i - 1]?.sf;
      if (candidate) {
        cropAssignMap.set(candidate.id, CROP_FIELDS[i]);
      }
    }

    const queueLookup = new Map<
      string,
      { status: FieldMissionQueueItem['status']; priorityRank: number | null }
    >();
    if (fieldQueue && fieldQueue.length > 0) {
      let pendingRank = 1;
      for (const item of fieldQueue) {
        if (item.status === 'pending') {
          queueLookup.set(item.fieldId, { status: 'pending', priorityRank: pendingRank++ });
        } else {
          queueLookup.set(item.fieldId, { status: item.status, priorityRank: null });
        }
      }
    }

    const fields: AnnotatedField[] = layout.subfields.map((sf) => {
      const cropSpec = cropAssignMap.get(sf.id) ?? null;
      const areaM2 = computePolygonAreaM2(sf.points);
      const qEntry = cropSpec ? queueLookup.get(cropSpec.id) : undefined;
      const isMission = qEntry ? qEntry.status === 'active' : sf.isActivePlot;
      const isDone = qEntry?.status === 'completed';

      return {
        polygon: sf,
        areaM2,
        cropSpec,
        fieldCode: cropSpec ? `F${cropSpec.index}` : `P-${sf.id}`,
        displayName: cropSpec ? cropSpec.name : KIND_STYLE[sf.kind].label,
        status: isMission
          ? 'Active Mission'
          : isDone
          ? 'Completed Field'
          : cropSpec
          ? 'Active Field'
          : 'Adjacent Parcel',
        priorityRank: qEntry?.priorityRank ?? null,
      };
    });

    const activeMissionField =
      fields.find((f) => f.status === 'Active Mission') ??
      fields.find((f) => f.polygon.isActivePlot) ??
      fields[0];

    if (activeMissionField) {
      minX = Math.min(...activeMissionField.polygon.points.map((p) => p.x));
      maxX = Math.max(...activeMissionField.polygon.points.map((p) => p.x));
      minZ = Math.min(...activeMissionField.polygon.points.map((p) => p.z));
      maxZ = Math.max(...activeMissionField.polygon.points.map((p) => p.z));
    }

    const activeCrops = fields
      .filter((f) => f.cropSpec !== null)
      .sort((a, b) => (a.cropSpec?.index ?? 99) - (b.cropSpec?.index ?? 99));

    return {
      annotatedFields: fields,
      activePlotBounds: { minX, maxX, minZ, maxZ },
      activeCropFields: activeCrops,
    };
  }, [fieldQueue]);

  // Map NavigationWorkbench rover coordinates into the active mission plot's plain grid coordinates
  const roverGridPose = useMemo(() => {
    const padX = 0.22;
    const padZ = 0.18;
    const u = Math.max(0, Math.min(1, roverX / Math.max(0.1, worldW)));
    const v = Math.max(0, Math.min(1, roverY / Math.max(0.1, worldH)));
    const gx =
      activePlotBounds.minX + padX + u * (activePlotBounds.maxX - activePlotBounds.minX - padX * 2);
    const gz =
      activePlotBounds.minZ + padZ + v * (activePlotBounds.maxZ - activePlotBounds.minZ - padZ * 2);
    return { x: gx, z: gz, yawDeg: roverYawDeg };
  }, [roverX, roverY, roverYawDeg, worldW, worldH, activePlotBounds]);

  // Keep a lightweight rover trail inside the active grid parcel
  useEffect(() => {
    const trail = trailRef.current;
    const last = trail[trail.length - 1];
    if (!last || Math.hypot(roverGridPose.x - last.x, roverGridPose.z - last.z) > 0.06) {
      if (last && Math.hypot(roverGridPose.x - last.x, roverGridPose.z - last.z) > 1.8) {
        trailRef.current = [{ x: roverGridPose.x, z: roverGridPose.z }];
      } else {
        trailRef.current = [...trail.slice(-140), { x: roverGridPose.x, z: roverGridPose.z }];
      }
    }
  }, [roverGridPose.x, roverGridPose.z]);

  const selectedField = useMemo(() => {
    if (selectedFieldId !== null) {
      return annotatedFields.find((f) => f.polygon.id === selectedFieldId) ?? activeCropFields[0];
    }
    return activeCropFields[0] ?? annotatedFields[0];
  }, [selectedFieldId, annotatedFields, activeCropFields]);

  // Base D3 SVG structure + polygons + axes + zoom (runs when mode/filter/selection changes)
  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    const { xHalf, zHalf } = extentForMode(extentMode);
    const xScale = d3.scaleLinear().domain([-xHalf, xHalf]).range([0, INNER_W]);
    const yScale = d3.scaleLinear().domain([-zHalf, zHalf]).range([0, INNER_H]);

    const defs = svg.append('defs');
    defs
      .append('clipPath')
      .attr('id', 'd3-field-grid-clip')
      .append('rect')
      .attr('width', INNER_W)
      .attr('height', INNER_H);

    // Subtle canvas background
    svg
      .append('rect')
      .attr('x', MARGIN.left)
      .attr('y', MARGIN.top)
      .attr('width', INNER_W)
      .attr('height', INNER_H)
      .attr('fill', '#F6FAF7')
      .attr('stroke', '#D7E5DC')
      .attr('stroke-width', 1);

    const rootG = svg
      .append('g')
      .attr('transform', `translate(${MARGIN.left},${MARGIN.top})`);

    const plotViewport = rootG
      .append('g')
      .attr('clip-path', 'url(#d3-field-grid-clip)');

    const zoomLayer = plotViewport.append('g').attr('class', 'zoom-layer');

    // Metric gridlines group
    const gridG = zoomLayer.append('g').attr('class', 'grid-lines');
    const xStep = extentMode === 'focus' ? 2 : extentMode === 'plain' ? 10 : 4;
    const zStep = extentMode === 'focus' ? 2 : extentMode === 'plain' ? 10 : 4;

    const xTicks: number[] = [];
    for (let x = -Math.ceil(xHalf / xStep) * xStep; x <= xHalf; x += xStep) xTicks.push(x);
    const zTicks: number[] = [];
    for (let z = -Math.ceil(zHalf / zStep) * zStep; z <= zHalf; z += zStep) zTicks.push(z);

    gridG
      .selectAll('line.v-grid')
      .data(xTicks)
      .join('line')
      .attr('class', 'v-grid')
      .attr('x1', (d) => xScale(d))
      .attr('x2', (d) => xScale(d))
      .attr('y1', 0)
      .attr('y2', INNER_H)
      .attr('stroke', (d) => (d === 0 ? '#CBDCD2' : '#E6F0EA'))
      .attr('stroke-width', (d) => (d === 0 ? 1.1 : 0.75));

    gridG
      .selectAll('line.h-grid')
      .data(zTicks)
      .join('line')
      .attr('class', 'h-grid')
      .attr('x1', 0)
      .attr('x2', INNER_W)
      .attr('y1', (d) => yScale(d))
      .attr('y2', (d) => yScale(d))
      .attr('stroke', (d) => (d === 0 ? '#CBDCD2' : '#E6F0EA'))
      .attr('stroke-width', (d) => (d === 0 ? 1.1 : 0.75));

    // Filter fields that intersect visible bounds (or only active crop fields)
    const visibleFields = annotatedFields.filter((f) => {
      if (showOnlyActive && !f.cropSpec) return false;
      const pts = f.polygon.points;
      const maxAbsX = Math.max(...pts.map((p) => Math.abs(p.x)));
      const maxAbsZ = Math.max(...pts.map((p) => Math.abs(p.z)));
      return maxAbsX <= xHalf + 18 && maxAbsZ <= zHalf + 18;
    });

    const polyLine = d3
      .line<{ x: number; z: number }>()
      .x((d) => xScale(d.x))
      .y((d) => yScale(d.z));

    const fieldsG = zoomLayer.append('g').attr('class', 'fields-layer');

    fieldsG
      .selectAll('path.field-parcel')
      .data(visibleFields, (d: any) => d.polygon.id)
      .join('path')
      .attr('class', 'field-parcel')
      .attr('d', (d) => `${polyLine(d.polygon.points)}Z`)
      .attr('fill', (d) => {
        if (d.status === 'Active Mission') return '#D1FAE5';
        if (d.status === 'Completed Field') return '#E2F2E8';
        if (d.cropSpec) return d3.color(d.cropSpec.cropLeafCss)?.copy({ opacity: 0.24 })?.formatRgb() || '#D1FAE5';
        return KIND_STYLE[d.polygon.kind].fill;
      })
      .attr('fill-opacity', (d) => {
        if (d.status === 'Active Mission') return 0.94;
        if (d.status === 'Completed Field') return 0.72;
        if (d.cropSpec) return 0.95;
        return 0.62;
      })
      .attr('stroke', (d) => {
        if (selectedField?.polygon.id === d.polygon.id) return '#0F172A';
        if (d.status === 'Active Mission') return '#047857';
        if (d.priorityRank === 1) return '#D97706';
        if (d.cropSpec) return '#059669';
        return KIND_STYLE[d.polygon.kind].stroke;
      })
      .attr('stroke-width', (d) => {
        if (selectedField?.polygon.id === d.polygon.id) return 2.2;
        if (d.status === 'Active Mission') return 2.1;
        if (d.priorityRank === 1) return 1.85;
        if (d.cropSpec) return 1.35;
        return 0.75;
      })
      .attr('stroke-dasharray', (d) => (d.priorityRank === 1 ? '4,2' : null))
      .style('cursor', 'pointer')
      .on('mouseenter', function (event, d) {
        d3.select(this).attr('fill-opacity', 1);
        const [mx, my] = d3.pointer(event, svgEl);
        setHoveredInfo({ field: d, px: mx, py: my });
      })
      .on('mousemove', function (event, d) {
        const [mx, my] = d3.pointer(event, svgEl);
        setHoveredInfo({ field: d, px: mx, py: my });
      })
      .on('mouseleave', function (_event, d) {
        d3.select(this).attr(
          'fill-opacity',
          d.status === 'Active Mission'
            ? 0.94
            : d.status === 'Completed Field'
            ? 0.72
            : d.cropSpec
            ? 0.95
            : 0.62
        );
        setHoveredInfo(null);
      })
      .on('click', (_event, d) => {
        setSelectedFieldId(d.polygon.id);
      });

    // Planned Autonomous Priority Queue Path (Active -> #1 -> #2 -> ...)
    const orderedRouteNodes: AnnotatedField[] = [];
    const activeNode = annotatedFields.find((f) => f.status === 'Active Mission');
    if (activeNode) orderedRouteNodes.push(activeNode);
    annotatedFields
      .filter((f) => f.priorityRank !== null)
      .sort((a, b) => (a.priorityRank ?? 99) - (b.priorityRank ?? 99))
      .forEach((f) => orderedRouteNodes.push(f));

    if (orderedRouteNodes.length > 1) {
      const routeLine = d3
        .line<AnnotatedField>()
        .x((d) => xScale(d.polygon.center.x))
        .y((d) => yScale(d.polygon.center.z));

      zoomLayer
        .append('path')
        .datum(orderedRouteNodes)
        .attr('class', 'priority-dispatch-route')
        .attr('d', routeLine)
        .attr('fill', 'none')
        .attr('stroke', '#D97706')
        .attr('stroke-width', 1.4)
        .attr('stroke-dasharray', '5,4')
        .attr('stroke-opacity', 0.78)
        .style('pointer-events', 'none');
    }

    // Draw internal crop rows inside the central Active Mission Plot
    const rowsG = zoomLayer.append('g').attr('class', 'active-plot-rows');
    const rowSpanZ = activePlotBounds.maxZ - activePlotBounds.minZ - 0.42;
    for (let r = 0; r < totalRows; r++) {
      const rz =
        activePlotBounds.minZ +
        0.21 +
        (totalRows > 1 ? (r / (totalRows - 1)) * rowSpanZ : rowSpanZ / 2);
      rowsG
        .append('line')
        .attr('x1', xScale(activePlotBounds.minX + 0.24))
        .attr('x2', xScale(activePlotBounds.maxX - 0.24))
        .attr('y1', yScale(rz))
        .attr('y2', yScale(rz))
        .attr('stroke', r + 1 === currentRow ? '#047857' : '#6EE7B7')
        .attr('stroke-width', r + 1 === currentRow ? 1.4 : 0.9)
        .attr('stroke-dasharray', '3,2');
    }

    // Labels for the 8 active crop fields
    const labelsG = zoomLayer.append('g').attr('class', 'field-labels').style('pointer-events', 'none');
    const labeledFields = visibleFields.filter((f) => f.cropSpec !== null);

    const labelNodes = labelsG
      .selectAll('g.field-label')
      .data(labeledFields, (d: any) => d.polygon.id)
      .join('g')
      .attr('class', 'field-label')
      .attr(
        'transform',
        (d) => `translate(${xScale(d.polygon.center.x)},${yScale(d.polygon.center.z)})`
      );

    labelNodes
      .append('circle')
      .attr('r', (d) => (d.status === 'Active Mission' ? 0 : extentMode === 'plain' ? 2.5 : 3.2))
      .attr('cy', -9)
      .attr('fill', (d) =>
        d.priorityRank === 1
          ? '#D97706'
          : d.status === 'Completed Field'
          ? '#059669'
          : d.cropSpec?.cropAccentCss || '#059669'
      );

    if (extentMode !== 'plain') {
      labelNodes
        .append('text')
        .attr('text-anchor', 'middle')
        .attr('y', (d) =>
          d.status === 'Active Mission'
            ? yScale(activePlotBounds.minZ) - yScale(d.polygon.center.z) - 6
            : 2
        )
        .attr('font-family', 'IBM Plex Mono, monospace')
        .attr('font-size', (d) => (d.status === 'Active Mission' ? '10px' : '9.5px'))
        .attr('font-weight', (d) =>
          d.status === 'Active Mission' || d.priorityRank === 1 ? '700' : '600'
        )
        .attr('fill', (d) =>
          d.status === 'Active Mission'
            ? '#065F46'
            : d.priorityRank === 1
            ? '#B45309'
            : '#1E293B'
        )
        .style('paint-order', 'stroke')
        .style('stroke', 'rgba(255,255,255,0.92)')
        .style('stroke-width', '3px')
        .style('stroke-linejoin', 'round')
        .text((d) =>
          d.status === 'Active Mission'
            ? `${d.fieldCode} ${d.cropSpec?.shortName} (ACTIVE)`
            : d.priorityRank !== null
            ? `#${d.priorityRank} ${d.fieldCode} ${d.cropSpec?.shortName}`
            : d.status === 'Completed Field'
            ? `${d.fieldCode} ${d.cropSpec?.shortName} ✓`
            : `${d.fieldCode} ${d.cropSpec?.shortName}`
        );
    }

    // Dynamic LiDAR Scan Density Visualization Layer (sits below fleet & rover markers, zooms/pans with grid)
    zoomLayer.append('g').attr('class', 'lidar-scan-layer').style('pointer-events', 'none');

    // Autonomous Weeding Robot Fleet Layer (shows bots + weather-affected A* path efficiency)
    zoomLayer.append('g').attr('class', 'fleet-weeding-bots-layer').style('pointer-events', 'none');

    // Dynamic Rover Trail + Marker Group (updated smoothly by separate pose effect)
    const roverLayer = zoomLayer.append('g').attr('class', 'rover-layer');
    roverLayer
      .append('path')
      .attr('class', 'rover-trail')
      .attr('fill', 'none')
      .attr('stroke', '#059669')
      .attr('stroke-width', 1.75)
      .attr('stroke-opacity', 0.7);

    const roverMarker = roverLayer.append('g').attr('class', 'rover-marker');
    roverMarker
      .append('circle')
      .attr('class', 'rover-ring')
      .attr('r', 10)
      .attr('fill', 'rgba(5, 150, 105, 0.16)')
      .attr('stroke', '#059669')
      .attr('stroke-width', 1.25);

    roverMarker
      .append('path')
      .attr('class', 'rover-arrow')
      .attr('d', 'M 7 0 L -5 -4.5 L -2.5 0 L -5 4.5 Z')
      .attr('fill', '#047857')
      .attr('stroke', '#FFFFFF')
      .attr('stroke-width', 1.1);

    // Viewport-locked Weather Overlay Layer (rain tint, rain streaks, wind vector arrows, HUD readout)
    plotViewport.append('g').attr('class', 'weather-overlay-layer').style('pointer-events', 'none');

    // Axes (outside clip-path)
    const xAxis = d3
      .axisBottom(xScale)
      .ticks(extentMode === 'plain' ? 8 : 10)
      .tickSize(4)
      .tickFormat((d) => `${d}m`);

    const yAxis = d3
      .axisLeft(yScale)
      .ticks(6)
      .tickSize(4)
      .tickFormat((d) => `${d}m`);

    const xAxisG = rootG
      .append('g')
      .attr('class', 'x-axis')
      .attr('transform', `translate(0,${INNER_H})`)
      .call(xAxis);

    const yAxisG = rootG.append('g').attr('class', 'y-axis').call(yAxis);

    [xAxisG, yAxisG].forEach((ax) => {
      ax.selectAll('path, line').attr('stroke', '#CBD5E1');
      ax.selectAll('text')
        .attr('fill', '#64748B')
        .attr('font-family', 'IBM Plex Mono, monospace')
        .attr('font-size', '10px');
    });

    // D3 Zoom & Pan interaction
    const zoom = d3
      .zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.85, 6])
      .translateExtent([
        [-INNER_W * 0.4, -INNER_H * 0.4],
        [INNER_W * 1.4, INNER_H * 1.4],
      ])
      .on('zoom', (event) => {
        zoomLayer.attr('transform', event.transform.toString());
        const zx = event.transform.rescaleX(xScale);
        const zy = event.transform.rescaleY(yScale);
        xAxisG.call(xAxis.scale(zx));
        yAxisG.call(yAxis.scale(zy));
        [xAxisG, yAxisG].forEach((ax) => {
          ax.selectAll('path, line').attr('stroke', '#CBD5E1');
          ax.selectAll('text')
            .attr('fill', '#64748B')
            .attr('font-family', 'IBM Plex Mono, monospace')
            .attr('font-size', '10px');
        });
      });

    zoomBehaviorRef.current = zoom;
    svg.call(zoom);
  }, [annotatedFields, extentMode, showOnlyActive, selectedField, activePlotBounds, totalRows, currentRow]);

  // Fast pose-only update effect (updates rover marker & breadcrumb trail smoothly without re-creating the SVG)
  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const { xHalf, zHalf } = extentForMode(extentMode);
    const xScale = d3.scaleLinear().domain([-xHalf, xHalf]).range([0, INNER_W]);
    const yScale = d3.scaleLinear().domain([-zHalf, zHalf]).range([0, INNER_H]);

    const svg = d3.select(svgEl);
    const rx = xScale(roverGridPose.x);
    const ry = yScale(roverGridPose.z);

    const isAlert = phase === 'FAULT' || phase === 'ESTOP_HALTED';
    const isHold = phase === 'OBSTACLE_HOLD' || phase === 'ROW_END_STOP' || phase === 'PAUSED';
    const markerFill = isAlert ? '#DC2626' : isHold ? '#D97706' : '#047857';
    const ringFill = isAlert
      ? 'rgba(220, 38, 38, 0.2)'
      : isHold
      ? 'rgba(217, 119, 6, 0.2)'
      : 'rgba(5, 150, 105, 0.18)';

    const trailLine = d3
      .line<{ x: number; z: number }>()
      .x((d) => xScale(d.x))
      .y((d) => yScale(d.z));

    svg.select('path.rover-trail').attr('d', trailLine(trailRef.current) || '');

    const marker = svg
      .select('g.rover-marker')
      .attr('transform', `translate(${rx},${ry}) rotate(${roverGridPose.yawDeg})`);

    marker.select('circle.rover-ring').attr('fill', ringFill).attr('stroke', markerFill);
    marker.select('path.rover-arrow').attr('fill', markerFill);

    // Update LiDAR Scan Density Layer without rebuilding the SVG
    const lidarG = svg
      .select<SVGGElement>('g.lidar-scan-layer')
      .attr('transform', `translate(${rx},${ry}) rotate(${roverGridPose.yawDeg})`);

    lidarG.selectAll('*').remove();

    if (lidarConfig.enabled && lidarMetrics.rayCount > 0) {
      const pxPerGridM = Math.abs(xScale(1) - xScale(0));
      const plotGridW = Math.max(0.5, activePlotBounds.maxX - activePlotBounds.minX);
      const plotScaleRatio = plotGridW / Math.max(1, worldW);
      const rangeGridM = Math.max(
        1.1,
        lidarConfig.rangeM * plotScaleRatio * weatherImpact.lidarRangeFactor
      );
      const rangePx = Math.max(16, rangeGridM * pxPerGridM);

      const fovRad = (lidarMetrics.fovDeg * Math.PI) / 180;
      const densityFactor = Math.max(0.25, Math.min(1, lidarConfig.densityPct / 100));
      const modeBoost = lidarConfig.mode === 'forward' ? 1.28 : lidarConfig.mode === 'sector_240' ? 1.1 : 1.0;

      // Stepped concentric scan-density bands (d3.arc angle 0 = up, +PI/2 = +X forward)
      const arcCenter = Math.PI / 2;
      const startArc = lidarConfig.mode === '360' ? 0 : arcCenter - fovRad / 2;
      const endArc = lidarConfig.mode === '360' ? Math.PI * 2 : arcCenter + fovRad / 2;

      const bands = [
        { inner: 0, outer: rangePx * 0.42, alpha: Math.min(0.32, (0.14 + densityFactor * 0.12) * modeBoost) },
        { inner: rangePx * 0.42, outer: rangePx * 0.74, alpha: Math.min(0.22, (0.08 + densityFactor * 0.09) * modeBoost) },
        { inner: rangePx * 0.74, outer: rangePx, alpha: Math.min(0.14, (0.04 + densityFactor * 0.06) * modeBoost) },
      ];

      const arcGen = d3.arc<{ inner: number; outer: number; alpha: number }>()
        .innerRadius((d) => d.inner)
        .outerRadius((d) => d.outer)
        .startAngle(startArc)
        .endAngle(endArc);

      lidarG
        .selectAll('path.lidar-density-band')
        .data(bands)
        .join('path')
        .attr('class', 'lidar-density-band')
        .attr('d', (d) => arcGen(d) || '')
        .attr('fill', '#06B6D4')
        .attr('fill-opacity', (d) => d.alpha);

      // Outer FOV perimeter arc & radial FOV boundary lines
      const outerArcGen = d3.arc<unknown>()
        .innerRadius(rangePx)
        .outerRadius(rangePx)
        .startAngle(startArc)
        .endAngle(endArc);

      lidarG
        .append('path')
        .attr('class', 'lidar-fov-perimeter')
        .attr('d', outerArcGen({}) || '')
        .attr('fill', 'none')
        .attr('stroke', '#0891B2')
        .attr('stroke-width', 1.15)
        .attr('stroke-dasharray', '4,3')
        .attr('stroke-opacity', 0.72);

      if (lidarConfig.mode !== '360') {
        [-fovRad / 2, fovRad / 2].forEach((edgeAngle) => {
          lidarG
            .append('line')
            .attr('class', 'lidar-fov-edge')
            .attr('x1', 0)
            .attr('y1', 0)
            .attr('x2', Math.cos(edgeAngle) * rangePx)
            .attr('y2', Math.sin(edgeAngle) * rangePx)
            .attr('stroke', '#0891B2')
            .attr('stroke-width', 1.1)
            .attr('stroke-opacity', 0.65);
        });
      }

      // Compute raycast intersections against nearby parcel boundaries in grid coordinates
      const yawRad = (roverGridPose.yawDeg * Math.PI) / 180;
      const candidatePolys = annotatedFields.filter(
        (f) =>
          Math.hypot(f.polygon.center.x - roverGridPose.x, f.polygon.center.z - roverGridPose.z) <=
          rangeGridM + 8
      );

      interface LidarRayDatum {
        x2: number;
        y2: number;
        hitBoundary: boolean;
      }
      interface LidarHitDot {
        cx: number;
        cy: number;
        isBoundary: boolean;
      }

      const rayData: LidarRayDatum[] = [];
      const hitDots: LidarHitDot[] = [];
      const rayCount = lidarMetrics.rayCount;
      const samplesPerRay = lidarMetrics.samplesPerRay;

      for (let i = 0; i < rayCount; i++) {
        const frac =
          lidarConfig.mode === '360'
            ? i / rayCount
            : rayCount > 1
            ? i / (rayCount - 1)
            : 0.5;
        const localAngle = lidarConfig.mode === '360' ? frac * Math.PI * 2 : (frac - 0.5) * fovRad;
        const worldAngle = yawRad + localAngle;
        const wdx = Math.cos(worldAngle);
        const wdz = Math.sin(worldAngle);

        let minHitGridM = rangeGridM;
        let hitBoundary = false;

        for (let p = 0; p < candidatePolys.length; p++) {
          const pts = candidatePolys[p].polygon.points;
          for (let k = 0; k < pts.length; k++) {
            const a = pts[k];
            const b = pts[(k + 1) % pts.length];
            const dHit = rayIntersectSegmentDist(
              roverGridPose.x,
              roverGridPose.z,
              wdx,
              wdz,
              a.x,
              a.z,
              b.x,
              b.z
            );
            if (dHit !== null && dHit > 0.25 && dHit < minHitGridM) {
              minHitGridM = dHit;
              hitBoundary = true;
            }
          }
        }

        const rayPx = Math.min(rangePx, Math.max(10, minHitGridM * pxPerGridM));
        const ldx = Math.cos(localAngle);
        const ldz = Math.sin(localAngle);

        rayData.push({
          x2: ldx * rayPx,
          y2: ldz * rayPx,
          hitBoundary,
        });

        for (let sIdx = 1; sIdx <= samplesPerRay; sIdx++) {
          const isLast = sIdx === samplesPerRay;
          const rFrac = isLast ? 1.0 : sIdx / (samplesPerRay + 0.35);
          const distPx = rayPx * rFrac;
          hitDots.push({
            cx: ldx * distPx,
            cy: ldz * distPx,
            isBoundary: isLast && hitBoundary,
          });
        }
      }

      lidarG
        .selectAll('line.lidar-ray')
        .data(rayData)
        .join('line')
        .attr('class', 'lidar-ray')
        .attr('x1', 0)
        .attr('y1', 0)
        .attr('x2', (d) => d.x2)
        .attr('y2', (d) => d.y2)
        .attr('stroke', '#0891B2')
        .attr('stroke-width', lidarConfig.mode === 'forward' ? 0.85 : 0.65)
        .attr('stroke-opacity', 0.22 + densityFactor * 0.24);

      lidarG
        .selectAll('circle.lidar-hit')
        .data(hitDots)
        .join('circle')
        .attr('class', 'lidar-hit')
        .attr('cx', (d) => d.cx)
        .attr('cy', (d) => d.cy)
        .attr('r', (d) => (d.isBoundary ? 1.85 : 1.15))
        .attr('fill', (d) => (d.isBoundary ? '#0E7490' : '#06B6D4'))
        .attr('fill-opacity', (d) => (d.isBoundary ? 0.88 : 0.45 + densityFactor * 0.3));
    }
  }, [
    roverGridPose,
    extentMode,
    phase,
    lidarConfig,
    lidarMetrics,
    weatherImpact.lidarRangeFactor,
    annotatedFields,
    activePlotBounds,
    worldW,
  ]);

  // Update autonomous weeding robots + weather overlay layers smoothly without rebuilding SVG geometry
  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const { xHalf, zHalf } = extentForMode(extentMode);
    const xScale = d3.scaleLinear().domain([-xHalf, xHalf]).range([0, INNER_W]);
    const yScale = d3.scaleLinear().domain([-zHalf, zHalf]).range([0, INNER_H]);
    const svg = d3.select(svgEl);

    // 1. Collaborative Weeding Robot Fleet Layer (projected onto D3 crop sector space)
    const fleetG = svg.select<SVGGElement>('g.fleet-weeding-bots-layer');
    fleetG.selectAll('*').remove();

    if (fleetWeedingBots.length > 0) {
      const toD3X = (wxM: number) => (wxM / ESTATE_HALF_X) * 20;
      const toD3Z = (wzM: number) => (wzM / ESTATE_HALF_Z) * 11;

      const activeBotIds = new Set(fleetWeedingBots.map((b: FleetWeedingBotOverlay) => b.deviceId));
      for (const existingId of Array.from(fleetTrailsRef.current.keys())) {
        if (!activeBotIds.has(existingId)) {
          fleetTrailsRef.current.delete(existingId);
        }
      }

      const botLookup = new Map<string, { px: number; py: number }>();

      const botData = fleetWeedingBots.map((bot: FleetWeedingBotOverlay) => {
        const effColor =
          bot.efficiencyPct >= 85
            ? '#059669'
            : bot.efficiencyPct >= 65
            ? '#D97706'
            : '#DC2626';
        const d3x = toD3X(bot.xM);
        const d3z = toD3Z(bot.zM);
        const px = xScale(d3x);
        const py = yScale(d3z);
        botLookup.set(bot.deviceId, { px, py });

        const prevTrail = fleetTrailsRef.current.get(bot.deviceId) ?? [];
        const lastPt = prevTrail[prevTrail.length - 1];
        if (!lastPt || Math.hypot(d3x - lastPt.x, d3z - lastPt.z) > 0.25) {
          const nextTrail =
            lastPt && Math.hypot(d3x - lastPt.x, d3z - lastPt.z) > 4.5
              ? [{ x: d3x, z: d3z }]
              : [...prevTrail.slice(-24), { x: d3x, z: d3z }];
          fleetTrailsRef.current.set(bot.deviceId, nextTrail);
        }

        const trailPts = fleetTrailsRef.current.get(bot.deviceId) ?? [];
        const trailStr =
          trailPts.length > 1
            ? trailPts
                .map(
                  (pt, idx) =>
                    `${idx === 0 ? 'M' : 'L'} ${xScale(pt.x).toFixed(1)} ${yScale(pt.z).toFixed(1)}`
                )
                .join(' ')
            : '';

        const deg = -(bot.headingRad * 180) / Math.PI;
        const pts: Array<[number, number]> = [
          [px, py],
          ...bot.pathWaypoints.slice(0, 8).map((wp): [number, number] => [
            xScale(toD3X(wp.x_m)),
            yScale(toD3Z(wp.z_m)),
          ]),
        ];
        const targetPx = bot.targetCoords
          ? {
              x: xScale(toD3X(bot.targetCoords.x_m)),
              y: yScale(toD3Z(bot.targetCoords.z_m)),
            }
          : pts.length > 1
          ? { x: pts[pts.length - 1][0], y: pts[pts.length - 1][1] }
          : null;

        const shortTag = bot.deviceId.replace('rover-', 'R');
        return {
          bot,
          effColor,
          px,
          py,
          deg,
          trailStr,
          pathStr:
            pts.length > 1
              ? pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ')
              : '',
          targetPx,
          shortTag,
        };
      });

      // 1a. Inter-robot peer coordination & deconfliction links
      if (showCoordinationLinks && collaborativeLinks.length > 0) {
        const resolvedLinks = collaborativeLinks
          .map((lnk: CollaborativeLinkRecord) => {
            const a = botLookup.get(lnk.from_id);
            const b = botLookup.get(lnk.to_id);
            if (!a || !b) return null;
            return {
              ...lnk,
              x1: a.px,
              y1: a.py,
              x2: b.px,
              y2: b.py,
            };
          })
          .filter((item): item is NonNullable<typeof item> => item !== null);

        fleetG
          .selectAll<SVGLineElement, (typeof resolvedLinks)[number]>('line.collab-mesh-link')
          .data(resolvedLinks)
          .join('line')
          .attr('class', 'collab-mesh-link')
          .attr('x1', (d) => d.x1.toFixed(1))
          .attr('y1', (d) => d.y1.toFixed(1))
          .attr('x2', (d) => d.x2.toFixed(1))
          .attr('y2', (d) => d.y2.toFixed(1))
          .attr('stroke', (d) =>
            d.link_kind === 'row_formation'
              ? '#0284C7'
              : d.link_kind === 'deconfliction'
              ? '#D97706'
              : '#10B981'
          )
          .attr('stroke-width', 1.15)
          .attr('stroke-opacity', 0.48)
          .attr('stroke-dasharray', (d) => (d.link_kind === 'row_formation' ? '2,2' : '4,3'));

        fleetG
          .selectAll<SVGCircleElement, (typeof resolvedLinks)[number]>('circle.collab-link-mid')
          .data(resolvedLinks)
          .join('circle')
          .attr('class', 'collab-link-mid')
          .attr('cx', (d) => ((d.x1 + d.x2) * 0.5).toFixed(1))
          .attr('cy', (d) => ((d.y1 + d.y2) * 0.5).toFixed(1))
          .attr('r', 1.9)
          .attr('fill', (d) =>
            d.link_kind === 'row_formation'
              ? '#0284C7'
              : d.link_kind === 'deconfliction'
              ? '#D97706'
              : '#10B981'
          )
          .attr('fill-opacity', 0.72);
      }

      // 1b. Collaborative A* trajectories, swarm trails, and reserved target rings
      if (showCollaborativeRoutes) {
        fleetG
          .selectAll<SVGPathElement, (typeof botData)[number]>('path.fleet-bot-trail')
          .data(botData.filter((d) => d.trailStr.length > 0))
          .join('path')
          .attr('class', 'fleet-bot-trail')
          .attr('d', (d) => d.trailStr)
          .attr('fill', 'none')
          .attr('stroke', (d) => (d.bot.userSpawned ? '#7C3AED' : d.effColor))
          .attr('stroke-width', 1.4)
          .attr('stroke-opacity', 0.28)
          .attr('stroke-linecap', 'round');

        fleetG
          .selectAll<SVGPathElement, (typeof botData)[number]>('path.fleet-bot-path')
          .data(botData.filter((d) => d.pathStr.length > 0))
          .join('path')
          .attr('class', 'fleet-bot-path')
          .attr('d', (d) => d.pathStr)
          .attr('fill', 'none')
          .attr('stroke', (d) => (d.bot.userSpawned ? '#7C3AED' : d.effColor))
          .attr('stroke-width', (d) => (d.bot.userSpawned ? 1.55 : 1.15))
          .attr('stroke-opacity', (d) => (d.bot.userSpawned ? 0.75 : 0.54))
          .attr('stroke-dasharray', '4,3');

        const targetNodes = fleetG
          .selectAll<SVGGElement, (typeof botData)[number]>('g.collab-target-marker')
          .data(botData.filter((d) => d.targetPx !== null))
          .join('g')
          .attr('class', 'collab-target-marker')
          .attr(
            'transform',
            (d) => `translate(${d.targetPx!.x.toFixed(1)},${d.targetPx!.y.toFixed(1)})`
          );

        targetNodes
          .append('circle')
          .attr('r', 3.4)
          .attr('fill', 'none')
          .attr('stroke', (d) => (d.bot.userSpawned ? '#7C3AED' : d.effColor))
          .attr('stroke-width', 1.0)
          .attr('stroke-opacity', 0.7);

        targetNodes
          .append('circle')
          .attr('r', 1.2)
          .attr('fill', (d) => (d.bot.userSpawned ? '#7C3AED' : d.effColor))
          .attr('fill-opacity', 0.8);
      }

      const botNodes = fleetG
        .selectAll<SVGGElement, (typeof botData)[number]>('g.fleet-bot-node')
        .data(botData)
        .join('g')
        .attr('class', 'fleet-bot-node')
        .attr('transform', (d) => `translate(${d.px.toFixed(1)},${d.py.toFixed(1)})`);

      botNodes
        .filter((d) => Boolean(d.bot.userSpawned))
        .append('circle')
        .attr('r', 7.4)
        .attr('fill', 'rgba(124, 58, 237, 0.14)')
        .attr('stroke', '#7C3AED')
        .attr('stroke-width', 1)
        .attr('stroke-dasharray', '2,2');

      botNodes
        .append('circle')
        .attr('r', 4.6)
        .attr('fill', (d) => (d.bot.userSpawned ? '#7C3AED' : d.effColor))
        .attr('fill-opacity', 0.92)
        .attr('stroke', '#FFFFFF')
        .attr('stroke-width', 1.15);

      botNodes
        .append('path')
        .attr('transform', (d) => `rotate(${d.deg.toFixed(1)})`)
        .attr('d', 'M 6.2 0 L 1.7 -2.2 L 1.7 2.2 Z')
        .attr('fill', (d) => (d.bot.userSpawned ? '#7C3AED' : d.effColor));

      botNodes
        .append('text')
        .attr('y', -8.2)
        .attr('text-anchor', 'middle')
        .attr('font-family', 'IBM Plex Mono, monospace')
        .attr('font-size', '8px')
        .attr('font-weight', '600')
        .attr('fill', (d) => (d.bot.userSpawned ? '#5B21B6' : '#0F172A'))
        .style('paint-order', 'stroke')
        .style('stroke', 'rgba(255,255,255,0.94)')
        .style('stroke-width', '2.6px')
        .text((d) =>
          d.bot.targetFieldLabel
            ? `${d.shortTag}→${d.bot.targetFieldLabel} · ${d.bot.efficiencyPct}%`
            : `${d.shortTag} · ${d.bot.efficiencyPct}%`
        );
    }

    // 2. Simulated Wind & Rain Weather Overlay Layer
    const weatherG = svg.select<SVGGElement>('g.weather-overlay-layer');
    weatherG.selectAll('*').remove();

    if (weatherConfig.enabled) {
      const rainNorm = Math.max(0, Math.min(1, weatherConfig.rainIntensityPct / 100));
      const windNorm = Math.max(0, Math.min(1, weatherConfig.windSpeedKmh / 45));

      // Rain cloud wash tint across viewport
      if (rainNorm > 0.01) {
        weatherG
          .append('rect')
          .attr('class', 'weather-rain-tint')
          .attr('x', 0)
          .attr('y', 0)
          .attr('width', INNER_W)
          .attr('height', INNER_H)
          .attr('fill', '#0E7490')
          .attr('fill-opacity', Number((rainNorm * 0.14).toFixed(3)));
      }

      // Wind vector flow arrows oriented along windDirectionDeg (0=N/up, 90=E/right)
      const windScreenRad = ((weatherConfig.windDirectionDeg - 90) * Math.PI) / 180;
      const windSvgDeg = weatherConfig.windDirectionDeg - 90;
      const windVx = Math.cos(windScreenRad);
      const windVy = Math.sin(windScreenRad);

      if (weatherConfig.windSpeedKmh >= 3) {
        const windCols = windNorm > 0.55 ? 6 : 4;
        const windRows = windNorm > 0.55 ? 4 : 3;
        const windPoints: Array<{ x: number; y: number; scale: number }> = [];
        for (let r = 0; r < windRows; r++) {
          for (let c = 0; c < windCols; c++) {
            const x = ((c + (r % 2 === 0 ? 0.45 : 0.68)) / windCols) * INNER_W;
            const y = ((r + 0.52) / windRows) * INNER_H;
            windPoints.push({ x, y, scale: 0.72 + windNorm * 0.55 });
          }
        }

        const windOpacity = Number((0.26 + windNorm * 0.54).toFixed(2));
        const arrowLen = Math.round(16 + windNorm * 24);
        const windArrows = weatherG
          .selectAll<SVGGElement, (typeof windPoints)[number]>('g.weather-wind-vector')
          .data(windPoints)
          .join('g')
          .attr('class', 'weather-wind-vector')
          .attr(
            'transform',
            (d) => `translate(${d.x.toFixed(1)},${d.y.toFixed(1)}) rotate(${windSvgDeg.toFixed(1)})`
          )
          .attr('opacity', windOpacity);

        windArrows
          .append('line')
          .attr('x1', -arrowLen * 0.55)
          .attr('y1', 0)
          .attr('x2', arrowLen * 0.45)
          .attr('y2', 0)
          .attr('stroke', '#0284C7')
          .attr('stroke-width', 1.2 + windNorm * 0.8)
          .attr('stroke-linecap', 'round');

        windArrows
          .append('path')
          .attr(
            'd',
            `M ${(arrowLen * 0.45).toFixed(1)} 0 L ${(arrowLen * 0.45 - 5.2).toFixed(1)} -3.1 L ${(
              arrowLen * 0.45 -
              3.4
            ).toFixed(1)} 0 L ${(arrowLen * 0.45 - 5.2).toFixed(1)} 3.1 Z`
          )
          .attr('fill', '#0284C7');
      }

      // Slanted Raindrop Streaks deflected by wind vector
      if (weatherConfig.rainIntensityPct >= 5) {
        const dropCount = Math.round(14 + rainNorm * 88);
        const slantX = windVx * (4 + windNorm * 14);
        const dropFallY = 10 + rainNorm * 14 + Math.max(0, windVy) * 4;
        const seedOffset = fleetWeedingBots[0]
          ? ((Math.round(fleetWeedingBots[0].xM * 17) % 29) + 29) % 29
          : 0;

        interface RainStreakDatum {
          x1: number;
          y1: number;
          x2: number;
          y2: number;
          opacity: number;
        }

        const streaks: RainStreakDatum[] = [];
        for (let i = 0; i < dropCount; i++) {
          const h1 = ((i * 97 + seedOffset * 13) % 997) / 997;
          const h2 = ((i * 233 + seedOffset * 31) % 991) / 991;
          const x1 = h1 * INNER_W;
          const y1 = h2 * INNER_H;
          streaks.push({
            x1,
            y1,
            x2: x1 + slantX,
            y2: y1 + dropFallY,
            opacity: Number((0.28 + rainNorm * 0.46).toFixed(2)),
          });
        }

        weatherG
          .selectAll<SVGLineElement, RainStreakDatum>('line.weather-rain-streak')
          .data(streaks)
          .join('line')
          .attr('class', 'weather-rain-streak')
          .attr('x1', (d) => d.x1.toFixed(1))
          .attr('y1', (d) => d.y1.toFixed(1))
          .attr('x2', (d) => d.x2.toFixed(1))
          .attr('y2', (d) => d.y2.toFixed(1))
          .attr('stroke', '#0284C7')
          .attr('stroke-width', 0.9 + rainNorm * 0.5)
          .attr('stroke-opacity', (d) => d.opacity)
          .attr('stroke-linecap', 'round');
      }

      // Compact HUD pill inside viewport showing Wind / Rain / Pathfinding Efficiency
      const hudLabel = `Wind ${weatherConfig.windSpeedKmh} km/h ${weatherImpact.compassLabel} · Rain ${weatherConfig.rainIntensityPct}% · Eff ${weatherImpact.pathfindingEfficiencyPct}%`;
      const hudW = Math.max(210, hudLabel.length * 6.3 + 18);
      const hudG = weatherG
        .append('g')
        .attr('class', 'weather-hud-badge')
        .attr('transform', `translate(${(INNER_W - hudW - 8).toFixed(1)}, 8)`);

      hudG
        .append('rect')
        .attr('width', hudW)
        .attr('height', 21)
        .attr('rx', 4)
        .attr('fill', 'rgba(255, 255, 255, 0.9)')
        .attr('stroke', weatherImpact.pathfindingEfficiencyPct < 65 ? '#FCA5A5' : '#BAE6FD')
        .attr('stroke-width', 1);

      hudG
        .append('text')
        .attr('x', hudW / 2)
        .attr('y', 14)
        .attr('text-anchor', 'middle')
        .attr('font-family', 'IBM Plex Mono, monospace')
        .attr('font-size', '10px')
        .attr('font-weight', '600')
        .attr(
          'fill',
          weatherImpact.pathfindingEfficiencyPct < 65
            ? '#B91C1C'
            : weatherImpact.pathfindingEfficiencyPct < 85
            ? '#B45309'
            : '#0369A1'
        )
        .text(hudLabel);
    }
  }, [
    extentMode,
    weatherConfig,
    weatherImpact,
    fleetWeedingBots,
    collaborativeLinks,
    coordinationMode,
    showCollaborativeRoutes,
    showCoordinationLinks,
  ]);

  const handleSvgClick = (e: { clientX: number; clientY: number }) => {
    if (!spawnOnMapClick || !onSpawnBotAtGrid || !svgRef.current) return;
    const svgEl = svgRef.current;
    const rect = svgEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const svgX = ((e.clientX - rect.left) / rect.width) * SVG_W - MARGIN.left;
    const svgY = ((e.clientY - rect.top) / rect.height) * SVG_H - MARGIN.top;
    if (svgX < 0 || svgX > INNER_W || svgY < 0 || svgY > INNER_H) return;

    const transform = d3.zoomTransform(svgEl);
    const [unzoomX, unzoomY] = transform.invert([svgX, svgY]);

    const { xHalf, zHalf } = extentForMode(extentMode);
    const xScale = d3.scaleLinear().domain([-xHalf, xHalf]).range([0, INNER_W]);
    const yScale = d3.scaleLinear().domain([-zHalf, zHalf]).range([0, INNER_H]);

    const d3x = xScale.invert(unzoomX);
    const d3z = yScale.invert(unzoomY);

    const worldXM = Math.max(-(ESTATE_HALF_X - 1.5), Math.min(ESTATE_HALF_X - 1.5, (d3x / 20) * ESTATE_HALF_X));
    const worldZM = Math.max(-(ESTATE_HALF_Z - 1.5), Math.min(ESTATE_HALF_Z - 1.5, (d3z / 11) * ESTATE_HALF_Z));
    onSpawnBotAtGrid(worldXM, worldZM);
  };

  const handleResetZoom = () => {
    if (!svgRef.current || !zoomBehaviorRef.current) return;
    d3.select(svgRef.current)
      .transition()
      .duration(220)
      .call(zoomBehaviorRef.current.transform, d3.zoomIdentity);
  };

  const distFromRoverM = selectedField
    ? Math.hypot(
        selectedField.polygon.center.x - roverGridPose.x,
        selectedField.polygon.center.z - roverGridPose.z
      )
    : 0;

  return (
    <section
      aria-label="D3 2D Agricultural Field Grid Map"
      className="bg-white border border-[#174D36]/12 rounded-lg p-4 space-y-3"
    >
      {/* Header + View Mode Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#174D36]/12 pb-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Compass className="w-4 h-4 text-[#174D36] shrink-0" />
            <h3 className="text-sm font-semibold text-slate-900">
              2D Agricultural Field Grid Map (D3)
            </h3>
          </div>
          <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-2">
            <span>{activeCropFields.length} Active Crop Fields</span>
            <span aria-hidden="true">·</span>
            <span>{annotatedFields.length} Total Plain Parcels</span>
            <span aria-hidden="true">·</span>
            <span>Scroll to zoom, drag to pan, click any field to inspect</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Extent Segmented Control */}
          <div className="inline-flex items-center p-0.5 rounded-md bg-[#F7F8F2] border border-[#174D36]/12 text-xs">
            <button
              type="button"
              onClick={() => setExtentMode('sector')}
              className={`px-2.5 py-1 rounded font-medium transition-colors whitespace-nowrap cursor-pointer ${
                extentMode === 'sector'
                  ? 'bg-white text-emerald-800 border border-emerald-200 font-semibold'
                  : 'text-slate-600 hover:text-emerald-800 border border-transparent'
              }`}
            >
              Active Grid
            </button>
            <button
              type="button"
              onClick={() => setExtentMode('focus')}
              className={`px-2.5 py-1 rounded font-medium transition-colors whitespace-nowrap flex items-center gap-1 cursor-pointer ${
                extentMode === 'focus'
                  ? 'bg-white text-emerald-800 border border-emerald-200 font-semibold'
                  : 'text-slate-600 hover:text-emerald-800 border border-transparent'
              }`}
            >
              <LocateFixed className="w-3 h-3" />
              <span>Focus Rover</span>
            </button>
            <button
              type="button"
              onClick={() => setExtentMode('plain')}
              className={`px-2.5 py-1 rounded font-medium transition-colors whitespace-nowrap flex items-center gap-1 cursor-pointer ${
                extentMode === 'plain'
                  ? 'bg-white text-emerald-800 border border-emerald-200 font-semibold'
                  : 'text-slate-600 hover:text-emerald-800 border border-transparent'
              }`}
            >
              <Maximize2 className="w-3 h-3" />
              <span>Full Plain</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowOnlyActive((v) => !v)}
            className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
              showOnlyActive
                ? 'bg-emerald-50 border-emerald-400 text-emerald-800'
                : 'bg-[#F7F8F2] border-[#174D36]/12 text-slate-600 hover:border-emerald-300'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>{showOnlyActive ? 'Active 8 Only' : 'All Parcels'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (!onChangeLidarConfig) return;
              const nextMode: LidarScanMode =
                !lidarConfig.enabled
                  ? lidarConfig.mode
                  : lidarConfig.mode === '360'
                  ? 'forward'
                  : lidarConfig.mode === 'forward'
                  ? 'sector_240'
                  : '360';
              onChangeLidarConfig({
                ...lidarConfig,
                enabled: true,
                mode: nextMode,
              });
            }}
            disabled={!onChangeLidarConfig}
            title="Cycle LiDAR scan mode overlay on D3 map"
            className={`px-2.5 py-1.5 text-xs font-mono font-medium rounded-md border transition-colors whitespace-nowrap flex items-center gap-1.5 ${
              onChangeLidarConfig ? 'cursor-pointer' : 'cursor-default'
            } ${
              lidarConfig.enabled
                ? 'bg-cyan-50 border-cyan-300 text-cyan-900 hover:bg-cyan-100/70'
                : 'bg-[#F7F8F2] border-[#174D36]/12 text-slate-500'
            }`}
          >
            <Radar className="w-3.5 h-3.5 text-cyan-700" />
            <span>
              {lidarConfig.enabled
                ? `LiDAR ${lidarMetrics.modeLabel} · ${lidarConfig.densityPct}%`
                : 'LiDAR Off'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (!onChangeWeatherConfig) return;
              onChangeWeatherConfig({
                ...weatherConfig,
                enabled: !weatherConfig.enabled,
              });
            }}
            disabled={!onChangeWeatherConfig}
            title="Toggle simulated wind and rain overlay on D3 map"
            className={`px-2.5 py-1.5 text-xs font-mono font-medium rounded-md border transition-colors whitespace-nowrap flex items-center gap-1.5 ${
              onChangeWeatherConfig ? 'cursor-pointer' : 'cursor-default'
            } ${
              weatherConfig.enabled
                ? weatherImpact.pathfindingEfficiencyPct < 65
                  ? 'bg-rose-50 border-rose-300 text-rose-800 hover:bg-rose-100/70'
                  : 'bg-sky-50 border-sky-300 text-sky-900 hover:bg-sky-100/70'
                : 'bg-[#F7F8F2] border-[#174D36]/12 text-slate-500'
            }`}
          >
            <CloudRain className="w-3.5 h-3.5 text-sky-700" />
            <span>
              {weatherConfig.enabled
                ? `Weather · ${weatherImpact.pathfindingEfficiencyPct}% Eff`
                : 'Weather Off'}
            </span>
          </button>

          {onToggleSpawnOnMapClick && (
            <button
              type="button"
              onClick={onToggleSpawnOnMapClick}
              title="Toggle Click-to-Spawn weeding robot mode on the D3 map"
              className={`px-2.5 py-1.5 text-xs font-mono font-medium rounded-md border transition-colors whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                spawnOnMapClick
                  ? 'bg-emerald-600 border-emerald-700 text-white'
                  : 'bg-[#F7F8F2] border-[#174D36]/12 text-slate-700 hover:border-emerald-400'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>
                {spawnOnMapClick ? 'Click Grid to Spawn' : `Fleet (${fleetWeedingBots.length})`}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={handleResetZoom}
            title="Reset D3 map pan & zoom"
            className="p-1.5 rounded-md border border-[#174D36]/12 bg-[#F7F8F2] hover:bg-emerald-50 text-slate-600 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* D3 Interactive SVG Canvas */}
      <div className="relative rounded-md border border-[#174D36]/12 bg-[#FAFDFB] overflow-hidden">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          onClick={handleSvgClick}
          className={`w-full h-auto block select-none ${
            spawnOnMapClick ? 'cursor-crosshair' : ''
          }`}
          role="img"
          aria-label="Interactive D3 2D spatial map showing active agricultural fields and live rover grid coordinates"
        />
        {spawnOnMapClick && (
          <div className="pointer-events-none absolute top-2 left-2 z-10 bg-emerald-700/92 text-white px-2.5 py-1 rounded text-[11px] font-medium">
            Click anywhere inside the D3 field grid to spawn a collaborative weeding robot
          </div>
        )}

        {/* Hover Inspection Tooltip (smart edge clamping) */}
        {hoveredInfo && (
          <div
            className="pointer-events-none absolute z-10 bg-white border border-[#174D36]/15 rounded-md px-2.5 py-2 shadow-sm text-[11px] max-w-[220px]"
            style={{
              left: `${Math.min(72, Math.max(3, (hoveredInfo.px / SVG_W) * 100 + (hoveredInfo.px > SVG_W * 0.62 ? -24 : 2)))}%`,
              top: `${Math.min(68, Math.max(4, (hoveredInfo.py / SVG_H) * 100 + (hoveredInfo.py > SVG_H * 0.68 ? -20 : 2)))}%`,
            }}
          >
            <div className="font-semibold text-slate-900 truncate">
              {hoveredInfo.field.fieldCode} · {hoveredInfo.field.displayName}
            </div>
            <div className="font-mono tabular-nums text-slate-500 mt-0.5">
              Center ({hoveredInfo.field.polygon.center.x.toFixed(1)},{' '}
              {hoveredInfo.field.polygon.center.z.toFixed(1)}) m
            </div>
            <div className="font-mono tabular-nums text-slate-600">
              {hoveredInfo.field.areaM2.toFixed(1)} m² ·{' '}
              {hoveredInfo.field.priorityRank !== null
                ? `Queue #${hoveredInfo.field.priorityRank}`
                : hoveredInfo.field.status}
            </div>
          </div>
        )}
      </div>

      {/* Quick-Select Active Crop Fields Strip */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-medium text-slate-500 mr-1">Inspect plot:</span>
        {activeCropFields.map((field) => {
          const isSelected = selectedField?.polygon.id === field.polygon.id;
          return (
            <button
              key={field.polygon.id}
              type="button"
              onClick={() => setSelectedFieldId(field.polygon.id)}
              className={`px-2 py-0.5 rounded border text-[11px] font-mono tabular-nums transition-colors cursor-pointer whitespace-nowrap ${
                isSelected
                  ? 'bg-[#174D36] text-white border-[#174D36] font-semibold'
                  : field.status === 'Active Mission'
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900 hover:bg-emerald-100'
                  : 'bg-[#F7F8F2] border-[#174D36]/12 text-slate-700 hover:border-emerald-400'
              }`}
            >
              {field.fieldCode} {field.cropSpec?.shortName}
            </button>
          );
        })}
      </div>

      {/* Compact Legend + Active Field Quick-Select Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-600">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1.5 font-medium text-emerald-800">
            <span className="w-2.5 h-2.5 rounded-xs bg-[#D1FAE5] border border-emerald-700 inline-block" />
            Active Mission
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-amber-800">
            <span className="w-4 border-t-2 border-dashed border-amber-600 inline-block" />
            Priority Queue Route (#1→)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-[#C8E6CE] border border-emerald-600 inline-block" />
            Active Crop Fields
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-cyan-800">
            <span className="w-2.5 h-2.5 rounded-full bg-cyan-500/35 border border-cyan-600 inline-block" />
            {lidarConfig.enabled
              ? `LiDAR Scan (${lidarMetrics.fovDeg}° · ${Math.round(weatherImpact.lidarRangeFactor * 100)}% reach)`
              : 'LiDAR Scan (Disabled)'}
          </span>
          {fleetWeedingBots.length > 0 && (
            <span className="inline-flex items-center gap-1.5 font-medium text-emerald-800">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 border border-white inline-block" />
              Collaborative Fleet ({fleetWeedingBots.length} bots · {coordinationMode.replace('_', ' ')} · {collaborativeLinks.length} links)
            </span>
          )}
          {fleetWeedingBots.some((b: FleetWeedingBotOverlay) => Boolean(b.userSpawned)) && (
            <span className="inline-flex items-center gap-1.5 font-medium text-violet-800">
              <span className="w-2.5 h-2.5 rounded-full bg-violet-600 border border-white inline-block" />
              User-Spawned Robots
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
            <Crosshair className="w-3.5 h-3.5 text-emerald-700" />
            Rover Pose ({roverGridPose.x.toFixed(2)}, {roverGridPose.z.toFixed(2)}) m
          </span>
        </div>

        <span className="font-mono tabular-nums text-slate-500">
          Row {currentRow}/{totalRows} · {coveragePct.toFixed(1)}% swept · Heading{' '}
          {roverGridPose.yawDeg.toFixed(0)}°
        </span>
      </div>

      {/* Hairline-Divided Selected Field & Grid Telemetry Footer */}
      {selectedField && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-[#174D36]/12 text-xs">
          <div>
            <div className="text-[11px] text-slate-500">Selected Field</div>
            <div className="font-semibold text-slate-900 mt-0.5 truncate">
              {selectedField.fieldCode} · {selectedField.displayName}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">Grid Centroid &amp; Area</div>
            <div className="font-mono tabular-nums text-slate-800 mt-0.5 truncate">
              ({selectedField.polygon.center.x.toFixed(1)}, {selectedField.polygon.center.z.toFixed(1)}) m ·{' '}
              {selectedField.areaM2.toFixed(0)} m²
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">Distance from Rover</div>
            <div className="font-mono tabular-nums text-emerald-800 font-semibold mt-0.5">
              {selectedField.status === 'Active Mission'
                ? '0.0 m (Inside Plot)'
                : `${distFromRoverM.toFixed(1)} m`}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">Queue Status / Class</div>
            <div className="font-mono text-slate-700 mt-0.5 truncate">
              {selectedField.priorityRank !== null
                ? `Pending #${selectedField.priorityRank} · ${selectedField.cropSpec?.shortName ?? ''}`
                : selectedField.cropSpec
                ? `${selectedField.status} · ${selectedField.cropSpec.modelClass}`
                : selectedField.status}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
