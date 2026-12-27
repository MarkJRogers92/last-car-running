// Airliners taxi one fixed loop at Redeye Airport. Where a jet is depends only
// on the match clock, so replays, ghosts and the map always agree about it.
(function(root,factory){
 const api=factory();
 if(typeof module==='object')module.exports=api;else root.LCRAirfield=api;
})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
const TAU=2*Math.PI,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
// East along the taxiway, down to the runway, then west under full power.
const LOOP={left:-2560,right:3560,top:1980,bottom:2800,r:250};
// What a road is for, told by its width: only the airport has these.
const roadKind=(s,width)=>s.arena!=='airport'?'':width===380?'runway':width===230||width===260?'taxi':'';
// One size for every airliner, measured from its model. A car fits under the
// outer wing. The body, both engines and the main wheels are solid.
const SIZE={length:600,half:270,body:32,top:101,wing:[-53,42],reach:233,inner:114,
 pods:[[72,92,32,17,52],[0,60,23,13,52]]};
const TAXI=165,CORNER=120,FAST=430;
const corners=[[LOOP.right,LOOP.top],[LOOP.right,LOOP.bottom],[LOOP.left,LOOP.bottom],[LOOP.left,LOOP.top]];
const legs=(()=>{
 const {left,right,top,bottom,r}=LOOP,w=right-left-2*r,h=bottom-top-2*r,q=r*Math.PI/2;
 return [
  {l:w,x:left+r,y:top,a:0},{l:q,cx:right-r,cy:top+r,from:-Math.PI/2},
  {l:h,x:right,y:top+r,a:Math.PI/2},{l:q,cx:right-r,cy:bottom-r,from:0},
  {l:w,x:right-r,y:bottom,a:Math.PI,fast:true},{l:q,cx:left+r,cy:bottom-r,from:Math.PI/2},
  {l:h,x:left,y:bottom-r,a:-Math.PI/2},{l:q,cx:left+r,cy:top+r,from:Math.PI}];
})();
const total=legs.reduce((n,k)=>n+k.l,0);
function at(d){
 d=((d%total)+total)%total;
 for(const k of legs){
  if(d<=k.l){
   if(k.from===undefined)return {x:k.x+Math.cos(k.a)*d,y:k.y+Math.sin(k.a)*d,a:k.a,leg:k,u:d};
   const t=k.from+d/LOOP.r;
   return {x:k.cx+Math.cos(t)*LOOP.r,y:k.cy+Math.sin(t)*LOOP.r,a:t+Math.PI/2,leg:k,u:d};
  }
  d-=k.l;
 }
 return at(0);
}
// How fast it may go here: brisk on the taxiway, careful in a turn, and a long
// push down the runway with time to slow before the next corner.
function limit(d){
 const {leg,u}=at(d),end=leg.l-u;
 if(leg.from!==undefined)return CORNER;
 const top=leg.fast?FAST:TAXI,push=leg.fast?62:48,brake=leg.fast?95:60;
 return Math.min(top,Math.sqrt(CORNER**2+2*push*u),Math.sqrt(CORNER**2+2*brake*end));
}
// One lap is timed once. After that a place is a lookup.
const TICK=1/20,marks=[],speeds=[];
for(let d=0;d<total;){const v=limit(d);marks.push(d);speeds.push(v);d+=v*TICK;}
const lap=marks.length*TICK;
marks.push(total);speeds.push(speeds[0]);
function pose(time,phase=0){
 const t=(((time/lap+phase)%1)+1)%1*lap/TICK,i=Math.min(marks.length-2,Math.floor(t)),k=t-i;
 const q=at(marks[i]+(marks[i+1]-marks[i])*k),v=speeds[i]+(speeds[i+1]-speeds[i])*k,more=(speeds[i+1]-speeds[i])/TICK;
 return {x:q.x,y:q.y,a:q.a,v,power:clamp(.22+.5*(v-CORNER)/(FAST-CORNER)+(q.leg.fast&&more>1?.45:0),0,1)};
}
// Where a point is to a jet: along its nose, and out to its left wing.
const local=(q,x,y)=>{const c=Math.cos(q.a),s=Math.sin(q.a),dx=x-q.x,dy=y-q.y;return [dx*c+dy*s,dy*c-dx*s];};
const reachOf=power=>390+520*power;
// How hard the exhaust pushes here, from 0 to 1. It fans out behind the engines.
function blast(q,x,y){
 const [u,v]=local(q,x,y),d=-u-120,l=reachOf(q.power);
 if(d<0||d>l)return 0;
 const wide=118+d*.13,side=Math.abs(v);
 if(side>wide)return 0;
 return (1-d/l)*clamp((wide-side)/46,0,1)*(.55+.45*q.power);
}
// The nearest solid part at a height, as an overlap and the way out of it.
function touch(q,x,y,r=20,z=0){
 const [u,v]=local(q,x,y),c=Math.cos(q.a),s=Math.sin(q.a);
 const out=(du,dv,depth)=>({x:du*c-dv*s,y:du*s+dv*c,depth});
 const n=clamp(u,-SIZE.half,SIZE.half),d=Math.hypot(u-n,v),far=SIZE.body+r;
 if(d<far&&z<SIZE.top){const k=d||1;return d?out((u-n)/k,v/k,far-d):out(0,1,far);}
 for(const [U,V,w,h,high] of SIZE.pods)for(const e of [-1,1]){
  const du=u-U,dv=v-e*V,a=w+r,b=h+r;
  if(z<high&&Math.abs(du)<a&&Math.abs(dv)<b){
   const x1=a-Math.abs(du),y1=b-Math.abs(dv);
   return x1<y1?out(Math.sign(du)||1,0,x1):out(0,Math.sign(dv)||1,y1);
  }
 }
 return null;
}
const underWing=(q,x,y)=>{const [u,v]=local(q,x,y);return u>SIZE.wing[0]-22&&u<SIZE.wing[1]+22&&Math.abs(v)>SIZE.inner&&Math.abs(v)<SIZE.reach;};
// The whole outline, wings and tail included, measured from its model.
function within(q,x,y,z,pad=0){
 const k=q.k||1,[U,V]=local(q,x,y),u=U/k,v=Math.abs(V)/k,h=(z-(q.z||0))/k;
 const box=(back,front,wide,low,high)=>u>back-pad&&u<front+pad&&v<wide+pad&&h>low-pad&&h<high+pad;
 return box(-300,300,SIZE.body,14,106)||
  box(-4-.21*v,106-.54*v,236,46+.055*v,53+.055*v)||
  box(-268-.2*v,-215-.47*v,108,78,98)||
  v>60-pad&&box(36,106,108,16,52);
}
// Whether a plane stands between the camera and the driver.
function screens(q,from,to,pad=9){
 for(let i=0;i<=16;i++){
  const t=i/17;
  if(within(q,from[0]+(to[0]-from[0])*t,from[1]+(to[1]-from[1])*t,from[2]+(to[2]-from[2])*t,pad))return true;
 }
 return false;
}
// Same clock, same place: call it for any moment without stepping there first.
function place(h,time){Object.assign(h,pose(time,h.phase));return h;}
// The solid parts of a parked one, each with its height. They line up with the
// map's axes, so a parked jet always faces north, south, east or west.
function parked(x,y,a){
 const c=Math.round(Math.cos(a)),s=Math.round(Math.sin(a)),list=[];
 const add=(u,v,l,w,high)=>{const X=x+u*c-v*s,Y=y+u*s+v*c,W=c?l:w,H=c?w:l;list.push([X-W/2,Y-H/2,W,H,high]);};
 add(0,0,2*SIZE.half,2*SIZE.body-6,SIZE.top);for(const [u,v,w,h,high] of SIZE.pods)for(const e of [-1,1])add(u,e*v,2*w,2*h,high);
 return list;
}
// The warning line for one car, or an empty string when it is clear.
function cue(h,c){
 if((c.z||0)>=SIZE.top||c.deck>=0)return '';
 const [u,v]=local(h,c.x,c.y);
 if(Math.abs(u)>900||Math.abs(v)>330)return '';
 if(underWing(h,c.x,c.y)&&!touch(h,c.x,c.y,18))return 'UNDER THE WING. HOLD YOUR LINE';
 // Where the two will be in half a second, seen from the jet.
 const cs=Math.cos(h.a),sn=Math.sin(h.a),du=c.vx*cs+c.vy*sn-(h.v||0),dv=c.vy*cs-c.vx*sn;
 const soon=[.25,.55,.85].some(t=>Math.abs(v+dv*t)<SIZE.body+30&&Math.abs(u+du*t)<SIZE.half+30);
 if(soon)return 'AIRLINER. GIVE WAY';
 return blast(h,c.x+c.vx*.3,c.y+c.vy*.3)>.2?'JET BLAST. GET OUT FROM BEHIND':'';
}
function step(s,h,dt,api){
 place(h,s.time);
 for(const c of s.cars){
  if(!c.hp||c.deck>=0||(c.z||0)>=SIZE.top)continue;
  const near=Math.hypot(c.x-h.x,c.y-h.y);
  if(near>1150)continue;
  const hitAt=touch(h,c.x,c.y,18,c.z||0);
  if(hitAt){
   // It never stops for a car. The car is pushed aside, whatever it was doing.
   c.x+=hitAt.x*Math.min(hitAt.depth,9);c.y+=hitAt.y*Math.min(hitAt.depth,9);
   const inward=c.vx*hitAt.x+c.vy*hitAt.y;
   if(inward<0){c.vx-=hitAt.x*inward;c.vy-=hitAt.y*inward;}
   if(!s.explore&&!(c.jetUntil>s.time)&&!(c.safeUntil>s.time)){
    c.jetUntil=s.time+.8;
    if(api.shoved?.(c,h.x,h.y))continue;
    const m=c.spec.mass||1;
    c.vx+=(hitAt.x*300+Math.cos(h.a)*h.v*.5)/m;c.vy+=(hitAt.y*300+Math.sin(h.a)*h.v*.5)/m;
    api.strike(c,14,h.x,h.y,'jet');api.event('ram',c.x,c.y,c.id);
   }
   continue;
  }
  const push=c.z<74?blast(h,c.x,c.y):0;
  if(push>0&&!(c.safeUntil>s.time)){
   const m=c.spec.mass||1,k=(c.juggernaut>0?.35:1)*1500*push/m*dt;
   c.vx-=Math.cos(h.a)*k;c.vy-=Math.sin(h.a)*k;
   if(push>.46&&!(c.blownUntil>s.time)&&!c.flight&&(c.z||0)-(c.roadZ||0)<6){
    c.blownUntil=s.time+2.4;
    const hard=430*push/m;c.vx-=Math.cos(h.a)*hard;c.vy-=Math.sin(h.a)*hard;
    api.fling(c,34+44*push,.8);
    if(!s.explore)api.strike(c,Math.round(4+7*push),h.x,h.y,'jetblast');
    api.event('jetblast',c.x,c.y,c.id);
   }
  }else if(!(c.z>34)&&underWing(h,c.x,c.y)&&Math.hypot(c.vx,c.vy)>185&&!(c.routeReady>s.time)&&!c.flight){
   c.routeReady=s.time+6;c.boost=Math.min(100,c.boost+45);api.charge(c);api.event('draft',c.x,c.y,c.id);
  }
 }
 // Shots stop at the metal.
 for(const q of s.shots||[])if(q.life>0&&!(q.deck>=0)&&Math.abs(q.x-h.x)<300&&Math.abs(q.y-h.y)<300&&touch(h,q.x,q.y,3,q.z||0)){q.life=0;api.spark(q.x,q.y);}
}
return {LOOP,SIZE,roadKind,lap,total,pose,place,local,blast,touch,underWing,within,screens,reachOf,parked,cue,step};
});
