'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const W=require('../dist/world.js'),A=require('../dist/arenas.js');

const root=path.resolve(__dirname,'..');
const step=(s,n=1,cmd={})=>{for(let i=0;i<n;i++)W.step(s,cmd,1/60);};

test('Cloak breaks locks, hides from distant lockOn and grants +35% ambush damage',()=>{
 const s=W.create(0,'mall','lost-property','full');
 const [p,r]=s.cars;
 s.cars.length=2;s.props=[];s.pickups=[];s.hazards=[];
 Object.assign(p,{x:200,y:465,a:0,vx:0,vy:0,cloak:0,cool:0,alt:5});
 Object.assign(r,{x:520,y:465,a:Math.PI,vx:0,vy:0,cool:5,alt:5,tow:{id:0}});
 s.shots.push({x:420,y:465,vx:-300,vy:0,life:2,owner:1,lock:0});
 W.pickup(p,'cloak');
 assert.equal(p.cloak,6.5);
 step(s,1,{});
 assert.equal(r.tow,null,'Cloak clears rival tow lock');
 assert.equal(s.shots[0].lock,undefined,'Cloak breaks incoming missile lock');
 assert.equal(W.lockOn(s,r),null,'Rival cannot lock onto cloaked car beyond 95u');
 s.shots=[];
 const hpBefore=r.hp;
 step(s,1,{fire:true});
 assert.equal(p.cloak,0,'Firing breaks Cloak');
 assert.ok(s.events.some(e=>e.type==='ambush'&&e.car===0),'Expected ambush event');
 assert.ok(s.shots.some(sh=>sh.ambush),'Expected ambush flag on fired shot');
 step(s,40,{});
 const dmg=hpBefore-r.hp;
 assert.ok(Math.abs(dmg-4.0*1.35)<0.05,'Expected +35% ambush shot damage, got '+dmg);
});

test('Juggernaut clears & blocks fire/ice, cuts damage 45% and boosts prop crushing',()=>{
 const s=W.create(0,'mall','lost-property','full');
 const [p,r]=s.cars;
 s.cars.length=2;s.props=[];s.pickups=[];s.hazards=[];
 Object.assign(p,{x:300,y:465,a:0,burning:3,frozen:2});
 Object.assign(r,{x:240,y:465,a:0,cool:5,alt:5});
 W.pickup(p,'juggernaut');
 assert.equal(p.juggernaut,7.5);
 assert.equal(p.burning,0);
 assert.equal(p.frozen,0);
 const hp0=p.hp;
 s.shots.push({x:295,y:465,vx:500,vy:0,life:1,owner:1,kind:'napalm'});
 step(s,1,{});
 assert.equal(p.burning,0,'Juggernaut blocks burning');
 assert.ok(Math.abs((hp0-p.hp)-10*0.55)<0.05,'Expected 45% damage reduction, got '+(hp0-p.hp));
 const hp1=p.hp;
 s.shots.push({x:295,y:465,vx:500,vy:0,life:1,owner:1,kind:'freeze'});
 step(s,1,{});
 assert.equal(p.frozen,0,'Juggernaut blocks freeze');
 assert.ok(Math.abs((hp1-p.hp)-4*0.55)<0.05,'Expected 45% freeze damage reduction');
});

test('Energy Hop launches vertically on both flat and hill maps and lands cleanly',()=>{
 for(const [arena,chapter] of [['mall','lost-property'],['suburbs','hillcrest']]){
  const s=W.create(0,arena,chapter,'full');
  s.cars.length=1;const p=s.cars[0];
  Object.assign(p,{x:0,y:465,a:0,vx:0,vy:0,z:0,roadZ:0,airVz:0,deck:-1,boost:100,energyCool:0});
  step(s,1,{hop:true});
  assert.ok(s.events.some(e=>e.type==='hop'),'Expected hop event on '+arena);
  assert.equal(p.boost,75,'Hop should spend 25 boost on '+arena);
  let maxZ=0;
  for(let i=0;i<70;i++){step(s,1,{});maxZ=Math.max(maxZ,p.z||0);}
  assert.ok(maxZ>20,'Expected vertical hop arc on '+arena+', maxZ='+maxZ);
  assert.equal(p.z,0,'Expected clean landing on '+arena);
  assert.equal(p.breaker,false,'Hop should not grant Breaker');
 }
});

