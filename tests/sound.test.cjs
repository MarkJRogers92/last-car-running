'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {create}=require('../dist/sound.js');
function fake(){
 const trace=[];const param=(id)=>({value:0,setValueAtTime(v){trace.push([id,'set',v])},setTargetAtTime(v){trace.push([id,'target',v])},exponentialRampToValueAtTime(v){trace.push([id,'ramp',v])},cancelScheduledValues(){}});
 let count=0,instance;class Context{
  constructor(){instance=this;count++;this.currentTime=1;this.state='running';this.destination={}}
  createGain(){return {gain:param('gain'),connect(){}}}
  createOscillator(){return {frequency:param('hz'),connect(){},start(){trace.push(['start'])},stop(){trace.push(['stop'])}}}
  resume(){return Promise.resolve()}
 }
 return {Context,trace,count:()=>count,tick:()=>{instance.currentTime+=.05}};
}
test('sound stays silent and allocates no audio before explicit opt-in',()=>{const f=fake(),s=create(f.Context);s.engine(310,true,0);s.effect('fire');assert.equal(f.count(),0);assert.equal(s.enabled,false);assert.deepEqual(f.trace,[]);});
test('one engine voice follows speed and falls silent on pause/mute',async()=>{const f=fake(),s=create(f.Context);assert.equal(await s.toggle(),true);s.engine(0,true,0);f.tick();s.engine(285,true,0);s.engine(285,false,0);assert.equal(f.count(),1);assert.equal(f.trace.filter(x=>x[0]==='start').length,1);assert.ok(f.trace.some(x=>x[0]==='hz'&&x[1]==='target'&&x[2]>60));assert.equal(f.trace.filter(x=>x[0]==='gain'&&x[1]==='target').at(-1)[2],0);assert.equal(await s.toggle(),false);s.effect('fire');assert.equal(f.trace.filter(x=>x[0]==='start').length,1);});
test('rejected audio unlock leaves the toggle off',async()=>{class C extends fake().Context{resume(){return Promise.reject(new Error('not permitted'))}}const s=create(C);assert.equal(await s.toggle(),false);assert.equal(s.enabled,false);});
test('every selectable vehicle can drive with sound enabled',async()=>{
 const {GARAGE}=require('../dist/world.js'),f=fake(),audio=create(f.Context);
 await audio.toggle();
 for(const [type,car] of GARAGE.entries()){
  f.tick();audio.engine(car.max,true,type,true);
  const hz=f.trace.filter(([id,action])=>id==='hz'&&action==='target').at(-1)[2];
  assert.ok(Number.isFinite(hz)&&hz>0,car.name);
 }
});
