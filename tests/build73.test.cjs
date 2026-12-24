'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {setup,source,W}=require('./game-harness.cjs');
const career='lcr-career-v29';
test('the eleven drivers have unique stories, double portraits and five cacheable voice cues apiece',()=>{
 const q=setup(),cast=q.run('LCRDrivers.cast');
 const context={self:{registration:{scope:'https://example.test/'},addEventListener(){}},Request};
 vm.runInNewContext(source('sw.js')+';this.urls=new Set([...shellFiles,...audioFiles]);',context);
 const files=new Set(),read=name=>{
  assert.ok(context.urls.has('drivers/'+name+'?v=73'),name+' missing offline');
  const data=fs.readFileSync(path.join(__dirname,'../dist/drivers',name));
  assert.ok(data.length>4000);files.add(data.toString('base64'));return data;
 };
 assert.equal(cast.length,W.GARAGE.length);
 for(const attr of ['name','bio','chapter','ending','outfit','win','crown','duel','returning']){
  assert.ok(cast.every(d=>d[attr]));assert.equal(new Set(cast.map(d=>d[attr])).size,11);
 }
 for(const [i,d] of cast.entries()){
  const photo=read(d.id+'.webp');
  assert.equal(photo.toString('ascii',8,12),'WEBP');
  for(const cue of ['grudge','crown','duel','returning','win'])read('vo-'+cue+i+'.mp3');
  assert.ok(q.run('taunts['+i+']&&endings['+i+']'));
 }
 assert.equal(files.size,66);
});
test('a first regular win unlocks a chapter and outfit, a second unlocks an ending, independently for each driver',()=>{
 const q=setup({saved:{[career]:JSON.stringify({bestScore:750,clearedCars:[0,1,2,3,4,5,6,7],mastery:[6,4,3,5,5,3,5,4],grudges:{pier:6}})}});
 q.go();assert.equal(q.run("earned(LOOKS.glow.find(o=>o.id==='tide'))"),true);
 for(const i of [8,9,10,0]){
  q.run('pick('+i+')');q.key('d');assert.ok(q.run('drivers.open'));assert.equal(q.id('fileTab1').disabled,true);
  q.id('fileDrive').click();q.run("start();result('loss');returnToGarage()");
  assert.equal(q.run('career.driverWins[choice]'),0);
  q.run("start();result('win')");assert.equal(q.id('victoryText').textContent,q.run('LCRDrivers.cast[choice].chapter'));
  q.run('returnToGarage()');q.id('meetDriver').click();
  assert.equal(q.id('fileTab1').disabled,false);assert.equal(q.id('fileTab2').disabled,true);
  q.id('fileOutfit').click();assert.equal(q.id('fileArt').getAttribute('data-alt'),'true');
  q.key('Escape');q.run("start();result('win');returnToGarage()");q.key('d');q.id('fileTab2').click();
  assert.equal(q.id('fileText').textContent,q.run('LCRDrivers.cast[choice].ending'));q.key('Escape');
 }
 const next=setup({saved:Object.fromEntries(q.storage)});
 assert.equal(next.run('career.driverWins.join()'),'2,0,0,0,0,0,0,0,2,2,2');
 assert.equal(next.run('career.mastery.join()'),'6,4,3,5,5,3,5,4,0,0,0');
 assert.equal(next.run('career.grudges.pier'),6);
 next.run('pick(10)');assert.equal(next.id('driverBadge').getAttribute('data-alt'),'true');
 next.run("startCampaign();result('win')");assert.equal(next.run('career.driverWins[10]'),2);
});
test('driver file input stays inside the dialog and supports all eleven cars by keyboard and controller',()=>{
 const pad={axes:[0,0,0,0],buttons:Array.from({length:16},()=>({pressed:false,value:0}))};
 const q=setup({pad});q.go();q.key('d');q.key('ArrowLeft');q.key('t');q.key('Enter');
 assert.equal(q.run('mode'),'garage');assert.equal(q.id('fileDriver').textContent,'Principal Knox');
 q.id('fileDrive').click();assert.equal(q.run('choice'),10);
 pad.axes[2]=1;q.go(2);assert.equal(q.run('drivers.open'),true);
 pad.buttons[15].pressed=true;q.go(2);assert.equal(q.id('fileDriver').textContent,'Frankie Rewind');
 pad.buttons[15].pressed=false;pad.buttons[0].pressed=true;q.go(3);
 assert.equal(q.run('mode'),'garage');assert.equal(q.run('choice'),0);assert.equal(q.run('drivers.open'),false);
});
test('crown and return calls respect cooldown, final two take priority and regular wins use the player voice',()=>{
 const heard=[],q=setup({audio:{enabled:true,engine(){},effect(){},voice(){},dialogue:name=>heard.push(name)}});
 q.go();q.run("pick(9);start();rivalCall(1,'crown');rivalCall(2,'returning')");
 assert.deepEqual(heard,['crown'+q.run('state.cars[1].type')]);
 q.run("state.time=6.5;rivalCall(2,'returning');rivalCall(3,'duel')");
 assert.equal(heard[1],'returning'+q.run('state.cars[2].type'));assert.equal(heard[2],'duel'+q.run('state.cars[3].type'));
 assert.match(q.id('callerName').textContent,/Final two/);
 q.run("result('win')");assert.equal(heard.at(-1),'win9');
 q.run('returnToGarage();start(true)');assert.ok(q.id('victoryCard').hidden&&q.id('rivalGrid').hidden);
});
test('the three new mastery paints require successful moves in a finished fight',()=>{
 for(const [type,prepare] of [
  [8,"Object.assign(p,{x:-2600,y:-2400,vx:160,a:0,fareCharge:1});Object.assign(r,{x:-2400,y:-2400,vx:100,vy:0})"],
  [9,"state.props=[{kind:'wall',x:200,y:-70,w:80,h:140}];Object.assign(p,{x:177,y:0,a:0,vx:240,vy:0,tiltWindow:.65})"],
  [10,"state.stopLines=[{x1:-2400,y1:-2510,x2:-2400,y2:-2290,owner:0,hit:[0],life:3,deck:-1,z:0}];Object.assign(r,{x:-2426,y:-2400,vx:275,vy:0,deck:-1,a:0})"]
 ]){
  const q=setup();q.go();
  q.run('pick('+type+');career.mastery[choice]=3;start();{const [p,r]=state.cars;'+prepare+';}');
  if(type===8)q.key('e');
  q.go(5);
  assert.equal(q.run('match.mastery'),1,W.GARAGE[type].special);
  assert.equal(q.run('career.mastery[choice]'),3);
  q.run("result('win')");assert.equal(q.run('career.mastery[choice]'),4);
  assert.ok(q.run("earned(LOOKS.paint.find(p=>p.id==='master'+choice))"));
 }
});
