import { FoliageBlob } from './cropRowVision';

export type NdviColormapMode = 'spectral' | 'stress_highlight' | 'nir_pseudo';

export type CropStressTier = 'Healthy' | 'Mild Stress' | 'Severe Stress';

export interface BlobNdviAssessment {
  blobId: number;
  meanNdvi: number;
  minNdvi: number;
  chlorosisPct: number;
  stressTier: CropStressTier;
}

export interface NdviFrameAnalysis {
  meanNdvi: number;
  cropCanopyNdvi: number;
  healthyPct: number;
  mildStressPct: number;
  severeStressPct: number;
  stressedCanopyCount: number;
  vegetationPixelCount: number;
  overallStressStatus: 'Vigorous' | 'Mild Stress' | 'High Stress';
  blobAssessments: Record<number, BlobNdviAssessment>;
  ndviGrid: Float32Array;
  gridWidth: number;
  gridHeight: number;
}

export interface NdviCursorProbe {
  normX: number;
  normY: number;
  ndvi: number;
  label: 'Bare Soil' | 'Severe Stress' | 'Mild Stress' | 'Healthy Canopy' | 'Peak Vigor';
}

// Precompute 256-entry RGB lookup tables per spectral mode for zero-allocation real-time rendering
const LUT_SPECTRAL = new Uint8Array(256 * 3);
const LUT_STRESS_HIGHLIGHT = new Uint8Array(256 * 3);
const LUT_NIR_PSEUDO = new Uint8Array(256 * 3);

function initSpectralLuts() {
  for (let i = 0; i < 256; i++) {
    const idx = i / 255;

    // 1. Classic Agronomic NDVI False-Color Ramp:
    // 0.00..0.22 Bare soil/shadow (dark slate indigo) ->
    // 0.22..0.44 Severe stress (crimson -> burnt orange) ->
    // 0.44..0.64 Moderate stress (amber -> gold) ->
    // 0.64..0.82 Healthy foliage (chartreuse -> emerald) ->
    // 0.82..1.00 Peak chlorophyll vigor (emerald -> cyan)
    let r = 0;
    let g = 0;
    let b = 0;
    if (idx < 0.22) {
      const t = idx / 0.22;
      r = 22 + t * 24;
      g = 28 + t * 38;
      b = 62 + t * 44;
    } else if (idx < 0.44) {
      const t = (idx - 0.22) / 0.22;
      r = 198 + t * 47;
      g = 42 + t * 76;
      b = 46 - t * 24;
    } else if (idx < 0.64) {
      const t = (idx - 0.44) / 0.2;
      r = 245 - t * 92;
      g = 118 + t * 94;
      b = 22 + t * 14;
    } else if (idx < 0.82) {
      const t = (idx - 0.64) / 0.18;
      r = 153 - t * 135;
      g = 212 - t * 18;
      b = 36 + t * 88;
    } else {
      const t = (idx - 0.82) / 0.18;
      r = 18 - t * 12;
      g = 194 + t * 22;
      b = 124 + t * 98;
    }
    LUT_SPECTRAL[i * 3] = Math.round(r);
    LUT_SPECTRAL[i * 3 + 1] = Math.round(g);
    LUT_SPECTRAL[i * 3 + 2] = Math.round(b);

    // 2. Stress Alert Highlight:
    // Suppresses bare soil into neutral monochrome, turns stressed zones crisp amber/rose, healthy green subtle teal
    if (idx < 0.24) {
      const v = Math.round(28 + (idx / 0.24) * 32);
      LUT_STRESS_HIGHLIGHT[i * 3] = v;
      LUT_STRESS_HIGHLIGHT[i * 3 + 1] = v + 4;
      LUT_STRESS_HIGHLIGHT[i * 3 + 2] = v + 8;
    } else if (idx < 0.48) {
      const t = (idx - 0.24) / 0.24;
      LUT_STRESS_HIGHLIGHT[i * 3] = 232 + Math.round(t * 18);
      LUT_STRESS_HIGHLIGHT[i * 3 + 1] = 38 + Math.round(t * 62);
      LUT_STRESS_HIGHLIGHT[i * 3 + 2] = 56;
    } else if (idx < 0.64) {
      const t = (idx - 0.48) / 0.16;
      LUT_STRESS_HIGHLIGHT[i * 3] = 245 - Math.round(t * 25);
      LUT_STRESS_HIGHLIGHT[i * 3 + 1] = 158 + Math.round(t * 48);
      LUT_STRESS_HIGHLIGHT[i * 3 + 2] = 18 + Math.round(t * 24);
    } else {
      const t = (idx - 0.64) / 0.36;
      LUT_STRESS_HIGHLIGHT[i * 3] = 22;
      LUT_STRESS_HIGHLIGHT[i * 3 + 1] = 135 + Math.round(t * 58);
      LUT_STRESS_HIGHLIGHT[i * 3 + 2] = 104 + Math.round(t * 42);
    }

    // 3. NIR False-Color Infrared (healthy chlorophyll reflects crimson/magenta, stressed shifts pale cyan-yellow)
    if (idx < 0.24) {
      const v = Math.round(26 + (idx / 0.24) * 38);
      LUT_NIR_PSEUDO[i * 3] = v;
      LUT_NIR_PSEUDO[i * 3 + 1] = v + 12;
      LUT_NIR_PSEUDO[i * 3 + 2] = v + 18;
    } else if (idx < 0.56) {
      const t = (idx - 0.24) / 0.32;
      LUT_NIR_PSEUDO[i * 3] = 110 + Math.round(t * 110);
      LUT_NIR_PSEUDO[i * 3 + 1] = 165 - Math.round(t * 55);
      LUT_NIR_PSEUDO[i * 3 + 2] = 178 - Math.round(t * 40);
    } else {
      const t = (idx - 0.56) / 0.44;
      LUT_NIR_PSEUDO[i * 3] = 220 + Math.round(t * 32);
      LUT_NIR_PSEUDO[i * 3 + 1] = 68 - Math.round(t * 42);
      LUT_NIR_PSEUDO[i * 3 + 2] = 96 + Math.round(t * 38);
    }
  }
}
initSpectralLuts();

