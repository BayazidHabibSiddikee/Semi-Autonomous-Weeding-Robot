import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BatteryCharging,
  CalendarClock,
  CheckCircle2,
  Clock,
  Pause,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sun,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { FleetDigitalTwinSnapshot } from '../game/fleetNetworkSimulator';
import {
  DailyEnergySource,
  DailyFleetScope,
  DailyRechargeScheduleState,
  DailyRechargeSlot,
  DailySlotRecurrence,
  HourlyCircadianDatum,
  SohForecastPoint,
  buildCircadianRechargeCurve,
  computeFleetBatteryHealthForecast,
  isMinuteInSlot,
  parseTimeToMinutes,
} from '../services/dailyRechargeSchedule';

interface Props {
  nodes: FleetDigitalTwinSnapshot['nodes'];
  batteryPhysics: FleetDigitalTwinSnapshot['battery_physics'];
  selectedBotId: string;
  estopActive: boolean;
  scheduleState: DailyRechargeScheduleState;
  onSelectBot: (deviceId: string) => void;
  onToggleAutoDispatch: () => void;
  onAddSlot: (slot: Omit<DailyRechargeSlot, 'id'>) => void;
  onUpdateSlotTime: (id: string, field: 'startTime' | 'endTime', value: string) => void;
  onToggleSlot: (id: string) => void;
  onRunSlotNow: (id: string) => void;
  onDeleteSlot: (id: string) => void;
  onDispatchBalancePack: (deviceId: string) => void;
  onBatteryLifecycleAction: (mode: 'recondition' | 'simulate_500_cycles') => void;
}

const SCOPE_LABELS: Record<DailyFleetScope, string> = {
  all: 'All Fleet',
  weeding: 'Weeding Rovers',
  surveillance: 'Scouts',
  pest_control: 'Pest Guards',
  water_feeder: 'Water Feeders',
  transport: 'Transport',
};

const CircadianTooltip: React.FC<{
  active?: boolean;
  payload?: Array<{ payload?: HourlyCircadianDatum }>;
}> = ({ active, payload }) => {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  return (
    <div className="rounded-lg border border-emerald-400/25 bg-[#0B1410]/95 px-3 py-2 text-[11px] text-white shadow-lg space-y-1 font-mono tabular-nums">
      <div className="font-semibold text-emerald-300 border-b border-white/10 pb-1">
        {row.label} Local Window
      </div>
      <div className="flex justify-between gap-4">
        <span className="text-amber-300">Solar Canopy Gen:</span>
        <span>{row.solarKw.toFixed(1)} kW</span>
      </div>
      <div className="flex justify-between gap-4">
        <span className="text-sky-300">Scheduled Dock Load:</span>
        <span>{row.scheduledDemandKw.toFixed(1)} kW</span>
      </div>
      {row.gridBackupKw > 0 && (
        <div className="flex justify-between gap-4">
          <span className="text-slate-300">Grid Supplement:</span>
          <span>{row.gridBackupKw.toFixed(1)} kW</span>
        </div>
      )}
      {row.activeSlotLabel && (
        <div className="text-[10px] text-emerald-200 pt-0.5 border-t border-white/10">
          Slot: {row.activeSlotLabel}
        </div>
      )}
    </div>
  );
};

const SohForecastTooltip: React.FC<{
  active?: boolean;
  payload?: Array<{ payload?: SohForecastPoint }>;
  focusBotId: string;
}> = ({ active, payload, focusBotId }) => {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  return (
    <div className="rounded-lg border border-emerald-400/25 bg-[#0B1410]/95 px-3 py-2 text-[11px] text-white shadow-lg space-y-1 font-mono tabular-nums">
      <div className="font-semibold text-emerald-300 border-b border-white/10 pb-1">
        Horizon: {row.label}
      </div>
      <div className="flex justify-between gap-4">
        <span className="text-sky-300">Solar-Balanced Target:</span>
        <span>{row.solarBalancedSohPct.toFixed(1)}%</span>
      </div>
      <div className="flex justify-between gap-4">
        <span className="text-emerald-300">Fleet Mean SoH:</span>
        <span>{row.fleetMeanSohPct.toFixed(1)}%</span>
      </div>
      <div className="flex justify-between gap-4">
        <span className="text-amber-300">{focusBotId}:</span>
        <span>{row.focusPackSohPct.toFixed(1)}%</span>
      </div>
    </div>
  );
};

