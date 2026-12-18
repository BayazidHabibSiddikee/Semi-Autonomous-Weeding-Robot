import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  AlertTriangle,
  BellRing,
  Check,
  ChevronDown,
  Fan,
  Flame,
  Gauge,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Thermometer,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import {
  BotCommandMode,
  BotRole,
  FleetDigitalTwinSnapshot,
  ThermalLoadHistorySample,
  ThermalLoadStatus,
  ThermalLoadThresholdConfig,
} from '../game/fleetNetworkSimulator';
import { soundEngine } from '../game/soundEngine';
import { OpticalTargetingStreamPanel } from './OpticalTargetingStreamPanel';

const CC_DIAG_AUDIO_ALERT_KEY = 'rover_cc_diag_audio_alert_v1';

interface CriticalDiagnosticAlertRecord {
  id: string;
  timeLabel: string;
  summary: string;
  kind: 'thermal' | 'load' | 'combined';
}

interface HardwareThermalLoadDiagnosticsPanelProps {
  diagnostics: FleetDigitalTwinSnapshot['thermal_load_diagnostics'];
  nodes: FleetDigitalTwinSnapshot['nodes'];
  selectedBotId: string;
  estopActive: boolean;
  onSelectBot: (deviceId: string) => void;
  onUpdateThresholds: (patch: Partial<ThermalLoadThresholdConfig>) => void;
  onToggleStressTest: () => void;
  onDispatchCommand: (target: string, mode: BotCommandMode) => void;
  onVerifyCalibrationPulse?: (deviceId: string) => void;
  onLogEvent?: (msg: string) => void;
}

type RoleFilter = 'all' | 'alerts' | BotRole;
type SortMode = 'risk_desc' | 'temp_desc' | 'load_desc' | 'unit_asc';

interface ThermalTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: ThermalLoadHistorySample }>;
  config: ThermalLoadThresholdConfig;
}

const ThermalStreamTooltip: React.FC<ThermalTooltipProps> = ({ active, payload, config }) => {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0]?.payload;
  if (!pt) return null;

  return (
    <div className="animate-recharts-tooltip rounded-lg border border-emerald-400/25 bg-[#0B1410]/95 backdrop-blur-md px-3.5 py-2.5 text-[11px] text-white shadow-xl space-y-1.5 min-w-[218px]">
      <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-1">
        <span className="inline-flex items-center gap-1.5 font-semibold text-amber-300">
          <span className={`w-1.5 h-1.5 rounded-full ${pt.isLive ? 'bg-emerald-400' : 'bg-amber-400'}`} />
          <span>{pt.isLive ? 'Live Thermal Probe' : 'Thermal Sample'}</span>
        </span>
        <span className="font-mono text-slate-300 tabular-nums">{pt.timeLabel}</span>
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-1 font-mono tabular-nums">
        <span className="text-orange-300">Peak Motor</span>
        <span className="text-right font-semibold text-orange-200">{pt.peakMotorTempC.toFixed(1)} °C</span>
        <span className="text-emerald-300">Mean Motor</span>
        <span className="text-right text-emerald-200">{pt.avgMotorTempC.toFixed(1)} °C</span>
        <span className="text-sky-300">Mean ESC / MCU</span>
        <span className="text-right text-sky-200">{pt.avgDriverTempC.toFixed(1)} °C</span>
        <span className="text-slate-400">Thresholds</span>
        <span className="text-right text-slate-200">
          {config.tempWarningC}° / {config.tempCriticalC}°C
        </span>
      </div>
    </div>
  );
};

interface LoadTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: ThermalLoadHistorySample }>;
  config: ThermalLoadThresholdConfig;
}

const MotorLoadStreamTooltip: React.FC<LoadTooltipProps> = ({ active, payload, config }) => {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0]?.payload;
  if (!pt) return null;

  return (
    <div className="animate-recharts-tooltip rounded-lg border border-emerald-400/25 bg-[#0B1410]/95 backdrop-blur-md px-3.5 py-2.5 text-[11px] text-white shadow-xl space-y-1.5 min-w-[218px]">
      <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-1">
        <span className="inline-flex items-center gap-1.5 font-semibold text-sky-300">
          <span className={`w-1.5 h-1.5 rounded-full ${pt.isLive ? 'bg-emerald-400' : 'bg-sky-400'}`} />
          <span>{pt.isLive ? 'Live Torque Bus' : 'Motor Load Sample'}</span>
        </span>
        <span className="font-mono text-slate-300 tabular-nums">{pt.timeLabel}</span>
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-1 font-mono tabular-nums">
        <span className="text-rose-300">Peak Motor Load</span>
        <span className="text-right font-semibold text-rose-200">{pt.peakMotorLoadPct.toFixed(1)}%</span>
        <span className="text-sky-300">Mean Motor Load</span>
        <span className="text-right text-sky-200">{pt.avgMotorLoadPct.toFixed(1)}%</span>
        <span className="text-slate-300">Load Alerts</span>
        <span className="text-right text-slate-200">{pt.loadAlertCount} unit(s)</span>
        <span className="text-slate-400">Thresholds</span>
        <span className="text-right text-slate-200">
          {config.loadWarningPct}% / {config.loadCriticalPct}%
        </span>
      </div>
    </div>
  );
};

function statusBadgeStyle(status: ThermalLoadStatus): {
  label: string;
  badgeClass: string;
  barClass: string;
} {
  if (status === 'critical') {
    return {
      label: 'CRITICAL',
      badgeClass: 'bg-rose-600 text-white',
      barClass: 'bg-rose-600',
    };
  }
  if (status === 'warning') {
    return {
      label: 'WARN',
      badgeClass: 'bg-amber-500 text-white',
      barClass: 'bg-amber-500',
    };
  }
  return {
    label: 'NOMINAL',
    badgeClass: 'bg-emerald-50 text-emerald-800 border border-emerald-200',
    barClass: 'bg-[#39834B]',
  };
}

function formatRoleLabel(role: BotRole): string {
  if (role === 'weeding') return 'Weeder';
  if (role === 'surveillance') return 'Scout';
  if (role === 'pest_control') return 'Guard';
  if (role === 'water_feeder') return 'Water';
  return 'Cargo';
}

