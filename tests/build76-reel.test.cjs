'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const dist=process.env.LCR_DIST||path.resolve(__dirname,'../dist');
const source=f=>fs.readFileSync(path.join(dist,f),'utf8');
function page(){
 const els=new Map(),listeners={},shots=[];let next=null,now=0;
 const g=new Proxy({},{get:(o,k)=>k in o?o[k]:/Gradient$/.test(String(k))?()=>({addColorStop(){}}):k==='measureText'?t=>({width:t.length*7}):()=>{},set:(o,k,v)=>(o[k]=v,true)});
 const el=()=>({hidden:false,disabled:false,textContent:'',value:0,dataset:{},children:[],attrs:{},style:{setProperty(){}},classList:{add(){},remove(){},contains:()=>false},setAttribute(k,v){this.attrs[k]=String(v);},getAttribute(k){return this.attrs[k]??null;},append(...q){this.children.push(...q);},after(){},focus(){},click(){this.onclick?.();},querySelectorAll:()=>[],addEventListener(){},getBoundingClientRect:()=>({left:0,top:0,width:900,height:600,right:900,bottom:600}),getContext:()=>g});
 const id=k=>{if(!els.has(k))els.set(k,el());return els.get(k);};id('menu').firstElementChild=el();
 const win={document:{getElementById:id,createElement:el,addEventListener(){}},navigator:{getGamepads:()=>[]},console,requestAnimationFrame:f=>(next=f,1),addEventListener:(k,f)=>(listeners[k]??=[]).push(f),dispatchEvent(){},devicePixelRatio:1,ResizeObserver:class{observe(){}},localStorage:{getItem:()=>null,setItem(){}},matchMedia:()=>({matches:false}),LCRArenas:require(path.join(dist,'arenas.js')),Wreck:require(path.join(dist,'world.js'))};
 win.LCR3D={draw(_g,s,o){shots.push({mode:o.mode,time:s.time,lens:o.lens,cars:s.cars.map(c=>({hp:c.hp,x:c.x,y:c.y}))});return {heading:0};}};
 win.window=win;win.globalThis=win;const ctx=vm.createContext(win);id('sizeButton').setAttribute('aria-pressed','true');
 vm.runInContext(source('atlas.js'),ctx);vm.runInContext(source('game.js'),ctx);
 const run=s=>vm.runInContext(s,ctx),go=(n=1)=>{for(let i=0;i<n;i++){const f=next;next=null;assert.ok(f);f(now+=1000/60);}};
 return {id,run,go,shots};
}
function start(p){p.go(2);p.id('start').onclick();p.go(72);}
function finish(p){p.run("for(const c of state.cars)if(c.id>1)c.hp=0;state.props.length=0;state.hazards=[];Object.assign(state.cars[0],{x:-1500,y:465,a:0,vx:360,vy:0,hp:80});Object.assign(state.cars[1],{x:-1430,y:465,vx:0,vy:0,hp:3,cool:99,alt:99})");let n=0;while(p.run('mode')==='playing'&&n++<400)p.go();}

test('player KO moments are sampled off tape and survive tape recycling',()=>{
 const p=page();start(p);const original=p.run('tape.length');
 p.run("markImpact({target:1,by:0,kind:'ram',ko:true,credited:true,amount:40,dx:-1,dy:0})");assert.ok(p.run('capturing'), 'capture should start '+p.run('JSON.stringify({full:state.full,tape:tape.length,time:state.time,mode,moments:moments.length})'));p.go(55);
 assert.equal(p.run('moments.length'),1);const saved=p.run('moments[0].frames.length');assert.ok(saved>=5&&saved<=12);
 p.go(220);assert.ok(p.run('tape.length')<=100);assert.ok(p.run('moments[0].frames.length')===saved);assert.ok(p.run('tape.length')<original+100);
});

test('watch replay plays an archived player KO and the final hit without changing the settled match',()=>{
 const p=page();start(p);
 // Represent a previously archived 1.8 second knockout clip sampled from real tape frames.
 p.run("moments=[{target:1,by:0,kind:'ram',hit:tape.at(-12).time,rank:3,frames:tape.slice(-40,-5).filter((f,i)=>i%6===0).map(savedFrame)}]");
 finish(p);while(p.run('mode')==='replay')p.go();assert.equal(p.run('mode'),'ended');
 const before=p.run('JSON.stringify(state)'),career=p.run('JSON.stringify(career)');p.id('watchReplay').click();assert.equal(p.run('mode'),'replay');
 assert.match(p.id('replayWho').textContent,/YOU ✕ .+RAM.+1 \/ 2/);assert.match(p.id('replayProgress').textContent,/1 \/ 2/);
 let guard=0;while(p.run('replay.segment')===0&&guard++<300)p.go();assert.equal(p.run('replay.segment'),1);assert.match(p.id('replayProgress').textContent,/2 \/ 2/);
 while(p.run('mode')==='replay'&&guard++<600)p.go();assert.equal(p.run('mode'),'ended');assert.equal(p.run('JSON.stringify(state)'),before);assert.equal(p.run('JSON.stringify(career)'),career);
 assert.ok(p.shots.filter(q=>q.mode==='replay').length>100);assert.equal(p.id('result').hidden,false);
});

test('highlight archive stays capped at two clips and the result button returns cleanly',()=>{
 const p=page();start(p);
 // Record eight separate incidents through the production sampler. Change
 // speeds to make sure the archive retains the best two, even after recycling.
 p.run(`{
  const sample=dt=>{state.time+=dt;film();film();};
  for(const speed of [50,80,350,220,100,310,70,55]){
   sample(10);
   for(let i=0;i<3;i++)sample(.34);
   state.time+=.02;preserveMoment(0,1,'ram',state.time,{vx:speed,vy:0});sample(0);
   for(let i=0;i<4;i++)sample(.16);
  }
 }`);
 assert.equal(p.run('moments.length'),2);assert.ok(p.run('moments.every(m=>m.frames.length===8&&m.frames.every((f,i)=>!i||f.time>m.frames[i-1].time))'));
 assert.equal(p.run('moments[0].rank'),1+350/180);
 assert.equal(p.run('moments[1].rank'),1+310/180);
 p.go(90);
 finish(p);while(p.run('mode')==='replay')p.go();p.id('watchReplay').click();p.go(40);p.id('replaySkip').click();
 assert.equal(p.run('mode'),'ended');assert.equal(p.id('replay').hidden,true);assert.equal(p.id('result').hidden,false);
});

test('the roadside camera avoids a foreground barrel until its recorded destruction',()=>{
 const p=page();start(p);
 p.run(`state.props=[];
  const shotFrame=[{time:4,cars:[{x:450,y:450,a:0},{x:500,y:450,a:0}]}];
  const openLens=placeLens(1,0,4,shotFrame);
  const drum={kind:'crate',x:500+92*Math.cos(openLens.angle)-14,y:450+92*Math.sin(openLens.angle)-14,w:28,h:28};
  state.props.push(drum);`);
 const angle=()=>p.run('placeLens(1,0,4,shotFrame).angle');
 const original=p.run('openLens.angle');
 assert.notEqual(angle(),original);
 p.run('drum.broken=true;drum.brokenAt=4.33');assert.notEqual(angle(),original);
 p.run('drum.brokenAt=3.87');assert.equal(angle(),original);
});
