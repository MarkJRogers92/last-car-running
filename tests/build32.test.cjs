'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const dist=process.env.LCR_DIST||path.resolve(__dirname,'../dist');
const W=require(path.join(dist,'world.js')),A=require(path.join(dist,'arenas.js'));
const source=f=>fs.readFileSync(path.join(dist,f),'utf8');
const step=(s,n=1,cmd={})=>{for(let i=0;i<n;i++)W.step(s,cmd,1/60);};

// An Onslaught arena with one rival parked beside the player.
function duel(size='full'){
 const s=W.create(0,'mall','onslaught',size);s.nextDrop=1e9;s.hazards=[];s.props=[];s.pickups=[];s.pads=[];
 s.cars.forEach((c,i)=>Object.assign(c,{x:-1500+i*90,y:465,a:0,vx:0,vy:0,cool:9,alt:9}));return s;
}
const own=(s,...ids)=>{s.perks={};for(const id of ids)assert.ok(W.takePerk(s,id),id);return s;};

// The shipped page scripts on a full map, with a hand-cranked frame callback.
function setup({saved={},pad=null,reduce=false}={}){
 const els=new Map(),storage=new Map(Object.entries(saved)),listeners={};let next=null,now=0;
 const g=new Proxy({},{get:(o,k)=>k in o?o[k]:/Gradient$/.test(String(k))?()=>({addColorStop(){}}):k==='measureText'?t=>({width:t.length*7}):()=>{},set:(o,k,v)=>(o[k]=v,true)});
 const el=()=>({hidden:false,disabled:false,textContent:'',value:0,dataset:{},children:[],attrs:{},style:{setProperty(){}},
  classList:{add(){},remove(){},contains:()=>false},setAttribute(k,v){this.attrs[k]=String(v);},getAttribute(k){return this.attrs[k]??null;},
  append(...q){this.children.push(...q);},after(){},focus(){},click(){this.onclick?.();},querySelectorAll:()=>[],addEventListener(){},
  getBoundingClientRect:()=>({left:0,top:0,width:900,height:600,right:900,bottom:600}),getContext:()=>g});
 const id=k=>{if(!els.has(k))els.set(k,el());return els.get(k);};
 const win={document:{getElementById:id,createElement:el,addEventListener(){}},navigator:{getGamepads:()=>pad?[pad]:[]},console,
  requestAnimationFrame:f=>{next=f;return 1;},addEventListener:(k,f)=>(listeners[k]??=[]).push(f),dispatchEvent(){},devicePixelRatio:1,
  ResizeObserver:class{observe(){}},localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v))},
  matchMedia:q=>({matches:reduce&&/reduced-motion/.test(q)}),LCRArenas:A,Wreck:W};
 win.window=win;win.globalThis=win;const ctx=vm.createContext(win);
 id('sizeButton').setAttribute('aria-pressed','true');
 vm.runInContext(source('atlas.js'),ctx);vm.runInContext(source('game.js'),ctx);
 const run=s=>vm.runInContext(s,ctx);
 const key=(k,type='keydown')=>{let stop=false;const e={key:k,preventDefault(){},stopImmediatePropagation(){stop=true;}};for(const f of listeners[type]||[]){if(stop)break;f(e);}};
 return {id,run,storage,key,go(n=1){for(let i=0;i<n;i++){const f=next;next=null;assert.ok(f,'the game loop stopped');f(now+=1000/60);}}};
}

test('an upgrade offer is three different choices the player can still use',()=>{
 for(const size of ['full','compact']){
  const s=W.create(0,'mall','onslaught',size);
  for(let i=0;i<60;i++){
   const seed=s.seed,offer=W.perkOffer(s);
   assert.equal(s.seed,seed,'rolling an offer must not change the fight');
   assert.equal(offer.length,3);assert.equal(new Set(offer.map(p=>p.id)).size,3);
   if(size==='compact')assert.ok(offer.every(p=>!p.energy));
  }
 }
 const s=W.create(0,'mall','onslaught','full');
 for(const p of W.PERKS){for(let i=0;i<p.max;i++)assert.ok(W.takePerk(s,p.id));assert.equal(W.takePerk(s,p.id),false,p.id+' is capped');}
 assert.deepEqual(W.perkOffer(s).map(p=>p.id),['patch']);
 s.cars[0].hp=1;assert.ok(W.takePerk(s,'patch'));assert.equal(s.cars[0].hp,s.cars[0].maxHp);
 assert.equal(W.takePerk(s,'nope'),false);assert.equal(W.takePerk(W.create(0,'mall','classic','full'),'reload'),false);
});

