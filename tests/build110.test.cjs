'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {setup,W}=require('./game-harness.cjs');
const Air=require('../dist/airwaves.js');

test('a friend hears about their own incoming shots, from their seat, never the host’s',()=>{
 const s=W.create(),host=s.cars[0],guest=s.cars[1];
 Object.assign(host,{x:0,y:0,a:0});Object.assign(guest,{x:300,y:0,a:Math.PI});
 s.shots=[{lock:0,x:30,y:0,life:1,kind:'seeker'},{lock:1,x:300,y:120,life:1,kind:'freeze'}];
 const before=JSON.stringify(s);
 assert.equal(Air.incoming(s,1).direction,'LEFT');assert.equal(Air.incoming(s,1).kind,'freeze');
 assert.equal(Air.incoming(s).direction,'AHEAD');
 assert.equal(JSON.stringify(s),before);
 s.shots[1].life=0;assert.equal(Air.incoming(s,1),null);
});

function playing(options={}){
 const g=setup({render:true,focus:true,...options});
 g.go(2);g.id('start').click();g.run('skipIntro()');g.key('w');g.go(204);g.key('w','keyup');
 assert.equal(g.run('mode'),'playing');return g;
}
test('action photos can scrub the last three seconds without rewinding the match, inputs or save',()=>{
 const g=playing();g.key('Escape');
 assert.equal(g.id('photoMode').hidden,false);
 const before=g.run('JSON.stringify([state,match,career,tape,reel])'),t=g.run('state.time');
 g.id('photoMode').click();g.go();
 assert.equal(g.run('mode'),'photo');assert.equal(g.id('photoTime').hidden,false);
 assert.ok(g.id('photoSeek').max>=174&&g.id('photoSeek').max<=181);
 g.id('photoSeek').value='0';g.id('photoSeek').oninput();g.go();
 assert.ok(g.draws.at(-1).time<t-2.8);
 g.key(']');g.go();assert.ok(g.draws.at(-1).time>g.run('tape[0].time'));
 g.key(' ');g.key('f');g.key('c');g.key('w');g.go(4);
 assert.equal(g.run('JSON.stringify([state,match,career,tape,reel])'),before);
 g.id('photoMoment').click();g.go();assert.equal(g.draws.at(-1).time,t);
 g.key('Escape');g.go();assert.equal(g.run('mode'),'paused');assert.ok(g.id('photoMode').focused);
 assert.ok(g.run('!keys.size&&!photoClip'));g.key('Escape');g.go(4);assert.ok(g.run('state.time')>t);
});
test('the camera leaves live rooms and recording alone and offers a still with reduced motion',()=>{
 const g=playing({reduce:true});g.key('o');g.go();assert.equal(g.run('mode'),'photo');
 assert.ok(g.id('photoTime').hidden);assert.equal(g.run('tape.length'),0);
 g.key('o');g.run('mp.active=true');g.key('o');assert.equal(g.run('mode'),'playing');
 g.run('mp.active=false;replay={film:{},ready:0};show("replay")');
 assert.ok(g.id('replayPhoto').hidden);g.id('replayPhoto').click();assert.equal(g.run('mode'),'replay');
});
test('highlight photos return to the original playback point with no change to results or recording',()=>{
 const g=playing();
 g.run("result('loss');replayAgain()");g.go(25);
 assert.equal(g.run('mode'),'replay');
 const t=g.run('replay.now'),before=g.run('JSON.stringify([career,match,state,replay.frames])');
 g.id('replayPhoto').click();assert.equal(g.run('mode'),'photo');
 g.id('photoSeek').value=0;g.id('photoSeek').oninput();g.go(6);
 assert.ok(g.draws.at(-1).time<t);
 g.id('photoMoment').click();g.go(6);assert.ok(Math.abs(g.draws.at(-1).time-g.run('replay.hit'))<.017);
 g.key('Escape');assert.equal(g.run('mode'),'replay');assert.equal(g.run('replay.now'),t);
 assert.equal(g.run('JSON.stringify([career,match,state,replay.frames])'),before);
 g.go(400);assert.equal(g.run('mode'),'ended');
});

const Race=require('../dist/race.js');
test('in a photo finish the first car to enter the circle wins, even if the other travels farther',()=>{
 const s=W.create(0,'mall','classic','full'),r=Race.start(s,'mall'),g=r.gates.at(-1);
 const put=(id,offset)=>Object.assign(s.cars[id],{x:g.x+offset,y:g.y,deck:g.deck});
 r.progress[0]=r.progress[1]=5;
 put(0,147);put(1,-143);Race.tick(s);
 put(0,139);put(1,-140);Race.tick(s);
 assert.equal(r.winner,1);assert.equal(r.rank,2);assert.equal(W.outcome(s),'loss');
 assert.deepEqual(r.standings.slice(0,2),[1,0]);
 assert.equal(r.splits[0].at(-1),r.splits[1].at(-1));
});
test('the race clock, time limit and respawn clock agree across fractional steps',()=>{
 const s=W.create(0,'mall','classic','full'),r=Race.start(s,'mall');
 for(let i=0;i<144;i++)Race.tick(s,1/144);
 assert.equal(r.ticks,60);assert.ok(Math.abs(r.matchTime-1)<1e-8);
});
test('racers stranded underneath an elevated gate find a ramp and drive over the gate in either direction',()=>{
 for(const id of ['mall','drivein','ironworks'])for(const reverse of [false,true]){
  const s=W.create(0,id,'classic','full');s.cars.length=2;s.skill='normal';
  const r=Race.start(s,id,{reverse}),g=r.gates.find(q=>q.deck>=0),c=s.cars[1];
  r.progress[1]=g.checkpoint-1;
  const z=require('../dist/arenas.js').terrainAt(s,g.x,g.y).z;
  Object.assign(c,{x:g.x,y:g.y,deck:-1,a:g.a,roadZ:z,z});
  Race.tick(s);assert.equal(r.progress[1],g.checkpoint-1,'underpasses must never count');
  for(let i=0;i<24*60&&r.progress[1]<g.checkpoint;i++)W.step(s,{},1/60);
  assert.equal(r.progress[1],g.checkpoint,id+' '+reverse);
  assert.equal(c.deck,g.deck);
 }
});

