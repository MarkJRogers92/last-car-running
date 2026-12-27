'use strict';
// Build 63: Clear the Bench. Its list of modes went back on the first screen in Build 64 (tests/build64.test.cjs).
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {setup,source,carSource,W}=require('./game-harness.cjs');

test('compact maps leave out Sprint and Explore, and say why',()=>{
 const q=setup();q.go();q.id('sizeButton').onclick();
 assert.equal(q.id('modesNote').hidden,false);assert.match(q.id('rulesStrip').textContent,/Compact map$/);
 q.id('moreModes').click();assert.equal(q.id('extraModes').hidden,false);
 assert.deepEqual([...q.run('modeButtons().filter(b=>b!==$("moreModes")).map(b=>b===$("sprint")||b===$("explore"))')],Array(7).fill(false));
 q.id('sizeButton').onclick();assert.equal(q.id('modesNote').hidden,true);assert.match(q.id('rulesStrip').textContent,/^Normal rivals\. Full map$/);
 q.id('skillButton').onclick();assert.match(q.id('rulesStrip').textContent,/^Hard rivals/);
});

test('all six compact arenas draw without an error',()=>{
 const gpu={body(){},add(){},finish(){},panel(){},scenery(){return false;},car(){return null;},films:()=>false,halo(){},face(){},puff(){},wheel(){}};
 const g=new Proxy({},{get:(_o,k)=>k==='measureText'?t=>({width:t.length*7}):/Gradient$/.test(String(k))?()=>({addColorStop(){}}):()=>{},set:()=>true});
 const root={LCRArenas:require('../dist/arenas.js'),LCRHills:require('../dist/hills.js'),Wreck:W,LCRRoad:{begin:()=>gpu,prepare(){}}};root.window=root;const box=vm.createContext(root);
 vm.runInContext(carSource(),box);
 for(const f of ['landmarks','landmark-meshes','streets','scene3d'])vm.runInContext(source(f+'.js'),box);
 for(const {id} of W.ARENAS){
  const s=W.create(0,id,'classic','compact');
  assert.doesNotThrow(()=>root.LCR3D.draw(g,s,{w:1280,h:720,dt:.016,mode:'playing',flashes:[],shake:0}),id);
 }
});
