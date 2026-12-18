import * as THREE from 'three';
import {
  CHARGING_STATION_BOUNDS,
  CONTROL_CENTER_BOUNDS,
  ESTATE_FIELD_BY_ID,
  ESTATE_HALF_X,
  ESTATE_HALF_Z,
  EstateFieldId,
  NEIGHBOR_FARMS,
  NeighborFarmSpec,
} from './worldLayout';

export type NeighborFarmerBehaviorState =
  | 'working_own_farm'
  | 'approaching_border'
  | 'snatching_crop'
  | 'damaging_crop'
  | 'fleeing'
  | 'returning_home';

export interface NeighborFarmerSnapshot {
  id: string;
  name: string;
  farmId: NeighborFarmSpec['id'];
  farmName: string;
  state: NeighborFarmerBehaviorState;
  xM: number;
  zM: number;
  insideOurEstate: boolean;
  targetFieldId: EstateFieldId | null;
  carryingStolenCount: number;
  totalSnatched: number;
  totalDamaged: number;
  totalDeterred: number;
}

export interface NeighborRaidEvent {
  kind: 'spotted' | 'snatch' | 'damage' | 'deterred';
  farmerId: string;
  farmerName: string;
  farmName: string;
  fieldId: EstateFieldId;
  xM: number;
  zM: number;
  botId?: string;
}

export interface NeighborFarmsTotals {
  totalSnatchedCrops: number;
  totalDamagedCrops: number;
  totalDeterred: number;
  activeTrespassers: number;
  raidsEnabled: boolean;
}

export interface RoverGuardContext {
  deviceId: string;
  role: string;
  xM: number;
  zM: number;
}

export interface NeighborFarmsUpdateOptions {
  raidsEnabled: boolean;
  heroFieldId: EstateFieldId;
}

export interface NeighborFarmsHandle {
  group: THREE.Group;
  update: (
    dt: number,
    elapsed: number,
    rovers: RoverGuardContext[],
    options: NeighborFarmsUpdateOptions
  ) => {
    farmers: NeighborFarmerSnapshot[];
    events: NeighborRaidEvent[];
    totals: NeighborFarmsTotals;
  };
  triggerRaidNow: (farmId?: NeighborFarmSpec['id'], targetFieldId?: EstateFieldId) => boolean;
  triggerDeterAll: () => number;
  dispose: () => void;
}

interface FarmerEntity {
  id: string;
  name: string;
  farm: NeighborFarmSpec;
  root: THREE.Group;
  torsoGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  stolenLoadMesh: THREE.Mesh;
  alertRing: THREE.Mesh;
  homeX: number;
  homeZ: number;
  x: number;
  z: number;
  yaw: number;
  targetX: number;
  targetZ: number;
  state: NeighborFarmerBehaviorState;
  targetFieldId: EstateFieldId | null;
  actionTimer: number;
  raidCooldown: number;
  carryingStolenCount: number;
  totalSnatched: number;
  totalDamaged: number;
  totalDeterred: number;
  spottedAlertSent: boolean;
  phase: number;
}

function isPointInsideOurEstate(x: number, z: number): boolean {
  return Math.abs(x) <= ESTATE_HALF_X - 0.3 && Math.abs(z) <= ESTATE_HALF_Z - 0.3;
}

