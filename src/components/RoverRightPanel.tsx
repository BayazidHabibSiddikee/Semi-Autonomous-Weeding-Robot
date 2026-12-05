import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Compass,
  Crosshair,
  Eye,
  GitBranch,
  Maximize2,
  Minimize2,
  ShieldAlert,
  Sprout,
  Wrench,
  X,
} from 'lucide-react';
import { CROP_FIELDS, CROP_FIELD_BY_ID } from '../game/fieldTypesCatalog';
import { CameraViewEntity, FieldAnalyticsSnapshot } from '../game/fieldMissionEngine';
import { canInstallPart, PART_BY_ID, ROVER_PARTS } from '../game/roverPartsCatalog';
import {
  CropFieldId,
  FieldObstacleKind,
  GameHudSnapshot,
  GamePhase,
  ObstaclePolicy,
  PartId,
  PathPatternMode,
  RoverPartSpec,
} from '../game/types';
import {
  FieldDensitySummary,
  LiveSensorSample,
  RoverSensorDashboard,
} from './RoverSensorDashboard';

export type RightPanelTab = 'camera' | 'field' | 'specs' | 'analytics' | 'collision';

export type SecondarySensorMode = 'ndvi' | 'nir_exg' | 'tof_depth';

export interface CameraOverlayOptions {
  showBoxes: boolean;
  showExgMask: boolean;
  showDepthPath: boolean;
  sensor2Mode: SecondarySensorMode;
}

/** Deterministic agronomic NDVI estimate per detected entity for synchronized UI + canvas HUD */
export function computeEntityNdvi(ent: CameraViewEntity): number {
  if (ent.kind === 'obstacle') {
    return Number((0.07 + ((ent.id * 5) % 8) * 0.01).toFixed(2));
  }
  if (ent.kind === 'weed') {
    return Number((0.46 + ((ent.id * 11) % 13) * 0.01).toFixed(2));
  }
  return Number((0.78 + ((ent.id * 7) % 11) * 0.01).toFixed(2));
}

interface RoverRightPanelProps {
  open: boolean;
  activeTab: RightPanelTab;
  onChangeTab: (tab: RightPanelTab) => void;
  onClose: () => void;
  phase: GamePhase;
  hud: GameHudSnapshot;
  gantryCamCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  maixCamCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  camOptions: CameraOverlayOptions;
  onChangeCamOptions: (next: CameraOverlayOptions) => void;
  liveDetections: CameraViewEntity[];
  fieldType: CropFieldId;
  onSelectFieldType: (fieldType: CropFieldId) => void;
  onSetObstaclePolicy: (policy: ObstaclePolicy) => void;
  onSetPathPattern: (pattern: PathPatternMode) => void;
  onDropHazard: (kind: FieldObstacleKind) => void;
  onClearHazards: () => void;
  selectedPartId: PartId;
  onSelectPart: (partId: PartId) => void;
  installedSet: Set<PartId>;
  onInstallPart: (partId: PartId) => void;
  onFocusPartIn3D: (partId: PartId) => void;
  servoTestActive: boolean;
  onToggleServoTest: () => void;
  analytics: FieldAnalyticsSnapshot;
  allFieldStats: Record<CropFieldId, FieldDensitySummary>;
  sensorHistory: LiveSensorSample[];
  expanded: boolean;
  onToggleExpanded: () => void;
}

type CategoryFilter = 'All' | RoverPartSpec['category'];

const CATEGORIES: CategoryFilter[] = [
  'All',
  'Structure',
  'Drivetrain',
  'Electronics',
  'Perception',
  'Safety & Tool',
];

