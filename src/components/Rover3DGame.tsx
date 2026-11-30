import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  AlertTriangle,
  BarChart3,
  Box,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  Flame,
  Gamepad2,
  GitBranch,
  Layers,
  PanelRight,
  Pause,
  Play,
  RotateCcw,
  RadioTower,
  Sparkles,
  Sprout,
  Terminal,
  Volume2,
  VolumeX,
  Wrench,
  Zap,
} from 'lucide-react';
import {
  buildGameEnvironments,
  FieldEnvironmentHandle,
} from '../game/environmentBuilder';
import { CROP_FIELDS, CROP_FIELD_BY_ID } from '../game/fieldTypesCatalog';
import {
  CameraViewEntity,
  FieldAnalyticsSnapshot,
  FieldMissionEngine,
  ManualInputState,
} from '../game/fieldMissionEngine';
import { buildRoverRig, RoverRig } from '../game/roverModelBuilder';
import {
  canInstallPart,
  CORE_DRIVE_PARTS,
  getNextInstallablePart,
  PART_BY_ID,
  ROVER_PARTS,
} from '../game/roverPartsCatalog';
import { soundEngine } from '../game/soundEngine';
import { createProceduralTexturePack } from '../game/textures';
import {
  CameraPreset,
  ControlMode,
  CropFieldId,
  FieldObstacleKind,
  GameHudSnapshot,
  GamePhase,
  ObstaclePolicy,
  PartId,
  PathPatternMode,
  TreatmentToolType,
} from '../game/types';
import {
  CameraOverlayOptions,
  computeEntityNdvi,
  RightPanelTab,
  RoverRightPanel,
} from './RoverRightPanel';
import { FieldDensitySummary, LiveSensorSample } from './RoverSensorDashboard';
import { FleetNetworkPanel, type FleetSnapshot } from './FleetNetworkPanel';

interface Props {
  estopActive: boolean;
  eventLog?: string[];
  onLogEvent?: (msg: string) => void;
  onClearLog?: () => void;
}

const FIELD_SCENARIOS = [
  { id: 'starter', label: 'Starter plot', fieldType: 'tomato' as CropFieldId, seed: 42, note: 'Balanced starter environment' },
  { id: 'dense', label: 'Dense growth trial', fieldType: 'chili' as CropFieldId, seed: 93, note: 'Higher weed-density crop environment' },
  { id: 'precision', label: 'Precision crop trial', fieldType: 'lettuce' as CropFieldId, seed: 217, note: 'Low-canopy crop recognition environment' },
  { id: 'mixed', label: 'Mixed field trial', fieldType: 'corn' as CropFieldId, seed: 314, note: 'Variable obstacle placement and crop layout' },
] as const;

const DEFAULT_INSTALLED: PartId[] = ['chassis_deck'];
const ALL_PART_IDS: PartId[] = ROVER_PARTS.map((p) => p.id);

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function buildInitialAllFieldStats(): Record<CropFieldId, FieldDensitySummary> {
  const probe = new FieldMissionEngine(42);
  const out = {} as Record<CropFieldId, FieldDensitySummary>;
  for (const cf of CROP_FIELDS) {
    probe.setFieldType(cf.id);
    const snap = probe.getFieldAnalyticsSnapshot();
    out[cf.id] = {
      fieldId: cf.id,
      shortName: cf.shortName,
      modelClass: cf.modelClass,
      remainingPerM2: snap.remainingDensityPerM2,
      clearedPerM2: snap.clearedDensityPerM2,
      totalPerM2: snap.totalDensityPerM2,
      cropsSafePct: snap.cropsSafePct,
      accentHex: cf.cropAccentCss,
      visited: cf.id === 'tomato',
    };
  }
  return out;
}

// Reusable math scratch objects outside render loop (zero GC)
const _camTargetPos = new THREE.Vector3();
const _camLookAt = new THREE.Vector3();
const _rayMouse = new THREE.Vector2();
const _onboardEye = new THREE.Vector3();
const _onboardLook = new THREE.Vector3();
const _projVec = new THREE.Vector3();

// Fast linear-to-sRGB LUT for crisp, naturally exposed WebGLRenderTarget camera frames
const SRGB_LUT = new Uint8Array(256);
for (let i = 0; i < 256; i++) {
  const lin = Math.min(1, (i / 255) * 1.12);
  SRGB_LUT[i] = Math.min(255, Math.round(Math.pow(lin, 1 / 2.2) * 255));
}

