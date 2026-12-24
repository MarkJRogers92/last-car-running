'use strict';
// Deliberately limited driver for the actual 60 Hz world. Use key presses
// only, pick a new input ten times a second, and act on an older observation.
const W=require('../dist/world.js'),Sprint=require('../dist/sprint.js');
function drive(car,id,reverse,{delay=12,interval=6,recover=true}={}){
 const s=W.create(car,id,'explore','full'),p=s.cars[0];
 const r=Sprint.start(s,id,null,null,{reverse});
 let input={},recoveries=0,backUntil=0,retryUntil=0,slowest=0;
 const history=[];
 while(r.gate&&r.ticks<65*60){
  const g=r.gate,dx=g.x-p.x,dy=g.y-p.y;
  const angle=Math.atan2(dy,dx)-p.a,e=Math.atan2(Math.sin(angle),Math.cos(angle));
  const d=Math.hypot(dx,dy),v=Math.hypot(p.vx,p.vy);
  const brake=g.turn&&d<Math.max(195,v*.69)&&v>215;
  history.push({steer:Math.abs(e)>.12?Math.sign(e):0,gas:brake?-1:1,boost:Math.abs(e)<.17&&(d>365||!g.turn)});
  if(history.length>delay+1)history.shift();
  if(r.ticks%interval===0){
   input=history[0];
   if(recover&&p.stuck>.5&&r.ticks>=retryUntil){
    recoveries++;backUntil=r.ticks+60;retryUntil=backUntil+60;
   }
  }
  const keys=r.ticks<backUntil?{gas:-1,steer:0}:r.ticks<retryUntil?{...input,gas:1}:input;
  W.step(s,keys,1/60);
  slowest=Math.max(slowest,p.stuck);
  s.events.length=0;
  Sprint.tick(s);
 }
 return {car:W.GARAGE[car].name,id,reverse,ticks:r.ticks,gates:r.splits.length,recoveries,slowest};
}
function sweep(options){
 const results=[];
 for(const {id} of W.ARENAS)for(const reverse of [false,true])for(const car of W.GARAGE.keys())results.push(drive(car,id,reverse,options));
 return results;
}
if(require.main===module){
 const delay=process.argv.includes('--immediate')?0:12;
 const runs=sweep({delay,recover:!process.argv.includes('--no-recovery')});
 const missed=runs.filter(q=>q.gates!==6);
 for(const q of runs)if(q.recoveries||q.gates!==6)console.log(q);
 console.log((runs.length-missed.length)+'/'+runs.length+' finishes. '+Math.round(delay*1000/60)+' ms input delay. 10 decisions/s.');
 if(missed.length)process.exitCode=1;
}
module.exports={drive,sweep};
