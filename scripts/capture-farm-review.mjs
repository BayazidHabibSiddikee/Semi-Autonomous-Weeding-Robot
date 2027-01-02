import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';

const root = resolve(process.argv[2] ?? 'dist');
const output = resolve(process.argv[3] ?? 'artifacts/farm-review');
const mime = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json',
  '.wasm':'application/wasm', '.svg':'image/svg+xml', '.png':'image/png', '.webmanifest':'application/manifest+json',
  '.webp':'image/webp', '.woff2':'font/woff2' };
const server = createServer(async (req, res) => {
  try {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    const file = resolve(root, '.' + (pathname === '/' ? '/index.html' : decodeURIComponent(pathname)));
    if (!file.startsWith(root + '/')) throw new Error('outside root');
    res.writeHead(200, { 'Content-Type': mime[extname(file)] ?? 'application/octet-stream' });
    res.end(await readFile(file));
  } catch { res.writeHead(404).end(); }
});
await mkdir(output, { recursive: true });
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const url = `http://127.0.0.1:${server.address().port}`;
const profile = await mkdtemp(join(tmpdir(), 'agrifarma-review-'));
const browser = spawn(process.env.CHROMIUM_PATH ?? 'chromium', ['--headless','--no-sandbox','--disable-dev-shm-usage',
  '--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'], { stdio:['ignore','ignore','pipe'], detached:process.platform!=='win32' });
