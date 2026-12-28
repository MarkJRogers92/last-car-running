'use strict';
// Build 91: playing at a computer. Mouse, full screen, volumes, cameras, dash.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {setup,source,W,A}=require('./game-harness.cjs');
const drive=more=>{const q=setup({focus:true,...more});q.go();q.id('start').onclick();q.run('skipIntro()');q.go(3);return q;};
const gun=q=>q.run('state.cars[0].equipped');
const arm=q=>q.run("for(const k of ['weapon','seeker','scatter'])W.pickup(state.cars[0],k);W.selectWeapon(state.cars[0],'standard')");
const LEFT={button:0,buttons:1},MIDDLE={button:1,buttons:4},RIGHT={button:2,buttons:2};

test('weapon keys work while Boost is held, whatever the keyboard prints on them',()=>{
 const q=drive();arm(q);q.key('Shift');
 q.key('#','keydown',{code:'Digit3'});assert.equal(gun(q),'seeker','Shift and 3 on a US keyboard');
 q.key('"','keydown',{code:'Digit2'});assert.equal(gun(q),'weapon','Shift and 2 on a UK keyboard');
 q.key('Shift','keyup');q.key('4');assert.equal(gun(q),'scatter','a plain number still works');
 q.key('ArrowUp','keydown',{code:'Numpad8'});assert.equal(gun(q),'scatter','the number pad arrows still drive');
});

test('left click fires, right click uses the special, and both can be held at once',()=>{
 const q=drive();
 assert.ok(q.send('mousedown',LEFT));assert.ok(q.run('input().fire'));
 q.send('mousedown',{button:2,buttons:3});assert.ok(q.run('input().special'));assert.ok(q.run('input().fire'));
 q.send('mouseup',{button:0,buttons:2});assert.ok(!q.run('input().fire'));assert.ok(q.run('input().special'));
 q.send('mouseup',{button:2,buttons:0});assert.ok(!q.run('input().special'));
 assert.ok(q.send('contextmenu',{}),'the browser menu stays away during a match');
 q.key('Escape');assert.ok(!q.send('contextmenu',{}),'and comes back in the menus');
});

test('one quick click is one shot, even between two frames',()=>{
 const q=drive();q.send('mousedown',LEFT);q.send('mouseup',{button:0,buttons:0});q.go(2);
 assert.ok(q.run("state.shots.some(b=>b.owner===0)||state.cars[0].cool>0"));
});

test('a tap, a menu button and photo mode never fire the gun',()=>{
 const q=drive();
 q.send('pointerdown',{pointerType:'touch'});q.send('mousedown',LEFT);assert.ok(!q.run('input().fire'),'a tap sends a pretend click');
 q.send('pointerdown',{pointerType:'mouse'});q.send('mousedown',{...LEFT,target:{closest:()=>({})}});assert.ok(!q.run('input().fire'),'a click on the pause button');
 q.key('Escape');q.send('mousedown',LEFT);q.key('Escape');assert.ok(!q.run('input().fire'),'a click made while paused');
 q.run('photoOn=true');q.send('mousedown',LEFT);assert.ok(!q.run('mouse.size'));
});

test('the gun stops if the button comes up where the page cannot see it',()=>{
 const q=drive();q.send('mousedown',LEFT);q.send('mousemove',{buttons:0});assert.ok(!q.run('input().fire'));
 q.send('mousedown',LEFT);q.key('Escape');q.key('Escape');assert.equal(q.run('mode'),'playing');assert.ok(!q.run('input().fire'));
 q.send('mousedown',LEFT);q.send('blur');assert.equal(q.run('mouse.size'),0);
});

test('the wheel steps through weapons both ways, one for each flick',()=>{
 const q=drive();arm(q);q.go(12);const roll=(deltaY,more)=>q.send('wheel',{deltaY,deltaMode:0,...more});
 assert.ok(roll(100));assert.equal(gun(q),'weapon');q.go(12);
 roll(100);assert.equal(gun(q),'seeker');q.go(12);
 roll(-100);assert.equal(gun(q),'weapon','up goes back');q.go(12);
 roll(-3,{deltaMode:1});assert.equal(gun(q),'standard','Firefox counts in lines');q.go(12);
 for(let i=0;i<40;i++){roll(10);q.go();}
 assert.equal(gun(q),'weapon','one long trackpad flick is one weapon');q.go(12);
 for(let i=0;i<3;i++){roll(120);q.go(6);}
 assert.equal(gun(q),'standard','a notched wheel turned quickly counts every notch');q.go(12);
 assert.ok(!roll(100,{ctrlKey:true}),'zooming the page is left alone');
 q.key('Escape');assert.ok(!roll(100),'and so is scrolling a menu');
});

