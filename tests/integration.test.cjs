'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const dir=path.resolve(__dirname,'../dist'),W=require(path.join(dir,'world.js'));
const source=f=>fs.readFileSync(path.join(dir,f),'utf8');
const rect=(x,y,w,h)=>({x,y,width:w,height:h,left:x,top:y,right:x+w,bottom:y+h});
function setup(w=1280,h=720){
 const windowListeners={},ids={};let fireFrame,now=0,painted=0,controller=null;
 const ctx=new Proxy({}, {get(o,k){
  if(k==='createRadialGradient'||k==='createLinearGradient')return(...a)=>{assert.ok(a.every(Number.isFinite),k);return {addColorStop(){}}};
  return o[k]??((...a)=>{assert.ok(a.every(v=>typeof v!=='number'||Number.isFinite(v)),k+' finite');if(k==='fill'||k==='fillRect')++painted;});
 }});
 function elem(){
  const handlers={},attrs={},classes=new Set();
  return {handlers,children:[],hidden:false,dataset:{},attrs,textContent:'',style:{setProperty(){}},classList:{add:k=>classes.add(k),remove:k=>classes.delete(k),contains:k=>classes.has(k)},append(...a){this.children.push(...a)},after(){},focus(){},insertAdjacentElement(){},addEventListener(k,v){handlers[k]=v;},removeEventListener(k){delete handlers[k];},setAttribute(k,v){attrs[k]=v;},getAttribute(k){return attrs[k]??null;},getContext(){return ctx;},getBoundingClientRect(){return rect(0,0,w,h)},setPointerCapture(){},releasePointerCapture(){},querySelectorAll(){return []}};
 }
 function id(k){return ids[k]??=elem();}
 const touchButtons={};for(const k of ['left','right','drift','reverse','gas','fire','boost','special']){const e=elem();e.dataset.input=k;touchButtons[k]=e;}
 id('touch').querySelectorAll=()=>Object.values(touchButtons);
 const document={getElementById:id,createElement:elem,addEventListener(){},documentElement:elem(),querySelectorAll:()=>[],visibilityState:'visible'};
 const context=vm.createContext({document,window:{Wreck:W,devicePixelRatio:1.5,addEventListener:(k,f)=>(windowListeners[k]??=[]).push(f)},navigator:{getGamepads:()=>controller?[controller]:[]},performance:{now:()=>now},ResizeObserver:class{observe(){}},requestAnimationFrame:f=>fireFrame=f,location:{search:''},localStorage:{getItem:()=>null,setItem(){}},matchMedia:()=>({matches:false,addEventListener(){}})});
 vm.runInContext(source('scene3d.js'),context);vm.runInContext(source('game.js'),context);
 return {id,run:s=>vm.runInContext(s,context),painted:()=>painted,go(n=1){for(let i=0;i<n;i++)fireFrame(now+=1000/60);},key(k,type='keydown',repeat=false){for(const f of windowListeners[type]||[])f({key:k,code:k===' '?'Space':'Key'+k.toUpperCase(),repeat,preventDefault(){}})},touch(k,type,pointerId){touchButtons[k].handlers[type]({pointerId,preventDefault(){}});return touchButtons[k];},pad(p){controller=p;},blur(){for(const f of windowListeners.blur||[])f();}};
}
test('package: local CSS and scripts point at files and parse',()=>{
 const html=source('index.html');const assets=Array.from(html.matchAll(/(?:src|href)="([^"?#]+)(?:[?#][^"]*)?"/g),m=>m[1]).filter(s=>!s.startsWith('http'));
 assert.ok(assets.length>=4);
 for(const f of assets){assert.ok(fs.statSync(path.resolve(dir,f)).size>0); if(f.endsWith('.js'))new vm.Script(source(f));}
});
test('actual frame loop renders at desktop and phone aspect, actual shot exists, help freezes timer, Escape resumes',()=>{
 for(const [width,height] of [[1280,720],[360,705],[735,310]]){
  const q=setup(width,height);q.go(2);assert.ok(q.painted()>50);
  q.id('start').onclick();q.key(' ');q.go(3);q.key(' ','keyup');assert.equal(q.run('state.shots.some(s=>s.owner===0)'),true);
  const start=q.run('state.time');q.id('controls').onclick();q.go(4);assert.equal(q.run('state.time'),start);assert.equal(q.id('help').hidden,false);assert.equal(q.id('controls').attrs['aria-expanded'],'true');
  q.key('Escape');q.go(4);assert.ok(q.run('state.time')>start);assert.equal(q.id('help').hidden,true);
  q.id('camera').onclick();q.go(3);assert.equal(q.id('camera').textContent,'Tactical');q.id('camera').onclick();q.go(3);
  q.blur();const stop=q.run('state.time');q.go(3);assert.equal(q.run('mode'),'paused');assert.equal(q.run('state.time'),stop);
 }
});
test('simultaneous touch: hold gas and Fire; releasing one pointer leaves the other; sustained input moves car',()=>{
 const q=setup(360,705);q.go();q.id('start').onclick();q.touch('gas','pointerdown',1);q.touch('fire','pointerdown',2);q.go(10);
 assert.ok(q.run('state.cars[0].x')>170);assert.ok(q.run('state.shots.some(s=>s.owner===0)'));
 q.touch('fire','pointercancel',2);assert.equal(q.run('input().fire'),false);assert.equal(q.run('input().gas'),1);q.touch('gas','pointerup',1);assert.equal(q.run('input().gas'),0);
});
test('standard gamepad starts, drives, fires and only toggles pause once per Menu hold',()=>{
 const q=setup();q.go();const p={mapping:'standard',axes:[0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};q.pad(p);
 p.buttons[9].pressed=true;q.go(2);assert.equal(q.run('mode'),'playing');p.buttons[9].pressed=false;p.buttons[7].value=1;p.buttons[0].pressed=true;q.go(6);
 assert.ok(q.run('state.cars[0].x')>170);assert.ok(q.run('state.shots.some(s=>s.owner===0)'));
 p.buttons[9].pressed=true;q.go(2);assert.equal(q.run('mode'),'paused');p.buttons[9].pressed=false;q.go();p.buttons[9].pressed=true;q.go();assert.equal(q.run('mode'),'playing');
});
test('hold drive on actual frames breaks gate, sightline survives, garage restart restores gate',()=>{
 const q=setup();q.go();q.run('pick(1)');q.id('start').onclick();q.key('w');q.go(90);q.key('w','keyup');assert.ok(q.run('state.props.find(p=>p.kind==="gate").broken'));assert.ok(q.run('state.cars[0].x')>410);q.id('pause').onclick();q.id('back').onclick();q.go();q.id('start').onclick();q.go();assert.equal(q.run('state.props.find(p=>p.kind==="gate").broken'),false);
});
test('actual match outcome: isolated rival takes a forward shot, final winner renders, replay resets timer and cars',()=>{
 const q=setup();q.go();q.id('start').onclick();q.run('state.props=[]; state.cars[0].x=300;state.cars[0].y=450; state.cars[1].x=400;state.cars[1].y=450; state.cars[1].a=0; state.cars[1].hp=5;state.cars[2].hp=state.cars[3].hp=0');
 q.key(' ');q.go(14);q.key(' ','keyup');assert.equal(q.run('mode'),'ended');assert.equal(q.id('endTitle').textContent,'Last Car Running');q.id('again').onclick();q.go(2);assert.equal(q.run('mode'),'playing');assert.equal(q.run('state.cars.filter(c=>c.hp>0).length'),4);
});
const html=source('index.html');
if(html.includes('id="cruise"'))test('touch cruise persists while steering and firing, Brake cancels; help resets throttle',()=>{
 const q=setup(360,670);q.go();q.id('start').onclick();q.id('cruise').onclick();assert.equal(q.run('input().gas'),1);assert.equal(q.id('cruise').attrs['aria-pressed'],'true');
 q.touch('right','pointerdown',1);q.touch('fire','pointerdown',2);q.go(11);
 assert.equal(q.run('input().steer'),1);assert.ok(q.run('state.shots.some(s=>s.owner===0)'));assert.ok(q.run('state.cars[0].x')>170);
 q.touch('reverse','pointerdown',3);assert.equal(q.run('input().gas'),-1);assert.equal(q.id('cruise').attrs['aria-pressed'],'false');q.touch('reverse','pointerup',3);assert.equal(q.run('input().gas'),0);
 q.id('cruise').onclick();q.id('controls').onclick();q.key('Escape');q.go();assert.equal(q.run('input().gas'),0);assert.equal(q.run('input().fire'),false);
});
if(source('game.js').includes("if(mode==='playing'||dirty)"))test('garage and pause cache canvas until a change; select/camera invalidate, match updates',()=>{
 const q=setup();q.go();const a=q.painted();q.go(3);assert.equal(q.painted(),a);
 q.run('pick(2)');q.go();const b=q.painted();assert.ok(b>a);
 q.id('camera').onclick();q.go();const c=q.painted();assert.ok(c>b);
 q.id('start').onclick();q.go(2);const d=q.painted();assert.ok(d>c);
 q.id('pause').onclick();q.go();const e=q.painted();q.go(4);assert.equal(q.painted(),e);
});
test('arena picker starts on the mall, retains the new arena in a rematch, and switches back',()=>{
 const q=setup(390,700);q.go();assert.equal(q.run('state.arena'),undefined);
 q.id('fossilArena').onclick();q.go();assert.equal(q.run('state.arena'),'fossil');assert.equal(q.id('fossilArena').attrs['aria-pressed'],'true');
 assert.equal(q.id('arenaName').textContent,'Exit 96: Fossil Falls');
 q.id('start').onclick();q.go(3);assert.equal(q.run('state.arena'),'fossil');
 q.id('camera').onclick();q.go(3);assert.equal(q.id('camera').textContent,'Tactical');
 q.run("result('win')");assert.match(q.id('endTag').textContent,/FOSSIL FALLS/);
 q.id('again').onclick();q.go(3);assert.equal(q.run('state.arena'),'fossil');
 q.id('back').onclick();q.id('mallArena').onclick();q.go();assert.equal(q.run('state.arena'),undefined);
});
test('holding the controller arena button changes arena only once',()=>{
 const q=setup();const p={buttons:Array.from({length:16},()=>({pressed:false,value:0})),axes:[0]};
 q.pad(p);q.go();p.buttons[12].pressed=true;q.go(3);assert.equal(q.run('state.arena'),'airport');
 q.go(2);assert.equal(q.run('state.arena'),'airport');
 p.buttons[12].pressed=false;q.go();p.buttons[12].pressed=true;q.go();assert.equal(q.run('state.arena'),'pier');
});
test('impact direction and capped damage reach the HUD; pause and restart do not retain the recap',()=>{
 const q=setup();q.id('start').onclick();
 q.run("markImpact({by:0,target:1,credited:true,amount:2.4,kind:'shot',ko:true,dx:1,dy:0});markImpact({by:1,target:0,credited:true,amount:9,kind:'ram',dx:0,dy:40})");
 assert.equal(q.run("impact.in.bearing"),Math.PI/2);
 assert.equal(q.run("impact.out.ko"),true);
 q.go(2);q.id('pause').onclick();assert.equal(q.id('recap').hidden,true);
 q.run("result('win')");assert.equal(q.id('recap').hidden,false);assert.equal(q.id('recapDamage').textContent,'2');assert.equal(q.id('recapWrecks').textContent,'1');
 q.id('again').onclick();assert.equal(q.id('recap').hidden,true);assert.equal(q.run('match.dealt'),0);assert.equal(q.run('impact.in'),null);
});
test('Switchback activates Hairpin from the same control and retains the selection across a rematch',()=>{
 const q=setup();q.id('garage').children[3].onclick();q.id('fossilArena').onclick();q.go();
 q.id('start').onclick();q.go(2);
 assert.equal(q.id('carName').textContent,'Switchback');
 const before=q.run('state.cars[0].a');
 q.key('e');q.go(2);q.key('e','keyup');
 assert.ok(q.run('state.cars[0].a')>before+1.85);
 assert.match(q.id('sp').textContent,/SPECIAL [67]s/);
 q.run("result('win')");q.id('again').onclick();q.go(3);
 assert.equal(q.run('state.cars[0].type'),3);assert.equal(q.run('state.arena'),'fossil');
 assert.equal(q.run('state.cars[0].alt'),0);
});
test('Fossil rival garage toggle changes the roster, survives rematch, and resets in Mall',()=>{
 const q=setup(360,705);q.go();
 assert.equal(q.id('fossilRival').hidden,true);
 q.id('fossilArena').onclick();q.go();
 assert.equal(q.id('fossilRival').hidden,false);
 q.id('fossilRival').onclick();q.go();
 assert.equal(q.id('fossilRival').attrs['aria-pressed'],'true');
 assert.equal(q.id('rivalBrief').hidden,false);
 assert.match(source('index.html'),/id="rivalBrief"[^>]*>[^<]*Surveyor/);
 q.id('start').onclick();q.go();
 assert.equal(q.run('state.cars[1].rivalName'),'The Surveyor');
 q.run("result('win')");q.id('again').onclick();q.go();
 assert.equal(q.run('state.cars[1].rivalName'),'The Surveyor');
 q.id('back').onclick();q.id('mallArena').onclick();q.id('fossilArena').onclick();q.go();
 assert.equal(q.id('fossilRival').attrs['aria-pressed'],'false');
});
test('holding the rival shoulder button while starting does not spend the player special',()=>{
 const q=setup();const p={buttons:Array.from({length:16},()=>({pressed:false,value:0})),axes:[0]};
 q.pad(p);q.go();q.id('fossilArena').onclick();
 p.buttons[5].pressed=true;q.go(3);
 assert.equal(q.id('fossilRival').attrs['aria-pressed'],'true');
 p.buttons[9].pressed=true;q.go(4);
 assert.equal(q.run('state.cars[0].alt'),0);
 assert.equal(q.run('state.cars[1].rivalName'),'The Surveyor');
});
test('Last Admission freezes the skippable line on pause, then signals and spends Hairpin during real play',()=>{
 const q=setup(360,530);q.go();q.id('fossilArena').onclick();q.id('fossilRival').onclick();q.id('start').onclick();q.go(2);
 assert.equal(q.id('radio').hidden,false);assert.equal(q.run('state.time'),0);
 q.key('Escape');q.go(2);assert.equal(q.id('radio').hidden,true);q.key('Escape');q.key('Enter');q.go(4);
 assert.equal(q.id('radio').hidden,true);assert.match(q.id('tell').textContent,/HAIRPIN/);
 q.key('w');q.key('Shift');q.key(' ');q.go(60);
 assert.equal(q.id('tell').hidden,true);assert.ok(q.run('state.cars[1].alt>0&&state.props.find(p=>p.kind==="gate").broken'));
 q.id('pause').onclick();q.id('back').onclick();q.id('mallArena').onclick();q.id('start').onclick();q.go(2);
 assert.ok(q.run('state.time>0&&!state.chapter'));assert.equal(q.id('radio').hidden,true);
});
test('Dead Air plays its station ID, exposes a marked decoy, and rematches on the drive-in',()=>{
 const q=setup(360,530);
 q.id('driveArena').onclick();q.go();q.id('start').onclick();q.go();
 assert.match(q.id('speaker').textContent,/JUNE STATIC/);assert.match(q.id('line').textContent,/87.3/);
 q.touch('gas','pointerdown',1);q.go(3);assert.ok(q.id('radio').hidden);
 assert.equal(q.run('state.mines[0].owner'),1);assert.match(q.id('toast').textContent,/DECOY/);
 q.id('camera').onclick();q.go();q.run("result('win')");assert.match(q.id('endText').textContent,/projection booth/);
 q.id('again').onclick();q.go();assert.equal(q.run('state.chapter'),'dead-air');assert.equal(q.run('state.time'),0);
 q.id('pause').onclick();q.id('back').onclick();q.id('fossilArena').onclick();
 assert.equal(q.run('state.chapter'),undefined);
});
test('controller D-pad Down selects the drive-in once and Menu starts it',()=>{
 const q=setup(),p={buttons:Array.from({length:16},()=>({pressed:false,value:0})),axes:[0]};
 q.pad(p);q.go();p.buttons[13].pressed=true;q.go(3);p.buttons[13].pressed=false;q.go();p.buttons[13].pressed=true;q.go(3);p.buttons[9].pressed=true;q.go(2);
 assert.equal(q.run('state.chapter'),'dead-air');assert.equal(q.run('mode'),'playing');
});
test('circuit wins advance, retry stays, pausing preserves the bout, and final recaps vary by driver',()=>{
 const endings=new Set();
 for(let i=0;i<6;i++){
  const q=setup(360,530);q.id('garage').children[i].onclick();q.id('circuit').onclick();q.go();
  const draw=JSON.parse(q.run('JSON.stringify(runList)'));assert.equal(new Set(draw.map(d=>d.arena)).size,4);
  for(const [index,{arena,chapter}] of draw.entries()){
   assert.equal(q.run('W.ARENAS.indexOf(arenaMeta())'),arena);
   assert.equal(q.run('state.chapter'),chapter);assert.equal(q.run('state.cars[0].type'),i);
   assert.ok(!q.id('radio').hidden);assert.match(q.id('speaker').textContent,new RegExp((index+1)+'/4'));
   q.id('radio').onclick();q.go();q.key('Escape');q.go();q.id('again').onclick();q.go();assert.equal(q.run('mode'),'playing');
   q.run('state.cars[0].hp=0');q.go(2);assert.match(q.id('again').textContent,/Retry/);q.id('again').onclick();
   assert.equal(q.run('state.chapter'),chapter);
   q.run('state.cars.forEach(c=>c.hp=0)');q.id('radio').onclick();q.go(2);assert.match(q.id('again').textContent,/Retry/);q.id('again').onclick();
   q.id('radio').onclick();q.run('state.cars.slice(1).forEach(c=>c.hp=0)');q.go(2);assert.equal(q.run('mode'),'ended');
   if(index===3)endings.add(q.id('endText').textContent);
   q.id('again').onclick();q.go();
  }
  assert.equal(q.run('mode'),'garage');q.id('start').onclick();q.go();assert.equal(q.run('state.chapter'),undefined);
 }
 assert.equal(endings.size,6);
});
test('controller can play the circuit, skip, pause and return to the previous solo selection',()=>{
 const q=setup(),pad={buttons:Array.from({length:17},()=>({pressed:false,value:0})),axes:[0]};
 q.pad(pad);q.id('driveArena').onclick();q.go();
 const press=i=>{pad.buttons[i].pressed=true;q.go(3);pad.buttons[i].pressed=false;q.go();};
 press(4);const draw=JSON.parse(q.run('JSON.stringify(runList)'));assert.equal(q.run('state.chapter'),draw[0].chapter);assert.ok(!q.id('radio').hidden);
 press(4);assert.ok(q.id('radio').hidden);
 q.run('state.cars.slice(1).forEach(c=>c.hp=0)');q.go(2);press(9);assert.equal(q.run('state.chapter'),draw[1].chapter);
 press(9);assert.equal(q.run('mode'),'paused');press(8);assert.equal(q.run('mode'),'garage');
 press(9);assert.equal(q.run('bout'),-1);assert.equal(q.run('state.chapter'),'dead-air');
});
test('a quick tap between frames fires or uses Special once, and pause clears pending actions',()=>{
 const q=setup(344,530);q.id('start').onclick();q.go(2);
 q.key(' ');q.key(' ','keyup');
 q.touch('special','pointerdown',1);q.touch('special','pointerup',1);
 q.go(2);
 assert.ok(q.run('state.cars[0].cool>0&&state.cars[0].alt>0'));
 q.go(20);assert.equal(q.run('state.cars[0].cool'),0);
 q.key(' ');q.key(' ','keyup');q.id('pause').onclick();q.id('again').onclick();q.go(2);
 assert.equal(q.run('state.cars[0].cool'),0);
});

test('weapon button previews the real next pack for keyboard, touch and controller, even with a Breaker',()=>{
 const q=setup(360,700);q.go();q.run("drawCircuit=()=>[{arena:1,chapter:'last-admission'}]");q.id('circuit').onclick();q.key('Enter');q.go(2);
 const ammo=q.id('ammo'),note=q.id('reserve'),rack=q.id('arsenal');
 assert.equal(rack.disabled,true);
 q.run("for(const key of ['seeker','scatter'])W.pickup(state.cars[0],key)");q.go();
 assert.equal(rack.disabled,false);assert.equal(ammo.textContent,'SCATTER ×4');
 assert.match(note.textContent,/Q .*STANDARD/);
 q.key('q');q.key('q','keydown',true);q.key('q','keyup');q.go();
 assert.equal(ammo.textContent,'STANDARD');assert.match(note.textContent,/SEEKER ×3/);
 rack.onclick();q.go();assert.equal(ammo.textContent,'SEEKER ×3');
 const pad={mapping:'standard',axes:[0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
 q.pad(pad);q.go();assert.match(note.textContent,/RB .*SCATTER ×4/);
 pad.buttons[5].pressed=true;q.go(3);assert.equal(ammo.textContent,'SCATTER ×4');
 pad.buttons[5].pressed=false;q.run('state.cars[0].breaker=true');q.go();
 assert.equal(ammo.textContent,'BREAKER ×1');assert.equal(note.textContent,'THEN SCATTER ×4');
 rack.onclick();q.go();assert.equal(note.textContent,'THEN STANDARD');
 q.key('p');q.go();assert.equal(rack.hidden,true);q.key('q');q.key('p');q.go();
 assert.equal(note.textContent,'THEN STANDARD');
 q.key(' ');q.go(2);q.key(' ','keyup');
 assert.equal(ammo.textContent,'STANDARD');assert.match(note.textContent,/SEEKER ×3/);
 assert.equal(q.run('state.cars[0].scatter'),4);
});

test('a nearby booth reports debris, a distant one stays quiet and neither hides a new weapon',()=>{
 const q=setup();q.go();q.run("drawCircuit=()=>[{arena:1,chapter:'last-admission'}]");q.id('circuit').onclick();q.key('Enter');q.go();
 const booth=q.run("state.props.find(p=>p.feature==='ticket-booth')");
 const hit=()=>{booth.broken=false;booth.hp=1;q.run("W.hitProp(state,state.props.find(p=>p.feature==='ticket-booth'),3,10,0)");q.go()};
 hit();assert.doesNotMatch(q.id('toast').textContent,/DEBRIS/);
 q.run("Object.assign(state.cars[0],{x:975,y:390})");hit();
 assert.match(q.id('toast').textContent,/TICKETS .*DEBRIS/);
 q.run("state.pickups.push({x:975,y:390,kind:'seeker',ready:0})");q.go();hit();
 assert.match(q.id('toast').textContent,/SEEKER/);
 q.id('controls').onclick();assert.equal(q.id('controls').textContent,'Close');
 q.id('controls').onclick();assert.equal(q.id('controls').textContent,'Controls');
});

test('driving updates speed without rebuilding unchanged HUD text and expires short feed items first',()=>{
 const q=setup();
 q.go();q.id('start').onclick();q.go(2);
 const ammo=q.id('ammo'),initial=ammo.textContent;
 let writes=0,text=initial;
 Object.defineProperty(ammo,'textContent',{get(){return text},set(t){writes++;text=t}});
 const speed=q.id('mph').textContent;
 q.run("$('toast').textContent='';pushFeed('LONG','ko',2);pushFeed('SHORT','ko',.1)");
 q.key('w');q.go(12);
 assert.notEqual(q.id('mph').textContent,speed);
 assert.equal(writes,0);
 assert.equal(q.id('kf0').textContent,'LONG');
 assert.equal(q.id('kf1').hidden,true);
 q.run("W.pickup(state.cars[0],'seeker')");q.go();
 assert.equal(writes,1);
 assert.match(ammo.textContent,/SEEKER/);
});
