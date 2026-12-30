'use strict';
// Build 92: your keys, mouse look, watching the finish, and leafier plants.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {setup,source,W,A}=require('./game-harness.cjs');
const PREFS='lcr-prefs-v31';
const drive=more=>{const q=setup({focus:true,...more});q.go();q.id('start').onclick();q.run('skipIntro()');q.go(3);return q;};
const hold=(q,key,code,seen)=>{q.key(key,'keydown',{code});const v=seen();q.key(key,'keyup',{code});return v;};
const keysPage=q=>{q.id('settingsOpen').onclick();q.id('keysButton').onclick();};
const slot=(q,action,n)=>q.run(`bindButton('${action}',${n})`);
const bind=(q,action,n,key,code)=>{slot(q,action,n).onclick();q.key(key,'keydown',{code});q.key(key,'keyup',{code});};

test('Tab is a second Boost key, and Shift still works',()=>{
 const q=drive(),boost=()=>q.run('input().boost');
 assert.ok(q.key('Tab','keydown',{code:'Tab'}),'Tab must not walk off to a button');assert.ok(boost());
 q.key('Shift','keydown',{code:'ShiftLeft'});q.key('Tab','keyup',{code:'Tab'});assert.ok(boost(),'Shift is still down');
 q.key('Shift','keyup',{code:'ShiftLeft'});assert.ok(!boost());
 q.key('Escape');assert.ok(!q.key('Tab','keydown',{code:'Tab'}),'Tab moves between buttons in a menu');
});

test('every key does what it did until somebody changes it',()=>{
 const q=drive(),see=e=>()=>q.run('!!input().'+e)||q.run('input().'+e);
 assert.equal(hold(q,'w','KeyW',see('gas')),true);assert.equal(hold(q,'ArrowUp','ArrowUp',see('gas')),true);
 assert.ok(hold(q,' ','Space',see('fire')));assert.ok(hold(q,'x','KeyX',see('drift')));assert.ok(hold(q,'e','KeyE',see('special')));
 assert.equal(hold(q,'A','KeyA',()=>q.run('input().steer')),-1,'capitals count too');
 assert.equal(JSON.parse(q.storage.get(PREFS)||'{}').keys,undefined,'nothing is saved until it is changed');
});

test('a new key takes over, is remembered, and shows on the dash and in the Controls',()=>{
 const q=setup({focus:true});q.go();keysPage(q);
 bind(q,'fire',0,'t','KeyT');bind(q,'freeze',0,';','Semicolon');
 assert.equal(slot(q,'fire',0).textContent,'T');assert.equal(slot(q,'freeze',0).textContent,';');
 assert.match(q.id('helpKey-fire').textContent,/^T$/);
 const saved=q.storage.get(PREFS),p=drive({saved:{[PREFS]:saved}});
 assert.ok(hold(p,'t','KeyT',()=>p.run('input().fire')));assert.ok(!hold(p,' ','Space',()=>p.run('input().fire')),'the old key is free');
 p.key(':','keydown',{code:'Semicolon'});assert.equal(p.run('tapFreeze'),true,'Shift changes the character, not the key');
 p.go(2);assert.equal(p.id('keyFreeze').textContent,';');
});

test('a key does one job. Taking one swaps it with the old one',()=>{
 const q=setup({focus:true});q.go();keysPage(q);
 bind(q,'boost',0,'q','KeyQ');
 assert.equal(slot(q,'boost',0).textContent,'Q');assert.equal(slot(q,'weapon',0).textContent,'Shift');
 assert.match(q.id('keysNote').textContent,/Next weapon/);
 bind(q,'hop',1,'g','KeyG');
 assert.equal(slot(q,'hop',1).textContent,'G');assert.equal(slot(q,'mine',0).textContent,'Set');
 assert.equal(slot(q,'mine',0).attrs['data-empty'],'true');assert.match(q.id('keysNote').textContent,/Rear mine has no key/);
 q.id('keysReset').onclick();
 assert.equal(slot(q,'boost',0).textContent,'Shift');assert.equal(slot(q,'mine',0).textContent,'G');
 assert.equal(JSON.parse(q.storage.get(PREFS)).keys,undefined);
});

