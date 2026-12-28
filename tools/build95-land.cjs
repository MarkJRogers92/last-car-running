// Makes the height map of an arena with real hills and writes dist/land.js.
//   node tools/build95-land.cjs [preview.ppm]
//   ONLY=suburbs node tools/build95-land.cjs [preview.ppm]   tries one arena, writes nothing
// Hand-placed ridges plus a little natural roll, levelled under everything
// that needs level ground, with the roads graded through them.
'use strict';
const fs=require('fs'),path=require('path'),dist=path.join(__dirname,'../dist/');
globalThis.LCRLand=undefined;
const A=require(dist+'arenas.js'),W=require(dist+'world.js');
const CELL=50,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),ease=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
// Level at whatever height suits them: buildings, gates, set pieces and the
// road under a painted jump ramp.
const steady=s=>[
 ...s.props.filter(p=>p.kind==='wall'&&p.bridge===undefined&&!['forest','pine','stone','cliff','foot','scrap'].includes(p.style)).map(p=>[p.x-46,p.y-46,p.w+92,p.h+92]),
 ...s.props.filter(p=>p.kind==='gate'||p.feature==='shutter'||p.feature==='setpiece').map(p=>[p.x-60,p.y-60,p.w+120,p.h+120]),
 ...s.pads.map(p=>[p.x-120,p.y-64,240,128])];
