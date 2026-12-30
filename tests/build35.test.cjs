'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm');
const {setup,source,W,A}=require('./game-harness.cjs');

test('Build 35 markup removes footer, moves controls into Settings, and uses Build 60 keys',()=>{
 const html=source('index.html');
 assert.doesNotMatch(html,/<footer[\s>]/i);
 assert.match(html,/BUILD 111/);
 assert.match(html,/style\.css\?v=111/);
 assert.match(html,/game\.js\?v=111/);
 assert.match(html,/id="settingsOpen"/);
 assert.match(html,/id="settings"/);
 assert.match(html,/id="mirrorToggle"/);
 assert.match(html,/id="shakeToggle"/);
 assert.match(html,/id="fxToggle"/);
 assert.match(html,/id="pauseLoadout"/);
 assert.match(html,/id="pauseSettings"/);
 assert.match(html,/id="pauseControls"/);
 assert.match(html,/class="keyOnly">1–8 select<\/small>/);
 assert.match(html,/class="keyQuick"[\s\S]*Starter shots fire straight ahead/i);
});

test('Settings defaults, persistence, partial corrupt saves and garage-only guards',()=>{
 const fresh=setup();
 assert.deepEqual(JSON.parse(fresh.run('JSON.stringify(prefs)')),{volume:{music:100,effects:100,voices:100},look:{on:false,speed:50},highBeam:false,elements:false,grid:6,returns:null,bounties:true,skill:'normal',sound:null,music:null,energyHud:'essential',camera:'chase',mirror:false,shake:true,fx:'full',steer:'buttons',sprintDir:'forward',sprintGhost:'best',sprintHazards:false,mutators:{mayhem:false,glass:false,heavy:false,blackout:false,bumper:false,lowgrav:false,vampire:false,hardcore:false}});
 fresh.id('settingsOpen').onclick();
 assert.equal(fresh.run('mode'),'settings');
 assert.equal(fresh.id('skillButton').disabled,false);
 assert.equal(fresh.id('sizeButton').disabled,false);
 assert.equal(fresh.id('settingsNote').hidden,true);
 fresh.id('skillButton').onclick();
 fresh.id('mirrorToggle').onclick();
 fresh.id('shakeToggle').onclick();
 fresh.id('fxToggle').onclick();
 fresh.id('camera').onclick();
 const saved=Object.fromEntries(fresh.storage);
 const reloaded=setup({saved});
 assert.deepEqual(JSON.parse(reloaded.run('JSON.stringify(prefs)')),{volume:{music:100,effects:100,voices:100},look:{on:false,speed:50},highBeam:false,elements:false,grid:6,returns:null,bounties:true,skill:'hard',sound:null,music:null,energyHud:'essential',camera:'tactical',mirror:true,shake:false,fx:'calm',steer:'buttons',sprintDir:'forward',sprintGhost:'best',sprintHazards:false,mutators:{mayhem:false,glass:false,heavy:false,blackout:false,bumper:false,lowgrav:false,vampire:false,hardcore:false}});
 assert.equal(reloaded.run('tactical'),true);
 assert.equal(reloaded.id('mirrorToggle').textContent,'On');
 assert.equal(reloaded.id('shakeToggle').textContent,'Off');
 assert.equal(reloaded.id('fxToggle').textContent,'Calm');

 // Partial/corrupt fields fall back cleanly without discarding valid entries.
 const mixed=setup({saved:{'lcr-prefs-v31':JSON.stringify({skill:'easy',camera:'broken',mirror:'yes',shake:false,fx:'calm'})}});
 assert.deepEqual(JSON.parse(mixed.run('JSON.stringify(prefs)')),{volume:{music:100,effects:100,voices:100},look:{on:false,speed:50},highBeam:false,elements:false,grid:6,returns:null,bounties:true,skill:'easy',sound:null,music:null,energyHud:'essential',camera:'chase',mirror:false,shake:false,fx:'calm',steer:'buttons',sprintDir:'forward',sprintGhost:'best',sprintHazards:false,mutators:{mayhem:false,glass:false,heavy:false,blackout:false,bumper:false,lowgrav:false,vampire:false,hardcore:false}});

 // From Pause, difficulty & map size are disabled and settingsNote is visible.
 fresh.id('settingsClose').onclick();
 assert.equal(fresh.run('mode'),'garage');
 fresh.id('start').onclick();
 fresh.id('pause').onclick();
 fresh.id('pauseSettings').onclick();
 assert.equal(fresh.run('mode'),'settings');
 assert.equal(fresh.id('skillButton').disabled,true);
 assert.equal(fresh.id('sizeButton').disabled,true);
 assert.equal(fresh.id('settingsNote').hidden,false);
 const skillBefore=fresh.run('prefs.skill'),fullBefore=fresh.run('full');
 fresh.run('cycleSkill();toggleSize();');
 assert.equal(fresh.run('prefs.skill'),skillBefore);
 assert.equal(fresh.run('full'),fullBefore);
 fresh.id('settingsClose').onclick();
 assert.equal(fresh.run('mode'),'paused');
});

