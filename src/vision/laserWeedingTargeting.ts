import { FoliageBlob } from './cropRowVision';

export type WeedSpeciesProfile =
  | 'seedling_soft'
  | 'broadleaf_mature'
  | 'fibrous_invasive';

export type WeedMorphologyClass =
  | 'Broadleaf Rosette'
  | 'Creeping Sedge'
  | 'Dense Shoot Cluster'
  | 'Emergent Sprout';

export interface LaserWeedingConfig {
  diodePowerW: number; // 25..150 W
  beamSpotMm: number; // 1.5..6.0 mm
  speciesProfile: WeedSpeciesProfile;
  thermalSafetyFactor: number; // 1.0..1.5
}

export const DEFAULT_LASER_CONFIG: LaserWeedingConfig = {
  diodePowerW: 62,
  beamSpotMm: 3.0,
  speciesProfile: 'broadleaf_mature',
  thermalSafetyFactor: 1.15,
};

export interface StemReticleTarget {
  stemIndex: number;
  normX: number; // 0..1 within frame
  normY: number; // 0..1 within frame
  groundMm: [number, number];
  stemDiameterMm: number;
  joules: number;
  pulseMs: number;
}

export interface InvasiveClusterTarget {
  blobId: number;
  priorityRank: number;
  bbox: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  centerX: number;
  centerY: number;
  groundMm: [number, number];
  groundAreaMm2: number;
  pixelArea: number;
  confidence: number;
  meanExg: number;
  elongation: number;
  morphologyClass: WeedMorphologyClass;
  estimatedStems: number;
  avgStemDiameterMm: number;
  joulesPerStem: number;
  totalClusterJoules: number;
  pulseMsPerStem: number;
  totalClusterDwellMs: number;
  stems: StemReticleTarget[];
}

export interface LaserTargetingFrameSummary {
  clusters: InvasiveClusterTarget[];
  cropSafeZones: FoliageBlob[];
  totalClusters: number;
  totalStems: number;
  avgJoulesPerStem: number;
  minJoulesPerStem: number;
  maxJoulesPerStem: number;
  totalFrameJoules: number;
  totalEnergyWh: number;
  totalDwellMs: number;
  scanPathDistanceMm: number;
}

const SPECIES_PHYSICS: Record<
  WeedSpeciesProfile,
  {
    label: string;
    criticalFluenceJPerMm2: number;
    absorptance: number;
    minStemMm: number;
    maxStemMm: number;
  }
> = {
  seedling_soft: {
    label: 'Soft Seedling (Cotyledon)',
    criticalFluenceJPerMm2: 1.55,
    absorptance: 0.89,
    minStemMm: 1.9,
    maxStemMm: 3.2,
  },
  broadleaf_mature: {
    label: 'Broadleaf Invasive (Amaranthus)',
    criticalFluenceJPerMm2: 2.35,
    absorptance: 0.83,
    minStemMm: 2.7,
    maxStemMm: 4.8,
  },
  fibrous_invasive: {
    label: 'Fibrous Perennial (Cyperus)',
    criticalFluenceJPerMm2: 3.45,
    absorptance: 0.76,
    minStemMm: 3.4,
    maxStemMm: 6.2,
  },
};

export function getSpeciesProfileLabel(profile: WeedSpeciesProfile): string {
  return SPECIES_PHYSICS[profile].label;
}

/**
 * Maps a normalized (0..1) frame coordinate through the calibrated 1280x720 downward homography H
 * into rover base_footprint ground millimeters.
 */
function projectNormToGroundMm(nx: number, ny: number): [number, number] {
  const u = nx * 1280;
  const v = ny * 720;
  return [
    0.421 * u - 0.012 * v + 120.5,
    0.015 * u + 0.418 * v + 85.2,
  ];
}

function classifyMorphology(
  groundAreaMm2: number,
  elongation: number,
  meanExg: number
): WeedMorphologyClass {
  if (groundAreaMm2 < 280) {
    return 'Emergent Sprout';
  }
  if (elongation >= 2.05) {
    return 'Creeping Sedge';
  }
  if (groundAreaMm2 >= 1150 || meanExg >= 72) {
    return 'Dense Shoot Cluster';
  }
  return 'Broadleaf Rosette';
}