test('a run without upgrades plays exactly as before',()=>{
 const a=W.create(0,'mall','onslaught','full'),b=W.create(0,'mall','onslaught','full');b.perks={};
 step(a,900,{gas:1,fire:true});step(b,900,{gas:1,fire:true});delete b.perks;
 assert.equal(JSON.stringify(a),JSON.stringify(b));
});

test('armor, reload, energy and Shield upgrades do what they say',()=>{
 let s=own(duel(),'plating');assert.equal(s.cars[0].maxHp,W.create(0).cars[0].maxHp+25);assert.equal(s.cars[0].hp,s.cars[0].maxHp);
 const wait=ids=>{const q=own(duel(),...ids);q.cars[0].cool=0;step(q,1,{fire:true});return q.cars[0].reload;};
 assert.ok(Math.abs(wait(['reload','reload'])/wait([])-.7225)<1e-9);
 const shield=ids=>{const q=own(duel(),...ids);q.cars[0].boost=100;q.cars[0].energyCool=0;step(q,1,{shield:true});return q;};
 const plain=shield([]),better=shield(['battery','shell','frost']);
 assert.ok(Math.abs(better.cars[0].boost-plain.cars[0].boost-10)<.01);
 assert.ok(Math.abs(better.cars[0].shield-plain.cars[0].shield-1.5)<1e-9);
 assert.ok(!(plain.cars[1].frozen>0)&&better.cars[1].frozen>2);
 assert.ok(!(better.cars[3].frozen>0),'Frost Ring stays close to the car');
 const refill=ids=>{const q=own(duel(),...ids);q.cars[0].boost=10;step(q,30);return q.cars[0].boost-10;};
 assert.ok(Math.abs(refill(['tank'])/refill([])-1.4)<.01);
});

test('ram and wreck upgrades pay out to the player only',()=>{
 const ram=(ids,hp=500)=>{
  const s=own(duel(),...ids),[p,r]=s.cars;Object.assign(p,{x:-1500,vx:420,hp:50,breaker:false});Object.assign(r,{x:-1430,vx:0,hp,maxHp:500});
  Object.assign(s.cars[2],{x:-1430,y:560,hp:400,maxHp:500});Object.assign(s.cars[3],{x:900,y:900});
  step(s,12,{gas:1});return s;
 };
 const base=500-ram([]).cars[1].hp;assert.ok(base>0,'the test ram connects');
 assert.ok(500-ram(['bumper']).cars[1].hp>base*1.2);
 assert.ok(!(ram([]).cars[1].burning>0)&&ram(['hotrod']).cars[1].burning>0);
 const plain=ram([],1),rich=ram(['scrap','encore','overkill'],1);
 assert.equal(plain.cars[1].hp,0);assert.equal(rich.cars[1].hp,0);
 assert.ok(rich.cars[0].hp-plain.cars[0].hp>=11);
 assert.ok(!plain.cars[0].breaker&&rich.cars[0].breaker);
 assert.ok(rich.cars[2].hp<plain.cars[2].hp,'Overkill reaches the next car');
});

test('Second Wind saves the player once and never a rival',()=>{
 const s=own(duel(),'revive'),p=s.cars[0];
 W.damage(s,s.cars[1],9999);assert.equal(s.cars[1].hp,0);
 W.damage(s,p,9999);assert.equal(p.hp,35);assert.equal(W.outcome(s),null);
 p.shield=0;W.damage(s,p,9999);assert.equal(p.hp,0);
});