test('rear-view mirror stays off by default and honors one consistent rule across transitions',()=>{
 const q=setup();
 q.go();q.id('start').onclick();q.run('skipIntro()');q.go(2);
 assert.equal(q.id('rearView').hidden,true,'mirror defaults off');
 q.run('prefs.mirror=true;syncMirror();draw(.016)');
 assert.equal(q.id('rearView').hidden,false);
 q.id('camera').onclick();q.go();
 assert.equal(q.id('rearView').hidden,true,'hidden in tactical cam');
 q.id('camera').onclick();q.go();
 assert.equal(q.id('rearView').hidden,false);
 q.id('pause').onclick();
 assert.equal(q.id('rearView').hidden,true,'hidden while paused');
 q.id('pauseSettings').onclick();
 q.id('mirrorToggle').onclick();
 q.id('settingsClose').onclick();
 q.id('again').onclick();q.go();
 assert.equal(q.id('rearView').hidden,true,'stays off after toggling in settings');
});

test('boss warnings beat Shield-to-thaw prompt while status badge and Shield stay urgent',()=>{
 const q=setup();
 q.go();q.id('onslaught').onclick();q.go(3);
 q.run("state.boss=true;state.bossLine=['surveyor'];Object.assign(state.cars[1],{hp:300,maxHp:300,boss:true,bossKind:'surveyor',bossAct:{from:state.time,until:state.time+2,r:90}});state.strikes=[{x:state.cars[0].x,y:state.cars[0].y,z:0,r:90,from:state.time,at:state.time+1,kind:'survey',owner:1}];Object.assign(state.cars[0],{frozen:3,boost:100,energyCool:0,empStall:0});");
 q.go(2);
 assert.match(q.id('tell').textContent,/^MARKED/);
 assert.match(q.id('statusBadge').textContent,/FROZEN .*SHIELD/);
 assert.equal(q.id('actShield').getAttribute('data-urgent'),'true');
 // Once the boss strike clears, thaw prompt surfaces in #tell.
 q.run("state.strikes=[];state.cars[1].bossAct=null;");
 q.go(2);
 assert.match(q.id('tell').textContent,/SHIELD TO THAW/);
});

test('killfeed caps at two entries and routine or duplicate announcements are trimmed',()=>{
 const q=setup();
 q.go();q.id('start').onclick();q.go(2);
 q.run("pushFeed('ONE','ko',5);pushFeed('TWO','ko',5);pushFeed('THREE','ko',5);");
 assert.equal(q.id('kf0').textContent,'THREE');
 assert.equal(q.id('kf1').textContent,'TWO');
 assert.equal(q.id('kf2').hidden,true);
 q.run("feed=[];renderFeed();$('toast').textContent='';toastUntil=0;state.events.push({type:'landed',x:0,y:0},{type:'salvaged',car:0,x:0,y:0},{type:'burn',car:0,x:0,y:0},{type:'hop',car:0,x:0,y:0},{type:'rearFire',car:0,x:0,y:0},{type:'freezeFire',car:0,x:0,y:0},{type:'shield',car:0,x:0,y:0},{type:'mineDrop',car:0,x:0,y:0},{type:'launch',car:0,x:0,y:0});");
 q.go();
 assert.equal(q.id('kf0').hidden,true);
 assert.equal(q.id('toast').textContent,'');
});

test('hudScore hides outside Onslaught and tactics aria-label tracks effective Battery cost',()=>{
 const q=setup();
 q.go();q.id('start').onclick();q.go(2);
 assert.equal(q.id('hudScore').hidden,true);
 q.id('pause').onclick();q.id('back').onclick();
 q.id('onslaught').onclick();q.go(2);
 assert.equal(q.id('hudScore').hidden,false);
 q.run("state.perks={battery:1};state.cars[0].boost=40;state.cars[0].energyCool=0;hud='';");
 q.go(2);
 assert.match(q.id('actFreeze').getAttribute('aria-label'),/34 boost/);
 assert.equal(q.id('actFreeze').getAttribute('data-cooling'),'false');
 assert.match(q.id('actShield').getAttribute('aria-label'),/30 boost, ready/);
});