// Keep both seats under test control, with a clear line between the cars.
function headOn(){
 const s=W.create(0,'mall','classic','full');s.cars.length=2;s.humans=[0,1];
 s.props=[];s.pickups=[];s.time=4;
 s.cars.forEach((c,i)=>Object.assign(c,{x:400+280*i,y:540,z:0,roadZ:0,a:i?Math.PI:0,boost:100,deck:-1,charge:0,seeker:2,equipped:'seeker'}));
 const go=(n=1,a={},b={})=>{for(let i=0;i<n;i++)W.step(s,[a,b],1/60);};
 return {s,go,p:s.cars[0],q:s.cars[1]};
}
test('a last-second shield sends one locked seeker back, credits the defender and consumes no extra energy',()=>{
 const {s,go,p,q}=headOn();go(1,{}, {fire:true});assert.equal(s.shots[0].lock,0);
 go(19);assert.ok(Air.incoming(s).eta<.34);
 go(1,{shield:true});assert.equal(p.shieldCool,12);assert.equal(p.boost,60);
 go(12);const b=s.shots[0];assert.equal(p.hp,p.maxHp);
 assert.ok(b.returned&&b.vx>0);assert.equal(b.owner,0);assert.equal(b.lock,1);
 assert.equal(Air.incoming(s),null);assert.equal(Air.incoming(s,1).returned,true);
 assert.equal(s.events.filter(e=>e.type==='returnSeeker'&&e.car===0).length,1);
 go(44);assert.equal(s.shots.length,0);assert.equal(q.hp,q.maxHp-14);
});
test('a premature shield still absorbs normal chip damage and a missile cannot bounce back and forth',()=>{
 const early=headOn();early.go(1,{shield:true},{fire:true});early.go(38);
 assert.equal(early.p.hp,early.p.maxHp-3.5);assert.equal(early.s.shots.length,0);
 const {s,p,q,go}=headOn();go(1,{fire:true});go(20);go(1,{}, {shield:true});go(34);
 assert.equal(s.shots[0].owner,1);go(1,{shield:true});go(16);
 assert.equal(p.hp,p.maxHp-3.5);assert.equal(q.hp,q.maxHp);assert.equal(s.shots.length,0);
 assert.equal(s.events.filter(e=>e.type==='returnSeeker').length,1);
});
test('one shield only returns one missile, never a freeze bolt or a lost lock',()=>{
 for(const kind of ['seeker','freeze','lost']){
  const {s,p,q,go}=headOn();
  go(1,{},kind==='freeze'?{freeze:true}:{fire:true});
  const b=s.shots[0];if(kind==='lost')delete b.lock;
  if(kind==='seeker')s.shots.push({...b});
  go(kind==='freeze'?10:19);go(1,{shield:true});go(16);
  assert.ok(!p.frozen);assert.equal(p.hp,p.maxHp-(kind==='freeze'?1:3.5));
  assert.equal(s.shots.filter(b=>b.returned).length,kind==='seeker'?1:0);
  assert.equal(q.hp,q.maxHp);
 }
});
test('a live boost is visible to every driver and on tape but ends on release, ice and EMP',()=>{
 const {p,q,go}=headOn();const boost={gas:1,boost:true};
 go(2,boost,boost);assert.ok(p.boosting&&q.boosting);
 p.frozen=1;q.empStall=1;go(1,boost,boost);assert.ok(!p.boosting&&!q.boosting);
 p.frozen=q.empStall=0;go(1,boost,boost);go(1);assert.ok(!p.boosting&&!q.boosting);
 const g=playing();g.key('w');g.key('shift');g.go(15);g.key('shift','keyup');g.go(6);
 assert.ok(g.run('tape.some(f=>f.cars[0].boosting)'));assert.ok(!g.run('tape.at(-1).cars[0].boosting'));
});
test('a wreck on the finish line cannot win, even after a live driver crosses in the same step',()=>{
 const s=W.create(0,'mall','classic','full'),r=Race.start(s,'mall'),gate=r.gates.at(-1);
 for(const id of [0,1]){r.progress[id]=5;Object.assign(s.cars[id],{x:gate.x+149-id*6,y:gate.y,deck:gate.deck});}
 Race.tick(s);
 s.cars[0].x-=8;s.cars[1].x-=8;s.cars[1].hp=0;
 Race.tick(s);assert.equal(r.winner,0);assert.equal(r.progress[1],5);
 assert.equal(s.cars[1].raceWrecked,true);
});
test('a closed shutter suppresses the return prompt until there is a clear shot',()=>{
 const {s,p}=headOn();
 s.props=[{kind:'gate',x:461,y:480,w:13,h:120}];
 s.shots=[{kind:'seeker',owner:1,lock:0,x:530,y:540,z:0,vx:-445,vy:0,life:1.3}];
 assert.equal(Air.incoming(s,0,W.coverBetween),null);
 s.props[0].broken=true;
 const time=()=>Air.incoming(s,0,W.coverBetween).eta;
 assert.ok(time()<W.RETURN_WINDOW);
 p.vx=-300;assert.ok(time()>W.RETURN_WINDOW);
});
test('a descending seeker can clear a crate and still hit the car behind it',()=>{
 for(const z of [68,65]){
  const {s,go,p}=headOn();
  s.props=[{kind:'crate',x:432,y:522,w:36,h:36,baseZ:0,hp:14}];
  s.shots=[{kind:'seeker',owner:1,lock:0,x:580,y:540,z,vx:-445,vy:0,life:1.3,bounces:0}];
  const warned=!!Air.incoming(s,0,W.coverBetween);
  go(33);
  assert.equal(p.hp<p.maxHp,z===68);
  assert.equal(warned,p.hp<p.maxHp);
 }
});
test('the warning favors a possible return, then the earliest contact, regardless of shot order',()=>{
 const g=playing();
 g.run(`const defender=state.cars[0];
  Object.assign(defender,{x:0,y:0,a:0,vx:0,vy:0,boost:100,shield:0,energyCool:0,shieldCool:0,empStall:0,safeUntil:0});
  const bolt={kind:'freeze',owner:1,lock:0,x:65,y:0,vx:-400,vy:0,life:1};
  const missile={...bolt,kind:'seeker',x:-139,vx:445};
  state.shots=[bolt,missile];`);
 const threat=()=>g.run('Airwaves.incoming(state,0,null,returnReady).kind');
 assert.equal(threat(),'seeker');
 g.run('state.shots.reverse()');assert.equal(threat(),'seeker');
 g.run('defender.boost=0');assert.equal(threat(),'freeze');
 g.run('defender.boost=100;missile.returned=true');assert.equal(threat(),'freeze');
 g.run('bolt.vx=-32;bolt.life=2');assert.equal(threat(),'seeker');
});
const Sprint=require('../dist/sprint.js');
test('live ghost pace compares the same stretch of road across different speeds and never times a shortcut as a straight',()=>{
 const line=[];
 for(let i=0;i<=50;i++)line.push(i*30,0,0,0);
 const r={ghost:line,best:{splits:[150,300]},ticks:86,splits:[]};
 const p={x:450,y:7,z:0,vx:310,vy:0};
 const before=JSON.stringify([r,p]);
 assert.equal(Sprint.paceGap(r,p),-4);assert.equal(JSON.stringify([r,p]),before);
 r.ticks=92;assert.equal(Sprint.paceGap(r,p),2);
 for(const change of [{y:126},{z:70},{vx:-160},{vx:0},{vx:10,vy:175}])assert.equal(Sprint.paceGap(r,{...p,...change}),null);
 r.splits=[110];r.ticks=198;
 assert.equal(Sprint.paceGap(r,p),null,'wrong leg even when revisiting the same street');
 assert.equal(Sprint.paceGap(r,{...p,x:960}),6);
 r.splits=[];r.ticks=90;
 r.ghost=line.map((q,i)=>i%4||i<48?q:q+400);
 assert.equal(Sprint.paceGap(r,p),null,'no interpolation over a portal');
 r.ghost=line.map((q,i)=>i%4||i<64?q:q-420);
 assert.equal(Sprint.paceGap(r,{...p,x:120}),null,'same line twice is ambiguous');
});
test('both the human and the bot get ramp guidance only when they have missed the deck entrance',()=>{
 for(const id of ['mall','drivein','ironworks']){
  const s=W.create(0,id,'classic','full'),g=Race.start(s,id).gates.find(g=>g.deck>=0),b=s.bridges[g.deck];
  assert.equal(Sprint.missedRamp(s,{...g,deck:-1},g),true);
  assert.equal(Sprint.missedRamp(s,g,g),false);
  const before={...g,deck:-1};before[b.vertical?'y':'x']+=b.reach+20;
  assert.equal(Sprint.missedRamp(s,before,g),false);
 }
});
test('race prompts respect the first gate and respawn protection, while hop stays available',()=>{
 const g=setup({coarse:true});g.go(2);g.run("prefs.energyHud='all';startEvent('combatRace');skipIntro()");g.go(2);
 g.run("const p=state.cars[0];p.boost=100;handleMatchEvent({type:'seeker',car:0,x:p.x,y:p.y},{})");
 assert.equal(g.id('ammo').textContent,'GUNS LOCKED');
 assert.equal(g.id('toast').textContent,'SEEKER STORED');
 assert.equal(g.id('sp').textContent,'SPECIAL LOCKED');
 const ready=id=>g.id('act'+id).getAttribute('data-ready')==='true';
 assert.ok(ready('Hop'));assert.ok(!ready('Freeze')&&!ready('Shield')&&!ready('Rear')&&!ready('Mine'));
 assert.match(g.id('actFreeze').getAttribute('aria-label'),/gate 1/i);
 g.run('state.race.progress[1]=1');g.go(2);
 assert.ok(ready('Shield')&&ready('Freeze'));
 assert.notEqual(g.id('ammo').textContent,'GUNS LOCKED');
 assert.equal(g.id('sp').textContent,'SPECIAL READY');
 g.run("handleMatchEvent({type:'seeker',car:0,x:p.x,y:p.y},{})");
 assert.equal(g.id('toast').textContent,'SEEKER. TRACK A RIVAL');
 g.run('p.safeUntil=state.time+1');g.go(2);
 assert.equal(g.id('reserve').textContent,'PROTECTED');
 assert.equal(g.id('touch').getAttribute('data-locked'),'true');
 assert.ok(!ready('Shield')&&ready('Hop'));
 g.run('p.safeUntil=0');g.go(2);assert.ok(ready('Shield'));
 assert.equal(g.id('touch').getAttribute('data-locked'),'false');
});
test('a gate directly overhead shows the way back to the ramp on radar, then updates on the deck',()=>{
 for(const action of ["startEvent('combatRace')","startSprint()"]){
  const game=setup();game.go(2);
  game.run(action+`;skipIntro();
   const route=state.sprint||state.race,gate=route.gates.find(q=>q.deck>=0),driver=state.cars[0];
   route.gate=gate;
   Object.assign(driver,{x:gate.x,y:gate.y,deck:-1});
   function readRadar(){
    const lines=[],ctx=new Proxy(g,{get(o,k){return k==='fillText'?t=>lines.push(t):o[k];}});
    atlas.radar(ctx,state,1280,720,'KB',false);
    return lines.slice(-2).join('|');
   }`);
  const route=game.run('readRadar()');
  assert.match(route,/^TO RAMP\|[1-9]\d*m$/);
  assert.equal(route.split('|')[1],game.run("bearing(driver,atlas.navigate(state).path.find(q=>Math.hypot(driver.x-q.x,driver.y-q.y)>58)).split(' ')[1]"));
  game.run('driver.deck=gate.deck');
  assert.equal(game.run('readRadar()'),'GATE 5|0m');
  assert.equal(game.run('atlas.navigate(state).path.length'),1);
 }
});
test('the listener hears the roof below a bridge and open air on top of it, even at identical map coordinates',()=>{
 let shelter;
 const g=setup({audio:{enabled:true,musicEnabled:false,engine(){},fire(){},effect(){},ambient(o){shelter=o.shelter;}}});
 g.go();g.id('start').click();g.run('skipIntro()');g.go(2);
 g.run('Object.assign(state.cars[0],{x:state.bridges[0].x,y:state.bridges[0].y,z:0,deck:-1});worldSound()');
 assert.equal(shelter,1);
 g.run('Object.assign(state.cars[0],{deck:0,z:state.bridges[0].rise});worldSound()');assert.equal(shelter,0);
});
test('centered gunfire has one dry path and an echo without sending the master bus or warnings back into the delay',async()=>{
 const Sound=require('../dist/sound.js');
 const param=()=>({value:0,setTargetAtTime(v){this.value=v;},cancelScheduledValues(){},setValueAtTime(){},exponentialRampToValueAtTime(){}});
 const nodes=[],make=props=>{const node={outputs:[],connect(to){this.outputs.push(to);},...props};nodes.push(node);return node;};
 let clock,delay;
 class Context{
  constructor(){clock=this;this.state='running';this.currentTime=1;this.destination={};}
  createGain(){return make({gain:param()});}
  createOscillator(){return make({frequency:param(),start(){},stop(){}});}
  createBiquadFilter(){return make({frequency:param(),Q:param()});}
  createDelay(){return delay=make({delayTime:param()});}
  createBufferSource(){return make({start(){},stop(){}});}
  resume(){return Promise.resolve();}
 }
 const audio=Sound.create(Context);assert.equal(nodes.length,0);
 assert.equal(await audio.toggle(),true);
 const fx=nodes.find(node=>node.outputs.includes(delay)&&node.outputs.some(n=>n.outputs?.includes(clock.destination)));
 assert.ok(fx);const master=fx.outputs.find(n=>n!==delay);
 const emit=cue=>{const n=nodes.length;audio.effect(cue);return nodes.slice(n).find(k=>k.gain).outputs;};
 assert.deepEqual(emit('fire'),[fx]);assert.deepEqual(emit('lowArmor'),[master]);
 assert.deepEqual(master.outputs,[clock.destination]);
 const reflected=nodes.find(n=>n.outputs.includes(delay)&&n.gain?.value===0);
 assert.ok(reflected);audio.ambient({shelter:1});assert.ok(reflected.gain.value>0);
 clock.currentTime+=.2;audio.ambient({shelter:0});assert.equal(reflected.gain.value,0);
});
test('a reflected knockout keeps its impact time, shooter and return beat for Wreck of the Night',()=>{
 const {s,p,q,go}=headOn(),jury=require('../dist/night.js').judge();
 q.hp=9;s.night={};
 go(1,{}, {fire:true});go(18);go(1,{shield:true});go(14);
 const shot=s.shots.find(b=>b.returned);assert.ok(shot);
 for(let i=0;i<60&&q.hp;i++){
  W.step(s,[{},{}],1/60,hit=>jury.nominate(s,hit));jury.finish(s);
 }
 assert.equal(q.hp,0);const award=jury.best;
 assert.equal(award.by,p.id);assert.equal(award.target,q.id);
 assert.equal(award.title,'Perfect Return');assert.equal(award.returnedAt,shot.firedAt);
 assert.equal(award.lead[0].at,shot.firedAt);
});
test('Explore and Sprint reuse a bounded photo reel without touching the timer, saved ghost or HUD',()=>{
 for(const start of ['start(true)','startSprint()']){
  const g=setup({render:true,focus:true});g.go(2);g.run(start+';skipIntro()');
  if(start==='startSprint()'){g.go(160);assert.equal(g.run('tape.length'),0);}
  g.key('w');g.go(260);g.key('w','keyup');
  assert.ok(g.run('tape.length>82&&tape.length<=92&&!canReplay()'));
  const before=g.run('JSON.stringify([career,state,match,tape])'),t=g.run('state.time');
  g.key('o');assert.equal(g.id('photoTime').hidden,false);g.key('[');g.go();g.key('[');g.go();
  assert.ok(g.draws.at(-1).time<t-.03);g.id('photoSeek').value=0;g.id('photoSeek').oninput();g.go(4);
  assert.ok(g.draws.at(-1).time<t-2.8);
  assert.equal(g.run('JSON.stringify([career,state,match,tape])'),before);
  g.key('Escape');g.key('w');g.go(4);assert.ok(g.run('state.time')>t);
 }
});
test('a controller can step a single frame, scrub on hold, frame a shot and return to the same replay',()=>{
 const pad={axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))},g=playing({pad});
 const tap=(i,n=2)=>{pad.buttons[i].pressed=true;g.go(n);pad.buttons[i].pressed=false;g.go();};
 g.run("result('loss');replayAgain()");g.go(58);tap(2);assert.equal(g.run('mode'),'photo');
 const time=g.run('replay.now'),t=g.run('photoClip.tick');tap(4);assert.equal(g.run('photoClip.tick'),t-1);
 tap(5);assert.equal(g.run('photoClip.tick'),t);tap(4,36);assert.ok(g.run('photoClip.tick')<t-14);
 pad.axes[0]=.75;g.go(30);pad.axes[0]=0;assert.ok(g.run('photoOrbit')>.5);tap(12);assert.ok(g.run('photoZoom')>1);
 assert.equal(g.run('replay.now'),time);tap(1);assert.equal(g.run('mode'),'replay');
});
test('Impact lands on the actual knockout frame at 60 Hz, including late in a match',()=>{
 const g=playing();g.run(`result('loss');replayAgain();
  const offset=11.125-replay.frames[0].time;
  for(const [i,f] of replay.frames.entries()){f.time+=offset;f.cars[0].hp=i<31?8:0;}
  replay.hit=replay.frames[31].time;replay.kind='seeker';replay.now=replay.hit-.2;replay.to=replay.frames.at(-1).time;`);
 g.id('replayPhoto').click();g.id('photoMoment').click();g.go();
 assert.equal(g.run('photoClip.now'),g.run('replay.hit'));assert.equal(g.run('photoClip.view.cars[0].hp'),0);
 g.key('[');g.go();assert.equal(g.run('photoClip.view.cars[0].hp'),8);
});
test('the optional mirror shows the right sky, a live return and visible rivals from the actual seat',()=>{
 const g=setup({render:true});g.go(2);g.id('start').click();g.run('skipIntro()');g.go(4);
 const sky=[],paint=[],point=(...p)=>p.forEach(v=>assert.ok(Number.isFinite(v)));
 const m={setTransform:point,beginPath(){},moveTo:point,lineTo:point,closePath(){},fill(){paint.push(this.fillStyle);},fillRect:point,
  createLinearGradient(...p){point(...p);return {addColorStop(at,c){point(at);sky.push(c);}};}};
 g.id('rearCanvas').getContext=()=>m;
 g.run(`prefs.mirror=true;syncMirror();
  Object.assign(state,{hour:2,props:[],bridges:[],roads:[],time:6});
  state.cars.length=2;
  Object.assign(state.cars[1],{x:0,y:0,z:0,a:0,roadZ:0});
  Object.assign(state.cars[0],{x:-165,y:40,z:0,a:0,roadZ:0,cloak:2});
  state.shots=[{kind:'seeker',lock:1,owner:0,x:-130,y:-15,vx:340,vy:0,z:0,life:1,firedAt:5.7,returned:true}];`);
 const render=()=>{
  sky.length=paint.length=0;g.run('state.time+=.15');
  const before=g.run('JSON.stringify(state)');g.run('drawRearView(state,0,1)');assert.equal(g.run('JSON.stringify(state)'),before);
  return sky.join();
 };
 const day=render();assert.ok(paint.includes('#87ffe9'));assert.ok(!paint.includes(g.run('state.cars[0].spec.color')));
 g.run('state.hour=0;state.shots[0].life=0;state.cars[0].cloak=0');
 assert.notEqual(render(),day);assert.ok(!paint.includes('#87ffe9'));assert.ok(paint.includes(g.run('state.cars[0].spec.color')));
 g.run("state.shots[0].life=1;state.shots[0].x=110;state.cars[0].metal={lamps:3}");render();
 assert.ok(!paint.includes('#87ffe9'));assert.ok(!paint.includes('#fff2b0'));
});
test('the rear glass shows a custom paint job and distinguishes a bus from a hatch even before meshes load',()=>{
 const g=setup({render:true});g.go(2);g.id('start').click();g.run('skipIntro()');g.go(4);
 const ink='#be31a8',paint=[],ghost=[],m={beginPath(){this.x=[];},moveTo(x){this.x.push(x);},lineTo(x){this.x.push(x);},
  fill(){if(this.fillStyle===ink)paint.push(...this.x);if(this.fillStyle==='#ff459f88')ghost.push(...this.x);},closePath(){},fillRect(){},createLinearGradient:()=>({addColorStop(){}})};
 g.id('rearCanvas').getContext=()=>m;
 g.run(`prefs.mirror=true;syncMirror();Object.assign(state,{props:[],roads:[],bridges:[],shots:[]});
  state.cars.length=2;Object.assign(state.cars[0],{x:0,y:0,z:0,a:0});
  Object.assign(state.cars[1],{x:-150,y:0,z:0,roadZ:0,hp:90,cloak:0,paint:'${ink}'});`);
 function width(type,angle){
  paint.length=0;
  g.run(`state.time+=.2;Object.assign(state.cars[1],{type:${type},spec:W.GARAGE[${type}],a:${angle}});drawRearView(state,0)`);
  assert.ok(paint.length>=4&&paint.every(Number.isFinite),'visible paint on the body');
  return Math.max(...paint)-Math.min(...paint);
 }
 for(const angle of [0,Math.PI/2,Math.PI])assert.ok(width(10,angle)>width(3,angle)*1.25);
 g.run('state.cars.length=1;state.sprint={best:{car:3},echo:{x:-150,y:0,z:0,a:0}};state.time+=.2;drawRearView(state,0)');
 const extent=()=>Math.max(...ghost)-Math.min(...ghost),first=extent();assert.ok(first>0);ghost.length=0;
 g.run('state.sprint.ghostCar=10;state.time+=.2;drawRearView(state,0)');
 assert.ok(extent()>first*1.25,'the selected ghost uses its recorded car');
});
test('a second thumb activates energy moves on contact while the gas stays down, with no synthetic repeat',()=>{
 const g=playing({coarse:true});g.run("held.set(1,'gas')");
 for(const id of ['Shield','Mine','Hop','Rear','Freeze']){
  const b=g.id('act'+id);
  b.onpointerdown({isPrimary:false,pointerType:'touch',preventDefault(){}});
  assert.equal(g.run('tap'+id),true);assert.equal(g.run('held.get(1)'),'gas');
  g.run('tap'+id+'=false');b.onclick({detail:1,pointerType:'touch'});
  assert.equal(g.run('tap'+id),false);
  b.onclick({detail:0});assert.equal(g.run('tap'+id),true);
 }
});
test('weapon taps, mouse clicks and keyboard activation all cycle forward by one',()=>{
 const g=playing();g.run("Object.assign(state.cars[0],{seeker:2,scatter:3,equipped:'standard'})");g.go(2);
 const b=g.id('arsenal'),weapon=()=>g.run('W.equipped(state.cars[0])');
 b.onclick({detail:1,pointerType:'mouse'});assert.equal(weapon(),'seeker');
 b.onpointerdown({isPrimary:true,pointerType:'touch',preventDefault(){}});
 assert.equal(weapon(),'scatter');b.onclick({detail:1});assert.equal(weapon(),'scatter');
 b.onclick({detail:0});assert.equal(weapon(),'standard');
});
test('only a fast, clear pass produces a rush and it is heard on the side of the closest point',()=>{
 const calls=[],g=setup({audio:{effect:(...args)=>calls.push(args)}});
 g.run(`const pair=W.create(0,'mall','classic','full');pair.props=[];pair.cars.length=2;
  const [driver,other]=pair.cars;
  Object.assign(driver,{x:0,y:0,a:0,vx:285,vy:0,z:0});
  Object.assign(other,{x:56,y:52,a:Math.PI,vx:285,vy:0,z:0});
  passSound(pair,driver);
  other.vx=-250;other.x=-50;passSound(pair,driver);
  other.x=56;other.cloak=1;passSound(pair,driver);
  other.cloak=0;other.z=80;passSound(pair,driver);
  other.z=0;pair.props=[{kind:'gate',x:24,y:0,w:6,h:120}];passSound(pair,driver);`);
 assert.equal(calls.length,0);
 g.run('pair.props[0].broken=true;passSound(pair,driver);other.y=-52;passSound(pair,driver)');
 assert.equal(calls.length,2);assert.equal(calls[0][0],'whoosh');
 assert.ok(calls[0][1]>.7&&calls[1][1]<-.7);assert.ok(calls[0][2]>0&&calls[0][2]<1);
});
test('a pad can return a seeker with D-pad up and gets a distinct cue and a short rumble',()=>{
 const pad={axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
 const effects=[],audio={enabled:false,engine(){},effect:name=>effects.push(name)};
 const g=playing({pad,audio});audio.enabled=true;
 g.run(`const duo=state.cars;state.props=[];state.shots=[];state.pickups=[];
  for(const c of duo.slice(1))Object.assign(c,{frozen:5,x:-500,y:465,vx:0,vy:0});
  Object.assign(duo[0],{x:-150,y:465,a:Math.PI,hp:110,boost:100,vx:0,vy:0,z:0,roadZ:0,deck:-1,shield:0,energyCool:0,shieldCool:0});
  state.shots.push({kind:'seeker',owner:1,vx:445,vy:0,x:-300,y:465,z:0,life:1.55,lock:0,bounces:0});`);
 g.go(2);assert.match(g.id('tell').textContent,/↑ TO RETURN/);assert.equal(g.id('actShield').getAttribute('data-return'),'true');
 g.rumbles.length=0;pad.buttons[12].pressed=true;g.go(2);pad.buttons[12].pressed=false;g.go(20);
 assert.ok(g.run('state.shots.some(b=>b.returned&&b.owner===0)'));
 assert.equal(effects.filter(k=>k==='returnSeeker').length,1);assert.ok(g.rumbles.length);
 assert.equal(g.id('actShield').getAttribute('data-return'),'false');
});
test('camera thrust and engine pitch follow the actual motor, including stalls and free overdrive',()=>{
 const engine=[],g=playing({audio:{engine:(speed,alive,type,boost)=>engine.push(boost),effect(){}}});
 g.run(`for(const c of state.cars.slice(1))c.frozen=3;state.props=[];state.shots=[];state.pickups=[];
  Object.assign(state.cars[0],{x:-150,y:465,a:Math.PI,hp:110,vx:0,vy:0,z:0,roadZ:0,deck:-1,boost:80,empStall:1})`);
 g.key('w');g.key('shift');g.go(4);
 const agree=active=>{assert.equal(g.run('!!state.cars[0].boosting'),active);assert.equal(g.run('boosting'),active);assert.equal(engine.at(-1),active);};
 agree(false);g.run('Object.assign(state.cars[0],{empStall:0,frozen:1})');g.go(2);agree(false);
 g.run('Object.assign(state.cars[0],{frozen:0,overdrive:2,boost:0})');g.go(2);agree(true);
 g.key('shift','keyup');g.go(2);agree(false);
});
test('the guest prompt accounts for forward prediction without changing the authoritative shield window',()=>{
 const g=setup();g.go();g.id('start').click();g.go(3);
 const ready=()=>g.run('returnReady(you,lock)');
 g.run(`const you=state.cars[1],lock={kind:'seeker',eta:.32,life:1};
  Object.assign(you,{hp:110,boost:100,shield:0,energyCool:0,shieldCool:0,empStall:0,safeUntil:0});
  Object.assign(mp,{active:true,role:'guest',predictedLead:4/60,localId:1});`);
 assert.ok(!ready());g.run("mp.role='host'");assert.ok(ready());
 g.run("mp.role='guest';lock.eta=.26");assert.ok(ready());
 g.run("lock.life=.22");assert.ok(!ready());
 g.run('lock.life=1;mp.waiting=true');assert.ok(!ready());
 g.run('mp.waiting=false;mp.paused=true');assert.ok(!ready());
 g.run('mp.active=false;mp.paused=false;mp.waiting=true');assert.ok(ready());
 g.run('state.sprint={}');assert.ok(!ready());
 g.run('state.sprint=null;state.full=false;state.chapter=null;state.arena="mall"');assert.ok(!ready());
});
test('the predicted contact uses the receiving car’s actual length, width and approach speed',()=>{
 const s=W.create(),c=s.cars[0];
 Object.assign(c,{type:10,x:0,y:0,z:0,vx:0,vy:0,a:0});
 s.shots=[{kind:'seeker',lock:0,owner:1,x:190,y:0,z:0,vx:-445,vy:0,life:1}];
 const eta=()=>Air.incoming(s).eta;
 assert.ok(eta()<W.RETURN_WINDOW);assert.equal(eta(),(190-W.Dynamics.dimensions(10)[0])/445);
 c.a=Math.PI/2;assert.ok(eta()>W.RETURN_WINDOW);
 c.vx=170;assert.ok(eta()<W.RETURN_WINDOW);
});

test('the Seeker nose follows the actual height of the shot over hills and both bridge axes',()=>{
 const root={window:{Wreck:W}},s=W.create(0,'mall','classic','full');
 const source=require('node:fs').readFileSync(require.resolve('../dist/scene3d.js'),'utf8');
 require('node:vm').runInNewContext(source.replace('root.LCR3D={draw};',
  `root.LCR3D={seek(s,q,face){
    scene=s;gpu={face,halo(){}};cam={x:q.x-88,y:q.y};F=[1,0];R=[0,1];w=1280;cx=f=640;
    projectile(q,false,true);
  }};`),root);
 for(const deck of [-1,0,1]){
  const b=s.bridges[deck],v=b?.vertical;
  const shot={x:(b?.x||0)-(v?0:410),y:(b?.y||0)-(v?410:0),vx:v?0:445,vy:v?445:0,
   kind:'seeker',deck,z:26,vz:-138,life:1.2,returned:true};
  const A=require('../dist/arenas.js');
  if(b)A.trackShot(s,shot,shot.x,shot.y);
  const points=[],before=JSON.stringify(shot);
  root.window.LCR3D.seek(s,shot,pts=>points.push(...pts));
  assert.equal(JSON.stringify(shot),before);
  const axis=v?1:0,tip=points.reduce((p,q)=>p[axis]>q[axis]?p:q);
  const moved={...shot,x:tip[0],y:tip[1]},dt=(tip[axis]-(v?shot.y:shot.x))/445;
  assert.ok(dt>0);
  if(b)A.trackShot(s,moved,shot.x,shot.y);else moved.z+=shot.vz*dt;
  assert.ok(Math.abs(tip[2]-13-moved.z)<1e-6);
 }
});
test('a replay between frames moves the round up the slope as well as forward',()=>{
 const g=playing();
 g.run(`result('loss');replayAgain();
  const f=replay.frames[5];
  f.shots=[{x:2,y:3,z:30,vx:420,vy:0,vz:120,life:1,kind:'seeker',owner:1}];
  replay.now=f.time+1/60;sampleReplay(replay);`);
 assert.equal(g.run('f.shots[0].z'),30);
 assert.ok(g.run('Math.abs(replay.view.shots[0].x-9)<1e-6&&Math.abs(replay.view.shots[0].z-32)<1e-6'));
});
test('hot fuel and cooling soot each share one draped patch and rebuild it on a reused replay slot',()=>{
 const H=require('../dist/hills.js'),root={window:{LCRHills:H}};
 const source=require('node:fs').readFileSync(require.resolve('../dist/scene3d.js'),'utf8');
 require('node:vm').runInNewContext(source.replace('root.LCR3D={draw};',
  'root.LCR3D={paint(s,f,a,h,burn){scene=s;gpu={burn};burnPatch(f,a,h);}};'),root);
 const land={x:-100,y:-100,w:200,h:200,cell:100,nx:3,ny:3,z:[0,0,0,0,25,0,0,0,0]};
 const s={full:true,hills:[{kind:'land',land}]},mark={x:0,y:0,z:25,r:48},seen=[];
 const paint=(fade,heat)=>root.window.LCR3D.paint(s,mark,fade,heat,(patch,a,h)=>seen.push({patch,a,h}));
 const before=JSON.stringify([s,mark]);
 paint(1,1);paint(.5,-.25);
 assert.equal(seen.length,2);const p=seen[0].patch;
 assert.equal(p,seen[1].patch);assert.equal(seen[1].h,-.25);assert.equal(seen[1].a,.5);
 assert.ok(p.parts.length>1);
 for(const ring of p.parts){
  assert.ok(Object.isFrozen(ring));
  for(const [x,y,z] of ring)assert.ok(Math.abs(z-H.height(land,x,y)-.22)<1e-5);
 }
 assert.equal(JSON.stringify([s,mark]),before);
 mark.z=92;paint(.9,.6);assert.notEqual(seen[2].patch,p);
 assert.equal(seen[2].patch.parts.length,1);
 assert.ok(seen[2].patch.parts[0].every(point=>point[2]===92.22));
 for(const key of ['x','y','r']){
  mark[key]+=5;paint(.6,0);assert.notEqual(seen.at(-1).patch,seen.at(-2).patch);
 }
 paint(0,1);assert.equal(seen.length,6);
});

test('a saved highlight can scrub back before a warning without showing the future event',()=>{
 const g=playing();g.run(`result('loss');replayAgain();
  const earlier=savedFrame({...replay.frames[0],show:null,objectives:{}});
  const later=savedFrame({...replay.frames[1],show:{kind:'rock'},objectives:{broadcast:{done:true}}});
  replay.frames=[earlier,later];replay.now=later.time;replay.hit=later.time;`);
 g.id('replayPhoto').click();g.go();
 assert.equal(g.run('photoClip.view.show.kind'),'rock');
 assert.ok(g.run('photoClip.view.broadcast.done'));
 g.run('seekPhoto(0)');g.go();
 assert.ok(g.run('!photoClip.view.show&&!photoClip.view.broadcast'));
 g.id('photoMoment').click();g.go();
 assert.equal(g.run('photoClip.view.show.kind'),'rock');
});

test('a Perfect Return photo stays on the shield until the replay cuts to the other car',()=>{
 const g=playing();
 g.run(`result('loss');replayAgain();
  const f=replay.frames;
  const moment=f[23].time,blast=f[39].time;
  Object.assign(replay,{start:f[0].time,hit:blast,now:moment,approach:0,target:1,winner:{returnedAt:moment,victims:[]}});`);
 g.key('o');g.go();
 const check=id=>assert.equal(g.run('drawOpts.viewCar'),id);
 check(0);
 g.id('photoMoment').click();g.go();check(1);
 g.run('seekPhoto((moment-photoClip.start)*60)');g.go();check(0);
 g.run("prefs.fx='calm';seekPhoto(0)");g.go();check(1);
 g.key('Escape');assert.equal(g.run('replay.now'),g.run('moment'));
});

test('opening the camera just before an impact keeps that exact replay instant until the driver seeks',()=>{
 const g=playing();g.run(`result('loss');replayAgain();
  replay.hit=replay.frames[8].time;replay.now=replay.hit-.003;
  for(const [i,f] of replay.frames.entries())f.cars[0].hp=i<8?5:0;`);
 const at=g.run('replay.now');
 g.key('o');g.go();assert.equal(g.run('photoClip.now'),at);
 assert.equal(g.run('photoClip.view.cars[0].hp'),5);
 g.id('photoMoment').click();g.go();assert.equal(g.run('photoClip.view.cars[0].hp'),0);
 g.key('Escape');assert.equal(g.run('replay.now'),at);
});

test('Customize photographs the fitted car, keeps locked previews off the save and returns to Customize',()=>{
 const pad={axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))},g=setup({render:true,focus:true,pad});
 g.go(2);g.id('looksOpen').click();g.run(`garageOrbit=.74;lookButtons.find(o=>o.q.id==='gold'&&o.kind==='paint').b.onpointerenter()`);
 assert.ok(g.run('state.cars[0].paint'));g.id('looksPhoto').click();g.go(2);
 assert.ok(g.run("mode==='photo'&&drawOpts.mode==='garage'&&photoOrbit===.74&&!photoClip&&!state.cars[0].paint"));
 assert.ok(g.id('photoTime').hidden);g.key('Escape');g.go();
 assert.ok(g.run("mode==='garage'&&looksOpen&&look.paint==='factory'"));
 assert.equal(g.storage.get('lcr-look-v32'),undefined);
 const tap=i=>{pad.buttons[i].pressed=true;g.go();pad.buttons[i].pressed=false;g.go();};
 tap(2);assert.equal(g.run('mode'),'photo');tap(1);assert.equal(g.run('mode'),'garage');
 g.id('looksClose').click();g.id('start').click();g.run('skipIntro()');g.go();
 assert.equal(g.run('drawOpts.mode'),'playing');
});

