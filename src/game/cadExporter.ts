import * as THREE from 'three';
import { STLExporter } from 'three/addons/exporters/STLExporter.js';
import { BOT_ARCHETYPES, CadBotBlueprint, normalizeBlueprintRosFields } from './cadBotCatalog';
import { CadRigHandle } from './cadBotBuilder';
import { RosModularRigHandle } from './rosModularRigBuilder';
import { ROS_MODULE_CATALOG, RosRigidBodyPhysicsReport, computeRosRigidBodyPhysics } from './rosPhysicsEngine';

export type CadExportFormat = 'stl' | 'step' | 'urdf' | 'json';
export type CadExportScope = 'full_assembly' | 'selected_part';
export type ExportableRigHandle = CadRigHandle | RosModularRigHandle;

export interface CadExportStats {
  triangleCount: number;
  meshCount: number;
  boundsMm: { x: number; y: number; z: number };
}

function isMeshVisibleInHierarchy(obj: THREE.Object3D, stopAt: THREE.Object3D): boolean {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (!cur.visible) return false;
    if (cur === stopAt) break;
    cur = cur.parent;
  }
  return true;
}

function shouldSkipExportMesh(mesh: THREE.Mesh, rootObj: THREE.Object3D): boolean {
  if (!mesh.isMesh || !mesh.geometry) return true;
  if (!isMeshVisibleInHierarchy(mesh, rootObj)) return true;

  // Skip Layer-1-only raycast hitboxes
  if (mesh.layers.isEnabled(1) && !mesh.layers.isEnabled(0)) return true;

  const name = mesh.name.toLowerCase();
  if (
    name.includes('hitbox') ||
    name.includes('shadow') ||
    name.includes('__cadedgeoverlay')
  ) {
    return true;
  }

  const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  if (!mat || mat.visible === false) return true;

  // Skip transient glowing cones/halos/shadows (MeshBasicMaterial with transparency < 0.85)
  if (
    (mat as THREE.MeshBasicMaterial).isMeshBasicMaterial &&
    mat.transparent &&
    mat.opacity < 0.85
  ) {
    return true;
  }

  return false;
}

function isStandardCadRig(rig: ExportableRigHandle): rig is CadRigHandle {
  return 'archetype' in rig;
}

function findFeatureSubtree(rig: ExportableRigHandle, featureId: string): THREE.Object3D | null {
  if (isStandardCadRig(rig)) {
    if (rig.weedingRig) {
      const pg = rig.weedingRig.partGroups[featureId as keyof typeof rig.weedingRig.partGroups];
      if (pg) return pg;
    }
    const named = rig.root.getObjectByName(`Feature_${featureId}`);
    if (named) return named;
  } else {
    const modVis = rig.root.getObjectByName(`ModuleVisual_${featureId}`);
    if (modVis) return modVis;
  }
  return null;
}

/**
 * Clones exportable solid meshes into a clean temporary THREE.Group scaled to millimeters
 * and rotated to standard CAD / 3D-printer Z-up orientation (flat on Z = 0 bed).
 */
