import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  BatteryCharging,
  Check,
  Compass,
  Cpu,
  Flame,
  Hammer,
  Layers,
  Play,
  RotateCcw,
  Save,
  Settings2,
  ShieldCheck,
  Sliders,
  Square,
  Trash2,
  Wrench,
  Zap,
} from 'lucide-react';
import { buildRoverRig, RoverRig } from '../game/roverModelBuilder';
import {
  canInstallPart,
  CORE_DRIVE_PARTS,
  getNextInstallablePart,
  PART_BY_ID,
  ROVER_PARTS,
} from '../game/roverPartsCatalog';
import { createProceduralTexturePack } from '../game/textures';
import {
  BatteryPackId,
  ChassisFinishId,
  CUSTOM_ROVER_HW_STORAGE_KEY,
  CustomRoverHardwareConfig,
  PartId,
  ShopToolModuleId,
  WheelKitId,
} from '../game/types';

interface Props {
  onLogEvent?: (msg: string) => void;
}

type InspectorTab = 'assemble' | 'modify' | 'builder';
type ShopCameraPreset = 'workbench' | 'top' | 'side' | 'front';

const ALL_PART_IDS: PartId[] = ROVER_PARTS.map((p) => p.id);

const DEFAULT_SHOP_CONFIG: CustomRoverHardwareConfig = {
  chassisFinish: 'walnut',
  wheelKit: 'ag_lug_70',
  batteryPack: '10ah_3s',
  toolModule: 'flame',
  archClearanceMm: 110,
  gantryReachMm: 184,
  trackWidthMm: 174,
  enabledParts: ALL_PART_IDS,
  updatedAt: '',
};

const FINISH_OPTIONS: Array<{
  id: ChassisFinishId;
  label: string;
  spec: string;
  massG: number;
  swatch: string;
}> = [
  { id: 'walnut', label: 'Walnut Birch', spec: '4.5mm laser ply', massG: 240, swatch: '#9c5e34' },
  { id: 'aluminum', label: '6061 Aluminum', spec: 'CNC brushed plate', massG: 365, swatch: '#cbd5e1' },
  { id: 'carbon', label: 'Carbon Composite', spec: '3mm twill weave', massG: 185, swatch: '#1f2937' },
  { id: 'forest_alloy', label: 'Anodized Green', spec: 'Field-coat alloy', massG: 320, swatch: '#1f6e43' },
];

const WHEEL_OPTIONS: Array<{
  id: WheelKitId;
  label: string;
  spec: string;
  massG: number;
}> = [
  { id: 'ag_lug_70', label: '70mm Ag Lug', spec: 'Standard furrow traction', massG: 190 },
  { id: 'mud_wide_85', label: '85mm Mud Wide', spec: 'Deep-soil high flotation', massG: 280 },
  { id: 'speed_tread_65', label: '65mm Speed Tread', spec: 'Low-drag lane sprint', massG: 155 },
];

const BATTERY_OPTIONS: Array<{
  id: BatteryPackId;
  label: string;
  spec: string;
  capacityMah: number;
  massG: number;
}> = [
  { id: '5ah_2s', label: '5Ah 2S Compact', spec: 'Light chassis pack', capacityMah: 5000, massG: 165 },
  { id: '10ah_3s', label: '10Ah 3S Field', spec: 'Standard endurance pack', capacityMah: 10000, massG: 310 },
  { id: '15ah_4s', label: '15Ah 4S Heavy', spec: 'Extended shift pack', capacityMah: 15000, massG: 465 },
];

const TOOL_OPTIONS: Array<{
  id: ShopToolModuleId;
  label: string;
  spec: string;
  powerW: number;
  massG: number;
}> = [
  { id: 'flame', label: 'Butane Flame Turret', spec: '26T servo gear · thermal pulse', powerW: 22, massG: 340 },
  { id: 'grinder', label: 'Rotary Weed Grinder', spec: 'High-RPM steel disc cutter', powerW: 48, massG: 390 },
  { id: 'laser', label: 'UV-Laser Gimbal', spec: 'Zero-contact dual-axis diode', powerW: 62, massG: 260 },
  { id: 'pest_scoop', label: 'Mouse Guard Scoop', spec: 'Ultrasonic dome + front tine scoop', powerW: 28, massG: 310 },
];

