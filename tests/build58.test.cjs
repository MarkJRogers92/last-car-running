'use strict';
// Build 58: Tuning & Polish — Sprint UX/records/cleanup, combat & AI rebalances,
// Pier pickups/The Crest, WebGL LRU eviction/loading/hit-flash, audio cues & HUD tabs.
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {setup,source,W,A}=require('./game-harness.cjs');
const Sprint=require('../dist/sprint.js');
const Sound=require('../dist/sound.js');
const Shows=require('../dist/shows.js');

// --- Night Sprint ---

test('Sprint clears barrels/pumps, suppresses weapon drops and wheels, keeps byCar records',()=>{
 const s=W.create(0,'pier','explore','full');
 const barrels=s.props.filter(p=>p.feature==='barrel'||p.feature==='pump');
 assert.ok(barrels.length>0);
 Sprint.start(s,'pier',null,null);
 assert.ok(barrels.every(p=>p.broken),'all barrels and pumps start broken in Sprint');
 const dropProp={x:0,y:0,w:40,h:40,kind:'crate',feature:'barrel',hp:10,broken:false,drop:'rail',trigger:'wheel'};
 s.props.push(dropProp);
 const pickupsBefore=s.pickups.length,hazBefore=s.hazards.length;
 // Trigger barrel destruction via blast inside simulation
 s.cars[0].x=-80;s.cars[0].y=0;s.cars[0].a=0;s.cars[0].cool=0;s.cars[0].equipped='standard';
 s.cars[0].deck=-1;s.cars[0].z=0;
 W.step(s,{fire:true},1/60);
 for(let i=0;i<20;i++)W.step(s,{},1/60);
 assert.equal(s.pickups.filter(p=>p.kind==='rail'||p.kind==='repair').length,0,'no weapon or repair drops in Sprint');
 assert.equal(s.hazards.length,hazBefore,'no wheel hazard spawned in Sprint');
 void pickupsBefore;

 // byCar records round-trip and sanitize invalid entries
 const recs=Sprint.records({
  pier:{car:2,splits:[100,200,300,400,500,1500],byCar:{0:1600,2:1500,99:100,bad:200,'-1':300,3:0}}
 },W.GARAGE.length);
 assert.deepEqual(recs.pier.byCar,{0:1600,2:1500});
 assert.equal(recs.pier.car,2);
});

test('Suburbs NE Overlook portal clears G5->G6 racing line and Sprint gate cue handles 180 turn',()=>{
 const s=W.create(0,'suburbs','explore','full');
 const portal=s.portals?.find(p=>p.x>3000);
 assert.ok(portal,'NE Overlook portal exists');
 assert.equal(portal.x,3940);assert.equal(portal.y,-1480);
 // Gate 5 -> Gate 6 is straight west along y=-1950 across jump pad (2600,-1950,-1)
 const pts=Sprint.courses.suburbs.points;
 assert.deepEqual(pts[4],[3650,-1950]);
 assert.deepEqual(pts[5],[1350,-1950]);
 assert.ok(s.pads.some(p=>p.x===2600&&p.y===-1950&&p.dir===-1),'forward jump pad on G5->G6');
 assert.ok(Math.abs(portal.y-(-1950))>400,'portal stays well clear of G5->G6 lane');

 // 180 degree bend cue returns 'Turn'
 const turnCourse=Sprint.courses.mall;
 assert.equal(turnCourse.gold,21);
 assert.equal(Sprint.courses.fossil.gold,26);
 assert.equal(Sprint.courses.drivein.gold,35);
 assert.equal(Sprint.courses.ironworks.gold,29);
 assert.equal(Sprint.courses.suburbs.gold,27);
 assert.equal(Sprint.courses.pier.gold,28);
 const dummy=W.create(0,'mall','explore','full');
 const saved=Sprint.courses.mall.points;
 try{
  Sprint.courses.mall.points=[[0,0],[500,0],[0,0],[500,0],[0,0],[500,0]];
  const run=Sprint.start(dummy,'mall',null,null);
  assert.equal(run.gates[1].cue,'Turn');
 }finally{Sprint.courses.mall.points=saved;}
});

