import * as THREE from 'three';
import type { FleetDigitalTwinSnapshot } from './fleetNetworkSimulator';
import {
  ALL_CULTIVATED_FIELDS,
  AQUACULTURE_FEED_SILO,
  AQUACULTURE_PONDS,
  CHARGING_STATION_BOUNDS,
  CONTROL_CENTER_BOUNDS,
  ESTATE_FIELD_BY_ID,
  ESTATE_FIELDS,
  ESTATE_HALF_X,
  ESTATE_HALF_Z,
  EstateFieldId,
  FARM_ROAD_SEGMENTS,
  FLOWER_GARDENS,
} from './worldLayout';

export interface ControlCenterHandle {
  group: THREE.Group;
  hitboxes: THREE.Mesh[];
  gatewayBeaconWorldPos: THREE.Vector3;
  update: (
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3 | null,
    inRoom: boolean,
    gatewayOnline: boolean,
    fleetSnap?: FleetDigitalTwinSnapshot | null,
    selectedBotId?: string | null
  ) => void;
  dispose: () => void;
}

interface LiveMonitorSurface {
  kind: 'fields' | 'fleet' | 'vision';
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  tex: THREE.CanvasTexture;
}

function createLiveMonitorSurface(
  kind: 'fields' | 'fleet' | 'vision',
  maxAnisotropy: number
): LiveMonitorSurface {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  const surface: LiveMonitorSurface = { kind, canvas, ctx, tex };
  drawMonitorFrame(surface, null, null);
  return surface;
}