test('Supply Line hands over a pack when the next wave arrives',()=>{
 const count=s=>W.rack.slice(1).reduce((n,k)=>n+(s.cars[0][W.supplies[k].field]||0),0);
 for(const size of ['full','compact']){
  const s=own(duel(size),'crate'),before=count(s);
  for(const c of s.cars.slice(1))c.hp=0;
  for(let i=0;i<300&&s.wave<2;i++)step(s);
  assert.equal(s.wave,2);assert.ok(count(s)>before,size);
 }
});

const clearWave=q=>{q.run('for(const c of state.cars)if(c.id)W.damage(state,c,9999)');for(let i=0;i<200&&q.run('mode')!=='perk';i++)q.go();};
test('a cleared wave pauses for an upgrade and the choice never fires or swaps a weapon',()=>{
 for(const k of ['1',' ','Enter']){
  const q=setup();q.go();q.id('onslaught').onclick();q.go(5);clearWave(q);
  assert.equal(q.run('mode'),'perk');assert.equal(q.id('perks').hidden,false);
  q.key(k);assert.equal(q.run('mode'),'perk','a key held from the fight does not choose');
  const t=q.run('state.time');q.go(40);assert.equal(q.run('state.time'),t);
  q.run('state.cars[0].seeker=3;state.cars[0].hold=undefined');const gun=q.run('W.equipped(state.cars[0])'),shots=q.run('state.shots.length');
  q.key(k);q.go(4);
  assert.equal(q.run('mode'),'playing');assert.equal(q.run('Object.keys(state.perks||{}).length'),1);
  assert.equal(q.run('W.equipped(state.cars[0])'),gun,k);assert.equal(q.run('state.shots.length'),shots,k);
  q.go(200);assert.equal(q.run('state.wave'),2);
 }
});

test('a controller chooses an upgrade without firing until A is released',()=>{
 const pad={axes:[0,0,0,0],buttons:Array.from({length:16},()=>({pressed:false,value:0}))},q=setup({pad});
 q.go();q.id('onslaught').onclick();q.go(5);clearWave(q);q.go(40);
 pad.buttons[15].pressed=true;q.go();pad.buttons[15].pressed=false;q.go();assert.equal(q.run('perkAt'),1);
 const shots=q.run('state.shots.length');q.run('state.cars[0].cool=0');
 pad.buttons[0].pressed=true;q.go(5);assert.equal(q.run('mode'),'playing');assert.equal(q.run('state.shots.length'),shots);
 pad.buttons[0].pressed=false;q.go(2);pad.buttons[0].pressed=true;q.go(3);assert.ok(q.run('state.shots.length')>shots);
});

test('looks unlock from the saved record, and a locked or damaged choice is ignored',()=>{
 const career=JSON.stringify({bestScore:0,totalWrecks:30,bestWave:3,clearedCars:[],arenaRanks:{}});
 const fresh=setup({saved:{'lcr-look-v32':JSON.stringify({paint:'gold',glow:'sun',plate:'LEGEND'})}});
 assert.deepEqual(JSON.parse(fresh.run('JSON.stringify(look)')),{paint:'factory',glow:'none',plate:'factory',flame:'factory',horn:'factory',ram:'none',wing:'none',wheels:'none',lamps:'none',pipes:'none'});
 for(const bad of ['{','null','7','{"paint":"constructor","glow":[],"plate":{}}'])assert.equal(setup({saved:{'lcr-look-v32':bad}}).run('look.paint'),'factory');
 const q=setup({saved:{'lcr-career-v29':career}});q.go();
 q.run("chooseLook('paint',LOOKS.paint.find(p=>p.id==='gold'))");assert.equal(q.run('look.paint'),'factory');
 q.run("chooseLook('paint',LOOKS.paint.find(p=>p.id==='bone'));chooseLook('glow',LOOKS.glow.find(p=>p.id==='aqua'))");
 assert.equal(JSON.parse(q.storage.get('lcr-look-v32')).paint,'bone');
 q.id('start').onclick();q.go(3);
 assert.equal(q.run('state.cars[0].paint'),q.run("LOOKS.paint.find(p=>p.id==='bone').color"));
 assert.ok(q.run('state.cars.slice(1).every(c=>!c.paint&&!c.glow&&!c.plate)'));
});

