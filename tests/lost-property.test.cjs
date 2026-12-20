const {test}=require('node:test'),a=require('node:assert/strict'),W=require('../dist/world');
const last=i=>W.create(i,'mall','lost-property');
test('the mall finale sends its night tow operator with regular armor for every car',()=>{
 for(let i=0;i<4;i++){
  const s=last(i);a.equal(s.chapter,'lost-property');a.equal(s.cars.length,4);a.equal(s.cars[0].type,i);
  a.equal(s.cars[1].rivalName,'Calder Vale');a.equal(s.cars[1].type,1);a.equal(s.cars[1].hp,135);
  a.equal(new Set(s.cars.slice(1).map(c=>c.type)).size,3);
  a.equal(W.create(i).cars[1].rivalName,undefined);
 }
});
test('the marked target can break the line, and the truck cannot switch victims mid-lock',()=>{
 for(const escape of [null,'wall','range']){
  const s=last(0),[p,r,other]=s.cars;
  s.cars.length=3;s.props=[];s.pickups=[];
  Object.assign(p,{x:470,y:450});Object.assign(r,{x:620,y:450,a:Math.PI,cool:5});
  Object.assign(other,{x:930,y:450,cool:5});
  W.step(s,{},1/60);
  a.equal(r.tow?.id,0);a.equal(p.hp,p.maxHp);
  if(escape==='wall')s.props.push({x:520,y:390,w:44,h:125,kind:'wall'});
  if(escape==='range')p.x=220;
  Object.assign(other,{x:692,y:450});
  const hits=[];
  for(let i=0;i<48;i++)W.step(s,{},1/60,e=>{if(e.by===1&&e.kind==='special')hits.push(e.target);});
  a.deepEqual(hits,escape?[]:[0]);a.equal(r.tow,null);
 }
});
