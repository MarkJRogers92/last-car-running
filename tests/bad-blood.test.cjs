'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {W,A,setup,source}=require('./game-harness.cjs');
const key='lcr-career-v29';
function simulation(){
 const ctx={LCRArenas:A,LCRDynamics:require('../dist/dynamics.js'),LCRImpact:require('../dist/impact.js')};
 vm.runInNewContext(source('world.js').replace('return {WIDTH,HEIGHT,bounds,','return {ai,opponent,detour,WIDTH,HEIGHT,bounds,'),ctx);
 return ctx.Wreck;
}
function grid(history,api=W,arena='mall',round=0,choice=0,grudge=null){
 const s=api.create(choice,arena,'classic','full',round,grudge);
 api.setupMatch(s,6,2,true,history);
 return s;
}
function wreck(s,by,id){
 const c=s.cars[id];c.hp=1;
 s.mines.push({x:c.x,y:c.y,z:c.z,kind:'mine',life:.8,owner:by});
 W.step(s,{},1/60);
}

test('Bad Blood rotates all available guests, including vehicles appended after a save',()=>{
 const api=simulation(),n=api.GARAGE.length;
 const history={order:Array.from(api.GARAGE.keys()).slice(1),feuds:{}};
 for(let i=0;i<3;i++)api.GARAGE.push({...api.GARAGE[i],name:'Test car '+i});
 const larger=grid(history,api);
 for(let i=n;i<n+3;i++)assert.ok(larger.cars.some(c=>c.type===i&&c.tactic));
 for(const {id} of api.ARENAS)for(let choice=0;choice<api.GARAGE.length;choice++){
  let last,seen=new Set();
  for(let r=0;r<Math.ceil((api.GARAGE.length-1)/4);r++){
   const s=grid(last,api,id,r,choice),guests=s.cars.slice(1);
   assert.equal(s.cars.length,6);
   assert.equal(new Set(guests.map(c=>c.type)).size,5);
   for(const c of guests){
    assert.equal(c.spec,api.GARAGE[c.type]);assert.equal(c.hp,c.spec.hp);
    assert.ok(c.tactic);seen.add(c.type);
   }
   last=s.matchRules.rivals;
  }
  assert.ok(api.GARAGE.every((_,i)=>i===choice||seen.has(i)),id+' car '+choice);
 }
});

test('ten eligible opponents rotate through ten different groups with equal seat time',()=>{
 const api=simulation(),lineups=new Set(),counts=new Map();
 // Use a private simulation to exercise an eleven-car roster before or after integration.
 api.GARAGE.splice(11);
 while(api.GARAGE.length<11)api.GARAGE.push({...api.GARAGE[0],name:'Test '+api.GARAGE.length});
 let previous;
 for(let round=0;round<12;round++){
  const s=grid(previous,api,'mall',round);
  previous=s.matchRules.rivals;
  if(round<2)continue;
  const field=s.cars.slice(1).map(c=>c.type);
  lineups.add(field.sort().join(','));
  for(const type of field)counts.set(type,(counts.get(type)||0)+1);
 }
 assert.equal(counts.size,10);assert.equal(lineups.size,10);
 for(const count of counts.values())assert.equal(count,5);
});

test('a named rival and a player grudge keep their seats, even for a mirror match',()=>{
 const old=grid().matchRules.rivals;
 for(const {id} of W.ARENAS)for(let rival=0;rival<W.GARAGE.length;rival++){
  const s=grid(old,W,id,2,rival,rival),before=W.create(rival,id,'classic','full',2,rival);
  assert.equal(s.cars[s.vendetta].type,rival);
  assert.equal(s.cars[1].rivalName,before.cars[1].rivalName);
  if(before.cars[1].rivalName)assert.equal(s.cars[1].type,before.cars[1].type);
  assert.equal(new Set(s.cars.slice(1).map(c=>c.type)).size,5);
  assert.equal(s.seed,before.seed);
 }
});

test('bot feuds reverse on revenge, survive a return and ignore player or uncredited wrecks',()=>{
 const s=grid(),p=s.cars[1],q=s.cars[2],book=s.matchRules.rivals.feuds;
 wreck(s,1,2);assert.deepEqual(book,{[q.type]:p.type});
 for(let i=0;i<153;i++)W.step(s,{},1/60);
 assert.ok(s.cars[2].hp);assert.equal(s.cars[2].tactic,q.tactic);
 assert.equal(book[q.type],p.type);
 wreck(s,2,1);assert.deepEqual(book,{[p.type]:q.type});
 wreck(s,0,3);W.damage(s,s.cars[4],999);wreck(s,5,0);
 assert.deepEqual(book,{[p.type]:q.type});
});