test('Sprint loading guard blocks touch/cruise/C/Q, clears pre-start taps, R restarts, and HUD stays clean',()=>{
 const q=setup({render:true});
 q.run('window.LCRRoad={waiting:()=>true,progress:()=>[1,4],sharpness:()=>1};');
 q.id('sprint').onclick();
 assert.equal(q.run('mode'),'playing');
 assert.ok(q.run('holdUntil>0'),'Sprint waits behind #loading when assets are pending');
 assert.equal(q.id('touch').hidden,true,'#touch hidden while #loading is active');
 // Attempt cruise, camera toggle (C), weapon cycle (Q), and pre-start taps while held
 q.id('cruise').onclick();
 assert.equal(q.run('cruise'),false,'#cruise blocked during #loading');
 q.key('c');
 assert.equal(q.run('tactical'),false,'C blocked during #loading');
 q.run("Object.assign(state.cars[0],{seeker:2,equipped:'standard'});");
 q.key('q');
 assert.equal(q.run('W.equipped(state.cars[0])'),'standard','Q blocked during #loading');
 q.run('tapHop=true;tapFreeze=true;tapSpecial=true;');
 q.go(2);
 // Release loading screen and verify pre-start taps are cleared and Sprint HUD is clean
 q.run('window.LCRRoad.waiting=()=>false;holdUntil=0;release();');
 assert.equal(q.run('tapFreeze'),false,'release clears energy taps from #loading');
 assert.equal(q.run('tapHop'),false);
 assert.equal(q.run('tapSpecial'),false);
 q.run('tapHop=true;tapFreeze=true;tapSpecial=true;tapFire=true;');
 q.go(2);
 assert.equal(q.run('tapFreeze'),false,'pre-launch Sprint clears energy taps');
 assert.equal(q.run('tapHop'),false);
 assert.equal(q.run('tapSpecial'),false);
 assert.equal(q.run('tapFire'),false);
 assert.equal(q.id('shell').attrs['data-sprint'],'true');
 assert.equal(q.id('arsenal').hidden,true,'#arsenal hidden in Sprint');
 assert.equal(q.id('tactics').hidden,true,'#tactics hidden in Sprint');
 assert.equal(q.id('weaponBar').hidden,true,'#weaponBar hidden in Sprint');
 // #sprintDelta hides without a personal best / ticks, then appears with gap vs best
 assert.equal(q.id('sprintDelta').hidden,true,'#sprintDelta hidden before ticks/best');
 q.run('state.sprint.best={car:0,splits:[200,400,600,800,1000,1200]};state.sprint.ticks=120;sprintHud(state.sprint);');
 assert.equal(q.id('sprintDelta').hidden,false,'#sprintDelta shown during Sprint vs best');
 assert.match(q.id('sprintDelta').textContent,/to G1/);

 // Advance a few ticks, then press R to restart Sprint cleanly
 q.run('state.sprint.ticks=120;state.cars[0].x+=200;');
 q.key('r');
 assert.equal(q.run('state.sprint.ticks'),0,'R restarts active Sprint immediately');
 assert.equal(q.run('mode'),'playing');
});

test('Help modal tabs switch cleanly and #rulesStrip opens Settings',()=>{
 const q=setup();
 assert.match(q.id('rulesStrip').textContent,/Normal.*Full/);
 q.id('rulesStrip').onclick();
 assert.equal(q.run('mode'),'settings');
 q.id('settingsClose').onclick();
 assert.equal(q.run('mode'),'garage');

 q.id('controls').onclick();
 assert.equal(q.run('mode'),'help');
 assert.equal(q.id('helpControls').hidden,false);
 assert.equal(q.id('helpKit').hidden,true);
 assert.equal(q.id('helpModes').hidden,true);
 q.id('helpTabKit').onclick();
 assert.equal(q.id('helpControls').hidden,true);
 assert.equal(q.id('helpKit').hidden,false);
 assert.equal(q.id('helpTabKit').attrs['aria-pressed'],'true');
 q.id('helpTabModes').onclick();
 assert.equal(q.id('helpModes').hidden,false);
 assert.equal(q.id('helpKit').hidden,true);
});

