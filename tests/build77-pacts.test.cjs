'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const W=require('../dist/world.js');

function six(night=true){
 const s=W.create(0,'mall','classic','full');
 W.setupMatch(s,6,0,true);
 if(night)s.night={};
 s.time=1;
 for(const [i,c] of s.cars.entries())Object.assign(c,{x:300+i*180,y:450+(i%2)*120,vx:0,vy:0,hp:c.maxHp,returns:0});
 return s;
}
function tick(s,n=160){for(let i=0;i<n;i++)W.step(s,{gas:0,steer:0},.04);}

test('main-match night layer calls out the leader and forms a pact against them',()=>{
 const s=six();s.matchRules.drivers[3].kos=4;s.matchRules.drivers[3].dealt=500;
 tick(s,5);
 assert.equal(s.night.leader,3);
 const focus=s.events.find(e=>e.type==='nightFocus');
 assert.equal(focus.car,3);assert.equal(focus.target,3);
 const pact=s.events.find(e=>e.type==='pactFormed');
 assert.ok(pact,'AI rivals should openly pair against the dominant driver');
 assert.ok(pact.car>0&&pact.ally>0&&pact.car!==pact.ally);
 assert.equal(pact.target,3);
 assert.ok(s.night.pact);
 assert.equal(new Set(Object.values(s.night.pacts)).size,1,'only one temporary pact is active at once');
});

test('a pact expires cleanly when the field leader changes',()=>{
 const s=six();s.matchRules.drivers[3].kos=4;
 tick(s,5);
 assert.deepEqual(Object.keys(s.night.pacts),["2","4"],"closest two pick up the chase");
 s.matchRules.drivers[0].kos=9;
 s.time=s.night.until+.01;tick(s,1);
 assert.equal(s.night.leader,0);
 assert.ok(s.events.some(e=>e.type==='pactBroken'&&e.reason==='lead'));
});

test('an allied AI ram can betray its partner and opens a revenge window',()=>{
 const s=six();s.time=5;const pact={car:1,ally:2,target:3,until:12,broken:false};
 s.night={until:10,leader:3,pact,pacts:{1:pact,2:pact}};
 const a=s.cars[1],b=s.cars[2];
 Object.assign(a,{x:500,y:450,vx:250,vy:0,ram:0});
 Object.assign(b,{x:529,y:450,vx:0,vy:0,hp:3,maxHp:W.GARAGE[b.type].hp,ram:0});
 W.step(s,{gas:0,steer:0},0);
 const betrayal=s.events.find(e=>e.type==='betrayal');
 assert.ok(betrayal,'an actual ally hit should be public');
 assert.equal(betrayal.car,1);assert.equal(betrayal.target,2);
 assert.equal(s.night.pacts[1].broken,true);
 assert.ok(b.nightRevenge.until>s.time);
 assert.equal(b.nightRevenge.id,1);
 assert.equal(s.night.pacts[2].broken,true);
 Object.assign(a,{hp:.5,x:529,y:450,vx:0,vy:0,ram:0,shield:0,juggernaut:0,safeUntil:0});
 Object.assign(b,{hp:20,x:500,y:450,vx:600,vy:0,ram:0,shield:0,juggernaut:0,safeUntil:0});
 W.step(s,{gas:0,steer:0},0);
 assert.ok(s.events.some(e=>e.type==='payback'&&e.car===2),'the betrayed driver earns the existing payback event on the return hit');
});

test('an opportunistic driver deliberately abandons a pact to finish its weak leader',()=>{
 const s=six();s.time=6;
 const pact={car:1,ally:2,target:3,since:1,until:10,broken:false};
 s.night={until:10,leader:3,pact,pacts:{1:pact,2:pact}};
 const traitor=s.cars[1],ally=s.cars[2],leader=s.cars[3];
 traitor.type=7;traitor.spec=W.GARAGE[7];
 Object.assign(traitor,{x:420,y:430,vx:0,vy:0,ram:0});
 Object.assign(ally,{x:520,y:430,vx:0,vy:0,ram:0});
 Object.assign(leader,{x:1080,y:430,hp:leader.maxHp*.25});
 W.step(s,{gas:0,steer:0},.04);
 const betrayal=s.events.find(e=>e.type==='betrayal');
 assert.ok(betrayal,'the opportunist should announce the betrayal before combat');
 assert.equal(betrayal.car,1);assert.equal(betrayal.target,2);assert.equal(betrayal.reason,'finish');
 assert.equal(pact.broken,true);
 assert.equal(ally.nightRevenge.id,1);
 assert.equal(s.matchRules.drivers[2].foe,1);
});

test('regular modes without the night flag keep the old opponent behavior',()=>{
 const s=six(false);s.matchRules.drivers[3].kos=4;
 tick(s,25);
 assert.equal(s.night,undefined);
 assert.equal(s.events.some(e=>['nightFocus','pactFormed','pactBroken','betrayal'].includes(e.type)),false);
});

test('Onslaught, Rush, Fuse and Explore ignore a manually present night flag',()=>{
 for(const mode of ['onslaught','rush','explore']){
  const s=six();s[mode]=mode==='explore'?true:{};s.night={};
  tick(s,5);
  assert.equal(s.events.some(e=>['nightFocus','pactFormed'].includes(e.type)),false,mode);
 }
});

test('a radio deal waits until a second rival is in the same fight and cannot target a cloaked leader',()=>{
 const s=six(),target=s.cars[3];s.matchRules.drivers[3].kos=3;
 for(const c of s.cars)if(c.id&&c!==target){c.x=-1900;c.y=1900+c.id*82;}
 Object.assign(s.cars[2],{x:target.x+184,y:target.y});
 tick(s,1);assert.equal(s.night.pact,undefined);
 Object.assign(s.cars[4],{x:target.x-475,y:target.y});
 s.time=s.night.until+.01;tick(s,1);assert.equal(s.night.pact?.target,3);
 target.cloak=2;tick(s,1);assert.equal(s.night.pact,null);
});
