'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {W,setup}=require('./game-harness.cjs');
const Net=require('../dist/net.js');

// Real 60 Hz firing and collisions, with idle human seats in a clear lane.
function lane(range=320){
 const s=W.create(0,'mall','classic','full');
 Object.assign(s,{time:3,humans:[0,1],props:[],pickups:[],hazards:[],pads:[],nextDrop:1e6});
 s.cars.length=2;
 const [p,t]=s.cars;
 Object.assign(p,{x:0,y:0,a:0,cool:0,boost:100});
 Object.assign(t,{x:range,y:0,a:0,hp:200,maxHp:200});
 const hits=[];
 const step=(frames=1,input={},other={})=>{
  for(let i=0;i<frames;i++)W.step(s,[input,other],1/60,h=>hits.push(h));
 };
 return {s,p,t,hits,step};
}
function arm(c,id,...guns){
 for(const key of guns)W.pickup(c,key);
 assert.ok(W.selectWeapon(c,id),'can arm '+id);
}
test('picking a fusion is free, rejects absent ammo and cannot be stolen by a pickup or a Breaker',()=>{
 const {s,p,step}=lane();
 W.pickup(p,'scatter');
 for(const id of ['constructor','__proto__','swarm','missing'])assert.equal(W.selectWeapon(p,id),false);
 arm(p,'swarm','seeker');
 W.pickup(p,'rail');
 assert.equal(W.equipped(p),'seeker');
 assert.equal(W.fusionFor(p).label,'Swarm');
 assert.deepEqual([p.seeker,p.scatter],[3,4]);
 p.breaker=true;
 step(1,{fire:true});assert.ok(s.shots[0].breaker);
 assert.deepEqual([p.seeker,p.scatter],[3,4]);
 assert.equal(p.fusion,'swarm');
 step(1,{fire:true});assert.equal(p.fusion,'swarm','still reloading');
 step(18);step(1,{fire:true});
 assert.equal(s.shots.filter(b=>b.kind==='seeker'&&b.lock===1).length,3);
 assert.deepEqual([p.seeker,p.scatter,p.rail,p.fusion],[2,3,2,'swarm']);
 step(45);step(1,{fire:true});
 assert.deepEqual([p.seeker,p.scatter,p.fusion],[1,2,'swarm'],'the second volley is still fused');
 W.cycle(p);assert.equal(p.fusion,undefined);
 assert.ok(W.selectWeapon(p,'swarm'));assert.ok(W.selectWeapon(p,'standard'));
 assert.equal(p.fusion,undefined);assert.deepEqual([p.seeker,p.scatter],[1,2]);
});
test('blocked fire, jamming and the race gate never charge a round',()=>{
 const {s,p,step}=lane();
 arm(p,'firebird','seeker','napalm');
 s.panels={};p.panels={jamUntil:s.time+1};
 step(1,{fire:true});assert.equal(s.shots.length,0);delete s.panels;delete p.panels;
 const Race=require('../dist/race.js');
 Race.start(s,'mall');
 step(1,{fire:true});
 assert.deepEqual([s.shots.length,p.fusion,p.seeker,p.napalm],[0,'firebird',3,3]);
});
test('automatic Double Bank travels through two real wall contacts and leaves the usual single bank intact',()=>{
 for(const od of [false,true]){
  const {s,p,step}=lane();
  W.pickup(p,'weapon');if(od)W.pickup(p,'overdrive');
  s.props=[-120,120].map(x=>({x,y:-100,w:18,h:200,kind:'wall'}));
  step(1,{fire:true});assert.equal(s.shots[0].bounces,od?2:1);
  step(32);
  assert.equal(s.events.filter(e=>e.type==='bankHit').length,od?2:1);
  assert.equal(s.shots.length,od?1:0);
 }
});
test('Juggernaut pushes with Scatter, including Bankshot. Shields and heavy armor stop the push',()=>{
 for(const defense of ['none','shield','juggernaut','plain']){
  const {p,t,step}=lane(90);
  if(defense!=='plain')W.pickup(p,'juggernaut');
  if(defense==='shield'||defense==='juggernaut')t[defense]=2;
  W.pickup(p,'scatter');step(1,{fire:true});step(6);
  if(defense==='none')assert.ok(t.vx>70&&t.vx<210,'bounded shove, got '+t.vx);
  else assert.equal(t.vx,0,defense);
  if(defense==='plain'||defense==='none')assert.equal(200-t.hp,17.5,'no flat damage bonus');
 }
 const {s,p,step}=lane();
 arm(p,'bankshot','weapon','scatter');W.pickup(p,'overdrive');W.pickup(p,'juggernaut');
 step(1,{fire:true});
 assert.equal(s.shots.length,5);
 assert.ok(s.shots.every(b=>b.bounces===2&&b.shove));
 assert.deepEqual([p.ammo,p.scatter],[4,3]);
});
test('cloaked rail adds a second distinct arc. Cover still shields a bystander',()=>{
 for(const mode of ['plain','cloak','wall']){
  const {s,p,t,step}=lane(240);
  for(const y of [-90,135]){
   const id=s.cars.length;
   s.cars.push({...t,id,y});s.humans.push(id);
  }
  if(mode==='wall')s.props=[{x:200,y:60,w:90,h:22,kind:'wall'}];
  W.pickup(p,'rail');if(mode!=='plain')W.pickup(p,'cloak');
  step(1,{fire:true});step(14);
  assert.equal(p.cloak,0);
  assert.ok(s.cars[2].hp<200);
  assert.equal(s.cars[3].hp<200,mode==='cloak');
  assert.equal(200-t.hp,mode==='plain'?30:40.5);
 }
});
test('a full-speed ram with both Overdrive and Juggernaut charges one Breaker',()=>{
 for(const pair of [true,false]){
  const {p,step}=lane(72);
  W.pickup(p,'juggernaut');if(pair)W.pickup(p,'overdrive');
  p.vx=325;step(10,{gas:1,boost:true});
  assert.equal(p.breaker,pair);
 }
});