// --- Combat, AI, Weapons, Specials, Perks & Events ---

test('Campaign final boss spawns as The Warden, enraged EMP widens to r=300/20dmg, and Marrow fires EMP',()=>{
 const s=W.create(0,'suburbs','boss','full');
 const boss=s.cars.find(c=>c.boss);
 assert.ok(boss,'boss spawned');
 assert.equal(boss.bossKind,'warden');
 assert.equal(boss.rivalName,'The Warden');
 assert.equal(boss.bossNext,4);

 // Enraged Warden EMP hits target at distance 270 for 20 damage
 const s3=W.create(0,'mall','classic','full');s3.props=[];s3.pickups=[];s3.hazards=[];s3.nextDrop=1e9;s3.cars.length=2;
 Object.assign(s3.cars[0],{x:0,y:0,a:0,vx:0,vy:0,type:4,boss:true,bossKind:'warden',enraged:true,alt:0,cool:9,energyCool:9,hp:300,maxHp:300});
 Object.assign(s3.cars[1],{x:270,y:0,a:Math.PI,vx:0,vy:0,hp:100,maxHp:100,cool:9,alt:9,energyCool:9,shield:0});
 W.step(s3,{special:true},1/60);
 assert.equal(100-s3.cars[1].hp,20,'enraged Warden EMP hits at 270px for 20 dmg');

 // Non-boss Marrow (type 4) AI fires EMP when player is close and unblocked
 const s4=W.create(0,'mall','classic','full');s4.props=[];s4.pickups=[];s4.hazards=[];s4.nextDrop=1e9;s4.cars.length=2;
 Object.assign(s4.cars[0],{x:0,y:0,a:0,vx:0,vy:0,hp:100,maxHp:100,cool:9,alt:9,energyCool:9});
 Object.assign(s4.cars[1],{x:140,y:0,a:Math.PI,vx:0,vy:0,type:4,boss:false,bossKind:undefined,alt:0,cool:9,energyCool:9,hp:100,maxHp:100});
 let empSeen=false;
 // His pulse beats about every two seconds. Watch for one whole beat.
 for(let i=0;i<130;i++){
  W.step(s4,{},1/60);
  if(s4.events.some(e=>e.type==='emp'&&e.car===1))empSeen=true;
 }
 assert.ok(empSeen,'non-boss Marrow fires EMP via AI');
});

