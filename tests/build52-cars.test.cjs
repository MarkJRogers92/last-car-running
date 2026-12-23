'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync(require.resolve('../dist/car-meshes.js'),'utf8'),ctx={window:{}};
vm.runInNewContext(src,ctx);
const cars=ctx.window.LCRCars;

test('the two new cars have distinct, complete indexed models and valid texture coordinates',()=>{
 assert.equal(cars.length,8);
 for(const [i,car] of cars.slice(6).entries()){
  assert.ok(car.radius>=6.5&&car.radius<=8);
  assert.ok(car.width>=6&&car.width<=9);
  assert.ok(car.axles[0]<-15&&car.axles[1]>15&&car.axles[2]>10);
  assert.ok(car.hi[0]-car.lo[0]<82&&car.hi[1]-car.lo[1]<46);
  assert.ok(car.hi[2]>26&&car.hi[2]<34);
  const [vertices,indices,count]=car.body,raw=Buffer.from(vertices,'base64'),idx=Buffer.from(indices,'base64');
  assert.equal(raw.length%12,0);assert.equal(idx.length,count*2);assert.equal(count%3,0);
  assert.ok(count>=1500&&count<9500*3);
  let used=new Set();
  for(let p=0;p<idx.length;p+=2){
   const n=idx.readUInt16LE(p);assert.ok(n<raw.length/12);used.add(n);
  }
  assert.ok(used.size>500);
  const swatches=new Set();
  for(let p=0;p<raw.length;p+=12){
   const xyz=[0,2,4].map(k=>raw.readInt16LE(p+k)/400);
   assert.ok(xyz.every((n,k)=>n>=car.lo[k]-.02&&n<=car.hi[k]+.02));
   swatches.add(raw.readUInt16LE(p+8)+','+raw.readUInt16LE(p+10));
  }
  assert.ok(swatches.size>100,'model includes multiple surface orientations');
  // Like the other six, surface normals are a JPEG so their channels keep full detail.
  assert.match(car.normal,/^data:image\/jpeg;base64,\/9j\//);
  for(const kind of ['color','mask']){
   assert.match(car[kind],/^data:image\/webp;base64,/);
   const b=Buffer.from(car[kind].split(',')[1],'base64');
   assert.equal(b.toString('ascii',0,4),'RIFF');assert.equal(b.toString('ascii',8,12),'WEBP');
  }
  // Hotwire's lamps stand beside its pointed grille, a little behind the very front.
  assert.ok(car.plate[0]<car.lo[0]+1&&car.head[0]>car.hi[0]-4);
 }
 assert.notEqual(cars[6].body[0],cars[7].body[0]);
});

test('garage strip has eight equal rows',()=>{
 const b=fs.readFileSync(require.resolve('../dist/garage-lineup.webp'));
 assert.equal(b.toString('ascii',12,16),'VP8X');
 assert.equal(b.readUIntLE(24,3)+1,360);
 assert.equal(b.readUIntLE(27,3)+1,720);
});
