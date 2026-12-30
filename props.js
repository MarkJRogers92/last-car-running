// Scenery models: which ones stand where on each full map, and the street
// furniture a car can knock about. All of it is for show. Nothing here is
// solid, scored or seen by the rivals, and the simulation never reads it.
//
// Heavy things (houses, parked cars, rocks, trees) only ever stand inside
// footprints that are already solid. Everything outside them is light enough
// to be sent flying.
(function(root){
'use strict';
const TAU=2*Math.PI,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const mix=n=>{n=Math.imul(n^n>>>15,2246822519);n=Math.imul(n^n>>>13,3266489917);return ((n^n>>>16)>>>0)/4294967296;};
const roll=(...k)=>mix(k.reduce((a,b)=>Math.imul(a,31)+Math.round(b*7)|0,17));
const pickOf=(list,n)=>list[Math.min(list.length-1,Math.floor(n*list.length))];
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
// Tints. Paint is stored pale, so these are close to what is seen.
const CARS=['#c9d2dc','#b04a48','#3f6f9c','#d8b35a','#3d4552','#7fa58b','#e6e0d2','#8a5a7c','#c77a42'].map(rgb);
const HOMES=['#f2ead8','#bcd0dc','#e8c9a8','#cfd9b8','#dcb9b4','#c9c3dc','#f0dc9e'].map(rgb);
const FIRS=[[1,1,1],[.86,1.05,.98],[1.16,1.12,.92],[.78,.92,1.02],[1.05,1.18,1.06]];
const MAPLES=[[2.05,.92,.50],[2.35,1.20,.46],[1.75,.66,.50],[1.05,1.02,.92],[2.2,1.45,.5]];
const GREENS=[[1,1,1],[.92,1.08,1],[1.12,1.10,.86]];
const AWNINGS=['#e0584e','#3f8fae','#e0a33c','#5a9a6a','#9a63b8'].map(rgb);
const ROCK={fossil:[.80,.90,.98],drivein:[1.30,.70,.52],suburbs:[.78,.83,.98],ironworks:[.72,.62,.58],pier:[.74,.84,.92],mall:[.8,.8,.9],airport:[.8,.82,.9]};
const venue=s=>s.arena||'mall';
const swapped={forest:'fir',pine:'fir',stone:'rocks',cliff:'rocks',yard:'sedan',scrap:'scrap'};
// Footprints whose plain building gives way to models, by name.
const HOMESTEADS=['PORCH LOT','CUL-DE-SAC','EAST GARAGE','SOUTH BLOCK','CREEK LOT'];
const DINERS=['BURGER BAR','POPCORN','STARLITE'];
function kindOf(s,p){
 const {style,name}=p;
 // A landmark on the roof needs the plain building underneath it.
 if(s.structures?.some(q=>q.z>30&&q.x>p.x&&q.x<p.x+p.w&&q.y>p.y&&q.y<p.y+p.h))return null;
 if(style==='suburb')return HOMESTEADS.includes(name)?'homes':null;
 if(style==='lodge')return p.w>300?'cabins':null;
 if(style==='camp')return venue(s)==='drivein'?'caravans':'cabins';
 if(name==='TRAILER PARK')return 'caravans';
 if(style==='diner')return DINERS.includes(name)?'diner':null;
 if(style==='lawn')return 'lawn';
 return swapped[style]?style:null;
}
const FIRST={homes:'house',cabins:'cabin',caravans:'caravan',diner:'diner',lawn:'maple'};
// The model that takes over from a plain block once it has loaded.
// Landmark meshes that also have a placed model, and the size it was built at.
const FINE={ribcage:1000,rex:468,palm:190,airliner:600,tower:760,radar:330,fueltank:200};
const AIRPORT={airliner:'air-liner',tower:'air-tower',radar:'air-radar',fueltank:'air-fueltank'};
const fine=mesh=>mesh==='ribcage'?'landmark-ribs':AIRPORT[mesh]||(FINE[mesh]?'landmark-'+mesh:null);
// One model wears the colours of every airline: stripes and tail are stored pale.
const LIVERIES=['#c8402a','#1f7f86','#d98a1c','#2f4f9e','#7a3a86','#3c7d4a'].map(rgb);
const livery=(s,q)=>LIVERIES[Math.max(0,s.structures.filter(o=>o.mesh==='airliner').indexOf(q))%LIVERIES.length];
function standin(s,p){const kind=kindOf(s,p);return kind&&(FIRST[kind]||swapped[kind]);}

function groundAt(s,x,y){return s.hills?.length&&root.LCRArenas?.terrainAt?root.LCRArenas.terrainAt(s,x,y).z:0;}
// Which side of a footprint looks onto the nearest road: a unit direction.
function towardRoad(s,p,sides=[[1,0],[-1,0],[0,1],[0,-1]]){
 let best=Infinity,out=sides[0];
 for(const [u,v] of sides){
  const x=p.x+p.w/2+u*p.w/2,y=p.y+p.h/2+v*p.h/2,d=roadGap(s,x+u*40,y+v*40);
  if(d<best){best=d;out=[u,v];}
 }
 return out;
}
const runsOf=new WeakMap();
function runs(s){
 let list=runsOf.get(s.roads);
 if(!list){
  list=[];
  for(const {width,pts} of s.roads)for(let j=0;j<pts.length-2;j+=2){
   const [x,y,a,b]=pts.slice(j,j+4),len=Math.hypot(a-x,b-y);
   if(len)list.push({x,y,len,r:width/2,u:(a-x)/len,v:(b-y)/len,
    left:Math.min(x,a),right:Math.max(x,a),top:Math.min(y,b),bottom:Math.max(y,b)});
  }
  runsOf.set(s.roads,list);
 }
 return list;
}
// Distance from the nearest kerb. Negative on the road itself.
function roadGap(s,x,y){
 let best=Infinity;
 for(const t of runs(s)){
  // Skip the short chords of a distant bend once a closer road is known.
  const reach=best+t.r;
  if(x<t.left-reach||x>t.right+reach||y<t.top-reach||y>t.bottom+reach)continue;
  const dx=x-t.x,dy=y-t.y,k=clamp(dx*t.u+dy*t.v,0,t.len);
  best=Math.min(best,Math.hypot(dx-k*t.u,dy-k*t.v)-t.r);
 }
 return best;
}

// Pavement: how far it reaches from the kerb, and round each building.
const PAVED={airport:34,mall:46,pier:40,suburbs:30,ironworks:26,drivein:24,fossil:0};
const urban=['garage','shop','bowling','station','cinema','record','arcade','rink','food','radio','motel','service','depot','diner','gas','midway','ferry','suburb','foundry','smelter','plinth','quarry','boardwalk'];
function apron(s,p){
 const kind=kindOf(s,p),where=venue(s);
 return urban.includes(p.style)&&!kind?where==='mall'?58:where==='pier'||where==='airport'?46:34:kind==='diner'?30:0;
}
// Open ground: room for something `r` wide, clear of the road by `gap`, of
// walls, pickups, pads, portals, starting places, landmarks and slopes.
function wingway(s,x,y,r){
 if(venue(s)!=='airport')return false;
 for(const q of s.structures)if(q.mesh==='airliner'){
  const dx=x-q.x,dy=y-q.y,u=dx*Math.cos(q.angle)+dy*Math.sin(q.angle),v=dy*Math.cos(q.angle)-dx*Math.sin(q.angle);
  if(u>-330-r&&u<330+r&&Math.abs(v)<(u>-80-r&&u<130+r?125:46)+r)return true;
 }
 return false;
}
function open(s,x,y,r,gap=r*.55,deck=false){
 const b=s.bounds;
 if(x<b.left+30+r||x>b.right-30-r||y<b.top+30+r||y>b.bottom-30-r)return false;
 if(roadGap(s,x,y)<gap)return false;
 // Nothing stands where a wing passes or a plane turns in to its gate.
 if(wingway(s,x,y,r))return false;
 for(const p of s.props)if(p.style!=='foot'&&x>p.x-r-3&&x<p.x+p.w+r+3&&y>p.y-r-3&&y<p.y+p.h+r+3)return false;
 for(const [near,items] of [[46,s.pickups],[92,s.pads],[118,s.portals],[96,s.starts.flat().map(([x,y])=>({x,y}))]])
  for(const q of items)if(Math.hypot(q.x-x,q.y-y)<near+r)return false;
 for(const q of s.structures)if((q.z||0)<30&&q.mesh!=='airliner'&&Math.hypot(q.x-x,q.y-y)<Math.min(300,q.size*.36)+r)return false;
 for(const q of s.hazards||[])if(q.kind==='jet'?false:q.kind==='tram'?Math.abs(y-q.y)<70+r:Math.hypot((q.x??q.cx??1e9)-x,(q.y??q.cy??1e9)-y)<120)return false;
 for(const q of s.bridges||[]){const [u,v]=root.LCRArenas.bridgeUV({x,y},q);if(Math.abs(u)<q.reach+70&&Math.abs(v)<q.r+20+r)return false;}
 if(venue(s)==='pier'&&y>1445&&!deck)return false;
 const z=groundAt(s,x,y);
 for(const [u,v] of [[1,1],[-1,1],[1,-1],[-1,-1]])if(Math.abs(groundAt(s,x+u*(r+6),y+v*(r+6))-z)>1)return false;
 return true;
}

// On real hills everything is placed as if the map were flat, then stood on
// the land. A wide piece settles a little, so no edge of it hangs in the air.
function stood(s,make){
 const v=root.LCRHills?.level(s);
 if(!v||v.s===s)return make(s);
 const list=make(v.s);
 for(const o of list){
  const z=groundAt(s,o.x,o.y),r=Math.min(40,(o.r||0)*.7);
  const low=r?Math.min(...[[r,0],[-r,0],[0,r],[0,-r]].map(([u,w])=>groundAt(s,o.x+u,o.y+w))):z;
  o.z=(o.z||0)+z-(z-low)*.6;if(o.own)o.own=v.own(o.own);
 }
 return list;
}
// The Bone Run: five pairs of ribs and their footings, the backbone they hang
// from, and the skull at the head of it. Set out as in tools/build96-bones.py.
function joint(i){
 const neck=Math.max(0,-6-i),tail=Math.max(0,i-6);
 return {x:31+109/3*i,z:286-13*(i/6)**2-11*neck**1.6-4.2*tail**1.6,k:1-.10*tail-.05*neck};
}
function bones(out,q){
 const k=q.size/1000,z=q.z||0,put=(m,x,h,o)=>out.push({m:'landmark-'+m,x:q.x+x*k,y:q.y,z:z+h*k,a:0,mesh:q.mesh,slim:30*k,...o});
 for(let i=-2;i<3;i++){
  const big=k*(1-.0125*Math.abs(i)**1.25),a=[-.014,.02,0,-.018,.012][i+2];
  put('ribs',109*i,0,{k:big,a});put('ribfoot',109*i,0,{k:big,a});
 }
 for(let i=-8;i<12;i++){
  const b=joint(i),pitch=-Math.atan2(joint(i+.5).z-joint(i-.5).z,109/3)/2;
  put('vertebra',b.x,b.z,{k:k*b.k*(1+.04*Math.sin(i*2.7)),q:[0,Math.sin(pitch),0,Math.cos(pitch)]});
 }
 // Turned to face the traffic coming in from the west, nose down.
 put('skull',-320,232,{k,slim:70*k,q:[-Math.sin(.12),0,Math.cos(.12),0]});
}
// What hangs over a road is kept apart from what stands on the ground.
let hung=null;
function overhead(s){
 if(hung?.key!==s.mapName)hung={key:s.mapName,list:stood(s,v=>{
  const out=[];for(const q of v.structures||[])if(q.mesh==='ribcage')bones(out,q);return out;
 })};
 return hung.list;
}
let kept=null;
function fixed(s){
 if(kept?.key===s.mapName)return kept.list;
 const list=stood(s,place);
 kept={key:s.mapName,list};return list;
}
function place(s){
 const out=[],where=venue(s);
 // Drives and paths under the models, painted by the street baker.
 const pads=out.pads=[];
 // A landmark with a finer model stands exactly where its plain mesh does.
 for(const q of s.structures||[])if(FINE[q.mesh]&&q.mesh!=='ribcage')out.push({m:fine(q.mesh),x:q.x,y:q.y,z:q.z,a:q.angle,k:q.size/FINE[q.mesh],...(q.mesh==='airliner'?{dye:livery(s,q),own:q,thin:.24}:{})});
 // Old-world plants for the eight pots that stand round the Rex.
 for(const q of s.structures||[])if(q.mesh==='hatchery')
  for(const [i,x] of [-269,-197,91,161].entries())for(const d of [-1,1])out.push({m:'cycad',x:q.x+x*q.size/1000,y:q.y+d*145*q.size/1000,z:(q.z||0)+17,a:i*1.9+d,k:.82+.10*((i*3+d+1)%4)});
 const put=(m,x,y,z,a=0,k=1,dye,own)=>out.push({m,x,y,z,a,k,dye,own});
 // A border of hedge or fence. It stands on the edge that stops a car.
 function border(p,z,kinds,seed,gates=[]){
  for(const [x,y,u,v,len] of [[p.x+7,p.y+p.h/2,0,1,p.h],[p.x+p.w-7,p.y+p.h/2,0,1,p.h],[p.x+p.w/2,p.y+7,1,0,p.w],[p.x+p.w/2,p.y+p.h-7,1,0,p.w]]){
   const n=Math.max(1,Math.round((len-10)/60)),k=(len-6)/n/60;
   for(let i=0;i<n;i++){
    const t=(i+.5-n/2)*(len-6)/n,m=kinds[Math.abs(seed+(u?1:0)+(i>n/2?1:0))%kinds.length];
    const face=u?(y>p.y+p.h/2?1:-1)*Math.PI/2:x>p.x+p.w/2?0:Math.PI;
    if(gates.some(([a,b])=>Math.hypot(a-x-u*t,b-y-v*t)<34))continue;
    put(m,x+u*t,y+v*t,z,face,k,m==='hedge'?pickOf(GREENS,roll(x,y,i)).map(c=>c*.66):undefined,p);
   }
  }
 }
 function tree(m,x,y,z,k,own,n){put(m,x,y,z,n*TAU,k,pickOf(m==='fir'?FIRS:MAPLES,mix(Math.round(n*1e6))),own);}
 function woods(p,leafy){
  const z=(p.baseZ||0)+17,cols=Math.max(1,Math.floor(p.w/92)),rows=Math.max(1,Math.floor(p.h/88));
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
   const n=roll(p.x,p.y,i,j),q=roll(p.y,i,j,5);
   const inner=i&&j&&i<cols-1&&j<rows-1;
   if(inner&&q>.42)continue;
   const x=p.x+p.w/cols*(i+.24+.52*n),y=p.y+p.h/rows*(j+.24+.52*q);
   if(!inner&&n>.84)put('rocks',x,y,z-9,q*TAU,.24+.2*q,ROCK[where],p);
   else tree(leafy&&q>.62?'maple':'fir',x,y,z,leafy&&q>.62?1+.5*n:.72+.72*n+(inner?.35:0),p,n);
  }
 }
 function crag(p){
  const z=(p.baseZ||0)-6,{x,y,w,h}=p,dye=ROCK[where],small=Math.min(w,h);
  const base=clamp(small/250,.62,1.25);
  for(const [X,Y,u,v,len] of [[x,y,1,0,w],[x,y+h,1,0,w],[x,y,0,1,h],[x+w,y,0,1,h]]){
   const n=Math.max(1,Math.round(len/(118*base)));
   for(let i=0;i<n;i++){
    const a=roll(X,Y,u,i),b=roll(Y,X,v,i),k=base*(.72+.42*a),t=(i+.5)*len/n,inset=62*k;
    const cx=clamp(X+u*t,x+inset,x+w-inset),cy=clamp(Y+v*t,y+inset,y+h-inset);
    put('rocks',small<2*inset?x+(w<h?w/2:clamp(u*t,inset,w-inset)):cx,small<2*inset?y+(h<w?h/2:clamp(v*t,inset,h-inset)):cy,z-14*b,b*TAU,small<2*inset?small/150:k,dye.map(c=>c*(.88+.22*a)),p);
   }
  }
  const nx=Math.floor((w-200)/210),ny=Math.floor((h-200)/210);
  for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){
   const a=roll(x,i,j),b=roll(y,j,i);
   put('rocks',x+100+(i+.5)*(w-200)/nx+40*(a-.5),y+100+(j+.5)*(h-200)/ny+40*(b-.5),z+10,a*TAU,base*(1.35+.6*b),dye.map(c=>c*(.9+.2*b)),p);
  }
 }
 // Two homes back to back with a drive, a car and a tree each.
 function homes(p){
  const z=(p.baseZ||0)+2,cx=p.x+p.w/2,cy=p.y+p.h/2,tall=p.h>=p.w,gates=[];
  for(const d of [-1,1]){
   const n=roll(p.x,p.y,d),low=n>.5,m=low?'bungalow':'house',k=low?.80:.82,deep=low?81*k:94*k,broad=low?131*k:118*k;
   // Along the shorter side the house faces out; along the longer it steps.
   const u=tall?1:0,v=tall?0:1,out=(tall?p.w:p.h)/2,side=(tall?p.h:p.w)/2;
   const depth=out-deep-30,shift=-(side-broad-26);
   const X=(a,b)=>[cx+d*(u*a+v*b),cy+d*(v*a-u*b)],face=(d>0?0:Math.PI)+(tall?0:Math.PI/2);
   put(m,...X(depth,shift),z,face,k,pickOf(HOMES,roll(p.y,d,3)),p);
   const free=side-26,drive=(free+shift+broad)/2+8;
   // The parked car fills the gateway, so the way in never looks open.
   gates.push(X(out-7,drive));pads.push([X(out-1,drive-19),X(out-1,drive+19),X(out-122,drive+19),X(out-122,drive-19)].map(q=>[...q,z-.1]));
   put(n*7%1>.72?'van':'sedan',...X(out-41,drive),z+.6,face+(n>.3?0:Math.PI),1,pickOf(CARS,roll(p.x,d,9)),p);
   tree('maple',...X(out-150,free-24),z-1,.95+.35*n,p,roll(p.y,d));
   tree('maple',...X(out-34,shift-broad*.2),z-1,.55+.2*n,p,roll(p.x,d,4));
   put('mailbox',...X(out-20,drive-34),z,face,.8,pickOf(AWNINGS,n),p);
   if(n>.4)put('grill',...X(out-172,drive-20),z,n*TAU,1,undefined,p);
   put('chair',...X(out-168,drive+10),z,n*9,1,undefined,p);
  }
  border(p,z-1,['picket','hedge'],Math.round(p.x),gates);
 }
 function lawn(p){
  const z=(p.baseZ||0)+2,cx=p.x+p.w/2,cy=p.y+p.h/2;
  const [u,v]=towardRoad(s,p),face=Math.atan2(v,u),wide=u?p.h:p.w,deep=u?p.w:p.h;
  const at=(a,b)=>[cx+u*a-v*b,cy+v*a+u*b];
  if(wide>=340&&p.name!=='OAK YARD')put('bungalow',...at(-deep/2+110,0),z,face,.92,pickOf(HOMES,roll(p.x,p.y)),p);
  for(let i=0;i<5;i++)tree('maple',...at((i%2?.32:.02)*deep,(i-2)*wide*.2),z-1,.75+.5*roll(p.x,i),p,roll(p.y,i));
  put('picnic',...at(deep*.26,wide*.13),z,.4,1,undefined,p);put('grill',...at(deep*.3,wide*.25),z,0,1,undefined,p);
  for(const q of [-1,1])put('chair',...at(deep*.36,q*24-wide*.12),z,face+q,1,undefined,p);
  border(p,z-1,['hedge','picket'],Math.round(p.y));
 }
 function cabins(p){
  const z=(p.baseZ||0)+2,[u,v]=towardRoad(s,p,p.w>p.h?[[0,1],[0,-1]]:[[1,0],[-1,0]]),wide=u?p.h:p.w,deep=u?p.w:p.h;
  const at=(a,b)=>[p.x+p.w/2+u*a-v*b,p.y+p.h/2+v*a+u*b],face=Math.atan2(v,u);
  const n=Math.max(1,Math.floor((wide-40)/225)),k=clamp((deep-90)/200,.75,1.06);
  const rows=deep>420?[1,-1]:[1];
  for(const r of rows)for(let i=0;i<n;i++){
   const t=(i+.5-n/2)*(wide-20)/n;
   put('cabin',...at(r>0&&rows.length<2?-10:r*(deep/2-128),t),z,r>0?face:face+Math.PI,k,undefined,p);
   tree('fir',...at(r*(deep/2-34),t+(wide-20)/n*.5-14),z,.62+.4*roll(p.x,i,r),p,roll(p.y,i,r));
  }
  for(let i=0;i<4;i++)tree('fir',...at((roll(p.x,i,7)-.5)*60,(i-1.5)*wide*.26),z,.8+.4*roll(i,p.y),p,roll(i,p.x));
  put('picnic',...at(deep/2-40,wide*.02),z,face+Math.PI/2,1,undefined,p);
  put('rocks',...at(deep/2-24,-wide*.46),z-6,2,.26,ROCK[where],p);put('rocks',...at(-deep/2+26,wide*.45),z-6,1,.3,ROCK[where],p);
 }
 function caravans(p){
  const cols=Math.floor((p.w-30)/132),rows=Math.max(1,Math.floor((p.h-20)/118));
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
   const x=p.x+15+(i+.5)*(p.w-30)/cols,y=p.y+10+(j+.5)*(p.h-20)/rows,n=roll(x,y),a=(i+j)%2?.16:-.12;
   if(n>.9){put('cactus',x,y,1,n*TAU,1.1,undefined,p);continue;}
   put('caravan',x-10,y-20,2,a+(n>.5?Math.PI:0),1.05,undefined,p);
   if(n>.35)put('sedan',x+4,y+30,2,a+.1,.96,pickOf(CARS,roll(y,x)),p);
   else{put('lounger',x+14,y+22,2,n*20,1,pickOf(AWNINGS,n*2.6%1),p);put('grill',x-22,y+24,2,0,1,undefined,p);}
  }
 }
 function diner(p){
  const [u,v]=towardRoad(s,p,p.w>p.h?[[0,1],[0,-1]]:[[1,0],[-1,0]]),wide=u?p.h:p.w,deep=u?p.w:p.h;
  const at=(a,b)=>[p.x+p.w/2+u*a-v*b,p.y+p.h/2+v*a+u*b],face=Math.atan2(v,u),roomy=deep>240;
  const k=Math.min(1.35,(wide-16)/300,(deep-(roomy?120:8))/135);
  put('diner',...at(roomy?-deep/2+78*k:0,0),2,face,k,undefined,p);
  if(roomy)for(let i=0,n=Math.floor((wide-50)/52);i<n;i++){
   const q=roll(p.x,i);
   if(q>.24)put(q>.9?'van':'sedan',...at(deep/2-62,(i+.5-n/2)*52),2,face+(q>.5?Math.PI:0),1,pickOf(CARS,roll(i,p.y)),p);
  }
  if(wide>300*k+40)for(const d of [-1,1])put('cactus',...at(-deep/2+50,d*(wide/2-34)),2,d,.8,undefined,p);
 }
 // Used cars in rows, or wrecks stacked round the edge of the lot.
 function lot(p){
  const across=p.w>p.h,wide=across?p.w:p.h,deep=across?p.h:p.w,rows=Math.max(1,Math.floor((deep-14)/92)),n=Math.floor((wide-20)/42);
  for(let j=0;j<rows;j++)for(let i=0;i<n;i++){
   const q=roll(p.x,p.y,i,j);
   if(q<.13||j&&j<rows-1&&i&&i<n-1&&q<.45)continue;
   const a=(i+.5-n/2)*(wide-20)/n,b=(j+.5-rows/2)*(deep-14)/rows;
   put(q>.9?'van':'sedan',p.x+p.w/2+(across?a:b),p.y+p.h/2+(across?b:a),1.5,(across?Math.PI/2:0)+(j%2?Math.PI:0)+(q-.5)*.08,1,pickOf(CARS,q*13%1),p);
  }
 }
 function wrecks(p){
  const {x,y,w,h}=p;
  for(const [X,Y,u,v,len] of [[x+34,y+34,1,0,w-68],[x+34,y+h-34,1,0,w-68],[x+34,y+100,0,1,h-200],[x+w-34,y+100,0,1,h-200]]){
   const n=Math.max(1,Math.round(len/84));
   for(let i=0;i<n;i++){
    const q=roll(X,Y,u,i),t=(i+.5)*len/n;
    if(q<.12)put('drums',X+u*t,Y+v*t,1,q*40,1.2,undefined,p);
    else put('scrap',X+u*t,Y+v*t,0,(u?Math.PI/2:0)+(q>.55?Math.PI:0)+(q-.5)*.5,.78+.42*roll(Y,X,i),undefined,p);
   }
  }
  const nx=Math.floor((w-190)/130),ny=Math.floor((h-190)/150);
  for(let i=0;i<nx;i++)for(let j=0;j<ny;j++)if(roll(x,i,j)>.5)put('scrap',x+95+(i+.5)*(w-190)/nx,y+95+(j+.5)*(h-190)/ny,0,i*2+j,1.25+.4*roll(y,i,j),undefined,p);
 }
 const make={forest:p=>woods(p,where==='suburbs'),pine:p=>woods(p,false),stone:crag,cliff:crag,homes,lawn,cabins,caravans,diner,yard:lot,scrap:wrecks};
 // Boulders and a few firs hide the straight edge of a lake.
 function shore({x,y,w,h},p){
  for(const [X,Y,u,v,len] of [[x,y,1,0,w],[x,y+h,1,0,w],[x,y,0,1,h],[x+w,y,0,1,h]]){
   const n=Math.round(len/58);
   for(let i=0;i<n;i++){
    const a=roll(X,Y,u,i,3),b=roll(Y,X,v,i,5),k=.32+.30*a*a,t=(i+.2+.6*b)*len/n,inset=62*k-9;
    // Leave a gap for the sign and the jetty.
    if(u&&Math.abs(t-len/2)<92||v&&X>x&&Math.abs(t-len*.58-15)<46)continue;
    // Sunk to the shoulders: the model is a tall stack.
    put('rocks',clamp(X+u*t,x+inset,x+w-inset),clamp(Y+v*t,y+inset,y+h-inset),(20+16*a)-172*k,b*TAU,k,ROCK.fossil.map(c=>c*(.8+.3*a)),p);
   }
  }
 }
 for(const p of s.props){
  const kind=kindOf(s,p);
  if(kind){make[kind](p);continue;}
  if(p.style==='lake')shore(p,p);
  const z=(p.baseZ||0),top=z+(p.height||0);
  // Process tanks on the flat roofs of the works, gauges to the street.
  if(where==='ironworks'&&(p.style==='foundry'||p.style==='smelter')&&p.w>400&&p.h>400){
   const across=p.w>=p.h;
   for(const [i,a] of [[0,.095],[1,.905]])put('tank',p.x+p.w*(across?a:.5),p.y+p.h*(across?.5:a),(p.style==='foundry'?138:156)+5,across?0:Math.PI/2,1,undefined,p);
  }
  if(p.style==='plinth'&&p.w>300&&p.height){
   for(const d of [-1,1])for(const e of [-1,1]){
    const x=p.x+p.w/2+d*(p.w/2-40),y=p.y+p.h/2+e*(p.h/2-40);
    if(s.structures.some(q=>Math.hypot(q.x-x,q.y-y)<q.size*.34))continue;
    if(where==='ironworks')put('tank',x+d*-20,y+e*-26,top+2,d>0?0:Math.PI,.72,undefined,p);
    else if(where==='fossil'||where==='suburbs')tree('fir',x,y,top+2,.7,p,roll(x,y));
    else put('planter',x,y,top+2,0,1,undefined,p);
   }
  }
 }
 // Beyond the fence the woods and the desert carry on.
 const b=s.bounds,far={fossil:[128,3],suburbs:[150,2],drivein:[330,1]}[where];
 if(far){
  const [gap,deep]=far;
  for(const [x,y,u,v,len] of [[b.left,b.top,1,0,b.width],[b.left,b.bottom,1,0,b.width],[b.left,b.top,0,1,b.height],[b.right,b.top,0,1,b.height]]){
   const ox=v?(x===b.left?-1:1):0,oy=u?(y===b.top?-1:1):0;
   for(let i=0,n=Math.floor(len/gap);i<n;i++)for(let j=0;j<deep;j++){
    const q=roll(x,y,i,j,u),r=roll(y,x,j,i,v),t=(i+q)*gap,d=(where==='drivein'?150:62)+j*84+30*r;
    const X=x+u*t+ox*d,Y=y+v*t+oy*d;
    if(where==='drivein'){if(q>.45)put('rocks',X,Y,-12,q*TAU,.7+1.1*r,ROCK.drivein);else put('cactus',X-ox*70,Y-oy*70,0,r*TAU,1.2+.7*r);}
    else if(where==='suburbs'&&r>.6)tree('maple',X,Y,0,1.3+.6*q,undefined,r);
    else tree('fir',X,Y,0,.95+.85*r,undefined,q);
   }
  }
 }
 // Floodlight masts and poster boards look in over the wall.
 const over={mall:[1150,46,1],ironworks:[900,52,.55],pier:[950,46,.8],drivein:[1300,60,1],airport:[1050,60,.6]}[where];
 if(over){
  const [gap,back,posters]=over;
  for(const [x,y,u,v,len] of [[b.left,b.top,1,0,b.width],[b.right,b.top,0,1,b.height],[b.right,b.bottom,-1,0,b.width],[b.left,b.bottom,0,-1,b.height]]){
   if(where==='pier'&&y===b.bottom&&u)continue;
   for(let i=0,n=Math.floor(len/gap);i<n;i++){
    const q=roll(x,y,i,u),t=(i+.3+.4*q)*len/n,X=x+u*t+v*back,Y=y+v*t-u*back,face=Math.atan2(u,-v);
    if(where==='pier'&&Y>1400)continue;
    if(i%2&&q<posters)put('hoarding',X,Y,0,face,1.15,pickOf(AWNINGS,q*3%1).map(c=>.45+.6*c));
    else put('mast',X,Y,0,face,where==='ironworks'?1.25:1);
   }
  }
 }
 // Boats and buoys ride on the lake and in the harbour, inside the water's edge.
 for(const p of s.props)if(p.style==='water'||p.style==='lake'&&p.name){
  const n=Math.min(9,Math.round(p.w*p.h/260000)+1);
  for(let i=0;i<n;i++){
   const q=roll(p.x,i,1),r=roll(p.y,i,2),x=p.x+p.w*(.14+.72*q),y=p.y+p.h*(.16+.68*r);
   if(groundAt(s,x,y)>1||out.some(o=>o.own===p&&(o.m==='rowboat'||o.m==='buoy')&&Math.hypot(o.x-x,o.y-y)<130))continue;
   if(q*7%1>.45)put('rowboat',x,y,-6,r*TAU,1,pickOf(HOMES,q),p);else put('buoy',x,y,-2,q*TAU,1.2,undefined,p);
  }
 }
 return out;
}

