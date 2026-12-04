import * as THREE from 'three';
import {
  ALL_CULTIVATED_FIELDS,
  CHARGING_STATION_BOUNDS,
  CONTROL_CENTER_BOUNDS,
  ESTATE_HALF_X,
  ESTATE_HALF_Z,
  FLOWER_GARDENS,
} from './worldLayout';

export interface ActiveMouseState {
  id: number;
  xM: number;
  zM: number;
  active: boolean;
}

export interface RoverAnimalContext {
  deviceId: string;
  role: string;
  xM: number;
  zM: number;
}

export interface CapturedMouseEvent {
  mouseId: number;
  catcherBotId: string;
  xM: number;
  zM: number;
}

export interface FarmAnimalsHandle {
  group: THREE.Group;
  update: (
    dt: number,
    elapsed: number,
    rovers: RoverAnimalContext[]
  ) => {
    activeMice: ActiveMouseState[];
    capturedEvents: CapturedMouseEvent[];
  };
  dispose: () => void;
}

interface MouseEntity {
  id: number;
  root: THREE.Group;
  legs: THREE.Mesh[];
  tail: THREE.Mesh;
  head: THREE.Group;
  x: number;
  z: number;
  yaw: number;
  targetX: number;
  targetZ: number;
  speed: number;
  phase: number;
  active: boolean;
  respawnTimer: number;
  retargetTimer: number;
}

interface WildlifeEntity {
  kind: 'rabbit' | 'chicken' | 'crow';
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftWing?: THREE.Mesh;
  rightWing?: THREE.Mesh;
  x: number;
  z: number;
  baseY: number;
  yaw: number;
  targetX: number;
  targetZ: number;
  phase: number;
  pauseTimer: number;
}

function clampOutOfBuildings(x: number, z: number): { x: number; z: number } {
  let rx = Math.max(-(ESTATE_HALF_X - 1.2), Math.min(ESTATE_HALF_X - 1.2, x));
  let rz = Math.max(-(ESTATE_HALF_Z - 1.2), Math.min(ESTATE_HALF_Z - 1.2, z));

  // Push out of Control Center walls
  const ccW = CONTROL_CENTER_BOUNDS.halfW + 0.52;
  const ccD = CONTROL_CENTER_BOUNDS.halfD + 0.52;
  if (Math.abs(rx) < ccW && Math.abs(rz) < ccD) {
    if (ccW - Math.abs(rx) < ccD - Math.abs(rz)) {
      rx = (rx >= 0 ? 1 : -1) * ccW;
    } else {
      rz = (rz >= 0 ? 1 : -1) * ccD;
    }
  }

  // Push out of Charging Station concrete pad
  const chW = CHARGING_STATION_BOUNDS.halfW + 0.4;
  const chD = CHARGING_STATION_BOUNDS.halfD + 0.4;
  const dxCh = rx - CHARGING_STATION_BOUNDS.centerX;
  const dzCh = rz - CHARGING_STATION_BOUNDS.centerZ;
  if (Math.abs(dxCh) < chW && Math.abs(dzCh) < chD) {
    if (chW - Math.abs(dxCh) < chD - Math.abs(dzCh)) {
      rx = CHARGING_STATION_BOUNDS.centerX + (dxCh >= 0 ? 1 : -1) * chW;
    } else {
      rz = CHARGING_STATION_BOUNDS.centerZ + (dzCh >= 0 ? 1 : -1) * chD;
    }
  }

  return { x: rx, z: rz };
}