const spans=s=>s.bridges.map(b=>b.vertical?[b.x-310,b.y-b.reach-190,620,2*b.reach+380]:[b.x-b.reach-190,b.y-310,2*b.reach+380,620]);
// Spread the secondary ridges over a longer approach and round their
// summits. Stunt ridges retain the original narrow crest and full height.
const ROLL={width:1.22,height:.50},CLIMB={width:1.20,height:.70};
const SIDE_STREET={width:1.10,height:.82},DUNE_PAIR={width:1.15,height:.72,jump:true},BOOST={...CLIMB,jump:true};
const PLAN={fossil:{margin:900,steep:.44,passes:60,
 // A line from a to b, how far its foot reaches, its height and an optional rounded profile.
 ridges:[
  // West road: a long climb with the crest over the main road.
  [-2430,150,-2360,700,760,265],[-2650,-700,-2400,-300,700,210],
  // The west rim road, one crest north and one south of the main road.
  [-3150,-520,-2850,-480,720,235],[-3150,2230,-2850,2310,820,225,CLIMB],
  // Lodge hill, over the first north-south road.
  [-1900,1000,-1500,1060,560,205],[-1980,2370,-1500,2300,560,190,CLIMB],
  // The gorge's east side.
  [3950,250,3990,700,560,250],[4600,-420,4400,-330,760,260],[4640,1170,4400,1230,640,230,CLIMB],
  // South of the falls: the midway crest and the back road.
  [760,1560,800,1880,620,215],[1290,2700,1290,3000,520,120],[-560,2850,-760,3200,640,215,CLIMB],
  // Second north-south road, between the plaza and the gorge.
  [2000,1130,2330,1170,560,220],
  // North side: quarry hill, the lake shore road and raptor camp.
  [640,-1080,760,-560,620,235],[560,-2080,620,-1700,720,250],[-2360,-2500,-2300,-2200,640,180,ROLL],
  [3390,-1700,3390,-1500,560,150,CLIMB],[2050,-1500,2250,-1420,560,170],
  // Keep the first northeast jump, then ease the second crest and the bends.
  [2850,-2760,2910,-2200,540,185],[4060,-2700,4000,-2080,560,205,CLIMB],[-1190,-2640,-1130,-2060,500,175,CLIMB],
  [2690,1820,2720,2230,470,165,ROLL],[4090,1800,4070,2230,450,165,CLIMB],[3960,3200,4010,3760,580,215,CLIMB],[2720,3160,2760,3700,500,175,ROLL],
  [-1230,2050,-1010,2110,450,155,ROLL],[-3140,1230,-2860,1260,420,140],[160,3260,220,3740,520,170,ROLL],[-2230,3300,-2180,3700,520,185,CLIMB],
  // Outside the fence, so the edge of the map is not a table.
  [-4100,-1800,-3900,1200,620,260],[5500,-1500,5600,2500,620,280],[-1500,-3500,2500,-3560,640,250],[-800,4480,3200,4520,620,240]],
 roll:44,
 // Kept exactly at the old ground level.
 floor:s=>[[-60,-60,1660,1050],...spans(s)],
 level:s=>[...steady(s),[2440,240,700,460],[-830,200,190,540]]},
// Dunes across a long desert strip. They run north to south, so the two fast
// bypasses and the main street cross one after another.
drivein:{margin:900,steep:.44,passes:40,crown:.15,
 ridges:[
  // Main street.
  [-2890,180,-2830,760,560,225],[-1060,250,-1010,700,540,230,CLIMB],[2270,250,2330,690,520,215],[4430,220,4490,650,600,250,CLIMB],
  // Tighter dunes along the west rim leave room for the side streets.
  // The first crests before the junction between the motel and pool.
  [-4240,-670,-3880,-640,640,225,SIDE_STREET],[-4240,1000,-3880,1040,620,235,SIDE_STREET],[-4200,2040,-3900,2070,520,165,SIDE_STREET],
  [5400,-760,5790,-720,640,230,CLIMB],[5400,960,5790,1000,640,235,CLIMB],[5440,2060,5760,2090,480,150,CLIMB],
  // The northern bypass. Keep the end jumps high. Boost to jump the middle dunes.
  [-3620,-1640,-3580,-1270,600,215],[-960,-1640,-900,-1250,560,215,CLIMB],[420,-1640,480,-1250,560,205,BOOST],
  [2290,-1640,2340,-1250,580,230,DUNE_PAIR],[3180,-1640,3210,-1260,520,180,DUNE_PAIR],[4560,-1640,4620,-1270,640,245],
  // The southern bypass. Keep the two launches either side of the long straight.
  [-3180,2340,-3120,2700,620,220,CLIMB],[-1900,2340,-1860,2700,520,190],[120,2340,170,2700,600,225,CLIMB],
  [1160,2350,1200,2700,500,170],[2260,2340,2300,2700,560,205,CLIMB],[5060,2350,5100,2700,480,180,CLIMB],
  // The cross streets.
  [-2540,-560,-2170,-530,560,215,CLIMB],[-2530,1700,-2180,1730,560,215,CLIMB],[-620,-1010,-280,-980,480,185,CLIMB],[-610,1640,-280,1680,520,205,CLIMB],
  [1550,-900,1910,-870,520,205,CLIMB],[1550,1560,1910,1600,480,185,CLIMB],[3520,-820,3890,-790,480,190,CLIMB],[3530,1400,3880,1430,380,135,CLIMB],
  // The winding middle roads.
  [-1960,-300,-1930,60,480,180,CLIMB],[560,-620,600,-340,480,180,CLIMB],[2720,-260,2760,60,440,165,CLIMB],[4740,-640,4790,-330,520,200,CLIMB],
  [-3360,1290,-3320,1590,480,185,CLIMB],[-960,960,-930,1290,420,160,CLIMB],[660,1030,700,1370,500,200,CLIMB],[2860,1600,2900,1920,460,170,CLIMB],[4390,1590,4430,1920,420,160,CLIMB],
  // Past the fence.
  [-5000,-1300,-4920,2200,560,250],[6560,-1300,6640,2200,600,260],[-2800,-2740,4600,-2790,600,250],[-2600,3760,4400,3800,600,245]],
 roll:40,
 // The movie screen, its forecourt and the ground it falls on.
 floor:s=>[[300,90,1240,760],...spans(s)],
 // Keep both feet of the Dead Air gantry on one level.
 level:s=>[...steady(s),[-325,185,90,560]]},
// Three hilltop neighborhoods over a valley. A top is a box with a height and
// a long foot; the ridges cross the streets on it and between.
// The tight gaps between houses and gates need the whole street to
// settle with the yards. Only the stunt crests keep their original line.
suburbs:{margin:900,steep:.42,passes:48,crown:0,
 tops:[[-2350,-1800,1550,850,760,105],[1450,-1900,2200,850,900,205],[-2500,1950,1000,600,640,130]],
 ridges:[
  // Maple Strip and East Valley.
  [-920,240,-880,690,580,270],[-2090,240,-2050,690,470,185],[2700,230,2740,700,640,285],[-2790,300,-2790,640,420,120],
  // The beltway.
  [-1330,1300,-1290,1660,620,260],[1480,1220,1500,1720,600,290],
  // Culvert Run.
  [560,2380,600,2720,520,205],[1240,2400,1270,2720,440,150],[2960,2380,2990,2720,480,190],
  // Ease the short connecting streets. Keep the hilltops, beltway and East Valley.
  [1530,2030,1880,2050,520,260],[3970,860,4330,900,480,195,SIDE_STREET],[3970,-150,4330,-120,500,200,SIDE_STREET],[40,-720,380,-690,520,190,SIDE_STREET],
  [3030,900,3370,930,320,90],[-2520,960,-2180,990,420,140,SIDE_STREET],[660,-1530,700,-1180,520,120],[-780,2200,-750,2500,420,150,SIDE_STREET],
  // Rolling streets on the hilltops.
  [-1160,-2030,-1130,-1700,420,95],[-2060,-1060,-2030,-740,420,80,SIDE_STREET],[-2620,-1380,-2280,-1350,420,90],
  [2160,-2120,2190,-1800,460,95],[3220,-1130,3250,-820,460,90],[1960,-1130,1990,-820,440,85],[1180,-1520,1520,-1500,380,60],[3580,-1500,3920,-1470,420,85],
  [-2000,2470,-1970,2770,400,80],[-2010,1720,-1980,1990,380,70],
  // Past the fence.
  [-4100,-1800,-3900,2600,620,240],[5550,-1700,5600,2300,620,260],[-2200,-3300,3600,-3340,640,260],[-1800,4080,3200,4120,620,230]],
 roll:44,
 floor:s=>[[-60,-60,1660,1050],...spans(s)],
 // The street the Elmwood house falls on.
 level:s=>[...steady(s),[-1690,-1960,480,300],[860,1680,200,540]]},
// Heaps of slag and scrap. The scrap yards are the hills, and the grid of wide
// roads climbs over their shoulders between the level foundry floors.
ironworks:{margin:900,steep:.44,passes:60,
 ridges:[
  // Pull the outer piles back into the yards. The middle one still crosses the north road.
  [-740,-1740,-740,-1450,640,280],[130,-2350,130,-1400,660,270],[2235,-1770,2235,-1400,540,240],[-1900,-2350,-1880,-1950,440,140,ROLL],[3270,-2350,3290,-1950,460,170,CLIMB],
  // The avenue south of the furnaces.
  [870,-800,870,-560,540,220],[2235,-810,2235,-250,580,250],[-2330,-1230,-2310,-980,420,150,CLIMB],[-700,-1250,-680,-1000,420,140,ROLL],[4250,-1240,4270,-990,440,170,CLIMB],
  // Foundry road, west and east of the core.
  [-2400,-60,-2400,700,640,265],[4280,-100,4300,700,660,275],[2230,280,2240,650,400,140,ROLL],
  // The road past the monument.
  [1470,1150,1470,2080,540,240],[-2330,1830,-2310,2080,420,150,ROLL],[260,1830,280,2080,420,150,ROLL],[4500,1830,4520,2080,440,170,ROLL],
  // South road. The two tall heaps flanking the jump pad still reach across it.
  [-2150,2850,-2120,3300,560,230,CLIMB],[-1000,2350,-980,3300,660,285],[2700,2350,2720,3300,660,285],[4250,2880,4270,3300,540,215,CLIMB],[250,2880,270,3300,460,170,ROLL],[1560,2880,1580,3300,440,150,ROLL],
  // West road.
  [-3350,-1450,-2900,-1430,600,240,CLIMB],[-3350,-40,-2650,-20,640,265],[-3350,860,-2750,840,520,190,CLIMB],[-3350,2480,-2900,2500,620,250,CLIMB],
  // The streets that run north to south.
  [-2300,-10,-1550,10,560,235],[-1850,2470,-1100,2460,600,255,CLIMB],[-500,-620,-200,-610,440,160,ROLL],[-520,1480,-190,1490,440,170,ROLL],[-900,2500,-220,2480,560,215,CLIMB],
  [1800,-600,2150,-590,480,200,ROLL],[1700,1420,2090,1410,480,205,ROLL],[1800,2540,2250,2530,520,205,CLIMB],[3280,-1560,3620,-1540,440,170,ROLL],[3280,860,3620,850,440,165,ROLL],[3200,2640,3600,2620,480,190,ROLL],
  // East road. Keep the launch at the foundry.
  [4850,-1550,5350,-1530,600,240,CLIMB],[4750,30,5350,20,640,265],[4800,1500,5350,1520,560,220,CLIMB],[4850,2520,5350,2540,600,245,CLIMB],
  // Past the fence.
  [-4100,-1900,-4000,2900,620,260],[6000,-1900,6100,2900,620,260],[-2200,-3200,4200,-3240,620,260],[-2200,4050,4200,4100,620,250]],
 roll:40,join:40,
 floor:s=>[[-60,-60,1660,1050],...spans(s)],
 // The trestle over the foundry road, and the gantry with the lane it drops on.
 level:s=>[...steady(s),[-1510,130,660,660],[2840,-560,880,430]]}};
