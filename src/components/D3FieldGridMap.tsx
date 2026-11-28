import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import { Compass, Crosshair, Layers, LocateFixed, Maximize2, RotateCcw } from 'lucide-react';
import {
  generateBangladeshPlainLayout,
  SubfieldKind,
  SubfieldPolygon,
} from '../game/bangladeshPlain';
import { CROP_FIELDS, CropFieldSpec } from '../game/fieldTypesCatalog';
import { FieldMissionQueueItem } from './FieldMissionQueuePanel';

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

export const D3FieldGridMap: React.FC<D3FieldGridMapProps> = ({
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
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const zoomBehaviorRef = useRef<d3.ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const trailRef = useRef<Array<{ x: number; z: number }>>([]);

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
            ? yScale(activePlotBounds.minZ) - yScale(d.polygon.center.z) - 5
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
  }, [roverGridPose, extentMode, phase]);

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
      className="bg-white border border-emerald-900/10 rounded-lg p-4 space-y-3"
    >
      {/* Header + View Mode Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-900/10 pb-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Compass className="w-4 h-4 text-emerald-700 shrink-0" />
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
          <div className="inline-flex items-center p-0.5 rounded-md bg-[#F3F8F5] border border-emerald-900/10 text-xs">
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
                : 'bg-[#F8FBF9] border-emerald-900/10 text-slate-600 hover:border-emerald-300'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>{showOnlyActive ? 'Active 8 Only' : 'All Parcels'}</span>
          </button>

          <button
            type="button"
            onClick={handleResetZoom}
            title="Reset D3 map pan & zoom"
            className="p-1.5 rounded-md border border-emerald-900/10 bg-[#F8FBF9] hover:bg-emerald-50 text-slate-600 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* D3 Interactive SVG Canvas */}
      <div className="relative rounded-md border border-emerald-900/10 bg-[#FAFDFB] overflow-hidden">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          className="w-full h-auto block select-none"
          role="img"
          aria-label="Interactive D3 2D spatial map showing active agricultural fields and live rover grid coordinates"
        />

        {/* Hover Inspection Tooltip */}
        {hoveredInfo && (
          <div
            className="pointer-events-none absolute z-10 bg-white border border-emerald-900/15 rounded-md px-2.5 py-2 shadow-sm text-[11px] max-w-[210px]"
            style={{
              left: `${Math.min(72, Math.max(4, (hoveredInfo.px / SVG_W) * 100 + 2))}%`,
              top: `${Math.min(68, Math.max(4, (hoveredInfo.py / SVG_H) * 100 - 4))}%`,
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
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-emerald-900/10 text-xs">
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
