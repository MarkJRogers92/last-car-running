'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const dist=process.env.LCR_DIST||path.resolve(__dirname,'../dist');
const W=require(path.join(dist,'world.js')),A=require(path.join(dist,'arenas.js'));
const source=f=>fs.readFileSync(path.join(dist,f),'utf8');
const step=(s,n=1,cmd={})=>{for(let i=0;i<n;i++)W.step(s,cmd,1/60);};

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
 return {id,run,storage,go(n=1){for(let i=0;i<n;i++){const f=next;next=null;assert.ok(f,'the game loop stopped');f(now+=1000/60);}}};
}

test('a Freeze bolt in the tactical view draws and leaves the game running',()=>{
 const q=setup();q.go();q.id('camera').onclick();q.id('start').onclick();
 q.run("state.cars[1].hp=9999;tapFreeze=true");q.go(3);
 assert.ok(q.run("state.shots.some(b=>b.kind==='freeze')"));
 const t=q.run('state.time');q.go(10);assert.ok(q.run('state.time')>t);
});

test('the tactical view draws every arena and every kind of shot',()=>{
 const kinds=[...W.rack.slice(1),'freeze',undefined];
 for(const {id} of W.ARENAS){
  const q=setup();q.go();q.id('camera').onclick();
  q.id({mall:'mallArena',fossil:'fossilArena',drivein:'driveArena',ironworks:'ironArena',suburbs:'suburbsArena',pier:'pierArena',airport:'airportArena'}[id]).onclick();
  q.go(2);q.id('start').onclick();q.run('skipIntro()');
  for(const kind of kinds){q.run('state.shots.push('+JSON.stringify({x:0,y:0,vx:1,vy:1,life:.02,owner:0,bounces:0,kind})+')');q.run('draw(.016)');}
  q.go(5);assert.ok(q.run('state.time')>0,id);
 }
});

test('a frame that throws does not stop the loop',()=>{
 const q=setup();q.id('start').onclick();
 q.run('var realStep=W.step,boom=1;W.step=(...a)=>{if(boom){boom=0;throw new Error("one bad frame");}return realStep(...a);}');
 try{assert.throws(()=>q.go(4),/one bad frame/);q.go(4);assert.ok(q.run('state.time')>0);}
 finally{q.run('W.step=realStep');}
});

test('Onslaught has no overtime drain, while a normal match keeps it',()=>{
 for(const [match,drains] of [['onslaught',false],['classic',true]]){
  const s=W.create(0,'mall',match,'full');s.time=305;s.nextDrop=1e9;s.hazards=[];s.props=[];s.pickups=[];
  s.cars.forEach((c,i)=>{Object.assign(c,{x:-3000+i*1800,y:0,cool:9,alt:9});});
  step(s,20);assert.equal(s.cars[0].hp<s.cars[0].maxHp,drains,match);
 }
});

test('every wave arrives clear of the player, without state or a title left over from the last fight',()=>{
 for(const {id} of W.ARENAS)for(const size of ['full','compact']){
  const s=W.create(0,id,'onslaught',size),p=s.cars[0],name=s.cars[1].rivalName;
  for(let wave=2;wave<=7;wave++){
   for(const c of s.cars.slice(1))Object.assign(c,{hp:0,stuck:3,exit:{x:0,y:0,until:1e9},pursuit:{id:0,until:1e9},burnBy:0,flight:.5,mortar:3});
   const spot=s.starts?.length?s.starts[wave%s.starts.length][1]:[770,465];p.x=spot[0];p.y=spot[1];
   for(let i=0;i<400&&s.wave<wave;i++)step(s);
   assert.equal(s.wave,wave);
   const boss=wave%3===0;
   assert.equal(s.cars[1].rivalName,boss?'The Warden · W'+wave:name,id+' wave '+wave);
   const rivals=s.cars.slice(1);
   for(const c of rivals){
    assert.ok(Math.hypot(c.x-p.x,c.y-p.y)>(size==='full'?500:240),id+' '+size+' arrival too close');
    assert.equal(c.exit,undefined);assert.equal(c.burnBy,undefined);assert.equal(c.flight,0);assert.equal(c.stuck,0);
    if(size==='full')assert.equal(c.mortar,0);
    for(const o of rivals)if(o!==c)assert.ok(Math.hypot(c.x-o.x,c.y-o.y)>=38,'arrivals overlap');
   }
   Object.assign(p,{hp:p.maxHp,vx:0,vy:0,flight:0});
  }
 }
});

test('the rival setting caps how many cars hunt the player and Hard keeps every hunter',()=>{
 for(const [skill,cap] of [['easy',1],['normal',2],['hard',null]]){
  const s=W.create(0,'fossil','classic','full');s.skill=skill;s.time=60;step(s);
  assert.equal(s.hunters?.length??null,cap,skill);
 }
 const s=W.create(0,'fossil','onslaught','full');s.skill='easy';s.wave=7;step(s);
 assert.equal(s.hunters,null,'late waves send everyone');
});

test('hits from rivals follow the setting; the player’s own hits do not change',()=>{
 const hit=(skill,owner)=>{
  const s=W.create(0,'mall','classic','full');if(skill)s.skill=skill;s.props=[];s.pickups=[];s.hazards=[];s.nextDrop=1e9;
  s.cars.forEach((c,i)=>Object.assign(c,{x:i*900,y:0,vx:0,vy:0,cool:9,alt:9,energyCool:9}));
  const t=s.cars[owner?0:1];s.shots.push({x:t.x-10,y:0,vx:680,vy:0,life:1,owner,power:false,bounces:0});
  const hp=t.hp;step(s);return hp-t.hp;
 };
 const base=hit(null,1);assert.ok(base>0);
 assert.equal(hit('hard',1),base);assert.ok(Math.abs(hit('normal',1)-base*.8)<1e-9);assert.ok(Math.abs(hit('easy',1)-base*.6)<1e-9);
 for(const k of ['easy','normal','hard'])assert.equal(hit(k,0),hit(null,0));
});

