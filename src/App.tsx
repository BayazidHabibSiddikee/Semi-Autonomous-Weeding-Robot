import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Battery,
  BatteryCharging,
  OctagonAlert,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { CareerProgressionBar } from './components/CareerProgressionBar';
import { OfflineIndicator } from './components/PWAInstallPrompt';
import { FleetDigitalTwinSimulator } from './game/fleetNetworkSimulator';
import { soundEngine } from './game/soundEngine';

const NavigationWorkbench = lazy(() => import('./components/NavigationWorkbench').then((module) => ({ default: module.NavigationWorkbench })));
const RoverEngineeringShop = lazy(() => import('./components/RoverEngineeringShop').then((module) => ({ default: module.RoverEngineeringShop })));
const WeedVisionView = lazy(() => import('./components/WeedVisionView').then((module) => ({ default: module.WeedVisionView })));
const Rover3DGame = lazy(() => import('./components/Rover3DGame').then((module) => ({ default: module.Rover3DGame })));
const ControlCenterView = lazy(() => import('./components/ControlCenterView').then((module) => ({ default: module.ControlCenterView })));
const LearnExploreView = lazy(() => import('./components/LearnExploreView').then((module) => ({ default: module.LearnExploreView })));
const ModelLabPanel = lazy(() => import('./components/ModelLabPanel').then((module) => ({ default: module.ModelLabPanel })));

function LabLoading() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center" role="status" aria-live="polite">
      <div className="flex items-center gap-3 rounded-lg border border-[#174D36]/10 bg-white px-4 py-3 text-sm text-[#526457] shadow-sm">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#5DAA57] border-t-transparent" />
        Loading lab module…
      </div>
    </div>
  );
}

type TabId = 'game' | 'studio' | 'models' | 'control-center' | 'learn' | 'navigation' | 'vision';

const NAV_ITEMS: Array<{ id: TabId; label: string }> = [
  { id: 'game', label: 'Farm World' },
  { id: 'studio', label: 'Robot Studio' },
  { id: 'models', label: 'Model Lab' },
  { id: 'control-center', label: 'Control Center' },
  { id: 'navigation', label: 'Engineering Lab' },
  { id: 'vision', label: 'Vision Lab' },
  { id: 'learn', label: 'Learn' },
];

interface HeaderFleetStatus {
  avgBatteryPct: number;
  minBatteryPct: number;
  minBatteryBotId: string;
  chargingCount: number;
  onlineCount: number;
  totalCount: number;
  warningCount: number;
  lowBatteryCount: number;
  unprotectedLowCount: number;
  autoRechargeCount: number;
  autoRechargeThresholdPct: number;
  lowBatteryWarningPct: number;
  gatewayFailed: boolean;
}

