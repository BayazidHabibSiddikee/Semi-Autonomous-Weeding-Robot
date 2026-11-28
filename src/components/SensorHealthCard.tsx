import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Compass,
  Gauge,
  Radar,
  RefreshCw,
  ScanEye,
  ShieldCheck,
  XCircle,
} from 'lucide-react';

export type SensorHealthStatus = 'active' | 'warning' | 'error';

export interface SensorHealthCardProps {
  ekfDriftCm: number;
  rawOdomDriftCm: number;
  slipResidualCm: number;
  yawDeg: number;
  cmdVx: number;
  imuGyroBiasDegS: number;
  collisionState: 'CLEAR' | 'SLOWDOWN' | 'STOP' | 'SENSOR_FAULT';
  obstacleCount: number;
  sensorFaultInjected: boolean;
  faultReason: string | null;
  estopActive: boolean;
  visionTrackingLocked: boolean;
  visionMissedFrames: number;
  onRecoverFault: () => void;
  onLogEvent: (msg: string) => void;
}

interface SensorEntry {
  id: 'imu' | 'encoders' | 'lidar' | 'vision';
  name: string;
  subsystem: string;
  status: SensorHealthStatus;
  statusLabel: 'Active' | 'Warning' | 'Error';
  metric: string;
  detail: string;
}

const STATUS_META: Record<
  SensorHealthStatus,
  { text: string; rowBg: string; icon: 'active' | 'warning' | 'error' }
> = {
  active: {
    text: 'text-emerald-700',
    rowBg: 'bg-white',
    icon: 'active',
  },
  warning: {
    text: 'text-amber-700',
    rowBg: 'bg-amber-50/45',
    icon: 'warning',
  },
  error: {
    text: 'text-rose-700',
    rowBg: 'bg-rose-50/55',
    icon: 'error',
  },
};

function SensorGlyph({ id, className }: { id: SensorEntry['id']; className?: string }) {
  switch (id) {
    case 'imu':
      return <Compass className={className} />;
    case 'encoders':
      return <Gauge className={className} />;
    case 'lidar':
      return <Radar className={className} />;
    case 'vision':
      return <ScanEye className={className} />;
  }
}

function StatusGlyph({ status, className }: { status: SensorHealthStatus; className?: string }) {
  if (status === 'error') return <XCircle className={className} />;
  if (status === 'warning') return <AlertTriangle className={className} />;
  return <CheckCircle2 className={className} />;
}

