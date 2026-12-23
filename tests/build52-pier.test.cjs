'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const A=require('../dist/arenas.js'),S=require('../dist/shows.js'),W=require('../dist/world.js');

function pier(round=0){
 return W.create(0,'pier','classic','full',round);
}

test('pier has connected boardwalks, solid water and dry starting grids',()=>{
 for(let round=0;round<3;round++){
  const s=pier(round);
  assert.equal(s.mapName,'Blackwater Pier');
  for(const x of [-1300,1700,3450]){
   assert.equal(A.passable(s,{x,y:1300},{x,y:2640}),true,'boardwalk '+x);
   assert.ok(A.path(s,{x,y:1300},{x,y:2640}).length,'route '+x);
  }
  for(const x of [-2200,0,2500,4100]){
   assert.equal(A.passable(s,{x,y:1300},{x,y:2200}),false,'water '+x);
   assert.equal(A.passable(s,{x,y:2500},{x,y:2770}),true,'cross-pier '+x);
  }
  for(const c of s.cars)assert.equal(A.passable(s,c,c,18),true,'start '+[c.x,c.y]);
  assert.ok(s.structures.some(x=>x.mesh==='pierwheel'));
  assert.ok(s.structures.some(x=>x.mesh==='pierarcade'));
  assert.equal(s.pads.length,8);
  for(const q of [...s.pickups,...s.portals,...s.pads]){
   assert.ok(s.props.every(p=>A.boxDistance(q.x,q.y,p)>=34),'resource clearance '+[q.x,q.y,q.kind]);
   assert.ok(A.path(s,s.cars[0],q).length,'resource path '+[q.x,q.y,q.kind]);
  }
 }
});

test('rival routes cross the boardwalks instead of driving through the water',()=>{
 const s=pier(),from={x:-1300,y:1950},to={x:1700,y:1950};
 assert.equal(A.passable(s,from,to),false);
 const way=A.path(s,from,to);
 assert.ok(way.length>1);
 let prev=from;
 for(const point of way){
  assert.ok(A.passable(s,prev,point,18),JSON.stringify([prev,point]));
  prev=point;
 }
 assert.equal(way.at(-1),to);
});

test('boardwalk shutters can be broken for a direct route',()=>{
 const s=pier(),gates=s.props.filter(p=>p.feature==='shutter');
 assert.equal(gates.length,2);
 for(const p of gates){
  const before=s.pickups.length;
  W.hitProp(s,p,1000,1,0);
  assert.equal(p.broken,true,p.name);
  assert.equal(s.pickups.length,before+1,p.name);
 }
 assert.ok(A.path(s,{x:-1300,y:1260},{x:3450,y:2640}).length);
});

test('runaway wheel warns, marks the whole lane, moves and strikes once per cooldown',()=>{
 const s=pier(),p=s.cars[0],events=[],hits=[];
 s.shows=S.setup(12);s.shows.next=0;
 const api={event:(...a)=>{events.push(a);s.events.push({type:a[0]});},floor:()=>0,strike:(...a)=>hits.push(a),smash(){},fling(){}};
 S.step(s,1/60,api);
 const q=s.show;
 assert.equal(q.kind,'wheel');assert.equal(q.at-q.from,4.5);
 assert.equal(events[0][0],'showWarn');
 const marks=[];S.mark(s,(...a)=>marks.push(a));assert.ok(marks.length>10);
 p.x=q.x;p.y=q.y;S.step(s,1/60,api);assert.equal(hits.length,0);
 s.time=q.at;S.step(s,1/60,api);assert.equal(hits.length,1);
 assert.equal(events.some(e=>e[0]==='bowled'&&e[3]===0),true);
 S.step(s,1/60,api);assert.equal(hits.length,1);
 const start=q.x;s.time+=.1;S.step(s,.1,api);assert.notEqual(q.x,start);
 s.time=q.until;S.step(s,1/60,api);assert.equal(s.show,null);
 assert.equal(events.at(-1)[0],'showEnd');
});
