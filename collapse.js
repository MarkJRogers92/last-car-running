// The switch, warning stripe and physical footprint share world coordinates.
// Each arena has one single-use set piece. Its clock also drives replays.
(function(root,factory){
 const node=typeof module==='object',api=factory(node?require('./arenas.js'):root.LCRArenas);
 if(node)module.exports=api;else root.LCRCollapse=api;
})(typeof globalThis==='object'?globalThis:this,function(Arenas){
'use strict';
const sites={
 mall:{name:'Orbit Gallery',mesh:'gallery',x:-990,y:465,w:194,h:173,tx:-1080,ty:351,tw:43,th:38,tip:'Blow the arcade cabinets to drop the glass roof.'},
 fossil:{name:'Bone Run',mesh:'ribcage',x:2790,y:465,w:241,h:181,tx:2632,ty:556,tw:38,th:38,tip:'Break the support to bring the fossil down.'},
 drivein:{name:'Dead Air Screen',x:818,y:465,w:101,h:290,tx:944,ty:465,tip:'Break the center gate. The screen falls west.'},
 ironworks:{name:'Gantry Crane',x:3302,y:-344,w:118,h:105,tx:3338,ty:-439,tw:43,th:42,tip:'Trip the hoist to drop a load of crushed cars.'},
 suburbs:{name:'Elmwood House',mesh:'subhouse',x:-1450,y:-1772,w:199,h:98,tx:-1450,ty:-1710,tw:388,th:76,tip:'Smash the garage or fence to drop the house.'},
 pier:{name:'East Pier',x:3558,y:2108,w:97,h:146,tx:3595,ty:2028,tw:48,th:50,tip:'Cut the mooring. Watch for boats crossing the pier.'},
 airport:{name:'Radar Mast',mesh:'mast',x:4290,y:1500,w:214,h:92,tx:4160,ty:1290,tw:44,th:40,tip:'Blow the guy-wire winch to drop the radar mast.'}
};
const actions={mall:'HIT THE CABINETS',fossil:'BREAK THE SUPPORT',drivein:'SMASH THE GATE',
 ironworks:'SHOOT THE HOIST',suburbs:'SMASH THE FENCE',pier:'HIT THE MOORING',airport:'HIT THE WINCH'};
const pushEvent=(s,ev)=>{s.events.push(s.humans?{...ev,eid:(s.nextEventId=(s.nextEventId||0)+1)}:ev);};
function prompt(s,viewCar=0){
 const q=s.night?.sites?.[0],p=s.cars[viewCar];
 return q&&q.warnedAt===null&&p?.hp>0&&Math.hypot(p.x-q.tx,p.y-q.ty)<420?actions[q.arena]:'';
}
const floor=(s,x,y)=>s.hills?.length?Arenas.terrainAt(s,x,y).z:0;
const clamp=t=>Math.min(1,Math.max(0,t));
function begin(s){
 if(!s.night||!s.full||s.night.sites)return false;
 const arena=s.arena||'mall',v=sites[arena];if(!v)return false;
 const {tx,ty,tw,th}=v,z=floor(s,tx,ty);
 const q={...v,arena,z:floor(s,v.x,v.y),warnedAt:null,fellAt:null,resolvedAt:null,by:-1,
  pin:{x:tx,y:ty,z,title:v.name,tip:v.tip,collapse:true}};
 if(arena==='drivein'){
  // The real breakable screen door retains its original health and drop.
  q.propIndex=s.props.findIndex(p=>p.feature==='screen-door');
  if(q.propIndex<0)return false;
  s.props[q.propIndex].collapse=true;
 }else{
  q.propIndex=s.props.push({x:tx-tw/2,y:ty-th/2,w:tw,h:th,kind:'crate',feature:'nightCollapse',
   hp:arena==='suburbs'?9:5,broken:false,collapse:true,baseZ:z})-1;
 }
 s.night.sites=[q];
 return true;
}
function trigger(s,by){
 const q=s.night?.sites?.[0];if(!q||q.warnedAt!==null)return;
 q.warnedAt=s.time;q.fellAt=s.time+1.85;
 q.by=Number.isInteger(by)&&s.cars[by]?by:-1;
 pushEvent(s,{type:'collapseWarn',name:q.name,arena:q.arena,x:q.x,y:q.y,z:q.z,car:q.by});
}
// The cross-pier has a permanent water rail. A pair of fishing launches
// slide down the failed hoist, cross the deck and go over the far rail.
function boat(q,i,now){
 const u=(now-q.fellAt-i*.8)/1.66;
 const t=clamp(u),d=t*444;
 return {x:3670-d,y:2060+i*105+(i?1:-1)*t*119,z:60+Math.max(0,33*(1-t*8))+
  Math.max(0,1-Math.abs(t-.17)*6)*7-65*clamp((u-1)*2.7),a:Math.PI+(i?-1:1)*.26,t:u};
}
function tick(s,strike){
 const q=s.night?.sites?.[0];
 if(!q||q.fellAt===null||s.time<q.fellAt||q.done)return;
 if(q.resolvedAt===null){
  q.resolvedAt=s.time;
  const group=q.arena==='mall'?{}:undefined;
  pushEvent(s,{type:'collapse',name:q.name,x:q.x,y:q.y,z:q.z,car:q.by,explosive:!!group});
  for(const c of s.cars){
   if(!c.hp||c.safeUntil>s.time||Math.abs((c.z||0)-q.z)>48)continue;
   const dx=c.x-q.x,dy=c.y-q.y,d=Math.max(Math.abs(dx)/q.w,Math.abs(dy)/q.h);
   if(d>1)continue;
   const impulse=(195-95*d)/Math.max(1,Math.hypot(dx,dy))/c.spec.mass;
   c.vx+=dx*impulse;c.vy+=dy*impulse;
   strike(c,Math.round(38-17*d),q.by,q.x,q.y,'collapse',q.by>=0&&c.id!==q.by,group);
  }
  if(q.arena!=='pier'){q.done=true;return;}
  q.boats=[0,0];
 }
 for(let i=0;i<2;i++){
  const b=boat(q,i,s.time);
  if(b.t<0||b.t>1)continue;
  for(const c of s.cars){
   if(!c.hp||c.safeUntil>s.time||q.boats[i]&(1<<c.id)||Math.abs((c.z||0)-b.z)>28)continue;
   const x=c.x-b.x,y=c.y-b.y;
   if(x*x/(66*66)+y*y/(39*39)>1)continue;
   q.boats[i]|=1<<c.id;c.vx-=184/c.spec.mass;c.vy+=(i?1:-1)*62/c.spec.mass;
   strike(c,19,q.by,b.x,b.y,'runaway',q.by>=0&&c.id!==q.by);
   pushEvent(s,{type:'runaway',x:c.x,y:c.y,z:b.z,car:c.id});
  }
 }
 if(s.time>=q.fellAt+2.46)q.done=true;
}
function phase(q,time,quiet){
 if(!q||q.fellAt===null||time<q.warnedAt)return 0;
 if(quiet)return time<q.fellAt?0:1;
 return clamp((time-q.fellAt+.86)/.86);
}
// A driver can enter the strike zone after the original radio warning.
function cue(s,viewCar=0){
 const q=s.night?.sites?.[0],c=s.cars[viewCar];
 if(!q||q.done||q.fellAt===null||!c?.hp||c.safeUntil>s.time)return '';
 if(s.time<q.fellAt){
  const t=Math.min(.38,q.fellAt-s.time),x=c.x-q.x,y=c.y-q.y;
  if(Math.abs((c.z||0)-q.z)<=48&&(
   Math.abs(x)<=q.w&&Math.abs(y)<=q.h||
   Math.abs(x+c.vx*t)<=q.w&&Math.abs(y+c.vy*t)<=q.h))return 'COLLAPSE! GET CLEAR';
 }else if(q.arena==='pier'&&Math.abs((c.z||0)-60)<32&&c.x>3150&&c.x<3750&&c.y>1880&&c.y<2340){
  return 'RUNAWAY BOATS. DODGE';
 }
 return '';
}
return {begin,trigger,tick,phase,boat,cue,prompt};
});
