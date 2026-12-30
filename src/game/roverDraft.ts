import { isRoverPart, layoutIssue, type RoverPart } from './roverLayout';

type Draft={version:1;baseline:string;name:string;parts:RoverPart[];forked:boolean};
const key=(id?:number)=>`agrifarma.rover-draft.v1.${id===undefined?'new':id}`;
export const roverBaseline=(parts:RoverPart[])=>JSON.stringify(parts);

/** Drafts are local work in progress. They never change coins or the farm save. */
export function readRoverDraft(id:number|undefined,baseline:string):Draft|null {
  try {
    const raw=localStorage.getItem(key(id));
    if(!raw) return null;
    const d=JSON.parse(raw) as Partial<Draft>;
    if(d.version!==1 || d.baseline!==baseline || typeof d.name!=='string' || d.name.length>32 ||
      typeof d.forked!=='boolean' || !Array.isArray(d.parts) || d.parts.length>45 ||
      !d.parts.every(isRoverPart) || layoutIssue(d.parts)) return null;
    return d as Draft;
  } catch { return null; }
}
export function writeRoverDraft(id:number|undefined,draft:Draft):boolean {
  try { localStorage.setItem(key(id),JSON.stringify(draft));return true; }
  catch { return false; }
}
export function clearRoverDraft(id:number|undefined) {
  try { localStorage.removeItem(key(id)); } catch { /* Storage may be disabled. */ }
}
