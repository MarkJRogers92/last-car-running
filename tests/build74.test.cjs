'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const {setup,source,W}=require('./game-harness.cjs');
const key='lcr-career-v29',save=data=>({[key]:JSON.stringify(data)});
// Drive the real damage and attribution path with an armed mine.
function wreck(q,owner,target){
 q.run(`{
  const c=state.cars[${target}];c.hp=1;
  state.mines.push({x:c.x,y:c.y,z:c.z,kind:'mine',life:.8,owner:${owner}});
  W.step(state,{},1/60,markImpact);
 }`);
 assert.equal(q.run('state.cars['+target+'].hp'),0);
}

test('a knockout books the actual driver on the next grid, a rematch pays once and both records survive reload',()=>{
 const q=setup();q.run('prefs.returns=0;start()');
 const opponent=q.run('state.cars[4].type');
 wreck(q,4,0);q.run("result('loss')");
 assert.equal(q.run('career.rematches.mall'),opponent);
 assert.equal(q.run('career.records['+opponent+'].them'),1);
 assert.equal(q.id('slipTitle').textContent,'Next rematch');
 const r=setup({saved:Object.fromEntries(q.storage)});
 r.id('rematchTicket').click();assert.equal(r.id('recordThem').textContent,1);r.key('Escape');
 r.run('pick(9);round=2;prefs.returns=2;start();skipIntro()');
 const slot=r.run('state.rematch');
 assert.equal(r.run('state.cars[state.rematch].type'),opponent);
 assert.match(r.id('speaker').textContent,/REMATCH/);
 wreck(r,0,slot);
 assert.equal(r.run('match.score'),900);
 assert.equal(r.run('state.rematch'),undefined);
 assert.equal(r.run('career.records['+opponent+'].you'),0);
 r.run('state.time+=3;W.step(state,{},1/60,markImpact);state.time+=3.5');
 wreck(r,0,slot);
 assert.equal(r.run('match.score'),1400);
 r.run("result('win')");
 assert.equal(r.run('career.rematches.mall'),undefined);
 const saved=JSON.parse(r.storage.get(key));
 assert.deepEqual(saved.records[opponent],{you:2,them:1,settled:1});
 assert.match(r.id('slipTitle').textContent,/400/);
});

test('rematches never displace a home driver or grudge, duplicate the same opponent, or borrow their stats',()=>{
 for(const {id} of W.ARENAS)for(const size of ['compact','full'])for(const count of [4,6])for(let k=0;k<11;k++){
  const s=W.create(0,id,'classic',size,1,8),home=s.cars.find(c=>c.rivalName),type=home?.type;
  W.setupMatch(s,count,2,false,undefined,k);
  const group=s.cars.slice(1);
  assert.equal(s.cars.length,size==='full'?count:4);
  assert.equal(s.cars[s.rematch].type,k);assert.equal(s.cars[s.vendetta].type,8);
  assert.equal(s.matchRules.fresh[s.rematch].type,k);
  if(home)assert.equal(home.type,type);
  assert.equal(new Set(group.map(c=>c.type)).size,group.length);
  for(const c of group){assert.equal(c.spec,W.GARAGE[c.type]);assert.equal(c.maxHp,c.spec.hp);}
 }
});

test('first-life losses, quitting, other arenas and side modes preserve a rematch, a hazard books no new rival',()=>{
 const q=setup({saved:save({rematches:{mall:0},records:[{you:3,them:1}]})});
 q.run('prefs.returns=2;start();skipIntro()');
 wreck(q,2,0);
 assert.equal(q.run('match.eliminator'),undefined);
 q.run('returnToGarage()');
 assert.equal(q.run('career.records[0].them'),1);
 for(const action of ['start(true)','start(false,true)','startCampaign()','startFuse()','start(false,true,null,true)','startSprint()']){
  q.run(action);assert.equal(q.run('state.rematch'),undefined,action);
  q.run('returnToGarage()');
 }
 q.run("setArena(1);start();result('win');returnToGarage();setArena(0)");
 assert.equal(q.run('career.rematches.mall'),0);assert.ok(!q.id('rematchTicket').hidden);
 q.run("prefs.returns=0;start();skipIntro();markImpact({by:-1,target:0,ko:true,credited:false,kind:'fire',amount:1});result('loss')");
 assert.equal(q.run('career.rematches.mall'),undefined);
 assert.equal(q.run('career.records[0].them'),1);
 assert.equal(q.id('slipTitle').textContent,'Rematch missed');
});

test('a new eliminator can follow a settled score, and final replay impacts cannot add wrecks',()=>{
 const q=setup({saved:save({rematches:{mall:10},records:[{settled:3},{settled:1}]})});
 q.run('prefs.returns=0;start();skipIntro()');
 const slot=q.run('state.rematch'),other=slot===1?2:1,next=q.run('state.cars['+other+'].type');
 assert.equal(q.run("earned(LOOKS.plate.find(p=>p.id==='EVEN'))"),false);
 wreck(q,0,slot);wreck(q,other,0);
 q.run("beginFinale('loss');markImpact({by:0,target:2,credited:true,ko:true,amount:5});result('loss')");
 assert.equal(q.run('career.rematches.mall'),next);assert.equal(q.run('career.records.reduce((a,r)=>a+r.you,0)'),1);
 assert.ok(q.run("earned(LOOKS.plate.find(p=>p.id==='EVEN'))"));
 assert.match(q.id('slipNote').textContent,/Principal Knox/);
 q.run("returnToGarage();chooseLook('plate',LOOKS.plate.find(p=>p.id==='EVEN'));start()");
 assert.equal(q.run('state.cars[0].plate'),'EVEN');
});

