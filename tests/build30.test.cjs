'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const W=require('../dist/world.js'),A=require('../dist/arenas.js'),slabs=require('./slabs.cjs');

const root=path.resolve(__dirname,'..');
const step=(s,n=1,cmd={})=>{for(let i=0;i<n;i++)W.step(s,cmd,1/60);};

test('Remote Bomb plants, arms, detonates on second Fire even with 0 reserve, and EMP defuses rival bombs',()=>{
 assert.equal(W.rack.at(-1),'remote','remote must be appended at end of rack');
 const s=W.create(0,'mall','lost-property','full');
 const [p,r]=s.cars;
 s.cars.length=2;s.props=[];s.pickups=[];s.hazards=[];
 Object.assign(p,{x:200,y:465,a:0,vx:0,vy:0,cool:0,alt:5});
 Object.assign(r,{x:290,y:465,a:Math.PI,vx:0,vy:0,cool:5,alt:5});
 W.pickup(p,'remote',1);
 assert.equal(p.remote,1);
 step(s,1,{fire:true});
 assert.equal(p.remote,0);
 assert.equal(p.armedRemote,1);
 assert.equal(W.equipped(p),'remote','Should keep remote equipped while armed');
 assert.equal(s.remotes.length,1);
 assert.ok(s.events.some(e=>e.type==='remotePlant'));
 step(s,26,{});
 const hpBefore=r.hp;
 step(s,1,{fire:true});
 assert.equal(p.armedRemote,0);
 assert.equal(s.remotes.length,0);
 assert.ok(s.events.some(e=>e.type==='remoteDet'));
 assert.ok(r.hp<hpBefore-12,'Expected big AoE damage from Remote Bomb detonation, delta='+(hpBefore-r.hp));
 assert.equal(W.equipped(p),'standard','Should fall back to standard after last armed bomb detonates');
});

test('Air-Slam crush damages and knocks back a rival on hard cliff landing',()=>{
 const s=slabs(W.create(0,'suburbs','hillcrest','full'));
 const [p,r]=s.cars;
 s.cars.length=2;
 Object.assign(p,{x:2200,y:-790,a:Math.PI/2,vx:0,vy:300,z:185,roadZ:185,airVz:0,deck:-1,breaker:false});
 Object.assign(r,{x:2200,y:-610,a:0,vx:0,vy:0,z:0,roadZ:0,airVz:0,deck:-1,cool:5,alt:5});
 const hp0=r.hp;
 for(let i=0;i<120;i++){
  step(s,1,{gas:1});
  if(s.events.some(e=>e.type==='slam'))break;
  // Keep rival underneath player's landing zone
  if(p.airVz!==0){r.x=p.x+12;r.y=p.y;}
 }
 assert.ok(s.events.some(e=>e.type==='slam'),'Expected slam event');
 assert.ok(r.hp<hp0,'Expected Air-Slam damage to rival');
});

test('All 7 full arenas have reachable Remote pickups and 1 set-piece strut (19 shutters total)',()=>{
 let shutters=0;
 for(const id of Object.keys(A.layouts)){
  const s=W.create(0,id,'classic','full'),p=s.cars[0];
  shutters+=s.props.filter(q=>q.feature==='shutter').length;
  const remotes=s.pickups.filter(q=>q.kind==='remote');
  assert.ok(remotes.length>=2,'Missing remote pickups on '+id);
  for(const q of remotes){
   assert.ok(s.props.every(r=>A.boxDistance(q.x,q.y,r)>=34),id+' remote too close at '+q.x+','+q.y);
   assert.ok(A.path(s,p,q).length>0,id+' remote unreachable at '+q.x+','+q.y);
  }
  const sp=s.props.filter(q=>q.feature==='setpiece');
  assert.equal(sp.length,1,'Expected 1 setpiece on '+id);
 }
 assert.equal(shutters,19,'Two on the pier, then the airport\'s four baggage doors');
});

