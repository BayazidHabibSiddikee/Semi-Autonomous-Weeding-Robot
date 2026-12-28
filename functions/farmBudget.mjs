// Shared game-balance rates. These are fictional Farm Coin values.
export const FARM_BUDGET_RATES = Object.freeze({
  bangladesh: { labor:1, water:1, energy:1, lease:24, propertyTax:6, salesTax:.04 },
  india: { labor:1.5, water:1.2, energy:1.5, lease:30, propertyTax:8, salesTax:.05 },
  nepal: { labor:1.2, water:1.1, energy:1.3, lease:22, propertyTax:7, salesTax:.045 },
  united_states: { labor:4, water:2, energy:3, lease:110, propertyTax:65, salesTax:.09 },
  united_kingdom: { labor:3.5, water:1.5, energy:3, lease:100, propertyTax:58, salesTax:.08 },
});
export function calculateFarmBill(countryId, plots, monthlySales, equipmentCount, arrears=0) {
  if (!Object.hasOwn(FARM_BUDGET_RATES,countryId) ||
      ![plots,monthlySales,equipmentCount,arrears].every(Number.isFinite)) throw new Error('Invalid farm budget.');
  const r=FARM_BUDGET_RATES[countryId], n=Math.max(1,Math.round(plots));
  const bill={
    laborFc:Math.round(r.labor*n*30), waterFc:Math.round(r.water*n*30), energyFc:Math.round(r.energy*n*30),
    landLeaseFc:r.lease*n, propertyTaxFc:r.propertyTax*n,
    salesTaxFc:Math.round(Math.max(0,monthlySales)*r.salesTax),
    equipmentMaintenanceFc:Math.max(0,Math.round(equipmentCount)-5)*2, arrearsFc:Math.max(0,Math.round(arrears)),
  };
  return {...bill,totalDueFc:Object.values(bill).reduce((a,b)=>a+b,0)};
}
// Find the minimum additional crates needed to pay the current bill, including tax on those sales.
export function cratesToCoverBill(countryId,plots,monthlySales,equipmentCount,arrears,wallet,price) {
  if (![wallet,price].every(Number.isSafeInteger) || wallet<0 || price<1) return null;
  const covers=n=>wallet+n*price>=calculateFarmBill(countryId,plots,monthlySales+n*price,equipmentCount,arrears).totalDueFc;
  if (covers(0)) return 0;
  let lo=0,hi=1;
  while (hi<1000000 && !covers(hi)) hi=Math.min(1000000,hi*2);
  if (!covers(hi)) return null;
  while (hi-lo>1) { const mid=Math.floor((lo+hi)/2); if (covers(mid)) hi=mid; else lo=mid; }
  return hi;
}
