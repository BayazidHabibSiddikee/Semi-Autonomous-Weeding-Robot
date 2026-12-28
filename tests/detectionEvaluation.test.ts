import { describe, expect, it } from 'vitest';
import { boxIou, detectionRates, normalizePixelDetection, parseDetectionAnnotations, scoreDetections } from '../src/game/detectionEvaluation';

const box = { label:'weed', xmin:0.1, ymin:0.2, xmax:0.5, ymax:0.6 };
describe('labeled detection evaluation', () => {
  it('normalizes pixel coordinates and computes intersection over union', () => {
    expect(normalizePixelDetection({xmin:10,ymin:20,xmax:50,ymax:60},100,100)).toEqual({
      xmin:0.1,ymin:0.2,xmax:0.5,ymax:0.6,
    });
    expect(boxIou(box,box)).toBeCloseTo(1);
    expect(() => normalizePixelDetection(box,0,100)).toThrow();
  });
  it('matches each truth once, by label and confidence', () => {
    const counts = scoreDetections([
      {...box,label:' WEED ',score:0.9}, {...box,score:0.8}, {...box,label:'crop',score:0.7},
    ], [box,{...box,label:'grass'}]);
    expect(counts).toEqual({truePositives:1,falsePositives:2,falseNegatives:1});
    expect(detectionRates(counts)).toEqual({precision:1/3,recall:1/2,f1:2/5});
  });
  it('handles negative images, missing predictions and invalid annotations', () => {
    expect(parseDetectionAnnotations('[]')).toEqual([]);
    expect(parseDetectionAnnotations(JSON.stringify([box]))).toEqual([box]);
    expect(detectionRates(scoreDetections([],[]))).toEqual({precision:null,recall:null,f1:null});
    expect(scoreDetections([], [box]).falseNegatives).toBe(1);
    expect(() => parseDetectionAnnotations('[{"label":"weed","xmin":0.8,"ymin":0,"xmax":0.2,"ymax":1}]')).toThrow();
    expect(() => parseDetectionAnnotations('{}')).toThrow();
    expect(() => scoreDetections([{...box,score:1}], [box],0)).toThrow();
  });
});