export const Rover3DGame: React.FC<Props> = ({
  estopActive,
  eventLog = [],
  onLogEvent,
  onClearLog,
}) => {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);

  // Start directly in the 3D multi-field Bangladesh farmland with full rover assembled (Workshop remains 1 click away)
  const [phase, setPhase] = useState<GamePhase>('field');
  const [fieldType, setFieldType] = useState<CropFieldId>('tomato');
  const [scenarioId, setScenarioId] = useState<string>('starter');
  const [installedSet, setInstalledSet] = useState<Set<PartId>>(
    () => new Set<PartId>(ALL_PART_IDS)
  );
  const [selectedPartId, setSelectedPartId] = useState<PartId>('maixsense_cam');
  const [hoveredPartId, setHoveredPartId] = useState<PartId | null>(null);
  const [selectedTool, setSelectedTool] = useState<TreatmentToolType>('flame');
  const [explodeFactor, setExplodeFactor] = useState<number>(0);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('orbit');
  const [controlMode, setControlMode] = useState<ControlMode>('auto');
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [consoleOpen, setConsoleOpen] = useState<boolean>(false);
  const [rightPanelOpen, setRightPanelOpen] = useState<boolean>(true);
  const [rightPanelTab, setRightPanelTab] = useState<RightPanelTab>('camera');
  const [panelExpanded, setPanelExpanded] = useState<boolean>(false);
  const [camOptions, setCamOptions] = useState<CameraOverlayOptions>({
    showBoxes: true,
    showExgMask: false,
    showDepthPath: true,
    sensor2Mode: 'ndvi',
  });
  const [liveDetections, setLiveDetections] = useState<CameraViewEntity[]>([]);
  const [muted, setMuted] = useState<boolean>(false);
  const [servoTestActive, setServoTestActive] = useState<boolean>(false);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [observerMode, setObserverMode] = useState(false);
  const [fleetPanelOpen, setFleetPanelOpen] = useState(false);
  const fleetSnapshotRef = useRef<FleetSnapshot | null>(null);
  const handleFleetSnapshot = useCallback((snapshot: FleetSnapshot | null) => {
    fleetSnapshotRef.current = snapshot;
  }, []);
  const [observerRiding, setObserverRiding] = useState(false);
  const [fieldEditorActive, setFieldEditorActive] = useState(false);
  const [editorHazard, setEditorHazard] = useState<FieldObstacleKind | 'paint'>('rock');
  const [soilMoisture, setSoilMoisture] = useState(32);
  const soilMoistureRef = useRef(32);
  const [soilCompaction, setSoilCompaction] = useState(45);
  const [fieldWeather, setFieldWeather] = useState<'clear' | 'overcast' | 'rain'>('clear');
  const [hasSavedField, setHasSavedField] = useState(() => {
    try { return typeof window !== 'undefined' && Boolean(window.localStorage.getItem('weeding-rover-field-preset-v1')); }
    catch { return false; }
  });
  const fieldEditorRef = useRef(false);
  const editorHazardRef = useRef<FieldObstacleKind | 'paint'>('rock');
  const soilPaintRef = useRef<Array<{ x: number; z: number; moisture: number }>>([]);
  const observerWalkTimeRef = useRef(0);
  const observerModeRef = useRef(false);
  const observerRidingRef = useRef(false);
  const observerPositionRef = useRef(new THREE.Vector3(-0.55, 0, -2.2));
  const observerYawRef = useRef(0);
  const observerKeysRef = useRef({ forward: false, backward: false, left: false, right: false });
  const observerLimbsRef = useRef<{ leftLeg: THREE.Group; rightLeg: THREE.Group; leftArm: THREE.Group; rightArm: THREE.Group; body: THREE.Group } | null>(null);

  const gantryCamCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const maixCamCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const camOptionsRef = useRef<CameraOverlayOptions>(camOptions);
  camOptionsRef.current = camOptions;

  const engineRef = useRef<FieldMissionEngine>(new FieldMissionEngine(42));
  const [hud, setHud] = useState<GameHudSnapshot>(() =>
    engineRef.current.getHudSnapshot(
      'field',
      new Set<PartId>(ALL_PART_IDS),
      'flame',
      true,
      0
    )
  );
  const [analytics, setAnalytics] = useState<FieldAnalyticsSnapshot>(() =>
    engineRef.current.getFieldAnalyticsSnapshot()
  );
  const [allFieldStats, setAllFieldStats] = useState<Record<CropFieldId, FieldDensitySummary>>(
    buildInitialAllFieldStats
  );
  const [sensorHistory, setSensorHistory] = useState<LiveSensorSample[]>(() => [
    {
      t: '0s',
      nozzleTempC: 32,
      piTempC: 51,
      tofCm: 185,
      speedCmS: 0,
      weedDensity: engineRef.current.getFieldAnalyticsSnapshot().remainingDensityPerM2,
    },
  ]);

  // Mutable refs read inside the stable WebGL loop so React updates never recreate the canvas
  const phaseRef = useRef<GamePhase>(phase);
  const fieldTypeRef = useRef<CropFieldId>(fieldType);
  const installedRef = useRef<Set<PartId>>(installedSet);
  const selectedPartIdRef = useRef<PartId>(selectedPartId);
  const hoveredPartIdRef = useRef<PartId | null>(hoveredPartId);
  const rightPanelOpenRef = useRef<boolean>(rightPanelOpen);
  const rightPanelTabRef = useRef<RightPanelTab>(rightPanelTab);
  const selectedToolRef = useRef<TreatmentToolType>(selectedTool);
  const explodeRef = useRef<number>(explodeFactor);
  const cameraPresetRef = useRef<CameraPreset>(cameraPreset);
  const servoTestRef = useRef<boolean>(servoTestActive);
  const estopRef = useRef<boolean>(estopActive);
  const partFocusRef = useRef<{
    active: boolean;
    camPos: THREE.Vector3;
    lookAt: THREE.Vector3;
  }>({
    active: false,
    camPos: new THREE.Vector3(),
    lookAt: new THREE.Vector3(),
  });
  const manualInputRef = useRef<ManualInputState>({
    forward: false,
    backward: false,
    left: false,
    right: false,
    fire: false,
  });
  const partAnimProgressRef = useRef<Record<PartId, number>>(
    Object.fromEntries(ROVER_PARTS.map((p) => [p.id, 1])) as Record<PartId, number>
  );
  const camTransitionActiveRef = useRef<boolean>(true);
  const cameraObjRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsObjRef = useRef<OrbitControls | null>(null);
  const roverRigRef = useRef<RoverRig | null>(null);
  const envHandleRef = useRef<FieldEnvironmentHandle | null>(null);
  const sceneObjRef = useRef<THREE.Scene | null>(null);
  const onLogRef = useRef(onLogEvent);
  onLogRef.current = onLogEvent;

  const canDeploy = CORE_DRIVE_PARTS.every((id) => installedSet.has(id));
  const canDeployRef = useRef<boolean>(canDeploy);
  canDeployRef.current = canDeploy;

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    fieldTypeRef.current = fieldType;
  }, [fieldType]);

  useEffect(() => {
    installedRef.current = installedSet;
  }, [installedSet]);

  useEffect(() => {
    selectedPartIdRef.current = selectedPartId;
  }, [selectedPartId]);

  useEffect(() => {
    hoveredPartIdRef.current = hoveredPartId;
  }, [hoveredPartId]);

  useEffect(() => {
    rightPanelOpenRef.current = rightPanelOpen;
  }, [rightPanelOpen]);

  useEffect(() => {
    rightPanelTabRef.current = rightPanelTab;
  }, [rightPanelTab]);

  useEffect(() => {
    selectedToolRef.current = selectedTool;
    roverRigRef.current?.setToolType(selectedTool);
  }, [selectedTool]);

  useEffect(() => {
    explodeRef.current = explodeFactor;
  }, [explodeFactor]);

  useEffect(() => {
    cameraPresetRef.current = cameraPreset;
    camTransitionActiveRef.current = true;
    partFocusRef.current.active = false;
  }, [cameraPreset]);

  useEffect(() => {
    servoTestRef.current = servoTestActive;
  }, [servoTestActive]);

  useEffect(() => {
    estopRef.current = estopActive;
    roverRigRef.current?.setEstopPressed(estopActive);
    if (estopActive) {
      engineRef.current.triggerEstop();
    } else if (engineRef.current.state === 'ESTOP') {
      engineRef.current.recoverFromEstop();
    }
  }, [estopActive]);

  // Install a specific rover part with spring drop-in animation and sound
  const installPart = useCallback((partId: PartId) => {
    setInstalledSet((prev) => {
      if (prev.has(partId)) {
        setSelectedPartId(partId);
        return prev;
      }
      if (!canInstallPart(partId, prev)) {
        setSelectedPartId(partId);
        soundEngine.playAlert();
        return prev;
      }
      const next = new Set(prev);
      next.add(partId);
      partAnimProgressRef.current[partId] = 0.01;
      const spec = PART_BY_ID[partId];
      soundEngine.playPartSnap(spec.step);
      onLogRef.current?.(`[Workshop] Mounted Step ${spec.step}: ${spec.name}`);

      const upcoming = getNextInstallablePart(next);
      setSelectedPartId(upcoming ? upcoming.id : partId);
      if (next.size === ROVER_PARTS.length) {
        soundEngine.playBuildComplete();
        onLogRef.current?.(
          `[Workshop] All ${ROVER_PARTS.length} subsystems assembled! Rover certified for field deployment.`
        );
      }
      return next;
    });
  }, []);

  const installPartRef = useRef(installPart);
  installPartRef.current = installPart;

  const handleAssembleNext = useCallback(() => {
    const next = getNextInstallablePart(installedRef.current);
    if (next) {
      installPart(next.id);
    }
  }, [installPart]);

  const handleQuickAssemble = useCallback(() => {
    const all = new Set<PartId>(ROVER_PARTS.map((p) => p.id));
    ROVER_PARTS.forEach((p, idx) => {
      if (!installedRef.current.has(p.id)) {
        partAnimProgressRef.current[p.id] = Math.max(0.01, 0.15 - idx * 0.015);
      }
    });
    setInstalledSet(all);
    setSelectedPartId('maixsense_cam');
    setExplodeFactor(0);
    soundEngine.playBuildComplete();
    onLogRef.current?.(
      `[Workshop] Quick-assembled full ${ROVER_PARTS.length}-part agricultural flame weeding rover.`
    );
  }, []);

  const handleResetBuild = useCallback(() => {
    const base = new Set<PartId>(DEFAULT_INSTALLED);
    ROVER_PARTS.forEach((p) => {
      partAnimProgressRef.current[p.id] = DEFAULT_INSTALLED.includes(p.id) ? 1 : 0;
    });
    setInstalledSet(base);
    setSelectedPartId('arch_legs');
    setExplodeFactor(0);
  }, []);

  const handleSelectFieldType = useCallback((nextFieldType: CropFieldId) => {
    setFieldType(nextFieldType);
    setScenarioId('custom');
    engineRef.current.setFieldType(nextFieldType);
    envHandleRef.current?.setFieldType(nextFieldType);
    const snap = engineRef.current.getFieldAnalyticsSnapshot();
    setAnalytics(snap);
    setAllFieldStats((prev) => ({
      ...prev,
      [nextFieldType]: {
        ...prev[nextFieldType],
        remainingPerM2: snap.remainingDensityPerM2,
        clearedPerM2: snap.clearedDensityPerM2,
        totalPerM2: snap.totalDensityPerM2,
        cropsSafePct: snap.cropsSafePct,
        visited: true,
      },
    }));
    const spec = CROP_FIELD_BY_ID[nextFieldType];
    if (phaseRef.current === 'field' && sceneObjRef.current) {
      (sceneObjRef.current.background as THREE.Color).setHex(spec.skyTintHex);
      if (sceneObjRef.current.fog instanceof THREE.FogExp2) {
        sceneObjRef.current.fog.color.setHex(spec.skyTintHex);
      }
    }
    onLogRef.current?.(`[Field] Switched crop environment to ${spec.name} (${spec.modelClass}).`);
  }, []);

  const handleSelectScenario = useCallback((id: string) => {
    const scenario = FIELD_SCENARIOS.find((item) => item.id === id);
    if (!scenario) return;
    handleSelectFieldType(scenario.fieldType);
    engineRef.current.resetField(scenario.seed);
    setScenarioId(scenario.id);
    onLogRef.current?.(`[Field] Loaded ${scenario.label}: ${scenario.note} (seed ${scenario.seed}).`);
  }, [handleSelectFieldType]);

  const handleSetObstaclePolicy = useCallback((policy: ObstaclePolicy) => {
    engineRef.current.setObstaclePolicy(policy);
    onLogRef.current?.(
      `[Planner] Obstacle avoidance policy set to ${
        policy === 'reroute' ? 'Dynamic Furrow Bypass' : 'Strict Safety Hold'
      }.`
    );
  }, []);

  const handleSetPathPattern = useCallback((pattern: PathPatternMode) => {
    engineRef.current.setPathPattern(pattern);
    envHandleRef.current?.syncPathVisualization(engineRef.current.getPathVisualization());
    onLogRef.current?.(`[Planner] Field path pattern updated to ${pattern.replace('_', '-')}.`);
  }, []);

  const handleDropHazard = useCallback((kind: FieldObstacleKind) => {
    engineRef.current.dropObstacleAhead(kind);
    onLogRef.current?.(`[Field] Placed ${kind} hazard ahead of rover.`);
  }, []);

  const handleClearHazards = useCallback(() => {
    engineRef.current.clearObstacles();
    envHandleRef.current?.syncPathVisualization(engineRef.current.getPathVisualization());
    onLogRef.current?.('[Field] Cleared field hazards.');
  }, []);

  const handleFocusPartIn3D = useCallback((partId: PartId) => {
    const rig = roverRigRef.current;
    const cam = cameraObjRef.current;
    if (!rig || !cam) return;
    const center = new THREE.Vector3();
    rig.getPartWorldCenter(partId, center);
    const offsetDir = cam.position.clone().sub(center);
    if (offsetDir.lengthSq() < 0.001) {
      offsetDir.set(0.28, 0.2, 0.28);
    }
    offsetDir.normalize();
    offsetDir.y = Math.max(0.28, offsetDir.y);
    offsetDir.normalize();
    const focusDist = phaseRef.current === 'workshop' ? 0.34 : 0.48;
    partFocusRef.current.lookAt.copy(center);
    partFocusRef.current.camPos.copy(center).addScaledVector(offsetDir, focusDist);
    partFocusRef.current.active = true;
    camTransitionActiveRef.current = false;
    if (phaseRef.current === 'field' && cameraPresetRef.current === 'mast') {
      setCameraPreset('orbit');
    }
  }, []);

  const handleClick3DPart = useCallback(
    (partId: PartId) => {
      setSelectedPartId(partId);
      setRightPanelOpen(true);
      setRightPanelTab('specs');
      if (
        phaseRef.current === 'workshop' &&
        !installedRef.current.has(partId) &&
        canInstallPart(partId, installedRef.current)
      ) {
        installPart(partId);
        // Keep the newly mounted part active in the specs inspector so the user reads its guide!
        setSelectedPartId(partId);
      }
    },
    [installPart]
  );

  const handleClick3DPartRef = useRef(handleClick3DPart);
  handleClick3DPartRef.current = handleClick3DPart;

  const enterFieldMode = useCallback(() => {
    if (!canDeployRef.current) {
      soundEngine.playAlert();
      return;
    }
    setExplodeFactor(0);
    partFocusRef.current.active = false;
    engineRef.current.setFieldType(fieldTypeRef.current);
    envHandleRef.current?.setFieldType(fieldTypeRef.current);
    engineRef.current.controlMode = controlMode;
    setPhase('field');
    setCameraPreset('orbit');
    setRightPanelOpen(true);
    setRightPanelTab('camera');
    camTransitionActiveRef.current = true;
    const spec = CROP_FIELD_BY_ID[fieldTypeRef.current];
    onLogRef.current?.(`[Field] Deployed custom-built rover into ${spec.name} (${spec.modelClass}).`);
  }, [controlMode]);

  const enterWorkshopMode = useCallback(() => {
    engineRef.current.running = false;
    partFocusRef.current.active = false;
    setPhase('workshop');
    setCameraPreset('orbit');
    setRightPanelTab('specs');
    camTransitionActiveRef.current = true;
  }, []);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      soundEngine.setMuted(next);
      return next;
    });
  }, []);

  const handleModeSwitch = useCallback((mode: ControlMode) => {
    setControlMode(mode);
    engineRef.current.controlMode = mode;
    if (mode === 'manual') {
      engineRef.current.running = false;
      engineRef.current.statusNote = 'Manual drive active — use WASD/Arrows to steer & F to fire tool.';
    } else if (mode === 'assisted') {
      engineRef.current.running = false;
      engineRef.current.statusNote = installedRef.current.has('imu_tof')
        ? 'Assisted drive active — manual steering with an expanded 520 mm simulated ToF safety envelope.'
        : 'Assisted drive selected, but the ToF module is not installed. Install the sensor to enable early proximity stops.';
    } else {
      engineRef.current.statusNote = 'Autonomous Boustrophedon mode ready — click Start Mission.';
    }
  }, []);

  // Keyboard shortcuts (H to collapse HUD, WASD/Arrows/F for Manual Drive, Space for E-Stop)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      if (e.code === 'KeyH') {
        setDockCollapsed((prev) => !prev);
        return;
      }
      if (e.code === 'KeyI') {
        setRightPanelOpen((prev) => !prev);
        return;
      }
      if (e.code === 'Escape') {
        if (observerModeRef.current) {
          observerModeRef.current = false;
          observerRidingRef.current = false;
          setObserverMode(false);
          setObserverRiding(false);
          setCameraPreset('orbit');
          camTransitionActiveRef.current = true;
        }
        setRightPanelOpen(false);
        return;
      }
      if (e.code === 'KeyE' && observerModeRef.current) {
        observerRidingRef.current = !observerRidingRef.current;
        observerYawRef.current = observerRidingRef.current ? 0 : engineRef.current.headingRad;
        setObserverRiding(observerRidingRef.current);
        if (!observerRidingRef.current) observerPositionRef.current.set(engineRef.current.x - 0.28, 0, engineRef.current.z - 0.24);
        return;
      }

      if (phaseRef.current !== 'field') return;
      if (observerModeRef.current) {
        switch (e.code) {
          case 'KeyW': case 'ArrowUp': observerKeysRef.current.forward = true; e.preventDefault(); return;
          case 'KeyS': case 'ArrowDown': observerKeysRef.current.backward = true; e.preventDefault(); return;
          case 'KeyA': case 'ArrowLeft': observerKeysRef.current.left = true; e.preventDefault(); return;
          case 'KeyD': case 'ArrowRight': observerKeysRef.current.right = true; e.preventDefault(); return;
        }
      }
      switch (e.code) {
        case 'KeyW':
        case 'ArrowUp':
          manualInputRef.current.forward = true;
          break;
        case 'KeyS':
        case 'ArrowDown':
          manualInputRef.current.backward = true;
          break;
        case 'KeyA':
        case 'ArrowLeft':
          manualInputRef.current.left = true;
          break;
        case 'KeyD':
        case 'ArrowRight':
          manualInputRef.current.right = true;
          break;
        case 'KeyF':
          manualInputRef.current.fire = true;
          break;
        case 'Space':
          e.preventDefault();
          if (engineRef.current.state === 'ESTOP') {
            engineRef.current.recoverFromEstop();
          } else {
            engineRef.current.triggerEstop();
            soundEngine.playAlert();
          }
          break;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (observerModeRef.current) {
        switch (e.code) {
          case 'KeyW': case 'ArrowUp': observerKeysRef.current.forward = false; return;
          case 'KeyS': case 'ArrowDown': observerKeysRef.current.backward = false; return;
          case 'KeyA': case 'ArrowLeft': observerKeysRef.current.left = false; return;
          case 'KeyD': case 'ArrowRight': observerKeysRef.current.right = false; return;
        }
      }
      switch (e.code) {
        case 'KeyW':
        case 'ArrowUp':
          manualInputRef.current.forward = false;
          break;
        case 'KeyS':
        case 'ArrowDown':
          manualInputRef.current.backward = false;
          break;
        case 'KeyA':
        case 'ArrowLeft':
          manualInputRef.current.left = false;
          break;
        case 'KeyD':
        case 'ArrowRight':
          manualInputRef.current.right = false;
          break;
        case 'KeyF':
          manualInputRef.current.fire = false;
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  // =========================================================================
  // STABLE ONE-TIME THREE.JS WEBGL INITIALIZATION & GAME LOOP
  // =========================================================================
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const isSoftwareGl = detectSoftwareWebGL();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('WebGL2 is unavailable in this browser context.');
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(mount.clientWidth || 1280, mount.clientHeight || 720);
    renderer.domElement.style.touchAction = 'none';

    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xe3ebe8);
    scene.fog = new THREE.FogExp2(0xe3ebe8, 0.045);
    sceneObjRef.current = scene;

    // Mandatory studio environment map for crisp metallic & lens PBR reflections
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    // Balanced 3-point warm/cool lighting rig
    const hemiLight = new THREE.HemisphereLight(0xdff0fa, 0x6b563e, 0.85);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff4e0, 2.2);
    sunLight.position.set(3.2, 5.2, 2.6);
    sunLight.castShadow = !isSoftwareGl;
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.camera.near = 0.5;
    sunLight.shadow.camera.far = 26;
    const d = 5.2;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.02;
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0xbbe0f8, 0.72);
    rimLight.position.set(-3.4, 2.6, -2.8);
    scene.add(rimLight);

    const camera = new THREE.PerspectiveCamera(
      42,
      (mount.clientWidth || 1280) / (mount.clientHeight || 720),
      0.02,
      180
    );
    camera.position.set(2.6, 3.8, 5.6);
    cameraObjRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableRotate = true;
    controls.enableZoom = true;
    controls.enablePan = true;
    controls.rotateSpeed = 0.9;
    controls.zoomSpeed = 1.05;
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 0.24;
    controls.maxDistance = 52;
    controls.minPolarAngle = 0.08;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.target.set(-0.4, 0.25, -2.4);
    controls.update();
    controlsObjRef.current = controls;

    // Cancel any scripted camera transition immediately when the user drags/rotates the viewport
    const onControlStart = () => {
      camTransitionActiveRef.current = false;
      partFocusRef.current.active = false;
      if (phaseRef.current === 'field' && cameraPresetRef.current === 'mast') {
        cameraPresetRef.current = 'orbit';
        setCameraPreset('orbit');
      }
    };
    controls.addEventListener('start', onControlStart);

    // Build procedural textures, rover rig, and environments
    const textures = createProceduralTexturePack(renderer);
    const roverRig = buildRoverRig(textures);
    roverRig.setToolType(selectedToolRef.current);
    roverRigRef.current = roverRig;
    scene.add(roverRig.root);

    // Fleet overlays share the field's metre-based coordinates: telemetry centimetres map
    // onto the 2.4 m x 1.6 m patrol area. The gateway is shown at the field centre.
    const fleetScene = new THREE.Group();
    fleetScene.name = 'fleet-network-overlay';
    scene.add(fleetScene);
    const fleetGateway = new THREE.Group();
    fleetGateway.position.set(0, 0.012, 0);
    const gatewayBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.055, 0.018, 16),
      new THREE.MeshStandardMaterial({ color: 0x183a31, metalness: 0.55, roughness: 0.42 })
    );
    gatewayBase.position.y = 0.009;
    const gatewayMast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.004, 0.006, 0.16, 8),
      new THREE.MeshStandardMaterial({ color: 0xb8d7cb, metalness: 0.35, roughness: 0.4 })
    );
    gatewayMast.position.y = 0.095;
    const gatewayBeacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.018, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0x42f5b0 })
    );
    gatewayBeacon.position.y = 0.19;
    const gatewayRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.085, 0.0025, 5, 36),
      new THREE.MeshBasicMaterial({ color: 0x37e5a5, transparent: true, opacity: 0.72 })
    );
    gatewayRing.rotation.x = -Math.PI / 2;
    gatewayRing.position.y = 0.008;
    fleetGateway.add(gatewayBase, gatewayMast, gatewayBeacon, gatewayRing);
    fleetScene.add(fleetGateway);

    type FleetVisualNode = {
      root: THREE.Group;
      link: THREE.Line;
      beacon: THREE.Mesh;
      materials: THREE.Material[];
      targetX: number;
      targetZ: number;
      targetHeading: number;
    };
    const fleetVisualNodes = new Map<string, FleetVisualNode>();
    const fleetPalette = [0x46d9a2, 0x60a5fa, 0xfbbf24, 0xc084fc, 0xfb7185, 0x2dd4bf, 0xa3e635, 0xf97316, 0x818cf8, 0xe879f9, 0x38bdf8, 0xfacc15];

    // Miniature observer character; scale is intentionally matched to the rover's metre-based world.
    const observer = new THREE.Group();
    const observerSuit = new THREE.MeshStandardMaterial({ color: 0x2f855a, roughness: 0.82 });
    const observerSkin = new THREE.MeshStandardMaterial({ color: 0xd9a77c, roughness: 0.9 });
    const observerBoots = new THREE.MeshStandardMaterial({ color: 0x25332d, roughness: 0.95 });
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.018, 3, 6), observerSuit);
    torso.position.y = 0;
    observer.add(torso);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.008, 10, 8), observerSkin);
    head.position.y = 0.02;
    observer.add(head);
    const body = new THREE.Group();
    body.position.y = 0.034;
    body.add(torso, head);
    observer.add(body);
    const makeLimb = (x: number, y: number, material: THREE.Material, length: number) => {
      const pivot = new THREE.Group();
      pivot.position.set(x, y, 0);
      const limb = new THREE.Mesh(new THREE.CapsuleGeometry(0.0045, length, 2, 5), material);
      limb.position.y = -length * 0.48;
      pivot.add(limb);
      observer.add(pivot);
      return pivot;
    };
    const leftLeg = makeLimb(-0.005, 0.023, observerBoots, 0.016);
    const rightLeg = makeLimb(0.005, 0.023, observerBoots, 0.016);
    const leftArm = makeLimb(-0.012, 0.043, observerSuit, 0.014);
    const rightArm = makeLimb(0.012, 0.043, observerSuit, 0.014);
    observerLimbsRef.current = { leftLeg, rightLeg, leftArm, rightArm, body };
    observer.position.copy(observerPositionRef.current);
    observer.visible = false;
    scene.add(observer);

    const editorGround = new THREE.Mesh(
      new THREE.PlaneGeometry(3.55, 2.55),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, colorWrite: false, depthWrite: false, side: THREE.DoubleSide })
    );
    editorGround.rotation.x = -Math.PI / 2;
    editorGround.position.y = 0.006;
    scene.add(editorGround);

    const envHandle = buildGameEnvironments(textures);
    envHandleRef.current = envHandle;
    envHandle.setSoilMoisture(soilMoisture);
    scene.add(envHandle.workshopGroup);
    scene.add(envHandle.fieldGroup);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Layer-1 Raycasting for interactive 3D part inspection & assembly in BOTH Workshop and Field modes
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    let lastHoverCheck = 0;
    let pointerDownXY: { x: number; y: number } | null = null;

    const pickPartAtEvent = (ev: PointerEvent): PartId | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      _rayMouse.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      _rayMouse.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(_rayMouse, camera);
      const hits = raycaster.intersectObjects(roverRig.hitboxes, false);
      const curInstalled = installedRef.current;
      for (const hit of hits) {
        const pid = hit.object.userData.partId as PartId | undefined;
        if (!pid) continue;
        if (phaseRef.current === 'workshop') {
          if (curInstalled.has(pid) || canInstallPart(pid, curInstalled)) {
            return pid;
          }
        } else if (curInstalled.has(pid)) {
          return pid;
        }
      }
      return null;
    };

    const onPointerMove = (ev: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverCheck < 50) return;
      lastHoverCheck = now;
      const pid = pickPartAtEvent(ev);
      setHoveredPartId(pid);
      renderer.domElement.style.cursor = pid ? 'pointer' : 'grab';
    };

    const onPointerDown = (ev: PointerEvent) => {
      pointerDownXY = { x: ev.clientX, y: ev.clientY };
    };

    const onPointerUp = (ev: PointerEvent) => {
      if (!pointerDownXY) return;
      const dist = Math.hypot(ev.clientX - pointerDownXY.x, ev.clientY - pointerDownXY.y);
      pointerDownXY = null;
      if (dist > 6) return; // Dragged camera, not a click
      if (phaseRef.current === 'field' && fieldEditorRef.current) {
        const rect = renderer.domElement.getBoundingClientRect();
        _rayMouse.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
        _rayMouse.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.layers.set(0);
        raycaster.setFromCamera(_rayMouse, camera);
        const groundHit = raycaster.intersectObject(editorGround, false)[0];
        raycaster.layers.set(1);
        if (groundHit) {
          if (editorHazardRef.current === 'paint') {
            const patch = { x: groundHit.point.x, z: groundHit.point.z, moisture: soilMoistureRef.current };
            soilPaintRef.current.push(patch);
            if (soilPaintRef.current.length > 48) soilPaintRef.current.shift();
            envHandle.paintSoilAt(patch.x, patch.z, patch.moisture);
            onLogRef.current?.('[Field Editor] Painted a soil moisture patch at (' + patch.x.toFixed(2) + ', ' + patch.z.toFixed(2) + ').');
          } else {
            const placed = engineRef.current.addObstacleAt(editorHazardRef.current, groundHit.point.x, groundHit.point.z);
            if (placed) {
              envHandle.syncFieldEntities(engineRef.current.crops, engineRef.current.weeds, engineRef.current.obstacles);
              envHandle.syncPathVisualization(engineRef.current.getPathVisualization());
              onLogRef.current?.('[Field Editor] Placed ' + editorHazardRef.current + ' at (' + groundHit.point.x.toFixed(2) + ', ' + groundHit.point.z.toFixed(2) + ').');
            } else onLogRef.current?.('[Field Editor] ' + engineRef.current.statusNote);
          }
        }
        return;
      }
      const pid = pickPartAtEvent(ev);
      if (pid) handleClick3DPartRef.current(pid);
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // WebGL context loss safety
    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('WebGL context lost — waiting to restore...');
    };
    const onContextRestored = () => {
      setWebglError(null);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    // Responsive ResizeObserver
    const handleResize = () => {
      const w = mount.clientWidth || window.innerWidth;
      const h = mount.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObs = new ResizeObserver(handleResize);
    resizeObs.observe(mount);

    // Dual Real Onboard Three.js PerspectiveCameras + Shared Compact RenderTarget
    const RT_W = 240;
    const RT_H = 126;
    const gantryCam = new THREE.PerspectiveCamera(58, 320 / 168, 0.02, 45);
    const maixCam = new THREE.PerspectiveCamera(66, 320 / 168, 0.02, 75);
    const onboardRT = new THREE.WebGLRenderTarget(RT_W, RT_H, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
    });
    const rtPixelBuf = new Uint8Array(RT_W * RT_H * 4);
    const scratchCanvas = document.createElement('canvas');
    scratchCanvas.width = RT_W;
    scratchCanvas.height = RT_H;
    const scratchCtx = scratchCanvas.getContext('2d')!;
    const scratchImgData = scratchCtx.createImageData(RT_W, RT_H);

    const blitCameraToCanvas = (
      cam: THREE.PerspectiveCamera,
      destCanvas: HTMLCanvasElement,
      pixelMode: 'rgb' | 'ndvi' | 'nir_exg',
      drawOverlay: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
    ) => {
      const ctx = destCanvas.getContext('2d');
      if (!ctx) return;

      renderer.setRenderTarget(onboardRT);
      renderer.clear();
      renderer.render(scene, cam);
      renderer.readRenderTargetPixels(onboardRT, 0, 0, RT_W, RT_H, rtPixelBuf);
      renderer.setRenderTarget(null);

      // Fast Y-flip + sRGB LUT / Real-Time Multispectral NDVI & NIR-ExG Pixel Synthesis
      const dst = scratchImgData.data;
      const rowBytes = RT_W * 4;

      if (pixelMode === 'rgb') {
        for (let y = 0; y < RT_H; y++) {
          const srcOff = (RT_H - 1 - y) * rowBytes;
          const dstOff = y * rowBytes;
          for (let x = 0; x < rowBytes; x += 4) {
            dst[dstOff + x] = SRGB_LUT[rtPixelBuf[srcOff + x]];
            dst[dstOff + x + 1] = SRGB_LUT[rtPixelBuf[srcOff + x + 1]];
            dst[dstOff + x + 2] = SRGB_LUT[rtPixelBuf[srcOff + x + 2]];
            dst[dstOff + x + 3] = 255;
          }
        }
      } else if (pixelMode === 'ndvi') {
        for (let y = 0; y < RT_H; y++) {
          const srcOff = (RT_H - 1 - y) * rowBytes;
          const dstOff = y * rowBytes;
          for (let x = 0; x < rowBytes; x += 4) {
            const r = SRGB_LUT[rtPixelBuf[srcOff + x]];
            const g = SRGB_LUT[rtPixelBuf[srcOff + x + 1]];
            const b = SRGB_LUT[rtPixelBuf[srcOff + x + 2]];
            const exg = (2 * g - r - b) / 255;
            const grvi = (g - r) / (g + r + 24);
            const rawIdx = 0.25 + grvi * 1.9 + exg * 0.72;
            const idx = rawIdx < 0 ? 0 : rawIdx > 1 ? 1 : rawIdx;
            const lum = 0.72 + ((r * 0.299 + g * 0.587 + b * 0.114) / 255) * 0.36;

            let cr: number;
            let cg: number;
            let cb: number;
            if (idx < 0.28) {
              const t = idx / 0.28;
              cr = 26 + t * 26;
              cg = 32 + t * 58;
              cb = 76 + t * 54;
            } else if (idx < 0.52) {
              const t = (idx - 0.28) / 0.24;
              cr = 52 + t * 194;
              cg = 90 + t * 72;
              cb = 130 - t * 118;
            } else if (idx < 0.74) {
              const t = (idx - 0.52) / 0.22;
              cr = 246 - t * 114;
              cg = 162 + t * 44;
              cb = 12 + t * 16;
            } else {
              const t = (idx - 0.74) / 0.26;
              cr = 132 - t * 116;
              cg = 206 + t * 8;
              cb = 28 + t * 164;
            }

            const outR = cr * lum;
            const outG = cg * lum;
            const outB = cb * lum;
            dst[dstOff + x] = outR > 255 ? 255 : outR;
            dst[dstOff + x + 1] = outG > 255 ? 255 : outG;
            dst[dstOff + x + 2] = outB > 255 ? 255 : outB;
            dst[dstOff + x + 3] = 255;
          }
        }
      } else {
        // 'nir_exg': High-contrast NIR / Excess-Green chlorophyll isolation
        for (let y = 0; y < RT_H; y++) {
          const srcOff = (RT_H - 1 - y) * rowBytes;
          const dstOff = y * rowBytes;
          for (let x = 0; x < rowBytes; x += 4) {
            const r = SRGB_LUT[rtPixelBuf[srcOff + x]];
            const g = SRGB_LUT[rtPixelBuf[srcOff + x + 1]];
            const b = SRGB_LUT[rtPixelBuf[srcOff + x + 2]];
            const exg = (2 * g - r - b) / 255;
            const lum = (r * 0.299 + g * 0.587 + b * 0.114) / 255;

            if (exg > 0.06) {
              // Vegetation reflectance: strong green -> bright cyan-emerald; warm/yellowish weed -> amber-gold
              const veg = Math.min(1, (exg - 0.06) * 3.4);
              const warmth = Math.max(0, Math.min(1, (r - b) / 140));
              dst[dstOff + x] = Math.min(255, Math.round(18 + warmth * 225 * veg));
              dst[dstOff + x + 1] = Math.min(255, Math.round(70 + veg * 182));
              dst[dstOff + x + 2] = Math.min(255, Math.round(45 + (1 - warmth * 0.85) * veg * 195));
            } else {
              // Non-chlorophyll soil / metal / sky suppressed to deep slate-navy
              const base = 14 + lum * 42;
              dst[dstOff + x] = base * 0.72;
              dst[dstOff + x + 1] = base * 0.92;
              dst[dstOff + x + 2] = base * 1.28;
            }
            dst[dstOff + x + 3] = 255;
          }
        }
      }

      scratchCtx.putImageData(scratchImgData, 0, 0);
      ctx.drawImage(scratchCanvas, 0, 0, destCanvas.width, destCanvas.height);
      drawOverlay(ctx, destCanvas.width, destCanvas.height);
    };

    // Main continuous loop with Software-WebGL fenceSync pacing
    let frameId = 0;
    let disposed = false;
    let prevTime = performance.now();
    let elapsed = 0;
    let lastHudPush = 0;
    let lastDualCamPush = 0;
    let lastAnalyticsPush = 0;
    let sampleClockSec = 0;
    let lastPhaseRendered: GamePhase | null = null;
    let prevRoverX = engineRef.current.x;
    let prevRoverZ = engineRef.current.z;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;

      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - prevTime) / 1000));
      prevTime = now;
      elapsed += dt;

      const curPhase = phaseRef.current;
      const installed = installedRef.current;
      const curTool = selectedToolRef.current;
      const engine = engineRef.current;

      // Switch atmosphere & environment visibility on phase change
      if (lastPhaseRendered !== curPhase) {
        lastPhaseRendered = curPhase;
        envHandle.workshopGroup.visible = curPhase === 'workshop';
        envHandle.fieldGroup.visible = curPhase === 'field';
        if (curPhase === 'workshop') {
          (scene.background as THREE.Color).setHex(0xe3ebe8);
          (scene.fog as THREE.FogExp2).color.setHex(0xe3ebe8);
          (scene.fog as THREE.FogExp2).density = 0.045;
          roverRig.root.position.set(0, 0, 0);
          roverRig.root.rotation.set(0, 0, 0);
          roverRig.cameraFrustum.visible = false;
          roverRig.tofBeam.visible = false;
        } else {
          const fieldSpec = CROP_FIELD_BY_ID[fieldTypeRef.current];
          (scene.background as THREE.Color).setHex(fieldSpec.skyTintHex);
          (scene.fog as THREE.FogExp2).color.setHex(fieldSpec.skyTintHex);
          (scene.fog as THREE.FogExp2).density = 0.0085;
          envHandle.setFieldType(fieldTypeRef.current);
          prevRoverX = engine.x;
          prevRoverZ = engine.z;
        }
      }

      // Update part visibility, drop-in spring damping, exploded view, and ghost snap targets
      const explodeVal = curPhase === 'workshop' ? explodeRef.current : 0;
      const nextInstallable = getNextInstallablePart(installed);

      for (const spec of ROVER_PARTS) {
        const pg = roverRig.partGroups[spec.id];
        const gg = roverRig.ghostGroups[spec.id];
        const isInstalled = installed.has(spec.id);

        if (isInstalled) {
          pg.visible = true;
          gg.visible = false;
          const prevAnim = partAnimProgressRef.current[spec.id] ?? 1;
          const nextAnim = THREE.MathUtils.damp(prevAnim, 1, 9, dt);
          partAnimProgressRef.current[spec.id] = Math.abs(1 - nextAnim) < 0.002 ? 1 : nextAnim;
          const dropT = 1 - partAnimProgressRef.current[spec.id];

          const targetX = spec.explodeOffset[0] * explodeVal + spec.dropOffset[0] * dropT;
          const targetY = spec.explodeOffset[1] * explodeVal + spec.dropOffset[1] * dropT;
          const targetZ = spec.explodeOffset[2] * explodeVal + spec.dropOffset[2] * dropT;

          pg.position.x = THREE.MathUtils.damp(pg.position.x, targetX, 11, dt);
          pg.position.y = THREE.MathUtils.damp(pg.position.y, targetY, 11, dt);
          pg.position.z = THREE.MathUtils.damp(pg.position.z, targetZ, 11, dt);
        } else {
          pg.visible = false;
          // Show crisp wireframe ghost socket for the next installable part(s) in workshop
          const installableNow = curPhase === 'workshop' && canInstallPart(spec.id, installed);
          gg.visible = installableNow;
          if (installableNow) {
            const isPrimaryNext = nextInstallable?.id === spec.id;
            const hoverBob = Math.sin(elapsed * 3.4) * 0.004;
            gg.position.set(0, hoverBob, 0);
            gg.scale.setScalar(isPrimaryNext ? 1.02 : 0.98);
          }
        }
      }

      // Sync 3D hitboxes to exploded positions + crisp selection/hover highlight frames
      roverRig.syncPartHighlights(
        rightPanelOpenRef.current && rightPanelTabRef.current === 'specs'
          ? selectedPartIdRef.current
          : null,
        hoveredPartIdRef.current
      );

      if (curPhase === 'workshop') {
        // Allow interactive Workshop servo sweep test to demonstrate tank + nozzle rotation!
        const manualSweepRad =
          servoTestRef.current && installed.has('estop_tool')
            ? Math.sin(elapsed * 2.2) * 0.72
            : null;
        roverRig.setFiringVisual(false, curTool, elapsed, null, false, manualSweepRad);
        if (partFocusRef.current.active) {
          camera.position.x = THREE.MathUtils.damp(
            camera.position.x,
            partFocusRef.current.camPos.x,
            6.5,
            dt
          );
          camera.position.y = THREE.MathUtils.damp(
            camera.position.y,
            partFocusRef.current.camPos.y,
            6.5,
            dt
          );
          camera.position.z = THREE.MathUtils.damp(
            camera.position.z,
            partFocusRef.current.camPos.z,
            6.5,
            dt
          );
          controls.target.x = THREE.MathUtils.damp(
            controls.target.x,
            partFocusRef.current.lookAt.x,
            7.5,
            dt
          );
          controls.target.y = THREE.MathUtils.damp(
            controls.target.y,
            partFocusRef.current.lookAt.y,
            7.5,
            dt
          );
          controls.target.z = THREE.MathUtils.damp(
            controls.target.z,
            partFocusRef.current.lookAt.z,
            7.5,
            dt
          );
          if (camera.position.distanceTo(partFocusRef.current.camPos) < 0.012) {
            partFocusRef.current.active = false;
          }
        } else if (camTransitionActiveRef.current) {
          _camTargetPos.set(0.45, 0.34, 0.44);
          _camLookAt.set(0.03, 0.14, 0);
          camera.position.x = THREE.MathUtils.damp(camera.position.x, _camTargetPos.x, 5.5, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, _camTargetPos.y, 5.5, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, _camTargetPos.z, 5.5, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, _camLookAt.x, 6.5, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, _camLookAt.y, 6.5, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, _camLookAt.z, 6.5, dt);
          if (camera.position.distanceTo(_camTargetPos) < 0.01) {
            camTransitionActiveRef.current = false;
          }
        }
      } else {
        // Step real-time Field Mission Engine
        const events = engine.step(dt, installed, curTool, manualInputRef.current);

        if (events.arcIgnite) {
          soundEngine.playArcIgniter();
        }
        if (events.treatmentTick) {
          envHandle.spawnTreatmentParticles(
            events.treatmentTick.x,
            events.treatmentTick.z,
            events.treatmentTick.tool,
            curTool === 'flame' ? 12 : 8
          );
          if (Math.random() < 0.45) {
            soundEngine.playTreatment(events.treatmentTick.tool);
          }
        }
        if (events.weedEliminated) {
          envHandle.spawnTreatmentParticles(
            events.weedEliminated.x,
            events.weedEliminated.z,
            events.weedEliminated.tool,
            18
          );
          soundEngine.playTreatment(events.weedEliminated.tool);
        }
        if (events.obstacleCollision) {
          soundEngine.playAlert();
          envHandle.spawnTreatmentParticles(
            events.obstacleCollision.x,
            events.obstacleCollision.z,
            'flame',
            16
          );
          onLogRef.current?.(
            `[WARNING] Path Blocked — Rover halted after hitting ${events.obstacleCollision.label} (${events.obstacleCollision.distanceMm} mm, ${events.obstacleCollision.mode.toUpperCase()} mode).`
          );
          setConsoleOpen(true);
        } else if (events.obstacleTriggered) {
          soundEngine.playAlert();
        }
        if (events.cropHit) {
          soundEngine.playAlert();
          onLogRef.current?.(
            '[WARNING] Crop contact detected — keep crop stems centered beneath the rover arch.'
          );
        }
        if (events.pathReplanned) {
          onLogRef.current?.(`[Planner] ${events.pathReplanned.reason}`);
        }
        if (events.missionComplete) {
          soundEngine.playMissionComplete();
        }

        // Sync 3D rover pose, wheel spin, sensor overlays, and firing visuals
        roverRig.root.position.set(engine.x, 0, engine.z);
        roverRig.root.rotation.set(0, engine.headingRad, 0);

        roverRig.leftWheels.forEach((w) => {
          w.rotation.z = engine.leftWheelAngle;
        });
        roverRig.rightWheels.forEach((w) => {
          w.rotation.z = engine.rightWheelAngle;
        });

        roverRig.cameraFrustum.visible = installed.has('maixsense_cam');
        roverRig.tofBeam.visible = installed.has('imu_tof');
        roverRig.setFiringVisual(
          engine.isToolFiring() && installed.has('estop_tool'),
          curTool,
          elapsed,
          engine.activeWeedLocal,
          engine.isSparkPhase()
        );

        // Sync 3D crops, weeds, multi-hazard obstacles, dynamic path lines, and particle bursts
        envHandle.syncFieldEntities(engine.crops, engine.weeds, engine.obstacles);
        envHandle.syncPathVisualization(engine.getPathVisualization());
        envHandle.updateParticles(dt);

        // Smooth camera presets in Field mode — always allow unrestricted 360° OrbitControls rotation!
        const preset = cameraPresetRef.current;
        const dirX = Math.cos(engine.headingRad);
        const dirZ = -Math.sin(engine.headingRad);
        const dxRover = engine.x - prevRoverX;
        const dzRover = engine.z - prevRoverZ;
        prevRoverX = engine.x;
        prevRoverZ = engine.z;

        if (partFocusRef.current.active) {
          partFocusRef.current.camPos.x += dxRover;
          partFocusRef.current.camPos.z += dzRover;
          partFocusRef.current.lookAt.x += dxRover;
          partFocusRef.current.lookAt.z += dzRover;
          camera.position.x = THREE.MathUtils.damp(
            camera.position.x,
            partFocusRef.current.camPos.x,
            6.5,
            dt
          );
          camera.position.y = THREE.MathUtils.damp(
            camera.position.y,
            partFocusRef.current.camPos.y,
            6.5,
            dt
          );
          camera.position.z = THREE.MathUtils.damp(
            camera.position.z,
            partFocusRef.current.camPos.z,
            6.5,
            dt
          );
          controls.target.x = THREE.MathUtils.damp(
            controls.target.x,
            partFocusRef.current.lookAt.x,
            7.5,
            dt
          );
          controls.target.y = THREE.MathUtils.damp(
            controls.target.y,
            partFocusRef.current.lookAt.y,
            7.5,
            dt
          );
          controls.target.z = THREE.MathUtils.damp(
            controls.target.z,
            partFocusRef.current.lookAt.z,
            7.5,
            dt
          );
          if (camera.position.distanceTo(partFocusRef.current.camPos) < 0.02) {
            partFocusRef.current.active = false;
          }
        } else if (preset === 'chase') {
          if (camTransitionActiveRef.current) {
            _camTargetPos.set(engine.x - dirX * 1.5, 0.95, engine.z - dirZ * 1.5 + 0.28);
            _camLookAt.set(engine.x + dirX * 0.9, 0.16, engine.z + dirZ * 0.9);
            camera.position.x = THREE.MathUtils.damp(camera.position.x, _camTargetPos.x, 5.5, dt);
            camera.position.y = THREE.MathUtils.damp(camera.position.y, _camTargetPos.y, 5.5, dt);
            camera.position.z = THREE.MathUtils.damp(camera.position.z, _camTargetPos.z, 5.5, dt);
            controls.target.x = THREE.MathUtils.damp(controls.target.x, _camLookAt.x, 6.5, dt);
            controls.target.y = THREE.MathUtils.damp(controls.target.y, _camLookAt.y, 6.5, dt);
            controls.target.z = THREE.MathUtils.damp(controls.target.z, _camLookAt.z, 6.5, dt);
            if (camera.position.distanceTo(_camTargetPos) < 0.04) {
              camTransitionActiveRef.current = false;
            }
          } else {
            // Follow the rover's translation delta while 100% preserving whatever 360° angle the user rotated to
            camera.position.x += dxRover;
            camera.position.z += dzRover;
            controls.target.x += dxRover;
            controls.target.z += dzRover;
          }
        } else if (preset === 'mast') {
          // Camera POV right behind the white cantilever camera gantry looking at the flame target zone!
          _camTargetPos.set(engine.x - dirX * 0.04, 0.42, engine.z - dirZ * 0.04);
          _camLookAt.set(engine.x + dirX * 0.52, 0.04, engine.z + dirZ * 0.52);
          camera.position.x = THREE.MathUtils.damp(camera.position.x, _camTargetPos.x, 9, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, _camTargetPos.y, 9, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, _camTargetPos.z, 9, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, _camLookAt.x, 9, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, _camLookAt.y, 9, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, _camLookAt.z, 9, dt);
        } else if (preset === 'bev') {
          if (camTransitionActiveRef.current) {
            _camTargetPos.set(0, 22, 6.8);
            _camLookAt.set(0, 0, -1.5);
            camera.position.x = THREE.MathUtils.damp(camera.position.x, _camTargetPos.x, 5, dt);
            camera.position.y = THREE.MathUtils.damp(camera.position.y, _camTargetPos.y, 5, dt);
            camera.position.z = THREE.MathUtils.damp(camera.position.z, _camTargetPos.z, 5, dt);
            controls.target.x = THREE.MathUtils.damp(controls.target.x, _camLookAt.x, 6, dt);
            controls.target.y = THREE.MathUtils.damp(controls.target.y, _camLookAt.y, 6, dt);
            controls.target.z = THREE.MathUtils.damp(controls.target.z, _camLookAt.z, 6, dt);
            if (camera.position.distanceTo(_camTargetPos) < 0.04) {
              camTransitionActiveRef.current = false;
            }
          }
        } else if (preset === 'orbit' && camTransitionActiveRef.current) {
          _camTargetPos.set(engine.x + 3.6, 3.8, engine.z + 6.2);
          _camLookAt.set(-0.4, 0.25, -2.4);
          camera.position.x = THREE.MathUtils.damp(camera.position.x, _camTargetPos.x, 5, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, _camTargetPos.y, 5, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, _camTargetPos.z, 5, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, _camLookAt.x, 6, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, _camLookAt.y, 6, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, _camLookAt.z, 6, dt);
          if (camera.position.distanceTo(_camTargetPos) < 0.04) {
            camTransitionActiveRef.current = false;
          }
        }
      }

      if (curPhase === 'field' && observerModeRef.current) {
        if (observerRidingRef.current) {
          const seatWorld = roverRig.root.localToWorld(new THREE.Vector3(-0.10, 0.285, 0.13));
          observer.position.copy(seatWorld);
          observer.rotation.y = engine.headingRad + observerYawRef.current;
        } else {
          const keys = observerKeysRef.current;
          const turn = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
          observerYawRef.current -= turn * dt * 2.1;
          const drive = (keys.forward ? 1 : 0) - (keys.backward ? 1 : 0);
          const speed = 0.19;
          const nextX = observerPositionRef.current.x + Math.cos(observerYawRef.current) * drive * speed * dt;
          const nextZ = observerPositionRef.current.z - Math.sin(observerYawRef.current) * drive * speed * dt;
          const blocked = (x: number, z: number) => engine.obstacles.some(
            (obstacle) => obstacle.active && Math.hypot(obstacle.x - x, obstacle.z - z) < obstacle.radius + 0.055
          );
          const safeX = THREE.MathUtils.clamp(nextX, -1.48, 1.48);
          const safeZ = THREE.MathUtils.clamp(nextZ, -1.18, 1.18);
          if (!blocked(safeX, safeZ)) observerPositionRef.current.set(safeX, 0, safeZ);
          else {
            if (!blocked(safeX, observerPositionRef.current.z)) observerPositionRef.current.x = safeX;
            if (!blocked(observerPositionRef.current.x, safeZ)) observerPositionRef.current.z = safeZ;
          }
          observer.position.copy(observerPositionRef.current);
          if (Math.abs(drive) > 0.01) observerWalkTimeRef.current += dt * 10;
          else observerWalkTimeRef.current = THREE.MathUtils.damp(observerWalkTimeRef.current, Math.round(observerWalkTimeRef.current / Math.PI) * Math.PI, 4, dt);
          observer.rotation.y = observerYawRef.current;
        }
        observer.visible = true;
        controls.enabled = false;
        const yaw = observerRidingRef.current ? engine.headingRad + observerYawRef.current : observerYawRef.current;
        const limbs = observerLimbsRef.current;
        if (limbs) {
          const gait = observerRidingRef.current ? 0 : Math.sin(observerWalkTimeRef.current) * 0.58;
          limbs.leftLeg.rotation.x = gait;
          limbs.rightLeg.rotation.x = -gait;
          limbs.leftArm.rotation.x = -gait * 0.72;
          limbs.rightArm.rotation.x = gait * 0.72;
          limbs.body.position.y = 0.034 + (Math.abs(gait) > 0.04 ? Math.abs(Math.sin(observerWalkTimeRef.current * 2)) * 0.002 : 0);
        }
        const eye = observer.position.clone().add(new THREE.Vector3(0, 0.105, 0));
        const look = eye.clone().add(new THREE.Vector3(Math.cos(yaw) * 0.19, -0.045, -Math.sin(yaw) * 0.19));
        const offset = new THREE.Vector3(-Math.cos(yaw) * 0.145, 0.025, Math.sin(yaw) * 0.145);
        camera.position.copy(eye).add(offset);
        controls.target.copy(look);
        camera.lookAt(look);
      } else {
        observer.visible = false;
        controls.enabled = true;
        controls.update();
      }
      // Render the authenticated fleet snapshot as moving rover clones and live gateway links.
      const fleetSnapshot = fleetSnapshotRef.current;
      const fleetActive = curPhase === 'field' && Boolean(fleetSnapshot);
      fleetScene.visible = fleetActive;
      if (fleetActive && fleetSnapshot) {
        const seenFleetIds = new Set<string>();
        fleetSnapshot.nodes.forEach((node, index) => {
          const pose = node.payload.pose_measured as Record<string, unknown> | undefined;
          if (!pose) return;
          const xCm = Number(pose.x_cm);
          const yCm = Number(pose.y_cm);
          const headingDeg = Number(pose.heading_deg ?? 0);
          if (!Number.isFinite(xCm) || !Number.isFinite(yCm)) return;
          seenFleetIds.add(node.device_id);

          let visual = fleetVisualNodes.get(node.device_id);
          if (!visual) {
            const root = roverRig.root.clone(true);
            root.name = `fleet-rover-${node.device_id}`;
            root.scale.multiplyScalar(0.72);
            root.traverse((object) => {
              if (object instanceof THREE.Mesh) {
                object.castShadow = false;
                object.receiveShadow = false;
              }
            });
            const beaconMaterial = new THREE.MeshBasicMaterial({ color: fleetPalette[index % fleetPalette.length] });
            const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), beaconMaterial);
            beacon.position.set(0, 0.235, 0);
            root.add(beacon);
            const linkMaterial = new THREE.LineBasicMaterial({
              color: node.online ? 0x35d99a : 0xf87171,
              transparent: true,
              opacity: 0.48,
            });
            const linkGeometry = new THREE.BufferGeometry();
            linkGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
            const link = new THREE.Line(linkGeometry, linkMaterial);
            link.frustumCulled = false;
            fleetScene.add(link, root);
            visual = {
              root,
              link,
              beacon,
              materials: [beaconMaterial, linkMaterial],
              targetX: 0,
              targetZ: 0,
              targetHeading: 0,
            };
            fleetVisualNodes.set(node.device_id, visual);
          }

          // Robot telemetry is field-origin centimetres; centre it on the Three.js field.
          const worldX = THREE.MathUtils.clamp(xCm / 100 - 1.2, -1.34, 1.34);
          const worldZ = THREE.MathUtils.clamp(yCm / 100 - 0.8, -1.08, 1.08);
          visual.targetX = worldX;
          visual.targetZ = worldZ;
          visual.targetHeading = THREE.MathUtils.degToRad(headingDeg);
          visual.root.visible = true;
          const safetyOk = Boolean(node.payload.estop_ok) && Boolean(node.payload.watchdog_ok);
          const linkColor = node.online && safetyOk ? 0x35d99a : 0xf87171;
          (visual.link.material as THREE.LineBasicMaterial).color.setHex(linkColor);
          (visual.link.material as THREE.LineBasicMaterial).opacity = node.online ? 0.48 : 0.18;
          visual.beacon.visible = node.online;
          (visual.beacon.material as THREE.MeshBasicMaterial).color.setHex(
            node.online && safetyOk ? fleetPalette[index % fleetPalette.length] : 0xef4444
          );
          visual.link.visible = true;
        });

        const fleetLerp = 1 - Math.exp(-4.5 * dt);
        fleetVisualNodes.forEach((visual, deviceId) => {
          if (!seenFleetIds.has(deviceId)) {
            visual.root.visible = false;
            visual.link.visible = false;
            return;
          }
          visual.root.position.x += (visual.targetX - visual.root.position.x) * fleetLerp;
          visual.root.position.z += (visual.targetZ - visual.root.position.z) * fleetLerp;
          const headingDelta = THREE.MathUtils.euclideanModulo(
            visual.targetHeading - visual.root.rotation.y + Math.PI,
            Math.PI * 2
          ) - Math.PI;
          visual.root.rotation.y += headingDelta * fleetLerp;
          const positions = visual.link.geometry.attributes.position as THREE.BufferAttribute;
          positions.setXYZ(0, fleetGateway.position.x, 0.045, fleetGateway.position.z);
          positions.setXYZ(1, visual.root.position.x, 0.055, visual.root.position.z);
          positions.needsUpdate = true;
          visual.link.geometry.computeBoundingSphere();
        });
      }

      renderer.render(scene, camera);

      // Render BOTH real Three.js onboard cameras to the right-side dual monitor canvases
      const dualCamInterval = isSoftwareGl ? 420 : 110;
      if (
        rightPanelOpenRef.current &&
        rightPanelTabRef.current === 'camera' &&
        now - lastDualCamPush > dualCamInterval
      ) {
        lastDualCamPush = now;
        const gCanvas = gantryCamCanvasRef.current;
        const mCanvas = maixCamCanvasRef.current;

        if (gCanvas || mCanvas) {
          roverRig.root.updateMatrixWorld(true);
          const prevFrustumVis = roverRig.cameraFrustum.visible;
          const prevTofVis = roverRig.tofBeam.visible;
          roverRig.cameraFrustum.visible = false;
          roverRig.tofBeam.visible = false;

          const opts = camOptionsRef.current;
          const entities = curPhase === 'field' ? engine.getCameraViewEntities() : [];
          const curFieldSpec = CROP_FIELD_BY_ID[engine.fieldType];

          // SENSOR 1: Gantry RGB Optical Weed AI Camera (looking down-forward at nozzle zone)
          if (gCanvas) {
            _onboardEye.set(0.214, 0.285, 0).applyMatrix4(roverRig.root.matrixWorld);
            _onboardLook.set(0.49, 0.018, 0).applyMatrix4(roverRig.root.matrixWorld);
            gantryCam.position.copy(_onboardEye);
            gantryCam.lookAt(_onboardLook);
            gantryCam.updateMatrixWorld(true);

            blitCameraToCanvas(gantryCam, gCanvas, 'rgb', (ctx, W, H) => {
              if (curPhase === 'field') {
                if (opts.showExgMask) {
                  ctx.fillStyle = 'rgba(6, 24, 16, 0.42)';
                  ctx.fillRect(0, 0, W, H);
                }
                for (const ent of entities) {
                  if (ent.localX < 0.08 || ent.localX > 1.25) continue;
                  _projVec.set(ent.worldX, ent.worldY, ent.worldZ).project(gantryCam);
                  if (_projVec.z < -1 || _projVec.z > 1) continue;
                  const sx = (_projVec.x * 0.5 + 0.5) * W;
                  const sy = (-_projVec.y * 0.5 + 0.5) * H;
                  if (sx < -20 || sx > W + 20 || sy < 16 || sy > H + 10) continue;

                  const boxSize = Math.max(18, Math.min(54, 24 / Math.max(0.22, ent.distanceM)));
                  const bw = ent.kind === 'obstacle' ? boxSize * 1.45 : boxSize * 1.15;
                  const bh = ent.kind === 'obstacle' ? boxSize * 1.2 : boxSize * 0.9;

                  if (opts.showExgMask && ent.kind !== 'obstacle') {
                    ctx.fillStyle =
                      ent.kind === 'weed'
                        ? 'rgba(250, 204, 21, 0.34)'
                        : 'rgba(16, 185, 129, 0.32)';
                    ctx.fillRect(sx - bw / 2, sy - bh / 2, bw, bh);
                  }
                  if (opts.showBoxes) {
                    ctx.strokeStyle =
                      ent.kind === 'obstacle'
                        ? '#ef4444'
                        : ent.kind === 'weed'
                        ? ent.targeted
                          ? '#f97316'
                          : '#fbbf24'
                        : '#34d399';
                    ctx.lineWidth = ent.targeted ? 2 : 1.3;
                    ctx.strokeRect(sx - bw / 2, sy - bh / 2, bw, bh);

                    const tag = ent.targeted
                      ? `WEED LOCK · ${ent.confidence}%`
                      : `${ent.label} ${ent.confidence}%`;
                    ctx.font = '600 8.5px monospace';
                    const tw = ctx.measureText(tag).width + 6;
                    const ty = Math.max(20, sy - bh / 2 - 12);
                    ctx.fillStyle =
                      ent.kind === 'obstacle'
                        ? 'rgba(127,29,29,0.9)'
                        : ent.kind === 'weed'
                        ? 'rgba(120,53,15,0.92)'
                        : 'rgba(6,78,59,0.88)';
                    ctx.fillRect(sx - bw / 2, ty, tw, 11);
                    ctx.fillStyle = '#f8fafc';
                    ctx.fillText(tag, sx - bw / 2 + 3, ty + 8.5);
                  }
                }
              }

              // Center nozzle aim reticle
              ctx.strokeStyle = engine.isToolFiring()
                ? 'rgba(249, 115, 22, 0.92)'
                : 'rgba(52, 211, 153, 0.68)';
              ctx.lineWidth = 1.2;
              ctx.beginPath();
              ctx.moveTo(W * 0.5 - 10, H * 0.62);
              ctx.lineTo(W * 0.5 + 10, H * 0.62);
              ctx.moveTo(W * 0.5, H * 0.62 - 10);
              ctx.lineTo(W * 0.5, H * 0.62 + 10);
              ctx.stroke();

              // Crisp top camera HUD bar
              ctx.fillStyle = 'rgba(11, 18, 16, 0.8)';
              ctx.fillRect(0, 0, W, 18);
              ctx.fillStyle = '#34d399';
              ctx.font = '600 9px monospace';
              ctx.fillText(
                curPhase === 'workshop'
                  ? 'S1 · RGB OPTICAL · BENCH CALIBRATION'
                  : `S1 · RGB OPTICAL · ${curFieldSpec.modelClass.toUpperCase()}`,
                6,
                12
              );
            });
          }

          // SENSOR 2: Multispectral (NDVI / NIR-ExG) & MaixSense-A075V ToF Corridor Camera
          if (mCanvas) {
            const isSpectral = opts.sensor2Mode !== 'tof_depth';
            _onboardEye.set(0.165, isSpectral ? 0.21 : 0.148, 0).applyMatrix4(roverRig.root.matrixWorld);
            _onboardLook
              .set(isSpectral ? 0.88 : 1.38, isSpectral ? 0.025 : 0.085, 0)
              .applyMatrix4(roverRig.root.matrixWorld);
            maixCam.position.copy(_onboardEye);
            maixCam.lookAt(_onboardLook);
            maixCam.updateMatrixWorld(true);

            const pixelMode: 'rgb' | 'ndvi' | 'nir_exg' =
              opts.sensor2Mode === 'tof_depth' ? 'rgb' : opts.sensor2Mode;

            blitCameraToCanvas(maixCam, mCanvas, pixelMode, (ctx, W, H) => {
              if (curPhase === 'field' && opts.showDepthPath) {
                if (!isSpectral) {
                  // Subtle depth-band vignette for ToF corridor telemetry
                  const depthGrad = ctx.createLinearGradient(0, 18, 0, H);
                  depthGrad.addColorStop(0, 'rgba(14, 116, 144, 0.10)');
                  depthGrad.addColorStop(0.6, 'rgba(16, 185, 129, 0.08)');
                  depthGrad.addColorStop(1, 'rgba(245, 158, 11, 0.14)');
                  ctx.fillStyle = depthGrad;
                  ctx.fillRect(0, 18, W, H - 18);
                }

                // Project live dynamic detour spline directly onto Sensor 2 feed in all modes
                const pathViz = engine.getPathVisualization();
                if (pathViz.activeDetourPath.length >= 2) {
                  ctx.strokeStyle = '#fbbf24';
                  ctx.lineWidth = 2.4;
                  ctx.beginPath();
                  let started = false;
                  for (const pt of pathViz.activeDetourPath) {
                    _projVec.set(pt.x, 0.04, pt.z).project(maixCam);
                    if (_projVec.z < -1 || _projVec.z > 1) continue;
                    const px = (_projVec.x * 0.5 + 0.5) * W;
                    const py = (-_projVec.y * 0.5 + 0.5) * H;
                    if (!started) {
                      ctx.moveTo(px, py);
                      started = true;
                    } else {
                      ctx.lineTo(px, py);
                    }
                  }
                  ctx.stroke();

                  ctx.fillStyle = '#fef08a';
                  for (let i = 1; i < pathViz.activeDetourPath.length; i++) {
                    const pt = pathViz.activeDetourPath[i];
                    _projVec.set(pt.x, 0.04, pt.z).project(maixCam);
                    if (_projVec.z < -1 || _projVec.z > 1) continue;
                    const px = (_projVec.x * 0.5 + 0.5) * W;
                    const py = (-_projVec.y * 0.5 + 0.5) * H;
                    if (px > 0 && px < W && py > 18 && py < H) {
                      ctx.beginPath();
                      ctx.arc(px, py, 3.0, 0, Math.PI * 2);
                      ctx.fill();
                    }
                  }
                }

                if (isSpectral) {
                  // Multispectral Weed vs Crop NDVI Classification Overlay
                  for (const ent of entities) {
                    if (ent.localX < 0.08 || ent.localX > 1.45) continue;
                    _projVec.set(ent.worldX, ent.worldY, ent.worldZ).project(maixCam);
                    if (_projVec.z < -1 || _projVec.z > 1) continue;
                    const sx = (_projVec.x * 0.5 + 0.5) * W;
                    const sy = (-_projVec.y * 0.5 + 0.5) * H;
                    if (sx < -18 || sx > W - 12 || sy < 20 || sy > H + 8) continue;

                    const ndvi = computeEntityNdvi(ent);
                    const boxSize = Math.max(16, Math.min(48, 22 / Math.max(0.24, ent.distanceM)));
                    const bw = ent.kind === 'obstacle' ? boxSize * 1.35 : boxSize * 1.1;
                    const bh = ent.kind === 'obstacle' ? boxSize * 1.05 : boxSize * 0.85;

                    ctx.strokeStyle =
                      ent.kind === 'weed'
                        ? ent.targeted
                          ? '#fb923c'
                          : '#facc15'
                        : ent.kind === 'obstacle'
                        ? '#f87171'
                        : '#22d3ee';
                    ctx.lineWidth = ent.targeted ? 2 : 1.25;
                    ctx.strokeRect(sx - bw / 2, sy - bh / 2, bw, bh);

                    const tag =
                      ent.kind === 'weed'
                        ? `WEED ${ndvi.toFixed(2)}`
                        : ent.kind === 'obstacle'
                        ? `HAZ ${ndvi.toFixed(2)}`
                        : `CROP ${ndvi.toFixed(2)}`;
                    ctx.font = '600 8px monospace';
                    const tw = ctx.measureText(tag).width + 5;
                    const ty = Math.max(20, sy - bh / 2 - 11);
                    ctx.fillStyle =
                      ent.kind === 'weed'
                        ? 'rgba(154, 52, 18, 0.92)'
                        : ent.kind === 'obstacle'
                        ? 'rgba(127, 29, 29, 0.9)'
                        : 'rgba(8, 51, 68, 0.88)';
                    ctx.fillRect(sx - bw / 2, ty, tw, 10.5);
                    ctx.fillStyle = '#f8fafc';
                    ctx.fillText(tag, sx - bw / 2 + 2.5, ty + 8);
                  }

                  // Right-edge NDVI 1.0 -> 0.0 Color Scale Bar
                  const specGrad = ctx.createLinearGradient(0, 24, 0, H - 10);
                  specGrad.addColorStop(0, '#10b981');
                  specGrad.addColorStop(0.32, '#84cc16');
                  specGrad.addColorStop(0.62, '#f59e0b');
                  specGrad.addColorStop(1, '#1e2458');
                  ctx.fillStyle = specGrad;
                  ctx.fillRect(W - 8, 24, 4, H - 34);
                } else {
                  // MaixSense-A075V ToF Depth Callouts for Obstacles Ahead
                  for (const ent of entities) {
                    if (ent.kind !== 'obstacle') continue;
                    _projVec.set(ent.worldX, ent.worldY, ent.worldZ).project(maixCam);
                    if (_projVec.z < -1 || _projVec.z > 1) continue;
                    const sx = (_projVec.x * 0.5 + 0.5) * W;
                    const sy = (-_projVec.y * 0.5 + 0.5) * H;
                    if (sx < -20 || sx > W + 20 || sy < 18 || sy > H + 10) continue;

                    const distCm = Math.round(ent.distanceM * 100);
                    const nearDanger = distCm < 65 && ent.label !== 'mud_slip_zone';
                    const bw = Math.max(24, Math.min(72, 34 / Math.max(0.28, ent.distanceM)));
                    const bh = ent.label === 'mud_slip_zone' ? bw * 0.42 : bw * 0.85;

                    ctx.strokeStyle =
                      ent.label === 'mud_slip_zone'
                        ? '#38bdf8'
                        : nearDanger
                        ? '#f97316'
                        : '#fbbf24';
                    ctx.lineWidth = 1.6;
                    ctx.strokeRect(sx - bw / 2, sy - bh / 2, bw, bh);

                    const tag = `${ent.label} · ${distCm}cm`;
                    ctx.font = '600 8.5px monospace';
                    const tw = ctx.measureText(tag).width + 6;
                    const ty = Math.max(20, sy - bh / 2 - 12);
                    ctx.fillStyle = nearDanger
                      ? 'rgba(154, 52, 18, 0.92)'
                      : 'rgba(15, 23, 42, 0.86)';
                    ctx.fillRect(sx - bw / 2, ty, tw, 11);
                    ctx.fillStyle = '#fef3c7';
                    ctx.fillText(tag, sx - bw / 2 + 3, ty + 8.5);
                  }

                  // Right-edge ToF Depth Legend Bar
                  const barGrad = ctx.createLinearGradient(0, 24, 0, H - 10);
                  barGrad.addColorStop(0, '#06b6d4');
                  barGrad.addColorStop(0.5, '#10b981');
                  barGrad.addColorStop(1, '#f97316');
                  ctx.fillStyle = barGrad;
                  ctx.fillRect(W - 8, 24, 4, H - 34);
                }
              }

              // Crisp top camera HUD bar
              ctx.fillStyle = 'rgba(11, 18, 16, 0.82)';
              ctx.fillRect(0, 0, W, 18);
              ctx.fillStyle =
                engine.state === 'REROUTING'
                  ? '#fbbf24'
                  : opts.sensor2Mode === 'ndvi'
                  ? '#22d3ee'
                  : opts.sensor2Mode === 'nir_exg'
                  ? '#34d399'
                  : '#38bdf8';
              ctx.font = '600 9px monospace';
              const s2Header =
                opts.sensor2Mode === 'ndvi'
                  ? curPhase === 'workshop'
                    ? 'S2 · MULTISPECTRAL NDVI · BENCH'
                    : `S2 · MULTISPECTRAL NDVI · ${engine.state}`
                  : opts.sensor2Mode === 'nir_exg'
                  ? curPhase === 'workshop'
                    ? 'S2 · NIR / ExG · BENCH'
                    : `S2 · NIR / ExG CHLOROPHYLL · ${engine.state}`
                  : curPhase === 'workshop'
                  ? 'S2 · MAIXSENSE ToF · BENCH HORIZON'
                  : `S2 · MAIXSENSE ToF · ${engine.state}${engine.inMudPatch ? ' · MUD' : ''}`;
              ctx.fillText(s2Header, 6, 12);
            });
          }

          roverRig.cameraFrustum.visible = prevFrustumVis;
          roverRig.tofBeam.visible = prevTofVis;
          const prioritized = entities
            .filter((e) => e.localX < 1.35)
            .sort((a, b) => {
              const rank = (e: CameraViewEntity) =>
                e.kind === 'weed' && e.targeted
                  ? 0
                  : e.kind === 'weed'
                  ? 1
                  : e.kind === 'obstacle'
                  ? 2
                  : 3;
              const diff = rank(a) - rank(b);
              return diff !== 0 ? diff : a.distanceM - b.distanceM;
            })
            .slice(0, 4);
          setLiveDetections(prioritized);
        }
      }

      // Push throttled HUD snapshot to React (~10 Hz)
      if (now - lastHudPush > 100) {
        lastHudPush = now;
        const nextHud = engine.getHudSnapshot(
          curPhase,
          installed,
          curTool,
          canDeployRef.current,
          roverRig.getTurretYawDeg()
        );
        setHud(nextHud);

        // Push Recharts analytics & rolling telemetry stream (~2 Hz)
        if (now - lastAnalyticsPush > 480) {
          lastAnalyticsPush = now;
          sampleClockSec += 0.5;
          const snap = engine.getFieldAnalyticsSnapshot();
          setAnalytics(snap);
          setAllFieldStats((prev) => {
            const cur = prev[snap.fieldType];
            if (
              cur &&
              cur.remainingPerM2 === snap.remainingDensityPerM2 &&
              cur.clearedPerM2 === snap.clearedDensityPerM2 &&
              cur.totalPerM2 === snap.totalDensityPerM2 &&
              cur.cropsSafePct === snap.cropsSafePct &&
              cur.visited
            ) {
              return prev;
            }
            return {
              ...prev,
              [snap.fieldType]: {
                ...cur,
                remainingPerM2: snap.remainingDensityPerM2,
                clearedPerM2: snap.clearedDensityPerM2,
                totalPerM2: snap.totalDensityPerM2,
                cropsSafePct: snap.cropsSafePct,
                visited: true,
              },
            };
          });
          setSensorHistory((prev) => {
            const nextSample: LiveSensorSample = {
              t: `${Math.round(sampleClockSec)}s`,
              nozzleTempC: nextHud.nozzleTempC,
              piTempC: nextHud.piTempC,
              tofCm: Math.round(nextHud.tofDistanceMm / 10),
              speedCmS: nextHud.speedCmS,
              weedDensity: snap.remainingDensityPerM2,
            };
            const nextArr = prev.length >= 28 ? prev.slice(prev.length - 27) : prev.slice();
            nextArr.push(nextSample);
            return nextArr;
          });
        }
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObs.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.dispose();
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      roverRig.dispose();
      fleetVisualNodes.forEach((visual) => {
        visual.materials.forEach((material) => material.dispose());
        visual.beacon.geometry.dispose();
        visual.link.geometry.dispose();
      });
      fleetGateway.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose();
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          materials.forEach((material) => material.dispose());
        }
      });
      observerSuit.dispose();
      observerSkin.dispose();
      observerBoots.dispose();
      observer.traverse((obj) => { if (obj instanceof THREE.Mesh) obj.geometry.dispose(); });
      scene.remove(observer);
      scene.remove(editorGround);
      editorGround.geometry.dispose();
      (editorGround.material as THREE.Material).dispose();
      envHandle.dispose();
      textures.dispose();
      onboardRT.dispose();
      envTarget.dispose();
      renderer.dispose();
    };
  }, []);

  const activeInspectSpec = PART_BY_ID[hoveredPartId ?? selectedPartId] ?? ROVER_PARTS[0];
  const nextPart = getNextInstallablePart(installedSet);

  const toggleObserverMode = () => {
    if (phase !== 'field') return;
    const next = !observerMode;
    observerModeRef.current = next;
    observerRidingRef.current = false;
    fieldEditorRef.current = false;
    setFieldEditorActive(false);
    setObserverMode(next);
    setObserverRiding(false);
    observerKeysRef.current = { forward: false, backward: false, left: false, right: false };
    if (next) {
      observerPositionRef.current.set(engineRef.current.x + 0.32, 0, engineRef.current.z - 0.28);
      observerYawRef.current = engineRef.current.headingRad;
      onLogRef.current?.('[Explorer] Miniature field observer entered — WASD to walk, E to ride the rover.');
    } else {
      setCameraPreset('orbit');
      camTransitionActiveRef.current = true;
      onLogRef.current?.('[Explorer] Returned to engineering camera.');
    }
  };

  const toggleFieldEditor = () => {
    const next = !fieldEditorActive;
    fieldEditorRef.current = next;
    setFieldEditorActive(next);
    if (next && observerModeRef.current) {
      observerModeRef.current = false; observerRidingRef.current = false;
      setObserverMode(false); setObserverRiding(false); setCameraPreset('orbit');
    }
    onLogRef.current?.(next ? '[Field Editor] Click the plot to place the selected hazard.' : '[Field Editor] Placement mode closed.');
  };
  const setEditorTool = (kind: FieldObstacleKind | 'paint') => { editorHazardRef.current = kind; setEditorHazard(kind); };
  const updateSoilProfile = (moisture: number, compaction: number) => {
    setSoilMoisture(moisture); soilMoistureRef.current = moisture; setSoilCompaction(compaction);
    engineRef.current.setSoilProperties(moisture, compaction);
    envHandleRef.current?.setSoilMoisture(moisture);
  };
  const setWeather = (weather: 'clear' | 'overcast' | 'rain') => {
    setFieldWeather(weather);
    const scene = sceneObjRef.current;
    const sky = CROP_FIELD_BY_ID[fieldTypeRef.current].skyTintHex;
    const palette = weather === 'rain' ? { sky: 0x697b7a, fog: 0x788b88, density: 0.014 }
      : weather === 'overcast' ? { sky: 0xaab5ad, fog: 0xb1bcb3, density: 0.011 }
      : { sky, fog: sky, density: 0.0085 };
    if (scene) {
      (scene.background as THREE.Color).setHex(palette.sky);
      if (scene.fog instanceof THREE.FogExp2) { scene.fog.color.setHex(palette.fog); scene.fog.density = palette.density; }
    }
  };
  const saveFieldPreset = () => {
    const snapshot = { fieldType, soilMoisture, soilCompaction, fieldWeather,
      hazards: engineRef.current.obstacles.filter((item) => item.active).map(({ kind, x, z }) => ({ kind, x, z })),
      soilPaint: soilPaintRef.current };
    try {
      window.localStorage.setItem('weeding-rover-field-preset-v1', JSON.stringify(snapshot));
      setHasSavedField(true); onLogRef.current?.('[Field Editor] Environment saved in this browser.');
    } catch { onLogRef.current?.('[Field Editor] Browser storage unavailable; environment was not saved.'); }
  };
  const loadFieldPreset = () => {
    try {
      const raw = window.localStorage.getItem('weeding-rover-field-preset-v1');
      if (!raw) return;
      const saved = JSON.parse(raw) as { fieldType: CropFieldId; soilMoisture: number; soilCompaction: number;
        fieldWeather: 'clear' | 'overcast' | 'rain'; hazards: Array<{ kind: FieldObstacleKind; x: number; z: number }>;
        soilPaint?: Array<{ x: number; z: number; moisture: number }> };
      handleSelectFieldType(saved.fieldType);
      engineRef.current.clearObstacles();
      saved.hazards.forEach((item) => engineRef.current.addObstacleAt(item.kind, item.x, item.z));
      envHandleRef.current?.clearSoilPaint();
      soilPaintRef.current = saved.soilPaint ?? [];
      soilPaintRef.current.forEach((patch) => envHandleRef.current?.paintSoilAt(patch.x, patch.z, patch.moisture));
      updateSoilProfile(saved.soilMoisture, saved.soilCompaction); setWeather(saved.fieldWeather);
      envHandleRef.current?.syncFieldEntities(engineRef.current.crops, engineRef.current.weeds, engineRef.current.obstacles);
      setHasSavedField(true); onLogRef.current?.('[Field Editor] Saved environment restored.');
    } catch { onLogRef.current?.('[Field Editor] Saved environment could not be loaded.'); }
  };
  const setObserverKey = (key: 'forward' | 'backward' | 'left' | 'right', active: boolean) => {
    observerKeysRef.current[key] = active;
  };

  const toggleObserverRide = () => {
    if (!observerModeRef.current) return;
    const next = !observerRidingRef.current;
    observerRidingRef.current = next;
    observerYawRef.current = next ? 0 : engineRef.current.headingRad;
    setObserverRiding(next);
    if (!next) observerPositionRef.current.set(engineRef.current.x - 0.28, 0, engineRef.current.z - 0.24);
    onLogRef.current?.(next ? '[Explorer] Mounted the rover observer perch.' : '[Explorer] Dismounted to the field.');
  };

  const setManualKey = (key: keyof ManualInputState, active: boolean) => {
    manualInputRef.current[key] = active;
  };

  return (
    <div className="relative w-full h-[calc(100vh-56px)] min-h-[580px] overflow-hidden bg-[#18221e] select-none">
      {/* Dedicated isolated WebGL canvas container (zero React children) */}
      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full touch-none" />

      {phase === 'field' && (
        <>
          <div className="absolute top-4 right-[min(410px,4vw)] z-20 flex flex-wrap justify-end gap-2 pointer-events-auto">
            <button type="button" onClick={toggleObserverMode} className={`rounded-lg border px-3 py-2 text-[11px] font-semibold shadow-lg cursor-pointer ${observerMode ? 'bg-emerald-500 text-[#102017] border-emerald-300' : 'bg-[#111917]/90 text-white border-white/20'}`}>
              {observerMode ? 'Exit Field Explorer' : 'Become Tiny · Explore Field'}
            </button>
            <button type="button" onClick={toggleFieldEditor} className={`rounded-lg border px-3 py-2 text-[11px] font-semibold shadow-lg cursor-pointer ${fieldEditorActive ? 'bg-amber-400 text-[#201b10]' : 'bg-[#111917]/90 text-white border-white/20'}`}>
              {fieldEditorActive ? 'Finish Editing' : 'Edit Field'}
            </button>
            <button type="button" onClick={() => setFleetPanelOpen((v) => !v)} aria-expanded={fleetPanelOpen} className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-[11px] font-semibold shadow-lg cursor-pointer ${fleetPanelOpen ? 'border-emerald-300 bg-emerald-500 text-[#102017]' : 'border-white/20 bg-[#111917]/90 text-white hover:border-emerald-300/60'}`}>
              <RadioTower className="h-3.5 w-3.5" /> Fleet Network
            </button>
            {observerMode && <button type="button" onClick={toggleObserverRide} className="rounded-lg border border-amber-300/40 bg-amber-400 text-[#201b10] px-3 py-2 text-[11px] font-semibold shadow-lg cursor-pointer">
              {observerRiding ? 'Dismount Rover' : 'Ride on Rover'}
            </button>}
            {observerMode && <span className="basis-full text-right text-[10px] text-white/80 drop-shadow">
              {observerRiding ? 'Riding · WASD to look · E to dismount' : 'WASD to walk · E to mount · Esc to exit'}
            </span>}
          </div>

          {observerMode && !observerRiding && (
            <div className="absolute bottom-24 left-4 z-20 grid grid-cols-3 gap-1 pointer-events-auto sm:hidden">
              <span />
              <button aria-label="Walk forward" onPointerDown={() => setObserverKey('forward', true)} onPointerUp={() => setObserverKey('forward', false)} onPointerCancel={() => setObserverKey('forward', false)} onPointerLeave={() => setObserverKey('forward', false)} className="h-12 w-12 rounded-lg border border-white/20 bg-[#111917]/90 text-white text-lg touch-none">▲</button>
              <span />
              <button aria-label="Turn left" onPointerDown={() => setObserverKey('left', true)} onPointerUp={() => setObserverKey('left', false)} onPointerCancel={() => setObserverKey('left', false)} onPointerLeave={() => setObserverKey('left', false)} className="h-12 w-12 rounded-lg border border-white/20 bg-[#111917]/90 text-white text-lg touch-none">◀</button>
              <button aria-label="Walk backward" onPointerDown={() => setObserverKey('backward', true)} onPointerUp={() => setObserverKey('backward', false)} onPointerCancel={() => setObserverKey('backward', false)} onPointerLeave={() => setObserverKey('backward', false)} className="h-12 w-12 rounded-lg border border-white/20 bg-[#111917]/90 text-white text-lg touch-none">▼</button>
              <button aria-label="Turn right" onPointerDown={() => setObserverKey('right', true)} onPointerUp={() => setObserverKey('right', false)} onPointerCancel={() => setObserverKey('right', false)} onPointerLeave={() => setObserverKey('right', false)} className="h-12 w-12 rounded-lg border border-white/20 bg-[#111917]/90 text-white text-lg touch-none">▶</button>
            </div>
          )}

          {fieldEditorActive && (
            <div className="absolute bottom-24 right-4 z-20 w-[min(300px,calc(100vw-2rem))] rounded-xl border border-white/15 bg-[#111917]/95 p-3 text-white shadow-2xl pointer-events-auto space-y-3">
              <div className="flex items-center justify-between"><span className="text-xs font-semibold">Field Editor</span><span className="text-[10px] text-amber-300">Click plot to place</span></div>
              <div className="grid grid-cols-3 gap-1.5">
                {(['rock', 'crate', 'mud', 'paint'] as Array<FieldObstacleKind | 'paint'>).map((kind) => (
                  <button key={kind} type="button" onClick={() => setEditorTool(kind)} className={`rounded-md border py-2 text-[11px] capitalize ${editorHazard === kind ? 'border-amber-300 bg-amber-400/20 text-amber-100' : 'border-white/10 bg-white/5 text-slate-300'}`}>{kind}</button>
                ))}
              </div>
              <label className="block text-[10px] text-slate-300">Soil moisture · {soilMoisture}%
                <input aria-label="Soil moisture" type="range" min="0" max="100" value={soilMoisture} onChange={(e) => updateSoilProfile(Number(e.target.value), soilCompaction)} className="w-full accent-sky-400" />
              </label>
              <label className="block text-[10px] text-slate-300">Soil compaction · {soilCompaction}%
                <input aria-label="Soil compaction" type="range" min="0" max="100" value={soilCompaction} onChange={(e) => updateSoilProfile(soilMoisture, Number(e.target.value))} className="w-full accent-amber-400" />
              </label>
              <label className="block text-[10px] text-slate-300">Weather
                <select aria-label="Weather" value={fieldWeather} onChange={(e) => setWeather(e.target.value as 'clear' | 'overcast' | 'rain')} className="mt-1 w-full rounded-md border border-white/15 bg-[#26352f] px-2 py-1.5 text-xs text-white">
                  <option value="clear">Clear</option><option value="overcast">Overcast</option><option value="rain">Rain / low visibility</option>
                </select>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={saveFieldPreset} className="rounded-md bg-emerald-600 py-2 text-[11px] font-semibold hover:bg-emerald-500">Save environment</button>
                <button type="button" onClick={loadFieldPreset} disabled={!hasSavedField} className="rounded-md border border-white/15 py-2 text-[11px] font-semibold text-slate-200 disabled:opacity-40">Load saved</button>
              </div>
              <p className="text-[10px] leading-relaxed text-slate-400">Moisture changes soil appearance and traction. Compaction affects rolling resistance. Weather changes scene atmosphere; rain physics are not yet modeled.</p>
            </div>
          )}
          <FleetNetworkPanel open={fleetPanelOpen} onClose={() => setFleetPanelOpen(false)} onSnapshot={handleFleetSnapshot} />
        </>
      )}

      {/* Graceful WebGL fallback if unavailable */}
      {webglError && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-900/90 text-white p-6">
          <div className="max-w-md text-center space-y-2">
            <h2 className="text-lg font-semibold">3D Viewport Unavailable</h2>
            <p className="text-sm text-slate-300">{webglError}</p>
          </div>
        </div>
      )}

      {/* Top-Left HUD Stack: Telemetry Badge + Collision Halt Banner + Live Event Console */}
      <div
        className={`pointer-events-none absolute top-4 left-4 z-10 flex flex-col gap-2 ${
          rightPanelOpen
            ? panelExpanded && rightPanelTab === 'analytics'
              ? 'w-[min(450px,calc(100vw-600px))]'
              : 'w-[min(520px,calc(100vw-418px))]'
            : 'w-[min(560px,92vw)]'
        }`}
      >
        <div className="pointer-events-auto rounded-lg bg-[#111917]/92 border border-white/12 px-4 py-2.5 text-white shadow-lg">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <span className="font-semibold tracking-tight text-emerald-300">
              {phase === 'workshop' ? '3D Rover Workshop' : CROP_FIELD_BY_ID[fieldType].name}
            </span>
            <span className="text-white/30" aria-hidden="true">
              ·
            </span>
            {phase === 'workshop' ? (
              <span className="font-mono tabular-nums text-slate-200">
                Assembly {installedSet.size}/{ROVER_PARTS.length}
              </span>
            ) : (
              <span
                className={`font-mono tabular-nums ${
                  hud.collisionHalted ? 'text-rose-300 font-semibold' : 'text-slate-200'
                }`}
              >
                State: {hud.roverState}
              </span>
            )}
            <span className="text-white/30" aria-hidden="true">
              ·
            </span>
            <span className="font-mono tabular-nums text-amber-300">
              Servo Aim {hud.turretYawDeg > 0 ? `+${hud.turretYawDeg}` : hud.turretYawDeg}°
            </span>
            <span className="text-white/30" aria-hidden="true">
              ·
            </span>
            <span className="text-[11px] text-slate-400">
              Click any part to inspect · Drag 360°
            </span>
          </div>

          {phase === 'workshop' ? (
            <p className="mt-1 text-xs text-slate-300 leading-snug">
              <span className="font-semibold text-white">
                {activeInspectSpec.step}. {activeInspectSpec.name}
              </span>
              <span className="text-white/35 mx-1.5" aria-hidden="true">
                —
              </span>
              <span>{activeInspectSpec.specLine}</span>
            </p>
          ) : (
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums text-slate-200">
              <span>
                Weeds {hud.weedsEliminated}/{hud.totalWeeds}
              </span>
              <span className="text-white/25" aria-hidden="true">
                ·
              </span>
              <span>
                Crops {hud.cropsSafe}/{hud.totalCrops}
              </span>
              <span className="text-white/25" aria-hidden="true">
                ·
              </span>
              <span>Nozzle {hud.nozzleTempC}°C</span>
              <span className="text-white/25" aria-hidden="true">
                ·
              </span>
              <span>Pi {hud.piTempC}°C</span>
              <span className="text-white/25" aria-hidden="true">
                ·
              </span>
              <span>{hud.cornerStatus.replace(/_/g, ' ')}</span>
              <span className="text-white/25" aria-hidden="true">
                ·
              </span>
              <span className="text-emerald-300">Score {hud.score}</span>
            </div>
          )}

          {phase === 'field' && (
            <p className="mt-1 text-[11px] text-slate-300 truncate">{hud.statusNote}</p>
          )}
        </div>

        {/* Active Collision Halt Alert Strip */}
        {phase === 'field' && hud.roverState === 'OBSTACLE_HOLD' && (
          <div className="pointer-events-auto rounded-lg bg-[#2a1215]/95 border border-rose-500/70 px-3.5 py-2 text-white shadow-xl flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              <div className="text-xs leading-tight min-w-0">
                <div className="font-semibold text-rose-200">
                  {hud.collisionHalted ? 'Physical Collision · Rover Halted' : 'Proximity Stop · Rover Holding'}
                </div>
                <div className="text-[11px] text-rose-200/80 font-mono tabular-nums truncate">
                  {hud.collisionHalted ? 'Collision' : 'Sensor'}: {hud.lastCollisionLabel ?? 'solid obstacle'} · ToF {hud.tofDistanceMm} mm
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {controlMode === 'auto' && (
                <button
                  type="button"
                  onClick={() => handleSetObstaclePolicy('reroute')}
                  className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer whitespace-nowrap"
                >
                  Bypass (Reroute)
                </button>
              )}
              <button
                type="button"
                onClick={handleClearHazards}
                className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-white/15 hover:bg-white/25 text-white cursor-pointer whitespace-nowrap"
              >
                Clear Obstacle
              </button>
            </div>
          </div>
        )}

        {/* Live In-Game Event Console (shows 'Path Blocked' warnings immediately) */}
        <div className="pointer-events-auto w-[min(430px,100%)] rounded-lg bg-[#111917]/92 border border-white/12 text-white shadow-lg overflow-hidden">
          <div className="flex items-center justify-between gap-2 px-3 py-1.5 border-b border-white/10">
            <button
              type="button"
              onClick={() => setConsoleOpen((o) => !o)}
              className="flex items-center gap-1.5 text-[11px] font-mono text-slate-200 hover:text-white cursor-pointer"
            >
              <Terminal className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="font-semibold">Event Console</span>
              {hud.collisionCount > 0 && (
                <span className="font-mono tabular-nums text-[10px] font-semibold text-rose-300 bg-rose-950/90 border border-rose-500/50 px-1.5 py-0.2 rounded">
                  {hud.collisionCount} Blocked
                </span>
              )}
            </button>
            <div className="flex items-center gap-2 shrink-0">
              {onClearLog && consoleOpen && (
                <button
                  type="button"
                  onClick={onClearLog}
                  className="text-[10.5px] text-slate-400 hover:text-white cursor-pointer"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={() => setConsoleOpen((o) => !o)}
                aria-label={consoleOpen ? 'Collapse event console' : 'Expand event console'}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                {consoleOpen ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          {consoleOpen && (
            <div className="max-h-[108px] overflow-y-auto px-2.5 py-1.5 font-mono text-[10.5px] leading-snug space-y-1">
              {eventLog.length === 0 ? (
                <div className="text-slate-400">No events logged yet.</div>
              ) : (
                eventLog.slice(0, 10).map((line, idx) => {
                  const isPathBlocked =
                    line.includes('Path Blocked') || line.includes('[WARNING]');
                  const isPlanner = line.includes('[Planner]');
                  return (
                    <div
                      key={idx}
                      className={
                        isPathBlocked
                          ? 'text-rose-200 bg-rose-950/65 border-l-2 border-rose-500 pl-1.5 py-0.5 rounded-r'
                          : isPlanner
                          ? 'text-amber-200'
                          : 'text-slate-300'
                      }
                    >
                      {line}
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>

      {/* Unified inspector: camera sensors, field configuration, collision diagnostics, specifications, and analytics */}
      <RoverRightPanel
        open={rightPanelOpen}
        activeTab={rightPanelTab}
        onChangeTab={setRightPanelTab}
        onClose={() => setRightPanelOpen(false)}
        phase={phase}
        hud={hud}
        gantryCamCanvasRef={gantryCamCanvasRef}
        maixCamCanvasRef={maixCamCanvasRef}
        camOptions={camOptions}
        onChangeCamOptions={setCamOptions}
        liveDetections={liveDetections}
        fieldType={fieldType}
        onSelectFieldType={handleSelectFieldType}
        onSetObstaclePolicy={handleSetObstaclePolicy}
        onSetPathPattern={handleSetPathPattern}
        onDropHazard={handleDropHazard}
        onClearHazards={handleClearHazards}
        selectedPartId={selectedPartId}
        onSelectPart={(pid) => setSelectedPartId(pid)}
        installedSet={installedSet}
        onInstallPart={installPart}
        onFocusPartIn3D={handleFocusPartIn3D}
        servoTestActive={servoTestActive}
        onToggleServoTest={() => setServoTestActive((v) => !v)}
        analytics={analytics}
        allFieldStats={allFieldStats}
        sensorHistory={sensorHistory}
        expanded={panelExpanded}
        onToggleExpanded={() => setPanelExpanded((v) => !v)}
      />

      {/* Mission Complete Summary Overlay (only when DONE) */}
      {phase === 'field' && hud.roverState === 'DONE' && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/45 p-4">
          <div className="w-full max-w-md rounded-xl bg-[#111917]/95 border border-emerald-400/30 p-6 text-white shadow-2xl space-y-4">
            <div>
              <h2 className="text-xl font-semibold tracking-tight text-emerald-300">
                Field Mission Complete
              </h2>
              <p className="text-xs text-slate-300 mt-1">
                Your custom-assembled agricultural rover finished all {hud.totalRows} rows in the{' '}
                {CROP_FIELD_BY_ID[fieldType].name}.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs font-mono tabular-nums bg-white/5 rounded-lg p-3.5 border border-white/10">
              <div>
                <div className="text-slate-400">Weeds Eliminated</div>
                <div className="text-base font-semibold text-white mt-0.5">
                  {hud.weedsEliminated} / {hud.totalWeeds}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Crops Protected</div>
                <div className="text-base font-semibold text-emerald-300 mt-0.5">
                  {hud.cropsSafe} / {hud.totalCrops}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Distance Driven</div>
                <div className="text-base font-semibold text-white mt-0.5">
                  {hud.distanceTravelledM.toFixed(1)} m
                </div>
              </div>
              <div>
                <div className="text-slate-400">Mission Score</div>
                <div className="text-base font-semibold text-amber-300 mt-0.5">{hud.score} pts</div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={enterWorkshopMode}
                className="px-4 py-2 rounded-lg text-xs font-medium bg-white/10 hover:bg-white/15 text-white cursor-pointer transition-colors whitespace-nowrap"
              >
                Back to Workshop
              </button>
              <button
                type="button"
                onClick={() => engineRef.current.startOrPause()}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer transition-colors whitespace-nowrap"
              >
                Run New Field
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Unified Collapsible Bottom Control Dock (Zero Viewport Occlusion) */}
      <div
        className={`absolute left-1/2 -translate-x-1/2 z-20 w-[min(980px,95vw)] transition-transform duration-200 ease-out ${
          dockCollapsed ? 'bottom-0 translate-y-[calc(100%-34px)]' : 'bottom-4 translate-y-0'
        }`}
      >
        {/* Collapse / Expand Tab */}
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => setDockCollapsed((c) => !c)}
            className="flex items-center gap-1.5 rounded-t-lg bg-[#111917]/92 border border-b-0 border-white/15 px-3.5 py-1 text-[11px] font-medium text-slate-200 hover:text-white cursor-pointer"
          >
            {dockCollapsed ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                <span>Show Controls (H)</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                <span>Hide Controls (H)</span>
              </>
            )}
          </button>
        </div>

        {/* Main Dock Body (solid dark rgba, zero backdrop-filter over WebGL) */}
        <div className="rounded-xl bg-[#111917]/94 border border-white/14 p-3 text-white shadow-2xl space-y-2.5">
          {phase === 'workshop' ? (
            <>
              {/* Row 1: 10-Part Interactive Assembly Strip */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {ROVER_PARTS.map((part) => {
                  const isDone = installedSet.has(part.id);
                  const isReady = canInstallPart(part.id, installedSet);
                  const isSelected = selectedPartId === part.id;
                  return (
                    <button
                      key={part.id}
                      type="button"
                      onClick={() => {
                        setSelectedPartId(part.id);
                        setRightPanelOpen(true);
                        setRightPanelTab('specs');
                        installPart(part.id);
                      }}
                      onMouseEnter={() => setSelectedPartId(part.id)}
                      title={`${part.step}. ${part.name} — ${part.description}`}
                      className={`shrink-0 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 border cursor-pointer whitespace-nowrap ${
                        isDone
                          ? 'bg-emerald-950/80 border-emerald-500/40 text-emerald-200 hover:bg-emerald-900/80'
                          : isReady
                          ? 'bg-amber-500/20 border-amber-400/70 text-amber-200 hover:bg-amber-500/30'
                          : isSelected
                          ? 'bg-white/10 border-white/25 text-slate-300'
                          : 'bg-white/5 border-white/10 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {isDone ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      ) : (
                        <span className="font-mono tabular-nums text-[11px] opacity-80">
                          {part.step}.
                        </span>
                      )}
                      <span>{part.shortName}</span>
                    </button>
                  );
                })}
              </div>

              {/* Row 2: Workshop Actions, Exploded View Slider, Attachment Selector & Deploy CTA */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-white/10">
                <div className="flex flex-wrap items-center gap-2">
                  {nextPart && (
                    <button
                      type="button"
                      onClick={handleAssembleNext}
                      className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Wrench className="w-3.5 h-3.5" />
                      <span>Mount {nextPart.shortName}</span>
                    </button>
                  )}

                  {installedSet.size < ROVER_PARTS.length && (
                    <button
                      type="button"
                      onClick={handleQuickAssemble}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white/10 hover:bg-white/15 text-slate-100 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-emerald-300" />
                      <span>Quick Assemble All</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleResetBuild}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white/8 hover:bg-white/15 text-slate-200 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    title="Disassemble rover back to bare top deck"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setServoTestActive((prev) => !prev)}
                    disabled={!installedSet.has('estop_tool')}
                    title={
                      installedSet.has('estop_tool')
                        ? 'Test servo spur gear rotating butane tank & flame nozzle left/right'
                        : 'Mount Step 9 (Butane Flame Turret) first to test servo aim'
                    }
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap ${
                      servoTestActive
                        ? 'bg-orange-500 text-slate-950 font-semibold'
                        : 'bg-white/10 hover:bg-white/15 text-slate-200'
                    }`}
                  >
                    <Compass className="w-3.5 h-3.5" />
                    <span>{servoTestActive ? 'Stop Servo Sweep' : 'Test Servo Aim'}</span>
                  </button>

                  {/* Exploded View Slider */}
                  <label className="flex items-center gap-2 px-2.5 py-1 rounded-lg bg-white/6 text-xs text-slate-300">
                    <Layers className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                    <span className="whitespace-nowrap">Explode</span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={explodeFactor}
                      onChange={(e) => setExplodeFactor(Number(e.target.value))}
                      className="w-20 accent-emerald-400 cursor-pointer"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Attachment Tool Selector */}
                  <div className="flex items-center bg-white/8 rounded-lg p-0.5 text-xs">
                    {(
                      [
                        { id: 'flame', label: 'Flame', Icon: Flame },
                        { id: 'grinder', label: 'Grinder', Icon: Wrench },
                        { id: 'laser', label: 'Laser', Icon: Zap },
                      ] as const
                    ).map(({ id, label, Icon }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setSelectedTool(id)}
                        className={`px-2.5 py-1 rounded-md font-medium flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                          selectedTool === id
                            ? 'bg-emerald-600 text-white'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        <Icon className="w-3 h-3" />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (rightPanelOpen && rightPanelTab === 'analytics') {
                        setRightPanelOpen(false);
                      } else {
                        setRightPanelOpen(true);
                        setRightPanelTab('analytics');
                      }
                    }}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                      rightPanelOpen && rightPanelTab === 'analytics'
                        ? 'bg-emerald-600/30 border border-emerald-400/50 text-emerald-200'
                        : 'bg-white/10 hover:bg-white/15 text-slate-200'
                    }`}
                    title="Open Recharts Sensor & 8-Field Weed Density Dashboard"
                  >
                    <BarChart3 className="w-3.5 h-3.5" />
                    <span>Charts</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setRightPanelOpen((o) => !o)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                      rightPanelOpen && rightPanelTab !== 'analytics'
                        ? 'bg-emerald-600/30 border border-emerald-400/50 text-emerald-200'
                        : 'bg-white/10 hover:bg-white/15 text-slate-200'
                    }`}
                    title="Toggle the rover inspector and field configuration panel (I)"
                  >
                    <PanelRight className="w-3.5 h-3.5" />
                    <span>Inspector</span>
                  </button>

                  <button
                    type="button"
                    onClick={toggleMute}
                    aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                    className="p-1.5 rounded-lg bg-white/8 hover:bg-white/15 text-slate-200 cursor-pointer"
                  >
                    {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                  </button>

                  <button
                    type="button"
                    onClick={enterFieldMode}
                    disabled={!canDeploy}
                    title={
                      canDeploy
                        ? 'Deploy your assembled rover into the 3D agricultural field'
                        : 'Assemble Deck, Arch, Motors, Wheels, Power, ESP32 & Pi 4 first'
                    }
                    className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-700 disabled:text-slate-400 text-white flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Deploy to Field</span>
                  </button>
                </div>
              </div>
            </>
          ) : (
            <>
              {/* Field Mode Dock */}
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  {/* Auto / Manual Segmented Toggle */}
                  <div className="flex items-center bg-white/8 rounded-lg p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => handleModeSwitch('auto')}
                      className={`px-2.5 py-1 rounded-md font-medium cursor-pointer whitespace-nowrap ${
                        controlMode === 'auto'
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      Auto Mission
                    </button>
                    <button
                      type="button"
                      onClick={() => handleModeSwitch('assisted')}
                      className={`px-2.5 py-1 rounded-md font-medium cursor-pointer whitespace-nowrap ${
                        controlMode === 'assisted'
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-300 hover:text-white'
                      }`}
                      title="Manual steering with earlier simulated obstacle stopping and route guidance."
                    >
                      Assisted
                    </button>
                    <button
                      type="button"
                      onClick={() => handleModeSwitch('manual')}
                      className={`px-2.5 py-1 rounded-md font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                        controlMode === 'manual'
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      <Gamepad2 className="w-3.5 h-3.5" />
                      <span>Manual</span>
                    </button>
                  </div>

                  {controlMode === 'auto' ? (
                    <button
                      type="button"
                      onClick={() => {
                        if (hud.roverState === 'ESTOP') {
                          engineRef.current.recoverFromEstop();
                        } else {
                          engineRef.current.startOrPause();
                        }
                      }}
                      className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      {hud.roverState === 'ESTOP' ? (
                        <>
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Recover Latch</span>
                        </>
                      ) : engineRef.current.running ? (
                        <>
                          <Pause className="w-3.5 h-3.5" />
                          <span>Pause</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5" />
                          <span>{hud.roverState === 'DONE' ? 'Replay Field' : 'Start Mission'}</span>
                        </>
                      )}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onPointerDown={() => setManualKey('fire', true)}
                      onPointerUp={() => setManualKey('fire', false)}
                      onPointerLeave={() => setManualKey('fire', false)}
                      className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-orange-600 hover:bg-orange-500 text-white flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Flame className="w-3.5 h-3.5" />
                      <span>Fire {selectedTool === 'flame' ? 'Torch' : selectedTool === 'grinder' ? 'Grinder' : 'Laser'} (F)</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      handleDropHazard(hud.activeObstacleCount % 2 === 0 ? 'rock' : 'crate')
                    }
                    className="px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer bg-white/10 hover:bg-white/15 text-slate-100 whitespace-nowrap"
                    title="Drop a field rock or harvest crate ahead to watch live path replanning"
                  >
                    <Box className="w-3.5 h-3.5 text-amber-300" />
                    <span>+ Obstacle</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      handleSetObstaclePolicy(
                        hud.obstaclePolicy === 'reroute' ? 'hold' : 'reroute'
                      )
                    }
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                      hud.obstaclePolicy === 'reroute'
                        ? 'bg-amber-500/25 border border-amber-400/60 text-amber-200'
                        : 'bg-rose-500/25 border border-rose-400/60 text-rose-200'
                    }`}
                    title="Switch between Collision Halt (stops & logs Path Blocked) and Dynamic Auto Reroute"
                  >
                    <GitBranch className="w-3.5 h-3.5" />
                    <span>{hud.obstaclePolicy === 'reroute' ? 'Auto Reroute' : 'Collision Halt'}</span>
                  </button>

                  {/* Curated field scenarios for learning and repeatable experiments */}
                  <label className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/8 text-xs text-slate-200">
                    <Compass className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span className="text-slate-400">Scenario</span>
                    <select
                      aria-label="Select field scenario"
                      value={scenarioId}
                      onChange={(e) => handleSelectScenario(e.target.value)}
                      className="max-w-[132px] bg-transparent text-xs font-medium text-white outline-none cursor-pointer"
                    >
                      {FIELD_SCENARIOS.map((scenario) => (
                        <option key={scenario.id} value={scenario.id} className="bg-slate-900 text-white">
                          {scenario.label}
                        </option>
                      ))}
                      <option value="custom" disabled className="bg-slate-900 text-slate-400">Custom field</option>
                    </select>
                  </label>

                  {/* 8-Crop Field Selector Dropdown */}
                  <label className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/8 text-xs text-slate-200">
                    <Sprout className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <select
                      aria-label="Select crop field type"
                      value={fieldType}
                      onChange={(e) => handleSelectFieldType(e.target.value as CropFieldId)}
                      className="bg-transparent text-xs font-medium text-white outline-none cursor-pointer"
                    >
                      {CROP_FIELDS.map((cf) => (
                        <option key={cf.id} value={cf.id} className="bg-slate-900 text-white">
                          {cf.index}. {cf.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <button
                    type="button"
                    onClick={() => engineRef.current.resetField(Math.floor(Math.random() * 9000) + 1)}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white/8 hover:bg-white/15 text-slate-200 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>New Field</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Camera Presets */}
                  <div className="flex items-center bg-white/8 rounded-lg p-0.5 text-xs">
                    <Camera className="w-3.5 h-3.5 text-slate-400 mx-1.5 shrink-0" />
                    {(
                      [
                        { id: 'chase', label: 'Chase' },
                        { id: 'mast', label: 'Cam POV' },
                        { id: 'bev', label: 'Top BEV' },
                        { id: 'orbit', label: 'Orbit' },
                      ] as const
                    ).map((cam) => (
                      <button
                        key={cam.id}
                        type="button"
                        onClick={() => setCameraPreset(cam.id)}
                        className={`px-2 py-1 rounded-md font-medium cursor-pointer whitespace-nowrap ${
                          cameraPreset === cam.id
                            ? 'bg-white text-slate-950'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {cam.label}
                      </button>
                    ))}
                  </div>

                  {/* Tool Switcher in Field */}
                  <div className="flex items-center bg-white/8 rounded-lg p-0.5 text-xs">
                    {(['flame', 'grinder', 'laser'] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setSelectedTool(t)}
                        className={`px-2 py-1 rounded-md font-medium capitalize cursor-pointer whitespace-nowrap ${
                          selectedTool === t
                            ? 'bg-orange-600 text-white'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (rightPanelOpen && rightPanelTab === 'analytics') {
                        setRightPanelOpen(false);
                      } else {
                        setRightPanelOpen(true);
                        setRightPanelTab('analytics');
                      }
                    }}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                      rightPanelOpen && rightPanelTab === 'analytics'
                        ? 'bg-emerald-600/30 border border-emerald-400/50 text-emerald-200'
                        : 'bg-white/10 hover:bg-white/15 text-slate-200'
                    }`}
                    title="Open Recharts Sensor & 8-Field Weed Density Dashboard"
                  >
                    <BarChart3 className="w-3.5 h-3.5" />
                    <span>Charts</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (rightPanelOpen && rightPanelTab === 'camera') {
                        setRightPanelOpen(false);
                      } else {
                        setRightPanelOpen(true);
                        setRightPanelTab('camera');
                      }
                    }}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                      rightPanelOpen && rightPanelTab === 'camera'
                        ? 'bg-emerald-600/30 border border-emerald-400/50 text-emerald-200'
                        : 'bg-white/10 hover:bg-white/15 text-slate-200'
                    }`}
                    title="Toggle Dual Live Camera panel (I)"
                  >
                    <PanelRight className="w-3.5 h-3.5" />
                    <span>Dual Cam</span>
                  </button>

                  <button
                    type="button"
                    onClick={toggleMute}
                    aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                    className="p-1.5 rounded-lg bg-white/8 hover:bg-white/15 text-slate-200 cursor-pointer"
                  >
                    {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                  </button>

                  <button
                    type="button"
                    onClick={enterWorkshopMode}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white/10 hover:bg-white/18 text-white flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Wrench className="w-3.5 h-3.5" />
                    <span>Workshop</span>
                  </button>
                </div>
              </div>

              {/* Compact On-Screen Touch/Mouse Drive Pad (only when Manual Drive active) */}
              {controlMode !== 'auto' && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10 text-xs">
                  <div className="flex items-center gap-1.5">
                    {(
                      [
                        { k: 'forward', label: 'Forward (W)' },
                        { k: 'backward', label: 'Reverse (S)' },
                        { k: 'left', label: 'Left (A)' },
                        { k: 'right', label: 'Right (D)' },
                      ] as const
                    ).map(({ k, label }) => (
                      <button
                        key={k}
                        type="button"
                        onPointerDown={() => setManualKey(k, true)}
                        onPointerUp={() => setManualKey(k, false)}
                        onPointerLeave={() => setManualKey(k, false)}
                        className="px-2.5 py-1.5 rounded-md bg-white/10 active:bg-emerald-600 text-slate-100 font-medium cursor-pointer whitespace-nowrap"
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <span className="text-[11px] text-slate-400">
                    Straddle tomato stems under the arch · Aim nozzle at weeds · Space for E-Stop
                  </span>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
