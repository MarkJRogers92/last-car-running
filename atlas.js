// North-up street chart and local radar. Both project the live world,
// including broken shortcuts, upper roads, resources and running rivals.
(function(root){
'use strict';
// The page's own label lettering (--mono in style.css).
const TYPE='"Barlow Small","Arial Narrow",Arial,sans-serif';
const node=typeof module==='object'&&module.exports;
const A=node?require('./arenas.js'):root.LCRArenas,W=node?require('./world.js'):root.Wreck,TAU=2*Math.PI;
const $=key=>document.getElementById(key),memo=new WeakMap(),navCache=new WeakMap(),clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const carId=(s,viewCar=0)=>Number.isInteger(viewCar)&&s.cars?.[viewCar]?viewCar:0;
const carAt=(s,viewCar=0)=>s.cars?.[carId(s,viewCar)];
const you='#fffbe9',pin='#ffd23f',violet='#cf96ff',rival='#ff726c',friend='#6cb4ff';
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function view(s){
 if(!memo.has(s)){
  const gates=s.props.filter(g=>g.feature==='shutter'&&g.drop).map(g=>({
   x:g.x+g.w/2,y:g.y+g.h/2,gate:g,title:g.name,tip:g.name+(s.sprint||s.mutators?.bumper?
    '. Ram at 50 mph to open the shortcut.':'. Ram at 50 mph or shoot for '+W.supplies[g.drop].label+'.')
  }));
  memo.set(s,{target:s.convoy?.zone||null,path:[],updated:-1,gates});
 }
 return memo.get(s);
}
function clear(s){
 const v=view(s);v.target=null;v.path=[];v.updated=-1;
}
// A cloak also hides a bounty marker, a pinned route and radar arrows.
const trackable=(s,c,viewCar=0)=>c.id!=null&&c.id!==viewCar&&c.hp>0&&!((s.matchRules||s.eventId)&&c.cloak>0);
function objective(s){
 return s.convoy?.zone||(s.broadcast?.warned&&!s.broadcast.done?s.broadcast.zone:null);
}
function pinObjective(s){
 const v=view(s),zone=objective(s);
 if(!zone)return;
 if(v.target===zone){clear(s);return;}
 v.target=zone;v.updated=-1;v.center=null;
}
function nearest(s,viewCar=0){
 const id=carId(s,viewCar),p=s.cars[id];
 return s.cars.filter(c=>trackable(s,c,id)&&!W.allies?.(s,id,c.id)).sort((a,b)=>distance(a,p)-distance(b,p))[0];
}
function priority(s,viewCar=0){
 const id=carId(s,viewCar);
 const marked=s.cars[s.crown?.id],foe=s.cars[s.matchRules?.drivers[id]?.foe];
 if(marked&&trackable(s,marked,id))return marked;
 if(foe&&trackable(s,foe,id))return foe;
 const target=s.cars[s.rematch];
 if(target&&trackable(s,target,id)&&!(target.safeUntil>s.time))return target;
 return root.LCRSignal?.focus(s);
}
function hunt(s,viewCar=0){
 if(s.explore)return;
 const v=view(s);
 if(v.target?.spec){clear(s);return;}
 const car=priority(s,viewCar)||nearest(s,viewCar);
 if(!car)return;
 v.target=car;v.updated=-1;
 if(v.zoom)v.center={x:car.x,y:car.y};
 return car;
}
function attraction(s){
 const v=view(s);
 if(!s.attraction)return;
 if(v.target===s.attraction){clear(s);return;}
 v.target=s.attraction;v.updated=-1;
 if(v.zoom)v.center={x:v.target.x,y:v.target.y};
 return v.target;
}
function bus(s){
 const a=s.air;if(!a?.bus||a.collected)return;
 const v=view(s);if(v.target===a.bus){clear(s);return;}
 v.target=a.bus;v.updated=-1;
 if(v.zoom)v.center={x:a.bus.x,y:a.bus.y};
 return a.bus;
}
function collapse(s){
 const q=s.night?.sites?.[0];if(!q||q.warnedAt!==null)return;
 const v=view(s);if(v.target===q.pin){clear(s);return;}
 v.target=q.pin;v.updated=-1;
 if(v.zoom)v.center={x:q.pin.x,y:q.pin.y};
 return q.pin;
}
function signals(s){
 const a=s.air,q=s.night?.sites?.[0],list=q&&q.warnedAt===null?[q.pin]:[];
 if(!a?.bus)return list;
 if(!a.collected)list.push(a.bus);
 if(!s.props[a.switch]?.broken)list.push(a.trigger);
 return list;
}
// Only defer optional labels. An explicit pin always takes precedence.
function signalVisible(s,target){
 const a=s.air;
 return !a?.first||target.collapse||s.time>=(target===a.bus?16:24)||view(s).target===target;
}
function nearestPickup(s,kind,viewCar=0){
 const p=carAt(s,viewCar);
 let best,range=Infinity;
 for(const q of s.pickups){
  if(q.kind!==kind||!(q.ready<=s.time))continue;
  const d=(p.x-q.x)**2+(p.y-q.y)**2;
  if(d<range){range=d;best=q;}
 }
 return best;
}
function choose(s,kind,viewCar=0){
 const v=view(s),q=nearestPickup(s,kind,viewCar);
 if(!q)return false;
 v.target=q;v.updated=-1;
 if(v.zoom)v.center={x:q.x,y:q.y};
 return true;
}
function mark(s,x,y,viewCar=0){
 const id=carId(s,viewCar),v=view(s),b=s.bounds;
 if(x<v.ox+b.left*v.k||x>v.ox+b.right*v.k||y<v.oy+b.top*v.k||y>v.oy+b.bottom*v.k)return;
 const q={x:clamp((x-v.ox)/v.k,b.left+32,b.right-32),y:clamp((y-v.oy)/v.k,b.top+32,b.bottom-32)};
 const options=[...(objective(s)?[objective(s)]:[]),...signals(s),...(s.attraction?[s.attraction]:[]),...s.cars.filter(c=>trackable(s,c,id)),...s.pickups.filter(p=>p.ready<=s.time||p===s.drop),...s.portals,...v.gates.filter(t=>!t.gate.broken)];
 const close=options.sort((a,b)=>distance(a,q)-distance(b,q))[0];
 if(close&&distance(close,q)<Math.min(310,14/v.k))v.target=close;
 else{
  // A tap on a building or lake selects its nearest drivable edge.
  const solid=s.props.filter(r=>r.kind==='wall'||r.kind==='fountain');
  const points=[q];
  for(const r of solid){
   if(A.boxDistance(q.x,q.y,r)>33)continue;
   points.push({x:r.x-53,y:q.y},{x:r.x+r.w+53,y:q.y},{x:q.x,y:r.y-53},{x:q.x,y:r.y+r.h+53});
  }
  const legal=t=>t.x>=b.left+24&&t.x<=b.right-24&&t.y>=b.top+24&&t.y<=b.bottom-24&&solid.every(r=>A.boxDistance(t.x,t.y,r)>=30);
  v.target=points.filter(legal).sort((a,b)=>distance(a,q)-distance(b,q))[0]||close;
 }
 v.updated=-1;
}
function navigate(s,viewCar=0){
 const id=carId(s,viewCar),p=s.cars[id],v=view(s);
 const race=s.sprint||s.race;
 if(race&&v.target!==race.gate){v.target=race.gate;v.updated=-1;v.center=null;}
 if(s.broadcast?.done&&v.target===s.broadcast.zone)clear(s);
 const t=v.target;
 if(s.air?.bus&&(s.air.collected&&t===s.air.bus||t===s.air.trigger&&s.props[s.air.switch]?.broken))clear(s);
 // Flying over the cassette is not a collection. Keep its route until
 // the vehicle actually reaches the ring at street level.
 if(t?.collapse&&s.night?.sites?.[0]?.warnedAt!==null)clear(s);
 if(t&&t!==s.air?.bus&&!t.collapse&&!t.checkpoint&&(t.spec?!trackable(s,t,id):t.cargo?t!==s.drop:t.gate?.broken||t.ready>s.time||!t.moving&&distance(p,t)<41&&(!(t.deck>=0)||t.deck===p.deck)))clear(s);
 if(v.updated===-1)navCache.delete(s);
 let routes=navCache.get(s);
 if(!routes){routes=new Map();navCache.set(s,routes);}
 let entry=routes.get(id);
 if(!entry||entry.target!==v.target||entry.deck!==p.deck){entry={path:[],updated:-1,target:v.target,deck:p.deck};routes.set(id,entry);}
 if(s.time<entry.updated){
  v.path=entry.path;v.updated=entry.updated;
  return {...v,path:entry.path,updated:entry.updated};
 }
 const near=v.target?null:nearest(s,id);
 const target=v.target||(near&&distance(near,p)>656?near:null);
 entry.updated=s.time+(s.sprint||v.target?.spec||v.target?.moving ? .18 : .38);
 entry.target=v.target;
 if(!target){entry.path=[];v.path=entry.path;v.updated=entry.updated;return {...v,path:entry.path,updated:entry.updated};}
 let start=p;entry.path=[];
 if(p.deck>=0&&p.deck!==target.deck){
  start=A.route(s,p,target);
  entry.path.push(start);
 }
 entry.path.push(...A.path(s,start,target));
 v.path=entry.path;v.updated=entry.updated;
 return {...v,path:entry.path,updated:entry.updated};
}
function name(s,t){
 if(t.title)return t.title;
 if(t.spec)return t.rivalName||t.spec.name;
 if(t.kind)return W.supplies[t.kind].label+(t.deck>=0?' ↑':'');
 if(t.other!==undefined)return 'Shortcut';
 return A.district(s,t.x,t.y);
}
function dot(g,x,y,r,col){
 g.beginPath();g.arc(x,y,r,0,TAU);g.fillStyle=col;g.fill();
}
function track(g,pts,color,width){
 g.strokeStyle=color;g.lineWidth=width;g.beginPath();
 for(let i=0;i<pts.length;i+=2)if(i)g.lineTo(pts[i],pts[i+1]);else g.moveTo(pts[i],pts[i+1]);
 g.stroke();
}
function pointer(g,x,y,angle,r,color){
 g.save();g.translate(x,y);g.rotate(angle);
 g.beginPath();g.moveTo(r,0);g.lineTo(-r*.79,r*.74);g.lineTo(-r*.43,0);g.lineTo(-r*.79,-r*.74);g.closePath();
 g.lineWidth=Math.max(1.4,r*.28);g.strokeStyle='#07141c';g.stroke();g.fillStyle=color;g.fill();g.restore();
}
function pickup(g,kind,x,y,r){
 const c=W.supplies[kind].color;
 dot(g,x,y,r+1.6,'#0b151e');
 if(kind==='repair'){
  g.fillStyle=c;g.fillRect(x-r,y-r*.32,2*r,.64*r);g.fillRect(x-r*.32,y-r,.64*r,r*2);
 }else if(kind==='seeker')pointer(g,x,y,-Math.PI/2,r,c);
 else if(kind==='weapon')track(g,[x,y-r,x+r,y,x,y+r,x-r,y,x,y-r],c,Math.max(1,.38*r));
 else if(kind==='boost'){
  for(const d of [-.68,.11])track(g,[x+d*r,y-r*.84,x+(d+.68)*r,y,x+d*r,y+r*.84],c,Math.max(1,.35*r));
 }else if(kind==='napalm'){
  g.fillStyle=c;g.beginPath();g.moveTo(x,y-r);g.quadraticCurveTo(x+r,y+r*.1,x,y+r);g.quadraticCurveTo(x-r,y+r*.1,x,y-r);g.fill();
 }else if(kind==='mortar'){
  g.strokeStyle=c;g.lineWidth=Math.max(1,.35*r);g.beginPath();g.arc(x,y,r*.78,0,TAU);g.stroke();dot(g,x,y,r*.32,c);
 }else if(kind==='rail'){
  track(g,[x+r*.3,y-r,x-r*.35,y-.05*r,x+r*.2,y+.05*r,x-r*.3,y+r],c,Math.max(1.2,.44*r));
 }else if(kind==='overdrive'){
  g.fillStyle=c;g.beginPath();
  for(let i=0;i<5;i++){const a=-Math.PI/2+i*TAU/5,b=a+TAU/10;g.lineTo(x+Math.cos(a)*r,y+Math.sin(a)*r);g.lineTo(x+Math.cos(b)*r*.45,y+Math.sin(b)*r*.45);}
  g.closePath();g.fill();
 }else if(kind==='cloak'){
  g.fillStyle=c;g.beginPath();g.moveTo(x,y-r);g.lineTo(x+r*.85,y);g.lineTo(x,y+r);g.lineTo(x-r*.85,y);g.closePath();g.fill();
 }else if(kind==='juggernaut'){
  g.fillStyle=c;g.beginPath();
  for(let i=0;i<6;i++){const a=-Math.PI/2+i*TAU/6;if(i)g.lineTo(x+Math.cos(a)*r,y+Math.sin(a)*r);else g.moveTo(x+Math.cos(a)*r,y+Math.sin(a)*r);}
  g.closePath();g.fill();
 }else if(kind==='remote'){
  g.fillStyle=c;g.fillRect(x-r*.72,y-r*.6,r*1.44,r*1.25);dot(g,x,y-r*.02,r*.28,'#fff5d0');
 }else for(const d of [-1,0,1])track(g,[x+d*r,y-r*.79,x+d*r*.24,y+r*.89],c,Math.max(1,.36*r));
}
function routeMark(g,x,y,r,c){
 dot(g,x,y,r+1.6,'#09192a');
 g.fillStyle=c;g.beginPath();
 for(let i=0;i<8;i++){
  const a=i*TAU/8,d=i%2?r*.38:r;
  g.lineTo(x+d*Math.cos(a),y+d*Math.sin(a));
 }
 g.closePath();g.fill();
}
// An airliner from above, in the right place and at the right size.
const HULL=[[300,0],[268,17],[205,29],[44,29],[-28,124],[-56,233],[-86,233],[-82,124],[-86,29],[-222,20],[-262,92],[-292,92],[-276,8],[-300,0]];
const OUTLINE=[...HULL,...HULL.slice(1,-1).reverse().map(([u,v])=>[u,-v])];
function jet(g,x,y,a,k,power,color='#e9edf6'){
 g.save();g.translate(x,y);g.rotate(a);g.scale(k,k);
 if(power!==undefined){
  // Where the exhaust pushes, brightest just behind the engines.
  const l=root.LCRAirfield?.reachOf(power)||600,fade=g.createLinearGradient(-120,0,-120-l,0);
  fade.addColorStop(0,'#ff7a3cb8');fade.addColorStop(1,'#ff7a3c00');
  g.fillStyle=fade;g.beginPath();g.moveTo(-120,-104);g.lineTo(-120-l,-118-l*.13);g.lineTo(-120-l,118+l*.13);g.lineTo(-120,104);g.closePath();g.fill();
 }
 g.beginPath();OUTLINE.forEach(([u,v],i)=>i?g.lineTo(u,v):g.moveTo(u,v));g.closePath();
 g.fillStyle='#0b101b';g.strokeStyle='#0b101b';g.lineWidth=Math.max(18,3/k);g.lineJoin='round';g.stroke();g.fillStyle=color;g.fill();
 for(const v of [-92,92]){g.fillStyle='#4b5468';g.fillRect(40,v-17,64,34);}
 g.restore();
}
const planes=(g,s,X,Y,k)=>{for(const q of s.structures||[])if(q.mesh==='airliner')jet(g,X(q.x),Y(q.y),q.angle,k,undefined,'#8d97ad');};
function streetColor(style){
 if(style==='forest'||style==='pine'||style==='lawn')return '#345549';
 if(style==='lake'||style==='pool'||style==='water')return '#237092';
 if(style==='boardwalk'||style==='ferry')return '#796552';
 if(style==='arcade')return '#775472';
 if(style==='slag')return '#a93a1f';
 if(style==='foundry'||style==='smelter')return '#5a3f3a';
 if(style==='scrap')return '#4d413d';
 if(style==='suburb'||style==='porch')return '#5c586c';
 if(style==='cliff')return '#404658';
 if(style==='ramp')return '#505a71';
 if(style==='plinth'||style==='wheel')return '#826088';
 return '#555e70';
}
// The overhead driving view uses the authored geometry directly, without
// allocating a texture as large as the entire arena.
function danger(g,s,X,Y,k,tactical=false){
 const q=s.night?.sites?.[0];
 if(!q||q.warnedAt===null||q.done)return;
 const active=q.fellAt>s.time;
 g.save();
 if(active){
  const x=X(q.x-q.w),y=Y(q.y-q.h),w=q.w*k*2,h=q.h*k*2;
  g.fillStyle='#ff532766';g.fillRect(x,y,w,h);
  g.strokeStyle='#ffcf43';g.lineWidth=tactical?6:2;
  g.setLineDash(tactical?[18,12]:[4,3]);g.strokeRect(x,y,w,h);
  if(tactical){
   g.font='900 26px '+TYPE;g.textAlign='center';g.fillStyle='#fff3ca';
   g.fillText('CLEAR  '+(q.fellAt-s.time).toFixed(1),X(q.x),Y(q.y));
  }
 }
 if(q.arena==='pier'&&root.LCRCollapse)for(let i=0;i<2;i++){
  const b=root.LCRCollapse.boat(q,i,s.time);if(b.t>1)continue;
  const x=X(b.x),y=Y(b.y);
  track(g,[x,y,X(3245),Y(2060+i*105+(i?119:-119))],'#ffcc3fdd',tactical?6:2);
  if(b.t>=0){
   g.save();g.translate(x,y);g.rotate(b.a);g.fillStyle=i?'#38b9c5':'#ef4728';
   g.fillRect(-46*k,-19*k,92*k,38*k);
   g.fillStyle='#fff2b8';g.fillRect(-9*k,-15*k,19*k,30*k);g.restore();
  }
 }
 g.restore();
}
// The rolling ground, drawn once per arena and laid over the roads on both maps.
const reliefs=new WeakMap();
function hillPicture(s){
 const q=root.LCRHills?.landOf(s);if(!q)return null;
 if(!reliefs.has(q)){
  let c=null;
  if(typeof root.OffscreenCanvas==='function'){
   const r=root.LCRHills.relief(q),g=(c=new root.OffscreenCanvas(r.w,r.h)).getContext('2d');
   if(g?.createImageData){const pic=g.createImageData(r.w,r.h);pic.data.set(r.data);g.putImageData(pic,0,0);}else c=null;
  }
  reliefs.set(q,c&&{c,x:q.x,y:q.y,w:q.w,h:q.h});
 }
 return reliefs.get(q);
}
function tactical(g,s,viewCar=0){
 const {left,top,width,height}=s.bounds;
 g.save();
 g.fillStyle=s.arena==='airport'?'#26332f':s.arena==='suburbs'?'#1f2638':s.arena==='ironworks'?'#2d1c1d':s.arena==='drivein'?'#49333c':s.arena==='fossil'?'#233943':'#2a2d3e';
 g.fillRect(left,top,width,height);
 for(const h of s.hills||[]){
  if(h.kind==='plateau'){
   g.fillStyle=h.z>=150?'#3a435e':'#2f3850';g.fillRect(h.x,h.y,h.w,h.h);
   g.lineWidth=10;g.strokeStyle=h.z>=150?'#7c8db8':'#58678c';g.strokeRect(h.x,h.y,h.w,h.h);
  }else if(h.kind==='slope'){
   g.fillStyle='#3c465e';g.fillRect(h.x,h.y,h.w,h.h);
   g.lineWidth=6;g.strokeStyle='#ffcf70aa';g.strokeRect(h.x,h.y,h.w,h.h);
  }
 }
 g.lineJoin='round';
 for(const q of s.aprons||[]){g.fillStyle='#4a505c';g.fillRect(q.x,q.y,q.w,q.h);}
 for(const r of s.roads){
  track(g,r.pts,'#565660',r.width+5);track(g,r.pts,'#343542',r.width);
  g.setLineDash([31,29]);track(g,r.pts,'#ac965b',2);g.setLineDash([]);
 }
 const hill=hillPicture(s);if(hill)g.drawImage(hill.c,hill.x,hill.y,hill.w,hill.h);
 for(const p of s.props){
  if((p.feature==='barrel'||p.feature==='pump')&&!p.broken){dot(g,p.x+p.w/2,p.y+p.h/2,16,'#ff5d38');dot(g,p.x+p.w/2,p.y+p.h/2,8,'#ffdf55');continue;}
  if(!p.style||p.style==='ramp'||p.style==='jet')continue;
  g.fillStyle='#101b28';g.fillRect(p.x+8,p.y+6,p.w,p.h);
  g.fillStyle=streetColor(p.style);g.fillRect(p.x,p.y,p.w,p.h);
  g.lineWidth=3;g.strokeStyle='#a3a5b77d';g.strokeRect(p.x+4,p.y+4,p.w-8,p.h-8);
  if(p.style==='forest'||p.style==='pine'){
   for(let y=p.y+32;y<p.y+p.h-10;y+=74)for(let x=p.x+33;x<p.x+p.w-10;x+=72)dot(g,x,y,26,'#276050');
  }
  if(p.name&&Math.max(p.w,p.h)>92){
   g.save();g.translate(p.x+p.w/2,p.y+p.h/2);if(p.h>p.w*1.35)g.rotate(-Math.PI/2);
   g.fillStyle='#fff2ce';g.font='800 18px '+TYPE;g.textAlign='center';g.fillText(p.name,0,5,Math.max(p.w,p.h)-12);g.restore();
  }
 }
 planes(g,s,x=>x,y=>y,1);
 for(const b of s.bridges){
  g.save();g.translate(b.x,b.y);if(b.vertical)g.rotate(Math.PI/2);
  g.fillStyle='#606475ad';g.fillRect(-b.reach,-b.r,2*b.reach,2*b.r);
  for(const d of [-1,1]){
   for(const j of [-1,1])track(g,[d*b.reach,j*b.r,d*b.half,j*b.r],'#79ffe5',7);
   track(g,[-b.half,d*b.r,b.half,d*b.r],'#93b3c5',3);
   for(let k=0;k<4;k++)track(g,[d*(b.reach-k*57),-43,d*(b.reach-k*57-19),0,d*(b.reach-k*57),43],'#79ffe5',5);
  }
  g.restore();
 }
 for(const q of s.portals){
  dot(g,q.x,q.y,64,'#b87bff99');dot(g,q.x,q.y,48,'#291543');dot(g,q.x,q.y,29,'#bd7dff');
  g.fillStyle='#ead0ff';g.textAlign='center';g.font='800 17px '+TYPE;g.fillText('SHORTCUT',q.x,q.y-76);
 }
 for(const h of s.hazards||[]){
  if(h.kind==='slagVent'){dot(g,h.x,h.y,h.r||68,h.state==='active'?'#ff5a22bb':h.state==='warn'?'#ffae4299':'#6b281c77');dot(g,h.x,h.y,24,'#ffdf55');}
  else if(h.kind==='lightning'){dot(g,h.x,h.y,h.r||72,h.state==='active'?'#8ceeffbb':h.state==='warn'?'#66d8ff88':'#284b6866');}
  else if(h.kind==='spotlight'&&h.cx!==undefined){dot(g,h.cx,h.cy,h.r||82,'#fff2a655');}
  else if(h.kind==='tram'&&h.cx!==undefined){
   track(g,[h.x1,h.y,h.x2,h.y],'#ffcc7159',44);
   track(g,[h.cx-h.dir*79,h.y,h.cx-h.dir*315,h.y],'#ffdc68a6',64);
   g.fillStyle='#ffb642';g.fillRect(h.cx-58,h.y-24,116,48);
  }else if(h.kind==='jet')jet(g,h.x,h.y,h.a||0,1,h.power);
  else if(h.route){
   dot(g,h.x,h.y,h.r,h.color+'66');routeMark(g,h.x,h.y,34,h.color);
  }
 }
 root.LCRShows?.mark(s,(x,y,r,c)=>dot(g,x,y,r,c));
 const v=navigate(s,viewCar);
 if(v.target)guidance(g,s,v,1,0,0,5,viewCar);
 const race=s.sprint||s.race,ob=objective(s);
 if(ob){
  g.strokeStyle=pin;g.lineWidth=8;g.beginPath();g.arc(ob.x,ob.y,ob.r,0,TAU);g.stroke();
  pointer(g,ob.x,ob.y,ob.a||0,38,pin);
  g.font='900 29px '+TYPE;g.textAlign='center';g.fillStyle=pin;
  g.fillText(s.convoy?'CARRIER':'87.3 FM',ob.x,ob.y-52);
 }
 if(race?.gate){
  const q=race.gate;
  g.strokeStyle=pin;g.lineWidth=7;g.beginPath();g.arc(q.x,q.y,root.LCRSprint.radius,0,TAU);g.stroke();
  g.font='900 31px '+TYPE;g.textAlign='center';g.fillStyle=pin;
  g.fillText(q.cue.toUpperCase(),q.x,q.y-55);
  const echo=race.echo;
  if(echo)pointer(g,echo.x,echo.y,echo.a,24,'#ff58af');
 }
 g.restore();
}
// The map prints its plain buildings grey. Water, trees and landmarks keep their colours.
const greys={'#5c586c':'#625d54','#404658':'#47433b','#505a71':'#5a554b','#555e70':'#625d54'};
const plain=c=>greys[c]||c;
function guidance(g,s,v,k,ox,oy,width,viewCar=0){
 let a=carAt(s,viewCar);
 for(const b of v.path){
  const pts=[ox+a.x*k,oy+a.y*k,ox+b.x*k,oy+b.y*k];
  if(!b.transfer){
   track(g,pts,'#17140f',width+1.8);
   track(g,pts,v.target?pin:'#fffbe9a0',width);
  }
  a=b;
 }
}
// The radar shows only a small part of town. Avoid sending roads and
// interchanges outside that window through the canvas path renderer.
const roadBounds=new WeakMap();
function roadBox(r){
 let b=roadBounds.get(r);
 if(!b){
  b={left:Infinity,right:-Infinity,top:Infinity,bottom:-Infinity};
  for(let i=0;i<r.pts.length;i+=2){
   const x=r.pts[i],y=r.pts[i+1];
   b.left=Math.min(b.left,x-r.width);b.right=Math.max(b.right,x+r.width);
   b.top=Math.min(b.top,y-r.width);b.bottom=Math.max(b.bottom,y+r.width);
  }
  roadBounds.set(r,b);
 }
 return b;
}
function map(g,s,v,ox,oy,k,width,height,big,viewCar=0){
 const id=carId(s,viewCar),p=s.cars[id],b=s.bounds,X=x=>ox+x*k,Y=y=>oy+y*k;
 g.save();g.beginPath();g.rect(0,0,width,height);g.clip();
 g.lineJoin='round';g.lineCap='round';
 g.fillStyle='#12100d';g.fillRect(0,0,width,height);
 g.fillStyle='#25221e';g.fillRect(X(b.left),Y(b.top),b.width*k,b.height*k);
 const small=width<470;
 if(big){
  for(let x=b.left;x<b.right;x+=500)track(g,[X(x),Y(b.top),X(x),Y(b.bottom)],'#38342c',.8);
  for(let y=b.top;y<b.bottom;y+=500)track(g,[X(b.left),Y(y),X(b.right),Y(y)],'#38342c',.8);
 }
 for(const h of s.hills||[]){
  if(h.kind==='plateau'){
   g.fillStyle=h.z>=150?'#46423b':'#36322c';g.fillRect(X(h.x),Y(h.y),h.w*k,h.h*k);
   g.strokeStyle=h.z>=150?'#918a7b':'#6b655a';g.lineWidth=Math.max(1,2*k*4);g.strokeRect(X(h.x),Y(h.y),h.w*k,h.h*k);
  }else if(h.kind==='slope'){
   g.fillStyle='#524d43';g.fillRect(X(h.x),Y(h.y),h.w*k,h.h*k);
   g.strokeStyle='#ffcf7088';g.lineWidth=Math.max(1,k*3);g.strokeRect(X(h.x),Y(h.y),h.w*k,h.h*k);
  }
 }
 for(const r of s.roads){
  if(!big){
   const q=roadBox(r);
   if(X(q.left)>width+2||X(q.right)<-2||Y(q.top)>height+2||Y(q.bottom)<-2)continue;
  }
  const path=r.pts.map((a,i)=>i%2?Y(a):X(a));
  track(g,path,'#575249',r.width*k);
  if(big&&r.width*k>5){
   g.setLineDash([5,5]);track(g,path,'#aaa38e83',.85);g.setLineDash([]);
  }
 }
 const hill=hillPicture(s);if(hill)g.drawImage(hill.c,X(hill.x),Y(hill.y),hill.w*k,hill.h*k);
 planes(g,s,X,Y,k);
 for(const q of s.props){
  if(q.broken||q.kind==='crate'||q.style==='jet')continue;
  const x=X(q.x),y=Y(q.y),w=q.w*k,h=q.h*k;
  if(x>width||x+w<0||y>height||y+h<0)continue;
  g.fillStyle=q.kind==='gate'?'#ff9478':plain(streetColor(q.style));
  g.fillRect(x,y,Math.max(2,w),Math.max(2,h));
  // Give roofs an illuminated edge and a shaded return. Keep both
  // inside the footprint so the chart still shows the real gaps.
  if(w>7&&h>7&&q.kind==='wall'&&!['lake','pool','water','lawn','slag'].includes(q.style)){
   const lip=Math.min(big?3:1.7,w*.18,h*.18);
   g.fillStyle='#100d1a67';g.fillRect(x,y+h-lip,w,lip);g.fillRect(x+w-lip,y,lip,h-lip);
   g.fillStyle='#fff4cd51';g.fillRect(x,y,w-lip,.95);g.fillRect(x,y+1,.85,h-lip-1);
   if(big&&w>=21&&h>=21){
    g.strokeStyle='#211e244c';g.lineWidth=.85;g.strokeRect(x+3.5,y+3.5,w-lip-7,h-lip-7);
   }
  }
 }
 for(const q of s.bridges){
  const margin=(Math.max(q.reach,q.half)+q.r+45)*k+3;
  if(X(q.x)<-margin||X(q.x)>width+margin||Y(q.y)<-margin||Y(q.y)>height+margin)continue;
  g.save();g.translate(X(q.x),Y(q.y));g.scale(k,k);if(q.vertical)g.rotate(Math.PI/2);
  for(const d of [-1,1]){
   track(g,[-q.reach,d*q.r,q.reach,d*q.r],'#cfc8b8',1.4/k);
   for(const t of [-1,1])track(g,[d*q.half,t*q.r,d*q.half,t*(q.r+45)],'#cfc8b8',1.3/k);
  }
  g.restore();
 }
 for(const q of s.pads){
  const x=X(q.x),y=Y(q.y),d=q.dir;
  if(x< -6||x>width+6||y< -6||y>height+6)continue;
  for(let j=0;j<2;j++)track(g,[x+d*(j*3-3),y-3,x+d*(j*3-.4),y,x+d*(j*3-3),y+3],'#bdb5a3',1);
 }
 if(big){
  const size=small?8.5:width<720?10:11.5;
  g.font='800 '+size+'px '+TYPE;g.textAlign='center';g.textBaseline='middle';
  const district=A.district(s,p.x,p.y),labels=[];
  const pins=[...signals(s),...(s.sprint?.gates||s.race?.gates||[]),...s.cars,...s.portals,...s.pickups.filter(q=>q.ready<=s.time)].map(q=>[X(q.x),Y(q.y)]);
  for(const q of s.districts){
   const active=q.name===district,maxW=Math.min(width/(s.arena==='drivein'?5.4:3.4),g.measureText(q.name).width+9);
   let x,y,best=Infinity;
   for(const shift of [0,-.48,.48])for(const row of [-1.7,1.7,0,-3,3,-4.2,4.2]){
    const tx=clamp(X(q.x)+shift*maxW,maxW/2+3,width-maxW/2-3),ty=clamp(Y(q.y)+row*size,9,height-9);
    const cost=Math.abs(row+1.7)+Math.abs(shift*5)+pins.filter(([u,v])=>Math.abs(u-tx)<maxW/2+5&&Math.abs(v-ty)<size*.8+5).length*8+
     (labels.some(t=>Math.abs(tx-t.x)<(t.w+maxW)/2+3&&Math.abs(ty-t.y)<size*1.7)?99:0);
    if(cost<best){x=tx;y=ty;best=cost;}
   }
   labels.push({x,y,w:maxW});
   g.fillStyle=active?'#17140ffa':'#17140fe0';g.fillRect(x-maxW/2,y-size*.78,maxW,size*1.56);
   if(active){g.fillStyle=pin;g.fillRect(x-maxW/2,y-size*.78,2,size*1.56);}
   g.fillStyle=active?pin:'#f0eadb';g.fillText(q.name,x,y+.5,maxW-5);
  }
 }
 for(const q of s.pickups){
  const x=X(q.x),y=Y(q.y);
  if(x<0||x>width||y<0||y>height)continue;
  if(q.deck>=0&&q.ready<=s.time)dot(g,x,y,big?6.7:5.4,'#cfc8b8');
  if(q.ready<=s.time)pickup(g,q.kind,x,y,big?small?2.8:4.1:width<140?2.7:3.3);
  else if(big&&q.permanent)dot(g,x,y,1.35,'#6e685c');
 }
 for(const q of s.portals){
  dot(g,X(q.x),Y(q.y),6.1,violet);dot(g,X(q.x),Y(q.y),3.6,'#342055');dot(g,X(q.x),Y(q.y),1.65,violet);
 }
 for(const h of s.hazards||[]){
  if(h.kind==='jet'){jet(g,X(h.x),Y(h.y),h.a||0,Math.max(k,.034),h.power);continue;}
  if(h.kind==='slagVent')dot(g,X(h.x),Y(h.y),Math.max(4,(h.r||68)*k),'#ff6628aa');
  else if(h.kind==='lightning')dot(g,X(h.x),Y(h.y),Math.max(4,(h.r||72)*k),'#66e3ffaa');
  else if(h.kind==='spotlight'&&h.cx!==undefined)dot(g,X(h.cx),Y(h.cy),Math.max(4,(h.r||82)*k),'#ffe58f88');
  else if(h.kind==='wheel'){dot(g,X(h.x),Y(h.y),Math.max(6,(h.r||58)*k),'#ff6a22cc');dot(g,X(h.x),Y(h.y),Math.max(3,(h.r||58)*k*.45),'#ffe066');}
  else if(h.kind==='tram'&&h.cx!==undefined){track(g,[X(h.x1),Y(h.y),X(h.x2),Y(h.y)],'#ffbd5680',2);g.fillStyle='#ffb84d';g.fillRect(X(h.cx-58),Y(h.y-24),Math.max(6,116*k),Math.max(3,48*k));}
 }
 danger(g,s,X,Y,k);
 root.LCRShows?.mark(s,(x,y,r,c)=>dot(g,X(x),Y(y),Math.max(r>40?5:1.4,r*k),c));
 for(const p of s.props)if(p.feature==='setpiece'&&!p.broken){
  const x=X(p.x+p.w/2),y=Y(p.y+p.h/2),r=big?6.5:4.5;
  g.fillStyle='#ffaa38';g.beginPath();g.moveTo(x,y-r);g.lineTo(x+r,y);g.lineTo(x,y+r);g.lineTo(x-r,y);g.closePath();g.fill();
  g.strokeStyle='#1d0f08';g.lineWidth=1.2;g.stroke();
 }
 for(const q of v.gates)if(!q.gate.broken){
  const x=X(q.x),y=Y(q.y);
  if(x<0||x>width||y<0||y>height)continue;
  const r=big?5:3.5;
  g.fillStyle='#121427';g.fillRect(x-r-1,y-r-1,2*r+2,2*r+2);
  g.strokeStyle=W.supplies[q.gate.drop].color;g.lineWidth=1.4;
  g.strokeRect(x-r,y-r,2*r,2*r);
  track(g,[x-r+1,y+r-1,x+r-1,y-r+1],g.strokeStyle,1.4);
 }
 if(s.drop){
  const q=s.drop,x=X(q.x),y=Y(q.y),r=big?8:5;
  const tx=big?x:clamp(x,r+2,width-r-2),ty=big?y:clamp(y,r+2,height-r-2);
  g.fillStyle='#1c1311';g.fillRect(tx-r-2,ty-r-2,2*r+4,2*r+4);
  g.strokeStyle='#ffbc42';g.lineWidth=2;g.strokeRect(tx-r,ty-r,r*2,r*2);
  if(q.landed)pickup(g,q.kind,tx,ty,r*.67);
  else track(g,[tx-r*.65,ty-r*.33,tx,ty+r*.35,tx+r*.65,ty-r*.33],'#ffe390',2);
 }
 if(s.attraction){
  const q=s.attraction;
  routeMark(g,X(q.x),Y(q.y),big?7:5,q.color);
 }
 const race=s.sprint||s.race,ob=objective(s);
 if(ob){
  const x=X(ob.x),y=Y(ob.y),r=Math.max(big?8:5,k*ob.r);
  g.strokeStyle=pin;g.lineWidth=2;g.beginPath();g.arc(x,y,r,0,TAU);g.stroke();
  pointer(g,x,y,ob.a||0,big?8:5,pin);
  if(!big&&(x<7||y<7||x>width-7||y>height-7)){
   const a=Math.atan2(y-height/2,x-width/2),m=Math.min((width/2-9)/Math.max(.001,Math.abs(x-width/2)),(height/2-9)/Math.max(.001,Math.abs(y-height/2)));
   pointer(g,width/2+(x-width/2)*m,height/2+(y-height/2)*m,a,6,pin);
  }
  if(big&&s.convoy){
   g.setLineDash([5,6]);track(g,s.convoy.path.flatMap(p=>[X(p.x),Y(p.y)]),'#faca4499',1.8);g.setLineDash([]);
   const finish=s.convoy.path.at(-1),fx=X(finish.x),fy=Y(finish.y);
   g.fillStyle='#ffce45';g.fillRect(fx-1,fy-14,2,15);
   for(let i=0;i<4;i++)for(let j=0;j<3;j++){
    g.fillStyle=(i+j)%2?'#1a1717':'#fff3b2';g.fillRect(fx+1+i*3,fy-14+j*3,3,3);
   }
  }
 }
 if(race){
  const r=race;
  if(big){
   g.setLineDash([4,5]);
   track(g,r.gates.flatMap(q=>[X(q.x),Y(q.y)]),'#fffbe999',1.75);
   g.setLineDash([]);
  }
  if(r.echo)pointer(g,X(r.echo.x),Y(r.echo.y),r.echo.a,big?8:5,'#ff58af');
 }
 if(v.target||!big)guidance(g,s,v,k,ox,oy,big?2.3:1.6,id);
 for(const q of signals(s)){
  const x=X(q.x),y=Y(q.y),tape=q===s.air?.bus,r=big?10:6;
  if(!big&&!signalVisible(s,q))continue;
  if(x<0||y<0||x>width||y>height)continue;
  g.fillStyle='#15131a';g.fillRect(x-r-2,y-r-2,r*2+4,r*2+4);
  g.fillStyle=q.collapse?'#ff7540':tape?'#ffcf39':'#5df9ec';g.fillRect(x-r,y-r,r*2,r*2);
  g.fillStyle='#17140f';g.font='900 '+(big?15:10)+'px '+TYPE;g.textAlign='center';g.textBaseline='middle';g.fillText(q.collapse?'!':tape?'13':'ϟ',x,y+.5);
 }
 if(s.editor?.active&&big){
  const e=s.editor;
  if(e.points.length){
   g.setLineDash([4,4]);track(g,[X(e.start.x),Y(e.start.y),...e.points.flatMap(([x,y])=>[X(x),Y(y)])],'#ffdb61',2);g.setLineDash([]);
  }
  g.textAlign='center';g.textBaseline='middle';g.font='900 13px '+TYPE;
  dot(g,X(e.start.x),Y(e.start.y),11,'#12252b');g.fillStyle='#70f5e0';g.fillText('S',X(e.start.x),Y(e.start.y));
  e.points.forEach(([x,y,deck],i)=>{
   dot(g,X(x),Y(y),12,'#1b1719');dot(g,X(x),Y(y),10,i===5?'#76f6dc':pin);
   g.fillStyle='#17140f';g.fillText(String(i+1)+(deck>=0?'↑':''),X(x),Y(y)+.5);
  });
 }
 if(race){
  g.font='900 '+(big?12:10)+'px '+TYPE;g.textAlign='center';g.textBaseline='middle';
  for(const q of race.gates){
   const x=X(q.x),y=Y(q.y),active=q===v.target,done=q.checkpoint<=(s.race?race.progress[id]:race.splits.length);
   const r=big?10:7;
   dot(g,x,y,r+2,'#17140f');dot(g,x,y,r,active?pin:done?you:'#8f897c');
   g.fillStyle='#17140f';g.fillText(String(q.checkpoint),x,y+.5);
  }
 }else if(v.target){
  const x=X(v.target.x),y=Y(v.target.y);
  g.strokeStyle=pin;g.lineWidth=2.4;g.beginPath();g.arc(x,y,8,0,TAU);g.stroke();
 }
 const series=root.LCRSignal?.focus(s);
 for(const q of s.cars){
  if(!trackable(s,q,id))continue;
  const crowned=s.crown?.id===q.id;
  let x=X(q.x),y=Y(q.y);
  const payback=s.matchRules?.drivers[id]?.foe===q.id;
  const rematch=q.id===s.rematch&&!(q.safeUntil>s.time);
  const pal=!!s.humans?.includes(q.id);
  const color=W.allies?.(s,id,q.id)?'#62f1d7':pal?friend:crowned?'#ffdb40':payback?'#ff8857':rematch?'#6efff4':q===series?'#f4abff':q.vendetta?'#ff9c45':q.rivalName?'#ffb754':rival;
  if(!big&&(x<6||y<6||x>width-6||y>height-6)){
   const angle=Math.atan2(y-height/2,x-width/2);
   const m=Math.min((width/2-7)/Math.abs(x-width/2),(height/2-7)/Math.abs(y-height/2));
   pointer(g,width/2+(x-width/2)*m,height/2+(y-height/2)*m,angle,5.2,color);
  }else if(crowned){
   const r=big?9:7;
   const peak=[x-r,y-r*.5,x-r*.42,y,x,y-r*.85,x+r*.42,y,x+r,y-r*.5,x+r*.7,y+r*.56,x-r*.7,y+r*.56,x-r,y-r*.5];
   track(g,peak,'#17140f',3.7);g.fillStyle=color;g.fill();
  }else if(payback){
   dot(g,x,y,7.2,'#17140f');dot(g,x,y,5.7,color);dot(g,x,y,3.8,'#17140f');dot(g,x,y,1.9,color);
  }else if(rematch){
   const diamond=[x,y-7,x+7,y,x,y+7,x-7,y,x,y-7];
   track(g,diamond,'#17140f',5);track(g,diamond,color,2.6);
  }else if(q===series){
   const k=big?8.5:6;
   const flag=[x-k,y-k,x+k,y-k,x+k,y+k,x-k,y+k,x-k,y-k];
   track(g,flag,'#17140f',5);track(g,flag,color,2.4);dot(g,x,y,2,color);
  }else if(q.vendetta){
   dot(g,x,y,6.3,'#17140f');
   for(const d of [-1,1])track(g,[x-3.6,y-d*3.6,x+3.6,y+d*3.6],color,2.4);
  }else if(pal){
   const r=big?8:6.4,diamond=[x,y-r,x+r,y,x,y+r,x-r,y,x,y-r];
   track(g,diamond,'#17140f',4);g.fillStyle=color;g.fill();
  }else{
   dot(g,x,y,q.boss?7.2:5.1,q.boss?'#ffd84d':'#17140f');dot(g,x,y,q.boss?4.9:3.9,q.boss?'#ff3c4f':color);
  }
 }
 pointer(g,X(p.x),Y(p.y),p.a,big?9.2:6.8,you);
 g.restore();
}
// The speedometer beside the radar, in the same black and yellow. Its face
// stops at 160, above anything the garage can do on level ground.
const DIAL=46;
function dial(g,w,h,{mph=0,boosting=false}={}){
 const x=w-176-10-12-DIAL,y=h-10-DIAL,top=160,turn=v=>Math.PI*(.75+1.5*clamp(v/top,0,1)),reach=DIAL-9;
 const hot=boosting?'#ff8a2b':'#f2b21b',at=turn(mph);
 g.save();g.translate(x,y);
 const ring=(r,color)=>{g.fillStyle=color;g.beginPath();g.arc(0,0,r,0,TAU);g.fill();};
 ring(DIAL,'#17140f');ring(DIAL-2,'#f2b21b');ring(DIAL-4,'#17140f');
 g.lineCap='butt';g.lineWidth=5;
 g.strokeStyle='#3a3427';g.beginPath();g.arc(0,0,reach-1.5,turn(0),turn(top));g.stroke();
 if(mph>0){g.strokeStyle=hot;g.beginPath();g.arc(0,0,reach-1.5,turn(0),at);g.stroke();}
 g.strokeStyle='#e8e2d2';
 for(let v=0;v<=top;v+=20){
  const a=turn(v),cos=Math.cos(a),sin=Math.sin(a),long=v%40?4:7;
  g.lineWidth=v%40?1.2:2;g.beginPath();g.moveTo(cos*(reach+1),sin*(reach+1));g.lineTo(cos*(reach+1-long),sin*(reach+1-long));g.stroke();
 }
 g.fillStyle='#e8e2d2';g.textAlign='center';g.textBaseline='alphabetic';
 g.font='900 25px '+TYPE;g.fillText(String(mph),0,8);
 g.font='800 9px '+TYPE;g.fillStyle='#f2b21b';g.fillText('MPH',0,20);
 // A red pointer on the rim keeps clear of the number.
 g.rotate(at);g.fillStyle='#ff4a3d';g.strokeStyle='#17140f';g.lineWidth=1.5;
 g.beginPath();g.moveTo(reach+3,0);g.lineTo(reach-13,-4);g.lineTo(reach-13,4);g.closePath();g.stroke();g.fill();
 g.restore();
}
function radar(g,s,w,h,device,tactical,aside=0,viewCar=0){
 const id=carId(s,viewCar),v=navigate(s,id),p=s.cars[id],tiny=w<600||h<342;
 const width=tiny?Math.round(clamp(w*.31,98,128)):176,height=tiny?64:103;
 const k=width/(tiny?1480:1760),x=w-width-10,y=h-height-10,cap=tiny?18:21;
 g.save();g.translate(x,y);
 map(g,s,v,width/2-p.x*k,height/2-p.y*k,k,width,height,false,id);
 g.fillStyle='#17140f';g.fillRect(0,-cap,width,cap);
 g.strokeStyle='#17140f';g.lineWidth=6;g.strokeRect(0,-cap,width,height+cap);g.strokeStyle='#f2b21b';g.lineWidth=2;g.strokeRect(0,-cap,width,height+cap);
 g.font='800 '+(tiny?9:11)+'px '+TYPE;g.textAlign='left';g.textBaseline='middle';
 g.fillStyle=v.target?pin:'#f2b21b';
 // The gate can be directly overhead. Give the distance to the turn the arrow points to.
 const next=v.path.find(q=>distance(p,q)>58);
 const ramp=next&&v.target?.checkpoint&&root.LCRSprint?.missedRamp(s,p,v.target);
 const caption=ramp?'TO RAMP':v.target?name(s,v.target).toUpperCase():A.district(s,p.x,p.y);
 g.fillText(caption,6,-cap*.5+.5,width-(tiny?(v.target?39:32):62));
 g.fillStyle='#e8e2d2';g.textAlign='right';g.fillText(v.target?Math.round(distance(p,ramp?next:v.target)/10)+'m':device,width-5,-cap*.5+.5);
 g.restore();
 const hot=$('openMap');
 const dim=width+'×'+(height+cap);
 if(hot.dataset.dim!==dim){
  hot.style.width=(width+2)+'px';hot.style.height=(height+cap+2)+'px';hot.dataset.dim=dim;
 }
 // Keep the next turn visible without painting guidance over the road.
 if(next){
  const a=Math.atan2(next.y-p.y,next.x-p.x);
  const rel=tactical?a:a-p.a-Math.PI/2;
  const m=Math.min((width*.5-11)/Math.max(.001,Math.abs(Math.cos(a))),(height*.5-9)/Math.max(.001,Math.abs(Math.sin(a))));
  if(v.target)pointer(g,x+width/2+Math.cos(a)*m,y+height/2+Math.sin(a)*m,a,5.5,pin);
  if(!tiny&&v.target){
   const b=h-32;
   dot(g,x-25-aside,b,16,'#17140fef');pointer(g,x-25-aside,b,rel,9,pin);
  }
 }
}
function chart(s,viewCar=0){
 const btn=$('mapRoute'),station=$('mapBus'),trap=$('mapCollapse'),site=s.night?.sites?.[0];
 if(trap){
  trap.hidden=!site||site.warnedAt!==null;
  trap.setAttribute('aria-pressed',String(!!site&&view(s).target===site.pin));
 }
 if(station){
  station.hidden=!s.air?.bus||!!s.air.collected;
  station.setAttribute('aria-pressed',String(!!s.air?.bus&&view(s).target===s.air.bus));
 }
 const editing=!!s.editor?.active,racing=!!(s.sprint||s.race);
 const make=$('mapMake'),tools=$('routeTools'),objectiveButton=$('mapObjective');
 if(make){
  make.hidden=!s.routeStart||racing;make.setAttribute('aria-pressed',String(editing));
  make.textContent=editing?'Map tools':'Make your run';
 }
 if(tools)tools.hidden=!editing;
 if(objectiveButton){
  const zone=objective(s);
  objectiveButton.hidden=!zone;
  objectiveButton.textContent=s.convoy?'Carrier':'87.3 FM';
  objectiveButton.setAttribute('aria-pressed',String(!!zone&&view(s).target===zone));
 }
 btn.hidden=!s.attraction||racing||editing;
 $('mapClear').hidden=$('mapKey').hidden=racing||editing;
 if($('mapFriend'))$('mapFriend').hidden=!(s.humans?.length>1);
 $('mapPanel').setAttribute('data-sprint',String(racing));
 $('mapPanel').setAttribute('data-editor',String(editing));
 if(s.attraction){
  btn.textContent=s.attraction.title;
  btn.style.setProperty('--route',s.attraction.color);
  btn.setAttribute('aria-pressed',String(view(s).target===s.attraction));
 }
 const id=carId(s,viewCar),scale=Math.min(root.devicePixelRatio||1,2),sv=view(s),v=navigate(s,id);
 const p=s.cars[id];
 // Hints can wrap after a pin or a new gate. Lay them out before reading the
 // canvas size so the drawing and tap coordinates use the same rectangle.
 chartLabels(s,id,p,v,editing,racing);
 const canvas=$('chart'),r=canvas.getBoundingClientRect(),w=r.width,h=r.height;
 if(w<2||h<2)return;
 canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
 const g=canvas.getContext('2d'),b=s.bounds;
 g.setTransform(scale,0,0,scale,0,0);
 const k=Math.min((w-10)/b.width,(h-10)/b.height)*(v.zoom?2.3:1);
 const t=v.center||v.target||p;
 const offset=(extent,n,q)=>extent>n?(extent-n)/2:clamp(extent/2-q*k,extent-n-2,2);
 const a=offset(w,k*b.width,t.x-b.left),c=offset(h,k*b.height,t.y-b.top);
 Object.assign(sv,{k,ox:a-b.left*k,oy:c-b.top*k});
 g.translate(a,c);
 map(g,s,v,-b.left*k,-b.top*k,k,b.width*k,b.height*k,true,id);
 g.strokeStyle='#f2b21b';g.strokeRect(0,0,b.width*k,b.height*k);
}
function chartLabels(s,id,p,v,editing,racing){
 $('mapZoom').setAttribute('aria-pressed',String(!!v.zoom));
 $('mapZoom').textContent=v.zoom?'Fit':'Zoom';
 $('mapTitle').textContent=s.mapName;
 $('mapPlace').textContent='Paused in '+A.district(s,p.x,p.y);
 $('mapClear').disabled=!v.target;
 $('mapHunt').hidden=!!s.explore||!!s.race;
 $('mapHunt').setAttribute('aria-pressed',String(!!v.target?.spec));
 const rival=priority(s,id);
 $('mapHunt').textContent=v.target?.spec?'Tracking':!rival?'Hunt rival':rival.id===s.crown?.id?'Hunt crown':rival.id===s.matchRules?.drivers[id]?.foe?'Payback':rival.id===s.rematch?'Rematch':s.air?.tied?'Decider':'Rivalry';
 if(editing){
  const e=s.editor,n=e.points.length;
  $('mapStatus').textContent=e.message||(n===6?'Ready. Copy the code or race your route.':'Tap an open road for gate '+(n+1)+'. S marks the start. Use Mark here to place a gate at your car.');
  return;
 }
 if(v.target?.moving&&v.target===objective(s)){
  $('mapStatus').textContent=s.convoy?'Carrier pinned. Follow the dashed line to the flag.':s.broadcast.target.title+'. Hold the ring alone.';
  return;
 }
 if(racing&&v.target){
  $('mapStatus').textContent='Next: '+v.target.title+', '+A.district(s,v.target.x,v.target.y)+'. '+v.target.cue;
  return;
 }
 const area=v.target&&A.district(s,v.target.x,v.target.y);
 $('mapStatus').textContent=v.target===s.drop&&s.drop?s.drop.title+', '+area+(s.drop.landed?'. Landed':'. '+Math.ceil(s.drop.ready-s.time)+'s'):s.drop&&!v.target?'Tap the gold crate to track the '+W.supplies[s.drop.kind].label+' drop.':v.target?.tip|| (v.target?.spec?'Tracking '+name(s,v.target)+', '+area:v.target?'Pinned: '+(v.target.kind||v.target.other!==undefined?name(s,v.target)+', ':'')+area:v.zoom?'Drag to pan. Tap a road to pin it.':v.gates.length?'Tap a striped gate to see its reward.':'Tap a road, rival or supply to set a route.');
 for(const btn of $('mapKey').children){
  const kind=btn.dataset.kind;
  btn.hidden=!!(s.mutators?.bumper&&W.supplies[kind].field);
  btn.style.setProperty('--supply',W.supplies[kind].color);
  btn.disabled=!s.pickups.some(q=>q.kind===kind&&q.ready<=s.time);
  btn.setAttribute('aria-pressed',String(v.target?.kind===kind));
 }
}
const api={radar,jet,dial,DIAL,tactical,danger,chart,mark,choose,nearestPickup,signalVisible,clear,view,navigate,hunt,attraction,bus,collapse,pinObjective};
if(node)module.exports=api;
root.LCRAtlas=api;
})(globalThis);