export function buildFarmAnimalsSystem(): FarmAnimalsHandle {
  const group = new THREE.Group();
  group.name = 'FarmAnimalsAndPests';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // Shared materials
  const mouseFurMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x6b5b4d, roughness: 0.88 }));
  const mouseBellyMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x9e8c7a, roughness: 0.9 }));
  const pinkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf4a5ae, roughness: 0.65 }));
  const darkEyeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.25 }));

  const rabbitWhiteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf3f0e8, roughness: 0.85 }));
  const rabbitPatchMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x8b6240, roughness: 0.86 }));

  const chickenBodyMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd97736, roughness: 0.82 }));
  const chickenWhiteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xfef9c3, roughness: 0.85 }));
  const combRedMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.55 }));
  const beakGoldMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5 }));

  const crowFeatherMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.45, metalness: 0.18 })
  );

  // Mouse shared geometries (composite 8+ parts per mouse, slightly heroic ~0.24m length for clear top-down/3rd-person visibility)
  const mBodyGeo = trackGeo(new THREE.CapsuleGeometry(0.052, 0.095, 5, 8));
  mBodyGeo.rotateZ(Math.PI / 2);
  const mHeadGeo = trackGeo(new THREE.ConeGeometry(0.044, 0.082, 8));
  mHeadGeo.rotateZ(-Math.PI / 2);
  const mEarGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.008, 8));
  mEarGeo.rotateZ(Math.PI / 2);
  const mNoseGeo = trackGeo(new THREE.SphereGeometry(0.011, 6, 6));
  const mEyeGeo = trackGeo(new THREE.SphereGeometry(0.009, 6, 6));
  const mLegGeo = trackGeo(new THREE.CylinderGeometry(0.009, 0.008, 0.032, 5));
  const mTailGeo = trackGeo(new THREE.CylinderGeometry(0.005, 0.011, 0.16, 6));
  mTailGeo.rotateZ(Math.PI / 2);
  mTailGeo.translate(-0.08, 0, 0);

  const mice: MouseEntity[] = [];
  const MOUSE_COUNT = 12;

  const pickCropBedTarget = (seed: number): { x: number; z: number } => {
    const plot = ALL_CULTIVATED_FIELDS[seed % ALL_CULTIVATED_FIELDS.length];
    const ox = ((Math.sin(seed * 17.3) * 0.5 + (Math.random() - 0.5) * 0.5)) * (plot.plotHalfW * 1.4);
    const oz = ((Math.cos(seed * 11.7) * 0.5 + (Math.random() - 0.5) * 0.5)) * (plot.plotHalfD * 1.4);
    return clampOutOfBuildings(plot.centerX + ox, plot.centerZ + oz);
  };

  for (let i = 0; i < MOUSE_COUNT; i++) {
    const root = new THREE.Group();
    root.name = `FieldMouse_${i + 1}`;

    const body = new THREE.Mesh(mBodyGeo, i % 3 === 0 ? mouseBellyMat : mouseFurMat);
    body.position.set(0, 0.055, 0);
    body.castShadow = true;
    root.add(body);

    const head = new THREE.Group();
    head.position.set(0.075, 0.06, 0);
    const snout = new THREE.Mesh(mHeadGeo, mouseFurMat);
    snout.position.x = 0.03;
    const nose = new THREE.Mesh(mNoseGeo, pinkMat);
    nose.position.set(0.074, 0.0, 0);
    const earL = new THREE.Mesh(mEarGeo, pinkMat);
    earL.position.set(-0.005, 0.04, 0.032);
    earL.rotation.y = 0.25;
    const earR = new THREE.Mesh(mEarGeo, pinkMat);
    earR.position.set(-0.005, 0.04, -0.032);
    earR.rotation.y = -0.25;
    const eyeL = new THREE.Mesh(mEyeGeo, darkEyeMat);
    eyeL.position.set(0.034, 0.016, 0.024);
    const eyeR = new THREE.Mesh(mEyeGeo, darkEyeMat);
    eyeR.position.set(0.034, 0.016, -0.024);
    head.add(snout, nose, earL, earR, eyeL, eyeR);
    root.add(head);

    const legCoords: [number, number][] = [
      [0.045, 0.032],
      [0.045, -0.032],
      [-0.045, 0.034],
      [-0.045, -0.034],
    ];
    const legs: THREE.Mesh[] = legCoords.map(([lx, lz]) => {
      const leg = new THREE.Mesh(mLegGeo, pinkMat);
      leg.position.set(lx, 0.016, lz);
      root.add(leg);
      return leg;
    });

    const tail = new THREE.Mesh(mTailGeo, pinkMat);
    tail.position.set(-0.085, 0.042, 0);
    tail.rotation.z = 0.14;
    root.add(tail);

    const startPlot = ALL_CULTIVATED_FIELDS[(i * 3 + 1) % ALL_CULTIVATED_FIELDS.length];
    const sx = startPlot.centerX + (Math.sin(i * 4.1) * 0.5) * 5.2;
    const sz = startPlot.centerZ + (Math.cos(i * 2.7) * 0.5) * 3.8;
    const safe = clampOutOfBuildings(sx, sz);
    const tgt = pickCropBedTarget(i + 5);

    root.position.set(safe.x, 0, safe.z);
    group.add(root);

    mice.push({
      id: i + 1,
      root,
      legs,
      tail,
      head,
      x: safe.x,
      z: safe.z,
      yaw: i * 0.8,
      targetX: tgt.x,
      targetZ: tgt.z,
      speed: 0.72 + (i % 3) * 0.14,
      phase: i * 1.4,
      active: true,
      respawnTimer: 0,
      retargetTimer: 2.0 + (i % 4),
    });
  }

  // Farm Wildlife: 4 Rabbits + 4 Chickens + 3 Crows
  const wildlife: WildlifeEntity[] = [];

  // 1) 4 Rabbits near flower sanctuaries
  const rBodyGeo = trackGeo(new THREE.SphereGeometry(0.11, 10, 8));
  rBodyGeo.scale(1.25, 0.92, 0.95);
  const rHeadGeo = trackGeo(new THREE.SphereGeometry(0.068, 8, 8));
  const rEarGeo = trackGeo(new THREE.CapsuleGeometry(0.016, 0.085, 4, 6));
  const rTailGeo = trackGeo(new THREE.SphereGeometry(0.036, 7, 7));

  for (let i = 0; i < 4; i++) {
    const garden = FLOWER_GARDENS[i % FLOWER_GARDENS.length];
    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    const furMat = i % 2 === 0 ? rabbitWhiteMat : rabbitPatchMat;

    const body = new THREE.Mesh(rBodyGeo, furMat);
    body.position.set(0, 0.105, 0);
    body.castShadow = true;
    const rHead = new THREE.Mesh(rHeadGeo, furMat);
    rHead.position.set(0.115, 0.17, 0);
    const earL = new THREE.Mesh(rEarGeo, furMat);
    earL.position.set(0.1, 0.27, 0.026);
    earL.rotation.z = -0.22;
    const earR = new THREE.Mesh(rEarGeo, furMat);
    earR.position.set(0.1, 0.27, -0.026);
    earR.rotation.z = -0.22;
    const puff = new THREE.Mesh(rTailGeo, rabbitWhiteMat);
    puff.position.set(-0.13, 0.1, 0);
    const eyeL = new THREE.Mesh(mEyeGeo, darkEyeMat);
    eyeL.position.set(0.165, 0.185, 0.034);
    const eyeR = new THREE.Mesh(mEyeGeo, darkEyeMat);
    eyeR.position.set(0.165, 0.185, -0.034);

    bodyGroup.add(body, rHead, earL, earR, puff, eyeL, eyeR);
    root.add(bodyGroup);

    const sx = garden.centerX + (i % 2 === 0 ? 1.1 : -1.1);
    const sz = garden.centerZ + (i < 2 ? 0.6 : -0.6);
    root.position.set(sx, 0, sz);
    group.add(root);

    wildlife.push({
      kind: 'rabbit',
      root,
      bodyGroup,
      x: sx,
      z: sz,
      baseY: 0,
      yaw: i * 1.3,
      targetX: garden.centerX,
      targetZ: garden.centerZ,
      phase: i * 1.9,
      pauseTimer: 0.8 + i * 0.4,
    });
  }

  // 2) 4 Pecking Chickens near farm lanes / courtyard edges
  const cBodyGeo = trackGeo(new THREE.SphereGeometry(0.1, 9, 8));
  cBodyGeo.scale(1.2, 0.95, 0.88);
  const cHeadGeo = trackGeo(new THREE.SphereGeometry(0.05, 8, 8));
  const cBeakGeo = trackGeo(new THREE.ConeGeometry(0.016, 0.042, 5));
  cBeakGeo.rotateZ(-Math.PI / 2);
  const cCombGeo = trackGeo(new THREE.BoxGeometry(0.042, 0.032, 0.014));
  const cTailGeo = trackGeo(new THREE.ConeGeometry(0.048, 0.095, 5));
  cTailGeo.rotateZ(0.85);
  const cLegGeo = trackGeo(new THREE.CylinderGeometry(0.008, 0.008, 0.09, 5));

  const chickenStarts: [number, number][] = [
    [4.4, -3.6],
    [-4.6, 3.8],
    [5.2, 3.9],
    [-5.0, -4.1],
  ];
  for (let i = 0; i < 4; i++) {
    const [sx, sz] = chickenStarts[i];
    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    const featherMat = i % 2 === 0 ? chickenBodyMat : chickenWhiteMat;

    const body = new THREE.Mesh(cBodyGeo, featherMat);
    body.position.set(0, 0.15, 0);
    body.castShadow = true;
    const head = new THREE.Mesh(cHeadGeo, featherMat);
    head.position.set(0.1, 0.24, 0);
    const beak = new THREE.Mesh(cBeakGeo, beakGoldMat);
    beak.position.set(0.155, 0.235, 0);
    const comb = new THREE.Mesh(cCombGeo, combRedMat);
    comb.position.set(0.1, 0.292, 0);
    const tail = new THREE.Mesh(cTailGeo, featherMat);
    tail.position.set(-0.11, 0.2, 0);
    const legL = new THREE.Mesh(cLegGeo, beakGoldMat);
    legL.position.set(0.01, 0.045, 0.034);
    const legR = new THREE.Mesh(cLegGeo, beakGoldMat);
    legR.position.set(0.01, 0.045, -0.034);

    bodyGroup.add(body, head, beak, comb, tail, legL, legR);
    root.add(bodyGroup);
    root.position.set(sx, 0, sz);
    group.add(root);

    wildlife.push({
      kind: 'chicken',
      root,
      bodyGroup,
      x: sx,
      z: sz,
      baseY: 0,
      yaw: i * 1.5,
      targetX: sx + 1.5,
      targetZ: sz - 1.0,
      phase: i * 2.1,
      pauseTimer: 0.6 + i * 0.3,
    });
  }

  // 3) 3 Farm Crows circling above the cornfields
  const bBodyGeo = trackGeo(new THREE.CapsuleGeometry(0.045, 0.14, 5, 7));
  bBodyGeo.rotateZ(Math.PI / 2);
  const bWingGeo = trackGeo(new THREE.BoxGeometry(0.12, 0.01, 0.24));
  bWingGeo.translate(0, 0, 0.12);
  const bWingGeoR = trackGeo(new THREE.BoxGeometry(0.12, 0.01, 0.24));
  bWingGeoR.translate(0, 0, -0.12);

  for (let i = 0; i < 3; i++) {
    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    const body = new THREE.Mesh(bBodyGeo, crowFeatherMat);
    const beak = new THREE.Mesh(cBeakGeo, crowFeatherMat);
    beak.position.set(0.11, 0.01, 0);
    const wingL = new THREE.Mesh(bWingGeo, crowFeatherMat);
    wingL.position.set(0, 0.02, 0.03);
    const wingR = new THREE.Mesh(bWingGeoR, crowFeatherMat);
    wingR.position.set(0, 0.02, -0.03);
    bodyGroup.add(body, beak, wingL, wingR);
    root.add(bodyGroup);

    const sx = -12 + i * 12;
    const sz = -10 + i * 8;
    root.position.set(sx, 2.2, sz);
    group.add(root);

    wildlife.push({
      kind: 'crow',
      root,
      bodyGroup,
      leftWing: wingL,
      rightWing: wingR,
      x: sx,
      z: sz,
      baseY: 2.15 + i * 0.35,
      yaw: i * 2.1,
      targetX: 0,
      targetZ: 0,
      phase: i * 2.4,
      pauseTimer: 0,
    });
  }

  const activeMiceOut: ActiveMouseState[] = mice.map((m) => ({
    id: m.id,
    xM: m.x,
    zM: m.z,
    active: m.active,
  }));
  const capturedEventsOut: CapturedMouseEvent[] = [];

  const update = (dt: number, elapsed: number, rovers: RoverAnimalContext[]) => {
    const clampedDt = Math.min(0.06, dt);
    capturedEventsOut.length = 0;

    // 1. Update Field Mice + Check Pest-Guardian Interceptions
    for (let i = 0; i < mice.length; i++) {
      const m = mice[i];
      if (!m.active) {
        m.respawnTimer -= clampedDt;
        if (m.respawnTimer <= 0) {
          const edgePlot = ALL_CULTIVATED_FIELDS[(Math.floor(elapsed * 3) + i) % ALL_CULTIVATED_FIELDS.length];
          const spawnPos = clampOutOfBuildings(
            edgePlot.centerX + (i % 2 === 0 ? edgePlot.plotHalfW + 0.8 : -edgePlot.plotHalfW - 0.8),
            edgePlot.centerZ + (Math.random() - 0.5) * 3.0
          );
          const cropGoal = pickCropBedTarget(i + Math.floor(elapsed));
          m.x = spawnPos.x;
          m.z = spawnPos.z;
          m.targetX = cropGoal.x;
          m.targetZ = cropGoal.z;
          m.active = true;
          m.root.visible = true;
        }
        activeMiceOut[i].active = m.active;
        activeMiceOut[i].xM = m.x;
        activeMiceOut[i].zM = m.z;
        continue;
      }

      // Check proximity to Pest-Guardian Bots (catch/neutralize!) and regular rovers (scatter slightly)
      let fleeingFrom: RoverAnimalContext | null = null;
      let nearestGuardDist = Infinity;
      let capturedBy: string | null = null;

      for (let rIdx = 0; rIdx < rovers.length; rIdx++) {
        const rv = rovers[rIdx];
        const d = Math.hypot(rv.xM - m.x, rv.zM - m.z);
        if (rv.role === 'pest_control') {
          if (d < 0.72) {
            capturedBy = rv.deviceId;
            break;
          }
          if (d < 3.6 && d < nearestGuardDist) {
            nearestGuardDist = d;
            fleeingFrom = rv;
          }
        } else if (d < 1.35 && !fleeingFrom) {
          fleeingFrom = rv;
        }
      }

      if (capturedBy) {
        m.active = false;
        m.root.visible = false;
        m.respawnTimer = 11.0 + (i % 5) * 2.0;
        capturedEventsOut.push({
          mouseId: m.id,
          catcherBotId: capturedBy,
          xM: m.x,
          zM: m.z,
        });
        activeMiceOut[i].active = false;
        continue;
      }

      m.retargetTimer -= clampedDt;
      const distGoal = Math.hypot(m.targetX - m.x, m.targetZ - m.z);
      if (fleeingFrom) {
        const awayX = m.x - fleeingFrom.xM;
        const awayZ = m.z - fleeingFrom.zM;
        const len = Math.max(0.01, Math.hypot(awayX, awayZ));
        const escapeTarget = clampOutOfBuildings(
          m.x + (awayX / len) * 2.6,
          m.z + (awayZ / len) * 2.6
        );
        m.targetX = escapeTarget.x;
        m.targetZ = escapeTarget.z;
      } else if (distGoal < 0.25 || m.retargetTimer <= 0) {
        const nextCrop = pickCropBedTarget(i + Math.floor(elapsed * 0.7));
        m.targetX = nextCrop.x;
        m.targetZ = nextCrop.z;
        m.retargetTimer = 3.5 + (i % 4) * 1.4;
      }

      const dx = m.targetX - m.x;
      const dz = m.targetZ - m.z;
      const d = Math.hypot(dx, dz);
      const activeSpeed = fleeingFrom ? m.speed * 1.55 : distGoal < 0.35 ? 0.15 : m.speed;
      if (d > 0.04) {
        const desiredYaw = Math.atan2(-dz, dx);
        const turn = Math.atan2(Math.sin(desiredYaw - m.yaw), Math.cos(desiredYaw - m.yaw));
        m.yaw += turn * Math.min(1, clampedDt * 8.5);
        const step = Math.min(d, activeSpeed * clampedDt);
        const clamped = clampOutOfBuildings(
          m.x + Math.cos(m.yaw) * step,
          m.z - Math.sin(m.yaw) * step
        );
        m.x = clamped.x;
        m.z = clamped.z;
      }

      m.phase += clampedDt * (activeSpeed * 18);
      m.root.position.set(m.x, Math.abs(Math.sin(m.phase)) * 0.012, m.z);
      m.root.rotation.y = m.yaw;
      m.head.rotation.z = Math.sin(elapsed * 8 + i) * 0.08;
      m.tail.rotation.y = Math.sin(m.phase * 0.7) * 0.38;
      for (let li = 0; li < m.legs.length; li++) {
        m.legs[li].rotation.z = Math.sin(m.phase + (li % 2 === 0 ? 0 : Math.PI)) * 0.45;
      }

      activeMiceOut[i].active = true;
      activeMiceOut[i].xM = m.x;
      activeMiceOut[i].zM = m.z;
    }

    // 2. Update Rabbits, Chickens & Crows
    for (let i = 0; i < wildlife.length; i++) {
      const a = wildlife[i];
      if (a.kind === 'crow') {
        a.phase += clampedDt * 1.15;
        const radius = 9.0 + (i % 3) * 4.5;
        const cx = Math.cos(a.phase * 0.42 + i) * radius;
        const cz = Math.sin(a.phase * 0.35 + i * 1.7) * radius * 0.75;
        const dyaw = Math.atan2(-(cz - a.z), cx - a.x);
        a.x = cx;
        a.z = cz;
        a.yaw = dyaw;
        a.root.position.set(a.x, a.baseY + Math.sin(elapsed * 2.2 + i) * 0.25, a.z);
        a.root.rotation.y = a.yaw;
        const flap = Math.sin(elapsed * 12 + i * 1.5) * 0.62;
        if (a.leftWing) a.leftWing.rotation.x = flap;
        if (a.rightWing) a.rightWing.rotation.x = -flap;
        continue;
      }

      // Check nearby rovers so rabbits/chickens hop aside organically
      let scareX = 0;
      let scareZ = 0;
      let scared = false;
      for (let rIdx = 0; rIdx < rovers.length; rIdx++) {
        const rv = rovers[rIdx];
        const d = Math.hypot(rv.xM - a.x, rv.zM - a.z);
        if (d < 2.2) {
          scared = true;
          scareX = a.x - rv.xM;
          scareZ = a.z - rv.zM;
          break;
        }
      }

      a.pauseTimer -= clampedDt;
      const distT = Math.hypot(a.targetX - a.x, a.targetZ - a.z);
      if (scared) {
        const len = Math.max(0.01, Math.hypot(scareX, scareZ));
        const p = clampOutOfBuildings(a.x + (scareX / len) * 2.5, a.z + (scareZ / len) * 2.5);
        a.targetX = p.x;
        a.targetZ = p.z;
        a.pauseTimer = 0;
      } else if (distT < 0.3 || a.pauseTimer < -3.0) {
        if (a.kind === 'rabbit') {
          const g = FLOWER_GARDENS[(i + Math.floor(elapsed * 0.4)) % FLOWER_GARDENS.length];
          const p = clampOutOfBuildings(
            g.centerX + (Math.random() - 0.5) * 3.8,
            g.centerZ + (Math.random() - 0.5) * 2.2
          );
          a.targetX = p.x;
          a.targetZ = p.z;
        } else {
          const p = clampOutOfBuildings(
            (Math.random() - 0.5) * 14.0,
            (Math.random() - 0.5) * 11.0
          );
          a.targetX = p.x;
          a.targetZ = p.z;
        }
        a.pauseTimer = 1.6 + Math.random() * 2.2;
      }

      const moving = a.pauseTimer <= 0 || scared;
      if (moving) {
        const dx = a.targetX - a.x;
        const dz = a.targetZ - a.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.05) {
          const want = Math.atan2(-dz, dx);
          const diff = Math.atan2(Math.sin(want - a.yaw), Math.cos(want - a.yaw));
          a.yaw += diff * Math.min(1, clampedDt * 6.5);
          const spd = a.kind === 'rabbit' ? (scared ? 1.55 : 0.85) : scared ? 1.25 : 0.55;
          const step = Math.min(d, spd * clampedDt);
          const next = clampOutOfBuildings(
            a.x + Math.cos(a.yaw) * step,
            a.z - Math.sin(a.yaw) * step
          );
          a.x = next.x;
          a.z = next.z;
        }
      }

      a.phase += clampedDt * (moving ? 9.5 : 2.5);
      const hopY = a.kind === 'rabbit' && moving ? Math.max(0, Math.sin(a.phase) * 0.095) : 0;
      const peckTilt =
        a.kind === 'chicken' && !moving
          ? Math.max(0, Math.sin(elapsed * 7 + i) * 0.35)
          : 0;
      a.root.position.set(a.x, hopY, a.z);
      a.root.rotation.y = a.yaw;
      a.bodyGroup.rotation.z = -peckTilt;
    }

    return {
      activeMice: activeMiceOut,
      capturedEvents: capturedEventsOut,
    };
  };

  return {
    group,
    update,
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
