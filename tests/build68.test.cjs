'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {setup,W}=require('./game-harness.cjs'),Sprint=require('../dist/sprint.js');

test('every car can drive the six reverse courses from the grid to the final gate',()=>{
 for(const {id} of W.ARENAS)for(const [car,spec] of W.GARAGE.entries()){
  const s=W.create(car,id,'explore','full'),p=s.cars[0],r=Sprint.start(s,id,null,null,{reverse:true});
  const distance=Math.hypot(p.x-r.gate.x,p.y-r.gate.y);
  assert.ok(distance>Sprint.radius&&distance<=601,id+' should start just behind its first arch');
  // Steer toward each gate and brake before corners using normal game inputs.
  while(r.gate&&r.ticks<60*60){
   const g=r.gate,a=Math.atan2(g.y-p.y,g.x-p.x)-p.a,e=Math.atan2(Math.sin(a),Math.cos(a));
   const d=Math.hypot(g.x-p.x,g.y-p.y),v=Math.hypot(p.vx,p.vy);
   const brake=g.turn&&d<Math.max(195,v*.69)&&v>215;
   W.step(s,{steer:Math.max(-1,Math.min(1,e*3.5)),gas:brake?-1:1,boost:Math.abs(e)<.17&&(d>365||!g.turn),fire:true,special:true},1/60);
   assert.equal(s.shots.length,0);
   s.events.length=0;Sprint.tick(s);
  }
  assert.equal(r.splits.length,6,spec.name+' on '+id+' stalled at gate '+r.gate?.checkpoint);
  assert.ok(Sprint.readLine({car,splits:r.splits},{car,end:r.ticks,line:r.line}));
 }
});

