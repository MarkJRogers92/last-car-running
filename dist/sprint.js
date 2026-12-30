// Night Sprint uses the normal full-map car physics and fixed 60 Hz clock.
// Checkpoints are ordered, but the line between them is up to the driver.
(function(root,factory){
 const api=factory(typeof module==='object'?require('./arenas.js'):root.LCRArenas);
 if(typeof module==='object')module.exports=api;else root.LCRSprint=api;
})(globalThis,function(A){
'use strict';
const courses={
 mall:{name:'Closing Time',gold:21,points:[[-669,465],[-561,-1250],[-561,-2150],[-1420,-2150],[-1420,-1250,0],[-1420,1390]]},
 fossil:{name:'Spillway Run',gold:26,points:[[-275,465],[-275,1710],[1810,1710],[2140,465],[3390,465],[3390,2920]]},
 drivein:{name:'Last Showing',gold:35,points:[[-447,465],[-447,-1450],[1730,-1450],[1730,2520],[3700,2520,1],[5590,2520]]},
 ironworks:{name:'Gantry Express',gold:29,points:[[-350,465],[-350,1950],[1950,1950],[3450,1950,1],[5000,1950],[5000,-1100]]},
 suburbs:{name:'Summit Run',gold:27,points:[[200,465],[200,148],[1700,148],[3650,465],[3650,-1950],[1350,-1950]]},
 pier:{name:'High Roller',gold:28,points:[[-1300,465],[-1300,2640],[500,2640],[3450,2640],[3450,465],[2050,465]]},
 airport:{name:'Final Approach',gold:28,points:[[-1100,300],[300,300],[300,1980],[2300,2800],[4300,2800],[4300,300]]}
};
const radius=142,interval=6,limit=60*180;
function clock(ticks){
 const n=Math.round(ticks*100/60);
 return Math.floor(n/6000)+':'+String(Math.floor(n/100)%60).padStart(2,'0')+'.'+String(n%100).padStart(2,'0');
}
function goals(id){return [1,1.25,1.6].map(k=>Math.round(courses[id].gold*k)*60);}
function medal(id,ticks){return ['Gold','Silver','Bronze'][goals(id).findIndex(t=>ticks<=t)]||'Finished';}
function records(saved,cars){
 const valid=r=>Number.isInteger(r?.car)&&r.car>=0&&r.car<cars&&Array.isArray(r.splits)&&r.splits.length===6&&
  r.splits.every((n,i)=>Number.isSafeInteger(n)&&n>(r.splits[i-1]||0));
 const cleanByCar=raw=>{
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
  const byCar={};
  for(const [k,v] of Object.entries(raw)){
   const ci=Number(k);
   if(Number.isInteger(ci)&&String(ci)===k&&ci>=0&&ci<cars&&Number.isSafeInteger(v)&&v>0&&v<1e7)byCar[ci]=v;
  }
  return Object.keys(byCar).length?byCar:null;
 };
 const clean=r=>{
  if(!valid(r))return null;
  const entry={car:r.car,splits:r.splits},bc=cleanByCar(r.byCar);
  if(bc){
   entry.byCar=bc;
   for(const [car,end] of Object.entries(bc)){
    const splits=r.carSplits?.[car];
    if(valid({car:Number(car),splits})&&splits.at(-1)===end)(entry.carSplits??={})[car]=splits;
   }
  }
  return entry;
 };
 const out={};
 for(const id of Object.keys(courses)){
  // Both directions are independent. A driver can finish Reverse first.
  const raw=saved?.[id],forward=clean(raw),reverse=clean(raw?.rev);
  if(forward||reverse)out[id]=reverse?{...forward,rev:reverse}:forward;
 }
 return out;
}
// One pose per tenth of a second, stored separately from the career. Keep
// long runs eligible for medals and splits without growing a replay forever.
function sample(line,p){line.push(Math.round(p.x),Math.round(p.y),Math.round(p.z||0),Math.round(p.a*1000));}
function readLine(record,data){
 const end=record?.splits.at(-1);
 if(!end||end>limit||data?.end!==end||data.car!==record.car)return null;
 const a=data.line;
 return Array.isArray(a)&&a.length===4*(Math.ceil(end/interval)+1)&&a.every(n=>Number.isSafeInteger(n)&&Math.abs(n)<1e7)?a:null;
}
function pose(line,t,end){
 if(!line||t>=end)return null;
 const step=Math.floor(t/interval),i=step*4,k=(t-step*interval)/Math.min(interval,end-step*interval);
 // A portal is an instantaneous transfer, never a flight across town.
 const f=Math.hypot(line[i+4]-line[i],line[i+5]-line[i+1])>150?0:k;
 const lerp=j=>line[i+j]+(line[i+j+4]-line[i+j])*f;
 const a=line[i+3]/1000,d=line[i+7]/1000-a;
 return {x:lerp(0),y:lerp(1),z:lerp(2),a:a+Math.atan2(Math.sin(d),Math.cos(d))*f};
}
// Compare like distance with like distance, only on this leg. Decline
// a live estimate on detours, at portals, or under an elevated ghost.
function paceGap(r,p){
 const line=r.ghost,n=r.splits.length,last=r.best?.splits,begin=last?.[n-1]||0,end=last?.[n];
 if(!line||!end||r.ticks-(r.splits[n-1]||0)<54)return null;
 const speed=Math.hypot(p.vx,p.vy);
 if(speed<55)return null;
 let best=64*64,when=null,other=Infinity;
 for(let t=begin-begin%interval;t<end;t+=interval){
  const i=t/interval*4,dx=line[i+4]-line[i],dy=line[i+5]-line[i+1],d=dx*dx+dy*dy;
  if(d<25||d>150*150||dx*p.vx+dy*p.vy<.62*speed*Math.sqrt(d))continue;
  const x=p.x-line[i],y=p.y-line[i+1],k=(x*dx+y*dy)/d;
  if(k<0||k>1)continue;
  const at=t+k*Math.min(interval,last.at(-1)-t);
  if(at<begin||at>end||Math.abs((p.z||0)-line[i+2]-k*(line[i+6]-line[i+2]))>18)continue;
  const error=(x-k*dx)**2+(y-k*dy)**2;
  if(error<best){
   if(when!==null&&Math.abs(at-when)>60)other=Math.min(other,best);
   best=error;when=at;
  }else if(when!==null&&Math.abs(at-when)>60)other=Math.min(other,error);
 }
 return when===null||other<best+225?null:Math.round(r.ticks-when);
}
function courseGrid(s,id,opts){
 const course=courses[id],p=s.cars[0],reverse=!!opts?.reverse;
 const pts=opts?.custom?.points||(reverse?course.points.slice().reverse():course.points);
 // Start behind the first arch, in line with the second. Shorter run-ups
 // keep the Drive-In grid inside the east fence and Hillcrest on the plateau.
 if(reverse){
  const [[x,y],[u,v]]=pts,a=Math.atan2(v-y,u-x);
  const runUp=id==='suburbs'?200:id==='drivein'?248:600;
  p.x=x-Math.cos(a)*runUp;p.y=y-Math.sin(a)*runUp;p.a=a;
  p.z=p.roadZ=s.hills?.length?A.terrainAt(s,p.x,p.y).z:0;
 }
 return pts.map(([x,y,deck=-1],i,all)=>{
  const [u,v]=all[i-1]||[p.x,p.y],a=Math.atan2(y-v,x-u);
  const next=all[i+1],bend=next?Math.atan2(next[1]-y,next[0]-x)-a:0;
  const flip=next&&Math.cos(bend)<-.7;
  const turn=flip?0:Math.abs(Math.sin(bend))<.5?0:Math.sign(Math.sin(bend));
  const cue=!next?'Finish':flip?'Turn':turn>0?'Right':turn<0?'Left':'Straight';
  return {x,y,deck,a,turn,cue,checkpoint:i+1,title:next?'Gate '+(i+1):'Finish'};
 });
}
function start(s,id,best,ghost,opts){
 const p=s.cars[0],reverse=!!opts?.reverse,hazards=!!opts?.hazards,gates=courseGrid(s,id,opts);
 // Keep historical times, but never draw an old ghost from the other end of town.
 if(reverse&&ghost&&Math.hypot(ghost[0]-p.x,ghost[1]-p.y)>2)ghost=null;
 const run=s.sprint={id,gates,gate:gates[0],ticks:0,best,targets:goals(id),splits:[],line:[],ghost,echo:null,...(reverse?{reverse:true}:{}),...(hazards?{hazards:true}:{})};
 if(opts?.custom){run.custom=opts.custom;run.targets=[];}
 sample(run.line,p);
 // Keep only pickups that let the player push the car harder, and clear explosives unless Hazard Sprint is on.
 s.pickups=s.pickups.filter(q=>q.kind==='boost'||q.kind==='overdrive');
 if(!hazards)for(const prop of s.props)if(prop.feature==='barrel'||prop.feature==='pump')prop.broken=true;
 return run;
}
// A car must pass the ramp foot from outside before it can climb.
function missedRamp(s,p,g){
 const b=s.bridges?.[g?.deck];
 return !!b&&p.deck!==g.deck&&(p.deck>=0||Math.abs(A.bridgeUV(p,b)[0])<b.reach+19);
}
// A checkpoint can lie well past a narrow breakable shutter. Tell the
// driver how to enter the opening before a low-speed strike strands them.
function approach(s,p,g){
 if(!g||p.deck>=0)return null;
 let best=null,range=485;
 for(const q of s.props){
  if(q.broken||q.feature!=='shutter')continue;
  const x=q.x+q.w/2,y=q.y+q.h/2,dx=x-p.x,dy=y-p.y;
  const along=q.across?dy:dx,leg=q.across?g.y-p.y:g.x-p.x;
  if(Math.abs(leg)<1||along/leg<0||along/leg>1.04)continue;
  const d=Math.hypot(dx,dy);if(d>=range)continue;
  const cross=q.across?dx:dy,across=q.across?g.x-p.x:g.y-p.y;
  if(Math.abs(cross-across*along/leg)>186||Math.abs(cross)>236)continue;
  const axis=q.across?p.vy:p.vx;
  const clear=Math.abs(cross)<69&&Math.sign(axis)===Math.sign(along)&&Math.abs(axis)>=178;
  best={x,y,d,q,clear,stuck:(p.stuck||0)>.38&&d<185};
  range=d;
 }
 return best;
}
function tick(s){
 const r=s.sprint,p=s.cars[0],g=r.gate;
 if(!g)return false;
 const t=++r.ticks;
 if(r.ghost)r.echo=pose(r.ghost,t,r.ghostEnd??r.best.splits.at(-1));
 const hit=p.deck===g.deck&&Math.hypot(p.x-g.x,p.y-g.y)<=radius;
 if(t<=limit&&(t%interval===0||hit&&r.splits.length===r.gates.length-1))sample(r.line,p);
 if(!hit)return false;
 r.splits.push(t);p.boost=100;r.gate=r.gates[r.splits.length]||null;
 return true;
}
return {courses,goals,medal,radius,clock,records,courseGrid,start,tick,approach,missedRamp,paceGap,readLine,limit};
});
