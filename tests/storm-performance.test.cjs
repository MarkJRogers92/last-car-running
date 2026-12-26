'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const fs=require('node:fs'),path=require('node:path');
const D=require('../dist/dynamics.js');
const script=name=>fs.readFileSync(path.join(__dirname,'../dist',name+'.js'),'utf8');
function scene(){
 const root={window:{}};
 vm.runInNewContext(script('scene3d').replace('root.LCR3D={draw};',
  'root.LCR3D={spillContours,scorchMap,effectLevel,look(dir){cam={x:0,y:0,z:45};F=[dir,0];R=[0,dir];sp=0;cp=1;w=1280;cx=640;h=f=720;}};'),root);
 return root.window.LCR3D;
}
test('spill layers keep their geometry through fading and rebuild at a reused replay slot',()=>{
 const {spillContours}=scene(),spill={x:18,y:-9,z:3,r:46,life:4};
 let shape=spillContours(spill,spill.z);
 assert.equal(shape.soot.length,3);assert.equal(shape.fire.length,5);
 for(const ring of [...shape.soot,...shape.fire]){
  assert.equal(ring.length,36);assert.ok(Object.isFrozen(ring));
 }
 spill.life=.2;
 assert.equal(spillContours(spill,spill.z),shape);
 for(const key of ['x','y','z','r']){
  spill[key]+=6;
  const next=spillContours(spill,spill.z);
  assert.notEqual(next,shape);
  assert.deepEqual(next,spillContours({...spill},spill.z));
  shape=next;
 }
 assert.deepEqual(Object.keys(spill),['x','y','z','r','life']);
});
test('reuse concave triangle indices only for immutable contours',()=>{
 const canvas={addEventListener(){},getContext(){return null;}};
 const root={WebGL2RenderingContext:function(){},document:{getElementById:()=>canvas,createElement:()=>canvas}};root.window=root;
 vm.runInNewContext(script('sky')+script('roadgl').replace('root.LCRRoad={','root.LCRRoad={triangleOrder,triangulate,'),root);
 const {triangleOrder,triangulate}=root.LCRRoad;
 const pts=[[0,0,0],[6,0,0],[6,6,0],[3,2,0],[0,6,0]];
 const contour=Object.freeze(pts.map(p=>p.slice()));
 const order=triangleOrder(contour);
 assert.equal(order.length,9);assert.deepEqual(order,triangulate(contour));
 assert.equal(triangleOrder(contour),order);
 assert.deepEqual(triangleOrder(pts),order);
 pts[3][1]=8;
 assert.equal(triangleOrder(pts),null);
});
test('only blasts in the camera view contribute to the shared effects budget',()=>{
 const {effectLevel,scorchMap,look}=scene(),s={time:.9},opts={mode:'playing',dt:1/60};
 const list=Array.from({length:7},(_,i)=>({x:-300+i*10,y:0,z:0,t:.2,power:1}));
 scorchMap.set(s,{list});
 look(1);assert.equal(effectLevel(s,opts),0);
 look(-1);assert.equal(effectLevel(s,opts),2);
 list[0].x=-2000;list[1].y=1200;
 assert.equal(effectLevel(s,opts),1);
 for(const d of list)d.x=-960;
 assert.equal(effectLevel(s,opts),0,'small distant effects keep full particle detail');
 for(const d of list)d.x=-120;
 s.time=2;assert.equal(effectLevel(s,opts),0);
});
test('road bounds retain diagonal shoulders, round ends and bridge priority',()=>{
 const s={arena:'suburbs',roads:[{width:10,pts:[40,40,10,10,10,10,110,10]}]};
 assert.equal(D.surface(s,25,32),'asphalt');
 assert.equal(D.surface(s,25,33),'grass');
 assert.equal(D.surface(s,115,10,{rain:.7}),'wet');
 assert.equal(D.surface(s,115,14),'grass');
 assert.equal(D.surface(s,10,4),'grass');
 s.bridges=[{vertical:true,x:45,y:10,reach:6,r:20}];
 assert.equal(D.surface(s,45,10,{rain:1}),'wood');
});