test('Overdrive + Boost hits 1.66x speed, Juggernaut resists knockback, and Railgun deals 30 dmg',()=>{
 const measure=(od,boost)=>{
  const s=W.create(0,'mall','classic','full');s.props=[];s.pickups=[];s.hazards=[];s.nextDrop=1e9;s.cars.length=1;
  const p=s.cars[0];Object.assign(p,{x:0,y:0,a:0,vx:p.spec.max*1.8,vy:0,boost:100,overdrive:od?5:0,cool:9,alt:9,energyCool:9});
  W.step(s,{gas:true,boost},1/60);
  return p.vx/p.spec.max;
 };
 const odBoost=measure(true,true),plainBoost=measure(false,true);
 assert.ok(odBoost>1.60&&odBoost<=1.665,`Overdrive+Boost ratio ${odBoost}`);
 assert.ok(odBoost>plainBoost+0.12,`Overdrive+Boost ${odBoost} beats plain Boost ${plainBoost}`);

 // Juggernaut mass 1.6x reduces knockback taken on head-on collision
 const collide=(jug)=>{
  const s=W.create(0,'mall','classic','full');s.props=[];s.pickups=[];s.hazards=[];s.nextDrop=1e9;s.cars.length=2;
  Object.assign(s.cars[0],{x:0,y:0,a:0,vx:0,vy:0,hp:200,maxHp:200,juggernaut:jug?5:0,cool:9,alt:9,energyCool:9});
  Object.assign(s.cars[1],{x:32,y:0,a:Math.PI,vx:-300,vy:0,hp:200,maxHp:200,cool:9,alt:9,energyCool:9});
  W.step(s,{},1/60);
  return Math.abs(s.cars[0].vx);
 };
 assert.ok(collide(true)<collide(false)*0.85,'Juggernaut takes less knockback');

 // Railgun primary damage is 30
 assert.equal(W.WEAPONS.rail.dmg,30);
 const sr=W.create(0,'mall','classic','full');sr.props=[];sr.pickups=[];sr.hazards=[];sr.nextDrop=1e9;sr.cars.length=2;
 Object.assign(sr.cars[0],{x:0,y:0,a:0,vx:0,vy:0,cool:0,alt:9,energyCool:9,rail:2,equipped:'rail'});
 Object.assign(sr.cars[1],{x:90,y:0,a:Math.PI,vx:0,vy:0,hp:200,maxHp:200,cool:9,alt:9,energyCool:9});
 W.step(sr,{fire:true},1/60);
 for(let i=0;i<6;i++)W.step(sr,{},1/60);
 assert.equal(200-sr.cars[1].hp,30,'Railgun primary hit deals 30 dmg');
});

test('Burn ticks 2.5, fire pool deals 6*dt after spawn frame, and Remote C4 prioritizes detonate with self-blast',()=>{
 const sb=W.create(0,'mall','classic','full');sb.props=[];sb.pickups=[];sb.hazards=[];sb.nextDrop=1e9;sb.cars.length=1;
 Object.assign(sb.cars[0],{x:0,y:0,a:0,vx:0,vy:0,hp:100,maxHp:100,burning:2,burnTick:0.39,cool:9,alt:9,energyCool:9});
 W.step(sb,{},1/60);
 assert.equal(100-sb.cars[0].hp,2.5,'Burn tick deals 2.5 dmg');

 // Fire pool deals 6*dt on subsequent frames (not spawn frame)
 const sf=W.create(0,'mall','classic','full');sf.props=[];sf.pickups=[];sf.hazards=[];sf.nextDrop=1e9;sf.cars.length=1;
 sf.time=1;
 sf.fires.push({x:0,y:0,z:0,r:52,life:5,born:0.5,owner:1});
 Object.assign(sf.cars[0],{x:0,y:0,a:0,vx:0,vy:0,hp:100,maxHp:100,burning:0,burnTick:0.39,cool:9,alt:9,energyCool:9});
 const hp0=sf.cars[0].hp;
 W.step(sf,{},1/60);
 const lost=hp0-sf.cars[0].hp;
 assert.ok(Math.abs(lost-6/60)<1e-6,`fire pool deals 6*dt direct DPS on frame 1 (lost ${lost})`);
 for(let i=0;i<26;i++)W.step(sf,{},1/60);
 const lostLater=hp0-sf.cars[0].hp;
 assert.ok(lostLater>2.5+26*6/60,'fire pool triggers 2.5 burn tick on top of 6*dt direct DPS');

 // Armed Remote C4 detonates before Breaker and deals 50% self-damage within d<=60
 const sc=W.create(0,'mall','classic','full');sc.props=[];sc.pickups=[];sc.hazards=[];sc.nextDrop=1e9;sc.cars.length=1;
 Object.assign(sc.cars[0],{x:0,y:0,a:0,vx:0,vy:0,hp:100,maxHp:100,cool:0,alt:9,energyCool:9,remote:0,armedRemote:1,equipped:'remote',breaker:true});
 sc.remotes=[{x:30,y:0,vx:0,vy:0,z:0,deck:-1,owner:0,life:10}];
 W.step(sc,{fire:true},1/60);
 assert.equal(sc.cars[0].breaker,true,'Breaker preserved because armed Remote C4 fired first');
 assert.equal(sc.cars[0].armedRemote,0,'Remote C4 detonated');
 assert.ok(sc.cars[0].hp<100,'close C4 deals self-damage within d<=60');
});