// ------------------------------------------------------------ street furniture
// r: how close a car must come, tall: height, heavy: how hard it is to move.
const BITS={bench:[15,14,1.6],bin:[6,16,.8],hydrant:[5,14,1.3],mailbox:[7,18,1.2],bollard:[4,12,1],cafe:[17,36,.7],newsbox:[7,18,.9],meter:[4,22,.8],
 blooms:[10,17,1.5],booth:[10,38,1.7],cart:[20,46,1.7],dumpster:[12,26,2],cone:[5,11,.4],pallets:[15,16,1.5],drums:[15,19,1.3],sacks:[15,15,1.6],
 shelter:[24,39,2.4],signal:[6,109,1.8],picnic:[16,13,1.4],lounger:[9,14,.5],pots:[13,18,.8],speaker:[6,25,.9],chair:[6,16,.4],grill:[6,16,.6],cactus:[22,60,1.4],caravan:[34,50,2.6],
 tires:[19,17,1.3],crates:[18,26,1.4],spool:[15,15,1.4],pipes:[27,25,2.1],campfire:[13,15,1],tent:[24,22,.9],lantern:[7,26,1],trailsign:[11,34,1.1],flamingo:[10,18,.4],
 swing:[28,37,1.5],hoop:[17,54,1.4],trampoline:[19,11,1.1],pool:[20,8,.8],arcade:[10,31,1.3],vending:[11,31,1.7],sandwich:[8,21,.5],palmpot:[15,38,1.3],buoy:[12,30,1.2],
 lifering:[8,27,.8],nest:[14,14,1],tumbleweed:[8,14,.3],wheel:[12,24,.9],worklight:[12,39,.9],ingots:[19,15,2.2],trolley:[10,18,.6],
 shrub:[21,25,1.2],log:[30,18,1.9],rowboat:[34,18,1.9],forklift:[25,36,2.4],trike:[42,42,2.6],
 'air-cart':[20,26,1.6],'air-cases':[14,16,.7],'air-uld':[17,27,1.9],'air-tug':[19,35,2.3],'air-stairs':[28,55,2.2],'air-board':[14,16,1.1],'air-sock':[6,65,1]};
