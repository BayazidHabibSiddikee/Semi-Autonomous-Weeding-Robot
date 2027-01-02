import { describe, expect, it } from 'vitest';
import { evaluateLab, labAccess, labCompleted, simulatedFieldScan } from '../src/game/engineeringLab';
import { applyFarmAction, freshFarm } from '../src/game/sharedFarm';

describe('engineering career', () => {
  it('distinguishes calibration from held-out model results', () => {
    expect(evaluateLab(4, 80).passed).toBe(true);
    expect(evaluateLab(4, 80, true).passed).toBe(false);
    expect(evaluateLab(4, 78, true).passed).toBe(true);
    expect(evaluateLab(1, 0.751, true).passed).toBe(false);
  });

  it('requires sequential certificates, farm levels and a deployed rover', () => {
    let farm = freshFarm();
    expect(applyFarmAction(farm, {type:'labComplete', value:20}).changed).toBe(false);
    farm.rank_floor = 2;
    for (const value of [20, 1]) {
      const result = applyFarmAction(farm, {type:'labComplete', value});
      expect(result.changed).toBe(true); farm = result.data;
    }
    expect(farm.coins).toBe(58);
    expect(applyFarmAction(farm, {type:'labComplete', value:75}).changed).toBe(false);
    farm.rank_floor = 3;
    for (const value of [75, 2]) {
      const result = applyFarmAction(farm, {type:'labComplete', value});
      expect(result.changed).toBe(true); farm = result.data;
    }
    farm.rank_floor = 4;
    expect(labAccess(4, 4, false)).toContain('Deploy');
    expect(applyFarmAction(farm, {type:'labComplete', value:78}).changed).toBe(false);
    farm.fleet_ids = [1];
    const result = applyFarmAction(farm, {type:'labComplete', value:78});
    expect(result.changed).toBe(true);
    expect(result.data.coins).toBe(132);
    expect(labCompleted(JSON.parse(JSON.stringify(result.data)).engineering_lab)).toEqual([20,1,75,2,78]);
    expect(applyFarmAction(result.data, {type:'labComplete', value:78}).changed).toBe(false);
  });

  it('drops invalid or out-of-order saved certificates', () => {
    expect(labCompleted([20, 2, 75])).toEqual([20]);
    expect(labCompleted([20, 1, 75, 2, 80])).toEqual([20, 1, 75, 2]);
    expect(labCompleted(null)).toEqual([]);
  });

  it('reports a simulated field scan without changing plots', () => {
    const plots=['ripe','empty','ripe','locked'];
    expect(simulatedFieldScan(plots,78)).toEqual({detected:[1,3],hits:2,targets:2,falseAlarms:0,missed:0});
    expect(plots).toEqual(['ripe','empty','ripe','locked']);
  });
});