test('all seven recipes spend exactly one round of each ingredient even with a single round left',()=>{
 const seen=new Set();
 for(const r of W.FUSIONS){
  const {s,p,step}=lane(500);
  for(const key of [r.gun,r.mix]){
   W.pickup(p,key,1);seen.add(key);
  }
  assert.equal(W.selectWeapon(p,r.id),true);
  step(1,{fire:true});
  assert.deepEqual([p[W.supplies[r.gun].field],p[W.supplies[r.mix].field]],[0,0],r.id);
  assert.ok(s.events.some(e=>e.fusion===r.id),r.id);
  assert.equal(p.fusion,undefined,r.id);
  assert.equal(W.selectWeapon(p,r.id),false);
  assert.equal(W.equipped(p),r.gun==='remote'?'remote':'standard');
 }
 assert.equal(W.FUSIONS.length,7);
 assert.deepEqual(seen,new Set(W.rack.slice(1)));
});
test('one pickup of each lasts a full magazine of paired shots for every fusion',()=>{
 for(const r of W.FUSIONS){
  const {s,p,step}=lane(660);
  const gun=W.supplies[r.gun],mix=W.supplies[r.mix],rounds=Math.min(gun.pack,mix.pack);
  arm(p,r.id,r.gun,r.mix);
  for(let i=0;i<rounds;i++){
   assert.equal(W.fusionFor(p)?.id,r.id,r.id+' before shot '+(i+1));
   const before=s.events.length;
   step(1,{fire:true});
   assert.ok(s.events.slice(before).some(e=>e.fusion===r.id),r.id);
   if(r.gun==='remote'){
    assert.equal(s.remotes[0].radius,185);
    assert.equal(W.fusionFor(p),null,'detonation has priority');
    step(50);step(1,{fire:true});assert.equal(s.remotes.length,0);
   }
   assert.deepEqual([p[gun.field],p[mix.field]],[gun.pack-i-1,mix.pack-i-1],r.id);
   step(60);
  }
  assert.equal(p.fusion,undefined);
  assert.equal(W.equipped(p),gun.pack>rounds?r.gun:mix.pack>rounds?r.mix:'standard',r.id);
  W.pickup(p,r.gun);W.pickup(p,r.mix);
  assert.equal(W.fusionFor(p),null,'an exhausted combo stays off until selected again');
 }
});
test('rear shots and refills use the same ammo as forward fusion fire',()=>{
 const {p,s,step}=lane(600);
 arm(p,'swarm','seeker','scatter');
 step(1,{rear:true});
 assert.equal(s.shots.filter(b=>b.fusion==='swarm'&&b.vx<0).length,3);
 assert.equal(p.fusion,'swarm');
 W.pickup(p,'seeker');W.pickup(p,'rail');
 assert.equal(W.fusionAmmo(p,W.fusionFor(p)),3);
 step(60);step(1,{fire:true});
 assert.deepEqual([p.seeker,p.scatter,p.fusion],[4,2,'swarm']);
});
test('Swarm shares one lock and caps the salvo at 24. Outrider guides only its center missile',()=>{
 for(const id of ['swarm','outrider']){
  const {s,p,t,step}=lane(260);
  arm(p,id,'seeker',id==='swarm'?'scatter':'weapon');step(1,{fire:true});
  assert.equal(s.shots.filter(b=>b.lock===1).length,id==='swarm'?3:1);
  assert.equal(s.shots.filter(b=>b.bounces===1).length,id==='swarm'?0:2);
  step(50);
  assert.equal(200-t.hp,id==='swarm'?24:14);
 }
});
test('an intercepted Firebird leaves no pool, a Perfect Return sends its fire back with the right owner',()=>{
 const {p,t,s,step}=lane(142);
 arm(p,'firebird','seeker','napalm');
 step(1,{fire:true},{shield:true});step(36);
 assert.equal(t.hp,200);
 assert.ok(s.events.some(e=>e.type==='returnSeeker'));
 assert.ok(s.fires.length===1&&s.fires[0].owner===1&&p.burning>0);
 const v=lane(320);
 arm(v.p,'firebird','seeker','napalm');
 v.step(1,{fire:true});
 v.s.shots.push({owner:1,x:80,y:0,vx:-680,vy:0,life:.85,power:false,bounces:0});
 v.step(10);assert.ok(v.s.events.some(e=>e.type==='intercept'));
 assert.equal(v.s.fires.length,0);
});
test('Firestorm leaves one wide pool but keeps mortar impact and shield protection',()=>{
 for(const shield of [false,true]){
  const {p,t,s,step}=lane(160);
  arm(p,'firestorm','mortar','napalm');step(1,{fire:true},{shield});step(24);
  assert.deepEqual(s.fires.map(f=>f.r),[94]);
  assert.ok(t.hp<200&&t.hp>177);
  assert.equal(t.burning>0,!shield);
 }
});
test('Bank Rail remembers a pierced car across a rebound, including in a Friends snapshot',()=>{
 const {s,p,t,step}=lane(152);
 arm(p,'bankrail','rail','weapon');
 s.props=[{x:275,y:-60,w:40,h:120,kind:'wall'}];
 const guest=lane().s;
 Net.applySnap(guest,Net.encodeSnap(s),W.GARAGE);
 assert.equal(W.fusionFor(guest.cars[0]).label,'Bank Rail');
 step(1,{fire:true});step(8);
 const snap=Net.encodeSnap(s);
 Net.applySnap(guest,snap,W.GARAGE);
 assert.equal(guest.cars[0].fusion,'bankrail');
 assert.equal(guest.cars[0].rail,1);
 assert.equal(guest.shots[0].fusion,'bankrail');
 assert.deepEqual(guest.shots[0].hitIds,[1]);
 step(25);assert.equal(t.hp,170);assert.ok(s.events.some(e=>e.type==='bankHit'));
});
test('Wide Load keeps the normal danger circle, cannot replace a live charge and works rearward',()=>{
 for(const rear of [false,true]){
  const {s,p,t,step}=lane(350);
  arm(p,'wideload','remote','mortar');
  step(1,rear?{rear:true}:{fire:true});
  const b=s.remotes[0];assert.equal(b.radius,185);assert.equal(b.vx<0,rear);
  assert.equal(W.selectWeapon(p,'wideload'),false);
  assert.equal(W.remoteDanger(s,p),true);
  step(75);Object.assign(b,{x:t.x-171,y:0,vx:0,vy:0});assert.equal(W.remoteDanger(s,p),false);
  step(1,rear?{rear:true}:{fire:true});
  assert.ok(t.hp<200);assert.equal(s.remotes.length,0);
  assert.deepEqual([p.remote,p.mortar,p.armedRemote],[2,1,0]);
 }
});
test('live and paused Loadout offer only affordable combinations and display the real next shot',()=>{
 const q=setup({focus:true,render:true});q.go();
 q.run("start();skipIntro();state.pickups=[];W.pickup(myCar(),'seeker');W.pickup(myCar(),'scatter')");q.go();
 assert.equal(q.id('fusionCount').textContent,'Fuse · 1');
 q.key('i');
 assert.equal(q.run("fusionButtons.filter(b=>!b.hidden).length"),1);
 assert.equal(q.run("fusionButtons.find(b=>!b.hidden).children[0].textContent"),'Swarm ×3');
 q.key('Enter');q.go();
 assert.equal(q.id('inventoryPanel').hidden,true);
 assert.equal(q.id('ammo').textContent,'SWARM ×3');
 assert.equal(q.run("myCar().fusion"),'swarm');
 q.key('q');q.go();assert.equal(q.run('myCar().fusion'),undefined);
 q.key('p');q.id('pauseLoadout').click();
 q.run("fusionButtons.find(b=>!b.hidden).click()");
 assert.equal(q.run("mode"),'paused');
 assert.equal(q.run('myCar().fusion'),'swarm');
 q.key('p');q.key(' ');q.go(3);q.key(' ','keyup');
 assert.equal(q.run("myCar().seeker+myCar().scatter"),5);
 assert.equal(q.run('myCar().fusion'),'swarm');
 assert.equal(q.id('ammo').textContent,'SWARM ×2');
 q.run("W.pickup(myCar(),'seeker')");q.go();
 assert.equal(q.id('ammo').textContent,'SWARM ×3');
});

