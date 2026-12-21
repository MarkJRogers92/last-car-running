const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),W=require('../dist/world.js');
const src=fs.readFileSync(require.resolve('../dist/scene3d.js'),'utf8')
 .replace('function face(pts,c,light=1,instant=false,opacity=1,bias=0,emissive=false){',
  'function face(pts,c,light=1,instant=false,opacity=1,bias=0,emissive=false){if(root.trace)root.trace(c,pts);');
function render(hp,{shot=false,wreck=false,reduce=false}={}){
 const calls=[],root={trace:(c,pts)=>calls.push([c,pts])};
 vm.runInNewContext(src,{window:root});
 const g=new Proxy({},{get:(_,k)=>String(k).startsWith('create')?()=>({addColorStop(){}}):()=>{}});
 const s=W.create();s.cars[0].hp=hp;s.cars[0].vx=100;s.time=1;
 if(shot)s.shots.push({kind:'seeker',x:s.cars[0].x+70,y:s.cars[0].y,vx:600,vy:0,life:1});
 const flashes=wreck?[{type:'wreck',x:s.cars[0].x+70,y:s.cars[0].y,z:18,time:.7,life:1,color:'#ff7738'}]:[];
 const before=JSON.stringify(s);
 root.LCR3D.draw(g,s,{w:1000,h:600,dt:1/60,mode:'playing',flashes,reduce});
 assert.equal(JSON.stringify(s),before);
 return calls;
}
test('damage adds visible cracks, light smoke and loose bumper as armor falls',()=>{
 const full=render(92),light=render(55),heavy=render(24);
 const count=(a,c)=>a.filter(([color])=>color===c).length;
 assert.equal(count(full,'#b6c8cf'),0);
 assert.ok(count(light,'#b6c8cf')>=6&&count(light,'#727071')>=2);
 assert.equal(count(light,'#51434a'),0);
 assert.ok(count(heavy,'#51434a')&&count(heavy,'#ffc466'));
 assert.ok(!count(render(24,{reduce:true}),'#ffc466'));
});
test('missiles and wrecks draw distinct exhaust and debris without changing simulation',()=>{
 const calls=render(92,{shot:true,wreck:true});
 assert.ok(calls.some(([c])=>c==='#ff8b3b'));
 assert.ok(calls.some(([c])=>c==='#ffe8b1'));
 assert.ok(calls.some(([c])=>c==='#a79483'||c==='#9bc4ce'));
 assert.ok(calls.every(([,pts])=>pts.every(p=>p.every(Number.isFinite))));
});
