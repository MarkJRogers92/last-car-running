'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {setup,W}=require('./game-harness.cjs');

function fight(mode='start'){
 const h=setup();
 h.id(mode).click();
 h.run('state.props=[]; state.cars.length=2; Object.assign(state.cars[0],{x:0,y:0,vx:0,vy:0,a:0,z:0,roadZ:0}); Object.assign(state.cars[1],{x:-150,y:0,vx:300,vy:0,a:0,z:0,roadZ:0})');
 return h;
}
test('ordinary matches and waves call out real blindside rams in the driver’s frame',()=>{
 for(const mode of ['start','onslaught']){
  const h=fight(mode),cue=()=>h.run('ramCue(state)');
  assert.equal(cue(),'RAM FROM BEHIND');
  h.run('state.cars[0].a=Math.PI/2');assert.equal(cue(),'RAM FROM RIGHT');
  h.run('state.cars[0].a=-Math.PI/2');assert.equal(cue(),'RAM FROM LEFT');
  h.run('state.cars[0].a=Math.PI');assert.equal(cue(),'','a head-on charge is visible');
  h.run('state.cars[0].a=0; Object.assign(state.cars[1],{vx:240,vy:240,y:-150})');
  assert.equal(cue(),'RAM FROM LEFT');
  h.run('state.cars.push({...state.cars[1],id:2,x:0,y:97,vx:0,vy:-260})');
  assert.equal(cue(),'RAM FROM RIGHT','warn about the first impact');
 }
});
test('a near miss, cover, a slow bump or a hidden rival never gives a ram warning',()=>{
 for(const change of ['{y:45}','{vx:85}','{vx:-300}','{x:-400}','{z:70}','{cloak:1}','{hp:0}','{ram:.5}','{safeUntil:2}']){
  const h=fight();h.run('Object.assign(state.cars[1],'+change+')');
  assert.equal(h.run('ramCue(state)'),'',change);
 }
 const h=fight();
 h.run('state.props=[{kind:"wall",x:-90,y:-65,w:25,h:130}]');
 assert.equal(h.run('ramCue(state)'),'');
 h.run('state.props=[];state.cars[1].vx=0;state.cars[0].vx=-280');
 assert.equal(h.run('ramCue(state)'),'','backing into a parked car');
 h.run('state.cars[0].vx=0;state.cars[1].vx=300;state.cars[0].shield=1');
 assert.equal(h.run('ramCue(state)'),'');
});
test('the last two drivers keep rival health and bearing on screen during a radio contest',()=>{
 const h=fight();
 h.run('state.time=25; Object.assign(state.broadcast,{warned:true,owner:0}); battleHud()');
 assert.equal(h.id('battleLabel').textContent,'ON AIR');
 h.run('state.duel={id:1,at:25};battleHud()');
 assert.equal(h.id('battleLabel').textContent,'FINAL TWO');
 assert.match(h.id('battleLine').textContent,/↓ 15m/);
 h.run('state.cars[1].cloak=2;battleHud()');
 assert.match(h.id('battleLine').textContent,/CLOAKED/);
 assert.doesNotMatch(h.id('battleLine').textContent,/15m/);
});
test('wave survival shows an available repair without losing a pin and counts surviving rivals even at a knockout',()=>{
 const h=fight('onslaught');
 h.run('state.pickups=[{x:0,y:50,kind:"repair",ready:5},{x:230,y:0,kind:"repair",ready:0}];state.cars[0].hp=8;atlas.view(state).target=state.cars[1]');
 assert.equal(h.run('armorGuide(state.cars[0])'),'REPAIR ↑ 23m');
 assert.ok(h.run('atlas.view(state).target===state.cars[1]'));
 h.run('state.cars[0].hp=0;tally(1)');assert.equal(h.id('alive').textContent,'1');
 h.run('tally(0)');assert.equal(h.id('alive').textContent,'0');
});
test('the upgrade card previews the scheduled boss and the director uses the same order after wrapping',()=>{
 const h=setup();h.id('onslaught').click();
 h.run('state.bossLine=["tide","kiln","warden","surveyor"]');
 for(const wave of [1,2,3,5,8,11,14]){
  h.run('state.wave='+wave+';openPerks()');
  if((wave+1)%3){
   assert.equal(h.id('perkTag').textContent,'WAVE '+wave+' CLEARED');continue;
  }
  const name=['TIDEBREAKER','KILN','THE WARDEN','THE SURVEYOR'][((wave+1)/3-1)%4];
  assert.ok(h.id('perkTag').textContent.includes(name));
  h.run('state.waveTimer=.01;for(const r of state.cars.slice(1))r.hp=0;W.step(state,{},1/60)');
  assert.equal(h.run('W.BOSSES[state.cars[1].bossKind].name.toUpperCase()'),name);
 }
});
test('boss warnings catch an approach at detonation while ignoring clear lanes and early exits outside the ring',()=>{
 const h=fight('onslaught');
 h.run('Object.assign(state.cars[1],{x:0,y:0,vx:0,vy:0,boss:true,bossKind:"kiln",bossAct:{r:210,from:0,until:1}});Object.assign(state.cars[0],{x:360,y:0,vx:-200})');
 assert.equal(h.run('bossCue(state)'),'FURNACE. BACK AWAY');
 h.run('state.cars[0].vx=160');assert.equal(h.run('bossCue(state)'),'');
 h.run('state.cars[0].x=64');assert.equal(h.run('bossCue(state)'),'FURNACE. BACK AWAY');
 h.run('state.cars[1].bossAct=null');assert.equal(h.run('bossCue(state)'),'');
});
