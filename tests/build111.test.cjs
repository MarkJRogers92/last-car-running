'use strict';
// Build 111: First minutes — a fair start on the Pier, three lives until the first win, and one message at a time.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {setup,W}=require('./game-harness.cjs');
const Signal=require('../dist/signal.js'),Shows=require('../dist/shows.js'),Collapse=require('../dist/collapse.js');
const careerKey='lcr-career-v29',prefsKey='lcr-prefs-v31';
const career=data=>({[careerKey]:JSON.stringify(data)});
const lives=q=>Array.from(q.run('state.cars.map(c=>c.returns||0)'));

test('nobody is wrecked in the first ten seconds on Blackwater Pier while the player sits still',()=>{
 for(let car=0;car<W.GARAGE.length;car++)for(const round of [0,2]){
  const s=W.create(car,'pier','classic','full',round);W.setupMatch(s,6,0);
  s.skill='normal';s.night={};s.shows=Shows.setup(1807+round*31+car);Signal.begin(s,Signal.read({}),0);Collapse.begin(s);
  assert.ok(s.cars.filter(c=>c.y>1100&&c.x>-1510&&c.x<-1090).length<2,'one car at most on the west pier');
  for(let i=0;i<600;i++){W.step(s,{},1/60);s.events.length=0;}
  assert.deepEqual(s.cars.slice(1).filter(c=>c.hp<=0).map(c=>c.spec.name),[],'car '+car+', round '+round);
 }
});

test('a new driver has three lives, each rival has one, and the garage says so',()=>{
 const q=setup({render:true});q.go();
 assert.equal(q.id('matchLives').textContent,'3 lives');assert.equal(q.id('returnToggle').textContent,'Only you');
 assert.equal(q.id('matchBrief').textContent,'Six cars, one life each and three for you. Last one running wins.');
 q.id('start').click();q.run('skipIntro()');
 assert.deepEqual(lives(q),[2,0,0,0,0,0]);
 assert.equal(q.id('toast').textContent,'THREE LIVES. LAST CAR RUNNING WINS');
 assert.equal(q.run('matchFormat()'),'6 cars, one life each and three for you');
 // A wreck brings the player back and puts a rival out for good.
 q.run('W.damage(state,state.cars[2],999);W.damage(state,state.cars[0],999)');q.go(3);
 assert.equal(q.run('mode'),'playing');assert.ok(q.run('!!state.cars[0].backAt&&!state.cars[2].backAt'));
 q.run('for(const c of state.cars)if(c.id)c.hp=0');q.go(170);
 assert.ok(q.run('state.cars[0].hp>0'));assert.equal(q.run('state.cars.filter(c=>c.hp>0).length'),1);
});

test('the first win ends the extra lives, and the results say so once',()=>{
 const q=setup();q.go();q.run("start();skipIntro();result('loss');start();skipIntro()");
 assert.deepEqual(lives(q),[2,0,0,0,0,0],'a loss changes nothing');
 q.run("result('win')");assert.match(q.id('endNote').textContent,/That was your first win, so you get one life from now on\./);
 q.run('start();skipIntro()');assert.deepEqual(lives(q),[0,0,0,0,0,0]);
 q.run("result('win')");assert.doesNotMatch(q.id('endNote').textContent,/first win/);
 const r=setup({saved:Object.fromEntries(q.storage)});r.go();assert.equal(r.id('matchLives').textContent,'1 life');
});

test('drivers with a win or a saved rule keep the match they had',()=>{
 for(const saved of [career({driverWins:[0,2]}),career({clearedCars:[3]}),career({arenaRanks:{mall:'A'}}),{[prefsKey]:JSON.stringify({returns:0})}]){
  const q=setup({saved});q.go();q.run('start();skipIntro()');
  assert.deepEqual(lives(q),[0,0,0,0,0,0],JSON.stringify(saved));assert.equal(q.run('state.matchRules.rookie'),undefined);
 }
 const q=setup({saved:{[prefsKey]:JSON.stringify({returns:2})}});q.go();q.run('start();skipIntro()');
 assert.deepEqual(lives(q),[2,2,2,2,2,2]);
});

