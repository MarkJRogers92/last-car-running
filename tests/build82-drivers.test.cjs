'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {W,setup}=require('./game-harness.cjs'),S=require('../dist/sprint.js');
const {sweep}=require('../tools/driving82.cjs');

test('delayed keyboard driver completes all 132 car and course pairings, including reverse',()=>{
 const runs=sweep();
 assert.equal(runs.length,W.ARENAS.length*2*W.GARAGE.length);
 assert.deepEqual(runs.filter(q=>q.gates!==6),[]);
});

test('shutter guidance responds to approach speed, alignment, obstruction and deck',()=>{
 const s=W.create(0,'pier','explore','full'),p=s.cars[0],q=s.props.find(q=>q.feature==='shutter');
 const x=q.x+q.w/2,y=q.y+q.h/2,dx=q.across?0:1,dy=q.across?1:0,g={x:x+dx*230,y:y+dy*230};
 Object.assign(p,{x:x-dx*80,y:y-dy*80,vx:dx*180,vy:dy*180,deck:-1});
 const at=S.approach(s,p,g);assert.equal(at.q,q);assert.ok(at.clear);
 p.x+=dy*88;p.y+=dx*88;p.stuck=.5;
 assert.equal(S.approach(s,p,g).clear,false);
 assert.equal(S.approach(s,p,g).stuck,true);
 p.deck=0;assert.equal(S.approach(s,p,g),null);
 p.deck=-1;q.broken=true;assert.equal(S.approach(s,p,g),null);
});
test('a slow shutter approach never recommends a gun during an unarmed sprint',()=>{
 const {go,id,run,key}=setup();
 go();id('sprint').click();key('w');go(2);
 run("state.events.push({type:'shutterHint',car:0,x:0,y:0})");go();
 assert.match(id('toast').textContent,/RAM THE CENTER AT 50 MPH/);
 assert.doesNotMatch(id('toast').textContent,/SHOOT/);
});
