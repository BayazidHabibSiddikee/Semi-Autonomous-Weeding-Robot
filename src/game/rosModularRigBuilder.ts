import * as THREE from 'three';
import {
  CAD_FINISH_PALETTE,
  CadBotBlueprint,
  CadRenderMode,
} from './cadBotCatalog';
import {
  PlacedRobotModule,
  ROS_MODULE_CATALOG,
  RosLocomotionType,
  RosModuleId,
  RosSandboxState,
} from './rosPhysicsEngine';

export interface RosModularRigHandle {
  root: THREE.Group;
  chassisTiltGroup: THREE.Group;
  hitboxes: THREE.Mesh[];
  instanceIds: string[];
  applyBlueprint: (bp: CadBotBlueprint) => void;
  setRenderMode: (mode: CadRenderMode) => void;
  setShowTfAxes: (show: boolean) => void;
  stepModularSimulation: (params: {
    bp: CadBotBlueprint;
    explodeFactor: number;
    dt: number;
    elapsed: number;
    spinDrive: boolean;
    testPayload: boolean;
    sandboxActive: boolean;
    sandboxState: RosSandboxState;
    selectedInstanceId: string | null;
    hoveredInstanceId: string | null;
  }) => void;
  getModuleWorldCenter: (instanceId: string, outVec: THREE.Vector3) => void;
  getBoundingBoxWorld: (outBox: THREE.Box3) => void;
  dispose: () => void;
}

interface ModuleNodeEntry {
  placed: PlacedRobotModule;
  mountGroup: THREE.Group; // parentLink transform + base poseMm
  jointPivot: THREE.Group; // live joint motion + gait/wheel rotation
  visualGroup: THREE.Group; // mesh geometry + explode offset
  tfAxis: THREE.AxesHelper;
  hitbox: THREE.Mesh;
  localExplodeDir: THREE.Vector3;
  sizeM: THREE.Vector3;
  subSpinners: THREE.Object3D[];
  legPivotKnee?: THREE.Object3D;
}

// Convert ROS coordinate (x fwd, y left, z up) in mm -> Three.js (x fwd, y up, z right) in meters
function rosMmToThreePos(xMm: number, yMm: number, zMm: number, out: THREE.Vector3): THREE.Vector3 {
  return out.set(xMm * 0.001, zMm * 0.001, -yMm * 0.001);
}

// Convert ROS RPY (about X fwd, Y left, Z up) -> Three.js Quaternion (about X fwd, Y up, Z right)
function rosRpyDegToThreeQuat(rollDeg: number, pitchDeg: number, yawDeg: number, out: THREE.Quaternion): THREE.Quaternion {
  // In Three.js: +X = +X_ros, +Y = +Z_ros, +Z = -Y_ros
  const qx = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), THREE.MathUtils.degToRad(rollDeg));
  const qy = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, -1), THREE.MathUtils.degToRad(pitchDeg));
  const qz = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(yawDeg));
  return out.copy(qz).multiply(qy).multiply(qx);
}

function rosAxisToThreeVec(axis: 'x' | 'y' | 'z', out: THREE.Vector3): THREE.Vector3 {
  if (axis === 'x') return out.set(1, 0, 0);
  if (axis === 'y') return out.set(0, 0, -1); // +Y_ros left = -Z_three
  return out.set(0, 1, 0); // +Z_ros up = +Y_three
}

