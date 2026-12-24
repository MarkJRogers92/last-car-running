'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),vm=require('node:vm');
const {W,A,source,setup}=require('./game-harness.cjs');
const dist=process.env.LCR_DIST||path.resolve(__dirname,'../dist');
const C=require(path.join(dist,'collapse.js')),S=require(path.join(dist,'signal.js'));
function site(id,round=0){
 const s=W.create(0,id,'classic','full',round);
 W.setupMatch(s,6,2);S.begin(s,S.read(),round);
 S.elevate(s,(s,x,y)=>s.hills?.length?A.terrainAt(s,x,y).z:0);
 s.night={};assert.equal(C.begin(s),true);
 const q=s.night.sites[0],p=s.props[q.propIndex];
 return {s,q,p};
}
test('all six collapses sit on the playable road and never collide with other scenery or a spawn',()=>{
 for(const {id} of W.ARENAS)for(let round=0;round<6;round++){
  const {s,q,p}=site(id,round);
  assert.equal(s.night.sites.length,1);assert.equal(C.begin(s),false);
  assert.equal(q.arena,id);assert.ok(q.name&&q.tip);
  const floor=(x,y)=>s.hills?.length?A.terrainAt(s,x,y).z:0;
  assert.equal(q.pin.z,floor(p.x+p.w/2,p.y+p.h/2));assert.equal(q.z,floor(q.x,q.y));
  assert.equal(q.pin.x,p.x+p.w/2);assert.equal(q.pin.y,p.y+p.h/2);
  assert.equal(p.feature,id==='drivein'?'screen-door':'nightCollapse');
  assert.ok(!s.props.some(o=>o!==p&&!o.broken&&p.x<o.x+o.w&&p.x+p.w>o.x&&p.y<o.y+o.h&&p.y+p.h>o.y),id+' overlapping prop');
  assert.ok(s.cars.every(c=>c.x<p.x-24||c.x>p.x+p.w+24||c.y<p.y-24||c.y>p.y+p.h+24),id+' spawn blocked');
  const dist=Math.min(...s.roads.map(r=>{
   let d=Infinity;
   for(let i=0;i<r.pts.length-2;i+=2){
    const x=r.pts[i],y=r.pts[i+1],dx=r.pts[i+2]-x,dy=r.pts[i+3]-y;
    const u=Math.min(1,Math.max(0,((q.tx-x)*dx+(q.ty-y)*dy)/(dx*dx+dy*dy||1)));
    d=Math.min(d,Math.hypot(q.tx-x-u*dx,q.ty-y-u*dy));
   }
   return d;
  }));
  assert.ok(dist<190,id+' no road near trigger at '+dist);
 }
});
test('a real rail shot starts the warning exactly once and preserves the drive-in’s regular shortcut',()=>{
 for(const {id} of W.ARENAS){
  const {s,q,p}=site(id);
  s.shots.push({kind:'rail',life:1,x:q.tx-4,y:q.ty,vx:240,vy:0,deck:-1,z:q.pin.z,owner:2,bounces:0});
  W.step(s,{},1/60);assert.equal(p.broken,true,id);assert.equal(q.by,2);
  assert.equal(q.warnedAt,s.time);assert.equal(q.fellAt,s.time+1.85);
  W.hitProp(s,p,40,0,0);
  assert.equal(s.events.filter(e=>e.type==='collapseWarn').length,1);
  if(id==='drivein'){assert.equal(p.drop,'boost');assert.ok(s.events.some(e=>e.type==='route'));}
  assert.ok(!s.events.some(e=>e.type==='collapse'));
 }
});
test('stripes match the damage area, vertical clearance and respawn grace. Self damage gives no credit',()=>{
 const {s,q,p}=site('mall');
 const take=Object.assign(()=>{},{by:0});
 s.time=1;W.hitProp(s,p,44,0,0,take);
 const around=[0,0,q.w+.1,0,0,0];
 s.cars.forEach((c,i)=>Object.assign(c,{x:q.x+around[i],y:q.y,z:i===3?68:0,safeUntil:i===5?9:0}));
 const hits=[],hit=(...args)=>hits.push(args);
 s.time=q.fellAt-.01;C.tick(s,hit);assert.equal(hits.length,0);
 s.time=q.fellAt;C.tick(s,hit);C.tick(s,hit);
 assert.deepEqual(hits.map(h=>[h[0].id,h[5],h[6]]),[[0,'collapse',false],[1,'collapse',true],[4,'collapse',true]]);
 assert.ok(hits[0][7]);assert.equal(hits[1][7],hits[2][7]);
 assert.equal(s.events.filter(e=>e.type==='collapse').length,1);
 assert.equal(q.resolvedAt,q.fellAt);
 assert.equal(C.phase(q,.5,false),0);assert.ok(C.phase(q,2.5,false)>0);assert.equal(C.phase(q,2.5,true),0);assert.equal(C.phase(q,3,true),1);
});
test('two staggered boats follow their lane and each strikes a particular driver only once',()=>{
 const {s,q,p}=site('pier');W.hitProp(s,p,45,0,0,Object.assign(()=>{},{by:2}));
 const hits=[],hit=(c,n,by,x,y,kind,credited)=>hits.push([c.id,by,kind,credited]);
 s.time=q.fellAt;C.tick(s,hit);const c=s.cars[1];
 for(let i=0;i<2;i++){
  s.time=q.fellAt+.86+i*.8;const b=C.boat(q,i,s.time);
  assert.ok(b.x>3240&&b.x<3660);assert.equal(b.z,60);
  Object.assign(c,{x:b.x,y:b.y,z:b.z,safeUntil:0});
  C.tick(s,hit);C.tick(s,hit);
 }
 assert.deepEqual(hits.filter(a=>a[0]===1),[[1,2,'runaway',true],[1,2,'runaway',true]]);
 s.time+=2;C.tick(s,hit);assert.ok(q.done);
});
test('the map pins an actual target, retains the pin close up and clears it on destruction',()=>{
 const p=setup();p.id('start').click();p.run('skipIntro();toggleMap()');
 assert.equal(p.run('mode'),'map');p.key('c');
 assert.equal(p.run('atlas.view(state).target===state.night.sites[0].pin'),true);
 assert.equal(p.run('tactical'),false);assert.match(p.id('mapStatus').textContent,/cabinet/i);
 p.run('Object.assign(state.cars[0],{x:state.night.sites[0].tx,y:state.night.sites[0].ty});atlas.navigate(state)');
 assert.ok(p.run('atlas.view(state).target'));
 p.run('W.hitProp(state,state.props[state.night.sites[0].propIndex],99,0,0);atlas.navigate(state)');
 assert.equal(p.run('atlas.view(state).target'),null);
});
test('all set pieces draw finite geometry before, during and after the hit without changing a simulation or replay',()=>{
 const root={LCRCollapse:C};root.window=root;root.globalThis=root;
 vm.createContext(root);
 for(const file of ['stunts.js','collapse-fx.js','landmark-meshes.js','streets.js'])vm.runInContext(source(file),root);
 const noop=()=>{};
 for(const {id} of W.ARENAS){
  const {s,q,p}=site(id);s.time=1;W.hitProp(s,p,50,0,0);
  const snap=JSON.stringify(s);
  for(const time of [0,1.25,2.76,3.1,12])for(const quiet of [true,false]){
   let faces=0;
   const finite=(...nums)=>{assert.ok(nums.every(Number.isFinite),id+' at '+time);};
   const k={s,time,cam:{x:q.x-330,y:q.y,z:q.z+60},R:[0,1],F:[1,0],quiet,calm:quiet,chance:x=>Math.abs(Math.sin(x)),toss:()=>1,obstructs:()=>false,sign:noop,halo:noop,
    face(pts){for(const p of pts)finite(...p);faces++;},box(x,y,w,h,z,a){finite(x,y,w,h,z,a);faces+=5;},scrap(x,y,z){finite(x,y,z);faces+=4;}};
   root.LCRCollapseFX.draw(q,C.phase(q,time,quiet),k);
   assert.ok(faces>0&&faces<2400,id+' faces '+faces);
  }
  assert.equal(JSON.stringify(s),snap);
 }
});