test('stepping backwards is the reverse of stepping forwards',()=>{
 const s=W.create(0,'mall','classic','full'),c=s.cars[0];for(const k of ['seeker','mortar','rail'])W.pickup(c,k);
 W.selectWeapon(c,'standard');const there=[],back=[];
 for(let i=0;i<4;i++)there.push(W.cycle(c));for(let i=0;i<4;i++)back.push(W.cycle(c,-1));
 assert.deepEqual(there,['seeker','mortar','rail','standard']);assert.deepEqual(back,['rail','mortar','seeker','standard']);
});

test('the pointer hides once it rests, and returns when it moves',()=>{
 const q=drive(),idle=()=>q.id('shell').attrs['data-idle'];
 q.send('mousemove',{buttons:0,clientX:5,clientY:5});q.go(3);assert.equal(idle(),'false');
 q.go(130);assert.equal(idle(),'true');
 q.send('mousemove',{buttons:0,clientX:5,clientY:5});q.go(2);assert.equal(idle(),'true','browsers repeat the last position');
 q.send('mousemove',{buttons:0,clientX:6,clientY:5});q.go(2);assert.equal(idle(),'false');
});

test('Full screen fills the screen, and leaving it during a match pauses',()=>{
 const q=setup({focus:true,fullscreen:true});q.go();
 assert.equal(q.id('fillScreen').hidden,false);q.id('fillScreen').onclick();
 assert.equal(q.id('fillScreen').attrs['aria-pressed'],'true');assert.equal(q.id('fillToggle').textContent,'On');
 q.id('start').onclick();q.run('skipIntro()');q.go(3);assert.equal(q.run('mode'),'playing');
 q.run('document.exitFullscreen()');assert.equal(q.run('mode'),'paused');assert.equal(q.id('fillToggle').textContent,'Off');
 q.key('Enter','keydown',{altKey:true});assert.equal(q.id('fillToggle').textContent,'On');assert.equal(q.run('mode'),'paused','Alt and Enter does nothing else');
});

test('Full screen is not offered where the browser cannot do it, or to a finger',()=>{
 for(const q of [setup(),setup({fullscreen:true,coarse:true})]){
  q.go();assert.equal(q.id('fillScreen').hidden,true);assert.equal(q.id('fillRow').hidden,true);assert.equal(q.id('fillToggle').hidden,true);
 }
});

// A small stand-in for the browser's sound, enough to read every volume.
function desk({noContext=false}={}){
 const vm=require('node:vm'),gains=[],media=[],timers=[];let played=[];
 const param=()=>({value:0,setTargetAtTime(v){this.value=v;(this.path??=[]).push(v);},setValueAtTime(v){this.value=v;},cancelScheduledValues(){},exponentialRampToValueAtTime(){}});
 const node=()=>({to:[],connect(n){this.to.push(n);}});
 class Context{
  constructor(){this.state='suspended';this.currentTime=20;this.sampleRate=100;this.destination={};}
  createGain(){const g={...node(),gain:param()};gains.push(g);return g;}
  createOscillator(){return {...node(),frequency:param(),start(){},stop(){}};}
  createMediaElementSource(){return node();}
  createBuffer(ch,len){const data=Array.from({length:ch},()=>new Float32Array(len));return {duration:2,length:len,getChannelData:i=>data[i]};}
  createBufferSource(){const n={...node(),playbackRate:param(),start(){played.push(n);},stop(){}};return n;}
  decodeAudioData(){return Promise.resolve({duration:2,length:4});}
  resume(){this.state='running';return Promise.resolve();}
  suspend(){this.state='suspended';return Promise.resolve();}
 }
 class Audio{constructor(url){this.url=url;media.push(this);}play(){return Promise.resolve();}pause(){}removeAttribute(){}load(){}}
 const root={Audio,fetch:()=>Promise.resolve({ok:true,arrayBuffer:()=>Promise.resolve(new ArrayBuffer(4))}),setTimeout:f=>{timers.push(f);return timers.length;},clearTimeout(){},console};
 vm.runInNewContext(source('sound.js'),root);
 const s=root.LCRAudio.create(noContext?undefined:Context);
 // Follow a sound from its source to the bus it lands on.
 const bus=n=>{while(n&&!root.buses.includes(n))n=n.to?.[0];return root.buses.indexOf(n);};
 return {s,gains,media,timers,take:()=>played.splice(0),bus,root};
}
const settle=async()=>{for(let i=0;i<30;i++)await Promise.resolve();};
const near=(a,b,why)=>assert.ok(Math.abs(a-b)<1e-9,(why||'')+' '+a+' against '+b);

