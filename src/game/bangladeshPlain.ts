import * as THREE from 'three';
import { getClearBundSubSegments } from './worldLayout';

export type SubfieldKind =
  | 'lush_crop_bright'
  | 'lush_crop_deep'
  | 'ripening_yellow_green'
  | 'harvested_stubble'
  | 'wet_paddy'
  | 'mustard_gold'
  | 'maize_tall'
  | 'ploughed_loam';

export interface Vec2XZ {
  x: number;
  z: number;
}

export interface SubfieldPolygon {
  id: number;
  points: Vec2XZ[];
  center: Vec2XZ;
  kind: SubfieldKind;
  isActivePlot: boolean;
  seed: number;
}

export interface BundEdge {
  a: Vec2XZ;
  b: Vec2XZ;
}

export interface BangladeshPlainLayout {
  plainSizeM: number;
  subfields: SubfieldPolygon[];
  bundEdges: BundEdge[];
}

export const PLAIN_SIZE_M = 140;

function createSeededRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pointInPolygon(px: number, pz: number, poly: Vec2XZ[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const zi = poly[i].z;
    const xj = poly[j].x;
    const zj = poly[j].z;
    const intersect =
      zi > pz !== zj > pz && px < ((xj - xi) * (pz - zi)) / (zj - zi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function isPointInsidePolygon(px: number, pz: number, poly: Vec2XZ[]): boolean {
  return pointInPolygon(px, pz, poly);
}

/**
 * Generates one massive 140m x 140m Bangladeshi alluvial plain subdivided into ~185+
 * organically shaped, irregular polygonal sub-fields separated by narrow earthen bunds (ails).
 * The center sub-field cleanly frames the rover's compact 4-row active plot.
 */
export function generateBangladeshPlainLayout(): BangladeshPlainLayout {
  const rng = createSeededRng(20261129);

  // Non-uniform grid coordinates from -70m to +70m, tighter near the rover for rich visual density
  // and wider toward the distant horizon. Indices 6..7 bracket [-1.96, +1.96] in X and [-1.48, +1.48] in Z.
  const baseX = [-70, -56, -43, -31, -21, -12.8, -6.8, -1.96, 1.96, 6.8, 12.8, 21, 31, 43, 56, 70];
  const baseZ = [-70, -55, -42, -30, -20, -12.0, -5.8, -1.48, 1.48, 5.8, 12.0, 20, 30, 42, 55, 70];

  const cols = baseX.length - 1; // 15
  const rows = baseZ.length - 1; // 15 -> 225 base cells, many further split!

  // Active rover plot is cell (col = 7, row = 7) whose 4 corners are indices (7|8, 7|8)
  const verts: Vec2XZ[][] = [];
  for (let r = 0; r <= rows; r++) {
    const rowArr: Vec2XZ[] = [];
    for (let c = 0; c <= cols; c++) {
      let vx = baseX[c];
      let vz = baseZ[r];

      const isOuterBorder = c === 0 || c === cols || r === 0 || r === rows;
      const isActiveCorner = (c === 7 || c === 8) && (r === 7 || r === 8);

      if (!isOuterBorder && !isActiveCorner) {
        const spanX = Math.min(baseX[c] - baseX[c - 1], baseX[c + 1] - baseX[c]);
        const spanZ = Math.min(baseZ[r] - baseZ[r - 1], baseZ[r + 1] - baseZ[r]);
        // Organic Bangladeshi bund irregularity (slight angling & curving)
        vx += (rng() - 0.5) * spanX * 0.42;
        vz += (rng() - 0.5) * spanZ * 0.42;
      }
      rowArr.push({ x: vx, z: vz });
    }
    verts.push(rowArr);
  }

  const subfields: SubfieldPolygon[] = [];
  const edgeMap = new Map<string, BundEdge>();
  let nextId = 1;

  const registerEdge = (a: Vec2XZ, b: Vec2XZ) => {
    const k1 = `${Math.round(a.x * 20)},${Math.round(a.z * 20)}`;
    const k2 = `${Math.round(b.x * 20)},${Math.round(b.z * 20)}`;
    const key = k1 < k2 ? `${k1}|${k2}` : `${k2}|${k1}`;
    if (!edgeMap.has(key)) {
      edgeMap.set(key, { a, b });
    }
  };

  const pickFieldKind = (cx: number, cz: number, rVal: number): SubfieldKind => {
    // Hand-tuned showcase patches around the active rover plot so the first impression
    // mirrors the attached rural Bangladesh photo: lush lime-emerald green carpets,
    // an unmistakable golden-tan harvested stubble patch nearby, ripening yellow-green,
    // shimmering transplanted paddy, and warm mustard accents!
    if (cx > -9 && cx < -2.2 && cz > -6.5 && cz < 2.2) return 'harvested_stubble';
    if (cx > 2.2 && cx < 8.5 && cz > -7.5 && cz < -1.5) return 'wet_paddy';
    if (cx > -8.5 && cx < 2.5 && cz > 1.8 && cz < 7.5) return 'lush_crop_bright';
    if (cx > 2.2 && cx < 8.5 && cz > 1.8 && cz < 7.5) return 'lush_crop_deep';
    if (cx > -2.5 && cx < 2.5 && cz > -7.2 && cz < -1.8) return 'ripening_yellow_green';
    if (cx > -15 && cx < -7 && cz > -14 && cz < -5.5) return 'harvested_stubble';
    if (cx > 7 && cx < 14 && cz > -2 && cz < 6.5) return 'mustard_gold';
    if (cx > -14 && cx < -7 && cz > 2 && cz < 11) return 'maize_tall';

    // Natural weighted distribution matching the real Bangladeshi plain photo:
    // ~55% bright/deep lush green crops, ~14% ripening yellow-green, ~13% harvested golden stubble,
    // ~8% wet transplanted paddy, ~5% golden mustard, ~3% tall maize, ~2% ploughed loam
    if (rVal < 0.34) return 'lush_crop_bright';
    if (rVal < 0.56) return 'lush_crop_deep';
    if (rVal < 0.70) return 'ripening_yellow_green';
    if (rVal < 0.83) return 'harvested_stubble';
    if (rVal < 0.90) return 'wet_paddy';
    if (rVal < 0.95) return 'mustard_gold';
    if (rVal < 0.98) return 'maize_tall';
    return 'ploughed_loam';
  };

  const pushPoly = (pts: Vec2XZ[], isActivePlot: boolean) => {
    let sx = 0;
    let sz = 0;
    for (const p of pts) {
      sx += p.x;
      sz += p.z;
    }
    const center = { x: sx / pts.length, z: sz / pts.length };
    const rVal = rng();
    const kind = pickFieldKind(center.x, center.z, rVal);
    subfields.push({
      id: nextId++,
      points: pts,
      center,
      kind,
      isActivePlot,
      seed: Math.floor(rng() * 100000),
    });
    for (let i = 0; i < pts.length; i++) {
      registerEdge(pts[i], pts[(i + 1) % pts.length]);
    }
  };

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const p00 = verts[r][c];
      const p10 = verts[r][c + 1];
      const p11 = verts[r + 1][c + 1];
      const p01 = verts[r + 1][c];

      const isActive = c === 7 && r === 7;
      if (isActive) {
        pushPoly([p00, p10, p11, p01], true);
        continue;
      }

      // Subdivide ~35% of mid-size cells into 2 organic sub-plots (horizontal or vertical split)
      // creating authentic Bangladeshi small-parcel fragmentation under one huge field!
      const cellW = Math.hypot(p10.x - p00.x, p10.z - p00.z);
      const cellD = Math.hypot(p01.x - p00.x, p01.z - p00.z);
      const shouldSplit = (cellW > 6.4 || cellD > 6.0) && rng() < 0.36;

      if (shouldSplit) {
        const t1 = 0.38 + rng() * 0.24;
        const t2 = 0.38 + rng() * 0.24;
        if (cellW >= cellD) {
          const topMid: Vec2XZ = {
            x: p00.x + (p10.x - p00.x) * t1,
            z: p00.z + (p10.z - p00.z) * t1,
          };
          const botMid: Vec2XZ = {
            x: p01.x + (p11.x - p01.x) * t2,
            z: p01.z + (p11.z - p01.z) * t2,
          };
          pushPoly([p00, topMid, botMid, p01], false);
          pushPoly([topMid, p10, p11, botMid], false);
        } else {
          const leftMid: Vec2XZ = {
            x: p00.x + (p01.x - p00.x) * t1,
            z: p00.z + (p01.z - p00.z) * t1,
          };
          const rightMid: Vec2XZ = {
            x: p10.x + (p11.x - p10.x) * t2,
            z: p10.z + (p11.z - p10.z) * t2,
          };
          pushPoly([p00, p10, rightMid, leftMid], false);
          pushPoly([leftMid, rightMid, p11, p01], false);
        }
      } else {
        pushPoly([p00, p10, p11, p01], false);
      }
    }
  }

  return {
    plainSizeM: PLAIN_SIZE_M,
    subfields,
    bundEdges: Array.from(edgeMap.values()),
  };
}

interface PaletteSpec {
  base: string;
  tones: string[];
  bumpBase: number;
  streakStyle: 'leaf' | 'straw' | 'paddy_row' | 'furrow' | 'bloom';
}

const SUBFIELD_PALETTES: Record<SubfieldKind, PaletteSpec> = {
  lush_crop_bright: {
    base: '#6da81b',
    tones: ['#4a7d12', '#5f9918', '#7eb822', '#94c72b', '#a6d236', '#3c680e'],
    bumpBase: 146,
    streakStyle: 'leaf',
  },
  lush_crop_deep: {
    base: '#4d821a',
    tones: ['#356110', '#447516', '#5a911e', '#6da325', '#2e520e'],
    bumpBase: 152,
    streakStyle: 'leaf',
  },
  ripening_yellow_green: {
    base: '#97b022',
    tones: ['#779619', '#8ea81f', '#aebf28', '#c6c936', '#678214'],
    bumpBase: 142,
    streakStyle: 'leaf',
  },
  harvested_stubble: {
    base: '#bfa16a',
    tones: ['#a88952', '#cbb07b', '#d9c392', '#8f7242', '#b3955d', '#e0cc9e'],
    bumpBase: 122,
    streakStyle: 'straw',
  },
  wet_paddy: {
    base: '#5a7830',
    tones: ['#455f23', '#668736', '#7a9842', '#4c6538', '#687e4c'],
    bumpBase: 112,
    streakStyle: 'paddy_row',
  },
  mustard_gold: {
    base: '#c9b622',
    tones: ['#6e9620', '#dfc628', '#eed636', '#b7a31a', '#f3de4c'],
    bumpBase: 154,
    streakStyle: 'bloom',
  },
  maize_tall: {
    base: '#548721',
    tones: ['#3a6614', '#4e801c', '#6a9d28', '#83ab2e', '#d6bc38'],
    bumpBase: 162,
    streakStyle: 'leaf',
  },
  ploughed_loam: {
    base: '#6f553b',
    tones: ['#57402a', '#694f35', '#7e6346', '#8e7355', '#4b3623'],
    bumpBase: 118,
    streakStyle: 'furrow',
  },
};

/**
 * Renders a crisp 2048x2048 sRGB albedo + 1024x1024 bump map of the entire 140m x 140m
 * Bangladeshi agricultural plain with all ~260+ organic sub-fields, lush crop stippling,
 * harvested straw patches, paddy rows, and narrow grassy-dirt bunds (ails).
 */
export function createBangladeshPlainTextures(
  layout: BangladeshPlainLayout,
  maxAniso: number
): { albedo: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const SIZE = 2048;
  const BUMP_SIZE = 1024;
  const half = layout.plainSizeM / 2;

  const worldToPx = (wx: number, wz: number, canvasSize: number): [number, number] => [
    ((wx + half) / layout.plainSizeM) * canvasSize,
    ((wz + half) / layout.plainSizeM) * canvasSize,
  ];

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = SIZE;
  albedoCanvas.height = SIZE;
  const ctx = albedoCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = BUMP_SIZE;
  bumpCanvas.height = BUMP_SIZE;
  const bctx = bumpCanvas.getContext('2d')!;

  ctx.fillStyle = '#5e8e1e';
  ctx.fillRect(0, 0, SIZE, SIZE);
  bctx.fillStyle = 'rgb(128,128,128)';
  bctx.fillRect(0, 0, BUMP_SIZE, BUMP_SIZE);

  // 1. Paint every single organic sub-field with rich natural groundcover texture
  for (const field of layout.subfields) {
    const pal = SUBFIELD_PALETTES[field.kind];
    const rng = createSeededRng(field.seed + 911);

    // Trace polygon clip path
    ctx.save();
    ctx.beginPath();
    let minX = SIZE;
    let maxX = 0;
    let minY = SIZE;
    let maxY = 0;
    field.points.forEach((pt, idx) => {
      const [px, py] = worldToPx(pt.x, pt.z, SIZE);
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();

    // Base fill with subtle organic directional sunlight gradient across each field
    const grad = ctx.createLinearGradient(minX, minY, maxX, maxY);
    grad.addColorStop(0, pal.base);
    grad.addColorStop(0.55, pal.tones[Math.floor(rng() * pal.tones.length)]);
    grad.addColorStop(1, pal.base);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.clip();

    const areaW = Math.max(8, maxX - minX);
    const areaH = Math.max(8, maxY - minY);
    const areaPx = areaW * areaH;

    // Subtle organic moisture / soil-fertility blotches inside each field (prevents flat CGI look)
    const blotchCount = Math.min(18, Math.max(4, Math.floor(areaPx / 2600)));
    for (let i = 0; i < blotchCount; i++) {
      const bx = minX + rng() * areaW;
      const by = minY + rng() * areaH;
      const br = 8 + rng() * Math.min(areaW, areaH) * 0.34;
      ctx.fillStyle = pal.tones[Math.floor(rng() * pal.tones.length)];
      ctx.globalAlpha = 0.28 + rng() * 0.25;
      ctx.beginPath();
      ctx.ellipse(bx, by, br, br * (0.55 + rng() * 0.6), rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }

    // Fine directional crop-row / leafy carpet / dry straw micro-detail
    if (pal.streakStyle === 'paddy_row' || pal.streakStyle === 'furrow') {
      const rowStep = pal.streakStyle === 'paddy_row' ? 5.5 : 6.5;
      const angle = (rng() - 0.5) * 0.12;
      ctx.globalAlpha = 0.42;
      for (let ry = minY - 12; ry <= maxY + 12; ry += rowStep) {
        ctx.strokeStyle = pal.tones[Math.floor(rng() * pal.tones.length)];
        ctx.lineWidth = 2.0 + rng() * 1.4;
        ctx.beginPath();
        ctx.moveTo(minX - 6, ry);
        ctx.lineTo(maxX + 6, ry + angle * areaW);
        ctx.stroke();
      }
    }

    const stippleCount = Math.min(460, Math.max(45, Math.floor(areaPx / 48)));
    for (let i = 0; i < stippleCount; i++) {
      const sx = minX + rng() * areaW;
      const sy = minY + rng() * areaH;
      ctx.fillStyle = pal.tones[Math.floor(rng() * pal.tones.length)];
      ctx.globalAlpha = 0.52 + rng() * 0.38;
      if (pal.streakStyle === 'straw') {
        const len = 3 + rng() * 6.5;
        const ang = rng() * Math.PI;
        ctx.strokeStyle = ctx.fillStyle;
        ctx.lineWidth = 1.2 + rng() * 1.0;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
        ctx.stroke();
      } else {
        const r = pal.streakStyle === 'bloom' ? 1.8 + rng() * 3.0 : 1.4 + rng() * 2.8;
        ctx.fillRect(sx - r * 0.5, sy - r * 0.5, r * 1.2, r);
      }
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    // Corresponding bump polygon
    bctx.save();
    bctx.beginPath();
    field.points.forEach((pt, idx) => {
      const [bx, by] = worldToPx(pt.x, pt.z, BUMP_SIZE);
      if (idx === 0) bctx.moveTo(bx, by);
      else bctx.lineTo(bx, by);
    });
    bctx.closePath();
    bctx.fillStyle = `rgb(${pal.bumpBase},${pal.bumpBase},${pal.bumpBase})`;
    bctx.fill();
    bctx.clip();
    const bScale = BUMP_SIZE / SIZE;
    const bStipples = Math.min(180, Math.max(24, Math.floor(stippleCount * 0.4)));
    for (let i = 0; i < bStipples; i++) {
      const v = Math.max(40, Math.min(235, Math.round(pal.bumpBase + (rng() - 0.5) * 90)));
      bctx.fillStyle = `rgb(${v},${v},${v})`;
      bctx.fillRect(
        (minX + rng() * areaW) * bScale,
        (minY + rng() * areaH) * bScale,
        2.2,
        2.2
      );
    }
    bctx.restore();
  }

  // 2. Paint narrow, slightly organic grassy-earthen bunds (ails / আইল) along clear sub-field borders
  // Clipped cleanly around all 16 crop fields, farm roads, Control Center courtyard, flower gardens, and Charging Station.
  const filteredBundEdges: BundEdge[] = [];
  for (const edge of layout.bundEdges) {
    const subs = getClearBundSubSegments(edge.a.x, edge.a.z, edge.b.x, edge.b.z, 0.28, 0.45);
    for (const s of subs) {
      filteredBundEdges.push(s);
    }
  }

  const drawBundLayer = (
    targetCtx: CanvasRenderingContext2D,
    canvasSize: number,
    strokeStyle: string,
    lineWidthPx: number,
    alpha = 1
  ) => {
    targetCtx.save();
    targetCtx.strokeStyle = strokeStyle;
    targetCtx.lineWidth = lineWidthPx;
    targetCtx.lineCap = 'round';
    targetCtx.lineJoin = 'round';
    targetCtx.globalAlpha = alpha;
    targetCtx.beginPath();
    for (const edge of filteredBundEdges) {
      const [ax, ay] = worldToPx(edge.a.x, edge.a.z, canvasSize);
      const [bx, by] = worldToPx(edge.b.x, edge.b.z, canvasSize);
      targetCtx.moveTo(ax, ay);
      targetCtx.lineTo(bx, by);
    }
    targetCtx.stroke();
    targetCtx.restore();
  };

  drawBundLayer(ctx, SIZE, '#2f4d14', 8.5, 0.55); // subtle edge shadow
  drawBundLayer(ctx, SIZE, '#557524', 5.6, 0.92); // grassy bund ridge
  drawBundLayer(ctx, SIZE, '#a38958', 2.4, 0.78); // narrow walked dirt footpath

  // Highlight bund ridges in bump map so low sunlight catches every field divider!
  drawBundLayer(bctx, BUMP_SIZE, 'rgb(218,218,218)', 3.6, 0.95);

  const albedo = new THREE.CanvasTexture(albedoCanvas);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = THREE.ClampToEdgeWrapping;
  albedo.wrapT = THREE.ClampToEdgeWrapping;
  albedo.anisotropy = maxAniso;
  albedo.needsUpdate = true;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = THREE.ClampToEdgeWrapping;
  bump.wrapT = THREE.ClampToEdgeWrapping;
  bump.anisotropy = maxAniso;
  bump.needsUpdate = true;

  return { albedo, bump };
}
