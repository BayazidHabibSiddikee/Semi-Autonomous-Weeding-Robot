import React, { useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CROP_FIELDS, CROP_FIELD_BY_ID } from '../game/fieldTypesCatalog';
import { FieldAnalyticsSnapshot } from '../game/fieldMissionEngine';
import { CropFieldId, GameHudSnapshot } from '../game/types';

export interface FieldDensitySummary {
  fieldId: CropFieldId;
  shortName: string;
  modelClass: string;
  remainingPerM2: number;
  clearedPerM2: number;
  totalPerM2: number;
  cropsSafePct: number;
  accentHex: string;
  visited: boolean;
}

export interface LiveSensorSample {
  t: string;
  nozzleTempC: number;
  piTempC: number;
  tofCm: number;
  speedCmS: number;
  weedDensity: number;
}

interface RoverSensorDashboardProps {
  fieldType: CropFieldId;
  onSelectFieldType: (fieldType: CropFieldId) => void;
  hud: GameHudSnapshot;
  analytics: FieldAnalyticsSnapshot;
  allFieldStats: Record<CropFieldId, FieldDensitySummary>;
  sensorHistory: LiveSensorSample[];
  expanded: boolean;
}

const TOOLTIP_CONTENT_STYLE: React.CSSProperties = {
  backgroundColor: '#0d1513',
  border: '1px solid rgba(255,255,255,0.14)',
  borderRadius: '8px',
  fontSize: '11px',
  color: '#f1f5f9',
  padding: '6px 10px',
};

