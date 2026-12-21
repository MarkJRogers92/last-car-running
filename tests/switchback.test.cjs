const {test}=require('node:test'),a=require('node:assert/strict'),W=require('../dist/world.js');
const index=3, dt=1/60;
function isolated(type,v=0){
 const s=W.create(type);s.props=[];s.pickups=[];s.cars.length=1;
 const c=s.cars[0];Object.assign(c,{x:600,y:500,a:0,vx:v});return [s,c];
}
test('Switchback fits the four-car field without replacing the three legacy lineups',()=>{
 a.equal(W.GARAGE[index]?.name,'Switchback');
 a.ok(W.GARAGE[index].max<W.GARAGE[0].max);
 for(const arena of ['mall','fossil']){
  const types=i=>W.create(i,arena).cars.map(c=>c.type);
  a.deepEqual(types(index),[3,0,1,2]);
  for(let i=0;i<3;i++)a.deepEqual(types(i),[i,(i+1)%3,(i+2)%3,i]);
 }
});
test('Switchback brakes harder than Tape Deck but can still reverse from rest',()=>{
 const [h,c]=isolated(index,242),[k,t]=isolated(0,242);
 for(let i=0;i<12;i++){W.step(h,{gas:-1},dt);W.step(k,{gas:-1},dt);}
 a.ok(c.vx>0&&c.vx<t.vx-45);
 const [r,p]=isolated(index);for(let i=0;i<12;i++)W.step(r,{gas:-1},dt);
 a.ok(p.vx < -60);
});
test('Hairpin pivots toward held steer and sheds momentum without teleporting or damaging rivals',()=>{
 for(const steer of [-1,0,1]){
  const [s,c]=isolated(index,240), x=c.x,y=c.y;
  W.step(s,{special:true,steer},dt);
  a.ok(c.a*(steer||1)>1.85&&c.a*(steer||1)<2.1);
  a.ok(Math.hypot(c.vx,c.vy)<50);a.ok(Math.hypot(c.x-x,c.y-y)<5);
  a.equal(c.alt,7);a.equal(c.hp,c.maxHp);a.equal(s.shots.length+s.mines.length,0);
  const heading=c.a;W.step(s,{special:true},dt);a.equal(c.a,heading);
 }
});
test('firing as Hairpin activates uses the new heading, not the direction left behind',()=>{
 const [s,c]=isolated(index,230);
 W.step(s,{special:true,fire:true,steer:-1},dt);
 a.equal(s.shots.length,1);
 const shot=s.shots[0];
 a.ok(Math.abs(shot.vx/680-Math.cos(c.a))<1e-9);
 a.ok(Math.abs(shot.vy/680-Math.sin(c.a))<1e-9);
});
test('invalid garage indices fall back to the original default',()=>{
 for(const value of ['length','constructor','toString',-1,1.2,NaN,W.GARAGE.length])
  a.equal(W.create(value).cars[0].spec,W.GARAGE[0]);
});
