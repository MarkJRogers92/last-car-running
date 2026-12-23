'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {setup,W}=require('./game-harness.cjs');
const shows=require('../dist/shows.js');

for(const size of ['full','compact'])test('Run it back restarts ordinary Onslaught at wave 1 on the same '+size+' arena',()=>{
 const q=setup({reduce:true});
 q.id('ironArena').click();if(size==='compact')q.id('sizeButton').click();
 q.id('mutHeavy').click();q.id('onslaught').click();
 q.run('state.wave=4;state.perks={tank:1};state.cars[0].hp=0');q.go(95);
 assert.equal(q.run('mode'),'ended');
 q.id('again').click();q.go(1);
 assert.equal(q.run('state.onslaught'),true);
 assert.equal(q.run('state.wave'),1);
 assert.equal(q.run('state.arena'),'ironworks');
 assert.equal(q.run('!!state.full'),size==='full');
 assert.equal(q.run('state.mutators.heavy'),true);
 assert.equal(q.run('state.perks?.tank'),undefined);
 assert.equal(q.id('time').textContent,'ENDLESS');
});

test('Daily fixes rules and draws identical events, opponents and upgrades across garage settings',()=>{
 const cases=['normal','easy','hard'].flatMap(skill=>[true,false].map(full=>{
  const q=setup({saved:{'lcr-prefs-v31':JSON.stringify({skill,mutators:{glass:true,mayhem:true,heavy:true}})}});
  q.run('window.LCRShows={}').setup=shows.setup;
  if(!full)q.id('sizeButton').click();
  q.run("pick(3);start(false,true,'2026-12-23')");
  const plan=()=>q.run('JSON.stringify([state.daily,state.arena,state.cars.map(c=>[c.x,c.y,c.type,c.hp]),state.shows,state.bossLine,state.seed,W.perkOffer(state)])');
  const first=plan();
  assert.equal(q.run('state.skill'),'normal');assert.equal(q.run('state.full'),true);
  assert.equal(q.run('state.mutators'),undefined);assert.equal(q.run('state.cars[0].type'),3);
  assert.equal(q.run('state.shows.next'),26);
  q.id('pause').click();q.id('pauseSettings').click();
  for(const [id,label] of Object.entries({skillButton:'Normal',sizeButton:'Full',mutMayhem:'Off',mutHeavy:'Off',mutGlass:'Off'})){
   assert.equal(q.id(id).textContent,label);assert.equal(q.id(id).disabled,true);
  }
  q.id('settingsClose').click();q.id('again').click();
  q.run("result('loss')");q.id('again').click();
  assert.equal(plan(),first);q.id('pause').click();q.id('back').click();
  assert.equal(q.run('prefs.skill'),skill);assert.equal(q.run('full'),full);
  q.id('start').click();assert.equal(q.run('state.skill'),skill);assert.ok(q.run('state.mutators.glass'));
  return first;
 }));
 assert.equal(new Set(cases).size,1);
});

for(const end of ['pause','results'])test('leaving daily from '+end+' retains the garage selection, rival and music',()=>{
 const arenas=[],q=setup({audio:{setArena:id=>arenas.push(id),engine(){}}});
 q.id('fossilArena').click();q.id('fossilRival').click();
 const other=q.run("['2026-12-22','2026-12-23','2026-12-24'].find(day=>dailyPlan(day).arena!==1)");
 q.run("start(false,true,'"+other+"')");
 assert.notEqual(q.run('arenaMeta().id'),'fossil');
 if(end==='pause')q.id('pause').click();else q.run("result('loss')");
 q.id('back').click();
 assert.equal(q.id('fossilArena').attrs['aria-pressed'],'true');
 assert.equal(q.id('arenaName').textContent,W.ARENAS[1].name);
 assert.equal(q.id('arenaLabel').textContent,W.ARENAS[1].name.toUpperCase());
 assert.equal(arenas.at(-1),'fossil');
 q.id('start').click();assert.equal(q.run('state.arena'),'fossil');assert.equal(q.run('state.chapter'),'last-admission');
});

test('Daily results are comparable and only a finished run can show a summary or copy feedback',async()=>{
 const q=setup();
 q.id('dailyRun').click();q.run("navigator.clipboard={writeText:t=>{globalThis.copied=t;return Promise.resolve()}};result('loss')");
 await q.id('copySummary').onclick();
 assert.match(q.run('copied'),/Daily .*Normal.*Full/i);
 assert.match(q.id('copyStatus').textContent,/copied/i);
 assert.equal(q.id('copyStatus').hidden,false);
 q.id('again').click();q.id('pause').click();
 assert.equal(q.id('copySummary').hidden,true);assert.equal(q.id('copyStatus').hidden,true);
 q.id('back').click();q.id('lesson').click();q.run('finishLesson()');
 assert.equal(q.id('copySummary').hidden,true);
});

test('copy fallback is selectable on results, and slow clipboard callbacks cannot leak into a later match',async()=>{
 const q=setup();
 q.id('start').click();q.run("result('win')");await q.id('copySummary').onclick();
 assert.match(q.id('copyStatus').textContent,/Last Car Running .* PTS/);
 assert.equal(q.id('copyStatus').hidden,false);
 q.run('navigator.clipboard={writeText:()=>new Promise(resolve=>{globalThis.finishCopy=resolve})}');
 const copied=q.id('copySummary').onclick();
 q.id('again').click();q.run("result('win');finishCopy()");await copied;
 assert.equal(q.id('copyStatus').hidden,true);
});

test('a same-day score from before fixed rules is preserved separately from comparable Daily scores',()=>{
 const old={date:'2026-12-23',wave:11,score:12345,car:'Tape Deck'};
 const q=setup({saved:{'lcr-career-v29':JSON.stringify({daily:old,bestWave:11})}});
 for(const score of [900,500,1100]){
  q.run("start(false,true,'2026-12-23');match.score="+score+";result('loss')");
  const saved=JSON.parse(q.storage.get('lcr-career-v29'));
  assert.deepEqual(saved.daily.legacy,old);
  assert.equal(saved.bestWave,11);
  assert.equal(saved.daily.score,Math.max(900,score));
 }
});
