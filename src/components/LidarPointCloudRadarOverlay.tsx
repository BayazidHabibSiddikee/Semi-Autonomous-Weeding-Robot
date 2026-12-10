import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Compass,
  GitBranch,
  Maximize2,
  Minimize2,
  Plus,
  Radar,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import {
  LidarProximityAlert,
  LidarScanFrame,
  LidarTargetCategory,
} from '../game/lidarRadarScanner';
import { FieldObstacleKind, ObstaclePolicy } from '../game/types';

export type LidarRadarOrientation = 'head_up' | 'north_up';

interface LidarPointCloudRadarOverlayProps {
  open: boolean;
  scanFrame: LidarScanFrame;
  rangeM: number;
  onChangeRangeM: (rangeM: number) => void;
  orientation: LidarRadarOrientation;
  onChangeOrientation: (orientation: LidarRadarOrientation) => void;
  includeCrops: boolean;
  onToggleIncludeCrops: () => void;
  expanded: boolean;
  onToggleExpanded: () => void;
  onClose: () => void;
  obstaclePolicy: ObstaclePolicy;
  onSwitchToReroute: () => void;
  onDropObstacle: (kind: FieldObstacleKind) => void;
  onClearObstacles: () => void;
}

const RANGE_OPTIONS = [2, 4, 8, 16] as const;

function pointColor(category: LidarTargetCategory, severity: 'critical' | 'warning' | 'caution'): string {
  if (category === 'crop_row') return '#22c55e';
  if (severity === 'critical') return '#ef4444';
  if (severity === 'warning') return '#f59e0b';
  if (category === 'fleet_unit') return '#38bdf8';
  if (category === 'mud_zone') return '#c084fc';
  return '#34d399';
}

function severityLabelMeta(severity: 'critical' | 'warning' | 'caution'): {
  tag: string;
  rowClass: string;
  tagClass: string;
} {
  if (severity === 'critical') {
    return {
      tag: 'CRIT',
      rowClass: 'border-rose-500/45 bg-rose-950/50 text-rose-100 hover:bg-rose-950/75',
      tagClass: 'text-rose-300 font-bold',
    };
  }
  if (severity === 'warning') {
    return {
      tag: 'WARN',
      rowClass: 'border-amber-400/35 bg-amber-950/35 text-amber-100 hover:bg-amber-950/55',
      tagClass: 'text-amber-300 font-semibold',
    };
  }
  return {
    tag: 'SCAN',
    rowClass: 'border-white/10 bg-white/5 text-slate-200 hover:bg-white/10',
    tagClass: 'text-emerald-300 font-medium',
  };
}