test('looks never change a fight, and every plate has artwork',()=>{
 const a=W.create(0,'mall','classic','full'),b=W.create(0,'mall','classic','full');
 Object.assign(b.cars[0],{paint:'#ffffff',glow:'#ff0000',plate:'NIGHT'});
 step(a,900,{gas:1,fire:true});step(b,900,{gas:1,fire:true});
 for(const k of ['paint','glow','plate'])delete b.cars[0][k];
 assert.equal(JSON.stringify(a),JSON.stringify(b));
 const plates=JSON.parse(setup().run("JSON.stringify(LOOKS.plate.map(p=>p.id).filter(p=>p!=='factory'))"));
 for(const p of plates)assert.ok(source('roadgl.js').includes("'"+p+"'"),p);
});

test('results name what the match unlocked',()=>{
 const q=setup();q.go();q.id('start').onclick();q.go(3);
 q.run("career.totalWrecks=5;match.kos=0;const had0=[];");
 assert.match(q.run('unlockNote([])'),/★ Unlocked: Bone paint/);assert.equal(q.run('unlockNote(earnedList())'),'');
});

test('the lesson can be finished with the real controls and hands back the chosen arena',()=>{
 const q=setup();q.go();q.id('ironArena').onclick();q.id('sizeButton').onclick();q.go();
 const before=q.run('[full,arena].join()');
 assert.match(q.id('lesson').textContent,/New\?/);
 q.id('lesson').onclick();q.go(2);
 assert.equal(q.run('[state.explore,state.full,arena].join()'),'true,true,0');assert.equal(q.id('coach').hidden,false);
 const held=new Set(),set=(k,on)=>{if(on===held.has(k))return;on?held.add(k):held.delete(k);q.key(k,on?'keydown':'keyup');};
 const seen=new Set();
 for(let i=0;i<60*90&&q.run('mode')==='playing';i++){
  const at=q.run('lesson.step');seen.add(at);
  const off=q.run("(()=>{const p=state.cars[0],c=lesson.crate;if(!c)return 0;const a=Math.atan2(c.y+18-p.y,c.x+18-p.x)-p.a;return Math.atan2(Math.sin(a),Math.cos(a));})()");
  set('w',at!==2||Math.abs(off)<.9);set('a',at===0&&i%200<90||at===3||at===2&&off<-.08);set('d',at===2&&off>.08);
  set('shift',at===1||at===3);set('x',at===3);set(' ',at===2&&Math.abs(off)<.14||at===4&&i%20<5);set('r',at===5&&i%20<5);
  q.go();
 }
 assert.equal(q.run('mode'),'ended');assert.equal(seen.size,6);
 assert.equal(q.id('endTitle').textContent,'Ready to Race');assert.match(q.id('endNote').textContent,/ROOKIE plate/);
 assert.equal(JSON.parse(q.storage.get('lcr-career-v29')).lesson,true);
 q.id('back').onclick();q.go();
 assert.equal(q.run('[full,arena].join()'),before);assert.equal(q.run('!!lesson'),false);assert.doesNotMatch(q.id('lesson').textContent,/New\?/);
});

test('the lesson crate stands in the open, and every step can be skipped',()=>{
 const q=setup();q.go();q.id('lesson').onclick();q.go(2);
 for(let i=0;i<6;i++){
  if(i===2)assert.ok(q.run("(()=>{const p=state.cars[0],c=lesson.crate;return !!c&&state.pickups.every(k=>Math.hypot(k.x-c.x-18,k.y-c.y-18)>60);})()"));
  assert.equal(q.run('lesson.step'),i);q.id('coachSkip').onclick();q.go(4);
 }
 assert.equal(q.run('mode'),'ended');
 // Leaving halfway is fine too, and does not count as finished.
 const r=setup();r.go();r.id('lesson').onclick();r.go(9);r.run('pause()');r.id('back').onclick();r.go();
 assert.equal(r.run('mode'),'garage');assert.equal(r.run('career.lesson'),false);assert.equal(r.run('!!lesson'),false);
});
