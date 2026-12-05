import React, { useState } from 'react';
import {
  ArrowRight,
  Compass,
  Navigation,
  Package,
  RefreshCw,
  Route,
  Send,
  Truck,
  Waves,
  Zap,
} from 'lucide-react';
import {
  LogisticsManagerSnapshot,
  LogisticsOptimizationStrategy,
} from '../game/logisticsManager';
import { AQUACULTURE_PONDS, FishPondSpec } from '../game/worldLayout';

interface LogisticsManagerPanelProps {
  logistics: LogisticsManagerSnapshot;
  estopActive?: boolean;
  onToggleEnabled: (enabled: boolean) => void;
  onChangeStrategy: (strategy: LogisticsOptimizationStrategy) => void;
  onToggleRoverStops: (enabled: boolean) => void;
  onToggleMultiPondChaining: (enabled: boolean) => void;
  onReoptimize: () => void;
  onDispatchRoute: (
    transportBotId: string,
    pondId: FishPondSpec['id'],
    viaRoverId?: string | null
  ) => void;
}

const STRATEGY_OPTIONS: Array<{
  id: LogisticsOptimizationStrategy;
  label: string;
  desc: string;
}> = [
  {
    id: 'balanced',
    label: 'Balanced VRP',
    desc: 'Jointly weights pond urgency, field rover detour & fleet spacing',
  },
  {
    id: 'pond_urgency',
    label: 'Pond Urgency',
    desc: 'Prioritizes critically depleted aquatic feeding hoppers first',
  },
  {
    id: 'shortest_tour',
    label: 'Shortest 2-Opt',
    desc: 'Minimizes A* tour distance & kWh per kg hauled',
  },
];

