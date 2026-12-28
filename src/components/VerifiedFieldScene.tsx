import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { GRID_CELL_SIZE_M, SNAP_GRID_PART_CATALOG } from '../game/snapGridBuilderEngine';
import type { VerifiedField } from '../game/verifiedField';
import { CROP_FIELD_BY_ID } from '../game/fieldTypesCatalog';
import { FIELD_ROW_Z } from '../game/fieldGeometry';

export function VerifiedFieldScene({ field, onUnavailable }: { field: VerifiedField; onUnavailable: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const unavailable = useRef(onUnavailable);
  unavailable.current = onUnavailable;

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power' }); }
    catch { unavailable.current(); return; }
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xcde5e5);
    scene.fog = new THREE.Fog(0xcde5e5, 7, 18);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
    element.appendChild(renderer.domElement);
    const camera = new THREE.PerspectiveCamera(42, 1, 0.05, 30);
    scene.add(new THREE.HemisphereLight(0xeafcff, 0x88694b, 2.1));
    const sun = new THREE.DirectionalLight(0xffedcf, 2.3);
    sun.position.set(3, 6, 4); scene.add(sun);
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    const geometry = <T extends THREE.BufferGeometry>(g: T): T => { geometries.add(g); return g; };
    const material = (color: number, roughness = 0.85) => {
      const m = new THREE.MeshStandardMaterial({ color, roughness }); materials.add(m); return m;
    };
    const box = geometry(new THREE.BoxGeometry(1, 1, 1));
    const sphere = geometry(new THREE.IcosahedronGeometry(1, 1));
    const cylinder = geometry(new THREE.CylinderGeometry(1, 1, 1, 12));
    const soil = material(0x956946), ridge = material(0x765038), grass = material(0x709754);
    const leaf = material(0x4b973e), lightLeaf = material(0x7bbf53), fruit = material(CROP_FIELD_BY_ID[field.cropId].cropAccentHex);
    const damaged = material(0xd64b37), weedMat = material(0xc5a52e), wood = material(0xa67747);
    const steel = material(0x263740, 0.45), rubber = material(0x182329), accent = material(0x21afaa, 0.35);
    const purple = material(0xa86ce2);
    const shadow = material(0x65472f), blade = material(0x659044), highlight = material(0xffc861);
    function mesh(g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D, x: number, y: number, z: number, sx: number, sy: number, sz: number) {
      const obj = new THREE.Mesh(g, m); obj.position.set(x, y, z); obj.scale.set(sx, sy, sz); parent.add(obj); return obj;
    }
    mesh(box, grass, scene, 0, -0.12, 0, 5.5, 0.12, 4.5);
    mesh(box, soil, scene, 0, -0.035, 0, 3.3, 0.07, 2.4);
    for (const z of FIELD_ROW_Z) mesh(box, ridge, scene, 0, 0.008, z, 2.85, 0.025, 0.16);
    for (const z of FIELD_ROW_Z) for (const side of [-1, 1]) {
      mesh(box, soil, scene, 0, 0.022, z + side * 0.071, 2.82, 0.006, 0.012);
    }
    const tufts = new THREE.InstancedMesh(sphere, blade, 180);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 180; i++) {
      const x = Math.sin(i * 17.31) * 2.65, z = Math.cos(i * 9.73) * 2.15;
      const outside = Math.abs(x) > 1.72 || Math.abs(z) > 1.3;
      dummy.position.set(x, -0.045, z); dummy.rotation.set(0, i * 1.7, 0);
      dummy.scale.set(outside ? 0.018 : 0, outside ? 0.055 : 0, outside ? 0.018 : 0);
      dummy.updateMatrix(); tufts.setMatrixAt(i, dummy.matrix);
    }
    scene.add(tufts);
    for (const z of [-1.22, 1.22]) {
      mesh(box, wood, scene, 0, 0.075, z, 3.4, 0.018, 0.025);
      for (let x = -1.65; x <= 1.66; x += 0.3) mesh(box, wood, scene, x, 0.055, z, 0.025, 0.2, 0.025);
    }
    const crops = field.engine.crops.map(c => {
      const group = new THREE.Group(); group.position.set(c.x, 0.02, c.z); scene.add(group);
      mesh(cylinder, shadow, group, 0, 0.001, 0, 0.067, 0.004, 0.057);
      mesh(cylinder, leaf, group, 0, 0.045, 0, 0.008, 0.09, 0.008);
      for (let j = 0; j < 4; j++) {
        const angle = j * Math.PI / 2 + c.id * 0.7;
        const foliage = mesh(sphere, j % 2 ? leaf : lightLeaf, group, Math.cos(angle) * 0.035, 0.077 + j * 0.008, Math.sin(angle) * 0.035, 0.042, 0.015, 0.022);
        foliage.rotation.y = -angle; foliage.rotation.z = 0.22;
      }
      mesh(sphere, fruit, group, -0.029, 0.055, 0.026, 0.02, 0.02, 0.02);
      mesh(sphere, fruit, group, 0.025, 0.062, -0.028, 0.018, 0.018, 0.018);
      return group;
    });
    const weeds = field.engine.weeds.map(w => {
      const group = new THREE.Group(); group.position.set(w.x, 0.02, w.z); scene.add(group);
      mesh(sphere, weedMat, group, 0, 0.035, 0, 0.018, 0.05, 0.018);
      const frond = mesh(sphere, weedMat, group, 0.021, 0.025, 0, 0.012, 0.036, 0.012); frond.rotation.z = -0.55;
      return group;
    });
    for (const o of field.engine.obstacles) {
      if (!o.active) continue;
      if (o.kind === 'mud') mesh(cylinder, ridge, scene, o.x, 0.008, o.z, o.radius, 0.012, o.radius);
      else mesh(box, wood, scene, o.x, o.radius * 0.7, o.z, o.radius * 1.5, o.radius * 1.4, o.radius * 1.5);
    }
    const targets = field.patrolTargets.map(t => mesh(sphere, purple, scene, t.x, 0.08, t.z, 0.07, 0.08, 0.07));
    const rover = new THREE.Group(); scene.add(rover);
    if (field.robot) {
      const blocks = field.robot.blocks;
      const wheels = blocks.filter(b => ['field_wheel_std','mud_cleat_wheel','heavy_track_pod'].includes(b.partId));
      const centerX = (Math.min(...wheels.map(b => b.gx)) + Math.max(...wheels.map(b => b.gx))) / 2;
      const centerZ = (Math.min(...wheels.map(b => b.gz)) + Math.max(...wheels.map(b => b.gz))) / 2;
      const cell = GRID_CELL_SIZE_M / 4;
      for (const block of blocks) {
        const spec = SNAP_GRID_PART_CATALOG[block.partId];
        const color = material(Number.parseInt(spec.colorHex.slice(1),16));
        const x = (block.gz-centerZ)*cell, z = (block.gx-centerX)*cell, y = (block.gy+.5)*cell;
        if (wheels.includes(block)) {
          const wheel = mesh(cylinder, rubber, rover, x, y, z, (spec.wheelRadiusM ?? .16)/4, cell*.48, (spec.wheelRadiusM ?? .16)/4);
          wheel.rotation.x = Math.PI/2;
          const hub = mesh(cylinder, color, rover, x, y, z, cell*.20, cell*.52, cell*.20);
          hub.rotation.x = Math.PI/2;
        } else {
          const dims = spec.dimensionsCells;
          const obj = mesh(box, color, rover, x, y, z, cell*dims[2]*.94, cell*dims[1]*.94, cell*dims[0]*.94);
          obj.rotation.y = block.rotY90*Math.PI/2;
        }
      }
    } else {
      mesh(box, rubber, rover, 0, 0.065, 0, 0.28, 0.05, 0.19);
      mesh(box, steel, rover, 0, 0.11, 0, 0.24, 0.065, 0.16);
      mesh(box, accent, rover, -0.025, 0.15, 0, 0.13, 0.035, 0.12);
      mesh(box, accent, rover, 0.13, 0.11, 0, 0.045, 0.035, 0.09);
      mesh(box, steel, rover, -0.07, 0.19, 0, 0.018, 0.09, 0.018);
      mesh(box, accent, rover, -0.07, 0.235, 0, 0.065, 0.035, 0.055);
      mesh(sphere, highlight, rover, -0.032, 0.235, 0, 0.012, 0.012, 0.012);
      for (const x of [-0.09, 0.09]) for (const z of [-0.105, 0.105]) {
        const wheel = mesh(cylinder, rubber, rover, x, 0.06, z, 0.055, 0.035, 0.055);
        wheel.rotation.x = Math.PI / 2;
      }
    }
    let azimuth = 0.65, elevation = 0.85, distance = 3.7, pointer: number | null = null, px = 0, py = 0;
    const down = (e: PointerEvent) => { pointer = e.pointerId; px = e.clientX; py = e.clientY; renderer.domElement.setPointerCapture(e.pointerId); };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== pointer) return;
      azimuth -= (e.clientX - px) * 0.008; elevation = Math.max(0.3, Math.min(1.35, elevation + (e.clientY - py) * 0.006));
      px = e.clientX; py = e.clientY;
    };
    const up = () => { pointer = null; };
    const wheel = (e: WheelEvent) => { e.preventDefault(); distance = Math.max(2.8, Math.min(8, distance + e.deltaY * 0.004)); };
    const canvas = renderer.domElement;
    const contextLost = (event: Event) => { event.preventDefault(); unavailable.current(); };
    canvas.style.touchAction = 'none';
    canvas.addEventListener('webglcontextlost', contextLost);
    canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('wheel', wheel, { passive: false });
    const resize = () => {
      const width = Math.max(1, element.clientWidth), height = Math.max(1, element.clientHeight);
      camera.aspect = width / height; camera.updateProjectionMatrix(); renderer.setSize(width, height);
    };
    const observer = new ResizeObserver(resize); observer.observe(element); resize();
    let frame = 0, last = 0;
    const render = (now: number) => {
      frame = requestAnimationFrame(render);
      if (now - last < 32 || document.hidden) return;
      last = now;
      const e = field.engine;
      rover.position.set(e.x, 0.025, e.z); rover.rotation.y = e.headingRad;
      crops.forEach((group, i) => { if (e.crops[i].damaged) group.traverse(obj => { if (obj instanceof THREE.Mesh) obj.material = damaged; }); });
      weeds.forEach((group, i) => { group.visible = !e.weeds[i].eliminated; });
      targets.forEach((obj, i) => { obj.visible = !field.patrolTargets[i].deterred; });
      camera.position.set(Math.sin(azimuth) * Math.cos(elevation) * distance, Math.sin(elevation) * distance, Math.cos(azimuth) * Math.cos(elevation) * distance);
      camera.lookAt(0, 0, 0); renderer.render(scene, camera);
    };
    frame = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(frame); observer.disconnect();
      canvas.removeEventListener('pointerdown', down); canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('webglcontextlost', contextLost);
      canvas.removeEventListener('pointerup', up); canvas.removeEventListener('pointercancel', up); canvas.removeEventListener('wheel', wheel);
      geometries.forEach(g => g.dispose()); materials.forEach(m => m.dispose()); renderer.dispose(); canvas.remove();
    };
  }, [field]);
  return <div ref={host} className="h-[min(52vh,420px)] w-full overflow-hidden rounded-lg bg-[#cde5e5]" role="img" aria-label="Interactive 3D field. Drag to orbit the camera." />;
}
