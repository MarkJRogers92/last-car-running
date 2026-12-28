'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const W=require('../dist/world.js'),A=require('../dist/arenas.js'),slabs=require('./slabs.cjs');

const root=path.resolve(__dirname,'..');
const drive=(s,n,cmd)=>{for(let i=0;i<n;i++)W.step(s,cmd,1/60);};
const solo=s=>{const p=s.cars[0];s.cars=[p];return p;};
const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const remaining=s=>s.props.filter(q=>!q.broken&&q.kind!=='crate'&&q.kind!=='kiosk'&&q.kind!=='gate'&&q.kind!=='scenery');

function suburbs(choice=0,round=0){
 return slabs(W.create(choice,'suburbs','hillcrest','full',round));
}

test('terrainAt handles flat ground, plateaus and sloped ramps cleanly',()=>{
 const flat=W.create(0,'mall','lost-property','full');
 assert.deepEqual(A.terrainAt(flat,500,500),{z:0,gx:0,gy:0,hill:null});
 const s=suburbs();
 assert.ok(s.hills.length>=6);
 // Valley floor
 assert.equal(A.terrainAt(s,-1900,465).z,0);
 // Elmwood Terrace plateau (z=95)
 assert.equal(A.terrainAt(s,-1500,-1200).z,95);
 // Hillcrest Overlook summit plateau (z=185)
 assert.equal(A.terrainAt(s,2500,-1500).z,185);
 // Carnival Bluff plateau (z=110)
 assert.equal(A.terrainAt(s,-2000,2200).z,110);
 // Mid-point of South Elmwood slope (axis y: -620 -> -20, z: 95 -> 0)
 const mid=A.terrainAt(s,-1950,-320);
 assert.ok(Math.abs(mid.z-47.5)<1,'mid slope z='+mid.z);
 assert.ok(mid.gy<0,'slope descends south');
 assert.equal(mid.gx,0);
});

test('driving smoothly up a sloped hill road updates z, roadZ and grade',()=>{
 const s=suburbs(),p=solo(s);
 // Start at bottom of Elmwood south ramp (x=-1950, y=-10, facing north -PI/2)
 Object.assign(p,{x:-1950,y:-10,a:-Math.PI/2,vx:0,vy:-220,z:0,roadZ:0,airVz:0,deck:-1});
 let maxZ=0,sawGrade=false;
 for(let i=0;i<240;i++){
  W.step(s,{gas:1},1/60);
  maxZ=Math.max(maxZ,p.z);
  if(Math.abs(p.grade)>0.05)sawGrade=true;
 }
 assert.ok(sawGrade,'Expected non-zero grade while climbing');
 assert.ok(maxZ>=94,'Expected car to reach Elmwood Terrace z=95, got '+maxZ);
 assert.equal(Math.round(p.z),95);
 assert.equal(Math.round(p.roadZ),95);
});

test('cliff retaining wall blocks climbing from below without teleporting up',()=>{
 const s=suburbs(),p=solo(s);
 // Drive north from valley into sheer Elmwood south cliff at x=-1000, y=-600 (no ramp)
 Object.assign(p,{x:-1000,y:-550,a:-Math.PI/2,vx:0,vy:-260,z:0,roadZ:0,airVz:0,deck:-1});
 drive(s,60,{gas:1});
 assert.ok(p.y>-605,'Car should be blocked by cliff wall, y='+p.y);
 assert.equal(p.z,0);
});

test('driving off Hillcrest Overlook cliff launches airborne, lands cleanly and grants Breaker bigair',()=>{
 const s=suburbs(),p=solo(s);
 // Drive south off Hillcrest Overlook sheer edge (y=-750, z=185 -> z=0)
 Object.assign(p,{x:2200,y:-790,a:Math.PI/2,vx:0,vy:300,z:185,roadZ:185,airVz:0,deck:-1,breaker:false});
 let sawAir=false;
 for(let i=0;i<120;i++){
  W.step(s,{gas:1},1/60);
  if(p.airVz!==0)sawAir=true;
 }
 assert.ok(sawAir,'Expected airborne launch off cliff');
 assert.equal(p.z,0);
 assert.equal(p.airVz,0);
 assert.ok(s.events.some(e=>e.type==='launch'),'Expected launch event');
 assert.ok(s.events.some(e=>e.type==='land'),'Expected land event');
 assert.ok(s.events.some(e=>e.type==='bigair'),'Expected bigair event');
 assert.equal(p.breaker,true,'Expected Breaker charged by bigair drop');
});

