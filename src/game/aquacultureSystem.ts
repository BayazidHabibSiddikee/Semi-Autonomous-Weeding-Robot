import * as THREE from 'three';
import {
  AQUACULTURE_FEED_SILO,
  AQUACULTURE_PONDS,
  FishPondSpec,
} from './worldLayout';

export interface PondRuntimeState {
  pondId: FishPondSpec['id'];
  hopperFeedKg: number;
  hopperCapacityKg: number;
}

export interface ActiveWaterBotFeedState {
  deviceId: string;
  pondId: FishPondSpec['id'];
  xM: number;
  zM: number;
  headingRad: number;
  firing: boolean;
  speedMps: number;
}

export interface AquacultureSystemHandle {
  group: THREE.Group;
  spawnFeedPelletBurst: (pondId: FishPondSpec['id'], wx: number, wz: number, count?: number) => void;
  update: (
    dt: number,
    elapsed: number,
    pondStates: PondRuntimeState[],
    siloFeedKg: number,
    waterBots: ActiveWaterBotFeedState[]
  ) => void;
  dispose: () => void;
}

export interface WaterFeederBotRig {
  root: THREE.Group;
  spreaderDisc: THREE.Mesh;
  hopperFillMesh: THREE.Mesh;
  propellerL: THREE.Mesh;
  propellerR: THREE.Mesh;
  wakeRing: THREE.Mesh;
  pelletCone: THREE.Mesh;
  beacon: THREE.Mesh;
  hitbox: THREE.Mesh;
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
}

export interface TransportBotRig {
  root: THREE.Group;
  leftWheels: THREE.Object3D[];
  rightWheels: THREE.Object3D[];
  cargoSacks: THREE.Mesh[];
  transferBeam: THREE.Mesh;
  beacon: THREE.Mesh;
  hitbox: THREE.Mesh;
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
}

function createPondWaterTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(128, 128, 18, 128, 128, 140);
  grad.addColorStop(0, '#0f766e');
  grad.addColorStop(0.65, '#0d5e58');
  grad.addColorStop(1, '#114a44');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle organic water caustics & surface shimmer streaks
  for (let i = 0; i < 64; i++) {
    const x = ((i * 53) % 240) + 8;
    const y = ((i * 97) % 240) + 8;
    const rx = 10 + (i % 5) * 6;
    const ry = 4 + (i % 3) * 3;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(103, 232, 249, 0.14)' : 'rgba(167, 243, 208, 0.10)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, (i * 0.4) % Math.PI, 0, Math.PI * 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.5, 2.5);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSignTexture(title: string, accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 112;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0c1c18';
  ctx.fillRect(0, 0, 512, 112);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, 502, 102);
  ctx.fillStyle = '#ecfdf5';
  ctx.font = 'bold 28px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 56);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Composite multi-part 3D Autonomous Aquatic Fish Feeder Boat (USV Catamaran).
 */
