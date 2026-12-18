import * as THREE from 'three';
import { isPointInsidePolygon } from './bangladeshPlain';
import { BiomeVisualPalette } from './farmCareerCatalog';
import { CROP_FIELD_BY_ID } from './fieldTypesCatalog';
import { PathVisualizationData } from './fieldMissionEngine';
import { ProceduralTexturePack } from './textures';
import { WeatherOverlayConfig, computeWeatherSoilTraction } from './weatherPhysics';
import {
  CropFieldId,
  FieldObstacle3D,
  FieldPlant3D,
  FieldWeed3D,
  TreatmentToolType,
} from './types';
import {
  ALL_CULTIVATED_FIELDS,
  CHARGING_STATION_BOUNDS,
  FLOWER_GARDENS,
  HERO_FIELD_OFFSET,
  getClearBundSubSegments,
  isInsideExclusionZone,
} from './worldLayout';

export interface EstateWeedTarget {
  id: number;
  fieldId: string;
  wx: number;
  wz: number;
  dist: number;
}

export interface ChargingDockVisualState {
  bayId: number;
  botX: number;
  botZ: number;
  batteryPct: number;
}

export interface FieldEnvironmentHandle {
  workshopGroup: THREE.Group;
  fieldGroup: THREE.Group;
  setFieldType: (fieldType: CropFieldId) => void;
  setBiomeVisuals: (palette: BiomeVisualPalette | null) => void;
  setSoilMoisture: (moisturePct: number) => void;
  paintSoilAt: (x: number, z: number, moisturePct: number) => void;
  clearSoilPaint: () => void;
  syncFieldEntities: (
    crops: FieldPlant3D[],
    weeds: FieldWeed3D[],
    obstacles: FieldObstacle3D[]
  ) => void;
  syncPathVisualization: (pathData: PathVisualizationData) => void;
  findNearestEstateWeed: (wx: number, wz: number, maxRadius?: number) => EstateWeedTarget | null;
  treatEstateWeed: (
    weedId: number,
    tool: TreatmentToolType,
    amount?: number
  ) => { eliminated: boolean; wx: number; wz: number } | null;
  syncChargingTethers: (docked: ChargingDockVisualState[], elapsed: number) => void;
  spawnTreatmentParticles: (
    wx: number,
    wz: number,
    tool: TreatmentToolType,
    count?: number
  ) => void;
  spawnWorldParticles: (
    wx: number,
    wz: number,
    kind: TreatmentToolType | 'pest' | 'theft' | 'damage',
    count?: number
  ) => void;
  applyStageProgression: (unlockedFieldIds: string[]) => void;
  updateParticles: (dt: number) => void;
  updateWeatherEffects: (
    dt: number,
    elapsed: number,
    weatherCfg: WeatherOverlayConfig,
    focusX: number,
    focusZ: number,
    baseSoilMoisturePct?: number,
    soilCompactionPct?: number
  ) => void;
  dispose: () => void;
}

interface ParticleSlot {
  active: boolean;
  age: number;
  life: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  scale: number;
}

export const FIELD_LENGTH_M = 3.0;
export const FIELD_WIDTH_M = 2.4;
export const FIELD_ROW_Z = [-0.84, -0.28, 0.28, 0.84];

