'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {setup,source,W}=require('./game-harness.cjs');
const hit=(q,by,target,credited=true)=>q.run('markImpact('+JSON.stringify({by,target,credited,amount:5,kind:'shot',ko:true,dx:10,dy:0})+')');

test('a credited knockout survives reload, follows the driver to a new grid and ends on revenge',()=>{
 const q=setup();q.id('start').click();
 const type=q.run('state.cars[1].type');hit(q,0,1);
 q.run("beginFinale('win')");hit(q,0,2);q.run("result('win')");
 assert.match(q.id('endNote').textContent,/wants revenge/);
 const saved=Object.fromEntries(q.storage);
 const r=setup({saved});r.run('round=1;start()');
 assert.equal(r.run('state.cars[state.vendetta].type'),type);
 assert.match(r.id('speaker').textContent,/GRUDGE MATCH/);
 assert.equal(r.id('line').textContent,r.run('taunts['+type+']'));
 const rival=r.run('state.vendetta');
 r.run('skipIntro()');hit(r,rival,0);r.run("result('loss')");
 assert.match(r.id('endNote').textContent,/got even/);
 r.run('continueRun()');assert.equal(r.run('state.vendetta'),undefined);
 assert.equal(JSON.parse(r.storage.get('lcr-career-v29')).grudges.mall,undefined);
});

test('player can settle a score, start a fresh one and keep other arenas and older saves intact',()=>{
 const q=setup({saved:{'lcr-career-v29':JSON.stringify({totalWrecks:31,grudges:{mall:1,fossil:0,suburbs:'3',ironworks:99}})}});
 assert.equal(q.run('career.totalWrecks'),31);
 assert.deepEqual(JSON.parse(q.run('JSON.stringify(career.grudges)')),{mall:1,fossil:0});
 q.run('start();skipIntro()');const id=q.run('state.vendetta');
 hit(q,0,id);const other=id===1?2:1;hit(q,0,other);hit(q,0,3,false);q.run("result('win')");
 assert.match(q.id('endNote').textContent,/Grudge settled/);
 assert.equal(q.run('career.grudges.mall'),q.run('state.cars['+other+'].type'));
 q.run('continueRun();skipIntro()');hit(q,0,q.run('state.vendetta'));q.run("result('win')");
 assert.equal(q.run('career.grudges.mall'),undefined);
 assert.equal(q.run('career.grudges.fossil'),0);
});

test('garage, story, lesson, explore, Onslaught and uncredited damage cannot consume a grudge',()=>{
 for(const launch of ['startCircuit()','startCampaign()','start(true)','start(false,true)','startLesson()','arena=1;rivalMatch=true;start()']){
  const q=setup();q.run('career.grudges={mall:1,fossil:3};'+launch);
  assert.equal(q.run('state.grudgeArena'),undefined,launch);
  assert.equal(q.run('state.vendetta'),undefined,launch);
  assert.equal(q.run('settleGrudge()'),'');
 }
 const q=setup();q.run('start()');hit(q,0,1,false);hit(q,-1,2);q.run("result('loss')");
 assert.equal(q.run('career.grudges.mall'),undefined);
});

test('returning driver preserves featured rivals and four valid slots across arenas and sizes',()=>{
 for(const {id} of W.ARENAS)for(const size of ['full','compact'])for(let type=0;type<W.GARAGE.length;type++){
  const choice=(type+1)%W.GARAGE.length,s=W.create(choice,id,'classic',size,2,type);
  assert.equal(s.cars.length,4);assert.equal(s.cars[s.vendetta].type,type);
  assert.equal(s.cars.filter(c=>c.vendetta).length,1);
  assert.equal(new Set(s.cars.slice(1).map(c=>c.type)).size,3);
  assert.equal(s.cars[1].rivalName,W.create(choice,id,'classic',size,2).cars[1].rivalName);
  assert.ok(W.create(type,id,'classic',size,1,type).vendetta,'same model as player');
 }
});

