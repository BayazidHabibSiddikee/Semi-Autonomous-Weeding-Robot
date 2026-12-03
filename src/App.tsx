import React, { Suspense, lazy, useCallback, useRef, useState } from 'react';
import { OctagonAlert, RotateCcw, Terminal } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FleetDigitalTwinSimulator } from './game/fleetNetworkSimulator';

const NavigationWorkbench = lazy(() => import('./components/NavigationWorkbench').then((module) => ({ default: module.NavigationWorkbench })));
const WeedVisionView = lazy(() => import('./components/WeedVisionView').then((module) => ({ default: module.WeedVisionView })));
const Rover3DGame = lazy(() => import('./components/Rover3DGame').then((module) => ({ default: module.Rover3DGame })));
const ControlCenterView = lazy(() => import('./components/ControlCenterView').then((module) => ({ default: module.ControlCenterView })));
const LearnExploreView = lazy(() => import('./components/LearnExploreView').then((module) => ({ default: module.LearnExploreView })));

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

type TabId = 'game' | 'control-center' | 'learn' | 'navigation' | 'vision';

const NAV_ITEMS: Array<{ id: TabId; label: string }> = [
  { id: 'game', label: 'Simulation Lab' },
  { id: 'control-center', label: 'Control Center' },
  { id: 'learn', label: 'Learn & Explore' },
  { id: 'navigation', label: 'Engineering Lab' },
  { id: 'vision', label: 'Vision Lab' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('game');
  const [estopActive, setEstopActive] = useState<boolean>(false);
  const sharedFleetSimRef = useRef<FleetDigitalTwinSimulator>(new FleetDigitalTwinSimulator());
  const [eventLog, setEventLog] = useState<string[]>([
    '[3D Game] Interactive agricultural rover assembly & field mission ready.',
    '[Navigation] Client-side autonomous weeding simulator, 2D D3 field map, weather & sensor diagnostics active.',
  ]);

  const appendLog = useCallback((msg: string) => {
    const ts = new Date().toLocaleTimeString();
    setEventLog((prev) => [`[${ts}] ${msg}`, ...prev.slice(0, 19)]);
  }, []);

  const toggleEstop = () => {
    if (!estopActive) {
      setEstopActive(true);
      appendLog('[SAFETY] Software E-Stop latched — rover motion halted.');
    } else {
      setEstopActive(false);
      appendLog('[SAFETY] Software E-Stop cleared — simulation ready.');
    }
  };

  return (
    <ErrorBoundary>
    <div className="min-h-screen bg-[#F5F2E8] text-[#17211D] flex flex-col">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-50 bg-[#F5F2E8]/95 backdrop-blur border-b border-[#174D36]/15 px-3 sm:px-6 h-14 flex items-center justify-between gap-3 sm:gap-6">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          onClick={() => setActiveTab('game')}
          aria-label="Weeding Rover home — open Simulation Lab"
          className="text-sm sm:text-base font-semibold tracking-tight text-[#174D36] whitespace-nowrap shrink-0 cursor-pointer"
        >
          WEEDING ROVER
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

        {/* Zone 3: 1 primary action (Software E-Stop) */}
        <div className="shrink-0">
          <button
            onClick={toggleEstop}
            title="Latches or clears the rover software emergency stop."
            className={`px-4 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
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
          {activeTab === 'learn' && <LearnExploreView />}
          {activeTab === 'navigation' && (
            <NavigationWorkbench
              estopActive={estopActive}
              sharedFleetSimulator={sharedFleetSimRef.current}
              onLogEvent={appendLog}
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
    </div>
    </ErrorBoundary>
  );
}
