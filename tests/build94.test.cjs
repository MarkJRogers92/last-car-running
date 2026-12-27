'use strict';
// Build 94: bolt-on parts, weather that matters and Redeye Airport.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {setup,source,W}=require('./game-harness.cjs');
globalThis.LCRArenas??=require('../dist/arenas.js');globalThis.LCRHills??=require('../dist/hills.js');
const F=require('../dist/fittings.js');
const plain=v=>JSON.parse(JSON.stringify(v));
const step=(s,n,cmd={})=>{for(let i=0;i<n;i++)W.step(s,cmd,1/60);return s;};
const kinds=['ram','wing','wheels','lamps','pipes'];
const choices=()=>JSON.parse(setup().run(`JSON.stringify(${JSON.stringify(kinds)}.map(k=>[k,LOOKS[k].map(q=>[q.id,q.name,q.feat||'',q.goal||0])]))`));

// ------------------------------------------------------------------- parts
test('every part in the menu has a shape that fits all eleven cars',()=>{
 let shapes=0;
 for(const [kind,list] of choices()){
  assert.equal(list[0][0],'none');assert.ok(list.length>=4,kind);
  for(const [id,name,feat] of list.slice(1)){
   assert.ok(F.has(kind,id),kind+' '+id);assert.ok(feat,name+' has to be earned');
   for(let type=0;type<11;type++){
    const q=F.build(type,kind,id,true),label=[type,kind,id].join(' ');shapes++;
    assert.ok(q.quads.length>5&&q.quads.length<1200,label);
    assert.ok(q.quads.every(v=>[...v.p.flat(),...v.n.flat(),...v.c].every(Number.isFinite)&&v.p.length===4&&v.n.length===4),label);
    if(kind==='wheels')continue;
    // It touches the car's own space, stays clear of the road and reaches no further than a car's length away.
    assert.ok(q.lo[2]>-.5,label+' sits above the road');assert.ok(q.hi[2]<62,label);
    assert.ok(Math.max(-q.lo[0],q.hi[0])<56&&Math.max(-q.lo[1],q.hi[1])<30,label);
    assert.ok(Math.abs(q.lo[1]+q.hi[1])<1.5,label+' is level from side to side');
   }
  }
 }
 assert.equal(shapes,16*11);
});

test('packed parts give the graphics card the same shape',()=>{
 for(const [kind,id] of [['ram','plow'],['wing','gt'],['wheels','mesh'],['lamps','beacon'],['pipes','stacks']]){
  const q=F.mesh(4,kind,id),v=new Int16Array(q.data),n=new Int8Array(q.data),size=kind==='wheels'?16000:400;
  assert.equal(q.data.byteLength%16,0);assert.equal(q.order.length,q.count);
  assert.ok(q.order.every(i=>i<q.data.byteLength/16),id);
  const lo=[9e9,9e9,9e9],hi=[-9e9,-9e9,-9e9];
  for(let i=0;i<q.data.byteLength/16;i++){
   for(let j=0;j<3;j++){const p=v[i*8+j]/size;lo[j]=Math.min(lo[j],p);hi[j]=Math.max(hi[j],p);}
   const l=Math.hypot(n[i*16+8],n[i*16+9],n[i*16+10]);assert.ok(l>115&&l<130,id+' has whole normals');
  }
  for(let j=0;j<3;j++){assert.ok(Math.abs(lo[j]-q.lo[j])<.01,id);assert.ok(Math.abs(hi[j]-q.hi[j])<.01,id);}
 }
});

test('parts are only for looks: the same fight plays out with and without them',()=>{
 for(const arena of ['mall','ironworks']){
  const a=W.create(1,arena,'onslaught','full'),b=W.create(1,arena,'onslaught','full');
  b.cars[0].fit={ram:'plow',wing:'gt',wheels:'mesh',lamps:'bar',pipes:'side'};
  step(a,1500,{gas:1,fire:true,left:true});step(b,1500,{gas:1,fire:true,left:true});
  const bare=s=>{for(const c of s.cars)delete c.fit;for(const h of s.hulks||[])delete h.fit;for(const w of s.night?.wrecks||[])delete w.fit;return JSON.stringify(s);};
  assert.equal(bare(a),bare(b),arena);
 }
 for(const f of ['world','dynamics','arenas','collapse','night','traffic','race'])assert.doesNotMatch(source(f+'.js'),/LCRFittings/,f);
});

test('a hard crash takes off the parts near the hit, and a wreck keeps only its wheels',()=>{
 const c=(metal={},panels={},hp=100)=>plain(F.lost({hp,maxHp:100,metal,panels}));
 assert.deepEqual(c(),{});
 assert.deepEqual(c({hood:.3,roof:.1,door:.4}),{},'a scrape costs nothing');
 assert.deepEqual(c({hood:.6}),{ram:true});
 assert.deepEqual(c({bumper:.8,end:-1}),{wing:true});
 assert.deepEqual(c({roof:.3}),{lamps:true});
 assert.deepEqual(c({door:.8}),{pipes:true});
 assert.deepEqual(c({},{},20),{lamps:true,pipes:true},'a car about to go sheds the loose ones');
 assert.deepEqual(c({},{},0),{ram:true,wing:true,lamps:true,pipes:true});
});

