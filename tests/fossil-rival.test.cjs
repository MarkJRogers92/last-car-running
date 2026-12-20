const {test}=require('node:test'),a=require('node:assert/strict'),W=require('../dist/world.js');
const step=1/60,hairpin=1.92;
test('Fossil challenge brings one named hatch rival without adding a fifth participant',()=>{
 for(let picked=0;picked<4;picked++){
  const match=W.create(picked,'fossil','fossil-rival'), plain=W.create(picked,'fossil');
  a.equal(match.cars.length,4);
  a.equal(match.cars[0].type,picked);
  a.equal(match.cars[1].type,3);
  a.equal(match.cars[1].rivalName,'The Surveyor');
  a.equal(new Set(match.cars.slice(1).map(c=>c.type)).size,3);
  a.ok(plain.cars.every(c=>!c.rivalName));
  a.deepEqual(W.create(picked,'mall','fossil-rival'),W.create(picked,'mall'));
  a.deepEqual(W.create(picked,'fossil','wrong'),plain);
 }
});
function setup(turn,options={}){
 const match=W.create(0,'fossil','fossil-rival'),[player,rival]=match.cars;
 match.props=options.wall?[{x:692,y:437,w:22,h:20,kind:'crate',hp:14,broken:false}]:[];
 match.pickups=[];match.cars.length=2;
 Object.assign(rival,{x:750,y:500,a:0,vx:170,alt:options.cooldown||0,recoveryUntil:options.recover?1:0});
 Object.assign(player,{x:750+Math.cos(turn)*145,y:500+Math.sin(turn)*145});
 W.step(match,{},step);
 return {match,rival};
}
for(const side of [-1,1])test('Surveyor Hairpins '+(side<0?'left':'right')+' toward a clear, off-axis rival',()=>{
 const {match,rival}=setup(side*hairpin);
 a.ok(match.events.some(e=>e.type==='special'&&e.car===1));
 a.ok(rival.a*side>1.8);
 a.ok(Math.hypot(rival.vx,rival.vy)<45);
});
test('Surveyor saves Hairpin when lined up, recovering, on cooldown, or blocked',()=>{
 for(const [angle,options] of [[.02,{}],[hairpin,{recover:true}],[hairpin,{cooldown:1}],[-hairpin,{wall:true}]]){
  const {match}=setup(angle,options);
  a.ok(!match.events.some(e=>e.type==='special'&&e.car===1));
 }
});
test('The Surveyor actually uses the authored move in a normal Fossil Falls round',()=>{
 const s=W.create(3,'fossil','fossil-rival');
 let pivots=0;
 for(let tick=0;tick<1200&&!W.outcome(s);tick++){
  W.step(s,{},step);
  pivots+=s.events.filter(e=>e.car===1&&e.type==='special').length;
  s.events.length=0;
 }
 a.ok(pivots>0,'a real round should show the signature move, not only a synthetic pose');
});
