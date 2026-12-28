export interface DetectionBox { xmin: number; ymin: number; xmax: number; ymax: number }
export interface LabeledDetection extends DetectionBox { label: string }
export interface ScoredDetection extends LabeledDetection { score: number }
export interface DetectionCounts { truePositives: number; falsePositives: number; falseNegatives: number }
export const normalizeDetectionLabel = (label: string) => label.trim().toLowerCase().replace(/\s+/g, ' ');
function validBox(box: DetectionBox): boolean {
  return [box.xmin,box.ymin,box.xmax,box.ymax].every(Number.isFinite) &&
    box.xmin >= 0 && box.ymin >= 0 && box.xmax <= 1 && box.ymax <= 1 &&
    box.xmax > box.xmin && box.ymax > box.ymin;
}
export function parseDetectionAnnotations(text: string): LabeledDetection[] {
  if (text.length > 65536) throw new Error('Annotations exceed the size limit.');
  let data: unknown;
  try { data = JSON.parse(text); } catch { throw new Error('Annotations must be a JSON array.'); }
  if (!Array.isArray(data) || data.length > 100) throw new Error('Use an array of at most 100 boxes.');
  return data.map((item: unknown) => {
    if (!item || typeof item !== 'object') throw new Error('Invalid annotation box.');
    const box = item as LabeledDetection;
    if (typeof box.label !== 'string' || !box.label.trim() || box.label.length > 100 || !validBox(box)) {
      throw new Error('Each box needs a label and ordered coordinates between 0 and 1.');
    }
    return { label:normalizeDetectionLabel(box.label), xmin:box.xmin, ymin:box.ymin, xmax:box.xmax, ymax:box.ymax };
  });
}
export function boxIou(a: DetectionBox, b: DetectionBox): number {
  const intersection = Math.max(0,Math.min(a.xmax,b.xmax)-Math.max(a.xmin,b.xmin)) *
    Math.max(0,Math.min(a.ymax,b.ymax)-Math.max(a.ymin,b.ymin));
  const union = (a.xmax-a.xmin)*(a.ymax-a.ymin) + (b.xmax-b.xmin)*(b.ymax-b.ymin) - intersection;
  return union > 0 ? intersection / union : 0;
}
export function normalizePixelDetection(box: DetectionBox, width: number, height: number): DetectionBox {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0 ||
      ![box.xmin,box.ymin,box.xmax,box.ymax].every(Number.isFinite)) throw new Error('Invalid detection dimensions.');
  const clamp = (n: number) => Math.max(0,Math.min(1,n));
  const normalized = { xmin:clamp(box.xmin/width), ymin:clamp(box.ymin/height),
    xmax:clamp(box.xmax/width), ymax:clamp(box.ymax/height) };
  if (!validBox(normalized)) throw new Error('Invalid detection box.');
  return normalized;
}
export function scoreDetections(predictions: ScoredDetection[], truth: LabeledDetection[], iouThreshold = 0.5): DetectionCounts {
  if (!Number.isFinite(iouThreshold) || iouThreshold <= 0 || iouThreshold > 1 ||
      predictions.some(p => !validBox(p) || !Number.isFinite(p.score) || typeof p.label !== 'string') ||
      truth.some(t => !validBox(t) || typeof t.label !== 'string')) throw new Error('Invalid detection inputs.');
  const used = new Set<number>();
  let tp = 0, fp = 0;
  for (const prediction of [...predictions].sort((a,b) => b.score-a.score)) {
    let best = -1, overlap = 0;
    truth.forEach((target,i) => {
      if (used.has(i) || normalizeDetectionLabel(target.label) !== normalizeDetectionLabel(prediction.label)) return;
      const iou = boxIou(prediction,target);
      if (iou >= iouThreshold && iou > overlap) { best = i; overlap = iou; }
    });
    if (best >= 0) { used.add(best); tp++; } else fp++;
  }
  return { truePositives:tp, falsePositives:fp, falseNegatives:truth.length-used.size };
}
export function detectionRates(counts: DetectionCounts) {
  const { truePositives:tp, falsePositives:fp, falseNegatives:fn } = counts;
  return { precision:tp+fp ? tp/(tp+fp) : null, recall:tp+fn ? tp/(tp+fn) : null,
    f1:2*tp+fp+fn ? 2*tp/(2*tp+fp+fn) : null };
}
