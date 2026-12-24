'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {source,W}=require('./game-harness.cjs');

test('the combat kit has one compact textured mesh for every pickup and physical prop',()=>{
 const window={},code=source('combat-models.js');
 vm.runInNewContext(code,{window});
 const {models}=window.LCRCombatModels;
 const onBase={crown:[30,30,18],fuel:[25,25,31],cargo:[36,36,25],mine:[17,17,7],charge:[18,15,9],decoy:[15,15,16],pump:[27,21,49],barrier:[65,17,41]};
 assert.deepEqual(Object.keys(models).sort(),[...Object.keys(W.supplies),...Object.keys(onBase)].map(k=>'combat-'+k).sort());
 assert.ok(code.length<1.2*1024*1024);
 for(const [name,m] of Object.entries(models)){
  assert.equal(m.lod.length,1);assert.ok(m.unit>0);
  const [[v,i,count]]=m.lod,rows=Buffer.from(v,'base64'),order=Buffer.from(i,'base64');
  assert.equal(rows.length%12,0);assert.equal(order.length,count*2);
  assert.equal(count%3,0);assert.ok(count>300&&count<=3600*3,name);
  for(let j=0;j<count;j++)assert.ok(order.readUInt16LE(j*2)<rows.length/12,name);
  assert.match(m.skin,/^data:image\/webp;base64,UklGR/);
  const kind=name.slice(7),anchored=onBase[kind];
  assert.equal(m.prize,!anchored||kind==='crown');
  if(anchored)assert.deepEqual(Array.from(m.hi,(v,i)=>v-m.lo[i]),anchored);
  assert.equal(m.lo[2],anchored?0:-m.hi[2]);
  if(!anchored)assert.ok(m.hi[2]<=14&&m.hi[0]<=14.5,name);
 }
});

function scene(){
 const calls=[],faces=[],glints=[];
 const gpu={item(...args){calls.push(args);return gpu.loaded;},face(...args){faces.push(args);},body(){},halo(){},shade(){},add(...args){glints.push(args);}};
 const root={Wreck:W};root.window=root;
 const anchor='root.LCR3D={draw};';
 vm.runInNewContext(source('scene3d.js').replace(anchor,anchor+`
  root.show=renderer=>{
   gpu=renderer;F=[1,0];R=[0,1];cp=1;sp=0;f=530;cx=450;cy=270;w=900;h=540;
   cam={x:-120,y:0,z:44,a:0,driverX:0,driverY:0,lift:0,chase:true};
   return {supplyStand,barrel,supplyCrate,crownModel,boostPlume,deployedDevice,weaponPods,fragment,read:()=>labels};
  };`),root);
 return {...root.show(gpu),gpu,calls,faces,glints};
}

test('active supplies switch from drawn symbols to models, with no stale or obstructing items',()=>{
 const {supplyStand,gpu,calls,faces,read,glints}=scene(),s={time:7,props:[],full:true};
 const stand={x:110,y:0,z:3,ready:0,permanent:true};
 for(const kind of Object.keys(W.supplies)){
  const q=Object.freeze({...stand,kind});
  gpu.loaded=false;faces.length=0;supplyStand(q,s,false);
  const full=faces.length;
  gpu.loaded=true;faces.length=0;supplyStand(q,s,false);
  assert.ok(faces.length<full,kind);
  assert.equal(calls.at(-1)[0],kind);assert.ok(calls.at(-1).slice(1).every(Number.isFinite));
 }
 assert.ok(glints.length>0);
 calls.length=glints.length=read().length=0;
 supplyStand({...stand,kind:'weapon',x:-47},s,false);
 assert.equal(read().length,0,'a passed pickup cannot put its name over the roof');
 supplyStand({...stand,kind:'weapon',ready:16},s,false);
 supplyStand({...stand,kind:'weapon',x:900},s,false);
 assert.equal(calls.length,0,'neither refilling nor distant pads need a mesh');
 supplyStand({...stand,kind:'boost'},s,true);
 assert.equal(calls.length,1);assert.equal(calls[0][3],20);assert.equal(glints.length,0);
});

test('fuel, cargo, crown and exhaust stay anchored as their owners move and break',()=>{
 const {gpu,calls,barrel,supplyCrate,supplyStand,crownModel,boostPlume,glints}=scene();
 gpu.loaded=true;
 const p=Object.freeze({x:115,y:-14,w:28,h:28,baseZ:36});
 barrel(p,[]);barrel({...p,broken:true},[]);
 assert.equal(calls.length,1);assert.deepEqual(calls[0].slice(0,4),['fuel',129,0,36]);
 supplyCrate({...p,w:36,h:36,drop:'seeker'},[]);
 assert.deepEqual(calls.at(-1).slice(0,4),['cargo',133,4,36]);
 assert.equal(calls.at(-1).at(-1),W.supplies.seeker.color);
 supplyStand({x:80,y:10,z:36,cargo:true,kind:'rail',ready:8},{time:6,props:[],full:true},false);
 assert.deepEqual(calls.at(-1).slice(0,4),['cargo',80,10,122]);
 const angle=.25,c=Math.cos(angle),s=Math.sin(angle),tr=(x,y,z)=>[x*c-z*s,y,x*s+z*c+42];
 crownModel(tr,30,2,35,16,true);
 const [name,x,y,z,,scale,q]=calls.at(-1);
 assert.equal(name,'crown');assert.equal(scale,.5);
 assert.deepEqual([x,y,z],tr(-35*.42,0,32+.5*Math.sin(5.4)));
 assert.ok(Math.abs(Math.hypot(...q)-1)<1e-8);
 assert.ok(Math.abs(2*(q[0]*q[2]+q[1]*q[3])+s)<1e-8,'roof normal');
 const car=Object.freeze({a:.3,vx:300,vy:-14});
 const plume=t=>{glints.length=0;boostPlume(tr,car,null,35,16,1,'#ff4455',t,true);return JSON.stringify(glints);};
 assert.equal(plume(0),plume(3),'a reduced-motion flame holds still');
});

