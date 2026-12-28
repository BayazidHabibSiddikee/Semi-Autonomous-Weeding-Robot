import { describe, expect, it } from 'vitest';
import { createModelObservation, observationSensorFrame, parseModelObservation } from '../src/game/modelObservationReplay';
import { createStarterWeederGraph, evaluateBotLogicGraph } from '../src/game/botLogicGraphEngine';
import { createStarterSnapGridBlocks, solveSnapGridEngineering } from '../src/game/snapGridBuilderEngine';

const predictions=[
  {label:'weed',score:0.91,box:{xmin:50,ymin:10,xmax:90,ymax:50}},
  {label:'weed',score:0.72,box:{xmin:0,ymin:0,xmax:20,ymax:20}},
  {label:'crop',score:0.95,box:{xmin:0,ymin:0,xmax:20,ymax:20}},
];
describe('recorded model observation replay', () => {
  it('maps the best matching box into a bounded camera frame and evaluates the active graph', () => {
    const observation=createModelObservation('example/model','abc',' Weed ',predictions,100,80)!;
    expect(observation.detected).toBe(true);
    expect(observation.confidencePct).toBeCloseTo(91);
    expect(observation.offsetX).toBeCloseTo(0.4);
    const capabilities=solveSnapGridEngineering(createStarterSnapGridBlocks()).capabilities;
    const output=evaluateBotLogicGraph(createStarterWeederGraph(),capabilities,observationSensorFrame(observation));
    expect(output.nodeOutputs.n_opencv.weedDetected).toBe(true);
    expect(output.nodeOutputs.n_opencv.weedOffsetX).toBeCloseTo(0.4);
    const roundTrip=parseModelObservation(JSON.stringify(observation));
    expect(roundTrip).toEqual(observation);
  });
  it('does not invent boxes or accept invalid observations', () => {
    const noMatch=createModelObservation('example/model',null,'unknown',predictions,100,80)!;
    expect(observationSensorFrame(noMatch).weedDetected).toBe(false);
    expect(createModelObservation('bad',null,'weed',predictions,100,80)).toBeNull();
    expect(createModelObservation('example/model',null,'weed',predictions,0,80)).toBeNull();
    const bad=createModelObservation('example/model',null,'weed',[{label:'weed',score:1,box:{xmin:0,ymin:0,xmax:101,ymax:1}}],100,80)!;
    expect(bad.detected).toBe(false);
    expect(parseModelObservation(JSON.stringify({...noMatch,offsetX:2}))).toBeNull();
    expect(parseModelObservation('{')).toBeNull();
  });
});
