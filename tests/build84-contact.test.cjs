'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {W,source}=require('./game-harness.cjs');

function contact(){
 const win={LCRCars:[{axles:[-18.8,22.71,13.67],lo:[-32.89,-16.98,4.45],hi:[34.01,16.98,25.37]}],LCRProps:{roadGap:(_s,_x,y)=>Math.abs(y)-30,PAVED:{mall:46}},LCRStreets:{bays:()=>[{x:800,y:90,w:100,h:100}]}};
 const api=source('scene3d.js').replace('root.LCR3D={draw};','root.LCR3D={draw,roadMotion,skidMap,chassis,camera:()=>cam,blastGain};');
 vm.runInNewContext(api,{window:win});
 const c={id:0,x:10,y:0,vx:300,vy:0,a:0,z:0,deck:-1,roadZ:0,hp:90,maxHp:90,type:0};
 const s={cars:[c],roads:[{}],arena:'mall',time:0};
 const step=(fields={},calm=false)=>{
  s.time+=1/60;Object.assign(c,fields);
  const before=JSON.stringify(s);win.LCR3D.roadMotion(s,false,calm);
  assert.equal(JSON.stringify(s),before);
  return win.LCR3D.chassis.get(c);
 };
 step();
 return {c,s,step,api:win.LCR3D};
}
test('one axle path stays on the road and never spans a landing, deck change or warp',()=>{
 const {step,s,c,api}=contact();
 const marks=api.skidMap.get(s);
 step({x:16,vy:120,z:10,roadZ:10,deck:1});step({x:22,z:12,roadZ:12});
 assert.equal(marks.length,1);const [{a,b}]=marks;
 assert.equal(a.W,13.67);assert.equal(a.x,16-18.8);
 assert.equal(a.z,10.29);assert.equal(b.z,12.29);
 step({x:28,deck:-1,roadZ:0,z:0});step({x:34,flight:.2,z:12});
 step({x:46,flight:0,z:0});step({x:410});step({x:415});
 assert.equal(marks.length,1);
 for(let i=0;i<180;i++)step({x:c.x+5});
 assert.equal(marks.length,128);
 s.time+=8.1;step();assert.equal(marks.length,0);
});
test('loose shoulders dirty the car, wet pavement rinses it, decks and parking stay paved',()=>{
 const {c,step}=contact();
 assert.equal(step({x:15}).surface,'wet');
 for(let i=0;i<35;i++)step({x:c.x+5,y:100});
 const dust=step({x:c.x+5});assert.equal(dust.surface,'dirt');
 assert.ok(dust.dirt>.14&&dust.dirt<.18);
 const grime=dust.dirt;
 assert.equal(step({deck:1}).surface,'wet');
 for(let i=0;i<60;i++)step({x:c.x+5,y:0,deck:-1});
 assert.ok(dust.dirt<grime);
 step({x:850,y:100});assert.equal(step().surface,'wet');
 assert.equal(step({flight:.1,z:2}).wake,null);
 step({hp:0});assert.equal(step({hp:90}).dirt,0);
});
test('hard landings compress further and lateral hits push against the impact, then settle',()=>{
 function compression(z){
  const {step}=contact();step({z});step({z:.5});const m=step({z:0});return m.heave+m.bob;
 }
 assert.ok(compression(8)<compression(1)-1);
 for(const side of [-1,1]){
  const {step}=contact(),m=step({vy:side*160,hit:.15});
  assert.ok(m.kickY*side<0);assert.ok(Math.abs(m.kickY)<=2.5);assert.equal(Math.abs(m.kickX),0);
  for(let i=0;i<23;i++)step({hit:0});
  assert.equal(m.kickY,0);
  step({vy:0,hit:.15},true);assert.equal(m.kickY,0);
 }
});
test('chase looks through a bend, settles after a hit and limits close glare on phones',()=>{
 const {api}=contact(),s=W.create(),p=s.cars[0];
 const g=new Proxy({},{get:(_o,k)=>String(k).startsWith('create')?()=>({addColorStop(){}}):()=>{}});
 const draw=(turn,options={})=>{
  p.a+=turn;p.vx=300*Math.cos(p.a);p.vy=300*Math.sin(p.a);s.time+=1/60;
  api.draw(g,s,{w:960,h:600,dt:1/60,mode:'playing',...options});
  return api.camera().look;
 };
 draw(0);for(let i=0;i<7;i++)draw(.04);
 const bend=draw(.04);assert.ok(bend>.05&&bend<=.12);
 p.hit=.15;for(let i=0;i<6;i++)draw(0);
 assert.ok(api.camera().look<bend*.2);
 const desktop=api.blastGain(p.x,p.y);
 const flashes=[24,59,89].map(dx=>({type:'blast',x:p.x+dx,y:p.y,z:16,color:'#ff9630',time:s.time,life:.72}));
 draw(0,{flashes});const crowded=api.blastGain(p.x,p.y);
 assert.ok(crowded<desktop&&crowded>0);
 s.time+=1.42;draw(0);assert.equal(api.blastGain(p.x,p.y),desktop);
 draw(0,{w:390,h:752});assert.ok(api.blastGain(p.x,p.y)<desktop);
 assert.equal(api.blastGain(p.x+300,p.y),1);
 assert.equal(draw(.04,{calm:true}),0);assert.equal(draw(.04,{reduce:true}),0);
 assert.equal(draw(.04,{photo:true}),0);
});
test('marks follow the cross slope when the car slides sideways up a bridge',()=>{
 const {step,s,api}=contact();
 s.bridges=[{x:0,y:100,vertical:true,reach:160,half:60,rise:20}];
 step({x:15,y:0,z:12,roadZ:12,deck:0,vy:120});step({x:21,y:0});
 const [mark]=api.skidMap.get(s);
 assert.equal(mark.a.bank,.2);
 assert.ok(mark.b.z+mark.b.W*mark.b.bank>14);
 assert.ok(mark.b.z-mark.b.W*mark.b.bank<10);
 step({x:27,roadZ:20,z:20});
 assert.equal(api.skidMap.get(s).at(-1).b.bank,0);
});
