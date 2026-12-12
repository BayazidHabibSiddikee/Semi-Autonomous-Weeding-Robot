import * as THREE from 'three';
import {
  BOT_ARCHETYPES,
  BotArchetypeId,
  CAD_FINISH_PALETTE,
  CadBotBlueprint,
  CadRenderMode,
  blueprintToWeedingHwConfig,
} from './cadBotCatalog';
import { buildRoverRig, RoverRig } from './roverModelBuilder';
import { canInstallPart, getNextInstallablePart, ROVER_PARTS } from './roverPartsCatalog';
import { ProceduralTexturePack } from './textures';
import { PartId } from './types';

export interface CadRigHandle {
  archetype: BotArchetypeId;
  root: THREE.Group;
  hitboxes: THREE.Mesh[];
  featureIds: string[];
  weedingRig: RoverRig | null;
  applyBlueprint: (bp: CadBotBlueprint) => void;
  setRenderMode: (mode: CadRenderMode) => void;
  setVisibilityState: (hiddenIds: Set<string>, enabledWeedingParts: Set<PartId>) => void;
  stepSimulation: (params: {
    explodeFactor: number;
    dt: number;
    elapsed: number;
    spinDrive: boolean;
    testPayload: boolean;
    enabledWeedingParts: Set<PartId>;
    hiddenIds: Set<string>;
    weedingAnimProgress: Partial<Record<PartId, number>>;
  }) => void;
  syncHighlights: (selectedId: string | null, hoveredId: string | null) => void;
  getFeatureWorldCenter: (featureId: string, outVec: THREE.Vector3) => void;
  getBoundingBoxWorld: (outBox: THREE.Box3) => void;
  dispose: () => void;
}

interface TrackedMatState {
  mat: THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
  origTransparent: boolean;
  origOpacity: number;
  origDepthWrite: boolean;
  origWireframe: boolean;
}

function attachCadEdgeOverlays(
  root: THREE.Object3D,
  geometriesToDispose: THREE.BufferGeometry[],
  materialsToDispose: THREE.Material[]
): THREE.LineSegments[] {
  const edgeMat = new THREE.LineBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.48,
  });
  materialsToDispose.push(edgeMat);

  const lines: THREE.LineSegments[] = [];
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (mesh.layers.isEnabled(1) && !mesh.layers.isEnabled(0)) return; // skip invisible hitboxes
    if (mesh.name.includes('hitbox') || mesh.name.includes('shadow')) return;
    const mat = mesh.material as THREE.Material | undefined;
    if (!mat || mat.visible === false) return;
    if ((mat as THREE.MeshBasicMaterial).isMeshBasicMaterial && (mat as THREE.MeshBasicMaterial).opacity < 0.35) {
      return;
    }

    const edgeGeo = new THREE.EdgesGeometry(mesh.geometry, 24);
    geometriesToDispose.push(edgeGeo);
    const seg = new THREE.LineSegments(edgeGeo, edgeMat);
    seg.name = '__cadEdgeOverlay';
    seg.visible = false;
    seg.raycast = () => {};
    mesh.add(seg);
    lines.push(seg);
  });
  return lines;
}

function collectMaterialStates(root: THREE.Object3D): TrackedMatState[] {
  const seen = new Set<THREE.Material>();
  const states: TrackedMatState[] = [];
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (mesh.layers.isEnabled(1) && !mesh.layers.isEnabled(0)) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      if (!m || seen.has(m)) continue;
      if (
        (m as THREE.MeshStandardMaterial).isMeshStandardMaterial ||
        (m as THREE.MeshBasicMaterial).isMeshBasicMaterial
      ) {
        const std = m as THREE.MeshStandardMaterial;
        seen.add(m);
        states.push({
          mat: std,
          origTransparent: std.transparent,
          origOpacity: std.opacity,
          origDepthWrite: std.depthWrite,
          origWireframe: std.wireframe,
        });
      }
    }
  });
  return states;
}

function applyCadRenderModeToRig(
  mode: CadRenderMode,
  matStates: TrackedMatState[],
  edgeLines: THREE.LineSegments[]
) {
  const showEdges = mode === 'edges' || mode === 'xray';
  for (const line of edgeLines) {
    line.visible = showEdges;
    const lm = line.material as THREE.LineBasicMaterial;
    lm.opacity = mode === 'xray' ? 0.85 : 0.38;
    lm.color.setHex(mode === 'xray' ? 0x38bdf8 : 0x0f172a);
  }

  for (const st of matStates) {
    if (mode === 'wireframe') {
      st.mat.wireframe = true;
      st.mat.transparent = st.origTransparent;
      st.mat.opacity = st.origOpacity;
      st.mat.depthWrite = st.origDepthWrite;
    } else if (mode === 'xray') {
      st.mat.wireframe = false;
      st.mat.transparent = true;
      st.mat.opacity = Math.min(st.origOpacity, 0.28);
      st.mat.depthWrite = false;
    } else {
      st.mat.wireframe = st.origWireframe;
      st.mat.transparent = st.origTransparent;
      st.mat.opacity = st.origOpacity;
      st.mat.depthWrite = st.origDepthWrite;
    }
    st.mat.needsUpdate = true;
  }
}

