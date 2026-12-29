'use strict';
// Build 104: daylight, torn fire, real wreckage and hits that keep the paint. Build 105 took daylight to every arena.
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {setup,source,W}=require('./game-harness.cjs');
const PREFS='lcr-prefs-v31',ARENAS=['mall','fossil','drivein','ironworks','suburbs','pier','airport'];
const Sky=(()=>{const box={};box.globalThis=box;vm.runInNewContext(source('sky.js'),box);return box.LCRSky;})();
const gl=source('roadgl.js'),sceneCode=source('scene3d.js');

// ---------------------------------------------------------------- daylight
test('every arena has daylight, and a sky that was never painted cannot be asked for',()=>{
 ARENAS.forEach((arena,i)=>{
  const s={full:true,arena,hour:2,weather:{wet:.4,rain:.6,fog:.3,storm:.5,lightning:.8}};
  assert.equal(Sky.skies(arena),3,arena);assert.equal(Sky.moods[i].length,3,arena);
  assert.equal(Sky.hour(s),2,arena);
  const w=Sky.weather(s,i),m=Sky.mood(i,2);
  assert.equal(m.day,1,arena);assert.equal(m.name,'Daylight',arena);
  assert.deepEqual([w.rain,w.storm,w.lightning],[0,0,0],arena+': no rain falls out of a blue sky');
  assert.ok(w.wet>=.4,arena+': a wet road still looks wet');
  const flat=Math.hypot(m.key[0],m.key[1])/m.key[2];assert.ok(flat>1&&flat<2.2,arena+': long shadows, not endless ones: '+flat);
 });
 for(const s of [undefined,{},{hour:2},{arena:'pier',hour:2},{arena:'pier',full:true},{arena:'pier',full:true,hour:3},{arena:'pier',full:true,hour:-1},{arena:'pier',full:true,hour:'x'}])assert.equal(Sky.hour(s),0,JSON.stringify(s));
 assert.equal(Sky.hour({full:true,hour:2}),2,'the mall state has no name, and daylight all the same');
 // The two older skies keep their light: nothing of the sun reaches them.
 for(const pair of Sky.moods)for(const m of pair.slice(0,2))assert.ok(!m.day,m.name);
});

test('daylight is only a picture, like the other skies',()=>{
 for(const arena of ARENAS){
  const run=hour=>{const s=W.create(0,arena,'classic','full');s.seed=7;if(hour)s.hour=hour;const real=Math.random;let n=1;Math.random=()=>{n=n*16807%2147483647;return n/2147483647;};try{for(let i=0;i<240;i++)W.step(s,{gas:true,fire:i%40===0,steer:i%90<20?1:0},1/60);}finally{Math.random=real;}return s.cars.map(c=>[c.x,c.y,c.a,c.hp]);};
  assert.deepEqual(run(2),run(0),arena);
 }
});

test('with weather rules on, daylight brings a dry one',()=>{
 assert.equal(W.Weather.element('drivein',2),'heat');assert.equal(W.Weather.element('pier',2),'clear');
 const rules={mall:'clear',fossil:'cold',drivein:'heat',ironworks:'heat',suburbs:'heat',pier:'clear',airport:'clear'};
 for(const arena of ARENAS){assert.equal(W.Weather.element(arena,2),rules[arena],arena);assert.ok(['clear','cold','heat'].includes(rules[arena]),'nothing falls or blows');}
 // What the first two skies bring has not moved.
 assert.deepEqual(ARENAS.map(a=>[W.Weather.element(a),W.Weather.element(a,0),W.Weather.element(a,1)].join()),['cold,cold,snow','cold,cold,fog','heat,heat,clear','heat,heat,rain','gusts,gusts,clear','storm,storm,fog','clear,clear,dust']);
 assert.equal(W.Weather.element('mall',3),null);
});

test('the sky button goes round every sky an arena has and remembers daylight',()=>{
 const q=setup({render:true});q.go();const b=q.id('matchSky'),round=n=>{q.run(`setArena(${n})`);const seen=[];for(let i=0;i<4;i++){seen.push(b.textContent);b.onclick();}return seen;};
 assert.deepEqual(round(0),['Midnight','Snow','Daylight','Midnight']);
 assert.deepEqual(round(2),['Sunset','Stars','Daylight','Sunset']);
 assert.deepEqual(round(5),['Storm','Dawn','Daylight','Storm']);
 q.run('setArena(2);setHour(2)');assert.equal(q.run('state.hour'),2);
 assert.equal(JSON.parse(q.storage.get(PREFS)).skies.drivein,2);
 q.id('start').onclick();q.run('skipIntro()');q.go(3);assert.equal(q.run('state.hour'),2,'into the match');
 const again=setup({render:true,saved:Object.fromEntries(q.storage)});again.go();again.run('setArena(2)');assert.equal(again.id('matchSky').textContent,'Daylight','still there tomorrow');
 // A save that asks for a sky that does not exist falls back to the first.
 for(const skies of [{mall:3},{fossil:9},{pier:3},{pier:-1},{pier:'2'}]){
  const p=setup({render:true,saved:{[PREFS]:JSON.stringify({skies})}});p.go();const at=ARENAS.indexOf(Object.keys(skies)[0]);
  p.run(`setArena(${at})`);assert.equal(p.id('matchSky').textContent,Sky.mood(at,0).name,JSON.stringify(skies));
 }
});