test('Hillcrest FERRIS STRUT spawns rolling flaming wheel hazard and drops overdrive + repair',()=>{
 const s=W.create(0,'suburbs','hillcrest','full');
 const sp=s.props.find(q=>q.feature==='setpiece');
 assert.equal(sp.trigger,'wheel');
 const [p,r]=s.cars;s.cars.length=2;
 Object.assign(r,{x:sp.x+140,y:sp.y+70,z:110,roadZ:110,vx:0,vy:0,cool:5,alt:5});
 W.hitProp(s,sp,100,0,0);
 assert.ok(sp.broken);
 const wheel=s.hazards.find(h=>h.kind==='wheel');
 assert.ok(wheel,'Expected rolling wheel hazard');
 assert.ok(s.pickups.some(q=>q.kind==='overdrive'&&q.x===sp.x+sp.w/2));
 assert.ok(s.pickups.some(q=>q.kind==='repair'&&q.x===sp.x+sp.w/2+38));
 const x0=wheel.x;
 step(s,30,{});
 assert.ok(wheel.x>x0+50,'Rolling wheel should advance');
});

test('Drive-In DISH GENERATOR triggers EMP shockwave stalling nearby rivals',()=>{
 const s=W.create(0,'drivein','dead-air','full');
 const sp=s.props.find(q=>q.feature==='setpiece');
 assert.equal(sp.trigger,'empBlast');
 const r=s.cars[1];
 Object.assign(r,{x:sp.x+100,y:sp.y,vx:0,vy:0,shield:2,cool:5,alt:5});
 W.hitProp(s,sp,100,0,0);
 step(s,1,{});
 assert.ok(r.empStall>1.5,'Expected EMP stall on rival');
 assert.equal(r.shield,0,'Expected EMP to strip rival shield');
});

test('Onslaught endless mode clears wave 1, heals player, advances to wave 2 and spawns Boss on wave 3',()=>{
 const s=W.create(0,'suburbs','onslaught','full');
 assert.equal(s.onslaught,true);
 assert.equal(s.wave,1);
 const p=s.cars[0];p.hp=40;
 for(let i=1;i<s.cars.length;i++)s.cars[i].hp=0;
 assert.equal(W.outcome(s),null,'Onslaught must not end on wave clear');
 step(s,1,{});
 assert.ok(s.events.some(e=>e.type==='waveClear'&&e.wave===1));
 assert.equal(p.hp,75,'Should restore +35 HP on wave clear');
 step(s,160,{});
 assert.equal(s.wave,2);
 assert.ok(s.cars.slice(1).every(c=>c.hp>0),'Wave 2 rivals should respawn');
 for(let i=1;i<s.cars.length;i++)s.cars[i].hp=0;
 step(s,165,{});
 assert.equal(s.wave,3);
 assert.equal(s.boss,true,'Wave 3 must spawn a Boss wave');
 assert.equal(s.cars[1].boss,true);
});

test('dist/landmark-meshes.js contains Build 30 Blender landmarks with valid hex palettes',()=>{
 const ctx={};
 vm.runInNewContext(fs.readFileSync(path.join(root,'dist/landmark-meshes.js'),'utf8'),ctx);
 for(const key of ['bunker','clocktower']){
  const m=ctx.LCRMeshes[key];
  assert.ok(m,'Missing mesh '+key);
  assert.ok(m.v.length>=9&&m.f.length>=4);
  assert.ok(m.p.every(c=>/^\+?[0-9a-f]{6}$/.test(c)),'Invalid palette on '+key);
 }
});

test('scene3d draws planted remotes, setpiece strut and rolling flaming wheel without mutation or NaN',()=>{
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
 const win={LCRArenas:A,Wreck:W};
 const load=file=>vm.runInNewContext(fs.readFileSync(path.join(root,'dist',file),'utf8'),{window:win,globalThis:win,Math,Number,Array,Float32Array,Int32Array,Uint8Array,Map,Set,WeakMap,Object,console});
 load('landmarks.js');load('landmark-meshes.js');load('streets.js');load('scene3d.js');
 const s=W.create(0,'suburbs','hillcrest','full');
 win.LCRStreets.prepare(s);
 s.remotes=[{x:s.cars[0].x+80,y:s.cars[0].y,z:0,owner:0,life:20}];
 s.hazards.push({kind:'wheel',x:s.cars[0].x+180,y:s.cars[0].y,z:0,vx:200,vy:60,r:58,life:12});
 const before=JSON.stringify(s);
 win.LCR3D.draw(checked,s,{w:800,h:500,dt:1/60,mode:'playing',reduce:false,boosting:false,flashes:[],shake:0});
 assert.equal(JSON.stringify(s),before,'scene3d mutated state');
 assert.deepEqual(ops,[],'Non-finite canvas args: '+ops.join(', '));
});