function loadSavedShopConfig(): CustomRoverHardwareConfig {
  try {
    const raw = window.localStorage.getItem(CUSTOM_ROVER_HW_STORAGE_KEY);
    if (!raw) return DEFAULT_SHOP_CONFIG;
    const parsed = JSON.parse(raw) as Partial<CustomRoverHardwareConfig>;
    return {
      chassisFinish: parsed.chassisFinish ?? DEFAULT_SHOP_CONFIG.chassisFinish,
      wheelKit: parsed.wheelKit ?? DEFAULT_SHOP_CONFIG.wheelKit,
      batteryPack: parsed.batteryPack ?? DEFAULT_SHOP_CONFIG.batteryPack,
      toolModule: parsed.toolModule ?? DEFAULT_SHOP_CONFIG.toolModule,
      archClearanceMm:
        typeof parsed.archClearanceMm === 'number'
          ? THREE.MathUtils.clamp(parsed.archClearanceMm, 95, 135)
          : DEFAULT_SHOP_CONFIG.archClearanceMm,
      gantryReachMm:
        typeof parsed.gantryReachMm === 'number'
          ? THREE.MathUtils.clamp(parsed.gantryReachMm, 150, 215)
          : DEFAULT_SHOP_CONFIG.gantryReachMm,
      trackWidthMm:
        typeof parsed.trackWidthMm === 'number'
          ? THREE.MathUtils.clamp(parsed.trackWidthMm, 156, 204)
          : DEFAULT_SHOP_CONFIG.trackWidthMm,
      enabledParts:
        Array.isArray(parsed.enabledParts) && parsed.enabledParts.length > 0
          ? parsed.enabledParts
          : ALL_PART_IDS,
      updatedAt: parsed.updatedAt ?? '',
    };
  } catch {
    return DEFAULT_SHOP_CONFIG;
  }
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
  const matAmberTool = trackM(
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.36, metalness: 0.16 })
  );
  const matEmeraldBin = trackM(
    new THREE.MeshStandardMaterial({ color: 0x1e6b45, roughness: 0.48, metalness: 0.08 })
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

  // Shop floor below the steel workbench
  const shopFloor = new THREE.Mesh(trackG(new THREE.PlaneGeometry(8, 8)), matFloorConcrete);
  shopFloor.rotation.x = -Math.PI / 2;
  shopFloor.position.y = -0.82;
  shopFloor.receiveShadow = true;
  group.add(shopFloor);

  // Butcher-block oak workbench slab sitting with its top surface flush at Y = 0
  const benchTop = new THREE.Mesh(trackG(new THREE.BoxGeometry(1.78, 0.048, 1.04)), matButcherBlock);
  benchTop.position.set(0, -0.025, 0);
  benchTop.receiveShadow = true;
  benchTop.castShadow = true;
  group.add(benchTop);

  // Steel edge trim band around workbench perimeter
  const edgeTrim = new THREE.Mesh(trackG(new THREE.BoxGeometry(1.8, 0.016, 1.06)), matSteelFrame);
  edgeTrim.position.set(0, -0.042, 0);
  group.add(edgeTrim);

  // Four heavy tubular steel legs supporting workbench down to shop floor
  const legGeo = trackG(new THREE.BoxGeometry(0.055, 0.78, 0.055));
  for (const lx of [-0.78, 0.78]) {
    for (const lz of [-0.42, 0.42]) {
      const leg = new THREE.Mesh(legGeo, matSteelFrame);
      leg.position.set(lx, -0.43, lz);
      leg.castShadow = true;
      group.add(leg);
    }
  }

  // Lower steel cross-brace shelf
  const lowerShelf = new THREE.Mesh(trackG(new THREE.BoxGeometry(1.56, 0.02, 0.84)), matSteelFrame);
  lowerShelf.position.set(0, -0.62, 0);
  group.add(lowerShelf);

  // Calibrated green metric cutting mat centered directly under rover at Y = 0.001
  const cuttingMat = new THREE.Mesh(trackG(new THREE.PlaneGeometry(0.92, 0.62)), matCuttingMat);
  cuttingMat.rotation.x = -Math.PI / 2;
  cuttingMat.position.set(0, 0.001, 0);
  cuttingMat.receiveShadow = true;
  group.add(cuttingMat);

  // Rear workshop wall & steel pegboard backsplash
  const backWall = new THREE.Mesh(trackG(new THREE.BoxGeometry(5.6, 2.8, 0.08)), matShopWall);
  backWall.position.set(0, 0.45, -0.78);
  backWall.receiveShadow = true;
  group.add(backWall);

  const pegboard = new THREE.Mesh(trackG(new THREE.BoxGeometry(1.74, 0.66, 0.024)), matPegboard);
  pegboard.position.set(0, 0.35, -0.5);
  pegboard.receiveShadow = true;
  group.add(pegboard);

  // Pegboard hanging wrenches (graded brushed chrome silhouettes)
  for (let i = 0; i < 6; i++) {
    const wrenchLen = 0.085 + i * 0.015;
    const wGroup = new THREE.Group();
    wGroup.position.set(-0.62 + i * 0.068, 0.46 - i * 0.006, -0.482);
    const stem = new THREE.Mesh(trackG(new THREE.BoxGeometry(0.012, wrenchLen, 0.005)), matChromeTool);
    wGroup.add(stem);
    const jawTop = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.012, 0.012, 0.005, 10)), matChromeTool);
    jawTop.rotation.x = Math.PI / 2;
    jawTop.position.y = wrenchLen * 0.5;
    wGroup.add(jawTop);
    const jawBot = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.01, 0.01, 0.005, 10)), matChromeTool);
    jawBot.rotation.x = Math.PI / 2;
    jawBot.position.y = -wrenchLen * 0.5;
    wGroup.add(jawBot);
    group.add(wGroup);
  }

  // Pegboard hanging precision screwdrivers & caliper
  for (let i = 0; i < 4; i++) {
    const x = -0.14 + i * 0.055;
    const handle = new THREE.Mesh(
      trackG(new THREE.CylinderGeometry(0.011, 0.01, 0.065, 10)),
      i % 2 === 0 ? matRedTool : matAmberTool
    );
    handle.position.set(x, 0.49, -0.478);
    group.add(handle);
    const blade = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.0025, 0.0025, 0.075, 8)), matChromeTool);
    blade.position.set(x, 0.42, -0.478);
    group.add(blade);
  }

  // Digital vernier caliper hanging cleanly on right side of pegboard
  const caliperBeam = new THREE.Mesh(trackG(new THREE.BoxGeometry(0.014, 0.19, 0.004)), matChromeTool);
  caliperBeam.position.set(0.22, 0.44, -0.48);
  group.add(caliperBeam);
  const caliperJaw = new THREE.Mesh(trackG(new THREE.BoxGeometry(0.052, 0.014, 0.005)), matChromeTool);
  caliperJaw.position.set(0.202, 0.52, -0.48);
  group.add(caliperJaw);

  // Overhead steel LED light gantry mounted above bench
  const gantryPostGeo = trackG(new THREE.BoxGeometry(0.028, 0.78, 0.028));
  for (const gx of [-0.84, 0.84]) {
    const post = new THREE.Mesh(gantryPostGeo, matSteelFrame);
    post.position.set(gx, 0.36, -0.49);
    group.add(post);
  }
  const lightHood = new THREE.Mesh(trackG(new THREE.BoxGeometry(1.72, 0.036, 0.14)), matSteelFrame);
  lightHood.position.set(0, 0.74, -0.22);
  group.add(lightHood);
  const ledStrip = new THREE.Mesh(
    trackG(new THREE.PlaneGeometry(1.48, 0.06)),
    trackM(new THREE.MeshBasicMaterial({ color: 0xfef3c7 }))
  );
  ledStrip.rotation.x = Math.PI / 2;
  ledStrip.position.set(0, 0.72, -0.22);
  group.add(ledStrip);

  // DC Benchtop Power Supply (back-left corner of bench)
  const psuGroup = new THREE.Group();
  psuGroup.position.set(-0.62, 0, -0.26);
  psuGroup.rotation.y = 0.28;
  const psuCase = new THREE.Mesh(trackG(new THREE.BoxGeometry(0.22, 0.15, 0.24)), matSteelFrame);
  psuCase.position.y = 0.075;
  psuCase.castShadow = true;
  psuGroup.add(psuCase);
  const psuDisplay = new THREE.Mesh(
    trackG(new THREE.PlaneGeometry(0.11, 0.04)),
    trackM(new THREE.MeshBasicMaterial({ color: 0x38bdf8 }))
  );
  psuDisplay.position.set(-0.02, 0.105, 0.121);
  psuGroup.add(psuDisplay);
  const psuKnob = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.014, 0.014, 0.018, 12)), matChromeTool);
  psuKnob.rotation.x = Math.PI / 2;
  psuKnob.position.set(0.065, 0.075, 0.126);
  psuGroup.add(psuKnob);
  group.add(psuGroup);

  // Soldering Station & Solder Spool (back-right corner of bench)
  const solderGroup = new THREE.Group();
  solderGroup.position.set(0.58, 0, -0.27);
  solderGroup.rotation.y = -0.35;
  const stationBase = new THREE.Mesh(trackG(new THREE.BoxGeometry(0.16, 0.07, 0.15)), matSteelFrame);
  stationBase.position.y = 0.035;
  stationBase.castShadow = true;
  solderGroup.add(stationBase);
  const ironHolder = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.012, 0.018, 0.1, 10)), matChromeTool);
  ironHolder.position.set(0.04, 0.09, 0);
  ironHolder.rotation.z = -0.35;
  solderGroup.add(ironHolder);
  const statusBar = new THREE.Mesh(
    trackG(new THREE.BoxGeometry(0.055, 0.022, 0.004)),
    trackM(new THREE.MeshBasicMaterial({ color: 0xf97316 }))
  );
  statusBar.position.set(-0.03, 0.042, 0.076);
  solderGroup.add(statusBar);
  group.add(solderGroup);

  // Benchtop Hardware Storage Bins on shelf/back edge (M3 bolts, standoffs, spare spurs)
  for (let b = 0; b < 4; b++) {
    const bin = new THREE.Mesh(
      trackG(new THREE.BoxGeometry(0.095, 0.065, 0.11)),
      b % 2 === 0 ? matEmeraldBin : matRedTool
    );
    bin.position.set(0.32 + b * 0.11, 0.145, -0.42);
    bin.castShadow = true;
    group.add(bin);
  }

  // Heavy Cast Bench Vise clamped on front-right edge of workbench
  const viseGroup = new THREE.Group();
  viseGroup.position.set(0.68, 0.035, 0.34);
  viseGroup.rotation.y = -0.45;
  const viseBody = new THREE.Mesh(trackG(new THREE.BoxGeometry(0.12, 0.07, 0.09)), matSteelFrame);
  viseBody.castShadow = true;
  viseGroup.add(viseBody);
  const viseHandle = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.005, 0.005, 0.14, 8)), matChromeTool);
  viseHandle.rotation.z = Math.PI / 2;
  viseHandle.position.set(0, -0.01, 0.068);
  viseGroup.add(viseHandle);
  group.add(viseGroup);

  return {
    group,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}

