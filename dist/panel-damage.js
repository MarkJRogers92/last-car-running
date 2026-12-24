'use strict';
// Local, opt-in damage state. It is stored on the car so snapshots and replays
// keep the same dents and failures without a renderer-owned registry.
(function(root){
 const clamp=(x,a,b)=>Math.max(a,Math.min(b,Number.isFinite(x)?x:a));
 const frozen=(p)=>Object.freeze(p);
 function enabled(s){return !!s?.panels;}
 function hit(s,c,sx,sy,loss,kind='impact'){
  if(!enabled(s)||!c||!(loss>0))return c?.panels;
  const old=c.panels||{}, angle=Number.isFinite(c.a)?c.a:0,dx=(Number.isFinite(sx)?sx:c.x)-c.x,dy=(Number.isFinite(sy)?sy:c.y)-c.y;
  const along=dx*Math.cos(angle)+dy*Math.sin(angle),side=dy*Math.cos(angle)-dx*Math.sin(angle),sign=side<0?-1:1;
  const sideName=sign<0?'left':'right',wear=clamp((old[sideName]||0)+loss/105,0,1);
  const front=clamp((old.front||0)+(along>0?loss/170:0),0,1),rear=clamp((old.rear||0)+(along<=0?loss/170:0),0,1);
  const marks=(old.marks||[]).slice(-7);marks.push(frozen({x:clamp(along,-42,42),y:sign*clamp(Math.abs(side),3,24),z:clamp(7+(loss%17),7,24),size:clamp(2+loss*.10,2,6),seed:((old.hits||0)*37+Math.round(loss*11))%101,kind:String(kind).slice(0,20)}));
  let tire=[...(old.tire||[0,0])],jamUntil=old.jamUntil||0,now=Number.isFinite(s.time)?s.time:0,lamps=old.lamps||[0,0,0,0];
  if(loss>=14){lamps=[...lamps];const lampIndex=along>0?(sign<0?0:1):(sign<0?2:3);lamps[lampIndex]=clamp(lamps[lampIndex]+loss/62,0,1);}
  const hardcore=!!s.mutators?.hardcore;
  // Failure triggers are rare, local and repairable; normal play is visual only.
  if(hardcore&&loss>=20&&wear>.44){
   if((old.hits||0)%3!==2){const wheel=sign<0?0:1;tire[wheel]=clamp(tire[wheel]+.32+loss/180,.0,.56);}
   if(loss>=30&&((old.hits||0)%2===1))jamUntil=Math.max(jamUntil,now+3.2);
  }
  c.panels=frozen({left:clamp(old.left||0,0,1),right:clamp(old.right||0,0,1),[sideName]:wear,front,rear,
   hits:(old.hits||0)+1,marks:frozen(marks),tire:frozen(tire),lamps:frozen(lamps),jamUntil,now,sparkUntil:loss>=12?now+.28:(old.sparkUntil||0)});
  return c.panels;
 }
 function repair(c){if(c)c.panels=undefined;}
 function tick(s,c,dt){
  const p=c?.panels;if(!p)return;
  const now=Number.isFinite(s?.time)?s.time:0,step=clamp(dt,0,.25),tire=p.tire||[0,0];
  if(!p.jamUntil&&tire[0]===0&&tire[1]===0)return;
  // Failures wind down slowly even without a repair pickup.
  c.panels=frozen({...p,tire:frozen(tire.map(x=>Math.max(0,x-step*.035))),jamUntil:p.jamUntil>now?p.jamUntil:0,now});
 }
 function drag(c){const p=c?.panels;if(!p)return 1;return clamp(1-Math.max(...(p.tire||[0,0]))*.58,.6,1);}
 function jammed(c){return !!c?.panels&&c.panels.jamUntil>(c.panels.now||0);}
 // world calls tick with the current match clock; preserve no global clock.
 const api={hit,repair,tick,drag,jammed,sideOf(c,x,y){const a=c?.a||0,side=((y-c.y)*Math.cos(a)-(x-c.x)*Math.sin(a));return side<0?'left':'right';}};
 if(typeof module==='object')module.exports=api;else root.LCRPanels=api;
})(typeof window!=='undefined'?window:globalThis);
