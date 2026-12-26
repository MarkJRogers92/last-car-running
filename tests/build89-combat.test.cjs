'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {W,setup}=require('./game-harness.cjs'),I=require('../dist/impact.js'),S=require('../dist/sectors.js');
const step=(s,n=1,control={},hits=[])=>{for(let i=0;i<n;i++)W.step(s,control,1/60,e=>hits.push(e));return hits;};
function field(){
 const s=W.create(10,'mall','classic','full');W.setupMatch(s,4,0);s.night={};
 s.pickups=[];s.props=[];s.hazards=[];s.pads=[];s.bridges=[];
 Object.assign(s.cars[0],{x:460,y:435,a:0,vx:290,vy:0});
 Object.assign(s.cars[1],{x:531,y:435,a:0,vx:0,vy:0,cool:9,alt:9});
 return s;
}
test('a ram into water, a crusher, a transformer or a moving tram awards the driver one knockout',()=>{
 for(const [kind,prop] of [['water',{style:'water'}],['crusher',{visual:'machine'}],['electric',{trigger:'arcBurst'}],['tram',null]]){
  const s=field();
  if(prop)s.props.push({x:600,y:350,w:70,h:160,kind:'wall',...prop});
  else s.hazards.push({kind:'tram',x1:510,x2:790,cx:620,y:435,dir:-1,speed:75});
  const hits=step(s,18,{gas:1});
  assert.ok(hits.some(e=>e.kind==='ram'&&e.by===0&&e.target===1&&e.credited));
  assert.deepEqual(hits.filter(e=>e.ko).map(e=>[e.kind,e.by,e.target,e.credited]),[[kind,0,1,true]]);
  assert.equal(s.matchRules.drivers[0].kos,1);
  assert.equal(!!s.cars[1].sunk,kind==='water');assert.equal(s.hulks.length,kind==='water'?0:1);
 }
});
test('expired shoves, shields, and high jumps cannot trigger an environmental kill',()=>{
 for(const change of [{shoveUntil:0},{shield:1},{safeUntil:1},{z:52}]){
  const s=field(),c=s.cars[1];Object.assign(c,{x:577,vx:260,shovedBy:0,shoveUntil:1},change);
  assert.equal(I.barrier(s,c,{x:600,y:350,w:10,h:120,style:'water'},()=>assert.fail('unsafe kill')),false);
 }
});
const bullet=(x,kind='shot',owner=0)=>({x,y:100,z:0,vx:owner?-460:670,vy:0,owner,life:2,kind});
test('gunfire intercepts hostile explosives in flight and on the ground, respecting altitude and ownership',()=>{
 for(const k of ['seeker','mortar','napalm','mine','remote']){
  const s=field(),q=bullet(518,k,1);s.shots=[bullet(500)];
  if(k==='mine')s.mines.push(q);
  else if(k==='remote'){s.remotes.push(q);s.cars[1].armedRemote=1;}
  else s.shots.push(q);
  step(s);
  assert.ok(s.events.some(e=>e.type==='intercept'&&e.car===0),k);
  assert.equal(q.life,0,k);assert.equal(s.cars[1].armedRemote,0);
  assert.equal(s.shots.filter(q=>q.y===100).length,0);
 }
 for(const change of [{z:60},{owner:0}]){
  const s=field();s.shots=[bullet(500),Object.assign(bullet(518,'seeker',1),change)];step(s);
  assert.ok(!s.events.some(e=>e.type==='intercept'));
 }
});
test('a wreck can be pushed, blocks gunfire, and only detonates once',()=>{
 const s=field(),c=s.cars[1];W.damage(s,c,999);
 const h=s.hulks[0],start=h.x;step(s,6,{gas:1});assert.ok(h.x>start);
 s.time=.6;Object.assign(h,{x:540,y:100,z:0,vx:0,vy:0,a:0});
 s.shots.push(bullet(510));step(s);
 assert.equal(h.fuel,12);assert.ok(!s.shots.some(q=>q.y===100));
 s.shots.push(bullet(510,'rail'));step(s);
 assert.ok(h.blastAt>0);assert.equal(s.events.filter(e=>e.type==='blast'&&e.y===100).length,1);
 s.shots.push(bullet(510,'rail'));step(s);
 assert.equal(s.events.filter(e=>e.type==='blast'&&e.y===100).length,1);
 assert.equal(s.hulks[0],h);
});
test('every expanded full grid fits across arenas, starting rotations and player choices',()=>{
 for(const {id} of W.ARENAS)for(const n of [8,10,12])for(let r=0;r<3;r++)for(const [type] of W.GARAGE.entries()){
  const s=W.create(type,id,'classic','full',r);W.setupMatch(s,n,2);
  assert.equal(s.cars.length,n,id+' '+r+' '+type);
  for(const [i,c] of s.cars.entries()){
   assert.equal(c.id,i);assert.equal(c.spec,W.GARAGE[c.type]);
   assert.ok(!s.cars.slice(0,i).some(q=>W.Dynamics.contact(q,c)),id);
   assert.ok(!s.props.some(p=>!p.broken&&W.Dynamics.wall(c,p)),id+' '+i+' '+type);
  }
  if(n===12&&s.cars[0].type!==s.cars[1].type)assert.ok(s.cars[11].house);
 }
});
test('all twelve can return together without materializing in old wrecks',()=>{
 for(const {id} of W.ARENAS){
  const s=W.create(0,id,'classic','full');W.setupMatch(s,12,2);
  for(const c of s.cars)W.damage(s,c,999);
  step(s,152);
  assert.equal(s.hulks.length,12);
  for(const c of s.cars){
   assert.ok(c.hp>0&&c.returns===1,id);assert.ok(s.hulks.every(h=>!W.Dynamics.contact(c,h)));
  }
 }
});
test('grid and high beam settings persist and the in-match L shortcut changes both',()=>{
 const g=setup();g.id('settingsOpen').click();
 for(const size of [8,10,12]){g.id('gridToggle').click();assert.equal(g.run('prefs.grid'),size);}
 g.id('beamToggle').click();g.id('settingsClose').click();g.id('start').click();
 assert.equal(g.run('state.cars.length'),12);assert.equal(g.run('state.cars[0].highBeam'),true);
 g.key('l');assert.equal(g.run('state.cars[0].highBeam'),false);
 const fresh=setup({saved:Object.fromEntries(g.storage)});assert.equal(fresh.run('prefs.grid'),12);assert.equal(fresh.run('prefs.highBeam'),false);
});
test('a reverse handbrake turn retains velocity and can be released early',()=>{
 for(const hold of [false,true]){
  const s=field(),c=s.cars[0];s.cars.length=1;Object.assign(c,{x:500,y:450,vx:-120,a:0});
  step(s,10,{drift:true,steer:1});assert.ok(c.pivot);
  step(s,35,hold?{drift:true,steer:1}:{});
  assert.ok(!c.pivot);assert.ok(c.vx<0);
  assert.ok(hold?Math.cos(c.a)<-.85:Math.cos(c.a)>.5);
 }
});
test('storm builds, fills puddles and clears as the road dries',()=>{
 const [early,storm,late]=[0,39,93].map(time=>I.weather({time,arena:'mall'}));
 for(const k of ['rain','wet','storm','fog'])assert.ok(storm[k]>early[k]&&storm[k]>late[k]);
 assert.ok(I.weather({time:38.8}).lightning>.9);
});
test('scenery prefetches the next cell before display and retires distant meshes',()=>{
 const a={m:'oak',x:100,y:50,reach:310},b={m:'sign',x:1290,y:150,reach:310},map=S.index([a,b]);
 assert.deepEqual(map.select(0,0),[a]);assert.deepEqual(map.assets(0,0),[a,b]);
 assert.deepEqual(map.select(660,0),[a,b]);assert.deepEqual(map.select(2050,0),[b]);assert.deepEqual(map.assets(-6000,0),[]);
});
test('a burning wreck cooks off once, while a cold wreck waits to be hit',()=>{
 const s=field(),p=s.cars[1];Object.assign(p,{x:850,y:120,burning:2,burnBy:0});W.damage(s,p,999);
 const h=s.hulks[0];step(s,140);assert.equal(h.blastAt,undefined);step(s,10);assert.ok(h.blastAt>=2.4);
 const blasts=[];I.hulkHit(s,h,50,1,blasts);assert.equal(blasts.length,0);
});
test('a wreck follows the slope and leaves the bridge on the lower road',()=>{
 const s=W.create(0,'mall','classic','full');W.setupMatch(s,4,0);
 const b=s.bridges[0],c=s.cars[1];
 Object.assign(c,{x:b.x,y:b.y+b.reach-9,deck:0,roadZ:2,z:2,vx:0,vy:390,a:Math.PI/2});
 W.damage(s,c,999);step(s,40);
 const h=s.hulks[0];assert.equal(h.deck,-1);assert.equal(h.z,0);assert.ok(h.y>b.y+b.reach+24);
});
test('an extended sweep hits the first wreck along the path even in reverse storage order',()=>{
 const s=field();s.time=1;
 const h=x=>({type:0,x,y:100,z:0,a:0,fuel:17,born:0});s.hulks=[h(350),h(190)];
 const q=bullet(500,'rail');assert.ok(I.cover(s,q,100,100,[]));
 assert.equal(s.hulks[0].fuel,17);assert.equal(s.hulks[1].blastAt,s.time);assert.equal(q.x,161);
});
test('a rotated body changes its clearance against walls and incoming shots',()=>{
 const car={type:10,x:0,y:0,z:0,a:0},p={x:26,y:-30,w:20,h:60};
 assert.ok(W.Dynamics.wall(car,p));assert.ok(I.through(car,32,-30,32,30,0));
 car.a=Math.PI/2;assert.equal(W.Dynamics.wall(car,p),null);assert.ok(!I.through(car,32,-30,32,30,0));
});
test('Convoy teammates can shoot past friendly ordnance and intercept hostile missiles',()=>{
 const s=field(),blasts=[];
 s.convoy={team:[0,1,0,1]};
 const friendly=bullet(518,'seeker',2),hostile=bullet(518,'seeker',1);
 s.shots=[bullet(500),friendly,hostile];
 I.intercept(s,1/60,blasts,W.coverBetween,W.allies);
 assert.equal(blasts.length,1);assert.equal(hostile.life,0);assert.equal(friendly.life,2);
});
