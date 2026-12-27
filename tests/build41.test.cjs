'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const path=require('node:path');
const {setup,source,W,A}=require('./game-harness.cjs');
const Shows=require(path.resolve(__dirname,'../dist/shows.js'));
const ARENAS=['mall','fossil','drivein','ironworks','suburbs','pier'];
const clear=s=>{for(const c of s.cars.slice(1)){c.x=s.bounds.left+150;c.y=s.bounds.top+150+c.id*70;}};
function match(arena,seed=5,size='full',kind='classic'){const s=W.create(0,arena,kind,size);s.shows=Shows.setup(seed);s.shows.next=0;return s;}
function play(s,seconds,each){const hits=[],types=[];for(let i=0;i<seconds*60;i++){W.step(s,{},1/60,h=>hits.push(h));for(const e of s.events)types.push(e);s.events.length=0;each?.(s);}return {hits,types};}

test('Build 41 loads the arena events before the rules and the renderer that use them',()=>{
 const html=source('index.html'),at=f=>html.indexOf('src="'+f+'.js?v=');
 assert.ok(at('arenas')<at('shows')&&at('shows')<at('world'));
 assert.ok(at('show-fx')>0&&at('show-fx')<at('scene3d'));
});
test('a match without events plays exactly as it did before',()=>{
 for(const arena of ARENAS){
  const run=on=>{const s=W.create(0,arena,'classic','full');if(on)s.shows=Shows.setup(3);for(let i=0;i<900;i++)W.step(s,{gas:1,steer:Math.sin(i/90)},1/60);const {shows,...rest}=s;return JSON.stringify(rest);};
  // Until the first warning, even the timer may not disturb the fight.
  assert.equal(run(true),run(false),arena);
 }
 const s=match('mall',5,'compact');play(s,2);assert.equal(s.show,undefined,'compact arenas have none');
});
test('every full arena has its own event, with fair warning before it can hurt',()=>{
 const kinds=new Set();
 for(const arena of ARENAS){
  const s=match(arena);let first=null,warned=null;
  for(let i=0;i<60*30&&(s.show||i<5);i++){
   W.step(s,{},1/60,h=>{if(h.kind===Shows.planOf(s).kind)first??=s.time;});
   if(s.show){warned??=s.show.from;kinds.add(s.show.kind);}
   for(const c of s.cars)assert.ok([c.x,c.y,c.z||0,c.vx,c.vy,c.hp].every(Number.isFinite),arena);
   for(const c of s.cars){c.hp=Math.max(c.hp,60);}
  }
  assert.ok(warned!==null,arena+' starts');assert.equal(s.show,null,arena+' ends');
  assert.ok(s.shows.next>s.time+30,arena+' rests');
  assert.ok(first===null||first-warned>=2.7,arena+' warned '+(first-warned));
 }
 assert.deepEqual([...kinds].sort(),['bowl','crane','eruption','saucer','twister','wheel']);
});
test('the bowling ball hits whoever stays in the lane, comes back, and misses whoever leaves',()=>{
 for(const stay of [true,false]){
  const s=match('mall'),p=s.cars[0];clear(s);let back=false,lane=null;
  const {hits,types}=play(s,16,s=>{const q=s.show;if(!q)return;lane??=q.path[Math.floor(q.path.length/2)];back||=!!q.back;clear(s);p.hp=Math.max(p.hp,80);p.vx=p.vy=0;[p.x,p.y]=stay?lane:[lane[0],lane[1]+(lane[1]>500?-190:190)];});
  assert.ok(back);assert.equal(hits.some(h=>h.target===0&&h.kind==='bowl'),stay);
  assert.equal(types.find(e=>e.type==='showEnd').clean,!stay);
 }
});
test('containers land where the shadow was, stay as cover and hide a power-up',()=>{
 const s=match('ironworks',9);clear(s);const marks=[];
 play(s,11,s=>{clear(s);s.cars[0].hp=100;for(const k of s.show?.marks||[])if(!marks.includes(k))marks.push(k);});
 const boxes=s.props.filter(p=>p.feature==='container');
 assert.ok(marks.length>=3);assert.equal(boxes.length,marks.length);
 for(const b of boxes){
  assert.ok(marks.some(k=>Math.abs(k.x-b.x-b.w/2)<1&&Math.abs(k.y-b.y-b.h/2)<1));
  assert.ok(!s.props.some(p=>p!==b&&!p.broken&&b.x<p.x+p.w&&b.x+b.w>p.x&&b.y<p.y+p.h&&b.y+b.h>p.y),'overlaps nothing');
  for(const c of s.cars)if(c.hp>0)assert.ok(c.x<b.x-10||c.x>b.x+b.w+10||c.y<b.y-10||c.y>b.y+b.h+10,'no car is trapped');
 }
 const n=s.pickups.length;W.hitProp(s,boxes[0],999,0,0);assert.equal(s.pickups.length,n+1);
 assert.ok(['juggernaut','rail','overdrive'].includes(s.pickups.at(-1).kind));
});
test('a long run never fills the ironworks with containers',()=>{
 const s=match('ironworks',2);clear(s);
 for(let k=0;k<5;k++){s.shows.next=s.time;play(s,12,s=>{for(const c of s.cars)c.hp=100;s.time=Math.min(s.time,200);});s.time=60;s.shows.next=0;}
 assert.ok(s.props.filter(p=>p.feature==='container').length<=12);
});
test('the beam and the twister throw a car up and set it down again',()=>{
 for(const [arena,event] of [['drivein','beamed'],['suburbs','twisted']]){
  const s=match(arena),p=s.cars[0];clear(s);let top=0,put=false;
  const {types}=play(s,17,s=>{clear(s);for(const c of s.cars)c.hp=100;const q=s.show;if(q&&s.time>q.at+.3&&!put){put=true;p.x=q.x;p.y=q.y;p.vx=p.vy=0;p.z=p.roadZ=s.hills?.length?A.terrainAt(s,p.x,p.y).z:0;p.airVz=0;p.flight=0;}if(put)top=Math.max(top,(p.z||0)-(p.roadZ||0));});
  assert.ok(types.some(e=>e.type===event&&e.car===0),arena);assert.ok(top>40,arena+' '+top);
  assert.ok(!(p.flight>0)&&!p.fling&&Math.abs((p.z||0)-(p.roadZ||0))<1,arena+' lands');
 }
});
test('rivals steer out of the way, and an Explore drive is never hurt',()=>{
 const s=match('fossil'),r=s.cars[1];W.step(s,{},1/60);
 s.show.marks=[{x:r.x+20,y:r.y,z:0,r:108,from:s.time,at:s.time+.8}];r.vx=r.vy=0;
 const to=Shows.flee(s,r);assert.ok(to&&to.x<r.x,'away from the mark');
 s.show.marks[0].x+=600;assert.equal(Shows.flee(s,r),null);
 for(const arena of ARENAS){
  const e=match(arena,5,'full','explore'),p=e.cars[0],hp=p.hp;
  play(e,18,s=>{const q=s.show;if(q&&s.time>q.at&&!(p.flight>0)&&!(p.airVz)){const k=q.marks?.find(k=>!k.down)||(q.marks?null:q);if(k&&Math.hypot(k.x-p.x,k.y-p.y)>30){p.x=k.x;p.y=k.y;}}});
  assert.equal(p.hp,hp,arena);
 }
});
test('events wait for bosses, wave breaks and the closing seconds',()=>{
 const s=match('mall',5,'full','onslaught');s.boss=true;s.shows.next=0;W.step(s,{},1/60);assert.ok(!s.show);
 s.boss=false;s.waveTimer=2;s.shows.next=0;W.step(s,{},1/60);assert.ok(!s.show);
 const late=match('mall');late.time=280;W.step(late,{},1/60);assert.ok(!late.show);
});
test('the warning line speaks only when the player is in danger',()=>{
 const s=match('ironworks'),p=s.cars[0];W.step(s,{},1/60);
 s.show.marks=[{x:p.x+900,y:p.y,z:p.z,r:92,from:s.time,at:s.time+1}];p.vx=p.vy=0;assert.equal(Shows.cue(s),'');
 s.show.marks[0].x=p.x+20;assert.match(Shows.cue(s),/MOVE/);
 p.hp=0;assert.equal(Shows.cue(s),'');
});
test('the renderer draws every event without touching the match, with and without films',()=>{
 const vm=require('node:vm');
 for(const arena of ARENAS)for(const films of [true,false]){
  const s=match(arena);let faces=0,puffs=0;
  const ctx=vm.createContext({Math,WeakMap});vm.runInContext(source('show-fx.js'),ctx);
  const ok=q=>{for(const p of q)for(const v of p)assert.ok(Number.isFinite(v));};
  const kit=()=>({s,cam:{x:s.cars[0].x-120,y:s.cars[0].y,z:60},F:[1,0],R:[0,1],time:s.time,quiet:false,calm:false,visible:()=>true,chance:n=>{const v=Math.sin(n*127.1)*43758.5;return v-Math.floor(v);},toss:()=>0,floor:()=>0,
   face:q=>{faces++;ok(q);},box:(...a)=>{faces++;ok([a.slice(0,6)]);},additiveFace:q=>{faces++;ok(q);},scrap:(...a)=>ok([a.slice(0,6)]),blaze:()=>{},halo:(at,r)=>ok([at,[r]]),smooth:films?(q,c)=>{ok(q);ok(c);}:undefined,puff:films?(...a)=>{puffs++;ok([a]);}:null});
  play(s,17,s=>{for(const c of s.cars)c.hp=100;if(Math.round(s.time*60)%20)return;const before=JSON.stringify(s);ctx.LCRShowFX.draw(kit());for(const p of s.props)if(p.feature==='container')ctx.LCRShowFX.prop(kit(),p);ctx.LCRShowFX.lights(s,(...a)=>ok([a.filter(v=>typeof v==='number')]),s.time,1);assert.equal(JSON.stringify(s),before,arena);});
  assert.ok(faces>50,arena);if(films&&arena!=='mall')assert.ok(puffs>0||arena==='ironworks',arena);
 }
});
test('the game starts events on full maps only and tells the player how to survive one',()=>{
 const g=setup({render:true});
 g.run('window.LCRShows={setup:n=>({seed:n,next:0,rest:55,count:0}),planOf:()=>({call:"TEST EVENT",name:"TEST"}),cue:()=>"MOVE",mark(){}}');
 g.run('start()');assert.equal(g.run('!!state.shows'),true);
 g.run('intro=0;mode="playing";state.events.push({type:"showWarn",x:0,y:0})');g.go(2);
 assert.equal(g.id('toast').textContent,'TEST EVENT');
 for(const kind of Object.values(Shows.SHOWS).map(p=>p.kind)){assert.ok(g.run('blowNames["'+kind+'"]'),kind);assert.ok(g.run('blowTips["'+kind+'"]'),kind);}
});