export const RoverEngineeringShop: React.FC<Props> = ({ onLogEvent }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const onLogRef = useRef(onLogEvent);
  onLogRef.current = onLogEvent;

  const initialCfg = useMemo(loadSavedShopConfig, []);

  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('assemble');
  const [installedSet, setInstalledSet] = useState<Set<PartId>>(
    () => new Set<PartId>(initialCfg.enabledParts)
  );
  const [selectedPartId, setSelectedPartId] = useState<PartId>('chassis_deck');
  const [hoveredPartId, setHoveredPartId] = useState<PartId | null>(null);
  const [explodeFactor, setExplodeFactor] = useState<number>(0);
  const [cameraPreset, setCameraPreset] = useState<ShopCameraPreset>('workbench');
  const [spinWheelsActive, setSpinWheelsActive] = useState<boolean>(false);
  const [testActuatorActive, setTestActuatorActive] = useState<boolean>(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  const [hwConfig, setHwConfig] = useState<CustomRoverHardwareConfig>(initialCfg);

  // Refs synced to the stable WebGL loop
  const installedRef = useRef(installedSet);
  installedRef.current = installedSet;
  const selectedPartRef = useRef(selectedPartId);
  selectedPartRef.current = selectedPartId;
  const hoveredPartRef = useRef(hoveredPartId);
  hoveredPartRef.current = hoveredPartId;
  const explodeRef = useRef(explodeFactor);
  explodeRef.current = explodeFactor;
  const spinWheelsRef = useRef(spinWheelsActive);
  spinWheelsRef.current = spinWheelsActive;
  const testActuatorRef = useRef(testActuatorActive);
  testActuatorRef.current = testActuatorActive;
  const hwConfigRef = useRef(hwConfig);
  hwConfigRef.current = hwConfig;

  const rigRef = useRef<RoverRig | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const partAnimProgressRef = useRef<Partial<Record<PartId, number>>>(
    Object.fromEntries(ALL_PART_IDS.map((id) => [id, 1]))
  );
  const camTransitionRef = useRef<{
    active: boolean;
    camPos: THREE.Vector3;
    lookAt: THREE.Vector3;
  }>({
    active: false,
    camPos: new THREE.Vector3(0.46, 0.34, 0.46),
    lookAt: new THREE.Vector3(0, 0.12, 0),
  });

  // Sync hardware modifications immediately onto the live 3D rover mesh
  useEffect(() => {
    const rig = rigRef.current;
    if (!rig) return;
    rig.applyCustomHardwareConfig({
      ...hwConfig,
      enabledParts: Array.from(installedSet),
    });
  }, [hwConfig, installedSet]);

  // Computed CAD specifications from active hardware build
  const cadStats = useMemo(() => {
    const finish = FINISH_OPTIONS.find((f) => f.id === hwConfig.chassisFinish) ?? FINISH_OPTIONS[0];
    const wheel = WHEEL_OPTIONS.find((w) => w.id === hwConfig.wheelKit) ?? WHEEL_OPTIONS[0];
    const batt = BATTERY_OPTIONS.find((b) => b.id === hwConfig.batteryPack) ?? BATTERY_OPTIONS[1];
    const tool = TOOL_OPTIONS.find((t) => t.id === hwConfig.toolModule) ?? TOOL_OPTIONS[0];

    const baseElectronicsG = 610;
    const moduleMassRatio = installedSet.size / ROVER_PARTS.length;
    const totalMassG = Math.round(
      (finish.massG + wheel.massG + batt.massG + tool.massG + baseElectronicsG) *
        (0.35 + 0.65 * moduleMassRatio)
    );
    const totalPowerW = 14 + tool.powerW;
    const batteryWh = batt.capacityMah * 0.0037 * (batt.id === '15ah_4s' ? 4 : batt.id === '10ah_3s' ? 3 : 2);
    const estRuntimeMin = Math.round((batteryWh / totalPowerW) * 60);
    const maxGradeDeg = wheel.id === 'mud_wide_85' ? 28 : wheel.id === 'ag_lug_70' ? 23 : 18;
    const isDrivable = CORE_DRIVE_PARTS.every((id) => installedSet.has(id));

    return {
      totalMassG,
      totalPowerW,
      estRuntimeMin,
      maxGradeDeg,
      isDrivable,
      finishLabel: finish.label,
      wheelLabel: wheel.label,
      battLabel: batt.label,
      toolLabel: tool.label,
    };
  }, [hwConfig, installedSet]);

  const installPart = useCallback((partId: PartId) => {
    const spec = PART_BY_ID[partId];
    if (!spec) return;
    if (installedRef.current.has(partId)) {
      setSelectedPartId(partId);
      return;
    }
    if (!canInstallPart(partId, installedRef.current)) {
      const missingNames = spec.requires
        .filter((req) => !installedRef.current.has(req))
        .map((req) => PART_BY_ID[req].shortName)
        .join(' + ');
      onLogRef.current?.(
        `[Engineering Shop] Mount prerequisite (${missingNames}) before installing ${spec.shortName}.`
      );
      return;
    }
    partAnimProgressRef.current[partId] = 0;
    const next = new Set(installedRef.current);
    next.add(partId);
    installedRef.current = next;
    setInstalledSet(next);
    setSelectedPartId(partId);
    setHwConfig((prev) => ({ ...prev, enabledParts: Array.from(next) }));
    onLogRef.current?.(`[Engineering Shop] Installed Step ${spec.step}: ${spec.name}.`);
  }, []);

  const removePartAndDependents = useCallback((partId: PartId) => {
    if (partId === 'chassis_deck') return;
    const next = new Set(installedRef.current);
    const queue: PartId[] = [partId];
    while (queue.length > 0) {
      const cur = queue.shift()!;
      if (!next.has(cur)) continue;
      next.delete(cur);
      for (const spec of ROVER_PARTS) {
        if (spec.requires.includes(cur) && next.has(spec.id)) {
          queue.push(spec.id);
        }
      }
    }
    installedRef.current = next;
    setInstalledSet(next);
    setHwConfig((prev) => ({ ...prev, enabledParts: Array.from(next) }));
    onLogRef.current?.(`[Engineering Shop] Removed ${PART_BY_ID[partId].shortName} from workbench.`);
  }, []);

  const handleStartFromScratch = useCallback(() => {
    const next = new Set<PartId>(['chassis_deck']);
    installedRef.current = next;
    partAnimProgressRef.current.chassis_deck = 0;
    setInstalledSet(next);
    setSelectedPartId('chassis_deck');
    setSpinWheelsActive(false);
    setTestActuatorActive(false);
    setHwConfig((prev) => ({ ...prev, enabledParts: ['chassis_deck'] }));
    onLogRef.current?.('[Engineering Shop] Cleared bench to bare top deck — ready for part-by-part assembly.');
  }, []);

  const handleMountAll = useCallback(() => {
    const next = new Set<PartId>(ALL_PART_IDS);
    installedRef.current = next;
    ALL_PART_IDS.forEach((id) => {
      partAnimProgressRef.current[id] = installedSet.has(id) ? 1 : 0;
    });
    setInstalledSet(next);
    setHwConfig((prev) => ({ ...prev, enabledParts: ALL_PART_IDS }));
    onLogRef.current?.('[Engineering Shop] Mounted all 13 rover sub-assemblies onto workbench.');
  }, [installedSet]);

  const handleFocusPart = useCallback((partId: PartId) => {
    const rig = rigRef.current;
    const cam = cameraRef.current;
    if (!rig || !cam) return;
    const center = new THREE.Vector3();
    rig.getPartWorldCenter(partId, center);
    const dir = cam.position.clone().sub(center);
    if (dir.lengthSq() < 0.001) dir.set(0.32, 0.22, 0.34);
    dir.normalize();
    dir.y = Math.max(0.24, dir.y);
    dir.normalize();
    camTransitionRef.current.lookAt.copy(center);
    camTransitionRef.current.camPos.copy(center).addScaledVector(dir, 0.36);
    camTransitionRef.current.active = true;
  }, []);

  const handleSelectCameraPreset = useCallback((preset: ShopCameraPreset) => {
    setCameraPreset(preset);
    if (preset === 'top') {
      camTransitionRef.current.camPos.set(0.01, 0.62, 0.06);
      camTransitionRef.current.lookAt.set(0, 0.12, 0);
    } else if (preset === 'side') {
      camTransitionRef.current.camPos.set(0.02, 0.17, 0.56);
      camTransitionRef.current.lookAt.set(0.01, 0.12, 0);
    } else if (preset === 'front') {
      camTransitionRef.current.camPos.set(0.56, 0.22, 0.04);
      camTransitionRef.current.lookAt.set(0.04, 0.13, 0);
    } else {
      camTransitionRef.current.camPos.set(0.46, 0.34, 0.46);
      camTransitionRef.current.lookAt.set(0, 0.12, 0);
    }
    camTransitionRef.current.active = true;
  }, []);

  const handleSaveAndApplyBuild = useCallback(() => {
    const payload: CustomRoverHardwareConfig = {
      ...hwConfig,
      enabledParts: Array.from(installedSet),
      updatedAt: new Date().toISOString(),
    };
    try {
      window.localStorage.setItem(CUSTOM_ROVER_HW_STORAGE_KEY, JSON.stringify(payload));
      window.dispatchEvent(new CustomEvent('agrirover-custom-build', { detail: payload }));
      setSavedNotice('Build synced to 3D Field Fleet');
      onLogRef.current?.(
        `[Engineering Shop] Saved & applied custom rover build (${cadStats.finishLabel}, ${cadStats.wheelLabel}, ${cadStats.toolLabel}, ${cadStats.totalMassG}g) to Simulation Field.`
      );
      window.setTimeout(() => setSavedNotice(null), 3200);
    } catch {
      setSavedNotice('Browser storage unavailable');
    }
  }, [hwConfig, installedSet, cadStats]);

  // Mount isolated 3D Engineering Machine Shop scene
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
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(mount.clientWidth || 720, mount.clientHeight || 520);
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
    scene.background = new THREE.Color(0x18201d);
    scene.fog = new THREE.FogExp2(0x18201d, 0.22);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    // Warm overhead bench key + cool fill + rim backlight
    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x2a241c, 0.95);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.2);
    keyLight.position.set(1.2, 2.2, 1.4);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -0.9;
    keyLight.shadow.camera.right = 0.9;
    keyLight.shadow.camera.top = 0.9;
    keyLight.shadow.camera.bottom = -0.9;
    keyLight.shadow.bias = -0.0004;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.85);
    rimLight.position.set(-1.5, 1.4, -1.2);
    scene.add(rimLight);

    const benchTaskLight = new THREE.PointLight(0xfef3c7, 0.95, 2.4);
    benchTaskLight.position.set(0, 0.65, -0.15);
    scene.add(benchTaskLight);

    const camera = new THREE.PerspectiveCamera(
      40,
      (mount.clientWidth || 720) / (mount.clientHeight || 520),
      0.02,
      24
    );
    camera.position.set(0.46, 0.34, 0.46);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 0.2;
    controls.maxDistance = 1.45;
    controls.minPolarAngle = 0.08;
    controls.maxPolarAngle = Math.PI * 0.48;
    controls.target.set(0, 0.12, 0);
    controls.update();
    controlsRef.current = controls;

    controls.addEventListener('start', () => {
      camTransitionRef.current.active = false;
    });

    const textures = createProceduralTexturePack(renderer);
    const shopRoom = buildMachineShopRoom(textures.workbenchMat, textures.plywood);
    scene.add(shopRoom.group);

    const rig = buildRoverRig(textures);
    rig.applyCustomHardwareConfig(hwConfigRef.current);
    rigRef.current = rig;
    scene.add(rig.root);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Layer-1 Raycasting for interactive 3D part selection and socket snapping
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const _pointerNdc = new THREE.Vector2();
    let pointerDown: { x: number; y: number } | null = null;
    let lastHoverTs = 0;

    const pickPart = (ev: PointerEvent): PartId | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      _pointerNdc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      _pointerNdc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(_pointerNdc, camera);
      const hits = raycaster.intersectObjects(rig.hitboxes, false);
      const curInstalled = installedRef.current;
      for (const hit of hits) {
        const pid = hit.object.userData.partId as PartId | undefined;
        if (!pid) continue;
        if (curInstalled.has(pid) || canInstallPart(pid, curInstalled)) {
          return pid;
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
      const pid = pickPart(ev);
      if (pid !== hoveredPartRef.current) {
        hoveredPartRef.current = pid;
        setHoveredPartId(pid);
      }
      renderer.domElement.style.cursor = pid ? 'pointer' : 'grab';
    };
    const onPointerUp = (ev: PointerEvent) => {
      if (!pointerDown) return;
      const dist = Math.hypot(ev.clientX - pointerDown.x, ev.clientY - pointerDown.y);
      pointerDown = null;
      if (dist > 6) return;
      const pid = pickPart(ev);
      if (!pid) return;
      setSelectedPartId(pid);
      if (!installedRef.current.has(pid) && canInstallPart(pid, installedRef.current)) {
        installPart(pid);
      } else {
        setInspectorTab('modify');
      }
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
        const status = sync && gl.getSyncParameter ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.ALREADY_SIGNALED;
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
      const installed = installedRef.current;
      const explodeVal = explodeRef.current;
      const nextInstallable = getNextInstallablePart(installed);

      for (const spec of ROVER_PARTS) {
        const pg = rig.partGroups[spec.id];
        const gg = rig.ghostGroups[spec.id];
        if (installed.has(spec.id)) {
          pg.visible = true;
          gg.visible = false;
          const prevAnim = partAnimProgressRef.current[spec.id] ?? 1;
          const nextAnim = THREE.MathUtils.damp(prevAnim, 1, 9, dt);
          const animVal = Math.abs(1 - nextAnim) < 0.002 ? 1 : nextAnim;
          partAnimProgressRef.current[spec.id] = animVal;
          const dropT = 1 - animVal;
          const base = rig.basePartOffsets[spec.id] ?? [0, 0, 0];
          const tx = base[0] + spec.explodeOffset[0] * explodeVal + spec.dropOffset[0] * dropT;
          const ty = base[1] + spec.explodeOffset[1] * explodeVal + spec.dropOffset[1] * dropT;
          const tz = base[2] + spec.explodeOffset[2] * explodeVal + spec.dropOffset[2] * dropT;
          pg.position.x = THREE.MathUtils.damp(pg.position.x, tx, 11, dt);
          pg.position.y = THREE.MathUtils.damp(pg.position.y, ty, 11, dt);
          pg.position.z = THREE.MathUtils.damp(pg.position.z, tz, 11, dt);
        } else {
          pg.visible = false;
          const canInstall = canInstallPart(spec.id, installed);
          gg.visible = canInstall;
          if (canInstall) {
            const isPrimary = nextInstallable?.id === spec.id;
            gg.position.set(0, Math.sin(elapsed * 3.5) * 0.004, 0);
            gg.scale.setScalar(isPrimary ? 1.03 : 0.98);
          }
        }
      }

      rig.syncPartHighlights(selectedPartRef.current, hoveredPartRef.current);

      // Bench test animations: 4x AWD wheel rotation + actuator/servo sweep
      if (spinWheelsRef.current && installed.has('rover_wheels')) {
        const wheelSpeed = hwConfigRef.current.wheelKit === 'speed_tread_65' ? 6.5 : 4.2;
        rig.leftWheels.forEach((w) => {
          w.rotation.z -= dt * wheelSpeed;
        });
        rig.rightWheels.forEach((w) => {
          w.rotation.z -= dt * wheelSpeed;
        });
      }

      const activeTool = hwConfigRef.current.toolModule;
      if (activeTool !== 'pest_scoop') {
        const sweepRad = testActuatorRef.current && installed.has('estop_tool')
          ? Math.sin(elapsed * 2.4) * 0.72
          : null;
        rig.setFiringVisual(
          testActuatorRef.current && installed.has('estop_tool'),
          activeTool,
          elapsed,
          { x: 0.25, z: Math.sin(elapsed * 2.1) * 0.09 },
          false,
          sweepRad
        );
      }

      if (camTransitionRef.current.active) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, camTransitionRef.current.camPos.x, 7, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, camTransitionRef.current.camPos.y, 7, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, camTransitionRef.current.camPos.z, 7, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, camTransitionRef.current.lookAt.x, 8, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, camTransitionRef.current.lookAt.y, 8, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, camTransitionRef.current.lookAt.z, 8, dt);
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
      shopRoom.dispose();
      rig.dispose();
      textures.dispose();
      envTex.dispose();
      renderer.dispose();
    };
  }, [installPart]);

  const selectedSpec = PART_BY_ID[selectedPartId] ?? ROVER_PARTS[0];
  const nextPart = getNextInstallablePart(installedSet);
  const activePartLabel = hoveredPartId ? PART_BY_ID[hoveredPartId]?.name : selectedSpec.name;

  return (
    <section
      aria-label="3D Rover Engineering Shop"
      className="bg-white border border-emerald-900/12 rounded-xl overflow-hidden shadow-xs"
    >
      {/* Engineering Shop Title & Telemetry Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 border-b border-emerald-900/10 bg-[#F8FAF8]">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Wrench className="w-4 h-4 text-[#174D36] shrink-0" />
            <h3 className="text-base font-semibold tracking-tight text-slate-900">
              Rover Engineering Shop — Part-by-Part CAD Builder &amp; Mod Bench
            </h3>
          </div>
          <p className="text-xs text-slate-600 mt-1 tabular-nums flex flex-wrap items-center gap-x-2">
            <span>{installedSet.size} / {ROVER_PARTS.length} Assemblies Mounted</span>
            <span aria-hidden="true">·</span>
            <span>Mass {cadStats.totalMassG} g</span>
            <span aria-hidden="true">·</span>
            <span>Clearance {hwConfig.archClearanceMm} mm</span>
            <span aria-hidden="true">·</span>
            <span>Runtime ~{cadStats.estRuntimeMin} min</span>
            <span aria-hidden="true">·</span>
            <span className={cadStats.isDrivable ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'}>
              {cadStats.isDrivable ? 'Drivetrain Ready' : 'Needs Core Drivetrain'}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {savedNotice && (
            <span className="text-xs font-medium text-emerald-700 mr-1">{savedNotice}</span>
          )}
          <button
            type="button"
            onClick={handleStartFromScratch}
            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            title="Strip bench down to the top plate to assemble step by step"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Build From Scratch</span>
          </button>
          <button
            type="button"
            onClick={handleMountAll}
            disabled={installedSet.size === ROVER_PARTS.length}
            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-45 text-xs font-medium text-slate-700 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Hammer className="w-3.5 h-3.5 text-emerald-700" />
            <span>Mount All 13</span>
          </button>
          <button
            type="button"
            onClick={handleSaveAndApplyBuild}
            className="px-3.5 py-1.5 rounded-lg bg-[#174D36] hover:bg-[#1f6246] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 shadow-xs"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Apply Build to Field</span>
          </button>
        </div>
      </div>

      {/* Main 2-Column Studio Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
        {/* Left: Isolated Three.js Machine Shop Viewport */}
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const raw = e.dataTransfer.getData('application/x-rover-mod');
            if (!raw) return;
            try {
              const parsed = JSON.parse(raw) as {
                chassisFinish?: typeof hwConfig.chassisFinish;
                wheelKit?: typeof hwConfig.wheelKit;
                toolModule?: typeof hwConfig.toolModule;
                batteryPack?: typeof hwConfig.batteryPack;
              };
              setHwConfig((prev) => ({ ...prev, ...parsed }));
            } catch {
              // ignore malformed drag payload
            }
          }}
          className="lg:col-span-7 relative min-h-[500px] lg:min-h-[560px] bg-[#161e1b] border-b lg:border-b-0 lg:border-r border-emerald-900/12"
        >
          {/* Isolated WebGL canvas mount node (zero React children) */}
          <div ref={mountRef} className="absolute inset-0 w-full h-full touch-none" />

          {webglError && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#161e1b] p-6 text-center text-white">
              <div className="max-w-sm space-y-2">
                <div className="text-sm font-semibold">3D Machine Shop Fallback</div>
                <p className="text-xs text-slate-300">{webglError}</p>
              </div>
            </div>
          )}

          {/* Top-left unobtrusive active part readout */}
          {!webglError && (
            <div className="pointer-events-none absolute top-3 left-3 z-10 rounded-lg border border-white/15 bg-[#101815]/92 px-3 py-2 text-white shadow-md max-w-[85%]">
              <div className="text-[11px] font-semibold text-emerald-300 truncate">
                {activePartLabel}
              </div>
              <div className="text-[10px] text-slate-300 truncate">
                {nextPart
                  ? `Next socket open: Step ${nextPart.step} (${nextPart.shortName}) — click glowing box or Install`
                  : 'All 13 hardware assemblies fitted — click any 3D part to modify finish or dims'}
              </div>
            </div>
          )}

          {/* Bottom Unified Shop Control Dock (Solid dark surface, zero backdrop-blur) */}
          {!webglError && (
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 w-[min(640px,calc(100%-1.5rem))] rounded-xl border border-white/15 bg-[#101815]/94 px-3 py-2 text-white shadow-xl flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-2 text-[11px] text-slate-200">
                  <Layers className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>Explode</span>
                  <input
                    aria-label="CAD Exploded View"
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={explodeFactor}
                    onChange={(e) => setExplodeFactor(Number(e.target.value))}
                    className="w-20 accent-emerald-400 cursor-pointer"
                  />
                  <span className="font-mono tabular-nums text-[10px] w-7 text-right">
                    {Math.round(explodeFactor * 100)}%
                  </span>
                </label>

                <button
                  type="button"
                  onClick={() => setSpinWheelsActive((v) => !v)}
                  disabled={!installedSet.has('rover_wheels')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium flex items-center gap-1 cursor-pointer disabled:opacity-40 whitespace-nowrap ${
                    spinWheelsActive
                      ? 'bg-emerald-500 text-slate-950 font-semibold'
                      : 'bg-white/10 hover:bg-white/15 text-slate-100'
                  }`}
                >
                  {spinWheelsActive ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                  <span>Spin Wheels</span>
                </button>

                <button
                  type="button"
                  onClick={() => setTestActuatorActive((v) => !v)}
                  disabled={!installedSet.has('estop_tool') || hwConfig.toolModule === 'pest_scoop'}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium flex items-center gap-1 cursor-pointer disabled:opacity-40 whitespace-nowrap ${
                    testActuatorActive
                      ? 'bg-amber-400 text-slate-950 font-semibold'
                      : 'bg-white/10 hover:bg-white/15 text-slate-100'
                  }`}
                >
                  <Compass className="w-3 h-3" />
                  <span>Test Payload</span>
                </button>
              </div>

              <div className="flex items-center gap-1 bg-white/8 p-0.5 rounded-lg text-[10px]">
                {(['workbench', 'top', 'side', 'front'] as const).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleSelectCameraPreset(preset)}
                    className={`px-2 py-1 rounded capitalize font-medium cursor-pointer whitespace-nowrap ${
                      cameraPreset === preset
                        ? 'bg-emerald-500 text-slate-950 font-semibold'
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

        {/* Right: Part-by-Part Assembly Tree & Hardware Modification Console */}
        <div className="lg:col-span-5 flex flex-col justify-between bg-white">
          {/* Sub-navigation Tabs */}
          <div className="flex items-center justify-between gap-2 px-4 pt-3.5 pb-2.5 border-b border-slate-100">
            <div className="flex items-center gap-1 p-1 bg-[#F2F6F3] border border-emerald-900/10 rounded-lg">
              <button
                type="button"
                onClick={() => setInspectorTab('assemble')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                  inspectorTab === 'assemble'
                    ? 'bg-white text-emerald-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Cpu className="w-3.5 h-3.5" />
                <span>Assemble Parts ({installedSet.size}/13)</span>
              </button>
              <button
                type="button"
                onClick={() => setInspectorTab('modify')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                  inspectorTab === 'modify'
                    ? 'bg-white text-emerald-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>Modify Hardware</span>
              </button>
              <button
                type="button"
                onClick={() => setInspectorTab('builder')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                  inspectorTab === 'builder'
                    ? 'bg-white text-emerald-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Wrench className="w-3.5 h-3.5" />
                <span>3D Part-Builder</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => handleFocusPart(selectedPartId)}
              className="text-xs font-medium text-emerald-700 hover:text-emerald-900 cursor-pointer whitespace-nowrap"
            >
              Zoom Part
            </button>
          </div>

          {inspectorTab === 'assemble' ? (
            <div className="p-4 space-y-3.5 flex-1 flex flex-col justify-between">
              {/* Guided Next-Step Install Card */}
              <div className="rounded-lg border border-emerald-900/12 bg-[#F7FAF8] p-3 space-y-2">
                {nextPart ? (
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate">
                        Next Step {nextPart.step}: {nextPart.name}
                      </div>
                      <div className="text-[11px] text-slate-600 truncate">{nextPart.specLine}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        installPart(nextPart.id);
                        handleFocusPart(nextPart.id);
                      }}
                      className="px-3 py-1.5 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Install Part
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2 text-xs text-emerald-800">
                    <div className="flex items-center gap-1.5 font-semibold">
                      <ShieldCheck className="w-4 h-4" />
                      <span>All 13 hardware modules assembled and verified.</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setInspectorTab('modify')}
                      className="text-emerald-900 underline font-medium cursor-pointer whitespace-nowrap"
                    >
                      Customize Parts
                    </button>
                  </div>
                )}
              </div>

              {/* 13-Step Interactive Hardware Build List */}
              <div className="space-y-1.5 max-h-[250px] overflow-y-auto pr-1">
                {ROVER_PARTS.map((part) => {
                  const isInstalled = installedSet.has(part.id);
                  const isReady = canInstallPart(part.id, installedSet);
                  const isSelected = selectedPartId === part.id;
                  return (
                    <div
                      key={part.id}
                      onClick={() => {
                        setSelectedPartId(part.id);
                        handleFocusPart(part.id);
                      }}
                      className={`rounded-lg border px-2.5 py-2 flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                        isSelected
                          ? 'border-emerald-500 bg-emerald-50/70'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs font-medium text-slate-900">
                          <span className="font-mono tabular-nums text-[11px] text-slate-500 w-5">
                            {String(part.step).padStart(2, '0')}.
                          </span>
                          <span className="truncate">{part.shortName}</span>
                          <span className="text-[11px] text-slate-500 font-normal hidden sm:inline">
                            · {part.category}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {isInstalled ? (
                          <>
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                              <Check className="w-3.5 h-3.5" />
                              Mounted
                            </span>
                            {part.id !== 'chassis_deck' && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  removePartAndDependents(part.id);
                                }}
                                title={`Remove ${part.shortName}`}
                                className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </>
                        ) : isReady ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              installPart(part.id);
                            }}
                            className="px-2 py-1 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-semibold cursor-pointer"
                          >
                            Snap In
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            Needs {part.requires.map((r) => PART_BY_ID[r].shortName).join(' + ')}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Active Part Technical Sheet */}
              <div className="border-t border-slate-100 pt-3 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-900">{selectedSpec.name}</span>
                  <span className="font-mono text-[11px] text-slate-500">{selectedSpec.partNumber}</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">{selectedSpec.description}</p>
                <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                  {selectedSpec.specs.slice(0, 4).map((sp) => (
                    <div key={sp.label} className="bg-slate-50 rounded px-2 py-1">
                      <div className="text-slate-500">{sp.label}</div>
                      <div className="font-medium text-slate-800 truncate">{sp.value}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : inspectorTab === 'modify' ? (
            <div className="p-4 space-y-3.5 max-h-[505px] overflow-y-auto">
              {/* 1. Chassis Material & Finish */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                  <span>Chassis Plate Material</span>
                  <span className="font-normal text-slate-500">{cadStats.finishLabel}</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {FINISH_OPTIONS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setHwConfig((prev) => ({ ...prev, chassisFinish: f.id }))}
                      className={`px-2.5 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                        hwConfig.chassisFinish === f.id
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
                      <div className="text-[11px] text-slate-500 mt-0.5">{f.spec} · {f.massG}g</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* 2. Wheel & Tire Drivetrain Kit */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                  <span>Wheel &amp; Tire Drivetrain Kit</span>
                  <span className="font-normal text-slate-500">Climb ≤ {cadStats.maxGradeDeg}°</span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {WHEEL_OPTIONS.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => setHwConfig((prev) => ({ ...prev, wheelKit: w.id }))}
                      className={`px-2 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                        hwConfig.wheelKit === w.id
                          ? 'border-emerald-600 bg-emerald-50/70'
                          : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="text-xs font-medium text-slate-900 truncate">{w.label}</div>
                      <div className="text-[10px] text-slate-500 truncate mt-0.5">{w.spec}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* 3. Front Actuator / Field Payload */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                  <span>Front Field Payload Module</span>
                  <span className="font-normal text-slate-500">{cadStats.totalPowerW}W peak</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {TOOL_OPTIONS.map((t) => {
                    const Icon =
                      t.id === 'flame'
                        ? Flame
                        : t.id === 'grinder'
                        ? Settings2
                        : t.id === 'laser'
                        ? Zap
                        : ShieldCheck;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setHwConfig((prev) => ({ ...prev, toolModule: t.id }))}
                        className={`px-2.5 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                          hwConfig.toolModule === t.id
                            ? 'border-emerald-600 bg-emerald-50/70'
                            : 'border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-xs font-medium text-slate-900">
                          <Icon className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                          <span className="truncate">{t.label}</span>
                        </div>
                        <div className="text-[10px] text-slate-500 mt-0.5 truncate">{t.spec}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 4. Li-Ion Battery Pack Sizing */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                  <span className="inline-flex items-center gap-1">
                    <BatteryCharging className="w-3.5 h-3.5 text-emerald-700" />
                    Battery Pack Module
                  </span>
                  <span className="font-normal text-slate-500">~{cadStats.estRuntimeMin} min runtime</span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {BATTERY_OPTIONS.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setHwConfig((prev) => ({ ...prev, batteryPack: b.id }))}
                      className={`px-2 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                        hwConfig.batteryPack === b.id
                          ? 'border-emerald-600 bg-emerald-50/70'
                          : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="text-xs font-medium text-slate-900 truncate">{b.label}</div>
                      <div className="text-[10px] text-slate-500 truncate mt-0.5">{b.spec}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* 5. Mechanical Geometry Tuning Sliders */}
              <div className="space-y-2.5 pt-2 border-t border-slate-100">
                <div className="text-xs font-semibold text-slate-800">Mechanical Frame Dimensions</div>

                <label className="block text-xs">
                  <div className="flex items-center justify-between text-slate-600 mb-1">
                    <span>Arch Ground Clearance</span>
                    <span className="font-mono tabular-nums font-medium text-slate-900">
                      {hwConfig.archClearanceMm} mm
                    </span>
                  </div>
                  <input
                    aria-label="Arch Ground Clearance"
                    type="range"
                    min={95}
                    max={135}
                    step={1}
                    value={hwConfig.archClearanceMm}
                    onChange={(e) =>
                      setHwConfig((prev) => ({ ...prev, archClearanceMm: Number(e.target.value) }))
                    }
                    className="w-full accent-[#174D36] cursor-pointer"
                  />
                </label>

                <label className="block text-xs">
                  <div className="flex items-center justify-between text-slate-600 mb-1">
                    <span>Camera Gantry Overhang Reach</span>
                    <span className="font-mono tabular-nums font-medium text-slate-900">
                      {hwConfig.gantryReachMm} mm
                    </span>
                  </div>
                  <input
                    aria-label="Camera Gantry Overhang Reach"
                    type="range"
                    min={150}
                    max={215}
                    step={1}
                    value={hwConfig.gantryReachMm}
                    onChange={(e) =>
                      setHwConfig((prev) => ({ ...prev, gantryReachMm: Number(e.target.value) }))
                    }
                    className="w-full accent-[#174D36] cursor-pointer"
                  />
                </label>

                <label className="block text-xs">
                  <div className="flex items-center justify-between text-slate-600 mb-1">
                    <span>Wheel Track Stance Width</span>
                    <span className="font-mono tabular-nums font-medium text-slate-900">
                      {hwConfig.trackWidthMm} mm
                    </span>
                  </div>
                  <input
                    aria-label="Wheel Track Stance Width"
                    type="range"
                    min={156}
                    max={204}
                    step={2}
                    value={hwConfig.trackWidthMm}
                    onChange={(e) =>
                      setHwConfig((prev) => ({ ...prev, trackWidthMm: Number(e.target.value) }))
                    }
                    className="w-full accent-[#174D36] cursor-pointer"
                  />
                </label>
              </div>
            </div>
          ) : (
            <div className="p-4 space-y-3.5 max-h-[505px] overflow-y-auto">
              <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900 flex items-center justify-between">
                <div>
                  <div className="font-semibold flex items-center gap-1.5">
                    <Wrench className="w-4 h-4 text-emerald-700" />
                    Interactive 3D Part-Builder Tray
                  </div>
                  <div className="text-[11px] text-slate-600 mt-0.5">
                    Click or drag modules to snap them onto your custom weeding robot chassis in real-time.
                  </div>
                </div>
                <div className="text-right font-mono font-bold text-emerald-800 bg-white px-2.5 py-1 rounded border border-emerald-200">
                  {cadStats.totalMassG}g Total
                </div>
              </div>

              {/* Category 1: Chassis Frame Finish */}
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-slate-800">1. Chassis Plate Module</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {FINISH_OPTIONS.map((f) => (
                    <div
                      key={f.id}
                      draggable
                      onDragStart={(e) => e.dataTransfer.setData('application/x-rover-mod', JSON.stringify({ chassisFinish: f.id }))}
                      onClick={() => setHwConfig((prev) => ({ ...prev, chassisFinish: f.id }))}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => setHwConfig((prev) => ({ ...prev, chassisFinish: f.id }))}
                      className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer flex flex-col justify-between ${
                        hwConfig.chassisFinish === f.id
                          ? 'border-emerald-600 bg-emerald-50/80 shadow-xs'
                          : 'border-slate-200 hover:border-emerald-300 bg-white'
                      }`}
                    >
                      <div className="flex items-center gap-2 text-xs font-medium text-slate-900">
                        <span className="w-3 h-3 rounded-sm border border-black/15 shrink-0" style={{ backgroundColor: f.swatch }} />
                        <span className="truncate">{f.label}</span>
                      </div>
                      <div className="text-[10px] text-slate-500 mt-1">{f.spec} · {f.massG}g</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Category 2: Motor Drivetrain & Wheels */}
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-slate-800">2. Motor &amp; Wheel Drivetrain Module</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {WHEEL_OPTIONS.map((w) => (
                    <div
                      key={w.id}
                      draggable
                      onDragStart={(e) => e.dataTransfer.setData('application/x-rover-mod', JSON.stringify({ wheelKit: w.id }))}
                      onClick={() => setHwConfig((prev) => ({ ...prev, wheelKit: w.id }))}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => setHwConfig((prev) => ({ ...prev, wheelKit: w.id }))}
                      className={`p-2 rounded-lg border text-left transition-all cursor-pointer ${
                        hwConfig.wheelKit === w.id
                          ? 'border-emerald-600 bg-emerald-50/80 shadow-xs'
                          : 'border-slate-200 hover:border-emerald-300 bg-white'
                      }`}
                    >
                      <div className="text-xs font-medium text-slate-900 truncate">{w.label}</div>
                      <div className="text-[10px] text-slate-500 truncate mt-0.5">{w.massG}g</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Category 3: Tool Payloads */}
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-slate-800">3. Front Tool Payload Module</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {TOOL_OPTIONS.map((t) => (
                    <div
                      key={t.id}
                      draggable
                      onDragStart={(e) => e.dataTransfer.setData('application/x-rover-mod', JSON.stringify({ toolModule: t.id }))}
                      onClick={() => setHwConfig((prev) => ({ ...prev, toolModule: t.id }))}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => setHwConfig((prev) => ({ ...prev, toolModule: t.id }))}
                      className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                        hwConfig.toolModule === t.id
                          ? 'border-emerald-600 bg-emerald-50/80 shadow-xs'
                          : 'border-slate-200 hover:border-emerald-300 bg-white'
                      }`}
                    >
                      <div className="text-xs font-medium text-slate-900 truncate">{t.label}</div>
                      <div className="text-[10px] text-slate-500 truncate mt-0.5">{t.powerW}W · {t.massG}g</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Category 4: Battery Sizing Pack */}
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-slate-800">4. Battery Power Pack Module</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {BATTERY_OPTIONS.map((b) => (
                    <div
                      key={b.id}
                      draggable
                      onDragStart={(e) => e.dataTransfer.setData('application/x-rover-mod', JSON.stringify({ batteryPack: b.id }))}
                      onClick={() => setHwConfig((prev) => ({ ...prev, batteryPack: b.id }))}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => setHwConfig((prev) => ({ ...prev, batteryPack: b.id }))}
                      className={`p-2 rounded-lg border text-left transition-all cursor-pointer ${
                        hwConfig.batteryPack === b.id
                          ? 'border-emerald-600 bg-emerald-50/80 shadow-xs'
                          : 'border-slate-200 hover:border-emerald-300 bg-white'
                      }`}
                    >
                      <div className="text-xs font-medium text-slate-900 truncate">{b.label}</div>
                      <div className="text-[10px] text-slate-500 truncate mt-0.5">{b.capacityMah}mAh</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
