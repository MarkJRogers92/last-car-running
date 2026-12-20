(function(root, factory){const api=factory();if(typeof module==='object')module.exports=api;else root.Wreck=api;})(typeof globalThis==='undefined'?this:globalThis, function(){
'use strict';
const WIDTH=1540,HEIGHT=930,TAU=2*Math.PI,HAIRPIN=1.92,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),gap=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b)),dir=a=>[Math.cos(a),Math.sin(a)];
const GARAGE=[
 {name:'Tape Deck',shape:'COUPE',color:'#e15568',accent:'#6bf9f3',turn:3.65,max:355,mass:.78,hp:92,acc:530,special:'Sidecut',desc:'Highest top speed. Snap sideways to dodge a hit.'},
 {name:'Repo Truck',shape:'TOW TRUCK',color:'#efb851',accent:'#edfa93',turn:2.76,max:290,mass:1.55,hp:135,acc:430,special:'Tow Line',desc:'Heaviest hit. Tug a nearby rival off their line.'},
 {name:'Free Sample',shape:'DELIVERY VAN',color:'#79a1f4',accent:'#f1a7f8',turn:3.08,max:329,mass:1.15,hp:112,acc:470,special:'Confetti',desc:'Stable at speed. Drop a disruptive decoy.'},
 {name:'Switchback',shape:'RALLY HATCH',color:'#83bc78',accent:'#ffce79',turn:3.38,max:315,mass:.93,hp:101,acc:489,special:'Hairpin',desc:'Hard brakes. Steer + Special to pivot sharply and shed speed. Defaults right.'}
];
const rect=(x,y,w,h,kind,drop)=>({x,y,w,h,kind,drop,hp:kind==='gate'?32:kind==='kiosk'?26:14,broken:false});
const ARENAS=[
 {id:'mall',name:'Mall After Midnight'},
 {id:'fossil',name:'Exit 96: Fossil Falls'},
 {id:'drivein',name:'Dead Air Drive-In'}
];
const fossilRoad=[[220,165],[480,165],[755,165],[1070,165],[1320,165],
 [1320,755],[1030,755],[750,755],[460,755],[220,755],
 [440,455],[620,455],[925,450],[1070,450],[740,260],[740,675]];
function fossilFields(){
 const prop=(name,...args)=>({...rect(...args),feature:name});
 return {
  spots:[[287,455,0],[1290,455,Math.PI],[755,755,-Math.PI/2],[755,155,Math.PI/2]],
  props:[
   prop('shop-north',505,275,58,109,'wall'),
   prop('shop-south',505,528,58,131,'wall'),
   prop('shop-door',505,384,58,144,'gate'),
   prop('volcano',695,354,168,230,'fountain'),
   prop('volcano',632,397,290,143,'fountain'),
   prop('ticket-booth',968,290,94,42,'kiosk'),
   prop('display-stand',1014,617,97,40,'kiosk'),
   prop('service-crate',585,458,36,36,'crate','repair'),
   prop('souvenir-cache',270,229,36,36,'crate','weapon'),
   prop('service-crate',1140,575,36,36,'crate','repair')
  ],
  pickups:[[1130,185,'weapon'],[338,770,'repair'],[1207,746,'weapon'],[407,174,'repair']].map(([x,y,kind])=>({x,y,kind,ready:0,permanent:true}))
 };
}
const driveRoad=[[170,85],[485,85],[803,85],[1040,85],[1350,85],
 [170,845],[485,845],[803,845],[1040,845],[1350,845],
 [350,465],[790,465],[1070,465],[1350,465],[350,295],[705,295],[690,630],[1260,300],[1260,625]];
