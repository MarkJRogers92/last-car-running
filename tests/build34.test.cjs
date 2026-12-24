'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const dist=process.env.LCR_DIST||path.resolve(__dirname,'../dist');
const W=require(path.join(dist,'world.js')),A=require(path.join(dist,'arenas.js'));
const source=f=>fs.readFileSync(path.join(dist,f),'utf8');
const KINDS=['warden','surveyor','kiln'];

// Open ground with one boss beside the player and nobody else in the fight.
function duel(kind,gap=150){
 const s=W.create(0,'mall','onslaught','full');s.nextDrop=1e9;s.hazards=[];s.props=[];s.pickups=[];s.pads=[];
 s.cars.forEach((c,i)=>{Object.assign(c,{x:-1500+i*gap,y:465,a:0,vx:0,vy:0,cool:99,alt:99});if(i>1)c.hp=0;});
 if(kind){const b=s.cars[1],q=W.BOSSES[kind];s.boss=true;s.bossLine=[kind];Object.assign(b,{boss:true,bossKind:kind,bossNext:0,spec:W.GARAGE[q.type],type:q.type,hp:300,maxHp:300});}
 s.cars[0].hp=s.cars[0].maxHp=1000;return s;
}
const own=(s,...ids)=>{s.perks={};for(const id of ids)assert.ok(W.takePerk(s,id),id);return s;};
// Step while holding both cars where they are, collecting events and hits.
function hold(s,n,cmd={},pin=true){
 const seen=[],hits=[],at=s.cars.map(c=>[c.x,c.y]);
 for(let i=0;i<n;i++){
  W.step(s,cmd,1/60,q=>hits.push(q));seen.push(...s.events.splice(0));
  if(pin)s.cars.forEach((c,j)=>{Object.assign(c,{x:at[j][0],y:at[j][1],vx:0,vy:0,cool:99});});
 }
 return {seen,hits,types:seen.map(e=>e.type)};
}
function nextWave(s){
 for(const c of s.cars)if(c.id)c.hp=0;
 const wave=s.wave;for(let i=0;i<900&&s.wave===wave;i++)W.step(s,{},1/60);
 assert.equal(s.wave,wave+1);
}

test('bosses take turns every third wave, in their own cars, and the driver gets theirs back',()=>{
 const s=W.create(0,'mall','onslaught','full');s.bossLine=[...KINDS];
 const home=s.cars[1].type,names=[];
 for(let i=0;i<11;i++){
  s.cars[0].hp=s.cars[0].maxHp;nextWave(s);const c=s.cars[1];
  if(s.wave%3){assert.equal(c.type,home,'wave '+s.wave);assert.equal(c.spec,W.GARAGE[home]);assert.equal(c.bossKind,undefined);continue;}
  names.push(c.bossKind);assert.equal(c.type,W.BOSSES[c.bossKind].type);assert.equal(c.rivalName,W.BOSSES[c.bossKind].name+' · W'+s.wave);
  assert.ok(c.hp>c.spec.hp*1.3,'a boss carries extra armor');
 }
 assert.deepEqual(names,['warden','surveyor','kiln','warden']);
});

test('without a boss line every boss is still The Warden in the regular car',()=>{
 const s=W.create(0,'mall','onslaught','full'),home=s.cars[1].type;
 for(let i=0;i<5;i++){s.cars[0].hp=s.cars[0].maxHp;nextWave(s);}
 assert.equal(s.cars[1].rivalName,'The Warden · W6');assert.equal(s.cars[1].type,home);assert.equal(s.cars[1].bossKind,undefined);
});

