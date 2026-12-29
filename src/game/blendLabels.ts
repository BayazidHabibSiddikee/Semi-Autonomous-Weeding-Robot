export const BLEND_LABELS = {
  forest: {name:'Forest', color:'#40674a'},
  berry: {name:'Berry', color:'#994b64'},
  ocean: {name:'Ocean', color:'#376b83'},
  sun: {name:'Sun', color:'#986222'},
} as const;

export type BlendLabel = keyof typeof BLEND_LABELS;
export function cleanBlendLabel(value:unknown):BlendLabel {
  return typeof value==='string' && Object.hasOwn(BLEND_LABELS,value) ? value as BlendLabel : 'forest';
}