test('the garage preview visits the whole roster in both directions and returns from Customize to the same car',()=>{
 const g=setup({render:true,focus:true,coarse:true});g.go(2);
 const save=g.run('JSON.stringify(career)');
 for(const direction of [-1,1]){
  for(let n=1;n<=W.GARAGE.length;n++){
   g.id(direction<0?'prevRide':'nextRide').click();
   const i=(W.GARAGE.length+direction*n)%W.GARAGE.length,name=W.GARAGE[i].name;
   assert.equal(g.run('state.cars[0].type'),i);
   assert.equal(g.id('turnName').textContent,name);assert.equal(g.id('rideName').textContent,name);
   assert.equal(g.id('garage').children[i].getAttribute('aria-pressed'),'true');
  }
 }
 g.id('nextRide').click();g.id('fitHere').offsetWidth=160;g.id('fitHere').click();
 assert.equal(g.id('looks').hidden,false);g.id('looksClose').click();
 assert.equal(g.id('looks').hidden,true);assert.ok(g.id('fitHere').focused);
 assert.equal(g.run('JSON.stringify(career)'),save);
 g.id('start').click();g.run('skipIntro()');g.go();assert.equal(g.run('state.cars[0].type'),1);
});
test('Hop availability follows takeoff, landing, raised decks and bare road',()=>{
 const g=setup({coarse:true});g.go();g.id('start').click();g.run("skipIntro();prefs.energyHud='all';const driver=state.cars[0];driver.boost=100");g.go(2);
 for(const [where,ready] of [[{flight:0,airVz:0,z:20,roadZ:20,deck:-1},true],[{airVz:100},false],[{airVz:-100,z:38},false],[{flight:.4,z:20},false],[{flight:0,airVz:0,deck:0},false],[{deck:-1},true]]){
  g.run('Object.assign(driver,'+JSON.stringify(where)+');energyHud(driver)');
  assert.equal(g.id('actHop').getAttribute('data-ready'),String(ready));
  assert.equal(g.id('actShield').getAttribute('data-ready'),'true');
 }
});
test('panel jams silence both firing directions and clear on the first HUD frame after repair',()=>{
 const g=setup({coarse:true});g.go();g.id('start').click();
 g.run("skipIntro();prefs.energyHud='all';state.panels=true;state.mutators={hardcore:true};const jamCar=state.cars[0];jamCar.boost=100");g.go(4);
 const normal=g.id('weaponMark').getAttribute('d');
 g.run("for(let i=0;i<2;i++)Panels.hit(state,jamCar,jamCar.x+100,jamCar.y+100,38)");
 g.go();assert.equal(g.id('ammo').textContent,'GUN JAM');assert.notEqual(g.id('weaponMark').getAttribute('d'),normal);
 assert.equal(g.id('actRear').getAttribute('data-ready'),'false');
 assert.match(g.id('actRear').getAttribute('aria-label'),/jam/i);
 assert.equal(g.id('actMine').getAttribute('data-ready'),'true');
 g.run('Panels.repair(jamCar)');g.go();assert.notEqual(g.id('ammo').textContent,'GUN JAM');
 assert.equal(g.id('weaponMark').getAttribute('d'),normal);assert.equal(g.id('actRear').getAttribute('data-ready'),'true');
});
test('extra-life respawns can return a locked shot, grid-locked respawns cannot',()=>{
 const g=setup();g.go();g.id('start').click();g.run("skipIntro();const c=state.cars[0],missile={kind:'seeker',eta:.2,life:1};Object.assign(c,{safeUntil:state.time+2,boost:100})");
 assert.ok(g.run('returnReady(c,missile)'));g.run('state.convoy={}');assert.ok(!g.run('returnReady(c,missile)'));
});
test('a locked Seeker can reverse during standard respawn protection without cancelling it',()=>{
 const {s,p,go}=headOn();go(1,{}, {fire:true});go(19);
 p.safeUntil=s.time+2;go(1,{shield:true});go(12);
 assert.ok(s.shots[0]?.returned);assert.ok(p.safeUntil>s.time);assert.equal(p.hp,p.maxHp);
});
test('Nova Shield shows the free second press even if the boost tank is empty',()=>{
 const g=setup({coarse:true});g.go();g.id('start').click();g.run("skipIntro();state.perks={nova:1};Object.assign(state.cars[0],{shield:1.2,shieldCool:10,energyCool:3,boost:0})");
 g.go(2);assert.equal(g.id('actShield').getAttribute('data-ready'),'true');
 assert.match(g.id('actShield').getAttribute('aria-label'),/Detonate Nova/);assert.equal(g.id('costShield').textContent,'0');
 g.key('r');g.go(2);g.key('r','keyup');
 assert.equal(g.run('state.cars[0].shield'),0);assert.equal(g.id('actShield').getAttribute('data-ready'),'false');
});
test('a hill in Tactical does not lift the body off its wheels or move the hit target',()=>{
 const game=setup();game.go();
 const poses=game.run(`(()=>{
  const body=[],ctx=g;for(const z of [0,125,150]){
   const moves=[];ctx.translate=(...xy)=>moves.push(['shift',...xy]);ctx.scale=(...xy)=>moves.push(['scale',...xy]);
   car({...state.cars[0],x:100,y:200,a:0,z,roadZ:z?125:0,deck:-1});body.push(moves);
  }
  return body;
 })()`);
 assert.deepEqual(poses[0],poses[1]);assert.notDeepEqual(poses[1],poses[2]);
});
test('a failed scene allocation frees the scaled renderer and leaves the Canvas fallback sharp',()=>{
 const {source}=require('./game-harness.cjs'),events={},state={cars:[]};let uploads=0;
 const broken={sharpness:()=>.62,syncAssets:()=>uploads++,begin(){throw Error('No scene buffer');}};
 const canvas={addEventListener(k,f){events[k]=f;},getContext:()=>broken};
 const root={WebGL2RenderingContext:function(){},document:{getElementById:()=>canvas},console:{warn(){}},dispatchEvent(){},Event};
 root.window=root;
 const code=source('roadgl.js').replace('function pipeline(gl){','function pipeline(gl){return gl;');
 require('node:vm').runInNewContext(source('sky.js')+code,root);
 const road=root.LCRRoad;road.prepare(state);assert.equal(road.sharpness(),.62);
 assert.equal(road.begin({s:state}),null);
 assert.ok(canvas.hidden&&road.plain());assert.equal(road.quality(),null);
 assert.equal(road.sharpness(),1);road.syncAssets();assert.equal(uploads,0);
 events.webglcontextrestored();assert.equal(road.plain(),false);
 road.prepare(state);road.syncAssets();assert.equal(uploads,1);
});