test('the rematch marker respects cloak and Hunt still puts crowns and live paybacks first',()=>{
 const q=setup({saved:save({rematches:{mall:9}})});
 q.run('start();skipIntro();battleHud()');
 assert.equal(q.id('battleLabel').textContent,'REMATCH');
 const slot=q.run('state.rematch'),other=slot===1?2:1;
 assert.equal(q.run('atlas.hunt(state).id'),slot);
 q.run('atlas.clear(state);state.cars[state.rematch].cloak=1;battleHud()');
 assert.ok(q.id('battle').hidden);
 assert.notEqual(q.run('atlas.hunt(state).id'),slot);
 q.run('atlas.clear(state);state.cars[state.rematch].cloak=0;state.matchRules.drivers[0].foe='+other);
 assert.equal(q.run('atlas.hunt(state).id'),other);
 q.run('atlas.clear(state);state.crown={id:5}');
 assert.equal(q.run('atlas.hunt(state).id'),5);
});

test('invalid records are discarded and pre-existing unlocks and rivalries stay intact',()=>{
 const q=setup({saved:save({rematches:{mall:'2',pier:11,fossil:0,bogus:8},records:[{you:-2,them:1.5,settled:'3'},null],driverWins:[4],grudges:{mall:7}})});
 assert.equal(q.run('JSON.stringify(career.rematches)'),'{"fossil":0}');
 assert.equal(q.run('career.records.length'),11);assert.ok(q.run('career.records.every(r=>!r.you&&!r.them&&!r.settled)'));
 assert.equal(q.run('career.driverWins[0]'),4);
 q.run('start()');assert.equal(q.run('state.cars[state.vendetta].type'),7);
});

test('radio tracks switch cleanly, preserve mute, and fall back to the selected arena on missing media',()=>{
 const media=[],box={Audio:class{
  constructor(url){this.url=url;media.push(this);}
  play(){this.playing=true;}
  pause(){this.playing=false;}
 }};
 vm.runInNewContext(source('sound.js'),box);
 const a=box.LCRAudio.create(),playing=()=>media.filter(e=>e.playing);
 a.setArena('suburbs','grudge');assert.equal(media.length,0);a.toggleMusic();
 assert.match(playing()[0].url,/radio\/bgm-grudge/);
 a.setDuel();assert.equal(playing().length,1);assert.match(playing()[0].url,/radio\/bgm-duel/);
 media[0].onerror();assert.equal(playing().length,1);
 media[1].playing=false;media[1].onerror();assert.match(playing()[0].url,/bgm-suburbs/);
 a.toggleMusic();a.setDuel();a.setHidden(true);a.setHidden(false);assert.equal(playing().length,0);
 a.setArena('mall');a.toggleMusic();assert.match(playing()[0].url,/audio\/bgm\.mp3/);
});

test('every rematch line and action cue ships as distinct local audio, cached for offline play',()=>{
 const q=setup(),box={self:{registration:{scope:'https://example.test/'},addEventListener(){}},Request};
 vm.runInNewContext(source('sw.js')+';this.files=audioFiles.filter(f=>f.startsWith("radio/"));',box);
 const clips=new Set();
 assert.equal(box.files.length,20);
 for(const file of box.files){
  const bytes=fs.readFileSync(path.join(__dirname,'../dist',file.split('?')[0]));
  assert.ok(bytes.length>4000);clips.add(bytes.toString('base64'));
 }
 assert.equal(clips.size,20);
 assert.equal(q.run('new Set(LCRDrivers.cast.map(d=>d.rematch)).size'),11);
 for(let i=0;i<11;i++)assert.ok(box.files.includes('radio/vo-rematch'+i+'.mp3?v=74'));
});

test('leaving a lesson restores the correct garage ticket and returns focus to it',()=>{
 const q=setup({saved:save({rematches:{mall:0,pier:10}}),focus:true});
 q.run('setArena(5);startLesson();returnToGarage()');
 assert.match(q.id('ticketName').textContent,/Principal Knox/);
 q.id('rematchTicket').click();q.key('Escape');
 assert.ok(q.run("document.activeElement===$('rematchTicket')"));
});

test('driver specials use distinct close effects and do not broadcast remote attacks across town',()=>{
 const sound=[],q=setup({audio:{enabled:true,effect:(...e)=>sound.push(e),engine(){}}});
 q.run('start()');sound.length=0;
 for(const type of ['fareRush','tiltRebound','crossingGuard']){
  q.run(`playEvent({type:'${type}',car:0});playEvent({type:'${type}',car:1,x:9999,y:9999})`);
 }
 assert.deepEqual(sound.map(a=>a[0]),['fareRush','tiltRebound','crossingGuard']);
});
