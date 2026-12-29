'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const W=require('../dist/world.js');
const source=fs.readFileSync(require.resolve('../dist/scene3d.js'),'utf8');
function context(poses=[]){
 const gradient={addColorStop(){}};
 const ctx=new Proxy({},{get:(_o,k)=>String(k).startsWith('create')?()=>gradient:()=>{}});
 const gpu=new Proxy({films:()=>false,finish(){},car(_type,pose){poses.push(pose);return null;}},{get:(o,k)=>o[k]??(()=>{})});
 const root={LCRRoad:{begin:()=>gpu},LCRCars:[],LCRArenas:W.ARENAS,document:{},console};
 root.window=root;vm.runInNewContext(source,root);return {api:root.LCR3D,ctx};
}
test('render poses expose independent suspension and progressive damage without changing the car',()=>{
 const poses=[],v=context(poses),s=W.create(0,'mall','classic','compact'),c=s.cars[0];
 c.metal={lamps:2,roof:.3,dents:[{x:.6,y:-.4,depth:.8}]};c.highBeam=true;
 const before=JSON.stringify(s);
 v.api.draw(v.ctx,s,{w:960,h:540,dt:1/60,mode:'playing'});
 assert.equal(JSON.stringify(s),before);
 const p=poses.find(q=>q.alive);assert.ok(p);assert.equal(p.wheels.length,12);assert.equal(p.dents.length,32);
 assert.ok(Math.abs(p.dents[0]-.6)<1e-6&&Math.abs(p.dents[1]+.4)<1e-6&&Math.abs(p.dents[2]-.8)<1e-6);assert.equal(p.dents[3],0);assert.equal(p.roof,.3);assert.equal(p.lamps,2);assert.equal(p.highBeam,true);
});
test('rain, fog, sinking and persistent hull rendering remain render-only',()=>{
 const poses=[],v=context(poses),s=W.create(0,'pier','classic','compact');
 s.pickups=[];
 s.weather={wet:.8,rain:.6,fog:.45,storm:.2,lightning:.9};
 const sunk=s.cars[1];sunk.sunk=true;sunk.sunkAt=0;
 s.hulks=[{id:2,type:3,x:680,y:445,z:0,roadZ:0,a:0,vx:0,vy:0,born:0,hp:0,maxHp:100,metal:{roof:.2,lamps:1}}];
 const before=JSON.stringify(s);
 v.api.draw(v.ctx,s,{w:960,h:540,dt:1/60,mode:'playing'});
 assert.equal(JSON.stringify(s),before);assert.ok(poses.some(p=>!p.alive));assert.ok(poses.some(p=>p.alive),'a respawned driver with the same ID remains visible beside its hulk');
});
test('metal impacts create bounded render-only sparks, glass and seat fragments',()=>{
 const injected=source.replace('root.LCR3D={draw};','root.LCR3D={draw,damageFragments};'),root={};root.window=root;vm.runInNewContext(injected,root);
 const s={time:2,cars:[{id:1,type:2,x:40,y:70,z:0,roadZ:0,a:.4,hp:20,maxHp:100,metal:{impacts:1,glass:.7,door:.5,hood:.8,doorSide:-1}}]};
 const before=JSON.stringify(s),parts=root.LCR3D.damageFragments(s);
 assert.deepEqual(Array.from(parts,p=>p.kind),['spark','spark','spark',...Array(9).fill('glass'),'seat','seat']);
 root.LCR3D.damageFragments(s);assert.equal(root.LCR3D.damageFragments(s).length,14,'the same collision is not emitted twice');
 assert.equal(JSON.stringify(s),before);
});
test('wheel suspension and oil trail track terrain and damage independently',()=>{
 const injected=source.replace('root.LCR3D={draw};','root.LCR3D={draw,roadMotion,chassis,stormFlash};'),root={LCRArenas:{terrainAt:(_s,x)=>({z:x>0?12:0})},LCRCars:[{lo:[-30,-16],hi:[30,16],axles:[-20,20]}]};
 root.window=root;vm.runInNewContext(injected,root);
 const c={id:0,type:0,x:0,y:0,a:0,vx:100,vy:0,hp:20,maxHp:100,roadZ:0,deck:-1,metal:{hood:.7,impacts:1}},s={cars:[c],props:[],time:0,full:true,hills:[],bridges:[]};
 root.LCR3D.roadMotion(s,false,false);s.time=1/60;root.LCR3D.roadMotion(s,false,false);
 const wheels=root.LCR3D.chassis.get(c).wheelZ;
 assert.equal(wheels.length,4);assert.ok(wheels.every(n=>Number.isFinite(n)&&Math.abs(n)<=7));
 assert.ok(wheels[0]<wheels[2]&&wheels[1]<wheels[3],'front springs rise independently over higher terrain');
 assert.ok(root.LCR3D.chassis.get(c).oilTrail.length>0,'a damaged low-armor car leaves a render-only oil trail');
 assert.equal(root.LCR3D.stormFlash({arena:'mall',time:.15,weather:{lightning:0}},'playing',false),0,'a supplied clear-weather state suppresses the old scheduled flash');
});
