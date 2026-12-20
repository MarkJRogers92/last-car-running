const {test}=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'), vm=require('node:vm');
const W=require('../dist/world.js');
const source=fs.readFileSync(require.resolve('../dist/scene3d.js'),'utf8');
test('repair label is hidden behind a closed shutter and visible once opened',()=>{
 const scripts=vm.createContext({window:{}});vm.runInContext(source,scripts);
 const seen=[],g=new Proxy({},{get:(_o,k)=>k==='fillText'?(s)=>seen.push(s):String(k).startsWith('create')?()=>({addColorStop(){}}):()=>{}});
 const board=W.create();board.pickups=[{x:510,y:446,kind:'repair',ready:0}];
 const draw=()=>scripts.window.LCR3D.draw(g,board,{w:1280,h:720,dt:1/60,mode:'playing'});
 draw();assert.ok(seen.includes('RAM TO OPEN'));assert.ok(!seen.includes('+ ARMOR'));
 board.props[2].broken=true;seen.length=0;draw();assert.ok(seen.includes('+ ARMOR'));
});
test('idle and help frames do not redraw the unchanged scene',()=>{
 const src=fs.readFileSync(require.resolve('../dist/game.js'),'utf8');
 const ids={},touch=[],a={count:0};
 function el(){return {children:[],dataset:{},style:{setProperty(){}},setAttribute(){},after(){},append(x){this.children.push(x)},focus(){},querySelectorAll(){return touch},getBoundingClientRect(){return {width:800,height:500}},getContext(){return new Proxy({},{get:(_o,k)=>k==='createRadialGradient'?()=>({addColorStop(){}}):()=>{}})}}}
 const scripts=vm.createContext({window:{Wreck:W,LCR3D:{draw(){a.count++}},addEventListener(){}},document:{getElementById:k=>ids[k]??=el(),createElement:el},ResizeObserver:class{observe(){}},navigator:{getGamepads:()=>[]},performance:{now:()=>0},requestAnimationFrame:f=>a.next=f});
 vm.runInContext(src,scripts);
 a.next(10);a.next(27);a.next(44);assert.equal(a.count,1);
 ids.garage.children[1].onclick();a.next(61);a.next(78);assert.equal(a.count,2);
 ids.controls.onclick();a.next(95);a.next(112);assert.equal(a.count,3);
 ids.helpClose.onclick();a.next(129);a.next(146);assert.equal(a.count,4);
 ids.start.onclick();a.next(163);a.next(180);assert.equal(a.count,6);
});
test('chase backs off at driving speed, but stays close in reverse and on phones',()=>{
 const scripts=vm.createContext({window:{}});vm.runInContext(source.replace('root.LCR3D={draw};','root.LCR3D={draw, camera:()=>cam};'),scripts);
 const g=new Proxy({},{get:(_o,k)=>String(k).startsWith('create')?()=>({addColorStop(){}}):()=>{}});
 function measure(speed,w,h){const s=W.create();s.cars[0].vx=speed;const api=scripts.window.LCR3D;api.draw(g,s,{w,h,dt:1/60,mode:'playing'});const c=api.camera();return [s.cars[0].x-c.x,c.z];}
 const steady=measure(0,1280,720),fast=measure(325,1280,720),reverse=measure(-130,1280,720);
 assert.ok(fast[0]>steady[0]+13&&fast[0]<steady[0]+29);
 assert.ok(fast[1]>steady[1]+2&&fast[1]<steady[1]+9);
 assert.deepEqual(reverse,steady);
 const phone=measure(0,390,720),phoneFast=measure(325,390,720);
 assert.ok(phoneFast[0]>phone[0]&&phoneFast[0]-phone[0]<20);
});
test('grime, body damage, and occlusion lighting are cosmetic at every armor state',()=>{
 const scripts=vm.createContext({window:{}});vm.runInContext(source.replace('root.LCR3D={draw};','root.LCR3D={draw, damageStage, floorLight};'),scripts);
 const api=scripts.window.LCR3D;
 assert.deepEqual([1,.64,.28,0].map(api.damageStage),[0,1,2,3]);
 const player=W.create().cars[0];
 assert.ok(api.floorLight(player.x+90,player.y,player)>api.floorLight(player.x-90,player.y,player)+.18);
 player.a=Math.PI/2;
 assert.ok(api.floorLight(player.x,player.y+90,player)>api.floorLight(player.x+90,player.y,player)+.18);
 const g=new Proxy({},{get:(_o,k)=>String(k).startsWith('create')?()=>({addColorStop(){}}):()=>{}});
 for(const hp of [92,55,24,0]){
  const s=W.create();s.cars[0].hp=hp;const before=JSON.stringify(s);
  api.draw(g,s,{w:900,h:500,dt:1/60,mode:'playing'});
  assert.equal(JSON.stringify(s),before);
 }
});
test('cinema and loading landmarks are visible from their approaches without changing the arena',()=>{
 const scripts=vm.createContext({window:{}});vm.runInContext(source,scripts);
 const seen=[],g=new Proxy({},{get:(_o,k)=>k==='fillText'?s=>seen.push(s):String(k).startsWith('create')?()=>({addColorStop(){}}):()=>{}});
 const api=scripts.window.LCR3D, opts={w:1280,h:720,dt:1/60,mode:'playing'};
 function approach(x,y,a){
  const s=W.create();Object.assign(s.cars[0],{x,y,a});const before=JSON.stringify(s);
  seen.length=0;api.draw(g,s,opts);assert.equal(JSON.stringify(s),before);return seen.slice();
 }
 assert.ok(approach(234,301,0).includes('MOONLIGHT 6'));
 assert.ok(!approach(497,301,Math.PI).includes('MOONLIGHT 6'));
 assert.ok(approach(1310,465,Math.PI).includes('SERVICE BAY'));
});
test('damage deforms different vehicle extremities without altering the driving dimensions',()=>{
 const scripts=vm.createContext({window:{}});vm.runInContext(source.replace('root.LCR3D={draw};','root.LCR3D={draw, bendPanel};'),scripts);
 const {bendPanel}=scripts.window.LCR3D;
 const sample=(type,stage,x,y,z)=>Array.from(bendPanel(type,stage,x,y,z));
 assert.deepEqual(sample(0,0,28,-13,18),[28,-13,18]);
 assert.deepEqual(sample(0,2,28,-13,6),[28,-13,6]);
 assert.notDeepEqual(sample(0,2,28,-13,18),[28,-13,18]);
 assert.notDeepEqual(sample(1,2,36,15,17),[36,15,17]);
 assert.notDeepEqual(sample(2,2,-31,14,43),[-31,14,43]);
 assert.deepEqual(sample(2,2,-31,-14,43),[-31,-14,43]);
});
test('the photo set label respects the shop wall and the cutaway when exiting north',()=>{
 const scripts=vm.createContext({window:{}});vm.runInContext(source,scripts);
 const labels=[],g=new Proxy({},{get:(_o,k)=>k==='fillText'?t=>labels.push(t):String(k).startsWith('create')?()=>({addColorStop(){}}):()=>{}});
 function approach(x,y){
  const s=W.create(0,'fossil','last-admission');Object.assign(s.cars[0],{x,y});labels.length=0;
  scripts.window.LCR3D.draw(g,s,{w:360,h:530,dt:1/60,mode:'playing'});
  return labels.includes('PHOTO • BREAK');
 }
 assert.equal(approach(287,455),false);assert.equal(approach(610,275),true);
});
test('aim cue requires a live rival in range with an open lane',()=>{
 const scripts=vm.createContext({window:{}});
 vm.runInContext(source.replace('root.LCR3D={draw};','root.LCR3D={draw,linedUp};'),scripts);
 const {linedUp}=scripts.window.LCR3D;
 const s=W.create(),[me,other]=s.cars;
 s.cars.length=2;
 Object.assign(me,{x:220,y:450,a:0});Object.assign(other,{x:490,y:450});
 assert.equal(linedUp(s),null);
 s.props.find(p=>p.kind==='gate').broken=true;
 assert.equal(linedUp(s),other);
 other.y+=25;assert.equal(linedUp(s),null);
 other.y=me.y;other.x=860;assert.equal(linedUp(s),null);
 me.ammo=1;assert.equal(linedUp(s),null); // Fountain still shields the rival.
 me.y=other.y=120;assert.equal(linedUp(s),other);
 other.hp=0;assert.equal(linedUp(s),null);
});
test('chase keeps the driver centered at the boundary and through a Hairpin',()=>{
 const scripts=vm.createContext({window:{}});
 vm.runInContext(source.replace('root.LCR3D={draw};','root.LCR3D={draw,camera:()=>cam};'),scripts);
 const api=scripts.window.LCR3D,g=new Proxy({},{get:(_o,k)=>String(k).startsWith('create')?()=>({addColorStop(){}}):()=>{}});
 const s=W.create(3),car=s.cars[0];car.x=22;
 for(const a of [0,1.92,Math.PI,-Math.PI/2]){
  car.a=a;
  const aim=api.draw(g,s,{w:344,h:530,dt:1/60,mode:'playing'}),cam=api.camera();
  assert.ok(Math.hypot(cam.x-car.x,cam.y-car.y)>=110);
  assert.ok(Math.abs((car.x-cam.x)*Math.sin(cam.a)-(car.y-cam.y)*Math.cos(cam.a))<.01);
  assert.ok(aim.x>0&&aim.x<344&&aim.y>0&&aim.y<530);
 }
});
