import * as THREE from 'three';
import {
  GRID_CELL_SIZE_M,
  SNAP_GRID_PART_CATALOG,
  SnapGridBlock,
  SnapGridPartId,
} from './snapGridBuilderEngine';

export interface SnapGridRigMeshHandle {
  group: THREE.Group;
  wheelMeshes: THREE.Object3D[];
  steeringPivotMeshes: THREE.Object3D[];
  hingePivotMeshes: THREE.Object3D[];
  lidarSpinnerMeshes: THREE.Object3D[];
  blockGroups: Map<string, THREE.Group>;
  hitboxes: THREE.Mesh[];
  dispose: () => void;
}

/**
 * Builds a clean Three.js procedural 3D machine directly from player SnapGridBlock cells.
 * Reused in both the 3D Snap-Grid Designer and the live Farm World Simulation Lab.
 */
export function buildSnapGridRoverThreeGroup(
  blocks: SnapGridBlock[],
  options?: {
    unitScale?: number;
    selectedBlockId?: string | null;
    disconnectedIds?: Set<string>;
  }
): SnapGridRigMeshHandle {
  const unitScale = options?.unitScale ?? 1;
  const cellM = GRID_CELL_SIZE_M * unitScale;
  const root = new THREE.Group();
  root.name = 'SnapGridCustomRover';

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const wheelMeshes: THREE.Object3D[] = [];
  const steeringPivotMeshes: THREE.Object3D[] = [];
  const hingePivotMeshes: THREE.Object3D[] = [];
  const lidarSpinnerMeshes: THREE.Object3D[] = [];
  const blockGroups = new Map<string, THREE.Group>();
  const hitboxes: THREE.Mesh[] = [];

  const trackG = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackM = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  const matDarkSteel = trackM(
    new THREE.MeshStandardMaterial({ color: 0x26313a, roughness: 0.42, metalness: 0.78 })
  );
  const matRubber = trackM(
    new THREE.MeshStandardMaterial({ color: 0x161b20, roughness: 0.88, metalness: 0.08 })
  );
  const matHub = trackM(
    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.36, metalness: 0.52 })
  );
  const matSolar = trackM(
    new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.22, metalness: 0.65 })
  );
  const matLaserGlow = trackM(
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0x991b1b,
      emissiveIntensity: 0.75,
      roughness: 0.25,
    })
  );
  const matCyanLens = trackM(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.4,
      roughness: 0.18,
      metalness: 0.2,
    })
  );

  // Determine vertical offset so lowest wheel/block sits cleanly on ground y = 0
  let minBottomY = Infinity;
  for (const b of blocks) {
    const spec = SNAP_GRID_PART_CATALOG[b.partId];
    if (!spec) continue;
    const cy = b.gy * cellM;
    const halfH = (spec.dimensionsCells[1] * cellM) / 2;
    minBottomY = Math.min(minBottomY, cy - halfH);
  }
  const yLift = Number.isFinite(minBottomY) ? Math.max(0.06 * unitScale, -minBottomY + 0.02 * unitScale) : 0;

  const partMatCache = new Map<string, THREE.MeshStandardMaterial>();
  const getPartMaterial = (partId: SnapGridPartId, selected: boolean, disconnected: boolean) => {
    const key = `${partId}:${selected ? 1 : 0}:${disconnected ? 1 : 0}`;
    const cached = partMatCache.get(key);
    if (cached) return cached;
    const spec = SNAP_GRID_PART_CATALOG[partId];
    const m = trackM(
      new THREE.MeshStandardMaterial({
        color: disconnected ? 0xf43f5e : spec.colorHex,
        roughness: spec.category === 'Structure' ? 0.46 : 0.38,
        metalness: spec.category === 'Power & Compute' ? 0.32 : 0.48,
        emissive: selected ? 0x0ea5e9 : disconnected ? 0x881337 : 0x000000,
        emissiveIntensity: selected ? 0.42 : disconnected ? 0.35 : 0,
      })
    );
    partMatCache.set(key, m);
    return m;
  };

  for (const b of blocks) {
    const spec = SNAP_GRID_PART_CATALOG[b.partId];
    if (!spec) continue;
    const isSel = options?.selectedBlockId === b.id;
    const isDisc = options?.disconnectedIds?.has(b.id) ?? false;
    const mainMat = getPartMaterial(b.partId, isSel, isDisc);

    const bGroup = new THREE.Group();
    bGroup.position.set(b.gx * cellM, b.gy * cellM + yLift, b.gz * cellM);
    bGroup.rotation.y = (b.rotY90 * Math.PI) / 2;
    bGroup.userData.blockId = b.id;

    const sx = spec.dimensionsCells[0] * cellM * 0.94;
    const sy = spec.dimensionsCells[1] * cellM * 0.94;
    const sz = spec.dimensionsCells[2] * cellM * 0.94;

    if (
      b.partId === 'field_wheel_std' ||
      b.partId === 'mud_cleat_wheel'
    ) {
      const tireRadius = sy * 0.48;
      const tireWidth = sx * 0.72;
      const wheelSpin = new THREE.Group();
      const tireGeo = trackG(new THREE.CylinderGeometry(tireRadius, tireRadius, tireWidth, 20));
      tireGeo.rotateZ(Math.PI / 2);
      const tire = new THREE.Mesh(tireGeo, matRubber);
      tire.castShadow = true;
      tire.receiveShadow = true;
      const hubGeo = trackG(new THREE.CylinderGeometry(tireRadius * 0.52, tireRadius * 0.52, tireWidth * 1.05, 12));
      hubGeo.rotateZ(Math.PI / 2);
      const hub = new THREE.Mesh(hubGeo, isSel ? mainMat : matHub);
      wheelSpin.add(tire, hub);

      // Lugs around circumference
      const lugCount = b.partId === 'mud_cleat_wheel' ? 10 : 8;
      const lugGeo = trackG(new THREE.BoxGeometry(tireWidth * 0.92, tireRadius * 0.14, tireRadius * 0.16));
      for (let i = 0; i < lugCount; i++) {
        const ang = (i / lugCount) * Math.PI * 2;
        const lug = new THREE.Mesh(lugGeo, matRubber);
        lug.position.set(0, Math.cos(ang) * tireRadius * 0.97, Math.sin(ang) * tireRadius * 0.97);
        lug.rotation.x = ang;
        wheelSpin.add(lug);
      }
      bGroup.add(wheelSpin);
      wheelMeshes.push(wheelSpin);
    } else if (b.partId === 'heavy_track_pod') {
      const belt = new THREE.Mesh(trackG(new THREE.BoxGeometry(sx * 0.85, sy * 0.85, sz * 1.02)), matRubber);
      belt.castShadow = true;
      const bogie = new THREE.Mesh(trackG(new THREE.BoxGeometry(sx * 0.92, sy * 0.44, sz * 0.72)), mainMat);
      const rollerGeo = trackG(new THREE.CylinderGeometry(sy * 0.24, sy * 0.24, sx * 0.95, 12));
      rollerGeo.rotateZ(Math.PI / 2);
      const r1 = new THREE.Mesh(rollerGeo, matHub);
      r1.position.z = sz * 0.34;
      const r2 = new THREE.Mesh(rollerGeo, matHub);
      r2.position.z = -sz * 0.34;
      bGroup.add(belt, bogie, r1, r2);
      wheelMeshes.push(r1, r2);
    } else if (b.partId === 'powered_axle') {
      const tubeGeo = trackG(new THREE.CylinderGeometry(sy * 0.3, sy * 0.3, sx * 1.06, 12));
      tubeGeo.rotateZ(Math.PI / 2);
      const tube = new THREE.Mesh(tubeGeo, matDarkSteel);
      const motorCan = new THREE.Mesh(trackG(new THREE.BoxGeometry(sx * 0.48, sy * 0.72, sz * 0.72)), mainMat);
      motorCan.castShadow = true;
      bGroup.add(tube, motorCan);
    } else if (b.partId === 'steering_hinge' || b.partId === 'tool_arm_hinge') {
      const baseBlock = new THREE.Mesh(trackG(new THREE.BoxGeometry(sx * 0.8, sy * 0.48, sz * 0.8)), matDarkSteel);
      baseBlock.position.y = sy * 0.14;
      const pivot = new THREE.Group();
      const yoke = new THREE.Mesh(trackG(new THREE.BoxGeometry(sx * 0.65, sy * 0.56, sz * 0.92)), mainMat);
      yoke.position.y = -sy * 0.12;
      pivot.add(yoke);
      bGroup.add(baseBlock, pivot);
      if (b.partId === 'steering_hinge') steeringPivotMeshes.push(pivot);
      else hingePivotMeshes.push(pivot);
    } else if (b.partId === 'lidar_360_unit' || b.partId === 'surveillance_dome') {
      const plinth = new THREE.Mesh(trackG(new THREE.BoxGeometry(sx * 0.88, sy * 0.32, sz * 0.88)), matDarkSteel);
      plinth.position.y = -sy * 0.3;
      const spinner = new THREE.Mesh(
        trackG(new THREE.CylinderGeometry(sx * 0.38, sx * 0.4, sy * 0.56, 16)),
        b.partId === 'surveillance_dome' ? mainMat : matCyanLens
      );
      spinner.position.y = sy * 0.1;
      const cap = new THREE.Mesh(trackG(new THREE.CylinderGeometry(sx * 0.41, sx * 0.41, sy * 0.12, 16)), mainMat);
      cap.position.y = sy * 0.4;
      bGroup.add(plinth, spinner, cap);
      lidarSpinnerMeshes.push(spinner);
    } else if (b.partId === 'opencv_stereo_cam') {
      const bar = new THREE.Mesh(trackG(new THREE.BoxGeometry(sx, sy, sz * 0.72)), mainMat);
      bar.castShadow = true;
      const lensGeo = trackG(new THREE.CylinderGeometry(sy * 0.25, sy * 0.25, sz * 0.25, 12));
      lensGeo.rotateX(Math.PI / 2);
      const lensL = new THREE.Mesh(lensGeo, matCyanLens);
      lensL.position.set(-sx * 0.28, 0, sz * 0.36);
      const lensR = new THREE.Mesh(lensGeo, matCyanLens);
      lensR.position.set(sx * 0.28, 0, sz * 0.36);
      bGroup.add(bar, lensL, lensR);
    } else if (b.partId === 'solar_panel_wing') {
      const frame = new THREE.Mesh(trackG(new THREE.BoxGeometry(sx, sy * 0.7, sz)), matDarkSteel);
      const cells = new THREE.Mesh(trackG(new THREE.BoxGeometry(sx * 0.92, sy * 0.85, sz * 0.92)), matSolar);
      cells.position.y = sy * 0.12;
      bGroup.add(frame, cells);
    } else if (b.partId === 'laser_zapper_head') {
      const housing = new THREE.Mesh(trackG(new THREE.BoxGeometry(sx, sy * 0.65, sz)), matDarkSteel);
      const emitter = new THREE.Mesh(trackG(new THREE.CylinderGeometry(sx * 0.2, sx * 0.16, sy * 0.52, 12)), matLaserGlow);
      emitter.position.y = -sy * 0.42;
      bGroup.add(housing, emitter);
    } else {
      const box = new THREE.Mesh(trackG(new THREE.BoxGeometry(sx, sy, sz)), mainMat);
      box.castShadow = true;
      box.receiveShadow = true;
      const edge = new THREE.LineSegments(
        trackG(new THREE.EdgesGeometry(box.geometry)),
        trackM(new THREE.LineBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.45 }))
      );
      bGroup.add(box, edge);
    }

    // Invisible hitbox on Layer 1 for raycast face placement & selection
    const hitMesh = new THREE.Mesh(
      trackG(new THREE.BoxGeometry(cellM * 0.98, cellM * 0.98, cellM * 0.98)),
      trackM(new THREE.MeshBasicMaterial({ visible: false }))
    );
    hitMesh.layers.set(1);
    hitMesh.userData = { blockId: b.id, gx: b.gx, gy: b.gy, gz: b.gz };
    bGroup.add(hitMesh);
    hitboxes.push(hitMesh);

    blockGroups.set(b.id, bGroup);
    root.add(bGroup);
  }

  return {
    group: root,
    wheelMeshes,
    steeringPivotMeshes,
    hingePivotMeshes,
    lidarSpinnerMeshes,
    blockGroups,
    hitboxes,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
