'use strict';
// Build 94: Redeye Airport. Its jets, its exhaust, its landing and its sounds.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {setup,source,W}=require('./game-harness.cjs');
const A=require('../dist/arenas.js'),S=require('../dist/shows.js'),F=require('../dist/airfield.js'),G=require('../dist/signal.js');
const field=(mode='classic',round=0,car=0)=>W.create(car,'airport',mode,'full',round);
const jets=s=>s.hazards.filter(h=>h.kind==='jet');
const solid=p=>p.kind==='wall'||p.kind==='fountain';
// Holds everything but the player still, far from the runway.
function alone(mode){const s=field(mode);s.cars=s.cars.slice(0,1);s.pickups=[];s.night=s.shows=s.air=null;s.cars[0].safeUntil=0;return s;}
// The first jet, `u` along its nose and `v` out to its left wing.
const beside=(h,u,v)=>({x:h.x+Math.cos(h.a)*u-Math.sin(h.a)*v,y:h.y+Math.sin(h.a)*u+Math.cos(h.a)*v});

// ----------------------------------------------------------------- the place
test('every start, supply, ramp and portal at the airport is clear and can be driven to',()=>{
 for(let round=0;round<3;round++){
  const s=field('classic',round);assert.equal(s.mapName,'Redeye Airport');
  for(const c of s.cars)assert.ok(A.passable(s,c,c,18),'start '+[c.x,c.y]);
  assert.equal(s.pads.length,8);
  for(const q of [...s.pickups,...s.portals,...s.pads]){
   assert.ok(s.props.every(p=>A.boxDistance(q.x,q.y,p)>=34),[q.x,q.y,q.kind]+' is clear');
   assert.ok(A.path(s,s.cars[0],q).length,[q.x,q.y,q.kind]+' can be reached');
  }
 }
});

test('the baggage doors open the terminals from end to end',()=>{
 const s=field(),gates=s.props.filter(p=>p.feature==='shutter');
 assert.deepEqual(gates.map(p=>p.name).sort(),['FREIGHT 4','HANGAR 9','TERMINAL B','TERMINAL C']);
 for(const p of gates){
  const x=p.x+p.w/2,y=p.y+p.h/2,a=p.across?{x,y:y-330}:{x:x-330,y},b=p.across?{x,y:y+330}:{x:x+330,y};
  W.hitProp(s,p,1000,1,0);assert.ok(p.broken,p.name);assert.ok(A.passable(s,a,b,24),p.name+' is a way through');
 }
});

test('nothing solid stands where the jets taxi',()=>{
 const s=field(),near=s.props.filter(p=>solid(p)&&p.x<4400&&p.x+p.w>-3500&&p.y+p.h>1600);
 for(let t=0;t<F.lap;t+=.4){
  const h=F.pose(t);
  for(let u=-F.SIZE.half;u<=F.SIZE.half;u+=45){
   const q=beside(h,u,0);
   for(const p of near)assert.ok(A.boxDistance(q.x,q.y,p)>F.SIZE.body,`${p.name||p.style||p.kind} is in the way at ${t.toFixed(1)} s`);
  }
 }
});

test('the sign on the garage board has room for what it says',()=>{
 const brief=id=>source('index.html').match(new RegExp('id="'+id+'Brief"[^>]*>([^<]+)<'))[1];
 assert.ok(brief('airport').length<=brief('pier').length,'no longer than the longest that fits on two lines');
 // A rival waits beside the car on show here. Its shadow stays out of the picture with it.
 assert.match(source('roadgl.js'),/const visibleCar=[^\n]*\(i===0\|\|mode!=='garage'\)/);
});

