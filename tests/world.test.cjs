const {test}=require('node:test'), a=require('node:assert/strict'), W=require('../dist/world.js');
test('four living competitors at start, four distinct handling profiles',()=>{
 const s=W.create(0); a.equal(s.cars.filter(c=>c.hp>0).length,4); a.equal(new Set(W.GARAGE.map(x=>x.turn)).size,W.GARAGE.length); a.equal(new Set(W.GARAGE.map(x=>x.mass)).size,W.GARAGE.length);
});
test('shutter opens without repeat drops; between rounds it resets',()=>{
 const s=W.create(0);const p=s.props.find(p=>p.kind==='gate'); W.hitProp(s,p,999,0,0); a.equal(p.broken,true);
 const box=s.props.find(p=>p.drop==='repair');let n=s.pickups.length; W.hitProp(s,box,999,0,0); a.equal(s.pickups.length,n+1); W.hitProp(s,box,999,0,0);a.equal(s.pickups.length,n+1);
 a.equal(W.create(0).props.find(p=>p.kind==='gate').broken,false);
});
test('repairs clamp and combat determines the winner',()=>{
 const s=W.create(0),p=s.cars[0]; W.damage(s,p,12); W.pickup(p,'repair'); a.equal(p.hp,p.maxHp);
 a.equal(W.outcome(s),null); for(const c of s.cars.slice(1)) W.damage(s,c,999);
 a.equal(W.outcome(s),'win');
});
test('player elimination loses, while scuffs do not alter steering stats',()=>{
 const s=W.create(0),p=s.cars[0],turn=p.spec.turn; W.damage(s,p,30); a.equal(p.spec.turn,turn); W.damage(s,p,900);a.equal(W.outcome(s),'loss');
});
test('world remains finite under prolonged bot and player activity',()=>{
 const s=W.create(0); for(let i=0;i<3200&&!W.outcome(s);i++) W.step(s,{gas:i%290<230?1:-1,steer:Math.sin(i/60),fire:true,boost:i%70<32},1/60);
 for(const c of s.cars) {a.ok(Number.isFinite(c.x+c.y+c.hp));a.ok(c.x>=0&&c.x<=W.WIDTH&&c.y>=0&&c.y<=W.HEIGHT);}
});
