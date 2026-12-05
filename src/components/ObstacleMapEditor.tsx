import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Eraser,
  Grid3X3,
  Pause,
  Play,
  Route,
  ShieldBan,
  Trash2,
} from 'lucide-react';
import {
  DynamicObstacleCell,
  DynamicObstacleKind,
  FleetDigitalTwinSimulator,
  FleetDigitalTwinSnapshot,
} from '../game/fleetNetworkSimulator';
import {
  OBSTACLE_GRID_COLS,
  OBSTACLE_GRID_ROWS,
  StaticBarrierCell,
  StaticBarrierKind,
  cellKey,
  gridCellToWorld,
  isChargingStationCell,
  isControlCenterCell,
} from '../game/gridPathfinder';
import {
  ALL_CULTIVATED_FIELDS,
  CHARGING_STATION_BOUNDS,
  CONTROL_CENTER_BOUNDS,
  ESTATE_HALF_X,
  ESTATE_HALF_Z,
  FLOWER_GARDENS,
} from '../game/worldLayout';

interface ObstacleMapEditorProps {
  fleetSimulator: FleetDigitalTwinSimulator;
  estopActive: boolean;
  onLogEvent: (msg: string) => void;
  onSnapshotChange?: (snapshot: FleetDigitalTwinSnapshot) => void;
}

type BrushTool = 'paint' | 'erase';

const SVG_W = 760;
const SVG_H = 380;
const PAD_X = 14;
const PAD_Y = 14;
const GRID_W = SVG_W - PAD_X * 2;
const GRID_H = SVG_H - PAD_Y * 2;
const CELL_PX_W = GRID_W / OBSTACLE_GRID_COLS;
const CELL_PX_H = GRID_H / OBSTACLE_GRID_ROWS;

function worldXToPx(xM: number): number {
  return PAD_X + ((xM + ESTATE_HALF_X) / (ESTATE_HALF_X * 2)) * GRID_W;
}

function worldZToPx(zM: number): number {
  return PAD_Y + ((zM + ESTATE_HALF_Z) / (ESTATE_HALF_Z * 2)) * GRID_H;
}

const BARRIER_STYLE: Record<
  StaticBarrierKind,
  { fill: string; stroke: string; hatch: string; label: string }
> = {
  barrier: { fill: '#E11D48', stroke: '#9F1239', hatch: '#FFE4E6', label: 'Rock Berm' },
  fence: { fill: '#D97706', stroke: '#92400E', hatch: '#FEF3C7', label: 'Temp Fence' },
  trench: { fill: '#475569', stroke: '#1E293B', hatch: '#E2E8F0', label: 'Drain Trench' },
};