// Put each checkpoint under the car for repeatable save and reload checks.
function finish(g,wait=0){
 g.key('w');g.go(3+wait);
 for(let i=0;i<6;i++){
  g.run('(()=>{const q=state.sprint.gate;Object.assign(state.cars[0],{x:q.x,y:q.y,deck:q.deck,vx:0,vy:0});})()');
  g.go(4);
 }
 g.key('w','keyup');assert.equal(g.run('mode'),'ended');
}
const reload=g=>setup({render:true,saved:Object.fromEntries(g.storage)});
const savedMall=g=>JSON.parse(g.storage.get('lcr-career-v29')).sprints.mall;
test('a first-ever Reverse finish survives reload and a later forward record, earning Gold once',()=>{
 const g=setup({render:true});g.go();g.id('sprintDirToggle').click();g.id('sprint').click();finish(g);
 const rev=savedMall(g).rev;
 assert.equal(rev.car,0);assert.equal(savedMall(g).splits,undefined);
 assert.ok(g.storage.has('lcr-sprint-v1-mall-rev'));assert.ok(!g.storage.has('lcr-sprint-v1-mall'));
 assert.equal(g.id('medalStamp').textContent,'Gold');
 assert.equal(g.run('splitRows[0].gap.getAttribute("data-ahead")'),'even');
 const h=reload(g);h.go();
 assert.equal(h.run('feats.sprintGold.have(career)'),1);
 assert.match(h.id('sprintBest').textContent,/Rev.*0:/);
 h.id('sprint').click();assert.ok(h.run('state.sprint.ghost'));
 h.key('Escape');h.id('back').click();h.id('sprintDirToggle').click();h.id('sprint').click();
 assert.equal(h.run('state.sprint.best'),null);finish(h,6);
 assert.deepEqual(savedMall(h).rev,rev);assert.ok(savedMall(h).splits);
 assert.equal(reload(h).run('feats.sprintGold.have(career)'),1);
});
test('This car never borrows a ghost and keeps a slower car visible past the course record',()=>{
 const g=setup({render:true});g.go();g.id('sprintGhostToggle').click();g.id('sprint').click();finish(g);
 const fastest=savedMall(g).splits.at(-1),line=g.storage.get('lcr-sprint-v1-mall');
 g.id('back').click();g.run('pick(1)');g.id('sprint').click();
 assert.equal(g.run('state.sprint.ghost'),null);assert.equal(g.run('state.sprint.best'),null);
 finish(g,40);
 const best=savedMall(g);
 assert.equal(best.car,0);assert.ok(best.byCar[1]>fastest);
 assert.equal(g.storage.get('lcr-sprint-v1-mall'),line);
 const h=reload(g);h.go();h.run('pick(1)');h.id('sprint').click();
 assert.equal(h.run('state.sprint.ghostCar'),1);
 assert.deepEqual(Array.from(h.run('state.sprint.best.splits')),best.carSplits[1]);
 h.key('w');h.go(fastest+3);assert.ok(h.run('state.sprint.echo'));
 h.go(best.byCar[1]);assert.equal(h.run('state.sprint.echo'),null);
});
test('damaged records stay isolated and a ghost recorded on the old grid stays out of view',()=>{
 const rev={car:1,splits:[1,2,3,4,5,6],byCar:{0:8,1:6},carSplits:{0:[1,2,3,4,5,9],1:[1,2,3,4,5,6]}};
 const records=Sprint.records({mall:{car:-1,rev},pier:{...rev,rev:{car:1,splits:[]}}},8);
 assert.ok(records.mall.rev);assert.equal(records.mall.rev.carSplits[0],undefined);
 assert.deepEqual(records.mall.rev.carSplits[1],rev.splits);
 assert.equal(records.pier.rev,undefined);assert.deepEqual(records.pier.splits,rev.splits);
 const s=W.create(1,'mall','explore','full'),p=s.cars[0];
 const r=Sprint.start(s,'mall',rev,[p.x,p.y,0,0,p.x,p.y,0,0],{reverse:true});
 assert.equal(r.ghost,null);assert.equal(r.best,rev);
});
test('Photo Mode freezes Explore, isolates controls and returns to the screen it came from',()=>{
 const g=setup({render:true,focus:true});g.go();g.id('explore').click();g.go(4);
 const time=g.run('state.time'),camera=g.run('prefs.camera');
 g.key('o');for(const k of ['i','m','c',' ','w','+','ArrowRight'])g.key(k);
 g.id('photoGrid').click();g.go(20);
 assert.equal(g.run('mode'),'photo');assert.equal(g.run('state.time'),time);
 assert.equal(g.run('prefs.camera'),camera);assert.ok(g.run('photoZoom>1&&photoOrbit!==0&&photoTilt!==0'));
 assert.equal(g.id('photoGrid').getAttribute('aria-pressed'),'true');
 g.id('photoReset').click();assert.ok(g.run('photoZoom===1&&!photoOrbit&&!photoTilt'));
 g.key('Escape');g.go(3);assert.equal(g.run('mode'),'playing');assert.ok(g.run('state.time')>time);
 assert.ok(g.run('!state.shots.length&&!keys.size&&!inventoryOpen'));
 g.key('Escape');g.id('photoMode').click();assert.equal(g.run('mode'),'photo');
 assert.equal(g.id('photoGrid').getAttribute('aria-pressed'),'false');
 g.id('photoExit').click();assert.equal(g.run('mode'),'paused');assert.ok(g.id('photoMode').focused);
});
test('Bumper Cars blocks weapon drops, firing and gun upgrades but keeps boost moves and repairs',()=>{
 const g=setup({render:true});g.go();g.id('mutBumper').click();g.id('onslaught').click();g.go(2);
 const s=g.run('state');assert.ok(s.mutators.bumper);
 assert.ok(s.pickups.every(q=>!W.supplies[q.kind]?.field));
 g.key('i');g.key(' ');g.go(8);assert.equal(g.run('inventoryOpen'),false);
 assert.equal(s.shots.length,0);assert.equal(s.cars[0].cool,0);
 W.step(s,{shield:true},1/60);assert.ok(s.cars[0].shield>0);
 s.pickups=[];
 for(const drop of ['rail','seeker','weapon','repair'])W.hitProp(s,{kind:'gate',drop,hp:1,x:10,y:10,w:12,h:10},15,1,1);
 assert.deepEqual(s.pickups.map(q=>q.kind),['repair']);
 s.bossLine=['warden'];s.boss=true;
 const offered=W.perkOffer(s,100).map(p=>p.id);
 for(const id of ['reload','crate','encore','drift','twin','demolition','wingman']){
  assert.ok(!offered.includes(id),id);assert.equal(W.takePerk(s,id),false);
 }
 assert.equal(W.takePerk(s,'battery'),true);
 const ordinary=W.create(0,'mall','classic','full');W.step(ordinary,{fire:true},1/60);
 assert.ok(ordinary.shots.some(q=>q.owner===0));
});
test('a player fire pool shatters a frozen rival and resolves the blast in the same step',()=>{
 const s=W.create(0,'mall','onslaught','full'),v=s.cars[1],hp=v.hp;
 assert.ok(W.takePerk(s,'thermal'));v.frozen=2;
 s.fires=[{x:v.x,y:v.y,z:v.z||0,r:45,owner:0,life:3}];
 W.step(s,{},1/60);
 assert.equal(s.events.filter(e=>e.type==='shatter').length,1);
 assert.equal(v.frozen,0);assert.equal(v.burning,0);assert.ok(v.hp<hp);
});
