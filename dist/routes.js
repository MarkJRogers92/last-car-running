// A route code describes only an arena and six checkpoint positions.
// Times and ghost samples stay local to the slot that earned them.
(function(root,factory){
 const node=typeof module==='object';
 const api=factory(node?require('./arenas.js'):root.LCRArenas,node?require('./sprint.js'):root.LCRSprint);
 if(node)module.exports=api;else root.LCRRoutes=api;
})(globalThis,function(A,S){
'use strict';
const arena=s=>s.arena||'mall';
const slots=3,letters='ABC',count=6;
// Arenas whose ground changed since routes were first saved, and the build that
// did it. A route there keeps its gates; a time from before does not count.
const ground={fossil:97,drivein:97,suburbs:97,ironworks:97};
function point([x,y,deck]){return {x,y,deck};}
function deckAt(s,x,y){
 return s.bridges.findIndex(b=>{
  const [u,v]=A.bridgeUV({x,y},b);
  return Math.abs(u)<b.reach-16&&Math.abs(v)<b.r-17;
 });
}
function problem(s,start,points,next){
 if(!Array.isArray(next)||next.length!==3||!next.every(Number.isSafeInteger))return 'Choose a point on the road.';
 const {x,y,deck}=point(next),b=s.bounds;
 if(x<b.left+32||x>b.right-32||y<b.top+32||y>b.bottom-32)return 'Keep the gate inside the fence.';
 if(deck< -1||deck>=0&&deckAt(s,x,y)!==deck)return 'That gate is off the bridge.';
 if(s.props.some(q=>(q.kind==='wall'||q.kind==='fountain')&&!(deck>=0&&q.bridge===deck)&&A.boxDistance(x,y,q)<30))return 'Move away from the wall or water.';
 const prev=points.length?point(points.at(-1)):start;
 if(Math.hypot(x-prev.x,y-prev.y)<S.radius*2+12)return 'Leave at least 30 m between gates.';
 if(!A.path(s,prev,{x,y,deck}).length)return 'No clear route to that gate.';
 return '';
}
function encode(id,points){
 return ['LCR1',id,...points.map(q=>q.map(n=>n.toString(36)).join(','))].join('.');
}
function decode(s,start,code){
 if(typeof code!=='string'||code.length>180)return null;
 const [v,id,...rows]=code.trim().split('.');
 if(v!=='LCR1'||id!==arena(s)||rows.length!==count)return null;
 const points=[];
 for(const row of rows){
  if(!/^-?[0-9a-z]{1,4},-?[0-9a-z]{1,4},-?[0-9a-z]{1,2}$/.test(row))return null;
  const next=row.split(',').map(n=>parseInt(n,36));
  if(problem(s,start,points,next))return null;
  points.push(next);
 }
 return encode(id,points)===code.trim()?points:null;
}
function library(storage,cars){
 const memory=new Map();
 function key(id,slot){return 'lcr-route-v1-'+id+'-'+slot;}
 function read(s,start,slot){
  if(!Number.isInteger(slot)||slot<0||slot>=slots)return null;
  const k=key(arena(s),slot);
  if(memory.has(k))return memory.get(k);
  try{
   const raw=storage?.getItem(k);if(!raw||raw.length>100000)return null;
   const data=JSON.parse(raw),points=decode(s,start,data?.code);
   if(!points)return null;
   const best=data.ground===ground[arena(s)]?S.records({[arena(s)]:data.best},cars)[arena(s)]:null;
   const route={slot,code:data.code,points,best:best?.splits?{car:best.car,splits:best.splits}:null};
   if(route.best)route.line=S.readLine(route.best,data.ghost);
   memory.set(k,route);return route;
  }catch(_){return null;}
 }
 function write(s,route){
  const k=key(arena(s),route.slot);
  memory.set(k,route);
  const land=ground[arena(s)],stamp=land?{ground:land}:{};
  const {code,best,line}=route,ghost=best&&line?{car:best.car,end:best.splits.at(-1),line}:null;
  try{
   if(!storage)return false;
   storage.setItem(k,JSON.stringify({code,best,ghost,...stamp}));return true;
  }catch(_){
   // A full quota can still leave room for a compact record.
   try{storage.setItem(k,JSON.stringify({code,best,...stamp}));}catch(_){}
   return false;
  }
 }
 function save(s,editor){
  const {slot,start,points}=editor;
  if(points.length!==count||!Number.isInteger(slot)||slot<0||slot>=slots)return null;
  const code=encode(arena(s),points),checked=decode(s,start,code);
  if(!checked)return null;
  let route=read(s,start,slot);
  if(route?.code!==code)route={slot,points:checked,code,best:null,line:null};
  return {route,stored:write(s,route)};
 }
 function finish(s,run){
  const route=run.custom,last=route.best?.splits.at(-1);
  if(last&&last<=run.ticks)return {record:false,last,stored:true};
  const best={car:s.cars[0].type,splits:run.splits.slice()},line=run.ticks<=S.limit?run.line.slice():null;
  const next={...route,best,line};run.custom=next;
  return {last,record:true,stored:write(s,next)};
 }
 return {read,save,finish};
}
function edit(s,library,slot=0){
 const p=s.cars[0],start=s.editor?.start||s.routeStart||{x:p.x,y:p.y,deck:p.deck??-1};
 const route=library.read(s,start,slot);
 return s.editor={active:true,start,slot,points:route?.points.map(q=>q.slice())||[],message:'',route};
}
function add(s,x,y,deck){
 const e=s.editor;
 if(e.points.length===count)return 'All six gates placed. Save and race or undo a gate.';
 const next=[Math.round(x),Math.round(y),deck??deckAt(s,x,y)];
 const error=problem(s,e.start,e.points,next);if(error)return error;
 e.points.push(next);e.replace=false;return '';
}
function title(route){return 'Route '+letters[route.slot];}
return {slots,count,encode,decode,edit,add,library,title,deckAt,problem};
});