export const SensorHealthCard: React.FC<SensorHealthCardProps> = ({
  ekfDriftCm,
  rawOdomDriftCm,
  slipResidualCm,
  yawDeg,
  cmdVx,
  imuGyroBiasDegS,
  collisionState,
  obstacleCount,
  sensorFaultInjected,
  faultReason,
  estopActive,
  visionTrackingLocked,
  visionMissedFrames,
  onRecoverFault,
  onLogEvent,
}) => {
  const [lastCheckTime, setLastCheckTime] = useState<string | null>(null);

  const sensors = useMemo<SensorEntry[]>(() => {
    const isSlipFault =
      Boolean(faultReason && faultReason.includes('SLIP_RESIDUAL_FAULT')) || slipResidualCm > 12.0;

    // 1. IMU (9-DOF Gyro + Accelerometer)
    const imuStatus: SensorHealthStatus =
      estopActive
        ? 'warning'
        : ekfDriftCm > 3.5
        ? 'error'
        : ekfDriftCm > 1.8 || slipResidualCm > 8.0
        ? 'warning'
        : 'active';

    const imuEntry: SensorEntry = {
      id: 'imu',
      name: 'IMU (9-DOF Gyro)',
      subsystem: '100 Hz · Heading Fusion',
      status: imuStatus,
      statusLabel:
        imuStatus === 'error' ? 'Error' : imuStatus === 'warning' ? 'Warning' : 'Active',
      metric: `${yawDeg.toFixed(1)}°`,
      detail: estopActive
        ? 'Motor rail latched · IMU standby'
        : `Drift ${ekfDriftCm.toFixed(1)} cm · Bias ${imuGyroBiasDegS.toFixed(2)}°/s`,
    };

    // 2. Wheel Encoders (4x Quadrature)
    const encStatus: SensorHealthStatus = isSlipFault
      ? 'error'
      : slipResidualCm > 6.0 || rawOdomDriftCm > 14.0
      ? 'warning'
      : 'active';

    const encEntry: SensorEntry = {
      id: 'encoders',
      name: 'Wheel Encoders',
      subsystem: '50 Hz · 4× Hall Ticks',
      status: encStatus,
      statusLabel:
        encStatus === 'error' ? 'Error' : encStatus === 'warning' ? 'Warning' : 'Active',
      metric: `${slipResidualCm.toFixed(1)} cm`,
      detail: isSlipFault
        ? 'Slip residual > 12.0 cm · Relocalize required'
        : encStatus === 'warning'
        ? `Elevated slip · Raw drift ${rawOdomDriftCm.toFixed(1)} cm`
        : `Nominal · vx ${cmdVx.toFixed(2)} m/s`,
    };

    // 3. 2D LiDAR & ToF Array
    const lidarError = sensorFaultInjected || collisionState === 'SENSOR_FAULT';
    const lidarWarn =
      !lidarError && (collisionState === 'STOP' || collisionState === 'SLOWDOWN' || obstacleCount > 0);
    const lidarStatus: SensorHealthStatus = lidarError
      ? 'error'
      : lidarWarn
      ? 'warning'
      : 'active';

    const lidarEntry: SensorEntry = {
      id: 'lidar',
      name: 'LiDAR & ToF Array',
      subsystem: '20 Hz · 36-Ray Safety Scan',
      status: lidarStatus,
      statusLabel:
        lidarStatus === 'error' ? 'Error' : lidarStatus === 'warning' ? 'Warning' : 'Active',
      metric: lidarError
        ? '-1 ERR'
        : collisionState === 'STOP'
        ? 'HOLD'
        : collisionState === 'SLOWDOWN'
        ? 'SLOW'
        : 'CLEAR',
      detail: lidarError
        ? 'Invalid -1 sensor frame (NAV-05 fault)'
        : collisionState === 'STOP'
        ? 'Obstacle inside 0.34 m stop zone'
        : collisionState === 'SLOWDOWN'
        ? 'Obstacle inside 0.68 m caution zone'
        : obstacleCount > 0
        ? `${obstacleCount} obstacle tracked outside stop zone`
        : 'Corridor clear · Range nominal',
    };

    // 4. Crop-Row Optical Alignment Node
    const visionStatus: SensorHealthStatus = !visionTrackingLocked
      ? 'warning'
      : visionMissedFrames > 4
      ? 'warning'
      : 'active';

    const visionEntry: SensorEntry = {
      id: 'vision',
      name: 'Row-Alignment Vision',
      subsystem: '10 Hz · /crop_row/alignment',
      status: visionStatus,
      statusLabel: visionStatus === 'warning' ? 'Warning' : 'Active',
      metric: visionTrackingLocked ? 'LOCKED' : 'HEADLAND',
      detail: visionTrackingLocked
        ? `Locked · ${visionMissedFrames} dropped frames`
        : `Headland gap · ${visionMissedFrames} frames awaiting row`,
    };

    return [imuEntry, encEntry, lidarEntry, visionEntry];
  }, [
    ekfDriftCm,
    rawOdomDriftCm,
    slipResidualCm,
    yawDeg,
    cmdVx,
    imuGyroBiasDegS,
    collisionState,
    obstacleCount,
    sensorFaultInjected,
    faultReason,
    estopActive,
    visionTrackingLocked,
    visionMissedFrames,
  ]);

  const counts = useMemo(() => {
    let active = 0;
    let warning = 0;
    let error = 0;
    for (const s of sensors) {
      if (s.status === 'active') active += 1;
      else if (s.status === 'warning') warning += 1;
      else error += 1;
    }
    return { active, warning, error };
  }, [sensors]);

  const hasFault = counts.error > 0;

  const handleSelfCheck = () => {
    const ts = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    setLastCheckTime(ts);
    const summary = sensors.map((s) => `${s.name}: ${s.statusLabel}`).join(' · ');
    onLogEvent(`[Sensor Health] Bus check (${ts}) — ${summary}`);
  };

  return (
    <section
      aria-label="Sensor Health"
      className="bg-white border border-emerald-900/10 rounded-lg p-4 space-y-3"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <Activity
              className={`w-4 h-4 shrink-0 ${
                counts.error > 0
                  ? 'text-rose-600'
                  : counts.warning > 0
                  ? 'text-amber-600'
                  : 'text-emerald-700'
              }`}
            />
            <h3 className="text-sm font-semibold text-slate-900">Sensor Health</h3>
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-1.5 font-mono tabular-nums">
            <span className="text-emerald-700 font-medium">{counts.active} active</span>
            <span aria-hidden="true">·</span>
            <span className={counts.warning > 0 ? 'text-amber-700 font-medium' : 'text-slate-400'}>
              {counts.warning} warning
            </span>
            <span aria-hidden="true">·</span>
            <span className={counts.error > 0 ? 'text-rose-700 font-medium' : 'text-slate-400'}>
              {counts.error} error
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleSelfCheck}
          title="Run sensor bus self-check and log status"
          className="px-2 py-1 text-[11px] font-medium rounded border border-emerald-900/15 bg-[#F8FBF9] hover:bg-emerald-50 text-slate-700 transition-colors flex items-center gap-1 shrink-0 cursor-pointer"
        >
          <RefreshCw className="w-3 h-3 text-emerald-700" />
          <span>Check</span>
        </button>
      </div>

      {/* Critical Sensor Status List */}
      <ul className="divide-y divide-emerald-900/10 border border-emerald-900/10 rounded-md overflow-hidden">
        {sensors.map((sensor) => {
          const meta = STATUS_META[sensor.status];
          return (
            <li
              key={sensor.id}
              className={`px-3 py-2 flex items-start justify-between gap-2.5 ${meta.rowBg}`}
            >
              <div className="flex items-start gap-2 min-w-0">
                <SensorGlyph
                  id={sensor.id}
                  className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${meta.text}`}
                />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 truncate">
                    {sensor.name}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">{sensor.detail}</div>
                </div>
              </div>

              <div className="text-right shrink-0">
                <div
                  className={`text-[11px] font-semibold flex items-center justify-end gap-1 ${meta.text}`}
                >
                  <StatusGlyph status={sensor.status} className="w-3 h-3 shrink-0" />
                  <span>{sensor.statusLabel}</span>
                </div>
                <div className="text-[10px] font-mono tabular-nums text-slate-500 mt-0.5">
                  {sensor.metric}
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      {/* Recovery CTA if any critical sensor is in Error, else quiet timestamp */}
      {hasFault ? (
        <button
          type="button"
          onClick={onRecoverFault}
          className="w-full px-3 py-1.5 text-xs font-semibold rounded-md bg-emerald-600 hover:bg-emerald-700 text-white transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Validate Sensors &amp; Recover</span>
        </button>
      ) : (
        <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-slate-500">
          <span>ESP32 + Pi Telemetry Bus</span>
          <span>{lastCheckTime ? `Verified ${lastCheckTime}` : 'Live monitoring'}</span>
        </div>
      )}
    </section>
  );
};
