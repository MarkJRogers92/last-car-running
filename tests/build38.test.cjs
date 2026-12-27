'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {source,W,carSource}=require('./game-harness.cjs');

// The renderer file on its own, on a machine whose card gives us nothing.
function road(){
 const canvas={addEventListener(){},getContext(){return null;}};
 const root={WebGL2RenderingContext:function(){},document:{getElementById:()=>canvas,createElement:()=>canvas},dispatchEvent(){}};root.window=root;
 vm.runInNewContext(source('sky.js')+source('roadgl.js'),root);
 return root.LCRRoad;
}
// Plays a pattern of frame times and reports the drawing size over time.
function play(seconds,frame){
 const pace=road().pacer(4),log=[];let t=0,level=0,i=0;
 while(t<seconds){const dt=frame(t,i++,level);t+=dt;level=pace(dt);log.push([t,level]);}
 return {log,at:s=>log.find(([t])=>t>=s)[1],end:level,worst:Math.max(...log.map(x=>x[1]))};
}
const smooth=1/60;

test('one stumble, or one every two seconds, never softens the picture',()=>{
 assert.equal(play(12,t=>t>3&&t<3.05?.12:smooth).worst,0);
 assert.equal(play(30,(t,i)=>i%115===0?.09:smooth).worst,0);
});

test('a real slowdown shrinks the picture and full sharpness comes back',()=>{
 const run=play(30,t=>t<3?.033:smooth);
 assert.ok(run.at(2)>0);assert.equal(run.end,0);
});

test('missing every sixth frame for seconds costs one small step and no more',()=>{
 const run=play(20,(t,i)=>i%6===0?2*smooth:smooth);
 assert.equal(run.at(2),0);assert.equal(run.end,1);assert.equal(run.worst,1);
});

test('an even cap from outside keeps full detail, a struggling machine stays small',()=>{
 assert.equal(play(30,()=>1/30).end,0);
 const capped=play(200,()=>1/30);
 assert.ok(capped.log.filter(([,level])=>level).length/capped.log.length<.02,'Low Power Mode in Safari keeps a sharp picture');
 assert.ok(play(40,(t,i,level)=>t>20&&level<2?(i%2?.045:.06):1/30).at(24)>0,'a fight that is slow even for 30 still gets help');
 assert.equal(play(30,()=>1/50).worst,0,'a 50 Hz screen is not late');
 assert.equal(play(20,(t,i)=>i%2?.03:.05).end,3);
});

test('fire and smoke films are embedded, complete and small',()=>{
 const ctx={window:{}};vm.runInNewContext(source('effects.js'),ctx);const films=ctx.window.LCREffects;
 assert.deepEqual(Object.keys(films).sort(),['blastCover','blastHeat','blastLight','flameHeat','smokeCover','smokeLight']);
 for(const film of Object.values(films))assert.match(film.slice(0,40),/^data:image\/webp;base64,/);
 assert.ok(source('effects.js').length<512*1024);
});

// A battle around the player, drawn through a stand-in renderer that checks
// everything it is handed.
function battle({films=true,calm=false,reduce=false,flip=1,frames=40}={}){
 const seen={puffs:0,peak:0,wheels:0,faces:0};let now=0;
 const finite=(a,what)=>{for(const n of a.flat(3))if(typeof n==='number'&&!Number.isFinite(n))assert.fail('non-finite '+what);};
 const gpu={body(){},add(){},finish(){},panel(){},scenery(){return false;},car(){return null;},films:()=>films,
  halo(...a){finite(a,'halo');},face(...a){finite(a,'face');seen.faces++;},
  puff(...a){finite(a,'puff');assert.ok(a[0]>=0&&a[0]<3&&a[5]>0&&a[10]>=0);seen.puffs++;now++;},
  wheel(...a){finite(a,'wheel');assert.equal(a[1].length,12);seen.wheels++;}};
 const g=new Proxy({},{get:(_o,k)=>k==='measureText'?t=>({width:t.length*7}):/Gradient$/.test(String(k))?()=>({addColorStop(){}}):(...a)=>finite(a,String(k)),set:()=>true});
 const root={LCRArenas:require('../dist/arenas.js'),LCRHills:require('../dist/hills.js'),Wreck:W,LCRRoad:{begin:()=>gpu,prepare(){}}};root.window=root;const box=vm.createContext(root);
 vm.runInContext(carSource(),box);
 for(const f of ['landmarks','landmark-meshes','streets','scene3d'])vm.runInContext(source(f+'.js'),box);
 const s=W.create(0,'mall','quick','full'),[me,a,b,c]=s.cars;
 root.LCRStreets.prepare(s);
 // Both signs of the map: the flame clock once went wrong on one side only.
 Object.assign(me,{x:-Math.abs(me.x)*flip,y:-Math.abs(me.y)*flip,a:0});
 const near=(o,x,y,more)=>Object.assign(o,{x:me.x+x,y:me.y+y,z:0,shield:0},more);
 near(a,95,-30,{hp:0});near(b,120,45,{burning:3,hp:b.maxHp*.4});near(c,170,-60,{hp:c.maxHp*.1,vx:90});me.hp=me.maxHp*.1;
 s.fires=[{x:me.x+150,y:me.y+20,r:40,life:3,owner:1}];
 s.shots=[{x:me.x+70,y:me.y+5,vx:400,vy:0,kind:'seeker'},{x:me.x+80,y:me.y-5,vx:400,vy:0,kind:'napalm'}];
 const start=s.time,flashes=['wreck','blast','spark','break','hit'].map((type,i)=>({type,x:me.x+95+i*9,y:me.y-30+i*12,z:14,life:.9,color:'#ff7738',time:start}));
 for(let i=0;i<frames;i++){
  s.time=start+i*.08;now=0;const before=JSON.stringify(s);
  root.LCR3D.draw(g,s,{w:1280,h:720,dt:.08,mode:'playing',flashes:flashes.filter(e=>s.time-e.time<e.life),shake:0,calm,reduce});
  assert.equal(JSON.stringify(s),before,'drawing never edits the match');seen.peak=Math.max(seen.peak,now);
 }
 return seen;
}

test('a battle draws films of fire and smoke, throws a wheel and leaves the match alone',()=>{
 for(const flip of [1,-1]){
  const seen=battle({flip});
  assert.ok(seen.puffs>400,'puffs '+seen.puffs);assert.ok(seen.wheels>0);
  assert.ok(seen.peak<384,'fits the renderer: '+seen.peak);
 }
});

test('calm effects and reduced motion draw less fire and smoke',()=>{
 const full=battle().puffs;
 assert.ok(battle({calm:true}).puffs<full);assert.ok(battle({reduce:true}).puffs<full);
});

test('without the films the drawn shapes return',()=>{
 const plain=battle({films:false}),rich=battle();
 assert.equal(plain.puffs,0);assert.ok(plain.faces>rich.faces);
});
