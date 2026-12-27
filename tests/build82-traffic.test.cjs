'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const W=require('../dist/world.js');
const A=require('../dist/arenas.js');
const T=require('../dist/traffic.js');

function board(id='mall',cars=6){
 const s=W.create(0,id,'classic','full');
 W.setupMatch(s,cars,0,false);
 s.events.length=0;
 return s;
}
function sweptClear(s,a,b,r=34){
 const n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/24));
 for(let i=0;i<=n;i++){
  const f=i/n,x=a.x+(b.x-a.x)*f,y=a.y+(b.y-a.y)*f;
  if(s.props.some(p=>!p.broken&&(p.kind==='wall'||p.kind==='fountain')&&A.boxDistance(x,y,p)<r))return false;
 }
 return true;
}

test('all seven themed objectives follow clear in-bounds routes with stable render data',()=>{
 const kinds={mall:'streetTram',fossil:'quarryHauler',drivein:'projectionTruck',ironworks:'armoredFreight',suburbs:'runawayBus',pier:'harborLaunch',airport:'fuelBowser'};
 for(const {id} of W.ARENAS){
  const s=board(id),b=T.beginRadio(s,id);
  assert.ok(b,id);assert.equal(b.target.kind,kinds[id]);assert.equal(b.owner,-1);
  assert.ok(b.path.length>8);assert.equal(b.points.length,6);
  for(let i=0;i<b.path.length;i++){
   const p=b.path[i],q=b.path[(i+1)%b.path.length];
   assert.ok(p.x>s.bounds.left&&p.x<s.bounds.right&&p.y>s.bounds.top&&p.y<s.bounds.bottom,id);
   assert.ok(A.passable(s,p,q,40),id+' elevation or building conflict at '+i);
   assert.ok(sweptClear(s,p,q,48),`${id} clips a wall at route segment ${i}`);
  }
  s.time=b.starts;T.tick(s,.1);
  assert.ok(Number.isFinite(b.target.x)&&Number.isFinite(b.target.y));
  assert.equal(b.target.kind,kinds[id]);assert.equal(b.zone.moving,true);
  assert.ok(Number.isFinite(b.target.z));
 }
});

test('Pirate Radio warns, awards only a lone holder and ends once with a timed player takeover',()=>{
 const s=board(),b=T.beginRadio(s,'mall'),p=s.cars[0];
 s.time=b.starts-4;T.tick(s,.01);assert.ok(s.events.some(e=>e.type==='broadcastWarn'));
 s.time=b.starts;for(let i=0;i<253;i++){Object.assign(p,{x:b.zone.x,y:b.zone.y,safeUntil:0});T.tick(s,.01);s.time+=.01;}
 assert.equal(b.points[0],10);assert.ok(s.events.some(e=>e.type==='broadcastTakeover'&&e.track==='live'));
 const rival=s.cars[1];Object.assign(rival,{x:b.zone.x,y:b.zone.y,safeUntil:0});Object.assign(p,{x:b.zone.x,y:b.zone.y});const before=b.points[0];T.tick(s,.01);
 assert.equal(b.owner,-2);assert.equal(b.points[0],before);assert.ok(s.events.some(e=>e.type==='broadcastContested'));
 Object.assign(rival,{x:b.zone.x+800,y:b.zone.y+800});for(let i=0;i<251;i++){Object.assign(p,{x:b.zone.x,y:b.zone.y,safeUntil:0});T.tick(s,.01);s.time+=.01;}
 assert.equal(b.owner,0);assert.equal(b.points[0],20);assert.ok(T.finishRadio(s,'match-win'));assert.equal(b.winner,0);assert.equal(b.points[0],40);
 assert.ok(s.events.some(e=>e.type==='broadcastFinal'&&e.winner===0&&e.bonus===20));
 assert.ok(s.events.some(e=>e.type==='broadcastTakeover'&&e.track==='final'&&e.duration===10));
 const count=s.events.filter(e=>e.type==='broadcastFinal').length;assert.equal(T.finishRadio(s,'duplicate'),false);assert.equal(s.events.filter(e=>e.type==='broadcastFinal').length,count);
});