const SETS={
 shop:['bench','bin','newsbox','blooms','booth','mailbox','bench','blooms'],food:['cafe','cafe','bin','blooms','cart','bench'],
 arcade:['bench','newsbox','blooms','bin','booth','cart'],cinema:['blooms','bench','newsbox','bin'],record:['newsbox','bench','bin','blooms'],
 station:['bench','bin','newsbox','booth'],garage:['cone','drums','pallets','bin','cone'],depot:['pallets','sacks','drums','cone','pallets'],
 containers:['pallets','drums','sacks','cone'],lodge:['picnic','bin','bench','blooms'],camp:['picnic','grill','chair','bin','bench'],midway:['cafe','cart','bin','bench','blooms','cone'],
 quarry:['pallets','drums','cone','sacks'],motel:['lounger','lounger','bin','newsbox','blooms','booth'],diner:['cafe','bin','newsbox','mailbox','cafe'],
 gas:['drums','bin','newsbox','cone'],radio:['bin','bench','cone'],foundry:['drums','pallets','sacks','cone','drums'],
 scrap:['drums','pallets','cone'],suburb:['bin','mailbox','hydrant','bench','blooms'],lawn:['bin','bench','hydrant'],ferry:['pots','pallets','bench','bin','pots','sacks'],
 plinth:['bench','blooms','bin','bench'],forest:['bench','bin','picnic'],yard:['cone','drums','bin']
};
SETS.record.push('mailbox');
// Outside the terminals people wait with their bags. Behind them it is all work.
const TERMINAL={station:['air-cases','bench','trolley','bin','booth','air-cases','bench','newsbox'],shop:['trolley','bench','air-cases','bin','newsbox','blooms'],food:['cafe','cafe','bin','air-cases','bench','cart'],
 arcade:['bench','vending','air-cases','bin','vending','trolley'],record:['cafe','bench','sandwich','bin','air-cases'],cinema:['bench','vending','air-cases','bin'],
 depot:['air-uld','pallets','air-cart','cone','air-uld','sacks'],garage:['cone','drums','tires','bin','air-cart'],service:['cone','air-cart','drums','bin','air-uld'],
 motel:['lounger','bin','air-cases','newsbox','blooms','trolley'],diner:['cafe','bin','newsbox','air-cases'],radio:['bin','bench','cone'],gas:['drums','bin','vending','cone']};
