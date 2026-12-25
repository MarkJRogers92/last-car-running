'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {W,A,setup,source}=require('./game-harness.cjs');
function lane(gun='standard'){
 const s=W.create(0,'mall','lost-property','compact');
 s.cars.length=2;s.time=2;s.props=[];s.pickups=[];s.pads=[];
 const [p,t]=s.cars;
 Object.assign(p,{x:360,y:465,a:0,cool:0,boost:100});
 Object.assign(t,{x:635,y:475,cool:25,alt:25,frozen:20,energyCool:15});
 if(gun==='breaker')p.breaker=true;
 else if(gun!=='standard')W.pickup(p,gun);
 return {s,p,t};
}
function camera(){
 const window={Wreck:W,LCRArenas:A};
 vm.runInNewContext(source('scene3d.js').replace('root.LCR3D={draw};','root.LCR3D={draw,linedUp};'),{window});
 const api=window.LCR3D,opts={w:920,h:550,dt:1/60,mode:'playing'};
 function view(s,extra={}){
  const labels=[],g=new Proxy({}, {get:(o,k)=>k in o?o[k]:k==='fillText'?v=>labels.push(v):
   k==='measureText'?v=>({width:String(v).length*7}):String(k).startsWith('create')?()=>({addColorStop(){}}):()=>{}});
  const before=JSON.stringify(s),aim=api.draw(g,s,{...opts,...extra});
  assert.equal(JSON.stringify(s),before,'the sight and tracer renderer cannot steer or alter the fight');
  return {labels,aim};
 }
 return {view,linedUp:api.linedUp};
}
test('weapon sights use the real launch direction, spread, cover, locks and range',()=>{
 const {view,linedUp}=camera();
 for(const [key,label] of Object.entries({seeker:'SEEKER LOCK',weapon:'RICOCHET',rail:'RAILGUN',mortar:'MORTAR',scatter:'SCATTER',napalm:'NAPALM',breaker:'BREAKER'})){
  const {s,t}=lane(key);
  assert.equal(linedUp(s),t,key);
  const {labels,aim}=view(s);
  assert.ok(labels.includes(label)&&labels.some(v=>/m +\d+ HP/.test(v)),key+' '+labels);
  assert.ok(Number.isFinite(aim.x+aim.y));
  W.step(s,{fire:true},1/60);
  assert.ok(s.shots.length&&s.shots.every(q=>W.shotGun(q)===key));
  view(s);W.step(s,{},1/60);view(s,{w:360,h:680,calm:true,reduce:true});
 }
 const {s,p,t}=lane('weapon');
 t.y=p.y+25;
 assert.equal(linedUp(s),null);
 const center=view(s).aim.x;
 s.assist=true;
 assert.equal(linedUp(s),t);
 assert.ok(Math.abs(view(s).aim.x-center)>2);
 const preview=W.shotHeading(s,p,'weapon');
 W.step(s,{fire:true},1/60);
 assert.ok(Math.abs(Math.atan2(s.shots[0].vy,s.shots[0].vx)-preview)<1e-6);
 s.assist=false;
 t.y=p.y+(t.x-p.x-31)*Math.tan(2*W.spreadStep);
 W.pickup(p,'scatter');assert.equal(linedUp(s),t);
 W.pickup(p,'mortar');t.y=p.y;t.x=p.x+620;assert.equal(linedUp(s),null);
 t.x=p.x+275;s.props=[{kind:'wall',x:485,y:410,w:25,h:110,hp:500}];
 assert.equal(linedUp(s),null);assert.ok(view(s).labels.includes('BLOCKED'));
 W.pickup(p,'seeker');
 assert.equal(linedUp(s),null);assert.ok(!view(s).labels.includes('SEEKER LOCK'));
});
test('the sight respects a jam, a closed race grid, and an empty last round without leaving a stale lock',()=>{
 const {view}=camera(),{s,p}=lane('seeker');
 for(const opt of [{mode:'paused'},{photo:true},{intro:true}])assert.equal(view(s,opt).aim.x,undefined);
 s.race={};assert.ok(!view(s).labels.includes('SEEKER LOCK'));delete s.race;
 p.panels={jamUntil:5};
 const jam=view(s).labels;
 assert.ok(jam.includes('JAMMED')&&!jam.includes('SEEKER LOCK'));
 delete p.panels;p.seeker=1;
 W.step(s,{fire:true},1/60);
 assert.equal(W.triggerWeapon(p),'standard');
 p.visualGun='seeker';p.visualFire=s.time+.065;
 assert.ok(view(s).labels.includes('SEEKER FIRED'));
 s.time+=.30;assert.ok(!view(s).labels.includes('SEEKER FIRED'));
});
test('a primed Remote has priority over Breaker and the sight shows the actual self-damage boundary',()=>{
 const {view}=camera(),{s,p}=lane('remote');
 W.step(s,{fire:true},1/60);
 const b=s.remotes[0];p.breaker=true;
 assert.equal(W.triggerWeapon(p),'remote');
 b.x=p.x+W.supplies.remote.selfR;b.y=p.y;
 assert.ok(view(s).labels.includes('GET CLEAR'));
 b.x++;assert.ok(view(s).labels.includes('DETONATE'));
 b.x=p.x;b.z=p.z+31;assert.ok(view(s).labels.includes('DETONATE'));
 p.cool=0;W.step(s,{fire:true},1/60);
 assert.ok(!s.remotes.length&&p.breaker&&s.events.some(q=>q.type==='remoteDet'));
 assert.equal(W.triggerWeapon(p),'breaker');assert.ok(view(s).labels.includes('BREAKER'));
});
function mixer(){
 const log=[],audio={enabled:true,musicEnabled:false,effect(...q){log.push(q)},engine(){},fire(){}};
 const page=setup({audio,render:true,reduce:true});
 page.go();page.id('start').click();page.run('skipIntro()');log.length=0;
 return {...page,log};
}
test('point-blank Ricochet, actual bank contact and Breaker each play the right sound once',()=>{
 const page=mixer();
 function mix(s){
  page.log.length=0;
  page.run('state.shots='+JSON.stringify(s.shots)+';for(const e of '+JSON.stringify(s.events)+')playEvent(e)');
  return page.log.map(e=>e[0]);
 }
 const hit=lane('weapon');
 hit.t.x=hit.p.x+48;hit.t.y=hit.p.y;hit.p.ammo=1;
 W.step(hit.s,{fire:true},1/60);
 assert.equal(hit.s.shots.length,0);assert.deepEqual(mix(hit.s),['bank']);
 const {s}=lane('weapon');
 s.props=[{kind:'wall',x:410,y:415,w:40,h:100,hp:500}];
 W.step(s,{fire:true},1/60);W.step(s,{},1/60);
 assert.ok(s.shots[0].vx<0&&s.shots[0].bankLife>0);
 const bank=s.events.find(e=>e.type==='bankHit');assert.ok(bank);
 page.run('Object.assign(state.cars[0],{x:360,y:365,a:0})');
 assert.deepEqual(mix(s),['bank','bankHit']);
 assert.ok(page.log[1][1]>0&&page.log[1][2]>0&&page.log[1][2]<1);
 const br=lane('breaker');W.step(br.s,{fire:true},1/60);
 assert.deepEqual(mix(br.s),['breaker']);
 const rear=lane('scatter');W.step(rear.s,{rear:true},1/60);
 assert.deepEqual(mix(rear.s),['scatterFire']);
});
test('a real Seeker lock announces once, then waits for a fresh acquisition',()=>{
 const q=mixer();
 q.run(`state.props=[];state.cars.length=2;state.pickups=[];state.time=3;
 Object.assign(state.cars[0],{x:360,y:465,a:0});W.pickup(state.cars[0],'seeker');
 Object.assign(state.cars[1],{x:635,y:475,frozen:20,safeUntil:0})`);
 const count=()=>q.log.filter(k=>k[0]==='acquired').length;
 q.go(6);assert.equal(count(),1);
 q.run('state.cars[0].a=Math.PI');q.go(3);
 q.run('state.cars[0].a=0');q.go(62);assert.equal(count(),1);
 q.run('state.cars[0].a=Math.PI');q.go(3);
 q.run('state.cars[0].a=0');q.go(2);assert.equal(count(),2);
});
test('a hit retains its weapon even though the score credits an ambush or rear shot',()=>{
 const q=mixer(),game=source('game.js');
 const draw=vm.runInNewContext(game.slice(game.indexOf('function drawImpactOverlay('))+'\ndrawImpactOverlay');
 for(const [rear,gun,kind] of [[false,'scatter','ambush'],[true,'weapon','rearFire'],[true,'scatter','scatter']]){
  const {s,p,t}=lane(gun),hits=[],title=W.supplies[gun].label.toUpperCase();
  t.x=p.x+(rear?-50:50);t.y=p.y;
  if(!rear)p.cloak=5;
  W.step(s,rear?{rear:true}:{fire:true},1/60,e=>hits.push(e));
  assert.ok(hits.length);
  assert.ok(hits.every(e=>e.kind===kind&&(e.gun||e.kind)===gun));
  const hit={...hits[0],target:0,by:1};
  const incoming=q.run('markImpact('+JSON.stringify(hit)+');impact.in');
  assert.equal(incoming.label,title);assert.equal(incoming.color,W.supplies[gun].color);
  const labels=[],g=new Proxy({fillText:(...a)=>labels.push(a)},{get:(o,k)=>o[k]||(()=>{})});
  // A 390×844 phone reserves 92px below the playing surface for touch.
  const panels=[{l:6,r:206,t:6,b:90},{l:6,r:185,t:100,b:146},{l:8,r:144,t:610,b:654},{l:258,r:382,t:658,b:743},{l:18,r:126,t:689,b:733}];
  for(let i=0;i<24;i++){
   const frame={in:{...incoming,angle:i*Math.PI/12},panels};
   draw(g,390,752,frame,incoming.until-.2,true);
   draw(g,390,752,frame,incoming.until,false);
  }
  assert.equal(labels.length,24);
  for(const [name,x,y] of labels){
   assert.ok(name===title&&x>=40&&x<=350&&y>=15&&y<737);
   assert.ok(!panels.some(p=>x+32>p.l&&x-32<p.r&&y+10>p.t&&y-10<p.b));
  }
 }
});
test('holding Fire through a Remote pickup cannot plant, detonate or spend the next bomb by accident',()=>{
 const q=mixer();
 q.run(`state.cars.length=2;state.props=[];state.time=5;
 Object.assign(state.cars[0],{x:315,y:465,a:0,cool:0});
 Object.assign(state.cars[1],{x:315,y:950,frozen:40});
 state.pickups=[{kind:'remote',x:315,y:465,ready:0,permanent:true}]`);
 q.key(' ');q.go(42);
 assert.equal(q.run('state.cars[0].remote'),3);
 assert.equal(q.run('state.cars[0].armedRemote'),0);
 q.key(' ','keyup');q.key(' ');q.go(3);
 assert.equal(q.id('ammo').textContent,'GET CLEAR');
 q.go(50);
 assert.equal(q.id('ammo').textContent,'DETONATE!');
 assert.equal(q.run('state.cars[0].armedRemote'),1);
 q.key(' ','keyup');q.go();q.key(' ');q.go(48);
 assert.equal(q.run('state.cars[0].remote'),2);
 assert.equal(q.run('state.cars[0].armedRemote'),0);
 assert.deepEqual(q.log.filter(([name])=>['remotePlant','remoteDet'].includes(name)).map(q=>q[0]),['remotePlant','remoteDet']);
 q.key('q');q.go(52);
 assert.ok(q.log.filter(([name])=>name==='fire').length>=3,'ordinary guns still repeat on hold');
});
test('distant fire cannot mask my shot and same-source bursts still obey the mixer throttle',async()=>{
 const Sound=require('../dist/sound.js'),tones=[];
 const control={setValueAtTime(){},setTargetAtTime(){},exponentialRampToValueAtTime(){},cancelScheduledValues(){}};
 class Audio{
  constructor(){this.currentTime=3;this.state='running';this.destination={};}
  createGain(){return {gain:control,connect(){}};}
  createOscillator(){return {frequency:control,connect(){},start(){tones.push(this.type)},stop(){}};}
  resume(){return Promise.resolve();}
 }
 const a=Sound.create(Audio);await a.toggle();tones.length=0;
 for(const name of ['scatterFire','seekerFire','mortarFire','bankHit','acquired','remoteDet']){
  a.effect(name,.2,.75,.4);a.effect(name,.2,.75,.4);
  a.effect(name);a.effect(name);
  assert.equal(tones.length,2,name);tones.length=0;
 }
 await a.toggle();a.effect('seekerFire');assert.equal(tones.length,0);
});
test('a burning pool keeps doing damage without a machine-gun hit cue or hiding the original shot',()=>{
 const q=mixer();
 q.run(`state.cars.length=2;state.props=[];state.pickups=[];state.time=2;
 Object.assign(state.cars[0],{x:360,y:465,a:0,cool:0});
 Object.assign(state.cars[1],{x:410,y:465,a:0,cool:100,alt:100,energyCool:60,frozen:3,safeUntil:0});
 W.pickup(state.cars[0],'napalm');W.step(state,{fire:true},1/60,markImpact)`);
 const first=q.run('impact.out.until');
 q.run('for(let n=0;n<45;n++)W.step(state,{},1/60,markImpact)');
 assert.ok(q.run('match.dealt>14&&Math.abs(match.dealt-(state.cars[1].maxHp-state.cars[1].hp))<1e-6'));
 assert.equal(q.run('impact.out.until'),first);
 assert.equal(q.log.filter(([key])=>key==='hit').length,1);
 q.run('state.cars[1].hp=.05;W.step(state,{},1/60,markImpact)');
 assert.ok(q.run('impact.out.ko&&match.kos===1'));assert.ok(q.log.some(([key])=>key==='finish'));
 q.run(`markImpact({target:0,by:1,credited:true,kind:'napalm',amount:10,dx:1,dy:2});
 const initialShake=shake;
 for(let i=0;i<10;i++)markImpact({target:0,by:1,credited:true,kind:'burn',amount:.1,dx:-1,dy:-1});`);
 assert.ok(q.run("Math.abs(match.taken-11)<1e-6&&impact.in.label==='NAPALM'&&initialShake===shake"));
 assert.equal(q.log.filter(([key])=>key==='incoming').length,1);
});
test('both cameras have a finite trail age for stills, Freeze, and a fresh ricochet',()=>{
 assert.equal(W.shotAge({kind:'seeker'}),0);
 assert.equal(W.shotAge({power:true,bankLife:.8,life:.8}),0);
 const {s}=lane();W.step(s,{freeze:true},1/60);
 assert.equal(s.shots[0].kind,'freeze');
 assert.ok(Math.abs(W.shotAge(s.shots[0])-1/60)<1e-6);
});
