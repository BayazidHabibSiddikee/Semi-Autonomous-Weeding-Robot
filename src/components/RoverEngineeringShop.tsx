import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  BatteryCharging,
  Box,
  ChevronDown,
  Compass,
  Copy,
  Cpu,
  Download,
  Eye,
  EyeOff,
  FileCode2,
  FileSpreadsheet,
  FolderOpen,
  Grid3x3,
  Hammer,
  Layers,
  Maximize2,
  Play,
  Plus,
  Printer,
  RotateCcw,
  Save,
  ShieldCheck,
  Sliders,
  Sparkles,
  Square,
  Trash2,
} from 'lucide-react';
import { buildCadBotRig, CadRigHandle } from '../game/cadBotBuilder';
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
} from '../game/cadBotCatalog';
import {
  CadExportFormat,
  CadExportScope,
  CadExportStats,
  exportCadRigToStep,
  exportCadRigToStl,
  makeExportFilename,
  triggerBlobDownload,
} from '../game/cadExporter';
import { canInstallPart, getNextInstallablePart, PART_BY_ID, ROVER_PARTS } from '../game/roverPartsCatalog';
import { createProceduralTexturePack } from '../game/textures';
import { CUSTOM_ROVER_HW_STORAGE_KEY, CustomRoverHardwareConfig, PartId } from '../game/types';

interface Props {
  onLogEvent?: (msg: string) => void;
}

type InspectorTab = 'archetypes' | 'tree' | 'parametric' | 'bom';

const ALL_WEEDING_PART_IDS: PartId[] = ROVER_PARTS.map((p) => p.id);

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
        library = parsed.filter(
          (item): item is CadBotBlueprint =>
            Boolean(item && typeof item.id === 'string' && item.archetype && BOT_ARCHETYPES[item.archetype as BotArchetypeId])
        );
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
    const scoutPreset = createDefaultBlueprintForArchetype('surveillance_scout', 'Canopy Recon Scout S4');
    const aquaPreset = createDefaultBlueprintForArchetype('water_feeder', 'Pond Catamaran Feeder USV');
    library = [baseWeeder, scoutPreset, aquaPreset];
  }

  return { active: library[0], library };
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

  // Subtle dark CAD workplane slab receiving soft shadows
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

  // Fine millimeter drafting grid + major 100mm grid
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

  // Origin Axis Triad (X Red, Y Green, Z Blue)
  const axes = new THREE.AxesHelper(0.16);
  axes.position.set(-0.42, 0.003, 0.36);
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

