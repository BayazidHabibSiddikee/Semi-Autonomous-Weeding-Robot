import rules from '../../godot-farm/farm_rules.json';
import { evaluateLab, labAccess, labCompleted, ENGINEERING_STAGES, simulatedFieldScan } from './engineeringLab';
import { isRoverPart, layoutIssue, layoutReady, partCost, starterLayout, roverJobOrder, type RoverPart } from './roverLayout';
import { fieldServiceRoutes, nearestYard, snapYard, workshopLinked, yardValid, decorValid, isYardDecor, YARD_DECOR, DECOR_LIMIT,
  type YardPoint, type YardDecorItem } from './farmYard';
import { cleanBlocks, validBlocks, roverProfile, roverSignature, previewRun, type Block, type Controller } from './roverProgram';
import { guideStage } from './farmGuide';
import { BUILD_MODULES, buildPartLimit, validBuildPaint, validModules, type BuildPlan } from './buildingCatalog';
import { BLEND_LABELS, cleanBlendLabel, type BlendLabel } from './blendLabels';

export const SNAPSHOT = 'agrifarma-career-snapshot-v1';
export const PENDING = 'agrifarma-career-pending-v1';
export const REGIONS = ['Bangladesh', 'India', 'Netherlands'];
export const regionRates = (region: string) => rules.regions[REGIONS.indexOf(region)];
export const canChooseRegion = (c: FarmCareer) => c.day===1 && c.sales===0 && c.crates===0 &&
  c.plots.filter(p=>p==='empty').length===1 && !c.designs.some(d=>d.assembly.length>0);
export const CROPS = ['Tomato', 'Beans', 'Rice'];
export const LEVELS = [0, 3, 7, 15, 31, 63, 127];
export const PLOT_LEVELS = [1, 1, 2, 2, 3, 4, 5, 6, 7, 7, 7, 7];
export const PLOT_COSTS = [0, 35, 55, 80, 110, 145, 190, 250, 330, 410, 500, 600, 720];
export const ROVER_BATTERY_CAPACITY = 100;
export const ROVER_DAILY_RECHARGE = 24;
export const BUILDINGS = {
  irrigation: { name: 'Irrigation station', cost: 60, level: 3, effect: 'Water crops automatically after upgrades.' },
  harvest: { name: 'Harvest shed', cost: 95, level: 4, effect: 'Collect ripe crops after upgrades.' },
  silo: { name: 'Grain silo', cost: 75, level: 5, effect: 'Increase crop sale prices.' },
  nursery: { name: 'Seed nursery', cost: 85, level: 5, effect: 'Reduce seed costs for every plot.' },
  workshop: { name: 'Produce workshop', cost: 60, level: 2, effect: 'Make and sell crop blends.' },
} as const;
export type BuildingKind = keyof typeof BUILDINGS;
export type Building = {
  kind: BuildingKind; slot: number; rotation: number; level: number; paint: string;
  name?: string;
  position?: number[]; modules?: string[]; pending_level?: number; days_left?: number;
  ready_at?: number; project_paid?: number; queued?:boolean; queue_order?:number; awaiting_collection?:boolean; [key: string]: unknown;
};
type Design = { id: number; name: string; assembly: unknown[]; controller: string; [key: string]: unknown };
export type BlendPack = 'standard'|'branded';
export type BlendProcess = 'fresh'|'dried';
export const BLEND_PACKS:BlendPack[]=['standard','branded'];
export type BlendRecipe = { name: string; mix: number[]; pack?:BlendPack; label?:BlendLabel; process?:BlendProcess };
export type BlendLot = BlendRecipe & { units: number; gross: number; fee: number; day: number; refined?:boolean };
export type BlendJob = { lot:BlendLot; count:number; ready_at:number };
export type CareerEvent = 'workshop'|'custom'|'product'|'rover'|'workshopUpgrade'|'refine'|'refinedSale'|'roverWork'|
  'transfer'|'layout'|'upgrade'|'yard_expansion';
export const CAREER_STEPS = [
  {id:'level',title:'Grow your farm',detail:'Sell crops and reach farm level 2.',reward:12},
  {id:'workshop',title:'Open a produce workshop',detail:'Build a workshop in your yard and let construction finish.',reward:20},
  {id:'custom',title:'Build your own structure',detail:'Design a building with at least one fitted part and place it in the yard.',reward:20},
  {id:'product',title:'Sell your own product',detail:'Make a product in the workshop and sell a batch.',reward:30},
  {id:'rover',title:'Deploy your own rover',detail:'Assemble a rover, drive it in the studio and deploy it to the farm.',reward:40},
  {id:'workshopUpgrade',title:'Upgrade the workshop',detail:'Upgrade a produce workshop to level 2 to unlock batch refining and lower processing fees.',reward:45},
  {id:'refine',title:'Refine a finished batch',detail:'Store a fresh product, then refine it in the market into a higher value dried batch.',reward:35},
  {id:'refinedSale',title:'Sell a refined batch',detail:'Collect the refined batch and sell it through the market.',reward:40},
  {id:'roverWork',title:'Put your rover to work',detail:'Send a deployed rover to plant, water or harvest a plot. The farm shows fuel and battery costs first.',reward:45},
] as const;
export const TOOL_HEADS=['Rake','Spade','Fork'] as const;
export const TOOL_HANDLES=['Bamboo','Ash'] as const;
export type ToolDesign={name:string;head:typeof TOOL_HEADS[number];handle:typeof TOOL_HANDLES[number]};
export type FarmCareer = {
  engineering_lab?: number[];
  precision_hold?: boolean;
  auto_replant?: boolean;
  tool_design?:ToolDesign;
  tool_order?:{design:ToolDesign;day:number;readyAt:number};
  tools_sold?:number;
  version: number; rank_floor: number; coins: number; day: number; sales: number;
  crates: number; runs: number; plots: string[]; buildings: Building[]; designs: Design[];
  active_design_id: number; next_design_id: number; deployed_design_id: number;
  fleet_ids: number[]; fleet_snapshots: Record<string, unknown>; region: string; debt: number;
  fleet_energy?: Record<string,number>;
  selected_crop: number; plot_crops: number[]; plot_seed_choices?: Record<string,number>; growth_left: number[]; crop_stock: Record<string, number>;
  blend_recipes?: BlendRecipe[]; blend_lots?: BlendLot[]; blend_jobs?:BlendJob[]; blend_name?: string; blend_mix?: number[]; blend_pack?:BlendPack; blend_label?:BlendLabel;
  blend_request_day?:number;
  blend_process?:BlendProcess;
  first_blend_started?:boolean;
  product_batches_sold?:number;
  career_milestones?:{claimed:number;events:Partial<Record<CareerEvent,boolean>>};
  lesson_step?: number; lesson_hidden?: boolean;
  region_chosen?: boolean;
  hired_builder_capacity?: number;
  build_plans?: BuildPlan[];
  yard_decor?:YardDecorItem[];
  [key: string]: unknown;
};
type Pending = { base: string; data: FarmCareer };
export type SharedSave = { data: FarmCareer; base: string; pending: string; snapshot: string; conflict: boolean; available: boolean };

export function freshFarm(): FarmCareer {
  return { version: 5, rank_floor: 1, coins: 30, day: 1, sales: 0, crates: 0, runs: 0,
    plots: ['empty', ...Array(11).fill('locked')], buildings: [],
    designs: [{ id: 1, name: 'Rover 1', assembly: [], controller: 'steady' }],
    active_design_id: 1, next_design_id: 2, deployed_design_id: 0, fleet_ids: [], fleet_snapshots: {},
    region: 'Bangladesh', region_chosen: false, debt: 0, selected_crop: 0, plot_crops: Array(12).fill(0),
    growth_left: Array(12).fill(0), crop_stock: {}, hints: [], machines: [], lesson_step: 0,
    lesson_hidden: false, yard_expansions: 0 };
}
function valid(value: unknown): value is FarmCareer {
  if (!value || typeof value !== 'object') return false;
  const c = value as FarmCareer;
  return [5, 6].includes(c.version) && Array.isArray(c.plots) && c.plots.length === 12 &&
    c.plots.every(p => ['locked','empty','planted','watered','ripe'].includes(p)) &&
    Array.isArray(c.plot_crops) && c.plot_crops.length === 12 &&
    Array.isArray(c.growth_left) && c.growth_left.length === 12 &&
    Array.isArray(c.designs) && c.designs.length > 0 && Array.isArray(c.buildings) &&
    !!c.crop_stock && typeof c.crop_stock === 'object' && REGIONS.includes(c.region) &&
    (c.yard_decor===undefined || (Array.isArray(c.yard_decor) && c.yard_decor.length<=DECOR_LIMIT && c.yard_decor.every(isYardDecor))) &&
    [c.coins,c.day,c.sales,c.crates,c.debt,c.rank_floor].every(n => Number.isSafeInteger(n) && n >= 0);
}
/** Godot records collection by slot. Consume that representation on import
 * so collecting in the browser cannot resurrect it on the next switch. */
function importBuildingCollections(data:FarmCareer):FarmCareer {
  if(Array.isArray(data.ready_project_slots)) {
    for(const b of data.buildings) {
      if(b.level>0 && !b.days_left && data.ready_project_slots.includes(b.slot)) b.awaiting_collection=true;
    }
    delete data.ready_project_slots;
  }
  return data;
}
export function readShared(): SharedSave {
  let snapshot = '', pending = '';
  try {
    snapshot = localStorage.getItem(SNAPSHOT) ?? '';
    pending = localStorage.getItem(PENDING) ?? '';
    const edit = pending ? JSON.parse(pending) as Pending : null;
    const original: unknown = snapshot ? JSON.parse(snapshot) : null;
    if (edit && typeof edit.base === 'string' && valid(edit.data))
      return { data: importBuildingCollections(edit.data), base: edit.base, pending, snapshot, conflict: edit.base !== snapshot, available: true };
    // Never replace an unreadable save with a fresh farm.
    if (pending) return { data: freshFarm(), base: snapshot, pending, snapshot, conflict: false, available: false };
    if (valid(original)) return { data: importBuildingCollections(original), base: snapshot, pending, snapshot, conflict: false, available: true };
    if (snapshot) return { data: freshFarm(), base: snapshot, pending, snapshot, conflict: false, available: false };
    return { data: freshFarm(), base: '', pending, snapshot, conflict: false, available: true };
  } catch { return { data: freshFarm(), base: '', pending, snapshot, conflict: false, available: false }; }
}
export function writeShared(previous: SharedSave, data: FarmCareer): boolean {
  try {
    if (localStorage.getItem(PENDING) !== (previous.pending || null) ||
        (localStorage.getItem(SNAPSHOT) ?? '') !== previous.snapshot || previous.conflict) return false;
    localStorage.setItem(PENDING, JSON.stringify({ base: previous.base, data } satisfies Pending));
    return true;
  } catch { return false; }
}
export function resolveShared(useLight: boolean): void {
  const state = readShared();
  if (useLight) localStorage.setItem(PENDING, JSON.stringify({ base: state.snapshot, data: state.data }));
  else localStorage.removeItem(PENDING);
}
export const level = (c: FarmCareer) => Math.max(1, Math.min(7, c.rank_floor));
export function careerProgress(c:FarmCareer) {
  const stored=c.career_milestones;
  const events:Partial<Record<CareerEvent,boolean>>={};
  for(const key of ['workshop','custom','product','rover','workshopUpgrade','refine','refinedSale','roverWork',
    'transfer','layout','upgrade','yard_expansion'] as const)
    if(stored?.events?.[key]) events[key]=true;
  if(c.buildings.some(b=>b.kind==='workshop' && b.level>0)) events.workshop=true;
  if(c.buildings.some(b=>(b.modules?.length??0)>0 || (typeof b.module==='string' && !!b.module))) events.custom=true;
  if((c.product_batches_sold??0)>0 || (Array.isArray(c.product_receipts) && c.product_receipts.length>0)) events.product=true;
  if(c.fleet_ids.length>0) events.rover=true;
  if(c.buildings.some(b=>b.kind==='workshop' && b.level>=2)) events.workshopUpgrade=true;
  if(c.buildings.some(b=>b.level>=2)) events.upgrade=true;
  if(Number(c.yard_expansions??0)>0) events.yard_expansion=true;
  if(workshopLinked(c.buildings)) events.transfer=true;
  return {claimed:Math.max(0,Math.min(CAREER_STEPS.length,Math.floor(Number(stored?.claimed)||0))),events};
}
export function careerStep(c:FarmCareer) {
  const progress=careerProgress(c), step=CAREER_STEPS[progress.claimed];
  return step ? {...step,ready:step.id==='level'?level(c)>=2:!!progress.events[step.id],index:progress.claimed} : null;
}
export const buildingLevel = (c: FarmCareer, kind: BuildingKind) =>
  Math.max(0, ...c.buildings.filter(b => b.kind === kind).map(b => b.level));