for(const [kind,cue,hit] of [['warden','bossStoke','special'],['surveyor','bossMark','survey'],['kiln','bossStoke','furnace']]){
 test(kind+' warns first, then hits a player who stays put and misses one who leaves',()=>{
  const s=duel(kind),warn=Math.round(W.BOSSES[kind].warn*60);
  const early=hold(s,warn-4);
  assert.ok(early.types.includes(cue));
  assert.ok(!early.hits.some(q=>q.target===0&&q.kind===hit),'nothing lands during the warning');
  const late=hold(s,20);
  assert.ok(late.hits.some(q=>q.target===0&&q.kind===hit),'standing still is punished: '+late.hits.map(q=>q.kind));
  const t=duel(kind);hold(t,10);Object.assign(t.cars[0],{y:465+700});
  assert.ok(!hold(t,warn+20).hits.some(q=>q.target===0&&q.kind===hit),'leaving the marked ground is safe');
 });
 test('Freeze or EMP during the '+kind+' warning cancels the attack',()=>{
  for(const how of ['frozen','empStall']){
   const s=duel(kind);hold(s,10);assert.ok(s.cars[1].bossAct);
   s.cars[1][how]=1;const r=hold(s,4);
   assert.ok(r.types.includes('bossBroken'));assert.ok(!s.cars[1].bossAct);assert.ok(s.cars[1].bossNext>s.time+1.5);
  }
 });
}

test('at half armor a boss gets one rage, and the attacks grow',()=>{
 const s=duel('surveyor');s.cars[1].hp=140;const r=hold(s,30);
 assert.equal(r.types.filter(t=>t==='bossRage').length,1);assert.equal(s.strikes.length,4);
 const k=duel('kiln');k.cars[1].hp=140;hold(k,Math.round(W.BOSSES.kiln.warn*60)+4);
 assert.equal(k.strikes.filter(q=>q.kind==='slagshot').length,4);assert.ok(k.fires.every(f=>f.owner===1&&f.safe));
 k.cars[1].hp=0;hold(k,2);assert.equal(k.strikes.length,0,'marks fade with their boss');
});

test('rare upgrades come only from a beaten boss, one of each',()=>{
 const s=W.create(0,'mall','onslaught','full');s.bossLine=[...KINDS];
 assert.ok(W.perkOffer(s).every(p=>!p.rare));
 s.boss=true;const offer=W.perkOffer(s);
 assert.equal(offer.length,3);assert.ok(offer.every(p=>p.rare));
 delete s.bossLine;assert.ok(W.perkOffer(s).every(p=>!p.rare));s.bossLine=KINDS;
 for(const p of W.RARES){assert.ok(W.takePerk(s,p.id));assert.equal(W.takePerk(s,p.id),false,p.id+' is capped');}
 const rest=W.perkOffer(s);assert.equal(rest.length,3);assert.ok(rest.every(p=>!p.rare),'the usual list fills in once the rares are gone');
 const compact=W.create(0,'mall','onslaught','compact');compact.bossLine=KINDS;compact.boss=true;
 assert.ok(W.perkOffer(compact).every(p=>!p.energy));
});

test('Nova Shield explodes when the Shield runs out, and only then',()=>{
 for(const has of [true,false]){
  const s=duel(null,90);if(has)own(s,'nova');s.cars[0].shield=.1;s.cars[1].hp=90;
  const before=hold(s,4);assert.ok(!before.types.includes('nova'));
  const r=hold(s,6);assert.equal(r.types.includes('nova'),has);
  assert.equal(r.hits.some(q=>q.target===1&&q.kind==='nova'&&q.by===0),has);
  assert.ok(!r.hits.some(q=>q.target===0),'it never hurts the player');
 }
});

test('Twin Guns, Demolition Breaker and Comet Trail change the weapons',()=>{
 const s=own(duel(null,2000),'twin');s.cars[0].cool=0;W.step(s,{fire:true},1/60);
 const pair=s.shots.filter(b=>b.owner===0);assert.equal(pair.length,2);
 assert.ok(Math.abs(pair[0].y-pair[1].y)>12&&Math.abs(pair[0].vy-pair[1].vy)<1e-9);
 const d=own(duel(null,300),'demolition');Object.assign(d.cars[0],{cool:0,breaker:true});d.cars[1].hp=200;
 const seen=[];W.step(d,{fire:true},1/60,q=>seen.push(q));for(let i=0;i<60;i++)W.step(d,{},1/60,q=>seen.push(q));
 assert.ok(seen.some(q=>q.kind==='demolition'&&q.target===1));
 const c=own(duel(null,2000),'comet');for(let i=0;i<60;i++)W.step(c,{gas:1,boost:true},1/60);
 assert.ok(c.fires.length>=3&&c.fires.every(f=>f.owner===0&&f.safe));
 const f=c.fires.at(-1);Object.assign(c.cars[0],{x:f.x,y:f.y,vx:0,vy:0});W.step(c,{},1/60);assert.ok(!(c.cars[0].burning>0),'your own trail is safe');
});