test('full volume is the Build 90 mix, and each slider moves only its own sounds',async()=>{
 const d=desk(),{s}=d;s.setArena('fossil');s.toggleMusic();await s.toggle();await settle();
 const [fx,music,voice]=d.gains;d.root.buses=[fx,music,voice];
 near(fx.gain.value,.52);near(music.gain.value,.28*.52);near(voice.gain.value,.52);
 s.setVolume('effects',.5);near(fx.gain.value,.26);near(music.gain.value,.28*.52);near(voice.gain.value,.52);
 s.setVolume('voices',.2);near(voice.gain.value,.52*.2);near(fx.gain.value,.26);
 s.setVolume('music',0);near(music.gain.value,0);near(voice.gain.value,.52*.2);
 s.setVolume('music',.5);near(music.gain.value,.14*.52);
 await s.toggle();near(fx.gain.value,0,'Sound off');near(voice.gain.value,0,'voices are part of Sound');near(music.gain.value,.14*.52);
 s.setVolume('effects',1);near(fx.gain.value,0,'a slider never turns Sound back on');
 await s.toggle();near(fx.gain.value,.52);near(voice.gain.value,.52*.2,'both come back where they were left');
});

test('talking goes to the voice slider and a crash to the effects one',async()=>{
 const d=desk(),{s}=d;await s.toggle();await settle();d.root.buses=d.gains.slice(0,3);d.take();
 s.voice('start');await settle();s.voice('start');const said=d.take();assert.ok(said.length,'the line played');
 assert.ok(said.every(n=>d.bus(n)===2),'voices');
 s.effect('hit');const hit=d.take();assert.ok(hit.every(n=>d.bus(n)===0),'effects');
});

test('music dips under a voice and comes back to the level you chose',async()=>{
 const d=desk(),{s}=d;s.setArena('fossil');s.toggleMusic();await s.toggle();await settle();
 const music=d.gains[1];s.setVolume('music',.5);music.gain.path=[];
 s.voice('start');await settle();s.voice('start');
 const path=music.gain.path;assert.equal(path.length,2);near(path[0],.05*.52,'dip');near(path[1],.14*.52,'back');
});

test('music without Web Audio follows its slider too',async()=>{
 const {s,media}=desk({noContext:true});s.setVolume('music',.5);s.toggleMusic();await settle();
 near(media[0].volume,.14);s.setVolume('music',1);near(media[0].volume,.28);s.setVolume('music',0);near(media[0].volume,0);
});

const PREFS='lcr-prefs-v31',levels=[['musicVolume','music'],['effectsVolume','effects'],['voicesVolume','voices']];
const deck=()=>{const set=[];return {set,enabled:true,musicEnabled:true,setVolume:(k,v)=>set.push([k,v]),effect(){},engine(){},fire(){},voice(){}};};
test('volumes are remembered, and a Build 90 profile or a broken one starts at full',()=>{
 const audio=deck(),q=setup({focus:true,audio});q.go();
 assert.deepEqual(audio.set.splice(0),[['music',1],['effects',1],['voices',1]]);
 q.id('settingsOpen').onclick();q.id('effectsVolume').value='40';q.id('effectsVolume').oninput();
 assert.deepEqual(audio.set.splice(0),[['effects',.4]]);assert.equal(q.id('effectsVolumeValue').textContent,'40');
 const saved=q.storage.get(PREFS);assert.deepEqual(JSON.parse(saved).volume,{music:100,effects:40,voices:100});
 const again=deck();setup({audio:again,saved:{[PREFS]:saved}});assert.deepEqual(again.set,[['music',1],['effects',.4],['voices',1]]);
 for(const volume of [undefined,null,7,{music:'loud',effects:-5,voices:900},{music:NaN}]){
  const a=deck(),p=setup({audio:a,saved:{[PREFS]:JSON.stringify({skill:'hard',camera:'tactical',volume})}});
  assert.deepEqual(a.set,[['music',1],['effects',1],['voices',1]],JSON.stringify(volume));
  assert.equal(p.run('prefs.skill'),'hard','the rest of the profile is kept');
 }
});

