'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const W=require('../dist/world.js'),A=require('../dist/arenas.js'),Audio=require('../dist/sound.js');
const dir=path.resolve(__dirname,'../dist');

test('eleven-car garage has distinct stats and Flatliner/Ironclad compact lineups',()=>{
 assert.equal(W.GARAGE.length,11);
 assert.equal(new Set(W.GARAGE.map(c=>c.turn)).size,11);
 assert.equal(new Set(W.GARAGE.map(c=>c.mass)).size,11);
 assert.equal(W.GARAGE[4].name,'Flatliner');
 assert.equal(W.GARAGE[5].name,'Ironclad');
 assert.deepEqual(W.create(4).cars.map(c=>c.type),[4,0,1,2]);
 assert.deepEqual(W.create(5).cars.map(c=>c.type),[5,0,1,2]);
 assert.equal(W.create(0,'ironworks').cars[1].rivalName,'Kiln');
});

test('Flatliner EMP Pulse wipes incoming missiles, strips shield, stalls and chains arcs',()=>{
 const s=W.create(4,'ironworks','meltdown');
 s.props=[];s.cars.length=2;
 const [me,foe]=s.cars;
 Object.assign(me,{x:500,y:450,a:0,vx:0,vy:0,alt:0});
 Object.assign(foe,{x:620,y:450,a:Math.PI,vx:0,vy:0,shield:2,cool:5,hp:foe.maxHp});
 s.shots.push({x:580,y:450,vx:-200,vy:0,life:2,owner:1});
 s.mines.push({x:560,y:450,owner:1,life:8});
 W.step(s,{special:true},1/60);
 assert.equal(s.shots.length,0);
 assert.equal(s.mines.length,0);
 assert.equal(foe.shield,0);
 assert.ok(foe.empStall>0.8);
 assert.ok(foe.hp<foe.maxHp);
 assert.ok(s.arcs.length>=1);
});

test('Ironclad Afterburner Ram boosts speed and crushes props; Kiln telegraphs chargeUp',()=>{
 const s=W.create(5,'ironworks','meltdown');
 s.props=[];s.cars.length=2;
 const [me,foe]=s.cars;
 Object.assign(me,{x:400,y:450,a:0,vx:100,vy:0,alt:0});
 Object.assign(foe,{x:950,y:450,a:Math.PI,vx:0,vy:0});
 W.step(s,{special:true,gas:1},1/60);
 assert.ok(me.ramBoost>1.0);
 assert.ok(me.vx>350);
 // Kiln telegraph
 const b=W.create(0,'ironworks','meltdown');
 b.props=[];b.cars.length=2;
 Object.assign(b.cars[0],{x:400,y:450,a:0,vx:0,vy:0});
 Object.assign(b.cars[1],{x:650,y:450,a:Math.PI,vx:0,vy:0,alt:0,retry:0});
 W.step(b,{},1/60);
 assert.ok(b.cars[1].chargeUp,'Kiln should telegraph chargeUp');
});

test('Railgun pierces targets and chains lightning to a nearby rival',()=>{
 const s=W.create(0,'ironworks','meltdown');
 s.props=[];s.cars.length=3;
 const [me,t1,t2]=s.cars;
 Object.assign(me,{x:300,y:450,a:0,vx:0,vy:0,cool:0});
 Object.assign(t1,{x:400,y:450,vx:0,vy:0,hp:100,maxHp:100});
 Object.assign(t2,{x:520,y:460,vx:0,vy:0,hp:100,maxHp:100});
 W.pickup(me,'rail');
 assert.equal(W.equipped(me),'rail');
 W.step(s,{fire:true},1/60);
 for(let i=0;i<15;i++)W.step(s,{},1/60);
 assert.ok(t1.hp<100,'Primary target hit by rail');
 assert.ok(t2.hp<100,'Secondary target hit by chain lightning or pierce');
});

test('Overdrive pickup grants 7s buff with zero boost drain and faster fire',()=>{
 const s=W.create(0,'ironworks','meltdown');
 s.props=[];s.cars.length=1;
 const p=s.cars[0];
 p.boost=40;
 W.pickup(p,'overdrive');
 assert.equal(p.overdrive,7);
 assert.equal(p.boost,100);
 W.step(s,{gas:1,boost:true},1/60);
 assert.equal(p.boost,100,'Overdrive prevents boost drain');
});