export function buildWaterFeederBotRig(accentHex: number): WaterFeederBotRig {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const trackG = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackM = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const root = new THREE.Group();

  const hullMat = trackM(
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.34, metalness: 0.18 })
  );
  const accentMat = trackM(
    new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.36, metalness: 0.25 })
  );
  const deckMat = trackM(
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45, metalness: 0.55 })
  );
  const solarMat = trackM(
    new THREE.MeshStandardMaterial({ color: 0x0f294a, roughness: 0.22, metalness: 0.65 })
  );
  const metalMat = trackM(
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.3, metalness: 0.78 })
  );
  const feedMat = trackM(
    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.78, metalness: 0.05 })
  );

  // Twin catamaran pontoons (oriented along +X bow)
  const pontoonGeo = trackG(new THREE.CapsuleGeometry(0.052, 0.44, 5, 10));
  pontoonGeo.rotateZ(Math.PI / 2);
  for (const pz of [-0.14, 0.14]) {
    const pontoon = new THREE.Mesh(pontoonGeo, hullMat);
    pontoon.position.set(0, 0.045, pz);
    root.add(pontoon);

    const bowStripe = new THREE.Mesh(
      trackG(new THREE.BoxGeometry(0.14, 0.025, 0.078)),
      accentMat
    );
    bowStripe.position.set(0.16, 0.088, pz);
    root.add(bowStripe);
  }

  // Cross-deck & solar electronics canopy
  const deck = new THREE.Mesh(trackG(new THREE.BoxGeometry(0.42, 0.036, 0.34)), deckMat);
  deck.position.set(0, 0.095, 0);
  root.add(deck);

  const solarWing = new THREE.Mesh(trackG(new THREE.BoxGeometry(0.32, 0.016, 0.28)), solarMat);
  solarWing.position.set(-0.04, 0.125, 0);
  root.add(solarWing);

  // Cylindrical fish-feed hopper drum + visible internal feed level column
  const hopperShell = new THREE.Mesh(
    trackG(new THREE.CylinderGeometry(0.082, 0.068, 0.15, 12)),
    trackM(
      new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        roughness: 0.25,
        metalness: 0.2,
        transparent: true,
        opacity: 0.62,
      })
    )
  );
  hopperShell.position.set(0.06, 0.2, 0);
  root.add(hopperShell);

  const hopperFillMesh = new THREE.Mesh(
    trackG(new THREE.CylinderGeometry(0.066, 0.058, 0.12, 10)),
    feedMat
  );
  hopperFillMesh.position.set(0.06, 0.195, 0);
  root.add(hopperFillMesh);

  const hopperCap = new THREE.Mesh(
    trackG(new THREE.CylinderGeometry(0.088, 0.088, 0.02, 12)),
    accentMat
  );
  hopperCap.position.set(0.06, 0.28, 0);
  root.add(hopperCap);

  // Bow rotary pellet spreader disc & chute
  const chute = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.018, 0.032, 0.08, 8)), metalMat);
  chute.position.set(0.21, 0.145, 0);
  chute.rotation.z = -0.35;
  root.add(chute);

  const spreaderDisc = new THREE.Mesh(
    trackG(new THREE.CylinderGeometry(0.048, 0.048, 0.014, 10)),
    metalMat
  );
  spreaderDisc.position.set(0.24, 0.11, 0);
  root.add(spreaderDisc);

  // Stern twin thrusters & spinning propellers
  const propGeo = trackG(new THREE.BoxGeometry(0.012, 0.068, 0.018));
  const propellerL = new THREE.Mesh(propGeo, metalMat);
  propellerL.position.set(-0.27, 0.042, -0.14);
  const propellerR = new THREE.Mesh(propGeo, metalMat);
  propellerR.position.set(-0.27, 0.042, 0.14);
  root.add(propellerL, propellerR);

  // Mast + glowing cyan navigation beacon
  const mast = new THREE.Mesh(trackG(new THREE.CylinderGeometry(0.009, 0.012, 0.2, 6)), metalMat);
  mast.position.set(-0.14, 0.22, 0);
  root.add(mast);

  const beacon = new THREE.Mesh(
    trackG(new THREE.SphereGeometry(0.026, 10, 8)),
    trackM(new THREE.MeshBasicMaterial({ color: 0x06b6d4 }))
  );
  beacon.position.set(-0.14, 0.33, 0);
  root.add(beacon);

  // Water wake ring & active feed-broadcast cone
  const wakeGeo = trackG(new THREE.RingGeometry(0.22, 0.29, 24));
  wakeGeo.rotateX(-Math.PI / 2);
  const wakeRing = new THREE.Mesh(
    wakeGeo,
    trackM(
      new THREE.MeshBasicMaterial({
        color: 0xa5f3fc,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    )
  );
  wakeRing.position.set(0, 0.016, 0);
  root.add(wakeRing);

  const pelletConeGeo = trackG(new THREE.ConeGeometry(0.22, 0.14, 12, 1, true));
  const pelletCone = new THREE.Mesh(
    pelletConeGeo,
    trackM(
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.48,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    )
  );
  pelletCone.position.set(0.32, 0.055, 0);
  pelletCone.rotation.z = Math.PI;
  pelletCone.visible = false;
  root.add(pelletCone);

  const hitbox = new THREE.Mesh(
    trackG(new THREE.BoxGeometry(0.65, 0.45, 0.48)),
    trackM(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }))
  );
  hitbox.position.set(0, 0.18, 0);
  root.add(hitbox);

  return {
    root,
    spreaderDisc,
    hopperFillMesh,
    propellerL,
    propellerR,
    wakeRing,
    pelletCone,
    beacon,
    hitbox,
    geometries,
    materials,
  };
}

/**
 * Composite multi-part 3D Autonomous Feed Transportation Cargo UGV Rover (6-wheel flatbed).
 */
