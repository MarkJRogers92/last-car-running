'use strict';
// Build 109: wind-driven smoke/steam/fireballs, arena-matched tire wakes and
// dry-road dust, flock-scatter audio hooks, and procedural ambient world audio.
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {setup,source,W,A}=require('./game-harness.cjs');
globalThis.LCRArenas??=A;globalThis.LCRHills??=require('../dist/hills.js');globalThis.LCRImpact??=require('../dist/impact.js');
const P=require('../dist/props.js'),Wild=require('../dist/wildlife.js'),Sound=require('../dist/sound.js');
const sheets=new Map(Sound.sheets);
const ARENAS=['mall','fossil','drivein','ironworks','suburbs','pier','airport'];

const full=id=>W.create(0,id,'explore','full');
const ground=(s,x,y)=>s.hills?.length?A.terrainAt(s,x,y).z:0;

// ------------------------------------------------ 1. wind-driven smoke/steam
test('trail, fireball and stackSteam drift with the arena wind and stop on reduced motion',()=>{
 const scene=source('scene3d.js');
 assert.match(scene,/let soft=false,windNow=/);
 assert.match(scene,/windNow=o\.reduce\?\{x:0,y:0,k:0\}:\(breeze\|\|\{/);
 assert.match(scene,/const ws=16\*windNow\.k,wx=windNow\.x\*ws,wy=windNow\.y\*ws;/);
 assert.match(scene,/colW=22\*windNow\.k,colX=windNow\.x\*colW,colY=windNow\.y\*colW;/);
 assert.match(scene,/tw=16\*windNow\.k,twX=windNow\.x\*tw,twY=windNow\.y\*tw;/);
 assert.match(scene,/function stackSteam[\s\S]{0,520}x\+ux\*drift-uy\*wob,y\+uy\*drift\+ux\*wob/);
 // Drive-In blows +x, Pier blows -x: verify trail smoke drifts opposite ways.
 const pier=Wild.wind(full('pier'),{storm:0},false),lot=Wild.wind(full('drivein'),{storm:0},false);
 assert.ok(lot.x>0&&pier.x<0,'Pier blows opposite to Drive-In');
 assert.ok(scene.includes('root.LCR3D={draw};'));
});

test('fireball and smoke draw cleanly without mutating simulation state',()=>{
 const runArena=(arenaId,reduce)=>{
  const s=full(arenaId);s.pickups=[];
  const puffs=[];
  const road={
   begin:()=>({films:()=>true,body(){},face(){},add(){},line(){},glow(){},shadow(){},lamp(){},car(){},veil(){},puff(...a){puffs.push(a);},halo(){},shade(){},loose(){},scenery(){},finish(){},panel(){},item(){},headlights(){},tail(){},lay(){}}),
   syncAssets(){}
  };
  const box={globalThis:null,window:null,document:{createElement:()=>({width:0,height:0,getContext:()=>({fillRect(){},clearRect(){},save(){},restore(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){},stroke(){},translate(){},rotate(){},scale(){},setTransform(){},createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}}),measureText:()=>({width:10}),fillText(){},arc(){},ellipse(){},rect(){},clip(){},drawImage(){},setLineDash(){},quadraticCurveTo(){},bezierCurveTo(){}})})},LCRWorld:W,LCRArenas:A,LCRHills:globalThis.LCRHills,LCRImpact:globalThis.LCRImpact,LCRProps:P,LCRWild:Wild,LCRStreets:{draw(){}},LCRRoad:road};
  box.globalThis=box;box.window=box;
  vm.runInNewContext(source('scene3d.js'),box);
  const ctx=box.document.createElement().getContext('2d');
  const bx=s.cars[0].x+80,by=s.cars[0].y,bz=ground(s,bx,by)+16;
  const flashes=[{type:'blast',x:bx,y:by,z:bz,time:s.time,life:.72}];
  s.cars[0].hp=60;s.cars[0].burning=1;s.time+=1.2;
  const orig=JSON.stringify(s);
  box.LCR3D.draw(ctx,s,{w:640,h:360,dt:1/60,mode:'playing',flashes,calm:false,reduce});
  assert.equal(JSON.stringify(s),orig);
  assert.ok(puffs.length>0);
  for(const p of puffs)for(const n of p)if(typeof n==='number')assert.ok(Number.isFinite(n),'finite puff arg');
  return {bx,by,puffs};
 };
 const pier=runArena('pier',false),lot=runArena('drivein',false);
 runArena('pier',true);
 // High rising smoke column puffs (kind=1) drift downwind: -x on Pier, +x on Drive-In.
 const colMean=r=>{
  const high=r.puffs.filter(p=>p[0]===1&&p[4]>45);
  assert.ok(high.length>0,'expected rising column puffs');
  return high.reduce((sum,p)=>sum+(p[2]-r.bx),0)/high.length;
 };
 assert.ok(colMean(pier)<0,'Pier smoke drifts -x, got '+colMean(pier));
 assert.ok(colMean(lot)>0,'Drive-In smoke drifts +x, got '+colMean(lot));
});