test('Escape cancels, and the keys the browser needs are refused',()=>{
 const q=setup({focus:true});q.go();keysPage(q);
 slot(q,'fire',0).onclick();assert.equal(slot(q,'fire',0).textContent,'Press');
 q.key('Escape');assert.equal(slot(q,'fire',0).textContent,'Space');assert.equal(q.run('mode'),'settings');assert.equal(q.id('keysPage').hidden,false);
 for(const [k,code] of [['Control','ControlLeft'],['Meta','MetaLeft'],['F5','F5'],['3','Digit3'],['Enter','Enter']]){
  bind(q,'fire',0,k,code);assert.equal(slot(q,'fire',0).textContent,'Press',k);assert.match(q.id('keysNote').textContent,/can’t|weapon/i,k);
 }
 q.key('Escape');q.key('Escape');assert.equal(q.id('keysPage').hidden,true,'Escape steps back once');assert.equal(q.run('mode'),'settings');
 q.key('Escape');assert.equal(q.run('mode'),'garage');
});

test('damaged or clashing saved keys fall back to the usual ones',()=>{
 for(const keys of [7,{fire:'x'},{fire:['escape']},{fire:[{}]},{nonsense:['q']},{fire:['w']},{fire:['q','q']}]){
  const q=drive({saved:{[PREFS]:JSON.stringify({keys})}});
  assert.ok(hold(q,'w','KeyW',()=>q.run('input().gas')),JSON.stringify(keys));
  assert.ok(hold(q,' ','Space',()=>q.run('input().fire')),JSON.stringify(keys));
 }
});

test('a held key never sticks when the match pauses or the window changes',()=>{
 const q=drive();q.key('Tab','keydown',{code:'Tab'});q.key('Escape');q.key('Escape');assert.ok(!q.run('input().boost'));
 q.key('Tab','keyup',{code:'Tab'});q.key('Shift','keydown',{code:'ShiftLeft'});assert.ok(q.run('input().boost'));
 q.send('blur');assert.ok(!q.run('input().boost'));
});

test('a new Pause or Map key opens and closes, and menus keep their own keys',()=>{
 const keys={pause:['y'],map:['u'],boost:['p','m']},q=drive({saved:{[PREFS]:JSON.stringify({keys})}});
 q.key('y');assert.equal(q.run('mode'),'paused');q.key('y');assert.equal(q.run('mode'),'playing');
 q.key('u');assert.equal(q.run('mode'),'map');q.key('u');assert.equal(q.run('mode'),'playing');
 assert.ok(hold(q,'p','KeyP',()=>q.run('input().boost')));assert.equal(q.run('mode'),'playing');
});

test('the lesson and the ammo plate name the keys you chose',()=>{
 const q=setup({focus:true,saved:{[PREFS]:JSON.stringify({keys:{gas:['i','arrowup'],loadout:['o'],photo:['w'],boost:['Semicolon|;','tab'],weapon:['u']}})}});q.go();
 q.id('lesson').onclick();q.run('skipIntro()');q.go(3);
 assert.match(q.id('coachText').textContent,/^Hold I to drive/);
 assert.match(q.run("keyed('Hold {boost} while you drive.')"),/^Hold ; while/);
});

// Mouse look.
const LOOK={volume:{},look:{on:true,speed:50}};
const looker=more=>drive({render:true,pointer:true,saved:{[PREFS]:JSON.stringify({...LOOK,...more})}});
const locked=q=>q.run('!!document.pointerLockElement');
const at=q=>q.run('({x:viewX,y:viewY})');

test('mouse look is off until it is switched on, and phones never see it',()=>{
 const q=drive({render:true,pointer:true});assert.ok(!locked(q));
 q.send('mousemove',{movementX:300,movementY:0,buttons:0,clientX:9});q.go();assert.equal(at(q).x,0);assert.ok(q.draws.every(d=>!d.lookX));
 assert.equal(q.id('lookRow').hidden,false);assert.equal(q.id('lookToggle').textContent,'Off');assert.equal(q.id('lookSpeedRow').hidden,true);
 q.key('Escape');q.id('lookToggle').onclick();assert.equal(q.id('lookToggle').textContent,'On');assert.equal(q.id('lookSpeedRow').hidden,false);
 assert.equal(JSON.parse(q.storage.get(PREFS)).look.on,true);assert.ok(!locked(q),'a menu keeps the pointer');
 q.key('Escape');assert.ok(locked(q),'driving on captures it');
 for(const more of [{},{pointer:true,coarse:true}]){const p=setup(more);p.go();assert.equal(p.id('lookRow').hidden,true);assert.equal(p.id('lookToggle').hidden,true);}
});

