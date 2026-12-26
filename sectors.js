// Split static scenery into cells. The packed source remains available offline.
// Only objects in the camera's neighborhood need textures and WebGL buffers.
(function(root,factory){
 const api=factory();
 if(typeof module==='object')module.exports=api;else root.LCRSectors=api;
})(globalThis,function(){
'use strict';
const cell=640;
function index(list){
 const rows=new Map();
 for(const o of list){
  const x=Math.floor(o.x/cell),y=Math.floor(o.y/cell);
  if(!rows.has(x))rows.set(x,new Map());
  const col=rows.get(x);
  if(!col.has(y))col.set(y,[]);
  col.get(y).push(o);
 }
 let lastX,lastY,near=[],models=[];
 function select(x,y){
  const a=Math.floor(x/cell),b=Math.floor(y/cell);
  if(a===lastX&&b===lastY)return near;
  lastX=a;lastY=b;
  const next=[],assets=new Map();
  // Five cells cover the 3,200-unit far plane even at the very edge of
  // this cell. Prefetch one more ring for the next road or camera turn.
  for(let i=a-6;i<=a+6;i++){
   const row=rows.get(i);if(!row)continue;
   for(let j=b-6;j<=b+6;j++){
    const group=row.get(j);if(!group)continue;
    const range=Math.max(Math.abs(i-a),Math.abs(j-b));
    for(const o of group){
     const limit=o.reach?Math.min(5,Math.ceil((o.reach+140)/cell)):5;
     if(range<=limit)next.push(o);
     if(range<=limit+1&&!assets.has(o.m))assets.set(o.m,o);
    }
   }
  }
  near=next;models=[...assets.values()];
  return near;
 }
 return {select,assets(x,y){select(x,y);return models;}};
}
return {index};
});
