'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {setup,source,W}=require('./game-harness.cjs');
const prefsKey='lcr-prefs-v31';
const modes=['start','onslaught','dailyRun','shortFuse','campaign','bossRush','sprint','explore','circuit','combatRace','rivalRace','convoy','raid'];
const starters=new Set(['overkill','hotrod','frost','stunt','encore']);
const pad=()=>({axes:[0,0,0,0],buttons:Array.from({length:16},()=>({pressed:false,value:0}))});

function player(prefs={},controller=null){
 const calls=[];
 const audio={enabled:false,musicEnabled:false,effect(){},engine(){},fire(){},
  toggleMusic(){calls.push('music');return this.musicEnabled=!this.musicEnabled;},
  async toggle(){calls.push('sound');return this.enabled=!this.enabled;}};
 return {...setup({focus:true,pad:controller,audio,saved:{[prefsKey]:JSON.stringify(prefs)}}),audio,calls};
}

test('the sign highlights four modes and matches the keyboard and controller order',()=>{
 const html=source('index.html'),bill=html.slice(html.indexOf('id="bill"'),html.indexOf('<section id="looks"'));
 const rows=[...bill.matchAll(/<button [^>]*id="([^"]+)"[^>]*><strong[^>]*>/g)];
 const order=[...modes.slice(0,5),'friends','moreModes',...modes.slice(5)];
 assert.deepEqual(rows.map(m=>m[1]),order);
 assert.deepEqual(rows.filter(m=>m[0].includes('featured')||m[1]==='start').map(m=>m[1]),['start','onslaught','shortFuse','campaign','friends']);
 const tables=html.slice(html.indexOf('id="helpControls"'),html.indexOf('id="helpKit"')).match(/<tbody>[^]*?<\/tbody>/g);
 assert.deepEqual(tables.map(t=>t.match(/scope="row"/g).length),[5,21]);
 assert.match(tables[1],/Fuse weapons<\/th><td>Loadout, \[ or \], Enter<\/td><td>Right stick sideways, D-pad, A<\/td><td>Tap a pair in Loadout/);
 assert.match(tables[1],/High beams<\/th><td><kbd[^>]*>L<\/kbd>/);
 assert.match(tables[1],/Bus 13 archive<\/th><td><kbd>B<\/kbd> in garage<\/td><td>RB in garage/);
 assert.match(tables[1],/Pin Bus 13<\/th><td><kbd[^>]*>N<\/kbd> or <kbd>B<\/kbd> on map<\/td><td>RB on map/);
 assert.match(tables[1],/Rear-fire<\/th><td><kbd[^>]*>B<\/kbd>/);
 const q=setup();assert.deepEqual(Array.from(q.run('modeIds')),order.flatMap(id=>id==='campaign'?[id,'campaignOver']:id));
});

test('first play requests music before effects synchronously, never when browsing cars or arenas',()=>{
 for(const mode of [...modes,'Enter','gamepad','soundAll']){
  const controller=mode==='gamepad'?pad():null,q=player({},controller);
  q.go();q.id('pierArena').click();q.id('mallArena').click();q.go();
  if(modes.slice(5).includes(mode))q.id('moreModes').click();
  assert.deepEqual(q.calls,[]);
  if(controller){q.id('start').focus();controller.buttons[0].pressed=true;q.go();}
  else if(mode==='Enter'){q.id('onslaught').focus();q.key('Enter');assert.equal(q.run('state.onslaught'),true);}
  else q.id(mode).click();
  assert.deepEqual(q.calls,['music','sound'],mode);
  for(const id of ['mute','music','soundAll'])assert.equal(q.id(id).attrs['aria-pressed'],'true');
  assert.equal(q.id('soundWord').textContent,'Sound on');
 }
});

