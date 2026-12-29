// Build 89. Simulation-only systems. The weather depends on match time, never the display clock.
(function(root,factory){
 const api=factory(typeof module==='object'?require('./dynamics.js'):root.LCRDynamics);
 if(typeof module==='object')module.exports=api;else root.LCRImpact=api;
})(globalThis,function(Dynamics){
'use strict';
const clamp=x=>Math.max(0,Math.min(1,x));
const ramp=(x,a,b)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
// Weather that matters. A match plays by one of these only when its host set
// `s.element`, and every car lives under the same rule.
const ELEMENTS={
 snow:{name:'Snow',rule:'Snow. Every road is slippery.',call:'SNOW. EVERY ROAD IS SLIPPERY',grip:.66,brief:'Slippery roads.'},
 cold:{name:'Cold air',rule:'Cold air. Boost refills a third faster.',call:'COLD AIR. BOOST REFILLS FASTER',boost:1.34,dry:true,brief:'Boost refills faster.'},
 fog:{name:'Fog',rule:'Fog. Rivals lose you at a distance, until you shoot or boost.',call:'FOG. STAY QUIET TO STAY HIDDEN',sight:400,brief:'Fog hides quiet cars.'},
 rain:{name:'Rain',rule:'Rain. The roads stay wet, and fires go out twice as fast.',call:'RAIN. WET ROADS, SHORT FIRES',burn:2,wet:.85,brief:'Wet roads, short fires.'},
 storm:{name:'Storm',rule:'Storm. Wet roads, and gusts that shove every car sideways.',call:'STORM. HOLD ON WHEN IT GUSTS',burn:1.5,wet:.85,gust:1,brief:'Wet roads and gusts.'},
 gusts:{name:'Gusts',rule:'Gusts. The wind shoves every car sideways. You get a warning.',call:'GUSTS. WATCH FOR THE WARNING',gust:1,brief:'Gusts shove every car.'},
 heat:{name:'Heat',rule:'Heat. Fires burn twice as long, and dry roads grip better.',call:'HEAT. FIRES BURN TWICE AS LONG',burn:.5,grip:1.12,dry:true,brief:'Fires burn longer.'},
 clear:{name:'Clear sky',rule:'Clear sky. Supply drops come twice as often, and cloaks fade twice as fast.',call:'CLEAR SKY. MORE SUPPLY DROPS',drop:.5,cloak:2,dry:true,brief:'More supply drops.'},
 dust:{name:'Dust storm',rule:'Dust storm. Rivals lose you at a distance, and gusts shove every car.',call:'DUST STORM. IT HIDES YOU TOO',sight:480,gust:.85,brief:'Dust hides cars. Gusts.'}
};
// The skies of each arena, in the order they are offered.
const SKIES={mall:['cold','snow','clear'],fossil:['cold','fog','cold'],drivein:['heat','clear','heat'],ironworks:['heat','rain','heat'],suburbs:['gusts','clear','heat'],pier:['storm','fog','clear'],airport:['clear','dust','clear']};
const CALM=Object.freeze({});
const element=(arena,sky)=>SKIES[arena]?.[sky||0]||null;
const rules=s=>ELEMENTS[s.element]||CALM;
// The wind blows on match time: a warning, a shove, then a rest. Each gust
// comes from its own side.
const GUST={every:17,first:9,warn:1.7,blow:2.3};
function gust(s){
 const force=rules(s).gust;
 if(!force||s.time<GUST.first)return null;
 const t=s.time-GUST.first,n=Math.floor(t/GUST.every),at=t-n*GUST.every;
 if(at>GUST.warn+GUST.blow)return null;
 const on=at-GUST.warn;
 return {n,a:(n*2.399+.6)%(Math.PI*2),force:on<0?0:force*ramp(on,0,.35)*(1-ramp(on,GUST.blow-.7,GUST.blow)),warn:on<0};
}
function weather(s){
 const time=s.time,coast=s.arena==='pier',arid=s.arena==='drivein',clear=s.arena==='airport',t=time%96;
 const storm=ramp(t,14,33)*(1-ramp(t,49,68));
 const rain=(coast?.26:arid||clear?.02:.1)+(coast?.74:arid?.54:clear?.30:.88)*ramp(t,3,25)*(1-ramp(t,52,77));
 const wet=(coast?.34:arid?.04:clear?.10:.16)+(coast?.65:arid?.55:clear?.36:.82)*ramp(t,5,44)*(1-ramp(t,62,96));
 const phase=(time+(coast?2:0))%9.7;
 const lightning=storm*Math.max(0,1-phase*6,.62-Math.abs(phase-.27)*7);
 const now={rain,wet,storm,lightning,fog:clamp((coast?.26:.12)+.38*storm+.19*Math.sin(t*Math.PI/48)**2)};
 const E=rules(s);
 if(E.wet){now.rain=Math.max(rain,.72);now.wet=Math.max(wet,E.wet);}
 if(E.dry){now.rain=Math.min(rain,.02);now.wet=Math.min(wet,.05);now.storm=now.lightning=0;}
 return now;
}
// A knockout only goes to the car that provided a recent shove. A glancing
// brush, a distant gunshot or a late visit to the same spot cannot claim it.
function hazard(s,c,kind,x,y,strike){
 if(!c.hp||!s.matchRules||!(c.shoveUntil>s.time)||!s.cars[c.shovedBy]||
    c.shovedBy===c.id||c.safeUntil>s.time||c.shield>0||c.juggernaut>0)return false;
 if(kind==='water'){c.sunk=true;c.sunkAt=s.time;}
 if(kind==='electric'){
  (s.arcs??=[]).push({x1:x,y1:y,z1:36+(c.roadZ||0),x2:c.x,y2:c.y,z2:10+(c.z||0),color:'#82fcff',life:.5});
 }
 strike(c,Math.max(1,c.maxHp)*4,c.shovedBy,x,y,kind);
 if(c.hp){delete c.sunk;delete c.sunkAt;}
 return !c.hp;
}
function barrier(s,c,p,strike){
 if(!(c.shoveUntil>s.time)||c.z>(c.roadZ||0)+26)return false;
 const water=p.style==='water'||p.style==='lake';
 const kind=water?'water':p.visual==='machine'||p.name==='CRUSHER YARD'?'crusher':
  p.trigger==='empBlast'||p.trigger==='arcBurst'?'electric':'';
 if(!kind)return false;
 const x=Math.max(p.x,Math.min(p.x+p.w,c.x)),y=Math.max(p.y,Math.min(p.y+p.h,c.y));
 const dx=x-c.x,dy=y-c.y;
 if(dx*c.vx+dy*c.vy<40*Math.hypot(dx,dy))return false;
 if(!hazard(s,c,kind,x,y,strike))return false;
 if(water){
  const k=27/Math.max(1,Math.hypot(dx,dy));
  c.x=x+dx*k;c.y=y+dy*k;
 }
 return true;
}
// A hulk keeps only the fields needed for physics and rendering, not the
// departed driver's AI, respawn timers or inventory. Matches have at most
// twelve drivers and three lives per driver, so the list is naturally bounded.
function leave(s,c){
 if(!s.hulks||c.sunk)return;
 const {id,type,spec,x,y,a,roadZ=0,deck=-1,maxHp,metal,paint,wrap,lostWheel,doorSide}=c;
 s.hulks.push({id,type,spec,x,y,a,roadZ,deck,z:c.z||0,maxHp,metal,paint,wrap,lostWheel,doorSide,
  ...(c.fit?{fit:c.fit}:{}),hp:0,born:s.time,vx:c.vx*.36,vy:c.vy*.36,fuel:17,spin:0,
  ...(c.burning>0?{cookAt:s.time+2.4,burnBy:c.burnBy??-1}:{})});
}
const raw=(s,a,b)=>Math.abs((a.z||0)-(b.z||0));
function pushHulks(s,dt,push,contact,blasts,apart=raw){
 if(!s.hulks?.length||!contact)return;
 for(const h of s.hulks){
  if(h.cookAt<=s.time&&h.blastAt==null)hulkHit(s,h,h.fuel,h.burnBy,blasts);
  if(h.z>h.roadZ)h.z=Math.max(h.roadZ,h.z-dt*205);
  if(Math.abs(h.vx)+Math.abs(h.vy)>.5){
   if(!push(s,h,h.x+dt*h.vx,h.y+dt*h.vy)){h.vx*=-.16;h.vy*=-.16;}
   const drag=Math.exp(-dt*2.9);h.vx*=drag;h.vy*=drag;
  }
  if(Math.abs(h.spin)>.001){h.a+=h.spin*dt;h.spin*=Math.exp(-dt*2.9);}
  for(const c of s.cars){
   if(!c.hp||Math.abs(c.x-h.x)>96||Math.abs(c.y-h.y)>96||apart(s,c,h)>31)continue;
   const hit=contact(c,h);if(!hit)continue;
   const {nx,ny,depth}=hit;
   const fraction=c.spec.mass/(c.spec.mass+h.spec.mass*.8);
   const move=(car,d)=>push(s,car,car.x+nx*d,car.y+ny*d);
   const shifted=move(h,depth*fraction);
   if(!move(c,shifted?depth*(fraction-1):-depth)&&shifted)move(h,depth*(1-fraction));
   const v=Math.max(0,(c.vx-h.vx)*nx+(c.vy-h.vy)*ny);
   if(v>0){
    const kick=v*fraction*1.08;
    h.vx+=nx*kick;h.vy+=ny*kick;
    h.spin=Math.max(-2,Math.min(2,(ny*Math.cos(h.a)-nx*Math.sin(h.a))*v*.009));
    c.vx-=nx*v*(1-fraction);c.vy-=ny*v*(1-fraction);
   }
  }
 }
 // A pile-up can shove one shell into another. Resolve each pair once.
 for(let i=0;i<s.hulks.length;i++)for(let j=i+1;j<s.hulks.length;j++){
  const a=s.hulks[i],b=s.hulks[j];
  if(Math.abs(a.x-b.x)>90||Math.abs(a.y-b.y)>90||apart(s,a,b)>31)continue;
  const hit=contact(a,b);if(!hit)continue;
  const {nx,ny,depth}=hit,share=a.spec.mass/(a.spec.mass+b.spec.mass);
  const moved=push(s,a,a.x-nx*depth*(1-share),a.y-ny*depth*(1-share));
  const d=moved?depth*share:depth;
  if(!push(s,b,b.x+nx*d,b.y+ny*d)&&moved)push(s,a,a.x-nx*d,a.y-ny*d);
  const v=Math.max(0,(a.vx-b.vx)*nx+(a.vy-b.vy)*ny);
  a.vx-=v*nx*(1-share);a.vy-=v*ny*(1-share);b.vx+=v*nx*share;b.vy+=v*ny*share;
 }
}
// Segment versus oriented body, including the travel of a high-speed round.
function entry(h,x,y,u,v,z){
 if(Math.abs(z-(h.z||0))>24)return Infinity;
 const dx=x-h.x,dy=y-h.y,cs=Math.cos(h.a),sn=Math.sin(h.a);
 const [len,width]=Dynamics.dimensions(h.type);
 let lo=0,hi=1;
 for(const [a,b,r] of [[dx*cs+dy*sn,(u-x)*cs+(v-y)*sn,len],[-dx*sn+dy*cs,-(u-x)*sn+(v-y)*cs,width]]){
  if(Math.abs(b)<1e-7){if(Math.abs(a)>r)return Infinity;continue;}
  const t=(-r-a)/b,k=(r-a)/b;lo=Math.max(lo,Math.min(t,k));hi=Math.min(hi,Math.max(t,k));
  if(lo>hi)return Infinity;
 }
 return lo;
}
function through(h,x,y,u,v,z){return entry(h,x,y,u,v,z)<=1;}
function hulkHit(s,h,n,owner,blasts,group){
 if(h.blastAt!=null||s.time<h.born+.35)return;
 h.fuel-=n;
 if(h.fuel>0)return;
 h.blastAt=s.time;
 blasts.push({x:h.x,y:h.y,z:h.z,r:146,maxDmg:36,owner,kind:'wreckBlast',ignite:true,group});
}
function cover(s,shot,x,y,blasts){
 if(!s.hulks?.length)return false;
 let first=Infinity,blocker;
 const x0=Math.min(x,shot.x)-45,x1=Math.max(x,shot.x)+45,y0=Math.min(y,shot.y)-45,y1=Math.max(y,shot.y)+45;
 for(const h of s.hulks){
  if(h.x<x0||h.x>x1||h.y<y0||h.y>y1)continue;
  const t=entry(h,x,y,shot.x,shot.y,shot.z||0);
  if(t<first){blocker=h;first=t;}
 }
 if(!blocker)return false;
 const power=shot.breaker||shot.kind==='rail'||shot.kind==='mortar'?24:shot.kind==='seeker'?18:shot.power?11:5;
 shot.x=x+(shot.x-x)*first;shot.y=y+(shot.y-y)*first;
 hulkHit(s,blocker,power,shot.owner,blasts);shot.life=0;return true;
}
const explosive=q=>q.kind==='seeker'||q.kind==='mortar'||q.kind==='napalm';
// Relative motion catches crossing paths even when neither end point is close.
// Test only gunfire against live ordnance, never two rounds from one spread.
function intercept(s,dt,blasts,blocked,allies){
 if(!s.shots.length)return;
 const targets=s.shots.filter(q=>q.life>0&&explosive(q));
 for(const q of s.mines)if(q.life>0&&q.kind==='mine')targets.push(q);
 if(s.remotes)for(const q of s.remotes)if(q.life>0)targets.push(q);
 if(!targets.length)return;
 for(const b of s.shots){
  if(b.life<=0||explosive(b))continue;
  let found,first=2;
  for(const q of targets){
   if(q.life<=0||b.owner===q.owner||allies?.(s,b.owner,q.owner)||Math.abs((b.z||0)-(q.z||0))>16)continue;
   const x=q.x-b.x,y=q.y-b.y;
   const u=(b.vx-(q.vx||0))*dt,v=(b.vy-(q.vy||0))*dt;
   if(Math.abs(x)>15+Math.abs(u)||Math.abs(y)>15+Math.abs(v))continue;
   const t=clamp((x*u+y*v)/(u*u+v*v||1));
   if(t>=first||(x-u*t)**2+(y-v*t)**2>(explosive(q)?11:15)**2)continue;
   if(blocked(s,b,q))continue;
   found=q;first=t;
  }
  if(!found)continue;
  const q=found;
  b.life=q.life=0;
  if(s.remotes?.includes(q)&&s.cars[q.owner])s.cars[q.owner].armedRemote=0;
  const x=q.x+(q.vx||0)*dt*first,y=q.y+(q.vy||0)*dt*first;
  blasts.push({x,y,z:q.z||0,r:75,maxDmg:16,owner:b.owner,kind:'intercept',ignite:q.kind==='napalm'});
  s.events.push({type:'intercept',x,y,car:b.owner});
 }
}
return {ELEMENTS,element,rules,gust,weather,hazard,barrier,leave,pushHulks,through,hulkHit,cover,intercept};
});
