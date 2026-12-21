'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const W=require('../dist/world.js');
const {create}=require('../dist/sound.js');
const sceneSrc=fs.readFileSync(require.resolve('../dist/scene3d.js'),'utf8');

function tick(s,n=1,q={}){while(n--)W.step(s,q,1/60);}
function arena(){
 const s=W.create(0,'mall','lost-property','full');
 s.props=[];s.pickups=[];s.pads=[];s.cars.length=2;
 Object.assign(s.cars[0],{x:200,y:400,a:0,vx:0,vy:0,boost:100,cool:0,alt:0,energyCool:0});
 Object.assign(s.cars[1],{x:420,y:400,a:Math.PI,vx:0,vy:0,hp:100,maxHp:100,cool:9,alt:9,energyCool:9});
 return s;
}

test('Napalm leaves a burning fire pool and applies burn DoT while preserving rack order',()=>{
 const s=arena(),[p,r]=s.cars;
 for(const k of ['weapon','seeker','scatter','napalm','mortar'])W.pickup(p,k);
 assert.equal(W.equipped(p),'mortar');
 assert.equal(W.cycle(p),'standard');
 assert.equal(W.cycle(p),'weapon');
 assert.equal(W.cycle(p),'seeker');
 assert.equal(W.cycle(p),'scatter');
 assert.equal(W.cycle(p),'napalm');
 assert.equal(W.cycle(p),'mortar');
 p.equipped='napalm';
 tick(s,1,{fire:true});
 assert.equal(p.napalm,2);
 assert.equal(s.shots[0].kind,'napalm');
 tick(s,30);
 assert.ok(r.burning>0,'napalm ignites rival');
 assert.ok(s.fires.length>=1,'napalm spawns fire pool');
 const hpAfterHit=r.hp;
 tick(s,40);
 assert.ok(r.hp<hpAfterHit,'burn deals damage over time');
});

test('Mortar explodes with splash damage and destroys nearby breakable cover',()=>{
 const s=arena(),[p,r]=s.cars;
 Object.assign(r,{x:440,y:452,hp:100,maxHp:100}); // off-axis, hit only by splash
 const crate={x:430,y:382,w:36,h:36,kind:'crate',drop:'repair',hp:14,broken:false};
 s.props.push(crate);
 W.pickup(p,'mortar');
 assert.equal(W.equipped(p),'mortar');
 tick(s,1,{fire:true});
 assert.equal(p.mortar,1);
 assert.equal(s.shots[0].kind,'mortar');
 tick(s,40);
 assert.ok(r.hp<100,'mortar splash damages nearby rival');
 assert.equal(crate.broken,true,'mortar splash destroys nearby crate');
 assert.ok(s.events.some(e=>e.type==='blast'));
});

test('Freeze bolt stops target movement and shield mitigates 75% incoming damage',()=>{
 const s=arena(),[p,r]=s.cars;
 tick(s,1,{freeze:true});
 assert.ok(p.boost<=56);
 assert.ok(p.energyCool>0);
 assert.ok(s.shots.some(q=>q.kind==='freeze'));
 tick(s,25);
 assert.ok(r.frozen>0,'freeze bolt freezes rival');
 const rx=r.x;
 r.vx=250;tick(s,12);
 assert.ok(Math.hypot(r.vx,r.vy)<120,'frozen rival decelerates sharply');
 assert.ok(Math.abs(r.x-rx)<30,'frozen rival cannot drive normally');

 // Shield extinguishes fire and mitigates 75% of direct weapon hits.
 const s2=arena(),[a,b]=s2.cars;
 a.burning=3;a.boost=100;a.energyCool=0;
 tick(s2,1,{shield:true});
 assert.ok(a.shield>2);
 assert.equal(a.burning,0);
 assert.ok(a.boost<=61);
 b.x=260;b.y=400;b.a=Math.PI;b.cool=9;
 s2.shots.push({x:235,y:400,vx:-680,vy:0,life:.5,owner:1,power:false,bounces:0});
 const before=a.hp;
 tick(s2,5);
 const lost=before-a.hp;
 assert.ok(lost>0&&lost<=1.5,'shield cuts standard 4.0 damage down to 1.0');
 assert.ok(s2.events.some(e=>e.type==='shieldHit'));
});