export function builderCapacity(c:FarmCareer):number {
  const earned=level(c)>=6?3:level(c)>=4?2:1;
  return Math.max(earned,Math.min(3,Math.max(1,Math.floor(Number(c.hired_builder_capacity)||1))));
}
export function nextBuilderQuote(c:FarmCareer) {
  const capacity=builderCapacity(c);
  if(capacity>=3) return null;
  const cost=capacity===1?70:110, required=capacity===1?2:4;
  return {cost,required,available:level(c)>=required && c.coins>=cost};
}
/** New builds and upgrades share the same construction crew. */
export function buildersAvailable(c:FarmCareer):number {
  const capacity=builderCapacity(c);
  return Math.max(0,capacity-c.buildings.filter(b=>(b.days_left??0)>0 && !b.queued).length);
}
export const BUILD_EFFECTS:Record<BuildingKind,string[]>={
  irrigation:['Water all planted plots.','Water planted plots when advancing the day.','Water new seeds immediately.'],
  harvest:['Harvest all ripe plots.','Collect ripe crops when advancing the day.','Earn one extra crate per harvested plot.'],
  silo:['Add 10% to crop sales.','Add 15% to crop sales.','Add 20% to crop sales.'],
  nursery:[1,2,3].map(n=>`Save ${n} coin${n===1?'':'s'} per seed unit. Minimum price 1 coin.`),
  workshop:['Make custom crop blends.','Reduce processing fees to 2 coins per crate.','Increase blend sale markup to 35%.'],
};
export function upgradeQuote(c:FarmCareer,b:Building) {
  if(b.level<1 || b.level>=3 || (b.days_left??0)>0) return null;
  const required=b.level+2, cost=b.level===2?BUILDINGS[b.kind].cost:Math.ceil(BUILDINGS[b.kind].cost/2);
  return {required,cost,unlocked:level(c)>=required,affordable:c.coins>=cost,effect:BUILD_EFFECTS[b.kind][b.level]};
}
export function projectQuote(b:Building,now=Date.now()/1000) {
  if(!(Number(b.days_left??0)>0)) return null;
  if(b.queued) return {seconds:0,rush:0,refund:Math.max(0,Number(b.project_paid??0)),queued:true};
  const seconds=Math.max(0,Math.ceil(Number(b.ready_at??now+Number(b.days_left)*60)-now));
  return {seconds,rush:Math.ceil(seconds/30)*3,refund:Math.max(0,Number(b.project_paid??0)),queued:false};
}
export const landUnits = (c: FarmCareer) => c.plots.reduce((n,p,i) => n + (p === 'locked' ? 0 : rules.yield_units[i]), 0);
export function cropForPlot(c:FarmCareer,index:number):number {
  const crop=c.plot_seed_choices?.[String(index)] ?? c.selected_crop;
  return Number.isInteger(crop) && rules.crops[crop] && level(c)>=rules.crops[crop].level ? crop : c.selected_crop;
}
/** Only the highest nursery level counts. Completed presses stack up to the farm cap. */
export function seedDiscount(c:FarmCareer):number {
  const presses=c.buildings.filter(b=>b.kind==='nursery' && b.level>0 &&
    (b.modules?.includes('seed_press') ?? b.module==='seed_press')).length;
  return Math.min(rules.nursery.discount_cap,buildingLevel(c,'nursery')+rules.nursery.press_saving*presses);
}
export function seedQuote(c:FarmCareer,index:number,crop=cropForPlot(c,index)) {
  const rule=rules.crops[crop];
  return rule && Number.isInteger(index) && index>=0 && index<rules.yield_units.length
    ? {cost:Math.max(1,rule.seed-seedDiscount(c))*rules.yield_units[index],days:rule.days,level:rule.level} : null;
}
export function needsStarterSeeds(c:FarmCareer):boolean {
  return !c.crates && !c.plots.some(p=>['planted','watered','ripe'].includes(p)) &&
    !workPlan(c,'plant').indices.length;
}
export function upkeep(c: FarmCareer, routes=fieldServiceRoutes(c.buildings)): number {
  const rate = rules.regions[REGIONS.indexOf(c.region)];
  const base = (rate.daily + (c.day % 30 === 0 ? rate.monthly : 0)) * landUnits(c);
  const stations = Math.max(0, c.buildings.filter(b => b.kind === 'irrigation' && b.level > 0).length - 1);
  const solar = c.buildings.filter(b => b.level > 0 && b.modules?.includes('solar')).length;
  return Math.max(1, Math.min(base - solar, Math.ceil(base * (1 - Math.min(.8, .1 * stations + .08 * solar))))
    - routes);
}
export const weather = (c: FarmCareer, day = c.day) => rules.weather[REGIONS.indexOf(c.region)][(day - 1) % 7];

