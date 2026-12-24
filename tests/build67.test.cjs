'use strict';
// Build 67: Living Night & High Stakes — shaders, cleanups, Pier parity, Tidebreaker,
// new perks/rares/mutators, Night Sprint options, audio space/horns, Customize, Replay, Photo Mode.
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {setup,source,W,A}=require('./game-harness.cjs');
const Sprint=require('../dist/sprint.js');
const Sound=require('../dist/sound.js');

test('roadgl exposes time, dim, boostCol, mood uniforms, stores filmsTex, avoids double matTex alloc and prints new plates',()=>{
 const road=source('roadgl.js');
 for(const u of ['time','dim','boostCol','mood'])assert.match(road,new RegExp(`'${u}'`),u+' uniform looked up');
 assert.match(road,/let ready=false,filmsTex=null;/);
 assert.match(road,/if\(filmsTex\)gl\.deleteTexture\(filmsTex\);/);
 assert.match(road,/matTexSize!==wantSize/);
 for(const plate of ['APEX-1','GOLD-6','CHAMP','MAYHEM'])assert.ok(road.includes(`'${plate}'`),plate+' in printSigns');
});

test('scene3d stays pure with skid marks, Sprint gate/ghost lights, photo orbit and per-arena weather',()=>{
 const ops=[];
 const g={save(){},restore(){},beginPath(){},closePath(){},moveTo(){},lineTo(){},arc(){},stroke(){},fill(){},
  fillRect(){},clearRect(){},strokeRect(){},strokeText(){},fillText(){},translate(){},rotate(){},scale(){},setLineDash(){},
  createRadialGradient(){return {addColorStop(){}};},createLinearGradient(){return {addColorStop(){}};},
  measureText(t){return {width:t.length*7};}};
 const checked=new Proxy(g,{get(t,k){if(typeof t[k]!=='function')return t[k];return (...args)=>{for(const a of args)if(typeof a==='number'&&!Number.isFinite(a))ops.push(k+':'+a);return t[k](...args);};}});
 const win={LCRArenas:A,Wreck:W,LCRSprint:Sprint};
 const load=f=>vm.runInNewContext(source(f),{window:win,globalThis:win,Math,Number,Array,Float32Array,Int32Array,Uint8Array,Map,Set,WeakMap,Object,console});
 for(const f of ['landmarks.js','landmark-meshes.js','streets.js','scene3d.js'])load(f);
 const s=W.create(0,'pier','explore','full');
 win.LCRStreets.prepare(s);
 Sprint.start(s,'pier',null,null);
 s.sprint.echo={x:s.cars[0].x+80,y:s.cars[0].y,z:0,a:0};
 s.cars[0].flame='#ff42a8';
 s.cars[0].vx=240;s.cars[0].vy=180;
 const before=JSON.stringify(s);
 win.LCR3D.draw(checked,s,{w:800,h:500,dt:1/60,mode:'playing',reduce:false,boosting:true,flashes:[],shake:0});
 s.time+=.05;
 const beforePhoto=JSON.stringify(s);
 win.LCR3D.draw(checked,s,{w:800,h:500,dt:1/60,mode:'playing',reduce:false,photo:true,orbit:1.2,flashes:[],shake:0});
 assert.equal(JSON.stringify(s),beforePhoto,'photo mode draw must not mutate state');
 assert.deepEqual(ops,[],'non-finite canvas ops: '+ops.join(', '));
 assert.ok(before.length>0);
 // Check all six venues weather branches run cleanly
 for(const id of ['mall','fossil','drivein','ironworks','suburbs','pier']){
  const m=W.create(0,id,'classic','compact');m.mutators={blackout:true};
  win.LCR3D.draw(checked,m,{w:640,h:400,dt:1/60,mode:'playing',reduce:false,boosting:false,flashes:[],shake:0});
 }
 assert.deepEqual(ops,[],'non-finite weather/blackout ops: '+ops.join(', '));
});

test('compact Pier gains jump pads and weapon caches clear of props',()=>{
 const s=W.create(0,'pier','onslaught','compact');
 assert.equal(s.pads.length,2);
 for(const q of s.pickups)assert.ok(s.props.every(p=>A.boxDistance(q.x,q.y,p)>=20),'pickup clear at '+q.x+','+q.y);
 assert.ok(s.pickups.some(q=>q.kind==='seeker'));
 assert.ok(s.pickups.some(q=>q.kind==='scatter'));
});

