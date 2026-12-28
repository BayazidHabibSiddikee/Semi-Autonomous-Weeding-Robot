import { describe, expect, it } from 'vitest';
import { canAssessLesson, normalizeMastery, LEARNING_ASSESSMENTS, LEARNING_LAB_TARGETS } from '../src/game/learningAssessment';

describe('learning progression', () => {
  it('has valid questions, destinations and reachable prerequisites for every lesson', () => {
    const ids = Object.keys(LEARNING_ASSESSMENTS);
    expect(Object.keys(LEARNING_LAB_TARGETS).sort()).toEqual(ids.slice().sort());
    const mastered: string[] = [];
    for (let level=1; level<=3; level++) {
      let changed = true;
      while (changed) {
        changed = false;
        for (const id of ids) {
          if (mastered.includes(id) || !canAssessLesson(id,mastered,level)) continue;
          mastered.push(id); changed = true;
        }
      }
      expect(mastered.every(id => LEARNING_ASSESSMENTS[id].minCareerLevel <= level)).toBe(true);
    }
    expect(mastered.sort()).toEqual(ids.sort());
    for (const lesson of Object.values(LEARNING_ASSESSMENTS)) {
      expect(lesson.questions.length).toBeGreaterThanOrEqual(2);
      for (const q of lesson.questions) {
        expect(q.choices.length).toBeGreaterThanOrEqual(2);
        expect(new Set(q.choices).size).toBe(q.choices.length);
        expect(q.correct).toBeGreaterThanOrEqual(0);
        expect(q.correct).toBeLessThan(q.choices.length);
        expect(q.explanation.length).toBeGreaterThan(10);
      }
    }
  });
  it('requires prior mastery and career levels', () => {
    expect(canAssessLesson('rover-anatomy',[],1)).toBe(true);
    expect(canAssessLesson('field-sensing',[],1)).toBe(false);
    expect(canAssessLesson('field-sensing',['rover-anatomy'],1)).toBe(true);
    expect(canAssessLesson('vision-dataset-basics',['field-sensing'],2)).toBe(false);
    expect(canAssessLesson('vision-dataset-basics',['field-sensing'],3)).toBe(true);
    expect(canAssessLesson('__proto__',[],10)).toBe(false);
  });
  it('removes invalid and out-of-order stored progress', () => {
    expect(normalizeMastery(['hf-model-evaluation','field-sensing','rover-anatomy','rover-anatomy','bad']))
      .toEqual(['rover-anatomy','field-sensing']);
    expect(normalizeMastery({})).toEqual([]);
  });
});