export const RoverRightPanel: React.FC<RoverRightPanelProps> = ({
  open,
  activeTab,
  onChangeTab,
  onClose,
  phase,
  hud,
  gantryCamCanvasRef,
  maixCamCanvasRef,
  camOptions,
  onChangeCamOptions,
  liveDetections,
  fieldType,
  onSelectFieldType,
  onSetObstaclePolicy,
  onSetPathPattern,
  onDropHazard,
  onClearHazards,
  selectedPartId,
  onSelectPart,
  installedSet,
  onInstallPart,
  onFocusPartIn3D,
  servoTestActive,
  onToggleServoTest,
  analytics,
  allFieldStats,
  sensorHistory,
  expanded,
  onToggleExpanded,
}) => {
  const [specSubTab, setSpecSubTab] = useState<'specs' | 'assembly'>('specs');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('All');
  const [activeCameraFeed, setActiveCameraFeed] = useState<'rgb' | 'multispectral'>('rgb');

  const fieldSpec = CROP_FIELD_BY_ID[fieldType];
  const partSpec = PART_BY_ID[selectedPartId] ?? ROVER_PARTS[0];
  const isPartInstalled = installedSet.has(partSpec.id);
  const isPartInstallable = canInstallPart(partSpec.id, installedSet);

  const filteredParts = useMemo(
    () =>
      categoryFilter === 'All'
        ? ROVER_PARTS
        : ROVER_PARTS.filter((p) => p.category === categoryFilter),
    [categoryFilter]
  );

  // Compute unified real-time weed classification status from dual onboard sensors
  const classificationStatus = useMemo(() => {
    const lockedWeed = liveDetections.find((d) => d.kind === 'weed' && d.targeted);
    const anyWeed = lockedWeed ?? liveDetections.find((d) => d.kind === 'weed');
    const anyObstacle = liveDetections.find((d) => d.kind === 'obstacle');
    const anyCrop = liveDetections.find((d) => d.kind === 'crop');

    if (phase === 'workshop') {
      return {
        verdict: 'BENCH STANDBY',
        tone: 'slate' as const,
        targetLabel: 'calibration_rig',
        confidence: 0,
        ndvi: 0.12,
        flameGate: 'DISARMED',
        detail: 'Optical RGB + Multispectral bench feed active. Deploy to Field for live classification.',
      };
    }

    if (hud.roverState === 'STOP_SCAN' || hud.roverState === 'TREATMENT_HOOK') {
      const target = lockedWeed ?? anyWeed;
      const ndvi = target ? computeEntityNdvi(target) : 0.51;
      return {
        verdict:
          hud.roverState === 'STOP_SCAN' ? 'WEED LOCKED — Igniting' : 'WEED LOCKED — Firing',
        tone: 'orange' as const,
        targetLabel: target?.label ?? 'weed_target',
        confidence: target?.confidence ?? 96,
        ndvi,
        flameGate: 'ARMED · OPEN',
        detail: `Dual-sensor consensus confirmed non-crop signature (NDVI ${ndvi.toFixed(2)}).`,
      };
    }

    if (hud.roverState === 'REROUTING' || hud.roverState === 'OBSTACLE_HOLD') {
      return {
        verdict: hud.roverState === 'REROUTING' ? 'HAZARD BYPASS' : 'PATH BLOCKED · HALT',
        tone: 'red' as const,
        targetLabel: anyObstacle?.label ?? hud.lastCollisionLabel ?? 'corridor_hazard',
        confidence: anyObstacle?.confidence ?? 99,
        ndvi: anyObstacle ? computeEntityNdvi(anyObstacle) : 0.09,
        flameGate: 'SAFE HOLD',
        detail:
          hud.roverState === 'OBSTACLE_HOLD'
            ? 'Collision detected — rover halted and Path Blocked warning logged to Event Console.'
            : 'Non-biological corridor obstruction detected; executing lateral furrow bypass.',
      };
    }

    if (anyWeed) {
      const ndvi = anyWeed ? computeEntityNdvi(anyWeed) : 0.53;
      return {
        verdict: 'WEED DETECTED — Aiming',
        tone: 'amber' as const,
        targetLabel: anyWeed?.label ?? 'weed_broadleaf',
        confidence: anyWeed?.confidence ?? 93,
        ndvi,
        flameGate: 'INTERLOCK READY',
        detail: `Turret slewing to ${hud.turretYawDeg > 0 ? `+${hud.turretYawDeg}` : hud.turretYawDeg}°; verifying spectral threshold < 0.65.`,
      };
    }

    if (anyCrop) {
      const ndvi = computeEntityNdvi(anyCrop);
      return {
        verdict: 'CROP SAFE — Straddling',
        tone: 'emerald' as const,
        targetLabel: anyCrop.label,
        confidence: anyCrop.confidence,
        ndvi,
        flameGate: 'LOCKED · CROP SAFE',
        detail: `High chlorophyll index (NDVI ${ndvi.toFixed(2)}) matches ${fieldSpec.shortName}; burner locked off.`,
      };
    }

    return {
      verdict: 'SCANNING CORRIDOR',
      tone: 'cyan' as const,
      targetLabel: 'bare_soil_bed',
      confidence: 98,
      ndvi: 0.19,
      flameGate: 'STANDBY',
      detail: `Monitoring ${fieldSpec.shortName} bed with RGB optical + Multispectral NDVI fusion.`,
    };
  }, [phase, hud.roverState, hud.turretYawDeg, liveDetections, fieldSpec.shortName]);

  if (!open) return null;

  const currentIdx = ROVER_PARTS.findIndex((p) => p.id === partSpec.id);
  const goPrevPart = () => {
    const prev = ROVER_PARTS[(currentIdx - 1 + ROVER_PARTS.length) % ROVER_PARTS.length];
    onSelectPart(prev.id);
  };
  const goNextPart = () => {
    const next = ROVER_PARTS[(currentIdx + 1) % ROVER_PARTS.length];
    onSelectPart(next.id);
  };

  const verdictColorClass =
    classificationStatus.tone === 'orange'
      ? 'text-orange-300'
      : classificationStatus.tone === 'amber'
      ? 'text-amber-300'
      : classificationStatus.tone === 'red'
      ? 'text-red-300'
      : classificationStatus.tone === 'emerald'
      ? 'text-emerald-300'
      : classificationStatus.tone === 'cyan'
      ? 'text-cyan-300'
      : 'text-slate-300';

  const gateColorClass =
    classificationStatus.tone === 'orange'
      ? 'text-orange-300'
      : classificationStatus.tone === 'emerald'
      ? 'text-emerald-300'
      : classificationStatus.tone === 'red'
      ? 'text-red-300'
      : 'text-slate-200';

  return (
    <aside
      aria-label="Rover Dual-Sensor Live Cameras, Part Inspector, and Analytics"
      className={`pointer-events-auto absolute top-4 right-4 z-20 ${
        expanded && activeTab === 'analytics' ? 'w-[min(560px,94vw)]' : 'w-[min(378px,92vw)]'
      } max-h-[calc(100vh-192px)] flex flex-col rounded-xl bg-[#111917]/95 border border-white/14 text-white shadow-2xl overflow-hidden transition-[width] duration-200`}
    >
      {/* Top Tab Switcher + Expand & Close Buttons */}
      <div className="flex items-center justify-between gap-2 px-3 py-2.5 border-b border-white/10 shrink-0">
        <div className="min-w-0 flex-1 overflow-x-auto flex items-center gap-1 p-0.5 bg-white/8 rounded-lg">
          <button
            type="button"
            onClick={() => onChangeTab('camera')}
            className={`px-2 py-1 rounded-md text-xs font-medium flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'camera'
                ? 'bg-emerald-600 text-white'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            <span>Sensors</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeTab('field')}
            className={`px-2 py-1 rounded-md text-xs font-medium flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'field'
                ? 'bg-emerald-600 text-white'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Sprout className="w-3.5 h-3.5" />
            <span>Field</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeTab('specs')}
            className={`px-2 py-1 rounded-md text-xs font-medium flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'specs'
                ? 'bg-emerald-600 text-white'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Wrench className="w-3.5 h-3.5" />
            <span>Parts</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeTab('collision')}
            className={`px-2 py-1 rounded-md text-xs font-medium flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'collision'
                ? 'bg-emerald-600 text-white'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>Safety</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeTab('analytics')}
            className={`px-2 py-1 rounded-md text-xs font-medium flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'analytics'
                ? 'bg-emerald-600 text-white'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Charts</span>
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {activeTab === 'analytics' && (
            <button
              type="button"
              onClick={onToggleExpanded}
              aria-label={expanded ? 'Compact charts view' : 'Expand charts view'}
              title={expanded ? 'Compact width' : 'Expand charts width'}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
            >
              {expanded ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close right panel"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {activeTab === 'collision' ? (
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-white">Collision diagnostics</div>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                  Ground-plane obstacle checks for the rover simulation.
                </p>
              </div>
              <span className={`rounded-full px-2 py-1 text-[10px] font-semibold tracking-wide ${
                hud.collisionHalted
                  ? 'bg-rose-500/15 text-rose-300 border border-rose-400/30'
                  : hud.roverState === 'OBSTACLE_HOLD'
                    ? 'bg-amber-500/15 text-amber-200 border border-amber-400/30'
                    : 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/30'
              }`}>
                {hud.collisionHalted ? 'COLLISION' : hud.roverState === 'OBSTACLE_HOLD' ? 'SENSOR HOLD' : 'CLEAR'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg border border-white/10 bg-white/5 p-3">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Collision events</div>
                <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-white">{hud.collisionCount}</div>
              </div>
              <div className="rounded-lg border border-white/10 bg-white/5 p-3">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Replans</div>
                <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-white">{hud.replanCount}</div>
              </div>
              <div className="rounded-lg border border-white/10 bg-white/5 p-3">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Simulated ToF</div>
                <div className="mt-1 text-lg font-semibold font-mono tabular-nums text-white">{hud.tofDistanceMm} <span className="text-xs text-slate-400">mm</span></div>
              </div>
              <div className="rounded-lg border border-white/10 bg-white/5 p-3">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Active hazards</div>
                <div className="mt-1 text-lg font-semibold font-mono tabular-nums text-white">{hud.activeObstacleCount}</div>
              </div>
              <div className={`rounded-lg border p-3 ${hud.lowBatteryAlert ? 'border-rose-400/50 bg-rose-500/15' : 'border-white/10 bg-white/5'}`}>
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Battery SoC</div>
                <div className={`mt-1 text-lg font-semibold font-mono tabular-nums ${hud.lowBatteryAlert ? 'text-rose-300' : 'text-emerald-300'}`}>
                  {hud.batteryPct.toFixed(0)}% <span className="text-xs text-slate-400">({hud.batteryVoltageV.toFixed(1)}V)</span>
                </div>
              </div>
              <div className="rounded-lg border border-white/10 bg-white/5 p-3">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Power &amp; Drain</div>
                <div className="mt-1 text-lg font-semibold font-mono tabular-nums text-white">
                  {hud.batteryPowerW.toFixed(0)}W <span className="text-xs text-slate-400">-{hud.batteryDrainPerMin.toFixed(1)}%/m</span>
                </div>
              </div>
            </div>

            <section className="rounded-lg border border-white/10 bg-black/20 p-3 space-y-2">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">Latest obstacle event</div>
              <div className="text-sm font-semibold text-white">{hud.lastCollisionLabel ?? 'No collision recorded'}</div>
              <div className="text-[11px] text-slate-400">Rover state: <span className="font-mono text-slate-200">{hud.roverState}</span></div>
              <div className="text-[11px] leading-relaxed text-slate-300">{hud.pathDecision}</div>
            </section>

            <section className="rounded-lg border border-emerald-400/20 bg-emerald-500/5 p-3 space-y-2">
              <div className="text-xs font-semibold text-emerald-200">How collision handling works</div>
              {hud.controlMode === 'manual' ? (
                <p className="text-[11px] leading-relaxed text-slate-300">
                  Manual mode uses direct operator steering, swept collision checks, and a close-range simulated ToF stop. Physical contacts are counted separately from sensor holds.
                </p>
              ) : hud.controlMode === 'assisted' ? (
                <p className="text-[11px] leading-relaxed text-slate-300">
                  Assisted mode keeps operator steering but applies an earlier 520 mm simulated ToF stop envelope when the sensor module is installed. The operator remains responsible for choosing the recovery direction.
                </p>
              ) : (
                <p className="text-[11px] leading-relaxed text-slate-300">
                  Autonomous mode uses the simulated obstacle sensor and mission planner to hold or request a bypass. A proximity stop is not counted as a physical mesh collision.
                </p>
              )}
              <p className="text-[10px] leading-relaxed text-slate-400">
                Simulation model: 2D ground-plane footprint. This is not full 3D rigid-body or wheel-contact physics, and these readings are not live hardware telemetry.
              </p>
            </section>
          </div>
        ) : activeTab === 'analytics' ? (
          <RoverSensorDashboard
            fieldType={fieldType}
            onSelectFieldType={onSelectFieldType}
            hud={hud}
            analytics={analytics}
            allFieldStats={allFieldStats}
            sensorHistory={sensorHistory}
            expanded={expanded}
          />
        ) : activeTab === 'field' ? (
          <div className="space-y-4">
            <section className="space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-white truncate">{fieldSpec.name}</div>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{fieldSpec.description}</p>
                </div>
                <span className="shrink-0 rounded-md bg-emerald-500/15 border border-emerald-400/25 px-2 py-0.5 text-[10px] font-mono text-emerald-300">{fieldSpec.modelClass}</span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-[11px]">
                <div className="rounded-lg border border-white/10 bg-white/5 p-2">
                  <span className="text-[10px] text-slate-400">Row Spacing</span>
                  <div className="mt-0.5 text-xs font-mono font-semibold tabular-nums text-white">{fieldSpec.rowSpacingCm} cm</div>
                </div>
                <div className="rounded-lg border border-white/10 bg-white/5 p-2">
                  <span className="text-[10px] text-slate-400">Canopy Height</span>
                  <div className="mt-0.5 text-xs font-mono font-semibold tabular-nums text-white">{fieldSpec.canopyHeightCm} cm</div>
                </div>
                <div className="rounded-lg border border-white/10 bg-white/5 p-2">
                  <span className="text-[10px] text-slate-400">Weed Pressure</span>
                  <div className="mt-0.5 text-xs font-mono font-semibold tabular-nums text-amber-300">
                    {(allFieldStats[fieldSpec.id]?.remainingPerM2 ?? fieldSpec.weedDensityPerM2).toFixed(1)}/m²
                  </div>
                </div>
              </div>
              <div className="text-[10px] text-slate-400">
                Dominant species: <span className="text-slate-200">{fieldSpec.dominantWeeds}</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {CROP_FIELDS.map((cf) => {
                  const active = cf.id === fieldType;
                  const density = allFieldStats[cf.id]?.remainingPerM2 ?? cf.weedDensityPerM2;
                  return (
                    <button
                      key={cf.id}
                      type="button"
                      onClick={() => onSelectFieldType(cf.id)}
                      className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs cursor-pointer transition-colors ${
                        active ? 'border-emerald-400/70 bg-emerald-600/25 text-white' : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium">{cf.index}. {cf.shortName}</div>
                        <div className="text-[10px] font-mono tabular-nums text-slate-400">{density.toFixed(1)} /m²</div>
                      </div>
                      <span className="h-2.5 w-2.5 shrink-0 rounded-sm border border-white/25" style={{ backgroundColor: cf.cropAccentCss }} />
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="space-y-2 border-t border-white/10 pt-3">
              <div className="text-xs font-semibold text-white">Navigation &amp; Path Policy</div>
              <p className="text-[11px] leading-relaxed text-slate-400">{hud.pathDecision}</p>
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-white/8 p-0.5">
                <button type="button" onClick={() => onSetObstaclePolicy('reroute')} className={`rounded-md py-1.5 text-[11px] font-medium cursor-pointer transition-colors ${hud.obstaclePolicy === 'reroute' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'}`}>Dynamic reroute</button>
                <button type="button" onClick={() => onSetObstaclePolicy('hold')} className={`rounded-md py-1.5 text-[11px] font-medium cursor-pointer transition-colors ${hud.obstaclePolicy === 'hold' ? 'bg-rose-600 text-white' : 'text-slate-300 hover:text-white'}`}>Safety hold</button>
              </div>
              <div className="grid grid-cols-3 gap-1">
                {([
                  { id: 'serpentine', label: 'Serpentine' },
                  { id: 'skip_row', label: 'Skip-row' },
                  { id: 'perimeter', label: 'Perimeter' },
                ] as const).map((pattern) => (
                  <button key={pattern.id} type="button" onClick={() => onSetPathPattern(pattern.id)} className={`rounded-md border py-1.5 text-[10px] font-medium cursor-pointer transition-colors ${hud.pathPattern === pattern.id ? 'border-emerald-400/70 bg-emerald-600/25 text-white' : 'border-white/10 bg-white/5 text-slate-300 hover:text-white'}`}>{pattern.label}</button>
                ))}
              </div>
            </section>

            {phase === 'field' && (
              <section className="space-y-2 border-t border-white/10 pt-3">
                <div className="flex items-center justify-between"><div className="text-xs font-semibold text-white">Place field hazards</div><span className="text-[10px] text-slate-400">Ahead of rover</span></div>
                <div className="grid grid-cols-3 gap-1.5">
                  <button type="button" onClick={() => onDropHazard('rock')} className="rounded-md bg-white/8 py-2 text-[11px] font-medium text-slate-200 hover:bg-white/15 cursor-pointer transition-colors">+ Rock</button>
                  <button type="button" onClick={() => onDropHazard('crate')} className="rounded-md bg-white/8 py-2 text-[11px] font-medium text-slate-200 hover:bg-white/15 cursor-pointer transition-colors">+ Crate</button>
                  <button type="button" onClick={() => onDropHazard('mud')} className="rounded-md bg-white/8 py-2 text-[11px] font-medium text-slate-200 hover:bg-white/15 cursor-pointer transition-colors">+ Mud</button>
                </div>
                <button type="button" onClick={onClearHazards} className="w-full rounded-md border border-white/10 py-1.5 text-[11px] text-slate-300 hover:bg-white/8 cursor-pointer transition-colors">Clear all hazards</button>
              </section>
            )}
            <p className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-[10px] leading-relaxed text-slate-400">
              Soil &amp; canopy parameters apply live to the 3D field plot. Use Edit Field on the viewport to paint localized moisture patches.
            </p>
          </div>
        ) : activeTab === 'camera' ? (
          <div className="space-y-3">
            {/* Single Screen Camera Switcher (No Dual Screen) */}
            <div className="flex items-center justify-between gap-2 bg-white/5 p-1 rounded-lg border border-white/10">
              <button
                type="button"
                onClick={() => setActiveCameraFeed('rgb')}
                className={`flex-1 py-1.5 rounded text-xs font-semibold transition-colors cursor-pointer ${
                  activeCameraFeed === 'rgb' ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                RGB Optical AI
              </button>
              <button
                type="button"
                onClick={() => setActiveCameraFeed('multispectral')}
                className={`flex-1 py-1.5 rounded text-xs font-semibold transition-colors cursor-pointer ${
                  activeCameraFeed === 'multispectral' ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                Multispectral & ToF
              </button>
            </div>

            {activeCameraFeed === 'rgb' ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-white">Sensor 1 · RGB Optical Weed AI</span>
                  <span className="font-mono tabular-nums text-slate-400">
                    Yaw {hud.turretYawDeg > 0 ? `+${hud.turretYawDeg}` : hud.turretYawDeg}° · {hud.nozzleTempC}°C
                  </span>
                </div>

                <div className="rounded-lg overflow-hidden border border-white/12 bg-black">
                  <canvas
                    ref={gantryCamCanvasRef}
                    width={320}
                    height={180}
                    className="w-full h-auto block"
                  />
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        onChangeCamOptions({ ...camOptions, showBoxes: !camOptions.showBoxes })
                      }
                      className={`px-2 py-0.5 rounded text-[11px] font-medium cursor-pointer whitespace-nowrap ${
                        camOptions.showBoxes
                          ? 'bg-emerald-700/85 text-white'
                          : 'bg-white/8 text-slate-300 hover:text-white'
                      }`}
                    >
                      AI Boxes
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeCamOptions({ ...camOptions, showExgMask: !camOptions.showExgMask })
                      }
                      className={`px-2 py-0.5 rounded text-[11px] font-medium cursor-pointer whitespace-nowrap ${
                        camOptions.showExgMask
                          ? 'bg-emerald-700/85 text-white'
                          : 'bg-white/8 text-slate-300 hover:text-white'
                      }`}
                    >
                      ExG Mask
                    </button>
                  </div>
                  <span className="text-[10px] font-mono tabular-nums text-slate-400">
                    {installedSet.has('maixsense_cam') ? 'YOLOv8n + CLIP' : 'Bench Preview'}
                  </span>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-white">
                    {camOptions.sensor2Mode === 'tof_depth'
                      ? 'Sensor 2 · MaixSense-A075V ToF'
                      : camOptions.sensor2Mode === 'nir_exg'
                      ? 'Sensor 2 · Multispectral NIR / ExG'
                      : 'Sensor 2 · Multispectral NDVI'}
                  </span>
                  <span className="font-mono tabular-nums text-cyan-300">
                    {camOptions.sensor2Mode === 'tof_depth'
                      ? `ToF ${hud.tofDistanceMm} mm`
                      : `NDVI ${classificationStatus.ndvi.toFixed(2)}`}
                  </span>
                </div>

                <div className="rounded-lg overflow-hidden border border-white/12 bg-black">
                  <canvas
                    ref={maixCamCanvasRef}
                    width={320}
                    height={180}
                    className="w-full h-auto block"
                  />
                </div>

                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1 p-0.5 bg-white/8 rounded-md">
                    {(
                      [
                        { id: 'ndvi', label: 'NDVI' },
                        { id: 'nir_exg', label: 'NIR / ExG' },
                        { id: 'tof_depth', label: 'ToF Depth' },
                      ] as const
                    ).map((mode) => (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() =>
                          onChangeCamOptions({ ...camOptions, sensor2Mode: mode.id })
                        }
                        className={`px-2 py-0.5 rounded text-[10.5px] font-medium cursor-pointer whitespace-nowrap transition-colors ${
                          camOptions.sensor2Mode === mode.id
                            ? mode.id === 'tof_depth'
                              ? 'bg-amber-600 text-white'
                              : 'bg-cyan-600 text-white'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {mode.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onChangeCamOptions({
                        ...camOptions,
                        showDepthPath: !camOptions.showDepthPath,
                      })
                    }
                    className={`px-2 py-0.5 rounded text-[10.5px] font-medium cursor-pointer whitespace-nowrap ${
                      camOptions.showDepthPath
                        ? 'bg-white/18 text-white'
                        : 'bg-white/6 text-slate-400 hover:text-white'
                    }`}
                  >
                    {camOptions.showDepthPath ? 'HUD On' : 'Raw'}
                  </button>
                </div>
              </div>
            )}

            {/* ============================================================== */}
            {/* REAL-TIME WEED CLASSIFICATION STATUS (DUAL-SENSOR FUSION)      */}
            {/* ============================================================== */}
            <div className="pt-2.5 border-t border-white/10 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-white">Weed Classification Status</span>
                <span className={`font-mono tabular-nums text-[11px] font-semibold ${verdictColorClass}`}>
                  {classificationStatus.verdict}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 rounded-lg bg-white/5 border border-white/10 px-2.5 py-2 text-[11px]">
                <div className="flex items-baseline justify-between gap-1">
                  <span className="text-slate-400">Class</span>
                  <span className="font-mono tabular-nums text-white truncate max-w-[104px]">
                    {classificationStatus.targetLabel}
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-1">
                  <span className="text-slate-400">NDVI</span>
                  <span className="font-mono tabular-nums text-cyan-300">
                    {classificationStatus.ndvi.toFixed(2)}
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-1">
                  <span className="text-slate-400">Conf</span>
                  <span className="font-mono tabular-nums text-slate-100">
                    {classificationStatus.confidence > 0 ? `${classificationStatus.confidence}%` : '—'}
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-1">
                  <span className="text-slate-400">Gate</span>
                  <span className={`font-mono tabular-nums font-medium ${gateColorClass}`}>
                    {classificationStatus.flameGate}
                  </span>
                </div>
              </div>

              <p className="text-[11px] text-slate-300 leading-snug">
                {classificationStatus.detail}
              </p>

              {/* Live Dual-Sensor Detections Table */}
              {liveDetections.length > 0 && (
                <div className="divide-y divide-white/8 text-[10.5px] font-mono tabular-nums border-t border-white/8 pt-1">
                  {liveDetections.slice(0, 4).map((d) => {
                    const ndvi = computeEntityNdvi(d);
                    return (
                      <div
                        key={`${d.kind}-${d.id}`}
                        className="py-1 flex items-center justify-between gap-2"
                      >
                        <span
                          className={`truncate ${
                            d.kind === 'weed'
                              ? d.targeted
                                ? 'text-orange-300 font-semibold'
                                : 'text-amber-300'
                              : d.kind === 'obstacle'
                              ? 'text-red-300 font-semibold'
                              : 'text-emerald-300'
                          }`}
                        >
                          {d.kind === 'weed'
                            ? 'WEED'
                            : d.kind === 'obstacle'
                            ? 'HAZARD'
                            : 'CROP'}{' '}
                          · {d.label}
                          {d.targeted ? ' ★' : ''}
                        </span>
                        <span className="text-slate-400 shrink-0">
                          NDVI {ndvi.toFixed(2)} · {Math.round(d.distanceM * 100)}cm · {d.confidence}%
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

          </div>
        ) : (
          /* ===================================================================
             INTERACTIVE PART SPECIFICATIONS & ASSEMBLY INSTRUCTIONS TAB
          =================================================================== */
          <>
            <div className="flex items-center gap-1 overflow-x-auto pb-1">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`shrink-0 px-2 py-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap ${
                    categoryFilter === cat
                      ? 'bg-white text-slate-950'
                      : 'bg-white/8 text-slate-300 hover:text-white'
                  }`}
                >
                  {cat === 'Safety & Tool' ? 'Tool' : cat}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {filteredParts.map((p) => {
                const isSelected = p.id === partSpec.id;
                const isDone = installedSet.has(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onSelectPart(p.id)}
                    className={`shrink-0 px-2 py-1 rounded-md text-[11px] font-medium flex items-center gap-1 cursor-pointer border whitespace-nowrap ${
                      isSelected
                        ? 'bg-emerald-600/30 border-emerald-400 text-white'
                        : 'bg-white/5 border-white/10 text-slate-300 hover:text-white'
                    }`}
                  >
                    {isDone && <Check className="w-3 h-3 text-emerald-400 shrink-0" />}
                    <span>{p.shortName}</span>
                  </button>
                );
              })}
            </div>

            <div className="pt-2 border-t border-white/10 space-y-1">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-white leading-snug">
                    {partSpec.step}. {partSpec.name}
                  </h3>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] text-slate-400 font-mono tabular-nums">
                    <span>{partSpec.partNumber}</span>
                    <span aria-hidden="true">·</span>
                    <span>{partSpec.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className={isPartInstalled ? 'text-emerald-300' : 'text-amber-300'}>
                      {isPartInstalled ? 'Mounted' : 'Unmounted'}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={goPrevPart}
                    aria-label="Previous part"
                    className="p-1 rounded-md bg-white/8 hover:bg-white/15 text-slate-200 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={goNextPart}
                    aria-label="Next part"
                    className="p-1 rounded-md bg-white/8 hover:bg-white/15 text-slate-200 cursor-pointer"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed pt-1">
                {partSpec.description}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-1 p-0.5 bg-white/8 rounded-lg">
              <button
                type="button"
                onClick={() => setSpecSubTab('specs')}
                className={`py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                  specSubTab === 'specs'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Technical Specs
              </button>
              <button
                type="button"
                onClick={() => setSpecSubTab('assembly')}
                className={`py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                  specSubTab === 'assembly'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Assembly Guide
              </button>
            </div>

            {specSubTab === 'specs' ? (
              <div className="space-y-2.5">
                <dl className="divide-y divide-white/8 text-xs">
                  {partSpec.specs.map((row) => (
                    <div
                      key={row.label}
                      className="py-1.5 flex items-baseline justify-between gap-3"
                    >
                      <dt className="text-slate-400 shrink-0">{row.label}</dt>
                      <dd className="text-right font-mono tabular-nums text-slate-100">
                        {row.value}
                      </dd>
                    </div>
                  ))}
                </dl>

                {partSpec.requires.length > 0 && (
                  <div className="pt-2 border-t border-white/10 space-y-1.5">
                    <div className="text-[11px] font-medium text-slate-400">
                      Depends On
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {partSpec.requires.map((reqId) => {
                        const req = PART_BY_ID[reqId];
                        const reqMet = installedSet.has(reqId);
                        return (
                          <button
                            key={reqId}
                            type="button"
                            onClick={() => onSelectPart(reqId)}
                            className={`px-2 py-1 rounded-md text-[11px] font-medium flex items-center gap-1 cursor-pointer border ${
                              reqMet
                                ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200'
                                : 'bg-amber-500/15 border-amber-400/50 text-amber-200'
                            }`}
                          >
                            {reqMet && <Check className="w-3 h-3" />}
                            <span>
                              {req.step}. {req.shortName}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-2.5">
                <ol className="space-y-2 text-xs text-slate-200 leading-relaxed">
                  {partSpec.assemblySteps.map((stepText, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="font-mono tabular-nums text-emerald-400 font-semibold shrink-0">
                        0{idx + 1}.
                      </span>
                      <span>{stepText}</span>
                    </li>
                  ))}
                </ol>

                <div className="pt-2 border-t border-white/10 text-[11px] text-slate-300">
                  <span className="text-slate-400">Tools needed: </span>
                  <span>{partSpec.toolsRequired}</span>
                </div>

                {partSpec.safetyNote && (
                  <div className="rounded-lg bg-amber-500/12 border border-amber-400/35 p-2.5 flex items-start gap-2 text-[11px] text-amber-200 leading-snug">
                    <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                    <span>{partSpec.safetyNote}</span>
                  </div>
                )}
              </div>
            )}

            <div className="pt-2.5 border-t border-white/10 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onFocusPartIn3D(partSpec.id)}
                className="flex-1 px-3 py-1.5 rounded-lg text-xs font-medium bg-white/10 hover:bg-white/18 text-white flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Crosshair className="w-3.5 h-3.5 text-emerald-300" />
                <span>Focus in 3D</span>
              </button>

              {phase === 'workshop' && !isPartInstalled && (
                <button
                  type="button"
                  onClick={() => onInstallPart(partSpec.id)}
                  disabled={!isPartInstallable}
                  title={
                    isPartInstallable
                      ? `Mount ${partSpec.name}`
                      : 'Mount prerequisite parts listed above first'
                  }
                  className="flex-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-400 disabled:bg-white/8 disabled:text-slate-400 text-slate-950 flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                >
                  <Wrench className="w-3.5 h-3.5" />
                  <span>{isPartInstallable ? 'Mount Part' : 'Locked'}</span>
                </button>
              )}

              {phase === 'workshop' && partSpec.id === 'estop_tool' && isPartInstalled && (
                <button
                  type="button"
                  onClick={onToggleServoTest}
                  className={`flex-1 px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    servoTestActive
                      ? 'bg-orange-500 text-slate-950'
                      : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                  }`}
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span>{servoTestActive ? 'Stop Sweep' : 'Test Servo'}</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <Eye className="w-3.5 h-3.5 shrink-0 text-slate-500" />
              <span>Click any part directly on the 3D rover to inspect it here.</span>
            </div>
          </>
        )}
      </div>
    </aside>
  );
};
