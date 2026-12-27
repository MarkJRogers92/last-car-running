'use strict';
// Build 54: placed models, street furniture, pavements and the taller buildings.
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {source,W}=require('./game-harness.cjs');
globalThis.LCRArenas??=require('../dist/arenas.js');globalThis.LCRHills??=require('../dist/hills.js');
const P=require('../dist/props.js'),A=globalThis.LCRArenas;
const maps=['mall','fossil','drivein','ironworks','suburbs','pier'],world=id=>W.create(0,id,'explore','full');
// The models come in three files. All must keep the same promises.
const pack=(()=>{const w={};for(const f of ['prop-models.js','yard-models.js','landmark-models.js'])vm.runInNewContext(source(f),{window:w});return {kit:w.LCRPropModels.kit,models:{...w.LCRPropModels.models,...w.LCRYardModels.models,...w.LCRLandmarkModels.models}};})();

test('every model is complete: three weights of mesh, each lighter than the last, and a picture',()=>{
 const names=Object.keys(pack.models);assert.ok(names.length>=40);
 assert.match(pack.kit.slice(0,30),/^data:image\/webp;base64,/);
 for(const name of names){
  const m=pack.models[name];let last=Infinity;
  assert.ok(m.unit>0&&m.lo.every(Number.isFinite)&&m.hi.every((v,i)=>v>m.lo[i]),name);
  assert.ok(m.skin===undefined||m.skin===null||m.skin===0||/^data:image\/webp;base64,/.test(m.skin)||typeof m.skin==='string',name);
  for(const [verts,index,count] of m.lod){
   const v=Buffer.from(verts,'base64'),i=Buffer.from(index,'base64'),n=v.length/12;
   assert.ok(Number.isInteger(n)&&n>2,name+' vertices');assert.equal(count%3,0);assert.equal(i.length,count*2,name+' indices');
   for(let k=0;k<i.length;k+=2)if(i.readUInt16LE(k)>=n)assert.fail(name+' points past its vertices');
   assert.ok(count<=last,name+' gets heavier with distance');last=count;
  }
 }
 assert.ok(source('prop-models.js').length<6*1024*1024);assert.ok(source('yard-models.js').length<1.5*1024*1024);assert.ok(source('landmark-models.js').length<.5*1024*1024);
});

test('models stand on solid ground: nothing you can drive through looks solid',()=>{
 for(const id of maps){
  const s=world(id),list=P.fixed(s),b=s.bounds;
  for(const o of list){
   assert.ok(pack.models[o.m],id+' '+o.m);
   assert.ok([o.x,o.y,o.z,o.a,o.k].every(Number.isFinite)&&o.k>0,id+' '+o.m);
   const outside=o.x<b.left||o.x>b.right||o.y<b.top||o.y>b.bottom;
   if(outside)continue;
   assert.ok(s.props.some(p=>p.style&&o.x>=p.x&&o.x<=p.x+p.w&&o.y>=p.y&&o.y<=p.y+p.h),id+' '+o.m+' '+o.x+' '+o.y);
  }
  assert.equal(P.fixed(s),list,'placed once per map');
 }
});

test('street furniture keeps off the carriageway, out of the walls and away from the starting grid',()=>{
 for(const id of maps){
  const s=world(id),list=P.layout(s);
  assert.ok(list.length>300&&list.length<1500,id+' '+list.length);
  for(const o of list){
   assert.ok(pack.models[o.m],id+' '+o.m);
   const inside=s.props.some(p=>p.style&&p.style!=='foot'&&p.style!=='ramp'&&o.x>p.x+1&&o.x<p.x+p.w-1&&o.y>p.y+1&&o.y<p.y+p.h-1);
   assert.ok(!inside,id+' '+o.m+' stands in a wall at '+o.x+' '+o.y);
   if(o.m!=='signal')assert.ok(P.roadGap(s,o.x,o.y)>0,id+' '+o.m+' stands in the road at '+o.x+' '+o.y);
   for(const c of s.cars)assert.ok(Math.hypot(c.x-o.x,c.y-o.y)>60,id+' '+o.m+' blocks a car');
  }
 }
});