test('Leech Bumper, Live Wire, Warpath and Wingman pay out in a fight',()=>{
 const ram=(ids,mine)=>{
  const s=duel(null,70);if(ids.length)own(s,...ids);const [p,r]=s.cars;p.hp=500;r.hp=r.maxHp;
  if(mine)Object.assign(p,{vx:340});else Object.assign(r,{vx:-340,a:Math.PI});
  const hits=[],seen=[];for(let i=0;i<14;i++){W.step(s,{},1/60,q=>hits.push(q));seen.push(...s.events.splice(0));}
  return {s,p,r,hits,types:seen.map(e=>e.type)};
 };
 const plain=ram([],true),leech=ram(['leech'],true);
 assert.ok(plain.hits.some(q=>q.kind==='ram'&&q.target===1));assert.ok(leech.p.hp>plain.p.hp+2);
 const wire=ram(['livewire'],false);
 assert.ok(wire.types.includes('livewire'));assert.ok(wire.r.empStall>0);assert.ok(wire.hits.some(q=>q.kind==='livewire'&&q.target===1));
 assert.ok(!ram(['livewire'],true).types.includes('livewire'),'your own ram does not trigger it');
 const w=own(duel(null,300),'warpath');Object.assign(w.cars[0],{cool:0,breaker:true});w.cars[1].hp=2;W.step(w,{fire:true},1/60);for(let i=0;i<40;i++)W.step(w,{},1/60);
 assert.equal(w.cars[1].hp,0);assert.ok(w.cars[0].overdrive>2.5);
 const d=own(duel(null,300),'wingman');d.cars[1].hp=200;const r=hold(d,150);
 assert.ok(r.types.includes('wingman'));assert.ok(d.cars[1].hp<200,'the drone lands shots');
});

test('the boss and drone meshes are valid and stay a sensible size',()=>{
 const ctx=vm.createContext({});vm.runInContext(source('landmark-meshes.js'),ctx);
 for(const key of ['bossWarden','bossSurveyor','bossKiln','wingman']){
  const m=ctx.LCRMeshes[key];assert.ok(m,key);assert.ok(m.p.every(c=>/^\+?[0-9a-f]{6}$/.test(c)));
  let faces=0;for(let j=0;j<m.f.length;faces++){const n=m.f[j];assert.ok(n>=3&&m.f[j+1]<m.p.length);for(let i=0;i<n;i++)assert.ok(m.f[j+2+i]*3<m.v.length);j+=n+2;}
  assert.ok(faces<=2700,key+' has '+faces+' faces');
 }
});

test('drawing bosses, warnings and the drone never changes the fight or emits a bad number',()=>{
 const g=new Proxy({},{get:(_o,k)=>k==='measureText'?t=>({width:t.length*7}):/Gradient$/.test(String(k))?()=>({addColorStop(){}}):(...a)=>{for(const n of a)if(typeof n==='number')assert.ok(Number.isFinite(n),String(k));},set:()=>true});
 const win={LCRArenas:A,Wreck:W};
 for(const f of ['landmarks.js','landmark-meshes.js','streets.js','scene3d.js'])vm.runInNewContext(source(f),{window:win,globalThis:win,Math,Number,Array,Float32Array,Int32Array,Uint8Array,Map,Set,WeakMap,Object,console});
 win.LCRStreets.prepare(duel(null));
 for(const kind of KINDS)for(const hp of [300,140,0]){
  const s=duel(kind);s.cars[1].hp=hp;own(s,'wingman');hold(s,40);
  const flashes=[{type:'shock',x:s.cars[1].x,y:s.cars[1].y,z:14,life:.6,color:'#ff7a1f',r:200,time:s.time-.2}],before=JSON.stringify(s);
  const opts={w:900,h:500,dt:1/60,mode:'playing',flashes};
  win.LCR3D.draw(g,s,opts);
  win.LCR3D.draw(g,s,{...opts,mode:'replay',lens:{a:.4,x:-1600,y:420,z:30,back:150,tx:-1450,ty:465,deck:-1,pitch:.1,zoom:1.2}});
  assert.equal(JSON.stringify(s),before,kind);
 }
});

