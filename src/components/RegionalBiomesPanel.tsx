import React, { useMemo } from 'react';
import {
  BatteryCharging,
  CloudRain,
  Compass,
  Gauge,
  Mountain,
  Sprout,
  Thermometer,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AGRICULTURAL_REGIONS,
  AgriRegionId,
  AgriSeasonId,
  CROP_AGRONOMY_PROFILES,
  EnvironmentalHazardId,
  compareAllRegions,
  computeEffectiveEnvironment,
  evaluateCropSuitability,
} from '../game/farmCareerCatalog';
import { CropFieldId } from '../game/types';
import { CareerState, careerEconomyStore } from '../services/careerEconomyService';

interface Props {
  career: CareerState;
  onSelectFieldCrop?: (fieldId: CropFieldId) => void;
  onLogEvent?: (msg: string) => void;
}

export const RegionalBiomesPanel: React.FC<Props> = ({
  career,
  onSelectFieldCrop,
  onLogEvent,
}) => {
  const env = useMemo(
    () =>
      computeEffectiveEnvironment(
        career.activeRegion,
        career.activeSeason,
        career.activeHazard,
        career.biomeModifiers
      ),
    [career.activeRegion, career.activeSeason, career.activeHazard, career.biomeModifiers]
  );

  const regionalComparisons = useMemo(
    () => compareAllRegions(career.activeSeason, career.activeHazard),
    [career.activeSeason, career.activeHazard]
  );

  const chartData = useMemo(
    () =>
      regionalComparisons.map((r) => ({
        name: r.env.region.name.split(' ')[0],
        Traction: Math.round(r.env.tractionMultiplier * 100),
        Battery: Math.round(r.env.batteryEfficiencyFactor * 100),
        Solar: Math.round(r.env.solarYieldFactor * 100),
        CropFit: r.avgFieldSuitabilityPct,
      })),
    [regionalComparisons]
  );

  const cropEvaluations = useMemo(() => {
    return Object.keys(CROP_AGRONOMY_PROFILES)
      .map((cropId) => evaluateCropSuitability(cropId, env))
      .sort((a, b) => b.scorePct - a.scorePct);
  }, [env]);

  const [regionNotice, setRegionNotice] = React.useState<string | null>(null);

  const handleSelectRegion = (regionId: AgriRegionId) => {
    const res = careerEconomyStore.establishRegionFarm(regionId);
    if (!res.ok) {
      setRegionNotice(res.reason ?? 'Insufficient Farm Coins.');
      return;
    }
    setRegionNotice(null);
    onLogEvent?.(
      res.alreadyEstablished
        ? `[Biome Telemetry] Relocated farm telemetry to ${AGRICULTURAL_REGIONS[regionId].name} (${AGRICULTURAL_REGIONS[regionId].elevationM}m, pH ${AGRICULTURAL_REGIONS[regionId].soilPh}).`
        : `[Biome] Established new regional farm in ${AGRICULTURAL_REGIONS[regionId].name} (-${res.costFc} FC).`
    );
  };

  return (
    <div className="space-y-5">
      {regionNotice && (
        <div className="rounded-lg border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs text-rose-900">
          {regionNotice}
        </div>
      )}
      {/* Top Location & Climate Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {(Object.keys(AGRICULTURAL_REGIONS) as AgriRegionId[]).map((regionId) => {
            const reg = AGRICULTURAL_REGIONS[regionId];
            const active = career.activeRegion === regionId;
            const established = career.establishedRegions.includes(regionId);
            return (
              <button
                key={regionId}
                type="button"
                onClick={() => handleSelectRegion(regionId)}
                className={`text-left rounded-lg border p-3.5 transition-colors cursor-pointer ${
                  active
                    ? 'border-[#174D36] bg-[#EEF6F0]'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900">{reg.name}</span>
                  <span className="text-[11px] font-mono tabular-nums text-slate-600">
                    {reg.elevationM} m · {reg.slopeDeg}° slope
                  </span>
                </div>
                <div className="mt-1 text-[11px] font-medium">
                  <span className={active ? 'text-[#174D36]' : established ? 'text-emerald-700' : 'text-amber-700'}>
                    {active
                      ? 'Active Established Farm'
                      : established
                      ? 'Established Site · Click to Relocate'
                      : `Establish Farm (${reg.establishCostFc} FC)`}
                  </span>
                </div>
                <div className="mt-1 text-[11px] font-mono tabular-nums text-slate-600">
                  {reg.baseTempC}°C base · {reg.baseRainfallMmHr} mm/hr · pH {reg.soilPh.toFixed(1)} ·{' '}
                  {reg.soilType}
                </div>
                <p className="mt-1.5 text-[11px] leading-snug text-slate-600">
                  {reg.engineeringSummary}
                </p>
              </button>
            );
          })}
        </div>

        {/* Active Season & Condition Calibration Box */}
        <div className="lg:col-span-4 rounded-lg border border-slate-200 bg-[#F8FAF8] p-4 flex flex-col justify-between gap-3">
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
              <Compass className="w-4 h-4 text-[#174D36]" />
              <span>Seasonal &amp; Microclimate Controls</span>
            </div>

            <label className="block text-[11px] font-medium text-slate-700">
              Active Season
              <select
                aria-label="Biome Season Selector"
                value={career.activeSeason}
                onChange={(e) =>
                  careerEconomyStore.setEnvironment({ season: e.target.value as AgriSeasonId })
                }
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 cursor-pointer"
              >
                <option value="spring">Spring (Baseline Growth)</option>
                <option value="summer">Summer (+7°C, Solar Surge)</option>
                <option value="monsoon">Monsoon (2.35× Rainfall, Mud Risk)</option>
                <option value="winter">Winter (-10°C, Cold Battery Sag)</option>
              </select>
            </label>

            <label className="block text-[11px] font-medium text-slate-700">
              Weather / Environmental Event
              <select
                aria-label="Biome Hazard Selector"
                value={career.activeHazard}
                onChange={(e) =>
                  careerEconomyStore.setEnvironment({
                    hazard: e.target.value as EnvironmentalHazardId,
                  })
                }
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 cursor-pointer"
              >
                <option value="normal">Normal Seasonal Cycle</option>
                <option value="drought">Drought Stress (+5°C, 0 mm/hr rain)</option>
                <option value="flood">Flood Saturation (&gt;28 mm/hr mud)</option>
                <option value="heatwave">Heatwave (+10°C Thermal Derating)</option>
                <option value="frost">Frost Snap (-12°C Cell Resistance)</option>
              </select>
            </label>
          </div>

          <div className="border-t border-slate-200 pt-2.5 text-[11px] text-slate-600 leading-relaxed">
            Thermal State:{' '}
            <span
              className={`font-semibold ${
                env.thermalDeratingRisk === 'Critical'
                  ? 'text-rose-700'
                  : env.thermalDeratingRisk === 'Elevated'
                  ? 'text-amber-700'
                  : 'text-emerald-700'
              }`}
            >
              {env.thermalDeratingRisk}
            </span>{' '}
            · Air Density {env.elevationAirDensityPct}% · Sensor Clarity{' '}
            {Math.round(env.sensorClarityFactor * 100)}%
          </div>
        </div>
      </div>

      {/* Calibrated Physical Parameter Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-500">
            <Thermometer className="w-3.5 h-3.5 text-amber-600" />
            <span>Temperature</span>
          </div>
          <div className="mt-1 text-lg font-mono font-semibold tabular-nums text-slate-900">
            {env.temperatureC} °C
          </div>
          <div className="text-[10px] font-mono text-slate-500">
            Humidity {env.humidityPct}%
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-500">
            <CloudRain className="w-3.5 h-3.5 text-sky-600" />
            <span>Rainfall</span>
          </div>
          <div className="mt-1 text-lg font-mono font-semibold tabular-nums text-slate-900">
            {env.rainfallMmHr} mm/hr
          </div>
          <div className="text-[10px] font-mono text-slate-500">
            Soil Moisture {env.soilMoisturePct}%
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-500">
            <Sprout className="w-3.5 h-3.5 text-emerald-700" />
            <span>Soil pH</span>
          </div>
          <div className="mt-1 text-lg font-mono font-semibold tabular-nums text-slate-900">
            {env.soilPh.toFixed(1)} pH
          </div>
          <div className="text-[10px] font-mono text-slate-500 truncate">
            {env.region.soilType}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-500">
            <Mountain className="w-3.5 h-3.5 text-slate-600" />
            <span>Elevation</span>
          </div>
          <div className="mt-1 text-lg font-mono font-semibold tabular-nums text-slate-900">
            {env.elevationM} m
          </div>
          <div className="text-[10px] font-mono text-slate-500">
            Grade Slope {env.slopeDeg}°
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-500">
            <BatteryCharging className="w-3.5 h-3.5 text-emerald-700" />
            <span>Battery Eff.</span>
          </div>
          <div className="mt-1 text-lg font-mono font-semibold tabular-nums text-slate-900">
            {Math.round(env.batteryEfficiencyFactor * 100)}%
          </div>
          <div className="text-[10px] font-mono text-slate-500">
            Sag -{env.batteryVoltageSagV.toFixed(2)}V · Solar {Math.round(env.solarYieldFactor * 100)}%
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-500">
            <Gauge className="w-3.5 h-3.5 text-cyan-700" />
            <span>Rover Traction</span>
          </div>
          <div className="mt-1 text-lg font-mono font-semibold tabular-nums text-slate-900">
            {Math.round(env.tractionMultiplier * 100)}%
          </div>
          <div className="text-[10px] font-mono text-slate-500">
            Torque Load {env.torqueDemandMultiplier.toFixed(2)}×
          </div>
        </div>
      </div>

      {/* Regional Biome Performance Comparison Chart */}
      <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-semibold text-slate-900">
            Cross-Biome Rover Traction, Battery Efficiency &amp; Crop Fit ({career.activeSeason})
          </h4>
          <span className="text-[11px] font-mono text-slate-500">
            Normalized % across all 4 agricultural locations
          </span>
        </div>
        <div className="h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#334155' }} />
              <YAxis domain={[0, 145]} tick={{ fontSize: 11, fill: '#475569' }} />
              <Tooltip
                contentStyle={{
                  fontSize: '11px',
                  borderRadius: '8px',
                  borderColor: '#CBD5E1',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              <Bar dataKey="Traction" name="Traction %" fill="#0891B2" radius={[3, 3, 0, 0]} />
              <Bar dataKey="Battery" name="Battery Eff %" fill="#16A34A" radius={[3, 3, 0, 0]} />
              <Bar dataKey="Solar" name="Solar Yield %" fill="#D97706" radius={[3, 3, 0, 0]} />
              <Bar dataKey="CropFit" name="Avg Crop Suitability %" fill="#174D36" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Crop Suitability Matrix */}
      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-semibold text-slate-900">
            Crop Suitability Matrix · {env.region.name}
          </h4>
          <span className="text-[11px] font-mono text-slate-500">
            Evaluated against {env.temperatureC}°C · {env.rainfallMmHr} mm/hr · pH {env.soilPh.toFixed(1)} · {env.elevationM} m
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-white text-[10px] uppercase tracking-wider text-slate-500">
                <th className="py-2 px-3 font-medium">Crop</th>
                <th className="py-2 px-3 font-medium">Suitability</th>
                <th className="py-2 px-3 font-medium">Temp</th>
                <th className="py-2 px-3 font-medium">Rain</th>
                <th className="py-2 px-3 font-medium">Soil pH</th>
                <th className="py-2 px-3 font-medium">Elev.</th>
                <th className="py-2 px-3 font-medium">Harvest Yield</th>
                <th className="py-2 px-3 font-medium">Agronomic Note</th>
                <th className="py-2 px-3 font-medium text-right">Simulation Plot</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {cropEvaluations.map((c) => {
                const tierColor =
                  c.tier === 'Optimal'
                    ? 'text-emerald-800'
                    : c.tier === 'Suitable'
                    ? 'text-sky-800'
                    : c.tier === 'Marginal'
                    ? 'text-amber-800'
                    : 'text-rose-800';
                return (
                  <tr key={c.cropId} className="hover:bg-slate-50/70">
                    <td className="py-2 px-3 font-semibold text-slate-900 whitespace-nowrap">
                      {c.label}
                    </td>
                    <td className="py-2 px-3 font-mono tabular-nums whitespace-nowrap">
                      <span className={`font-semibold ${tierColor}`}>
                        {c.scorePct}% ({c.tier})
                      </span>
                    </td>
                    <td className="py-2 px-3 font-mono tabular-nums text-slate-700">
                      {c.tempScorePct}%
                    </td>
                    <td className="py-2 px-3 font-mono tabular-nums text-slate-700">
                      {c.rainfallScorePct}%
                    </td>
                    <td className="py-2 px-3 font-mono tabular-nums text-slate-700">
                      {c.phScorePct}%
                    </td>
                    <td className="py-2 px-3 font-mono tabular-nums text-slate-700">
                      {c.elevationScorePct}%
                    </td>
                    <td className="py-2 px-3 font-mono tabular-nums font-semibold text-slate-900">
                      {c.yieldMultiplier.toFixed(2)}×
                    </td>
                    <td className="py-2 px-3 text-[11px] text-slate-600 max-w-[260px]">
                      {c.advisory}
                    </td>
                    <td className="py-2 px-3 text-right whitespace-nowrap">
                      {c.isFieldCrop && onSelectFieldCrop ? (
                        <button
                          type="button"
                          onClick={() => onSelectFieldCrop(c.cropId as CropFieldId)}
                          className="px-2.5 py-1 rounded border border-[#174D36]/25 bg-white hover:bg-[#EEF6F0] text-[#174D36] text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                        >
                          Plant Plot
                        </button>
                      ) : (
                        <span className="text-[10px] font-mono text-slate-400">Market Crop</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
