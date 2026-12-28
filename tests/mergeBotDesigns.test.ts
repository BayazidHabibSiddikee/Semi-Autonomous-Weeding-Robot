import { describe, expect, it } from 'vitest';
import { mergeBotDesigns } from '../src/game/mergeBotDesigns';
import type { SavedBotDesign } from '../src/services/careerEconomyService';
const design=(id: string,name: string) => ({designId:id,name,regionTag:'temperate',
  blocks:[],graph:{nodes:[],wires:[]},circuit:{},deployedToFarm:true}) as unknown as SavedBotDesign;

describe('design sync merge', () => {
  it('keeps both versions and remaps the local active design on conflict', () => {
    const local=design('same','Local edits'), remote=design('same','Cloud edits');
    const result=mergeBotDesigns([local],[remote],() => 'unique_123456');
    expect(result.remapped.get('same')).toBe('design_local_unique_123456');
    expect(result.designs.map(d => d.name)).toEqual(['Local edits','Cloud edits']);
    expect(result.designs[0].deployedToFarm).toBe(false);
    expect(result.designs[1].designId).toBe('same');
  });
  it('deduplicates identical designs and prioritizes local designs at the limit', () => {
    const local=Array.from({length:24},(_,i) => design('id_'+i,'Design '+i));
    const result=mergeBotDesigns(local,[local[0],design('remote','Remote')],() => 'unused');
    expect(result.designs).toHaveLength(24);
    expect(result.remapped.size).toBe(0);
    expect(result.designs[23].designId).toBe('id_23');
  });
  it('stops when a conflict cannot get a unique ID', () => {
    expect(() => mergeBotDesigns([design('same','A')],[design('same','B')],() => '')).toThrow(/preserve/);
  });
});