test('a rival holds a planted bomb until somebody drives near it',()=>{
 const s=W.create(0,'mall','classic','full');s.props=[];s.pickups=[];s.hazards=[];s.nextDrop=1e9;s.cars.length=2;
 const [p,r]=s.cars;Object.assign(p,{x:900,y:0,vx:0,vy:0});
 Object.assign(r,{x:450,y:0,a:0,vx:0,vy:0,remote:0,armedRemote:1,equipped:'remote',alt:9,energyCool:9});
 s.remotes=[{x:480,y:0,vx:0,vy:0,z:0,deck:-1,owner:1,life:20}];
 step(s);assert.equal(s.remotes.length,1,'nobody is near');
 p.x=540;step(s);assert.equal(s.remotes.length,0,'player is in the blast');assert.ok(p.hp<p.maxHp);
});

test('set pieces credit whoever broke them',()=>{
 const s=W.create(0,'mall','classic','full'),q=s.props.find(p=>p.feature==='setpiece');q.hp=1;
 s.shots.push({x:q.x+20,y:q.y+20,vx:1,vy:0,life:1,owner:2,power:false,bounces:0});step(s);
 assert.equal(s.events.find(e=>e.type==='setpiece').by,2);
});

test('the deciding wreck plays out in slow motion on full maps, then the result it earned appears',()=>{
 for(const reduce of [false,true]){
  const q=setup({reduce});q.go();q.id('start').onclick();q.go(2);
  q.run('state.cars.slice(1).forEach(c=>c.hp=0)');q.go(2);
  assert.equal(q.run('mode'),'playing');const t=q.run('state.time');q.go(30);
  const passed=q.run('state.time')-t;assert.ok(reduce?passed>.4:passed>.1&&passed<.2,'elapsed '+passed);
  q.run('state.cars[0].hp=0');q.go(90);
  assert.equal(q.run('mode'),'ended');assert.equal(q.id('endTitle').textContent,'Last Car Running');
  q.id('again').onclick();q.go(3);assert.equal(q.run('finale'),null);assert.equal(q.run('mode'),'playing');
 }
});

test('a loss names the car, the weapon and a counter; an Onslaught run reports its wave',()=>{
 const q=setup();q.id('start').onclick();
 q.run("markImpact({by:1,target:0,credited:true,amount:9,kind:'ram',dx:0,dy:40,ko:true});state.cars[0].hp=0;result('loss')");
 assert.match(q.id('endNote').textContent,/Taken out by REPO TRUCK · RAM\. Raise Shield/);
 q.id('back').onclick();q.id('onslaught').onclick();
 q.run("state.wave=5;state.cars[0].hp=0;result('loss')");
 assert.equal(q.id('endTitle').textContent,'Wave 5');assert.match(q.id('endText').textContent,/cleared 4 waves/);
 assert.match(q.id('endNote').textContent,/New best wave/);assert.equal(q.id('recapRank').textContent,'B');
 assert.equal(JSON.parse(q.storage.get('lcr-career-v29')).bestWave,5);
});

test('the rival setting is saved, bad saves fall back, and saved ranks reach the arena buttons',()=>{
 const q=setup({saved:{'lcr-career-v29':JSON.stringify({arenaRanks:{fossil:'S',mall:'<b>'}})}});
 assert.match(q.id('skillButton').textContent,/Normal/);assert.equal(q.run('state.skill'),'normal');
 assert.equal(q.id('fossilArena').attrs['data-rank'],'S');assert.equal(q.id('mallArena').attrs['data-rank'],'');
 q.id('skillButton').onclick();assert.match(q.id('skillButton').textContent,/Hard/);
 q.id('start').onclick();assert.equal(q.run('state.skill'),'hard');
 assert.match(setup({saved:Object.fromEntries(q.storage)}).id('skillButton').textContent,/Hard/);
 for(const bad of ['{','null','{"skill":"constructor"}'])assert.match(setup({saved:{'lcr-prefs-v31':bad}}).id('skillButton').textContent,/Normal/);
});

test('a controller reaches Hillcrest, Campaign and Onslaught, and flicks Hop and Rear-Fire once each',()=>{
 const pad={axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))},q=setup({pad});q.go();
 const press=i=>{pad.buttons[i].pressed=true;q.go(2);pad.buttons[i].pressed=false;q.go();};
 for(let i=0;i<4;i++)press(13);assert.equal(q.run('state.arena'),'suburbs');press(13);assert.equal(q.run('state.arena'),'pier');press(13);assert.equal(q.run('state.arena'),'airport');press(13);assert.equal(q.run('arena'),0);
 press(1);assert.match(q.id('skillButton').textContent,/Hard/);
 press(11);assert.equal(q.run('state.onslaught'),true);
 for(const [y,name] of [[-1,'hop'],[1,'rearFire']]){
  q.run('var seen=0,p0=state.cars[0];p0.boost=100;p0.energyCool=0;p0.flight=0;p0.empStall=p0.frozen=0;var was=W.step;W.step=(s,...a)=>{was(s,...a);seen+=s.events.filter(e=>e.car===0&&e.type==="'+name+'").length;}');
  try{pad.axes[3]=y;q.go(12);assert.equal(q.run('seen'),1,name);}finally{q.run('W.step=was');}
  pad.axes[3]=0;q.go(2);
 }
});