export const LogisticsManagerPanel: React.FC<LogisticsManagerPanelProps> = ({
  logistics,
  estopActive = false,
  onToggleEnabled,
  onChangeStrategy,
  onToggleRoverStops,
  onToggleMultiPondChaining,
  onReoptimize,
  onDispatchRoute,
}) => {
  const [selectedViaRover, setSelectedViaRover] = useState<Record<string, string>>({});
  const [selectedPond, setSelectedPond] = useState<Record<string, FishPondSpec['id']>>({});

  return (
    <section className="bg-white/95 backdrop-blur-md rounded-xl border border-amber-200/90 shadow-lg p-5 flex flex-col gap-4 text-slate-800">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-100 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-amber-100 flex items-center justify-center text-amber-800 shadow-inner">
            <Route className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900 tracking-tight flex items-center gap-2">
              Logistics Manager · Feed Route Optimizer
              <span
                className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-semibold ${
                  logistics.enabled
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-slate-200 text-slate-700'
                }`}
              >
                {logistics.enabled ? 'VRP ACTIVE' : 'DIRECT SHUTTLE'}
              </span>
            </h3>
            <p className="text-xs text-slate-500 font-mono">
              Optimizes cargo transport A* paths linking Silo, Field Rovers &amp; Aquatic Feeding Stations
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={estopActive}
            onClick={() => onToggleEnabled(!logistics.enabled)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors disabled:opacity-45 ${
              logistics.enabled
                ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                : 'bg-slate-100 border border-slate-300 text-slate-700 hover:bg-slate-200'
            }`}
          >
            Optimizer: {logistics.enabled ? 'ON' : 'OFF'}
          </button>
          <button
            type="button"
            disabled={estopActive}
            onClick={onReoptimize}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-50 border border-amber-300 text-amber-900 hover:bg-amber-100 flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Re-Optimize Routes</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-lg bg-emerald-50/75 border border-emerald-200/80 px-3 py-2.5">
          <div className="text-[11px] font-medium text-emerald-800 flex items-center justify-between">
            <span>Path Distance Saved</span>
            <Zap className="w-3.5 h-3.5 text-emerald-600" />
          </div>
          <div className="text-lg font-bold font-mono tabular-nums text-emerald-950 mt-0.5">
            -{logistics.avgDistanceSavedPct}%
          </div>
          <div className="text-[10px] font-mono text-emerald-700 tabular-nums">
            vs unchained round-trips ({logistics.totalRoutesOptimized} solves)
          </div>
        </div>

        <div className="rounded-lg bg-amber-50/75 border border-amber-200/80 px-3 py-2.5">
          <div className="text-[11px] font-medium text-amber-900 flex items-center justify-between">
            <span>Active Fleet Queue</span>
            <Navigation className="w-3.5 h-3.5 text-amber-700" />
          </div>
          <div className="text-lg font-bold font-mono tabular-nums text-amber-950 mt-0.5">
            {logistics.totalActiveRouteDistM} m
          </div>
          <div className="text-[10px] font-mono text-amber-800 tabular-nums">
            {logistics.botPlans.length} cargo rovers coordinated
          </div>
        </div>

        <div className="rounded-lg bg-cyan-50/75 border border-cyan-200/80 px-3 py-2.5">
          <div className="text-[11px] font-medium text-cyan-900 flex items-center justify-between">
            <span>Field -&gt; Pond Handoff</span>
            <Compass className="w-3.5 h-3.5 text-cyan-700" />
          </div>
          <div className="text-lg font-bold font-mono tabular-nums text-cyan-950 mt-0.5">
            {logistics.totalFieldToPondKg} kg
          </div>
          <div className="text-[10px] font-mono text-cyan-800 tabular-nums">
            {logistics.activeRoverHandoffs} field rover exchanges
          </div>
        </div>

        <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2.5">
          <div className="text-[11px] font-medium text-slate-700 flex items-center justify-between">
            <span>Silo &amp; Pond Supply</span>
            <Package className="w-3.5 h-3.5 text-slate-600" />
          </div>
          <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-0.5">
            {logistics.siloReserveKg} kg
          </div>
          <div className="text-[10px] font-mono text-slate-600 tabular-nums">
            {logistics.totalPondDeliveredKg} kg hauled to ponds
          </div>
        </div>
      </div>

      {/* Strategy Selector & Toggle Constraints */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 border border-slate-200/90 p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-semibold text-slate-700 mr-1">Routing Policy:</span>
          {STRATEGY_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              disabled={estopActive}
              onClick={() => onChangeStrategy(opt.id)}
              title={opt.desc}
              className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors disabled:opacity-45 ${
                logistics.strategy === opt.id
                  ? 'bg-[#174D36] text-white font-semibold'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <label className="flex items-center gap-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={logistics.includeFieldRoverStops}
              disabled={estopActive}
              onChange={(e) => onToggleRoverStops(e.target.checked)}
              className="accent-amber-600 cursor-pointer"
            />
            <span className="font-medium text-slate-700">Field Rover Relays</span>
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={logistics.multiPondChaining}
              disabled={estopActive}
              onChange={(e) => onToggleMultiPondChaining(e.target.checked)}
              className="accent-cyan-600 cursor-pointer"
            />
            <span className="font-medium text-slate-700">Multi-Pond Chaining</span>
          </label>
        </div>
      </div>

      {/* Transport Bot Active Multi-Stop Route Chains */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        {logistics.botPlans.map((plan) => {
          const viaValue =
            selectedViaRover[plan.transportBotId] ?? plan.assignedRoverId ?? 'direct';
          const pondValue = selectedPond[plan.transportBotId] ?? plan.assignedPondId;
          const cargoPct = Math.min(
            100,
            Math.round((plan.cargoFeedKg / Math.max(1, plan.maxCargoFeedKg)) * 100)
          );

          return (
            <div
              key={plan.transportBotId}
              className="rounded-lg border border-amber-200/80 bg-[#FFFCF5] p-3 flex flex-col justify-between gap-2.5"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Truck className="w-4 h-4 text-amber-700" />
                    <span className="text-xs font-mono font-bold text-slate-900 uppercase">
                      {plan.transportBotId}
                    </span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-semibold">
                      {plan.currentPhase}
                    </span>
                  </div>
                  <span className="text-[10px] font-mono font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                    -{plan.distanceSavedPct}% ({plan.totalRouteDistM}m)
                  </span>
                </div>

                {/* Cargo Payload Meter */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-mono text-slate-600 tabular-nums">
                    <span>Feed Load</span>
                    <span className="font-semibold text-slate-900">
                      {plan.cargoFeedKg} / {plan.maxCargoFeedKg} kg · ETA {plan.estimatedCycleEtaS}s
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-amber-100 overflow-hidden">
                    <div
                      className="h-full bg-amber-500 transition-all"
                      style={{ width: `${cargoPct}%` }}
                    />
                  </div>
                </div>

                {/* Ordered Waypoint Chain */}
                <div className="flex flex-wrap items-center gap-1 pt-0.5">
                  {plan.stops.map((stop, sIdx) => {
                    const isCurrent = sIdx === plan.activeStopIdx;
                    const badgeStyle =
                      stop.kind === 'field_rover'
                        ? isCurrent
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : 'bg-emerald-50 text-emerald-900 border-emerald-200'
                        : stop.kind === 'aquatic_station'
                        ? isCurrent
                          ? 'bg-cyan-700 text-white border-cyan-700'
                          : 'bg-cyan-50 text-cyan-900 border-cyan-200'
                        : isCurrent
                        ? 'bg-amber-700 text-white border-amber-700'
                        : 'bg-amber-50 text-amber-900 border-amber-200';
                    return (
                      <React.Fragment key={stop.stopId}>
                        {sIdx > 0 && <ArrowRight className="w-3 h-3 text-slate-400 shrink-0" />}
                        <span
                          className={`text-[10px] font-mono px-1.5 py-0.5 rounded border font-semibold ${badgeStyle}`}
                          title={`${stop.label} (${stop.distanceFromPrevM}m, ${stop.etaSec}s)`}
                        >
                          {stop.label}
                        </span>
                      </React.Fragment>
                    );
                  })}
                </div>
              </div>

              {/* Manual Priority Override Dispatch */}
              <div className="pt-2 border-t border-amber-200/60 flex items-center gap-1.5">
                <select
                  value={viaValue}
                  disabled={estopActive}
                  onChange={(e) =>
                    setSelectedViaRover((prev) => ({
                      ...prev,
                      [plan.transportBotId]: e.target.value,
                    }))
                  }
                  className="flex-1 min-w-0 bg-white border border-slate-200 rounded px-1.5 py-1 text-[10px] font-mono text-slate-800"
                  aria-label={`Field rover relay for ${plan.transportBotId}`}
                >
                  <option value="direct">Direct (No Rover)</option>
                  {logistics.roverDemands.map((rd) => (
                    <option key={rd.deviceId} value={rd.deviceId}>
                      via {rd.deviceId.replace('rover-', 'R')} ({rd.fieldLabel})
                    </option>
                  ))}
                </select>
                <select
                  value={pondValue}
                  disabled={estopActive}
                  onChange={(e) =>
                    setSelectedPond((prev) => ({
                      ...prev,
                      [plan.transportBotId]: e.target.value as FishPondSpec['id'],
                    }))
                  }
                  className="bg-white border border-slate-200 rounded px-1.5 py-1 text-[10px] font-mono text-slate-800"
                  aria-label={`Target pond for ${plan.transportBotId}`}
                >
                  {AQUACULTURE_PONDS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.shortLabel}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={estopActive}
                  onClick={() =>
                    onDispatchRoute(
                      plan.transportBotId,
                      pondValue,
                      viaValue === 'direct' ? null : viaValue
                    )
                  }
                  className="px-2 py-1 rounded bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-semibold flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-45"
                >
                  <Send className="w-2.5 h-2.5" />
                  <span>Go</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Bottom Demand Matrix: Aquatic Stations & Field Rover Relay Queue */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        <div className="rounded-lg border border-cyan-200/80 bg-cyan-50/35 p-3 space-y-2">
          <div className="flex items-center justify-between font-semibold text-cyan-950">
            <span className="flex items-center gap-1.5">
              <Waves className="w-3.5 h-3.5 text-cyan-700" />
              Aquatic Feeding Station Demand
            </span>
            <span className="text-[10px] font-mono text-cyan-700">Urgency Ranked</span>
          </div>
          <div className="space-y-1.5">
            {logistics.pondDemands.map((pd) => (
              <div
                key={pd.pondId}
                className="flex items-center justify-between gap-2 bg-white/90 border border-cyan-100 rounded px-2.5 py-1.5 font-mono text-[11px]"
              >
                <div className="min-w-0">
                  <span className="font-bold text-cyan-950">{pd.shortLabel}</span>{' '}
                  <span className="text-slate-500">({pd.assignedWaterBotId})</span>
                </div>
                <div className="flex items-center gap-2 shrink-0 tabular-nums">
                  <span className="text-slate-700">
                    {pd.hopperFeedKg}/{pd.hopperCapacityKg} kg ({pd.hopperPct}%)
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                      pd.urgencyScore >= 55
                        ? 'bg-rose-100 text-rose-800'
                        : pd.urgencyScore >= 32
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    U:{pd.urgencyScore}
                  </span>
                  {pd.inboundTransportIds.length > 0 && (
                    <span className="text-[10px] text-amber-800 font-semibold">
                      [{pd.inboundTransportIds.join(', ')}]
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-lg border border-emerald-200/80 bg-emerald-50/35 p-3 space-y-2">
          <div className="flex items-center justify-between font-semibold text-emerald-950">
            <span className="flex items-center gap-1.5">
              <Truck className="w-3.5 h-3.5 text-emerald-700" />
              Field Rover Bio-Forage &amp; Feed Relays
            </span>
            <span className="text-[10px] font-mono text-emerald-700">
              {logistics.roverDemands.filter((r) => r.claimedByTransportId).length}/
              {logistics.roverDemands.length} Linked
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {logistics.roverDemands.slice(0, 6).map((rd) => (
              <div
                key={rd.deviceId}
                className={`flex items-center justify-between gap-1.5 rounded border px-2 py-1 font-mono text-[10px] ${
                  rd.claimedByTransportId
                    ? 'bg-amber-50 border-amber-300 text-amber-950'
                    : 'bg-white/90 border-emerald-100 text-slate-700'
                }`}
              >
                <span className="font-bold truncate">
                  {rd.deviceId.replace('rover-', 'R')} [{rd.fieldLabel}]
                </span>
                <span className="shrink-0 tabular-nums">
                  {rd.claimedByTransportId
                    ? `-> ${rd.claimedByTransportId.replace('cargo-', 'CG')}`
                    : `${rd.biomassExchangeKg} kg`}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
