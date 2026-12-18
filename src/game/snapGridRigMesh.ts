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
  trackLeftMeshes: THREE.Object3D[];
  trackRightMeshes: THREE.Object3D[];
  steeringPivotMeshes: THREE.Object3D[];
  hingePivotMeshes: THREE.Object3D[];
  armShoulderMeshes: THREE.Object3D[];
  armElbowMeshes: THREE.Object3D[];
  wristPivotMeshes: THREE.Object3D[];
  prismaticExtendMeshes: THREE.Object3D[];
  effectorJawMeshes: THREE.Object3D[];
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
  const trackLeftMeshes: THREE.Object3D[] = [];
  const trackRightMeshes: THREE.Object3D[] = [];
  const steeringPivotMeshes: THREE.Object3D[] = [];
  const hingePivotMeshes: THREE.Object3D[] = [];
  const armShoulderMeshes: THREE.Object3D[] = [];
  const armElbowMeshes: THREE.Object3D[] = [];
  const wristPivotMeshes: THREE.Object3D[] = [];
  const prismaticExtendMeshes: THREE.Object3D[] = [];
  const effectorJawMeshes: THREE.Object3D[] = [];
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
  const matChrome = trackM(
    new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.18, metalness: 0.9 })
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
  const matEmeraldGlow = trackM(
    new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x047857,
      emissiveIntensity: 0.45,
      roughness: 0.25,
      metalness: 0.3,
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
    } else if (
      b.partId === 'heavy_track_pod' ||
      b.partId === 'twin_bogie_track' ||
      b.partId === 'tracked_drive_base_std' ||
      b.partId === 'tracked_drive_base_heavy'
    ) {
      const isHeavyBase = b.partId === 'tracked_drive_base_heavy';
      const isBase = b.partId === 'tracked_drive_base_std' || isHeavyBase;
      const belt = new THREE.Mesh(
        trackG(new THREE.BoxGeometry(sx * 0.86, sy * 0.78, sz * 1.02)),
        matRubber
      );
      belt.castShadow = true;
      const bogie = new THREE.Mesh(
        trackG(new THREE.BoxGeometry(sx * 0.94, sy * 0.38, sz * 0.78)),
        isBase ? matDarkSteel : mainMat
      );
      const rollerCount = isHeavyBase ? 5 : b.partId === 'twin_bogie_track' || isBase ? 4 : 2;
      const rollerGeo = trackG(new THREE.CylinderGeometry(sy * 0.22, sy * 0.22, sx * 0.98, 12));
      rollerGeo.rotateZ(Math.PI / 2);
      const rollers: THREE.Mesh[] = [];
      for (let rIdx = 0; rIdx < rollerCount; rIdx++) {
        const zFrac =
          rollerCount === 5
            ? -0.38 + rIdx * 0.19
            : rollerCount === 4
            ? -0.36 + rIdx * 0.24
            : rIdx === 0
            ? 0.34
            : -0.34;
        const rMesh = new THREE.Mesh(rollerGeo, matHub);
        rMesh.position.set(0, -sy * 0.1, sz * zFrac);
        rollers.push(rMesh);
      }

      if (isBase || b.partId === 'twin_bogie_track') {
        const rockerGroup = new THREE.Group();
        const driveSprocketGeo = trackG(
          new THREE.CylinderGeometry(sy * 0.27, sy * 0.27, sx * 0.96, 14)
        );
        driveSprocketGeo.rotateZ(Math.PI / 2);
        const topSprocket = new THREE.Mesh(driveSprocketGeo, matHub);
        topSprocket.position.set(0, isHeavyBase ? sy * 0.28 : sy * 0.22, isHeavyBase ? -sz * 0.28 : 0);

        const frontIdler = new THREE.Mesh(driveSprocketGeo, matDarkSteel);
        frontIdler.position.set(0, sy * 0.04, sz * 0.42);

        const sideRail = new THREE.Mesh(
          trackG(new THREE.BoxGeometry(sx * 0.78, sy * 0.22, sz * 0.88)),
          isHeavyBase ? mainMat : matDarkSteel
        );
        sideRail.position.y = sy * 0.12;

        // Mounting bracket flange linking back toward chassis spine
        const mountBracket = new THREE.Mesh(
          trackG(new THREE.BoxGeometry(sx * 0.44, sy * 0.32, sz * 0.44)),
          matHub
        );
        mountBracket.position.set(b.gx < 0 ? sx * 0.38 : -sx * 0.38, sy * 0.2, 0);

        // Tread cleats for visual track motion
        const cleatGeo = trackG(new THREE.BoxGeometry(sx * 0.88, sy * 0.07, sz * 0.08));
        for (let c = -3; c <= 3; c++) {
          const cleat = new THREE.Mesh(cleatGeo, matRubber);
          cleat.position.set(0, sy * 0.41, (c / 3) * sz * 0.42);
          rockerGroup.add(cleat);
        }

        rockerGroup.add(belt, bogie, sideRail, topSprocket, frontIdler, ...rollers);
        if (isBase) rockerGroup.add(mountBracket);
        bGroup.add(rockerGroup);
        const trackSpinTargets = [topSprocket, frontIdler, ...rollers];
        wheelMeshes.push(...trackSpinTargets);
        if (b.gx <= 0) trackLeftMeshes.push(...trackSpinTargets);
        else trackRightMeshes.push(...trackSpinTargets);
      } else {
        bGroup.add(belt, bogie, ...rollers);
        wheelMeshes.push(...rollers);
        if (b.gx <= 0) trackLeftMeshes.push(...rollers);
        else trackRightMeshes.push(...rollers);
      }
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
      else {
        hingePivotMeshes.push(pivot);
        armShoulderMeshes.push(pivot);
      }
    } else if (b.partId === 'articulated_arm_boom') {
      const turretBase = new THREE.Mesh(
        trackG(new THREE.CylinderGeometry(sx * 0.42, sx * 0.48, sy * 0.32, 14)),
        matDarkSteel
      );
      turretBase.position.y = -sy * 0.32;
      const shoulderPivot = new THREE.Group();
      shoulderPivot.position.y = -sy * 0.15;
      const lowerBoom = new THREE.Mesh(
        trackG(new THREE.BoxGeometry(sx * 0.46, sy * 0.72, sz * 0.38)),
        mainMat
      );
      lowerBoom.position.set(0, sy * 0.25, sz * 0.08);
      lowerBoom.castShadow = true;
      const piston = new THREE.Mesh(
        trackG(new THREE.CylinderGeometry(sx * 0.11, sx * 0.11, sy * 0.58, 10)),
        matHub
      );
      piston.position.set(0, sy * 0.2, -sz * 0.12);
      const elbowJoint = new THREE.Group();
      elbowJoint.position.set(0, sy * 0.55, sz * 0.12);
      const upperArm = new THREE.Mesh(
        trackG(new THREE.BoxGeometry(sx * 0.38, sy * 0.28, sz * 0.78)),
        mainMat
      );
      upperArm.position.set(0, 0, sz * 0.3);
      elbowJoint.add(upperArm);
      shoulderPivot.add(lowerBoom, piston, elbowJoint);
      bGroup.add(turretBase, shoulderPivot);
      hingePivotMeshes.push(shoulderPivot, elbowJoint);
      armShoulderMeshes.push(shoulderPivot);
      armElbowMeshes.push(elbowJoint);
    } else if (b.partId === 'telescopic_arm_extension') {
      const outerSleeve = new THREE.Mesh(
        trackG(new THREE.BoxGeometry(sx * 0.72, sy * 0.65, sz * 0.75)),
        matDarkSteel
      );
      const collar = new THREE.Mesh(
        trackG(new THREE.BoxGeometry(sx * 0.84, sy * 0.78, sz * 0.18)),
        mainMat
      );
      collar.position.z = sz * 0.32;
      const innerSlider = new THREE.Group();
      const rod = new THREE.Mesh(
        trackG(new THREE.BoxGeometry(sx * 0.46, sy * 0.44, sz * 0.85)),
        matChrome
      );
      rod.position.z = sz * 0.35;
      const tipFlange = new THREE.Mesh(
        trackG(new THREE.BoxGeometry(sx * 0.62, sy * 0.56, sz * 0.14)),
        matHub
      );
      tipFlange.position.z = sz * 0.78;
      innerSlider.add(rod, tipFlange);
      bGroup.add(outerSleeve, collar, innerSlider);
      prismaticExtendMeshes.push(innerSlider);
    } else if (b.partId === 'rotary_wrist_hinge') {
      const collar = new THREE.Mesh(
        trackG(new THREE.CylinderGeometry(sx * 0.42, sx * 0.42, sy * 0.34, 16)),
        matDarkSteel
      );
      collar.position.y = -sy * 0.2;
      const rotaryTurret = new THREE.Group();
      const drum = new THREE.Mesh(
        trackG(new THREE.CylinderGeometry(sx * 0.36, sx * 0.36, sy * 0.4, 16)),
        mainMat
      );
      drum.position.y = sy * 0.08;
      const mountTab = new THREE.Mesh(
        trackG(new THREE.BoxGeometry(sx * 0.55, sy * 0.22, sz * 0.72)),
        matHub
      );
      mountTab.position.set(0, sy * 0.26, sz * 0.14);
      rotaryTurret.add(drum, mountTab);
      bGroup.add(collar, rotaryTurret);
      steeringPivotMeshes.push(rotaryTurret);
      wristPivotMeshes.push(rotaryTurret);
    } else if (b.partId === 'articulated_claw_cutter') {
      const wristBlock = new THREE.Mesh(
        trackG(new THREE.BoxGeometry(sx * 0.65, sy * 0.44, sz * 0.45)),
        matDarkSteel
      );
      wristBlock.position.z = -sz * 0.22;
      const clawPivot = new THREE.Group();
      const fingerGeo = trackG(new THREE.BoxGeometry(sx * 0.14, sy * 0.22, sz * 0.62));
      const leftFinger = new THREE.Mesh(fingerGeo, mainMat);
      leftFinger.position.set(-sx * 0.22, 0, sz * 0.22);
      leftFinger.rotation.y = 0.22;
      const rightFinger = new THREE.Mesh(fingerGeo, mainMat);
      rightFinger.position.set(sx * 0.22, 0, sz * 0.22);
      rightFinger.rotation.y = -0.22;
      const shearBlade = new THREE.Mesh(
        trackG(new THREE.BoxGeometry(sx * 0.34, sy * 0.08, sz * 0.36)),
        matHub
      );
      shearBlade.position.set(0, -sy * 0.08, sz * 0.26);
      clawPivot.add(leftFinger, rightFinger, shearBlade);
      bGroup.add(wristBlock, clawPivot);
      hingePivotMeshes.push(clawPivot);
      effectorJawMeshes.push(leftFinger, rightFinger);
    } else if (b.partId === 'precision_pruner_effector') {
      const housing = new THREE.Mesh(
        trackG(new THREE.BoxGeometry(sx * 0.68, sy * 0.48, sz * 0.5)),
        matDarkSteel
      );
      housing.position.z = -sz * 0.18;
      const cutterPivot = new THREE.Group();
      const leftJaw = new THREE.Mesh(
        trackG(new THREE.BoxGeometry(sx * 0.1, sy * 0.16, sz * 0.56)),
        matChrome
      );
      leftJaw.position.set(-sx * 0.16, 0, sz * 0.22);
      leftJaw.rotation.y = 0.18;
      const rightJaw = new THREE.Mesh(
        trackG(new THREE.BoxGeometry(sx * 0.1, sy * 0.16, sz * 0.56)),
        matChrome
      );
      rightJaw.position.set(sx * 0.16, 0, sz * 0.22);
      rightJaw.rotation.y = -0.18;
      const brushHead = new THREE.Mesh(
        trackG(new THREE.SphereGeometry(sx * 0.16, 10, 10)),
        matHub
      );
      brushHead.position.set(0, sy * 0.18, sz * 0.3);
      const canopyLed = new THREE.Mesh(
        trackG(new THREE.CylinderGeometry(sx * 0.1, sx * 0.1, sy * 0.14, 10)),
        matEmeraldGlow
      );
      canopyLed.position.set(0, sy * 0.28, -sz * 0.05);
      cutterPivot.add(leftJaw, rightJaw, brushHead, canopyLed);
      bGroup.add(housing, cutterPivot);
      hingePivotMeshes.push(cutterPivot);
      effectorJawMeshes.push(leftJaw, rightJaw);
    } else if (b.partId === 'soil_auger_planter') {
      const hopper = new THREE.Mesh(
        trackG(new THREE.CylinderGeometry(sx * 0.34, sx * 0.26, sy * 0.42, 12)),
        mainMat
      );
      hopper.position.y = sy * 0.22;
      const collar = new THREE.Mesh(
        trackG(new THREE.BoxGeometry(sx * 0.64, sy * 0.18, sz * 0.64)),
        matDarkSteel
      );
      collar.position.y = -sy * 0.04;
      const plungeGroup = new THREE.Group();
      const augerCone = new THREE.Mesh(
        trackG(new THREE.ConeGeometry(sx * 0.16, sy * 0.56, 8)),
        matChrome
      );
      augerCone.rotation.x = Math.PI;
      augerCone.position.y = -sy * 0.36;
      plungeGroup.add(augerCone);
      bGroup.add(hopper, collar, plungeGroup);
      prismaticExtendMeshes.push(plungeGroup);
      lidarSpinnerMeshes.push(augerCone);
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
    } else if (b.partId === 'ultrasonic_sonar_array') {
      const bar = new THREE.Mesh(trackG(new THREE.BoxGeometry(sx, sy * 0.72, sz * 0.65)), matDarkSteel);
      bar.castShadow = true;
      const coneGeo = trackG(new THREE.CylinderGeometry(sy * 0.24, sy * 0.28, sz * 0.36, 14));
      coneGeo.rotateX(Math.PI / 2);
      const podL = new THREE.Mesh(coneGeo, matChrome);
      podL.position.set(-sx * 0.32, 0, sz * 0.34);
      podL.rotation.y = 0.34;
      const podC = new THREE.Mesh(coneGeo, matCyanLens);
      podC.position.set(0, 0, sz * 0.38);
      const podR = new THREE.Mesh(coneGeo, matChrome);
      podR.position.set(sx * 0.32, 0, sz * 0.34);
      podR.rotation.y = -0.34;
      bGroup.add(bar, podL, podC, podR);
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
    trackLeftMeshes,
    trackRightMeshes,
    steeringPivotMeshes,
    hingePivotMeshes,
    armShoulderMeshes,
    armElbowMeshes,
    wristPivotMeshes,
    prismaticExtendMeshes,
    effectorJawMeshes,
    lidarSpinnerMeshes,
    blockGroups,
    hitboxes,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