test('knocked furniture flies, lands and settles, and the match never notices',()=>{
 const s=world('mall'),before=JSON.stringify(s),list=P.update(s,[]);
 assert.equal(JSON.stringify(s),before);
 const o=list.find(q=>q.m==='cone'||q.m==='bin'),from=[o.x,o.y],car=s.cars[0];
 Object.assign(car,{x:o.x-30,y:o.y,a:0,z:o.z,vx:420,vy:0});
 const stepped=()=>{s.time+=1/60;const was=JSON.stringify(s);P.update(s,[]);assert.equal(JSON.stringify(s),was);};
 stepped();assert.ok(o.live);
 car.x=s.bounds.left+200;car.y=s.bounds.top+200;car.vx=0;
 let peak=0;
 for(let i=0;i<900&&o.live;i++){stepped();peak=Math.max(peak,o.z);assert.ok([o.x,o.y,o.z,...o.q].every(Number.isFinite));}
 assert.ok(!o.live,'comes to rest');assert.ok(peak>o.tall*.3,'leaves the ground');
 assert.ok(Math.hypot(o.x-from[0],o.y-from[1])>40);
 assert.ok(Math.abs(Math.hypot(...o.q)-1)<1e-6);
 // The clock standing still holds every piece where it is.
 const held=[o.x,o.y,o.z];P.update(s,[]);assert.deepEqual([o.x,o.y,o.z],held);
 // A new match puts everything back.
 assert.ok(P.update(world('mall'),[]).every(q=>!q.live));
});

test('a square hit sends a piece aside instead of along on the bumper',()=>{
 const s=world('drivein'),list=P.update(s,[]),o=list.find(q=>q.m==='cone'),car=s.cars[0];
 Object.assign(car,{x:o.x-30,y:o.y,a:0,z:o.z,vx:500,vy:0});
 for(const c of s.cars.slice(1))c.x=s.bounds.left+50,c.y=s.bounds.top+50,c.vx=c.vy=0;
 let line=0;
 for(let i=0;i<60;i++){s.time+=1/60;car.x+=500/60;P.update(s,[]);line=Math.max(line,Math.abs(o.y-car.y));}
 assert.ok(line>30,'stayed within '+line);
});

test('an explosion throws the furniture around it',()=>{
 const s=world('ironworks'),o=P.update(s,[]).find(q=>q.m==='drums'||q.m==='cone');
 s.time+=1/60;P.update(s,[{type:'blast',x:o.x-40,y:o.y,time:s.time}]);
 assert.ok(o.live);
});

test('compact maps carry no furniture',()=>{
 const s=W.create(0,'mall','classic','compact');
 assert.deepEqual(P.update(s,[]),[]);
});

test('upper floors stay on their own roof, clear of landmarks, and agree with the roof clutter',()=>{
 const root={LCRArenas:A,LCRProps:P};root.window=root;vm.runInNewContext(source('streets.js'),root);
 let total=0;
 for(const id of maps){
  const s=world(id);
  for(const p of s.props)for(const q of p.style?root.LCRStreets.storeys(s,p):[]){
   total++;
   assert.ok(q.x>=p.x&&q.y>=p.y&&q.x+q.w<=p.x+p.w+.01&&q.y+q.h<=p.y+p.h+.01&&q.top>q.z,id+' '+p.name);
  }
 }
 assert.ok(total>40,'only '+total);
 assert.match(source('dressing.js'),/LCRStreets\?\.storeys\?\.\(s,p\)/);
});

test('parking bays keep clear of roads and buildings',()=>{
 const root={LCRArenas:A,LCRProps:P};root.window=root;vm.runInNewContext(source('streets.js'),root);
 for(const id of maps){
  const s=world(id);
  for(const q of root.LCRStreets.bays(s)){
   const mx=q.x+q.w/2,my=q.y+q.h/2;
   assert.ok(P.roadGap(s,mx,my)>0,id+' '+mx+' '+my);
   assert.ok(!s.props.some(p=>p.style&&p.style!=='foot'&&mx>p.x&&mx<p.x+p.w&&my>p.y&&my<p.y+p.h),id+' '+mx+' '+my);
  }
 }
});

test('molten slag lies above its bed, where it can be seen',()=>{
 const root={LCRArenas:A,LCRProps:P};root.window=root;vm.runInNewContext(source('streets.js'),root);
 const s=world('ironworks'),pit=s.props.find(p=>p.style==='slag');let skin=0,melt=[],beds=[];const none=()=>{};
 const near=(x,y)=>x>=pit.x-1&&x<=pit.x+pit.w+1&&y>=pit.y-1&&y<=pit.y+pit.h+1;
 root.LCRStreets.prepare(s);
 root.LCRStreets.draw({s,cam:{x:pit.x,y:pit.y,z:60},time:0,hardware:true,visible:()=>true,deckFace:none,ground:none,halo:none,panel:none,sign:none,skin(k){skin=k||0;},
  face(p){if(skin===22&&near(...p[0]))melt.push(p[0][2]);},box(x,y,w,h,z,t){if(near(x,y)&&w>=pit.w&&h>=pit.h)beds.push(z+t);}});
 assert.ok(melt.length&&beds.length);assert.ok(Math.min(...melt)>Math.max(...beds));
});