test('deployed devices use the road height and remain visible without the optional models',()=>{
 const {gpu,calls,faces,deployedDevice,read}=scene(),s={time:2,props:[]};
 const device=Object.freeze({x:85,y:0,z:60,owner:0});
 for(const kind of ['mine','charge','decoy']){
  gpu.loaded=true;faces.length=0;
  deployedDevice(device,kind,s,true,false);
  assert.deepEqual(calls.at(-1).slice(0,4),[kind,85,0,60]);
  const count=faces.length;
  gpu.loaded=false;faces.length=0;
  deployedDevice(device,kind,s,true,false);
  assert.ok(faces.length>count,kind);
  assert.ok(faces.every(([pts])=>pts.every(p=>p[2]>=60)));
 }
 assert.ok(read().some(q=>Object.values(q).includes('C4 ARMED')));
 const attempts=calls.length;
 deployedDevice({...device,x:740},'mine',s,false,false);
 assert.equal(calls.length,attempts,'distant traps use the light geometry');
});

test('weapon mounts show remaining ammo, an empty armed cradle and motion-safe recoil',()=>{
 const {weaponPods,faces,glints}=scene();
 function draw(c,still=false){
  faces.length=glints.length=0;
  weaponPods(Object.freeze({id:0,type:0,...c}),2,still,true,16,(...p)=>p,()=>{});
  assert.ok(faces.length&&faces.every(([pts])=>pts.flat().every(Number.isFinite)));
  return faces.slice();
 }
 const remote={equipped:'remote',remote:3},loaded=draw(remote);
 const armed=draw({...remote,armedRemote:1,remote:0});
 assert.ok(loaded.length>armed.length,'deploying removes the charge from its cradle');
 assert.equal(armed.filter(([,c])=>c==='#ffe390').length,8,'both rails show the armed trigger');
 assert.equal(loaded.filter(([,c])=>c==='#545260').length,4,'half magazine');
 const scatter={equipped:'scatter',scatter:8},firing={...scatter,visualFire:2.04};
 const rest=draw(scatter);
 assert.deepEqual(draw(firing,true),rest);
 assert.equal(glints.length,0);
 const shot=draw(firing);
 assert.ok(glints.length>0);
 assert.notDeepEqual(shot[0][0],rest[0][0]);
});

test('roadside models and chain link panels follow the impact time, including rewinds',()=>{
 const root={};
 vm.runInNewContext(source('streets.js'),root);
 const map=W.create(0,'mall','classic','full');
 function prop(kind){
  return Object.freeze({...map.props.find(p=>p.visual===kind),broken:true,brokenAt:2,baseZ:60});
 }
 function view(p,time,quiet=false,range=180){
  const calls=[],faces=[],noop=()=>{};
  const s={time,props:[p],structures:[],portals:[]};
  root.LCRStreets.draw({s,time,quiet,hardware:true,cam:{x:p.x,y:p.y-range,z:95},
   visible:()=>true,halo:noop,panel:noop,sign:noop,face:(pts,col)=>faces.push({pts,col}),
   item(...args){calls.push(args);return true;}});
  return {calls,faces};
 }
 const barrier=prop('barrier'),pump=prop('pump'),fence=prop('fence');
 const tilt=(t,quiet)=>view(barrier,t,quiet).calls[0][6];
 const half=tilt(2.3);
 assert.ok(Math.abs(Math.hypot(...half)-1)<1e-8);
 assert.ok(half[0]>0&&half[0]<tilt(3)[0]);
 assert.deepEqual(tilt(2.1,true),tilt(3));
 assert.equal(tilt(1)[0],0);
 assert.equal(view(pump,3).calls.length,0);
 assert.equal(view(pump,1).calls[0][0],'pump');
 const high=t=>Math.max(...view(fence,t).faces.flatMap(q=>q.pts.map(p=>p[2])));
 assert.ok(high(1)>high(2.38)&&high(2.38)>high(3));
 assert.ok(view(fence,1).faces.length>view(fence,1,false,700).faces.length);
 assert.ok(view(fence,3).faces.every(q=>q.pts.every(p=>p[2]>=60)));
});

test('an elevated impact keeps the burst and every fragment above the upper road',()=>{
 const s=W.create(0,'mall','classic','full'),{fragment,faces}=scene();
 for(const [visual,material] of [['barrier','barrier'],['pump','fuel']]){
  const p={...s.props.find(p=>p.visual===visual),baseZ:60};
  s.crumbs.length=faces.length=0;
  W.hitProp(s,p,150,1,1);
  assert.equal(s.events.at(-1).z,60);
  assert.ok(s.crumbs.length>0);
  for(const c of s.crumbs){
   assert.equal(c.baseZ,60);assert.equal(c.material,material);
   fragment(c,60.4,['#fff','#eee'],false);
  }
  assert.ok(faces.length&&faces.every(([pts])=>pts.every(p=>p.every(Number.isFinite)&&p[2]>=60)));
 }
});
