import { FoliageBlob } from './cropRowVision';

export type CropContextId = 'auto' | 'corn_seedling' | 'soybean_row' | 'tomato_bed';

export type BotanicalSpeciesId =
  | 'palmer_amaranth'
  | 'corn_seedling'
  | 'yellow_nutsedge'
  | 'common_lambsquarters'
  | 'waterhemp'
  | 'soybean_seedling'
  | 'tomato_transplant';

export type SpeciesGuild = 'Weed' | 'Crop';

export type ClassifierActionDecision =
  | 'LASER TARGET'
  | 'PROTECT CROP'
  | 'AMBIGUOUS HOLD';

export interface SpeciesConfidenceScore {
  speciesId: BotanicalSpeciesId;
  label: string;
  shortLabel: string;
  scientificName: string;
  guild: SpeciesGuild;
  probabilityPct: number; // 0..100, calibrated softmax across all 7 species
  featureCue: string;
}

export interface BlobSpeciesClassification {
  blobId: number;
  topSpeciesId: BotanicalSpeciesId;
  topLabel: string;
  topShortLabel: string;
  scientificName: string;
  topGuild: SpeciesGuild;
  topConfidencePct: number;
  runnerUpLabel: string;
  runnerUpConfidencePct: number;
  marginPct: number;
  cropProbabilityPct: number;
  weedProbabilityPct: number;
  decision: ClassifierActionDecision;
  scores: SpeciesConfidenceScore[];
  features: {
    footprintMm2: number;
    aspectRatio: number;
    fillFactorPct: number;
    meanExg: number;
    redGreenRatio: number;
    blueGreenRatio: number;
    rowProximityLabel: 'In-Row Band' | 'Row Margin' | 'Inter-Row Furrow';
  };
}

export interface FrameSpeciesBreakdownSummary {
  cropContext: CropContextId;
  safetyMarginPct: number;
  classifications: BlobSpeciesClassification[];
  weedCount: number;
  cropCount: number;
  ambiguousCount: number;
  meanMarginPct: number;
  aggregateWeedPct: number;
  aggregateCropPct: number;
  speciesCounts: Array<{
    speciesId: BotanicalSpeciesId;
    label: string;
    guild: SpeciesGuild;
    count: number;
    avgConfidencePct: number;
  }>;
}

interface SpeciesCatalogEntry {
  id: BotanicalSpeciesId;
  label: string;
  shortLabel: string;
  scientificName: string;
  guild: SpeciesGuild;
  defaultCue: string;
}

export const BOTANICAL_SPECIES_CATALOG: Record<BotanicalSpeciesId, SpeciesCatalogEntry> = {
  palmer_amaranth: {
    id: 'palmer_amaranth',
    label: 'Palmer Amaranth',
    shortLabel: 'P. Amaranth',
    scientificName: 'Amaranthus palmeri',
    guild: 'Weed',
    defaultCue: 'Ovate broadleaf rosette · reddish petiole tint',
  },
  corn_seedling: {
    id: 'corn_seedling',
    label: 'Corn Seedling',
    shortLabel: 'Corn',
    scientificName: 'Zea mays',
    guild: 'Crop',
    defaultCue: 'In-row monocot blades · high chlorophyll vigor',
  },
  yellow_nutsedge: {
    id: 'yellow_nutsedge',
    label: 'Yellow Nutsedge',
    shortLabel: 'Nutsedge',
    scientificName: 'Cyperus esculentus',
    guild: 'Weed',
    defaultCue: 'Linear radiating sedge blades · yellow-green hue',
  },
  common_lambsquarters: {
    id: 'common_lambsquarters',
    label: 'Common Lambsquarters',
    shortLabel: 'Lambsquarters',
    scientificName: 'Chenopodium album',
    guild: 'Weed',
    defaultCue: 'Powdery blue-green cuticle · compact lobed crown',
  },
  waterhemp: {
    id: 'waterhemp',
    label: 'Waterhemp',
    shortLabel: 'Waterhemp',
    scientificName: 'Amaranthus tuberculatus',
    guild: 'Weed',
    defaultCue: 'Lanceolate glossy leaves · deep green reflectance',
  },
  soybean_seedling: {
    id: 'soybean_seedling',
    label: 'Soybean Seedling',
    shortLabel: 'Soybean',
    scientificName: 'Glycine max',
    guild: 'Crop',
    defaultCue: 'Trifoliate broad canopy · dense row alignment',
  },
  tomato_transplant: {
    id: 'tomato_transplant',
    label: 'Tomato Transplant',
    shortLabel: 'Tomato',
    scientificName: 'Solanum lycopersicum',
    guild: 'Crop',
    defaultCue: 'Pinnate compound canopy · high ExG footprint',
  },
};

