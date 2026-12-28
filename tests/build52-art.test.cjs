'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const W=require('../dist/world.js');
const source=name=>fs.readFileSync(require.resolve('../dist/'+name+'.js'),'utf8');
function art(...files){
 const root={LCRArenas:require('../dist/arenas.js'),LCRHills:require('../dist/hills.js'),LCRShows:require('../dist/shows.js')};
 root.window=root;const ctx=vm.createContext(root);
 for(const file of files)vm.runInContext(source(file),ctx,{filename:file+'.js'});
 return root;
}
function finite(v){
 if(Array.isArray(v))for(const q of v)finite(q);
 else if(typeof v==='number')assert.ok(Number.isFinite(v),'finite coordinates');
}
test('Pier landmarks draw the wheel and arcade without changing the match',()=>{
 const root=art('landmarks'),s=W.create(0,'pier','classic','full'),before=JSON.stringify(s);
 const signs=[],colors=new Set();let n=0;
 root.LCRPlaces.draw({s,cam:{x:1650,y:465,z:70},time:12,quiet:false,visible:()=>true,
  face(p,c){finite(p);colors.add(c);n++;},box(...p){finite(p);},ground(){},halo(p,r){finite(p);finite(r);},sign(t,...p){signs.push(t);finite(p);}});
 assert.ok(n>300);assert.ok(colors.has('#57f5e4'));assert.ok(colors.has('#ff668e'));
 assert.ok(signs.includes('BLACKWATER WHEEL'));assert.ok(signs.includes('BLACKWATER ARCADE'));
 assert.equal(JSON.stringify(s),before);
});
test('Pier landmark keys do not require baked meshes',()=>{
 const root=art('landmark-meshes','streets','dressing'),s=W.create(0,'pier','classic','full');
 assert.ok(s.structures.some(q=>q.mesh==='pierwheel'));
 assert.doesNotThrow(()=>root.LCRStreets.prepare(s));
 let n=0;root.LCRStreets.draw({s,cam:null,time:0,hardware:true,visible:()=>true,
  face(p){finite(p);n+=p.length-2;},deckFace(p){finite(p);},box(...p){finite(p);},ground(){},halo(p){finite(p);},panel(p){finite(p);},sign(){},group(x,y,r,f){finite([x,y,r]);f();}});
 assert.ok(n>5000);
});
test('Runaway wheel warns and rolls without mutating show state',()=>{
 const root=art('show-fx'),q={kind:'wheel',path:[[-500,465],[500,465]],x:-500,y:465,a:0,d:0,total:1000,r:78,from:0,at:4.5,until:8};
 const s={show:q},before=JSON.stringify(s);let warning=0,solid=0;
 const e={s,time:2,quiet:false,visible:()=>true,floor:()=>0,
  face(p){finite(p);solid++;},additiveFace(p){finite(p);warning++;},halo(p,r){finite(p);finite(r);}};
 root.LCRShowFX.draw(e);assert.ok(warning>5&&solid>30);assert.equal(JSON.stringify(s),before);
 q.x=0;q.d=500;e.time=5.7;warning=solid=0;
 root.LCRShowFX.draw(e);assert.ok(warning>5&&solid>30);
 const lights=[];root.LCRShowFX.lights(s,(...p)=>lights.push(p),e.time,1);
 assert.equal(lights.length,1);assert.equal(lights[0][4],'#ff9a43');
});
test('New cars render in Canvas and retain their paint and damage pose',()=>{
 const root=art('scene3d'),s=W.create();
 const g=new Proxy({},{get:(_o,k)=>String(k).startsWith('create')?()=>({addColorStop(){}}):()=>{}});
 for(const type of [6,7]){
  s.cars[0].type=type;s.cars[0].paint='#aa52ff';s.cars[0].glow='#53fff2';
  for(const hp of [s.cars[0].maxHp,40,0]){
   s.cars[0].hp=hp;const before=JSON.stringify(s);
   assert.doesNotThrow(()=>root.LCR3D.draw(g,s,{w:900,h:500,dt:1/60,mode:'playing'}));
   assert.equal(JSON.stringify(s),before);
  }
 }
});
test('New car paint reaches the GPU coat and underglow reaches the road',()=>{
 const root=art('scene3d'),coats=[],glows=[];
 const gpu=new Proxy({car(type,pose){coats.push([type,Array.from(pose.coat)]);return null;},
  halo(p,r,c){glows.push(c);}},{get:(o,k)=>o[k]??(()=>undefined)});
 root.LCRRoad={begin:()=>gpu};
 const g=new Proxy({},{get:(_o,k)=>String(k).startsWith('create')?()=>({addColorStop(){}}):()=>{}});
 for(const type of [6,7]){
  const s=W.create(type);s.cars[0].paint='#aa52ff';s.cars[0].glow='#53fff2';
  root.LCR3D.draw(g,s,{w:900,h:500,dt:1/60,mode:'playing'});
  assert.ok(coats.some(([t,c])=>t===type&&c.every((v,i)=>Math.abs(v-[170/255,82/255,1][i])<1e-6)));
  assert.ok(glows.includes('#53fff2'));
 }
});