// ------------------------------------------- 2. arena-matched tire wakes
test('tire wakes use distinct arena palettes, dry-road dust and downwind drift',()=>{
 const scene=source('scene3d.js');
 const block=scene.match(/const WAKE_LOOK=\{[\s\S]*?\};/);
 assert.ok(block,'WAKE_LOOK table present');
 const look=vm.runInNewContext('('+block[0].slice('const WAKE_LOOK='.length,-1)+')');
 for(const id of ARENAS){
  assert.ok(look[id],id+' missing from WAKE_LOOK');
  assert.equal(look[id].dirt.length,4,id+' dirt tuple');
  assert.equal(look[id].road.length,3,id+' road tuple');
  assert.equal(look[id].wet.length,3,id+' wet rgb');
  assert.equal(look[id].slide.length,2,id+' slide tuple');
 }
 // Drive-In sand is warmer (more red than blue); Fossil Falls mud is darker; Suburbs grass is greener.
 assert.ok(look.drivein.dirt[0][0]>look.drivein.dirt[0][2]+.3);
 assert.ok(look.fossil.dirt[0][0]<look.drivein.dirt[0][0]-.3);
 assert.ok(look.suburbs.dirt[0][1]>look.suburbs.dirt[0][0]);
 // Pier wet spray is brighter than inland arenas.
 assert.ok(look.pier.wet[0]>=look.mall.wet[0]&&look.pier.wet[1]>=look.mall.wet[1]);
 // Dry-road dust is enabled on sandy/gritty arenas and off at mall/suburbs/pier.
 for(const id of ['drivein','ironworks','airport','fossil'])assert.ok(look[id].road[0]>0,id+' has road dust');
 for(const id of ['mall','suburbs','pier'])assert.equal(look[id].road[0],0,id+' clean road');
 // Backward-compatible m.surface plus m.kind, dry-road dust skips skid marks and throttles on fxLevel.
 assert.match(scene,/m\.kind=c\.surface==='grass'\?'grass':'dirt';return m\.surface='dirt'/);
 assert.match(scene,/const roadDust=c\.deck<0&&!wet&&!loose&&!sliding&&speed>135/);
 assert.match(scene,/if\(dist>\(roadDust\?340:560-fxLevel\*130\)\|\|roadDust&&fxLevel>0\)return;/);
 assert.match(scene,/wdx=windNow\.x\*26\*windNow\.k/);
});

// ------------------------------------------------ 3. flock scatter audio hook
test('LCRWild.scatters records each startled flock once, drains on read and keeps state pure',()=>{
 const s=full('pier'),before=JSON.stringify(s);
 const homes=Wild.homes(s);assert.ok(homes.length>0);
 const f=homes[0];
 const kit={s,me:s.cars[0],cam:{x:f.x,y:f.y,z:60},F:[1,0],R:[0,1],time:0,quiet:false,calm:false,plain:false,visible:()=>true,floor:(x,y)=>ground(s,x,y),face(){},puff(){},shade(){}};
 // Startle with a car right next to the first flock.
 s.cars[0].x=f.x;s.cars[0].y=f.y;s.cars[0].vx=220;s.cars[0].vy=0;s.cars[0].z=ground(s,f.x,f.y);
 const withCar=JSON.stringify(s);
 const out=[];
 for(let i=0;i<60;i++){s.time+=1/60;kit.time=s.time;Wild.draw(kit,{air:Wild.wind(s,{storm:0},false),wx:{wet:0,storm:0},sunny:true,light:true,flashes:[]});out.push(...Wild.scatters(s));}
 assert.equal(out.length,1,'one scatter event for the flock');
 assert.equal(out[0].kind,f.kind);
 assert.ok(Number.isFinite(out[0].x)&&Number.isFinite(out[0].y));
 assert.deepEqual(Wild.scatters(s),[],'drained on read');
 s.time=0;assert.equal(JSON.stringify(s),withCar,'simulation state untouched');
 void before;
});

