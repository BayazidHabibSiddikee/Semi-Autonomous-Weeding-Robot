// Browser integration check. Uses mock Google and Android callbacks, never live ads.
// Set CHROMIUM_PATH to a Chromium executable if "chromium" is not on PATH.
import { spawn } from 'node:child_process';
import { createReadStream } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build } from 'esbuild';

const root = resolve(import.meta.dirname, '..');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const bundle = await build({
  stdin: {
    contents: `import React from 'react'; import {createRoot} from 'react-dom/client';
      import Farm3D from './src/components/Farm3D';
      createRoot(document.getElementById('root')).render(React.createElement(Farm3D,{onBack:()=>{}}));`,
    resolveDir: root, loader: 'tsx',
  },
  bundle: true, write: false, format: 'esm', jsx: 'automatic',
  define: {
    'import.meta.env': JSON.stringify({ BASE_URL: '/', VITE_REWARDED_AD_PROVIDER: 'h5-games',
      VITE_H5_GAMES_AD_CLIENT: 'ca-pub-0000000000000000', VITE_H5_GAMES_TEST_MODE: 'true' }),
    'process.env.NODE_ENV': '"production"',
  },
});
const html = `<!doctype html><html><head><meta charset="utf-8"><style>
html,body,#root{margin:0;width:100vw;height:100dvh}main{height:100%;display:flex;flex-direction:column}h1{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0)}
main>div:last-of-type{position:relative;flex:1;min-height:360px}iframe{position:absolute;inset:0;width:100%;height:100%;border:0}p,h1{margin:4px}
</style></head><body><div id="root"></div><script>
window.__rewardCalls=0;window.__rewardMode='earned';
if(new URLSearchParams(location.search).get('mode')==='native'){
 window.agrifarmaAds={onmessage:null,postMessage(raw){const q=JSON.parse(raw);window.__rewardCalls++;
 setTimeout(()=>this.onmessage?.({data:JSON.stringify({id:q.id,status:window.__rewardMode==='earned'?'earned':'unavailable'})}),50)}};
}else{
 window.__tcfapi=(_c,_v,cb)=>cb({cmpStatus:'loaded',eventStatus:'tcloaded',gdprApplies:true,vendor:{consents:{755:true}},purpose:{consents:{1:true,2:true}}},true);
 window.adConfig=()=>{};
 window.adBreak=p=>{window.__rewardCalls++;p.beforeReward(()=>{p.beforeAd();
 if(window.__rewardMode==='earned')p.adViewed();else p.adDismissed();p.afterAd();p.adBreakDone()})};
 const append=Element.prototype.appendChild;
 Element.prototype.appendChild=function(el){if(el.tagName==='SCRIPT'&&el.src.includes('pagead2.googlesyndication.com')){
 setTimeout(()=>el.onload?.(new Event('load')),0);return el;}return append.call(this,el)};
}
</script><script type="module" src="/host.js"></script></body></html>`;
const mime = { html:'text/html', js:'text/javascript', wasm:'application/wasm', png:'image/png', pck:'application/octet-stream' };
const server = createServer((req,res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  if (path === '/') { res.writeHead(200, {'Content-Type':'text/html'}).end(html); return; }
  if (path === '/host.js') { res.writeHead(200, {'Content-Type':'text/javascript'}).end(bundle.outputFiles[0].contents); return; }
  const match = /^\/farm-game\/([a-zA-Z0-9_.-]+)$/.exec(path);
  if (!match) { res.writeHead(404).end(); return; }
  const file = createReadStream(join(process.env.AGRI_WEB_ROOT ? resolve(process.env.AGRI_WEB_ROOT) : join(root,'public'),'farm-game',match[1]));
  file.on('error',()=>{ if (!res.headersSent) res.writeHead(404); res.end(); });
  file.on('open',()=>{res.writeHead(200,{'Content-Type':mime[match[1].split('.').pop()] ?? 'application/octet-stream'});file.pipe(res);});
});
await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));

