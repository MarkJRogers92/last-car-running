'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const W=require('../dist/world.js'),A=require('../dist/arenas.js');
const stages={mall:'lost-property',fossil:'last-admission',drivein:'dead-air',ironworks:'meltdown'};
function race(id,choice=0,round=0){
 return W.create(choice,id,stages[id],'full',round);
}
const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const remaining=s=>s.props.filter(q=>!q.broken&&q.kind!=='crate'&&q.kind!=='kiosk'&&q.kind!=='gate'&&q.kind!=='scenery');
function solo(s){
 const p=s.cars[0];s.cars=[p];return p;
}
// Stand a car that was moved by hand on the ground, which may be a hill.
const ground=(s,p)=>{p.z=p.roadZ=A.terrainAt(s,p.x,p.y).z;return p;};
const drive=(s,n,cmd)=>{for(let i=0;i<n;i++)W.step(s,cmd,1/60);};
for(const id of Object.keys(stages)){
 test(id+' · all three starts, arrivals and permanent resources have reachable pavement',()=>{
  const s=race(id),b=W.bounds(s),p=s.cars[0];
  assert.equal(s.full,true);
  assert.ok(b.width>=7000&&b.height>=5000);
  assert.ok(s.districts.length>=9);assert.ok(s.pickups.length>=55);
  assert.ok(s.structures.length>=3);
  assert.equal(new Set(s.starts.map(line=>line[0].join())).size,3);
  for(const [n,spots] of s.starts.entries()){
   const r=race(id,3,n);
   assert.deepEqual(r.cars.map(c=>[c.x,c.y,c.a]),spots);
   for(const c of r.cars){
    assert.ok(r.props.every(q=>A.boxDistance(c.x,c.y,q)>40),'Chassis overlaps at start '+n+' / '+c.id);
    assert.ok(Math.min(...r.cars.filter(t=>t!==c).map(t=>d(t,c)))>432);
   }
  }
  for(const q of [...s.pickups,...s.portals,...s.pads]){
   const desc=[id,q.x,q.y,q.kind].join(' ');
   if(q.permanent)assert.ok(W.supplies[q.kind],desc);
   assert.ok(q.x>b.left+40&&q.x<b.right-40&&q.y>b.top+40&&q.y<b.bottom-40,desc);
   assert.ok(s.props.every(r=>A.boxDistance(q.x,q.y,r)>=34),desc);
   const path=A.path(s,p,q);assert.ok(path.length,desc);
   assert.equal(path.at(-1),q);
   let last=p;
   for(const t of path){
    if(t.transfer)assert.ok(last.entrance);
    else if(t.crossing!==undefined)assert.equal(last.approach,t.crossing);
    else if(t.deck>=0)assert.equal(last.approach,t.deck);
    else assert.ok(A.passable(s,last,t,18),desc);
    last=t;
   }
  }
 });
 test(id+' · bridges carry cars both ways, cross traffic stays below and both exits work',()=>{
  for(const [i,b] of race(id).bridges.entries())for(const dir of [-1,1])for(const through of [true,false]){
   const s=race(id),p=solo(s),vertical=through?b.vertical:!b.vertical;
   const span=through?b.reach+148:280;
   const a=(vertical?Math.PI/2:0)+(dir>0?0:Math.PI);
   Object.assign(p,{x:b.x-(vertical?0:span*dir),y:b.y-(vertical?span*dir:0),a,vx:Math.cos(a)*310,vy:Math.sin(a)*310});ground(s,p);
   let high=0,travel=0;
   const z=[];
   for(let j=0;j<399&&travel<span*2;j++){
    W.step(s,{gas:1},1/60);
    travel=span+dir*(vertical?p.y-b.y:p.x-b.x);
    high=Math.max(high,p.z);
    z.push(p.z);
    if(p.z)assert.equal(p.deck,i);
    assert.ok(!p.breaker&&!p.flight);
   }
   assert.ok(travel>=span*2,'Failed to cross '+b.name+' '+dir+' '+through);
   assert.equal(high,through?b.rise:0);
   assert.equal(p.deck,-1);
   assert.equal(p.z,0);assert.equal(p.hp,p.maxHp);
   if(!i)assert.equal(p.seeker,through?W.supplies.seeker.pack:0);
   for(let j=1;j<z.length;j++)assert.ok(Math.abs(z[j]-z[j-1])<=1.3);
  }
 });
 test(id+' · shots and rams respect the height of the crossing',()=>{
  const s=race(id),[p,t]=s.cars,b=s.bridges[0],a=b.vertical?Math.PI/2:0;
  s.cars.length=2;
  Object.assign(p,{x:b.x-55*Math.cos(a),y:b.y-55*Math.sin(a),a,deck:0,z:b.rise,roadZ:b.rise});
  Object.assign(t,{x:b.x,y:b.y,vx:0,vy:0,alt:6,cool:5});
  ground(s,t);
  assert.equal(t.z,0,'the rival is on the street beneath the bridge');
  assert.equal(W.lockOn(s,p),null);
  drive(s,5,{fire:true});
  assert.equal(t.hp,t.maxHp);assert.equal(p.hp,p.maxHp);
  assert.ok(s.shots.some(q=>q.owner===0&&q.z===b.rise));
  Object.assign(t,{x:b.x+71*Math.cos(a),y:b.y+71*Math.sin(a),vx:0,vy:0,deck:0,z:b.rise,roadZ:b.rise});
  assert.equal(W.lockOn(s,p),t);
  drive(s,18,{fire:true});assert.ok(t.hp<t.maxHp);
 });
 test(id+' · all eight jumps have a launch, a clear landing and a charged shot',()=>{
  for(const pad of race(id).pads)for(const boost of [false,true]){
   const s=race(id),p=solo(s);
   const {dir,x,y}=pad;
   Object.assign(p,{x:x-dir*112,y,a:dir===1?0:Math.PI,vx:dir*260,vy:0});ground(s,p);
   drive(s,80,{gas:1,boost});
   const label=[id,pad.x,pad.y,dir,boost].join(' ');
   assert.ok(s.events.some(e=>e.type==='launch'),label);
   assert.ok(s.events.some(e=>e.type==='land'),label);
   assert.ok(p.breaker&&!p.flight&&p.hp===p.maxHp,label);
   assert.ok((p.x-x)*dir>310,label);
   assert.ok(remaining(s).every(q=>A.boxDistance(p.x,p.y,q)>=18.99),label);
  }
 });
 test(id+' · paired transfers have safe exits, preserve speed and prevent an instant return',()=>{
  for(const [i,q] of race(id).portals.entries()){
   const s=race(id),p=solo(s);
   const out=s.portals[q.other];
   Object.assign(p,{x:q.x,y:q.y,a:0,vx:301,vy:0});ground(s,p);
   A.linkRide(s,p);
   assert.ok(Math.abs(d(p,out)-58)<.001);
   assert.ok(Math.abs(Math.hypot(p.vx,p.vy)-301)<.001);
   assert.equal(s.events.at(-1).type,'transfer');
   Object.assign(p,{x:out.x,y:out.y});ground(s,p);
   A.linkRide(s,p);assert.equal(d(p,out),0);
   drive(s,49,{gas:1});assert.ok(d(p,out)>240);
   assert.equal(p.hp,p.maxHp,'Blocked exit '+i);
  }
 });
 test(id+' · solid cover, shutter damage, new armor and auto-equipped pickup survive outside the old map',()=>{
  const s=race(id),p=solo(s),q=s.props.find(q=>q.feature==='shutter');
  assert.ok(q);
  assert.ok(!q.broken);W.hitProp(s,q,32,0,0);assert.ok(q.broken);
  const a=s.pickups.find(q=>q.x<-200&&q.kind==='repair');
  p.hp-=40;Object.assign(p,{x:a.x,y:a.y});ground(s,p);
  drive(s,1,{});assert.equal(p.hp,p.maxHp-4);
  const seeker=s.pickups.find(q=>q.x<-200&&q.kind==='seeker'&&Math.abs((q.z||0)-A.terrainAt(s,q.x,q.y).z)<.01);
  Object.assign(p,{x:seeker.x,y:seeker.y});ground(s,p);
  drive(s,1,{});assert.equal(W.equipped(p),'seeker');
  drive(s,1,{fire:true});assert.equal(p.seeker,W.supplies.seeker.pack-1);
  assert.ok(s.shots.some(q=>q.kind==='seeker'&&q.x<0));
 });
}
test('full and compact rules remain independent after alternating garage selections',()=>{
 for(const {id} of W.ARENAS){
  const compact=W.create(2,id),full=W.create(2,id,undefined,'full');
  assert.ok(!compact.bounds&&!compact.full);
  assert.equal(W.bounds(compact).width,W.WIDTH);
  assert.equal(full.cars[0].seeker,0);
  assert.equal(A.district(full,full.cars[0].x,full.cars[0].y),full.districts.find(q=>q.name===A.district(full,full.cars[0].x,full.cars[0].y)).name);
  assert.equal(full.pads.length,8);
  assert.deepEqual(W.create(2,id),compact);
 }
});
test('painted carriageways clear permanent buildings and landmark bases across their width',()=>{
 for(const id of Object.keys(stages)){
  const s=race(id),solids=remaining(s).filter(q=>q.style!=='ramp');
  for(const {pts,width} of s.roads)for(let i=0;i<pts.length-2;i+=2){
   const [x,y,ex,ey]=pts.slice(i,i+4);
   const steps=Math.ceil(Math.hypot(x-ex,y-ey)/10);
   for(const p of solids){
    if(Math.max(x,ex)+width*.5<p.x||Math.min(x,ex)-width*.5>p.x+p.w||
       Math.max(y,ey)+width*.5<p.y||Math.min(y,ey)-width*.5>p.y+p.h)continue;
    for(let n=0;n<=steps;n++){
     const t=n/steps,clear=A.boxDistance(x+(ex-x)*t,y+(ey-y)*t,p);
     assert.ok(clear>=width*.5,id+' route from '+x+','+y+' crosses '+(p.style||p.kind)+' at '+p.x+','+p.y);
    }
   }
  }
 }
});
test('Explore allows solo practice without attrition or a premature win',()=>{
 for(const {id} of W.ARENAS){
  const s=W.create(2,id,'explore','full'),p=s.cars[0];
  assert.ok(s.full&&s.explore);assert.equal(s.cars.length,1);assert.ok(!s.chapter);
  W.damage(s,p,p.maxHp*3);drive(s,180,{gas:1,boost:true,fire:true});
  assert.equal(W.outcome(s),null);assert.equal(s.cars[0].hp,p.maxHp);
  assert.ok(p.x-s.starts[0][0][0]>600);
 }
});
test('every supply can be collected on its own road surface and only there',()=>{
 for(const id of Object.keys(stages)){
  const s=race(id),p=solo(s);
  for(const q of s.pickups){
   Object.assign(p,{x:q.x,y:q.y,hp:38,boost:5,vx:0,vy:0,deck:-1,grade:0,roadZ:0,z:0,seeker:0,ammo:0,scatter:0,napalm:0,mortar:0,rail:0,overdrive:0,breaker:false});
   if(q.deck>=0){
    drive(s,1,{});assert.equal(q.ready,0);
    Object.assign(p,{deck:q.deck,z:q.z,roadZ:q.z});
   }
   drive(s,1,{});
   assert.ok(q.ready>s.time,id+' '+q.x+','+q.y+' '+q.kind);
   if(W.supplies[q.kind].field)assert.equal(W.equipped(p),q.kind);
  }
 }
});