test('parts are earned, remembered, worn in a match and left off a borrowed car',()=>{
 const career=JSON.stringify({bestScore:0,totalWrecks:30,bestWave:4,clearedCars:[],arenaRanks:{}});
 const q=setup({saved:{'lcr-career-v29':career}}),{run}=q;q.go();
 run("toggleLooks(true);tryLook({kind:'ram',q:LOOKS.ram.find(p=>p.id==='plow')});chooseLook('ram',LOOKS.ram.find(p=>p.id==='plow'))");
 assert.match(q.id('lookNote').textContent,/^Not yours yet\. To earn Street Plow: Wreck 75 rivals\.$/);
 assert.equal(run('look.ram'),'none');assert.deepEqual(plain(run('state.cars[0].fit')),{ram:'plow'},'you can try on a part you have not earned');
 run("tryLook(null)");assert.equal(run('state.cars[0].fit'),undefined);
 run("chooseLook('ram',LOOKS.ram.find(p=>p.id==='bull'));chooseLook('lamps',LOOKS.lamps.find(p=>p.id==='bar'))");
 assert.deepEqual(plain(run('state.cars[0].fit')),{ram:'bull',lamps:'bar'});
 assert.equal(JSON.parse(q.storage.get('lcr-look-v32')).lamps,'bar');
 assert.match(q.id('lookNote').textContent,/Light Bar fitted/);
 q.id('start').onclick();q.go(3);
 assert.deepEqual(plain(run('state.cars[0].fit')),{ram:'bull',lamps:'bar'});
 assert.ok(run('state.cars.slice(1).every(c=>!c.fit)'),'the match never hears about a rival\'s parts');
 assert.match(source('world.js'),/\['paint','plate','glow','flame','horn','wrap','fit'\]\)delete c\[key\]/);
});

// ----------------------------------------------------------------- weather
const I=require('../dist/impact.js'),TAU=Math.PI*2;
const board=(arena,element,cars=6)=>{const s=W.create(0,arena,'classic','full');W.setupMatch(s,cars,0,false,{});s.skill='normal';if(element)s.element=element;return s;};
const alone=(arena,element)=>{const s=board(arena,element,4);s.props=[];s.pickups=[];s.pads=[];s.hazards=[];s.nextDrop=1e9;s.nextCleanup=1e9;for(const c of s.cars.slice(1))c.hp=0;delete s.night;return s;};

test('every sky brings one rule, said in plain words',()=>{
 for(const a of W.ARENAS)for(const sky of [0,1]){
  const id=I.element(a.id,sky),E=I.ELEMENTS[id];
  assert.ok(E,a.id+' '+sky);
  assert.ok(E.rule.length<90&&E.brief.length<26&&E.call.length<34,id);
  assert.ok(E.grip||E.boost||E.burn||E.drop||E.sight||E.gust||E.wet,id+' changes something');
 }
 assert.equal(I.element('nowhere',0),null);assert.deepEqual(plain(I.rules({})),{});
});

test('a match without the switch plays exactly as it did, whatever the sky',()=>{
 const a=board('fossil'),b=board('fossil');b.hour=1;
 step(a,900,{gas:1,fire:true});step(b,900,{gas:1,fire:true});delete b.hour;
 assert.equal(JSON.stringify(a),JSON.stringify(b));
 assert.ok(!('element' in a)&&!('gusts' in a)&&a.cars.every(c=>!('seenUntil' in c)&&!('lost' in c)));
});

test('snow slides, cold refills boost faster and heat keeps fires alight',()=>{
 const slide=element=>{const s=alone('mall',element),c=s.cars[0];Object.assign(c,{vx:0,vy:200,a:0});step(s,12);return Math.abs(c.vy);};
 assert.ok(slide('snow')>slide()*1.35);assert.ok(slide('heat')<slide());
 const refill=element=>{const s=alone('mall',element);s.cars[0].boost=10;step(s,60);return s.cars[0].boost-10;};
 assert.ok(Math.abs(refill('cold')/refill()-1.34)<.01);
 const fire=element=>{const s=alone('mall',element);s.fires=[{x:0,y:0,z:0,r:52,life:5.5,born:0,owner:1}];let n=0;while(s.fires.length&&n<2000){step(s,1);n++;}return n/60;};
 assert.ok(Math.abs(fire()-5.5)<.1);assert.ok(Math.abs(fire('heat')-11)<.1);assert.ok(Math.abs(fire('rain')-2.75)<.1);
});

