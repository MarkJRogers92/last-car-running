'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {setup,source,W}=require('./game-harness.cjs');

test('the first full match defers optional distractions across all seven arenas, with no change to progress',()=>{
 for(const [i,{id}] of W.ARENAS.entries()){
  const q=setup();
  q.run('setArena('+i+');start();skipIntro()');
  const {air,matchRules,night}=q.run('state');
  assert.ok(air.first,id);assert.ok(air.darkAt>=44&&air.darkAt<=50);
  assert.deepEqual(Array.from(air.calls,c=>[c.key,c.at]),[['dial0',3.2],['dial5',16]]);
  assert.equal(matchRules.count,6);
  assert.deepEqual(Array.from(q.run('state.cars.map(c=>c.returns)')),[2,0,0,0,0,0],'three lives for a new driver, one for each rival');
  assert.ok(matchRules.bounties&&night.sites[0]&&air.bus&&air.trigger);
  assert.ok(q.run('!atlas.signalVisible(state,state.air.bus)&&!atlas.signalVisible(state,state.air.trigger)'));
  assert.ok(q.run('atlas.signalVisible(state,state.night.sites[0].pin)'));
  q.key('n');assert.ok(q.run('atlas.view(state).target===state.air.bus&&atlas.signalVisible(state,state.air.bus)'));
  q.run('atlas.clear(state);state.time=16');assert.ok(q.run('atlas.signalVisible(state,state.air.bus)&&!atlas.signalVisible(state,state.air.trigger)'));
  q.run('state.time=24');assert.ok(q.run('atlas.signalVisible(state,state.air.trigger)'));
  q.run('returnToGarage();start()');assert.ok(q.run('state.air.first'),'quitting does not count');
  q.run("result('loss');returnToGarage();setArena("+(i+1)%W.ARENAS.length+");start()");
  const next=q.run('state.air');assert.ok(!next.first);
  assert.equal(next.calls[1].at,8.7);assert.equal(next.calls[2].at,13.1);assert.ok(next.darkAt<=26);
  const reload=setup({saved:Object.fromEntries(q.storage)});reload.run('start()');
  assert.ok(!reload.run('state.air.first'));
 }
});
test('finding Bus 13 before the tip cancels the stale search prompt',()=>{
 const q=setup();q.run('start();state.time=16;state.air.collected=true;tickStation();tickStation()');
 assert.equal(q.run('state.air.calls.length'),0);
 assert.ok(q.id('driverCall').hidden);
});
test('a first-time call-out, a compact match and a deliberate blackout keep their rules',()=>{
 const q=setup();q.run('career.signal.invite=3;start()');
 assert.ok(q.run('state.air.called&&!state.air.first'));assert.equal(q.run('state.air.calls[1].key'),'call3');
 q.run('returnToGarage();career.signal.invite=null;toggleSize();start()');
 assert.ok(q.run('!state.air.first&&!state.air.bus'));
 q.run('returnToGarage();toggleSize();start();W.hitProp(state,state.props.find(p=>p.model==="relay"),50,0,0)');
 assert.ok(q.run('state.air.first&&state.air.intercept&&state.air.darkAt<4'));
});
test('one Bad Blood dialog switches tabs, preserves focus, and keeps driver changes in the garage',()=>{
 const q=setup({focus:true});q.id('meetDriver').click();
 assert.equal(q.id('airDesk').hidden,false);assert.equal(q.id('driverFiles').hidden,false);
 q.key('ArrowRight');const driver=q.id('fileDriver').textContent;
 q.key('ArrowDown');assert.equal(q.id('rivalPanel').hidden,false);
 q.key('ArrowDown');assert.equal(q.id('tapePanel').hidden,false);
 q.key('ArrowDown');assert.equal(q.id('fileDriver').textContent,driver);
 q.id('fileDrive').click();assert.equal(q.run('choice'),1);
 assert.ok(q.id('airDesk').hidden&&q.run('document.activeElement===$("meetDriver")'));
 q.run('start();pause()');q.id('airPause').click();q.id('airDrivers').click();
 assert.ok(q.id('fileDrive').hidden&&q.id('fileOutfit').hidden);
 q.key('ArrowRight');q.id('fileDrive').click();assert.equal(q.run('choice'),1);
 q.key('Escape');assert.ok(q.run('mode==="paused"&&document.activeElement===$("airPause")'));
});
test('repair direction follows the car and never replaces a pin or targets a cooldown',()=>{
 const q=setup();q.run(`start();atlas.bus(state); Object.assign(state.cars[0],{x:0,y:0,a:0,hp:10});
 state.pickups=[{x:30,y:0,kind:'repair',ready:30},{x:0,y:200,kind:'repair',ready:0},{x:0,y:1,kind:'weapon',ready:0}]`);
 const guide=()=>q.run('armorGuide(state.cars[0])');
 assert.equal(guide(),'REPAIR → 20m');
 q.run('state.cars[0].a=Math.PI/2');assert.equal(guide(),'REPAIR ↑ 20m');
 q.run('state.pickups[1].ready=50');assert.equal(guide(),'LOW ARMOR');
 q.run('state.time=31');assert.equal(guide(),'REPAIR ← 3m');
 assert.ok(q.run('atlas.view(state).target===state.air.bus'));
 q.run('state.cars[0].hp=state.cars[0].maxHp');assert.equal(guide(),q.run('state.cars[0].spec.name'));
});
test('87.3 FM card skips temporarily, tracks settings, yields to warnings and expires during play',()=>{
 const audio={enabled:true,musicEnabled:true,trackKey:'fm-mall',engine(){},effect(){},fire(){},
  setStation(key,once){if(once){this.trackKey=key;this.onTrack();}}};
 const q=setup({audio});q.run("fmTracks.push({key:'fm-mall',title:'Closing Time'},{key:'fm-ironworks',title:'Cold Forged'});start()");q.go(3);
 assert.equal(q.id('nowPlaying').hidden,false);assert.equal(q.id('nowTitle').textContent,'Closing Time');
 q.id('nowPlaying').click();q.go();assert.equal(q.id('nowTitle').textContent,'Cold Forged');assert.equal(q.run('prefs.station'),undefined);
 q.run('tell.hidden=false;songCard(.05)');assert.ok(q.id('nowPlaying').hidden);
 q.go();assert.ok(!q.id('nowPlaying').hidden);
 q.run('pause()');assert.ok(q.id('nowPlaying').hidden);q.go(45);q.run('pause()');q.go();assert.ok(!q.id('nowPlaying').hidden);
 q.go(184);assert.ok(q.id('nowPlaying').hidden);
 audio.musicEnabled=false;q.run('returnToGarage();start()');q.go();assert.ok(q.id('nowPlaying').hidden);
});
test('quick skip leaves automatic and pinned radio settings intact, including failure recovery',()=>{
 const media=[],box={Audio:class{constructor(src){this.src=src;media.push(this);}play(){}pause(){}}};
 vm.runInNewContext(source('sound.js'),box);
 const a=box.LCRAudio.create();a.setStation('auto');a.setArena('mall');a.toggleMusic();
 a.setStation('fm-pier',true);assert.equal(a.trackKey,'fm-pier');assert.equal(a.skipping,true);
 a.setDuel();assert.equal(a.trackKey,'bgm-duel');assert.equal(a.skipping,false);
 a.setStation('fm-drivein');a.setStation('fm-boss',true);media.at(-1).onerror();assert.equal(a.trackKey,'fm-drivein');
 a.setStation('bgm-grudge',true);a.setArena('suburbs');assert.equal(a.trackKey,'fm-drivein');
});