test('Tow Line whiff refund, 3-mine Confetti, Hairpin charge/boost, Shock Mine EMP stall, Nova Shield early det',()=>{
 // Tow Line whiff refunds c.alt=1 on advanced(s)
 const st=W.create(1,'mall','classic','full');st.props=[];st.pickups=[];st.hazards=[];st.nextDrop=1e9;st.cars.length=2;
 Object.assign(st.cars[0],{x:0,y:0,a:0,vx:0,vy:0,alt:0,cool:9,energyCool:9});
 Object.assign(st.cars[1],{x:800,y:0,a:Math.PI,vx:0,vy:0,alt:9,cool:9,energyCool:9});
 W.step(st,{special:true},1/60);
 assert.ok(st.cars[0].alt<=1.01&&st.cars[0].alt>0.5,`Tow Line whiff refunded to ~1s (got ${st.cars[0].alt})`);

 // Confetti drops 3 mines on full maps
 const sm=W.create(2,'mall','classic','full');sm.props=[];sm.pickups=[];sm.hazards=[];sm.nextDrop=1e9;sm.cars.length=1;
 Object.assign(sm.cars[0],{x:0,y:0,a:0,vx:0,vy:0,alt:0,cool:9,energyCool:9});
 W.step(sm,{special:true},1/60);
 assert.equal(sm.mines.length,3,'Confetti drops 3-mine fan on full map');

 // Hairpin adds +30 boost and +0.4 Breaker charge on advanced(s)
 const sh=W.create(3,'mall','classic','full');sh.props=[];sh.pickups=[];sh.hazards=[];sh.nextDrop=1e9;sh.cars.length=1;
 Object.assign(sh.cars[0],{x:0,y:0,a:0,vx:100,vy:0,boost:20,charge:0.1,alt:0,cool:9,energyCool:9});
 W.step(sh,{special:true,steer:1},1/60);
 assert.ok(sh.cars[0].boost>=49,`Hairpin granted +30 boost (got ${sh.cars[0].boost})`);
 assert.ok(sh.cars[0].charge>=0.47,`Hairpin granted +0.4 charge (got ${sh.cars[0].charge})`);

 // Shock Mine deals 22 dmg and 1.0s empStall
 const sk=W.create(0,'mall','classic','full');sk.props=[];sk.pickups=[];sk.hazards=[];sk.nextDrop=1e9;sk.cars.length=2;
 sk.mines.push({x:60,y:0,owner:0,life:8,kind:'mine'});
 Object.assign(sk.cars[0],{x:0,y:0,a:0,vx:0,vy:0,cool:9,alt:9,energyCool:9});
 Object.assign(sk.cars[1],{x:60,y:0,a:Math.PI,vx:0,vy:0,hp:100,maxHp:100,cool:9,alt:9,energyCool:9});
 W.step(sk,{},1/60);
 assert.equal(100-sk.cars[1].hp,22,'Shock Mine deals 22 dmg');
 assert.ok(sk.cars[1].empStall>=0.95,`Shock Mine stalls for 1.0s (got ${sk.cars[1].empStall})`);

 // Nova Shield early detonates on re-press
 const sn=W.create(0,'mall','classic','full');sn.props=[];sn.pickups=[];sn.hazards=[];sn.nextDrop=1e9;sn.cars.length=2;
 sn.perks={nova:1};
 Object.assign(sn.cars[0],{x:0,y:0,a:0,vx:0,vy:0,shield:1.0,cool:9,alt:9,energyCool:9});
 Object.assign(sn.cars[1],{x:100,y:0,a:Math.PI,vx:0,vy:0,hp:100,maxHp:100,cool:9,alt:9,energyCool:9});
 W.step(sn,{shield:true},1/60);
 assert.equal(sn.cars[0].shield,0,'Nova Shield consumed on early detonation');
 assert.ok(sn.cars[1].hp<100,'Nova Shield damaged nearby rival');
});