test('master mute and individual channel choices survive starts, saved settings and reloads',async()=>{
 const quiet=player();quiet.id('settingsOpen').click();
 assert.equal(quiet.id('music').textContent,'On start');
 quiet.id('music').click();quiet.id('mute').click();quiet.id('settingsClose').click();
 quiet.id('start').click();assert.deepEqual(quiet.calls,[],'pre-match mute does not start the other channel');
 const q=player();q.id('start').click();await q.id('soundAll').onclick();
 const record=JSON.parse(q.storage.get(prefsKey));
 assert.deepEqual([record.sound,record.music],[false,false]);
 q.run('returnToGarage()');q.id('onslaught').click();assert.equal(q.calls.length,4);
 for(const [p,want] of [[record,[]],[{sound:false,music:true},['music']],[{sound:true,music:false},['sound']],[{sound:false},[]],[{shake:false},['music','sound']]]){
  const r=player(p);r.id('start').click();assert.deepEqual(r.calls,want);
 }
 for(const [id,keep] of [['mute','music'],['music','sound']]){
  const a=player();a.id('start').click();await a.id(id).onclick();
  const b=player(JSON.parse(a.storage.get(prefsKey)));b.id('start').click();assert.deepEqual(b.calls,[keep]);
 }
});

test('Essential changes only the bar, with shortcuts, weapon cycling and both loadouts still live',()=>{
 for(const [key,check] of [['g','state.mines.some(m=>m.owner===0)'],['j','state.cars[0].flight>0'],['b','state.shots.some(b=>b.rear&&b.owner===0)']]){
  const q=setup();q.go();q.id('start').click();q.go(2);
  assert.equal(q.run('prefs.energyHud'),'essential');
  assert.deepEqual(['Freeze','Shield','Mine','Hop','Rear'].map(k=>q.id('act'+k).hidden),[false,false,true,true,true]);
  q.key(key);q.go(2);assert.ok(q.run(check),key);
 }
 const q=setup();q.go();q.id('start').click();q.go(2);
 assert.equal(q.id('inventoryToggle').hidden,true);
 q.run("Object.assign(state.cars[0],{seeker:2,scatter:3,equipped:'standard'})");q.go();
 assert.equal(q.id('inventoryToggle').hidden,false);q.id('arsenal').click();
 assert.equal(q.run('W.equipped(state.cars[0])'),'seeker');
 q.key('1');assert.equal(q.run('W.equipped(state.cars[0])'),'standard');
 q.key('i');assert.equal(q.id('inventoryPanel').hidden,false);q.key('Escape');
 q.id('pause').click();q.id('pauseLoadout').click();assert.equal(q.id('inventoryPanel').hidden,false);
 q.key('Escape');q.id('pauseSettings').click();q.id('energyToggle').click();
 assert.equal(q.id('energyToggle').textContent,'All 5');
 const r=setup({saved:Object.fromEntries(q.storage)});r.go();r.id('start').click();r.go(2);
 for(const k of ['Freeze','Shield','Mine','Hop','Rear'])assert.equal(r.id('act'+k).hidden,false);
 r.id('actMine').click();r.go(2);assert.equal(r.run('state.mines[0].owner'),0);
});

test('Find the Fight uses match time and prioritizes cues, drops, bosses and visible rivals in order',()=>{
 const q=setup();q.id('start').click();
 const update=code=>{q.run(code);const before=q.run('JSON.stringify(state)');q.run('battleHud()');assert.equal(q.run('JSON.stringify(state)'),before);};
 const hidden=()=>q.id('battle').hidden,line=()=>q.id('battleLine').textContent;
 update('state.cars.forEach((c,i)=>Object.assign(c,{x:i*800,y:0,a:0}));state.time=3.5');
 assert.ok(hidden());update('state.time=3.51');assert.equal(hidden(),false);
 assert.equal(q.id('battleValue').textContent,'↑ 80m');
 update('state.cars[1].cloak=5;state.cars[2].backAt=9');assert.equal(line(),q.run('carLabel(3)'));
 update("Object.assign(state.cars[4],{boss:true,bossKind:'warden'})");assert.equal(line(),'THE WARDEN');
 update('state.drop={x:0,y:1200,expires:5}');assert.equal(line(),'SUPPLY DROP');assert.equal(q.id('battleValue').textContent,'→ 120m');
 update('state.crown={id:1,end:13,span:15}');assert.equal(q.id('battle').attrs['data-kind'],'crown');
 update('state.crown=null;state.time=5;state.cars[1].x=650');assert.ok(hidden());
 update('state.cars[1].x=880;state.time=8.4');assert.ok(hidden());
 update('state.time=8.6');assert.equal(line(),'THE WARDEN');
 update('state.matchRules.drivers[0].foe=3');assert.equal(q.id('battle').attrs['data-kind'],'payback');
 update('state.duel={id:4}');assert.equal(q.id('battle').attrs['data-kind'],'duel');
 update('state.cars[0].backAt=10');assert.equal(q.id('battle').attrs['data-kind'],'return');
 update('finale={}');assert.ok(hidden());
 for(const mode of ['onslaught','sprint','explore','shortFuse','bossRush']){
  q.run('returnToGarage()');q.id(mode).click();
  update('state.time=5;state.cars.forEach((c,i)=>Object.assign(c,{x:i*900,y:0}));');
  assert.equal(!hidden()&&q.id('battle').attrs['data-kind']==='find',mode==='onslaught');
 }
});