test('a warning follows cars entering a live strike zone and clears on exit or a safe road deck',()=>{
 for(const {id} of W.ARENAS){
  const {s,q}=site(id),c=s.cars[0];s.time=20;
  Object.assign(c,{x:q.x+q.w+32,y:q.y,z:q.z,vx:-160,vy:0,safeUntil:0});
  assert.equal(C.cue(s),'');C.trigger(s,1);s.time+=.15;
  assert.match(C.cue(s),/CLEAR/);c.vx=20;assert.equal(C.cue(s),'');
  c.x=q.x;c.z+=60;assert.equal(C.cue(s),'');c.z=q.z;
  c.safeUntil=25;assert.equal(C.cue(s),'');c.safeUntil=0;assert.match(C.cue(s),/CLEAR/);
  s.time=q.fellAt+.1;C.tick(s,()=>{});
  if(id==='pier'){c.z=60;assert.match(C.cue(s),/BOATS/);s.time+=3;C.tick(s,()=>{});}
  assert.equal(C.cue(s),'');
 }
});

test('all six near switches tell the player what to hit, with no replay or post-trigger prompt',()=>{
 const root={LCRCollapse:C};root.window=root;vm.createContext(root);
 for(const file of ['stunts.js','collapse-fx.js','landmark-meshes.js','streets.js'])vm.runInContext(source(file),root);
 const noop=()=>{};
 for(const {id} of W.ARENAS){
  const {s,q,p}=site(id),labels=[],driver=s.cars[0];
  const k={s,time:1,cam:{x:q.x-330,y:q.y,z:q.z+60},R:[0,1],F:[1,0],quiet:false,calm:false,chance:()=>.5,toss:()=>1,
   obstructs:()=>false,sign:t=>labels.push(t),halo:noop,box:noop,face:noop,scrap:noop};
  const hint=()=>{labels.length=0;root.LCRCollapseFX.draw(q,0,k);return labels.find(t=>/^(HIT|SMASH|SHOOT|BREAK) THE /.test(t));};
  Object.assign(driver,{x:q.tx-900,y:q.ty});assert.ok(!hint(),id);
  driver.x=q.tx-260;assert.ok(hint(),id);
  k.cam.replay=true;assert.ok(!hint(),id);
  k.cam.replay=false;s.time=1;W.hitProp(s,p,50,0,0);assert.ok(!hint(),id);
  assert.ok(labels.some(t=>t.startsWith('CLEAR!')),id);
 }
});
