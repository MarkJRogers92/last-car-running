// Offline raster checks. The game runs unmodified. Layout, RAF and devices are simulated.
const fs=require('node:fs'), path=require('node:path'), vm=require('node:vm'), assert=require('node:assert/strict');
const {JSDOM}=require('jsdom'), {createCanvas}=require('@napi-rs/canvas');
const [task='snap',dir='dist',out='playtest',chapter='fossil']=process.argv.slice(2);
fs.mkdirSync(out,{recursive:true});
function boot(width,height,reduce=false){
 const read=file=>fs.readFileSync(path.join(dir,file),'utf8');
 const dom=new JSDOM(read('index.html'),{runScripts:'outside-only',pretendToBeVisual:true});
 const win=dom.window,doc=win.document,ctx=dom.getInternalVMContext();
 let raf,now=0,pad=null,listeners=0;
 const canvases=new WeakMap(),native=el=>{
  if(!canvases.has(el))canvases.set(el,createCanvas(el.width,el.height));
  return canvases.get(el);
 };
 const proto=win.HTMLCanvasElement.prototype;
 proto.getContext=function(){
  const g=native(this).getContext('2d'),draw=g.drawImage.bind(g);
  g.drawImage=(src,...args)=>draw(canvases.get(src)||src,...args);
  return g;
 };
 for(const key of ['width','height']){
  const prop=Object.getOwnPropertyDescriptor(proto,key);
  Object.defineProperty(proto,key,{...prop,set(n){prop.set.call(this,n);if(canvases.has(this))native(this)[key]=n;}});
 }
 proto.getBoundingClientRect=()=>({width,height});
 win.HTMLElement.prototype.setPointerCapture=()=>{};
 win.matchMedia=()=>({matches:reduce});
 win.ResizeObserver=class{observe(){}};
 win.requestAnimationFrame=fn=>raf=fn;
 win.navigator.getGamepads=()=>pad?[pad]:[];
 const add=win.EventTarget.prototype.addEventListener;
 win.EventTarget.prototype.addEventListener=function(...args){listeners++;return add.apply(this,args);};
 const run=code=>vm.runInContext(code,ctx);
 for(const script of doc.scripts)run(read(script.getAttribute('src').split('?')[0]));
 const id=k=>doc.getElementById(k),click=k=>id(k).click(),cv=native(id('view'));
 const tick=(n=1)=>{for(let i=0;i<n;i++)raf(now+=1000/60);};
 const key=(key,down=true)=>win.dispatchEvent(new win.KeyboardEvent(down?'keydown':'keyup',{key,cancelable:true}));
 const pointer=(k,type,pointerId)=>doc.querySelector('[data-input="'+k+'"]').dispatchEvent(new win.PointerEvent(type,{pointerId}));
 const snap=name=>fs.writeFileSync(path.join(out,name+'.png'),cv.toBuffer('image/png'));
 tick();
 // These original driving scripts and screenshots exercise the compact
 // course coordinates. The full-map paths are checked in arenas.cjs.
 if(id('sizeButton')?.getAttribute('aria-pressed')==='true')click('sizeButton');
 if(chapter==='fossil'){click('fossilArena');click('fossilRival');}
 else if(chapter==='finale')run('bout=2');
 else click(chapter);
 click('start');tick();
 return {run,id,click,cv,key,pointer,tick,snap,advance:dt=>raf(now+=dt),connect:p=>pad=p,listeners:()=>listeners,doc,close:()=>win.close()};
}
function snapshots(){
 for(const w of [1280,360]){
  const q=boot(w,w===360?530:650);
  q.snap('start-'+w);
  for(const [name,pose] of [
   ['rear','Object.assign(state.cars[0],{x:220,y:155,a:0});Object.assign(state.cars[1],{x:345,y:155,a:0});'],
   ['breach','state.props.find(p=>p.kind==="gate").broken=true;'],
   ['north','Object.assign(state.cars[0],{x:610,y:275,a:0});']
  ]){
   q.run('start();'+pose+'draw(1/60)');q.snap(name+'-'+w);
  }
  q.close();
 }
}
async function bench(){
 const q=boot(1280,650),g=q.cv.getContext('2d'),intervals=[],costs=[];
 let n=0,t=0,prev,deadline=performance.now(),start;
 // Same fixed-step input replay, camera and rematch schedule on each run.
 for(;;){
  const now=performance.now();
  if(n===300)start=now;
  if(start&&now-start>=60000){intervals.push(now-prev);break;}
  if(n>300)intervals.push(now-prev);
  prev=now;
  if(t===0){q.click('start');q.key('w');q.key(' ');q.key('Shift');}
  if(t===57){q.key('Shift',false);q.key('d');}
  if(t===102)q.key('d',false);
  if(t===171)q.key('a');
  if(t===217)q.key('a',false);
  q.tick();
  g.getImageData(640,400,1,1); // force rasterization
  if(n>=300)costs.push(performance.now()-now);
  n++;t=(t+1)%300;
  deadline=Math.max(deadline+1000/60,performance.now());
  await new Promise(resolve=>setTimeout(resolve,Math.max(0,deadline-performance.now())));
 }
 const p95=a=>+a.sort((a,b)=>a-b)[Math.ceil(a.length*.95)-1].toFixed(3);
 const stats={dir,chapter,platform:process.platform,arch:process.arch,node:process.version,ms:Math.round(prev-start+intervals.at(-1)),frames:costs.length,p95:p95(intervals),over50:intervals.filter(x=>x>50).length,costP95:p95(costs)};
 console.log(stats);fs.writeFileSync(path.join(out,'timing.json'),JSON.stringify(stats,null,2)+'\n');q.close();
}
if(task==='bench')bench();else if(task==='snap')snapshots();