test('a race and a replay keep the daylight they were given',()=>{
 for(const go of ['startSprint()',"startEvent('combatRace')"]){
  const q=setup({render:true});q.go();q.run('setArena(2);setHour(2)');q.run(go);q.go(3);
  assert.equal(q.run('state.hour'),2,go);assert.equal(q.run('replayView({cars:state.cars}).hour'),2,go);
 }
});

test('a chapter under daylight plays on when the garage is set to another arena',()=>{
 // The garage stands at the mall under snow. The match is somewhere else, by day.
 const chapters=JSON.parse(setup().run('JSON.stringify(campaign.map(c=>[c.chapter,c.arena]))'));
 let seen=0;
 for(const [chapter,at] of chapters)if(['drivein','pier'].includes(ARENAS[at])){
  const q=setup({render:true});q.go();q.run("prefs.skies={mall:1,drivein:2,pier:2};career.story[0]='"+chapter+"';refreshCareer();setArena(0)");
  q.id('campaign').click();q.go();q.run('skipIntro()');q.go(3);
  assert.equal(q.run('state.arena'),ARENAS[at]);assert.equal(q.run('arena'),0);assert.equal(q.run('state.hour'),2,chapter);
  // Thunder reads the sky every frame, and Settings names it.
  q.run('state.weather??={wet:.2,rain:.3,fog:.1,storm:.2,lightning:.5}');q.go(5);
  q.run('refreshMatchRules()');assert.equal(q.id('matchSky').textContent,'Daylight',chapter);seen++;
 }
 assert.ok(seen>=2,'a chapter at each of the two');
});

test('Friends rooms can pick daylight on any full map',()=>{
 const q=setup({render:true});q.go();
 for(const arena of ARENAS){
  const cfg=q.run(`JSON.stringify(clampMpSettings({arena:'${arena}',size:'full',grid:4,sky:2,weather:true}))`);
  assert.equal(JSON.parse(cfg).sky,2,arena);
  const s=q.run(`buildMpBoard({arena:'${arena}',size:'full',grid:4,sky:'2'},[{seatId:0,name:'A',car:0},{seatId:1,name:'B',car:1}],7,8).s`);
  assert.equal(s.hour,2,arena);
 }
 assert.equal(JSON.parse(q.run("JSON.stringify(clampMpSettings({arena:'pier',size:'compact',sky:2}))")).sky,0,'compact maps are indoors');
 q.id('roomSize').value='full';
 for(const arena of ARENAS){
  q.id('roomArena').value=arena;q.id('roomSky').value='2';q.run('clampRoomGrid()');
  assert.equal(q.id('roomSkyThird').hidden,false,arena);assert.equal(q.id('roomSkyThird').textContent,'Daylight',arena);assert.equal(q.id('roomSky').value,'2',arena);
 }
 assert.match(source('index.html'),/<option value="2" id="roomSkyThird" hidden disabled>/);
});