test('the view follows the mouse, mostly sideways, and eases back a second later',()=>{
 const q=looker();assert.ok(locked(q));
 q.send('mousemove',{movementX:100,movementY:0,buttons:0});q.go(2);const a=at(q);assert.ok(a.x>.2&&a.x<.4,String(a.x));assert.equal(a.y,0);
 assert.ok(Math.abs(q.draws.at(-1).lookX-a.x)<1e-9);
 for(let i=0;i<90;i++)q.send('mousemove',{movementX:0,movementY:90,buttons:0});q.go();assert.ok(at(q).y>.1&&at(q).y<=.2,'only a little down');
 for(let i=0;i<90;i++)q.send('mousemove',{movementX:-90,movementY:-90,buttons:0});assert.ok(at(q).x>=-2.7&&at(q).x<-2);assert.ok(at(q).y>=-.22);
 const far=at(q).x;q.go(50);assert.equal(at(q).x,far,'it waits');q.go(150);assert.deepEqual({...at(q)},{x:0,y:0});
});

test('holding Fire keeps the view centred, and shots go where the car points',()=>{
 const q=looker();q.send('mousemove',{movementX:200,movementY:0,buttons:0});q.go();assert.ok(at(q).x>.4);
 q.send('mousedown',{button:0,buttons:1});q.go(30);assert.equal(at(q).x,0);
 q.send('mousemove',{movementX:200,movementY:0,buttons:1});q.go();assert.equal(at(q).x,0);
 const shot=q.run('state.shots.find(b=>b.owner===0)'),car=q.run('state.cars[0].a');
 assert.ok(shot);assert.ok(Math.cos(Math.atan2(shot.vy,shot.vx)-car)>.95);
 q.send('mouseup',{button:0,buttons:0});q.go();q.send('mousemove',{movementX:200,movementY:0,buttons:0});q.go();assert.ok(at(q).x>.4);
});

test('not in Tactical or while looking behind, and the menus always get the pointer back',()=>{
 const q=looker();q.key('c');assert.equal(q.id('camera').textContent,'Tactical');assert.ok(!locked(q));assert.equal(q.run('mode'),'playing','letting go by itself is not a pause');
 q.key('c');assert.ok(locked(q),'Hood');q.key('c');assert.ok(locked(q));
 q.key('z');q.send('mousemove',{movementX:200,movementY:0,buttons:0});q.go();assert.equal(at(q).x,0);q.key('z','keyup');
 q.key('m');assert.equal(q.run('mode'),'map');assert.ok(!locked(q));q.key('m');assert.equal(q.run('mode'),'playing');assert.ok(locked(q));
 q.run("result('loss')");assert.ok(!locked(q));
});

test('Escape lets go of the pointer and pauses once, however the browser reports it',()=>{
 const q=looker();q.run('document.exitPointerLock()');assert.equal(q.run('mode'),'paused');
 q.key('Escape');assert.equal(q.run('mode'),'paused','the same Escape must not resume');
 q.go(40);q.key('Escape');assert.equal(q.run('mode'),'playing');assert.ok(locked(q));
 q.key('Escape');assert.equal(q.run('mode'),'paused');assert.ok(!locked(q));q.go(40);q.key('Escape');assert.equal(q.run('mode'),'playing');
});

test('a browser that refuses the pointer still plays, and is asked again at the next click',()=>{
 const q=drive({render:true,pointer:'refuse',saved:{[PREFS]:JSON.stringify(LOOK)}});
 assert.equal(q.run('mode'),'playing');q.send('mousedown',{button:0,buttons:1});assert.ok(q.run('input().fire'));
 const p=looker();p.run('letGo=true;document.exitPointerLock()');assert.ok(!locked(p));p.send('mousedown',{button:0,buttons:1});assert.ok(locked(p));
});

