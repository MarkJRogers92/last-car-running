'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {W,A,setup,source}=require('./game-harness.cjs');
const Air=require('../dist/airwaves.js');
const box=vm.createContext({window:{Wreck:W,LCRArenas:A,LCRRace:require('../dist/race.js')}});
vm.runInContext(source('scene3d.js').replace('root.LCR3D={draw};','root.LCR3D={draw,linedUp};'),box);
const {linedUp}=box.window.LCR3D;

// Start from a clear street with the needed relative speeds and positions.
// Every move, follow-up and award runs through W.step.
function play(type){
 const s=W.create(type,'mall','classic','full'),[p,t,r]=s.cars;
 s.cars.length=type===5?3:2;s.props=[];s.zones=[];s.pickups=[];s.hazards=[];s.pads=[];
 s.panels=true;s.assist=true;
 Object.assign(p,{x:0,y:0,a:0,boost:45});
 for(const c of s.cars.slice(1))Object.assign(c,{x:120,y:0,vx:0,vy:0,a:Math.PI,cool:9,alt:9,frozen:6});
 Air.begin(s);
 const events=[],go=(q,n=1)=>{for(let i=0;i<n;i++){
  W.step(s,q,1/60);
  for(const ev of s.events)if(!ev.car&&ev.type!=='fire')events.push(ev.type);
  s.events.length=0;
 }};
 switch(type){
  case 0:t.y=88;go({special:true});go({fire:true},22);break;
  case 1:p.vx=238;go({gas:1,special:true});go({gas:1},36);break;
  case 2:t.x=-73;go({special:true});go({rear:true},20);break;
  case 3:p.vx=208;go({steer:1,special:true});go({gas:1,boost:true},38);break;
  case 4:case 6:go({special:true});go({fire:true},52);break;
  case 5:p.vx=238;t.x=76;t.y=32;r.x=360;r.y=-35;go({gas:1,special:true});go({gas:1,boost:true},69);break;
  case 7:Object.assign(p,{vx:172,vy:137});Object.assign(t,{x:0,y:157});go({special:true,drift:true,steer:1,gas:1});break;
  case 8:p.fareCharge=1;p.fareReady=.75;t.x=78;go({special:true,gas:1});break;
  case 9:
   s.props.push({x:65,y:-70,w:55,h:140,kind:'wall',broken:false});
   Object.assign(t,{x:-7,y:-146});p.vx=289;
   go({special:true,gas:1});for(let i=0;i<30&&!p.breaker;i++)go({gas:1});
   go({fire:true},25);break;
  case 10:t.x=-182;t.vx=308;go({special:true,gas:-1});go({gas:-1},90);break;
 }
 return {s,events};
}

