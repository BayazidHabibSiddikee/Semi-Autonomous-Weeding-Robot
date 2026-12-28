import { ModelObservationReplay } from './ModelObservationReplay';
import { ModelVisionBench } from './ModelVisionBench';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createStudioEnvironment } from '../rendering/studioEnvironment';
import {
  Activity,
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BatteryCharging,
  Box,
  ChevronDown,
  CircuitBoard,
  Compass,
  Copy,
  Cpu,
  CreditCard,
  Download,
  Eye,
  EyeOff,
  FileCode2,
  FileSpreadsheet,
  FolderOpen,
  Gamepad2,
  GitBranch,
  Grid3x3,
  Hammer,
  Layers,
  Maximize2,
  Move3d,
  Play,
  Plus,
  Printer,
  Redo2,
  Rocket,
  Radio,
  RotateCcw,
  RotateCw,
  Save,
  ShieldCheck,
  Sliders,
  Sparkles,
  Square,
  Trash2,
  Undo2,
  Wrench,
  Workflow,
  Zap,
} from 'lucide-react';
import { ElectricalRoverStudioPanel } from './ElectricalRoverStudioPanel';
import { ElectronicsCircuitMechaCadPanel } from './ElectronicsCircuitMechaCadPanel';
import { HardwareCheckoutPanel } from './HardwareCheckoutPanel';
import { RobotLogicStudioPanel } from './RobotLogicStudioPanel';
import { RosBridgeConnectorPanel } from './RosBridgeConnectorPanel';
import { RoverElectronicsBenchPanel } from './RoverElectronicsBenchPanel';
import { SnapGridBotBuilder } from './SnapGridBotBuilder';
import { buildCadBotRig, CadRigHandle } from '../game/cadBotBuilder';
import {
  ELECTRICAL_PRESETS,
  ElectricalBusVoltage,
  ElectricalPresetId,
  buildElectricalRoverPreset,
} from '../game/electricalStudioEngine';
import {
  BOT_ARCHETYPE_LIST,
  BOT_ARCHETYPES,
  BotArchetypeId,
  CAD_ACCENT_SWATCHES,
  CAD_BATTERY_PACKS,
  CAD_BLUEPRINTS_STORAGE_KEY,
  CAD_FINISH_PALETTE,
  CAD_WHEEL_KITS,
  CadBotBlueprint,
  CadCameraPreset,
  CadEnvironmentMode,
  CadPayloadOptionId,
  CadRenderMode,
  blueprintToWeedingHwConfig,
  computeCadEngineeringSpecs,
  createDefaultBlueprintForArchetype,
  normalizeBlueprintRosFields,
} from '../game/cadBotCatalog';
import {
  CadExportFormat,
  CadExportScope,
  CadExportStats,
  ExportableRigHandle,
  exportCadRigToStep,
  exportCadRigToStl,
  exportCadRigToUrdf,
  makeExportFilename,
  triggerBlobDownload,
} from '../game/cadExporter';
import { FleetDigitalTwinSimulator } from '../game/fleetNetworkSimulator';
import { buildRosModularRig, RosModularRigHandle } from '../game/rosModularRigBuilder';
import {
  PlacedRobotModule,
  ROS_LOCOMOTION_META,
  ROS_MODULE_CATALOG,
  ROS_MODULE_LIST,
  ROS_SANDBOX_TERRAINS,
  RosAxis,
  RosJointType,
  RosLocomotionType,
  RosModuleCategory,
  RosModuleId,
  RosSandboxState,
  RosSandboxTerrainId,
  buildPresetModulesForKind,
  computeRosRigidBodyPhysics,
  createInitialRosSandboxState,
  stepRosSandboxPhysics,
} from '../game/rosPhysicsEngine';
import { canInstallPart, getNextInstallablePart, PART_BY_ID, ROVER_PARTS } from '../game/roverPartsCatalog';
import { createProceduralTexturePack } from '../game/textures';
import { CUSTOM_ROVER_HW_STORAGE_KEY, CustomRoverHardwareConfig, PartId } from '../game/types';

interface Props {
  onLogEvent?: (msg: string) => void;
  sharedFleetSimulator?: FleetDigitalTwinSimulator;
  onRobotDeployed?: (deviceId: string) => void;
  fullStudio?: boolean;
  onOpenFullStudio?: () => void;
  onDeployCustomToFarm?: () => void;
}

type InspectorTab =
  | 'archetypes'
  | 'rearrange'
  | 'electrical'
  | 'electronics'
  | 'physics'
  | 'tree'
  | 'bom'
  | 'checkout'
  | 'ros-bridge';
type StudioLeftTab = 'parts' | 'kits' | 'materials';
const ACTIVE_BP_STORAGE_KEY = 'agrirover_cad_active_bp_id_v1';

const ALL_WEEDING_PART_IDS: PartId[] = ROVER_PARTS.map((p) => p.id);

const ROS_PRESET_CARDS: Array<{
  id:
    | 'weeding_4wd'
    | 'scout_ackermann'
    | 'omni_mecanum'
    | 'quadruped_agri'
    | 'tracked_hauler'
    | 'cargo_6wd'
    | 'marine_usv';
  name: string;
  badge: string;
  archetype: BotArchetypeId;
  desc: string;
}> = [
  {
    id: 'weeding_4wd',
    name: '4WD Diff Straddler',
    badge: 'diff_drive',
    archetype: 'weeding_rover',
    desc: 'Modular 4WD arch chassis + stereo vision + 2-DOF laser turret',
  },
  {
    id: 'scout_ackermann',
    name: 'Ackermann Scout Car',
    badge: 'ackermann',
    archetype: 'surveillance_scout',
    desc: 'Front-steered fast crop runner + telescoping prismatic LiDAR mast',
  },
  {
    id: 'omni_mecanum',
    name: 'Omni Mecanum + Arm',
    badge: 'holonomic',
    archetype: 'weeding_rover',
    desc: '3-DOF planar strafe mecanum rollers + 2-link manipulator boom',
  },
  {
    id: 'quadruped_agri',
    name: 'Quadruped Spot Walker',
    badge: 'trot_gait',
    archetype: 'pest_guard',
    desc: '4× 2-DOF articulated hip/knee legs stepping over ridges + dorsal arm',
  },
  {
    id: 'tracked_hauler',
    name: 'Tracked Mud Crawler',
    badge: 'caterpillar',
    archetype: 'pest_guard',
    desc: 'Twin tank-tread bogie pods with mmWave radar & front clearing scoop',
  },
  {
    id: 'cargo_6wd',
    name: '6WD Rocker-Bogie',
    badge: '6x6_bogie',
    archetype: 'cargo_carrier',
    desc: 'Six high-torque 110mm mud hubs + 50kg load-cell cargo hopper',
  },
  {
    id: 'marine_usv',
    name: 'Catamaran Feeder USV',
    badge: 'thruster_usv',
    archetype: 'water_feeder',
    desc: 'Twin HDPE pontoons + shrouded vector thrusters + solar canopy',
  },
];

function loadInitialBlueprintAndLibrary(): {
  active: CadBotBlueprint;
  library: CadBotBlueprint[];
} {
  let library: CadBotBlueprint[] = [];
  try {
    const rawLib = window.localStorage.getItem(CAD_BLUEPRINTS_STORAGE_KEY);
    if (rawLib) {
      const parsed = JSON.parse(rawLib);
      if (Array.isArray(parsed)) {
        library = parsed
          .filter(
            (item): item is CadBotBlueprint =>
              Boolean(
                item &&
                  typeof item.id === 'string' &&
                  item.archetype &&
                  BOT_ARCHETYPES[item.archetype as BotArchetypeId]
              )
          )
          .map(normalizeBlueprintRosFields);
      }
    }
  } catch {
    library = [];
  }

  let weedingOverride: Partial<CustomRoverHardwareConfig> | null = null;
  try {
    const rawHw = window.localStorage.getItem(CUSTOM_ROVER_HW_STORAGE_KEY);
    if (rawHw) weedingOverride = JSON.parse(rawHw) as Partial<CustomRoverHardwareConfig>;
  } catch {
    weedingOverride = null;
  }

  if (library.length === 0) {
    const baseWeeder = createDefaultBlueprintForArchetype('weeding_rover', 'Straddle Weeder Mk1');
    if (weedingOverride) {
      if (weedingOverride.chassisFinish) baseWeeder.chassisFinish = weedingOverride.chassisFinish;
      if (weedingOverride.wheelKit) baseWeeder.wheelKit = weedingOverride.wheelKit;
      if (weedingOverride.batteryPack) baseWeeder.batteryPack = weedingOverride.batteryPack;
      if (weedingOverride.toolModule) baseWeeder.payloadModule = weedingOverride.toolModule;
      if (typeof weedingOverride.archClearanceMm === 'number') {
        baseWeeder.clearanceMm = weedingOverride.archClearanceMm;
      }
      if (typeof weedingOverride.gantryReachMm === 'number') {
        baseWeeder.mastHeightMm = weedingOverride.gantryReachMm;
      }
      if (typeof weedingOverride.trackWidthMm === 'number') {
        baseWeeder.widthMm = weedingOverride.trackWidthMm;
      }
      if (Array.isArray(weedingOverride.enabledParts) && weedingOverride.enabledParts.length > 0) {
        baseWeeder.enabledWeedingParts = weedingOverride.enabledParts;
      }
    }
    const omniPreset = buildPresetModulesForKind('omni_mecanum');
    const omniBot: CadBotBlueprint = {
      ...createDefaultBlueprintForArchetype('weeding_rover', 'Omni Holonomic + Arm Bot'),
      id: 'bp-ros-omni-default',
      rosLocomotion: omniPreset.locomotion,
      rosModules: omniPreset.modules,
      customAssemblyActive: true,
    };
    const quadPreset = buildPresetModulesForKind('quadruped_agri');
    const quadBot: CadBotBlueprint = {
      ...createDefaultBlueprintForArchetype('pest_guard', 'Quadruped Spot Walker R1'),
      id: 'bp-ros-quad-default',
      rosLocomotion: quadPreset.locomotion,
      rosModules: quadPreset.modules,
      customAssemblyActive: true,
    };
    library = [baseWeeder, omniBot, quadBot];
  }

  let active = library[0];
  try {
    const savedActiveId = window.localStorage.getItem(ACTIVE_BP_STORAGE_KEY);
    if (savedActiveId) {
      const found = library.find((b) => b.id === savedActiveId);
      if (found) active = normalizeBlueprintRosFields(found);
    }
  } catch {
    // ignore
  }
  return { active, library };
}

