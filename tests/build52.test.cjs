'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {setup,W}=require('./game-harness.cjs');
function arrange(type){
 const s=W.create(type,'pier','classic','full');
 s.props=[];s.pickups=[];s.pads=[];s.hazards=[];
 const [p,l,r,f]=s.cars;
 // Some starts are up on the piers, so set the height as well.
 for(const c of s.cars)Object.assign(c,{a:0,x:0,y:0,z:0,vx:0,vy:0,alt:c.id?7:0,cool:7});
 l.y=-160;r.y=160;f.x=160;
 return {s,p,l,r,f};
}
test('Riptide puts out fires in reach and pushes rivals away without crossing a wall',()=>{
 const {s,p,l,r,f}=arrange(6);
 s.props.push({x:-60,y:-95,w:120,h:30,kind:'wall'});
 p.burning=2;p.burnTick=3;
 s.fires=[-160,160,500].map(y=>({x:0,y,life:4,r:30,owner:1}));
 W.step(s,{special:true},1/60);
 assert.equal(p.burning,0);assert.equal(p.alt,7);
 assert.deepEqual(s.fires.map(f=>f.y),[-160,500]);
 assert.equal(l.hp,l.maxHp);assert.equal(r.hp,r.maxHp-12);
 assert.ok(r.vy>80);assert.ok(f.vx>80);
});
test('Crossfire reaches both sides, leaves its owner safe, respects shields and misses straight ahead',()=>{
 const {s,p,l,r,f}=arrange(7);
 r.shield=2;
 W.step(s,{special:true},1/60);
 assert.equal(l.hp,l.maxHp-22);assert.ok(l.burning>0);
 assert.equal(r.hp,r.maxHp-5.5);assert.equal(r.burning,0);assert.equal(f.hp,f.maxHp);
 assert.equal(s.fires.length,6);assert.equal(s.arcs.length,2);
 p.y=80;W.step(s,{special:true},1/60);assert.equal(p.burning,0);
 assert.equal(s.fires.length,6);assert.equal(f.hp,f.maxHp);
});
test('Crossfire cannot reach through cover, and rival drivers can aim both specials',()=>{
 const {s,l}=arrange(7);
 s.props.push({x:-60,y:-95,w:120,h:30,kind:'wall'});
 W.step(s,{special:true},1/60);assert.equal(l.hp,l.maxHp);assert.equal(l.burning,0);
 for(const type of [6,7]){
  const {s,p,l}=arrange(0);
  Object.assign(l,{type,spec:W.GARAGE[type],alt:0});
  W.step(s,{},1/60);assert.ok(l.alt>6);assert.ok(p.hp<p.maxHp);
 }
});
test('all eight drivers can fire and drift on every arena, full or compact',()=>{
 for(const {id} of W.ARENAS)for(const size of ['full','compact'])for(let type=0;type<W.GARAGE.length;type++){
  const s=W.create(type,id,'classic',size);
  for(let i=0;i<3;i++)W.step(s,{gas:1,fire:true,steer:1,drift:true},1/60);
  assert.ok(s.cars[0].cool>0,id+' '+type);
  for(const c of s.cars)assert.ok([c.x,c.y,c.a,c.vx,c.vy,c.hp,c.cool].every(Number.isFinite),[id,size,type,c.id].join(' '));
 }
});
test('six-car saves retain their unlocks, and both pier variants can be launched and retried',()=>{
 const saved={'lcr-career-v29':JSON.stringify({mastery:[6,1,2,3,4,2],clearedCars:[0,1,2,3,4,5],grudges:{suburbs:4}})};
 const q=setup({saved,render:true,reduce:true});
 assert.equal(q.run('career.mastery.join()'),'6,1,2,3,4,2,0,0,0,0,0');
 assert.equal(q.run('career.grudges.suburbs'),4);
 assert.equal(q.run("feats.campaign.have(career)>=LOOKS.plate.find(v=>v.id==='LEGEND').goal"),true);
 q.id('pierArena').click();assert.equal(q.id('pierBrief').hidden,false);
 for(const type of [6,7]){
  q.run('pick('+type+')');q.id('start').click();q.go(2);
  assert.equal(q.run('state.arena'),'pier');assert.equal(q.run('state.cars[0].type'),type);
  assert.equal(q.run('!!state.full'),type===6);
  q.run("result('loss')");q.id('again').click();assert.equal(q.run('state.arena'),'pier');
  q.id('pause').click();q.id('back').click();q.id('sizeButton').click();
  assert.equal(q.id('pierBrief').hidden,type===6);
 }
});
