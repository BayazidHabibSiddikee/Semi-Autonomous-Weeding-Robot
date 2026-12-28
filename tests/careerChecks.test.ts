import { describe, expect, it } from 'vitest';
import { CAREER_CHECKS, getCareerCheck, normalizeCareerChecks } from '../src/game/careerChecks';
import levels from '../functions/careerLevels.json';
import { careerChecksBn } from '../src/i18n/careerChecksBn';
import { careerLevelsBn, objectiveBn, careerHintsBn } from '../src/i18n/careerBn';

describe('career knowledge checks',()=>{
  it('covers each level transition with one usable question',()=>{
    expect(CAREER_CHECKS.map(c=>c.level)).toEqual(levels.slice(1).map(l=>l.level));
    for (const check of CAREER_CHECKS) {
      expect(check.question.length).toBeGreaterThan(10);
      expect(check.explanation.length).toBeGreaterThan(10);
      expect(new Set(check.answers.map(a=>a.id)).size).toBe(check.answers.length);
      expect(check.answers.filter(a=>a.id===check.correctId)).toHaveLength(1);
      expect(getCareerCheck(check.level)).toBe(check);
      expect(careerChecksBn[check.level].answers).toHaveLength(check.answers.length);
      expect(careerChecksBn[check.level].question).toBeTruthy();
      expect(careerLevelsBn[check.level].description).toBeTruthy();
    }
  });
  it('provides Bengali labels and hints for every objective type',()=>{
    for (const id of ['farmStage','weeds','harvests','cropSalesFc','cashReserveFc','lifetimeEarningsFc','extraParts','requiredPartId','programWires']) {
      expect(objectiveBn[id]).toBeTruthy();
      expect(careerHintsBn[id]).toBeTruthy();
    }
  });
  it('normalizes legacy and malformed saved checks',()=>{
    expect(normalizeCareerChecks(undefined)).toEqual([]);
    expect(normalizeCareerChecks([10,2,2,1,11,'3',2.5,null])).toEqual([2,10]);
    expect(getCareerCheck(11)).toBeUndefined();
  });
});
