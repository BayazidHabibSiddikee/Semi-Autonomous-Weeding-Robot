import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyFarmAction, careerProgress, finishProjects, freshFarm, readShared, refineQuote, resolveShared, writeShared, type FarmAction, type FarmCareer } from '../src/game/sharedFarm';

afterEach(()=>vi.unstubAllGlobals());

describe('farm production chains and saves',()=>{
  it('collects Godot completions once and preserves yard goals on the next edit',()=>{
    const original={...freshFarm(),rank_floor:4,ready_project_slots:[0],
      buildings:[{kind:'workshop',slot:0,rotation:0,level:2,paint:'original'}],
      career_milestones:{claimed:6,events:{transfer:true,layout:true,yard_expansion:true,upgrade:true}}};
    const values=new Map([['agrifarma-career-snapshot-v1',JSON.stringify(original)]]);
    vi.stubGlobal('localStorage',{getItem:(key:string)=>values.get(key)??null,
      setItem:(key:string,value:string)=>values.set(key,value)});
    const opened=readShared();
    const collected=applyFarmAction(opened.data,{type:'collectBuilding',slot:0});
    expect(collected.changed).toBe(true);
    expect(writeShared(opened,collected.data)).toBe(true);
    const restored=readShared().data;
    expect(restored.career_milestones).toMatchObject(original.career_milestones);
    expect(restored.ready_project_slots).toBeUndefined();
    expect(applyFarmAction(restored,{type:'collectBuilding',slot:0}).changed).toBe(false);
  });
  it('upgrades, refines a stored batch once, persists the queue and sells it',()=>{
    let farm:FarmCareer={...freshFarm(),rank_floor:4,coins:500,crates:4,crop_stock:{'0':2,'1':2}};
    const act=(action:FarmAction)=>{const result=applyFarmAction(farm,action);expect(result.changed,result.message).toBe(true);farm=result.data;};
    act({type:'build',kind:'workshop',paint:'original',modules:[]});
    finishProjects(farm,farm.buildings[0].ready_at!+1);
    act({type:'upgrade',slot:0});
    finishProjects(farm,farm.buildings[0].ready_at!+1);
    expect(careerProgress(farm).events.workshopUpgrade).toBe(true);
    act({type:'blendMake',name:'Orchard mix',mix:[1,1,0]});
    const lot=farm.blend_lots![0], quote=refineQuote(farm,lot)!;
    expect(quote.extra).toBeGreaterThan(0);
    const before=farm.coins;
    act({type:'blendRefine',index:0});
    expect(farm.coins).toBe(before-quote.fee);
    expect(farm.blend_lots).toHaveLength(0);
    expect(farm.blend_jobs![0].lot).toMatchObject({refined:true,gross:quote.gross,process:'dried'});
    expect(applyFarmAction(farm,{type:'blendCollect',index:0}).changed).toBe(false);
    farm=JSON.parse(JSON.stringify(farm));
    vi.useFakeTimers();
    vi.setSystemTime(new Date(farm.blend_jobs![0].ready_at*1000+1000));
    try {
      act({type:'blendCollect',index:0});
      expect(refineQuote(farm,farm.blend_lots![0])).toBeNull();
      act({type:'blendSell',index:0});
      expect(careerProgress(farm).events).toMatchObject({refine:true,refinedSale:true});
      expect(farm.coins).toBe(before-quote.fee+quote.after);
    } finally {vi.useRealTimers();}
  });

  it('preserves pending saves and detects interrupted or conflicting writes',()=>{
    const values=new Map<string,string>();
    let failWrites=false;
    vi.stubGlobal('localStorage',{
      getItem:(key:string)=>values.get(key)??null,
      setItem:(key:string,value:string)=>{if(failWrites) throw Error('Storage unavailable');values.set(key,value);},
      removeItem:(key:string)=>{values.delete(key);},
    });
    const initial=readShared(), planted=applyFarmAction(initial.data,{type:'plant',index:0}).data;
    expect(writeShared(initial,planted)).toBe(true);
    const reloaded=readShared();
    expect(reloaded.data.plots[0]).toBe('planted');
    failWrites=true;
    expect(writeShared(reloaded,{...planted,coins:999})).toBe(false);
    failWrites=false;
    expect(readShared().data.coins).toBe(planted.coins);
    values.set('agrifarma-career-snapshot-v1',JSON.stringify({...freshFarm(),coins:99}));
    expect(readShared().conflict).toBe(true);
    expect(writeShared(reloaded,planted)).toBe(false);
    resolveShared(true);
    expect(readShared().conflict).toBe(false);
    expect(readShared().data.plots[0]).toBe('planted');
  });

  it('makes construction collectible when a farm day completes it',()=>{
    const farm:FarmCareer={...freshFarm(),rank_floor:3,coins:100,buildings:[
      {kind:'workshop',slot:0,rotation:0,level:1,pending_level:2,days_left:1,ready_at:Date.now()/1000+600,paint:'original'}]};
    const day=applyFarmAction(farm,{type:'day'});
    expect(day.data.buildings[0]).toMatchObject({level:2,awaiting_collection:true});
    const restored=JSON.parse(JSON.stringify(day.data)) as FarmCareer;
    expect(applyFarmAction(restored,{type:'collectBuilding',slot:0}).changed).toBe(true);
  });

  it('finishes queued work by advancing a farm day without paying to skip',()=>{
    const farm:FarmCareer={...freshFarm(),rank_floor:3,coins:100,buildings:[
      {kind:'workshop',slot:0,rotation:0,level:1,paint:'original'}],crates:2,crop_stock:{'0':1,'1':1}};
    const queued=applyFarmAction(farm,{type:'blendQueue',name:'Field mix',mix:[1,1,0]});
    expect(queued.changed).toBe(true);
    expect(applyFarmAction(queued.data,{type:'blendCollect',index:0}).changed).toBe(false);
    const day=applyFarmAction(queued.data,{type:'day'});
    expect(day.changed).toBe(true);
    expect(applyFarmAction(day.data,{type:'blendCollect',index:0}).changed).toBe(true);
    expect(day.data.coins).toBeLessThanOrEqual(queued.data.coins);
  });
});
