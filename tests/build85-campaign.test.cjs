'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {setup,source}=require('./game-harness.cjs');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const characters=['The Surveyor','June Static','Calder Vale','Kiln','Riptide Rosie','Mona Miles','The Warden'],driven={2:'race',5:'convoy'};
function story(options={}){
 const calls=[],audio={enabled:true,musicEnabled:false,engine(...args){this.engineData=args;},fire(){}};
 for(const k of ['effect','voice','warmNight','signalFx','nightFx','setBoss','setArena','setDuel','dialogue','cancelDialogue'])
  audio[k]=(...args)=>{calls.push([k,...args]);return true;};
 const page=setup({render:true,reduce:true,audio,...options});
 page.go();page.run('prefs.grid=6;prefs.returns=2;career.signal.invite=4;career.rematches.fossil=5;career.records[1].them=2');
 const ledger=()=>page.run('JSON.stringify([career.grudges,career.rematches,career.rivals,career.driverWins,career.records,career.signal])');
 return {...page,audio,calls,ledger,heard:(k,name)=>calls.some(v=>v[0]===k&&v[1]===name)};
}
function ready(q){
 q.run('skipIntro();for(const c of state.cars){c.cool=c.alt=59;c.frozen=99;c.safeUntil=0}');
 q.go(4);
}
function mine(q,id,owner){
 q.run('(()=>{const c=state.cars['+id+'];Object.assign(c,{hp:1,shield:0,safeUntil:0,juggernaut:0});state.mines.push({x:c.x,y:c.y,z:c.z,kind:"mine",life:.8,owner:'+owner+'})})()');
}
test('seven chapter wins keep the story, add shared sound, armor guidance, final pair and report, and preserve separate records',async()=>{
 const q=story(),saved=q.ledger();q.id('campaign').click();
 for(const [i,name] of characters.entries()){
  const boss=i===6;
  q.go();assert.equal(q.run('state.cars[1].rivalName'),name);
  // A race and a convoy break up the fights (tests/build103.test.cjs).
  if(driven[i]){assert.ok(q.run('state.campaign&&!!state.'+driven[i]));q.run('result("win")');assert.equal(q.ledger(),saved);q.calls.length=0;q.id('again').click();continue;}
  assert.ok(q.id('rivalGrid').hidden&&!q.id('radio').hidden);
  assert.equal(q.id('radioArt').attrs['aria-label'],name);
  assert.ok(q.run('state.campaign&&state.night.sites.length&&state.broadcast&&jury&&!state.air&&!state.grudgeArena&&!state.matchRules.rivals'));
  assert.ok(q.run('state.cars.length===4&&state.matchRules.returns===0&&state.cars.every(c=>!c.returns)'));
  assert.ok(q.heard('setBoss',boss));
  ready(q);assert.ok(!q.id('rivalGrid').hidden);assert.ok(q.audio.engineData[6]);
  assert.equal(q.id('rivalGrid').children[0].children[0].attrs['aria-label'],name);
  q.run('state.cars[0].hp=17;state.time=3.1');q.go(4);
  assert.match(q.id('carName').textContent,/^REPAIR /);
  if(!boss){
   assert.equal(q.id('callerName').textContent,name);
   assert.ok(q.heard('dialogue','night-challenge'+q.run('state.cars[1].type')));
  }else{
   assert.ok(q.heard('voice','warden'));
   assert.equal(q.id('driverCall').hidden,true);
  }
  q.run('for(const c of state.cars.slice(2))c.hp=0');q.go(24);
  assert.ok(q.heard('setDuel',false)&&q.heard('nightFx','arena'));
  assert.equal(q.id('faceRight').textContent,name);assert.equal(q.id('faceoff').hidden,false);
  assert.equal(q.id('battleLabel').textContent,'FINAL TWO');
  assert.equal(q.id('faceThem').attrs['aria-label'],name);
  assert.match(q.id('faceCount').textContent,new RegExp('Chapter '+(i+1)));
  assert.ok(q.run('!state.duel.tied'));
  if(boss){
   assert.ok(q.heard('voice','warden2'));
   assert.ok(!q.heard('dialogue','night-versus4'));
   q.run('state.cars[1].frozen=0;state.cars[1].hp=49');q.go(3);
   assert.equal(q.id('faceThem').attrs['data-alt'],'true');
   assert.equal(q.calls.filter(([k,name])=>k==='voice'&&name==='warden2').length,1);
  }else assert.ok(q.heard('dialogue','night-name0'));
  mine(q,1,0);q.go(135);
  assert.equal(q.run('mode'),'ended');assert.ok(q.run('won&&match.kos===1&&jury.count===1&&winner'));
  assert.ok(q.heard('dialogue','win0'));
  assert.equal(q.id('nightCard').hidden,false);assert.equal(q.id('standings').hidden,false);
  assert.ok(q.id('wreckNames').textContent.includes(name));
  assert.equal(q.id('watchWreck').hidden,true,'reduced motion');
  assert.equal(q.ledger(),saved);
  await q.id('copySummary').onclick();
  assert.match(q.id('copyStatus').textContent,new RegExp('Campaign chapter '+(i+1)));
  assert.equal(q.run('career.clearedCars.includes(0)'),boss);q.calls.length=0;
  q.id('again').click();
 }
 assert.equal(q.run('mode'),'garage');
 q.id('start').click();assert.ok(q.run('state.air&&!state.campaign&&state.matchRules.returns===2&&state.cars.length===6'));
});
test('a lost chapter retries with a clean fight and a muted station stays muted',()=>{
 const q=story();q.run('career.signal.tuned=false;startCampaign()');ready(q);
 const saved=q.ledger();
 q.go(225);assert.equal(q.id('driverCall').hidden,true);
 q.run('for(const c of state.cars.slice(2))c.hp=0');q.go(33);
 assert.ok(!q.calls.some(([k,name])=>k==='dialogue'&&name.startsWith('night-')));
 assert.equal(q.id('faceoff').hidden,false);assert.equal(q.id('battleLabel').textContent,'FINAL TWO');
 mine(q,0,1);q.go(145);assert.match(q.id('again').textContent,/Retry chapter 1/);
 q.id('again').click();
 assert.ok(q.run('state.campaign&&bout===0&&state.cars.length===4&&!state.duel&&!winner&&!jury.count&&!match.spoken&&!banter&&state.broadcast.points.every(x=>x===0)'));
 assert.equal(q.ledger(),saved);
});
test('a player in the story rival’s car does not hear the rival answer their own challenge',()=>{
 const q=story();q.id('garage').children[3].click();q.id('campaign').click();ready(q);
 assert.equal(q.run('state.cars[0].type'),3);
 q.go(197);assert.ok(q.heard('dialogue','night-challenge3'));
 assert.deepEqual(Array.from(q.run('banter.script')),['challenge3']);
 q.run('for(const c of state.cars.slice(2))c.hp=0');q.go(33);
 assert.equal(q.id('faceLeft').textContent,'You');assert.equal(q.id('faceRight').textContent,'The Surveyor');
 assert.ok(q.heard('dialogue','night-pa3'));assert.ok(!q.heard('dialogue','night-versus3'));
});
test('a real chapter knockout can be replayed without settling it twice',()=>{
 const q=story({reduce:false});q.id('campaign').click();ready(q);q.go(95);
 mine(q,2,0);q.go(100);q.run('result("loss")');
 assert.equal(q.id('watchWreck').hidden,false);
 const before=q.run('JSON.stringify([career,state,match])');
 q.id('watchWreck').click();assert.equal(q.run('mode'),'replay');
 for(let n=0;q.run('mode')==='replay'&&n<600;n++)q.go();
 assert.equal(q.run('mode'),'ended');assert.equal(q.run('JSON.stringify([career,state,match])'),before);
});
test('the Warden’s own double portrait loads with the offline shell',()=>{
 const url='drivers/warden.webp?v=85',scope='https://example.test/',ctx={self:{registration:{scope},addEventListener(){}},Request};
 vm.runInNewContext(source('sw.js')+';this.urls=shellFiles;',ctx);
 assert.ok(ctx.urls.includes(url));assert.ok(source('drivers.js').includes(url));
 const data=fs.readFileSync(path.join(__dirname,'../dist/drivers/warden.webp'));
 assert.equal(data.toString('ascii',8,12),'WEBP');
 assert.deepEqual([data.readUInt16LE(26),data.readUInt16LE(28)],[1024,512]);
});
