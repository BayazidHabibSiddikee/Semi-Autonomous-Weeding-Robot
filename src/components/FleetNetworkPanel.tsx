import React, { useEffect, useState } from 'react';
import { Activity, LockKeyhole, RadioTower, RefreshCw, X } from 'lucide-react';

type FleetNode = {
  device_id: string;
  sequence: number;
  online: boolean;
  age_s: number;
  payload: Record<string, unknown>;
};

export type FleetSnapshot = {
  ok: boolean;
  security: string;
  configured_devices: string[];
  online_devices: number;
  nodes: FleetNode[];
  rejected_packets: number;
  radio?: {
    configured: boolean;
    connected: boolean;
    transport?: string;
    latency_ms?: number;
    jitter_ms?: number;
    packet_loss?: number;
    range_m?: number;
    dropped_frames?: number;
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
}

export const FleetNetworkPanel: React.FC<Props> = ({ open, onClose, onSnapshot }) => {
  const [baseUrl, setBaseUrl] = useState('http://192.168.4.1:8000');
  const [token, setToken] = useState('');
  const [connected, setConnected] = useState(false);
  const [snapshot, setSnapshot] = useState<FleetSnapshot | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || !connected || !token.trim() || !baseUrl.trim()) return;
    let alive = true;
    let timer: ReturnType<typeof setInterval> | undefined;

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
        const data = await response.json() as FleetSnapshot;
        if (!alive) return;
        setSnapshot(data);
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
    timer = setInterval(() => { void poll(); }, 2500);
    return () => {
      alive = false;
      if (timer) clearInterval(timer);
    };
  }, [open, connected, baseUrl, token, onSnapshot]);

  if (!open) return null;

  const radio = snapshot?.radio;
  return (
    <section className="absolute top-16 right-4 z-40 w-[min(390px,calc(100vw-2rem))] max-h-[min(76vh,680px)] overflow-y-auto rounded-xl border border-white/15 bg-[#101a16]/95 p-4 text-white shadow-2xl backdrop-blur pointer-events-auto">
      <header className="mb-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <RadioTower className="h-4 w-4 text-emerald-300" />
          <div>
            <h2 className="text-sm font-semibold">Fleet Network</h2>
            <p className="text-[10px] text-slate-400">Pi gateway · authenticated status</p>
          </div>
        </div>
        <button type="button" onClick={onClose} aria-label="Close fleet network panel" className="rounded-md p-1.5 text-slate-400 hover:bg-white/10 hover:text-white">
          <X className="h-4 w-4" />
        </button>
      </header>

      <div className="space-y-2 rounded-lg border border-white/10 bg-white/[0.04] p-3">
        <label className="block text-[10px] font-medium text-slate-300">
          Pi gateway URL
          <input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} spellCheck={false} className="mt-1 w-full rounded-md border border-white/15 bg-[#1c2923] px-2.5 py-2 text-xs text-white outline-none focus:border-emerald-400" placeholder="http://192.168.4.1:8000" />
        </label>
        <label className="block text-[10px] font-medium text-slate-300">
          Pi API bearer token
          <input value={token} onChange={(e) => setToken(e.target.value)} type="password" autoComplete="off" className="mt-1 w-full rounded-md border border-white/15 bg-[#1c2923] px-2.5 py-2 text-xs text-white outline-none focus:border-emerald-400" placeholder="PI_API_TOKEN" />
        </label>
        <button type="button" onClick={() => { setConnected((v) => !v); setError(''); if (connected) { setSnapshot(null); onSnapshot?.(null); } }} disabled={!token.trim() || !baseUrl.trim()} className="flex w-full items-center justify-center gap-2 rounded-md bg-emerald-600 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-40">
          {connected ? 'Disconnect gateway' : 'Connect gateway'}
          <LockKeyhole className="h-3.5 w-3.5" />
        </button>
        <p className="text-[9px] leading-relaxed text-amber-200/80">Use on a trusted LAN or VPN with TLS. The token stays in this component's memory and is not saved to browser storage.</p>
      </div>

      {error && <p role="alert" className="mt-3 rounded-md border border-rose-400/30 bg-rose-500/10 p-2 text-[10px] leading-relaxed text-rose-200">{error}</p>}

      {snapshot && (
        <>
          <div className="mt-3 grid grid-cols-3 gap-2">
            <div className="rounded-lg bg-white/[0.06] p-2"><p className="text-[9px] text-slate-400">Online</p><p className="mt-1 text-lg font-semibold text-emerald-300">{snapshot.online_devices}</p></div>
            <div className="rounded-lg bg-white/[0.06] p-2"><p className="text-[9px] text-slate-400">Configured</p><p className="mt-1 text-lg font-semibold">{snapshot.configured_devices.length}</p></div>
            <div className="rounded-lg bg-white/[0.06] p-2"><p className="text-[9px] text-slate-400">Rejected</p><p className="mt-1 text-lg font-semibold text-amber-300">{snapshot.rejected_packets}</p></div>
          </div>

          <div className="mt-3 rounded-lg border border-white/10 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-[11px] font-semibold"><Activity className="h-3.5 w-3.5 text-emerald-300" /> Radio transport</span>
              <span className={`rounded-full px-2 py-0.5 text-[9px] font-semibold ${radio?.connected ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/15 text-amber-200'}`}>{radio?.connected ? 'CONNECTED' : 'NOT CONNECTED'}</span>
            </div>
            <p className="mt-1 text-[10px] text-slate-400">{radio?.transport === 'simulated' ? `SIM · ${radio.latency_ms} ms ± ${radio.jitter_ms} ms · loss ${Math.round((radio.packet_loss ?? 0) * 100)}% · range ${radio.range_m} m` : radio?.configured ? `${radio.port} · ${radio.baudrate} baud` : 'No fleet radio transport configured on the Pi.'}</p>
            <p className="mt-1 text-[10px] text-slate-400">RX {radio?.rx_frames ?? 0} / TX {radio?.tx_frames ?? 0} · dropped {radio?.dropped_frames ?? 0}</p>
            {radio?.last_error && <p className="mt-1 break-words text-[9px] text-rose-300">{radio.last_error}</p>}
          </div>

          <div className="mt-3 space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-[11px] font-semibold">Robot nodes</h3>
              <span className="text-[9px] text-slate-400">{loading ? 'Refreshing…' : 'Auto refresh · 2.5 s'}</span>
            </div>
            {snapshot.nodes.length === 0 && <p className="rounded-lg border border-dashed border-white/15 p-3 text-center text-[10px] text-slate-400">No authenticated robot packets received yet.</p>}
            {snapshot.nodes.map((node) => (
              <article key={node.device_id} className="rounded-lg border border-white/10 bg-white/[0.04] p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold">{node.device_id}</span>
                  <span className={`text-[9px] font-semibold ${node.online ? 'text-emerald-300' : 'text-rose-300'}`}>{node.online ? 'ONLINE' : 'OFFLINE'}</span>
                </div>
                <div className="mt-1 grid grid-cols-3 gap-2 text-[9px] text-slate-400">
                  <span>Seq {node.sequence}</span>
                  <span>Age {node.age_s}s</span>
                  <span>{String(node.payload.state ?? 'UNKNOWN')}</span>
                </div>
                <div className="mt-2 flex flex-wrap gap-2 text-[10px] text-slate-200">
                  <span>Mission {node.payload.mission_active ? 'ACTIVE' : 'IDLE'}</span>
                  <span>E-stop {node.payload.estop_ok ? 'OK' : 'CHECK'}</span>
                  <span>Watchdog {node.payload.watchdog_ok ? 'OK' : 'CHECK'}</span>
                  {node.payload.pose_measured && <span>Pose {String((node.payload.pose_measured as Record<string, unknown>).x_cm)}, {String((node.payload.pose_measured as Record<string, unknown>).y_cm)} cm</span>}
                  {node.payload.battery_pct !== undefined && <span>Battery {String(node.payload.battery_pct)}%</span>}
                  {node.payload.rssi_dbm !== undefined && <span>RSSI {String(node.payload.rssi_dbm)} dBm</span>}
                  {node.payload.snr_db !== undefined && <span>SNR {String(node.payload.snr_db)} dB</span>}
                </div>
              </article>
            ))}
          </div>
          <p className="mt-3 break-words text-[9px] leading-relaxed text-slate-500">{snapshot.security}</p>
        </>
      )}
      {!snapshot && !error && <p className="mt-3 text-[10px] text-slate-400">{connected ? 'Waiting for the first gateway response…' : 'Connect to a Pi gateway to view authenticated fleet telemetry.'}</p>}
      <div className="mt-3 flex items-center gap-1.5 text-[9px] text-slate-500"><RefreshCw className="h-3 w-3" /> This panel monitors gateway data; it does not send drive commands.</div>
    </section>
  );
};