// ------------------------------------------------------------------ the jets
test('where a jet is depends on the clock and on nothing else',()=>{
 let was=F.pose(0),fast=0;
 for(let t=1/60;t<F.lap*1.1;t+=1/60){
  const q=F.pose(t),d=Math.hypot(q.x-was.x,q.y-was.y);
  assert.ok(d<8,'no jumps');assert.ok(Math.abs(Math.atan2(Math.sin(q.a-was.a),Math.cos(q.a-was.a)))<.02,'no sudden turns');
  assert.ok(q.power>=0&&q.power<=1);fast=Math.max(fast,q.v);was=q;
 }
 assert.ok(fast>400,'it opens up on the runway');
 const a=F.pose(12.34,.5),b=F.pose(12.34+F.lap*3,.5);assert.ok(Math.hypot(a.x-b.x,a.y-b.y)<.01,'every lap is the same');
 for(let t=0;t<F.lap;t+=.5){const p=F.pose(t,0),q=F.pose(t,.5);assert.ok(Math.hypot(p.x-q.x,p.y-q.y)>800,'the two keep apart');}
 // A car parked on the nose changes the car, not the jet.
 const free=alone(),held=alone(),c=held.cars[0];
 for(const s of [free,held])s.time=20;
 for(let i=0;i<60;i++){
  const at=beside(jets(held)[0],F.SIZE.half,0);if(jets(held)[0].v)Object.assign(c,at,{vx:0,vy:0});
  Object.assign(free.cars[0],{x:-1800,y:-1400});W.step(free,{},1/60);W.step(held,{},1/60);
 }
 assert.deepEqual([jets(free)[0].x,jets(free)[0].y],[jets(held)[0].x,jets(held)[0].y]);
 assert.ok(c.hp<free.cars[0].hp);
});

test('the exhaust throws a car away from the engines, and only from behind',()=>{
 const run=(u,v,mode)=>{
  const s=alone(mode),c=s.cars[0];s.time=48;F.place(jets(s)[0],48);
  const h=jets(s)[0];Object.assign(c,beside(h,u,v),{vx:0,vy:0});
  const hp=c.hp,kinds=new Set();for(let i=0;i<20;i++){W.step(s,{},1/60);s.events.forEach(e=>kinds.add(e.type));}
  return {back:-(c.vx*Math.cos(h.a)+c.vy*Math.sin(h.a)),lost:hp-c.hp,blown:kinds.has('jetblast'),up:c.z};
 };
 const behind=run(-420,60);
 assert.ok(behind.back>250,'thrown back, '+behind.back);assert.ok(behind.blown);assert.ok(behind.lost>=4&&behind.lost<=12,'a scare more than a wound');assert.ok(behind.up>0,'off its wheels');
 for(const [u,v] of [[-420,330],[420,60],[-1100,0]]){const q=run(u,v);assert.ok(!q.blown&&q.lost===0,'nothing at '+[u,v]);}
 const look=run(-420,60,'explore');assert.ok(look.blown);assert.equal(look.lost,0,'Explore never hurts');
});

test('a pass between the engine and the body pays, once, and the body never does',()=>{
 const s=alone(),h=jets(s)[0],c=s.cars[0];s.time=12;F.place(h,12);
 const gap=(F.SIZE.inner+F.SIZE.reach)/2;
 assert.ok(F.underWing(h,...Object.values(beside(h,0,gap)))&&F.underWing(h,...Object.values(beside(h,0,-gap))));
 assert.ok(!F.touch(h,...Object.values(beside(h,0,gap)),20),'a car fits');
 for(let v=0;v<40;v+=8)assert.ok(F.touch(h,...Object.values(beside(h,0,v)),20),'the body is solid');
 c.boost=10;let paid=0;
 for(let i=0;i<30;i++){Object.assign(c,beside(h,-10,gap),{vx:Math.cos(h.a)*320,vy:Math.sin(h.a)*320,z:0});s.events=[];W.step(s,{},1/60);paid+=s.events.filter(e=>e.type==='draft').length;}
 assert.equal(paid,1);assert.ok(c.boost>50);assert.equal(c.breaker,true,'and a Breaker');
 // The warning line says the same three things.
 const say=(u,v,vx=0,vy=0)=>F.cue(h,{...beside(h,u,v),vx,vy,z:0,deck:-1});
 assert.match(say(0,gap,Math.cos(h.a)*300,Math.sin(h.a)*300),/UNDER THE WING/);
 assert.match(say(F.SIZE.half+60,0),/GIVE WAY/);assert.equal(say(0,900),'');
});