function drawMonitorFrame(
  surface: LiveMonitorSurface,
  snap: FleetDigitalTwinSnapshot | null,
  selectedBotId: string | null
): void {
  const { kind, canvas, ctx, tex } = surface;
  const W = canvas.width;
  const H = canvas.height;

  ctx.fillStyle = '#071410';
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = '#1f5e46';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, W - 16, H - 16);

  ctx.fillStyle = '#0d261d';
  ctx.fillRect(10, 10, W - 20, 36);

  ctx.fillStyle = '#6ee7b7';
  ctx.font = 'bold 17px monospace';
  const totalCount = snap ? snap.total_devices : 26;
  const onlineCount = snap ? snap.online_devices : totalCount;
  const title =
    kind === 'fields'
      ? `FLEET ROAMING BOARD · ${onlineCount}/${totalCount} ONLINE`
      : kind === 'fleet'
      ? 'ESTATE + PONDS LIVE RADAR'
      : `BOT LINK · ${(selectedBotId ?? 'rover-01').toUpperCase()}`;
  ctx.fillText(title, 20, 34);

  const nodes = snap?.nodes ?? [];
  const shortZoneCode = (fid?: EstateFieldId): string => {
    if (fid && ESTATE_FIELD_BY_ID[fid]) return ESTATE_FIELD_BY_ID[fid].shortLabel;
    return 'N';
  };

  if (kind === 'fields') {
    // Compact live multi-role activity roster (2 columns x up to 13 rows = 26 units)
    const colW = 236;
    const slotCount = Math.min(26, Math.max(16, nodes.length || 26));
    const rowsPerCol = Math.ceil(slotCount / 2);
    const rowH = rowsPerCol > 10 ? 18 : 29;
    const gapY = rowsPerCol > 10 ? 2 : 3;
    const compact = rowsPerCol > 10;
    for (let i = 0; i < slotCount; i++) {
      const col = Math.floor(i / rowsPerCol);
      const row = i % rowsPerCol;
      const x = 18 + col * (colW + 8);
      const y = 50 + row * (rowH + gapY);
      const node = nodes[i];
      const role = node?.role ?? (i >= 12 ? 'surveillance' : 'weeding');
      const isScout = role === 'surveillance';
      const isPest = role === 'pest_control';
      const isWater = role === 'water_feeder';
      const isTransport = role === 'transport';
      const isSelected = node ? node.device_id === selectedBotId : i === 0;
      const sector = node
        ? isWater || isTransport
          ? node.payload.target_field_label.slice(0, 4).toUpperCase()
          : shortZoneCode(node.field_id)
        : ESTATE_FIELDS[i % ESTATE_FIELDS.length].shortLabel;
      const stateLabel = node ? node.payload.state : isScout ? 'SURV' : 'AUTO';
      const firing = node?.firing ?? false;
      const batt = node?.payload.battery_pct ?? 92;
      const workLabel = isScout
        ? `${node?.anomalies_detected ?? 0}f`
        : isPest
        ? `${node?.anomalies_detected ?? 0}p`
        : isWater
        ? `${Math.round(node?.payload.cargo_feed_kg ?? 0)}k`
        : isTransport
        ? `${node?.payload.feed_cycles_completed ?? 0}d`
        : `${node?.weeds_cleared ?? 0}w`;
      const unitCode = node?.device_id
        ? node.device_id
            .replace('rover-', 'R')
            .replace('scout-', 'S')
            .replace('pest-', 'P')
            .replace('aqua-', 'AQ')
            .replace('cargo-', 'CG')
        : isScout
        ? `S${String(i - 11).padStart(2, '0')}`
        : `R${String(i + 1).padStart(2, '0')}`;

      ctx.fillStyle = isSelected
        ? '#12362a'
        : isWater
        ? '#0a252a'
        : isTransport
        ? '#261b0b'
        : isScout
        ? '#0a222b'
        : isPest
        ? '#23132b'
        : '#0b1c15';
      ctx.fillRect(x, y, colW, rowH);
      ctx.strokeStyle = isSelected
        ? '#38bdf8'
        : isWater
        ? '#0d9488'
        : isTransport
        ? '#d97706'
        : isScout
        ? '#0891b2'
        : isPest
        ? '#a855f7'
        : firing
        ? '#f97316'
        : '#1b4737';
      ctx.lineWidth = isSelected ? 2 : 1;
      ctx.strokeRect(x, y, colW, rowH);

      ctx.fillStyle = isWater
        ? '#5eead4'
        : isTransport
        ? '#fcd34d'
        : isScout
        ? '#67e8f9'
        : isPest
        ? '#e9d5ff'
        : '#f8fafc';
      ctx.font = compact ? 'bold 9.5px monospace' : 'bold 11px monospace';
      ctx.fillText(`${unitCode}[${sector}]`, x + 5, y + 12);

      ctx.fillStyle =
        !node || node.online
          ? isWater
            ? '#2dd4bf'
            : isTransport
            ? '#fbbf24'
            : isScout
            ? '#22d3ee'
            : isPest
            ? '#c084fc'
            : firing
            ? '#fb923c'
            : node?.command_mode === 'manual'
            ? '#fbbf24'
            : '#34d399'
          : '#f87171';
      ctx.font = compact ? 'bold 9px monospace' : 'bold 10px monospace';
      ctx.fillText(`${stateLabel.slice(0, 7)}${firing ? '*' : ''}`, x + (compact ? 82 : 90), y + 12);

      if (!compact) {
        ctx.fillStyle = '#94a3b8';
        ctx.font = '10px monospace';
        const act = node?.activity ?? (isScout ? 'Surveying zone' : 'Auto weeding');
        ctx.fillText(act.slice(0, 22), x + 6, y + 24);
      }

      ctx.fillStyle = '#cbd5e1';
      ctx.font = compact ? '9px monospace' : '10px monospace';
      ctx.fillText(`${workLabel} ${batt}%`, x + (compact ? 168 : 174), y + (compact ? 12 : 24));
    }
  } else if (kind === 'fleet') {
    // Live scaled estate map showing all 16 cultivated crop fields, 3 outer ponds, central hub, and bots
    const cx = W * 0.5;
    const cy = 172;
    const mapHalfW = 205;
    const mapHalfH = 104;
    const toScreen = (wx: number, wz: number) => ({
      sx: cx + (wx / 46.5) * mapHalfW,
      sy: cy + ((wz - 2.0) / 40.5) * mapHalfH,
    });

    const fieldColors: Record<string, string> = {
      north: '#34d399',
      northeast: '#f59e0b',
      east: '#fb7185',
      southeast: '#c084fc',
      south: '#38bdf8',
      southwest: '#f43f5e',
      west: '#a3e635',
      northwest: '#bef264',
      far_north: '#84cc16',
      far_east: '#fb7185',
      far_south: '#fbbf24',
      far_west: '#f97316',
    };
    // Farm access roads
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.lineCap = 'round';
    for (const seg of FARM_ROAD_SEGMENTS) {
      const p1 = toScreen(seg.x1, seg.z1);
      const p2 = toScreen(seg.x2, seg.z2);
      ctx.lineWidth = Math.max(2, (seg.width / ESTATE_HALF_X) * mapHalfW);
      ctx.beginPath();
      ctx.moveTo(p1.sx, p1.sy);
      ctx.lineTo(p2.sx, p2.sy);
      ctx.stroke();
    }

    // Flower gardens
    for (const g of FLOWER_GARDENS) {
      const tl = toScreen(g.centerX - g.halfW, g.centerZ - g.halfD);
      const br = toScreen(g.centerX + g.halfW, g.centerZ + g.halfD);
      ctx.fillStyle = 'rgba(236, 72, 153, 0.28)';
      ctx.fillRect(tl.sx, tl.sy, br.sx - tl.sx, br.sy - tl.sy);
      ctx.strokeStyle = '#f472b6';
      ctx.lineWidth = 1;
      ctx.strokeRect(tl.sx, tl.sy, br.sx - tl.sx, br.sy - tl.sy);
    }

    // Cultivated crop fields
    for (const f of ALL_CULTIVATED_FIELDS) {
      const tl = toScreen(f.centerX - f.plotHalfW, f.centerZ - f.plotHalfD);
      const br = toScreen(f.centerX + f.plotHalfW, f.centerZ + f.plotHalfD);
      const col = fieldColors[f.id] ?? '#4ade80';
      ctx.fillStyle = 'rgba(20, 56, 40, 0.72)';
      ctx.fillRect(tl.sx, tl.sy, br.sx - tl.sx, br.sy - tl.sy);
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.25;
      ctx.strokeRect(tl.sx, tl.sy, br.sx - tl.sx, br.sy - tl.sy);
      ctx.fillStyle = col;
      ctx.font = 'bold 8.5px monospace';
      ctx.fillText(f.shortLabel.toUpperCase(), tl.sx + 3, tl.sy + 10);
    }

    // Solar Bot Charging Station pad
    const chgTl = toScreen(
      CHARGING_STATION_BOUNDS.centerX - CHARGING_STATION_BOUNDS.halfW,
      CHARGING_STATION_BOUNDS.centerZ - CHARGING_STATION_BOUNDS.halfD
    );
    const chgBr = toScreen(
      CHARGING_STATION_BOUNDS.centerX + CHARGING_STATION_BOUNDS.halfW,
      CHARGING_STATION_BOUNDS.centerZ + CHARGING_STATION_BOUNDS.halfD
    );
    ctx.fillStyle = 'rgba(16, 185, 129, 0.35)';
    ctx.fillRect(chgTl.sx, chgTl.sy, chgBr.sx - chgTl.sx, chgBr.sy - chgTl.sy);
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(chgTl.sx, chgTl.sy, chgBr.sx - chgTl.sx, chgBr.sy - chgTl.sy);
    ctx.fillStyle = '#a7f3d0';
    ctx.font = 'bold 8px monospace';
    ctx.fillText('CHG', chgTl.sx + 4, chgTl.sy + 10);

    // Outer Aquaculture Fish Ponds & Feed Silo
    for (const p of AQUACULTURE_PONDS) {
      const tl = toScreen(p.centerX - p.halfW, p.centerZ - p.halfD);
      const br = toScreen(p.centerX + p.halfW, p.centerZ + p.halfD);
      ctx.fillStyle = 'rgba(6, 182, 212, 0.25)';
      ctx.fillRect(tl.sx, tl.sy, br.sx - tl.sx, br.sy - tl.sy);
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 1.25;
      ctx.strokeRect(tl.sx, tl.sy, br.sx - tl.sx, br.sy - tl.sy);
      ctx.fillStyle = '#67e8f9';
      ctx.font = 'bold 7.5px monospace';
      ctx.fillText(p.shortLabel.toUpperCase(), tl.sx + 2, tl.sy + 9);
    }
    const siloPt = toScreen(AQUACULTURE_FEED_SILO.centerX, AQUACULTURE_FEED_SILO.centerZ);
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(siloPt.sx, siloPt.sy, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Central Control Center square
    ctx.fillStyle = '#10b981';
    ctx.fillRect(cx - 10, cy - 8, 20, 16);
    ctx.fillStyle = '#ecfdf5';
    ctx.font = 'bold 9px monospace';
    ctx.fillText('HUB', cx - 8, cy + 3);

    // Live bot positions & LoRa link lines
    nodes.forEach((node, idx) => {
      const wp = node.payload.world_pose;
      const p = toScreen(wp.x_m, wp.z_m);
      const col = !node.online
        ? '#ef4444'
        : node.payload.state === 'CHARGING'
        ? '#10b981'
        : node.role === 'water_feeder'
        ? '#06b6d4'
        : node.role === 'transport'
        ? '#f59e0b'
        : node.role === 'surveillance'
        ? '#22d3ee'
        : node.command_mode === 'manual'
        ? '#fbbf24'
        : node.firing
        ? '#f97316'
        : fieldColors[node.field_id] ?? '#34d399';

      ctx.strokeStyle = node.online ? 'rgba(52, 211, 153, 0.35)' : 'rgba(239, 68, 68, 0.3)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(p.sx, p.sy);
      ctx.stroke();

      if (node.device_id === selectedBotId) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, 9.5, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(p.sx, p.sy, 4.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 10px monospace';
      const tag = node.device_id.startsWith('scout-')
        ? node.device_id.replace('scout-', 'S')
        : node.device_id.startsWith('pest-')
        ? node.device_id.replace('pest-', 'P')
        : node.device_id.startsWith('aqua-')
        ? node.device_id.replace('aqua-', 'A')
        : node.device_id.startsWith('cargo-')
        ? node.device_id.replace('cargo-', 'T')
        : `${idx + 1}`;
      ctx.fillText(tag, p.sx + 6, p.sy + 3);
    });
  } else {
    // Detailed live telemetry card for whichever bot is currently selected
    const activeNode =
      nodes.find((n) => n.device_id === selectedBotId) ?? nodes[0] ?? null;

    ctx.fillStyle = '#0c1f18';
    ctx.fillRect(20, 58, 260, 240);
    ctx.strokeStyle = '#1e5240';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(20, 58, 260, 240);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 18px monospace';
    ctx.fillText((activeNode?.device_id ?? 'rover-01').toUpperCase(), 34, 88);

    ctx.fillStyle = activeNode?.firing ? '#fb923c' : '#34d399';
    ctx.font = 'bold 13px monospace';
    ctx.fillText(activeNode?.activity ?? 'Supervisory auto-weed', 34, 114);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '13px monospace';
    const fieldLabel = (activeNode?.field_id ?? 'north').toUpperCase();
    const cmdMode = (activeNode?.command_mode ?? 'auto').toUpperCase();
    const toolLabel = (activeNode?.tool ?? 'flame').toUpperCase();
    const weeds = activeNode?.weeds_cleared ?? 0;
    const batt = activeNode?.payload.battery_pct ?? 95;
    ctx.fillText(`SECTOR:  ${fieldLabel}`, 34, 148);
    ctx.fillText(`MODE:    ${cmdMode}`, 34, 172);
    ctx.fillText(`TOOL:    ${toolLabel} ${activeNode?.firing ? '[FIRING]' : '[ARMED]'}`, 34, 196);
    ctx.fillText(`WEEDS:   ${weeds} CLEARED`, 34, 220);
    ctx.fillText(`BATTERY: ${batt}%`, 34, 244);
    const fc = activeNode?.payload.farm_coords_m ?? { x: 1000, y: 250 };
    ctx.fillText(`FARM XY: ${fc.x}m, ${fc.y}m`, 34, 268);

    // Side LoRa link & security box
    ctx.fillStyle = '#0c1f18';
    ctx.fillRect(296, 58, 196, 240);
    ctx.strokeStyle = '#1e5240';
    ctx.strokeRect(296, 58, 196, 240);

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('E22-900T22S RADIO', 310, 86);

    const rssi = activeNode?.payload.rssi_dbm ?? -62;
    const snr = activeNode?.payload.snr_db ?? 12.4;
    const link = activeNode?.link_mode ?? 'direct';
    const rtt = snap?.teleop.last_rtt_ms ?? 45;

    ctx.fillStyle = activeNode?.online !== false ? '#34d399' : '#f87171';
    ctx.font = '13px monospace';
    ctx.fillText(`LINK:  ${link.toUpperCase()}`, 310, 118);
    ctx.fillText(`RSSI:  ${rssi} dBm`, 310, 144);
    ctx.fillText(`SNR:   ${snr} dB`, 310, 170);
    ctx.fillStyle = rtt <= 150 ? '#38bdf8' : '#fbbf24';
    ctx.fillText(`RTT:   ${rtt} ms`, 310, 198);
    ctx.fillStyle = '#fbbf24';
    ctx.fillText(`HOPS:  ${activeNode?.hop_count ?? 1}`, 310, 226);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '11px monospace';
    ctx.fillText('AES-256-GCM OK', 310, 260);
    ctx.fillText('INDEPENDENT CMD READY', 310, 280);
  }

  tex.needsUpdate = true;
}

function makeFloorTileTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#24302c';
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
  ctx.lineWidth = 2;
  const step = 64;
  for (let i = 0; i <= 512; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2.5);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function makeSignTexture(label: string, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0f241c';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#34d399';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 500, 116);
  ctx.fillStyle = '#ecfdf5';
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 256, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function buildControlCenter(renderer: THREE.WebGLRenderer): ControlCenterHandle {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const hitboxes: THREE.Mesh[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };

  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const group = new THREE.Group();
  group.name = 'CentralControlCenter';

  const { halfW, halfD, height, doorHalfW, courtyardHalfW, courtyardHalfD } = CONTROL_CENTER_BOUNDS;

  // 1. Courtyard Stone Terrace + 4 Radiating Walkways to North, East, South, West Fields
  const courtyardMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8b867b,
      roughness: 0.9,
      metalness: 0.04,
    })
  );
  const courtyard = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(courtyardHalfW * 2, 0.032, courtyardHalfD * 2)),
    courtyardMat
  );
  courtyard.position.set(0, 0.016, 0);
  courtyard.receiveShadow = true;
  group.add(courtyard);

  const walkwayMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xa49985,
      roughness: 0.92,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  // Structured agricultural farm track network connecting Control Center & all 16 crop fields
  for (const seg of FARM_ROAD_SEGMENTS) {
    const dx = seg.x2 - seg.x1;
    const dz = seg.z2 - seg.z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.05) continue;
    const roadGeo = trackGeo(new THREE.BoxGeometry(seg.width, 0.022, len));
    const roadMesh = new THREE.Mesh(roadGeo, walkwayMat);
    roadMesh.position.set((seg.x1 + seg.x2) * 0.5, 0.011, (seg.z1 + seg.z2) * 0.5);
    roadMesh.rotation.y = Math.atan2(dx, dz);
    roadMesh.receiveShadow = true;
    group.add(roadMesh);
  }

  // 2. Interior Tiled Concrete Slab Floor
  const floorTex = trackTex(makeFloorTileTexture(maxAniso));
  const floorMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.58,
      metalness: 0.14,
    })
  );
  const interiorFloor = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(halfW * 2, 0.04, halfD * 2)),
    floorMat
  );
  interiorFloor.position.set(0, 0.045, 0);
  interiorFloor.receiveShadow = true;
  group.add(interiorFloor);

  // Glowing entry welcome pad at South doorway
  const entryPadMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.55,
    })
  );
  const entryPad = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.05, 0.42)), entryPadMat);
  entryPad.rotation.x = -Math.PI / 2;
  entryPad.position.set(0, 0.068, halfD + 0.25);
  group.add(entryPad);

  // 3. Structural Steel Columns & Architectural Timber Beams
  const steelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.32, metalness: 0.78 })
  );
  const timberMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x7c5836, roughness: 0.68, metalness: 0.05 })
  );
  const lowWallMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x2b3b35, roughness: 0.75, metalness: 0.12 })
  );

  const colGeo = trackGeo(new THREE.BoxGeometry(0.11, height, 0.11));
  const colPositions: [number, number][] = [
    [-halfW + 0.06, -halfD + 0.06],
    [halfW - 0.06, -halfD + 0.06],
    [-halfW + 0.06, halfD - 0.06],
    [halfW - 0.06, halfD - 0.06],
    [-doorHalfW - 0.05, halfD - 0.06],
    [doorHalfW + 0.05, halfD - 0.06],
  ];
  for (const [cx, cz] of colPositions) {
    const col = new THREE.Mesh(colGeo, steelMat);
    col.position.set(cx, 0.06 + height / 2, cz);
    col.castShadow = true;
    col.receiveShadow = true;
    group.add(col);
  }

  // Low knee walls around perimeter (except doorway) + panoramic glass windows above
  const glassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xa7f3d0,
      roughness: 0.08,
      metalness: 0.05,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );

  // North wall (low base + panoramic glass)
  const northKnee = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(halfW * 2 - 0.12, 0.42, 0.09)),
    lowWallMat
  );
  northKnee.position.set(0, 0.27, -halfD + 0.05);
  const northGlass = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(halfW * 2 - 0.2, height - 0.48, 0.025)),
    glassMat
  );
  northGlass.position.set(0, 0.48 + (height - 0.48) / 2, -halfD + 0.05);
  northGlass.renderOrder = 4;
  group.add(northKnee, northGlass);

  // East & West walls (low base + panoramic glass)
  const sideKneeGeo = trackGeo(new THREE.BoxGeometry(0.09, 0.42, halfD * 2 - 0.12));
  const sideGlassGeo = trackGeo(new THREE.BoxGeometry(0.025, height - 0.48, halfD * 2 - 0.2));
  for (const sx of [-1, 1]) {
    const knee = new THREE.Mesh(sideKneeGeo, lowWallMat);
    knee.position.set(sx * (halfW - 0.05), 0.27, 0);
    const glass = new THREE.Mesh(sideGlassGeo, glassMat);
    glass.position.set(sx * (halfW - 0.05), 0.48 + (height - 0.48) / 2, 0);
    glass.renderOrder = 4;
    group.add(knee, glass);
  }

  // South wall flanks on either side of the open doorway
  const flankWidth = halfW - doorHalfW - 0.08;
  const flankKneeGeo = trackGeo(new THREE.BoxGeometry(flankWidth, 0.42, 0.09));
  const flankGlassGeo = trackGeo(new THREE.BoxGeometry(flankWidth - 0.06, height - 0.48, 0.025));
  for (const sx of [-1, 1]) {
    const cx = sx * (doorHalfW + flankWidth / 2 + 0.04);
    const knee = new THREE.Mesh(flankKneeGeo, lowWallMat);
    knee.position.set(cx, 0.27, halfD - 0.05);
    const glass = new THREE.Mesh(flankGlassGeo, glassMat);
    glass.position.set(cx, 0.48 + (height - 0.48) / 2, halfD - 0.05);
    glass.renderOrder = 4;
    group.add(knee, glass);
  }

  // Door header beam + glowing CONTROL CENTER sign above South entrance
  const doorHeader = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(doorHalfW * 2 + 0.2, 0.26, 0.14)),
    steelMat
  );
  doorHeader.position.set(0, height - 0.08, halfD - 0.05);
  group.add(doorHeader);

  const signTex = trackTex(makeSignTexture('FLEET CONTROL CENTER', maxAniso));
  const signMesh = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.55, 0.34)),
    trackMat(new THREE.MeshBasicMaterial({ map: signTex }))
  );
  signMesh.position.set(0, height + 0.18, halfD + 0.09);
  group.add(signMesh);

  // Twin Animated Sliding Glass Doors
  const doorFrameMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.72 })
  );
  const doorGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x6ee7b7,
      roughness: 0.1,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    })
  );
  const makeDoorLeaf = (sign: -1 | 1) => {
    const leaf = new THREE.Group();
    const pane = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(doorHalfW, height - 0.3, 0.025)),
      doorGlassMat
    );
    pane.position.y = (height - 0.3) / 2 + 0.06;
    pane.renderOrder = 5;
    const edgeBar = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.04, height - 0.28, 0.04)),
      doorFrameMat
    );
    edgeBar.position.set(-sign * (doorHalfW / 2 - 0.02), (height - 0.28) / 2 + 0.06, 0);
    leaf.add(pane, edgeBar);
    leaf.position.set(sign * (doorHalfW / 2), 0, halfD - 0.05);
    return leaf;
  };
  const doorLeft = makeDoorLeaf(-1);
  const doorRight = makeDoorLeaf(1);
  group.add(doorLeft, doorRight);

  // 4. Overhanging Roof + Angled Solar Panels + Rooftop LoRa Gateway Mast
  const roofDeck = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(halfW * 2 + 0.45, 0.12, halfD * 2 + 0.45)),
    timberMat
  );
  roofDeck.position.set(0, height + 0.09, 0);
  roofDeck.castShadow = true;
  roofDeck.receiveShadow = true;
  group.add(roofDeck);

  const roofTrim = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(halfW * 2 + 0.5, 0.06, halfD * 2 + 0.5)),
    steelMat
  );
  roofTrim.position.set(0, height + 0.15, 0);
  group.add(roofTrim);

  // Rooftop photovoltaic arrays
  const solarMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x0f2544, roughness: 0.22, metalness: 0.65 })
  );
  const solarGeo = trackGeo(new THREE.BoxGeometry(1.15, 0.03, 0.72));
  for (const sx of [-0.92, 0.92]) {
    const panel = new THREE.Mesh(solarGeo, solarMat);
    panel.position.set(sx, height + 0.24, -0.35);
    panel.rotation.x = 0.18;
    group.add(panel);
  }

  // Rooftop LoRa Gateway Mast & Beacon (Central Anchor)
  const mastBase = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.12, 0.16, 0.1, 14)),
    steelMat
  );
  mastBase.position.set(0, height + 0.22, 0);
  const mastPole = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.025, 0.038, 1.05, 10)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.3, metalness: 0.8 }))
  );
  mastPole.position.set(0, height + 0.75, 0);
  const dishRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.14, 0.014, 8, 24)),
    steelMat
  );
  dishRing.rotation.x = Math.PI / 2;
  dishRing.position.set(0, height + 1.12, 0);
  const gwBeaconMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x34d399 }));
  const gwBeacon = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.065, 14, 12)), gwBeaconMat);
  gwBeacon.position.set(0, height + 1.32, 0);
  group.add(mastBase, mastPole, dishRing, gwBeacon);

  // 5. Walk-In Room Interior: Command Desk, 3 Live Telemetry Monitors, Swivel Chair, LoRa Rack, Ceiling Light
  const deskMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1e2925, roughness: 0.45, metalness: 0.22 })
  );
  const deskTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.15, 0.055, 0.66)), deskMat);
  deskTop.position.set(0, 0.76, -0.62);
  deskTop.castShadow = true;
  deskTop.receiveShadow = true;
  group.add(deskTop);

  for (const dx of [-0.92, 0.92]) {
    const leg = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.72, 0.48)), steelMat);
    leg.position.set(dx, 0.4, -0.62);
    group.add(leg);
  }

  // 3 Live Telemetry Monitors on Command Desk
  const monKinds: Array<['fields' | 'fleet' | 'vision', number, number, number]> = [
    ['fields', -0.64, -0.64, 0.24],
    ['fleet', 0, -0.71, 0],
    ['vision', 0.64, -0.64, -0.24],
  ];
  const monitorSurfaces: LiveMonitorSurface[] = [];
  for (const [kind, mx, mz, ry] of monKinds) {
    const monGroup = new THREE.Group();
    monGroup.position.set(mx, 1.02, mz);
    monGroup.rotation.y = ry;
    const frame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.6, 0.37, 0.025)), steelMat);
    const surface = createLiveMonitorSurface(kind, maxAniso);
    trackTex(surface.tex);
    monitorSurfaces.push(surface);
    const screen = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.56, 0.33)),
      trackMat(new THREE.MeshBasicMaterial({ map: surface.tex }))
    );
    screen.position.z = 0.015;
    const stand = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.018, 0.026, 0.22, 8)), steelMat);
    stand.position.y = -0.2;
    monGroup.add(frame, screen, stand);
    group.add(monGroup);
  }

  // Operator Swivel Chair
  const chairGroup = new THREE.Group();
  chairGroup.position.set(0, 0.065, -0.02);
  const chairMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x164e3f, roughness: 0.65, metalness: 0.1 })
  );
  const chairBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.2, 0.24, 0.05, 10)), steelMat);
  chairBase.position.y = 0.025;
  const chairStem = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.03, 0.03, 0.36, 8)), steelMat);
  chairStem.position.y = 0.22;
  const chairSeat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 0.06, 0.42)), chairMat);
  chairSeat.position.y = 0.42;
  const chairBack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.4, 0.46, 0.06)), chairMat);
  chairBack.position.set(0, 0.66, 0.18);
  chairGroup.add(chairBase, chairStem, chairSeat, chairBack);
  group.add(chairGroup);

  // Corner Server & LoRa Gateway Rack
  const rack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 1.48, 0.42)), steelMat);
  rack.position.set(-1.55, 0.8, -1.04);
  rack.castShadow = true;
  group.add(rack);
  const rackStripMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x34d399 }));
  for (let i = 0; i < 4; i++) {
    const strip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.02, 0.02)), rackStripMat);
    strip.position.set(-1.55, 0.42 + i * 0.28, -0.82);
    group.add(strip);
  }

  // Interior Warm Ceiling Panel & Light
  const ceilingFixture = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.55, 0.03, 0.48)),
    trackMat(new THREE.MeshBasicMaterial({ color: 0xe6fff5 }))
  );
  ceilingFixture.position.set(0, height - 0.01, -0.15);
  group.add(ceilingFixture);

  const roomLight = new THREE.PointLight(0xd1fae5, 1.8, 7.5, 1.6);
  roomLight.position.set(0, height - 0.22, -0.1);
  group.add(roomLight);

  // 6. Field Directional Signposts around the Courtyard pointing toward surrounding zones
  const postMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5, metalness: 0.6 }));
  const signLabels: Partial<Record<EstateFieldId, string>> = {
    north: 'NORTH · TOMATO',
    northeast: 'NE · MARIGOLD',
    east: 'EAST · CHILI',
    southeast: 'SE · EGGPLANT',
    south: 'SOUTH · CABBAGE',
    southwest: 'SW · STRAWBERRY',
    west: 'WEST · CORN',
    northwest: 'NW · LETTUCE',
  };
  for (const field of ESTATE_FIELDS) {
    const labelText = signLabels[field.id];
    if (!labelText) continue;
    const dist = Math.hypot(field.centerX, field.centerZ);
    const ux = field.centerX / Math.max(0.01, dist);
    const uz = field.centerZ / Math.max(0.01, dist);
    const sx = ux * 3.15;
    const sz = uz * 2.75;
    const ry = Math.atan2(-ux, -uz);

    const sg = new THREE.Group();
    sg.position.set(sx, 0, sz);
    sg.rotation.y = ry;
    const pole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.02, 0.024, 0.68, 8)), postMat);
    pole.position.y = 0.34;
    const boardTex = trackTex(makeSignTexture(labelText, maxAniso));
    const board = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.84, 0.2, 0.025)),
      trackMat(new THREE.MeshBasicMaterial({ map: boardTex }))
    );
    board.position.y = 0.62;
    sg.add(pole, board);
    group.add(sg);
  }

  // Clickable invisible hitbox for entering the Control Center by clicking it in 3D
  const clickBox = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(halfW * 2, height + 0.3, halfD * 2)),
    trackMat(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }))
  );
  clickBox.position.set(0, (height + 0.3) / 2, 0);
  clickBox.userData.controlCenter = true;
  group.add(clickBox);
  hitboxes.push(clickBox);

  let doorOpenAlpha = 0;
  let monitorRefreshAcc = 0.25;

  return {
    group,
    hitboxes,
    gatewayBeaconWorldPos: new THREE.Vector3(0, height + 1.32, 0),
    update(dt, elapsed, playerPos, inRoom, gatewayOnline, fleetSnap, selectedBotId) {
      const playerNearDoor =
        playerPos !== null &&
        Math.abs(playerPos.x) < 1.5 &&
        playerPos.z > -1.45 &&
        playerPos.z < halfD + 1.85;
      const shouldOpen = inRoom || playerNearDoor;
      doorOpenAlpha = THREE.MathUtils.damp(doorOpenAlpha, shouldOpen ? 1 : 0, 7.5, dt);
      const slideDist = doorOpenAlpha * 0.62;
      doorLeft.position.x = -(doorHalfW / 2) - slideDist;
      doorRight.position.x = doorHalfW / 2 + slideDist;

      gwBeaconMat.color.setHex(gatewayOnline ? 0x34d399 : 0xef4444);
      const pulse = 1 + Math.sin(elapsed * 3.2) * 0.12;
      gwBeacon.scale.setScalar(pulse);
      entryPadMat.opacity = shouldOpen ? 0.8 : 0.42 + Math.sin(elapsed * 2.4) * 0.12;

      if (fleetSnap) {
        monitorRefreshAcc += dt;
        const interval = inRoom ? 0.18 : 0.65;
        if (monitorRefreshAcc >= interval) {
          monitorRefreshAcc = 0;
          for (const surface of monitorSurfaces) {
            drawMonitorFrame(surface, fleetSnap, selectedBotId ?? null);
          }
        }
      }
    },
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