test('the sun reaches every shader, and night is untouched without it',()=>{
 assert.match(gl,/uniform vec3 day;/);
 const names=gl.match(/for\(const name of \['eye','forward'[^\]]*\]/)[0];assert.ok(names.includes("'day'"),'or it would silently stay zero');
 assert.match(gl,/gl\.uniform3f\(u\.day,air\.day\|\|0,/);
 // Lamps that belong to the night go out: street pools, shop spill and neon pools.
 assert.match(gl,/vec3 localLight\(vec2 p\)\{\n if\(day\.x>0\.\)return vec3\(0\.\);/);
 assert.match(gl,/vec3 lampLight\(sampler2D map,vec2 at\)\{if\(day\.x>0\.\)return vec3\(0\.\);/);
 // A car's shadow leans the way the baked ones do.
 assert.match(gl,/air\.key\[0\]\/air\.key\[2\],air\.key\[1\]\/air\.key\[2\]/);
 // One painting for each sky an arena can have.
 assert.match(gl,/painters=\[null,null,null\]/);assert.equal(Sky.paint.length,3);
});

// ------------------------------------------------------------------ crashes
// Draws wrecks through a stand-in renderer that checks everything it is handed.
function crash({films=true,calm=false,wrecks=1,arena='drivein',hour=0,times}){
 const seen={peak:0,puffs:[],halos:[],faces:[],shades:0};let now;
 const finite=(a,what)=>{for(const n of a.flat(3))if(typeof n==='number'&&!Number.isFinite(n))assert.fail('non-finite '+what);};
 const gpu={body(){},add(){},finish(){},panel(){},scenery(){return false;},car(){return null;},films:()=>films,wheel(){},
  shade(...a){finite(a,'shade');seen.shades++;},halo(...a){finite(a,'halo');now.halos++;},face(p,col){finite(p,'face');now.faces++;now.colours.add(col);},puff(...a){finite(a,'puff');now.puffs++;}};
 const g=new Proxy({},{get:(_o,k)=>k==='measureText'?t=>({width:t.length*7}):/Gradient$/.test(String(k))?()=>({addColorStop(){}}):(...a)=>finite(a,String(k)),set:()=>true});
 const root={LCRArenas:require('../dist/arenas.js'),LCRHills:require('../dist/hills.js'),LCRSky:Sky,Wreck:W,...(films?{LCRRoad:{begin:()=>gpu,prepare(){}}}:{})};root.window=root;const box=vm.createContext(root);
 for(const f of ['landmarks','landmark-meshes','streets','scene3d'])vm.runInContext(source(f+'.js'),box);
 const s=W.create(0,arena,'classic','full');W.setupMatch(s,12,0,false);const me=s.cars[0];root.LCRStreets.prepare(s);if(hour)s.hour=hour;s.night={wrecks:[]};
 for(const c of s.cars.slice(1))c.x+=9000;
 const flashes=[],start=s.time;
 for(let i=0;i<wrecks;i++){
  const c=s.cars[1+i],x=me.x+110+i*36,y=me.y+(i%2?26:-26),z=root.LCRArenas.terrainAt(s,x,y).z;
  Object.assign(c,{x,y,z,roadZ:z,hp:0,paint:'#2f9bff'});
  s.night.wrecks.push({id:c.id,type:c.type,t:start,x,y,z,floor:z,a:c.a,vx:40,vy:0,deck:-1,lost:1,paint:c.paint});
  flashes.push({type:'wreck',x,y,z:18+z,life:.98,color:'#ff7738',time:start,car:c.id});
 }
 for(const t of times){
  s.time=start+t;now={t,puffs:0,halos:0,faces:0,colours:new Set()};const before=JSON.stringify(s);
  root.LCR3D.draw(g,s,{w:1280,h:720,dt:.08,mode:'playing',flashes:flashes.filter(e=>s.time-e.time<e.life),shake:0,calm});
  assert.equal(JSON.stringify(s),before,'drawing never edits the match');seen.peak=Math.max(seen.peak,now.puffs);seen.puffs.push(now.puffs);seen.halos.push(now.halos);seen.faces.push(now);
 }
 return seen;
}
const every=(to,step=.1)=>Array.from({length:Math.round(to/step)},(_,i)=>.02+i*step);

test('an explosion burns fast and its smoke hangs about, then goes',()=>{
 const {puffs}=crash({times:[0,.1,.3,1,2.5,4,9]});
 assert.ok(puffs[1]>12,'flames at once: '+puffs);assert.ok(puffs[4]>4,'still smoking after two seconds and a half: '+puffs);
 assert.ok(puffs[5]>puffs[6],'and thinning out: '+puffs);
});

test('five wrecks at once fit what the renderer can draw',()=>{
 const limit=+gl.match(/look=program\(puffVS,puffFS\),SIZE=\d+,MOST=(\d+)/)[1];
 const pile=crash({wrecks:5,times:every(6,.2)});
 assert.ok(pile.peak<limit,'peak '+pile.peak+' of '+limit);
});

test('calm effects keep the fire but not the flash of spikes',()=>{
 const full=crash({times:every(3,.2)}),calm=crash({calm:true,times:every(3,.2)}),sum=a=>a.reduce((n,v)=>n+v,0);
 assert.ok(sum(calm.puffs)>0);assert.ok(sum(calm.puffs)<sum(full.puffs)*.75);assert.ok(sum(calm.faces.map(f=>f.faces))<sum(full.faces.map(f=>f.faces)));
});

test('a wreck throws parts you can name, in its own paint, on hills and on a pier',()=>{
 for(const arena of ['drivein','pier','suburbs']){
  const seen=crash({arena,times:[0,.2,.6,1.2,2.4,4]}),colours=new Set(seen.faces.flatMap(f=>[...f.colours]));
  assert.ok(colours.has('#cfcac4'),arena+': chrome on the bumper');assert.ok(colours.has('#7c7470'),arena+': an exhaust');
  assert.ok(seen.shades>0,arena+': parts that came to rest sit on the road');
 }
});

test('the simple picture still draws a crash, and knows no daylight',()=>{
 const plain=crash({films:false,hour:2,times:[0,.2,.8,2,4]});assert.equal(plain.peak,0);
 assert.match(sceneCode,/const sunUp=s=>!!gpu&&/);
});

test('a hit adds light to the paint instead of painting over it',()=>{
 const flash=gl.slice(gl.indexOf(' if(wreck.w>0.){\n  // A hit burns'));const part=flash.slice(0,flash.indexOf('\n }\n'));
 assert.match(part,/lit\+=vec3/);assert.doesNotMatch(part,/lit=mix\(/);
});