test('the look speed slider works from the keyboard and changes how far the view turns',()=>{
 const turn=speed=>{const q=looker({look:{on:true,speed}});q.send('mousemove',{movementX:50,movementY:0,buttons:0});return at(q).x;};
 assert.ok(turn(100)>turn(50)*1.9&&turn(20)<turn(50)*.5);
 const q=looker();q.key('Escape');q.id('pauseSettings').onclick();q.id('lookSpeed').value='70';q.id('lookSpeed').oninput();
 assert.equal(JSON.parse(q.storage.get(PREFS)).look.speed,70);assert.equal(q.id('lookSpeedValue').textContent,'70');
 q.id('lookSpeed').onfocus();q.key('ArrowRight');assert.equal(JSON.parse(q.storage.get(PREFS)).look.speed,80);
 for(const look of [5,{on:'yes',speed:900},{speed:'x'}]){const p=drive({pointer:true,saved:{[PREFS]:JSON.stringify({look})}});assert.equal(p.run('prefs.look.speed'),50);assert.equal(p.run('prefs.look.on'),false);}
});

const vm=require('node:vm');
function lens(){
 const scripts=vm.createContext({LCRArenas:A,Wreck:W});
 vm.runInContext('window=globalThis;',scripts);vm.runInContext(source('streets.js'),scripts);
 vm.runInContext(source('scene3d.js').replace('root.LCR3D={draw};','root.LCR3D={draw, camera:()=>cam};'),scripts);
 const g=new Proxy({},{get:(_o,k)=>String(k).startsWith('create')?()=>({addColorStop(){}}):()=>{}}),api=scripts.window.LCR3D;
 return (s,o)=>{const told=api.draw(g,s,{w:1280,h:720,dt:1/60,mode:'playing',...o}),c=api.camera(),p=s.cars[0];return {told,x:c.x-p.x,y:c.y-p.y,turn:Math.atan2(Math.sin(c.a-p.a),Math.cos(c.a-p.a))};};
}
test('the camera swings round the car at once, comes home exactly, and never touches the match',()=>{
 for(const hood of [false,true]){
  const look=lens(),s=W.create(),before=JSON.stringify(s);let home;
  for(let i=0;i<30;i++)home=look(s,{hood});
  for(const lookX of [.8,-1.7]){const v=look(s,{hood,lookX,lookY:.1});
   assert.ok(Math.abs(v.turn-home.turn-lookX)<1e-6,'in one frame');assert.equal(v.told.nose,home.told.nose,'the mirror still knows which way the car faces');}
  const back=look(s,{hood,lookX:0,lookY:0});assert.ok(Math.abs(back.turn-home.turn)<1e-9);assert.ok(Math.abs(back.told.x-home.told.x)<1e-6&&Math.abs(back.told.y-home.told.y)<1e-6);
  assert.equal(look(s,{hood,lookX:2.5}).told.x,undefined,'no sight drawn when the gun is out of view');
  for(const more of [{photo:true},{mode:'garage'},{rear:true}])assert.equal(look(s,{hood,lookX:1,...more}).turn,look(s,{hood,...more}).turn);
  assert.equal(JSON.stringify(s),before);
 }
});

// Watch the finish.
const beaten=(more={},prep='')=>{
 const q=setup({focus:true,render:true,...more});q.run('prefs.returns=0');q.go();q.id('start').onclick();q.run('skipIntro()');q.go(3);
 q.run(prep+";state.cars[0].hp=0;state.cars[0].returns=0;delete state.cars[0].backAt;W.step(state,{},1/60);state.events.length=0;result('loss')");return q;
};
const alive=q=>q.run('fighters().length');

test('a wrecked player can watch the rest of the match and come back to the same results',()=>{
 const q=beaten();assert.equal(q.run('mode'),'ended');assert.equal(q.id('watchFinish').hidden,false);
 const saved=[...q.storage.entries()].map(String).join(),card=['recapScore','recapDamage','recapWrecks','recapTime','endText'].map(n=>q.id(n).textContent),stats=q.run('JSON.stringify(state.matchRules.drivers.map(d=>[d.kos,d.dealt]))');
 const at=q.run('state.time');q.id('watchFinish').onclick();assert.equal(q.run('mode'),'replay');assert.match(q.id('replayProgress').textContent,/^LIVE .* 5 LEFT$/);
 q.draws.length=0;q.go(120);assert.ok(q.run('state.time')>at+1.5,'the fight goes on');assert.ok(q.draws.length>50&&q.draws.every(d=>d.guest>0&&d.mode==='replay'));
 q.key('Escape');assert.equal(q.run('mode'),'ended');assert.equal(q.id('watchFinish').hidden,false,'still running, so it can be watched again');
 assert.deepEqual(['recapScore','recapDamage','recapWrecks','recapTime','endText'].map(n=>q.id(n).textContent),card);
 assert.equal(q.run('JSON.stringify(state.matchRules.drivers.map(d=>[d.kos,d.dealt]))'),stats);assert.equal([...q.storage.entries()].map(String).join(),saved,'no record changes');
});

