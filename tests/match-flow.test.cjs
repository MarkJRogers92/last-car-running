const {test}=require('node:test'),a=require('node:assert/strict'),W=require('../dist/world');
test('every vehicle start produces a contested finish without waiting for overtime at 60 Hz',()=>{
 for(let i=0;i<3;i++){let s=W.create(i);while(s.time<120&&!W.outcome(s))W.step(s,{},1/60);
 a.ok(W.outcome(s),'stalled in '+W.GARAGE[i].name);a.ok(s.events.some(e=>e.type==='wreck'));}
});
test('ram damage and credit follow the striking car, not its slot',()=>{
 function run(striker){const s=W.create(0);s.props=[];s.pickups=[];for(const c of s.cars){c.hp=0;}
 for(const c of s.cars.slice(0,2)){Object.assign(c,{spec:W.GARAGE[0],a:0,hp:90,maxHp:92,x:c.id===striker?700:735,y:465,vx:c.id===striker?275:0,vy:0,cool:10,alt:10});}
 W.step(s,{},.00001);return [90-s.cars[striker].hp,90-s.cars[1-striker].hp,s.events.find(e=>e.type==='ram').car];}
 const x=run(0),y=run(1);a.ok(x[1]>2*x[0]&&y[1]>2*y[0]);a.ok(Math.abs(x[0]-y[0])<.05&&Math.abs(x[1]-y[1])<.05);a.equal(x[2],0);a.equal(y[2],1);
});
test('glancing along the outer edge does not deal repeated crash damage',()=>{
 const s=W.create();s.props=[];s.pickups=[];for(const c of s.cars.slice(1))c.hp=0;
 const p=s.cars[0];Object.assign(p,{x:650,y:22,a:0,vx:310,vy:-1});for(let i=0;i<50;i++)W.step(s,{gas:1},1/60);
 a.equal(p.hp,p.maxHp);a.ok(p.x>800);
});
