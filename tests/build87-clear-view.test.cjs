'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {W,A,source}=require('./game-harness.cjs');
globalThis.LCRArenas??=A;
const P=require('../dist/props.js');
const load=(...files)=>{const root={LCRArenas:A,LCRProps:P};root.window=root;const box=vm.createContext(root);for(const f of files)vm.runInContext(source(f),box);return root;};
const streets=load('streets.js').LCRStreets;

test('trim that hangs out from a roof is known by venue, and small or special buildings have none',()=>{
 const big={name:'Mill',x:0,y:0,w:300,h:200,height:180,kind:'wall'};
 const [depth,z]=streets.overhang('ironworks',{...big,style:'foundry'});
 assert.ok(depth>20&&z>0&&z<180);
 assert.equal(streets.overhang('ironworks',{...big,style:'foundry',w:120,h:120}),null);
 assert.equal(streets.overhang('ironworks',{...big,style:'foundry',name:''}),null);
 assert.equal(streets.overhang('ironworks',{...big,style:'foundry',feature:'barrel'}),null);
 for(const {id} of W.ARENAS)for(const p of W.create(0,id,'classic','full').props){
  const q=streets.overhang(id,p);
  if(q)assert.ok(q.every(Number.isFinite)&&q[0]>0&&q[1]>(p.baseZ||0),id+' '+p.name);
 }
});

test('a hanging gallery between the lens and the car fades, one behind the car does not',()=>{
 const root={LCRArenas:A,LCRStreets:streets};root.window=root;vm.createContext(root);
 vm.runInContext(source('scene3d.js').replace('root.LCR3D={draw};','root.LCR3D={draw,obstructs,camera:()=>cam};'),root);
 const g=new Proxy({},{get:(_o,k)=>String(k).startsWith('create')?()=>({addColorStop(){}}):()=>{}});
 const s=W.create(0,'ironworks','classic','full'),car=s.cars[0],api=root.LCR3D;
 api.draw(g,s,{w:1280,h:720,dt:1/60,mode:'playing'});
 const c=api.camera(),dx=car.x-c.x,dy=car.y-c.y,d=Math.hypot(dx,dy);
 // Beside the line of sight by less than the gallery's depth, more than the wall's own margin.
 const x=c.x+dx*.25,y=c.y+dy*.25,side=Math.abs(dx)>Math.abs(dy);
 const mill=gap=>side?{x:x-150,y:y+gap,w:300,h:200}:{x:x+gap,y:y-150,w:200,h:300};
 const rest={name:'Mill',kind:'wall',style:'foundry',height:c.z+60};
 assert.ok(d>0);
 assert.equal(api.obstructs({...mill(18),...rest}),true);
 assert.equal(api.obstructs({...mill(18),...rest,name:''}),false,'a bare wall there is clear of the view');
 assert.equal(api.obstructs({...mill(60),...rest}),false);
});

test('wreckage remembers whose paint it wears, and the match plays out the same',()=>{
 const s=W.create(0,'mall','classic','full');
 for(let i=0;i<1800&&!s.crumbs.some(p=>p.from);i++)W.step(s,{up:true},1/60);
 const bits=s.crumbs.filter(p=>p.from);
 assert.ok(bits.length);
 for(const b of bits){assert.equal(b.material,'panel');assert.ok(s.cars.some(c=>c.id===b.from));}
});

test('the skinned T. rex stands exactly where the plain one does, and only there',()=>{
 for(const {id} of W.ARENAS){
  const s=W.create(0,id,'classic','full'),plain=s.structures.filter(q=>q.mesh==='rex'),fine=P.fixed(s).filter(o=>o.m==='landmark-rex');
  assert.equal(fine.length,plain.length,id);assert.equal(plain.length,id==='fossil'?1:0,id);
  plain.forEach((q,i)=>assert.deepEqual([fine[i].x,fine[i].y,fine[i].z,fine[i].a,fine[i].k*P.FINE.rex],[q.x,q.y,q.z,q.angle,q.size]));
 }
 const rex=load('landmark-meshes.js','landmark-models.js'),v=rex.LCRMeshes.rex.v,m=rex.LCRLandmarkModels.models['landmark-rex'];
 for(let k=0;k<3;k++){
  const at=v.filter((_,i)=>i%3===k),size=P.FINE.rex/1000;
  assert.ok(Math.abs(Math.min(...at)*size-m.lo[k])<6&&Math.abs(Math.max(...at)*size-m.hi[k])<6,'axis '+k);
 }
});

test('sharper reflections give way to the plain mirror when frames run late',()=>{
 const src=source('roadgl.js');
 assert.match(src,/wetSmooth=wetMost>1&&scale===1;/);
 assert.match(src,/if\(wetSmooth&&gl\.checkFramebufferStatus\(gl\.FRAMEBUFFER\)!==gl\.FRAMEBUFFER_COMPLETE\)wetSmooth=false;/);
});