// Shared by the day simulation and forecast. Rover work happens after this step.
function growPlot(state:string,remaining:number,conditions:number,irrigation:number) {
  if(state==='planted' && (conditions===1 || irrigation>=2)) state='watered';
  if(state==='watered') {
    remaining=Math.max(0,remaining-1);
    if(!remaining) state='ripe'; else if(conditions===2) state='planted';
  }
  return {state,remaining};
}
export function forecastCropDay(c:FarmCareer) {
  const conditions=weather(c,c.day+1), irrigation=buildingLevel(c,'irrigation');
  const autoHarvest=buildingLevel(c,'harvest')>=2 && !holdingHarvest(c);
  let ripe=0,needsWater=0,rainWatered=0,collected=0;
  c.plots.forEach((state,i)=>{
    const next=growPlot(state,c.growth_left[i],conditions,irrigation).state;
    if(state==='planted' && next!=='planted' && conditions===1) rainWatered++;
    if(next==='ripe' && state!=='ripe') ripe++;
    if(next==='planted') needsWater++;
    if(next==='ripe' && autoHarvest) collected++;
  });
  const cost=upkeep(c);
  return {conditions,ripe,needsWater,rainWatered,collected,cost,shortfall:Math.max(0,cost-c.coins)};
}
export type Delivery = { crop: number; units: number; gross: number; due: number; premium: number };
export function delivery(c: FarmCareer): Delivery | null {
  const d = c.crop_delivery as Partial<Delivery> | undefined;
  return d && typeof d.crop === 'number' && typeof d.units === 'number' && typeof d.gross === 'number' && typeof d.due === 'number' ? d as Delivery : null;
}
export function deliveryOffer(c: FarmCareer, crop: number): Delivery {
  const zone=REGIONS.indexOf(c.region), terms=rules.deliveries[crop], tier=1+Math.floor(Math.max(0,level(c)-2)/2);
  const units=terms.units*tier;
  const numerator=rules.regions[zone].crate*rules.crops[crop].prices[zone]*rules.market[crop][(c.day-1)%7];
  return {crop,units,gross:Math.floor(numerator*units*terms.premium/1000000),due:c.day+4,premium:terms.premium};
}
export function deliveryReady(c: FarmCareer): boolean {
  const d=delivery(c); return !!d && c.day<=d.due && c.crates>=d.units && (c.crop_stock[String(d.crop)]??0)>=d.units;
}
export function holdingDelivery(c: FarmCareer): boolean {
  const d=delivery(c); return !!d && c.crates>0 && (c.crop_stock[String(d.crop)]??0)>0;
}
function saleBonus(c:FarmCareer):number {
  return Math.min(.5,c.buildings.reduce((n,b)=>n+(b.level>0 ? (b.kind==='silo' ? .05+.05*b.level : 0)+
    .03*(b.modules?.filter(m=>m==='sorter' || m==='dryer').length ?? 0) : 0),0));
}
export function cropPrice(c:FarmCareer,crop:number,day=c.day):number {
  const zone=REGIONS.indexOf(c.region);
  return rules.regions[zone].crate*rules.crops[crop].prices[zone]*rules.market[crop][(day-1)%7]/10000;
}
export function marketStock(c:FarmCareer):number[] {
  let remaining=c.crates;
  const stock=Array.from({length:3},(_,i)=>{const n=Math.min(remaining,Math.max(0,c.crop_stock[String(i)]??0));remaining-=n;return n;});
  stock[0]+=remaining; // Older saves may contain crates without a crop type.
  const order=delivery(c);
  if(order && order.crop>=0 && order.crop<3) stock[order.crop]-=Math.min(stock[order.crop],order.units,c.crop_stock[String(order.crop)]??0);
  return stock;
}
export function marketQuote(c:FarmCareer,units:number[]) {
  const stock=marketStock(c);
  if(!Array.isArray(units) || units.length!==3 || units.some((n,i)=>!Number.isInteger(n) || n<0 || n>stock[i])) return null;
  const count=units.reduce((a,b)=>a+b,0);
  let gross=units.reduce((sum,n,i)=>sum+Math.floor(n*cropPrice(c,i)+1e-8),0);
  gross+=Math.floor(gross*saleBonus(c)+1e-8);
  return {count,gross,...blendSettlement(c,gross)};
}
export function farmExpenses(c:FarmCareer) {
  const rate=rules.regions[REGIONS.indexOf(c.region)];
  const daily=upkeep({...c,day:1}), monthly=Math.max(0,upkeep({...c,day:30})-daily);
  return {today:upkeep(c),daily,monthly,
    nextMonthly:Math.ceil(c.day/30)*30===c.day ? c.day : Math.ceil(c.day/30)*30,tax:rate.tax};
}
/** Quote the next plot using the same expense rules applied when the day advances. */
export function plotExpansionQuote(c:FarmCareer,index:number) {
  if(!Number.isInteger(index) || index<0 || index>=c.plots.length || c.plots[index]!=='locked' || c.plots.indexOf('locked')!==index) return null;
  const plots=[...c.plots];plots[index]='empty';
  const before=farmExpenses(c), after=farmExpenses({...c,plots});
  return {index,cost:PLOT_COSTS[index],requiredLevel:PLOT_LEVELS[index],
    area:rules.yield_units[index]*.25,totalArea:landUnits({...c,plots})*.25,
    daily:after.daily,dailyIncrease:after.daily-before.daily,
    monthly:after.monthly,monthlyIncrease:after.monthly-before.monthly,tax:after.tax,
    available:c.sales>0 && level(c)>=PLOT_LEVELS[index] && c.coins>=PLOT_COSTS[index]};
}
export function sale(c: FarmCareer) {
  const zone = REGIONS.indexOf(c.region), rate = rules.regions[zone];
  let remaining = c.crates, gross = 0;
  for (let crop = 0; crop < 3; crop++) {
    const units = Math.min(remaining, Math.max(0, c.crop_stock[String(crop)] ?? 0));
    remaining -= units;
    gross += Math.floor(units * rate.crate * rules.crops[crop].prices[zone] * rules.market[crop][(c.day-1)%7] / 10000);
  }
  gross += Math.floor(remaining * rate.crate * rules.crops[0].prices[zone] * rules.market[0][(c.day-1)%7] / 10000);
  gross += Math.floor(gross * saleBonus(c) + 1e-8);
  const tax = Math.ceil(gross * rate.tax / 100), repayment = Math.min(c.debt, Math.floor((gross-tax)/2));
  return { gross, tax, repayment, net: gross-tax-repayment };
}
export function blendAvailable(c: FarmCareer, crop: number): number {
  const reserved=delivery(c);
  return Math.max(0,(c.crop_stock[String(crop)] ?? 0)-(reserved?.crop===crop ? reserved.units : 0));
}
export function blendSettlement(c: FarmCareer, gross: number) {
  const tax=Math.ceil(gross*rules.regions[REGIONS.indexOf(c.region)].tax/100);
  const repayment=Math.min(c.debt,Math.floor((gross-tax)/2));
  return {tax,repayment,net:gross-tax-repayment};
}
/** Quote the same sequential debt repayments used when selling a whole order. */
export function blendBatchSettlement(c:FarmCareer,gross:number,count:number) {
  let debt=c.debt, net=0, tax=0, repayment=0;
  for(let i=0;i<count;i++) {
    const sale=blendSettlement({...c,debt},gross);
    net+=sale.net;tax+=sale.tax;repayment+=sale.repayment;debt-=sale.repayment;
  }
  return {net,tax,repayment};
}
/** One buyer request per farm day. Products keep their own recipe and name. */
export function blendRequest(c:FarmCareer) {
  if(level(c)<2 || c.blend_request_day===c.day) return null;
  return {crop:(c.day-1+REGIONS.indexOf(c.region))%(level(c)>=3?3:2),
    pack:(c.day%2===0?'branded':'standard') as BlendPack, bonus:20};
}
export function matchesBlendRequest(c:FarmCareer,lot:Pick<BlendRecipe,'mix'|'pack'>):boolean {
  const request=blendRequest(c);
  return !!request && (lot.pack??'standard')===request.pack && (lot.mix[request.crop]??0)>0;
}
export function blendRequestSale(c:FarmCareer,lot:BlendLot) {
  return blendSettlement(c,Math.ceil(lot.gross*120/100));
}
export function requestedBlend(c:FarmCareer):{mix:number[];pack:BlendPack}|null {
  const request=blendRequest(c);
  if(!request || blendAvailable(c,request.crop)<1) return null;
  const other=CROPS.findIndex((_,i)=>i!==request.crop && blendAvailable(c,i)>0);
  if(other<0) return null;
  return {mix:CROPS.map((_,i)=>Number(i===request.crop || i===other)),pack:request.pack};
}
export function blendStockSettlement(c:FarmCareer) {
  let debt=c.debt, net=0, repayment=0;
  for(const lot of c.blend_lots??[]) {
    const sale=blendSettlement({...c,debt},lot.gross);
    net+=sale.net;repayment+=sale.repayment;debt-=sale.repayment;
  }
  return {net,repayment};
}
/** Buyers favor one crop each day; its share adds up to 12 points of markup. */
export function blendDemand(c:FarmCareer,mix:number[]=[],process:BlendProcess='fresh') {
  const crop=((c.day-1+REGIONS.indexOf(c.region))%CROPS.length+CROPS.length)%CROPS.length;
  const units=mix.reduce((sum,n)=>sum+n,0);
  const preferred:BlendProcess=(c.day-1+REGIONS.indexOf(c.region))%2===1?'dried':'fresh';
  return {crop,process:preferred,bonus:(units>0?Math.floor(12*(mix[crop]??0)/units):0)+(process===preferred?6:0)};
}
export function blendQuote(c: FarmCareer, mix: number[],pack:BlendPack='standard',process:BlendProcess='fresh') {
  if(!BLEND_PACKS.includes(pack) || !['fresh','dried'].includes(process)) return null;
  if (!Array.isArray(mix) || mix.length!==3 || mix.some(n=>!Number.isInteger(n) || n<0 || n>3)) return null;
  const units=mix.reduce((a,b)=>a+b,0);
  if (units<2 || units>6 || mix.filter(n=>n>0).length<(process==='dried'?1:2)) return null;
  const zone=REGIONS.indexOf(c.region), tier=buildingLevel(c,'workshop');
  const value= mix.reduce((sum,n,i)=>sum+n*rules.regions[zone].crate*rules.crops[i].prices[zone]*rules.market[i][(c.day-1)%7],0);
  const routeDiscount=workshopLinked(c.buildings)?units:0;
  const standardFee=units*(tier>=2?rules.processing.upgraded_fee:rules.processing.base_fee)+(pack==='branded'?4:0);
  const packDiscount=pack==='branded' && c.buildings.some(b=>b.level>0 && b.modules?.includes('packer'))?2:0;
  const dryingFee=process==='dried'?units*rules.processing.drying_fee:0;
  const fee=standardFee+dryingFee-routeDiscount-packDiscount, demand=blendDemand(c,mix,process);
  const base=Math.ceil((value+standardFee*10000)*((tier>=3?135:125)+demand.bonus)/1000000);
  const packaged=pack==='branded'?Math.ceil(base*(100+rules.processing.packaging_bonus)/100):base;
  const gross=process==='dried'?Math.ceil(packaged*(100+rules.processing.drying_bonus)/100):packaged;
  const sale=blendSettlement(c,gross), raw=marketQuote(c,mix);
  const extraValue=raw ? sale.net+sale.repayment-fee-raw.net-raw.repayment : null;
  return {units,fee,gross,demand,extraValue,routeDiscount,packDiscount,available:mix.every((n,i)=>blendAvailable(c,i)>=n) && c.crates>=units,...sale};
}
/** Duration for one batch, including the farm's installed mixer. */
export function blendBatchSeconds(c:FarmCareer,units:number,process:BlendProcess):number {
  const seconds=15+units*5+(process==='dried'?10+units*3:0);
  return c.buildings.some(b=>b.level>0 && b.modules?.includes('mixer'))?Math.ceil(seconds*.75):seconds;
}
/** Refine a stored batch once. Its original sale value is preserved across the second stage. */
export function refineQuote(c:FarmCareer,lot:BlendLot) {
  if(buildingLevel(c,'workshop')<2 || lot.refined || (lot.process??'fresh')!=='fresh' ||
    !Number.isSafeInteger(lot.units) || lot.units<2 || lot.units>6 || !Number.isSafeInteger(lot.gross) || lot.gross<=0) return null;
  const fee=lot.units*2, gross=Math.ceil(lot.gross*1.3), seconds=10+lot.units*4;
  const before=blendSettlement(c,lot.gross).net, after=blendSettlement(c,gross).net;
  return {fee,gross,seconds,before,after,extra:after-before-fee,
    available:c.coins>=fee && (c.blend_jobs?.length??0)<3};
}
/** Find the available recipe with the greatest value over selling its crops raw. */
export function suggestBlend(c:FarmCareer,pack:BlendPack='standard') {
  let best:{mix:number[];process:BlendProcess;quote:NonNullable<ReturnType<typeof blendQuote>>}|null=null;
  for(let a=0;a<=Math.min(3,blendAvailable(c,0));a++)
    for(let b=0;b<=Math.min(3,blendAvailable(c,1));b++)
      for(let d=0;d<=Math.min(3,blendAvailable(c,2));d++) {
        for(const process of ['fresh','dried'] as const) {
        const mix=[a,b,d], quote=blendQuote(c,mix,pack,process);
        if(!quote || !quote.available || quote.fee>c.coins || quote.extraValue===null) continue;
        if(!best || quote.extraValue>(best.quote.extraValue??-Infinity)) best={mix,process,quote};
        }
      }
  return best;
}
export function cleanBuildingName(value:unknown):string {
  return typeof value==='string'?Array.from(value,c=>c.charCodeAt(0)<32 || c.charCodeAt(0)===127?' ':c).join('').trim().slice(0,32):'';
}
function startWaitingProjects(c:FarmCareer,now:number) {
  const waiting=c.buildings.filter(b=>b.queued && (b.days_left??0)>0)
    .sort((a,b)=>(a.queue_order??a.slot+1)-(b.queue_order??b.slot+1));
  for(const b of waiting) {
    if(!buildersAvailable(c)) break;
    delete b.queued;delete b.queue_order;
    b.ready_at=now+Math.max(1,b.pending_level??1)*60;
  }
}
function scheduleProject(c:FarmCareer,b:Building,target:number,paid:number,now=Date.now()/1000) {
  const available=buildersAvailable(c)>0;
  b.pending_level=target;b.days_left=target;b.project_paid=paid;
  if(available) {
    delete b.queued;delete b.queue_order;b.ready_at=now+target*60;
  } else {
    b.queued=true;b.queue_order=1+Math.max(0,...c.buildings.map(x=>x.queue_order??0));
    delete b.ready_at;
  }
}
export function finishProjects(c: FarmCareer, now = Date.now()/1000) {
  for (const b of c.buildings) if ((b.days_left ?? 0) > 0 && !b.queued && b.ready_at !== undefined) {
    if (b.ready_at <= now) {
      b.level = b.pending_level ?? b.level; b.pending_level = 0; b.days_left = 0; b.project_paid = 0; delete b.ready_at; b.awaiting_collection=true;
    } else b.days_left = Math.min(b.days_left ?? 0,Math.ceil((b.ready_at-now)/60));
  }
  startWaitingProjects(c,now);
  c.career_milestones=careerProgress(c);
}
export function toolQuote(c:FarmCareer,design:ToolDesign,day=c.day) {
  const index=TOOL_HEADS.indexOf(design.head);
  const wanted=TOOL_HEADS[(day-1+REGIONS.indexOf(c.region))%TOOL_HEADS.length];
  const reinforced=design.handle==='Ash';
  const cost=[10,14,16][index]+(reinforced?8:4);
  const gross=cost+7+(reinforced?3:0)+(wanted===design.head?6:0);
  const seconds=Math.ceil((12+index*2+(reinforced?4:0))/Math.max(1,buildingLevel(c,'workshop')));
  return {cost,gross,wanted,seconds,...blendSettlement(c,gross)};
}
function validTool(d:ToolDesign) {
  return typeof d?.name==='string' && !!d.name.trim() && d.name.length<=24 &&
    TOOL_HEADS.includes(d.head) && TOOL_HANDLES.includes(d.handle);
}
export type ScanMode='camera'|'fusion';
export type FarmAction = {type:'makeTool';design:ToolDesign} | {type:'sellTool'} |
  {type:'precisionHarvest';id:number;mode:ScanMode;indices:number[];reviewed?:boolean} |
  {type:'holdHarvest';enabled:boolean} |
  { type: 'plant' | 'water' | 'harvest' | 'expand' | 'cropDefault'; index: number } |
  { type:'collectBuilding'; slot:number } | { type:'hireBuilder' } |
  { type:'careerClaim' } |
  { type:'tend' } | { type:'buildingWork'; slot:number } |
  { type: 'work'; work: FarmWork; indices?:number[] } |
  { type: 'marketSell'; units: number[] } |
  { type: 'guideVisibility'; hidden: boolean } | { type: 'guideStudio' } |
  { type: 'fit' | 'unfit'; slot: number; module: string } | { type: 'paint'; slot: number; paint: string } |
  { type: 'customize'; slot: number; modules: string[]; paint: string } |
  { type: 'planSave'; plan: BuildPlan; replace?: number } | { type: 'planDelete'; index: number } |
  { type: 'program' | 'bench' | 'commission'; id: number; blocks: Block[]; controller: Controller; jobOrder?:FarmWork[] } |
  { type: 'designDelete'; id:number } |
  { type:'roverProduce'; id:number; quantity:number } | { type:'roverCollect' } |
  { type: 'deploy' | 'recall'; id: number } | { type: 'roverWork'; id: number; work: FarmWork; indices?:number[] } |
  { type: 'blendMake' | 'blendQueue'; name: string; mix: number[]; count?:number; pack?:BlendPack; label?:BlendLabel; process?:BlendProcess; sellNow?:boolean } |
  { type:'blendCollect'; index:number; sellNow?:boolean; toBuyer?:boolean } |
  { type:'blendRefine'; index:number } |
  { type: 'blendRecipe'; name: string; mix: number[]; pack?:BlendPack; label?:BlendLabel; process?:BlendProcess; previousName?:string } | { type:'blendSellAll' } |
  { type: 'blendSell' | 'blendDelete' | 'blendDeliver'; index: number } |
  { type: 'day' | 'sell' | 'level' | 'recover' } | { type: 'labComplete'; value: number } | { type: 'crop'; crop: number; index?: number } |
  { type: 'region'; region: string } |
  { type: 'offer'; crop: number } | { type: 'cancel' | 'deliver' } |
  { type: 'yard' } |
  { type: 'projectRush'; slot:number; approved:number } | { type: 'projectCancel'; slot:number } |
  { type: 'build'; kind: BuildingKind; paint: string; modules: string[]; position?: YardPoint; rotation?: number; name?:string } |
  { type:'decorPlace'; item:YardDecorItem; decorIndex?:number } | { type:'decorRemove'; decorIndex:number } |
  { type: 'nameBuilding'; slot:number; name:string } |
  { type: 'move'; slot: number; position: YardPoint; rotation: number } |
  { type: 'upgrade'; slot: number } |
  { type: 'layout'; name: string; parts: RoverPart[]; editId?: number; copyFrom?:number } |
  { type: 'design'; name: string; frame: number; drive: number; sensor: number; tool: number };