export const ObstacleMapEditor: React.FC<ObstacleMapEditorProps> = ({
  fleetSimulator,
  estopActive,
  onLogEvent,
  onSnapshotChange,
}) => {
  const [snapshot, setSnapshot] = useState<FleetDigitalTwinSnapshot>(() =>
    fleetSimulator.getSnapshot()
  );
  const [brushTool, setBrushTool] = useState<BrushTool>('paint');
  const [barrierKind, setBarrierKind] = useState<StaticBarrierKind>('barrier');
  const [fleetPreviewRunning, setFleetPreviewRunning] = useState<boolean>(true);
  const [showPaths, setShowPaths] = useState<boolean>(true);
  const [hoveredCell, setHoveredCell] = useState<{ col: number; row: number } | null>(null);
  const [selectedBotId, setSelectedBotId] = useState<string | null>(null);

  const isDraggingRef = useRef<boolean>(false);
  const dragPaintBlockedRef = useRef<boolean>(true);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const onSnapshotChangeRef = useRef(onSnapshotChange);
  onSnapshotChangeRef.current = onSnapshotChange;

  // Step the simulated fleet smoothly while Obstacle Map editor is mounted
  useEffect(() => {
    let lastMs = performance.now();
    const intervalId = window.setInterval(() => {
      const nowMs = performance.now();
      const dt = Math.min(0.08, Math.max(0.01, (nowMs - lastMs) / 1000));
      lastMs = nowMs;

      if (fleetPreviewRunning && !estopActive) {
        fleetSimulator.step(dt, false);
      }
      const nextSnap = fleetSimulator.getSnapshot();
      setSnapshot(nextSnap);
      onSnapshotChangeRef.current?.(nextSnap);
    }, 90);

    return () => window.clearInterval(intervalId);
  }, [fleetSimulator, fleetPreviewRunning, estopActive]);

  useEffect(() => {
    const endDrag = () => {
      isDraggingRef.current = false;
    };
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);
    return () => {
      window.removeEventListener('pointerup', endDrag);
      window.removeEventListener('pointercancel', endDrag);
    };
  }, []);

  const barrierMap = useMemo(() => {
    const m = new Map<string, StaticBarrierCell>();
    for (const b of snapshot.static_barriers) {
      m.set(cellKey(b.col, b.row), b);
    }
    return m;
  }, [snapshot.static_barriers]);

  const applyCellEdit = useCallback(
    (col: number, row: number, blocked: boolean, logChange = false) => {
      if (blocked && (isControlCenterCell(col, row) || isChargingStationCell(col, row))) return;
      const changed = fleetSimulator.setStaticBarrier(col, row, blocked, barrierKind);
      if (changed) {
        const nextSnap = fleetSimulator.getSnapshot();
        setSnapshot(nextSnap);
        if (logChange) {
          const w = gridCellToWorld(col, row);
          const kindTyped: StaticBarrierKind = barrierKind;
          onLogEvent(
            blocked
              ? `[Obstacle Map] Placed ${BARRIER_STYLE[kindTyped].label} barrier at grid (${col}, ${row}) [${w.xM.toFixed(1)}m, ${w.zM.toFixed(1)}m] — fleet replanned A* routes.`
              : `[Obstacle Map] Removed barrier at grid (${col}, ${row}) — fleet routes updated.`
          );
        }
      }
    },
    [fleetSimulator, barrierKind, onLogEvent]
  );

  const clientPointToCell = useCallback((clientX: number, clientY: number) => {
    const svgEl = svgRef.current;
    if (!svgEl) return null;
    const rect = svgEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const svgX = ((clientX - rect.left) / rect.width) * SVG_W;
    const svgY = ((clientY - rect.top) / rect.height) * SVG_H;
    const col = Math.floor((svgX - PAD_X) / CELL_PX_W);
    const row = Math.floor((svgY - PAD_Y) / CELL_PX_H);
    if (col < 0 || col >= OBSTACLE_GRID_COLS || row < 0 || row >= OBSTACLE_GRID_ROWS) {
      return null;
    }
    return { col, row };
  }, []);

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const cell = clientPointToCell(e.clientX, e.clientY);
    if (!cell) return;
    if (isControlCenterCell(cell.col, cell.row) || isChargingStationCell(cell.col, cell.row)) return;

    const existing = barrierMap.has(cellKey(cell.col, cell.row));
    const targetBlocked =
      brushTool === 'erase' ? false : existing && barrierMap.get(cellKey(cell.col, cell.row))?.kind === barrierKind ? false : true;

    isDraggingRef.current = true;
    dragPaintBlockedRef.current = targetBlocked;
    applyCellEdit(cell.col, cell.row, targetBlocked, true);
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const cell = clientPointToCell(e.clientX, e.clientY);
    setHoveredCell(cell);
    if (isDraggingRef.current && cell) {
      applyCellEdit(cell.col, cell.row, dragPaintBlockedRef.current, false);
    }
  };

  const handleLoadPreset = (preset: 'chicane' | 'wall_gap' | 'double_berm' | 'clear') => {
    fleetSimulator.loadBarrierPreset(preset);
    const next = fleetSimulator.getSnapshot();
    setSnapshot(next);
    onLogEvent(
      preset === 'clear'
        ? '[Obstacle Map] Cleared all static barriers from the estate grid.'
        : `[Obstacle Map] Loaded "${preset}" static barrier layout (${next.static_barriers.length} cells) — fleet automatically computed A* detours.`
    );
  };

  const activeMovingBots = snapshot.nodes.filter((n) => n.command_mode !== 'hold').length;
  const inspectedBot =
    (selectedBotId ? snapshot.nodes.find((n) => n.device_id === selectedBotId) : null) ??
    snapshot.nodes[0];

  return (
    <section
      aria-label="Obstacle Map Editor and Fleet Pathfinding"
      className="bg-white border border-[#174D36]/12 rounded-lg p-4 space-y-3"
    >
      {/* Header + Simulation Playback */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#174D36]/12 pb-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Grid3X3 className="w-4 h-4 text-[#174D36] shrink-0" />
            <h3 className="text-sm font-semibold text-slate-900">
              Obstacle Map Editor &amp; Fleet A* Pathfinding
            </h3>
            <span className="px-2 py-0.5 text-[10px] font-mono font-semibold rounded border bg-rose-50 text-rose-800 border-rose-200 tabular-nums">
              {snapshot.static_barriers.length} BARRIERS
            </span>
            <span className="px-2 py-0.5 text-[10px] font-mono font-semibold rounded border bg-emerald-50 text-emerald-800 border-emerald-200 tabular-nums">
              {snapshot.obstacle_grid.total_reroutes} A* REROUTES
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Click or drag cells on the {OBSTACLE_GRID_COLS}×{OBSTACLE_GRID_ROWS} estate grid to place or erase static barriers. All {snapshot.total_devices} fleet units automatically recompute collision-free A* paths around barriers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowPaths((v) => !v)}
            className={`px-2.5 py-1.5 rounded-md border text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors ${
              showPaths
                ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                : 'bg-[#F7F8F2] border-[#174D36]/12 text-slate-600'
            }`}
          >
            <Route className="w-3.5 h-3.5" />
            <span>{showPaths ? 'A* Paths On' : 'A* Paths Off'}</span>
          </button>

          <button
            type="button"
            onClick={() => setFleetPreviewRunning((v) => !v)}
            disabled={estopActive}
            className={`px-2.5 py-1.5 rounded-md border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50 ${
              fleetPreviewRunning && !estopActive
                ? 'bg-[#174D36] border-[#174D36] text-white'
                : 'bg-amber-50 border-amber-300 text-amber-900'
            }`}
          >
            {fleetPreviewRunning && !estopActive ? (
              <>
                <Pause className="w-3.5 h-3.5" />
                <span>Fleet Moving</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" />
                <span>{estopActive ? 'E-Stop' : 'Paused'}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Paint / Erase Brush & Barrier Presets Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {/* Paint vs Erase Switch */}
          <div className="inline-flex items-center p-0.5 rounded-md bg-[#F7F8F2] border border-[#174D36]/12 text-xs">
            <button
              type="button"
              onClick={() => setBrushTool('paint')}
              className={`px-2.5 py-1 rounded font-medium flex items-center gap-1.5 cursor-pointer transition-colors ${
                brushTool === 'paint'
                  ? 'bg-rose-600 text-white'
                  : 'text-slate-600 hover:text-rose-700'
              }`}
            >
              <ShieldBan className="w-3.5 h-3.5" />
              <span>Place Barrier</span>
            </button>
            <button
              type="button"
              onClick={() => setBrushTool('erase')}
              className={`px-2.5 py-1 rounded font-medium flex items-center gap-1.5 cursor-pointer transition-colors ${
                brushTool === 'erase'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Eraser className="w-3.5 h-3.5" />
              <span>Erase</span>
            </button>
          </div>

          {/* Barrier Kind Selector */}
          <div className="inline-flex items-center gap-1 text-xs">
            {(['barrier', 'fence', 'trench'] as StaticBarrierKind[]).map((kind) => {
              const st = BARRIER_STYLE[kind];
              const active = barrierKind === kind && brushTool === 'paint';
              return (
                <button
                  key={kind}
                  type="button"
                  onClick={() => {
                    setBarrierKind(kind);
                    setBrushTool('paint');
                  }}
                  className={`px-2 py-1 rounded border text-[11px] font-medium flex items-center gap-1.5 cursor-pointer transition-colors ${
                    active
                      ? 'bg-white border-slate-900 text-slate-900 font-semibold shadow-2xs'
                      : 'bg-[#F8FBF9] border-slate-200 text-slate-600 hover:border-slate-300'
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-xs inline-block border"
                    style={{ backgroundColor: st.fill, borderColor: st.stroke }}
                  />
                  <span>{st.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Presets + Clear */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-slate-500 font-medium mr-0.5">Layouts:</span>
          <button
            type="button"
            onClick={() => handleLoadPreset('chicane')}
            className="px-2.5 py-1 rounded border border-slate-200 bg-[#F8FBF9] hover:bg-emerald-50 text-slate-700 font-medium cursor-pointer"
          >
            Chicane
          </button>
          <button
            type="button"
            onClick={() => handleLoadPreset('wall_gap')}
            className="px-2.5 py-1 rounded border border-slate-200 bg-[#F8FBF9] hover:bg-emerald-50 text-slate-700 font-medium cursor-pointer"
          >
            Wall + Gates
          </button>
          <button
            type="button"
            onClick={() => handleLoadPreset('double_berm')}
            className="px-2.5 py-1 rounded border border-slate-200 bg-[#F8FBF9] hover:bg-emerald-50 text-slate-700 font-medium cursor-pointer"
          >
            Double Berm
          </button>
          <button
            type="button"
            onClick={() => handleLoadPreset('clear')}
            disabled={snapshot.static_barriers.length === 0}
            className="px-2.5 py-1 rounded border border-rose-200 bg-rose-50 hover:bg-rose-100 disabled:opacity-40 text-rose-700 font-medium inline-flex items-center gap-1 cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
            <span>Clear All</span>
          </button>
        </div>
      </div>

      {/* Interactive 24x14 Occupancy Grid + Simulated Fleet A* Pathfinding Canvas */}
      <div className="relative rounded-md border border-[#174D36]/12 bg-[#FAFDFB] overflow-hidden">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          onPointerDown={handleSvgPointerDown}
          onPointerMove={handleSvgPointerMove}
          onPointerLeave={() => setHoveredCell(null)}
          className={`w-full h-auto block select-none touch-none ${
            brushTool === 'erase' ? 'cursor-cell' : 'cursor-crosshair'
          }`}
          role="img"
          aria-label="Interactive 24 by 14 obstacle map grid for placing static barriers and viewing simulated fleet A* paths"
        >
          <defs>
            <pattern
              id="obstacle-hatch-pattern"
              width="6"
              height="6"
              patternTransform="rotate(45 0 0)"
              patternUnits="userSpaceOnUse"
            >
              <line x1="0" y1="0" x2="0" y2="6" stroke="rgba(255,255,255,0.45)" strokeWidth="2" />
            </pattern>
          </defs>

          {/* Background Estate Surface */}
          <rect
            x={PAD_X}
            y={PAD_Y}
            width={GRID_W}
            height={GRID_H}
            fill="#F4F9F5"
            stroke="#CBDCD2"
            strokeWidth={1}
          />

          {/* 16 Cultivated Crop Plots */}
          {ALL_CULTIVATED_FIELDS.map((plot) => {
            const x = worldXToPx(plot.centerX - plot.plotHalfW);
            const y = worldZToPx(plot.centerZ - plot.plotHalfD);
            const w = worldXToPx(plot.centerX + plot.plotHalfW) - x;
            const h = worldZToPx(plot.centerZ + plot.plotHalfD) - y;
            return (
              <g key={plot.id} pointerEvents="none">
                <rect
                  x={x}
                  y={y}
                  width={w}
                  height={h}
                  rx={3}
                  fill="#DCFCE7"
                  fillOpacity={0.58}
                  stroke="#86EFAC"
                  strokeWidth={0.9}
                />
                <text
                  x={x + w / 2}
                  y={y + h / 2 + 3}
                  textAnchor="middle"
                  fontSize="9"
                  fontFamily="IBM Plex Mono, monospace"
                  fontWeight="600"
                  fill="#166534"
                  opacity={0.72}
                >
                  {plot.shortLabel}
                </text>
              </g>
            );
          })}

          {/* Flower Gardens */}
          {FLOWER_GARDENS.map((garden) => {
            const gx = worldXToPx(garden.centerX - garden.halfW);
            const gy = worldZToPx(garden.centerZ - garden.halfD);
            const gw = worldXToPx(garden.centerX + garden.halfW) - gx;
            const gh = worldZToPx(garden.centerZ + garden.halfD) - gy;
            return (
              <rect
                key={garden.id}
                x={gx}
                y={gy}
                width={gw}
                height={gh}
                rx={2.5}
                fill="#FCE7F3"
                fillOpacity={0.65}
                stroke="#F472B6"
                strokeWidth={0.8}
                pointerEvents="none"
              />
            );
          })}

          {/* Control Center Protected Hub Zone */}
          {(() => {
            const hx = worldXToPx(-CONTROL_CENTER_BOUNDS.halfW);
            const hy = worldZToPx(-CONTROL_CENTER_BOUNDS.halfD);
            const hw = worldXToPx(CONTROL_CENTER_BOUNDS.halfW) - hx;
            const hh = worldZToPx(CONTROL_CENTER_BOUNDS.halfD) - hy;
            return (
              <g pointerEvents="none">
                <rect
                  x={hx}
                  y={hy}
                  width={hw}
                  height={hh}
                  rx={4}
                  fill="#1E293B"
                  stroke="#0F172A"
                  strokeWidth={1.2}
                />
                <text
                  x={hx + hw / 2}
                  y={hy + hh / 2 + 3}
                  textAnchor="middle"
                  fontSize="8.5"
                  fontFamily="IBM Plex Mono, monospace"
                  fontWeight="700"
                  fill="#F8FAFC"
                >
                  HUB
                </text>
              </g>
            );
          })()}

          {/* Solar EV Charging Station Protected Zone */}
          {(() => {
            const cx = worldXToPx(CHARGING_STATION_BOUNDS.centerX - CHARGING_STATION_BOUNDS.halfW);
            const cy = worldZToPx(CHARGING_STATION_BOUNDS.centerZ - CHARGING_STATION_BOUNDS.halfD);
            const cw = worldXToPx(CHARGING_STATION_BOUNDS.centerX + CHARGING_STATION_BOUNDS.halfW) - cx;
            const ch = worldZToPx(CHARGING_STATION_BOUNDS.centerZ + CHARGING_STATION_BOUNDS.halfD) - cy;
            return (
              <g pointerEvents="none">
                <rect
                  x={cx}
                  y={cy}
                  width={cw}
                  height={ch}
                  rx={3.5}
                  fill="#ECFDF5"
                  stroke="#059669"
                  strokeWidth={1.3}
                />
                <text
                  x={cx + cw / 2}
                  y={cy + ch / 2 + 3}
                  textAnchor="middle"
                  fontSize="8"
                  fontFamily="IBM Plex Mono, monospace"
                  fontWeight="700"
                  fill="#065F46"
                >
                  CHG
                </text>
              </g>
            );
          })()}

          {/* Occupancy Grid Lines (24 x 14) */}
          <g pointerEvents="none" stroke="#DCE9E0" strokeWidth={0.7}>
            {Array.from({ length: OBSTACLE_GRID_COLS - 1 }, (_, c) => {
              const x = PAD_X + (c + 1) * CELL_PX_W;
              return <line key={`vc-${c}`} x1={x} y1={PAD_Y} x2={x} y2={PAD_Y + GRID_H} />;
            })}
            {Array.from({ length: OBSTACLE_GRID_ROWS - 1 }, (_, r) => {
              const y = PAD_Y + (r + 1) * CELL_PX_H;
              return <line key={`hr-${r}`} x1={PAD_X} y1={y} x2={PAD_X + GRID_W} y2={y} />;
            })}
          </g>

          {/* Static Barriers Layer */}
          <g pointerEvents="none">
            {snapshot.static_barriers.map((b: StaticBarrierCell) => {
              const kindKey: StaticBarrierKind = b.kind;
              const st = BARRIER_STYLE[kindKey] ?? BARRIER_STYLE.barrier;
              const bx = PAD_X + b.col * CELL_PX_W + 1;
              const by = PAD_Y + b.row * CELL_PX_H + 1;
              const bw = CELL_PX_W - 2;
              const bh = CELL_PX_H - 2;
              return (
                <g key={cellKey(b.col, b.row)}>
                  <rect
                    x={bx}
                    y={by}
                    width={bw}
                    height={bh}
                    rx={2.5}
                    fill={st.fill}
                    fillOpacity={0.86}
                    stroke={st.stroke}
                    strokeWidth={1.2}
                  />
                  <rect
                    x={bx}
                    y={by}
                    width={bw}
                    height={bh}
                    rx={2.5}
                    fill="url(#obstacle-hatch-pattern)"
                  />
                </g>
              );
            })}
          </g>

          {/* Real-time Dynamic Obstacles Layer */}
          {snapshot.dynamic_obstacles.length > 0 && (
            <g pointerEvents="none">
              {snapshot.dynamic_obstacles.map((dyn: DynamicObstacleCell) => {
                const dx = PAD_X + dyn.col * CELL_PX_W + 1.5;
                const dy = PAD_Y + dyn.row * CELL_PX_H + 1.5;
                const dw = CELL_PX_W - 3;
                const dh = CELL_PX_H - 3;
                const dynColorMap: Record<
                  DynamicObstacleKind,
                  { fill: string; stroke: string }
                > = {
                  vehicle: { fill: '#EF4444', stroke: '#B91C1C' },
                  equipment: { fill: '#F59E0B', stroke: '#B45309' },
                  wildlife: { fill: '#8B5CF6', stroke: '#6D28D9' },
                };
                const style = dynColorMap[dyn.kind] ?? dynColorMap.equipment;
                return (
                  <g key={dyn.id}>
                    <rect
                      x={dx}
                      y={dy}
                      width={dw}
                      height={dh}
                      rx={2.5}
                      fill={style.fill}
                      fillOpacity={0.28}
                      stroke={style.stroke}
                      strokeWidth={1.5}
                      strokeDasharray="3.5,2"
                    />
                    <line
                      x1={dx + 3}
                      y1={dy + 3}
                      x2={dx + dw - 3}
                      y2={dy + dh - 3}
                      stroke={style.stroke}
                      strokeWidth={1.2}
                      strokeOpacity={0.78}
                    />
                    <line
                      x1={dx + dw - 3}
                      y1={dy + 3}
                      x2={dx + 3}
                      y2={dy + dh - 3}
                      stroke={style.stroke}
                      strokeWidth={1.2}
                      strokeOpacity={0.78}
                    />
                    <text
                      x={dx + dw / 2}
                      y={dy + dh / 2 + 2.6}
                      textAnchor="middle"
                      fontSize="7"
                      fontFamily="IBM Plex Mono, monospace"
                      fontWeight="700"
                      fill={style.stroke}
                      style={{
                        paintOrder: 'stroke',
                        stroke: 'rgba(255,255,255,0.9)',
                        strokeWidth: '2px',
                      }}
                    >
                      DYN
                    </text>
                  </g>
                );
              })}
            </g>
          )}

          {/* Hovered Grid Cell Highlight */}
          {hoveredCell && (
            <rect
              pointerEvents="none"
              x={PAD_X + hoveredCell.col * CELL_PX_W + 0.5}
              y={PAD_Y + hoveredCell.row * CELL_PX_H + 0.5}
              width={CELL_PX_W - 1}
              height={CELL_PX_H - 1}
              rx={2}
              fill={
                isControlCenterCell(hoveredCell.col, hoveredCell.row) ||
                isChargingStationCell(hoveredCell.col, hoveredCell.row)
                  ? 'rgba(100, 116, 139, 0.22)'
                  : brushTool === 'erase'
                  ? 'rgba(15, 23, 42, 0.14)'
                  : 'rgba(225, 29, 72, 0.22)'
              }
              stroke={
                isControlCenterCell(hoveredCell.col, hoveredCell.row) ||
                isChargingStationCell(hoveredCell.col, hoveredCell.row)
                  ? '#64748B'
                  : brushTool === 'erase'
                  ? '#0F172A'
                  : '#BE123C'
              }
              strokeWidth={1.4}
              strokeDasharray="3,2"
            />
          )}

          {/* Simulated Fleet A* Collision-Free Routes */}
          {showPaths && (
            <g pointerEvents="none">
              {snapshot.nodes.map((node) => {
                const wps = node.payload.path_waypoints;
                if (!wps || wps.length === 0) return null;
                const isSelected = inspectedBot?.device_id === node.device_id;
                const isScout = node.role === 'surveillance';
                const isWater = node.role === 'water_feeder';
                const isTransport = node.role === 'transport';
                const pathStroke = isWater
                  ? '#0891B2'
                  : isTransport
                  ? '#D97706'
                  : isScout
                  ? '#0284C7'
                  : '#059669';
                const ptsStr = [
                  `${worldXToPx(node.payload.world_pose.x_m).toFixed(1)},${worldZToPx(
                    node.payload.world_pose.z_m
                  ).toFixed(1)}`,
                  ...wps.map(
                    (wp) => `${worldXToPx(wp.x_m).toFixed(1)},${worldZToPx(wp.z_m).toFixed(1)}`
                  ),
                ].join(' ');
                const lastWp = wps[wps.length - 1];
                return (
                  <g key={`path-${node.device_id}`}>
                    <polyline
                      points={ptsStr}
                      fill="none"
                      stroke={pathStroke}
                      strokeWidth={isSelected ? 2 : 1.15}
                      strokeOpacity={isSelected ? 0.92 : 0.45}
                      strokeDasharray={isScout ? '3,3' : '5,3'}
                    />
                    <circle
                      cx={worldXToPx(lastWp.x_m)}
                      cy={worldZToPx(lastWp.z_m)}
                      r={isSelected ? 3.2 : 2}
                      fill={pathStroke}
                      fillOpacity={isSelected ? 0.85 : 0.45}
                    />
                  </g>
                );
              })}
            </g>
          )}

          {/* Simulated Fleet Bots (Weeding, Scouts, Pest Guards, Water Feeder Boats, Transport) */}
          <g>
            {snapshot.nodes.map((node) => {
              const px = worldXToPx(node.payload.world_pose.x_m);
              const py = worldZToPx(node.payload.world_pose.z_m);
              const deg = -(node.payload.world_pose.heading_rad * 180) / Math.PI;
              const isScout = node.role === 'surveillance';
              const isWater = node.role === 'water_feeder';
              const isTransport = node.role === 'transport';
              const isSelected = inspectedBot?.device_id === node.device_id;
              const botColor = isWater
                ? '#0891B2'
                : isTransport
                ? '#D97706'
                : isScout
                ? '#0284C7'
                : node.is_supervisory
                ? '#174D36'
                : '#059669';

              return (
                <g
                  key={node.device_id}
                  transform={`translate(${px},${py})`}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setSelectedBotId(node.device_id);
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  {isSelected && (
                    <circle
                      r={10.5}
                      fill="none"
                      stroke={botColor}
                      strokeWidth={1.3}
                      strokeDasharray="2,2"
                    />
                  )}
                  <g transform={`rotate(${deg})`}>
                    {isScout ? (
                      <path
                        d="M 6.5 0 L -4.5 -4.2 L -2.5 0 L -4.5 4.2 Z"
                        fill={botColor}
                        stroke="#FFFFFF"
                        strokeWidth={1.1}
                      />
                    ) : (
                      <>
                        <circle r={5.4} fill={botColor} stroke="#FFFFFF" strokeWidth={1.2} />
                        <line
                          x1={0}
                          y1={0}
                          x2={6.8}
                          y2={0}
                          stroke="#FFFFFF"
                          strokeWidth={1.5}
                          strokeLinecap="round"
                        />
                      </>
                    )}
                  </g>
                  {(isSelected || node.is_supervisory) && (
                    <text
                      y={-9}
                      textAnchor="middle"
                      fontSize="8.5"
                      fontFamily="IBM Plex Mono, monospace"
                      fontWeight="700"
                      fill="#0F172A"
                      style={{
                        paintOrder: 'stroke',
                        stroke: 'rgba(255,255,255,0.9)',
                        strokeWidth: '2.5px',
                      }}
                    >
                      {node.device_id}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        </svg>
      </div>

      {/* Footer Legend & Live Fleet Reroute Readout */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-600 pt-1">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1.5 font-medium text-rose-800">
            <span className="w-2.5 h-2.5 rounded-xs bg-rose-600 border border-rose-800 inline-block" />
            Static Barrier Cell
          </span>
          {(snapshot.dynamic_obstacles_enabled || snapshot.dynamic_obstacles.length > 0) && (
            <span className="inline-flex items-center gap-1.5 font-medium text-amber-800">
              <span className="w-2.5 h-2.5 rounded-xs bg-amber-500/35 border border-dashed border-amber-700 inline-block" />
              Dynamic Obstacles ({snapshot.dynamic_obstacles.length})
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 font-medium text-emerald-800">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 inline-block" />
            Weeding Rover + A* Path ({snapshot.weeding_devices})
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-sky-800">
            <span className="w-0 h-0 border-y-[4px] border-y-transparent border-l-[7px] border-l-sky-600 inline-block" />
            Scout Bot + A* Path ({snapshot.surveillance_devices})
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-amber-800">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-600 inline-block" />
            Feed Transport ({snapshot.transport_devices})
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Bot className="w-3.5 h-3.5 text-slate-600" />
            {activeMovingBots}/{snapshot.total_devices} Navigating
          </span>
        </div>

        <div className="font-mono tabular-nums text-slate-600 flex flex-wrap items-center gap-3">
          {hoveredCell ? (
            <span>
              Cell ({hoveredCell.col}, {hoveredCell.row}) · (
              {gridCellToWorld(hoveredCell.col, hoveredCell.row).xM.toFixed(1)},{' '}
              {gridCellToWorld(hoveredCell.col, hoveredCell.row).zM.toFixed(1)}) m
            </span>
          ) : inspectedBot ? (
            <span>
              Focus: <strong className="text-slate-800">{inspectedBot.device_id}</strong> ·{' '}
              {inspectedBot.payload.path_waypoints.length} A* nodes ·{' '}
              {inspectedBot.payload.reroute_count} reroutes
            </span>
          ) : null}
        </div>
      </div>
    </section>
  );
};