function driveFields(){
 const prop=(feature,...args)=>({...rect(...args),feature});
 return {
  spots:[[225,465,0],[424,490,0],[1240,645,Math.PI],[1180,234,Math.PI]],
  props:[
   prop('screen-north',920,157,48,221,'wall'),
   prop('screen-south',920,552,48,221,'wall'),
   prop('screen-door',920,378,48,174,'gate','boost'),
   prop('projector',546,251,106,107,'wall'),
   prop('speakers',448,630,119,32,'kiosk'),
   prop('speakers',1165,398,93,29,'kiosk'),
   prop('reel',671,249,36,36,'crate','weapon'),
   prop('reel',1314,536,36,36,'crate','repair')
  ],
  pickups:[[240,742,'repair'],[839,82,'weapon'],[1090,848,'repair'],[1400,144,'weapon']].map(([x,y,kind])=>({x,y,kind,ready:0,permanent:true}))
 };
}
function create(choice=0,arena='mall',match='classic'){const s={time:0,cars:[],shots:[],crumbs:[],props:[
 rect(360,207,50,168,'wall'),rect(360,553,50,169,'wall'),rect(360,375,50,178,'gate'),
 rect(1128,207,50,168,'wall'),rect(1128,553,50,169,'wall'),rect(1128,375,50,178,'gate'),
 rect(575,254,115,54,'kiosk'),rect(850,624,115,54,'kiosk'),rect(535,509,35,35,'crate','repair'),rect(1000,386,35,35,'crate','weapon'),
 rect(1320,244,36,36,'crate','repair'),rect(190,651,36,36,'crate','weapon'),
 rect(755,402,69,113,'fountain'),rect(726,433,127,52,'fountain')
 ],pickups:[
 {x:768,y:115,kind:'repair',ready:0,permanent:true},{x:768,y:808,kind:'weapon',ready:0,permanent:true},
 {x:115,y:465,kind:'weapon',ready:0,permanent:true},{x:1410,y:465,kind:'repair',ready:0,permanent:true}
 ],mines:[],events:[],zones:[],seed:413}; let spots=[[170,435,0],[1345,500,Math.PI],[767,750,-Math.PI/2],[767,175,Math.PI/2]];
 const drive=arena==='drivein';
 if(drive||arena==='fossil'){
  const f=drive?driveFields():fossilFields();
  s.arena=arena;s.props=f.props;s.pickups=f.pickups;s.seed=drive?8730:9617;spots=f.spots;
  if(drive)s.chapter='dead-air';
 }
 // Keep the original matchups intact. Switchback runs against all three originals.
 const admission=arena==='fossil'&&match==='last-admission';
 const finale=arena==='mall'&&match==='lost-property';
 if(finale)s.chapter=match;
 const namedRival=admission||arena==='fossil'&&match==='fossil-rival';
 if(admission){
  s.chapter=match;
  spots[1]=[411,519,-.5];spots[2]=[1115,725,-Math.PI/2];spots[3]=[870,180,Math.PI/2];
  // Leave turning room behind the repair. The photo set guards the long
  // north detour and can be punched out for a shorter firing lane.
  for(const p of s.props)if(p.feature==='volcano')p.x+=78;
  s.props.push({...rect(773,210,24,144,'scenery'),feature:'backdrop'});
 }
 if(!Number.isInteger(choice)||choice<0||choice>=GARAGE.length)choice=0;
 const featured=finale?1:drive?2:namedRival?3:null;
 const lineup=featured===null?null:[choice,featured,...[0,1,2,3].filter(k=>k!==choice&&k!==featured).slice(0,2)];
 s.cars=spots.map(([x,y,a],i)=>{const k=lineup?lineup[i]:i===0?choice:(choice+i-Number(choice===3))%3,spec=GARAGE[k];return {id:i,x,y,a,vx:0,vy:0,hp:spec.hp,maxHp:spec.hp,spec,type:k,boost:100,cool:0,alt:0,ammo:0,hit:0,ram:0,stuck:0,route:0,lap:0};});
 if(finale)s.cars[1].rivalName='Calder Vale';
 if(drive)Object.assign(s.cars[1],{rivalName:'June Static',vx:115});
 if(namedRival)s.cars[1].rivalName='The Surveyor';
 if(admission){
  const rival=s.cars[1];
  rival.vx=75*Math.cos(rival.a);rival.vy=75*Math.sin(rival.a);
 }
 return s;}