export type FarmWork = 'plant' | 'water' | 'harvest';
export function tendQuote(c:FarmCareer) {
  const jobs=(['harvest','water','plant'] as FarmWork[]).map(work=>({work,...workPlan(c,work)}))
    .filter(job=>job.indices.length>0);
  return {jobs,plots:jobs.reduce((n,job)=>n+job.indices.length,0),cost:jobs.reduce((n,job)=>n+job.cost,0)};
}
function checkedRover(value: unknown) {
  if (!value || typeof value!=='object') return null;
  const d=value as {assembly?:unknown;controller?:unknown;program?:unknown;verified?:unknown;jobOrder?:unknown};
  if (!Array.isArray(d.assembly) || !d.assembly.every(isRoverPart) || !layoutReady(d.assembly) ||
    (d.controller!=='steady' && d.controller!=='eco')) return null;
  const blocks=cleanBlocks(d.program), controller=d.controller;
  if (!validBlocks(blocks) || roverProfile(d.assembly,controller).overloaded ||
    d.verified!==roverSignature(d.assembly,controller,blocks)) return null;
  return {assembly:d.assembly,controller:controller as Controller,program:blocks,verified:d.verified,
    jobOrder:roverJobOrder(d.assembly,d.jobOrder)};
}
export function deployedRover(c:FarmCareer,id:number) {
  return c.fleet_ids.includes(id) ? checkedRover(c.fleet_snapshots[String(id)]) : null;
}
/** Old saves without a battery record start with a full virtual battery. */
export function roverEnergy(c:FarmCareer,id:number):number {
  const value=c.fleet_energy?.[String(id)];
  return Number.isFinite(value)?Math.max(0,Math.min(ROVER_BATTERY_CAPACITY,Math.floor(value!))):ROVER_BATTERY_CAPACITY;
}
export type RoverProductionOrder = {
  name:string; price:number; ready_at:number; cost:number; tax:number; quantity:number;
  design:{assembly:RoverPart[];controller:Controller;program:Block[];paint:string};
};
/** Saved orders also come from Godot, which represents an empty order as {}. */
export function activeRoverOrder(c:FarmCareer):RoverProductionOrder|null {
  const value=c.production_order;
  if(!value || typeof value!=='object') return null;
  const order=value as Partial<RoverProductionOrder>;
  return typeof order.name==='string' && typeof order.price==='number' && Number.isFinite(order.price) &&
    typeof order.ready_at==='number' && Number.isFinite(order.ready_at) &&
    typeof order.quantity==='number' && order.quantity>=1 && order.quantity<=3
    ? order as RoverProductionOrder : null;
}
export function roverProductionQuote(c:FarmCareer,id:number) {
  const rover=checkedRover(c.designs.find(d=>d.id===id));
  if(!rover) return null;
  const parts=partCost(rover.assembly), cost=parts+Math.max(4,Math.ceil(parts*0.25));
  // Buyers value usable attachments and all-weather sensing as well as speed.
  const tools=new Set(rover.assembly.filter(p=>p.category==='tool').map(p=>p.choice)).size;
  const lidar=rover.assembly.some(p=>p.category==='sensor' && p.choice===1);
  const margin=Math.max(8,Math.min(30,Math.round(roverProfile(rover.assembly,rover.controller).acceleration*4)+tools*2+(lidar?3:0)));
  const rate=regionRates(c.region).tax/100;
  const gross=Math.ceil((cost+margin)/(1-rate)), tax=Math.ceil(gross*rate);
  return {cost,price:gross-tax,tax};
}
export function roverCanWork(c:FarmCareer,id:number,work:FarmWork):boolean {
  const rover=deployedRover(c,id), tool={water:0,harvest:1,plant:2}[work];
  return !!rover?.assembly.some(p=>p.category==='tool' && p.choice===tool);
}
export function designVerified(c:FarmCareer,id:number):boolean {
  return !!checkedRover(c.designs.find(d=>d.id===id));
}
/** Quote the plots that can be worked now, in map order. Planting never exceeds the balance. */
export function workPlan(c: FarmCareer, work: FarmWork, selected?:number[]): { indices: number[]; cost: number } {
  const indices: number[]=[];
  const wanted={plant:'empty',water:'planted',harvest:'ripe'}[work];
  let cost=0;
  for(let i=0;i<c.plots.length;i++) {
    if(selected && !selected.includes(i)) continue;
    if(c.plots[i]!==wanted) continue;
    const price=work==='plant' ? (seedQuote(c,i)?.cost ?? Infinity) : 0;
    if(cost+price>c.coins) continue;
    indices.push(i); cost+=price;
  }
  return {indices,cost};
}
/** Estimate one out-and-back route per plot using the deployed design and its saved program. */
export function roverWorkQuote(c:FarmCareer,id:number,work:FarmWork,selected?:number[]) {
  const rover=deployedRover(c,id);
  const empty={indices:[] as number[],seedCost:0,fuelCost:0,energyCost:0,seconds:0,reason:''};
  if(!rover || !roverCanWork(c,id,work)) return {...empty,reason:'Deploy a rover with the matching tool.'};
  const lidar=rover.assembly.some(p=>p.category==='sensor' && p.choice===1);
  const w=weather(c), clarity=w===1 ? (lidar ? .92 : .65) : w===2 ? (lidar ? .97 : .90) : 1;
  if(.93>(lidar?2:1.35)*clarity) return {...empty,reason:'Camera visibility is too low today.'};
  const profile=roverProfile(rover.assembly,rover.controller), blocks=rover.program;
  const drives=blocks.filter(b=>b==='drive').length;
  const distance=3.5*(drives+1); // Include the return to the yard.
  const traction=w===1?1.15:w===2?1.35:1;
  // Virtual task loads distinguish the nozzle, claw and hopper. Lidar costs
  // more to scan but can work in rain when the camera cannot.
  const taskLoad={water:2,harvest:7,plant:4}[work], scanLoad=lidar?2:0.5;
  const motion=profile.resistance*distance*traction+0.5*profile.mass*profile.speed**2*(drives+1);
  // The battery certificate calibrates the simulated drivetrain.
  const certificates=labCompleted(c.engineering_lab).length;
  const motionFactor=certificates>=8 && c.fleet_ids.length>=2 ? .85 : certificates>=2 ? .9 : 1;
  const joules=motion*motionFactor+taskLoad+scanLoad;
  const seconds=distance/profile.speed+blocks.filter(b=>b!=='drive' && b!=='stop').length*.6+taskLoad*.2;
  const indices:number[]=[];
  let seedCost=0,fuelCost=0,energyCost=0;
  for(const index of workPlan(c,work,selected).indices) {
    const nextSeed=work==='plant' ? (seedQuote(c,index)?.cost ?? Infinity) : 0;
    const nextFuel=Math.ceil(joules*(indices.length+1)/250);
    const nextEnergy=Math.max(1,Math.ceil(joules*(indices.length+1)/12));
    if(seedCost+nextSeed+nextFuel>c.coins || nextEnergy>roverEnergy(c,id)) continue;
    indices.push(index);seedCost+=nextSeed;fuelCost=nextFuel;energyCost=nextEnergy;
  }
  const reason=indices.length?'':roverEnergy(c,id)<Math.max(1,Math.ceil(joules/12))
    ?'Battery is empty. Advance a farm day to recharge.':'No affordable plots are ready for this rover.';
  return {indices,seedCost,fuelCost,seconds:Math.ceil(seconds*indices.length),
    energyCost,reason};
}
function harvestBonus(farm:FarmCareer) {
  const active=farm.buildings.filter(b=>b.level>0);
  const sheds=active.filter(b=>b.kind==='harvest');
  const parts=active.flatMap(b=>b.modules??[]).filter(m=>m==='tank'||m==='conveyor').length;
  return Number(sheds.some(b=>b.level>=3))+Math.max(0,sheds.length-1)+Math.min(3,parts);
}

/** Holding crops pauses only automated harvesting. Manual work always remains available. */
export function holdingHarvest(c:FarmCareer) {
  return c.precision_hold===true && labCompleted(c.engineering_lab).length>=5 &&
    c.fleet_ids.some(id=>roverCanWork(c,id,'harvest'));
}

