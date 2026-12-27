'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {W,A,setup,source}=require('./game-harness.cjs');
const root={LCRArenas:A};
vm.runInNewContext(source('streets.js'),root);
const streets=root.LCRStreets;

test('facade light and shade fall off on the pavement and never consume a world seed',()=>{
 const s={bounds:{left:-64,top:-64,width:512,height:512},props:[{x:160,y:160,w:64,h:64,kind:'wall',style:'record'}],structures:[]};
 const image=streets.spill(s,256);
 const at=d=>image.slice(4*(128*256+144+d/2),4*(128*256+144+d/2)+4);
 const power=d=>at(d)[0]+at(d)[1]+at(d)[2];
 assert.ok(power(2)>power(50)&&power(50)>power(142)&&power(142)>0);
 assert.ok(at(2)[3]>at(20)[3]&&at(20)[3]>0&&at(40)[3]===0);
 assert.equal(power(198),0);
 for(const {id} of W.ARENAS){
  const world=W.create(0,id,'classic','full'),before=JSON.stringify(world);
  const a=streets.spill(world,96),b=streets.spill(world,96);
  assert.equal(a.length,96*96*4);
  assert.ok(a.some((v,i)=>i%4!==3&&v>35),id);
  assert.deepEqual(a,b,id);
  assert.equal(JSON.stringify(world),before,id);
 }
});

test('a rejected shadow buffer is retried at full size on the next map and then reused',()=>{
 const src=source('roadgl.js'),sizes=[];
 const setup=src.slice(src.indexOf('function staticLighting()'),src.indexOf('let lastBoard;'));
 for(const coarse of [false,true]){
  const edge=coarse?1024:2048;
  let ready=true;
  const gl=new Proxy({
   DEPTH_COMPONENT16:33189,FRAMEBUFFER_COMPLETE:36053,
   checkFramebufferStatus(){return ready?this.FRAMEBUFFER_COMPLETE:36061;},
   texImage2D(target,level,format,width){if(format===this.DEPTH_COMPONENT16)sizes.push(width);}
  },{get:(obj,k)=>obj[k]??(()=>{})});
  const light=vm.runInNewContext(setup+';staticLighting()',{
   gl,root:{matchMedia:()=>({matches:coarse}),LCRStreets:{spill(){}}},
   program:()=>({}),castVS:'',castFS:'',venueIndex:()=>0,moodOf:()=>({key:[0,0,1]}),blocks:{},ranges:[]
  });
  for(ready of [true,false,true,true])light.bake({bounds:{left:0,top:0,width:512,height:512}});
  assert.deepEqual(sizes.splice(0),[1,edge,1,edge]);
 }
});

function environment(s){
 const noop=()=>{};
 return {s,cam:{x:0,y:0,z:40},visible:()=>true,hardware:true,time:0,face:noop,deckFace:noop,
  box:noop,ground:noop,halo:noop,sign:noop,panel:noop};
}
test('signs, doors and windows move with a building on Hillcrest and the raised boardwalk',()=>{
 for(const [id,name] of [['suburbs','CUL-DE-SAC'],['pier','EAST PIER LOCK']]){
  const s=W.create(0,id,'classic','full'),p=s.props.find(q=>q.name===name);
  assert.ok(p.baseZ>0);
  function front(){
   const panels=[],windows=[],env=environment(s);
   let glass=false;
   env.group=(x,y,r,emit,owner)=>{if(owner===p)emit();};
   env.skin=kind=>{glass=kind===9;};
   env.panel=(pts,label)=>{if(label===name)panels.push(...pts.map(q=>q[2]));};
   env.face=pts=>{if(glass)windows.push(...pts.map(q=>q[2]));};
   streets.draw(env);
   assert.ok(panels.length>0&&windows.length>0,name);
   return [...panels,...windows];
  }
  const raised=front(),lift=p.baseZ;
  p.baseZ=0;
  assert.deepEqual(raised.map(z=>Math.round((z-lift)*100)),front().map(z=>Math.round(z*100)),name);
 }
});

test('mill plumes emerge from actual chimney openings and disappear with the owning block',()=>{
 const s=W.create(0,'ironworks','classic','full'),env=environment(s);
 const tops=[],plumes=[];
 env.group=(x,y,r,emit,owner)=>{if(['smelter','foundry'].includes(owner?.style))emit();};
 env.face=pts=>{
  if(pts.length!==10||!pts.every(q=>q[2]===pts[0][2]))return;
  tops.push([0,1,2].map(i=>pts.reduce((sum,q)=>sum+q[i]/pts.length,0)));
 };
 streets.draw(env);
 const live={...environment(s),steam:(...point)=>plumes.push(point)};
 streets.draw(live);
 assert.ok(plumes.length>=3);
 for(const [x,y,z] of plumes)assert.ok(tops.some(([u,v,h])=>Math.hypot(x-u,y-v)<.01&&z>=h&&z-h<14));
 plumes.length=0;
 streets.draw({...live,quiet:true});streets.draw({...live,obstructs:()=>true});
 assert.equal(plumes.length,0);
});

test('weather stays in world space between frames and lighter effects reduce the particle count',()=>{
 const window={};
 const expose=`root.LCR3D={sample(arena,time,x,calm){
  const drops=[];
  gpu={add:(pts,col,a)=>drops.push({tip:pts[1],alpha:a})};
  F=[1,0];R=[0,1];w=1200;h=720;f=680;cp=1;sp=0;cam={x,y:0,z:68};
  weather({arena,time},{vx:0,vy:0},0,calm,false);return drops;
 },stormFlash};`;
 vm.runInNewContext(source('scene3d.js').replace('root.LCR3D={draw};',expose),{window});
 const {sample,stormFlash}=window.LCR3D;
 for(const {id} of W.ARENAS){
  const initial=sample(id,3,10,false),next=sample(id,3+1/120,10,false);
  const changedView=sample(id,3,11,false);
  assert.ok(initial.length>4&&sample(id,3,10,true).length<initial.length,id);
  assert.deepEqual(initial,sample(id,3,10,false));
  for(const e of initial)assert.ok(e.tip.every(Number.isFinite)&&e.alpha>0&&e.alpha<=1);
  // Particles entering and leaving the side of the lens need not match.
  const common=(list,d)=>initial.filter(e=>list.some(n=>Math.hypot(...e.tip.map((x,i)=>x-n.tip[i]))<d)).length;
  assert.ok(common(next,2)>.76*initial.length,id+' jumped in one frame');
  assert.ok(common(changedView,.01)>.76*initial.length,id+' moved with the lens');
  assert.equal(stormFlash({arena:id,time:.20},'playing',true),0);
 }
});

test('each live weapon, charged Breaker and Remote detonator has a distinct HUD silhouette',()=>{
 const q=setup();q.go();q.run('start();skipIntro()');
 const shapes=new Set();
 function read(code){
  q.run('(()=>{const p=state.cars[0];'+code+';updateWeapon(p)})()');
  const d=q.id('weaponMark').getAttribute('d');
  assert.ok(d&&d.startsWith('M'));assert.ok(!shapes.has(d),q.id('ammo').textContent);shapes.add(d);
 }
 read("p.equipped='standard'");
 for(const gun of W.rack.slice(1))read('W.pickup(p,'+JSON.stringify(gun)+')');
 read("p.equipped='remote';p.armedRemote=1;p.breaker=true");
 assert.equal(q.id('ammo').textContent,'DETONATE!');
 read('p.armedRemote=0');
 assert.equal(q.id('ammo').textContent,'BREAKER ×1');
 assert.equal(shapes.size,W.rack.length+2);
});
