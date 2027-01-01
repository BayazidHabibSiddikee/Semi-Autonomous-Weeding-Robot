import { describe, expect, it } from 'vitest';
import { applyFarmAction, finishProjects, freshFarm, LEVELS, REGIONS, type FarmAction } from '../src/game/sharedFarm';

describe('farm career economy', () => {
  it.each(REGIONS)('can reach level 3 in %s without external funds', region => {
    let farm=freshFarm();
    const act=(action:FarmAction)=>{
      const result=applyFarmAction(farm,action);
      expect(result.changed, result.message).toBe(true);
      farm=result.data;
    };
    act({type:'region',region});
    for(let cycle=0;cycle<30 && farm.rank_floor<3;cycle++) {
      if(farm.plots[0]==='empty') act({type:'plant',index:0});
      if(farm.plots[0]==='planted') act({type:'water',index:0});
      for(let day=0;day<4 && farm.plots[0]!=='ripe';day++) act({type:'day'});
      if(farm.plots[0]==='ripe') act({type:'harvest',index:0});
      if(farm.crates) act({type:'sell'});
      while(farm.rank_floor<3 && farm.sales>=LEVELS[farm.rank_floor]) act({type:'level'});
    }
    expect(farm.rank_floor).toBe(3);
    expect(farm.coins).toBeGreaterThan(0);
  });

  it('recovers a stranded farm and prevents repeated grants while work is available', () => {
    const stranded={...freshFarm(),coins:0,debt:100};
    const recovery=applyFarmAction(stranded,{type:'recover'});
    expect(recovery.changed).toBe(true);
    expect(recovery.data.coins).toBe(12);
    expect(applyFarmAction(recovery.data,{type:'recover'}).changed).toBe(false);
    expect(applyFarmAction(recovery.data,{type:'plant',index:0}).changed).toBe(true);
  });

  it('retains completed construction through a save and collects it only once', () => {
    const farm={...freshFarm(),rank_floor:2,coins:200};
    const started=applyFarmAction(farm,{type:'build',kind:'workshop',paint:'original',modules:[]});
    expect(started.changed).toBe(true);
    const project=started.data.buildings[0];
    expect(project.ready_at).toBeDefined();
    finishProjects(started.data,project.ready_at!+1);
    const restored=JSON.parse(JSON.stringify(started.data));
    expect(restored.buildings[0].awaiting_collection).toBe(true);
    const collected=applyFarmAction(restored,{type:'collectBuilding',slot:project.slot});
    expect(collected.changed).toBe(true);
    expect(collected.data.buildings[0].awaiting_collection).toBeUndefined();
    expect(applyFarmAction(collected.data,{type:'collectBuilding',slot:project.slot}).changed).toBe(false);
  });
});