test('a solo report after Friends reuses every row and opens the correct rivalry',()=>{
 const g=setup({focus:true});
 g.run('start();skipIntro();mp.active=true;mp.names={};mode="ended";wreckReport()');
 const rows=g.id('statsList').children.slice();
 assert.equal(rows.length,6);assert.equal(g.id('reportSeries').hidden,true);
 assert.ok(rows.every(r=>r.children[4].hidden));
 g.run("mp.active=false;returnToGarage();start();skipIntro();result('win')");
 assert.equal(g.id('reportSeries').hidden,false);
 for(const [i,row] of rows.entries()){
  assert.equal(row,g.id('statsList').children[i]);
  const cell=row.children[4],b=cell.children[0];
  assert.equal(cell.hidden,false);
  if(b.disabled){assert.equal(b.textContent,'YOU');continue;}
  b.click();assert.ok(g.run('archive.open'));
  assert.ok(b.getAttribute('aria-label').startsWith(g.id('airRival').textContent+' rivalry.'));
  g.key('Escape');assert.ok(b.focused);
 }
});

test('leaving for a Tactical garage drops the 3D scene and dash references to the last match',()=>{
 const g=playing();
 g.run('prefs.mirror=true;syncMirror();window.cleared=0;LCR3D.release=()=>cleared++');
 g.go(8);
 assert.ok(g.run('mirrorState&&counted===state'));
 g.key('c');g.go(2);assert.ok(g.run('tactical'));
 g.key('Escape');g.id('back').click();g.go();
 assert.ok(g.run('mode==="garage"&&cleared===1&&!mirrorState&&!counted'));
});

