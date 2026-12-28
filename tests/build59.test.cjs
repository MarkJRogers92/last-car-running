'use strict';
// Build 59: Bare Ground — the second file of models, groups on open ground, ground cover, and what looks in over the fence.
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {source,W}=require('./game-harness.cjs');
globalThis.LCRArenas??=require('../dist/arenas.js');globalThis.LCRHills??=require('../dist/hills.js');
const P=require('../dist/props.js'),A=globalThis.LCRArenas;
const maps=['mall','fossil','drivein','ironworks','suburbs','pier'],world=id=>W.create(0,id,'explore','full');
const load=f=>{const w={};vm.runInNewContext(source(f),{window:w});return w;};
const old=load('prop-models.js').LCRPropModels,yard=load('yard-models.js').LCRYardModels;
const inside=(o,p,d=0)=>o.x>p.x-d&&o.x<p.x+p.w+d&&o.y>p.y-d&&o.y<p.y+p.h+d;

test('the two files of models never claim the same name, and each has its own sheet of colours',()=>{
 for(const name of Object.keys(yard.models))assert.ok(!old.models[name],name);
 assert.match(yard.kit,/^data:image\/webp;base64,/);assert.notEqual(yard.kit,old.kit);
 assert.ok(Object.keys(yard.models).length>=43);
});

test('every new model is used, and most of them on more than one map',()=>{
 const where={};
 for(const id of maps){const s=world(id);for(const o of [...P.fixed(s),...P.layout(s),...P.cover(s)])(where[o.m]??=new Set()).add(id);}
 const names=Object.keys(yard.models),shared=names.filter(n=>where[n]?.size>1);
 assert.deepEqual(names.filter(n=>!where[n]),[]);
 assert.ok(shared.length>names.length*.6,shared.length+' of '+names.length);
});

test('ground cover is low, off the road, clear of walls and pickups, and never seen by the match',()=>{
 for(const id of maps){
  const s=world(id),before=JSON.stringify(s),list=P.cover(s);
  assert.equal(JSON.stringify(s),before);assert.equal(P.cover(s),list,'grown once per map');
  assert.ok(list.length>150&&list.length<2200,id+' '+list.length);
  for(const o of list){
   const m=yard.models[o.m];
   assert.ok(m,id+' '+o.m);assert.ok(m.hi[2]*o.k<16,o.m+' would look like something to steer round');
   assert.ok([o.x,o.y,o.z,o.a,o.k,...o.dye].every(Number.isFinite));
   assert.ok(P.roadGap(s,o.x,o.y)>0,id+' '+o.m+' grows on the road');
   assert.ok(!s.props.some(p=>p.style!=='foot'&&inside(o,p)),id+' '+o.m+' grows in a wall');
   for(const q of s.pickups)assert.ok(Math.hypot(q.x-o.x,q.y-o.y)>46);
   const floor=s.hills?.length?A.terrainAt(s,o.x,o.y).z:0;
   assert.ok(o.z>=floor&&o.z<floor+1,id+' '+o.m+' floats');
  }
 }
});

test('groups stand on open ground, apart from each other, on every map',()=>{
 for(const id of maps){
  const s=world(id),list=P.spots(s);
  assert.ok(list.length>=6,id+' '+list.length);
  list.forEach((q,i)=>{
   assert.ok(P.roadGap(s,q.x,q.y)>60,id+' '+q.kind);
   for(const r of list.slice(i+1))assert.ok(Math.hypot(q.x-r.x,q.y-r.y)>400,id+' '+q.kind+' and '+r.kind);
  });
 }
});

test('little open ground is left with nothing on it',()=>{
 for(const id of maps){
  const s=world(id),b=s.bounds,things=[...P.layout(s),...P.cover(s)];let open=0,bare=0;
  for(let x=b.left+100;x<b.right-90;x+=100)for(let y=b.top+100;y<b.bottom-90;y+=100){
   if(P.roadGap(s,x,y)<20||id==='pier'&&y>1445||s.props.some(p=>p.style!=='foot'&&inside({x,y},p)))continue;
   open++;if(!things.some(o=>Math.abs(o.x-x)<230&&Math.abs(o.y-y)<230&&Math.hypot(o.x-x,o.y-y)<230))bare++;
  }
  assert.ok(bare/open<.02,`${id}: ${bare} of ${open}`);
 }
});

test('the timber decks are dressed along the rail and stay clear to drive',()=>{
 const s=world('pier'),deck=P.layout(s).filter(o=>o.y>1445);
 assert.ok(deck.length>60,String(deck.length));
 for(const o of deck){
  const h=s.hills.find(q=>q.style==='pier'&&q.z&&inside(o,q));
  assert.ok(h,o.m+' is off the deck at '+o.x+' '+o.y);assert.equal(o.z,h.z);
  assert.ok(P.roadGap(s,o.x,o.y)>0);
 }
});

test('masts and posters stay outside the fence, boats and buoys on the water',()=>{
 for(const id of maps){
  const s=world(id),b=s.bounds;
  for(const o of P.fixed(s)){
   if(o.m==='mast'||o.m==='hoarding')assert.ok(o.x<b.left-30||o.x>b.right+30||o.y<b.top-30||o.y>b.bottom+30,id+' '+o.m);
   if(o.m==='rowboat'||o.m==='buoy')assert.ok(s.props.some(p=>['water','lake'].includes(p.style)&&inside(o,p)),id+' '+o.m);
  }
 }
});

test('a level waits for the second file, and does without it when it is lost',()=>{
 const road=source('roadgl.js'),html=source('index.html');
 assert.match(html,/<script async onerror="window\.LCRYardModels=0"[^>]*src="yard-models\.js/);
 assert.match(road,/root\.LCRPropModels===undefined\|\|root\.LCRYardModels===undefined/);
 // A name that is missing now may still arrive, so it must not be written off early.
 assert.match(road,/if\(root\.LCRYardModels!==undefined\)models\.set\(name,null\)/);
});