/** The scanner reads a synthetic field. Only verified deployed parts can act on it. */
export function precisionHarvestQuote(c:FarmCareer,id:number,mode:ScanMode) {
  const values=labCompleted(c.engineering_lab), fusion=mode==='fusion';
  const threshold=fusion?75:values[4]??100;
  const scan=simulatedFieldScan(c.plots,threshold,fusion?values[5]:undefined,c.day);
  const candidates=scan.detected.map(n=>n-1).filter(i=>c.plots[i]==='ripe');
  const sensor=(choice:number)=>c.fleet_ids.some(r=>deployedRover(c,r)?.assembly
    .some(p=>p.category==='sensor' && p.choice===choice));
  const equipment=!roverCanWork(c,id,'harvest') ? 'Deploy a rover with a harvest claw.' :
    !sensor(0) ? 'Deploy a camera on this rover or a teammate.' :
    fusion && !sensor(1) ? 'Add lidar to your deployed fleet for fusion.' : '';
  const gate=mode!=='camera' && !fusion ? 'Choose a scan mode.' :
    values.length<(fusion?6:5) ? 'Earn the matching engineering certificate first.' :
    equipment ? equipment :
    !scan.targets ? 'Water crops and advance the day to ripen them.' :
    !candidates.length ? 'No ripe plots detected. Harvest by hand or scan another day.' : '';
  const route=roverWorkQuote(c,id,'harvest',gate?[]:candidates);
  const bonus=route.indices.length;
  const crates=route.indices.reduce((n,i)=>n+rules.yield_units[i],0)+bonus*(1+harvestBonus(c));
  // A 3D save may have automatic replanting enabled. Reserve fuel before pricing seeds.
  const replant:number[]=[];
  let seedCost=0;
  if(c.auto_replant) for(const i of route.indices) {
    const cost=seedQuote(c,i)?.cost??Infinity;
    if(route.fuelCost+seedCost+cost<=c.coins) {seedCost+=cost;replant.push(i);}
  }
  return {...route,scan,threshold,bonus,crates,replant,seedCost,needsReview:scan.falseAlarms>0 && values.length<7,
    needsEquipment:!!equipment,reason:gate || route.reason};
}

/** Compare a finished design with the current farm using the same rules as play. */
export function buildingImpact(c:FarmCareer,kind:BuildingKind,modules:string[],slot?:number):string[] {
  if(!validModules(kind,modules)) return [];
  const current=slot===undefined?undefined:c.buildings.find(b=>b.slot===slot);
  const design:Building={kind,slot:slot??-1,rotation:current?.rotation??0,position:current?.position,level:current?.level||1,paint:'original',modules};
  const next={...c,buildings:[...c.buildings.filter(b=>b!==current),design]};
  const effects:string[]=[];
  if(kind==='nursery') {
    const before=seedDiscount(c), after=seedDiscount(next);
    effects.push(after===before?'No further seed discount':`Seed savings per unit · ${before} → ${after} coins`);
    effects.push(CROPS.map((name,i)=>`${name} ${seedQuote(next,0,i)?.cost}`).join(' · ')+' per unit');
  }
  const harvest=harvestBonus(next)-harvestBonus(c);
  if(harvest) effects.push(`${harvest>0?'+':''}${harvest} crate per harvested plot`);
  const sale=Math.round((saleBonus(next)-saleBonus(c))*100);
  if(sale) effects.push(`${sale>0?'+':''}${sale}% crop sale price`);
  // A new building has no yard position yet, so route savings are not included.
  const saving=upkeep(c)-upkeep(next,slot===undefined?fieldServiceRoutes(c.buildings):fieldServiceRoutes(next.buildings));
  if(saving>0) effects.push(`Save ${saving} coins on today's upkeep`);
  if(saving<0) effects.push(`Upkeep increases by ${-saving} coins today`);
  if(modules.includes('mixer') && !c.buildings.some(b=>b!==current && b.level>0 && b.modules?.includes('mixer')))
    effects.push('25% less blend processing time');
  if(modules.includes('packer') && !c.buildings.some(b=>b!==current && b.level>0 && b.modules?.includes('packer')))
    effects.push('Save 2 coins per branded batch');
  for(const [part,description] of [['mixer','Blend processing speed bonus removed'],['packer','Branded packaging discount removed']]) {
    if(current?.modules?.includes(part) && !modules.includes(part) &&
      !next.buildings.some(b=>b.level>0 && b.modules?.includes(part))) effects.push(description);
  }
  return effects;
}

export function buildingEditQuote(c: FarmCareer, slot: number, modules: string[], paint: string) {
  const b=c.buildings.find(x=>x.slot===slot);
  if(!b || b.level<1 || (b.days_left??0)>0 || !validModules(b.kind,modules) || !validBuildPaint(paint)) return null;
  const current=b.modules??(typeof b.module==='string' && b.module?[b.module]:[]);
  const cost=modules.filter(m=>!current.includes(m)).reduce((n,m)=>n+BUILD_MODULES[b.kind][m].cost,0);
  const refund=current.filter(m=>!modules.includes(m)).reduce((n,m)=>n+Math.floor((BUILD_MODULES[b.kind][m]?.cost??0)/2),0);
  return {cost,refund,affordable:c.coins+refund>=cost};
}