export const RoverSensorDashboard: React.FC<RoverSensorDashboardProps> = ({
  fieldType,
  onSelectFieldType,
  hud,
  analytics,
  allFieldStats,
  sensorHistory,
  expanded,
}) => {
  const [sensorView, setSensorView] = useState<'thermal' | 'motion'>('thermal');
  const activeFieldSpec = CROP_FIELD_BY_ID[fieldType];

  const eightFieldData = CROP_FIELDS.map((cf) => {
    const stat = allFieldStats[cf.id];
    return {
      fieldId: cf.id,
      name: cf.shortName,
      remainingPerM2: stat.remainingPerM2,
      clearedPerM2: stat.clearedPerM2,
      totalPerM2: stat.totalPerM2,
      cropsSafePct: stat.cropsSafePct,
      isActive: cf.id === fieldType,
    };
  });

  const clearedPct =
    analytics.totalWeeds > 0
      ? Math.round((analytics.eliminatedWeeds / analytics.totalWeeds) * 100)
      : 0;

  return (
    <div className="space-y-3.5 text-xs">
      {/* Compact Top Summary Strip (flat hairline grid, tabular figures) */}
      <div className="grid grid-cols-4 gap-2 border-b border-white/10 pb-3">
        <div>
          <div className="text-[11px] text-slate-400">Weed Density</div>
          <div className="mt-0.5 font-mono tabular-nums text-sm font-semibold text-amber-300">
            {analytics.remainingDensityPerM2.toFixed(2)}
            <span className="text-[10px] font-normal text-slate-400"> /m²</span>
          </div>
        </div>
        <div>
          <div className="text-[11px] text-slate-400">Cleared Area</div>
          <div className="mt-0.5 font-mono tabular-nums text-sm font-semibold text-emerald-300">
            {clearedPct}%
            <span className="text-[10px] font-normal text-slate-400">
              {' '}
              ({analytics.eliminatedWeeds}/{analytics.totalWeeds})
            </span>
          </div>
        </div>
        <div>
          <div className="text-[11px] text-slate-400">Battery</div>
          <div className={`mt-0.5 font-mono tabular-nums text-sm font-semibold ${hud.lowBatteryAlert ? 'text-rose-400' : 'text-sky-300'}`}>
            {hud.batteryPct.toFixed(0)}%
            <span className="text-[10px] font-normal text-slate-400"> {hud.batteryPowerW.toFixed(0)}W</span>
          </div>
        </div>
        <div>
          <div className="text-[11px] text-slate-400">Plot Area</div>
          <div className="mt-0.5 font-mono tabular-nums text-sm font-semibold text-white">
            {analytics.plotAreaM2.toFixed(2)}
            <span className="text-[10px] font-normal text-slate-400"> m²</span>
          </div>
        </div>
      </div>

      {/* Chart 1: Weed Density per m² across all 8 Crop Fields (Click any bar to load that field!) */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold text-white">Weed Density Across 8 Crop Fields</span>
          <span className="text-[10px] font-mono tabular-nums text-slate-400">
            weeds / m² · click bar
          </span>
        </div>

        <div className={expanded ? 'h-[210px] w-full' : 'h-[172px] w-full'}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={eightFieldData}
              margin={{ top: 6, right: 6, left: -20, bottom: 2 }}
              onClick={(state) => {
                const label = state?.activeLabel;
                const byLabel = eightFieldData.find((d) => d.name === label);
                if (byLabel) {
                  onSelectFieldType(byLabel.fieldId);
                  return;
                }
                const idx =
                  typeof state?.activeTooltipIndex === 'number'
                    ? state.activeTooltipIndex
                    : -1;
                if (idx >= 0 && idx < eightFieldData.length) {
                  onSelectFieldType(eightFieldData[idx].fieldId);
                }
              }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" vertical={false} />
              <XAxis
                dataKey="name"
                tick={{ fill: '#94a3b8', fontSize: 10 }}
                axisLine={{ stroke: 'rgba(255,255,255,0.12)' }}
                tickLine={false}
                interval={0}
                angle={expanded ? 0 : -28}
                textAnchor={expanded ? 'middle' : 'end'}
                height={expanded ? 22 : 36}
              />
              <YAxis
                tick={{ fill: '#94a3b8', fontSize: 10 }}
                axisLine={false}
                tickLine={false}
                domain={[0, 3.2]}
              />
              <Tooltip
                cursor={{ fill: 'rgba(255,255,255,0.06)' }}
                contentStyle={TOOLTIP_CONTENT_STYLE}
                formatter={(value: unknown, name: unknown) => [
                  `${Number(value).toFixed(2)} weeds/m²`,
                  name === 'remainingPerM2' ? 'Active Weeds' : 'Cleared Weeds',
                ]}
              />
              <Bar
                dataKey="clearedPerM2"
                stackId="density"
                fill="#10b981"
                radius={[0, 0, 2, 2]}
                isAnimationActive={false}
                onClick={(barData) => {
                  const rec = barData as unknown as {
                    fieldId?: CropFieldId;
                    payload?: { fieldId?: CropFieldId };
                  };
                  const fid = rec?.fieldId ?? rec?.payload?.fieldId;
                  if (fid) onSelectFieldType(fid);
                }}
              />
              <Bar
                dataKey="remainingPerM2"
                stackId="density"
                radius={[3, 3, 0, 0]}
                isAnimationActive={false}
                onClick={(barData) => {
                  const rec = barData as unknown as {
                    fieldId?: CropFieldId;
                    payload?: { fieldId?: CropFieldId };
                  };
                  const fid = rec?.fieldId ?? rec?.payload?.fieldId;
                  if (fid) onSelectFieldType(fid);
                }}
              >
                {eightFieldData.map((entry) => (
                  <Cell
                    key={entry.fieldId}
                    cursor="pointer"
                    fill={entry.isActive ? '#f59e0b' : '#b45309'}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="flex items-center justify-between text-[11px] text-slate-400">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5">
              <span className="inline-block w-2.5 h-2.5 rounded-xs bg-amber-500" />
              <span>Active</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block w-2.5 h-2.5 rounded-xs bg-emerald-500" />
              <span>Cleared</span>
            </span>
          </div>
          <span className="font-mono tabular-nums text-emerald-300">
            Active: {activeFieldSpec.shortName}
          </span>
        </div>
      </div>

      {/* Chart 2: Real-Time Rover Sensor Telemetry Stream */}
      <div className="pt-2.5 border-t border-white/10 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold text-white">Live Sensor Stream</span>
          <div className="flex items-center gap-1 p-0.5 bg-white/8 rounded-md">
            <button
              type="button"
              onClick={() => setSensorView('thermal')}
              className={`px-2 py-0.5 rounded text-[10px] font-medium cursor-pointer ${
                sensorView === 'thermal'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Thermal °C
            </button>
            <button
              type="button"
              onClick={() => setSensorView('motion')}
              className={`px-2 py-0.5 rounded text-[10px] font-medium cursor-pointer ${
                sensorView === 'motion'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              ToF & Speed
            </button>
          </div>
        </div>

        <div className={expanded ? 'h-[155px] w-full' : 'h-[126px] w-full'}>
          <ResponsiveContainer width="100%" height="100%">
            {sensorView === 'thermal' ? (
              <AreaChart
                data={sensorHistory}
                margin={{ top: 6, right: 6, left: -18, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" vertical={false} />
                <XAxis
                  dataKey="t"
                  tick={{ fill: '#94a3b8', fontSize: 9 }}
                  axisLine={{ stroke: 'rgba(255,255,255,0.12)' }}
                  tickLine={false}
                  minTickGap={22}
                />
                <YAxis
                  tick={{ fill: '#94a3b8', fontSize: 9 }}
                  axisLine={false}
                  tickLine={false}
                  domain={[0, 600]}
                />
                <Tooltip
                  contentStyle={TOOLTIP_CONTENT_STYLE}
                  formatter={(value: unknown, name: unknown) => [
                    `${Number(value).toFixed(1)} °C`,
                    name === 'nozzleTempC' ? 'Nozzle IR' : 'Pi 4 SoC',
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey="nozzleTempC"
                  stroke="#f97316"
                  fill="rgba(249,115,22,0.22)"
                  strokeWidth={1.8}
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="piTempC"
                  stroke="#38bdf8"
                  fill="rgba(56,189,248,0.12)"
                  strokeWidth={1.5}
                  isAnimationActive={false}
                />
              </AreaChart>
            ) : (
              <AreaChart
                data={sensorHistory}
                margin={{ top: 6, right: 6, left: -18, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" vertical={false} />
                <XAxis
                  dataKey="t"
                  tick={{ fill: '#94a3b8', fontSize: 9 }}
                  axisLine={{ stroke: 'rgba(255,255,255,0.12)' }}
                  tickLine={false}
                  minTickGap={22}
                />
                <YAxis
                  tick={{ fill: '#94a3b8', fontSize: 9 }}
                  axisLine={false}
                  tickLine={false}
                  domain={[0, 200]}
                />
                <Tooltip
                  contentStyle={TOOLTIP_CONTENT_STYLE}
                  formatter={(value: unknown, name: unknown) => [
                    name === 'tofCm' ? `${Number(value).toFixed(0)} cm` : `${Number(value).toFixed(0)} cm/s`,
                    name === 'tofCm' ? 'ToF Distance' : 'Ground Speed',
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey="tofCm"
                  stroke="#34d399"
                  fill="rgba(52,211,153,0.18)"
                  strokeWidth={1.8}
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="speedCmS"
                  stroke="#fbbf24"
                  fill="rgba(251,191,36,0.14)"
                  strokeWidth={1.5}
                  isAnimationActive={false}
                />
              </AreaChart>
            )}
          </ResponsiveContainer>
        </div>

        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-300">
          {sensorView === 'thermal' ? (
            <>
              <span className="text-orange-300">Nozzle {hud.nozzleTempC}°C</span>
              <span className="text-sky-300">Pi 4 {hud.piTempC}°C</span>
            </>
          ) : (
            <>
              <span className="text-emerald-300">ToF {(hud.tofDistanceMm / 10).toFixed(0)} cm</span>
              <span className="text-amber-300">Speed {hud.speedCmS} cm/s</span>
            </>
          )}
        </div>
      </div>

      {/* Chart 3: Current Field Row-by-Row Weed Density & Species Counts */}
      <div className="pt-2.5 border-t border-white/10 space-y-2">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-white">
            {activeFieldSpec.shortName} Row Density (2.16 m² / row)
          </span>
          <span className="text-[11px] font-mono tabular-nums text-emerald-300">
            Crops Safe {analytics.cropsSafePct}%
          </span>
        </div>

        <div className="h-[112px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={analytics.rowMetrics}
              margin={{ top: 4, right: 6, left: -22, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" vertical={false} />
              <XAxis
                dataKey="rowLabel"
                tick={{ fill: '#94a3b8', fontSize: 10 }}
                axisLine={{ stroke: 'rgba(255,255,255,0.12)' }}
                tickLine={false}
              />
              <YAxis
                tick={{ fill: '#94a3b8', fontSize: 10 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={TOOLTIP_CONTENT_STYLE}
                formatter={(value: unknown, name: unknown) => [
                  `${Number(value).toFixed(2)} weeds/m²`,
                  name === 'remainingPerM2' ? 'Remaining' : 'Cleared',
                ]}
              />
              <Bar
                dataKey="clearedPerM2"
                stackId="row"
                fill="#10b981"
                isAnimationActive={false}
              />
              <Bar
                dataKey="remainingPerM2"
                stackId="row"
                fill="#f59e0b"
                radius={[3, 3, 0, 0]}
                isAnimationActive={false}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Clean Tabular Weed Species Distribution */}
        <div className="divide-y divide-white/8 text-[11px] font-mono tabular-nums">
          {analytics.speciesCounts.map((sp) => (
            <div key={sp.species} className="py-1 flex items-center justify-between gap-2">
              <span className="text-slate-300">{sp.species}</span>
              <span className="text-slate-400">
                <span className="text-amber-300">{sp.remaining} active</span>
                <span className="mx-1.5 text-white/25" aria-hidden="true">
                  ·
                </span>
                <span className="text-emerald-300">{sp.cleared} cleared</span>
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