test('arrows and a controller move a slider sideways and still move between rows',()=>{
 const pad={axes:[0,0,0,0],buttons:Array.from({length:16},()=>({pressed:false,value:0}))},audio=deck(),q=setup({focus:true,audio,pad});q.go();
 const push=i=>{pad.buttons[i].pressed=true;q.go();pad.buttons[i].pressed=false;q.go();};
 q.id('settingsOpen').onclick();const lit=()=>q.run('overlayButtons()[overlayAt]')===q.id('musicVolume');
 for(let i=0;i<9&&!lit();i++)q.key('ArrowDown');assert.ok(lit(),'the slider is a stop on the way down');
 q.key('ArrowLeft');q.key('ArrowLeft','keydown',{repeat:true});assert.equal(q.run('prefs.volume.music'),80,'holding the key keeps going');
 q.key('ArrowRight');assert.equal(q.run('prefs.volume.music'),90);assert.ok(lit());
 push(14);assert.equal(q.run('prefs.volume.music'),80);push(15);push(15);push(15);assert.equal(q.run('prefs.volume.music'),100,'and stops at the end');
 push(13);assert.ok(!lit(),'down moves on');q.key('ArrowUp');assert.ok(lit(),'up comes back');
});

// The chase camera, without a graphics card.
function lens(){
 const vm=require('node:vm'),scripts=vm.createContext({LCRArenas:A,Wreck:W});
 vm.runInContext('window=globalThis;',scripts);vm.runInContext(source('streets.js'),scripts);
 vm.runInContext(source('scene3d.js').replace('root.LCR3D={draw};','root.LCR3D={draw, camera:()=>cam};'),scripts);
 const g=new Proxy({},{get:(_o,k)=>String(k).startsWith('create')?()=>({addColorStop(){}}):()=>{}}),api=scripts.window.LCR3D;
 return (s,o)=>{const told=api.draw(g,s,{w:1280,h:720,dt:1/60,mode:'playing',...o}),c=api.camera(),p=s.cars[0];
  return {ahead:(c.x-p.x)*Math.cos(p.a)+(c.y-p.y)*Math.sin(p.a),side:(c.y-p.y)*Math.cos(p.a)-(c.x-p.x)*Math.sin(p.a),z:c.z,turn:Math.cos(c.a-p.a),told};};
}
test('looking behind is an instant cut to the front of the car and back',()=>{
 const look=lens(),s=W.create();s.cars[0].a=.7;s.cars[0].vx=Math.cos(.7)*200;s.cars[0].vy=Math.sin(.7)*200;const before=JSON.stringify(s);
 for(let i=0;i<20;i++)look(s,{});
 const chase=look(s,{}),back=look(s,{rear:true}),again=look(s,{});
 assert.ok(chase.ahead<-100&&chase.turn>.99);
 assert.ok(back.ahead>100&&back.turn<-.99,'one frame');assert.ok(Math.abs(back.side)<8);
 assert.ok(Math.cos(back.told.heading-s.cars[0].a)<-.99,'the damage arrows know which way you face');assert.equal(back.told.x,undefined,'no sight on the road behind');
 assert.ok(again.ahead<-100&&again.turn>.99,'one frame back');
 assert.equal(JSON.stringify(s),before);
 assert.ok(look(s,{rear:true,mode:'paused'}).ahead<0,'only while driving');assert.ok(look(s,{rear:true,photo:true}).ahead<0);
});
test('the Hood camera rides on every car, over hills and bridges, and leaves the match alone',()=>{
 const look=lens();
 for(const arena of ['mall','fossil','drivein','ironworks','suburbs','pier'])for(let type=0;type<W.GARAGE.length;type++){
  const s=W.create(type,arena,'classic','full'),p=s.cars[0],before=JSON.stringify(s),q=look(s,{hood:true});
  assert.ok(Math.abs(q.ahead)<30&&Math.abs(q.side)<3,arena+' '+type);assert.ok(q.z-(p.z||0)>12&&q.z-(p.z||0)<40,arena+' '+type+' height '+q.z);
  assert.ok(q.told.x>0,'the sight is still on the road ahead');assert.equal(JSON.stringify(s),before);
  assert.ok(look(s,{hood:true,rear:true}).ahead>90,'looking behind works from the hood');
 }
 const s=W.create();assert.ok(look(s,{hood:true,mode:'garage'}).ahead<0);assert.ok(look(s,{hood:true,photo:true}).ahead<0);
});
test('C goes to Tactical, Hood and Chase, and the choice is remembered',()=>{
 const q=drive({render:true}),name=()=>q.id('camera').textContent,saved=()=>JSON.parse(q.storage.get(PREFS)).camera;
 assert.equal(q.run('refreshSettings(),1')&&name(),'Chase');q.key('c');assert.equal(name(),'Tactical');assert.equal(saved(),'tactical');
 q.key('c');assert.equal(name(),'Hood');assert.equal(saved(),'hood');q.draws.length=0;q.go(2);assert.ok(q.draws.every(d=>d.hood===true)&&q.draws.length);
 const again=setup({render:true,saved:{[PREFS]:q.storage.get(PREFS)}});again.go(2);assert.equal(again.id('camera').textContent,'Hood');assert.ok(again.draws.every(d=>!d.hood),'the garage keeps its own view');
 q.run('state.cars[0].hp=0');q.draws.length=0;q.go();assert.ok(q.draws.every(d=>!d.hood),'a wreck is seen from outside');
 q.run('state.cars[0].hp=50');q.key('c');assert.equal(name(),'Chase');q.draws.length=0;q.go();assert.ok(q.draws.every(d=>!d.hood));
});
test('hold Z or the mouse wheel to look behind',()=>{
 const q=drive({render:true,saved:{[PREFS]:JSON.stringify({mirror:true})}}),rear=()=>{q.draws.length=0;q.go();return !!q.draws.at(-1)?.rear;},mirror=()=>q.id('rearView').attrs['data-back'];
 assert.equal(rear(),false);assert.equal(q.id('rearView').hidden,false);assert.equal(mirror(),'false');
 q.key('z');assert.equal(rear(),true);assert.equal(mirror(),'true','the mirror would show the same road');assert.ok(!q.run('input().fire'));
 q.key('z','keyup');assert.equal(rear(),false);assert.equal(mirror(),'false');
 q.send('mousedown',MIDDLE);assert.equal(rear(),true);q.send('mouseup',{button:1,buttons:0});assert.equal(rear(),false);
 q.key('z');q.key('Escape');q.key('Escape');assert.equal(rear(),false,'a pause lets go of it');
});

