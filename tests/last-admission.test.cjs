const {test}=require('node:test'),a=require('node:assert/strict'),W=require('../dist/world.js');
const chapter=(car=0)=>W.create(car,'fossil','last-admission');
const tick=(s,q={},n=1)=>{while(n--)W.step(s,q,1/60);};
const feature=(s,id)=>s.props.find(p=>p.feature===id);
test('Last Admission is optional and keeps the repair inside the shutter',()=>{
 const s=chapter();
 a.equal(s.cars[1].rivalName,'The Surveyor');
 a.equal(s.props.find(p=>p.x===585&&p.y===458).drop,'repair');
 a.ok(feature(s,'backdrop'));
 a.equal(feature(W.create(0,'fossil'),'backdrop'),undefined);
 a.deepEqual(W.create(1,'mall','last-admission'),W.create(1));
});
test('standing backdrop stops the same northbound flank shot that clears the torn set',()=>{
 const s=chapter(),p=feature(s,'backdrop'),car=s.cars[0];s.cars.length=1;
 Object.assign(car,{x:640,y:270,a:0});
 function shoot(){
  car.cool=0;tick(s,{fire:true});tick(s,{},15);
  return s.shots.some(b=>b.x>p.x+p.w);
 }
 a.equal(shoot(),false);a.equal(p.hp,9);
 W.hitProp(s,p,12,1,0);a.ok(p.broken);a.equal(shoot(),true);
 a.equal(s.zones.length,0);
});
for(const side of [-1,1])test('Surveyor signals a locked '+(side<0?'left':'right')+' Hairpin and can be baited',()=>{
 const s=chapter(),[player,rival]=s.cars;s.props=[];s.pickups=[];s.cars.length=2;
 Object.assign(rival,{x:750,y:500,a:0,vx:170});
 Object.assign(player,{x:700,y:500+145*side});
 tick(s);a.equal(rival.windup.side,side);a.equal(rival.alt,0);
 player.y=500-145*side;tick(s,{},29);a.equal(rival.a,0);
 tick(s,{},13);a.ok(rival.a*side>1.8);a.ok(rival.alt>6.8);a.ok(!rival.windup);
 a.equal(s.events.filter(e=>e.type==='special').length,1);
 a.ok(!s.shots.some(b=>b.owner===1&&side*b.vy<0));
});
function driveHook(car,side){
 const s=chapter(car),p=s.cars[0];s.cars.length=1;p.hp-=20;
 let turn=0;
 for(let n=0;n<360;n++){
  const heading=side*p.a;
  if(turn===0&&p.x>543)turn=1;
  if(turn===1&&heading>1.55)turn=2;
  if(turn===2&&side*(p.y-(side<0?256:560))>0)turn=3;
  if(turn===3&&heading<.03)turn=4;
  const inputs=[{gas:1,boost:true,fire:true},{steer:side},
   {gas:1,steer:side*Math.max(-1,Math.min(1,(Math.PI/2-heading)*4))},
   {steer:-side,gas:.5},{gas:1}];
  tick(s,inputs[turn]);
  if(p.x>1010){
   a.ok(side<0?p.y<210:p.y>584);
   a.ok(feature(s,'shop-door').broken);
   a.ok(!feature(s,'backdrop').broken);
   a.equal(p.hp,p.maxHp);
   a.ok(s.events.some(e=>e.type==='repair'));
   return n;
  }
 }
 a.fail('failed to clear the shoulder');
}
for(const car of [0,2])test(W.GARAGE[car].name+' can hook either way after repairing, south is quicker',()=>{
 a.ok(driveHook(car,1)<driveHook(car,-1));
});