/**
 * Estimates physical stem count inside an invasive cluster from its calibrated ground footprint
 * and canopy elongation, then locates spatial stem reticle points inside actual foreground mask pixels.
 */
function extractStemReticles(
  blob: FoliageBlob,
  groundAreaMm2: number,
  estimatedStems: number,
  mask: Uint8Array | null,
  workW: number,
  workH: number
): Array<{ normX: number; normY: number }> {
  const x0 = Math.max(0, Math.floor(blob.x * workW));
  const y0 = Math.max(0, Math.floor(blob.y * workH));
  const x1 = Math.min(workW - 1, Math.ceil((blob.x + blob.width) * workW));
  const y1 = Math.min(workH - 1, Math.ceil((blob.y + blob.height) * workH));

  if (estimatedStems <= 1 || !mask || workW <= 0 || workH <= 0) {
    return [{ normX: blob.centerX, normY: blob.centerY }];
  }

  // Subdivide the bounding box into a grid aligned with blob aspect ratio and pick dense ExG centroids
  const cols = blob.width >= blob.height ? Math.ceil(Math.sqrt(estimatedStems * (blob.width / Math.max(0.01, blob.height)))) : Math.max(1, Math.floor(Math.sqrt(estimatedStems)));
  const safeCols = Math.max(1, Math.min(4, cols));
  const safeRows = Math.max(1, Math.min(4, Math.ceil(estimatedStems / safeCols)));

  const candidates: Array<{ normX: number; normY: number; weight: number }> = [];
  const bwPx = Math.max(1, x1 - x0 + 1);
  const bhPx = Math.max(1, y1 - y0 + 1);

  for (let r = 0; r < safeRows; r++) {
    for (let c = 0; c < safeCols; c++) {
      const cx0 = x0 + Math.floor((c * bwPx) / safeCols);
      const cx1 = x0 + Math.floor(((c + 1) * bwPx) / safeCols);
      const cy0 = y0 + Math.floor((r * bhPx) / safeRows);
      const cy1 = y0 + Math.floor(((r + 1) * bhPx) / safeRows);

      let sumX = 0;
      let sumY = 0;
      let fgCount = 0;
      for (let py = cy0; py <= cy1; py++) {
        const rowOff = py * workW;
        for (let px = cx0; px <= cx1; px++) {
          if (mask[rowOff + px]) {
            sumX += px;
            sumY += py;
            fgCount++;
          }
        }
      }

      if (fgCount > 0) {
        candidates.push({
          normX: sumX / fgCount / workW,
          normY: sumY / fgCount / workH,
          weight: fgCount,
        });
      }
    }
  }

  if (candidates.length === 0) {
    return [{ normX: blob.centerX, normY: blob.centerY }];
  }

  // Prioritize strongest vegetation pockets and ensure exact count matches estimatedStems
  candidates.sort((a, b) => b.weight - a.weight);
  const picked = candidates.slice(0, estimatedStems).map((c) => ({
    normX: c.normX,
    normY: c.normY,
  }));

  // If fewer occupied sub-cells than estimatedStems (e.g., dense compact rosette), distribute deterministic offsets inside dense area
  while (picked.length < estimatedStems) {
    const idx = picked.length;
    const angle = (idx * 2.39996) % (Math.PI * 2); // golden-angle phyllotaxis
    const radiusScale = Math.min(0.32, 0.14 + Math.sqrt(groundAreaMm2) * 0.002);
    const ox = Math.cos(angle) * blob.width * radiusScale;
    const oy = Math.sin(angle) * blob.height * radiusScale;
    picked.push({
      normX: Math.max(blob.x + 0.005, Math.min(blob.x + blob.width - 0.005, blob.centerX + ox)),
      normY: Math.max(blob.y + 0.005, Math.min(blob.y + blob.height - 0.005, blob.centerY + oy)),
    });
  }

  return picked;
}

/**
 * Computes selective laser weeding targets, stem reticles, optimal nearest-neighbor optical scan order,
 * and physics-grounded Joules/stem & pulse dwell metrics from real connected-component CV blobs.
 */
