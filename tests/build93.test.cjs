'use strict';
// Build 93: drivers behind glass, own fire, the last flat plants, two skies per arena and a lit turntable.
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {setup,source,W}=require('./game-harness.cjs');
globalThis.LCRArenas??=require('../dist/arenas.js');globalThis.LCRHills??=require('../dist/hills.js');
const P=require('../dist/props.js');
const PREFS='lcr-prefs-v31',ARENAS=['mall','fossil','drivein','ironworks','suburbs','pier'];
const Sky=(()=>{const box={};box.globalThis=box;vm.runInNewContext(source('sky.js'),box);return box.LCRSky;})();
const plain=v=>JSON.parse(JSON.stringify(v));
const gl=source('roadgl.js');

// ------------------------------------------------------------------- skies
test('the six skies everybody knows keep their numbers, all seven arenas have a second one, and two have daylight',()=>{
 assert.equal(Sky.moods.length,7);assert.equal(Sky.paint.length,3);
 // Air, key direction, key colour and grade of the first sky, as Build 92 drew them.
 const was=[
  [[.106,.098,.172],[.80,-.36,.45],[.62,.38,.74],[[.010,.004,.026],[1.03,.99,1.02],.80]],
  [[.149,.255,.347],[.94,.31,.40],[.40,.62,.78],[[0,.014,.026],[1.05,1.01,.95],.76]],
  [[.317,.15,.215],[.76,-.63,.24],[1.25,.52,.24],[[.020,.002,.022],[1.06,.99,.96],.82]],
  // Build 94 cooled what the dusk leaves in shade: road, brick and haze were one brown.
  [[.190,.118,.150],[.80,.24,.42],[1.18,.50,.20],[[.010,.008,.016],[1.05,1,.96],.80]],
  [[.114,.129,.212],[.83,.50,.48],[.46,.56,.90],[[.002,.008,.030],[1.05,1,.95],.76]],
  [[.090,.179,.223],[.63,.72,.38],[.55,.94,.93],[[.002,.014,.020],[1.02,1.01,1.04],.84]]
 ];
 const names=new Set();
 Sky.moods.forEach((pair,i)=>{
  // Build 104 gave the Drive-In and the Pier a third sky, daylight.
  assert.equal(pair.length,i===2||i===5?3:2);
  const m=pair[0];if(was[i])assert.deepEqual(plain([m.air,m.key,m.tint,m.look]),was[i],m.name);
  assert.deepEqual(plain([m.snow,m.weather??null]),[0,null],m.name+' leaves the weather alone');
  if(was[i]&&i!==3)assert.deepEqual(plain([m.fill,m.ground]),[[1,1,1],[1,1,1]],m.name+' leaves the ground alone');
  for(const q of pair){
   names.add(q.name);assert.ok(q.name.length<=10,q.name+' fits on its button');
   for(const [k,n] of [['air',3],['to',2],['glow',3],['key',3],['tint',3],['cloud',4],['warm',3],['sheen',3],['fill',3],['ground',3]])assert.ok(q[k].length===n&&q[k].every(Number.isFinite),q.name+' '+k);
   assert.ok(q.key[2]>0,q.name+' is lit from above');
  }
  for(const q of pair.slice(1))for(const k of ['wet','rain','fog','storm'])assert.ok(q.weather[k]>=0,q.name+' '+k);
 });
 assert.equal(names.size,15);
});

test('a second sky is only a picture: the match never reads it, and the road never looks drier than it is',()=>{
 for(const f of ['world','arenas','dynamics','traffic','race','sprint','routes','airwaves','collapse','shows','signal','night','impact','motion','panel-damage'])assert.doesNotMatch(source(f+'.js'),/\.hour\b/,f);
 const wet={wet:.7,rain:.5,fog:.2,storm:.4,lightning:.9};
 ARENAS.forEach((id,i)=>{
  const s={full:true,arena:id,weather:{...wet}};
  assert.equal(Sky.weather(s,i),s.weather,'the first sky draws the match as it is');
  s.hour=1;const w=Sky.weather(s,i);
  assert.ok(w.wet>=wet.wet,id);assert.deepEqual(s.weather,wet,id+' leaves the match alone');
  for(const v of Object.values(w))assert.ok(Number.isFinite(v),id);
 });
 assert.equal(Sky.hour({hour:1}),0,'compact maps are indoors');assert.equal(Sky.hour({hour:1,full:true}),1);assert.equal(Sky.hour({full:true}),0);
 // Two boards that differ only in the sky play out the same.
 const run=hour=>{const s=W.create(0,'pier','classic','full');s.seed=7;if(hour)s.hour=1;const real=Math.random;let n=1;Math.random=()=>{n=n*16807%2147483647;return n/2147483647;};try{for(let i=0;i<240;i++)W.step(s,{gas:true,steer:i%90<20?1:0},1/60);}finally{Math.random=real;}return s.cars.map(c=>[c.x,c.y,c.a,c.hp]);};
 assert.deepEqual(run(true),run(false));
});

