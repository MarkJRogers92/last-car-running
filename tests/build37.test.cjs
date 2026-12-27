'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {source,carSource,W}=require('./game-harness.cjs');

const cars=(()=>{const ctx={window:{}};vm.runInNewContext(carSource(),ctx);return ctx.window.LCRCars;})();
const LENGTH=[29,37,33,25,35,38,38,38,34,36,39];

// The drawing function on its own, with a chosen damage state and renderer.
function modelRunner(){
 const root={Wreck:W};root.window=root;
 const anchor='root.LCR3D={draw};',code=source('scene3d.js');
 assert.ok(code.includes(anchor));
 vm.runInNewContext(code.replace(anchor,anchor+`
  root.drawCar=(c,at,renderer)=>{
   cam=at;gpu=renderer;fullMap=true;F=[1,0];R=[0,1];
   chassis.set(c,{time:0,stage:0,travel:0,heading:c.a,steer:.2,spin:1,pitch:.02,lean:.04,bob:0,z:0,land:-1,axle:null,brakes:true});
   model(c,2,[],false,true,false,false,true);
  };`),root);
 return root.drawCar;
}

test('sky, surfaces, dressing and car models load before the scene that draws them',()=>{
 const html=source('index.html'),at=f=>html.indexOf('src="'+f+'.js?v=');
 assert.match(html,/BUILD 95/);
 const order=['arenas','world','sky','materials','effects','roadgl','landmarks','landmark-meshes','streets','dressing','scene3d','sound','atlas','sprint','game'].map(at);
 assert.ok(order.every(i=>i>0));
 assert.deepEqual(order,[...order].sort((a,b)=>a-b));
});

test('eleven complete car models fit their collision size and stay inside the download budget',()=>{
 assert.equal(cars.length,W.GARAGE.length);
 // Six cars had 7 MB between them. Eleven keep the same allowance each.
 assert.ok(carSource().length<cars.length*7/6*1024*1024);
 for(const [i,car] of cars.entries())assert.ok(JSON.stringify(car).length<7/6*1024*1024,W.GARAGE[i].name+' download');
 for(const [i,car] of cars.entries()){
  for(const part of ['body','wheel']){
   const [data,order,count]=car[part],verts=Buffer.from(data,'base64'),index=Buffer.from(order,'base64');
   assert.equal(verts.length%12,0);assert.equal(index.length,count*2);assert.equal(count%3,0);
   assert.ok(count/3<(part==='body'?9500:1700));
   let top=0;for(let k=0;k<index.length;k+=2)top=Math.max(top,index.readUInt16LE(k));
   assert.equal(top,verts.length/12-1);
   if(part==='body')for(let k=0;k<verts.length;k+=12){
    const [x,y,z]=[0,2,4].map(o=>verts.readInt16LE(k+o)/400);
    assert.ok(Math.abs(x)<LENGTH[i]+10&&Math.abs(y)<24&&z>-1&&z<46,W.GARAGE[i].name+' '+[x,y,z]);
   }
  }
  for(const kind of ['color','normal','mask'])assert.match(car[kind].slice(0,40),/^data:image\/(webp|jpeg);base64,/);
  assert.ok(car.radius>5&&car.radius<10&&car.axles[0]<0&&car.axles[1]>0);
 }
});

test('a ready car model replaces the panels, keeps plates and damage parts, and never edits the car',()=>{
 const draw=modelRunner();
 for(let type=0;type<W.GARAGE.length;type++)for(const fraction of [1,.56,.21,.1,0]){
  const c=W.create(type,'suburbs','explore','full').cars[0];
  Object.assign(c,{x:0,y:0,z:0,a:.3,hp:0,paint:'#2f9bff'});c.hp=c.maxHp*fraction;
  const snapshot=JSON.stringify(c),seen=[];let plate=null,faces=0;
  const base={body(){},halo(p){assert.ok(p.every(Number.isFinite));},add(){},panel(p,id){assert.ok(p.flat().every(Number.isFinite));plate=id;},
   face(p){assert.ok(p.flat().every(Number.isFinite));faces++;}};
  draw(c,{x:-120,y:20,z:70},{...base,car(kind,o){seen.push([kind,o]);return cars[kind];}});
  const detailed=faces;
  assert.equal(JSON.stringify(c),snapshot);
  assert.equal(seen.length,1);assert.equal(seen[0][0],type);
  const o=seen[0][1];
  for(const list of [o.body,o.road,o.coat,o.dent,o.push,o.door])assert.ok(list.every(Number.isFinite));
  assert.equal(o.body.length,12);assert.equal(o.alive,fraction>0);assert.equal(o.steer,.2);
  assert.equal(o.torn!==0,o.stage>=2);assert.equal(o.dent[2]!==0,o.stage>=2);
  assert.equal(plate,o.stage<3?type:null);
  if(fraction===1)assert.deepEqual(Array.from(o.coat,v=>Math.round(v*255)),[47,155,255]);
  // Until the pictures are ready, or without them, the drawn car returns.
  faces=0;draw(c,{x:-120,y:20,z:70},{...base,car(){return null;}});
  assert.ok(faces>detailed+40,W.GARAGE[type].name+' fallback');
 }
});

