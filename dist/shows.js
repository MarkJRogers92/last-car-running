// One big moment per arena. Each comes to wherever the fight is, gives about
// four seconds of warning, and hits the player and rivals alike. Nothing here
// runs unless a match sets `state.shows`, so older simulations are unchanged.
(function(root){
'use strict';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),TAU=2*Math.PI;
// Do these two stand on the same level? On hills each is measured from the
// ground under it.
const level=(s,a,b,most=28)=>(Arenas?.apart?Arenas.apart(s,a,b):Math.abs((a.z||0)-(b.z||0)))<=most;
const Arenas=typeof module==='object'?require('./arenas.js'):root.LCRArenas,Airfield=typeof module==='object'?require('./airfield.js'):root.LCRAirfield;
const SHOWS={
 fossil:{kind:'eruption',name:'ERUPTION',call:'ERUPTION. WATCH THE SKY',color:'#ff6a2a',warn:3.6},
 ironworks:{kind:'crane',name:'CRANE DROP',call:'CRANE DROP. WATCH THE SHADOWS',color:'#ffb347',warn:3},
 drivein:{kind:'saucer',name:'SAUCER',call:'SAUCER OVERHEAD. STAY OUT OF THE BEAM',color:'#7dffb8',warn:4},
 mall:{kind:'bowl',name:'GIANT BOWLING BALL',call:'BOWLING BALL LOOSE. CLEAR THE LANE',color:'#ff5fa8',warn:4},
 suburbs:{kind:'twister',name:'TWISTER',call:'TWISTER. DRIVE AWAY FROM IT',color:'#b9d6ff',warn:4},
 pier:{kind:'wheel',name:'RUNAWAY WHEEL',call:'RUNAWAY WHEEL. CLEAR THE COAST ROAD',color:'#ffba62',warn:4.5},
 airport:{kind:'landing',name:'EMERGENCY LANDING',call:'EMERGENCY LANDING. CLEAR THE ROAD',color:'#8fd8ff',warn:4.5}
};
const WHEEL={r:78,speed:420};
// A small mail plane comes down on the road, bounces along it and staggers off.
// It never reaches the far end, so the road is clear again behind it.
const PLANE={r:52,speed:620,size:300,wing:[-34,26,132]};
const STRIPS=[[-3050,300,1950,300],[1120,-900,4250,-900],[-3050,-900,-520,-900],[-3050,-1950,4250,-1950],[-3050,1980,4250,1980],[-3050,2800,4250,2800],[4300,-1850,4300,2700],[-3100,-1850,-3100,2700]];
const RUN=2600,air=(d,total)=>{const u=d/total;return u<.3?330*((.3-u)/.3)**1.5:u<.72?Math.max(0,16*Math.sin((u-.3)/.42*Math.PI*3))*(1-(u-.3)/.42):300*((u-.72)/.28)**1.6;};
const BOMB={r:108,fall:1.7},BALL={r:64,speed:470},BEAM={r:92,speed:360},TWIST={r:310,core:66};
// The Mall is the original arena, and its state carries no arena name.
const planOf=s=>SHOWS[s.arena||'mall'];
const setup=(seed,opts)=>({seed:seed>>>0,next:opts?.mayhem?14:26,rest:opts?.mayhem?26:55,count:0});
function rnd(s){const q=s.shows;q.seed=(Math.imul(q.seed,1664525)+1013904223)>>>0;return q.seed/4294967296;}
const living=s=>s.cars.filter(c=>c.hp>0);
const ahead=(c,t)=>({x:c.x+c.vx*t,y:c.y+c.vy*t});
const inside=(s,x,y,m)=>{const b=s.bounds;return x>b.left+m&&x<b.right-m&&y>b.top+m&&y<b.bottom-m;};
const walled=(s,x,y,m)=>s.props.some(p=>!p.broken&&(p.kind==='wall'||p.kind==='fountain')&&x>p.x-m&&x<p.x+p.w+m&&y>p.y-m&&y<p.y+p.h+m);

function begin(s,api){
 const plan=planOf(s),alive=living(s),p=s.humans?alive[Math.floor(rnd(s)*alive.length)]:s.cars[0];
 if(!p)return false;
 const q={kind:plan.kind,from:s.time,at:s.time+plan.warn,hurt:[],hits:{}};
 const lead=ahead(p,plan.warn*.5);
 q.x=clamp(lead.x,s.bounds.left+150,s.bounds.right-150);q.y=clamp(lead.y,s.bounds.top+150,s.bounds.bottom-150);
 if(q.kind==='eruption')Object.assign(q,{marks:[],left:13,due:q.at-BOMB.fall,until:q.at+9});
 if(q.kind==='crane')Object.assign(q,{marks:[],left:5,due:s.time+.7,until:q.at+7});
 if(q.kind==='saucer'){
  // It arrives from in front of the player, where it can be seen.
  const a=p.a+Math.PI+(rnd(s)-.5)*1.1;
  Object.assign(q,{a,x:q.x-Math.cos(a)*1750,y:q.y-Math.sin(a)*1750,r:BEAM.r,until:q.at+10});
 }
 if(q.kind==='twister'){
  const a=p.a+(rnd(s)-.5)*1.3;
  Object.assign(q,{x:clamp(q.x+Math.cos(a)*560,s.bounds.left+120,s.bounds.right-120),y:clamp(q.y+Math.sin(a)*560,s.bounds.top+120,s.bounds.bottom-120),r:TWIST.r,turn:rnd(s)*TAU,until:q.at+14});
 }
 if(q.kind==='wheel'){
  // Roll along the east-west corridor nearest the current fight.
  const lanes=[-1450,-550,465,1260,2640];
  let roadY=465,bestY=Infinity;
  for(const y of lanes){const d=Math.abs(lead.y-y);if(d<bestY){bestY=d;roadY=y;}}
  const x=clamp(lead.x,-1300,2900),dir=p.x>3500?-1:p.x<-2200?1:(Math.cos(p.a)>0?1:-1);
  const from=clamp(x-dir*1000,-2700,4300),to=clamp(x+dir*1300,-2700,4300);
  const total=Math.abs(to-from);
  Object.assign(q,{path:[[from,roadY],[to,roadY]],total,d:0,r:WHEEL.r,until:q.at+total/WHEEL.speed+.5});
  place(q);
 }
 if(q.kind==='landing'){
  // The straight nearest the fight that has no airliner on it.
  const jets=(s.hazards||[]).filter(h=>h.kind==='jet'),list=[];
  for(const [x1,y1,x2,y2] of STRIPS){
   const flat=y1===y2,mid=clamp(flat?lead.x:lead.y,Math.min(flat?x1:y1,flat?x2:y2)+RUN*.45,Math.max(flat?x1:y1,flat?x2:y2)-RUN*.55),line=flat?y1:x1;
   const face=flat?Math.cos(p.a):Math.sin(p.a),dir=face>0?-1:1,from=mid-dir*RUN/2,to=mid+dir*RUN/2;
   const x=flat?clamp(lead.x,Math.min(from,to),Math.max(from,to)):line,y=flat?line:clamp(lead.y,Math.min(from,to),Math.max(from,to));
   list.push({d:Math.hypot(lead.x-x,lead.y-y),path:flat?[[from,line],[to,line]]:[[line,from],[line,to]]});
  }
  list.sort((a,b)=>a.d-b.d);
  const clear=k=>jets.every(h=>{for(let t=0;t<=1;t+=.05){const j=Airfield.pose(q.at+t*RUN/PLANE.speed,h.phase),[a,b]=k.path;if(Math.hypot(a[0]+(b[0]-a[0])*t-j.x,a[1]+(b[1]-a[1])*t-j.y)<680)return false;}return true;});
  const pick=list.find(clear);if(!pick)return false;
  Object.assign(q,{path:pick.path,total:RUN,d:0,r:PLANE.r,z:0,until:q.at+RUN/PLANE.speed+.3});
  place(q);
 }
 if(q.kind==='bowl'){
  const path=lane(s,p);
  if(!path)return false;
  Object.assign(q,{path:path.points,total:path.total,d:0,r:BALL.r,until:q.at+2*path.total/BALL.speed+.9});
  place(q);
 }
 s.show=q;api.event('showWarn',p.x,p.y);
 return true;
}
// The clear stretch of road nearest the player, rolled so the ball comes from
// in front of them.
function lane(s,p){
 let best=null;
 for(const {pts} of s.roads){
  const line=[];
  for(let i=2;i<pts.length;i+=2){
   const x=pts[i-2],y=pts[i-1],dx=pts[i]-x,dy=pts[i+1]-y,l=Math.hypot(dx,dy),n=Math.max(1,Math.round(l/40));
   for(let j=i>2?1:0;j<=n;j++)line.push([x+dx*j/n,y+dy*j/n]);
  }
  let k=0,d=Infinity;
  line.forEach(([x,y],i)=>{const v=Math.hypot(x-p.x,y-p.y);if(v<d){d=v;k=i;}});
  if(best&&d>=best.d||walled(s,...line[k],BALL.r+4))continue;
  let a=k,b=k;
  while(a>0&&k-a<42&&!walled(s,...line[a-1],BALL.r+4))a--;
  while(b<line.length-1&&b-k<42&&!walled(s,...line[b+1],BALL.r+4))b++;
  if(b-a<34)continue;
  let points=line.slice(a,b+1),at=k-a;
  const u=points[Math.min(points.length-1,at+3)],v=points[Math.max(0,at-3)],same=(u[0]-v[0])*Math.cos(p.a)+(u[1]-v[1])*Math.sin(p.a)>0;
  // Rolling toward the player's nose, unless there is no run-up on that side.
  const run=same?points.length-1-at:at;
  if(same===(run>=14))points=points.reverse();
  best={d,points};
 }
 if(!best)return null;
 let total=0;for(let i=1;i<best.points.length;i++)total+=Math.hypot(best.points[i][0]-best.points[i-1][0],best.points[i][1]-best.points[i-1][1]);
 return {points:best.points,total};
}
function place(q){
 let d=Math.max(0,q.d);const p=q.path;
 for(let i=1;i<p.length;i++){
  const dx=p[i][0]-p[i-1][0],dy=p[i][1]-p[i-1][1],l=Math.hypot(dx,dy);
  if(d<=l||i===p.length-1){const t=l?Math.min(1,d/l):0;q.x=p[i-1][0]+dx*t;q.y=p[i-1][1]+dy*t;q.a=Math.atan2(dy,dx);return;}
  d-=l;
 }
}
// Where the next rock or container comes down: on the player, on a rival, or
// somewhere between them.
function target(s,i,t){
 const alive=living(s);
 if(s.humans){
  const anchor=alive[Math.floor(rnd(s)*alive.length)];
  if(!anchor)return {x:(s.bounds.left+s.bounds.right)/2,y:(s.bounds.top+s.bounds.bottom)/2,z:null};
  const pick=i%3!==2?alive[Math.floor(rnd(s)*alive.length)]:null;
  if(pick&&Math.hypot(pick.x-anchor.x,pick.y-anchor.y)<1500){const o=ahead(pick,t*.85);return {x:o.x+(rnd(s)-.5)*90,y:o.y+(rnd(s)-.5)*90,z:pick.deck>=0?pick.z||0:null};}
  const a=anchor.a+(rnd(s)-.5)*2.6,d=170+rnd(s)*380;
  return {x:anchor.x+anchor.vx*t*.6+Math.cos(a)*d,y:anchor.y+anchor.vy*t*.6+Math.sin(a)*d,z:null};
 }
 const p=s.cars[0],foes=alive.filter(c=>c.id),pick=i%3===0&&p.hp>0?p:i%3===1&&foes.length?foes[Math.floor(rnd(s)*foes.length)]:null;
 if(pick&&Math.hypot(pick.x-p.x,pick.y-p.y)<1500){const o=ahead(pick,t*.85);return {x:o.x+(rnd(s)-.5)*90,y:o.y+(rnd(s)-.5)*90,z:pick.deck>=0?pick.z||0:null};}
 const a=p.a+(rnd(s)-.5)*2.6,d=170+rnd(s)*380;
 return {x:p.x+p.vx*t*.6+Math.cos(a)*d,y:p.y+p.vy*t*.6+Math.sin(a)*d,z:null};
}
const corners=(s,x,y,w,h)=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>Arenas.terrainAt(s,x+u*w/2,y+v*h/2).z);
// A container needs open, level ground that no route or pickup depends on.
function roomFor(s,x,y,w,h){
 const l=x-w/2,t=y-h/2,gap=(p,m)=>l-m<p.x+(p.w||0)&&l+w+m>p.x&&t-m<p.y+(p.h||0)&&t+h+m>p.y;
 // On real hills it needs a fairly level spot too.
 if(Arenas?.rolling?.(s)){const z=corners(s,x,y,w,h);if(Math.max(...z)-Math.min(...z)>17)return false;}
 return inside(s,x,y,120)&&!s.props.some(p=>!p.broken&&gap(p,40))&&!s.pickups.some(p=>gap(p,42))&&
  !(s.portals||[]).some(p=>gap(p,120))&&!(s.pads||[]).some(p=>gap(p,150))&&!(s.hazards||[]).some(p=>p.kind!=='wheel'&&Math.hypot(p.x-x,p.y-y)<(p.r||60)+90);
}
function hit(s,q,c,amount,x,y,api,wait){
 if(s.time<(q.hits[c.id]||0))return false;
 q.hits[c.id]=s.time+wait;
 if(!q.hurt.includes(c.id))q.hurt.push(c.id);
 if(!s.explore)api.strike(c,amount,x,y,q.kind);
 return true;
}
function blast(s,q,k,r,power,api){
 for(const c of s.cars)if(c.hp>0&&level(s,c,k)&&Math.hypot(c.x-k.x,c.y-k.y)<=r&&!q.hurt.includes(c.id))q.hurt.push(c.id);
 if(s.explore)api.event('blast',k.x,k.y,-1);
 else api.blast({x:k.x,y:k.y,z:k.z,r,maxDmg:power,owner:-1,kind:q.kind,ignite:true});
}
// A container lands flat: it crushes what is under it and shoves the rest.
function thump(s,q,k,api){
 for(const c of s.cars){
  const dx=c.x-k.x,dy=c.y-k.y,d=Math.max(1,Math.hypot(dx,dy));
  if(!c.hp||!level(s,c,k)||d>124)continue;
  const m=(1-d/124)*300/(c.spec.mass||1);
  if(hit(s,q,c,Math.max(6,40*(1-d/150)),k.x,k.y,api,.5)){c.vx+=dx/d*m;c.vy+=dy/d*m;}
 }
}
function step(s,dt,api){
 const plan=planOf(s),wait=s.shows;
 if(!wait||!plan||!s.full)return;
 let q=s.show;
 if(!q){
  if(s.time<wait.next)return;
  // Never on top of a boss, a cleared wave or the closing seconds.
  if((!s.humans&&!s.cars[0].hp)||s.boss&&s.onslaught||s.waveTimer>0||!s.onslaught&&!s.explore&&(s.time>268||living(s).length<2)){wait.next=s.time+4;return;}
  if(!begin(s,api))wait.next=s.time+6;
  return;
 }
 // The saucer and the twister fade out over their last second.
 const live=s.time>=q.at&&(q.kind!=='saucer'&&q.kind!=='twister'||s.time<q.until-1);
 if(live&&!q.on){q.on=true;api.event('showStart',q.x,q.y);}
 if(q.marks){
  const rock=q.kind==='eruption',fall=rock?BOMB.fall:2.1;
  if(q.left>0&&s.time>=q.due){
   const i=q.count=(q.count||0)+1;q.left--;q.due=s.time+(rock?.48:.9);
   // Level spots are rarer in the hills, so it looks longer there.
   const hills=!rock&&!!Arenas?.rolling?.(s);
   for(let n=0;n<(hills?90:26);n++){
    const o=target(s,n<8?i-1:2,fall),w=i%2?104:48,h=i%2?48:104;
    if(!inside(s,o.x,o.y,60)||(rock?walled(s,o.x,o.y,8):o.z!==null||!roomFor(s,o.x,o.y,w,h)||q.marks.some(k=>Math.hypot(k.x-o.x,k.y-o.y)<150)))continue;
    // It digs in on the high side, so no corner hangs in the air.
    q.marks.push({x:o.x,y:o.y,z:hills?Math.min(...corners(s,o.x,o.y,w,h)):o.z??api.floor(o.x,o.y),r:rock?BOMB.r:92,from:s.time,at:s.time+fall,...(rock?{}:{w,h})});break;
   }
  }
  for(const k of q.marks)if(!k.down&&s.time>=k.at){
   k.down=true;
   if(rock){blast(s,q,k,BOMB.r,24,api);if(!s.explore)api.fire(k.x,k.y,k.z);}
   else{
    thump(s,q,k,api);api.event('container',k.x,k.y);
    if(!s.humans){
     const box={x:k.x-k.w/2,y:k.y-k.h/2,w:k.w,h:k.h,kind:'crate',feature:'container',baseZ:k.z,hp:46,landed:s.time,
      drop:['juggernaut','rail','overdrive'][wait.boxes=((wait.boxes||0)+1)%3],broken:false};
     s.props.push(box);api.clear(box);
     // A long Onslaught run keeps the newest dozen.
     const all=s.props.filter(p=>p.feature==='container');
     if(all.length>12){
      const rm=s.props.indexOf(all[0]);
      s.props.splice(rm,1);
      if(s.dirtyProps)s.dirtyProps=s.dirtyProps.filter(i=>i!==rm).map(i=>i>rm?i-1:i);
     }
    }
   }
  }
  if(q.left<=0&&q.marks.every(k=>k.down))q.until=Math.min(q.until,s.time+.6);
 }
 if(q.kind==='saucer'){
  const near=living(s).sort((a,b)=>Math.hypot(a.x-q.x,a.y-q.y)-Math.hypot(b.x-q.x,b.y-q.y))[0];
  if(live&&near&&s.time<q.until-3){
   const want=Math.atan2(near.y-q.y,near.x-q.x),turn=Math.atan2(Math.sin(want-q.a),Math.cos(want-q.a));
   if(Math.hypot(near.x-q.x,near.y-q.y)>130)q.a+=clamp(turn,-1.15*dt,1.15*dt);
  }
  q.x+=Math.cos(q.a)*BEAM.speed*dt;q.y+=Math.sin(q.a)*BEAM.speed*dt;
  if(live)for(const c of s.cars){
   if(!c.hp||(c.z||0)>api.floor(c.x,c.y)+40||Math.hypot(c.x-q.x,c.y-q.y)>BEAM.r)continue;
   if(!hit(s,q,c,14,q.x,q.y,api,2.6))continue;
   if(!(c.shield>0)&&!(c.juggernaut>0)){api.fling(c,92,1.05);c.vx*=.45;c.vy*=.45;c.empStall=Math.max(c.empStall||0,.9);}
   api.event('beamed',c.x,c.y,c.id);
  }
 }
 if(q.kind==='bowl'&&live){
  // It runs the length of the lane, waits a moment, then rolls all the way back.
  q.d+=BALL.speed*dt;
  if(q.d>=q.total&&!q.back){q.back=true;q.d=-BALL.speed*.9;q.path=q.path.slice().reverse();}
  place(q);
  const ux=Math.cos(q.a),uy=Math.sin(q.a);
  if(q.d>=0)for(const c of s.cars){
   const dx=c.x-q.x,dy=c.y-q.y;
   if(!c.hp||(c.z||0)>70||Math.hypot(dx,dy)>BALL.r+17||!hit(s,q,c,32,q.x,q.y,api,1.4))continue;
   const side=dx*-uy+dy*ux<0?-1:1,m=Math.sqrt(c.spec.mass||1);
   c.vx=(ux*400-uy*side*230)/m;c.vy=(uy*400+ux*side*230)/m;api.fling(c,34,.62);
   api.event('bowled',c.x,c.y,c.id);
  }
  for(const p of s.props)if(!p.broken&&p.kind!=='wall'&&p.kind!=='fountain'&&q.x>p.x-BALL.r&&q.x<p.x+p.w+BALL.r&&q.y>p.y-BALL.r&&q.y<p.y+p.h+BALL.r)api.smash(p,ux,uy);
 }
 if(q.kind==='wheel'&&live){
  q.d=Math.min(q.total,q.d+WHEEL.speed*dt);place(q);
  const ux=Math.cos(q.a),uy=Math.sin(q.a);
  for(const c of s.cars){
   const dx=c.x-q.x,dy=c.y-q.y;
   if(!c.hp||(c.z||0)>75||Math.hypot(dx,dy)>WHEEL.r+17||!hit(s,q,c,36,q.x,q.y,api,1.5))continue;
   const side=dx*-uy+dy*ux<0?-1:1,m=Math.sqrt(c.spec.mass||1);
   c.vx=(ux*460-uy*side*250)/m;c.vy=(uy*460+ux*side*250)/m;api.fling(c,38,.68);
   api.event('bowled',c.x,c.y,c.id);
  }
  for(const p of s.props)if(!p.broken&&p.kind!=='wall'&&p.kind!=='fountain'&&q.x>p.x-WHEEL.r&&q.x<p.x+p.w+WHEEL.r&&q.y>p.y-WHEEL.r&&q.y<p.y+p.h+WHEEL.r)api.smash(p,ux,uy);
 }
 if(q.kind==='landing'&&live){
  q.d=Math.min(q.total,q.d+PLANE.speed*dt);place(q);q.z=air(q.d,q.total);
  const ux=Math.cos(q.a),uy=Math.sin(q.a);
  if(q.z<9&&!q.down){q.down=true;api.event('touchdown',q.x,q.y);}
  if(q.z<26)for(const c of s.cars){
   const dx=c.x-q.x,dy=c.y-q.y,u=dx*ux+dy*uy,v=dy*ux-dx*uy;
   if(!c.hp||(c.z||0)>q.z+44||Math.abs(u)>150||Math.abs(v)>PLANE.r||!hit(s,q,c,34,q.x,q.y,api,1.6))continue;
   const side=v<0?-1:1,m=Math.sqrt(c.spec.mass||1);
   c.vx=(ux*470-uy*side*260)/m;c.vy=(uy*470+ux*side*260)/m;api.fling(c,40,.7);
   api.event('bowled',c.x,c.y,c.id);
  }
  if(q.z<26)for(const p of s.props)if(!p.broken&&p.kind!=='wall'&&p.kind!=='fountain'&&q.x>p.x-PLANE.r&&q.x<p.x+p.w+PLANE.r&&q.y>p.y-PLANE.r&&q.y<p.y+p.h+PLANE.r)api.smash(p,ux,uy);
 }
 if(q.kind==='twister'){
  const near=living(s),p=s.humans?near.reduce((best,c)=>!best||Math.hypot(c.x-q.x,c.y-q.y)<Math.hypot(best.x-q.x,best.y-q.y)?c:best,null):(s.cars[0].hp>0?s.cars[0]:near[0]);
  if(p){
   const a=Math.atan2(p.y-q.y,p.x-q.x)+.75*Math.sin(s.time*.9+q.turn),v=live?230:60,gone=s.time>q.until-3?-1:1;
   q.x=clamp(q.x+Math.cos(a)*v*gone*dt,s.bounds.left+80,s.bounds.right-80);q.y=clamp(q.y+Math.sin(a)*v*gone*dt,s.bounds.top+80,s.bounds.bottom-80);
  }
  q.z=api.floor(q.x,q.y);
  if(live)for(const c of near){
   const dx=q.x-c.x,dy=q.y-c.y,d=Math.max(1,Math.hypot(dx,dy));
   if(d>TWIST.r||c.deck>=0||Math.abs((c.z||0)-q.z)>220)continue;
   const k=(1-d/TWIST.r)*dt/(c.spec.mass||1);
   c.vx+=(dx/d*330-dy/d*250)*k;c.vy+=(dy/d*330+dx/d*250)*k;
   if(d>TWIST.core||!hit(s,q,c,17,q.x,q.y,api,3.2))continue;
   const a=rnd(s)*TAU;c.vx=Math.cos(a)*300;c.vy=Math.sin(a)*300;api.fling(c,78,1.2);
   api.event('twisted',c.x,c.y,c.id);
  }
  if(live)for(const o of s.props)if(!o.broken&&o.kind!=='wall'&&o.kind!=='fountain'&&o.feature!=='setpiece'&&Math.hypot(o.x+o.w/2-q.x,o.y+o.h/2-q.y)<TWIST.core)api.smash(o,1,0);
 }
 if(s.time<q.until)return;
 const p=s.cars[0],clean=!s.humans&&p.hp>0&&!q.hurt.includes(0);
 s.show=null;wait.count++;wait.next=s.time+(s.mutators?.mayhem?Math.min(wait.rest,26):wait.rest);
 if(clean&&!s.explore)p.boost=100;
 api.event('showEnd',q.x,q.y);s.events[s.events.length-1].clean=clean;
}
// What a rival should steer for to get out of the way, or null when safe.
// `care` is how early they notice: 1 is sharp, lower is slower.
function flee(s,c,care=1){
 const q=s.show;
 if(!q)return null;
 const away=(x,y)=>{const dx=c.x-x,dy=c.y-y,d=Math.hypot(dx,dy);return d<12?{x:c.x+Math.cos(c.a)*240,y:c.y+Math.sin(c.a)*240}:{x:c.x+dx/d*240,y:c.y+dy/d*240};};
 if(q.marks){
  for(const k of q.marks){
   const t=k.at-s.time;
   if(k.down||t>1.15*care||!level(s,c,k))continue;
   const o=ahead(c,Math.min(t,.7));
   if(Math.min(Math.hypot(c.x-k.x,c.y-k.y),Math.hypot(o.x-k.x,o.y-k.y))<k.r+26)return away(k.x,k.y);
  }
  return null;
 }
 const dx=c.x-q.x,dy=c.y-q.y,d=Math.hypot(dx,dy);
 if(q.kind==='twister')return s.time>q.at-1&&d<TWIST.r*1.1*care+40?away(q.x,q.y):null;
 const ux=Math.cos(q.a),uy=Math.sin(q.a),along=dx*ux+dy*uy,side=-dx*uy+dy*ux;
 if(s.time<q.at-.8||along<-60||along>(q.kind==='landing'?1050:q.kind==='bowl'||q.kind==='wheel'?760:430)*care||Math.abs(side)>q.r+75)return null;
 const k=side<0?-1:1;
 return {x:c.x-uy*k*240+ux*40,y:c.y+ux*k*240+uy*40};
}
// The warning line for the player, or an empty string when they are clear.
function cue(s,viewCar=0){
 const q=s.show,p=s.cars[viewCar];
 if(!q||s.explore||!p?.hp||q.d<0)return '';
 if(q.marks){
  const near=q.marks.find(k=>{const t=k.at-s.time;if(k.down||!level(s,p,k))return false;const o=ahead(p,Math.max(0,t));return Math.min(Math.hypot(p.x-k.x,p.y-k.y),Math.hypot(o.x-k.x,o.y-k.y))<k.r+14;});
  return near?q.kind==='eruption'?'FALLING ROCK. MOVE':'CONTAINER ABOVE. MOVE':'';
 }
 if(!flee(s,p))return '';
 return q.kind==='landing'?'PLANE ON THE ROAD. SWERVE':q.kind==='wheel'?'RUNAWAY WHEEL. SWERVE':q.kind==='bowl'?'BOWLING BALL. GET OUT OF THE LANE':q.kind==='saucer'?'BEAM. SWERVE':'TWISTER. DRIVE AWAY';
}
// Flat marks for the overhead view and both maps. `dot` draws one circle.
function mark(s,dot){
 const q=s.show,plan=q&&planOf(s);
 if(!q)return;
 if(q.marks){for(const k of q.marks)if(!k.down)dot(k.x,k.y,k.r,plan.color+'99');return;}
 if(q.kind==='wheel'||q.kind==='landing'){
  const [a,b]=q.path,n=Math.max(1,Math.ceil(q.total/100));
  for(let i=0;i<=n;i++)dot(a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n,22,plan.color+'66');
 }else if(q.path)for(let i=0;i<q.path.length;i+=3)dot(q.path[i][0],q.path[i][1],20,plan.color+'66');
 dot(q.x,q.y,q.r,plan.color+(q.kind==='twister'?'55':'cc'));
 if(q.kind==='twister')dot(q.x,q.y,TWIST.core+20,plan.color+'dd');
}
const api={mark,glide:air,SHOWS,planOf,BALL,BEAM,BOMB,TWIST,WHEEL,PLANE,setup,step,flee,cue};
if(typeof module==='object')module.exports=api;else root.LCRShows=api;
})(typeof globalThis==='object'?globalThis:this);
