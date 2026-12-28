import { describe, expect, it } from 'vitest';
import levels from '../functions/careerLevels.json';
import stageRules from '../functions/farmStages.json';
import { FARM_STAGE_SPECS, getFarmStageCareerPrerequisite } from '../src/game/farmCareerCatalog';
import { getSnapGridPartMinStage, SNAP_GRID_PART_LIST, type SnapGridPartId } from '../src/game/snapGridBuilderEngine';

describe('career ladder integrity', () => {
  it('keeps every level sequential and its required land reachable beforehand', () => {
    expect(levels.map(level => level.level)).toEqual(Array.from({ length: 10 }, (_, i) => i + 1));
    for (const stage of FARM_STAGE_SPECS.slice(1)) {
      const deedPrerequisite = getFarmStageCareerPrerequisite(stage.stage);
      expect(deedPrerequisite).toBe(2 * (stage.stage - 1));
      expect(levels[deedPrerequisite - 1].requiredFarmStage).toBeLessThan(stage.stage);
      const firstLevelUsingStage = levels.find(level => level.requiredFarmStage >= stage.stage);
      expect(firstLevelUsingStage?.level).toBeGreaterThan(deedPrerequisite);
    }
  });

  it('keeps land sizes and deed requirements consistent with server rules', () => {
    for (const stage of FARM_STAGE_SPECS.slice(1)) {
      const rule = stageRules[stage.stage as 2 | 3 | 4 | 5];
      expect(stage.maxPlots).toBe(rule.plots);
      expect(stage.unlockedFieldIds).toHaveLength(rule.plots);
      expect(getFarmStageCareerPrerequisite(stage.stage)).toBe(rule.level);
      expect(stage.unlockCostFc).toBe(rule.cost);
      expect(stage.requiredWeeds).toBe(rule.weeds);
      expect(stage.requiredHarvests).toBe(rule.harvests);
      expect(stage.requiredIntruders).toBe(rule.intruders);
      expect(stage.completionBonusFc).toBe(rule.bonus);
    }
  });

  it('keeps required parts and part counts available at each level', () => {
    for (const level of levels) {
      if (level.requiredPartId) {
        const part = SNAP_GRID_PART_LIST.find(item => item.id === level.requiredPartId);
        expect(part, `Missing part for level ${level.level}`).toBeDefined();
        if (part) expect(getSnapGridPartMinStage(part.id as SnapGridPartId)).toBeLessThanOrEqual(level.requiredFarmStage);
      }
      const available = SNAP_GRID_PART_LIST.filter(part => !part.starterUnlocked &&
        getSnapGridPartMinStage(part.id) <= level.requiredFarmStage);
      expect(available.length).toBeGreaterThanOrEqual(level.extraParts);
    }
  });
});
