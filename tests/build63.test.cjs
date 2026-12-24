'use strict';
// Build 63: Clear the Bench — the garage shows the car, the arena and Start; the rest is one list.
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {setup,source,carSource,W}=require('./game-harness.cjs');
const list=['onslaught','bossRush','sprint','explore','circuit','campaign','dailyRun'];
const freshPad=()=>({axes:[0,0,0,0],buttons:Array.from({length:16},()=>({pressed:false,value:0}))});
const view=q=>q.id('menu').attrs['data-view']||'';
const lit=q=>list.filter(k=>{const on=q.id(k).focused;q.id(k).focused=false;return on;});

test('one way to start stays on the first screen and every other mode is in the list, once',()=>{
 const html=source('index.html'),front=html.slice(html.indexOf('<div class="events">'),html.indexOf('<section id="modes"')),more=html.slice(html.indexOf('<section id="modes"'),html.indexOf('<section id="looks"'));
 for(const id of ['start','modesOpen','rulesStrip','mallArena','pierArena','fossilRival'])assert.ok(front.includes('id="'+id+'"'),id);
 for(const id of list){
  assert.equal(html.split('id="'+id+'"').length,2,id+' appears once');assert.ok(more.includes('id="'+id+'"'),id+' is listed');
  assert.match(more,new RegExp('id="'+id+'"[^]*?<small[^>]*>[^<]{10,}</small>'),id+' says what it is');
 }
});

test('the list opens over the garage, and Back or Escape closes it',()=>{
 const q=setup();q.go();
 for(const close of [()=>q.id('modesClose').onclick(),()=>q.key('Escape')]){
  q.id('modesOpen').onclick();assert.equal(view(q),'modes');assert.equal(q.id('modes').hidden,false);assert.equal(q.run('mode'),'garage');
  close();assert.equal(view(q),'');assert.equal(q.id('modes').hidden,true);
 }
 q.id('looksOpen').onclick();q.id('modesOpen').onclick();assert.equal(view(q),'looks','one panel at a time');
 q.key('Escape');assert.equal(view(q),'','Escape leaves Customize too');
});

test('every mode starts from the list, closes it, and comes back to its button',()=>{
 const started={onslaught:'state.onslaught&&!state.rush&&!state.daily',bossRush:'!!state.rush',sprint:'!!state.sprint',explore:'state.explore&&!state.sprint',circuit:'runList===circuit',campaign:'runList===campaign',dailyRun:'!!state.daily'};
 for(const id of list){
  const q=setup();q.go();q.id('modesOpen').onclick();q.id('modesOpen').focused=false;
  q.id(id).onclick();assert.equal(q.run('mode'),'playing',id);assert.equal(q.run(started[id]),true,id);assert.equal(view(q),'',id);
  q.run('returnToGarage()');assert.equal(q.run('mode'),'garage');assert.equal(q.id('modesOpen').focused,true,id);
 }
 const q=setup();q.go();q.id('start').onclick();q.id('start').focused=false;q.run('returnToGarage()');assert.equal(q.id('start').focused,true);
});

test('a controller opens the list with the right stick, picks with the D-pad and plays with A',()=>{
 const pad=freshPad(),q=setup({pad});q.go();
 const press=i=>{pad.buttons[i].pressed=true;q.go(2);pad.buttons[i].pressed=false;q.go();};
 const flick=()=>{pad.axes[3]=1;q.go(2);pad.axes[3]=0;q.go();};
 flick();assert.equal(view(q),'modes');assert.deepEqual(lit(q),['onslaught']);
 press(12);assert.deepEqual(lit(q),['dailyRun'],'wraps to the end');
 press(13);press(13);assert.deepEqual(lit(q),['onslaught','bossRush']);
 press(1);assert.equal(view(q),'');assert.equal(q.run('prefs.skill'),'normal','B only closed the list');
 flick();press(12);
 pad.buttons[0].pressed=true;q.go(4);
 assert.equal(q.run('!!state.daily&&mode==="playing"'),true);assert.equal(q.run('input().fire'),false,'the press that chose it does not fire');
});

test('a list opened by mouse waits for a choice before A plays anything',()=>{
 const pad=freshPad(),q=setup({pad});q.go();q.id('modesOpen').onclick();
 pad.buttons[0].pressed=true;q.go(2);assert.equal(q.run('mode'),'garage');assert.equal(view(q),'modes');
});

test('compact maps leave out Sprint and Explore, and say why',()=>{
 const pad=freshPad(),q=setup({pad});q.go();q.id('sizeButton').onclick();
 assert.equal(q.id('modesNote').hidden,false);assert.match(q.id('rulesStrip').textContent,/Compact map$/);
 assert.deepEqual([...q.run('modeButtons().map(b=>b===$("sprint")||b===$("explore"))')],Array(5).fill(false));
 q.id('sizeButton').onclick();assert.equal(q.id('modesNote').hidden,true);assert.match(q.id('rulesStrip').textContent,/^Normal rivals · Full map$/);
 q.id('skillButton').onclick();assert.match(q.id('rulesStrip').textContent,/^Hard rivals/);
});

test('all six compact arenas draw without an error',()=>{
 const gpu={body(){},add(){},finish(){},panel(){},scenery(){return false;},car(){return null;},films:()=>false,halo(){},face(){},puff(){},wheel(){}};
 const g=new Proxy({},{get:(_o,k)=>k==='measureText'?t=>({width:t.length*7}):/Gradient$/.test(String(k))?()=>({addColorStop(){}}):()=>{},set:()=>true});
 const root={LCRArenas:require('../dist/arenas.js'),Wreck:W,LCRRoad:{begin:()=>gpu,prepare(){}}};root.window=root;const box=vm.createContext(root);
 vm.runInContext(carSource(),box);
 for(const f of ['landmarks','landmark-meshes','streets','scene3d'])vm.runInContext(source(f+'.js'),box);
 for(const {id} of W.ARENAS){
  const s=W.create(0,id,'classic','compact');
  assert.doesNotThrow(()=>root.LCR3D.draw(g,s,{w:1280,h:720,dt:.016,mode:'playing',flashes:[],shake:0}),id);
 }
});