test('a plane thins out whenever any part of it stands between the camera and the car',()=>{
 const root={};root.window=root;vm.runInNewContext(source('landmark-meshes.js'),root);
 const m=root.LCRMeshes.airliner.v,q={x:0,y:0,z:0,a:0};
 for(let i=0;i<m.length;i+=3){const [u,v,h]=[m[i]*.6,m[i+1]*.6,m[i+2]*.6];if(h>18&&h<106)assert.ok(F.within(q,u,v,h,8),'the outline covers '+[u,v,h].map(Math.round));}
 // From behind the car, over its roof, to its sills.
 const seen=(u,v,a,z=0,k=1)=>F.screens({x:0,y:0,z,a:0,k},[u-Math.cos(a)*125,v-Math.sin(a)*125,76],[u,v,6]);
 assert.ok(seen(110,170,0),'leaving from under a wing');assert.ok(seen(-20,250,Math.PI/2),'past the tip');assert.ok(seen(60,90,Math.PI/2),'over the body');
 assert.ok(!seen(-40,170,0),'the wing is still ahead');assert.ok(!seen(0,420,0),'well clear');assert.ok(!seen(110,170,0,300),'one coming in high overhead');
 const scene=source('scene3d.js');assert.match(scene,/p\.mesh==='airliner'\)return screened/);assert.match(source('streets.js'),/mesh==='airliner'&&obstructs\(item\)/);
});

test('bots keep off the runway when a jet has it, and still fight there',()=>{
 const s=field('classic',1);let hits=0,moved=0;
 for(let i=0;i<60*50;i++){s.events=[];W.step(s,{},1/60);hits+=s.events.filter(e=>e.type==='jetblast').length;moved=Math.max(moved,...s.cars.slice(1).map(c=>Math.hypot(c.vx,c.vy)));}
 assert.ok(moved>250);assert.ok(hits<60,'not thrown about all match: '+hits);
});

test('a rival who backs away from the same wedged wreck twice goes round it',()=>{
 const s=field('classic',2,5);W.setupMatch(s,6,0,true);s.night=s.shows=s.air=null;s.hazards=[];
 // A tow truck lies against the corner of a wall, on the van's line to a repair.
 const van=s.cars.find(c=>c.type===2),truck=s.cars.find(c=>c.type===1);assert.ok(van&&truck);
 for(const c of s.cars)if(c!==van&&c.id)c.hp=0;
 Object.assign(s.cars[0],{x:-1668,y:2619,vx:0,vy:0,safeUntil:1e9});
 Object.assign(van,{x:4188,y:-153,a:1.96,vx:0,vy:0,hp:27});
 s.hulks=[{id:truck.id,type:1,spec:truck.spec,x:4123.5,y:-70.4,a:1.92,roadZ:0,deck:-1,z:0,maxHp:135,doorSide:1,hp:0,born:0,vx:0,vy:0,fuel:17,spin:0}];
 let t=0;while(van.y<40&&t<20){s.events=[];van.hp=27;W.step(s,{},1/60);t+=1/60;}
 assert.ok(t<12,'past it in '+t.toFixed(1)+' s');
});