// ---------------------------------------- 4. procedural ambient & wildlife audio
test('new ambient loops are seamless, finite and preserve the flap sheet seed',()=>{
 // Flap must remain at its existing seed (tests/build66.test.cjs).
 assert.equal(sheets.get('flap'),131);
 for(const name of ['windBed','rainBed','surfBed','nightBed','humBed']){
  assert.ok(sheets.has(name),name+' missing from sheets');
  const [L,R]=Sound.paint(name,sheets.get(name));
  assert.equal(L.length,R.length);
  assert.ok(L.length>Sound.RATE*3,name+' loop length');
  for(const ch of [L,R]){
   let energy=0;
   for(let i=0;i<ch.length;i++){assert.ok(Number.isFinite(ch[i]),name+' non-finite');energy+=ch[i]*ch[i];}
   assert.ok(Math.sqrt(energy/ch.length)>.005,name+' audible energy');
   // Crossfade joins ends smoothly without a hard step.
   assert.ok(Math.abs(ch[0]-ch[ch.length-1])<.35,name+' seam jump');
  }
 }
});

test('wildlife one-shots exist in cues/voices/sheets/reach and sit quieter than gunfire',()=>{
 const rmsPeak=(kind,vol)=>{
  const [L,R]=Sound.paint(kind,sheets.get(kind)),w=Sound.RATE/10;let best=0;
  for(let a=0;a<L.length;a+=w/4){let sum=0;for(let i=a;i<Math.min(L.length,a+w);i++)sum+=L[i]**2+R[i]**2;best=Math.max(best,sum/w);}
  return 10*Math.log10(best)+20*Math.log10(vol);
 };
 const fireDb=rmsPeak(Sound.voices.fire[0],Sound.voices.fire[2]);
 for(const name of ['wings','gull','crow','bird','hawk']){
  assert.ok(Sound.cues[name],name+' cue');
  assert.ok(Sound.voices[name],name+' voice');
  assert.ok(sheets.has(name),name+' sheet');
  assert.ok(Sound.reach[name]>0,name+' reach');
  const [,speed,vol]=Sound.voices[name];
  assert.ok(speed>.5&&speed<2&&vol>.1&&vol<1,name+' voice bounds');
  const db=rmsPeak(name,vol);
  assert.ok(db<fireDb-1,name+' '+db.toFixed(1)+' vs fire '+fireDb.toFixed(1));
 }
});

function ambientRig(){
 const sources=[],filters=[],gains=[],oscStarts=[];
 let count=0,inst;
 const param=v=>({value:v,setValueAtTime(x){this.value=x;},setTargetAtTime(x){this.value=x;},exponentialRampToValueAtTime(x){this.value=x;},cancelScheduledValues(){}});
 class Context{
  constructor(){inst=this;count++;this.currentTime=1;this.state='running';this.sampleRate=32000;this.destination={};}
  createGain(){const g={gain:param(0),connect(){}};gains.push(g);return g;}
  createOscillator(){return {frequency:param(0),connect(){},start(){oscStarts.push(1);},stop(){}};}
  createBiquadFilter(){const f={type:'lowpass',Q:param(1),frequency:param(1000),connect(){}};filters.push(f);return f;}
  createStereoPanner(){return {pan:param(0),connect(){}};}
  createBuffer(ch,len){const data=Array.from({length:ch},()=>new Float32Array(len));return {duration:len/32000,getChannelData:i=>data[i]};}
  createBufferSource(){const s={buffer:null,loop:false,connect(){},start(){s.started=true;sources.push(s);},stop(){s.stopped=true;}};return s;}
  resume(){return Promise.resolve();}
 }
 return {Context,sources,filters,gains,oscStarts,count:()=>count,tick:dt=>{inst.currentTime+=dt;}};
}

