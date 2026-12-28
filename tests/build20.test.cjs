'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const W=require('../dist/world.js'),A=require('../dist/arenas.js');
const dt=1/60;
function duel(car=4){
 const s=W.create(car,'ironworks','meltdown','full');
 s.props=[];s.pickups=[];s.cars.length=2;
 Object.assign(s.cars[0],{x:500,y:465,a:0,z:0,roadZ:0});
 Object.assign(s.cars[1],{x:960,y:465,a:0,z:0,roadZ:0,cool:5,alt:5});
 return s;
}

test('an EMP neutralizes explosive rounds without firing their expiry effects, even against a nearby player',()=>{
 for(const kind of ['napalm','mortar']){
  const s=duel(),p=s.cars[0];
  s.shots.push({kind,x:550,y:465,owner:1,life:.2,vx:-300,vy:0,bounces:0});
  W.step(s,{special:true},dt);
  assert.equal(s.shots.length,0);
  assert.equal(s.fires.length,0);
  assert.equal(p.hp,p.maxHp);
  assert.ok(!s.events.some(e=>e.type==='blast'));
  s.shots.push({kind,x:550,y:465,owner:1,life:.001,vx:-300,vy:0,bounces:0});
  W.step(s,{},dt);
  assert.ok(kind==='mortar'?p.hp<p.maxHp:s.fires.length>0,'ordinary expiry still works');
 }
});

test('EMP disables Hairpin for the stall and stops an impending Kiln charge',()=>{
 const s=duel(3),p=s.cars[0];
 p.empStall=.12;
 W.step(s,{special:true},dt);
 assert.equal(p.a,0);assert.equal(p.alt,0);
 for(let i=0;i<10;i++)W.step(s,{},dt);
 W.step(s,{special:true},dt);assert.ok(p.alt>6&&p.a>1.8);
 const f=duel(),kiln=f.cars[1];Object.assign(kiln,{x:650,a:Math.PI,chargeUp:{id:0,until:1.2}});
 W.step(f,{special:true},dt);assert.ok(!kiln.chargeUp);
});

test('full-map rematches rotate through every available chassis and keep each named rival',()=>{
 for(const [id,stage,rival] of [['mall','classic'],['fossil','last-admission',3],['drivein','dead-air',2],['mall','lost-property',1],['ironworks','meltdown',5],['suburbs','hillcrest',4],['pier','classic']]){
  for(let i=0;i<W.GARAGE.length;i++){
   const seen=new Set([i]);
   // Every rematch rolls the two guest slots forward by two cars.
   const rounds=Math.ceil((W.GARAGE.length-1-Number(rival!==undefined&&rival!==i))/2);
   for(let r=0;r<rounds;r++){
    const s=W.create(i,id,stage,'full',r),types=s.cars.map(c=>c.type);
    assert.equal(types[0],i);assert.equal(types.length,4);
    if(rival!==undefined)assert.equal(types[1],rival);
    assert.equal(new Set(types.slice(1)).size,3);
    types.forEach(k=>seen.add(k));
   }
   assert.equal(seen.size,W.GARAGE.length,id+' car '+i);
  }
 }
});

test('Ironworks bay shutters can be rammed through from both ends, with supplies on the way out',()=>{
 const gates=W.create(0,'ironworks','explore','full').props.filter(q=>q.feature==='shutter');
 assert.equal(gates.length,3);
 for(const gate of gates)for(const dir of [-1,1]){
  const s=W.create(0,'ironworks','explore','full'),p=s.cars[0],g=s.props.find(q=>q.name===gate.name&&q.feature==='shutter');
  const x=g.x+g.w/2,y=g.y+g.h/2;
  Object.assign(p,{x:x-dir*410,y,a:dir===1?0:Math.PI,vx:dir*330,vy:0});
  assert.ok(A.passable(s,p,{x:x+dir*410,y},28),gate.name);
  for(let j=0;j<190;j++)W.step(s,{gas:1},dt);
  assert.ok(g.broken&&dir*(p.x-x)>400,gate.name+' '+dir);
  assert.ok(s.events.some(e=>e.type==='route'));
  assert.ok(s.events.some(e=>['overdrive','rail','mortar'].includes(e.type)));
 }
});

test('a rail hit can arc to an exposed rival but not through a solid wall',()=>{
 for(const cover of [false,true]){
  const s=W.create(0,'mall','classic','full');
  s.cars.length=3;s.pickups=[];s.hazards=[];
  s.props=cover?[{kind:'wall',x:590,y:506,w:104,h:20}]:[];
  for(const [i,c] of s.cars.entries())Object.assign(c,{x:i?640:500,y:i===2?580:465,a:0,cool:i?5:0,alt:4,boost:0});
  W.pickup(s.cars[0],'rail');
  for(let i=0;i<6;i++)W.step(s,{fire:true},dt);
  const [,a,b]=s.cars;
  assert.ok(a.hp<a.maxHp);
  assert.equal(b.maxHp-b.hp,cover?0:10);
 }
});

test('classic Compact releases the EMP stall and ends Afterburner Ram',()=>{
 for(const car of [4,5]){
  const s=W.create(car),[me,other]=s.cars;
  s.props=[];s.cars.length=2;
  Object.assign(other,{x:me.x+154,y:me.y,cool:5,alt:5});
  W.step(s,{special:true},dt);
  assert.ok(car===4?other.empStall>1:me.ramBoost>1);
  for(let i=0;i<75;i++)W.step(s,{},dt);
  assert.equal(me.ramBoost,0);assert.equal(other.empStall,0);
 }
});

test('Hunt tracks the selected car through close passes, drops wrecks and leaves Explore alone',()=>{
 const fs=require('node:fs'),vm=require('node:vm'),context={Wreck:W,LCRArenas:A};
 vm.runInNewContext(fs.readFileSync(require.resolve('../dist/atlas.js'),'utf8'),context);
 const atlas=context.LCRAtlas;
 for(const {id} of W.ARENAS){
  const s=W.create(1,id,'classic','full'),p=s.cars[0],target=atlas.hunt(s);
  assert.ok(target?.id);
  assert.ok(atlas.navigate(s).path.length);
  Object.assign(target,{x:p.x+12,y:p.y});
  s.time+=.3;
  assert.equal(atlas.navigate(s).target,target);
  target.hp=0;
  assert.equal(atlas.navigate(s).target,null);
  assert.ok(atlas.hunt(s));atlas.hunt(s);assert.equal(atlas.view(s).target,null);
  const free=W.create(1,id,'explore','full');
  atlas.hunt(free);assert.equal(atlas.view(free).target,null);
 }
});

test('Shield breaks ice for 40 boost, but frozen weapons, cooldowns and EMP still apply',()=>{
 const s=duel(),p=s.cars[0];
 Object.assign(p,{frozen:2,burning:1,energyCool:.05});
 W.step(s,{shield:true},dt);
 assert.ok(p.frozen>0);assert.equal(p.boost,100);
 p.energyCool=0;p.empStall=.08;
 W.step(s,{shield:true},dt);assert.equal(p.boost,100);
 p.empStall=0;
 W.step(s,{mine:true,freeze:true,fire:true,special:true},dt);
 assert.equal(p.boost,100);assert.equal(p.alt,0);
 assert.ok(!s.mines.length&&!s.shots.length);
 W.step(s,{shield:true},dt);
 assert.equal(p.frozen,0);assert.equal(p.burning,0);
 assert.equal(p.boost,60);assert.equal(p.energyCool,4.5);assert.equal(p.shield,2.3);
});
