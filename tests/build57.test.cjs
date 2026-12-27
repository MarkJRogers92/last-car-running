'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {setup,W,A,source}=require('./game-harness.cjs'),S=require('../dist/sprint.js');

test('the six sprints can be driven in order using the real roads, turns, jumps and shutters',()=>{
 assert.deepEqual(Object.keys(S.courses).sort(),W.ARENAS.map(a=>a.id).sort());
 for(const [i,{id}] of W.ARENAS.entries()){
  const s=W.create(i,id,'explore','full'),p=s.cars[0],r=S.start(s,id);
  assert.equal(r.gates.length,6);
  for(const g of r.gates)assert.ok(s.props.every(q=>q.kind!=='wall'||A.boxDistance(g.x,g.y,q)>S.radius),id+' '+g.title);
  while(r.gate&&r.ticks<60*65){
   const g=r.gate,a=Math.atan2(g.y-p.y,g.x-p.x)-p.a,e=Math.atan2(Math.sin(a),Math.cos(a));
   const d=Math.hypot(g.x-p.x,g.y-p.y),v=Math.hypot(p.vx,p.vy);
   const brake=g.turn&&d<Math.max(195,v*.69)&&v>215;
   W.step(s,{steer:Math.max(-1,Math.min(1,e*3.5)),gas:brake?-1:1,boost:Math.abs(e)<.17&&(d>365||!g.turn),fire:true},1/60);
   s.events.length=0;
   if(S.tick(s))assert.equal(p.boost,100);
  }
  assert.equal(r.gate,null,id+' stalled at gate '+r.gate?.checkpoint);
  assert.equal(r.splits.length,6);
  assert.equal(r.ticks,Math.round(s.time*60));
  assert.ok(S.readLine({car:i,splits:r.splits},{end:r.ticks,car:i,line:r.line}));
 }
});

test('missing a gate or driving under the gantry does not score it',()=>{
 const s=W.create(0,'ironworks','explore','full'),p=s.cars[0],r=S.start(s,'ironworks');
 const move=(g,deck=g.deck)=>{Object.assign(p,{x:g.x,y:g.y,deck});return S.tick(s);};
 assert.equal(move(r.gates[2]),false);
 for(let i=0;i<3;i++)assert.equal(move(r.gate),true);
 assert.equal(move(r.gate,-1),false);
 assert.equal(move(r.gate,1),true);
 assert.equal(r.splits.length,4);
});

test('sprint waits for throttle, holds the turn and stops the clock for loading, map and pause',()=>{
 const g=setup({render:true});g.go();
 g.run('window.LCRRoad={waiting:()=>true}');g.key('t');g.go(5);
 for(const k of ['m','i','h','v'])g.key(k);
 assert.equal(g.run('mode'),'playing');assert.equal(g.run('inventoryOpen'),false);
 assert.ok(g.run('atlas.view(state).target===state.sprint.gate'),'buttons behind the cover cannot replace the next gate');
 g.key('Escape');g.id('back').click();
 assert.equal(g.run('holdUntil'),0);
 g.run('window.LCRRoad.waiting=()=>false');g.id('sprint').click();g.go(5);
 g.key('s');g.go(5);g.key('s','keyup');
 assert.equal(g.run('state.time'),0,'braking cannot start the clock');assert.equal(g.id('sprintReady').hidden,false);
 g.key('w');g.go(205);g.key('w','keyup');
 assert.equal(g.id('sprintReady').hidden,true);assert.equal(g.run('state.sprint.splits.length'),1);
 assert.match(g.id('time').textContent,/LEFT NOW/);
 const n=g.run('state.sprint.ticks');
 g.key('m');g.go(20);g.key('v');
 assert.equal(g.run('mode'),'map');assert.equal(g.run('state.sprint.ticks'),n);
 assert.ok(g.run('atlas.navigate(state).target===state.sprint.gate'));
 g.key('m');g.key('Escape');g.go(30);
 assert.equal(g.run('state.sprint.ticks'),n);
 g.id('restartSprint').click();g.go(3);assert.equal(g.run('state.sprint.ticks'),0);
 assert.equal(g.run('state.sprint.splits.length'),0);
 assert.ok(!g.storage.has('lcr-career-v29'));
});