test('the sky button sits beside Start match and each arena remembers its choice',()=>{
 const q=setup({render:true});q.go();
 const b=q.id('matchSky');assert.equal(b.textContent,'Midnight');assert.equal(q.run('state.hour'),undefined);
 b.onclick();assert.equal(b.textContent,'Snow');assert.equal(q.run('state.hour'),1);assert.match(b.attrs['aria-label'],/not the rules/);
 assert.deepEqual(JSON.parse(q.storage.get(PREFS)).skies,{mall:1});
 q.run('setArena(1)');assert.equal(b.textContent,'Aurora');assert.equal(q.run('state.hour'),undefined);
 q.run('setArena(0)');assert.equal(b.textContent,'Snow');
 q.id('start').onclick();q.run('skipIntro()');q.go(3);assert.equal(q.run('state.hour'),1,'into the match');
 b.onclick();assert.equal(b.textContent,'Snow','not while driving');
 // Simple graphics have one sky per arena.
 q.run("window.LCRRoad={plain:()=>false,waiting:()=>false};refreshMatchRules()");assert.equal(b.hidden,false);
 q.run("window.LCRRoad.plain=()=>true;refreshMatchRules()");assert.equal(b.hidden,true);
 const again=setup({render:true,saved:Object.fromEntries(q.storage)});again.go();assert.equal(again.id('matchSky').textContent,'Snow','still there tomorrow');
});

test('sprints, races, convoys and the replay stay under the chosen sky',()=>{
 for(const go of ['startSprint()',"startEvent('combatRace')","startEvent('convoy')","startEvent('raid')"]){
  const q=setup({render:true});q.go();q.run('setHour(1)');q.run(go);q.go(3);
  assert.equal(q.run('state.hour'),1,go);assert.equal(q.run('replayView({cars:state.cars}).hour'),1,go);
 }
 const q=setup({render:true});q.go();q.run("startEvent('combatRace')");q.go(3);assert.equal(q.run('state.hour'),undefined);
});

test('a damaged save cannot pick a sky that does not exist',()=>{
 for(const skies of [null,7,'x',[],{mall:2},{mall:'1'},{nowhere:1}]){
  const q=setup({render:true,saved:{[PREFS]:JSON.stringify({skies})}});q.go();
  assert.equal(q.id('matchSky').textContent,'Midnight',JSON.stringify(skies));assert.equal(q.run('state.hour'),undefined);
 }
});

// ------------------------------------------------------------------ plants
const packs=['prop-models.js','yard-models.js'].map(f=>{const w={};vm.runInNewContext(source(f),{window:w});return Object.values(w)[0];});
const model=name=>packs.map(p=>p.models[name]).find(Boolean);

test('potted and promenade plants are cut-out leaves on the shared sheet, at the size of the old ones',()=>{
 const yard=packs[1],four=Object.keys(yard.models).filter(k=>yard.models[k].leafy===4).sort();
 assert.deepEqual(four,['blooms','cycad','landmark-palm','palmpot']);
 for(const k of four){assert.equal(yard.models[k].lod.length,3,k);assert.equal(yard.models[k].skin,undefined,k);}
 const pot=yard.models.palmpot;
 for(const [k,lo,hi] of [[0,-15.8,21.6],[1,-17.5,19.5]])assert.ok(pot.lo[k]>lo-8&&pot.hi[k]<hi+8,'the pot plant spreads '+pot.lo[k]+' to '+pot.hi[k]);
 assert.ok(Math.abs(pot.hi[2]-38)<3.2);
 assert.ok(source('yard-models.js').length<1.5*2**20,'the second pack stays light');
});

test('eight cycads stand round the Rex, palms line the pier, and flowers fill the tubs',()=>{
 const all=Object.fromEntries(ARENAS.map(id=>{const s=W.create(0,id,'classic','full');return [id,[...P.fixed(s),...P.layout(s),...P.cover(s)]];}));
 const count=(id,m)=>all[id].filter(q=>q.m===m).length;
 assert.equal(count('fossil','cycad')%8,0);assert.ok(count('fossil','cycad')>=8);
 assert.ok(count('pier','landmark-palm')>0);
 for(const id of ARENAS)for(const q of all[id]){assert.notEqual(q.m,'tub',id);assert.ok([q.x,q.y,q.z||0].every(Number.isFinite));if(q.m==='cycad'||q.m==='blooms'||q.m==='landmark-palm')assert.ok(model(q.m),q.m);}
});

