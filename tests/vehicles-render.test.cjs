'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const dist=path.resolve(__dirname,'../dist');
const source=name=>fs.readFileSync(path.join(dist,name),'utf8');
const array=(file,name)=>Function('return '+(source(file).match(new RegExp('const '+name+'=(\\[[^;]+\\]);'))?.[1]||'null'))();

test('the three new car packs are available to the renderer at their versioned URLs',()=>{
 const src=source('roadgl.js');
 assert.match(src,/const carFiles=\[60,60,60,60,60,60,60,60,73,73,73\]/);
 assert.match(src,/i-firstPlate<11/);
 assert.match(src,/TAXI-87/);assert.match(src,/LAST STOP/);
 const files=src.match(/const carFiles=\[([^\]]+)\]/)?.[1].split(',').map(Number);
 assert.deepEqual(files,[60,60,60,60,60,60,60,60,73,73,73]);
});

test('all new cars have full damage geometry, distinct paint and door profiles',()=>{
 const dents=array('scene3d.js','DENTS'),doors=array('scene3d.js','DOORS'),paints=array('scene3d.js','paintwork'),bars=array('scene3d.js','looseBar');
 assert.equal(dents.length,11);assert.equal(doors.length,11);assert.equal(paints.length,11);assert.equal(bars.length,11);
 assert.ok(dents.slice(8).every(q=>q.length===7&&q.every(Number.isFinite)));
 assert.ok(doors.slice(8).every(q=>q.length===4&&q.every(Number.isFinite)));
 assert.deepEqual(paints.slice(8),['#edc647','#f24698','#d91c34']);
});

test('special hardware lights follow their live state and the bus paints its placed stop line',()=>{
 const src=source('scene3d.js');
 for(const field of ['fareCharge','fareRush','tiltWindow','stopPaddle'])assert.match(src,new RegExp('c\\.'+field));
 assert.match(src,/if\(s\.stopLines\)for\(const line of s\.stopLines\)/);
 assert.match(src,/line\.x1/);assert.match(src,/line\.deck/);assert.match(src,/line\.life/);
 assert.match(src,/fare\)\{/);assert.match(src,/tilt&&c\.hp>0/);assert.match(src,/bus\)\{/);
 assert.match(src,/info\?\.axles/);assert.match(src,/info\?\.hi/);
});

test('all model pack metadata has usable body, wheels, and custom plate transforms',()=>{
 const files=[8,9,10].map(i=>source('car-'+i+'.js'));
 for(const [i,text] of files.entries()){
  const cars=[];vm.runInNewContext(text,{window:{LCRCars:cars}});
  const car=cars[i+8];
  assert.ok(car,'car '+(i+8));
  assert.ok(car.body&&car.wheel);
  assert.equal(car.axles.length,3);assert.ok(car.axles.every(Number.isFinite));
  assert.equal(car.plate.length,3);assert.ok(car.plate.every(Number.isFinite));
  assert.ok(car.hi[0]>Math.abs(car.lo[0])*.85);
  assert.ok(car.width>5&&car.radius>6);
 }
});

test('only complete triangles on the driver side of Detention move with the stop paddle',()=>{
 const cars=[];vm.runInNewContext(source('car-10.js'),{window:{LCRCars:cars}});
 const [vertices,indices]=cars[10].body,v=Buffer.from(vertices,'base64'),idx=Buffer.from(indices,'base64');
 let moving=0;
 for(let k=0;k<idx.length;k+=6){
  const corners=[0,2,4].map(j=>12*idx.readUInt16LE(k+j));
  const flags=corners.map(j=>v.readInt16LE(j+6));
  assert.equal(new Set(flags).size,1);
  if(!flags[0])continue;
  moving++;for(const j of corners)assert.ok(v.readInt16LE(j+2)/400< -16);
 }
 assert.ok(moving>10&&moving<160);
});
