'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {setup,W}=require('./game-harness.cjs');
const relay=s=>s.props.find(p=>p.model==='relay');
function begin(arena){
 const q=setup();q.run('setArena('+W.ARENAS.findIndex(a=>a.id===arena)+');start();skipIntro()');
 return q.run('state');
}
test('a rival who runs over the Drive-In relay does not bring the blackout forward',()=>{
 const s=begin('drivein'),due=s.air.darkAt;let hit;
 assert.ok(s.air.first&&due>=44);
 while(s.time<5&&!hit){s.events=[];W.step(s,{},1/60,()=>{});hit=s.events.find(e=>e.type==='switchOff');}
 assert.ok(hit&&hit.car>0,'June Static still knocks it down');
 assert.equal(s.air.darkAt,due);assert.ok(!s.air.intercept);assert.equal(s.air.dim,0);
});
test('the player can still cut the lights from the first second',()=>{
 for(const by of [0,undefined]){
  const s=begin('drivein');
  W.hitProp(s,relay(s),50,0,0,by===undefined?undefined:Object.assign(()=>{},{by}));
  assert.ok(s.air.intercept&&s.air.darkAt<4);
 }
 const s=begin('mall'),due=s.air.darkAt;
 W.hitProp(s,relay(s),50,0,0,Object.assign(()=>{},{by:3}));
 assert.ok(relay(s).broken);assert.equal(s.air.darkAt,due);
});
test('the page, the room check and the offline copy agree on the build',()=>{
 const read=f=>require('node:fs').readFileSync(require('node:path').join(__dirname,'../dist',f),'utf8');
 const label=read('index.html').match(/id="buildLabel">BUILD (\d+)</)?.[1];
 assert.ok(label,'game.js reads the number from this label');
 assert.equal(read('net.js').match(/DEFAULT_BUILD = (\d+)/)[1],label);
 assert.equal(read('sw.js').match(/CACHE\s*=\s*'lcr-v(\d+)'/)[1],label);
});