export function buildCadBotRig(
  archetype: BotArchetypeId,
  textures: ProceduralTexturePack
): CadRigHandle {
  // 1. Classic Straddle Weeding Rover delegates directly to our full 13-part RoverRig!
  if (archetype === 'weeding_rover') {
    const roverRig = buildRoverRig(textures);
    const extraGeos: THREE.BufferGeometry[] = [];
    const extraMats: THREE.Material[] = [];
    const edgeLines = attachCadEdgeOverlays(roverRig.root, extraGeos, extraMats);
    const matStates = collectMaterialStates(roverRig.root);
    const featureIds = ROVER_PARTS.map((p) => p.id);

    // Map userData.featureId alongside existing userData.partId
    roverRig.hitboxes.forEach((hb) => {
      hb.userData.featureId = hb.userData.partId;
    });

    return {
      archetype,
      root: roverRig.root,
      hitboxes: roverRig.hitboxes,
      featureIds,
      weedingRig: roverRig,
      applyBlueprint(bp) {
        const hw = blueprintToWeedingHwConfig(bp);
        roverRig.applyCustomHardwareConfig(hw);
        const lengthScale = THREE.MathUtils.clamp(bp.lengthScalePct / 100, 0.85, 1.25);
        roverRig.root.scale.set(lengthScale, 1, 1);
      },
      setRenderMode(mode) {
        applyCadRenderModeToRig(mode, matStates, edgeLines);
      },
      setVisibilityState(hiddenIds, enabledWeedingParts) {
        for (const spec of ROVER_PARTS) {
          const isEnabled = enabledWeedingParts.has(spec.id);
          const isHidden = hiddenIds.has(spec.id);
          roverRig.partGroups[spec.id].visible = isEnabled && !isHidden;
        }
      },
      stepSimulation({
        explodeFactor,
        dt,
        elapsed,
        spinDrive,
        testPayload,
        enabledWeedingParts,
        hiddenIds,
        weedingAnimProgress,
      }) {
        const nextInstallable = getNextInstallablePart(enabledWeedingParts);
        for (const spec of ROVER_PARTS) {
          const pg = roverRig.partGroups[spec.id];
          const gg = roverRig.ghostGroups[spec.id];
          const isHidden = hiddenIds.has(spec.id);
          if (enabledWeedingParts.has(spec.id)) {
            pg.visible = !isHidden;
            gg.visible = false;
            const prevAnim = weedingAnimProgress[spec.id] ?? 1;
            const nextAnim = THREE.MathUtils.damp(prevAnim, 1, 9, dt);
            const animVal = Math.abs(1 - nextAnim) < 0.002 ? 1 : nextAnim;
            weedingAnimProgress[spec.id] = animVal;
            const dropT = 1 - animVal;
            const base = roverRig.basePartOffsets[spec.id] ?? [0, 0, 0];
            const tx = base[0] + spec.explodeOffset[0] * explodeFactor + spec.dropOffset[0] * dropT;
            const ty = base[1] + spec.explodeOffset[1] * explodeFactor + spec.dropOffset[1] * dropT;
            const tz = base[2] + spec.explodeOffset[2] * explodeFactor + spec.dropOffset[2] * dropT;
            pg.position.x = THREE.MathUtils.damp(pg.position.x, tx, 11, dt);
            pg.position.y = THREE.MathUtils.damp(pg.position.y, ty, 11, dt);
            pg.position.z = THREE.MathUtils.damp(pg.position.z, tz, 11, dt);
          } else {
            pg.visible = false;
            const canInstall = canInstallPart(spec.id, enabledWeedingParts);
            gg.visible = canInstall;
            if (canInstall) {
              const isPrimary = nextInstallable?.id === spec.id;
              gg.position.set(0, Math.sin(elapsed * 3.5) * 0.004, 0);
              gg.scale.setScalar(isPrimary ? 1.03 : 0.98);
            }
          }
        }

        if (spinDrive && enabledWeedingParts.has('rover_wheels')) {
          roverRig.leftWheels.forEach((w) => {
            w.rotation.z -= dt * 4.5;
          });
          roverRig.rightWheels.forEach((w) => {
            w.rotation.z -= dt * 4.5;
          });
        }

        const tool = roverRig.toolVariants.flame.visible
          ? 'flame'
          : roverRig.toolVariants.grinder.visible
          ? 'grinder'
          : 'laser';
        if (!roverRig.pestScoopGroup.visible) {
          const sweepRad =
            testPayload && enabledWeedingParts.has('estop_tool')
              ? Math.sin(elapsed * 2.4) * 0.72
              : null;
          roverRig.setFiringVisual(
            testPayload && enabledWeedingParts.has('estop_tool'),
            tool,
            elapsed,
            { x: 0.25, z: Math.sin(elapsed * 2.1) * 0.09 },
            false,
            sweepRad
          );
        }
      },
      syncHighlights(selectedId, hoveredId) {
        roverRig.syncPartHighlights(
          selectedId as PartId | null,
          hoveredId as PartId | null
        );
      },
      getFeatureWorldCenter(featureId, outVec) {
        roverRig.getPartWorldCenter(featureId as PartId, outVec);
      },
      getBoundingBoxWorld(outBox) {
        roverRig.root.updateMatrixWorld(true);
        outBox.setFromObject(roverRig.root);
      },
      dispose() {
        extraGeos.forEach((g) => g.dispose());
        extraMats.forEach((m) => m.dispose());
        roverRig.dispose();
      },
    };
  }

  // ===========================================================================
  // 2. PROCEDURAL CAD MULTI-BOT ARCHITECTURES (Scout, Pest Guard, Aqua Boat, Cargo 6WD)
  // ===========================================================================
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
  const makeShadowed = <T extends THREE.Mesh>(m: T): T => {
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };

  const root = new THREE.Group();
  root.name = `CadBot_${archetype}`;

  // Shared PBR material palette dynamically updated by blueprint
  const matPrimaryHull = trackM(
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.34, metalness: 0.52 })
  );
  const matSecondaryFrame = trackM(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.44, metalness: 0.68 })
  );
  const matAccent = trackM(
    new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.32, metalness: 0.35 })
  );
  const matSteel = trackM(
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.24, metalness: 0.88 })
  );
  const matDarkMetal = trackM(
    new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.48, metalness: 0.72 })
  );
  const matTire = trackM(
    new THREE.MeshStandardMaterial({ color: 0x171a1f, roughness: 0.88, metalness: 0.05 })
  );
  const matOptic = trackM(
    new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.12, metalness: 0.25 })
  );
  const matSolar = trackM(
    new THREE.MeshStandardMaterial({ color: 0x0f294a, roughness: 0.2, metalness: 0.62 })
  );
  const matTranslucentDrum = trackM(
    new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.22,
      metalness: 0.12,
      transparent: true,
      opacity: 0.58,
    })
  );
  const matFeed = trackM(
    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.8, metalness: 0.04 })
  );
  const matBeacon = trackM(new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));

  const meta = BOT_ARCHETYPES[archetype];
  const featureGroups: Record<string, THREE.Group> = {};
  const baseOffsets: Record<string, [number, number, number]> = {};
  const explodeOffsets: Record<string, [number, number, number]> = {};
  const featureIds = meta.features.map((f) => f.id);

  for (const f of meta.features) {
    const fg = new THREE.Group();
    fg.name = `Feature_${f.id}`;
    featureGroups[f.id] = fg;
    baseOffsets[f.id] = [0, 0, 0];
    explodeOffsets[f.id] = f.explodeOffset;
    root.add(fg);
  }

  // Kinematic object references for drive/payload tests & parametric updates
  const leftWheels: THREE.Group[] = [];
  const rightWheels: THREE.Group[] = [];
  const spinners: THREE.Object3D[] = [];
  let mastNode: THREE.Object3D | null = null;
  let gimbalNode: THREE.Object3D | null = null;
  let payloadVariantA: THREE.Object3D | null = null;
  let payloadVariantB: THREE.Object3D | null = null;
  let payloadPulseMesh: THREE.Mesh | null = null;
  let scoopArmNode: THREE.Object3D | null = null;
  let unloadGateNode: THREE.Object3D | null = null;
  let pontoons: THREE.Object3D[] = [];
  let cargoItems: THREE.Object3D[] = [];

  // Helper: build detailed CAD lugged wheel assembly
  const createWheelAssembly = (radius: number, width: number, spokes = 6): THREE.Group => {
    const wg = new THREE.Group();
    const tireGeo = trackG(new THREE.CylinderGeometry(radius, radius, width, 24));
    tireGeo.rotateX(Math.PI / 2);
    wg.add(makeShadowed(new THREE.Mesh(tireGeo, matTire)));

    const rimGeo = trackG(new THREE.CylinderGeometry(radius * 0.68, radius * 0.68, width + 0.002, 18));
    rimGeo.rotateX(Math.PI / 2);
    wg.add(makeShadowed(new THREE.Mesh(rimGeo, matAccent)));

    const hubGeo = trackG(new THREE.CylinderGeometry(radius * 0.28, radius * 0.28, width + 0.006, 12));
    hubGeo.rotateX(Math.PI / 2);
    wg.add(makeShadowed(new THREE.Mesh(hubGeo, matSteel)));

    const spokeGeo = trackG(new THREE.BoxGeometry(radius * 1.24, radius * 0.14, width + 0.004));
    for (let s = 0; s < spokes; s++) {
      const sp = new THREE.Mesh(spokeGeo, matDarkMetal);
      sp.rotation.z = (s * Math.PI) / spokes;
      wg.add(sp);
    }

    const lugGeo = trackG(new THREE.BoxGeometry(radius * 0.14, radius * 0.1, width * 0.82));
    const lugCount = 14;
    for (let l = 0; l < lugCount; l++) {
      const ang = (l * Math.PI * 2) / lugCount;
      const lug = new THREE.Mesh(lugGeo, matTire);
      lug.position.set(Math.cos(ang) * (radius + 0.0015), Math.sin(ang) * (radius + 0.0015), 0);
      lug.rotation.z = ang + Math.PI / 2;
      wg.add(lug);
    }
    return wg;
  };

  // Helper: spinning LiDAR puck
  const createLidarPuck = (radius = 0.022, height = 0.024): THREE.Group => {
    const pg = new THREE.Group();
    pg.add(makeShadowed(new THREE.Mesh(trackG(new THREE.CylinderGeometry(radius, radius * 1.05, height * 0.35, 18)), matSteel)));
    const rotor = makeShadowed(new THREE.Mesh(trackG(new THREE.CylinderGeometry(radius * 0.92, radius * 0.92, height * 0.45, 18)), matOptic));
    rotor.position.y = height * 0.38;
    pg.add(rotor);
    spinners.push(rotor);
    const cap = makeShadowed(new THREE.Mesh(trackG(new THREE.CylinderGeometry(radius * 0.98, radius * 0.98, height * 0.2, 18)), matDarkMetal));
    cap.position.y = height * 0.68;
    pg.add(cap);
    return pg;
  };

  if (archetype === 'surveillance_scout') {
    // 1. Tapered Monocoque Tub
    {
      const g = featureGroups.scout_chassis;
      const shape = new THREE.Shape();
      shape.moveTo(-0.145, -0.048);
      shape.lineTo(0.115, -0.052);
      shape.lineTo(0.155, -0.022);
      shape.lineTo(0.155, 0.022);
      shape.lineTo(0.115, 0.052);
      shape.lineTo(-0.145, 0.048);
      shape.closePath();
      const tubGeo = trackG(
        new THREE.ExtrudeGeometry(shape, {
          depth: 0.042,
          bevelEnabled: true,
          bevelThickness: 0.005,
          bevelSize: 0.005,
          bevelSegments: 2,
        })
      );
      tubGeo.rotateX(Math.PI / 2);
      const tub = makeShadowed(new THREE.Mesh(tubGeo, matPrimaryHull));
      tub.position.set(0, 0.112, 0);
      g.add(tub);

      const skid = makeShadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(0.24, 0.006, 0.088)), matSteel));
      skid.position.set(0, 0.064, 0);
      g.add(skid);

      const accentStrip = makeShadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(0.22, 0.008, 0.112)), matAccent));
      accentStrip.position.set(-0.01, 0.104, 0);
      g.add(accentStrip);
    }
    // 2. Rocker Suspension Arms
    {
      const g = featureGroups.scout_suspension;
      const armGeo = trackG(new THREE.BoxGeometry(0.145, 0.014, 0.016));
      for (const side of [-1, 1]) {
        const pivot = makeShadowed(new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.012, 0.012, 0.024, 12)), matSteel));
        pivot.rotation.x = Math.PI / 2;
        pivot.position.set(0, 0.074, side * 0.062);
        g.add(pivot);

        for (const dir of [-1, 1]) {
          const arm = makeShadowed(new THREE.Mesh(armGeo, matSecondaryFrame));
          arm.position.set(dir * 0.058, 0.056, side * 0.072);
          arm.rotation.z = dir * -0.32;
          g.add(arm);
        }
      }
    }
    // 3. Narrow High-Speed Row Wheels
    {
      const g = featureGroups.scout_wheels;
      for (const wx of [0.115, -0.115]) {
        for (const side of [-1, 1]) {
          const w = createWheelAssembly(0.037, 0.022, 5);
          w.position.set(wx, 0.037, side * 0.09);
          g.add(w);
          if (side < 0) leftWheels.push(w);
          else rightWheels.push(w);
        }
      }
    }
    // 4. Saddle Power & Compute Bay
    {
      const g = featureGroups.scout_avionics;
      const pack = makeShadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(0.135, 0.028, 0.082)), matDarkMetal));
      pack.position.set(-0.04, 0.13, 0);
      g.add(pack);
      const heatsink = makeShadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(0.085, 0.016, 0.068)), matSteel));
      heatsink.position.set(-0.04, 0.15, 0);
      g.add(heatsink);
      for (let fin = -3; fin <= 3; fin++) {
        const rib = new THREE.Mesh(trackG(new THREE.BoxGeometry(0.08, 0.008, 0.003)), matSecondaryFrame);
        rib.position.set(-0.04, 0.16, fin * 0.009);
        g.add(rib);
      }
    }
    // 5. Telescoping RTK + LiDAR Mast
    {
      const g = featureGroups.scout_mast;
      const mastGroup = new THREE.Group();
      mastGroup.position.set(-0.085, 0.145, 0);
      mastNode = mastGroup;

      const baseCollar = makeShadowed(new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.016, 0.02, 0.02, 16)), matSteel));
      mastGroup.add(baseCollar);
      const tube = makeShadowed(new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.007, 0.009, 0.16, 14)), matDarkMetal));
      tube.position.y = 0.085;
      mastGroup.add(tube);

      const crossbar = makeShadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(0.068, 0.008, 0.026)), matAccent));
      crossbar.position.y = 0.168;
      mastGroup.add(crossbar);

      const lidar = createLidarPuck(0.022, 0.024);
      lidar.position.set(0.018, 0.175, 0);
      mastGroup.add(lidar);

      const rtkDome = makeShadowed(new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.02, 0.022, 0.012, 18)), matSteel));
      rtkDome.position.set(-0.024, 0.178, 0);
      mastGroup.add(rtkDome);

      const beacon = new THREE.Mesh(trackG(new THREE.SphereGeometry(0.006, 10, 10)), matBeacon);
      beacon.position.set(-0.024, 0.189, 0);
      mastGroup.add(beacon);

      g.add(mastGroup);
    }
    // 6. Multispectral Gimbal / LiDAR Pod Payload
    {
      const g = featureGroups.scout_gimbal;
      const gimbalPivot = new THREE.Group();
      gimbalPivot.position.set(0.148, 0.125, 0);
      gimbalNode = gimbalPivot;

      const mount = makeShadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(0.024, 0.022, 0.044)), matSteel));
      gimbalPivot.add(mount);

      // Variant A: Multispectral + RGB Gimbal
      const multi = new THREE.Group();
      const body = makeShadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(0.048, 0.036, 0.072)), matDarkMetal));
      body.position.set(0.028, 0.008, 0);
      multi.add(body);
      for (const lz of [-0.02, 0.02]) {
        const lens = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.01, 0.01, 0.012, 16)), matOptic);
        lens.rotation.z = Math.PI / 2;
        lens.position.set(0.054, 0.008, lz);
        multi.add(lens);
      }
      const centerLens = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.007, 0.007, 0.012, 14)), matAccent);
      centerLens.rotation.z = Math.PI / 2;
      centerLens.position.set(0.054, 0.008, 0);
      multi.add(centerLens);
      payloadVariantA = multi;
      gimbalPivot.add(multi);

      // Variant B: Solid-State Pod
      const pod = new THREE.Group();
      const dome = makeShadowed(new THREE.Mesh(trackG(new THREE.CapsuleGeometry(0.022, 0.04, 8, 16)), matSecondaryFrame));
      dome.rotation.x = Math.PI / 2;
      dome.position.set(0.032, 0.01, 0);
      pod.add(dome);
      const visor = new THREE.Mesh(trackG(new THREE.BoxGeometry(0.014, 0.018, 0.056)), matOptic);
      visor.position.set(0.052, 0.01, 0);
      pod.add(visor);
      pod.visible = false;
      payloadVariantB = pod;
      gimbalPivot.add(pod);

      g.add(gimbalPivot);
    }
  } else if (archetype === 'pest_guard') {
    // 1. Armored Patrol Chassis
    {
      const g = featureGroups.pest_hull;
      const shape = new THREE.Shape();
      shape.moveTo(-0.16, -0.082);
      shape.lineTo(0.11, -0.086);
      shape.lineTo(0.165, -0.052);
      shape.lineTo(0.165, 0.052);
      shape.lineTo(0.11, 0.086);
      shape.lineTo(-0.16, 0.082);
      shape.closePath();
      const hullGeo = trackG(
        new THREE.ExtrudeGeometry(shape, {
          depth: 0.068,
          bevelEnabled: true,
          bevelThickness: 0.008,
          bevelSize: 0.008,
          bevelSegments: 2,
        })
      );
      hullGeo.rotateX(Math.PI / 2);
      const hull = makeShadowed(new THREE.Mesh(hullGeo, matPrimaryHull));
      hull.position.set(0, 0.128, 0);
      g.add(hull);

      const bumper = makeShadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(0.024, 0.024, 0.175)), matAccent));
      bumper.position.set(0.168, 0.078, 0);
      g.add(bumper);
    }
    // 2. 4WD Balloon Hub Drive
    {
      const g = featureGroups.pest_drivetrain;
      for (const wx of [0.115, -0.115]) {
        for (const side of [-1, 1]) {
          const axle = makeShadowed(new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.012, 0.012, 0.04, 12)), matSteel));
          axle.rotation.x = Math.PI / 2;
          axle.position.set(wx, 0.044, side * 0.085);
          g.add(axle);

          const w = createWheelAssembly(0.044, 0.034, 6);
          w.position.set(wx, 0.044, side * 0.112);
          g.add(w);
          if (side < 0) leftWheels.push(w);
          else rightWheels.push(w);
        }
      }
    }
    // 3. Rear Power Bay
    {
      const g = featureGroups.pest_power;
      const box = makeShadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(0.11, 0.036, 0.11)), matDarkMetal));
      box.position.set(-0.088, 0.146, 0);
      g.add(box);
      const handle = makeShadowed(new THREE.Mesh(trackG(new THREE.TorusGeometry(0.022, 0.004, 8, 16, Math.PI)), matSteel));
      handle.position.set(-0.088, 0.166, 0);
      g.add(handle);
    }
    // 4. mmWave Radar & IR Vision Bar
    {
      const g = featureGroups.pest_radar;
      const bar = makeShadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(0.028, 0.028, 0.128)), matSecondaryFrame));
      bar.position.set(0.132, 0.146, 0);
      g.add(bar);
      const radome = new THREE.Mesh(trackG(new THREE.BoxGeometry(0.008, 0.018, 0.072)), matOptic);
      radome.position.set(0.148, 0.146, 0);
      g.add(radome);
    }
    // 5. Ultrasonic Deterrence Turret
    {
      const g = featureGroups.pest_emitter;
      const mastGroup = new THREE.Group();
      mastGroup.position.set(0.035, 0.136, 0);
      mastNode = mastGroup;

      const base = makeShadowed(new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.04, 0.046, 0.032, 20)), matDarkMetal));
      base.position.y = 0.016;
      mastGroup.add(base);

      // Variant A: Ultrasonic multi-transducer crown
      const ultra = new THREE.Group();
      for (let i = 0; i < 6; i++) {
        const ang = (i * Math.PI * 2) / 6;
        const horn = makeShadowed(new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.008, 0.005, 0.016, 12)), matSteel));
        horn.rotation.z = Math.PI / 2;
        horn.rotation.y = ang;
        horn.position.set(Math.cos(ang) * 0.042, 0.02, Math.sin(ang) * 0.042);
        ultra.add(horn);
      }
      const dome = makeShadowed(new THREE.Mesh(trackG(new THREE.SphereGeometry(0.03, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.6)), matOptic));
      dome.position.y = 0.032;
      ultra.add(dome);
      payloadVariantA = ultra;
      mastGroup.add(ultra);

      // Variant B: Strobe + Acoustic Horn
      const strobe = new THREE.Group();
      const speaker = makeShadowed(new THREE.Mesh(trackG(new THREE.ConeGeometry(0.034, 0.056, 16)), matAccent));
      speaker.rotation.z = -Math.PI / 2;
      speaker.position.set(0.025, 0.042, 0);
      strobe.add(speaker);
      const beaconTop = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.018, 0.02, 0.028, 16)), matBeacon);
      beaconTop.position.y = 0.048;
      strobe.add(beaconTop);
      strobe.visible = false;
      payloadVariantB = strobe;
      mastGroup.add(strobe);

      // Ultrasonic expanding pulse wave ring (visible during payload test)
      const pulseRingGeo = trackG(new THREE.RingGeometry(0.055, 0.072, 28));
      pulseRingGeo.rotateX(-Math.PI / 2);
      payloadPulseMesh = new THREE.Mesh(
        pulseRingGeo,
        trackM(new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72, side: THREE.DoubleSide }))
      );
      payloadPulseMesh.position.y = 0.035;
      payloadPulseMesh.visible = false;
      mastGroup.add(payloadPulseMesh);

      g.add(mastGroup);
    }
    // 6. Articulated Front Deflector Scoop
    {
      const g = featureGroups.pest_scoop;
      const armPivot = new THREE.Group();
      armPivot.position.set(0.155, 0.055, 0);
      scoopArmNode = armPivot;

      const crossbar = makeShadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(0.016, 0.014, 0.175)), matSteel));
      crossbar.position.set(0.025, -0.015, 0);
      armPivot.add(crossbar);

      for (const sz of [-0.072, -0.024, 0.024, 0.072]) {
        const tine = makeShadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(0.058, 0.007, 0.013)), matAccent));
        tine.position.set(0.054, -0.028, sz);
        tine.rotation.z = -0.16;
        armPivot.add(tine);
      }
      g.add(armPivot);
    }
  } else if (archetype === 'water_feeder') {
    // 1. Twin Hydrodynamic Catamaran Pontoons
    {
      const g = featureGroups.usv_pontoons;
      const pontGeo = trackG(new THREE.CapsuleGeometry(0.046, 0.4, 8, 16));
      pontGeo.rotateZ(Math.PI / 2);
      for (const pz of [-0.145, 0.145]) {
        const pGroup = new THREE.Group();
        pGroup.position.set(0, 0.046, pz);
        pGroup.add(makeShadowed(new THREE.Mesh(pontGeo, matPrimaryHull)));

        const rubRail = makeShadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(0.38, 0.012, 0.096)), matSecondaryFrame));
        rubRail.position.y = 0.008;
        pGroup.add(rubRail);

        const bowAccent = makeShadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(0.11, 0.018, 0.072)), matAccent));
        bowAccent.position.set(0.145, 0.036, 0);
        pGroup.add(bowAccent);

        pontoons.push(pGroup);
        g.add(pGroup);
      }
    }
    // 2. Cross-Deck & Solar Wing
    {
      const g = featureGroups.usv_deck_solar;
      const bridge = makeShadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(0.36, 0.032, 0.34)), matSecondaryFrame));
      bridge.position.set(0, 0.092, 0);
      g.add(bridge);

      const solarFrame = makeShadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(0.28, 0.012, 0.28)), matSteel));
      solarFrame.position.set(-0.04, 0.114, 0);
      g.add(solarFrame);

      const solarCells = makeShadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(0.265, 0.006, 0.265)), matSolar));
      solarCells.position.set(-0.04, 0.121, 0);
      g.add(solarCells);
    }
    // 3. Twin Shrouded Stern Thrusters
    {
      const g = featureGroups.usv_thrusters;
      const shroudGeo = trackG(new THREE.CylinderGeometry(0.028, 0.028, 0.044, 16, 1, true));
      shroudGeo.rotateZ(Math.PI / 2);
      const propGeo = trackG(new THREE.BoxGeometry(0.008, 0.044, 0.011));
      for (const pz of [-0.145, 0.145]) {
        const tGroup = new THREE.Group();
        tGroup.position.set(-0.24, 0.042, pz);
        tGroup.add(makeShadowed(new THREE.Mesh(shroudGeo, matDarkMetal)));

        const propHub = new THREE.Group();
        const blade1 = new THREE.Mesh(propGeo, matAccent);
        const blade2 = new THREE.Mesh(propGeo, matAccent);
        blade2.rotation.x = Math.PI / 2;
        propHub.add(blade1, blade2);
        spinners.push(propHub);
        tGroup.add(propHub);

        pontoons.push(tGroup);
        g.add(tGroup);
      }
    }
    // 4. Graduated Feed Silo Hopper
    {
      const g = featureGroups.usv_hopper;
      const hopperGroup = new THREE.Group();
      hopperGroup.position.set(0.05, 0.125, 0);
      mastNode = hopperGroup;

      const shell = makeShadowed(new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.082, 0.068, 0.15, 22)), matTranslucentDrum));
      shell.position.y = 0.075;
      hopperGroup.add(shell);

      const fill = makeShadowed(new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.068, 0.058, 0.115, 18)), matFeed));
      fill.position.y = 0.062;
      hopperGroup.add(fill);

      const lid = makeShadowed(new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.088, 0.088, 0.018, 22)), matAccent));
      lid.position.y = 0.155;
      hopperGroup.add(lid);

      g.add(hopperGroup);
    }
    // 5. Bow Spreader Payload (Slinger vs Auger)
    {
      const g = featureGroups.usv_spreader;
      const bowGroup = new THREE.Group();
      bowGroup.position.set(0.195, 0.112, 0);
      gimbalNode = bowGroup;

      const chute = makeShadowed(new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.018, 0.032, 0.075, 14)), matSteel));
      chute.position.set(0, 0.03, 0);
      chute.rotation.z = -0.35;
      bowGroup.add(chute);

      // Variant A: Centrifugal Rotary Slinger
      const slinger = new THREE.Group();
      const disc = makeShadowed(new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.048, 0.048, 0.012, 18)), matSteel));
      const vaneGeo = trackG(new THREE.BoxGeometry(0.086, 0.008, 0.006));
      const vane1 = new THREE.Mesh(vaneGeo, matAccent);
      vane1.position.y = 0.008;
      const vane2 = new THREE.Mesh(vaneGeo, matAccent);
      vane2.position.y = 0.008;
      vane2.rotation.y = Math.PI / 2;
      slinger.add(disc, vane1, vane2);
      slinger.position.set(0.025, -0.004, 0);
      spinners.push(slinger);
      payloadVariantA = slinger;
      bowGroup.add(slinger);

      // Variant B: Precision Auger Chute
      const auger = new THREE.Group();
      const tube = makeShadowed(new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.02, 0.02, 0.09, 14)), matDarkMetal));
      tube.rotation.z = -0.55;
      tube.position.set(0.03, -0.01, 0);
      auger.add(tube);
      auger.visible = false;
      payloadVariantB = auger;
      bowGroup.add(auger);

      // Broadcast cone visual during test
      payloadPulseMesh = new THREE.Mesh(
        trackG(new THREE.ConeGeometry(0.14, 0.1, 18, 1, true)),
        trackM(new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.45, side: THREE.DoubleSide }))
      );
      payloadPulseMesh.position.set(0.04, -0.048, 0);
      payloadPulseMesh.rotation.z = Math.PI;
      payloadPulseMesh.visible = false;
      bowGroup.add(payloadPulseMesh);

      g.add(bowGroup);
    }
    // 6. Dissolved-O2 Sonde & Telemetry Mast
    {
      const g = featureGroups.usv_probes;
      const mastPole = makeShadowed(new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.007, 0.009, 0.18, 12)), matSteel));
      mastPole.position.set(-0.145, 0.21, 0);
      g.add(mastPole);

      const beacon = new THREE.Mesh(trackG(new THREE.SphereGeometry(0.018, 12, 10)), matBeacon);
      beacon.position.set(-0.145, 0.308, 0);
      g.add(beacon);

      const sonde = makeShadowed(new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.011, 0.011, 0.075, 12)), matOptic));
      sonde.position.set(-0.175, 0.06, 0.06);
      g.add(sonde);
    }
  } else {
    // CARGO CARRIER (6WD Heavy Logistics UGV)
    // 1. Ladder Spine Frame
    {
      const g = featureGroups.cargo_spine;
      for (const lz of [-0.095, 0.095]) {
        const rail = makeShadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(0.56, 0.038, 0.026)), matSecondaryFrame));
        rail.position.set(0, 0.096, lz);
        g.add(rail);
      }
      for (const cx of [-0.22, -0.07, 0.08, 0.22]) {
        const cross = makeShadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(0.028, 0.032, 0.21)), matSteel));
        cross.position.set(cx, 0.096, 0);
        g.add(cross);
      }
    }
    // 2. 6WD Rocker-Bogie Drivetrain
    {
      const g = featureGroups.cargo_bogies;
      for (const side of [-1, 1]) {
        const bogieBar = makeShadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(0.44, 0.018, 0.018)), matSteel));
        bogieBar.position.set(0, 0.068, side * 0.135);
        g.add(bogieBar);
      }
      for (const wx of [-0.195, 0, 0.195]) {
        for (const side of [-1, 1]) {
          const w = createWheelAssembly(0.055, 0.036, 6);
          w.position.set(wx, 0.055, side * 0.165);
          g.add(w);
          if (side < 0) leftWheels.push(w);
          else rightWheels.push(w);
        }
      }
    }
    // 3. Autonomous Avionics Cab & 360 LiDAR
    {
      const g = featureGroups.cargo_cab;
      const cab = makeShadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(0.155, 0.115, 0.26)), matPrimaryHull));
      cab.position.set(0.195, 0.172, 0);
      g.add(cab);

      const ledBar = new THREE.Mesh(trackG(new THREE.BoxGeometry(0.014, 0.022, 0.22)), matBeacon);
      ledBar.position.set(0.275, 0.155, 0);
      g.add(ledBar);

      const lidar = createLidarPuck(0.028, 0.028);
      lidar.position.set(0.195, 0.236, 0);
      g.add(lidar);
    }
    // 4. Flatbed Deck & Containment Rails
    {
      const g = featureGroups.cargo_flatbed;
      const deck = makeShadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(0.38, 0.022, 0.32)), matSecondaryFrame));
      deck.position.set(-0.085, 0.128, 0);
      g.add(deck);

      for (const rz of [-0.15, 0.15]) {
        const rail = makeShadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(0.38, 0.058, 0.018)), matAccent));
        rail.position.set(-0.085, 0.168, rz);
        g.add(rail);
      }
      const frontBulkhead = makeShadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(0.018, 0.072, 0.318)), matAccent));
      frontBulkhead.position.set(0.095, 0.174, 0);
      g.add(frontBulkhead);
    }
    // 5. Payload Cargo Modules (Feed Sacks vs ISO Harvest Crates)
    {
      const g = featureGroups.cargo_payload;
      // Variant A: 4 Feed Sacks
      const sacks = new THREE.Group();
      const sackGeo = trackG(new THREE.CapsuleGeometry(0.046, 0.088, 6, 10));
      sackGeo.rotateZ(Math.PI / 2);
      for (const [sx, sz] of [
        [-0.01, -0.07],
        [-0.01, 0.07],
        [-0.16, -0.07],
        [-0.16, 0.07],
      ]) {
        const sack = makeShadowed(new THREE.Mesh(sackGeo, matFeed));
        sack.scale.set(1, 0.65, 1);
        sack.position.set(sx, 0.166, sz);
        sacks.add(sack);
        cargoItems.push(sack);
      }
      payloadVariantA = sacks;
      g.add(sacks);

      // Variant B: Modular ISO Harvest Crates
      const crates = new THREE.Group();
      const crateGeo = trackG(new THREE.BoxGeometry(0.145, 0.074, 0.125));
      for (const [cx, cz] of [
        [-0.01, -0.072],
        [-0.01, 0.072],
        [-0.165, -0.072],
        [-0.165, 0.072],
      ]) {
        const crate = makeShadowed(new THREE.Mesh(crateGeo, matSteel));
        crate.position.set(cx, 0.178, cz);
        crates.add(crate);
      }
      crates.visible = false;
      payloadVariantB = crates;
      g.add(crates);
    }
    // 6. Motorized Unload Tailgate & Beacon
    {
      const g = featureGroups.cargo_hitch;
      const gatePivot = new THREE.Group();
      gatePivot.position.set(-0.275, 0.135, 0);
      unloadGateNode = gatePivot;

      const gate = makeShadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(0.018, 0.062, 0.318)), matAccent));
      gate.position.set(0, 0.032, 0);
      gatePivot.add(gate);
      g.add(gatePivot);

      const beacon = new THREE.Mesh(trackG(new THREE.SphereGeometry(0.016, 10, 10)), matBeacon);
      beacon.position.set(-0.26, 0.215, 0);
      g.add(beacon);
    }
  }

  // Attach CAD Edge Overlays + Raycast Hitboxes + Selection Outlines
  const edgeLines = attachCadEdgeOverlays(root, geos, mats);
  const matStates = collectMaterialStates(root);

  const hitboxMat = trackM(new THREE.MeshBasicMaterial({ visible: false }));
  const hitboxes: THREE.Mesh[] = [];
  const hitboxMeta: Record<string, { mesh: THREE.Mesh; baseCenter: THREE.Vector3; size: THREE.Vector3 }> = {};
  const tmpBox = new THREE.Box3();
  const tmpSize = new THREE.Vector3();
  const tmpCenter = new THREE.Vector3();

  for (const fId of featureIds) {
    const fg = featureGroups[fId];
    fg.updateMatrixWorld(true);
    tmpBox.setFromObject(fg);
    tmpBox.getSize(tmpSize);
    tmpBox.getCenter(tmpCenter);

    const sx = Math.max(0.055, tmpSize.x + 0.016);
    const sy = Math.max(0.04, tmpSize.y + 0.016);
    const sz = Math.max(0.055, tmpSize.z + 0.016);

    const hitGeo = trackG(new THREE.BoxGeometry(sx, sy, sz));
    const hitMesh = new THREE.Mesh(hitGeo, hitboxMat);
    hitMesh.name = `hitbox_${fId}`;
    hitMesh.position.copy(tmpCenter);
    hitMesh.userData.featureId = fId;
    hitMesh.layers.set(1);
    root.add(hitMesh);
    hitboxes.push(hitMesh);

    hitboxMeta[fId] = {
      mesh: hitMesh,
      baseCenter: tmpCenter.clone(),
      size: new THREE.Vector3(sx, sy, sz),
    };
  }

  const unitEdges = trackG(new THREE.EdgesGeometry(trackG(new THREE.BoxGeometry(1, 1, 1))));
  const selectionFrame = new THREE.LineSegments(
    unitEdges,
    trackM(new THREE.LineBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.94 }))
  );
  selectionFrame.visible = false;
  root.add(selectionFrame);

  const hoverFrame = new THREE.LineSegments(
    unitEdges,
    trackM(new THREE.LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.85 }))
  );
  hoverFrame.visible = false;
  root.add(hoverFrame);

  return {
    archetype,
    root,
    hitboxes,
    featureIds,
    weedingRig: null,
    applyBlueprint(bp) {
      const finish = CAD_FINISH_PALETTE.find((f) => f.id === bp.chassisFinish) ?? CAD_FINISH_PALETTE[0];
      matPrimaryHull.color.setHex(finish.primaryHex);
      matPrimaryHull.roughness = finish.roughness;
      matPrimaryHull.metalness = finish.metalness;
      matSecondaryFrame.color.setHex(finish.secondaryHex);
      matAccent.color.set(bp.accentHex);

      // Length scale + Parametric Track Width + Clearance + Mast Height
      const lenScale = THREE.MathUtils.clamp(bp.lengthScalePct / 100, 0.85, 1.25);
      root.scale.set(lenScale, 1, 1);

      const widthRatio = THREE.MathUtils.clamp(bp.widthMm / meta.baseWidthMm, 0.82, 1.25);
      const wheelScale =
        bp.wheelKit === 'mud_wide_85' ? 1.18 : bp.wheelKit === 'speed_tread_65' ? 0.9 : 1.0;

      leftWheels.forEach((w) => {
        w.scale.set(wheelScale, wheelScale, bp.wheelKit === 'mud_wide_85' ? 1.25 : 1.0);
        const baseZ = archetype === 'cargo_carrier' ? -0.165 : archetype === 'pest_guard' ? -0.112 : -0.09;
        w.position.z = baseZ * widthRatio;
        const baseR = archetype === 'cargo_carrier' ? 0.055 : archetype === 'pest_guard' ? 0.044 : 0.037;
        w.position.y = baseR * wheelScale;
      });
      rightWheels.forEach((w) => {
        w.scale.set(wheelScale, wheelScale, bp.wheelKit === 'mud_wide_85' ? 1.25 : 1.0);
        const baseZ = archetype === 'cargo_carrier' ? 0.165 : archetype === 'pest_guard' ? 0.112 : 0.09;
        w.position.z = baseZ * widthRatio;
        const baseR = archetype === 'cargo_carrier' ? 0.055 : archetype === 'pest_guard' ? 0.044 : 0.037;
        w.position.y = baseR * wheelScale;
      });

      if (archetype === 'water_feeder') {
        pontoons.forEach((p) => {
          const sign = p.position.z < 0 ? -1 : 1;
          p.position.z = sign * 0.145 * widthRatio;
        });
      }

      const mastScale = THREE.MathUtils.clamp(bp.mastHeightMm / 195, 0.78, 1.38);
      if (mastNode) {
        mastNode.scale.set(1, mastScale, 1);
      }

      // Switch between payload Variant A and Variant B
      const isSecondVariant =
        bp.payloadModule === 'thermal_lidar_pod' ||
        bp.payloadModule === 'strobe_deterrent' ||
        bp.payloadModule === 'auger_chute' ||
        bp.payloadModule === 'harvest_crate_bay';
      if (payloadVariantA) payloadVariantA.visible = !isSecondVariant;
      if (payloadVariantB) payloadVariantB.visible = isSecondVariant;
    },
    setRenderMode(mode) {
      applyCadRenderModeToRig(mode, matStates, edgeLines);
    },
    setVisibilityState(hiddenIds) {
      for (const fId of featureIds) {
        featureGroups[fId].visible = !hiddenIds.has(fId);
      }
    },
    stepSimulation({ explodeFactor, dt, elapsed, spinDrive, testPayload, hiddenIds }) {
      for (const fId of featureIds) {
        const fg = featureGroups[fId];
        fg.visible = !hiddenIds.has(fId);
        const base = baseOffsets[fId];
        const exp = explodeOffsets[fId];
        fg.position.x = THREE.MathUtils.damp(fg.position.x, base[0] + exp[0] * explodeFactor, 11, dt);
        fg.position.y = THREE.MathUtils.damp(fg.position.y, base[1] + exp[1] * explodeFactor, 11, dt);
        fg.position.z = THREE.MathUtils.damp(fg.position.z, base[2] + exp[2] * explodeFactor, 11, dt);
      }

      // Spin LiDAR rotors always subtly, faster when payload active
      for (const sp of spinners) {
        if (archetype === 'water_feeder') {
          if (spinDrive || testPayload) sp.rotation.y += dt * 12;
        } else {
          sp.rotation.y += dt * (testPayload ? 11 : 4);
        }
      }

      if (spinDrive) {
        leftWheels.forEach((w) => {
          w.rotation.z -= dt * 4.2;
        });
        rightWheels.forEach((w) => {
          w.rotation.z -= dt * 4.2;
        });
      }

      if (gimbalNode) {
        gimbalNode.rotation.y = testPayload
          ? Math.sin(elapsed * 2.2) * 0.48
          : THREE.MathUtils.damp(gimbalNode.rotation.y, 0, 8, dt);
      }
      if (scoopArmNode) {
        scoopArmNode.rotation.z = testPayload
          ? -0.12 + Math.sin(elapsed * 4.0) * 0.16
          : THREE.MathUtils.damp(scoopArmNode.rotation.z, 0, 8, dt);
      }
      if (unloadGateNode) {
        unloadGateNode.rotation.z = testPayload
          ? 0.48 + Math.sin(elapsed * 2.0) * 0.25
          : THREE.MathUtils.damp(unloadGateNode.rotation.z, 0, 8, dt);
      }
      if (payloadPulseMesh) {
        payloadPulseMesh.visible = testPayload;
        if (testPayload) {
          const s = 1 + ((elapsed * 1.8) % 1) * 1.15;
          payloadPulseMesh.scale.setScalar(s);
          const pm = payloadPulseMesh.material as THREE.MeshBasicMaterial;
          pm.opacity = Math.max(0.08, 0.72 * (1 - ((elapsed * 1.8) % 1)));
        }
      }
    },
    syncHighlights(selectedId, hoveredId) {
      for (const fId of featureIds) {
        const metaH = hitboxMeta[fId];
        const fg = featureGroups[fId];
        metaH.mesh.position.set(
          metaH.baseCenter.x + fg.position.x,
          metaH.baseCenter.y + fg.position.y,
          metaH.baseCenter.z + fg.position.z
        );
      }
      if (selectedId && hitboxMeta[selectedId]) {
        const m = hitboxMeta[selectedId];
        selectionFrame.visible = true;
        selectionFrame.position.copy(m.mesh.position);
        selectionFrame.scale.set(m.size.x + 0.008, m.size.y + 0.008, m.size.z + 0.008);
      } else {
        selectionFrame.visible = false;
      }

      if (hoveredId && hoveredId !== selectedId && hitboxMeta[hoveredId]) {
        const m = hitboxMeta[hoveredId];
        hoverFrame.visible = true;
        hoverFrame.position.copy(m.mesh.position);
        hoverFrame.scale.set(m.size.x + 0.012, m.size.y + 0.012, m.size.z + 0.012);
      } else {
        hoverFrame.visible = false;
      }
    },
    getFeatureWorldCenter(featureId, outVec) {
      const m = hitboxMeta[featureId];
      if (!m) {
        outVec.copy(root.position);
        return;
      }
      outVec.copy(m.mesh.position);
      root.localToWorld(outVec);
    },
    getBoundingBoxWorld(outBox) {
      root.updateMatrixWorld(true);
      outBox.setFromObject(root);
    },
    dispose() {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