test('the dash keeps its size in a small window and grows with a big one',()=>{
 const q=setup(),size=(w,h,touch=false)=>q.run(`dashScale(${w},${h},${touch})`);
 for(const [w,h] of [[390,844],[1024,640],[1280,720],[1366,690],[3440,700]])assert.equal(size(w,h),1,w+'x'+h);
 assert.equal(size(1920,1080),1.5);assert.equal(size(2560,1440),2);assert.equal(size(3440,1440),2,'ultrawide goes by its height');
 assert.equal(size(5120,2880),2.5,'and it stops somewhere');assert.equal(size(2732,2048,true),1,'a tablet keeps the touch layout');
});
test('the speedometer sits clear of the map, and phones keep the number',()=>{
 const q=setup({focus:true});q.go();q.id('start').onclick();q.run('skipIntro()');q.go(3);
 const Z=q.run('LCRAtlas.DIAL');assert.ok(Z>40&&Z<52,'as tall as the map');
 const at=[];const g=new Proxy({},{get:(_t,k)=>(...a)=>{at.push([k,...a]);},set:()=>true});
 q.run('LCRAtlas').dial(g,1280,720,{mph:88});const [x,y]=at.find(c=>c[0]==='translate').slice(1);
 assert.ok(x+Z<1280-186-4&&x-Z>900&&y+Z<=710,'between the message and the map');
 assert.ok(at.some(c=>c[0]==='fillText'&&c[1]==='88'));
 for(const c of at)for(const n of c.slice(1))if(typeof n==='number')assert.ok(Number.isFinite(n),c.join(' '));
 for(const mph of [0,160,400])q.run('LCRAtlas').dial(g,1280,720,{mph,boosting:true});
 q.run('pw=1280;ph=720');q.go();assert.equal(q.id('heads').attrs['data-dial'],'true');
 q.run('pw=700;ph=400');q.go();assert.equal(q.id('heads').attrs['data-dial'],'false');
});
test('a compact map gets its number back and a map that grows with the dash',()=>{
 const q=setup({focus:true});q.go();q.id('start').onclick();q.run('skipIntro()');q.go(3);
 q.run('pw=1920;ph=1080;dash=dashScale(pw,ph,false)');q.go();assert.equal(q.id('heads').attrs['data-dial'],'true');
 q.run('state.full=false;mapDraw()');assert.equal(q.id('heads').attrs['data-dial'],'false','the speed is not hidden for a dial that is not there');
 const box=(w,h)=>q.run(`(()=>{let k=1,x=0,y=0,done;const real={};pw=${w};ph=${h};dash=dashScale(pw,ph,false);
  const spy={scale:a=>{k*=a;},translate:(a,b)=>{x+=a*k;y+=b*k;},fillRect:(a,b,c,d)=>{done=[x,y,c*k,d*k];}};
  for(const n in spy){real[n]=g[n];g[n]=(...a)=>{if(!done)spy[n](...a);};}
  try{mapDraw();}finally{for(const n in real)g[n]=real[n];}return done;})()`);
 const small=box(1280,720),big=box(1920,1080);
 assert.equal(small[2],158,'as before in a small window');assert.equal(big[2],158*1.5);
 for(const [b,w,h] of [[small,1280,720],[big,1920,1080]]){assert.ok(b[0]>0&&b[0]+b[2]<w&&b[0]+b[2]>w-20,'in the corner');assert.ok(b[1]>0&&b[1]+b[3]<h&&b[1]+b[3]>h-20);}
});
test('a wide monitor is filled from edge to edge',()=>{
 const shell=/#shell\{[^}]*\}/.exec(source('style.css'))[0];assert.doesNotMatch(shell,/max-width/);
});

