'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
const {setup,W,A}=require('./game-harness.cjs');
const T=require('../dist/traffic.js'),Race=require('../dist/race.js');
function convoy(id,attack=false){
 const s=W.create(0,id,'classic','full');
 W.setupMatch(s,6,0,false);delete s.matchRules;
 s.skill='normal';s.panels=true;s.assist=true;
 T.beginConvoy(s,id,{attack});return s;
}
test('all convoy starting grids have three escorts, three pursuers, and clear terrain',()=>{
 for(const {id} of W.ARENAS)for(const attack of [false,true]){
  const s=convoy(id,attack),q=s.convoy;
  assert.equal(q.team[0],Number(attack));
  for(const c of s.cars){
   assert.ok(s.cars.every(a=>a===c||Math.hypot(c.x-a.x,c.y-a.y)>44),id);
   assert.ok(s.props.every(o=>o.broken||A.boxDistance(c.x,c.y,o)>34),id);
   assert.ok(A.passable(s,c,q.target,22),id);
   assert.ok(Math.hypot(c.x-q.target.x,c.y-q.target.y)<1000,id);
  }
  assert.ok(T.present(s,s.cars[attack?1:0],q),id);
  const total=q.path.slice(1).reduce((n,p,i)=>n+Math.hypot(p.x-q.path[i].x,p.y-q.path[i].y),0);
  assert.ok(Math.abs(total-q.length)<.001,id);
 }
});
test('a shot passes a teammate, ignores protected returns and hits a hostile car',()=>{
 const s=convoy('mall',true),[p,enemy,ally,protectedDriver]=s.cars;
 s.cars.length=4;s.pads=[];s.props=[];s.pickups=[];s.hazards=[];
 for(const [i,c] of [p,ally,protectedDriver,enemy].entries())Object.assign(c,{x:i*90,y:0,a:0,cool:i?30:0,alt:30,frozen:i?6:0});
 protectedDriver.safeUntil=3;
 assert.equal(W.lockOn(s,p),enemy);
 W.step(s,{fire:true},1/60);
 for(let i=0;i<29;i++)W.step(s,{},1/60);
 assert.equal(ally.hp,ally.maxHp);assert.equal(protectedDriver.hp,protectedDriver.maxHp);
 assert.ok(enemy.hp<enemy.maxHp);
});
test('attacks damage the carrier only for raiders, and escort shielding uses the visible ring',()=>{
 for(const attack of [false,true]){
  const s=convoy('mall',attack),q=s.convoy,p=s.cars[0];
  for(const c of s.cars.slice(1))Object.assign(c,{x:c.id*100,y:950,frozen:5,cool:99,alt:99});
  Object.assign(p,{x:q.target.x-130,y:q.target.y,a:0});
  s.props=[];s.pads=[];s.pickups=[];
  W.step(s,{fire:true},1/60);
  for(let i=0;i<16;i++)W.step(s,{},1/60);
  assert.equal(q.carrierHP<100,attack);
  assert.ok(q.ringTime[0]>0);
  assert.ok(Math.abs(100-q.carrierHP-q.damageBy[0])<1e-6);
  if(!attack)continue;
  const escort=s.cars[1];
  Object.assign(escort,{x:q.target.x+q.zone.r-1,y:q.target.y,z:80});
  T.tick(s,0);assert.equal(q.defenders,0);
  const before=q.carrierHP;T.hitConvoy(s,0,10);
  const full=before-q.carrierHP;
  escort.z=0;T.tick(s,0);assert.equal(q.defenders,1);
  const shielded=q.carrierHP;T.hitConvoy(s,0,10);
  assert.ok(Math.abs((shielded-q.carrierHP)*2-full)<1e-6);
  escort.x+=2;T.tick(s,0);assert.equal(q.defenders,0);
 }
});
test('integrated convoy with six driving and shooting cars runs through KOs to an objective victory',()=>{
 for(const attack of [false,true]){
  const s=convoy('mall',attack),q=s.convoy;
  let returns=0,attacks=0;
  for(let i=0;i<60*126&&!W.outcome(s);i++){
   W.step(s,T.ai(s,s.cars[0]),1/60);
   for(const e of s.events){
    if(e.type==='convoyRespawn')returns++;
    if(e.type==='convoySabotage')attacks++;
   }
   s.events.length=0;
  }
  assert.ok(q.done);assert.ok(returns>0);assert.ok(attacks>0);
  assert.equal(q.winner,q.progress>=100?0:1);
  assert.equal(W.outcome(s),q.winner===Number(attack)?'win':'loss');
  assert.ok(s.time>30&&s.time<126);
 }
});
test('four-car races keep the start unarmed, resupply twice, and return an actual KO to the correct gate',()=>{
 const s=W.create(1,'mall','classic','full'),r=Race.start(s,'mall'),[p,t]=s.cars;
 W.step(s,{fire:true,special:true,freeze:true,mine:true},1/60);
 assert.equal(s.shots.length,0);assert.equal(s.mines.length,0);assert.equal(p.alt,0);
 const gate=r.gates[0];
 Object.assign(p,{x:gate.x,y:gate.y,deck:gate.deck});Race.tick(s);
 assert.equal(p.seeker,2);assert.ok(Race.weaponsOpen(s));
 s.props=[];s.pads=[];s.pickups=[];
 Object.assign(t,{x:p.x+135,y:p.y,a:Math.PI,frozen:5,alt:3,cool:5,hp:5});
 p.boost=15;p.hp=83;
 W.step(s,{fire:true},1/60);
 for(let i=0;i<25;i++)W.step(s,{},1/60);
 assert.ok(t.raceBackAt>r.matchTime);assert.equal(t.hp,0);assert.equal(r.respawns[t.id],1);
 assert.ok(p.hp>=91);assert.ok(p.boost>=39);assert.equal(W.outcome(s),null);
 for(let i=0;i<105;i++)W.step(s,{},1/60);
 assert.ok(t.hp>0);assert.ok(t.safeUntil>s.time);assert.equal(t.frozen,0);
 const ammo=p.ammo;
 for(let i=1;i<=3;i++){const g=r.gates[i];Object.assign(p,{x:g.x,y:g.y,deck:g.deck});Race.tick(s);}
 assert.equal(p.ammo,ammo+3);
});
test('radio rejects a scoreless tie, settles early and never changes the survival winner',()=>{
 for(const seconds of [0,2.5]){
  const s=W.create(0,'mall','classic','full');W.setupMatch(s,6,0,false);
  const b=T.beginRadio(s);
  s.time=b.starts-4;T.tick(s,.01);
  s.time=b.starts;
  for(const c of s.cars)Object.assign(c,{x:2500,y:2500+c.id*70});
  Object.assign(s.cars[1],{x:b.target.x,y:b.target.y});
  for(let t=0;t<seconds+.002;t+=.01){
   Object.assign(s.cars[1],{x:b.target.x,y:b.target.y});T.tick(s,.01);s.time+=.01;
  }
  for(const c of s.cars.slice(1))c.hp=0;
  W.step(s,{},1/60);
  assert.equal(W.outcome(s),'win');assert.ok(b.done);
  assert.equal(b.winner,seconds?1:null);
  assert.equal(s.events.filter(e=>e.type==='broadcastFinal').length,1);
 }
});
test('mobile and keyboard map controls can drop and re-pin the convoy, and its replay target stays put',()=>{
 const {go,id,key,run}=setup({render:true});go();id('convoy').click();go();
 key('m');assert.ok(run('atlas.view(state).target===state.convoy.zone'));
 id('mapClear').click();assert.equal(run('atlas.view(state).target'),null);
 key('o');assert.ok(run('atlas.view(state).target===state.convoy.zone'));
 key('m');key('w');go(16);
 const x=run('tape[0].objectives.convoy.target.x');go(30);
 assert.equal(run('tape[0].objectives.convoy.target.x'),x);
 assert.notEqual(run('state.convoy.target.x'),x);
});
test('all four event menus wait for gas, pause, end, save the right win, then retry the same rules',()=>{
 for(const name of ['combatRace','rivalRace','convoy','raid']){
  const {id,run,go,key,storage}=setup({render:true});go();id('moreModes').click();
  run("prefs.sprintDir='reverse';career.rematches.mall=8");
  id(name).click();go(5);assert.equal(run('state.time'),0);assert.equal(id('sprintReady').hidden,false);
  if(name==='rivalRace')assert.equal(run('state.cars[1].type'),8);
  key('w');go(10);key('w','keyup');
  assert.ok(run('state.time>0'));assert.ok(id('sprintReady').hidden);
  id('pause').click();const paused=run('state.time');go(10);assert.equal(run('state.time'),paused);
  id('again').click();
  if(name.endsWith('Race')){
   run('for(const {x,y,deck} of state.race.gates){Object.assign(state.cars[0],{x,y,deck});Race.tick(state)}');
  }else if(name==='raid')run('while(!state.convoy.done) Traffic.hitConvoy(state,0,80)');
  else run('state.convoy.d=state.convoy.length-.01');
  go(4);assert.equal(run('mode'),'ended',name);
  const saved=JSON.parse(storage.get(run('CAREER_KEY')));
  assert.equal(saved.meets.wins[name],1);assert.equal(saved.totalWrecks,0);
  assert.equal(id('standings').hidden,false);
  assert.equal(id('statsList').children.length,run('state.cars.length'));
  assert.equal(id('crownProgress').hidden,true);
  if(name.endsWith('Race')){
   assert.ok(saved.meets.times['mall-'+name+'-reverse']);
   assert.equal(id(name+'Record').textContent,run('Sprint.clock(state.race.finishAt)'));
   assert.equal(id('recapRankLabel').textContent,'Place');
   assert.equal(id('recapRank').textContent,'1/'+run('state.cars.length'));
   assert.equal(id('statsList').children[0].children[1].textContent,'6/6');
  }else{
   assert.equal(id(name+'Record').textContent,'1 win');
   assert.equal(id('recapRankLabel').textContent,'Carrier HP');
   assert.equal(id('recapRank').textContent,name==='raid'?'0':'100');
   if(name==='raid')assert.ok(Math.abs(run('state.convoy.damageBy[0]')-100)<1e-6);
  }
  id('again').click();go();assert.equal(run('state.eventId'),name);
  assert.equal(run('state.time'),0);assert.equal(run('mode'),'playing');
 }
});
test('event wrecks count for unlocks, then the arena restores its own grade, driver report and radio payout',()=>{
 const {go,id,run,key,storage}=setup({render:true});go();id('raid').click();go();
 key('w');go(6);key('w','keyup');
 run("markImpact({by:0,target:1,credited:true,ko:true,kind:'shot',amount:10,dx:1,dy:0});while(!state.convoy.done) Traffic.hitConvoy(state,0,80)");
 go(10); // Let KO hit stop finish before the next simulation step.
 assert.equal(run('mode'),'ended');
 assert.equal(JSON.parse(storage.get(run('CAREER_KEY'))).totalWrecks,1);
 assert.equal(id('reportTitle').textContent,'Convoy crews');
 assert.equal(id('payout').hidden,true);
 id('back').click();go();id('start').click();go();
 run("state.broadcast.points[0]=10;Traffic.finishRadio(state);result('win')");
 assert.equal(id('reportTitle').textContent,'Wreck report');
 assert.equal(id('reportFirst').textContent,'Wrecks');
 assert.equal(id('recapRankLabel').textContent,'Rank');
 assert.equal(id('recapScoreLabel').textContent,'Score');
 assert.ok(/^[SABC]$/.test(id('recapRank').textContent));
 assert.match(id('payout').textContent,/87.3 FM earned you 30 points/);
 assert.equal(id('payout').hidden,false);
});
