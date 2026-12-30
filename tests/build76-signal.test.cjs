'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {setup,W,A}=require('./game-harness.cjs');
const dir=process.env.LCR_DIST||path.resolve(__dirname,'../dist'),S=require(path.join(dir,'signal.js'));
const key='lcr-career-v29',save=data=>({[key]:JSON.stringify(data)});
function board(id='mall',book=S.read(),n=0,returns=0){
 const s=W.create(0,id,'classic','full',n);
 W.setupMatch(s,6,returns,true,undefined,undefined,S.guest(book,0));
 S.begin(s,book,n);S.elevate(s,(s,x,y)=>A.terrainAt(s,x,y).z);
 return s;
}
function mine(q,by,target){
 q.run('{const c=state.cars['+target+'];c.hp=1;state.mines.push({x:c.x,y:c.y,z:c.z,kind:"mine",life:.8,owner:'+by+'});W.step(state,{},1/60,markImpact)}');
 assert.equal(q.run('state.cars['+target+'].hp'),0);
}
function shoot(s,p,owner=0){
 s.shots.push({kind:'rail',life:1,x:p.x+p.w/2-4,y:p.y+p.h/2,vx:240,vy:0,deck:-1,z:p.baseZ,owner,bounces:0});
 W.step(s,{},1/60);
}

test('career reader preserves established achievements and refuses invalid trophies, invitations and wrap IDs',()=>{
 const saveData={bestScore:3670,clearedCars:[2,5],driverWins:[4],mastery:[8],records:[{you:9,them:2}],signal:{
  record:[{you:-1,them:2,wins:'two',losses:1,method:{toString:null},open:'yes'},null,{wins:9000000,method:'__proto__'}],
  wrap:11,invite:12,found:[true,true,true,true,true,1],plays:[-1,'2'],last:66}};
 const q=setup({saved:save(saveData)}),c=q.run('career'),b=c.signal;
 assert.equal(c.bestScore,3670);assert.equal(c.driverWins[0],4);assert.equal(c.mastery[0],8);assert.equal(c.records[0].you,9);
 assert.deepEqual({...b.record[0]},{you:0,them:0,wins:0,losses:1,method:'',open:false});
 assert.equal(b.record[2].wins,999999);assert.equal(b.record[2].method,'');
 assert.equal(b.record.length,W.GARAGE.length);assert.equal(S.total(b),5);assert.equal(b.last,null);
 assert.equal(b.wrap,null);assert.equal(b.invite,null);assert.equal(b.plays.reduce((i,j)=>i+j),0);
 assert.equal(S.read({wrap:7}).wrap,null);
});

test('a three-match rivalry survives reload, calls out the tied rival, awards a permanent wrap, and keeps the lifetime ledger separate',()=>{
 let q=setup();q.run('start();skipIntro()');
 const id=q.run('state.cars[2].type');
 mine(q,0,2);q.run("result('loss')");
 assert.equal(q.run('career.signal.record['+id+'].you'),1);
 q=setup({saved:Object.fromEntries(q.storage)});
 q.run('prefs.returns=0;career.signal.invite='+id+';start();skipIntro()');
 const rival=q.run('state.invited');
 assert.equal(q.run('state.air.calls[1].key'),'behind'+id);
 assert.equal(q.run('state.cars[state.invited].counter'),'trap');
 mine(q,rival,0);q.run("result('loss')");
 assert.equal(q.run('career.signal.record['+id+'].them'),1);assert.equal(q.run('career.signal.invite'),null);
 q=setup({saved:Object.fromEntries(q.storage)});q.run('start();skipIntro()');
 assert.equal(q.run('state.air.tied'),true);assert.equal(q.run('state.air.lead.type'),id);
 assert.equal(q.run('state.air.recap'),'dial3');
 mine(q,0,q.run('state.air.lead.id'));q.run("result('win')");
 const b=q.run('career.signal'),record=q.run('career.records['+id+']');
 assert.deepEqual({...b.record[id]},{you:0,them:0,wins:1,losses:0,method:'trap',open:false});
 assert.equal(record.you,2);assert.equal(record.them,1);assert.equal(record.settled,1);
 assert.match(q.id('airResultHead').textContent,/Series won/);
 q.id('airResult').click();q.id('wearWrap').click();assert.equal(q.run('career.signal.wrap'),id);
 q.id('airDone').click();q=setup({saved:Object.fromEntries(q.storage)});q.run('prefs.returns=2;start()');
 assert.equal(q.run('state.cars[0].wrap'),id);assert.equal(q.run('state.matchRules.fresh[0].wrap'),id);
 assert.equal(q.run('state.cars.slice(1).some(c=>c.wrap===0)'),false);
});

