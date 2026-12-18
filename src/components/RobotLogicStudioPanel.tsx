import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Lock,
  Pause,
  Play,
  Plus,
  Radar,
  Rocket,
  RotateCcw,
  Save,
  Sliders,
  StepForward,
  Trash2,
  Workflow,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BotLogicGraph,
  LOGIC_GRAPH_TEMPLATES,
  LOGIC_NODE_LIST,
  LOGIC_NODE_SPECS,
  LogicGraphNode,
  LogicGraphWire,
  LogicNodeCategory,
  LogicNodeKind,
  LogicPortType,
  SensorRuntimeFrame,
  auditBotBuildAndProgram,
  createLidarUltrasonicAvoidanceGraph,
  evaluateBotLogicGraph,
} from '../game/botLogicGraphEngine';
import { computeEffectiveEnvironment } from '../game/farmCareerCatalog';
import {
  AVOIDANCE_SCENARIO_PRESETS,
  AvoidanceLoopState,
  AvoidanceScenarioId,
  FIELD_CORRIDOR_HALF_W_M,
  FIELD_CORRIDOR_LENGTH_M,
  FIELD_GOAL_X_M,
  ROVER_RADIUS_M,
  SimFieldObstacle,
  createAvoidanceLoopState,
  stepAvoidanceLoopSimulation,
} from '../game/obstacleAvoidanceLoopSim';
import {
  SNAP_GRID_PART_CATALOG,
  SnapGridBlock,
  SnapGridPartId,
  canSnapAtCell,
  solveSnapGridEngineering,
} from '../game/snapGridBuilderEngine';
import { careerEconomyStore } from '../services/careerEconomyService';

interface Props {
  onLogEvent?: (msg: string) => void;
  onDeployToFarmWorld?: () => void;
  onOpenSnapGridBuilder?: () => void;
}

const NODE_WIDTH = 216;
const PORT_ROW_H = 24;
const HEADER_H = 34;

const SVG_W = 860;
const SVG_H = 336;
const PAD_X = 36;
const PAD_Y = 24;

function fieldToSvg(xM: number, yM: number): { sx: number; sy: number } {
  const sx = PAD_X + (xM / FIELD_CORRIDOR_LENGTH_M) * (SVG_W - PAD_X * 2);
  const sy =
    PAD_Y +
    ((FIELD_CORRIDOR_HALF_W_M - yM) / (FIELD_CORRIDOR_HALF_W_M * 2)) * (SVG_H - PAD_Y * 2);
  return { sx, sy };
}

function svgToField(sx: number, sy: number): { xM: number; yM: number } {
  const xM = ((sx - PAD_X) / (SVG_W - PAD_X * 2)) * FIELD_CORRIDOR_LENGTH_M;
  const yM =
    FIELD_CORRIDOR_HALF_W_M -
    ((sy - PAD_Y) / (SVG_H - PAD_Y * 2)) * (FIELD_CORRIDOR_HALF_W_M * 2);
  return {
    xM: Math.max(1.8, Math.min(FIELD_GOAL_X_M - 0.5, Number(xM.toFixed(2)))),
    yM: Math.max(
      -FIELD_CORRIDOR_HALF_W_M + 0.4,
      Math.min(FIELD_CORRIDOR_HALF_W_M - 0.4, Number(yM.toFixed(2)))
    ),
  };
}

function meterToSvgX(m: number): number {
  return (m / FIELD_CORRIDOR_LENGTH_M) * (SVG_W - PAD_X * 2);
}

function buildConePath(
  roverX: number,
  roverY: number,
  roverHeadingRad: number,
  centerAngleDeg: number,
  halfAngleDeg: number,
  distM: number
): string {
  const o = fieldToSvg(roverX, roverY);
  const a1 = roverHeadingRad + ((centerAngleDeg - halfAngleDeg) * Math.PI) / 180;
  const a2 = roverHeadingRad + ((centerAngleDeg + halfAngleDeg) * Math.PI) / 180;
  const p1 = fieldToSvg(roverX + Math.cos(a1) * distM, roverY + Math.sin(a1) * distM);
  const p2 = fieldToSvg(roverX + Math.cos(a2) * distM, roverY + Math.sin(a2) * distM);
  const rx = meterToSvgX(distM);
  return `M ${o.sx.toFixed(1)} ${o.sy.toFixed(1)} L ${p1.sx.toFixed(1)} ${p1.sy.toFixed(1)} A ${rx.toFixed(1)} ${rx.toFixed(1)} 0 0 0 ${p2.sx.toFixed(1)} ${p2.sy.toFixed(1)} Z`;
}

function getPortPosition(
  node: LogicGraphNode,
  direction: 'out' | 'in',
  portIndex: number
): { x: number; y: number } {
  const x = direction === 'out' ? node.x + NODE_WIDTH : node.x;
  const y = node.y + HEADER_H + 14 + portIndex * PORT_ROW_H;
  return { x, y };
}

function findOpenSnapCell(
  blocks: SnapGridBlock[],
  candidates: Array<[number, number, number]>
): [number, number, number] | null {
  for (const [gx, gy, gz] of candidates) {
    if (canSnapAtCell(blocks, gx, gy, gz).ok) {
      return [gx, gy, gz];
    }
  }
  return null;
}