test('ambient stays silent before opt-in, starts lazily, muffles under shelter and fades on mute',async()=>{
 const r=ambientRig(),audio=Sound.create(r.Context);
 audio.ambient({wind:.8,rain:.5,shelter:0});
 assert.equal(r.count(),0,'no AudioContext before opt-in');
 assert.equal(await audio.toggle(),true);
 assert.equal(r.oscStarts.length,1,'exactly one engine oscillator');
 // Let idle callbacks compose painted beds by replacing idle scheduling inside a sandboxed Sound.
 const box={setTimeout:fn=>fn(),Math,Float32Array,Map,Set,Object,Number,Promise,Error};
 box.globalThis=box;
 vm.runInNewContext(source('sound.js'),box);
 const r2=ambientRig(),a2=box.LCRAudio.create(r2.Context);
 await a2.toggle();
 const loopsAfterToggle=r2.sources.filter(s=>s.loop).length;
 assert.equal(loopsAfterToggle,1,'only tire noise loop starts on toggle');
 a2.ambient({wind:.8,rain:.6,surf:.5,night:.4,hum:.3,shelter:0,surfPan:.4});
 assert.equal(r2.oscStarts.length,1,'still exactly one oscillator');
 assert.equal(r2.sources.filter(s=>s.loop).length,6,'5 ambient loops started lazily');
 const ambLp=r2.filters.find(f=>f.type==='lowpass'&&f.frequency.value>5000);
 assert.ok(ambLp,'open-air lowpass cutoff > 5000 Hz');
 const windG=r2.gains.find(g=>Math.abs(g.gain.value-(.035+.145*.8))<.001);
 assert.ok(windG,'wind gain matches target');
 r2.tick(.1);
 a2.ambient({wind:.8,rain:.6,surf:.5,night:.4,hum:.3,shelter:1,surfPan:.4});
 assert.ok(ambLp.frequency.value<700,'shelter muffles ambient cutoff: '+ambLp.frequency.value);
 assert.ok(windG.gain.value<(.035+.145*.8)*.55,'shelter attenuates wind gain');
 a2.engine(0,false,0);
 assert.equal(windG.gain.value,0,'flush fades ambient wind gain to 0');
});

// --------------------------------------------------- 5. game.js integration
test('worldSound drives ambient with shelter flag and plays spatialized flock scatters safely',()=>{
 const calls={amb:[],fx:[]};
 const audio={enabled:true,musicEnabled:false,engine(){},fire(){},turbine(){},effect(...a){calls.fx.push(a);},ambient(o){calls.amb.push(o);}};
 const q=setup({audio});q.go();q.id('start').onclick();q.run('skipIntro()');q.go(2);
 assert.ok(calls.amb.length>0,'ambient called during play');
 const last=calls.amb.at(-1);
 assert.ok(Number.isFinite(last.wind)&&Number.isFinite(last.rain)&&Number.isFinite(last.shelter));
 // Verify shim without ambient() still runs without throwing.
 const q2=setup({audio:{enabled:true,musicEnabled:false,engine(){},fire(){},effect(){}}});
 q2.go();q2.id('start').onclick();q2.run('skipIntro()');q2.go(2);
 // Verify scatter hook triggers wings + species call.
 calls.fx.length=0;
 q.run("window.LCRWild={wind:()=>({x:1,y:0,k:.8}),scatters:()=>[{x:state.cars[0].x+120,y:state.cars[0].y,kind:'gull'}]};worldSound()");
 assert.deepEqual(calls.fx.slice(0,2).map(a=>a[0]),['wings','gull']);
 assert.ok(calls.fx[0][2]>0&&calls.fx[0][2]<1);
 assert.ok(calls.fx[1][2]>0&&calls.fx[1][2]<1);
});