test('each rival scores only once per match across respawns, and a lost series leaves earned paint intact',()=>{
 const book=S.read({invite:4,record:[,,,,{them:1,wins:4,method:'ram'}],wrap:4});
 const s=board('mall',book,0,2),id=s.invited;
 assert.equal(s.air.calls[1].key,'ahead4');
 assert.equal(s.matchRules.fresh[id].counter,'ram');
 const a=S.wreck(s,{by:id,target:0,credited:true,kind:'rail'});assert.equal(a.lost,true);
 assert.equal(S.wreck(s,{by:0,target:id,credited:true,kind:'ram'}),undefined);
 assert.equal(S.wreck(s,{by:id,target:0,credited:true,kind:'mine'}),undefined);
 assert.equal(S.wreck(s,{by:0,target:0,credited:true,kind:'mine'}),undefined);
 assert.equal(S.wreck(s,{by:0,target:1,credited:false,kind:'ram'}),undefined);
 assert.equal(s.air.points.length,1);
 S.finish(s,book,false,4);S.finish(s,book,true);
 assert.deepEqual(book.record[4],{you:0,them:0,wins:4,losses:1,method:'ram',open:false});
 assert.equal(book.wrap,4);assert.equal(book.last,4);
 assert.equal(board('pier',book).air.recap,'news4');
});

test('a stolen last life holds the right seat without manufacturing an unrelated feud',()=>{
 const book=S.read({invite:10}),s=board('pier',book),id=s.invited,other=id===2?3:2;
 const steal={by:other,target:id,kind:'ram',credited:true};
 s.cars[id].backAt=3;assert.equal(S.wreck(s,steal),undefined);
 delete s.cars[id].backAt;assert.deepEqual(S.wreck(s,steal),{type:10,stolen:true});
 assert.equal(S.wreck(s,steal),undefined);
 S.finish(s,book,false);
 assert.equal(book.record[10].open,true);assert.equal(book.last,'stolen');
 const next=board('mall',book);assert.equal(next.cars[next.invited].type,10);
 S.wreck(next,{by:0,target:next.invited,kind:'shot',credited:true});S.finish(next,book,true);
 assert.equal(book.record[10].open,false);assert.equal(book.record[10].method,'fire');
 const first=board();assert.equal(S.wreck(first,{by:2,target:1,credited:true}),undefined);
 assert.equal(first.air.stolen.length,0);
});

test('calls can share a slot with a featured driver, a grudge or a rematch without evicting another promise',()=>{
 for(const {id} of W.ARENAS)for(let guest=0;guest<W.GARAGE.length;guest++)for(const player of [0,5,10]){
  if(guest===player)continue;
  const s=W.create(player,id,'classic','full',1,8),r=s.cars.find(c=>c.rivalName),home=r?.type;
  W.setupMatch(s,6,2,true,{order:[10,8,6,4,2,0,1,3,5,7,9]},9,guest);
  assert.equal(s.cars[s.invited]?.type,guest,id+' call '+guest+' as '+player);
  assert.equal(s.cars[s.rematch]?.type,9);assert.equal(s.cars[s.vendetta]?.type,8);
  assert.equal(r?.type,home);assert.equal(s.cars.length,6);
  assert.equal(new Set(s.cars.slice(1).map(c=>c.type)).size,5);
  for(const c of s.cars){
   assert.equal(c.spec,W.GARAGE[c.type]);assert.equal(c.maxHp,c.spec.hp);
   assert.equal(s.matchRules.fresh[c.id].type,c.type);
  }
  const order=s.matchRules.rivals.order;
  assert.equal(order.length,new Set(order).size);assert.equal(order.length,11);
 }
});

test('seven arenas, three moving stops and three grids have a clear, reachable tape and collision-safe installations',()=>{
 for(const {id} of W.ARENAS){
  const stops=new Set();
  for(let v=0;v<3;v++)for(let n=0;n<3;n++){
   const book=S.read();book.plays.fill(v);book.away=v;
   const s=board(id,book,n),a=s.air,b=a.bus;
   stops.add([b.x,b.y].join(','));
   assert.ok(s.props[a.shutter].name);
   for(const i of a.active){
    const p=s.props[i],dist=c=>A.boxDistance(c.x,c.y,p);
    assert.ok(!s.props.some(r=>r!==p&&r.x<p.x+p.w&&r.x+r.w>p.x&&r.y<p.y+p.h&&r.y+r.h>p.y),id+' '+p.model+' footprint');
    assert.ok(!s.pickups.some(c=>dist(c)<24)&&!s.cars.some(c=>dist(c)<44)&&!s.pads.some(c=>dist(c)<32));
    assert.ok(dist(b)>=25);assert.ok(Number.isFinite(p.baseZ));
   }
   const route=A.path(s,s.cars[0],b);
   assert.ok(route.length&&Math.hypot(route.at(-1).x-b.x,route.at(-1).y-b.y)<47);
  }
  assert.equal(stops.size,3);
 }
});