function rand(s){s.seed=(s.seed*1664525+1013904223)>>>0;return s.seed/4294967296;}
function event(s,type,x,y,car){s.events.push({type,x,y,car});if(s.events.length>50)s.events.shift();}
function pickup(car,kind){if(kind==='boost')car.boost=100;else if(kind==='repair')car.hp=Math.min(car.maxHp,car.hp+36);else car.ammo=Math.min(12,car.ammo+5);}
function burst(s,x,y,color,count=12){for(let i=0;i<count;i++){const a=rand(s)*TAU,v=35+rand(s)*225;s.crumbs.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,life:.35+rand(s)*.7,color,k:2+rand(s)*5});}if(s.crumbs.length>220)s.crumbs.splice(0,s.crumbs.length-220);}
function damage(s,c,n){if(c.hp<=0||n<=0)return; c.hp=Math.max(0,c.hp-n);c.hit=.15;if(c.hp===0){burst(s,c.x,c.y,'#ff8a44',32);event(s,'wreck',c.x,c.y,c.id);}}
function hitProp(s,p,n,vx,vy){if(p.broken||p.kind==='wall'||p.kind==='fountain')return;p.hp-=n;if(p.hp>0)return;p.broken=true;const x=p.x+p.w/2,y=p.y+p.h/2;burst(s,x,y,p.kind==='gate'?'#df638a':'#e0b46a',p.kind==='gate'?24:13);
 if(p.drop)s.pickups.push({x,y,kind:p.drop,permanent:false,ready:0});
 if(p.kind==='kiosk'){const m=Math.max(1,Math.hypot(vx,vy));s.zones.push({x:clamp(x+46*vx/m,65,WIDTH-65),y:clamp(y+46*vy/m,65,HEIGHT-65),r:35});}
 event(s,p.kind==='gate'?'route':p.feature==='backdrop'?'backdrop':p.drop?'supply':'cover',x,y);
}
function outcome(s){const alive=s.cars.filter(c=>c.hp>0);if(!alive.length)return 'draw';if(!s.cars[0].hp)return 'loss';return alive.length===1?'win':null;}
function intersects(x,y,p,r=19){const px=clamp(x,p.x,p.x+p.w),py=clamp(y,p.y,p.y+p.h);return (x-px)**2+(y-py)**2<r*r;}
function lineBlocked(s,x,y,tx,ty){const n=Math.ceil(Math.hypot(tx-x,ty-y)/47);for(let i=1;i<n;i++){const p=i/n;if(s.props.some(q=>!q.broken&&q.kind!=='crate'&&intersects(x+(tx-x)*p,y+(ty-y)*p,q,22)))return true;}return false;}
// Routing treats shutters and boxes as break-through options, not dead ends.
const mallRoad=[[285,150],[480,150],[1060,150],[1240,150],[1240,785],[1060,785],[480,785],[285,785],[290,465],[475,465],[1060,465],[1240,465],[665,340],[900,340],[680,574],[920,574]];
function clearLane(s,x,y,u,v){
 const dx=u-x,dy=v-y;
 for(const p of s.props){if(p.kind!=='wall'&&p.kind!=='fountain')continue;
  let lo=0,hi=1;
  for(const [pos,d,min,max] of [[x,dx,p.x-23,p.x+p.w+23],[y,dy,p.y-23,p.y+p.h+23]]){
   if(Math.abs(d)<1e-6){if(pos<min||pos>max){lo=2;break;}}
   else{const a=(min-pos)/d,b=(max-pos)/d;lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));}
  }
  if(lo<=hi){
   if(!s.arena)return false;
   // The enlarged routing box is only a broad phase. Rounded car
   // clearance matters when leaving the shoulder of the volcano.
   const span=Math.max(1,Math.ceil((hi-lo)*Math.hypot(dx,dy)/6));
   for(let i=0;i<=span;i++){
    const t=lo+(hi-lo)*i/span;
    if(intersects(x+dx*t,y+dy*t,p,18.5))return false;
   }
  }
 }return true;
}
const admissionRoad=[...fossilRoad.slice(0,10),[440,455],[646,455],[646,300],[646,623],[1060,455],[889,274],[889,670]];
function waypoint(s,c,target){
 if(clearLane(s,c.x,c.y,target.x,target.y)){c.way=null;return target;}
 if(c.way&&c.wayId===target.id&&s.time<c.routeUntil&&Math.hypot(c.way.x-c.x,c.way.y-c.y)>48)return c.way;
 const paths=s.arena==='drivein'?driveRoad:s.chapter==='last-admission'?admissionRoad:s.arena==='fossil'?fossilRoad:mallRoad;
 if(!s.roadGraph)s.roadGraph=paths.map(([x,y])=>paths.map(([u,v])=>clearLane(s,x,y,u,v)?Math.hypot(x-u,y-v):Infinity));
 const n=paths.length,dist=[],first=[],seen=new Set();let best=Infinity,via=-1;
 for(let i=0;i<n;i++){const [x,y]=paths[i];dist[i]=clearLane(s,c.x,c.y,x,y)?Math.hypot(x-c.x,y-c.y):Infinity;first[i]=i;}
 for(let i=0;i<n;i++){let j=-1;for(let k=0;k<n;k++)if(!seen.has(k)&&(j<0||dist[k]<dist[j]))j=k;
  if(j<0||!Number.isFinite(dist[j])||dist[j]>=best)break;seen.add(j);const [x,y]=paths[j];
  if(clearLane(s,x,y,target.x,target.y)){const cost=dist[j]+Math.hypot(target.x-x,target.y-y);if(cost<best){best=cost;via=first[j];}}
  for(let k=0;k<n;k++){const d=dist[j]+s.roadGraph[j][k];if(d<dist[k]){dist[k]=d;first[k]=dist[j]<48?k:first[j];}}
 }
 if(via<0)return target;const [x,y]=paths[via];c.way={x,y};c.wayId=target.id;c.routeUntil=s.time+.55;return c.way;
}
function safePush(s,c,x,y){
 x=clamp(x,22,WIDTH-22);y=clamp(y,22,HEIGHT-22);
 if(!s.props.some(p=>!p.broken&&intersects(x,y,p))){c.x=x;c.y=y;return true;}return false;
}
function hairpinExit(s,c,a){
 const [ux,uy]=dir(a);
 for(let d=12;d<=96;d+=12){
  const x=c.x+ux*d,y=c.y+uy*d;
  if(x<24||y<24||x>WIDTH-24||y>HEIGHT-24||s.props.some(p=>!p.broken&&intersects(x,y,p,23)))return false;
 }
 return true;
}
function ai(s,c){
 const nearest=s.cars.filter(q=>q.id!==c.id&&q.hp>0).sort((a,b)=>Math.hypot(a.x-c.x,a.y-c.y)-Math.hypot(b.x-c.x,b.y-c.y))[0];if(!nearest)return {};
 const dx=nearest.x-c.x,dy=nearest.y-c.y,d=Math.hypot(dx,dy),face=Math.atan2(dy,dx);
 // Calder can only pull the car he illuminated. Cover or distance breaks the lock.
 if(c.tow){
  const target=s.cars[c.tow.id];
  if(!target?.hp||Math.hypot(target.x-c.x,target.y-c.y)>=205||lineBlocked(s,c.x,c.y,target.x,target.y)){
   c.tow=null;c.retry=s.time+1;
  }else if(s.time<c.tow.until)return {};
  else {c.tow=null;return {special:true,towId:target.id};}
 }
 if(c.rivalName&&c.type===1&&!c.alt&&!(s.time<c.retry)&&d<183&&!lineBlocked(s,c.x,c.y,nearest.x,nearest.y)){
  c.tow={id:nearest.id,until:s.time+.75};
  return {};
 }
 if(c.windup){
  const {side,until}=c.windup;
  if(s.time<until)return {}; // Coast on the original bearing. No retargeting.
  c.windup=null;
  if(hairpinExit(s,c,c.a+side*HAIRPIN))return {steer:side,special:true,fire:true};
  c.retry=s.time+.6;
 }
 let goal=nearest;
 const repair=c.hp<c.maxHp*.47&&s.pickups.find(p=>p.kind==='repair'&&p.ready<=s.time&&Math.hypot(p.x-c.x,p.y-c.y)<440&&!lineBlocked(s,c.x,c.y,p.x,p.y));
 if(repair)goal=repair;
 else goal=waypoint(s,c,nearest);
 const aim=gap(Math.atan2(goal.y-c.y,goal.x-c.x),c.a);
 // Reverse for a finite interval, then reacquire the route. Reverse steering
 // must compensate for the sign change in the vehicle's own steering model.
 if(c.stuck>.5&&!(s.time<(c.recoveryUntil||0))){c.stuck=0;c.recoveryUntil=s.time+.58;}
 const escape=s.time<(c.recoveryUntil||0);
 // The van punishes a tailgater with the existing Confetti decoy.
 if(c.rivalName&&c.type===2&&!escape&&d<215&&Math.abs(gap(face,c.a))>2.72&&
    !lineBlocked(s,c.x,c.y,nearest.x,nearest.y))return {gas:1,special:!c.alt};
 if(c.rivalName&&c.type===3&&!escape&&!(s.time<c.retry)&&c.alt<=0&&Math.hypot(c.vx,c.vy)>24&&d>68&&d<420){
  const steer=aim<0?-1:1,exitHeading=c.a+steer*HAIRPIN;
  if(Math.abs(aim)>1.16&&Math.abs(gap(aim,steer*HAIRPIN))<.78&&hairpinExit(s,c,exitHeading)){
   if(s.chapter==='last-admission'){
    c.windup={side:steer,until:s.time+.65};
    return {};
   }
   return {gas:0,steer,special:true,fire:Math.abs(gap(face,exitHeading))<.24&&!lineBlocked(s,c.x,c.y,nearest.x,nearest.y)};
  }
 }
 const gas=escape?-.85:goal===nearest&&d<125&&Math.abs(aim)>.32?0:(Math.abs(aim)>2.05||d<175&&Math.abs(aim)>.65)?0:Math.abs(aim)>1.1?.55:1;
 const backing=gas<-.1&&c.vx*Math.cos(c.a)+c.vy*Math.sin(c.a)<22;
 const laneProp=s.props.find(p=>!p.broken&&p.kind!=='wall'&&p.kind!=='fountain'&&
  intersects(c.x+Math.cos(c.a)*54,c.y+Math.sin(c.a)*54,p,13));
 return {gas,steer:(backing?-1:1)*clamp(aim*1.8,-1,1),fire:!!laneProp||(d<515&&Math.abs(gap(face,c.a))<.31),boost:d>150&&d<345&&Math.abs(aim)<.19&&c.boost>55,drift:Math.abs(aim)>1&&d>175,special:!c.rivalName&&d<170&&Math.abs(aim)<.58&&Math.sin(s.time*3+c.id*5)>.94};
}
function step(s,inputs,dt,onImpact){
 // An optional observer, never part of simulation state. Take actual armor
 // loss, so overkill cannot inflate a result. The three arena damage paths
 // below retain their original numeric inputs and ordering.
 const strike=(victim,amount,by,sx,sy,kind,credited=true)=>{
  const hp=victim.hp;
  damage(s,victim,amount);
  if(!onImpact||victim.hp>=hp)return;
  onImpact({target:victim.id,by,kind,credited,x:victim.x,y:victim.y,dx:sx-victim.x,dy:sy-victim.y,amount:hp-victim.hp,ko:victim.hp===0});
 };
 dt=clamp(dt,0,.04);s.time+=dt;
 for(const c of s.cars){
  if(c.hp<=0)continue;
  const q=c.id?ai(s,c):inputs,spec=c.spec; const speed=Math.hypot(c.vx,c.vy);
  c.cool=Math.max(0,c.cool-dt);c.alt=Math.max(0,c.alt-dt);c.hit=Math.max(0,c.hit-dt);c.ram=Math.max(0,c.ram-dt);
  const boosting=q.boost&&c.boost>2&&q.gas>0;
  c.boost=clamp(c.boost+dt*(boosting?-43:17),0,100);
  const reverse=q.gas<-.1 && c.vx*Math.cos(c.a)+c.vy*Math.sin(c.a)<22?-1:1;
  c.a+= (q.steer||0)*spec.turn*(q.drift?1.22:1)*(.46+Math.min(speed/160,.54))*dt*reverse;
  const [ux,uy]=dir(c.a),forward=c.vx*ux+c.vy*uy;
  const hardBrake=c.type===3&&q.gas<0&&forward>22;
  const f=forward+(q.gas||0)*spec.acc*dt*(boosting?1.68:hardBrake?1.82:1);
  const lateral=(-c.vx*uy+c.vy*ux)*Math.pow(q.drift?.22:.004,dt);
  const fw=clamp(f*Math.pow(q.gas?.52:.10,dt),-spec.max*.39,spec.max*(boosting?1.48:1));
  c.vx=fw*ux-lateral*uy;c.vy=fw*uy+lateral*ux;
  for(const z of s.zones)if(Math.hypot(c.x-z.x,c.y-z.y)<z.r+18){c.vx*=Math.pow(.14,dt);c.vy*=Math.pow(.14,dt);}
  const ox=c.x,oy=c.y; c.x=clamp(c.x+c.vx*dt,22,WIDTH-22);c.y=clamp(c.y+c.vy*dt,22,HEIGHT-22);
  let blocked=false;
  for(const p of s.props){
   if(p.broken||!intersects(c.x,c.y,p))continue;
   if(speed>95)hitProp(s,p,(speed-75)*.24*spec.mass,c.vx,c.vy);
   if(!p.broken){blocked=true;c.x=ox;c.y=oy;c.vx*= -.28;c.vy*= -.28;if(speed>230&&!c.ram){damage(s,c,Math.round((speed-210)*.055));c.ram=.25;burst(s,c.x,c.y,'#e88f56',5);}break;}
   c.vx*=.79;c.vy*=.79;
  }
  let edgeHit=0;
  if((c.x===22&&c.vx<0)||(c.x===WIDTH-22&&c.vx>0)){edgeHit=Math.abs(c.vx);c.vx*=-.26;}
  if((c.y===22&&c.vy<0)||(c.y===HEIGHT-22&&c.vy>0)){edgeHit=Math.max(edgeHit,Math.abs(c.vy));c.vy*=-.26;}
  if(edgeHit>200&&!c.ram){damage(s,c,(edgeHit-180)*.026);c.ram=.25;}
  c.stuck=(blocked||speed<25)&&q.gas>.2?c.stuck+dt:Math.max(0,c.stuck-dt);
  // A same-frame shot follows the hatch's new nose; other specials keep their existing order.
  const hairpin=c.type===3&&q.special&&!c.alt&&c.hp;
  if(hairpin){c.a+=(q.steer<0?-1:1)*HAIRPIN;c.vx*=.17;c.vy*=.17;}
  if(q.fire&&!c.cool&&s.shots.length<130&&c.hp){
   const power=c.ammo>0;if(power)c.ammo--;
   c.cool=power?.32:.26+(c.id?.23:0);
   const [sx,sy]=hairpin?dir(c.a):[ux,uy];
   s.shots.push({x:c.x+sx*31,y:c.y+sy*31,vx:sx*(power?620:680),vy:sy*(power?620:680),life:power?1.45:.85,owner:c.id,power,bounces:power?1:0});
   event(s,'fire',c.x,c.y,c.id);
  }
  if(q.special&&!c.alt&&c.hp){
   c.alt=7;
   if(c.type===0){c.x=ox;c.y=oy;c.a+=(q.steer<0?-1:1)*.52;c.vx+=-uy*(q.steer<0?-205:205);c.vy+=ux*(q.steer<0?-205:205);}
   if(c.type===1){const rivals=s.cars.filter(r=>(q.towId===undefined||q.towId===r.id)&&r.id!==c.id&&r.hp>0&&Math.hypot(r.x-c.x,r.y-c.y)<205&&!lineBlocked(s,c.x,c.y,r.x,r.y));const t=rivals.sort((a,b)=>Math.hypot(a.x-c.x,a.y-c.y)-Math.hypot(b.x-c.x,b.y-c.y))[0];if(t){const g=Math.max(1,Math.hypot(t.x-c.x,t.y-c.y));t.vx+=(c.x-t.x)/g*350;t.vy+=(c.y-t.y)/g*350;strike(t,12,c.id,c.x,c.y,'special');}}
   if(c.type===2)s.mines.push({x:c.x-ux*48,y:c.y-uy*48,owner:c.id,life:8});
   burst(s,c.x,c.y,c.spec.accent,8);event(s,'special',c.x,c.y,c.id);
  }
  for(const p of s.pickups){if(p.ready>s.time||Math.hypot(c.x-p.x,c.y-p.y)>35||c.hp<=0)continue;if(p.kind==='repair'&&c.hp>=c.maxHp-2)continue;if(p.kind==='weapon'&&c.ammo>=9)continue;pickup(c,p.kind);p.ready=p.permanent?s.time+19:Infinity;event(s,p.kind,p.x,p.y,c.id);}
 }
 for(let i=0;i<s.cars.length;i++)for(let j=i+1;j<s.cars.length;j++){
  const a=s.cars[i],b=s.cars[j];if(!a.hp||!b.hp)continue;let dx=b.x-a.x,dy=b.y-a.y;const d=Math.hypot(dx,dy);if(d>=38)continue;const nx=d>0?dx/d:1,ny=d>0?dy/d:0;
  const ax=a.x,ay=a.y,bx=b.x,by=b.y,sep=38-d; const aMoved=safePush(s,a,ax-nx*sep*.5,ay-ny*sep*.5),bMoved=safePush(s,b,bx+nx*sep*(aMoved?.5:1),by+ny*sep*(aMoved?.5:1));if(!bMoved&&aMoved)safePush(s,a,ax-nx*sep,ay-ny*sep);
  const v=(a.vx-b.vx)*nx+(a.vy-b.vy)*ny;if(v<8)continue;
  // Determine the striking side before applying the impulse. Car IDs do not
  // decide who initiated a collision; a head-on hit can have two attackers.
  const da=Math.max(0,a.vx*nx+a.vy*ny),db=Math.max(0,-b.vx*nx-b.vy*ny);
  const share=da/(da+db);
  a.vx-=nx*v*.58/a.spec.mass;a.vy-=ny*v*.58/a.spec.mass;b.vx+=nx*v*.58/b.spec.mass;b.vy+=ny*v*.58/b.spec.mass;
  if(v>105&&!a.ram&&!b.ram){const hit=(p,q)=>Math.min(38,(v-75)*.09*p.spec.mass/q.spec.mass),cost=(p,q)=>Math.min(23,(v-80)*.035*q.spec.mass/p.spec.mass);
   strike(b,share*hit(a,b)+(1-share)*cost(b,a),a.id,a.x,a.y,'ram',share>=.5);
   strike(a,(1-share)*hit(b,a)+share*cost(a,b),b.id,b.x,b.y,'ram',share<.5);a.ram=b.ram=.3;burst(s,(a.x+b.x)*.5,(a.y+b.y)*.5,'#faca70',12);event(s,'ram',(a.x+b.x)*.5,(a.y+b.y)*.5,share>=.5?a.id:b.id);}
 }
 for(const m of s.mines){m.life-=dt;for(const c of s.cars)if(c.hp&&c.id!==m.owner&&m.life>0&&Math.hypot(c.x-m.x,c.y-m.y)<39){strike(c,17,m.owner,m.x,m.y,'decoy');c.vx*=.28;c.vy*=.28;m.life=0;burst(s,m.x,m.y,'#b082f8',20);}}
 s.mines=s.mines.filter(m=>m.life>0);
 for(const shot of s.shots){
  shot.life-=dt;const x=shot.x,y=shot.y;shot.x+=shot.vx*dt;shot.y+=shot.vy*dt;
  if(shot.x<3||shot.x>WIDTH-3||shot.y<3||shot.y>HEIGHT-3){if(shot.bounces-->0){if(shot.x<3||shot.x>WIDTH-3)shot.vx*=-1;if(shot.y<3||shot.y>HEIGHT-3)shot.vy*=-1;shot.x=x;shot.y=y;}else shot.life=0;}
  for(const p of s.props){if(shot.life<=0||p.broken||!intersects(shot.x,shot.y,p,3))continue;hitProp(s,p,shot.power?15:5,shot.vx,shot.vy);if(shot.bounces-->0&&!p.broken){if(x<p.x||x>p.x+p.w)shot.vx*=-1;else shot.vy*=-1;shot.x=x;shot.y=y;}else shot.life=0;break;}
  for(const c of s.cars){if(shot.life>0&&c.hp>0&&c.id!==shot.owner&&Math.hypot(c.x-shot.x,c.y-shot.y)<21){strike(c,shot.power?15:6.5,shot.owner,c.x-shot.vx,c.y-shot.vy,shot.power?'ricochet':'shot');shot.life=0;burst(s,shot.x,shot.y,shot.power?'#f95db2':'#ffd997',5);}}
 }
 s.shots=s.shots.filter(b=>b.life>0);for(const c of s.crumbs){c.life-=dt;c.x+=c.vx*dt;c.y+=c.vy*dt;c.vx*=Math.pow(.05,dt);c.vy*=Math.pow(.05,dt);}s.crumbs=s.crumbs.filter(c=>c.life>0);
 if(s.time>300){for(const c of s.cars)if(c.hp>0)damage(s,c,dt*4);}
}
return {WIDTH,HEIGHT,GARAGE,ARENAS,create,step,hitProp,pickup,damage,outcome};
});