test('every full-map Onslaught grid and the following wave have a clear close approach',()=>{
 for(const {id} of W.ARENAS)for(let round=0;round<3;round++){
  const s=W.create(0,id,'onslaught','full',round),[p,...rivals]=s.cars;
  for(let wave=1;wave<=2;wave++){
   for(const c of rivals){
    const d=Math.hypot(p.x-c.x,p.y-c.y);
    assert.ok(d>=550&&d<=1400,id+' '+round+' distance '+d);
    assert.ok(!s.props.some(o=>!o.broken&&c.x>o.x-20&&c.x<o.x+o.w+20&&c.y>o.y-20&&c.y<o.y+o.h+20));
    assert.ok(!s.props.some(o=>!o.broken&&['barrel','pump'].includes(o.feature)&&Math.hypot(c.x-o.x-o.w/2,c.y-o.y-o.h/2)<=115),'outside the ignition radius');
    assert.ok(s.pickups.every(q=>Math.hypot(c.x-q.x,c.y-q.y)>60),'no free weapon on arrival');
    assert.ok(rivals.every(t=>c===t||Math.hypot(t.x-c.x,t.y-c.y)>=90));
   }
   if(wave===1){
    for(const c of rivals)c.hp=0;
    s.waveTimer=.001;W.step(s,{},1/60);assert.equal(s.wave,2);
   }
  }
 }
});

test('Onslaught can still use its painted grid when no closer roads are available',()=>{
 const s=W.create(0,'mall','onslaught','full');
 s.starts=[[[-200,465,0],[450,465,0],[1300,465,0],[2200,465,0]]];s.roads=[];s.props=[];
 s.cars.slice(1).forEach(c=>c.hp=0);s.waveTimer=.001;
 W.step(s,{},1/60);
 assert.deepEqual(s.cars.slice(1).map(c=>c.x),[-200,450,1300]);
});

test('the live Wave 1 offer reserves one eligible mechanic, with no rare or world RNG change',()=>{
 const q=setup();q.go();q.id('onslaught').click();q.run('state.cars.slice(1).forEach(c=>c.hp=0)');q.go(63);
 assert.equal(q.run('mode'),'perk');assert.equal(q.run('state.wave'),1);
 assert.equal(q.run('offer.some(p=>p.rare)'),false);
 assert.equal(Array.from(q.run('offer')).filter(p=>starters.has(p.id)).length,1);
 const s=W.create(0,'mall','onslaught','full'),seed=s.seed;
 assert.deepEqual(W.perkOffer(s).map(p=>p.id),['scrap','drift','shell']);
 s.bossLine=['warden'];s.mutators={bumper:true};
 for(let i=0;i<32;i++){
  const offer=W.perkOffer(s);assert.equal(offer.filter(p=>starters.has(p.id)).length,1);
  assert.ok(offer.every(p=>!p.rare&&p.id!=='encore'));assert.equal(new Set(offer).size,3);
 }
 s.perks=Object.fromEntries(W.PERKS.filter(p=>starters.has(p.id)).map(p=>[p.id,p.max]));
 const offer=W.perkOffer(s);assert.ok(offer.every(p=>!p.rare&&!starters.has(p.id)));assert.equal(offer.length,3);
 assert.equal(s.seed,seed);
});