test('tape and series progress are provisional until a result and a second pickup never heals twice',()=>{
 const q=setup();
 q.run('start();skipIntro();Object.assign(state.cars[0],state.air.bus,{hp:30,boost:0});Signal.tick(state)');
 assert.equal(q.run('state.air.collected'),true);assert.equal(q.run('state.cars[0].hp'),48);
 assert.equal(q.run('state.cars[0].boost'),100);
 q.run('Signal.tick(state)');assert.equal(q.run('state.cars[0].hp'),48);
 mine(q,0,2);q.run('returnToGarage()');
 assert.equal(q.run('career.signal.plays[0]'),0);assert.equal(q.run('career.signal.found[0]'),false);
 assert.equal(q.run('career.signal.record.some(r=>r.you||r.wins)'),false);
 q.run('start();skipIntro();Object.assign(state.cars[0],state.air.bus);Signal.tick(state);result("loss")');
 assert.equal(q.run('career.signal.plays[0]'),1);assert.equal(q.run('career.signal.found[0]'),true);
 const r=setup({saved:Object.fromEntries(q.storage)});r.run('start();skipIntro()');
 assert.equal(r.run('state.air.repeat'),true);assert.equal(r.run('state.air.site'),1);
});

test('a shot triggers both barriers and one local trap, obeying cover, owner, shield and respawn protection',()=>{
 for(const {id} of W.ARENAS){
  const s=board(id),a=s.air,b=a.trigger,gear=S.hardware[a.index],dir=b.y>=465?-1:1;
  const put=(i,dx,dy)=>Object.assign(s.cars[i],{x:b.x+dx,y:b.y+dy*dir,z:b.z,roadZ:b.z,boost:80,cool:10,alt:10,vx:0,vy:0});
  // Only the player is guaranteed to hold fire and keep the spawn shield.
  put(3,-68,76);put(1,0,76);put(2,52,76).shield=3;put(0,0,146).safeUntil=3;
  put(4,-175,0);
  s.props.push({kind:'wall',x:b.x-112,y:b.y-28,w:32,h:56});
  if(gear[0]==='hydrant')s.cars[1].burning=1.5;
  shoot(s,s.props[a.switch],3);
  const e=s.events.find(e=>e.type==='signalTrap');
  assert.ok(e,id+' trigger');assert.equal(e.car,3);assert.ok(e.hit.includes(1),id+' trap hit '+e.hit);
  for(const i of [0,2,3,4])assert.ok(!e.hit.includes(i),id+' protection '+i);
  assert.ok(s.props[a.barrier].broken&&s.props[a.shutter].broken);
  const c=s.cars[1];
  if(gear[0]==='magnet')assert.ok(c.vy*dir<0);
  if(gear[0]==='arcade')assert.ok(c.empStall>1);
  if(gear[0]==='hydrant')assert.equal(c.burning,0);
  if(gear[0]==='buoy')assert.ok(c.stopBrake>0);
  if(gear[0]==='cinema')assert.ok(c.spotted>3);
  if(gear[0]==='fossil')assert.ok(c.boost<50);
  const count=s.pickups.length;W.hitProp(s,s.props[a.switch],50,0,0);
  assert.equal(s.pickups.length,count);assert.equal(s.events.filter(e=>e.type==='laneOpen').length,1);
 }
});

test('shooting a relay advances one warned ten-second outage while permanent blackout stays permanent',()=>{
 for(const fixed of [false,true]){
  const s=board(),a=s.air,r=s.props.find(p=>p.model==='relay');s.mutators={blackout:fixed};
  shoot(s,r);
  assert.equal(s.events.some(e=>e.type==='switchOff'),true);
  if(!fixed)assert.ok(a.darkAt<4&&a.intercept);
  for(let i=0;i<300;i++){s.time=i/10;S.tick(s);assert.ok(a.dim>=0&&a.dim<=1);}
  for(const type of ['signalWarn','gridDown','gridUp'])assert.equal(s.events.filter(e=>e.type===type).length,fixed?0:1);
  assert.equal(a.dim,0);
 }
});

