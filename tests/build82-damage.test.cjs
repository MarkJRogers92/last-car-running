'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const Panels=require('../dist/panel-damage.js');
const {inspect}=require('../tools/vehicle-inspect.cjs');
const W=require('../dist/world.js');
function car(){return {x:500,y:450,a:0,type:0};}
test('panel impacts are opt-in, localized, bounded, immutable and replay-safe',()=>{
 const c=car(),s={time:1,panels:false};assert.equal(Panels.hit(s,c,520,462,24,'bullet'),undefined);assert.equal(c.panels,undefined);
 s.panels=true;const first=Panels.hit(s,c,520,462,24,'bullet'),snapshot=JSON.parse(JSON.stringify(first));
 assert.ok(first.right>0&&first.left===0);assert.ok(first.front>0&&first.rear===0);assert.equal(first.marks.length,1);assert.equal(first.hits,1);
 assert.ok(Object.isFrozen(first)&&Object.isFrozen(first.marks)&&Object.isFrozen(first.marks[0]));
 Panels.hit(s,c,505,430,29,'wall');assert.equal(snapshot.hits,1);assert.equal(first.hits,1);assert.equal(c.panels.hits,2);assert.equal(c.panels.marks.length,2);
 for(let i=0;i<30;i++)Panels.hit(s,c,520,462,100,'bullet');assert.ok(c.panels.right<=1&&c.panels.front<=1);assert.ok(c.panels.marks.length<=8);
});
test('hardcore failures only follow severe hits, expose bounded hooks, and repair cleanly',()=>{
 const normal=car(),hard=car();Panels.hit({time:0,panels:true},normal,520,460,60,'ram');assert.equal(Panels.drag(normal),1);assert.equal(Panels.jammed(normal),false);
 const s={time:0,panels:true,mutators:{hardcore:true}};
 Panels.hit(s,hard,520,460,60,'ram');Panels.hit(s,hard,520,460,60,'ram');
 assert.ok(Panels.drag(hard)>=.6&&Panels.drag(hard)<1);assert.equal(Panels.jammed(hard),true);
 s.time=4;Panels.tick(s,hard,1/60);assert.equal(Panels.jammed(hard),false);
 Panels.repair(hard);assert.equal(hard.panels,undefined);assert.equal(Panels.drag(hard),1);
});
test('disabled damage state is safe to read and tick',()=>{
 const c=car();Panels.tick({time:0},c,1/60);assert.equal(Panels.drag(c),1);assert.equal(Panels.jammed(c),false);assert.equal(Panels.sideOf(c,500,440),'left');
});
test('all eleven actual shipped vehicle meshes and damage anchors fit their declared geometry',()=>{
 const rows=inspect();assert.equal(rows.length,11);for(const row of rows)assert.deepEqual(row.issues,[],`car ${row.type}: ${row.issues.join(', ')}`);
 assert.ok(rows.every(row=>row.bytes>1000&&row.triangles>80));
});
test('localized wear, lamp damage and sparks draw through the Canvas renderer without mutating replay state',()=>{
 const root=vm.createContext({LCRArenas:require('../dist/arenas.js'),LCRHills:require('../dist/hills.js'),Wreck:W});root.window=root;
 const dir=path.resolve(__dirname,'../dist');
 for(let i=0;i<11;i++)vm.runInContext(fs.readFileSync(path.join(dir,`car-${i}.js`),'utf8'),root);
 for(const f of ['streets.js','scene3d.js'])vm.runInContext(fs.readFileSync(path.join(dir,f),'utf8'),root);
 const ctx=new Proxy({},{get:(o,k)=>String(k).startsWith('create')?(...a)=>{assert.ok(a.every(Number.isFinite));return {addColorStop(){}};}:(...a)=>{assert.ok(a.every(v=>typeof v!=='number'||Number.isFinite(v)),String(k));}});
 for(let i=0;i<11;i++){
  const s=W.create();s.cars.length=1;const c=s.cars[0];c.type=i;c.spec=W.GARAGE[i];Object.assign(c,{x:500,y:450,a:0,vx:85,vy:0});
  s.panels=true;Panels.hit(s,c,c.x+24,c.y+13,27,'bullet');Panels.hit(s,c,c.x-19,c.y-14,32,'wall');
  const before=JSON.stringify(s);root.LCR3D.draw(ctx,s,{w:960,h:560,dt:1/60,mode:'playing'});assert.equal(JSON.stringify(s),before,`car ${i}`);
 }
});
