'use strict';
// The polish pass: real lettering, one style of menu and kerbs that reach the junctions.
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {setup,source,W,A}=require('./game-harness.cjs');

function streets(){
 const root={LCRArenas:A,Wreck:W};root.window=root;
 vm.runInContext(source('streets.js'),vm.createContext(root));
 return root.LCRStreets;
}

test('nothing in the game falls back to typewriter lettering',()=>{
 for(const file of ['scene3d.js','atlas.js','game.js'])
  assert.doesNotMatch(source(file),/px monospace/,file);
});

test('every painted street sign has its words on the sign sheet',()=>{
 const words=source('streets.js').match(/const lettering=\{([^}]*)\}/)[1].match(/'[^']+'/g).map(q=>q.slice(1,-1));
 assert.equal(words.length,5);
 for(const arena of ['mall','fossil','drivein','ironworks','suburbs']){
  const printed=streets().signs(W.create(0,arena,'explore','full')).map(([name])=>name);
  for(const word of words)assert.ok(printed.includes(word),arena+' is missing '+word);
 }
});

test('kerbs stop at a junction, not a whole block before it',()=>{
 // One wide road crossed by another: their edges are 150 units either side.
 const s={arena:'mall',mapName:'cross',props:[],hills:[],structures:[],portals:[],bounds:{left:-1000,right:1000,top:-1000,bottom:1000},
  roads:[{width:300,pts:[-1000,0,1000,0]},{width:300,pts:[0,-1000,0,1000]}]};
 const seen=[];
 streets().pavement({s,visible:()=>true,face:(pts,color)=>seen.push({pts,color})});
 const kerb=seen.filter(q=>q.color!=='#101925'&&q.pts.every(p=>Math.abs(p[1]+150)<4)).map(q=>q.pts.map(p=>p[0]));
 assert.ok(kerb.length);
 const near=Math.max(...kerb.flat().filter(x=>x<0));
 assert.ok(near<=-138&&near>=-165,'the kerb ends at '+near);
 for(const run of kerb)assert.ok(run.every(x=>x<0)||run.every(x=>x>0),'no kerb crosses the junction');
});

test('the driving display steps aside for every menu and comes back',()=>{
 const q=setup();
 q.go();q.id('start').onclick();q.go(2);
 assert.equal(q.id('heads').hidden,false);
 q.id('pause').onclick();q.go(1);
 assert.equal(q.run('mode'),'paused');assert.equal(q.id('heads').hidden,true);
 q.id('again').onclick();q.go(1);
 assert.equal(q.run('mode'),'playing');assert.equal(q.id('heads').hidden,false);
 q.run("result('loss')");assert.equal(q.id('heads').hidden,true);
});

test('the energy buttons count one shared recharge once, and a raised shield on its own',()=>{
 const q=setup(),shared=k=>q.id('act'+k).getAttribute('data-shared');
 q.go();q.id('start').onclick();q.go(2);
 q.run("state.cars[0].boost=100;state.cars[0].energyCool=2;state.cars[0].shield=0;state.cars[0].frozen=0;energyHud(state.cars[0]);");
 assert.deepEqual(['Freeze','Shield','Mine','Hop','Rear'].map(shared),['false','true','true','true','true']);
 q.run("state.cars[0].shield=3;energyHud(state.cars[0]);");
 assert.equal(shared('Shield'),'false');assert.equal(q.id('costShield').textContent,'3.0s');
 q.run("state.cars[0].energyCool=0;state.cars[0].shield=0;energyHud(state.cars[0]);");
 assert.deepEqual(['Freeze','Shield','Mine','Hop','Rear'].map(shared),Array(5).fill('false'));
});