test('Pier has 60 pickups + Napalm + The Crest, Wheel picks nearest corridor, Spotlight breaks Cloak',()=>{
 const sp=W.create(0,'pier','explore','full');
 assert.ok(sp.pickups.length>=60,`Pier pickups=${sp.pickups.length}`);
 assert.ok(sp.pickups.some(p=>p.kind==='napalm'),'Pier includes Napalm');
 const crest=sp.hazards.find(h=>h.kind==='crest');
 assert.ok(crest,'Pier has The Crest attraction');
 Object.assign(sp.cars[0],{x:crest.x,y:crest.y,z:95,vx:250,vy:0,boost:10,breaker:false});
 W.step(sp,{},1/60);
 assert.equal(sp.cars[0].boost,100,'The Crest refills boost');
 assert.equal(sp.cars[0].breaker,true,'The Crest grants Breaker');

 // Runaway Wheel chooses nearest corridor
 const sw=W.create(0,'pier','classic','full');
 sw.cars[0].x=0;sw.cars[0].y=2600;sw.cars[0].hp=100;
 sw.shows=Shows.setup(123);sw.shows.next=0;
 Shows.step(sw,1/60,{floor:()=>0,strike(){},event(){},wall:()=>false,propHit(){},clear(){}});
 assert.equal(sw.show?.kind,'wheel');
 assert.equal(sw.show.path[0][1],2640,'Runaway Wheel picked boardwalk corridor y=2640');

 // Spotlight breaks Cloak and applies 1.25x vulnerability
 const ss=W.create(0,'suburbs','classic','full');ss.props=[];ss.pickups=[];ss.nextDrop=1e9;ss.cars.length=2;
 ss.hazards=[{kind:'spotlight',x:-220,y:0,cx:0,cy:0,r:100,orbit:220,speed:0.0001,phase:0}];
 const low=x=>{const z=A.terrainAt(ss,x,0).z;return {z,roadZ:z};};
 Object.assign(ss.cars[0],{...low(0),x:0,y:0,a:0,vx:0,vy:0,hp:100,maxHp:100,cloak:5,cool:9,alt:9,energyCool:9});
 Object.assign(ss.cars[1],{...low(400),x:400,y:0,a:Math.PI,vx:0,vy:0,cool:9,alt:9,energyCool:9});
 W.step(ss,{},1/60);
 assert.equal(ss.cars[0].cloak,0,'Spotlight breaks Cloak');
 assert.ok(ss.cars[0].spotted>0,'Spotlight marks car spotted');
 const dmgRun=(spotted)=>{
  const s=W.create(0,'suburbs','classic','full');s.props=[];s.pickups=[];s.hazards=[];s.nextDrop=1e9;s.cars.length=2;
  Object.assign(s.cars[0],{...low(0),x:0,y:0,a:0,vx:0,vy:0,hp:200,maxHp:200,spotted:spotted?1:0,cool:9,alt:9,energyCool:9});
  Object.assign(s.cars[1],{...low(90),x:90,y:0,a:Math.PI,vx:0,vy:0,cool:0,alt:9,energyCool:9,rail:2,equipped:'rail'});
  W.step(s,{},1/60);
  // Force direct shot hit
  s.shots.push({x:20,y:0,vx:-500,vy:0,life:1,owner:1,power:false,bounces:0});
  for(let i=0;i<6;i++)W.step(s,{},1/60);
  return 200-s.cars[0].hp;
 };
 const dPlain=dmgRun(false),dSpot=dmgRun(true);
 assert.ok(Math.abs(dSpot-dPlain*1.25)<0.05,`spotted dmg ${dSpot} vs ${dPlain*1.25}`);
});