test('Rear-Fire spends 20 boost and shoots backward without turning the car',()=>{
 const s=W.create(0,'mall','lost-property','full');
 s.cars.length=1;s.props=[];const p=s.cars[0];
 Object.assign(p,{x:400,y:465,a:0,vx:0,vy:0,boost:100,energyCool:0});
 W.pickup(p,'seeker');
 step(s,1,{rear:true});
 assert.ok(s.events.some(e=>e.type==='rearFire'),'Expected rearFire event');
 assert.equal(p.boost,80,'Rear-Fire should spend 20 boost');
 assert.equal(p.a,0,'Car heading must remain unchanged');
 const shot=s.shots.find(q=>q.owner===0);
 assert.ok(shot&&shot.vx<0,'Backward projectile should travel negative X');
 assert.equal(shot.kind,'seeker');
});

test('Boss mode spawns The Warden with boosted armor and renders cleanly in scene3d',()=>{
 const s=W.create(0,'suburbs','boss','full');
 assert.equal(s.boss,true);
 assert.equal(s.chapter,'boss');
 const boss=s.cars[1];
 assert.equal(boss.boss,true);
 assert.equal(boss.rivalName,'The Warden');
 assert.ok(boss.maxHp>boss.spec.hp*1.5);
 assert.equal(boss.hp,boss.maxHp);
 // Render through scene3d and assert no mutation and all finite numbers
 const ops=[];
 const g={
  save(){},restore(){},beginPath(){},closePath(){},moveTo(){},lineTo(){},arc(){},stroke(){},fill(){},
  fillRect(){},clearRect(){},strokeRect(){},strokeText(){},fillText(){},translate(){},rotate(){},scale(){},setLineDash(){},
  createRadialGradient(){return {addColorStop(){}};},createLinearGradient(){return {addColorStop(){}};},
  measureText(t){return {width:t.length*7};}
 };
 const checked=new Proxy(g,{get(target,prop){
  if(typeof target[prop]!=='function')return target[prop];
  return (...args)=>{for(const a of args)if(typeof a==='number'&&!Number.isFinite(a))ops.push(prop+':'+a);return target[prop](...args);};
 }});
 const win={LCRArenas:A,Wreck:W};
 const load=file=>vm.runInNewContext(fs.readFileSync(path.join(root,'dist',file),'utf8'),{window:win,globalThis:win,Math,Number,Array,Float32Array,Int32Array,Uint8Array,Map,Set,WeakMap,Object,console});
 load('landmarks.js');load('landmark-meshes.js');load('streets.js');load('scene3d.js');
 win.LCRStreets.prepare(s);
 s.cars[0].cloak=4;s.cars[1].juggernaut=4;
 const before=JSON.stringify(s);
 win.LCR3D.draw(checked,s,{w:800,h:500,dt:1/60,mode:'playing',reduce:false,boosting:false,flashes:[],shake:0});
 assert.equal(JSON.stringify(s),before,'scene3d mutated boss state');
 assert.deepEqual(ops,[],'Non-finite canvas args: '+ops.join(', '));
});

test('Cloak and Juggernaut pickups exist and are reachable across all 5 full arenas',()=>{
 for(const id of Object.keys(A.layouts)){
  const s=W.create(0,id,'classic','full'),p=s.cars[0];
  for(const kind of ['cloak','juggernaut']){
   const found=s.pickups.filter(q=>q.kind===kind);
   assert.ok(found.length>=1,'Missing '+kind+' on '+id);
   for(const q of found){
    assert.ok(s.props.every(r=>A.boxDistance(q.x,q.y,r)>=34),id+' '+kind+' too close to prop at '+q.x+','+q.y);
    assert.ok(A.path(s,p,q).length>0,id+' '+kind+' unreachable at '+q.x+','+q.y);
   }
  }
 }
});