/**
 * Estimates per-pixel agronomic NDVI (0.00..1.00) from calibrated RGB channels using
 * Green-Red Vegetation Index (GRVI), Excess Green (ExG), and Yellowing/Chlorosis penalty.
 */
export function computePixelNdviProxy(r: number, g: number, b: number): number {
  const exg = (2 * g - r - b) / 255; // negative on soil/chlorosis, strongly positive on chlorophyll
  const grvi = (g - r) / (g + r + 24);
  const vari = (g - r) / Math.max(18, g + r - b + 24);
  const chlorosisPenalty = r > b + 26 && g > r * 0.85 ? ((r - b) / 255) * 0.26 : 0;

  const raw = 0.24 + grvi * 1.35 + exg * 0.82 + vari * 0.32 - chlorosisPenalty;
  if (raw < 0) return 0;
  if (raw > 1) return 1;
  return raw;
}

export function classifyNdviStressLabel(ndvi: number): NdviCursorProbe['label'] {
  if (ndvi < 0.24) return 'Bare Soil';
  if (ndvi < 0.45) return 'Severe Stress';
  if (ndvi < 0.64) return 'Mild Stress';
  if (ndvi < 0.8) return 'Healthy Canopy';
  return 'Peak Vigor';
}

export function classifyStressTier(
  meanNdvi: number,
  stressCutoffNdvi: number
): CropStressTier {
  if (meanNdvi < Math.max(0.28, stressCutoffNdvi - 0.14)) return 'Severe Stress';
  if (meanNdvi < stressCutoffNdvi) return 'Mild Stress';
  return 'Healthy';
}

