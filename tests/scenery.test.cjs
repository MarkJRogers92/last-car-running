'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const W=require('../dist/world.js'),A=require('../dist/arenas.js');

function library(){
 const root=vm.createContext({LCRArenas:A});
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
 root.window=root;root.Wreck=W;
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