test('Rear mine drops behind car and blasts pursuer with knockback',()=>{
 const s=arena(),[p,r]=s.cars;
 tick(s,1,{mine:true});
 assert.equal(s.mines.length,1);
 assert.equal(s.mines[0].kind,'mine');
 assert.ok(s.mines[0].x<p.x);
 Object.assign(r,{x:s.mines[0].x,y:s.mines[0].y,vx:0,vy:0});
 const hp=r.hp;
 tick(s,1);
 assert.ok(r.hp<hp);
 assert.equal(s.mines.length,0);
 assert.ok(s.events.some(e=>e.type==='blast'));
});

test('Full arenas include explosive fuel barrels that chain-detonate',()=>{
 for(const id of ['fossil','drivein','mall']){
  const s=W.create(0,id,'classic','full');
  const barrels=s.props.filter(p=>p.feature==='barrel');
  assert.ok(barrels.length>=6,id+' barrels');
 }
 const s=arena(),[p,r]=s.cars;
 s.props.push(
  {x:320,y:386,w:28,h:28,kind:'crate',feature:'barrel',hp:10,broken:false},
  {x:375,y:386,w:28,h:28,kind:'crate',feature:'barrel',hp:10,broken:false}
 );
 Object.assign(r,{x:440,y:400,hp:100,maxHp:100});
 s.shots.push({x:325,y:400,vx:680,vy:0,life:.5,owner:0,power:true,bounces:0});
 tick(s,4);
 assert.ok(s.props.every(q=>q.broken),'both barrels chain-detonate');
 assert.ok(r.hp<100,'barrel blast hurts nearby rival');
});

test('scene3d renders new statuses, fires, barrels, weather, and shake purely with finite values',()=>{
 const A=require('../dist/arenas.js');
 const scripts=vm.createContext({LCRArenas:A,Wreck:W});
 scripts.window=scripts;
 for(const f of ['landmark-meshes','streets','scene3d']){
  vm.runInContext(fs.readFileSync(require.resolve('../dist/'+f+'.js'),'utf8'),scripts);
 }
 const g=new Proxy({},{get:(_o,k)=>{
  if(String(k).startsWith('create'))return(...a)=>{assert.ok(a.every(Number.isFinite),k);return {addColorStop(){}};};
  return(...a)=>{assert.ok(a.every(v=>typeof v!=='number'||Number.isFinite(v)),String(k)+' finite');};
 }});
 const s=W.create(0,'mall','lost-property','full');
 s.fires=[{x:s.cars[0].x+120,y:s.cars[0].y,z:0,r:52,life:4,owner:0}];
 s.mines=[{x:s.cars[0].x-80,y:s.cars[0].y,owner:0,life:8,kind:'mine'}];
 s.cars[0].shield=2;s.cars[0].burning=2;s.cars[0].frozen=1;
 s.cars[1].hp=0;
 s.shots.push(
  {x:s.cars[0].x+60,y:s.cars[0].y,vx:500,vy:0,life:.8,owner:0,kind:'napalm'},
  {x:s.cars[0].x+90,y:s.cars[0].y+20,vx:480,vy:0,life:.8,owner:0,kind:'mortar'},
  {x:s.cars[0].x+70,y:s.cars[0].y-20,vx:700,vy:0,life:.8,owner:0,kind:'freeze'}
 );
 const before=JSON.stringify(s);
 const flashes=[{type:'blast',x:s.cars[0].x+150,y:s.cars[0].y,z:16,life:.7,color:'#ff7f32',time:s.time}];
 scripts.window.LCR3D.draw(g,s,{w:1280,h:720,dt:1/60,mode:'playing',flashes,shake:.5,boosting:true});
 assert.equal(JSON.stringify(s),before);
});

test('new Build 18 audio cues play cleanly under the minimal fake AudioContext',async()=>{
 const trace=[];
 const param=id=>({value:0,setValueAtTime(v){trace.push([id,'set',v]);},setTargetAtTime(v){trace.push([id,'target',v]);},exponentialRampToValueAtTime(v){trace.push([id,'ramp',v]);},cancelScheduledValues(){}});
 class Context{
  constructor(){this.currentTime=1;this.state='running';this.destination={};}
  createGain(){return {gain:param('gain'),connect(){}};}
  createOscillator(){return {frequency:param('hz'),connect(){},start(){trace.push(['start']);},stop(){trace.push(['stop']);}};}
  resume(){return Promise.resolve();}
 }
 const audio=create(Context);
 assert.equal(await audio.toggle(),true);
 for(const cue of ['freezeFire','freezeHit','shield','shieldHit','napalmFire','burn','mortarFire','blast','mineDrop','ko']){
  audio.effect(cue);
 }
 assert.equal(trace.filter(x=>x[0]==='start').length,11);
});