// The headlight shader is plain arithmetic, so it can be run here.
function beamOf(text){
 const body=/float castBeam\(vec2 q,float z,int i\)\{([\s\S]*?)\n\}/.exec(text)[1].replace(/\b(float|vec4) (?=[a-z]+=)/g,'let ');
 return require('node:vm').runInNewContext(`(q,z,i,lamps,optics)=>{const {exp,abs,floor,min,max}=Math,mod=(a,b)=>a-b*floor(a/b),step=(a,b)=>b<a?0:1,mix=(a,b,t)=>a+(b-a)*t,
  smoothstep=(a,b,x)=>{const t=max(0,min(1,(x-a)/(b-a)));return t*t*(3-2*t);};${body}}`);
}
test('one broken headlight fades across the middle instead of stopping on a line',()=>{
 const beam=beamOf(source('roadgl.js')),lamps=[{x:29,y:0,z:1,w:0}];
 for(const kitX of [0,9.5])for(const high of [0,4]){
  const at=(x,y,mask)=>beam({x:29+x,y},0,0,lamps,[{x:kitX,y:11,z:0,w:mask+high}]);
  for(const x of [10,40,90,160,240]){
   const both=at(x,0,0);
   for(const mask of [1,2]){
    const dead=mask===1?-1:1;
    assert.ok(Math.abs(at(x,-1e-6,mask)-at(x,1e-6,mask))<1e-4,'no step on the centre line at '+x);
    // Nowhere may the light change faster than a whole pair of lamps does.
    let steep=0,usual=0;for(let y=-90;y<90;y+=.5){steep=Math.max(steep,Math.abs(at(x,y+.5,mask)-at(x,y,mask)));usual=Math.max(usual,Math.abs(at(x,y+.5,0)-at(x,y,0)));}
    assert.ok(steep<=usual*1.02+1e-6,'soft at '+x+': '+steep+' against '+usual);
    assert.ok(Math.abs(at(x,0,mask)-both)<1e-4);
    const lamp=kitX?kitX+.034*x:9;if(x>=40)assert.ok(at(x,dead*lamp,mask)<at(x,-dead*lamp,mask)*(kitX?.85:1),'that side is still the dark one');
    assert.equal(at(x,-dead*20,mask),at(x,-dead*20,0),'the good lamp is as bright as it was');
   }
   assert.equal(at(x,5,3),0,'both out is dark');
  }
 }
});
test('floating names use the sign lettering, but keep no picture of the stand-in',()=>{
 const src=source('scene3d.js'),from=src.indexOf('const letterTiles='),to=src.indexOf('function drawLabel(');
 let ready=false,made=0;const fonts=[];
 const g={scale(){},strokeText(){},fillText(){fonts.push(this.font);}};
 const root={document:{fonts:{check:()=>ready}},OffscreenCanvas:class{constructor(w,h){made++;this.width=w;this.height=h;}getContext(){return g;}}};
 const tile=require('node:vm').runInNewContext('const gpu={},ctx={},dash=1;'+src.slice(src.indexOf('const letterTiles='),to)+';labelTile',{root});
 assert.ok(from>0);const t={text:'HOTWIRE',s:14,color:'#fff'};
 assert.equal(tile(t),undefined);assert.equal(made,0);ready=true;assert.ok(tile(t));assert.equal(tile(t),tile(t));assert.equal(made,1);
 assert.match(fonts[0],/^800 .*"Barlow Small"/);
});