export function applyFarmAction(source: FarmCareer, action: FarmAction): { data: FarmCareer; message: string; changed: boolean } {
  const c = structuredClone(source); finishProjects(c);
  const fail = (message: string) => ({ data: source, message, changed: false });
  let message = '';
  const lesson = (step: number) => { if (c.lesson_step === step) c.lesson_step = step+1; };
  const markCareer=(event:CareerEvent)=>{const progress=careerProgress(c);progress.events[event]=true;c.career_milestones=progress;};
  const productSale = (count:number,refined=false) => {
    c.product_batches_sold=Math.max(0,Number(c.product_batches_sold)||0)+count;
    if(refined) markCareer('refinedSale');
  };
  const i = 'index' in action ? (action.index ?? -1) : -1;
  if ('index' in action && (!Number.isInteger(i) || i < 0 || i >= 12)) return fail('Choose a valid item.');
  switch (action.type) {
    case 'labComplete': {
      const completed=labCompleted(c.engineering_lab), stage=ENGINEERING_STAGES[completed.length];
      if (!stage) return fail('All engineering certificates are complete.');
      const access=labAccess(completed.length,level(c),c.fleet_ids.length);
      if (access) return fail(access);
      if (!evaluateLab(completed.length,action.value,true).passed) return fail('The test did not pass. Adjust your design and try again.');
      c.engineering_lab=[...completed,action.value]; c.coins+=stage.reward;
      message=`Certificate earned · +${stage.reward} coins.`; break;
    }
    case 'makeTool': {
      if(!buildingLevel(c,'workshop') || c.tool_order || !validTool(action.design))
        return fail('Choose a named tool and an available workshop.');
      const {cost,seconds}=toolQuote(c,action.design);
      if(c.coins<cost) return fail('Not enough coins for parts.');
      c.coins-=cost;
      const {name,head,handle}=action.design;
      c.tool_design={name:name.trim(),head,handle};
      c.tool_order={design:{...c.tool_design},day:c.day,readyAt:Date.now()+seconds*1000};
      message='Tool production started.'; break;
    }
    case 'sellTool': {
      const order=c.tool_order;
      if(!order || !validTool(order.design) || !Number.isSafeInteger(order.day) || order.day<1 || order.day>c.day ||
         !Number.isFinite(order.readyAt) || order.readyAt>Date.now()) return fail('No finished tool to sell.');
      const {net,repayment}=toolQuote(c,order.design,order.day);
      c.coins+=net;c.debt-=repayment;
      c.tools_sold=(c.tools_sold??0)+1;
      message=`Sold ${order.design.name} · +${net} coins.`;
      delete c.tool_order; break;
    }
    case 'hireBuilder': {
      const quote=nextBuilderQuote(c);
      if(!quote || !quote.available) return fail('Builder unavailable. Check the farm level and coins.');
      c.coins-=quote.cost;
      c.hired_builder_capacity=builderCapacity(c)+1;
      startWaitingProjects(c,Date.now()/1000);
      message='Builder hired.'; break;
    }
    case 'careerClaim': {
      const step=careerStep(c);
      if(!step?.ready) return fail('Finish the current career step first.');
      const progress=careerProgress(c);
      progress.claimed++; c.career_milestones=progress; c.coins+=step.reward;
      message=`Career step complete · +${step.reward} coins.`; break;
    }
    case 'guideVisibility':
      c.lesson_hidden=action.hidden; message=action.hidden?'Farm guide hidden.':'Farm guide shown.'; break;
    case 'guideStudio':
      if(guideStage(c)===6) c.lesson_step=7;
      message='Studio opened.'; break;
    case 'marketSell': {
      const quote=marketQuote(c,action.units);
      if(!quote || !quote.count) return fail('Choose available, unreserved crops.');
      const typed=Object.values(c.crop_stock).reduce((n,v)=>n+Math.max(0,v),0);
      const untyped=Math.max(0,c.crates-typed);
      c.coins+=quote.net; c.debt-=quote.repayment; c.sales+=quote.count; c.crates-=quote.count;
      action.units.forEach((n,i)=>{const fromStock=i===0?Math.max(0,n-untyped):n;
        c.crop_stock[String(i)]=Math.max(0,(c.crop_stock[String(i)]??0)-fromStock);});
      lesson(4); message=`Sold ${quote.count} crates · +${quote.net} coins after tax and debt.`; break;
    }
    case 'customize': {
      const quote=buildingEditQuote(c,action.slot,action.modules,action.paint);
      if(!quote) return fail('Finish construction and choose valid parts and paint.');
      if(!quote.affordable) return fail('Not enough coins.');
      const b=c.buildings.find(x=>x.slot===action.slot)!;
      c.coins+=quote.refund-quote.cost;
      b.modules=[...action.modules]; delete b.module; b.paint=action.paint;
      message='Building customized.'; break;
    }
    case 'fit':
    case 'unfit': {
      const b=c.buildings.find(x=>x.slot===action.slot);
      if(!b || b.level<1 || (b.days_left??0)>0) return fail('Finish construction first.');
      const spec=BUILD_MODULES[b.kind][action.module], fitted=[...(b.modules??(typeof b.module==='string' && b.module?[b.module]:[]))];
      if(!spec) return fail('This part does not fit.');
      if(action.type==='fit') {
        if(fitted.includes(action.module) || fitted.length>=buildPartLimit(b.kind)) return fail('No free part slots.');
        if(c.coins<spec.cost) return fail('Not enough coins.');
        c.coins-=spec.cost; fitted.push(action.module); message=`${spec.name} fitted.`;
      } else {
        if(!fitted.includes(action.module)) return fail('Part is not fitted.');
        fitted.splice(fitted.indexOf(action.module),1); const refund=Math.floor(spec.cost/2); c.coins+=refund;
        message=`Part removed · ${refund} coins refunded.`;
      }
      b.modules=fitted; delete b.module; break;
    }
    case 'paint': {
      const b=c.buildings.find(x=>x.slot===action.slot);
      if(!b || (b.days_left??0)>0 || !validBuildPaint(action.paint)) return fail('Finish construction first.');
      b.paint=action.paint; message='Building painted.'; break;
    }
    case 'planSave': {
      const p=action.plan, name=p.name.trim().slice(0,32), plans=c.build_plans??[], replace=action.replace;
      if(!name || !validModules(p.kind,p.modules) || !validBuildPaint(p.paint) || !Number.isInteger(p.rotation) || p.rotation<0 || p.rotation>3)
        return fail('Choose a valid building plan.');
      if(replace!==undefined && (!Number.isInteger(replace) || !plans[replace])) return fail('Plan not found.');
      if(plans.some((x,i)=>i!==replace && x.name.toLowerCase()===name.toLowerCase())) return fail('A plan with that name already exists.');
      if(replace===undefined && plans.length>=8) return fail('Plan library is full. Remove a plan first.');
      const next={...p,name,modules:[...p.modules]};
      c.build_plans=replace===undefined?[...plans,next]:plans.map((plan,i)=>i===replace?next:plan);
      message=replace===undefined?'Building plan saved.':'Building plan updated.'; break;
    }
    case 'planDelete':
      if(!Number.isInteger(action.index) || !c.build_plans?.[action.index]) return fail('Plan not found.');
      c.build_plans.splice(action.index,1); message='Building plan removed.'; break;
    case 'deploy': {
      const design=c.designs.find(d=>d.id===action.id), rover=checkedRover(design);
      if (!design || !rover) return fail('Pass the functional check or 3D drive test first.');
      if (!c.fleet_ids.includes(action.id) && c.fleet_ids.length>=3) return fail('The farm already has three rovers.');
      const updating=c.fleet_ids.includes(action.id);
      if (!updating) c.fleet_ids.push(action.id);
      c.fleet_energy={...(c.fleet_energy??{})};
      if(!updating && c.fleet_energy[String(action.id)]===undefined)
        c.fleet_energy[String(action.id)]=ROVER_BATTERY_CAPACITY;
      c.fleet_snapshots[String(action.id)]={...rover,paint:design.paint??'slate'};
      c.active_design_id=action.id; c.deployed_design_id=c.fleet_ids[0];
      message=updating?'Rover updated.':'Rover deployed to the farm.'; break;
    }
    case 'recall':
      if (!c.fleet_ids.includes(action.id)) return fail('Rover is not deployed.');
      c.fleet_ids=c.fleet_ids.filter(id=>id!==action.id); delete c.fleet_snapshots[String(action.id)];
      c.deployed_design_id=c.fleet_ids[0]??0; message='Rover returned to the studio.'; break;
    case 'designDelete': {
      const index=c.designs.findIndex(d=>d.id===action.id), design=c.designs[index];
      if(!design || !design.assembly.length || c.fleet_ids.includes(action.id) || c.fleet_snapshots[String(action.id)])
        return fail('Recall the rover before removing its design.');
      const refund=partCost(design.assembly.filter(isRoverPart));
      if(c.fleet_energy) delete c.fleet_energy[String(action.id)];
      c.coins+=refund; c.designs.splice(index,1);
      if(!c.designs.length) c.designs.push({id:action.id,name:'Rover 1',assembly:[],controller:'steady'});
      if(c.active_design_id===action.id) c.active_design_id=c.designs[0].id;
      message=`Design removed. Refunded ${refund} coins.`; break;
    }
    case 'roverProduce': {
      if(activeRoverOrder(c)) return fail('A rover is already in production.');
      if(!Number.isInteger(action.quantity) || action.quantity<1 || action.quantity>3)
        return fail('Choose one to three copies.');
      const design=c.designs.find(d=>d.id===action.id), rover=checkedRover(design);
      const quote=roverProductionQuote(c,action.id);
      if(!design || !rover || !quote) return fail('Verify this rover before producing it.');
      const cost=quote.cost*action.quantity;
      if(c.coins<cost) return fail(`Need ${cost-c.coins} more coins for production.`);
      c.coins-=cost;
      c.production_order={name:design.name,price:quote.price*action.quantity,
        ready_at:Date.now()/1000+20*action.quantity,cost,tax:quote.tax*action.quantity,
        quantity:action.quantity,design:{assembly:rover.assembly.map(p=>({...p})),
          controller:rover.controller,program:[...rover.program],paint:typeof design.paint==='string'?design.paint:'slate'}};
      message='Production started. Collect the sale when it is ready.'; break;
    }
    case 'roverCollect': {
      const order=activeRoverOrder(c);
      if(!order || order.ready_at>Date.now()/1000) return fail('No rover sale is ready yet.');
      c.coins+=order.price;
      const {ready_at: _deadline,...receipt}=order;
      const receipts=Array.isArray(c.product_receipts)?c.product_receipts:[];
      c.product_receipts=[{...receipt,day:c.day},...receipts].slice(0,8);
      c.production_order={};
      message=`Sold ${order.quantity} × ${order.name} for ${order.price} coins.`; break;
    }
    case 'holdHarvest': {
      c.precision_hold=action.enabled;
      if(action.enabled && !holdingHarvest(c)) return fail('Certify your scanner and deploy a harvester first.');
      message=action.enabled?'Ripe crops reserved for scanning.':'Automatic harvesting resumed.'; break;
    }
    case 'precisionHarvest': {
      const plan=precisionHarvestQuote(c,action.id,action.mode);
      if(plan.reason) return fail(plan.reason);
      if(plan.needsReview && !action.reviewed) return fail('Review the false alarms before dispatch.');
      if(!Array.isArray(action.indices) || plan.indices.length!==action.indices.length ||
        plan.indices.some((index,n)=>index!==action.indices[n])) return fail('The route changed. Scan again.');
      const result=applyFarmAction(c,{type:'roverWork',id:action.id,work:'harvest',indices:plan.indices});
      if(!result.changed) return fail(result.message);
      for(const index of plan.indices) {
        const crop=String(c.plot_crops[index]);
        result.data.crop_stock[crop]++; result.data.crates++;
      }
      Object.assign(c,result.data);
      for(const index of plan.replant) {
        const planted=applyFarmAction(c,{type:'plant',index});
        if(!planted.changed) return fail(planted.message);
        Object.assign(c,planted.data);
      }
      message=`Precision harvest · ${plan.crates} crates (+${plan.bonus} bonus) · ${plan.energyCost} battery · ${plan.fuelCost} coins fuel.`+
        (plan.seedCost?` Replanted for ${plan.seedCost} coins.`:''); break;
    }
    case 'roverWork': {
      if (!['plant','water','harvest'].includes(action.work) || !roverCanWork(c,action.id,action.work))
        return fail('Deploy a rover with the matching tool first.');
      const plan=roverWorkQuote(c,action.id,action.work,action.indices);
      if (!plan.indices.length) return fail(plan.reason);
      c.coins-=plan.fuelCost;
      c.fleet_energy={...(c.fleet_energy??{}),[String(action.id)]:roverEnergy(c,action.id)-plan.energyCost};
      for(const index of plan.indices) {
        const result=applyFarmAction(c,{type:action.work,index});
        if(!result.changed) return fail(result.message);
        Object.assign(c,result.data);
      }
      markCareer('roverWork');
      message=`Rover completed ${plan.indices.length} plots · ${plan.energyCost} battery units · ${plan.fuelCost} coins fuel.`; break;
    }
    case 'bench': {
      const design=c.designs.find(d=>d.id===action.id);
      if (!design || !design.assembly.every(isRoverPart) || !layoutReady(design.assembly) ||
        !['steady','eco'].includes(action.controller) || !validBlocks(action.blocks)) return fail('Choose a complete rover and valid program.');
      const result=previewRun(design.assembly,action.controller,action.blocks);
      if (!result.success) return fail(result.reason);
      design.program=[...action.blocks]; design.controller=action.controller;
      design.jobOrder=roverJobOrder(design.assembly,action.jobOrder??design.jobOrder);
      design.verified=roverSignature(design.assembly,action.controller,action.blocks);
      design.verification_method='bench';
      c.active_design_id=design.id; message='Functional check passed. Your rover is ready to deploy.'; break;
    }
    case 'commission': {
      // Commit both steps together so a failed deployment never leaves a partial change.
      const checked=applyFarmAction(c,{...action,type:'bench'});
      if(!checked.changed) return fail(checked.message);
      const deployed=applyFarmAction(checked.data,{type:'deploy',id:action.id});
      if(!deployed.changed) return fail(deployed.message);
      return deployed;
    }
    case 'program': {
      const design=c.designs.find(d=>d.id===action.id);
      if (!design || !layoutReady(design.assembly.filter(isRoverPart)) || design.assembly.some(p=>!isRoverPart(p)) ||
        !['steady','eco'].includes(action.controller) || !validBlocks(action.blocks)) return fail('Choose a complete rover and valid program.');
      const changed=JSON.stringify(cleanBlocks(design.program))!==JSON.stringify(action.blocks) || design.controller!==action.controller;
      design.program=[...action.blocks]; design.controller=action.controller;
      design.jobOrder=roverJobOrder(design.assembly.filter(isRoverPart),action.jobOrder??design.jobOrder);
      if (changed) {design.verified=''; design.verification_method='';}
      c.active_design_id=design.id; message=changed?'Program saved. Run a functional check to deploy.':'Job priority saved. Update the farm rover to use it.'; break;
    }
    case 'blendQueue':
    case 'blendMake':
    case 'blendRecipe': {
      if (!buildingLevel(c,'workshop')) return fail('Build a produce workshop first.');
      const pack=action.pack??'standard', process=action.process??'fresh', quote=blendQuote(c,action.mix,pack,process), name=action.name.trim().slice(0,24);
      if(action.label!==undefined && !Object.hasOwn(BLEND_LABELS,action.label)) return fail('Choose a valid label color.');
      const label=pack==='branded'?cleanBlendLabel(action.label):'forest';
      if (!quote || !name) return fail('Name the product and use two crops, or mill one crop, with two to six crates.');
      if (action.type==='blendRecipe') {
        const recipes=c.blend_recipes ?? [];
        const namedIndex=recipes.findIndex(r=>r.name.toLowerCase()===name.toLowerCase());
        const index=action.previousName===undefined?namedIndex:
          recipes.findIndex(r=>r.name.toLowerCase()===action.previousName!.trim().toLowerCase());
        if(action.previousName!==undefined && index<0) return fail('Saved recipe not found.');
        if(action.previousName!==undefined && namedIndex>=0 && namedIndex!==index)
          return fail('Another saved recipe already uses this name.');
        if (index<0 && recipes.length>=8) return fail('Recipe library is full. Remove a recipe first.');
        const recipe={name,mix:[...action.mix],pack,label,process} satisfies BlendRecipe;
        if (index<0) recipes.push(recipe); else recipes[index]=recipe;
        c.blend_recipes=recipes; message='Recipe saved.';
      } else {
        const count=action.count??1;
        if(!Number.isSafeInteger(count) || count<1 || count>12) return fail('Choose a valid batch count.');
        if(action.type==='blendQueue' && (c.blend_jobs?.length??0)>=3) return fail('Collect a production order first.');
        if (action.type==='blendMake' && !action.sellNow && (c.blend_lots?.length ?? 0)+count>12) return fail('Sell a batch to free storage.');
        if (!quote.available || c.coins<quote.fee*count || c.crates<quote.units*count ||
          action.mix.some((n,i)=>blendAvailable(c,i)<n*count)) return fail('Not enough unreserved crops or processing coins.');
        c.coins-=quote.fee*count; c.crates-=quote.units*count;
        action.mix.forEach((n,crop)=>{c.crop_stock[String(crop)]=Math.max(0,(c.crop_stock[String(crop)]??0)-n*count);});
        c.first_blend_started=true;
        c.blend_name=name; c.blend_mix=[...action.mix]; c.blend_pack=pack; c.blend_label=label; c.blend_process=process;
        if(action.type==='blendQueue') {
          const jobs=c.blend_jobs??[], now=Date.now()/1000;
          // Keep a new player design for reuse. Never replace a different recipe
          // with the same name without the explicit save action.
          const recipes=c.blend_recipes??[];
          const existing=recipes.find(r=>r.name.toLowerCase()===name.toLowerCase());
          if(!existing && recipes.length<8) {
            c.blend_recipes=[...recipes,{name,mix:[...action.mix],pack,label,process}];
          }
          const start=Math.max(now,...jobs.map(j=>j.ready_at));
          const lot:BlendLot={name,mix:[...action.mix],pack,label,process,units:quote.units,gross:quote.gross,fee:quote.fee,day:c.day};
          c.blend_jobs=[...jobs,{lot,count,ready_at:start+count*blendBatchSeconds(c,quote.units,process)}];
          message=`Production started: ${count} × ${name}.`;
        } else if(action.sellNow) {
          let received=0;
          for(let batch=0;batch<count;batch++) {
            const sale=blendSettlement(c,quote.gross);
            c.coins+=sale.net;c.debt-=sale.repayment;c.sales+=quote.units;received+=sale.net;
          }
          productSale(count);lesson(4);message=`Made and sold ${count} × ${name} · +${received} coins.`;
        } else {
          c.blend_lots=[...(c.blend_lots??[]),...Array.from({length:count},()=>({name,mix:[...action.mix],pack,label,process,units:quote.units,gross:quote.gross,fee:quote.fee,day:c.day}))];
          message=`${count} × ${name} made. Sell in the market.`;
        }
      }
      break;
    }
    case 'blendRefine': {
      const lot=c.blend_lots?.[i], quote=lot && refineQuote(c,lot);
      if(!lot || !quote || !quote.available) return fail('Refining requires a fresh batch, a level 2 workshop, coins and a free queue slot.');
      const jobs=c.blend_jobs??[], start=Math.max(Date.now()/1000,...jobs.map(j=>j.ready_at));
      c.coins-=quote.fee;
      c.blend_lots!.splice(i,1);
      c.blend_jobs=[...jobs,{lot:{...lot,mix:[...lot.mix],process:'dried',refined:true,gross:quote.gross,fee:lot.fee+quote.fee},count:1,ready_at:start+quote.seconds}];
      markCareer('refine');
      message=`Refining ${lot.name} · ${quote.seconds}s of processing.`;break;
    }
    case 'blendCollect': {
      const jobs=c.blend_jobs??[], job=jobs[i];
      if(!job || !Number.isSafeInteger(job.count) || job.count<1 || job.count>12 || !Number.isFinite(job.ready_at))
        return fail('Production order not found.');
      if(job.ready_at>Date.now()/1000) return fail('Production is still running.');
      if(action.toBuyer && !matchesBlendRequest(c,job.lot)) return fail('This batch does not match the buyer request.');
      const storageCount=action.toBuyer ? job.count-1 : action.sellNow ? 0 : job.count;
      if((c.blend_lots?.length??0)+storageCount>12) return fail('Sell a batch to free storage.');
      if(action.toBuyer) {
        const sale=blendRequestSale(c,job.lot);
        c.coins+=sale.net;c.debt-=sale.repayment;c.sales+=job.lot.units;
        c.blend_request_day=c.day;
        c.blend_lots=[...(c.blend_lots??[]),...Array.from({length:storageCount},()=>({...job.lot,mix:[...job.lot.mix]}))];
        productSale(1,!!job.lot.refined);lesson(4);
        message=`Delivered ${job.lot.name} to buyer · +${sale.net} coins.`;
      } else if(action.sellNow) {
        const sale=blendBatchSettlement(c,job.lot.gross,job.count);
        c.coins+=sale.net;c.debt-=sale.repayment;c.sales+=job.lot.units*job.count;
        productSale(job.count,!!job.lot.refined);lesson(4);message=`Sold ${job.count} × ${job.lot.name} · +${sale.net} coins.`;
      } else {
        c.blend_lots=[...(c.blend_lots??[]),...Array.from({length:job.count},()=>({...job.lot,mix:[...job.lot.mix]}))];
        message=`Collected ${job.count} × ${job.lot.name}.`;
      }
      c.blend_jobs=jobs.filter((_,index)=>index!==i);break;
    }
    case 'blendDeliver':
    case 'blendSell': {
      const lot=c.blend_lots?.[i];
      if (!lot) return fail('Batch not found.');
      if(action.type==='blendDeliver' && !matchesBlendRequest(c,lot)) return fail('This batch does not match the buyer request.');
      const quote=action.type==='blendDeliver'?blendRequestSale(c,lot):blendSettlement(c,lot.gross);
      c.coins+=quote.net; c.debt-=quote.repayment; c.sales+=lot.units;
      if(action.type==='blendDeliver') c.blend_request_day=c.day;
      c.blend_lots?.splice(i,1); productSale(1,!!lot.refined);lesson(4); message=`${action.type==='blendDeliver'?'Delivered':'Sold'} ${lot.name} · +${quote.net} coins.`; break;
    }
    case 'blendSellAll': {
      const lots=c.blend_lots??[];
      if(!lots.length) return fail('No finished batches to sell.');
      const quote=blendStockSettlement(c);
      c.coins+=quote.net;c.debt-=quote.repayment;c.sales+=lots.reduce((n,lot)=>n+lot.units,0);
      c.blend_lots=[];productSale(lots.length,lots.some(lot=>lot.refined));lesson(4);message=`Sold ${lots.length} batches · +${quote.net} coins.`;break;
    }
    case 'blendDelete':
      if (!c.blend_recipes?.[i]) return fail('Recipe not found.');
      c.blend_recipes.splice(i,1); message='Recipe removed.'; break;
    case 'tend': {
      const shift=tendQuote(c);
      if(!shift.plots) return fail('No affordable farm work is ready.');
      for(const job of shift.jobs) {
        const result=applyFarmAction(c,{type:'work',work:job.work,indices:job.indices});
        if(!result.changed) return fail(result.message);
        Object.assign(c,result.data);
      }
      message=`Tended ${shift.plots} plots · ${shift.cost} seed coins.`;
      break;
    }
    case 'buildingWork': {
      const building=c.buildings.find(b=>b.slot===action.slot);
      if(!building || building.level<1 || (building.days_left??0)>0 ||
        (building.kind!=='irrigation' && building.kind!=='harvest')) return fail('This building is not ready for farm work.');
      return applyFarmAction(c,{type:'work',work:building.kind==='irrigation'?'water':'harvest'});
    }
    case 'work': {
      if (!['plant','water','harvest'].includes(action.work)) return fail('Choose a farm task.');
      if(action.indices && (!Array.isArray(action.indices) || !action.indices.length ||
        new Set(action.indices).size!==action.indices.length || action.indices.some(n=>!Number.isInteger(n) || n<0 || n>=c.plots.length)))
        return fail('Choose valid plots.');
      const plan=workPlan(c,action.work,action.indices);
      if(action.indices && plan.indices.length!==action.indices.length) return fail('Selected plots changed or need more coins.');
      if (!plan.indices.length) return fail('No plots are ready for this task.');
      for (const index of plan.indices) {
        const result=applyFarmAction(c,{type:action.work,index});
        if (!result.changed) return fail(result.message);
        Object.assign(c,result.data);
      }
      message=`${{plant:'Planted',water:'Watered',harvest:'Harvested'}[action.work]} ${plan.indices.length} plots${plan.cost ? ` · ${plan.cost} coins` : ''}.`;
      break;
    }
    case 'offer':
      if (!rules.crops[action.crop] || level(c)<Math.max(2,rules.crops[action.crop].level) || delivery(c) || c.day<Number(c.delivery_next_day??1))
        return fail('No delivery is available.');
      c.crop_delivery=deliveryOffer(c,action.crop); c.selected_crop=action.crop; message='Crop delivery accepted.'; break;
    case 'cancel':
      if (!delivery(c)) return fail('No active delivery.');
      c.crop_delivery={}; c.delivery_next_day=c.day+1; message='Delivery canceled.'; break;
    case 'deliver': {
      const d=delivery(c); if (!d || !deliveryReady(c)) return fail('Harvest more crops first.');
      const tax=Math.ceil(d.gross*rules.regions[REGIONS.indexOf(c.region)].tax/100);
      const repayment=Math.min(c.debt,Math.floor((d.gross-tax)/2));
      c.crop_stock[String(d.crop)]-=d.units; c.crates-=d.units; c.debt-=repayment;
      c.coins+=d.gross-tax-repayment; c.sales+=d.units; c.crop_delivery={}; c.delivery_next_day=c.day+1;
      lesson(4); message='Crop delivery completed.'; break;
    }
    case 'region':
      if (!REGIONS.includes(action.region) || !canChooseRegion(c)) return fail('Choose a region before starting work.');
      c.region = action.region; c.region_chosen = true; message = 'Region updated.'; break;
    case 'recover':
      if (!needsStarterSeeds(c)) return fail('Starter supplies are only available when you cannot continue.');
      c.coins += 12; message = 'Cooperative starter grant: 12 coins.'; break;
    case 'cropDefault':
      if(c.plots[i]!=='empty') return fail('Choose an empty plot.');
      if(c.plot_seed_choices) delete c.plot_seed_choices[String(i)];
      message='Plot now uses the farm default.'; break;
    case 'crop':
      if (!rules.crops[action.crop] || level(c) < rules.crops[action.crop].level) return fail('Crop is locked.');
      if(action.index!==undefined) {
        if(!Number.isInteger(action.index) || c.plots[action.index]!=='empty') return fail('Choose an empty plot.');
        c.plot_seed_choices={...c.plot_seed_choices,[String(action.index)]:action.crop};
      } else {
        c.selected_crop=action.crop; c.plot_seed_choices={};
      }
      message='Seeds selected.'; break;
    case 'plant': {
      const cropId=cropForPlot(c,i), crop=rules.crops[cropId], cost=seedQuote(c,i,cropId)?.cost ?? Infinity;
      if (c.plots[i] !== 'empty' || c.coins < cost) return fail('Not enough coins for seeds.');
      c.coins -= cost; c.plot_crops[i] = cropId; c.growth_left[i] = crop.days;
      c.plots[i] = buildingLevel(c,'irrigation') >= 3 ? 'watered' : 'planted'; lesson(0);
      message = 'Seeds planted.'; break;
    }
    case 'water':
      if (c.plots[i] !== 'planted') return fail('Plant seeds first.');
      c.plots[i] = 'watered'; lesson(1); message = 'Watered.'; break;
    case 'harvest': {
      if (c.plots[i] !== 'ripe') return fail('Wait for the crop to ripen.');
      const crop = String(c.plot_crops[i]);
      const amount = rules.yield_units[i] + harvestBonus(c);
      c.crop_stock[crop] = (c.crop_stock[crop] ?? 0) + amount; c.crates += amount;
      c.plots[i] = 'empty'; c.growth_left[i] = 0; lesson(3); message = 'Harvest stored.'; break;
    }
    case 'sell': {
      if (!c.crates) return fail('Harvest a crop first.');
      if (holdingDelivery(c)) return fail('Deliver or cancel the active crop order first.');
      const q = sale(c); c.coins += q.net; c.debt -= q.repayment; c.sales += c.crates;
      c.crates = 0; c.crop_stock = {}; lesson(4); message = `Sold crops · +${q.net} coins after tax and debt.`; break;
    }
    case 'level':
      if (level(c) >= 7 || c.sales < LEVELS[level(c)]) return fail('Sell more crops to level up.');
      c.rank_floor++; message = `Farm level ${level(c)} reached!`; break;
    case 'expand': {
      if (i !== c.plots.filter(p => p !== 'locked').length || c.sales < 1 ||
        level(c) < PLOT_LEVELS[i] || c.coins < PLOT_COSTS[i]) return fail('This plot is not ready to unlock.');
      c.coins -= PLOT_COSTS[i]; c.plots[i] = 'empty'; lesson(5); message = 'Farm expanded.'; break;
    }
    case 'day': {
      const w = weather(c,c.day+1), cost = upkeep(c), paid = Math.min(cost,c.coins);
      c.coins -= paid; c.debt += cost-paid; c.day++; lesson(2);

      const delivery = c.crop_delivery as { due?: number } | undefined;
      if (delivery && typeof delivery.due === 'number' && c.day > delivery.due) {
        c.crop_delivery = {}; c.delivery_next_day = c.day;
      }
      const reserveHarvest=holdingHarvest(c);
      for (let n = 0; n < 12; n++) {
        const next=growPlot(c.plots[n],c.growth_left[n],w,buildingLevel(c,'irrigation'));
        c.plots[n]=next.state;c.growth_left[n]=next.remaining;
        if (!reserveHarvest && c.plots[n] === 'ripe' && buildingLevel(c,'harvest') >= 2) {
          const result = applyFarmAction(c,{type:'harvest',index:n}); Object.assign(c,result.data);
        }
      }
      for (const b of c.buildings) if ((b.days_left ?? 0) > 0 && !b.queued) {
        b.days_left = (b.days_left ?? 0)-1; b.ready_at = (b.ready_at ?? Date.now()/1000)-60;
        if (!b.days_left) { b.level = b.pending_level ?? b.level; b.pending_level = 0; b.project_paid = 0; delete b.ready_at; b.awaiting_collection=true; }
      }
      finishProjects(c,Date.now()/1000);
      // A farm day also gives workshops time to finish. Players can keep
      // farming instead of waiting on a real-time countdown.
      const now=Date.now();
      if(c.blend_jobs) c.blend_jobs=c.blend_jobs.map(job=>({...job,ready_at:Math.min(job.ready_at,now/1000)}));
      const roverOrder=activeRoverOrder(c);
      if(roverOrder) c.production_order={...roverOrder,ready_at:Math.min(roverOrder.ready_at,now/1000)};
      if(c.tool_order) c.tool_order={...c.tool_order,readyAt:Math.min(c.tool_order.readyAt,now)};
      c.fleet_energy={...(c.fleet_energy??{})};
      for(const {id} of c.designs) if(c.fleet_energy[String(id)]!==undefined)
        c.fleet_energy[String(id)]=Math.min(ROVER_BATTERY_CAPACITY,roverEnergy(c,id)+ROVER_DAILY_RECHARGE);
      // Jobs use the plots ready at the start of dispatch, even if priorities change.
      const eligible={harvest:workPlan(c,'harvest').indices,water:workPlan(c,'water').indices,plant:workPlan(c,'plant').indices};
      let automated=0, fuel=0;
      for(const id of c.fleet_ids) {
        const rover=deployedRover(c,id);
        // An explicit Work block opts this rover into daily dispatch.
        if(!rover?.program.includes('work')) continue;
        for(const work of rover.jobOrder) {
          if(work==='harvest' && reserveHarvest) continue;
          const plan=roverWorkQuote(c,id,work,eligible[work]);
          if(!plan.indices.length) continue;
          const result=applyFarmAction(c,{type:'roverWork',id,work,indices:eligible[work]});
          if(result.changed) {Object.assign(c,result.data);automated+=plan.indices.length;fuel+=plan.fuelCost;}
        }
      }
      message = `Day advanced · ${cost} coins upkeep.`+
        (automated ? ` Rovers worked ${automated} plots · ${fuel} fuel coins.` : '')+
        ((c.blend_jobs?.length || roverOrder || c.tool_order) ? ' Workshop orders are ready to collect.' : '')+
        (c.fleet_ids.length ? ` Rover batteries recharge up to ${ROVER_DAILY_RECHARGE} units each farm day.` : '');
      break;
    }
    case 'yard': {
      const count = Number(c.yard_expansions ?? 0), costs = [110,180];
      if (count >= 2 || level(c) < [3,4][count] || c.coins < costs[count]) return fail('Yard expansion is locked or unaffordable.');
      c.coins -= costs[count]; c.yard_expansions = count+1; message = 'Two building spots unlocked.'; break;
    }
    case 'decorPlace': {
      const decor=c.yard_decor??[], index=action.decorIndex, item=action.item;
      if(!isYardDecor(item) || snapYard(...item.position).some((v,i)=>v!==item.position[i]) ||
        !decorValid(item,c.buildings,Number(c.yard_expansions??0)>0,decor,index??-1))
        return fail('Choose clear ground inside the yard.');
      if(index!==undefined) {
        if(!Number.isInteger(index) || !decor[index] || decor[index].kind!==item.kind) return fail('Decoration not found.');
        decor[index]=structuredClone(item); message='Decoration moved.';
      } else {
        if(level(c)<2 || decor.length>=DECOR_LIMIT) return fail('Reach level 2 or remove a decoration first.');
        const cost=YARD_DECOR[item.kind].cost;
        if(c.coins<cost) return fail('Not enough coins.');
        c.coins-=cost;decor.push(structuredClone(item));message='Decoration placed.';
      }
      c.yard_decor=decor;break;
    }
    case 'decorRemove': {
      const decor=c.yard_decor??[], index=action.decorIndex;
      if(!Number.isInteger(index) || !decor[index]) return fail('Decoration not found.');
      const refund=Math.floor(YARD_DECOR[decor[index].kind].cost/2);
      decor.splice(index,1);c.coins+=refund;c.yard_decor=decor;message=`Decoration removed · +${refund} coins.`;break;
    }
    case 'build': {
      const spec = BUILDINGS[action.kind], slots = 4 + 2 * Number(c.yard_expansions ?? 0);
      const slot = Array.from({length:slots},(_,n)=>n).find(n=>!c.buildings.some(b=>b.slot===n));
      if (!spec || level(c)<spec.level || slot === undefined || !validModules(action.kind,action.modules))
        return fail('Building or parts are unavailable.');
      const cost = spec.cost + action.modules.reduce((n,m)=>n+BUILD_MODULES[action.kind][m].cost,0);
      if (c.coins < cost) return fail('Not enough coins.');
      if (!validBuildPaint(action.paint)) return fail('Choose a finish.');
      const rotation=action.rotation ?? 0;
      const at=action.position ?? nearestYard(c.buildings,slots>4,rotation,-1,[-4.5+(slot%4)*3,slot>=4?-9.25:-6.25],c.yard_decor);
      if (!at || !yardValid(at,rotation,c.buildings,slots>4,-1,c.yard_decor) ||
        snapYard(...at).some((v,n)=>v!==at[n])) return fail('Choose a clear spot inside the yard.');
      c.coins -= cost;
      const project:Building={kind:action.kind,slot,rotation,level:0,paint:action.paint,modules:action.modules,
        name:cleanBuildingName(action.name),position:at};
      scheduleProject(c,project,1,cost);
      c.buildings.push(project);
      message = project.queued?'Building added to construction queue.':'Construction started.'; break;
    }
    case 'nameBuilding': {
      const b=c.buildings.find(x=>x.slot===action.slot);
      if(!b) return fail('Building not found.');
      b.name=cleanBuildingName(action.name); message='Building name saved.'; break;
    }
    case 'move': {
      const b=c.buildings.find(x=>x.slot===action.slot), at=action.position;
      if (!b || !yardValid(at,action.rotation,c.buildings,Number(c.yard_expansions??0)>0,action.slot,c.yard_decor) ||
        snapYard(...at).some((v,n)=>v!==at[n])) return fail('Choose a clear spot inside the yard.');
      b.position=at; b.rotation=action.rotation; message='Building moved.'; break;
    }
    case 'upgrade': {
      const b = c.buildings.find(x=>x.slot===action.slot);
      const quote=b && upgradeQuote(c,b);
      if (!b || !quote || !quote.unlocked) return fail('Upgrade is locked.');
      const cost=quote.cost;
      if (!quote.affordable) return fail('Not enough coins.');
      c.coins -= cost;
      scheduleProject(c,b,b.level+1,cost);
      message = b.queued?'Upgrade added to construction queue.':'Upgrade started.'; break;
    }
    case 'collectBuilding': {
      const b=c.buildings.find(x=>x.slot===action.slot);
      if(!b || !b.awaiting_collection || (b.days_left??0)>0) return fail('No completed construction to collect.');
      delete b.awaiting_collection;
      message=`${b.name || BUILDINGS[b.kind].name} collected.`;break;
    }
    case 'projectRush': {
      const b=c.buildings.find(x=>x.slot===action.slot), quote=b && projectQuote(b);
      if(!b || !quote || !Number.isSafeInteger(action.approved) || quote.rush>action.approved)
        return fail('Project finish price changed. Check the new price.');
      if(b.queued) return fail('This project is waiting for a builder.');
      if(c.coins<quote.rush) return fail('Not enough coins to finish now.');
      c.coins-=quote.rush; b.level=b.pending_level??b.level; b.pending_level=0;
      b.days_left=0; b.project_paid=0; delete b.ready_at; b.awaiting_collection=true;
      startWaitingProjects(c,Date.now()/1000);
      message='Construction finished.'; break;
    }
    case 'projectCancel': {
      const index=c.buildings.findIndex(x=>x.slot===action.slot), b=c.buildings[index], quote=b && projectQuote(b);
      if(!b || !quote) return fail('No project to cancel.');
      c.coins+=quote.refund;
      if(b.level===0) c.buildings.splice(index,1);
      else {b.days_left=0; b.pending_level=0; b.project_paid=0; delete b.ready_at; delete b.queued; delete b.queue_order;}
      startWaitingProjects(c,Date.now()/1000);
      message=`Project canceled. Refunded ${quote.refund} coins.`; break;
    }
    case 'design':
    case 'layout': {
      let assembly: RoverPart[];
      if (action.type === 'design') {
        const {frame,drive,sensor,tool}=action;
        if (![frame,drive,sensor].every(x=>x===0||x===1) || ![0,1,2].includes(tool)) return fail('Choose valid parts.');
        assembly=starterLayout().map(p=>({...p,choice:({frame,drive,sensor,tool})[p.category]}));
      } else assembly=action.parts;
      const issue=layoutIssue(assembly);
      if (!action.name.trim() || issue || !layoutReady(assembly)) return fail(issue || 'Add a frame, wheels on both sides, a sensor and a farm tool.');
      if (roverProfile(assembly,'steady').overloaded) return fail('The frame cannot carry these parts. Choose a stronger frame or lighter wheels.');
      const editId=action.type==='layout'?action.editId:undefined;
      const copyFrom=action.type==='layout'?action.copyFrom:undefined;
      const source=copyFrom===undefined?undefined:c.designs.find(d=>d.id===copyFrom);
      if(copyFrom!==undefined && (!source || editId!==undefined)) return fail('Source design not found.');
      const current=editId!==undefined ? c.designs.find(d=>d.id===editId) :
        copyFrom===undefined ? c.designs.find(d=>d.id===c.active_design_id && d.assembly.length===0) : undefined;
      if (editId!==undefined && (!current || current.verified || c.fleet_ids.includes(editId) || c.fleet_snapshots[String(editId)]))
        return fail('Only unverified drafts can be edited here.');
      if (!current && c.designs.length>=12) return fail('Design library is full.');
      const credit=current ? partCost(current.assembly.filter(isRoverPart)) : 0;
      const cost=partCost(assembly);
      if (c.coins+credit<cost) return fail('Not enough coins for parts.');
      const id=current?.id ?? c.next_design_id++;
      const design: Design = {...current,id,name:action.name.trim().slice(0,32),assembly,controller:current?.controller??source?.controller??'steady',
        program:current?.program??(source?cleanBlocks(source.program):['drive','scan','work','stop']),
        jobOrder:roverJobOrder(assembly,current?.jobOrder??source?.jobOrder),
        paint:current?.paint??source?.paint??'slate',verified:'',verification_method:''};
      if (current) Object.assign(current,design); else c.designs.push(design);
      c.active_design_id=id; c.coins+=credit-cost; lesson(6); message='Rover draft saved. Choose its behavior and run a functional check.'; break;
    }
  }
  c.lesson_step=Math.max(Number(c.lesson_step??8),guideStage(c));
  if(c.region_chosen===false && !canChooseRegion(c)) c.region_chosen=true;
  c.career_milestones=careerProgress(c);
  return { data:c, message, changed:true };
}