const hash=(i,j)=>{let h=Math.imul(i,374761393)^Math.imul(j,668265263);h=Math.imul(h^h>>>13,1274126177);return ((h^h>>>16)>>>0)/4294967296;};
const noise=(x,y)=>{const i=Math.floor(x),j=Math.floor(y),u=ease(x-i),v=ease(y-j);
 return (hash(i,j)*(1-u)+hash(i+1,j)*u)*(1-v)+(hash(i,j+1)*(1-u)+hash(i+1,j+1)*u)*v;};
function make(id){
 const plan=PLAN[id],s=W.create(0,id,'classic','full',0),b=s.bounds;
 const x0=Math.floor((b.left-plan.margin)/CELL)*CELL,y0=Math.floor((b.top-plan.margin)/CELL)*CELL;
 const nx=Math.ceil((b.right+plan.margin-x0)/CELL)+1,ny=Math.ceil((b.bottom+plan.margin-y0)/CELL)+1,n=nx*ny;
 const X=i=>x0+i%nx*CELL,Y=i=>y0+Math.floor(i/nx)*CELL;
 const z=new Float64Array(n),jump=new Float64Array(n);
 // Stunt ridges rise at an even grade, with a foot that eases in and a tight crest.
 const side=d=>d>=1?0:d>.72?(1-d)**2/(2*.28)*1.19:d<.09?1-(d*d/.18+.0)*1.19-.0:clamp((.72-d)*1.19+.28*.5*1.19,0,1);
 const top=side(.0901),bump=d=>d<.09?top+(.09*.5-(d*d)/(.18))*1.19:side(d);
 const peak=bump(0);
 for(let i=0;i<n;i++){
  const x=X(i),y=Y(i);let sum=0;
  for(const [ax,ay,bx,by,r,h,spread] of plan.ridges){
   const dx=bx-ax,dy=by-ay,t=clamp(((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy||1),0,1);
   const wob=1+.34*(noise(x/470+ax,y/470)-.5)+.14*(noise(x/170,y/170+ay)-.5);
   const d=Math.hypot(x-ax-dx*t,y-ay-dy*t)/r;
   // Leave the takeoff intact and ease back into the surrounding slope.
   if(!spread||spread.jump)jump[i]=Math.max(jump[i],1-ease((d*r-180)/165));
   if(spread){
    // Keep a little variation in width. The slope of this curve is zero
    // both at the summit and where it meets the surrounding ground.
    const u=d*(1+.25*(wob-1))/spread.width;
    if(u<1)sum=Math.hypot(sum,h*spread.height*(1-u*u)**2);
   }else if(d*wob<1)sum=Math.hypot(sum,h*bump(d*wob)/peak);
  }
  let top=0;for(const [a,b,w,h,foot,high] of plan.tops||[]){const wob=1+.3*(noise(x/520+a,y/520)-.5);top=Math.hypot(top,high*ease(1-Math.hypot(x-clamp(x,a,a+w),y-clamp(y,b,b+h))*wob/foot));}
  z[i]=top+sum+plan.roll*ease((noise(x/610+7,y/610+3)-.2)*1.5)+8*noise(x/210,y/210);
 }
 const inside=(q,x,y)=>Math.hypot(x-clamp(x,q[0],q[0]+q[2]),y-clamp(y,q[1],q[1]+q[3]));
 // Buildings that touch share one level. So do close neighbours, where a plan asks.
 const floors=plan.floor(s).map(q=>({boxes:[q],z:0})),pads=[];
 for(const q of plan.level(s)){
  const e=plan.join||0,hit=pads.filter(p=>p.boxes.some(r=>q[0]-e<r[0]+r[2]&&q[0]+q[2]+e>r[0]&&q[1]-e<r[1]+r[3]&&q[1]+q[3]+e>r[1]));
  const merged={boxes:[q,...hit.flatMap(p=>p.boxes)]};
  for(const p of hit)pads.splice(pads.indexOf(p),1);
  pads.push(merged);
 }
 const sample=(f,x,y)=>{const u=clamp((x-x0)/CELL,0,nx-1.001),v=clamp((y-y0)/CELL,0,ny-1.001),i=Math.floor(u),j=Math.floor(v),a=u-i,c=v-j,k=j*nx+i;
  return (f[k]*(1-a)+f[k+1]*a)*(1-c)+(f[k+nx]*(1-a)+f[k+nx+1]*a)*c;};
 for(const p of pads){
  const touches=floors.some(f=>f.boxes.some(q=>p.boxes.some(r=>q[0]<r[0]+r[2]&&q[0]+q[2]>r[0]&&q[1]<r[1]+r[3]&&q[1]+q[3]>r[1])));
  let sum=0,count=0;
  for(const q of p.boxes)for(let a=.1;a<1;a+=.2)for(let c=.1;c<1;c+=.2){sum+=sample(z,q[0]+q[2]*a,q[1]+q[3]*c);count++;}
  p.fixed=touches||s.props.some(w=>w.style==='lake'&&p.boxes.some(q=>w.x>=q[0]&&w.y>=q[1]&&w.x+w.w<=q[0]+q[2]&&w.y+w.h<=q[1]+q[3]));
  p.z=p.fixed?0:Math.round(sum/count*.8);
 }
 // Neighbours settle until the bank between them can be driven.
 const gap=(p,q)=>{let m=1e9;for(const a of p.boxes)for(const b of q.boxes)m=Math.min(m,Math.hypot(Math.max(0,a[0]-b[0]-b[2],b[0]-a[0]-a[2]),Math.max(0,a[1]-b[1]-b[3],b[1]-a[1]-a[3])));return Math.max(0,m-CELL*1.5);};
 const next=[];for(const p of pads){for(const q of pads)if(p!==q){const d=gap(p,q);if(d<700)next.push([p,q,d*.4]);}for(const q of floors){const d=gap(p,q);if(d<700)next.push([p,q,d*.4]);}}
 for(let pass=0;pass<40;pass++)for(const [p,q,most] of next)if(p.z>q.z+most)p.z=q.z+most;
 const all=[...floors,...pads],reach=p=>300;
 const near=all.map(p=>{const d=new Float32Array(n);for(let i=0;i<n;i++){let m=1e9;for(const q of p.boxes)m=Math.min(m,inside(q,X(i),Y(i)));d[i]=m;}return d;});
 const hold=new Float64Array(n).fill(-1);
 // Where two of them meet, the nearer one has the say.
 const owner=new Int32Array(n).fill(-1);
 for(let i=0;i<n;i++)all.forEach((p,k)=>{if(near[k][i]<=CELL*.75&&(owner[i]<0||near[k][i]<near[owner[i]][i])){owner[i]=k;hold[i]=p.z;}});
 for(const p of pads)p.most=Math.min(...floors.map(q=>q.z+gap(p,q)*.4));
 // Each building then floats to the level of the ground right around it.
 const rings=all.map((p,k)=>{const ring=[],under=[];if(!floors.includes(p)&&!p.fixed)for(let i=0;i<n;i++){if(owner[i]===k)under.push(i);else if(near[k][i]<=CELL*2.1&&hold[i]<0)ring.push(i);}return {ring,under};});
 const float=()=>rings.forEach(({ring,under},k)=>{if(!under.length||!ring.length)return;let m=0;for(const i of ring)m+=z[i];m=Math.min(m/ring.length,all[k].most);all[k].z=m;for(const i of under)z[i]=hold[i]=m;});
 const settle=()=>{for(let i=0;i<n;i++)if(hold[i]>=0)z[i]=hold[i];};
 for(let i=0;i<n;i++){let w=0,sum=0,most=0;all.forEach((p,k)=>{const t=1-near[k][i]/reach(p);if(t>0){const q=ease(t)**1.2;w+=q*q;sum+=q*q*p.z;most=Math.max(most,q);}});if(w)z[i]=z[i]*(1-most)+sum/w*most;}
 settle();
 // A bend counts as one road, however many short chords draw its arc.
 // Cache the nearest point on each road for grading and easing the shoulders.
 const lanes=[],ties=[];
 for(const {width,pts} of s.roads){
  const road=[];
  for(let j=0;j<pts.length-2;j+=2){
   const [x,y,c,d]=pts.slice(j,j+4),len=Math.hypot(c-x,d-y);
   if(len>1)road.push({x,y,len,u:(c-x)/len,v:(d-y)/len,r:width/2});
  }
  lanes.push(...road);
  for(let i=0;i<n;i++){
   const x=X(i),y=Y(i);
   let near=width/2+160,a,b,u,v;
   for(const t of road){
    const dx=x-t.x,dy=y-t.y,k=clamp(dx*t.u+dy*t.v,0,t.len),d=Math.hypot(dx-t.u*k,dy-t.v*k);
    if(d<near){near=d;a=t.x+t.u*k;b=t.y+t.v*k;u=t.u;v=t.v;}
   }
   if(a===undefined)continue;
   const f=1-ease((near-width/2-10)/150);
   if(f>0)(ties[i]??=[]).push({x:a,y:b,u,v,d:near,r:width/2,f,w:f*f/(1+near/90)});
  }
 }
 // Blend crossing roads and fade to the natural hillside beyond the kerb.
 const bank=(a,k)=>{
  if(hold[k]>=0||!ties[k])return 0;
  let w=0,sum=0,most=0;
  for(const t of ties[k]){
   w+=t.w;sum+=t.w*sample(a,t.x,t.y);most=Math.max(most,t.f);
  }
  return (sum/w-a[k])*most;
 };
 const grade=()=>{const before=z.slice();for(let i=0;i<n;i++)z[i]+=bank(before,i);};
 const limit=steep=>{for(let pass=0;pass<60;pass++){let moved=0;
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const k=j*nx+i;if(hold[k]>=0)continue;let lo=-1e9,hi=1e9;
   for(let b=-1;b<=1;b++)for(let a=-1;a<=1;a++)if((a||b)&&i+a>=0&&i+a<nx&&j+b>=0&&j+b<ny){const q=z[k+b*nx+a],m=steep*CELL*Math.hypot(a,b);lo=Math.max(lo,q-m);hi=Math.min(hi,q+m);}
   const want=lo>hi?(lo+hi)/2:clamp(z[k],lo,hi);if(Math.abs(want-z[k])>.01){moved++;z[k]+=(want-z[k])*.9;}}
  if(!moved)break;float();}};
 // Hollows are rounded more than crests: a crest is there to be jumped.
 const soften=()=>{const c=z.slice();for(let j=1;j<ny-1;j++)for(let i=1;i<nx-1;i++){const k=j*nx+i;if(hold[k]>=0)continue;const q=(4*c[k]+2*(c[k-1]+c[k+1]+c[k-nx]+c[k+nx])+c[k-nx-1]+c[k-nx+1]+c[k+nx-1]+c[k+nx+1])/16;z[k]=c[k]+(q-c[k])*(q<c[k]?.45:1);}};
 for(let k=0;k<3;k++){grade();limit(plan.steep*(1-.04*k));soften();float();}
 limit(plan.steep*.9);soften();float();soften();
 // Fair the ground after grading. A little tension rounds peaks and dips.
 // Penalising changes of curvature spreads a sudden kink over the approach
 // without taking the height out of a long, even climb.
 const lap=new Float64Array(n),change=(a,k)=>a[k-1]+a[k+1]+a[k-nx]+a[k+nx]-4*a[k];
 for(let pass=0;pass<plan.passes;pass++){
  const before=z.slice();
  for(let j=1;j<ny-1;j++)for(let k=j*nx+1;k<(j+1)*nx-1;k++)lap[k]=change(before,k);
  for(let j=1;j<ny-1;j++)for(let k=j*nx+1;k<(j+1)*nx-1;k++){
   if(hold[k]>=0)continue;
   const flat=hold[k-1]===0||hold[k+1]===0||hold[k-nx]===0||hold[k+nx]===0;
   const adjust=.035*lap[k]-.017*change(lap,k)+.055*bank(before,k)-(flat?.15*before[k]:0);
   const free=1-jump[k]*ease((before[k]-30)/90);
   z[k]=Math.max(0,before[k]+free*adjust);
  }
 }
 limit(plan.steep*.9);
 // A gentler limit across each road than along it. Keep the full grade
 // where a road climbs, then fade back to the natural slope in the verge.
 const base=z.slice(),links=[],flex=new Float64Array(n),anchor=new Float64Array(n);
 for(let k=0;k<n;k++){
  if(hold[k]>=0){flex[k]=owner[k]<floors.length||all[owner[k]].fixed?0:1;continue;}
  flex[k]=1;
  for(const t of ties[k]||[]){
   const dx=-t.v*CELL,dy=t.u*CELL;
   const lean=Math.abs(sample(base,t.x+dx,t.y+dy)-sample(base,t.x-dx,t.y-dy))/(2*CELL);
   // Pull a gently banked centre line back towards its original profile.
   // Hold the inner five metres of a high stunt ridge more firmly, unless
   // it is the bank itself that is steep.
   anchor[k]=Math.max(anchor[k],(plan.crown??.2)*(1-ease((t.d-20)/70))*(1-ease((lean-.065)/.13)));
   flex[k]=Math.min(flex[k],1-jump[k]*ease((base[k]-55)/65)*(1-ease((t.d-50)/90))*(1-ease((lean-.24)/.08)));
  }
 }
 for(let j=1;j<ny-1;j++)for(let k=j*nx+1;k<(j+1)*nx-1;k++){
  for(const [q,dx,dy] of [[k+1,1,0],[k+nx,0,1],[k+nx+1,1,1],[k+nx-1,-1,1]]){
   if(!flex[k]&&!flex[q]||hold[k]>=0&&owner[k]===owner[q])continue;
   let rise=plan.steep*.92*Math.hypot(dx,dy);
   for(const t of ties[k]||[]){
    const along=dx*t.u+dy*t.v,across=dy*t.u-dx*t.v;
    const d=Math.hypot(X(k)-t.x-t.v*across*CELL/2,Y(k)-t.y+t.u*across*CELL/2);
    const bank=.064+.45*ease((d-t.r+25)/117);
    rise=Math.min(rise,Math.abs(along)*plan.steep+Math.abs(across)*bank);
   }
   links.push({k,q,max:rise*CELL,share:flex[k]/(flex[k]+flex[q])});
  }
 }
 // Cut into the hill and fill the low side together. Allow a yard to
 // move as one slab, except where it touches water or a bridge.
 for(let pass=0;pass<80;pass++){
  for(let i=0;i<links.length;i++){
   const {k,q,max,share}=links[pass%2?links.length-1-i:i],diff=z[q]-z[k];
   if(Math.abs(diff)<=max)continue;
   const move=(diff-Math.sign(diff)*max)*1.23;
   z[k]+=move*share;z[q]-=move*(1-share);
  }
  for(let k=0;k<n;k++)z[k]+=anchor[k]*(base[k]-z[k]);
  rings.forEach(({under},i)=>{
   if(!under.length)return;
   let sum=0,n=0;
   for(const k of under)if(z[k]!==hold[k]){sum+=z[k]-hold[k];n++;}
   if(n)all[i].z=clamp(all[i].z+sum/n*.5,0,all[i].most);
   for(const k of under)z[k]=hold[k]=all[i].z;
  });
 }
 // Round the shoulders by smoothing the change in height, not the original
 // terrain. That leaves the crowns and landing slopes of the jumps intact.
 const shift=new Float64Array(n);
 for(let pass=0;pass<3;pass++){
  for(let k=0;k<n;k++)shift[k]=z[k]-base[k];
  for(let j=1;j<ny-1;j++)for(let k=j*nx+1;k<(j+1)*nx-1;k++)if(hold[k]<0){
   z[k]+=.16*(.55+.45*flex[k])*change(shift,k);
  }
 }
 // The ground far outside runs out flat, where the painted distance begins.
 for(let i=0;i<n;i++){const x=X(i),y=Y(i),e=Math.min(x-x0,y-y0,x0+(nx-1)*CELL-x,y0+(ny-1)*CELL-y);z[i]=Math.max(0,z[i]*ease(e/520));}
 const data=Buffer.alloc(n*2);
 let most=0,tall=0;
 for(let i=0;i<n;i++){const q=Math.round(z[i]*50);z[i]=q/50;data.writeUInt16LE(q,i*2);tall=Math.max(tall,z[i]);}
 for(let j=1;j<ny-1;j++)for(let i=1;i<nx-1;i++){const k=j*nx+i;most=Math.max(most,Math.hypot(z[k+1]-z[k-1],z[k+nx]-z[k-nx])/(2*CELL));}
 return {id,s,z,x0,y0,nx,ny,lanes,pads,sample:(x,y)=>sample(z,x,y),tall,most,text:data.toString('base64')};
}
const only=process.env.ONLY,made=Object.keys(PLAN).filter(id=>!only||id===only).map(make);
if(!only)fs.writeFileSync(dist+'land.js','// Heights of the ground, made by tools/build95-land.cjs. Do not edit.\n(function(root){\nconst land={\n'+
 made.map(m=>` ${m.id}:{x:${m.x0},y:${m.y0},cell:${CELL},nx:${m.nx},ny:${m.ny},unit:.02,data:'${m.text}'}`).join(',\n')+
 "\n};\nif(typeof module==='object')module.exports=land;else root.LCRLand=land;\n})(typeof globalThis==='object'?globalThis:this);\n");