test('the lives switch goes round every rule, and drops the easy one after a win',()=>{
 const q=setup(),b=q.id('matchLives'),press=()=>{b.click();return b.textContent;};q.go();
 assert.deepEqual([b.textContent,press(),press(),press()],['3 lives','2 respawns','1 life','3 lives']);
 q.run('career.driverWins[0]=1');assert.deepEqual([press(),press(),press()],['2 respawns','1 life','2 respawns']);
 q.run("rivalMatch=true;refreshMatchRules()");assert.equal(b.textContent,'1 life');assert.equal(b.disabled,true);
});

test('the campaign, Onslaught and the other modes still give one life',()=>{
 for(const id of ['campaign','onslaught','bossRush','shortFuse']){
  const q=setup();q.go();q.id(id).click();assert.ok(q.run('state.cars.every(c=>!c.returns)'),id);
 }
});

test('jump points in a lost match set no best score and leave the gentle opening on',()=>{
 const q=setup({focus:true});q.go();q.run("start();skipIntro();match.score=250;result('loss')");
 assert.equal(q.run('career.bestScore'),0);assert.doesNotMatch(q.id('endNote').textContent,/New best score/);
 q.run('start()');assert.equal(q.run('state.matchRules.nextCrown'),30);
 q.run("match.score=900;match.kos=1;result('loss')");
 assert.equal(q.run('career.bestScore'),900);assert.match(q.id('endNote').textContent,/New best score/);
 q.run('start()');assert.equal(q.run('state.matchRules.nextCrown'),7);
 // From then on any higher score counts, with or without a wreck.
 q.run("match.score=950;match.kos=0;result('loss')");assert.equal(q.run('career.bestScore'),950);
 const w=setup();w.go();w.run("start();skipIntro();result('win')");assert.ok(w.run('career.bestScore')>0,'a win always counts');
});

test('the first unlock on offer is one a new driver can reach',()=>{
 const q=setup(),next=more=>q.run('nextUnlock({...career,...'+JSON.stringify(more)+'}).name');
 assert.equal(next({}),'Bone paint');
 assert.equal(next({bestScore:250}),'Bone paint');
 assert.equal(next({bestScore:1000,totalWrecks:1}),'Bone paint');
 assert.equal(next({bestScore:3600,totalWrecks:60}),'Gunmetal paint','close to a score, it counts');
});

test('a knockout waits for the notice and the driver talking, then gets its full time',()=>{
 const q=setup({render:true});q.go();q.run('start();skipIntro()');q.go(2);
 q.run("state.cars.forEach((c,i)=>{c.safeUntil=1e9;});drivers.tick(state,true);toast('NOTICE',1);feed=[];pushFeed('NEWS','ko',2)");
 const news=()=>!q.id('killfeed').hidden,card=()=>!q.id('driverCall').hidden;
 q.go(2);assert.equal(q.id('toast').textContent,'NOTICE');assert.equal(news(),false);
 q.run("drivers.call(state,1,'crown')");q.go(2);assert.equal(card(),false,'the driver waits for the notice');
 let both=0,cards=0,seen=0;
 for(let i=0;i<720;i++){
  q.go();const on=[!!q.id('toast').textContent,card(),news()&&q.id('kf0').textContent==='NEWS'];
  both+=Number(on.filter(Boolean).length>1);cards+=on[1];seen+=on[2];
 }
 assert.equal(both,0,'never two at once');
 assert.ok(cards>130,'the driver was up for '+cards+' frames');assert.ok(seen>105,'the news was up for '+seen+' frames');
});

test('the objective waits for a notice before it appears, but a wreck or the final two never do',()=>{
 const q=setup();q.go();q.run('start();skipIntro();state.time=20');
 const plate=code=>{q.run(code+';battleHud()');return !q.id('battle').hidden&&q.id('battle').attrs['data-kind'];};
 q.run("$('battle').hidden=true;toast('NOTICE',2)");
 assert.equal(plate('state.crown={id:1,end:35,span:15}'),false);
 assert.equal(plate("$('toast').textContent=''"),'crown');
 assert.equal(plate("toast('NOTICE',2)"),'crown','once up, it stays');
 assert.equal(plate("$('battle').hidden=true;state.duel={id:4,at:20}"),'duel');
 assert.equal(plate("$('battle').hidden=true;state.cars[0].backAt=22"),'return');
});