/**
 * Computes full-frame multi-spectral NDVI buffer + per-blob and whole-canopy crop stress diagnostics.
 */
export function analyzeNdviStressFrame(
  frame: ImageData,
  blobs: FoliageBlob[],
  mask: Uint8Array,
  stressCutoffNdvi = 0.58
): NdviFrameAnalysis {
  const { width: W, height: H, data } = frame;
  const total = W * H;
  const ndviGrid = new Float32Array(total);

  let vegCount = 0;
  let vegSum = 0;
  let healthyPx = 0;
  let mildPx = 0;
  let severePx = 0;

  const severeEdge = Math.max(0.28, stressCutoffNdvi - 0.14);

  for (let i = 0; i < total; i++) {
    const p = i * 4;
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    const ndvi = computePixelNdviProxy(r, g, b);
    ndviGrid[i] = ndvi;

    // Count actual vegetation pixels (either inside ExG mask or elevated plant pigment above bare soil)
    if (mask[i] > 0 || ndvi >= 0.34) {
      vegCount++;
      vegSum += ndvi;
      if (ndvi >= stressCutoffNdvi) {
        healthyPx++;
      } else if (ndvi >= severeEdge) {
        mildPx++;
      } else {
        severePx++;
      }
    }
  }

  const blobAssessments: Record<number, BlobNdviAssessment> = {};
  let cropSum = 0;
  let cropCount = 0;
  let stressedCanopyCount = 0;

  for (const b of blobs) {
    const x0 = Math.max(0, Math.floor(b.x * W));
    const y0 = Math.max(0, Math.floor(b.y * H));
    const x1 = Math.min(W - 1, Math.ceil((b.x + b.width) * W));
    const y1 = Math.min(H - 1, Math.ceil((b.y + b.height) * H));

    let sum = 0;
    let count = 0;
    let minV = 1.0;
    let stressedInner = 0;

    for (let y = y0; y <= y1; y++) {
      const row = y * W;
      for (let x = x0; x <= x1; x++) {
        const idx = row + x;
        const val = ndviGrid[idx];
        if (mask[idx] > 0 || val >= 0.32) {
          sum += val;
          count++;
          if (val < minV) minV = val;
          if (val < stressCutoffNdvi) stressedInner++;
        }
      }
    }

    const meanV = count > 0 ? sum / count : 0.5;
    const chlorosisPct = count > 0 ? Math.round((stressedInner / count) * 100) : 0;
    const stressTier = classifyStressTier(meanV, stressCutoffNdvi);

    blobAssessments[b.id] = {
      blobId: b.id,
      meanNdvi: Number(meanV.toFixed(2)),
      minNdvi: Number((count > 0 ? minV : meanV).toFixed(2)),
      chlorosisPct,
      stressTier,
    };

    if (b.classification === 'crop_canopy') {
      cropSum += meanV;
      cropCount++;
      if (stressTier !== 'Healthy') {
        stressedCanopyCount++;
      }
    }
  }

  const denom = Math.max(1, vegCount);
  const healthyPct = vegCount > 0 ? Math.round((healthyPx / denom) * 100) : 0;
  const mildStressPct = vegCount > 0 ? Math.round((mildPx / denom) * 100) : 0;
  const severeStressPct =
    vegCount > 0 ? Math.max(0, 100 - healthyPct - mildStressPct) : 0;

  const meanNdvi = vegCount > 0 ? Number((vegSum / vegCount).toFixed(2)) : 0;
  const cropCanopyNdvi =
    cropCount > 0 ? Number((cropSum / cropCount).toFixed(2)) : meanNdvi;

  let overallStressStatus: NdviFrameAnalysis['overallStressStatus'] = 'Vigorous';
  if (vegCount > 0) {
    if (severeStressPct >= 18 || mildStressPct + severeStressPct >= 48) {
      overallStressStatus = 'High Stress';
    } else if (mildStressPct + severeStressPct >= 22 || stressedCanopyCount > 0) {
      overallStressStatus = 'Mild Stress';
    }
  }

  return {
    meanNdvi,
    cropCanopyNdvi,
    healthyPct,
    mildStressPct,
    severeStressPct,
    stressedCanopyCount,
    vegetationPixelCount: vegCount,
    overallStressStatus,
    blobAssessments,
    ndviGrid,
    gridWidth: W,
    gridHeight: H,
  };
}

