'use strict';
// Build 62: Room to Breathe — a full-map match on Easy or Normal opens gently.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {W,source}=require('./game-harness.cjs');
const maps=['mall','fossil','drivein','ironworks','suburbs','pier'],idle={gas:0,steer:0};
const at=(skill,time,change,match='classic',size='full')=>{const s=W.create(0,'fossil',match,size);if(skill)s.skill=skill;s.time=time;change?.(s);W.step(s,idle,1/60);return s;};

test('nobody comes for the player at first, then one rival, then the usual number',()=>{
 for(const [skill,cap] of [['easy',1],['normal',2]]){
  const {calm}=W.SKILLS[skill];
  for(const [time,want] of [[0,0],[calm-.1,0],[calm+.1,1],[calm*3-.1,1],[calm*3+.1,cap]]){
   const s=at(skill,time);assert.equal(s.hunters.length,want,skill+' at '+time);
   assert.equal(s.chaser>0,want>0,skill+' pursuer at '+time);
  }
 }
});

test('a rival the player hits fights back at once, and a grudge never waits',()=>{
 const hit=at('normal',1,s=>s.cars[2].grudge=5);assert.deepEqual([...hit.hunters],[2]);
 const old=at('normal',1,s=>{s.vendetta=3;s.cars[3].vendetta=true;});assert.deepEqual([...old.hunters],[3]);
});

test('Hard, older states, Onslaught and compact maps have no quiet opening',()=>{
 for(const skill of ['hard',null]){const s=at(skill,0);assert.equal(s.hunters??null,null);assert.ok(s.chaser>0);}
 assert.equal(at('normal',0,null,'onslaught').hunters.length,2);
 assert.equal(at('normal',0,null,'classic','compact').hunters.length,2);
});

test('driving straight off the line, no rival lands a hit in the first four seconds on any map',()=>{
 for(const id of maps){
  const s=W.create(0,id,'classic','full');s.skill='normal';let hurt=0;
  while(s.time<4)W.step(s,{gas:1,steer:0},1/60,e=>{if(e.target===0&&e.by>0)hurt+=e.amount;});
  assert.equal(hurt,0,id);
 }
});