export function buildRosModularRig(bp: CadBotBlueprint): RosModularRigHandle {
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
  const shadowed = <T extends THREE.Mesh>(m: T): T => {
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };

  const finish = CAD_FINISH_PALETTE.find((f) => f.id === bp.chassisFinish) ?? CAD_FINISH_PALETTE[0];
  const matPrimary = trackM(
    new THREE.MeshStandardMaterial({
      color: finish.primaryHex,
      roughness: finish.roughness,
      metalness: finish.metalness,
    })
  );
  const matSecondary = trackM(
    new THREE.MeshStandardMaterial({
      color: finish.secondaryHex,
      roughness: 0.42,
      metalness: 0.65,
    })
  );
  const matAccent = trackM(
    new THREE.MeshStandardMaterial({
      color: bp.accentHex,
      roughness: 0.3,
      metalness: 0.35,
    })
  );
  const matSteel = trackM(
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.22, metalness: 0.88 })
  );
  const matDark = trackM(
    new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.5, metalness: 0.68 })
  );
  const matTire = trackM(
    new THREE.MeshStandardMaterial({ color: 0x181b20, roughness: 0.88, metalness: 0.05 })
  );
  const matOptic = trackM(
    new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.12, metalness: 0.25 })
  );
  const matSolar = trackM(
    new THREE.MeshStandardMaterial({ color: 0x0f294a, roughness: 0.2, metalness: 0.62 })
  );
  const matHopper = trackM(
    new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.22,
      metalness: 0.1,
      transparent: true,
      opacity: 0.62,
    })
  );
  const matBattery = trackM(
    new THREE.MeshStandardMaterial({ color: 0x059669, roughness: 0.38, metalness: 0.22 })
  );
  const matArm = trackM(
    new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.32, metalness: 0.48 })
  );
  const matPcbGreen = trackM(
    new THREE.MeshStandardMaterial({ color: 0x0f6b4a, roughness: 0.45, metalness: 0.16 })
  );
  const matPcbBlue = trackM(
    new THREE.MeshStandardMaterial({ color: 0x164e9a, roughness: 0.42, metalness: 0.18 })
  );
  const matCopperGold = trackM(
    new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.22, metalness: 0.88 })
  );
  const matBeacon = trackM(new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));

  const root = new THREE.Group();
  root.name = 'RosModularRobotRoot';

  const chassisTiltGroup = new THREE.Group();
  chassisTiltGroup.name = 'base_link_suspension';
  root.add(chassisTiltGroup);

  const baseTfAxis = new THREE.AxesHelper(0.08);
  baseTfAxis.name = 'TF_base_link';
  chassisTiltGroup.add(baseTfAxis);

  const linkGroupMap = new Map<string, THREE.Group>();
  linkGroupMap.set('base_link', chassisTiltGroup);

  const entries: ModuleNodeEntry[] = [];
  const hitboxes: THREE.Mesh[] = [];
  const hitboxMat = trackM(new THREE.MeshBasicMaterial({ visible: false }));
  const placedList = (bp.rosModules ?? []).filter((m) => m.enabled);

  // Create hierarchical mount groups first so any parent-child ordering resolves cleanly
  const nodeBuckets = new Map<string, { mount: THREE.Group; pivot: THREE.Group }>();
  for (const placed of placedList) {
    const mount = new THREE.Group();
    mount.name = `Joint_${placed.jointName}`;
    const pivot = new THREE.Group();
    pivot.name = `Link_${placed.linkName}`;
    mount.add(pivot);
    linkGroupMap.set(placed.linkName, pivot);
    nodeBuckets.set(placed.instanceId, { mount, pivot });
  }

  for (const placed of placedList) {
    const spec = ROS_MODULE_CATALOG[placed.moduleId];
    const bucket = nodeBuckets.get(placed.instanceId);
    if (!spec || !bucket) continue;

    const parentObj = linkGroupMap.get(placed.parentLink) ?? chassisTiltGroup;
    parentObj.add(bucket.mount);

    rosMmToThreePos(placed.poseMm.x, placed.poseMm.y, placed.poseMm.z, bucket.mount.position);
    rosRpyDegToThreeQuat(
      placed.poseMm.rollDeg,
      placed.poseMm.pitchDeg,
      placed.poseMm.yawDeg,
      bucket.mount.quaternion
    );

    const visualGroup = new THREE.Group();
    visualGroup.name = `ModuleVisual_${placed.instanceId}`;
    visualGroup.scale.setScalar(THREE.MathUtils.clamp(placed.scale, 0.5, 2.0));
    bucket.pivot.add(visualGroup);

    const tfAxis = new THREE.AxesHelper(0.045);
    tfAxis.name = `TF_${placed.linkName}`;
    bucket.pivot.add(tfAxis);

    const subSpinners: THREE.Object3D[] = [];
    let legPivotKnee: THREE.Object3D | undefined;

    // Build detailed composite PBR sub-assembly per module geometryKind
    const kind = spec.geometryKind;
    const sx = spec.sizeMm.x * 0.001;
    const sy = spec.sizeMm.y * 0.001; // ROS left-right -> Three.js Z
    const sz = spec.sizeMm.z * 0.001; // ROS vertical -> Three.js Y

    if (kind === 'wheel' || kind === 'mecanum') {
      const radius = sx * 0.5;
      const width = sy;
      const tireGeo = trackG(new THREE.CylinderGeometry(radius, radius, width, 24));
      tireGeo.rotateX(Math.PI / 2);
      visualGroup.add(shadowed(new THREE.Mesh(tireGeo, kind === 'mecanum' ? matDark : matTire)));

      const rimGeo = trackG(new THREE.CylinderGeometry(radius * 0.65, radius * 0.65, width + 0.003, 18));
      rimGeo.rotateX(Math.PI / 2);
      visualGroup.add(shadowed(new THREE.Mesh(rimGeo, kind === 'mecanum' ? matOptic : matAccent)));

      const hubGeo = trackG(new THREE.CylinderGeometry(radius * 0.28, radius * 0.28, width + 0.007, 12));
      hubGeo.rotateX(Math.PI / 2);
      visualGroup.add(shadowed(new THREE.Mesh(hubGeo, matSteel)));

      const rollerCount = kind === 'mecanum' ? 10 : 12;
      const lugGeo = trackG(
        new THREE.BoxGeometry(radius * 0.16, radius * 0.12, kind === 'mecanum' ? width * 0.68 : width * 0.85)
      );
      for (let i = 0; i < rollerCount; i++) {
        const ang = (i * Math.PI * 2) / rollerCount;
        const lug = new THREE.Mesh(lugGeo, kind === 'mecanum' ? matSteel : matTire);
        lug.position.set(Math.cos(ang) * (radius + 0.001), Math.sin(ang) * (radius + 0.001), 0);
        lug.rotation.z = ang + Math.PI / 2;
        if (kind === 'mecanum') lug.rotation.y = Math.PI / 4;
        visualGroup.add(lug);
      }
    } else if (kind === 'track_pod') {
      const belt = shadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(sx * 0.86, sz * 0.72, sy)), matTire));
      visualGroup.add(belt);
      const frame = shadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(sx * 0.68, sz * 0.42, sy + 0.006)), matSecondary));
      visualGroup.add(frame);
      for (const bx of [-sx * 0.36, 0, sx * 0.36]) {
        const bogie = shadowed(new THREE.Mesh(trackG(new THREE.CylinderGeometry(sz * 0.46, sz * 0.46, sy * 1.04, 18)), matAccent));
        bogie.rotation.x = Math.PI / 2;
        bogie.position.x = bx;
        visualGroup.add(bogie);
        subSpinners.push(bogie);
      }
    } else if (kind === 'quad_leg') {
      const hipMotor = shadowed(new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.022, 0.022, 0.038, 16)), matDark));
      hipMotor.rotation.x = Math.PI / 2;
      visualGroup.add(hipMotor);

      const thigh = shadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(0.026, 0.072, 0.024)), matArm));
      thigh.position.set(-0.012, -0.034, 0);
      thigh.rotation.z = -0.34;
      visualGroup.add(thigh);

      const kneePivot = new THREE.Group();
      kneePivot.position.set(-0.024, -0.068, 0);
      const kneePin = shadowed(new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.014, 0.014, 0.03, 12)), matSteel));
      kneePin.rotation.x = Math.PI / 2;
      kneePivot.add(kneePin);

      const shin = shadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(0.018, 0.074, 0.018)), matSecondary));
      shin.position.set(0.012, -0.036, 0);
      shin.rotation.z = 0.28;
      kneePivot.add(shin);

      const foot = shadowed(new THREE.Mesh(trackG(new THREE.SphereGeometry(0.015, 12, 10)), matTire));
      foot.position.set(0.022, -0.072, 0);
      kneePivot.add(foot);
      legPivotKnee = kneePivot;
      visualGroup.add(kneePivot);
    } else if (kind === 'pontoon') {
      const hullGeo = trackG(new THREE.CapsuleGeometry(sz * 0.48, sx - sz, 8, 16));
      hullGeo.rotateZ(Math.PI / 2);
      visualGroup.add(shadowed(new THREE.Mesh(hullGeo, matPrimary)));
      const strake = shadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(sx * 0.8, 0.014, sy * 1.04)), matSecondary));
      strake.position.y = 0.008;
      visualGroup.add(strake);
      const bow = shadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(0.09, 0.018, sy * 0.78)), matAccent));
      bow.position.set(sx * 0.3, sz * 0.38, 0);
      visualGroup.add(bow);
    } else if (kind === 'thruster') {
      const shroud = shadowed(new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.028, 0.028, 0.048, 16, 1, true)), matDark));
      shroud.rotation.z = Math.PI / 2;
      visualGroup.add(shroud);
      const hub = new THREE.Group();
      const b1 = new THREE.Mesh(trackG(new THREE.BoxGeometry(0.008, 0.044, 0.01)), matAccent);
      const b2 = new THREE.Mesh(trackG(new THREE.BoxGeometry(0.008, 0.044, 0.01)), matAccent);
      b2.rotation.x = Math.PI / 2;
      hub.add(b1, b2);
      subSpinners.push(hub);
      visualGroup.add(hub);
    } else if (kind === 'rail') {
      visualGroup.add(shadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(sx, sz, sy)), matSteel)));
      const slot = shadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(sx * 0.96, sz * 0.36, sy + 0.004)), matDark));
      visualGroup.add(slot);
    } else if (kind === 'arch') {
      const top = shadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(sx * 0.9, 0.022, sy * 0.85)), matPrimary));
      top.position.y = sz * 0.38;
      visualGroup.add(top);
      for (const side of [-1, 1]) {
        const leg = shadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(sx * 0.34, sz * 0.78, 0.018)), matPrimary));
        leg.position.set(0, 0, side * sy * 0.42);
        leg.rotation.x = side * -0.18;
        visualGroup.add(leg);
      }
    } else if (kind === 'plate') {
      visualGroup.add(shadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(sx, sz, sy)), matPrimary)));
      const trim = shadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(sx * 0.86, sz * 0.45, sy + 0.008)), matAccent));
      visualGroup.add(trim);
    } else if (kind === 'mast') {
      const collar = shadowed(new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.018, 0.022, 0.022, 16)), matSteel));
      collar.position.y = -sz * 0.42;
      visualGroup.add(collar);
      const pole = shadowed(new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.009, 0.011, sz, 14)), matDark));
      visualGroup.add(pole);
    } else if (kind === 'battery') {
      visualGroup.add(shadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(sx, sz, sy)), matBattery)));
      const strap = shadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(sx * 0.25, sz + 0.004, sy + 0.004)), matDark));
      visualGroup.add(strap);
    } else if (kind === 'compute') {
      visualGroup.add(shadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(sx, sz, sy)), matDark)));
      const sink = shadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(sx * 0.8, 0.01, sy * 0.85)), matSteel));
      sink.position.y = sz * 0.48;
      visualGroup.add(sink);
    } else if (kind === 'solar') {
      visualGroup.add(shadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(sx, sz, sy)), matSteel)));
      const cells = shadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(sx * 0.94, sz * 0.6, sy * 0.94)), matSolar));
      cells.position.y = sz * 0.35;
      visualGroup.add(cells);
    } else if (kind === 'lidar') {
      const base = shadowed(new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.026, 0.028, 0.014, 18)), matSteel));
      base.position.y = -0.012;
      visualGroup.add(base);
      const rotor = shadowed(new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.024, 0.024, 0.018, 18)), matOptic));
      rotor.position.y = 0.004;
      subSpinners.push(rotor);
      visualGroup.add(rotor);
      const cap = shadowed(new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.025, 0.025, 0.008, 18)), matDark));
      cap.position.y = 0.017;
      visualGroup.add(cap);
    } else if (kind === 'camera') {
      visualGroup.add(shadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(sx, sz, sy)), matDark)));
      for (const lz of [-sy * 0.28, sy * 0.28]) {
        const lens = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.011, 0.011, 0.012, 14)), matOptic);
        lens.rotation.z = Math.PI / 2;
        lens.position.set(sx * 0.48, 0, lz);
        visualGroup.add(lens);
      }
    } else if (kind === 'gnss') {
      visualGroup.add(shadowed(new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.025, 0.028, 0.018, 18)), matSteel)));
      const dome = new THREE.Mesh(trackG(new THREE.SphereGeometry(0.01, 12, 10)), matBeacon);
      dome.position.y = 0.014;
      visualGroup.add(dome);
    } else if (kind === 'radar') {
      visualGroup.add(shadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(sx, sz, sy)), matSecondary)));
      const radome = new THREE.Mesh(trackG(new THREE.BoxGeometry(0.008, sz * 0.65, sy * 0.78)), matOptic);
      radome.position.x = sx * 0.48;
      visualGroup.add(radome);
    } else if (kind === 'turret') {
      const mount = shadowed(new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.028, 0.032, 0.022, 16)), matDark));
      visualGroup.add(mount);
      const barrel = shadowed(new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.01, 0.014, 0.072, 14)), matAccent));
      barrel.rotation.z = -Math.PI / 2.2;
      barrel.position.set(0.026, -0.018, 0);
      visualGroup.add(barrel);
      const emitter = new THREE.Mesh(trackG(new THREE.SphereGeometry(0.008, 10, 10)), matBeacon);
      emitter.position.set(0.056, -0.026, 0);
      visualGroup.add(emitter);
    } else if (kind === 'arm_link') {
      const hub = shadowed(new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.02, 0.02, 0.042, 16)), matDark));
      hub.rotation.x = Math.PI / 2;
      visualGroup.add(hub);
      const boom = shadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(sx, sz * 0.72, sy * 0.75)), matArm));
      boom.position.x = sx * 0.45;
      visualGroup.add(boom);
      const tipJoint = shadowed(new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.015, 0.015, 0.038, 14)), matSteel));
      tipJoint.rotation.x = Math.PI / 2;
      tipJoint.position.x = sx * 0.9;
      visualGroup.add(tipJoint);
    } else if (kind === 'scoop') {
      const bar = shadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(0.018, 0.016, sy)), matSteel));
      visualGroup.add(bar);
      for (const tz of [-sy * 0.38, -sy * 0.14, sy * 0.14, sy * 0.38]) {
        const tine = shadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(sx, 0.008, 0.014)), matAccent));
        tine.position.set(sx * 0.48, -0.012, tz);
        tine.rotation.z = -0.15;
        visualGroup.add(tine);
      }
    } else if (kind === 'mcu_board') {
      // Multi-layer PCB + QFP/BGA IC package + brushed heatsink/RF shield + gold pin headers
      const pcbMat = spec.id === 'stm32h7_rt_mcu' || spec.id === 'hailo8_npu_hat' ? matPcbBlue : matPcbGreen;
      const pcb = shadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(sx, 0.004, sy)), pcbMat));
      visualGroup.add(pcb);
      const icPkg = shadowed(
        new THREE.Mesh(
          trackG(new THREE.BoxGeometry(sx * 0.44, sz * 0.52, sy * 0.48)),
          spec.id === 'hailo8_npu_hat' ? matSteel : matDark
        )
      );
      icPkg.position.set(-sx * 0.06, sz * 0.28, 0);
      visualGroup.add(icPkg);
      if (spec.id === 'hailo8_npu_hat') {
        for (let fi = -2; fi <= 2; fi++) {
          const fin = shadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(sx * 0.42, 0.005, 0.003)), matSteel));
          fin.position.set(-sx * 0.06, sz * 0.56, fi * sy * 0.09);
          visualGroup.add(fin);
        }
      }
      for (const hz of [-sy * 0.38, sy * 0.38]) {
        const hdr = shadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(sx * 0.72, 0.005, 0.004)), matCopperGold));
        hdr.position.set(0, 0.004, hz);
        visualGroup.add(hdr);
      }
      const statusLed = new THREE.Mesh(trackG(new THREE.BoxGeometry(0.004, 0.003, 0.004)), matBeacon);
      statusLed.position.set(sx * 0.36, 0.004, 0);
      visualGroup.add(statusLed);
    } else if (kind === 'pcb_ic') {
      // Compact breakout PCB + central silicon IC + gull-wing lead frames + JST socket
      const pcb = shadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(sx, 0.0035, sy)), matPcbBlue));
      visualGroup.add(pcb);
      const die = shadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(sx * 0.38, sz * 0.45, sy * 0.42)), matDark));
      die.position.set(0, sz * 0.24, 0);
      visualGroup.add(die);
      const leads = shadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(sx * 0.46, 0.002, sy * 0.5)), matCopperGold));
      leads.position.set(0, 0.003, 0);
      visualGroup.add(leads);
      const jst = shadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(0.009, 0.006, sy * 0.42)), matSteel));
      jst.position.set(-sx * 0.34, 0.005, 0);
      visualGroup.add(jst);
    } else if (kind === 'power_ic') {
      // Power BMS / Motor Driver IC PCB + shielded inductor + aluminum heat spreader + XT60/screw block
      const pcb = shadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(sx, 0.0045, sy)), matPcbGreen));
      visualGroup.add(pcb);
      const spreader = shadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(sx * 0.48, sz * 0.65, sy * 0.52)), matAccent));
      spreader.position.set(-sx * 0.08, sz * 0.34, 0);
      visualGroup.add(spreader);
      const coil = shadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(sx * 0.24, sz * 0.42, sy * 0.32)), matDark));
      coil.position.set(sx * 0.26, sz * 0.24, -sy * 0.16);
      visualGroup.add(coil);
      const term = shadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(0.012, 0.009, sy * 0.55)), matCopperGold));
      term.position.set(sx * 0.36, 0.006, sy * 0.15);
      visualGroup.add(term);
    } else if (kind === 'rf_transceiver') {
      // LoRa + CAN-FD RF module with shielded transceiver chip + vertical 915MHz SMA whip antenna
      const pcb = shadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(sx, 0.004, sy)), matPcbBlue));
      visualGroup.add(pcb);
      const rfShield = shadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(sx * 0.46, 0.008, sy * 0.52)), matSteel));
      rfShield.position.set(0.004, 0.006, 0);
      visualGroup.add(rfShield);
      const smaBase = shadowed(new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.004, 0.005, 0.009, 12)), matCopperGold));
      smaBase.position.set(-sx * 0.38, 0.006, 0);
      visualGroup.add(smaBase);
      const whip = shadowed(new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.0022, 0.003, sz * 0.9, 10)), matDark));
      whip.position.set(-sx * 0.38, sz * 0.48, 0);
      visualGroup.add(whip);
    } else if (kind === 'soil_probe') {
      // Linear soil NPK actuator body + 3 stainless sensor tines
      const housing = shadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(sx, sz * 0.45, sy)), matSecondary));
      housing.position.y = sz * 0.24;
      visualGroup.add(housing);
      const collar = shadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(sx * 0.84, 0.012, sy * 0.84)), matOptic));
      collar.position.y = 0;
      visualGroup.add(collar);
      for (const tz of [-sy * 0.25, 0, sy * 0.25]) {
        const tine = shadowed(new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.0028, 0.0014, sz * 0.52, 10)), matSteel));
        tine.position.set(0, -sz * 0.26, tz);
        visualGroup.add(tine);
      }
    } else if (kind === 'light_bar') {
      // Extruded aluminum canopy light bar + white/UV emitter array
      const body = shadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(sx, sz, sy)), matDark));
      visualGroup.add(body);
      const lensStrip = new THREE.Mesh(trackG(new THREE.BoxGeometry(sx * 0.72, 0.005, sy * 0.9)), matBeacon);
      lensStrip.position.y = -sz * 0.46;
      visualGroup.add(lensStrip);
    } else {
      // hopper / cargo bay
      const tray = shadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(sx, sz * 0.85, sy)), matHopper));
      visualGroup.add(tray);
      const rim = shadowed(new THREE.Mesh(trackG(new THREE.BoxGeometry(sx * 1.04, 0.014, sy * 1.04)), matAccent));
      rim.position.y = sz * 0.42;
      visualGroup.add(rim);
    }

    // Raycast Hitbox on Layer 1
    const hx = Math.max(0.045, sx + 0.015);
    const hy = Math.max(0.04, sz + 0.015);
    const hz = Math.max(0.045, sy + 0.015);
    const hitMesh = new THREE.Mesh(trackG(new THREE.BoxGeometry(hx, hy, hz)), hitboxMat);
    hitMesh.name = `hitbox_${placed.instanceId}`;
    hitMesh.userData.featureId = placed.instanceId;
    hitMesh.userData.instanceId = placed.instanceId;
    hitMesh.layers.set(1);
    visualGroup.add(hitMesh);
    hitboxes.push(hitMesh);

    const explodeVec = new THREE.Vector3(placed.poseMm.x, placed.poseMm.z + 40, -placed.poseMm.y);
    if (explodeVec.lengthSq() < 1e-4) explodeVec.set(0, 1, 0);
    explodeVec.normalize().multiplyScalar(0.12);

    entries.push({
      placed,
      mountGroup: bucket.mount,
      jointPivot: bucket.pivot,
      visualGroup,
      tfAxis,
      hitbox: hitMesh,
      localExplodeDir: explodeVec,
      sizeM: new THREE.Vector3(hx, hy, hz),
      subSpinners,
      legPivotKnee,
    });
  }

  // CAD edge lines
  const edgeMat = trackM(
    new THREE.LineBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.38 })
  );
  const edgeLines: THREE.LineSegments[] = [];
  const matStates: Array<{
    mat: THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
    origTransparent: boolean;
    origOpacity: number;
    origDepthWrite: boolean;
    origWireframe: boolean;
  }> = [];
  const seenMats = new Set<THREE.Material>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (mesh.layers.isEnabled(1) && !mesh.layers.isEnabled(0)) return;
    const m = mesh.material as THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
    if (m && !seenMats.has(m)) {
      seenMats.add(m);
      matStates.push({
        mat: m,
        origTransparent: m.transparent,
        origOpacity: m.opacity,
        origDepthWrite: m.depthWrite,
        origWireframe: m.wireframe,
      });
    }
    const edgeGeo = trackG(new THREE.EdgesGeometry(mesh.geometry, 24));
    const seg = new THREE.LineSegments(edgeGeo, edgeMat);
    seg.raycast = () => {};
    seg.visible = false;
    mesh.add(seg);
    edgeLines.push(seg);
  });

  const unitBox = trackG(new THREE.EdgesGeometry(trackG(new THREE.BoxGeometry(1, 1, 1))));
  const selFrame = new THREE.LineSegments(
    unitBox,
    trackM(new THREE.LineBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.95 }))
  );
  selFrame.visible = false;
  root.add(selFrame);

  const hovFrame = new THREE.LineSegments(
    unitBox,
    trackM(new THREE.LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.85 }))
  );
  hovFrame.visible = false;
  root.add(hovFrame);

  const _axisTmp = new THREE.Vector3();
  const _boxTmp = new THREE.Box3();
  const _centerTmp = new THREE.Vector3();
  const _sizeTmp = new THREE.Vector3();

  return {
    root,
    chassisTiltGroup,
    hitboxes,
    instanceIds: entries.map((e) => e.placed.instanceId),
    applyBlueprint(nextBp) {
      const f = CAD_FINISH_PALETTE.find((item) => item.id === nextBp.chassisFinish) ?? CAD_FINISH_PALETTE[0];
      matPrimary.color.setHex(f.primaryHex);
      matPrimary.roughness = f.roughness;
      matPrimary.metalness = f.metalness;
      matSecondary.color.setHex(f.secondaryHex);
      matAccent.color.set(nextBp.accentHex);

      // Update live placed transforms & scale
      for (const entry of entries) {
        const latest = nextBp.rosModules?.find((m) => m.instanceId === entry.placed.instanceId);
        if (!latest) continue;
        entry.placed = latest;
        rosMmToThreePos(latest.poseMm.x, latest.poseMm.y, latest.poseMm.z, entry.mountGroup.position);
        rosRpyDegToThreeQuat(
          latest.poseMm.rollDeg,
          latest.poseMm.pitchDeg,
          latest.poseMm.yawDeg,
          entry.mountGroup.quaternion
        );
        entry.visualGroup.scale.setScalar(THREE.MathUtils.clamp(latest.scale, 0.5, 2.0));
      }
    },
    setRenderMode(mode) {
      const showEdges = mode === 'edges' || mode === 'xray';
      edgeMat.opacity = mode === 'xray' ? 0.85 : 0.38;
      edgeMat.color.setHex(mode === 'xray' ? 0x38bdf8 : 0x0f172a);
      for (const l of edgeLines) l.visible = showEdges;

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
    },
    setShowTfAxes(show) {
      baseTfAxis.visible = show;
      for (const entry of entries) entry.tfAxis.visible = show;
    },
    stepModularSimulation({
      bp: liveBp,
      explodeFactor,
      dt,
      elapsed,
      spinDrive,
      testPayload,
      sandboxActive,
      sandboxState,
      selectedInstanceId,
      hoveredInstanceId,
    }) {
      const locomotion: RosLocomotionType = liveBp.rosLocomotion ?? 'differential_4wd';
      const joints = liveBp.jointPositions ?? {};

      // Sandbox chassis world pose + dynamic pitch/roll suspension
      if (sandboxActive) {
        root.position.x = THREE.MathUtils.damp(root.position.x, sandboxState.xM, 20, dt);
        root.position.z = THREE.MathUtils.damp(root.position.z, sandboxState.zM, 20, dt);
        root.rotation.y = sandboxState.yawRad;
        chassisTiltGroup.rotation.z = sandboxState.pitchRad;
        chassisTiltGroup.rotation.x = sandboxState.rollRad;
      } else {
        root.position.x = THREE.MathUtils.damp(root.position.x, 0, 8, dt);
        root.position.z = THREE.MathUtils.damp(root.position.z, 0, 8, dt);
        root.rotation.y = THREE.MathUtils.damp(root.rotation.y, 0, 8, dt);
        chassisTiltGroup.rotation.z = THREE.MathUtils.damp(chassisTiltGroup.rotation.z, 0, 8, dt);
        chassisTiltGroup.rotation.x = THREE.MathUtils.damp(chassisTiltGroup.rotation.x, 0, 8, dt);
      }

      for (const entry of entries) {
        const latest = liveBp.rosModules?.find((m) => m.instanceId === entry.placed.instanceId) ?? entry.placed;

        // Smooth explode offset on visual mesh
        entry.visualGroup.position.x = THREE.MathUtils.damp(
          entry.visualGroup.position.x,
          entry.localExplodeDir.x * explodeFactor,
          11,
          dt
        );
        entry.visualGroup.position.y = THREE.MathUtils.damp(
          entry.visualGroup.position.y,
          entry.localExplodeDir.y * explodeFactor,
          11,
          dt
        );
        entry.visualGroup.position.z = THREE.MathUtils.damp(
          entry.visualGroup.position.z,
          entry.localExplodeDir.z * explodeFactor,
          11,
          dt
        );

        // Apply ROS Joint Kinematics
        const spec = ROS_MODULE_CATALOG[latest.moduleId];
        let qVal = joints[latest.jointName] ?? 0;

        // Auto locomotion / gait / steering / sensor test behaviors
        if (sandboxActive && spec.isDriveActuator) {
          if (latest.moduleId === 'leg_quadruped_2dof') {
            const isFront = latest.poseMm.x >= 0;
            const isLeft = latest.poseMm.y >= 0;
            const diagPhase = isFront === isLeft ? 0 : Math.PI;
            const swing = Math.sin(sandboxState.gaitPhaseRad + diagPhase) * 0.36;
            const lift = Math.max(0, Math.cos(sandboxState.gaitPhaseRad + diagPhase)) * 0.45;
            qVal = swing * THREE.MathUtils.clamp(Math.hypot(sandboxState.vxMps, sandboxState.vyMps) + Math.abs(sandboxState.omegaRadS) * 0.4, 0, 1);
            if (entry.legPivotKnee) {
              entry.legPivotKnee.rotation.z = -lift * THREE.MathUtils.clamp(Math.hypot(sandboxState.vxMps, sandboxState.vyMps) + 0.2, 0, 1);
            }
          } else if (latest.moduleId !== 'thruster_azimuth') {
            qVal = sandboxState.wheelSpinRad;
          }
        } else if (spinDrive && spec.isDriveActuator) {
          if (latest.moduleId === 'leg_quadruped_2dof') {
            const diagPhase = (latest.poseMm.x >= 0) === (latest.poseMm.y >= 0) ? 0 : Math.PI;
            qVal = Math.sin(elapsed * 5.2 + diagPhase) * 0.34;
            if (entry.legPivotKnee) {
              entry.legPivotKnee.rotation.z = -Math.max(0, Math.cos(elapsed * 5.2 + diagPhase)) * 0.42;
            }
          } else if (latest.moduleId !== 'thruster_azimuth') {
            qVal = elapsed * -4.2;
          }
        }

        if (testPayload && (spec.category === 'Actuators & Payload' || latest.moduleId === 'stereo_depth_cam')) {
          if (latest.jointType === 'revolute') {
            qVal = Math.sin(elapsed * 2.2) * Math.min(0.65, (latest.jointUpper - latest.jointLower) * 0.35);
          } else if (latest.jointType === 'prismatic') {
            qVal = ((Math.sin(elapsed * 2.0) + 1) * 0.5) * latest.jointUpper;
          }
        }

        entry.jointPivot.position.set(0, 0, 0);
        entry.jointPivot.rotation.set(0, 0, 0);

        // Apply Ackermann front-wheel steer angle if locomotion is ackermann_steer
        if (
          locomotion === 'ackermann_steer' &&
          sandboxActive &&
          latest.poseMm.x > 40 &&
          (latest.moduleId === 'wheel_hub_75' || latest.moduleId === 'wheel_mud_110')
        ) {
          entry.jointPivot.rotation.y = sandboxState.steerRad;
        }

        if (latest.jointType === 'prismatic') {
          const clamped = THREE.MathUtils.clamp(qVal, latest.jointLower, latest.jointUpper);
          rosAxisToThreeVec(latest.jointAxis, _axisTmp);
          entry.jointPivot.position.addScaledVector(_axisTmp, clamped);
        } else if (latest.jointType === 'revolute' || latest.jointType === 'continuous') {
          const angle =
            latest.jointType === 'revolute'
              ? THREE.MathUtils.clamp(qVal, latest.jointLower, latest.jointUpper)
              : qVal;
          if (latest.jointAxis === 'x') entry.jointPivot.rotation.x = angle;
          else if (latest.jointAxis === 'y') entry.jointPivot.rotation.z = -angle;
          else entry.jointPivot.rotation.y += angle;
        }

        for (const sp of entry.subSpinners) {
          if (latest.moduleId === 'lidar_360_puck') sp.rotation.y += dt * (testPayload ? 12 : 4.5);
          else if (latest.moduleId === 'thruster_azimuth') {
            if (spinDrive || sandboxActive || testPayload) sp.rotation.x += dt * 14;
          } else if (spinDrive || sandboxActive) {
            sp.rotation.z -= dt * 4.5;
          }
        }
      }

      // Highlight selected / hovered module bounding boxes in world-root coords
      root.updateMatrixWorld(true);
      const updateHighlightFrame = (frame: THREE.LineSegments, targetId: string | null) => {
        if (!targetId) {
          frame.visible = false;
          return;
        }
        const entry = entries.find((e) => e.placed.instanceId === targetId);
        if (!entry) {
          frame.visible = false;
          return;
        }
        _boxTmp.setFromObject(entry.visualGroup);
        if (_boxTmp.isEmpty()) {
          frame.visible = false;
          return;
        }
        _boxTmp.getCenter(_centerTmp);
        _boxTmp.getSize(_sizeTmp);
        root.worldToLocal(_centerTmp);
        frame.visible = true;
        frame.position.copy(_centerTmp);
        frame.scale.set(_sizeTmp.x + 0.01, _sizeTmp.y + 0.01, _sizeTmp.z + 0.01);
      };
      updateHighlightFrame(selFrame, selectedInstanceId);
      updateHighlightFrame(hovFrame, hoveredInstanceId !== selectedInstanceId ? hoveredInstanceId : null);
    },
    getModuleWorldCenter(instanceId, outVec) {
      const entry = entries.find((e) => e.placed.instanceId === instanceId);
      if (!entry) {
        outVec.copy(root.position);
        return;
      }
      entry.visualGroup.getWorldPosition(outVec);
    },
    getBoundingBoxWorld(outBox) {
      root.updateMatrixWorld(true);
      outBox.setFromObject(chassisTiltGroup);
    },
    dispose() {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