test('switch cars with the keys, a click or a controller, and never to a wreck',()=>{
 const pad={axes:[0,0,0,0],buttons:Array.from({length:16},()=>({pressed:false,value:0}))},q=beaten({pad});q.id('watchFinish').onclick();q.go(30);
 const id=()=>q.run('replay.id'),push=i=>{pad.buttons[i].pressed=true;q.go();pad.buttons[i].pressed=false;q.go();};
 const first=id(),seen=new Set([first]);for(let i=0;i<4;i++){q.key('ArrowRight');seen.add(id());}assert.equal(seen.size,5);q.key('ArrowRight');assert.equal(id(),first,'round to the start');
 q.key('d');const second=id();assert.notEqual(second,first);q.key('a');assert.equal(id(),first);q.id('replay').onclick();assert.equal(id(),second);assert.equal(q.run('mode'),'replay');
 push(4);assert.equal(id(),first);push(5);assert.equal(id(),second);
 q.run(`state.cars[${first}].hp=0`);for(let i=0;i<6;i++){q.key('ArrowLeft');assert.notEqual(id(),first);}
 q.key('t');assert.equal(q.run('mode'),'replay','other keys do nothing');push(1);assert.equal(q.run('mode'),'ended');
});

test('the view moves on from a wreck, and the last car running is named',()=>{
 const q=beaten();q.id('watchFinish').onclick();q.go(30);
 const gone=q.run('replay.id');q.run(`state.cars[${gone}].hp=0`);q.go(20);assert.equal(q.run('replay.id'),gone,'stay a moment');assert.match(q.id('replayWho').textContent,/WRECKED/);
 q.go(140);const next=q.run('replay.id');assert.notEqual(next,gone);
 q.run(`for(const c of state.cars)if(c.id!==${next})c.hp=0`);q.go(5);assert.match(q.id('replayWho').textContent,/IS THE LAST CAR RUNNING/);
 q.go(320);assert.equal(q.run('mode'),'ended');assert.equal(q.id('watchFinish').hidden,true);assert.match(q.id('endText').textContent,/left\. .+ was the last car running\.$/);
 assert.equal(q.run("document.activeElement?.id??'again'"),'again');
});

test('rivals who have a respawn left still come back while you watch',()=>{
 const q=beaten({},"state.matchRules.returns=2;state.matchRules.fresh??=state.cars.map(c=>({...c}));for(const c of state.cars)c.returns=2");
 q.id('watchFinish').onclick();q.go(5);
 q.run('state.cars[2].hp=0;state.cars[2].returns=1;state.cars[2].backAt=state.time+.2');assert.equal(alive(q),5);q.go(60);
 assert.ok(q.run('state.cars[2].hp')>0);assert.equal(q.run('state.cars[2].returns'),1);assert.equal(q.run('state.crown'),undefined);
});

test('only offered after losing a match with a fight still going',()=>{
 const win=setup({render:true});win.go();win.id('start').onclick();win.run("skipIntro();for(const c of state.cars)if(c.id)c.hp=0;W.step(state,{},1/60);result('win')");assert.equal(win.id('watchFinish').hidden,true);
 const last=beaten({},'for(const c of state.cars)if(c.id>1)c.hp=0');assert.equal(last.id('watchFinish').hidden,true);
 const flat=setup({});flat.go();flat.id('start').onclick();flat.run("skipIntro();state.cars[0].hp=0;W.step(state,{},1/60);result('loss')");assert.equal(flat.id('watchFinish').hidden,true,'needs the 3D view');
 const s=W.create(0,'mall','classic','full');assert.equal(s.watching,undefined);
});

