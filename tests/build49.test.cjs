'use strict';
// Build 49: Endless Encore — Onslaught rebalance, WEAPONS table, AI personality, Mutators,
// garage 360° turntable, Daily Run, procedural per-arena music, analog touch & multi-pad support.
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {setup,source,W}=require('./game-harness.cjs');
const Shows=require('../dist/shows.js');
const Sound=require('../dist/sound.js');

const step=(s,n=1,cmd={})=>{for(let i=0;i<n;i++)W.step(s,cmd,1/60);};

test('Onslaught keeps Normal distinct through Wave 6, Easy opens at 7, and caps late damage multiplier',()=>{
 for(const [wave,want] of [[1,2],[4,2],[6,2],[7,null]]){
  const s=W.create(0,'fossil','onslaught','full');s.skill='normal';s.wave=wave;step(s);
  assert.equal(s.hunters?.length??null,want,'normal wave '+wave);
 }
 for(const [wave,want] of [[1,1],[4,2],[6,2],[7,null]]){
  const s=W.create(0,'fossil','onslaught','full');s.skill='easy';s.wave=wave;step(s);
  assert.equal(s.hunters?.length??null,want,'easy wave '+wave);
 }
 const hitAtWave=(wave)=>{
  const s=W.create(0,'mall','onslaught','full');s.skill='hard';s.perks={};s.wave=wave;
  s.props=[];s.pickups=[];s.hazards=[];s.nextDrop=1e9;
  s.cars.forEach((c,i)=>Object.assign(c,{x:i*900,y:0,vx:0,vy:0,cool:9,alt:9,energyCool:9}));
  const p=s.cars[0];s.shots.push({x:p.x-10,y:0,vx:680,vy:0,life:1,owner:1,power:false,bounces:0});
  const hp=p.hp;step(s);return hp-p.hp;
 };
 const base=hitAtWave(6),w20=hitAtWave(20);
 assert.ok(Math.abs(w20/base-1.5)<1e-6,`wave 20 dmg ratio ${w20/base} should cap at 1.5`);
});

test('WEAPONS table differentiates Mortar and Railgun while preserving pack sizes',()=>{
 assert.equal(W.supplies.mortar.pack,2);
 assert.equal(W.supplies.rail.pack,2);
 assert.ok(W.supplies.mortar.refill<W.supplies.rail.refill,'Mortar refills faster than Railgun');
 assert.ok(W.WEAPONS.mortar.cool<W.WEAPONS.rail.cool,'Mortar cools down faster than Railgun');
 assert.ok(W.WEAPONS.mortar.blastR>96,'Mortar has wider blast radius');
 assert.ok(W.WEAPONS.rail.aiAdd>W.WEAPONS.seeker.aiAdd,'AI fires Railgun slower than Seeker');
});

test('AI personality (think & spread) runs cleanly without mutating simulation state keys',()=>{
 assert.ok(W.SKILLS.easy.think>W.SKILLS.normal.think&&W.SKILLS.normal.think>0&&W.SKILLS.hard.think===0);
 assert.ok(W.SKILLS.easy.spread>W.SKILLS.normal.spread&&W.SKILLS.normal.spread>0&&W.SKILLS.hard.spread===0);
 const s=W.create(0,'mall','classic','full');s.skill='easy';
 step(s,30,{gas:1});
 for(const c of s.cars)assert.equal(c.aiPlan,undefined,'aiPlan stays in WeakMap, not on car');
});