export const LidarPointCloudRadarOverlay: React.FC<LidarPointCloudRadarOverlayProps> = ({
  open,
  scanFrame,
  rangeM,
  onChangeRangeM,
  orientation,
  onChangeOrientation,
  includeCrops,
  onToggleIncludeCrops,
  expanded,
  onToggleExpanded,
  onClose,
  obstaclePolicy,
  onSwitchToReroute,
  onDropObstacle,
  onClearObstacles,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const frameRef = useRef<LidarScanFrame>(scanFrame);
  frameRef.current = scanFrame;
  const orientationRef = useRef<LidarRadarOrientation>(orientation);
  orientationRef.current = orientation;

  const [selectedTargetId, setSelectedTargetId] = useState<string | null>(null);
  const selectedTargetIdRef = useRef<string | null>(null);
  selectedTargetIdRef.current = selectedTargetId;

  const [hoverReadout, setHoverReadout] = useState<{
    rangeM: number;
    bearingDeg: number;
    nearestLabel: string | null;
    nearestDistM: number | null;
  } | null>(null);

  const selectedAlert = useMemo<LidarProximityAlert | null>(() => {
    if (!selectedTargetId) return null;
    return scanFrame.alerts.find((a) => a.id === selectedTargetId) ?? null;
  }, [scanFrame.alerts, selectedTargetId]);

  useEffect(() => {
    if (selectedTargetId && !scanFrame.alerts.some((a) => a.id === selectedTargetId)) {
      setSelectedTargetId(null);
    }
  }, [scanFrame.alerts, selectedTargetId]);

  const canvasDim = expanded ? 344 : 256;

  useEffect(() => {
    if (!open) return;
    let rafId = 0;
    let sweepRad = 0;
    let lastTs = performance.now();

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const projectToCanvas = (
      localForwardM: number,
      localRightM: number,
      worldX: number,
      worldZ: number,
      frame: LidarScanFrame,
      cx: number,
      cy: number,
      radiusPx: number
    ) => {
      const scale = radiusPx / Math.max(0.5, frame.rangeM);
      if (orientationRef.current === 'head_up') {
        return {
          px: cx + localRightM * scale,
          py: cy - localForwardM * scale,
        };
      }
      // North-up: +X is East (right), +Z is South (down), -Z is North (up)
      const dx = worldX - frame.heroWorldX;
      const dz = worldZ - frame.heroWorldZ;
      return {
        px: cx + dx * scale,
        py: cy + dz * scale,
      };
    };

    const draw = (now: number) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        rafId = requestAnimationFrame(draw);
        return;
      }
      const dt = Math.min(0.1, Math.max(0.008, (now - lastTs) / 1000));
      lastTs = now;
      if (!prefersReducedMotion) {
        sweepRad = (sweepRad + dt * Math.PI * 2 * 0.85) % (Math.PI * 2);
      }

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cssSize = canvasDim;
      if (canvas.width !== cssSize * dpr || canvas.height !== cssSize * dpr) {
        canvas.width = cssSize * dpr;
        canvas.height = cssSize * dpr;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, cssSize, cssSize);

      const cx = cssSize / 2;
      const cy = cssSize / 2;
      const radiusPx = cssSize * 0.43;
      const frame = frameRef.current;

      // Dark tactical radar background disk
      const bgGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, radiusPx);
      bgGrad.addColorStop(0, '#0c1c16');
      bgGrad.addColorStop(0.7, '#08130f');
      bgGrad.addColorStop(1, '#050c09');
      ctx.fillStyle = bgGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, radiusPx, 0, Math.PI * 2);
      ctx.fill();

      // Critical & Warning safety envelope rings (based on world thresholds)
      const scale = radiusPx / Math.max(0.5, frame.rangeM);
      const critRingR = Math.min(radiusPx, (0.58 + 0.16) * scale);
      if (critRingR >= 10 && critRingR <= radiusPx) {
        ctx.save();
        ctx.strokeStyle =
          frame.criticalCount > 0 ? 'rgba(239, 68, 68, 0.55)' : 'rgba(239, 68, 68, 0.25)';
        ctx.lineWidth = frame.criticalCount > 0 ? 1.4 : 1;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.arc(cx, cy, critRingR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      const warnRingR = Math.min(radiusPx, (1.35 + 0.16) * scale);
      if (warnRingR >= 16 && warnRingR < radiusPx - 4) {
        ctx.save();
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.24)';
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 4]);
        ctx.beginPath();
        ctx.arc(cx, cy, warnRingR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Concentric range rings (25%, 50%, 75%, 100%)
      for (let i = 1; i <= 4; i++) {
        const rr = (radiusPx * i) / 4;
        ctx.strokeStyle = i === 4 ? 'rgba(52, 211, 153, 0.38)' : 'rgba(52, 211, 153, 0.14)';
        ctx.lineWidth = i === 4 ? 1.4 : 1;
        ctx.beginPath();
        ctx.arc(cx, cy, rr, 0, Math.PI * 2);
        ctx.stroke();

        if (i === 2 || i === 4) {
          const ringDist = (frame.rangeM * i) / 4;
          ctx.fillStyle = 'rgba(148, 163, 184, 0.78)';
          ctx.font = '600 9px ui-monospace, SFMono-Regular, Menlo, monospace';
          ctx.textAlign = 'left';
          ctx.fillText(
            ringDist >= 10 ? `${ringDist.toFixed(0)}m` : `${ringDist.toFixed(1)}m`,
            cx + 3,
            cy - rr + 10
          );
        }
      }

      // Radial azimuth lines (every 45 deg)
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.12)';
      ctx.lineWidth = 1;
      for (let deg = 0; deg < 360; deg += 45) {
        const rad = ((deg - 90) * Math.PI) / 180;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(rad) * radiusPx, cy + Math.sin(rad) * radiusPx);
        ctx.stroke();
      }

      // Cardinal / Bearing labels outside perimeter
      const cardinals =
        orientationRef.current === 'head_up'
          ? [
              { label: 'FWD', x: cx, y: cy - radiusPx - 7 },
              { label: '90°', x: cx + radiusPx + 13, y: cy + 3 },
              { label: '180°', x: cx, y: cy + radiusPx + 12 },
              { label: '270°', x: cx - radiusPx - 15, y: cy + 3 },
            ]
          : [
              { label: 'N', x: cx, y: cy - radiusPx - 7 },
              { label: 'E', x: cx + radiusPx + 10, y: cy + 3 },
              { label: 'S', x: cx, y: cy + radiusPx + 12 },
              { label: 'W', x: cx - radiusPx - 11, y: cy + 3 },
            ];

      ctx.fillStyle = 'rgba(203, 213, 225, 0.85)';
      ctx.font = '700 9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      cardinals.forEach((c) => {
        ctx.fillText(c.label, c.x, c.y);
      });

      // Sweeping LiDAR rotating phosphor wedge
      if (!prefersReducedMotion) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, radiusPx - 1, sweepRad - 0.42, sweepRad);
        ctx.closePath();
        const wedgeGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, radiusPx);
        wedgeGrad.addColorStop(0, 'rgba(16, 185, 129, 0.24)');
        wedgeGrad.addColorStop(1, 'rgba(16, 185, 129, 0.04)');
        ctx.fillStyle = wedgeGrad;
        ctx.fill();

        ctx.strokeStyle = 'rgba(52, 211, 153, 0.72)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(sweepRad) * (radiusPx - 1), cy + Math.sin(sweepRad) * (radiusPx - 1));
        ctx.stroke();
        ctx.restore();
      }

      // Draw 360° point cloud echoes
      const pinnedId = selectedTargetIdRef.current;
      for (const pt of frame.points) {
        const { px, py } = projectToCanvas(
          pt.localForwardM,
          pt.localRightM,
          pt.worldX,
          pt.worldZ,
          frame,
          cx,
          cy,
          radiusPx
        );
        const distFromCenter = Math.hypot(px - cx, py - cy);
        if (distFromCenter > radiusPx + 1) continue;

        const isPinned = pinnedId !== null && pt.targetId === pinnedId;
        const col = pointColor(pt.category, pt.severity);
        const dotR =
          pt.category === 'crop_row'
            ? 1.5
            : isPinned
            ? 3.0
            : pt.severity === 'critical'
            ? 2.7
            : pt.severity === 'warning'
            ? 2.2
            : 1.9;

        ctx.globalAlpha = pt.category === 'crop_row' ? 0.52 : Math.min(1, 0.65 + pt.intensity * 0.35);
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(px, py, dotR, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Draw proximity alert target markers + pinned vector lock
      for (const alert of frame.alerts) {
        const { px, py } = projectToCanvas(
          alert.localForwardM,
          alert.localRightM,
          alert.worldX,
          alert.worldZ,
          frame,
          cx,
          cy,
          radiusPx
        );
        if (Math.hypot(px - cx, py - cy) > radiusPx + 2) continue;

        const isPinned = pinnedId === alert.id;
        if (alert.severity === 'critical' || isPinned) {
          ctx.save();
          ctx.strokeStyle = isPinned
            ? '#38bdf8'
            : alert.severity === 'critical'
            ? 'rgba(248, 113, 113, 0.9)'
            : 'rgba(251, 191, 36, 0.75)';
          ctx.lineWidth = isPinned ? 1.8 : 1.25;
          if (isPinned) {
            ctx.setLineDash([4, 3]);
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.lineTo(px, py);
            ctx.stroke();
            ctx.setLineDash([]);
          }
          ctx.beginPath();
          ctx.arc(px, py, isPinned ? 7.5 : 5.5, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Rover Heading Chevron at Radar Origin
      ctx.save();
      ctx.translate(cx, cy);
      if (orientationRef.current === 'north_up') {
        // World forward vector is (cos(h), -sin(h)) on East-right, South-down canvas
        const screenAngle = Math.atan2(-Math.sin(frame.heroHeadingRad), Math.cos(frame.heroHeadingRad));
        ctx.rotate(screenAngle + Math.PI / 2);
      }
      ctx.fillStyle = '#34d399';
      ctx.strokeStyle = '#042f2e';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(5.5, 5.5);
      ctx.lineTo(0, 2.5);
      ctx.lineTo(-5.5, 5.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.restore();
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [open, canvasDim]);

  if (!open) return null;

  const findTargetAtCanvasPos = (
    clientX: number,
    clientY: number
  ): {
    cursorRangeM: number;
    cursorBearingDeg: number;
    nearestAlert: LidarProximityAlert | null;
  } | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const cssX = ((clientX - rect.left) / Math.max(1, rect.width)) * canvasDim;
    const cssY = ((clientY - rect.top) / Math.max(1, rect.height)) * canvasDim;
    const cx = canvasDim / 2;
    const cy = canvasDim / 2;
    const radiusPx = canvasDim * 0.43;
    const dxPx = cssX - cx;
    const dyPx = cssY - cy;
    const distPx = Math.hypot(dxPx, dyPx);
    if (distPx > radiusPx + 8) return null;

    const cursorRangeM = Number(((distPx / radiusPx) * scanFrame.rangeM).toFixed(2));
    const cursorBearingDeg = Math.round(((Math.atan2(dxPx, -dyPx) * 180) / Math.PI + 360) % 360);

    let bestAlert: LidarProximityAlert | null = null;
    let bestPxDist = 18;
    const scale = radiusPx / Math.max(0.5, scanFrame.rangeM);
    for (const alert of scanFrame.alerts) {
      const px =
        orientation === 'head_up'
          ? cx + alert.localRightM * scale
          : cx + (alert.worldX - scanFrame.heroWorldX) * scale;
      const py =
        orientation === 'head_up'
          ? cy - alert.localForwardM * scale
          : cy + (alert.worldZ - scanFrame.heroWorldZ) * scale;
      const d = Math.hypot(px - cssX, py - cssY);
      if (d < bestPxDist) {
        bestPxDist = d;
        bestAlert = alert;
      }
    }

    return { cursorRangeM, cursorBearingDeg, nearestAlert: bestAlert };
  };

  const handleCanvasMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const hit = findTargetAtCanvasPos(e.clientX, e.clientY);
    if (!hit) {
      setHoverReadout(null);
      return;
    }
    setHoverReadout({
      rangeM: hit.cursorRangeM,
      bearingDeg: hit.cursorBearingDeg,
      nearestLabel: hit.nearestAlert?.label ?? null,
      nearestDistM: hit.nearestAlert?.edgeDistanceM ?? null,
    });
  };

  const handleCanvasClick = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const hit = findTargetAtCanvasPos(e.clientX, e.clientY);
    if (hit?.nearestAlert) {
      setSelectedTargetId((prev) =>
        prev === hit.nearestAlert?.id ? null : hit.nearestAlert?.id ?? null
      );
    } else {
      setSelectedTargetId(null);
    }
  };

  return (
    <section
      aria-label="360-Degree LiDAR Point Cloud Radar Overlay"
      className={`rounded-xl border bg-[#0e1513]/95 text-white shadow-2xl pointer-events-auto overflow-hidden transition-[width] duration-150 ${
        scanFrame.criticalCount > 0
          ? 'border-rose-500/75'
          : scanFrame.warningCount > 0
          ? 'border-amber-400/55'
          : 'border-white/15'
      } ${expanded ? 'w-[min(450px,calc(100vw-2rem))]' : 'w-[min(352px,calc(100vw-2rem))]'}`}
    >
      {/* Header Bar */}
      <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-white/10">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <Radar
              className={`w-3.5 h-3.5 shrink-0 ${
                scanFrame.criticalCount > 0
                  ? 'text-rose-400'
                  : scanFrame.warningCount > 0
                  ? 'text-amber-300'
                  : 'text-emerald-400'
              }`}
            />
            <span className="text-xs font-semibold truncate">360° LiDAR Point Cloud Radar</span>
          </div>
          <div className="text-[10.5px] font-mono tabular-nums text-slate-300 mt-0.5 truncate">
            <span>{scanFrame.totalPoints} returns</span>
            <span aria-hidden="true" className="mx-1 text-white/25">·</span>
            <span>{scanFrame.rangeM.toFixed(0)}m range</span>
            <span aria-hidden="true" className="mx-1 text-white/25">·</span>
            <span
              className={
                scanFrame.criticalCount > 0
                  ? 'text-rose-300 font-semibold'
                  : scanFrame.warningCount > 0
                  ? 'text-amber-300'
                  : 'text-emerald-300'
              }
            >
              {scanFrame.criticalCount > 0
                ? `${scanFrame.criticalCount} Critical`
                : scanFrame.warningCount > 0
                ? `${scanFrame.warningCount} Warning`
                : 'Perimeter Clear'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onToggleExpanded}
            aria-label={expanded ? 'Compact LiDAR radar' : 'Expand LiDAR radar'}
            className="p-1 rounded text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            {expanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close LiDAR radar"
            className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Interactive Range & Mode Controls */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 px-3 py-1.5 border-b border-white/10 bg-white/[0.03] text-[10.5px]">
        <div
          role="group"
          aria-label="LiDAR Range Rings"
          className="flex items-center gap-0.5 bg-white/8 rounded-md p-0.5"
        >
          {RANGE_OPTIONS.map((rOpt) => (
            <button
              key={rOpt}
              type="button"
              onClick={() => onChangeRangeM(rOpt)}
              className={`px-2 py-0.5 rounded font-mono tabular-nums font-medium cursor-pointer transition-colors ${
                rangeM === rOpt
                  ? 'bg-emerald-500 text-[#071b13] font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {rOpt}m
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() =>
              onChangeOrientation(orientation === 'head_up' ? 'north_up' : 'head_up')
            }
            className="px-2 py-0.5 rounded border border-white/15 bg-white/5 hover:bg-white/10 text-slate-200 flex items-center gap-1 cursor-pointer whitespace-nowrap"
            title="Switch between Rover Head-Up and Compass North-Up orientation"
          >
            <Compass className="w-3 h-3 text-emerald-300" />
            <span>{orientation === 'head_up' ? 'Head-Up' : 'North-Up'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleIncludeCrops}
            aria-pressed={includeCrops}
            className={`px-2 py-0.5 rounded border cursor-pointer whitespace-nowrap transition-colors ${
              includeCrops
                ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                : 'border-white/15 bg-white/5 text-slate-300 hover:text-white'
            }`}
            title="Include crop row stem echoes in the 360° point cloud"
          >
            Crops
          </button>
        </div>
      </div>

      {/* Polar Point Cloud Radar Canvas */}
      <div className="relative flex flex-col items-center justify-center bg-[#070f0c] px-3 pt-2 pb-1.5">
        <canvas
          ref={canvasRef}
          onPointerMove={handleCanvasMove}
          onPointerLeave={() => setHoverReadout(null)}
          onClick={handleCanvasClick}
          style={{ width: `${canvasDim}px`, height: `${canvasDim}px` }}
          className="block cursor-crosshair select-none"
        />

        {/* Cursor / Pinned Target Bar */}
        <div className="w-full flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums text-slate-300 pt-1 border-t border-white/8">
          {hoverReadout ? (
            <span className="truncate">
              Cursor {hoverReadout.rangeM.toFixed(2)}m @ {hoverReadout.bearingDeg}°
              {hoverReadout.nearestLabel
                ? ` · ${hoverReadout.nearestLabel} (${hoverReadout.nearestDistM?.toFixed(2)}m)`
                : ''}
            </span>
          ) : selectedAlert ? (
            <span className="text-sky-300 truncate">
              Locked: {selectedAlert.label} · {selectedAlert.edgeDistanceM.toFixed(2)}m ·{' '}
              {selectedAlert.quadrant} ({selectedAlert.relBearingDeg >= 0 ? '+' : ''}
              {selectedAlert.relBearingDeg}°)
            </span>
          ) : scanFrame.nearestAlert ? (
            <span className="truncate">
              Nearest: {scanFrame.nearestAlert.label} ·{' '}
              {scanFrame.nearestAlert.edgeDistanceM.toFixed(2)}m ({scanFrame.nearestAlert.quadrant})
            </span>
          ) : (
            <span className="text-emerald-300/90">Click any radar echo to inspect obstacle</span>
          )}
          <span className="text-slate-400 shrink-0">12 Hz</span>
        </div>
      </div>

      {/* Real-Time Proximity Alerts List */}
      <div className="px-3 py-2 border-t border-white/10 space-y-2 bg-[#0d1412]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-100">
            {scanFrame.criticalCount > 0 ? (
              <ShieldAlert className="w-3.5 h-3.5 text-rose-400 shrink-0" />
            ) : (
              <AlertTriangle className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            )}
            <span>Real-Time Proximity Alerts ({scanFrame.alerts.length})</span>
          </div>
          <div className="flex items-center gap-1.5 text-[10px] font-mono text-slate-400">
            <span className="text-rose-300">≤0.58m Crit</span>
            <span>·</span>
            <span className="text-amber-300">≤1.35m Warn</span>
          </div>
        </div>

        {scanFrame.alerts.length === 0 ? (
          <div className="rounded-md border border-emerald-400/20 bg-emerald-950/30 px-2.5 py-2 text-[11px] text-emerald-200">
            All 360° sectors clear within {scanFrame.rangeM.toFixed(1)}m envelope.
          </div>
        ) : (
          <div className="max-h-32 overflow-y-auto space-y-1 pr-0.5">
            {scanFrame.alerts.slice(0, 6).map((alert) => {
              const meta = severityLabelMeta(alert.severity);
              const isSelected = selectedTargetId === alert.id;
              return (
                <button
                  key={alert.id}
                  type="button"
                  onClick={() =>
                    setSelectedTargetId((prev) => (prev === alert.id ? null : alert.id))
                  }
                  className={`w-full text-left rounded-md border px-2 py-1 text-[11px] font-mono tabular-nums flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                    meta.rowClass
                  } ${isSelected ? 'ring-1 ring-sky-400' : ''}`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className={`text-[10px] w-9 shrink-0 ${meta.tagClass}`}>{meta.tag}</span>
                    <span className="font-sans font-medium truncate">{alert.label}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 text-[10.5px]">
                    <span className="text-slate-300">{alert.quadrant}</span>
                    <span className="font-semibold text-white">
                      {alert.edgeDistanceM.toFixed(2)}m
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Quick Obstacle Test & Mitigation Controls */}
        <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-white/10">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onDropObstacle('rock')}
              className="px-2 py-1 rounded-md bg-white/8 hover:bg-white/15 text-[10.5px] font-medium text-slate-100 flex items-center gap-1 cursor-pointer whitespace-nowrap"
              title="Drop a test boulder ahead of the rover to trigger live LiDAR proximity alerts"
            >
              <Plus className="w-3 h-3 text-amber-300" />
              <span>Test Boulder</span>
            </button>
            <button
              type="button"
              onClick={onClearObstacles}
              className="px-2 py-1 rounded-md bg-white/8 hover:bg-white/15 text-[10.5px] font-medium text-slate-200 flex items-center gap-1 cursor-pointer whitespace-nowrap"
              title="Clear placed field obstacles"
            >
              <Trash2 className="w-3 h-3 text-slate-300" />
              <span>Clear</span>
            </button>
          </div>

          {obstaclePolicy !== 'reroute' && (
            <button
              type="button"
              onClick={onSwitchToReroute}
              className="px-2 py-1 rounded-md bg-amber-500 hover:bg-amber-400 text-[#1b1407] text-[10.5px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
              title="Switch obstacle policy to dynamic auto-reroute around detected hazards"
            >
              <GitBranch className="w-3 h-3" />
              <span>Auto Reroute</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
};
