import { describe, expect, it } from 'vitest';
import { isCloudBotDesign } from '../src/game/cloudBotDesignValidation';
import { createStarterSnapGridBlocks } from '../src/game/snapGridBuilderEngine';
import { createStarterWeederGraph } from '../src/game/botLogicGraphEngine';
import { createDefaultCircuitSchematic } from '../src/game/mechacadIntegration';

const fixture = () => ({
  designId:'design_test', name:'Test rover', regionTag:'temperate',
  blocks:createStarterSnapGridBlocks(), graph:createStarterWeederGraph(),
  circuit:createDefaultCircuitSchematic(),
});
describe('cloud design validation', () => {
  it('accepts actual editor data and incomplete designs', () => {
    expect(isCloudBotDesign(fixture())).toBe(true);
    expect(isCloudBotDesign({...fixture(),blocks:[],graph:{nodes:[],wires:[]}})).toBe(true);
  });
  it('rejects malformed nested data and unknown parts', () => {
    expect(isCloudBotDesign({...fixture(),blocks:[null]})).toBe(false);
    expect(isCloudBotDesign({...fixture(),blocks:[{...fixture().blocks[0],partId:'unknown'}]})).toBe(false);
    expect(isCloudBotDesign({...fixture(),graph:{nodes:[{kind:'unknown'}],wires:[]}})).toBe(false);
    expect(isCloudBotDesign({...fixture(),circuit:{wires:[null]}})).toBe(false);
    expect(isCloudBotDesign({...fixture(),regionTag:'__proto__'})).toBe(false);
  });
});
