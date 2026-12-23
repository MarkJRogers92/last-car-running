'use strict';
// Build 56: a level opens only once its finished models have arrived.
const test=require('node:test'),assert=require('node:assert/strict');
const {setup,source}=require('./game-harness.cjs');
function slow(){
 const said=[],audio=new Proxy({enabled:true,voice:n=>(said.push(n),true)},{get:(o,k)=>k in o?o[k]:()=>undefined});
 const g=setup({render:true,audio});
 g.run('window.LCRRoad={left:true,waiting(){return this.left;}}');g.go();
 return {g,said,cover:()=>!g.id('loading').hidden};
}

test('a match waits behind the cover, clock stopped, until its models arrive',()=>{
 const {g,said,cover}=slow();
 g.id('start').click();const drawn=g.draws.length;g.key('w');g.go(120);
 assert.ok(cover());assert.equal(g.run('state.time'),0);assert.deepEqual(said,[]);
 assert.ok(g.draws.length>=drawn+120,'drawing goes on, so the pictures load');
 const card=g.run('intro');g.key('Enter');assert.equal(g.run('intro'),card,'a hidden intro card cannot be skipped');
 g.run('window.LCRRoad.left=false');g.go(30);
 assert.ok(!cover());assert.equal(said.length,1);assert.ok(g.run('state.time')>0,'an accelerator held through the wait still counts');
});

test('nothing left to load means no cover at all',()=>{
 const {g,said,cover}=slow();g.run('window.LCRRoad.left=false');g.id('start').click();
 assert.ok(!cover());assert.equal(said.length,1);
});

test('the wait can be paused, skipped, and never lasts for ever',()=>{
 const {g,cover}=slow();
 g.id('start').click();g.go(5);g.key('Escape');assert.equal(g.run('mode'),'paused');assert.ok(!cover());
 g.key('Escape');assert.ok(cover());
 g.id('loadingSkip').click();assert.ok(!cover());g.go(5);assert.ok(!cover());
 const h=slow();h.g.id('start').click();h.g.go(60*61);assert.ok(!h.cover());
});

test('a lost file is marked, so nobody waits for it',()=>{
 const html=source('index.html');
 for(const [f,name] of [['materials','LCRMaterials'],['effects','LCREffects'],['car-meshes','LCRCars'],['prop-models','LCRPropModels'],['yard-models','LCRYardModels']])
  assert.match(html,new RegExp(`<script async onerror="window\\.${name}=0"[^>]*src="${f}\\.js`));
});
