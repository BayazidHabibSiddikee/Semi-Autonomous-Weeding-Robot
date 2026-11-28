import React, { useCallback, useState } from 'react';
import { OctagonAlert, RotateCcw, Terminal } from 'lucide-react';
import { NavigationWorkbench } from './components/NavigationWorkbench';
import { WeedVisionView } from './components/WeedVisionView';
import { Rover3DGame } from './components/Rover3DGame';
import { ErrorBoundary } from './components/ErrorBoundary';

type TabId = 'game' | 'navigation' | 'vision';

const NAV_ITEMS: Array<{ id: TabId; label: string }> = [
  { id: 'game', label: '3D Rover Game' },
  { id: 'navigation', label: 'Navigation' },
  { id: 'vision', label: 'Weed Vision' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('game');
  const [estopActive, setEstopActive] = useState<boolean>(false);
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
    <div className="min-h-screen bg-[#F7FAF8] text-slate-900 flex flex-col">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-50 bg-white border-b border-emerald-900/10 px-6 h-14 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          onClick={() => setActiveTab('game')}
          className="text-base font-semibold tracking-tight text-emerald-950 whitespace-nowrap shrink-0 cursor-pointer"
        >
          AgriRover 3D
        </button>

        {/* Zone 2: Clean single-line navigation links */}
        <nav className="flex items-center gap-6 overflow-x-auto">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`text-sm font-medium transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 cursor-pointer ${
                  active
                    ? 'text-emerald-700 border-emerald-600'
                    : 'text-slate-600 border-transparent hover:text-emerald-800'
                }`}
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
                : 'bg-rose-600 hover:bg-rose-700 text-white'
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

      {/* Main Content */}
      {activeTab === 'game' ? (
        <main className="flex-1 w-full">
          <Rover3DGame
            estopActive={estopActive}
            eventLog={eventLog}
            onLogEvent={appendLog}
            onClearLog={() =>
              setEventLog([`[${new Date().toLocaleTimeString()}] [Log] Cleared.`])
            }
          />
        </main>
      ) : (
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-6 py-6 space-y-6">
          {activeTab === 'navigation' && (
            <NavigationWorkbench estopActive={estopActive} onLogEvent={appendLog} />
          )}
          {activeTab === 'vision' && (
            <WeedVisionView mode="vision" estopActive={estopActive} onLogEvent={appendLog} />
          )}

          {/* Shared Event Console */}
          <section className="bg-white border border-emerald-900/10 rounded-lg p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs font-mono text-slate-700">
                <Terminal className="w-4 h-4 text-emerald-600" />
                <span>Mission Event Log</span>
              </div>
              <button
                onClick={() => setEventLog([`[${new Date().toLocaleTimeString()}] [Log] Cleared.`])}
                className="text-xs text-slate-500 hover:text-emerald-700 cursor-pointer"
              >
                Clear
              </button>
            </div>
            <div className="bg-[#F4F8F5] border border-emerald-900/10 rounded p-3 h-28 overflow-y-auto font-mono text-xs text-slate-700 space-y-1">
              {eventLog.map((line, i) => (
                <div key={i} className="leading-relaxed">
                  {line}
                </div>
              ))}
            </div>
          </section>
        </main>
      )}
    </div>
    </ErrorBoundary>
  );
}