function makeTrapezoidBedGeometry(length: number): THREE.ExtrudeGeometry {
  // Real sculpted raised agricultural crop bed cross-section (wider base, sloped shoulders, flat crown)
  const shape = new THREE.Shape();
  shape.moveTo(-0.105, 0);
  shape.lineTo(-0.072, 0.032);
  shape.lineTo(0.072, 0.032);
  shape.lineTo(0.105, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: length,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  geo.rotateY(Math.PI / 2);
  geo.translate(-length / 2, 0, 0);
  return geo;
}

export function buildGameEnvironments(
  textures: ProceduralTexturePack
): FieldEnvironmentHandle {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const localTextures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    localTextures.push(t);
    return t;
  };

  // =========================================================================
  // 1. WORKSHOP ASSEMBLY BAY
  // =========================================================================
  const workshopGroup = new THREE.Group();
  workshopGroup.name = 'WorkshopBay';

  const benchTop = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.5, 0.06, 1.05)),
    trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.plywoodDark,
        roughness: 0.72,
        metalness: 0.04,
      })
    )
  );
  benchTop.position.set(0, -0.032, 0);
  benchTop.receiveShadow = true;
  workshopGroup.add(benchTop);

  const cuttingMat = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.92, 0.66)),
    trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.workbenchMat,
        roughness: 0.62,
        metalness: 0.06,
      })
    )
  );
  cuttingMat.rotation.x = -Math.PI / 2;
  cuttingMat.position.y = 0.0;
  cuttingMat.receiveShadow = true;
  workshopGroup.add(cuttingMat);

  const studioFloor = new THREE.Mesh(
    trackGeo(new THREE.CircleGeometry(14, 40)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd9e2dd,
        roughness: 0.92,
        metalness: 0.02,
      })
    )
  );
  studioFloor.rotation.x = -Math.PI / 2;
  studioFloor.position.y = -0.78;
  workshopGroup.add(studioFloor);

  const legMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.78 })
  );
  const legGeo = trackGeo(new THREE.BoxGeometry(0.05, 0.72, 0.05));
  for (const lx of [-0.66, 0.66]) {
    for (const lz of [-0.44, 0.44]) {
      const leg = new THREE.Mesh(legGeo, legMat);
      leg.position.set(lx, -0.42, lz);
      workshopGroup.add(leg);
    }
  }

  const trayMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.3, metalness: 0.85 })
  );
  const trayBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 0.01, 0.1)), trayMat);
  trayBase.position.set(-0.52, 0.005, -0.32);
  trayBase.castShadow = true;
  trayBase.receiveShadow = true;
  workshopGroup.add(trayBase);

  const driverHandle = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.011, 0.01, 0.08, 10)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x059669, roughness: 0.45, metalness: 0.05 }))
  );
  driverHandle.rotation.z = Math.PI / 2;
  driverHandle.rotation.y = 0.3;
  driverHandle.position.set(0.48, 0.011, -0.34);
  workshopGroup.add(driverHandle);

  const driverShaft = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.0025, 0.0025, 0.09, 8)),
    trayMat
  );
  driverShaft.rotation.z = Math.PI / 2;
  driverShaft.rotation.y = 0.3;
  driverShaft.position.set(0.56, 0.011, -0.365);
  workshopGroup.add(driverShaft);

  // =========================================================================
  // 2. ONE GIANT BANGLADESHI AGRICULTURAL PLAIN SUBDIVIDED INTO 260+ FIELDS
  // =========================================================================
  const fieldGroup = new THREE.Group();
  fieldGroup.name = 'BangladeshAgriculturalEstate';
  fieldGroup.visible = false;

  const plainLayout = textures.bangladeshPlainLayout;

  // Vast outer horizon apron extending seamlessly beneath the 140m x 140m multi-field plain
  const horizonApronMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x739c36,
      roughness: 0.96,
      metalness: 0.0,
    })
  );
  const horizonApron = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(320, 320)),
    horizonApronMat
  );
  horizonApron.rotation.x = -Math.PI / 2;
  horizonApron.position.y = -0.055;
  fieldGroup.add(horizonApron);

  // Unified 140m x 140m Multi-Field Plain with 2048x2048 organic 260+ sub-field albedo + bump map
  const plainGeo = trackGeo(
    new THREE.PlaneGeometry(plainLayout.plainSizeM, plainLayout.plainSizeM, 1, 1)
  );
  plainGeo.rotateX(-Math.PI / 2);
  const plainMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.bangladeshPlainAlbedo,
      bumpMap: textures.bangladeshPlainBump,
      bumpScale: 0.012,
      color: 0xffffff,
      roughness: 0.94,
      metalness: 0.0,
    })
  );
  const plainMesh = new THREE.Mesh(plainGeo, plainMat);
  plainMesh.position.y = -0.012;
  plainMesh.receiveShadow = true;
  fieldGroup.add(plainMesh);

  // =========================================================================
  // CORE ACTIVE ROVER ZONE (North Tomato Zone, centered at HERO_FIELD_OFFSET)
  // =========================================================================
  const heroPlotGroup = new THREE.Group();
  heroPlotGroup.name = 'HeroActivePlotGroup';
  heroPlotGroup.position.set(HERO_FIELD_OFFSET.x, 0, HERO_FIELD_OFFSET.z);
  fieldGroup.add(heroPlotGroup);

  const soilMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.soilAlbedo,
      bumpMap: textures.soilBump,
      bumpScale: 0.018,
      roughness: 0.92,
      metalness: 0.02,
    })
  );
  const plotMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(8.8, 6.4)), soilMat);
  plotMesh.rotation.x = -Math.PI / 2;
  plotMesh.position.y = 0.0;
  plotMesh.receiveShadow = true;
  heroPlotGroup.add(plotMesh);

  // Compacted headland turnaround strips at East & West ends of North active zone
  const headlandMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5c4734,
      roughness: 0.96,
      metalness: 0.01,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const headlandGeo = trackGeo(new THREE.PlaneGeometry(0.62, 5.8));
  headlandGeo.rotateX(-Math.PI / 2);
  for (const hx of [-3.95, 3.95]) {
    const strip = new THREE.Mesh(headlandGeo, headlandMat);
    strip.position.set(hx, 0.002, 0);
    strip.receiveShadow = true;
    heroPlotGroup.add(strip);
  }

  // Sculpted trapezoidal raised crop beds (4 compact mission rows) + drip-irrigation lines & bamboo row stakes
  const ridgeGeo = trackGeo(makeTrapezoidBedGeometry(FIELD_LENGTH_M - 0.36));
  const ridgeMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.soilAlbedo,
      bumpMap: textures.soilBump,
      bumpScale: 0.014,
      color: 0xb69579,
      roughness: 0.95,
      metalness: 0.01,
    })
  );
  const dripTubeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1e2422, roughness: 0.48, metalness: 0.08 })
  );
  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xc2983b, roughness: 0.32, metalness: 0.78 })
  );
  const bambooMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xa68d53, roughness: 0.76, metalness: 0.02 })
  );
  const dripGeo = trackGeo(new THREE.CylinderGeometry(0.0055, 0.0055, FIELD_LENGTH_M - 0.24, 8));
  dripGeo.rotateZ(Math.PI / 2);
  const stakeGeo = trackGeo(new THREE.CylinderGeometry(0.011, 0.014, 0.26, 7));

  for (const rz of FIELD_ROW_Z) {
    const ridge = new THREE.Mesh(ridgeGeo, ridgeMat);
    ridge.position.set(0, 0.0, rz);
    ridge.receiveShadow = true;
    ridge.castShadow = true;
    heroPlotGroup.add(ridge);

    const dripLine = new THREE.Mesh(dripGeo, dripTubeMat);
    dripLine.position.set(-0.04, 0.034, rz + 0.045);
    heroPlotGroup.add(dripLine);

    for (const sx of [-1.42, 1.38]) {
      const stake = new THREE.Mesh(stakeGeo, bambooMat);
      stake.position.set(sx, 0.12, rz + 0.085);
      stake.castShadow = true;
      heroPlotGroup.add(stake);
    }
  }

  // West-side irrigation manifold header pipe + red shutoff valve
  const headerPipe = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.014, 0.014, 2.02, 10)),
    dripTubeMat
  );
  headerPipe.rotation.x = Math.PI / 2;
  headerPipe.position.set(-1.56, 0.018, 0.045);
  heroPlotGroup.add(headerPipe);

  const valveWheel = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.024, 0.005, 8, 16)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4, metalness: 0.35 }))
  );
  valveWheel.rotation.x = Math.PI / 2;
  valveWheel.position.set(-1.56, 0.08, -0.98);
  heroPlotGroup.add(valveWheel);

  const valveStem = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.007, 0.009, 0.07, 8)),
    brassMat
  );
  valveStem.position.set(-1.56, 0.045, -0.98);
  heroPlotGroup.add(valveStem);

  // Outer flanking tomato beds on the 8.8m x 6.4m North zone for rover-02 & multi-row coverage
  const outerNorthRidgeGeo = trackGeo(makeTrapezoidBedGeometry(7.2));
  for (const orz of [-2.34, -1.56, 1.56, 2.34]) {
    const outerRidge = new THREE.Mesh(outerNorthRidgeGeo, ridgeMat);
    outerRidge.position.set(0, 0.0, orz);
    outerRidge.receiveShadow = true;
    heroPlotGroup.add(outerRidge);
  }

  // Clean crop fields without marker lights


  // =========================================================================
  // 15 SURROUNDING DISTINCT CULTIVATED FIELDS BLANKETING THE ENTIRE ESTATE
  // =========================================================================
  const satPlotGeo = trackGeo(new THREE.PlaneGeometry(8.8, 6.4));
  satPlotGeo.rotateX(-Math.PI / 2);
  const satRowZ = [-2.42, -1.73, -1.04, -0.35, 0.35, 1.04, 1.73, 2.42];
  const satRidgeGeo = trackGeo(makeTrapezoidBedGeometry(7.2));
  const satDripGeo = trackGeo(new THREE.CylinderGeometry(0.0055, 0.0055, 7.3, 8));
  satDripGeo.rotateZ(Math.PI / 2);
  const satCanopyGeo = trackGeo(new THREE.DodecahedronGeometry(0.052, 0));
  const satCornStalkGeo = trackGeo(new THREE.CylinderGeometry(0.011, 0.016, 0.36, 6));
  const satAccentGeo = trackGeo(new THREE.SphereGeometry(0.019, 7, 6));
  const satEggplantAccentGeo = trackGeo(new THREE.CapsuleGeometry(0.014, 0.028, 4, 7));
  const satWeedGeo = trackGeo(new THREE.ConeGeometry(0.026, 0.055, 5));
  const satWeedMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x76b82a, roughness: 0.78 }));
  const hoopArchGeo = trackGeo(new THREE.TorusGeometry(0.32, 0.012, 6, 18, Math.PI));
  const hoopMetalMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.35, metalness: 0.78 })
  );
  const sprinklerStandGeo = trackGeo(new THREE.CylinderGeometry(0.009, 0.011, 0.34, 6));
  const sprinklerHeadGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.012, 0.025, 8));

  const timberBorderMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x6b4c30, roughness: 0.9, metalness: 0.02 })
  );
  const cornerPostGeo = trackGeo(new THREE.CylinderGeometry(0.036, 0.044, 0.34, 7));
  const fieldRailHGeo = trackGeo(new THREE.BoxGeometry(8.92, 0.045, 0.055));
  const fieldRailVGeo = trackGeo(new THREE.BoxGeometry(0.055, 0.045, 6.52));

  // Global interactive estate weeds across all 15 surrounding fields so every weeding bot cuts real 3D weeds!
  interface EstateWeedSlot {
    id: number;
    fieldId: string;
    wx: number;
    wz: number;
    yaw: number;
    baseScale: number;
    kind: number;
    progress: number; // 0 = fresh weed, >=1 = cut/scorched
    alive: boolean;
    regrowTimer: number;
  }
  const estateWeeds: EstateWeedSlot[] = [];
  const furrowBands = [-2.07, -1.38, -0.69, 0, 0.69, 1.38, 2.07];
  const satGroupByFieldId = new Map<string, THREE.Group>();

  for (const fieldSpec of ALL_CULTIVATED_FIELDS) {
    if (fieldSpec.id === 'north') continue;
    const cropSpec = CROP_FIELD_BY_ID[fieldSpec.defaultCrop];
    const satGroup = new THREE.Group();
    satGroup.name = `FarmZone_${fieldSpec.id}`;
    satGroup.position.set(fieldSpec.centerX, 0, fieldSpec.centerZ);
    satGroupByFieldId.set(fieldSpec.id, satGroup);

    const satSoilMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.soilAlbedo,
        bumpMap: textures.soilBump,
        bumpScale: 0.018,
        color: cropSpec.soilTintHex,
        roughness: 0.93,
        metalness: 0.01,
      })
    );
    const satPlot = new THREE.Mesh(satPlotGeo, satSoilMat);
    satPlot.position.y = 0.002;
    satPlot.receiveShadow = true;
    satGroup.add(satPlot);

    // Subtle timber plot framing curbs & corner stakes for realistic farm plot definition
    const railN = new THREE.Mesh(fieldRailHGeo, timberBorderMat);
    railN.position.set(0, 0.022, -3.23);
    const railS = new THREE.Mesh(fieldRailHGeo, timberBorderMat);
    railS.position.set(0, 0.022, 3.23);
    const railW = new THREE.Mesh(fieldRailVGeo, timberBorderMat);
    railW.position.set(-4.43, 0.022, 0);
    const railE = new THREE.Mesh(fieldRailVGeo, timberBorderMat);
    railE.position.set(4.43, 0.022, 0);
    satGroup.add(railN, railS, railW, railE);
    for (const [cx, cz] of [[-4.43, -3.23], [4.43, -3.23], [-4.43, 3.23], [4.43, 3.23]]) {
      const post = new THREE.Mesh(cornerPostGeo, timberBorderMat);
      post.position.set(cx, 0.16, cz);
      satGroup.add(post);
    }

    for (const hx of [-3.95, 3.95]) {
      const strip = new THREE.Mesh(headlandGeo, headlandMat);
      strip.position.set(hx, 0.004, 0);
      satGroup.add(strip);
    }

    const satRidgeMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.soilAlbedo,
        color: cropSpec.ridgeTintHex,
        roughness: fieldSpec.defaultCrop === 'strawberry' ? 0.58 : 0.95,
      })
    );
    for (const rz of satRowZ) {
      const ridge = new THREE.Mesh(satRidgeGeo, satRidgeMat);
      ridge.position.set(0, 0.002, rz);
      ridge.receiveShadow = true;
      satGroup.add(ridge);

      const dripLine = new THREE.Mesh(satDripGeo, dripTubeMat);
      dripLine.position.set(-0.04, 0.036, rz + 0.045);
      satGroup.add(dripLine);

      for (const sx of [-3.65, 3.62]) {
        const stake = new THREE.Mesh(stakeGeo, bambooMat);
        stake.position.set(sx, 0.12, rz + 0.085);
        satGroup.add(stake);
      }
    }

    // Zone-specific architectural equipment (polytunnel hoops, sprinkler risers, manifold)
    if (fieldSpec.defaultCrop === 'strawberry' || fieldSpec.defaultCrop === 'flower') {
      for (const rz of [-1.73, 0.35, 2.42]) {
        for (const hx of [-2.8, 0, 2.8]) {
          const hoop = new THREE.Mesh(hoopArchGeo, hoopMetalMat);
          hoop.position.set(hx, 0.02, rz);
          hoop.rotation.y = Math.PI / 2;
          satGroup.add(hoop);
        }
      }
    } else if (fieldSpec.defaultCrop === 'cabbage' || fieldSpec.defaultCrop === 'lettuce') {
      for (const sx of [-2.4, 2.4]) {
        for (const sz of [-1.4, 1.4]) {
          const riser = new THREE.Mesh(sprinklerStandGeo, hoopMetalMat);
          riser.position.set(sx, 0.17, sz);
          const nozzle = new THREE.Mesh(sprinklerHeadGeo, brassMat);
          nozzle.position.set(sx, 0.35, sz);
          satGroup.add(riser, nozzle);
        }
      }
    } else if (fieldSpec.defaultCrop === 'chili' || fieldSpec.defaultCrop === 'eggplant') {
      const zoneHeader = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.016, 0.016, 5.2, 8)),
        dripTubeMat
      );
      zoneHeader.rotation.x = Math.PI / 2;
      zoneHeader.position.set(-3.75, 0.022, 0);
      satGroup.add(zoneHeader);
    }

    // Instanced crop foliage & zone-specific species accents along the 8 raised beds
    const plantsPerRow = 22;
    const totalSatPlants = satRowZ.length * plantsPerRow;
    const canopyMat = trackMat(
      new THREE.MeshStandardMaterial({ color: cropSpec.cropLeafHex, roughness: 0.74 })
    );
    const accentMat = trackMat(
      new THREE.MeshStandardMaterial({ color: cropSpec.cropAccentHex, roughness: 0.42 })
    );
    const isCorn = fieldSpec.defaultCrop === 'corn';
    const isEggplant = fieldSpec.defaultCrop === 'eggplant';
    const canopyInst = new THREE.InstancedMesh(
      isCorn ? satCornStalkGeo : satCanopyGeo,
      canopyMat,
      totalSatPlants
    );
    const accentInst = new THREE.InstancedMesh(
      isEggplant ? satEggplantAccentGeo : satAccentGeo,
      accentMat,
      totalSatPlants
    );
    const satDummy = new THREE.Object3D();
    const plantTint = new THREE.Color();
    let pIdx = 0;
    for (let r = 0; r < satRowZ.length; r++) {
      const rz = satRowZ[r];
      for (let c = 0; c < plantsPerRow; c++) {
        const px = -3.4 + c * 0.32;
        if (isCorn) {
          satDummy.position.set(px, 0.2, rz);
          satDummy.rotation.set(0, (r * 7 + c) * 0.5, 0);
          satDummy.scale.set(1.05, 1.05 + (c % 3) * 0.14, 1.05);
          satDummy.updateMatrix();
          canopyInst.setMatrixAt(pIdx, satDummy.matrix);

          satDummy.position.set(px, 0.42 + (c % 3) * 0.03, rz);
          satDummy.scale.set(0.9, 1.55, 0.9);
          satDummy.updateMatrix();
          accentInst.setMatrixAt(pIdx, satDummy.matrix);
        } else {
          const heightScale =
            fieldSpec.defaultCrop === 'strawberry'
              ? 0.76
              : fieldSpec.defaultCrop === 'lettuce'
              ? 0.82
              : fieldSpec.defaultCrop === 'cabbage'
              ? 0.92
              : fieldSpec.defaultCrop === 'eggplant'
              ? 1.28
              : 1.18;
          satDummy.position.set(px, 0.075 * heightScale, rz);
          satDummy.rotation.set(0, (r * 7 + c) * 0.6, 0);
          satDummy.scale.set(
            fieldSpec.defaultCrop === 'lettuce' ? 1.32 : 1.16,
            0.94 * heightScale,
            fieldSpec.defaultCrop === 'lettuce' ? 1.32 : 1.16
          );
          satDummy.updateMatrix();
          canopyInst.setMatrixAt(pIdx, satDummy.matrix);

          satDummy.position.set(px + 0.016, 0.098 * heightScale, rz + 0.012);
          satDummy.rotation.set(isEggplant ? 0.22 : 0, (r + c) * 0.4, 0);
          satDummy.scale.setScalar(
            fieldSpec.defaultCrop === 'cabbage'
              ? 1.9
              : fieldSpec.defaultCrop === 'lettuce'
              ? 1.5
              : fieldSpec.defaultCrop === 'flower'
              ? 1.65
              : isEggplant
              ? 1.35
              : 1.12
          );
          satDummy.updateMatrix();
          accentInst.setMatrixAt(pIdx, satDummy.matrix);
        }
        plantTint.setRGB(
          0.9 + ((pIdx * 17) % 7) * 0.025,
          0.92 + ((pIdx * 13) % 7) * 0.02,
          0.88 + ((pIdx * 11) % 7) * 0.02
        );
        canopyInst.setColorAt(pIdx, plantTint);
        pIdx++;
      }
    }
    canopyInst.instanceMatrix.needsUpdate = true;
    if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
    canopyInst.frustumCulled = false;
    canopyInst.computeBoundingSphere();
    accentInst.instanceMatrix.needsUpdate = true;
    accentInst.frustumCulled = false;
    accentInst.computeBoundingSphere();
    satGroup.add(canopyInst, accentInst);

    // Seed 22 real interactive weeds along the inter-row furrows of each crop field
    for (let wi = 0; wi < 22; wi++) {
      const lx = -3.35 + ((wi * 41 + fieldSpec.centerX * 7) % 100) / 100 * 6.7;
      const lz = furrowBands[wi % furrowBands.length] + (((wi * 13) % 7) - 3) * 0.035;
      estateWeeds.push({
        id: estateWeeds.length,
        fieldId: fieldSpec.id,
        wx: fieldSpec.centerX + lx,
        wz: fieldSpec.centerZ + lz,
        yaw: wi * 0.9,
        baseScale: 0.95 + (wi % 4) * 0.16,
        kind: wi % 3,
        progress: 0,
        alive: true,
        regrowTimer: 0,
      });
    }

    fieldGroup.add(satGroup);
  }

  // Global InstancedMesh for ALL interactive estate weeds (live weeds + charred/cut stumps)
  const estateWeedLiveInst = new THREE.InstancedMesh(satWeedGeo, satWeedMat, Math.max(1, estateWeeds.length));
  const estateWeedCutGeo = trackGeo(new THREE.CircleGeometry(0.048, 10));
  estateWeedCutGeo.rotateX(-Math.PI / 2);
  const estateWeedCutMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b2615,
      roughness: 0.96,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const estateWeedCutInst = new THREE.InstancedMesh(estateWeedCutGeo, estateWeedCutMat, Math.max(1, estateWeeds.length));
  estateWeedLiveInst.frustumCulled = false;
  estateWeedCutInst.frustumCulled = false;

  const wDummy = new THREE.Object3D();
  const wColor = new THREE.Color();
  const updateEstateWeedInstance = (slot: EstateWeedSlot) => {
    if (slot.alive) {
      const shrink = Math.max(0.28, 1 - slot.progress * 0.72) * slot.baseScale;
      wDummy.position.set(slot.wx, 0.03 * shrink, slot.wz);
      wDummy.rotation.set(0, slot.yaw, 0);
      wDummy.scale.set(shrink * 1.15, shrink * 1.1, shrink * 1.15);
      wDummy.updateMatrix();
      estateWeedLiveInst.setMatrixAt(slot.id, wDummy.matrix);
      wColor.setHex(slot.kind === 0 ? 0x84cc16 : slot.kind === 1 ? 0x65a30d : 0xa3e635);
      estateWeedLiveInst.setColorAt(slot.id, wColor);

      wDummy.position.set(slot.wx, -1, slot.wz);
      wDummy.scale.setScalar(0);
      wDummy.updateMatrix();
      estateWeedCutInst.setMatrixAt(slot.id, wDummy.matrix);
    } else {
      wDummy.position.set(slot.wx, -1, slot.wz);
      wDummy.scale.setScalar(0);
      wDummy.updateMatrix();
      estateWeedLiveInst.setMatrixAt(slot.id, wDummy.matrix);

      wDummy.position.set(slot.wx, 0.011, slot.wz);
      wDummy.rotation.set(0, slot.yaw, 0);
      wDummy.scale.setScalar(slot.baseScale);
      wDummy.updateMatrix();
      estateWeedCutInst.setMatrixAt(slot.id, wDummy.matrix);
    }
  };
  for (const w of estateWeeds) {
    updateEstateWeedInstance(w);
  }
  estateWeedLiveInst.instanceMatrix.needsUpdate = true;
  if (estateWeedLiveInst.instanceColor) estateWeedLiveInst.instanceColor.needsUpdate = true;
  estateWeedCutInst.instanceMatrix.needsUpdate = true;
  fieldGroup.add(estateWeedLiveInst, estateWeedCutInst);

  // Clean soil furrows without scattered stones/pebbles

  // =========================================================================
  // REAL 3D NARROW ORGANIC GRASSY EARTHEN BUNDS (AILS) + LUSH CROP CARPETS
  // Aligned to the exact millimeter with the 260+ sub-fields painted below!
  // =========================================================================
  const nearBundEdges: Array<{ a: { x: number; z: number }; b: { x: number; z: number } }> = [];
  for (const e of plainLayout.bundEdges) {
    if (
      Math.max(Math.abs(e.a.x), Math.abs(e.b.x)) > 92 ||
      Math.max(Math.abs(e.a.z), Math.abs(e.b.z)) > 82
    ) {
      continue;
    }
    const subs = getClearBundSubSegments(e.a.x, e.a.z, e.b.x, e.b.z, 0.26, 0.45);
    for (const s of subs) {
      nearBundEdges.push(s);
    }
  }

  const nbDummy = new THREE.Object3D();
  const nbColor = new THREE.Color();

  if (nearBundEdges.length > 0) {
    const ailGrassGeo = trackGeo(new THREE.BoxGeometry(1, 0.088, 0.34));
    const ailGrassMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x567a24,
        roughness: 0.95,
        metalness: 0.0,
      })
    );
    const ailDirtGeo = trackGeo(new THREE.BoxGeometry(1, 0.02, 0.14));
    const ailDirtMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xa68c5c,
        roughness: 0.96,
        metalness: 0.0,
      })
    );

    const ailGrassInst = new THREE.InstancedMesh(ailGrassGeo, ailGrassMat, nearBundEdges.length);
    const ailDirtInst = new THREE.InstancedMesh(ailDirtGeo, ailDirtMat, nearBundEdges.length);

    nearBundEdges.forEach((edge, i) => {
      const mx = (edge.a.x + edge.b.x) * 0.5;
      const mz = (edge.a.z + edge.b.z) * 0.5;
      const dx = edge.b.x - edge.a.x;
      const dz = edge.b.z - edge.a.z;
      const len = Math.hypot(dx, dz) + 0.24;
      const yaw = -Math.atan2(dz, dx);

      nbDummy.position.set(mx, 0.032, mz);
      nbDummy.rotation.set(0, yaw, 0);
      nbDummy.scale.set(len, 1, 1);
      nbDummy.updateMatrix();
      ailGrassInst.setMatrixAt(i, nbDummy.matrix);

      nbDummy.position.set(mx, 0.078, mz);
      nbDummy.scale.set(len, 1, 1);
      nbDummy.updateMatrix();
      ailDirtInst.setMatrixAt(i, nbDummy.matrix);
    });

    ailGrassInst.instanceMatrix.needsUpdate = true;
    ailGrassInst.frustumCulled = false;
    ailGrassInst.receiveShadow = true;
    ailGrassInst.computeBoundingSphere();

    ailDirtInst.instanceMatrix.needsUpdate = true;
    ailDirtInst.frustumCulled = false;
    ailDirtInst.receiveShadow = true;
    ailDirtInst.computeBoundingSphere();

    fieldGroup.add(ailGrassInst, ailDirtInst);
  }

  // Natural Low-Profile 3D Foliage Tufts, Golden Straw Stubble, Wet Paddy Shoots & Mustard/Maize
  // Populated inside every near & midground organic sub-field strictly inside its polygon boundary!
  const tuftList: { x: number; y: number; z: number; sx: number; sy: number; sz: number; hex: number; rot: number }[] = [];
  const stalkList: { x: number; y: number; z: number; sy: number; hex: number }[] = [];
  const bloomList: { x: number; y: number; z: number; sx: number; sy: number; sz: number; hex: number }[] = [];
  const paddySheenList: { x: number; z: number; sx: number; sz: number }[] = [];

  for (const field of plainLayout.subfields) {
    if (field.isActivePlot) continue;
    if (Math.abs(field.center.x) > 54 || Math.abs(field.center.z) > 46) continue;

    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const pt of field.points) {
      if (pt.x < minX) minX = pt.x;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.z < minZ) minZ = pt.z;
      if (pt.z > maxZ) maxZ = pt.z;
    }

    if (field.kind === 'wet_paddy') {
      paddySheenList.push({
        x: field.center.x,
        z: field.center.z,
        sx: Math.max(1.2, (maxX - minX) * 0.72),
        sz: Math.max(1.2, (maxZ - minZ) * 0.72),
      });
    }

    const step =
      field.kind === 'harvested_stubble'
        ? 0.92
        : field.kind === 'ploughed_loam'
        ? 999
        : Math.hypot(field.center.x, field.center.z) < 12
        ? 0.62
        : 0.96;

    let idx = 0;
    for (let gx = minX + 0.35; gx <= maxX - 0.35; gx += step) {
      for (let gz = minZ + 0.35; gz <= maxZ - 0.35; gz += step) {
        idx++;
        const hash = (field.seed + idx * 73) % 1000;
        const px = gx + ((hash % 23) - 11) * 0.022;
        const pz = gz + (((hash * 7) % 23) - 11) * 0.022;
        if (!isPointInsidePolygon(px, pz, field.points)) continue;

        // Keep clear of Control Center courtyard & all 4 cultivated fields
        if (isInsideExclusionZone(px, pz, 0.22)) continue;

        const rot = (hash * 0.13) % 6.28;

        if (field.kind === 'lush_crop_bright') {
          const hex = hash % 3 === 0 ? 0x6ea81e : hash % 3 === 1 ? 0x82bd24 : 0x589117;
          tuftList.push({
            x: px,
            y: 0.06,
            z: pz,
            sx: 0.34 + (hash % 5) * 0.03,
            sy: 0.15 + (hash % 4) * 0.025,
            sz: 0.34 + ((hash * 3) % 5) * 0.03,
            hex,
            rot,
          });
        } else if (field.kind === 'lush_crop_deep') {
          const hex = hash % 3 === 0 ? 0x4b821a : hash % 3 === 1 ? 0x5c9620 : 0x3b6b13;
          tuftList.push({
            x: px,
            y: 0.07,
            z: pz,
            sx: 0.36 + (hash % 5) * 0.03,
            sy: 0.18 + (hash % 4) * 0.028,
            sz: 0.36,
            hex,
            rot,
          });
        } else if (field.kind === 'ripening_yellow_green') {
          const hex = hash % 3 === 0 ? 0x9ab824 : hash % 3 === 1 ? 0xb0c42a : 0x7da31d;
          tuftList.push({
            x: px,
            y: 0.065,
            z: pz,
            sx: 0.34,
            sy: 0.16 + (hash % 4) * 0.02,
            sz: 0.34,
            hex,
            rot,
          });
        } else if (field.kind === 'harvested_stubble') {
          const hex = hash % 2 === 0 ? 0xc2a46c : 0xd4bb88;
          tuftList.push({
            x: px,
            y: 0.024,
            z: pz,
            sx: 0.36,
            sy: 0.055,
            sz: 0.24,
            hex,
            rot,
          });
        } else if (field.kind === 'wet_paddy') {
          const hex = hash % 2 === 0 ? 0x5a8c28 : 0x6ea132;
          tuftList.push({
            x: px,
            y: 0.075,
            z: pz,
            sx: 0.22,
            sy: 0.22 + (hash % 4) * 0.02,
            sz: 0.22,
            hex,
            rot,
          });
        } else if (field.kind === 'mustard_gold') {
          tuftList.push({
            x: px,
            y: 0.08,
            z: pz,
            sx: 0.32,
            sy: 0.22,
            sz: 0.32,
            hex: 0x548f22,
            rot,
          });
          bloomList.push({
            x: px,
            y: 0.21 + (hash % 4) * 0.018,
            z: pz,
            sx: 0.3,
            sy: 0.14,
            sz: 0.3,
            hex: hash % 2 === 0 ? 0xf5d636 : 0xe5be20,
          });
        } else if (field.kind === 'maize_tall') {
          const h = 0.72 + (hash % 6) * 0.055;
          stalkList.push({ x: px, y: h * 0.5, z: pz, sy: h, hex: 0x4d8724 });
          tuftList.push({
            x: px,
            y: h * 0.56,
            z: pz,
            sx: 0.28,
            sy: 0.26,
            sz: 0.28,
            hex: 0x65a31c,
            rot,
          });
          bloomList.push({
            x: px,
            y: h + 0.02,
            z: pz,
            sx: 0.09,
            sy: 0.12,
            sz: 0.09,
            hex: 0xeacb38,
          });
        }
      }
    }
  }

  if (paddySheenList.length > 0) {
    const sheenGeo = trackGeo(new THREE.PlaneGeometry(1, 1));
    sheenGeo.rotateX(-Math.PI / 2);
    const sheenMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x5c969c,
        roughness: 0.16,
        metalness: 0.26,
        transparent: true,
        opacity: 0.34,
      })
    );
    const sheenInst = new THREE.InstancedMesh(sheenGeo, sheenMat, paddySheenList.length);
    paddySheenList.forEach((ps, i) => {
      nbDummy.position.set(ps.x, 0.006, ps.z);
      nbDummy.rotation.set(0, 0, 0);
      nbDummy.scale.set(ps.sx, 1, ps.sz);
      nbDummy.updateMatrix();
      sheenInst.setMatrixAt(i, nbDummy.matrix);
    });
    sheenInst.instanceMatrix.needsUpdate = true;
    sheenInst.frustumCulled = false;
    sheenInst.computeBoundingSphere();
    fieldGroup.add(sheenInst);
  }

  if (tuftList.length > 0) {
    // Natural low-profile faceted foliage mound (not huge round balls!)
    const tuftGeo = trackGeo(new THREE.ConeGeometry(0.58, 0.9, 5));
    const tuftMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88 }));
    const tuftInst = new THREE.InstancedMesh(tuftGeo, tuftMat, tuftList.length);
    tuftList.forEach((t, i) => {
      nbDummy.position.set(t.x, t.y, t.z);
      nbDummy.scale.set(t.sx, t.sy, t.sz);
      nbDummy.rotation.set(0, t.rot, 0);
      nbDummy.updateMatrix();
      tuftInst.setMatrixAt(i, nbDummy.matrix);
      nbColor.setHex(t.hex);
      tuftInst.setColorAt(i, nbColor);
    });
    tuftInst.instanceMatrix.needsUpdate = true;
    if (tuftInst.instanceColor) tuftInst.instanceColor.needsUpdate = true;
    tuftInst.frustumCulled = false;
    tuftInst.computeBoundingSphere();
    fieldGroup.add(tuftInst);
  }

  if (stalkList.length > 0) {
    const nbStalkInst = new THREE.InstancedMesh(
      trackGeo(new THREE.CylinderGeometry(0.018, 0.028, 1, 5)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.84 })),
      stalkList.length
    );
    stalkList.forEach((s, i) => {
      nbDummy.position.set(s.x, s.y, s.z);
      nbDummy.scale.set(1, s.sy, 1);
      nbDummy.rotation.set(0, 0, 0);
      nbDummy.updateMatrix();
      nbStalkInst.setMatrixAt(i, nbDummy.matrix);
      nbColor.setHex(s.hex);
      nbStalkInst.setColorAt(i, nbColor);
    });
    nbStalkInst.instanceMatrix.needsUpdate = true;
    if (nbStalkInst.instanceColor) nbStalkInst.instanceColor.needsUpdate = true;
    nbStalkInst.frustumCulled = false;
    nbStalkInst.computeBoundingSphere();
    fieldGroup.add(nbStalkInst);
  }

  if (bloomList.length > 0) {
    const nbBloomInst = new THREE.InstancedMesh(
      trackGeo(new THREE.DodecahedronGeometry(0.55, 0)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65 })),
      bloomList.length
    );
    bloomList.forEach((bl, i) => {
      nbDummy.position.set(bl.x, bl.y, bl.z);
      nbDummy.scale.set(bl.sx, bl.sy, bl.sz);
      nbDummy.rotation.set(0, i * 0.5, 0);
      nbDummy.updateMatrix();
      nbBloomInst.setMatrixAt(i, nbDummy.matrix);
      nbColor.setHex(bl.hex);
      nbBloomInst.setColorAt(i, nbColor);
    });
    nbBloomInst.instanceMatrix.needsUpdate = true;
    if (nbBloomInst.instanceColor) nbBloomInst.instanceColor.needsUpdate = true;
    nbBloomInst.frustumCulled = false;
    nbBloomInst.computeBoundingSphere();
    fieldGroup.add(nbBloomInst);
  }

  // =========================================================================
  // LIVE 3D DYNAMIC PATH VISUALIZATION (Nominal Plan + Active Reroute + Trail)
  // =========================================================================
  const nominalLineGeo = trackGeo(new THREE.BufferGeometry());
  const nominalLine = new THREE.Line(
    nominalLineGeo,
    trackMat(
      new THREE.LineBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.38,
      })
    )
  );
  heroPlotGroup.add(nominalLine);

  const trailLineGeo = trackGeo(new THREE.BufferGeometry());
  const trailLine = new THREE.Line(
    trailLineGeo,
    trackMat(
      new THREE.LineBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.92,
      })
    )
  );
  heroPlotGroup.add(trailLine);

  // Bright amber dynamic detour path ribbon + glowing waypoint beacons!
  const detourLineGeo = trackGeo(new THREE.BufferGeometry());
  const detourLine = new THREE.Line(
    detourLineGeo,
    trackMat(
      new THREE.LineBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.98,
      })
    )
  );
  heroPlotGroup.add(detourLine);

  const MAX_DETOUR_MARKERS = 8;
  const detourMarkerGeo = trackGeo(new THREE.RingGeometry(0.022, 0.036, 16));
  detourMarkerGeo.rotateX(-Math.PI / 2);
  const detourMarkerMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    })
  );
  const detourMarkers: THREE.Mesh[] = [];
  for (let i = 0; i < MAX_DETOUR_MARKERS; i++) {
    const m = new THREE.Mesh(detourMarkerGeo, detourMarkerMat);
    m.visible = false;
    heroPlotGroup.add(m);
    detourMarkers.push(m);
  }

  const syncPathVisualization = (pathData: PathVisualizationData) => {
    const nomPts = pathData.nominalPath.map((p) => new THREE.Vector3(p.x, 0.036, p.z));
    nominalLineGeo.setFromPoints(
      nomPts.length >= 2 ? nomPts : [new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, -1, 0)]
    );

    const trPts = pathData.drivenTrail.map((p) => new THREE.Vector3(p.x, 0.04, p.z));
    trailLineGeo.setFromPoints(
      trPts.length >= 2 ? trPts : [new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, -1, 0)]
    );

    if (pathData.activeDetourPath.length >= 2) {
      const detPts = pathData.activeDetourPath.map((p) => new THREE.Vector3(p.x, 0.048, p.z));
      detourLineGeo.setFromPoints(detPts);
      detourLine.visible = true;
      for (let i = 0; i < MAX_DETOUR_MARKERS; i++) {
        const pt = pathData.activeDetourPath[i + 1];
        if (pt) {
          detourMarkers[i].position.set(pt.x, 0.042, pt.z);
          detourMarkers[i].visible = true;
        } else {
          detourMarkers[i].visible = false;
        }
      }
    } else {
      detourLine.visible = false;
      for (const m of detourMarkers) m.visible = false;
    }
  };

  // =========================================================================
  // AUTHENTIC RURAL BANGLADESH HORIZON LANDMARKS (MATCHING REFERENCE PHOTO)
  // (Village Pond, Tin-Roof Homesteads, Farmers, Transmission Pylons & Treeline)
  // =========================================================================
  // 1. Shimmering Distant Village Pond (পুকুর) in the far-right midground
  const pondWaterMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b7d8c,
      roughness: 0.12,
      metalness: 0.3,
    })
  );
  const pondWater = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(8.2, 4.4)), pondWaterMat);
  pondWater.rotation.x = -Math.PI / 2;
  pondWater.position.set(39.0, 0.008, -39.5);
  fieldGroup.add(pondWater);

  // 1.5 Radiant Multi-Colored Flower Gardens positioned in open pockets around the estate
  const flowerGardenGroup = new THREE.Group();
  flowerGardenGroup.name = 'RadiantFlowerGardens';
  const flowerSoilMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x5c4232, roughness: 0.94 })
  );
  const flowerCurbMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x8a7558, roughness: 0.88 })
  );
  const flowerBlossomGeo = trackGeo(new THREE.DodecahedronGeometry(0.08, 1));
  const flowerStemGeo = trackGeo(new THREE.CylinderGeometry(0.006, 0.008, 0.22, 5));

  FLOWER_GARDENS.forEach((garden, gIdx) => {
    const bedW = garden.halfW * 2;
    const bedD = garden.halfD * 2;
    const bed = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(bedW, 0.045, bedD)), flowerSoilMat);
    bed.position.set(garden.centerX, 0.022, garden.centerZ);
    bed.receiveShadow = true;

    const curbOuter = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(bedW + 0.16, 0.055, bedD + 0.16)),
      flowerCurbMat
    );
    curbOuter.position.set(garden.centerX, 0.014, garden.centerZ);
    curbOuter.receiveShadow = true;
    flowerGardenGroup.add(curbOuter, bed);

    const numFlowers = Math.round(bedW * 8);
    const flowerInst = new THREE.InstancedMesh(
      flowerBlossomGeo,
      trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 })),
      numFlowers
    );
    const stemInst = new THREE.InstancedMesh(
      flowerStemGeo,
      trackMat(new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.8 })),
      numFlowers
    );
    const fdum = new THREE.Object3D();
    const fcol = new THREE.Color();
    const palette = [0xf59e0b, 0xec4899, 0xeab308, 0xa855f7, 0xf43f5e, 0x38bdf8];
    const spanX = Math.max(1.2, bedW - 0.55);
    const spanZ = Math.max(0.8, bedD - 0.55);

    for (let f = 0; f < numFlowers; f++) {
      const fx = garden.centerX - spanX * 0.5 + (((f * 17 + gIdx * 7) % 100) / 100) * spanX;
      const fz = garden.centerZ - spanZ * 0.5 + (((f * 23 + gIdx * 11) % 7) / 6) * spanZ;
      const colHex = palette[(f + gIdx) % palette.length];

      fdum.position.set(fx, 0.145, fz);
      fdum.scale.set(1, 1, 1);
      fdum.updateMatrix();
      flowerInst.setMatrixAt(f, fdum.matrix);
      fcol.setHex(colHex);
      flowerInst.setColorAt(f, fcol);

      fdum.position.set(fx, 0.08, fz);
      fdum.scale.set(1, 1, 1);
      fdum.updateMatrix();
      stemInst.setMatrixAt(f, fdum.matrix);
    }
    flowerInst.instanceMatrix.needsUpdate = true;
    if (flowerInst.instanceColor) flowerInst.instanceColor.needsUpdate = true;
    flowerInst.frustumCulled = false;
    flowerInst.computeBoundingSphere();
    stemInst.instanceMatrix.needsUpdate = true;
    stemInst.frustumCulled = false;
    stemInst.computeBoundingSphere();
    flowerGardenGroup.add(flowerInst, stemInst);
  });
  fieldGroup.add(flowerGardenGroup);

  // 1.6 Dedicated Solar EV Bot Charging Station (12 Bays, Canopy, Solar Array & Pedestals)
  const chargingStationGroup = new THREE.Group();
  chargingStationGroup.name = 'BotChargingStation';
  chargingStationGroup.position.set(CHARGING_STATION_BOUNDS.centerX, 0, CHARGING_STATION_BOUNDS.centerZ);

  const chgPadMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x5c6773, roughness: 0.88, metalness: 0.06 })
  );
  const chgApronMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x737d87,
      roughness: 0.9,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const chgSteelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.38, metalness: 0.72 })
  );
  const chgYellowTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.45,
      metalness: 0.1,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  const chgCoilGlowMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0x34d399 })
  );
  const chgSolarMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x0f2544, roughness: 0.22, metalness: 0.65 })
  );

  // Main concrete pad under canopy + south & east overflow bay aprons
  const mainPad = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(CHARGING_STATION_BOUNDS.halfW * 2, 0.036, CHARGING_STATION_BOUNDS.halfD * 2)),
    chgPadMat
  );
  mainPad.position.set(0, 0.018, 0);
  mainPad.receiveShadow = true;
  chargingStationGroup.add(mainPad);

  const southApron = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(4.2, 0.022, 1.05)),
    chgApronMat
  );
  southApron.position.set(-0.15, 0.011, 1.98);
  southApron.receiveShadow = true;
  chargingStationGroup.add(southApron);

  const eastApron = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.08, 0.022, 3.25)),
    chgApronMat
  );
  eastApron.position.set(2.75, 0.011, 0.15);
  eastApron.receiveShadow = true;
  chargingStationGroup.add(eastApron);

  // Perimeter safety stripe around canopy pad
  const curbN = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(4.15, 0.08)), chgYellowTrimMat);
  curbN.rotation.x = -Math.PI / 2;
  curbN.position.set(0, 0.038, -CHARGING_STATION_BOUNDS.halfD + 0.05);
  const curbS = curbN.clone();
  curbS.position.set(0, 0.038, CHARGING_STATION_BOUNDS.halfD - 0.05);
  chargingStationGroup.add(curbN, curbS);

  // 12 Charging bay pads + glowing inductive coils (6 covered + 6 overflow apron slots)
  const bayFloorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.72,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const bayPadGeo = trackGeo(new THREE.PlaneGeometry(0.92, 0.7));
  bayPadGeo.rotateX(-Math.PI / 2);
  const coilGeo = trackGeo(new THREE.RingGeometry(0.13, 0.185, 20));
  coilGeo.rotateX(-Math.PI / 2);
  const pedestalGeo = trackGeo(new THREE.BoxGeometry(0.16, 0.86, 0.14));
  const ledStripGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.24, 0.03));

  const overflowPostGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.56, 0.11));
  const tetherCordGeo = trackGeo(new THREE.CylinderGeometry(0.013, 0.013, 1.0, 8));
  tetherCordGeo.rotateX(Math.PI / 2);
  const tetherMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x059669,
      emissiveIntensity: 0.75,
      roughness: 0.35,
    })
  );
  const plugOrbGeo = trackGeo(new THREE.SphereGeometry(0.032, 8, 8));
  const plugOrbMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x10b981,
      emissiveIntensity: 1.4,
      roughness: 0.25,
    })
  );

  const bayVisuals = new Map<
    number,
    {
      pedX: number;
      pedY: number;
      pedZ: number;
      cableMesh: THREE.Mesh;
      plugMesh: THREE.Mesh;
      coilMesh: THREE.Mesh;
    }
  >();

  for (const slot of CHARGING_STATION_BOUNDS.dockSlots) {
    const lx = slot.dockX - CHARGING_STATION_BOUNDS.centerX;
    const lz = slot.dockZ - CHARGING_STATION_BOUNDS.centerZ;
    const padY = slot.covered ? 0.038 : 0.024;

    const bayFloor = new THREE.Mesh(bayPadGeo, bayFloorMat);
    bayFloor.position.set(lx, padY, lz);
    chargingStationGroup.add(bayFloor);

    const coilMatClone = trackMat(chgCoilGlowMat.clone());
    const coil = new THREE.Mesh(coilGeo, coilMatClone);
    coil.position.set(lx, padY + 0.002, lz);
    chargingStationGroup.add(coil);

    let pedX = lx;
    let pedY = 0.52;
    let pedZ = lz;

    if (slot.covered) {
      pedZ = lz < 0 ? -1.16 : 1.16;
      pedY = 0.58;
      const ped = new THREE.Mesh(pedestalGeo, chgSteelMat);
      ped.position.set(lx, 0.43, pedZ);
      ped.castShadow = true;
      const led = new THREE.Mesh(ledStripGeo, coilMatClone);
      led.position.set(lx, 0.68, pedZ + (lz < 0 ? 0.07 : -0.07));
      chargingStationGroup.add(ped, led);
    } else {
      pedX = slot.bayId >= 10 ? lx + 0.54 : lx;
      pedZ = slot.bayId >= 10 ? lz : lz + 0.46;
      pedY = 0.36;
      const bollard = new THREE.Mesh(overflowPostGeo, chgSteelMat);
      bollard.position.set(pedX, 0.28, pedZ);
      bollard.castShadow = true;
      chargingStationGroup.add(bollard);
    }

    const cableMesh = new THREE.Mesh(tetherCordGeo, tetherMat);
    cableMesh.visible = false;
    const plugMesh = new THREE.Mesh(plugOrbGeo, plugOrbMat);
    plugMesh.visible = false;
    chargingStationGroup.add(cableMesh, plugMesh);
    bayVisuals.set(slot.bayId, {
      pedX,
      pedY,
      pedZ,
      cableMesh,
      plugMesh,
      coilMesh: coil,
    });
  }

  // Power Inverter & Battery Bank Cabinet on East edge of canopy pad
  const cabinet = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.26, 1.24, 0.78)), chgSteelMat);
  cabinet.position.set(1.94, 0.62, 0);
  cabinet.castShadow = true;
  const cabinetMeter = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.03, 0.36, 0.16)), chgCoilGlowMat);
  cabinetMeter.position.set(1.8, 0.86, 0);
  chargingStationGroup.add(cabinet, cabinetMeter);

  // 4 Steel Canopy Pillars supporting angled Solar Roof Deck
  const pillarGeo = trackGeo(
    new THREE.CylinderGeometry(0.055, 0.068, CHARGING_STATION_BOUNDS.canopyHeight, 10)
  );
  for (const [px, pz] of CHARGING_STATION_BOUNDS.pillarOffsets) {
    const post = new THREE.Mesh(pillarGeo, chgSteelMat);
    post.position.set(px, CHARGING_STATION_BOUNDS.canopyHeight * 0.5, pz);
    post.castShadow = true;
    chargingStationGroup.add(post);
  }

  const roofFrame = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(4.32, 0.11, 2.82)),
    chgSteelMat
  );
  roofFrame.position.set(0, CHARGING_STATION_BOUNDS.canopyHeight + 0.055, 0);
  roofFrame.castShadow = true;
  chargingStationGroup.add(roofFrame);

  const solarPanelGeo = trackGeo(new THREE.BoxGeometry(1.22, 0.035, 1.12));
  for (const sx of [-1.35, 0, 1.35]) {
    for (const sz of [-0.62, 0.62]) {
      const panel = new THREE.Mesh(solarPanelGeo, chgSolarMat);
      panel.position.set(sx, CHARGING_STATION_BOUNDS.canopyHeight + 0.19, sz);
      panel.rotation.x = 0.16;
      chargingStationGroup.add(panel);
    }
  }

  // Crisp Station Fascia Sign Texture
  const makeStationSignTex = (text: string) => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 112;
    const cctx = canvas.getContext('2d')!;
    cctx.fillStyle = '#0c1f17';
    cctx.fillRect(0, 0, 512, 112);
    cctx.strokeStyle = '#34d399';
    cctx.lineWidth = 6;
    cctx.strokeRect(5, 5, 502, 102);
    cctx.fillStyle = '#34d399';
    cctx.font = 'bold 28px sans-serif';
    cctx.textAlign = 'center';
    cctx.textBaseline = 'middle';
    cctx.fillText(text, 256, 56);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return trackTex(tex);
  };
  const chgSignTex = makeStationSignTex('SOLAR BOT CHARGING STATION');
  const chgSignMat = trackMat(new THREE.MeshBasicMaterial({ map: chgSignTex }));
  const westSign = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(2.2, 0.34)), chgSignMat);
  westSign.position.set(-2.18, CHARGING_STATION_BOUNDS.canopyHeight + 0.06, 0);
  westSign.rotation.y = -Math.PI / 2;
  const southSign = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(2.2, 0.34)), chgSignMat);
  southSign.position.set(0, CHARGING_STATION_BOUNDS.canopyHeight + 0.06, 1.43);
  chargingStationGroup.add(westSign, southSign);

  fieldGroup.add(chargingStationGroup);

  // 2. Two Distant Rural Farmers working out in neighboring fields (composite 3D figures)
  const buildFarmer = (fx: number, fz: number, yaw: number, shirtHex: number) => {
    const fg = new THREE.Group();
    fg.position.set(fx, 0, fz);
    fg.rotation.y = yaw;
    const legMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2f3b52, roughness: 0.9 }));
    const shirtMat = trackMat(new THREE.MeshStandardMaterial({ color: shirtHex, roughness: 0.85 }));
    const skinMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x7c4e32, roughness: 0.8 }));

    const lungi = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.18, 0.72, 7)), legMat);
    lungi.position.y = 0.36;
    fg.add(lungi);

    const torso = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.46, 0.18)), shirtMat);
    torso.position.set(0, 0.88, 0.08);
    torso.rotation.x = 0.42; // leaning forward tending crops
    fg.add(torso);

    const head = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.11, 8, 8)), skinMat);
    head.position.set(0, 1.18, 0.2);
    fg.add(head);

    return fg;
  };
  fieldGroup.add(buildFarmer(38.0, -26.5, -0.7, 0x3f2e26));
  fieldGroup.add(buildFarmer(-39.0, -26.0, 0.9, 0x3b6e8c));

  // 3. Rural Bangladeshi Village Tin-Roof Homestead Cluster nestled in far-left horizon trees
  const tinRoofMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xa7bac9, roughness: 0.38, metalness: 0.62 })
  );
  const hutWallMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xb09f87, roughness: 0.9, metalness: 0.02 })
  );
  const hutCoords: [number, number, number][] = [
    [-51, -40, 0.2],
    [-45, -43, -0.15],
    [-55, -34, 0.4],
  ];
  hutCoords.forEach(([hx, hz, rot]) => {
    const hut = new THREE.Group();
    hut.position.set(hx, 0, hz);
    hut.rotation.y = rot;
    const body = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.2, 2.2, 2.8)), hutWallMat);
    body.position.y = 1.1;
    const roof = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(3.2, 1.35, 4)), tinRoofMat);
    roof.position.y = 2.85;
    roof.rotation.y = Math.PI / 4;
    hut.add(body, roof);
    fieldGroup.add(hut);
  });

  // 4. Iconic Distant High-Voltage Steel Lattice Electricity Transmission Towers (বিদ্যুতের টাওয়ার)
  const pylonMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x8a9aa8, roughness: 0.55, metalness: 0.6 })
  );
  const buildTransmissionPylon = (px: number, pz: number, sc = 1) => {
    const pg = new THREE.Group();
    pg.position.set(px, 0, pz);
    pg.scale.setScalar(sc);
    const legGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.14, 17, 4));
    const offsets: [number, number, number, number][] = [
      [-1.1, -1.1, 0.055, -0.055],
      [1.1, -1.1, 0.055, 0.055],
      [-1.1, 1.1, -0.055, -0.055],
      [1.1, 1.1, -0.055, 0.055],
    ];
    offsets.forEach(([ox, oz, rx, rz]) => {
      const leg = new THREE.Mesh(legGeo, pylonMat);
      leg.position.set(ox, 8.4, oz);
      leg.rotation.set(rx, 0, rz);
      pg.add(leg);
    });
    // Cross-arms
    const armHeights = [10.5, 13.4, 15.8];
    const armWidths = [5.4, 4.6, 3.2];
    armHeights.forEach((ay, idx) => {
      const arm = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(armWidths[idx], 0.18, 0.18)),
        pylonMat
      );
      arm.position.y = ay;
      pg.add(arm);
    });
    const spire = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.03, 0.14, 2.6, 4)), pylonMat);
    spire.position.y = 17.6;
    pg.add(spire);
    return pg;
  };
  fieldGroup.add(buildTransmissionPylon(46, -54, 1.0));
  fieldGroup.add(buildTransmissionPylon(60, -42, 0.92));
  fieldGroup.add(buildTransmissionPylon(28, -64, 0.88));

  // 5. Distant Village Mango, Rain-Tree & Banyan Horizon Groves (InstancedMesh, 56m–78m perimeter)
  const treeCount = 128;
  const trunkInst = new THREE.InstancedMesh(
    trackGeo(new THREE.CylinderGeometry(0.18, 0.3, 2.5, 7)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x573b27, roughness: 0.92 })),
    treeCount
  );
  const crownInst = new THREE.InstancedMesh(
    trackGeo(new THREE.DodecahedronGeometry(1.9, 1)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88 })),
    treeCount
  );
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  for (let i = 0; i < treeCount; i++) {
    const ang = (i / treeCount) * Math.PI * 2 + (i % 3) * 0.04;
    const rad = 56 + (i % 6) * 4.5;
    const tx = Math.cos(ang) * rad;
    const tz = Math.sin(ang) * rad;
    const sc = 1.2 + ((i * 37) % 100) / 105;

    dummy.position.set(tx, 1.2 * sc, tz);
    dummy.scale.set(sc, sc, sc);
    dummy.rotation.y = ang;
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(tx, 3.0 * sc, tz);
    dummy.scale.set(sc * 1.48, sc * 1.02, sc * 1.48);
    dummy.updateMatrix();
    crownInst.setMatrixAt(i, dummy.matrix);

    tint.setHSL(0.27 + ((i * 19) % 10) * 0.008, 0.42, 0.21 + ((i * 13) % 10) * 0.011);
    crownInst.setColorAt(i, tint);
  }
  trunkInst.instanceMatrix.needsUpdate = true;
  trunkInst.frustumCulled = false;
  trunkInst.computeBoundingSphere();
  crownInst.instanceMatrix.needsUpdate = true;
  if (crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;
  crownInst.frustumCulled = false;
  crownInst.computeBoundingSphere();
  fieldGroup.add(trunkInst, crownInst);

  // =========================================================================
  // DYNAMIC ENTITIES: CROPS, WEEDS, MULTI-HAZARD OBSTACLES & PARTICLES
  // =========================================================================
  const dynamicCropsGroup = new THREE.Group();
  const dynamicWeedsGroup = new THREE.Group();
  const dynamicObstaclesGroup = new THREE.Group();
  heroPlotGroup.add(dynamicCropsGroup, dynamicWeedsGroup, dynamicObstaclesGroup);

  const cropMeshes = new Map<number, THREE.Group>();
  const weedMeshes = new Map<number, { alive: THREE.Group; treated: THREE.Mesh }>();
  const obstacleMeshes = new Map<number, THREE.Group>();
  let currentFieldType: CropFieldId = 'tomato';

  // Shared crop & weed geometries/materials across all 8 crop species
  const stemGeo = trackGeo(new THREE.CylinderGeometry(0.006, 0.009, 0.075, 6));
  const tallStemGeo = trackGeo(new THREE.CylinderGeometry(0.0055, 0.0085, 0.125, 6));
  const leafClusterGeo = trackGeo(new THREE.DodecahedronGeometry(0.028, 0));
  const broadLeafGeo = trackGeo(new THREE.BoxGeometry(0.044, 0.004, 0.016));
  const tomatoGeo = trackGeo(new THREE.SphereGeometry(0.009, 8, 8));
  const chiliPodGeo = trackGeo(new THREE.ConeGeometry(0.0055, 0.026, 6));
  const flowerBloomGeo = trackGeo(new THREE.DodecahedronGeometry(0.014, 0));
  const eggplantGeo = trackGeo(new THREE.CapsuleGeometry(0.009, 0.018, 5, 8));
  const cabbageHeadGeo = trackGeo(new THREE.SphereGeometry(0.024, 10, 8));
  const berryGeo = trackGeo(new THREE.ConeGeometry(0.0075, 0.013, 6));
  const tasselGeo = trackGeo(new THREE.ConeGeometry(0.009, 0.028, 6));

  const matStem = trackMat(new THREE.MeshStandardMaterial({ color: 0x2f6b29, roughness: 0.82 }));
  const matCropLeaf = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e6b30, roughness: 0.76 }));
  const matCropLeafLight = trackMat(new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.74 }));
  const matCropLeafBlue = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b8b5b, roughness: 0.78 }));
  const matCropDamaged = trackMat(new THREE.MeshStandardMaterial({ color: 0x7c5d32, roughness: 0.9 }));
  const matTomatoRed = trackMat(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.32 }));
  const matChiliRed = trackMat(new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.28 }));
  const matChiliGreen = trackMat(new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.34 }));
  const matMarigoldOrange = trackMat(new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.58 }));
  const matMarigoldGold = trackMat(new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.55 }));
  const matEggplantPurple = trackMat(new THREE.MeshStandardMaterial({ color: 0x581c87, roughness: 0.22, metalness: 0.05 }));
  const matCabbageCore = trackMat(new THREE.MeshStandardMaterial({ color: 0x86efac, roughness: 0.68 }));
  const matCornTassel = trackMat(new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.72 }));
  const matBerryRed = trackMat(new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.32 }));
  const matBlossomWhite = trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 }));
  const matLettuceHeart = trackMat(new THREE.MeshStandardMaterial({ color: 0xbef264, roughness: 0.7 }));

  const weedLeafGeo = trackGeo(new THREE.ConeGeometry(0.017, 0.036, 5));
  const grassBladeGeo = trackGeo(new THREE.ConeGeometry(0.006, 0.048, 4));
  const dandelionHeadGeo = trackGeo(new THREE.SphereGeometry(0.0085, 7, 7));
  const matWeedGreen = trackMat(new THREE.MeshStandardMaterial({ color: 0x84cc16, roughness: 0.72 }));
  const matWeedDark = trackMat(new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.78 }));
  const matDandelionYellow = trackMat(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.6 }));
  const matPurslaneStem = trackMat(new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.75 }));
  const treatedSpotGeo = trackGeo(new THREE.CircleGeometry(0.034, 12));
  treatedSpotGeo.rotateX(-Math.PI / 2);
  const matTreatedSpot = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x291c12,
      roughness: 0.96,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );

  // Shared hazard obstacle geometries/materials (crates, field rocks, wet mud patches)
  const crateMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.plywood, color: 0xc2935b, roughness: 0.8 })
  );
  const hazardMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45, metalness: 0.1 })
  );
  const crateCoreGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.16, 0.18));
  const crateBandGeo = trackGeo(new THREE.BoxGeometry(0.186, 0.024, 0.186));
  const rockMainGeo = trackGeo(new THREE.DodecahedronGeometry(0.092, 1));
  const rockSubGeo = trackGeo(new THREE.DodecahedronGeometry(0.056, 0));
  const rockMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.91, metalness: 0.04 })
  );
  const rockMossMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x4d7c0f, roughness: 0.88 })
  );
  const safetyRingGeo = trackGeo(new THREE.RingGeometry(0.17, 0.195, 24));
  safetyRingGeo.rotateX(-Math.PI / 2);
  const safetyRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const mudGeo = trackGeo(new THREE.CircleGeometry(0.21, 20));
  mudGeo.rotateX(-Math.PI / 2);
  const mudMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2c1e14,
      roughness: 0.14,
      metalness: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  const mudRimGeo = trackGeo(new THREE.RingGeometry(0.19, 0.23, 20));
  mudRimGeo.rotateX(-Math.PI / 2);
  const mudRimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b2a1d,
      roughness: 0.45,
      transparent: true,
      opacity: 0.72,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );

  const buildObstacleMesh = (obs: FieldObstacle3D): THREE.Group => {
    const og = new THREE.Group();
    if (obs.kind === 'mud') {
      const puddle = new THREE.Mesh(mudGeo, mudMat);
      puddle.position.y = 0.012;
      puddle.scale.set(1.22, 1, 0.88);
      puddle.receiveShadow = true;
      og.add(puddle);

      const rim = new THREE.Mesh(mudRimGeo, mudRimMat);
      rim.position.y = 0.011;
      rim.scale.set(1.22, 1, 0.88);
      og.add(rim);
    } else if (obs.kind === 'rock') {
      // Composite multi-stone field boulder
      const mainStone = new THREE.Mesh(rockMainGeo, rockMat);
      mainStone.position.set(0, 0.056, 0);
      mainStone.scale.set(1.15, 0.72, 0.96);
      mainStone.rotation.set(0.3, obs.id * 0.9, 0.15);
      mainStone.castShadow = true;
      mainStone.receiveShadow = true;
      og.add(mainStone);

      const subStone = new THREE.Mesh(rockSubGeo, rockMat);
      subStone.position.set(0.062, 0.036, 0.034);
      subStone.scale.set(1.0, 0.68, 0.9);
      subStone.castShadow = true;
      og.add(subStone);

      const moss = new THREE.Mesh(rockSubGeo, rockMossMat);
      moss.position.set(-0.035, 0.09, -0.018);
      moss.scale.set(0.55, 0.24, 0.5);
      og.add(moss);

      const ring = new THREE.Mesh(safetyRingGeo, safetyRingMat);
      ring.position.y = 0.036;
      og.add(ring);
    } else {
      // Wooden slatted harvest crate
      const crateCore = new THREE.Mesh(crateCoreGeo, crateMat);
      crateCore.position.y = 0.08;
      crateCore.castShadow = true;
      crateCore.receiveShadow = true;
      og.add(crateCore);

      const band = new THREE.Mesh(crateBandGeo, hazardMat);
      band.position.y = 0.125;
      og.add(band);

      const ring = new THREE.Mesh(safetyRingGeo, safetyRingMat);
      ring.position.y = 0.036;
      og.add(ring);
    }
    og.position.set(obs.x, 0, obs.z);
    return og;
  };

  // Pooled Instanced Particle System across entire estate (flames sparks, laser vapor, clippings, pest capture bursts)
  const MAX_PARTICLES = 192;
  const particleSlots: ParticleSlot[] = Array.from({ length: MAX_PARTICLES }, () => ({
    active: false,
    age: 0,
    life: 0.5,
    pos: new THREE.Vector3(),
    vel: new THREE.Vector3(),
    scale: 1,
  }));
  let particleCursor = 0;

  const particleInst = new THREE.InstancedMesh(
    trackGeo(new THREE.OctahedronGeometry(0.014, 0)),
    trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff })),
    MAX_PARTICLES
  );
  particleInst.frustumCulled = false;
  const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < MAX_PARTICLES; i++) {
    particleInst.setMatrixAt(i, zeroMat);
  }
  particleInst.instanceMatrix.needsUpdate = true;
  fieldGroup.add(particleInst);

  const pDummy = new THREE.Object3D();
  const pColor = new THREE.Color();

  const spawnWorldParticles = (
    wx: number,
    wz: number,
    kind: TreatmentToolType | 'pest' | 'theft' | 'damage',
    count = 10
  ) => {
    for (let i = 0; i < count; i++) {
      const slot = particleSlots[particleCursor];
      const colorSlot = particleCursor;
      particleCursor = (particleCursor + 1) % MAX_PARTICLES;
      slot.active = true;
      slot.age = 0;
      slot.life = 0.28 + Math.random() * 0.36;
      slot.pos.set(wx + (Math.random() - 0.5) * 0.05, 0.04, wz + (Math.random() - 0.5) * 0.05);
      const ang = Math.random() * Math.PI * 2;
      const spd = 0.3 + Math.random() * 0.65;
      slot.vel.set(Math.cos(ang) * spd, 0.5 + Math.random() * 0.72, Math.sin(ang) * spd);
      slot.scale = 0.8 + Math.random() * 0.95;

      if (kind === 'flame') {
        pColor.setHex(Math.random() > 0.35 ? 0xf97316 : 0xfef08a);
      } else if (kind === 'laser') {
        pColor.setHex(Math.random() > 0.4 ? 0x38bdf8 : 0xe0f2fe);
      } else if (kind === 'pest') {
        pColor.setHex(Math.random() > 0.4 ? 0x10b981 : 0x38bdf8);
      } else if (kind === 'theft') {
        pColor.setHex(Math.random() > 0.4 ? 0xf59e0b : 0xef4444);
      } else if (kind === 'damage') {
        pColor.setHex(Math.random() > 0.4 ? 0xdc2626 : 0x78350f);
      } else {
        pColor.setHex(Math.random() > 0.45 ? 0x78502d : 0x84cc16);
      }
      particleInst.setColorAt(colorSlot, pColor);
    }
    if (particleInst.instanceColor) particleInst.instanceColor.needsUpdate = true;
  };

  const spawnTreatmentParticles = (
    hx: number,
    hz: number,
    tool: TreatmentToolType,
    count = 10
  ) => {
    spawnWorldParticles(HERO_FIELD_OFFSET.x + hx, HERO_FIELD_OFFSET.z + hz, tool, count);
  };

  const findNearestEstateWeed = (
    wx: number,
    wz: number,
    maxRadius = 0.88
  ): EstateWeedTarget | null => {
    let best: EstateWeedSlot | null = null;
    let bestDistSq = maxRadius * maxRadius;
    for (let i = 0; i < estateWeeds.length; i++) {
      const w = estateWeeds[i];
      if (!w.alive) continue;
      const dx = w.wx - wx;
      const dz = w.wz - wz;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = w;
      }
    }
    if (!best) return null;
    return {
      id: best.id,
      fieldId: best.fieldId,
      wx: best.wx,
      wz: best.wz,
      dist: Math.sqrt(bestDistSq),
    };
  };

  const treatEstateWeed = (
    weedId: number,
    tool: TreatmentToolType,
    amount = 0.9
  ): { eliminated: boolean; wx: number; wz: number } | null => {
    const slot = estateWeeds[weedId];
    if (!slot || !slot.alive) return null;
    slot.progress = Math.min(1, slot.progress + amount);
    let eliminated = false;
    if (slot.progress >= 1) {
      slot.alive = false;
      slot.regrowTimer = 36 + (slot.id % 12);
      eliminated = true;
      spawnWorldParticles(slot.wx, slot.wz, tool, 14);
    } else if (Math.random() < 0.65) {
      spawnWorldParticles(slot.wx, slot.wz, tool, 5);
    }
    updateEstateWeedInstance(slot);
    estateWeedLiveInst.instanceMatrix.needsUpdate = true;
    estateWeedCutInst.instanceMatrix.needsUpdate = true;
    return { eliminated, wx: slot.wx, wz: slot.wz };
  };

  const _tetherFrom = new THREE.Vector3();
  const _tetherTo = new THREE.Vector3();
  const syncChargingTethers = (docked: ChargingDockVisualState[], elapsed: number) => {
    const dockedByBay = new Map<number, ChargingDockVisualState>();
    for (const d of docked) {
      dockedByBay.set(d.bayId, d);
    }
    for (const [bayId, bv] of bayVisuals.entries()) {
      const active = dockedByBay.get(bayId);
      const coilMat = bv.coilMesh.material as THREE.MeshStandardMaterial;
      if (active) {
        const lx = active.botX - CHARGING_STATION_BOUNDS.centerX;
        const lz = active.botZ - CHARGING_STATION_BOUNDS.centerZ;
        _tetherFrom.set(bv.pedX, bv.pedY, bv.pedZ);
        _tetherTo.set(lx, 0.16, lz);
        const dist = _tetherFrom.distanceTo(_tetherTo);
        bv.cableMesh.position.lerpVectors(_tetherFrom, _tetherTo, 0.5);
        bv.cableMesh.lookAt(_tetherTo);
        bv.cableMesh.scale.set(1, 1, Math.max(0.05, dist));
        bv.cableMesh.visible = true;
        bv.plugMesh.position.copy(_tetherTo);
        bv.plugMesh.scale.setScalar(0.9 + Math.sin(elapsed * 6 + bayId) * 0.25);
        bv.plugMesh.visible = true;
        coilMat.emissiveIntensity = 1.1 + Math.sin(elapsed * 5 + bayId) * 0.45;
      } else {
        bv.cableMesh.visible = false;
        bv.plugMesh.visible = false;
        coilMat.emissiveIntensity = 0.45;
      }
    }
  };

  const updateParticles = (dt: number) => {
    let regrewAny = false;
    for (let i = 0; i < estateWeeds.length; i++) {
      const w = estateWeeds[i];
      if (!w.alive) {
        w.regrowTimer -= dt;
        if (w.regrowTimer <= 0) {
          w.alive = true;
          w.progress = 0;
          updateEstateWeedInstance(w);
          regrewAny = true;
        }
      }
    }
    if (regrewAny) {
      estateWeedLiveInst.instanceMatrix.needsUpdate = true;
      estateWeedCutInst.instanceMatrix.needsUpdate = true;
    }

    let anyChanged = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const slot = particleSlots[i];
      if (!slot.active) continue;
      anyChanged = true;
      slot.age += dt;
      if (slot.age >= slot.life) {
        slot.active = false;
        particleInst.setMatrixAt(i, zeroMat);
        continue;
      }
      slot.vel.y -= 2.4 * dt;
      slot.pos.addScaledVector(slot.vel, dt);
      if (slot.pos.y < 0.01) slot.pos.y = 0.01;
      const remain = 1 - slot.age / slot.life;
      pDummy.position.copy(slot.pos);
      pDummy.scale.setScalar(slot.scale * remain);
      pDummy.rotation.set(slot.age * 8, slot.age * 6, 0);
      pDummy.updateMatrix();
      particleInst.setMatrixAt(i, pDummy.matrix);
    }
    if (anyChanged) {
      particleInst.instanceMatrix.needsUpdate = true;
    }
  };

  // =========================================================================
  // DYNAMIC 3D WEATHER EFFECTS (RAIN STREAKS, SPLASH RIPPLES, WIND GUSTS, SWAY)
  // =========================================================================
  const MAX_RAIN_DROPS = 900;
  const RAIN_SPAN_M = 14.0;
  const RAIN_HEIGHT_M = 6.2;
  const rainPositions = new Float32Array(MAX_RAIN_DROPS * 6);
  const rainLocalX = new Float32Array(MAX_RAIN_DROPS);
  const rainLocalY = new Float32Array(MAX_RAIN_DROPS);
  const rainLocalZ = new Float32Array(MAX_RAIN_DROPS);
  const rainSpeedScale = new Float32Array(MAX_RAIN_DROPS);
  for (let i = 0; i < MAX_RAIN_DROPS; i++) {
    rainLocalX[i] = (Math.random() - 0.5) * RAIN_SPAN_M;
    rainLocalY[i] = Math.random() * RAIN_HEIGHT_M;
    rainLocalZ[i] = (Math.random() - 0.5) * RAIN_SPAN_M;
    rainSpeedScale[i] = 0.82 + Math.random() * 0.42;
  }
  const rainGeo = trackGeo(new THREE.BufferGeometry());
  const rainPosAttr = new THREE.BufferAttribute(rainPositions, 3);
  rainPosAttr.setUsage(THREE.DynamicDrawUsage);
  rainGeo.setAttribute('position', rainPosAttr);
  rainGeo.setDrawRange(0, 0);
  const rainMat = trackMat(
    new THREE.LineBasicMaterial({
      color: 0xd0ecff,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    })
  );
  const rainSegments = new THREE.LineSegments(rainGeo, rainMat);
  rainSegments.frustumCulled = false;
  rainSegments.visible = false;
  fieldGroup.add(rainSegments);

  const MAX_RAIN_SPLASHES = 96;
  const splashGeo = trackGeo(new THREE.RingGeometry(0.014, 0.028, 10));
  splashGeo.rotateX(-Math.PI / 2);
  const splashMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const splashInst = new THREE.InstancedMesh(splashGeo, splashMat, MAX_RAIN_SPLASHES);
  splashInst.frustumCulled = false;
  splashInst.visible = false;
  const splashLocalX = new Float32Array(MAX_RAIN_SPLASHES);
  const splashLocalZ = new Float32Array(MAX_RAIN_SPLASHES);
  const splashPhase = new Float32Array(MAX_RAIN_SPLASHES);
  const splashSpan = 7.5;
  for (let i = 0; i < MAX_RAIN_SPLASHES; i++) {
    splashLocalX[i] = (Math.random() - 0.5) * splashSpan;
    splashLocalZ[i] = (Math.random() - 0.5) * splashSpan;
    splashPhase[i] = Math.random();
    splashInst.setMatrixAt(i, zeroMat);
  }
  splashInst.instanceMatrix.needsUpdate = true;
  fieldGroup.add(splashInst);

  const MAX_WIND_STREAKS = 150;
  const WIND_SPAN_M = 14.0;
  const windPositions = new Float32Array(MAX_WIND_STREAKS * 6);
  const windLocalX = new Float32Array(MAX_WIND_STREAKS);
  const windLocalY = new Float32Array(MAX_WIND_STREAKS);
  const windLocalZ = new Float32Array(MAX_WIND_STREAKS);
  const windSpeedRand = new Float32Array(MAX_WIND_STREAKS);
  for (let i = 0; i < MAX_WIND_STREAKS; i++) {
    windLocalX[i] = (Math.random() - 0.5) * WIND_SPAN_M;
    windLocalY[i] = 0.08 + Math.random() * 1.85;
    windLocalZ[i] = (Math.random() - 0.5) * WIND_SPAN_M;
    windSpeedRand[i] = 0.72 + Math.random() * 0.58;
  }
  const windGeo = trackGeo(new THREE.BufferGeometry());
  const windPosAttr = new THREE.BufferAttribute(windPositions, 3);
  windPosAttr.setUsage(THREE.DynamicDrawUsage);
  windGeo.setAttribute('position', windPosAttr);
  windGeo.setDrawRange(0, 0);
  const windMat = trackMat(
    new THREE.LineBasicMaterial({
      color: 0xe2f1f8,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    })
  );
  const windSegments = new THREE.LineSegments(windGeo, windMat);
  windSegments.frustumCulled = false;
  windSegments.visible = false;
  fieldGroup.add(windSegments);

  // Airborne sandstorm / blizzard particulate grit cloud (instanced low-poly motes)
  const MAX_DUST_MOTES = 220;
  const DUST_SPAN_M = 11.5;
  const dustGeo = trackGeo(new THREE.OctahedronGeometry(0.022, 0));
  const dustMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xe6b472,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    })
  );
  const dustInst = new THREE.InstancedMesh(dustGeo, dustMat, MAX_DUST_MOTES);
  dustInst.frustumCulled = false;
  dustInst.visible = false;
  const dustLocalX = new Float32Array(MAX_DUST_MOTES);
  const dustLocalY = new Float32Array(MAX_DUST_MOTES);
  const dustLocalZ = new Float32Array(MAX_DUST_MOTES);
  const dustSpeed = new Float32Array(MAX_DUST_MOTES);
  for (let i = 0; i < MAX_DUST_MOTES; i++) {
    dustLocalX[i] = (Math.random() - 0.5) * DUST_SPAN_M;
    dustLocalY[i] = 0.05 + Math.random() * 1.95;
    dustLocalZ[i] = (Math.random() - 0.5) * DUST_SPAN_M;
    dustSpeed[i] = 0.7 + Math.random() * 0.7;
    dustInst.setMatrixAt(i, zeroMat);
  }
  dustInst.instanceMatrix.needsUpdate = true;
  fieldGroup.add(dustInst);

  // Standing flash-flood water sheet across active crop plot furrows
  const floodSheenGeo = trackGeo(new THREE.PlaneGeometry(8.6, 6.2));
  floodSheenGeo.rotateX(-Math.PI / 2);
  const floodSheenMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b6370,
      roughness: 0.1,
      metalness: 0.38,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    })
  );
  const floodSheenMesh = new THREE.Mesh(floodSheenGeo, floodSheenMat);
  floodSheenMesh.position.set(0, 0.0085, 0);
  floodSheenMesh.visible = false;
  floodSheenMesh.renderOrder = 2;
  heroPlotGroup.add(floodSheenMesh);

  const weatherDummy = new THREE.Object3D();
  const halfRainSpan = RAIN_SPAN_M * 0.5;
  const halfWindSpan = WIND_SPAN_M * 0.5;
  const halfDustSpan = DUST_SPAN_M * 0.5;
  let lastAppliedEffectiveWetness = -1;

  const updateWeatherEffects = (
    dt: number,
    elapsed: number,
    weatherCfg: WeatherOverlayConfig,
    focusX: number,
    focusZ: number,
    baseSoilMoisturePct = 32,
    soilCompactionPct = 45
  ) => {
    const active = weatherCfg.enabled;
    const rainNorm = active ? THREE.MathUtils.clamp(weatherCfg.rainIntensityPct / 100, 0, 1) : 0;
    const windNorm = active ? THREE.MathUtils.clamp(weatherCfg.windSpeedKmh / 45, 0, 1) : 0;
    const dustNorm = active ? THREE.MathUtils.clamp((weatherCfg.dustStormPct ?? 0) / 100, 0, 1) : 0;
    const disasterId = active ? weatherCfg.disasterId ?? 'none' : 'none';

    // Compass 0=N (-Z), 90=E (+X), 180=S (+Z), 270=W (-X)
    const windFlowRad = (weatherCfg.windDirectionDeg * Math.PI) / 180;
    const windDirX = Math.sin(windFlowRad);
    const windDirZ = -Math.cos(windFlowRad);
    const windMps = active ? (weatherCfg.windSpeedKmh / 3.6) * 0.48 : 0;

    // 1. Dynamic 3D Rain Streaks deflected by wind vector
    if (rainNorm > 0.015) {
      rainSegments.visible = true;
      const dropCount = Math.max(24, Math.min(MAX_RAIN_DROPS, Math.round(rainNorm * MAX_RAIN_DROPS)));
      const fallSpeed = 7.4 + rainNorm * 6.8;
      const vx = windDirX * windMps * 1.15;
      const vz = windDirZ * windMps * 1.15;
      const streakDt = 0.026 + rainNorm * 0.016;
      const dxStreak = vx * streakDt;
      const dyStreak = fallSpeed * streakDt;
      const dzStreak = vz * streakDt;

      for (let i = 0; i < dropCount; i++) {
        const s = rainSpeedScale[i];
        let lx = rainLocalX[i] + vx * s * dt;
        let ly = rainLocalY[i] - fallSpeed * s * dt;
        let lz = rainLocalZ[i] + vz * s * dt;

        if (ly < 0.01) {
          ly += RAIN_HEIGHT_M;
          lx = (Math.random() - 0.5) * RAIN_SPAN_M;
          lz = (Math.random() - 0.5) * RAIN_SPAN_M;
        }
        if (lx > halfRainSpan) lx -= RAIN_SPAN_M;
        else if (lx < -halfRainSpan) lx += RAIN_SPAN_M;
        if (lz > halfRainSpan) lz -= RAIN_SPAN_M;
        else if (lz < -halfRainSpan) lz += RAIN_SPAN_M;

        rainLocalX[i] = lx;
        rainLocalY[i] = ly;
        rainLocalZ[i] = lz;

        const wx = focusX + lx;
        const wz = focusZ + lz;
        const base = i * 6;
        rainPositions[base] = wx;
        rainPositions[base + 1] = ly;
        rainPositions[base + 2] = wz;
        rainPositions[base + 3] = wx - dxStreak * s;
        rainPositions[base + 4] = ly + dyStreak * s;
        rainPositions[base + 5] = wz - dzStreak * s;
      }
      rainGeo.setDrawRange(0, dropCount * 2);
      rainPosAttr.needsUpdate = true;
      rainMat.color.setHex(disasterId === 'alpine_blizzard' ? 0xf1f5f9 : 0xd0ecff);
      rainMat.opacity = 0.18 + rainNorm * 0.44;

      // Ground raindrop splash ripples
      splashInst.visible = true;
      const splashCount = Math.max(12, Math.min(MAX_RAIN_SPLASHES, Math.round(rainNorm * MAX_RAIN_SPLASHES)));
      for (let i = 0; i < MAX_RAIN_SPLASHES; i++) {
        if (i >= splashCount) {
          splashInst.setMatrixAt(i, zeroMat);
          continue;
        }
        splashPhase[i] += dt * (2.6 + rainNorm * 2.2);
        if (splashPhase[i] >= 1) {
          splashPhase[i] -= 1;
          splashLocalX[i] = (Math.random() - 0.5) * splashSpan;
          splashLocalZ[i] = (Math.random() - 0.5) * splashSpan;
        }
        const p = splashPhase[i];
        const ringScale = 0.35 + p * 1.45;
        weatherDummy.position.set(focusX + splashLocalX[i], 0.012, focusZ + splashLocalZ[i]);
        weatherDummy.rotation.set(0, 0, 0);
        weatherDummy.scale.setScalar((1 - p) * ringScale);
        weatherDummy.updateMatrix();
        splashInst.setMatrixAt(i, weatherDummy.matrix);
      }
      splashInst.instanceMatrix.needsUpdate = true;
      splashMat.opacity = 0.16 + rainNorm * 0.28;
    } else {
      rainSegments.visible = false;
      splashInst.visible = false;
    }

    // 2. Wind Gust Air Streaks along compass wind direction (tinted by dust/blizzard disaster)
    if (active && (weatherCfg.windSpeedKmh >= 4 || dustNorm > 0.1)) {
      windSegments.visible = true;
      const effectiveWindNorm = Math.max(windNorm, dustNorm * 0.75);
      const streakCount = Math.max(18, Math.min(MAX_WIND_STREAKS, Math.round(effectiveWindNorm * MAX_WIND_STREAKS)));
      const streakLen = 0.2 + effectiveWindNorm * 0.75;
      const speedMps = Math.max(1.4, windMps * 2.25);

      windMat.color.setHex(
        disasterId === 'desert_sandstorm' || (dustNorm > 0.35 && rainNorm < 0.25)
          ? 0xe8b574
          : disasterId === 'alpine_blizzard'
          ? 0xf1f5f9
          : 0xe2f1f8
      );

      for (let i = 0; i < streakCount; i++) {
        const s = windSpeedRand[i];
        let lx = windLocalX[i] + windDirX * speedMps * s * dt;
        let lz = windLocalZ[i] + windDirZ * speedMps * s * dt;
        if (lx > halfWindSpan) lx -= WIND_SPAN_M;
        else if (lx < -halfWindSpan) lx += WIND_SPAN_M;
        if (lz > halfWindSpan) lz -= WIND_SPAN_M;
        else if (lz < -halfWindSpan) lz += WIND_SPAN_M;
        windLocalX[i] = lx;
        windLocalZ[i] = lz;

        const wx = focusX + lx;
        const wy = windLocalY[i] + Math.sin(elapsed * 2.4 + i) * 0.03;
        const wz = focusZ + lz;
        const base = i * 6;
        windPositions[base] = wx;
        windPositions[base + 1] = wy;
        windPositions[base + 2] = wz;
        windPositions[base + 3] = wx - windDirX * streakLen * s;
        windPositions[base + 4] = wy;
        windPositions[base + 5] = wz - windDirZ * streakLen * s;
      }
      windGeo.setDrawRange(0, streakCount * 2);
      windPosAttr.needsUpdate = true;
      windMat.opacity = 0.12 + effectiveWindNorm * 0.26 + dustNorm * 0.24;
    } else {
      windSegments.visible = false;
    }

    // 2.5 Airborne Sandstorm / Blizzard Grit Particles
    if (active && dustNorm > 0.06) {
      dustInst.visible = true;
      dustMat.color.setHex(
        disasterId === 'alpine_blizzard'
          ? 0xf8fafc
          : disasterId === 'monsoon_flash_flood'
          ? 0x94a3b8
          : 0xe6b472
      );
      dustMat.opacity = Math.min(0.68, 0.14 + dustNorm * 0.48);
      const moteCount = Math.max(24, Math.min(MAX_DUST_MOTES, Math.round(dustNorm * MAX_DUST_MOTES)));
      const driftMps = Math.max(1.8, windMps * 2.5);
      for (let i = 0; i < MAX_DUST_MOTES; i++) {
        if (i >= moteCount) {
          dustInst.setMatrixAt(i, zeroMat);
          continue;
        }
        const s = dustSpeed[i];
        let lx = dustLocalX[i] + windDirX * driftMps * s * dt;
        let lz = dustLocalZ[i] + windDirZ * driftMps * s * dt;
        let ly = dustLocalY[i] + Math.sin(elapsed * 3.1 + i * 0.7) * 0.35 * dt;
        if (ly < 0.04) ly = 1.85;
        if (ly > 2.1) ly = 0.08;
        if (lx > halfDustSpan) lx -= DUST_SPAN_M;
        else if (lx < -halfDustSpan) lx += DUST_SPAN_M;
        if (lz > halfDustSpan) lz -= DUST_SPAN_M;
        else if (lz < -halfDustSpan) lz += DUST_SPAN_M;
        dustLocalX[i] = lx;
        dustLocalY[i] = ly;
        dustLocalZ[i] = lz;

        weatherDummy.position.set(focusX + lx, ly, focusZ + lz);
        weatherDummy.rotation.set(elapsed * 2 + i, elapsed * 1.5, 0);
        weatherDummy.scale.setScalar(0.65 + dustNorm * 0.95);
        weatherDummy.updateMatrix();
        dustInst.setMatrixAt(i, weatherDummy.matrix);
      }
      dustInst.instanceMatrix.needsUpdate = true;
    } else {
      dustInst.visible = false;
    }

    // 2.8 Flash-Flood Standing Water Sheen across active crop furrows
    const targetFloodOpacity =
      disasterId === 'monsoon_flash_flood'
        ? 0.44 + Math.sin(elapsed * 2.2) * 0.05
        : rainNorm >= 0.78
        ? (rainNorm - 0.75) * 1.2
        : 0;
    if (targetFloodOpacity > 0.02) {
      floodSheenMesh.visible = true;
      floodSheenMat.opacity = THREE.MathUtils.damp(floodSheenMat.opacity, targetFloodOpacity, 3.5, dt);
      floodSheenMesh.position.y = 0.006 + Math.sin(elapsed * 1.8) * 0.002;
    } else {
      floodSheenMat.opacity = THREE.MathUtils.damp(floodSheenMat.opacity, 0, 4, dt);
      if (floodSheenMat.opacity < 0.01) {
        floodSheenMesh.visible = false;
      }
    }

    // 3. Crop & Weed Foliage Wind Gust Sway
    const swayAmp = windNorm * 0.26;
    const gustFreq = 2.4 + windNorm * 3.8;
    for (const [id, cg] of cropMeshes.entries()) {
      if (cg.userData.damaged) continue;
      if (swayAmp < 0.005) {
        cg.rotation.x = THREE.MathUtils.damp(cg.rotation.x, 0, 8, dt);
        cg.rotation.z = THREE.MathUtils.damp(cg.rotation.z, 0, 8, dt);
      } else {
        const gust = 0.58 + 0.42 * Math.sin(elapsed * gustFreq + cg.position.x * 2.3 + cg.position.z * 1.9 + id * 0.3);
        const tilt = swayAmp * gust;
        cg.rotation.z = -windDirX * tilt;
        cg.rotation.x = windDirZ * tilt;
      }
    }
    for (const [id, entry] of weedMeshes.entries()) {
      if (!entry.alive.visible) continue;
      if (swayAmp < 0.005) {
        entry.alive.rotation.x = THREE.MathUtils.damp(entry.alive.rotation.x, 0, 8, dt);
        entry.alive.rotation.z = THREE.MathUtils.damp(entry.alive.rotation.z, 0, 8, dt);
      } else {
        const gust = 0.6 + 0.4 * Math.sin(elapsed * (gustFreq * 1.15) + entry.alive.position.x * 2.8 + id * 0.4);
        const tilt = swayAmp * 1.25 * gust;
        entry.alive.rotation.z = -windDirX * tilt;
        entry.alive.rotation.x = windDirZ * tilt;
      }
    }

    // 4. Rain-coupled soil saturation sheen
    const traction = computeWeatherSoilTraction(weatherCfg, baseSoilMoisturePct, soilCompactionPct);
    if (Math.abs(traction.effectiveMoisturePct - lastAppliedEffectiveWetness) >= 1) {
      lastAppliedEffectiveWetness = traction.effectiveMoisturePct;
      setSoilMoisture(traction.effectiveMoisturePct);
    }
  };

  const buildCropMesh = (plant: FieldPlant3D): THREE.Group => {
    const cg = new THREE.Group();
    cg.position.set(plant.x, 0.028, plant.z);

    if (currentFieldType === 'tomato') {
      const stem = new THREE.Mesh(stemGeo, matStem);
      stem.position.y = 0.036;
      stem.castShadow = true;
      cg.add(stem);

      const offsets: [number, number, number, number][] = [
        [-0.018, 0.068, 0.008, 1.0],
        [0.018, 0.072, -0.01, 0.92],
        [0.0, 0.082, 0.015, 0.84],
      ];
      offsets.forEach(([ox, oy, oz, sc]) => {
        const leaf = new THREE.Mesh(leafClusterGeo, matCropLeaf);
        leaf.position.set(ox, oy, oz);
        leaf.scale.set(sc * 1.15, sc * 0.65, sc);
        leaf.castShadow = true;
        leaf.userData.isLeaf = true;
        cg.add(leaf);
      });

      const tom1 = new THREE.Mesh(tomatoGeo, matTomatoRed);
      tom1.position.set(0.016, 0.056, 0.014);
      cg.add(tom1);
      const tom2 = new THREE.Mesh(tomatoGeo, matTomatoRed);
      tom2.position.set(-0.014, 0.052, -0.012);
      cg.add(tom2);
    } else if (currentFieldType === 'chili') {
      const stem = new THREE.Mesh(stemGeo, matStem);
      stem.position.y = 0.04;
      stem.castShadow = true;
      cg.add(stem);

      for (let i = 0; i < 4; i++) {
        const ang = (i / 4) * Math.PI * 2 + plant.id * 0.3;
        const leaf = new THREE.Mesh(leafClusterGeo, matCropLeaf);
        leaf.position.set(Math.cos(ang) * 0.019, 0.074 + (i % 2) * 0.01, Math.sin(ang) * 0.019);
        leaf.scale.set(0.88, 0.55, 0.88);
        leaf.userData.isLeaf = true;
        cg.add(leaf);
      }

      const pods: [number, number, number, boolean][] = [
        [0.017, 0.052, 0.012, true],
        [-0.015, 0.056, 0.01, false],
        [0.004, 0.048, -0.017, true],
      ];
      pods.forEach(([px, py, pz, isRed]) => {
        const pod = new THREE.Mesh(chiliPodGeo, isRed ? matChiliRed : matChiliGreen);
        pod.position.set(px, py, pz);
        pod.rotation.x = Math.PI + 0.2;
        pod.rotation.z = px > 0 ? 0.25 : -0.25;
        cg.add(pod);
      });
    } else if (currentFieldType === 'flower') {
      const stem = new THREE.Mesh(stemGeo, matStem);
      stem.position.y = 0.034;
      cg.add(stem);

      for (let i = 0; i < 3; i++) {
        const ang = (i / 3) * Math.PI * 2 + plant.id * 0.5;
        const leaf = new THREE.Mesh(leafClusterGeo, matCropLeaf);
        leaf.position.set(Math.cos(ang) * 0.02, 0.048, Math.sin(ang) * 0.02);
        leaf.scale.set(0.9, 0.55, 0.9);
        leaf.userData.isLeaf = true;
        cg.add(leaf);

        const bloom = new THREE.Mesh(
          flowerBloomGeo,
          i % 2 === 0 ? matMarigoldOrange : matMarigoldGold
        );
        bloom.position.set(
          Math.cos(ang) * 0.015,
          0.078 + (i === 0 ? 0.012 : 0),
          Math.sin(ang) * 0.015
        );
        bloom.castShadow = true;
        cg.add(bloom);
      }
    } else if (currentFieldType === 'eggplant') {
      const stem = new THREE.Mesh(stemGeo, matStem);
      stem.position.y = 0.042;
      cg.add(stem);

      for (let i = 0; i < 3; i++) {
        const ang = (i / 3) * Math.PI * 2 + plant.id * 0.4;
        const leaf = new THREE.Mesh(leafClusterGeo, matCropLeaf);
        leaf.position.set(Math.cos(ang) * 0.022, 0.078, Math.sin(ang) * 0.022);
        leaf.scale.set(1.25, 0.58, 1.05);
        leaf.userData.isLeaf = true;
        cg.add(leaf);
      }

      const egg1 = new THREE.Mesh(eggplantGeo, matEggplantPurple);
      egg1.position.set(0.016, 0.048, 0.013);
      egg1.rotation.z = -0.22;
      cg.add(egg1);
      const egg2 = new THREE.Mesh(eggplantGeo, matEggplantPurple);
      egg2.position.set(-0.016, 0.044, -0.01);
      egg2.rotation.z = 0.2;
      cg.add(egg2);
    } else if (currentFieldType === 'cabbage') {
      const head = new THREE.Mesh(cabbageHeadGeo, matCabbageCore);
      head.position.y = 0.032;
      head.scale.set(1.12, 0.92, 1.12);
      head.castShadow = true;
      head.userData.isLeaf = true;
      cg.add(head);

      for (let i = 0; i < 5; i++) {
        const ang = (i / 5) * Math.PI * 2 + plant.id * 0.25;
        const outer = new THREE.Mesh(leafClusterGeo, matCropLeafBlue);
        outer.position.set(Math.cos(ang) * 0.026, 0.025, Math.sin(ang) * 0.026);
        outer.scale.set(0.95, 0.48, 0.95);
        outer.userData.isLeaf = true;
        cg.add(outer);
      }
    } else if (currentFieldType === 'corn') {
      const stalk = new THREE.Mesh(tallStemGeo, matStem);
      stalk.position.y = 0.062;
      stalk.castShadow = true;
      cg.add(stalk);

      for (let i = 0; i < 4; i++) {
        const ang = (i / 4) * Math.PI * 2 + plant.id * 0.35;
        const blade = new THREE.Mesh(broadLeafGeo, matCropLeafLight);
        blade.position.set(Math.cos(ang) * 0.02, 0.045 + i * 0.016, Math.sin(ang) * 0.02);
        blade.rotation.y = -ang;
        blade.rotation.z = -0.45;
        blade.userData.isLeaf = true;
        cg.add(blade);
      }

      const tassel = new THREE.Mesh(tasselGeo, matCornTassel);
      tassel.position.y = 0.132;
      cg.add(tassel);
    } else if (currentFieldType === 'strawberry') {
      for (let i = 0; i < 4; i++) {
        const ang = (i / 4) * Math.PI * 2 + plant.id * 0.5;
        const mound = new THREE.Mesh(leafClusterGeo, matCropLeaf);
        mound.position.set(Math.cos(ang) * 0.02, 0.028, Math.sin(ang) * 0.02);
        mound.scale.set(0.92, 0.52, 0.92);
        mound.userData.isLeaf = true;
        cg.add(mound);
      }
      const berries: [number, number, number][] = [
        [0.022, 0.018, 0.014],
        [-0.02, 0.018, 0.012],
        [0.005, 0.017, -0.022],
      ];
      berries.forEach(([bx, by, bz]) => {
        const berry = new THREE.Mesh(berryGeo, matBerryRed);
        berry.position.set(bx, by, bz);
        berry.rotation.x = Math.PI;
        cg.add(berry);
      });
      const blossom = new THREE.Mesh(tomatoGeo, matBlossomWhite);
      blossom.scale.setScalar(0.65);
      blossom.position.set(0, 0.046, 0.006);
      cg.add(blossom);
    } else {
      const center = new THREE.Mesh(cabbageHeadGeo, matLettuceHeart);
      center.position.y = 0.028;
      center.scale.set(1.05, 0.72, 1.05);
      center.userData.isLeaf = true;
      cg.add(center);

      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2 + plant.id * 0.2;
        const ruffle = new THREE.Mesh(leafClusterGeo, matCropLeafLight);
        ruffle.position.set(
          Math.cos(ang) * 0.024,
          0.024 + (i % 2) * 0.008,
          Math.sin(ang) * 0.024
        );
        ruffle.scale.set(0.88, 0.52, 0.88);
        ruffle.userData.isLeaf = true;
        cg.add(ruffle);
      }
    }

    return cg;
  };

  const buildWeedMesh = (weed: FieldWeed3D) => {
    const alive = new THREE.Group();
    alive.position.set(weed.x, 0.006, weed.z);

    if (weed.weedClass === 'weed_grass') {
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2 + weed.id * 0.3;
        const blade = new THREE.Mesh(grassBladeGeo, i % 2 === 0 ? matWeedGreen : matWeedDark);
        blade.position.set(Math.cos(ang) * 0.009, 0.022, Math.sin(ang) * 0.009);
        blade.rotation.z = -Math.cos(ang) * 0.35;
        blade.rotation.x = Math.sin(ang) * 0.35;
        blade.castShadow = true;
        alive.add(blade);
      }
    } else if (weed.weedClass === 'weed_dandelion') {
      for (let i = 0; i < 5; i++) {
        const ang = (i / 5) * Math.PI * 2 + weed.id * 0.4;
        const blade = new THREE.Mesh(weedLeafGeo, matWeedDark);
        blade.position.set(Math.cos(ang) * 0.015, 0.012, Math.sin(ang) * 0.015);
        blade.rotation.z = -Math.cos(ang) * 0.72;
        blade.rotation.x = Math.sin(ang) * 0.72;
        alive.add(blade);
      }
      const head = new THREE.Mesh(dandelionHeadGeo, matDandelionYellow);
      head.position.set(0, 0.036, 0);
      alive.add(head);
    } else if (weed.weedClass === 'weed_purslane') {
      const centerStem = new THREE.Mesh(tomatoGeo, matPurslaneStem);
      centerStem.scale.set(0.8, 0.4, 0.8);
      centerStem.position.y = 0.008;
      alive.add(centerStem);
      for (let i = 0; i < 5; i++) {
        const ang = (i / 5) * Math.PI * 2 + weed.id * 0.5;
        const lobe = new THREE.Mesh(weedLeafGeo, matWeedGreen);
        lobe.position.set(Math.cos(ang) * 0.016, 0.01, Math.sin(ang) * 0.016);
        lobe.scale.set(1.1, 0.6, 1.1);
        lobe.rotation.z = -Math.cos(ang) * 0.85;
        lobe.rotation.x = Math.sin(ang) * 0.85;
        alive.add(lobe);
      }
    } else {
      for (let i = 0; i < 5; i++) {
        const ang = (i / 5) * Math.PI * 2 + weed.id * 0.4;
        const blade = new THREE.Mesh(weedLeafGeo, i % 2 === 0 ? matWeedGreen : matWeedDark);
        blade.position.set(Math.cos(ang) * 0.014, 0.018, Math.sin(ang) * 0.014);
        blade.rotation.z = -Math.cos(ang) * 0.52;
        blade.rotation.x = Math.sin(ang) * 0.52;
        blade.castShadow = true;
        alive.add(blade);
      }
    }

    const treated = new THREE.Mesh(treatedSpotGeo, matTreatedSpot);
    treated.position.set(weed.x, 0.008, weed.z);
    treated.visible = false;

    dynamicWeedsGroup.add(alive, treated);
    return { alive, treated };
  };

  const soilPaintGroup = new THREE.Group();
  soilPaintGroup.name = 'UserPaintedSoilPatches';
  heroPlotGroup.add(soilPaintGroup);
  const paintSoilAt = (x: number, z: number, moisturePct: number) => {
    const wetness = THREE.MathUtils.clamp(moisturePct / 100, 0, 1);
    const material = trackMat(new THREE.MeshStandardMaterial({
      color: new THREE.Color().lerpColors(new THREE.Color(0xb9a080), new THREE.Color(0x493b31), wetness),
      roughness: THREE.MathUtils.lerp(0.98, 0.68, wetness),
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    }));
    const patch = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.14, 24)), material);
    patch.rotation.x = -Math.PI / 2;
    patch.position.set(x, 0.018, z);
    patch.renderOrder = 3;
    soilPaintGroup.add(patch);
    while (soilPaintGroup.children.length > 48) soilPaintGroup.remove(soilPaintGroup.children[0]);
  };
  const clearSoilPaint = () => {
    while (soilPaintGroup.children.length) soilPaintGroup.remove(soilPaintGroup.children[0]);
  };

  let activeBiomeVisuals: BiomeVisualPalette | null = null;
  const _baseSoilColor = new THREE.Color();
  const _biomeSoilColor = new THREE.Color();
  const _wetSoilDark = new THREE.Color(0x5b4636);
  const _baseRidgeColor = new THREE.Color();
  const _biomeRidgeColor = new THREE.Color();
  const _wetRidgeDark = new THREE.Color(0x4b382a);

  const setSoilMoisture = (moisturePct: number) => {
    const wetness = THREE.MathUtils.clamp(moisturePct / 100, 0, 1);
    const spec = CROP_FIELD_BY_ID[currentFieldType];
    _baseSoilColor.setHex(spec.soilTintHex);
    _baseRidgeColor.setHex(spec.ridgeTintHex);
    if (activeBiomeVisuals) {
      _biomeSoilColor.setHex(activeBiomeVisuals.soilTintHex);
      _biomeRidgeColor.setHex(activeBiomeVisuals.ridgeTintHex);
      _baseSoilColor.lerp(_biomeSoilColor, 0.72);
      _baseRidgeColor.lerp(_biomeRidgeColor, 0.72);
    }
    soilMat.color.lerpColors(_baseSoilColor, _wetSoilDark, wetness * 0.62);
    ridgeMat.color.lerpColors(_baseRidgeColor, _wetRidgeDark, wetness * 0.56);
    soilMat.roughness = THREE.MathUtils.lerp(0.95, 0.36, wetness);
    ridgeMat.roughness = THREE.MathUtils.lerp(0.96, 0.44, wetness);
    plainMat.roughness = THREE.MathUtils.lerp(0.94, 0.56, wetness * 0.85);
  };

  const setBiomeVisuals = (palette: BiomeVisualPalette | null) => {
    activeBiomeVisuals = palette;
    const spec = CROP_FIELD_BY_ID[currentFieldType];
    if (palette) {
      horizonApronMat.color.setHex(palette.meadowTintHex);
      plainMat.color.setHex(palette.plainTintHex);
    } else {
      horizonApronMat.color.setHex(spec.meadowTintHex);
      plainMat.color.setHex(0xffffff);
    }
    setSoilMoisture(lastAppliedEffectiveWetness >= 0 ? lastAppliedEffectiveWetness : 32);
  };

  const setFieldType = (fieldType: CropFieldId) => {
    currentFieldType = fieldType;
    const spec = CROP_FIELD_BY_ID[fieldType];
    soilMat.color.setHex(spec.soilTintHex);
    ridgeMat.color.setHex(spec.ridgeTintHex);
    horizonApronMat.color.setHex(activeBiomeVisuals ? activeBiomeVisuals.meadowTintHex : spec.meadowTintHex);
    plainMat.color.setHex(activeBiomeVisuals ? activeBiomeVisuals.plainTintHex : 0xffffff);
    setSoilMoisture(lastAppliedEffectiveWetness >= 0 ? lastAppliedEffectiveWetness : 32);

    for (const group of cropMeshes.values()) {
      dynamicCropsGroup.remove(group);
    }
    cropMeshes.clear();
    for (const entry of weedMeshes.values()) {
      dynamicWeedsGroup.remove(entry.alive, entry.treated);
    }
    weedMeshes.clear();
    for (const group of obstacleMeshes.values()) {
      dynamicObstaclesGroup.remove(group);
    }
    obstacleMeshes.clear();
  };

  const syncFieldEntities = (
    crops: FieldPlant3D[],
    weeds: FieldWeed3D[],
    obstacles: FieldObstacle3D[]
  ) => {
    // Sync crops
    const activeCropIds = new Set<number>();
    for (const c of crops) {
      activeCropIds.add(c.id);
      let meshGroup = cropMeshes.get(c.id);
      if (!meshGroup) {
        meshGroup = buildCropMesh(c);
        cropMeshes.set(c.id, meshGroup);
        dynamicCropsGroup.add(meshGroup);
      }
      meshGroup.userData.damaged = c.damaged;
      if (c.damaged) {
        meshGroup.rotation.z = 0.85;
        meshGroup.scale.set(0.85, 0.48, 0.85);
        meshGroup.children.forEach((ch) => {
          if (ch instanceof THREE.Mesh && ch.userData.isLeaf) {
            ch.material = matCropDamaged;
          }
        });
      } else {
        meshGroup.scale.set(1, 1, 1);
      }
    }
    for (const [id, group] of cropMeshes.entries()) {
      if (!activeCropIds.has(id)) {
        dynamicCropsGroup.remove(group);
        cropMeshes.delete(id);
      }
    }

    // Sync weeds
    const activeWeedIds = new Set<number>();
    for (const w of weeds) {
      activeWeedIds.add(w.id);
      let entry = weedMeshes.get(w.id);
      if (!entry) {
        entry = buildWeedMesh(w);
        weedMeshes.set(w.id, entry);
      }
      if (w.eliminated) {
        entry.alive.visible = false;
        entry.treated.visible = true;
      } else {
        entry.alive.visible = true;
        entry.treated.visible = false;
        const shrink = Math.max(0.25, 1 - w.treatProgress * 0.72);
        entry.alive.scale.set(shrink, shrink, shrink);
      }
    }
    for (const [id, entry] of weedMeshes.entries()) {
      if (!activeWeedIds.has(id)) {
        dynamicWeedsGroup.remove(entry.alive, entry.treated);
        weedMeshes.delete(id);
      }
    }

    // Sync multiple field hazards (rocks, crates, mud slip patches)
    const activeObsIds = new Set<number>();
    for (const obs of obstacles) {
      if (!obs.active) continue;
      activeObsIds.add(obs.id);
      let og = obstacleMeshes.get(obs.id);
      if (!og) {
        og = buildObstacleMesh(obs);
        obstacleMeshes.set(obs.id, og);
        dynamicObstaclesGroup.add(og);
      }
      og.position.set(obs.x, 0, obs.z);
      og.visible = true;
    }
    for (const [id, group] of obstacleMeshes.entries()) {
      if (!activeObsIds.has(id)) {
        dynamicObstaclesGroup.remove(group);
        obstacleMeshes.delete(id);
      }
    }
  };

  const applyStageProgression = (unlockedFieldIds: string[]) => {
    const unlockedSet = new Set(unlockedFieldIds);
    satGroupByFieldId.forEach((grp, id) => {
      // Unlock corner plots alongside full Stage 5 industrial campus
      const isCorner = id.startsWith('corner_');
      grp.visible = isCorner ? unlockedSet.size >= 12 : unlockedSet.has(id);
    });
    flowerGardenGroup.visible = unlockedSet.size >= 4;
  };

  return {
    workshopGroup,
    fieldGroup,
    setFieldType,
    setBiomeVisuals,
    setSoilMoisture,
    paintSoilAt,
    clearSoilPaint,
    syncFieldEntities,
    syncPathVisualization,
    findNearestEstateWeed,
    treatEstateWeed,
    syncChargingTethers,
    spawnTreatmentParticles,
    spawnWorldParticles,
    applyStageProgression,
    updateParticles,
    updateWeatherEffects,
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      localTextures.forEach((t) => t.dispose());
    },
  };
}
