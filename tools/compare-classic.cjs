// Compare complete state and impact streams against the private Build 12 checkout.
const assert=require('node:assert/strict'),path=require('node:path');
const old=require(path.resolve(process.argv[2],'world.js')),current=require('../dist/world.js');
for(const arena of ['mall','fossil'])for(let car=0;car<4;car++){
 for(const drive of [false,true]){
  const a=old.create(car,arena),b=current.create(car,arena);
  assert.deepEqual(a,b);
  let i=0;
  while(!old.outcome(a)&&i++<18000){
   const q=drive?{gas:1,boost:i%200<70,steer:i%160<40?-1:i%160>140?1:0,fire:true,special:true,drift:i%128<15}:{};
   const hits=[],actual=[];
   old.step(a,q,1/60,e=>hits.push(e));current.step(b,q,1/60,e=>actual.push(e));
   assert.deepEqual(hits,actual);assert.deepEqual(a,b);
   a.events.length=b.events.length=0;
  }
  assert.ok(old.outcome(a));assert.equal(old.outcome(a),current.outcome(b));
  console.log(arena,car,drive?'drive':'idle',i,current.outcome(b));
 }
}