test('named rivals keep their fittings on both the new and the drawn bodies',()=>{
 const draw=modelRunner();
 for(const [type,name] of [[1,'THE IMPOUND'],[2,'THE SAMPLER'],[3,'THE SURVEYOR'],[5,'BULKHEAD']])for(const ready of [true,false]){
  const count=rival=>{
   const c=W.create(type,'suburbs','explore','full').cars[0];let faces=0;
   Object.assign(c,{x:0,y:0,z:0,a:.3,shield:0},rival?{rivalName:rival}:{});
   const snapshot=JSON.stringify(c);
   draw(c,{x:-120,y:20,z:70},{body(){},halo(){},add(){},panel(){},car(kind){return ready?cars[kind]:null;},
    face(p){assert.ok(p.flat().every(Number.isFinite));faces++;}});
   assert.equal(JSON.stringify(c),snapshot);
   return faces;
  };
  assert.ok(count(name)>count(''),name+(ready?' new':' drawn'));
 }
});

test('dedicated boss bodies stay separate and Tidebreaker mounts equipment on its wagon',()=>{
 const code=source('scene3d.js');
 assert.match(code,/const BOSS_KITS=\{warden:'bossWarden',surveyor:'bossSurveyor',kiln:'bossKiln'\}/);
 assert.match(code,/const ride=BOSS_KITS\[c\.bossKind\]\?null:gpu\?\.car\?\.\(/);
 assert.match(code,/if\(c\.bossKind==='tide'&&c\.hp>0\)/);
 assert.match(code,/if\(\(whole\|\|c\.bossKind==='tide'\)&&c\.hp>0\)bossGlow/);
});

// Records the static scenery of a map, with or without the optional dressing.
function scenery(id,dressed=true){
 const root={LCRArenas:require('../dist/arenas.js'),LCRHills:require('../dist/hills.js')};root.window=root;const box=vm.createContext(root);
 for(const f of ['landmark-meshes','streets',...(dressed?['dressing']:[])])vm.runInContext(source(f+'.js'),box);
 const s=W.create(0,id,'explore','full'),before=JSON.stringify(s),seen={triangles:0,groups:0,skins:new Set()};
 const finite=p=>{if(!p.flat(3).every(v=>typeof v!=='number'||Number.isFinite(v)))assert.fail('non-finite scenery');};
 root.LCRStreets.prepare(s);
 root.LCRStreets.draw({s,cam:null,time:s.time,hardware:true,visible:()=>true,
  face(p){finite(p);seen.triangles+=p.length-2;},deckFace(p){finite(p);seen.triangles+=p.length-2;},
  box(...p){finite(p);seen.triangles+=10;},ground(){},halo(p){finite(p);},panel(p){finite(p);},sign(){},
  skin(k){seen.skins.add(k);},
  group(x,y,r,emit){assert.ok(Number.isFinite(x+y+r)&&r>0);seen.groups++;emit();}});
 assert.equal(JSON.stringify(s),before,id+' stays untouched');
 return seen;
}

test('every arena is dressed the same way each time and stays inside its triangle budget',()=>{
 for(const id of ['mall','fossil','drivein','ironworks','suburbs','pier']){
  const plain=scenery(id,false),full=scenery(id),again=scenery(id);
  assert.ok(full.triangles>plain.triangles+5000,id+' '+full.triangles+' '+plain.triangles);
  assert.ok(full.triangles-plain.triangles<60000&&full.groups-plain.groups<120,id+' '+(full.triangles-plain.triangles)+' '+(full.groups-plain.groups));
  assert.deepEqual([again.triangles,again.groups],[full.triangles,full.groups]);
  // Only surfaces the shader knows, and the plain finish is restored at the end.
  for(const k of full.skins)assert.ok(k===undefined||[0,2,3,4,5,6,7,8,9,21].includes(k)||(k>=10&&k<20),id+' skin '+k);
 }
});

test('surface pictures are complete, embedded and small enough to download',()=>{
 const ctx={window:{}};vm.runInNewContext(source('materials.js'),ctx);const m=ctx.window.LCRMaterials;
 assert.equal(m.names.length,8);assert.equal(m.span.length,8);assert.ok(m.span.every(v=>v>20&&v<300));
 const pictures=Object.values(m).filter(v=>typeof v==='string');
 assert.ok(pictures.length);
 for(const p of pictures)assert.match(p.slice(0,40),/^data:image\/(webp|jpeg|png);base64,/);
 assert.ok(source('materials.js').length<2*1024*1024);
});

test('the overlay only shrinks when the renderer asks for it',()=>{
 assert.match(source('game.js'),/Math\.min\(window\.devicePixelRatio\|\|1,1\.7\)\*\(window\.LCRRoad\?\.sharpness\?\.\(\)\?\?1\)/);
 const listeners={},canvas={addEventListener(k,f){listeners[k]=f;},getContext(){return null;}};
 const root={WebGL2RenderingContext:function(){},document:{getElementById:()=>canvas,createElement:()=>canvas},dispatchEvent(){}};root.window=root;
 vm.runInNewContext(source('sky.js')+source('roadgl.js'),root);
 assert.equal(root.LCRRoad.sharpness(),1);
});
