import React, { useMemo, useState } from 'react';
import * as d3 from 'd3';
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Droplets, Gauge, Layers, Sparkles } from 'lucide-react';
import {
  COVERAGE_HEATMAP_COLS,
  COVERAGE_HEATMAP_ROWS,
  SoilConditionHeatmapSnapshot,
  SoilHeatmapCellRecord,
  SoilSectorDiagnosticSummary,
} from '../game/fleetNetworkSimulator';
import {
  AQUACULTURE_PONDS,
  CONTROL_CENTER_BOUNDS,
  ESTATE_HALF_X,
  ESTATE_HALF_Z,
  EstateFieldId,
} from '../game/worldLayout';

export type SoilDiagnosticFocusMode = 'moisture' | 'compaction';
type SectorStatusFilter = 'all' | 'critical' | 'monitor' | 'optimal';

interface SoilDiagnosticsDashboardPanelProps {
  soilHeatmap: SoilConditionHeatmapSnapshot;
  selectedSectorId?: EstateFieldId | 'all';
  onSelectSector?: (sectorId: EstateFieldId | 'all') => void;
  onSubsoilAerate?: (target: 'all' | EstateFieldId) => void;
  estopActive?: boolean;
  defaultMode?: SoilDiagnosticFocusMode;
}

const CHART_MARGIN = { top: 8, right: 8, left: -14, bottom: 2 };

function getMoistureHex(moisturePct: number): string {
  return d3
    .scaleLinear<string>()
    .domain([15, 26, 40, 56, 78])
    .range(['#D97706', '#FBBF24', '#34D399', '#06B6D4', '#1D4ED8'])
    .clamp(true)(moisturePct);
}

function getCompactionHex(compactionPct: number): string {
  return d3
    .scaleLinear<string>()
    .domain([18, 38, 54, 68, 86])
    .range(['#10B981', '#84CC16', '#F59E0B', '#EA580C', '#9333EA'])
    .clamp(true)(compactionPct);
}

interface SectorTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: SoilSectorDiagnosticSummary }>;
}

const SoilSectorChartTooltip: React.FC<SectorTooltipProps> = ({ active, payload }) => {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  return (
    <div className="bg-white border border-[#174D36]/18 rounded-md px-3 py-2 shadow-sm text-xs space-y-1">
      <div className="font-semibold text-slate-900">
        {row.shortLabel} · <span className="capitalize text-[#526457]">{row.cropName}</span>
      </div>
      <div className="font-mono tabular-nums space-y-0.5 text-[11px]">
        <div className="text-cyan-800">Soil Moisture: {row.avgMoisturePct.toFixed(1)}%</div>
        <div className="text-purple-800">
          Compaction: {row.avgCompactionPct.toFixed(1)}% ({row.avgCompactionKpa} kPa · Peak{' '}
          {row.peakCompactionPct.toFixed(0)}%)
        </div>
        <div className="text-emerald-700">
          Wheel Traction: {row.avgTractionPct}% · Drag {row.rollingDragFactor.toFixed(2)}×
        </div>
        <div className="text-slate-500">
          Passes: {row.totalPasses} · Nodes {row.sensorOnlineCount}/{row.sensorTotalCount} ·{' '}
          {row.avgSoilTempC.toFixed(1)}°C
        </div>
      </div>
    </div>
  );
};