test('mutators affect gameplay only when enabled',()=>{
 assert.deepEqual(W.MUTATORS.map(m=>m.id),['mayhem','glass','heavy','blackout','bumper','lowgrav','vampire','hardcore']);
 const hit=(glass)=>{
  const s=W.create(0,'mall','classic','full');s.props=[];s.pickups=[];s.hazards=[];s.nextDrop=1e9;
  if(glass)s.mutators={glass:true};
  s.cars.forEach((c,i)=>Object.assign(c,{x:i*900,y:0,vx:0,vy:0,cool:9,alt:9,energyCool:9}));
  const t=s.cars[1];s.shots.push({x:t.x-10,y:0,vx:680,vy:0,life:1,owner:0,power:false,bounces:0});
  const hp=t.hp;step(s);return hp-t.hp;
 };
 assert.ok(Math.abs(hit(true)/hit(false)-1.5)<1e-6,'Glass Cannon boosts damage by 50%');
 const normalShow=Shows.setup(42),mayhemShow=Shows.setup(42,{mayhem:true});
 assert.ok(mayhemShow.next<normalShow.next&&mayhemShow.rest<normalShow.rest,'Mayhem accelerates Main Events');
});

test('garage orbit shifts view angle purely without mutating car state',()=>{
 const code=source('scene3d.js');
 assert.match(code,/const a=isGarage\?carAngle-\.76\+\(o\.orbit\|\|0\):carAngle;/);
});

test('Daily Run produces deterministic plan per UTC date and persists daily best',()=>{
 const q=setup();
 const p1=q.run("dailyPlan('2026-12-22')"),p2=q.run("dailyPlan('2026-12-22')"),p3=q.run("dailyPlan('2026-12-23')");
 assert.equal(JSON.stringify(p1),JSON.stringify(p2));
 assert.notEqual(p1.seed,p3.seed);
 assert.ok(p1.arena>=0&&p1.arena<W.ARENAS.length);
 q.id('dailyRun').onclick();
 assert.equal(q.run('mode'),'playing');
 assert.equal(q.run('state.daily'),q.run('dailyKey()'));
 assert.equal(q.run('state.onslaught'),true);
 assert.equal(q.run('state.mutators'),undefined,'Daily Run never enables custom mutators');
 q.run("state.wave=5;match.score=3200;result('loss')");
 const saved=JSON.parse(q.storage.get('lcr-career-v29'));
 assert.equal(saved.daily.wave,5);
 assert.equal(saved.daily.score,3200);
 assert.equal(q.id('copySummary').hidden,false,'Copy summary shows after Daily Run');
});

test('procedural arena music loops synthesize finite stereo buffers for fossil, drivein and ironworks',()=>{
 for(const kind of ['fossil','drivein','ironworks']){
  const [L,R]=Sound.paintTrack(kind);
  assert.equal(L.length,R.length);
  assert.ok(L.length>Sound.RATE*6,'loop is at least 6s');
  let peak=0;
  for(let i=0;i<L.length;i++){
   assert.ok(Number.isFinite(L[i])&&Number.isFinite(R[i]),kind+' finite sample');
   peak=Math.max(peak,Math.abs(L[i]),Math.abs(R[i]));
  }
  assert.ok(peak>.1&&peak<=1,kind+' peak '+peak);
 }
});

test('settings toggle analog steering, mutators, and multi-gamepad selects active pad in slot 1',()=>{
 const q=setup();
 q.run("const p0={buttons:Array.from({length:16},()=>({pressed:false,value:0})),axes:[0,0,0,0]};const p1={buttons:Array.from({length:16},()=>({pressed:false,value:0})),axes:[0.72,0,0,0]};navigator.getGamepads=()=>[p0,p1];");
 assert.equal(q.run('input().steer'),0.72,'picks active pad in slot 1');
 assert.equal(q.id('steerToggle').textContent,'Buttons');
 q.id('steerToggle').onclick();
 assert.equal(q.id('steerToggle').textContent,'Pad');
 assert.equal(q.id('steerLeft').hidden,true);
 assert.equal(q.id('steerPad').hidden,false);
 q.id('mutGlass').onclick();
 assert.equal(q.id('mutGlass').textContent,'On');
 q.id('start').onclick();
 assert.equal(q.run('state.mutators.glass'),true);
 // Stick-click guard during active play: single frame of L3 does not toggle attraction
 assert.match(source('game.js'),/if\(b\(10\)\)\{if\(!l3Fired&&\(l3Hold\+=1\/60\)>=\.28\)/);
 assert.match(source('game.js'),/function pickGamepad\(\)/);
});