/**
 * Renders the multi-spectral false-color NDVI buffer + scale legend onto the Vision Lab canvas.
 */
export function renderNdviSpectralBase(
  dispCtx: CanvasRenderingContext2D,
  frame: ImageData,
  analysis: NdviFrameAnalysis,
  colormapMode: NdviColormapMode
): void {
  const { width: W, height: H, data: src } = frame;
  const out = dispCtx.createImageData(W, H);
  const dst = out.data;
  const grid = analysis.ndviGrid;
  const lut =
    colormapMode === 'stress_highlight'
      ? LUT_STRESS_HIGHLIGHT
      : colormapMode === 'nir_pseudo'
      ? LUT_NIR_PSEUDO
      : LUT_SPECTRAL;

  const total = W * H;
  for (let i = 0; i < total; i++) {
    const p = i * 4;
    const lutIdx = Math.max(0, Math.min(255, Math.round(grid[i] * 255))) * 3;
    const lum = (src[p] * 0.299 + src[p + 1] * 0.587 + src[p + 2] * 0.114) / 255;
    const shade = 0.72 + lum * 0.38;

    dst[p] = Math.min(255, Math.round(lut[lutIdx] * shade));
    dst[p + 1] = Math.min(255, Math.round(lut[lutIdx + 1] * shade));
    dst[p + 2] = Math.min(255, Math.round(lut[lutIdx + 2] * shade));
    dst[p + 3] = 255;
  }

  dispCtx.putImageData(out, 0, 0);
}

/**
 * Draws a crisp calibrated vertical NDVI spectral scale bar & cutoff tick on the canvas edge.
 */
export function drawNdviSpectralScaleHud(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  colormapMode: NdviColormapMode,
  stressCutoffNdvi: number
): void {
  const lut =
    colormapMode === 'stress_highlight'
      ? LUT_STRESS_HIGHLIGHT
      : colormapMode === 'nir_pseudo'
      ? LUT_NIR_PSEUDO
      : LUT_SPECTRAL;

  const barX = width - 22;
  const barY = 38;
  const barW = 10;
  const barH = Math.max(96, height - 66);

  ctx.fillStyle = 'rgba(11, 17, 15, 0.82)';
  ctx.fillRect(barX - 30, barY - 6, 46, barH + 12);

  for (let dy = 0; dy < barH; dy++) {
    const frac = 1 - dy / Math.max(1, barH - 1);
    const li = Math.max(0, Math.min(255, Math.round(frac * 255))) * 3;
    ctx.fillStyle = `rgb(${lut[li]}, ${lut[li + 1]}, ${lut[li + 2]})`;
    ctx.fillRect(barX, barY + dy, barW, 1.5);
  }

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(barX, barY, barW, barH);

  // Stress cutoff tick marker
  const cutoffY = barY + (1 - stressCutoffNdvi) * barH;
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(barX - 3, cutoffY);
  ctx.lineTo(barX + barW + 3, cutoffY);
  ctx.stroke();

  ctx.font = '600 9px "IBM Plex Mono", monospace';
  ctx.fillStyle = '#E2E8F0';
  ctx.textAlign = 'right';
  ctx.fillText('1.0', barX - 4, barY + 7);
  ctx.fillStyle = '#FCD34D';
  ctx.fillText(stressCutoffNdvi.toFixed(2), barX - 4, cutoffY + 3);
  ctx.fillStyle = '#94A3B8';
  ctx.fillText('0.0', barX - 4, barY + barH);
  ctx.textAlign = 'left';
}