export const SoilDiagnosticsDashboardPanel: React.FC<SoilDiagnosticsDashboardPanelProps> = ({
  soilHeatmap,
  selectedSectorId = 'all',
  onSelectSector,
  onSubsoilAerate,
  estopActive = false,
  defaultMode = 'moisture',
}) => {
  const [focusMode, setFocusMode] = useState<SoilDiagnosticFocusMode>(defaultMode);
  const [statusFilter, setStatusFilter] = useState<SectorStatusFilter>('all');
  const [localSelectedSector, setLocalSelectedSector] = useState<EstateFieldId | 'all'>('all');
  const [hoveredCell, setHoveredCell] = useState<SoilHeatmapCellRecord | null>(null);

  const activeSector = selectedSectorId !== 'all' ? selectedSectorId : localSelectedSector;

  const handleSectorPick = (id: EstateFieldId | 'all') => {
    setLocalSelectedSector(id);
    onSelectSector?.(id);
  };

  const filteredSectors = useMemo(() => {
    if (statusFilter === 'all') return soilHeatmap.sector_summaries;
    return soilHeatmap.sector_summaries.filter((s) => s.status === statusFilter);
  }, [soilHeatmap.sector_summaries, statusFilter]);

  const statusCounts = useMemo(() => {
    let critical = 0;
    let monitor = 0;
    let optimal = 0;
    for (const s of soilHeatmap.sector_summaries) {
      if (s.status === 'critical') critical++;
      else if (s.status === 'monitor') monitor++;
      else optimal++;
    }
    return { critical, monitor, optimal };
  }, [soilHeatmap.sector_summaries]);

  const cols = Math.max(1, soilHeatmap.cols || COVERAGE_HEATMAP_COLS);
  const rows = Math.max(1, soilHeatmap.rows || COVERAGE_HEATMAP_ROWS);
  const matrixW = 360;
  const matrixH = 220;
  const cellW = matrixW / cols;
  const cellH = matrixH / rows;

  const worldToMiniX = (xM: number) => ((xM + ESTATE_HALF_X) / (ESTATE_HALF_X * 2)) * matrixW;
  const worldToMiniY = (zM: number) => ((zM + ESTATE_HALF_Z) / (ESTATE_HALF_Z * 2)) * matrixH;

  return (
    <section
      aria-label="Soil Moisture and Compaction Telemetry Diagnostics"
      className="bg-white border border-[#174D36]/12 rounded-lg p-5 space-y-4"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#174D36]/12 pb-3.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#174D36] shrink-0" />
            <h2 className="text-base font-semibold text-[#17211D]">
              Soil Moisture &amp; Compaction Telemetry Diagnostics
            </h2>
          </div>
          <p className="text-xs text-[#526457] mt-0.5 tabular-nums">
            Real-time {cols}×{rows} spatial soil matrix ({soilHeatmap.total_crop_cells} crop cells) ·
            50 embedded tensiometer &amp; penetrometer nodes ·{' '}
            {soilHeatmap.weather_rain_boost_pct > 0
              ? `+${soilHeatmap.weather_rain_boost_pct.toFixed(1)}% active rain infiltration`
              : 'Nominal baseline evapotranspiration'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div
            role="group"
            aria-label="Select primary soil heatmap diagnostic metric"
            className="flex items-center gap-1 p-0.5 bg-[#F7F8F2] border border-[#174D36]/12 rounded-md text-xs"
          >
            <button
              type="button"
              onClick={() => setFocusMode('moisture')}
              className={`px-2.5 py-1 rounded font-medium transition-colors whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                focusMode === 'moisture'
                  ? 'bg-white text-cyan-800 border border-cyan-300 font-semibold'
                  : 'text-slate-600 hover:text-slate-900 border border-transparent'
              }`}
            >
              <Droplets className="w-3.5 h-3.5 text-cyan-600" />
              <span>Soil Moisture</span>
            </button>
            <button
              type="button"
              onClick={() => setFocusMode('compaction')}
              className={`px-2.5 py-1 rounded font-medium transition-colors whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                focusMode === 'compaction'
                  ? 'bg-white text-purple-800 border border-purple-300 font-semibold'
                  : 'text-slate-600 hover:text-slate-900 border border-transparent'
              }`}
            >
              <Gauge className="w-3.5 h-3.5 text-purple-600" />
              <span>Compaction Stress</span>
            </button>
          </div>

          {onSubsoilAerate && (
            <button
              type="button"
              disabled={estopActive}
              onClick={() => onSubsoilAerate(activeSector)}
              title="Dispatch autonomous subsoiler pass to relieve compacted soil traffic lanes"
              className="px-3 py-1.5 rounded-md text-xs font-medium bg-[#F5F2E8] hover:bg-[#EAE5D5] border border-[#174D36]/15 text-[#17211D] disabled:opacity-45 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#174D36]" />
              <span>
                {activeSector === 'all'
                  ? 'Aerate Field Soil'
                  : `Aerate ${
                      soilHeatmap.sector_summaries.find((s) => s.fieldId === activeSector)
                        ?.shortLabel ?? activeSector
                    }`}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* 4-Column Flat KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pb-1">
        <div>
          <div className="text-[11px] text-[#526457]">Mean Volumetric Moisture</div>
          <div className="text-2xl font-mono font-semibold tabular-nums text-cyan-800 mt-0.5">
            {soilHeatmap.avg_moisture_pct.toFixed(1)}
            <span className="text-xs font-normal text-slate-500 ml-0.5">%</span>
          </div>
          <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
            Range {soilHeatmap.min_moisture_pct.toFixed(0)}–{soilHeatmap.max_moisture_pct.toFixed(0)}% ·{' '}
            {soilHeatmap.dry_stress_cells} dry · {soilHeatmap.saturated_cells} sat
          </div>
        </div>

        <div>
          <div className="text-[11px] text-[#526457]">Mean / Peak Soil Compaction</div>
          <div
            className={`text-2xl font-mono font-semibold tabular-nums mt-0.5 ${
              soilHeatmap.peak_compaction_pct >= 72
                ? 'text-purple-800'
                : soilHeatmap.avg_compaction_pct >= 46
                ? 'text-amber-700'
                : 'text-emerald-700'
            }`}
          >
            {soilHeatmap.avg_compaction_pct.toFixed(1)}
            <span className="text-xs font-normal text-slate-500 mx-0.5">%</span>
            <span className="text-sm font-medium text-slate-600">
              ({soilHeatmap.avg_compaction_kpa} kPa)
            </span>
          </div>
          <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
            Peak {soilHeatmap.peak_compaction_pct.toFixed(1)}% ({soilHeatmap.peak_compaction_kpa} kPa)
          </div>
        </div>

        <div>
          <div className="text-[11px] text-[#526457]">Hardpan &amp; Wheel-Rut Hotspots</div>
          <div
            className={`text-2xl font-mono font-semibold tabular-nums mt-0.5 ${
              soilHeatmap.high_compaction_cells >= 24
                ? 'text-rose-700'
                : soilHeatmap.high_compaction_cells >= 8
                ? 'text-amber-700'
                : 'text-emerald-700'
            }`}
          >
            {soilHeatmap.high_compaction_cells}
            <span className="text-xs font-normal text-slate-500 ml-1">cells</span>
          </div>
          <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
            {soilHeatmap.moderate_compaction_cells} moderate · {soilHeatmap.aerated_cells} aerated
          </div>
        </div>

        <div>
          <div className="text-[11px] text-[#526457]">Field Surface Wheel Traction</div>
          <div
            className={`text-2xl font-mono font-semibold tabular-nums mt-0.5 ${
              soilHeatmap.avg_soil_traction_pct < 74
                ? 'text-rose-700'
                : soilHeatmap.avg_soil_traction_pct < 86
                ? 'text-amber-700'
                : 'text-[#174D36]'
            }`}
          >
            {soilHeatmap.avg_soil_traction_pct}
            <span className="text-xs font-normal text-slate-500 ml-0.5">%</span>
          </div>
          <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
            Mean soil temp {soilHeatmap.avg_soil_temp_c.toFixed(1)}°C
          </div>
        </div>
      </div>

      {/* Main Split: Spatial Matrix Heatmap + 12-Sector Telemetry Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-3 border-t border-[#174D36]/10 items-stretch">
        {/* Left 5 cols: Spatial 36x22 Matrix Heatmap */}
        <div className="lg:col-span-5 flex flex-col justify-between space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#17211D]">
              {focusMode === 'moisture'
                ? 'Spatial Moisture Heatmap (36×22 Grid)'
                : 'Spatial Compaction Heatmap (36×22 Grid)'}
            </span>
            {activeSector !== 'all' && (
              <button
                type="button"
                onClick={() => handleSectorPick('all')}
                className="text-[11px] font-medium text-[#174D36] hover:underline cursor-pointer"
              >
                Clear sector filter
              </button>
            )}
          </div>

          <div className="rounded-md border border-[#174D36]/12 bg-[#FAFDFB] p-2">
            <svg
              viewBox={`0 0 ${matrixW} ${matrixH}`}
              className="w-full h-auto block select-none"
              role="img"
              aria-label="Diagnostic soil spatial heatmap matrix"
            >
              {/* Estate subtle grid background */}
              <rect x={0} y={0} width={matrixW} height={matrixH} fill="#F4F7F4" rx={3} />

              {/* Aquaculture ponds reference silhouettes */}
              {AQUACULTURE_PONDS.map((pond) => {
                const px = worldToMiniX(pond.centerX - pond.halfW);
                const py = worldToMiniY(pond.centerZ - pond.halfD);
                const pw = worldToMiniX(pond.centerX + pond.halfW) - px;
                const ph = worldToMiniY(pond.centerZ + pond.halfD) - py;
                return (
                  <rect
                    key={pond.id}
                    x={px}
                    y={py}
                    width={pw}
                    height={ph}
                    rx={2}
                    fill="#DBEAFE"
                    stroke="#93C5FD"
                    strokeWidth={0.7}
                  />
                );
              })}

              {/* Central Gateway Hub silhouette */}
              {(() => {
                const hx = worldToMiniX(-CONTROL_CENTER_BOUNDS.halfW);
                const hy = worldToMiniY(-CONTROL_CENTER_BOUNDS.halfD);
                const hw = worldToMiniX(CONTROL_CENTER_BOUNDS.halfW) - hx;
                const hh = worldToMiniY(CONTROL_CENTER_BOUNDS.halfD) - hy;
                return (
                  <rect
                    x={hx}
                    y={hy}
                    width={hw}
                    height={hh}
                    rx={2}
                    fill="#E2E8F0"
                    stroke="#94A3B8"
                    strokeWidth={0.8}
                  />
                );
              })()}

              {/* Spatial 36x22 soil telemetry cells */}
              {soilHeatmap.cells.map((cell) => {
                const fill =
                  focusMode === 'moisture'
                    ? getMoistureHex(cell.effectiveMoisturePct)
                    : getCompactionHex(cell.compactionPct);
                const isSelectedMatch =
                  activeSector === 'all' || cell.fieldId === activeSector;
                const isCritical =
                  focusMode === 'moisture'
                    ? cell.moistureStatus !== 'optimal'
                    : cell.compactionStatus === 'high_compaction';

                return (
                  <rect
                    key={`${cell.col}-${cell.row}`}
                    x={(cell.col * cellW + 0.5).toFixed(1)}
                    y={(cell.row * cellH + 0.5).toFixed(1)}
                    width={Math.max(2, cellW - 1).toFixed(1)}
                    height={Math.max(2, cellH - 1).toFixed(1)}
                    rx={1.1}
                    fill={fill}
                    fillOpacity={isSelectedMatch ? (isCritical ? 0.92 : 0.78) : 0.22}
                    stroke={
                      hoveredCell?.col === cell.col && hoveredCell?.row === cell.row
                        ? '#0F172A'
                        : isCritical && isSelectedMatch
                        ? focusMode === 'compaction'
                          ? '#581C87'
                          : cell.moistureStatus === 'saturated'
                          ? '#1E3A8A'
                          : '#92400E'
                        : 'none'
                    }
                    strokeWidth={
                      hoveredCell?.col === cell.col && hoveredCell?.row === cell.row ? 1.2 : 0.6
                    }
                    className="cursor-pointer transition-opacity"
                    onMouseEnter={() => setHoveredCell(cell)}
                    onMouseLeave={() => setHoveredCell(null)}
                    onClick={() => {
                      const summary = soilHeatmap.sector_summaries.find(
                        (s) => s.fieldId === cell.fieldId
                      );
                      if (summary) {
                        handleSectorPick(
                          activeSector === summary.fieldId ? 'all' : summary.fieldId
                        );
                      }
                    }}
                  />
                );
              })}
            </svg>
          </div>

          {/* Interactive Readout + Calibrated Scale Legend */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-slate-600">
            {hoveredCell ? (
              <div className="text-[#17211D] truncate">
                <span className="font-semibold">{hoveredCell.fieldLabel}</span> · Moisture{' '}
                <span className="font-semibold text-cyan-800">
                  {hoveredCell.effectiveMoisturePct.toFixed(1)}%
                </span>{' '}
                · Compaction{' '}
                <span className="font-semibold text-purple-800">
                  {hoveredCell.compactionPct.toFixed(1)}% ({hoveredCell.compactionKpa} kPa)
                </span>
              </div>
            ) : (
              <div className="text-slate-500">
                Hover or click any grid cell to inspect moisture, kPa &amp; wheel traction
              </div>
            )}

            <div className="flex items-center gap-1.5 shrink-0">
              <span>{focusMode === 'moisture' ? '15%' : '18%'}</span>
              <span
                className="inline-block w-20 h-2.5 rounded-xs border border-slate-300"
                style={{
                  background:
                    focusMode === 'moisture'
                      ? 'linear-gradient(90deg, #D97706 0%, #FBBF24 22%, #34D399 48%, #06B6D4 74%, #1D4ED8 100%)'
                      : 'linear-gradient(90deg, #10B981 0%, #84CC16 26%, #F59E0B 52%, #EA580C 76%, #9333EA 100%)',
                }}
              />
              <span>{focusMode === 'moisture' ? '78%+' : '86%+'}</span>
            </div>
          </div>
        </div>

        {/* Right 7 cols: Recharts Sector Comparison Chart */}
        <div className="lg:col-span-7 flex flex-col justify-between space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#17211D]">
              Sector Soil Moisture vs. Compaction &amp; Traction
            </span>
            <div className="flex items-center gap-3 text-[11px] text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#06B6D4] inline-block" />
                Moisture (%)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#9333EA] inline-block" />
                Compaction (%)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 border-t-2 border-emerald-600 inline-block" />
                Traction (%)
              </span>
            </div>
          </div>

          <div className="h-56 w-full rounded-md border border-[#174D36]/10 bg-[#FAFDFB] p-2">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={soilHeatmap.sector_summaries} margin={CHART_MARGIN}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2ECE6" vertical={false} />
                <XAxis
                  dataKey="shortLabel"
                  tick={{
                    fontSize: 10,
                    fill: '#526457',
                    fontFamily: 'IBM Plex Mono, monospace',
                  }}
                  interval={0}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  ticks={[0, 25, 50, 75, 100]}
                  tick={{
                    fontSize: 10,
                    fill: '#64748B',
                    fontFamily: 'IBM Plex Mono, monospace',
                  }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${v}%`}
                />
                <Tooltip content={<SoilSectorChartTooltip />} />
                <ReferenceLine
                  y={66}
                  stroke="#9333EA"
                  strokeDasharray="4 3"
                  strokeWidth={1.1}
                />
                <Bar
                  dataKey="avgMoisturePct"
                  name="Moisture (%)"
                  radius={[2, 2, 0, 0]}
                  isAnimationActive={false}
                  cursor="pointer"
                  onClick={(data) => {
                    const secId = (data as unknown as SoilSectorDiagnosticSummary)?.fieldId;
                    if (secId) handleSectorPick(activeSector === secId ? 'all' : secId);
                  }}
                >
                  {soilHeatmap.sector_summaries.map((sec) => (
                    <Cell
                      key={`m-${sec.fieldId}`}
                      fill={getMoistureHex(sec.avgMoisturePct)}
                      fillOpacity={
                        activeSector === 'all' || activeSector === sec.fieldId ? 0.88 : 0.35
                      }
                    />
                  ))}
                </Bar>
                <Bar
                  dataKey="avgCompactionPct"
                  name="Compaction (%)"
                  radius={[2, 2, 0, 0]}
                  isAnimationActive={false}
                  cursor="pointer"
                  onClick={(data) => {
                    const secId = (data as unknown as SoilSectorDiagnosticSummary)?.fieldId;
                    if (secId) handleSectorPick(activeSector === secId ? 'all' : secId);
                  }}
                >
                  {soilHeatmap.sector_summaries.map((sec) => (
                    <Cell
                      key={`c-${sec.fieldId}`}
                      fill={getCompactionHex(sec.avgCompactionPct)}
                      fillOpacity={
                        activeSector === 'all' || activeSector === sec.fieldId ? 0.9 : 0.35
                      }
                    />
                  ))}
                </Bar>
                <Line
                  type="monotone"
                  dataKey="avgTractionPct"
                  name="Traction (%)"
                  stroke="#059669"
                  strokeWidth={2}
                  dot={{ r: 2.5, fill: '#059669' }}
                  isAnimationActive={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Sector Geotechnical & Hydric Telemetry Table */}
      <div className="pt-3 border-t border-[#174D36]/10 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[#17211D]">
            Sector Soil Condition &amp; Traction Ledger
          </span>
          <div className="flex items-center gap-1 p-0.5 bg-[#F7F8F2] border border-[#174D36]/12 rounded-md text-[11px]">
            {(
              [
                { id: 'all', label: `All (${soilHeatmap.sector_summaries.length})` },
                { id: 'critical', label: `Critical (${statusCounts.critical})` },
                { id: 'monitor', label: `Monitor (${statusCounts.monitor})` },
                { id: 'optimal', label: `Optimal (${statusCounts.optimal})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={`px-2 py-0.5 rounded font-medium cursor-pointer whitespace-nowrap transition-colors ${
                  statusFilter === opt.id
                    ? 'bg-white text-[#17211D] border border-[#174D36]/15 font-semibold'
                    : 'text-[#526457] hover:text-[#17211D] border border-transparent'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {filteredSectors.length === 0 ? (
          <div className="rounded-md border border-dashed border-slate-200 bg-[#FAFDFB] p-6 text-center space-y-2">
            <div className="text-xs font-medium text-slate-800">
              No sectors currently match the &ldquo;{statusFilter}&rdquo; soil diagnostic filter
            </div>
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className="px-3 py-1 rounded text-xs font-semibold bg-[#174D36] text-white cursor-pointer"
            >
              Show All 12 Sectors
            </button>
          </div>
        ) : (
          <div className="max-h-60 overflow-auto border-t border-[#174D36]/10">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-[#F7F8F2] border-b border-[#174D36]/12 text-[#526457]">
                <tr>
                  <th className="py-2 pr-3 font-semibold">Sector</th>
                  <th className="py-2 px-2 font-semibold">Crop</th>
                  <th className="py-2 px-2 font-semibold text-right">Moisture</th>
                  <th className="py-2 px-2 font-semibold text-right">Compaction</th>
                  <th className="py-2 px-2 font-semibold text-right">Resistance</th>
                  <th className="py-2 px-2 font-semibold text-right">Traction</th>
                  <th className="py-2 px-2 font-semibold text-right">Passes</th>
                  <th className="py-2 px-2 font-semibold text-right">Status</th>
                  {onSubsoilAerate && (
                    <th className="py-2 pl-2 font-semibold text-right">Action</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#174D36]/8 font-mono tabular-nums">
                {filteredSectors.map((sec) => {
                  const isSelected = activeSector === sec.fieldId;
                  return (
                    <tr
                      key={sec.fieldId}
                      onClick={() =>
                        handleSectorPick(activeSector === sec.fieldId ? 'all' : sec.fieldId)
                      }
                      className={`h-9 cursor-pointer transition-colors ${
                        isSelected ? 'bg-emerald-50/85' : 'hover:bg-[#FAFDFB]'
                      }`}
                    >
                      <td className="py-1.5 pr-3 font-sans font-semibold text-[#17211D]">
                        {sec.shortLabel}
                      </td>
                      <td className="py-1.5 px-2 font-sans capitalize text-[#526457]">
                        {sec.cropName}
                      </td>
                      <td
                        className={`py-1.5 px-2 text-right font-semibold ${
                          sec.avgMoisturePct >= 62
                            ? 'text-blue-700'
                            : sec.avgMoisturePct < 25
                            ? 'text-amber-700'
                            : 'text-cyan-800'
                        }`}
                      >
                        {sec.avgMoisturePct.toFixed(1)}%
                      </td>
                      <td
                        className={`py-1.5 px-2 text-right font-semibold ${
                          sec.avgCompactionPct >= 64
                            ? 'text-purple-800'
                            : sec.avgCompactionPct >= 46
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                        }`}
                      >
                        {sec.avgCompactionPct.toFixed(1)}%
                      </td>
                      <td className="py-1.5 px-2 text-right text-slate-700">
                        {sec.avgCompactionKpa} kPa
                      </td>
                      <td
                        className={`py-1.5 px-2 text-right font-semibold ${
                          sec.avgTractionPct < 74
                            ? 'text-rose-700'
                            : sec.avgTractionPct < 86
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                        }`}
                      >
                        {sec.avgTractionPct}%
                      </td>
                      <td className="py-1.5 px-2 text-right text-slate-600">{sec.totalPasses}</td>
                      <td className="py-1.5 px-2 text-right font-sans text-[11px] font-semibold whitespace-nowrap">
                        {sec.status === 'critical' ? (
                          <span className="text-rose-700">✖ Critical</span>
                        ) : sec.status === 'monitor' ? (
                          <span className="text-amber-700">▲ Monitor</span>
                        ) : (
                          <span className="text-emerald-700">● Optimal</span>
                        )}
                      </td>
                      {onSubsoilAerate && (
                        <td className="py-1.5 pl-2 text-right font-sans">
                          <button
                            type="button"
                            disabled={estopActive}
                            onClick={(e) => {
                              e.stopPropagation();
                              onSubsoilAerate(sec.fieldId);
                            }}
                            className="px-2 py-0.5 rounded bg-[#F5F2E8] hover:bg-[#EAE5D5] border border-[#174D36]/15 text-[11px] font-medium text-[#17211D] disabled:opacity-45 cursor-pointer whitespace-nowrap"
                          >
                            Aerate
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
};