test('Loadout shows at 3+ selectable weapons, keeps armed Remote selectable, and works from Pause',()=>{
 const q=setup();
 q.go();q.run("drawCircuit=()=>[{arena:1,chapter:'last-admission'}]");q.id('circuit').onclick();q.key('Enter');q.go(2);
 assert.equal(q.id('inventoryToggle').hidden,true,'1 weapon (Standard)');
 q.run("state.cars[0].seeker=2;");q.go(2);
 assert.equal(q.id('inventoryToggle').hidden,true,'2 weapons (Standard + Seeker)');
 q.run("state.cars[0].scatter=2;");q.go(2);
 assert.equal(q.id('inventoryToggle').hidden,false,'3 weapons');

 // Armed Remote with 0 reserve stays selectable and labeled ARMED.
 q.run("Object.assign(state.cars[0],{remote:0,armedRemote:1,equipped:'standard'});");
 q.id('inventoryToggle').onclick();
 assert.equal(q.id('slot7').disabled,false);
 assert.equal(q.id('stock7').textContent,'ARMED');
 q.id('slot7').onclick();
 assert.equal(q.run('W.equipped(state.cars[0])'),'remote');
 assert.equal(q.id('inventoryPanel').hidden,true);

 // Pause Loadout allows switching while staying paused.
 q.id('pause').onclick();
 assert.equal(q.id('pauseLoadout').hidden,false);
 q.id('pauseLoadout').onclick();
 assert.equal(q.id('inventoryPanel').hidden,false);
 q.id('slot2').onclick();
 assert.equal(q.run('mode'),'paused');
 assert.equal(q.run('W.equipped(state.cars[0])'),'seeker');
});

test('controller View enters Settings, D-pad/A/B navigate overlays, and closing locks held buttons',()=>{
 const pad={axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
 const q=setup({pad});q.go();
 const tap=i=>{pad.buttons[i].pressed=true;q.go(2);pad.buttons[i].pressed=false;q.go();};
 tap(8);
 assert.equal(q.run('mode'),'settings');
 assert.equal(q.run('overlayAt'),0);
 tap(13);
 assert.equal(q.run('overlayAt'),1);
 tap(1);
 assert.equal(q.run('mode'),'garage');

 // Closing Pause with A held must not fire until released.
 q.id('start').onclick();q.go(3);
 q.id('pause').onclick();q.go();
 const shotsBefore=q.run('state.shots.length');
 pad.buttons[0].pressed=true;q.go(4);
 assert.equal(q.run('mode'),'playing');
 assert.equal(q.run('state.shots.length'),shotsBefore,'held A does not fire on resume');
 pad.buttons[0].pressed=false;q.go(2);
 q.run('state.cars[0].cool=0');
 pad.buttons[0].pressed=true;q.go(3);
 assert.ok(q.run('state.shots.length')>shotsBefore,'fires after releasing and pressing A');
});

test('Shake is independent from Calm FX and Calm FX never triggers reduced motion',()=>{
 const pad={axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
 const q=setup({pad,render:true});q.go();
 q.id('settingsOpen').onclick();
 q.id('shakeToggle').onclick();
 q.id('fxToggle').onclick();
 q.id('settingsClose').onclick();
 q.id('start').onclick();q.run('skipIntro()');q.go(2);
 assert.equal(q.draws.at(-1).calm,true);
 assert.equal(q.draws.at(-1).reduce,false);
 q.run('shake=0;addShake(.8);');
 assert.equal(q.run('shake'),0,'screen shake stays disabled');
 assert.ok(q.rumbles.length>0,'controller rumble stays independent');
});

test('Canvas 2D draw with calm FX and active fires/blasts stays pure and finite',()=>{
 const g=new Proxy({},{get:(_o,k)=>k==='measureText'?t=>({width:t.length*7}):/Gradient$/.test(String(k))?()=>({addColorStop(){}}):(...a)=>{for(const n of a)if(typeof n==='number')assert.ok(Number.isFinite(n),String(k));},set:()=>true});
 const win={LCRArenas:A,Wreck:W};
 for(const f of ['landmarks.js','landmark-meshes.js','streets.js','scene3d.js'])vm.runInNewContext(source(f),{window:win,globalThis:win,Math,Number,Array,Float32Array,Int32Array,Uint8Array,Map,Set,WeakMap,Object,console});
 const s=W.create(0,'mall','onslaught','full');
 win.LCRStreets.prepare(s);
 s.fires=[{x:s.cars[0].x+80,y:s.cars[0].y,r:60,life:2,owner:0}];
 const flashes=[{type:'blast',x:s.cars[0].x+110,y:s.cars[0].y,z:14,life:.7,color:'#ff7f32',time:s.time-.1},{type:'wreck',x:s.cars[0].x+140,y:s.cars[0].y,z:14,life:.9,color:'#ff7738',time:s.time-.2}];
 const before=JSON.stringify(s);
 win.LCR3D.draw(g,s,{w:1280,h:720,dt:1/60,mode:'playing',flashes,calm:true,reduce:false});
 assert.equal(JSON.stringify(s),before);
});
