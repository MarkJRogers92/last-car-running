'use strict';
// Build 60: a visit downloads only what it needs, and an update only what changed.
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),{createHash}=require('node:crypto');
const {source}=require('./game-harness.cjs');

// Every big file with the number it is served under. When one of them changes,
// give it the new build's number in dist/sw.js and where it is loaded, then
// record it here. Without a new number, returning players keep the old file.
const RECORD={
 'signal-models.js?v=76':'6d97d22dd30a4cff',
 'materials.js?v=107':'9018a78317ee3772',
 'effects.js?v=93':'22b3ec695d244c47',
 'combat-models.js?v=71.1':'7394da4d9f086732',
 'prop-models.js?v=92':'958d8ef1976a12f4',
 'yard-models.js?v=93':'ed3098eeaddff58f',
 'landmark-models.js?v=96':'c6b68a9ade897963',
 'landmark-meshes.js?v=96':'a36db99e40613953',
 'airport-models.js?v=96':'b36c6a661cd78f4c',
 'car-0.js?v=60':'8de2b0aaf14bc890',
 'car-1.js?v=60':'c8ea10d759dc24f6',
 'car-2.js?v=80':'3609476c210a3240',
 'car-3.js?v=81':'9410f30e53de5375',
 'car-4.js?v=81':'2bd92e6ef9bd93fd',
 'car-5.js?v=60':'7610906a37cda956',
 'car-6.js?v=80':'bfcd6ef315ed8af6',
 'car-7.js?v=60':'32de936506f686d8',
 'car-8.js?v=81':'0045a0690a057b7b',
 'car-9.js?v=80':'663a06f4e51965ab',
 'car-10.js?v=81':'3e24849171e63c19'
};
const sw=()=>{const box={self:{registration:{scope:'https://example.test/'},addEventListener(){}},Request,URL,caches:{}};vm.runInNewContext(source('sw.js')+';this.list=assetFiles;',box);return [...box.list];};

test('a big file that changes gets a new number, and one that does not keeps its own',()=>{
 for(const [url,hash] of Object.entries(RECORD)){
  const file=url.split('?')[0],now=createHash('sha256').update(source(file)).digest('hex').slice(0,16);
  assert.equal(now,hash,file+' changed: give it a new ?v= number in sw.js and where it is loaded, then record '+now);
 }
});

test('the page, the renderer and the offline helper ask for the same big files',()=>{
 const html=source('index.html'),road=source('roadgl.js');
 const page=[...html.matchAll(/src="([^"]+)"/g)].map(m=>m[1]).filter(u=>RECORD[u]);
 const numbers=JSON.parse(road.match(/const carFiles=(\[[\d,]+\])/)[1]);
 // Only the airport needs its own pack, so the renderer asks for it there.
 const pack=road.match(/src='(airport-models\.js\?v=\d+)'/)[1];
 assert.deepEqual([...page,pack,...numbers.map((v,i)=>'car-'+i+'.js?v='+v)].sort(),Object.keys(RECORD).sort());
 assert.deepEqual(sw().sort(),Object.keys(RECORD).sort());
});

function visit(){
 const canvas={addEventListener(){},getContext:()=>null},tags=[];let redraws=0;
 const root={WebGL2RenderingContext:function(){},dispatchEvent(){redraws++;},Event:class{},LCRMaterials:{},LCREffects:{},
  document:{getElementById:()=>canvas,createElement:()=>({}),head:{append:t=>tags.push(t)}}};
 root.window=root;vm.runInNewContext(source('sky.js')+source('roadgl.js'),root);
 return {root,road:root.LCRRoad,tags,asked:()=>tags.map(t=>t.src.split('.')[0]),redraws:()=>redraws};
}

test('a match asks for its own cars once each, and waits for nothing else',()=>{
 const v=visit(),s={cars:[{type:5},{type:0},{type:3},{type:5}]};
 assert.deepEqual(v.asked(),[],'nothing is asked for before a car is wanted');
 assert.equal(v.road.waiting(s),true);v.road.waiting(s);v.road.progress(s);
 assert.deepEqual(v.asked().sort(),['car-0','car-3','car-5']);
 for(const t of v.tags){v.root.LCRCars[+t.src[4]]={};t.onload();}
 assert.equal(v.road.waiting(s),false);assert.equal(v.redraws(),3);
 assert.equal(v.road.waiting({cars:[{type:7}]}),true,'a different car is fetched when it is wanted');
});

test('a lost car file, or a broken one, never holds the match up',()=>{
 const v=visit(),s={cars:[{type:1},{type:2}]};
 assert.equal(v.road.waiting(s),true);
 v.tags[0].onerror();v.tags[1].onload();
 assert.equal(v.road.waiting(s),false);
 assert.equal(v.root.LCRCars[1],0);assert.equal(v.root.LCRCars[2],0);assert.equal(v.tags.length,2);
});

test('a boss drives its own model, so its car is not fetched for it',()=>{
 const v=visit();v.road.waiting({cars:[{type:2},{type:4,bossKind:'warden'}]});
 assert.deepEqual(v.asked(),['car-2']);
});

test('only the boss with a garage chassis requests a car file',()=>{
 const v=visit(),bosses=require('../dist/world.js').BOSSES;
 v.road.waiting({cars:Object.entries(bosses).map(([bossKind,boss])=>({type:boss.type,bossKind}))});
 assert.deepEqual(v.asked(),['car-6']);
});

test('the offline helper starts after the visit has its own files',()=>{
 const game=source('game.js');
 assert.match(game,/if\(document\.readyState==='complete'\)save\(\);else window\.addEventListener\('load',save,\{once:true\}\)/);
});
