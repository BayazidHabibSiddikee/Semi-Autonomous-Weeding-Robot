import {describe,expect,it} from 'vitest';
import {applyFarmAction,buildingImpact,careerProgress,freshFarm,needsStarterSeeds,roverWorkQuote,
  seedDiscount,seedQuote,workPlan,type Building} from '../src/game/sharedFarm';
import {starterLayout} from '../src/game/roverLayout';
import {roverSignature,type Block} from '../src/game/roverProgram';

function nursery(level:number,slot=0,modules=['seed_press']):Building {
  return {kind:'nursery',slot,level,modules,rotation:0,paint:'original'};
}

describe('nursery and seed costs',()=>{
  it('quotes construction, upgrades and the highest active level, with a floor and a press cap',()=>{
    const farm=freshFarm();
    farm.rank_floor=5;farm.coins=200;
    expect(buildingImpact(farm,'nursery',['seed_press'])).toContain('Seed savings per unit · 0 → 2 coins');
    const build=applyFarmAction(farm,{type:'build',kind:'nursery',paint:'original',modules:['seed_press']});
    expect(build.changed,build.message).toBe(true);
    expect(build.data.coins).toBe(85);
    expect(seedDiscount(build.data)).toBe(0);
    farm.buildings=[nursery(1),nursery(2,1,[])];
    expect(seedDiscount(farm)).toBe(3);
    expect(careerProgress(farm).events.upgrade).toBe(true);
    farm.buildings.push(nursery(3,2));
    expect(seedDiscount(farm)).toBe(4);
    expect([0,1,2].map(crop=>seedQuote(farm,2,crop)?.cost)).toEqual([4,8,4]);
  });

  it('bills the quote for a single plot, a planting plan and a virtual planter',()=>{
    const farm=freshFarm();
    farm.rank_floor=5;farm.coins=100;farm.plots[1]='empty';farm.buildings=[nursery(1)];
    farm.plot_seed_choices={'1':1};
    const plan=workPlan(farm,'plant');
    expect(plan).toEqual({indices:[0,1],cost:10});
    expect(applyFarmAction(farm,{type:'plant',index:1}).data.coins).toBe(92);
    const assembly=starterLayout(2),program:Block[]=['drive','scan','work','stop'];
    const verified=roverSignature(assembly,'steady',program);
    const machine={assembly,controller:'steady',program,jobOrder:['plant'],verified};
    farm.designs=[{...machine,id:1,name:'Planter',verification_method:'bench'}];
    farm.fleet_ids=[1];farm.fleet_snapshots={'1':machine};
    const quote=roverWorkQuote(farm,1,'plant');
    expect(quote.seedCost).toBe(plan.cost);
    const planted=applyFarmAction(farm,{type:'roverWork',id:1,work:'plant'});
    expect(planted.changed,planted.message).toBe(true);
    expect(planted.data.coins).toBe(100-plan.cost-quote.fuelCost);
    expect(planted.data.plot_crops.slice(0,2)).toEqual([0,1]);
  });

  it('offers recovery only when the selected seeds cannot be afforded',()=>{
    const farm={...freshFarm(),rank_floor:5,selected_crop:1,coins:5};
    expect(needsStarterSeeds(farm)).toBe(true);
    expect(applyFarmAction(farm,{type:'recover'}).data.coins).toBe(17);
    farm.buildings=[nursery(1)];
    expect(needsStarterSeeds(farm)).toBe(false);
    expect(applyFarmAction(farm,{type:'recover'}).changed).toBe(false);
  });
});
