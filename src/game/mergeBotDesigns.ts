import type { SavedBotDesign } from '../services/careerEconomyService';

function content(design: SavedBotDesign): string {
  return JSON.stringify([design.name,design.regionTag,design.blocks,design.graph,design.circuit]);
}
/** Preserve local edits under a new ID when a cloud design uses the same ID. */
export function mergeBotDesigns(local: SavedBotDesign[], cloud: SavedBotDesign[], makeId: () => string) {
  const remoteById = new Map(cloud.map(design => [design.designId,design]));
  const used = new Set([...local,...cloud].map(design => design.designId));
  const remapped = new Map<string,string>();
  const merged: SavedBotDesign[] = [];
  const included = new Set<string>();
  for (const design of local.slice(0,24)) {
    if (included.has(design.designId)) continue;
    const remote=remoteById.get(design.designId);
    if (remote && content(design) !== content(remote)) {
      let id = '';
      for (let attempt=0;attempt<10;attempt++) {
        const candidate='design_local_'+makeId().replace(/[^a-zA-Z0-9_-]/g,'').slice(0,40);
        if (candidate.length > 13 && !used.has(candidate)) { id=candidate; break; }
      }
      if (!id) throw new Error('Could not preserve conflicting robot designs. Cloud sync was stopped.');
      used.add(id); remapped.set(design.designId,id);
      merged.push({...design,designId:id,deployedToFarm:false});
      included.add(id);
    } else {
      merged.push(design); included.add(design.designId);
    }
  }
  for (const design of cloud) {
    if (merged.length >= 24) break;
    if (!included.has(design.designId)) { merged.push(design); included.add(design.designId); }
  }
  return { designs:merged, remapped };
}
