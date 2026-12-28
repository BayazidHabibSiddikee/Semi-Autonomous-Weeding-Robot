import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Lock,
  Play,
  Plus,
  Rocket,
  Save,
  Sliders,
  Trash2,
  Workflow,
} from 'lucide-react';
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
  evaluateBotLogicGraph,
} from '../game/botLogicGraphEngine';
import { computeEffectiveEnvironment } from '../game/farmCareerCatalog';
import { solveSnapGridEngineering } from '../game/snapGridBuilderEngine';
import { careerEconomyStore } from '../services/careerEconomyService';

interface Props {
  onLogEvent?: (msg: string) => void;
  onDeployToFarmWorld?: () => void;
  onOpenSnapGridBuilder?: () => void;
}

const NODE_WIDTH = 216;
const PORT_ROW_H = 24;
const HEADER_H = 34;

function getPortPosition(
  node: LogicGraphNode,
  direction: 'out' | 'in',
  portIndex: number
): { x: number; y: number } {
  const x = direction === 'out' ? node.x + NODE_WIDTH : node.x;
  const y = node.y + HEADER_H + 14 + portIndex * PORT_ROW_H;
  return { x, y };
}

export const RobotLogicStudioPanel: React.FC<Props> = ({
  onLogEvent,
  onDeployToFarmWorld,
  onOpenSnapGridBuilder,
}) => {
  const [snap, setSnap] = useState(() => careerEconomyStore.getSnapshot());
  useEffect(() => careerEconomyStore.subscribe(() => setSnap(careerEconomyStore.getSnapshot())), []);

  const activeDesign = snap.activeDesign;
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

  // Interactive test-bench sensor feed sliders
  const [testSensors, setTestSensors] = useState({
    weedDetected: true,
    weedOffsetX: 0.35,
    weedConfidencePct: 86,
    frontObstacleDistM: 2.6,
    intruderAlert: false,
    intruderBearing: -0.4,
    soilMoisturePct: 42,
    cropReady: false,
    batteryPct: 82,
  });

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
    if (!liveSimPlaying) return;
    const t = window.setInterval(() => setSimTick((v) => v + 1), 220);
    return () => window.clearInterval(t);
  }, [liveSimPlaying]);

  const envPhysics = useMemo(
    () =>
      computeEffectiveEnvironment(
        snap.career.activeRegion,
        snap.career.activeSeason,
        snap.career.activeHazard
      ),
    [snap.career.activeRegion, snap.career.activeSeason, snap.career.activeHazard]
  );

  const physics = useMemo(
    () => solveSnapGridEngineering(activeDesign.blocks, envPhysics),
    [activeDesign.blocks, envPhysics]
  );

  const capabilitySet = useMemo(() => new Set(physics.capabilities), [physics.capabilities]);

  const runtimeFrame: SensorRuntimeFrame = useMemo(() => {
    const timeSec = simTick * 0.22;
    return {
      timeSec,
      batteryPct: testSensors.batteryPct,
      speedMps: 0.85,
      weedDetected: testSensors.weedDetected,
      weedOffsetX: testSensors.weedOffsetX,
      weedConfidencePct: Math.round(testSensors.weedConfidencePct * envPhysics.sensorClarityFactor),
      frontObstacleDistM: testSensors.frontObstacleDistM,
      clearSteer: testSensors.frontObstacleDistM < 1.5 ? 0.65 : 0,
      intruderAlert: testSensors.intruderAlert,
      intruderBearing: testSensors.intruderBearing,
      soilMoisturePct: testSensors.soilMoisturePct,
      cropReady: testSensors.cropReady,
    };
  }, [envPhysics.sensorClarityFactor, simTick, testSensors]);

  // Deterministic, eval-free Main Assembly tick evaluation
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
    window.setTimeout(() => setNotice((cur) => (cur?.text === text ? null : cur)), 3200);
  }, []);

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
              y: Math.max(12, Math.min(460, Math.round(drag.origY + dy))),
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
    const offsetY = (graph.nodes.filter((n) => LOGIC_NODE_SPECS[n.kind].category === spec.category).length % 4) * 125 + 28;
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
      // Clicking an input port without a pending source disconnects any incoming wire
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
        ? `Saved program & deployed "${saved.name}" to Farm World!`
        : `Saved Main Assembly program for "${saved.name}".`
    );
    onLogEvent?.(
      `[Robot Studio] Saved node graph (${graph.nodes.length} nodes, ${graph.wires.length} wires) for "${saved.name}".`
    );
  };

  const selectedNode = graph.nodes.find((n) => n.id === selectedNodeId) ?? null;
  const categories: LogicNodeCategory[] = ['Sensors', 'Logic & Control', 'Actuators'];

  return (
    <div className="bg-white border border-[#174D36]/15 rounded-xl overflow-hidden shadow-xs flex flex-col">
      {/* Studio Header */}
      <div className="px-4 py-3 border-b border-[#174D36]/10 bg-[#F8FAF8] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#174D36] text-white flex items-center justify-center shrink-0">
            <Workflow className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-slate-900 truncate">
              Main Assembly Node Studio · {activeDesign.name}
            </div>
            <div className="text-[11px] text-slate-600">
              Hardware-locked visual wiring ({physics.capabilities.length} installed subsystems)
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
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
            className={`px-2.5 py-1.5 rounded-md border text-xs font-medium flex items-center gap-1 cursor-pointer ${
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
            className="px-3 py-1.5 rounded-md border border-[#174D36]/25 bg-white hover:bg-[#EEF6F0] text-xs font-semibold text-[#174D36] flex items-center gap-1 cursor-pointer"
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
            className="px-3 py-1.5 rounded-md bg-[#174D36] hover:bg-[#1f6246] text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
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
          {onOpenSnapGridBuilder && (
            <button
              type="button"
              onClick={onOpenSnapGridBuilder}
              className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold cursor-pointer"
            >
              Mount Part in 3D Builder
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[580px]">
        {/* Left Node Palette (Hardware Gated) */}
        <aside className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-slate-200 bg-[#F8FAF8] p-3 space-y-3 overflow-y-auto max-h-[610px]">
          <div className="text-[11px] text-slate-600">
            Click a node to add it. Hardware nodes unlock automatically when mounted in 3D Snap-Grid.
          </div>

          {categories.map((cat) => (
            <div key={cat} className="space-y-1.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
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
          <div className="relative w-[880px] h-[580px]">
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
                          step={key.includes('kp') || key.includes('Throttle') ? 0.05 : 1}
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
              <span className="text-[10px] text-slate-500">Clarity {Math.round(envPhysics.sensorClarityFactor * 100)}%</span>
            </div>

            <div className="grid grid-cols-2 gap-1.5 font-mono tabular-nums text-[11px]">
              <div className="bg-slate-50 border border-slate-200 rounded px-2 py-1">
                Throttle: <strong>{evaluation.axleThrottle.toFixed(2)}</strong>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded px-2 py-1">
                Steer: <strong>{evaluation.steerNorm.toFixed(2)}</strong>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded px-2 py-1">
                Laser: <strong>{evaluation.fireLaser ? 'FIRE' : 'IDLE'}</strong>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded px-2 py-1">
                Pump: <strong>{evaluation.irrigateActive ? 'ON' : 'OFF'}</strong>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded px-2 py-1">
                Harvest: <strong>{evaluation.harvestActive ? 'ACTIVE' : 'OFF'}</strong>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded px-2 py-1">
                Horn: <strong>{evaluation.deterrentActive ? 'ALARM' : 'OFF'}</strong>
              </div>
            </div>

            <div className="pt-1 border-t border-slate-100 space-y-1.5 text-[11px]">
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
              <label className="block">
                <span className="text-slate-600">
                  Obstacle Dist ({testSensors.frontObstacleDistM.toFixed(1)}m)
                </span>
                <input
                  type="range"
                  min={0.4}
                  max={5.0}
                  step={0.2}
                  value={testSensors.frontObstacleDistM}
                  onChange={(e) =>
                    setTestSensors((s) => ({ ...s, frontObstacleDistM: Number(e.target.value) }))
                  }
                  className="w-full accent-sky-600"
                />
              </label>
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
              <span className="font-mono text-[11px] text-emerald-700">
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
    </div>
  );
};
