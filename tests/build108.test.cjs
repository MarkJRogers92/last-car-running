'use strict';
// Build 108: wind in the trees, leaves and birds on the road, and a campaign
// that runs from sundown to sunrise.
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {setup,source,W,A}=require('./game-harness.cjs');
globalThis.LCRArenas??=A;globalThis.LCRHills??=require('../dist/hills.js');globalThis.LCRImpact??=require('../dist/impact.js');
const P=require('../dist/props.js'),Wild=require('../dist/wildlife.js');
const ARENAS=['mall','fossil','drivein','ironworks','suburbs','pier','airport'];
const Sky=(()=>{const box={};box.globalThis=box;vm.runInNewContext(source('sky.js'),box);return box.LCRSky;})();
const gl=source('roadgl.js'),scene=source('scene3d.js');
const full=id=>W.create(0,id,'explore','full');
const ground=(s,x,y)=>s.hills?.length?A.terrainAt(s,x,y).z:0;

// Hands the birds and leaves everything they ask for, and checks what they draw.
function outing(s,more={}){
 const out={faces:0,puffs:0,shades:0},ok=(a,what)=>{for(const n of a.flat(4))if(typeof n==='number'&&!Number.isFinite(n))assert.fail('non-finite '+what);};
 const kit={s,me:s.cars[0],cam:{x:s.cars[0].x,y:s.cars[0].y,z:60},F:[1,0],R:[0,1],time:0,quiet:false,calm:false,plain:false,visible:()=>true,floor:(x,y)=>ground(s,x,y),
  face(q,col,light=1){ok(q,'face');ok([light],'light');assert.match(col,/^#[0-9a-f]{6}$/);out.faces++;},puff(...a){ok(a,'puff');out.puffs++;},shade(...a){ok(a,'shade');out.shades++;},...more};
 out.go=(seconds,look={},flashes=[])=>{for(let i=0;i<Math.round(seconds*60);i++){s.time+=1/60;kit.time=s.time;Wild.draw(kit,{air:Wild.wind(s,{storm:0},kit.calm),wx:{wet:0,storm:0},sunny:true,light:true,flashes,...look});}};
 out.kit=kit;return out;
}
// Every car far from everything, so nothing startles a bird by chance.
const clear=s=>{s.cars.forEach((c,i)=>Object.assign(c,{x:s.bounds.left-4000-i*90,y:s.bounds.top-4000,vx:0,vy:0,z:0}));return s;};
const facesNear=(o,x,y,r)=>{let low=0,high=0;o.kit.face=q=>{const [X,Y,Z]=q[0];if(Math.hypot(X-x,Y-y)<r&&Z-ground(o.kit.s,X,Y)>1.2)Z-ground(o.kit.s,X,Y)<9?low++:high++;};return ()=>{const r=[low,high];low=high=0;return r;};};

// ---------------------------------------------------------------- the campaign
const HOURS=[['fossil',3,'Sundown'],['drivein',0,'Sunset'],['mall',0,'Midnight'],['ironworks',1,'Rain'],['pier',0,'Storm'],['airport',0,'Last call'],['suburbs',3,'Sunrise']];
test('the seven chapters run from sundown to sunrise, whatever sky the garage is set to',()=>{
 const stops=JSON.parse(setup().run('JSON.stringify(campaign)'));let last=0;
 stops.forEach((stop,i)=>{
  const [arena,sky,name]=HOURS[i],[,h,m,half]=stop.time.match(/^(\d+):(\d\d) (AM|PM)$/);
  // Counted from noon, so the clock only ever moves forward through the night.
  const clock=(+h%12)*60+ +m+(half==='AM'?720:0);assert.ok(clock>last,stop.time);last=clock;
  const q=setup({render:true});q.go();q.run("prefs.skies={mall:1,fossil:2,drivein:2,ironworks:2,suburbs:2,pier:1,airport:1};career.story[0]='"+stop.chapter+"';refreshCareer()");
  q.id('campaign').click();q.go();
  assert.equal(q.run("state.arena||'mall'"),arena);assert.equal(q.run('state.hour||0'),sky,arena);
  assert.equal(Sky.hour({full:true,campaign:true,arena,hour:sky}),sky);assert.equal(Sky.mood(ARENAS.indexOf(arena),sky).name,name);
  assert.match(q.id('loadMode').textContent,new RegExp('chapter '+(i+1)+' of 7$'));assert.equal(q.id('loadRule').textContent,'It is '+stop.time+'.');
  // Going back to the garage finds the sky that was picked there.
  const own=arena==='mall'||arena==='pier'||arena==='airport'?1:2;
  q.run('skipIntro()');q.go(3);q.run('pause()');q.run('refreshMatchRules()');assert.equal(q.id('matchSky').textContent,name,'Settings names the sky overhead');
  q.run('returnToGarage()');assert.equal(q.run("prefs.skies['"+arena+"']"),own);
 });
});

test('the two new skies belong to the chapters and to nothing else',()=>{
 for(const arena of ARENAS){
  const own=arena==='fossil'||arena==='suburbs';
  assert.equal(Sky.hour({full:true,arena,hour:3,campaign:true}),own?3:0,arena);
  assert.equal(Sky.hour({full:true,arena,hour:3}),0,arena+' outside the campaign');assert.equal(Sky.hour({arena,hour:3,campaign:true}),0,arena+' on a small map');
  assert.equal(Sky.skies(arena),3,arena+' still offers three in the garage');
 }
 for(const [venue,m] of Object.entries(Sky.chapters)){
  // They have all a mood needs, and count as evening: lamps and windows are lit.
  for(const k of Object.keys(Sky.mood(+venue,1)))assert.ok(k in m,m.name+' '+k);
  assert.ok(!m.day);assert.ok(m.tint[0]>m.tint[2]*1.8,m.name+' is lit by a low sun');
  const flat=Math.hypot(m.key[0],m.key[1])/m.key[2];assert.ok(flat>2.6&&flat<4.5,m.name+' '+flat);
  const turn=Math.atan2(m.key[1],m.key[0])-Math.atan2(m.to[1],m.to[0]);assert.ok(Math.abs(turn)<.05,m.name+': the glow is where the sun is');
  const w=Sky.weather({full:true,campaign:true,arena:ARENAS[venue],hour:3,weather:{wet:.4,rain:.7,storm:.5,lightning:.5}},+venue);
  assert.deepEqual([w.wet,w.rain,w.storm,w.lightning],[.4,0,0,0],m.name);
 }
 // Neither counts as day or as the arena's own night in the shaders.
 assert.match(gl,/LCRSky\.paint\[hour\]\|\|root\.LCRSky\.storyPaint/);assert.match(gl,/uniform1i\(painter\.hour,hour>2\?-1:hour\)/);assert.match(gl,/uniform1i\(u\.hour,Math\.min\(hour,hour>2\?1:2\)\)/);
 assert.ok(!/\bdark\s*=|float dark[^(]/.test(Sky.storyPaint));
});

test('a chapter on a small map has no sky to change, and other modes keep the player’s choice',()=>{
 const q=setup({render:true});q.go();q.run('prefs.skies={fossil:2};full=false;sizeButton.setAttribute("aria-pressed","false")');q.id('campaign').click();q.go();
 assert.ok(!q.run('state.full'));assert.equal(q.run('state.hour'),undefined);assert.equal(q.id('loadRule').textContent,'');
 const z=setup({render:true});z.go();z.run('prefs.skies={fossil:2};setArena(1);start()');z.go();assert.equal(z.run('state.hour'),2);
});

// ------------------------------------------------------------------- the wind
test('the wind bends plants, dies down in Calm and stops for reduced motion',()=>{
 for(const arena of ARENAS){
  const s=full(arena),a=Wild.wind(s,{storm:0},false),b=Wild.wind(s,{storm:1},false),c=Wild.wind(s,{storm:0},true);
  assert.ok(Math.abs(Math.hypot(a.x,a.y)-1)<1e-9);assert.ok(a.k>.4&&a.k<1.2,arena);assert.ok(b.k>a.k);assert.ok(Math.abs(c.k-a.k/2)<1e-9);
 }
 assert.match(scene,/const breeze=o\.reduce\|\|!root\.LCRWild\?null:/);
 // A uniform that is missing from this list silently stays zero.
 const names=gl.match(/for\(const name of \[([^\]]+)\]\)u\[name\]/)[1];assert.match(names,/'breeze'/);assert.match(names,/'finishKind'/);
 assert.match(gl,/uniform4f\(u\.breeze,breeze\?\.x\|\|0,breeze\?\.y\|\|0,breeze\?\.k\|\|0,time\|\|0\)/);
 assert.match(gl,/if\(finishKind>2\.5&&breeze\.z>0\.\)world\+=blown\(/);
});

test('tumbleweeds keep to open ground, roll across roads and leave the match alone',()=>{
 const s=full('drivein'),before=JSON.stringify(s),air=Wild.wind(s,{storm:0},false),list=Wild.lanes(s);
 assert.ok(list.length>=8,'lanes: '+list.length);
 const solid=(x,y)=>s.props.some(p=>!p.broken&&x>p.x&&x<p.x+p.w&&y>p.y&&y<p.y+p.h);let seen=0,went=0,old=new Map();
 const time=s.time;
 for(let i=0;i<60*20;i++){
  // One that ran out of road starts again out of sight, so compare only with the last frame.
  s.time+=1/60;const now=new Map();
  for(const o of Wild.weeds(s,air)){
   seen++;assert.ok([o.x,o.y,o.z,...o.q].every(Number.isFinite));assert.ok(Math.abs(Math.hypot(...o.q)-1)<1e-6);
   assert.ok(!solid(o.cx,o.cy),'inside a wall');assert.ok(o.cz>=ground(s,o.cx,o.cy)+6);assert.ok(o.reach>0);
   if(old.has(o))went=Math.max(went,Math.hypot(o.cx-old.get(o)[0],o.cy-old.get(o)[1]));now.set(o,[o.cx,o.cy]);
  }
  old=now;
 }
 assert.ok(seen>1000);assert.ok(went>1&&went<6,'a step of '+went);
 s.time=time;assert.equal(JSON.stringify(s),before);
 for(const arena of ARENAS)if(arena!=='drivein')assert.equal(Wild.weeds(full(arena),air).length,0,arena);
 assert.equal(Wild.weeds(W.create(0,'drivein','classic'),air).length,0,'not on a small map');
});

// ------------------------------------------------------------------ the birds
test('birds feed on open ground by the roads of every arena, clear of the grid',()=>{
 for(const arena of ARENAS){
  const s=full(arena),list=Wild.homes(s);
  assert.ok(list.length>=16,arena+' '+list.length);assert.ok(list.some(f=>P.roadGap(s,f.x,f.y)<0),arena+': some are in the road');
  // The last map asked for is remembered, so ask for another one in between.
  Wild.homes(full(arena==='mall'?'pier':'mall'));const again=Wild.homes(full(arena));
  assert.notEqual(again,list);assert.deepEqual(again,list,arena+': always the same places');
  list.forEach((f,i)=>{
   assert.ok(Wild.BIRDS[f.kind]?.n>0,f.kind);assert.ok(P.open(s,f.x,f.y,13,-1e4),arena);
   for(const [x,y] of s.starts.flat())assert.ok(Math.hypot(x-f.x,y-f.y)>=230,arena);
   for(const g of list.slice(i+1))assert.ok(Math.hypot(g.x-f.x,g.y-f.y)>=560,arena);
  });
 }
});

test('a flock goes up when a car comes, circles, and settles again when it has gone',()=>{
 for(const arena of ['mall','fossil','pier']){
  const s=clear(W.create(0,arena,'classic','full')),f=Wild.homes(s)[0],o=outing(s),car=s.cars[1];Object.assign(o.kit.cam,{x:f.x-150,y:f.y,z:60+ground(s,f.x,f.y)});
  const count=facesNear(o,f.x,f.y,110);
  // Leaves drift through as well, so look at how many faces there are, not at one.
  o.go(1);let [low,high]=count();assert.ok(low>200,arena+' on the ground: '+low);const rest=low;
  Object.assign(car,{x:f.x-120,y:f.y,vx:380,vy:0,z:ground(s,f.x,f.y),hp:100});o.go(.9);
  car.x=s.bounds.left-5000;car.vx=0;count();
  o.go(1);[low,high]=count();assert.ok(low<rest*.35,arena+' still down: '+low+' of '+rest);
  o.go(34);count();o.go(1);[low]=count();assert.ok(low>rest*.6,arena+' back again: '+low+' of '+rest);
 }
});

test('a blast close by puts them up too, and one a long way off does not',()=>{
 for(const [far,up] of [[200,true],[900,false]]){
  const s=clear(full('suburbs')),f=Wild.homes(s)[1],o=outing(s),count=facesNear(o,f.x,f.y,110);Object.assign(o.kit.cam,{x:f.x-150,y:f.y,z:60+ground(s,f.x,f.y)});
  o.go(1);const [rest]=count();o.go(1.6,{},[{type:'blast',x:f.x+far,y:f.y,z:0,time:s.time}]);count();o.go(.5);const [low]=count();
  assert.equal(low<rest*.25,up,far+': '+low+' of '+rest);
 }
});

test('leaves, dust and birds never touch the match, in any arena, light or setting',()=>{
 for(const arena of ARENAS)for(const [more,look] of [[{},{}],[{calm:true},{sunny:false,light:false}],[{plain:true,puff:undefined,shade:undefined},{sunny:false}]]){
  const s=full(arena),f=Wild.homes(s)[2],o=outing(s,more);Object.assign(s.cars[0],{x:f.x-60,y:f.y,vx:300,vy:20});Object.assign(o.kit.cam,{x:f.x-150,y:f.y});
  const time=s.time,before=JSON.stringify(s);o.go(1.5,look);
  assert.ok(o.faces>0,arena);
  // A replay winds the clock back. Nothing may break or run away.
  s.time=time;o.go(.2,look);s.time=time;assert.equal(JSON.stringify(s),before,arena);
  assert.ok(o.puffs/102<=60,arena+' puffs a frame: '+o.puffs/102);
  if(more.plain||!['drivein','ironworks','airport'].includes(arena))assert.equal(o.puffs,0,arena);
 }
 // None on the small indoor maps, or when the picture asks for quiet.
 for(const [s,more] of [[W.create(0,'mall','classic'),{}],[full('mall'),{quiet:true}]]){const o=outing(s,more);o.go(.2);assert.equal(o.faces,0);}
});

test('wet ground holds its dust down',()=>{
 const s=full('drivein'),o=outing(s);Object.assign(o.kit.cam,{x:s.cars[0].x,y:s.cars[0].y});o.go(4);assert.ok(o.puffs>0);
 const n=o.puffs;o.go(4,{wx:{wet:.6,storm:0}});assert.equal(o.puffs,n);
});

test('a gust late in a match does not throw the dust about',()=>{
 for(const arena of ['drivein','ironworks','airport']){
  const s=clear(full(arena)),places=new Map();s.element='dust';s.time=200;let now=new Map(),far=0,shoved=0,seen=0;
  // The turn of a puff, less what time adds to it, says which one it is.
  const o=outing(s,{puff:(kind,frame,x,y,z,size,turn)=>now.set((turn-s.time*.25).toFixed(3),[x,y])});
  Object.assign(o.kit.cam,{x:(s.bounds.left+s.bounds.right)/2,y:(s.bounds.top+s.bounds.bottom)/2});
  for(let i=0;i<60*18;i++){
   now=new Map();o.go(1/60);if(LCRImpact.gust(s)?.force>0)shoved++;
   for(const [id,[x,y]] of now){const was=places.get(id);if(was){seen++;far=Math.max(far,Math.hypot(x-was[0],y-was[1]));}}
   places.clear();for(const e of now)places.set(...e);
  }
  assert.ok(shoved>60&&seen>1000,arena+' '+shoved+' '+seen);assert.ok(far<4,arena+': a puff jumped '+far.toFixed(1));
 }
});

test('the whole scene draws with them on the simple picture, and without them for reduced motion',()=>{
 for(const [arena,hour,campaign] of [['fossil',3,true],['suburbs',3,true],['drivein',0,false],['airport',1,false]]){
  const g=new Proxy({},{get:(_o,k)=>k==='measureText'?t=>({width:t.length*7}):/Gradient$/.test(String(k))?()=>({addColorStop(){}}):(...a)=>{for(const n of a)if(typeof n==='number'&&!Number.isFinite(n))assert.fail('non-finite '+String(k));},set:()=>true});
  const root={LCRArenas:A,LCRHills:require('../dist/hills.js'),LCRSky:Sky,LCRProps:P,Wreck:W};root.window=root;const box=vm.createContext(root);
  for(const f of ['landmarks','landmark-meshes','streets','wildlife','scene3d'])vm.runInContext(source(f+'.js'),box);
  let calls=0;const draw=root.LCRWild.draw;root.LCRWild.draw=(...a)=>{calls++;assert.equal(a[0].plain,true);return draw(...a);};
  const s=full(arena);root.LCRStreets.prepare(s);if(hour)s.hour=hour;if(campaign)s.campaign=true;const before=JSON.stringify(s);
  for(const o of [{},{calm:true},{reduce:true},{mode:'garage'}])root.LCR3D.draw(g,s,{w:1280,h:720,dt:.02,mode:'playing',flashes:[],shake:0,...o});
  assert.equal(calls,2,arena);assert.equal(JSON.stringify(s),before,arena);
 }
});

test('the new file is loaded before the scene and kept for offline play',()=>{
 const html=source('index.html'),at=f=>html.indexOf('src="'+f+'.js?');
 assert.ok(at('props')<at('wildlife')&&at('wildlife')<at('scene3d'));assert.match(source('sw.js'),/show-fx wildlife fittings/);
});
