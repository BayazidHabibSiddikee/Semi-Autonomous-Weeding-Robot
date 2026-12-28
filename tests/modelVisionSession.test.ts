import { describe, expect, it } from 'vitest';
import { modelFrameSize, parseAttachedVisionModels, parseModelVisionConfig, type ModelVisionConfig } from '../src/game/modelVisionSession';
import { runModelVisionSession } from '../src/game/modelVisionRunner';

const config:ModelVisionConfig={schema:'agrifarma.model-vision.v1',modelId:'example/weed-detector',
  targetLabel:'weed',observedRevision:'abc',evaluated:2,total:3,f1:0.8};
const frame=()=>Promise.resolve({file:{} as File,width:640,height:480});
describe('model vision bench',()=>{
  it('validates saved configuration and bounds camera frames',()=>{
    expect(parseModelVisionConfig(JSON.stringify(config))).toEqual(config);
    expect(parseModelVisionConfig(JSON.stringify({...config,modelId:'../bad/path'}))).toBeNull();
    expect(parseModelVisionConfig(JSON.stringify({...config,evaluated:4}))).toBeNull();
    expect(parseAttachedVisionModels(JSON.stringify({design_1:config,bad:{},'../bad':config}))).toEqual({design_1:config});
    expect(modelFrameSize(1920,1080)).toEqual({width:640,height:360});
    expect(modelFrameSize(0,1)).toBeNull();
  });
  it('runs bounded sequential predictions and produces sensor observations',async()=>{
    const events:string[]=[];
    await runModelVisionSession({config,signal:new AbortController().signal,maxFrames:2,intervalMs:10000,
      capture:async()=>{events.push('capture');return frame();},
      predict:async()=>{events.push('predict');return [{label:'weed',score:0.9,box:{xmin:100,ymin:10,xmax:200,ymax:80}}];},
      wait:async ms=>{expect(ms).toBe(10000);events.push('wait');},
      onObservation:(o,i)=>{events.push('observation'+i);expect(o.detected).toBe(true);expect(o.confidencePct).toBe(90);}
    });
    expect(events).toEqual(['capture','predict','observation1','wait','capture','predict','observation2']);
  });
  it('stops after cancellation even if a request completes later',async()=>{
    const abort=new AbortController();
    let predictions=0,observations=0;
    await expect(runModelVisionSession({config,signal:abort.signal,maxFrames:3,intervalMs:10000,capture:frame,
      predict:async()=>{predictions++;abort.abort();return [];},wait:async()=>{},
      onObservation:()=>{observations++;}
    })).rejects.toThrow(/stopped/);
    expect(predictions).toBe(1);expect(observations).toBe(0);
  });
  it('rejects unbounded or overly frequent requests before capture',async()=>{
    let captures=0;
    const options={config,signal:new AbortController().signal,maxFrames:13,intervalMs:10000,
      capture:async()=>{captures++;return frame();},predict:async()=>[],wait:async()=>{},onObservation:()=>{}};
    await expect(runModelVisionSession(options)).rejects.toThrow(/limits/);
    await expect(runModelVisionSession({...options,maxFrames:1,intervalMs:999})).rejects.toThrow(/limits/);
    expect(captures).toBe(0);
  });
});