// Drive exclusively through keyboard events. Correct for the early sideswipe
// in the lot, then lead the nearest opponent in front of the car. Reconsider
// steering ten times a second, with the same rule in every fight.
function replayDriver(q,opening='pursue'){
 const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
 let previous='',next=0;
 return ()=>{
  const s=q.run('state'),car=s.cars[0],n=Math.round(s.time*60);
  let buttons;
  if(opening==='screen'&&n<180){
   buttons='w b'+(n>=108&&n<113?'d':'');
  }else if(opening==='shop'&&n<80){
   buttons=n<57?'w b':' ';
  }else if(n>=next){
   let target,score=Infinity;
   for(const r of s.cars){
    if(!r.hp||!r.id)continue;
    const x=r.x-car.x,y=r.y-car.y,d=Math.hypot(x,y);
    const cost=d+105*Math.abs(wrap(Math.atan2(y,x)-car.a));
    if(cost<score){score=cost;target=r;}
   }
   const x=target.x-car.x,y=target.y-car.y,d=Math.hypot(x,y),lead=.75*d/680;
   const delta=wrap(Math.atan2(y+lead*target.vy,x+lead*target.vx)-car.a),err=Math.abs(delta);
   const special=car.type===1?d<170:car.type===2?d<140&&err>1.25:car.type===3?err>1.72:err>.6&&d<140;
   buttons=' '+(d>115||err<.44?'w':'')+(err<.065?'':delta>0?'d':'a')+(err<.22&&d>135&&d<425?'b':'')+
    (err>1.12&&d>168?'x':'')+(special?'e':'');
   next=n+6;
  }
  if(buttons!==undefined&&buttons!==previous){
   for(const k of 'wasd bxe'){
    if(!previous||buttons.includes(k)!==previous.includes(k))q.key(k==='b'?'Shift':k,buttons.includes(k));
   }
   previous=buttons;
  }
  q.advance(16.667);
 };
}