test('the chase camera can ride with any car, on hills and bridges, without touching the match',()=>{
 for(const arena of ['mall','suburbs','pier']){
  const look=lens(),s=W.create(0,arena,'classic','full');W.setupMatch(s,6,0,true);const before=JSON.stringify(s);
  for(const guest of [2,4]){let v;for(let i=0;i<20;i++)v=look(s,{mode:'replay',guest});
   const c=s.cars[guest],p=s.cars[0],away=Math.hypot(v.x+p.x-c.x,v.y+p.y-c.y);assert.ok(away>100&&away<220,arena+' '+away);}
  assert.equal(JSON.stringify(s),before);
 }
});

test('the renderer looks up every setting it sends, so no finish can be quietly left off',()=>{
 const gl=source('roadgl.js');
 const names=new Set([...gl.match(/for\(const name of \[([^\]]+)\]\)u\[name\]=gl\.getUniformLocation/)[1].matchAll(/'(\w+)'/g)].map(m=>m[1]));
 names.add('p').add('dents');
 const sent=[...gl.matchAll(/gl\.uniform\w+\((?:look|scene|u|out|down|cast|painter)\.(\w+)/g)].map(m=>m[1]);
 assert.ok(sent.length>40);assert.deepEqual([...new Set(sent)].filter(n=>!names.has(n)),[]);
});

const plants=['prop-models.js','yard-models.js'].flatMap(f=>{const w={};require('node:vm').runInNewContext(source(f),{window:w});const pack=Object.values(w)[0];return Object.entries(pack.models).filter(([,m])=>m.leafy).map(([name,m])=>({name,m,pack}));});
const points=([rows])=>{const b=Buffer.from(rows,'base64'),out=[];for(let i=0;i<b.length;i+=12)out.push([0,2,4].map(k=>b.readInt16LE(i+k)));return out;};
const box=l=>[0,1,2].map(k=>{const q=points(l).map(p=>p[k]);return [q.reduce((a,b)=>Math.min(a,b)),q.reduce((a,b)=>Math.max(a,b))];});

test('every plant is leaves on a painted sheet with gaps between them, and stands where the old one did',()=>{
 const was={fir:[[-48.7,49.9],[-59.4,55.6],163.3],maple:[[-44.4,45.6],[-57.1,58],120.6],hedge:[[-7.9,8],[-30,30],20.1],shrub:[[-21.5,20.1],[-20.7,21.2],23.9],turf:[[-32.1,28.6],[-25.5,25.9],9.3],meadow:[[-27.6,25.9],[-27.3,23.9],12.1],fern:[[-17.9,22.9],[-29.1,28.4],6.8],leaves:[[-26.5,26.1],[-30.7,26],3.6],weeds:[[-26.2,23.5],[-17.8,26.5],6.9]};
 // tests/build93.test.cjs has the plants that grow in pots and along the promenade.
 const loose=plants.filter(p=>p.m.leafy!==4);
 assert.deepEqual(loose.map(p=>p.name).sort(),Object.keys(was).sort());
 for(const {name,m,pack} of loose){
  assert.match(pack.leaf,/^data:image\/webp;base64,/);assert.equal(m.skin,undefined,name+' uses the shared sheet');
  assert.equal(m.leafy,{fir:3,maple:3,hedge:2,shrub:2}[name]||1,name);
  // A leaf may reach a little past the old outline. Nothing else may.
  for(const k of [0,1]){assert.ok(m.lo[k]>was[name][k][0]-8&&m.hi[k]<was[name][k][1]+8,name+' spreads to '+m.lo[k]+' '+m.hi[k]);assert.ok(m.hi[k]-m.lo[k]>.75*(was[name][k][1]-was[name][k][0]),name+' shrank');}
  assert.ok(Math.abs(m.hi[2]-was[name][2])<3.2&&m.lo[2]>-3,name+' height '+m.hi[2]);
 }
});

test('a plant keeps its size and gets lighter as it falls behind',()=>{
 for(const {name,m} of plants){
  const near=box(m.lod[0]);
  m.lod.forEach((l,i)=>{const b=box(l);
   if(i)assert.ok(l[2]<m.lod[i-1][2],name+' gets lighter');
   for(let k=0;k<3;k++)for(let e=0;e<2;e++)assert.ok(Math.abs(b[k][e]-near[k][e])<.06*(near[k][1]-near[k][0]),name+' level '+i+' changes size '+k+e);});
  assert.ok(m.lod[0][2]/3<1400,name+' stays light');
 }
});