export const RobotLogicStudioPanel: React.FC<Props> = ({
  onLogEvent,
  onDeployToFarmWorld,
  onOpenSnapGridBuilder,
}) => {
  const [snap, setSnap] = useState(() => careerEconomyStore.getSnapshot());
  useEffect(() => careerEconomyStore.subscribe(() => setSnap(careerEconomyStore.getSnapshot())), []);

  const activeDesign = snap.activeDesign;
  const [studioTab, setStudioTab] = useState<'graph' | 'avoidance_sim'>('graph');
  const [graph, setGraph] = useState<BotLogicGraph>(() => activeDesign.graph);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    () => activeDesign.graph.nodes[0]?.id ?? null
  );
  const [pendingSource, setPendingSource] = useState<{
    nodeId: string;
    portId: string;
    type: LogicPortType;
  } | null>(null);
  const [liveSimPlaying, setLiveSimPlaying] = useState<boolean>(true);
  const [simTick, setSimTick] = useState<number>(0);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Interactive test-bench sensor feed sliders (Node Graph live preview)
  const [testSensors, setTestSensors] = useState({
    weedDetected: true,
    weedOffsetX: 0.35,
    weedConfidencePct: 86,
    frontObstacleDistM: 2.6,
    ultrasonicLeftDistM: 2.8,
    ultrasonicCenterDistM: 2.6,
    ultrasonicRightDistM: 2.8,
    intruderAlert: false,
    intruderBearing: -0.4,
    soilMoisturePct: 42,
    cropReady: false,
    batteryPct: 82,
    blightDetected: true,
    barePlotDetected: false,
    canopyTargetDistM: 0.85,
  });

  const envPhysics = useMemo(
    () =>
      computeEffectiveEnvironment(
        snap.career.activeRegion,
        snap.career.activeSeason,
        snap.career.activeHazard,
        snap.career.biomeModifiers
      ),
    [
      snap.career.activeRegion,
      snap.career.activeSeason,
      snap.career.activeHazard,
      snap.career.biomeModifiers,
    ]
  );

  const physics = useMemo(
    () => solveSnapGridEngineering(activeDesign.blocks, envPhysics),
    [activeDesign.blocks, envPhysics]
  );

  const capabilitySet = useMemo(() => new Set(physics.capabilities), [physics.capabilities]);

  // Closed-Loop Obstacle Avoidance Simulation state
  const [avoidScenarioId, setAvoidScenarioId] = useState<AvoidanceScenarioId>('boulder_crate_row');
  const [avoidLoopRunning, setAvoidLoopRunning] = useState<boolean>(false);
  const [placeObstacleKind, setPlaceObstacleKind] = useState<SimFieldObstacle['kind']>('boulder');
  const [hoverFieldCoord, setHoverFieldCoord] = useState<{ xM: number; yM: number } | null>(null);
  const [avoidLoopState, setAvoidLoopState] = useState<AvoidanceLoopState>(() =>
    createAvoidanceLoopState('boulder_crate_row', envPhysics)
  );

  const loadedDesignRef = useRef<string>(activeDesign.designId);
  useEffect(() => {
    if (loadedDesignRef.current !== activeDesign.designId) {
      loadedDesignRef.current = activeDesign.designId;
      setGraph(activeDesign.graph);
      setSelectedNodeId(activeDesign.graph.nodes[0]?.id ?? null);
      setPendingSource(null);
    }
  }, [activeDesign.designId, activeDesign.graph]);

  useEffect(() => {
    if (!liveSimPlaying || studioTab !== 'graph') return;
    const t = window.setInterval(() => setSimTick((v) => v + 1), 220);
    return () => window.clearInterval(t);
  }, [liveSimPlaying, studioTab]);

  useEffect(() => {
    if (!avoidLoopRunning || studioTab !== 'avoidance_sim') return;
    const timer = window.setInterval(() => {
      setAvoidLoopState((prev) => {
        if (prev.goalReached) {
          setAvoidLoopRunning(false);
          return prev;
        }
        return stepAvoidanceLoopSimulation(
          prev,
          graph,
          physics.capabilities,
          physics,
          envPhysics,
          0.08
        );
      });
    }, 80);
    return () => window.clearInterval(timer);
  }, [avoidLoopRunning, studioTab, graph, physics, envPhysics]);

  const runtimeFrame: SensorRuntimeFrame = useMemo(() => {
    const timeSec = simTick * 0.22;
    const minLeft = Math.min(testSensors.ultrasonicLeftDistM, 4.5);
    const minRight = Math.min(testSensors.ultrasonicRightDistM, 4.5);
    const clearSteer = Number(
      Math.max(-1, Math.min(1, (minLeft - minRight) * 0.65)).toFixed(2)
    );
    return {
      timeSec,
      batteryPct: testSensors.batteryPct,
      speedMps: 0.85,
      weedDetected: testSensors.weedDetected,
      weedOffsetX: testSensors.weedOffsetX,
      weedConfidencePct: Math.round(testSensors.weedConfidencePct * envPhysics.sensorClarityFactor),
      frontObstacleDistM: testSensors.frontObstacleDistM,
      clearSteer:
        clearSteer !== 0
          ? clearSteer
          : testSensors.frontObstacleDistM < 1.65
          ? 0.68
          : 0,
      leftSectorDistM: testSensors.ultrasonicLeftDistM,
      rightSectorDistM: testSensors.ultrasonicRightDistM,
      ultrasonicLeftDistM: testSensors.ultrasonicLeftDistM,
      ultrasonicCenterDistM: testSensors.ultrasonicCenterDistM,
      ultrasonicRightDistM: testSensors.ultrasonicRightDistM,
      crossTrackErrorM: 0,
      headingErrorRad: 0,
      intruderAlert: testSensors.intruderAlert,
      intruderBearing: testSensors.intruderBearing,
      soilMoisturePct: testSensors.soilMoisturePct,
      cropReady: testSensors.cropReady,
      blightDetected: testSensors.blightDetected,
      barePlotDetected: testSensors.barePlotDetected,
      canopyTargetDistM: testSensors.canopyTargetDistM,
      canopyOffsetX: Math.sin(timeSec * 0.8) * 0.25,
      slopeDeg: envPhysics.slopeDeg,
    };
  }, [envPhysics.sensorClarityFactor, envPhysics.slopeDeg, simTick, testSensors]);

  const evaluation = useMemo(
    () => evaluateBotLogicGraph(graph, physics.capabilities, runtimeFrame),
    [graph, physics.capabilities, runtimeFrame]
  );

  const coachAudit = useMemo(
    () => auditBotBuildAndProgram(activeDesign.blocks, graph, physics),
    [activeDesign.blocks, graph, physics]
  );

  const draggingRef = useRef<{
    nodeId: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);
  const canvasRef = useRef<HTMLDivElement | null>(null);

  const showNotice = useCallback((kind: 'ok' | 'err', text: string) => {
    setNotice({ kind, text });
    window.setTimeout(() => setNotice((cur) => (cur?.text === text ? null : cur)), 3600);
  }, []);

  const handleMountSensorsOnRover = useCallback(
    (needLidar: boolean, needUltrasonic: boolean, alsoLoadAvoidTemplate = false) => {
      let nextBlocks = [...activeDesign.blocks];
      const unlocked = new Set(snap.career.unlockedParts);
      let spentFc = 0;

      const ensurePartAndMount = (
        partId: SnapGridPartId,
        candidates: Array<[number, number, number]>
      ): boolean => {
        if (!unlocked.has(partId)) {
          const buyRes = careerEconomyStore.buyPart(partId);
          if (!buyRes.ok) {
            showNotice('err', buyRes.reason ?? `Unable to unlock ${SNAP_GRID_PART_CATALOG[partId].shortName}.`);
            return false;
          }
          spentFc += SNAP_GRID_PART_CATALOG[partId].costFc;
          unlocked.add(partId);
        }
        const cell = findOpenSnapCell(nextBlocks, candidates);
        if (!cell) {
          showNotice('err', `No free snap cell around chassis for ${SNAP_GRID_PART_CATALOG[partId].shortName}.`);
          return false;
        }
        nextBlocks = [
          ...nextBlocks,
          {
            id: `blk_${partId}_${Date.now().toString(36).slice(-4)}`,
            partId,
            gx: cell[0],
            gy: cell[1],
            gz: cell[2],
            rotY90: 0,
          },
        ];
        return true;
      };

      if (needLidar && !capabilitySet.has('lidar')) {
        const ok = ensurePartAndMount('lidar_360_unit', [
          [0, 3, 0],
          [0, 3, 1],
          [0, 3, -1],
          [1, 2, 0],
          [-1, 2, 0],
        ]);
        if (!ok) return;
      }

      if (needUltrasonic && !capabilitySet.has('ultrasonic')) {
        const ok = ensurePartAndMount('ultrasonic_sonar_array', [
          [0, 1, 2],
          [0, 2, 2],
          [0, 0, 2],
          [0, 2, 1],
          [1, 1, 1],
        ]);
        if (!ok) return;
      }

      const nextGraph = alsoLoadAvoidTemplate ? createLidarUltrasonicAvoidanceGraph() : graph;
      if (alsoLoadAvoidTemplate) {
        setGraph(nextGraph);
      }

      const saved = careerEconomyStore.saveBotDesign({
        ...activeDesign,
        blocks: nextBlocks,
        graph: nextGraph,
      });

      const costText = spentFc > 0 ? ` (-${spentFc} FC)` : ' (Free)';
      showNotice(
        'ok',
        `Mounted sensor array onto "${saved.name}"${costText}${alsoLoadAvoidTemplate ? ' & wired LiDAR + Ultrasonic Avoidance Loop' : ''}.`
      );
      onLogEvent?.(`[Robot Studio] Fitted LiDAR/Ultrasonic sensor array onto "${saved.name}"${costText}.`);
    },
    [activeDesign, capabilitySet, graph, onLogEvent, showNotice, snap.career.unlockedParts]
  );

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = draggingRef.current;
    if (!drag) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    setGraph((prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) =>
        n.id === drag.nodeId
          ? {
              ...n,
              x: Math.max(12, Math.min(720, Math.round(drag.origX + dx))),
              y: Math.max(12, Math.min(500, Math.round(drag.origY + dy))),
            }
          : n
      ),
    }));
  };

  const handleCanvasPointerUp = () => {
    draggingRef.current = null;
  };

  const handleAddNode = (kind: LogicNodeKind) => {
    const spec = LOGIC_NODE_SPECS[kind];
    if (spec.requiredCapability && !capabilitySet.has(spec.requiredCapability)) {
      showNotice(
        'err',
        `Hardware Lock: Mount a "${spec.requiredCapability}" block in the Snap-Grid Builder before adding ${spec.title}.`
      );
      return;
    }
    const id = `n_${kind}_${Date.now().toString(36).slice(-4)}`;
    const colX = spec.category === 'Sensors' ? 40 : spec.category === 'Logic & Control' ? 320 : 605;
    const offsetY =
      (graph.nodes.filter((n) => LOGIC_NODE_SPECS[n.kind].category === spec.category).length % 4) *
        125 +
      28;
    const node: LogicGraphNode = {
      id,
      kind,
      x: colX,
      y: offsetY,
      params: { ...spec.defaultParams },
    };
    setGraph((prev) => ({ ...prev, nodes: [...prev.nodes, node] }));
    setSelectedNodeId(id);
  };

  const handleDeleteNode = (nodeId: string) => {
    setGraph((prev) => ({
      ...prev,
      nodes: prev.nodes.filter((n) => n.id !== nodeId),
      wires: prev.wires.filter((w) => w.fromNodeId !== nodeId && w.toNodeId !== nodeId),
    }));
    if (selectedNodeId === nodeId) setSelectedNodeId(null);
  };

  const handlePortClick = (
    nodeId: string,
    portId: string,
    direction: 'out' | 'in',
    type: LogicPortType
  ) => {
    if (direction === 'out') {
      setPendingSource({ nodeId, portId, type });
      return;
    }

    if (!pendingSource) {
      setGraph((prev) => ({
        ...prev,
        wires: prev.wires.filter((w) => !(w.toNodeId === nodeId && w.toPortId === portId)),
      }));
      return;
    }

    if (pendingSource.nodeId === nodeId) {
      showNotice('err', 'Cannot wire a node output directly into itself.');
      setPendingSource(null);
      return;
    }

    if (pendingSource.type !== type) {
      showNotice(
        'err',
        `Type mismatch: cannot connect ${pendingSource.type} output to ${type} input port.`
      );
      setPendingSource(null);
      return;
    }

    const wire: LogicGraphWire = {
      id: `w_${Date.now().toString(36).slice(-5)}`,
      fromNodeId: pendingSource.nodeId,
      fromPortId: pendingSource.portId,
      toNodeId: nodeId,
      toPortId: portId,
    };
    setGraph((prev) => ({
      ...prev,
      wires: [
        ...prev.wires.filter((w) => !(w.toNodeId === nodeId && w.toPortId === portId)),
        wire,
      ],
    }));
    setPendingSource(null);
  };

  const handleSaveGraph = (deployFlag = false) => {
    const saved = careerEconomyStore.saveBotDesign({
      ...activeDesign,
      graph,
      deployedToFarm: deployFlag ? true : activeDesign.deployedToFarm,
    });
    showNotice(
      'ok',
      deployFlag
        ? `Saved program & deployed "${saved.name}" to Farm World.`
        : `Saved Main Assembly program for "${saved.name}".`
    );
    onLogEvent?.(
      `[Robot Studio] Saved node graph (${graph.nodes.length} nodes, ${graph.wires.length} wires) for "${saved.name}".`
    );
  };

  const handleSvgFieldClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = ((e.clientX - rect.left) / rect.width) * SVG_W;
    const sy = ((e.clientY - rect.top) / rect.height) * SVG_H;
    const { xM, yM } = svgToField(sx, sy);
    const labelMap: Record<SimFieldObstacle['kind'], string> = {
      boulder: 'Placed Boulder',
      crate: 'Placed Crate',
      mud_trench: 'Mud Sink',
      peer_bot: 'Peer Unit',
    };
    const newObs: SimFieldObstacle = {
      id: `obs_user_${Date.now().toString(36).slice(-4)}`,
      kind: placeObstacleKind,
      label: labelMap[placeObstacleKind],
      xM,
      yM,
      radiusM: placeObstacleKind === 'boulder' ? 0.48 : 0.44,
    };
    setAvoidLoopState((prev) => ({
      ...prev,
      obstacles: [...prev.obstacles.slice(-9), newObs],
    }));
  };

  const handleSvgFieldMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = ((e.clientX - rect.left) / rect.width) * SVG_W;
    const sy = ((e.clientY - rect.top) / rect.height) * SVG_H;
    setHoverFieldCoord(svgToField(sx, sy));
  };

  const selectedNode = graph.nodes.find((n) => n.id === selectedNodeId) ?? null;
  const categories: LogicNodeCategory[] = ['Sensors', 'Logic & Control', 'Actuators'];

  const hasLidarOnRover = capabilitySet.has('lidar');
  const hasSonarOnRover = capabilitySet.has('ultrasonic');
  const hasAvoidanceLoopNode = graph.nodes.some((n) => n.kind === 'logic_obstacle_avoid');

  const avoidDutyPct =
    avoidLoopState.totalTicks > 0
      ? Math.round((avoidLoopState.avoidanceTicks / avoidLoopState.totalTicks) * 100)
      : 0;
  const minSonarSimM = Math.min(
    avoidLoopState.lastScan.ultrasonicLeftDistM,
    avoidLoopState.lastScan.ultrasonicCenterDistM,
    avoidLoopState.lastScan.ultrasonicRightDistM
  );
  const simStatusGlyph = avoidLoopState.collisionCount > 0
    ? { glyph: '✖ Impact Alert', cls: 'text-rose-700' }
    : avoidLoopState.goalReached
    ? { glyph: '● Goal Reached', cls: 'text-emerald-700' }
    : avoidLoopState.lastEval?.avoidanceActive
    ? { glyph: '▲ Path Correcting', cls: 'text-amber-700' }
    : { glyph: '● Nominal Cruise', cls: 'text-emerald-700' };

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
      {/* Studio Header */}
      <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#174D36] text-white flex items-center justify-center shrink-0">
            <Workflow className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-slate-900 truncate">
              Robot Studio · {activeDesign.name}
            </div>
            <div className="text-[11px] text-slate-600 font-mono tabular-nums">
              {physics.capabilities.length} subsystems · LiDAR {hasLidarOnRover ? 'Mounted' : 'Missing'} / Sonar {hasSonarOnRover ? 'Mounted' : 'Missing'}
            </div>
          </div>
        </div>

        {/* Segmented Workspace Mode Switch + Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-200/80 rounded-lg">
            <button
              type="button"
              onClick={() => setStudioTab('graph')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                studioTab === 'graph'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Workflow className="w-3.5 h-3.5" />
              <span>Node Graph</span>
            </button>
            <button
              type="button"
              onClick={() => setStudioTab('avoidance_sim')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                studioTab === 'avoidance_sim'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Radar className="w-3.5 h-3.5" />
              <span>LiDAR &amp; Sonar Loop</span>
            </button>
          </div>

          <select
            aria-label="Load programming template"
            value=""
            onChange={(e) => {
              const tpl = LOGIC_GRAPH_TEMPLATES.find((t) => t.id === e.target.value);
              if (tpl) {
                setGraph(tpl.build());
                setPendingSource(null);
                showNotice('ok', `Loaded "${tpl.label}" template.`);
              }
            }}
            className="text-xs font-medium bg-white border border-slate-200 rounded-md px-2.5 py-1.5 text-slate-700"
          >
            <option value="" disabled>
              Load Template…
            </option>
            {LOGIC_GRAPH_TEMPLATES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setLiveSimPlaying((v) => !v)}
            className={`px-2.5 py-1.5 rounded-md border text-xs font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
              liveSimPlaying
                ? 'border-sky-300 bg-sky-50 text-sky-900 font-semibold'
                : 'border-slate-200 bg-white text-slate-700'
            }`}
          >
            <Play className="w-3.5 h-3.5" />
            <span>{liveSimPlaying ? 'Debug Live' : 'Debug Paused'}</span>
          </button>

          <button
            type="button"
            onClick={() => handleSaveGraph(false)}
            className="px-3 py-1.5 rounded-md border border-[#174D36]/25 bg-white hover:bg-[#EEF6F0] text-xs font-semibold text-[#174D36] flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save Logic</span>
          </button>

          <button
            type="button"
            onClick={() => {
              handleSaveGraph(true);
              onDeployToFarmWorld?.();
            }}
            className="px-3 py-1.5 rounded-md bg-[#174D36] hover:bg-[#1f6246] text-white text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Rocket className="w-3.5 h-3.5" />
            <span>Deploy Bot</span>
          </button>
        </div>
      </div>

      {notice && (
        <div
          className={`px-4 py-2 text-xs font-medium border-b ${
            notice.kind === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          {notice.text}
        </div>
      )}

      {evaluation.missingHardwareWarnings.length > 0 && (
        <div className="px-4 py-2 bg-amber-50 border-b border-amber-200 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
            <span>{evaluation.missingHardwareWarnings[0]}</span>
          </div>
          <div className="flex items-center gap-2">
            {(!hasLidarOnRover || !hasSonarOnRover) && (
              <button
                type="button"
                onClick={() => handleMountSensorsOnRover(!hasLidarOnRover, !hasSonarOnRover, false)}
                className="px-2.5 py-1 rounded bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
              >
                Mount {!hasLidarOnRover && !hasSonarOnRover ? 'LiDAR (-140 FC) + Sonar' : !hasLidarOnRover ? 'LiDAR (-140 FC)' : 'Ultrasonic (Free)'}
              </button>
            )}
            {onOpenSnapGridBuilder && (
              <button
                type="button"
                onClick={onOpenSnapGridBuilder}
                className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
              >
                Open 3D Builder
              </button>
            )}
          </div>
        </div>
      )}

      {studioTab === 'graph' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[580px]">
          {/* Left Node Palette (Hardware Gated) */}
          <aside className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-slate-200 bg-slate-50 p-3 space-y-3 overflow-y-auto max-h-[610px]">
            <div className="text-[11px] text-slate-600">
              Click a node to add it. Hardware nodes unlock automatically when mounted in 3D Snap-Grid.
            </div>

            {categories.map((cat) => (
              <div key={cat} className="space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-500">
                  {cat}
                </div>
                {LOGIC_NODE_LIST.filter((s) => s.category === cat).map((spec) => {
                  const locked = Boolean(
                    spec.requiredCapability && !capabilitySet.has(spec.requiredCapability)
                  );
                  return (
                    <button
                      key={spec.kind}
                      type="button"
                      onClick={() => handleAddNode(spec.kind)}
                      className={`w-full p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                        locked
                          ? 'border-slate-200 bg-slate-100/70 text-slate-400'
                          : 'border-slate-200 bg-white hover:border-[#174D36] text-slate-900'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold truncate">{spec.title}</span>
                        {locked ? (
                          <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        ) : (
                          <Plus className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                        )}
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5 line-clamp-2">
                        {locked
                          ? `Requires "${spec.requiredCapability}" block on rover`
                          : spec.description}
                      </div>
                    </button>
                  );
                })}
              </div>
            ))}
          </aside>

          {/* Center: Visual SVG + Node Canvas */}
          <div
            ref={canvasRef}
            onPointerMove={handleCanvasPointerMove}
            onPointerUp={handleCanvasPointerUp}
            onPointerLeave={handleCanvasPointerUp}
            className="lg:col-span-6 relative min-h-[540px] bg-[#0F1722] overflow-auto select-none"
            style={{
              backgroundImage:
                'radial-gradient(rgba(148, 163, 184, 0.22) 1px, transparent 1px)',
              backgroundSize: '20px 20px',
            }}
          >
            <div className="relative w-[920px] h-[640px]">
              {/* SVG Bezier Wires Layer */}
              <svg className="absolute inset-0 w-full h-full pointer-events-none">
                {graph.wires.map((w) => {
                  const fromNode = graph.nodes.find((n) => n.id === w.fromNodeId);
                  const toNode = graph.nodes.find((n) => n.id === w.toNodeId);
                  if (!fromNode || !toNode) return null;
                  const fromSpec = LOGIC_NODE_SPECS[fromNode.kind];
                  const toSpec = LOGIC_NODE_SPECS[toNode.kind];
                  const outIdx = fromSpec.outputs.findIndex((p) => p.id === w.fromPortId);
                  const inIdx = toSpec.inputs.findIndex((p) => p.id === w.toPortId);
                  if (outIdx < 0 || inIdx < 0) return null;

                  const p1 = getPortPosition(fromNode, 'out', outIdx);
                  const p2 = getPortPosition(toNode, 'in', inIdx);
                  const c1x = p1.x + Math.max(48, Math.abs(p2.x - p1.x) * 0.45);
                  const c2x = p2.x - Math.max(48, Math.abs(p2.x - p1.x) * 0.45);
                  const d = `M ${p1.x} ${p1.y} C ${c1x} ${p1.y}, ${c2x} ${p2.y}, ${p2.x} ${p2.y}`;

                  const val = evaluation.nodeOutputs[fromNode.id]?.[w.fromPortId];
                  const activeFlow =
                    typeof val === 'boolean' ? val : typeof val === 'number' && Math.abs(val) > 0.05;

                  return (
                    <g
                      key={w.id}
                      className="pointer-events-auto cursor-pointer"
                      onClick={() =>
                        setGraph((prev) => ({
                          ...prev,
                          wires: prev.wires.filter((item) => item.id !== w.id),
                        }))
                      }
                    >
                      <path d={d} fill="none" stroke="transparent" strokeWidth={12} />
                      <path
                        d={d}
                        fill="none"
                        stroke={activeFlow ? '#34d399' : '#64748b'}
                        strokeWidth={activeFlow ? 2.8 : 2}
                      />
                    </g>
                  );
                })}
              </svg>

              {/* Draggable Nodes */}
              {graph.nodes.map((node) => {
                const spec = LOGIC_NODE_SPECS[node.kind];
                const isSelected = selectedNodeId === node.id;
                const isMissingHw = Boolean(
                  spec.requiredCapability && !capabilitySet.has(spec.requiredCapability)
                );
                const outVals = evaluation.nodeOutputs[node.id] ?? {};
                const rowCount = Math.max(spec.inputs.length, spec.outputs.length, 1);

                return (
                  <div
                    key={node.id}
                    onClick={() => setSelectedNodeId(node.id)}
                    style={{
                      left: node.x,
                      top: node.y,
                      width: NODE_WIDTH,
                      minHeight: HEADER_H + 16 + rowCount * PORT_ROW_H,
                    }}
                    className={`absolute rounded-lg border bg-[#16202E] text-white shadow-lg transition-shadow ${
                      isMissingHw
                        ? 'border-rose-500'
                        : isSelected
                        ? 'border-sky-400 ring-2 ring-sky-400/30'
                        : 'border-slate-600/80'
                    }`}
                  >
                    {/* Node Header (Drag Handle) */}
                    <div
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        draggingRef.current = {
                          nodeId: node.id,
                          startX: e.clientX,
                          startY: e.clientY,
                          origX: node.x,
                          origY: node.y,
                        };
                        setSelectedNodeId(node.id);
                      }}
                      className={`px-2.5 h-[34px] rounded-t-lg flex items-center justify-between gap-1.5 cursor-grab active:cursor-grabbing ${
                        spec.category === 'Sensors'
                          ? 'bg-sky-900/80'
                          : spec.category === 'Logic & Control'
                          ? 'bg-amber-900/75'
                          : 'bg-emerald-900/80'
                      }`}
                    >
                      <span className="text-[11px] font-semibold truncate">{spec.title}</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteNode(node.id);
                        }}
                        title="Delete node"
                        className="text-slate-300 hover:text-rose-300 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>

                    {/* Ports Rows */}
                    <div className="px-2 py-2 space-y-1 text-[10px]">
                      {Array.from({ length: rowCount }).map((_, idx) => {
                        const inPort = spec.inputs[idx];
                        const outPort = spec.outputs[idx];
                        const outVal = outPort ? outVals[outPort.id] : undefined;
                        const isPendingOut =
                          pendingSource?.nodeId === node.id &&
                          pendingSource?.portId === outPort?.id;

                        return (
                          <div key={idx} className="h-[20px] flex items-center justify-between gap-1">
                            {inPort ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handlePortClick(node.id, inPort.id, 'in', inPort.type);
                                }}
                                title={`Input (${inPort.type}) — click to connect or clear`}
                                className="flex items-center gap-1.5 text-slate-200 hover:text-sky-300 cursor-pointer truncate"
                              >
                                <span
                                  className={`w-2.5 h-2.5 rounded-full border shrink-0 ${
                                    inPort.type === 'boolean'
                                      ? 'border-emerald-400 bg-emerald-500/40'
                                      : 'border-sky-400 bg-sky-500/40'
                                  }`}
                                />
                                <span className="truncate">{inPort.label}</span>
                              </button>
                            ) : (
                              <span />
                            )}

                            {outPort ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handlePortClick(node.id, outPort.id, 'out', outPort.type);
                                }}
                                title={`Output (${outPort.type}) — click then click an input port`}
                                className="flex items-center gap-1.5 text-slate-200 hover:text-emerald-300 cursor-pointer ml-auto truncate"
                              >
                                <span className="truncate">
                                  {outPort.label}
                                  {outVal !== undefined && (
                                    <span className="ml-1 font-mono text-emerald-300">
                                      {typeof outVal === 'boolean'
                                        ? outVal
                                          ? 'T'
                                          : 'F'
                                        : Number(outVal).toFixed(1)}
                                    </span>
                                  )}
                                </span>
                                <span
                                  className={`w-2.5 h-2.5 rounded-full border shrink-0 ${
                                    isPendingOut
                                      ? 'border-amber-300 bg-amber-400'
                                      : outPort.type === 'boolean'
                                      ? 'border-emerald-400 bg-emerald-500/50'
                                      : 'border-sky-400 bg-sky-500/50'
                                  }`}
                                />
                              </button>
                            ) : (
                              <span />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="sticky bottom-2 left-2 mx-2 mb-2 pointer-events-none flex items-center justify-between text-[10px] text-slate-300 bg-[#0c131c]/90 border border-white/15 rounded-lg px-3 py-1.5">
              <span>
                {pendingSource
                  ? `Wiring from ${pendingSource.portId} (${pendingSource.type}) — click a matching input port`
                  : 'Drag node headers to arrange · Click output dot → input dot to wire · Click wire to delete'}
              </span>
              {pendingSource && (
                <button
                  type="button"
                  onClick={() => setPendingSource(null)}
                  className="pointer-events-auto text-amber-300 font-semibold cursor-pointer ml-2"
                >
                  Cancel Wire
                </button>
              )}
            </div>
          </div>

          {/* Right: Parameters, Live Signal Inspector & Build Coach */}
          <aside className="lg:col-span-3 border-t lg:border-t-0 lg:border-l border-slate-200 bg-white p-4 space-y-4 overflow-y-auto max-h-[610px]">
            {/* Selected Node Parameter Editor */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <Sliders className="w-3.5 h-3.5 text-emerald-700" />
                <span>Node Parameters</span>
              </div>
              {selectedNode ? (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 space-y-2 text-xs">
                  <div className="font-semibold text-slate-900">
                    {LOGIC_NODE_SPECS[selectedNode.kind].title}
                  </div>
                  {Object.entries(selectedNode.params).length === 0 ? (
                    <div className="text-[11px] text-slate-500">No configurable parameters.</div>
                  ) : (
                    Object.entries(selectedNode.params).map(([key, val]) => (
                      <label key={key} className="block space-y-0.5">
                        <span className="text-[11px] text-slate-600 font-mono">{key}</span>
                        {typeof val === 'number' ? (
                          <input
                            type="number"
                            step={
                              key.includes('kp') ||
                              key.includes('Kp') ||
                              key.includes('Throttle') ||
                              key.includes('Gain') ||
                              key.includes('Dist') ||
                              key.includes('Radius')
                                ? 0.05
                                : 1
                            }
                            value={val}
                            onChange={(e) => {
                              const num = Number(e.target.value);
                              setGraph((prev) => ({
                                ...prev,
                                nodes: prev.nodes.map((n) =>
                                  n.id === selectedNode.id
                                    ? { ...n, params: { ...n.params, [key]: num } }
                                    : n
                                ),
                              }));
                            }}
                            className="w-full px-2 py-1 rounded border border-slate-200 bg-white font-mono text-xs"
                          />
                        ) : (
                          <input
                            type="text"
                            value={String(val)}
                            onChange={(e) => {
                              const txt = e.target.value;
                              setGraph((prev) => ({
                                ...prev,
                                nodes: prev.nodes.map((n) =>
                                  n.id === selectedNode.id
                                    ? { ...n, params: { ...n.params, [key]: txt } }
                                    : n
                                ),
                              }));
                            }}
                            className="w-full px-2 py-1 rounded border border-slate-200 bg-white font-mono text-xs"
                          />
                        )}
                      </label>
                    ))
                  )}
                </div>
              ) : (
                <div className="text-[11px] text-slate-500">Select a node on the canvas to edit tuning.</div>
              )}
            </div>

            {/* Live Signal Inspector & Simulated Sensor Test Bench */}
            <div className="rounded-lg border border-slate-200 p-2.5 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-800 flex items-center gap-1">
                  <Cpu className="w-3.5 h-3.5 text-sky-700" />
                  Live Output Signals
                </span>
                <span className="text-[10px] font-mono tabular-nums text-slate-500">
                  Clarity {Math.round(envPhysics.sensorClarityFactor * 100)}%
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5 font-mono tabular-nums text-[11px]">
                <div className="bg-slate-50 border border-slate-200 rounded px-2 py-1">
                  Throttle: <strong>{evaluation.axleThrottle.toFixed(2)}</strong>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded px-2 py-1">
                  Steer: <strong>{evaluation.steerNorm.toFixed(2)}</strong>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded px-2 py-1">
                  Avoid Loop:{' '}
                  <strong className={evaluation.avoidanceActive ? 'text-amber-700' : 'text-emerald-700'}>
                    {evaluation.avoidanceActive ? 'ACTIVE' : 'CLEAR'}
                  </strong>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded px-2 py-1">
                  Tracks L/R:{' '}
                  <strong>
                    {evaluation.leftTrackCmd.toFixed(1)}/{evaluation.rightTrackCmd.toFixed(1)}
                  </strong>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded px-2 py-1">
                  Arm IK:{' '}
                  <strong>
                    {evaluation.shoulderDeg}°/{evaluation.elbowDeg}°
                  </strong>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded px-2 py-1">
                  Laser: <strong>{evaluation.fireLaser ? 'FIRE' : 'IDLE'}</strong>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded px-2 py-1">
                  Prune:{' '}
                  <strong>
                    {evaluation.pruneActive
                      ? 'PRUNE'
                      : evaluation.pollinateActive
                      ? 'POLL'
                      : 'OFF'}
                  </strong>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded px-2 py-1">
                  Seed/Harv:{' '}
                  <strong>
                    {evaluation.plantSeedActive
                      ? 'SEED'
                      : evaluation.harvestActive
                      ? 'HARV'
                      : 'OFF'}
                  </strong>
                </div>
              </div>

              <div className="pt-1 border-t border-slate-100 space-y-1.5 text-[11px]">
                <label className="block">
                  <span className="text-slate-600 font-mono tabular-nums">
                    LiDAR Front Dist ({testSensors.frontObstacleDistM.toFixed(1)} m)
                  </span>
                  <input
                    type="range"
                    min={0.35}
                    max={4.5}
                    step={0.15}
                    value={testSensors.frontObstacleDistM}
                    onChange={(e) =>
                      setTestSensors((s) => ({
                        ...s,
                        frontObstacleDistM: Number(e.target.value),
                        ultrasonicCenterDistM: Number(e.target.value),
                      }))
                    }
                    className="w-full accent-sky-600"
                  />
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="text-slate-600 font-mono tabular-nums">
                      Sonar L ({testSensors.ultrasonicLeftDistM.toFixed(1)}m)
                    </span>
                    <input
                      type="range"
                      min={0.3}
                      max={3.2}
                      step={0.1}
                      value={testSensors.ultrasonicLeftDistM}
                      onChange={(e) =>
                        setTestSensors((s) => ({
                          ...s,
                          ultrasonicLeftDistM: Number(e.target.value),
                        }))
                      }
                      className="w-full accent-cyan-600"
                    />
                  </label>
                  <label className="block">
                    <span className="text-slate-600 font-mono tabular-nums">
                      Sonar R ({testSensors.ultrasonicRightDistM.toFixed(1)}m)
                    </span>
                    <input
                      type="range"
                      min={0.3}
                      max={3.2}
                      step={0.1}
                      value={testSensors.ultrasonicRightDistM}
                      onChange={(e) =>
                        setTestSensors((s) => ({
                          ...s,
                          ultrasonicRightDistM: Number(e.target.value),
                        }))
                      }
                      className="w-full accent-cyan-600"
                    />
                  </label>
                </div>
                <div className="flex items-center justify-between">
                  <span>Test Weed Lock</span>
                  <input
                    type="checkbox"
                    checked={testSensors.weedDetected}
                    onChange={(e) =>
                      setTestSensors((s) => ({ ...s, weedDetected: e.target.checked }))
                    }
                  />
                </div>
                <div className="flex items-center justify-between">
                  <span>Test Blight Shoot</span>
                  <input
                    type="checkbox"
                    checked={testSensors.blightDetected}
                    onChange={(e) =>
                      setTestSensors((s) => ({ ...s, blightDetected: e.target.checked }))
                    }
                  />
                </div>
                <div className="flex items-center justify-between">
                  <span>Test Bare Soil Spot</span>
                  <input
                    type="checkbox"
                    checked={testSensors.barePlotDetected}
                    onChange={(e) =>
                      setTestSensors((s) => ({ ...s, barePlotDetected: e.target.checked }))
                    }
                  />
                </div>
                <div className="flex items-center justify-between">
                  <span>Test Border Intruder</span>
                  <input
                    type="checkbox"
                    checked={testSensors.intruderAlert}
                    onChange={(e) =>
                      setTestSensors((s) => ({ ...s, intruderAlert: e.target.checked }))
                    }
                  />
                </div>
              </div>
            </div>

            {/* Build Coach Checklist */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                <span>Build Coach</span>
                <span className="font-mono text-[11px] text-emerald-700 tabular-nums">
                  {coachAudit.passedCount}/{coachAudit.totalCount} Ready
                </span>
              </div>
              {coachAudit.checks.map((chk) => (
                <div
                  key={chk.id}
                  className={`rounded-lg border p-2 text-[11px] flex items-start gap-2 ${
                    chk.passed
                      ? 'border-emerald-200 bg-emerald-50/60 text-emerald-900'
                      : 'border-amber-200 bg-amber-50/60 text-amber-950'
                  }`}
                >
                  {chk.passed ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <div className="font-semibold">{chk.title}</div>
                    <div className="text-[10px] opacity-85">{chk.detail}</div>
                  </div>
                </div>
              ))}
            </div>
          </aside>
        </div>
      ) : (
        /* Closed-Loop LiDAR & Ultrasonic Avoidance Simulation Stage */
        <div className="flex flex-col bg-white">
          {/* Top Telemetry & Execution Ribbon */}
          <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className={`font-semibold font-mono ${simStatusGlyph.cls}`}>
                {simStatusGlyph.glyph}
              </span>
              <span className="text-slate-300">|</span>
              <span className="font-mono tabular-nums text-slate-700">
                T+{avoidLoopState.timeSec.toFixed(1)}s
              </span>
              <span className="text-slate-300">|</span>
              <span className="text-slate-600 truncate max-w-[360px]">
                {avoidLoopState.statusNote}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(!hasLidarOnRover || !hasSonarOnRover || !hasAvoidanceLoopNode) && (
                <button
                  type="button"
                  onClick={() =>
                    handleMountSensorsOnRover(!hasLidarOnRover, !hasSonarOnRover, true)
                  }
                  className="px-2.5 py-1.5 rounded-md bg-cyan-700 hover:bg-cyan-600 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  Auto-Fit Sensors &amp; Avoidance Loop
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  if (avoidLoopState.goalReached) {
                    setAvoidLoopState(createAvoidanceLoopState(avoidScenarioId, envPhysics));
                    setAvoidLoopRunning(true);
                  } else {
                    setAvoidLoopRunning((r) => !r);
                  }
                }}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                  avoidLoopRunning
                    ? 'bg-amber-600 hover:bg-amber-700 text-white'
                    : 'bg-[#174D36] hover:bg-[#1f6246] text-white'
                }`}
              >
                {avoidLoopRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{avoidLoopRunning ? 'Pause Loop' : avoidLoopState.goalReached ? 'Replay Loop' : 'Run Loop'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setAvoidLoopRunning(false);
                  setAvoidLoopState((prev) =>
                    stepAvoidanceLoopSimulation(
                      prev,
                      graph,
                      physics.capabilities,
                      physics,
                      envPhysics,
                      0.08
                    )
                  );
                }}
                className="px-2.5 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                <StepForward className="w-3.5 h-3.5" />
                <span>Step</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setAvoidLoopRunning(false);
                  setAvoidLoopState(createAvoidanceLoopState(avoidScenarioId, envPhysics));
                }}
                className="px-2.5 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            </div>
          </div>

          {/* Main Asymmetric Split Console */}
          <div className="grid grid-cols-1 lg:grid-cols-12 border-b border-slate-200">
            {/* Left Parameter & Live Sensor Array Column */}
            <aside className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 bg-slate-50 p-4 space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-800">
                  Obstacle Corridor Scenario
                </label>
                <select
                  value={avoidScenarioId}
                  onChange={(e) => {
                    const nextId = e.target.value as AvoidanceScenarioId;
                    setAvoidScenarioId(nextId);
                    setAvoidLoopRunning(false);
                    setAvoidLoopState(createAvoidanceLoopState(nextId, envPhysics));
                  }}
                  className="w-full px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-md text-slate-800"
                >
                  {AVOIDANCE_SCENARIO_PRESETS.map((sc) => (
                    <option key={sc.id} value={sc.id}>
                      {sc.label}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-600">
                  {AVOIDANCE_SCENARIO_PRESETS.find((s) => s.id === avoidScenarioId)?.description}
                </p>
              </div>

              <div className="space-y-1.5 pt-2 border-t border-slate-200">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                  <span>Click Field to Place Hazard</span>
                  <button
                    type="button"
                    onClick={() =>
                      setAvoidLoopState((prev) => ({
                        ...prev,
                        obstacles: [],
                      }))
                    }
                    className="text-[11px] font-medium text-rose-700 hover:underline cursor-pointer"
                  >
                    Clear All
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'boulder', label: 'Boulder' },
                      { id: 'crate', label: 'Crate' },
                      { id: 'mud_trench', label: 'Mud Sink' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setPlaceObstacleKind(item.id)}
                      className={`px-2 py-1.5 rounded-md border text-[11px] font-semibold cursor-pointer ${
                        placeObstacleKind === item.id
                          ? 'border-cyan-600 bg-cyan-50 text-cyan-900'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 40kHz Ultrasonic Tri-Sector Echo Readout */}
              <div className="space-y-2 pt-2 border-t border-slate-200">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                  <span>40kHz Ultrasonic Sonar Cones</span>
                  <span className="font-mono text-[11px] text-slate-500">
                    {hasSonarOnRover ? 'ACTIVE' : 'UNMOUNTED'}
                  </span>
                </div>
                {avoidLoopState.lastScan.ultrasonicCones.map((cone) => {
                  const fillPct = Math.min(100, Math.round((cone.distanceM / cone.maxRangeM) * 100));
                  return (
                    <div key={cone.sector} className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                        <span className="text-slate-700">
                          {cone.sector === 'left'
                            ? 'Left (+32°)'
                            : cone.sector === 'center'
                            ? 'Center (0°)'
                            : 'Right (-32°)'}
                        </span>
                        <span className={cone.triggered ? 'text-amber-700 font-semibold' : 'text-slate-900'}>
                          {cone.distanceM.toFixed(2)} m {cone.triggered ? '▲' : ''}
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-slate-200 rounded-xs overflow-hidden">
                        <div
                          className={`h-full ${cone.triggered ? 'bg-amber-500' : 'bg-cyan-600'}`}
                          style={{ width: `${fillPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* LiDAR 360° Corridor Vector & Loop Feedback */}
              <div className="space-y-1.5 pt-2 border-t border-slate-200">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                  <span>360° LiDAR &amp; Loop Control</span>
                  <span className="font-mono text-[11px] text-slate-500">
                    {hasLidarOnRover ? '72 BEAMS' : 'UNMOUNTED'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-[11px] font-mono tabular-nums">
                  <div className="bg-white border border-slate-200 rounded px-2 py-1.5">
                    <div className="text-slate-500">Front Corridor</div>
                    <div className="font-semibold text-slate-900">
                      {avoidLoopState.lastScan.frontDistM.toFixed(2)} m
                    </div>
                  </div>
                  <div className="bg-white border border-slate-200 rounded px-2 py-1.5">
                    <div className="text-slate-500">Clear Steer Bias</div>
                    <div className="font-semibold text-slate-900">
                      {avoidLoopState.lastScan.clearSteer >= 0 ? '+' : ''}
                      {avoidLoopState.lastScan.clearSteer.toFixed(2)}
                    </div>
                  </div>
                  <div className="bg-white border border-slate-200 rounded px-2 py-1.5">
                    <div className="text-slate-500">Steer Command</div>
                    <div className="font-semibold text-slate-900">
                      {((avoidLoopState.lastEval?.steerNorm ?? 0) * 35).toFixed(1)}°
                    </div>
                  </div>
                  <div className="bg-white border border-slate-200 rounded px-2 py-1.5">
                    <div className="text-slate-500">Cross-Track Err</div>
                    <div className="font-semibold text-slate-900">
                      {Math.round((avoidLoopState.roverY - avoidLoopState.targetRowY) * 100)} cm
                    </div>
                  </div>
                </div>
              </div>
            </aside>

            {/* Main SVG Raycast & Path-Correction Viewport */}
            <div className="lg:col-span-8 bg-[#0B111A] p-4 flex flex-col justify-between">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 text-[11px] text-slate-300 font-mono tabular-nums">
                <span>
                  Rover Pose: X={avoidLoopState.roverX.toFixed(2)}m · Y={avoidLoopState.roverY.toFixed(2)}m · Heading={((avoidLoopState.roverHeadingRad * 180) / Math.PI).toFixed(1)}°
                </span>
                <span>
                  {hoverFieldCoord
                    ? `Cursor: (${hoverFieldCoord.xM.toFixed(2)}m, ${hoverFieldCoord.yM.toFixed(2)}m) · Click to drop ${placeObstacleKind}`
                    : 'Hover field to inspect coordinates · Click to place obstacle'}
                </span>
              </div>

              <svg
                viewBox={`0 0 ${SVG_W} ${SVG_H}`}
                onClick={handleSvgFieldClick}
                onMouseMove={handleSvgFieldMove}
                onMouseLeave={() => setHoverFieldCoord(null)}
                className="w-full h-auto rounded-lg border border-slate-800 bg-[#070B12] cursor-crosshair select-none"
              >
                {/* Field Grid Lines */}
                {[0, 2, 4, 6, 8, 10, 12, 14, 16].map((xM) => {
                  const pTop = fieldToSvg(xM, FIELD_CORRIDOR_HALF_W_M);
                  const pBot = fieldToSvg(xM, -FIELD_CORRIDOR_HALF_W_M);
                  return (
                    <g key={`gx_${xM}`}>
                      <line
                        x1={pTop.sx}
                        y1={pTop.sy}
                        x2={pBot.sx}
                        y2={pBot.sy}
                        stroke="#1E293B"
                        strokeWidth={1}
                      />
                      <text
                        x={pBot.sx}
                        y={SVG_H - 6}
                        textAnchor="middle"
                        fill="#64748B"
                        fontSize={10}
                        fontFamily="monospace"
                      >
                        {xM}m
                      </text>
                    </g>
                  );
                })}

                {/* Crop Row Ridges (-1.5m, 0m nominal centerline, +1.5m) */}
                {[-1.5, 0, 1.5].map((yM) => {
                  const pL = fieldToSvg(0, yM);
                  const pR = fieldToSvg(FIELD_CORRIDOR_LENGTH_M, yM);
                  const isNominal = yM === 0;
                  return (
                    <line
                      key={`row_${yM}`}
                      x1={pL.sx}
                      y1={pL.sy}
                      x2={pR.sx}
                      y2={pR.sy}
                      stroke={isNominal ? '#10B981' : '#1E293B'}
                      strokeOpacity={isNominal ? 0.55 : 0.9}
                      strokeWidth={isNominal ? 1.8 : 1.2}
                      strokeDasharray={isNominal ? '6 5' : undefined}
                    />
                  );
                })}

                {/* Goal Waypoint Marker */}
                {(() => {
                  const g = fieldToSvg(FIELD_GOAL_X_M, avoidLoopState.targetRowY);
                  return (
                    <g>
                      <line
                        x1={g.sx}
                        y1={PAD_Y}
                        x2={g.sx}
                        y2={SVG_H - PAD_Y}
                        stroke="#10B981"
                        strokeOpacity={0.35}
                        strokeDasharray="3 4"
                      />
                      <circle cx={g.sx} cy={g.sy} r={7} fill="#10B981" fillOpacity={0.25} stroke="#10B981" strokeWidth={1.8} />
                      <text x={g.sx - 6} y={g.sy - 12} textAnchor="end" fill="#6EE7B7" fontSize={10} fontFamily="monospace">
                        GOAL 14.6m
                      </text>
                    </g>
                  );
                })()}

                {/* 360° LiDAR Raycast Beams */}
                {hasLidarOnRover &&
                  avoidLoopState.lastScan.lidarRays.map((ray, idx) => {
                    const o = fieldToSvg(avoidLoopState.roverX, avoidLoopState.roverY);
                    const h = fieldToSvg(ray.hitX, ray.hitY);
                    return (
                      <g key={`ray_${idx}`}>
                        <line
                          x1={o.sx}
                          y1={o.sy}
                          x2={h.sx}
                          y2={h.sy}
                          stroke={ray.hit && ray.kind !== 'boundary' ? '#F59E0B' : '#06B6D4'}
                          strokeOpacity={ray.hit && ray.kind !== 'boundary' ? 0.42 : 0.14}
                          strokeWidth={1}
                        />
                        {ray.hit && (
                          <circle
                            cx={h.sx}
                            cy={h.sy}
                            r={ray.kind === 'boundary' ? 1.5 : 2.5}
                            fill={ray.kind === 'boundary' ? '#38BDF8' : '#F59E0B'}
                          />
                        )}
                      </g>
                    );
                  })}

                {/* Triple-Cone 40kHz Ultrasonic Sonar Wedges */}
                {hasSonarOnRover &&
                  avoidLoopState.lastScan.ultrasonicCones.map((cone) => (
                    <path
                      key={cone.sector}
                      d={buildConePath(
                        avoidLoopState.roverX,
                        avoidLoopState.roverY,
                        avoidLoopState.roverHeadingRad,
                        cone.centerAngleDeg,
                        cone.halfAngleDeg,
                        cone.distanceM
                      )}
                      fill={cone.triggered ? '#F59E0B' : '#06B6D4'}
                      fillOpacity={cone.triggered ? 0.22 : 0.1}
                      stroke={cone.triggered ? '#FBBF24' : '#22D3EE'}
                      strokeOpacity={0.7}
                      strokeWidth={1.2}
                    />
                  ))}

                {/* Field Obstacles */}
                {avoidLoopState.obstacles.map((obs) => {
                  const c = fieldToSvg(obs.xM, obs.yM);
                  const rPx = meterToSvgX(obs.radiusM);
                  const safetyPx = meterToSvgX(obs.radiusM + ROVER_RADIUS_M + 0.35);
                  const fill =
                    obs.kind === 'boulder'
                      ? '#64748B'
                      : obs.kind === 'crate'
                      ? '#D97706'
                      : obs.kind === 'mud_trench'
                      ? '#78350F'
                      : '#2563EB';
                  return (
                    <g key={obs.id}>
                      <circle
                        cx={c.sx}
                        cy={c.sy}
                        r={safetyPx}
                        fill="none"
                        stroke="#F59E0B"
                        strokeOpacity={0.28}
                        strokeDasharray="3 3"
                      />
                      <circle
                        cx={c.sx}
                        cy={c.sy}
                        r={rPx}
                        fill={fill}
                        fillOpacity={0.85}
                        stroke="#E2E8F0"
                        strokeWidth={1.2}
                      />
                      <text
                        x={c.sx}
                        y={c.sy - rPx - 5}
                        textAnchor="middle"
                        fill="#CBD5E1"
                        fontSize={9}
                        fontFamily="monospace"
                      >
                        {obs.label}
                      </text>
                    </g>
                  );
                })}

                {/* Dynamically Corrected Rover Trail */}
                {avoidLoopState.trail.map((pt, idx) => {
                  if (idx === 0) return null;
                  const prev = avoidLoopState.trail[idx - 1];
                  const p1 = fieldToSvg(prev.xM, prev.yM);
                  const p2 = fieldToSvg(pt.xM, pt.yM);
                  return (
                    <line
                      key={`tr_${idx}`}
                      x1={p1.sx}
                      y1={p1.sy}
                      x2={p2.sx}
                      y2={p2.sy}
                      stroke={pt.avoidanceActive ? '#F59E0B' : '#34D399'}
                      strokeWidth={2.6}
                      strokeLinecap="round"
                    />
                  );
                })}

                {/* Agricultural Rover Footprint */}
                {(() => {
                  const rv = fieldToSvg(avoidLoopState.roverX, avoidLoopState.roverY);
                  const rotDeg = (-avoidLoopState.roverHeadingRad * 180) / Math.PI;
                  const bodyW = meterToSvgX(0.58);
                  const bodyH = meterToSvgX(0.42);
                  return (
                    <g transform={`translate(${rv.sx}, ${rv.sy}) rotate(${rotDeg})`}>
                      <rect
                        x={-bodyW / 2}
                        y={-bodyH / 2}
                        width={bodyW}
                        height={bodyH}
                        rx={4}
                        fill="#174D36"
                        stroke="#38BDF8"
                        strokeWidth={1.8}
                      />
                      <polygon
                        points={`${bodyW / 2 + 5},0 ${bodyW / 2 - 4},-5 ${bodyW / 2 - 4},5`}
                        fill="#22D3EE"
                      />
                    </g>
                  );
                })()}
              </svg>

              <div className="pt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-400">
                <span>Dashed Green: Nominal Row · Solid Green: Cruise · Solid Amber: Active Path Correction</span>
                <span>Cyan Cones: 40kHz Ultrasonic · Amber Points: LiDAR Echoes</span>
              </div>
            </div>
          </div>

          {/* Bottom KPI Strip & Closed-Loop Time-Series Telemetry */}
          <div className="p-4 space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="border border-slate-200 rounded-lg p-3 bg-slate-50/70">
                <div className="text-[11px] font-medium text-slate-500">Min Obstacle Clearance</div>
                <div className="text-xl font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
                  {avoidLoopState.minObstacleClearanceM.toFixed(2)}
                  <span className="text-xs text-slate-500 ml-1">m</span>
                </div>
              </div>
              <div className="border border-slate-200 rounded-lg p-3 bg-slate-50/70">
                <div className="text-[11px] font-medium text-slate-500">Max Cross-Track Offset</div>
                <div className="text-xl font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
                  {avoidLoopState.maxCrossTrackCm}
                  <span className="text-xs text-slate-500 ml-1">cm</span>
                </div>
              </div>
              <div className="border border-slate-200 rounded-lg p-3 bg-slate-50/70">
                <div className="text-[11px] font-medium text-slate-500">Active Correction Duty</div>
                <div className="text-xl font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
                  {avoidDutyPct}
                  <span className="text-xs text-slate-500 ml-1">%</span>
                </div>
              </div>
              <div className="border border-slate-200 rounded-lg p-3 bg-slate-50/70">
                <div className="text-[11px] font-medium text-slate-500">Live Min Sonar / Impacts</div>
                <div className="text-xl font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
                  {minSonarSimM.toFixed(2)}
                  <span className="text-xs text-slate-500 ml-1">m</span>
                  <span className={`text-xs ml-2 ${avoidLoopState.collisionCount > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                    ({avoidLoopState.collisionCount} hits)
                  </span>
                </div>
              </div>
            </div>

            <div className="border border-slate-200 rounded-lg p-3 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <div className="text-xs font-semibold text-slate-800">
                  Closed-Loop Sensor Clearance &amp; Path-Correction Error
                </div>
                <div className="text-[11px] font-mono text-slate-500">
                  Cyan: LiDAR Front (m) · Amber: Min Sonar (m) · Emerald: Cross-Track (m)
                </div>
              </div>
              <div className="h-[170px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={avoidLoopState.telemetry.map((pt) => ({
                      ...pt,
                      crossTrackM: Number((pt.crossTrackCm / 100).toFixed(2)),
                    }))}
                    margin={{ top: 6, right: 12, left: -12, bottom: 2 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis
                      dataKey="timeSec"
                      tick={{ fontSize: 10, fill: '#64748B' }}
                      tickFormatter={(v) => `${v}s`}
                    />
                    <YAxis tick={{ fontSize: 10, fill: '#64748B' }} domain={[0, 4.6]} />
                    <Tooltip
                      contentStyle={{
                        fontSize: 11,
                        fontFamily: 'monospace',
                        borderRadius: 6,
                        borderColor: '#CBD5E1',
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="frontDistM"
                      name="LiDAR Front (m)"
                      stroke="#06B6D4"
                      strokeWidth={2}
                      dot={false}
                      isAnimationActive={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="ultrasonicMinM"
                      name="Ultrasonic Min (m)"
                      stroke="#F59E0B"
                      strokeWidth={1.8}
                      strokeDasharray="4 3"
                      dot={false}
                      isAnimationActive={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="crossTrackM"
                      name="Row Offset (m)"
                      stroke="#10B981"
                      strokeWidth={2}
                      dot={false}
                      isAnimationActive={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
