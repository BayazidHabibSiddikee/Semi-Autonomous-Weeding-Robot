import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';

const root=resolve(process.argv[2]??'dist');
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.wasm':'application/wasm','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.webmanifest':'application/manifest+json'};
const server=createServer(async(req,res)=>{try{const pathname=new URL(req.url,'http://localhost').pathname;const file=resolve(root,'.'+(pathname==='/'?'/index.html':decodeURIComponent(pathname)));if(!file.startsWith(root+'/'))throw Error();res.writeHead(200,{'Content-Type':mime[extname(file)]??'application/octet-stream'}).end(await readFile(file));}catch{res.writeHead(404).end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://127.0.0.1:'+server.address().port, profile=await mkdtemp(join(tmpdir(),'agrifarma-fresh-'));
const browser=spawn(process.env.CHROMIUM_PATH??'chromium',['--headless','--no-sandbox','--disable-dev-shm-usage','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe'],detached:process.platform!=='win32'});
let browserError='';
browser.stderr.on('data',data=>{browserError=(browserError+data.toString()).slice(-4000);});
browser.on('error',error=>{browserError=error.message;});
const delay=ms=>new Promise(r=>setTimeout(r,ms));
let socket, captureFailure;
try {
  let port;for(let i=0;i<450;i++){try{port=(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0];if(port)break;}catch{/* Wait for Chromium. */}
    if(browser.exitCode!==null||!browser.pid)break;await delay(100);}
  if(!port)throw Error('Chromium did not start: '+browserError);
  const target=await(await fetch(`http://127.0.0.1:${port}/json/new?${encodeURIComponent(url)}`,{method:'PUT'})).json();
  socket=new WebSocket(target.webSocketDebuggerUrl);await new Promise((r,j)=>{socket.onopen=r;socket.onerror=j;});
  let id=0;const pending=new Map();socket.onmessage=e=>{const m=JSON.parse(e.data),p=pending.get(m.id);if(p){pending.delete(m.id);m.error?p.reject(m.error):p.resolve(m.result);}};
  const send=(method,params={})=>new Promise((resolve,reject)=>{const n=++id;pending.set(n,{resolve,reject});socket.send(JSON.stringify({id:n,method,params}));});
  const ev=async expression=>{
    const result=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
    if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description??result.exceptionDetails.text);
    return result.result.value;
  };
  captureFailure=async()=>{
    const dir=resolve('artifacts/farm-review');await mkdir(dir,{recursive:true});
    const shot=await send('Page.captureScreenshot',{format:'png',fromSurface:true});
    await writeFile(join(dir,'journey-failure.png'),Buffer.from(shot.data,'base64'));
    console.error('Journey UI:',JSON.stringify(await ev("({dialog:document.querySelector('dialog[open]')?.innerText?.slice(0,1200)??null,buttons:[...document.querySelectorAll('button')].filter(b=>b.getClientRects().length&&!b.disabled).map(b=>b.innerText.trim()).filter(Boolean).slice(-30)})")));
  };

  await send('Page.enable');await send('Runtime.enable');
  // This journey exercises the lightweight farm. The immersive Godot entry and
  // its hint bridge are covered by test-farm-3d-rewards.mjs.
  await send('Page.addScriptToEvaluateOnNewDocument',{source:"localStorage.setItem('agrifarma-farm-experience','light')"});
  await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await send('Page.navigate',{url});
  for(let i=0;i<120;i++){if(await ev("!!document.querySelector(\"nav[aria-label='Farm actions']\")"))break;await delay(100);}
  const getCareer=()=>ev("(()=>{const p=JSON.parse(localStorage.getItem('agrifarma-career-pending-v1')||'null');return p?.data??null})()");
  async function tapPrefix(prefix,insideMarket=false) {
    const isDock=['Farm','Build','Create','Market','Goals'].includes(prefix) && !insideMarket;
    const scopeExpression=insideMarket?"document.querySelector('dialog[open]')":isDock?`document.querySelector('nav[aria-label="Farm actions"]')`:"document";
    const targetRect=await ev(`(()=>{const scope=${scopeExpression};if(!scope)return null;const b=[...scope.querySelectorAll('button')].find(x=>!x.disabled&&x.getClientRects().length&&!x.closest('details:not([open])')&&(${isDock}?x.innerText.trim().split(/\\s+/).at(-1)===${JSON.stringify(prefix)}:x.innerText.trim().replace(/\\s+/g,' ').startsWith(${JSON.stringify(prefix)})));if(!b)return null;b.scrollIntoView({block:'center'});const r=b.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2,text:b.innerText.trim().replace(/\\s+/g,' ')}})()`);
    if(!targetRect)return false;
    await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:targetRect.x,y:targetRect.y,id:1}]});
    await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await delay(140);return targetRect.text;
  }
  const actionLog=[];
  for(let turn=0;turn<100;turn++) {
    const c=await getCareer();
    if(c && Number(c.rank_floor)>=3)break;
    const rank=Number(c?.rank_floor??1),sales=Number(c?.sales??0),crates=Number(c?.crates??0);
    let action;
    if(sales >= (rank===1?3:rank===2?7:Infinity)) action=await tapPrefix('Level up');
    else if(crates>0) {
      action=await tapPrefix('Sell crops')||await tapPrefix('Sell ');
      if(!action) {
        const open=await ev("!!document.querySelector('dialog[open]')");
        if(!open) await tapPrefix('Market');
        action=await tapPrefix('Sell selected',true);
        if(!action) action=await tapPrefix('Select all',true) && await tapPrefix('Sell selected',true);
      }
    } else {
      const plots=c?.plots??[];
      if(plots.includes('ripe')) action=await tapPrefix('Harvest');
      else if(plots.includes('planted')) action=await tapPrefix('Water crop')||await tapPrefix('Water plot')||await tapPrefix('Water ');
      else if(plots.includes('watered')) action=await tapPrefix('Advance day');
      else action=await tapPrefix('Expand ·')||await tapPrefix('Plant ');
    }
    if(!action) {
      const buttons=await ev("[...document.querySelectorAll('button')].filter(b=>!b.disabled).map(b=>b.innerText.trim().replace(/\\s+/g,' ')).slice(-24)");
      throw new Error(`Level ${rank} action blocked at sales ${sales}, crates ${crates}, plots ${JSON.stringify(c?.plots)}. Buttons: ${JSON.stringify(buttons)}`);
    }
    actionLog.push(action);
    await delay(180);
    if(await ev("!!document.querySelector('dialog[open]')")) await tapPrefix('Close',true);
  }
  const final=await getCareer();
  if(!final || final.rank_floor<3)throw Error(`Fresh farm stopped before level 3: ${JSON.stringify(final&&{rank_floor:final.rank_floor,sales:final.sales,coins:final.coins})}`);
  const openPlots=(final.plots??[]).filter(plot=>plot!=='locked').length;
  if(!actionLog.some(action=>action.startsWith('Expand')))throw Error('Fresh farm did not expand its field.');
  const build=await tapPrefix('Build');
  async function tapSummary(text) {
    const point=await ev(`(()=>{const s=[...document.querySelectorAll('summary')].find(x=>x.innerText.trim().startsWith(${JSON.stringify(text)}));if(!s)return null;s.scrollIntoView({block:'center'});const r=s.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);
    if(!point)return false;
    await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...point,id:1}]});
    await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await delay(200);return true;
  }
  const customize=await tapSummary('Customize');
  const preview=await tapPrefix('Name, move or customize');
  if(!build||!customize||!preview)throw Error('The level 3 workshop placement preview was not available.');
  await tapPrefix('Options');
  const previewPosition=()=>ev(`(()=>{const g=document.querySelector('[data-placement-preview]');return g?.getAttribute('data-position')??null})()`);
  const beforeSpot=await previewPosition();
  if(!await tapPrefix('Next spot'))throw Error('Alternate construction spot was unavailable.');
  const nextSpot=await previewPosition();
  if(!beforeSpot||beforeSpot===nextSpot)throw Error('Next spot did not change the preview.');
  const dragPoints=await ev(`(()=>{const map=document.querySelector('svg[aria-label="Farm map"]');
    map.scrollIntoView({block:'center'});const g=map.querySelector('[data-placement-preview] > g');
    const m=map.getScreenCTM(), t=g.transform.baseVal.consolidate().matrix;
    const [x,z]=${JSON.stringify(beforeSpot)}.split(',').map(Number);
    const rawX=240+(x+4.5)*32-(z+6.25)*8, rawY=117+(z+6.25)*11;
    const compact=map.dataset.compact==='true';
    const target=new DOMPoint(compact?160+(rawX-200)*.73:rawX,compact?rawY+5:rawY).matrixTransform(m);
    const start=new DOMPoint(t.e,t.f).matrixTransform(m);
    return {start:{x:start.x,y:start.y},end:{x:target.x,y:target.y}};
  })()`);
  await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...dragPoints.start,id:1}]});
  for(let i=1;i<=12;i++)await send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{
    x:dragPoints.start.x+(dragPoints.end.x-dragPoints.start.x)*i/12,
    y:dragPoints.start.y+(dragPoints.end.y-dragPoints.start.y)*i/12,id:1}]});
  await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await delay(200);
  const draggedSpot=await previewPosition();
  if(!draggedSpot||draggedSpot===nextSpot)throw Error('Touch drag did not move the workshop preview.');
  const placed=await ev(`(()=>{const b=document.querySelector('[data-placement-confirm]');if(!b||b.disabled)return null;
    b.scrollIntoView({block:'center'});const r=b.getBoundingClientRect();const x=r.x+r.width/2,y=r.y+r.height/2;
    return b.contains(document.elementFromPoint(x,y))?{x,y}:null})()`);
  if(!placed)throw Error('Workshop placement could not be confirmed.');
  await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...placed,id:1}]});
  await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await delay(180);
  let career=await getCareer();
  if(!(career.buildings??[]).some(b=>b.kind==='workshop'&&b.level===0))throw Error('Workshop construction did not start.');
  const scaffold=()=>ev("Number(document.querySelector('[data-construction-seconds]')?.dataset.constructionSeconds)");
  const initialSeconds=await scaffold();
  await delay(1500);
  const afterSeconds=await scaffold();
  if(!(initialSeconds>afterSeconds && afterSeconds>0))throw Error(`Construction clock stalled: ${initialSeconds}, ${afterSeconds}`);
  await saveShot('workshop-construction.png');
  for(let i=0;i<760;i++) {await delay(100);career=await getCareer();if((career.buildings??[]).some(b=>b.kind==='workshop'&&b.level>0))break;}
  if(!(career.buildings??[]).some(b=>b.kind==='workshop'&&b.level>0&&b.awaiting_collection))throw Error('Workshop did not complete in 76 seconds.');
  await reloadFarm();
  const readyControl=await ev(`(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.innerText.trim()==='Collect & make products');
    if(!b)return null;const r=b.getBoundingClientRect(),top=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
    return {visible:r.width>0 && r.height>0 && r.top>=0 && r.bottom<=innerHeight && (top===b || b.contains(top))};})()`);
  if(!readyControl?.visible)throw Error('Completed building collection was not visible on the farm.');
  await mkdir(resolve('artifacts/farm-review'),{recursive:true});
  const readyShot=await send('Page.captureScreenshot',{format:'png',fromSurface:true,captureBeyondViewport:false});
  await writeFile(resolve('artifacts/farm-review/building-ready.png'),Buffer.from(readyShot.data,'base64'));
  if(!await tapPrefix('Collect & make products'))throw Error('Completed workshop could not be collected after reload.');
  career=await getCareer();
  if(career.buildings.some(b=>b.kind==='workshop'&&b.awaiting_collection))throw Error('Workshop collection did not persist.');
  await tapPrefix('Close',true);await tapPrefix('Farm');await delay(250);
  for(let turn=0;turn<20&&Number(career.crates??0)<2;turn++) {
    const plots=career.plots??[];
    const action=plots.includes('ripe')?await tapPrefix('Harvest'):
      plots.includes('planted')?await tapPrefix('Water '):
      plots.includes('watered')?await tapPrefix('Advance day'):await tapPrefix('Plant ');
    if(!action)throw Error(`Could not gather ingredients: ${JSON.stringify({crates:career.crates,plots})}`);
    actionLog.push(action);await delay(200);career=await getCareer();
  }
  if(Number(career.crates??0)<2)throw Error('The workshop could not gather two product ingredients: '+JSON.stringify({
    crates:career.crates,plots:career.plots,growth:career.growth_left,coins:career.coins,day:career.day,
    recentActions:actionLog.slice(-25),buttons:await ev("[...document.querySelectorAll('button')].filter(b=>!b.disabled).map(b=>b.innerText.trim().replace(/\\s+/g,' ')).slice(-25)") }));
  const designProduct=await tapPrefix('Design product');
  if(!designProduct)throw Error('Farm did not offer its first product design action.');
  const productInput=await ev("(()=>{const i=[...document.querySelectorAll('input')].find(x=>x.closest('label')?.innerText.includes('Product name'));if(!i)return false;i.focus();i.select();return true})()");
  if(!productInput)throw Error('Product name field was missing from the starter design editor.');
  await send('Input.insertText',{text:'Sunrise Blend'});
  if(await ev("[...document.querySelectorAll('input')].find(x=>x.closest('label')?.innerText.includes('Product name'))?.value")!=='Sunrise Blend')
    throw Error('Product name could not be edited in the quick-start editor.');
  const production=await tapPrefix('Start production',true);
  if(!production)throw Error(`First product could not be queued: ${JSON.stringify(await ev("[...document.querySelectorAll('button')].filter(b=>!b.disabled).map(b=>b.innerText.trim().replace(/\\s+/g,' ')).slice(0,25)"))}`);
  for(let i=0;i<1000;i++) {await delay(100);career=await getCareer();if((career.blend_jobs??[]).some(j=>j.ready_at<=Date.now()/1000))break;}
  if(!(career.blend_jobs??[]).some(j=>j.ready_at<=Date.now()/1000))throw Error(`First product production did not complete: ${JSON.stringify({jobs:career.blend_jobs,now:Date.now()/1000})}`);
  const soldProduct=await tapPrefix('Collect and sell');
  career=await getCareer();
  if(!soldProduct||Number(career.product_batches_sold??0)<1||career.blend_name!=='Sunrise Blend')
    throw Error(`Custom product sale or name did not persist: ${JSON.stringify({soldProduct,blend_name:career.blend_name,product_batches_sold:career.product_batches_sold})}`);
  await tapPrefix('Close',true);await tapPrefix('Create');
  const rover=await tapPrefix('Design a rover');
  const roverJob=await tapPrefix('Water crops');
  const roverBuild=await tapPrefix('Build & program');
  if(!rover||!roverJob||!roverBuild)throw Error(`The editable starter rover was not buildable: ${JSON.stringify({rover,roverJob,roverBuild,coins:career.coins,buttons:await ev("[...document.querySelectorAll('button')].filter(b=>!b.disabled).map(b=>b.innerText.trim().replace(/\\s+/g,' ')).slice(-25)")})}`);
  const check=await tapPrefix('Check & deploy',true);
  if(!check)throw Error('The starter rover functional check could not be run.');
  let roverCareer=await getCareer();
  for(let i=0;i<100;i++) {await delay(100);roverCareer=await getCareer();if((roverCareer.designs??[]).some(d=>d.verification_method==='bench'))break;}
  if(!(roverCareer.designs??[]).some(d=>d.verification_method==='bench'))
    throw Error(`Rover functional check did not pass: ${await ev("document.querySelector('dialog[open]')?.innerText")}`);
  if(!(roverCareer.fleet_ids??[]).length)await tapPrefix('Deploy to farm',true);
  career=await getCareer();
  if(!(career.fleet_ids??[]).length)throw Error(`Rover was not deployed: ${JSON.stringify({design:career.designs?.[0],buttons:await ev("[...document.querySelectorAll('button')].filter(b=>!b.disabled).map(b=>b.innerText.trim().replace(/\\s+/g,' ')).slice(-20)")})}`);
  if(await ev("!!document.querySelector('dialog[open]')")) await tapPrefix('Close',true);
  await tapPrefix('Farm');
  career=await getCareer();
  if(career.crates>0) {
    const sold=await tapPrefix('Sell ');
    if(!sold)throw Error('Raw crop sale was unavailable before rover work.');
    career=await getCareer();
  }
  const planted=await tapPrefix('Plant ');
  if(!planted)throw Error('Could not plant a field for the deployed rover to tend: '+JSON.stringify({
    plots:career.plots,coins:career.coins,dialog:await ev("document.querySelector('dialog[open]')?.innerText??null"),
    buttons:await ev("[...document.querySelectorAll('button')].filter(b=>!b.disabled&&b.getClientRects().length).map(b=>b.innerText.trim()).slice(-25)")}));

  career=await getCareer();
  const fuelBefore=career.coins, roverId=career.fleet_ids[0];
  const energyBefore=career.fleet_energy?.[String(roverId)]??100;
  const roverTask=await tapPrefix('Send a rover');
  career=await getCareer();
  const energyAfter=career.fleet_energy?.[String(roverId)]??100;
  if(!roverTask||!career.plots.includes('watered')||career.coins>=fuelBefore||energyAfter>=energyBefore)
    throw Error(`Deployed rover did not water the field and consume fuel and battery energy: ${JSON.stringify({roverTask,plots:career.plots,coins:career.coins,fuelBefore,energyBefore,energyAfter})}`);
  const roverFuelConsumed=fuelBefore-career.coins;
  const roverEnergyConsumed=energyBefore-energyAfter;
  const routePosition=()=>ev(`(()=>{const g=document.querySelector('[data-rover-route="water"] .farm-rover-trip');if(!g)return null;
    const m=g.getScreenCTM();return [m.e,m.f]})()`);
  const routeStart=await routePosition();
  await delay(360);
  const routeEnd=await routePosition();
  if(!routeStart || !routeEnd || Math.hypot(routeStart[0]-routeEnd[0],routeStart[1]-routeEnd[1])<5)
    throw Error('Deployed rover did not move on the rendered map');
  await saveShot('rover-route.png');
  await reloadFarm();
  const restoredJob=await getCareer();
  if(restoredJob.coins!==career.coins || restoredJob.fleet_energy[String(roverId)]!==energyAfter ||
    JSON.stringify(restoredJob.plots)!==JSON.stringify(career.plots) || await routePosition())
    throw Error('Reload during rover animation changed a completed job.');
  const evidenceDir=resolve('artifacts/farm-review');
  async function saveShot(name) {
    const dir=resolve('artifacts/farm-review');await mkdir(dir,{recursive:true});
    const shot=await send('Page.captureScreenshot',{format:'png',fromSurface:true,captureBeyondViewport:false});
    await writeFile(join(dir,name),Buffer.from(shot.data,'base64'));
  }
  async function fieldVisibility() {
    const layout=await ev(`(()=>{
      const map=document.querySelector('svg[aria-label="Farm map"]'),action=document.querySelector('[data-farm-panel="action"]');
      const m=map.getBoundingClientRect(),a=action.getBoundingClientRect(),dock=document.querySelector('nav[aria-label="Farm actions"]').getBoundingClientRect();
      const plots=[...map.querySelectorAll('.farm-plot-target > g[role="button"]')].filter(b=>!b.ariaLabel.includes('Unlock'));
      const accessible=plots.filter(b=>[[0,0],[-22,0],[22,0],[0,12]].every(([x,y])=>{
        const p=new DOMPoint(x,y).matrixTransform(b.getScreenCTM());
        return b.contains(document.elementFromPoint(p.x,p.y))})).length;
      return {width:innerWidth,height:innerHeight,fieldHeight:Math.round(m.height),accessible,total:plots.length,
        overlap:m.bottom>a.top+1 && m.right>a.left+1, dockVisible:dock.bottom<=innerHeight+1};
    })()`);
    if(!layout.total || layout.accessible!==layout.total || layout.overlap || !layout.dockVisible)
      throw Error('Field controls obscure a plot '+JSON.stringify(layout));
    return layout;
  }
  const fieldLayouts=[await fieldVisibility()];
  const portraitMetrics=await ev("(()=>new Promise(resolve=>{const p=performance,frames=[];let last;function sample(now){if(last!==undefined)frames.push(now-last);last=now;if(frames.length<60){requestAnimationFrame(sample);return;}const sorted=[...frames].sort((a,b)=>a-b),mean=frames.reduce((a,b)=>a+b,0)/frames.length;resolve({viewport:{width:innerWidth,height:innerHeight},resources:p.getEntriesByType('resource').reduce((a,e)=>a+(e.encodedBodySize||0),0),resourceCount:p.getEntriesByType('resource').length,jsHeapUsed:p.memory?.usedJSHeapSize??null,jsHeapTotal:p.memory?.totalJSHeapSize??null,frameSamples:frames.length,averageFps:Math.round(1000/mean),p95FrameMs:Number(sorted[Math.ceil(sorted.length*.95)-1].toFixed(1)),horizontalOverflow:document.documentElement.scrollWidth>innerWidth});}requestAnimationFrame(sample);}))()");
  await saveShot('fresh-journey-mobile-portrait.png');
  await send('Emulation.setDeviceMetricsOverride',{width:844,height:390,deviceScaleFactor:1,mobile:true});await delay(250);
  const landscapeMetrics=await ev("(()=>({viewport:{width:innerWidth,height:innerHeight},horizontalOverflow:document.documentElement.scrollWidth>innerWidth}))()");
  await saveShot('fresh-journey-mobile-landscape.png');
  fieldLayouts.push(await fieldVisibility());
  for(const [width,height] of [[320,568],[667,375]]) {
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});await delay(250);
    fieldLayouts.push(await fieldVisibility());
    await saveShot(`compact-${width}x${height}.png`);
  }
  await send('Emulation.setDeviceMetricsOverride',{width:844,height:390,deviceScaleFactor:1,mobile:true});await delay(250);
  const evidence={result:'passed',fieldLayouts,route:{routeStart,routeEnd,reloadDuringMotion:true},
    constructionDrag:{beforeSpot,nextSpot,draggedSpot,initialSeconds,afterSeconds},level:career.rank_floor,sales:career.sales,coins:career.coins,openPlots,
    workshopLevel:career.buildings.find(b=>b.kind==='workshop')?.level,productsSold:career.product_batches_sold,
    customProductName:career.blend_name,deployedRovers:career.fleet_ids.length,roverWateredPlots:career.plots.filter(p=>p==='watered').length,
    roverFuelConsumed,roverEnergyConsumed,roverEnergyRemaining:energyAfter,actions:actionLog.length,
    browserMetrics:{portrait:portraitMetrics,landscape:landscapeMetrics}};

  const reloaded=await reloadFarm();
  if(reloaded.rank_floor!==career.rank_floor||reloaded.sales!==career.sales||reloaded.coins!==career.coins||
    reloaded.product_batches_sold!==career.product_batches_sold||reloaded.blend_name!=='Sunrise Blend'||
    reloaded.fleet_ids.length!==career.fleet_ids.length||reloaded.fleet_energy?.[String(roverId)]!==energyAfter)
    throw Error(`Farm save changed after reload: ${JSON.stringify({before:evidence,after:{level:reloaded.rank_floor,sales:reloaded.sales,
      coins:reloaded.coins,productsSold:reloaded.product_batches_sold,blend_name:reloaded.blend_name,rovers:reloaded.fleet_ids.length}})}`);
  if(portraitMetrics.horizontalOverflow || landscapeMetrics.horizontalOverflow) throw Error('Farm overflow');
  async function reloadFarm() {
    const previous=await ev('performance.timeOrigin');
    await send('Page.reload');
    for(let i=0;i<120;i++){
      await delay(100);
      if(await ev(`performance.timeOrigin!==${previous} && !!document.querySelector("nav[aria-label='Farm actions']")`))return getCareer();
    }
    throw Error('Farm failed to reload');
  }
  for(const label of ['Create','Design a tool','Fork','Ash']){
    if(!await tapPrefix(label,label!=='Create'))throw Error('Missing tool control '+label);
  }
  await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await delay(350);
  await ev("document.querySelector('dialog[open] input')?.scrollIntoView({block:'center'})");
  await saveShot('tool-design.png');
  if(!await tapPrefix('Make tool',true))throw Error('Tool production blocked');
  const started=await getCareer();
  const order=started.tool_order;
  if(order?.design.head!=='Fork'||order.design.handle!=='Ash'||started.coins!==career.coins-24)
    throw Error('Tool accounting failed '+JSON.stringify(order));
  const restored=await reloadFarm();
  if(JSON.stringify(restored.tool_order)!==JSON.stringify(order)||restored.coins!==started.coins)throw Error('Lost workshop order');
  await delay(Math.max(0,order.readyAt-Date.now())+350);
  const market=await ev("document.querySelectorAll('nav[aria-label=\"Farm actions\"] button')[3].innerText.trim().split(/\\s+/).join(' ')");
  if(!await tapPrefix(market))throw Error('Market missing');
  await saveShot('tool-market.png');
  const sale=await tapPrefix('Sell tool',true);
  const payout=Number(sale && sale.match(/[+](\d+)/)?.[1]);
  const sold=await reloadFarm();
  if(!payout||sold.tool_order||sold.tools_sold!==1||sold.coins!==started.coins+payout||sold.tool_design?.name!==order.design.name)
    throw Error('Tool sale failed '+JSON.stringify({sale,coins:sold.coins}));
  evidence.tool={...order.design,cost:24,payout,coinsAfterSale:sold.coins,orderAndSaleReloaded:true};
  // Continue the same farm into a second production stage through the UI.
  async function tapAria(label,selector='[aria-label]') {
    const point=await ev(`(()=>{const e=[...document.querySelectorAll(${JSON.stringify(selector)})].find(x=>x.getAttribute('aria-label')?.startsWith(${JSON.stringify(label)}) && !x.disabled);
      if(!e)return null;e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
    if(!point) throw Error('Missing control: '+label);
    await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...point,id:1}]});
    await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await delay(200);
  }
  async function requireTap(label,dialog=false) {
    if(!await tapPrefix(label,dialog)) throw Error('Missing career control: '+label);
  }
  async function advance() {
    await tapAria('Menu','header [aria-label]');await requireTap('Farm office',true);
    await requireTap('Advance day',true);await requireTap('Close',true);
  }
  await requireTap('Farm');
  await tapAria('Produce workshop','svg g[role="button"][aria-label]');
  await requireTap('Preview upgrade');await requireTap('Start upgrade');
  await advance();await advance();
  let chain=await getCareer();
  if(chain.buildings.find(b=>b.kind==='workshop')?.level!==2) throw Error('Workshop upgrade did not finish.');
  await requireTap('Collect & make products');
  await delay(400);
  chain=await getCareer();
  if(chain.buildings.find(b=>b.kind==='workshop')?.awaiting_collection) throw Error('Upgrade collection did not save.');
  if(await ev("!!document.querySelector('dialog[open]')")) await requireTap('Close',true);
  await requireTap('Farm');
  for(let n=0;n<8;n++) {
    chain=await getCareer();if(chain.crop_stock?.['0']>0)break;
    if(chain.plots.includes('ripe')) await requireTap('Harvest');else await advance();
  }
  if(!chain.crop_stock?.['0']) throw Error('No tomato stock for the refining chain.');
  await requireTap('Seeds');
  if(await ev("!![...document.querySelectorAll('dialog[open] button')].find(b=>b.innerText.trim()==='Whole farm')")) await requireTap('Whole farm',true);
  await requireTap('Beans',true);
  for(let n=0;n<16;n++) {
    chain=await getCareer();if(chain.crop_stock?.['1']>0)break;
    const work=chain.plots.includes('ripe')?'Harvest':chain.plots.includes('planted')?'Water':
      chain.plots.includes('watered')?null:'Plant';
    if(!work) {await advance();continue;}
    const state={Plant:'empty',Water:'planted',Harvest:'ripe'}[work];
    const count=chain.plots.filter(p=>p===state).length;
    const canSelect= ['empty','planted','ripe'].some(s=>chain.plots.filter(p=>p===s).length>=2);
    if(canSelect) {
      await requireTap('Farm options');await requireTap('Choose plots',true);
      await requireTap(work);await requireTap('Select all');
      await requireTap(work+' '+count+' plots');
    } else {
      const index=chain.plots.indexOf(state), label='Plot '+(index+1)+': '+state;
      await tapAria(label,'svg g[role="button"][aria-label]');
      if(work==='Plant') await tapAria(label,'svg g[role="button"][aria-label]');
      else if((await getCareer()).plots[index]===state) {
        await requireTap('Work manually');await requireTap(work+' ');
      }
    }
  }
  if(!chain.crop_stock?.['1']) throw Error('No bean stock for the refining chain.');
  await requireTap('Create');await requireTap('Make products',true);
  await requireTap('Processing and batch options',true);await requireTap('Fresh blend',true);
  for(const crop of ['Tomato','Beans','Rice']) for(let n=0;n<3;n++) {
    const enabled=await ev(`!![...document.querySelectorAll('dialog[open] [aria-label]')].find(b=>b.getAttribute('aria-label')===${JSON.stringify('Remove '+crop)} && !b.disabled)`);
    if(!enabled)break;await tapAria('Remove '+crop,'dialog[open] [aria-label]');
  }
  await tapAria('Add Tomato','dialog[open] [aria-label]');await tapAria('Add Beans','dialog[open] [aria-label]');
  await requireTap('Start production',true);await requireTap('Close',true);await advance();
  await requireTap('Market');await requireTap('Products',true);await requireTap('Collect to storage',true);
  chain=await getCareer();const freshLot=chain.blend_lots?.find(l=>!l.refined && l.process==='fresh');
  if(!freshLot) throw Error('Fresh batch was not stored.');
  await ev("[...document.querySelectorAll('dialog[open] button')].find(b=>b.innerText.startsWith('Refine batch'))?.scrollIntoView({block:'center'})");
  await saveShot('refining-market.png');
  await requireTap('Refine batch',true);
  const queuedRefine=await getCareer();
  if(!queuedRefine.blend_jobs?.some(j=>j.lot.refined)) throw Error('Refinement was not queued.');
  await requireTap('Close',true);await advance();
  await requireTap('Market');await requireTap('Products',true);await requireTap('Collect to storage',true);
  const refined=await getCareer();const refinedLot=refined.blend_lots?.find(l=>l.refined);
  if(!refinedLot) throw Error('Refined batch was not collected.');
  await requireTap('Sell ·',true);
  const chainSaved=await reloadFarm();
  if(chainSaved.blend_lots?.some(l=>l.refined) || !chainSaved.career_milestones?.events?.refinedSale)
    throw Error('Refined sale did not persist.');
  evidence.refining={workshopLevel:2,originalGross:freshLot.gross,refinedGross:refinedLot.gross,
    processingFee:refinedLot.fee-freshLot.fee,salePersisted:true};
  // Exercise the engineering controls through the rendered farm, then reload.
  await tapAria('Menu','header [aria-label]');await requireTap('Engineering lab',true);
  async function setLabValue(value) {
    const ok=await ev(`(()=>{const e=document.querySelector('dialog[open] input[type=range],dialog[open] select[aria-label="Control sequence"]');
      if(!e)return false;const proto=e.tagName==='SELECT'?HTMLSelectElement.prototype:HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto,'value').set.call(e,${JSON.stringify(value)});
      e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
    if(!ok) throw Error('Engineering control missing');
    await delay(150);
  }
  for(const value of [24,1,75,2]) {
    await setLabValue(value);await requireTap('Run test',true);
    const saved=await getCareer();
    if(!saved.engineering_lab?.includes(value)) throw Error('Engineering certificate did not save: '+value);
  }
  const certified=await reloadFarm();
  if(JSON.stringify(certified.engineering_lab)!==JSON.stringify([24,1,75,2])) throw Error('Engineering reload failed');
  // Continue with the exact career earned above. No storage writes or synthetic ranks.
  const milestones=[],lateActions=[];
  async function touchControl(selector) {
    const target=await ev("(()=>{const b=document.querySelector("+JSON.stringify(selector)+");if(!b||b.disabled)return null;"+
      "b.scrollIntoView({block:'center',inline:'nearest'});const r=b.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;"+
      "return b.contains(document.elementFromPoint(x,y))?{x,y,text:b.innerText.trim()}:null})()");
    if(!target)throw Error('Control is hidden, covered or disabled: '+selector);
    await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:target.x,y:target.y,id:1}]});
    await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await delay(190);return target.text;
  }
  async function earnUntil(stop,reason) {
    for(let i=0;i<90;i++) {
      const c=await getCareer();
      if(stop(c))return c;
      const text=await touchControl('[data-farm-panel="action"] button[data-gamepad-initial-focus]');
      lateActions.push(text);
      const after=await getCareer();
      if(after.coins<0 || after.crates!==Object.values(after.crop_stock).reduce((a,x)=>a+x,0))
        throw Error('Invalid farm accounts after '+text);
      if(after.rank_floor>c.rank_floor) {
        if(after.rank_floor!==c.rank_floor+1)throw Error('Rank skipped');
        milestones.push({rank:after.rank_floor,sales:after.sales,day:after.day,coins:after.coins});
        console.log('Earned level',milestones.at(-1));
        if(after.rank_floor<=6 && !await tapPrefix('Open plot'))throw Error('No affordable level expansion at level '+after.rank_floor);
        if(after.rank_floor===7)await tapAria('Dismiss','section[aria-label="Level rewards"] button');
      }
      if(JSON.stringify(after)===JSON.stringify(c))throw Error('No progress on '+text+' toward '+reason);
    }
    throw Error('Career stalled at '+reason+' after '+JSON.stringify(lateActions.slice(-12)));
  }
  const openLab=async()=>{await requireTap('Goals');await requireTap('Engineering lab',true);};
  const backToFarm=async()=>{
    if(await ev("!!document.querySelector('dialog[open]')")) await requireTap('Close',true);
    await requireTap('Farm');
  };
  for(let n=0;n<9;n++) if(!await tapPrefix('Claim +'))break;
  await earnUntil(c=>c.rank_floor===4,'ML validation');
  await openLab();
  await setLabValue(80);await requireTap('Run held-out test',true);
  if((await getCareer()).engineering_lab.length!==4)throw Error('Held-out failure rewarded');
  await setLabValue(78);await requireTap('Run held-out test',true);
  await backToFarm();
  await earnUntil(c=>c.rank_floor===5,'Sensor fusion');
  await openLab();
  await setLabValue(35);await requireTap('Run held-out test',true);
  await setLabValue(2);await requireTap('Run test',true);
  const advanced=await getCareer();
  if(JSON.stringify(advanced.engineering_lab)!==JSON.stringify([24,1,75,2,78,35,2]))
    throw Error('Advanced engineering certificates did not save');
  await backToFarm();
  await earnUntil(c=>c.rank_floor===6,'Fleet planning');
  await openLab();
  if(!await ev("document.querySelector('dialog[open]')?.innerText.includes('Deploy two rovers')"))
    throw Error('Fleet deployment requirement missing');
  await backToFarm();
  const preBuild=await getCareer();
  await requireTap('Create');await requireTap('Design a rover',true);
  await requireTap('Harvest crops',true);await requireTap('Customize rover',true);
  await requireTap('Sensor',true);await requireTap('Lidar',true);
  const named=await ev("(()=>{const i=[...document.querySelectorAll('dialog[open] input')].find(x=>x.closest('label')?.innerText.includes('Rover name'));if(!i)return false;i.focus();i.select();return true})()");
  if(!named)throw Error('Custom rover name missing');
  await send('Input.insertText',{text:'Orchard Scout'});await delay(150);
  const buildButton=await tapPrefix('Build & program',true);
  if(!buildButton)throw Error('Lidar harvester was not buildable');
  const partPrice=Number(buildButton.match(/(\d+) coins/)?.[1]);
  await requireTap('Check & deploy',true);
  for(let i=0;i<100;i++){
    const c=await getCareer();
    if(c.fleet_ids.length===2)break;
    if(c.designs.some(d=>d.name==='Orchard Scout'&&d.verification_method==='bench'))await tapPrefix('Deploy to farm',true);
    await delay(100);
  }
  const fleet=await getCareer(),scout=fleet.designs.find(d=>d.name==='Orchard Scout');
  if(!scout || fleet.fleet_ids.length!==2 || !fleet.fleet_ids.includes(scout.id) || preBuild.coins-fleet.coins!==partPrice ||
    !scout.assembly.some(p=>p.category==='sensor'&&p.choice===1) || !scout.assembly.some(p=>p.category==='tool'&&p.choice===1))
    throw Error('Custom lidar rover or parts debit failed: '+JSON.stringify({partPrice,coins:fleet.coins,scout}));
  await backToFarm();await openLab();
  await setLabValue(2);await requireTap('Run test',true);
  const full=await reloadFarm();
  if(JSON.stringify(full.engineering_lab)!==JSON.stringify([24,1,75,2,78,35,2,2]) || full.coins!==fleet.coins+55)
    throw Error('Fleet certificate or payout did not persist');
  const ripe=await earnUntil(c=>c.plots.includes('ripe'),'Precision picking');
  await saveShot('field-before-scan-portrait.png');
  await requireTap('Precision harvest');await requireTap('Camera + lidar',true);
  const scan=await ev("document.querySelector('[data-field-scan=fusion]')?.innerText");
  if(!scan)throw Error('Sensor fusion report not rendered');
  const harvestButton=await ev("document.querySelector('button[data-precision-pick]')?.innerText");
  const pickedCount=Number(harvestButton?.match(/Pick (\d+) crates/)?.[1]);
  const bonus=Number(harvestButton?.match(/[+](\d+)/)?.[1]);
  if(!pickedCount || bonus!==ripe.plots.filter(p=>p==='ripe').length)throw Error('Missing harvest estimate: '+scan);
  await saveShot('precision-scan-portrait.png');
  await send('Emulation.setDeviceMetricsOverride',{width:844,height:390,deviceScaleFactor:1,mobile:true});await delay(300);
  await ev("document.querySelector('[data-precision-pick]').scrollIntoView({block:'end'})");
  await saveShot('precision-scan-landscape.png');
  await touchControl('button[data-precision-pick]');
  await saveShot('precision-route-landscape.png');
  const harvestSaved=await reloadFarm();
  const fuel=ripe.coins-harvestSaved.coins,energy=(ripe.fleet_energy?.[scout.id]??100)-harvestSaved.fleet_energy?.[scout.id];
  if(harvestSaved.crates!==ripe.crates+pickedCount || harvestSaved.sales!==ripe.sales || harvestSaved.plots.includes('ripe') ||
     energy<=0 || !Number.isFinite(energy) || fuel<1 || harvestSaved.crates!==Object.values(harvestSaved.crop_stock).reduce((a,x)=>a+x,0))
    throw Error('Precision harvest accounts failed: '+JSON.stringify({fuel,energy,pickedCount,crates:harvestSaved.crates}));
  evidence.engineering={certificates:8,reloaded:true,advancedRanksFixture:false,fleetGate:true,heldOutRejected:true};
  evidence.precision={rover:scout.name,partPrice,scan,pickedCount,bonus,energy,fuel,harvestReloaded:true};
  await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await delay(250);
  await earnUntil(c=>c.crates===0,'Sell precision harvest');
  const beforeOrder=await getCareer();
  await requireTap('Create');
  await requireTap('Open design',true);
  await requireTap('Start production',true);
  await backToFarm();
  const manufactured=await reloadFarm(),copy=manufactured.production_order;
  if(copy?.name!==scout.name || manufactured.coins!==beforeOrder.coins-copy.cost || copy.price<=copy.cost)
    throw Error('Copy order or debit failed '+JSON.stringify(copy));
  const clock=()=>ev("Number(document.querySelector('[data-rover-seconds]')?.dataset.roverSeconds)");
  const from=await clock();await delay(1200);const to=await clock();
  if(!(from>to && to>0))throw Error('Rover countdown stalled');
  await saveShot('manufacturing-rover.png');
  await advance();
  const beforeCollect=await getCareer();
  await requireTap('Collect rover sale');
  const paid=await reloadFarm();
  if(paid.coins!==beforeCollect.coins+copy.price || paid.production_order?.name || paid.fleet_ids.length!==2 ||
    paid.product_receipts?.[0]?.name!==scout.name || await tapPrefix('Collect rover sale'))
    throw Error('Rover copy sale failed or paid twice');
  evidence.roverSale={name:copy.name,cost:copy.cost,price:copy.price,tax:copy.tax,countdown:[from,to],orderAndSaleReloaded:true};
  const finalFarm=await earnUntil(c=>c.rank_floor===7,'Final farm rank');
  const savedFinal=await reloadFarm();
  if(finalFarm.coins!==savedFinal.coins || savedFinal.rank_floor!==7 || savedFinal.sales<127 || savedFinal.fleet_ids.length!==2)
    throw Error('Final career did not persist');
  await saveShot('level-seven-portrait.png');
  const finalLayouts=[await fieldVisibility()];
  await send('Emulation.setDeviceMetricsOverride',{width:844,height:390,deviceScaleFactor:1,mobile:true});await delay(300);
  await saveShot('level-seven-landscape.png');finalLayouts.push(await fieldVisibility());
  evidence.advancedCareer={milestones,finalLayouts,actions:lateActions,coins:savedFinal.coins,sales:savedFinal.sales,day:savedFinal.day,
    level:savedFinal.rank_floor,openPlots:savedFinal.plots.filter(p=>p!=='locked').length,deployed:savedFinal.fleet_ids.length};
  console.log('Earned career',JSON.stringify({milestones,engineering:evidence.engineering,precision:evidence.precision,sale:evidence.roverSale}));
  await writeFile(join(evidenceDir,'fresh-journey-metrics.json'),JSON.stringify(evidence,null,2)+'\n');
  console.log(JSON.stringify({result:'passed',tool:evidence.tool,level:career.rank_floor,sales:career.sales,coins:career.coins,
    openPlots,workshopLevel:career.buildings.find(b=>b.kind==='workshop')?.level,
    productsSold:career.product_batches_sold,deployedRovers:career.fleet_ids.length,roverEnergyConsumed,
    roverEnergyRemaining:energyAfter,actions:actionLog.length,actionLog},null,2));
} catch(error) {try{await captureFailure?.();}catch{} throw error;} finally {socket?.close();if(browser.pid && process.platform!=='win32')try{process.kill(-browser.pid,'SIGKILL');}catch{}browser.kill();server.close();await delay(250);await rm(profile,{recursive:true,force:true}).catch(()=>{});}
