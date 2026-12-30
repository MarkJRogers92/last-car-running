// Eleven optional two-beat tricks. Only a verified second action pays out.
// This book lives on the board, never on a car that can respawn.
(function(root,factory){
 const api=factory(typeof module==='object'?require('./dynamics.js'):root.LCRDynamics||root.Wreck?.Dynamics);
 if(typeof module==='object')module.exports=api;else root.LCRAirwaves=api;
})(globalThis,function(Dynamics){
'use strict';
const tricks=[
 ['Return to Sender','Sidecut, then land a shot within 2 seconds.','FIRE AFTER SIDECUT'],
 ['Tow Away','Pull a rival, then ram that car within 2 seconds.','RAM THE HOOKED CAR'],
 ['Party Crasher','Catch a rival in Confetti, then shoot that car.','SHOOT THE TRAPPED CAR'],
 ['Quick Exit','Hairpin at speed, then boost out at 50 mph.','BOOST TO 50 MPH'],
 ['Flatline','Land an EMP, then shoot the stalled rival.','SHOOT THE STALLED CAR'],
 ['Freight Train','Use Afterburner to ram two rivals in one rush.','RAM TWO RIVALS'],
 ['Rip Current','Hit a rival with Riptide, then shoot that car.','SHOOT THE SWEPT CAR'],
 ['Fire Slide','Catch a rival in Crossfire during a drift.'],
 ['Express Lane','Charge Rush Hour, then slingshot through a rival.'],
 ['Pinball Wizard','Bank off a wall with Kickback, then land the charged shot.','LAND THE BREAKER'],
 ['Back to School','Stop a rival with the sign, then reverse into that car.','REVERSE INTO THE STOPPED CAR']
].map(([name,task,hint])=>({name,task,hint}));
function begin(s){s.tricks={count:0,armed:null,last:null};}
function arm(s,span,id=-1){
 const t=s.tricks;
 if(!t)return;
 if(id>=0&&t.armed?.at===s.time){t.armed.targets.push(id);return;}
 t.armed={at:s.time,until:s.time+span,targets:id<0?[]:[id]};
 const p=s.cars[0],hint=tricks[p.type].hint;
 if(hint&&s.time>=(t.nextHint||0)){
  t.nextHint=s.time+6;
  s.events.push({type:'signatureReady',hint,car:0,x:p.x,y:p.y,duration:span});
 }
}
function complete(s,target){
 const p=s.cars[0],t=s.tricks;
 if(!t||!p.hp||s.time-(t.last?.at??-100)<1.5)return;
 t.count++;t.armed=null;
 const name=tricks[p.type].name;
 t.last={at:s.time,name,target};
 p.boost=Math.min(100,p.boost+15);
 s.events.push({type:'signature',car:0,target,name,x:p.x,y:p.y});
}
function special(s,speed){
 switch(s.cars[0].type){
  case 0:arm(s,2);break;
  case 3:if(speed>125)arm(s,2);break;
  case 5:if(s.cars[0].ramBoost>0)arm(s,s.cars[0].ramBoost);break;
 }
}
function slide(s){if(s.cars[0].type===7)arm(s,.32);}
function rebound(s){arm(s,2.6);}
function drive(s,boosting){
 const p=s.cars[0],t=s.tricks,a=t?.armed;
 if(!a)return;
 if(!p.hp||s.time>a.until){t.armed=null;return;}
 if(p.type===3&&boosting&&Math.hypot(p.vx,p.vy)>=50/.28)complete(s,0);
}
const shots=new Set(['shot','breaker','ricochet','rearFire','rail','seeker','scatter','napalm','mortar','ambush']);
function hit(s,c,kind,reverse=false,shot){
 const p=s.cars[0],t=s.tricks;
 if(!t||!p.hp||!c.id)return;
 const id=c.id,type=p.type;
 if(type===1&&kind==='special')return arm(s,2,id);
 if(type===2&&kind==='decoy')return arm(s,2.4,id);
 if(type===4&&kind==='special')return arm(s,1.1,id);
 if(type===6&&kind==='riptide')return arm(s,2.5,id);
 if(type===10&&kind==='crossingGuard'&&c.stopBrake>0)return arm(s,2.6,id);
 if(type===8&&(kind==='fareRush'||kind==='ram'&&p.fareRush>0))return complete(s,id);
 const a=t.armed;
 if(!a||s.time>a.until)return;
 if(type===5&&kind==='ram'){
  if(!a.targets.length)a.targets.push(id);
  else if(a.targets[0]!==id)complete(s,id);
  return;
 }
 if(a.targets.length&&!a.targets.includes(id))return;
 if(shot&&shot.firedAt<=a.at)return;
 if(type===4&&!(c.empStall>0))return;
 if(type===0&&shots.has(kind)||type===1&&kind==='ram'||[2,4,6].includes(type)&&shots.has(kind)||
   type===7&&kind==='crossfire'||type===9&&(shot?.breaker||kind==='breaker')||
   type===10&&kind==='ram'&&reverse)complete(s,id);
}
// Solve for a constant-velocity intercept, accounting for the muzzle offset.
// The hollow diamond is a guide only. Bullets never steer toward this point.
function lead(p,t,speed,life){
 const x=t.x-p.x,y=t.y-p.y,vx=t.vx||0,vy=t.vy||0;
 const a=vx*vx+vy*vy-speed*speed,b=2*(x*vx+y*vy-31*speed),c=x*x+y*y-31*31;
 const disc=b*b-4*a*c;
 if(c<=0||disc<0)return null;
 const d=Math.sqrt(disc),dt=Math.abs(a)<1e-6?-c/b:Math.min(...[(-b-d)/(2*a),(-b+d)/(2*a)].filter(n=>n>0));
 if(!(dt>0&&dt<=life))return null;
 return {x:t.x+vx*dt,y:t.y+vy*dt,z:t.z||0,dt};
}
function incoming(s,id=0,blocked,ready){
 const p=s.cars[id];let threat=null,urgent=false,first=Infinity;
 for(const b of s.shots){
  if(b.lock!==id||b.life<=0)continue;
  const dx=b.x-p.x,dy=b.y-p.y,d=Math.hypot(dx,dy);
  const a=Math.atan2(dy,dx)-p.a,side=Math.sin(a);
  const direction=Math.abs(side)>.58?(side>0?'RIGHT':'LEFT'):Math.cos(a)>0?'AHEAD':'BEHIND';
  // Use relative speed: a car meeting the shot head on has far less time.
  const closing=-(dx*(b.vx-p.vx)+dy*(b.vy-p.vy))/Math.max(1,d);
  // A nose-on bus catches a seeker earlier than a side-on coupe.
  const [length,width]=Dynamics?.dimensions(p.type)||[22,22];
  const edge=1/Math.max(Math.abs(Math.cos(a))/length,Math.abs(side)/width);
  const eta=closing>0?Math.max(0,d-edge)/closing:Infinity;
  const candidate={direction,angle:a,distance:d,kind:b.kind,returned:!!b.returned,eta,life:b.life};
  // A shield can stop both. Show the brief return window even behind a nearer bolt.
  const can=!!ready?.(p,candidate),time=eta<b.life?eta:Infinity;
  if(threat&&(can!==urgent?!can:time>first||time===first&&d>=threat.distance))continue;
  if(blocked?.(s,b,p))continue;
  threat=candidate;urgent=can;first=time;
 }
 return threat;
}
return {tricks,begin,special,slide,rebound,drive,hit,lead,incoming};
});
