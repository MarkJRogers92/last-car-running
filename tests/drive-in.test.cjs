const {test}=require('node:test'),a=require('node:assert/strict'),W=require('../dist/world');
const lot=(i=0)=>W.create(i,'drivein'),step=(s,q={},n=1)=>{while(n--)W.step(s,q,1/60);};
const screen=s=>s.props.find(p=>p.feature==='screen-door');
test('four cars, an offset projection booth and a named van for every pick',()=>{
 for(let i=0;i<4;i++){
  const s=lot(i);a.equal(s.arena,'drivein');a.equal(s.cars.length,4);a.equal(s.cars[0].type,i);
  a.equal(s.cars[1].rivalName,'June Static');a.equal(s.cars[1].type,2);
  a.equal(new Set(s.cars.slice(1).map(c=>c.type)).size,3);
  a.ok(s.props.find(p=>p.feature==='projector'));
  for(const c of s.cars)for(const p of s.props)a.ok(Math.hypot(c.x-Math.max(p.x,Math.min(c.x,p.x+p.w)),c.y-Math.max(p.y,Math.min(c.y,p.y+p.h)))>19);
 }
});
test('a slow car stops at the movie screen, breaking it opens a straight boost refill just once',()=>{
 const s=lot(),g=screen(s),p=s.cars[0];s.cars.length=1;
 Object.assign(p,{x:g.x-50,y:465});step(s,{gas:.1},140);
 a.ok(p.x<g.x&&!g.broken);a.equal(s.pickups.some(b=>b.kind==='boost'),false);
 Object.assign(p,{x:540,y:465,vx:0,vy:0});step(s,{gas:1,boost:true},75);
 a.ok(g.broken&&p.x>g.x+g.w);a.ok(p.boost>85);
 a.equal(s.events.filter(e=>e.type==='boost').length,1);
 W.hitProp(s,g,99,0,0);a.equal(s.pickups.filter(b=>b.kind==='boost').length,1);
 a.equal(screen(lot()).broken,false);
});
test('both outside lanes bypass an intact screen',()=>{
 for(const y of [80,850]){
  const s=lot(2);s.cars.length=1;Object.assign(s.cars[0],{x:525,y});step(s,{gas:1},160);
  a.ok(s.cars[0].x>1100&&!screen(s).broken);
 }
});
test('the projectionist leaves a live decoy in pursuit, then has to recharge',()=>{
 const s=lot(),[p,r]=s.cars;p.x=r.x-145;p.y=r.y;step(s);
 a.equal(s.mines.length,1);a.ok(s.mines[0].x<r.x&&r.alt>6);
 step(s,{},35);a.equal(s.events.filter(e=>e.type==='special'&&e.car===1).length,1);
});
test('drive-in AI contests all four starts without overtime',()=>{
 for(let i=0;i<4;i++)for(const input of [{},{gas:1,fire:true,boost:true}]){
  const s=lot(i);while(!W.outcome(s)&&s.time<75)step(s,input);
  a.ok(W.outcome(s),'stalled: '+i+' '+JSON.stringify(input));
 }
});
