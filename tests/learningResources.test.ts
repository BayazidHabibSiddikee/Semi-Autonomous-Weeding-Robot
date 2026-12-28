import { describe, expect, it } from 'vitest';
import { LEARNING_RESOURCES, RESOURCE_FORMATS, RESOURCE_TOPICS, filterLearningResources } from '../src/game/learningResources';
import { LEARNING_ASSESSMENTS } from '../src/game/learningAssessment';

describe('learning resource library', () => {
  it('credits and links unique resources to existing lessons', () => {
    expect(new Set(LEARNING_RESOURCES.map(r => r.id)).size).toBe(LEARNING_RESOURCES.length);
    expect(new Set(LEARNING_RESOURCES.map(r => r.url)).size).toBe(LEARNING_RESOURCES.length);
    for (const r of LEARNING_RESOURCES) {
      expect(new URL(r.url).protocol).toBe('https:');
      expect(r.author.length).toBeGreaterThan(0);
      expect(r.reviewedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(Object.hasOwn(LEARNING_ASSESSMENTS,r.lessonId)).toBe(true);
      expect(RESOURCE_TOPICS).toContain(r.topic);
      expect(RESOURCE_FORMATS).toContain(r.format);
    }
    for (const topic of RESOURCE_TOPICS) expect(filterLearningResources('',topic,'All').length).toBeGreaterThan(0);
    for (const format of RESOURCE_FORMATS) expect(filterLearningResources('','All',format).length).toBeGreaterThan(0);
  });
  it('combines search with topic and format filters', () => {
    expect(filterLearningResources('precision','Machine learning','Docs').map(r => r.id)).toEqual(['ml-metrics']);
    expect(filterLearningResources('servo','Farming','All')).toEqual([]);
    expect(filterLearningResources('  ROS 2  ','ROS','Docs').length).toBe(2);
  });
});