test('dist/landmark-meshes.js contains Build 29 Blender landmarks with valid hex palettes',()=>{
 const ctx={};
 vm.runInNewContext(fs.readFileSync(path.join(root,'dist/landmark-meshes.js'),'utf8'),ctx);
 for(const key of ['billboard','celltower','monolith']){
  const m=ctx.LCRMeshes[key];
  assert.ok(m,'Missing mesh '+key);
  assert.ok(m.v.length>=9&&m.f.length>=4);
  assert.ok(m.p.every(c=>/^\+?[0-9a-f]{6}$/.test(c)),'Invalid palette on '+key);
 }
});

test('Night Shift Campaign runs 5 chapters with Boss HUD, score/rank and career trophies',()=>{
 const elements=new Map(),storage=new Map();
 const makeEl=id=>{
  const el={id,hidden:false,disabled:false,textContent:'',value:0,dataset:{},children:[],
   attrs:{},style:{setProperty(){}},classList:{add(){},remove(){},contains(){return false;}},
   setAttribute(k,v){this.attrs[k]=String(v);},getAttribute(k){return this.attrs[k]??null;},
   append(...items){this.children.push(...items);},after(){},focus(){},scrollTop:0,
   querySelectorAll(){return [];},addEventListener(){},getBoundingClientRect(){return {left:0,top:0,width:800,height:500};},
   getContext(){return {save(){},restore(){},beginPath(){},closePath(){},moveTo(){},lineTo(){},arc(){},stroke(){},fill(){},fillRect(){},clearRect(){},strokeRect(){},strokeText(){},fillText(){},translate(){},rotate(){},scale(){},setLineDash(){},setTransform(){},createRadialGradient(){return {addColorStop(){}};},createLinearGradient(){return {addColorStop(){}};},measureText(t){return {width:t.length*7};}};}};
  elements.set(id,el);return el;
 };
 const doc={getElementById:id=>elements.get(id)||makeEl(id),createElement:tag=>makeEl('el_'+elements.size),addEventListener(){}};
 const win={
  document:doc,navigator:{},Math,Number,Array,Object,Set,Map,WeakMap,Float32Array,Int32Array,Uint8Array,JSON,Promise,console,
  requestAnimationFrame(){return 0;},addEventListener(){},dispatchEvent(){},devicePixelRatio:1,
  ResizeObserver:class{observe(){}},
  localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v))},
  matchMedia:()=>({matches:false}),LCRArenas:A,Wreck:W
 };
 win.window=win;win.globalThis=win;
 const ctx=vm.createContext(win);
 makeEl('sizeButton').setAttribute('aria-pressed','false');
 vm.runInContext(fs.readFileSync(path.join(root,'dist/game.js'),'utf8'),ctx);
 elements.get('campaign').onclick();
 assert.match(elements.get('speaker').textContent,/1\/5/);
 for(let i=0;i<4;i++){
  vm.runInContext("state.cars.slice(1).forEach(c=>c.hp=0);result('win');continueRun();",ctx);
 }
 assert.match(elements.get('speaker').textContent,/5\/5/);
 assert.equal(vm.runInContext('state.boss',ctx),true);
 vm.runInContext("skipIntro();markImpact({by:0,target:1,kind:'ram',credited:true,amount:200,ko:true,dx:1,dy:0});state.cars.slice(1).forEach(c=>c.hp=0);result('win');",ctx);
 assert.match(elements.get('endTitle').textContent,/Night Shift clear/);
 assert.ok(Number(elements.get('recapScore').textContent)>=1000);
 assert.ok(/^[SABC]$/.test(elements.get('recapRank').textContent));
 const saved=JSON.parse(storage.get('lcr-career-v29'));
 assert.deepEqual(saved.clearedCars,[0]);
 assert.ok(saved.bestScore>=1000);
});