function buildMachineShopRoom(
  cuttingMatTex: THREE.CanvasTexture,
  plywoodTex: THREE.CanvasTexture
): {
  group: THREE.Group;
  dispose: () => void;
} {
  const group = new THREE.Group();
  group.name = 'EngineeringMachineShop';

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const trackG = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackM = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  const matFloorConcrete = trackM(
    new THREE.MeshStandardMaterial({ color: 0x262c30, roughness: 0.9, metalness: 0.06 })
  );
  const matShopWall = trackM(
    new THREE.MeshStandardMaterial({ color: 0x333b40, roughness: 0.85, metalness: 0.08 })
  );
  const matPegboard = trackM(
    new THREE.MeshStandardMaterial({ color: 0x20272b, roughness: 0.65, metalness: 0.42 })
  );
  const matButcherBlock = trackM(
    new THREE.MeshStandardMaterial({
      map: plywoodTex,
      color: 0xb88b5a,
      roughness: 0.56,
      metalness: 0.04,
    })
  );
  const matSteelFrame = trackM(
    new THREE.MeshStandardMaterial({ color: 0x1b2126, roughness: 0.42, metalness: 0.72 })
  );
  const matChromeTool = trackM(
    new THREE.MeshStandardMaterial({ color: 0xd8e1eb, roughness: 0.2, metalness: 0.92 })
  );
  const matRedTool = trackM(
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.42, metalness: 0.14 })
  );
  const matCuttingMat = trackM(
    new THREE.MeshStandardMaterial({
      map: cuttingMatTex,
      roughness: 0.72,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );

  const shopFloor = new THREE.Mesh(trackG(new THREE.PlaneGeometry(8, 8)), matFloorConcrete);
  shopFloor.rotation.x = -Math.PI / 2;
  shopFloor.position.y = -0.82;
  shopFloor.receiveShadow = true;
  group.add(shopFloor);

  const benchTop = new THREE.Mesh(trackG(new THREE.BoxGeometry(1.9, 0.048, 1.12)), matButcherBlock);
  benchTop.position.set(0, -0.025, 0);
  benchTop.receiveShadow = true;
  benchTop.castShadow = true;
  group.add(benchTop);

  const edgeTrim = new THREE.Mesh(trackG(new THREE.BoxGeometry(1.92, 0.016, 1.14)), matSteelFrame);
  edgeTrim.position.set(0, -0.042, 0);
  group.add(edgeTrim);

  const legGeo = trackG(new THREE.BoxGeometry(0.055, 0.78, 0.055));
  for (const lx of [-0.84, 0.84]) {
    for (const lz of [-0.46, 0.46]) {
      const leg = new THREE.Mesh(legGeo, matSteelFrame);
      leg.position.set(lx, -0.43, lz);
      leg.castShadow = true;
      group.add(leg);
    }
  }

  const cuttingMat = new THREE.Mesh(trackG(new THREE.PlaneGeometry(1.06, 0.72)), matCuttingMat);
  cuttingMat.rotation.x = -Math.PI / 2;
  cuttingMat.position.set(0, 0.001, 0);
  cuttingMat.receiveShadow = true;
  group.add(cuttingMat);

  const backWall = new THREE.Mesh(trackG(new THREE.BoxGeometry(5.6, 2.8, 0.08)), matShopWall);
  backWall.position.set(0, 0.45, -0.82);
  backWall.receiveShadow = true;
  group.add(backWall);

  const pegboard = new THREE.Mesh(trackG(new THREE.BoxGeometry(1.86, 0.66, 0.024)), matPegboard);
  pegboard.position.set(0, 0.35, -0.54);
  pegboard.receiveShadow = true;
  group.add(pegboard);

  for (let i = 0; i < 6; i++) {
    const wrenchLen = 0.085 + i * 0.015;
    const wGroup = new THREE.Group();
    wGroup.position.set(-0.62 + i * 0.068, 0.46 - i * 0.006, -0.522);
    wGroup.add(new THREE.Mesh(trackG(new THREE.BoxGeometry(0.012, wrenchLen, 0.005)), matChromeTool));
    group.add(wGroup);
  }

  for (let b = 0; b < 4; b++) {
    const bin = new THREE.Mesh(
      trackG(new THREE.BoxGeometry(0.095, 0.065, 0.11)),
      b % 2 === 0 ? matSteelFrame : matRedTool
    );
    bin.position.set(0.32 + b * 0.11, 0.145, -0.44);
    bin.castShadow = true;
    group.add(bin);
  }

  return {
    group,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}

function buildCadStudioFloorAndAxes(): {
  group: THREE.Group;
  dispose: () => void;
} {
  const group = new THREE.Group();
  group.name = 'CadStudioFloor';

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  const planeGeo = new THREE.PlaneGeometry(3.2, 3.2);
  geos.push(planeGeo);
  const planeMat = new THREE.MeshStandardMaterial({
    color: 0x0f1722,
    roughness: 0.92,
    metalness: 0.08,
  });
  mats.push(planeMat);
  const floor = new THREE.Mesh(planeGeo, planeMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.002;
  floor.receiveShadow = true;
  group.add(floor);

  const majorGrid = new THREE.GridHelper(1.6, 16, 0x38bdf8, 0x1e293b);
  majorGrid.position.y = 0.0005;
  (majorGrid.material as THREE.Material).transparent = true;
  (majorGrid.material as THREE.Material).opacity = 0.68;
  group.add(majorGrid);

  const minorGrid = new THREE.GridHelper(1.6, 80, 0x1e293b, 0x17202e);
  minorGrid.position.y = 0.0002;
  (minorGrid.material as THREE.Material).transparent = true;
  (minorGrid.material as THREE.Material).opacity = 0.45;
  group.add(minorGrid);

  const axes = new THREE.AxesHelper(0.16);
  axes.position.set(-0.44, 0.003, 0.38);
  group.add(axes);

  return {
    group,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      majorGrid.geometry.dispose();
      (majorGrid.material as THREE.Material).dispose();
      minorGrid.geometry.dispose();
      (minorGrid.material as THREE.Material).dispose();
      axes.geometry.dispose();
      (axes.material as THREE.Material).dispose();
    },
  };
}

export const RoverEngineeringShop: React.FC<Props> = ({
  onLogEvent,
  sharedFleetSimulator,
  onRobotDeployed,
  fullStudio = false,
  onOpenFullStudio,
  onDeployCustomToFarm,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const onLogRef = useRef(onLogEvent);
  onLogRef.current = onLogEvent;

  const initialState = useMemo(loadInitialBlueprintAndLibrary, []);

  const [studioMode, setStudioMode] = useState<'snapgrid' | 'logic' | 'circuits' | 'ros_cad'>(() =>
    fullStudio ? 'snapgrid' : 'ros_cad'
  );
  const [library, setLibrary] = useState<CadBotBlueprint[]>(initialState.library);
  const [blueprint, setBlueprint] = useState<CadBotBlueprint>(initialState.active);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>(() =>
    fullStudio ? 'rearrange' : 'archetypes'
  );
  const [studioLeftTab, setStudioLeftTab] = useState<StudioLeftTab>('parts');
  const [studioPartSearch, setStudioPartSearch] = useState<string>('');
  const undoStackRef = useRef<CadBotBlueprint[]>([]);
  const redoStackRef = useRef<CadBotBlueprint[]>([]);
  const lastCommittedBpRef = useRef<CadBotBlueprint>(initialState.active);
  const lastCommittedJsonRef = useRef<string>(JSON.stringify(initialState.active));
  const isHistoryJumpRef = useRef<boolean>(false);
  const [historyCounts, setHistoryCounts] = useState<{ undo: number; redo: number }>({
    undo: 0,
    redo: 0,
  });
  const [renderMode, setRenderMode] = useState<CadRenderMode>('edges');
  const [envMode, setEnvMode] = useState<CadEnvironmentMode>('cad_studio');
  const [showDimsAndCom, setShowDimsAndCom] = useState<boolean>(true);
  const [showTfFrames, setShowTfFrames] = useState<boolean>(true);
  const [orthoView, setOrthoView] = useState<boolean>(false);
  const [cameraPreset, setCameraPreset] = useState<CadCameraPreset>('iso');

  const [selectedFeatureId, setSelectedFeatureId] = useState<string>(
    BOT_ARCHETYPES[initialState.active.archetype].features[0].id
  );
  const [selectedRosInstanceId, setSelectedRosInstanceId] = useState<string>(
    initialState.active.rosModules?.[0]?.instanceId ?? 'deck_main'
  );
  const [hoveredFeatureId, setHoveredFeatureId] = useState<string | null>(null);
  const [explodeFactor, setExplodeFactor] = useState<number>(0);
  const [spinDriveActive, setSpinDriveActive] = useState<boolean>(false);
  const [testPayloadActive, setTestPayloadActive] = useState<boolean>(false);
  const [sandboxActive, setSandboxActive] = useState<boolean>(false);
  const [sandboxTerrain, setSandboxTerrain] = useState<RosSandboxTerrainId>('flat_bench');
  const [cmdVel, setCmdVel] = useState<{ linearX: number; linearY: number; angularZ: number }>({
    linearX: 0,
    linearY: 0,
    angularZ: 0,
  });
  const [sandboxHudState, setSandboxHudState] = useState<RosSandboxState>(
    createInitialRosSandboxState
  );
  const [partCatalogFilter, setPartCatalogFilter] = useState<'All' | RosModuleCategory>('All');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [exportMenuOpen, setExportMenuOpen] = useState<boolean>(false);
  const [exportScope, setExportScope] = useState<CadExportScope>('full_assembly');
  const [lastExportMeta, setLastExportMeta] = useState<{
    format: CadExportFormat;
    filename: string;
    stats: CadExportStats;
  } | null>(null);
  const [busVoltage, setBusVoltage] = useState<ElectricalBusVoltage>(24);
  const [checkoutTrigger, setCheckoutTrigger] = useState<{
    nonce: number;
    includeHarnessKit: boolean;
    harnessEstimateUsd: number;
    openCheckoutDirectly: boolean;
  } | null>(null);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);

  const activeMeta = BOT_ARCHETYPES[blueprint.archetype];
  const isModularMode = Boolean(blueprint.customAssemblyActive);
  const rosModules = blueprint.rosModules ?? [];
  const rosLocomotion: RosLocomotionType = blueprint.rosLocomotion ?? 'differential_4wd';

  const cadSpecs = useMemo(() => computeCadEngineeringSpecs(blueprint), [blueprint]);
  const rosPhysics = useMemo(
    () =>
      computeRosRigidBodyPhysics(
        rosLocomotion,
        rosModules,
        blueprint.jointPositions ?? {}
      ),
    [rosLocomotion, rosModules, blueprint.jointPositions]
  );

  // Structural fingerprint of modular list (only rebuild 3D meshes when modules added/deleted/re-parented/swapped)
  const modularStructureSignature = useMemo(() => {
    return `${isModularMode}:${rosModules
      .map((m) => `${m.instanceId}:${m.moduleId}:${m.parentLink}:${m.jointType}:${m.enabled}`)
      .join('|')}`;
  }, [isModularMode, rosModules]);

  // Refs synced to WebGL render/physics loop
  const blueprintRef = useRef(blueprint);
  blueprintRef.current = blueprint;
  const rosPhysicsRef = useRef(rosPhysics);
  rosPhysicsRef.current = rosPhysics;
  const renderModeRef = useRef(renderMode);
  renderModeRef.current = renderMode;
  const envModeRef = useRef(envMode);
  envModeRef.current = envMode;
  const showDimsRef = useRef(showDimsAndCom);
  showDimsRef.current = showDimsAndCom;
  const showTfRef = useRef(showTfFrames);
  showTfRef.current = showTfFrames;
  const selectedFeatureRef = useRef(selectedFeatureId);
  selectedFeatureRef.current = selectedFeatureId;
  const selectedRosRef = useRef(selectedRosInstanceId);
  selectedRosRef.current = selectedRosInstanceId;
  const hoveredFeatureRef = useRef(hoveredFeatureId);
  hoveredFeatureRef.current = hoveredFeatureId;
  const explodeRef = useRef(explodeFactor);
  explodeRef.current = explodeFactor;
  const spinDriveRef = useRef(spinDriveActive);
  spinDriveRef.current = spinDriveActive;
  const testPayloadRef = useRef(testPayloadActive);
  testPayloadRef.current = testPayloadActive;
  const sandboxActiveRef = useRef(sandboxActive);
  sandboxActiveRef.current = sandboxActive;
  const sandboxTerrainRef = useRef(sandboxTerrain);
  sandboxTerrainRef.current = sandboxTerrain;
  const cmdVelRef = useRef(cmdVel);
  cmdVelRef.current = cmdVel;
  const sandboxPhysicsStateRef = useRef<RosSandboxState>(createInitialRosSandboxState());
  const keysDownRef = useRef<Set<string>>(new Set());
  const comRef = useRef(cadSpecs.comMm);
  comRef.current = cadSpecs.comMm;

  const sceneRef = useRef<THREE.Scene | null>(null);
  const rigRef = useRef<CadRigHandle | null>(null);
  const modularRigRef = useRef<RosModularRigHandle | null>(null);
  const texturesRef = useRef<ReturnType<typeof createProceduralTexturePack> | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const cadStudioFloorRef = useRef<THREE.Group | null>(null);
  const shopRoomRef = useRef<THREE.Group | null>(null);
  const diagGroupRef = useRef<{
    group: THREE.Group;
    bboxLine: THREE.LineSegments;
    comMarker: THREE.Group;
    supportHullLine: THREE.LineLoop;
    zmpMarker: THREE.Mesh;
  } | null>(null);

  const weedingAnimProgressRef = useRef<Partial<Record<PartId, number>>>(
    Object.fromEntries(ALL_WEEDING_PART_IDS.map((id) => [id, 1]))
  );

  const camTransitionRef = useRef<{
    active: boolean;
    camPos: THREE.Vector3;
    lookAt: THREE.Vector3;
  }>({
    active: false,
    camPos: new THREE.Vector3(0.56, 0.38, 0.56),
    lookAt: new THREE.Vector3(0, 0.13, 0),
  });

  // Update CAD bounding box, CoM crosshair, and Support Polygon footprint overlay
  const refreshDiagnosticsOverlay = useCallback(() => {
    const diag = diagGroupRef.current;
    if (!diag) return;
    diag.group.visible = showDimsRef.current;
    if (!showDimsRef.current) return;

    const activeObj = blueprintRef.current.customAssemblyActive ? modularRigRef.current : rigRef.current;
    if (activeObj) {
      const box = new THREE.Box3();
      activeObj.getBoundingBoxWorld(box);
      if (!box.isEmpty()) {
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);
        diag.bboxLine.position.copy(center);
        diag.bboxLine.scale.set(
          Math.max(0.05, size.x + 0.015),
          Math.max(0.05, size.y + 0.015),
          Math.max(0.05, size.z + 0.015)
        );
      }
    }

    const com = comRef.current;
    const sb = sandboxPhysicsStateRef.current;
    const offsetX = sandboxActiveRef.current ? sb.xM : 0;
    const offsetZ = sandboxActiveRef.current ? sb.zM : 0;
    diag.comMarker.position.set(offsetX + com.x * 0.001, com.y * 0.001, offsetZ + com.z * 0.001);

    // Update 2D support convex hull line on floor (ROS X/Y -> Three X / -Z)
    const hull = rosPhysicsRef.current.supportPolygonMm;
    if (hull.length >= 3) {
      diag.supportHullLine.visible = true;
      const pts = hull.map((p) => new THREE.Vector3(p.x * 0.001, 0.004, -p.y * 0.001));
      diag.supportHullLine.geometry.dispose();
      diag.supportHullLine.geometry = new THREE.BufferGeometry().setFromPoints(pts);
      const hullMat = diag.supportHullLine.material as THREE.LineBasicMaterial;
      hullMat.color.setHex(
        sandboxActiveRef.current && sb.tippedOver
          ? 0xf43f5e
          : rosPhysicsRef.current.isStaticallyStable
          ? 0x10b981
          : 0xf59e0b
      );
      if (sandboxActiveRef.current && modularRigRef.current) {
        diag.supportHullLine.position.set(sb.xM, 0, sb.zM);
        diag.supportHullLine.rotation.y = sb.yawRad;
      } else {
        diag.supportHullLine.position.set(0, 0, 0);
        diag.supportHullLine.rotation.y = 0;
      }
    } else {
      diag.supportHullLine.visible = false;
    }

    // ZMP ground projection indicator
    const zmp = sandboxActiveRef.current ? sb.zmpOffsetMm : rosPhysicsRef.current.comMm;
    diag.zmpMarker.visible = isModularMode;
    diag.zmpMarker.position.set(offsetX + zmp.x * 0.001, 0.006, offsetZ - zmp.y * 0.001);
    (diag.zmpMarker.material as THREE.MeshBasicMaterial).color.setHex(
      (sandboxActiveRef.current ? sb.zmpMarginMm : rosPhysicsRef.current.staticMarginMm) < 5
        ? 0xf43f5e
        : 0x38bdf8
    );
  }, [isModularMode]);

  // Swap 3D rig whenever archetype, modular mode, or modular structure changes
  useEffect(() => {
    const scene = sceneRef.current;
    const textures = texturesRef.current;
    if (!scene || !textures) return;

    if (rigRef.current) {
      scene.remove(rigRef.current.root);
      rigRef.current.dispose();
      rigRef.current = null;
    }
    if (modularRigRef.current) {
      scene.remove(modularRigRef.current.root);
      modularRigRef.current.dispose();
      modularRigRef.current = null;
    }

    if (blueprintRef.current.customAssemblyActive) {
      const mRig = buildRosModularRig(blueprintRef.current);
      mRig.applyBlueprint(blueprintRef.current);
      mRig.setRenderMode(renderModeRef.current);
      mRig.setShowTfAxes(showTfRef.current);
      scene.add(mRig.root);
      modularRigRef.current = mRig;
    } else {
      const nextRig = buildCadBotRig(blueprintRef.current.archetype, textures);
      nextRig.applyBlueprint(blueprintRef.current);
      nextRig.setRenderMode(renderModeRef.current);
      nextRig.setVisibilityState(
        new Set(blueprintRef.current.hiddenFeatureIds),
        new Set(blueprintRef.current.enabledWeedingParts)
      );
      scene.add(nextRig.root);
      rigRef.current = nextRig;
    }
    refreshDiagnosticsOverlay();
  }, [blueprint.archetype, modularStructureSignature, refreshDiagnosticsOverlay]);

  // Auto-frame camera when switching archetype or toggling preset
  useEffect(() => {
    const dist =
      blueprint.archetype === 'cargo_carrier' || blueprint.archetype === 'water_feeder'
        ? 0.72
        : 0.56;
    camTransitionRef.current.camPos.set(dist * 0.84, dist * 0.6, dist * 0.84);
    camTransitionRef.current.lookAt.set(0, 0.13, 0);
    camTransitionRef.current.active = true;
    setCameraPreset('iso');
  }, [blueprint.archetype]);

  // Sync live parameter / pose updates onto active rig without rebuilding WebGL scene
  useEffect(() => {
    if (blueprint.customAssemblyActive && modularRigRef.current) {
      modularRigRef.current.applyBlueprint(blueprint);
    } else if (rigRef.current && rigRef.current.archetype === blueprint.archetype) {
      rigRef.current.applyBlueprint(blueprint);
      rigRef.current.setVisibilityState(
        new Set(blueprint.hiddenFeatureIds),
        new Set(blueprint.enabledWeedingParts)
      );
    }
    refreshDiagnosticsOverlay();
  }, [blueprint, refreshDiagnosticsOverlay]);

  // Sync CAD display mode & TF Frames toggle
  useEffect(() => {
    if (modularRigRef.current) modularRigRef.current.setRenderMode(renderMode);
    if (rigRef.current) rigRef.current.setRenderMode(renderMode);
  }, [renderMode]);

  useEffect(() => {
    if (modularRigRef.current) modularRigRef.current.setShowTfAxes(showTfFrames);
  }, [showTfFrames]);

  // Sync CAD Studio vs Machine Shop environment
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    const isCad = envMode === 'cad_studio';
    if (cadStudioFloorRef.current) cadStudioFloorRef.current.visible = isCad;
    if (shopRoomRef.current) shopRoomRef.current.visible = !isCad;
    scene.background = new THREE.Color(isCad ? 0x111822 : 0x18201d);
    scene.fog = new THREE.FogExp2(isCad ? 0x111822 : 0x18201d, isCad ? 0.12 : 0.22);
  }, [envMode]);

  // Sync Ortho-style narrow FOV toggle
  useEffect(() => {
    const cam = cameraRef.current;
    if (!cam) return;
    const nextFov = orthoView ? 22 : 40;
    if (cam.fov !== nextFov) {
      const target = controlsRef.current?.target ?? new THREE.Vector3(0, 0.12, 0);
      const dist = cam.position.distanceTo(target);
      const factor = orthoView ? 1.75 : 1 / 1.75;
      const dir = cam.position.clone().sub(target).normalize();
      cam.fov = nextFov;
      cam.updateProjectionMatrix();
      camTransitionRef.current.camPos
        .copy(target)
        .addScaledVector(dir, THREE.MathUtils.clamp(dist * factor, 0.35, 2.4));
      camTransitionRef.current.active = true;
    }
  }, [orthoView]);

  // Sync bounding box + CoM + support hull toggle
  useEffect(() => {
    refreshDiagnosticsOverlay();
  }, [showDimsAndCom, rosPhysics, refreshDiagnosticsOverlay]);

  // Keyboard WASD/Arrow support during active ROS Sandbox Driving
  useEffect(() => {
    if (!sandboxActive) {
      keysDownRef.current.clear();
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'q', 'e', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        keysDownRef.current.add(k);
        if (k.startsWith('arrow')) e.preventDefault();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysDownRef.current.delete(e.key.toLowerCase());
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [sandboxActive]);

  // Persist active blueprint ID & track debounced Undo/Redo history
  useEffect(() => {
    try {
      window.localStorage.setItem(ACTIVE_BP_STORAGE_KEY, blueprint.id);
    } catch {
      // ignore
    }

    const nextJson = JSON.stringify(blueprint);
    if (isHistoryJumpRef.current) {
      isHistoryJumpRef.current = false;
      lastCommittedBpRef.current = blueprint;
      lastCommittedJsonRef.current = nextJson;
      return;
    }
    if (nextJson === lastCommittedJsonRef.current) return;

    const timer = window.setTimeout(() => {
      const prevSnap = lastCommittedBpRef.current;
      undoStackRef.current = [...undoStackRef.current.slice(-29), prevSnap];
      redoStackRef.current = [];
      lastCommittedBpRef.current = blueprint;
      lastCommittedJsonRef.current = nextJson;
      setHistoryCounts({ undo: undoStackRef.current.length, redo: 0 });
      setLibrary((prevLib) => {
        if (!prevLib.some((b) => b.id === blueprint.id)) return prevLib;
        const nextLib = prevLib.map((b) => (b.id === blueprint.id ? blueprint : b));
        try {
          window.localStorage.setItem(CAD_BLUEPRINTS_STORAGE_KEY, JSON.stringify(nextLib));
        } catch {
          // ignore
        }
        return nextLib;
      });
    }, 220);

    return () => window.clearTimeout(timer);
  }, [blueprint]);

  const handleUndo = useCallback(() => {
    const stack = undoStackRef.current;
    if (stack.length === 0) return;
    const prev = stack[stack.length - 1];
    undoStackRef.current = stack.slice(0, -1);
    redoStackRef.current = [blueprintRef.current, ...redoStackRef.current].slice(0, 30);
    isHistoryJumpRef.current = true;
    setBlueprint(prev);
    setHistoryCounts({
      undo: undoStackRef.current.length,
      redo: redoStackRef.current.length,
    });
    onLogRef.current?.(`[Robot Studio] Undid change (restored "${prev.name}").`);
  }, []);

  const handleRedo = useCallback(() => {
    const stack = redoStackRef.current;
    if (stack.length === 0) return;
    const next = stack[0];
    redoStackRef.current = stack.slice(1);
    undoStackRef.current = [...undoStackRef.current.slice(-29), blueprintRef.current];
    isHistoryJumpRef.current = true;
    setBlueprint(next);
    setHistoryCounts({
      undo: undoStackRef.current.length,
      redo: redoStackRef.current.length,
    });
    onLogRef.current?.(`[Robot Studio] Redid change ("${next.name}").`);
  }, []);

  useEffect(() => {
    const onUndoRedoKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (!(e.ctrlKey || e.metaKey)) return;
      if (e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if ((e.key.toLowerCase() === 'z' && e.shiftKey) || e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onUndoRedoKey);
    return () => window.removeEventListener('keydown', onUndoRedoKey);
  }, [handleUndo, handleRedo]);

  const handleCreateBlankRobot = useCallback(() => {
    const id = `bp-custom-${Date.now().toString(36)}`;
    const blankBase = createDefaultBlueprintForArchetype('weeding_rover', 'Custom Studio Bot');
    const blankModules: PlacedRobotModule[] = [
      {
        instanceId: 'deck_blank_0',
        moduleId: 'armored_deck_plate',
        label: 'Main Chassis Deck',
        parentLink: 'base_link',
        linkName: 'link_deck_blank_0',
        jointName: 'joint_deck_blank_0',
        jointType: 'fixed',
        jointAxis: 'z',
        jointLower: 0,
        jointUpper: 0,
        jointEffortNm: 0,
        jointVelocity: 0,
        poseMm: { x: 0, y: 0, z: 92, rollDeg: 0, pitchDeg: 0, yawDeg: 0 },
        scale: 1,
        enabled: true,
      },
      {
        instanceId: 'rail_blank_l',
        moduleId: 'chassis_rail_300',
        label: 'Left Frame Rail',
        parentLink: 'base_link',
        linkName: 'link_rail_blank_l',
        jointName: 'joint_rail_blank_l',
        jointType: 'fixed',
        jointAxis: 'z',
        jointLower: 0,
        jointUpper: 0,
        jointEffortNm: 0,
        jointVelocity: 0,
        poseMm: { x: 0, y: 74, z: 76, rollDeg: 0, pitchDeg: 0, yawDeg: 0 },
        scale: 1,
        enabled: true,
      },
      {
        instanceId: 'rail_blank_r',
        moduleId: 'chassis_rail_300',
        label: 'Right Frame Rail',
        parentLink: 'base_link',
        linkName: 'link_rail_blank_r',
        jointName: 'joint_rail_blank_r',
        jointType: 'fixed',
        jointAxis: 'z',
        jointLower: 0,
        jointUpper: 0,
        jointEffortNm: 0,
        jointVelocity: 0,
        poseMm: { x: 0, y: -74, z: 76, rollDeg: 0, pitchDeg: 0, yawDeg: 0 },
        scale: 1,
        enabled: true,
      },
    ];
    const nextBp: CadBotBlueprint = {
      ...blankBase,
      id,
      name: `Custom Bot ${library.length + 1}`,
      rosLocomotion: 'differential_4wd',
      rosModules: blankModules,
      jointPositions: {},
      customAssemblyActive: true,
      updatedAt: new Date().toISOString(),
    };
    setBlueprint(nextBp);
    setLibrary((prev) => {
      const nextLib = [nextBp, ...prev];
      try {
        window.localStorage.setItem(CAD_BLUEPRINTS_STORAGE_KEY, JSON.stringify(nextLib));
      } catch {
        // ignore
      }
      return nextLib;
    });
    setSelectedRosInstanceId('deck_blank_0');
    setInspectorTab('rearrange');
    setStudioLeftTab('parts');
    setSandboxActive(false);
    setSavedNotice('Created blank modular robot frame');
    window.setTimeout(() => setSavedNotice(null), 2600);
    onLogRef.current?.(
      '[Robot Studio] Created blank modular robot frame. Add wheels, ICs, sensors, and actuators.'
    );
  }, [library.length]);

  // Load ROS modular preset
  const handleLoadRosPreset = useCallback(
    (presetId: (typeof ROS_PRESET_CARDS)[number]['id']) => {
      const card = ROS_PRESET_CARDS.find((c) => c.id === presetId) ?? ROS_PRESET_CARDS[0];
      const built = buildPresetModulesForKind(presetId);
      const nextBp: CadBotBlueprint = {
        ...createDefaultBlueprintForArchetype(card.archetype, card.name),
        rosLocomotion: built.locomotion,
        rosModules: built.modules,
        jointPositions: {},
        customAssemblyActive: true,
      };
      sandboxPhysicsStateRef.current = createInitialRosSandboxState();
      setSandboxHudState(sandboxPhysicsStateRef.current);
      setBlueprint(nextBp);
      setSelectedRosInstanceId(built.modules[0]?.instanceId ?? '');
      setExplodeFactor(0);
      setInspectorTab('rearrange');
      onLogRef.current?.(
        `[ROS Engineering Lab] Loaded modular ${ROS_LOCOMOTION_META[built.locomotion].label} robot "${card.name}" (${built.modules.length} URDF links).`
      );
    },
    []
  );

  const handleLoadElectricalPreset = useCallback((presetId: ElectricalPresetId) => {
    const presetMeta = ELECTRICAL_PRESETS.find((p) => p.id === presetId) ?? ELECTRICAL_PRESETS[0];
    const presetArchetype: BotArchetypeId =
      presetId === 'heavy_48v_utility'
        ? 'cargo_carrier'
        : presetId === 'lora_12v_scout'
        ? 'surveillance_scout'
        : 'weeding_rover';
    const built = buildElectricalRoverPreset(presetId);
    const nextBp: CadBotBlueprint = {
      ...createDefaultBlueprintForArchetype(presetArchetype, presetMeta.name),
      rosLocomotion: built.locomotion,
      rosModules: built.modules,
      jointPositions: {},
      customAssemblyActive: true,
    };
    sandboxPhysicsStateRef.current = createInitialRosSandboxState();
    setSandboxHudState(sandboxPhysicsStateRef.current);
    setBusVoltage(built.busVoltage);
    setBlueprint(nextBp);
    setSelectedRosInstanceId(built.modules[0]?.instanceId ?? '');
    setExplodeFactor(0);
    setInspectorTab('electrical');
    setSavedNotice(`Loaded ${built.busVoltage}V Electrical Build: ${presetMeta.name}`);
    window.setTimeout(() => setSavedNotice(null), 3200);
    onLogRef.current?.(
      `[Electrical Studio] Loaded ${built.busVoltage}V DC rover architecture "${presetMeta.name}" (${built.modules.length} modules).`
    );
  }, []);

  const handleSendBuildToCheckout = useCallback(
    (includeHarnessKit: boolean, harnessLengthM: number) => {
      const harnessEstimateUsd = Math.round(32 + harnessLengthM * 14);
      setCheckoutTrigger((prev) => ({
        nonce: (prev?.nonce ?? 0) + 1,
        includeHarnessKit,
        harnessEstimateUsd,
        openCheckoutDirectly: true,
      }));
      setInspectorTab('checkout');
      onLogRef.current?.(
        `[Hardware Store] Queued active rover BOM${
          includeHarnessKit ? ` + ${harnessLengthM.toFixed(1)}m custom crimped harness` : ''
        } into checkout cart.`
      );
    },
    []
  );

  // Convert current archetype into live editable ROS Modular Assembly
  const ensureModularMode = useCallback(() => {
    setBlueprint((prev) => {
      const norm = normalizeBlueprintRosFields(prev);
      if (norm.customAssemblyActive) return prev;
      return {
        ...norm,
        customAssemblyActive: true,
      };
    });
  }, []);

  const handleSwitchArchetype = useCallback((archetype: BotArchetypeId) => {
    const fresh = createDefaultBlueprintForArchetype(archetype);
    sandboxPhysicsStateRef.current = createInitialRosSandboxState();
    setSandboxHudState(sandboxPhysicsStateRef.current);
    setBlueprint(fresh);
    setSelectedFeatureId(BOT_ARCHETYPES[archetype].features[0].id);
    setSelectedRosInstanceId(fresh.rosModules?.[0]?.instanceId ?? '');
    setHoveredFeatureId(null);
    setExplodeFactor(0);
    setSpinDriveActive(false);
    setTestPayloadActive(false);
    setSandboxActive(false);
    onLogRef.current?.(
      `[CAD Studio] Loaded ${BOT_ARCHETYPES[archetype].code} (${BOT_ARCHETYPES[archetype].name}) assembly.`
    );
  }, []);

  // Modular ROS rearrangement actions
  const handleAddRosModule = useCallback(
    (moduleId: RosModuleId, parentLink = 'base_link') => {
      const spec = ROS_MODULE_CATALOG[moduleId];
      if (!spec) return;
      const newInstId = `${moduleId}_${Date.now().toString(36).slice(-4)}`;
      const existingElectronicsCount = (blueprintRef.current.rosModules ?? []).filter(
        (m) =>
          m.enabled &&
          (ROS_MODULE_CATALOG[m.moduleId]?.category === 'Electronics & ICs' ||
            m.moduleId === 'jetson_orin_stack')
      ).length;
      const icSlotOffsets: Array<[number, number]> = [
        [24, 42],
        [24, -42],
        [-38, 42],
        [-38, -42],
        [72, 0],
        [-84, 34],
        [-84, -34],
        [0, 0],
      ];
      const [icSlotX, icSlotY] =
        icSlotOffsets[existingElectronicsCount % icSlotOffsets.length];

      const defaultZ =
        spec.category === 'Drivetrain' && moduleId !== 'pontoon_catamaran'
          ? Math.round(spec.wheelRadiusMm ?? 45)
          : spec.category === 'Electronics & ICs'
          ? parentLink === 'base_link'
            ? 136
            : 26
          : spec.geometryKind === 'soil_probe'
          ? 76
          : spec.geometryKind === 'light_bar'
          ? 168
          : parentLink === 'base_link'
          ? 145
          : 65;
      const defaultX =
        spec.category === 'Electronics & ICs'
          ? parentLink === 'base_link'
            ? icSlotX
            : 0
          : spec.geometryKind === 'light_bar'
          ? 160
          : spec.geometryKind === 'soil_probe'
          ? 85
          : spec.geometryKind === 'camera' ||
            spec.geometryKind === 'radar' ||
            spec.geometryKind === 'scoop'
          ? 140
          : spec.geometryKind === 'thruster'
          ? -220
          : 0;
      const defaultY =
        spec.category === 'Electronics & ICs'
          ? parentLink === 'base_link'
            ? icSlotY
            : 0
          : spec.category === 'Drivetrain' && moduleId !== 'thruster_azimuth'
          ? 110
          : 0;

      const created: PlacedRobotModule = {
        instanceId: newInstId,
        moduleId,
        label: spec.shortName,
        parentLink,
        linkName: `link_${newInstId}`,
        jointName: `joint_${newInstId}`,
        jointType: spec.defaultJointType,
        jointAxis: spec.defaultAxis,
        jointLower: spec.defaultLimits.lower,
        jointUpper: spec.defaultLimits.upper,
        jointEffortNm: spec.defaultLimits.effortNm,
        jointVelocity: spec.defaultLimits.velocity,
        poseMm: {
          x: defaultX,
          y: defaultY,
          z: defaultZ,
          rollDeg: 0,
          pitchDeg: 0,
          yawDeg: 0,
        },
        scale: 1,
        enabled: true,
      };

      setBlueprint((prev) => {
        const norm = normalizeBlueprintRosFields(prev);
        return {
          ...norm,
          customAssemblyActive: true,
          rosModules: [...(norm.rosModules ?? []), created],
        };
      });
      setSelectedRosInstanceId(newInstId);
      onLogRef.current?.(
        `[ROS TF Builder] Attached ${spec.name} (${spec.partNumber}) onto ${parentLink}.`
      );
    },
    []
  );

  const handleApplyElectronicsKit = useCallback(
    (kitId: string, moduleIds: RosModuleId[]) => {
      const slotCoords: Array<[number, number, number]> = [
        [15, 0, 134],
        [72, 34, 136],
        [72, -34, 136],
        [-38, 42, 136],
        [-38, -42, 136],
        [-84, 0, 136],
      ];
      setBlueprint((prev) => {
        const norm = normalizeBlueprintRosFields(prev);
        const kept = (norm.rosModules ?? []).filter((m) => {
          const cat = ROS_MODULE_CATALOG[m.moduleId]?.category;
          return cat !== 'Electronics & ICs' && m.moduleId !== 'jetson_orin_stack';
        });
        const stamp = Date.now().toString(36).slice(-3);
        const added: PlacedRobotModule[] = moduleIds
          .map((id, idx) => {
            const spec = ROS_MODULE_CATALOG[id];
            if (!spec) return null;
            const [x, y, z] = slotCoords[idx % slotCoords.length];
            const instanceId = `${id}_${kitId.slice(0, 4)}_${stamp}_${idx}`;
            return {
              instanceId,
              moduleId: id,
              label: spec.shortName,
              parentLink: 'base_link',
              linkName: `link_${instanceId}`,
              jointName: `joint_${instanceId}`,
              jointType: spec.defaultJointType,
              jointAxis: spec.defaultAxis,
              jointLower: spec.defaultLimits.lower,
              jointUpper: spec.defaultLimits.upper,
              jointEffortNm: spec.defaultLimits.effortNm,
              jointVelocity: spec.defaultLimits.velocity,
              poseMm: { x, y, z, rollDeg: 0, pitchDeg: 0, yawDeg: 0 },
              scale: 1,
              enabled: true,
            };
          })
          .filter((item): item is PlacedRobotModule => item !== null);
        return {
          ...norm,
          customAssemblyActive: true,
          rosModules: [...kept, ...added],
        };
      });
      onLogRef.current?.(
        `[Electronics Lab] Mounted ${moduleIds.length}-IC stack (${kitId.replace(/_/g, ' ')}) onto rover electronics deck.`
      );
    },
    []
  );

  const handleUpdateRosModule = useCallback(
    (instanceId: string, updater: (cur: PlacedRobotModule) => PlacedRobotModule) => {
      setBlueprint((prev) => {
        const norm = normalizeBlueprintRosFields(prev);
        return {
          ...norm,
          customAssemblyActive: true,
          rosModules: (norm.rosModules ?? []).map((m) => (m.instanceId === instanceId ? updater(m) : m)),
        };
      });
    },
    []
  );

  const handleMirrorTwinRosModule = useCallback((instanceId: string) => {
    setBlueprint((prev) => {
      const norm = normalizeBlueprintRosFields(prev);
      const src = (norm.rosModules ?? []).find((m) => m.instanceId === instanceId);
      if (!src) return prev;
      const twinId = `${src.moduleId}_mir_${Date.now().toString(36).slice(-3)}`;
      const flippedY = src.poseMm.y === 0 ? -95 : -src.poseMm.y;
      const twin: PlacedRobotModule = {
        ...src,
        instanceId: twinId,
        label: `${src.label} (Twin)`,
        linkName: `link_${twinId}`,
        jointName: `joint_${twinId}`,
        poseMm: {
          ...src.poseMm,
          y: flippedY,
          rollDeg: -src.poseMm.rollDeg,
          yawDeg: -src.poseMm.yawDeg,
        },
      };
      return {
        ...norm,
        customAssemblyActive: true,
        rosModules: [...(norm.rosModules ?? []), twin],
      };
    });
  }, []);

  const handleDeleteRosModule = useCallback((instanceId: string) => {
    setBlueprint((prev) => {
      const norm = normalizeBlueprintRosFields(prev);
      const existing = norm.rosModules ?? [];
      if (existing.length <= 1) return prev;
      const target = existing.find((m) => m.instanceId === instanceId);
      // Reparent any orphaned children cleanly to base_link
      const nextMods = existing
        .filter((m) => m.instanceId !== instanceId)
        .map((m) =>
          target && m.parentLink === target.linkName ? { ...m, parentLink: 'base_link' } : m
        );
      return {
        ...norm,
        customAssemblyActive: true,
        rosModules: nextMods,
      };
    });
  }, []);

  // Weeding Rover 13-Step Snap Assembly helpers
  const enabledWeedingSet = useMemo(
    () => new Set<PartId>(blueprint.enabledWeedingParts),
    [blueprint.enabledWeedingParts]
  );

  const installWeedingPart = useCallback((partId: PartId) => {
    const spec = PART_BY_ID[partId];
    if (!spec) return;
    setBlueprint((prev) => {
      const curSet = new Set(prev.enabledWeedingParts);
      if (curSet.has(partId)) return prev;
      if (!canInstallPart(partId, curSet)) {
        const missingNames = spec.requires
          .filter((req) => !curSet.has(req))
          .map((req) => PART_BY_ID[req].shortName)
          .join(' + ');
        onLogRef.current?.(
          `[CAD Studio] Mount prerequisite (${missingNames}) before installing ${spec.shortName}.`
        );
        return prev;
      }
      weedingAnimProgressRef.current[partId] = 0;
      curSet.add(partId);
      onLogRef.current?.(`[CAD Studio] Installed Step ${spec.step}: ${spec.name}.`);
      return {
        ...prev,
        enabledWeedingParts: Array.from(curSet),
        hiddenFeatureIds: prev.hiddenFeatureIds.filter((id) => id !== partId),
      };
    });
    setSelectedFeatureId(partId);
  }, []);

  const removeWeedingPart = useCallback((partId: PartId) => {
    if (partId === 'chassis_deck') return;
    setBlueprint((prev) => {
      const curSet = new Set(prev.enabledWeedingParts);
      const queue: PartId[] = [partId];
      while (queue.length > 0) {
        const cur = queue.shift()!;
        if (!curSet.has(cur)) continue;
        curSet.delete(cur);
        for (const spec of ROVER_PARTS) {
          if (spec.requires.includes(cur) && curSet.has(spec.id)) {
            queue.push(spec.id);
          }
        }
      }
      return { ...prev, enabledWeedingParts: Array.from(curSet) };
    });
  }, []);

  const toggleFeatureVisibility = useCallback((featureId: string) => {
    setBlueprint((prev) => {
      const hidden = new Set(prev.hiddenFeatureIds);
      if (hidden.has(featureId)) hidden.delete(featureId);
      else hidden.add(featureId);
      return { ...prev, hiddenFeatureIds: Array.from(hidden) };
    });
  }, []);

  const isolateFeature = useCallback(
    (featureId: string) => {
      const allIds = activeMeta.features.map((f) => f.id);
      const isAlreadyIsolated =
        blueprint.hiddenFeatureIds.length === allIds.length - 1 &&
        !blueprint.hiddenFeatureIds.includes(featureId);
      setBlueprint((prev) => ({
        ...prev,
        hiddenFeatureIds: isAlreadyIsolated ? [] : allIds.filter((id) => id !== featureId),
      }));
      setSelectedFeatureId(featureId);
    },
    [activeMeta.features, blueprint.hiddenFeatureIds]
  );

  const handleFocusFeature = useCallback((featureId: string) => {
    const cam = cameraRef.current;
    if (!cam) return;
    const center = new THREE.Vector3();
    if (blueprintRef.current.customAssemblyActive && modularRigRef.current) {
      modularRigRef.current.getModuleWorldCenter(featureId, center);
    } else if (rigRef.current) {
      rigRef.current.getFeatureWorldCenter(featureId, center);
    } else {
      return;
    }
    const dir = cam.position.clone().sub(center);
    if (dir.lengthSq() < 0.001) dir.set(0.32, 0.22, 0.34);
    dir.normalize();
    dir.y = Math.max(0.24, dir.y);
    dir.normalize();
    camTransitionRef.current.lookAt.copy(center);
    camTransitionRef.current.camPos.copy(center).addScaledVector(dir, 0.38);
    camTransitionRef.current.active = true;
  }, []);

  const handleSelectCameraPreset = useCallback(
    (preset: CadCameraPreset) => {
      setCameraPreset(preset);
      const baseD =
        blueprint.archetype === 'cargo_carrier' || blueprint.archetype === 'water_feeder'
          ? 0.72
          : 0.56;
      const dist = orthoView ? baseD * 1.65 : baseD;
      if (preset === 'top') {
        camTransitionRef.current.camPos.set(0.01, dist * 1.15, 0.04);
        camTransitionRef.current.lookAt.set(0, 0.12, 0);
      } else if (preset === 'side') {
        camTransitionRef.current.camPos.set(0.01, 0.18, dist * 1.05);
        camTransitionRef.current.lookAt.set(0, 0.13, 0);
      } else if (preset === 'front') {
        camTransitionRef.current.camPos.set(dist * 1.05, 0.22, 0.02);
        camTransitionRef.current.lookAt.set(0.02, 0.13, 0);
      } else {
        camTransitionRef.current.camPos.set(dist * 0.84, dist * 0.6, dist * 0.84);
        camTransitionRef.current.lookAt.set(0, 0.13, 0);
      }
      camTransitionRef.current.active = true;
    },
    [blueprint.archetype, orthoView]
  );

  const handleSaveBlueprintAndSync = useCallback(
    (alsoApplyToField: boolean) => {
      const stamped: CadBotBlueprint = {
        ...normalizeBlueprintRosFields(blueprint),
        updatedAt: new Date().toISOString(),
      };
      setBlueprint(stamped);

      setLibrary((prev) => {
        const idx = prev.findIndex((b) => b.id === stamped.id);
        const nextLib = idx >= 0 ? prev.map((b, i) => (i === idx ? stamped : b)) : [stamped, ...prev];
        try {
          window.localStorage.setItem(CAD_BLUEPRINTS_STORAGE_KEY, JSON.stringify(nextLib));
        } catch {
          // ignore storage quota errors
        }
        return nextLib;
      });

      if (alsoApplyToField && stamped.archetype === 'weeding_rover') {
        const hw = blueprintToWeedingHwConfig(stamped);
        try {
          window.localStorage.setItem(CUSTOM_ROVER_HW_STORAGE_KEY, JSON.stringify(hw));
          window.dispatchEvent(new CustomEvent('agrirover-custom-build', { detail: hw }));
        } catch {
          // ignore
        }
        setSavedNotice(`Saved "${stamped.name}" & synced to 3D Field`);
      } else {
        setSavedNotice(`Saved "${stamped.name}" to CAD Library`);
      }

      onLogRef.current?.(
        `[CAD Studio] Saved "${stamped.name}" (${cadSpecs.lengthMm}×${cadSpecs.widthMm}×${cadSpecs.heightMm}mm, ${cadSpecs.totalMassG}g).`
      );
      window.setTimeout(() => setSavedNotice(null), 3200);
    },
    [blueprint, cadSpecs]
  );

  const handleDeployToLiveFleet = useCallback(() => {
    if (!sharedFleetSimulator) {
      handleSaveBlueprintAndSync(true);
      return;
    }
    const locMeta = ROS_LOCOMOTION_META[rosLocomotion];
    const validTool =
      blueprint.payloadModule === 'flame' ||
      blueprint.payloadModule === 'grinder' ||
      blueprint.payloadModule === 'laser'
        ? blueprint.payloadModule
        : 'laser';
    const spawnedId = sharedFleetSimulator.deployCustomRobotFromCad({
      name: blueprint.name,
      role: rosPhysics.inferredFleetRole,
      locomotionLabel: locMeta.shortLabel,
      totalMassKg: rosPhysics.totalMassKg,
      peakPowerW: rosPhysics.netPowerW,
      maxSlopeDeg: rosPhysics.maxClimbSlopeDeg,
      dofCount: rosPhysics.dofCount,
      tool: validTool,
    });
    onRobotDeployed?.(spawnedId);
    setSavedNotice(`Deployed ${spawnedId} (${rosPhysics.inferredFleetRole}) to Live Estate!`);
    window.setTimeout(() => setSavedNotice(null), 3800);
  }, [
    blueprint.name,
    blueprint.payloadModule,
    handleSaveBlueprintAndSync,
    onRobotDeployed,
    rosLocomotion,
    rosPhysics.dofCount,
    rosPhysics.inferredFleetRole,
    rosPhysics.maxClimbSlopeDeg,
    rosPhysics.netPowerW,
    rosPhysics.totalMassKg,
    sharedFleetSimulator,
  ]);

  const handleDuplicateBlueprint = useCallback(() => {
    const copy: CadBotBlueprint = {
      ...blueprint,
      id: `bp-${blueprint.archetype}-${Date.now().toString(36)}`,
      name: `${blueprint.name} Copy`,
      updatedAt: new Date().toISOString(),
    };
    setBlueprint(copy);
    setLibrary((prev) => {
      const next = [copy, ...prev];
      try {
        window.localStorage.setItem(CAD_BLUEPRINTS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
    setSavedNotice(`Duplicated as "${copy.name}"`);
    window.setTimeout(() => setSavedNotice(null), 2600);
  }, [blueprint]);

  const handleDeleteSavedBlueprint = useCallback((id: string) => {
    setLibrary((prev) => {
      if (prev.length <= 1) return prev;
      const next = prev.filter((b) => b.id !== id);
      try {
        window.localStorage.setItem(CAD_BLUEPRINTS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleExportCadSpecJson = useCallback(() => {
    const filename = makeExportFilename(blueprint, 'full_assembly', selectedFeatureId, 'json');
    const exportPayload = {
      cadStudioVersion: 'AgriCAD-ROS-3.0',
      exportedAt: new Date().toISOString(),
      archetypeMeta: {
        id: activeMeta.id,
        code: activeMeta.code,
        name: activeMeta.name,
        domain: activeMeta.domain,
      },
      rosPhysics,
      blueprint,
      engineeringSpecs: cadSpecs,
    };
    triggerBlobDownload(JSON.stringify(exportPayload, null, 2), 'application/json', filename);
    setExportMenuOpen(false);
    setSavedNotice(`Exported ${filename}`);
    window.setTimeout(() => setSavedNotice(null), 3200);
    onLogRef.current?.(`[CAD Studio] Exported CAD/ROS JSON specification (${filename}).`);
  }, [activeMeta, blueprint, cadSpecs, rosPhysics, selectedFeatureId]);

  const handleExportUrdfFile = useCallback(() => {
    const filename = makeExportFilename(blueprint, 'full_assembly', selectedFeatureId, 'urdf');
    const { content, linkCount, jointCount } = exportCadRigToUrdf(blueprint, rosPhysics);
    triggerBlobDownload(content, 'application/xml', filename);
    setExportMenuOpen(false);
    setSavedNotice(`Exported URDF (${linkCount} links, ${jointCount} joints)`);
    window.setTimeout(() => setSavedNotice(null), 3600);
    onLogRef.current?.(
      `[ROS URDF Export] Downloaded "${filename}" (${linkCount} links, ${jointCount} joints, exact inertials & CoM).`
    );
  }, [blueprint, rosPhysics, selectedFeatureId]);

  const handleExportGeometryFile = useCallback(
    (format: 'stl' | 'step', scopeOverride?: CadExportScope) => {
      const activeRig: ExportableRigHandle | null = blueprint.customAssemblyActive
        ? modularRigRef.current
        : rigRef.current;
      if (!activeRig) {
        setSavedNotice('3D CAD model not ready yet');
        return;
      }
      const targetId = blueprint.customAssemblyActive ? selectedRosInstanceId : selectedFeatureId;
      const scope = scopeOverride ?? exportScope;
      const filename = makeExportFilename(blueprint, scope, targetId, format);

      if (format === 'stl') {
        const { buffer, stats } = exportCadRigToStl(activeRig, scope, targetId);
        if (stats.triangleCount === 0) {
          setSavedNotice('No visible meshes to export');
          return;
        }
        triggerBlobDownload(buffer, 'model/stl', filename);
        setLastExportMeta({ format: 'stl', filename, stats });
        setSavedNotice(`Exported STL (${stats.triangleCount.toLocaleString()} tris)`);
        onLogRef.current?.(
          `[CAD Export] Downloaded binary STL "${filename}" (${stats.triangleCount.toLocaleString()} triangles, ${stats.boundsMm.x}×${stats.boundsMm.y}×${stats.boundsMm.z} mm, Z-up).`
        );
      } else {
        const { content, stats } = exportCadRigToStep(activeRig, blueprint, scope, targetId);
        if (stats.triangleCount === 0) {
          setSavedNotice('No visible meshes to export');
          return;
        }
        triggerBlobDownload(content, 'application/step', filename);
        setLastExportMeta({ format: 'step', filename, stats });
        setSavedNotice(`Exported STEP AP214 (${stats.meshCount} solids)`);
        onLogRef.current?.(
          `[CAD Export] Downloaded ISO-10303-21 STEP AP214 "${filename}" (${stats.meshCount} B-Rep solids, ${stats.triangleCount.toLocaleString()} faces, mm).`
        );
      }

      setExportMenuOpen(false);
      window.setTimeout(() => setSavedNotice(null), 3600);
    },
    [blueprint, exportScope, selectedFeatureId, selectedRosInstanceId]
  );

  // Close CAD Export dropdown on outside click
  useEffect(() => {
    if (!exportMenuOpen) return;
    const onOutsideClick = (ev: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(ev.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onOutsideClick);
    return () => window.removeEventListener('mousedown', onOutsideClick);
  }, [exportMenuOpen]);

  // Mount isolated Three.js CAD & ROS Physics Viewport
  useEffect(() => {
    if (studioMode !== 'ros_cad') return;
    const mount = mountRef.current;
    if (!mount) return;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param) ?? '');
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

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
    renderer.toneMappingExposure = 1.14;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(mount.clientWidth || 720, mount.clientHeight || 540);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('3D CAD viewport paused — WebGL context lost.');
    };
    const handleContextRestored = () => {
      setWebglError(null);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(envModeRef.current === 'cad_studio' ? 0x111822 : 0x18201d);
    scene.fog = new THREE.FogExp2(
      envModeRef.current === 'cad_studio' ? 0x111822 : 0x18201d,
      envModeRef.current === 'cad_studio' ? 0.12 : 0.22
    );
    sceneRef.current = scene;

    const envTarget = createStudioEnvironment(renderer);
    scene.environment = envTarget.texture;

    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 1.0);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.25);
    keyLight.position.set(1.2, 2.2, 1.4);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -1.0;
    keyLight.shadow.camera.right = 1.0;
    keyLight.shadow.camera.top = 1.0;
    keyLight.shadow.camera.bottom = -1.0;
    keyLight.shadow.bias = -0.0004;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.9);
    rimLight.position.set(-1.5, 1.3, -1.2);
    scene.add(rimLight);

    const camera = new THREE.PerspectiveCamera(
      40,
      (mount.clientWidth || 720) / (mount.clientHeight || 540),
      0.02,
      24
    );
    camera.position.set(0.54, 0.36, 0.54);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 0.22;
    controls.maxDistance = 2.4;
    controls.minPolarAngle = 0.06;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.target.set(0, 0.13, 0);
    controls.update();
    controlsRef.current = controls;

    controls.addEventListener('start', () => {
      camTransitionRef.current.active = false;
    });

    const textures = createProceduralTexturePack(renderer);
    texturesRef.current = textures;

    const cadFloor = buildCadStudioFloorAndAxes();
    cadFloor.group.visible = envModeRef.current === 'cad_studio';
    cadStudioFloorRef.current = cadFloor.group;
    scene.add(cadFloor.group);

    const shopRoom = buildMachineShopRoom(textures.workbenchMat, textures.plywood);
    shopRoom.group.visible = envModeRef.current === 'workbench';
    shopRoomRef.current = shopRoom.group;
    scene.add(shopRoom.group);

    // CAD + ROS Diagnostics Overlay (Bounding Envelope + CoM Crosshair + 2D Support Polygon + ZMP)
    const diagGroup = new THREE.Group();
    const unitBboxGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
    const bboxMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.48,
    });
    const bboxLine = new THREE.LineSegments(unitBboxGeo, bboxMat);
    diagGroup.add(bboxLine);

    const comMarker = new THREE.Group();
    const comSphereGeo = new THREE.OctahedronGeometry(0.012, 1);
    const comSphereMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    const comSphere = new THREE.Mesh(comSphereGeo, comSphereMat);
    const comAxes = new THREE.AxesHelper(0.042);
    comMarker.add(comSphere, comAxes);
    diagGroup.add(comMarker);

    const hullGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-0.1, 0.004, -0.1),
      new THREE.Vector3(0.1, 0.004, -0.1),
      new THREE.Vector3(0.1, 0.004, 0.1),
      new THREE.Vector3(-0.1, 0.004, 0.1),
    ]);
    const hullMat = new THREE.LineBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.85 });
    const supportHullLine = new THREE.LineLoop(hullGeo, hullMat);
    diagGroup.add(supportHullLine);

    const zmpGeo = new THREE.SphereGeometry(0.009, 12, 10);
    const zmpMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const zmpMarker = new THREE.Mesh(zmpGeo, zmpMat);
    diagGroup.add(zmpMarker);

    diagGroup.visible = showDimsRef.current;
    scene.add(diagGroup);
    diagGroupRef.current = { group: diagGroup, bboxLine, comMarker, supportHullLine, zmpMarker };

    // Build initial rig (either modular or classic archetype)
    if (blueprintRef.current.customAssemblyActive) {
      const mRig = buildRosModularRig(blueprintRef.current);
      mRig.applyBlueprint(blueprintRef.current);
      mRig.setRenderMode(renderModeRef.current);
      mRig.setShowTfAxes(showTfRef.current);
      scene.add(mRig.root);
      modularRigRef.current = mRig;
    } else {
      const rig = buildCadBotRig(blueprintRef.current.archetype, textures);
      rig.applyBlueprint(blueprintRef.current);
      rig.setRenderMode(renderModeRef.current);
      rig.setVisibilityState(
        new Set(blueprintRef.current.hiddenFeatureIds),
        new Set(blueprintRef.current.enabledWeedingParts)
      );
      scene.add(rig.root);
      rigRef.current = rig;
    }
    refreshDiagnosticsOverlay();

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Layer-1 Raycasting for interactive 3D module/feature selection
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const _pointerNdc = new THREE.Vector2();
    let pointerDown: { x: number; y: number } | null = null;
    let lastHoverTs = 0;

    const pickFeature = (ev: PointerEvent): string | null => {
      const curBp = blueprintRef.current;
      const rect = renderer.domElement.getBoundingClientRect();
      _pointerNdc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      _pointerNdc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(_pointerNdc, camera);

      if (curBp.customAssemblyActive && modularRigRef.current) {
        const hits = raycaster.intersectObjects(modularRigRef.current.hitboxes, false);
        for (const hit of hits) {
          const iid = hit.object.userData.instanceId as string | undefined;
          if (iid) return iid;
        }
        return null;
      }

      const activeRig = rigRef.current;
      if (!activeRig) return null;
      const hits = raycaster.intersectObjects(activeRig.hitboxes, false);
      const enabledSet = new Set(curBp.enabledWeedingParts);
      for (const hit of hits) {
        const fid = (hit.object.userData.featureId ?? hit.object.userData.partId) as string | undefined;
        if (!fid) continue;
        if (curBp.archetype === 'weeding_rover') {
          const pid = fid as PartId;
          if (enabledSet.has(pid) || canInstallPart(pid, enabledSet)) return fid;
        } else {
          return fid;
        }
      }
      return null;
    };

    const onPointerDown = (ev: PointerEvent) => {
      pointerDown = { x: ev.clientX, y: ev.clientY };
    };
    const onPointerMove = (ev: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverTs < 45) return;
      lastHoverTs = now;
      const fid = pickFeature(ev);
      if (fid !== hoveredFeatureRef.current) {
        hoveredFeatureRef.current = fid;
        setHoveredFeatureId(fid);
      }
      renderer.domElement.style.cursor = fid ? 'pointer' : 'grab';
    };
    const onPointerUp = (ev: PointerEvent) => {
      if (!pointerDown) return;
      const dist = Math.hypot(ev.clientX - pointerDown.x, ev.clientY - pointerDown.y);
      pointerDown = null;
      if (dist > 6) return;
      const fid = pickFeature(ev);
      if (!fid) return;

      const curBp = blueprintRef.current;
      if (curBp.customAssemblyActive) {
        setSelectedRosInstanceId(fid);
        setInspectorTab('rearrange');
        return;
      }

      setSelectedFeatureId(fid);
      if (curBp.archetype === 'weeding_rover') {
        const pid = fid as PartId;
        const enabledSet = new Set(curBp.enabledWeedingParts);
        if (!enabledSet.has(pid) && canInstallPart(pid, enabledSet)) {
          installWeedingPart(pid);
          return;
        }
      }
      setInspectorTab('tree');
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const ro = new ResizeObserver(() => {
      const w = mount.clientWidth;
      const h = mount.clientHeight;
      if (w > 10 && h > 10) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    ro.observe(mount);

    let disposed = false;
    let frameId = 0;
    let lastHudSyncTs = 0;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const status =
          sync && gl.getSyncParameter ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.ALREADY_SIGNALED;
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 6);
        } else {
          if (sync && gl.deleteSync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 6);
    }

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;
      const curBp = blueprintRef.current;

      // Step ROS Physics Sandbox if enabled
      if (sandboxActiveRef.current) {
        const keys = keysDownRef.current;
        const kbLinX = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0);
        const kbAngZ = (keys.has('a') || keys.has('arrowleft') ? 1 : 0) - (keys.has('d') || keys.has('arrowright') ? 1 : 0);
        const kbLinY = (keys.has('q') ? 1 : 0) - (keys.has('e') ? 1 : 0);

        const activeCmd = {
          linearX: Math.abs(kbLinX) > 0 ? kbLinX : cmdVelRef.current.linearX,
          linearY: Math.abs(kbLinY) > 0 ? kbLinY : cmdVelRef.current.linearY,
          angularZ: Math.abs(kbAngZ) > 0 ? kbAngZ : cmdVelRef.current.angularZ,
        };

        const nextSb = stepRosSandboxPhysics(
          sandboxPhysicsStateRef.current,
          rosPhysicsRef.current,
          activeCmd,
          sandboxTerrainRef.current,
          dt
        );
        sandboxPhysicsStateRef.current = nextSb;

        const nowMs = performance.now();
        if (nowMs - lastHudSyncTs > 110) {
          lastHudSyncTs = nowMs;
          setSandboxHudState(nextSb);
        }
      }

      if (curBp.customAssemblyActive && modularRigRef.current) {
        modularRigRef.current.stepModularSimulation({
          bp: curBp,
          explodeFactor: explodeRef.current,
          dt,
          elapsed,
          spinDrive: spinDriveRef.current,
          testPayload: testPayloadRef.current,
          sandboxActive: sandboxActiveRef.current,
          sandboxState: sandboxPhysicsStateRef.current,
          selectedInstanceId: selectedRosRef.current,
          hoveredInstanceId: hoveredFeatureRef.current,
        });
        if (sandboxActiveRef.current && showDimsRef.current) {
          refreshDiagnosticsOverlay();
        }
      } else if (rigRef.current) {
        const sb = sandboxPhysicsStateRef.current;
        if (sandboxActiveRef.current) {
          rigRef.current.root.position.x = THREE.MathUtils.damp(rigRef.current.root.position.x, sb.xM, 20, dt);
          rigRef.current.root.position.z = THREE.MathUtils.damp(rigRef.current.root.position.z, sb.zM, 20, dt);
          rigRef.current.root.rotation.y = sb.yawRad;
          rigRef.current.root.rotation.z = sb.pitchRad;
          rigRef.current.root.rotation.x = sb.rollRad;
        } else {
          rigRef.current.root.position.x = THREE.MathUtils.damp(rigRef.current.root.position.x, 0, 8, dt);
          rigRef.current.root.position.z = THREE.MathUtils.damp(rigRef.current.root.position.z, 0, 8, dt);
          rigRef.current.root.rotation.y = THREE.MathUtils.damp(rigRef.current.root.rotation.y, 0, 8, dt);
          rigRef.current.root.rotation.z = THREE.MathUtils.damp(rigRef.current.root.rotation.z, 0, 8, dt);
          rigRef.current.root.rotation.x = THREE.MathUtils.damp(rigRef.current.root.rotation.x, 0, 8, dt);
        }
        rigRef.current.stepSimulation({
          explodeFactor: explodeRef.current,
          dt,
          elapsed,
          spinDrive: spinDriveRef.current || (sandboxActiveRef.current && Math.abs(sb.vxMps) > 0.05),
          testPayload: testPayloadRef.current,
          enabledWeedingParts: new Set(curBp.enabledWeedingParts),
          hiddenIds: new Set(curBp.hiddenFeatureIds),
          weedingAnimProgress: weedingAnimProgressRef.current,
        });
        rigRef.current.syncHighlights(selectedFeatureRef.current, hoveredFeatureRef.current);
      }

      if (camTransitionRef.current.active) {
        camera.position.x = THREE.MathUtils.damp(
          camera.position.x,
          camTransitionRef.current.camPos.x,
          7,
          dt
        );
        camera.position.y = THREE.MathUtils.damp(
          camera.position.y,
          camTransitionRef.current.camPos.y,
          7,
          dt
        );
        camera.position.z = THREE.MathUtils.damp(
          camera.position.z,
          camTransitionRef.current.camPos.z,
          7,
          dt
        );
        controls.target.x = THREE.MathUtils.damp(
          controls.target.x,
          camTransitionRef.current.lookAt.x,
          8,
          dt
        );
        controls.target.y = THREE.MathUtils.damp(
          controls.target.y,
          camTransitionRef.current.lookAt.y,
          8,
          dt
        );
        controls.target.z = THREE.MathUtils.damp(
          controls.target.z,
          camTransitionRef.current.lookAt.z,
          8,
          dt
        );
        if (camera.position.distanceTo(camTransitionRef.current.camPos) < 0.015) {
          camTransitionRef.current.active = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      controls.dispose();
      cadFloor.dispose();
      shopRoom.dispose();
      unitBboxGeo.dispose();
      bboxMat.dispose();
      comSphereGeo.dispose();
      comSphereMat.dispose();
      comAxes.geometry.dispose();
      (comAxes.material as THREE.Material).dispose();
      supportHullLine.geometry.dispose();
      hullMat.dispose();
      zmpGeo.dispose();
      zmpMat.dispose();
      if (rigRef.current) {
        rigRef.current.dispose();
        rigRef.current = null;
      }
      if (modularRigRef.current) {
        modularRigRef.current.dispose();
        modularRigRef.current = null;
      }
      textures.dispose();
      envTarget.dispose();
      renderer.dispose();
      sceneRef.current = null;
      texturesRef.current = null;
    };
  }, [installWeedingPart, refreshDiagnosticsOverlay, studioMode]);

  const activeFeatureSpec =
    activeMeta.features.find((f) => f.id === selectedFeatureId) ?? activeMeta.features[0];
  const hoveredFeatureSpec = hoveredFeatureId
    ? activeMeta.features.find((f) => f.id === hoveredFeatureId) ?? null
    : null;
  const selectedRosModule =
    rosModules.find((m) => m.instanceId === selectedRosInstanceId) ?? rosModules[0] ?? null;
  const hoveredRosModule = hoveredFeatureId
    ? rosModules.find((m) => m.instanceId === hoveredFeatureId) ?? null
    : null;
  const nextWeedingPart =
    !isModularMode && blueprint.archetype === 'weeding_rover'
      ? getNextInstallablePart(enabledWeedingSet)
      : null;

  const filteredCatalogModules = useMemo(() => {
    const q = studioPartSearch.trim().toLowerCase();
    return ROS_MODULE_LIST.filter((m) => {
      if (partCatalogFilter !== 'All' && m.category !== partCatalogFilter) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.shortName.toLowerCase().includes(q) ||
        m.partNumber.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q)
      );
    });
  }, [partCatalogFilter, studioPartSearch]);

  const articulatedJoints = useMemo(
    () => rosModules.filter((m) => m.enabled && m.jointType !== 'fixed'),
    [rosModules]
  );

  const studioFilteredModules = filteredCatalogModules;
  const inspectorScrollClass = fullStudio
    ? 'p-4 space-y-3.5 flex-1 min-h-0 overflow-y-auto'
    : 'p-4 space-y-3.5 max-h-[545px] overflow-y-auto';

  return (
    <section
      aria-label="AgriFarma Robot Studio & CAD Engineering Lab"
      className={
        fullStudio
          ? 'bg-white flex flex-col h-[calc(100vh-92px)] min-h-[640px] w-full overflow-hidden'
          : 'bg-white border border-emerald-900/12 rounded-xl overflow-hidden shadow-xs'
      }
    >
      {fullStudio && <ModelObservationReplay />}
      {fullStudio && <ModelVisionBench />}
      {/* Engineering Workbench Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 bg-[#14231C] text-white border-b border-emerald-900/30 shrink-0">
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => setStudioMode('snapgrid')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              studioMode === 'snapgrid'
                ? 'bg-emerald-500 text-slate-950'
                : 'text-emerald-100/80 hover:bg-white/10'
            }`}
          >
            <Grid3x3 className="w-3.5 h-3.5" />
            3D Snap-Grid Designer
          </button>
          <button
            type="button"
            onClick={() => setStudioMode('logic')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              studioMode === 'logic'
                ? 'bg-emerald-500 text-slate-950'
                : 'text-emerald-100/80 hover:bg-white/10'
            }`}
          >
            <Workflow className="w-3.5 h-3.5" />
            Main Assembly Nodes
          </button>
          <button
            type="button"
            onClick={() => setStudioMode('circuits')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              studioMode === 'circuits'
                ? 'bg-emerald-500 text-slate-950'
                : 'text-emerald-100/80 hover:bg-white/10'
            }`}
          >
            <CircuitBoard className="w-3.5 h-3.5" />
            Circuits & MechaCAD
          </button>
          <button
            type="button"
            onClick={() => setStudioMode('ros_cad')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              studioMode === 'ros_cad'
                ? 'bg-emerald-500 text-slate-950'
                : 'text-emerald-100/80 hover:bg-white/10'
            }`}
          >
            <Box className="w-3.5 h-3.5" />
            Parametric CAD & ROS URDF
          </button>
        </div>
        <div className="text-[11px] font-mono text-emerald-200/80 hidden md:block">
          Design · Verify · Wire · Program · Deploy
        </div>
      </div>

      {studioMode === 'snapgrid' && (
        <div className={fullStudio ? 'flex-1 min-h-0' : 'h-[680px]'}>
          <SnapGridBotBuilder
            onLogEvent={onLogEvent}
            onOpenLogicStudio={() => setStudioMode('logic')}
            onDeployToFarmWorld={onDeployCustomToFarm}
          />
        </div>
      )}

      {studioMode === 'logic' && (
        <div className={fullStudio ? 'flex-1 min-h-0' : 'h-[680px]'}>
          <RobotLogicStudioPanel
            onLogEvent={onLogEvent}
            onOpenSnapGridBuilder={() => setStudioMode('snapgrid')}
            onDeployToFarmWorld={onDeployCustomToFarm}
          />
        </div>
      )}

      {studioMode === 'circuits' && (
        <div className={fullStudio ? 'flex-1 min-h-0' : 'h-[680px]'}>
          <ElectronicsCircuitMechaCadPanel onLogEvent={onLogEvent} />
        </div>
      )}

      {studioMode === 'ros_cad' && (
      <>
      {/* Top CAD + ROS Engineering Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-emerald-900/10 bg-[#F8FAF8]">
        <div className="min-w-0 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-[#174D36] text-white flex items-center justify-center shrink-0">
            <Box className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[11px] font-semibold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-900">
                {isModularMode ? `ROS:${ROS_LOCOMOTION_META[rosLocomotion].shortLabel}` : activeMeta.code}
              </span>
              <input
                aria-label="Blueprint Name"
                type="text"
                value={blueprint.name}
                onChange={(e) =>
                  setBlueprint((prev) => ({ ...prev, name: e.target.value.slice(0, 48) }))
                }
                className="text-sm font-semibold text-slate-900 bg-white border border-slate-200 rounded-md px-2 py-0.5 focus:outline-none focus:border-emerald-600 min-w-[190px]"
              />
              <span className="text-xs text-slate-500 hidden sm:inline">
                · {rosPhysics.tfCount} TF links · {rosPhysics.dofCount} actuated joints
              </span>
            </div>
            <p className="text-[11px] text-slate-600 mt-1 tabular-nums flex flex-wrap items-center gap-x-2">
              <span>
                Envelope {cadSpecs.lengthMm} × {cadSpecs.widthMm} × {cadSpecs.heightMm} mm
              </span>
              <span aria-hidden="true">·</span>
              <span>Mass {(cadSpecs.totalMassG / 1000).toFixed(2)} kg</span>
              <span aria-hidden="true">·</span>
              <span>
                CoM ({cadSpecs.comMm.x}, {cadSpecs.comMm.y}, {cadSpecs.comMm.z}) mm
              </span>
              <span aria-hidden="true">·</span>
              <span
                className={
                  rosPhysics.isStaticallyStable ? 'text-emerald-700 font-medium' : 'text-rose-700 font-semibold'
                }
              >
                ZMP Margin {rosPhysics.staticMarginMm} mm ({rosPhysics.isStaticallyStable ? 'Stable' : 'Tip Risk'})
              </span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {savedNotice && (
            <span className="text-xs font-medium text-emerald-700 mr-1">{savedNotice}</span>
          )}
          <div className="flex items-center gap-0.5 rounded-lg border border-slate-200 bg-white p-0.5">
            <button
              type="button"
              onClick={handleUndo}
              disabled={historyCounts.undo === 0}
              title="Undo (Ctrl+Z)"
              aria-label="Undo edit"
              className="p-1.5 rounded text-slate-700 hover:bg-slate-100 disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={historyCounts.redo === 0}
              title="Redo (Ctrl+Y)"
              aria-label="Redo edit"
              className="p-1.5 rounded text-slate-700 hover:bg-slate-100 disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleCreateBlankRobot}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-800 flex items-center gap-1 cursor-pointer whitespace-nowrap"
            title="Start a brand-new blank robot chassis from scratch"
          >
            <Plus className="w-3.5 h-3.5 text-emerald-700" />
            <span>Blank Bot</span>
          </button>

          <button
            type="button"
            onClick={() => handleSaveBlueprintAndSync(true)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1 cursor-pointer whitespace-nowrap"
            title="Save active robot blueprint"
          >
            <Save className="w-3.5 h-3.5 text-emerald-700" />
            <span>Save</span>
          </button>

          {!fullStudio && onOpenFullStudio && (
            <button
              type="button"
              onClick={onOpenFullStudio}
              className="px-2.5 py-1.5 rounded-lg border border-sky-300 bg-sky-50 hover:bg-sky-100 text-xs font-semibold text-sky-900 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              title="Open full-screen 3-column Robot Building Studio"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Full Studio</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              ensureModularMode();
              setInspectorTab('rearrange');
            }}
            className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
              isModularMode && inspectorTab === 'rearrange'
                ? 'border-sky-300 bg-sky-50 text-sky-900 font-semibold'
                : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
            }`}
            title="Rearrange parts, chain TF links, and simulate real ROS physics"
          >
            <Wrench className="w-3.5 h-3.5 text-sky-700" />
            <span>{isModularMode ? 'ROS Modular' : 'Rearrange Bot'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              ensureModularMode();
              setInspectorTab('electrical');
            }}
            className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
              inspectorTab === 'electrical'
                ? 'border-amber-400 bg-amber-50 text-amber-900 font-semibold'
                : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
            }`}
            title="Build rover power bus, wiring schematic, wire gauge & safety protection"
          >
            <Zap className="w-3.5 h-3.5 text-amber-600" />
            <span>Electrical Studio</span>
          </button>

          <button
            type="button"
            onClick={() => setInspectorTab('checkout')}
            className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
              inspectorTab === 'checkout'
                ? 'border-emerald-500 bg-emerald-50 text-emerald-900 font-semibold'
                : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
            }`}
            title="Order parts, review cart, and pay for custom rover hardware"
          >
            <CreditCard className="w-3.5 h-3.5 text-emerald-700" />
            <span>Store &amp; Pay</span>
          </button>

          <button
            type="button"
            onClick={handleDuplicateBlueprint}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            title="Duplicate active CAD assembly as new revision"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Duplicate</span>
          </button>

          <div ref={exportMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setExportMenuOpen((v) => !v)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              title="Export ROS URDF, STL (3D Printing), STEP AP214 (CAD/CNC), or Spec JSON"
            >
              <Download className="w-3.5 h-3.5 text-emerald-700" />
              <span>Export URDF / STL / STEP</span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            </button>

            {exportMenuOpen && (
              <div className="absolute right-0 mt-1.5 w-76 rounded-xl border border-slate-200 bg-white shadow-xl z-30 p-2.5 space-y-2 text-xs">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Export Scope (mm · Z-Up)
                  </span>
                  <div className="flex items-center gap-0.5 bg-slate-100 p-0.5 rounded-md text-[10px]">
                    <button
                      type="button"
                      onClick={() => setExportScope('full_assembly')}
                      className={`px-1.5 py-0.5 rounded cursor-pointer ${
                        exportScope === 'full_assembly'
                          ? 'bg-white text-slate-900 font-semibold shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      Full Bot
                    </button>
                    <button
                      type="button"
                      onClick={() => setExportScope('selected_part')}
                      className={`px-1.5 py-0.5 rounded cursor-pointer ${
                        exportScope === 'selected_part'
                          ? 'bg-white text-slate-900 font-semibold shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      Selected Part
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={handleExportUrdfFile}
                    className="w-full px-2.5 py-2 rounded-lg border border-sky-200 bg-sky-50/40 hover:border-sky-500 hover:bg-sky-50 text-left flex items-start gap-2.5 cursor-pointer transition-colors"
                  >
                    <GitBranch className="w-4 h-4 text-sky-700 mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900">ROS URDF Model (.urdf)</div>
                      <div className="text-[10px] text-slate-500">
                        TF tree, inertia tensors, collisions &amp; joints for Gazebo/RViz2
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleExportGeometryFile('stl')}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 hover:border-emerald-500 hover:bg-emerald-50/60 text-left flex items-start gap-2.5 cursor-pointer transition-colors"
                  >
                    <Printer className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900">Binary STL (.stl)</div>
                      <div className="text-[10px] text-slate-500">
                        3D printing slicers (Prusa, Bambu, Cura) · mm
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleExportGeometryFile('step')}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 hover:border-sky-500 hover:bg-sky-50/60 text-left flex items-start gap-2.5 cursor-pointer transition-colors"
                  >
                    <FileCode2 className="w-4 h-4 text-sky-700 mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900">STEP AP214 (.step)</div>
                      <div className="text-[10px] text-slate-500">
                        ISO 10303-21 B-Rep for FreeCAD, Fusion, CNC
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={handleExportCadSpecJson}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-200 hover:border-slate-400 hover:bg-slate-50 text-left flex items-start gap-2.5 cursor-pointer transition-colors"
                  >
                    <FileSpreadsheet className="w-4 h-4 text-slate-600 mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900">ROS Physics &amp; BOM (.json)</div>
                      <div className="text-[10px] text-slate-500">
                        Inertia tensor, CoM, support hull &amp; bill of materials
                      </div>
                    </div>
                  </button>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleDeployToLiveFleet}
            className="px-3.5 py-1.5 rounded-lg bg-[#174D36] hover:bg-[#1f6246] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-xs"
            title="Spawn your custom rearranged robot into the live farm simulator & fleet telemetry"
          >
            <Rocket className="w-3.5 h-3.5" />
            <span>{sharedFleetSimulator ? 'Deploy to Fleet' : 'Save & Apply'}</span>
          </button>
        </div>
      </div>

      {/* Main Studio Workspace (3-column IDE when fullStudio, 2-column card when embedded) */}
      <div
        className={
          fullStudio
            ? 'flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden'
            : 'grid grid-cols-1 lg:grid-cols-12 items-stretch'
        }
      >
        {/* Left Studio Dock: Parts & ICs Palette, Templates & Saved Library, Materials & Dimensions */}
        {fullStudio && (
          <aside className="lg:w-[300px] xl:w-[320px] shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200 bg-[#F8FAF8] flex flex-col min-h-0 max-h-[320px] lg:max-h-none">
            <div className="p-2 border-b border-slate-200 bg-white">
              <div className="grid grid-cols-3 gap-1 p-1 bg-[#F2F6F3] rounded-lg text-[11px]">
                {(
                  [
                    { id: 'parts', label: 'Parts & ICs' },
                    { id: 'kits', label: 'Kits & Bots' },
                    { id: 'materials', label: 'Finish' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setStudioLeftTab(t.id)}
                    className={`py-1.5 px-2 rounded-md font-medium cursor-pointer whitespace-nowrap transition-colors ${
                      studioLeftTab === t.id
                        ? 'bg-white text-emerald-900 shadow-xs font-semibold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3">
              {studioLeftTab === 'parts' && (
                <>
                  <input
                    type="text"
                    aria-label="Filter robot parts and ICs"
                    value={studioPartSearch}
                    onChange={(e) => setStudioPartSearch(e.target.value)}
                    placeholder="Filter wheels, ICs, LiDAR, arms..."
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-600"
                  />

                  <div className="flex flex-wrap gap-1">
                    {(
                      [
                        'All',
                        'Drivetrain',
                        'Structure',
                        'Power & Compute',
                        'Electronics & ICs',
                        'Perception',
                        'Actuators & Payload',
                      ] as const
                    ).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setPartCatalogFilter(cat)}
                        className={`px-2 py-1 rounded text-[10px] font-medium cursor-pointer whitespace-nowrap border ${
                          partCatalogFilter === cat
                            ? 'border-emerald-600 bg-emerald-50 text-emerald-900 font-semibold'
                            : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                        }`}
                      >
                        {cat === 'Actuators & Payload'
                          ? 'Actuators'
                          : cat === 'Electronics & ICs'
                          ? 'ICs'
                          : cat === 'Power & Compute'
                          ? 'Power'
                          : cat}
                      </button>
                    ))}
                  </div>

                  <div className="space-y-1.5">
                    {studioFilteredModules.map((spec) => (
                      <div
                        key={spec.id}
                        className="p-2 rounded-lg border border-slate-200 bg-white flex items-center justify-between gap-2 text-[11px]"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">
                            {spec.shortName}
                          </div>
                          <div className="text-[10px] text-slate-500 truncate">
                            {spec.category} · {Math.round(spec.massKg * 1000)}g · {spec.defaultJointType}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              ensureModularMode();
                              handleAddRosModule(spec.id, 'base_link');
                              setInspectorTab('rearrange');
                            }}
                            title={`Mount ${spec.shortName} onto base_link`}
                            className="px-2 py-1 rounded bg-[#174D36] hover:bg-[#1f6246] text-white text-[10px] font-semibold cursor-pointer whitespace-nowrap"
                          >
                            + Base
                          </button>
                          {selectedRosModule && (
                            <button
                              type="button"
                              onClick={() => {
                                ensureModularMode();
                                handleAddRosModule(spec.id, selectedRosModule.linkName);
                                setInspectorTab('rearrange');
                              }}
                              title={`Attach onto ${selectedRosModule.linkName}`}
                              className="px-1.5 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white text-[10px] font-semibold cursor-pointer whitespace-nowrap"
                            >
                              + Child
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {studioLeftTab === 'kits' && (
                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={handleCreateBlankRobot}
                    className="w-full py-2 px-3 rounded-lg border border-dashed border-emerald-600 bg-emerald-50/60 hover:bg-emerald-100/70 text-emerald-900 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New Blank Modular Chassis</span>
                  </button>

                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-slate-700">
                      ROS Robot Architectures (7)
                    </div>
                    {ROS_PRESET_CARDS.map((card) => (
                      <button
                        key={card.id}
                        type="button"
                        onClick={() => handleLoadRosPreset(card.id)}
                        className="w-full p-2 rounded-lg border border-slate-200 hover:border-sky-500 bg-white text-left cursor-pointer transition-colors"
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-xs font-semibold text-slate-900 truncate">
                            {card.name}
                          </span>
                          <span className="font-mono text-[9.5px] text-sky-700 shrink-0">
                            {card.badge}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-500 mt-0.5 line-clamp-2">
                          {card.desc}
                        </p>
                      </button>
                    ))}
                  </div>

                  <div className="space-y-1.5 pt-2 border-t border-slate-200">
                    <div className="text-[11px] font-semibold text-amber-900 flex items-center gap-1">
                      <Zap className="w-3.5 h-3.5 text-amber-600" />
                      <span>Electrical Rover Studio Kits (4)</span>
                    </div>
                    {ELECTRICAL_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleLoadElectricalPreset(preset.id)}
                        className="w-full p-2 rounded-lg border border-amber-200/80 hover:border-amber-500 bg-amber-50/30 text-left cursor-pointer transition-colors"
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-xs font-semibold text-slate-900 truncate">
                            {preset.name}
                          </span>
                          <span className="font-mono text-[9.5px] font-semibold text-amber-800 shrink-0">
                            {preset.busVoltage}V DC
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-600 mt-0.5 line-clamp-2">
                          {preset.summary}
                        </p>
                      </button>
                    ))}
                  </div>

                  <div className="space-y-1.5 pt-2 border-t border-slate-200">
                    <div className="text-[11px] font-semibold text-slate-700">
                      Saved Blueprints ({library.length})
                    </div>
                    {library.map((item) => {
                      const normItem = normalizeBlueprintRosFields(item);
                      const isActive = normItem.id === blueprint.id;
                      return (
                        <div
                          key={normItem.id}
                          onClick={() => {
                            setBlueprint(normItem);
                            setSelectedRosInstanceId(normItem.rosModules?.[0]?.instanceId ?? '');
                          }}
                          className={`px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-2 cursor-pointer text-xs ${
                            isActive
                              ? 'border-emerald-600 bg-emerald-50'
                              : 'border-slate-200 bg-white hover:border-slate-300'
                          }`}
                        >
                          <span className="truncate font-medium text-slate-900">{normItem.name}</span>
                          {library.length > 1 && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteSavedBlueprint(normItem.id);
                              }}
                              className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {studioLeftTab === 'materials' && (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-slate-700">
                      Chassis Material
                    </div>
                    <div className="grid grid-cols-1 gap-1.5">
                      {CAD_FINISH_PALETTE.map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setBlueprint((prev) => ({ ...prev, chassisFinish: f.id }))}
                          className={`px-2.5 py-2 rounded-lg border text-left cursor-pointer flex items-center justify-between ${
                            blueprint.chassisFinish === f.id
                              ? 'border-emerald-600 bg-emerald-50/70'
                              : 'border-slate-200 bg-white hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-center gap-2 text-xs font-medium text-slate-900">
                            <span
                              className="w-3 h-3 rounded-sm border border-black/15 shrink-0"
                              style={{ backgroundColor: f.swatch }}
                            />
                            <span>{f.label}</span>
                          </div>
                          <span className="text-[10px] text-slate-500">{f.spec}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5 pt-2 border-t border-slate-200">
                    <div className="text-[11px] font-semibold text-slate-700">Accent Trim</div>
                    <div className="flex flex-wrap gap-2">
                      {CAD_ACCENT_SWATCHES.map((sw) => (
                        <button
                          key={sw.hex}
                          type="button"
                          title={sw.label}
                          onClick={() => setBlueprint((prev) => ({ ...prev, accentHex: sw.hex }))}
                          className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                            blueprint.accentHex === sw.hex
                              ? 'border-slate-900 scale-110'
                              : 'border-white shadow-xs'
                          }`}
                          style={{ backgroundColor: sw.hex }}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-slate-200 text-[11px]">
                    <div className="font-semibold text-slate-700">Parametric Envelope</div>
                    <label className="block">
                      <div className="flex justify-between text-slate-600">
                        <span>Length Scale</span>
                        <span className="font-mono tabular-nums">{blueprint.lengthScalePct}%</span>
                      </div>
                      <input
                        type="range"
                        min={85}
                        max={125}
                        value={blueprint.lengthScalePct}
                        onChange={(e) =>
                          setBlueprint((p) => ({ ...p, lengthScalePct: Number(e.target.value) }))
                        }
                        className="w-full accent-[#174D36] cursor-pointer"
                      />
                    </label>
                    <label className="block">
                      <div className="flex justify-between text-slate-600">
                        <span>Track Width</span>
                        <span className="font-mono tabular-nums">{blueprint.widthMm} mm</span>
                      </div>
                      <input
                        type="range"
                        min={156}
                        max={490}
                        value={blueprint.widthMm}
                        onChange={(e) =>
                          setBlueprint((p) => ({ ...p, widthMm: Number(e.target.value) }))
                        }
                        className="w-full accent-[#174D36] cursor-pointer"
                      />
                    </label>
                    <label className="block">
                      <div className="flex justify-between text-slate-600">
                        <span>Deck Clearance</span>
                        <span className="font-mono tabular-nums">{blueprint.clearanceMm} mm</span>
                      </div>
                      <input
                        type="range"
                        min={70}
                        max={260}
                        value={blueprint.clearanceMm}
                        onChange={(e) =>
                          setBlueprint((p) => ({ ...p, clearanceMm: Number(e.target.value) }))
                        }
                        className="w-full accent-[#174D36] cursor-pointer"
                      />
                    </label>
                  </div>
                </div>
              )}
            </div>
          </aside>
        )}

        {/* Center: Isolated Three.js CAD & Physics Sandbox Viewport */}
        <div
          className={
            fullStudio
              ? 'flex-1 relative min-h-[420px] bg-[#111822] flex flex-col overflow-hidden'
              : 'lg:col-span-7 relative min-h-[540px] lg:min-h-[600px] bg-[#111822] border-b lg:border-b-0 lg:border-r border-emerald-900/12'
          }
        >
          <div className={fullStudio ? 'relative flex-1 min-h-0 w-full' : 'absolute inset-0 w-full h-full'}>
            {/* Isolated WebGL canvas mount node (zero React children) */}
            <div ref={mountRef} className="absolute inset-0 w-full h-full touch-none" />

          {webglError && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#111822] p-6 text-center text-white">
              <div className="max-w-sm space-y-2">
                <div className="text-sm font-semibold">3D CAD Viewport Fallback</div>
                <p className="text-xs text-slate-300">{webglError}</p>
              </div>
            </div>
          )}

          {/* Top-left CAD/ROS Selection & Physics Status Pill-Free Overlay */}
          {!webglError && (
            <div className="pointer-events-none absolute top-3 left-3 z-10 rounded-lg border border-white/15 bg-[#0c131c]/92 px-3 py-2 text-white shadow-md max-w-[54%]">
              <div className="text-[11px] font-semibold text-sky-300 truncate">
                {isModularMode
                  ? hoveredRosModule
                    ? `${hoveredRosModule.linkName} · ${hoveredRosModule.label}`
                    : selectedRosModule
                    ? `${selectedRosModule.linkName} · ${selectedRosModule.label}`
                    : 'ROS Modular Assembly'
                  : hoveredFeatureSpec
                  ? `${hoveredFeatureSpec.partNumber} · ${hoveredFeatureSpec.name}`
                  : `${activeFeatureSpec.partNumber} · ${activeFeatureSpec.name}`}
              </div>
              <div className="text-[10px] text-slate-300 truncate">
                {sandboxActive
                  ? `ROS Sandbox (${ROS_SANDBOX_TERRAINS[sandboxTerrain].label}) · v=${sandboxHudState.vxMps.toFixed(
                      2
                    )} m/s · ZMP ${sandboxHudState.zmpMarginMm}mm${
                      sandboxHudState.tippedOver ? ' · TIP HAZARD' : ''
                    }`
                  : nextWeedingPart
                  ? `Next socket: Step ${nextWeedingPart.step} (${nextWeedingPart.shortName})`
                  : isModularMode
                  ? `Izz=${rosPhysics.inertiaTensorKgM2.izz} kg·m² · Climb ≤${rosPhysics.maxClimbSlopeDeg}° · Click 3D part`
                  : `${activeFeatureSpec.dimensionsMm} · Click 3D sub-assembly to inspect`}
              </div>
            </div>
          )}

          {/* Top-right CAD Render Mode & ROS Frame Toolbar */}
          {!webglError && (
            <div className="absolute top-3 right-3 z-10 flex flex-wrap items-center justify-end gap-1.5 max-w-[45%]">
              <div className="flex items-center gap-0.5 rounded-lg border border-white/15 bg-[#0c131c]/94 p-0.5 text-[10px]">
                {(['shaded', 'edges', 'wireframe', 'xray'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setRenderMode(m)}
                    className={`px-2 py-1 rounded capitalize font-medium cursor-pointer whitespace-nowrap ${
                      renderMode === m
                        ? 'bg-sky-500 text-slate-950 font-semibold'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {m === 'xray' ? 'X-Ray' : m}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 rounded-lg border border-white/15 bg-[#0c131c]/94 p-0.5 text-[10px]">
                <button
                  type="button"
                  onClick={() =>
                    setEnvMode((e) => (e === 'cad_studio' ? 'workbench' : 'cad_studio'))
                  }
                  className={`px-2 py-1 rounded flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                    envMode === 'cad_studio'
                      ? 'bg-emerald-500 text-slate-950 font-semibold'
                      : 'text-slate-200 hover:text-white'
                  }`}
                  title="Switch between CAD Precision Grid and Machine Shop Workbench"
                >
                  <Grid3x3 className="w-3 h-3" />
                  <span>{envMode === 'cad_studio' ? 'CAD Grid' : 'Bench'}</span>
                </button>
                {isModularMode && (
                  <button
                    type="button"
                    onClick={() => setShowTfFrames((v) => !v)}
                    className={`px-2 py-1 rounded flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                      showTfFrames
                        ? 'bg-sky-500 text-slate-950 font-semibold'
                        : 'text-slate-300 hover:text-white'
                    }`}
                    title="Toggle ROS /tf XYZ coordinate triads on robot links"
                  >
                    <GitBranch className="w-3 h-3" />
                    <span>TF</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowDimsAndCom((v) => !v)}
                  className={`px-2 py-1 rounded flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                    showDimsAndCom
                      ? 'bg-amber-400 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                  title="Toggle 3D Bounding Box, Center-of-Mass & Support Hull"
                >
                  <Maximize2 className="w-3 h-3" />
                  <span>CoM</span>
                </button>
                <button
                  type="button"
                  onClick={() => setOrthoView((v) => !v)}
                  className={`px-2 py-1 rounded cursor-pointer whitespace-nowrap ${
                    orthoView
                      ? 'bg-sky-500 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                  title="Toggle narrow-FOV tele-orthographic CAD projection"
                >
                  {orthoView ? 'Ortho' : 'Persp'}
                </button>
              </div>
            </div>
          )}

          {/* Bottom Unified CAD & ROS Sandbox Control Dock */}
          {!webglError && (
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 w-[min(670px,calc(100%-1.5rem))] rounded-xl border border-white/15 bg-[#0c131c]/94 px-3 py-2 text-white shadow-xl flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const next = !sandboxActive;
                    setSandboxActive(next);
                    if (next) {
                      sandboxPhysicsStateRef.current = createInitialRosSandboxState();
                      setSandboxHudState(sandboxPhysicsStateRef.current);
                      setExplodeFactor(0);
                      setInspectorTab('physics');
                      onLogRef.current?.(
                        `[ROS Gazebo Sandbox] Physics test-drive armed (${ROS_LOCOMOTION_META[rosLocomotion].rosController}). Use WASD /cmd_vel controls.`
                      );
                    }
                  }}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                    sandboxActive
                      ? 'bg-sky-500 text-slate-950 font-semibold'
                      : 'bg-white/10 hover:bg-white/15 text-slate-100'
                  }`}
                  title="Toggle real-time 60Hz ROS physics test-drive sandbox (WASD or /cmd_vel)"
                >
                  <Gamepad2 className="w-3.5 h-3.5" />
                  <span>{sandboxActive ? 'Sandbox Live' : 'ROS Drive'}</span>
                </button>

                <label className="flex items-center gap-1.5 text-[11px] text-slate-200">
                  <Layers className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span className="hidden sm:inline">Explode</span>
                  <input
                    aria-label="CAD Exploded View"
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={explodeFactor}
                    onChange={(e) => setExplodeFactor(Number(e.target.value))}
                    className="w-16 accent-sky-400 cursor-pointer"
                  />
                  <span className="font-mono tabular-nums text-[10px] w-7 text-right">
                    {Math.round(explodeFactor * 100)}%
                  </span>
                </label>

                <button
                  type="button"
                  onClick={() => setSpinDriveActive((v) => !v)}
                  className={`px-2 py-1 rounded-md text-[11px] font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                    spinDriveActive
                      ? 'bg-emerald-500 text-slate-950 font-semibold'
                      : 'bg-white/10 hover:bg-white/15 text-slate-100'
                  }`}
                >
                  {spinDriveActive ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                  <span>Bench Spin</span>
                </button>

                <button
                  type="button"
                  onClick={() => setTestPayloadActive((v) => !v)}
                  className={`px-2 py-1 rounded-md text-[11px] font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                    testPayloadActive
                      ? 'bg-amber-400 text-slate-950 font-semibold'
                      : 'bg-white/10 hover:bg-white/15 text-slate-100'
                  }`}
                >
                  <Compass className="w-3 h-3" />
                  <span>Actuators</span>
                </button>
              </div>

              <div className="flex items-center gap-1 bg-white/8 p-0.5 rounded-lg text-[10px]">
                {(['iso', 'top', 'front', 'side'] as const).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleSelectCameraPreset(preset)}
                    className={`px-2 py-1 rounded uppercase font-medium cursor-pointer whitespace-nowrap ${
                      cameraPreset === preset
                        ? 'bg-sky-500 text-slate-950 font-semibold'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          )}
          </div>

          {fullStudio && (
            <div className="bg-[#0c131c] border-t border-white/10 px-4 py-1.5 text-[11px] font-mono tabular-nums text-slate-300 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 shrink-0">
              <span>
                Mass {rosPhysics.totalMassKg.toFixed(2)} kg · Envelope {cadSpecs.lengthMm}×
                {cadSpecs.widthMm}×{cadSpecs.heightMm} mm
              </span>
              <span>
                CoM ({rosPhysics.comMm.x}, {rosPhysics.comMm.y}, {rosPhysics.comMm.z}) mm · Climb ≤
                {rosPhysics.maxClimbSlopeDeg}°
              </span>
              <span
                className={
                  rosPhysics.isStaticallyStable ? 'text-emerald-300' : 'text-rose-300'
                }
              >
                ZMP {rosPhysics.staticMarginMm} mm · {rosPhysics.batteryWh}Wh /{' '}
                {rosPhysics.estRuntimeMin}m runtime
              </span>
            </div>
          )}
        </div>

        {/* Right: ROS Engineering Inspector Workbench */}
        <div
          className={
            fullStudio
              ? 'lg:w-[410px] xl:w-[440px] shrink-0 border-t lg:border-t-0 lg:border-l border-slate-200 flex flex-col min-h-0 bg-white'
              : 'lg:col-span-5 flex flex-col justify-between bg-white'
          }
        >
          <div className="flex items-center justify-between gap-2 px-3 pt-3 pb-2.5 border-b border-slate-100 overflow-x-auto">
            <div className="flex items-center gap-1 p-1 bg-[#F2F6F3] border border-emerald-900/10 rounded-lg">
              <button
                type="button"
                onClick={() => setInspectorTab('archetypes')}
                className={`px-2 py-1.5 rounded-md text-[11px] font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors ${
                  inspectorTab === 'archetypes'
                    ? 'bg-white text-emerald-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Bots</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  ensureModularMode();
                  setInspectorTab('rearrange');
                }}
                className={`px-2 py-1.5 rounded-md text-[11px] font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors ${
                  inspectorTab === 'rearrange'
                    ? 'bg-white text-emerald-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Move3d className="w-3.5 h-3.5" />
                <span>Rearrange ({rosModules.filter((m) => m.enabled).length})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  ensureModularMode();
                  setInspectorTab('electrical');
                }}
                className={`px-2 py-1.5 rounded-md text-[11px] font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors ${
                  inspectorTab === 'electrical'
                    ? 'bg-white text-amber-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Zap className="w-3.5 h-3.5 text-amber-600" />
                <span>Electrical</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  ensureModularMode();
                  setInspectorTab('electronics');
                }}
                className={`px-2 py-1.5 rounded-md text-[11px] font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors ${
                  inspectorTab === 'electronics'
                    ? 'bg-white text-emerald-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <CircuitBoard className="w-3.5 h-3.5 text-sky-700" />
                <span>Electronics &amp; ICs</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  ensureModularMode();
                  setInspectorTab('physics');
                }}
                className={`px-2 py-1.5 rounded-md text-[11px] font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors ${
                  inspectorTab === 'physics'
                    ? 'bg-white text-emerald-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Activity className="w-3.5 h-3.5" />
                <span>ROS Physics</span>
              </button>
              <button
                type="button"
                onClick={() => setInspectorTab('tree')}
                className={`px-2 py-1.5 rounded-md text-[11px] font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors ${
                  inspectorTab === 'tree'
                    ? 'bg-white text-emerald-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Cpu className="w-3.5 h-3.5" />
                <span>CAD Tree</span>
              </button>
              <button
                type="button"
                onClick={() => setInspectorTab('bom')}
                className={`px-2 py-1.5 rounded-md text-[11px] font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors ${
                  inspectorTab === 'bom'
                    ? 'bg-white text-emerald-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>URDF / BOM</span>
              </button>
              <button
                type="button"
                onClick={() => setInspectorTab('checkout')}
                className={`px-2 py-1.5 rounded-md text-[11px] font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors ${
                  inspectorTab === 'checkout'
                    ? 'bg-white text-emerald-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <CreditCard className="w-3.5 h-3.5 text-emerald-700" />
                <span>Store &amp; Pay</span>
              </button>
              <button
                type="button"
                onClick={() => setInspectorTab('ros-bridge')}
                className={`px-2 py-1.5 rounded-md text-[11px] font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors ${
                  inspectorTab === 'ros-bridge'
                    ? 'bg-white text-emerald-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Radio className="w-3.5 h-3.5 text-emerald-600" />
                <span>ROS Bridge</span>
              </button>
            </div>
          </div>

          {inspectorTab === 'electrical' && (
            <ElectricalRoverStudioPanel
              rosModules={rosModules}
              busVoltage={busVoltage}
              onChangeBusVoltage={setBusVoltage}
              onLoadElectricalPreset={handleLoadElectricalPreset}
              onAddModule={handleAddRosModule}
              onRemoveModule={handleDeleteRosModule}
              onFocusModule={(id) => {
                setSelectedRosInstanceId(id);
                handleFocusFeature(id);
              }}
              onSendBuildToCheckout={handleSendBuildToCheckout}
              fullStudio={fullStudio}
            />
          )}

          {inspectorTab === 'electronics' && (
            <RoverElectronicsBenchPanel
              rosModules={rosModules}
              onAddModule={handleAddRosModule}
              onRemoveModule={handleDeleteRosModule}
              onFocusModule={(id) => {
                setSelectedRosInstanceId(id);
                handleFocusFeature(id);
              }}
              onApplyElectronicsKit={handleApplyElectronicsKit}
              fullStudio={fullStudio}
            />
          )}

          {inspectorTab === 'checkout' && (
            <HardwareCheckoutPanel
              roverName={blueprint.name}
              rosModules={rosModules}
              externalCartTrigger={checkoutTrigger}
              onLogEvent={onLogEvent}
              fullStudio={fullStudio}
            />
          )}

          {inspectorTab === 'ros-bridge' && (
            <div className={inspectorScrollClass}>
              <RosBridgeConnectorPanel onLogEvent={onLogEvent} />
            </div>
          )}

          {/* TAB 1: ROBOT ARCHITECTURES, ROS LOCOMOTION KITS & SAVED LIBRARY */}
          {inspectorTab === 'archetypes' && (
            <div className={inspectorScrollClass}>
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    ROS Modular Robot Kits (Real Physics &amp; URDF)
                  </h4>
                  <span className="text-[11px] text-sky-700 font-semibold">7 Locomotions</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {ROS_PRESET_CARDS.map((card) => (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => handleLoadRosPreset(card.id)}
                      className="p-2.5 rounded-xl border border-slate-200 hover:border-sky-500 hover:bg-sky-50/50 text-left transition-all cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-xs font-semibold text-slate-900 truncate">
                          {card.name}
                        </span>
                        <span className="font-mono text-[9px] px-1.5 py-0.5 rounded bg-sky-100 text-sky-900 shrink-0">
                          {card.badge}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-600 mt-1 leading-snug">{card.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Parametric Field CAD Templates
                  </h4>
                  <span className="text-[11px] text-emerald-700 font-medium">5 Templates</span>
                </div>
                <div className="grid grid-cols-1 gap-1.5">
                  {BOT_ARCHETYPE_LIST.map((arch) => {
                    const isSelected = !isModularMode && blueprint.archetype === arch.id;
                    return (
                      <button
                        key={arch.id}
                        type="button"
                        onClick={() => handleSwitchArchetype(arch.id)}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                          isSelected
                            ? 'border-emerald-600 bg-emerald-50/75 shadow-xs'
                            : 'border-slate-200 hover:border-slate-300 bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                              {arch.code}
                            </span>
                            <span className="text-xs font-semibold text-slate-900 truncate">
                              {arch.name}
                            </span>
                          </div>
                          <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600 shrink-0">
                            {arch.domain}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Saved Blueprints Library */}
              <div className="pt-2 border-t border-slate-100 space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <FolderOpen className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Saved Robot Blueprints ({library.length})</span>
                  </h4>
                  <button
                    type="button"
                    onClick={() => handleSaveBlueprintAndSync(false)}
                    className="text-[11px] font-semibold text-emerald-700 hover:text-emerald-900 flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Save Current</span>
                  </button>
                </div>

                <div className="space-y-1.5 max-h-[150px] overflow-y-auto pr-1">
                  {library.map((item) => {
                    const normItem = normalizeBlueprintRosFields(item);
                    const meta = BOT_ARCHETYPES[normItem.archetype];
                    const isActive = normItem.id === blueprint.id;
                    return (
                      <div
                        key={normItem.id}
                        onClick={() => {
                          setBlueprint(normItem);
                          setSelectedFeatureId(meta.features[0].id);
                          setSelectedRosInstanceId(normItem.rosModules?.[0]?.instanceId ?? '');
                        }}
                        className={`px-2.5 py-2 rounded-lg border flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                          isActive
                            ? 'border-emerald-500 bg-emerald-50/70'
                            : 'border-slate-200 hover:border-slate-300 bg-white'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-900 truncate">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: normItem.accentHex }}
                            />
                            <span className="truncate">{normItem.name}</span>
                          </div>
                          <div className="text-[10px] text-slate-500 truncate">
                            {normItem.customAssemblyActive
                              ? `${ROS_LOCOMOTION_META[normItem.rosLocomotion ?? 'differential_4wd'].shortLabel} · ${(normItem.rosModules ?? []).length} modules`
                              : `${meta.code} · ${meta.shortName}`}
                          </div>
                        </div>
                        {library.length > 1 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteSavedBlueprint(normItem.id);
                            }}
                            title="Delete saved blueprint"
                            className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: ROS MODULAR REARRANGEMENT, TF LINK PARENTING & PART CATALOG */}
          {inspectorTab === 'rearrange' && (
            <div className={inspectorScrollClass}>
              {/* Locomotion Kinematics Selector */}
              <div className="rounded-lg border border-sky-200 bg-sky-50/50 p-2.5 space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-slate-900">ROS Kinematics Controller</span>
                  <span className="font-mono text-[10px] text-sky-800">
                    {ROS_LOCOMOTION_META[rosLocomotion].rosController}
                  </span>
                </div>
                <select
                  aria-label="ROS Locomotion Type"
                  value={rosLocomotion}
                  onChange={(e) => {
                    const nextLoc = e.target.value as RosLocomotionType;
                    setBlueprint((prev) => ({
                      ...normalizeBlueprintRosFields(prev),
                      customAssemblyActive: true,
                      rosLocomotion: nextLoc,
                    }));
                  }}
                  className="w-full text-xs bg-white border border-slate-200 rounded-md px-2 py-1.5 text-slate-900 font-medium focus:outline-none focus:border-sky-500"
                >
                  {Object.values(ROS_LOCOMOTION_META).map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.label} ({loc.holonomic ? 'Holonomic X/Y/Yaw' : 'Non-Holonomic'})
                    </option>
                  ))}
                </select>
                <div className="text-[10px] text-slate-600">
                  {ROS_LOCOMOTION_META[rosLocomotion].tagline}
                </div>
              </div>

              {/* Quick Stability Diagnostic Strip */}
              <div
                className={`rounded-lg border px-2.5 py-2 text-[11px] flex items-center justify-between gap-2 ${
                  rosPhysics.isStaticallyStable
                    ? 'border-emerald-200 bg-emerald-50/60 text-emerald-900'
                    : 'border-rose-300 bg-rose-50 text-rose-900'
                }`}
              >
                <div className="min-w-0 flex items-center gap-1.5">
                  {rosPhysics.isStaticallyStable ? (
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                  )}
                  <span className="truncate font-medium">
                    {rosPhysics.stabilityIssue ??
                      `CoM Margin ${rosPhysics.staticMarginMm}mm · Max Climb ${rosPhysics.maxClimbSlopeDeg}°`}
                  </span>
                </div>
                <span className="font-mono text-[10px] shrink-0">
                  {rosPhysics.totalMassKg.toFixed(2)}kg
                </span>
              </div>

              {/* Active Placed TF Modules List */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                  <span>Mounted TF Tree Modules ({rosModules.length})</span>
                  <span className="text-[10px] font-normal text-slate-500">
                    Click part to rearrange X/Y/Z
                  </span>
                </div>
                <div className="max-h-[135px] overflow-y-auto space-y-1 pr-1">
                  {rosModules.map((modItem) => {
                    const isSel = selectedRosModule?.instanceId === modItem.instanceId;
                    const spec = ROS_MODULE_CATALOG[modItem.moduleId];
                    return (
                      <div
                        key={modItem.instanceId}
                        onClick={() => setSelectedRosInstanceId(modItem.instanceId)}
                        className={`px-2 py-1.5 rounded-lg border flex items-center justify-between gap-2 cursor-pointer text-xs transition-colors ${
                          isSel
                            ? 'border-sky-500 bg-sky-50/70'
                            : 'border-slate-200 hover:border-slate-300 bg-white'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 truncate flex items-center gap-1.5">
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: spec?.defaultColorHex ?? '#64748b' }}
                            />
                            <span className="truncate">{modItem.label}</span>
                          </div>
                          <div className="text-[10px] font-mono text-slate-500 truncate">
                            {modItem.parentLink} → {modItem.linkName} ({modItem.poseMm.x},{' '}
                            {modItem.poseMm.y}, {modItem.poseMm.z}mm)
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleMirrorTwinRosModule(modItem.instanceId);
                            }}
                            title="Clone symmetric L/R twin (Y = -Y)"
                            className="px-1.5 py-0.5 rounded border border-slate-200 text-[10px] text-slate-600 hover:bg-slate-100 cursor-pointer"
                          >
                            Mirror
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleUpdateRosModule(modItem.instanceId, (c) => ({
                                ...c,
                                enabled: !c.enabled,
                              }));
                            }}
                            title={modItem.enabled ? 'Disable part' : 'Enable part'}
                            className="p-1 rounded text-slate-500 hover:bg-slate-100 cursor-pointer"
                          >
                            {modItem.enabled ? (
                              <Eye className="w-3 h-3 text-emerald-700" />
                            ) : (
                              <EyeOff className="w-3 h-3 text-slate-400" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteRosModule(modItem.instanceId);
                            }}
                            title="Delete module"
                            className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Selected Module 6-DOF Pose & TF Joint Editor */}
              {selectedRosModule && (
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <input
                      aria-label="Module Label"
                      type="text"
                      value={selectedRosModule.label}
                      onChange={(e) =>
                        handleUpdateRosModule(selectedRosModule.instanceId, (c) => ({
                          ...c,
                          label: e.target.value.slice(0, 34),
                        }))
                      }
                      className="text-xs font-semibold text-slate-900 bg-white border border-slate-200 rounded px-2 py-0.5 flex-1 min-w-0"
                    />
                    <button
                      type="button"
                      onClick={() => handleFocusFeature(selectedRosModule.instanceId)}
                      className="text-[11px] font-semibold text-sky-700 hover:text-sky-900 cursor-pointer shrink-0"
                    >
                      Focus 3D
                    </button>
                  </div>

                  {/* Quick Alignment & Symmetry Actions */}
                  <div className="flex flex-wrap items-center gap-1 text-[10px]">
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateRosModule(selectedRosModule.instanceId, (c) => ({
                          ...c,
                          poseMm: { ...c.poseMm, x: 0 },
                        }))
                      }
                      className="px-2 py-0.5 rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer"
                    >
                      Center X=0
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateRosModule(selectedRosModule.instanceId, (c) => ({
                          ...c,
                          poseMm: { ...c.poseMm, y: 0 },
                        }))
                      }
                      className="px-2 py-0.5 rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer"
                    >
                      Center Y=0
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateRosModule(selectedRosModule.instanceId, (c) => ({
                          ...c,
                          poseMm: { ...c.poseMm, rollDeg: 0, pitchDeg: 0, yawDeg: 0 },
                        }))
                      }
                      className="px-2 py-0.5 rounded border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 cursor-pointer"
                    >
                      Zero Angles
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMirrorTwinRosModule(selectedRosModule.instanceId)}
                      className="px-2 py-0.5 rounded border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-800 font-medium cursor-pointer"
                    >
                      Mirror L/R
                    </button>
                  </div>

                  {/* XYZ Position Sliders (ROS REP-103: +X Fwd, +Y Left, +Z Up) */}
                  <div className="grid grid-cols-1 gap-1.5 text-[11px]">
                    {(
                      [
                        { key: 'x', label: 'X Fwd/Aft', min: -350, max: 350 },
                        { key: 'y', label: 'Y Left/Right', min: -280, max: 280 },
                        { key: 'z', label: 'Z Elevation', min: 15, max: 360 },
                      ] as const
                    ).map((axis) => (
                      <div key={axis.key} className="flex items-center gap-2">
                        <span className="w-20 text-slate-600 shrink-0">{axis.label}</span>
                        <input
                          type="range"
                          min={axis.min}
                          max={axis.max}
                          step={5}
                          value={selectedRosModule.poseMm[axis.key]}
                          onChange={(e) => {
                            const v = Number(e.target.value);
                            handleUpdateRosModule(selectedRosModule.instanceId, (c) => ({
                              ...c,
                              poseMm: { ...c.poseMm, [axis.key]: v },
                            }));
                          }}
                          className="flex-1 accent-sky-600 cursor-pointer"
                        />
                        <span className="font-mono tabular-nums w-12 text-right text-slate-900 font-medium">
                          {selectedRosModule.poseMm[axis.key]}mm
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Orientation + Scale + Parent Link + Joint Type */}
                  <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                    <label className="block">
                      <span className="text-slate-500">Pitch ({selectedRosModule.poseMm.pitchDeg}°)</span>
                      <input
                        type="range"
                        min={-180}
                        max={180}
                        step={5}
                        value={selectedRosModule.poseMm.pitchDeg}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          handleUpdateRosModule(selectedRosModule.instanceId, (c) => ({
                            ...c,
                            poseMm: { ...c.poseMm, pitchDeg: v },
                          }));
                        }}
                        className="w-full accent-emerald-700 cursor-pointer"
                      />
                    </label>
                    <label className="block">
                      <span className="text-slate-500">Yaw ({selectedRosModule.poseMm.yawDeg}°)</span>
                      <input
                        type="range"
                        min={-180}
                        max={180}
                        step={5}
                        value={selectedRosModule.poseMm.yawDeg}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          handleUpdateRosModule(selectedRosModule.instanceId, (c) => ({
                            ...c,
                            poseMm: { ...c.poseMm, yawDeg: v },
                          }));
                        }}
                        className="w-full accent-emerald-700 cursor-pointer"
                      />
                    </label>
                    <label className="block">
                      <span className="text-slate-500">Scale ({Math.round(selectedRosModule.scale * 100)}%)</span>
                      <input
                        type="range"
                        min={0.6}
                        max={1.6}
                        step={0.05}
                        value={selectedRosModule.scale}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          handleUpdateRosModule(selectedRosModule.instanceId, (c) => ({
                            ...c,
                            scale: v,
                          }));
                        }}
                        className="w-full accent-emerald-700 cursor-pointer"
                      />
                    </label>
                    <label className="block">
                      <span className="text-slate-500">Parent TF Link</span>
                      <select
                        value={selectedRosModule.parentLink}
                        onChange={(e) => {
                          const nextParent = e.target.value;
                          handleUpdateRosModule(selectedRosModule.instanceId, (c) => ({
                            ...c,
                            parentLink: nextParent,
                          }));
                        }}
                        className="w-full bg-white border border-slate-200 rounded px-1.5 py-1 text-slate-800"
                      >
                        <option value="base_link">base_link (Root)</option>
                        {rosModules
                          .filter((m) => m.instanceId !== selectedRosModule.instanceId)
                          .map((m) => (
                            <option key={m.linkName} value={m.linkName}>
                              {m.linkName} ({m.label})
                            </option>
                          ))}
                      </select>
                    </label>
                    <label className="block">
                      <span className="text-slate-500">ROS Joint Type</span>
                      <select
                        value={selectedRosModule.jointType}
                        onChange={(e) => {
                          const jt = e.target.value as RosJointType;
                          handleUpdateRosModule(selectedRosModule.instanceId, (c) => ({
                            ...c,
                            jointType: jt,
                          }));
                        }}
                        className="w-full bg-white border border-slate-200 rounded px-1.5 py-1 text-slate-800"
                      >
                        <option value="fixed">fixed (Rigid)</option>
                        <option value="continuous">continuous (Wheel/Rotor)</option>
                        <option value="revolute">revolute (Servo Angle)</option>
                        <option value="prismatic">prismatic (Linear Slide)</option>
                      </select>
                    </label>
                    <label className="block">
                      <span className="text-slate-500">Joint Axis</span>
                      <select
                        value={selectedRosModule.jointAxis}
                        onChange={(e) => {
                          const ax = e.target.value as RosAxis;
                          handleUpdateRosModule(selectedRosModule.instanceId, (c) => ({
                            ...c,
                            jointAxis: ax,
                          }));
                        }}
                        className="w-full bg-white border border-slate-200 rounded px-1.5 py-1 text-slate-800"
                      >
                        <option value="x">X (Roll/Fwd)</option>
                        <option value="y">Y (Pitch/Left)</option>
                        <option value="z">Z (Yaw/Up)</option>
                      </select>
                    </label>
                  </div>
                </div>
              )}

              {/* Add Modular ROS Hardware Library */}
              <div className="pt-1 border-t border-slate-100 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="text-xs font-semibold text-slate-800">
                    Add Module (to {selectedRosModule ? selectedRosModule.linkName : 'base_link'})
                  </span>
                  <div className="flex items-center gap-0.5 text-[10px] bg-slate-100 p-0.5 rounded-md overflow-x-auto">
                    {(
                      [
                        'All',
                        'Electronics & ICs',
                        'Power & Compute',
                        'Drivetrain',
                        'Structure',
                        'Perception',
                        'Actuators & Payload',
                      ] as const
                    ).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setPartCatalogFilter(cat)}
                        className={`px-1.5 py-0.5 rounded cursor-pointer whitespace-nowrap shrink-0 ${
                          partCatalogFilter === cat
                            ? 'bg-white text-slate-900 font-semibold shadow-xs'
                            : 'text-slate-600'
                        }`}
                      >
                        {cat === 'Actuators & Payload'
                          ? 'Actuators'
                          : cat === 'Electronics & ICs'
                          ? 'ICs'
                          : cat === 'Power & Compute'
                          ? 'Power'
                          : cat}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5 max-h-[140px] overflow-y-auto pr-1">
                  {filteredCatalogModules.map((spec) => (
                    <div
                      key={spec.id}
                      className="p-1.5 rounded-lg border border-slate-200 bg-white flex items-center justify-between gap-1.5 text-[10px]"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate">{spec.shortName}</div>
                        <div className="text-slate-500">
                          {Math.round(spec.massKg * 1000)}g · {spec.defaultJointType}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleAddRosModule(spec.id, 'base_link')}
                          title={`Mount ${spec.shortName} on base_link`}
                          className="px-1.5 py-1 rounded bg-emerald-700 hover:bg-emerald-600 text-white font-semibold cursor-pointer"
                        >
                          + Base
                        </button>
                        {selectedRosModule && (
                          <button
                            type="button"
                            onClick={() => handleAddRosModule(spec.id, selectedRosModule.linkName)}
                            title={`Attach onto ${selectedRosModule.linkName}`}
                            className="px-1.5 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white font-semibold cursor-pointer"
                          >
                            + Child
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: REAL-TIME ROS RIGID-BODY PHYSICS, GAZEBO DRIVE SANDBOX & /joint_states */}
          {inspectorTab === 'physics' && (
            <div className={inspectorScrollClass}>
              {/* Rigid-Body Tensor & Stability Grid */}
              <div className="grid grid-cols-3 gap-1.5 text-xs">
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                  <div className="text-[10px] text-slate-500">Total Mass</div>
                  <div className="font-mono font-bold text-slate-900">
                    {rosPhysics.totalMassKg.toFixed(2)} kg
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                  <div className="text-[10px] text-slate-500">ZMP Stability</div>
                  <div
                    className={`font-mono font-bold ${
                      rosPhysics.isStaticallyStable ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {rosPhysics.staticMarginMm} mm
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                  <div className="text-[10px] text-slate-500">Max Climb</div>
                  <div className="font-mono font-bold text-slate-900">
                    {rosPhysics.maxClimbSlopeDeg}° ({rosPhysics.tractiveForceN}N)
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-white p-2.5 text-[11px] space-y-1">
                <div className="flex items-center justify-between font-semibold text-slate-800">
                  <span>Composite Inertia Tensor (kg·m² about CoM)</span>
                  <span className="font-mono text-[10px] text-slate-500">
                    Track {rosPhysics.trackWidthMm} × Base {rosPhysics.wheelbaseMm} mm
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1 font-mono text-[10px] text-slate-700 bg-slate-50 rounded p-1.5">
                  <span>Ixx: {rosPhysics.inertiaTensorKgM2.ixx}</span>
                  <span>Iyy: {rosPhysics.inertiaTensorKgM2.iyy}</span>
                  <span>Izz: {rosPhysics.inertiaTensorKgM2.izz}</span>
                </div>
                <div className="flex flex-wrap items-center justify-between text-[10px] text-slate-600 pt-0.5">
                  <span>
                    Tip Limits: Fwd {rosPhysics.frontPitchLimitDeg}° / Aft {rosPhysics.rearPitchLimitDeg}°
                  </span>
                  <span>
                    Roll: L {rosPhysics.leftRollLimitDeg}° / R {rosPhysics.rightRollLimitDeg}°
                  </span>
                </div>
              </div>

              {/* Gazebo-Like ROS Drive Physics Sandbox */}
              <div className="rounded-xl border border-sky-200 bg-sky-50/45 p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                      <Gamepad2 className="w-3.5 h-3.5 text-sky-700" />
                      <span>ROS /cmd_vel Drive Sandbox</span>
                    </div>
                    <div className="text-[10px] text-slate-600">
                      Test your rearranged robot on real slope &amp; friction physics (WASD / Buttons)
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !sandboxActive;
                      setSandboxActive(next);
                      if (next) {
                        sandboxPhysicsStateRef.current = createInitialRosSandboxState();
                        setSandboxHudState(sandboxPhysicsStateRef.current);
                      }
                    }}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                      sandboxActive
                        ? 'bg-sky-600 text-white'
                        : 'bg-white border border-sky-300 text-sky-900 hover:bg-sky-100'
                    }`}
                  >
                    {sandboxActive ? 'Stop Sim' : 'Arm Drive'}
                  </button>
                </div>

                {/* Test Terrain Selector */}
                <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                  {Object.values(ROS_SANDBOX_TERRAINS).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSandboxTerrain(t.id)}
                      className={`px-2 py-1.5 rounded-lg border text-left cursor-pointer ${
                        sandboxTerrain === t.id
                          ? 'border-sky-600 bg-white font-semibold text-slate-900 shadow-xs'
                          : 'border-slate-200 bg-white/70 text-slate-600 hover:bg-white'
                      }`}
                    >
                      <div className="truncate">{t.label}</div>
                      <div className="text-[9px] text-slate-500">μ={t.mu} · Crr={t.rollingResist}</div>
                    </button>
                  ))}
                </div>

                {/* /cmd_vel Virtual Joystick Pad */}
                <div className="flex items-center justify-between gap-3 bg-white rounded-lg border border-slate-200 p-2.5">
                  <div className="grid grid-cols-3 gap-1 w-28 shrink-0">
                    <div />
                    <button
                      type="button"
                      onPointerDown={() => {
                        if (!sandboxActive) setSandboxActive(true);
                        setCmdVel({ linearX: 1, linearY: 0, angularZ: 0 });
                      }}
                      onPointerUp={() => setCmdVel({ linearX: 0, linearY: 0, angularZ: 0 })}
                      onPointerLeave={() => setCmdVel({ linearX: 0, linearY: 0, angularZ: 0 })}
                      className="p-1.5 rounded bg-slate-100 hover:bg-sky-100 active:bg-sky-500 active:text-white flex items-center justify-center cursor-pointer"
                      title="Forward (+vx / W)"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <div />
                    <button
                      type="button"
                      onPointerDown={() => {
                        if (!sandboxActive) setSandboxActive(true);
                        setCmdVel({
                          linearX: rosLocomotion === 'ackermann_steer' ? 0.65 : 0,
                          linearY: ROS_LOCOMOTION_META[rosLocomotion].holonomic ? 0.7 : 0,
                          angularZ: ROS_LOCOMOTION_META[rosLocomotion].holonomic ? 0.5 : 1,
                        });
                      }}
                      onPointerUp={() => setCmdVel({ linearX: 0, linearY: 0, angularZ: 0 })}
                      onPointerLeave={() => setCmdVel({ linearX: 0, linearY: 0, angularZ: 0 })}
                      className="p-1.5 rounded bg-slate-100 hover:bg-sky-100 active:bg-sky-500 active:text-white flex items-center justify-center cursor-pointer"
                      title="Turn Left (+omega / A)"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        sandboxPhysicsStateRef.current = createInitialRosSandboxState();
                        setSandboxHudState(sandboxPhysicsStateRef.current);
                        setCmdVel({ linearX: 0, linearY: 0, angularZ: 0 });
                      }}
                      className="p-1.5 rounded bg-slate-100 hover:bg-amber-100 flex items-center justify-center cursor-pointer"
                      title="Reset pose to origin (0, 0)"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onPointerDown={() => {
                        if (!sandboxActive) setSandboxActive(true);
                        setCmdVel({
                          linearX: rosLocomotion === 'ackermann_steer' ? 0.65 : 0,
                          linearY: ROS_LOCOMOTION_META[rosLocomotion].holonomic ? -0.7 : 0,
                          angularZ: ROS_LOCOMOTION_META[rosLocomotion].holonomic ? -0.5 : -1,
                        });
                      }}
                      onPointerUp={() => setCmdVel({ linearX: 0, linearY: 0, angularZ: 0 })}
                      onPointerLeave={() => setCmdVel({ linearX: 0, linearY: 0, angularZ: 0 })}
                      className="p-1.5 rounded bg-slate-100 hover:bg-sky-100 active:bg-sky-500 active:text-white flex items-center justify-center cursor-pointer"
                      title="Turn Right (-omega / D)"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <div />
                    <button
                      type="button"
                      onPointerDown={() => {
                        if (!sandboxActive) setSandboxActive(true);
                        setCmdVel({ linearX: -1, linearY: 0, angularZ: 0 });
                      }}
                      onPointerUp={() => setCmdVel({ linearX: 0, linearY: 0, angularZ: 0 })}
                      onPointerLeave={() => setCmdVel({ linearX: 0, linearY: 0, angularZ: 0 })}
                      className="p-1.5 rounded bg-slate-100 hover:bg-sky-100 active:bg-sky-500 active:text-white flex items-center justify-center cursor-pointer"
                      title="Reverse (-vx / S)"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <div />
                  </div>

                  <div className="flex-1 text-[10px] space-y-1 font-mono">
                    <div className="flex justify-between">
                      <span className="text-slate-500">/odom speed:</span>
                      <span className="font-semibold text-slate-900">
                        {sandboxHudState.vxMps.toFixed(2)} m/s
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">ZMP margin:</span>
                      <span
                        className={`font-semibold ${
                          sandboxHudState.tippedOver ? 'text-rose-600' : 'text-emerald-700'
                        }`}
                      >
                        {sandboxHudState.zmpMarginMm} mm
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Torque / Slip:</span>
                      <span className="font-semibold text-slate-900">
                        {sandboxHudState.motorTorqueDemandNm}Nm · {sandboxHudState.wheelSlipPct}%
                      </span>
                    </div>
                    {(sandboxHudState.tippedOver || sandboxHudState.stallDetected) && (
                      <div className="text-rose-600 font-semibold font-sans">
                        {sandboxHudState.tippedOver
                          ? 'TIP-OVER: Widen track (±Y) or lower CoM!'
                          : 'STALL: Slope exceeds motor/tire grip!'}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Live /joint_states Actuation Sliders */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                  <span className="flex items-center gap-1">
                    <RotateCw className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Live /joint_states Actuation ({articulatedJoints.length})</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setBlueprint((prev) => ({ ...prev, jointPositions: {} }))}
                    className="text-[10px] text-sky-700 hover:underline cursor-pointer"
                  >
                    Zero Joints
                  </button>
                </div>
                {articulatedJoints.length === 0 ? (
                  <div className="text-[11px] text-slate-500 bg-slate-50 rounded-lg p-2.5">
                    All mounted joints are currently <code>fixed</code>. Change any joint to{' '}
                    <code>revolute</code> or <code>prismatic</code> in Rearrange to articulate it live.
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-[125px] overflow-y-auto pr-1">
                    {articulatedJoints.map((j) => {
                      const val = blueprint.jointPositions?.[j.jointName] ?? 0;
                      const min = j.jointType === 'continuous' ? -3.14 : j.jointLower;
                      const max = j.jointType === 'continuous' ? 3.14 : j.jointUpper;
                      const step = j.jointType === 'prismatic' ? 0.005 : 0.05;
                      return (
                        <label key={j.jointName} className="block text-[10px]">
                          <div className="flex justify-between text-slate-600">
                            <span className="font-mono truncate">
                              {j.jointName} ({j.jointType})
                            </span>
                            <span className="font-mono font-semibold text-slate-900">
                              {j.jointType === 'prismatic'
                                ? `${Math.round(val * 1000)} mm`
                                : `${Math.round((val * 180) / Math.PI)}°`}
                            </span>
                          </div>
                          <input
                            type="range"
                            min={min}
                            max={max}
                            step={step}
                            value={val}
                            onChange={(e) => {
                              const nextV = Number(e.target.value);
                              setBlueprint((prev) => ({
                                ...prev,
                                jointPositions: {
                                  ...(prev.jointPositions ?? {}),
                                  [j.jointName]: nextV,
                                },
                              }));
                            }}
                            className="w-full accent-emerald-700 cursor-pointer"
                          />
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: CLASSIC CAD MODEL TREE & PARAMETRIC FINISHES */}
          {inspectorTab === 'tree' && (
            <div className={`${inspectorScrollClass} flex flex-col justify-between`}>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-900/12 bg-[#F7FAF8] px-3 py-2">
                <div className="text-xs font-semibold text-slate-800">
                  {activeMeta.shortName} CAD Assembly Tree
                </div>
                <div className="flex items-center gap-1.5">
                  {isModularMode && (
                    <button
                      type="button"
                      onClick={() =>
                        setBlueprint((prev) => ({ ...prev, customAssemblyActive: false }))
                      }
                      className="px-2 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 text-[10px] font-medium text-slate-700 cursor-pointer"
                    >
                      View Template Mesh
                    </button>
                  )}
                  {!isModularMode && blueprint.hiddenFeatureIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setBlueprint((prev) => ({ ...prev, hiddenFeatureIds: [] }))}
                      className="px-2 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-medium text-slate-700 cursor-pointer"
                    >
                      Show All
                    </button>
                  )}
                  {!isModularMode && blueprint.archetype === 'weeding_rover' && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setBlueprint((prev) => ({
                            ...prev,
                            enabledWeedingParts: ['chassis_deck'],
                          }))
                        }
                        className="px-2 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-medium text-slate-700 flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Strip</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setBlueprint((prev) => ({
                            ...prev,
                            enabledWeedingParts: ALL_WEEDING_PART_IDS,
                            hiddenFeatureIds: [],
                          }))
                        }
                        className="px-2 py-1 rounded border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-[11px] font-semibold text-emerald-800 flex items-center gap-1 cursor-pointer"
                      >
                        <Hammer className="w-3 h-3" />
                        <span>Mount 13</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Material & Finish Swatches */}
              <div className="grid grid-cols-2 gap-1.5">
                {CAD_FINISH_PALETTE.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setBlueprint((prev) => ({ ...prev, chassisFinish: f.id }))}
                    className={`px-2 py-1.5 rounded-lg border text-left transition-colors cursor-pointer ${
                      blueprint.chassisFinish === f.id
                        ? 'border-emerald-600 bg-emerald-50/70'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-900">
                      <span
                        className="w-2.5 h-2.5 rounded-sm border border-black/15 shrink-0"
                        style={{ backgroundColor: f.swatch }}
                      />
                      <span className="truncate">{f.label}</span>
                    </div>
                  </button>
                ))}
              </div>

              <div className="flex items-center justify-between gap-2 py-0.5">
                <span className="text-[11px] font-semibold text-slate-700">Accent Trim</span>
                <div className="flex items-center gap-1.5">
                  {CAD_ACCENT_SWATCHES.map((sw) => (
                    <button
                      key={sw.hex}
                      type="button"
                      title={sw.label}
                      onClick={() => setBlueprint((prev) => ({ ...prev, accentHex: sw.hex }))}
                      className={`w-4.5 h-4.5 rounded-full border-2 cursor-pointer transition-transform ${
                        blueprint.accentHex === sw.hex
                          ? 'border-slate-900 scale-110'
                          : 'border-white shadow-xs hover:scale-105'
                      }`}
                      style={{ backgroundColor: sw.hex }}
                    />
                  ))}
                </div>
              </div>

              <div className="space-y-1.5 max-h-[220px] overflow-y-auto pr-1">
                {activeMeta.features.map((feat) => {
                  const isHidden = blueprint.hiddenFeatureIds.includes(feat.id);
                  const isSelected = selectedFeatureId === feat.id;
                  const isWeeder = blueprint.archetype === 'weeding_rover';
                  const isMounted = !isWeeder || enabledWeedingSet.has(feat.id as PartId);
                  const canSnap = isWeeder && canInstallPart(feat.id as PartId, enabledWeedingSet);

                  return (
                    <div
                      key={feat.id}
                      onClick={() => {
                        setSelectedFeatureId(feat.id);
                        handleFocusFeature(feat.id);
                      }}
                      className={`rounded-lg border px-2.5 py-1.5 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                        isSelected
                          ? 'border-sky-500 bg-sky-50/60'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      }`}
                    >
                      <div className="min-w-0 flex items-center gap-2">
                        <span className="font-mono tabular-nums text-[10px] text-slate-400 w-4">
                          {String(feat.step).padStart(2, '0')}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-slate-900 truncate">
                            {feat.shortName}
                          </div>
                          <div className="text-[10px] text-slate-500 truncate">
                            {feat.partNumber} · {feat.category} · {feat.massG}g
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {isMounted ? (
                          <>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                isolateFeature(feat.id);
                              }}
                              className="px-1.5 py-0.5 rounded border border-slate-200 text-[10px] text-slate-600 hover:bg-slate-100 cursor-pointer"
                            >
                              Iso
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleFeatureVisibility(feat.id);
                              }}
                              className="p-1 rounded cursor-pointer text-emerald-700 hover:bg-emerald-50"
                            >
                              {isHidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            </button>
                            {isWeeder && feat.id !== 'chassis_deck' && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  removeWeedingPart(feat.id as PartId);
                                }}
                                className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </>
                        ) : canSnap ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              installWeedingPart(feat.id as PartId);
                            }}
                            className="px-2 py-1 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 text-[10px] font-semibold cursor-pointer"
                          >
                            Snap In
                          </button>
                        ) : (
                          <span className="text-[10px] text-slate-400">Locked</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {!isModularMode && (
                <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-100 text-[10px]">
                  <label>
                    <span className="text-slate-600">Length ({blueprint.lengthScalePct}%)</span>
                    <input
                      type="range"
                      min={85}
                      max={125}
                      value={blueprint.lengthScalePct}
                      onChange={(e) =>
                        setBlueprint((p) => ({ ...p, lengthScalePct: Number(e.target.value) }))
                      }
                      className="w-full accent-[#174D36] cursor-pointer"
                    />
                  </label>
                  <label>
                    <span className="text-slate-600">Track ({blueprint.widthMm}mm)</span>
                    <input
                      type="range"
                      min={156}
                      max={blueprint.archetype === 'cargo_carrier' ? 490 : 285}
                      value={blueprint.widthMm}
                      onChange={(e) =>
                        setBlueprint((p) => ({ ...p, widthMm: Number(e.target.value) }))
                      }
                      className="w-full accent-[#174D36] cursor-pointer"
                    />
                  </label>
                </div>
              )}
            </div>
          )}

          {/* TAB 5: URDF, STL/STEP MANUFACTURING EXPORT & BILL OF MATERIALS */}
          {inspectorTab === 'bom' && (
            <div className={inspectorScrollClass}>
              <div className="grid grid-cols-3 gap-2 text-xs">
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2">
                  <div className="text-[10px] text-slate-500">Total Mass</div>
                  <div className="font-mono font-bold text-slate-900">
                    {(cadSpecs.totalMassG / 1000).toFixed(2)} kg
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2">
                  <div className="text-[10px] text-slate-500">Roll / ZMP</div>
                  <div className="font-mono font-bold text-emerald-800">
                    {cadSpecs.stabilityMarginDeg}° ({rosPhysics.staticMarginMm}mm)
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2">
                  <div className="text-[10px] text-slate-500">Runtime</div>
                  <div className="font-mono font-bold text-slate-900">
                    {cadSpecs.batteryWh}Wh · {cadSpecs.estRuntimeMin}m
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 overflow-hidden">
                <div className="bg-slate-50 px-3 py-2 border-b border-slate-200 flex items-center justify-between text-[11px] font-semibold text-slate-700">
                  <span>Bill of Materials ({cadSpecs.bomLines.length} Active Links/Parts)</span>
                  <span className="font-mono text-slate-500">
                    Role: {rosPhysics.inferredFleetRole}
                  </span>
                </div>
                <div className="max-h-[210px] overflow-y-auto divide-y divide-slate-100">
                  {cadSpecs.bomLines.map((line, idx) => (
                    <div
                      key={`${line.partNumber}-${idx}`}
                      className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-slate-900 truncate">
                          <span className="font-mono text-[10px] text-slate-500 mr-1.5">
                            {line.partNumber}
                          </span>
                          {line.name}
                        </div>
                        <div className="text-[10px] text-slate-500 truncate">{line.material}</div>
                      </div>
                      <div className="text-right font-mono tabular-nums text-[11px] shrink-0">
                        <div className="text-slate-800 font-semibold">{line.massG} g</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* ROS URDF + Manufacturing Export & Live Fleet Spawn */}
              <div className="rounded-xl border border-emerald-900/15 bg-[#F7FAF8] p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                      <Sliders className="w-3.5 h-3.5 text-emerald-700" />
                      <span>ROS URDF, Manufacturing &amp; Fleet Deployment</span>
                    </div>
                    <div className="text-[10px] text-slate-500">
                      Exact inertia XML (.urdf), Z-up print mesh (.stl), &amp; live estate spawn
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  <button
                    type="button"
                    onClick={handleExportUrdfFile}
                    className="px-2 py-2 rounded-lg bg-sky-700 hover:bg-sky-600 text-white text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer shadow-xs"
                  >
                    <GitBranch className="w-3.5 h-3.5 shrink-0" />
                    <span>.URDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportGeometryFile('stl')}
                    className="px-2 py-2 rounded-lg bg-[#174D36] hover:bg-[#1f6246] text-white text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer shadow-xs"
                  >
                    <Printer className="w-3.5 h-3.5 shrink-0" />
                    <span>.STL</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportGeometryFile('step')}
                    className="px-2 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer shadow-xs"
                  >
                    <FileCode2 className="w-3.5 h-3.5 shrink-0" />
                    <span>.STEP</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportCadSpecJson}
                    className="px-2 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-medium flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 shrink-0" />
                    <span>.JSON</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => handleSendBuildToCheckout(true, 1.4)}
                  className="w-full py-2 px-3 rounded-lg border border-emerald-700/30 bg-white hover:bg-emerald-50 text-emerald-900 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <CreditCard className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Order Active Hardware BOM in Store &amp; Pay</span>
                </button>

                <button
                  type="button"
                  onClick={handleDeployToLiveFleet}
                  className="w-full py-2 px-3 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                >
                  <Rocket className="w-3.5 h-3.5" />
                  <span>
                    Deploy Custom {ROS_LOCOMOTION_META[rosLocomotion].shortLabel} Robot to Estate Fleet
                  </span>
                </button>

                {lastExportMeta && (
                  <div className="text-[10px] text-slate-600 bg-white border border-slate-200 rounded-md px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-1">
                    <span className="font-mono truncate max-w-[200px]">
                      {lastExportMeta.filename}
                    </span>
                    <span className="font-mono tabular-nums text-emerald-800 font-medium">
                      {lastExportMeta.stats.triangleCount.toLocaleString()} tris ·{' '}
                      {lastExportMeta.stats.boundsMm.x}×{lastExportMeta.stats.boundsMm.y}×
                      {lastExportMeta.stats.boundsMm.z} mm
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
      </>
      )}
    </section>
  );
};