function fire({assist=true,gun='standard',angle=.10,d=350,cloak=0,cover=false,deck=false,ai=false,rear=false}={}){
 const s=W.create(0,'mall','classic','full'),[p,t]=s.cars;
 s.cars.length=2;s.pickups=[];s.pads=[];s.hazards=[];
 s.props=cover?[{kind:'wall',x:240,y:90,w:30,h:65,broken:false}]:[];
 if(assist)s.assist=true;
 Object.assign(p,{x:100,y:100,a:0});
 Object.assign(t,{x:100+d*Math.cos(angle),y:100+d*Math.sin(angle),a:Math.PI,cool:ai?0:9,alt:9,cloak});
 if(deck)Object.assign(t,{deck:0,z:55,roadZ:55});
 if(gun==='breaker')p.breaker=true;else if(gun!=='standard')W.pickup(p,gun);
 W.step(s,rear?{rear:true}:{fire:true},1/60);
 return [...s.shots,...s.remotes].filter(q=>q.owner===Number(ai)).map(q=>Math.atan2(q.vy,q.vx));
}

test('only forward player Standard and Ricochet shots bend slightly toward a clear target',()=>{
 const q=setup();q.id('start').click();assert.equal(q.run('state.assist'),true);
 assert.equal(W.create().assist,undefined);
 for(const gun of ['standard','weapon']){
  for(const angle of [.1,-.1,.035])assert.ok(Math.abs(fire({gun,angle})[0]-Math.sign(angle)*Math.min(.08,Math.abs(angle)))<1e-8);
  for(const extra of [{assist:false},{angle:.111},{d:521},{cover:true},{cloak:4},{deck:true}])assert.deepEqual(fire({gun,...extra}),[0]);
  assert.ok(fire({gun,cloak:2,d:85})[0]>0);
 }
 for(const extra of [{ai:true},{rear:true},...['breaker','seeker','scatter','mortar','napalm','rail','remote'].map(gun=>({gun}))]){
  const raw=fire({...extra,assist:false});assert.ok(raw.length);assert.deepEqual(fire(extra),raw);
 }
});

test('Next Unlock ranks all cosmetics by fractional progress and uses the completed result once',()=>{
 const q=setup(),{run,id}=q;q.go();id('start').click();
 run('career.totalWrecks=3;career.bestWave=2;career.crowns=1');
 const before=run('JSON.stringify(career)');
 assert.equal(run('nextUnlock(career).name'),'Aqua underglow');
 assert.equal(run('nextUnlock({...career,crowns:2,bestWave:0}).name'),'CROWN plate');
 assert.equal(run('nextUnlock({...career,mastery:[5,0,0,0,0,0,0,0]}).name'),'Laser Rose paint');
 assert.equal(run('JSON.stringify(career)'),before);
 id('pause').click();assert.equal(id('nextUnlock').hidden,true);
 id('again').click();run("match.kos=1;result('loss')");
 assert.equal(id('nextUnlock').hidden,false);assert.equal(id('unlockName').textContent,'Bone paint');
 assert.equal(id('unlockCount').textContent,'4 of 5');assert.equal(id('unlockTask').textContent,'Wreck 1 more rival');
 run('returnToGarage()');id('sprint').click();run("show('ended')");
 assert.equal(id('nextUnlock').hidden,true);
 assert.equal(run(`nextUnlock({...career,crowns:4,records:recordBook([{settled:1},{settled:1},{settled:1}]),bestWave:20,bestScore:9000,totalWrecks:300,
  rushBest:3,mutWins:1,lesson:true,signatures:[1,1,1],mastery:MASTERY.map(m=>m.goal),clearedCars:W.GARAGE.map((_,i)=>i),
  sprints:Object.fromEntries(W.ARENAS.map(a=>[a.id,{splits:[1,2,3,4,5,6]}])),
  arenaRanks:Object.fromEntries(W.ARENAS.map(a=>[a.id,'S']))})`),null);
});
