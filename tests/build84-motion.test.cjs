'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {setup}=require('./game-harness.cjs');

test('intermediate frames move the escort and carrier together without changing the world',()=>{
 const h=setup({render:true});h.id('convoy').click();
 h.run(`const escortCar=state.cars[0],truck=state.convoy.target;
  Object.assign(escortCar,{x:15,y:75,a:Math.PI-.04,z:12,roadZ:10,vx:150,vy:18});
  Object.assign(truck,{x:80,y:75,a:0});rememberMotion(state);
  escortCar.vx-=10;escortCar.vy+=8;escortCar.x+=4;escortCar.y+=6;escortCar.z+=2;escortCar.roadZ+=1;escortCar.a=-Math.PI+.04;
  truck.x+=3;truck.a+=.2;state.time+=1/60;
  const frozen=JSON.stringify(state),half=motionFrame(state,.5),visibleCar=half.cars[0]`);
 assert.equal(h.run('visibleCar.x'),17);assert.equal(h.run('visibleCar.y'),78);
 assert.equal(h.run('visibleCar.z'),13);assert.equal(h.run('visibleCar.roadZ'),10.5);
 assert.equal(h.run('visibleCar.vx'),145);assert.equal(h.run('visibleCar.vy'),22);
 assert.equal(h.run('half.convoy.target.x'),81.5);
 assert.ok(h.run('Math.abs(visibleCar.a-Math.PI)<1e-7'));
 assert.ok(h.run('half.roads===state.roads&&half.convoy.team===state.convoy.team'));
 assert.ok(h.run('motionFrame(state,.75)===half&&half.cars[0]===visibleCar'));
 assert.ok(h.run('JSON.stringify(state)===frozen'));
 h.run('motionFrame(state,1);motionFrame(state,.1)');
 assert.ok(h.run('half.time===state.time&&visibleCar.x===escortCar.x'),'hit stop cannot rewind a rendered frame');
 h.run('delete state.convoy;motionFrame(state,1)');
 assert.ok(h.run('!half.convoy'),'a finished objective cannot be left on the render copy');
});
test('warps, respawns, deck changes and sudden spins snap to the new pose',()=>{
 const h=setup();h.id('explore').click();
 h.run('const driver=state.cars[0];driver.a=0');
 for(const change of ['driver.x+=300','driver.deck=2','driver.hp=0','driver.hp=90','driver.a+=Math.PI']){
  h.run('rememberMotion(state);state.time+=1/60;driver.y+=4;'+change);
  assert.ok(h.run('motionFrame(state,.25).cars[0].y===driver.y'),change);
 }
});
test('120 and 144 Hz draws fill the gaps between 60 Hz ticks and leave travel unchanged',()=>{
 function sample(hz){
  const h=setup({render:true});h.id('explore').click();h.key('w');h.go(5);
  h.run(`const samples=[],driver=state.cars[0];last=0;acc=0;intro=0;
   Object.assign(driver,{x:-1200,y:465,vx:220,vy:0,a:0});
   window.LCR3D.draw=(_,s)=>{samples.push([s.time,s.cars[0].x,driver.x]);return {heading:0}};
   for(let i=1;i<=${hz};i++)frame(i*1000/${hz}+.01);`);
  return JSON.parse(h.run('JSON.stringify({samples:samples.slice(12),x:driver.x,t:state.time})'));
 }
 const base=sample(60);
 for(const hz of [120,144]){
  const {samples,x,t}=sample(hz);
  assert.equal(t,base.t);assert.equal(x,base.x);
  assert.ok(samples.some(([,,world],i)=>i&&samples[i-1][2]===world));
  for(let i=1;i<samples.length;i++){
   assert.ok(samples[i][0]>samples[i-1][0]);
   assert.ok(samples[i][1]>samples[i-1][1]);
  }
 }
});
test('a controller drift press between ticks is consumed once and menu presses stay out',()=>{
 const pad={index:0,axes:[0,0],buttons:Array.from({length:16},()=>({pressed:false,value:0})),mapping:'standard',connected:true};
 const h=setup({pad}),press=down=>{Object.assign(pad.buttons[2],{pressed:down,value:Number(down)});h.run('input()');};
 // The garage uses this button for map size. Return to the full map.
 for(let i=0;i<2;i++){press(true);press(false);assert.equal(h.run('tapDrift'),false);}
 h.id('explore').click();h.key('w');h.go(32);h.key('d');
 press(true);press(false);assert.equal(h.run('tapDrift'),true);
 h.go();assert.equal(h.run('tapDrift'),false);assert.ok(h.run('state.cars[0].flick>0'));
});