function buildNormalizedMillimeterGroup(
  rig: ExportableRigHandle,
  scope: CadExportScope,
  selectedFeatureId: string
): {
  exportGroup: THREE.Group;
  stats: CadExportStats;
  disposeTemp: () => void;
} {
  rig.root.updateMatrixWorld(true);

  const sourceRoot =
    scope === 'selected_part'
      ? findFeatureSubtree(rig, selectedFeatureId) ?? rig.root
      : rig.root;

  const tempGeos: THREE.BufferGeometry[] = [];
  const tempMat = new THREE.MeshBasicMaterial();
  const exportGroup = new THREE.Group();
  const baseName = isStandardCadRig(rig) ? rig.archetype : 'ros_modular_robot';
  exportGroup.name =
    scope === 'selected_part' ? `${baseName}_${selectedFeatureId}` : baseName;

  // Convert Three.js Y-up meters -> CAD/3D-Print Z-up millimeters:
  // x' = x * 1000, y' = -z * 1000, z' = y * 1000 (right-handed rotation +90 deg around X)
  const convertMat = new THREE.Matrix4()
    .makeScale(1000, 1000, 1000)
    .multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2));

  let triangleCount = 0;
  let meshCount = 0;
  const worldToCad = new THREE.Matrix4();

  sourceRoot.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (shouldSkipExportMesh(mesh, sourceRoot)) return;

    const clonedGeo = mesh.geometry.clone();
    tempGeos.push(clonedGeo);

    worldToCad.multiplyMatrices(convertMat, mesh.matrixWorld);
    clonedGeo.applyMatrix4(worldToCad);

    const posAttr = clonedGeo.attributes.position;
    if (!posAttr || posAttr.count < 3) return;

    const tris = clonedGeo.index
      ? Math.floor(clonedGeo.index.count / 3)
      : Math.floor(posAttr.count / 3);
    if (tris <= 0) return;

    triangleCount += tris;
    meshCount += 1;

    const cleanMesh = new THREE.Mesh(clonedGeo, tempMat);
    cleanMesh.name = mesh.parent?.name?.startsWith('Feature_')
      ? mesh.parent.name
      : mesh.name || `Part_${meshCount}`;
    exportGroup.add(cleanMesh);
  });

  // Ground exported model cleanly at Z = 0 and center X/Y for slicers
  exportGroup.updateMatrixWorld(true);
  const bbox = new THREE.Box3().setFromObject(exportGroup);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  if (!bbox.isEmpty()) {
    bbox.getSize(size);
    bbox.getCenter(center);
    for (const child of exportGroup.children) {
      const m = child as THREE.Mesh;
      m.geometry.translate(-center.x, -center.y, -bbox.min.z);
    }
  }
  exportGroup.updateMatrixWorld(true);

  return {
    exportGroup,
    stats: {
      triangleCount,
      meshCount,
      boundsMm: {
        x: Math.round(size.x * 10) / 10,
        y: Math.round(size.y * 10) / 10,
        z: Math.round(size.z * 10) / 10,
      },
    },
    disposeTemp: () => {
      tempGeos.forEach((g) => g.dispose());
      tempMat.dispose();
    },
  };
}

/**
 * Generates a Binary STL ArrayBuffer (units: millimeters, Z-up) ready for 3D printing slicers.
 */
export function exportCadRigToStl(
  rig: ExportableRigHandle,
  scope: CadExportScope,
  selectedFeatureId: string
): { buffer: ArrayBuffer; stats: CadExportStats } {
  const { exportGroup, stats, disposeTemp } = buildNormalizedMillimeterGroup(
    rig,
    scope,
    selectedFeatureId
  );

  try {
    const exporter = new STLExporter();
    const result = exporter.parse(exportGroup, { binary: true });
    const buffer =
      result instanceof DataView
        ? result.buffer.slice(result.byteOffset, result.byteOffset + result.byteLength)
        : new TextEncoder().encode(String(result)).buffer;

    return { buffer: buffer as ArrayBuffer, stats };
  } finally {
    disposeTemp();
  }
}

function sanitizeStepText(str: string): string {
  return str.replace(/[^a-zA-Z0-9 _.-]/g, '_').slice(0, 64);
}

function formatStepFloat(n: number): string {
  const v = Math.abs(n) < 1e-6 ? 0 : n;
  return Number(v.toFixed(4)).toString();
}

/**
 * Generates a valid ISO-10303-21 STEP AP214 (`AUTOMOTIVE_DESIGN`) file with faceted B-Rep solids
 * in millimeters (Z-up) for CNC/CAD software such as FreeCAD, Fusion 360, SolidWorks, and Onshape.
 */
