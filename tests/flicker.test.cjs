'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {source,W}=require('./game-harness.cjs');

// Two different faces in one plane flicker as the camera moves, because the
// graphics card cannot tell which is in front. Collects the upright faces of a
// map that streets.js places one by one (solid boxes meet only inside walls).
function upright(id,models){
 const root={LCRArenas:require('../dist/arenas.js'),LCRHills:require('../dist/hills.js')};root.window=root;const box=vm.createContext(root);
 for(const f of ['landmark-meshes',...(models?['props']:[]),'streets','dressing'])vm.runInContext(source(f+'.js'),box);
 const s=W.create(0,id,'explore','full'),planes=new Map();
 const none=()=>{};
 root.LCRStreets.prepare(s);
 root.LCRStreets.draw({s,cam:null,time:s.time,hardware:true,visible:()=>true,deckFace:none,box:none,ground:none,halo:none,panel:none,sign:none,skin:none,
  group:(x,y,r,emit)=>emit(),
  face(p,color,light=1,instant=false,alpha=1,bias=0){
   const [a,b,c]=p,u=b.map((v,i)=>v-a[i]),w=c.map((v,i)=>v-a[i]);
   const nx=u[1]*w[2]-u[2]*w[1],ny=u[2]*w[0]-u[0]*w[2],nz=u[0]*w[1]-u[1]*w[0],l=Math.hypot(nx,ny,nz);
   if(l<1||Math.abs(nz)>.01*l||Math.min(Math.abs(nx),Math.abs(ny))>.001*l)return;
   // Walls that face along an axis cover almost everything built here.
   const axis=Math.abs(nx)>Math.abs(ny)?0:1,along=p.map(q=>q[1-axis]),up=p.map(q=>q[2]);
   const f={color,bias,at:a[axis],box:[Math.min(...along),Math.max(...along),Math.min(...up),Math.max(...up)]};
   // Sloped and many-sided pieces are left to the eye.
   if(p.length!==4||![...along].every(v=>f.box.slice(0,2).some(q=>Math.abs(q-v)<.01))||![...up].every(v=>f.box.slice(2).some(q=>Math.abs(q-v)<.01)))return;
   const key=axis+'|'+Math.round(f.at*20);if(!planes.has(key))planes.set(key,[]);planes.get(key).push(f);
  }});
 return planes;
}

test('no two wall pieces share a plane in any arena, so nothing flickers while driving',()=>{
 // With the placed models too: they add banks, kerbs and rails of their own.
 for(const models of [false,true])for(const id of ['mall','fossil','drivein','ironworks','suburbs','pier']){
  const planes=upright(id,models);let faces=0;const bad=[];
  for(const list of planes.values())for(let i=0;i<list.length;i++){
   faces++;
   for(let j=0;j<i;j++){
    const a=list[i],b=list[j];
    if(a.color===b.color||Math.abs(a.bias-b.bias)>=.5)continue;
    const wide=Math.min(a.box[1],b.box[1])-Math.max(a.box[0],b.box[0]),tall=Math.min(a.box[3],b.box[3])-Math.max(a.box[2],b.box[2]);
    if(wide>5&&tall>5)bad.push([a.color,b.color,Math.round(a.at),...a.box.map(Math.round)].join(' '));
   }
  }
  assert.ok(faces>500,id+' '+faces);
  assert.deepEqual(bad,[],id);
 }
});