// ------------------------------------------------------------- the big scenes
test('the emergency landing warns, picks a road with no jet on it, touches down and leaves',()=>{
 for(const t of [5,21,38]){
  const s=field(),events=[],p=s.cars[0];s.time=t;
  s.shows=S.setup(12);s.shows.next=0;for(const h of jets(s))F.place(h,t);
  const api={event:(...a)=>{events.push(a);s.events.push({type:a[0]});},floor:()=>0,strike(){},smash(){},fling(){}};
  S.step(s,1/60,api);const q=s.show;assert.equal(q.kind,'landing');assert.equal(q.at-q.from,4.5);
  const marks=[];S.mark(s,(...a)=>marks.push(a));assert.ok(marks.length>10,'the strip is marked');
  s.time=q.at;Object.assign(p,{x:-3300,y:-2300});let last=null,high=0;
  while(s.show&&s.time<q.until+1){
   S.step(s,1/60,api);high=Math.max(high,q.z);
   for(const h of jets(s)){F.place(h,s.time);if(s.show)assert.ok(Math.hypot(h.x-q.x,h.y-q.y)>500,'clear of the taxiing jets');}
   last=[q.x,q.y];s.time+=1/60;
  }
  assert.ok(high>60,'it comes down from the sky');assert.equal(events.filter(e=>e[0]==='touchdown').length,1);assert.equal(events.at(-1)[0],'showEnd');
  assert.ok(last.every(Number.isFinite));
 }
});

test('a finished first match at the airport counts as the first, and the bus moves on',()=>{
 const book=G.read(),spots=new Set();
 for(let n=0;n<3;n++){
  const s=field();W.setupMatch(s,6,0,true,undefined,undefined,G.guest(book,0));G.begin(s,book,0);
  assert.equal(!!s.air.first,n===0);spots.add([s.air.bus.x,s.air.bus.y].join());
  G.finish(s,book,false,null);
 }
 assert.equal(spots.size,3);assert.equal(book.away,3);
 assert.equal(G.total(book),0,'no seventh tape');assert.equal(book.found.length,6);
 assert.equal(G.read(JSON.parse(JSON.stringify(book))).away,3);assert.equal(G.read({away:-4}).away,0);
});

// ----------------------------------------------------------- files and sounds
function visit(){
 const canvas={addEventListener(){},getContext:()=>null},tags=[];
 const root={console,setTimeout,WebGL2RenderingContext:function(){},dispatchEvent(){},Event:class{},LCRMaterials:{},LCREffects:{},LCRPropModels:{},LCRYardModels:{},LCRCars:[{}],
  document:{getElementById:()=>canvas,createElement:()=>({}),head:{append:t=>tags.push(t)}}};
 root.window=root;vm.runInNewContext(source('sky.js')+source('roadgl.js'),root);
 return {root,tags,road:root.LCRRoad};
}
test('only the airport sends for its own models, once, and a lost file holds nothing up',()=>{
 const v=visit(),cars=[{type:0}];
 for(const {id} of W.ARENAS)if(id!=='airport')assert.equal(v.road.waiting({full:true,arena:id,cars}),false,id);
 assert.equal(v.road.waiting({arena:'airport',cars}),false,'nor does its small map');assert.equal(v.tags.length,0);
 const s={full:true,arena:'airport',cars};
 assert.equal(v.road.waiting(s),true);v.road.waiting(s);v.road.progress(s);
 assert.deepEqual(v.tags.map(t=>t.src),['airport-models.js?v=96']);
 v.tags[0].onerror();assert.equal(v.road.waiting(s),false);
});

