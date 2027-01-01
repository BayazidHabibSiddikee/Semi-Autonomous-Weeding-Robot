import {afterEach,expect,it,vi} from 'vitest';
import {applyFarmAction,freshFarm,toolQuote,TOOL_HANDLES,TOOL_HEADS} from '../src/game/sharedFarm';

const design={head:'Rake',handle:'Bamboo',name:'Orchard'} as const;
const make={type:'makeTool',design} as const;
const sell={type:'sellTool'} as const;
function workshop(){
  const c=freshFarm();
  c.buildings.push({kind:'workshop',level:1,slot:0,rotation:0,paint:'original'});
  return c;
}
afterEach(()=>vi.useRealTimers());
it('requires a workshop, valid parts, a name and enough cash',()=>{
  expect(applyFarmAction(freshFarm(),make).changed).toBe(false);
  const c=workshop();
  expect(applyFarmAction(c,{...make,design:{...design,name:' '}}).changed).toBe(false);
  expect(applyFarmAction(c,{...make,design:{...design,head:'Unknown' as never}}).changed).toBe(false);
  c.coins=13;
  expect(applyFarmAction(c,make).data).toBe(c);
});
it('locks demand at manufacture and settles one paid order once after reload',()=>{
  vi.useFakeTimers();
  const c=workshop();
  const started=applyFarmAction(c,make).data;
  expect(started.coins).toBe(16);
  expect(applyFarmAction(started,make).changed).toBe(false);
  expect(applyFarmAction(started,sell).changed).toBe(false);
  const saved=JSON.parse(JSON.stringify(started));
  saved.day++;saved.debt=3;
  vi.advanceTimersByTime(12000);
  const sold=applyFarmAction(saved,sell).data;
  expect(sold.coins).toBe(16+27-2-3);
  expect(sold.debt).toBe(0);
  expect(sold.tools_sold).toBe(1);
  expect(applyFarmAction(sold,sell).changed).toBe(false);
});
it('keeps all six tools profitable after tax and rewards upgrades',()=>{
  const c=workshop();
  for(const head of TOOL_HEADS)for(const handle of TOOL_HANDLES){
    const d={...design,head,handle};
    const q=toolQuote(c,d);
    expect(q.net).toBeGreaterThan(q.cost);
    c.buildings[0].level=2;
    expect(toolQuote(c,d).seconds).toBeLessThan(q.seconds);
    c.buildings[0].level=1;
  }
});
