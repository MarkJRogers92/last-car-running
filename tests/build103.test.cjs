'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {setup,W}=require('./game-harness.cjs');
const KEY='lcr-career-v29';
const story=q=>JSON.parse(q.storage.get(KEY)).story;
const win=q=>q.run("skipIntro();state.cars.slice(1).forEach(c=>c.hp=0);result('win')");
const book=q=>q.run('JSON.stringify([career.meets,career.sprints,career.grudges,career.rematches,career.rivals,career.records])');

test('the campaign keeps its place through a reload, on its own line of the sign',()=>{
 const q=setup();q.go();
 assert.equal(q.id('campaignName').textContent,'Night Shift Campaign');assert.equal(q.id('campaignOver').hidden,true);
 q.id('campaign').click();win(q);
 assert.equal(story(q)[0],'dead-air');
 assert.match(q.id('endNote').textContent,/Chapter 2 saved for Tape Deck\./);
 assert.equal(q.id('again').textContent,'Next · Dead Air Drive-In');assert.equal(q.id('back').textContent,'Garage');
 q.id('again').click();win(q);q.id('back').click();
 assert.equal(q.id('campaignName').textContent,'Continue campaign');assert.equal(q.id('campaignTag').textContent,'3 of 7');
 assert.match(q.id('campaignBrief').textContent,/^Chapter 3, Mall After Midnight\./);

 const later=setup({saved:{[KEY]:q.storage.get(KEY)}});later.go();
 assert.equal(later.id('campaignTag').textContent,'3 of 7');assert.equal(later.id('campaignOver').hidden,false);
 later.id('campaign').click();
 assert.equal(later.run('bout'),2);assert.equal(later.run('state.chapter'),'lost-property');
});

test('a loss, a quit and a pause leave the place alone',()=>{
 const q=setup();q.go();q.run("career.story[0]='meltdown';refreshCareer()");q.id('campaign').click();q.go();
 q.run('skipIntro();pause()');
 assert.match(q.id('endText').textContent,/Chapter 4 of 7\. Leave now and you start this chapter again\./);
 q.id('back').click();assert.equal(q.run('storyAt()'),3);
 q.id('campaign').click();q.run("skipIntro();result('loss')");
 assert.equal(story(q)[0],'meltdown');assert.equal(q.id('again').textContent,'Retry chapter 4');
 q.id('again').click();assert.equal(q.run('bout'),3);
});

test('each car has its own place, and clearing the last chapter ends the story',()=>{
 const q=setup();q.go();q.run("career.story[0]='boss';career.story[3]='three-knocks';refreshCareer()");
 assert.equal(q.id('campaignTag').textContent,'7 of 7');
 q.id('garage').children[3].click();assert.equal(q.id('campaignTag').textContent,'5 of 7');
 q.id('garage').children[1].click();assert.equal(q.id('campaignName').textContent,'Night Shift Campaign');
 q.id('garage').children[0].click();q.id('campaign').click();win(q);
 assert.equal(q.id('endTitle').textContent,'Night Shift clear');assert.equal(q.id('again').textContent,'Finish campaign');
 q.id('again').click();assert.equal(q.run('mode'),'garage');
 assert.deepEqual([story(q)[0],story(q)[3]],[null,'three-knocks']);assert.ok(q.run('career.clearedCars.includes(0)'));
 assert.equal(q.id('campaignOver').hidden,true);
});

test('starting over keeps the saved place until chapter one is won',()=>{
 const q=setup();q.go();q.run("career.story[0]='last-fare';refreshCareer()");
 q.id('campaignOver').click();assert.equal(q.run('bout'),0);
 q.run('skipIntro();pause()');assert.match(q.id('endText').textContent,/continue from chapter 6\./);
 q.id('back').click();assert.equal(q.id('campaignTag').textContent,'6 of 7');
 q.id('campaignOver').click();win(q);assert.equal(story(q)[0],'dead-air');
});

test('arrow keys and a controller reach Start over, which is only there with a saved place',()=>{
 const freshPad=()=>({axes:[0,0,0,0],buttons:Array.from({length:16},()=>({pressed:false,value:0}))});
 const pad=freshPad(),q=setup({focus:true,pad});q.go();
 q.id('campaign').focus();q.key('ArrowDown');assert.equal(q.run('document.activeElement===$("friends")'),true);
 q.run("career.story[0]='meltdown';refreshCareer()");q.id('campaign').focus();q.key('ArrowDown');
 assert.equal(q.run('document.activeElement===$("campaignOver")'),true);
 pad.buttons[0].pressed=true;q.go(2);
 assert.equal(q.run('mode'),'playing');assert.equal(q.run('runList===campaign&&bout'),0);assert.equal(q.run('storyAt()'),3);
});

test('a damaged or older save starts the story from the top',()=>{
 for(const story of [undefined,null,'meltdown',7,{0:'boss '},['last-admission','nowhere',4,{},'boss']]){
  const q=setup({saved:{[KEY]:JSON.stringify({totalWrecks:9,story})}});q.go();
  assert.equal(q.run('career.story.length'),W.GARAGE.length);assert.equal(q.run('storyAt(0)'),0);assert.equal(q.run('career.totalWrecks'),9);
 }
 const q=setup({saved:{[KEY]:JSON.stringify({story:[null,null,null,null,'boss']})}});assert.equal(q.run('storyAt(4)'),6);
});

