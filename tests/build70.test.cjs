'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {W,source,setup}=require('./game-harness.cjs');
const tick=(s,n=1)=>{for(let i=0;i<n;i++)W.step(s,{},1/60);};
function grid(lives=2,size='full'){
 const s=W.create(0,'mall','classic',size);
 W.setupMatch(s,6,lives);
 return s;
}
// Use the live collision path for both the bounty and its claim.
function mine(s,owner,id,lethal=true){
 const c=s.cars[id];
 if(lethal)c.hp=1;
 s.mines.push({x:c.x,y:c.y,z:c.z,kind:'mine',life:.8,owner});
}

test('regular bounties reward actual damage, rotate and ignore protected or cloaked cars',()=>{
 const s=grid(),{drivers}=s.matchRules;
 mine(s,2,1,false);mine(s,0,4);
 tick(s);
 assert.equal(drivers[0].dealt,1);assert.equal(drivers[0].kos,1);
 assert.equal(drivers[2].dealt,22);
 assert.equal(s.crown,undefined);
 s.matchRules.nextCrown=s.time;
 drivers[3].heat=50;s.cars[3].cloak=3;
 drivers[5].heat=60;s.cars[5].safeUntil=2;
 tick(s);assert.equal(s.crown.id,2);assert.equal(s.crown.end,s.time+15);
 assert.ok(drivers.every(d=>d.heat===0));
 s.cars[2].boost=3;s.cars[2].alt=5;s.crown.end=s.time+.01;
 tick(s);assert.equal(drivers[2].crowns,1);assert.equal(s.cars[2].boost,100);
 assert.equal(s.cars[2].alt,0);assert.equal(s.crown,undefined);
 assert.equal(s.matchRules.nextCrown,s.time+9);
 mine(s,2,0,false);mine(s,1,4,false);s.matchRules.nextCrown=s.time;
 // Driver 4 is still waiting. The only eligible attacker can be marked twice.
 tick(s);assert.equal(s.crown.id,2);
 s.crown.end=s.time;tick(s);
 s.matchRules.nextCrown=s.time;mine(s,2,0,false);mine(s,1,3,false);tick(s);
 assert.equal(s.crown.id,1);
});

test('a bounty pays its surviving attacker only once, including a wreck at the deadline',()=>{
 for(const size of ['full','compact']){
  const s=grid(2,size),d=s.matchRules.drivers[0];
  s.crown={id:1,end:.01,span:15};s.cars[0].boost=22;s.cars[0].alt=4;
  mine(s,0,1);tick(s);
  assert.equal(d.crowns,1);assert.equal(d.kos,1);assert.equal(s.cars[0].boost,100);
  assert.equal(s.cars[0].alt,0);assert.equal(s.crown,undefined);
  assert.equal(s.events.filter(e=>e.type==='claimedCrown').length,1);
  tick(s,153);assert.equal(s.cars[1].returns,1);assert.equal(d.crowns,1);
  assert.equal(s.matchRules.drivers[1].foe,0);
 }
});

test('mutual wrecks, uncredited collisions and environmental damage do not pay bounties',()=>{
 const s=grid();s.crown={id:1,end:20,span:15};
 mine(s,0,1);mine(s,1,0);tick(s);
 assert.ok(s.matchRules.drivers.every(d=>d.crowns===0));assert.equal(s.crown,undefined);
 const a=grid();a.crown={id:1,end:20,span:15};W.damage(a,a.cars[1],999);tick(a);
 assert.ok(a.matchRules.drivers.every(d=>d.crowns+d.kos===0));
 const b=grid(2,'compact');b.props=[];
 Object.assign(b.cars[0],{x:450,y:350,a:0});
 Object.assign(b.cars[1],{x:489,y:350,a:Math.PI,vx:-300,cool:3,hp:.2});
 b.crown={id:1,end:20,span:15};tick(b);
 assert.equal(b.cars[1].hp,0);assert.equal(b.matchRules.drivers[0].kos,0);
 assert.equal(b.matchRules.drivers[0].crowns,0);
});

test('payback belongs to the returning driver and clears after one knockout',()=>{
 const s=grid(),p=s.matchRules.drivers[0];
 mine(s,3,0);tick(s);assert.equal(p.foe,3);
 tick(s,152);assert.ok(s.cars[0].hp);
 mine(s,0,3);tick(s);
 assert.equal(p.foe,null);assert.equal(p.paybacks,1);assert.equal(p.kos,1);
 tick(s,152);delete s.cars[3].safeUntil;
 mine(s,0,3);tick(s);assert.equal(p.paybacks,1);assert.equal(p.kos,2);
 assert.equal(s.events.filter(e=>e.type==='payback'&&e.car===0).length,1);
});

test('a later hazard wreck cannot name a previous attacker as the payback target',()=>{
 const s=grid();mine(s,1,0);tick(s,154);
 assert.equal(s.matchRules.drivers[0].foe,1);
 delete s.cars[0].safeUntil;
 W.damage(s,s.cars[0],999);
 assert.ok(s.cars[0].backAt);assert.equal(s.matchRules.drivers[0].foe,null);
});

test('final two stops the hunt and the final hit locks the report before slow motion',()=>{
 const s=grid(0);
 s.crown={id:0,end:10,span:15};
 for(const c of s.cars.slice(2))W.damage(s,c,999);
 tick(s);assert.equal(s.crown,undefined);assert.equal(s.duel.id,1);
 mine(s,0,1);tick(s);
 assert.equal(W.outcome(s),'win');assert.equal(s.matchRules.finishedAt,s.time);
 const stats=JSON.stringify(s.matchRules.drivers);
 mine(s,1,0);tick(s,15);assert.equal(JSON.stringify(s.matchRules.drivers),stats);
 assert.equal(s.matchRules.left,1);
});

