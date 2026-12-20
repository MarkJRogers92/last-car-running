const {test}=require('node:test'), assert=require('node:assert/strict'),W=require('../dist/world.js');
const dt=1/60;
test('impact provides actual armor lost, direction, shooter, and KO without changing simulation',()=>{
 for(const arena of ['mall','fossil']){
  const a=W.create(0,arena),b=W.create(0,arena),packets=[];
  for(const s of [a,b]){
   const [p,r]=s.cars;s.cars=[p,r];s.props=[];p.x=400;p.y=400;r.x=440;r.y=400;r.hp=2;r.cool=3;
   s.shots.push({x:433,y:400,vx:680,vy:0,owner:0,bounces:0,life:.5});
  }
  W.step(a,{},dt,x=>packets.push(x));W.step(b,{},dt);
  assert.deepEqual(a,b);
  assert.equal(packets.length,1);
  assert.deepEqual([packets[0].target,packets[0].by,packets[0].amount,packets[0].ko,packets[0].kind],[1,0,2,true,'shot']);
  assert.ok(packets[0].dx<0&&packets[0].dy===0);
 }
});
test('observing every impact preserves end state across arenas and vehicles',()=>{
 for(const arena of ['mall','fossil'])for(let choice=0;choice<3;choice++){
  const a=W.create(choice,arena),b=W.create(choice,arena),packets=[];
  for(let j=0;j<1700;j++){
   const input={gas:1,fire:j%85<65,boost:j%160<22,steer:.34*Math.sin(j/46),special:j%520<3};
   W.step(a,input,dt,x=>packets.push(x));W.step(b,input,dt);
   if(W.outcome(a))break;
  }
  assert.deepEqual(a,b);assert.ok(packets.length);
  assert.ok(packets.every(q=>Number.isFinite(q.amount)&&q.amount>0&&Number.isFinite(q.dx)&&Number.isFinite(q.dy)));
 }
});
test('passive car contact does not earn offensive ram credit',()=>{
 const s=W.create(),[p,r]=s.cars,packets=[];s.cars=[p,r];s.props=[];
 Object.assign(p,{x:450,y:350,a:0});Object.assign(r,{x:489,y:350,a:Math.PI,vx:-260,cool:3});
 W.step(s,{},dt,q=>packets.push(q));
 assert.ok(packets.some(q=>q.kind==='ram'&&q.by===r.id&&q.target===p.id&&q.credited));
 assert.ok(packets.some(q=>q.kind==='ram'&&q.by===p.id&&q.target===r.id&&!q.credited));
});
