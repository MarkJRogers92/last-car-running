const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),W=require('../dist/world.js');
const html=fs.readFileSync(require.resolve('../dist/index.html'),'utf8');
const src=fs.readFileSync(require.resolve('../dist/game.js'),'utf8');
function setup(){
 const ids={},listeners={};function element(){return {children:[],dataset:{},hidden:false,style:{setProperty(){}},setAttribute(){},append(...a){this.children.push(...a)},after(){},focus(){},querySelectorAll(){return []},getBoundingClientRect(){return {width:800,height:500}},getContext(){return new Proxy({},{get:(_o,k)=>k==='createRadialGradient'?()=>({addColorStop(){}}):()=>{}})}}}
 const touchButtons=Object.fromEntries(['left','right','fire','reverse'].map(name=>{
  const handlers={};return [name,{dataset:{input:name},classList:{add(){},remove(){}},setPointerCapture(){},addEventListener:(k,f)=>handlers[k]=f,send:(k,id)=>handlers[k]?.({pointerId:id,preventDefault(){}})}];
 }));ids.touch=element();ids.touch.querySelectorAll=()=>Object.values(touchButtons);
 const clock={};const context=vm.createContext({window:{Wreck:W,addEventListener:(k,f)=>(listeners[k]??=[]).push(f)},document:{getElementById:k=>ids[k]??=element(),createElement:element},ResizeObserver:class{observe(){}},navigator:{getGamepads:()=>[]},performance:{now:()=>0},requestAnimationFrame:f=>clock.frame=f});
 vm.runInContext(src,context);
 const run=s=>vm.runInContext(s,context);const key=(k,type='keydown')=>(listeners[type]||[]).forEach(f=>f({key:k,repeat:false,preventDefault(){}}));return {run,ids,key,touchButtons};
}
test('garage explicitly shows how to fire and where shots go; help lists every input family',()=>{
 assert.match(html,/<kbd[^>]*>Space<\/kbd>[\s\S]*straight ahead/i);
 for(const word of ['Keyboard','Controller','Touch','Brake','Drift','Special','Camera'])assert.match(html,new RegExp(word,'i'));
 assert.match(html,/<button id="controls"[^>]*>Controls<\/button>/);
});
test('space fires; opening controls freezes play and releases held fire until pressed again',()=>{
 const {run,ids,key}=setup();ids.start.onclick();key(' ');
 assert.equal(run('input().fire'),true);run('W.step(state,input(),1/60)');assert.equal(run('state.shots.some(s=>s.owner===0 || s.car===0) || state.cars[0].cool>0'),true);
 ids.controls.onclick();assert.equal(run('mode'),'help');assert.equal(ids.help.hidden,false);assert.equal(run('input().fire'),false);
 key('Escape');assert.equal(ids.help.hidden,true);assert.equal(run('mode'),'playing');assert.equal(run('input().fire'),false);
});
test('closing help from pause or garage preserves the original mode',()=>{
 const {run,ids}=setup();ids.controls.onclick();ids.helpClose.onclick();assert.equal(run('mode'),'garage');
 ids.start.onclick();ids.pause.onclick();ids.controls.onclick();ids.helpClose.onclick();assert.equal(run('mode'),'paused');assert.equal(ids.result.hidden,false);
});
test('cruise supplies only throttle; two touch contacts can steer and shoot; braking cancels cruise',()=>{
 const {run,ids,touchButtons:t}=setup();ids.start.onclick();
 assert.equal(run('input().gas'),0);ids.cruise.onclick();assert.equal(run('input().gas'),1);
 t.left.send('pointerdown',1);t.fire.send('pointerdown',2);assert.equal(run('input().steer'),-1);assert.equal(run('input().fire'),true);
 assert.equal(run('input().gas'),1);t.reverse.send('pointerdown',3);assert.equal(run('input().gas'),-1);t.reverse.send('pointerup',3);assert.equal(run('input().gas'),0);assert.equal(run('input().fire'),true);t.fire.send('pointercancel',2);assert.equal(run('input().fire'),false);
});
test('cruise resets on help, pause and new rounds, and the manual names its exit',()=>{
 const {run,ids}=setup();ids.cruise.onclick();assert.equal(run('cruise'),false);
 ids.start.onclick();ids.cruise.onclick();ids.controls.onclick();assert.equal(ids.helpClose.textContent,'Resume match');
 ids.helpClose.onclick();assert.equal(run('input().gas'),0);
 ids.cruise.onclick();ids.pause.onclick();ids.again.onclick();assert.equal(run('input().gas'),0);
 ids.cruise.onclick();ids.start.onclick();assert.equal(run('input().gas'),0);
});

test('controller-only garage choices wrap once per press; Menu starts with the selected car',()=>{
 const {run,ids}=setup();run("var fakePad={buttons:Array.from({length:16},()=>({pressed:false,value:0})),axes:[0]};navigator.getGamepads=()=>[fakePad];input()");
 assert.equal(ids.padHint.hidden,false);
 run("fakePad.buttons[14].pressed=true;input();input()");assert.equal(run('choice'),W.GARAGE.length-1);
 run("fakePad.buttons[14].pressed=false;input();fakePad.buttons[15].pressed=true;input();input()");assert.equal(run('choice'),0);
 run("fakePad.buttons[15].pressed=false;input();fakePad.buttons[15].pressed=true;input();fakePad.buttons[9].pressed=true;input()");
 assert.equal(run('mode'),'playing');assert.equal(run('state.cars[0].type'),1);
 run("navigator.getGamepads=()=>[];input()");assert.equal(ids.padHint.hidden,true);
});
