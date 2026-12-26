'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const Motion=require('../dist/motion.js');
const make=()=>({time:1,cars:[{id:0,type:0,x:11,y:12,z:0,a:Math.PI-.1,hp:110,airPitch:0}],shots:[{x:2,y:3,z:4}],props:[{}]});
test('120Hz samples move between ticks, track the short arc and never overwrite physics',()=>{
 const s=make(),m=Motion.create();m.capture(s);
 Object.assign(s.cars[0],{x:15,y:20,a:-Math.PI+.1,airPitch:.2});s.shots[0].x=10;s.time+=1/60;
 const before=JSON.stringify(s),q=m.view(s,.5);
 assert.equal(q.cars[0].x,13);assert.equal(q.cars[0].y,16);assert.ok(Math.abs(Math.cos(q.cars[0].a)+1)<1e-6);
 assert.equal(q.shots[0].x,6);assert.equal(q.props,s.props);assert.equal(q.cars[0].airPitch,.1);
 assert.equal(q,m.view(s,.75));assert.equal(q.cars[0].x,14);assert.equal(JSON.stringify(s),before);
 const p=q.cars[0];m.capture(s);s.cars[0].x=19;s.time+=1/60;assert.equal(m.view(s,.5).cars[0],p);assert.equal(p.x,17);
});
test('respawn, portal, projectile replacement and changing scenes snap cleanly',()=>{
 const s=make(),m=Motion.create();m.capture(s);
 s.cars[0].x+=1200;s.shots[0]={x:5,y:6,z:7};s.time+=1/60;
 const q=m.view(s,.2);assert.equal(q.cars[0].x,1211);assert.equal(q.shots[0].x,5);
 m.capture(s);s.cars[0]={...s.cars[0],x:1218};s.time+=1/60;
 assert.equal(m.view(s,0).cars[0].x,1218);
 const r=make();assert.equal(m.view(r,0).cars[0].x,11);
});