test('radio finalizes automatically at its timer and refuses non-standard matches',()=>{
 const s=board('fossil');assert.ok(T.beginRadio(s,'fossil'));
 const tiny=W.create();assert.equal(T.beginRadio(tiny,'mall'),null);
 s.broadcast.points[2]=20;s.time=s.broadcast.end;T.tick(s,.01);
 assert.equal(s.broadcast.done,true);assert.equal(s.broadcast.winner,2);
 assert.ok(s.events.some(e=>e.type==='broadcastFinal'&&e.reason==='timer'));
});

test('convoy is 3v3 in both player roles and gives usable combat inputs',()=>{
 for(const attack of [false,true]){
  const s=board('pier'),q=T.beginConvoy(s,'pier',{attack});
  assert.equal(q.team.filter(t=>t===0).length,3);assert.equal(q.team.filter(t=>t===1).length,3);
  assert.equal(q.team[0],attack?1:0);assert.equal(s.cars.map(c=>c.team).join(','),q.team.join(','));
  assert.equal(T.allied(s,0,2),true);assert.equal(T.allied(s,0,1),false);assert.equal(T.allied(s,0,0),false);
  for(const c of s.cars.slice(1)){const input=T.ai(s,c,{});assert.ok(Number.isFinite(input.steer));assert.ok(Number.isFinite(input.gas));assert.equal(typeof input.fire,'boolean');}
  assert.equal(q.target.kind,'convoy');assert.equal(q.zone.r,245);
 }
});

test('escorting carries the convoy to a real destination while no escort loses on the timer',()=>{
 for(const {id} of W.ARENAS){
  const escorted=board(id),q=T.beginConvoy(escorted,id);
  for(let i=0;i<180*60&&!q.done;i++){
   escorted.time+=1/60;
   const z=A.rolling(escorted)?A.terrainAt(escorted,q.target.x,q.target.y).z:0;
   for(const c of escorted.cars){c.safeUntil=0;if(q.team[c.id]===0)Object.assign(c,{x:q.target.x,y:q.target.y,hp:c.maxHp,...(A.rolling(escorted)?{z,roadZ:z}:{})});else Object.assign(c,{x:escorted.bounds.left+100,y:escorted.bounds.bottom-100});}
   T.tick(escorted,1/60);
  }
  assert.equal(q.done,true,id);assert.equal(q.winner,0,id);assert.equal(q.progress,100,id);assert.ok(q.escortTime>0,id);

  const unattended=board(id),empty=T.beginConvoy(unattended,id);
  for(const c of unattended.cars)Object.assign(c,{x:unattended.bounds.right-100,y:unattended.bounds.bottom-100});
  unattended.time=empty.clock;T.tick(unattended,empty.clock);
  assert.equal(empty.defenders,0);assert.equal(empty.attackers,0);
  assert.equal(empty.done,true,id);assert.equal(empty.winner,1,id);assert.ok(empty.progress<100,id);
 }
});

test('raider weapon hits destroy the carrier and respawns clear transient state on safe terrain',()=>{
 for(const {id} of W.ARENAS){
  const s=board(id),q=T.beginConvoy(s,id,{attack:true});
  assert.equal(T.hitConvoy(s,0,100),true);assert.ok(q.carrierHP<100);
  while(!q.done)T.hitConvoy(s,0,100);
  assert.equal(q.winner,1,id);assert.ok(s.events.some(e=>e.type==='convoySabotage'),id);
 }
 const live=board('suburbs'),active=T.beginConvoy(live,'suburbs'),c=live.cars[2];
 c.hp=0;c.empStall=8;c.frozen=8;c.burning=3;c.trafficReturn=live.time;
 assert.equal(T.wreck(live,c,1),true);live.time=c.trafficReturn;T.tick(live,.01);
 assert.equal(c.hp,c.maxHp);assert.equal(c.empStall,0);assert.equal(c.frozen,0);assert.equal(c.burning,0);
 assert.equal(c.id,2);assert.ok(c.safeUntil>live.time);assert.ok(Number.isFinite(c.z));assert.ok(sweptClear(live,c,c,34));
 assert.equal(active.done,false);
});
