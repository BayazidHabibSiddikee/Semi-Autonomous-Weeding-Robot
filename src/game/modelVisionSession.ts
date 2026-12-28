export const MODEL_VISION_CONFIG_KEY='agrifarma_model_vision_config_v1';
export const MODEL_VISION_DESIGNS_KEY='agrifarma_model_vision_designs_v1';
export type ModelVisionConfig={
  schema:'agrifarma.model-vision.v1';modelId:string;targetLabel:string;observedRevision:string|null;
  evaluated:number;total:number;f1:number|null;
};
export function parseModelVisionConfig(raw:string|null):ModelVisionConfig|null {
  try {
    const c=JSON.parse(raw ?? 'null') as ModelVisionConfig|null;
    if (!c || c.schema!=='agrifarma.model-vision.v1' || typeof c.modelId!=='string' || c.modelId.length>200 ||
      !/^[\w.-]+\/[\w.-]+$/.test(c.modelId) || typeof c.targetLabel!=='string' ||
      !c.targetLabel.trim() || c.targetLabel.length>100 ||
      !(c.observedRevision===null || typeof c.observedRevision==='string' && c.observedRevision.length<=100) ||
      !Number.isSafeInteger(c.evaluated) || !Number.isSafeInteger(c.total) || c.evaluated<1 || c.total<c.evaluated || c.total>10 ||
      !(c.f1===null || Number.isFinite(c.f1) && c.f1>=0 && c.f1<=1)) return null;
    return {schema:c.schema,modelId:c.modelId,targetLabel:c.targetLabel.trim(),observedRevision:c.observedRevision,
      evaluated:c.evaluated,total:c.total,f1:c.f1};
  } catch { return null; }
}
export function modelFrameSize(width:number,height:number) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width<=0 || height<=0) return null;
  const scale=Math.min(1,640/width,480/height);
  return {width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale))};
}
export function parseAttachedVisionModels(raw:string|null):Record<string,ModelVisionConfig> {
  try {
    const data:unknown=JSON.parse(raw ?? '{}');
    if (!data || typeof data!=='object' || Array.isArray(data)) return {};
    return Object.fromEntries(Object.entries(data).slice(0,30).flatMap(([id,value])=>{
      const config=parseModelVisionConfig(JSON.stringify(value));
      return /^[a-zA-Z0-9_-]{1,64}$/.test(id) && config ? [[id,config]] : [];
    }));
  } catch {return {};}
}
