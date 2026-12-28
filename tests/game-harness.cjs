'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const dist=process.env.LCR_DIST||path.resolve(__dirname,'../dist');
const W=require(path.join(dist,'world.js')),A=require(path.join(dist,'arenas.js'));
const source=f=>fs.readFileSync(path.join(dist,f),'utf8');
// The car models, each from its own file. CARS can name another folder.
const carSource=()=>Array.from({length:W.GARAGE.length},(_,i)=>fs.readFileSync(path.join(process.env.CARS||dist,'car-'+i+'.js'),'utf8')).join('\n');

// `focus` lets the page know which button is lit, the way a browser does.
function setup({saved={},focus=false,pad=null,reduce=false,coarse=false,render=false,audio=null,sprint=true,night=true,fullscreen=false,pointer=false}={}){
 const els=new Map(),storage=new Map(Object.entries(saved)),listeners={},pageListeners={};let next=null,now=0;
 const draws=[],rumbles=[];
 const g=new Proxy({},{get:(o,k)=>k in o?o[k]:/Gradient$/.test(String(k))?()=>({addColorStop(){}}):k==='measureText'?t=>({width:t.length*7}):()=>{},set:(o,k,v)=>(o[k]=v,true)});
 const el=()=>({hidden:false,disabled:false,textContent:'',value:0,scrollTop:0,dataset:{},children:[],attrs:{},style:{setProperty(){}},
  classList:{add(){},remove(){},contains:()=>false},setAttribute(k,v){this.attrs[k]=String(v);},getAttribute(k){return this.attrs[k]??null;},
  append(...q){this.children.push(...q);},after(){},focus(){this.focused=true;if(focus)win.document.activeElement=this;},blur(){if(focus&&win.document.activeElement===this)win.document.activeElement=null;},click(){if(!this.disabled)this.onclick?.();},querySelectorAll:()=>[],addEventListener(){},
  getBoundingClientRect:()=>({left:0,top:0,width:900,height:600,right:900,bottom:600}),getContext:()=>g});
 const id=k=>{if(!els.has(k))els.set(k,el());return els.get(k);};
 id('menu').firstElementChild=el();
 id('sizeButton').setAttribute('aria-pressed','true');
 const win={document:{getElementById:id,createElement:el,addEventListener:(k,f)=>(pageListeners[k]??=[]).push(f)},navigator:{getGamepads:()=>pad?[pad]:[]},console,
  requestAnimationFrame:f=>{next=f;return 1;},addEventListener:(k,f)=>(listeners[k]??=[]).push(f),dispatchEvent(){},devicePixelRatio:1,
  ResizeObserver:class{observe(){}},localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v))},
  matchMedia:q=>({matches:(reduce&&/reduced-motion/.test(q))||(coarse&&/pointer:\s*coarse/.test(q))}),LCRArenas:A,Wreck:W};
 // `fullscreen` gives the page a screen to fill, the way a computer does.
 if(fullscreen)Object.assign(win.document,{fullscreenEnabled:true,fullscreenElement:null,documentElement:{requestFullscreen(){win.document.fullscreenElement=this;send('fullscreenchange',{},pageListeners);return Promise.resolve();}},
  exitFullscreen(){this.fullscreenElement=null;send('fullscreenchange',{},pageListeners);return Promise.resolve();}});
 // `pointer` lets the canvas capture the mouse. 'refuse' is a browser that says no.
 if(pointer){
  id('view').requestPointerLock=function(){if(pointer==='refuse')return Promise.reject(new Error('no'));if(win.document.pointerLockElement!==this){win.document.pointerLockElement=this;send('pointerlockchange',{},pageListeners);}return Promise.resolve();};
  win.document.pointerLockElement=null;
  win.document.exitPointerLock=()=>{if(!win.document.pointerLockElement)return;win.document.pointerLockElement=null;send('pointerlockchange',{},pageListeners);};
 }
 if(render)win.LCR3D={draw(_g,s,o){draws.push({calm:o.calm,reduce:o.reduce,shake:o.shake,mode:o.mode,time:s.time,rear:o.rear,hood:o.hood,lookX:o.lookX,lookY:o.lookY,guest:o.guest});return {heading:0};}};
 if(audio)win.LCRAudio={create:()=>audio};
 win.window=win;win.globalThis=win;
 const ctx=vm.createContext(win);
 vm.runInContext(source('sky.js'),ctx);
 vm.runInContext(source('atlas.js'),ctx);
 if(sprint)vm.runInContext(source('sprint.js'),ctx);
 for(const name of ['motion','airwaves','panel-damage','traffic',...(sprint?['race','routes']:[])])vm.runInContext(source(name+'.js'),ctx);
 vm.runInContext(source('signal.js'),ctx);
 if(night){
  win.LCRCollapse=require(path.join(dist,'collapse.js'));
  vm.runInContext(source('night.js'),ctx);
  vm.runInContext(source('highlight.js'),ctx);
 }
 vm.runInContext(source('drivers.js'),ctx);
 vm.runInContext(source('tapes.js'),ctx);
 vm.runInContext(source('game.js'),ctx);
 const run=s=>vm.runInContext(s,ctx);
 // Any event the page listens for. Says whether the page kept it for itself.
 function send(type,more={},from=listeners){let stop=false,kept=false;const e={...more,preventDefault(){kept=true;},stopImmediatePropagation(){stop=true;}};for(const f of from[type]||[]){if(stop)break;f(e);}return kept;}
 const key=(k,type='keydown',more={})=>send(type,{key:k,repeat:false,...more});
 const go=(n=1)=>{for(let i=0;i<n;i++){const f=next;next=null;assert.ok(f,'the game loop stopped');f(now+=1000/60);}};
 if(pad)pad.vibrationActuator={playEffect:(_t,opts)=>rumbles.push(opts)};
 return {id,run,storage,key,send,go,draws,rumbles};
}

module.exports={setup,source,carSource,W,A};
