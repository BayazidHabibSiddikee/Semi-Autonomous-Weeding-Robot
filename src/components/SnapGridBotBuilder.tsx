import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  AlertTriangle,
  Box,
  CheckCircle2,
  Coins,
  Copy,
  Eraser,
  Hammer,
  Play,
  Plus,
  RotateCcw,
  RotateCw,
  Save,
  ShieldCheck,
  Square,
  Undo2,
} from 'lucide-react';
import { computeEffectiveEnvironment } from '../game/farmCareerCatalog';
import {
  GRID_CELL_SIZE_M,
  SNAP_GRID_CHASSIS_PRESETS,
  SNAP_GRID_PART_CATALOG,
  SNAP_GRID_PART_LIST,
  SnapGridBlock,
  SnapGridChassisPreset,
  SnapGridPartCategory,
  SnapGridPartId,
  canSnapAtCell,
  createStarterSnapGridBlocks,
  solveSnapGridEngineering,
} from '../game/snapGridBuilderEngine';
import { buildSnapGridRoverThreeGroup, SnapGridRigMeshHandle } from '../game/snapGridRigMesh';
import { SavedBotDesign, careerEconomyStore } from '../services/careerEconomyService';

interface Props {
  onLogEvent?: (msg: string) => void;
  onOpenLogicStudio?: () => void;
  onDeployToFarmWorld?: () => void;
}

const CATEGORIES: SnapGridPartCategory[] = [
  'Structure',
  'Axles & Hinges',
  'Wheels & Tracks',
  'Power & Compute',
  'Sensors & Vision',
  'Agri Tools',
];

