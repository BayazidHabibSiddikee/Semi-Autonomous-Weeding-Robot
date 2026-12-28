export type FarmBudgetCountry = 'bangladesh'|'india'|'nepal'|'united_states'|'united_kingdom';
export const FARM_BUDGET_RATES: Readonly<Record<FarmBudgetCountry,{labor:number;water:number;energy:number;lease:number;propertyTax:number;salesTax:number}>>;
export interface FarmBill {
  laborFc:number;waterFc:number;energyFc:number;landLeaseFc:number;propertyTaxFc:number;
  salesTaxFc:number;equipmentMaintenanceFc:number;arrearsFc:number;totalDueFc:number;
}
export function calculateFarmBill(countryId:FarmBudgetCountry,plots:number,monthlySales:number,equipmentCount:number,arrears?:number):FarmBill;
export function cratesToCoverBill(countryId:FarmBudgetCountry,plots:number,monthlySales:number,equipmentCount:number,arrears:number,wallet:number,price:number):number|null;