const ALL_SPECIES_IDS: BotanicalSpeciesId[] = [
  'palmer_amaranth',
  'corn_seedling',
  'yellow_nutsedge',
  'common_lambsquarters',
  'waterhemp',
  'soybean_seedling',
  'tomato_transplant',
];

function gaussianAffinity(val: number, center: number, sigma: number): number {
  const z = (val - center) / Math.max(1e-4, sigma);
  return Math.exp(-0.5 * z * z);
}

/**
 * Classifies each real connected-component blob into a calibrated 7-species probability distribution
 * using pixel-measured RGB pigment ratios, Excess Green (ExG), canopy footprint (mm^2), aspect ratio,
 * fill compactness, and furrow/row spatial priors.
 */
export function classifyFrameSpecies(
  blobs: FoliageBlob[],
  cropContext: CropContextId = 'auto',
  safetyMarginPct = 15
): FrameSpeciesBreakdownSummary {
  const classifications: BlobSpeciesClassification[] = blobs.map((blob) => {
    const footprintMm2 = blob.groundAreaMm2;
    const aspectRatio = blob.elongation;
    const fill = blob.fillRatio;
    const exg = blob.meanExg;
    const safeG = Math.max(12, blob.meanGreen);
    const rgRatio = blob.meanRed / safeG;
    const bgRatio = blob.meanBlue / safeG;

    // Spatial distance from frame center: planted furrow rows sit near outer thirds (centerX < 0.28 or > 0.72)
    const distFromCenter = Math.abs(blob.centerX - 0.5);
    const isInRowZone = distFromCenter >= 0.27;
    const isRowMargin = distFromCenter >= 0.19 && distFromCenter < 0.27;
    const rowProximityLabel: 'In-Row Band' | 'Row Margin' | 'Inter-Row Furrow' = isInRowZone
      ? 'In-Row Band'
      : isRowMargin
      ? 'Row Margin'
      : 'Inter-Row Furrow';

    const isCropAnchor = blob.classification === 'crop_canopy';

    // Raw log-evidence logits per species (grounded directly in measured blob morphology & RGB)
    const logits: Record<BotanicalSpeciesId, number> = {
      palmer_amaranth: 0,
      corn_seedling: 0,
      yellow_nutsedge: 0,
      common_lambsquarters: 0,
      waterhemp: 0,
      soybean_seedling: 0,
      tomato_transplant: 0,
    };

    // 1. Palmer Amaranth (Amaranthus palmeri): inter-row broadleaf rosette, moderate compactness, reddish petiole bias (higher R/G)
    logits.palmer_amaranth =
      (isCropAnchor ? -1.4 : 1.15) +
      (isInRowZone ? -0.9 : 0.75) +
      1.35 * gaussianAffinity(aspectRatio, 1.38, 0.45) +
      1.15 * gaussianAffinity(rgRatio, 0.62, 0.11) +
      0.85 * gaussianAffinity(footprintMm2, 950, 620) +
      0.5 * gaussianAffinity(fill, 0.58, 0.16);

    // 2. Yellow Nutsedge (Cyperus esculentus): narrow elongated sedge blades, yellow-green pigment (high R/G, low B/G)
    logits.yellow_nutsedge =
      (isCropAnchor ? -1.5 : 0.95) +
      (isInRowZone ? -0.7 : 0.55) +
      1.85 * gaussianAffinity(aspectRatio, 2.35, 0.55) +
      1.0 * gaussianAffinity(rgRatio, 0.7, 0.1) +
      0.7 * gaussianAffinity(bgRatio, 0.3, 0.08) +
      0.4 * (aspectRatio >= 1.75 ? 0.65 : -0.35);

    // 3. Common Lambsquarters (Chenopodium album): pale blue-green powdery leaf surface (higher B/G, compact silhouette)
    logits.common_lambsquarters =
      (isCropAnchor ? -1.35 : 0.88) +
      (isInRowZone ? -0.75 : 0.5) +
      1.45 * gaussianAffinity(bgRatio, 0.64, 0.11) +
      0.95 * gaussianAffinity(fill, 0.62, 0.14) +
      0.75 * gaussianAffinity(footprintMm2, 620, 420);

    // 4. Waterhemp (Amaranthus tuberculatus): lanceolate glossy dark green (lower R/G, higher ExG, intermediate aspect)
    logits.waterhemp =
      (isCropAnchor ? -1.35 : 0.92) +
      (isInRowZone ? -0.75 : 0.5) +
      1.15 * gaussianAffinity(aspectRatio, 1.75, 0.42) +
      1.15 * gaussianAffinity(rgRatio, 0.44, 0.09) +
      0.85 * gaussianAffinity(exg, 82, 24);

    // 5. Corn Seedling (Zea mays): strong row-aligned canopy OR borderline volunteer monocot
    const cornContextBoost =
      cropContext === 'corn_seedling' ? 1.55 : cropContext === 'auto' ? 0.85 : -0.45;
    logits.corn_seedling =
      (isCropAnchor ? 1.95 : -0.95) +
      (isInRowZone ? 1.35 : isRowMargin ? 0.45 : -0.85) +
      cornContextBoost +
      0.9 * gaussianAffinity(aspectRatio, 2.1, 0.75) +
      0.8 * gaussianAffinity(footprintMm2, 2600, 1400);

    // 6. Soybean Seedling (Glycine max): dense trifoliate row canopy, high fill ratio
    const soyContextBoost =
      cropContext === 'soybean_row' ? 1.65 : cropContext === 'auto' ? 0.45 : -0.5;
    logits.soybean_seedling =
      (isCropAnchor ? 1.75 : -1.1) +
      (isInRowZone ? 1.15 : isRowMargin ? 0.2 : -0.95) +
      soyContextBoost +
      1.0 * gaussianAffinity(fill, 0.68, 0.14) +
      0.7 * gaussianAffinity(aspectRatio, 1.35, 0.45);

    // 7. Tomato Transplant (Solanum lycopersicum): broad tall canopy with high ExG
    const tomatoContextBoost =
      cropContext === 'tomato_bed' ? 1.65 : cropContext === 'auto' ? 0.25 : -0.55;
    logits.tomato_transplant =
      (isCropAnchor ? 1.65 : -1.25) +
      (isInRowZone ? 1.1 : -1.0) +
      tomatoContextBoost +
      0.95 * gaussianAffinity(exg, 92, 28) +
      0.8 * gaussianAffinity(footprintMm2, 3400, 1600);

    // Softmax calibration
    const maxLogit = Math.max(...ALL_SPECIES_IDS.map((id) => logits[id]));
    const exps = ALL_SPECIES_IDS.map((id) => Math.exp(logits[id] - maxLogit));
    const sumExp = exps.reduce((a, b) => a + b, 0);

    const rawProbs = ALL_SPECIES_IDS.map((id, idx) => ({
      id,
      pct: (exps[idx] / Math.max(1e-9, sumExp)) * 100,
    }));

    // Round to 1 decimal place while preserving exact 100.0% sum
    const rounded = rawProbs.map((p) => Number(p.pct.toFixed(1)));
    const diff = Number((100 - rounded.reduce((a, b) => a + b, 0)).toFixed(1));
    let maxIdx = 0;
    for (let i = 1; i < rounded.length; i++) {
      if (rounded[i] > rounded[maxIdx]) maxIdx = i;
    }
    rounded[maxIdx] = Number((rounded[maxIdx] + diff).toFixed(1));

    const cueFor = (id: BotanicalSpeciesId): string => {
      if (id === 'palmer_amaranth') {
        return rgRatio > 0.56
          ? `Reddish petiole R/G ${rgRatio.toFixed(2)} · rosette AR ${aspectRatio.toFixed(2)}`
          : BOTANICAL_SPECIES_CATALOG[id].defaultCue;
      }
      if (id === 'yellow_nutsedge') {
        return `Elongated blade AR ${aspectRatio.toFixed(2)} · yellow-green hue`;
      }
      if (id === 'common_lambsquarters') {
        return `Pale blue-green B/G ${bgRatio.toFixed(2)} · ${Math.round(fill * 100)}% fill`;
      }
      if (id === 'waterhemp') {
        return `Glossy dark-green ExG ${exg.toFixed(0)} · lanceolate AR ${aspectRatio.toFixed(2)}`;
      }
      if (id === 'corn_seedling') {
        return `${rowProximityLabel} · ${Math.round(footprintMm2)} mm² canopy footprint`;
      }
      if (id === 'soybean_seedling') {
        return `${rowProximityLabel} · ${Math.round(fill * 100)}% trifoliate fill`;
      }
      return `${rowProximityLabel} · ExG ${exg.toFixed(0)} canopy`;
    };

    const scores: SpeciesConfidenceScore[] = ALL_SPECIES_IDS.map((id, idx) => {
      const meta = BOTANICAL_SPECIES_CATALOG[id];
      return {
        speciesId: id,
        label: meta.label,
        shortLabel: meta.shortLabel,
        scientificName: meta.scientificName,
        guild: meta.guild,
        probabilityPct: Math.max(0, rounded[idx]),
        featureCue: cueFor(id),
      };
    }).sort((a, b) => b.probabilityPct - a.probabilityPct);

    const top = scores[0];
    const runnerUp = scores[1];
    const marginPct = Number((top.probabilityPct - runnerUp.probabilityPct).toFixed(1));

    const cropProbabilityPct = Number(
      scores
        .filter((s) => s.guild === 'Crop')
        .reduce((acc, s) => acc + s.probabilityPct, 0)
        .toFixed(1)
    );
    const weedProbabilityPct = Number(Math.max(0, 100 - cropProbabilityPct).toFixed(1));

    let decision: ClassifierActionDecision;
    if (top.guild === 'Crop' || cropProbabilityPct >= 35) {
      decision = 'PROTECT CROP';
    } else if (marginPct < safetyMarginPct || weedProbabilityPct < 65) {
      decision = 'AMBIGUOUS HOLD';
    } else {
      decision = 'LASER TARGET';
    }

    return {
      blobId: blob.id,
      topSpeciesId: top.speciesId,
      topLabel: top.label,
      topShortLabel: top.shortLabel,
      scientificName: top.scientificName,
      topGuild: top.guild,
      topConfidencePct: top.probabilityPct,
      runnerUpLabel: runnerUp.label,
      runnerUpConfidencePct: runnerUp.probabilityPct,
      marginPct,
      cropProbabilityPct,
      weedProbabilityPct,
      decision,
      scores,
      features: {
        footprintMm2: Math.round(footprintMm2),
        aspectRatio: Number(aspectRatio.toFixed(2)),
        fillFactorPct: Math.round(fill * 100),
        meanExg: Math.round(exg),
        redGreenRatio: Number(rgRatio.toFixed(2)),
        blueGreenRatio: Number(bgRatio.toFixed(2)),
        rowProximityLabel,
      },
    };
  });

  const weedCount = classifications.filter((c) => c.decision === 'LASER TARGET').length;
  const cropCount = classifications.filter((c) => c.decision === 'PROTECT CROP').length;
  const ambiguousCount = classifications.filter((c) => c.decision === 'AMBIGUOUS HOLD').length;
  const meanMarginPct =
    classifications.length > 0
      ? Number(
          (
            classifications.reduce((sum, c) => sum + c.marginPct, 0) /
            classifications.length
          ).toFixed(1)
        )
      : 0;

  const aggregateWeedPct =
    classifications.length > 0
      ? Number(
          (
            classifications.reduce((sum, c) => sum + c.weedProbabilityPct, 0) /
            classifications.length
          ).toFixed(1)
        )
      : 0;
  const aggregateCropPct =
    classifications.length > 0
      ? Number((100 - aggregateWeedPct).toFixed(1))
      : 0;

  const countMap = new Map<
    BotanicalSpeciesId,
    { count: number; confSum: number }
  >();
  for (const c of classifications) {
    const prev = countMap.get(c.topSpeciesId) ?? { count: 0, confSum: 0 };
    countMap.set(c.topSpeciesId, {
      count: prev.count + 1,
      confSum: prev.confSum + c.topConfidencePct,
    });
  }

  const speciesCounts = Array.from(countMap.entries())
    .map(([speciesId, stats]) => ({
      speciesId,
      label: BOTANICAL_SPECIES_CATALOG[speciesId].label,
      guild: BOTANICAL_SPECIES_CATALOG[speciesId].guild,
      count: stats.count,
      avgConfidencePct: Number((stats.confSum / stats.count).toFixed(1)),
    }))
    .sort((a, b) => b.count - a.count || b.avgConfidencePct - a.avgConfidencePct);

  return {
    cropContext,
    safetyMarginPct,
    classifications,
    weedCount,
    cropCount,
    ambiguousCount,
    meanMarginPct,
    aggregateWeedPct,
    aggregateCropPct,
    speciesCounts,
  };
}
