'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const W=require('../dist/world.js'),A=require('../dist/arenas.js');
const maps={fossil:'bone',drivein:'screen',mall:'doors',ironworks:'machine'};
const pieces=s=>s.props.filter(p=>p.feature==='breakable'||p.feature==='pump');
for(const [map,landmark] of Object.entries(maps)){
 test(map+' · destructibles cover the map and leave starts and supplies clear',()=>{
  const s=W.create(0,map,'classic','full'),all=pieces(s);
  assert.equal(all.length,14);
  for(const visual of [landmark,'fence','barrier','sign','store','pump'])
   assert.ok(all.some(p=>p.visual===visual),visual);
  for(const p of all){
   assert.ok(Math.min(p.w,p.h)>=30,'thickness for 30 Hz shots');
   for(const line of s.starts)for(const [x,y] of line)
    assert.ok(A.boxDistance(x,y,p)>40,'starting grid clearance');
   for(const q of s.pickups)assert.ok(A.boxDistance(q.x,q.y,p)>=34,'pickup clearance');
   for(const q of s.props)if(q!==p)
    assert.ok(p.x>=q.x+q.w||p.x+p.w<=q.x||p.y>=q.y+q.h||p.y+p.h<=q.y,'overlapping scenery');
  }
  assert.deepEqual(pieces(W.create(0,map,'classic','full')).map(p=>[p.x,p.y,p.visual]),
   all.map(p=>[p.x,p.y,p.visual]),'fresh round restores the layout');
 });
 test(map+' · projectiles break panels and pumps detonate only once',()=>{
  const s=W.create(0,map,'classic','full'),p=pieces(s).find(p=>p.visual===landmark);
  s.shots=[{x:p.x+p.w/2,y:p.y-16,z:p.baseZ||0,vx:0,vy:680,life:1,owner:0,breaker:true,bounces:0}];
  W.step(s,{},1/30);
  assert.equal(p.broken,true);assert.ok(Number.isFinite(p.brokenAt));
  const pump=pieces(s).find(p=>p.visual==='pump');let blasts=0;
  W.hitProp(s,pump,pump.hp,1,0,()=>blasts++);
  W.hitProp(s,pump,100,1,0,()=>blasts++);
  assert.equal(blasts,1);assert.equal(pump.broken,true);
 });
}
test('landmark pieces fall over time and remain outside the baked scenery',()=>{
 const root=vm.createContext({LCRArenas:A});
 for(const f of ['landmark-meshes','streets'])
  vm.runInContext(fs.readFileSync(require.resolve('../dist/'+f+'.js'),'utf8'),root);
 const s=W.create(0,'fossil','classic','full'),p=pieces(s).find(p=>p.visual==='bone');
 s.props=[p];s.structures=[];s.bridges=[];s.portals=[];s.hazards=[];s.roads=[];
 function draw(group){
  const points=[];
  root.LCRStreets.draw({s,cam:{x:p.x,y:p.y-100,z:80},time:s.time,hardware:!!group,group,
   visible:()=>true,face:(pts,color)=>{if(color==='#dfc595')points.push(pts.map(a=>Array.from(a)));},
   box:()=>{},ground:()=>{},sign:()=>{},halo:()=>{},panel:()=>{}});
  return points;
 }
 assert.deepEqual(draw((x,y,r,emit)=>emit()),[],'never baked');
 const standing=draw();assert.ok(standing.length);
 W.hitProp(s,p,p.hp,1,0);s.time+=.4;const falling=draw();s.time+=1;const fallen=draw();
 assert.ok(falling.length&&fallen.length);
 assert.notDeepEqual(standing,falling);assert.notDeepEqual(falling,fallen);
 for(const shape of [...standing,...falling,...fallen])assert.ok(shape.flat().every(Number.isFinite));
});
