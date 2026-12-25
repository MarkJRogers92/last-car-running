'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {setup,W}=require('./game-harness.cjs');
const dir=process.env.LCR_DIST||path.resolve(__dirname,'../dist');
const Night=require(path.join(dir,'night.js'));
const hit=(a,b,at=10,kind='head-on',speed=220)=>({type:'metalImpact',a,b,at,kind,speed});
const wall=(car,at=10)=>({type:'metalWall',car,at,speed:310});
const ko=(by=1,target=2,kind='ram',group)=>({ko:true,by,target,credited:by>=0,kind,group});
function board(){
 const s=W.create(0,'mall','classic','full');W.setupMatch(s,6,0);assert.equal(s.cars.length,6);
 s.cars.forEach((c,i)=>Object.assign(c,{type:i,x:i*70,y:0,z:0,roadZ:0,vx:0,vy:0}));
 s.events=[];s.night={};s.time=10;return s;
}
function award(events,kills=[ko()],s=board()){
 s.events=events;const j=Night.judge();
 for(const q of kills)j.nominate(s,q);
 j.finish(s);assert.equal(j.count,kills.filter(q=>q.ko).length);
 return j.best;
}
test('Pinball counts distinct contacts, including walls, with clean breaks at respawn and timeout',()=>{
 const run=[hit(2,3,8),wall(2,9.5),hit(1,2)];
 assert.equal(award(run).title,'Pinball Wizard');
 assert.equal(award([hit(2,3,7),...run.slice(1)]).title,'Head On');
 assert.equal(award([...run.slice(0,2),{type:'respawn',car:2},hit(1,2)]).title,'Head On');
 assert.equal(award([hit(3,2,9.9),hit(2,3,9.95),hit(1,2)]).title,'Head On');
 assert.equal(award([wall(2,9.8),wall(2,9.95),hit(1,2)]).title,'Head On');
 assert.equal(award([hit(3,4,9),hit(4,5,9.4),hit(1,2)]).title,'Head On');
});
test('an airborne KO, a landing, a wall and a clean broadside each have their own award',()=>{
 const s=board();s.cars[1].z=84;s.cars[1].roadZ=84;
 assert.equal(award([hit(1,2,10,'t-bone')],[ko()],s).title,'Broadside','a bridge is not a jump');
 s.cars[1].flight=.1;assert.equal(award([],[ko(1,2,'shot')],s).title,'Air Mail');
 assert.equal(award([],[ko(1,2,'slam')]).title,'Air Mail');
 const q=award([wall(2)],[ko(-1,2,'wall')]);
 assert.equal(q.title,'Roadkill');assert.equal(q.by,-1);assert.match(q.detail,/87 mph/);
 assert.equal(award([hit(3,2)],[ko(1,2,'shot')]).title,'Under the Gun');
 assert.equal(award([hit(3,2)],[ko()]).title,'Fender Bender');
 assert.equal(award([hit(1,2,10,'sideswipe')]).title,'Paint Trade');
});
test('Back to School needs Detention in a real three-car pileup',()=>{
 const s=board();s.cars[1].type=10;
 assert.equal(award([hit(1,4,9),hit(1,2)],[ko()],s).title,'Back to School');
 assert.equal(award([hit(1,2,9),hit(1,2)],[ko()],s).title,'Head On');
 assert.equal(award([hit(1,4,9),hit(1,2)]).title,'Head On');
});
test('a chain requires the same explosion, not just simultaneous deaths',()=>{
 const group={};
 const q=award([],[ko(1,2,'barrel',group),ko(1,3,'barrel',group),ko(4,5,'mine',{})]);
 assert.equal(q.title,'Chain Reaction');assert.deepEqual(q.victims,[2,3]);
 assert.equal(award([],[ko(1,2,'mine',{}),ko(1,3,'mine',{})]).title,'Short Fuse');
 assert.equal(award([],[ko(1,2,'mine'),ko(1,3,'mine')]).title,'Short Fuse');
 assert.equal(award([],[{...ko(),ko:false}]),null);
});
test('a lead can change and an equal tie holds the first cut, even when the driver is an AI',()=>{
 const j=Night.judge(),s=board();
 j.nominate(s,ko(0,3,'shot'));j.finish(s);s.time++;
 j.nominate(s,ko(1,2,'slam'));const pick=j.finish(s);assert.equal(pick.title,'Air Mail');
 s.time++;j.nominate(s,ko(0,4,'slam'));assert.equal(j.finish(s),null);
 assert.equal(j.best,pick);assert.equal(j.count,3);
 s.time++;s.events.push({type:'payback',car:4,target:5});j.nominate(s,ko(4,5,'slam'));
 const revenge=j.finish(s);assert.ok(revenge.score>pick.score);assert.equal(j.best.by,4);
});
test('the final call uses live and saved records and only calls an open 1–1 invitation tied',()=>{
 const s=board(),career={records:[null,{you:7,them:5}],signal:{record:[null,{you:1,them:1}]}};
 const match={records:[null,{you:1,them:3}]};
 const q=Night.faceoff(s,1,career,match);
 assert.deepEqual([q.you,q.them,q.tied],[8,8,true]);
 assert.deepEqual(q.script,['name0','versus1','pa4','challenge1','answer0']);
 s.air={points:[{type:1}]};assert.equal(Night.faceoff(s,1,career,match).script[2],'pa3');
 for(let i=0;i<W.GARAGE.length;i++){
  for(const key of ['name','versus','answer','challenge'])assert.ok(Night.lines[key+i],key+i);
 }
});
function start(opts={},how='start()'){
 const p=setup({render:true,...opts});p.go();p.run(how);p.run('skipIntro()');
 p.run('for(const c of state.cars){c.cool=c.alt=59;c.frozen=99;c.safeUntil=0;}');
 return p;
}
function mine(p,id,owner){
 p.run('(()=>{const c=state.cars['+id+'];Object.assign(c,{hp:1,shield:0,safeUntil:0,juggernaut:0});state.mines.push({x:c.x,y:c.y,z:c.z,kind:"mine",life:.8,owner:'+owner+'})})()');
}
test('an early rival mine is archived on real game ticks, survives tape reuse and replays without editing the result',()=>{
 const p=start();p.go(125);mine(p,2,1);p.go(80);
 assert.equal(p.run('jury.count'),1);assert.equal(p.run('winner.by'),1);assert.equal(p.run('winner.target'),2);
 assert.equal(p.run('winner.title'),'Short Fuse');assert.equal(p.run('match.kos'),0);
 assert.ok(p.run('winner.frames.some(f=>f.cars[2].hp>0)&&winner.frames.some(f=>!f.cars[2].hp)'));
 const cut=p.run('JSON.stringify(winner.frames)');p.go(220);
 assert.ok(p.run('tape[0].time>winner.hit'));assert.equal(p.run('JSON.stringify(winner.frames)'),cut);
 p.run('result("loss")');
 assert.equal(p.id('nightCard').hidden,false);assert.equal(p.id('watchWreck').hidden,false);
 const before=p.run('JSON.stringify([state,career,match])');p.id('watchWreck').click();
 assert.equal(p.run('mode'),'replay');let n=0;while(p.run('mode')==='replay'&&n++<650)p.go();
 assert.equal(p.run('mode'),'ended');assert.equal(p.run('JSON.stringify([state,career,match])'),before);
 p.run('returnToGarage()');assert.equal(p.run('[jury,winner,replay].every(q=>q===null)&&!tape.length'),true);
});
test('reduced motion and tactical view can read their award without being taken into a 3D replay',()=>{
 for(const calm of [true,false]){
  const p=start({reduce:calm});if(!calm)p.run('toggleCamera()');
  p.go(90);p.run('for(const c of state.cars.slice(2))c.hp=0');mine(p,1,0);
  p.go(128);assert.equal(p.run('mode'),'ended');
  assert.equal(p.id('watchWreck').hidden,true);assert.equal(p.id('nightCard').hidden,false);
  assert.equal(p.run('jury.count'),1);if(calm)assert.equal(p.run('tape.length'),0);
 }
});
test('main matches and Night Shift chapters share the night and other rulesets stay separate',()=>{
 for(const action of ['startCircuit()','startSprint()','startLesson()','startFuse()','start(true)','start(false,true)','start(false,true,null,true)','start(false,false,"2026-12-24")']){
  const p=setup({render:true});p.go();p.run(action);assert.ok(p.run('!state.night&&!jury'),action);
 }
 const p=start({},'full=false;start()');assert.ok(p.run('!!jury&&!!state.night&&!state.night.sites&&!state.full'));
 const q=setup({render:true});q.go();q.run('startCampaign()');
 assert.ok(q.run('!!jury&&!!state.night.sites.length&&state.campaign&&state.full'));
});
test('a single live remote detonation earns Chain Reaction for both wrecks',()=>{
 const s=board(),j=Night.judge();
 Object.assign(s.cars[0],{x:150,y:460,armedRemote:1,equipped:'remote',cool:0,remote:0});
 for(let i=1;i<3;i++)Object.assign(s.cars[i],{x:480+60*(i-1),y:450,hp:1,safeUntil:0});
 s.remotes=[{x:510,y:450,z:0,vx:0,vy:0,life:3,owner:0}];
 W.step(s,{fire:true},1/60,q=>j.nominate(s,q));j.finish(s);
 assert.equal(j.count,2);assert.equal(j.best.title,'Chain Reaction');assert.equal(j.best.by,0);
 assert.deepEqual(j.best.victims,[1,2]);
});
test('a fatal wall impact earns Roadkill without giving a rival a free knockout',()=>{
 const s=W.create(0,'mall','classic','full'),j=Night.judge();W.setupMatch(s,6,0);s.night={};
 Object.assign(s.cars[0],{x:340,y:200,a:0,vx:500,vy:0,hp:1,maxHp:100,ram:0});
 const hits=[];W.step(s,{},.04,q=>{hits.push(q);j.nominate(s,q);});j.finish(s);
 assert.equal(hits.length,1);assert.equal(hits[0].credited,false);
 assert.equal(j.count,1);assert.equal(j.best.title,'Roadkill');assert.equal(j.best.target,0);
});