for(const [a,b] of [['bowling','cinema'],['rink','cinema'],['service','garage'],['smelter','foundry'],['pine','forest'],['stone','forest'],['porch','suburb']])SETS[a]=SETS[b];
// A picture map of the authored layout, shared by every match on that map.
let sheet=null;
function layout(s){
 if(sheet?.key===s.mapName)return sheet.list;
 const list=stood(s,arrange);sheet={key:s.mapName,list};return list;
}
function arrange(s){
 const where=venue(s),list=[];
 const solid=s.props.filter(p=>p.style!=='foot');
 // Allow a car to run wide without collecting an entire row of furniture.
 // The pier has purpose-built narrow walkways beside its rail.
 const free=(x,y,r,gap,deck)=>!list.some(o=>Math.hypot(o.x-x,o.y-y)<o.r+r+7)&&open(s,x,y,r,deck?gap:Math.max(gap||0,r+24),deck);
 function put(m,x,y,a,k=1,dye,gap,deck){
  const [r,tall,heavy]=BITS[m];
  if(!free(x,y,r*k,gap,deck))return false;
  list.push({m,x,y,z:groundAt(s,x,y),a,k,dye,r:r*k,tall:tall*k,heavy});return true;
 }
 put.count=()=>list.length;
 const dye=(m,n)=>m==='mailbox'?rgb(where==='suburbs'?'#4c78c8':'#b8433c'):['cafe','lounger','grill','pots'].includes(m)?pickOf(AWNINGS,n):m==='newsbox'?pickOf(AWNINGS,n*3%1):m==='speaker'?pickOf(AWNINGS,n):m==='blooms'?pickOf(PETALS,n*7%1):undefined;
 // Lightweight bollard markers on the corners of the bigger crossings.
 if(where==='mall'||where==='suburbs'||where==='pier'){
  const all=runs(s);
  for(let i=0;i<all.length;i++)for(let j=0;j<all.length;j++){
   const p=all[i],q=all[j];
   if(Math.abs(p.v)>.01||Math.abs(q.u)>.01||p.r<92||q.r<92)continue;
   const x=q.x,y=p.y,along=(x-p.x)*p.u,down=(y-q.y)*q.v;
   if(along<-1||along>p.len+1||down<-1||down>q.len+1)continue;
   const d=roll(x,y)>.5?1:-1;
   put('bollard',x+d*(q.r+36),y+d*(p.r+36),d>0?Math.PI:0);
  }
 }
 // Along the walls of every building, on the pavement.
 for(const p of solid){
  const set=where==='airport'&&TERMINAL[p.style]||SETS[p.style];
  if(!set||p.w+p.h<150||p.style==='water')continue;
  const sparse=['forest','stone','lawn','scrap','containers','yard'].includes(p.style)||swapped[p.style]==='fir'?445:where==='mall'||where==='pier'?195:245;
  let turn=Math.floor(roll(p.x,p.y)*set.length);
  for(const [x,y,u,v,len] of [[p.x,p.y+p.h/2,-1,0,p.h],[p.x+p.w,p.y+p.h/2,1,0,p.h],[p.x+p.w/2,p.y,0,-1,p.w],[p.x+p.w/2,p.y+p.h,0,1,p.w]]){
   const n=Math.floor(len/sparse);
   for(let i=0;i<n;i++){
    const q=roll(x,y,i,u),m=set[turn++%set.length],r=BITS[m][0],t=(i+.5-n/2)*len/n+(q-.5)*sparse*.4;
    const d=r+10+(m==='cafe'||m==='cart'?10:4)+4*q;
    put(m,x+u*d-v*t,y+v*d+u*t,Math.atan2(v,u)+(m==='pallets'||m==='drums'||m==='sacks'||m==='cone'?q*3:0),m==='cactus'?.8:1,dye(m,q));
   }
  }
 }
 // Between the kerb and the buildings, facing the road.
 const kerb={mall:[['blooms','bench','meter','bin','hydrant','meter','newsbox','bollard','meter'],150],suburbs:[['hydrant','mailbox','bin','bench','cone'],300],pier:[['bench','blooms','bin','bollard','lounger','bench','bollard'],190],
  drivein:[['cactus','speaker','cone','cactus','mailbox','cactus'],290],ironworks:[['cone','drums','cone','pallets','hydrant'],260],fossil:[['bench','cone','bin','picnic'],520],airport:[['trolley','meter','bin','bollard','blooms','bench','meter','air-cases'],240]}[where];
 for(const t of runs(s)){
  // Stagger opposite sides, including short faces between intersections.
  // Beside the taxiways and the runway only signs and work gear.
  const planes=root.LCRAirfield?.roadKind(s,t.r*2);
  const [set,spacing]=planes?[['air-board','cone','air-board','worklight','air-board','cone'],planes==='runway'?330:260]:kerb,n=Math.round(t.len/(spacing*1.8));
  for(let i=0;i<n;i++)for(const d of [-1,1]){
   const q=roll(t.x,t.y,i,d),m=set[Math.floor(q*set.length*7.3)%set.length],r=BITS[m][0],k=(i+.5+d*.21+(q-.5)*.24)*t.len/n,e=d*(t.r+r+32);
   put(m,t.x+t.u*k-t.v*e,t.y+t.v*k+t.u*e,Math.atan2(-t.u*d,t.v*d)+(m==='cactus'?q*TAU:0),m==='cactus'?.6+.5*q:1,dye(m,q));
  }
 }
 if(where==='airport')ramp(s,put);
 // Rows of speaker posts in front of the drive-in screen.
 if(where==='drivein')for(const [x,y,a] of [[2010,430,0],[4260,610,0],[-3280,620,0],[-2700,300,0]])for(const d of [-1,1])for(let i=0;i<4;i++)put('speaker',x+i*96,y+d*84,a,1,pickOf(AWNINGS,i/4));
 dress(s,free,put);
 return list;
}
// The turnaround beside each parked plane: steps at the door, bags at the hold.
function ramp(s,put){
 let n=0;
 for(const q of s.structures)if(q.mesh==='airliner'){
  const c=Math.cos(q.angle),e=Math.sin(q.angle),turn=n++%2?1:-1;
  for(const [m,u,v,a,k=1,d] of [
   ['air-stairs',196,86,-Math.PI/2],['air-cart',-150,-92,.2,1,'#c9552e'],['air-cart',-196,-104,.1,1,'#2f7f86'],['air-tug',-104,-96,.24],
   ['air-uld',150,-126,.3,1,'#c9cdd6'],['air-uld',190,-132,1.5,1,'#d9b24e'],['air-cases',-124,-140,1],['cone',322,60,0],['cone',322,-60,0],['cone',-90,268,0],['cone',60,268,0],['cone',-90,-268,0],['cone',60,-268,0],
   ['worklight',250,-120,2.4],['crates',236,130,.4],['drums',-250,130,1]
  ])put(m,q.x+c*u-e*v*turn,q.y+e*u+c*v*turn,q.angle+a*turn,k,d&&rgb(d),2);
 }
}
// ---------------------------------------------------- what fills the open ground
// Small groups that make sense together. Each piece is [model, towards the road,
// across, turn, size]; one that does not fit is simply left out.
const SCENES={
 camp:[['campfire',0,0,0],['tent',-46,-40,.6],['tent',-46,40,-.6],['log',58,0,0,.8],['lantern',4,-58,0],['chair',14,40,2.4],['crates',-6,-92,.3],['trailsign',74,58,0]],
 yard:[['swing',-40,-34,0],['trampoline',-26,44,0],['pool',34,20,0],['flamingo',44,-36,.5],['flamingo',66,-14,-.4],['chair',62,50,2.6],['chair',36,64,2.9],['shrub',-66,84,0,.9]],
 court:[['hoop',-58,0,0],['bench',-10,-72,Math.PI/2],['bench',-10,72,-Math.PI/2],['bin',-52,-62,0],['cone',44,-40,0],['cone',44,40,0],['blooms',-56,58,0]],
 grove:[['picnic',0,0,.3],['shrub',-54,-30,0,1.1],['shrub',-40,46,1,.9],['log',52,-24,1.2],['shrub',18,74,2,1.2],['lantern',34,44,0],['bin',12,-46,0]],
 dino:[['trike',0,0,.5],['nest',58,-46,0],['nest',62,20,1,.8],['trailsign',74,-14,0],['shrub',-62,-34,0,1.2],['shrub',-56,46,2],['lantern',34,66,0],['shrub',10,-82,1,.9]],
 dig:[['tent',-50,-20,.2],['crates',-44,38,.4],['worklight',-6,56,-1.2],['worklight',-2,-58,1.2],['cone',30,-36,0],['cone',44,4,0],['cone',26,40,0],['pallets',-6,0,.5],['trailsign',72,40,0]],
 pipeyard:[['pipes',-34,-46,Math.PI/2],['pipes',-34,18,Math.PI/2],['spool',28,-52,0],['spool',30,-14,1],['worklight',-42,74,-.6],['cone',58,18,0],['cone',58,-34,0],['drums',22,44,0]],
 stock:[['ingots',-44,-62,0],['ingots',-44,-16,0],['ingots',-44,30,0],['forklift',26,-14,Math.PI],['worklight',-30,72,-.8],['pallets',22,44,.2],['cone',58,34,0]],
 store:[['crates',-40,-50,.1],['crates',-42,-2,-.2],['forklift',22,-10,Math.PI],['drums',-38,46,0],['pallets',10,54,.3],['spool',30,-62,0],['cone',58,28,0]],
 tyres:[['tires',-30,-46,0],['tires',-36,4,2],['tires',-22,52,4],['drums',22,-30,1],['tires',30,22,3,.9],['cone',56,-10,0],['wheel',18,66,1.2]],
 wagon:[['campfire',0,0,0],['wheel',-40,-34,.5],['log',-36,30,1.1,.85],['crates',18,-56,.2],['tumbleweed',54,-22,0],['tumbleweed',66,34,1,1.3],['lantern',12,52,0],['cactus',-78,-10,0,.7]],
 stop:[['vending',-40,-28,0],['vending',-40,2,0],['palmpot',-34,48,0],['palmpot',-34,-72,1],['sandwich',30,-30,0],['lounger',14,26,.3],['lounger',14,62,-.2],['bin',-8,-46,0]],
 boats:[['rowboat',-30,-40,.2],['rowboat',-24,44,-.3],['buoy',40,-46,0],['buoy',50,-6,1,.8],['lifering',28,30,0],['crates',-74,4,.3],['pots',54,56,0]],
 baggage:[['air-tug',52,-6,0],['air-cart',10,-6,0],['air-cart',-34,-4,.06],['air-cart',-78,2,.12],['air-cases',-20,40,.8],['air-cases',22,44,2.1],['cone',70,34,0],['cone',-90,40,0]],
 cargo:[['air-uld',-46,-46,0],['air-uld',-46,-8,0],['air-uld',-46,30,.1],['air-uld',-6,-52,1.6],['forklift',30,-8,Math.PI],['pallets',18,48,.3],['worklight',-24,70,-.7],['cone',62,34,0]],
 steps:[['air-stairs',-10,-40,.3],['air-stairs',-16,20,.1],['air-tug',46,-10,Math.PI],['cone',58,34,0],['drums',18,60,1],['tires',-56,64,2]],
 sock:[['air-sock',0,0,.5],['cone',38,-34,0],['cone',38,34,0],['cone',-34,38,0],['cone',-34,-38,0],['worklight',-52,0,0]],
 games:[['arcade',-34,-44,0],['arcade',-34,-14,0],['arcade',-34,16,0],['vending',-34,46,0],['palmpot',-26,-84,0],['palmpot',-26,86,1],['sandwich',32,-20,.2],['trolley',34,34,1]]
};
const DRESS={
 airport:{scenes:['baggage','cargo','sock','steps','baggage','cargo'],apart:620,verge:[['shrub','air-uld','cone','pallets','air-cart','shrub','tires'],200],fill:['air-cart','cone','air-uld','air-cases','drums'],step:260,most:1400},
 mall:{scenes:['games','stop'],apart:1500,verge:[['palmpot','trolley','sandwich','vending','arcade','crates','shrub'],210],fill:['trolley','sandwich','palmpot'],step:300,most:1480},
 fossil:{scenes:['camp','grove','dig','grove','dino','camp','grove'],apart:720,verge:[['shrub','shrub','log','shrub','lantern','shrub','shrub'],175],fill:['shrub','shrub','shrub','log','shrub','shrub','shrub','nest'],step:200,most:1400},
 drivein:{scenes:['wagon','tyres','stop','wagon','store'],apart:760,verge:[['tumbleweed','tires','cactus','wheel','tumbleweed','crates','cactus'],190],fill:['tumbleweed','cactus','tumbleweed','tires','cactus','wheel'],step:230,most:1400},
 ironworks:{scenes:['stock','pipeyard','tyres','store'],apart:760,verge:[['pipes','spool','ingots','drums','crates','worklight','tires'],180],fill:['spool','tires','drums','crates','pallets','cone'],step:240,most:1450},
 suburbs:{scenes:['yard','grove','court','camp','grove'],apart:560,verge:[['shrub','shrub','flamingo','shrub','blooms','shrub','log'],165],fill:['shrub','shrub','shrub','log','shrub','shrub'],step:190,most:1400},
 pier:{scenes:['boats','games','store','stop'],apart:560,verge:[['crates','buoy','palmpot','lifering','shrub','pots','rowboat'],180],fill:['crates','palmpot','buoy','pots','shrub'],step:220,most:1400}
};
const LEAFY={fossil:[.86,1.02,.92],suburbs:[1,1,1],pier:[.9,1,.95],mall:[.82,.96,.95],drivein:[1.25,.98,.62],ironworks:[1.1,.82,.56],airport:[.96,.98,.80]};
const TENTS=['#e08a5c','#5f9a86','#d8b35a','#6f86b8','#b8626a'].map(rgb),CABS=['#8a5ac8','#3f8fae','#c8445c','#4a9a6a'].map(rgb);
const HOLDS=['#c9cdd6','#d9b24e','#b8c4cc','#c2604a','#6f8fb0'].map(rgb);
const PETALS=['#ff8fc0','#ffd45e','#f4ecff','#ff7a5c','#c79bff'].map(rgb);
function tintOf(where,m,n){
 if(m==='shrub')return LEAFY[where].map((c,i)=>c*(.82+.34*n)*(i?1:.9+.4*(n*7%1)));
 if(m==='tent')return pickOf(TENTS,n);
 if(m==='arcade')return pickOf(CABS,n);
 if(m==='sandwich'||m==='lounger'||m==='pots'||m==='pool')return pickOf(AWNINGS,n);
 if(m==='rowboat')return pickOf(HOMES,n);
 if(m==='blooms')return pickOf(PETALS,n*7%1);
 if(m==='air-cart')return pickOf(AWNINGS,n*3%1);
 if(m==='air-uld')return pickOf(HOLDS,n*5%1);
 if(m==='air-stairs')return pickOf(LIVERIES,n);
}
// Which way the nearest road lies from open ground.
function facing(s,x,y){
 let best=Infinity,out=0;
 for(let i=0;i<8;i++){const a=i*TAU/8,d=roadGap(s,x+90*Math.cos(a),y+90*Math.sin(a));if(d<best-.5){best=d;out=a;}}
 return out;
}
let camps=null;
// Where each group stands: the street painter wears a patch of ground under it.
function spots(s){layout(s);return camps?.key===s.mapName?camps.list:[];}
function dress(s,free,put){
 const where=venue(s),b=s.bounds,plan=DRESS[where],found=[];
 let count=0;
 const room=plan.most-put.count();
 const add=(m,x,y,a,k,n,gap,deck)=>{if(count<room&&put(m,x,y,a,k,tintOf(where,m,n),gap,deck)){count++;return true;}return false;};
 // Groups first, in the widest gaps.
 const tries=[];
 for(let x=b.left+130;x<b.right-120;x+=110)for(let y=b.top+130;y<b.bottom-120;y+=110)tries.push([x+60*(roll(x,y)-.5),y+60*(roll(y,x)-.5),roll(x,y,9)]);
 tries.sort((p,q)=>p[2]-q[2]);
 let turn=0;
 for(const r of [104,82])for(const [x,y] of tries){
  if(found.some(q=>Math.hypot(q.x-x,q.y-y)<plan.apart*1.2)||!free(x,y,r,r*.8))continue;
  const a=facing(s,x,y),ca=Math.cos(a),sa=Math.sin(a),kind=plan.scenes[turn++%plan.scenes.length],w=roll(y,x,6)>.5?1:-1;
  let n=0;
  // Half of them are set out the other way round.
  for(const [m,u,V,d,k=1] of SCENES[kind]){const v=V*w;if(add(m,x+u*ca-v*sa,y+u*sa+v*ca,a+d*w,k,roll(x,y,u,V)))n++;}
  if(n>2)found.push({x,y,a,kind,r:r+4});
 }
 camps={key:s.mapName,list:found};
 // On the timber decks, along the rail and out of the traffic.
 const rail=['bench','lifering','blooms','lantern','bench','crates','palmpot','sandwich','bench','bin','lifering','pots'];
 for(const h of s.hills||[])if(h.style==='pier'&&h.z){
  const wide=h.w>h.h,len=wide?h.w:h.h,n=Math.floor((len-60)/205);
  for(const d of [-1,1])for(let i=0;i<n;i++){
   const q=roll(h.x,h.y,i,d),m=rail[(i+(d>0?5:0))%rail.length],t=(i+.5)*len/n+(q-.5)*40,e=(wide?h.h:h.w)/2-BITS[m][0]-9;
   // Benches look out over the water.
   const a=(wide?Math.PI/2:0)+(d>0?0:Math.PI)+(m==='bench'?0:Math.PI);
   add(m,wide?h.x+t:h.x+h.w/2+d*e,wide?h.y+h.h/2+d*e:h.y+t,a,1,q,2,true);
  }
 }
 // Then along the outer wall, close to it, so the way past stays open.
 const [set,spacing]=plan.verge,gap=spacing*1.3;
 for(const [x,y,u,v,len] of [[b.left,b.top,1,0,b.width],[b.right,b.bottom,-1,0,b.width],[b.right,b.top,0,1,b.height],[b.left,b.bottom,0,-1,b.height]]){
  const n=Math.floor(len/gap);
  for(let i=0;i<n;i++){
   const q=roll(x,y,i,u),p=roll(y,x,i,v),m=pickOf(set,q),k=m==='shrub'?.8+.6*p:m==='cactus'?.55+.4*p:1,t=(i+.5+.7*(p-.5))*gap,d=34+BITS[m][0]*k+8*p;
   add(m,x+u*t-v*d,y+v*t+u*d,Math.atan2(u,-v)+(p-.5)*.7,k,p,6);
  }
 }
 // And single pieces wherever a wide stretch is still empty.
 const step=plan.step;
 for(let x=b.left+step/2;x<b.right;x+=step)for(let y=b.top+step/2;y<b.bottom;y+=step){
  const q=roll(x,y,3),p=roll(y,x,4),m=pickOf(plan.fill,q);
  if(roll(x,y,5)>.45)continue;
  add(m,x+(p-.5)*step*.8,y+(q*11%1-.5)*step*.8,p*TAU,m==='shrub'?.7+.7*p:m==='cactus'?.5+.45*p:1,q*5%1,65);
 }
}
// Grass, stones, leaves and litter: low, drawn close by, and driven straight over.
const COVER={
 airport:{step:118,bare:.34,soil:['turf','weeds','turf','pebbles','turf','litter','weeds'],paved:['litter'],keep:.22},
 mall:{step:150,bare:.66,soil:['leaves','litter','leaves','weeds'],paved:['leaves','litter'],keep:.5},
 fossil:{step:104,bare:.24,soil:['turf','fern','turf','pebbles','meadow','fern','leaves'],paved:['leaves','pebbles'],keep:.4},
 drivein:{step:112,bare:.30,soil:['scrub','pebbles','scrub','weeds','scrub','pebbles'],paved:['litter','pebbles'],keep:.25},
 ironworks:{step:118,bare:.34,soil:['rubble','weeds','pebbles','rubble','weeds','litter'],paved:['litter','rubble'],keep:.25},
 suburbs:{step:100,bare:.22,soil:['turf','turf','meadow','leaves','turf','fern','meadow'],paved:['leaves'],keep:.35},
 pier:{step:120,bare:.36,soil:['weeds','shells','litter','pebbles','shells','turf'],paved:['litter','shells','leaves'],keep:.3}
};
const SOIL={airport:[.98,1,.80],mall:[.8,.8,.95],fossil:[.80,.92,.90],drivein:[1.22,.86,.62],ironworks:[.86,.72,.64],suburbs:[.9,1.02,.86],pier:[.86,.94,.96]};
// What is green keeps the colour of the ground it grows out of. Untinted it
// shone like a toy on dark soil. Each clump leans a little to blue or to straw.
const SPROUT={turf:[.84,.80,.84],fern:[.84,.82,.86],meadow:[.92,.90,.96],weeds:[.84,.80,.80],scrub:[.92,.90,.88],reeds:[.84,.84,.84]};
let grown=null;
function cover(s){
 if(grown?.key===s.mapName)return grown.list;
 const list=stood(s,sow);grown={key:s.mapName,list};return list;
}
function sow(s){
 const where=venue(s),b=s.bounds,{step,bare,soil,paved,keep}=COVER[where],list=[],walk=PAVED[where];
 const yards=s.props.map(p=>[p,apron(s,p)]).filter(q=>q[1]),lots=[...root.LCRStreets?.bays?.(s)||[],...s.aprons||[]];
 const lakes=s.props.filter(p=>p.style==='lake');
 const inside=(x,y,p,d)=>x>p.x-d&&x<p.x+p.w+d&&y>p.y-d&&y<p.y+p.h+d;
 for(let i=0;i*step<b.width;i++)for(let j=0;j*step<b.height;j++){
  const p=roll(i,j,1),q=roll(j,i,2),n=roll(i,j,3),x=b.left+(i+.1+.8*p)*step,y=b.top+(j+.1+.8*q)*step;
  // It grows in drifts: thick in places, thin in others.
  const drift=.5+.25*Math.sin(x*.0061+2*Math.sin(y*.0034))+.25*Math.sin(y*.0078+1.7*Math.sin(x*.0029));
  const hard=roadGap(s,x,y)<walk+14||yards.some(([o,d])=>inside(x,y,o,d+12))||lots.some(o=>inside(x,y,o,10));
  if(hard?n>keep*.5:n<bare*(1.7-1.4*drift))continue;
  // Leave a gap between neighboring clumps instead of piling them up.
  // Columns are visited in order, so only the last two can be near.
  let crowded=false;
  for(let t=list.length-1;t>=0&&list[t].x>x-step*1.8;t--){
   if((x-list[t].x)**2+(y-list[t].y)**2<(step*.82)**2){crowded=true;break;}
  }
  if(crowded)continue;
  // One kind mostly keeps to its own part of the map.
  const set=hard?paved:soil,wet=!hard&&lakes.some(o=>inside(x,y,o,120));
  const m=wet?'reeds':set[Math.floor((roll(Math.floor(x/420),Math.floor(y/420),7)*.62+q*.38)*set.length)%set.length];
  const k=(.75+.5*roll(i,j,6))*(wet?.52:1);
  if(!open(s,x,y,17*k,20*k))continue;
  const c=.84+.3*roll(j,i,8),leaf=SPROUT[m],lean=leaf?roll(j,i,9)-.5:0,shift=[1+.34*lean,1+.06*lean,1-.42*lean];
  list.push({m,x,y,z:groundAt(s,x,y)+.2,a:n*40%TAU,k,dye:SOIL[where].map((v,q)=>v*c*(leaf?leaf[q]*shift[q]:1)),reach:1050});
 }
 return list;
}
// A replay has its own props array. Keep its drawing state separate from the
// live yard, including while the player is scrubbing backwards.
const yards=new WeakMap();
function pieces(s){
 let list=yards.get(s.props);
 if(!list){list=layout(s).map(o=>({...o,q:null,live:false,home:true}));yards.set(s.props,list);}
 return list;
}
const mul=(a,b)=>[a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]];
const norm=q=>{const l=Math.hypot(...q)||1;return q.map(v=>v/l);};
// The third row of the rotation: how far each local axis points up.
const lifts=([x,y,z,w])=>[2*(x*z-w*y),2*(y*z+w*x),1-2*(x*x+y*y)];
const upAxis=([x,y,z,w])=>[2*(x*z+w*y),2*(y*z-w*x),1-2*(x*x+y*y)];
function kick(o,vx,vy,vz,seed){
 if(!o.live){
  o.q??=[0,0,Math.sin(o.a/2),Math.cos(o.a/2)];
  const up=upAxis(o.q),h=o.tall/2;
  o.cx=o.x+up[0]*h;o.cy=o.y+up[1]*h;o.cz=o.z+up[2]*h;
 }
 const k=1/Math.sqrt(o.heavy),speed=Math.hypot(vx,vy);
 o.vx=vx*k;o.vy=vy*k;o.vz=vz*k;o.live=true;o.calm=0;
 const n=mix(seed),spin=Math.min(11,speed/26)*k*(.6+.6*n)*Math.min(1,30/o.tall+.25);
 // Topple away from the blow, with a twist.
 o.spin=[-vy/Math.max(1,speed)*spin,vx/Math.max(1,speed)*spin,(n-.5)*spin*1.3];
}
// A cone that hasn't moved costs no space on the tape. Share a settled pose
// until its next impact. Each spin step makes a new quaternion.
function capture(s){
 const list=yards.get(s.props);
 if(!list?.moved)return null;
 return list.frame??=list.moved.map(i=>{
  const o=list[i];
  return o.pose??={i,x:o.x,y:o.y,z:o.z,cx:o.cx,cy:o.cy,q:o.q,live:o.live,home:false};
 });
}
function posePieces(s,list){
 if(list.frame===s.looseFrame)return list;
 const starts=layout(s);
 // Seeking before a hit puts the piece back, even if it already landed.
 if(list.frame)for(const {i} of list.frame){
  const o=starts[i];
  Object.assign(list[i],{x:o.x,y:o.y,z:o.z,cx:undefined,cy:undefined,q:null,live:false,home:true});
 }
 list.frame=s.looseFrame;
 if(list.frame)for(const pose of list.frame)Object.assign(list[pose.i],pose);
 return list;
}
const seen=new WeakSet();
// Runs on the match clock, so a pause, a hit-stop or a replay holds still.
function update(s,flashes){
 if(!s.full)return [];
 const list=pieces(s);
 if(s.looseFrame!==undefined)return posePieces(s,list);
 const dt=Math.min(.05,s.time-(list.time??s.time));
 list.time=Math.max(list.time??0,s.time);
 if(!(dt>0))return list;
 for(const c of s.cars){
  const speed=Math.hypot(c.vx||0,c.vy||0);
  if(c.hp<=0&&speed<30)continue;
  const ca=Math.cos(c.a),sa=Math.sin(c.a),x=c.x,y=c.y;
  for(let i=0;i<list.length;i++){
   const o=list[i],dx=o.x-x;
   if(dx>70||dx<-70)continue;
   const dy=o.y-y;
   if(dy>70||dy<-70||o.live&&o.cool>0)continue;
   if(Math.abs((c.z||0)-o.z)>o.tall*.7+8)continue;
   const u=dx*ca+dy*sa,v=dy*ca-dx*sa,r=o.r*.72;
   if(Math.abs(u)>34+r||Math.abs(v)>16+r)continue;
   // A square hit still glances off to one side, so nothing rides the bumper.
   const lean=v/(16+r),side=Math.abs(lean)<.5?(lean||mix(o.x+o.y)-.5)<0?-.5:.5:lean,away=[-sa*side,ca*side];
   o.cool=.22;
   if(speed<22)kick(o,(dx/36||.5)*30,(dy/36)*30,12,o.x+s.time*60);
   else kick(o,c.vx*1.12+away[0]*speed*.42,c.vy*1.12+away[1]*speed*.42,46+Math.min(150,speed*.36),o.x*3+o.y);
  }
 }
 for(const e of flashes||[]){
  if(seen.has(e))continue;
  seen.add(e);
  const reach=e.type==='blast'||e.type==='wreck'?170:0;
  if(!reach||s.time-e.time>.3)continue;
  for(const o of list){
   const dx=o.x-e.x,dy=o.y-e.y,d=Math.hypot(dx,dy);
   if(d<reach)kick(o,dx/Math.max(12,d)*(reach-d)*3.2,dy/Math.max(12,d)*(reach-d)*3.2,90+(reach-d)*1.1,o.x+e.x);
  }
 }
 for(let index=0;index<list.length;index++){
  const o=list[index];
  if(!o.live)continue;
  if(o.home){o.home=false;(list.moved??=[]).push(index);}
  list.frame=o.pose=null;
  o.cool=Math.max(0,o.cool-dt);
  o.vz-=560*dt;o.cx+=o.vx*dt;o.cy+=o.vy*dt;o.cz+=o.vz*dt;
  const w=Math.hypot(...o.spin);
  if(w>.01){const a=w*dt/2,k=Math.sin(a)/w;o.q=norm(mul([o.spin[0]*k,o.spin[1]*k,o.spin[2]*k,Math.cos(a)],o.q));}
  const row=lifts(o.q),wide=o.r*.62,h=o.tall/2;
  const floor=groundAt(s,o.cx,o.cy)+Math.abs(row[0])*wide+Math.abs(row[1])*wide+Math.abs(row[2])*h;
  if(o.cz<floor){
   o.cz=floor;
   if(o.vz<-40){o.vz*=-.34;o.spin=o.spin.map(v=>v*.62);}else o.vz=0;
   const drag=Math.exp(-dt*(o.m==='cone'||o.m==='bin'?1.7:2.6)*(o.vz?1:1.7));
   o.vx*=drag;o.vy*=drag;
   if(!o.vz){
    // Roll over onto the nearest flat side instead of balancing on an edge.
    o.spin=o.spin.map(v=>v*Math.exp(-dt*7));
    const i=row.map(Math.abs).indexOf(Math.max(...row.map(Math.abs))),axis=[[1,0,0],[0,1,0],[0,0,1]][i],[x,y,z,q]=o.q;
    const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],t=cross([x,y,z],axis).map((v,j)=>v+q*axis[j]),far=cross([x,y,z],t).map((v,j)=>axis[j]+2*v);
    const goal=[0,0,Math.sign(far[2])||1],turn=cross(far,goal),k=Math.min(1,dt*9)/2;
    o.q=norm(mul([turn[0]*k,turn[1]*k,turn[2]*k,1],o.q));
    o.calm=Math.hypot(o.vx,o.vy)<4&&Math.hypot(...turn)<.03?o.calm+dt:0;
   }
  }
  // Solid blocks and the outer wall turn pieces back.
  const b=s.bounds;
  if(o.cx<b.left+12||o.cx>b.right-12){o.cx=clamp(o.cx,b.left+12,b.right-12);o.vx*=-.4;}
  if(o.cy<b.top+12||o.cy>b.bottom-12){o.cy=clamp(o.cy,b.top+12,b.bottom-12);o.vy*=-.4;}
  if(o.vx||o.vy)for(const p of nearby(s,o.cx,o.cy)){
   if(p.broken||o.cz>(p.baseZ||0)+90||o.cx<p.x||o.cx>p.x+p.w||o.cy<p.y||o.cy>p.y+p.h)continue;
   const gaps=[o.cx-p.x,p.x+p.w-o.cx,o.cy-p.y,p.y+p.h-o.cy],i=gaps.indexOf(Math.min(...gaps));
   if(i<2){o.cx=i?p.x+p.w:p.x;o.vx=(i?1:-1)*Math.abs(o.vx)*.4;}else{o.cy=i>2?p.y+p.h:p.y;o.vy=(i>2?1:-1)*Math.abs(o.vy)*.4;}
  }
  const up=upAxis(o.q),half=o.tall/2;
  o.x=o.cx-up[0]*half;o.y=o.cy-up[1]*half;o.z=o.cz-up[2]*half;
  if(o.calm>.25)o.live=false;
 }
 return list;
}
const maps=new WeakMap();
function nearby(s,x,y){
 let grid=maps.get(s.props);
 if(!grid){
  grid=new Map();
  for(const p of s.props)if(p.style!=='ramp'&&p.style!=='foot')
   for(let i=Math.floor(p.x/256);i<=Math.floor((p.x+p.w)/256);i++)for(let j=Math.floor(p.y/256);j<=Math.floor((p.y+p.h)/256);j++){
    const k=i*4096+j;if(!grid.has(k))grid.set(k,[]);grid.get(k).push(p);
   }
  maps.set(s.props,grid);
 }
 return grid.get(Math.floor(x/256)*4096+Math.floor(y/256))||[];
}
root.LCRProps={FINE,fine,livery,LIVERIES,fixed,overhead,layout,cover,spots,update,capture,standin,kindOf,roadGap,towardRoad,runs,apron,PAVED,open,nearby};
if(typeof module!=='undefined'&&module.exports)module.exports=root.LCRProps;
})(typeof window!=='undefined'?window:globalThis);
