'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {W,A,setup}=require('./game-harness.cjs');
const step=(s,n=1,keys={})=>{for(let i=0;i<n;i++)W.step(s,keys,1/60);};
function match(arena='mall',size='full'){
 const s=W.create(0,arena,'classic',size);
 W.setupMatch(s,6,2);return s;
}

test('all full arenas seat five rivals alongside each car, on every starting grid',()=>{
 for(const {id} of W.ARENAS)for(const [i] of W.GARAGE.entries())for(let round=0;round<3;round++){
  const s=W.create(i,id,'classic','full',round);
  s.cars[0].plate='TEST';W.setupMatch(s,6,0);
  assert.equal(s.cars.length,6,id);
  for(const [index,c] of s.cars.entries()){
   assert.equal(c.id,index);assert.equal(c.spec,W.GARAGE[c.type]);
   if(index<4)continue;
   assert.ok(!s.cars.slice(0,index).some(o=>o.type===c.type));
   assert.equal(c.plate,undefined);assert.equal(c.hp,c.spec.hp);
   assert.equal(c.z,s.hills?.length?A.terrainAt(s,c.x,c.y).z:0);
   assert.ok(s.cars.every(r=>r===c||Math.hypot(c.x-r.x,c.y-r.y)>=85));
   assert.ok(s.props.every(p=>p.broken||A.boxDistance(c.x,c.y,p)>23));
  }
 }
});
test('two clean returns, protection, early exit on attack and a final loss',()=>{
 const s=match('pier'),p=s.cars[0];
 s.shots=[];p.seeker=3;p.burning=3;p.frozen=2;p.alt=5;p.armedRemote=1;
 W.damage(s,p,999);
 assert.equal(p.returns,1);assert.equal(W.outcome(s),null);
 step(s,140);assert.equal(p.hp,0);
 step(s,12);
 const fresh=s.cars[0];
 assert.equal(fresh.hp,p.maxHp);assert.equal(fresh.type,p.type);assert.equal(fresh.returns,1);
 assert.equal(fresh.seeker+fresh.alt+fresh.burning+fresh.frozen+fresh.armedRemote,0);
 assert.equal(fresh.boost,100);assert.ok(fresh.safeUntil>s.time);
 W.damage(s,fresh,999);assert.equal(fresh.hp,p.maxHp);
 step(s,1,{fire:true});assert.equal(fresh.safeUntil,undefined);
 W.damage(s,fresh,999);step(s,152);assert.equal(s.cars[0].returns,0);
 assert.equal(W.outcome(s),null);step(s,122);
 W.damage(s,s.cars[0],999);assert.equal(W.outcome(s),'loss');
 assert.equal(s.events.filter(e=>e.type==='respawn'&&e.car===0).length,2);
});
test('simultaneous wrecks cannot end the match or leave returning drivers stacked',()=>{
 for(const size of ['full','compact'])for(const {id} of W.ARENAS){
  const s=match(id,size);
  for(const c of s.cars)W.damage(s,c,999);
  assert.equal(W.outcome(s),null);
  step(s,152);
  for(const c of s.cars){
   assert.ok(c.hp&&c.returns===1,id+' did not rejoin');
   assert.ok(s.cars.every(r=>c===r||Math.hypot(c.x-r.x,c.y-r.y)>50));
  }
 }
});
test('the final rival must exhaust both returns before a win, and the showdown starts once',()=>{
 const s=match();
 for(const c of s.cars.slice(2)){c.returns=0;W.damage(s,c,999);}
 step(s);assert.equal(s.duel.id,1);
 for(let i=0;i<2;i++){
  W.damage(s,s.cars[1],999);assert.equal(W.outcome(s),null);
  step(s,152);assert.ok(s.cars[1].hp);step(s,122);
 }
 W.damage(s,s.cars[1],999);assert.equal(W.outcome(s),'win');
 assert.equal(s.events.filter(e=>e.type==='showdown').length,1);
});
test('garage switches persist without changing story, daily or endurance grids',()=>{
 const g=setup({render:true});g.go();g.id('matchLives').click();g.id('matchCars').click();
 const h=setup({render:true,saved:Object.fromEntries(g.storage)});h.go();
 h.id('start').click();assert.equal(h.run('state.cars.length'),4);assert.equal(h.run('state.cars[0].returns'),2);
 h.key('Escape');h.id('pauseSettings').click();
 assert.equal(h.id('gridToggle').disabled,true);assert.equal(h.id('returnToggle').disabled,true);
 h.id('settingsClose').click();h.id('back').click();h.id('matchCars').click();h.id('settingsOpen').click();h.id('sizeButton').click();h.id('settingsClose').click();
 assert.equal(h.id('matchCars').disabled,true);h.id('start').click();
 assert.equal(h.run('state.cars.length'),4);h.key('Escape');h.id('back').click();h.id('settingsOpen').click();h.id('sizeButton').click();h.id('settingsClose').click();
 h.id('start').click();assert.equal(h.run('state.cars.length'),6);h.key('Escape');h.id('back').click();
 for(const id of ['campaign','circuit','dailyRun','onslaught','bossRush','sprint','explore','shortFuse']){
  h.id(id).click();assert.equal(h.run('mode'),'playing',id);
  assert.ok(h.run('state.cars.every(c=>!c.returns)'),id);
  if(id==='campaign'){
   assert.ok(h.run('state.campaign&&state.matchRules.count===4&&state.matchRules.returns===0&&!state.matchRules.fresh'));
   assert.equal(h.run('state.cars[1].rivalName'),'The Surveyor');
  }else assert.ok(h.run('!state.matchRules'),id);
  h.run('returnToGarage()');
 }
});
test('the pause lineup and live count include waiting drivers and the countdown freezes with Pause',()=>{
 const g=setup({render:true});g.go();g.id('matchLives').click();g.id('start').click();g.go(2);
 g.run('W.damage(state,state.cars[0],999)');g.go(5);
 assert.equal(g.id('alive').textContent,'6');assert.equal(g.id('battleLabel').textContent,'WRECKED');
 g.key('Escape');const t=g.run('state.time');g.go(180);
 assert.equal(g.run('state.time'),t);assert.equal(g.id('driverBoard').hidden,false);
 assert.equal(g.id('driverBoard').children.length,6);
 assert.equal(g.id('driverBoard').children[0].getAttribute('data-state'),'waiting');
 g.key('Escape');g.go(161);assert.equal(g.id('driverBoard').hidden,true);assert.equal(g.id('returns').textContent,'PROTECTED');
 assert.equal(g.run('mode'),'playing');assert.ok(g.run('!state.cars[0].backAt'));
});
test('Short Fuse passes by contact, blocks return tags until separation, and ignores weapons and armor damage',()=>{
 const s=W.create(0,'mall','fuse','compact');W.startFuse(s);
 const [p,c]=s.cars;
 Object.assign(p,{x:144,y:300,a:0,vx:50});Object.assign(c,{x:178,y:300,a:Math.PI,vx:0});
 W.damage(s,p,999);step(s,1,{fire:true,special:true,freeze:true});
 assert.equal(p.hp,p.maxHp);assert.equal(s.shots.length,0);assert.equal(p.alt,0);
 assert.equal(s.fuse.holder,1);assert.equal(s.fuse.passes,1);assert.equal(s.fuse.end,20);
 for(let i=0;i<85;i++){Object.assign(c,{x:p.x+36,y:p.y,vx:0,vy:0});step(s);}
 assert.equal(s.fuse.holder,1);
 c.x=p.x+100;step(s);c.x=p.x+33;c.y=p.y;step(s);
 assert.equal(s.fuse.holder,0);
});
test('Short Fuse waits for gas and ends after three shorter rounds. Play again resets everything except the win',()=>{
 const g=setup({render:true,focus:true});g.go();g.id('shortFuse').click();g.go(20);
 assert.equal(g.run('state.time'),0);g.key('w');g.go(3);g.key('w','keyup');
 for(const [i,span] of [20,16,12].entries()){
  assert.equal(g.run('state.fuse.span'),span);
  g.run('Object.assign(state.fuse,{holder:'+(i+1)+',lock:state.time+2,end:state.time+.02})');g.go(4);
 }
 g.go(160);assert.equal(g.run('mode'),'ended');assert.equal(g.run('career.fuseWins'),1);
 assert.equal(g.run('career.totalWrecks+career.bestScore'),0);
 g.id('again').click();assert.equal(g.run('state.fuse.holder'),0);assert.equal(g.run('state.fuse.heat'),1);
 const h=setup({saved:Object.fromEntries(g.storage)});assert.equal(h.id('fuseBest').textContent,'1 win');
});