test('all main arenas unlock the last recording and Homebound without leaking into other game modes',()=>{
 const book=S.read();
 for(const id of S.stations){
  const s=board(id,book),b=s.air.bus,c=s.cars[0];Object.assign(c,{x:b.x,y:b.y,z:b.z,deck:1});
  S.tick(s);assert.ok(!s.air.collected);c.deck=-1;S.tick(s);S.finish(s,book,false);
 }
 assert.equal(S.total(book),6);
 const q=setup({saved:save({signal:book})});
 q.key('b');q.id('airRows').children[6].click();assert.equal(q.id('wearHome').hidden,false);q.id('wearHome').click();
 assert.equal(q.run('state.cars[0].wrap'),11);q.key('Escape');
 for(const action of ['start(true)','start(false,true)','startCampaign()','startFuse()','start(false,true,null,true)','startSprint()']){
  q.run(action);assert.equal(q.run('state.air'),undefined,action);q.run('returnToGarage()');
 }
 q.run('full=false;start()');assert.ok(q.run('state.air'));assert.equal(q.run('state.air.bus'),undefined);
 assert.equal(q.run('state.cars.length'),4);
});

test('the archive has a distinct local recording for every scripted cue and a finale for a full set',()=>{
 const expected=[...Object.keys(S.lines).map(k=>'vo-'+k+'.mp3'),...S.effects.map(k=>'fx-'+k+'.mp3')];
 const folder=path.join(dir,'signal');
 assert.deepEqual(fs.readdirSync(folder).filter(f=>/^(vo|fx)-.+\.mp3$/.test(f)).sort(),expected.sort());
 const unique=new Set();
 for(const f of expected){
  const bytes=fs.readFileSync(path.join(folder,f));assert.ok(bytes.length>3000,f);
  unique.add(require('node:crypto').createHash('sha256').update(bytes).digest('hex'));
 }
 assert.equal(unique.size,expected.length);assert.equal(S.lines.tape6.who,2);
 assert.equal(S.lines.after.who,10);
});

test('the series marker respects cover and first-life scoring, with crown, payback and rematch ahead on the map',()=>{
 const q=setup({saved:save({signal:{invite:3}})});
 q.run('start();skipIntro();for(const c of state.cars)c.safeUntil=0');
 const id=q.run('state.invited');
 assert.equal(q.run('state.air.called'),true);
 assert.equal(q.run('Signal.focus(state).id'),id);
 for(const prop of ['cloak','safeUntil','hp']){
  const previous=q.run('state.cars[state.invited].'+prop);
  q.run('state.cars[state.invited].'+prop+'='+(prop==='hp'?0:90));
  assert.equal(q.run('Signal.focus(state)'),undefined,prop);
  q.run('state.cars[state.invited].'+prop+'='+previous);
 }
 const rest=q.run('state.cars.slice(1).filter(c=>c.id!==state.invited).map(c=>c.id)');
 q.run('state.crown={id:'+rest[0]+'};state.matchRules.drivers[0].foe='+rest[1]+';state.rematch='+rest[2]);
 for(const [remove,want] of [['',rest[0]],['state.crown=null;',rest[1]],['delete state.matchRules.drivers[0].foe;',rest[2]],['delete state.rematch;',id]]){
  assert.equal(q.run(remove+'atlas.clear(state);atlas.hunt(state).id'),want);
 }
 q.run("Signal.wreck(state,{by:0,target:state.invited,kind:'ram',credited:true})");
 assert.equal(q.run('Signal.focus(state)'),undefined);
});

test('Bus 13 shortcuts respect Driver Files, map focus and a collected tape',()=>{
 const q=setup({focus:true});q.key('d');q.key('b');assert.equal(q.run('drivers.open'),true);
 assert.equal(q.run('archive.open'),true);assert.equal(q.id('tapePanel').hidden,true);
 assert.equal(q.id('airDrivers').attrs['aria-pressed'],'true');q.key('Escape');q.key('b');
 assert.equal(q.id('tapePanel').hidden,false);assert.equal(q.run('drivers.open'),false);
 assert.equal(q.run('archive.open'),true);q.key('Escape');assert.equal(q.run('archive.open'),false);
 q.run('start();skipIntro()');q.key('n');assert.ok(q.run('atlas.view(state).target===state.air.bus'));
 q.key('m');assert.equal(q.run('mode'),'map');q.key('b');assert.equal(q.run('atlas.view(state).target'),null);
 q.key('b');q.key('m');assert.ok(q.run('atlas.view(state).target===state.air.bus'));
 q.run('Object.assign(state.cars[0],state.air.bus);state.cars[0].z+=90;Signal.tick(state);atlas.navigate(state)');
 assert.ok(q.run('!state.air.collected&&atlas.view(state).target===state.air.bus'));
 q.run('Object.assign(state.cars[0],state.air.bus);Signal.tick(state);atlas.navigate(state)');
 assert.ok(q.run('state.air.collected'));q.key('n');assert.equal(q.run('atlas.view(state).target'),null);
 assert.equal(q.run('Signal.total(career.signal)'),0);
});

