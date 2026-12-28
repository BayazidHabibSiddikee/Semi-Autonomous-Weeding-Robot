import { describe, expect, it } from 'vitest';
import { calculateFarmBill, cratesToCoverBill, FARM_BUDGET_RATES, type FarmBudgetCountry } from '../functions/farmBudget.mjs';
import { estimateFarmMonthlyBill, FARM_COUNTRY_ECONOMIES } from '../src/game/farmCareerCatalog';

describe('shared farm budget',()=>{
  it('matches the displayed rates and every country at each farm size',()=>{
    for (const id of Object.keys(FARM_BUDGET_RATES) as FarmBudgetCountry[]) {
      const r=FARM_BUDGET_RATES[id], c=FARM_COUNTRY_ECONOMIES[id];
      expect([c.dailyLaborPerPlotFc,c.dailyWaterPerPlotFc,c.dailyEnergyPerPlotFc,c.salesTaxPct])
        .toEqual([r.labor,r.water,r.energy,r.salesTax]);
      for (const plots of [1,2,4,8,12]) {
        const bill=calculateFarmBill(id,plots,1234,9,17);
        expect(estimateFarmMonthlyBill(id,plots,1234,9,17)).toEqual(bill);
        expect(bill.laborFc).toBe(Math.round(r.labor*plots*30));
        expect(bill.salesTaxFc).toBe(Math.round(1234*r.salesTax));
        expect(bill.totalDueFc).toBe(Object.entries(bill).filter(([k])=>k!=='totalDueFc').reduce((a,[,v])=>a+v,0));
      }
    }
  });
  it('finds the smallest number of sales including incremental tax and existing arrears',()=>{
    for (const id of Object.keys(FARM_BUDGET_RATES) as FarmBudgetCountry[]) {
      for (const price of [12,35,100,250]) for (const wallet of [0,150,500,10000]) {
        const n=cratesToCoverBill(id,4,217,8,39,wallet,price)!;
        const covers=(q:number)=>wallet+q*price>=calculateFarmBill(id,4,217+q*price,8,39).totalDueFc;
        expect(covers(n)).toBe(true);
        if (n>0) expect(covers(n-1)).toBe(false);
      }
    }
  });
  it('handles invalid inputs and already funded bills',()=>{
    expect(cratesToCoverBill('bangladesh',1,0,0,0,1000,12)).toBe(0);
    expect(cratesToCoverBill('bangladesh',1,0,0,0,100,0)).toBeNull();
    expect(cratesToCoverBill('bangladesh',1,0,0,0,-1,12)).toBeNull();
    expect(()=>calculateFarmBill('invalid' as FarmBudgetCountry,1,0,0)).toThrow();
    expect(()=>calculateFarmBill('bangladesh',NaN,0,0)).toThrow();
  });
});