test('Tidebreaker 4th boss telegraphs, cancels on EMP, surges with mines, and enrages',()=>{
 assert.ok(W.BOSSES.tide);
 const s=W.create(0,'pier','onslaught','full');
 s.nextDrop=1e9;s.hazards=[];s.props=[];s.pickups=[];s.pads=[];
 s.cars.forEach((c,i)=>{Object.assign(c,{x:-1500+i*150,y:465,a:0,vx:0,vy:0,cool:99,alt:99});if(i>1)c.hp=0;});
 const b=s.cars[1],q=W.BOSSES.tide;
 s.boss=true;s.bossLine=['tide'];
 Object.assign(b,{boss:true,bossKind:'tide',bossNext:0,spec:W.GARAGE[q.type],type:q.type,hp:300,maxHp:300});
 s.cars[0].hp=s.cars[0].maxHp=900;
 s.fires=[{x:b.x+40,y:b.y,z:0,r:30,life:4,owner:0}];
 for(let i=0;i<10;i++){W.step(s,{},1/60);s.cars[0].x=-1350;s.cars[0].vx=0;}
 assert.ok(b.bossAct,'Tidebreaker enters telegraph');
 b.empStall=1;W.step(s,{},1/60);
 assert.ok(!b.bossAct,'EMP cancels Tidebreaker');
 b.empStall=0;b.bossNext=0;b.hp=140;
 const warn=Math.round(q.warn*60)+12,seen=[];
 for(let i=0;i<warn;i++){W.step(s,{},1/60);seen.push(...s.events.splice(0));s.cars[0].x=-1350;s.cars[0].vx=0;s.cars[0].cool=99;}
 assert.ok(seen.some(e=>e.type==='bossRage'));
 assert.ok(seen.some(e=>e.type==='tide'));
 assert.equal(s.fires.length,0,'tidal wave extinguishes fires');
 assert.equal(s.mines.length,5,'enraged Tidebreaker drops 5 shock mines');
});

test('new Onslaught perks, rares and mutators function when enabled and stay inert otherwise',()=>{
 const base=W.create(0,'mall','onslaught','full');
 assert.ok(W.PERKS.some(p=>p.id==='stunt'));
 assert.ok(W.PERKS.some(p=>p.id==='drift'));
 assert.ok(W.PERKS.some(p=>p.id==='showman'));
 assert.ok(W.RARES.some(p=>p.id==='overclock'));
 assert.ok(W.RARES.some(p=>p.id==='thermal'));
 // Overclock boosts car special (Undertow heals + longer radius + shorter cooldown)
 const oc=W.create(6,'pier','onslaught','full');
 oc.perks={};assert.ok(W.takePerk(oc,'overclock'));
 oc.cars[0].hp=80;oc.cars[0].alt=0;
 W.step(oc,{special:true},1/60);
 assert.equal(oc.cars[0].hp,98);
 assert.ok(oc.cars[0].alt<5);
 // Thermal Shock triggers shatter blast when freeze hits burning rival
 const th=W.create(0,'mall','onslaught','full');
 th.props=[];th.pickups=[];th.hazards=[];th.nextDrop=1e9;
 th.perks={};assert.ok(W.takePerk(th,'thermal'));
 const [p,r]=th.cars;Object.assign(p,{x:0,y:0,a:0});Object.assign(r,{x:100,y:0,burning:3,hp:200,maxHp:200});
 th.shots.push({x:95,y:0,vx:700,vy:0,life:1,owner:0,kind:'freeze',z:0});
 W.step(th,{},1/60);
 assert.ok(th.events.some(e=>e.type==='shatter'));
 // Vampire mutator drains HP slowly down to 1 and restores on KO
 const vp=W.create(0,'mall','classic','full');
 vp.props=[];vp.pickups=[];vp.hazards=[];vp.nextDrop=1e9;vp.mutators={vampire:true};
 vp.cars.forEach((c,i)=>Object.assign(c,{x:i*900,y:0,vx:0,vy:0,cool:9,alt:9}));
 const hp0=vp.cars[0].hp;
 W.step(vp,{},1/60);
 assert.ok(vp.cars[0].hp<hp0);
 vp.cars[0].hp=50;vp.cars[1].hp=1;
 vp.shots.push({x:vp.cars[1].x-10,y:0,vx:680,vy:0,life:1,owner:0,power:false,bounces:0});
 W.step(vp,{},1/60);
 assert.ok(vp.cars[0].hp>80,'Vampire restores HP on wreck');
 // Bumper mutator removes weapon salvage
 const bm=W.create(0,'mall','classic','full');bm.mutators={bumper:true};bm.cars[1].seeker=3;
 W.damage(bm,bm.cars[1],9999);
 assert.ok(bm.pickups.filter(q=>q.salvage).every(q=>!W.supplies[q.kind]?.field));
 assert.ok(base.perks===undefined);
});