export const SnapGridBotBuilder: React.FC<Props> = ({
  onLogEvent,
  onOpenLogicStudio,
  onDeployToFarmWorld,
}) => {
  const [snap, setSnap] = useState(() => careerEconomyStore.getSnapshot());
  useEffect(() => careerEconomyStore.subscribe(() => setSnap(careerEconomyStore.getSnapshot())), []);

  const activeDesign = snap.activeDesign;
  const [blocks, setBlocks] = useState<SnapGridBlock[]>(() => activeDesign.blocks);
  const [designName, setDesignName] = useState<string>(() => activeDesign.name);
  const [selectedPartId, setSelectedPartId] = useState<SnapGridPartId>('frame_beam_1u');
  const [activeCategory, setActiveCategory] = useState<SnapGridPartCategory>('Structure');
  const [toolMode, setToolMode] = useState<'place' | 'erase'>('place');
  const [rotY90, setRotY90] = useState<0 | 1 | 2 | 3>(0);
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);
  const [testDriveSpin, setTestDriveSpin] = useState<boolean>(false);
  const [undoStack, setUndoStack] = useState<SnapGridBlock[][]>([]);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [pendingPresetUnlock, setPendingPresetUnlock] = useState<{
    preset: SnapGridChassisPreset;
    missingParts: SnapGridPartId[];
    totalCostFc: number;
  } | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  // Keep local editor synchronized when user switches SavedBotDesign from selector
  const loadedDesignIdRef = useRef<string>(activeDesign.designId);
  useEffect(() => {
    if (loadedDesignIdRef.current !== activeDesign.designId) {
      loadedDesignIdRef.current = activeDesign.designId;
      setBlocks(activeDesign.blocks);
      setDesignName(activeDesign.name);
      setUndoStack([]);
      setSelectedBlockId(null);
    }
  }, [activeDesign.designId, activeDesign.blocks, activeDesign.name]);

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

  const report = useMemo(
    () => solveSnapGridEngineering(blocks, envPhysics),
    [blocks, envPhysics]
  );

  const disconnectedSet = useMemo(
    () => new Set(report.disconnectedBlockIds),
    [report.disconnectedBlockIds]
  );

  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rigHandleRef = useRef<SnapGridRigMeshHandle | null>(null);
  const ghostMeshRef = useRef<THREE.Mesh | null>(null);
  const comMarkerRef = useRef<THREE.Mesh | null>(null);

  const blocksRef = useRef(blocks);
  blocksRef.current = blocks;
  const toolModeRef = useRef(toolMode);
  toolModeRef.current = toolMode;
  const selectedPartRef = useRef(selectedPartId);
  selectedPartRef.current = selectedPartId;
  const rotY90Ref = useRef(rotY90);
  rotY90Ref.current = rotY90;
  const testDriveRef = useRef(testDriveSpin);
  testDriveRef.current = testDriveSpin;
  const unlockedSetRef = useRef(new Set<SnapGridPartId>(snap.career.unlockedParts));
  unlockedSetRef.current = new Set(snap.career.unlockedParts);

  const showToast = useCallback((kind: 'ok' | 'err', text: string) => {
    setFeedback({ kind, text });
    window.setTimeout(() => {
      setFeedback((cur) => (cur?.text === text ? null : cur));
    }, 3200);
  }, []);

  const commitBlocks = useCallback((nextBlocks: SnapGridBlock[]) => {
    setUndoStack((prev) => [...prev.slice(-24), blocksRef.current]);
    setBlocks(nextBlocks);
  }, []);

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setBlocks(last);
      return prev.slice(0, -1);
    });
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key.toLowerCase() === 'r') {
        setRotY90((r) => ((r + 1) % 4) as 0 | 1 | 2 | 3);
      } else if (e.key.toLowerCase() === 'x') {
        setToolMode((m) => (m === 'place' ? 'erase' : 'place'));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Rebuild 3D snap-grid blocks mesh when blocks or selection changes
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (rigHandleRef.current) {
      scene.remove(rigHandleRef.current.group);
      rigHandleRef.current.dispose();
      rigHandleRef.current = null;
    }
    const built = buildSnapGridRoverThreeGroup(blocks, {
      unitScale: 1,
      selectedBlockId,
      disconnectedIds: disconnectedSet,
    });
    scene.add(built.group);
    rigHandleRef.current = built;

    if (comMarkerRef.current) {
      const minGy = blocks.reduce((acc, b) => Math.min(acc, b.gy), 0);
      const lift = Math.max(0.06, -(minGy - 0.5) * GRID_CELL_SIZE_M + 0.02);
      comMarkerRef.current.position.set(
        report.centerOfMassGrid.x * GRID_CELL_SIZE_M,
        report.centerOfMassGrid.y * GRID_CELL_SIZE_M + lift,
        report.centerOfMassGrid.z * GRID_CELL_SIZE_M
      );
    }
  }, [blocks, selectedBlockId, disconnectedSet, report.centerOfMassGrid]);

  // Mount Three.js 3D Snap-Grid Scene
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    } catch {
      setWebglError('WebGL2 context unavailable for 3D Snap-Grid viewport.');
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.setSize(mount.clientWidth || 680, mount.clientHeight || 480);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x101720);
    sceneRef.current = scene;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x1e293b, 0.9);
    const key = new THREE.DirectionalLight(0xfffbeb, 2.0);
    key.position.set(2.5, 4.2, 2.8);
    key.castShadow = true;
    scene.add(hemi, key);

    const gridHelper = new THREE.GridHelper(GRID_CELL_SIZE_M * 12, 12, 0x38bdf8, 0x1e293b);
    scene.add(gridHelper);

    const floorGeo = new THREE.PlaneGeometry(GRID_CELL_SIZE_M * 14, GRID_CELL_SIZE_M * 14);
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x0b1118, roughness: 0.92 });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.002;
    floor.receiveShadow = true;
    scene.add(floor);

    const ghostGeo = new THREE.BoxGeometry(
      GRID_CELL_SIZE_M * 0.94,
      GRID_CELL_SIZE_M * 0.94,
      GRID_CELL_SIZE_M * 0.94
    );
    const ghostMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const ghostMesh = new THREE.Mesh(ghostGeo, ghostMat);
    ghostMesh.visible = false;
    scene.add(ghostMesh);
    ghostMeshRef.current = ghostMesh;

    const comGeo = new THREE.OctahedronGeometry(0.045, 1);
    const comMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, wireframe: true });
    const comMarker = new THREE.Mesh(comGeo, comMat);
    scene.add(comMarker);
    comMarkerRef.current = comMarker;

    const initialBuilt = buildSnapGridRoverThreeGroup(blocksRef.current, { unitScale: 1 });
    scene.add(initialBuilt.group);
    rigHandleRef.current = initialBuilt;

    const camera = new THREE.PerspectiveCamera(
      44,
      (mount.clientWidth || 680) / (mount.clientHeight || 480),
      0.05,
      30
    );
    camera.position.set(1.65, 1.25, 1.85);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.target.set(0, 0.32, 0);
    controls.minDistance = 0.65;
    controls.maxDistance = 5.5;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.update();

    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const ptrNdc = new THREE.Vector2();
    const hitQuat = new THREE.Quaternion();
    const localNormal = new THREE.Vector3();
    let pointerDownXY: { x: number; y: number } | null = null;
    let hoverTarget: {
      blockId: string;
      gx: number;
      gy: number;
      gz: number;
      snapX: number;
      snapY: number;
      snapZ: number;
      validSnap: boolean;
    } | null = null;

    const updateHover = (ev: PointerEvent) => {
      const rig = rigHandleRef.current;
      if (!rig) return;
      const rect = renderer.domElement.getBoundingClientRect();
      ptrNdc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      ptrNdc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ptrNdc, camera);
      const hits = raycaster.intersectObjects(rig.hitboxes, false);
      if (hits.length === 0) {
        hoverTarget = null;
        ghostMesh.visible = false;
        renderer.domElement.style.cursor = 'grab';
        return;
      }

      const h = hits[0];
      const { blockId, gx, gy, gz } = h.object.userData as {
        blockId: string;
        gx: number;
        gy: number;
        gz: number;
      };

      let dx = 0;
      let dy = 1;
      let dz = 0;
      if (h.face) {
        h.object.getWorldQuaternion(hitQuat);
        localNormal.copy(h.face.normal).applyQuaternion(hitQuat);
        const ax = Math.abs(localNormal.x);
        const ay = Math.abs(localNormal.y);
        const az = Math.abs(localNormal.z);
        if (ax >= ay && ax >= az) {
          dx = localNormal.x >= 0 ? 1 : -1;
          dy = 0;
          dz = 0;
        } else if (ay >= ax && ay >= az) {
          dx = 0;
          dy = localNormal.y >= 0 ? 1 : -1;
          dz = 0;
        } else {
          dx = 0;
          dy = 0;
          dz = localNormal.z >= 0 ? 1 : -1;
        }
      }

      const sx = gx + dx;
      const sy = gy + dy;
      const sz = gz + dz;
      const snapCheck = canSnapAtCell(blocksRef.current, sx, sy, sz);
      hoverTarget = { blockId, gx, gy, gz, snapX: sx, snapY: sy, snapZ: sz, validSnap: snapCheck.ok };

      const minGy = blocksRef.current.reduce((acc, b) => Math.min(acc, b.gy), 0);
      const yLift = Math.max(0.06, -(minGy - 0.5) * GRID_CELL_SIZE_M + 0.02);

      if (toolModeRef.current === 'erase') {
        ghostMesh.position.set(gx * GRID_CELL_SIZE_M, gy * GRID_CELL_SIZE_M + yLift, gz * GRID_CELL_SIZE_M);
        ghostMat.color.setHex(0xf43f5e);
        ghostMesh.visible = true;
      } else {
        ghostMesh.position.set(sx * GRID_CELL_SIZE_M, sy * GRID_CELL_SIZE_M + yLift, sz * GRID_CELL_SIZE_M);
        ghostMat.color.setHex(snapCheck.ok ? 0x10b981 : 0xf43f5e);
        ghostMesh.visible = true;
      }
      renderer.domElement.style.cursor = 'crosshair';
    };

    const onPointerDown = (ev: PointerEvent) => {
      pointerDownXY = { x: ev.clientX, y: ev.clientY };
    };
    const onPointerMove = (ev: PointerEvent) => {
      updateHover(ev);
    };
    const onPointerUp = (ev: PointerEvent) => {
      if (!pointerDownXY) return;
      const moved = Math.hypot(ev.clientX - pointerDownXY.x, ev.clientY - pointerDownXY.y);
      pointerDownXY = null;
      if (moved > 6) return;
      updateHover(ev);
      if (!hoverTarget) return;

      const curBlocks = blocksRef.current;
      if (toolModeRef.current === 'erase' || ev.shiftKey) {
        if (curBlocks.length <= 1) {
          showToast('err', 'Keep at least 1 core block on the build grid.');
          return;
        }
        const remaining = curBlocks.filter((b) => b.id !== hoverTarget!.blockId);
        commitBlocks(remaining);
        setSelectedBlockId(null);
        return;
      }

      const partId = selectedPartRef.current;
      if (!unlockedSetRef.current.has(partId)) {
        const spec = SNAP_GRID_PART_CATALOG[partId];
        showToast('err', `Unlock ${spec.shortName} (${spec.costFc} FC) in the parts list first.`);
        return;
      }
      if (!hoverTarget.validSnap) {
        const res = canSnapAtCell(curBlocks, hoverTarget.snapX, hoverTarget.snapY, hoverTarget.snapZ);
        showToast('err', res.reason ?? 'Cannot snap block here.');
        return;
      }

      const nextBlk: SnapGridBlock = {
        id: `blk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
        partId,
        gx: hoverTarget.snapX,
        gy: hoverTarget.snapY,
        gz: hoverTarget.snapZ,
        rotY90: rotY90Ref.current,
      };
      commitBlocks([...curBlocks, nextBlk]);
      setSelectedBlockId(nextBlk.id);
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
    let rafId = 0;
    let simT = 0;
    const animate = () => {
      if (disposed) return;
      simT += 0.016;
      if (testDriveRef.current && rigHandleRef.current) {
        const rig = rigHandleRef.current;
        rig.wheelMeshes.forEach((w) => {
          w.rotation.x += 0.09;
        });
        rig.trackLeftMeshes.forEach((t) => {
          t.rotation.x += 0.085;
        });
        rig.trackRightMeshes.forEach((t) => {
          t.rotation.x += 0.085;
        });
        rig.steeringPivotMeshes.forEach((s) => {
          s.rotation.y = Math.sin(simT * 2.1) * 0.45;
        });
        rig.hingePivotMeshes.forEach((h) => {
          h.rotation.x = Math.sin(simT * 1.6) * 0.35;
        });
        rig.armShoulderMeshes.forEach((s) => {
          s.rotation.x = -0.35 + Math.sin(simT * 1.5) * 0.38;
        });
        rig.armElbowMeshes.forEach((e) => {
          e.rotation.x = 0.25 + Math.cos(simT * 1.8) * 0.36;
        });
        rig.wristPivotMeshes.forEach((w) => {
          w.rotation.z = Math.sin(simT * 2.2) * 0.55;
        });
        rig.prismaticExtendMeshes.forEach((p) => {
          p.position.z = (Math.sin(simT * 1.9) * 0.5 + 0.5) * 0.14;
        });
        rig.effectorJawMeshes.forEach((jaw, idx) => {
          const pinch = (Math.sin(simT * 3.4) * 0.5 + 0.5) * 0.28;
          jaw.rotation.y = idx % 2 === 0 ? pinch : -pinch;
        });
        rig.lidarSpinnerMeshes.forEach((l) => {
          l.rotation.y += 0.14;
        });
      }
      controls.update();
      renderer.render(scene, camera);
      rafId = requestAnimationFrame(animate);
    };
    animate();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      ghostGeo.dispose();
      ghostMat.dispose();
      comGeo.dispose();
      comMat.dispose();
      rigHandleRef.current?.dispose();
      envTex.dispose();
      renderer.dispose();
      sceneRef.current = null;
    };
  }, [commitBlocks, showToast]);

  const handleSaveDesign = useCallback(
    (deployFlag = false): SavedBotDesign => {
      const updated: SavedBotDesign = {
        ...activeDesign,
        name: designName.trim() || activeDesign.name,
        regionTag: snap.career.activeRegion,
        blocks,
        deployedToFarm: deployFlag ? true : activeDesign.deployedToFarm,
      };
      const saved = careerEconomyStore.saveBotDesign(updated);
      showToast(
        'ok',
        deployFlag
          ? `Saved & deployed "${saved.name}" to Farm World!`
          : `Saved "${saved.name}" (${blocks.length} blocks).`
      );
      onLogEvent?.(`[Engineering Lab] Saved snap-grid robot "${saved.name}" (${blocks.length} blocks, ${report.totalMassKg} kg).`);
      return saved;
    },
    [activeDesign, blocks, designName, onLogEvent, report.totalMassKg, showToast, snap.career.activeRegion]
  );

  const handleNewBlank = () => {
    const blankBlocks: SnapGridBlock[] = [
      { id: 'blk_core_0', partId: 'chassis_core_hub', gx: 0, gy: 1, gz: 0, rotY90: 0 },
      { id: 'blk_mcu_0', partId: 'esp32_controller', gx: 0, gy: 2, gz: 0, rotY90: 0 },
    ];
    const created = careerEconomyStore.saveBotDesign({
      ...activeDesign,
      designId: `design_${Date.now().toString(36)}`,
      name: `Custom Rover Mk-${snap.designs.length + 1}`,
      blocks: blankBlocks,
      deployedToFarm: false,
      mechacadReport: null,
      mechacadStatus: 'unverified',
    });
    loadedDesignIdRef.current = created.designId;
    setBlocks(created.blocks);
    setDesignName(created.name);
    setUndoStack([]);
    showToast('ok', `Created blank chassis "${created.name}". Click faces to snap blocks.`);
  };

  const handleDuplicate = () => {
    const dup = careerEconomyStore.duplicateBotDesign(activeDesign.designId);
    if (dup) {
      loadedDesignIdRef.current = dup.designId;
      setBlocks(dup.blocks);
      setDesignName(dup.name);
      showToast('ok', `Duplicated as "${dup.name}".`);
    }
  };

  const handleBuyOrSelectPart = (partId: SnapGridPartId) => {
    const isOwned = snap.career.unlockedParts.includes(partId);
    if (isOwned) {
      setSelectedPartId(partId);
      setToolMode('place');
      return;
    }
    const res = careerEconomyStore.buyPart(partId);
    if (res.ok) {
      setSelectedPartId(partId);
      setToolMode('place');
      const spec = SNAP_GRID_PART_CATALOG[partId];
      showToast('ok', `Unlocked ${spec.shortName} for ${spec.costFc} FC!`);
      onLogEvent?.(`[Market] Unlocked ${spec.name} (-${spec.costFc} FC).`);
    } else {
      showToast('err', res.reason ?? 'Insufficient Farm Coins.');
    }
  };

  const handleApplyPreset = (preset: SnapGridChassisPreset) => {
    const presetBlocks = preset.build();
    const owned = new Set(snap.career.unlockedParts);
    const missingMap = new Set<SnapGridPartId>();
    for (const blk of presetBlocks) {
      if (!owned.has(blk.partId)) {
        missingMap.add(blk.partId);
      }
    }
    const missingParts = Array.from(missingMap);
    if (missingParts.length === 0) {
      commitBlocks(presetBlocks);
      setPendingPresetUnlock(null);
      setSelectedBlockId(null);
      showToast('ok', `Loaded "${preset.label}" chassis preset (${presetBlocks.length} blocks).`);
      return;
    }
    const totalCostFc = missingParts.reduce(
      (sum, pid) => sum + (SNAP_GRID_PART_CATALOG[pid]?.costFc ?? 0),
      0
    );
    setPendingPresetUnlock({ preset, missingParts, totalCostFc });
  };

  const handleUnlockAndApplyPreset = () => {
    if (!pendingPresetUnlock) return;
    if (snap.career.coins < pendingPresetUnlock.totalCostFc) {
      showToast(
        'err',
        `Need ${pendingPresetUnlock.totalCostFc} FC to unlock preset parts (you have ${snap.career.coins} FC).`
      );
      return;
    }
    for (const pid of pendingPresetUnlock.missingParts) {
      const res = careerEconomyStore.buyPart(pid);
      if (!res.ok) {
        showToast('err', res.reason ?? 'Unable to unlock all preset parts.');
        return;
      }
    }
    const built = pendingPresetUnlock.preset.build();
    commitBlocks(built);
    setSelectedBlockId(null);
    showToast(
      'ok',
      `Unlocked ${pendingPresetUnlock.missingParts.length} part(s) (-${pendingPresetUnlock.totalCostFc} FC) & loaded "${pendingPresetUnlock.preset.label}".`
    );
    onLogEvent?.(
      `[Engineering Lab] Unlocked preset "${pendingPresetUnlock.preset.label}" (-${pendingPresetUnlock.totalCostFc} FC).`
    );
    setPendingPresetUnlock(null);
  };

  const partsInCategory = useMemo(
    () => SNAP_GRID_PART_LIST.filter((p) => p.category === activeCategory),
    [activeCategory]
  );

  return (
    <div className="bg-white border border-[#174D36]/15 rounded-xl overflow-hidden shadow-xs flex flex-col">
      {/* Top Toolbar */}
      <div className="px-4 py-3 border-b border-[#174D36]/10 bg-[#F8FAF8] flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#174D36] text-white flex items-center justify-center shrink-0">
            <Box className="w-4 h-4" />
          </div>
          <select
            aria-label="Select saved rover blueprint"
            value={activeDesign.designId}
            onChange={(e) => careerEconomyStore.selectActiveBotDesign(e.target.value)}
            className="text-xs font-medium bg-white border border-slate-200 rounded-md px-2 py-1.5 text-slate-800 max-w-[190px]"
          >
            {snap.designs.map((d) => (
              <option key={d.designId} value={d.designId}>
                {d.name} {d.deployedToFarm ? '(Active)' : ''}
              </option>
            ))}
          </select>
          <input
            aria-label="Active rover design name"
            type="text"
            value={designName}
            onChange={(e) => setDesignName(e.target.value.slice(0, 48))}
            className="text-xs font-semibold text-slate-900 bg-white border border-slate-200 rounded-md px-2.5 py-1.5 min-w-[170px]"
          />
          <span className="text-[11px] font-mono tabular-nums text-slate-600">
            {envPhysics.region.name} · {envPhysics.slopeDeg}° slope · {envPhysics.temperatureC}°C
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <select
            aria-label="Load chassis preset"
            value=""
            onChange={(e) => {
              const preset = SNAP_GRID_CHASSIS_PRESETS.find((p) => p.id === e.target.value);
              if (preset) handleApplyPreset(preset);
            }}
            className="text-xs font-medium bg-white border border-slate-200 rounded-md px-2 py-1.5 text-slate-700"
          >
            <option value="" disabled>
              Load Chassis Preset…
            </option>
            {SNAP_GRID_CHASSIS_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleUndo}
            disabled={undoStack.length === 0}
            className="px-2.5 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-xs font-medium text-slate-700 flex items-center gap-1 cursor-pointer"
          >
            <Undo2 className="w-3.5 h-3.5" />
            <span>Undo</span>
          </button>
          <button
            type="button"
            onClick={handleNewBlank}
            className="px-2.5 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-emerald-700" />
            <span>Blank</span>
          </button>
          <button
            type="button"
            onClick={handleDuplicate}
            className="px-2.5 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Copy</span>
          </button>
          <button
            type="button"
            onClick={() => commitBlocks(createStarterSnapGridBlocks())}
            className="px-2.5 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
          <button
            type="button"
            onClick={() => handleSaveDesign(false)}
            className="px-3 py-1.5 rounded-md border border-[#174D36]/25 bg-white hover:bg-[#EEF6F0] text-xs font-semibold text-[#174D36] flex items-center gap-1 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save</span>
          </button>
          {onOpenLogicStudio && (
            <button
              type="button"
              onClick={() => {
                handleSaveDesign(false);
                onOpenLogicStudio();
              }}
              className="px-3 py-1.5 rounded-md bg-sky-700 hover:bg-sky-600 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              Program Nodes
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              handleSaveDesign(true);
              onDeployToFarmWorld?.();
            }}
            className="px-3 py-1.5 rounded-md bg-[#174D36] hover:bg-[#1f6246] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            Deploy to Farm
          </button>
        </div>
      </div>

      {pendingPresetUnlock && (
        <div className="px-4 py-2.5 bg-amber-50 border-b border-amber-200 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="font-semibold">{pendingPresetUnlock.preset.label}</span> requires{' '}
            {pendingPresetUnlock.missingParts.length} locked component(s):{' '}
            <span className="font-mono">
              {pendingPresetUnlock.missingParts
                .map((pid) => SNAP_GRID_PART_CATALOG[pid]?.shortName ?? pid)
                .join(', ')}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleUnlockAndApplyPreset}
              className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer"
            >
              Unlock Missing Parts (-{pendingPresetUnlock.totalCostFc} FC) &amp; Load
            </button>
            <button
              type="button"
              onClick={() => setPendingPresetUnlock(null)}
              className="px-2 py-1 rounded border border-amber-300 bg-white text-amber-900 font-medium cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {feedback && (
        <div
          className={`px-4 py-2 text-xs font-medium border-b ${
            feedback.kind === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* 3-Column Builder Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[580px]">
        {/* Left: Part Inventory + FC Unlocks */}
        <aside className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-slate-200 bg-[#F8FAF8] p-3 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-800">Modular Block Catalog</span>
            <span className="font-mono tabular-nums text-xs font-semibold text-amber-800 flex items-center gap-1">
              <Coins className="w-3.5 h-3.5 text-amber-600" />
              {snap.career.coins} FC
            </span>
          </div>

          <div className="flex flex-wrap gap-1">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`px-2 py-1 rounded text-[11px] font-medium border cursor-pointer whitespace-nowrap ${
                  activeCategory === cat
                    ? 'border-[#174D36] bg-[#174D36] text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="space-y-1.5 overflow-y-auto max-h-[450px] pr-1">
            {partsInCategory.map((part) => {
              const owned = snap.career.unlockedParts.includes(part.id);
              const selected = selectedPartId === part.id && toolMode === 'place';
              return (
                <div
                  key={part.id}
                  onClick={() => owned && handleBuyOrSelectPart(part.id)}
                  className={`p-2.5 rounded-lg border transition-colors ${
                    selected
                      ? 'border-[#174D36] bg-emerald-50/70'
                      : owned
                      ? 'border-slate-200 bg-white hover:border-slate-300 cursor-pointer'
                      : 'border-amber-200 bg-amber-50/35'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-3 h-3 rounded-sm shrink-0 border border-black/15"
                        style={{ backgroundColor: part.colorHex }}
                      />
                      <span className="text-xs font-semibold text-slate-900 truncate">
                        {part.name}
                      </span>
                    </div>
                    {owned ? (
                      <span className="text-[10px] font-mono font-semibold text-emerald-800 shrink-0">
                        {selected ? 'Active' : 'Owned'}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleBuyOrSelectPart(part.id);
                        }}
                        className="px-2 py-0.5 rounded bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-semibold cursor-pointer shrink-0 whitespace-nowrap"
                      >
                        Buy {part.costFc} FC
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-600 mt-1 leading-snug">{part.description}</p>
                  <div className="mt-1.5 flex items-center gap-2 text-[10px] font-mono tabular-nums text-slate-500">
                    <span>{part.massKg} kg</span>
                    <span>·</span>
                    <span>{part.powerDrawW}W</span>
                    {part.batteryWh && <span>· {part.batteryWh} Wh</span>}
                    {part.torqueNm && <span>· {part.torqueNm} Nm</span>}
                    {part.solarChargeW && <span>· +{part.solarChargeW}W PV</span>}
                  </div>
                </div>
              );
            })}
          </div>
        </aside>

        {/* Center: 3D Snap-Grid Canvas */}
        <div className="lg:col-span-6 relative min-h-[480px] bg-[#101720]">
          <div ref={mountRef} className="absolute inset-0 w-full h-full touch-none" />

          {webglError && (
            <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-white text-xs">
              {webglError}
            </div>
          )}

          {/* Top-left tool prompt */}
          <div className="pointer-events-none absolute top-3 left-3 z-10 rounded-lg border border-white/15 bg-[#0c131c]/90 px-3 py-2 text-white max-w-[75%]">
            <div className="text-[11px] font-semibold text-sky-300">
              {toolMode === 'place'
                ? `Snap Mode: ${SNAP_GRID_PART_CATALOG[selectedPartId].shortName} (${rotY90 * 90}°)`
                : 'Erase Mode: Click any block (or Shift+Click) to remove'}
            </div>
            <div className="text-[10px] text-slate-300">
              Hover a block face to snap orthogonally · Drag to orbit · R to rotate · X to erase
            </div>
          </div>

          {/* Bottom Canvas Controls */}
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 rounded-xl border border-white/15 bg-[#0c131c]/92 px-3 py-1.5 text-white flex flex-wrap items-center gap-2 shadow-xl">
            <button
              type="button"
              onClick={() => setToolMode('place')}
              className={`px-2.5 py-1 rounded text-xs font-medium flex items-center gap-1 cursor-pointer ${
                toolMode === 'place' ? 'bg-emerald-600 text-white' : 'bg-white/10 text-slate-200'
              }`}
            >
              <Hammer className="w-3.5 h-3.5" />
              <span>Snap</span>
            </button>
            <button
              type="button"
              onClick={() => setToolMode('erase')}
              className={`px-2.5 py-1 rounded text-xs font-medium flex items-center gap-1 cursor-pointer ${
                toolMode === 'erase' ? 'bg-rose-600 text-white' : 'bg-white/10 text-slate-200'
              }`}
            >
              <Eraser className="w-3.5 h-3.5" />
              <span>Erase</span>
            </button>
            <button
              type="button"
              onClick={() => setRotY90((r) => ((r + 1) % 4) as 0 | 1 | 2 | 3)}
              className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-xs font-medium flex items-center gap-1 cursor-pointer"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>Rot {rotY90 * 90}°</span>
            </button>
            <button
              type="button"
              onClick={() => setTestDriveSpin((v) => !v)}
              className={`px-2.5 py-1 rounded text-xs font-medium flex items-center gap-1 cursor-pointer ${
                testDriveSpin ? 'bg-sky-500 text-slate-950 font-semibold' : 'bg-white/10 text-slate-200'
              }`}
            >
              {testDriveSpin ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              <span>{testDriveSpin ? 'Stop Rig' : 'Test Joints'}</span>
            </button>
          </div>
        </div>

        {/* Right: Engineering Physics & Compatibility Report */}
        <aside className="lg:col-span-3 border-t lg:border-t-0 lg:border-l border-slate-200 bg-white p-4 space-y-3 overflow-y-auto max-h-[580px]">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600">
              Engineering Analysis
            </h3>
            <span
              className={`text-[11px] font-semibold flex items-center gap-1 ${
                report.warnings.length === 0 ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {report.warnings.length === 0 ? (
                <>
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Field Ready</span>
                </>
              ) : (
                <>
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>{report.warnings.length} Notice(s)</span>
                </>
              )}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
              <div className="text-[10px] text-slate-500">Total Mass</div>
              <div className="font-mono tabular-nums font-bold text-slate-900">
                {report.totalMassKg} kg
              </div>
              <div className="text-[10px] text-slate-500">{report.blockCount} blocks</div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
              <div className="text-[10px] text-slate-500">Roll Stability</div>
              <div
                className={`font-mono tabular-nums font-bold ${
                  report.isStable ? 'text-emerald-800' : 'text-rose-700'
                }`}
              >
                {report.stabilityMarginDeg}°
              </div>
              <div className="text-[10px] text-slate-500">
                CoM ({report.centerOfMassGrid.x}, {report.centerOfMassGrid.y}, {report.centerOfMassGrid.z})
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
              <div className="text-[10px] text-slate-500">Torque Headroom</div>
              <div
                className={`font-mono tabular-nums font-bold ${
                  report.climbingGradeOk ? 'text-emerald-800' : 'text-amber-700'
                }`}
              >
                {report.torqueHeadroomRatio}×
              </div>
              <div className="text-[10px] text-slate-500">
                {report.availableTorqueNm} / {report.requiredTorqueNm} Nm
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
              <div className="text-[10px] text-slate-500">Regional Runtime</div>
              <div className="font-mono tabular-nums font-bold text-slate-900">
                {report.estRuntimeMin} min
              </div>
              <div className="text-[10px] text-slate-500">
                {report.effectiveBatteryWh}Wh @ {report.netPowerDrawW}W
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
              <div className="text-[10px] text-slate-500">Top Speed</div>
              <div className="font-mono tabular-nums font-bold text-slate-900">
                {report.topSpeedMps} m/s
              </div>
              <div className="text-[10px] text-slate-500">
                Traction {Math.round(report.effectiveTraction * 100)}%
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
              <div className="text-[10px] text-slate-500">Tracked &amp; Arm Kinematics</div>
              <div className="font-mono tabular-nums font-bold text-slate-900">
                {report.trackedBaseCount}B / {report.trackCount}T / {report.armDofCount}DOF
              </div>
              <div className="text-[10px] text-slate-500">
                {report.poweredAxleCount}A · +{report.solarChargeW}W PV
              </div>
            </div>
          </div>

          {report.armDofCount > 0 && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-2.5 space-y-1 text-xs">
              <div className="text-[11px] font-semibold text-emerald-950">
                Manipulator Reach &amp; Payload
              </div>
              <div className="grid grid-cols-3 gap-1.5 font-mono tabular-nums text-[11px] text-emerald-900">
                <div>
                  <span className="block text-[9px] text-emerald-700">REACH</span>
                  <strong>{report.armReachM}m</strong>
                </div>
                <div>
                  <span className="block text-[9px] text-emerald-700">PAYLOAD</span>
                  <strong>{report.armPayloadCapacityKg} kg</strong>
                </div>
                <div>
                  <span className="block text-[9px] text-emerald-700">SWEEP</span>
                  <strong>{report.armSweepAreaM2} m²</strong>
                </div>
              </div>
            </div>
          )}

          {/* Installed Hardware Capabilities exposed to Robot Studio */}
          <div className="rounded-lg border border-slate-200 p-2.5 space-y-1.5">
            <div className="text-[11px] font-semibold text-slate-800">
              Installed Capabilities (Exposed to Robot Studio)
            </div>
            <div className="flex flex-wrap gap-1">
              {report.capabilities.length === 0 ? (
                <span className="text-[11px] text-slate-500">No sensors/tools mounted yet.</span>
              ) : (
                report.capabilities.map((cap) => (
                  <span
                    key={cap}
                    className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[10px] font-mono font-semibold text-emerald-900"
                  >
                    {cap}
                  </span>
                ))
              )}
            </div>
          </div>

          {/* Engineering Warnings */}
          <div className="space-y-1.5">
            {report.warnings.length === 0 ? (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-2.5 text-xs text-emerald-900 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <span>
                  All blocks snapped cleanly and drivetrain handles {envPhysics.region.name} terrain.
                </span>
              </div>
            ) : (
              report.warnings.map((w, idx) => (
                <div
                  key={idx}
                  className="rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-[11px] text-amber-950 flex items-start gap-2"
                >
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                  <span>{w}</span>
                </div>
              ))
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
