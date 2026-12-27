'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const W=require('../dist/world.js'),A=require('../dist/arenas.js');

function library(){
 const root=vm.createContext({LCRArenas:A,LCRHills:require('../dist/hills.js')});
 for(const f of ['landmark-meshes','streets']){
  vm.runInContext(fs.readFileSync(require.resolve('../dist/'+f+'.js'),'utf8'),root);
 }
 return root;
}

function capture(s,cam,group){
 const output={panels:[],polygons:0,boxes:0,halos:0,decks:0,colors:new Map()};
 const face=(pts,col)=>{
  output.polygons++;
  output.colors.set(col,1+(output.colors.get(col)||0));
  if(!pts.every(p=>p.every(Number.isFinite)))throw Error('non-finite vertex');
 };
 return {output,env:{s,cam,group,visible:()=>true,time:s.time,hardware:!!group,
  face,deckFace:()=>output.decks++,box:()=>output.boxes++,ground:()=>{},
  halo:()=>output.halos++,panel:(pts,name)=>output.panels.push(name),
  sign:name=>output.panels.push(name)}};
}

for(const id of ['fossil','drivein','mall','ironworks']){
 test(id+' · preparing the layout decodes every landmark before a drive, including distant exits',()=>{
  const root=library(),streets=root.LCRStreets,s=W.create(0,id,'explore','full');
  const original=JSON.stringify(s),decoded=[];
  root.LCRMeshes=new Proxy(root.LCRMeshes,{get(target,k){decoded.push(k);return target[k];}});
  streets.prepare(s);
  assert.deepEqual(decoded.sort(),s.structures.map(item=>item.mesh).sort());
  const count=decoded.length,groups=[];
  // The complete static scene must be independent of the player's location.
  const group=(x,y,r,emit)=>{assert.ok(Number.isFinite(x+y+r)&&r>0);groups.push([x,y]);emit();};
  const {env,output}=capture(s,null,group);
  streets.draw(env);
  for(const point of [...s.structures,...s.bridges]){
   assert.ok(groups.some(([x,y])=>x===point.x&&y===point.y));
  }
  assert.ok(output.decks>0&&output.boxes>0&&output.halos>0);
  assert.ok(output.panels.some(Boolean));
  assert.ok(!output.panels.includes('RAM THROUGH'),'breakable shutters stay dynamic');
  assert.equal(JSON.stringify(s),original);
  for(const q of s.portals){
   const live=capture(s,{x:q.x,y:q.y,z:72});
   streets.draw(live.env);
   assert.ok(live.output.panels.includes('RAM THROUGH'));
  }
  assert.equal(decoded.length,count,'no mesh decode in a new district');
  const restart=W.create(2,id,'classic','full',1);
  streets.prepare(restart);
  const fresh=capture(restart,null,group);
  streets.draw(fresh.env);
  assert.deepEqual(fresh.output,output,'restarting on a new grid preserves the layout');
  assert.equal(decoded.length,count,'no mesh decode on a new grid');
  const shutter=s.props.find(p=>p.feature==='shutter');
  shutter.broken=true;
  const repeat=capture(s,null,group);
  streets.draw(repeat.env);
  assert.deepEqual(repeat.output,output,'a shattered gate cannot invalidate the fixed scenery');
 });
}

test('Canvas keeps the same trees, window details and signs across the old distance changes',()=>{
 const {LCRStreets:streets}=library();
 for(const [id,style] of [['fossil','pine'],['mall','shop'],['drivein','stone'],['drivein','motel']]){
  const s=W.create(0,id,'explore','full'),wall=s.props.find(p=>p.style===style);
  s.props=[wall];s.structures=[];s.portals=[];s.bridges=[];
  const render=d=>{
   const {env,output}=capture(s,{x:wall.x+wall.w/2,y:wall.y-d,z:70});
   streets.draw(env);
   return output;
  };
  const expected=render(335);
  for(const d of [526,651,960,1191,1420])assert.deepEqual(render(d),expected,style+' at '+d);
 }
});