async function play(){
 const q=boot(360,530,true),{tick,key,run,id,click,snap}=q;
 assert.equal(run('reduceMotion.matches'),true);
 assert.ok(!id('radio').hidden);
 tick(6);assert.equal(run('state.time'),0);
 key('Escape');tick(2);assert.equal(run('mode'),'paused');assert.ok(id('radio').hidden);
 click('again');assert.ok(!id('radio').hidden);key('Enter');tick(3);
 assert.ok(id('radio').hidden);assert.ok(!id('tell').hidden);
 snap('tell');const now=run('state.time');
 key('p');tick(5);assert.equal(run('state.time'),now);
 key('p');tick(40);assert.ok(run('state.cars[1].alt>6'));assert.ok(id('tell').hidden);
 click('pause');click('back');click('start');click('radio');
 q.pointer('gas','pointerdown',1);q.pointer('fire','pointerdown',2);tick(5);
 assert.ok(run('state.cars[0].x>287&&state.shots.some(b=>b.owner===0)'));
 q.pointer('fire','pointercancel',2);assert.ok(run('!input().fire&&input().gas===1'));
 q.pointer('gas','pointerup',1);assert.equal(run('input().gas'),0);
 key('c');tick();assert.ok(run('tactical'));key('c');tick();
 const pad={mapping:'standard',buttons:Array.from({length:17},()=>({pressed:false,value:0})),axes:[0]};
 q.connect(pad);
 const press=i=>{pad.buttons[i].pressed=true;tick(2);pad.buttons[i].pressed=false;tick();};
 press(9);assert.equal(run('mode'),'paused');click('back');
 press(9);assert.ok(!id('radio').hidden);press(4);assert.ok(id('radio').hidden);
 pad.buttons[7].value=1;press(0);assert.ok(run('state.cars[0].vx>0&&state.cars[0].cool>0'));
 press(9);click('back');q.connect(null);
 run('pick(1)');click('start');const steer=replayDriver(q,'shop');
 for(let i=0;i<80;i++)steer();
 assert.ok(run('state.props.find(p=>p.kind==="gate").broken&&state.cars[0].x>563&&state.cars[1].alt>0'));
 snap('drive');
 for(let i=0;i<1600&&run('mode')==='playing';i++)steer();
 assert.equal(run('mode'),'ended');assert.equal(run('W.outcome(state)'),'win');
 assert.equal(run('state.cars.filter(c=>c.hp>0).length'),1);assert.ok(!id('recap').hidden);
 console.log('drive, shutter, pivot, keyboard, two pointers, simulated pad, reduced motion, pause, skip and win',id('endText').textContent,id('recapTime').textContent);
 const previous=[],counts=[];
 const settle=()=>new Promise(resolve=>setImmediate(resolve));
 for(let n=0;n<=10;n++){
  previous.push(new WeakRef(run('state')));
  click('again');tick();
  assert.ok(run('state.time===0&&state.cars.length===4&&state.props.every(p=>!p.broken)'));
  assert.ok(!id('radio').hidden);
  await settle();global.gc?.();await settle();
  counts.push([q.listeners(),q.doc.querySelectorAll('*').length,run('state.cars.length+state.shots.length+state.mines.length+state.crumbs.length+state.props.length+state.pickups.length+state.events.length+state.zones.length'),previous.filter(r=>r.deref()).length]);
  if(n===10)break;
  key('Enter');
  for(let i=0;i<1900&&run('mode')==='playing';i++)q.advance(60);
  assert.equal(run('W.outcome(state)'),'loss');assert.equal(run('mode'),'ended');
 }
 console.log('reset snapshots [listeners,nodes,game objects,prior boards alive]',counts);
 assert.ok(counts.every(row=>row.slice(0,3).join()===counts[0].slice(0,3).join()));
 if(global.gc)assert.ok(counts.at(-1)[3]<=1);
 q.close();
}
if(task==='play')play();

function drive(){
 const q=boot(360,530,true),{run,id,tick,key,snap,click}=q;
 click('pause');click('back');run('pick(2)');click('start');tick();
 assert.match(id('speaker').textContent,/JUNE STATIC/);
 snap('start');const steer=replayDriver(q,'screen');for(let i=0;i<6;i++)steer();
 assert.equal(run('state.mines[0].owner'),1);snap('hazard');
 for(let i=0;i<128;i++)steer();assert.ok(run('state.props.find(p=>p.feature==="screen-door").broken'));
 assert.ok(run('state.pickups.some(p=>p.kind==="boost"&&p.ready===Infinity)'));snap('backlot');
 for(let i=0;i<1000&&run('mode')==='playing';i++){
  for(let frame=0;frame<3&&run('mode')==='playing';frame++)steer();
 }
 assert.equal(run('mode'),'ended');assert.equal(run('W.outcome(state)'),'win');
 console.log('real drive-in win',id('recapTime').textContent,id('endText').textContent);
 click('again');tick();assert.ok(run('state.props.every(p=>!p.broken)&&state.mines.length===0'));
 click('camera');tick();snap('tactical');q.close();
}
if(task==='drive')drive();

// Play through all three wins without editing the board, timers or health.
function ladder(){
 const q=boot(360,530,true),{run,key,tick,snap,click,id}=q;
 click('pause');click('back');q.doc.querySelector('[data-car="2"]').click();click('circuit');
 for(let i=0;i<3;i++){
  assert.ok(!id('radio').hidden);assert.equal(run('bout'),i);
  assert.equal(run('state.cars[0].type'),2);
  console.log(id('speaker').textContent);
  const steer=replayDriver(q,i===1?'screen':'pursue');
  let signaled=false,damaged=false;
  for(let n=0;n<2400&&run('mode')==='playing';n++){
   steer();
   if(!signaled&&(run('state.cars[1].tow?.id===0||state.cars[1].windup||state.mines.length'))){
    snap('bout-'+i);signaled=true;
   }
   if(!damaged&&run('state.cars[0].hp<state.cars[0].maxHp*.7')){
    snap('damage-'+i);damaged=true;
   }
  }
  for(const k of ['Shift','w',' '])key(k,false);
  assert.equal(run('mode'),'ended');assert.equal(run('W.outcome(state)'),'win');
  assert.equal(run('state.cars.filter(c=>c.hp>0).length'),1);
  assert.ok(signaled);console.log(id('recapTime').textContent,id('endText').textContent);
  click('again');
 }
 assert.equal(run('mode'),'garage');q.close();
}
if(task==='ladder')ladder();
