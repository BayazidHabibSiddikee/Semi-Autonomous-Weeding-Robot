import { preferredFarmExperience, rememberFarmExperience } from './game/farmExperiencePreference';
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
import { PlayerLanguageSelect, usePlayerLanguage } from './i18n/PlayerLanguage';
import type { PlayerTextKey } from './i18n/playerText';
import type { CropFieldId } from './game/types';
import type { VerifiedPlotId } from './game/verifiedFieldPhysics';
import { PrivacyFooter } from './components/PrivacyFooter';
import { ErrorBoundary } from './components/ErrorBoundary';
import { CareerProgressionBar } from './components/CareerProgressionBar';
import { OfflineIndicator } from './components/PWAInstallPrompt';
import { GamepadDialogNavigator } from './components/GamepadDialogNavigator';
import type { FleetDigitalTwinSimulator } from './game/fleetNetworkSimulator';
import { soundEngine } from './game/soundEngine';
import { initializeSnapGridRoverDynamics } from './game/snapGridRoverDynamics';
import { careerEconomyStore } from './services/careerEconomyService';

const QuickBuild = lazy(() => import('./components/QuickBuild'));
const Farm3D = lazy(() => import('./components/Farm3D'));
const CropPlanner = lazy(() => import('./components/CropPlanner').then((module) => ({ default: module.CropPlanner })));
const FarmVillage = lazy(() => import('./components/FarmVillage'));
const SharedFarm = lazy(() => import('./components/SharedFarm'));
const NavigationWorkbench = lazy(() => import('./components/NavigationWorkbench').then((module) => ({ default: module.NavigationWorkbench })));
const RoverEngineeringShop = lazy(() => import('./components/RoverEngineeringShop').then((module) => ({ default: module.RoverEngineeringShop })));
const WeedVisionView = lazy(() => import('./components/WeedVisionView').then((module) => ({ default: module.WeedVisionView })));
const Rover3DGame = lazy(() => import('./components/Rover3DGame').then((module) => ({ default: module.Rover3DGame })));
const ControlCenterView = lazy(() => import('./components/ControlCenterView').then((module) => ({ default: module.ControlCenterView })));
const LearnExploreView = lazy(() => import('./components/LearnExploreView').then((module) => ({ default: module.LearnExploreView })));
const ModelLabPanel = lazy(() => import('./components/ModelLabPanel').then((module) => ({ default: module.ModelLabPanel })));
const VerifiedFieldLab = lazy(() => import('./components/VerifiedFieldLab').then((module) => ({ default: module.VerifiedFieldLab })));

function LabLoading() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center" role="status" aria-live="polite">
      <div className="flex items-center gap-3 rounded-lg border border-[#174D36]/10 bg-white px-4 py-3 text-sm text-[#526457] shadow-sm">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#5DAA57] border-t-transparent" />
        Loading MechaCore physics and simulation…
      </div>
    </div>
  );
}

type TabId = 'game' | 'studio' | 'models' | 'control-center' | 'learn' | 'navigation' | 'vision' | 'verified-field';