test('fog hides a quiet car from rivals, and a shot or a boost gives it away',()=>{
 const aim=(element,far,extra={})=>{const s=alone('fossil',element),[p,r]=s.cars;Object.assign(r,{hp:r.maxHp,x:0,y:0,a:0});Object.assign(p,{x:far,y:0,...extra});s.time=20;return !!W.lockOn(s,r);};
 assert.equal(aim(null,520),true);assert.equal(aim('fog',520),false);assert.equal(aim('fog',300),true);
 assert.equal(aim('fog',520,{seenUntil:21}),true);
 const s=alone('fossil','fog');s.time=5;step(s,1,{gas:1});assert.ok(!(s.cars[0].seenUntil>s.time));
 step(s,1,{gas:1,boost:true});assert.ok(s.cars[0].seenUntil>s.time+1);
 const q=alone('fossil','fog');q.time=5;q.cars[0].cool=0;step(q,3,{fire:true});assert.ok(q.cars[0].seenUntil>q.time+2);
});

test('a gust warns first, then shoves cars the way it blows, and the next comes from another side',()=>{
 const s=alone('suburbs','gusts'),c=s.cars[0];assert.equal(I.gust(s),null);
 s.time=9.02;let g=I.gust(s);assert.ok(g.warn&&g.force===0);
 Object.assign(c,{a:g.a-Math.PI/2,vx:0,vy:0});const from=[c.x,c.y];s.time=8.9;
 step(s,30);assert.ok(Math.hypot(c.x-from[0],c.y-from[1])<1,'nothing moves during the warning');
 assert.equal(s.events.filter(e=>e.type==='gust').length,1);
 step(s,60*4);const dx=c.x-from[0],dy=c.y-from[1],along=dx*Math.cos(g.a)+dy*Math.sin(g.a);
 assert.ok(along>45&&along<130,'pushed '+along.toFixed(0));assert.ok(Math.abs(-dx*Math.sin(g.a)+dy*Math.cos(g.a))<along*.2);
 s.time=9.02+17;assert.ok(Math.abs(Math.sin((I.gust(s).a-g.a)/2))>.4);
 assert.equal(I.gust({time:12}),null);
});

test('the switch only reaches matches that set no shared record',()=>{
 const saved={'lcr-prefs-v31':JSON.stringify({elements:true,skies:{mall:1}})};
 const q=setup({saved}),{run}=q;q.go();
 assert.equal(run('prefs.elements'),true);assert.equal(q.id('matchWeather').textContent,'Weather on');
 q.id('start').onclick();assert.equal(run('state.element'),'snow');run('returnToGarage()');
 run('start(false,true)');assert.equal(run('state.element'),'snow');run('returnToGarage()');
 run('start(true)');assert.equal(run('state.element'),'snow');run('returnToGarage()');
 for(const go of ["start(false,true,todayKey?.()||'2026-12-27')",'start(false,true,null,true)','start(true,false,null,false,true)','start(false,false,null,false,false,true)']){
  try{run(go);}catch(e){if(!/todayKey/.test(e.message))throw e;run("start(false,true,'2026-12-27')");}
  assert.equal(run('state.element'),undefined,go);run('returnToGarage()');
 }
 q.id('campaign').onclick();assert.equal(run('state.element'),undefined,'story chapters keep their own rules');run('returnToGarage()');
 q.id('matchWeather').onclick();assert.equal(JSON.parse(q.storage.get('lcr-prefs-v31')).elements,false);
 q.id('start').onclick();assert.equal(run('state.element'),undefined);
});

// ------------------------------------------------------------- weak spots
test('at dusk the Ironworks road is cooler than its walls, and low plants keep to the colour of the soil',()=>{
 const c=require('node:vm').createContext({});require('node:vm').runInContext(source('sky.js'),c);
 const m=c.LCRSky.moods[3][0];
 assert.ok(m.ground[2]>m.ground[0]*1.8,'the road takes the blue half of the sky');
 assert.ok(m.fill[2]>m.fill[0]*1.8&&m.ground[2]>m.fill[2],'and more of it than a wall does');
 assert.match(source('roadgl.js'),/if\(finishKind==3\.\)base\*=mix\(/);
 assert.match(source('props.js'),/const SPROUT=\{turf:/);
});

test('every stall on the promenade has a name and wares on both sides',()=>{
 const text=source('streets.js');
 assert.match(text,/if\(item\.mesh==='stall'\)stall\(item\);/);
 const names=[...text.match(/const STALLS=\[[\s\S]*?\];/)[0].matchAll(/\['([A-Z ]+)'/g)].map(q=>q[1]);
 const s=W.create(0,'pier','explore','full'),stalls=s.structures.filter(q=>q.mesh==='stall');
 assert.equal(stalls.length,8);assert.equal(new Set(names).size,8);
});