function readHeaderFleetStatus(sim: FleetDigitalTwinSimulator): HeaderFleetStatus {
  const snap = sim.getSnapshot();
  const totalCount = snap.nodes.length;
  const thresholdPct = snap.auto_recharge.threshold_pct;
  const lowWarnThreshold = snap.auto_recharge.low_battery_warning_pct;
  if (totalCount === 0) {
    return {
      avgBatteryPct: 100,
      minBatteryPct: 100,
      minBatteryBotId: 'n/a',
      chargingCount: 0,
      onlineCount: 0,
      totalCount: 0,
      warningCount: 0,
      lowBatteryCount: 0,
      unprotectedLowCount: 0,
      autoRechargeCount: 0,
      autoRechargeThresholdPct: thresholdPct,
      lowBatteryWarningPct: lowWarnThreshold,
      gatewayFailed: snap.gateway_failed,
    };
  }
  let sumBattery = 0;
  let minBatteryPct = 100;
  let minBatteryBotId = snap.nodes[0].device_id;
  let warningCount = 0;
  let lowBatteryCount = 0;
  for (const node of snap.nodes) {
    const bat = node.payload.battery_pct;
    sumBattery += bat;
    if (bat < minBatteryPct) {
      minBatteryPct = bat;
      minBatteryBotId = node.device_id;
    }
    if (bat < lowWarnThreshold) {
      lowBatteryCount += 1;
    }
    if (
      !node.online ||
      !node.payload.watchdog_ok ||
      node.payload.sensor_health_status === 'Warning' ||
      bat < lowWarnThreshold
    ) {
      warningCount += 1;
    }
  }
  return {
    avgBatteryPct: Math.round(sumBattery / totalCount),
    minBatteryPct: Math.round(minBatteryPct),
    minBatteryBotId,
    chargingCount: snap.charging_devices,
    onlineCount: snap.online_devices,
    totalCount,
    warningCount,
    lowBatteryCount,
    unprotectedLowCount: snap.auto_recharge.low_battery_warning_ids.length,
    autoRechargeCount: snap.auto_recharge.active_count,
    autoRechargeThresholdPct: thresholdPct,
    lowBatteryWarningPct: lowWarnThreshold,
    gatewayFailed: snap.gateway_failed,
  };
}

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('game');
  const [estopActive, setEstopActive] = useState<boolean>(false);
  const [audioMuted, setAudioMuted] = useState<boolean>(() => soundEngine.isMuted());
  const sharedFleetSimRef = useRef<FleetDigitalTwinSimulator>(new FleetDigitalTwinSimulator());
  const [headerFleet, setHeaderFleet] = useState<HeaderFleetStatus>(() =>
    readHeaderFleetStatus(sharedFleetSimRef.current)
  );
  const [eventLog, setEventLog] = useState<string[]>([
    '[3D Game] Interactive agricultural rover assembly & field mission ready.',
    '[Navigation] Client-side autonomous weeding simulator, 2D D3 field map, weather & sensor diagnostics active.',
  ]);

  useEffect(() => {
    soundEngine.installAutoUnlock();
    return soundEngine.subscribe((muted) => setAudioMuted(muted));
  }, []);

  useEffect(() => {
    const syncHeaderFleet = () => {
      const next = readHeaderFleetStatus(sharedFleetSimRef.current);
      setHeaderFleet((prev) =>
        prev.avgBatteryPct === next.avgBatteryPct &&
        prev.minBatteryPct === next.minBatteryPct &&
        prev.chargingCount === next.chargingCount &&
        prev.onlineCount === next.onlineCount &&
        prev.totalCount === next.totalCount &&
        prev.warningCount === next.warningCount &&
        prev.lowBatteryCount === next.lowBatteryCount &&
        prev.unprotectedLowCount === next.unprotectedLowCount &&
        prev.autoRechargeCount === next.autoRechargeCount &&
        prev.autoRechargeThresholdPct === next.autoRechargeThresholdPct &&
        prev.lowBatteryWarningPct === next.lowBatteryWarningPct &&
        prev.gatewayFailed === next.gatewayFailed
          ? prev
          : next
      );
    };
    syncHeaderFleet();
    const timer = window.setInterval(syncHeaderFleet, 500);
    return () => window.clearInterval(timer);
  }, []);

  const appendLog = useCallback((msg: string) => {
    const ts = new Date().toLocaleTimeString();
    setEventLog((prev) => [`[${ts}] ${msg}`, ...prev.slice(0, 19)]);
  }, []);

  const toggleEstop = () => {
    if (!estopActive) {
      soundEngine.unlock();
      soundEngine.playEstopAlert();
      setEstopActive(true);
      appendLog('[SAFETY] Software E-Stop latched — rover motion halted.');
    } else {
      soundEngine.unlock();
      soundEngine.playEstopClear();
      setEstopActive(false);
      appendLog('[SAFETY] Software E-Stop cleared — simulation ready.');
    }
  };

  const toggleGlobalAudio = () => {
    const nextMuted = !audioMuted;
    if (!nextMuted) {
      soundEngine.setMuted(false);
      soundEngine.unlock();
    } else {
      soundEngine.setMuted(true);
    }
  };

  const isLowBatteryCritical =
    !estopActive &&
    (headerFleet.unprotectedLowCount > 0 ||
      headerFleet.minBatteryPct < headerFleet.autoRechargeThresholdPct);
  const isLowBatteryWarn =
    !estopActive &&
    (headerFleet.lowBatteryCount > 0 ||
      headerFleet.avgBatteryPct < headerFleet.lowBatteryWarningPct);
  const isAutoRechargeActive = !estopActive && headerFleet.autoRechargeCount > 0;

  const healthState = estopActive
    ? {
        label: 'E-Stop',
        badgeClass: 'bg-rose-50 border-rose-300 text-rose-900 hover:bg-rose-100',
        Icon: ShieldAlert,
        pulseKind: 'none' as const,
      }
    : isLowBatteryCritical
    ? {
        label: isAutoRechargeActive
          ? `Low · Auto-Chg ${headerFleet.autoRechargeCount}`
          : `Low Batt (${headerFleet.minBatteryPct}%)`,
        badgeClass: 'bg-rose-50 border-rose-300 text-rose-900 hover:bg-rose-100',
        Icon: isAutoRechargeActive ? BatteryCharging : ShieldAlert,
        pulseKind: 'warn' as const,
      }
    : headerFleet.gatewayFailed || headerFleet.onlineCount < headerFleet.totalCount
    ? {
        label: 'Alert',
        badgeClass: 'bg-rose-50 border-rose-300 text-rose-900 hover:bg-rose-100',
        Icon: ShieldAlert,
        pulseKind: 'none' as const,
      }
    : isAutoRechargeActive
    ? {
        label: `Auto-Chg ${headerFleet.autoRechargeCount}`,
        badgeClass: 'bg-sky-50 border-sky-300 text-sky-900 hover:bg-sky-100',
        Icon: BatteryCharging,
        pulseKind: 'recharge' as const,
      }
    : isLowBatteryWarn
    ? {
        label: headerFleet.lowBatteryCount > 0 ? `Low Warn (${headerFleet.lowBatteryCount})` : 'Warn',
        badgeClass: 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100',
        Icon: AlertTriangle,
        pulseKind: headerFleet.lowBatteryCount > 0 ? ('warn' as const) : ('none' as const),
      }
    : headerFleet.warningCount > 0
    ? {
        label: 'Warn',
        badgeClass: 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100',
        Icon: AlertTriangle,
        pulseKind: 'none' as const,
      }
    : {
        label: 'Healthy',
        badgeClass: 'bg-white border-[#174D36]/20 text-[#174D36] hover:bg-[#FAFDFB]',
        Icon: ShieldCheck,
        pulseKind: 'none' as const,
      };
  const HealthIcon = healthState.Icon;
  const batteryPulseClass =
    healthState.pulseKind === 'warn'
      ? 'animate-telemetry-pulse-warn'
      : healthState.pulseKind === 'recharge'
      ? 'animate-telemetry-pulse-recharge'
      : '';
  const ringBgClass =
    isLowBatteryCritical
      ? 'bg-rose-500'
      : healthState.pulseKind === 'warn'
      ? 'bg-amber-500'
      : 'bg-sky-500';
  const borderPulseClass =
    isLowBatteryCritical
      ? 'border-rose-500 animate-telemetry-border-warn'
      : healthState.pulseKind === 'warn'
      ? 'border-amber-500 animate-telemetry-border-warn'
      : healthState.pulseKind === 'recharge'
      ? 'border-sky-500 animate-telemetry-border-recharge'
      : '';

  return (
    <ErrorBoundary>
    <div className="min-h-screen bg-[#F5F2E8] text-[#17211D] flex flex-col">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-50 bg-[#F5F2E8]/95 backdrop-blur border-b border-[#174D36]/15 px-3 sm:px-6 h-14 flex items-center justify-between gap-3 sm:gap-6">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          onClick={() => setActiveTab('game')}
          aria-label="AgriFarma home — open Farm World"
          className="text-sm sm:text-base font-semibold tracking-tight text-[#174D36] whitespace-nowrap shrink-0 cursor-pointer"
        >
          AgriFarma
        </button>

        {/* Zone 2: Clean single-line navigation links */}
        <nav className="flex min-w-0 flex-1 items-center justify-center gap-3 overflow-x-auto sm:gap-5">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`text-sm font-medium transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 cursor-pointer ${
                  active
                    ? 'text-[#174D36] border-[#5DAA57]'
                    : 'text-[#667368] border-transparent hover:text-[#174D36]'
                }`}
                aria-current={active ? 'page' : undefined}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Quick-glance battery & health indicator + Software E-Stop */}
        <div className="shrink-0 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('control-center')}
            title={`Fleet Avg Battery ${headerFleet.avgBatteryPct}% (Lowest: ${headerFleet.minBatteryBotId} at ${headerFleet.minBatteryPct}%) · Warn <${headerFleet.lowBatteryWarningPct}% · Auto-Chg <${headerFleet.autoRechargeThresholdPct}% · ${headerFleet.onlineCount}/${headerFleet.totalCount} online${headerFleet.chargingCount > 0 ? ` · ${headerFleet.chargingCount} charging` : ''}${headerFleet.autoRechargeCount > 0 ? ` · ${headerFleet.autoRechargeCount} in auto-recharge` : ''} — Click to open Control Center`}
            aria-label={`Fleet battery ${headerFleet.avgBatteryPct}% and system health ${healthState.label}. Click to open Control Center.`}
            className={`relative px-2.5 py-1.5 rounded-md border text-xs font-mono tabular-nums font-medium whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors duration-200 cursor-pointer ${healthState.badgeClass}`}
          >
            {healthState.pulseKind !== 'none' && (
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute -inset-[1px] rounded-md border-2 ${borderPulseClass}`}
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1">
              {headerFleet.chargingCount > 0 || isAutoRechargeActive ? (
                <BatteryCharging className={`w-3.5 h-3.5 shrink-0 ${batteryPulseClass}`} />
              ) : (
                <Battery className={`w-3.5 h-3.5 shrink-0 ${batteryPulseClass}`} />
              )}
              <span className="font-semibold">{headerFleet.avgBatteryPct}%</span>
            </span>
            <span aria-hidden="true" className="relative z-10 opacity-35">·</span>
            <span className="relative z-10 inline-flex items-center gap-1.5">
              {healthState.pulseKind !== 'none' && (
                <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
                  <span
                    className={`absolute inline-flex h-full w-full rounded-full animate-telemetry-ring ${ringBgClass}`}
                  />
                  <span className={`relative inline-flex h-2 w-2 rounded-full ${ringBgClass}`} />
                </span>
              )}
              <HealthIcon className={`w-3.5 h-3.5 shrink-0 ${batteryPulseClass}`} />
              <span className="hidden sm:inline font-sans font-semibold">{healthState.label}</span>
            </span>
          </button>

          <button
            type="button"
            onClick={toggleGlobalAudio}
            aria-pressed={!audioMuted}
            aria-label={audioMuted ? 'Unmute Web Audio synthesizer' : 'Mute Web Audio synthesizer'}
            title={audioMuted ? 'Unmute Web Audio SFX (laser, motors, E-Stop)' : 'Mute Web Audio SFX'}
            className={`p-1.5 rounded-md border text-xs transition-colors cursor-pointer shrink-0 ${
              audioMuted
                ? 'border-[#174D36]/15 bg-[#F5F2E8] text-[#667368] hover:text-[#17211D]'
                : 'border-[#174D36]/25 bg-[#EEF6F0] text-[#174D36] hover:bg-[#E1EFE5]'
            }`}
          >
            {audioMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            onClick={toggleEstop}
            title="Latches or clears the rover software emergency stop."
            className={`px-3.5 sm:px-4 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
              estopActive
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                : 'bg-[#B9473F] hover:bg-[#9F3933] text-white'
            }`}
          >
            {estopActive ? (
              <>
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Clear E-Stop</span>
              </>
            ) : (
              <>
                <OctagonAlert className="w-3.5 h-3.5" />
                <span>Software E-Stop</span>
              </>
            )}
          </button>
        </div>
      </header>

      <CareerProgressionBar
        onLogEvent={appendLog}
        onSelectFieldCrop={(fieldId) => {
          setActiveTab('game');
          window.setTimeout(() => {
            window.dispatchEvent(
              new CustomEvent('agrifarma-select-field', { detail: { fieldId } })
            );
          }, 60);
        }}
      />

      {/* Main Content: load each lab only when it is first opened. */}
      <Suspense fallback={<LabLoading />}>
      {activeTab === 'game' ? (
        <main className="flex-1 w-full">
          <Rover3DGame
            estopActive={estopActive}
            eventLog={eventLog}
            onLogEvent={appendLog}
            onClearLog={() =>
              setEventLog([`[${new Date().toLocaleTimeString()}] [Log] Cleared.`])
            }
            sharedFleetSimulator={sharedFleetSimRef.current}
            onOpenNavigation={() => setActiveTab('navigation')}
            onOpenControlCenter={() => setActiveTab('control-center')}
          />
        </main>
      ) : activeTab === 'studio' ? (
        <main className="flex-1 w-full">
          <RoverEngineeringShop
            fullStudio
            sharedFleetSimulator={sharedFleetSimRef.current}
            onLogEvent={appendLog}
            onDeployCustomToFarm={() => setActiveTab('game')}
          />
        </main>
      ) : (
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-6 space-y-6">
          {activeTab === 'control-center' && (
            <ControlCenterView
              estopActive={estopActive}
              sharedFleetSimulator={sharedFleetSimRef.current}
              onLogEvent={appendLog}
              onOpenSimulationLab={() => setActiveTab('game')}
            />
          )}
          {activeTab === 'models' && <ModelLabPanel onLogEvent={appendLog} />}
          {activeTab === 'learn' && <LearnExploreView />}
          {activeTab === 'navigation' && (
            <NavigationWorkbench
              estopActive={estopActive}
              sharedFleetSimulator={sharedFleetSimRef.current}
              onLogEvent={appendLog}
              onOpenControlCenter={() => setActiveTab('control-center')}
              onOpenFullStudio={() => setActiveTab('studio')}
            />
          )}
          {activeTab === 'vision' && (
            <WeedVisionView mode="vision" estopActive={estopActive} onLogEvent={appendLog} />
          )}

          {/* Shared Event Console */}
          <section className="bg-white border border-[#174D36]/10 rounded-lg p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs font-mono text-slate-700">
                <Terminal className="w-4 h-4 text-[#39834B]" />
                <span>Mission Event Log</span>
              </div>
              <button
                onClick={() => setEventLog([`[${new Date().toLocaleTimeString()}] [Log] Cleared.`])}
                className="text-xs text-slate-500 hover:text-emerald-700 cursor-pointer"
              >
                Clear
              </button>
            </div>
            <div className="bg-[#F7F8F2] border border-[#174D36]/10 rounded p-3 h-28 overflow-y-auto font-mono text-xs text-slate-700 space-y-1">
              {eventLog.map((line, i) => (
                <div key={i} className="leading-relaxed">
                  {line}
                </div>
              ))}
            </div>
          </section>
        </main>
      )}
      </Suspense>
      <OfflineIndicator />
    </div>
    </ErrorBoundary>
  );
}