export function analyzeInvasiveWeedClusters(
  blobs: FoliageBlob[],
  mask: Uint8Array | null,
  workW: number,
  workH: number,
  config: LaserWeedingConfig
): LaserTargetingFrameSummary {
  const cropSafeZones = blobs.filter((b) => b.classification === 'crop_canopy');
  const weedBlobs = blobs.filter((b) => b.classification === 'weed_candidate');

  if (weedBlobs.length === 0) {
    return {
      clusters: [],
      cropSafeZones,
      totalClusters: 0,
      totalStems: 0,
      avgJoulesPerStem: 0,
      minJoulesPerStem: 0,
      maxJoulesPerStem: 0,
      totalFrameJoules: 0,
      totalEnergyWh: 0,
      totalDwellMs: 0,
      scanPathDistanceMm: 0,
    };
  }

  // Calibrated homography ground pixel scaling from 1280x720 downward frame
  const detH = 0.421 * 0.418 - -0.012 * 0.015; // ~0.17616 mm^2 per full-res px
  const scaleX = 1280 / Math.max(1, workW);
  const scaleY = 720 / Math.max(1, workH);
  const mm2PerWorkPx = detH * scaleX * scaleY;

  const physics = SPECIES_PHYSICS[config.speciesProfile];

  const rawTargets: InvasiveClusterTarget[] = weedBlobs.map((blob) => {
    const groundAreaMm2 = Math.max(35, blob.pixelArea * mm2PerWorkPx);
    const morphologyClass = classifyMorphology(
      groundAreaMm2,
      blob.elongation,
      blob.meanExg
    );

    // Estimate stem density from footprint & elongation
    const footprintFactor =
      morphologyClass === 'Creeping Sedge'
        ? groundAreaMm2 / 410
        : groundAreaMm2 / 490;
    const estimatedStems = Math.max(1, Math.min(8, Math.round(footprintFactor + 0.45)));

    // Estimate mean stem diameter from cluster area & vigor
    const areaProgress = Math.min(1, Math.max(0, (groundAreaMm2 - 140) / 1800));
    const avgStemDiameterMm =
      physics.minStemMm +
      (physics.maxStemMm - physics.minStemMm) * (0.35 + areaProgress * 0.65);

    const reticleCoords = extractStemReticles(
      blob,
      groundAreaMm2,
      estimatedStems,
      mask,
      workW,
      workH
    );

    const stems: StemReticleTarget[] = reticleCoords.map((pt, idx) => {
      // Primary central stems are slightly thicker than outer shoots
      const radialAttenuation = idx === 0 ? 1.06 : Math.max(0.84, 0.98 - idx * 0.03);
      const stemDiameterMm = Number((avgStemDiameterMm * radialAttenuation).toFixed(2));
      const stemCrossAreaMm2 = Math.PI * Math.pow(stemDiameterMm * 0.5, 2);

      // Optical spot coupling efficiency: beam larger than stem wastes peripheral fluence;
      // beam tighter than stem concentrates heat cleanly on meristem core.
      const ratio = stemDiameterMm / Math.max(0.8, config.beamSpotMm);
      const spotCouplingEff =
        ratio >= 1
          ? Math.max(0.78, 1 - (ratio - 1) * 0.08)
          : Math.max(0.42, Math.pow(ratio, 1.25));

      const rawJoules =
        (physics.criticalFluenceJPerMm2 *
          stemCrossAreaMm2 *
          config.thermalSafetyFactor) /
        (physics.absorptance * spotCouplingEff);

      const joules = Number(Math.max(6.5, Math.min(180, rawJoules)).toFixed(1));
      const pulseMs = Number(((joules / Math.max(10, config.diodePowerW)) * 1000).toFixed(0));

      return {
        stemIndex: idx + 1,
        normX: pt.normX,
        normY: pt.normY,
        groundMm: projectNormToGroundMm(pt.normX, pt.normY),
        stemDiameterMm,
        joules,
        pulseMs,
      };
    });

    const totalClusterJoules = Number(
      stems.reduce((sum, s) => sum + s.joules, 0).toFixed(1)
    );
    const totalClusterDwellMs = stems.reduce((sum, s) => sum + s.pulseMs, 0);
    const joulesPerStem = Number((totalClusterJoules / stems.length).toFixed(1));
    const pulseMsPerStem = Math.round(totalClusterDwellMs / stems.length);

    return {
      blobId: blob.id,
      priorityRank: 0,
      bbox: {
        x: blob.x,
        y: blob.y,
        width: blob.width,
        height: blob.height,
      },
      centerX: blob.centerX,
      centerY: blob.centerY,
      groundMm: blob.groundMm,
      groundAreaMm2: Number(groundAreaMm2.toFixed(0)),
      pixelArea: blob.pixelArea,
      confidence: blob.confidence,
      meanExg: blob.meanExg,
      elongation: blob.elongation,
      morphologyClass,
      estimatedStems: stems.length,
      avgStemDiameterMm: Number(avgStemDiameterMm.toFixed(2)),
      joulesPerStem,
      totalClusterJoules,
      pulseMsPerStem,
      totalClusterDwellMs,
      stems,
    };
  });

  // Order clusters by greedy nearest-neighbor optical scan path starting near bottom center turret home
  const remaining = [...rawTargets];
  const ordered: InvasiveClusterTarget[] = [];
  let curPos: [number, number] = [390, 385];
  let scanPathDistanceMm = 0;

  while (remaining.length > 0) {
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const dx = remaining[i].groundMm[0] - curPos[0];
      const dy = remaining[i].groundMm[1] - curPos[1];
      const d = Math.hypot(dx, dy);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    const next = remaining.splice(bestIdx, 1)[0];
    next.priorityRank = ordered.length + 1;
    if (ordered.length > 0) {
      scanPathDistanceMm += bestDist;
    }
    curPos = next.groundMm;
    ordered.push(next);
  }

  let totalStems = 0;
  let totalFrameJoules = 0;
  let totalDwellMs = 0;
  let minJoulesPerStem = Infinity;
  let maxJoulesPerStem = 0;

  for (const c of ordered) {
    totalStems += c.estimatedStems;
    totalFrameJoules += c.totalClusterJoules;
    totalDwellMs += c.totalClusterDwellMs;
    for (const s of c.stems) {
      if (s.joules < minJoulesPerStem) minJoulesPerStem = s.joules;
      if (s.joules > maxJoulesPerStem) maxJoulesPerStem = s.joules;
    }
  }

  const avgJoulesPerStem =
    totalStems > 0 ? Number((totalFrameJoules / totalStems).toFixed(1)) : 0;

  return {
    clusters: ordered,
    cropSafeZones,
    totalClusters: ordered.length,
    totalStems,
    avgJoulesPerStem,
    minJoulesPerStem: minJoulesPerStem === Infinity ? 0 : Number(minJoulesPerStem.toFixed(1)),
    maxJoulesPerStem: Number(maxJoulesPerStem.toFixed(1)),
    totalFrameJoules: Number(totalFrameJoules.toFixed(1)),
    totalEnergyWh: Number((totalFrameJoules / 3600).toFixed(4)),
    totalDwellMs,
    scanPathDistanceMm: Number(scanPathDistanceMm.toFixed(0)),
  };
}

