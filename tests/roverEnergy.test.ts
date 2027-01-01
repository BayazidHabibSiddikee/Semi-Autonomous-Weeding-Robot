import { describe, expect, it } from 'vitest';
import { freshFarm, applyFarmAction, roverEnergy, roverWorkQuote, ROVER_BATTERY_CAPACITY, ROVER_DAILY_RECHARGE } from '../src/game/sharedFarm';
import { starterLayout } from '../src/game/roverLayout';
import { roverSignature, type Block } from '../src/game/roverProgram';

function farmWithWaterRover(charge=ROVER_BATTERY_CAPACITY) {
  const career=freshFarm();
  const parts=starterLayout(0), program:Block[]=['drive','scan','work','stop'];
  const verified=roverSignature(parts,'steady',program);
  career.coins=100;career.plots[0]='planted';career.growth_left[0]=2;
  career.designs=[{id:1,name:'Water rover',assembly:parts,controller:'steady',program,jobOrder:['water'],verified,verification_method:'bench'}];
  career.fleet_ids=[1];career.fleet_snapshots={'1':{assembly:parts,controller:'steady',program,jobOrder:['water'],verified}};
  career.fleet_energy={'1':charge};
  return career;
}

describe('virtual rover battery',()=>{
  it('charges battery energy and fuel for farm work',()=>{
    const career=farmWithWaterRover(),quote=roverWorkQuote(career,1,'water');
    expect(quote.indices).toEqual([0]);
    expect(quote.energyCost).toBeGreaterThan(0);
    const result=applyFarmAction(career,{type:'roverWork',id:1,work:'water'});
    expect(result.changed).toBe(true);
    expect(result.data.plots[0]).toBe('watered');
    expect(roverEnergy(result.data,1)).toBe(ROVER_BATTERY_CAPACITY-quote.energyCost);
    expect(result.data.coins).toBe(career.coins-quote.fuelCost);
  });

  it('blocks work on an empty battery and automatically recharges on a farm day',()=>{
    const empty=farmWithWaterRover(0),quote=roverWorkQuote(empty,1,'water');
    expect(quote.indices).toEqual([]);
    expect(quote.reason).toContain('Battery is empty');
    expect(applyFarmAction(empty,{type:'roverWork',id:1,work:'water'}).changed).toBe(false);
    const next=applyFarmAction(empty,{type:'day'});
    expect(next.changed).toBe(true);
    expect(next.data.plots[0]).toBe('watered');
    expect(roverEnergy(next.data,1)).toBeLessThan(ROVER_DAILY_RECHARGE);
    expect(roverEnergy(next.data,1)).toBeGreaterThan(0);
  });

  it('preserves charge through recall and redeployment',()=>{
    const docked=applyFarmAction(farmWithWaterRover(8),{type:'recall',id:1});
    const back=applyFarmAction(docked.data,{type:'deploy',id:1});
    expect(back.changed).toBe(true);
    expect(roverEnergy(back.data,1)).toBe(8);
  });

  it('treats older saves without battery data as fully charged',()=>{
    const legacy=farmWithWaterRover();delete legacy.fleet_energy;
    expect(roverEnergy(legacy,1)).toBe(ROVER_BATTERY_CAPACITY);
  });
});
