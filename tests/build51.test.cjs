'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {setup,W}=require('./game-harness.cjs');

for(const compact of [false,true])test('Boss Rush offers two upgrades, finishes on Kiln and retries cleanly '+(compact?'compact':'full'),()=>{
 const q=setup({reduce:true,render:true});
 if(compact)q.id('sizeButton').click();
 q.id('bossRush').click();
 for(const [i,kind] of ['warden','surveyor','kiln'].entries()){
  assert.equal(q.run('state.cars.length'),2);assert.equal(q.run('state.cars[1].bossKind'),kind);
  assert.equal(q.run('state.wave'),i+1);assert.equal(q.run('state.cars[1].type'),W.BOSSES[kind].type);
  q.id('pause').click();assert.match(q.id('endText').textContent,/Boss Rush/);q.id('again').click();
  q.run('state.cars[1].hp=0');q.go(96);
  if(i<2){
   assert.equal(q.run('mode'),'perk');
   assert.match(q.id('perkTag').textContent,/NEXT/);
   q.key('1');q.go(100);assert.equal(q.run('mode'),'playing');
   assert.ok(q.run('Object.keys(state.perks).length')>0);
  }
 }
 assert.equal(q.run('mode'),'ended');assert.equal(q.run('won'),true);
 assert.match(q.id('endTitle').textContent,/Boss Rush clear/);
 assert.equal(q.run('career.rushBest'),3);assert.equal(q.run('career.bestWave'),0);
 assert.equal(q.run('Object.keys(career.arenaRanks).length'),0);
 q.id('again').click();assert.equal(q.run('state.rush'),true);assert.equal(q.run('state.wave'),1);
 assert.equal(q.run('state.perks'),undefined);
 q.run('state.cars[0].hp=0');q.go(96);
 assert.equal(q.run('won'),false);assert.equal(q.run('mode'),'ended');
 q.id('back').click();assert.equal(q.run('mode'),'garage');
 q.id('onslaught').click();assert.equal(q.run('state.rush'),undefined);assert.equal(q.run('state.cars.length'),4);
});
test('mastery goals award paint only for relevant player actions, persist and can be fitted',()=>{
 const kinds=['shot','special','decoy','shot','special','ram','riptide','crossfire'];
 for(const [i,kind] of kinds.entries()){
  const q=setup();q.run('pick('+i+');start()');
  const n=q.run('MASTERY[choice].goal');
  q.run('state.cars[0].alt=6;state.cars[0].ramBoost=1');
  const impact=(k,yes=true)=>q.run('markImpact('+JSON.stringify({by:0,target:1,credited:yes,amount:5,kind:k,ko:false,dx:1,dy:1})+')');
  impact(kind,false);assert.equal(q.run('match.mastery'),undefined);
  for(let j=0;j<n;j++)impact(kind);
  q.run("result('loss')");assert.equal(q.run('career.mastery[choice]'),n);
  const next=setup({saved:Object.fromEntries(q.storage)});
  next.run("pick("+i+");chooseLook('paint',LOOKS.paint.find(p=>p.id==='master'+choice))");
  assert.equal(next.run('state.cars[0].paint'),next.run('MASTERY[choice].color'));
  assert.match(next.id('masteryTask').textContent,/unlocked/);
 }
});
test('a returning rival remembers defeats, signals a straight charge and loses the lock to Cloak',()=>{
 const q=setup({saved:{'lcr-career-v29':JSON.stringify({defeats:[0,1],grudges:{}})}});
 q.run("start();markImpact({by:0,target:1,credited:true,kind:'shot',ko:true,dx:1,dy:0,amount:10});result('win')");
 const restored=setup({saved:Object.fromEntries(q.storage)});
 restored.run("start();skipIntro()");
 assert.equal(restored.run('state.cars[state.vendetta].heat'),2);
 assert.match(restored.id('tip').textContent,/Dodge/);
 const s=restored.run('state'),r=s.cars[s.vendetta],p=s.cars[0];
 s.props=[];s.time=3;s.skill='easy';s.pickups=[];s.hazards=[];
 Object.assign(r,{x:0,y:0,vx:0,vy:0,a:0});Object.assign(p,{x:250,y:0,vx:0,vy:0});
 W.step(s,{},1/60);assert.ok(r.reckoning>s.time);assert.deepEqual(Array.from(s.hunters),[r.id]);
 p.cloak=4;W.step(s,{},1/60);assert.ok(!r.reckoning);
});