function band(){
 const played=[],loops=[];
 const param=()=>({value:0,setValueAtTime(v){this.value=v;},setTargetAtTime(v){this.value=v;},exponentialRampToValueAtTime(){},linearRampToValueAtTime(){},cancelScheduledValues(){}});
 const node=o=>({connect(){},disconnect(){},gain:param(),frequency:param(),detune:param(),Q:param(),pan:param(),playbackRate:param(),delayTime:param(),threshold:param(),knee:param(),ratio:param(),attack:param(),release:param(),stop(){},...o});
 class Context{
  constructor(){this.state='running';this.currentTime=1;this.sampleRate=32000;this.destination={};}
  resume(){return Promise.resolve();}suspend(){return Promise.resolve();}
  createBuffer(c,n){return {length:n,duration:n/32000,getChannelData:()=>new Float32Array(n),copyToChannel(){}};}
  createBufferSource(){const s=node({start(){played.push(s.buffer?.key);if(s.loop)loops.push(s);}});return s;}
  decodeAudioData(b){return Promise.resolve({key:b.key,duration:5.7,length:5.7*32000});}
 }
 for(const k of ['Gain','Oscillator','BiquadFilter','StereoPanner','DynamicsCompressor','WaveShaper','Delay','ChannelMerger','ChannelSplitter','Convolver'])Context.prototype['create'+k]=()=>node({start(){}});
 const asked=[],box={console,setTimeout:()=>0,clearTimeout(){},Float32Array,Math,fetch:u=>{asked.push(u);return Promise.resolve({ok:true,arrayBuffer:()=>Promise.resolve({key:u.split('?')[0]})});}};
 vm.runInNewContext(source('sound.js'),box);
 return {a:box.LCRAudio.create(Context),played,loops,asked,api:box.LCRAudio};
}
const settle=()=>new Promise(r=>setImmediate(()=>setImmediate(()=>setImmediate(r))));
test('the jets, the landing and the welcome have recordings, and one loop follows the nearest jet',async()=>{
 const b=band();b.a.setArena('airport');await b.a.toggle();await settle();await settle();
 for(const f of ['fm/sfx-landing.mp3','fm/sfx-jetblast.mp3','fm/sfx-touchdown.mp3','fm/sfx-turbine.mp3','audio/vo-redeye.mp3','audio/vo-mayday.mp3','audio/vo-engines.mp3']){
  assert.ok(b.asked.some(u=>u.startsWith(f)),f);assert.ok(fs.statSync(path.join(__dirname,'../dist',f)).size>4000,f);
 }
 for(const [cue,file] of [['landing','fm/sfx-landing.mp3'],['jetblast','fm/sfx-jetblast.mp3'],['touchdown','fm/sfx-touchdown.mp3']]){b.played.length=0;b.a.effect(cue);assert.deepEqual(b.played,[file],cue);}
 b.a.turbine(0);assert.equal(b.loops.filter(l=>l.buffer.key==='fm/sfx-turbine.mp3').length,0,'silent until a jet is near');
 const [loop]=(b.a.turbine(.6,.3,1),b.loops.filter(l=>l.buffer.key==='fm/sfx-turbine.mp3'));
 assert.ok(loop&&loop.loop&&loop.loopStart>0&&loop.loopEnd<loop.buffer.duration);
 const mall=band();mall.a.setArena('mall');await mall.a.toggle();await settle();
 assert.ok(!mall.asked.some(u=>/turbine|jetblast|redeye/.test(u)),'nobody else downloads them');
});

test('the airport greets you, calls the landing and tells you off for the engines once a match',()=>{
 const said=[],heard=[],hum=[];
 const q=setup({audio:{enabled:true,voice:k=>{said.push(k);},effect:k=>heard.push(k),engine(){},fire(){},turbine:(...a)=>hum.push(a)}});q.go();
 q.id('airportArena').onclick();q.go(2);q.id('start').onclick();q.run('skipIntro();release()');
 assert.ok(said.includes('redeye'));assert.ok(!said.includes('start'));
 q.go(3);assert.ok(hum.length&&hum.at(-1).every(Number.isFinite));
 const jet=q.run('Object.assign(state.hazards.find(h=>h.kind==="jet"),{})');
 q.run('state.time=30');q.go(1);q.run('{const h=state.hazards.find(h=>h.kind==="jet"),p=state.cars[0];p.x=h.x;p.y=h.y+300;}');
 assert.ok(jet);q.run('jetSound()');assert.ok(hum.at(-1)[0]>.2,'loud beside one');
});