function complete(g,extra=0){
 g.key('w');g.go(3+extra);
 for(let i=0;i<6;i++){
  g.run('(()=>{const q=state.sprint.gate;Object.assign(state.cars[0],{x:q.x,y:q.y,deck:q.deck,vx:0,vy:0});})()');
  g.go(4);
 }
 g.key('w','keyup');assert.equal(g.run('mode'),'ended');
}
test('only a faster completed run replaces the time and matching ghost, leaving combat records intact',async()=>{
 const saved={bestScore:950,totalWrecks:71,clearedCars:[0],bestWave:11,grudges:{pier:5},daily:{date:'2026-12-22',score:900}};
 const g=setup({render:true,saved:{'lcr-career-v29':JSON.stringify(saved)}});g.go();
 g.id('pierArena').click();g.run('pick(7);prefs.mutators.heavy=true');g.id('sprint').click();
 assert.ok(g.run('state.explore&&!state.mutators&&!state.shows&&!state.onslaught&&state.cars.length===1'));
 complete(g,10);
 const career=JSON.parse(g.storage.get('lcr-career-v29')),line=g.storage.get('lcr-sprint-v1-pier');
 for(const k of Object.keys(saved))assert.deepEqual(career[k],saved[k]);
 assert.equal(career.sprints.pier.car,7);assert.equal(g.id('splits').hidden,false);
 assert.equal(g.id('recap').hidden,true);assert.equal(g.id('copySummary').hidden,false);
 await g.id('copySummary').onclick();assert.match(g.id('copyStatus').textContent,/Night Sprint.*Blackwater Pier.*Hotwire/);
 g.id('again').click();g.go(2);assert.ok(g.run('state.sprint.ghost'));
 assert.match(g.id('sprintTarget').textContent,/^Gold in Hotwire\./);
 complete(g,25);assert.equal(g.storage.get('lcr-sprint-v1-pier'),line);
 assert.deepEqual(JSON.parse(g.storage.get('lcr-career-v29')),career);
 g.id('again').click();complete(g);
 assert.notEqual(g.storage.get('lcr-sprint-v1-pier'),line);
 assert.ok(g.run('career.sprints.pier.splits.at(-1)')<career.sprints.pier.splits.at(-1));
 const h=setup({render:true,saved:Object.fromEntries(g.storage)});h.go();
 h.id('pierArena').click();h.id('sprint').click();h.key('w');h.go(3);
 assert.ok(h.run('state.sprint.echo'));h.key('Escape');h.id('back').click();
 h.id('start').click();assert.ok(h.run('!state.sprint&&!state.explore&&state.cars.length===6'));
 assert.equal(h.id('splits').hidden,true);
});

test('bad storage does not spoil the career or prevent a finish, and long recordings are bounded',()=>{
 const splits=[5,10,15,20,25,30],r={car:1,splits};
 const saved={mall:r,pier:{car:0,splits:[1,1,2,3,4,5]},suburbs:{car:10,splits},bogus:r};
 assert.deepEqual(S.records(saved,8),{mall:r});
 assert.equal(S.readLine(r,{car:1,end:30,line:[0]}),null);
 assert.equal(S.readLine(r,{car:1,end:30,line:Array(24).fill(NaN)}),null);
 const g=setup({render:true,saved:{'lcr-career-v29':JSON.stringify({sprints:saved}),'lcr-sprint-v1-mall':'{'}});g.go();
 g.run('window.localStorage.setItem=()=>{throw Error("quota")}');
 g.id('sprint').click();assert.equal(g.run('state.sprint.ghost'),null);complete(g);
 assert.match(g.id('endNote').textContent,/Storage unavailable/);
 const s=W.create(0,'mall','explore','full'),run=S.start(s,'mall');
 for(let i=0;i<=S.limit+500;i++)S.tick(s);
 assert.equal(run.line.length,(180*10+1)*4);
});

test('a missing sprint script leaves earlier records safe when saving a regular match',()=>{
 const sprints={mall:{car:0,splits:[122,502,681,1001,1311,1590]}};
 const g=setup({sprint:false,saved:{'lcr-career-v29':JSON.stringify({sprints})}});g.go();
 assert.equal(g.id('sprint').hidden,true);
 g.key('t');assert.equal(g.run('mode'),'garage');
 g.id('start').click();g.run("result('win')");
 const career=JSON.parse(g.storage.get('lcr-career-v29'));
 assert.deepEqual(career.sprints,sprints);assert.ok(career.bestScore>0);
});

test('all venues earn one cosmetic and a compact match cannot start a sprint',()=>{
 const g=setup({render:true});g.go();g.id('sizeButton').click();g.key('t');
 assert.equal(g.id('sprint').hidden,true);assert.equal(g.run('mode'),'garage');
 g.id('sizeButton').click();
 for(let i=0;i<6;i++){
  g.run('setArena('+i+')');g.id('sprint').click();complete(g);
  if(i!==5)g.id('back').click();
 }
 assert.match(g.id('endNote').textContent,/Afterimage underglow/);
 const reload=setup({render:true,saved:Object.fromEntries(g.storage)});
 assert.equal(reload.run("earned(LOOKS.glow.find(q=>q.id==='echo'))"),true);
 assert.equal(reload.run('career.totalWrecks+career.bestScore+career.bestWave'),0);
});