export function buildTransportBotRig(accentHex: number): TransportBotRig {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const trackG = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackM = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const root = new THREE.Group();

  const frameMat = trackM(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.65 })
  );
  const cabMat = trackM(
    new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.35, metalness: 0.3 })
  );
  const tireMat = trackM(
    new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.88, metalness: 0.08 })
  );
  const hubMat = trackM(
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.38, metalness: 0.65 })
  );
  const bedMat = trackM(
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.65, metalness: 0.45 })
  );
  const sackMat = trackM(
    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.86, metalness: 0.04 })
  );

  // Heavy lower chassis spine
  const chassis = new THREE.Mesh(trackG(new THREE.BoxGeometry(0.62, 0.065, 0.34)), frameMat);
  chassis.position.set(0, 0.105, 0);
  root.add(chassis);

  // Forward autonomous cab cowl + LED bumper strip
  const cab = new THREE.Mesh(trackG(new THREE.BoxGeometry(0.18, 0.145, 0.34)), cabMat);
  cab.position.set(0.22, 0.19, 0);
  root.add(cab);

  const bumperLight = new THREE.Mesh(
    trackG(new THREE.BoxGeometry(0.02, 0.03, 0.28)),
    trackM(new THREE.MeshBasicMaterial({ color: 0xfef08a }))
  );
  bumperLight.position.set(0.315, 0.18, 0);
  root.add(bumperLight);

  // LiDAR navigation puck on cab roof
  const lidarBase = new THREE.Mesh(
    trackG(new THREE.CylinderGeometry(0.042, 0.046, 0.04, 12)),
    frameMat
  );
  lidarBase.position.set(0.22, 0.28, 0);
  root.add(lidarBase);

  // Rear flatbed cargo hopper rails
  const bedFloor = new THREE.Mesh(trackG(new THREE.BoxGeometry(0.42, 0.024, 0.38)), bedMat);
  bedFloor.position.set(-0.09, 0.15, 0);
  root.add(bedFloor);

  const railSideGeo = trackG(new THREE.BoxGeometry(0.42, 0.075, 0.022));
  for (const rz of [-0.18, 0.18]) {
    const rail = new THREE.Mesh(railSideGeo, cabMat);
    rail.position.set(-0.09, 0.195, rz);
    root.add(rail);
  }
  const tailGate = new THREE.Mesh(trackG(new THREE.BoxGeometry(0.022, 0.075, 0.38)), cabMat);
  tailGate.position.set(-0.29, 0.195, 0);
  root.add(tailGate);

  // 4 Visible Feed Sacks inside flatbed (dynamically shown/hidden based on cargoFeedKg)
  const sackGeo = trackG(new THREE.CapsuleGeometry(0.052, 0.095, 4, 8));
  sackGeo.rotateZ(Math.PI / 2);
  const cargoSacks: THREE.Mesh[] = [];
  const sackOffsets: Array<[number, number, number]> = [
    [-0.02, 0.195, -0.08],
    [-0.02, 0.195, 0.08],
    [-0.17, 0.195, -0.08],
    [-0.17, 0.195, 0.08],
  ];
  for (const [sx, sy, sz] of sackOffsets) {
    const sack = new THREE.Mesh(sackGeo, sackMat);
    sack.scale.set(1, 0.65, 1);
    sack.position.set(sx, sy, sz);
    root.add(sack);
    cargoSacks.push(sack);
  }

  // 6 Rugged Wheels (3 per side)
  const tireGeo = trackG(new THREE.CylinderGeometry(0.076, 0.076, 0.055, 14));
  tireGeo.rotateX(Math.PI / 2);
  const hubGeo = trackG(new THREE.CylinderGeometry(0.036, 0.036, 0.06, 8));
  hubGeo.rotateX(Math.PI / 2);

  const leftWheels: THREE.Object3D[] = [];
  const rightWheels: THREE.Object3D[] = [];
  for (const wx of [-0.21, 0.0, 0.21]) {
    for (const side of [-1, 1] as const) {
      const wg = new THREE.Group();
      wg.position.set(wx, 0.076, side * 0.2);
      const tire = new THREE.Mesh(tireGeo, tireMat);
      const hub = new THREE.Mesh(hubGeo, hubMat);
      wg.add(tire, hub);
      root.add(wg);
      if (side < 0) leftWheels.push(wg);
      else rightWheels.push(wg);
    }
  }

  // Status Beacon & Feed Unload Conveyor Beam
  const beacon = new THREE.Mesh(
    trackG(new THREE.SphereGeometry(0.028, 10, 8)),
    trackM(new THREE.MeshBasicMaterial({ color: 0xf59e0b }))
  );
  beacon.position.set(0.22, 0.34, 0);
  root.add(beacon);

  const transferBeam = new THREE.Mesh(
    trackG(new THREE.CylinderGeometry(0.02, 0.035, 0.26, 8)),
    trackM(
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.78,
      })
    )
  );
  transferBeam.rotation.z = Math.PI / 2;
  transferBeam.position.set(0.4, 0.16, 0);
  transferBeam.visible = false;
  root.add(transferBeam);

  const hitbox = new THREE.Mesh(
    trackG(new THREE.BoxGeometry(0.72, 0.45, 0.52)),
    trackM(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }))
  );
  hitbox.position.set(0, 0.2, 0);
  root.add(hitbox);

  return {
    root,
    leftWheels,
    rightWheels,
    cargoSacks,
    transferBeam,
    beacon,
    hitbox,
    geometries,
    materials,
  };
}

interface SimFishInstance {
  pond: FishPondSpec;
  group: THREE.Group;
  tailPivot: THREE.Group;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  orbitPhase: number;
  orbitFreq: number;
  radiusX: number;
  radiusZ: number;
}

interface FloatingPelletSlot {
  active: boolean;
  pondId: FishPondSpec['id'];
  age: number;
  life: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
}

interface SplashRippleSlot {
  active: boolean;
  age: number;
  life: number;
  x: number;
  z: number;
  maxScale: number;
}