for(const m of made){
 console.log(m.id,m.nx+'x'+m.ny,'tallest',m.tall.toFixed(0),'steepest',m.most.toFixed(2),'KB',(m.text.length/1024).toFixed(0));
 for(const t of m.lanes)if(t.len>600){let row='',peak=0,g=0,prev=null;for(let k=0;k<=t.len;k+=50){const h=m.sample(t.x+t.u*k,t.y+t.v*k);if(prev!==null)g=Math.max(g,Math.abs(h-prev)/50);prev=h;peak=Math.max(peak,h);if(k%150<50)row+=' ▁▂▃▄▅▆▇█'[Math.min(8,Math.ceil(h/33))];}
  console.log([t.x,t.y].join().padEnd(12),'len',t.len.toFixed(0).padEnd(5),'top',peak.toFixed(0).padStart(3),'grade',g.toFixed(2),row);}
 const out=process.argv[2];
 if(out){const k=.16,b=m.s.bounds,w=Math.round((m.nx-1)*CELL*k),h=Math.round((m.ny-1)*CELL*k),px=Buffer.alloc(w*h*3);
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){const x=m.x0+i/k,y=m.y0+j/k,q=m.sample(x,y),gx=(m.sample(x+20,y)-m.sample(x-20,y))/40,gy=(m.sample(x,y+20)-m.sample(x,y-20))/40;
   let c=[70+q*.5,110+q*.35,80+q*.3].map(v=>v*(1+1.4*(gx*-.7+gy*-.5)));
   if(m.lanes.some(t=>{const dx=x-t.x,dy=y-t.y,a=dx*t.u+dy*t.v;return a>-5&&a<t.len+5&&Math.abs(dx*t.v-dy*t.u)<t.r;}))c=c.map(v=>v*.55+30);
   const p=m.s.props.find(p=>p.kind==='wall'&&x>p.x&&x<p.x+p.w&&y>p.y&&y<p.y+p.h);if(p)c=['forest','pine','stone'].includes(p.style)?c.map((v,i)=>v*.7+[0,30,0][i]):[190,90,70];
   if(x<b.left||x>b.right||y<b.top||y>b.bottom)c=c.map(v=>v*.6);
   c.forEach((v,q)=>px[(j*w+i)*3+q]=clamp(v,0,255));}
  fs.writeFileSync(out,Buffer.concat([Buffer.from(`P6 ${w} ${h} 255\n`),px]));}
}