export const RoverEngineeringShop: React.FC<Props> = ({ onLogEvent }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const onLogRef = useRef(onLogEvent);
  onLogRef.current = onLogEvent;

  const initialState = useMemo(loadInitialBlueprintAndLibrary, []);

  const [library, setLibrary] = useState<CadBotBlueprint[]>(initialState.library);
  const [blueprint, setBlueprint] = useState<CadBotBlueprint>(initialState.active);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('archetypes');
  const [renderMode, setRenderMode] = useState<CadRenderMode>('edges');
  const [envMode, setEnvMode] = useState<CadEnvironmentMode>('cad_studio');
  const [showDimsAndCom, setShowDimsAndCom] = useState<boolean>(true);
  const [orthoView, setOrthoView] = useState<boolean>(false);
  const [cameraPreset, setCameraPreset] = useState<CadCameraPreset>('iso');

  const [selectedFeatureId, setSelectedFeatureId] = useState<string>(
    BOT_ARCHETYPES[initialState.active.archetype].features[0].id
  );
  const [hoveredFeatureId, setHoveredFeatureId] = useState<string | null>(null);
  const [explodeFactor, setExplodeFactor] = useState<number>(0);
  const [spinDriveActive, setSpinDriveActive] = useState<boolean>(false);
  const [testPayloadActive, setTestPayloadActive] = useState<boolean>(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [exportMenuOpen, setExportMenuOpen] = useState<boolean>(false);
  const [exportScope, setExportScope] = useState<CadExportScope>('full_assembly');
  const [lastExportMeta, setLastExportMeta] = useState<{
    format: CadExportFormat;
    filename: string;
    stats: CadExportStats;
  } | null>(null);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);

  const activeMeta = BOT_ARCHETYPES[blueprint.archetype];
  const cadSpecs = useMemo(() => computeCadEngineeringSpecs(blueprint), [blueprint]);

  // Refs synced to the WebGL animation loop
  const blueprintRef = useRef(blueprint);
  blueprintRef.current = blueprint;
  const renderModeRef = useRef(renderMode);
  renderModeRef.current = renderMode;
  const envModeRef = useRef(envMode);
  envModeRef.current = envMode;
  const showDimsRef = useRef(showDimsAndCom);
  showDimsRef.current = showDimsAndCom;
  const selectedFeatureRef = useRef(selectedFeatureId);
  selectedFeatureRef.current = selectedFeatureId;
  const hoveredFeatureRef = useRef(hoveredFeatureId);
  hoveredFeatureRef.current = hoveredFeatureId;
  const explodeRef = useRef(explodeFactor);
  explodeRef.current = explodeFactor;
  const spinDriveRef = useRef(spinDriveActive);
  spinDriveRef.current = spinDriveActive;
  const testPayloadRef = useRef(testPayloadActive);
  testPayloadRef.current = testPayloadActive;
  const comRef = useRef(cadSpecs.comMm);
  comRef.current = cadSpecs.comMm;

  const sceneRef = useRef<THREE.Scene | null>(null);
  const rigRef = useRef<CadRigHandle | null>(null);
  const texturesRef = useRef<ReturnType<typeof createProceduralTexturePack> | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const cadStudioFloorRef = useRef<THREE.Group | null>(null);
  const shopRoomRef = useRef<THREE.Group | null>(null);
  const diagGroupRef = useRef<{
    group: THREE.Group;
    bboxLine: THREE.LineSegments;
    comMarker: THREE.Group;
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

  // Update CAD bounding box & CoM overlay helper
  const refreshDiagnosticsOverlay = useCallback(() => {
    const rig = rigRef.current;
    const diag = diagGroupRef.current;
    if (!rig || !diag) return;
    diag.group.visible = showDimsRef.current;
    if (!showDimsRef.current) return;

    const box = new THREE.Box3();
    rig.getBoundingBoxWorld(box);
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
    const com = comRef.current;
    diag.comMarker.position.set(com.x * 0.001, com.y * 0.001, com.z * 0.001);
  }, []);

  // Swap 3D rig cleanly whenever archetype changes
  useEffect(() => {
    const scene = sceneRef.current;
    const textures = texturesRef.current;
    if (!scene || !textures) return;

    if (rigRef.current) {
      scene.remove(rigRef.current.root);
      rigRef.current.dispose();
      rigRef.current = null;
    }

    const nextRig = buildCadBotRig(blueprint.archetype, textures);
    nextRig.applyBlueprint(blueprintRef.current);
    nextRig.setRenderMode(renderModeRef.current);
    nextRig.setVisibilityState(
      new Set(blueprintRef.current.hiddenFeatureIds),
      new Set(blueprintRef.current.enabledWeedingParts)
    );
    scene.add(nextRig.root);
    rigRef.current = nextRig;
    refreshDiagnosticsOverlay();

    // Auto-frame camera distance nicely based on archetype size
    const dist =
      blueprint.archetype === 'cargo_carrier' || blueprint.archetype === 'water_feeder'
        ? 0.72
        : 0.56;
    camTransitionRef.current.camPos.set(dist * 0.84, dist * 0.6, dist * 0.84);
    camTransitionRef.current.lookAt.set(0, 0.13, 0);
    camTransitionRef.current.active = true;
    setCameraPreset('iso');
  }, [blueprint.archetype, refreshDiagnosticsOverlay]);

  // Sync live blueprint parameter changes onto active 3D rig
  useEffect(() => {
    const rig = rigRef.current;
    if (!rig || rig.archetype !== blueprint.archetype) return;
    rig.applyBlueprint(blueprint);
    rig.setVisibilityState(
      new Set(blueprint.hiddenFeatureIds),
      new Set(blueprint.enabledWeedingParts)
    );
    refreshDiagnosticsOverlay();
  }, [blueprint, refreshDiagnosticsOverlay]);

  // Sync CAD display mode (Shaded / Edges / Wireframe / X-Ray)
  useEffect(() => {
    const rig = rigRef.current;
    if (!rig) return;
    rig.setRenderMode(renderMode);
  }, [renderMode]);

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
      const dist = cam.position.distanceTo(controlsRef.current?.target ?? new THREE.Vector3(0, 0.12, 0));
      const factor = orthoView ? 1.75 : 1 / 1.75;
      const dir = cam.position.clone().sub(controlsRef.current?.target ?? new THREE.Vector3(0, 0.12, 0)).normalize();
      cam.fov = nextFov;
      cam.updateProjectionMatrix();
      camTransitionRef.current.camPos
        .copy(controlsRef.current?.target ?? new THREE.Vector3(0, 0.12, 0))
        .addScaledVector(dir, THREE.MathUtils.clamp(dist * factor, 0.35, 2.4));
      camTransitionRef.current.active = true;
    }
  }, [orthoView]);

  // Sync bounding box + CoM toggle
  useEffect(() => {
    refreshDiagnosticsOverlay();
  }, [showDimsAndCom, refreshDiagnosticsOverlay]);

  const handleSwitchArchetype = useCallback((archetype: BotArchetypeId) => {
    const fresh = createDefaultBlueprintForArchetype(archetype);
    setBlueprint(fresh);
    setSelectedFeatureId(BOT_ARCHETYPES[archetype].features[0].id);
    setHoveredFeatureId(null);
    setExplodeFactor(0);
    setSpinDriveActive(false);
    setTestPayloadActive(false);
    onLogRef.current?.(
      `[CAD Studio] Loaded ${BOT_ARCHETYPES[archetype].code} (${BOT_ARCHETYPES[archetype].name}) assembly.`
    );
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
    const rig = rigRef.current;
    const cam = cameraRef.current;
    if (!rig || !cam) return;
    const center = new THREE.Vector3();
    rig.getFeatureWorldCenter(featureId, center);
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
        ...blueprint,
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
        `[CAD Studio] Saved ${activeMeta.code} blueprint "${stamped.name}" (${cadSpecs.lengthMm}×${cadSpecs.widthMm}×${cadSpecs.heightMm}mm, ${cadSpecs.totalMassG}g).`
      );
      window.setTimeout(() => setSavedNotice(null), 3200);
    },
    [blueprint, activeMeta.code, cadSpecs]
  );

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
      cadStudioVersion: 'AgriCAD-2.0',
      exportedAt: new Date().toISOString(),
      archetypeMeta: {
        id: activeMeta.id,
        code: activeMeta.code,
        name: activeMeta.name,
        domain: activeMeta.domain,
      },
      blueprint,
      engineeringSpecs: cadSpecs,
    };
    triggerBlobDownload(JSON.stringify(exportPayload, null, 2), 'application/json', filename);
    setExportMenuOpen(false);
    setSavedNotice(`Exported ${filename}`);
    window.setTimeout(() => setSavedNotice(null), 3200);
    onLogRef.current?.(`[CAD Studio] Exported CAD BOM & parametric specification (${filename}).`);
  }, [activeMeta, blueprint, cadSpecs, selectedFeatureId]);

  const handleExportGeometryFile = useCallback(
    (format: 'stl' | 'step', scopeOverride?: CadExportScope) => {
      const rig = rigRef.current;
      if (!rig) {
        setSavedNotice('3D CAD model not ready yet');
        return;
      }
      const scope = scopeOverride ?? exportScope;
      const filename = makeExportFilename(blueprint, scope, selectedFeatureId, format);

      if (format === 'stl') {
        const { buffer, stats } = exportCadRigToStl(rig, scope, selectedFeatureId);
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
        const { content, stats } = exportCadRigToStep(rig, blueprint, scope, selectedFeatureId);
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
    [blueprint, exportScope, selectedFeatureId]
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

  // Mount isolated Three.js CAD Viewport
  useEffect(() => {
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

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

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

    // CAD Diagnostics Overlay (Bounding Envelope + Center of Mass Crosshair)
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
    diagGroup.visible = showDimsRef.current;
    scene.add(diagGroup);
    diagGroupRef.current = { group: diagGroup, bboxLine, comMarker };

    // Build initial bot rig
    const rig = buildCadBotRig(blueprintRef.current.archetype, textures);
    rig.applyBlueprint(blueprintRef.current);
    rig.setRenderMode(renderModeRef.current);
    rig.setVisibilityState(
      new Set(blueprintRef.current.hiddenFeatureIds),
      new Set(blueprintRef.current.enabledWeedingParts)
    );
    scene.add(rig.root);
    rigRef.current = rig;
    refreshDiagnosticsOverlay();

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Layer-1 Raycasting for interactive 3D feature selection
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const _pointerNdc = new THREE.Vector2();
    let pointerDown: { x: number; y: number } | null = null;
    let lastHoverTs = 0;

    const pickFeature = (ev: PointerEvent): string | null => {
      const activeRig = rigRef.current;
      if (!activeRig) return null;
      const rect = renderer.domElement.getBoundingClientRect();
      _pointerNdc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      _pointerNdc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(_pointerNdc, camera);
      const hits = raycaster.intersectObjects(activeRig.hitboxes, false);
      const curBp = blueprintRef.current;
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
      setSelectedFeatureId(fid);
      const curBp = blueprintRef.current;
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
      const activeRig = rigRef.current;
      const curBp = blueprintRef.current;

      if (activeRig) {
        activeRig.stepSimulation({
          explodeFactor: explodeRef.current,
          dt,
          elapsed,
          spinDrive: spinDriveRef.current,
          testPayload: testPayloadRef.current,
          enabledWeedingParts: new Set(curBp.enabledWeedingParts),
          hiddenIds: new Set(curBp.hiddenFeatureIds),
          weedingAnimProgress: weedingAnimProgressRef.current,
        });
        activeRig.syncHighlights(selectedFeatureRef.current, hoveredFeatureRef.current);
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
      if (rigRef.current) {
        rigRef.current.dispose();
        rigRef.current = null;
      }
      textures.dispose();
      envTex.dispose();
      renderer.dispose();
      sceneRef.current = null;
      texturesRef.current = null;
    };
  }, [installWeedingPart, refreshDiagnosticsOverlay]);

  const activeFeatureSpec =
    activeMeta.features.find((f) => f.id === selectedFeatureId) ?? activeMeta.features[0];
  const hoveredFeatureSpec = hoveredFeatureId
    ? activeMeta.features.find((f) => f.id === hoveredFeatureId) ?? null
    : null;
  const nextWeedingPart =
    blueprint.archetype === 'weeding_rover' ? getNextInstallablePart(enabledWeedingSet) : null;

  const widthSliderRange =
    blueprint.archetype === 'cargo_carrier'
      ? { min: 340, max: 490 }
      : blueprint.archetype === 'water_feeder'
      ? { min: 280, max: 440 }
      : blueprint.archetype === 'pest_guard'
      ? { min: 190, max: 285 }
      : { min: 156, max: 214 };

  const clearanceSliderRange =
    blueprint.archetype === 'water_feeder'
      ? { min: 35, max: 85 }
      : blueprint.archetype === 'weeding_rover'
      ? { min: 95, max: 135 }
      : { min: 65, max: 135 };

  return (
    <section
      aria-label="Multi-Bot CAD Engineering Lab"
      className="bg-white border border-emerald-900/12 rounded-xl overflow-hidden shadow-xs"
    >
      {/* Top CAD Document Header & Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-emerald-900/10 bg-[#F8FAF8]">
        <div className="min-w-0 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-[#174D36] text-white flex items-center justify-center shrink-0">
            <Box className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[11px] font-semibold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-900">
                {activeMeta.code}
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
                · {activeMeta.name} ({activeMeta.domain})
              </span>
            </div>
            <p className="text-[11px] text-slate-600 mt-1 tabular-nums flex flex-wrap items-center gap-x-2">
              <span>
                Envelope {cadSpecs.lengthMm} × {cadSpecs.widthMm} × {cadSpecs.heightMm} mm
              </span>
              <span aria-hidden="true">·</span>
              <span>Mass {cadSpecs.totalMassG} g</span>
              <span aria-hidden="true">·</span>
              <span>
                CoM ({cadSpecs.comMm.x}, {cadSpecs.comMm.y}, {cadSpecs.comMm.z}) mm
              </span>
              <span aria-hidden="true">·</span>
              <span>Runtime ~{cadSpecs.estRuntimeMin} min</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {savedNotice && (
            <span className="text-xs font-medium text-emerald-700 mr-1">{savedNotice}</span>
          )}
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
              title="Export STL (3D Printing), STEP AP214 (CAD/CNC), or Blueprint JSON"
            >
              <Download className="w-3.5 h-3.5 text-emerald-700" />
              <span>Export STL / STEP</span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            </button>

            {exportMenuOpen && (
              <div className="absolute right-0 mt-1.5 w-72 rounded-xl border border-slate-200 bg-white shadow-xl z-30 p-2.5 space-y-2 text-xs">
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

                {exportScope === 'selected_part' && (
                  <div className="px-2 py-1 rounded bg-sky-50 border border-sky-200 text-[10px] text-sky-900 truncate">
                    Part: <span className="font-semibold">{activeFeatureSpec.shortName}</span> ({activeFeatureSpec.partNumber})
                  </div>
                )}

                <div className="space-y-1">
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
                      <div className="font-semibold text-slate-900">CAD Spec &amp; BOM (.json)</div>
                      <div className="text-[10px] text-slate-500">
                        Parametric config, CoM &amp; bill of materials
                      </div>
                    </div>
                  </button>
                </div>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => handleSaveBlueprintAndSync(blueprint.archetype === 'weeding_rover')}
            className="px-3.5 py-1.5 rounded-lg bg-[#174D36] hover:bg-[#1f6246] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-xs"
          >
            <Save className="w-3.5 h-3.5" />
            <span>
              {blueprint.archetype === 'weeding_rover'
                ? 'Save & Apply to Field'
                : 'Save CAD Blueprint'}
            </span>
          </button>
        </div>
      </div>

      {/* Main 2-Column CAD Studio Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
        {/* Left: Isolated Three.js CAD Viewport */}
        <div className="lg:col-span-7 relative min-h-[520px] lg:min-h-[580px] bg-[#111822] border-b lg:border-b-0 lg:border-r border-emerald-900/12">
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

          {/* Top-left CAD Selection & Envelope HUD */}
          {!webglError && (
            <div className="pointer-events-none absolute top-3 left-3 z-10 rounded-lg border border-white/15 bg-[#0c131c]/92 px-3 py-2 text-white shadow-md max-w-[55%]">
              <div className="text-[11px] font-semibold text-sky-300 truncate">
                {hoveredFeatureSpec
                  ? `${hoveredFeatureSpec.partNumber} · ${hoveredFeatureSpec.name}`
                  : `${activeFeatureSpec.partNumber} · ${activeFeatureSpec.name}`}
              </div>
              <div className="text-[10px] text-slate-300 truncate">
                {nextWeedingPart
                  ? `Next socket: Step ${nextWeedingPart.step} (${nextWeedingPart.shortName})`
                  : `${activeFeatureSpec.dimensionsMm} · Click 3D sub-assembly to inspect`}
              </div>
            </div>
          )}

          {/* Top-right CAD Render Mode & Studio Environment Toolbar */}
          {!webglError && (
            <div className="absolute top-3 right-3 z-10 flex flex-wrap items-center justify-end gap-1.5 max-w-[44%]">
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
                <button
                  type="button"
                  onClick={() => setShowDimsAndCom((v) => !v)}
                  className={`px-2 py-1 rounded flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                    showDimsAndCom
                      ? 'bg-amber-400 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                  title="Toggle 3D Bounding Box & Center-of-Mass marker"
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

          {/* Bottom Unified CAD Control Dock */}
          {!webglError && (
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 w-[min(650px,calc(100%-1.5rem))] rounded-xl border border-white/15 bg-[#0c131c]/94 px-3 py-2 text-white shadow-xl flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-2 text-[11px] text-slate-200">
                  <Layers className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>Explode</span>
                  <input
                    aria-label="CAD Exploded View"
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={explodeFactor}
                    onChange={(e) => setExplodeFactor(Number(e.target.value))}
                    className="w-20 accent-sky-400 cursor-pointer"
                  />
                  <span className="font-mono tabular-nums text-[10px] w-7 text-right">
                    {Math.round(explodeFactor * 100)}%
                  </span>
                </label>

                <button
                  type="button"
                  onClick={() => setSpinDriveActive((v) => !v)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                    spinDriveActive
                      ? 'bg-emerald-500 text-slate-950 font-semibold'
                      : 'bg-white/10 hover:bg-white/15 text-slate-100'
                  }`}
                >
                  {spinDriveActive ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                  <span>{blueprint.archetype === 'water_feeder' ? 'Thrusters' : 'Drive'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setTestPayloadActive((v) => !v)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                    testPayloadActive
                      ? 'bg-amber-400 text-slate-950 font-semibold'
                      : 'bg-white/10 hover:bg-white/15 text-slate-100'
                  }`}
                >
                  <Compass className="w-3 h-3" />
                  <span>Test Payload</span>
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

        {/* Right: CAD Feature Tree, Bot Types, Parametric Tuning & BOM */}
        <div className="lg:col-span-5 flex flex-col justify-between bg-white">
          {/* CAD Inspector Sub-navigation Tabs */}
          <div className="flex items-center justify-between gap-2 px-4 pt-3 pb-2.5 border-b border-slate-100 overflow-x-auto">
            <div className="flex items-center gap-1 p-1 bg-[#F2F6F3] border border-emerald-900/10 rounded-lg">
              <button
                type="button"
                onClick={() => setInspectorTab('archetypes')}
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                  inspectorTab === 'archetypes'
                    ? 'bg-white text-emerald-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Bot Types</span>
              </button>
              <button
                type="button"
                onClick={() => setInspectorTab('tree')}
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                  inspectorTab === 'tree'
                    ? 'bg-white text-emerald-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Cpu className="w-3.5 h-3.5" />
                <span>Model Tree ({activeMeta.features.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setInspectorTab('parametric')}
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                  inspectorTab === 'parametric'
                    ? 'bg-white text-emerald-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>Parametric</span>
              </button>
              <button
                type="button"
                onClick={() => setInspectorTab('bom')}
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                  inspectorTab === 'bom'
                    ? 'bg-white text-emerald-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>BOM</span>
              </button>
            </div>
          </div>

          {/* TAB 1: BOT ARCHETYPE CREATOR & SAVED BLUEPRINTS LIBRARY */}
          {inspectorTab === 'archetypes' && (
            <div className="p-4 space-y-4 max-h-[530px] overflow-y-auto">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Select Base Robot Architecture
                  </h4>
                  <span className="text-[11px] text-emerald-700 font-medium">
                    5 CAD Templates
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2">
                  {BOT_ARCHETYPE_LIST.map((arch) => {
                    const isSelected = blueprint.archetype === arch.id;
                    return (
                      <button
                        key={arch.id}
                        type="button"
                        onClick={() => handleSwitchArchetype(arch.id)}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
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
                          <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-600 shrink-0">
                            {arch.domain}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 mt-1 leading-snug">
                          {arch.tagline}
                        </p>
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
                    <span>Saved CAD Blueprints ({library.length})</span>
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

                <div className="space-y-1.5 max-h-[165px] overflow-y-auto pr-1">
                  {library.map((item) => {
                    const meta = BOT_ARCHETYPES[item.archetype];
                    const isActive = item.id === blueprint.id;
                    return (
                      <div
                        key={item.id}
                        onClick={() => {
                          setBlueprint(item);
                          setSelectedFeatureId(meta.features[0].id);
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
                              style={{ backgroundColor: item.accentHex }}
                            />
                            <span className="truncate">{item.name}</span>
                          </div>
                          <div className="text-[10px] text-slate-500 truncate">
                            {meta.code} · {meta.shortName} · {item.widthMm}mm track
                          </div>
                        </div>
                        {library.length > 1 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteSavedBlueprint(item.id);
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

          {/* TAB 2: HIERARCHICAL CAD MODEL TREE (Visibility, Isolate, & 13-Step Snap Assembly) */}
          {inspectorTab === 'tree' && (
            <div className="p-4 space-y-3 flex-1 flex flex-col justify-between max-h-[530px]">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-900/12 bg-[#F7FAF8] px-3 py-2">
                <div className="text-xs font-semibold text-slate-800">
                  {activeMeta.shortName} Assembly Tree
                </div>
                <div className="flex items-center gap-1.5">
                  {blueprint.hiddenFeatureIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setBlueprint((prev) => ({ ...prev, hiddenFeatureIds: [] }))}
                      className="px-2 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-medium text-slate-700 cursor-pointer"
                    >
                      Show All
                    </button>
                  )}
                  {blueprint.archetype === 'weeding_rover' && (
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

              <div className="space-y-1.5 max-h-[250px] overflow-y-auto pr-1">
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
                      className={`rounded-lg border px-2.5 py-2 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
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
                              title="Isolate sub-assembly"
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
                              title={isHidden ? 'Show part' : 'Hide part'}
                              className={`p-1 rounded cursor-pointer ${
                                isHidden
                                  ? 'text-slate-400 bg-slate-100'
                                  : 'text-emerald-700 hover:bg-emerald-50'
                              }`}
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
                                title="Unmount part"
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

              {/* Selected Feature Property Card */}
              <div className="border-t border-slate-100 pt-2.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-900 truncate">
                    {activeFeatureSpec.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleFocusFeature(activeFeatureSpec.id)}
                    className="text-[11px] font-semibold text-sky-700 hover:text-sky-900 cursor-pointer shrink-0"
                  >
                    Zoom Part
                  </button>
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  {activeFeatureSpec.description}
                </p>
                <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                  <div className="bg-slate-50 rounded px-2 py-1">
                    <span className="text-slate-500">Material: </span>
                    <span className="font-medium text-slate-800">{activeFeatureSpec.materialNote}</span>
                  </div>
                  <div className="bg-slate-50 rounded px-2 py-1">
                    <span className="text-slate-500">Spec: </span>
                    <span className="font-medium text-slate-800">{activeFeatureSpec.dimensionsMm}</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: PARAMETRIC CAD DIMENSIONS, MATERIALS & PAYLOADS */}
          {inspectorTab === 'parametric' && (
            <div className="p-4 space-y-3.5 max-h-[530px] overflow-y-auto">
              {/* 1. Primary Structural Material */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                  <span>Chassis / Hull Material</span>
                  <span className="font-normal text-slate-500">
                    {CAD_FINISH_PALETTE.find((f) => f.id === blueprint.chassisFinish)?.label}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {CAD_FINISH_PALETTE.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setBlueprint((prev) => ({ ...prev, chassisFinish: f.id }))}
                      className={`px-2.5 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                        blueprint.chassisFinish === f.id
                          ? 'border-emerald-600 bg-emerald-50/70'
                          : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-2 text-xs font-medium text-slate-900">
                        <span
                          className="w-3 h-3 rounded-sm border border-black/15 shrink-0"
                          style={{ backgroundColor: f.swatch }}
                        />
                        <span className="truncate">{f.label}</span>
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5">{f.spec}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* 2. Anodized Accent Finish */}
              <div className="flex items-center justify-between gap-2 py-1">
                <span className="text-xs font-semibold text-slate-800">CAD Accent Finish</span>
                <div className="flex items-center gap-1.5">
                  {CAD_ACCENT_SWATCHES.map((sw) => (
                    <button
                      key={sw.hex}
                      type="button"
                      title={sw.label}
                      onClick={() => setBlueprint((prev) => ({ ...prev, accentHex: sw.hex }))}
                      className={`w-5 h-5 rounded-full border-2 cursor-pointer transition-transform ${
                        blueprint.accentHex === sw.hex
                          ? 'border-slate-900 scale-110'
                          : 'border-white shadow-xs hover:scale-105'
                      }`}
                      style={{ backgroundColor: sw.hex }}
                    />
                  ))}
                </div>
              </div>

              {/* 3. Archetype-Specific Payload Variant */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                  <span>Mission Payload Module</span>
                  <span className="font-normal text-slate-500">{cadSpecs.peakPowerW}W peak</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {activeMeta.payloadOptions.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        setBlueprint((prev) => ({
                          ...prev,
                          payloadModule: opt.id as CadPayloadOptionId,
                        }))
                      }
                      className={`px-2.5 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                        blueprint.payloadModule === opt.id
                          ? 'border-emerald-600 bg-emerald-50/70'
                          : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="text-xs font-medium text-slate-900 truncate">{opt.label}</div>
                      <div className="text-[10px] text-slate-500 truncate mt-0.5">
                        {opt.spec} · {opt.powerW}W
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* 4. Drivetrain Wheel Kit (Hidden for Boat) & Battery */}
              {blueprint.archetype !== 'water_feeder' && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                    <span>Wheel / Tire Kit</span>
                    <span className="font-normal text-slate-500">Climb ≤ {cadSpecs.maxGradeDeg}°</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {CAD_WHEEL_KITS.map((w) => (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => setBlueprint((prev) => ({ ...prev, wheelKit: w.id }))}
                        className={`px-2 py-1.5 rounded-lg border text-left transition-colors cursor-pointer ${
                          blueprint.wheelKit === w.id
                            ? 'border-emerald-600 bg-emerald-50/70'
                            : 'border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div className="text-[11px] font-medium text-slate-900 truncate">{w.label}</div>
                        <div className="text-[10px] text-slate-500 truncate">{w.massG}g</div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                  <span className="inline-flex items-center gap-1">
                    <BatteryCharging className="w-3.5 h-3.5 text-emerald-700" />
                    Power Battery Pack
                  </span>
                  <span className="font-normal text-slate-500">~{cadSpecs.estRuntimeMin} min</span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {CAD_BATTERY_PACKS.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setBlueprint((prev) => ({ ...prev, batteryPack: b.id }))}
                      className={`px-2 py-1.5 rounded-lg border text-left transition-colors cursor-pointer ${
                        blueprint.batteryPack === b.id
                          ? 'border-emerald-600 bg-emerald-50/70'
                          : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="text-[11px] font-medium text-slate-900 truncate">{b.label}</div>
                      <div className="text-[10px] text-slate-500 truncate">{b.spec}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* 5. Parametric CAD Dimension Sliders */}
              <div className="space-y-2.5 pt-2 border-t border-slate-100">
                <div className="text-xs font-semibold text-slate-800">
                  Parametric CAD Dimensions
                </div>

                <label className="block text-xs">
                  <div className="flex items-center justify-between text-slate-600 mb-0.5">
                    <span>Chassis Length Scale</span>
                    <span className="font-mono tabular-nums font-medium text-slate-900">
                      {cadSpecs.lengthMm} mm ({blueprint.lengthScalePct}%)
                    </span>
                  </div>
                  <input
                    aria-label="Chassis Length Scale"
                    type="range"
                    min={85}
                    max={125}
                    step={1}
                    value={blueprint.lengthScalePct}
                    onChange={(e) =>
                      setBlueprint((prev) => ({ ...prev, lengthScalePct: Number(e.target.value) }))
                    }
                    className="w-full accent-[#174D36] cursor-pointer"
                  />
                </label>

                <label className="block text-xs">
                  <div className="flex items-center justify-between text-slate-600 mb-0.5">
                    <span>{activeMeta.widthLabel}</span>
                    <span className="font-mono tabular-nums font-medium text-slate-900">
                      {blueprint.widthMm} mm
                    </span>
                  </div>
                  <input
                    aria-label={activeMeta.widthLabel}
                    type="range"
                    min={widthSliderRange.min}
                    max={widthSliderRange.max}
                    step={2}
                    value={blueprint.widthMm}
                    onChange={(e) =>
                      setBlueprint((prev) => ({ ...prev, widthMm: Number(e.target.value) }))
                    }
                    className="w-full accent-[#174D36] cursor-pointer"
                  />
                </label>

                <label className="block text-xs">
                  <div className="flex items-center justify-between text-slate-600 mb-0.5">
                    <span>{activeMeta.clearanceLabel}</span>
                    <span className="font-mono tabular-nums font-medium text-slate-900">
                      {blueprint.clearanceMm} mm
                    </span>
                  </div>
                  <input
                    aria-label={activeMeta.clearanceLabel}
                    type="range"
                    min={clearanceSliderRange.min}
                    max={clearanceSliderRange.max}
                    step={1}
                    value={blueprint.clearanceMm}
                    onChange={(e) =>
                      setBlueprint((prev) => ({ ...prev, clearanceMm: Number(e.target.value) }))
                    }
                    className="w-full accent-[#174D36] cursor-pointer"
                  />
                </label>

                <label className="block text-xs">
                  <div className="flex items-center justify-between text-slate-600 mb-0.5">
                    <span>{activeMeta.reachLabel}</span>
                    <span className="font-mono tabular-nums font-medium text-slate-900">
                      {blueprint.mastHeightMm} mm
                    </span>
                  </div>
                  <input
                    aria-label={activeMeta.reachLabel}
                    type="range"
                    min={150}
                    max={245}
                    step={1}
                    value={blueprint.mastHeightMm}
                    onChange={(e) =>
                      setBlueprint((prev) => ({ ...prev, mastHeightMm: Number(e.target.value) }))
                    }
                    className="w-full accent-[#174D36] cursor-pointer"
                  />
                </label>
              </div>
            </div>
          )}

          {/* TAB 4: BILL OF MATERIALS (BOM) & ENGINEERING PROPERTIES */}
          {inspectorTab === 'bom' && (
            <div className="p-4 space-y-3 max-h-[530px] overflow-y-auto">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2">
                  <div className="text-[10px] text-slate-500">Total Mass</div>
                  <div className="font-mono font-bold text-slate-900">{cadSpecs.totalMassG} g</div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2">
                  <div className="text-[10px] text-slate-500">Static Roll Limit</div>
                  <div className="font-mono font-bold text-emerald-800">
                    {cadSpecs.stabilityMarginDeg}°
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 col-span-2 sm:col-span-1">
                  <div className="text-[10px] text-slate-500">Energy / Runtime</div>
                  <div className="font-mono font-bold text-slate-900">
                    {cadSpecs.batteryWh}Wh · {cadSpecs.estRuntimeMin}m
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 overflow-hidden">
                <div className="bg-slate-50 px-3 py-2 border-b border-slate-200 flex items-center justify-between text-[11px] font-semibold text-slate-700">
                  <span>Bill of Materials ({cadSpecs.bomLines.length} Active Sub-Assemblies)</span>
                  <span className="font-mono text-slate-500">{activeMeta.code}</span>
                </div>
                <div className="max-h-[290px] overflow-y-auto divide-y divide-slate-100">
                  {cadSpecs.bomLines.map((line) => (
                    <div
                      key={line.partNumber}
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
                        <div className="text-[10px] text-slate-400">Qty {line.qty}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Manufacturing & 3D Printing Export Panel */}
              <div className="rounded-xl border border-emerald-900/15 bg-[#F7FAF8] p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                      <Printer className="w-3.5 h-3.5 text-emerald-700" />
                      <span>3D Printing &amp; Manufacturing Export</span>
                    </div>
                    <div className="text-[10px] text-slate-500">
                      Millimeter Z-up bed orientation · Visible assembly meshes
                    </div>
                  </div>
                  <div className="flex items-center gap-0.5 bg-white border border-slate-200 p-0.5 rounded-lg text-[10px]">
                    <button
                      type="button"
                      onClick={() => setExportScope('full_assembly')}
                      className={`px-2 py-1 rounded-md cursor-pointer ${
                        exportScope === 'full_assembly'
                          ? 'bg-emerald-700 text-white font-semibold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Full Assembly
                    </button>
                    <button
                      type="button"
                      onClick={() => setExportScope('selected_part')}
                      className={`px-2 py-1 rounded-md cursor-pointer ${
                        exportScope === 'selected_part'
                          ? 'bg-emerald-700 text-white font-semibold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Selected ({activeFeatureSpec.shortName})
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleExportGeometryFile('stl')}
                    className="px-2.5 py-2 rounded-lg bg-[#174D36] hover:bg-[#1f6246] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    <Printer className="w-3.5 h-3.5 shrink-0" />
                    <span>Export .STL</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportGeometryFile('step')}
                    className="px-2.5 py-2 rounded-lg bg-sky-700 hover:bg-sky-600 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    <FileCode2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Export .STEP</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportCadSpecJson}
                    className="px-2.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 shrink-0" />
                    <span>BOM .JSON</span>
                  </button>
                </div>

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

                <div className="text-[10px] text-slate-500 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span>
                    {blueprint.archetype === 'weeding_rover'
                      ? 'Ready for 3D Printing, CNC STEP, and 3D Field Sync'
                      : 'Ready for 3D Printing (.stl) & CAD/CNC (.step)'}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