async function inspect(mode) {
  const profile = await mkdtemp(join(tmpdir(),'agrifarma-reward-'));
  const browser = spawn(process.env.CHROMIUM_PATH ?? 'chromium', [
    '--headless','--no-sandbox','--disable-background-networking','--use-gl=angle',
    '--use-angle=swiftshader','--enable-unsafe-swiftshader','--remote-debugging-port=0',
    '--user-data-dir='+profile,'about:blank',
  ], {stdio:['ignore','ignore','pipe'],detached:process.platform!=='win32'});
  let browserError = '';
  browser.stderr.on('data', chunk => { browserError = (browserError + chunk.toString()).slice(-2000); });
  browser.on('error', error => { browserError = error.message; });
  let ws;
  try {
    let port;
    for(let i=0;i<150;i++){try{port=(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0];break;}catch{await delay(100);}}
    // Some distro Chromium wrappers report the ephemeral port on stderr but
    // do not write DevToolsActivePort into the requested profile directory.
    if(!port) port=browserError.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//)?.[1];
    if(!port) throw Error('Chromium did not start: '+browserError);
    const target=await (await fetch('http://127.0.0.1:'+port+'/json/new?about:blank',{method:'PUT'})).json();
    ws=new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
    let id=0;const pending=new Map();
    ws.onmessage=e=>{const m=JSON.parse(e.data),p=pending.get(m.id);if(p){clearTimeout(p.timer);pending.delete(m.id);m.error?p.reject(m.error):p.resolve(m.result);}};
    const send=(method,params={})=>new Promise((resolve,reject)=>{
      const n=++id,timer=setTimeout(()=>{pending.delete(n);reject(Error(method+' timed out'));},15000);
      pending.set(n,{resolve,reject,timer});ws.send(JSON.stringify({id:n,method,params}));
    });
    const evaluate=async expression=>(await send('Runtime.evaluate',{expression,returnByValue:true})).result.value;
    await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride',{width:1100,height:850,deviceScaleFactor:1,mobile:false});
    await send('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/?mode='+mode});
    let ready=false;
    for(let i=0;i<160;i++){ready=await evaluate("!!document.querySelector('iframe')?.contentWindow?.__agriFarmReady");if(ready)break;await delay(250);}
    if(!ready) throw Error('Godot Web did not start');
    await delay(1500);
    await evaluate("document.querySelector('iframe').contentDocument.querySelector('canvas').focus()");
    const key=async(key,code,number)=>{
      await send('Input.dispatchKeyEvent',{type:'keyDown',key,code,windowsVirtualKeyCode:number});
      await send('Input.dispatchKeyEvent',{type:'keyUp',key,code,windowsVirtualKeyCode:number});
      await delay(1200);
    };
    const hint=()=>key('h','KeyH',72);
    const close=()=>key('Escape','Escape',27);
    const confirm=()=>key('Enter','Enter',13);
    const calls=()=>evaluate('window.__rewardCalls');
    const waitResult=async expected=>{
      for(let i=0;i<80;i++){
        const result=await evaluate("document.querySelector('iframe')?.contentWindow?.__agriHintResult");
        if(result===expected) {
          // Godot polls the bridge on its own frame clock before opening the hint.
          await delay(2200);
          await evaluate("document.querySelector('iframe')?.contentDocument?.querySelector('canvas')?.focus()");
          return;
        }
        await delay(250);
      }
      throw Error('Hint bridge did not return '+expected+' in '+mode);
    };
    await close(); // New careers may show the region picker.
    if(mode==='web' && process.env.AGRI_BROWSER_CAPTURE_DIR) {
      const destination=resolve(process.env.AGRI_BROWSER_CAPTURE_DIR);
      await mkdir(destination,{recursive:true});
      const capture=async name=>{
        const image=await send('Page.captureScreenshot',{format:'png',fromSurface:true,captureBeyondViewport:false});
        await writeFile(join(destination,name),Buffer.from(image.data,'base64'));
      };
      await capture('web-desktop.png');
      for(const device of [{name:'web-mobile-landscape',width:844,height:390},{name:'web-mobile-portrait',width:460,height:800}]) {
        await send('Emulation.setDeviceMetricsOverride',{width:device.width,height:device.height,deviceScaleFactor:1,mobile:true});
        await delay(800);
        await capture(device.name+'.png');
      }
      await send('Emulation.setDeviceMetricsOverride',{width:1100,height:850,deviceScaleFactor:1,mobile:false});
      await delay(500);
      console.log('CAPTURED Godot Web desktop and both mobile orientations');
    }
    await hint();
    if(await calls()!==0) throw Error('Hint requested an ad before opt-in');
    await confirm();
    if(await calls()!==1) throw Error('First hint did not request one ad');
    await waitResult(1);
    await close();
    await hint();
    if(await calls()!==1) throw Error('Same hint requested another ad');
    await close();
    await key('e','KeyE',69); // Plant the selected plot to obtain a different hint.
    await evaluate("window.__rewardMode='dismissed'");
    await hint();
    await confirm();
    if(await calls()!==2) throw Error('Second hint did not request an ad');
    await waitResult(-2);
    await evaluate("window.__rewardMode='earned'");
    await hint();
    await confirm();
    if(await calls()!==3) throw Error('Dismissal unlocked a hint; requests='+await calls());
    await waitResult(3);
    await close();
    await hint();
    if(await calls()!==3) throw Error('Earned hint requested another ad');
    console.log('PASS',mode,'one completed ad per hint; dismissal grants nothing');
  } finally {
    ws?.close();
    const exited=new Promise(resolve=>{if(browser.exitCode!==null || browser.signalCode!==null)resolve();else browser.once('exit',resolve);});
    try { process.kill(process.platform==='win32'?browser.pid:-browser.pid,'SIGTERM'); } catch {}
    browser.kill('SIGTERM');
    await Promise.race([exited,delay(2000)]);
    if(browser.exitCode===null && browser.signalCode===null) {
      try { process.kill(process.platform==='win32'?browser.pid:-browser.pid,'SIGKILL'); } catch {}
      browser.kill('SIGKILL');
      await Promise.race([exited,delay(1000)]);
    }
    await rm(profile,{recursive:true,force:true,maxRetries:10,retryDelay:200});
  }
}
try { await inspect('web'); await inspect('native'); }
finally { await new Promise(resolve=>server.close(resolve)); }
