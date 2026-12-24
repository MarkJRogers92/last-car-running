#!/usr/bin/env node
'use strict';
// Inspect the exact 11 shipped Build 82 packs, including decoded mesh bounds,
// axle and lamp placement, and all per-car side-panel damage anchors.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const dist=path.resolve(__dirname,'../dist');
function model(i){const cars=[];vm.runInNewContext(fs.readFileSync(path.join(dist,`car-${i}.js`),'utf8'),{window:{LCRCars:cars}});return cars[i];}
function inspect(){
 const profiles=[[-9,9,8,17.5],[5,19,10,24],[0,15,11,26],[-7,9,8,17],[-4,8,7,16.5],[16,24,13,20],[4.5,18.5,8,19.2],[-6.5,9,9,21],[-8.5,9.2,9.3,17.4],[-13,17,9,18],[-13,13,10,29]],out=[];
 for(let i=0;i<11;i++){
  const c=model(i),issues=[];if(!c)throw Error(`car ${i}: missing shipped model`);
  const vertices=Buffer.from(c.body[0],'base64'),indices=Buffer.from(c.body[1],'base64');
  if(vertices.length%12||indices.length%2)issues.push('malformed packed geometry');
  const box=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];
  for(let p=0;p+11<vertices.length;p+=12)for(let a=0;a<3;a++){const n=vertices.readInt16LE(p+a*2)/400;box[a]=Math.min(box[a],n);box[a+3]=Math.max(box[a+3],n);}
  const [back,front,sill,belt]=profiles[i],W=Math.max(Math.abs(c.lo[1]),Math.abs(c.hi[1]));
  const sideSpan=front-back,sideCenter=(front+back)/2;
  for(const [name,v] of [['lo',c.lo],['hi',c.hi],['axles',c.axles],['head',c.head],['tail',c.tail]])if(!v||!v.every(Number.isFinite))issues.push(`${name} metadata has non-finite coordinates`);
  if(!indices.length||vertices.length<120)issues.push('body mesh is empty');
  if(box[0]<c.lo[0]-2||box[3]>c.hi[0]+2||box[1]<c.lo[1]-2||box[4]>c.hi[1]+2)issues.push('decoded body extends beyond declared fit bounds');
  if(!(front>back&&sill>=4&&belt>sill&&belt<Math.min(c.hi[2],38)))issues.push('door damage anchor misses side body profile');
  if(Math.abs(sideCenter)>Math.max(24,Math.abs(c.lo[0])*.65)||sideSpan<Math.min(7,Math.abs(c.lo[0])*.18))issues.push('side damage anchor lacks useful longitudinal coverage');
  for(const [name,pt] of [['head',c.head],['tail',c.tail]])if(Math.abs(pt[0])>Math.max(Math.abs(c.lo[0]),Math.abs(c.hi[0]))+8||Math.abs(pt[1])>W+2||pt[2]<0||pt[2]>c.hi[2]+8)issues.push(`${name} lamp anchor is outside vehicle fit`);
  if(c.axles.length!==3||Math.abs(c.axles[0])>Math.abs(c.lo[0])+5||Math.abs(c.axles[1])>Math.abs(c.hi[0])+5||c.axles[2]<6||c.axles[2]>24)issues.push('wheel or hardware damage anchor is out of fit');
  out.push({type:i,bytes:vertices.length,triangles:indices.length/6,bounds:box.map(n=>+n.toFixed(2)),door:{back,front,sill,belt},head:c.head,tail:c.tail,issues});
 }
 return out;
}
if(require.main===module){const report=inspect();if(process.argv.includes('--json'))console.log(JSON.stringify(report,null,2));else{console.log('Build 82 shipped vehicle geometry and damage-anchor fit');for(const r of report)console.log(`${String(r.type).padStart(2,'0')}  ${r.triangles} tris  door ${r.door.back}..${r.door.front}  ${r.issues.length?'FAIL '+r.issues.join('; '):'OK'}`);}if(report.some(r=>r.issues.length))process.exitCode=1;}
module.exports={inspect};
