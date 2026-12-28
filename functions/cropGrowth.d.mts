export type CropBatch = { id:string; cropId:string; countryId:string; growth:number; daysWatered:number };
export type CropBatches = Record<string,CropBatch>;
export type CropCareCommand = 'plant_crop' | 'water_crop' | 'clear_crop' | 'nursery_rescue';
export const CROP_GROWTH: Readonly<Record<string,{minStage:number;days:number;litres:number}>>;
export function cropRequirements(cropId: string,countryId: string): {minStage:number;days:number;litres:number;dailyLitres:number} | null;
export function isCropReady(batch: CropBatch | undefined): boolean;
export function applyCropCare(profile:{cropBatches?:CropBatches;seedsStock:number;waterReserveL:number},
  input:{command:CropCareCommand;plotId:string;cropId?:string;litres?:number},
  context:{stage:number;countryId:string;validPlot:boolean;actionId:string}): {cropBatches:CropBatches;seedsStock:number;waterReserveL:number};
