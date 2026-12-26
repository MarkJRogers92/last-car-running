#!/usr/bin/env node
// node tools/benchmark89.cjs [--browser] [--storm] [--boost] [--high-beams] [--seconds=4] [--grids=6,8,10,12] [--size=1280x720] [--verify-60]
// Optional Chrome pass needs playwright-core on NODE_PATH. No remote hosts.
'use strict';
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const dist=path.resolve(process.env.LCR_DIST||path.join(__dirname,'../dist'));
const W=require(path.join(dist,'world.js')),Signal=require(path.join(dist,'signal.js')),Shows=require(path.join(dist,'shows.js')),Collapse=require(path.join(dist,'collapse.js'));
const opt=(name,fallback)=>process.argv.find(a=>a.startsWith('--'+name+'='))?.split('=')[1]??fallback;
const boost=process.argv.includes('--boost'),highBeam=process.argv.includes('--high-beams');
const storm=process.argv.includes('--storm'),verify=process.argv.includes('--verify-60');
const size=opt('size','1280x720');
assert.match(size,/^\d+x\d+$/,'Invalid --size');
const [width,height]=size.split('x').map(Number);
assert.ok([width,height].every(v=>Number.isInteger(v)&&v>=320&&v<=8192),'Invalid --size');
const grids=opt('grids','6,8,10,12').split(',').map(Number),seconds=Number(opt('seconds','4'));
assert.ok(seconds>=1&&seconds<=120&&grids.every(n=>[4,6,8,10,12].includes(n)));
function stats(data){
 const q=data.slice().sort((a,b)=>a-b),at=p=>+q[Math.ceil(q.length*p)-1].toFixed(3);
 return {samples:q.length,median:at(.5),p95:at(.95),p99:at(.99),worst:at(1)};
}
function simulation(id,n){
 const s=W.create(0,id,'classic','full');
 W.setupMatch(s,n,2);if(storm)s.time=35;s.skill='normal';s.night={};s.shows=Shows.setup(1807);
 Signal.begin(s,Signal.read({}),0);Collapse.begin(s);
 assert.equal(s.cars.length,n,id);
 const sample=[],start=performance.now();
 for(let i=0;i<900;i++){
  const input={gas:1,steer:Math.sin(i/63)*.56,boost:i%110<25,fire:true,drift:i%137<17};
  const a=performance.now();W.step(s,input,1/60);const elapsed=performance.now()-a;
  if(i>=120)sample.push(elapsed);
  s.events.length=0;
 }
 for(const c of s.cars)assert.ok([c.x,c.y,c.a,c.hp,c.vx,c.vy].every(Number.isFinite));
 return {id,n,ms:stats(sample),total:+(performance.now()-start).toFixed(1)};
}
async function rendered(log){
 const chromium=require('playwright-core').chromium;
 log.viewport={width,height};
 const types={'.js':'text/javascript','.html':'text/html','.css':'text/css','.webp':'image/webp','.woff2':'font/woff2','.mp3':'audio/mpeg','.png':'image/png','.webmanifest':'application/manifest+json'};
 const server=http.createServer((req,res)=>{
  const route=req.url.split('?')[0],file=path.resolve(dist,route==='/'?'index.html':'.'+route);
  if(!file.startsWith(dist+path.sep)||!types[path.extname(file)]||!fs.existsSync(file)){res.writeHead(404).end();return;}
  res.writeHead(200,{'Content-Type':types[path.extname(file)]});fs.createReadStream(file).pipe(res);
 });
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 let browser;
 try{
  browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
  const page=await browser.newPage({viewport:{width,height},serviceWorkers:'block'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'||/Canvas graphics enabled|Simple (?:scenery|car models|effects) enabled|GL_INVALID|INVALID_OPERATION/.test(m.text()))errors.push(m.text().slice(0,500));});
  await page.addInitScript(()=>localStorage.setItem('lcr-prefs-v31',JSON.stringify({music:false,sound:false})));
  await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'load'});
  assert.deepEqual(errors,[]);
  log.renderer=await page.evaluate(()=>{
   const gl=document.getElementById('road').getContext('webgl2'),debug=gl?.getExtension('WEBGL_debug_renderer_info');
   return debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):gl?.getParameter(gl.RENDERER);
  });
  assert.ok(log.renderer,'WebGL 2 unavailable');
  for(const [i,{id}] of W.ARENAS.entries())for(const n of grids){
   await page.evaluate(({i,n,highBeam})=>{
    if(mode!=='garage')returnToGarage();
    prefs.highBeam=highBeam;prefs.grid=n;prefs.returns=2;setArena(i);start();
   },{i,n,highBeam});
   await page.waitForFunction(()=>mode==='playing'&&!holdUntil,null,{timeout:60000});
   assert.deepEqual(errors,[]);
   const sample=await page.evaluate(async ({seconds,storm,boost})=>{
    skipIntro();if(storm)state.time=35;keys.add('w');keys.add(' ');if(boost)keys.add('shift');
    const frame=()=>new Promise(ok=>requestAnimationFrame(ok));
    let t=await frame(),warm=t;
    while(t-warm<900)t=await frame();
    const start=t,intervals=[],initial=LCRRoad.quality();
    let last=initial.renderedFrames,stale=0,boostFrames=0,beamFrames=0;
    let low=1,active=0,minLive=state.cars.length,reduced=0,minStorm=1,peakPressure=0;
    const divisor=innerWidth*innerHeight<2.6e6?2:3;
    while(t-start<seconds*1000){
     const now=await frame();intervals.push(now-t);t=now;
     const q=LCRRoad.quality();
     if(last===q.renderedFrames)stale++;
     last=q.renderedFrames;
     if(boosting)boostFrames++;
     if(state.cars[0].highBeam)beamFrames++;
     low=Math.min(low,q.scale);peakPressure=Math.max(peakPressure,q.pressure);
     minStorm=Math.min(minStorm,state.weather?.storm||0);
     if(q.scale<1||q.pressure||q.width<innerWidth||q.height<innerHeight||!q.detail||!q.particles||
        q.reflectionReach<2820||q.mirrorW<Math.ceil(innerWidth/divisor)||q.mirrorH<Math.ceil(innerHeight/divisor)||
        q.mirrorSamples<4||q.samples<4)reduced++;
     const live=state.cars.filter(c=>c.hp>0).length;
     minLive=Math.min(minLive,live);active+=live;
    }
    keys.delete('w');keys.delete(' ');keys.delete('shift');
    const canvas=document.getElementById('road');
    return {intervals,low,initial,stale,boostFrames,beamFrames,reduced,minStorm,peakPressure,minLive,field:state.cars.length,active:active/intervals.length,mode,ok:!canvas.hidden&&!canvas.getContext('webgl2').isContextLost()};
   },{seconds,storm,boost});
   assert.deepEqual(errors,[]);assert.ok(sample.ok&&sample.mode==='playing',id+' renderer or match stopped');
   assert.equal(sample.field,n);
   const {intervals,low,active,initial,stale,boostFrames,beamFrames,reduced,minStorm,peakPressure,minLive}=sample;
   // Count lost 60 Hz refreshes separately from the mean. One 50 ms
   // interval costs two refreshes even when the rest of the run is smooth.
   const missed=intervals.reduce((sum,dt)=>sum+Math.max(0,Math.round(dt*60/1000)-1),0);
   const line={id,n,missed,stale,boostFrames,beamFrames,reduced,initial,minStorm,peakPressure,ms:stats(intervals),fps:+(1000*intervals.length/intervals.reduce((a,b)=>a+b)).toFixed(1),minScale:+low.toFixed(2),minLive,meanLive:+active.toFixed(1)};
   log.display.push(line);console.error(id,n,line.fps,'fps',line.ms.p95,'ms p95',missed,'missed',stale,'without redraw',reduced,'below full quality');
   if(process.env.LCR_SHOTS&&n===grids.at(-1))await page.screenshot({path:path.join(process.env.LCR_SHOTS,id+'.jpg'),quality:84});
  }
 }finally{await browser?.close();server.closeAllConnections();server.close();}
}
(async()=>{
 const log={runtime:process.version,storm,boost,highBeam,seconds,simulation:[],display:[]};
 for(const {id} of W.ARENAS)for(const n of grids)log.simulation.push(simulation(id,n));
 if(verify||process.argv.includes('--browser'))await rendered(log);
 console.log(JSON.stringify(log,null,2));
 if(verify&&log.display.some(q=>q.missed||q.stale||q.fps<59.9||q.reduced||
    (storm&&q.minStorm<.99)||(boost&&!q.boostFrames)||(highBeam&&!q.beamFrames))){
  console.error('60 FPS at full quality was not sustained for every sample.');
  process.exitCode=1;
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