export function buildAquacultureSystem(): AquacultureSystemHandle {
  const group = new THREE.Group();
  group.name = 'AquaculturePondsAndFeedSystem';

  const disposables: {
    geometries: THREE.BufferGeometry[];
    materials: THREE.Material[];
    textures: THREE.Texture[];
  } = {
    geometries: [],
    materials: [],
    textures: [],
  };

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.materials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    disposables.textures.push(t);
    return t;
  };

  const waterTex = trackTex(createPondWaterTexture());
  const stoneBankMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.9, metalness: 0.05 })
  );
  const earthBermMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x5c7432, roughness: 0.92, metalness: 0.01 })
  );
  const basinBedMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x162b26, roughness: 0.96, metalness: 0.0 })
  );
  const dockWoodMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x855832, roughness: 0.84, metalness: 0.04 })
  );
  const metalMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.38, metalness: 0.72 })
  );
  const hopperBodyMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.4, metalness: 0.35 })
  );
  const reedMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x4d7c0f, roughness: 0.85, metalness: 0.0 })
  );

  const pondWaterMats: THREE.MeshStandardMaterial[] = [];
  const aeratorPaddles: THREE.Mesh[] = [];
  const hopperBars = new Map<FishPondSpec['id'], { bar: THREE.Mesh; mat: THREE.MeshBasicMaterial }>();

  const fishList: SimFishInstance[] = [];

  // Shared geometries for multi-part fish
  const fishBodyGeo = trackGeo(new THREE.SphereGeometry(0.11, 10, 8));
  fishBodyGeo.scale(1.55, 0.75, 0.48);
  const fishDorsalGeo = trackGeo(new THREE.ConeGeometry(0.04, 0.08, 4));
  const fishTailGeo = trackGeo(new THREE.ConeGeometry(0.062, 0.13, 4));
  fishTailGeo.rotateZ(-Math.PI / 2);
  const fishFinMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.55, transparent: true, opacity: 0.88 })
  );
  const reedBladeGeo = trackGeo(new THREE.ConeGeometry(0.032, 0.52, 5));

  // Build all 3 Fish Ponds situated immediately after the crop fields
  for (const pond of AQUACULTURE_PONDS) {
    const pondG = new THREE.Group();
    pondG.name = `AquaculturePond_${pond.id}`;
    pondG.position.set(pond.centerX, 0, pond.centerZ);

    const w = pond.halfW * 2;
    const d = pond.halfD * 2;

    // Grassy earthen embankment berm framing the pond
    const outerBerm = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(w + 1.9, 0.16, d + 1.9)),
      earthBermMat
    );
    outerBerm.position.set(0, 0.05, 0);
    outerBerm.receiveShadow = true;
    pondG.add(outerBerm);

    // Stone rip-rap inner collar around the water edge
    const railThickness = 0.45;
    const collarN = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(w + 0.9, 0.2, railThickness)),
      stoneBankMat
    );
    collarN.position.set(0, 0.08, -pond.halfD - 0.22);
    const collarS = collarN.clone();
    collarS.position.set(0, 0.08, pond.halfD + 0.22);
    const collarW = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(railThickness, 0.2, d + 0.9)),
      stoneBankMat
    );
    collarW.position.set(-pond.halfW - 0.22, 0.08, 0);
    const collarE = collarW.clone();
    collarE.position.set(pond.halfW + 0.22, 0.08, 0);
    pondG.add(collarN, collarS, collarW, collarE);

    // Shaded deep water basin bed
    const basin = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(w, d)), basinBedMat);
    basin.rotation.x = -Math.PI / 2;
    basin.position.y = 0.015;
    pondG.add(basin);

    // Animated translucent shimmering water surface
    const waterMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: waterTex.clone(),
        color: pond.waterTintHex,
        roughness: 0.14,
        metalness: 0.24,
        transparent: true,
        opacity: 0.78,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    if (waterMat.map) {
      trackTex(waterMat.map);
      waterMat.map.repeat.set(Math.max(2, w / 4), Math.max(2, d / 4));
    }
    pondWaterMats.push(waterMat);

    const waterMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(w, d, 12, 12)), waterMat);
    waterMesh.rotation.x = -Math.PI / 2;
    waterMesh.position.y = 0.125;
    waterMesh.receiveShadow = true;
    pondG.add(waterMesh);

    // Bankside cattail reed tufts
    for (let r = 0; r < 14; r++) {
      const side = r % 4;
      let rx = 0;
      let rz = 0;
      if (side === 0) {
        rx = (Math.sin(r * 2.1) * 0.85) * pond.halfW;
        rz = -pond.halfD - 0.35;
      } else if (side === 1) {
        rx = (Math.cos(r * 1.9) * 0.85) * pond.halfW;
        rz = pond.halfD + 0.35;
      } else if (side === 2) {
        rx = pond.halfW + 0.35;
        rz = (Math.sin(r * 2.7) * 0.82) * pond.halfD;
      } else {
        rx = -pond.halfW - 0.35;
        rz = (Math.cos(r * 2.3) * 0.82) * pond.halfD;
      }
      const blade = new THREE.Mesh(reedBladeGeo, reedMat);
      blade.position.set(rx, 0.34, rz);
      blade.rotation.set(Math.sin(r) * 0.16, r * 0.8, Math.cos(r) * 0.16);
      pondG.add(blade);
    }

    // Floating paddle-wheel oxygenator aerator at far pond corner
    const aeratorFloat = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.45, 0.08, 8, 16)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4 }))
    );
    aeratorFloat.rotation.x = Math.PI / 2;
    aeratorFloat.position.set(pond.halfW * 0.45, 0.14, -pond.halfD * 0.45);
    pondG.add(aeratorFloat);

    const paddle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.64, 0.09, 0.12)), metalMat);
    paddle.position.set(pond.halfW * 0.45, 0.16, -pond.halfD * 0.45);
    pondG.add(paddle);
    aeratorPaddles.push(paddle);

    // Feeder Pier Dock + Pond-Side Feed Hopper (connects Transport landDock <-> WaterBot waterDock)
    const lx = pond.hopperX - pond.centerX;
    const lz = pond.hopperZ - pond.centerZ;
    const pierG = new THREE.Group();
    pierG.position.set(lx, 0, lz);

    const pierDeck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.9, 0.12, 1.55)), dockWoodMat);
    pierDeck.position.set(0, 0.2, 0);
    pierDeck.castShadow = true;
    pierDeck.receiveShadow = true;
    pierG.add(pierDeck);

    // Pier support pilings
    const pilingGeo = trackGeo(new THREE.CylinderGeometry(0.065, 0.075, 0.34, 8));
    for (const [px, pz] of [[-0.8, -0.62], [0.8, -0.62], [-0.8, 0.62], [0.8, 0.62]]) {
      const piling = new THREE.Mesh(pilingGeo, dockWoodMat);
      piling.position.set(px, 0.08, pz);
      pierG.add(piling);
    }

    // Pond-side cylindrical Feed Hopper tank + funnel base
    const tank = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.36, 0.36, 0.72, 14)),
      hopperBodyMat
    );
    tank.position.set(0, 0.72, 0);
    tank.castShadow = true;
    pierG.add(tank);

    const cone = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.4, 0.25, 14)), metalMat);
    cone.position.set(0, 1.2, 0);
    pierG.add(cone);

    // Hopper fill level LED bar gauge
    const barMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x10b981 }));
    const barMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.56, 0.06)), barMat);
    barMesh.position.set(0, 0.72, 0.37);
    pierG.add(barMesh);
    hopperBars.set(pond.id, { bar: barMesh, mat: barMat });

    // Pond identification sign board
    const signTex = trackTex(createSignTexture(`${pond.shortLabel} FEED HOPPER`, '#22d3ee'));
    const signMesh = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(1.25, 0.28)),
      trackMat(new THREE.MeshBasicMaterial({ map: signTex, side: THREE.DoubleSide }))
    );
    signMesh.position.set(0, 1.56, 0);
    if (pond.id === 'pond_east' || pond.id === 'pond_west') {
      signMesh.rotation.y = Math.PI / 2;
    }
    pierG.add(signMesh);

    pondG.add(pierG);
    group.add(pondG);

    // Populate composite multi-part 3D Fish School inside this pond
    for (let f = 0; f < pond.fishCount; f++) {
      const fishG = new THREE.Group();
      const colorHex = pond.fishColors[f % pond.fishColors.length];
      const fishMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: colorHex,
          roughness: 0.28,
          metalness: 0.14,
        })
      );

      const body = new THREE.Mesh(fishBodyGeo, fishMat);
      fishG.add(body);

      const dorsal = new THREE.Mesh(fishDorsalGeo, fishFinMat);
      dorsal.position.set(-0.02, 0.075, 0);
      dorsal.rotation.z = 0.35;
      fishG.add(dorsal);

      const tailPivot = new THREE.Group();
      tailPivot.position.set(-0.15, 0, 0);
      const tail = new THREE.Mesh(fishTailGeo, fishFinMat);
      tail.position.set(-0.055, 0, 0);
      tail.scale.set(1, 0.9, 0.28);
      tailPivot.add(tail);
      fishG.add(tailPivot);

      const sc = 0.85 + (f % 4) * 0.18;
      fishG.scale.setScalar(sc);

      const rx = (0.32 + ((f * 19) % 10) / 17) * (pond.halfW - 1.1);
      const rz = (0.32 + ((f * 23) % 11) / 18) * (pond.halfD - 1.1);
      const phase = (f / pond.fishCount) * Math.PI * 2;
      const sx = pond.centerX + Math.cos(phase) * rx;
      const sz = pond.centerZ + Math.sin(phase) * rz;

      fishG.position.set(sx, 0.078, sz);
      group.add(fishG);

      fishList.push({
        pond,
        group: fishG,
        tailPivot,
        x: sx,
        y: 0.078,
        z: sz,
        yaw: phase,
        speed: 0.65 + (f % 5) * 0.14,
        orbitPhase: phase,
        orbitFreq: (f % 2 === 0 ? 1 : -1) * (0.26 + (f % 4) * 0.06),
        radiusX: rx,
        radiusZ: rz,
      });
    }
  }

  // Build Aquaculture Central Feed Silo & Transport Loading Bay (at AQUACULTURE_FEED_SILO)
  const siloG = new THREE.Group();
  siloG.name = 'AquacultureFeedSiloDepot';
  siloG.position.set(AQUACULTURE_FEED_SILO.centerX, 0, AQUACULTURE_FEED_SILO.centerZ);

  const siloPad = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(AQUACULTURE_FEED_SILO.halfW * 2, 0.04, AQUACULTURE_FEED_SILO.halfD * 2)),
    stoneBankMat
  );
  siloPad.position.y = 0.02;
  siloPad.receiveShadow = true;
  siloG.add(siloPad);

  const siloDrum = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.68, 0.68, 1.85, 16)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.34, metalness: 0.62 }))
  );
  siloDrum.position.set(0.28, 1.12, 0);
  siloDrum.castShadow = true;
  siloG.add(siloDrum);

  const siloCap = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.74, 0.45, 16)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4, metalness: 0.35 }))
  );
  siloCap.position.set(0.28, 2.27, 0);
  siloG.add(siloCap);

  // Silo support legs + discharge auger chute extending west toward transport load dock
  const legGeo = trackGeo(new THREE.CylinderGeometry(0.045, 0.055, 0.42, 8));
  for (const [lx, lz] of [[-0.18, -0.45], [0.72, -0.45], [-0.18, 0.45], [0.72, 0.45]]) {
    const leg = new THREE.Mesh(legGeo, metalMat);
    leg.position.set(lx, 0.21, lz);
    siloG.add(leg);
  }

  const auger = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.075, 0.075, 1.35, 10)),
    metalMat
  );
  auger.rotation.z = Math.PI * 0.32;
  auger.position.set(-0.58, 0.74, 0);
  siloG.add(auger);

  const siloGaugeMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
  const siloGaugeBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 1.4, 0.08)), siloGaugeMat);
  siloGaugeBar.position.set(-0.4, 1.12, 0.42);
  siloG.add(siloGaugeBar);

  // Stacked burlap feed sacks beside loading apron
  const palletSackGeo = trackGeo(new THREE.CapsuleGeometry(0.1, 0.22, 4, 8));
  palletSackGeo.rotateZ(Math.PI / 2);
  const palletSackMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.88 })
  );
  for (const [px, py, pz] of [[-0.68, 0.12, 0.56], [-0.68, 0.12, 0.82], [-0.68, 0.27, 0.69]]) {
    const bag = new THREE.Mesh(palletSackGeo, palletSackMat);
    bag.scale.set(1, 0.68, 1);
    bag.position.set(px, py, pz);
    siloG.add(bag);
  }

  const siloSignTex = trackTex(createSignTexture('AQUACULTURE FEED SILO', '#f59e0b'));
  const siloSign = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(2.15, 0.44)),
    trackMat(new THREE.MeshBasicMaterial({ map: siloSignTex, side: THREE.DoubleSide }))
  );
  siloSign.position.set(0.28, 2.75, 0);
  siloG.add(siloSign);

  group.add(siloG);

  // Pooled 3D Fish Feed Pellets (falling/floating amber granules)
  const MAX_PELLETS = 160;
  const pelletSlots: FloatingPelletSlot[] = Array.from({ length: MAX_PELLETS }, () => ({
    active: false,
    pondId: 'pond_east',
    age: 0,
    life: 4.0,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
  }));
  let pelletCursor = 0;

  const pelletInst = new THREE.InstancedMesh(
    trackGeo(new THREE.SphereGeometry(0.028, 6, 5)),
    trackMat(new THREE.MeshBasicMaterial({ color: 0xf59e0b })),
    MAX_PELLETS
  );
  pelletInst.frustumCulled = false;
  const zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < MAX_PELLETS; i++) pelletInst.setMatrixAt(i, zeroMatrix);
  pelletInst.instanceMatrix.needsUpdate = true;
  group.add(pelletInst);

  // Pooled Water Splash Ripples on pond surfaces
  const MAX_RIPPLES = 36;
  const rippleSlots: SplashRippleSlot[] = Array.from({ length: MAX_RIPPLES }, () => ({
    active: false,
    age: 0,
    life: 1.2,
    x: 0,
    z: 0,
    maxScale: 1,
  }));
  let rippleCursor = 0;

  const rippleGeo = trackGeo(new THREE.RingGeometry(0.12, 0.16, 18));
  rippleGeo.rotateX(-Math.PI / 2);
  const rippleMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const rippleInst = new THREE.InstancedMesh(rippleGeo, rippleMat, MAX_RIPPLES);
  rippleInst.frustumCulled = false;
  for (let i = 0; i < MAX_RIPPLES; i++) rippleInst.setMatrixAt(i, zeroMatrix);
  rippleInst.instanceMatrix.needsUpdate = true;
  group.add(rippleInst);

  const spawnSplashRipple = (wx: number, wz: number, maxScale = 1.8) => {
    const r = rippleSlots[rippleCursor];
    rippleCursor = (rippleCursor + 1) % MAX_RIPPLES;
    r.active = true;
    r.age = 0;
    r.life = 0.85 + Math.random() * 0.4;
    r.x = wx;
    r.z = wz;
    r.maxScale = maxScale;
  };

  const spawnFeedPelletBurst = (pondId: FishPondSpec['id'], wx: number, wz: number, count = 8) => {
    for (let i = 0; i < count; i++) {
      const slot = pelletSlots[pelletCursor];
      pelletCursor = (pelletCursor + 1) % MAX_PELLETS;
      slot.active = true;
      slot.pondId = pondId;
      slot.age = 0;
      slot.life = 4.2 + Math.random() * 2.2;
      const ang = Math.random() * Math.PI * 2;
      const spd = 0.35 + Math.random() * 1.1;
      slot.x = wx + (Math.random() - 0.5) * 0.14;
      slot.y = 0.28 + Math.random() * 0.08;
      slot.z = wz + (Math.random() - 0.5) * 0.14;
      slot.vx = Math.cos(ang) * spd;
      slot.vy = 0.5 + Math.random() * 0.45;
      slot.vz = Math.sin(ang) * spd;
    }
    spawnSplashRipple(wx, wz, 2.2);
  };

  const dummy = new THREE.Object3D();
  let autoFeedBurstTimer = 0;

  const update = (
    dt: number,
    elapsed: number,
    pondStates: PondRuntimeState[],
    siloFeedKg: number,
    waterBots: ActiveWaterBotFeedState[]
  ) => {
    const clampedDt = Math.min(0.05, Math.max(0.001, dt));

    // 1. Animate pond water shimmer & spinning aerator paddle wheels
    for (let i = 0; i < pondWaterMats.length; i++) {
      const m = pondWaterMats[i].map;
      if (m) {
        m.offset.x = (elapsed * 0.025 + i * 0.2) % 1;
        m.offset.y = (Math.sin(elapsed * 0.35 + i) * 0.015) % 1;
      }
    }
    for (let i = 0; i < aeratorPaddles.length; i++) {
      aeratorPaddles[i].rotation.x = elapsed * 4.5 + i;
    }

    // 2. Sync pond hopper fill gauges & Feed Silo bar
    for (const ps of pondStates) {
      const hb = hopperBars.get(ps.pondId);
      if (hb) {
        const ratio = Math.max(0.06, Math.min(1, ps.hopperFeedKg / Math.max(1, ps.hopperCapacityKg)));
        hb.bar.scale.y = ratio;
        hb.bar.position.y = 0.44 + ratio * 0.28;
        hb.mat.color.setHex(ratio < 0.22 ? 0xef4444 : ratio < 0.5 ? 0xf59e0b : 0x10b981);
      }
    }
    const siloRatio = Math.max(0.08, Math.min(1, siloFeedKg / 1200));
    siloGaugeBar.scale.y = siloRatio;
    siloGaugeBar.position.y = 0.42 + siloRatio * 0.7;

    // 3. Emit 3D feed pellets from actively spreading Water Feeder Bots
    autoFeedBurstTimer += clampedDt;
    if (autoFeedBurstTimer >= 0.22) {
      autoFeedBurstTimer = 0;
      for (const wb of waterBots) {
        if (wb.firing) {
          const throwX = wb.xM + Math.cos(wb.headingRad) * 0.35;
          const throwZ = wb.zM - Math.sin(wb.headingRad) * 0.35;
          spawnFeedPelletBurst(wb.pondId, throwX, throwZ, 4);
        }
      }
    }

    // 4. Advance floating/falling pellets
    let pelletDirty = false;
    for (let i = 0; i < MAX_PELLETS; i++) {
      const slot = pelletSlots[i];
      if (!slot.active) continue;
      pelletDirty = true;
      slot.age += clampedDt;
      if (slot.age >= slot.life) {
        slot.active = false;
        pelletInst.setMatrixAt(i, zeroMatrix);
        continue;
      }
      if (slot.y > 0.132) {
        slot.vy -= 4.2 * clampedDt;
        slot.x += slot.vx * clampedDt;
        slot.y += slot.vy * clampedDt;
        slot.z += slot.vz * clampedDt;
        if (slot.y <= 0.132) {
          slot.y = 0.132;
          slot.vx *= 0.15;
          slot.vz *= 0.15;
          if (Math.random() < 0.25) spawnSplashRipple(slot.x, slot.z, 1.1);
        }
      } else {
        slot.y = 0.13 + Math.sin(elapsed * 5 + i) * 0.008;
      }
      const fade = slot.age > slot.life * 0.75 ? 1 - (slot.age - slot.life * 0.75) / (slot.life * 0.25) : 1;
      dummy.position.set(slot.x, slot.y, slot.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(Math.max(0.01, fade));
      dummy.updateMatrix();
      pelletInst.setMatrixAt(i, dummy.matrix);
    }
    if (pelletDirty) pelletInst.instanceMatrix.needsUpdate = true;

    // 5. Advance expanding water ripples
    let rippleDirty = false;
    for (let i = 0; i < MAX_RIPPLES; i++) {
      const r = rippleSlots[i];
      if (!r.active) continue;
      rippleDirty = true;
      r.age += clampedDt;
      if (r.age >= r.life) {
        r.active = false;
        rippleInst.setMatrixAt(i, zeroMatrix);
        continue;
      }
      const t = r.age / r.life;
      const sc = (0.3 + t * r.maxScale);
      dummy.position.set(r.x, 0.136, r.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(sc, 1 - t * 0.65, sc);
      dummy.updateMatrix();
      rippleInst.setMatrixAt(i, dummy.matrix);
    }
    if (rippleDirty) rippleInst.instanceMatrix.needsUpdate = true;

    // 6. Animate composite 3D fish schools — swim naturally & rush to dropped pellets!
    for (let i = 0; i < fishList.length; i++) {
      const fish = fishList[i];
      // Look for nearest floating feed pellet inside this fish's pond
      let targetPelletIdx = -1;
      let bestPelletDistSq = 24;
      for (let p = 0; p < MAX_PELLETS; p++) {
        const pel = pelletSlots[p];
        if (!pel.active || pel.pondId !== fish.pond.id || pel.y > 0.17) continue;
        const dSq = (pel.x - fish.x) * (pel.x - fish.x) + (pel.z - fish.z) * (pel.z - fish.z);
        if (dSq < bestPelletDistSq) {
          bestPelletDistSq = dSq;
          targetPelletIdx = p;
        }
      }

      let tx: number;
      let ty: number;
      let tz: number;
      let moveSpeed = fish.speed;

      if (targetPelletIdx >= 0) {
        const pel = pelletSlots[targetPelletIdx];
        tx = pel.x;
        tz = pel.z;
        ty = 0.108;
        moveSpeed = fish.speed * 1.95;
        if (bestPelletDistSq < 0.045) {
          pel.active = false;
          pelletInst.setMatrixAt(targetPelletIdx, zeroMatrix);
          pelletInst.instanceMatrix.needsUpdate = true;
          spawnSplashRipple(pel.x, pel.z, 1.45);
        }
      } else {
        fish.orbitPhase += clampedDt * fish.orbitFreq;
        tx = fish.pond.centerX + Math.cos(fish.orbitPhase) * fish.radiusX;
        tz = fish.pond.centerZ + Math.sin(fish.orbitPhase * 1.4 + i * 0.3) * fish.radiusZ;
        ty = 0.068 + Math.sin(elapsed * 1.6 + i) * 0.015;
      }

      const dx = tx - fish.x;
      const dz = tz - fish.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.02) {
        const desiredYaw = Math.atan2(-dz, dx);
        const yawDiff = Math.atan2(Math.sin(desiredYaw - fish.yaw), Math.cos(desiredYaw - fish.yaw));
        fish.yaw += yawDiff * Math.min(1, clampedDt * 4.5);
        const step = Math.min(dist, moveSpeed * clampedDt);
        fish.x += (dx / dist) * step;
        fish.z += (dz / dist) * step;
      }
      fish.y += (ty - fish.y) * Math.min(1, clampedDt * 4.0);

      // Keep strictly inside pond water interior
      fish.x = Math.max(
        fish.pond.centerX - fish.pond.halfW + 0.45,
        Math.min(fish.pond.centerX + fish.pond.halfW - 0.45, fish.x)
      );
      fish.z = Math.max(
        fish.pond.centerZ - fish.pond.halfD + 0.45,
        Math.min(fish.pond.centerZ + fish.pond.halfD - 0.45, fish.z)
      );

      fish.group.position.set(fish.x, fish.y, fish.z);
      fish.group.rotation.y = fish.yaw;
      fish.tailPivot.rotation.y = Math.sin(elapsed * (targetPelletIdx >= 0 ? 18 : 9.5) + i) * 0.42;
    }
  };

  const dispose = () => {
    for (const g of disposables.geometries) g.dispose();
    for (const m of disposables.materials) m.dispose();
    for (const t of disposables.textures) t.dispose();
  };

  return {
    group,
    spawnFeedPelletBurst,
    update,
    dispose,
  };
}