const NAV_ITEMS: Array<{ id: TabId; label: string }> = [
  { id: 'game', label: 'Farm World' },
  { id: 'studio', label: 'Robot Studio' },
  { id: 'models', label: 'Model Lab' },
  { id: 'control-center', label: 'Control Center' },
  { id: 'navigation', label: 'Engineering Lab' },
  { id: 'vision', label: 'Vision Lab' },
  { id: 'learn', label: 'Learn' },
  { id: 'verified-field', label: import.meta.env.VITE_SERVER_ECONOMY_ENABLED === 'true' ? 'Verified Field' : 'Field Lab' },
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

const EMPTY_HEADER_FLEET: HeaderFleetStatus = {
  avgBatteryPct: 100,
  minBatteryPct: 100,
  minBatteryBotId: 'loading',
  chargingCount: 0,
  onlineCount: 0,
  totalCount: 0,
  warningCount: 0,
  lowBatteryCount: 0,
  unprotectedLowCount: 0,
  autoRechargeCount: 0,
  autoRechargeThresholdPct: 25,
  lowBatteryWarningPct: 35,
  gatewayFailed: false,
};

export default function App() {
  const {language,t}=usePlayerLanguage();
  const navText=(id:TabId):PlayerTextKey=>id==='control-center' ? 'control' :
    id==='verified-field' ? (import.meta.env.VITE_SERVER_ECONOMY_ENABLED==='true' ? 'verified' : 'field') : id;
  const [activeTab, setActiveTab] = useState<TabId>('game');
  const [advancedFarm, setAdvancedFarm] = useState(false);
  const [farm3D, setFarm3D] = useState(() => preferredFarmExperience() === '3d');
  const [legacyVillage, setLegacyVillage] = useState(false);
  const chooseFarm3D = (enabled: boolean) => {
    rememberFarmExperience(enabled ? '3d' : 'light');
    setLegacyVillage(false);
    setFarm3D(enabled);
  };
  const [farmLearning, setFarmLearning] = useState(false);
  const immersiveFarm = activeTab === 'game' && !advancedFarm && !legacyVillage;
  const focusedLearning = farmLearning && activeTab === 'learn';
  const [quickBuild, setQuickBuild] = useState(false);
  const plannerDetails = useRef<HTMLDetailsElement>(null);
  const guideDetails = useRef<HTMLDetailsElement>(null);
  const openPlannerFromGuide = () => {
    if (!plannerDetails.current) return;
    if (guideDetails.current) guideDetails.current.open = false;
    plannerDetails.current.open = true;
    plannerDetails.current.querySelector('summary')?.focus();
  };
  const [localPlot,setLocalPlot] = useState<VerifiedPlotId>('north');
  const [localCrop,setLocalCrop] = useState<CropFieldId>(()=>
    (careerEconomyStore.getSnapshot().career.cropBatches.north?.cropId as CropFieldId | undefined) ?? 'tomato');
  const selectLocalCrop=(id:CropFieldId)=>{
    setLocalCrop(id);
    window.dispatchEvent(new CustomEvent('agrifarma-select-field',{detail:{fieldId:id}}));
  };
  useEffect(()=>{
    const onCrop=(event:Event)=>setLocalCrop((event as CustomEvent<{cropId:CropFieldId}>).detail.cropId);
    window.addEventListener('agrifarma-field-crop-changed',onCrop);
    return ()=>window.removeEventListener('agrifarma-field-crop-changed',onCrop);
  },[]);
  const [openLearnWorkshops, setOpenLearnWorkshops] = useState(false);
  useEffect(() => { if (activeTab !== 'learn') setOpenLearnWorkshops(false); }, [activeTab]);
  const [cloudFieldReady, setCloudFieldReady] = useState(() => careerEconomyStore.getSnapshot().cloudFieldReady);
  const [estopActive, setEstopActive] = useState<boolean>(false);
  const [audioMuted, setAudioMuted] = useState<boolean>(() => soundEngine.isMuted());
  const sharedFleetSimRef = useRef<FleetDigitalTwinSimulator | null>(null);
  const [sharedFleetSimulator, setSharedFleetSimulator] = useState<FleetDigitalTwinSimulator | null>(null);
  const [simulatorLoadError, setSimulatorLoadError] = useState(false);
  const [simulatorRetry, setSimulatorRetry] = useState(0);
  const [headerFleet, setHeaderFleet] = useState<HeaderFleetStatus>(EMPTY_HEADER_FLEET);
  const [eventLog, setEventLog] = useState<string[]>([
    '[3D Game] Interactive agricultural rover assembly & field mission ready.',
    '[Navigation] Client-side autonomous weeding simulator, 2D D3 field map, weather & sensor diagnostics active.',
  ]);

  useEffect(() => {
    soundEngine.installAutoUnlock();
    return soundEngine.subscribe((muted) => setAudioMuted(muted));
  }, []);

  useEffect(() => careerEconomyStore.subscribe(() => setCloudFieldReady(careerEconomyStore.getSnapshot().cloudFieldReady)), []);

  useEffect(() => {
    if (import.meta.env.VITE_SERVER_ECONOMY_ENABLED !== 'true') return;
    const open = () => setActiveTab('verified-field');
    window.addEventListener('agrifarma-open-verified-field', open);
    return () => window.removeEventListener('agrifarma-open-verified-field', open);
  }, []);

  useEffect(() => {
    if (!sharedFleetSimulator) return;
    const syncHeaderFleet = () => {
      const simulator = sharedFleetSimRef.current;
      if (!simulator) return;
      const next = readHeaderFleetStatus(simulator);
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
  }, [sharedFleetSimulator]);

  const appendLog = useCallback((msg: string) => {
    const ts = new Date().toLocaleTimeString();
    setEventLog((prev) => [`[${ts}] ${msg}`, ...prev.slice(0, 19)]);
  }, []);

  useEffect(() => {
    if ((activeTab === 'game' && !advancedFarm) || sharedFleetSimRef.current) return;
    let cancelled = false;
    setSimulatorLoadError(false);
    Promise.all([
      import('./game/fleetNetworkSimulator'),
      initializeSnapGridRoverDynamics(),
    ]).then(([{ FleetDigitalTwinSimulator: Simulator }]) => {
      if (cancelled) return;
      const simulator = new Simulator();
      sharedFleetSimRef.current = simulator;
      setSharedFleetSimulator(simulator);
      setHeaderFleet(readHeaderFleetStatus(simulator));
    }).catch((error) => {
      console.error('Could not load the shared rover runtime.', error);
      if (!cancelled) setSimulatorLoadError(true);
    });
    return () => { cancelled = true; };
  }, [activeTab, advancedFarm, simulatorRetry]);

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
    <div className="h-dvh min-h-0 overflow-hidden bg-[#F5F2E8] text-[#17211D] flex flex-col">
      {/* Strict 3-Zone Top Bar Contract */}
      {focusedLearning && <header className="flex h-14 shrink-0 items-center gap-3 border-b border-[#174D36]/15 px-3">
        <button type="button" className="min-h-10 rounded-lg bg-[#174D36] px-3 font-semibold text-white" onClick={() => {
          setFarmLearning(false); setAdvancedFarm(false); setFarm3D(preferredFarmExperience() === '3d'); setActiveTab('game');
        }}>← Back to farm</button>
        <span className="font-bold text-[#174D36]">Learning library</span>
      </header>}
      {!immersiveFarm && !focusedLearning && <header className="sticky top-0 z-50 shrink-0 bg-[#F5F2E8]/95 backdrop-blur border-b border-[#174D36]/15 px-3 sm:px-6 h-14 flex items-center justify-between gap-3 sm:gap-6">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          onClick={() => { setActiveTab('game'); setAdvancedFarm(false); setFarm3D(preferredFarmExperience() === '3d'); }}
          aria-label="AgriFarma home — open Farm World"
          className="text-sm sm:text-base font-semibold tracking-tight text-[#174D36] whitespace-nowrap shrink-0 cursor-pointer"
        >
          AgriFarma
        </button>
        <PlayerLanguageSelect />

        {/* Zone 2: Clean single-line navigation links */}
        <nav className="hidden min-w-0 flex-1 items-center justify-center gap-3 overflow-x-auto sm:flex sm:gap-5">
          {NAV_ITEMS.filter(item => farm3D && activeTab === 'game' ? item.id === 'game' : advancedFarm || activeTab !== 'game' || ['game','studio','learn'].includes(item.id)).map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => { if(item.id === 'game') {setFarm3D(preferredFarmExperience() === '3d');setAdvancedFarm(false);} if(item.id === 'studio' && !advancedFarm && activeTab === 'game') setQuickBuild(true); else setActiveTab(item.id); }}
                className={`text-sm font-medium transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 cursor-pointer ${
                  active
                    ? 'text-[#174D36] border-[#5DAA57]'
                    : 'text-[#667368] border-transparent hover:text-[#174D36]'
                }`}
                aria-current={active ? 'page' : undefined}
              >
                {t(navText(item.id))}
              </button>
            );
          })}
        </nav>

        <select
          aria-label="Open app section"
          value={activeTab}
          onChange={(event) => { const tab=event.target.value as TabId; if(tab==='game') {setFarm3D(preferredFarmExperience() === '3d');setAdvancedFarm(false);} if(tab==='studio' && activeTab==='game' && !advancedFarm && !farm3D) setQuickBuild(true); else setActiveTab(tab); }}
          className="sm:hidden min-w-0 max-w-[118px] flex-1 rounded-md border border-[#174D36]/20 bg-white px-2 py-1.5 text-xs font-semibold text-[#174D36]"
        >
          {NAV_ITEMS.filter(item => !farm3D || activeTab !== 'game' || item.id === 'game').map((item) => <option key={item.id} value={item.id}>{t(navText(item.id))}</option>)}
        </select>

        {/* Zone 3: Quick-glance battery & health indicator + Software E-Stop */}
        <div className={activeTab === 'game' && !advancedFarm ? 'hidden' : 'shrink-0 flex items-center gap-2'}>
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
            aria-label={estopActive ? 'Clear software emergency stop' : 'Activate software emergency stop'}
            title="Latches or clears the rover software emergency stop."
            className={`px-2 sm:px-4 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
              estopActive
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                : 'bg-[#B9473F] hover:bg-[#9F3933] text-white'
            }`}
          >
            {estopActive ? (
              <>
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Clear E-Stop</span>
              </>
            ) : (
              <>
                <OctagonAlert className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Software E-Stop</span>
              </>
            )}
          </button>
        </div>
      </header>}

      {!immersiveFarm && !focusedLearning && <div className="shrink-0">
        <CareerProgressionBar
          compact={activeTab === 'game' && !advancedFarm}
          onLogEvent={appendLog}
          onOpenTask={(destination) => setActiveTab(destination === 'studio' ? 'studio' : cloudFieldReady ? 'verified-field' : 'game')}
          onOpenWorkshops={() => { setOpenLearnWorkshops(true); setActiveTab('learn'); }}
          onSelectFieldCrop={(fieldId) => {
            setFarm3D(false);
            setActiveTab('game');
            window.setTimeout(() => {
              window.dispatchEvent(
                new CustomEvent('agrifarma-select-field', { detail: { fieldId } })
              );
            }, 60);
          }}
        />
      </div>}

      {quickBuild && <Suspense fallback={<LabLoading />}><QuickBuild onClose={()=>setQuickBuild(false)} onOpenStudio={()=>{setQuickBuild(false);setActiveTab('studio');}} onTryRover={()=>{setQuickBuild(false);setAdvancedFarm(true);setActiveTab('game');}} /></Suspense>}
      {/* Main Content: load each lab only when it is first opened. */}
      {activeTab === 'game' && !advancedFarm && farm3D ? <Suspense fallback={<LabLoading />}><Farm3D onOpenLearn={()=>{setFarmLearning(true);setActiveTab('learn');}} onUseLight={()=>chooseFarm3D(false)} /></Suspense> : activeTab === 'game' && !advancedFarm && !legacyVillage ? <Suspense fallback={<LabLoading />}><SharedFarm onPlay3D={()=>chooseFarm3D(true)} onLearn={()=>{setFarmLearning(true);setActiveTab('learn');}} onLegacy={()=>setLegacyVillage(true)} /></Suspense> : activeTab === 'game' && !advancedFarm ? <main className="flex-1 min-h-0"><button className="m-2 rounded-lg bg-[#e5e9d6] px-3 py-2 font-bold" onClick={()=>setLegacyVillage(false)}>Return to shared farm</button><Suspense fallback={<LabLoading />}><FarmVillage onPlay3D={()=>chooseFarm3D(true)} onBuild={()=>setQuickBuild(true)} onSimulator={()=>setAdvancedFarm(true)} onCareer={()=>window.dispatchEvent(new Event('agrifarma-open-career-modal'))} onMarket={()=>window.dispatchEvent(new Event('agrifarma-open-market-modal'))} onCloud={()=>setActiveTab('verified-field')} /></Suspense></main> : !sharedFleetSimulator ? simulatorLoadError ? (
        <main className="flex min-h-[50vh] flex-col items-center justify-center gap-3 px-4 text-center" role="alert">
          <p className="text-sm text-rose-800">The simulator could not load. Check your connection and try again.</p>
          <button type="button" onClick={() => setSimulatorRetry((attempt) => attempt + 1)} className="rounded-lg bg-[#174D36] px-4 py-2 text-sm font-semibold text-white hover:bg-[#216343]">Retry loading</button>
        </main>
      ) : <LabLoading /> : <Suspense fallback={<LabLoading />}>
      {activeTab === 'game' ? (
        <main className="flex flex-1 min-h-0 w-full flex-col overflow-hidden">
          <button className="shrink-0 bg-[#174D36] px-3 py-2 text-sm font-semibold text-white" onClick={()=>setAdvancedFarm(false)}>Return to Farm Village</button>
          {cloudFieldReady && <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-950">
            <span>Cloud career rewards are available in Verified Field.</span>
            <button type="button" onClick={() => setActiveTab('verified-field')} className="rounded-md bg-emerald-800 px-3 py-1.5 font-semibold text-white">Open Verified Field</button>
          </div>}
          {!cloudFieldReady && <details ref={plannerDetails} className="shrink-0 max-h-[35vh] overflow-y-auto border-b border-emerald-200 bg-emerald-50 px-3 py-1">
            <summary className="cursor-pointer text-sm font-semibold text-emerald-950">{t('planner')}</summary>
            <CropPlanner mode="local" plotId={localPlot} cropId={localCrop} onSelectLocalCrop={selectLocalCrop}
              onSelectLocalPlot={id=>{
                setLocalPlot(id);
                const batch=careerEconomyStore.getSnapshot().career.cropBatches[id];
                selectLocalCrop((batch?.cropId as CropFieldId | undefined) ?? localCrop);
              }} />
          </details>}
          <details ref={guideDetails} className="shrink-0 max-h-[35vh] overflow-y-auto border-b border-emerald-200 bg-white px-3 py-1 text-sm">
            <summary className="cursor-pointer font-semibold text-emerald-950">{t('guide')}</summary>
            <ol className="list-decimal space-y-1 py-2 pl-6">
              <li>{t('guide1')}</li><li>{t('guide2')}</li><li>{t('guide3')}</li>
            </ol>
            <div className="flex flex-wrap gap-2 pb-2">
              {!cloudFieldReady && <button type="button" className="min-h-11 rounded-md border border-emerald-700 bg-emerald-50 px-3 py-2 font-semibold text-emerald-950 focus-visible:outline-2 focus-visible:outline-offset-2" onClick={openPlannerFromGuide}>{t('planner')}</button>}
              <button type="button" className="min-h-11 rounded-md border border-emerald-200 px-3 py-2 focus-visible:outline-2 focus-visible:outline-offset-2" onClick={()=>window.dispatchEvent(new Event('agrifarma-open-market-modal'))}>{t('market')}</button>
              <button type="button" className="min-h-11 rounded-md border border-emerald-200 px-3 py-2 focus-visible:outline-2 focus-visible:outline-offset-2" onClick={()=>window.dispatchEvent(new Event('agrifarma-open-career-modal'))}>{t('career')}</button>
            </div>
          </details>
          <div className="flex-1 min-h-0 overflow-hidden">
          <Rover3DGame
            localPlotId={localPlot}
            initialFieldCrop={localCrop}
            estopActive={estopActive}
            eventLog={eventLog}
            onLogEvent={appendLog}
            onClearLog={() =>
              setEventLog([`[${new Date().toLocaleTimeString()}] [Log] Cleared.`])
            }
            sharedFleetSimulator={sharedFleetSimulator}
            onOpenNavigation={() => setActiveTab('navigation')}
            onOpenControlCenter={() => setActiveTab('control-center')}
          />
          </div>
        </main>
      ) : activeTab === 'studio' ? (
        <main className="flex-1 min-h-0 w-full overflow-hidden">
          <RoverEngineeringShop
            fullStudio
            sharedFleetSimulator={sharedFleetSimulator}
            onLogEvent={appendLog}
            onDeployCustomToFarm={() => setActiveTab('game')}
          />
        </main>
      ) : (
        <main className="flex-1 min-h-0 w-full max-w-[1440px] mx-auto overflow-y-auto px-4 sm:px-6 py-6 space-y-6">
          {activeTab === 'control-center' && (
            <ControlCenterView
              estopActive={estopActive}
              sharedFleetSimulator={sharedFleetSimulator}
              onLogEvent={appendLog}
              onOpenSimulationLab={() => setActiveTab('game')}
            />
          )}
          {activeTab === 'models' && <ModelLabPanel onOpenStudio={() => setActiveTab('studio')} />}
          {activeTab === 'verified-field' && <VerifiedFieldLab />}
          {activeTab === 'learn' && <LearnExploreView startWithWorkshops={openLearnWorkshops} onOpenModelLab={() => {setFarmLearning(false);setActiveTab('models');}} onOpenLab={tab => {setFarmLearning(false);setActiveTab(tab);}} />}
          {activeTab === 'navigation' && (
            <NavigationWorkbench
              estopActive={estopActive}
              sharedFleetSimulator={sharedFleetSimulator}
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
      </Suspense>}
      <PrivacyFooter />
      <OfflineIndicator />
      {!(activeTab==='game' && !advancedFarm && !farm3D && !legacyVillage) && <GamepadDialogNavigator />}
    </div>
    </ErrorBoundary>
  );
}