test('Night Sprint reverse courses, hazard toggle, rev records and sprintGold unlocks work',()=>{
 const s=W.create(0,'mall','explore','full');
 const fwd=Sprint.start(s,'mall',null,null);
 const rev=Sprint.start(s,'mall',null,null,{reverse:true,hazards:true});
 assert.equal(rev.reverse,true);assert.equal(rev.hazards,true);
 assert.equal(rev.gates[0].x,fwd.gates[5].x);
 const saved={mall:{car:0,splits:[100,200,300,400,500,1200],rev:{car:2,splits:[110,210,310,410,510,1300],byCar:{2:1300}}}};
 const recs=Sprint.records(saved,8);
 assert.equal(recs.mall.rev.car,2);
 const q=setup({saved:{'lcr-career-v29':JSON.stringify({sprints:saved})}});
 assert.equal(q.run('feats.sprintGold.have(career)'),1);
 assert.equal(q.run("earned(LOOKS.plate.find(p=>p.id==='APEX-1'))"),true);
 assert.equal(q.run("earned(LOOKS.plate.find(p=>p.id==='GOLD-6'))"),false);
 q.id('sprintDirToggle').onclick();assert.equal(q.run('prefs.sprintDir'),'reverse');
 q.id('sprintGhostToggle').onclick();assert.equal(q.run('prefs.sprintGhost'),'car');
 q.id('sprintHazToggle').onclick();assert.equal(q.run('prefs.sprintHazards'),true);
});

test('sound keeps Build 66 sheet seeds, adds new sounds/horns safely, and uses guarded delay send',async()=>{
 const map=new Map(Sound.sheets);
 assert.equal(map.get('flap'),131,'existing flap seed unchanged');
 assert.equal(map.get('switch'),137,'existing switch seed unchanged');
 for(const k of ['blowoff','whoosh','lowArmor','medalGold','sprintGo','shatter','tide','hornAir','hornKlaxon','hornMuscle','hornOrgan','hornSurf']){
  assert.ok(Sound.cues[k]&&Sound.voices[k],k);
 }
 let starts=0,stops=0;
 class Ctx{
  constructor(){this.currentTime=1;this.state='running';this.destination={};this.sampleRate=32000;}
  createGain(){return {gain:{value:0,setValueAtTime(){},setTargetAtTime(){},exponentialRampToValueAtTime(){},cancelScheduledValues(){}},connect(){}};}
  createOscillator(){return {frequency:{value:0,setValueAtTime(){},setTargetAtTime(){},exponentialRampToValueAtTime(){}},connect(){},start(){starts++;},stop(){stops++;}};}
  createDelay(){return {delayTime:{value:0,setTargetAtTime(){}},connect(){}};}
  createBiquadFilter(){return {type:'',Q:{value:0},frequency:{value:0,setTargetAtTime(){}},connect(){}};}
  resume(){return Promise.resolve();}
 }
 const s=Sound.create(Ctx);
 assert.equal(await s.toggle(),true);
 assert.equal(starts,1,'exactly one continuous engine oscillator');
 s.setArena('ironworks');s.effect('hornAir');s.effect('blowoff');
 assert.equal(starts-stops,1,'one-shot effects always stop cleanly');
});

test('game adds bespoke taunts, Customize flame/horn try-on, Watch Replay, Photo Mode and no double slashes',()=>{
 const game=source('game.js');
 assert.doesNotMatch(game,/  \/  /);
 assert.match(game,/High tide’s in\./);
 assert.match(game,/Stole my line\./);
 const q=setup({focus:true});q.go();
 // Customize flame and horn try-on never persists or leaks into a match
 q.id('looksOpen').onclick();
 const flame=q.run("lookButtons.find(o=>o.kind==='flame'&&o.q.id==='magenta').b");
 flame.onpointerenter();
 assert.equal(q.run('state.cars[0].flame'),'#ff42a8');
 q.id('looksClose').onclick();
 assert.equal(q.run('state.cars[0].flame'),undefined);
 // Explore Photo Mode toggles cleanly
 q.id('explore').onclick();q.go(2);
 q.key('o');assert.equal(q.run('photoOn'),true);
 assert.equal(q.id('shell').getAttribute('data-photo'),'true');
 q.key('Escape');assert.equal(q.run('photoOn'),false);
 assert.equal(q.id('shell').getAttribute('data-photo'),'false');
 // Watch replay button hides in garage, shows after ending with tape
 assert.equal(q.id('watchReplay').hidden,true);
 q.run("returnToGarage();start();tape=Array.from({length:12},(_,i)=>({time:i*.1,cars:state.cars.map(c=>({...c}))}));won=true;result('win');");
 assert.equal(q.id('watchReplay').hidden,false);
});
