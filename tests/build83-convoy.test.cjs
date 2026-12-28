'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const W=require('../dist/world.js'),T=require('../dist/traffic.js');
function board(id='mall',attack=true,car=0){
 const s=W.create(car,id,'classic','full');
 W.setupMatch(s,6,0,false);delete s.matchRules;
 s.skill='normal';
 T.beginConvoy(s,id,{attack});
 return s;
}
function approach(s,speed,offset=-58){
 const t=s.convoy.target,c=s.cars[0];
 Object.assign(t,{a:0,vx:170,vy:0});
 Object.assign(c,{x:t.x+offset,y:t.y,z:t.z,vx:speed,vy:0,a:0,ram:0});
 return c;
}
test('tailgating, falling back and being overtaken cannot score carrier rams',()=>{
 const s=board(),q=s.convoy;
 for(const speed of [0,110,170,205]){
  const c=approach(s,speed);
  assert.ok(!T.ramConvoy(s,c));
  assert.equal(c.vx,speed);
 }
 const stopped=approach(s,0,56);
 assert.ok(!T.ramConvoy(s,stopped));
 assert.equal(q.carrierHP,100);assert.equal(q.damageBy[0],0);
});
test('a heavy vehicle can score a straight-line ram at its own cruising speed',()=>{
 const bus=board('mall',true,10),coupe=board();
 const heavy=approach(bus,273),light=approach(coupe,273);
 assert.ok(heavy.spec.max>=heavy.vx);
 assert.ok(T.ramConvoy(bus,heavy));
 assert.ok(!T.ramConvoy(coupe,light));
 const following=board('mall',true,10);
 assert.ok(!T.ramConvoy(following,approach(following,170)));
});
test('a real charge hits the bumper once and the shield halves even a capped impact',()=>{
 for(const speed of [320,590]){
  const s=board(),q=s.convoy,p=approach(s,speed);
  assert.ok(q.defenders>0);
  const contact=T.ramConvoy(s,p);
  assert.ok(contact.x>p.x&&contact.x<q.target.x);
  assert.ok(p.vx<speed&&p.ram>0);
  const shielded=q.damageBy[0];
  assert.ok(shielded>0);
  p.vx=speed;
  assert.ok(!T.ramConvoy(s,p));
  assert.equal(q.damageBy[0],shielded);
  for(const c of s.cars.slice(1))c.x=q.target.x+500;
  T.tick(s,0);assert.equal(q.defenders,0);
  assert.ok(T.ramConvoy(s,approach(s,speed)));
  assert.ok(Math.abs(q.damageBy[0]-3*shielded)<1e-7);
  assert.ok(Math.abs(100-q.carrierHP-q.damageBy[0])<1e-7);
 }
});
test('sideswipes keep forward speed and respect height, protection and team',()=>{
 const s=board(),q=s.convoy,p=approach(s,170,0);
 p.y-=49;p.vy=205;
 assert.ok(!T.ramConvoy(s,p));
 p.y+=16;p.z+=60;
 assert.ok(!T.ramConvoy(s,p));
 p.z=q.target.z;p.safeUntil=s.time+1;
 assert.ok(!T.ramConvoy(s,p));
 p.safeUntil=0;
 assert.ok(T.ramConvoy(s,p));
 assert.equal(p.vx,170);assert.ok(p.vy<0);
 const guard=board('mall',false);
 assert.ok(!T.ramConvoy(guard,approach(guard,360)));
 assert.equal(guard.convoy.carrierHP,100);
});
test('each carrier brakes for bends, accelerates smoothly and delivers on a clear road',()=>{
 for(const {id} of W.ARENAS){
  const s=board(id,false),q=s.convoy,dt=1/60;
  for(const c of s.cars.slice(1))c.hp=0;
  let braked=false,cruised=false;
  while(!q.done&&s.time<126){
   const t=q.target,prev=q.speed,d=q.d;
   Object.assign(s.cars[0],{x:t.x,y:t.y,z:t.z});
   s.time+=dt;T.tick(s,dt);
   assert.ok(q.speed>=0&&q.speed<=250&&Math.abs(q.speed-prev)<=5,id);
   assert.ok(Number.isFinite(t.vx)&&Number.isFinite(t.vy)&&q.d>d,id);
   braked||=q.braking&&q.speed<prev;
   cruised||=q.speed===250;
  }
  assert.equal(q.winner,0,id);assert.ok(braked&&cruised,id);
  assert.ok(q.clock>0&&q.carrierHP===100,id);
 }
});
test('the full driving step scores a closing hit at the bumper, never a speed match',()=>{
 for(const speed of [175,340]){
  const s=board(),q=s.convoy,t=q.target,p=approach(s,speed);
  s.props=[];s.pads=[];s.pickups=[];
  q.speed=t.vx=175;
  for(const c of s.cars.slice(1))Object.assign(c,{x:t.x+c.id*100,y:t.y+100,frozen:5,cool:10,alt:10});
  W.step(s,{},1/60);
  const hit=s.events.find(e=>e.type==='convoySabotage');
  assert.equal(!!hit,speed>175);
  if(hit){
   assert.equal(hit.car,0);assert.equal(hit.damage,q.damageBy[0]);
   assert.ok(hit.x>p.x&&hit.x<t.x-30);
  }else assert.equal(q.carrierHP,100);
 }
});
test('the door stripe, status and brake lamps follow the simulation without changing it',()=>{
 const root={LCRArenas:require('../dist/arenas.js'),LCRHills:require('../dist/hills.js')};
 require('node:vm').runInNewContext(require('node:fs').readFileSync(require.resolve('../dist/traffic-fx.js'),'utf8'),root);
 const s=board('mall',false),q=s.convoy;
 for(const shield of [true,false]){
  q.defenders=Number(shield);q.braking=!shield;
  const before=JSON.stringify(q),signs=[],lamps=[],colors=[];
  root.LCRTrafficFX.draw(s,{visible:()=>true,face:(points,color)=>{
   assert.ok(points.flat().every(Number.isFinite));
   colors.push(color);
  },halo:(p,r,color)=>lamps.push(color),sign:text=>signs.push(text)});
  assert.deepEqual(signs,[shield?'SHIELDED':'EXPOSED']);
  assert.equal(colors.includes('#6effd5'),shield);
  assert.equal(lamps.includes('#ff3624'),q.braking);
  assert.equal(JSON.stringify(q),before);
 }
});
test('an escort breaks off only while covered and a raider saves boost for a lined-up run',()=>{
 const s=board(),q=s.convoy,t=q.target,[player,guard,raider,wing]=s.cars;
 for(const c of s.cars)Object.assign(c,{x:t.x-960,y:t.y,a:0,vx:0,vy:0});
 guard.x=t.x-140;
 Object.assign(wing,{x:t.x-130,y:t.y-60});
 Object.assign(player,{x:t.x-210,y:t.y-138});
 T.tick(s,0);assert.equal(q.defenders,2);
 assert.equal(T.ai(s,guard).steer,0);
 assert.ok(T.ai(s,wing).steer<0);
 guard.x=t.x-900;
 T.tick(s,0);assert.equal(q.defenders,1);
 assert.ok(T.ai(s,wing).steer>0);
 Object.assign(raider,{x:t.x-180,boost:80});
 assert.ok(T.ai(s,raider).boost);
 raider.a=.5;assert.ok(!T.ai(s,raider).boost);
});
test('Hillcrest drivers can stay behind the carrier or take the East Valley jump',()=>{
 for(const jump of [false,true]){
  const s=board('suburbs',false),q=s.convoy,p=s.cars[0];
  const pad=s.pads.find(v=>v.dir>0&&v.x>0&&v.y===q.target.y);
  const i=q.path.findIndex((v,i)=>i&&q.path[i-1].x<pad.x&&v.x>=pad.x);
  assert.ok(i>0);
  const a=q.path[i-1],b=q.path[i],lane=a.y+(b.y-a.y)*(pad.x-a.x)/(b.x-a.x);
  Object.assign(p,{x:pad.x-1,y:jump?pad.y:lane,a:0,vx:215,vy:0,z:0,roadZ:0});
  W.step(s,{gas:1},1/60);
  assert.ok(p.x>pad.x);
  assert.equal(p.flight>0,jump);
 }
});
test('difficulty changes rival firing pace without penalizing teammates',()=>{
 function reload(attack,skill){
  const s=board('mall',attack),t=s.convoy.target,raider=s.cars[attack?2:1];
  s.skill=skill;s.props=[];s.pads=[];s.pickups=[];
  for(const c of s.cars)Object.assign(c,{x:t.x+c.id*85,y:t.y+800,frozen:5,cool:9});
  Object.assign(raider,{x:t.x-160,y:t.y,a:0,frozen:0,cool:0});
  W.step(s,{},1/60);
  assert.equal(s.shots[0]?.owner,raider.id);
  return raider.cool;
 }
 const levels=['easy','normal','hard'];
 const [easy,normal,hard]=levels.map(skill=>reload(false,skill));
 assert.ok(easy>normal&&normal>hard);
 assert.equal(new Set(levels.map(skill=>reload(true,skill))).size,1);
});
