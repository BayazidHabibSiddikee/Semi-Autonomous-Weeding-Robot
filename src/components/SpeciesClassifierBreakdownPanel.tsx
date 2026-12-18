import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Crosshair,
  GitCompareArrows,
  Image as ImageIcon,
  ShieldCheck,
  Sprout,
} from 'lucide-react';
import { FoliageBlob } from '../vision/cropRowVision';
import {
  BlobSpeciesClassification,
  CropContextId,
  FrameSpeciesBreakdownSummary,
} from '../vision/speciesClassifier';

interface Props {
  blobs: FoliageBlob[];
  summary: FrameSpeciesBreakdownSummary;
  isLive: boolean;
  cropContext: CropContextId;
  onChangeCropContext: (ctx: CropContextId) => void;
  safetyMarginPct: number;
  onChangeSafetyMarginPct: (pct: number) => void;
  selectedBlobId: number | null;
  onSelectBlob: (blobId: number) => void;
  onLoadSampleField: () => void;
}

const CROP_CONTEXT_OPTIONS: Array<{ id: CropContextId; label: string }> = [
  { id: 'auto', label: 'Auto Row' },
  { id: 'corn_seedling', label: 'Corn (Zea mays)' },
  { id: 'soybean_row', label: 'Soybean (Glycine max)' },
  { id: 'tomato_bed', label: 'Tomato Bed' },
];

type GuildFilter = 'all' | 'weed' | 'crop';