test('Canvas mall tiles keep positive dimensions and a fixed origin across the expanded bounds',()=>{
 const root=library(),s=W.create(0,'mall','explore','full'),tiles=[];
 root.window=root;root.Wreck=W;root.Wreck=W;
 root.tile=(x,y,w,h,z)=>{if(z===.007)tiles.push([x,y,w,h]);};
 const src=fs.readFileSync(require.resolve('../dist/scene3d.js'),'utf8');
 vm.runInContext(src.replace(/function ground\([^)]*\)\{/,m=>m+'root.tile(x,y,a,b,z);'),root);
 const ctx=new Proxy({},{get:(o,k)=>String(k).startsWith('create')?()=>({addColorStop(){}}):()=>{}});
 const b=s.bounds;
 for(const [x,y] of [[3025,2035],[b.right-55,b.bottom-55],[b.left+126,b.top+165],[b.left+1050,b.top+1120]]){
  tiles.length=0;
  Object.assign(s.cars[0],{x,y});
  root.LCR3D.draw(ctx,s,{w:900,h:520,dt:1/60,mode:'playing'});
  assert.ok(tiles.length>0);
  for(const [u,v,w,h] of tiles){
   assert.ok(w>0&&h>0&&u+w<=b.right&&v+h<=b.bottom,'invalid tile '+[u,v,w,h]);
   assert.equal((u-1-b.left)%55,0);
   assert.equal((v-1-b.top)%55,0);
  }
 }
});

function chase(){
 const root=library();
 root.window=root;root.Wreck=W;
 const script=fs.readFileSync(require.resolve('../dist/scene3d.js'),'utf8');
 vm.runInContext(script.replace('root.LCR3D={draw};','root.LCR3D={draw,obstructs,camera:()=>cam};'),root);
 const ctx=new Proxy({},{get:(_,k)=>String(k).startsWith('create')?()=>({addColorStop(){}}):()=>{}});
 const api=root.LCR3D;
 return {root,api,draw(s){
  api.draw(ctx,s,{w:1420,h:672,dt:1/60,mode:'playing',reduce:true});
  return api.camera();
 }};
}

test('each arena keeps complete side facades and only drops the footprint between lens and car',()=>{
 const {root,api,draw}=chase();
 for(const [id,style] of [['drivein','depot'],['mall','shop'],['fossil','lodge'],['ironworks','foundry']]){
  const s=W.create(2,id,'explore','full'),car=s.cars[0];
  const building=s.props.find(p=>p.style===style&&p.w>170&&p.name);
  const groups=new Set();
  root.LCRStreets.draw(capture(s,null,(x,y,r,emit,owner)=>{groups.add(owner);emit();}).env);
  for(const p of s.props.filter(p=>p.style&&p.kind==='wall'&&!['lake','pool','slag'].includes(p.style))){
   assert.ok(groups.has(p),id+' '+p.style);
  }
  Object.assign(car,{x:building.x+building.w/2,y:building.y+building.h+23,a:0});
  car.z=car.roadZ=A.terrainAt(s,car.x,car.y).z;
  const cam=draw(s);
  assert.equal(api.obstructs(building),false,id);
  const render=()=>{
   const {env,output}=capture({...s,props:[building],bridges:[],structures:[]},cam);
   root.LCRStreets.draw({...env,obstructs:api.obstructs});
   return output.panels;
  };
  assert.ok(render().includes(building.name),id);
  car.a=Math.PI/2;
  draw(s);
  assert.equal(api.obstructs(building),true,id);
  assert.ok(!render().includes(building.name),id);
  assert.equal(api.obstructs({...building,broken:true}),false);
  assert.equal(api.obstructs({...building,x:car.x+40}),false);
 }
});

test('Eastbound bridge lets the van pass under the deck and keeps its own ramp visible above',()=>{
 const {api,draw}=chase(),s=W.create(2,'drivein','explore','full'),car=s.cars[0],b=s.bridges[1];
 Object.assign(car,{x:b.x,y:b.y+130,a:Math.PI/2});
 const before=JSON.stringify(s),cam=draw(s);
 assert.ok(cam.z<b.rise-13&&Math.abs(cam.y-b.y)<b.r);
 assert.equal(JSON.stringify(s),before);
 const ramp=s.props.find(p=>p.bridge===1&&p.x>b.x);
 Object.assign(car,{x:b.x+420,y:b.y,a:0,deck:1,z:A.elevation(b,420),roadZ:A.elevation(b,420)});
 draw(s);
 assert.ok(cam.z>car.z+70);
 assert.equal(api.obstructs(ramp),false);
});

test('a camera outside the perimeter cuts away the local fence section only',()=>{
 const {root,api,draw}=chase();
 const s=W.create(2,'drivein','explore','full'),edges=[];
 const right=s.bounds.right-2;
 const {env}=capture(s,null,(x,y,r,emit,footprint)=>{
  if(footprint?.x===right&&footprint.w===0)edges.push(footprint);
 });
 root.LCRStreets.draw(env);
 assert.ok(edges.length>1);
 const car=s.cars[0];
 for(const edge of edges){
  Object.assign(car,{x:right-38,y:edge.y+edge.h/2,a:Math.PI});
  draw(s);
  assert.deepEqual(edges.filter(api.obstructs),[edge]);
 }
});