export const HardwareThermalLoadDiagnosticsPanel: React.FC<HardwareThermalLoadDiagnosticsPanelProps> = ({
  diagnostics,
  nodes,
  selectedBotId,
  estopActive,
  onSelectBot,
  onUpdateThresholds,
  onToggleStressTest,
  onDispatchCommand,
  onVerifyCalibrationPulse,
  onLogEvent,
}) => {
  const [showThresholdDrawer, setShowThresholdDrawer] = useState<boolean>(false);
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [sortMode, setSortMode] = useState<SortMode>('risk_desc');
  const [audioAlertsEnabled, setAudioAlertsEnabled] = useState<boolean>(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const stored = window.localStorage.getItem(CC_DIAG_AUDIO_ALERT_KEY);
        if (stored === 'false') return false;
      }
    } catch {
      // Ignore storage read errors
    }
    return true;
  });
  const [alertFlashActive, setAlertFlashActive] = useState<boolean>(false);
  const [flashNotice, setFlashNotice] = useState<string | null>(null);
  const [acknowledgedSignature, setAcknowledgedSignature] = useState<string | null>(null);
  const [recentCriticalAlerts, setRecentCriticalAlerts] = useState<CriticalDiagnosticAlertRecord[]>([]);

  const prevCriticalKeysRef = useRef<Set<string> | null>(null);
  const flashTimerRef = useRef<number | null>(null);

  const { config, history } = diagnostics;

  const criticalBreaches = useMemo(() => {
    return nodes
      .filter((n) => n.payload.thermal_status === 'critical' || n.payload.load_status === 'critical')
      .map((n) => ({
        deviceId: n.device_id,
        role: n.role,
        tempCritical: n.payload.thermal_status === 'critical',
        loadCritical: n.payload.load_status === 'critical',
        motorTempC: n.payload.motor_temp_c,
        motorLoadPct: n.payload.motor_load_pct,
        thermalDerated: Boolean(n.payload.thermal_derated),
      }))
      .sort((a, b) => {
        const aScore =
          a.motorTempC / Math.max(1, config.tempCriticalC) +
          a.motorLoadPct / Math.max(1, config.loadCriticalPct);
        const bScore =
          b.motorTempC / Math.max(1, config.tempCriticalC) +
          b.motorLoadPct / Math.max(1, config.loadCriticalPct);
        return bScore - aScore;
      });
  }, [nodes, config.tempCriticalC, config.loadCriticalPct]);

  const currentCriticalSignature = useMemo(() => {
    if (criticalBreaches.length === 0) return '';
    return criticalBreaches
      .map((b) => `${b.deviceId}:${b.tempCritical ? 'T' : ''}${b.loadCritical ? 'L' : ''}`)
      .join('|');
  }, [criticalBreaches]);

  const totalCriticals = diagnostics.temp_critical_count + diagnostics.load_critical_count;
  const totalWarnings = diagnostics.temp_warning_count + diagnostics.load_warning_count;
  const overallStatus: ThermalLoadStatus =
    totalCriticals > 0 ? 'critical' : totalWarnings > 0 ? 'warning' : 'nominal';

  const unitsExceedingThresholds = useMemo(
    () =>
      nodes.filter(
        (n) => n.payload.thermal_status !== 'nominal' || n.payload.load_status !== 'nominal'
      ).length,
    [nodes]
  );

  const triggerVisualAlertFlash = useCallback((summary: string) => {
    setAlertFlashActive(true);
    setFlashNotice(summary);
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
    }
    flashTimerRef.current = window.setTimeout(() => {
      setAlertFlashActive(false);
      setFlashNotice(null);
      flashTimerRef.current = null;
    }, 3400);
  }, []);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
    };
  }, []);

  // Detect newly crossed critical motor load or hardware temperature thresholds
  useEffect(() => {
    const currentKeys = new Set<string>();
    const newlyTempNodes: string[] = [];
    const newlyLoadNodes: string[] = [];

    for (const breach of criticalBreaches) {
      if (breach.tempCritical) {
        const k = `${breach.deviceId}:temp`;
        currentKeys.add(k);
        if (prevCriticalKeysRef.current && !prevCriticalKeysRef.current.has(k)) {
          newlyTempNodes.push(`${breach.deviceId} (${breach.motorTempC.toFixed(1)}°C)`);
        }
      }
      if (breach.loadCritical) {
        const k = `${breach.deviceId}:load`;
        currentKeys.add(k);
        if (prevCriticalKeysRef.current && !prevCriticalKeysRef.current.has(k)) {
          newlyLoadNodes.push(`${breach.deviceId} (${breach.motorLoadPct.toFixed(0)}%)`);
        }
      }
    }

    if (prevCriticalKeysRef.current === null) {
      prevCriticalKeysRef.current = currentKeys;
      return;
    }

    prevCriticalKeysRef.current = currentKeys;

    if (currentKeys.size === 0) {
      setAcknowledgedSignature(null);
      return;
    }

    if (newlyTempNodes.length === 0 && newlyLoadNodes.length === 0) {
      return;
    }

    const kind: 'thermal' | 'load' | 'combined' =
      newlyTempNodes.length > 0 && newlyLoadNodes.length > 0
        ? 'combined'
        : newlyTempNodes.length > 0
        ? 'thermal'
        : 'load';

    const parts: string[] = [];
    if (newlyTempNodes.length > 0) {
      parts.push(`Temp ≥${config.tempCriticalC}°C: ${newlyTempNodes.slice(0, 2).join(', ')}`);
    }
    if (newlyLoadNodes.length > 0) {
      parts.push(`Load ≥${config.loadCriticalPct}%: ${newlyLoadNodes.slice(0, 2).join(', ')}`);
    }
    const summary = parts.join(' · ');

    const record: CriticalDiagnosticAlertRecord = {
      id: `diag-crit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timeLabel: new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
      summary,
      kind,
    };

    setAcknowledgedSignature(null);
    setRecentCriticalAlerts((prev) => [record, ...prev].slice(0, 4));

    if (!estopActive) {
      triggerVisualAlertFlash(summary);
      if (audioAlertsEnabled) {
        soundEngine.playDiagnosticsCriticalAlert({
          kind,
          bypassGlobalMute: true,
        });
      }
      onLogEvent?.(`[Hardware Critical Alert] ${summary}.`);
    }
  }, [
    criticalBreaches,
    config.tempCriticalC,
    config.loadCriticalPct,
    estopActive,
    audioAlertsEnabled,
    triggerVisualAlertFlash,
    onLogEvent,
  ]);

  const handleToggleAudioAlerts = () => {
    const next = !audioAlertsEnabled;
    setAudioAlertsEnabled(next);
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(CC_DIAG_AUDIO_ALERT_KEY, String(next));
      }
    } catch {
      // Ignore storage write errors
    }
    if (next) {
      soundEngine.unlock(true);
      soundEngine.playDiagnosticsCriticalAlert({
        kind: 'combined',
        test: true,
        bypassGlobalMute: true,
      });
      triggerVisualAlertFlash(
        `Audible hardware alarms armed (Temp ≥${config.tempCriticalC}°C · Load ≥${config.loadCriticalPct}%)`
      );
      onLogEvent?.(
        `[Hardware Diagnostics] Audible critical alerts ARMED (Temp ≥${config.tempCriticalC}°C, Load ≥${config.loadCriticalPct}%).`
      );
    } else {
      setAlertFlashActive(false);
      setFlashNotice(null);
      onLogEvent?.('[Hardware Diagnostics] Audible critical alerts muted.');
    }
  };

  const handleTestCriticalAlarm = () => {
    soundEngine.unlock(true);
    const kind: 'thermal' | 'load' | 'combined' =
      diagnostics.temp_critical_count > 0 && diagnostics.load_critical_count === 0
        ? 'thermal'
        : diagnostics.load_critical_count > 0 && diagnostics.temp_critical_count === 0
        ? 'load'
        : 'combined';
    const played = soundEngine.playDiagnosticsCriticalAlert({
      kind,
      test: true,
      bypassGlobalMute: true,
    });
    triggerVisualAlertFlash(
      played
        ? `Test critical alarm (${kind.toUpperCase()}): Temp ≥${config.tempCriticalC}°C · Load ≥${config.loadCriticalPct}%`
        : 'Visual critical alarm check (browser audio blocked until interaction)'
    );
    onLogEvent?.(
      `[Hardware Diagnostics] Triggered audible & visual critical alarm verification (${kind}).`
    );
  };

  const handleHoldAllCriticalUnits = () => {
    if (estopActive || criticalBreaches.length === 0) return;
    for (const unit of criticalBreaches) {
      onDispatchCommand(unit.deviceId, 'hold');
    }
  };

  const filteredNodes = useMemo(() => {
    const list = nodes.filter((n) => {
      if (roleFilter === 'alerts') {
        return n.payload.thermal_status !== 'nominal' || n.payload.load_status !== 'nominal';
      }
      if (roleFilter !== 'all' && n.role !== roleFilter) return false;
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortMode === 'risk_desc') {
        const aRisk =
          (a.payload.motor_temp_c / Math.max(1, config.tempCriticalC)) * 100 +
          (a.payload.motor_load_pct / Math.max(1, config.loadCriticalPct)) * 100;
        const bRisk =
          (b.payload.motor_temp_c / Math.max(1, config.tempCriticalC)) * 100 +
          (b.payload.motor_load_pct / Math.max(1, config.loadCriticalPct)) * 100;
        return bRisk - aRisk;
      }
      if (sortMode === 'temp_desc') {
        return b.payload.motor_temp_c - a.payload.motor_temp_c;
      }
      if (sortMode === 'load_desc') {
        return b.payload.motor_load_pct - a.payload.motor_load_pct;
      }
      return a.device_id.localeCompare(b.device_id);
    });
  }, [nodes, roleFilter, sortMode, config.tempCriticalC, config.loadCriticalPct]);

  const tempYMax = useMemo(() => {
    const highest = Math.max(
      config.tempCriticalC + 8,
      ...history.map((h) => h.peakMotorTempC)
    );
    return Math.max(85, Math.ceil(highest / 5) * 5);
  }, [config.tempCriticalC, history]);

  return (
    <section
      aria-label="Hardware Temperature and Motor Load Threshold Diagnostics"
      className={`bg-white rounded-lg p-4 space-y-4 border transition-colors ${
        overallStatus === 'critical'
          ? alertFlashActive
            ? 'border-rose-500 ring-2 ring-rose-500/35 shadow-sm'
            : 'border-rose-300 ring-1 ring-rose-400/20 shadow-xs'
          : overallStatus === 'warning'
          ? 'border-amber-300'
          : 'border-[#174D36]/12'
      }`}
    >
      {/* Header & Real-Time Controls */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3 border-b border-[#174D36]/10 pb-3">
        <div className="space-y-0.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Thermometer
              className={`w-4 h-4 shrink-0 ${
                overallStatus === 'critical'
                  ? 'text-rose-700 animate-telemetry-pulse-warn'
                  : overallStatus === 'warning'
                  ? 'text-amber-700 animate-telemetry-pulse-warn'
                  : 'text-[#174D36]'
              }`}
            />
            <h2 className="text-base font-semibold text-[#17211D]">
              Hardware Thermal &amp; Motor Load Diagnostics
            </h2>
            <span
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold tabular-nums ${
                overallStatus === 'critical'
                  ? 'bg-rose-50 border border-rose-300 text-rose-800'
                  : overallStatus === 'warning'
                  ? 'bg-amber-50 border border-amber-300 text-amber-800'
                  : 'bg-emerald-50 border border-emerald-200 text-emerald-800'
              }`}
            >
              {overallStatus !== 'nominal' && (
                <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
                  <span
                    className={`absolute inline-flex h-full w-full rounded-full animate-telemetry-ring ${
                      overallStatus === 'critical' ? 'bg-rose-500' : 'bg-amber-500'
                    }`}
                  />
                  <span
                    className={`relative inline-flex h-2 w-2 rounded-full ${
                      overallStatus === 'critical' ? 'bg-rose-600' : 'bg-amber-600'
                    }`}
                  />
                </span>
              )}
              {overallStatus === 'critical' ? (
                <>
                  <ShieldAlert className="w-3 h-3" />
                  <span>Critical Threshold ({unitsExceedingThresholds} units)</span>
                </>
              ) : overallStatus === 'warning' ? (
                <>
                  <ShieldAlert className="w-3 h-3" />
                  <span>Watch Threshold ({unitsExceedingThresholds} units)</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-3 h-3" />
                  <span>All Sensors Nominal</span>
                </>
              )}
            </span>
          </div>
          <p className="text-xs text-[#526457] tabular-nums">
            <span>Ambient {diagnostics.ambient_temp_c.toFixed(1)} °C</span>
            <span aria-hidden="true" className="mx-1.5 text-[#174D36]/30">·</span>
            <span>
              Temp Warn/Crit ≥ {config.tempWarningC}°/{config.tempCriticalC}°C
            </span>
            <span aria-hidden="true" className="mx-1.5 text-[#174D36]/30">·</span>
            <span>
              Load Warn/Crit ≥ {config.loadWarningPct}%/{config.loadCriticalPct}%
            </span>
            {diagnostics.derated_count > 0 && (
              <>
                <span aria-hidden="true" className="mx-1.5 text-[#174D36]/30">·</span>
                <span className="text-amber-700 font-semibold">
                  {diagnostics.derated_count} unit(s) thermally derated
                </span>
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            aria-pressed={config.coolingBoost}
            onClick={() => onUpdateThresholds({ coolingBoost: !config.coolingBoost })}
            className={`cc-hover-scale px-2.5 py-1.5 rounded-md text-xs font-medium border flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              config.coolingBoost
                ? 'bg-sky-700 border-sky-700 text-white'
                : 'bg-[#F5F2E8] border-[#174D36]/15 text-[#17211D] hover:bg-[#EAE5D5]'
            }`}
            title="Engage active high-flow cooling fans across all drive bridges"
          >
            <Fan className={`w-3.5 h-3.5 ${config.coolingBoost ? 'animate-spin' : 'text-[#174D36]'}`} />
            <span>{config.coolingBoost ? 'Cooling Fan: High' : 'Cooling Fan: Auto'}</span>
          </button>

          <button
            type="button"
            aria-pressed={config.autoThermalDerate}
            onClick={() => onUpdateThresholds({ autoThermalDerate: !config.autoThermalDerate })}
            className={`cc-hover-scale px-2.5 py-1.5 rounded-md text-xs font-medium border flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              config.autoThermalDerate
                ? 'bg-[#174D36] border-[#174D36] text-white'
                : 'bg-[#F5F2E8] border-[#174D36]/15 text-[#526457]'
            }`}
            title="Automatically derate torque by 28% when motor stator exceeds critical temperature"
          >
            <Zap className="w-3.5 h-3.5" />
            <span>{config.autoThermalDerate ? 'Auto-Derate: ON' : 'Auto-Derate: OFF'}</span>
          </button>

          <button
            type="button"
            aria-pressed={diagnostics.stress_test_active}
            disabled={estopActive}
            onClick={() => {
              if (audioAlertsEnabled) {
                soundEngine.unlock(true);
              }
              onToggleStressTest();
            }}
            className={`cc-hover-scale px-2.5 py-1.5 rounded-md text-xs font-semibold border flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-45 ${
              diagnostics.stress_test_active
                ? 'bg-rose-600 border-rose-700 text-white hover:bg-rose-700'
                : 'bg-amber-50 border-amber-300 text-amber-950 hover:bg-amber-100'
            }`}
            title="Inject simulated heavy-soil torque & stator temperature spike to verify threshold alerts"
          >
            <Flame className="w-3.5 h-3.5" />
            <span>
              {diagnostics.stress_test_active ? 'Clear Load Spike' : 'Simulate Load Spike'}
            </span>
          </button>

          <button
            type="button"
            aria-pressed={audioAlertsEnabled}
            onClick={handleToggleAudioAlerts}
            className={`cc-hover-scale px-2.5 py-1.5 rounded-md text-xs font-semibold border flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              alertFlashActive && audioAlertsEnabled
                ? 'bg-rose-600 border-rose-700 text-white'
                : audioAlertsEnabled
                ? 'bg-emerald-50 border-emerald-300 text-emerald-900 hover:bg-emerald-100'
                : 'bg-white border-[#174D36]/15 text-[#526457] hover:text-[#17211D]'
            }`}
            title={
              audioAlertsEnabled
                ? `Audible critical alarm ON (triggers at Temp ≥${config.tempCriticalC}°C or Load ≥${config.loadCriticalPct}%)`
                : 'Audible critical alarm OFF — click to re-enable'
            }
          >
            {audioAlertsEnabled ? (
              <Volume2
                className={`w-3.5 h-3.5 shrink-0 ${
                  alertFlashActive ? 'animate-telemetry-pulse-warn' : ''
                }`}
              />
            ) : (
              <VolumeX className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>Audio Alert: {audioAlertsEnabled ? 'ON' : 'OFF'}</span>
          </button>

          <button
            type="button"
            onClick={handleTestCriticalAlarm}
            className="cc-hover-scale px-2.5 py-1.5 rounded-md text-xs font-medium border border-[#174D36]/15 bg-[#F5F2E8] hover:bg-[#EAE5D5] text-[#17211D] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            title="Trigger audible and visual critical threshold alarm test"
          >
            <BellRing className={`w-3.5 h-3.5 ${alertFlashActive ? 'text-rose-700 animate-telemetry-pulse-warn' : 'text-[#174D36]'}`} />
            <span>Test Alarm</span>
          </button>

          <button
            type="button"
            aria-expanded={showThresholdDrawer}
            onClick={() => setShowThresholdDrawer((prev) => !prev)}
            className={`cc-hover-scale px-2.5 py-1.5 rounded-md text-xs font-semibold border flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              showThresholdDrawer
                ? 'bg-[#174D36]/10 border-[#174D36]/30 text-[#174D36]'
                : 'bg-white border-[#174D36]/15 text-[#526457] hover:text-[#17211D]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Thresholds</span>
            <ChevronDown
              data-open={showThresholdDrawer ? 'true' : 'false'}
              className="cc-accordion-chevron w-3.5 h-3.5"
            />
          </button>
        </div>
      </div>

      {/* Collapsible Threshold Calibration Sliders */}
      <div
        data-open={showThresholdDrawer ? 'true' : 'false'}
        aria-hidden={!showThresholdDrawer}
        className={`cc-accordion-grid ${
          showThresholdDrawer ? 'mt-0' : '-mt-4 pointer-events-none'
        }`}
      >
        <div className="cc-accordion-inner">
          <div className="rounded-lg border border-[#174D36]/15 bg-[#FBF9F4] p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#17211D]">
                Real-Time Hardware Temperature &amp; Motor Load Threshold Calibration
              </span>
              <button
                type="button"
                onClick={() =>
                  onUpdateThresholds({
                    tempWarningC: 58,
                    tempCriticalC: 72,
                    loadWarningPct: 75,
                    loadCriticalPct: 90,
                  })
                }
                className="cc-hover-scale px-2 py-1 rounded border border-[#174D36]/15 bg-white hover:bg-[#F5F2E8] text-[11px] font-medium text-[#174D36] flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset Defaults (58°/72°C · 75%/90%)</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
              <label className="space-y-1 text-[#526457]">
                <span className="flex items-center justify-between font-mono tabular-nums">
                  <span>Temp Warning</span>
                  <span className="font-semibold text-amber-700">≥ {config.tempWarningC} °C</span>
                </span>
                <input
                  aria-label="Motor temperature warning threshold Celsius"
                  type="range"
                  min={40}
                  max={74}
                  step={1}
                  value={config.tempWarningC}
                  onChange={(e) => onUpdateThresholds({ tempWarningC: Number(e.target.value) })}
                  className="cc-range-slider w-full accent-amber-600 cursor-pointer"
                />
              </label>

              <label className="space-y-1 text-[#526457]">
                <span className="flex items-center justify-between font-mono tabular-nums">
                  <span>Temp Critical</span>
                  <span className="font-semibold text-rose-700">≥ {config.tempCriticalC} °C</span>
                </span>
                <input
                  aria-label="Motor temperature critical threshold Celsius"
                  type="range"
                  min={Math.max(48, config.tempWarningC + 4)}
                  max={92}
                  step={1}
                  value={config.tempCriticalC}
                  onChange={(e) => onUpdateThresholds({ tempCriticalC: Number(e.target.value) })}
                  className="cc-range-slider w-full accent-rose-600 cursor-pointer"
                />
              </label>

              <label className="space-y-1 text-[#526457]">
                <span className="flex items-center justify-between font-mono tabular-nums">
                  <span>Motor Load Warning</span>
                  <span className="font-semibold text-amber-700">≥ {config.loadWarningPct}%</span>
                </span>
                <input
                  aria-label="Motor load warning threshold percent"
                  type="range"
                  min={45}
                  max={90}
                  step={1}
                  value={config.loadWarningPct}
                  onChange={(e) => onUpdateThresholds({ loadWarningPct: Number(e.target.value) })}
                  className="cc-range-slider w-full accent-amber-600 cursor-pointer"
                />
              </label>

              <label className="space-y-1 text-[#526457]">
                <span className="flex items-center justify-between font-mono tabular-nums">
                  <span>Motor Load Critical</span>
                  <span className="font-semibold text-rose-700">≥ {config.loadCriticalPct}%</span>
                </span>
                <input
                  aria-label="Motor load critical threshold percent"
                  type="range"
                  min={Math.max(55, config.loadWarningPct + 5)}
                  max={100}
                  step={1}
                  value={config.loadCriticalPct}
                  onChange={(e) => onUpdateThresholds({ loadCriticalPct: Number(e.target.value) })}
                  className="cc-range-slider w-full accent-rose-600 cursor-pointer"
                />
              </label>
            </div>
          </div>
        </div>
      </div>

      {/* Real-Time Visual & Audible Critical Alert Notification Banner */}
      {(criticalBreaches.length > 0 || flashNotice !== null) && (
        <div
          role="alert"
          aria-live="assertive"
          className={`rounded-md border p-3 transition-all space-y-2.5 ${
            criticalBreaches.length > 0 && acknowledgedSignature === currentCriticalSignature
              ? 'bg-rose-50/55 border-rose-200 text-rose-900'
              : alertFlashActive
              ? 'bg-rose-100/95 border-rose-500 text-rose-950 ring-2 ring-rose-500/35'
              : 'bg-rose-50 border-rose-300 text-rose-950'
          }`}
        >
          {criticalBreaches.length > 0 && acknowledgedSignature === currentCriticalSignature ? (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0" />
                <span className="font-semibold">
                  Critical threshold active on {criticalBreaches.length} unit(s) (acknowledged)
                </span>
                <span className="font-mono text-[11px] text-rose-800/80 truncate">
                  {criticalBreaches
                    .slice(0, 3)
                    .map((b) => b.deviceId)
                    .join(', ')}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {!estopActive && (
                  <button
                    type="button"
                    onClick={handleHoldAllCriticalUnits}
                    className="px-2 py-1 rounded border border-rose-300 bg-white hover:bg-rose-100 text-rose-900 text-[11px] font-semibold cursor-pointer"
                  >
                    Hold Critical
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setAcknowledgedSignature(null)}
                  className="px-2 py-1 rounded border border-rose-300 bg-white hover:bg-rose-100 text-rose-900 text-[11px] font-medium cursor-pointer"
                >
                  Expand Alert
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="p-1.5 rounded bg-rose-600 text-white shrink-0 mt-0.5">
                    {alertFlashActive ? (
                      <BellRing className="w-4 h-4 animate-telemetry-pulse-warn" />
                    ) : (
                      <AlertTriangle className="w-4 h-4" />
                    )}
                  </div>
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold tracking-tight text-rose-950 uppercase">
                        {criticalBreaches.length > 0
                          ? `Critical Hardware Threshold Exceeded (${criticalBreaches.length} unit${
                              criticalBreaches.length === 1 ? '' : 's'
                            })`
                          : 'Diagnostics Critical Alarm Verification'}
                      </span>
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/90 border border-rose-300 text-[10px] font-mono font-semibold text-rose-800">
                        {audioAlertsEnabled ? (
                          <Volume2 className="w-3 h-3 text-rose-700" />
                        ) : (
                          <VolumeX className="w-3 h-3 text-slate-500" />
                        )}
                        <span>{audioAlertsEnabled ? 'Audible Alarm Active' : 'Audio Muted'}</span>
                      </span>
                    </div>
                    <p className="text-xs text-rose-900 font-mono tabular-nums">
                      {flashNotice ??
                        `Temp ≥${config.tempCriticalC}°C (${diagnostics.temp_critical_count}) · Motor Load ≥${config.loadCriticalPct}% (${diagnostics.load_critical_count})`}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {criticalBreaches.length > 0 && !config.coolingBoost && (
                    <button
                      type="button"
                      onClick={() => onUpdateThresholds({ coolingBoost: true })}
                      className="px-2.5 py-1 rounded border border-sky-700 bg-sky-700 hover:bg-sky-800 text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Fan className="w-3 h-3" />
                      <span>Engage Cooling Boost</span>
                    </button>
                  )}
                  {criticalBreaches.length > 0 && !estopActive && (
                    <button
                      type="button"
                      onClick={handleHoldAllCriticalUnits}
                      className="px-2.5 py-1 rounded border border-rose-700 bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold cursor-pointer"
                    >
                      Hold Critical ({criticalBreaches.length})
                    </button>
                  )}
                  {criticalBreaches.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setAcknowledgedSignature(currentCriticalSignature);
                        setAlertFlashActive(false);
                        setFlashNotice(null);
                      }}
                      className="px-2.5 py-1 rounded border border-rose-300 bg-white hover:bg-rose-100 text-rose-900 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Check className="w-3 h-3" />
                      <span>Acknowledge</span>
                    </button>
                  )}
                </div>
              </div>

              {criticalBreaches.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  {criticalBreaches.slice(0, 5).map((b) => (
                    <button
                      key={b.deviceId}
                      type="button"
                      onClick={() => onSelectBot(b.deviceId)}
                      className={`px-2 py-1 rounded border text-[11px] font-mono tabular-nums cursor-pointer transition-colors ${
                        b.deviceId === selectedBotId
                          ? 'bg-rose-700 border-rose-800 text-white font-semibold'
                          : 'bg-white border-rose-300 text-rose-950 hover:bg-rose-100'
                      }`}
                    >
                      <span className="font-semibold">{b.deviceId}</span>
                      {b.tempCritical && (
                        <span className="ml-1.5">
                          · {b.motorTempC.toFixed(1)}°C (≥{config.tempCriticalC}°C)
                        </span>
                      )}
                      {b.loadCritical && (
                        <span className="ml-1.5">
                          · {b.motorLoadPct.toFixed(0)}% Load (≥{config.loadCriticalPct}%)
                        </span>
                      )}
                    </button>
                  ))}
                  {criticalBreaches.length > 5 && (
                    <span className="text-[11px] font-mono text-rose-900 px-1">
                      +{criticalBreaches.length - 5} more unit(s)
                    </span>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* 4-Column Tabular Real-Time KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div
          className={`rounded-md border px-3 py-2 ${
            diagnostics.peak_motor_temp_c >= config.tempCriticalC
              ? 'border-rose-400 bg-rose-50/45'
              : 'border-[#174D36]/10 bg-[#FBF9F4]'
          }`}
        >
          <div className="text-[11px] font-medium text-[#526457] flex items-center justify-between">
            <span>Peak / Mean Motor Temp</span>
            <Thermometer className="w-3.5 h-3.5 text-[#174D36]/70" />
          </div>
          <div className="mt-0.5 text-lg font-mono font-semibold tabular-nums text-[#17211D]">
            <span
              className={
                diagnostics.peak_motor_temp_c >= config.tempCriticalC
                  ? 'text-rose-700'
                  : diagnostics.peak_motor_temp_c >= config.tempWarningC
                  ? 'text-amber-700'
                  : 'text-[#17211D]'
              }
            >
              {diagnostics.peak_motor_temp_c.toFixed(1)}
            </span>{' '}
            <span className="text-sm text-[#526457]">
              / {diagnostics.avg_motor_temp_c.toFixed(1)} °C
            </span>
          </div>
          <div className="text-[11px] font-mono text-[#526457] tabular-nums truncate">
            Hotspot: {diagnostics.peak_temp_bot_id} · ESC {diagnostics.avg_driver_temp_c.toFixed(1)}°C
          </div>
        </div>

        <div
          className={`rounded-md border px-3 py-2 ${
            diagnostics.peak_motor_load_pct >= config.loadCriticalPct
              ? 'border-rose-400 bg-rose-50/45'
              : 'border-[#174D36]/10 bg-[#FBF9F4]'
          }`}
        >
          <div className="text-[11px] font-medium text-[#526457] flex items-center justify-between">
            <span>Peak / Mean Motor Load</span>
            <Gauge className="w-3.5 h-3.5 text-[#174D36]/70" />
          </div>
          <div className="mt-0.5 text-lg font-mono font-semibold tabular-nums text-[#17211D]">
            <span
              className={
                diagnostics.peak_motor_load_pct >= config.loadCriticalPct
                  ? 'text-rose-700'
                  : diagnostics.peak_motor_load_pct >= config.loadWarningPct
                  ? 'text-amber-700'
                  : 'text-[#17211D]'
              }
            >
              {diagnostics.peak_motor_load_pct.toFixed(1)}%
            </span>{' '}
            <span className="text-sm text-[#526457]">
              / {diagnostics.avg_motor_load_pct.toFixed(1)}%
            </span>
          </div>
          <div className="text-[11px] font-mono text-[#526457] tabular-nums truncate">
            Highest Torque: {diagnostics.peak_load_bot_id}
          </div>
        </div>

        <div
          className={`rounded-md border px-3 py-2 ${
            diagnostics.temp_critical_count > 0
              ? 'border-rose-400 bg-rose-50/45'
              : 'border-[#174D36]/10 bg-[#FBF9F4]'
          }`}
        >
          <div className="text-[11px] font-medium text-[#526457] flex items-center justify-between">
            <span>Thermal Threshold Alerts</span>
            <Flame className="w-3.5 h-3.5 text-[#174D36]/70" />
          </div>
          <div className="mt-0.5 text-lg font-mono font-semibold tabular-nums text-[#17211D]">
            <span className={diagnostics.temp_critical_count > 0 ? 'text-rose-700' : ''}>
              {diagnostics.temp_critical_count} Crit
            </span>{' '}
            <span className="text-sm text-[#526457]">·</span>{' '}
            <span className={diagnostics.temp_warning_count > 0 ? 'text-amber-700' : 'text-[#526457]'}>
              {diagnostics.temp_warning_count} Warn
            </span>
          </div>
          <div className="text-[11px] font-mono text-[#526457] tabular-nums">
            Limits: ≥{config.tempWarningC}°C / ≥{config.tempCriticalC}°C
          </div>
        </div>

        <div
          className={`rounded-md border px-3 py-2 ${
            diagnostics.load_critical_count > 0
              ? 'border-rose-400 bg-rose-50/45'
              : 'border-[#174D36]/10 bg-[#FBF9F4]'
          }`}
        >
          <div className="text-[11px] font-medium text-[#526457] flex items-center justify-between">
            <span>Motor Load Threshold Alerts</span>
            <Activity className="w-3.5 h-3.5 text-[#174D36]/70" />
          </div>
          <div className="mt-0.5 text-lg font-mono font-semibold tabular-nums text-[#17211D]">
            <span className={diagnostics.load_critical_count > 0 ? 'text-rose-700' : ''}>
              {diagnostics.load_critical_count} Crit
            </span>{' '}
            <span className="text-sm text-[#526457]">·</span>{' '}
            <span className={diagnostics.load_warning_count > 0 ? 'text-amber-700' : 'text-[#526457]'}>
              {diagnostics.load_warning_count} Warn
            </span>
          </div>
          <div className="text-[11px] font-mono text-[#526457] tabular-nums">
            Limits: ≥{config.loadWarningPct}% / ≥{config.loadCriticalPct}%
          </div>
        </div>
      </div>

      {/* Dual Real-Time Threshold Charts (Hardware Temp °C & Motor Load %) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Hardware Temperature Stream */}
        <div className="recharts-power-grid-wrap rounded-md border border-[#174D36]/10 bg-[#FBF9F4] p-3 space-y-2" data-grid-paused={estopActive ? 'true' : 'false'}>
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#17211D]">
              Real-Time Drive Stator &amp; ESC Temperature (°C)
            </span>
            <span className="font-mono text-[11px] text-[#526457] tabular-nums">
              Peak {diagnostics.peak_motor_temp_c.toFixed(1)} °C
            </span>
          </div>
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={history} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="hwTempPeakFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#EA580C" stopOpacity={0.34} />
                    <stop offset="60%" stopColor="#F97316" stopOpacity={0.1} />
                    <stop offset="100%" stopColor="#F97316" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="hwTempMeanFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#174D36" stopOpacity={0.22} />
                    <stop offset="100%" stopColor="#174D36" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="4 4" stroke="rgba(23,77,54,0.12)" vertical={true} />
                <XAxis
                  dataKey="timeLabel"
                  minTickGap={22}
                  tick={{ fontSize: 10, fill: '#526457', fontFamily: 'monospace' }}
                  axisLine={{ stroke: 'rgba(23,77,54,0.16)' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[20, tempYMax]}
                  tickFormatter={(v: number) => `${v}°`}
                  tick={{ fontSize: 10, fill: '#526457', fontFamily: 'monospace' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<ThermalStreamTooltip config={config} />} />
                <ReferenceLine
                  y={config.tempWarningC}
                  stroke="#D97706"
                  strokeDasharray="4 3"
                  label={{
                    value: `Warn ${config.tempWarningC}°C`,
                    position: 'insideTopRight',
                    fill: '#B45309',
                    fontSize: 10,
                    fontFamily: 'monospace',
                  }}
                />
                <ReferenceLine
                  y={config.tempCriticalC}
                  stroke="#DC2626"
                  strokeDasharray="4 3"
                  label={{
                    value: `Crit ${config.tempCriticalC}°C`,
                    position: 'insideTopLeft',
                    fill: '#B91C1C',
                    fontSize: 10,
                    fontFamily: 'monospace',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="peakMotorTempC"
                  stroke="#EA580C"
                  strokeWidth={2}
                  fill="url(#hwTempPeakFill)"
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="avgMotorTempC"
                  stroke="#174D36"
                  strokeWidth={1.75}
                  fill="url(#hwTempMeanFill)"
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="avgDriverTempC"
                  stroke="#0284C7"
                  strokeWidth={1.5}
                  dot={false}
                  isAnimationActive={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Motor Load Stream */}
        <div className="recharts-power-grid-wrap rounded-md border border-[#174D36]/10 bg-[#FBF9F4] p-3 space-y-2" data-grid-paused={estopActive ? 'true' : 'false'}>
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#17211D]">
              Real-Time Motor Torque &amp; Current Load (%)
            </span>
            <span className="font-mono text-[11px] text-[#526457] tabular-nums">
              Peak {diagnostics.peak_motor_load_pct.toFixed(1)}%
            </span>
          </div>
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={history} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="hwLoadPeakFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#E11D48" stopOpacity={0.28} />
                    <stop offset="60%" stopColor="#FB7185" stopOpacity={0.08} />
                    <stop offset="100%" stopColor="#FB7185" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="hwLoadMeanFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#0284C7" stopOpacity={0.24} />
                    <stop offset="100%" stopColor="#38BDF8" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="4 4" stroke="rgba(23,77,54,0.12)" vertical={true} />
                <XAxis
                  dataKey="timeLabel"
                  minTickGap={22}
                  tick={{ fontSize: 10, fill: '#526457', fontFamily: 'monospace' }}
                  axisLine={{ stroke: 'rgba(23,77,54,0.16)' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  ticks={[0, 25, 50, 75, 100]}
                  tickFormatter={(v: number) => `${v}%`}
                  tick={{ fontSize: 10, fill: '#526457', fontFamily: 'monospace' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<MotorLoadStreamTooltip config={config} />} />
                <ReferenceLine
                  y={config.loadWarningPct}
                  stroke="#D97706"
                  strokeDasharray="4 3"
                  label={{
                    value: `Warn ${config.loadWarningPct}%`,
                    position: 'insideTopRight',
                    fill: '#B45309',
                    fontSize: 10,
                    fontFamily: 'monospace',
                  }}
                />
                <ReferenceLine
                  y={config.loadCriticalPct}
                  stroke="#DC2626"
                  strokeDasharray="4 3"
                  label={{
                    value: `Crit ${config.loadCriticalPct}%`,
                    position: 'insideTopLeft',
                    fill: '#B91C1C',
                    fontSize: 10,
                    fontFamily: 'monospace',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="peakMotorLoadPct"
                  stroke="#E11D48"
                  strokeWidth={2}
                  fill="url(#hwLoadPeakFill)"
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="avgMotorLoadPct"
                  stroke="#0284C7"
                  strokeWidth={1.85}
                  fill="url(#hwLoadMeanFill)"
                  isAnimationActive={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Per-Rover Live Temperature & Motor Load Matrix */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `All Units (${nodes.length})` },
                { id: 'alerts', label: `Alerts Only (${unitsExceedingThresholds})` },
                { id: 'weeding', label: 'Weeders' },
                { id: 'surveillance', label: 'Scouts' },
                { id: 'transport', label: 'Cargo' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setRoleFilter(f.id)}
                className={`px-2.5 py-1 rounded border text-[11px] font-medium cursor-pointer transition-colors ${
                  roleFilter === f.id
                    ? 'bg-[#174D36] border-[#174D36] text-white'
                    : 'bg-[#FBF9F4] border-[#174D36]/15 text-[#526457] hover:text-[#17211D]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 text-[11px]">
            <span className="text-[#526457]">Sort:</span>
            <select
              aria-label="Sort fleet hardware diagnostics"
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SortMode)}
              className="px-2 py-1 rounded border border-[#174D36]/15 bg-white text-[#17211D] font-medium cursor-pointer"
            >
              <option value="risk_desc">Highest Risk</option>
              <option value="temp_desc">Motor Temp (°C)</option>
              <option value="load_desc">Motor Load (%)</option>
              <option value="unit_asc">Unit ID</option>
            </select>
          </div>
        </div>

        {filteredNodes.length === 0 ? (
          <div className="rounded-md border border-[#174D36]/10 bg-[#FBF9F4] px-4 py-4 text-center text-xs text-[#526457]">
            No fleet units match the active diagnostics filter.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 max-h-80 overflow-y-auto pr-0.5">
            {filteredNodes.map((node) => {
              const tMeta = statusBadgeStyle(node.payload.thermal_status);
              const lMeta = statusBadgeStyle(node.payload.load_status);
              const isSelected = node.device_id === selectedBotId;
              const hasAlert =
                node.payload.thermal_status !== 'nominal' ||
                node.payload.load_status !== 'nominal';

              return (
                <div
                  key={node.device_id}
                  onClick={() => onSelectBot(node.device_id)}
                  className={`rounded-md border p-2.5 space-y-2 cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-[#F3F8F5] border-[#174D36] ring-1 ring-[#174D36]/40'
                      : hasAlert
                      ? 'bg-rose-50/35 border-rose-300 hover:border-rose-400'
                      : 'bg-[#FBF9F4] border-[#174D36]/12 hover:border-[#174D36]/35'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-mono text-xs font-semibold text-[#17211D] truncate">
                        {node.device_id}
                      </span>
                      <span className="text-[10px] text-[#526457] font-medium">
                        · {formatRoleLabel(node.role)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {node.payload.thermal_derated && (
                        <span className="px-1 py-0.5 rounded bg-amber-100 border border-amber-300 text-[9px] font-mono font-bold text-amber-900">
                          DERATED
                        </span>
                      )}
                      <span
                        className={`px-1.5 py-0.5 rounded font-mono text-[9px] font-bold ${
                          node.payload.thermal_status === 'critical' ||
                          node.payload.load_status === 'critical'
                            ? 'bg-rose-600 text-white'
                            : hasAlert
                            ? 'bg-amber-500 text-white'
                            : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        }`}
                      >
                        {node.payload.thermal_status === 'critical' ||
                        node.payload.load_status === 'critical'
                          ? 'CRITICAL'
                          : hasAlert
                          ? 'WATCH'
                          : 'OK'}
                      </span>
                    </div>
                  </div>

                  {/* Motor Temperature Bar */}
                  <div className="space-y-0.5">
                    <div className="flex items-center justify-between text-[10.5px] font-mono tabular-nums">
                      <span className="text-[#526457]">
                        Stator <strong className="text-[#17211D]">{node.payload.motor_temp_c.toFixed(1)}°C</strong>
                      </span>
                      <span className="text-[#526457]">ESC {node.payload.driver_temp_c.toFixed(1)}°C</span>
                    </div>
                    <div className="relative h-1.5 w-full rounded-full bg-slate-200/80 overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${tMeta.barClass}`}
                        style={{
                          width: `${Math.max(4, Math.min(100, (node.payload.motor_temp_c / 95) * 100))}%`,
                        }}
                      />
                    </div>
                  </div>

                  {/* Motor Load Bar */}
                  <div className="space-y-0.5">
                    <div className="flex items-center justify-between text-[10.5px] font-mono tabular-nums">
                      <span className="text-[#526457]">
                        Load <strong className="text-[#17211D]">{node.payload.motor_load_pct.toFixed(0)}%</strong>
                      </span>
                      <span className="text-[#526457]">{node.payload.motor_current_a.toFixed(2)} A</span>
                    </div>
                    <div className="relative h-1.5 w-full rounded-full bg-slate-200/80 overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${lMeta.barClass}`}
                        style={{
                          width: `${Math.max(3, Math.min(100, node.payload.motor_load_pct))}%`,
                        }}
                      />
                    </div>
                  </div>

                  {hasAlert && !estopActive && (
                    <div
                      className="flex items-center justify-end gap-1.5 pt-0.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => onDispatchCommand(node.device_id, 'hold')}
                        className="px-2 py-0.5 rounded bg-white hover:bg-amber-50 border border-amber-300 text-amber-900 text-[10px] font-semibold cursor-pointer"
                      >
                        Hold / Cool
                      </button>
                      <button
                        type="button"
                        onClick={() => onDispatchCommand(node.device_id, 'charge')}
                        className="px-2 py-0.5 rounded bg-white hover:bg-sky-50 border border-sky-300 text-sky-900 text-[10px] font-semibold cursor-pointer"
                      >
                        Dock
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Live Optical Weed Targeting Camera Feed & WebRTC Verification Stream */}
      <OpticalTargetingStreamPanel
        nodes={nodes}
        selectedBotId={selectedBotId}
        estopActive={estopActive}
        onSelectBot={onSelectBot}
        onVerifyCalibrationPulse={onVerifyCalibrationPulse}
      />

      {/* Recent Critical Alert Audit Strip */}
      {recentCriticalAlerts.length > 0 && (
        <div className="rounded-md border border-rose-200 bg-rose-50/40 px-3 py-2 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="font-semibold text-rose-950 flex items-center gap-1.5">
              <BellRing className="w-3.5 h-3.5 text-rose-700" />
              <span>Recent Critical Diagnostics Alerts</span>
            </span>
            <button
              type="button"
              onClick={() => setRecentCriticalAlerts([])}
              className="text-[10.5px] font-medium text-rose-800 hover:text-rose-950 cursor-pointer"
            >
              Clear Log
            </button>
          </div>
          <div className="space-y-1">
            {recentCriticalAlerts.map((ev) => (
              <div
                key={ev.id}
                className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-rose-900"
              >
                <span className="truncate">
                  <span className="font-semibold uppercase mr-1.5">[{ev.kind}]</span>
                  {ev.summary}
                </span>
                <span className="text-rose-700/80 shrink-0">{ev.timeLabel}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
