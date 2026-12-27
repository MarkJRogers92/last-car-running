// Moving objectives for Pirate Radio and Convoy. Simulation only.
(function(root,factory){
 const api=factory(typeof module==='object'?require('./arenas.js'):root.LCRArenas);
 if(typeof module==='object')module.exports=api;else root.LCRTraffic=api;
})(typeof globalThis==='object'?globalThis:this,function(A){
'use strict';
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),angle=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x);
// Each loop stays on lower streets, including under the viaducts. Keep
// road turns clear of walls, shutters and transfers. The convoy ends
// earlier along the same path, with the exact delivery line on the map.
const routes={
 mall:[[-1260,465],[-870,465],[-740,310],[-540,-230],[-535,-390],[-560,-2150],[3080,-2150],[3080,1390],[-2390,1390],[-2390,465]],
 fossil:[[-1320,465],[-275,465],[-275,1640],[1400,1640],[1800,1710],[2140,2000],[4640,2000],[4640,-1240],[2470,-1240],[1910,-720],[-410,-720],[-940,-976],[-2600,-976],[-3000,-1170],[-3000,465]],
 drivein:[[-1350,465],[-524,465],[-524,-1450],[3700,-1450],[3700,1760],[2290,1760],[1550,1260],[-290,1120],[-2350,1120],[-2350,465]],
 ironworks:[[-1440,465],[-430,465],[-430,-1180],[1995,-1180],[1995,1950],[-3075,1950],[-3075,465]],
 // Use the north lane past East Valley so following the truck clears the jump.
 suburbs:[[-1380,465],[-410,465],[-410,2550],[1700,2550],[1700,400],[4150,400],[4150,1290],[2400,1290],[2060,1480],[-500,1480],[-980,1330],[-2050,1330],[-2050,465]],
 pier:[[-1400,465],[3450,465],[3450,1260],[4180,1260],[4180,-1450],[-2700,-1450],[-2700,465]],
 airport:[[-1400,300],[4300,300],[4300,-1950],[-3100,-1950],[-3100,300]]
};
const labels={
 mall:{kind:'streetTram',title:'Mall Street Tram · 87.3 FM'},
 fossil:{kind:'quarryHauler',title:'Fossil Quarry Hauler · 87.3 FM'},
 drivein:{kind:'projectionTruck',title:'Drive-In Projection Truck · 87.3 FM'},
 ironworks:{kind:'armoredFreight',title:'Ironworks Armored Freight · 87.3 FM'},
 suburbs:{kind:'runawayBus',title:'Hillcrest Runaway Bus · 87.3 FM'},
 pier:{kind:'harborLaunch',title:'Blackwater Harbor Launch · 87.3 FM'},
 airport:{kind:'fuelBowser',title:'Redeye Fuel Bowser · 87.3 FM'}
};
function mix(a,b,t){return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t};}
function smoothLoop(id){
 const marks=routes[id].map(([x,y])=>({x,y})),n=marks.length,out=[];
 for(let i=0;i<n;i++){
  const p=marks[i],before=marks[(i+n-1)%n],after=marks[(i+1)%n];
  // A short quadratic turn keeps the cab from snapping through 90 degrees.
  const reach=Math.min(118,dist(before,p)*.35,dist(after,p)*.35);
  const a=mix(p,before,reach/dist(before,p)),b=mix(p,after,reach/dist(after,p));
  for(let j=0;j<=8;j++){
   const t=j/8;
   out.push(mix(mix(a,p,t),mix(p,b,t),t));
  }
 }
 return out;
}
function pointAt(path,d){
 for(let i=0;i<path.length;i++){
  const a=path[i],b=path[(i+1)%path.length],len=dist(a,b);
  if(d<=len)return {...mix(a,b,d/len),a:angle(a,b)};
  d-=len;
 }
 return {...path[0],a:angle(path[0],path[1])};
}
function travel(s,q){
 const p=pointAt(q.path,q.d);
 p.z=A.terrainAt(s,p.x,p.y).z;
 Object.assign(q.target,p);Object.assign(q.zone,p);
}
function nearSignal(s,b){
 const car=s.cars[0],crowd=s.cars.slice(1).filter(c=>c.hp>0);
 let best=Infinity;
 for(let d=0;d<b.length;d+=120){
  const p=pointAt(b.path,d),away=dist(car,p);
  const score=Math.abs(away-760)+Math.max(0,360-Math.min(...crowd.map(c=>dist(c,p))))+
   (Math.cos(angle(car,p)-car.a)<0?255:0)+(A.passable(s,car,p,20)?0:520);
  if(score<best){best=score;b.d=d;}
 }
 travel(s,b);
}
function beginRadio(s,id=s.arena||'mall'){
 if(s.broadcast)return s.broadcast;
 if(!s.full||!s.matchRules||s.explore||s.sprint||s.fuse||s.rush||s.onslaught||s.race||s.convoy||!labels[id])return null;
 const path=smoothLoop(id),length=path.reduce((n,p,i)=>n+dist(p,path[(i+1)%path.length]),0);
 const b=s.broadcast={target:{...labels[id]},zone:{r:190,title:'87.3 FM',moving:true},path,length,d:0,speed:112,
  starts:s.time+16,end:s.time+76,owner:-1,contest:[],points:s.cars.map(()=>0),warned:false,
  scoreClock:0,takeover:0,nextTakeover:0,done:false,winner:null};
 travel(s,b);
 return b;
}
function beginConvoy(s,id=s.arena||'mall',opts={}){
 if(s.convoy)return s.convoy;
 if(!s.full||s.cars.length!==6||s.explore||s.sprint||s.fuse||s.onslaught||s.night||s.air||s.race||s.broadcast||!labels[id])return null;
 const loop=smoothLoop(id),path=[loop[0]],attack=!!opts.attack,team=s.cars.map(c=>(c.id+Number(attack))%2);
 const length=14600;
 let left=length;
 for(const p of loop.slice(1)){
  const prev=path.at(-1),len=dist(p,prev);
  if(len>=left){path.push(mix(prev,p,left/len));break;}
  path.push(p);left-=len;
 }
 const q=s.convoy={path,length,d:0,speed:0,attack,team,progress:0,clock:125,carrierHP:100,done:false,winner:null,
  lastDamage:-99,escortTime:0,defenders:0,attackers:0,
  ringTime:s.cars.map(()=>0),damageBy:s.cars.map(()=>0),
  target:{kind:'convoy',title:attack?'Raid the carrier':'Escort the carrier'},zone:{r:245,title:'Convoy',moving:true}};
 travel(s,q);
 const placed=[];
 for(const c of s.cars){
  c.team=team[c.id];
  // One team starts alongside the carrier and the pursuers start behind.
  const spot=spawnPoint(s,q,c,placed,true);
  if(spot)Object.assign(c,spot);
  placed.push(c);
 }
 q.grid=s.cars.map(c=>({...c}));
 tickConvoy(s,0);
 return q;
}
function allied(s,a,b){const q=s.convoy;return !!q&&a!==b&&q.team[a]!==undefined&&q.team[a]===q.team[b];}
function event(s,type,data){s.events.push({type,...data});}
function present(s,c,q){
 return c.hp>0&&!(c.safeUntil>s.time)&&!c.flight&&Math.abs((c.z||0)-q.zone.z)<32&&dist(c,q.zone)<q.zone.r;
}
function towards(s,c,p,aim){
 const via=A.route(s,c,p),t=via&&dist(c,via)>50?via:p;
 const gap=p=>Math.atan2(Math.sin(angle(c,p)-c.a),Math.cos(angle(c,p)-c.a));
 const turn=gap(t),speed=Math.hypot(c.vx,c.vy);
 if(c.stuck>.45&&!(c.trafficBack>s.time)){
  c.stuck=0;c.trafficBack=s.time+.88;c.way=null;
 }
 if(c.trafficBack>s.time)return {gas:-1,steer:clamp(turn,-.5,.5),fire:false};
 const range=aim?dist(c,aim):Infinity,error=aim?Math.abs(gap(aim)):Math.PI;
 const close=dist(c,p)<125;
 const brake=(Math.abs(turn)>1.1&&speed>205)||(close&&speed>200);
 return {
  gas:brake?-.7:close?.5:1,steer:clamp(turn*2.5,-1,1),drift:Math.abs(turn)>.95&&speed>190,
  boost:!brake&&!close&&Math.abs(turn)<.2&&dist(c,t)>300&&speed<365&&c.boost>24,
  fire:range<565&&error<.22,rear:range<280&&error>2.94&&c.boost>46,
  special:range<200&&error<.48&&aim?.id!==undefined
 };
}
function ai(s,c,base={}){
 if(c.hp<=0)return base;
 const q=s.convoy,b=s.broadcast;
 const emergency=c.hp<c.maxHp*.31;
 if(!q){
  if(!b||b.done||s.time<b.starts||c.id===0||c.boss||emergency||s.duel||c.safeUntil>s.time)return base;
  // Leave hunters, grudge cars and the rest of the field free to fight.
  if(c.tow||c.chargeUp||c.windup||c.reckoning||c.id===s.vendetta||c.id===s.rematch)return base;
  const order=s.cars.filter(v=>v.id&&!v.boss&&v.hp>0&&!v.backAt).sort((a,d)=>dist(a,b.target)-dist(d,b.target));
  if(order.indexOf(c)>=(b.owner===0?2:1)||dist(c,b.target)>1950)return base;
 }
 const t=(q||b).target;
 const enemy=s.cars.filter(v=>v!==c&&v.hp>0&&!(v.cloak>0||v.safeUntil>s.time)&&!allied(s,c.id,v.id))
  .sort((a,b)=>dist(c,a)-dist(c,b))[0];
 if(!q)return towards(s,c,t,enemy);
 const def=q.team[c.id]===0,wing=Math.floor(c.id/2),side=wing===2?-1:1;
 if(emergency){
  const repair=s.pickups.filter(x=>x.kind==='repair'&&x.ready<=s.time&&dist(c,x)<670)
   .sort((a,b)=>dist(c,a)-dist(c,b))[0];
  if(repair)return towards(s,c,repair,enemy);
 }
 const fight=enemy&&dist(c,enemy)<445&&dist(enemy,t)<520;
 // Keep one driver on the carrier when the other two take an opening.
 if(fight&&(wing===2||def&&wing===1&&dist(c,t)<250&&q.defenders>1))return towards(s,c,enemy,enemy);
 if(!def){
  const act=towards(s,c,t,t),range=dist(c,t);
  if(wing===1&&range>90&&range<275&&c.boost>35&&!c.ram&&act.fire&&Math.abs(act.steer)<.32){
   act.gas=1;act.boost=true;
  }
  return act;
 }
 const u=Math.cos(t.a),v=Math.sin(t.a),across=wing?side*112:0,along=wing?28:-100;
 const cover={x:t.x+along*u-across*v,y:t.y+along*v+across*u};
 return towards(s,c,A.passable(s,t,cover,30)?cover:t,enemy);
}
function tickRadio(s,dt){
 const b=s.broadcast;if(!b||b.done)return;
 if(!b.warned&&s.time>=b.starts-4){
  nearSignal(s,b);b.warned=true;event(s,'broadcastWarn',{x:b.target.x,y:b.target.y});
 }
 if(s.time<b.starts)return;
 if(s.time>=b.end){finishRadio(s,'timer');return;}
 if(!b.live){b.live=true;event(s,'broadcastStart',{x:b.zone.x,y:b.zone.y});}
 b.d=(b.d+b.speed*dt)%b.length;travel(s,b);
 const ids=s.cars.filter(c=>present(s,c,b)).map(c=>c.id);
 b.contest=ids;
 const owner=ids.length>1?-2:ids[0]??-1;
 if(owner!==b.owner){
  b.owner=owner;b.scoreClock=0;
  if(owner===-2)event(s,'broadcastContested',{x:b.zone.x,y:b.zone.y});
 }
 if(owner<0)return;
 b.scoreClock+=dt;
 if(b.scoreClock>=2.5){
  const n=Math.floor(b.scoreClock/2.5);b.scoreClock-=n*2.5;b.points[owner]+=n*10;
  const car=s.cars[owner];car.boost=Math.min(100,car.boost+9*n);
  event(s,'broadcastPoint',{car:owner,points:b.points[owner],x:b.zone.x,y:b.zone.y});
  if(s.time>=b.nextTakeover&&owner===0){
   b.nextTakeover=s.time+14;b.takeover++;
   event(s,'broadcastTakeover',{car:owner,track:b.takeover%2?'live':'rival',duration:8,x:b.zone.x,y:b.zone.y});
  }
 }
}
function finishRadio(s,reason='match'){
 const b=s.broadcast;if(!b||b.done)return false;
 const high=Math.max(...b.points),leaders=b.points.map((n,i)=>n===high?i:-1).filter(i=>i>=0);
 const winner=high===0?null:leaders.length===1?leaders[0]:leaders.includes(b.owner)?b.owner:null;
 b.done=true;b.winner=winner;b.reason=reason;
 if(winner!==null){
  b.points[winner]+=20;
  const car=s.cars[winner];car.boost=Math.min(100,car.boost+20);
  b.takeover++;event(s,'broadcastTakeover',{car:winner,track:'final',duration:10,x:b.zone.x,y:b.zone.y});
 }
 event(s,'broadcastFinal',{winner,reason,points:winner===null?0:b.points[winner],bonus:winner===null?0:20,x:b.zone.x,y:b.zone.y});
 return true;
}
function spawnPoint(s,q,c,occupied,start){
 const t=q.target,u=Math.cos(t.a),v=Math.sin(t.a),b=s.bounds;
 const lane=[0,1,-1][Math.floor(c.id/2)],gap=(q.team[c.id]?(start?600:440):135)+Math.abs(lane)*98;
 for(const back of [gap,gap-60,gap+90,180,285,410,545,660,810,-190,-330]){
  for(const side of [lane*77,0,70,-70,130,-130]){
   const x=t.x-u*back-v*side,y=t.y-v*back+u*side;
   if(x<b.left+32||x>b.right-32||y<b.top+32||y>b.bottom-32)continue;
   const p={x,y};
   if(occupied.some(v=>dist(p,v)<54)||s.portals.some(v=>dist(p,v)<80))continue;
   if(s.props.some(o=>!o.broken&&A.boxDistance(x,y,o)<36)||!A.passable(s,p,t,24))continue;
   const z=A.terrainAt(s,x,y).z;
   return {x,y,z,roadZ:z,deck:-1,a:t.a};
  }
 }
 return null;
}
function finishConvoy(s,q,winner){
 if(q.done)return;
 q.done=true;q.winner=winner;
 event(s,'convoyWin',{winner,progress:q.progress,x:q.target.x,y:q.target.y});
}
function wreck(s,c,by=-1){
 const q=s.convoy;
 if(!q||q.done||c.trafficReturn>s.time||c.hp>0)return false;
 c.trafficReturn=s.time+1.45;
 event(s,'convoyHit',{car:c.id,by,progress:q.progress,x:c.x,y:c.y});
 return true;
}
function hitConvoy(s,by,damage=10,contact){
 const q=s.convoy;
 if(!q||q.done||q.team[by]!==1||!Number.isFinite(damage)||damage<=0)return false;
 // Escorts shield the cargo. Clearing them out opens a damage window.
 const applied=Math.min(q.carrierHP,Math.min(16,damage*.104)*(q.defenders ? .5 : 1));
 q.damageBy[by]+=applied;
 q.carrierHP=Math.max(0,q.carrierHP-applied);q.lastDamage=s.time;
 const {x,y}=contact||q.target;
 event(s,'convoySabotage',{car:by,damage:applied,carrierHP:q.carrierHP,x,y});
 if(q.carrierHP<=0)finishConvoy(s,q,1);
 return true;
}
// The carrier is a long truck. Find the closest point on its centerline,
// then measure how fast the bumper is gaining on that part of the truck.
function ramConvoy(s,c){
 const q=s.convoy;
 if(!q||q.done||q.team[c.id]!==1||!c.hp||c.ram||c.safeUntil>s.time)return false;
 const t=q.target,x=t.x-c.x,y=t.y-c.y;
 if(x*x+y*y>62*62||Math.abs((c.z||0)-t.z)>=32)return false;
 const u=Math.cos(t.a),v=Math.sin(t.a),along=clamp(x*u+y*v,-25,25);
 const dx=x-u*along,dy=y-v*along,d=Math.hypot(dx,dy);
 if(d>=36||d<1)return false;
 const nx=dx/d,ny=dy/d,approach=c.vx*nx+c.vy*ny;
 const closing=approach-(t.vx||0)*nx-(t.vy||0)*ny;
 // Equal impact energy takes less closing speed in a heavier vehicle.
 const impact=closing*Math.sqrt(c.spec.mass);
 if(approach<=0||impact<=110)return false;
 const contact={x:c.x+nx*16,y:c.y+ny*16};
 hitConvoy(s,c.id,(impact-70)*.8,contact);
 // Deflect the normal component only, so a sideswipe carries through.
 const impulse=Math.min(280,closing*1.1);
 c.vx-=nx*impulse;c.vy-=ny*impulse;c.ram=.68;
 return contact;
}
function tickConvoy(s,dt){
 const q=s.convoy;
 if(!q||q.done)return;
 q.clock=Math.max(0,q.clock-dt);q.attackers=q.defenders=0;
 for(const c of s.cars){
  if(!c.hp&&c.trafficReturn<=s.time){
   const spot=spawnPoint(s,q,c,s.cars.filter(car=>car.hp>0),false);
   if(!spot)continue;
   const grid=q.grid[c.id];
   for(const key of Object.keys(c))if(!(key in grid))delete c[key];
   Object.assign(c,grid,spot,{hp:c.maxHp,boost:85,safeUntil:s.time+.85,empStall:0,frozen:0,burning:0});
   s.remotes=s.remotes.filter(m=>m.owner!==c.id);
   if(s.stopLines)s.stopLines=s.stopLines.filter(m=>m.owner!==c.id);
   event(s,'convoyRespawn',{car:c.id,x:spot.x,y:spot.y});
  }
  if(present(s,c,q)){
   q.ringTime[c.id]+=dt;
   if(q.team[c.id])q.attackers++;else q.defenders++;
  }
 }
 if(q.defenders&&!q.attackers)q.escortTime+=dt;
 const t=q.target,x=t.x,y=t.y;
 // Ease off before a bend and carry speed briefly as crews enter or leave.
 const ahead=pointAt(q.path,Math.min(q.length,q.d+135));
 const cruise=q.defenders?(q.attackers?175:250):q.attackers?35:70;
 const cornerSpeed=Math.max(125,250*Math.cos(ahead.a-t.a));
 const goal=Math.min(cruise,cornerSpeed);
 q.braking=goal<q.speed-8;
 q.speed+=clamp(goal-q.speed,-260*dt,115*dt);
 q.d=Math.min(q.length,q.d+q.speed*dt);q.progress=q.d/q.length*100;
 travel(s,q);
 if(dt>0){t.vx=(t.x-x)/dt;t.vy=(t.y-y)/dt;}
 if(q.progress>=100)finishConvoy(s,q,0);
 else if(q.clock<=0)finishConvoy(s,q,1);
}
function tick(s,dt=1/60){if(s.broadcast)tickRadio(s,dt);if(s.convoy)tickConvoy(s,dt);}
function status(s){
 const b=s.broadcast;
 if(b&&!b.done){
  if(!b.warned)return '87.3 FM incoming';
  if(s.time<b.starts)return 'Hijack 87.3 FM';
  if(b.contest?.length>1)return '87.3 FM contested';
  if(b.owner>=0)return `87.3 FM · ${s.cars[b.owner]?.spec?.name||'Rival'} on air`;
  return 'Follow the 87.3 FM signal';
 }
 const q=s.convoy;
 if(!q)return '';
 const playerTeam=q.attack?1:0;
 if(q.done)return q.winner===playerTeam?'Convoy won':'Convoy lost';
 return `Convoy ${Math.ceil(q.clock)}s · ${Math.floor(q.progress)}%`;
}
return {beginRadio,beginConvoy,finishRadio,hitConvoy,ramConvoy,tick,ai,wreck,allied,present,status};
});
