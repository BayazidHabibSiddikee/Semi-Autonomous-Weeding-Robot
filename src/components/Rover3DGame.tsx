import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createStudioEnvironment } from '../rendering/studioEnvironment';
import {
  AlertTriangle,
  BarChart3,
  BatteryCharging,
  BatteryFull,
  BatteryLow,
  BatteryMedium,
  BatteryWarning,
  Box,
  Building2,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  CloudRain,
  Compass,
  Crosshair,
  DoorOpen,
  Flame,
  Gamepad2,
  GitBranch,
  Layers,
  Maximize2,
  Minimize2,
  PanelRight,
  Palette,
  Pause,
  Play,
  Radar,
  RotateCcw,
  RadioTower,
  ScanSearch,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Sprout,
  Terminal,
  Trash2,
  Users,
  Video,
  Volume2,
  VolumeX,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import {
  ActiveWaterBotFeedState,
  buildAquacultureSystem,
  buildTransportBotRig,
  buildWaterFeederBotRig,
  PondRuntimeState,
  TransportBotRig,
  WaterFeederBotRig,
} from '../game/aquacultureSystem';
import {
  buildControlCenter,
  ControlCenterHandle,
} from '../game/controlCenterBuilder';
import {
  buildGameEnvironments,
  ChargingDockVisualState,
  FieldEnvironmentHandle,
} from '../game/environmentBuilder';
import {
  buildFarmAnimalsSystem,
  RoverAnimalContext,
} from '../game/farmAnimalsSystem';
import {
  buildNeighborFarmsSystem,
  NeighborFarmerSnapshot,
  NeighborFarmsHandle,
  NeighborFarmsTotals,
} from '../game/neighborFarmsSystem';
import { CROP_FIELDS, CROP_FIELD_BY_ID } from '../game/fieldTypesCatalog';
import {
  CameraViewEntity,
  FieldAnalyticsSnapshot,
  FieldMissionEngine,
  ManualInputState,
} from '../game/fieldMissionEngine';
import {
  BotCommandMode,
  BotManualInput,
  FleetDigitalTwinSimulator,
  FleetDigitalTwinSnapshot,
} from '../game/fleetNetworkSimulator';
import { buildRoverRig, RoverRig } from '../game/roverModelBuilder';
import {
  canInstallPart,
  CORE_DRIVE_PARTS,
  getNextInstallablePart,
  PART_BY_ID,
  ROVER_PARTS,
} from '../game/roverPartsCatalog';
import { AudioSynthStatus, soundEngine } from '../game/soundEngine';
import { createProceduralTexturePack } from '../game/textures';
import {
  CameraPreset,
  ControlMode,
  CropFieldId,
  CUSTOM_ROVER_HW_STORAGE_KEY,
  CustomRoverHardwareConfig,
  FieldObstacleKind,
  GameHudSnapshot,
  GamePhase,
  ObstaclePolicy,
  PartId,
  PathPatternMode,
  TreatmentToolType,
} from '../game/types';
import {
  AQUACULTURE_PONDS,
  CHARGING_STATION_BOUNDS,
  CONTROL_CENTER_BOUNDS,
  ESTATE_FIELD_BY_ID,
  ESTATE_HALF_X,
  ESTATE_HALF_Z,
  EstateFieldId,
  FishPondSpec,
  HERO_FIELD_OFFSET,
  NEIGHBOR_FARMS,
  NeighborFarmSpec,
} from '../game/worldLayout';
import { ControlRoomConsole, RoomViewMode } from './ControlRoomConsole';
import {
  LidarPointCloudRadarOverlay,
  LidarRadarOrientation,
} from './LidarPointCloudRadarOverlay';
import {
  CameraOverlayOptions,
  computeEntityNdvi,
  RightPanelTab,
  RoverRightPanel,
} from './RoverRightPanel';
import { FieldDensitySummary, LiveSensorSample } from './RoverSensorDashboard';
import { LidarScanFrame, scanLidarPointCloud360 } from '../game/lidarRadarScanner';
import {
  DEFAULT_SIM_ROVER_CUSTOMIZATION,
  getChassisSkinPreset,
  getLaserColorPreset,
  getLidarMountPreset,
  loadSavedSimulationCustomization,
  SIM_ROVER_CUSTOMIZATION_STORAGE_KEY,
  SimulationRoverCustomization,
} from '../game/roverCustomization';
import { AudioEffectsMixerPanel } from './AudioEffectsMixerPanel';
import { FleetNetworkPanel, type FleetSnapshot } from './FleetNetworkPanel';
import { LaserCalibrationOverlay } from './LaserCalibrationOverlay';
import { RoverCustomizationPanel } from './RoverCustomizationPanel';
import { RoverWeatherOverlayPanel } from './RoverWeatherOverlayPanel';
import {
  computeLaserOpticalMetrics,
  DEFAULT_LASER_CALIBRATION,
  LaserCalibrationConfig,
  loadSavedLaserCalibration,
  saveLaserCalibration,
} from '../game/laserCalibration';
import { evaluateBotLogicGraph } from '../game/botLogicGraphEngine';
import { FarmWorldBiomeSelector } from './FarmWorldBiomeSelector';
import {
  AGRICULTURAL_REGIONS,
  AgriSeasonId,
  computeEffectiveEnvironment,
  evaluateCropSuitability,
  getFarmStageSpec,
} from '../game/farmCareerCatalog';
import { solveSnapGridEngineering } from '../game/snapGridBuilderEngine';
import { stepSnapGridRover } from '../game/snapGridRoverDynamics';
import { applyRobotStudioLaser } from '../game/robotStudioTreatment';
import { sanitizeExternalSpeedMps } from '../game/externalMotionSafety';
import { assessFieldHarvest } from '../game/fieldHarvestAssessment';
import { buildSnapGridRoverThreeGroup, SnapGridRigMeshHandle } from '../game/snapGridRigMesh';
import { careerEconomyStore } from '../services/careerEconomyService';
import {
  computeWeatherSoilTraction,
  formatWindCompassLabel,
  loadSavedWeatherConfig,
  normalizeWeatherConfig,
  saveWeatherOverlayConfig,
  WEATHER_SYNC_EVENT,
  WeatherOverlayConfig,
} from '../game/weatherPhysics';

interface Props {
  localPlotId?: import('../game/verifiedFieldPhysics').VerifiedPlotId;
  initialFieldCrop?: CropFieldId;
  estopActive: boolean;
  eventLog?: string[];
  onLogEvent?: (msg: string) => void;
  onClearLog?: () => void;
  sharedFleetSimulator?: FleetDigitalTwinSimulator;
  onOpenNavigation?: () => void;
  onOpenControlCenter?: () => void;
}

const FIELD_SCENARIOS = [
  { id: 'starter', label: 'Starter plot', fieldType: 'tomato' as CropFieldId, seed: 42, note: 'Balanced starter environment' },
  { id: 'dense', label: 'Dense growth trial', fieldType: 'chili' as CropFieldId, seed: 93, note: 'Higher weed-density crop environment' },
  { id: 'precision', label: 'Precision crop trial', fieldType: 'lettuce' as CropFieldId, seed: 217, note: 'Low-canopy crop recognition environment' },
  { id: 'mixed', label: 'Mixed field trial', fieldType: 'corn' as CropFieldId, seed: 314, note: 'Variable obstacle placement and crop layout' },
] as const;

const DEFAULT_INSTALLED: PartId[] = ['chassis_deck'];
const ALL_PART_IDS: PartId[] = ROVER_PARTS.map((p) => p.id);

interface SafeWebGL2Init {
  canvas: HTMLCanvasElement;
  context: WebGL2RenderingContext;
  isSoftwareGl: boolean;
  antialias: boolean;
  powerPreference: WebGLPowerPreference;
}

function tryAcquireWebGL2(
  antialias: boolean,
  powerPreference: WebGLPowerPreference
): { canvas: HTMLCanvasElement; context: WebGL2RenderingContext } | null {
  const canvas = document.createElement('canvas');
  const suppressCreationError = (event: Event) => {
    event.preventDefault();
  };
  canvas.addEventListener('webglcontextcreationerror', suppressCreationError, false);
  let context: WebGL2RenderingContext | null = null;
  try {
    context = canvas.getContext('webgl2', {
      alpha: true,
      depth: true,
      stencil: false,
      antialias,
      premultipliedAlpha: true,
      preserveDrawingBuffer: false,
      powerPreference,
      failIfMajorPerformanceCaveat: false,
    }) as WebGL2RenderingContext | null;
  } catch {
    context = null;
  } finally {
    canvas.removeEventListener('webglcontextcreationerror', suppressCreationError, false);
  }
  if (!context) return null;
  return { canvas, context };
}

function createSafeWebGL2Context(): SafeWebGL2Init | null {
  if (typeof document === 'undefined') return null;
  try {
    let powerPreference: WebGLPowerPreference = 'high-performance';
    let antialias = true;
    let acquired = tryAcquireWebGL2(true, 'high-performance');

    if (!acquired) {
      powerPreference = 'default';
      antialias = false;
      acquired = tryAcquireWebGL2(false, 'default');
    }

    if (!acquired) return null;

    const ext = acquired.context.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : acquired.context.RENDERER;
    const gpu = String(acquired.context.getParameter(param) ?? '');
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);

    // On software renderers, disable MSAA for smoother frame pacing
    if (isSoftwareGl && antialias) {
      acquired.context.getExtension('WEBGL_lose_context')?.loseContext();
      const nonMsaa = tryAcquireWebGL2(false, powerPreference) ?? tryAcquireWebGL2(false, 'default');
      if (!nonMsaa) return null;
      return {
        canvas: nonMsaa.canvas,
        context: nonMsaa.context,
        isSoftwareGl,
        antialias: false,
        powerPreference,
      };
    }

    return {
      canvas: acquired.canvas,
      context: acquired.context,
      isSoftwareGl,
      antialias,
      powerPreference,
    };
  } catch {
    return null;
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
const _observerEye = new THREE.Vector3();
const _observerLook = new THREE.Vector3();
const _observerOffset = new THREE.Vector3();
const _seatLocal = new THREE.Vector3(-0.10, 0.285, 0.13);
const _seatWorld = new THREE.Vector3();
const _cvRight = new THREE.Vector3();
const _cvUp = new THREE.Vector3();
const _cvCorner = new THREE.Vector3();

// Fast linear-to-sRGB LUT for crisp, naturally exposed WebGLRenderTarget camera frames
const SRGB_LUT = new Uint8Array(256);
for (let i = 0; i < 256; i++) {
  const lin = Math.min(1, (i / 255) * 1.12);
  SRGB_LUT[i] = Math.min(255, Math.round(Math.pow(lin, 1 / 2.2) * 255));
}

export const Rover3DGame: React.FC<Props> = ({
  localPlotId = 'north',
  initialFieldCrop = 'tomato',
  estopActive,
  eventLog = [],
  onLogEvent,
  onClearLog,
  sharedFleetSimulator,
  onOpenNavigation,
  onOpenControlCenter,
}) => {
  const localPlotRef=useRef(localPlotId);
  localPlotRef.current=localPlotId;
  const initialCropRef=useRef(initialFieldCrop);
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
  const [gamepadName, setGamepadName] = useState<string | null>(null);
  const [gamepadStandardMapping, setGamepadStandardMapping] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [rightPanelOpen, setRightPanelOpen] = useState<boolean>(false);
  const [rightPanelTab, setRightPanelTab] = useState<RightPanelTab>('camera');
  const [panelExpanded, setPanelExpanded] = useState<boolean>(false);
  const [camOptions, setCamOptions] = useState<CameraOverlayOptions>({
    showBoxes: true,
    showExgMask: false,
    showDepthPath: true,
    sensor2Mode: 'ndvi',
  });
  const [liveDetections, setLiveDetections] = useState<CameraViewEntity[]>([]);
  const [muted, setMuted] = useState<boolean>(() => soundEngine.isMuted());
  const [audioSynthOpen, setAudioSynthOpen] = useState<boolean>(false);
  const [audioMixerModalOpen, setAudioMixerModalOpen] = useState<boolean>(false);
  const [audioStatus, setAudioStatus] = useState<AudioSynthStatus>(() =>
    soundEngine.getAudioStatus()
  );
  const [servoTestActive, setServoTestActive] = useState<boolean>(false);
  const [customization, setCustomization] = useState<SimulationRoverCustomization>(() =>
    loadSavedSimulationCustomization()
  );
  const [customPanelOpen, setCustomPanelOpen] = useState<boolean>(false);
  const [laserCalibration, setLaserCalibration] = useState<LaserCalibrationConfig>(() =>
    loadSavedLaserCalibration()
  );
  const [laserCalOpen, setLaserCalOpen] = useState<boolean>(false);
  const [laserPreviewActive, setLaserPreviewActive] = useState<boolean>(false);

  useEffect(() => {
    const unsubMute = soundEngine.subscribe((nextMuted) => setMuted(nextMuted));
    const unsubStatus = soundEngine.subscribeStatus((snap) => setAudioStatus(snap));
    return () => {
      unsubMute();
      unsubStatus();
    };
  }, []);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [observerMode, setObserverMode] = useState(false);
  const [fleetPanelOpen, setFleetPanelOpen] = useState(false);
  const [eventConsoleOpen, setEventConsoleOpen] = useState(false);
  const [fpvStreamOpen, setFpvStreamOpen] = useState(false);
  const [fpvExpanded, setFpvExpanded] = useState(false);
  const [fpvShowBoxes, setFpvShowBoxes] = useState(true);
  const [fpvShowCrops, setFpvShowCrops] = useState(false);
  const [fpvShowExgMask, setFpvShowExgMask] = useState(false);
  const [fpvStats, setFpvStats] = useState<{
    weedCount: number;
    targetedCount: number;
    topConfidencePct: number;
    speciesSummary: string;
    fps: number;
  }>({
    weedCount: 0,
    targetedCount: 0,
    topConfidencePct: 0,
    speciesSummary: 'Scanning row',
    fps: 0,
  });
  const fpvStreamOpenRef = useRef(false);
  fpvStreamOpenRef.current = fpvStreamOpen;
  const fpvShowBoxesRef = useRef(true);
  fpvShowBoxesRef.current = fpvShowBoxes;
  const fpvShowCropsRef = useRef(false);
  fpvShowCropsRef.current = fpvShowCrops;
  const fpvShowExgMaskRef = useRef(false);
  fpvShowExgMaskRef.current = fpvShowExgMask;
  const fpvCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [worldCvOverlayOpen, setWorldCvOverlayOpen] = useState(false);
  const [worldCvStats, setWorldCvStats] = useState<{
    detected: number;
    locked: number;
    avgConfPct: number;
  }>({
    detected: 0,
    locked: 0,
    avgConfPct: 0,
  });
  const worldCvOverlayOpenRef = useRef(false);
  worldCvOverlayOpenRef.current = worldCvOverlayOpen;
  const worldCvCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [lidarRadarOpen, setLidarRadarOpen] = useState(false);
  const [lidarRadarExpanded, setLidarRadarExpanded] = useState(false);
  const [lidarRangeM, setLidarRangeM] = useState(4);
  const [lidarOrientation, setLidarOrientation] = useState<LidarRadarOrientation>('head_up');
  const [lidarIncludeCrops, setLidarIncludeCrops] = useState(true);
  const lidarRadarOpenRef = useRef(false);
  lidarRadarOpenRef.current = lidarRadarOpen;
  const lidarRangeMRef = useRef(4);
  lidarRangeMRef.current = lidarRangeM;
  const lidarIncludeCropsRef = useRef(true);
  lidarIncludeCropsRef.current = lidarIncludeCrops;
  const [lidarScanFrame, setLidarScanFrame] = useState<LidarScanFrame>(() => ({
    points: [],
    alerts: [],
    nearestAlert: null,
    criticalCount: 0,
    warningCount: 0,
    totalPoints: 0,
    rangeM: 4,
    heroWorldX: HERO_FIELD_OFFSET.x,
    heroWorldZ: HERO_FIELD_OFFSET.z,
    heroHeadingRad: 0,
  }));
  const fleetPanelOpenRef = useRef(false);
  fleetPanelOpenRef.current = fleetPanelOpen;
  const [show3DTopologyLabels, setShow3DTopologyLabels] = useState(true);
  const show3DTopologyLabelsRef = useRef(true);
  show3DTopologyLabelsRef.current = show3DTopologyLabels;
  const [fleetScreenTags, setFleetScreenTags] = useState<
    Array<{
      id: string;
      x: number;
      y: number;
      rssi?: number;
      snr?: number;
      online: boolean;
      linkMode: 'direct' | 'mesh' | 'offline';
      nextHop: string | null;
      isSupervisory: boolean;
    }>
  >([]);
  const fleetSimRef = useRef<FleetDigitalTwinSimulator>(
    sharedFleetSimulator ?? new FleetDigitalTwinSimulator()
  );
  if (sharedFleetSimulator) {
    fleetSimRef.current = sharedFleetSimulator;
  }
  const [fleetLiveSnap, setFleetLiveSnap] = useState<FleetDigitalTwinSnapshot>(() =>
    fleetSimRef.current.getSnapshot()
  );
  const gatewayOverrideSnapRef = useRef<FleetSnapshot | null>(null);
  const handleFleetSnapshot = useCallback((snapshot: FleetSnapshot | null) => {
    gatewayOverrideSnapRef.current = snapshot;
    if (!snapshot) {
      setFleetScreenTags([]);
    }
  }, []);

  // Neighboring manual farms & perimeter crop-snatch security state
  const [neighborPanelOpen, setNeighborPanelOpen] = useState(false);
  const [neighborRaidsEnabled, setNeighborRaidsEnabled] = useState(true);
  const neighborRaidsEnabledRef = useRef(true);
  neighborRaidsEnabledRef.current = neighborRaidsEnabled;
  const neighborFarmsHandleRef = useRef<NeighborFarmsHandle | null>(null);
  const neighborFocusRef = useRef<{
    active: boolean;
    camPos: THREE.Vector3;
    lookAt: THREE.Vector3;
  }>({
    active: false,
    camPos: new THREE.Vector3(),
    lookAt: new THREE.Vector3(),
  });
  const [neighborFarmsSnap, setNeighborFarmsSnap] = useState<{
    farmers: NeighborFarmerSnapshot[];
    totals: NeighborFarmsTotals;
  }>({
    farmers: [],
    totals: {
      totalSnatchedCrops: 0,
      totalDamagedCrops: 0,
      totalDeterred: 0,
      activeTrespassers: 0,
      raidsEnabled: true,
    },
  });

  // Control Center walk-in & desk console state
  const [inControlRoom, setInControlRoom] = useState(false);
  const inControlRoomRef = useRef(false);
  inControlRoomRef.current = inControlRoom;
  const [roomViewMode, setRoomViewMode] = useState<RoomViewMode>('console');
  const roomViewModeRef = useRef<RoomViewMode>('console');
  roomViewModeRef.current = roomViewMode;
  const [selectedRoomField, setSelectedRoomField] = useState<EstateFieldId | 'all'>('all');
  const selectedRoomFieldRef = useRef<EstateFieldId | 'all'>('all');
  selectedRoomFieldRef.current = selectedRoomField;
  const [selectedRoomBotId, setSelectedRoomBotId] = useState<string>('rover-01');
  const selectedRoomBotRef = useRef<string>('rover-01');
  selectedRoomBotRef.current = selectedRoomBotId;
  const controlCenterRef = useRef<ControlCenterHandle | null>(null);
  const fleetManualInputRef = useRef<BotManualInput>({
    forward: false,
    backward: false,
    left: false,
    right: false,
    fire: false,
  });

  const [observerRiding, setObserverRiding] = useState(false);
  const [fieldEditorActive, setFieldEditorActive] = useState(false);
  const [editorHazard, setEditorHazard] = useState<FieldObstacleKind | 'paint'>('rock');
  const [soilMoisture, setSoilMoisture] = useState(32);
  const soilMoistureRef = useRef(32);
  const [soilCompaction, setSoilCompaction] = useState(45);
  const soilCompactionRef = useRef(45);
  const [fieldWeather, setFieldWeather] = useState<'clear' | 'overcast' | 'rain'>('clear');
  const [weatherConfig, setWeatherConfig] = useState<WeatherOverlayConfig>(() =>
    sharedFleetSimulator?.getWeatherConditions() ?? loadSavedWeatherConfig()
  );
  const weatherConfigRef = useRef<WeatherOverlayConfig>(weatherConfig);
  weatherConfigRef.current = weatherConfig;
  const [weatherPanelOpen, setWeatherPanelOpen] = useState(false);
  const [hasSavedField, setHasSavedField] = useState(() => {
    try { return typeof window !== 'undefined' && Boolean(window.localStorage.getItem('weeding-rover-field-preset-v1')); }
    catch { return false; }
  });
  const [biomeSelectorOpen, setBiomeSelectorOpen] = useState(false);
  const [autoCycleSeasons, setAutoCycleSeasons] = useState(false);
  const [careerSnap, setCareerSnap] = useState(() => careerEconomyStore.getSnapshot());
  const careerRef = useRef(careerSnap);
  careerRef.current = careerSnap;
  const lastClimateSigRef = useRef(
    `${careerSnap.career.activeRegion}:${careerSnap.career.activeSeason}:${careerSnap.career.activeHazard}`
  );
  useEffect(() => {
    const syncStage = () => {
      const next = careerEconomyStore.getSnapshot();
      setCareerSnap(next);
      envHandleRef.current?.applyStageProgression(
        getFarmStageSpec(next.career.farmStage).unlockedFieldIds
      );
      const env = computeEffectiveEnvironment(
        next.career.activeRegion,
        next.career.activeSeason,
        next.career.activeHazard
      );
      engineRef.current.setBiomeEnvironment(env);
      envHandleRef.current?.setBiomeVisuals(env.region.biomeVisuals);
      const climateSig = `${next.career.activeRegion}:${next.career.activeSeason}:${next.career.activeHazard}`;
      if (lastClimateSigRef.current !== climateSig) {
        lastClimateSigRef.current = climateSig;
        soilMoistureRef.current = env.soilMoisturePct;
        setSoilMoisture(env.soilMoisturePct);
        engineRef.current.setSoilProperties(env.soilMoisturePct, soilCompactionRef.current);
        envHandleRef.current?.setSoilMoisture(env.soilMoisturePct);
        const nextRain = Math.min(94, Math.round(env.rainfallMmHr * 2.5));
        const hazardWind =
          next.career.activeHazard === 'flood'
            ? 28
            : next.career.activeHazard === 'heatwave'
            ? 22
            : next.career.activeRegion === 'himalayan'
            ? 20
            : next.career.activeRegion === 'arid'
            ? 18
            : 11;
        const nextWeather = saveWeatherOverlayConfig({
          ...weatherConfigRef.current,
          enabled: true,
          rainIntensityPct: nextRain,
          windSpeedKmh: hazardWind,
        });
        setWeatherConfig(nextWeather);
        weatherConfigRef.current = nextWeather;
        engineRef.current.setWeatherConfig(nextWeather);
        sharedFleetSimulator?.setWeatherConditions(nextWeather);
        onLogRef.current?.(
          `[Biome] ${env.region.name} (${next.career.activeSeason} · ${next.career.activeHazard}): ${env.temperatureC}°C, ${env.rainfallMmHr} mm/hr, pH ${env.soilPh.toFixed(1)}, ${env.elevationM}m · Grip ${Math.round(env.tractionMultiplier * 100)}%, Bat ${Math.round(env.batteryEfficiencyFactor * 100)}%.`
        );
      }
    };
    syncStage();
    return careerEconomyStore.subscribe(syncStage);
  }, [sharedFleetSimulator]);

  useEffect(() => {
    if (!autoCycleSeasons) return;
    const order: AgriSeasonId[] = ['spring', 'summer', 'monsoon', 'winter'];
    const id = window.setInterval(() => {
      const cur = careerRef.current.career.activeSeason;
      const nextSeason = order[(order.indexOf(cur) + 1) % order.length];
      careerEconomyStore.setEnvironment({ season: nextSeason });
    }, 7000);
    return () => window.clearInterval(id);
  }, [autoCycleSeasons]);
  const fieldEditorRef = useRef(false);
  const editorHazardRef = useRef<FieldObstacleKind | 'paint'>('rock');
  const soilPaintRef = useRef<Array<{ x: number; z: number; moisture: number }>>([]);
  const observerWalkTimeRef = useRef(0);
  const observerModeRef = useRef(false);
  const observerRidingRef = useRef(false);
  const observerPositionRef = useRef(new THREE.Vector3(0, 0, 2.35));
  const observerYawRef = useRef(Math.PI / 2);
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
  const customizationRef = useRef<SimulationRoverCustomization>(customization);
  const laserCalibrationRef = useRef<LaserCalibrationConfig>(laserCalibration);
  const laserPreviewActiveRef = useRef<boolean>(laserPreviewActive);
  const laserPreviewTimerRef = useRef<number | null>(null);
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
  const gamepadInputRef = useRef<ManualInputState>({ forward: false, backward: false, left: false, right: false, fire: false });
  const gamepadNameRef = useRef<string | null>(null);
  const gamepadMappingRef = useRef(false);
  const gamepadEstopHeldRef = useRef(false);
  const gamepadNeedsNeutralRef = useRef(false);
  const rewardedAdShowingRef = useRef(false);
  const partAnimProgressRef = useRef<Record<PartId, number>>(
    Object.fromEntries(ROVER_PARTS.map((p) => [p.id, 1])) as Record<PartId, number>
  );
  const camTransitionActiveRef = useRef<boolean>(true);
  const cameraObjRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsObjRef = useRef<OrbitControls | null>(null);
  const roverRigRef = useRef<RoverRig | null>(null);
  const envHandleRef = useRef<FieldEnvironmentHandle | null>(null);
  const sceneObjRef = useRef<THREE.Scene | null>(null);
  const sunLightRef = useRef<THREE.DirectionalLight | null>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight | null>(null);
  const rimLightRef = useRef<THREE.DirectionalLight | null>(null);
  const onLogRef = useRef(onLogEvent);
  onLogRef.current = onLogEvent;
  const [, refreshHarvestControls] = useState(0);
  const harvestCurrentField = useCallback(() => {
    const snapshot=careerEconomyStore.getSnapshot();
    if (!snapshot.cloudFieldReady && !careerEconomyStore.canHarvestLocalCrop(fieldTypeRef.current,localPlotRef.current)) {
      onLogRef.current?.('[Harvest] Plant and water this crop in the Crop planner before harvesting.');
      return;
    }
    const harvest = engineRef.current.claimHarvest();
    if (!harvest.claimed) {
      if (!harvest.eligible) {
        onLogRef.current?.(`[Harvest] Clear ${harvest.requiredWeeds} weeds and keep ${harvest.requiredSafeCrops} of ${harvest.totalCrops} crops safe. Current result ${harvest.clearedWeeds} weeds and ${harvest.safeCrops} safe crops.`);
      }
      return;
    }
    refreshHarvestControls((value) => value + 1);
    const cropId = fieldTypeRef.current;
    const claimId = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}_${Math.random().toString(36).slice(2)}`;
    void careerEconomyStore.recordGameplayAction({
      rewardId: `harvest_${claimId}`,
      summary: `Harvested one ${cropId} crate after field work`,
      harvestsDelta: 1,
      cropId,
      plotId:localPlotRef.current,
      bonusFc: 0,
    }).then((credited) => {
      onLogRef.current?.(credited === null
        ? '[Harvest] Cloud credit is paused until field results can be verified.'
        : `[Harvest] One ${cropId} crate added to inventory. Sell it at the market to earn Farm Coins.`);
    });
  }, []);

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
    customizationRef.current = customization;
    roverRigRef.current?.setRoverCustomization(customization);
    try {
      window.localStorage.setItem(
        SIM_ROVER_CUSTOMIZATION_STORAGE_KEY,
        JSON.stringify(customization)
      );
    } catch {
      // ignore storage quota errors
    }
  }, [customization]);

  useEffect(() => {
    laserCalibrationRef.current = laserCalibration;
    roverRigRef.current?.setLaserCalibration(laserCalibration);
    engineRef.current.setLaserCalibration(laserCalibration);
    saveLaserCalibration(laserCalibration);
  }, [laserCalibration]);

  useEffect(() => {
    return () => {
      if (laserPreviewTimerRef.current !== null) {
        window.clearTimeout(laserPreviewTimerRef.current);
      }
    };
  }, []);

  const prevEstopPropRef = useRef<boolean>(estopActive);
  useEffect(() => {
    estopRef.current = estopActive;
    roverRigRef.current?.setEstopPressed(estopActive);
    const wasEstop = prevEstopPropRef.current;
    prevEstopPropRef.current = estopActive;
    if (estopActive) {
      engineRef.current.triggerEstop();
      soundEngine.stopMotorHum();
      soundEngine.updateProximityWarning(null);
      if (!wasEstop) {
        soundEngine.playEstopAlert();
      }
    } else if (engineRef.current.state === 'ESTOP') {
      engineRef.current.recoverFromEstop();
      if (wasEstop) {
        soundEngine.playEstopClear();
      }
    } else if (wasEstop) {
      soundEngine.playEstopClear();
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
    window.dispatchEvent(new CustomEvent('agrifarma-field-crop-changed',{detail:{cropId:nextFieldType}}));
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

  useEffect(() => {
    if (initialCropRef.current!=='tomato') handleSelectFieldType(initialCropRef.current);
  }, [handleSelectFieldType]);

  useEffect(() => {
    const onExternalSelectField = (ev: Event) => {
      const fieldId = (ev as CustomEvent<{ fieldId?: CropFieldId }>).detail?.fieldId;
      if (fieldId && CROP_FIELD_BY_ID[fieldId]) {
        handleSelectFieldType(fieldId);
      }
    };
    window.addEventListener('agrifarma-select-field', onExternalSelectField);
    return () => window.removeEventListener('agrifarma-select-field', onExternalSelectField);
  }, [handleSelectFieldType]);

  useEffect(() => {
    const onRewardedAdState = (event: Event) => {
      const showing = (event as CustomEvent<{ showing?: boolean }>).detail?.showing === true;
      rewardedAdShowingRef.current = showing;
      if (showing) {
        gamepadNeedsNeutralRef.current = true;
        gamepadInputRef.current = { forward: false, backward: false, left: false, right: false, fire: false };
        soundEngine.stopMotorHum();
        soundEngine.updateProximityWarning(null);
      }
    };
    window.addEventListener('agrifarma-rewarded-ad-state', onRewardedAdState);
    return () => window.removeEventListener('agrifarma-rewarded-ad-state', onRewardedAdState);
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
      setCustomPanelOpen(false);
      setWeatherPanelOpen(false);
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
    engineRef.current.setWeatherConfig(weatherConfigRef.current);
    engineRef.current.setLaserCalibration(laserCalibrationRef.current);
    engineRef.current.setSoilProperties(soilMoistureRef.current, soilCompactionRef.current);
    envHandleRef.current?.setFieldType(fieldTypeRef.current);
    envHandleRef.current?.setSoilMoisture(soilMoistureRef.current);
    engineRef.current.controlMode = controlMode;
    setPhase('field');
    setCameraPreset('orbit');
    setCustomPanelOpen(false);
    setLaserCalOpen(false);
    setWeatherPanelOpen(false);
    setRightPanelOpen(true);
    setRightPanelTab('camera');
    camTransitionActiveRef.current = true;
    const spec = CROP_FIELD_BY_ID[fieldTypeRef.current];
    onLogRef.current?.(`[Field] Deployed custom-built rover into ${spec.name} (${spec.modelClass}).`);
  }, [controlMode]);

  const enterWorkshopMode = useCallback(() => {
    engineRef.current.running = false;
    soundEngine.stopMotorHum();
    partFocusRef.current.active = false;
    inControlRoomRef.current = false;
    setInControlRoom(false);
    observerModeRef.current = false;
    setObserverMode(false);
    setWeatherPanelOpen(false);
    setPhase('workshop');
    setCameraPreset('orbit');
    setRightPanelTab('specs');
    camTransitionActiveRef.current = true;
  }, []);

  const enterControlRoom = useCallback(() => {
    if (phaseRef.current !== 'field') return;
    observerModeRef.current = false;
    observerRidingRef.current = false;
    fieldEditorRef.current = false;
    setObserverMode(false);
    setObserverRiding(false);
    setFieldEditorActive(false);
    partFocusRef.current.active = false;
    inControlRoomRef.current = true;
    setInControlRoom(true);
    roomViewModeRef.current = 'console';
    setRoomViewMode('console');
    camTransitionActiveRef.current = true;
    setFleetLiveSnap(fleetSimRef.current.getSnapshot());
    onLogRef.current?.('[Control Center] Entered Control Room desk — commanding 12 free-roaming rovers across 16 crop fields.');
  }, []);

  const exitControlRoom = useCallback(() => {
    fleetSimRef.current.setManualControl(null);
    fleetManualInputRef.current = { forward: false, backward: false, left: false, right: false, fire: false };
    manualInputRef.current = { forward: false, backward: false, left: false, right: false, fire: false };
    inControlRoomRef.current = false;
    setInControlRoom(false);
    roomViewModeRef.current = 'console';
    setRoomViewMode('console');
    if (controlsObjRef.current) {
      controlsObjRef.current.maxDistance = 135;
    }
    setCameraPreset('orbit');
    camTransitionActiveRef.current = true;
    onLogRef.current?.('[Control Center] Exited Control Room to estate overview.');
  }, []);

  const enterControlRoomRef = useRef(enterControlRoom);
  enterControlRoomRef.current = enterControlRoom;
  const exitControlRoomRef = useRef(exitControlRoom);
  exitControlRoomRef.current = exitControlRoom;

  const handleRoomSelectField = useCallback((fid: EstateFieldId | 'all') => {
    setSelectedRoomField(fid);
    selectedRoomFieldRef.current = fid;
    if (fid !== 'all') {
      const firstBot = ESTATE_FIELD_BY_ID[fid].botIds[0];
      setSelectedRoomBotId(firstBot);
      selectedRoomBotRef.current = firstBot;
    }
    if (inControlRoomRef.current && roomViewModeRef.current === 'console') {
      camTransitionActiveRef.current = true;
    }
  }, []);

  const handleRoomSelectBot = useCallback((deviceId: string) => {
    setSelectedRoomBotId(deviceId);
    selectedRoomBotRef.current = deviceId;
    if (roomViewModeRef.current === 'spectate') {
      camTransitionActiveRef.current = true;
    }
  }, []);

  const handleRoomChangeViewMode = useCallback((mode: RoomViewMode) => {
    setRoomViewMode(mode);
    roomViewModeRef.current = mode;
    camTransitionActiveRef.current = true;
    if (controlsObjRef.current) {
      controlsObjRef.current.maxDistance = mode === 'console' ? 1.55 : 135;
    }
  }, []);

  const handleRoomCommandBot = useCallback(
    (target: string | 'all' | EstateFieldId, mode: BotCommandMode) => {
      fleetSimRef.current.setBotCommand(target, mode);
      if (mode !== 'manual') {
        fleetManualInputRef.current = { forward: false, backward: false, left: false, right: false, fire: false };
        fleetSimRef.current.updateManualInput(fleetManualInputRef.current);
      }
      const affectsHero = target === 'all' || target === 'north' || target === 'rover-01';
      if (affectsHero) {
        if (mode === 'auto' || mode === 'patrol') {
          setControlMode('auto');
          engineRef.current.controlMode = 'auto';
          engineRef.current.running = true;
          manualInputRef.current = { forward: false, backward: false, left: false, right: false, fire: false };
        } else if (mode === 'hold' || mode === 'return' || mode === 'charge') {
          engineRef.current.running = false;
          manualInputRef.current = { forward: false, backward: false, left: false, right: false, fire: false };
        } else if (mode === 'manual') {
          setControlMode('manual');
          engineRef.current.controlMode = 'manual';
          engineRef.current.running = false;
        }
      } else if (mode === 'manual' && engineRef.current.controlMode === 'manual') {
        // Isolate manual steering strictly to the newly driven bot
        setControlMode('auto');
        engineRef.current.controlMode = 'auto';
        manualInputRef.current = { forward: false, backward: false, left: false, right: false, fire: false };
      }
      setFleetLiveSnap(fleetSimRef.current.getSnapshot());
    },
    []
  );

  const handleRoomSetTool = useCallback(
    (target: string | 'all' | EstateFieldId, tool: TreatmentToolType) => {
      fleetSimRef.current.setBotTool(target, tool);
      if (target === 'all' || target === 'north' || target === 'rover-01') {
        setSelectedTool(tool);
      }
      setFleetLiveSnap(fleetSimRef.current.getSnapshot());
    },
    []
  );

  const handleRoomManualInput = useCallback((key: keyof BotManualInput, active: boolean) => {
    fleetManualInputRef.current[key] = active;
    fleetSimRef.current.updateManualInput(fleetManualInputRef.current);
    manualInputRef.current[key] = false;
  }, []);

  const toggleMute = useCallback(() => {
    const next = !soundEngine.isMuted();
    if (!next) {
      soundEngine.unlock();
    }
    soundEngine.setMuted(next);
    setMuted(next);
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

  // Unlock Web Audio seamlessly on first user gesture in the Simulation Lab
  useEffect(() => {
    const unlockOnGesture = () => {
      if (!soundEngine.isMuted()) {
        soundEngine.unlock();
      }
    };
    window.addEventListener('pointerdown', unlockOnGesture, { passive: true });
    window.addEventListener('keydown', unlockOnGesture, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockOnGesture);
      window.removeEventListener('keydown', unlockOnGesture);
    };
  }, []);

  // Keyboard shortcuts (H to collapse HUD, M to mute audio, WASD/Arrows/F for Manual Drive, Space for E-Stop)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      if (e.code === 'KeyM') {
        toggleMute();
        return;
      }
      if (e.code === 'KeyH') {
        setDockCollapsed((prev) => !prev);
        return;
      }
      if (e.code === 'KeyI') {
        setRightPanelOpen((prev) => {
          const next = !prev;
          if (next) {
            setCustomPanelOpen(false);
            setLaserCalOpen(false);
            setWeatherPanelOpen(false);
          }
          return next;
        });
        return;
      }
      if (e.code === 'KeyO') {
        setLaserCalOpen((prev) => {
          const next = !prev;
          if (next) {
            setRightPanelOpen(false);
            setCustomPanelOpen(false);
            setWeatherPanelOpen(false);
            setFpvExpanded(false);
          }
          return next;
        });
        return;
      }
      if (e.code === 'KeyV' && phaseRef.current === 'field') {
        setFpvStreamOpen((prev) => {
          const next = !prev;
          onLogRef.current?.(
            next
              ? '[FPV Stream] Live rover FPV camera stream with OpenCV weed bounding boxes enabled.'
              : '[FPV Stream] Live rover FPV camera stream closed.'
          );
          return next;
        });
        return;
      }
      if (e.code === 'KeyL' && phaseRef.current === 'field') {
        setLidarRadarOpen((prev) => {
          const next = !prev;
          onLogRef.current?.(
            next
              ? '[LiDAR Radar] 360-degree point cloud radar & proximity alert overlay enabled.'
              : '[LiDAR Radar] 360-degree point cloud radar overlay closed.'
          );
          return next;
        });
        return;
      }
      if (e.code === 'KeyB' && phaseRef.current === 'field') {
        setWorldCvOverlayOpen((prev) => {
          const next = !prev;
          onLogRef.current?.(
            next
              ? '[CV Overlay] Real-time 3D OpenCV bounding boxes & confidence scores enabled.'
              : '[CV Overlay] Real-time 3D OpenCV bounding box overlay hidden.'
          );
          return next;
        });
        return;
      }
      if (e.code === 'Escape') {
        if (inControlRoomRef.current) {
          exitControlRoomRef.current();
        }
        if (observerModeRef.current) {
          observerModeRef.current = false;
          observerRidingRef.current = false;
          setObserverMode(false);
          setObserverRiding(false);
          setCameraPreset('orbit');
          camTransitionActiveRef.current = true;
        }
        setFpvStreamOpen(false);
        setFpvExpanded(false);
        setWorldCvOverlayOpen(false);
        setLidarRadarOpen(false);
        setLidarRadarExpanded(false);
        setRightPanelOpen(false);
        setCustomPanelOpen(false);
        setLaserCalOpen(false);
        setWeatherPanelOpen(false);
        return;
      }
      if (e.code === 'KeyE' && observerModeRef.current) {
        observerRidingRef.current = !observerRidingRef.current;
        observerYawRef.current = observerRidingRef.current ? 0 : engineRef.current.headingRad;
        setObserverRiding(observerRidingRef.current);
        if (!observerRidingRef.current) {
          observerPositionRef.current.set(
            HERO_FIELD_OFFSET.x + engineRef.current.x - 0.35,
            0,
            HERO_FIELD_OFFSET.z + engineRef.current.z - 0.35
          );
        }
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
      const applyDriveKey = (key: keyof ManualInputState, active: boolean, ev?: KeyboardEvent) => {
        if (inControlRoomRef.current) {
          fleetManualInputRef.current[key] = active;
          fleetSimRef.current.updateManualInput(fleetManualInputRef.current);
          manualInputRef.current[key] = false;
          if (active && ev) ev.preventDefault();
        } else {
          manualInputRef.current[key] = active;
        }
      };

      switch (e.code) {
        case 'KeyW':
        case 'ArrowUp':
          applyDriveKey('forward', true, e);
          break;
        case 'KeyS':
        case 'ArrowDown':
          applyDriveKey('backward', true, e);
          break;
        case 'KeyA':
        case 'ArrowLeft':
          applyDriveKey('left', true, e);
          break;
        case 'KeyD':
        case 'ArrowRight':
          applyDriveKey('right', true, e);
          break;
        case 'KeyF':
          applyDriveKey('fire', true);
          break;
        case 'Space':
          e.preventDefault();
          if (engineRef.current.state === 'ESTOP') {
            engineRef.current.recoverFromEstop();
            soundEngine.playEstopClear();
          } else {
            engineRef.current.triggerEstop();
            soundEngine.playEstopAlert();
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
      const releaseDriveKey = (key: keyof ManualInputState) => {
        manualInputRef.current[key] = false;
        fleetManualInputRef.current[key] = false;
        fleetSimRef.current.updateManualInput(fleetManualInputRef.current);
      };
      switch (e.code) {
        case 'KeyW':
        case 'ArrowUp':
          releaseDriveKey('forward');
          break;
        case 'KeyS':
        case 'ArrowDown':
          releaseDriveKey('backward');
          break;
        case 'KeyA':
        case 'ArrowLeft':
          releaseDriveKey('left');
          break;
        case 'KeyD':
        case 'ArrowRight':
          releaseDriveKey('right');
          break;
        case 'KeyF':
          releaseDriveKey('fire');
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [toggleMute]);

  // =========================================================================
  // STABLE ONE-TIME THREE.JS WEBGL INITIALIZATION & GAME LOOP
  // =========================================================================
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const glInit = createSafeWebGL2Context();
    if (!glInit) {
      setWebglError(
        'WebGL2 hardware or software rendering is disabled in this browser context. You can use Engineering Lab and Control Center for full 2D fleet simulation.'
      );
      return;
    }

    const { isSoftwareGl } = glInit;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas: glInit.canvas,
        context: glInit.context,
        antialias: glInit.antialias,
        powerPreference: glInit.powerPreference,
      });
    } catch {
      glInit.context.getExtension('WEBGL_lose_context')?.loseContext();
      setWebglError(
        'WebGL2 hardware or software rendering is unavailable in this browser context. You can use Engineering Lab and Control Center for full 2D fleet simulation.'
      );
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
    const envTarget = createStudioEnvironment(renderer);
    scene.environment = envTarget.texture;

    // Balanced 3-point warm/cool lighting rig
    const hemiLight = new THREE.HemisphereLight(0xdff0fa, 0x6b563e, 0.85);
    scene.add(hemiLight);
    hemiLightRef.current = hemiLight;

    const sunLight = new THREE.DirectionalLight(0xfff4e0, 2.2);
    sunLight.position.set(18, 28, 16);
    sunLight.castShadow = !isSoftwareGl;
    sunLight.shadow.mapSize.set(isSoftwareGl ? 1024 : 2048, isSoftwareGl ? 1024 : 2048);
    sunLight.shadow.camera.near = 0.5;
    sunLight.shadow.camera.far = 96;
    const d = 36.0;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.02;
    scene.add(sunLight);
    sunLightRef.current = sunLight;

    const rimLight = new THREE.DirectionalLight(0xbbe0f8, 0.72);
    rimLight.position.set(-14, 10, -12);
    scene.add(rimLight);
    rimLightRef.current = rimLight;

    const _skyClearColor = new THREE.Color();
    const _skyStormColor = new THREE.Color(0x5b6e70);
    const _fogStormColor = new THREE.Color(0x697c7d);

    const camera = new THREE.PerspectiveCamera(
      44,
      (mount.clientWidth || 1280) / (mount.clientHeight || 720),
      0.02,
      320
    );
    camera.position.set(26.0, 22.0, 34.0);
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
    controls.maxDistance = 135;
    controls.minPolarAngle = 0.08;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.target.set(0, 0.4, 0);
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

    // Build procedural textures, rover rig, Control Center, and environments
    const textures = createProceduralTexturePack(renderer);
    const roverRig = buildRoverRig(textures);
    roverRig.setToolType(selectedToolRef.current);
    roverRig.setRoverCustomization(customizationRef.current);
    roverRig.setLaserCalibration(laserCalibrationRef.current);
    const syncSavedCustomBuild = () => {
      try {
        const raw = window.localStorage.getItem(CUSTOM_ROVER_HW_STORAGE_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw) as CustomRoverHardwareConfig;
        if (!parsed || typeof parsed !== 'object') return;
        roverRig.applyCustomHardwareConfig(parsed);
        roverRig.setRoverCustomization(customizationRef.current);
        roverRig.setLaserCalibration(laserCalibrationRef.current);
        if (parsed.toolModule === 'flame' || parsed.toolModule === 'grinder' || parsed.toolModule === 'laser') {
          setSelectedTool(parsed.toolModule);
        }
        if (Array.isArray(parsed.enabledParts) && parsed.enabledParts.length > 0) {
          setInstalledSet(new Set<PartId>(parsed.enabledParts));
        }
      } catch {
        // ignore invalid saved engineering build
      }
    };
    syncSavedCustomBuild();
    roverRig.setRoverCustomization(customizationRef.current);
    roverRig.setLaserCalibration(laserCalibrationRef.current);
    const onCustomBuildUpdated = () => syncSavedCustomBuild();
    window.addEventListener('agrirover-custom-build', onCustomBuildUpdated);
    roverRigRef.current = roverRig;
    scene.add(roverRig.root);

    const controlCenter = buildControlCenter(renderer);
    controlCenterRef.current = controlCenter;
    scene.add(controlCenter.group);

    // Fleet network overlay: 12 active bots across the 6 crop zones + rooftop LoRa gateway links & 50 IoT sensors.
    const fleetScene = new THREE.Group();
    fleetScene.name = 'fleet-network-overlay';
    scene.add(fleetScene);

    const gatewayRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.18, 0.004, 6, 48),
      new THREE.MeshBasicMaterial({ color: 0x37e5a5, transparent: true, opacity: 0.65 })
    );
    gatewayRing.rotation.x = -Math.PI / 2;
    gatewayRing.position.set(0, 0.05, 0);
    gatewayRing.visible = false;
    fleetScene.add(gatewayRing);

    type FleetVisualNode = {
      root: THREE.Group;
      link: THREE.Line;
      beacon: THREE.Mesh;
      fireMesh: THREE.Mesh;
      beamMesh: THREE.Mesh;
      targetRing: THREE.Mesh;
      pestDome: THREE.Mesh | null;
      pestScoop: THREE.Group | null;
      waterRig: WaterFeederBotRig | null;
      transportRig: TransportBotRig | null;
      leftWheels: THREE.Object3D[];
      rightWheels: THREE.Object3D[];
      hitbox: THREE.Mesh;
      geometries: THREE.BufferGeometry[];
      materials: THREE.Material[];
      targetX: number;
      targetZ: number;
      targetHeading: number;
      linkMode: 'direct' | 'mesh' | 'offline';
      nextHop: string | null;
      isSupervisory: boolean;
      isSurveillance: boolean;
      isPestControl: boolean;
      isWaterFeeder: boolean;
      isTransport: boolean;
      isHero: boolean;
      firing: boolean;
      speedMps: number;
      cargoRatio: number;
      wheelAngle: number;
      weedTargetWX: number | null;
      weedTargetWZ: number | null;
    };
    const fleetVisualNodes = new Map<string, FleetVisualNode>();
    const fleetHitboxes: THREE.Mesh[] = [];
    const fleetPalette = [0xfbbf24, 0x46d9a2, 0x60a5fa, 0xc084fc, 0xfb7185, 0x2dd4bf, 0xa3e635, 0xf97316, 0x818cf8, 0xe879f9, 0x38bdf8, 0xfacc15];

    // 50 Soil & Climate IoT sensor stakes rendered when Fleet Network is active
    const sensorPinGeo = new THREE.CylinderGeometry(0.008, 0.01, 0.06, 6);
    const sensorPinMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const sensorNodesMesh = new THREE.InstancedMesh(sensorPinGeo, sensorPinMat, 50);
    sensorNodesMesh.frustumCulled = false;
    sensorNodesMesh.visible = false;
    const _sensorDummy = new THREE.Object3D();
    const _sensorColor = new THREE.Color();
    fleetScene.add(sensorNodesMesh);

    // Game-scale walk-in observer character (~0.92m tall, fits cleanly through the 1.9m Control Center doorway)
    const observer = new THREE.Group();
    const observerSuit = new THREE.MeshStandardMaterial({ color: 0x2f855a, roughness: 0.82 });
    const observerSkin = new THREE.MeshStandardMaterial({ color: 0xd9a77c, roughness: 0.9 });
    const observerBoots = new THREE.MeshStandardMaterial({ color: 0x25332d, roughness: 0.95 });
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.018, 3, 6), observerSuit);
    torso.position.y = 0;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.008, 10, 8), observerSkin);
    head.position.y = 0.02;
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
    observer.scale.setScalar(12);
    observer.position.copy(observerPositionRef.current);
    observer.visible = false;
    scene.add(observer);

    const editorGround = new THREE.Mesh(
      new THREE.PlaneGeometry(8.6, 6.2),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, colorWrite: false, depthWrite: false, side: THREE.DoubleSide })
    );
    editorGround.rotation.x = -Math.PI / 2;
    editorGround.position.set(HERO_FIELD_OFFSET.x, 0.006, HERO_FIELD_OFFSET.z);
    scene.add(editorGround);

    const envHandle = buildGameEnvironments(textures);
    envHandleRef.current = envHandle;
    envHandle.setBiomeVisuals(
      AGRICULTURAL_REGIONS[careerRef.current.career.activeRegion].biomeVisuals
    );
    envHandle.setSoilMoisture(soilMoisture);
    envHandle.applyStageProgression(
      getFarmStageSpec(careerRef.current.career.farmStage).unlockedFieldIds
    );
    scene.add(envHandle.workshopGroup);
    scene.add(envHandle.fieldGroup);

    const customBeamGeo = new THREE.CylinderGeometry(0.01, 0.022, 0.45, 8);
    customBeamGeo.translate(0, -0.225, 0);
    const customBeamMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.82,
    });
    const customBeamMesh = new THREE.Mesh(customBeamGeo, customBeamMat);
    customBeamMesh.visible = false;
    const customBotState: {
      handle: SnapGridRigMeshHandle | null;
      signature: string;
      x: number;
      z: number;
      yaw: number;
      wheelAngle: number;
      linearVelocityMps: number;
      yawRateRadS: number;
      stepRemainderS: number;
      coreTick: number;
      batteryPct: number;
      blockedObstacleId: number | null;
    } = {
      handle: null,
      signature: '',
      x: HERO_FIELD_OFFSET.x - 1.35,
      z: HERO_FIELD_OFFSET.z + 1.4,
      yaw: 0,
      wheelAngle: 0,
      linearVelocityMps: 0,
      yawRateRadS: 0,
      stepRemainderS: 0,
      coreTick: 0,
      batteryPct: 100,
      blockedObstacleId: null,
    };

    const farmAnimals = buildFarmAnimalsSystem();
    scene.add(farmAnimals.group);
    const neighborFarms = buildNeighborFarmsSystem();
    neighborFarms.group.visible = phaseRef.current === 'field';
    scene.add(neighborFarms.group);
    neighborFarmsHandleRef.current = neighborFarms;
    const aquaculture = buildAquacultureSystem();
    aquaculture.group.visible = phaseRef.current === 'field';
    scene.add(aquaculture.group);
    const animalRoverContexts: RoverAnimalContext[] = [];
    const dockedChargingVisuals: ChargingDockVisualState[] = [];
    const activeWaterBots: ActiveWaterBotFeedState[] = [];
    let lastNeighborUiPush = 0;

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

    const pickControlCenterOrBot = (
      ev: PointerEvent
    ): { kind: 'controlCenter' } | { kind: 'bot'; deviceId: string } | null => {
      if (phaseRef.current !== 'field') return null;
      const rect = renderer.domElement.getBoundingClientRect();
      _rayMouse.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      _rayMouse.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.layers.set(0);
      raycaster.setFromCamera(_rayMouse, camera);
      const botHits = raycaster.intersectObjects(fleetHitboxes, false);
      if (botHits.length > 0 && inControlRoomRef.current) {
        const did = botHits[0].object.userData.fleetDeviceId as string | undefined;
        raycaster.layers.set(1);
        if (did) return { kind: 'bot', deviceId: did };
      }
      if (!inControlRoomRef.current) {
        const ccHits = raycaster.intersectObjects(controlCenter.hitboxes, false);
        raycaster.layers.set(1);
        if (ccHits.length > 0) return { kind: 'controlCenter' };
      }
      raycaster.layers.set(1);
      return null;
    };

    const onPointerMove = (ev: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverCheck < 50) return;
      lastHoverCheck = now;
      const pid = pickPartAtEvent(ev);
      setHoveredPartId(pid);
      if (pid) {
        renderer.domElement.style.cursor = 'pointer';
        return;
      }
      const worldHit = pickControlCenterOrBot(ev);
      renderer.domElement.style.cursor = worldHit ? 'pointer' : 'grab';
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
          const localX = groundHit.point.x - HERO_FIELD_OFFSET.x;
          const localZ = groundHit.point.z - HERO_FIELD_OFFSET.z;
          if (editorHazardRef.current === 'paint') {
            const patch = { x: localX, z: localZ, moisture: soilMoistureRef.current };
            soilPaintRef.current.push(patch);
            if (soilPaintRef.current.length > 48) soilPaintRef.current.shift();
            envHandle.paintSoilAt(patch.x, patch.z, patch.moisture);
            onLogRef.current?.('[Field Editor] Painted a soil moisture patch at (' + patch.x.toFixed(2) + ', ' + patch.z.toFixed(2) + ').');
          } else {
            const placed = engineRef.current.addObstacleAt(editorHazardRef.current, localX, localZ);
            if (placed) {
              envHandle.syncFieldEntities(engineRef.current.crops, engineRef.current.weeds, engineRef.current.obstacles);
              envHandle.syncPathVisualization(engineRef.current.getPathVisualization());
              onLogRef.current?.('[Field Editor] Placed ' + editorHazardRef.current + ' at (' + localX.toFixed(2) + ', ' + localZ.toFixed(2) + ').');
            } else onLogRef.current?.('[Field Editor] ' + engineRef.current.statusNote);
          }
        }
        return;
      }
      const pid = pickPartAtEvent(ev);
      if (pid) {
        handleClick3DPartRef.current(pid);
        return;
      }
      const worldHit = pickControlCenterOrBot(ev);
      if (worldHit?.kind === 'controlCenter') {
        enterControlRoomRef.current();
      } else if (worldHit?.kind === 'bot') {
        setSelectedRoomBotId(worldHit.deviceId);
        selectedRoomBotRef.current = worldHit.deviceId;
        if (roomViewModeRef.current === 'spectate') camTransitionActiveRef.current = true;
      }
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

    // Dedicated 16:9 Live Simulated FPV Camera + OpenCV RenderTarget (only rendered when FPV Stream is active)
    const FPV_W = 360;
    const FPV_H = 202;
    const fpvCam = new THREE.PerspectiveCamera(68, FPV_W / FPV_H, 0.03, 55);
    const fpvRT = new THREE.WebGLRenderTarget(FPV_W, FPV_H, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
    });
    const fpvPixelBuf = new Uint8Array(FPV_W * FPV_H * 4);
    const fpvScratchCanvas = document.createElement('canvas');
    fpvScratchCanvas.width = FPV_W;
    fpvScratchCanvas.height = FPV_H;
    const fpvScratchCtx = fpvScratchCanvas.getContext('2d')!;
    const fpvScratchImgData = fpvScratchCtx.createImageData(FPV_W, FPV_H);

    const blitFpvToCanvas = (
      cam: THREE.PerspectiveCamera,
      destCanvas: HTMLCanvasElement,
      drawOverlay: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
    ) => {
      const ctx = destCanvas.getContext('2d');
      if (!ctx) return;

      renderer.setRenderTarget(fpvRT);
      renderer.clear();
      renderer.render(scene, cam);
      renderer.readRenderTargetPixels(fpvRT, 0, 0, FPV_W, FPV_H, fpvPixelBuf);
      renderer.setRenderTarget(null);

      const dst = fpvScratchImgData.data;
      const rowBytes = FPV_W * 4;
      for (let y = 0; y < FPV_H; y++) {
        const srcOff = (FPV_H - 1 - y) * rowBytes;
        const dstOff = y * rowBytes;
        for (let x = 0; x < rowBytes; x += 4) {
          dst[dstOff + x] = SRGB_LUT[fpvPixelBuf[srcOff + x]];
          dst[dstOff + x + 1] = SRGB_LUT[fpvPixelBuf[srcOff + x + 1]];
          dst[dstOff + x + 2] = SRGB_LUT[fpvPixelBuf[srcOff + x + 2]];
          dst[dstOff + x + 3] = 255;
        }
      }

      fpvScratchCtx.putImageData(fpvScratchImgData, 0, 0);
      ctx.drawImage(fpvScratchCanvas, 0, 0, destCanvas.width, destCanvas.height);
      drawOverlay(ctx, destCanvas.width, destCanvas.height);
    };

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
    let lastFpvPush = 0;
    let lastFpvStatsPush = 0;
    let lastWorldCvStatsPush = 0;
    let fpvSmoothFps = 20;
    let lastFleetTagPush = 0;
    let lastFleetRoomPush = 0;
    let lastAnalyticsPush = 0;
    let sampleClockSec = 0;
    let lastPhaseRendered: GamePhase | null = null;
    let prevRoverX = HERO_FIELD_OFFSET.x + engineRef.current.x;
    let prevRoverZ = HERO_FIELD_OFFSET.z + engineRef.current.z;
    let prevSpectateX = prevRoverX;
    let prevSpectateZ = prevRoverZ;
    let prevSpectateBotId = '';
    let prevFleetLaserFiring = false;
    let prevHeroToolFiring = false;
    let latestMotorSpeedMps = 0;
    let latestMotorTurnRadS = 0;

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
      // Keep background tabs and software rendering from running the full scene.
      // Reset the clock so returning to the farm never advances simulation time.
      if (document.hidden) {
        prevTime = performance.now();
        gamepadInputRef.current = { forward: false, backward: false, left: false, right: false, fire: false };
        gamepadNeedsNeutralRef.current = true;
        frameId = window.setTimeout(tick, 250);
        return;
      }
      if (rewardedAdShowingRef.current) {
        prevTime = performance.now();
        frameId = window.setTimeout(tick, 100);
        return;
      }

      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - prevTime) / 1000));
      prevTime = now;
      elapsed += dt;

      const curPhase = phaseRef.current;
      const installed = installedRef.current;
      const curTool = selectedToolRef.current;
      const engine = engineRef.current;

      // Read the standard-mapped primary gamepad each frame. A radial deadzone
      // prevents stick drift while preserving diagonal steering.
      let pads: (Gamepad | null)[] = [];
      try {
        if (typeof navigator.getGamepads === 'function') pads = Array.from(navigator.getGamepads());
      } catch {
        // Browsers can temporarily deny Gamepad API access before a user gesture.
      }
      const connectedPads = pads.filter((pad): pad is Gamepad => pad !== null && pad.connected);
      const gamepad = connectedPads.find((pad) => pad.mapping === 'standard') ?? connectedPads[0] ?? null;
      const nextGamepadName = gamepad?.id ?? null;
      const hasStandardMapping = gamepad?.mapping === 'standard';
      if (nextGamepadName !== gamepadNameRef.current) {
        if (nextGamepadName) gamepadNeedsNeutralRef.current = true;
        gamepadNameRef.current = nextGamepadName;
        setGamepadName(nextGamepadName);
        if (nextGamepadName) onLogRef.current?.(hasStandardMapping
          ? `[Input] Controller connected: ${nextGamepadName}. Left stick drives, A uses the tool, B toggles E-stop.`
          : `[Input] Controller connected: ${nextGamepadName}, but it does not report the standard layout; keyboard and touch remain available.`);
        else if (gamepadNameRef.current === null) onLogRef.current?.('[Input] Controller disconnected; held controller inputs cleared.');
      }
      if (hasStandardMapping !== gamepadMappingRef.current) {
        gamepadMappingRef.current = hasStandardMapping;
        setGamepadStandardMapping(hasStandardMapping);
      }
      const focused = document.visibilityState === 'visible' && document.hasFocus();
      const modalOpen = Boolean(document.querySelector('[aria-modal="true"]'));
      if (!focused || modalOpen) gamepadNeedsNeutralRef.current = true;
      const activeGamepad = hasStandardMapping && focused && !modalOpen ? gamepad : null;
      const stickX = activeGamepad?.axes[0] ?? 0;
      const stickY = activeGamepad?.axes[1] ?? 0;
      const stickMagnitude = Math.hypot(stickX, stickY);
      if (activeGamepad && stickMagnitude < 0.12 && !activeGamepad.buttons[0]?.pressed && !activeGamepad.buttons[1]?.pressed) {
        gamepadNeedsNeutralRef.current = false;
      }
      const deadzone = 0.18;
      const stickScale = stickMagnitude <= deadzone ? 0 : Math.min(1, (stickMagnitude - deadzone) / (1 - deadzone)) / stickMagnitude;
      const driveX = stickX * stickScale;
      const driveY = stickY * stickScale;
      gamepadInputRef.current = curPhase === 'field' && !gamepadNeedsNeutralRef.current ? {
        forward: driveY < -0.22,
        backward: driveY > 0.22,
        left: driveX < -0.22,
        right: driveX > 0.22,
        fire: Boolean(activeGamepad?.buttons[0]?.pressed),
      } : { forward: false, backward: false, left: false, right: false, fire: false };
      const estopHeld = !gamepadNeedsNeutralRef.current && Boolean(activeGamepad?.buttons[1]?.pressed);
      if (curPhase === 'field' && estopHeld && !gamepadEstopHeldRef.current) {
        if (engine.state === 'ESTOP') {
          engine.recoverFromEstop();
          soundEngine.playEstopClear();
        } else {
          engine.triggerEstop();
          soundEngine.playEstopAlert();
        }
      }
      gamepadEstopHeldRef.current = curPhase === 'field' && estopHeld;

      // Switch atmosphere & environment visibility on phase change
      if (lastPhaseRendered !== curPhase) {
        lastPhaseRendered = curPhase;
        envHandle.workshopGroup.visible = curPhase === 'workshop';
        envHandle.fieldGroup.visible = curPhase === 'field';
        controlCenter.group.visible = curPhase === 'field';
        aquaculture.group.visible = curPhase === 'field';
        farmAnimals.group.visible = curPhase === 'field';
        neighborFarms.group.visible = curPhase === 'field';
        if (curPhase === 'workshop') {
          (scene.background as THREE.Color).setHex(0xe3ebe8);
          (scene.fog as THREE.FogExp2).color.setHex(0xe3ebe8);
          (scene.fog as THREE.FogExp2).density = 0.045;
          sunLight.intensity = 2.2;
          hemiLight.intensity = 0.85;
          rimLight.intensity = 0.72;
          roverRig.root.position.set(0, 0, 0);
          roverRig.root.rotation.set(0, 0, 0);
          roverRig.cameraFrustum.visible = false;
          roverRig.tofBeam.visible = false;
        } else {
          const fieldSpec = CROP_FIELD_BY_ID[fieldTypeRef.current];
          (scene.background as THREE.Color).setHex(fieldSpec.skyTintHex);
          (scene.fog as THREE.FogExp2).color.setHex(fieldSpec.skyTintHex);
          (scene.fog as THREE.FogExp2).density = 0.0028;
          envHandle.setFieldType(fieldTypeRef.current);
          prevRoverX = HERO_FIELD_OFFSET.x + engine.x;
          prevRoverZ = HERO_FIELD_OFFSET.z + engine.z;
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

          const baseOffset = roverRig.basePartOffsets[spec.id] ?? [0, 0, 0];
          const targetX = baseOffset[0] + spec.explodeOffset[0] * explodeVal + spec.dropOffset[0] * dropT;
          const targetY = baseOffset[1] + spec.explodeOffset[1] * explodeVal + spec.dropOffset[1] * dropT;
          const targetZ = baseOffset[2] + spec.explodeOffset[2] * explodeVal + spec.dropOffset[2] * dropT;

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
        soundEngine.stopMotorHum();
        soundEngine.updateProximityWarning(null);
        prevFleetLaserFiring = false;
        prevHeroToolFiring = false;
        latestMotorSpeedMps = 0;
        latestMotorTurnRadS = 0;
        // Allow interactive Workshop servo sweep test to demonstrate tank + nozzle rotation,
        // and allow Simulation Lab customization panel to preview diode laser pulse color.
        const manualSweepRad =
          servoTestRef.current && installed.has('estop_tool')
            ? Math.sin(elapsed * 2.2) * 0.72
            : null;
        const workshopLaserPreview =
          laserPreviewActiveRef.current && curTool === 'laser' && installed.has('estop_tool');
        roverRig.setFiringVisual(
          workshopLaserPreview,
          curTool,
          elapsed,
          workshopLaserPreview ? { x: 0.25, z: 0 } : null,
          false,
          manualSweepRad
        );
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
        const keyboardTouch = manualInputRef.current;
        const gamepadInput = gamepadInputRef.current;
        const events = engine.step(dt, installed, curTool, {
          forward: keyboardTouch.forward || gamepadInput.forward,
          backward: keyboardTouch.backward || gamepadInput.backward,
          left: keyboardTouch.left || gamepadInput.left,
          right: keyboardTouch.right || gamepadInput.right,
          fire: keyboardTouch.fire || gamepadInput.fire,
        });

        if (events.arcIgnite) {
          if (curTool === 'laser') {
            soundEngine.playLaserActivation(1.05, laserCalibrationRef.current.pulseDurationMs);
          } else {
            soundEngine.playArcIgniter();
          }
        }
        if (events.treatmentTick) {
          envHandle.spawnTreatmentParticles(
            events.treatmentTick.x,
            events.treatmentTick.z,
            events.treatmentTick.tool,
            curTool === 'flame' ? 12 : 8
          );
          if (events.treatmentTick.tool === 'laser') {
            soundEngine.playLaserPulse(0.75, laserCalibrationRef.current.pulseDurationMs);
          } else if (Math.random() < 0.45) {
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
          if (events.weedEliminated.tool === 'laser') {
            soundEngine.playLaserExcisionComplete();
          } else {
            soundEngine.playTreatment(events.weedEliminated.tool);
          }
          careerEconomyStore.recordGameplayAction({
            rewardId: `weed_${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}_${Math.random().toString(36).slice(2)}`}`,
            summary: `Eliminated weed via ${events.weedEliminated.tool} (+10 FC)`,
            weedsDelta: 1,
            bonusFc: 10,
          });
        }
        if (events.obstacleCollision) {
          soundEngine.playObstacleCollision();
          envHandle.spawnTreatmentParticles(
            events.obstacleCollision.x,
            events.obstacleCollision.z,
            'flame',
            16
          );
          onLogRef.current?.(
            `[WARNING] Path Blocked — Rover halted after hitting ${events.obstacleCollision.label} (${events.obstacleCollision.distanceMm} mm, ${events.obstacleCollision.mode.toUpperCase()} mode).`
          );
        } else if (events.obstacleTriggered) {
          soundEngine.playProximityHalt();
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
          harvestCurrentField();
        }
        if (events.lowBatteryAlert) {
          soundEngine.playAlert();
          onLogRef.current?.(
            `[ALERT] Low Battery Alert — Active rover at ${events.lowBatteryAlert.batteryPct}% (≤20%, speed ${events.lowBatteryAlert.speedCmS} cm/s, draw ${events.lowBatteryAlert.powerW} W).`
          );
        }

        // Step the 12-bot multi-field digital twin + synchronize rover-01 seamlessly
        const fleetSim = fleetSimRef.current;
        const heroMode = fleetSim.getRobotCommandMode('rover-01');
        const heroFreeRoaming =
          !engine.running &&
          engine.state === 'IDLE' &&
          engine.controlMode === 'auto';
        const heroControlledByFleetSim =
          heroFreeRoaming ||
          heroMode === 'return' ||
          heroMode === 'charge' ||
          heroMode === 'patrol' ||
          heroMode === 'hold' ||
          (inControlRoomRef.current && heroMode === 'manual');

        if (heroControlledByFleetSim) {
          if (inControlRoomRef.current && heroMode === 'manual') {
            const localInput = fleetManualInputRef.current;
            const gamepadInput = gamepadInputRef.current;
            fleetSim.updateManualInput({
              forward: localInput.forward || gamepadInput.forward,
              backward: localInput.backward || gamepadInput.backward,
              left: localInput.left || gamepadInput.left,
              right: localInput.right || gamepadInput.right,
              fire: localInput.fire || gamepadInput.fire,
            });
          }
          fleetSim.step(dt);
          const heroNode = fleetSim.getSnapshot().nodes[0];
          if (heroNode) {
            const nextWX = heroNode.payload.world_pose.x_m;
            const nextWZ = heroNode.payload.world_pose.z_m;
            const movedDist = Math.hypot(
              nextWX - (HERO_FIELD_OFFSET.x + engine.x),
              nextWZ - (HERO_FIELD_OFFSET.z + engine.z)
            );
            engine.x = nextWX - HERO_FIELD_OFFSET.x;
            engine.z = nextWZ - HERO_FIELD_OFFSET.z;
            engine.headingRad = heroNode.payload.world_pose.heading_rad;
            engine.leftWheelAngle -= movedDist * 14;
            engine.rightWheelAngle -= movedDist * 14;
            const isHeroCharging =
              heroNode.command_mode === 'charge' && heroNode.payload.state === 'CHARGING';
            const extSpeedMps = isHeroCharging
              ? 0
              : sanitizeExternalSpeedMps(movedDist, dt, heroNode.payload.speed_mps ?? 0);
            const extBatteryEvents = engine.syncExternalMotionBattery(
              dt,
              extSpeedMps,
              Boolean(heroNode.firing && installed.has('estop_tool')),
              isHeroCharging,
              heroNode.tool
            );
            if (extBatteryEvents.lowBatteryAlert) {
              soundEngine.playAlert();
              onLogRef.current?.(
                `[ALERT] Low Battery Alert — Active rover at ${extBatteryEvents.lowBatteryAlert.batteryPct}% (≤20%, speed ${extBatteryEvents.lowBatteryAlert.speedCmS} cm/s, draw ${extBatteryEvents.lowBatteryAlert.powerW} W).`
              );
            }
            const fleetLaserPreview =
              laserPreviewActiveRef.current && curTool === 'laser' && installed.has('estop_tool');
            roverRig.setFiringVisual(
              Boolean((heroNode.firing || fleetLaserPreview) && installed.has('estop_tool')),
              fleetLaserPreview ? 'laser' : heroNode.tool,
              elapsed,
              fleetLaserPreview ? { x: 0.25, z: 0 } : null,
              false
            );
          }
        } else {
          const clearedHeroWeeds = engine.weeds.reduce((acc, w) => acc + (w.eliminated ? 1 : 0), 0);
          fleetSim.syncHeroRobotPose(
            HERO_FIELD_OFFSET.x + engine.x,
            HERO_FIELD_OFFSET.z + engine.z,
            engine.headingRad,
            engine.isToolFiring(),
            clearedHeroWeeds
          );
          fleetSim.step(dt);
        }

        // Real-time continuous rover motor whirring & laser activation synthesis
        const activeSoilTraction = computeWeatherSoilTraction(
          weatherConfigRef.current,
          soilMoistureRef.current,
          soilCompactionRef.current
        );
        const terrainLoadFactor =
          (engine.inMudPatch ? 1.2 : 1.0) * activeSoilTraction.rollingDragFactor;

        if (estopRef.current) {
          soundEngine.stopMotorHum();
          soundEngine.updateProximityWarning(null);
          prevFleetLaserFiring = false;
          prevHeroToolFiring = false;
          latestMotorSpeedMps = 0;
          latestMotorTurnRadS = 0;
        } else if (heroControlledByFleetSim) {
          const fleetNodes = fleetSim.getSnapshot().nodes;
          const activeBotId =
            inControlRoomRef.current && roomViewModeRef.current === 'spectate'
              ? selectedRoomBotRef.current
              : 'rover-01';
          const activeNode =
            fleetNodes.find((n) => n.device_id === activeBotId) ?? fleetNodes[0];
          const activeSpeed =
            activeNode && !(activeNode.command_mode === 'charge' && activeNode.payload.state === 'CHARGING')
              ? activeNode.payload.speed_mps ?? 0
              : 0;
          const activeLaserFiring = Boolean(
            activeNode?.firing &&
              activeNode.tool === 'laser' &&
              (activeNode.device_id !== 'rover-01' || installed.has('estop_tool'))
          );
          latestMotorSpeedMps = activeSpeed;
          latestMotorTurnRadS = 0;
          soundEngine.setMotorHum(activeSpeed, {
            firing: Boolean(activeNode?.firing),
            loadFactor: terrainLoadFactor,
          });
          if (activeLaserFiring && !prevFleetLaserFiring) {
            soundEngine.playLaserActivation(0.95, laserCalibrationRef.current.pulseDurationMs);
          }
          prevFleetLaserFiring = activeLaserFiring;
          prevHeroToolFiring = Boolean(activeNode?.firing);
        } else {
          const heroFiring = engine.isToolFiring() && installed.has('estop_tool');
          if (heroFiring && !prevHeroToolFiring && !events.arcIgnite) {
            if (curTool === 'laser') {
              soundEngine.playLaserActivation(1.05, laserCalibrationRef.current.pulseDurationMs);
            } else if (curTool === 'flame') {
              soundEngine.playArcIgniter();
            }
          }
          latestMotorSpeedMps = engine.linearVelMps;
          latestMotorTurnRadS = engine.angularVelRadS;
          soundEngine.setMotorHum(engine.linearVelMps, {
            turnRateRadS: engine.angularVelRadS,
            firing: heroFiring,
            loadFactor: terrainLoadFactor,
          });
          prevHeroToolFiring = heroFiring;
          prevFleetLaserFiring = Boolean(heroFiring && curTool === 'laser');
        }

        // Sync 3D rover pose (offset onto North Tomato field or wider estate when recalled/manual)
        const heroWX = HERO_FIELD_OFFSET.x + engine.x;
        const heroWZ = HERO_FIELD_OFFSET.z + engine.z;
        roverRig.root.position.set(heroWX, 0, heroWZ);
        roverRig.root.rotation.set(0, engine.headingRad, 0);

        roverRig.leftWheels.forEach((w) => {
          w.rotation.z = engine.leftWheelAngle;
        });
        roverRig.rightWheels.forEach((w) => {
          w.rotation.z = engine.rightWheelAngle;
        });

        roverRig.cameraFrustum.visible = installed.has('maixsense_cam');
        roverRig.tofBeam.visible = installed.has('imu_tof');
        if (!heroControlledByFleetSim) {
          const fieldLaserPreview =
            laserPreviewActiveRef.current && curTool === 'laser' && installed.has('estop_tool');
          roverRig.setFiringVisual(
            (engine.isToolFiring() || fieldLaserPreview) && installed.has('estop_tool'),
            curTool,
            elapsed,
            fieldLaserPreview && !engine.activeWeedLocal ? { x: 0.25, z: 0 } : engine.activeWeedLocal,
            engine.isSparkPhase()
          );
        }

        if (inControlRoomRef.current && now - lastFleetRoomPush > 200) {
          lastFleetRoomPush = now;
          setFleetLiveSnap(fleetSim.getSnapshot());
        }

        // Sync 3D crops, weeds, multi-hazard obstacles, dynamic path lines, weather precipitation & particle bursts
        envHandle.syncFieldEntities(engine.crops, engine.weeds, engine.obstacles);
        envHandle.syncPathVisualization(engine.getPathVisualization());
        envHandle.updateParticles(dt);
        const activeWeather = weatherConfigRef.current;
        envHandle.updateWeatherEffects(
          dt,
          elapsed,
          activeWeather,
          controls.target.x,
          controls.target.z,
          soilMoistureRef.current,
          soilCompactionRef.current
        );
        // Adapt sky tint, atmospheric fog density, and sunlight for active biome & dynamic rain/wind squalls
        const fieldSpecNow = CROP_FIELD_BY_ID[fieldTypeRef.current];
        const activeRegionSpec = AGRICULTURAL_REGIONS[careerRef.current.career.activeRegion];
        const wRainNorm = activeWeather.enabled ? Math.min(1, Math.max(0, activeWeather.rainIntensityPct / 100)) : 0;
        const wWindNorm = activeWeather.enabled ? Math.min(1, Math.max(0, activeWeather.windSpeedKmh / 45)) : 0;
        const wAtmoBlend = Math.min(1, wRainNorm * 0.88 + Math.max(0, wWindNorm - 0.35) * 0.25);
        _skyClearColor
          .setHex(fieldSpecNow.skyTintHex)
          .lerp(new THREE.Color(activeRegionSpec.biomeVisuals.skyTintHex), 0.78);
        (scene.background as THREE.Color).lerpColors(_skyClearColor, _skyStormColor, wAtmoBlend);
        if (scene.fog instanceof THREE.FogExp2) {
          _skyClearColor.setHex(activeRegionSpec.biomeVisuals.fogTintHex);
          scene.fog.color.lerpColors(_skyClearColor, _fogStormColor, wAtmoBlend);
          const targetFogDensity = 0.0028 + wRainNorm * 0.0046 + wWindNorm * 0.0007;
          scene.fog.density = THREE.MathUtils.damp(scene.fog.density, targetFogDensity, 4.5, dt);
        }
        sunLight.color.setHex(activeRegionSpec.biomeVisuals.sunColorHex);
        sunLight.intensity = THREE.MathUtils.damp(
          sunLight.intensity,
          2.2 * activeRegionSpec.biomeVisuals.sunIntensityScale - wAtmoBlend * 1.25,
          4.5,
          dt
        );
        hemiLight.intensity = THREE.MathUtils.damp(hemiLight.intensity, 0.85 - wAtmoBlend * 0.16, 4.5, dt);
        rimLight.intensity = THREE.MathUtils.damp(rimLight.intensity, 0.72 - wAtmoBlend * 0.22, 4.5, dt);

        // Smooth camera presets in Field mode — Control Room interior, Spectate Bot, or Estate Orbit
        const preset = cameraPresetRef.current;
        const dirX = Math.cos(engine.headingRad);
        const dirZ = -Math.sin(engine.headingRad);
        const dxRover = heroWX - prevRoverX;
        const dzRover = heroWZ - prevRoverZ;
        prevRoverX = heroWX;
        prevRoverZ = heroWZ;

        const simSnap = fleetSim.getSnapshot();

        if (inControlRoomRef.current && !observerModeRef.current) {
          if (roomViewModeRef.current === 'console') {
            controls.maxDistance = 1.55;
            if (camTransitionActiveRef.current) {
              _camTargetPos.set(0, 1.44, 0.72);
              const rf = selectedRoomFieldRef.current;
              if (rf === 'northeast' || rf === 'far_north') _camLookAt.set(0.85, 1.02, -0.52);
              else if (rf === 'east' || rf === 'far_east') _camLookAt.set(1.15, 1.02, 0.08);
              else if (rf === 'southeast') _camLookAt.set(0.95, 1.02, 0.4);
              else if (rf === 'south' || rf === 'far_south') _camLookAt.set(0, 1.02, 0.45);
              else if (rf === 'southwest') _camLookAt.set(-0.95, 1.02, 0.4);
              else if (rf === 'west' || rf === 'far_west') _camLookAt.set(-1.15, 1.02, 0.08);
              else if (rf === 'northwest') _camLookAt.set(-0.85, 1.02, -0.52);
              else _camLookAt.set(0, 1.0, -0.56);
              camera.position.x = THREE.MathUtils.damp(camera.position.x, _camTargetPos.x, 5.5, dt);
              camera.position.y = THREE.MathUtils.damp(camera.position.y, _camTargetPos.y, 5.5, dt);
              camera.position.z = THREE.MathUtils.damp(camera.position.z, _camTargetPos.z, 5.5, dt);
              controls.target.x = THREE.MathUtils.damp(controls.target.x, _camLookAt.x, 6.5, dt);
              controls.target.y = THREE.MathUtils.damp(controls.target.y, _camLookAt.y, 6.5, dt);
              controls.target.z = THREE.MathUtils.damp(controls.target.z, _camLookAt.z, 6.5, dt);
              if (camera.position.distanceTo(_camTargetPos) < 0.03) {
                camTransitionActiveRef.current = false;
              }
            }
          } else {
            controls.maxDistance = 135;
            const targetId = selectedRoomBotRef.current;
            const targetNode = simSnap.nodes.find((n) => n.device_id === targetId);
            const bx = targetId === 'rover-01' ? heroWX : (targetNode?.payload.world_pose.x_m ?? heroWX);
            const bz = targetId === 'rover-01' ? heroWZ : (targetNode?.payload.world_pose.z_m ?? heroWZ);
            const bh = targetId === 'rover-01' ? engine.headingRad : (targetNode?.payload.world_pose.heading_rad ?? 0);
            if (prevSpectateBotId !== targetId) {
              prevSpectateBotId = targetId;
              prevSpectateX = bx;
              prevSpectateZ = bz;
              camTransitionActiveRef.current = true;
            }
            const dxBot = bx - prevSpectateX;
            const dzBot = bz - prevSpectateZ;
            prevSpectateX = bx;
            prevSpectateZ = bz;
            if (camTransitionActiveRef.current) {
              const bdx = Math.cos(bh);
              const bdz = -Math.sin(bh);
              _camTargetPos.set(bx - bdx * 1.65, 1.05, bz - bdz * 1.65 + 0.3);
              _camLookAt.set(bx + bdx * 0.5, 0.16, bz + bdz * 0.5);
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
              camera.position.x += dxBot;
              camera.position.z += dzBot;
              controls.target.x += dxBot;
              controls.target.z += dzBot;
            }
          }
        } else {
          controls.maxDistance = 135;
          if (neighborFocusRef.current.active) {
            camera.position.x = THREE.MathUtils.damp(
              camera.position.x,
              neighborFocusRef.current.camPos.x,
              5.5,
              dt
            );
            camera.position.y = THREE.MathUtils.damp(
              camera.position.y,
              neighborFocusRef.current.camPos.y,
              5.5,
              dt
            );
            camera.position.z = THREE.MathUtils.damp(
              camera.position.z,
              neighborFocusRef.current.camPos.z,
              5.5,
              dt
            );
            controls.target.x = THREE.MathUtils.damp(
              controls.target.x,
              neighborFocusRef.current.lookAt.x,
              6.5,
              dt
            );
            controls.target.y = THREE.MathUtils.damp(
              controls.target.y,
              neighborFocusRef.current.lookAt.y,
              6.5,
              dt
            );
            controls.target.z = THREE.MathUtils.damp(
              controls.target.z,
              neighborFocusRef.current.lookAt.z,
              6.5,
              dt
            );
            if (camera.position.distanceTo(neighborFocusRef.current.camPos) < 0.08) {
              neighborFocusRef.current.active = false;
            }
          } else if (partFocusRef.current.active) {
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
              _camTargetPos.set(heroWX - dirX * 1.5, 0.95, heroWZ - dirZ * 1.5 + 0.28);
              _camLookAt.set(heroWX + dirX * 0.9, 0.16, heroWZ + dirZ * 0.9);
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
              camera.position.x += dxRover;
              camera.position.z += dzRover;
              controls.target.x += dxRover;
              controls.target.z += dzRover;
            }
          } else if (preset === 'mast') {
            _camTargetPos.set(heroWX - dirX * 0.04, 0.42, heroWZ - dirZ * 0.04);
            _camLookAt.set(heroWX + dirX * 0.52, 0.04, heroWZ + dirZ * 0.52);
            camera.position.x = THREE.MathUtils.damp(camera.position.x, _camTargetPos.x, 9, dt);
            camera.position.y = THREE.MathUtils.damp(camera.position.y, _camTargetPos.y, 9, dt);
            camera.position.z = THREE.MathUtils.damp(camera.position.z, _camTargetPos.z, 9, dt);
            controls.target.x = THREE.MathUtils.damp(controls.target.x, _camLookAt.x, 9, dt);
            controls.target.y = THREE.MathUtils.damp(controls.target.y, _camLookAt.y, 9, dt);
            controls.target.z = THREE.MathUtils.damp(controls.target.z, _camLookAt.z, 9, dt);
          } else if (preset === 'bev') {
            if (camTransitionActiveRef.current) {
              _camTargetPos.set(0, 68, 20);
              _camLookAt.set(0, 0, 0);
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
            _camTargetPos.set(26.0, 22.0, 34.0);
            _camLookAt.set(0, 0.4, 0);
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
      }

      if (curPhase === 'field' && observerModeRef.current) {
        if (observerRidingRef.current) {
          _seatWorld.copy(_seatLocal).applyMatrix4(roverRig.root.matrixWorld);
          observer.position.copy(_seatWorld);
          observer.rotation.y = engine.headingRad + observerYawRef.current + Math.PI / 2;
        } else {
          const keys = observerKeysRef.current;
          const gamepadInput = gamepadInputRef.current;
          const turn = (keys.right || gamepadInput.right ? 1 : 0) - (keys.left || gamepadInput.left ? 1 : 0);
          observerYawRef.current -= turn * dt * 2.3;
          const drive = (keys.forward || gamepadInput.forward ? 1 : 0) - (keys.backward || gamepadInput.backward ? 1 : 0);
          const speed = 2.0;
          const nextX = observerPositionRef.current.x + Math.cos(observerYawRef.current) * drive * speed * dt;
          const nextZ = observerPositionRef.current.z - Math.sin(observerYawRef.current) * drive * speed * dt;

          const wallPad = 0.16;
          const ccHalfW = CONTROL_CENTER_BOUNDS.halfW;
          const ccHalfD = CONTROL_CENTER_BOUNDS.halfD;
          const inDoorChannel = Math.abs(nextX) < CONTROL_CENTER_BOUNDS.doorHalfW - 0.14;
          const blocked = (x: number, z: number) => {
            // Hero plot obstacle collision
            if (
              engine.obstacles.some(
                (obstacle) =>
                  obstacle.active &&
                  Math.hypot(HERO_FIELD_OFFSET.x + obstacle.x - x, HERO_FIELD_OFFSET.z + obstacle.z - z) <
                    obstacle.radius + 0.14
              )
            ) {
              return true;
            }
            // Control Center perimeter walls (open only at South doorway)
            const nearWestWall = Math.abs(x + ccHalfW) < wallPad && Math.abs(z) < ccHalfD + wallPad;
            const nearEastWall = Math.abs(x - ccHalfW) < wallPad && Math.abs(z) < ccHalfD + wallPad;
            const nearNorthWall = Math.abs(z + ccHalfD) < wallPad && Math.abs(x) < ccHalfW + wallPad;
            const nearSouthWall =
              Math.abs(z - ccHalfD) < wallPad &&
              Math.abs(x) < ccHalfW + wallPad &&
              Math.abs(x) >= CONTROL_CENTER_BOUNDS.doorHalfW - 0.14;
            // Desk interior collision
            const hitDesk = Math.abs(x) < 1.12 && z > -1.0 && z < -0.24;
            return nearWestWall || nearEastWall || nearNorthWall || nearSouthWall || hitDesk;
          };

          const safeX = THREE.MathUtils.clamp(nextX, -(ESTATE_HALF_X + 1.5), ESTATE_HALF_X + 1.5);
          const safeZ = THREE.MathUtils.clamp(nextZ, -(ESTATE_HALF_Z + 1.5), ESTATE_HALF_Z + 1.5);
          if (!blocked(safeX, safeZ)) {
            observerPositionRef.current.set(safeX, 0, safeZ);
          } else {
            if (!blocked(safeX, observerPositionRef.current.z)) observerPositionRef.current.x = safeX;
            if (!blocked(observerPositionRef.current.x, safeZ) || (inDoorChannel && !blocked(observerPositionRef.current.x, safeZ))) {
              observerPositionRef.current.z = safeZ;
            }
          }

          // Automatically open/close Control Room Console when walking in/out through the sliding glass doors
          const insideRoomNow =
            Math.abs(observerPositionRef.current.x) < ccHalfW - 0.22 &&
            Math.abs(observerPositionRef.current.z) < ccHalfD - 0.22;
          if (insideRoomNow && !inControlRoomRef.current) {
            inControlRoomRef.current = true;
            setInControlRoom(true);
            setFleetLiveSnap(fleetSimRef.current.getSnapshot());
            onLogRef.current?.('[Control Center] Walked inside the Control Room.');
          } else if (
            !insideRoomNow &&
            inControlRoomRef.current &&
            (observerPositionRef.current.z > ccHalfD + 0.35 ||
              Math.abs(observerPositionRef.current.x) > ccHalfW + 0.35)
          ) {
            inControlRoomRef.current = false;
            setInControlRoom(false);
          }

          observer.position.copy(observerPositionRef.current);
          observer.position.y = insideRoomNow ? 0.065 : 0;
          if (Math.abs(drive) > 0.01) observerWalkTimeRef.current += dt * 10;
          else observerWalkTimeRef.current = THREE.MathUtils.damp(observerWalkTimeRef.current, Math.round(observerWalkTimeRef.current / Math.PI) * Math.PI, 4, dt);
          observer.rotation.y = observerYawRef.current + Math.PI / 2;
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
        _observerEye.copy(observer.position).setY(observer.position.y + 1.05);
        _observerLook.set(
          _observerEye.x + Math.cos(yaw) * 1.6,
          _observerEye.y - 0.16,
          _observerEye.z - Math.sin(yaw) * 1.6
        );
        _observerOffset.set(-Math.cos(yaw) * 1.15, 0.22, Math.sin(yaw) * 1.15);
        camera.position.copy(_observerEye).add(_observerOffset);
        controls.target.copy(_observerLook);
        camera.lookAt(_observerLook);
      } else {
        observer.visible = false;
        controls.enabled = true;
        controls.update();
      }

      // Render Control Center animated sliding glass doors & rooftop LoRa beacon
      const activeFleetSnap =
        fleetPanelOpenRef.current && gatewayOverrideSnapRef.current
          ? gatewayOverrideSnapRef.current
          : fleetSimRef.current.getSnapshot();

      if (curPhase === 'field') {
        controlCenter.update(
          dt,
          elapsed,
          observerModeRef.current ? observer.position : null,
          inControlRoomRef.current,
          !activeFleetSnap.gateway_failed,
          activeFleetSnap as FleetDigitalTwinSnapshot,
          inControlRoomRef.current ? selectedRoomBotRef.current : null
        );
      }

      // Render all 12 free-roaming robots continuously across the 16 crop fields; show LoRa lines/sensors/labels when Fleet Network is open.
      const fleetActive = curPhase === 'field';
      const showRadioOverlay = fleetPanelOpenRef.current;
      fleetScene.visible = fleetActive;
      if (fleetActive) {
        const gwFailed = Boolean(activeFleetSnap.gateway_failed);
        gatewayRing.visible = showRadioOverlay;
        (gatewayRing.material as THREE.MeshBasicMaterial).color.setHex(gwFailed ? 0xef4444 : 0x37e5a5);
        const rangeScale = THREE.MathUtils.clamp(((activeFleetSnap.radio?.range_m ?? 1200) / 1200) * 48.0, 12.0, 92.0);
        gatewayRing.scale.set(rangeScale, rangeScale, 1);

        const seenFleetIds = new Set<string>();
        dockedChargingVisuals.length = 0;
        animalRoverContexts.length = 0;
        activeWaterBots.length = 0;

        const stageMaxBots = getFarmStageSpec(careerRef.current.career.farmStage).maxFleetBots;
        activeFleetSnap.nodes.forEach((node, index) => {
          if (index >= stageMaxBots && node.device_id !== 'rover-01') return;
          const worldPose = (node.payload as Record<string, unknown>).world_pose as
            | { x_m?: number; z_m?: number; heading_rad?: number }
            | undefined;
          const pose = node.payload.pose_measured as Record<string, unknown> | undefined;
          let worldX: number;
          let worldZ: number;
          let headingRad: number;
          if (worldPose && typeof worldPose.x_m === 'number' && typeof worldPose.z_m === 'number') {
            worldX = worldPose.x_m;
            worldZ = worldPose.z_m;
            headingRad = Number(worldPose.heading_rad ?? 0);
          } else if (pose) {
            const xCm = Number(pose.x_cm);
            const yCm = Number(pose.y_cm);
            if (!Number.isFinite(xCm) || !Number.isFinite(yCm)) return;
            worldX = (xCm / 240) * (ESTATE_HALF_X * 2) - ESTATE_HALF_X;
            worldZ = (yCm / 160) * (ESTATE_HALF_Z * 2) - ESTATE_HALF_Z;
            headingRad = THREE.MathUtils.degToRad(Number(pose.heading_deg ?? 0));
          } else {
            return;
          }
          seenFleetIds.add(node.device_id);
          const roleVal = (node as { role?: string }).role ?? 'weeding';
          const isWaterFeeder = roleVal === 'water_feeder';
          const isTransport = roleVal === 'transport';
          const payloadObj = node.payload as Record<string, unknown>;
          const speedVal = Number(payloadObj.speed_mps ?? 0);
          const cargoKg = Number(payloadObj.cargo_feed_kg ?? 0);
          const maxCargoKg = Math.max(1, Number(payloadObj.max_cargo_feed_kg ?? (isWaterFeeder ? 20 : 50)));
          const cargoRatio = THREE.MathUtils.clamp(cargoKg / maxCargoKg, 0, 1);

          if (!isWaterFeeder) {
            animalRoverContexts.push({
              deviceId: node.device_id,
              role: roleVal,
              xM: worldX,
              zM: worldZ,
            });
          } else {
            const pondId = (payloadObj.assigned_pond_id as FishPondSpec['id']) ?? 'pond_east';
            activeWaterBots.push({
              deviceId: node.device_id,
              pondId,
              xM: worldX,
              zM: worldZ,
              headingRad,
              firing: Boolean((node as { firing?: boolean }).firing),
              speedMps: speedVal,
            });
          }

          let visual = fleetVisualNodes.get(node.device_id);
          if (!visual) {
            const isHero = node.device_id === 'rover-01';
            const isPest = roleVal === 'pest_control';
            const localGeos: THREE.BufferGeometry[] = [];
            const localMats: THREE.Material[] = [];

            const fireGeo = new THREE.ConeGeometry(0.044, 0.14, 8);
            const fireMat = new THREE.MeshBasicMaterial({
              color: 0xf97316,
              transparent: true,
              opacity: 0.88,
            });
            const fireMesh = new THREE.Mesh(fireGeo, fireMat);
            fireMesh.position.set(0.24, 0.08, 0);
            fireMesh.rotation.z = -Math.PI * 0.42;
            fireMesh.visible = false;

            const beamGeo = new THREE.CylinderGeometry(0.008, 0.016, 1, 8);
            beamGeo.translate(0, -0.5, 0);
            const beamMat = new THREE.MeshBasicMaterial({
              color: isPest ? 0x22d3ee : 0xf97316,
              transparent: true,
              opacity: 0.82,
            });
            const beamMesh = new THREE.Mesh(beamGeo, beamMat);
            beamMesh.position.set(0.21, 0.14, 0);
            beamMesh.visible = false;

            const ringGeo = new THREE.RingGeometry(0.06, 0.088, 18);
            ringGeo.rotateX(-Math.PI / 2);
            const ringMat = new THREE.MeshBasicMaterial({
              color: isPest ? 0x10b981 : 0xfacc15,
              transparent: true,
              opacity: 0.85,
              side: THREE.DoubleSide,
              depthWrite: false,
            });
            const targetRing = new THREE.Mesh(ringGeo, ringMat);
            targetRing.position.set(0.28, 0.022, 0);
            targetRing.visible = false;

            let root: THREE.Group;
            let beacon: THREE.Mesh;
            let hitbox: THREE.Mesh;
            let pestDome: THREE.Mesh | null = null;
            let pestScoop: THREE.Group | null = null;
            let waterRig: WaterFeederBotRig | null = null;
            let transportRig: TransportBotRig | null = null;
            let leftWheels: THREE.Object3D[] = [];
            let rightWheels: THREE.Object3D[] = [];

            if (isWaterFeeder) {
              waterRig = buildWaterFeederBotRig(0x06b6d4);
              root = waterRig.root;
              root.name = `fleet-aqua-${node.device_id}`;
              beacon = waterRig.beacon;
              hitbox = waterRig.hitbox;
              hitbox.userData.fleetDeviceId = node.device_id;
              localGeos.push(...waterRig.geometries, fireGeo, beamGeo, ringGeo);
              localMats.push(...waterRig.materials, fireMat, beamMat, ringMat);
            } else if (isTransport) {
              transportRig = buildTransportBotRig(0xf59e0b);
              root = transportRig.root;
              root.name = `fleet-transport-${node.device_id}`;
              beacon = transportRig.beacon;
              hitbox = transportRig.hitbox;
              hitbox.userData.fleetDeviceId = node.device_id;
              leftWheels = transportRig.leftWheels;
              rightWheels = transportRig.rightWheels;
              localGeos.push(...transportRig.geometries, fireGeo, beamGeo, ringGeo);
              localMats.push(...transportRig.materials, fireMat, beamMat, ringMat);
            } else {
              root = roverRig.root.clone(true);
              root.name = `fleet-rover-${node.device_id}`;
              root.scale.multiplyScalar(0.92);
              root.traverse((object) => {
                if (object instanceof THREE.Mesh) {
                  object.castShadow = false;
                  object.receiveShadow = false;
                }
                if (object.name.includes('wheel_L')) leftWheels.push(object);
                if (object.name.includes('wheel_R')) rightWheels.push(object);
              });

              const beaconGeo = new THREE.SphereGeometry(0.026, 10, 8);
              const beaconMaterial = new THREE.MeshBasicMaterial({ color: fleetPalette[index % fleetPalette.length] });
              beacon = new THREE.Mesh(beaconGeo, beaconMaterial);
              beacon.position.set(0, 0.36, 0);

              if (isPest) {
                const domeGeo = new THREE.CylinderGeometry(0.048, 0.056, 0.042, 12);
                const domeMat = new THREE.MeshStandardMaterial({
                  color: 0x0ea5e9,
                  emissive: 0x0284c7,
                  emissiveIntensity: 0.9,
                  roughness: 0.25,
                  metalness: 0.4,
                });
                pestDome = new THREE.Mesh(domeGeo, domeMat);
                pestDome.position.set(-0.02, 0.24, 0);

                pestScoop = new THREE.Group();
                pestScoop.position.set(0.22, 0.042, 0);
                const scoopMat = new THREE.MeshStandardMaterial({
                  color: 0x0f766e,
                  roughness: 0.35,
                  metalness: 0.65,
                });
                const bladeGeo = new THREE.BoxGeometry(0.075, 0.014, 0.24);
                const armGeo = new THREE.BoxGeometry(0.095, 0.026, 0.016);
                const barGeo = new THREE.BoxGeometry(0.014, 0.055, 0.24);
                const blade = new THREE.Mesh(bladeGeo, scoopMat);
                const armL = new THREE.Mesh(armGeo, scoopMat);
                armL.position.set(-0.02, 0.02, 0.115);
                const armR = new THREE.Mesh(armGeo, scoopMat);
                armR.position.set(-0.02, 0.02, -0.115);
                const topBar = new THREE.Mesh(barGeo, scoopMat);
                topBar.position.set(0.02, 0.032, 0);
                pestScoop.add(blade, armL, armR, topBar);
                root.add(pestDome, pestScoop);
                localGeos.push(domeGeo, bladeGeo, armGeo, barGeo);
                localMats.push(domeMat, scoopMat);
              }

              const hitboxGeo = new THREE.BoxGeometry(0.55, 0.45, 0.55);
              const hitboxMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
              hitbox = new THREE.Mesh(hitboxGeo, hitboxMat);
              hitbox.position.set(0, 0.22, 0);
              hitbox.userData.fleetDeviceId = node.device_id;

              localGeos.push(beaconGeo, fireGeo, beamGeo, ringGeo, hitboxGeo);
              localMats.push(beaconMaterial, fireMat, beamMat, ringMat, hitboxMat);
              root.add(beacon, fireMesh, beamMesh, targetRing, hitbox);
            }

            if (!isHero) {
              fleetHitboxes.push(hitbox);
            }
            const linkMaterial = new THREE.LineBasicMaterial({
              color: 0x35d99a,
              transparent: true,
              opacity: 0.58,
            });
            const linkGeometry = new THREE.BufferGeometry();
            linkGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
            const link = new THREE.Line(linkGeometry, linkMaterial);
            link.frustumCulled = false;
            localMats.push(linkMaterial);

            root.position.set(worldX, isWaterFeeder ? 0.125 : 0, worldZ);
            root.rotation.y = headingRad;
            fleetScene.add(link, root);
            visual = {
              root,
              link,
              beacon,
              fireMesh,
              beamMesh,
              targetRing,
              pestDome,
              pestScoop,
              waterRig,
              transportRig,
              leftWheels,
              rightWheels,
              hitbox,
              geometries: localGeos,
              materials: localMats,
              targetX: worldX,
              targetZ: worldZ,
              targetHeading: headingRad,
              linkMode: 'direct',
              nextHop: null,
              isSupervisory: Boolean(node.is_supervisory),
              isSurveillance: roleVal === 'surveillance',
              isPestControl: isPest,
              isWaterFeeder,
              isTransport,
              isHero,
              firing: false,
              speedMps: speedVal,
              cargoRatio,
              wheelAngle: 0,
              weedTargetWX: null,
              weedTargetWZ: null,
            };
            fleetVisualNodes.set(node.device_id, visual);
          }

          visual.targetX = worldX;
          visual.targetZ = worldZ;
          visual.targetHeading = headingRad;
          visual.linkMode = node.link_mode ?? (node.online ? 'direct' : 'offline');
          visual.nextHop = node.next_hop ?? null;
          visual.isSupervisory = Boolean(node.is_supervisory);
          visual.isSurveillance = roleVal === 'surveillance';
          visual.isPestControl = roleVal === 'pest_control';
          visual.isWaterFeeder = isWaterFeeder;
          visual.isTransport = isTransport;
          visual.speedMps = speedVal;
          visual.cargoRatio = cargoRatio;
          visual.root.visible = !visual.isHero;

          // Real 3D Weed Detection & Cutting Loop for fleet weeding rovers (non-hero)
          const toolVal = (node as { tool?: TreatmentToolType }).tool ?? 'flame';
          const nodeCmdMode = 'command_mode' in node ? node.command_mode : undefined;
          const isChargingState = nodeCmdMode === 'charge' || node.payload.state === 'CHARGING';
          const isHoldState = nodeCmdMode === 'hold';
          visual.weedTargetWX = null;
          visual.weedTargetWZ = null;

          if (!visual.isHero && roleVal === 'weeding' && !isChargingState && !isHoldState) {
            const strikeX = worldX + Math.cos(headingRad) * 0.24;
            const strikeZ = worldZ - Math.sin(headingRad) * 0.24;
            const nearWeed = envHandle.findNearestEstateWeed(strikeX, strikeZ, 0.88);
            if (nearWeed) {
              visual.weedTargetWX = nearWeed.wx;
              visual.weedTargetWZ = nearWeed.wz;
              visual.firing = true;
              const aimYaw = Math.atan2(-(nearWeed.wz - worldZ), nearWeed.wx - worldX);
              fleetSimRef.current.setBotLiveWeedEngage(node.device_id, true, aimYaw);
              const treatRes = envHandle.treatEstateWeed(nearWeed.id, toolVal, dt * 1.4);
              if (treatRes?.eliminated) {
                fleetSimRef.current.notifyBotWeedCut(node.device_id, treatRes.wx, treatRes.wz);
              }
            } else {
              visual.firing = false;
              fleetSimRef.current.setBotLiveWeedEngage(node.device_id, false);
            }
          } else {
            visual.firing = Boolean((node as { firing?: boolean }).firing);
          }

          // Collect actively docked & charging rovers to attach 3D cable tethers
          if (nodeCmdMode === 'charge' && node.payload.state === 'CHARGING') {
            const num = parseInt(node.device_id.replace(/\D/g, ''), 10);
            const slots = CHARGING_STATION_BOUNDS.dockSlots;
            const dockSlot = Number.isFinite(num) && num > 0
              ? slots[(num + 1) % slots.length]
              : slots[index % slots.length];
            if (Math.hypot(dockSlot.dockX - worldX, dockSlot.dockZ - worldZ) < 0.9) {
              dockedChargingVisuals.push({
                bayId: dockSlot.bayId,
                botX: worldX,
                botZ: worldZ,
                batteryPct: Number(node.payload.battery_pct ?? 50),
              });
            }
          }

          const safetyOk = Boolean(node.payload.estop_ok) && Boolean(node.payload.watchdog_ok);
          const rssiVal = typeof node.payload.rssi_dbm === 'number' ? node.payload.rssi_dbm : -70;
          const snrVal = typeof node.payload.snr_db === 'number' ? node.payload.snr_db : 10;
          const isDegraded = rssiVal < -75 || snrVal < 8;
          const linkColor = !node.online || !safetyOk
            ? 0xef4444
            : visual.linkMode === 'mesh'
            ? 0x22d3ee
            : isDegraded
            ? 0xfbbf24
            : 0x35d99a;
          (visual.link.material as THREE.LineBasicMaterial).color.setHex(linkColor);
          (visual.link.material as THREE.LineBasicMaterial).opacity = node.online ? 0.72 : 0.16;
          visual.beacon.visible = true;
          const isSelectedInRoom = inControlRoomRef.current && selectedRoomBotRef.current === node.device_id;
          visual.beacon.scale.setScalar(
            isSelectedInRoom
              ? 1.55 + Math.sin(elapsed * 5) * 0.25
              : isChargingState
              ? 1.25 + Math.sin(elapsed * 4) * 0.2
              : 1
          );
          (visual.beacon.material as THREE.MeshBasicMaterial).color.setHex(
            isSelectedInRoom
              ? 0x38bdf8
              : !node.online || !safetyOk
              ? 0xef4444
              : isChargingState
              ? 0x10b981
              : visual.isWaterFeeder
              ? 0x06b6d4
              : visual.isTransport
              ? 0xf59e0b
              : visual.isPestControl
              ? 0x0ea5e9
              : visual.isSurveillance
              ? 0x06b6d4
              : visual.isSupervisory
              ? 0xfbbf24
              : visual.linkMode === 'mesh'
              ? 0x22d3ee
              : isDegraded
              ? 0xfbbf24
              : fleetPalette[index % fleetPalette.length]
          );

          // Animate active cutter/flame/laser beam, Pest-Guardian dome, Water Feeder Boat & Transport Rig
          if (visual.pestDome) {
            visual.pestDome.rotation.y = elapsed * 4.5;
          }
          if (visual.pestScoop) {
            visual.pestScoop.rotation.z = visual.firing ? Math.sin(elapsed * 18) * 0.16 : 0;
          }
          if (visual.waterRig) {
            visual.waterRig.spreaderDisc.rotation.y += dt * (visual.firing ? 18 : 2.8);
            visual.waterRig.hopperFillMesh.scale.y = Math.max(0.08, visual.cargoRatio);
            visual.waterRig.pelletCone.visible = visual.firing;
            if (visual.firing) {
              visual.waterRig.pelletCone.rotation.y = elapsed * 12;
              const s = 0.88 + Math.sin(elapsed * 18) * 0.16;
              visual.waterRig.pelletCone.scale.set(s, 1, s);
            }
            const wakeScale = 0.8 + Math.min(0.65, visual.speedMps * 0.55) + Math.sin(elapsed * 8 + index) * 0.08;
            visual.waterRig.wakeRing.scale.set(wakeScale, wakeScale, 1);
            (visual.waterRig.wakeRing.material as THREE.MeshBasicMaterial).opacity =
              visual.speedMps > 0.08 ? 0.52 : 0.18;
          }
          if (visual.transportRig) {
            const sacks = visual.transportRig.cargoSacks;
            const visibleCount = Math.round(visual.cargoRatio * sacks.length);
            for (let sIdx = 0; sIdx < sacks.length; sIdx++) {
              sacks[sIdx].visible = sIdx < visibleCount;
            }
            visual.transportRig.transferBeam.visible = visual.firing;
            if (visual.firing) {
              (visual.transportRig.transferBeam.material as THREE.MeshBasicMaterial).opacity =
                0.55 + Math.sin(elapsed * 14) * 0.25;
            }
          }

          const showBeam = visual.firing && !visual.isHero && !visual.waterRig && !visual.transportRig;
          visual.fireMesh.visible = showBeam && !visual.isPestControl && toolVal === 'flame';
          visual.beamMesh.visible = showBeam && (toolVal !== 'flame' || visual.isPestControl);
          visual.targetRing.visible = showBeam;

          if (showBeam) {
            const fxColor = visual.isPestControl
              ? 0x22d3ee
              : toolVal === 'laser'
              ? 0x38bdf8
              : toolVal === 'grinder'
              ? 0xfacc15
              : 0xf97316;
            (visual.fireMesh.material as THREE.MeshBasicMaterial).color.setHex(fxColor);
            (visual.beamMesh.material as THREE.MeshBasicMaterial).color.setHex(fxColor);
            (visual.targetRing.material as THREE.MeshBasicMaterial).color.setHex(fxColor);
            visual.fireMesh.scale.setScalar(0.85 + Math.sin(elapsed * 28) * 0.22);
            visual.targetRing.scale.setScalar(0.9 + Math.sin(elapsed * 16) * 0.18);
            visual.beamMesh.scale.set(1, 0.22, 1);
            visual.beamMesh.rotation.z = -0.82;
          }
          visual.link.visible = showRadioOverlay;
        });

        // Update 3D Charging Station cable tethers + 3D Farm Mice/Wildlife + Aquaculture Fish Ponds
        envHandle.syncChargingTethers(dockedChargingVisuals, elapsed);
        const snapPonds = 'ponds' in activeFleetSnap ? activeFleetSnap.ponds : [];
        const pondRuntimeStates: PondRuntimeState[] = snapPonds.map((p) => ({
          pondId: p.id,
          hopperFeedKg: p.hopperFeedKg,
          hopperCapacityKg: p.hopperCapacityKg,
        }));
        const snapSiloKg =
          'aquaculture_silo_kg' in activeFleetSnap ? activeFleetSnap.aquaculture_silo_kg : 920;
        aquaculture.update(
          dt,
          elapsed,
          pondRuntimeStates.length > 0
            ? pondRuntimeStates
            : AQUACULTURE_PONDS.map((p) => ({ pondId: p.id, hopperFeedKg: 60, hopperCapacityKg: 120 })),
          snapSiloKg ?? 920,
          activeWaterBots
        );

        const animalStep = farmAnimals.update(dt, elapsed, animalRoverContexts);
        fleetSimRef.current.syncLiveMiceTargets(animalStep.activeMice);
        for (const capEv of animalStep.capturedEvents) {
          envHandle.spawnWorldParticles(capEv.xM, capEv.zM, 'pest', 18);
          fleetSimRef.current.notifyPestCaptured(capEv.catcherBotId, capEv.xM, capEv.zM);
          onLogRef.current?.(
            `[Pest Guard] ${capEv.catcherBotId} intercepted & removed crop-eating mouse at (${capEv.xM.toFixed(1)}m, ${capEv.zM.toFixed(1)}m).`
          );
        }

        const neighborStep = neighborFarms.update(dt, elapsed, animalRoverContexts, {
          raidsEnabled: neighborRaidsEnabledRef.current,
          heroFieldId: 'north',
        });
        fleetSimRef.current.syncNeighborFarmTelemetry(neighborStep.farmers, neighborStep.totals);
        for (const nfEv of neighborStep.events) {
          fleetSimRef.current.recordNeighborIncident(nfEv);
          if (nfEv.kind === 'snatch' || nfEv.kind === 'damage') {
            envHandle.spawnWorldParticles(
              nfEv.xM,
              nfEv.zM,
              nfEv.kind === 'snatch' ? 'theft' : 'damage',
              16
            );
            if (nfEv.fieldId === 'north') {
              const damagedCrop = engine.damageNearestCropAt(
                nfEv.xM - HERO_FIELD_OFFSET.x,
                nfEv.zM - HERO_FIELD_OFFSET.z,
                1.5
              );
              if (damagedCrop) {
                envHandle.syncFieldEntities(engine.crops, engine.weeds, engine.obstacles);
              }
            }
            onLogRef.current?.(
              `[Perimeter Alert] ${nfEv.farmerName} (${nfEv.farmName}) ${
                nfEv.kind === 'snatch' ? 'snatched produce' : 'trampled/damaged crops'
              } in ${nfEv.fieldId.toUpperCase()} sector.`
            );
          } else if (nfEv.kind === 'deterred') {
            envHandle.spawnWorldParticles(nfEv.xM, nfEv.zM, 'pest', 14);
            void careerEconomyStore.recordGameplayAction({
              rewardId: `deter_${nfEv.farmerId}_${Math.floor(elapsed / 4)}`,
              summary: `Deterred ${nfEv.farmerName} (${nfEv.farmName})`,
              intrudersDelta: 1,
              bonusFc: 40,
            }).then((earnedFc) => {
              onLogRef.current?.(
                `[Border Patrol] ${nfEv.botId ?? 'Patrol unit'} chased ${nfEv.farmerName} back toward ${nfEv.farmName}${earnedFc === null ? ' (reward unconfirmed)' : ` (+${earnedFc} FC)`}.`
              );
            });
          } else if (nfEv.kind === 'spotted') {
            onLogRef.current?.(
              `[Perimeter] ${nfEv.farmerName} crossed estate boundary from ${nfEv.farmName} heading for ${nfEv.fieldId.toUpperCase()}.`
            );
          }
        }
        if (now - lastNeighborUiPush > 500) {
          lastNeighborUiPush = now;
          setNeighborFarmsSnap({
            farmers: neighborStep.farmers,
            totals: neighborStep.totals,
          });
        }

        const fleetLerp = 1 - Math.exp(-8.5 * dt);
        const gwTopY = controlCenter.gatewayBeaconWorldPos.y - 0.12;
        fleetVisualNodes.forEach((visual, deviceId) => {
          if (!seenFleetIds.has(deviceId)) {
            visual.root.visible = false;
            visual.link.visible = false;
            return;
          }
          if (visual.isHero) {
            visual.root.position.set(HERO_FIELD_OFFSET.x + engine.x, 0, HERO_FIELD_OFFSET.z + engine.z);
          } else {
            const prevX = visual.root.position.x;
            const prevZ = visual.root.position.z;
            visual.root.position.x += (visual.targetX - visual.root.position.x) * fleetLerp;
            visual.root.position.z += (visual.targetZ - visual.root.position.z) * fleetLerp;
            const moved = Math.hypot(visual.root.position.x - prevX, visual.root.position.z - prevZ);
            if (visual.waterRig) {
              visual.root.position.y = 0.125 + Math.sin(elapsed * 2.8 + visual.targetX) * 0.008;
              visual.root.rotation.x = Math.sin(elapsed * 2.4 + visual.targetZ) * 0.025;
              const propSpin = dt * (3.5 + visual.speedMps * 18);
              visual.waterRig.propellerL.rotation.x += propSpin;
              visual.waterRig.propellerR.rotation.x += propSpin;
            } else {
              visual.root.position.y = 0;
              if (moved > 0.0005) {
                visual.wheelAngle -= moved * 12;
                visual.leftWheels.forEach((w) => { w.rotation.z = visual.wheelAngle; });
                visual.rightWheels.forEach((w) => { w.rotation.z = visual.wheelAngle; });
              }
            }
            const headingDelta = THREE.MathUtils.euclideanModulo(
              visual.targetHeading - visual.root.rotation.y + Math.PI,
              Math.PI * 2
            ) - Math.PI;
            visual.root.rotation.y += headingDelta * fleetLerp;
          }

          if (showRadioOverlay) {
            const positions = visual.link.geometry.attributes.position as THREE.BufferAttribute;
            const relayTarget = visual.linkMode === 'mesh' && visual.nextHop ? fleetVisualNodes.get(visual.nextHop) : null;
            if (relayTarget) {
              positions.setXYZ(0, relayTarget.root.position.x, 0.28, relayTarget.root.position.z);
            } else {
              positions.setXYZ(0, 0, gwTopY, 0);
            }
            positions.setXYZ(1, visual.root.position.x, 0.28, visual.root.position.z);
            positions.needsUpdate = true;
            visual.link.geometry.computeBoundingSphere();
          }
        });

        // Custom Snap-Grid + Main Assembly deployed robot execution
        const activeCustomDesign = careerRef.current.activeDesign;
        const desiredSig = activeCustomDesign.deployedToFarm
          ? `${activeCustomDesign.designId}:${activeCustomDesign.blocks.length}:${activeCustomDesign.updatedAtIso}`
          : '';
        if (customBotState.signature !== desiredSig) {
          customBotState.signature = desiredSig;
          customBotState.linearVelocityMps = 0;
          customBotState.yawRateRadS = 0;
          customBotState.stepRemainderS = 0;
          customBotState.coreTick = 0;
          customBotState.batteryPct = 100;
          customBotState.blockedObstacleId = null;
          if (customBotState.handle) {
            envHandle.fieldGroup.remove(customBotState.handle.group);
            customBotState.handle.dispose();
            customBotState.handle = null;
          }
          if (desiredSig) {
            const built = buildSnapGridRoverThreeGroup(activeCustomDesign.blocks, {
              unitScale: 0.42,
            });
            built.group.position.set(customBotState.x, 0.04, customBotState.z);
            built.group.add(customBeamMesh);
            envHandle.fieldGroup.add(built.group);
            customBotState.handle = built;
          }
        }
        if (customBotState.handle && curPhase === 'field') {
          const customEnv = computeEffectiveEnvironment(
            careerRef.current.career.activeRegion,
            careerRef.current.career.activeSeason,
            careerRef.current.career.activeHazard
          );
          const engReport = solveSnapGridEngineering(
            activeCustomDesign.blocks,
            customEnv
          );
          const nearIntruder = neighborStep.farmers.some((f) => f.insideOurEstate);
          const bodyRadiusM = Math.max(0.14, Math.min(0.38, Math.max(engReport.wheelTrackM, engReport.wheelBaseM) * 0.34));
          const nearestWeed = engine.weeds.reduce<{ distance: number; lateral: number; forward: number } | null>((best, weed) => {
            if (weed.eliminated) return best;
            const dx = weed.x + HERO_FIELD_OFFSET.x - customBotState.x;
            const dz = weed.z + HERO_FIELD_OFFSET.z - customBotState.z;
            const forward = dx * Math.sin(customBotState.yaw) + dz * Math.cos(customBotState.yaw);
            const lateral = dx * Math.cos(customBotState.yaw) - dz * Math.sin(customBotState.yaw);
            const distance = Math.hypot(forward, lateral);
            if (forward <= 0 || Math.abs(lateral) > 1.2 || distance >= 2.2) return best;
            return !best || distance < best.distance ? { distance, lateral, forward } : best;
          }, null);
          const frontObstacleDistM = engine.obstacles.reduce((best, obstacle) => {
            if (!obstacle.active || obstacle.kind === 'mud') return best;
            const dx = obstacle.x + HERO_FIELD_OFFSET.x - customBotState.x;
            const dz = obstacle.z + HERO_FIELD_OFFSET.z - customBotState.z;
            const forward = dx * Math.sin(customBotState.yaw) + dz * Math.cos(customBotState.yaw);
            const lateral = Math.abs(dx * Math.cos(customBotState.yaw) - dz * Math.sin(customBotState.yaw));
            if (forward <= 0 || lateral > bodyRadiusM + obstacle.radius) return best;
            return Math.min(best, Math.max(0, forward - bodyRadiusM - obstacle.radius));
          }, 2.8);
          const withinMud = engine.obstacles.some((obstacle) => obstacle.active && obstacle.kind === 'mud' &&
            Math.hypot(obstacle.x + HERO_FIELD_OFFSET.x - customBotState.x, obstacle.z + HERO_FIELD_OFFSET.z - customBotState.z) < obstacle.radius + bodyRadiusM);
          const weatherTraction = computeWeatherSoilTraction(weatherConfigRef.current, soilMoistureRef.current, soilCompactionRef.current);
          const logicEval = evaluateBotLogicGraph(activeCustomDesign.graph, engReport.capabilities, {
            timeSec: elapsed,
            weedDetected: Boolean(nearestWeed),
            weedConfidencePct: nearestWeed ? Math.max(60, 98 - nearestWeed.distance * 8) : 0,
            weedOffsetX: nearestWeed ? THREE.MathUtils.clamp(nearestWeed.lateral / Math.max(0.2, nearestWeed.forward), -1, 1) : 0,
            frontObstacleDistM,
            clearSteer: 0,
            intruderAlert: nearIntruder,
            intruderBearing: nearIntruder ? 0.3 : 0,
            soilMoisturePct: soilMoistureRef.current,
            cropReady: engine.crops.some((crop) => !crop.damaged && Math.hypot(crop.x + HERO_FIELD_OFFSET.x - customBotState.x, crop.z + HERO_FIELD_OFFSET.z - customBotState.z) < 0.9),
            batteryPct: customBotState.batteryPct,
            speedMps: Math.abs(customBotState.linearVelocityMps),
          });
          const previousX = customBotState.x;
          const previousZ = customBotState.z;
          const mudMultiplier = withinMud ? 0.72 : 1;
          const dynamics = stepSnapGridRover(customBotState, {
            throttle: customBotState.batteryPct > 0 ? logicEval.axleThrottle : 0,
            steering: customBotState.batteryPct > 0 ? logicEval.steerNorm : 0,
            toolActive: customBotState.batteryPct > 0 && (logicEval.fireLaser || logicEval.deterrentActive || logicEval.irrigateActive),
          }, {
            massKg: engReport.totalMassKg,
            wheelTorqueNm: engReport.availableTorqueNm,
            wheelRadiusM: engReport.wheelRadiusM,
            wheelTrackM: engReport.wheelTrackM,
            wheelBaseM: engReport.wheelBaseM,
            maxSpeedMps: engReport.topSpeedMps,
            traction: engReport.effectiveTraction * weatherTraction.tractionMultiplier * mudMultiplier,
            slopeDeg: customEnv.slopeDeg,
            rollingResistanceCoefficient: 0.09 * customEnv.torqueDemandMultiplier * weatherTraction.rollingDragFactor * (withinMud ? 1.5 : 1),
            poweredAxleCount: engReport.poweredAxleCount,
            wheelCount: engReport.wheelCount,
            batteryCapacityWh: engReport.effectiveBatteryWh,
            toolPowerW: engReport.toolPowerW,
            auxiliaryPowerDrawW: engReport.auxiliaryPowerDrawW,
          }, dt);
          Object.assign(customBotState, dynamics.state);
          customBotState.x = THREE.MathUtils.clamp(customBotState.x, HERO_FIELD_OFFSET.x - 2.3, HERO_FIELD_OFFSET.x + 2.3);
          customBotState.z = THREE.MathUtils.clamp(customBotState.z, HERO_FIELD_OFFSET.z - 1.9, HERO_FIELD_OFFSET.z + 1.9);
          if (customBotState.x !== dynamics.state.x || customBotState.z !== dynamics.state.z) {
            customBotState.linearVelocityMps = 0;
          }
          const collision = engine.obstacles.find((obstacle) => obstacle.active && obstacle.kind !== 'mud' &&
            Math.hypot(obstacle.x + HERO_FIELD_OFFSET.x - customBotState.x, obstacle.z + HERO_FIELD_OFFSET.z - customBotState.z) < bodyRadiusM + obstacle.radius);
          if (collision) {
            customBotState.x = previousX;
            customBotState.z = previousZ;
            customBotState.linearVelocityMps = 0;
            customBotState.yawRateRadS = 0;
            if (customBotState.blockedObstacleId !== collision.id) onLogRef.current?.(`[Robot Studio] ${activeCustomDesign.name} halted by ${collision.kind}; revise its LiDAR avoidance logic or route.`);
            customBotState.blockedObstacleId = collision.id;
          } else {
            customBotState.blockedObstacleId = null;
          }
          if (customBotState.batteryPct > 0 && logicEval.fireLaser) {
            const treatment = applyRobotStudioLaser(engine.weeds, customBotState, HERO_FIELD_OFFSET, dt);
            if (treatment?.eliminated) {
              envHandle.spawnTreatmentParticles(treatment.x, treatment.z, 'laser', 18);
              soundEngine.playLaserExcisionComplete();
              careerEconomyStore.recordGameplayAction({
                rewardId: `robot_studio_weed_${fieldTypeRef.current}_${Math.round(treatment.x * 20)}_${Math.round(treatment.z * 20)}`,
                summary: `Robot Studio rover eliminated weed #${treatment.weedId} (+10 FC)`,
                weedsDelta: 1,
                bonusFc: 10,
              });
              onLogRef.current?.(`[Robot Studio] ${activeCustomDesign.name} treated weed #${treatment.weedId}.`);
            }
          }
          const driveSpeed = customBotState.linearVelocityMps;
          if (engReport.effectiveBatteryWh > 0) {
            const auxiliaryEnergyWh = engReport.auxiliaryPowerDrawW * dt / 3600;
            const consumedEnergyWh = dynamics.electricalEnergyWh + auxiliaryEnergyWh;
            customBotState.batteryPct = Math.max(0, customBotState.batteryPct - consumedEnergyWh / engReport.effectiveBatteryWh * 100);
          } else {
            customBotState.batteryPct = 0;
          }
          customBotState.wheelAngle += driveSpeed / Math.max(0.04, engReport.wheelRadiusM) * dt;
          customBotState.handle.group.position.set(customBotState.x, 0.04, customBotState.z);
          customBotState.handle.group.rotation.y = customBotState.yaw;
          customBotState.handle.wheelMeshes.forEach((w) => {
            w.rotation.x = customBotState.wheelAngle;
          });
          customBotState.handle.steeringPivotMeshes.forEach((s) => {
            s.rotation.y = logicEval.steerNorm * 0.45;
          });
          customBotState.handle.hingePivotMeshes.forEach((h) => {
            h.rotation.x = THREE.MathUtils.degToRad(logicEval.hingeDeployDeg);
          });
          customBotState.handle.lidarSpinnerMeshes.forEach((l) => {
            l.rotation.y += dt * 6.5;
          });
          customBeamMesh.visible = customBotState.batteryPct > 0 && (logicEval.fireLaser || logicEval.deterrentActive || logicEval.irrigateActive);
          customBeamMat.color.setHex(
            logicEval.deterrentActive ? 0xf59e0b : logicEval.irrigateActive ? 0x38bdf8 : 0xf43f5e
          );
          customBeamMesh.position.set(0, 0.24, 0.26);
        } else if (customBotState.handle) {
          customBotState.handle.group.visible = curPhase === 'field';
        }

        // Update 50 soil & climate sensor pins (only visible when Fleet Network is open)
        const sensorItems = activeFleetSnap.sensors?.items;
        if (showRadioOverlay && sensorItems && sensorItems.length > 0) {
          sensorNodesMesh.visible = true;
          const count = Math.min(50, sensorItems.length);
          sensorNodesMesh.count = count;
          for (let i = 0; i < count; i++) {
            const s = sensorItems[i];
            _sensorDummy.position.set(s.xM, 0.03, s.zM);
            _sensorDummy.rotation.set(0, 0, 0);
            _sensorDummy.scale.set(1, 1, 1);
            _sensorDummy.updateMatrix();
            sensorNodesMesh.setMatrixAt(i, _sensorDummy.matrix);
            _sensorColor.setHex(!s.online ? 0xef4444 : s.relayedVia ? 0x22d3ee : 0x10b981);
            sensorNodesMesh.setColorAt(i, _sensorColor);
          }
          sensorNodesMesh.instanceMatrix.needsUpdate = true;
          if (sensorNodesMesh.instanceColor) sensorNodesMesh.instanceColor.needsUpdate = true;
        } else {
          sensorNodesMesh.visible = false;
        }

        // Project 3D fleet positions onto screen coordinates for floating RSSI/SNR badges (~6 Hz)
        if (showRadioOverlay && show3DTopologyLabelsRef.current && now - lastFleetTagPush > 160) {
          lastFleetTagPush = now;
          const w = mount?.clientWidth || 1;
          const h = mount?.clientHeight || 1;
          const nextTags: Array<{
            id: string;
            x: number;
            y: number;
            rssi?: number;
            snr?: number;
            online: boolean;
            linkMode: 'direct' | 'mesh' | 'offline';
            nextHop: string | null;
            isSupervisory: boolean;
          }> = [];
          activeFleetSnap.nodes.forEach((node) => {
            const visual = fleetVisualNodes.get(node.device_id);
            if (!visual) return;
            _projVec.set(visual.root.position.x, 0.42, visual.root.position.z);
            _projVec.project(camera);
            if (_projVec.z > 1) return;
            const sx = (_projVec.x * 0.5 + 0.5) * w;
            const sy = (-_projVec.y * 0.5 + 0.5) * h;
            if (sx < 10 || sx > w - 10 || sy < 10 || sy > h - 10) return;
            nextTags.push({
              id: node.device_id,
              x: Math.round(sx),
              y: Math.round(sy),
              rssi: typeof node.payload.rssi_dbm === 'number' ? node.payload.rssi_dbm : undefined,
              snr: typeof node.payload.snr_db === 'number' ? node.payload.snr_db : undefined,
              online: node.online,
              linkMode: node.link_mode ?? (node.online ? 'direct' : 'offline'),
              nextHop: node.next_hop ?? null,
              isSupervisory: Boolean(node.is_supervisory),
            });
          });
          setFleetScreenTags(nextTags);
        } else if ((!showRadioOverlay || !show3DTopologyLabelsRef.current)) {
          setFleetScreenTags((prev) => (prev.length > 0 ? [] : prev));
        }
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
                  _projVec.set(ent.worldX + HERO_FIELD_OFFSET.x, ent.worldY, ent.worldZ + HERO_FIELD_OFFSET.z).project(gantryCam);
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
                    _projVec.set(pt.x + HERO_FIELD_OFFSET.x, 0.04, pt.z + HERO_FIELD_OFFSET.z).project(maixCam);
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
                    _projVec.set(pt.x + HERO_FIELD_OFFSET.x, 0.04, pt.z + HERO_FIELD_OFFSET.z).project(maixCam);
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
                    _projVec.set(ent.worldX + HERO_FIELD_OFFSET.x, ent.worldY, ent.worldZ + HERO_FIELD_OFFSET.z).project(maixCam);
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
                    _projVec.set(ent.worldX + HERO_FIELD_OFFSET.x, ent.worldY, ent.worldZ + HERO_FIELD_OFFSET.z).project(maixCam);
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

      // Render Live Simulated FPV Camera Stream + OpenCV Weed Bounding Boxes
      const fpvInterval = isSoftwareGl ? 320 : 50;
      if (
        curPhase === 'field' &&
        fpvStreamOpenRef.current &&
        fpvCanvasRef.current &&
        now - lastFpvPush > fpvInterval
      ) {
        const dtFpvMs = Math.max(16, now - (lastFpvPush || now - 50));
        lastFpvPush = now;
        const instFps = 1000 / dtFpvMs;
        fpvSmoothFps = fpvSmoothFps * 0.78 + instFps * 0.22;

        const fpvCanvas = fpvCanvasRef.current;
        roverRig.root.updateMatrixWorld(true);
        const prevFrustumVis = roverRig.cameraFrustum.visible;
        const prevTofVis = roverRig.tofBeam.visible;
        roverRig.cameraFrustum.visible = false;
        roverRig.tofBeam.visible = false;

        _onboardEye.set(0.20, 0.295, 0).applyMatrix4(roverRig.root.matrixWorld);
        _onboardLook.set(1.28, 0.035, 0).applyMatrix4(roverRig.root.matrixWorld);
        fpvCam.position.copy(_onboardEye);
        fpvCam.lookAt(_onboardLook);
        fpvCam.updateMatrixWorld(true);

        const entities = engine.getCameraViewEntities();
        const showBoxes = fpvShowBoxesRef.current;
        const showCrops = fpvShowCropsRef.current;
        const showMask = fpvShowExgMaskRef.current;

        let visibleWeeds = 0;
        let targetedWeeds = 0;
        let topConf = 0;
        const speciesSet = new Set<string>();

        blitFpvToCanvas(fpvCam, fpvCanvas, (ctx, W, H) => {
          if (showMask) {
            ctx.fillStyle = 'rgba(4, 20, 14, 0.34)';
            ctx.fillRect(0, 0, W, H);
          }

          for (const ent of entities) {
            if (ent.kind === 'crop' && !showCrops && !showMask) continue;
            if (ent.localX < 0.04 || ent.localX > 1.75) continue;

            _projVec
              .set(
                ent.worldX + HERO_FIELD_OFFSET.x,
                ent.worldY + (ent.kind === 'weed' ? 0.014 : 0),
                ent.worldZ + HERO_FIELD_OFFSET.z
              )
              .project(fpvCam);
            if (_projVec.z < -1 || _projVec.z > 1) continue;

            const sx = (_projVec.x * 0.5 + 0.5) * W;
            const sy = (-_projVec.y * 0.5 + 0.5) * H;
            if (sx < -36 || sx > W + 36 || sy < 8 || sy > H + 24) continue;

            const boxBase = Math.max(24, Math.min(86, 36 / Math.max(0.22, ent.distanceM)));
            const bw = ent.kind === 'obstacle' ? boxBase * 1.38 : boxBase * 1.18;
            const bh = ent.kind === 'obstacle' ? boxBase * 1.05 : boxBase * 0.94;
            const x0 = sx - bw / 2;
            const y0 = sy - bh / 2;

            if (ent.kind === 'weed') {
              visibleWeeds += 1;
              if (ent.targeted) targetedWeeds += 1;
              if (ent.confidence > topConf) topConf = ent.confidence;
              speciesSet.add(ent.label.replace(/^weed_/, ''));
            }

            if (showMask && ent.kind !== 'obstacle') {
              ctx.fillStyle =
                ent.kind === 'weed'
                  ? ent.targeted
                    ? 'rgba(249, 115, 22, 0.34)'
                    : 'rgba(34, 197, 94, 0.28)'
                  : 'rgba(14, 165, 233, 0.22)';
              ctx.fillRect(x0, y0, bw, bh);
            }

            if (!showBoxes) continue;
            if (ent.kind === 'crop' && !showCrops) continue;

            const color =
              ent.kind === 'weed'
                ? ent.targeted
                  ? '#f97316'
                  : '#22c55e'
                : ent.kind === 'obstacle'
                ? '#ef4444'
                : '#38bdf8';

            if (ent.kind === 'weed') {
              ctx.fillStyle = ent.targeted
                ? 'rgba(249, 115, 22, 0.14)'
                : 'rgba(34, 197, 94, 0.10)';
              ctx.fillRect(x0, y0, bw, bh);
            }

            // OpenCV cv2.rectangle bounding box + corner brackets
            ctx.strokeStyle = color;
            ctx.lineWidth = ent.targeted ? 2.2 : 1.5;
            ctx.strokeRect(x0, y0, bw, bh);

            const corner = Math.max(5, Math.min(11, bw * 0.22));
            ctx.lineWidth = ent.targeted ? 2.8 : 2.1;
            ctx.beginPath();
            // Top-left
            ctx.moveTo(x0, y0 + corner);
            ctx.lineTo(x0, y0);
            ctx.lineTo(x0 + corner, y0);
            // Top-right
            ctx.moveTo(x0 + bw - corner, y0);
            ctx.lineTo(x0 + bw, y0);
            ctx.lineTo(x0 + bw, y0 + corner);
            // Bottom-right
            ctx.moveTo(x0 + bw, y0 + bh - corner);
            ctx.lineTo(x0 + bw, y0 + bh);
            ctx.lineTo(x0 + bw - corner, y0 + bh);
            // Bottom-left
            ctx.moveTo(x0 + corner, y0 + bh);
            ctx.lineTo(x0, y0 + bh);
            ctx.lineTo(x0, y0 + bh - corner);
            ctx.stroke();

            if (ent.kind === 'weed' && ent.targeted) {
              ctx.save();
              ctx.setLineDash([4, 3]);
              ctx.strokeStyle = 'rgba(251, 146, 60, 0.85)';
              ctx.lineWidth = 1.4;
              ctx.beginPath();
              ctx.moveTo(W * 0.5, H);
              ctx.lineTo(sx, sy);
              ctx.stroke();
              ctx.restore();

              ctx.strokeStyle = '#fb923c';
              ctx.lineWidth = 1.4;
              ctx.beginPath();
              ctx.arc(sx, sy, 4.5, 0, Math.PI * 2);
              ctx.stroke();
            }

            // OpenCV label strip (cv2.putText background)
            const confText = (ent.confidence / 100).toFixed(2);
            const cleanSpecies = ent.label.replace(/^weed_/, '');
            const labelText =
              ent.kind === 'weed'
                ? ent.targeted
                  ? `LOCK ${cleanSpecies} ${confText}`
                  : `WEED ${cleanSpecies} ${confText}`
                : ent.kind === 'obstacle'
                ? `HAZARD ${Math.round(ent.distanceM * 100)}cm`
                : `CROP ${confText}`;

            ctx.font = '600 10px monospace';
            const tw = ctx.measureText(labelText).width + 8;
            const lh = 14;
            const lx = Math.max(4, Math.min(W - tw - 4, x0));
            const ly = Math.max(4, y0 - lh - 1);

            ctx.fillStyle =
              ent.kind === 'weed'
                ? ent.targeted
                  ? 'rgba(154, 52, 18, 0.94)'
                  : 'rgba(6, 78, 59, 0.92)'
                : ent.kind === 'obstacle'
                ? 'rgba(127, 29, 29, 0.92)'
                : 'rgba(12, 74, 110, 0.88)';
            ctx.fillRect(lx, ly, tw, lh);
            ctx.fillStyle = '#f8fafc';
            ctx.fillText(labelText, lx + 4, ly + 10.5);
          }

          // Subtle center FPV optical aim reticle
          ctx.strokeStyle = engine.isToolFiring()
            ? 'rgba(249, 115, 22, 0.92)'
            : 'rgba(52, 211, 153, 0.72)';
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.moveTo(W * 0.5 - 12, H * 0.66);
          ctx.lineTo(W * 0.5 - 4, H * 0.66);
          ctx.moveTo(W * 0.5 + 4, H * 0.66);
          ctx.lineTo(W * 0.5 + 12, H * 0.66);
          ctx.moveTo(W * 0.5, H * 0.66 - 12);
          ctx.lineTo(W * 0.5, H * 0.66 - 4);
          ctx.moveTo(W * 0.5, H * 0.66 + 4);
          ctx.lineTo(W * 0.5, H * 0.66 + 12);
          ctx.stroke();
        });

        roverRig.cameraFrustum.visible = prevFrustumVis;
        roverRig.tofBeam.visible = prevTofVis;

        if (now - lastFpvStatsPush > 220) {
          lastFpvStatsPush = now;
          const speciesArr = Array.from(speciesSet).slice(0, 2);
          setFpvStats({
            weedCount: visibleWeeds,
            targetedCount: targetedWeeds,
            topConfidencePct: topConf,
            speciesSummary: speciesArr.length > 0 ? speciesArr.join(', ') : 'Scanning row',
            fps: Math.max(1, Math.round(fpvSmoothFps)),
          });
        }
      }

      // Real-time 3D viewport OpenCV bounding box & confidence overlay
      const worldCvCanvas = worldCvCanvasRef.current;
      if (worldCvCanvas) {
        const cssW = Math.max(1, mount?.clientWidth ?? 1);
        const cssH = Math.max(1, mount?.clientHeight ?? 1);
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const targetW = Math.round(cssW * dpr);
        const targetH = Math.round(cssH * dpr);
        if (worldCvCanvas.width !== targetW || worldCvCanvas.height !== targetH) {
          worldCvCanvas.width = targetW;
          worldCvCanvas.height = targetH;
        }
        const cvCtx = worldCvCanvas.getContext('2d');
        if (cvCtx) {
          cvCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
          cvCtx.clearRect(0, 0, cssW, cssH);

          if (
            curPhase === 'field' &&
            worldCvOverlayOpenRef.current &&
            !inControlRoomRef.current
          ) {
            camera.updateMatrixWorld();
            _cvRight.setFromMatrixColumn(camera.matrixWorld, 0).normalize();
            _cvUp.setFromMatrixColumn(camera.matrixWorld, 1).normalize();

            const rainPenalty = Math.round(
              weatherConfigRef.current.rainIntensityPct * 0.12
            );
            const hasCamera = installed.has('maixsense_cam');

            interface WorldCvBox {
              id: number;
              sx: number;
              sy: number;
              halfW: number;
              halfH: number;
              camDist: number;
              confPct: number;
              locked: boolean;
              treatProgress: number;
              species: string;
            }

            const projectedBoxes: WorldCvBox[] = [];
            let lockedCount = 0;
            let confSum = 0;

            for (let i = 0; i < engine.weeds.length; i++) {
              const w = engine.weeds[i];
              if (w.eliminated) continue;

              const wx = HERO_FIELD_OFFSET.x + w.x;
              const wy = 0.055;
              const wz = HERO_FIELD_OFFSET.z + w.z;

              _projVec.set(wx, wy, wz);
              const camDist = camera.position.distanceTo(_projVec);
              if (camDist > 42 || camDist < 0.14) continue;

              _projVec.project(camera);
              if (_projVec.z < -1 || _projVec.z > 1) continue;

              const sx = (_projVec.x * 0.5 + 0.5) * cssW;
              const sy = (-_projVec.y * 0.5 + 0.5) * cssH;
              if (sx < -64 || sx > cssW + 64 || sy < -64 || sy > cssH + 64) {
                continue;
              }

              const r3d = Math.max(0.068, w.radius * 1.48);
              _cvCorner
                .set(wx, wy, wz)
                .addScaledVector(_cvRight, r3d)
                .addScaledVector(_cvUp, r3d * 1.05)
                .project(camera);
              const cx = (_cvCorner.x * 0.5 + 0.5) * cssW;
              const cy = (-_cvCorner.y * 0.5 + 0.5) * cssH;

              const halfW = THREE.MathUtils.clamp(Math.abs(cx - sx), 13, 88);
              const halfH = THREE.MathUtils.clamp(Math.abs(cy - sy), 13, 88);

              const isLocked = engine.activeWeedId === w.id;
              const baseConf = 88 + ((w.id * 11) % 10);
              const distPenalty = Math.max(0, Math.round((camDist - 5) * 0.45));
              const camPenalty = hasCamera ? 0 : 14;
              const lockBonus = isLocked ? 2 : 0;
              const confPct = THREE.MathUtils.clamp(
                baseConf - rainPenalty - distPenalty - camPenalty + lockBonus,
                42,
                99
              );

              if (isLocked) lockedCount += 1;
              confSum += confPct;

              projectedBoxes.push({
                id: w.id,
                sx,
                sy,
                halfW,
                halfH,
                camDist,
                confPct,
                locked: isLocked,
                treatProgress: w.treatProgress,
                species: w.weedClass.split(' ')[0].toUpperCase(),
              });
            }

            // Sort back-to-front so closer detections and locked targets render cleanly on top
            projectedBoxes.sort((a, b) => b.camDist - a.camDist);
            const visibleBoxes =
              projectedBoxes.length > 42
                ? projectedBoxes.slice(projectedBoxes.length - 42)
                : projectedBoxes;

            // Project rover optical origin for target-lock tracking vector
            let roverCamSx = -1;
            let roverCamSy = -1;
            let roverCamInView = false;
            if (lockedCount > 0) {
              _projVec
                .set(HERO_FIELD_OFFSET.x + engine.x, 0.24, HERO_FIELD_OFFSET.z + engine.z)
                .project(camera);
              if (_projVec.z >= -1 && _projVec.z <= 1) {
                roverCamSx = (_projVec.x * 0.5 + 0.5) * cssW;
                roverCamSy = (-_projVec.y * 0.5 + 0.5) * cssH;
                roverCamInView = true;
              }
            }

            cvCtx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
            cvCtx.textBaseline = 'middle';

            for (let i = 0; i < visibleBoxes.length; i++) {
              const box = visibleBoxes[i];
              const x0 = Math.round(box.sx - box.halfW);
              const y0 = Math.round(box.sy - box.halfH);
              const bw = Math.round(box.halfW * 2);
              const bh = Math.round(box.halfH * 2);

              if (box.locked && roverCamInView) {
                cvCtx.save();
                cvCtx.setLineDash([4, 4]);
                cvCtx.strokeStyle = 'rgba(251, 146, 60, 0.72)';
                cvCtx.lineWidth = 1.25;
                cvCtx.beginPath();
                cvCtx.moveTo(roverCamSx, roverCamSy);
                cvCtx.lineTo(box.sx, box.sy);
                cvCtx.stroke();
                cvCtx.restore();
              }

              const strokeCol = box.locked ? '#fb923c' : '#34d399';
              const fillCol = box.locked
                ? 'rgba(249, 115, 22, 0.14)'
                : 'rgba(16, 185, 129, 0.08)';
              const labelBg = box.locked
                ? 'rgba(154, 52, 18, 0.94)'
                : 'rgba(6, 78, 59, 0.9)';

              // cv2.rectangle body
              cvCtx.fillStyle = fillCol;
              cvCtx.fillRect(x0, y0, bw, bh);
              cvCtx.strokeStyle = box.locked
                ? 'rgba(251, 146, 60, 0.92)'
                : 'rgba(52, 211, 153, 0.78)';
              cvCtx.lineWidth = box.locked ? 1.8 : 1.2;
              cvCtx.strokeRect(x0, y0, bw, bh);

              // OpenCV crisp corner brackets
              const cLen = Math.max(5, Math.min(13, Math.round(Math.min(bw, bh) * 0.28)));
              cvCtx.strokeStyle = strokeCol;
              cvCtx.lineWidth = box.locked ? 2.4 : 2;
              cvCtx.beginPath();
              cvCtx.moveTo(x0, y0 + cLen);
              cvCtx.lineTo(x0, y0);
              cvCtx.lineTo(x0 + cLen, y0);

              cvCtx.moveTo(x0 + bw - cLen, y0);
              cvCtx.lineTo(x0 + bw, y0);
              cvCtx.lineTo(x0 + bw, y0 + cLen);

              cvCtx.moveTo(x0, y0 + bh - cLen);
              cvCtx.lineTo(x0, y0 + bh);
              cvCtx.lineTo(x0 + cLen, y0 + bh);

              cvCtx.moveTo(x0 + bw - cLen, y0 + bh);
              cvCtx.lineTo(x0 + bw, y0 + bh);
              cvCtx.lineTo(x0 + bw, y0 + bh - cLen);
              cvCtx.stroke();

              // Centroid / target reticle
              if (box.locked) {
                cvCtx.strokeStyle = 'rgba(253, 186, 116, 0.95)';
                cvCtx.lineWidth = 1.25;
                cvCtx.beginPath();
                cvCtx.moveTo(box.sx - 6, box.sy);
                cvCtx.lineTo(box.sx + 6, box.sy);
                cvCtx.moveTo(box.sx, box.sy - 6);
                cvCtx.lineTo(box.sx, box.sy + 6);
                cvCtx.stroke();
              } else {
                cvCtx.fillStyle = strokeCol;
                cvCtx.beginPath();
                cvCtx.arc(box.sx, box.sy, 1.8, 0, Math.PI * 2);
                cvCtx.fill();
              }

              // Treatment progress bar for locked weeds
              if (box.locked && box.treatProgress > 0.01) {
                const prog = THREE.MathUtils.clamp(box.treatProgress, 0, 1);
                cvCtx.fillStyle = 'rgba(15, 23, 42, 0.85)';
                cvCtx.fillRect(x0, y0 + bh + 3, bw, 4);
                cvCtx.fillStyle = '#fb923c';
                cvCtx.fillRect(x0, y0 + bh + 3, Math.round(bw * prog), 4);
              }

              // Confidence score + species badge
              const label = `${box.locked ? 'LOCK' : 'WEED'} ${box.species} ${(
                box.confPct / 100
              ).toFixed(2)}`;
              const tw = Math.ceil(cvCtx.measureText(label).width) + 8;
              const lh = 15;
              const lx = Math.max(4, Math.min(cssW - tw - 4, x0));
              const ly = Math.max(4, y0 - lh - 2);

              cvCtx.fillStyle = labelBg;
              cvCtx.fillRect(lx, ly, tw, lh);
              cvCtx.fillStyle = '#f8fafc';
              cvCtx.fillText(label, lx + 4, ly + lh * 0.5 + 0.5);
            }

            if (now - lastWorldCvStatsPush > 220) {
              lastWorldCvStatsPush = now;
              const detected = projectedBoxes.length;
              const avgConfPct = detected > 0 ? Math.round(confSum / detected) : 0;
              setWorldCvStats({
                detected,
                locked: lockedCount,
                avgConfPct,
              });
            }
          } else if (now - lastWorldCvStatsPush > 320) {
            lastWorldCvStatsPush = now;
            setWorldCvStats((prev) =>
              prev.detected === 0 && prev.locked === 0 && prev.avgConfPct === 0
                ? prev
                : { detected: 0, locked: 0, avgConfPct: 0 }
            );
          }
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

        if (curPhase === 'field') {
          const nextLidarFrame = scanLidarPointCloud360({
            heroEngineX: engine.x,
            heroEngineZ: engine.z,
            heroHeadingRad: engine.headingRad,
            obstacles: engine.obstacles,
            crops: engine.crops,
            fleetSnapshot: fleetSimRef.current.getSnapshot(),
            rangeM: lidarRangeMRef.current,
            includeCrops: lidarIncludeCropsRef.current,
            beamCount: lidarRadarOpenRef.current ? 240 : 72,
          });
          setLidarScanFrame(nextLidarFrame);

          if (!estopRef.current && !inControlRoomRef.current) {
            const proxAlert = nextLidarFrame.alerts.find(
              (a) =>
                a.category !== 'crop_row' &&
                (a.severity === 'warning' || a.severity === 'critical')
            );
            const tofMm = installed.has('imu_tof') ? nextHud.tofDistanceMm : 1999;
            const tofEdgeM = tofMm < 1350 ? Math.max(0.04, tofMm / 1000) : Infinity;
            const roverIsMoving =
              Math.abs(latestMotorSpeedMps) > 0.035 ||
              Math.abs(latestMotorTurnRadS) > 0.08;

            if (proxAlert && (proxAlert.edgeDistanceM <= tofEdgeM || tofEdgeM === Infinity)) {
              soundEngine.updateProximityWarning({
                targetId: proxAlert.id,
                severity: proxAlert.severity === 'critical' ? 'critical' : 'warning',
                edgeDistanceM: proxAlert.edgeDistanceM,
                relBearingDeg: proxAlert.relBearingDeg,
                isMoving: roverIsMoving,
                isHalted: nextHud.roverState === 'OBSTACLE_HOLD',
              });
            } else if (tofEdgeM < 1.35) {
              soundEngine.updateProximityWarning({
                targetId: 'tof-forward',
                severity: tofEdgeM <= 0.58 ? 'critical' : 'warning',
                edgeDistanceM: tofEdgeM,
                relBearingDeg: 0,
                isMoving: roverIsMoving,
                isHalted: nextHud.roverState === 'OBSTACLE_HOLD',
              });
            } else {
              soundEngine.updateProximityWarning(null);
            }
          } else {
            soundEngine.updateProximityWarning(null);
          }
        } else {
          soundEngine.updateProximityWarning(null);
        }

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
      soundEngine.stopMotorHum();
      soundEngine.resetProximityState();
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
      if (customBotState.handle) {
        envHandle.fieldGroup.remove(customBotState.handle.group);
        customBotState.handle.dispose();
        customBotState.handle = null;
      }
      customBeamGeo.dispose();
      customBeamMat.dispose();
      roverRig.dispose();
      controlCenter.dispose();
      fleetVisualNodes.forEach((visual) => {
        visual.materials.forEach((material) => material.dispose());
        visual.geometries.forEach((geometry) => geometry.dispose());
        visual.link.geometry.dispose();
      });
      gatewayRing.geometry.dispose();
      (gatewayRing.material as THREE.Material).dispose();
      sensorPinGeo.dispose();
      sensorPinMat.dispose();
      observerSuit.dispose();
      observerSkin.dispose();
      observerBoots.dispose();
      observer.traverse((obj) => { if (obj instanceof THREE.Mesh) obj.geometry.dispose(); });
      scene.remove(observer);
      scene.remove(editorGround);
      editorGround.geometry.dispose();
      (editorGround.material as THREE.Material).dispose();
      window.removeEventListener('agrirover-custom-build', onCustomBuildUpdated);
      neighborFarmsHandleRef.current = null;
      neighborFarms.dispose();
      farmAnimals.dispose();
      aquaculture.dispose();
      envHandle.dispose();
      textures.dispose();
      onboardRT.dispose();
      fpvRT.dispose();
      envTarget.dispose();
      renderer.dispose();
    };
  }, []);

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
      inControlRoomRef.current = false;
      setInControlRoom(false);
      observerPositionRef.current.set(0, 0, 2.35);
      observerYawRef.current = Math.PI / 2;
      onLogRef.current?.('[Walk Mode] Spawned outside Control Center South door — walk straight in with W, or E to ride a rover.');
    } else {
      setCameraPreset('orbit');
      camTransitionActiveRef.current = true;
      onLogRef.current?.('[Walk Mode] Returned to overview camera.');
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
    setSoilMoisture(moisture);
    soilMoistureRef.current = moisture;
    setSoilCompaction(compaction);
    soilCompactionRef.current = compaction;
    engineRef.current.setSoilProperties(moisture, compaction);
    envHandleRef.current?.setSoilMoisture(moisture);
  };

  const handleChangeWeather = useCallback((nextRaw: WeatherOverlayConfig, logMsg?: string) => {
    const next = saveWeatherOverlayConfig(nextRaw, true);
    setWeatherConfig(next);
    weatherConfigRef.current = next;
    engineRef.current.setWeatherConfig(next);
    fleetSimRef.current.setWeatherConditions(next);
    setFieldWeather(
      !next.enabled || (next.rainIntensityPct < 10 && next.windSpeedKmh < 18)
        ? 'clear'
        : next.rainIntensityPct >= 35
        ? 'rain'
        : 'overcast'
    );
    if (logMsg) {
      onLogRef.current?.(logMsg);
    }
  }, []);

  useEffect(() => {
    engineRef.current.setWeatherConfig(weatherConfigRef.current);
    fleetSimRef.current.setWeatherConditions(weatherConfigRef.current);
    const onExternalWeatherSync = (ev: Event) => {
      const detail = (ev as CustomEvent<WeatherOverlayConfig>).detail;
      if (!detail) return;
      const normalized = normalizeWeatherConfig(detail);
      const cur = weatherConfigRef.current;
      if (
        cur.enabled === normalized.enabled &&
        cur.windSpeedKmh === normalized.windSpeedKmh &&
        cur.windDirectionDeg === normalized.windDirectionDeg &&
        cur.rainIntensityPct === normalized.rainIntensityPct
      ) {
        return;
      }
      setWeatherConfig(normalized);
      weatherConfigRef.current = normalized;
      engineRef.current.setWeatherConfig(normalized);
      fleetSimRef.current.setWeatherConditions(normalized);
      setFieldWeather(
        !normalized.enabled || (normalized.rainIntensityPct < 10 && normalized.windSpeedKmh < 18)
          ? 'clear'
          : normalized.rainIntensityPct >= 35
          ? 'rain'
          : 'overcast'
      );
    };
    window.addEventListener(WEATHER_SYNC_EVENT, onExternalWeatherSync);
    return () => {
      window.removeEventListener(WEATHER_SYNC_EVENT, onExternalWeatherSync);
    };
  }, []);

  const setWeather = (weather: 'clear' | 'overcast' | 'rain') => {
    setFieldWeather(weather);
    if (weather === 'clear') {
      handleChangeWeather(
        { enabled: true, windSpeedKmh: 6, windDirectionDeg: weatherConfigRef.current.windDirectionDeg, rainIntensityPct: 0 },
        '[Field Editor] Weather set to Clear (6 km/h wind, 0% rain).'
      );
    } else if (weather === 'overcast') {
      handleChangeWeather(
        { enabled: true, windSpeedKmh: 18, windDirectionDeg: weatherConfigRef.current.windDirectionDeg, rainIntensityPct: 15 },
        '[Field Editor] Weather set to Overcast (18 km/h wind, 15% drizzle).'
      );
    } else {
      handleChangeWeather(
        { enabled: true, windSpeedKmh: 28, windDirectionDeg: weatherConfigRef.current.windDirectionDeg, rainIntensityPct: 75 },
        '[Field Editor] Weather set to Rain Squall (28 km/h wind, 75% rain).'
      );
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
    if (!next) {
      observerPositionRef.current.set(
        HERO_FIELD_OFFSET.x + engineRef.current.x - 0.35,
        0,
        HERO_FIELD_OFFSET.z + engineRef.current.z - 0.35
      );
    }
    onLogRef.current?.(next ? '[Walk Mode] Mounted the rover observer perch.' : '[Walk Mode] Dismounted to the field.');
  };

  const setManualKey = (key: keyof ManualInputState, active: boolean) => {
    if (inControlRoomRef.current) {
      fleetManualInputRef.current[key] = active;
      fleetSimRef.current.updateManualInput(fleetManualInputRef.current);
      manualInputRef.current[key] = false;
      return;
    }
    manualInputRef.current[key] = active;
  };

  useEffect(() => {
    const releaseHeldControls = () => {
      manualInputRef.current = { forward: false, backward: false, left: false, right: false, fire: false };
      gamepadInputRef.current = { forward: false, backward: false, left: false, right: false, fire: false };
      gamepadNeedsNeutralRef.current = true;
      gamepadEstopHeldRef.current = false;
      fleetManualInputRef.current = { forward: false, backward: false, left: false, right: false, fire: false };
      fleetSimRef.current.updateManualInput(fleetManualInputRef.current);
      observerKeysRef.current = { forward: false, backward: false, left: false, right: false };
    };
    window.addEventListener('blur', releaseHeldControls);
    return () => window.removeEventListener('blur', releaseHeldControls);
  }, []);

  const holdManualControl = (key: keyof ManualInputState, active: boolean) => (event: React.PointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    if (active) event.currentTarget.setPointerCapture(event.pointerId);
    else if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    setManualKey(key, active);
  };

  const toggleEmergencyStop = () => {
    if (engineRef.current.state === 'ESTOP') {
      engineRef.current.recoverFromEstop();
      soundEngine.playEstopClear();
    } else {
      engineRef.current.triggerEstop();
      soundEngine.playEstopAlert();
    }
  };

  const toggleFpvStream = () => {
    setFpvStreamOpen((prev) => {
      const next = !prev;
      onLogRef.current?.(
        next
          ? '[FPV Stream] Live rover FPV camera stream with OpenCV weed bounding boxes enabled.'
          : '[FPV Stream] Live rover FPV camera stream closed.'
      );
      return next;
    });
  };

  const toggleWorldCvOverlay = () => {
    setWorldCvOverlayOpen((prev) => {
      const next = !prev;
      onLogRef.current?.(
        next
          ? '[CV Overlay] Real-time 3D OpenCV bounding boxes & confidence scores enabled.'
          : '[CV Overlay] Real-time 3D OpenCV bounding box overlay hidden.'
      );
      return next;
    });
  };

  const toggleLidarRadar = () => {
    setLidarRadarOpen((prev) => {
      const next = !prev;
      onLogRef.current?.(
        next
          ? '[LiDAR Radar] 360-degree point cloud radar & proximity alert overlay enabled.'
          : '[LiDAR Radar] 360-degree point cloud radar overlay closed.'
      );
      return next;
    });
  };

  const focusNeighborFarm = (farm: NeighborFarmSpec) => {
    if (phaseRef.current !== 'field') return;
    setCameraPreset('orbit');
    cameraPresetRef.current = 'orbit';
    camTransitionActiveRef.current = false;
    partFocusRef.current.active = false;
    const camOffsetX = farm.centerX < 0 ? -7.5 : 7.5;
    const camOffsetZ = farm.centerZ < 0 ? 11.5 : 11.5;
    neighborFocusRef.current.camPos.set(farm.centerX + camOffsetX, 7.2, farm.centerZ + camOffsetZ);
    neighborFocusRef.current.lookAt.set(farm.centerX * 0.88, 0.7, farm.centerZ * 0.88);
    neighborFocusRef.current.active = true;
    onLogRef.current?.(`[Neighbors] Focused 3D camera on ${farm.farmName} (${farm.farmerNames.join(' & ')}).`);
  };

  const handleTriggerNeighborRaid = () => {
    if (!neighborRaidsEnabled) {
      setNeighborRaidsEnabled(true);
      neighborRaidsEnabledRef.current = true;
    }
    const launched = neighborFarmsHandleRef.current?.triggerRaidNow();
    if (launched) {
      onLogRef.current?.('[Neighbors] Manual crop-snatch intrusion triggered on estate border.');
    }
  };

  const handleDeterAllNeighbors = () => {
    const chased = neighborFarmsHandleRef.current?.triggerDeterAll() ?? 0;
    const activeIntruder = neighborFarmsSnap.farmers.find((f) => f.insideOurEstate);
    if (activeIntruder) {
      fleetSimRef.current.dispatchPatrolToCoordinate(activeIntruder.xM, activeIntruder.zM);
    }
    if (chased > 0) {
      void careerEconomyStore.recordGameplayAction({
        rewardId: `deter_all_${Math.floor(Date.now() / 3000)}`,
        summary: `Acoustic horn deterred ${chased} intruder(s)`,
        intrudersDelta: chased,
        bonusFc: chased * 40,
      }).then((earnedFc) => {
        onLogRef.current?.(
          earnedFc === null
            ? `[Perimeter Security] Sounded acoustic horn — deterred ${chased} trespassing neighbor farmer(s); reward unconfirmed.`
            : `[Perimeter Security] Sounded acoustic horn — deterred ${chased} trespassing neighbor farmer(s) (+${earnedFc} FC).`
        );
      });
    }
    if (chased === 0) onLogRef.current?.('[Perimeter Security] Acoustic deterrent sweep active — border perimeter clear.');
  };

  const toggleCustomPanel = () => {
    setCustomPanelOpen((prev) => {
      const next = !prev;
      if (next) {
        setRightPanelOpen(false);
        setLaserCalOpen(false);
        setWeatherPanelOpen(false);
        setFpvExpanded(false);
      }
      return next;
    });
  };

  const toggleLaserCalPanel = () => {
    setLaserCalOpen((prev) => {
      const next = !prev;
      if (next) {
        setRightPanelOpen(false);
        setCustomPanelOpen(false);
        setWeatherPanelOpen(false);
        setFpvExpanded(false);
      }
      return next;
    });
  };

  const toggleWeatherPanel = () => {
    setWeatherPanelOpen((prev) => {
      const next = !prev;
      if (next) {
        setRightPanelOpen(false);
        setCustomPanelOpen(false);
        setLaserCalOpen(false);
        setFpvExpanded(false);
      }
      return next;
    });
  };

  const handleChangeCustomization = (next: SimulationRoverCustomization) => {
    setCustomization(next);
    if (next.chassisSkin !== customization.chassisSkin) {
      const skin = getChassisSkinPreset(next.chassisSkin);
      onLogRef.current?.(`[Customize] Applied chassis skin: ${skin.name} (${skin.finishSpec}).`);
    } else if (next.lidarMount !== customization.lidarMount) {
      const mount = getLidarMountPreset(next.lidarMount);
      onLogRef.current?.(`[Customize] Switched LiDAR mount: ${mount.name} (+${mount.elevationMm} mm).`);
    } else if (next.laserColor !== customization.laserColor) {
      const laser = getLaserColorPreset(next.laserColor);
      onLogRef.current?.(`[Customize] Set laser optics: ${laser.name} (${laser.wavelengthLabel}).`);
    }
  };

  const handleChangeLaserCalibration = (next: LaserCalibrationConfig) => {
    setLaserCalibration(next);
    const metrics = computeLaserOpticalMetrics(next);
    if (
      next.pulseDurationMs !== laserCalibration.pulseDurationMs ||
      next.focalDepthMm !== laserCalibration.focalDepthMm ||
      Math.abs(next.beamDivergenceMrad - laserCalibration.beamDivergenceMrad) >= 0.05
    ) {
      onLogRef.current?.(
        `[Laser Calibration] ${next.pulseDurationMs} ms pulse · ${next.focalDepthMm} mm focus · ${next.beamDivergenceMrad.toFixed(1)} mrad (Spot Ø ${metrics.spotDiameterMm.toFixed(2)} mm, ${metrics.fluenceJPerCm2.toFixed(1)} J/cm²).`
      );
    }
  };

  const handleResetLaserCalibration = () => {
    setLaserCalibration(DEFAULT_LASER_CALIBRATION);
    onLogRef.current?.('[Laser Calibration] Restored factory optics defaults (65 ms · 260 mm · 1.4 mrad).');
  };

  const handleTriggerLaserPreview = () => {
    if (!installedSet.has('estop_tool')) return;
    if (selectedTool !== 'laser') {
      setSelectedTool('laser');
    }
    const pulseMs = laserCalibrationRef.current.pulseDurationMs;
    if (!soundEngine.isMuted()) {
      soundEngine.unlock();
      soundEngine.playLaserActivation(1.05, pulseMs);
    }
    if (laserPreviewTimerRef.current !== null) {
      window.clearTimeout(laserPreviewTimerRef.current);
    }
    const previewHoldMs = Math.max(520, Math.min(1150, pulseMs * 5));
    laserPreviewActiveRef.current = true;
    setLaserPreviewActive(true);
    laserPreviewTimerRef.current = window.setTimeout(() => {
      laserPreviewActiveRef.current = false;
      setLaserPreviewActive(false);
      laserPreviewTimerRef.current = null;
    }, previewHoldMs);
  };

  const handleResetCustomization = () => {
    setCustomization(DEFAULT_SIM_ROVER_CUSTOMIZATION);
    onLogRef.current?.('[Customize] Reset chassis skin, LiDAR mount, and laser optics to defaults.');
  };

  return (
    <div className="relative w-full h-full min-h-0 overflow-hidden bg-[#18221e] select-none">
      {/* Dedicated isolated WebGL canvas container (zero React children) */}
      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full touch-none" />
      <canvas
        ref={worldCvCanvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 w-full h-full"
      />

      {!webglError && phase === 'field' && (
        <>
          <div className="absolute top-4 left-4 z-20 flex max-w-[calc(100vw-2rem)] flex-wrap justify-start gap-2 pointer-events-auto">
            <button
              type="button"
              onClick={inControlRoom ? exitControlRoom : enterControlRoom}
              className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-[11px] font-semibold shadow-lg cursor-pointer whitespace-nowrap transition-colors ${
                inControlRoom
                  ? 'bg-emerald-500 text-[#0c1d15] border-emerald-300'
                  : 'bg-[#111917]/92 text-white border-emerald-400/40 hover:border-emerald-300'
              }`}
            >
              {inControlRoom ? <DoorOpen className="h-3.5 w-3.5" /> : <Building2 className="h-3.5 w-3.5 text-emerald-300" />}
              <span>{inControlRoom ? 'Exit Control Room' : 'Enter Control Room'}</span>
            </button>
            <button type="button" onClick={toggleObserverMode} className={`rounded-lg border px-3 py-2 text-[11px] font-semibold shadow-lg cursor-pointer whitespace-nowrap transition-colors ${observerMode ? 'bg-emerald-500 text-[#102017] border-emerald-300' : 'bg-[#111917]/90 text-white border-white/20 hover:border-white/40'}`}>
              {observerMode ? 'Exit Walk Mode' : 'Walk World'}
            </button>
            <button type="button" onClick={toggleFieldEditor} className={`rounded-lg border px-3 py-2 text-[11px] font-semibold shadow-lg cursor-pointer whitespace-nowrap transition-colors ${fieldEditorActive ? 'bg-amber-400 text-[#201b10] border-amber-300' : 'bg-[#111917]/90 text-white border-white/20 hover:border-white/40'}`}>
              {fieldEditorActive ? 'Finish Editing' : 'Edit Field'}
            </button>
            <button type="button" onClick={() => setFleetPanelOpen((v) => !v)} aria-expanded={fleetPanelOpen} className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-[11px] font-semibold shadow-lg cursor-pointer whitespace-nowrap transition-colors ${fleetPanelOpen ? 'border-emerald-300 bg-emerald-500 text-[#102017]' : 'border-white/20 bg-[#111917]/90 text-white hover:border-emerald-300/60'}`}>
              <RadioTower className="h-3.5 w-3.5" /> Fleet ({fleetLiveSnap.charging_devices} Charging · {fleetLiveSnap.pests_cleared} Mice Caught)
            </button>
            <button
              type="button"
              onClick={() => setNeighborPanelOpen((v) => !v)}
              aria-expanded={neighborPanelOpen}
              title="Inspect neighboring manual farms, live crop-snatch raids & autonomous scout deterrence"
              className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-[11px] font-semibold shadow-lg cursor-pointer whitespace-nowrap transition-colors ${
                neighborPanelOpen
                  ? 'border-amber-300 bg-amber-400 text-[#1c1608]'
                  : neighborFarmsSnap.totals.activeTrespassers > 0
                  ? 'border-rose-400/80 bg-[#2a1215]/95 text-rose-100 hover:border-rose-300'
                  : 'border-white/20 bg-[#111917]/90 text-white hover:border-amber-300/60'
              }`}
            >
              {neighborFarmsSnap.totals.activeTrespassers > 0 ? (
                <ShieldAlert className="h-3.5 w-3.5 text-rose-300" />
              ) : (
                <Users className="h-3.5 w-3.5 text-amber-300" />
              )}
              <span className="font-mono tabular-nums">
                {neighborFarmsSnap.totals.activeTrespassers > 0
                  ? `Neighbors · ${neighborFarmsSnap.totals.activeTrespassers} Trespassing`
                  : `Neighbors · ${NEIGHBOR_FARMS.length} Manual Farms`}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setEventConsoleOpen((v) => !v)}
              aria-expanded={eventConsoleOpen}
              className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-[11px] font-semibold shadow-lg cursor-pointer whitespace-nowrap transition-colors ${
                eventConsoleOpen
                  ? 'border-amber-300 bg-amber-400 text-[#1c1608]'
                  : hud.lowBatteryAlert
                  ? 'border-rose-400/80 bg-[#2a1215]/95 text-rose-200 hover:border-rose-300'
                  : 'border-white/20 bg-[#111917]/90 text-white hover:border-amber-300/60'
              }`}
            >
              <Terminal className="h-3.5 w-3.5" />
              <span>Event Console ({eventLog.length})</span>
              {hud.lowBatteryAlert && (
                <span className="h-2 w-2 rounded-full bg-rose-400 animate-pulse" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              onClick={toggleFpvStream}
              aria-pressed={fpvStreamOpen}
              title="Toggle live simulated FPV camera stream with OpenCV weed bounding boxes (V)"
              className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-[11px] font-semibold shadow-lg cursor-pointer whitespace-nowrap transition-colors ${
                fpvStreamOpen
                  ? 'border-emerald-300 bg-emerald-500 text-[#0c1d15]'
                  : 'border-white/20 bg-[#111917]/90 text-white hover:border-emerald-300/60'
              }`}
            >
              <Video className="h-3.5 w-3.5" />
              <span>FPV Stream</span>
            </button>
            <button
              type="button"
              onClick={toggleWorldCvOverlay}
              aria-pressed={worldCvOverlayOpen}
              title="Toggle real-time OpenCV bounding boxes & confidence scores over detected weeds in the 3D scene (B)"
              className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-[11px] font-semibold shadow-lg cursor-pointer whitespace-nowrap transition-colors ${
                worldCvOverlayOpen
                  ? 'border-emerald-300 bg-emerald-500 text-[#0c1d15]'
                  : 'border-white/20 bg-[#111917]/90 text-white hover:border-emerald-300/60'
              }`}
            >
              <ScanSearch className="h-3.5 w-3.5" />
              <span>
                CV Overlay
                {worldCvOverlayOpen
                  ? ` (${worldCvStats.detected}${
                      worldCvStats.avgConfPct > 0
                        ? ` · ${(worldCvStats.avgConfPct / 100).toFixed(2)}`
                        : ''
                    })`
                  : ''}
              </span>
            </button>
            <button
              type="button"
              onClick={toggleLidarRadar}
              aria-pressed={lidarRadarOpen}
              title="Toggle 360-degree LiDAR point cloud radar & obstacle proximity alerts (L)"
              className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-[11px] font-semibold shadow-lg cursor-pointer whitespace-nowrap transition-colors ${
                lidarRadarOpen
                  ? 'border-emerald-300 bg-emerald-500 text-[#0c1d15]'
                  : lidarScanFrame.criticalCount > 0
                  ? 'border-rose-400/80 bg-[#2a1215]/95 text-rose-100 hover:border-rose-300'
                  : 'border-white/20 bg-[#111917]/90 text-white hover:border-emerald-300/60'
              }`}
            >
              <Radar className="h-3.5 w-3.5" />
              <span>
                LiDAR Radar
                {lidarScanFrame.criticalCount > 0 ? ` (${lidarScanFrame.criticalCount} Crit)` : ''}
              </span>
            </button>

            <div className="relative flex items-center">
              <button
                type="button"
                onClick={toggleMute}
                aria-pressed={!muted}
                aria-label={muted ? 'Unmute Simulation Lab audio' : 'Mute Simulation Lab audio'}
                title="Toggle Web Audio SFX: motor whirring, laser firing & emergency stop klaxon (M)"
                className={`flex items-center gap-1.5 rounded-l-lg border-y border-l px-3 py-2 text-[11px] font-semibold shadow-lg cursor-pointer whitespace-nowrap transition-colors ${
                  muted
                    ? 'border-white/20 bg-[#111917]/90 text-slate-300 hover:border-white/40 hover:text-white'
                    : lidarScanFrame.criticalCount > 0
                    ? 'border-amber-300/80 bg-[#241b0d]/95 text-amber-100 hover:border-amber-200'
                    : 'border-emerald-400/50 bg-[#111917]/92 text-emerald-200 hover:border-emerald-300'
                }`}
              >
                {muted ? <VolumeX className="h-3.5 w-3.5 text-slate-400" /> : <Volume2 className="h-3.5 w-3.5 text-emerald-300" />}
                <span>{muted ? 'Audio Muted' : 'Audio On'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!muted) soundEngine.unlock();
                  setAudioSynthOpen((v) => !v);
                }}
                aria-expanded={audioSynthOpen}
                aria-label="Open Web Audio SFX synthesizer controls"
                title="Test laser zap, motor movement, and E-Stop klaxon synthesizers"
                className={`flex items-center justify-center rounded-r-lg border px-2 py-2 text-[11px] font-semibold shadow-lg cursor-pointer transition-colors ${
                  audioSynthOpen
                    ? 'border-emerald-300 bg-emerald-500 text-[#0c1d15]'
                    : 'border-emerald-400/50 bg-[#111917]/92 text-emerald-200 hover:border-emerald-300'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
              </button>

              {audioSynthOpen && (
                <section
                  aria-label="Web Audio API Synthesizer Controls"
                  className="absolute top-11 left-0 z-30 w-72 rounded-xl border border-white/15 bg-[#111917]/96 p-3.5 text-white shadow-2xl space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white">Web Audio Synthesizer</div>
                      <div className="text-[10px] font-mono tabular-nums text-slate-400">
                        {audioStatus.contextState === 'running' ? 'DSP Running' : 'DSP Standby'} ·{' '}
                        {Math.round(audioStatus.volume * 100)}% gain
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAudioSynthOpen(false)}
                      aria-label="Close Web Audio synthesizer"
                      className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <label className="block space-y-1 text-[11px] text-slate-300">
                    <span className="flex items-center justify-between font-mono tabular-nums">
                      <span>Master Gain</span>
                      <span className="text-emerald-300 font-semibold">
                        {muted ? 'Muted' : `${Math.round(audioStatus.volume * 100)}%`}
                      </span>
                    </span>
                    <input
                      type="range"
                      min={5}
                      max={100}
                      step={5}
                      value={Math.round(audioStatus.volume * 100)}
                      onChange={(e) => {
                        if (muted) soundEngine.setMuted(false);
                        soundEngine.unlock();
                        soundEngine.setMasterVolume(Number(e.target.value) / 100);
                      }}
                      className="w-full accent-emerald-400 cursor-pointer"
                    />
                  </label>

                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.setMuted(false);
                        soundEngine.unlock();
                        soundEngine.playLaserActivation(1.1, laserCalibration.pulseDurationMs);
                        onLogRef.current?.('[Audio Synth] Tested optical laser zap synthesis.');
                      }}
                      className="px-2 py-1.5 rounded-md bg-sky-500/20 border border-sky-400/40 hover:bg-sky-500/30 text-sky-100 text-[10.5px] font-semibold cursor-pointer whitespace-nowrap"
                    >
                      Zap Laser
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.setMuted(false);
                        soundEngine.unlock();
                        soundEngine.playMotorTestSweep(920);
                        onLogRef.current?.('[Audio Synth] Tested planetary motor drive sweep.');
                      }}
                      className="px-2 py-1.5 rounded-md bg-emerald-500/20 border border-emerald-400/40 hover:bg-emerald-500/30 text-emerald-100 text-[10.5px] font-semibold cursor-pointer whitespace-nowrap"
                    >
                      Rev Motor
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.setMuted(false);
                        soundEngine.unlock();
                        soundEngine.playEstopAlert();
                        onLogRef.current?.('[Audio Synth] Tested dual-tone E-Stop klaxon alert.');
                      }}
                      className="px-2 py-1.5 rounded-md bg-rose-500/20 border border-rose-400/40 hover:bg-rose-500/30 text-rose-100 text-[10.5px] font-semibold cursor-pointer whitespace-nowrap"
                    >
                      E-Stop Tone
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setAudioSynthOpen(false);
                      setAudioMixerModalOpen(true);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-md bg-white/10 border border-white/15 hover:bg-white/15 text-emerald-200 text-[11px] font-semibold cursor-pointer whitespace-nowrap transition-colors"
                  >
                    Open Full Audio Effects Mixer
                  </button>
                </section>
              )}
            </div>

            <button
              type="button"
              onClick={toggleCustomPanel}
              aria-pressed={customPanelOpen}
              title="Customize rover chassis skin, LiDAR sensor mount, and precision laser color"
              className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-[11px] font-semibold shadow-lg cursor-pointer whitespace-nowrap transition-colors ${
                customPanelOpen
                  ? 'border-emerald-300 bg-emerald-500 text-[#0c1d15]'
                  : 'border-white/20 bg-[#111917]/90 text-white hover:border-emerald-300/60'
              }`}
            >
              <Palette className="h-3.5 w-3.5" />
              <span>Customize</span>
            </button>

            <button
              type="button"
              onClick={toggleLaserCalPanel}
              aria-pressed={laserCalOpen}
              title="Calibrate laser pulse duration, focal depth, and beam divergence angle (O)"
              className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-[11px] font-semibold shadow-lg cursor-pointer whitespace-nowrap transition-colors ${
                laserCalOpen
                  ? 'border-amber-300 bg-amber-400 text-[#1c1608]'
                  : 'border-white/20 bg-[#111917]/90 text-white hover:border-amber-300/60'
              }`}
            >
              <Crosshair className="h-3.5 w-3.5" />
              <span className="font-mono tabular-nums">
                Laser Cal · {laserCalibration.pulseDurationMs}ms · {laserCalibration.focalDepthMm}mm
              </span>
            </button>

            <button
              type="button"
              onClick={toggleWeatherPanel}
              aria-pressed={weatherPanelOpen}
              title="Configure dynamic rain, wind speed, and soil traction simulation"
              className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-[11px] font-semibold shadow-lg cursor-pointer whitespace-nowrap transition-colors ${
                weatherPanelOpen
                  ? 'border-sky-300 bg-sky-400 text-[#0b1820]'
                  : weatherConfig.enabled && weatherConfig.rainIntensityPct >= 50
                  ? 'border-cyan-400/60 bg-[#0d1f26]/95 text-cyan-100 hover:border-cyan-300'
                  : 'border-white/20 bg-[#111917]/90 text-white hover:border-sky-300/60'
              }`}
            >
              <CloudRain className="h-3.5 w-3.5" />
              <span className="font-mono tabular-nums">
                {weatherConfig.enabled
                  ? `Weather · ${weatherConfig.windSpeedKmh}km/h ${formatWindCompassLabel(weatherConfig.windDirectionDeg)} · ${computeWeatherSoilTraction(weatherConfig, soilMoisture, soilCompaction).soilTractionPct}% Grip`
                  : 'Weather Off'}
              </span>
            </button>

            {/* Live Visual Battery Life Indicator (drains dynamically with rover speed & power load) */}
            <div
              aria-label="Rover Battery Life Indicator"
              className={`flex items-center gap-2.5 rounded-lg border px-3 py-1.5 text-[11px] shadow-lg whitespace-nowrap ${
                hud.batteryCharging
                  ? 'border-sky-400/60 bg-[#0d1f26]/95 text-sky-100'
                  : hud.lowBatteryAlert
                  ? 'border-rose-500/80 bg-[#2b1216]/95 text-rose-100'
                  : hud.batteryPct <= 45
                  ? 'border-amber-400/50 bg-[#1b1911]/95 text-amber-100'
                  : 'border-emerald-400/40 bg-[#111917]/94 text-white'
              }`}
            >
              <div className="flex items-center gap-1.5 shrink-0">
                {hud.batteryCharging ? (
                  <BatteryCharging className="h-4 w-4 text-sky-300" />
                ) : hud.lowBatteryAlert ? (
                  <BatteryWarning className="h-4 w-4 text-rose-400 animate-pulse" />
                ) : hud.batteryPct <= 35 ? (
                  <BatteryLow className="h-4 w-4 text-amber-300" />
                ) : hud.batteryPct <= 70 ? (
                  <BatteryMedium className="h-4 w-4 text-amber-200" />
                ) : (
                  <BatteryFull className="h-4 w-4 text-emerald-300" />
                )}
                <div className="flex flex-col leading-none">
                  <span className="font-mono tabular-nums font-bold text-xs">
                    {hud.batteryPct.toFixed(0)}%
                  </span>
                  <span className="font-mono tabular-nums text-[9.5px] opacity-75">
                    {hud.batteryVoltageV.toFixed(1)}V
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-0.5 min-w-[78px]">
                <div className="w-24 h-2 rounded-sm bg-white/12 overflow-hidden border border-white/10">
                  <div
                    className={`h-full transition-[width] duration-150 ${
                      hud.batteryCharging
                        ? 'bg-sky-400'
                        : hud.lowBatteryAlert
                        ? 'bg-rose-500 animate-pulse'
                        : hud.batteryPct <= 45
                        ? 'bg-amber-400'
                        : 'bg-emerald-400'
                    }`}
                    style={{ width: `${Math.max(0, Math.min(100, hud.batteryPct))}%` }}
                  />
                </div>
                <div className="flex items-center justify-between gap-2 font-mono tabular-nums text-[9.5px] opacity-80">
                  <span aria-label="Rover speed">{hud.speedCmS} cm/s</span>
                  <span>
                    {hud.batteryCharging
                      ? 'Charging'
                      : `${hud.batteryPowerW.toFixed(0)}W · -${hud.batteryDrainPerMin.toFixed(1)}%/m`}
                  </span>
                </div>
              </div>

              {hud.lowBatteryAlert && !hud.batteryCharging && (
                <span className="rounded px-1.5 py-0.5 bg-rose-500/25 border border-rose-400/50 text-[9.5px] font-mono font-bold text-rose-200 uppercase">
                  Low
                </span>
              )}

              {hud.batteryPct < 98 && (
                <button
                  type="button"
                  onClick={() => {
                    engineRef.current.rechargeBattery(100);
                    onLogRef.current?.('[Battery] Active rover battery recharged to 100%.');
                  }}
                  title="Recharge active rover battery to 100%"
                  className="px-2 py-1 rounded bg-emerald-600/85 hover:bg-emerald-500 text-white font-semibold text-[10px] cursor-pointer transition-colors"
                >
                  Recharge
                </button>
              )}
            </div>

            {(() => {
              const activeEnv = computeEffectiveEnvironment(
                careerSnap.career.activeRegion,
                careerSnap.career.activeSeason,
                careerSnap.career.activeHazard
              );
              const activeSuit = evaluateCropSuitability(fieldType, activeEnv);
              const harvestedCrates = careerSnap.career.cropInventory[fieldType] ?? 0;
              const harvest = assessFieldHarvest(engineRef.current.weeds, engineRef.current.crops);
              const canHarvest = harvest.eligible && !engineRef.current.harvestClaimed;
              const marketActionAvailable = harvestedCrates > 0 || canHarvest;
              return (
                <>
                  <button
                    type="button"
                    disabled={!marketActionAvailable}
                    onClick={() => harvestedCrates > 0 ? window.dispatchEvent(new Event('agrifarma-open-market-modal')) : harvestCurrentField()}
                    title={harvestedCrates > 0
                      ? `Sell a harvested ${activeSuit.label} crate (${activeSuit.scorePct}% biome fit · ${activeSuit.advisory})`
                      : canHarvest ? 'Harvest one crate from this plot' : 'Clear half the weeds and keep 80% of crops safe to harvest.'}
                    className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-[11px] font-semibold shadow-lg whitespace-nowrap transition-colors ${marketActionAvailable
                      ? 'border-amber-400/50 bg-[#1e1a0e]/95 text-amber-200 hover:bg-amber-500/20 cursor-pointer'
                      : 'border-white/20 bg-[#1e1a0e]/80 text-amber-100/70 cursor-not-allowed'}`}
                  >
                    <Sprout className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                    <span className="font-mono tabular-nums">
                      {harvestedCrates > 0 ? `Sell ${activeSuit.label} (${harvestedCrates} crate${harvestedCrates === 1 ? '' : 's'})` : canHarvest ? 'Harvest plot' : engineRef.current.harvestClaimed ? 'Plot harvested' : 'Clear weeds to harvest'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setBiomeSelectorOpen((v) => !v)}
                    aria-expanded={biomeSelectorOpen}
                    title="Open Regional Agricultural Biome Selector to establish farms in Himalayan, Tropical Monsoon, Arid Desert, or Temperate regions"
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-[11px] font-mono tabular-nums shadow-lg cursor-pointer whitespace-nowrap transition-colors ${
                      biomeSelectorOpen
                        ? 'border-emerald-300 bg-emerald-500 text-[#0c1d15] font-semibold'
                        : 'border-emerald-400/45 bg-[#0e1915]/94 text-emerald-100 hover:border-emerald-300 hover:bg-[#13251f]'
                    }`}
                  >
                    <Compass className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      Biome: {activeEnv.region.name.split(' ')[0]} · {activeEnv.temperatureC}°C · {activeEnv.rainfallMmHr}mm/h · pH {activeEnv.soilPh.toFixed(1)} · {activeEnv.elevationM}m
                    </span>
                    {biomeSelectorOpen ? (
                      <ChevronUp className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                    )}
                  </button>
                </>
              );
            })()}

            {careerSnap.activeDesign.deployedToFarm && (
              <div className="flex items-center gap-1.5 rounded-lg border border-sky-400/45 bg-[#0e1b22]/92 px-2.5 py-2 text-[10.5px] font-mono text-sky-200 shadow-lg whitespace-nowrap">
                <span>Custom Bot Active: {careerSnap.activeDesign.name}</span>
              </div>
            )}

            {observerMode && <button type="button" onClick={toggleObserverRide} className="rounded-lg border border-amber-300/40 bg-amber-400 text-[#201b10] px-3 py-2 text-[11px] font-semibold shadow-lg cursor-pointer whitespace-nowrap">
              {observerRiding ? 'Dismount Rover' : 'Ride on Rover'}
            </button>}
            {observerMode && <span className="basis-full text-left text-[10px] text-white/85 drop-shadow">
              {observerRiding ? 'Riding · WASD to look · E to dismount' : 'WASD to walk · Walk through glass doors into Control Room · E to ride'}
            </span>}
          </div>

          <FarmWorldBiomeSelector
            open={biomeSelectorOpen}
            onClose={() => setBiomeSelectorOpen(false)}
            career={careerSnap.career}
            activeFieldType={fieldType}
            autoCycleSeasons={autoCycleSeasons}
            onToggleAutoCycleSeasons={() => setAutoCycleSeasons((v) => !v)}
            onSelectFieldCrop={handleSelectFieldType}
            onOpenFullMatrix={() => {
              window.dispatchEvent(new CustomEvent('agrifarma-open-biomes-modal'));
            }}
            onLogEvent={onLogRef.current}
          />

          {/* Left Floating HUD Stack: Collision Alert + Event Console + 360° LiDAR Radar (non-overlapping) */}
          {(hud.roverState === 'OBSTACLE_HOLD' || eventConsoleOpen || lidarRadarOpen) && (
            <div className="pointer-events-none absolute top-16 left-4 z-20 flex flex-col items-start gap-2.5 max-h-[calc(100%-148px)] overflow-y-auto pr-1">
              {hud.roverState === 'OBSTACLE_HOLD' && (
                <div className="pointer-events-auto w-[min(460px,calc(100vw-2rem))] rounded-lg bg-[#2a1215]/95 border border-rose-500/70 px-3.5 py-2 text-white shadow-xl flex flex-wrap items-center justify-between gap-2">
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

              {eventConsoleOpen && (
                <section
                  aria-label="Simulation Lab Event Console"
                  className="w-[min(450px,calc(100vw-2rem))] rounded-xl border border-white/15 bg-[#0e1513]/95 text-white shadow-2xl pointer-events-auto overflow-hidden"
                >
                  <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-white/10">
                    <div className="flex items-center gap-1.5 text-xs font-semibold">
                      <Terminal className="w-3.5 h-3.5 text-emerald-300" />
                      <span>Simulation Event Console</span>
                      {hud.lowBatteryAlert && (
                        <span className="ml-1 rounded px-1.5 py-0.5 bg-rose-500/25 border border-rose-400/50 text-[10px] font-mono text-rose-200">
                          LOW BATTERY
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {onClearLog && (
                        <button
                          type="button"
                          onClick={onClearLog}
                          title="Clear Event Console"
                          className="px-2 py-0.5 rounded text-[10.5px] text-slate-300 hover:text-white hover:bg-white/10 flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Clear</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setEventConsoleOpen(false)}
                        aria-label="Close Event Console"
                        className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="max-h-48 overflow-y-auto px-3 py-2 space-y-1 font-mono text-[11px]">
                    {eventLog.length === 0 ? (
                      <div className="text-slate-400 py-2">No events logged yet.</div>
                    ) : (
                      eventLog.slice(0, 30).map((entry, idx) => {
                        const isAlert = entry.includes('[ALERT]') || entry.includes('Low Battery');
                        const isWarn = entry.includes('[WARNING]') || entry.includes('Blocked');
                        return (
                          <div
                            key={idx}
                            className={`leading-snug px-2 py-1 rounded ${
                              isAlert
                                ? 'bg-rose-500/20 border border-rose-400/40 text-rose-200 font-semibold'
                                : isWarn
                                ? 'bg-amber-500/15 border border-amber-400/30 text-amber-200'
                                : 'text-slate-200 bg-white/4'
                            }`}
                          >
                            {entry}
                          </div>
                        );
                      })
                    )}
                  </div>
                </section>
              )}

              <LidarPointCloudRadarOverlay
                open={lidarRadarOpen}
                scanFrame={lidarScanFrame}
                rangeM={lidarRangeM}
                onChangeRangeM={(nextRange) => setLidarRangeM(nextRange)}
                orientation={lidarOrientation}
                onChangeOrientation={setLidarOrientation}
                includeCrops={lidarIncludeCrops}
                onToggleIncludeCrops={() => setLidarIncludeCrops((v) => !v)}
                expanded={lidarRadarExpanded}
                onToggleExpanded={() => setLidarRadarExpanded((v) => !v)}
                onClose={() => {
                  setLidarRadarOpen(false);
                  setLidarRadarExpanded(false);
                }}
                obstaclePolicy={hud.obstaclePolicy}
                onSwitchToReroute={() => handleSetObstaclePolicy('reroute')}
                onDropObstacle={(kind) => handleDropHazard(kind)}
                onClearObstacles={handleClearHazards}
              />
            </div>
          )}

          {fpvStreamOpen && (
            <section
              aria-label="Live Simulated FPV OpenCV Weed Detection Stream"
              className={`absolute top-16 z-20 rounded-xl border border-white/15 bg-[#0e1513]/95 text-white shadow-2xl pointer-events-auto overflow-hidden ${
                fpvExpanded
                  ? 'left-1/2 -translate-x-1/2 w-[min(740px,calc(100vw-2rem))]'
                  : rightPanelOpen
                  ? panelExpanded
                    ? 'right-4 lg:right-[444px] w-[min(400px,calc(100vw-2rem))]'
                    : 'right-4 lg:right-[364px] w-[min(400px,calc(100vw-2rem))]'
                  : 'right-4 w-[min(410px,calc(100vw-2rem))]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-white/10">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse shrink-0" aria-hidden="true" />
                  <span className="text-xs font-semibold truncate">FPV OpenCV Weed Stream</span>
                  <span className="text-[11px] font-mono tabular-nums text-slate-300 whitespace-nowrap">
                    {fpvStats.weedCount} weeds · {fpvStats.fps} fps
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setFpvShowBoxes((v) => !v)}
                    aria-pressed={fpvShowBoxes}
                    className={`px-2 py-1 rounded text-[10.5px] font-medium cursor-pointer whitespace-nowrap transition-colors ${
                      fpvShowBoxes
                        ? 'bg-emerald-600 text-white'
                        : 'bg-white/10 text-slate-300 hover:text-white'
                    }`}
                  >
                    Boxes
                  </button>
                  <button
                    type="button"
                    onClick={() => setFpvShowExgMask((v) => !v)}
                    aria-pressed={fpvShowExgMask}
                    className={`px-2 py-1 rounded text-[10.5px] font-medium cursor-pointer whitespace-nowrap transition-colors ${
                      fpvShowExgMask
                        ? 'bg-emerald-600 text-white'
                        : 'bg-white/10 text-slate-300 hover:text-white'
                    }`}
                  >
                    ExG
                  </button>
                  <button
                    type="button"
                    onClick={() => setFpvShowCrops((v) => !v)}
                    aria-pressed={fpvShowCrops}
                    className={`px-2 py-1 rounded text-[10.5px] font-medium cursor-pointer whitespace-nowrap transition-colors ${
                      fpvShowCrops
                        ? 'bg-sky-600 text-white'
                        : 'bg-white/10 text-slate-300 hover:text-white'
                    }`}
                  >
                    Crops
                  </button>
                  <button
                    type="button"
                    onClick={() => setFpvExpanded((v) => !v)}
                    aria-label={fpvExpanded ? 'Shrink FPV stream' : 'Expand FPV stream'}
                    className="p-1 rounded text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
                  >
                    {fpvExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={toggleFpvStream}
                    aria-label="Close FPV stream"
                    className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="relative bg-[#0b1210]">
                <canvas
                  ref={fpvCanvasRef}
                  width={480}
                  height={270}
                  className="w-full h-auto block"
                />
                {!installedSet.has('maixsense_cam') && (
                  <div className="absolute inset-0 flex items-center justify-center bg-[#0b1210]/85 p-4 text-center">
                    <p className="text-xs text-slate-300 max-w-xs">
                      Front vision camera module is not mounted. Mount the camera in Workshop to activate the live OpenCV FPV stream.
                    </p>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 border-t border-white/10 text-[11px] font-mono tabular-nums text-slate-300">
                <span>
                  OpenCV BBox · {fpvStats.targetedCount > 0 ? 'Weed Locked' : 'Scanning Row'}
                </span>
                <span className="truncate">
                  {fpvStats.speciesSummary} ·{' '}
                  {fpvStats.topConfidencePct > 0 ? `Max ${(fpvStats.topConfidencePct / 100).toFixed(2)}` : 'No target'}
                </span>
              </div>
            </section>
          )}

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
            <div className="absolute bottom-24 left-4 z-20 w-[min(324px,calc(100vw-2rem))] rounded-xl border border-white/15 bg-[#111917]/95 p-3.5 text-white shadow-2xl pointer-events-auto space-y-3">
              <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
                <div>
                  <div className="text-xs font-semibold text-white">Field Surface &amp; Hazard Editor</div>
                  <div className="text-[10px] text-amber-300">Click anywhere on the active plot to apply</div>
                </div>
                <button
                  type="button"
                  onClick={toggleFieldEditor}
                  aria-label="Close field editor"
                  className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {([
                  { id: 'rock', label: 'Rock' },
                  { id: 'crate', label: 'Crate' },
                  { id: 'mud', label: 'Mud' },
                  { id: 'paint', label: 'Moisture' },
                ] as Array<{ id: FieldObstacleKind | 'paint'; label: string }>).map((tool) => (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => setEditorTool(tool.id)}
                    className={`rounded-md border py-2 px-1.5 text-[11px] font-medium cursor-pointer transition-colors ${
                      editorHazard === tool.id
                        ? 'border-amber-300 bg-amber-400/20 text-amber-100 ring-1 ring-amber-300/40'
                        : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {tool.label}
                  </button>
                ))}
              </div>
              <label className="block text-[10px] text-slate-300">
                <div className="flex items-center justify-between mb-1">
                  <span>Soil moisture</span>
                  <span className="font-mono tabular-nums text-sky-300">{soilMoisture}%</span>
                </div>
                <input aria-label="Soil moisture" type="range" min="0" max="100" value={soilMoisture} onChange={(e) => updateSoilProfile(Number(e.target.value), soilCompaction)} className="w-full accent-sky-400 cursor-pointer" />
              </label>
              <label className="block text-[10px] text-slate-300">
                <div className="flex items-center justify-between mb-1">
                  <span>Soil compaction</span>
                  <span className="font-mono tabular-nums text-amber-300">{soilCompaction}%</span>
                </div>
                <input aria-label="Soil compaction" type="range" min="0" max="100" value={soilCompaction} onChange={(e) => updateSoilProfile(soilMoisture, Number(e.target.value))} className="w-full accent-amber-400 cursor-pointer" />
              </label>
              <label className="block text-[10px] text-slate-300">Weather atmosphere
                <select aria-label="Weather" value={fieldWeather} onChange={(e) => setWeather(e.target.value as 'clear' | 'overcast' | 'rain')} className="mt-1 w-full rounded-md border border-white/15 bg-[#26352f] px-2 py-1.5 text-xs text-white cursor-pointer">
                  <option value="clear">Clear</option><option value="overcast">Overcast</option><option value="rain">Rain / low visibility</option>
                </select>
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                <button type="button" onClick={saveFieldPreset} className="rounded-md bg-emerald-600 py-2 text-[11px] font-semibold hover:bg-emerald-500 cursor-pointer transition-colors">Save Preset</button>
                <button type="button" onClick={loadFieldPreset} disabled={!hasSavedField} className="rounded-md border border-white/15 py-2 text-[11px] font-semibold text-slate-200 hover:bg-white/10 disabled:opacity-40 cursor-pointer transition-colors">Load Saved</button>
                <button type="button" onClick={handleClearHazards} className="rounded-md border border-white/15 py-2 text-[11px] font-medium text-slate-200 hover:bg-white/10 cursor-pointer transition-colors">Clear Plots</button>
              </div>
              <p className="text-[10px] leading-relaxed text-slate-400">Moisture updates soil traction and appearance; compaction adjusts rolling resistance.</p>
            </div>
          )}
          {/* Projected 3D Signal Strength (RSSI / SNR) & Connectivity Tags */}
          {fleetPanelOpen && show3DTopologyLabels && fleetScreenTags.length > 0 && (
            <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
              {fleetScreenTags.map((tag) => {
                const isWeak = tag.online && ((tag.rssi ?? -70) < -75 || (tag.snr ?? 10) < 8);
                const borderColor = !tag.online
                  ? 'border-rose-400/70 bg-[#2a1014]/90 text-rose-200'
                  : tag.linkMode === 'mesh'
                  ? 'border-cyan-400/75 bg-[#09232a]/90 text-cyan-100'
                  : isWeak
                  ? 'border-amber-400/75 bg-[#291e09]/90 text-amber-100'
                  : 'border-emerald-400/70 bg-[#0b231b]/90 text-emerald-100';
                return (
                  <div
                    key={tag.id}
                    style={{ left: `${tag.x}px`, top: `${tag.y}px` }}
                    className={`absolute -translate-x-1/2 -translate-y-full rounded border px-1.5 py-0.5 text-[9px] font-mono tabular-nums shadow-md whitespace-nowrap ${borderColor}`}
                  >
                    <span className="font-semibold">
                      {tag.id
                        .replace('rover-', 'R')
                        .replace('scout-', 'S')
                        .replace('pest-', 'P')
                        .replace('aqua-', 'AQ')
                        .replace('cargo-', 'CG')}
                      {tag.isSupervisory ? '★' : ''}
                    </span>{' '}
                    {tag.online ? (
                      <span>
                        {tag.rssi !== undefined ? `${tag.rssi}dBm` : 'OK'}
                        {tag.snr !== undefined ? ` · ${tag.snr}dB` : ''}
                        {tag.linkMode === 'mesh' && tag.nextHop
                          ? ` ↳${tag.nextHop
                              .replace('rover-', 'R')
                              .replace('scout-', 'S')
                              .replace('pest-', 'P')
                              .replace('aqua-', 'AQ')
                              .replace('cargo-', 'CG')}`
                          : ''}
                      </span>
                    ) : (
                      <span>OFFLINE</span>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <FleetNetworkPanel
            open={fleetPanelOpen}
            onClose={() => setFleetPanelOpen(false)}
            onSnapshot={handleFleetSnapshot}
            show3DLabels={show3DTopologyLabels}
            onToggle3DLabels={() => setShow3DTopologyLabels((v) => !v)}
            externalSimulator={fleetSimRef.current}
          />

          {neighborPanelOpen && (
            <section
              aria-label="Neighboring Manual Farms and Crop Protection"
              className={`pointer-events-auto absolute bottom-24 z-20 w-[min(390px,calc(100vw-2rem))] rounded-xl border border-white/15 bg-[#111917]/95 p-3.5 text-white shadow-2xl space-y-3 ${
                rightPanelOpen
                  ? panelExpanded
                    ? 'right-4 lg:right-[444px]'
                    : 'right-4 lg:right-[364px]'
                  : 'right-4'
              }`}
            >
              <div className="flex items-start justify-between gap-2 border-b border-white/10 pb-2.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                    <Users className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                    <span>Neighboring Manual Farms</span>
                  </div>
                  <p className="text-[10.5px] text-slate-300 mt-0.5 font-mono tabular-nums">
                    {NEIGHBOR_FARMS.length} manual homesteads · {neighborFarmsSnap.totals.totalSnatchedCrops} snatched · {neighborFarmsSnap.totals.totalDamagedCrops} damaged · {neighborFarmsSnap.totals.totalDeterred} chased
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setNeighborPanelOpen(false)}
                  aria-label="Close Neighbor Farms panel"
                  className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleTriggerNeighborRaid}
                  className="px-2.5 py-1.5 rounded-md bg-amber-400 hover:bg-amber-300 text-[#1c1608] text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  Trigger Crop Raid
                </button>
                <button
                  type="button"
                  onClick={handleDeterAllNeighbors}
                  className="px-2.5 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  Chase Intruder
                </button>
                <button
                  type="button"
                  onClick={() => setNeighborRaidsEnabled((v) => !v)}
                  className={`px-2.5 py-1.5 rounded-md border text-[11px] font-medium cursor-pointer whitespace-nowrap shrink-0 ${
                    neighborRaidsEnabled
                      ? 'border-rose-400/50 bg-rose-500/15 text-rose-200'
                      : 'border-white/15 bg-white/5 text-slate-300 hover:text-white'
                  }`}
                >
                  {neighborRaidsEnabled ? 'Auto Raids: On' : 'Auto Raids: Off'}
                </button>
              </div>

              <div className="space-y-1.5 max-h-40 overflow-y-auto pr-0.5">
                {NEIGHBOR_FARMS.map((farm) => {
                  const farmFarmers = neighborFarmsSnap.farmers.filter((f) => f.farmId === farm.id);
                  const activeIntruder = farmFarmers.some((f) => f.insideOurEstate);
                  return (
                    <div
                      key={farm.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/4 px-2.5 py-2 text-[11px]"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-white truncate">
                          {farm.farmName}
                          {activeIntruder && (
                            <span className="ml-1.5 text-[10px] font-mono text-rose-300">TRESPASSING</span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {farm.farmerNames.join(' & ')} · {farm.cropFocus} · {farm.farmingStyle}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => focusNeighborFarm(farm)}
                        className="px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-slate-100 text-[10.5px] font-medium cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Focus
                      </button>
                    </div>
                  );
                })}
              </div>

              {neighborFarmsSnap.farmers.length > 0 && (
                <div className="border-t border-white/10 pt-2 space-y-1 max-h-32 overflow-y-auto">
                  {neighborFarmsSnap.farmers.map((f) => {
                    const stateLabel =
                      f.state === 'working_own_farm'
                        ? 'Tending own plot'
                        : f.state === 'approaching_border'
                        ? `Sneaking -> ${f.targetFieldId ?? 'border'}`
                        : f.state === 'snatching_crop'
                        ? `Snatching crop (${f.targetFieldId ?? 'plot'})`
                        : f.state === 'damaging_crop'
                        ? `Damaging beds (${f.targetFieldId ?? 'plot'})`
                        : f.state === 'fleeing'
                        ? 'Fleeing rover patrol'
                        : 'Returning home';
                    const stateColor =
                      f.state === 'snatching_crop' || f.state === 'damaging_crop'
                        ? 'text-rose-300 font-semibold'
                        : f.state === 'approaching_border'
                        ? 'text-amber-300'
                        : f.state === 'fleeing'
                        ? 'text-emerald-300'
                        : 'text-slate-300';
                    return (
                      <div
                        key={f.id}
                        className="flex items-center justify-between gap-2 text-[10.5px] font-mono tabular-nums"
                      >
                        <span className="text-slate-200 truncate">
                          {f.name} · {f.farmName.split(' ')[0]}
                        </span>
                        <span className={`shrink-0 ${stateColor}`}>{stateLabel}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          <ControlRoomConsole
            open={inControlRoom}
            snapshot={fleetLiveSnap}
            selectedField={selectedRoomField}
            onSelectField={handleRoomSelectField}
            selectedBotId={selectedRoomBotId}
            onSelectBot={handleRoomSelectBot}
            roomViewMode={roomViewMode}
            onChangeRoomViewMode={handleRoomChangeViewMode}
            onCommandBot={handleRoomCommandBot}
            onSetTool={handleRoomSetTool}
            onManualInput={handleRoomManualInput}
            onExitRoom={exitControlRoom}
          />
        </>
      )}

      {/* Graceful WebGL fallback if unavailable */}
      {webglError && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#111917] text-white p-6">
          <div className="max-w-md rounded-xl border border-white/15 bg-[#18221e] p-6 text-center shadow-2xl space-y-4">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-amber-500/15 border border-amber-400/30 text-amber-300">
              <Box className="w-5 h-5" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-semibold text-white">3D Viewport Unavailable</h2>
              <p className="text-sm text-slate-300 leading-relaxed">{webglError}</p>
            </div>
            {(onOpenNavigation || onOpenControlCenter) && (
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                {onOpenNavigation && (
                  <button
                    type="button"
                    onClick={onOpenNavigation}
                    className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-white transition-colors cursor-pointer"
                  >
                    Open Engineering Lab
                  </button>
                )}
                {onOpenControlCenter && (
                  <button
                    type="button"
                    onClick={onOpenControlCenter}
                    className="rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 px-3.5 py-2 text-xs font-semibold text-slate-100 transition-colors cursor-pointer"
                  >
                    Open Control Center
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Left stack above already renders OBSTACLE_HOLD halt alert cleanly without overlapping Event Console or LiDAR Radar */}

      {/* Unified inspector: camera sensors, field configuration, collision diagnostics, specifications, and analytics */}
      {!webglError && (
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
      )}

      {/* Rover Customization Drawer (Workshop + Field): chassis skins, LiDAR mounts, laser wavelength colors */}
      {!webglError && (
      <RoverCustomizationPanel
        open={customPanelOpen}
        customization={customization}
        activeTool={selectedTool}
        laserModuleInstalled={installedSet.has('estop_tool')}
        laserPreviewActive={laserPreviewActive}
        onChangeCustomization={handleChangeCustomization}
        onSelectLaserTool={() => setSelectedTool('laser')}
        onTriggerLaserPreview={handleTriggerLaserPreview}
        onResetDefaults={handleResetCustomization}
        onClose={() => setCustomPanelOpen(false)}
      />
      )}

      {/* Laser Optics Calibration Overlay (Workshop + Field): pulse duration, focal depth, beam divergence */}
      {!webglError && (
      <LaserCalibrationOverlay
        open={laserCalOpen}
        calibration={laserCalibration}
        laserColorId={customization.laserColor}
        activeTool={selectedTool}
        laserModuleInstalled={installedSet.has('estop_tool')}
        laserPreviewActive={laserPreviewActive}
        onChangeCalibration={handleChangeLaserCalibration}
        onSelectLaserTool={() => setSelectedTool('laser')}
        onTriggerCalibrationPulse={handleTriggerLaserPreview}
        onResetDefaults={handleResetLaserCalibration}
        onClose={() => setLaserCalOpen(false)}
      />
      )}

      {/* Field Weather & Soil Traction Overlay Drawer */}
      {!webglError && phase === 'field' && (
      <RoverWeatherOverlayPanel
        open={weatherPanelOpen}
        weatherConfig={weatherConfig}
        soilMoisturePct={soilMoisture}
        soilCompactionPct={soilCompaction}
        onChangeWeather={handleChangeWeather}
        onChangeSoil={updateSoilProfile}
        onClose={() => setWeatherPanelOpen(false)}
      />
      )}

      {/* Mission Complete Summary Overlay (only when DONE) */}
      {!webglError && phase === 'field' && hud.roverState === 'DONE' && (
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
      {!webglError && (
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
        <div className="max-h-[min(56vh,460px)] overflow-y-auto overscroll-contain rounded-xl bg-[#111917]/94 border border-white/14 p-3 text-white shadow-2xl space-y-2.5 md:max-h-none md:overflow-visible">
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
                        setCustomPanelOpen(false);
                        setLaserCalOpen(false);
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
                    onClick={toggleCustomPanel}
                    aria-pressed={customPanelOpen}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                      customPanelOpen
                        ? 'bg-emerald-600/30 border border-emerald-400/50 text-emerald-200'
                        : 'bg-white/10 hover:bg-white/15 text-slate-200'
                    }`}
                    title="Customize rover chassis skins, LiDAR sensor mounts, and laser color"
                  >
                    <Palette className="w-3.5 h-3.5" />
                    <span>Customize</span>
                  </button>

                  <button
                    type="button"
                    onClick={toggleLaserCalPanel}
                    aria-pressed={laserCalOpen}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                      laserCalOpen
                        ? 'bg-amber-500/30 border border-amber-400/60 text-amber-200'
                        : 'bg-white/10 hover:bg-white/15 text-slate-200'
                    }`}
                    title="Open Laser Optics Calibration overlay (pulse duration, focal depth, divergence)"
                  >
                    <Crosshair className="w-3.5 h-3.5" />
                    <span>Laser Cal</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (rightPanelOpen && rightPanelTab === 'analytics') {
                        setRightPanelOpen(false);
                      } else {
                        setCustomPanelOpen(false);
                        setLaserCalOpen(false);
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
                    onClick={() =>
                      setRightPanelOpen((o) => {
                        const next = !o;
                        if (next) {
                          setCustomPanelOpen(false);
                          setLaserCalOpen(false);
                        }
                        return next;
                      })
                    }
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
              <details className="rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs text-slate-200">
                <summary className="cursor-pointer font-semibold text-emerald-200">Harvest requirements</summary>
                <p className="mt-1 leading-5">Clear at least half the weeds and keep at least 80% of crops safe. Harvest the plot for one crate, then sell it at the market for Farm Coins. Autonomous missions harvest automatically at the end of the route.</p>
              </details>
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
                        if (!soundEngine.isMuted()) soundEngine.unlock();
                        if (hud.roverState === 'ESTOP') {
                          engineRef.current.recoverFromEstop();
                          soundEngine.playEstopClear();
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
                      className="max-w-[165px] bg-transparent text-xs font-medium text-white outline-none cursor-pointer truncate"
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
                    onClick={toggleCustomPanel}
                    aria-pressed={customPanelOpen}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                      customPanelOpen
                        ? 'bg-emerald-600/30 border border-emerald-400/50 text-emerald-200'
                        : 'bg-white/10 hover:bg-white/15 text-slate-200'
                    }`}
                    title="Customize rover chassis skins, LiDAR sensor mounts, and laser color"
                  >
                    <Palette className="w-3.5 h-3.5" />
                    <span>Customize</span>
                  </button>

                  <button
                    type="button"
                    onClick={toggleLaserCalPanel}
                    aria-pressed={laserCalOpen}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                      laserCalOpen
                        ? 'bg-amber-500/30 border border-amber-400/60 text-amber-200'
                        : 'bg-white/10 hover:bg-white/15 text-slate-200'
                    }`}
                    title="Calibrate laser pulse duration, focal depth, and beam divergence angle (O)"
                  >
                    <Crosshair className="w-3.5 h-3.5" />
                    <span>Laser Cal</span>
                  </button>

                  <button
                    type="button"
                    onClick={toggleWeatherPanel}
                    aria-pressed={weatherPanelOpen}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                      weatherPanelOpen
                        ? 'bg-sky-500/30 border border-sky-400/60 text-sky-200'
                        : 'bg-white/10 hover:bg-white/15 text-slate-200'
                    }`}
                    title="Configure simulated rain, wind gusts, and soil traction physics"
                  >
                    <CloudRain className="w-3.5 h-3.5" />
                    <span>Weather</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (rightPanelOpen && rightPanelTab === 'analytics') {
                        setRightPanelOpen(false);
                      } else {
                        setCustomPanelOpen(false);
                        setLaserCalOpen(false);
                        setWeatherPanelOpen(false);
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
                        setCustomPanelOpen(false);
                        setLaserCalOpen(false);
                        setWeatherPanelOpen(false);
                        setRightPanelOpen(true);
                        setRightPanelTab('camera');
                      }
                    }}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                      rightPanelOpen && rightPanelTab === 'camera'
                        ? 'bg-emerald-600/30 border border-emerald-400/50 text-emerald-200'
                        : 'bg-white/10 hover:bg-white/15 text-slate-200'
                    }`}
                    title="Toggle Live Camera panel (I)"
                  >
                    <PanelRight className="w-3.5 h-3.5" />
                    <span>Camera</span>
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

              {/* Shared touch, mouse, and keyboard drive actions */}
              {controlMode !== 'auto' && (
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pt-2 border-t border-white/10 text-xs [padding-bottom:env(safe-area-inset-bottom)]">
                  <div role="group" aria-label="Rover driving controls" className="flex items-center gap-3">
                    <div className="grid grid-cols-3 gap-1.5" style={{ touchAction: 'none' }}>
                      <span />
                      <button type="button" aria-label="Drive forward" aria-keyshortcuts="W ArrowUp" onPointerDown={holdManualControl('forward', true)} onPointerUp={holdManualControl('forward', false)} onPointerCancel={holdManualControl('forward', false)} onLostPointerCapture={() => setManualKey('forward', false)} className="h-11 w-11 sm:h-10 sm:w-10 rounded-lg border border-white/15 bg-white/10 active:bg-emerald-600 text-white text-lg font-bold touch-none select-none">▲</button>
                      <span />
                      <button type="button" aria-label="Steer left" aria-keyshortcuts="A ArrowLeft" onPointerDown={holdManualControl('left', true)} onPointerUp={holdManualControl('left', false)} onPointerCancel={holdManualControl('left', false)} onLostPointerCapture={() => setManualKey('left', false)} className="h-11 w-11 sm:h-10 sm:w-10 rounded-lg border border-white/15 bg-white/10 active:bg-emerald-600 text-white text-lg font-bold touch-none select-none">◀</button>
                      <button type="button" aria-label="Drive backward" aria-keyshortcuts="S ArrowDown" onPointerDown={holdManualControl('backward', true)} onPointerUp={holdManualControl('backward', false)} onPointerCancel={holdManualControl('backward', false)} onLostPointerCapture={() => setManualKey('backward', false)} className="h-11 w-11 sm:h-10 sm:w-10 rounded-lg border border-white/15 bg-white/10 active:bg-emerald-600 text-white text-lg font-bold touch-none select-none">▼</button>
                      <button type="button" aria-label="Steer right" aria-keyshortcuts="D ArrowRight" onPointerDown={holdManualControl('right', true)} onPointerUp={holdManualControl('right', false)} onPointerCancel={holdManualControl('right', false)} onLostPointerCapture={() => setManualKey('right', false)} className="h-11 w-11 sm:h-10 sm:w-10 rounded-lg border border-white/15 bg-white/10 active:bg-emerald-600 text-white text-lg font-bold touch-none select-none">▶</button>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <button type="button" aria-label={`Use ${selectedTool} tool`} aria-keyshortcuts="F" onPointerDown={holdManualControl('fire', true)} onPointerUp={holdManualControl('fire', false)} onPointerCancel={holdManualControl('fire', false)} onLostPointerCapture={() => setManualKey('fire', false)} className="min-h-11 px-3 rounded-lg bg-orange-600 active:bg-orange-500 text-white font-semibold touch-none select-none flex items-center gap-1.5">
                        <Flame className="w-4 h-4" /> <span>Use tool</span>
                      </button>
                      <button type="button" onClick={toggleEmergencyStop} aria-label={hud.roverState === 'ESTOP' ? 'Recover emergency stop' : 'Emergency stop rover'} className={`min-h-11 px-3 rounded-lg font-semibold border flex items-center gap-1.5 ${hud.roverState === 'ESTOP' ? 'bg-amber-500 text-slate-950 border-amber-300' : 'bg-red-950/80 text-red-100 border-red-400/50'}`}>
                        <ShieldAlert className="w-4 h-4" /> <span>{hud.roverState === 'ESTOP' ? 'Recover' : 'E-stop'}</span>
                      </button>
                    </div>
                  </div>
                  <div className="hidden md:flex items-center gap-1.5">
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
                        aria-label={label}
                        onPointerDown={holdManualControl(k, true)}
                        onPointerUp={holdManualControl(k, false)}
                        onPointerCancel={holdManualControl(k, false)}
                        onLostPointerCapture={() => setManualKey(k, false)}
                        className="min-h-11 px-2.5 rounded-md bg-white/10 active:bg-emerald-600 text-slate-100 font-medium cursor-pointer whitespace-nowrap touch-none select-none"
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <span className="basis-full text-[11px] text-slate-400">
                    Hold to drive · WASD or arrows · Fire selected tool · Space for E-stop
                    <span className="ml-2">· Standard gamepad: left stick, A tool, B E-stop</span>
                    {gamepadName && <span role="status" className={`ml-2 inline-flex items-center gap-1 ${gamepadStandardMapping ? 'text-emerald-300' : 'text-amber-300'}`}><Gamepad2 className="h-3 w-3" />{gamepadName.slice(0, 28)} · {gamepadStandardMapping ? 'connected' : 'layout unsupported'}</span>}
                  </span>
                </div>
              )}
            </>
          )}
        </div>
      </div>
      )}

      {audioMixerModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Audio Effects Synthesizer and Mixer"
          onClick={(e) => {
            if (e.target === e.currentTarget) setAudioMixerModalOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-[2px] p-4"
        >
          <div className="w-full max-w-5xl max-h-[90vh] overflow-y-auto">
            <AudioEffectsMixerPanel
              variant="modal"
              onClose={() => setAudioMixerModalOpen(false)}
              onLogEvent={onLogRef.current}
            />
          </div>
        </div>
      )}
    </div>
  );
};
