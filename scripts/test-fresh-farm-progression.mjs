import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { homedir } from 'node:os';

const root=resolve(process.argv[2]??'dist');
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.wasm':'application/wasm','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.webmanifest':'application/manifest+json'};
const server=createServer(async(req,res)=>{try{const pathname=new URL(req.url,'http://localhost').pathname;const file=resolve(root,'.'+(pathname==='/'?'/index.html':decodeURIComponent(pathname)));if(!file.startsWith(root+'/'))throw Error();res.writeHead(200,{'Content-Type':mime[extname(file)]??'application/octet-stream'}).end(await readFile(file));}catch{res.writeHead(404).end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://127.0.0.1:'+server.address().port, profile=await mkdtemp(join(homedir(),'.agrifarma-fresh-'));
const browser=spawn(process.env.CHROMIUM_PATH??'chromium',['--headless','--no-sandbox','--disable-dev-shm-usage','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
const delay=ms=>new Promise(r=>setTimeout(r,ms));
let socket;
try {
  let port;for(let i=0;i<100;i++){try{port=(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0];break;}catch{await delay(100);}}
  if(!port)throw Error('Chromium did not start.');
  const target=await(await fetch(`http://127.0.0.1:${port}/json/new?${encodeURIComponent(url)}`,{method:'PUT'})).json();
  socket=new WebSocket(target.webSocketDebuggerUrl);await new Promise((r,j)=>{socket.onopen=r;socket.onerror=j;});
  let id=0;const pending=new Map();socket.onmessage=e=>{const m=JSON.parse(e.data),p=pending.get(m.id);if(p){pending.delete(m.id);m.error?p.reject(m.error):p.resolve(m.result);}};
  const send=(method,params={})=>new Promise((resolve,reject)=>{const n=++id;pending.set(n,{resolve,reject});socket.send(JSON.stringify({id:n,method,params}));});
  const ev=async expression=>(await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})).result.value;
  await send('Page.enable');await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await send('Page.navigate',{url});
  for(let i=0;i<120;i++){if(await ev("!!document.querySelector(\"nav[aria-label='Farm actions']\")"))break;await delay(100);}
  const getCareer=()=>ev("(()=>{const p=JSON.parse(localStorage.getItem('agrifarma-career-pending-v1')||'null');return p?.data??null})()");
  async function tapPrefix(prefix,insideMarket=false) {
    const targetRect=await ev(`(()=>{const scope=${insideMarket?"document.querySelector('dialog[open]')":"document"};const b=[...scope.querySelectorAll('button')].find(x=>!x.disabled&&x.innerText.trim().replace(/\\s+/g,' ').startsWith(${JSON.stringify(prefix)}));if(!b)return null;b.scrollIntoView({block:'center'});const r=b.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2,text:b.innerText.trim().replace(/\\s+/g,' ')}})()`);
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
  console.log(JSON.stringify({result:'passed',level:final.rank_floor,sales:final.sales,coins:final.coins,
    openPlots,actions:actionLog.length,actionLog},null,2));
} finally {socket?.close();browser.kill();server.close();await delay(250);await rm(profile,{recursive:true,force:true}).catch(()=>{});}