test('each opponent in the wreck report opens their own record and returns keyboard focus to that score',()=>{
 const q=setup({focus:true});q.run('start();skipIntro()');mine(q,0,1);q.run("result('win')");
 assert.equal(q.id('reportSeries').hidden,false);
 const list=q.id('statsList').children;
 assert.equal(list.length,6);
 const seen=new Set();
 for(const row of list){
  const link=row.children[4].children[0];
  if(link.disabled){assert.equal(link.textContent,'YOU');continue;}
  link.click();const who=q.id('airRival').textContent;
  assert.equal(q.run('archive.open'),true);
  assert.ok(link.getAttribute('aria-label').startsWith(who+' rivalry.'));
  assert.equal(link.textContent,q.id('airYou').textContent+'–'+q.id('airThem').textContent+' ›');
  seen.add(who);q.key('Escape');assert.equal(q.run('archive.open'),false);assert.ok(link.focused);
 }
 assert.equal(seen.size,5);
});

test('replay reconstructs the lane, pickup and darkness at the recorded instant without changing the result',()=>{
 const q=setup({render:true});q.run('start();skipIntro()');q.go(85);
 q.run(`{
  const a=state.air;
  a.darkAt=.52;a.takenAt=.85;a.collected=true;a.dim=1;
  state.time=1.3;W.hitProp(state,state.props[a.switch],40,0,0);
  replay={cars:state.cars.map(c=>({...c})),hit:1.3,target:1,angle:0,turn:1,dist:156,anchor:{...state.cars[1]}};
  replay.view=replayView(replay);
 }`);
 assert.ok(q.run('replay.view.props[state.air.barrier]!==state.props[state.air.barrier]'));
 assert.ok(q.run('replay.view.air!==state.air'));
 const settled=q.run('JSON.stringify(state)');
 const view=t=>Array.from(q.run('replay.now='+t+';drawReplay(1/60);[replay.view.props[state.air.barrier].broken,replay.view.air.collected,replay.view.air.dim]'));
 assert.deepEqual(view(.42),[false,false,0]);assert.deepEqual(view(1.31),[true,true,1]);
 assert.deepEqual(view(.42),[false,false,0]);assert.equal(q.run('JSON.stringify(state)'),settled);
});

test('custom paint previews do not remove a trophy wrap until an earned color is fitted',()=>{
 const q=setup({saved:save({signal:{record:[null,{wins:1}],wrap:1}})});
 assert.equal(q.run('state.cars[0].wrap'),1);
 q.run("toggleLooks(true);tryLook({kind:'paint',q:LOOKS.paint[0]})");
 assert.equal(q.run('state.cars[0].wrap'),undefined);assert.equal(q.run('career.signal.wrap'),1);
 q.run('tryLook(null)');assert.equal(q.run('state.cars[0].wrap'),1);
 q.run("chooseLook('paint',LOOKS.paint[0]);toggleLooks(false);returnToGarage()");
 assert.equal(q.run('state.cars[0].wrap'),undefined);
 const next=setup({saved:Object.fromEntries(q.storage)});
 assert.equal(next.run('career.signal.wrap'),null);assert.equal(next.run('career.signal.record[1].wins'),1);
});

test('controller opens and exits the archive, calls out a rival and pins the cassette without triggering a driving action',()=>{
 const pad={index:0,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
 const q=setup({pad,focus:true});q.go(2);
 const press=i=>{pad.buttons[i].pressed=true;q.go(2);pad.buttons[i].pressed=false;q.go();};
 press(5);assert.equal(q.run('archive.open'),true);press(13);
 assert.equal(q.id('rivalPanel').hidden,false);
 press(15);press(0);const type=q.run('career.signal.invite');
 assert.ok(Number.isInteger(type)&&type>0);assert.equal(q.run('mode'),'garage');
 press(1);assert.equal(q.run('archive.open'),false);
 q.run('start();skipIntro()');q.go(3);assert.equal(q.run('state.cars[state.invited].type'),type);
 press(8);assert.equal(q.run('mode'),'map');press(5);
 assert.equal(q.run('atlas.view(state).target===state.air.bus'),true);
 press(8);assert.equal(q.run('mode'),'playing');
 assert.equal(q.run('state.cars[0].alt'),0);
});
