import {describe,expect,it} from 'vitest';
import {applyFarmAction,forecastCropDay,freshFarm,holdingHarvest,precisionHarvestQuote,
  roverEnergy,sale,type FarmAction,type FarmCareer} from '../src/game/sharedFarm';
import {starterLayout} from '../src/game/roverLayout';
import {roverSignature,type Block} from '../src/game/roverProgram';

function field() {
  const c=freshFarm();
  c.rank_floor=6;c.coins=300;c.engineering_lab=[24,1,75,2,78,35,2,2];
  c.plots.fill('ripe',0,4);c.plot_crops.splice(0,4,0,1,2,0);
  c.designs=[];c.fleet_ids=[];c.fleet_snapshots={};
  for(const id of [1,2]) {
    const assembly=starterLayout(id-1);
    assembly.find(p=>p.category==='sensor')!.choice=id-1;
    const program:Block[]=['drive','scan','work','stop'];
    const snapshot={assembly,controller:'steady',program,verified:roverSignature(assembly,'steady',program)};
    c.designs.push({...snapshot,id,name:'Rover '+id,verification_method:'bench'});
    c.fleet_ids.push(id);c.fleet_snapshots[id]=snapshot;
  }
  return c;
}
function dispatch(c:FarmCareer,options:Partial<Extract<FarmAction,{type:'precisionHarvest'}>>={}) {
  const mode=options.mode??'fusion',id=options.id??2;
  const {indices}=precisionHarvestQuote(c,id,mode);
  return applyFarmAction(c,{type:'precisionHarvest',mode,id,indices,...options});
}

describe('precision harvest',()=>{
  it('combines deployed sensors, credits each actual crop and charges one route before a separate sale',()=>{
    const c=field(), initial=structuredClone(c);
    expect(precisionHarvestQuote(c,2,'camera').indices).toEqual([0,1,2]);
    const plan=precisionHarvestQuote(c,2,'fusion');
    expect(c).toEqual(initial);
    expect(plan.indices).toEqual([0,1,2,3]);
    expect(plan.crates).toBe(19);
    expect([plan.fuelCost,plan.energyCost]).toEqual([3,42]); // Also exercised by agri-precision-probe.gd.
    const result=dispatch(c);
    expect(result.changed,result.message).toBe(true);
    const next=JSON.parse(JSON.stringify(result.data)) as FarmCareer;
    expect(next.crop_stock).toMatchObject({'0':11,'1':3,'2':5});
    expect(next.crates).toBe(19);
    expect(next.sales).toBe(0);
    expect(next.coins).toBe(c.coins-plan.fuelCost);
    expect(roverEnergy(next,2)).toBe(100-plan.energyCost);
    expect(roverEnergy(next,1)).toBe(100);
    expect(next.career_milestones?.events.roverWork).toBe(true);
    expect(dispatch(next).changed).toBe(false);
    const receipt=applyFarmAction(next,{type:'sell'});
    expect(receipt.data.coins).toBe(next.coins+sale(next).net);
    expect(receipt.data.sales).toBe(19);
    expect(receipt.data.crates).toBe(0);
  });

  it('requires certification, a matching verified deployment and an unchanged route',()=>{
    const c=field();
    for(const result of [dispatch({...c,engineering_lab:c.engineering_lab!.slice(0,5)}),
      dispatch({...c,fleet_ids:[2]}),dispatch({...c,fleet_snapshots:{}}),dispatch(c,{id:1}),
      dispatch(c,{indices:[0,0]}),dispatch({...c,coins:0}),dispatch({...c,fleet_energy:{'2':0}})]) {
      expect(result.changed,result.message).toBe(false);
      expect(result.data.crates).toBe(0);
    }
    const rover=(c.fleet_snapshots[2] as {verified:string});
    rover.verified='stale';
    expect(dispatch(c).changed).toBe(false);
  });

  it('keeps the claw away from a false detection before and after the fault certificate',()=>{
    const c=field();c.plots[0]='planted';c.engineering_lab=[24,1,75,2,72];
    const plan=precisionHarvestQuote(c,2,'camera');
    expect(plan.scan.falseAlarms).toBe(1);
    expect(plan.needsReview).toBe(true);
    expect(dispatch(c,{mode:'camera'}).changed).toBe(false);
    const manual=dispatch(c,{mode:'camera',reviewed:true});
    expect(manual.changed).toBe(true);
    expect(manual.data.plots[0]).toBe('planted');
    c.engineering_lab.push(35,2);
    expect(dispatch(c,{mode:'camera'}).data.crop_stock).toEqual(manual.data.crop_stock);
  });

  it('uses the remaining budget to replant when a 3D player enabled it',()=>{
    const c=field();c.auto_replant=true;c.coins=17;
    const plan=precisionHarvestQuote(c,2,'fusion');
    expect(plan.replant).toEqual([0,1]);
    const picked=dispatch(c).data;
    expect(picked.coins).toBe(2);
    expect(picked.plots.slice(0,4)).toEqual(['planted','planted','empty','empty']);
    expect(picked.crop_stock).toMatchObject({'0':11,'1':3,'2':5});
  });

  it('only picks affordable plots and leaves missed ones for manual work',()=>{
    const c=field();
    const plan=precisionHarvestQuote(c,2,'fusion');
    c.fleet_energy={'2':plan.energyCost-1};
    const partial=precisionHarvestQuote(c,2,'fusion');
    expect(partial.indices.length).toBe(3);
    const picked=dispatch(c).data;
    expect(picked.plots[3]).toBe('ripe');
    expect(applyFarmAction(picked,{type:'harvest',index:3}).changed).toBe(true);
  });

  it('temporarily reserves ripe crops from shed and rover automation and releases them on request',()=>{
    const c=field();
    c.buildings=[{kind:'harvest',level:3,slot:0,paint:'original',rotation:0,modules:['conveyor']}];
    c.plots[1]='watered';c.growth_left[1]=1;
    const hold=applyFarmAction(c,{type:'holdHarvest',enabled:true}).data;
    expect(holdingHarvest(hold)).toBe(true);
    expect(forecastCropDay(hold).collected).toBe(0);
    const day=applyFarmAction(hold,{type:'day'}).data;
    expect(day.plots.filter(p=>p==='ripe')).toHaveLength(4);
    expect(day.crates).toBe(0);
    expect(dispatch(day).data.crates).toBe(27);
    const free=applyFarmAction(day,{type:'holdHarvest',enabled:false}).data;
    expect(forecastCropDay(free).collected).toBe(4);
    expect(applyFarmAction(free,{type:'day'}).data.crates).toBe(23);
    expect(holdingHarvest({...hold,fleet_ids:[]})).toBe(false);
  });
});