export function exportCadRigToStep(
  rig: ExportableRigHandle,
  blueprint: CadBotBlueprint,
  scope: CadExportScope,
  selectedFeatureId: string
): { content: string; stats: CadExportStats } {
  const { exportGroup, stats, disposeTemp } = buildNormalizedMillimeterGroup(
    rig,
    scope,
    selectedFeatureId
  );

  try {
    const meta = BOT_ARCHETYPES[blueprint.archetype];
    const timestamp = new Date().toISOString().replace(/\.\d{3}Z$/, '');
    const productName = sanitizeStepText(`${meta.code}_${blueprint.name}`);

    const lines: string[] = [
      'ISO-10303-21;',
      'HEADER;',
      "FILE_DESCRIPTION(('STEP AP214 Faceted CAD Export'),'2;1');",
      `FILE_NAME('${productName}.step','${timestamp}',('AgriCAD Studio'),('Field Robotics Engineering Lab'),'AgriCAD STEP AP214 Exporter','AgriCAD 2.0','');`,
      "FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));",
      'ENDSEC;',
      'DATA;',
    ];

    let nextId = 1;
    const emit = (entity: string): number => {
      const id = nextId++;
      lines.push(`#${id}=${entity};`);
      return id;
    };

    // Core STEP AP214 Product & Unit Context (Millimeters + Radians)
    const appCtx = emit("APPLICATION_CONTEXT('automotive design')");
    emit(`APPLICATION_PROTOCOL_DEFINITION('international standard','automotive_design',2000,#${appCtx})`);
    const prodCtx = emit(`PRODUCT_CONTEXT('',#${appCtx},'mechanical')`);
    const prod = emit(`PRODUCT('${productName}','${productName}','',(#${prodCtx}))`);
    const prodDefForm = emit(`PRODUCT_DEFINITION_FORMATION('','',#${prod})`);
    const prodDefCtx = emit(`PRODUCT_DEFINITION_CONTEXT('part definition',#${appCtx},'design')`);
    const prodDef = emit(`PRODUCT_DEFINITION('design','',#${prodDefForm},#${prodDefCtx})`);
    const prodDefShape = emit(`PRODUCT_DEFINITION_SHAPE('','',#${prodDef})`);

    const originPt = emit("CARTESIAN_POINT('',(0.,0.,0.))");
    const zAxis = emit("DIRECTION('',(0.,0.,1.))");
    const xAxis = emit("DIRECTION('',(1.,0.,0.))");
    const worldPlacement = emit(`AXIS2_PLACEMENT_3D('',#${originPt},#${zAxis},#${xAxis})`);

    const lenUnit = emit('(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT(.MILLI.,.METRE.))');
    const angleUnit = emit('(NAMED_UNIT(*)PLANE_ANGLE_UNIT()SI_UNIT($,.RADIAN.))');
    const solidUnit = emit('(NAMED_UNIT(*)SOLID_ANGLE_UNIT()SI_UNIT($,.STERADIAN.))');
    const uncertainty = emit(
      `UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(0.01),#${lenUnit},'distance_accuracy_value','maximum model space distance')`
    );
    const repCtx = emit(
      `(GEOMETRIC_REPRESENTATION_CONTEXT(3)GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((#${uncertainty}))GLOBAL_UNIT_ASSIGNED_CONTEXT((#${lenUnit},#${angleUnit},#${solidUnit}))REPRESENTATION_CONTEXT('Context3D','3D Context'))`
    );

    const brepIds: number[] = [];
    const pA = new THREE.Vector3();
    const pB = new THREE.Vector3();
    const pC = new THREE.Vector3();
    const ab = new THREE.Vector3();
    const ac = new THREE.Vector3();
    const normal = new THREE.Vector3();
    const refDir = new THREE.Vector3();

    for (let mIdx = 0; mIdx < exportGroup.children.length; mIdx++) {
      const mesh = exportGroup.children[mIdx] as THREE.Mesh;
      const geo = mesh.geometry;
      const pos = geo.attributes.position as THREE.BufferAttribute;
      const index = geo.index;
      const triTotal = index ? Math.floor(index.count / 3) : Math.floor(pos.count / 3);
      if (triTotal <= 0) continue;

      // Deduplicate CARTESIAN_POINT entities within this solid to keep STEP compact
      const pointCache = new Map<string, number>();
      const getPointId = (v: THREE.Vector3): number => {
        const key = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
        const existing = pointCache.get(key);
        if (existing !== undefined) return existing;
        const pid = emit(
          `CARTESIAN_POINT('',(${formatStepFloat(v.x)},${formatStepFloat(v.y)},${formatStepFloat(v.z)}))`
        );
        pointCache.set(key, pid);
        return pid;
      };

      const faceIds: number[] = [];

      for (let t = 0; t < triTotal; t++) {
        const i0 = index ? index.getX(t * 3) : t * 3;
        const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
        const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;

        pA.fromBufferAttribute(pos, i0);
        pB.fromBufferAttribute(pos, i1);
        pC.fromBufferAttribute(pos, i2);

        ab.subVectors(pB, pA);
        ac.subVectors(pC, pA);
        normal.crossVectors(ab, ac);
        const areaLen = normal.length();
        if (areaLen < 1e-6) continue;
        normal.divideScalar(areaLen);
        refDir.copy(ab).normalize();

        const idA = getPointId(pA);
        const idB = getPointId(pB);
        const idC = getPointId(pC);
        if (idA === idB || idB === idC || idA === idC) continue;

        const normId = emit(
          `DIRECTION('',(${formatStepFloat(normal.x)},${formatStepFloat(normal.y)},${formatStepFloat(normal.z)}))`
        );
        const refId = emit(
          `DIRECTION('',(${formatStepFloat(refDir.x)},${formatStepFloat(refDir.y)},${formatStepFloat(refDir.z)}))`
        );
        const planeAxis = emit(`AXIS2_PLACEMENT_3D('',#${idA},#${normId},#${refId})`);
        const plane = emit(`PLANE('',#${planeAxis})`);
        const polyLoop = emit(`POLY_LOOP('',(#${idA},#${idB},#${idC}))`);
        const outerBound = emit(`FACE_OUTER_BOUND('',#${polyLoop},.T.)`);
        const advFace = emit(`ADVANCED_FACE('',(#${outerBound}),#${plane},.T.)`);
        faceIds.push(advFace);
      }

      if (faceIds.length > 0) {
        const shell = emit(`CLOSED_SHELL('',(${faceIds.map((f) => `#${f}`).join(',')}))`);
        const solidName = sanitizeStepText(`${mesh.name}_${mIdx + 1}`);
        const brep = emit(`FACETED_BREP('${solidName}',#${shell})`);
        brepIds.push(brep);
      }
    }

    const shapeItems = [worldPlacement, ...brepIds].map((id) => `#${id}`).join(',');
    const shapeRep = emit(`FACETED_BREP_SHAPE_REPRESENTATION('${productName}',(${shapeItems}),#${repCtx})`);
    emit(`SHAPE_DEFINITION_REPRESENTATION(#${prodDefShape},#${shapeRep})`);
    lines.push('ENDSEC;', 'END-ISO-10303-21;', '');

    return { content: lines.join('\n'), stats };
  } finally {
    disposeTemp();
  }
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function fmtM(v: number): string {
  return Number((Math.abs(v) < 1e-6 ? 0 : v).toFixed(5)).toString();
}

/**
 * Generates a standards-compliant ROS / Gazebo / RViz2 URDF XML file from the robot's
 * modular link tree, exact composite inertials, collision boxes, and kinematic joints.
 */
export function exportCadRigToUrdf(
  blueprint: CadBotBlueprint,
  physicsOverride?: RosRigidBodyPhysicsReport
): { content: string; linkCount: number; jointCount: number } {
  const norm = normalizeBlueprintRosFields(blueprint);
  const locomotion = norm.rosLocomotion ?? 'differential_4wd';
  const modules = (norm.rosModules ?? []).filter((m) => m.enabled);
  const physics =
    physicsOverride ?? computeRosRigidBodyPhysics(locomotion, modules, norm.jointPositions ?? {});

  const robotSlug = sanitizeStepText(norm.name).toLowerCase().replace(/[^a-z0-9_]+/g, '_') || 'agri_robot';
  const rad = (deg: number) => fmtM(THREE.MathUtils.degToRad(deg));

  const lines: string[] = [
    '<?xml version="1.0"?>',
    `<!-- Generated by AgriCAD ROS Robotics Workbench · Locomotion: ${locomotion} -->`,
    `<robot name="${escapeXml(robotSlug)}">`,
    `  <!-- Root ground projection frame -->`,
    `  <link name="base_footprint" />`,
    `  <joint name="base_footprint_to_base_link" type="fixed">`,
    `    <parent link="base_footprint" />`,
    `    <child link="base_link" />`,
    `    <origin xyz="0 0 0" rpy="0 0 0" />`,
    `  </joint>`,
    ``,
    `  <!-- Primary chassis reference frame with composite robot inertial summary -->`,
    `  <link name="base_link">`,
    `    <inertial>`,
    `      <origin xyz="${fmtM(physics.comMm.x * 0.001)} ${fmtM(physics.comMm.y * 0.001)} ${fmtM(physics.comMm.z * 0.001)}" rpy="0 0 0" />`,
    `      <mass value="${fmtM(Math.max(0.05, physics.totalMassKg * 0.08))}" />`,
    `      <inertia ixx="${fmtM(physics.inertiaTensorKgM2.ixx * 0.1)}" ixy="0" ixz="0" iyy="${fmtM(physics.inertiaTensorKgM2.iyy * 0.1)}" iyz="0" izz="${fmtM(physics.inertiaTensorKgM2.izz * 0.1)}" />`,
    `    </inertial>`,
    `  </link>`,
  ];

  const validLinks = new Set<string>(['base_link', ...modules.map((m) => m.linkName)]);

  for (const mod of modules) {
    const spec = ROS_MODULE_CATALOG[mod.moduleId];
    if (!spec) continue;
    const sx = spec.sizeMm.x * 0.001 * mod.scale;
    const sy = spec.sizeMm.y * 0.001 * mod.scale;
    const sz = spec.sizeMm.z * 0.001 * mod.scale;
    const mass = Math.max(0.02, mod.massKgOverride ?? spec.massKg * Math.pow(mod.scale, 1.4));
    const ixx = (mass * (sy * sy + sz * sz)) / 12;
    const iyy = (mass * (sx * sx + sz * sz)) / 12;
    const izz = (mass * (sx * sx + sy * sy)) / 12;

    const isCyl =
      spec.geometryKind === 'wheel' ||
      spec.geometryKind === 'mecanum' ||
      spec.geometryKind === 'lidar' ||
      spec.geometryKind === 'thruster' ||
      spec.geometryKind === 'mast' ||
      spec.geometryKind === 'gnss';

    const geoXml = isCyl
      ? `<cylinder radius="${fmtM(Math.max(sx, sy) * 0.5)}" length="${fmtM(
          spec.geometryKind === 'wheel' || spec.geometryKind === 'mecanum' ? sy : sz
        )}" />`
      : `<box size="${fmtM(sx)} ${fmtM(sy)} ${fmtM(sz)}" />`;

    const cylOriginRpy =
      spec.geometryKind === 'wheel' || spec.geometryKind === 'mecanum' ? '1.5708 0 0' : '0 0 0';

    const parent = validLinks.has(mod.parentLink) ? mod.parentLink : 'base_link';
    const axisTuple =
      mod.jointAxis === 'x' ? '1 0 0' : mod.jointAxis === 'y' ? '0 1 0' : '0 0 1';

    lines.push(
      ``,
      `  <!-- Module: ${escapeXml(mod.label)} (${spec.partNumber}) -->`,
      `  <link name="${escapeXml(mod.linkName)}">`,
      `    <inertial>`,
      `      <origin xyz="0 0 0" rpy="0 0 0" />`,
      `      <mass value="${fmtM(mass)}" />`,
      `      <inertia ixx="${fmtM(ixx)}" ixy="0" ixz="0" iyy="${fmtM(iyy)}" iyz="0" izz="${fmtM(izz)}" />`,
      `    </inertial>`,
      `    <visual>`,
      `      <origin xyz="0 0 0" rpy="${cylOriginRpy}" />`,
      `      <geometry>${geoXml}</geometry>`,
      `    </visual>`,
      `    <collision>`,
      `      <origin xyz="0 0 0" rpy="${cylOriginRpy}" />`,
      `      <geometry>${geoXml}</geometry>`,
      `    </collision>`,
      `  </link>`,
      `  <joint name="${escapeXml(mod.jointName)}" type="${mod.jointType}">`,
      `    <parent link="${escapeXml(parent)}" />`,
      `    <child link="${escapeXml(mod.linkName)}" />`,
      `    <origin xyz="${fmtM(mod.poseMm.x * 0.001)} ${fmtM(mod.poseMm.y * 0.001)} ${fmtM(mod.poseMm.z * 0.001)}" rpy="${rad(mod.poseMm.rollDeg)} ${rad(mod.poseMm.pitchDeg)} ${rad(mod.poseMm.yawDeg)}" />`
    );

    if (mod.jointType !== 'fixed') {
      lines.push(`    <axis xyz="${axisTuple}" />`);
      if (mod.jointType === 'revolute' || mod.jointType === 'prismatic') {
        lines.push(
          `    <limit lower="${fmtM(mod.jointLower)}" upper="${fmtM(mod.jointUpper)}" effort="${fmtM(mod.jointEffortNm)}" velocity="${fmtM(mod.jointVelocity)}" />`
        );
      } else {
        lines.push(
          `    <limit effort="${fmtM(mod.jointEffortNm)}" velocity="${fmtM(mod.jointVelocity)}" />`
        );
      }
    }
    lines.push(`  </joint>`);
  }

  lines.push(`</robot>`, ``);
  return {
    content: lines.join('\n'),
    linkCount: modules.length + 2,
    jointCount: modules.length + 1,
  };
}

export function triggerBlobDownload(data: BlobPart, mimeType: string, filename: string): void {
  const blob = new Blob([data], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function makeExportFilename(
  blueprint: CadBotBlueprint,
  scope: CadExportScope,
  selectedFeatureId: string,
  ext: 'stl' | 'step' | 'urdf' | 'json'
): string {
  const meta = BOT_ARCHETYPES[blueprint.archetype];
  const baseSlug = `${meta.code}-${blueprint.name}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const scopeSlug =
    scope === 'selected_part' && ext !== 'urdf'
      ? `-${selectedFeatureId.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
      : '';
  return `${baseSlug}${scopeSlug}.${ext}`;
}