test('grudge takes an existing hunter slot, prioritizes the player and respects Cloak',()=>{
 const ctx={};vm.runInNewContext(source('world.js').replace('return {WIDTH,HEIGHT,bounds,','return {opponent,assignHunters,WIDTH,HEIGHT,bounds,'),ctx);
 const s=W.create(0,'mall','classic','full',1,1),r=s.cars[s.vendetta],p=s.cars[0];
 for(const c of s.cars)Object.assign(c,{x:c===r?1600:c.id?1500+c.id*10:0,y:0});
 s.skill='easy';s.chaser=s.cars.find(c=>c.id&&c!==r).id;
 ctx.Wreck.assignHunters(s);assert.deepEqual(s.hunters,[r.id]);
 assert.equal(ctx.Wreck.opponent(s,r),p);
 assert.notEqual(ctx.Wreck.opponent(s,s.cars[s.chaser]),p);
 p.cloak=2;assert.notEqual(ctx.Wreck.opponent(s,r),p);
 for(const c of s.cars)if(c!==r&&c!==p)c.hp=0;
 assert.equal(ctx.Wreck.opponent(s,r),undefined);
 p.cloak=0;assert.equal(ctx.Wreck.opponent(s,r),p);
});

test('impact side locks until a repair, then a second tear can hit the opposite door',()=>{
 for(let i=0;i<W.GARAGE.length;i++){
  const s=W.create(i),c=s.cars[0];c.a=Math.PI/2;
  W.damage(s,c,c.hp*.7,c.x-10,c.y);assert.equal(c.doorSide,1);
  W.damage(s,c,1,c.x+10,c.y);assert.equal(c.doorSide,1);
  W.pickup(c,'repair',c.maxHp);W.damage(s,c,c.maxHp*.8,c.x+10,c.y);assert.equal(c.doorSide,-1);
  assert.equal(c.maxHp,W.GARAGE[i].hp);
 }
});

test('all eleven models shed glass and a door, drag hardware under 20%, stop sparks in flight and recover',()=>{
 const root={Wreck:W,LCR3D:{}};
 vm.runInNewContext(source('scene3d.js').replace('root.LCR3D={draw};',`
 root.render=(s,calm)=>{
  const c=s.cars[0],colors=[];
  cam={x:c.x-80,y:c.y-100,z:55};R=[0,1];fullMap=true;
  gpu={body(){},face(pts,col){colors.push(col);if(pts.flat().some(x=>!Number.isFinite(x)))throw Error('bad geometry');},add(pts,col){colors.push(col)},halo(){},panel(){}};
  roadMotion(s,false,calm);model(c,s.time,[],false,true,false,false,calm);
  return {colors,door:!!chassis.get(c).panel};
 };`),{window:root});
 for(let i=0;i<W.GARAGE.length;i++){
  const s=W.create(i),p=s.cars[0];p.vx=135;
  const frame=(hp,calm=false)=>{
   p.hp=p.maxHp*hp;s.time+=.04;const before=JSON.stringify(s),out=root.render(s,calm);
   assert.equal(JSON.stringify(s),before);return out;
  };
  assert.equal(frame(1).door,false);
  const torn=frame(.3);assert.ok(torn.door&&torn.colors.includes('#0e0d18')&&torn.colors.includes('#97ced8'));
  assert.ok(!torn.colors.includes('#b9a491'));
  const low=frame(.15);assert.ok(low.colors.includes('#b9a491')&&low.colors.includes('#ffe89c'));
  p.flight=.5;assert.ok(!frame(.15).colors.includes('#ffe89c'));p.flight=0;
  const calm=frame(.15,true);assert.ok(!calm.door&&!calm.colors.includes('#ffe89c'));
  const repaired=frame(.95);assert.ok(!repaired.door&&!repaired.colors.includes('#b9a491')&&!repaired.colors.includes('#0e0d18'));
 }
});

test('each returning driver gets one matching radio line when sound is ready, never during muted play',()=>{
 const fs=require('node:fs'),path=require('node:path');
 for(let type=0;type<W.GARAGE.length;type++){
  const spoken=[],audio={enabled:false,engine(){},effect(){},voice(name){spoken.push(name);return true;}};
  const q=setup({render:true,audio});q.run('career.grudges.mall='+type+';start()');
  q.go(2);assert.equal(spoken.length,0);
  audio.enabled=true;q.go(4);
  assert.deepEqual(spoken,['grudge'+type]);
  assert.ok(fs.statSync(path.resolve(process.env.LCR_DIST||path.resolve(__dirname,'../dist'),'drivers/vo-grudge'+type+'.mp3')).size>1000);
 }
});