let browserError='';
browser.stderr.on('data',data=>{browserError=(browserError+data.toString()).slice(-4000);});
browser.on('error',error=>{browserError=error.message;});
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
// Linux process group RSS includes Chromium's renderer and GPU processes.
// Shared pages can be counted more than once; this is an upper-bound indicator.
async function browserRssBytes() {
  if(process.platform!=='linux' || !browser.pid) return null;
  try {
    const entries=await readdir('/proc');
    const sizes=await Promise.all(entries.filter(p=>/^\d+$/.test(p)).map(async pid=>{
      try {
        const stat=await readFile('/proc/'+pid+'/stat','utf8');
        const fields=stat.slice(stat.lastIndexOf(')')+2).split(' ');
        if(Number(fields[2])!==browser.pid) return 0;
        const status=await readFile('/proc/'+pid+'/status','utf8');
        return Number(status.match(/^VmRSS:\s+(\d+) kB/m)?.[1]??0)*1024;
      } catch {return 0;}
    }));
    return sizes.reduce((a,b)=>a+b,0)||null;
  } catch {return null;}
}
let socket;
try {
  let port;
  for (let i=0;i<450;i++) { try { port=(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]; if(port) break; } catch { /* Wait for Chromium. */ }
    if(browser.exitCode!==null || !browser.pid) break;
    await delay(100);
  }
  if (!port) throw new Error('Chromium did not start its debugging endpoint: '+browserError);
  const target = await (await fetch(`http://127.0.0.1:${port}/json/new?${encodeURIComponent(url)}`, { method:'PUT' })).json();
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve,reject) => { socket.onopen=resolve; socket.onerror=reject; });
  let nextId=0;
  const pending=new Map();
  socket.onmessage=event=>{const msg=JSON.parse(event.data),entry=pending.get(msg.id);if(!entry)return;pending.delete(msg.id);msg.error?entry.reject(new Error(msg.error.message)):entry.resolve(msg.result);};
  const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++nextId;pending.set(id,{resolve,reject});socket.send(JSON.stringify({id,method,params}));});
  const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.text);return r.result.value;};
  const reloadFarm=async()=>{
    const previous=await evaluate('performance.timeOrigin');
    await send('Page.reload');
    for(let i=0;i<200;i++) {
      try {if(await evaluate(`performance.timeOrigin!==${previous} && !!document.querySelector("nav[aria-label='Farm actions']")`)) return;} catch { /* Navigation in progress. */ }
      await delay(100);
    }
    throw Error('Farm did not reload.');
  };
  await send('Page.enable'); await send('Runtime.enable');
  // This review covers the lightweight fallback; the Godot browser checks are
  // run separately. Keep the choice across reloads during offline checks.
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`localStorage.setItem('agrifarma-farm-experience','light');window.__farmLongTasks=[];new PerformanceObserver(list=>window.__farmLongTasks.push(...list.getEntries().map(e=>e.duration))).observe({type:'longtask',buffered:true});`});
  await send('Page.navigate',{url});
  for(let i=0;i<150;i++){if(await evaluate("!!document.querySelector(\"nav[aria-label='Farm actions']\")"))break;await delay(100);}
  if(!await evaluate("!!document.querySelector(\"nav[aria-label='Farm actions']\")")) throw new Error('Farm actions did not render.');
  const reports=[];
  let cropReloadPassed=false;
  let offlinePlayPassed=false;
  for(const device of [{name:'desktop',width:1440,height:1000,mobile:false},
    {name:'mobile-portrait',width:390,height:844,mobile:true},
    {name:'mobile-landscape',width:844,height:390,mobile:true}]) {
    await send('Emulation.setDeviceMetricsOverride',{width:device.width,height:device.height,deviceScaleFactor:1,mobile:device.mobile});
    if(device.name==='mobile-portrait') {
      await send('Network.enable'); await send('Network.setBypassServiceWorker',{bypass:true});
      await send('Network.clearBrowserCache'); await send('Page.reload');
      for(let i=0;i<100;i++){if(await evaluate("!!document.querySelector(\"nav[aria-label='Farm actions']\")"))break;await delay(100);}
    }
    await delay(2200);
    const baseline=await evaluate(`(()=>{const n=performance.getEntriesByType('navigation')[0];return {title:document.title,viewport:[innerWidth,innerHeight],scrollWidth:document.documentElement.scrollWidth,layoutOverflow:document.documentElement.scrollWidth>innerWidth,loadMs:Math.round(n?.loadEventEnd||0),domContentLoadedMs:Math.round(n?.domContentLoadedEventEnd||0),transferBytes:performance.getEntriesByType('resource').reduce((s,r)=>s+(r.transferSize||0),0),heapBytes:performance.memory?.usedJSHeapSize??null,longTasks:window.__farmLongTasks??[],buttons:[...document.querySelectorAll(\"nav[aria-label='Farm actions'] button\")].map(b=>b.innerText.trim())}})()`);
    baseline.chromiumProcessGroupRssBytes=await browserRssBytes();
    if(baseline.layoutOverflow) throw Error(device.name+' horizontal overflow');
    reports.push({device:device.name,...baseline});
    await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true}).then(r=>writeFile(join(output,`${device.name}-farm.png`),Buffer.from(r.data,'base64')));
    if(device.name==='desktop') {
      const planted=await evaluate("(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.innerText.trim().startsWith('Plant Tomato'));if(!b)return false;b.click();return true})()");
      if(!planted) throw new Error('Level 1 starter crop action is missing.');
      for(let i=0;i<30;i++){if(await evaluate("JSON.parse(localStorage.getItem('agrifarma-career-pending-v1')||'{}').data?.plots?.includes('planted')"))break;await delay(100);}
      if(!await evaluate("JSON.parse(localStorage.getItem('agrifarma-career-pending-v1')||'{}').data?.plots?.includes('planted')"))
        throw new Error('Starter crop did not save.');
      await evaluate(`Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(Error('Service worker not ready')),30000))])`);
      await send('Network.enable');
      await send('Network.setCacheDisabled',{cacheDisabled:true});
      await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
      await reloadFarm();
      cropReloadPassed=await evaluate("JSON.parse(localStorage.getItem('agrifarma-career-pending-v1')||'{}').data?.plots?.includes('planted')===true");
      if(!cropReloadPassed) throw new Error('Starter crop did not persist after reload.');
      if(await evaluate('navigator.onLine')) throw new Error('Browser did not enter offline mode.');
      const watered=await evaluate("(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.innerText.trim().startsWith('Water crop'));if(!b)return false;b.click();return true})()");
      if(!watered) throw new Error('Offline crop action was missing.');
      await reloadFarm();
      if(!await evaluate("JSON.parse(localStorage.getItem('agrifarma-career-pending-v1')||'{}').data?.plots?.includes('watered')")) throw Error('Offline crop save did not persist.');
      await evaluate("document.querySelector(\"nav[aria-label='Farm actions'] button:nth-child(3)\").click()");
      for(let i=0;i<100;i++){if(await evaluate("!![...document.querySelectorAll('button')].find(b=>b.innerText.trim().startsWith('Design a rover'))"))break;await delay(100);}
      await evaluate("[...document.querySelectorAll('button')].find(b=>b.innerText.trim().startsWith('Design a rover'))?.click()");
      for(let i=0;i<100;i++){if(await evaluate("!!document.querySelector('dialog[open]') && document.querySelector('dialog[open]').innerText.includes('Rover')"))break;await delay(100);}
      offlinePlayPassed=await evaluate("!!document.querySelector('dialog[open]') && document.querySelector('dialog[open]').innerText.includes('Rover')");
      if(!offlinePlayPassed) throw Error('Rover workspace could not open offline.');
      await evaluate("document.querySelector('dialog[open] [data-gamepad-back]')?.click()");
      await send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
      await send('Network.setCacheDisabled',{cacheDisabled:false});
      await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true}).then(r=>writeFile(join(output,'desktop-crop-saved.png'),Buffer.from(r.data,'base64')));
    }
    for(const [label,expected,file] of [['Build','Choose a building','build'],['Create','Farm simulation','create'],['Market','Farm market','market'],['Goals','Farm path','goals']]) {
      const clicked=await evaluate(`(()=>{const n=document.querySelector(\"nav[aria-label='Farm actions']\");const b=[...n.querySelectorAll('button')].find(x=>x.innerText.trim()==${JSON.stringify(label)});if(!b)return false;b.click();return true})()`);
      if(!clicked) throw new Error(`${device.name}: ${label} action is missing.`);
      await delay(250);
      const visible=await evaluate(`document.body.innerText.includes(${JSON.stringify(expected)})`);
      if(!visible) throw new Error(`${device.name}: ${label} did not open ${expected}.`);
      if(label==='Build' && device.name==='mobile-portrait' && !await evaluate("document.body.innerText.includes('Buildings unlock at level 2.')"))
        throw new Error('Level 1 build view does not explain its building unlock.');
      await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true}).then(r=>writeFile(join(output,`${device.name}-${file}.png`),Buffer.from(r.data,'base64')));
      await evaluate("document.querySelector('[data-gamepad-back]')?.click() || document.querySelector('dialog[open] button')?.click() || document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))");
      await delay(150);
    }
    if(device.mobile) {
      const origin=await evaluate(`(()=>{
        const map=document.querySelector('svg[aria-label="Farm map"]');
        map.scrollIntoView({block:'center'});
        document.querySelector('button[aria-label="Zoom in"]').click();
        const r=map.getBoundingClientRect();
        return {x:r.left+r.width/2,y:Math.max(90,Math.min(innerHeight-100,r.top+r.height/2))};
      })()`);
      await delay(300);
      await evaluate(`(()=>{
        const map=document.querySelector('svg[aria-label="Farm map"]');
        window.panSample={times:[],views:new Set(),active:true};
        function frame(t){
          const sample=window.panSample;
          sample.times.push(t);
          sample.views.add(map.getAttribute('viewBox'));
          if(sample.active)requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
      })()`);
      const touch=(type,x)=>send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y:origin.y,id:1}]});
      await touch('touchStart',origin.x);
      for(let i=1;i<=48;i++) await touch('touchMove',origin.x+72*Math.sin(i*Math.PI/24));
      await touch('touchEnd');
      const pan=await evaluate(`(()=>{
        const s=window.panSample;s.active=false;
        const deltas=s.times.slice(1).map((t,i)=>t-s.times[i]).sort((a,b)=>a-b);
        return {frames:deltas.length,distinctViews:s.views.size,
          p95Ms:Number(deltas[Math.ceil(deltas.length*.95)-1]?.toFixed(1)),
          fps:Math.round(1000*deltas.length/(s.times.at(-1)-s.times[0]))};
      })()`);
      if(pan.distinctViews<5 || !pan.frames)throw Error('Touch pan failed '+JSON.stringify(pan));
      reports.at(-1).touchPan=pan;
      if(device.name==='mobile-portrait') {
        const before=await evaluate("document.querySelector('svg[aria-label=\"Farm map\"]').viewBox.baseVal.width");
        const pinch=(type,spread)=>send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[
          {x:origin.x-spread,y:origin.y,id:1},{x:origin.x+spread,y:origin.y,id:2}]});
        await pinch('touchStart',24);
        for(let i=1;i<=8;i++) await pinch('touchMove',24+i*3);
        await pinch('touchEnd',48);await delay(150);
        const after=await evaluate("document.querySelector('svg[aria-label=\"Farm map\"]').viewBox.baseVal.width");
        if(!(after<before)) throw Error(`Two-finger zoom did not enlarge the farm: ${before} → ${after}`);
        reports.at(-1).touchPinch={beforeWidth:before,afterWidth:after};
      }
    }
  }
  await writeFile(join(output,'metrics.json'),JSON.stringify({reports,cropReloadPassed,offlinePlayPassed,actions:['Build','Create','Market','Goals']},null,2)+'\n');
  console.log(JSON.stringify({output,reports,cropReloadPassed,actions:['Build','Create','Market','Goals']},null,2));
} finally { socket?.close(); if(browser.pid && process.platform!=='win32')try{process.kill(-browser.pid,'SIGKILL');}catch{} browser.kill(); server.close(); await delay(250); await rm(profile,{recursive:true,force:true}).catch(()=>{}); }