test('getPropGrid invalidates when props are spliced and pushed at constant array length',()=>{
 const worldSrc=source('world.js').replace('return {WIDTH,HEIGHT,bounds,','return {lineBlocked,WIDTH,HEIGHT,bounds,');
 const ctx={LCRArenas:A,LCRShows:Shows};ctx.globalThis=ctx;
 vm.runInNewContext(worldSrc,ctx);
 const G=ctx.Wreck;
 const s=G.create(0,'mall','classic','full');
 s.props=[{x:100,y:-40,w:40,h:80,kind:'wall',hp:999,broken:false}];
 assert.equal(G.lineBlocked(s,0,0,200,0),true);
 // Replace element in-place via splice+push keeping length === 1
 s.props.splice(0,1);
 s.props.push({x:500,y:-40,w:40,h:80,kind:'wall',hp:999,broken:false});
 assert.equal(G.lineBlocked(s,0,0,200,0),false,'stale wall cleared after same-length swap');
 assert.equal(G.lineBlocked(s,400,0,600,0),true,'new wall indexed after same-length swap');
});

// --- Engine, Audio & Visuals ---

test('roadgl sky dome LRU evicts oldest texture after 2 venues, exposes progress(), and lights all eleven cars',()=>{
 const roadSrc=source('roadgl.js');
 assert.match(roadSrc,/domes=Array\(12\)\.fill\(null\)/);
 assert.match(roadSrc,/const domeOrder=\[\]/);
 assert.match(roadSrc,/while\(domeOrder\.length>2\)/);
 assert.match(roadSrc,/gl\.deleteTexture\(domes\[old\]\)/);
 assert.match(roadSrc,/lamps\[j\]=\[29,37,33,25,35,38,37\.7,37\.6,34\.2,37,39\]\[c\?\.type\]\|\|29/);
 // Since Build 104 a hit lights the paint and no longer bleaches it (tests/build104.test.cjs).
 assert.match(roadSrc,/lit\*=1\.\+wreck\.w\*\(\.30\*rim\+\.42\*spot\);/);

 // When !renderer, waiting() checks async asset globals and progress() counts [done, total]
 const canvas={addEventListener(){},getContext(){return null;}};
 const root={WebGL2RenderingContext:function(){},document:{getElementById:()=>canvas,createElement:()=>canvas},dispatchEvent(){}};
 const s={full:true,cars:[{type:0}]};
 root.window=root;
 vm.runInNewContext(source('sky.js')+roadSrc,root);
 assert.equal(root.LCRRoad.waiting(s),true);
 assert.deepEqual(Array.from(root.LCRRoad.progress(s)),[0,4]);
 root.LCRMaterials={};root.LCREffects={};
 assert.deepEqual(Array.from(root.LCRRoad.progress(s)),[2,4]);
 root.LCRCars[0]={};root.LCRPropModels={};
 assert.equal(root.LCRRoad.waiting(s),true,'the second file of models is still coming');
 root.LCRYardModels={};
 assert.equal(root.LCRRoad.waiting(s),false);
 assert.deepEqual(Array.from(root.LCRRoad.progress(s)),[4,4]);
});

test('scene3d handles cars 6/7 bendPanel and hit-flash pose, drawRearView supports Pier sky & ghost, sound adds gate cues',()=>{
 const scene=source('scene3d.js');
 assert.match(scene,/hit:alive&&c\.hit>0\?limit\(c\.hit\/\.15,0,1\):0/);
 assert.match(scene,/type===6/);
 assert.match(scene,/type===7/);

 const game=source('game.js');
 assert.match(game,/s\.arena==='pier'/);
 assert.match(game,/s\.sprint\?\.echo/);

 // Verify sound.js has gateAhead and gateBehind in both cues and voices
 const soundSrc=source('sound.js');
 assert.match(soundSrc,/gateAhead:\[/);
 assert.match(soundSrc,/gateBehind:\[/);
 assert.match(soundSrc,/gateAhead:\['chime'/);
 assert.match(soundSrc,/gateBehind:\['ping'/);
 const s=Sound.create(null);
 assert.doesNotThrow(()=>s.effect('gateAhead'));
 assert.doesNotThrow(()=>s.effect('gateBehind'));
});