test('Hillcrest Suburbs full arena satisfies all layout, reachability, start and landmark invariants',()=>{
 const s=suburbs(),b=W.bounds(s),p=s.cars[0];
 assert.equal(s.full,true);
 assert.ok(b.width>=7000&&b.height>=5000);
 assert.ok(s.districts.length>=10);
 assert.ok(s.pickups.length>=55);
 assert.ok(s.structures.length>=4);
 assert.equal(s.pads.length,8);
 assert.equal(new Set(s.starts.map(line=>line[0].join())).size,3);
 for(const [n,spots] of s.starts.entries()){
  const r=suburbs(3,n);
  assert.deepEqual(r.cars.map(c=>[c.x,c.y,c.a]),spots);
  for(const c of r.cars){
   assert.ok(r.props.every(q=>A.boxDistance(c.x,c.y,q)>40),'Chassis overlaps at start '+n+' / '+c.id);
   assert.ok(Math.min(...r.cars.filter(t=>t!==c).map(t=>d(t,c)))>432);
  }
 }
 for(const q of [...s.pickups,...s.portals,...s.pads]){
  const desc=[q.x,q.y,q.kind||'pad/portal','z='+(q.z||0)].join(' ');
  assert.ok(q.x>b.left+40&&q.x<b.right-40&&q.y>b.top+40&&q.y<b.bottom-40,desc);
  assert.ok(s.props.every(r=>A.boxDistance(q.x,q.y,r)>=34),desc);
  const route=A.path(s,p,q);
  assert.ok(route.length,'No path to '+desc);
  assert.equal(route.at(-1),q);
 }
 // Verify roads clear permanent walls on the same elevation tier
 const solids=remaining(s).filter(q=>q.style!=='ramp');
 for(const {pts,width} of s.roads)for(let i=0;i<pts.length-2;i+=2){
  const [x,y,ex,ey]=pts.slice(i,i+4),steps=Math.ceil(Math.hypot(x-ex,y-ey)/10);
  for(const prop of solids){
   if(Math.max(x,ex)+width*.5<prop.x||Math.min(x,ex)-width*.5>prop.x+prop.w||
      Math.max(y,ey)+width*.5<prop.y||Math.min(y,ey)-width*.5>prop.y+prop.h)continue;
   for(let n=0;n<=steps;n++){
    const t=n/steps,sx=x+(ex-x)*t,sy=y+(ey-y)*t;
    const tz=A.terrainAt(s,sx,sy).z;
    if(Math.abs(tz-(prop.baseZ||0))>50)continue;
    const clear=A.boxDistance(sx,sy,prop);
    assert.ok(clear>=width*.5,'road '+x+','+y+'->'+ex+','+ey+' crosses '+(prop.style||prop.kind)+' at '+prop.x+','+prop.y+' clear='+clear);
   }
  }
 }
});

test('dist/landmark-meshes.js contains Build 26 Blender landmarks with valid hex palettes',()=>{
 const ctx={};
 vm.runInNewContext(fs.readFileSync(path.join(root,'dist/landmark-meshes.js'),'utf8'),ctx);
 for(const key of ['watertower','ferris','steeple','subhouse']){
  const m=ctx.LCRMeshes[key];
  assert.ok(m,'Missing mesh '+key);
  assert.ok(m.v.length>=9&&m.f.length>=4);
  assert.ok(m.p.every(c=>/^\+?[0-9a-f]{6}$/.test(c)),'Invalid palette on '+key);
 }
});

test('dist/audio contains Build 26 ElevenLabs MP3 files and sound.js switches arena BGM',()=>{
 for(const file of ['bgm-suburbs.mp3','sfx-smash.mp3','sfx-drop.mp3','vo-hillcrest.mp3','vo-airtime.mp3']){
  const stat=fs.statSync(path.join(root,'dist/audio',file));
  assert.ok(stat.size>1000,'Audio asset too small: '+file);
 }
 const created=[];
 class FakeAudio{
  constructor(url){this.url=url;this.loop=false;this.volume=1;created.push(this);}
  play(){return Promise.resolve();}
  pause(){}
 }
 const ctx={Audio:FakeAudio,window:{}};
 vm.runInNewContext(fs.readFileSync(path.join(root,'dist/sound.js'),'utf8'),ctx);
 const audio=ctx.LCRAudio.create(null);
 audio.setArena('suburbs');
 audio.toggleMusic();
 assert.match(created[0].url,/bgm-suburbs\.mp3\?v=34/);
 audio.setArena('mall');
 assert.match(created[1].url,/bgm\.mp3\?v=34/);
});

test('scene3d draws Hillcrest Suburbs (compact and full) without mutating state or emitting NaN',()=>{
 const ops=[];
 const g={
  save(){},restore(){},beginPath(){},closePath(){},moveTo(){},lineTo(){},arc(){},stroke(){},fill(){},
  fillRect(){},clearRect(){},strokeRect(){},strokeText(){},fillText(){},translate(){},rotate(){},scale(){},setLineDash(){},
  createRadialGradient(){return {addColorStop(){}};},createLinearGradient(){return {addColorStop(){}};},
  measureText(t){return {width:t.length*7};}
 };
 const checked=new Proxy(g,{get(target,prop){
  if(typeof target[prop]!=='function')return target[prop];
  return (...args)=>{for(const a of args)if(typeof a==='number'&&!Number.isFinite(a))ops.push(prop+':'+a);return target[prop](...args);};
 }});
 const win={};
 const load=file=>vm.runInNewContext(fs.readFileSync(path.join(root,'dist',file),'utf8'),{window:win,globalThis:win,Math,Number,Array,Float32Array,Int32Array,Uint8Array,Map,Set,WeakMap,Object,console});
 win.LCRArenas=A;win.Wreck=W;
 load('landmarks.js');load('landmark-meshes.js');load('streets.js');load('scene3d.js');
 for(const size of ['compact','full']){
  const s=W.create(0,'suburbs','hillcrest',size);
  if(size==='full'){
   win.LCRStreets.prepare(s);
   Object.assign(s.cars[0],{x:2200,y:-1500,z:185,roadZ:185,a:Math.PI/2});
  }
  const before=JSON.stringify(s);
  win.LCR3D.draw(checked,s,{w:800,h:500,dt:1/60,mode:'playing',reduce:false,boosting:false,flashes:[],shake:0});
  assert.equal(JSON.stringify(s),before,'State mutated on '+size);
 }
 assert.deepEqual(ops,[],'Non-finite canvas args: '+ops.join(', '));
});