export const SpeciesClassifierBreakdownPanel: React.FC<Props> = ({
  blobs,
  summary,
  isLive,
  cropContext,
  onChangeCropContext,
  safetyMarginPct,
  onChangeSafetyMarginPct,
  selectedBlobId,
  onSelectBlob,
  onLoadSampleField,
}) => {
  const [guildFilter, setGuildFilter] = useState<GuildFilter>('all');

  const filteredClassifications = useMemo(() => {
    if (guildFilter === 'weed') {
      return summary.classifications.filter((c) => c.topGuild === 'Weed');
    }
    if (guildFilter === 'crop') {
      return summary.classifications.filter((c) => c.topGuild === 'Crop');
    }
    return summary.classifications;
  }, [guildFilter, summary.classifications]);

  const activeClassification: BlobSpeciesClassification | null = useMemo(() => {
    if (summary.classifications.length === 0) return null;
    if (selectedBlobId !== null) {
      const exact = summary.classifications.find((c) => c.blobId === selectedBlobId);
      if (exact) return exact;
    }
    // Prefer an interesting weed specimen (e.g. Palmer Amaranth) if no blob is explicitly locked
    const firstWeed = summary.classifications.find((c) => c.topGuild === 'Weed');
    return firstWeed ?? summary.classifications[0];
  }, [selectedBlobId, summary.classifications]);

  const activeBlob = useMemo(
    () =>
      activeClassification
        ? blobs.find((b) => b.id === activeClassification.blobId) ?? null
        : null,
    [activeClassification, blobs]
  );

  // Build head-to-head top weed vs. top crop comparison for the active specimen
  const headToHeadComparison = useMemo(() => {
    if (!activeClassification) return null;
    const topWeed = activeClassification.scores.find((s) => s.guild === 'Weed');
    const topCrop = activeClassification.scores.find((s) => s.guild === 'Crop');
    if (!topWeed || !topCrop) return null;
    return { topWeed, topCrop };
  }, [activeClassification]);

  return (
    <section
      aria-label="Multi-Class Weed vs. Crop Species Classifier"
      className="bg-white border border-emerald-900/10 rounded-lg p-5 space-y-5"
    >
      {/* Header & Precision Instrument Controls */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-emerald-900/10 pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <GitCompareArrows className="w-4 h-4 text-emerald-700 shrink-0" />
            <h3 className="text-sm font-semibold text-slate-900">
              Multi-Class Weed vs. Crop Species Classifier
            </h3>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {isLive
                ? `${summary.classifications.length} specimens · ${summary.weedCount} weed · ${summary.cropCount} crop · ${summary.ambiguousCount} hold`
                : 'Standby · 7 botanical classes'}
            </span>
          </div>
          <p className="text-xs text-slate-600">
            Softmax confidence breakdown across invasive weed species and protected crop seedlings from live pixel morphology, petiole R/G pigment bias, and row alignment.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            role="group"
            aria-label="Crop row context"
            className="flex items-center gap-1 p-1 bg-[#F4F8F5] border border-emerald-900/10 rounded-lg"
          >
            {CROP_CONTEXT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeCropContext(opt.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  cropContext === opt.id
                    ? 'bg-white text-[#174D36] font-semibold shadow-xs border border-emerald-900/10'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <label className="flex items-center gap-2 text-xs font-mono text-slate-600 tabular-nums bg-[#F8FBF9] border border-emerald-900/10 rounded-md px-2.5 py-1.5">
            <span className="whitespace-nowrap">Guard Margin</span>
            <input
              type="range"
              min={5}
              max={35}
              step={1}
              value={safetyMarginPct}
              onChange={(e) => onChangeSafetyMarginPct(Number(e.target.value))}
              className="w-20 accent-emerald-700 cursor-pointer"
            />
            <span className="font-semibold text-slate-900 w-8 text-right">
              {safetyMarginPct}%
            </span>
          </label>
        </div>
      </div>

      {/* Empty State when no camera/frame is loaded */}
      {summary.classifications.length === 0 ? (
        <div className="bg-[#F8FBF9] border border-dashed border-emerald-900/15 rounded-md p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="space-y-1 text-center sm:text-left">
            <div className="text-sm font-semibold text-slate-900">
              {isLive
                ? 'No plant specimens segmented in current frame'
                : 'Load a camera stream or field furrow plate to inspect species confidence meters'}
            </div>
            <p className="text-xs text-slate-600 max-w-2xl">
              Evaluates Palmer Amaranth, Yellow Nutsedge, Common Lambsquarters, and Waterhemp against Corn, Soybean, and Tomato seedlings with calibrated top-2 safety margins.
            </p>
          </div>
          <button
            type="button"
            onClick={onLoadSampleField}
            className="px-4 py-2 text-xs font-semibold rounded-md bg-[#174D36] hover:bg-[#1E6346] text-white flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <ImageIcon className="w-3.5 h-3.5 shrink-0" />
            <span>Load Sample Field</span>
          </button>
        </div>
      ) : (
        <>
          {/* Frame-Level Species Telemetry Strip (4-column KPI bar) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-[#F8FBF9] border border-emerald-900/10 rounded-md p-3">
              <div className="text-[11px] font-mono text-slate-500">
                Frame Weed vs. Crop Mass
              </div>
              <div className="mt-1 flex items-baseline gap-2 font-mono tabular-nums">
                <span className="text-lg font-bold text-rose-700">
                  {summary.aggregateWeedPct.toFixed(1)}%
                </span>
                <span className="text-xs text-slate-400">/</span>
                <span className="text-lg font-bold text-emerald-700">
                  {summary.aggregateCropPct.toFixed(1)}%
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full rounded bg-slate-200 overflow-hidden flex">
                <div
                  className="h-full bg-rose-500 transition-[width] duration-150"
                  style={{ width: `${summary.aggregateWeedPct}%` }}
                />
                <div
                  className="h-full bg-emerald-500 transition-[width] duration-150"
                  style={{ width: `${summary.aggregateCropPct}%` }}
                />
              </div>
            </div>

            <div className="bg-[#F8FBF9] border border-emerald-900/10 rounded-md p-3">
              <div className="text-[11px] font-mono text-slate-500">
                Actionable Weed Targets
              </div>
              <div className="mt-1 flex items-baseline gap-1.5 font-mono tabular-nums">
                <span className="text-lg font-bold text-rose-700">{summary.weedCount}</span>
                <span className="text-xs text-slate-500">
                  cleared · {summary.ambiguousCount} safety holds
                </span>
              </div>
              <div className="mt-1 text-[11px] font-mono text-slate-500 truncate">
                Margin ≥ {safetyMarginPct}% required
              </div>
            </div>

            <div className="bg-[#F8FBF9] border border-emerald-900/10 rounded-md p-3">
              <div className="text-[11px] font-mono text-slate-500">
                Protected Crop Canopies
              </div>
              <div className="mt-1 flex items-baseline gap-1.5 font-mono tabular-nums">
                <span className="text-lg font-bold text-emerald-700">{summary.cropCount}</span>
                <span className="text-xs text-slate-500">excluded from beam path</span>
              </div>
              <div className="mt-1 text-[11px] font-mono text-slate-500 truncate">
                Crop probability guard ≥ 35%
              </div>
            </div>

            <div className="bg-[#F8FBF9] border border-emerald-900/10 rounded-md p-3">
              <div className="text-[11px] font-mono text-slate-500">
                Mean Top-2 Class Margin
              </div>
              <div className="mt-1 flex items-baseline gap-1.5 font-mono tabular-nums">
                <span className="text-lg font-bold text-slate-900">
                  +{summary.meanMarginPct.toFixed(1)}%
                </span>
                <span className="text-xs text-slate-500">across {summary.speciesCounts.length} taxa</span>
              </div>
              <div className="mt-1 text-[11px] font-mono text-slate-500 truncate">
                {summary.speciesCounts[0]
                  ? `Dominant: ${summary.speciesCounts[0].label}`
                  : 'Evaluating'}
              </div>
            </div>
          </div>

          {/* 2-Column Split: Left Specimen Roster + Right Multi-Class Confidence Meters */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Left Column: Detected Specimens & Guild Filter */}
            <div className="lg:col-span-5 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-900">
                  Segmented Specimens ({filteredClassifications.length})
                </span>
                <div className="flex items-center gap-1 p-0.5 bg-[#F4F8F5] border border-emerald-900/10 rounded-md">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'weed', label: 'Weeds' },
                      { id: 'crop', label: 'Crops' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setGuildFilter(tab.id)}
                      className={`px-2 py-0.5 text-[11px] font-medium rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        guildFilter === tab.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="border border-emerald-900/10 rounded-md divide-y divide-emerald-900/10 max-h-[380px] overflow-y-auto bg-white">
                {filteredClassifications.length === 0 ? (
                  <div className="p-5 text-center text-xs font-mono text-slate-500">
                    No specimens match the selected filter in this frame.
                  </div>
                ) : (
                  filteredClassifications.map((item) => {
                    const isSelected = activeClassification?.blobId === item.blobId;
                    const isWeed = item.topGuild === 'Weed';
                    return (
                      <button
                        key={item.blobId}
                        type="button"
                        onClick={() => onSelectBlob(item.blobId)}
                        className={`w-full text-left px-3 py-2.5 transition-colors cursor-pointer flex flex-col gap-1.5 ${
                          isSelected
                            ? 'bg-[#EEF6F1]'
                            : 'bg-white hover:bg-[#F8FBF9]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0 flex items-center gap-2">
                            <span className="font-mono text-[11px] font-semibold text-slate-500 tabular-nums shrink-0">
                              #{item.blobId}
                            </span>
                            <span className="text-xs font-semibold text-slate-900 truncate">
                              {item.topLabel}
                            </span>
                            <span
                              className={`text-[11px] font-mono font-semibold shrink-0 ${
                                item.decision === 'PROTECT CROP'
                                  ? 'text-emerald-700'
                                  : item.decision === 'AMBIGUOUS HOLD'
                                  ? 'text-amber-700'
                                  : 'text-rose-700'
                              }`}
                            >
                              {item.decision === 'PROTECT CROP'
                                ? '· Crop'
                                : item.decision === 'AMBIGUOUS HOLD'
                                ? '· Hold'
                                : '· Weed'}
                            </span>
                          </div>
                          <span
                            className={`font-mono text-xs font-bold tabular-nums shrink-0 ${
                              isWeed ? 'text-rose-700' : 'text-emerald-700'
                            }`}
                          >
                            {item.topConfidencePct.toFixed(1)}%
                          </span>
                        </div>

                        {/* Compact Weed vs Crop split confidence bar */}
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-1.5 rounded bg-slate-200 overflow-hidden flex">
                            <div
                              className="h-full bg-rose-500"
                              style={{ width: `${item.weedProbabilityPct}%` }}
                            />
                            <div
                              className="h-full bg-emerald-500"
                              style={{ width: `${item.cropProbabilityPct}%` }}
                            />
                          </div>
                          <span className="font-mono text-[10px] text-slate-500 tabular-nums shrink-0">
                            vs {item.runnerUpLabel} ({item.runnerUpConfidencePct.toFixed(0)}%)
                          </span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>

              {/* Frame Species Inventory Breakdown */}
              {summary.speciesCounts.length > 0 && (
                <div className="bg-[#F8FBF9] border border-emerald-900/10 rounded-md p-3 space-y-2">
                  <div className="text-[11px] font-mono uppercase tracking-wide text-slate-500">
                    Detected Species Inventory
                  </div>
                  <div className="space-y-1.5">
                    {summary.speciesCounts.map((sp) => (
                      <div
                        key={sp.speciesId}
                        className="flex items-center justify-between text-xs font-mono tabular-nums"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`font-semibold truncate ${
                              sp.guild === 'Weed' ? 'text-rose-800' : 'text-emerald-800'
                            }`}
                          >
                            {sp.label}
                          </span>
                          <span className="text-[11px] text-slate-500 shrink-0">
                            · {sp.guild}
                          </span>
                        </div>
                        <span className="text-slate-700 shrink-0">
                          {sp.count}× · {sp.avgConfidencePct.toFixed(1)}% avg
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Right Column: Selected Specimen Multi-Class Species Confidence Meters */}
            {activeClassification && (
              <div className="lg:col-span-7 bg-[#F8FBF9] border border-emerald-900/10 rounded-md p-4 flex flex-col justify-between gap-4">
                {/* Specimen Header & Decision Status */}
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-emerald-900/10 pb-3">
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-slate-500 tabular-nums">
                        Specimen #{activeClassification.blobId}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <h4 className="text-base font-semibold text-slate-900">
                        {activeClassification.topLabel}
                      </h4>
                      <span className="text-xs italic text-slate-500">
                        ({activeClassification.scientificName})
                      </span>
                    </div>
                    <div className="text-xs font-mono text-slate-600 tabular-nums">
                      {activeClassification.features.rowProximityLabel}
                      {activeBlob
                        ? ` · Ground (${activeBlob.groundMm[0].toFixed(0)}, ${activeBlob.groundMm[1].toFixed(0)}) mm`
                        : ''}
                      {' · '}Margin +{activeClassification.marginPct.toFixed(1)}% over{' '}
                      {activeClassification.runnerUpLabel}
                    </div>
                  </div>

                  <div
                    className={`flex items-center gap-1.5 text-xs font-mono font-semibold shrink-0 ${
                      activeClassification.decision === 'PROTECT CROP'
                        ? 'text-emerald-700'
                        : activeClassification.decision === 'AMBIGUOUS HOLD'
                        ? 'text-amber-700'
                        : 'text-rose-700'
                    }`}
                  >
                    {activeClassification.decision === 'PROTECT CROP' ? (
                      <ShieldCheck className="w-4 h-4 shrink-0" />
                    ) : activeClassification.decision === 'AMBIGUOUS HOLD' ? (
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                    ) : (
                      <Crosshair className="w-4 h-4 shrink-0" />
                    )}
                    <span>{activeClassification.decision}</span>
                  </div>
                </div>

                {/* Head-to-Head Weed vs. Crop Confidence Meter */}
                {headToHeadComparison && (
                  <div className="bg-white border border-emerald-900/10 rounded-md p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums">
                      <span className="font-semibold text-rose-700">
                        Weed Total: {activeClassification.weedProbabilityPct.toFixed(1)}% (
                        {headToHeadComparison.topWeed.shortLabel}{' '}
                        {headToHeadComparison.topWeed.probabilityPct.toFixed(1)}%)
                      </span>
                      <span className="font-semibold text-emerald-700">
                        Crop Total: {activeClassification.cropProbabilityPct.toFixed(1)}% (
                        {headToHeadComparison.topCrop.shortLabel}{' '}
                        {headToHeadComparison.topCrop.probabilityPct.toFixed(1)}%)
                      </span>
                    </div>
                    <div className="h-3 w-full rounded bg-slate-100 overflow-hidden flex border border-slate-200">
                      <div
                        className="h-full bg-rose-500 transition-[width] duration-200"
                        style={{ width: `${activeClassification.weedProbabilityPct}%` }}
                        title={`Weed classes combined: ${activeClassification.weedProbabilityPct.toFixed(1)}%`}
                      />
                      <div
                        className="h-full bg-emerald-500 transition-[width] duration-200"
                        style={{ width: `${activeClassification.cropProbabilityPct}%` }}
                        title={`Crop classes combined: ${activeClassification.cropProbabilityPct.toFixed(1)}%`}
                      />
                    </div>
                  </div>
                )}

                {/* 7-Class Botanical Confidence Meters */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-[11px] font-mono text-slate-500">
                    <span>MULTI-CLASS SOFTMAX DISTRIBUTION (7 SPECIES)</span>
                    <span>CONFIDENCE %</span>
                  </div>
                  <div className="space-y-2">
                    {activeClassification.scores.map((score, idx) => {
                      const isTop = idx === 0;
                      const isWeed = score.guild === 'Weed';
                      const barColor = isWeed
                        ? isTop
                          ? 'bg-rose-600'
                          : 'bg-rose-400/75'
                        : isTop
                        ? 'bg-emerald-600'
                        : 'bg-emerald-400/75';

                      return (
                        <div key={score.speciesId} className="space-y-1">
                          <div className="flex items-baseline justify-between gap-2 text-xs">
                            <div className="min-w-0 flex items-baseline gap-1.5">
                              <Sprout
                                className={`w-3 h-3 shrink-0 self-center ${
                                  isWeed ? 'text-rose-600' : 'text-emerald-600'
                                }`}
                              />
                              <span
                                className={`font-medium truncate ${
                                  isTop ? 'font-semibold text-slate-900' : 'text-slate-700'
                                }`}
                              >
                                {score.label}
                              </span>
                              <span className="hidden sm:inline text-[11px] text-slate-400 italic truncate">
                                {score.scientificName}
                              </span>
                              <span
                                className={`text-[10px] font-mono font-semibold shrink-0 ${
                                  isWeed ? 'text-rose-700' : 'text-emerald-700'
                                }`}
                              >
                                · {score.guild}
                              </span>
                            </div>
                            <span
                              className={`font-mono tabular-nums text-xs shrink-0 ${
                                isTop
                                  ? isWeed
                                    ? 'font-bold text-rose-700'
                                    : 'font-bold text-emerald-700'
                                  : 'text-slate-700'
                              }`}
                            >
                              {score.probabilityPct.toFixed(1)}%
                            </span>
                          </div>

                          <div className="h-2 w-full rounded bg-slate-200/80 overflow-hidden">
                            <div
                              className={`h-full rounded transition-[width] duration-200 ${barColor}`}
                              style={{ width: `${Math.max(1.5, score.probabilityPct)}%` }}
                            />
                          </div>

                          {idx < 3 && (
                            <div className="text-[11px] font-mono text-slate-500">
                              {score.featureCue}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Measured Morphological & Spectral Feature Vector */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-3 border-t border-emerald-900/10 text-xs font-mono tabular-nums">
                  <div className="bg-white border border-emerald-900/10 rounded px-2.5 py-1.5">
                    <div className="text-[10px] text-slate-400">Footprint</div>
                    <div className="font-semibold text-slate-900">
                      {activeClassification.features.footprintMm2} mm²
                    </div>
                  </div>
                  <div className="bg-white border border-emerald-900/10 rounded px-2.5 py-1.5">
                    <div className="text-[10px] text-slate-400">Aspect Ratio</div>
                    <div className="font-semibold text-slate-900">
                      {activeClassification.features.aspectRatio.toFixed(2)}×
                    </div>
                  </div>
                  <div className="bg-white border border-emerald-900/10 rounded px-2.5 py-1.5">
                    <div className="text-[10px] text-slate-400">Canopy Fill</div>
                    <div className="font-semibold text-slate-900">
                      {activeClassification.features.fillFactorPct}%
                    </div>
                  </div>
                  <div className="bg-white border border-emerald-900/10 rounded px-2.5 py-1.5">
                    <div className="text-[10px] text-slate-400">Pigment R/G · ExG</div>
                    <div className="font-semibold text-slate-900">
                      {activeClassification.features.redGreenRatio.toFixed(2)} ·{' '}
                      {activeClassification.features.meanExg}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
};
