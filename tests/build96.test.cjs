'use strict';
// Build 96: a general pass over how things look.
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {W,A,source}=require('./game-harness.cjs');
globalThis.LCRArenas??=A;
const P=require('../dist/props.js');
const load=(...files)=>{const root={LCRArenas:A,LCRProps:P};root.window=root;const box=vm.createContext(root);for(const f of files)vm.runInContext(source(f),box);return root;};
const world=id=>W.create(0,id,'classic','full'),models=load('landmark-models.js').LCRLandmarkModels.models;

test('the Bone Run is real bones, and only Fossil Falls has it',()=>{
 for(const {id} of W.ARENAS){
  const s=world(id),list=P.overhead(s);
  assert.equal(P.overhead(s),list,'placed once per map');
  assert.ok(!P.fixed(s).some(o=>o.mesh==='ribcage'),'kept apart from what stands on the ground');
  if(id!=='fossil'){assert.equal(list.length,0,id);continue;}
  const count={};for(const o of list)count[o.m]=(count[o.m]||0)+1;
  assert.deepEqual(count,{'landmark-ribs':5,'landmark-ribfoot':5,'landmark-vertebra':20,'landmark-skull':1});
  for(const o of list){
   assert.ok(models[o.m],o.m);assert.equal(o.mesh,'ribcage','all of it goes when the run falls');
   assert.ok([o.x,o.y,o.z,o.a,o.k,...(o.q||[])].every(Number.isFinite)&&o.k>0,o.m);
   if(o.q)assert.ok(Math.abs(Math.hypot(...o.q)-1)<1e-9,o.m+' is turned, not stretched');
  }
 }
});

test('nothing hangs low enough to look as if a car would hit it',()=>{
 const s=world('fossil');
 for(const o of P.overhead(s)){
  const m=models[o.m],road=A.terrainAt(s,o.x,o.y).z;
  // The ribs come down on both sides of the road, each into its own footing.
  if(o.m==='landmark-ribs'||o.m==='landmark-ribfoot'){
   for(const d of [-1,1]){
    const y=o.y+d*378*o.k;
    assert.ok(s.props.some(p=>p.kind==='wall'&&p.style&&o.x>=p.x&&o.x<=p.x+p.w&&y>=p.y&&y<=p.y+p.h),'footing at '+o.x+' '+y+' stands in a wall');
   }
   continue;
  }
  // The skull hangs furthest, and nose down.
  const reach=Math.max(...m.lo.map(Math.abs),...m.hi.map(Math.abs)),drop=o.m==='landmark-skull'?-m.lo[2]+reach*.24:-m.lo[2];
  assert.ok(o.z-drop*o.k-road>100,o.m+' hangs '+(o.z-drop*o.k-road).toFixed(0)+' over the road');
 }
});

test('shop fronts show the shop until they break',()=>{
 const streets=load('streets.js').LCRStreets,s=world('mall');
 const shops=s.props.filter(p=>p.feature==='breakable'&&(p.visual==='doors'||p.visual==='store'));
 assert.ok(shops.some(p=>p.visual==='doors')&&shops.some(p=>p.visual==='store'));
 s.structures=[];s.bridges=[];s.portals=[];s.hazards=[];s.roads=[];
 function panes(p){
  s.props=[p];let kind=0,glass=0;
  streets.draw({s,cam:{x:p.x+p.w/2,y:p.y-150,z:80},time:s.time,visible:()=>true,hardware:true,skin:k=>{kind=k;},
   face:pts=>{assert.ok(pts.flat().every(Number.isFinite));if(kind===8)glass++;},
   box:()=>{},ground:()=>{},sign:()=>{},halo:()=>{},panel:()=>{}});
  assert.equal(kind,0,'the next thing drawn is not glass');
  return glass;
 }
 for(const p of shops){
  const first=panes(p);assert.ok(first>0,p.visual);
  assert.equal(panes(p),first,'the kept copy has its glass too');
  W.hitProp(s,p,p.hp,1,0);s.time+=5;
  assert.equal(panes(p),0,p.visual+' has no window left once it is down');
 }
});

test('the airliners have windows, and the slats and debris have their settings',()=>{
 const pack=load('airport-models.js').LCRAirportModels,near=pack.models['air-liner'].lod;
 // 66 windows, each a rim and a pane of six triangles or more, only close up.
 assert.ok(near[0][2]/3>near[1][2]/3+66*12);
 const road=source('roadgl.js'),scene=source('scene3d.js');
 assert.match(road,/uniform vec2 vents;/);assert.match(road,/'vents'/);
 assert.match(scene,/function lensSize\(/);
});
