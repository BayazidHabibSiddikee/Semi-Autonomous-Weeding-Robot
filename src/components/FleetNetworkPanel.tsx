import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Cpu,
  Gamepad2,
  LockKeyhole,
  RadioTower,
  RefreshCw,
  ShieldCheck,
  Sprout,
  WifiOff,
  X,
} from 'lucide-react';
import {
  FleetDigitalTwinSimulator,
  FleetDigitalTwinSnapshot,
} from '../game/fleetNetworkSimulator';
import { D3FleetTopologyGraph } from './D3FleetTopologyGraph';

type FleetNode = {
  device_id: string;
  sequence: number;
  online: boolean;
  age_s: number;
  link_mode?: 'direct' | 'mesh' | 'offline';
  next_hop?: string | null;
  hop_count?: number;
  is_supervisory?: boolean;
  payload: Record<string, unknown>;
};

export type FleetSnapshot = {
  ok: boolean;
  security: string;
  configured_devices: string[];
  online_devices: number;
  direct_devices?: number;
  mesh_devices?: number;
  offline_devices?: number;
  gateway_failed?: boolean;
  mesh_enabled?: boolean;
  nodes: FleetNode[];
  rejected_packets: number;
  sensors?: FleetDigitalTwinSnapshot['sensors'];
  radio?: {
    configured: boolean;
    connected: boolean;
    transport?: string;
    latency_ms?: number;
    jitter_ms?: number;
    packet_loss?: number;
    range_m?: number;
    interference_db?: number;
    dropped_frames?: number;
    mesh_forwarded_frames?: number;
    port?: string;
    baudrate?: number;
    rx_frames?: number;
    tx_frames?: number;
    last_error?: string | null;
  };
};

interface Props {
  open: boolean;
  onClose: () => void;
  onSnapshot?: (snapshot: FleetSnapshot | null) => void;
  show3DLabels?: boolean;
  onToggle3DLabels?: () => void;
  externalSimulator?: FleetDigitalTwinSimulator;
}

type PanelTab = 'topology' | 'fleet' | 'radio' | 'sensors' | 'security';