test('rivals pursue a remembered opponent without exposing cloaked cars or skipping hunter restrictions',()=>{
 const api=simulation(),s=grid(null,api),[me,c,a,b,d,e]=s.cars;
 d.hp=e.hp=0;s.hunters=[];s.skill='normal';
 for(const [car,x] of [[me,60],[c,0],[a,180],[b,280]])Object.assign(car,{x,y:0});
 const target=()=>{delete c.pursuit;return api.opponent(s,c)};
 assert.equal(target(),a);
 s.matchRules.rivals.feuds[c.type]=b.type;assert.equal(target(),b);
 b.cloak=1;assert.equal(target(),a);b.cloak=0;
 b.safeUntil=2;assert.equal(target(),a);b.safeUntil=0;
 s.matchRules.rivals.feuds[c.type]=me.type;assert.equal(target(),a);
 c.tactic='Finisher';b.hp=1;assert.equal(target(),b);
 b.hp=b.maxHp;assert.equal(target(),a);
 s.crown={id:b.id};assert.equal(target(),b);
});

test('Bruiser, Ambusher and Survivor change actual driving choices in the same situation',()=>{
 const api=simulation(),s=grid(null,api),[me,c]=s.cars;
 s.cars.slice(2).forEach(q=>q.hp=0);s.props=[];s.pickups=[];s.hunters=[c.id];
 Object.assign(c,{x:0,y:0,a:0,vx:0,vy:0,boost:42,alt:3});
 Object.assign(me,{x:115,y:0,vx:0,vy:0});
 const decision=tactic=>{c.tactic=tactic;delete c.pursuit;c.rethink=0;return api.ai(s,c)};
 assert.equal(decision('Bruiser').boost,true);assert.ok(!decision('Survivor').boost);
 Object.assign(me,{x:300,vx:-100,vy:60});
 assert.equal(decision('Ambusher').gas,0);assert.equal(decision('Bruiser').gas,1);
 c.hp=c.maxHp*.56;s.pickups=[{x:60,y:60,kind:'repair',ready:0}];
 decision('Bruiser');assert.equal(c.detour,null);
 decision('Survivor');assert.equal(c.detour,s.pickups[0]);
});

test('only finished six-car games save the lineup and rivalries, with safe migration and a pit stop readout',()=>{
 const saved={[key]:JSON.stringify({bestScore:750,grudges:{pier:6},rivals:{order:[1,1,-4,'3',999],feuds:{0:0,2:999,12:1}}})};
 const g=setup({saved,render:true});g.go();
 const history=()=>JSON.parse(g.run('JSON.stringify(career.rivals)'));
 assert.deepEqual(history(),{order:[1],feuds:{}});
 g.id('start').click();g.go(2);
 const s=g.run('state');wreck(s,1,2);
 g.key('Escape');
 const row=g.id('driverBoard').children[2];
 assert.ok(row.children[3].textContent.endsWith(' vs '+s.cars[1].spec.name));
 assert.equal(row.children[3].getAttribute('data-feud'),'true');
 g.id('back').click();assert.deepEqual(history(),{order:[1],feuds:{}});
 g.id('start').click();g.go(2);
 const end=g.run('state');wreck(end,1,2);g.run("result('win')");
 const record=JSON.parse(g.storage.get(key));assert.equal(record.grudges.pier,6);
 assert.equal(record.rivals.feuds[end.cars[2].type],end.cars[1].type);
 const h=setup({saved:Object.fromEntries(g.storage)});h.go();h.id('start').click();
 assert.deepEqual(JSON.parse(h.run('JSON.stringify(state.matchRules.rivals.feuds)')),record.rivals.feuds);
 h.run('returnToGarage()');h.id('matchCars').click();h.id('start').click();
 assert.ok(h.run('!state.matchRules.rivals&&state.cars.every(c=>!c.tactic)'));
 h.run("result('loss')");
 assert.deepEqual(JSON.parse(h.storage.get(key)).rivals,record.rivals);
});