test('Friends keeps the local game on the development relay and leaves hosted games on secure sockets',()=>{
 const {DEFAULT_PORT}=require('../relay/dev-relay.cjs'),vm=require('node:vm');
 const code=require('./game-harness.cjs').source('net.js');
 function relay(hostname){
  const box={location:{hostname},Wreck:W};
  vm.runInNewContext(code,box);
  return new URL(box.LCRNet.RELAY_URL);
 }
 for(const host of ['localhost','127.0.0.1']){
  const url=relay(host);
  assert.equal(url.protocol,'ws:');assert.equal(url.hostname,'127.0.0.1');
  assert.notEqual(url.port,'4190','WebKit blocks this port');assert.equal(+url.port,DEFAULT_PORT);
 }
 const published=relay('markjrogers92.github.io');
 assert.equal(published.protocol,'wss:');assert.notEqual(published.hostname,'127.0.0.1');
});

test('an airborne prop stays with its frame through rewinds, stored highlights and a return to play',()=>{
 const g=playing();
 g.run(require('./game-harness.cjs').source('props.js'));
 const check=g.run('('+function(){
  const P=window.LCRProps,c=state.cars[0],loose=P.update(state,[]);
  const i=loose.findIndex(o=>o.m==='cone'||o.m==='bin'),cone=loose[i];
  const pos=o=>[o.x,o.y,o.z,o.cx,o.cy,o.q,o.live];
  const before=pos(cone);
  film(true);
  Object.assign(c,{x:cone.x-30,y:cone.y,a:0,z:cone.z,vx:420,vy:0});
  state.time+=1/60;P.update(state,[]);
  c.x=state.bounds.left+80;c.y=state.bounds.top+80;c.vx=0;
  for(let j=0;j<12;j++){state.time+=1/60;P.update(state,[]);}
  film(true);const airborne=pos(cone),saved=savedFrame(tape.at(-1));
  for(let j=0;j<28;j++){state.time+=1/60;P.update(state,[]);}
  film(true);const current=pos(cone);
  togglePhoto(true);
  const at=f=>{
   photoClip.now=f.time;sampleReplay(photoClip);
   return pos(P.update(photoClip.view,[])[i]);
  };
  const mid=at(tape.at(-2)),start=at(tape.at(-3)),next=at(tape.at(-1));
  photoClip.frames=[saved];const playback=at(saved);
  togglePhoto(false);
  return {before,airborne,current,mid,start,next,playback,resumed:pos(P.update(state,[])[i])};
 }.toString()+')()');
 assert.ok(check.airborne[6]&&check.airborne[2]>check.before[2]);
 assert.deepEqual(check.mid,check.airborne);
 assert.deepEqual(check.start,check.before);
 assert.deepEqual(check.next,check.current);
 assert.deepEqual(check.playback,check.airborne);
 assert.deepEqual(check.resumed,check.current);
});
test('a pickup keeps its cut on one slope and rebuilds if the ground or location changes',()=>{
 const H=require('../dist/hills.js'),root={Wreck:W,LCRHills:H};root.window=root;
 const src=require('./game-harness.cjs').source('scene3d.js');
 require('node:vm').runInNewContext(src.replace('root.LCR3D={draw};',`
  root.LCR3D={draw};root.showPad=(s,q,face)=>{
   scene=s;gpu={face};F=[1,0];R=[0,1];cp=1;sp=0;f=530;w=900;h=540;cam={x:-120,y:0,z:44};
   supplyStand(q,s,false);
  };`),root);
 const land={x:0,y:-100,w:200,h:200,cell:100,nx:3,ny:3,z:[0,5,10,0,5,10,0,5,10]};
 const s={time:3,full:true,hills:[]},q={x:100,y:0,z:0,ready:120,kind:'repair',permanent:true};
 const draw=()=>{const plate=[];root.showPad(s,q,(points,color)=>{if(color==='#091627')plate.push(points);});return plate[0];};
 const flat=draw();assert.ok(flat.every(p=>p[2]===.33));
 s.hills=[{kind:'land',land}];
 const slope=draw();assert.ok(slope.every(p=>Math.abs(p[2]-.33-H.height(land,p[0],p[1]))<1e-6));
 s.time+=.5;assert.equal(draw(),slope);
 q.x+=20;assert.notEqual(draw(),slope);
});

test('the loss tip and replay name a returned Seeker and never offer a second return',()=>{
 const g=playing();
 g.run("const fatal={by:1,target:0,credited:true,amount:9,kind:'seeker',dx:0,dy:40,ko:true};markImpact(fatal)");
 assert.match(g.run('lossNote()'),/SEEKER.*turns green/);
 g.run("markImpact({...fatal,returnedAt:0});state.cars[0].hp=0;result('loss')");
 assert.match(g.id('endNote').textContent,/PERFECT RETURN.*only once/);
 assert.doesNotMatch(g.id('endNote').textContent,/turns green/);
 g.run('replayAgain()');
 assert.match(g.id('replayWho').textContent,/PERFECT RETURN/);
});