export const FleetNetworkPanel: React.FC<Props> = ({
  open,
  onClose,
  onSnapshot,
  show3DLabels = true,
  onToggle3DLabels,
  externalSimulator,
}) => {
  const [mode, setMode] = useState<'sim' | 'gateway'>('sim');
  const [tab, setTab] = useState<PanelTab>('topology');
  const simRef = useRef<FleetDigitalTwinSimulator | null>(null);
  if (externalSimulator) {
    simRef.current = externalSimulator;
  } else if (!simRef.current) {
    simRef.current = new FleetDigitalTwinSimulator();
  }

  const [simSnap, setSimSnap] = useState<FleetDigitalTwinSnapshot>(() =>
    simRef.current!.getSnapshot()
  );

  // Configurable radio controls state mirrored from simulator
  const [latencyMs, setLatencyMs] = useState(45);
  const [jitterMs, setJitterMs] = useState(12);
  const [packetLossPct, setPacketLossPct] = useState(2);
  const [rangeM, setRangeM] = useState(1200);
  const [interferenceDb, setInterferenceDb] = useState(0);
  const [meshEnabled, setMeshEnabled] = useState(true);
  const [gatewayFailed, setGatewayFailed] = useState(false);

  // Pi Gateway LAN mode state
  const [baseUrl, setBaseUrl] = useState('http://127.0.0.1:8000');
  const [token, setToken] = useState('');
  const [connected, setConnected] = useState(false);
  const [gatewaySnapshot, setGatewaySnapshot] = useState<FleetSnapshot | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Sync simulator config whenever sliders/toggles change
  useEffect(() => {
    const sim = simRef.current;
    if (!sim) return;
    sim.config.latencyMs = latencyMs;
    sim.config.jitterMs = jitterMs;
    sim.config.packetLoss = packetLossPct / 100;
    sim.config.rangeM = rangeM;
    sim.config.interferenceDb = interferenceDb;
    sim.config.meshEnabled = meshEnabled;
    sim.config.gatewayFailed = gatewayFailed;
  }, [latencyMs, jitterMs, packetLossPct, rangeM, interferenceDb, meshEnabled, gatewayFailed]);

  // Step the living digital twin simulator only while Fleet Network is open (and clear when closed)
  useEffect(() => {
    if (!open) {
      onSnapshot?.(null);
      return;
    }

    if (mode === 'sim') {
      const sim = simRef.current!;
      const initial = sim.getSnapshot();
      setSimSnap(initial);
      onSnapshot?.(initial);

      let lastTs = performance.now();
      const timer = setInterval(() => {
        const now = performance.now();
        const dt = (now - lastTs) / 1000;
        lastTs = now;
        if (!externalSimulator) {
          sim.step(dt);
        }
        const snap = sim.getSnapshot();
        setSimSnap(snap);
        onSnapshot?.(snap);
      }, 220);

      return () => clearInterval(timer);
    }

    if (!connected || !token.trim() || !baseUrl.trim()) return;
    let alive = true;
    const poll = async () => {
      try {
        setLoading(true);
        const response = await fetch(`${baseUrl.trim().replace(/\/+$/, '')}/fleet/status`, {
          headers: { Authorization: `Bearer ${token.trim()}` },
        });
        if (!response.ok) {
          const detail = await response.text();
          throw new Error(`Gateway HTTP ${response.status}: ${detail.slice(0, 160)}`);
        }
        const data = (await response.json()) as FleetSnapshot;
        if (!alive) return;
        setGatewaySnapshot(data);
        onSnapshot?.(data);
        setError('');
      } catch (err) {
        if (!alive) return;
        setError(err instanceof Error ? err.message : 'Unable to reach fleet gateway');
      } finally {
        if (alive) setLoading(false);
      }
    };

    void poll();
    const timer = setInterval(() => {
      void poll();
    }, 2500);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [open, mode, connected, baseUrl, token, onSnapshot]);

  if (!open) return null;

  const activeSnap: FleetSnapshot | null = mode === 'sim' ? simSnap : gatewaySnapshot;
  const radio = activeSnap?.radio;

  const refreshSimImmediately = () => {
    const snap = simRef.current!.getSnapshot();
    setSimSnap(snap);
    onSnapshot?.(snap);
  };

  return (
    <section className="absolute top-16 right-4 z-40 w-[min(430px,calc(100vw-2rem))] max-h-[min(82vh,740px)] overflow-y-auto rounded-xl border border-white/15 bg-[#101a16]/96 p-4 text-white shadow-2xl pointer-events-auto">
      <header className="mb-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <RadioTower className="h-4 w-4 text-emerald-300" />
          <div>
            <h2 className="text-sm font-semibold">LoRa Fleet & Sensor Twin (12 Rovers)</h2>
            <p className="text-[10px] text-slate-400">
              EEE 3287 · 2 × 1.5 km Farm · E22-900T22S Mesh + 50 IoT Sensors
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close fleet network panel"
          className="rounded-md p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </header>

      {/* Source Switcher: Digital Twin Simulator vs. Real Pi Gateway LAN */}
      <div className="grid grid-cols-2 gap-1 rounded-lg bg-white/10 p-1 mb-3">
        <button
          type="button"
          onClick={() => {
            setMode('sim');
            setError('');
          }}
          className={`rounded-md py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
            mode === 'sim' ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:text-white'
          }`}
        >
          Live Fleet Sim (12 + 50)
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('gateway');
            setConnected(false);
            setGatewaySnapshot(null);
            onSnapshot?.(null);
          }}
          className={`rounded-md py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
            mode === 'gateway' ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:text-white'
          }`}
        >
          Pi Gateway LAN
        </button>
      </div>

      {mode === 'gateway' ? (
        <div className="space-y-3">
          <div className="space-y-2 rounded-lg border border-white/10 bg-white/[0.04] p-3">
            <label className="block text-[10px] font-medium text-slate-300">
              Pi gateway URL
              <input
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                spellCheck={false}
                className="mt-1 w-full rounded-md border border-white/15 bg-[#1c2923] px-2.5 py-2 text-xs text-white outline-none focus:border-emerald-400"
                placeholder="http://192.168.4.1:8000"
              />
            </label>
            <label className="block text-[10px] font-medium text-slate-300">
              Pi API bearer token
              <input
                value={token}
                onChange={(e) => setToken(e.target.value)}
                type="password"
                autoComplete="off"
                className="mt-1 w-full rounded-md border border-white/15 bg-[#1c2923] px-2.5 py-2 text-xs text-white outline-none focus:border-emerald-400"
                placeholder="PI_API_TOKEN"
              />
            </label>
            <button
              type="button"
              onClick={() => {
                setConnected((v) => !v);
                setError('');
                if (connected) {
                  setGatewaySnapshot(null);
                  onSnapshot?.(null);
                }
              }}
              disabled={!token.trim() || !baseUrl.trim()}
              className="flex w-full items-center justify-center gap-2 rounded-md bg-emerald-600 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
            >
              {connected ? 'Disconnect gateway' : 'Connect gateway'}
              <LockKeyhole className="h-3.5 w-3.5" />
            </button>
            <p className="text-[9px] leading-relaxed text-amber-200/80">
              Connects to `Navigation/src/pi_server.py` on a trusted LAN/VPN.
            </p>
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-md border border-rose-400/30 bg-rose-500/10 p-2 text-[10px] leading-relaxed text-rose-200"
            >
              {error}
            </p>
          )}

          {gatewaySnapshot && (
            <div className="space-y-2">
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-lg bg-white/[0.06] p-2">
                  <p className="text-[9px] text-slate-400">Online</p>
                  <p className="mt-1 text-lg font-semibold text-emerald-300">
                    {gatewaySnapshot.online_devices}
                  </p>
                </div>
                <div className="rounded-lg bg-white/[0.06] p-2">
                  <p className="text-[9px] text-slate-400">Configured</p>
                  <p className="mt-1 text-lg font-semibold">
                    {gatewaySnapshot.configured_devices.length}
                  </p>
                </div>
                <div className="rounded-lg bg-white/[0.06] p-2">
                  <p className="text-[9px] text-slate-400">Rejected</p>
                  <p className="mt-1 text-lg font-semibold text-amber-300">
                    {gatewaySnapshot.rejected_packets}
                  </p>
                </div>
              </div>
              <D3FleetTopologyGraph snapshot={gatewaySnapshot} compact />
              {gatewaySnapshot.nodes.map((node) => (
                <article
                  key={node.device_id}
                  className="rounded-lg border border-white/10 bg-white/[0.04] p-2.5 text-[10px]"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white">{node.device_id}</span>
                    <span className={node.online ? 'text-emerald-300' : 'text-rose-300'}>
                      {node.online ? 'ONLINE' : 'OFFLINE'}
                    </span>
                  </div>
                  <div className="mt-1 text-slate-400">
                    Seq {node.sequence} · Age {node.age_s}s ·{' '}
                    {String(node.payload.state ?? 'UNKNOWN')}
                    {node.payload.battery_pct !== undefined
                      ? ` · Bat ${String(node.payload.battery_pct)}%`
                      : ''}
                  </div>
                </article>
              ))}
              {loading && <p className="text-[9px] text-slate-400">Refreshing…</p>}
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Summary KPI Strip */}
          <div className="grid grid-cols-4 gap-1.5 mb-3">
            <div className="rounded-lg bg-white/[0.06] p-2">
              <p className="text-[9px] text-slate-400">Rovers</p>
              <p className="mt-0.5 text-sm font-semibold text-emerald-300 tabular-nums">
                {simSnap.online_devices}/12
              </p>
              <p className="text-[8.5px] text-slate-400">
                {simSnap.direct_devices} dir · {simSnap.mesh_devices} mesh
              </p>
            </div>
            <div className="rounded-lg bg-white/[0.06] p-2">
              <p className="text-[9px] text-slate-400">Sensors</p>
              <p className="mt-0.5 text-sm font-semibold text-cyan-300 tabular-nums">
                {simSnap.sensors.online}/50
              </p>
              <p className="text-[8.5px] text-slate-400">
                {simSnap.sensors.avg_moisture_pct}% moist
              </p>
            </div>
            <div className="rounded-lg bg-white/[0.06] p-2">
              <p className="text-[9px] text-slate-400">Teleop RTT</p>
              <p
                className={`mt-0.5 text-sm font-semibold tabular-nums ${
                  simSnap.teleop.within_target ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {simSnap.teleop.last_rtt_ms}ms
              </p>
              <p className="text-[8.5px] text-slate-400">Target ≤150ms</p>
            </div>
            <div className="rounded-lg bg-white/[0.06] p-2">
              <p className="text-[9px] text-slate-400">Rejected</p>
              <p className="mt-0.5 text-sm font-semibold text-amber-300 tabular-nums">
                {simSnap.rejected_packets}
              </p>
              <p className="text-[8.5px] text-slate-400">Drop {radio?.dropped_frames ?? 0}</p>
            </div>
          </div>

          {/* 5-Tab Sub-Navigation */}
          <div className="grid grid-cols-5 gap-1 rounded-lg bg-white/[0.05] p-1 mb-3 text-[10px]">
            {(
              [
                { id: 'topology', label: 'Topology' },
                { id: 'fleet', label: '12 Rovers' },
                { id: 'radio', label: 'Radio' },
                { id: 'sensors', label: '50 Sensors' },
                { id: 'security', label: 'Security' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`rounded-md py-1.5 font-semibold transition-colors cursor-pointer ${
                  tab === item.id
                    ? 'bg-emerald-600/80 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {tab === 'topology' && (
            <div className="space-y-2.5">
              {onToggle3DLabels && (
                <div className="flex items-center justify-between rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[10px]">
                  <span className="text-slate-300">3D Viewport RSSI / SNR Tags</span>
                  <button
                    type="button"
                    onClick={onToggle3DLabels}
                    className={`rounded px-2 py-0.5 font-semibold cursor-pointer transition-colors ${
                      show3DLabels
                        ? 'bg-emerald-600 text-white'
                        : 'bg-white/10 text-slate-300 hover:text-white'
                    }`}
                  >
                    {show3DLabels ? 'Visible in 3D' : 'Hidden in 3D'}
                  </button>
                </div>
              )}
              <D3FleetTopologyGraph snapshot={simSnap} />
            </div>
          )}

          {tab === 'fleet' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[10px] text-slate-400">
                <span>Legend: 🟢 Direct · 🔵 Mesh Hop · 🟡 Supervisory · 🔴 Local Fallback</span>
              </div>
              {simSnap.nodes.map((node) => {
                const p = node.payload;
                const badgeClass =
                  node.link_mode === 'direct'
                    ? 'bg-emerald-500/15 text-emerald-300'
                    : node.link_mode === 'mesh'
                    ? 'bg-cyan-500/15 text-cyan-300'
                    : 'bg-rose-500/15 text-rose-300';
                const linkText =
                  node.link_mode === 'direct'
                    ? 'DIRECT (1 hop)'
                    : node.link_mode === 'mesh'
                    ? `MESH via ${node.next_hop}`
                    : 'OFFLINE (LOCAL)';
                return (
                  <article
                    key={node.device_id}
                    className="rounded-lg border border-white/10 bg-white/[0.04] p-2.5 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-semibold text-white">{node.device_id}</span>
                        {node.is_supervisory && (
                          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-semibold text-amber-300">
                            SUPERVISORY
                          </span>
                        )}
                      </div>
                      <span className={`rounded-full px-2 py-0.5 text-[9px] font-semibold ${badgeClass}`}>
                        {linkText}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-[9.5px] text-slate-300 tabular-nums">
                      <span>State: {p.state}</span>
                      <span>Bat: {p.battery_pct}%</span>
                      <span>Seq: {node.sequence}</span>
                    </div>
                    <div className="flex items-center justify-between text-[9.5px] text-slate-400 tabular-nums pt-1 border-t border-white/10">
                      <span>
                        Farm ({p.farm_coords_m.x}m, {p.farm_coords_m.y}m)
                      </span>
                      <span>
                        RSSI {p.rssi_dbm} dBm · SNR {p.snr_db} dB
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {tab === 'radio' && (
            <div className="space-y-3">
              <div className="rounded-lg border border-white/10 bg-white/[0.04] p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-semibold">
                    <Activity className="h-3.5 w-3.5 text-emerald-300" /> E22-900T22S Radio Controls
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[9px] font-semibold ${
                      gatewayFailed
                        ? 'bg-rose-500/20 text-rose-300'
                        : 'bg-emerald-500/15 text-emerald-300'
                    }`}
                  >
                    {gatewayFailed ? 'GATEWAY DOWN' : meshEnabled ? 'MESH ACTIVE' : 'STAR TOPOLOGY'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setMeshEnabled((v) => !v)}
                    className={`rounded-md py-1.5 px-2 text-[11px] font-semibold border cursor-pointer ${
                      meshEnabled
                        ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-200'
                        : 'border-white/15 bg-white/5 text-slate-300'
                    }`}
                  >
                    {meshEnabled ? 'Mesh Routing: ON' : 'Mesh Routing: OFF'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setGatewayFailed((v) => !v)}
                    className={`rounded-md py-1.5 px-2 text-[11px] font-semibold border flex items-center justify-center gap-1 cursor-pointer ${
                      gatewayFailed
                        ? 'border-rose-400 bg-rose-600 text-white'
                        : 'border-white/15 bg-white/5 text-slate-200 hover:bg-rose-500/20'
                    }`}
                  >
                    <WifiOff className="h-3 w-3" />
                    {gatewayFailed ? 'Restore Gateway' : 'Fail Gateway'}
                  </button>
                </div>

                <label className="block text-[10px] text-slate-300">
                  Gateway Coverage Radius: <span className="font-mono text-emerald-300">{rangeM} m</span> (shrink to test out-of-range & mesh relay)
                  <input
                    type="range"
                    min={250}
                    max={2000}
                    step={50}
                    value={rangeM}
                    onChange={(e) => setRangeM(Number(e.target.value))}
                    className="w-full accent-emerald-400"
                  />
                </label>

                <label className="block text-[10px] text-slate-300">
                  Base Latency: <span className="font-mono text-white">{latencyMs} ms</span> · Jitter ±{jitterMs} ms
                  <input
                    type="range"
                    min={10}
                    max={250}
                    step={5}
                    value={latencyMs}
                    onChange={(e) => setLatencyMs(Number(e.target.value))}
                    className="w-full accent-sky-400"
                  />
                </label>

                <label className="block text-[10px] text-slate-300">
                  Packet Loss: <span className="font-mono text-amber-300">{packetLossPct}%</span>
                  <input
                    type="range"
                    min={0}
                    max={60}
                    step={1}
                    value={packetLossPct}
                    onChange={(e) => setPacketLossPct(Number(e.target.value))}
                    className="w-full accent-amber-400"
                  />
                </label>

                <label className="block text-[10px] text-slate-300">
                  RF Interference / Noise Floor: <span className="font-mono text-rose-300">+{interferenceDb} dB</span>
                  <input
                    type="range"
                    min={0}
                    max={20}
                    step={1}
                    value={interferenceDb}
                    onChange={(e) => setInterferenceDb(Number(e.target.value))}
                    className="w-full accent-rose-400"
                  />
                </label>

                <div className="grid grid-cols-3 gap-2 pt-1 border-t border-white/10 text-[9.5px] text-slate-300 tabular-nums">
                  <span>RX: {radio?.rx_frames ?? 0}</span>
                  <span>Mesh Relays: {radio?.mesh_forwarded_frames ?? 0}</span>
                  <span>Dropped: {radio?.dropped_frames ?? 0}</span>
                </div>
              </div>
            </div>
          )}

          {tab === 'sensors' && (
            <div className="space-y-3">
              <div className="rounded-lg border border-white/10 bg-white/[0.04] p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-semibold">
                    <Sprout className="h-3.5 w-3.5 text-emerald-300" /> 50 Soil & Climate Sensors
                  </span>
                  <span className="text-[10px] font-mono text-cyan-300">
                    {simSnap.sensors.online} / 50 Reporting
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-[10px]">
                  <div className="rounded bg-white/[0.05] p-2">
                    <span className="text-slate-400">Avg Moisture</span>
                    <div className="font-semibold text-sky-300 text-sm mt-0.5">
                      {simSnap.sensors.avg_moisture_pct}%
                    </div>
                  </div>
                  <div className="rounded bg-white/[0.05] p-2">
                    <span className="text-slate-400">Avg Soil Temp</span>
                    <div className="font-semibold text-amber-300 text-sm mt-0.5">
                      {simSnap.sensors.avg_soil_temp_c}°C
                    </div>
                  </div>
                  <div className="rounded bg-white/[0.05] p-2">
                    <span className="text-slate-400">Avg Humidity</span>
                    <div className="font-semibold text-emerald-300 text-sm mt-0.5">
                      {simSnap.sensors.avg_humidity_pct}%
                    </div>
                  </div>
                </div>

                {/* 50 Sensor Matrix */}
                <div className="grid grid-cols-10 gap-1 pt-1">
                  {simSnap.sensors.items.map((s) => (
                    <div
                      key={s.sensorId}
                      title={`${s.sensorId}: ${s.moisturePct}% moisture, ${s.soilTempC}°C${
                        s.relayedVia ? ` (relayed via ${s.relayedVia})` : ''
                      }`}
                      className={`h-5 rounded flex items-center justify-center text-[8px] font-mono ${
                        !s.online
                          ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                          : s.relayedVia
                          ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/40'
                          : 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/30'
                      }`}
                    >
                      {s.sensorId.replace('sns-', '')}
                    </div>
                  ))}
                </div>
                <p className="text-[9px] text-slate-400">
                  Green = direct to gateway · Cyan = relayed via nearby rover · Red = out of range
                </p>
              </div>
            </div>
          )}

          {tab === 'security' && (
            <div className="space-y-3">
              {/* Supervisory Teleoperation (150ms Target) */}
              <div className="rounded-lg border border-white/10 bg-white/[0.04] p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-semibold">
                    <Gamepad2 className="h-3.5 w-3.5 text-amber-300" /> Supervisory Teleop (3 km Link)
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[9px] font-semibold ${
                      simSnap.teleop.within_target
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-rose-500/20 text-rose-300'
                    }`}
                  >
                    {simSnap.teleop.last_rtt_ms} ms ·{' '}
                    {simSnap.teleop.within_target ? 'PASS ≤150ms' : 'OVER 150ms'}
                  </span>
                </div>
                <p className="text-[9.5px] text-slate-400">
                  Target robot: <strong className="text-amber-300">rover-01</strong> · Last cmd:{' '}
                  {simSnap.teleop.last_command}
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['STATUS_PING', 'NUDGE_COURSE', 'HOLD_POSITION'] as const).map((cmd) => (
                    <button
                      key={cmd}
                      type="button"
                      onClick={() => {
                        simRef.current!.sendSupervisoryTeleop(cmd);
                        refreshSimImmediately();
                      }}
                      className="rounded bg-amber-500/20 border border-amber-400/40 py-1.5 text-[9.5px] font-semibold text-amber-200 hover:bg-amber-500/30 cursor-pointer"
                    >
                      {cmd.replace('_', ' ')}
                    </button>
                  ))}
                </div>
              </div>

              {/* AES-256-GCM + HMAC-SHA256 Security Audit & Attack Simulation */}
              <div className="rounded-lg border border-white/10 bg-white/[0.04] p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-semibold">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" /> AES-256-GCM + HMAC Security
                  </span>
                  <span className="text-[9.5px] font-mono text-amber-300">
                    Rejected: {simSnap.rejected_packets}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      simRef.current!.triggerReplayAttack();
                      refreshSimImmediately();
                    }}
                    className="rounded bg-rose-500/20 border border-rose-400/40 py-1.5 px-1 text-[9.5px] font-semibold text-rose-200 hover:bg-rose-500/30 cursor-pointer"
                  >
                    Replay Attack
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      simRef.current!.triggerAuthFailure();
                      refreshSimImmediately();
                    }}
                    className="rounded bg-rose-500/20 border border-rose-400/40 py-1.5 px-1 text-[9.5px] font-semibold text-rose-200 hover:bg-rose-500/30 cursor-pointer"
                  >
                    Bad Auth Key
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      simRef.current!.triggerBlockedMotionCommand();
                      refreshSimImmediately();
                    }}
                    className="rounded bg-amber-500/20 border border-amber-400/40 py-1.5 px-1 text-[9.5px] font-semibold text-amber-200 hover:bg-amber-500/30 cursor-pointer"
                  >
                    Motor Cmd Block
                  </button>
                </div>
                <div className="max-h-36 overflow-y-auto space-y-1 pt-1 border-t border-white/10 font-mono text-[9px]">
                  {simSnap.audit_log.map((entry) => (
                    <div
                      key={entry.id}
                      className={`rounded px-2 py-1 ${
                        entry.kind === 'OK'
                          ? 'bg-emerald-500/10 text-emerald-200'
                          : entry.kind === 'TELEOP'
                          ? 'bg-sky-500/10 text-sky-200'
                          : 'bg-rose-500/15 text-rose-200'
                      }`}
                    >
                      [{entry.time}] {entry.kind}: {entry.message}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          <p className="mt-3 break-words text-[9px] leading-relaxed text-slate-400 flex items-start gap-1.5">
            <Cpu className="h-3 w-3 shrink-0 mt-0.5 text-emerald-400" />
            <span>{simSnap.security}</span>
          </p>
        </>
      )}

      <div className="mt-2.5 flex items-center gap-1.5 text-[9px] text-slate-500">
        <RefreshCw className="h-3 w-3" />
        <span>
          {mode === 'sim'
            ? 'Simulated LoRa network & 50 sensors active only while Fleet Network is open.'
            : 'Polling authenticated Pi gateway every 2.5 s.'}
        </span>
      </div>
    </section>
  );
};