export const DailyRechargeAndBatteryHealthPanel: React.FC<Props> = ({
  nodes,
  batteryPhysics,
  selectedBotId,
  estopActive,
  scheduleState,
  onSelectBot,
  onToggleAutoDispatch,
  onAddSlot,
  onUpdateSlotTime,
  onToggleSlot,
  onRunSlotNow,
  onDeleteSlot,
  onDispatchBalancePack,
  onBatteryLifecycleAction,
}) => {
  const [activeSubView, setActiveSubView] = useState<'both' | 'schedule' | 'health'>('both');
  const [horizonDays, setHorizonDays] = useState<90 | 180 | 365>(180);
  const [packFilter, setPackFilter] = useState<'all' | 'watchlist' | 'optimal'>('all');

  // New daily recharge window form state
  const [newLabel, setNewLabel] = useState<string>('Mid-Shift Solar Boost');
  const [newStart, setNewStart] = useState<string>('13:45');
  const [newEnd, setNewEnd] = useState<string>('14:45');
  const [newTargetSoc, setNewTargetSoc] = useState<number>(90);
  const [newSource, setNewSource] = useState<DailyEnergySource>('Solar Canopy');
  const [newScope, setNewScope] = useState<DailyFleetScope>('all');
  const [newRecurrence, setNewRecurrence] = useState<DailySlotRecurrence>('daily');

  const now = new Date();
  const currentHour = now.getHours();
  const currentMinuteOfDay = currentHour * 60 + now.getMinutes();

  const circadianData = useMemo(
    () => buildCircadianRechargeCurve(scheduleState.slots),
    [scheduleState.slots]
  );

  const healthForecast = useMemo(
    () => computeFleetBatteryHealthForecast(nodes, batteryPhysics, scheduleState.slots),
    [nodes, batteryPhysics, scheduleState.slots]
  );

  const focusHealthBotId = useMemo(() => {
    const selectedExists = healthForecast.robots.some((r) => r.deviceId === selectedBotId);
    return selectedExists ? selectedBotId : healthForecast.earliestRulBotId;
  }, [healthForecast.earliestRulBotId, healthForecast.robots, selectedBotId]);

  const sohCurveData = useMemo(
    () => healthForecast.buildHorizonCurve(horizonDays, focusHealthBotId),
    [healthForecast, horizonDays, focusHealthBotId]
  );

  const filteredRobots = useMemo(() => {
    if (packFilter === 'watchlist') {
      return healthForecast.robots.filter((r) => r.healthStatus !== 'Optimal');
    }
    if (packFilter === 'optimal') {
      return healthForecast.robots.filter((r) => r.healthStatus === 'Optimal');
    }
    return healthForecast.robots;
  }, [healthForecast.robots, packFilter]);

  // Determine active or next upcoming daily recharge slot
  const nextSlotStatus = useMemo(() => {
    const armed = scheduleState.slots.filter((s) => s.enabled);
    if (armed.length === 0) return { active: null, next: null, etaMin: 0 };

    const active = armed.find((s) => isMinuteInSlot(currentMinuteOfDay, s)) ?? null;
    let bestNext: DailyRechargeSlot | null = null;
    let bestDelta = Infinity;
    for (const slot of armed) {
      const startMin = parseTimeToMinutes(slot.startTime);
      let delta = startMin - currentMinuteOfDay;
      if (delta <= 0) delta += 1440;
      if (delta < bestDelta) {
        bestDelta = delta;
        bestNext = slot;
      }
    }
    return { active, next: bestNext, etaMin: bestDelta === Infinity ? 0 : bestDelta };
  }, [currentMinuteOfDay, scheduleState.slots]);

  const solarCoveredPct = useMemo(() => {
    const totalLoad = circadianData.reduce((s, d) => s + d.scheduledDemandKw, 0);
    if (totalLoad <= 0) return 100;
    const solarSupplied = circadianData.reduce(
      (s, d) => s + Math.min(d.scheduledDemandKw, d.solarKw),
      0
    );
    return Math.round((solarSupplied / totalLoad) * 100);
  }, [circadianData]);

  const handleCreateSlot = (e: React.FormEvent) => {
    e.preventDefault();
    const label = newLabel.trim() || 'Scheduled Fleet Recharge';
    onAddSlot({
      label,
      startTime: newStart,
      endTime: newEnd,
      targetSocPct: newTargetSoc,
      maxDockKw: newSource === 'Solar Canopy' ? 8.4 : newSource === 'Hybrid' ? 6.4 : 5.4,
      energySource: newSource,
      scope: newScope,
      recurrence: newRecurrence,
      enabled: true,
    });
  };

  return (
    <section
      aria-label="Automated Daily Recharge Schedule and Predictive Battery Health Monitor"
      className="bg-white border border-[#174D36]/12 rounded-lg p-5 space-y-5 shadow-xs"
    >
      {/* Top Panel Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#174D36]/10 pb-3.5">
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <BatteryCharging className="w-4 h-4 text-[#174D36] shrink-0" />
            <h2 className="text-base font-semibold text-[#17211D]">
              Automated Daily Recharge Schedule &amp; Predictive Battery Health Monitor
            </h2>
          </div>
          <p className="text-xs text-[#526457] font-mono tabular-nums">
            {nextSlotStatus.active
              ? `ACTIVE WINDOW: ${nextSlotStatus.active.label} (${nextSlotStatus.active.startTime}–${nextSlotStatus.active.endTime})`
              : nextSlotStatus.next
              ? `Next Window: ${nextSlotStatus.next.startTime} ${nextSlotStatus.next.label} (in ${Math.floor(
                  nextSlotStatus.etaMin / 60
                )}h ${nextSlotStatus.etaMin % 60}m)`
              : 'No daily recharge windows armed'}
            {' · '}Solar Share {solarCoveredPct}% · Mean SoH {healthForecast.meanSohPct}%
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-1 bg-[#F5F2E8] p-1 rounded-md text-xs">
            {(
              [
                { id: 'both', label: 'Combined View' },
                { id: 'schedule', label: 'Daily Schedule' },
                { id: 'health', label: 'Battery Health' },
              ] as const
            ).map((viewOpt) => (
              <button
                key={viewOpt.id}
                type="button"
                onClick={() => setActiveSubView(viewOpt.id)}
                className={`px-2.5 py-1 rounded font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  activeSubView === viewOpt.id
                    ? 'bg-white text-[#17211D] shadow-xs font-semibold'
                    : 'text-[#526457] hover:text-[#17211D]'
                }`}
              >
                {viewOpt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onToggleAutoDispatch}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold border inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              scheduleState.autoDispatchEnabled
                ? 'bg-[#174D36] border-[#174D36] text-white hover:bg-[#1E6044]'
                : 'bg-[#F5F2E8] border-[#174D36]/15 text-[#526457] hover:text-[#17211D]'
            }`}
          >
            {scheduleState.autoDispatchEnabled ? (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <Pause className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>
              Daily Auto-Dispatch: {scheduleState.autoDispatchEnabled ? 'ON' : 'PAUSED'}
            </span>
          </button>
        </div>
      </div>

      {/* SECTION 1: AUTOMATED 24-HOUR DAILY RECHARGE SCHEDULE */}
      {(activeSubView === 'both' || activeSubView === 'schedule') && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Left 5 cols: 24-Hour Solar Generation vs Scheduled Dock Load Curve */}
            <div className="lg:col-span-5 flex flex-col justify-between gap-3 rounded-md border border-[#174D36]/12 bg-[#FBF9F4] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#17211D]">
                  <Sun className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>24-Hour Solar Yield vs. Dock Schedule (kW)</span>
                </div>
                <span className="font-mono text-[11px] font-semibold text-[#174D36] tabular-nums">
                  {solarCoveredPct}% PV covered
                </span>
              </div>

              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={circadianData}
                    margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(23,77,54,0.12)" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 10, fill: '#526457', fontFamily: 'IBM Plex Mono, monospace' }}
                      tickLine={false}
                      axisLine={{ stroke: 'rgba(23,77,54,0.18)' }}
                      interval={3}
                    />
                    <YAxis
                      tick={{ fontSize: 10, fill: '#526457', fontFamily: 'IBM Plex Mono, monospace' }}
                      tickLine={false}
                      axisLine={false}
                      unit="kW"
                    />
                    <Tooltip content={<CircadianTooltip />} />
                    <ReferenceLine
                      x={`${String(currentHour).padStart(2, '0')}:00`}
                      stroke="#174D36"
                      strokeDasharray="3 3"
                      strokeWidth={1.5}
                      label={{
                        value: 'NOW',
                        position: 'top',
                        fill: '#174D36',
                        fontSize: 9,
                        fontFamily: 'IBM Plex Mono, monospace',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="solarKw"
                      name="Solar Canopy (kW)"
                      stroke="#D97706"
                      strokeWidth={2}
                      fill="#F59E0B"
                      fillOpacity={0.18}
                      isAnimationActive={false}
                    />
                    <Bar
                      dataKey="scheduledDemandKw"
                      name="Scheduled Dock Load (kW)"
                      fill="#0284C7"
                      fillOpacity={0.78}
                      radius={[2, 2, 0, 0]}
                      barSize={10}
                      isAnimationActive={false}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#526457] pt-1 border-t border-[#174D36]/10 tabular-nums">
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block w-2.5 h-2 rounded-xs bg-amber-500" />
                  Solar PV Canopy (10.8 kW peak)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block w-2.5 h-2 rounded-xs bg-sky-600" />
                  Armed Recharge Slots
                </span>
              </div>
            </div>

            {/* Right 7 cols: Daily Recharge Slot Rules + Add Form */}
            <div className="lg:col-span-7 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#17211D]">
                  <CalendarClock className="w-3.5 h-3.5 text-[#174D36]" />
                  <span>Daily Automated Recharge Timetable</span>
                </div>
                <span className="text-[11px] font-mono text-[#526457] tabular-nums">
                  {scheduleState.slots.filter((s) => s.enabled).length} of {scheduleState.slots.length} windows armed
                </span>
              </div>

              <form
                onSubmit={handleCreateSlot}
                className="grid grid-cols-2 sm:grid-cols-6 gap-2 bg-[#F7F8F2] border border-[#174D36]/12 rounded-md p-2.5 text-xs"
              >
                <input
                  aria-label="Daily recharge window label"
                  type="text"
                  value={newLabel}
                  onChange={(e) => setNewLabel(e.target.value)}
                  placeholder="Slot label"
                  maxLength={42}
                  className="col-span-2 px-2 py-1.5 rounded border border-[#174D36]/15 bg-white text-xs text-[#17211D]"
                />
                <input
                  aria-label="Slot start time"
                  type="time"
                  value={newStart}
                  onChange={(e) => setNewStart(e.target.value)}
                  required
                  className="px-2 py-1.5 rounded border border-[#174D36]/15 bg-white font-mono tabular-nums text-xs text-[#17211D]"
                />
                <input
                  aria-label="Slot end time"
                  type="time"
                  value={newEnd}
                  onChange={(e) => setNewEnd(e.target.value)}
                  required
                  className="px-2 py-1.5 rounded border border-[#174D36]/15 bg-white font-mono tabular-nums text-xs text-[#17211D]"
                />
                <select
                  aria-label="Slot energy source"
                  value={newSource}
                  onChange={(e) => setNewSource(e.target.value as DailyEnergySource)}
                  className="px-2 py-1.5 rounded border border-[#174D36]/15 bg-white text-xs text-[#17211D] cursor-pointer"
                >
                  <option value="Solar Canopy">Solar Canopy</option>
                  <option value="Off-Peak Grid">Off-Peak Grid</option>
                  <option value="Hybrid">Hybrid</option>
                </select>
                <div className="flex items-center gap-1">
                  <select
                    aria-label="Slot fleet scope"
                    value={newScope}
                    onChange={(e) => setNewScope(e.target.value as DailyFleetScope)}
                    className="flex-1 min-w-0 px-1.5 py-1.5 rounded border border-[#174D36]/15 bg-white text-xs text-[#17211D] cursor-pointer"
                  >
                    <option value="all">All</option>
                    <option value="weeding">Weeding</option>
                    <option value="surveillance">Scouts</option>
                    <option value="pest_control">Pest</option>
                    <option value="transport">Cargo</option>
                  </select>
                  <button
                    type="submit"
                    title="Add daily recharge slot"
                    className="px-2.5 py-1.5 rounded bg-[#174D36] hover:bg-[#1E6044] text-white font-semibold inline-flex items-center cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="col-span-2 sm:col-span-6 flex flex-wrap items-center justify-between gap-3 pt-1 text-[11px] font-mono text-[#526457]">
                  <label className="flex items-center gap-2 tabular-nums">
                    <span>Target SoC:</span>
                    <input
                      type="range"
                      min={75}
                      max={100}
                      step={1}
                      value={newTargetSoc}
                      onChange={(e) => setNewTargetSoc(Number(e.target.value))}
                      className="w-24 accent-[#174D36] cursor-pointer"
                    />
                    <strong className="text-[#17211D]">{newTargetSoc}%</strong>
                  </label>
                  <div className="flex items-center gap-1.5">
                    <span>Recurrence:</span>
                    {(['daily', 'weekdays', 'weekends'] as const).map((rec) => (
                      <button
                        key={rec}
                        type="button"
                        onClick={() => setNewRecurrence(rec)}
                        className={`px-2 py-0.5 rounded border capitalize cursor-pointer ${
                          newRecurrence === rec
                            ? 'bg-[#174D36] border-[#174D36] text-white font-semibold'
                            : 'bg-white border-[#174D36]/15 text-[#526457]'
                        }`}
                      >
                        {rec}
                      </button>
                    ))}
                  </div>
                </div>
              </form>

              <div className="border-y border-[#174D36]/10 divide-y divide-[#174D36]/10 max-h-60 overflow-y-auto text-xs">
                {scheduleState.slots.map((slot) => {
                  const isLiveNow = slot.enabled && isMinuteInSlot(currentMinuteOfDay, slot);
                  return (
                    <div
                      key={slot.id}
                      className={`py-2 px-1.5 flex flex-wrap items-center justify-between gap-2 transition-colors ${
                        isLiveNow ? 'bg-emerald-50/70' : 'hover:bg-[#F9F7F0]'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="flex items-center gap-1 shrink-0 font-mono tabular-nums text-[11px]">
                          <input
                            aria-label={`Start time for ${slot.label}`}
                            type="time"
                            value={slot.startTime}
                            onChange={(e) => {
                              if (e.target.value) onUpdateSlotTime(slot.id, 'startTime', e.target.value);
                            }}
                            className="px-1.5 py-1 rounded border border-[#174D36]/15 bg-white font-semibold text-[#17211D]"
                          />
                          <span className="text-[#526457]">–</span>
                          <input
                            aria-label={`End time for ${slot.label}`}
                            type="time"
                            value={slot.endTime}
                            onChange={(e) => {
                              if (e.target.value) onUpdateSlotTime(slot.id, 'endTime', e.target.value);
                            }}
                            className="px-1.5 py-1 rounded border border-[#174D36]/15 bg-white font-semibold text-[#17211D]"
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold text-[#17211D] truncate">{slot.label}</div>
                          <div className="text-[11px] font-mono text-[#526457] tabular-nums truncate">
                            {slot.energySource} · Target {slot.targetSocPct}% · {SCOPE_LABELS[slot.scope]} · {slot.recurrence}
                            {slot.lastRunTime ? ` · Last run ${slot.lastRunTime}` : ''}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`font-mono text-[10.5px] font-semibold mr-1 ${
                            isLiveNow
                              ? 'text-emerald-700'
                              : slot.enabled
                              ? 'text-[#174D36]'
                              : 'text-slate-400'
                          }`}
                        >
                          {isLiveNow ? '● ACTIVE' : slot.enabled ? 'ARMED' : 'PAUSED'}
                        </span>
                        <button
                          type="button"
                          onClick={() => onToggleSlot(slot.id)}
                          title={slot.enabled ? 'Pause slot' : 'Arm slot'}
                          className="p-1.5 rounded bg-[#F5F2E8] hover:bg-[#EAE5D5] text-[#17211D] cursor-pointer"
                        >
                          {slot.enabled ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => onRunSlotNow(slot.id)}
                          disabled={estopActive}
                          className="px-2 py-1 rounded text-[11px] font-semibold bg-[#174D36]/10 hover:bg-[#174D36] hover:text-white text-[#174D36] disabled:opacity-40 cursor-pointer whitespace-nowrap"
                        >
                          Run Now
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSlot(slot.id)}
                          aria-label={`Delete ${slot.label}`}
                          className="p-1 rounded text-[#526457] hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: PREDICTIVE BATTERY HEALTH & RUL MONITOR */}
      {(activeSubView === 'both' || activeSubView === 'health') && (
        <div
          className={
            activeSubView === 'both' ? 'pt-5 border-t border-[#174D36]/12 space-y-4' : 'space-y-4'
          }
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-[#174D36] shrink-0" />
                <h3 className="text-sm font-semibold text-[#17211D]">
                  Predictive LiFePO4 Pack Health &amp; Remaining Useful Life (RUL) Monitor
                </h3>
              </div>
              <p className="text-xs text-[#526457] tabular-nums">
                {healthForecast.recommendedFleetAction}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onBatteryLifecycleAction('simulate_500_cycles')}
                className="px-2.5 py-1.5 rounded-md border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                Simulate +500 Cycles
              </button>
              <button
                type="button"
                onClick={() => onBatteryLifecycleAction('recondition')}
                className="px-2.5 py-1.5 rounded-md border border-[#174D36]/20 bg-white hover:bg-[#F5F2E8] text-[#174D36] text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Recondition Packs</span>
              </button>
            </div>
          </div>

          {/* 4-Column Predictive Health KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-md border border-[#174D36]/12 bg-[#FBF9F4] p-3">
              <div className="text-[11px] font-mono text-[#526457]">Fleet Mean Pack SoH</div>
              <div className="mt-1 flex items-baseline gap-1.5 font-mono tabular-nums">
                <span
                  className={`text-xl font-bold ${
                    healthForecast.meanSohPct < 82
                      ? 'text-rose-700'
                      : healthForecast.meanSohPct < 90
                      ? 'text-amber-700'
                      : 'text-[#174D36]'
                  }`}
                >
                  {healthForecast.meanSohPct.toFixed(1)}%
                </span>
                <span className="text-xs text-[#526457]">
                  min {healthForecast.minSohPct.toFixed(1)}% ({healthForecast.minSohBotId})
                </span>
              </div>
            </div>

            <div className="rounded-md border border-[#174D36]/12 bg-[#FBF9F4] p-3">
              <div className="text-[11px] font-mono text-[#526457]">
                Earliest Pack RUL (&gt;80% EoL)
              </div>
              <div className="mt-1 flex items-baseline gap-1.5 font-mono tabular-nums">
                <span
                  className={`text-xl font-bold ${
                    healthForecast.earliestRulDays < 45
                      ? 'text-rose-700'
                      : healthForecast.earliestRulDays < 140
                      ? 'text-amber-700'
                      : 'text-[#17211D]'
                  }`}
                >
                  {healthForecast.earliestRulDays}d
                </span>
                <span className="text-xs text-[#526457]">
                  on {healthForecast.earliestRulBotId}
                </span>
              </div>
            </div>

            <div className="rounded-md border border-[#174D36]/12 bg-[#FBF9F4] p-3">
              <div className="text-[11px] font-mono text-[#526457]">Mean Internal ESR</div>
              <div className="mt-1 flex items-baseline gap-1.5 font-mono tabular-nums">
                <span
                  className={`text-xl font-bold ${
                    healthForecast.meanEsrMohm >= 120
                      ? 'text-rose-700'
                      : healthForecast.meanEsrMohm >= 90
                      ? 'text-amber-700'
                      : 'text-[#17211D]'
                  }`}
                >
                  {healthForecast.meanEsrMohm} mΩ
                </span>
                <span className="text-xs text-[#526457]">
                  {healthForecast.elevatedEsrCount} elevated sag risk
                </span>
              </div>
            </div>

            <div className="rounded-md border border-[#174D36]/12 bg-[#FBF9F4] p-3">
              <div className="text-[11px] font-mono text-[#526457]">
                Solar Schedule Life Gain
              </div>
              <div className="mt-1 flex items-baseline gap-1.5 font-mono tabular-nums">
                <span className="text-xl font-bold text-sky-700">
                  +{healthForecast.solarExtensionDays}d
                </span>
                <span className="text-xs text-[#526457]">
                  {healthForecast.optimalCount} optimal · {healthForecast.agingWatchCount + healthForecast.serviceSoonCount} watch
                </span>
              </div>
            </div>
          </div>

          {/* 2-Column Split: Predictive SoH Curve (left) & Per-Pack Diagnostic Table (right) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Left 6 cols: Multi-Horizon Predictive SoH Decay Chart */}
            <div className="lg:col-span-6 rounded-md border border-[#174D36]/12 bg-[#FBF9F4] p-3.5 flex flex-col justify-between gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-[#17211D]">
                  Predicted Capacity Decay Trajectory ({focusHealthBotId} vs. Fleet)
                </div>
                <div className="flex items-center gap-1 bg-white border border-[#174D36]/12 p-0.5 rounded text-[11px] font-mono">
                  {([90, 180, 365] as const).map((days) => (
                    <button
                      key={days}
                      type="button"
                      onClick={() => setHorizonDays(days)}
                      className={`px-2 py-0.5 rounded cursor-pointer transition-colors ${
                        horizonDays === days
                          ? 'bg-[#174D36] text-white font-semibold'
                          : 'text-[#526457] hover:text-[#17211D]'
                      }`}
                    >
                      {days}d
                    </button>
                  ))}
                </div>
              </div>

              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={sohCurveData}
                    margin={{ top: 10, right: 12, left: -14, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(23,77,54,0.12)" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 10, fill: '#526457', fontFamily: 'IBM Plex Mono, monospace' }}
                      tickLine={false}
                      axisLine={{ stroke: 'rgba(23,77,54,0.18)' }}
                    />
                    <YAxis
                      domain={[72, 100]}
                      tick={{ fontSize: 10, fill: '#526457', fontFamily: 'IBM Plex Mono, monospace' }}
                      tickLine={false}
                      axisLine={false}
                      unit="%"
                    />
                    <Tooltip content={<SohForecastTooltip focusBotId={focusHealthBotId} />} />
                    <ReferenceLine
                      y={80}
                      stroke="#DC2626"
                      strokeDasharray="4 3"
                      strokeWidth={1.5}
                      label={{
                        value: '80% EoL Replacement',
                        position: 'insideBottomRight',
                        fill: '#DC2626',
                        fontSize: 9.5,
                        fontFamily: 'IBM Plex Mono, monospace',
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="solarBalancedSohPct"
                      name="Solar-Scheduled Optimal"
                      stroke="#0284C7"
                      strokeWidth={2}
                      strokeDasharray="4 3"
                      dot={false}
                      isAnimationActive={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="fleetMeanSohPct"
                      name="Fleet Mean SoH"
                      stroke="#174D36"
                      strokeWidth={2.2}
                      dot={false}
                      isAnimationActive={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="focusPackSohPct"
                      name={`${focusHealthBotId} SoH`}
                      stroke="#D97706"
                      strokeWidth={2}
                      dot={{ r: 2.5 }}
                      isAnimationActive={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#526457] pt-1 border-t border-[#174D36]/10">
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block w-3 h-0.5 bg-[#174D36]" />
                  Fleet Mean
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block w-3 h-0.5 bg-amber-600" />
                  {focusHealthBotId}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block w-3 h-0.5 border-t-2 border-dashed border-sky-600" />
                  Solar-Balanced Curve
                </span>
              </div>
            </div>

            {/* Right 6 cols: Per-Pack RUL & Diagnostic Ledger */}
            <div className="lg:col-span-6 flex flex-col gap-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#17211D]">
                  Per-Pack Predictive Health Diagnostics (Sorted Earliest RUL)
                </span>
                <div className="flex items-center gap-1 bg-[#F5F2E8] p-0.5 rounded text-[11px]">
                  {(
                    [
                      { id: 'all', label: `All (${healthForecast.robots.length})` },
                      {
                        id: 'watchlist',
                        label: `Watch (${healthForecast.agingWatchCount + healthForecast.serviceSoonCount})`,
                      },
                      { id: 'optimal', label: `Optimal (${healthForecast.optimalCount})` },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setPackFilter(f.id)}
                      className={`px-2 py-0.5 rounded font-medium cursor-pointer whitespace-nowrap ${
                        packFilter === f.id
                          ? 'bg-white text-[#17211D] shadow-xs font-semibold'
                          : 'text-[#526457] hover:text-[#17211D]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="border-y border-[#174D36]/10 max-h-64 overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-white border-b border-[#174D36]/10 text-[10.5px] text-[#526457]">
                    <tr>
                      <th className="py-2 pr-2 font-semibold">Rover</th>
                      <th className="py-2 px-1.5 font-semibold text-right">SoH</th>
                      <th className="py-2 px-1.5 font-semibold text-right">ESR</th>
                      <th className="py-2 px-1.5 font-semibold text-right">Cycles</th>
                      <th className="py-2 px-1.5 font-semibold text-right">Est. RUL</th>
                      <th className="py-2 px-1.5 font-semibold">Status</th>
                      <th className="py-2 pl-1.5 text-right font-semibold">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#174D36]/8 font-mono tabular-nums">
                    {filteredRobots.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center font-sans text-xs text-[#526457]">
                          No packs match the selected filter.
                        </td>
                      </tr>
                    ) : (
                      filteredRobots.map((pack) => {
                        const isSelected = pack.deviceId === focusHealthBotId;
                        return (
                          <tr
                            key={pack.deviceId}
                            onClick={() => onSelectBot(pack.deviceId)}
                            className={`cursor-pointer transition-colors ${
                              isSelected ? 'bg-[#EFECE2]' : 'hover:bg-[#F9F7F0]'
                            }`}
                          >
                            <td className="py-1.5 pr-2 whitespace-nowrap">
                              <div className="font-semibold text-[#17211D]">{pack.deviceId}</div>
                              <div className="font-sans text-[10px] text-[#526457]">
                                {pack.effectiveWh} Wh · {pack.voltageV.toFixed(1)}V
                              </div>
                            </td>
                            <td
                              className={`py-1.5 px-1.5 text-right font-semibold whitespace-nowrap ${
                                pack.sohPct < 82
                                  ? 'text-rose-700'
                                  : pack.sohPct < 90
                                  ? 'text-amber-700'
                                  : 'text-[#174D36]'
                              }`}
                            >
                              {pack.sohPct.toFixed(1)}%
                            </td>
                            <td
                              className={`py-1.5 px-1.5 text-right whitespace-nowrap ${
                                pack.esrMohm >= 120
                                  ? 'text-rose-700 font-semibold'
                                  : pack.esrMohm >= 90
                                  ? 'text-amber-700'
                                  : 'text-[#526457]'
                              }`}
                            >
                              {pack.esrMohm}mΩ
                            </td>
                            <td className="py-1.5 px-1.5 text-right text-[#526457] whitespace-nowrap">
                              {pack.cycles}
                            </td>
                            <td
                              className={`py-1.5 px-1.5 text-right font-semibold whitespace-nowrap ${
                                pack.predictedRulDays < 45
                                  ? 'text-rose-700'
                                  : pack.predictedRulDays < 140
                                  ? 'text-amber-700'
                                  : 'text-[#17211D]'
                              }`}
                            >
                              {pack.predictedRulDays}d
                            </td>
                            <td className="py-1.5 px-1.5 font-sans text-[11px] whitespace-nowrap">
                              {pack.healthStatus === 'Service Soon' ? (
                                <span className="inline-flex items-center gap-1 font-semibold text-rose-700">
                                  <AlertTriangle className="w-3 h-3 shrink-0" />
                                  Service Soon
                                </span>
                              ) : pack.healthStatus === 'Aging Watch' ? (
                                <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                                  <Clock className="w-3 h-3 shrink-0" />
                                  Aging Watch
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                                  <ShieldCheck className="w-3 h-3 shrink-0" />
                                  Optimal
                                </span>
                              )}
                            </td>
                            <td
                              className="py-1.5 pl-1.5 text-right whitespace-nowrap"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                disabled={estopActive}
                                onClick={() => onDispatchBalancePack(pack.deviceId)}
                                title={pack.recommendedAction}
                                className="px-2 py-1 rounded text-[11px] font-sans font-medium bg-[#174D36]/10 hover:bg-[#174D36] hover:text-white text-[#174D36] disabled:opacity-40 cursor-pointer inline-flex items-center gap-1"
                              >
                                <Zap className="w-3 h-3" />
                                <span>Balance</span>
                              </button>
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
      )}
    </section>
  );
};