test('a controller can fuse on the move without spending the shot on the confirming press',()=>{
 const pad={axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
 const q=setup({focus:true,render:true,pad});q.go();
 q.run("start();skipIntro();state.pickups=[];W.pickup(myCar(),'seeker');W.pickup(myCar(),'weapon');W.pickup(myCar(),'scatter')");q.go();
 pad.axes[2]=1;q.go();pad.axes[2]=0;q.go();
 assert.equal(q.id('inventoryPanel').hidden,false);
 pad.buttons[13].pressed=true;q.go();pad.buttons[13].pressed=false;q.go();
 pad.buttons[0].pressed=true;q.go(6);
 assert.equal(q.run('myCar().fusion'),'swarm');
 assert.equal(q.run('myCar().seeker+myCar().scatter'),7);
 assert.equal(q.run('myCar().energyCool'),0);
 pad.buttons[0].pressed=false;q.go();pad.buttons[0].pressed=true;q.go(3);
 assert.equal(q.run('myCar().seeker+myCar().scatter'),5);
});
test('only solo Explore has a practice supply. It leaves records, lessons, friends, race grids and fights alone',()=>{
 const q=setup({render:true});q.go();
 q.run('start(true);skipIntro()');q.go();
 assert.equal(q.id('inventoryToggle').hidden,false);q.id('inventoryToggle').click();
 assert.equal(q.id('practiceKit').hidden,false);
 const save=q.run('JSON.stringify(career)');
 q.id('practiceAmmo').click();q.id('practiceOverdrive').click();q.id('practiceJuggernaut').click();q.go();
 assert.equal(q.id('fusionCount').textContent,'Fuse · 7');
 assert.equal(q.id('powerClocks').hidden,false);
 assert.match(q.id('powerClocks').attrs['aria-label'],/Overdrive .*Juggernaut/);
 assert.equal(q.run('JSON.stringify(career)'),save);
 for(const mode of ['start()','startLesson()','startSprint()',"startEvent('combatRace')",'start(true);mp.active=true']){
  q.run('returnToGarage();'+mode+';skipIntro()');q.go();
  const prev=q.run('myCar().rail');q.id('practiceAmmo').click();
  assert.equal(q.run('myCar().rail'),prev,mode);
 }
});
test('a fused Remote cannot be placed and detonated together by Fire plus Rear',()=>{
 const {p,s,step}=lane();
 arm(p,'wideload','mortar','remote');
 step(1,{fire:true,rear:true});
 assert.equal(p.armedRemote,1);
 assert.equal(s.remotes.length,1);
 assert.equal(p.hp,p.maxHp);
 assert.equal(p.boost,100);
});
test('live Loadout keeps the arrow keys for driving and uses brackets to browse pairs',()=>{
 const q=setup({focus:true,render:true});q.go();
 q.run("start();skipIntro();state.pickups=[];for(const key of ['weapon','seeker','scatter'])W.pickup(myCar(),key)");q.go();
 q.key('i');q.key('ArrowUp');q.key('ArrowRight');
 assert.equal(q.run('input().gas'),1);
 assert.equal(q.run('input().steer'),1);
 q.key(']');q.key('Enter');assert.equal(q.run('myCar().fusion'),'swarm');
});
test('collecting another pair mid-selection keeps the highlighted recipe under Enter',()=>{
 const q=setup({focus:true,render:true});q.go();
 q.run("start();skipIntro();state.pickups=[];W.pickup(myCar(),'seeker');W.pickup(myCar(),'scatter')");q.go();
 q.key('i');
 q.run("W.pickup(myCar(),'weapon')");q.go();
 assert.equal(q.id('fusionCount').textContent,'Fuse · 3');
 q.key('Enter');assert.equal(q.run('myCar().fusion'),'swarm');
});
test('a connected pad leaves keyboard driving, braking and browsing under boost intact',()=>{
 const pad={axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
 const q=setup({focus:true,render:true,pad});q.go();
 q.run("start();skipIntro();state.pickups=[];for(const key of ['weapon','seeker','scatter'])W.pickup(myCar(),key)");q.go();
 q.key('i');q.key('ArrowUp');q.key('ArrowLeft');q.key('Shift');
 const driving=q.run('input()');
 assert.equal(driving.gas,1);assert.equal(driving.steer,-1);assert.equal(driving.boost,true);
 q.key('s');assert.equal(q.run('input().holdBrake'),true);
 q.key('}','keydown',{code:'BracketRight',shiftKey:true});q.key('Enter');
 assert.equal(q.run('myCar().fusion'),'swarm');
});