function avoidEstateBuildings(x: number, z: number): { x: number; z: number } {
  let rx = Math.max(-54, Math.min(54, x));
  let rz = Math.max(-46, Math.min(46, z));

  const ccW = CONTROL_CENTER_BOUNDS.halfW + 0.85;
  const ccD = CONTROL_CENTER_BOUNDS.halfD + 0.85;
  if (Math.abs(rx) < ccW && Math.abs(rz) < ccD) {
    if (ccW - Math.abs(rx) < ccD - Math.abs(rz)) {
      rx = (rx >= 0 ? 1 : -1) * ccW;
    } else {
      rz = (rz >= 0 ? 1 : -1) * ccD;
    }
  }

  const chW = CHARGING_STATION_BOUNDS.halfW + 0.8;
  const chD = CHARGING_STATION_BOUNDS.halfD + 0.8;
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

export function buildNeighborFarmsSystem(): NeighborFarmsHandle {
  const group = new THREE.Group();
  group.name = 'NeighboringManualFarms';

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

  // Shared materials for rustic manual homesteads & farmers
  const bambooWoodMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x8b6b3e, roughness: 0.9 }));
  const darkTimberMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x5c4028, roughness: 0.92 }));
  const mudWallMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xb59c7d, roughness: 0.95 }));
  const thatchRoofMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x9b7f47, roughness: 0.96 }));
  const tinRoofMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.52, metalness: 0.45 }));
  const soilBedMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4b3621, roughness: 0.96 }));
  const manualCropMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4d7c0f, roughness: 0.86 }));
  const manualCropGoldMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xca8a04, roughness: 0.82 }));
  const sackMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc4a47c, roughness: 0.94 }));
  const strawHatMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd9b36c, roughness: 0.88 }));
  const skinMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x9a6b4c, roughness: 0.78 }));
  const steelBladeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.75 }));
  const basketMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xa16207, roughness: 0.9 }));
  const stolenFruitMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.45 }));

  // Build 4 Neighboring Manual Farms
  const postGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.065, 1.05, 6));
  const railGeo = trackGeo(new THREE.BoxGeometry(1, 0.06, 0.05));
  const bedGeo = trackGeo(new THREE.BoxGeometry(1, 0.12, 0.72));
  const bushGeo = trackGeo(new THREE.DodecahedronGeometry(0.18, 0));
  const sackGeo = trackGeo(new THREE.DodecahedronGeometry(0.24, 1));
  sackGeo.scale(1, 1.25, 0.88);
  const wheelGeo = trackGeo(new THREE.TorusGeometry(0.2, 0.04, 6, 12));

  for (let fIdx = 0; fIdx < NEIGHBOR_FARMS.length; fIdx++) {
    const farm = NEIGHBOR_FARMS[fIdx];
    const farmGroup = new THREE.Group();
    farmGroup.name = `NeighborFarm_${farm.id}`;
    farmGroup.position.set(farm.centerX, 0, farm.centerZ);

    // 1. Hand-laid perimeter fence with open access facing our border
    const hw = farm.halfW;
    const hd = farm.halfD;
    const addFenceRun = (x1: number, z1: number, x2: number, z2: number) => {
      const len = Math.hypot(x2 - x1, z2 - z1);
      const count = Math.max(2, Math.round(len / 1.5) + 1);
      for (let i = 0; i < count; i++) {
        const t = i / (count - 1);
        const px = x1 + (x2 - x1) * t;
        const pz = z1 + (z2 - z1) * t;
        const post = new THREE.Mesh(postGeo, bambooWoodMat);
        post.position.set(px, 0.52, pz);
        post.castShadow = true;
        farmGroup.add(post);
      }
      const rail = new THREE.Mesh(railGeo, bambooWoodMat);
      rail.position.set((x1 + x2) * 0.5, 0.78, (z1 + z2) * 0.5);
      rail.scale.set(len, 1, 1);
      rail.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
      farmGroup.add(rail);
      const railLow = new THREE.Mesh(railGeo, bambooWoodMat);
      railLow.position.set((x1 + x2) * 0.5, 0.42, (z1 + z2) * 0.5);
      railLow.scale.set(len, 1, 1);
      railLow.rotation.y = rail.rotation.y;
      farmGroup.add(railLow);
    };

    // Fence along outer sides + partial side facing estate (open gate gap)
    addFenceRun(-hw, -hd, hw, -hd);
    addFenceRun(-hw, hd, hw, hd);
    if (farm.shedSide === 'west') {
      addFenceRun(-hw, -hd, -hw, hd);
      addFenceRun(hw, -hd, hw, -1.5);
      addFenceRun(hw, 1.5, hw, hd);
    } else if (farm.shedSide === 'east') {
      addFenceRun(hw, -hd, hw, hd);
      addFenceRun(-hw, -hd, -hw, -1.5);
      addFenceRun(-hw, 1.5, -hw, hd);
    } else {
      addFenceRun(-hw, -hd, -hw, hd);
      addFenceRun(hw, -hd, hw, hd);
    }

    // 2. Manual Tool Shed / Hut (mud walls + gable thatch/tin roof)
    const shedX = farm.shedSide === 'west' ? -hw + 1.85 : farm.shedSide === 'east' ? hw - 1.85 : 0;
    const shedZ = farm.shedSide === 'north' ? -hd + 1.55 : -hd + 1.7;
    const shed = new THREE.Group();
    shed.position.set(shedX, 0, shedZ);

    const wall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.6, 1.65, 2.2)), mudWallMat);
    wall.position.y = 0.825;
    wall.castShadow = true;
    wall.receiveShadow = true;
    shed.add(wall);

    const roof = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(2.15, 0.95, 4)),
      fIdx % 2 === 0 ? thatchRoofMat : tinRoofMat
    );
    roof.position.y = 2.08;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    shed.add(roof);

    const door = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.75, 1.32, 0.08)), darkTimberMat);
    door.position.set(0, 0.66, 1.12);
    shed.add(door);

    // Leaning manual spade & pitchfork beside hut door
    const handle = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 1.28, 6)), darkTimberMat);
    handle.position.set(0.75, 0.62, 1.2);
    handle.rotation.x = -0.22;
    shed.add(handle);

    farmGroup.add(shed);

    // 3. Hand-tilled raised vegetable beds & manual crops
    const bedWidth = hw * 1.1;
    for (let r = 0; r < 4; r++) {
      const bz = -0.6 + r * 1.18;
      const bx = farm.shedSide === 'west' ? 1.1 : farm.shedSide === 'east' ? -1.1 : 0;
      const bed = new THREE.Mesh(bedGeo, soilBedMat);
      bed.position.set(bx, 0.06, bz);
      bed.scale.set(bedWidth, 1, 1);
      bed.receiveShadow = true;
      farmGroup.add(bed);

      const bushCount = 7;
      for (let b = 0; b < bushCount; b++) {
        const px = bx - bedWidth * 0.42 + (b / (bushCount - 1)) * (bedWidth * 0.84);
        const bush = new THREE.Mesh(
          bushGeo,
          (r + b) % 3 === 0 ? manualCropGoldMat : manualCropMat
        );
        bush.position.set(px, 0.22, bz);
        bush.scale.set(1.0, 0.85 + ((r + b) % 3) * 0.16, 1.0);
        farmGroup.add(bush);
      }
    }

    // 4. Wooden Hand-Cart / Wheelbarrow + Stacked Grain Sacks
    const cart = new THREE.Group();
    cart.position.set(farm.shedSide === 'west' ? -1.8 : 1.8, 0, 1.6);
    cart.rotation.y = fIdx * 0.7;
    const cartTub = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.95, 0.36, 0.68)), darkTimberMat);
    cartTub.position.y = 0.38;
    cartTub.castShadow = true;
    cart.add(cartTub);
    const wheelL = new THREE.Mesh(wheelGeo, bambooWoodMat);
    wheelL.position.set(0.32, 0.22, 0.38);
    const wheelR = new THREE.Mesh(wheelGeo, bambooWoodMat);
    wheelR.position.set(0.32, 0.22, -0.38);
    const handleL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.7, 0.05, 0.05)), bambooWoodMat);
    handleL.position.set(-0.72, 0.42, 0.22);
    const handleR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.7, 0.05, 0.05)), bambooWoodMat);
    handleR.position.set(-0.72, 0.42, -0.22);
    cart.add(wheelL, wheelR, handleL, handleR);
    farmGroup.add(cart);

    for (let s = 0; s < 3; s++) {
      const sack = new THREE.Mesh(sackGeo, sackMat);
      sack.position.set(shedX + 1.55 + (s % 2) * 0.42, s === 2 ? 0.48 : 0.22, shedZ + 0.75);
      sack.castShadow = true;
      farmGroup.add(sack);
    }

    group.add(farmGroup);
  }

  // Build 8 Animated Manual Farmers (2 per neighboring farm)
  const farmers: FarmerEntity[] = [];
  const headGeo = trackGeo(new THREE.SphereGeometry(0.145, 10, 10));
  const hatGeo = trackGeo(new THREE.ConeGeometry(0.34, 0.17, 12));
  const torsoGeo = trackGeo(new THREE.CylinderGeometry(0.17, 0.2, 0.56, 10));
  const legGeo = trackGeo(new THREE.CylinderGeometry(0.065, 0.055, 0.58, 8));
  const armGeo = trackGeo(new THREE.CylinderGeometry(0.048, 0.042, 0.46, 8));
  const hoeShaftGeo = trackGeo(new THREE.CylinderGeometry(0.02, 0.02, 1.08, 6));
  const hoeBladeGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.03, 0.11));
  const basketGeo = trackGeo(new THREE.CylinderGeometry(0.22, 0.14, 0.22, 10));
  const stolenFruitGeo = trackGeo(new THREE.SphereGeometry(0.11, 8, 8));
  const alertRingGeo = trackGeo(new THREE.RingGeometry(0.45, 0.62, 24));
  alertRingGeo.rotateX(-Math.PI / 2);

  for (let fIdx = 0; fIdx < NEIGHBOR_FARMS.length; fIdx++) {
    const farm = NEIGHBOR_FARMS[fIdx];
    const shirtMat = trackMat(new THREE.MeshStandardMaterial({ color: farm.accentHex, roughness: 0.8 }));
    const lungiMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: fIdx % 2 === 0 ? 0x1e3a8a : 0x3f6212,
        roughness: 0.88,
      })
    );

    for (let slotIdx = 0; slotIdx < 2; slotIdx++) {
      const farmerId = `${farm.id}_farmer_${slotIdx + 1}`;
      const farmerName = farm.farmerNames[slotIdx];

      const root = new THREE.Group();
      root.name = `ManualFarmer_${farmerId}`;

      const torsoGroup = new THREE.Group();
      torsoGroup.position.set(0, 0.62, 0);

      const torso = new THREE.Mesh(torsoGeo, shirtMat);
      torso.position.y = 0.28;
      torso.castShadow = true;
      torsoGroup.add(torso);

      const head = new THREE.Mesh(headGeo, skinMat);
      head.position.y = 0.72;
      head.castShadow = true;
      torsoGroup.add(head);

      const hat = new THREE.Mesh(hatGeo, strawHatMat);
      hat.position.y = 0.88;
      hat.castShadow = true;
      torsoGroup.add(hat);

      // Left arm + woven harvest basket
      const leftArm = new THREE.Group();
      leftArm.position.set(-0.23, 0.5, 0);
      const lArmMesh = new THREE.Mesh(armGeo, skinMat);
      lArmMesh.position.y = -0.2;
      leftArm.add(lArmMesh);

      const basket = new THREE.Mesh(basketGeo, basketMat);
      basket.position.set(-0.04, -0.42, 0.08);
      basket.castShadow = true;
      leftArm.add(basket);

      const stolenLoadMesh = new THREE.Mesh(stolenFruitGeo, stolenFruitMat);
      stolenLoadMesh.position.set(-0.04, -0.34, 0.08);
      stolenLoadMesh.visible = false;
      leftArm.add(stolenLoadMesh);
      torsoGroup.add(leftArm);

      // Right arm + wooden manual hoe
      const rightArm = new THREE.Group();
      rightArm.position.set(0.23, 0.5, 0);
      const rArmMesh = new THREE.Mesh(armGeo, skinMat);
      rArmMesh.position.y = -0.2;
      rightArm.add(rArmMesh);

      const hoeShaft = new THREE.Mesh(hoeShaftGeo, darkTimberMat);
      hoeShaft.position.set(0.02, -0.36, 0.25);
      hoeShaft.rotation.x = Math.PI * 0.42;
      rightArm.add(hoeShaft);

      const hoeBlade = new THREE.Mesh(hoeBladeGeo, steelBladeMat);
      hoeBlade.position.set(0.02, -0.48, 0.76);
      rightArm.add(hoeBlade);
      torsoGroup.add(rightArm);

      root.add(torsoGroup);

      const leftLeg = new THREE.Mesh(legGeo, lungiMat);
      leftLeg.position.set(-0.1, 0.31, 0);
      leftLeg.castShadow = true;
      const rightLeg = new THREE.Mesh(legGeo, lungiMat);
      rightLeg.position.set(0.1, 0.31, 0);
      rightLeg.castShadow = true;
      root.add(leftLeg, rightLeg);

      const alertRingMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xef4444,
          transparent: true,
          opacity: 0.78,
          side: THREE.DoubleSide,
        })
      );
      const alertRing = new THREE.Mesh(alertRingGeo, alertRingMat);
      alertRing.position.y = 0.04;
      alertRing.visible = false;
      root.add(alertRing);

      const homeX = farm.centerX + (slotIdx === 0 ? -1.4 : 1.5);
      const homeZ = farm.centerZ + (slotIdx === 0 ? 0.5 : 1.8);
      root.position.set(homeX, 0, homeZ);
      group.add(root);

      farmers.push({
        id: farmerId,
        name: farmerName,
        farm,
        root,
        torsoGroup,
        leftArm,
        rightArm,
        leftLeg,
        rightLeg,
        stolenLoadMesh,
        alertRing,
        homeX,
        homeZ,
        x: homeX,
        z: homeZ,
        yaw: 0,
        targetX: homeX,
        targetZ: homeZ,
        state: 'working_own_farm',
        targetFieldId: null,
        actionTimer: 1.5 + slotIdx * 1.1,
        raidCooldown: 5.5 + (fIdx * 2 + slotIdx) * 4.5,
        carryingStolenCount: 0,
        totalSnatched: 0,
        totalDamaged: 0,
        totalDeterred: 0,
        spottedAlertSent: false,
        phase: fIdx * 1.4 + slotIdx * 2.3,
      });
    }
  }

  let totalSnatchedCrops = 0;
  let totalDamagedCrops = 0;
  let totalDeterred = 0;
  let lastRaidsEnabled = true;

  const startFarmerRaid = (
    farmer: FarmerEntity,
    overrideFieldId?: EstateFieldId
  ): boolean => {
    const fieldId =
      overrideFieldId ??
      farmer.farm.targetFieldIds[
        Math.floor(Math.random() * farmer.farm.targetFieldIds.length)
      ];
    const targetField = ESTATE_FIELD_BY_ID[fieldId];
    if (!targetField) return false;
    farmer.state = 'approaching_border';
    farmer.targetFieldId = fieldId;
    farmer.targetX = targetField.centerX + (Math.random() - 0.5) * 4.2;
    farmer.targetZ = targetField.centerZ + (Math.random() - 0.5) * 2.8;
    farmer.actionTimer = 0;
    farmer.spottedAlertSent = false;
    return true;
  };

  const triggerRaidNow = (
    farmId?: NeighborFarmSpec['id'],
    targetFieldId?: EstateFieldId
  ): boolean => {
    const candidates = farmers.filter(
      (f) =>
        (!farmId || f.farm.id === farmId) &&
        (f.state === 'working_own_farm' || f.state === 'returning_home')
    );
    const chosen = candidates[0] ?? farmers.find((f) => !farmId || f.farm.id === farmId);
    if (!chosen) return false;
    return startFarmerRaid(chosen, targetFieldId);
  };

  const triggerDeterAll = (): number => {
    let count = 0;
    for (const f of farmers) {
      if (
        f.state === 'approaching_border' ||
        f.state === 'snatching_crop' ||
        f.state === 'damaging_crop'
      ) {
        f.state = 'fleeing';
        f.targetX = f.homeX;
        f.targetZ = f.homeZ;
        f.carryingStolenCount = 0;
        f.totalDeterred += 1;
        totalDeterred += 1;
        f.raidCooldown = 18 + Math.random() * 10;
        count += 1;
      }
    }
    return count;
  };

  const eventsOut: NeighborRaidEvent[] = [];
  const snapshotsOut: NeighborFarmerSnapshot[] = [];

  const update = (
    dt: number,
    elapsed: number,
    rovers: RoverGuardContext[],
    options: NeighborFarmsUpdateOptions
  ) => {
    const clampedDt = Math.min(0.06, Math.max(0.001, dt));
    lastRaidsEnabled = options.raidsEnabled;
    eventsOut.length = 0;
    snapshotsOut.length = 0;

    let activeTrespassers = 0;

    for (let i = 0; i < farmers.length; i++) {
      const f = farmers[i];
      const insideEstate = isPointInsideOurEstate(f.x, f.z);

      // Check proximity to patrolling rovers (Surveillance Scouts & Pest Guards deter from wider radius)
      let scaredByBot: RoverGuardContext | null = null;
      for (let rIdx = 0; rIdx < rovers.length; rIdx++) {
        const rv = rovers[rIdx];
        const d = Math.hypot(rv.xM - f.x, rv.zM - f.z);
        const deterRadius =
          rv.role === 'surveillance' || rv.role === 'pest_control' ? 4.4 : 2.65;
        if (
          d < deterRadius &&
          (f.state === 'approaching_border' ||
            f.state === 'snatching_crop' ||
            f.state === 'damaging_crop')
        ) {
          scaredByBot = rv;
          break;
        }
      }

      if (scaredByBot) {
        const hadStolen = f.carryingStolenCount > 0;
        const fieldId = f.targetFieldId ?? options.heroFieldId;
        f.state = 'fleeing';
        f.targetX = f.homeX;
        f.targetZ = f.homeZ;
        f.carryingStolenCount = 0;
        f.totalDeterred += 1;
        totalDeterred += 1;
        f.raidCooldown = 16 + Math.random() * 11;
        eventsOut.push({
          kind: 'deterred',
          farmerId: f.id,
          farmerName: f.name,
          farmName: f.farm.farmName,
          fieldId,
          xM: f.x,
          zM: f.z,
          botId: scaredByBot.deviceId,
        });
        if (hadStolen) {
          totalSnatchedCrops = Math.max(0, totalSnatchedCrops - 1);
        }
      }

      if (
        insideEstate &&
        !f.spottedAlertSent &&
        (f.state === 'approaching_border' ||
          f.state === 'snatching_crop' ||
          f.state === 'damaging_crop')
      ) {
        f.spottedAlertSent = true;
        eventsOut.push({
          kind: 'spotted',
          farmerId: f.id,
          farmerName: f.name,
          farmName: f.farm.farmName,
          fieldId: f.targetFieldId ?? options.heroFieldId,
          xM: f.x,
          zM: f.z,
        });
      }

      if (f.state === 'working_own_farm') {
        f.actionTimer -= clampedDt;
        f.raidCooldown -= clampedDt;

        const distHome = Math.hypot(f.targetX - f.x, f.targetZ - f.z);
        if (distHome < 0.25 && f.actionTimer <= 0) {
          f.targetX = f.farm.centerX + (Math.random() - 0.5) * (f.farm.halfW * 1.15);
          f.targetZ = f.farm.centerZ - 0.6 + Math.random() * (f.farm.halfD * 0.9);
          f.actionTimer = 2.6 + Math.random() * 2.4;
        }

        if (options.raidsEnabled && f.raidCooldown <= 0) {
          // Only launch if fewer than 3 farmers are currently raiding so telemetry stays readable
          const currentRaiders = farmers.filter(
            (o) =>
              o.state === 'approaching_border' ||
              o.state === 'snatching_crop' ||
              o.state === 'damaging_crop'
          ).length;
          if (currentRaiders < 3) {
            const raidHeroChance = i % 3 === 0;
            startFarmerRaid(f, raidHeroChance ? 'north' : undefined);
          } else {
            f.raidCooldown = 6 + Math.random() * 5;
          }
        }
      } else if (f.state === 'approaching_border') {
        const dGoal = Math.hypot(f.targetX - f.x, f.targetZ - f.z);
        if (dGoal < 0.45) {
          f.state = Math.random() < 0.58 ? 'snatching_crop' : 'damaging_crop';
          f.actionTimer = 1.65;
        }
      } else if (f.state === 'snatching_crop') {
        f.actionTimer -= clampedDt;
        if (f.actionTimer <= 0) {
          f.carryingStolenCount += 1;
          f.totalSnatched += 1;
          totalSnatchedCrops += 1;
          const fieldId = f.targetFieldId ?? 'north';
          eventsOut.push({
            kind: 'snatch',
            farmerId: f.id,
            farmerName: f.name,
            farmName: f.farm.farmName,
            fieldId,
            xM: f.x,
            zM: f.z,
          });
          if (f.carryingStolenCount < 2 && Math.random() < 0.55) {
            // Move 1.4m down row to damage or snatch another plant
            const tf = ESTATE_FIELD_BY_ID[fieldId];
            f.targetX = tf.centerX + (Math.random() - 0.5) * 4.0;
            f.targetZ = tf.centerZ + (Math.random() - 0.5) * 2.5;
            f.state = 'damaging_crop';
            f.actionTimer = 1.3;
          } else {
            f.state = 'returning_home';
            f.targetX = f.homeX;
            f.targetZ = f.homeZ;
          }
        }
      } else if (f.state === 'damaging_crop') {
        const dGoal = Math.hypot(f.targetX - f.x, f.targetZ - f.z);
        if (dGoal < 0.45) {
          f.actionTimer -= clampedDt;
          if (f.actionTimer <= 0) {
            f.totalDamaged += 1;
            totalDamagedCrops += 1;
            eventsOut.push({
              kind: 'damage',
              farmerId: f.id,
              farmerName: f.name,
              farmName: f.farm.farmName,
              fieldId: f.targetFieldId ?? 'north',
              xM: f.x,
              zM: f.z,
            });
            f.state = 'returning_home';
            f.targetX = f.homeX;
            f.targetZ = f.homeZ;
          }
        }
      } else if (f.state === 'fleeing' || f.state === 'returning_home') {
        const dHome = Math.hypot(f.homeX - f.x, f.homeZ - f.z);
        if (dHome < 0.65) {
          f.state = 'working_own_farm';
          f.targetFieldId = null;
          f.carryingStolenCount = 0;
          f.spottedAlertSent = false;
          f.actionTimer = 2.2 + Math.random() * 2.0;
          f.raidCooldown = 14 + Math.random() * 14;
        }
      }

      if (
        insideEstate ||
        f.state === 'approaching_border' ||
        f.state === 'snatching_crop' ||
        f.state === 'damaging_crop'
      ) {
        if (insideEstate) activeTrespassers += 1;
      }

      // Locomotion & limb animation
      const dx = f.targetX - f.x;
      const dz = f.targetZ - f.z;
      const dist = Math.hypot(dx, dz);
      const speed =
        f.state === 'fleeing'
          ? 2.45
          : f.state === 'approaching_border'
          ? 1.52
          : f.state === 'returning_home'
          ? 1.65
          : f.state === 'working_own_farm' && dist > 0.3
          ? 0.92
          : f.state === 'damaging_crop' && dist > 0.45
          ? 1.25
          : 0;

      if (speed > 0 && dist > 0.08) {
        const desiredYaw = Math.atan2(dx, dz);
        const diff = Math.atan2(Math.sin(desiredYaw - f.yaw), Math.cos(desiredYaw - f.yaw));
        f.yaw += diff * Math.min(1, clampedDt * 8.0);
        const step = Math.min(dist, speed * clampedDt);
        const nextPos = avoidEstateBuildings(
          f.x + Math.sin(f.yaw) * step,
          f.z + Math.cos(f.yaw) * step
        );
        f.x = nextPos.x;
        f.z = nextPos.z;
        f.phase += clampedDt * speed * 6.5;
      } else {
        f.phase += clampedDt * 4.5;
      }

      f.root.position.set(f.x, 0, f.z);
      f.root.rotation.y = f.yaw;

      if (f.state === 'snatching_crop') {
        f.torsoGroup.rotation.x = 0.55 + Math.sin(elapsed * 9 + i) * 0.12;
        f.leftArm.rotation.x = -0.85 + Math.sin(elapsed * 12 + i) * 0.3;
        f.rightArm.rotation.x = -0.4;
        f.leftLeg.rotation.x = 0;
        f.rightLeg.rotation.x = 0;
      } else if (f.state === 'damaging_crop' && dist <= 0.45) {
        f.torsoGroup.rotation.x = 0.25;
        f.rightArm.rotation.x = -0.95 + Math.sin(elapsed * 14 + i) * 0.72;
        f.leftArm.rotation.x = 0.15;
        f.leftLeg.rotation.x = 0;
        f.rightLeg.rotation.x = 0;
      } else if (f.state === 'working_own_farm' && speed === 0) {
        f.torsoGroup.rotation.x = 0.22 + Math.sin(elapsed * 3.5 + i) * 0.08;
        f.rightArm.rotation.x = -0.6 + Math.sin(elapsed * 4.5 + i) * 0.42;
        f.leftArm.rotation.x = 0.1;
        f.leftLeg.rotation.x = 0;
        f.rightLeg.rotation.x = 0;
      } else if (f.state === 'fleeing') {
        f.torsoGroup.rotation.x = 0.16;
        f.leftArm.rotation.x = -1.6 + Math.sin(elapsed * 16 + i) * 0.45;
        f.rightArm.rotation.x = -1.4 - Math.sin(elapsed * 16 + i) * 0.45;
        f.leftLeg.rotation.x = Math.sin(f.phase) * 0.68;
        f.rightLeg.rotation.x = -Math.sin(f.phase) * 0.68;
      } else {
        f.torsoGroup.rotation.x = 0.05;
        const swing = speed > 0 ? Math.sin(f.phase) * 0.52 : 0;
        f.leftLeg.rotation.x = swing;
        f.rightLeg.rotation.x = -swing;
        f.leftArm.rotation.x = -swing * 0.6;
        f.rightArm.rotation.x = swing * 0.5;
      }

      f.stolenLoadMesh.visible = f.carryingStolenCount > 0;
      if (f.stolenLoadMesh.visible) {
        f.stolenLoadMesh.scale.setScalar(0.85 + Math.min(3, f.carryingStolenCount) * 0.22);
      }

      const showRing =
        insideEstate &&
        (f.state === 'approaching_border' ||
          f.state === 'snatching_crop' ||
          f.state === 'damaging_crop' ||
          f.state === 'fleeing');
      f.alertRing.visible = showRing;
      if (showRing) {
        const ringMat = f.alertRing.material as THREE.MeshBasicMaterial;
        ringMat.color.setHex(f.state === 'fleeing' ? 0x38bdf8 : 0xef4444);
        const pulse = 0.9 + Math.sin(elapsed * 10 + i) * 0.18;
        f.alertRing.scale.setScalar(pulse);
      }

      snapshotsOut.push({
        id: f.id,
        name: f.name,
        farmId: f.farm.id,
        farmName: f.farm.farmName,
        state: f.state,
        xM: Number(f.x.toFixed(2)),
        zM: Number(f.z.toFixed(2)),
        insideOurEstate: insideEstate,
        targetFieldId: f.targetFieldId,
        carryingStolenCount: f.carryingStolenCount,
        totalSnatched: f.totalSnatched,
        totalDamaged: f.totalDamaged,
        totalDeterred: f.totalDeterred,
      });
    }

    return {
      farmers: snapshotsOut,
      events: eventsOut,
      totals: {
        totalSnatchedCrops,
        totalDamagedCrops,
        totalDeterred,
        activeTrespassers,
        raidsEnabled: lastRaidsEnabled,
      },
    };
  };

  return {
    group,
    update,
    triggerRaidNow,
    triggerDeterAll,
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
