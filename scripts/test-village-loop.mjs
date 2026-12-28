import {spawn} from 'node:child_process';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {createServer} from 'node:http';
import {join,resolve,extname} from 'node:path';
import {homedir} from 'node:os';
const root=resolve(process.argv[2] ?? 'dist');
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.wasm':'application/wasm','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webmanifest':'application/manifest+json'};
const server=createServer(async(req,res)=>{try{const path=new URL(req.url,'http://localhost').pathname;const file=resolve(root,'.'+(path==='/'?'/index.html':decodeURIComponent(path)));if(!file.startsWith(root+'/'))throw Error();res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream'}).end(await readFile(file));}catch{res.writeHead(404).end()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url='http://127.0.0.1:'+server.address().port;
const profile=await mkdtemp(join(homedir(),'.agrifarma-video-'));
const browser=spawn(process.env.CHROMIUM_PATH ?? 'chromium',['--headless','--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--remote-debugging-port=0','--window-size=1440,900','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
const delay=n=>new Promise(r=>setTimeout(r,n));
let ws;
try{
let port;for(let i=0;i<100;i++){try{port=(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0];break}catch{await delay(100)}}
const target=await (await fetch('http://127.0.0.1:'+port+'/json/new?'+encodeURIComponent(url),{method:'PUT'})).json();
ws=new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});
let id=0;const pending=new Map();
ws.onmessage=e=>{const m=JSON.parse(e.data),p=pending.get(m.id);if(p){pending.delete(m.id);m.error?p.reject(m.error):p.resolve(m.result)}};
const send=(method,params={})=>new Promise((resolve,reject)=>{let n=++id;pending.set(n,{resolve,reject});ws.send(JSON.stringify({id:n,method,params}))});
const ev=async expression=>(await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})).result.value;
await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
for(let i=0;i<120;i++){if(await ev("document.body?.textContent.includes('Build a product')"))break;await delay(500)}

await delay(1000);
const click=async text=>ev("(()=>{let b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==="+JSON.stringify(text)+");if(!b)return false;b.click();return true})()");

if(!await click('Plant crop'))throw Error('Plant unavailable');
await delay(200);
if(!await click('Clear weed (5)'))throw Error('Weeding unavailable');
await delay(200);
for(let i=0;i<20;i++){
 if(await click('Harvest'))break;
 if(!await click('Water crop'))throw Error('Water unavailable');
 await delay(100);
}
await delay(200);
const sale=await ev("Array.from(document.querySelectorAll('button')).find(b=>b.textContent.startsWith('Sell '))?.textContent");
if(!sale || !await click(sale.trim()))throw Error('Sale unavailable');
await delay(200);
if(!await ev("document.body.textContent.includes('Sold ')"))throw Error('Sale failed');
if(!await click('Build supply shed · 75 coins'))throw Error('Shed purchase unavailable');
if(!await click('West'))throw Error('Shed location unavailable');
await delay(200);
if(!await ev("!!document.querySelector('[aria-label=\"Open market from supply shed\"]')"))throw Error('Shed missing');
await send('Page.reload');
for(let i=0;i<100;i++){if(await ev("!!document.querySelector('[aria-label=\"Open market from supply shed\"]')"))break;await delay(200)}
if(!await ev("!!document.querySelector('[aria-label=\"Open market from supply shed\"]')"))throw Error('Shed did not persist');
if(!await click('Build a product'))throw Error('Build button missing');
await delay(500);
if(!await ev("!!document.querySelector('[aria-label=\"Build your rover\"]')"))throw Error('Builder missing');
await ev("document.querySelector('[aria-label=\"Attach square 1,0\"]').click()");
await click('Save design');
await delay(500);
if(!await ev("document.body.textContent.includes('Design saved to Robot Studio.')"))throw Error('Save failed');
await ev("document.querySelector('[aria-label=\"Close builder\"]').click()");
await click('Build a product');
await delay(300);
const names=await ev("Array.from(document.querySelector('[aria-label=\"Your designs\"]').options).map(o=>({text:o.text,value:o.value}))");
const created=names.find(o=>o.text==='My rover');if(!created) throw Error('Saved design missing');
await ev("(()=>{const e=document.querySelector('[aria-label=\"Your designs\"]');e.value="+JSON.stringify(created.value)+";e.dispatchEvent(new Event('change',{bubbles:true}));})()");
await delay(300);
if(!await ev("!!document.querySelector('[aria-label=\"Frame at 1,0\"]')"))throw Error('Saved part missing on reopen');
await ev("document.querySelector('[aria-label=\"Attach square -1,0\"]').click()");
await click('Save design');
await delay(300);
const options=await ev("Array.from(document.querySelector('[aria-label=\"Your designs\"]').options).filter(o=>o.text==='My rover').length");
if(options!==1)throw Error('Save duplicated design');
console.log('Village crop sale, shed persistence and rover editing passed.');
}finally{ws?.close();browser.kill();server.close();await delay(500);await rm(profile,{recursive:true,force:true}).catch(()=>{})}