for(const [at,kind,chapter,rival] of [[2,'race','lost-property','Calder Vale'],[5,'convoy','last-fare','Mona Miles']]){
 for(const full of [true,false])test('chapter '+(at+1)+' is a '+kind+' on a full map, from '+(full?'full':'compact')+' maps',()=>{
  const q=setup();q.go();if(!full)q.id('sizeButton').onclick();
  q.run("career.story[0]='"+chapter+"';prefs.sprintDir='reverse';prefs.skies={mall:0};refreshCareer()");
  const saved=book(q);q.id('campaign').click();q.go(3);
  assert.ok(q.run('state.campaign&&state.full&&!!state.'+kind));assert.equal(q.run('state.chapter'),chapter);
  assert.equal(q.run('state.cars[1].rivalName'),rival);
  if(kind==='race')assert.equal(q.run('state.race.reverse'),false,'the story always runs forward');
  else assert.ok(q.run('state.cars.length===6&&!W.allies(state,0,1)'),'the story rival is on the other side');
  // The story card and the rules wait together until the player drives off.
  assert.ok(!q.id('radio').hidden&&!q.id('sprintReady').hidden);
  assert.match(q.id('sprintVenue').textContent,new RegExp('^Chapter '+(at+1)+' of 7'));
  q.go(500);assert.equal(q.run('state.time'),0);assert.ok(!q.id('radio').hidden&&!q.id('sprintReady').hidden);
  q.key('w');q.go(4);assert.ok(q.run('state.time>0'));assert.ok(q.id('radio').hidden&&q.id('sprintReady').hidden);
  q.key('w','keyup');

  q.run("result('loss')");
  assert.equal(q.id('again').textContent,'Retry chapter '+(at+1));assert.equal(story(q)[0],chapter);
  assert.ok(q.id('endText').textContent.includes(q.run('campaign['+at+'].loss')));
  q.id('again').click();assert.ok(q.run('!!state.'+kind+'&&state.time===0&&bout==='+at));
  q.run("result('win')");
  assert.ok(q.id('endText').textContent.includes(q.run('campaign['+at+'].clue')));
  assert.match(q.id('endTag').textContent,new RegExp('^CAMPAIGN '+(at+1)+'/7'));
  assert.equal(q.run('storyAt()'),at+1);assert.equal(book(q),saved,'story events stay out of the record book');
  q.id('again').click();assert.equal(q.run('bout'),at+1);assert.ok(q.run('!state.eventId&&!state.race&&!state.convoy'));
 });
}

test('a race picked from the sign still keeps its own wins and starts again as itself',()=>{
 const q=setup();q.go();q.id('combatRace').click();q.go();q.run("result('win')");
 assert.equal(q.run('career.meets.wins.combatRace'),1);assert.equal(q.id('again').textContent,'Race again');
 assert.deepEqual(q.run('JSON.stringify(career.story)'),JSON.stringify(W.GARAGE.map(()=>null)));
 q.id('again').click();assert.ok(q.run('!!state.race&&!state.campaign&&bout===-1'));
});

test('every race and convoy starts from the sign in every arena, and its card still closes by itself',()=>{
 for(const kind of ['combatRace','rivalRace','convoy','raid'])for(let arena=0;arena<W.ARENAS.length;arena++){
  const q=setup();q.go();q.run('setArena('+arena+')');q.id(kind).click();
  const at=kind+' at '+W.ARENAS[arena].name;
  assert.equal(q.run('mode'),'playing',at);assert.equal(q.run('state.eventId'),kind,at);
  assert.ok(q.run('bout===-1&&!state.campaign'),at);
  q.go(420);assert.equal(q.run('state.time'),0,at);assert.equal(q.id('radio').hidden,true,at);
 }
});

test('the Circuit draws four different arenas, and in time all seven',()=>{
 const q=setup(),seen=new Set(),orders=new Set();
 for(let i=0;i<120;i++){
  const draw=JSON.parse(q.run('JSON.stringify(drawCircuit())')),ids=draw.map(d=>d.arena);
  assert.equal(new Set(ids).size,4);ids.forEach(a=>seen.add(a));orders.add(ids.join());
  draw.forEach((d,n)=>assert.equal(d.next,W.ARENAS[ids[n+1]]?.name));
 }
 assert.equal(seen.size,7);assert.ok(orders.size>60);
});

test('the bosses are as tough as they were before the cars changed',()=>{
 const story=W.create(0,'suburbs','boss','full');assert.equal(story.cars[1].maxHp,195);
 const rush=W.create(0,'mall','classic','full');W.startRush(rush);assert.equal(rush.cars[1].maxHp,189);
 for(const [kind,armor] of [['surveyor',187],['kiln',216],['tide',195]]){const b=W.BOSSES[kind];assert.equal(Math.round(W.GARAGE[b.type].hp*b.tough),armor,kind);}
});

test('Rosie and Mona wait at the two newest arenas, on both map sizes, only in their own chapters',()=>{
 for(const [arena,chapter,type,name] of [['pier','three-knocks',6,'Riptide Rosie'],['airport','last-fare',8,'Mona Miles']])for(const size of ['full','compact']){
  for(let car=0;car<W.GARAGE.length;car++){
   const s=W.create(car,arena,chapter,size);
   assert.equal(s.chapter,chapter);assert.equal(s.cars[1].type,type);assert.equal(s.cars[1].rivalName,name);assert.equal(s.cars.length,4);
   for(let t=0;t<90;t++)W.step(s,{gas:1},1/60);
   assert.ok(s.cars.every(c=>Number.isFinite(c.x+c.y+c.vx+c.vy)));
  }
  const plain=W.create(0,arena,'classic',size);assert.equal(plain.chapter,undefined);assert.ok(!plain.cars[1].rivalName);
 }
});