export interface LaserStrikeOverlayState {
  active: boolean;
  clusterIndex: number;
  stemIndex: number;
  estopInhibited: boolean;
}

/**
 * Renders the Selective Laser Weeding Targeting Overlay directly onto the live Vision Lab canvas:
 * - Crop canopy protection exclusion zones (dashed emerald safe brackets)
 * - Sequential optical beam scan trajectory between invasive weed clusters
 * - High-contrast precision targeting bounding boxes around invasive clusters with J/stem telemetry
 * - Per-stem reticle targets anchored inside cluster foliage pixels
 * - Optional active laser strike beam simulation trace
 */
export function drawLaserTargetingOverlay(
  ctx: CanvasRenderingContext2D,
  opts: {
    width: number;
    height: number;
    nowMs: number;
    summary: LaserTargetingFrameSummary;
    selectedClusterId: number | null;
    strikeState: LaserStrikeOverlayState;
    fps: number;
    processingMs: number;
  }
): void {
  const {
    width: W,
    height: H,
    nowMs,
    summary,
    selectedClusterId,
    strikeState,
    fps,
    processingMs,
  } = opts;

  ctx.save();

  // 1. Crop Protection Exclusion Zones
  for (const crop of summary.cropSafeZones) {
    const bx = crop.x * W;
    const by = crop.y * H;
    const bw = crop.width * W;
    const bh = crop.height * H;

    ctx.strokeStyle = 'rgba(16, 185, 129, 0.72)';
    ctx.lineWidth = 1.25;
    ctx.setLineDash([5, 4]);
    ctx.strokeRect(bx, by, bw, bh);
    ctx.setLineDash([]);

    ctx.fillStyle = 'rgba(6, 95, 70, 0.78)';
    const label = `CROP SAFE #${crop.id}`;
    ctx.font = '600 9px "IBM Plex Mono", monospace';
    const lw = ctx.measureText(label).width + 8;
    const ly = Math.max(36, by);
    ctx.fillRect(bx, ly - 13, lw, 12);
    ctx.fillStyle = '#A7F3D0';
    ctx.fillText(label, bx + 4, ly - 4);
  }

  // 2. Optical Beam Scan Path between Invasive Clusters (in priorityRank order)
  if (summary.clusters.length >= 2) {
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.72)';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    summary.clusters.forEach((c, idx) => {
      const cx = c.centerX * W;
      const cy = c.centerY * H;
      if (idx === 0) ctx.moveTo(cx, cy);
      else ctx.lineTo(cx, cy);
    });
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // 3. Invasive Weed Cluster Bounding Boxes + Stem Reticles + Joules/Stem Callouts
  for (const cluster of summary.clusters) {
    const bx = cluster.bbox.x * W;
    const by = cluster.bbox.y * H;
    const bw = cluster.bbox.width * W;
    const bh = cluster.bbox.height * H;
    const isSelected = selectedClusterId === cluster.blobId;

    // Subtle interior thermal target tint
    ctx.fillStyle = isSelected
      ? 'rgba(244, 63, 94, 0.16)'
      : 'rgba(245, 158, 11, 0.10)';
    ctx.fillRect(bx, by, bw, bh);

    // Full thin bounding box perimeter
    ctx.strokeStyle = isSelected ? '#FB7185' : '#F59E0B';
    ctx.lineWidth = isSelected ? 2.0 : 1.35;
    ctx.strokeRect(bx, by, bw, bh);

    // Precision optical corner brackets
    const cornerLen = Math.max(5, Math.min(11, Math.min(bw, bh) * 0.28));
    ctx.strokeStyle = isSelected ? '#FFFFFF' : '#F43F5E';
    ctx.lineWidth = isSelected ? 2.4 : 2.0;
    ctx.beginPath();
    // Top-left
    ctx.moveTo(bx, by + cornerLen);
    ctx.lineTo(bx, by);
    ctx.lineTo(bx + cornerLen, by);
    // Top-right
    ctx.moveTo(bx + bw - cornerLen, by);
    ctx.lineTo(bx + bw, by);
    ctx.lineTo(bx + bw, by + cornerLen);
    // Bottom-right
    ctx.moveTo(bx + bw, by + bh - cornerLen);
    ctx.lineTo(bx + bw, by + bh);
    ctx.lineTo(bx + bw - cornerLen, by + bh);
    // Bottom-left
    ctx.moveTo(bx + cornerLen, by + bh);
    ctx.lineTo(bx, by + bh);
    ctx.lineTo(bx, by + bh - cornerLen);
    ctx.stroke();

    // Per-stem targeting reticles inside cluster
    for (const stem of cluster.stems) {
      const sx = stem.normX * W;
      const sy = stem.normY * H;

      ctx.strokeStyle = '#FEF08A';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(sx, sy, 4.2, 0, Math.PI * 2);
      ctx.moveTo(sx - 6, sy);
      ctx.lineTo(sx - 2, sy);
      ctx.moveTo(sx + 2, sy);
      ctx.lineTo(sx + 6, sy);
      ctx.moveTo(sx, sy - 6);
      ctx.lineTo(sx, sy - 2);
      ctx.moveTo(sx, sy + 2);
      ctx.lineTo(sx, sy + 6);
      ctx.stroke();

      ctx.fillStyle = '#F43F5E';
      ctx.beginPath();
      ctx.arc(sx, sy, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crisp Monospace HUD Tag: Rank + Stems + Joules/Stem
    const tag = `#${cluster.priorityRank} INVASIVE · ${cluster.estimatedStems}st · ${cluster.joulesPerStem.toFixed(1)} J/st`;
    ctx.font = '600 9.5px "IBM Plex Mono", monospace';
    const tw = ctx.measureText(tag).width + 8;
    const tagX = Math.max(4, Math.min(W - tw - 4, bx));
    const tagY = by >= 44 ? by - 14 : Math.min(H - 15, by + bh + 2);

    ctx.fillStyle = isSelected
      ? 'rgba(190, 18, 60, 0.94)'
      : 'rgba(15, 23, 42, 0.88)';
    ctx.fillRect(tagX, tagY, tw, 13);
    ctx.strokeStyle = isSelected ? '#FDA4AF' : '#F59E0B';
    ctx.lineWidth = 1;
    ctx.strokeRect(tagX, tagY, tw, 13);

    ctx.fillStyle = '#FEF3C7';
    ctx.fillText(tag, tagX + 4, tagY + 9.5);
  }

  // 4. Simulated Laser Beam Strike Visualization (if active and not E-Stopped)
  if (
    strikeState.active &&
    !strikeState.estopInhibited &&
    summary.clusters[strikeState.clusterIndex]
  ) {
    const activeCluster = summary.clusters[strikeState.clusterIndex];
    const activeStem =
      activeCluster.stems[strikeState.stemIndex] ?? activeCluster.stems[0];

    if (activeStem) {
      const tx = activeStem.normX * W;
      const ty = activeStem.normY * H;
      const turretX = W * 0.5;
      const turretY = 28;

      // Outer thermal beam glow
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.42)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(turretX, turretY);
      ctx.lineTo(tx, ty);
      ctx.stroke();

      // Inner coherent beam core
      ctx.strokeStyle = '#FFE4E6';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(turretX, turretY);
      ctx.lineTo(tx, ty);
      ctx.stroke();

      // Thermal impact ring pulse
      const ringRadius = 7 + 4 * Math.abs(Math.sin(nowMs * 0.018));
      ctx.strokeStyle = '#FB7185';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(tx, ty, ringRadius, 0, Math.PI * 2);
      ctx.stroke();

      // Impact readout badge
      const strikeLabel = `LASER LOCK #${activeCluster.priorityRank}.${activeStem.stemIndex} · ${activeStem.joules.toFixed(1)} J (${activeStem.pulseMs} ms)`;
      ctx.font = '600 10px "IBM Plex Mono", monospace';
      const sw = ctx.measureText(strikeLabel).width + 10;
      const sx = Math.max(8, Math.min(W - sw - 8, tx - sw * 0.5));
      const sy = ty > H * 0.5 ? ty - 28 : ty + 16;
      ctx.fillStyle = 'rgba(136, 19, 55, 0.94)';
      ctx.fillRect(sx, sy, sw, 15);
      ctx.strokeStyle = '#FDA4AF';
      ctx.strokeRect(sx, sy, sw, 15);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(strikeLabel, sx + 5, sy + 11);
    }
  }

  // 5. Top Instrumentation Header Strip
  ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
  ctx.fillRect(8, 8, W - 16, 20);
  ctx.fillStyle = strikeState.estopInhibited ? '#FDA4AF' : '#FDE68A';
  ctx.font = '600 10px "IBM Plex Mono", monospace';
  const statusTag = strikeState.estopInhibited
    ? 'E-STOP INHIBITED'
    : strikeState.active
    ? 'SIMULATED BEAM SWEEP'
    : 'TARGETING READY';
  ctx.fillText(
    `SELECTIVE LASER MODE · ${statusTag} · ${summary.totalClusters} CLUSTERS · ${summary.totalStems} STEMS · ${summary.avgJoulesPerStem.toFixed(1)} J/STEM AVG · ${fps.toFixed(0)} FPS (${processingMs.toFixed(1)}ms)`,
    14,
    21
  );

  ctx.restore();
}
