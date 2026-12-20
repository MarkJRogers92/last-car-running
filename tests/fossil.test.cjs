const {test}=require('node:test'), assert=require('node:assert/strict'),W=require('../dist/world.js');
const dt=1/60;
const tick=(s,n,input={})=>{for(let i=0;i<n;i++)W.step(s,input,dt);};
test('new arena is opt-in; every spawn sits clear of a collider',()=>{
 assert.equal(W.create().arena,undefined);
 assert.equal(W.create(0,'fossil').arena,'fossil');
 for(const c of W.create(0,'fossil').cars)for(const p of W.create(0,'fossil').props){
  const dx=c.x-Math.max(p.x,Math.min(c.x,p.x+p.w)),dy=c.y-Math.max(p.y,Math.min(c.y,p.y+p.h));
  assert.ok(dx*dx+dy*dy>19*19);
 }
});
test('standing shortcut blocks a crawl, a full-speed run breaks and clears it',()=>{
 const s=W.create(1,'fossil');s.cars.length=1;
 const c=s.cars[0],g=s.props.find(p=>p.feature==='shop-door');
 Object.assign(c,{x:460,y:455,a:0});tick(s,85,{gas:.11});
 assert.equal(g.broken,false);assert.ok(c.x<g.x);
 Object.assign(c,{x:287,y:455,a:0,vx:0,vy:0});tick(s,100,{gas:1,boost:true});
 assert.ok(g.broken);assert.ok(c.x>g.x+g.w);assert.equal(s.events.filter(e=>e.type==='route').length,1);
});
test('the loop yields a contested match for all three player starts',()=>{
 for(let i=0;i<3;i++){
  const s=W.create(i,'fossil');let n=0;
  while(!W.outcome(s)&&n++<60*75)W.step(s,{},dt);
  assert.ok(W.outcome(s),'no result for chassis '+i);
 }
});
test('straight charge across the shortcut cannot strand a rival on the volcano shoulder',()=>{
 for(let choice=0;choice<3;choice++){
  const s=W.create(choice,'fossil'),input={gas:1,fire:true,boost:true};
  let n=0;
  while(!W.outcome(s)&&n++<60*75)W.step(s,input,dt);
  assert.ok(s.props.find(p=>p.feature==='shop-door').broken);
  assert.ok(W.outcome(s),'no result for chassis '+choice);
 }
});