test('all four live arena hazards operate cleanly',()=>{
 // slagVent
 const iron=W.create(0,'ironworks','meltdown','full');
 assert.ok(iron.hazards.some(h=>h.kind==='slagVent'));
 const vent=iron.hazards.find(h=>h.kind==='slagVent');
 iron.time=vent.period-0.5-vent.phase;
 Object.assign(iron.cars[0],{x:vent.x,y:vent.y,z:0,vx:0,vy:0,hp:100,maxHp:100});
 W.step(iron,{},1/60);
 assert.equal(vent.state,'active');
 assert.ok(iron.cars[0].hp<100&&iron.cars[0].burning>0);

 // lightning
 const park=W.create(0,'fossil','last-admission','full');
 assert.ok(park.hazards.some(h=>h.kind==='lightning'));
 const bolt=park.hazards.find(h=>h.kind==='lightning');
 park.time=bolt.period-0.46-bolt.phase;
 Object.assign(park.cars[0],{x:bolt.x,y:bolt.y,z:0,vx:0,vy:0,hp:100,maxHp:100});
 for(let i=0;i<5;i++)W.step(park,{},1/60);
 assert.ok(park.cars[0].hp<100||park.cars[0].empStall>0);

 // spotlight
 const lot=W.create(0,'drivein','dead-air','full');
 const spot=lot.hazards.find(h=>h.kind==='spotlight');
 assert.ok(spot);
 W.step(lot,{},1/60);
 Object.assign(lot.cars[0],{x:spot.cx,y:spot.cy,z:0,hp:100,maxHp:100});
 W.step(lot,{},1/60);
 assert.ok(lot.cars[0].spotted>0&&lot.cars[0].hp===100);

 // tram
 const mall=W.create(0,'mall','lost-property','full');
 const tram=mall.hazards.find(h=>h.kind==='tram');
 assert.ok(tram);
 Object.assign(mall.cars[0],{x:tram.cx,y:tram.y,z:0,vx:0,vy:0,ram:0,hp:100,maxHp:100});
 W.step(mall,{},1/60);
 assert.ok(mall.cars[0].hp<100);
});

test('all 5 new Blender landmarks and all 12 ElevenLabs audio assets exist',()=>{
 const meshes=vm.createContext({});
 vm.runInContext(fs.readFileSync(path.join(dir,'landmark-meshes.js'),'utf8'),meshes);
 for(const name of ['furnace','crane','crusher','stacks','monument']){
  const m=meshes.LCRMeshes[name];
  assert.ok(m&&m.v.length>30&&m.f.length>20,name);
 }
 const iron=W.create(0,'ironworks','meltdown','full');
 const placed=iron.structures.map(q=>q.mesh);
 for(const name of ['furnace','crane','crusher','stacks','monument'])assert.ok(placed.includes(name),name);

 const expected=['bgm.mp3','vo-start.mp3','vo-wreck.mp3','vo-double.mp3','vo-overdrive.mp3','vo-frozen.mp3','vo-win.mp3','sfx-explode.mp3','sfx-ram.mp3','sfx-rail.mp3','sfx-emp.mp3','sfx-freeze.mp3'];
 for(const f of expected)assert.ok(fs.statSync(path.join(dir,'audio',f)).size>1000,f);
});

test('scene3d draws all 4 venues (compact and full) without mutating state or emitting NaN',()=>{
 const root=vm.createContext({LCRArenas:A,Wreck:W});
 root.window=root;
 for(const f of ['landmark-meshes.js','streets.js','scene3d.js'])vm.runInContext(fs.readFileSync(path.join(dir,f),'utf8'),root);
 const ctx=new Proxy({},{get:(o,k)=>String(k).startsWith('create')?(...a)=>{assert.ok(a.every(Number.isFinite));return {addColorStop(){}};}:(...a)=>{assert.ok(a.every(v=>typeof v!=='number'||Number.isFinite(v)),String(k));}});
 for(const arena of ['mall','fossil','drivein','ironworks'])for(const size of ['compact','full']){
  const s=W.create(size==='full'?5:4,arena,undefined,size);
  const before=JSON.stringify(s);
  root.LCR3D.draw(ctx,s,{w:1024,h:600,dt:1/60,mode:'playing'});
  assert.equal(JSON.stringify(s),before,arena+' '+size);
 }
});

test('sound module supports 11 cars, new cues, voice(), toggleMusic() with zero pre-toggle audio',async()=>{
 let created=0;
 class FakeCtx{
  constructor(){created++;this.currentTime=1;this.state='running';this.destination={};}
  createGain(){return {gain:{value:0,setValueAtTime(){},setTargetAtTime(){},exponentialRampToValueAtTime(){},cancelScheduledValues(){}},connect(){}};}
  createOscillator(){return {frequency:{value:0,setValueAtTime(){},setTargetAtTime(){},exponentialRampToValueAtTime(){}},connect(){},start(){},stop(){}};}
  resume(){return Promise.resolve();}
 }
 const a=Audio.create(FakeCtx);
 assert.equal(created,0);
 assert.equal(a.voice('start'),false);
 assert.equal(await a.toggle(),true);
 assert.equal(created,1);
 for(const cue of ['railFire','emp','afterburn','overdrive','slag','lightning','doubleKill'])a.effect(cue);
 for(let type=0;type<W.GARAGE.length;type++)a.engine(260,true,type,false,0,false);
 assert.equal(a.musicEnabled,false);
});