test('garage bounty preference survives reload, is locked in play and applies to matches and campaign only',()=>{
 const g=setup({render:true});g.go();g.id('settingsOpen').click();
 assert.equal(g.id('bountyToggle').textContent,'On');
 g.id('bountyToggle').click();
 const h=setup({saved:Object.fromEntries(g.storage),render:true});h.go();h.id('start').click();
 h.run('state.matchRules.nextCrown=0;state.matchRules.drivers[0].heat=100');
 h.go(8);assert.equal(h.run('state.crown'),undefined);assert.equal(h.run('state.matchRules.bounties'),false);
 h.key('Escape');h.id('pauseSettings').click();assert.equal(h.id('bountyToggle').disabled,true);
 h.id('settingsClose').click();h.id('back').click();h.id('campaign').click();
 h.run('skipIntro();state.matchRules.nextCrown=0;state.matchRules.drivers[0].heat=100');h.go(8);
 assert.equal(h.run('state.matchRules.bounties'),false);assert.equal(h.run('state.crown'),undefined);
 h.run('returnToGarage()');h.id('settingsOpen').click();
 h.id('bountyToggle').click();h.id('settingsClose').click();
 for(const id of ['campaign','circuit','dailyRun','onslaught','bossRush','sprint','explore','shortFuse']){
  h.id(id).click();assert.equal(h.run('!!state.matchRules'),id==='campaign',id);assert.equal(h.run('state.crown'),undefined,id);
  if(id==='campaign'){
   h.run('skipIntro();state.matchRules.nextCrown=0;state.matchRules.drivers[0].heat=100');h.go(8);
   assert.equal(h.run('state.crown.id'),0);
  }
  h.run('returnToGarage()');
 }
});

test('crown HUD, map tracking, cloak, pause, payback and showdown share one readout',()=>{
 const g=setup({render:true});g.go();g.id('matchLives').click();g.id('start').click();
 g.run('state.matchRules.drivers[5].heat=42;state.matchRules.nextCrown=0');g.go(4);
 assert.equal(g.id('battleLabel').textContent,'HUNT THE CROWN');
 assert.equal(g.run('atlas.hunt(state).id'),5);
 g.run('state.cars[5].cloak=4;atlas.navigate(state)');g.go(2);
 assert.equal(g.run('atlas.view(state).target'),null);assert.match(g.id('battleLine').textContent,/CLOAKED/);
 g.key('Escape');const t=g.run('state.time');g.go(80);assert.equal(g.run('state.time'),t);
 assert.equal(g.id('driverBoard').children[5].getAttribute('data-mark'),'Crown');
 g.key('Escape');g.run('state.crown=undefined;state.matchRules.drivers[0].foe=4');g.go(2);
 assert.equal(g.id('battleLabel').textContent,'PAYBACK');assert.equal(g.run('atlas.hunt(state).id'),4);
 g.run('for(const c of state.cars.slice(2)){c.returns=0;W.damage(state,c,999);}');g.go(2);
 assert.equal(g.id('battleLabel').textContent,'FINAL TWO');
});

test('wreck report, bonus score and plate unlock persist once, rematches start empty',()=>{
 const g=setup({saved:{'lcr-career-v29':'{"crowns":2,"totalWrecks":9}'},render:true});g.go();g.id('start').click();
 g.run("markImpact({by:0,target:0,kind:'barrel',ko:true,credited:false,dx:0,dy:1,amount:5})");
 g.run("markImpact({by:0,target:1,kind:'ram',ko:true,credited:false,dx:0,dy:1,amount:5})");
 assert.equal(g.run('match.score'),0);
 assert.equal(g.run("feed.some(e=>e.tone==='win')"),false);
 g.run("state.matchRules.drivers[0].foe=1;state.crown={id:1,span:15,end:9};("+mine.toString()+")(state,0,1)");
 g.go(10);assert.equal(g.run('match.score'),1000);assert.equal(g.run('match.kos'),1);
 g.run("result('loss')");assert.equal(g.id('statsList').children.length,6);
 assert.equal(g.id('statsList').children[0].children[3].textContent,'1');
 assert.match(g.id('payout').textContent,/1 crown and 1 payback.*500/);
 assert.match(g.id('endNote').textContent,/CROWN plate/);
 const h=setup({saved:Object.fromEntries(g.storage)});
 assert.equal(h.run('career.crowns'),3);assert.equal(h.run('career.totalWrecks'),10);
 h.run("chooseLook('plate',LOOKS.plate.find(q=>q.id==='CROWN'));start()");
 assert.equal(h.run('state.cars[0].plate'),'CROWN');
 g.id('again').click();assert.equal(g.id('standings').hidden,true);
 assert.equal(g.run('match.score'),0);assert.equal(g.run('state.matchRules.drivers[0].crowns'),0);
});

test('crown rendering on the Canvas fallback leaves all eight cars and the match unchanged',()=>{
 const root={Wreck:W};vm.runInNewContext(source('scene3d.js'),{window:root});
 const g=new Proxy({},{get:(_o,k)=>String(k).startsWith('create')?()=>({addColorStop(){}}):(...args)=>{
  for(const q of args)if(typeof q==='number')assert.ok(Number.isFinite(q));
 }});
 for(let i=0;i<W.GARAGE.length;i++){
  const s=W.create(i,'mall','classic','compact');W.setupMatch(s,4,0);s.crown={id:0,span:15,end:15};
  const before=JSON.stringify(s);
  root.LCR3D.draw(g,s,{w:980,h:620,dt:1/60,mode:'playing',reduce:i%2===0,calm:i%2===1});
  assert.equal(JSON.stringify(s),before);
 }
});