test('boss waves bring their own music and the arena track returns',()=>{
 const urls=[];class FakeAudio{constructor(u){urls.push(u);}play(){return Promise.resolve();}pause(){}}
 const ctx={Audio:FakeAudio,window:{}};vm.runInNewContext(source('sound.js'),ctx);
 const audio=ctx.LCRAudio.create(null);audio.setArena('suburbs');audio.toggleMusic();
 audio.setBoss(true);audio.setBoss(true);audio.setBoss(false);
 assert.deepEqual(urls.map(u=>/audio\/([\w-]+)\.mp3/.exec(u)[1]),['bgm-suburbs','bgm-boss','bgm-suburbs']);
 for(const f of ['bgm-boss','sfx-mark','sfx-stoke','sfx-furnace','sfx-rare','sfx-rewind',...KINDS.flatMap(k=>['vo-'+k,'vo-'+k+'2'])])assert.ok(fs.statSync(path.join(dist,'audio',f+'.mp3')).size>1000,f);
});

// The shipped page scripts on a full map, with a hand-cranked frame callback
// and a stand-in renderer that records what it was asked to draw.
function page({pad=null,reduce=false,render=true}={}){
 const els=new Map(),listeners={},shots=[];let next=null,now=0;
 const g=new Proxy({},{get:(o,k)=>k in o?o[k]:/Gradient$/.test(String(k))?()=>({addColorStop(){}}):k==='measureText'?t=>({width:t.length*7}):()=>{},set:(o,k,v)=>(o[k]=v,true)});
 const el=()=>({hidden:false,disabled:false,textContent:'',value:0,dataset:{},children:[],attrs:{},style:{setProperty(){}},
  classList:{add(){},remove(){},contains:()=>false},setAttribute(k,v){this.attrs[k]=String(v);},getAttribute(k){return this.attrs[k]??null;},
  append(...q){this.children.push(...q);},after(){},focus(){},click(){this.onclick?.();},querySelectorAll:()=>[],addEventListener(){},
  getBoundingClientRect:()=>({left:0,top:0,width:900,height:600,right:900,bottom:600}),getContext:()=>g});
 const id=k=>{if(!els.has(k))els.set(k,el());return els.get(k);};id('menu').firstElementChild=el();
 const win={document:{getElementById:id,createElement:el,addEventListener(){}},navigator:{getGamepads:()=>pad?[pad]:[]},console,
  requestAnimationFrame:f=>{next=f;return 1;},addEventListener:(k,f)=>(listeners[k]??=[]).push(f),dispatchEvent(){},devicePixelRatio:1,
  ResizeObserver:class{observe(){}},localStorage:{getItem:()=>null,setItem(){}},matchMedia:q=>({matches:reduce&&/reduced-motion/.test(q)}),LCRArenas:A,Wreck:W};
 if(render)win.LCR3D={draw(_g,s,o){shots.push({mode:o.mode,lens:o.lens,time:s.time,cars:s.cars.map(c=>({x:c.x,y:c.y,hp:c.hp}))});return {heading:0};}};
 win.window=win;win.globalThis=win;const ctx=vm.createContext(win);id('sizeButton').setAttribute('aria-pressed','true');
 vm.runInContext(source('atlas.js'),ctx);vm.runInContext(source('game.js'),ctx);
 const run=s=>vm.runInContext(s,ctx);
 const key=k=>{let stop=false;const e={key:k,preventDefault(){},stopImmediatePropagation(){stop=true;}};for(const f of listeners.keydown||[]){if(stop)break;f(e);}};
 const go=(n=1)=>{for(let i=0;i<n;i++){const f=next;next=null;assert.ok(f,'the game loop stopped');f(now+=1000/60);}};
 return {id,run,key,go,shots};
}
// Win a full-map match with a real ram, then roll to the end of slow motion.
function win(p){
 p.go(2);p.id('start').onclick();p.go(70);
 p.run("for(const c of state.cars)if(c.id>1)c.hp=0;state.props.length=0;state.hazards=[];Object.assign(state.cars[0],{x:-1500,y:465,a:0,vx:360,vy:0,hp:80});Object.assign(state.cars[1],{x:-1430,y:465,vx:0,vy:0,hp:3,cool:99,alt:99})");
 let n=0;while(p.run('mode')==='playing'&&n++<400)p.go();
 return n;
}

