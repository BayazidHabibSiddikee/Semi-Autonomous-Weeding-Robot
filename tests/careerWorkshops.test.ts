import { describe, expect, it } from 'vitest';
import { CAREER_WORKSHOPS, canOpenWorkshop, normalizeWorkshopProgress } from '../src/game/careerWorkshops';

describe('career workshops', () => {
  it('provides one reachable challenge per career level', () => {
    expect(CAREER_WORKSHOPS.map(w=>w.level)).toEqual([1,2,3,4,5,6,7,8,9,10]);
    for (const workshop of CAREER_WORKSHOPS) {
      expect(workshop.evaluate(workshop.controls.map(c=>c.initial)).passed).toBe(false);
      let reachable=false;
      function search(values: number[], index: number) {
        if (index === workshop.controls.length) {
          if (workshop.evaluate(values).passed) reachable=true;
          return;
        }
        const c=workshop.controls[index];
        for (let i=0;i<=Math.round((c.max-c.min)/c.step);i++) search([...values,c.min+i*c.step],index+1);
      }
      search([],0);
      expect(reachable,workshop.title).toBe(true);
    }
  });
  it('requires both the career level and all prior workshops', () => {
    expect(canOpenWorkshop(1,1,[])).toBe(true);
    expect(canOpenWorkshop(2,10,[])).toBe(false);
    expect(canOpenWorkshop(2,1,[1])).toBe(false);
    expect(canOpenWorkshop(2,2,[1])).toBe(true);
    expect(canOpenWorkshop(10,10,[1,2,3,4,5,6,7,8,9])).toBe(true);
    expect(canOpenWorkshop(0,10,[])).toBe(false);
    expect(normalizeWorkshopProgress([3,1,1,99])).toEqual([1]);
    expect(normalizeWorkshopProgress([3,2,1])).toEqual([1,2,3]);
    expect(normalizeWorkshopProgress(null)).toEqual([]);
  });
  it('checks calculation boundaries and avoids granting a zero-detection score', () => {
    expect(CAREER_WORKSHOPS[0].evaluate([20,30]).passed).toBe(true);
    expect(CAREER_WORKSHOPS[0].evaluate([40,30]).passed).toBe(false);
    expect(CAREER_WORKSHOPS[8].evaluate([100]).passed).toBe(false);
    expect(CAREER_WORKSHOPS[9].evaluate([37]).passed).toBe(false);
    expect(CAREER_WORKSHOPS[9].evaluate([38]).passed).toBe(true);
    expect(CAREER_WORKSHOPS[9].evaluate([39]).passed).toBe(false);
  });
});