test('next course prioritizes unplayed arenas, keeps the car and returns to the right garage',()=>{
 const best={car:3,splits:[60,120,180,240,300,360]};
 const g=setup({render:true,saved:{'lcr-career-v29':JSON.stringify({sprints:{fossil:best},ground:95})}});g.go();
 g.run('pick(4)');g.id('sprint').click();complete(g);
 assert.equal(g.id('nextSprint').hidden,false);assert.equal(g.id('nextName').textContent,S.courses.drivein.name);
 for(const id of ['drivein','ironworks','suburbs','pier','airport']){
  g.id('nextSprint').click();g.go(2);
  assert.equal(g.run('state.sprint.id'),id);assert.equal(g.run('state.sprint.ticks'),0);
  assert.equal(g.run('state.cars[0].type'),4);assert.equal(g.id('nextSprint').hidden,true);
  complete(g);
  // Six finished courses earn the glow, whichever six they are.
  if(id==='pier')assert.match(g.id('endNote').textContent,/Afterimage underglow/);
 }
 g.id('nextSprint').click();g.go(2);assert.equal(g.run('state.sprint.id'),'mall');
 g.id('nextSprint').click();assert.equal(g.run('state.sprint.id'),'mall');
 g.key('Escape');g.id('back').click();
 assert.equal(g.id('mallArena').getAttribute('aria-pressed'),'true');
 assert.equal(g.id('arenaName').textContent,W.ARENAS[0].name);
 g.id('start').click();g.run("result('win')");
 assert.equal(g.id('nextSprint').hidden,true);
});

test('medal limits include the last tick and ghosts cut across portals without spinning',()=>{
 for(const id of Object.keys(S.courses)){
  const [gold,silver,bronze]=S.goals(id);
  for(const [t,at,past] of [[gold,'Gold','Silver'],[silver,'Silver','Bronze'],[bronze,'Bronze','Finished']]){
   assert.equal(S.medal(id,t),at);assert.equal(S.medal(id,t+1),past);
  }
 }
 assert.equal(S.clock(3599),'0:59.98');assert.equal(S.clock(3600),'1:00.00');
 const s=W.create(0,'mall','explore','full'),best={car:0,splits:[1,2,3,4,5,14]};
 const data={car:0,end:14,line:[40,10,0,3100,52,10,0,-3100,900,80,12,0,910,80,12,0]};
 const r=S.start(s,'mall',best,S.readLine(best,data));
 for(let i=0;i<3;i++)S.tick(s);
 assert.equal(r.echo.x,46);assert.ok(Math.abs(r.echo.a-Math.PI)<.001);
 for(let i=0;i<8;i++)S.tick(s);
 assert.equal(r.echo.x,52);S.tick(s);assert.equal(r.echo.x,900);
 S.tick(s);assert.equal(r.echo.x,905);S.tick(s);assert.equal(r.echo,null);
});

test('controller sprint flick does not hop, and cruise works from rest',()=>{
 const pad={axes:[0,0,0,0],buttons:Array.from({length:16},()=>({pressed:false,value:0}))};
 const g=setup({render:true,pad});g.go(2);pad.axes[3]=-1;g.go(3);
 assert.equal(g.run('state.sprint.ticks'),0);
 g.id('cruise').click();g.go(6);assert.ok(g.run('state.sprint.ticks>0&&!state.cars[0].flight'));
});

test('race and navigation geometry are finite and follow the terrain without changing the world',()=>{
 const root={Wreck:W,LCRArenas:A,LCRSprint:S};root.window=root;
 const exportAt='root.LCR3D={draw};';
 vm.runInNewContext(source('atlas.js'),root);
 vm.runInNewContext(source('scene3d.js').replace(exportAt,exportAt+`
 root.checkRace=(s,gl)=>{gpu=gl;cam={x:s.cars[0].x-160,y:s.cars[0].y,z:72};F=[1,0];R=[0,1];sp=.1;cp=.99;f=700;cx=600;cy=350;w=1200;h=700;
 routeArrows(s);sprintGate(s,s.sprint.gate);sprintGhost(s,s.sprint.echo,false);};`),root);
 const s=W.create(0,'pier','explore','full'),r=S.start(s,'pier');
 const p=s.cars[0];Object.assign(p,{x:-600,y:2640,z:90,roadZ:90});r.gate=r.gates[2];r.echo={x:-400,y:2640,z:90,a:0};
 const before=JSON.stringify(s),arrows=[];
 root.checkRace(s,{face(pts,color){assert.ok(pts.flat().every(Number.isFinite));if(color==='#ffdb55')arrows.push(...pts);},halo(){},add(){}});
 assert.ok(arrows.length>0);assert.ok(arrows.every(([x,y,z])=>Math.abs(z-A.terrainAt(s,x,y).z-1.1)<.01));
 assert.equal(JSON.stringify(s),before);
});