test('a full-map match ends on a replay of the winning hit, then the results',()=>{
 const p=page();win(p);
 assert.equal(p.run('mode'),'replay');assert.equal(p.id('replay').hidden,false);assert.equal(p.id('heads').hidden,true);
 assert.match(p.id('replayWho').textContent,/^YOU ✕ .+ · RAM$/);
 const before=p.run('JSON.stringify(state)');p.shots.length=0;
 let n=0;while(p.run('mode')==='replay'&&n++<600)p.go();
 assert.ok(n>120&&n<330,'about two to five seconds: '+n+' frames');
 assert.equal(p.run('JSON.stringify(state)'),before,'the replay never touches the match');
 const film=p.shots.filter(q=>q.mode==='replay');
 assert.ok(film.length>100);assert.ok(film.every(q=>Object.values(q.lens).every(Number.isFinite)));
 assert.ok(film[0].cars[1].hp>0&&film.at(-1).cars[1].hp===0,'it starts before the hit and ends after it');
 assert.ok(film.every((q,i)=>!i||q.time>=film[i-1].time));
 assert.equal(p.run('mode'),'ended');assert.equal(p.id('endTitle').textContent,'Last Car Running');assert.equal(p.id('replay').hidden,true);
 p.id('again').onclick();p.go(2);assert.equal(p.run('mode'),'playing');assert.equal(p.run('tape.length')<3,true);
});

test('a key, a tap or the controller skips the replay, but not in the first moment',()=>{
 const pad={buttons:Array.from({length:16},()=>({pressed:false,value:0})),axes:[0,0,0,0]};
 for(const skip of [p=>p.key(' '),p=>p.id('replay').onclick(),p=>{pad.buttons[0].pressed=true;p.go();pad.buttons[0].pressed=false;}]){
  const p=page({pad});win(p);assert.equal(p.run('mode'),'replay');
  skip(p);assert.equal(p.run('mode'),'replay','a fire key still being tapped does not skip');
  p.go(60);skip(p);assert.equal(p.run('mode'),'ended');
  p.go(3);assert.equal(p.run('mode'),'ended','the same press does not start another match');
 }
});

test('reduced motion and the flat fallback go straight to the results',()=>{
 for(const o of [{reduce:true},{render:false}]){const p=page(o);win(p);assert.equal(p.run('mode'),'ended');}
});

test('Onslaught announces the boss, warns about the attack and offers a rare upgrade',()=>{
 const p=page();p.go(2);p.run('start(false,true)');
 assert.deepEqual([...p.run('state.bossLine')].sort(),[...KINDS,'tide'].sort());
 p.run("state.bossLine=['surveyor'];state.wave=2;for(const c of state.cars)if(c.id)c.hp=0");
 let n=0;while(!p.run('state.boss')&&n++<900){p.go();if(p.run('mode')==='perk'){assert.equal(p.id('perkTitle').textContent,'Choose an upgrade');p.go(40);p.key('1');}}
 p.go(2);assert.match(p.id('toast').textContent,/^THE SURVEYOR/);assert.match(p.id('bossName').textContent,/^THE SURVEYOR/);
 p.run("for(const c of state.cars)if(c.id>1)c.hp=0;state.props.length=0;state.hazards=[];Object.assign(state.cars[0],{x:-1500,y:465,vx:0,vy:0,hp:900,maxHp:900});Object.assign(state.cars[1],{x:-1300,y:465,vx:0,vy:0,bossNext:0,cool:99,alt:99})");
 p.go(5);assert.match(p.id('tell').textContent,/^MARKED/);assert.equal(p.id('tell').hidden,false);
 p.run('state.cars[1].hp=0');n=0;while(p.run('mode')!=='perk'&&n++<300)p.go();
 assert.equal(p.id('perkTitle').textContent,'Choose a rare upgrade');assert.equal(p.id('perks').getAttribute('data-rare'),'true');
 for(const j of [0,1,2]){assert.equal(p.id('perk'+j).getAttribute('data-rare'),'true');assert.match(p.id('perkCount'+j).textContent,/RARE/);}
 p.go(40);const id=p.run('offer[0].id');p.key('1');assert.equal(p.run('state.perks')[id],1);
});
