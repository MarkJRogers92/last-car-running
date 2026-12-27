'use strict';
// Build 61: True Colours — looks at every piece of street furniture from all round, as a player would.
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {source,W}=require('./game-harness.cjs');
globalThis.LCRArenas??=require('../dist/arenas.js');globalThis.LCRHills??=require('../dist/hills.js');
const P=require('../dist/props.js');
const packs=['prop-models.js','yard-models.js'].map(f=>{const w={};vm.runInNewContext(source(f),{window:w});return Object.values(w)[0];});
const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];

function faces(m){
 const [rows,order,n]=m.lod[0],r=Buffer.from(rows,'base64'),o=Buffer.from(order,'base64'),out=[];
 const corner=i=>{
  let x=r.readInt8(i*12+6)/127,y=r.readInt8(i*12+7)/127;const z=1-Math.abs(x)-Math.abs(y),under=Math.max(-z,0);
  x+=x<0?under:-under;y+=y<0?under:-under;const l=Math.hypot(x,y,z);
  return {p:[0,1,2].map(k=>r.readInt16LE(i*12+k*2)*m.unit),n:[x/l,y/l,z/l],color:Math.floor(r.readUInt16LE(i*12+8)/65535*16)+16*Math.floor(r.readUInt16LE(i*12+10)/65535*8)};
 };
 for(let i=0;i<n;i+=3){const c=[0,1,2].map(k=>corner(o.readUInt16LE((i+k)*2)));out.push({p:c.map(q=>q.p),n:c[0].n,color:c[0].color});}
 return out;
}
// Rays from 15 sides. `torn`: two colours in one place at the front, which
// flicker. `back`: the first thing met is the back of a surface, lit wrongly.
function look(m){
 const list=faces(m),mid=[0,1,2].map(k=>(m.lo[k]+m.hi[k])/2),R=Math.hypot(...sub(m.hi,m.lo))/2,N=26;
 let seen=0,torn=0,back=0;
 for(let v=0;v<15;v++){
  const a=v*2.39996,e=[.05,.15,.3,.5,.8][v%5],d=[-Math.cos(a)*Math.cos(e),-Math.sin(a)*Math.cos(e),-Math.sin(e)],side=[Math.sin(a),-Math.cos(a),0],up=cross(side,d),hits=Array.from({length:N*N},()=>[]);
  for(const f of list){
   const [A,B,C]=f.p.map(p=>{const s=sub(p,mid);return [(dot(s,side)/R+1)*N/2-.37,(dot(s,up)/R+1)*N/2-.61,dot(s,d)];}),D=(B[1]-C[1])*(A[0]-C[0])+(C[0]-B[0])*(A[1]-C[1]);
   if(Math.abs(D)<1e-7)continue;
   for(let i=Math.max(0,Math.ceil(Math.min(A[0],B[0],C[0])));i<N&&i<=Math.max(A[0],B[0],C[0]);i++)for(let j=Math.max(0,Math.ceil(Math.min(A[1],B[1],C[1])));j<N&&j<=Math.max(A[1],B[1],C[1]);j++){
    const u=((B[1]-C[1])*(i-C[0])+(C[0]-B[0])*(j-C[1]))/D,w=((C[1]-A[1])*(i-C[0])+(A[0]-C[0])*(j-C[1]))/D;
    if(u>=0&&w>=0&&u+w<=1)hits[i*N+j].push([u*A[2]+w*B[2]+(1-u-w)*C[2],f]);
   }
  }
  for(const h of hits){
   if(!h.length)continue;
   h.sort((p,q)=>p[0]-q[0]);seen++;
   const [z,f]=h[0],level=h.filter(q=>q[0]-z<.03);
   if(level.some(q=>q[1].color!==f.color))torn++;
   if(level.every(q=>dot(q[1].n,d)>.15))back++;
  }
 }
 return {torn:torn/seen,back:back/seen};
}

// Grass and leaves are single sheets lit from above on purpose.
const cover=new Set(['mall','fossil','drivein','ironworks','suburbs','pier'].flatMap(id=>P.cover(W.create(0,id,'explore','full')).map(o=>o.m)));

test('no piece of street furniture has two colours in one place, or parts lit from the inside',()=>{
 let count=0;const bad=[];
 for(const pack of packs)for(const [name,m] of Object.entries(pack.models)){
  if(m.skin)continue;
  const {torn,back}=look(m);count++;
  if(torn>.02)bad.push(name+' flickers over '+Math.round(torn*100)+'%');
  if(back>.1&&!cover.has(name))bad.push(name+' shows its inside over '+Math.round(back*100)+'%');
 }
 assert.ok(count>=60,String(count));assert.deepEqual(bad,[]);
});