const field=(arena='mall')=>{const s=W.create(0,arena,'classic','full',3);W.setupMatch(s,6,0,true);s.night={};s.cars[0].hp=s.cars[0].maxHp=9999;return s;};
const crownedAt=s=>{s.time=s.matchRules.nextCrown;s.cars.forEach(c=>{c.safeUntil=0;});W.step(s,{},1/60);return s.crown?.id;};
test('the crown goes to somebody you can reach',()=>{
 const s=field(),[me]=s.cars;s.matchRules.drivers.forEach((d,i)=>d.heat=i*10);
 s.cars.forEach((c,i)=>{if(i){c.x=me.x+(i===2?900:4200+i*40);c.y=me.y;}});
 assert.equal(crownedAt(s),2,'the near car, though others are hotter');
 const far=field();far.matchRules.drivers.forEach((d,i)=>d.heat=i*10);far.cars.forEach((c,i)=>{if(i){c.x=far.cars[0].x+4000+i*40;c.y=far.cars[0].y;}});far.matchRules.drivers[0].heat=0;
 assert.equal(crownedAt(far),5,'with nobody near it still goes to the hottest');
 const own=field();own.matchRules.drivers.forEach(d=>d.heat=0);own.matchRules.drivers[0].heat=5;assert.equal(crownedAt(own),0,'and you can wear it');
});
test('the Flatliner no longer pulses the instant somebody is near',()=>{
 const pulse=time=>{const s=field(),f=s.cars[1];s.time=time;Object.assign(f,{type:4,spec:W.GARAGE[4],hp:90,charge:0,safeUntil:0});s.cars.slice(2).forEach(c=>c.hp=0);
  f.x=s.cars[0].x+150;f.y=s.cars[0].y;s.cars[0].safeUntil=0;W.step(s,{},1/60);return s.events.some(e=>e.type==='emp');};
 let n=0;for(let i=0;i<240;i++)if(pulse(3+i/60))n++;
 assert.ok(n>0,'it still uses the pulse');assert.ok(n<=36,'but not on '+n+' of 240 frames');
});
test('the first match holds the crown, the pacts and the radio contest for half a minute',()=>{
 const T=require('../dist/traffic.js'),s=field(),calm=field();T.beginRadio(s,'mall');T.beginRadio(calm,'mall');
 const span=s.broadcast.end-s.broadcast.starts;W.easeIn(calm);
 assert.equal(s.matchRules.nextCrown,7);assert.equal(calm.matchRules.nextCrown,30);assert.equal(calm.night.nextPact,30);
 assert.equal(calm.broadcast.starts,30);assert.equal(calm.broadcast.end-calm.broadcast.starts,span,'and the contest is as long as ever');
 for(const lean of [{time:0},{time:0,matchRules:{nextCrown:44}}]){W.easeIn(lean);if(lean.matchRules)assert.equal(lean.matchRules.nextCrown,44);}
 const first=setup({focus:true});first.go();first.id('start').onclick();assert.equal(first.run('state.matchRules.nextCrown'),30);
 for(const more of [{totalWrecks:3},{bestScore:120}]){
  const q=setup({focus:true,saved:{[first.run('CAREER_KEY')]:JSON.stringify(more)}});q.go();q.id('start').onclick();assert.equal(q.run('state.matchRules.nextCrown'),7,JSON.stringify(more));
 }
});