test('every car can land its signature with real controls, including rear shots and reverse rams',()=>{
 assert.equal(Air.tricks.length,W.GARAGE.length);
 for(const [type,car] of W.GARAGE.entries()){
  const {s,events}=play(type);
  assert.equal(s.tricks.count,1,car.name);
  assert.equal(s.tricks.last.name,Air.tricks[type].name);
  assert.equal(events.filter(q=>q==='signature').length,1,car.name);
  assert.ok(s.cars[0].boost<=100);
 }
});
test('moves require the right follow-up, target, direction and a fresh shot',()=>{
 const s=W.create(0,'mall','classic','full'),[p,t,r]=s.cars;
 Air.begin(s);s.time=10;p.boost=1;Air.special(s,180);
 s.time=10.5;Air.hit(s,t,'shot',false,{firedAt:9.9});assert.equal(s.tricks.count,0);
 s.time=12.1;Air.hit(s,t,'shot');assert.equal(s.tricks.count,0);
 Air.special(s,180);s.time+=.1;Air.hit(s,t,'shot',false,{firedAt:s.time});
 Air.hit(s,t,'shot');assert.equal(p.boost,16);assert.equal(s.tricks.count,1);
 s.time=20;p.type=1;Air.hit(s,t,'special');Air.hit(s,r,'ram');assert.equal(s.tricks.count,1);
 p.type=5;p.ramBoost=1;Air.special(s,300);Air.hit(s,t,'ram');Air.hit(s,t,'ram');
 assert.equal(s.tricks.count,1);
 s.time=24;p.type=10;t.stopBrake=.4;Air.hit(s,t,'crossingGuard');
 Air.hit(s,t,'ram',false);assert.equal(s.tricks.count,1);
 Air.hit(s,t,'ram',true);assert.equal(s.tricks.count,2);
});
test('the aim marker agrees with 16 real launches, including the edge of the assistance cone',()=>{
 for(const gun of ['standard','weapon'])for(const assist of [false,true])for(const dy of [0,25,35,41]){
  const s=W.create(0,'mall','classic','full'),[p,t]=s.cars;
  s.cars.length=2;s.pickups=[];s.pads=[];s.hazards=[];s.props=[];
  s.assist=assist;Object.assign(p,{x:100,y:100,a:0});
  Object.assign(t,{x:450,y:100+dy,a:Math.PI,cool:9,alt:9,frozen:2,vx:0,vy:0});
  if(gun==='weapon')W.pickup(p,gun);
  const cue=!!linedUp(s),hp=t.hp;
  W.step(s,{fire:true},1/60);
  const shot=s.shots.find(q=>!q.owner);
  assert.ok(Math.abs(Math.atan2(shot.vy,shot.vx))<=.0800001);
  for(let i=0;i<42;i++)W.step(s,{},1/60);
  assert.equal(cue,t.hp<hp,[gun,assist,dy].join(' '));
  assert.equal(cue,dy===0||assist&&dy<41);
 }
});
test('cover and height block a cue, a broken crate clears it, and lead math leaves physics untouched',()=>{
 const s=W.create(0,'mall','classic','full'),[p,t]=s.cars;
 s.cars.length=2;s.props=[{kind:'crate',hp:12,x:180,y:80,w:25,h:40}];
 Object.assign(p,{x:100,y:100,a:0});Object.assign(t,{x:360,y:100,vx:0,vy:115});
 const info={};assert.equal(linedUp(s,info),null);assert.equal(info.blocked,true);assert.equal(W.lockOn(s,p),null);
 s.props[0].broken=true;assert.equal(linedUp(s),t);assert.equal(W.lockOn(s,p),t);
 t.z=70;assert.equal(linedUp(s),null);t.z=0;
 const before=JSON.stringify(s),lead=Air.lead(p,t,680,.85);
 assert.ok(lead.y>t.y);assert.ok(Math.abs(Math.hypot(lead.x-p.x,lead.y-p.y)-680*lead.dt-31)<1e-6);
 assert.equal(Air.lead(p,t,80,.15),null);assert.equal(JSON.stringify(s),before);
});
test('incoming lock warning follows the closest live missile in the driver’s frame',()=>{
 const s=W.create();Object.assign(s.cars[0],{x:0,y:0,a:0});
 s.shots=[{lock:0,x:320,y:0,life:1},{lock:1,x:70,y:0,life:1},{lock:0,x:0,y:220,kind:'freeze',life:1}];
 assert.equal(Air.incoming(s).direction,'RIGHT');
 s.cars[0].a=Math.PI;assert.equal(Air.incoming(s).direction,'LEFT');
 s.shots[2].life=0;assert.equal(Air.incoming(s).direction,'BEHIND');
 s.shots[0].lock=2;assert.equal(Air.incoming(s),null);
});
test('ram forecasts account for closing velocity, weight, protection and surviving contact',()=>{
 const s=W.create(5,'mall','classic','full'),[p,t]=s.cars;
 Object.assign(p,{x:0,y:0,vx:295,vy:0,a:0});Object.assign(t,{x:110,y:0,vx:0,vy:0,hp:90});
 const direct=W.ramForecast(s,p,t);
 assert.ok(direct.commit);assert.ok(direct.dealt>direct.taken);
 t.shield=2;assert.equal(W.ramForecast(s,p,t).dealt,direct.dealt*.25);
 t.shield=0;t.vx=510;assert.equal(W.ramForecast(s,p,t).commit,false);
 t.vx=0;p.hp=1;assert.equal(W.ramForecast(s,p,t).commit,false);
 p.hp=100;t.hp=1;assert.equal(W.ramForecast(s,p,t).finish,true);
 t.safeUntil=3;assert.equal(W.ramForecast(s,p,t).commit,false);
});
test('signature mastery is saved once at results and the third unique driver unlocks STUNT',()=>{
 const {id,go,run,storage}=setup({render:true});
 go();id('start').click();
 run("career.signatures[1]=career.signatures[3]=1;state.tricks.count=2;state.tricks.last={at:0,name:'Return to Sender',target:1}");
 assert.equal(run('career.signatures[0]'),0);
 assert.equal(run('feats.signature.have(career)'),2);
 run("result('loss')");
 assert.equal(run('career.signatures[0]'),2);
 assert.equal(run('feats.signature.have(career)'),3);
 assert.match(id('endNote').textContent,/Return to Sender/);
 assert.ok(storage.has(run('CAREER_KEY')));
 const again=setup({saved:Object.fromEntries(storage)});
 assert.equal(again.run('career.signatures[0]'),2);
 assert.equal(again.run('feats.signature.have(career)'),3);
});