test('roof planters hold real shrubs that belong to their building',()=>{
 const box={};box.globalThis=box;box.window=box;vm.runInNewContext(source('dressing.js'),box);
 const D=box.LCRDressing,s=W.create(0,'mall','classic','full'),none=()=>{};
 const go=()=>D.draw({s,face:none,box:none,stroke:none,halo:none,group:(x,y,r,emit)=>emit()});
 go();const first=plain(D.potted.map(({own,...q})=>q));
 assert.ok(first.length>=3&&first.length%3===0,String(first.length));
 for(const q of D.potted){assert.equal(q.m,'shrub');assert.ok(q.z>80,'up on the roof');const p=q.own;assert.ok(q.x>p.x&&q.x<p.x+p.w&&q.y>p.y&&q.y<p.y+p.h);}
 go();assert.deepEqual(plain(D.potted.map(({own,...q})=>q)),first,'the same map dresses alike, and nothing is planted twice');
 assert.match(gl,/standing\.push\(\.\.\.\(root\.LCRDressing\?\.potted\|\|\[\]\)\);stock\?\.fill\(standing\)/);
});

// -------------------------------------------------------------------- fire
test('a blast lights things up without bleaching them, and keeps its colour',()=>{
 assert.match(gl,/vec3 tame\(vec3 c,float k\)\{return c\/\(1\.\+max\(c\.r,max\(c\.g,c\.b\)\)?\*k\);\}/);
 const tame=(c,k)=>c.map(v=>v/(1+Math.max(...c)*k));
 for(const power of [.2,1,8,200]){const c=[1,.55,.2].map(v=>v*power),t=tame(c,.6);assert.ok(Math.max(...t)<1/.6);assert.ok(Math.abs(t[1]/t[0]-.55)<1e-9,'orange stays orange');}
 assert.match(source('effects.js').slice(0,120),/build93-fire\.py/);
});

// -------------------------------------------------------- cars and showroom
test('every cabin fits inside its own car, with the driver between the doors',()=>{
 const cabins=vm.runInNewContext(gl.match(/const cabins=(\[\[[\s\S]*?\]\]);/)[1]);
 assert.equal(cabins.length,11);
 cabins.forEach((room,i)=>{
  if(!room)return; // the Ironclad has slits, not windows
  const w={};w.window=w;vm.runInNewContext(source('car-'+i+'.js'),w);
  const {lo,hi}=w.LCRCars[i],[rear,front,sill,roof,half,seat]=room;
  assert.ok(front-rear>10&&roof-sill>5&&half>6,i+' has room');assert.ok(seat>rear&&seat<front,i+' has a driver inside');
  assert.ok(rear>lo[0]&&front<hi[0]&&sill>lo[2]&&roof<hi[2]&&half<hi[1]&&-half>lo[1],i+' stays inside its shell '+[lo,hi]);
 });
 for(const u of ['cabin','seat','studio','hour','keyDir','airTo','snow'])assert.match(gl,new RegExp("'"+u+"'"),u+' is looked up');
});

test('the showroom lights burn in the garage and nowhere else',()=>{
 assert.match(gl,/gl\.uniform1f\(u\.studio,mode==='garage'\?1:0\)/);
 assert.equal(gl.match(/uniform float studio/g).length,1);
 // Every use is behind the switch, so a match is drawn as before.
 for(const line of gl.split('\n').filter(l=>/houseLights\(/.test(l)&&!/^float houseLights/.test(l)))assert.match(line,/\*=houseLights|\*houseLights/);
 assert.match(gl,/float houseLights\(vec2 p\)\{return studio>0\.\?[^\n]*:1\.;\}/);
});

test('a shader that joins late is told how far reflections reach',()=>{
 const src=gl.slice(gl.indexOf('let activeReflectionReach=0'),gl.indexOf(' function begin({ctx'));
 const sent=[],looks=[{p:'road',reflectionReach:'road'}];
 const set=vm.runInNewContext('(()=>{'+src+'return setReflectionReach;})()',{looks,gl:{useProgram(){},uniform1f:(u,v)=>sent.push([u,v])}});
 set(2820);set(2820);assert.deepEqual(sent.splice(0),[['road',2820]]);
 looks.push({p:'models',reflectionReach:'models'});
 set(2820);assert.deepEqual(sent.splice(0),[['road',2820],['models',2820]],'props in puddles');
 set(2820);assert.deepEqual(sent,[]);
});

test('route arrows are chevrons longer than they are wide',()=>{
 const src=source('scene3d.js'),line=src.slice(src.indexOf('function routeArrows')).match(/face\(\[at\(d\+(\d+),0\),at\(d-(\d+),side\*(\d+)\),at\(d-(\d+),side\*\3\)/);
 assert.ok(+line[1]+ +line[4]>2*line[3]*.95,'long enough to read from a low camera');
});
