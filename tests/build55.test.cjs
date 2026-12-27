'use strict';
// Build 55: whole models at every distance, and a picture that holds steady.
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {source}=require('./game-harness.cjs');
// The models come in two files. Both must keep the same promises.
const pack=(()=>{const w={};for(const f of ['prop-models.js','yard-models.js'])vm.runInNewContext(source(f),{window:w});return {kit:w.LCRPropModels.kit,models:{...w.LCRPropModels.models,...w.LCRYardModels.models}};})();
// Bushes and trees are loose sprays of leaves on purpose: tests/build92.test.cjs has their rules.
const placed=Object.entries(pack.models).filter(([,m])=>m.lod.length===3&&!m.leafy);

// Corners of one level as [x,y,z], and its triangles.
function shape([verts,index]){
 const v=Buffer.from(verts,'base64'),i=Buffer.from(index,'base64'),at=[],tri=[];
 for(let k=0;k<v.length;k+=12)at.push([v.readInt16LE(k),v.readInt16LE(k+2),v.readInt16LE(k+4)]);
 for(let k=0;k<i.length;k+=6)tri.push([i.readUInt16LE(k),i.readUInt16LE(k+2),i.readUInt16LE(k+4)]);
 return {at,tri};
}
// The share of edges that belong to one triangle only: rips and loose scraps.
function torn({at,tri}){
 const edges=new Map();
 for(const t of tri)for(let k=0;k<3;k++){
  const a=at[t[k]].join(),b=at[t[(k+1)%3]].join();if(a===b)continue;
  const key=a<b?a+'|'+b:b+'|'+a;edges.set(key,(edges.get(key)||0)+1);
 }
 return [...edges.values()].filter(n=>n===1).length/edges.size;
}

test('distant models are whole: no rips, and the same size as the near one',()=>{
 assert.equal(placed.length,19);
 for(const [name,m] of placed){
  assert.match(m.far,/^data:image\/webp;base64,/,name);
  const box=l=>[0,1,2].map(k=>{const q=l.at.map(p=>p[k]);return [q.reduce((a,b)=>Math.min(a,b)),q.reduce((a,b)=>Math.max(a,b))];});
  const near=box(shape(m.lod[0]));
  for(const level of [1,2]){
   const l=shape(m.lod[level]),b=box(l);
   assert.ok(torn(l)<.02,name+' level '+level+' is torn: '+torn(l).toFixed(3));
   for(let k=0;k<3;k++)for(let e=0;e<2;e++)assert.ok(Math.abs(b[k][e]-near[k][e])<.03*(near[k][1]-near[k][0]),name+' level '+level+' changes size');
  }
 }
});

test('a machine just over budget settles on one size instead of hunting for a better one',()=>{
 const canvas={addEventListener(){},getContext(){return null;}};
 const root={WebGL2RenderingContext:function(){},document:{getElementById:()=>canvas,createElement:()=>canvas},dispatchEvent(){}};root.window=root;
 vm.runInNewContext(source('sky.js')+source('roadgl.js'),root);
 // Full size takes 21 ms, the next one fits.
 const pace=root.LCRRoad.pacer(4);let level=0,changes=0;
 for(let t=0;t<180;){const dt=level?1/60:.021,was=level;t+=dt;level=pace(dt);if(level!==was)changes++;}
 assert.ok(changes<=8,changes+' changes of size in three minutes');assert.equal(level,1);
 // A passing slowdown, such as a backup, must not leave the picture soft.
 const later=root.LCRRoad.pacer(4),cost=[1/40,1/45,1/47,1/60];let size=0,back=0;
 for(let t=0;t<400;){const dt=t>5&&t<155?cost[size]:1/60;t+=dt;size=later(dt);if(size)back=t;}
 assert.equal(size,0);assert.ok(back<155+120,'soft until '+back.toFixed(0));
});

test('a new drawing size takes effect whole, so reflections never blink',()=>{
 const js=source('roadgl.js'),begin=js.slice(js.indexOf(' function begin('));
 const pace=begin.indexOf('pace(dt);'),size=begin.indexOf('if(!smallW||');
 assert.ok(pace>0&&pace<size,'the size is chosen before the buffers are checked');
});

test('the posts of a road barrier stand behind its beam, not in the same plane',()=>{
 const js=source('streets.js'),part=js.slice(js.indexOf("visual==='barrier'"));
 const [,post,deep]=part.match(/slab\(-half\+5,(-?\d+),5,5,(\d+),35/).map(Number),[,beam,wide]=part.match(/slab\(-half,(-?\d+),23,w,(\d+),14/).map(Number);
 assert.ok(post>beam&&post+deep<beam+wide);
});
