// Full-sized arenas share the original central set pieces. Coordinates can
// extend west and north of that block. One unit always means the same thing.
(function(root,factory){
 const node=typeof module==='object';
 const api=factory(node?require('./airfield.js'):root.LCRAirfield,node?require('./land.js'):root.LCRLand);
 if(typeof module==='object')module.exports=api;else root.LCRArenas=api;
})(typeof globalThis==='object'?globalThis:this,function(Airfield,Land){
'use strict';
const layouts={
 fossil:{title:'Fossil Falls',bounds:[-3400,-2800,5000,3800],build:park},
 drivein:{title:'Dead Air Drive-In',bounds:[-4400,-2100,6000,3100],build:lot},
 mall:{title:'Mall After Midnight',bounds:[-2700,-2500,4300,3500],build:mall},
 ironworks:{title:'Ironworks Scrapyard',bounds:[-3400,-2500,5400,3500],build:ironworks},
 suburbs:{title:'Hillcrest Suburbs',bounds:[-3400,-2600,5000,3400],build:suburbs},
 pier:{title:'Blackwater Pier',bounds:[-3000,-2400,4600,3400],build:pier},
 airport:{title:'Redeye Airport',bounds:[-3600,-2500,4800,3350],build:airport}
};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const boxDistance=(x,y,p)=>Math.hypot(x-clamp(x,p.x,p.x+p.w),y-clamp(y,p.y,p.y+p.h));
// Ease a diagonal into the streets at either end with a circular arc tangent
// to both. Leave junctions and square street corners in place.
function bends({pts,width},roads){
 const path=pts.slice(0,2);
 for(let i=2;i<pts.length-2;i+=2){
  const x=pts[i],y=pts[i+1],a=x-pts[i-2],b=y-pts[i-1],c=pts[i+2]-x,d=pts[i+3]-y;
  const turn=Math.atan2(a*d-b*c,a*c+b*d),angle=Math.abs(turn),incoming=Math.hypot(a,b),short=Math.min(incoming,Math.hypot(c,d));
  const fork=roads.some(q=>q.pts!==pts&&(q.pts[0]===x&&q.pts[1]===y||q.pts.at(-2)===x&&q.pts.at(-1)===y));
  if(fork||angle<.08||angle>1.48){path.push(x,y);continue;}
  const tan=Math.tan(angle/2),cut=Math.min(.42*short,540*tan),r=cut/tan;
  // Keep the inside radius large enough for the kerb and gutter.
  if(r<width/2+15){path.push(x,y);continue;}
  const u=a/incoming,v=b/incoming,side=Math.sign(turn);
  const cx=x-u*cut-v*r*side,cy=y-v*cut+u*r*side;
  const steps=Math.ceil(angle/.10);
  for(let j=0;j<=steps;j++){
   const t=turn*j/steps,cos=Math.cos(t),sin=Math.sin(t);
   path.push(cx+r*side*(v*cos+u*sin),cy-r*side*(u*cos-v*sin));
  }
 }
 return path.concat(pts.slice(-2));
}
function setup(s,arena,round=0){
 const cfg=layouts[arena], [left,top,right,bottom]=cfg.bounds;
 s.bounds={left,top,right,bottom,width:right-left,height:bottom-top};
 s.districts=[];s.roads=[];s.structures=[];s.bridges=[];s.portals=[];s.hazards=[];s.hills=[];
 s.pads??=[];s.starts=[];s.full=true;s.mapName=cfg.title;
 const plateau=(x,y,w,h,z,style='terrace',name='')=>{
  const p={kind:'plateau',x,y,w,h,z,style,name};
  s.hills.push(p);return p;
 };
 const slope=(x,y,w,h,axis,z0,z1,style='hillroad')=>{
  const p={kind:'slope',x,y,w,h,axis,z0,z1,style};
  s.hills.push(p);return p;
 };
 const wall=(x,y,w,h,style,name='',height=0)=>{
  const p={x,y,w,h,kind:'wall',style,name,height,broken:false};
  s.props.push(p);return p;
 };
 const marker=(x,y,name)=>s.districts.push({x,y,name});
 const road=(width,...pts)=>s.roads.push({width,pts});
 const landmark=(mesh,x,y,z,size,angle=0,name='')=>s.structures.push({mesh,x,y,z,size,angle,name});
 const bridge=(x,y,vertical,name)=>{
  const i=s.bridges.length;
  const span={x,y,vertical,name,half:206,reach:692,rise:100,r:124};
  s.bridges.push(span);
  // The exposed upper road earns an exclusive refill. Cross traffic
  // cannot steal it through the underside of the bridge.
  s.pickups.push({x,y,deck:i,z:span.rise,kind:i?'repair':'seeker',ready:0,permanent:true});
  // The viaduct is open below the middle span. The two embankments
  // are obstacles on the lower road and ramps on the upper road.
  for(const d of [-1,1]){
   const {half,reach,r}=span,u=d<0?-reach:half;
   const p=vertical?wall(x-r,y+u,r*2,reach-half,'ramp'):wall(x+u,y-r,reach-half,r*2,'ramp');
   p.bridge=i;
  }
 };
 // A shutter owns the complete tunnel from entrance to exit. Only the
 // two wings are solid, so the collision map and the visible opening agree.
 function shortcut(x,y,w,h,style,name,across=false,drop,options={}){
  const total=across?w:h,part=options.offset??(total-192)/2;
  for(const a of [0,part+192]){
   const span=a?total-a:part;
   wall(x+(across?a:0),y+(across?0:a),across?span:w,across?h:span,
    a&&options.farStyle||style,a?'':options.label||name);
  }
  s.props.push({x:x+(across?part:0),y:y+(across?0:part),w:across?192:w,h:across?h:192,kind:'gate',feature:'shutter',name,across,drop,hp:32,broken:false});
 }
 // A layout's supply rows are deliberate strings of pickups along a run.
 // The letter determines the contents. These are never random spawns.
 const kinds={S:'seeker',F:'scatter',R:'weapon',N:'napalm',M:'mortar',L:'rail',O:'overdrive',C:'cloak',J:'juggernaut',D:'remote',H:'repair',B:'boost'};
 const supply=(pattern,...positions)=>{
  for(let i=0;i<positions.length;i+=2)s.pickups.push({kind:kinds[pattern[i/2]],x:positions[i],y:positions[i+1],ready:0,permanent:true});
  return s.pickups.at(-1);
 };
 const caches=(...pts)=>{
  for(let i=0;i<pts.length;i+=2)s.props.push({x:pts[i]-18,y:pts[i+1]-18,w:36,h:36,kind:'crate',drop:['repair','scatter','weapon','seeker','napalm','mortar'][i/2%6],hp:14,broken:false});
 };
 const barrels=(...pts)=>{
  for(let i=0;i<pts.length;i+=2)s.props.push({x:pts[i]-14,y:pts[i+1]-14,w:28,h:28,kind:'crate',feature:'barrel',hp:10,broken:false});
 };
 const pad=(x,y,dir)=>s.pads.push({x,y,dir});
 const link=(x,y,a,b)=>{s.portals.push({x,y,other:1},{x:a,y:b,other:0});};
 const start=(...spots)=>s.starts.push(spots);
 const hazard=(h)=>s.hazards.push(h);
 const setpiece=(x,y,trigger,name,drop)=>s.props.push({x:x-22,y:y-22,w:44,h:44,kind:'crate',feature:'setpiece',trigger,name,drop,hp:42,broken:false});
 // A parked airliner: the model, and only the parts of it that touch the road
 // are solid. Its wings reach over the driver.
 const airliner=(x,y,a,name='')=>{
  landmark('airliner',x,y,0,Airfield.SIZE.length,a,name);
  for(const [X,Y,w,h,high] of Airfield.parked(x,y,a))wall(X,Y,w,h,'jet','',high);
 };
 // Concrete that is not a road. Tyres hold on it as they do on asphalt.
 const apron=(x,y,w,h)=>(s.aprons??=[]).push({x,y,w,h});
 const land=ground(arena);if(land)s.hills.push({kind:'land',x:land.x,y:land.y,w:land.w,h:land.h,land});
 cfg.build({wall,marker,road,landmark,shortcut,bridge,supply,caches,barrels,pad,link,start,hazard,plateau,slope,setpiece,airliner,apron});
 if(land)for(const r of s.roads)if(r.pts.length>4)r.pts=bends(r,s.roads);
 // Low roadside structures are separate from the permanent buildings. Each
 // footprint is also used for shots, rams, navigation and the pause map.
 for(const [visual,x,y,w,h] of breakables[arena]){
  const pump=visual==='pump';
  s.props.push({x,y,w,h,kind:pump?'crate':'gate',feature:pump?'pump':'breakable',
   visual,hp:pump?12:visual==='fence'?24:visual==='sign'?20:38,broken:false});
 }
 if(s.hills.length){
  for(const p of s.props)if(p.bridge===undefined){
   const q=terrainAt(s,p.x+p.w/2,p.y+p.h/2);
   // On a slope a small thing sits into the bank, so no edge hangs in the air.
   p.baseZ=q.z-(rolling(s)&&p.w<60&&p.h<60?Math.hypot(q.gx,q.gy)*Math.max(p.w,p.h)*.4:0);
  }
  // Open water stops cars on the shore and on every deck raised above it.
  for(const p of s.props)if(p.style==='water'){p.baseZ=45;p.height=2000;}
  for(const q of s.pickups)if(q.deck===undefined)q.z=terrainAt(s,q.x,q.y).z;
  for(const p of s.pads)p.z=terrainAt(s,p.x,p.y).z;
  for(const p of s.portals)p.z=terrainAt(s,p.x,p.y).z;
  for(const h of s.hazards)h.baseZ=terrainAt(s,h.x,h.y).z;
 }
 // Known routes also appear as destinations on the paused map.
 const feature=s.hazards.find(h=>h.route);
 if(feature){
  const moving=feature.kind==='tram',jet=feature.kind==='jet';
  // Aim for the middle of the safe draft, including after a turnaround.
  s.attraction={moving:moving||jet,get x(){return moving?feature.cx-197*feature.dir:feature.x;},
   get y(){return feature.y;},title:feature.route,tip:feature.tip,color:feature.color};
 }
 const line=s.starts[round%s.starts.length];
 for(let i=0;i<s.cars.length;i++){
  const c=s.cars[i],[x,y,a]=line[i];
  const tz=s.hills.length?terrainAt(s,x,y).z:0;
  Object.assign(c,{x,y,a,vx:0,vy:0,deck:-1,z:tz,roadZ:tz,grade:0,airVz:0,warp:0});
  if(c.rivalName){c.vx=72*Math.cos(a);c.vy=72*Math.sin(a);}
 }
}
// Authored clear of the roads' main lanes, pickups and starting grids.
// Thin panels give the driver room to go around or smash through them.
const breakables={
 airport:[['sign',-1330,486,120,30],['fence',-520,486,200,30],['barrier',-60,480,65,30],['barrier',480,480,65,30],
  ['store',960,486,160,30],['fence',1560,486,200,30],['pump',3620,-1400,30,30],['pump',3790,-1400,30,30],
  ['sign',-2080,-1070,110,30],['fence',1240,-1060,200,30],['fence',2560,1190,200,30],['sign',3330,-60,110,30],
  ['barrier',-2480,1240,65,30],['fence',-1500,1770,200,30],['fence',960,1770,200,30],['sign',2430,2150,110,30]],
 pier:[['sign',-2460,623,120,30],['fence',-1200,635,190,30],['sign',1240,636,100,30],
  ['fence',2780,635,180,30],['barrier',-1500,1160,65,30],['barrier',-1390,1160,65,30],
  ['sign',680,-850,120,30],['fence',2750,-1560,190,30],['barrier',1620,2780,65,30]],
 fossil:[['fence',2288,693,240,30],['sign',-1688,724,100,30],
  ['bone',2970,762,240,30],['pump',-1550,790,30,30],['store',-1040,1373,150,30],
  ['barrier',-1912,616,65,30],['barrier',-1672,616,65,30],['barrier',4270,602,65,30],
  ['fence',4328,650,200,30],['barrier',-1672,2670,65,30],['barrier',-1648,2622,65,30],
  ['store',280,-1710,150,30],['sign',-1635,1913,100,30],['fence',3500,2124,200,30]],
 drivein:[['screen',1350,774,300,30],['fence',2000,693,220,30],
  ['sign',-1650,618,100,30],['pump',-1670,662,30,30],['store',4580,705,150,30],
  ['barrier',-1850,625,65,30],['barrier',-1752,625,65,30],['barrier',4400,628,65,30],
  ['fence',4560,628,200,30],['barrier',1430,-1272,65,30],['barrier',1550,-1272,65,30],
  ['store',140,-1282,150,30],['barrier',-2700,625,65,30],['sign',-1370,2220,100,30]],
 mall:[['doors',538,754,180,30],['store',1850,694,200,30],
  ['fence',-1632,589,200,30],['pump',1934,810,30,30],['sign',1000,1270,100,30],
  ['barrier',-1850,587,65,30],['barrier',-1720,587,65,30],['barrier',3300,-1100,65,30],
  ['fence',3430,-1100,200,30],['barrier',2924,2970,65,30],['barrier',3176,2970,65,30],
  ['store',1800,-1110,150,30],['fence',3150,1520,200,30],['sign',-1756,1262,100,30]],
 ironworks:[['machine',690,857,180,30],['fence',2050,622,220,30],
  ['sign',-1500,604,160,30],['pump',3280,820,30,30],['machine',-730,1153,180,30],
  ['barrier',-1900,587,65,30],['barrier',-1816,587,65,30],['barrier',4100,587,65,30],
  ['fence',4230,587,200,30],['barrier',-1822,1050,65,30],['barrier',-1548,1050,65,30],
  ['store',100,-982,150,30],['fence',4100,2094,200,30],['sign',900,2852,100,30]],
 suburbs:[['fence',-1350,620,220,30],['fence',120,620,200,30],
  ['sign',2480,618,120,30],['pump',-760,640,30,30],['pump',-690,640,30,30],
  ['store',940,635,160,30],['barrier',1920,608,65,30],['barrier',2040,608,65,30],
  ['fence',-1880,-1080,200,30],['fence',2180,-1220,200,30],['sign',1880,-1230,110,30],
  ['barrier',620,1625,65,30],['barrier',740,1625,65,30],['store',1080,1630,150,30],
  ['fence',-2300,1920,180,30],['sign',1280,2455,110,30]]
};
function park({wall,marker,road,landmark,shortcut,bridge,supply,caches,barrels,pad,link,start,hazard,setpiece}){
 // The bluff road runs around the lake, crosses the gorge and joins the
 // midway. The two barn doors cut across the winding outer routes.
 marker(-2280,-1780,'PINE RIDGE');marker(740,-1670,'BONE QUARRY');marker(3650,-1470,'RAPTOR CAMP');
 marker(-1810,450,'REX GATE');marker(730,440,'FOSSIL FALLS');marker(3460,360,'THE GORGE');
 marker(-1850,2570,'LAKE LODGE');marker(790,2480,'THE MIDWAY');marker(3480,2690,'SPILLWAY');
 road(297,-3000,465,275,465);road(268,1390,465,4600,465);
 road(126,275,465,455,456,628,456,659,681,963,678,1215,682,1390,465);
 road(164,275,465,349,151,1130,151,1290,465);
 road(164,275,465,395,744,1195,744,1390,465);
 road(265,-3000,465,-3000,-2380,-1600,-2380,-700,-1880,1780,-1880,2280,-2380,4580,-2380,4580,3030,4130,3390,2360,3390,1640,2920,-350,2920,-1080,3360,-2990,3360,-2990,465);
 road(236,-3000,-1170,-860,-1170,-410,-720,1910,-720,2470,-1240,4580,-1240);
 road(210,-1760,-2380,-1760,3360);road(220,2140,-2160,2140,3330);
 road(235,-275,465,-275,1710,1800,1710,2070,2000,4590,2000);
 road(228,3390,-2370,3390,3360);road(190,1150,-1840,1150,-720);
 road(200,-3000,1330,-1760,1330,-1150,1660,-275,1660);
 bridge(-1760,-1170,false,'Timber Run');bridge(3390,2000,true,'Canyon Bridge');
 wall(-2720,-2160,670,620,'forest');wall(-1490,-1900,430,410,'stone');
 wall(-2700,-825,685,950,'pine');wall(-1490,-865,584,536,'forest');
 wall(-1285,-213,490,401,'plinth','REX GATE',20);landmark('rex',-982,-12,20,468,1.24,'Fossil Falls');
 wall(-1320,784,499,533,'lodge','RANGER STATION');
 wall(-2600,820,486,306,'camp');wall(-2750,1660,679,1120,'lake','LOON LAKE');
 wall(-1420,1960,622,808,'lodge','LAKE LODGE');wall(-745,2180,232,525,'pine');
 wall(-570,-1485,585,373,'stone');wall(290,-1620,565,594,'quarry');
 wall(1490,-1540,368,488,'quarry');wall(520,-2440,550,237,'pine');
 wall(80,-443,474,324,'forest');wall(923,-470,420,285,'camp');
 road(144,680,-37,2140,-37);
 shortcut(1640,-380,88,686,'lodge','NORTH BARN',false,'rail');
 wall(2490,-2035,598,532,'camp','RAPTOR CAMP');
 wall(3680,-2100,610,510,'forest');wall(3650,-942,460,521,'stone');
 wall(2480,-831,627,946,'stone');wall(3710,-20,596,215,'pine');
 wall(2460,824,576,733,'pine');wall(3750,800,565,793,'stone');
 wall(3540,160,107,96,'quarry');wall(2630,2380,461,676,'lake');
 wall(3710,2460,441,542,'quarry','PUMP HOUSE');wall(2320,2780,132,400,'stone');
 wall(136,1080,590,267,'midway','DINO DASH');wall(1032,951,216,214,'wheel');
 wall(1470,963,360,404,'midway','PRIZE TENT');
 wall(65,2055,395,585,'midway','FUN HOUSE');wall(1160,2040,523,572,'pine');
 wall(735,2220,157,259,'plinth','STAR FLYER',16);landmark('swing',812,2350,16,350,0,'Star Flyer');
 road(140,794,2600,794,3490);
 shortcut(64,3057,1460,88,'midway','MIDWAY',true,'overdrive');
 wall(-550,669,110,474,'forest');wall(1700,603,146,210,'stone');
 landmark('hatchery',-982,-12,20,1000,0,'Hatchery');
 landmark('ribcage',2790,465,0,1000,0,'Bone Run');
 landmark('cascade',2790,115,0,1000,0,'Fossil Falls');
 hazard({kind:'spray',x:2790,y:352,r:103,route:'Bone Run',tip:'Wash off fire and refill boost in the spray.',color:'#6ff5eb'});
 landmark('timber',-733,465,0,490,0,'Fossil Falls');
 // Feet of the entrance arch stand outside the marked roadway.
 for(const y of [229,665])wall(-761,y,56,36,'foot');
 supply('SFBNH',-1620,465,-1495,594,-425,465,-2820,430,-3130,-2140);
 supply('HRBFLS',-2400,-2420,-2930,-1610,-2680,-1170,-3050,-310,-1770,-2140,-1790,-510);
 supply('FMSHBS',-370,-1880,520,-2030,1145,-1500,1920,-2310,1930,-880,1260,-674);
 supply('RHSFNB',2710,-2350,4450,-2130,3440,-1530,2920,-1210,4630,-915,3370,-1920);
 supply('SBFRHR',2180,312,2970,466,3540,620,4370,330,4700,1330,3420,1240);
 supply('HBSFMO',4460,3090,4150,2010,3370,2840,2990,3340,2370,2010,2160,2690);
 supply('RFHBSN',1368,1790,632,2010,1570,2820,715,2930,159,1690,-225,2330);
 supply('BRHSMF',-1760,2130,-2940,2470,-2830,3100,-2100,3380,-949,3180,-1740,2930);
 supply('FRHSB',-1760,1177,-1410,1510,-299,1100,1920,1480,2400,466);
 supply('CJ',2140,-1240,-1760,140);
 supply('DD',-1000,465,3390,-100);
 setpiece(2790,260,'flood','SPILLWAY LOCK','seeker');
 caches(-2508,-1420,-2740,1475,-1690,160,-969,1640,1930,2807,945,1860,4020,-1090,4240,1790,2290,-880,3140,2303,-525,-535,1290,-2160);
 barrels(-1720,380,-1720,550,2120,550,2120,380,410,1730,1960,-1080,3350,550,-2840,-220);
 pad(-885,465,1);pad(-2113,-2400,1);pad(2810,-1250,-1);pad(3930,466,-1);pad(1260,2920,-1);pad(-2310,3350,1);
 link(-3120,3270,4620,-2370);
 hazard({kind:'lightning',x:1150,y:-1350,r:72,period:8.5,phase:0});
 hazard({kind:'lightning',x:3420,y:1050,r:72,period:8.5,phase:2.5});
 hazard({kind:'lightning',x:-1760,y:2100,r:72,period:8.5,phase:5.0});
 start([-1935,465,0],[-260,470,Math.PI],[3250,-1170,Math.PI],[1280,2800,-1.9]);
 start([4340,465,Math.PI],[2770,350,0],[190,-1710,1.57],[-1680,1830,-1.57]);
 start([-1740,2560,-1.57],[-1790,785,1.57],[3840,1990,Math.PI],[320,-1810,1.57]);
}
function lot({wall,marker,road,landmark,shortcut,bridge,supply,caches,barrels,pad,link,start,hazard,setpiece}){
 // One long sunset strip between two fast bypasses. The base of the old
 // screen and three different garages are destructible through-routes.
 marker(-3100,380,'SUNSET MOTEL');marker(-1090,460,'ROCKET FUEL');marker(810,460,'DEAD AIR');
 marker(2470,490,'THE BACK LOT');marker(4670,460,'LAST STOP');
 marker(-2730,-1440,'WESTBOUND');marker(540,-1280,'TRANSMITTER');marker(4050,-1230,'SALT FLATS');
 marker(-2430,2230,'CARAVAN CLUB');marker(1100,2260,'EASTBOUND');marker(4430,2200,'FREIGHT DEPOT');
 road(315,-4090,465,210,465);road(162,210,465,1470,465);road(315,1470,465,5650,465);
 road(345,-4050,465,-4050,-1450,5590,-1450,5590,2520,-4050,2520,-4050,465);
 road(223,-2350,-1490,-2350,2510);road(202,-447,-1500,-447,2500);
 road(236,1730,-1400,1730,2500);road(255,3700,-1560,3700,2490);
 road(200,-3990,-387,-3175,-387,-2730,-115,-1190,-115,-915,-480,-370,-480,1630,-480,2130,-90,3270,-90,3900,-490,5550,-490);
 road(188,-3950,1440,-2720,1440,-2350,1120,-290,1120,1550,1260,2290,1760,5510,1760);
 bridge(-2350,-1450,false,'Channel 87');bridge(3700,2520,false,'Eastbound');
 wall(-3775,-1005,992,336,'motel','SUNSET MOTEL');wall(-3740,-604,520,105,'motel');
 wall(-3720,-191,236,365,'pool','NO VACANCY');wall(-3030,10,197,222,'plinth','',12);
 landmark('motel',-2932,120,12,354,0,'Sunset Motel');
 wall(-3760,871,760,245,'motel','MOONLIGHT INN');wall(-2770,768,146,371,'diner','BURGER BAR');
 wall(-2020,-987,472,579,'depot','AUTO WRECKERS');wall(-1287,-1113,652,516,'yard');
 wall(-2187,66,435,119,'containers');wall(-1533,18,270,216,'diner','ROCKET FUEL');
 wall(-1210,773,660,164,'service','QUICK LUBE');
 wall(-769,-310,184,480,'plinth','',9);landmark('rocket',-676,-95,9,350,0,'Rocket Fuel');
 wall(-1790,734,173,184,'gas','PUMPS');wall(-100,840,127,154,'containers');
 wall(150,-1050,488,345,'radio','87.3 FM');landmark('dish',398,-884,114,366,.45,'Radio Free Valley');
 wall(860,-1114,570,386,'depot','STUDIO B');wall(940,-174,514,185,'containers');
 wall(178,-190,360,161,'diner','POPCORN');wall(449,929,389,112,'containers');
 wall(1990,-981,566,549,'motel','TRAILER PARK');wall(2830,-1050,538,545,'yard');
 wall(1950,104,670,114,'depot','STAGE 3');wall(2980,27,305,153,'service','SCREEN TWO');
 wall(2000,760,372,212,'yard');wall(2790,750,557,222,'containers');
 wall(2000,1184,372,214,'yard');wall(2790,1184,505,182,'containers');
 road(160,1730,1078,3700,1078);
 shortcut(2560,758,62,640,'containers','BACK LOT',false,'overdrive');
 landmark('burger',-1398,125,113,920,0,'Rocket Fuel');
 landmark('saucer',2450,350,188,1000,0,'Invasion');
 hazard({kind:'beam',x:2450,y:350,r:81,route:'Invasion',tip:'Speed east or west through the beam for a jump and Breaker.',color:'#74ffff'});
 wall(3975,-1153,1184,363,'stone');wall(4590,-284,482,348,'radio','LAST STOP');
 landmark('tank',4810,-99,118,306,.6,'Last Stop');
 wall(3980,-277,377,468,'service','GARAGE');wall(4140,779,538,372,'diner','STARLITE');
 wall(4870,870,305,171,'gas');wall(5085,1330,290,185,'containers');
 wall(-3730,1730,745,472,'camp','CARAVAN CLUB');wall(-2750,1680,126,448,'containers');
 wall(-2040,1376,462,434,'yard');wall(-1222,1440,577,393,'camp');
 road(142,-1410,1120,-1410,2520);
 shortcut(-2080,1920,1340,71,'depot','TIRE SHOP',true,'rail');
 wall(-154,1638,262,540,'containers');wall(433,1543,521,497,'depot','ROADSIDE REPAIR');
 wall(1260,1675,208,425,'gas');wall(2150,1973,628,247,'containers');
 wall(2910,1490,489,110,'containers');wall(4020,1345,517,144,'containers');
 wall(4610,1990,685,219,'depot','NIGHT FREIGHT');wall(5010,2740,412,115,'containers');
 wall(896,-1970,767,160,'stone');wall(-3710,2782,780,84,'yard');
 wall(-100,2780,1230,160,'stone');wall(2570,2710,431,109,'stone');
 landmark('gantry',-280,465,0,535,0,'Dead Air');for(const y of [208,692])wall(-300,y,38,30,'foot');
 supply('BRFSRH',-3920,356,-3500,425,-3116,682,-2720,410,-3170,-337,-3980,-1180);
 supply('BRSFMB',-3750,-1460,-2730,-1830,-1720,-1688,-1000,-1330,-3360,25,-2260,-637);
 supply('HSFNBS',-2940,1434,-2080,565,-1650,467,-1260,592,-324,393,54,395);
 supply('RFHSRB',-1275,1158,-2180,1777,-3400,2325,-3780,2580,-2290,2380,-1940,2570);
 supply('SBFRHF',-1280,2360,-315,1910,-347,-816,-829,-1570,647,-1657,1150,-1270);
 supply('NFSHBO',214,-473,880,-365,1610,-1010,2140,-1490,2940,-1350,3840,-1410);
 supply('SFBRRH',4420,-1580,5510,-1400,5580,-770,5180,-460,3740,-597,4180,-463);
 supply('BFLSHN',1820,351,2110,555,2710,398,3280,561,3730,322,4290,532);
 supply('RSBFRH',2630,-268,3350,1360,3750,1270,4790,1320,5378,438,5600,1940);
 supply('RSHFBM',5220,2490,4680,2610,3760,2070,4260,1780,2880,2510,2250,2720);
 supply('BHFRSF',1990,2530,1190,2290,580,2450,290,1877,1680,1340,2110,1590);
 supply('CJ',-447,465,3700,-125);
 supply('DD',1730,100,-2350,350);
 setpiece(400,-680,'empBlast','DISH GENERATOR','rail');
 landmark('billboard',1145,-921,110,360,0,'Studio B Sign');
 caches(-3850,-367,-3296,1620,-2210,2100,-740,2140,-2350,167,-853,620,454,-262,1820,-510,2695,-1052,5190,-700,4450,590,2630,1564,4270,1920,1180,2110);
 barrels(-1560,355,-1560,575,-2000,660,1760,560,3620,560,400,-1380,-447,-1380,4740,1700);
 pad(-3380,464,1);pad(-257,463,1);pad(-928,2530,-1);pad(1478,-1450,1);pad(2990,465,-1);pad(4860,1750,1);
 link(-4110,-1780,5640,2710);
 hazard({kind:'spotlight',x:-1350,y:-480,r:82,orbit:240,speed:.55,phase:0});
 hazard({kind:'spotlight',x:2650,y:1760,r:82,orbit:240,speed:.48,phase:2.1});
 start([-1875,467,0],[-1060,468,0],[2380,498,Math.PI],[1380,-1560,Math.PI]);
 start([4490,465,Math.PI],[3315,460,Math.PI],[260,2420,0],[-1220,-1450,3.14]);
 start([1500,-1450,Math.PI],[160,-1460,Math.PI],[-2700,460,0],[3680,1300,-1.57]);
}
function mall({wall,marker,road,landmark,shortcut,bridge,supply,caches,barrels,pad,link,start,hazard,setpiece}){
 marker(-1590,-1500,'PARKING A');marker(750,-1675,'NORTH ARCADE');marker(3120,-1730,'PARKING B');
 marker(-1500,480,'STAR LANES');marker(777,461,'CLOCK COURT');marker(3180,462,'TRANSIT HALL');
 marker(-1400,2400,'THE RINK');marker(768,2290,'FOOD COURT');marker(3190,2450,'LOADING DOCKS');
 road(235,-2430,465,126,465);road(235,1400,465,4030,465);
 road(134,126,465,566,465,683,334,902,334,1012,465,1400,465);
 road(134,566,465,676,585,914,585,1012,465);
 road(232,-2390,465,-2390,-2150,4030,-2150,4030,3180,-2390,3180,-2390,465);
 road(236,-2390,-1250,3940,-1250);road(209,-2390,2140,3950,2140);
 road(175,-561,-2130,-561,-358,-669,140,-669,852,-561,1405,-561,3200);road(188,2060,-2140,2060,1360,2130,2020,2130,3180);
 road(134,755,-2170,755,334);road(136,765,585,765,2210,345,2480,345,2840,765,3180);
 road(145,765,2210,1137,2480,1137,2840,765,3180);
 road(202,-1420,-2160,-1420,3190);road(218,3080,-2137,3080,3190);
 road(158,-2250,-350,3860,-350);road(183,-2380,1390,3880,1390);
 bridge(-1420,-1250,true,'North Deck');bridge(3080,2140,false,'Loading Ramp');
 wall(-2170,-1925,474,337,'garage','A1');wall(-1140,-1940,359,322,'garage','A2');
 wall(-2190,-891,481,339,'garage','A3');wall(-1150,-899,365,401,'garage','A4');
 wall(-338,-1880,807,349,'arcade','VECTOR CITY');wall(1000,-1940,738,386,'arcade','ARCADE');
 wall(2320,-1970,475,479,'garage','B1');wall(3350,-1890,388,432,'garage','B2');
 wall(2460,-1087,444,175,'garage','B3');wall(2460,-704,444,159,'garage','B3 SOUTH');wall(3360,-963,399,370,'garage','B4');
 road(152,2060,-808,3080,-808);
 shortcut(2190,-1110,86,604,'garage','B EXIT',false,'rail');
 wall(-390,-950,461,344,'record','NIGHT SHIFT');wall(393,-921,152,451,'shop','VHS');
 wall(1060,-952,659,389,'arcade','PIXEL PALACE');
 wall(72,-170,522,155,'shop','SOUND SHOP');wall(948,-107,758,169,'cinema','TICKETS');
 wall(-2150,-151,485,360,'bowling','STAR LANES');landmark('pin',-1870,5,132,248,0,'Star Lanes');
 wall(-1180,-160,368,346,'plinth','',20);landmark('planet',-995,6,20,280,-.49,'Orbit');
 wall(-2080,756,392,413,'arcade','LASER CLUB');wall(-1170,753,408,87,'shop','SNEAKERS');
 wall(-1170,1034,408,160,'record','VINYL');
 road(148,-1420,937,4,937);
 shortcut(-392,654,73,566,'record','RECORDS',false,'overdrive');
 landmark('gallery',-990,465,0,1000,0,'Orbit Gallery');
 landmark('joystick',-1884,962,126,920,0,'Laser Club');
 wall(103,978,329,236,'cinema','REEL 7');wall(1120,952,713,180,'shop','SHOE FIX');
 wall(2310,-122,513,319,'station','PLATFORM 1');wall(3380,-154,372,345,'station','PLATFORM 2');
 wall(2330,853,496,301,'station','BAY 7');wall(3340,800,469,408,'depot','IMPOUND');
 wall(3829,-209,74,390,'containers');
 wall(-2170,1680,587,240,'shop','ICE RENTALS');wall(-1220,1630,400,252,'shop','TAPE SHOP');
 wall(-2100,2460,412,419,'rink','ICE PALACE');wall(-1180,2420,390,459,'rink','ZAMBONI');
 wall(-367,1614,789,303,'food','FOOD COURT');wall(1080,1574,661,319,'food','THE SHAKE');
 wall(-335,2430,459,459,'food','DONUTS');wall(553,2540,405,308,'plinth','',18);
 landmark('cup',755,2690,18,255,.04,'Super Slush');wall(1327,2437,432,382,'food','BBQ');
 wall(2313,1660,472,211,'containers');wall(3367,1655,386,210,'containers');
 wall(2230,2460,521,403,'depot','SORTING');wall(3450,2422,317,427,'containers');
 shortcut(1510,2970,1240,76,'depot','NIGHT SHIFT',true,'mortar');
 landmark('arch',-548,464,0,491,0,'Clock Court');for(const y of [228,665])wall(-571,y,45,35,'foot');
 supply('SFNBHS',-1530,465,-1350,590,-912,333,-302,465,-2270,576,-2310,-729);
 supply('FBRSHM',-2290,-1510,-2170,-1250,-1350,-2080,-164,-2010,675,-2080,1830,-2080);
 supply('BHRFBS',-524,-1440,-1420,-406,-333,-1230,564,-1107,935,-1220,1710,-1070);
 supply('NHSFRB',2120,-1390,2900,-1940,3790,-2120,3420,-1230,2650,-1215,3960,-702);
 supply('RMFRBH',-1860,-393,-815,-360,241,-359,783,-627,1850,-384,2917,-398);
 supply('BFSRFS',2030,335,2540,599,2930,328,3680,517,3950,750,3050,1070);
 supply('SBRHFR',1830,1337,2450,1410,3710,1450,3890,2570,3260,2890,2870,3190);
 supply('BMHSFR',3900,2125,2260,2310,1880,2420,1560,2177,977,3030,437,2550);
 supply('RSFBHO',1410,1430,765,1290,295,1352,27,2122,-452,2720,-916,2170);
 supply('BFLRSB',-1510,2745,-2220,1990,-2030,3080,-1500,1380,-484,1060,-2320,1040);
 supply('CJ',-561,-1700,2060,100);
 supply('DD',-1420,100,3080,100);
 setpiece(-995,220,'arcBurst','ORBIT COIL','cloak');
 landmark('billboard',1369,-1747,142,360,0,'Arcade Sign');
 landmark('clocktower',65,-1705,142,340,0,'Clock Tower');
 caches(-1930,640,-640,-270,170,-681,-1790,-1457,1980,-648,890,-1560,1850,854,-1860,2377,2450,740,3660,310,2660,2350,1280,2880,-12,2310,-1730,1560);
 barrels(-1560,385,-1560,545,-720,465,1980,465,2040,-1300,3150,2240,760,2140,-1820,2060);
 pad(-1250,465,1);pad(250,-1250,1);pad(3040,-1250,-1);pad(3700,465,-1);pad(-1060,2150,-1);pad(1630,1390,-1);
 link(-2470,3210,3950,-2150);
 hazard({kind:'tram',x1:-1850,x2:3350,y:-350,cx:750,dir:1,speed:220,route:'Tram Line',tip:'Follow the light trail behind the tram to earn a Breaker.',color:'#ffce67'});
 start([-1760,465,0],[-270,465,Math.PI],[2980,447,3.14],[895,2270,-1.57]);
 start([3370,-1240,Math.PI],[1660,-1230,0],[-1610,510,0],[1630,2180,Math.PI]);
 start([3010,3100,-1.57],[3040,1410,1.57],[800,-1150,1.57],[-1970,1310,0]);
}
function pier({wall,marker,road,landmark,shortcut,bridge,supply,caches,barrels,pad,link,start,hazard,plateau,slope,setpiece}){
 // The waterfront runs east-west. Three timber piers climb over the water to
 // a raised cross-pier. The water footprints are also collision walls.
 for(const x of [-1510,1490,3240]){
  slope(x,1460,420,340,'y',0,60,'pier');plateau(x,1800,420,650,60,'pier');
 }
 // The cross-pier crests between the west and wheel piers, above the coaster.
 plateau(-3000,2450,1910,380,60,'pier');plateau(1490,2450,3110,380,60,'pier');
 slope(-1090,2450,240,380,'x',60,90,'pier');plateau(-850,2450,2100,380,90,'pier','THE CREST');slope(1250,2450,240,380,'x',90,60,'pier');
 // Arcade Row runs over a hill between its buildings, open to the south.
 slope(-1000,-1760,400,500,'x',0,70);plateau(-600,-1760,1100,500,70,'terrace','ARCADE HILL');slope(500,-1760,380,500,'x',70,0);
 // A terrace with a ramp at each end and a drop on both long sides.
 slope(-980,700,440,360,'x',0,80);plateau(-540,700,900,360,80,'terrace','MIDWAY TERRACE');slope(360,700,440,360,'x',80,0);
 bridge(1150,-550,false,'Arcade Overpass');
 marker(-2350,-1450,'FERRY TERMINAL');marker(200,-1500,'ARCADE ROW');marker(3200,-1450,'COAST ROAD');
 marker(-2200,465,'FERRY GATE');marker(250,465,'MIDWAY DRIVE');marker(3250,465,'PIER ENTRANCE');
 marker(-1300,1970,'WEST PIER');marker(1700,1970,'WHEEL PIER');marker(3450,1970,'EAST PIER');marker(600,2640,'LOWER BOARDWALK');
 road(280,-2700,465,4300,465);
 road(220,-2700,-1450,4300,-1450);
 road(200,-2700,-1450,-2700,1260,4300,1260,4300,-1450);
 road(190,-1300,465,-1300,2640);road(190,1700,465,1700,2640);road(190,3450,465,3450,2640);
 road(190,-2700,-550,4300,-550);
 for(const x of [1150,2180])road(190,x,-1450,x,465);
 road(190,-2700,2640,4300,2640);
 // Avoid a flat water sheet in the simulation. These six rectangular
 // footprints leave the three boardwalks and the lower cross-pier open.
 for(const [x,w] of [[-3000,1490],[-1090,2580],[1910,1330],[3660,940]])wall(x,1460,w,990,'water');
 wall(-3000,2830,7600,570,'water');
 // A pair of breakable ticket shutters blocks the center pier and one
 // approach to the cross-pier. Drivers can reach the same loop on either side.
 shortcut(1490,1940,420,70,'boardwalk','WHEEL PIER TICKETS',true,'rail');
 shortcut(3150,2450,70,380,'boardwalk','EAST PIER LOCK',false,'overdrive');
 // Inland buildings and the wheel's raised foundation sit off the roads.
 wall(-2450,-1270,620,380,'ferry','FERRY TERMINAL');
 wall(-2350,-450,700,430,'ferry','FERRY DEPOT');
 wall(-1580,-1260,550,420,'arcade','ARCADE ROW');
 wall(-915,-1050,430,400,'plinth','MIDWAY ARCADE',16);
 landmark('pierarcade',-700,-850,16,430,0,'Midway Arcade');
 wall(-850,-375,700,350,'arcade','PRIZE HALL');
 wall(180,-1260,800,390,'arcade','BALLROOM');
 wall(1300,-1260,650,380,'ferry','FERRY OFFICE');
 wall(2340,-1260,550,380,'arcade','PHOTO BOOTH');
 wall(3220,-1260,650,380,'arcade','BOARDWALK INN');
 wall(350,-380,600,370,'arcade','TICKET HALL');
 wall(1300,-380,720,370,'ferry','PIER SERVICES');
 wall(2690,-380,500,370,'arcade','COASTAL GIFTS');
 wall(3650,-380,420,370,'ferry','EAST DEPOT');
 wall(2130,890,340,170,'plinth','BLACKWATER WHEEL',16);
 landmark('pierwheel',2300,1050,16,340,0,'Blackwater Wheel');
 // Rides and stalls line the promenade south of Midway Drive.
 wall(-205,775,210,210,'plinth','CAROUSEL',16);landmark('carousel',-100,880,96,250,0,'Carousel');
 wall(2850,800,170,170,'plinth','DROP TOWER',16);landmark('droptower',2935,885,16,640,0,'Drop Tower');
 wall(1330,800,180,180,'plinth','HELTER SKELTER',16);landmark('helter',1420,890,16,340,0,'Helter Skelter');
 wall(-2330,760,560,270,'arcade','DODGEMS');wall(3790,720,320,210,'ferry','BAIT AND TACKLE');
 for(const [x,y,a] of [[-1680,1085,0],[-1540,1085,0],[890,1085,0],[1050,1085,0],[1930,1085,0],[2620,1085,0],[3180,860,-Math.PI/2],[-2490,1085,0]]){
  const w=a<0?96:134,h=a<0?134:96;
  wall(x-w/2,y-h/2,w,h,'plinth','',8);landmark('stall',x,y,8,130,a);
 }
 // Palms in planters carry the festoon lights beside the drive.
 for(const x of [-2200,-1760,-820,-380,60,500,940,1420,1980,2420,3080,3680,4060]){
  wall(x-22,628,44,44,'plinth','',14);landmark('palm',x,650,14,190,x*.37);
 }
 // Nothing drives on the water, so the largest sights stand in it.
 landmark('coaster',200,1955,0,2200,0,'Sea Serpent');
 landmark('beacon',-2250,1960,0,560,0,'Blackwater Light');
 landmark('steamer',2575,1960,0,980,.12,'Belle of Blackwater');
 for(const [x,y,a] of [[-1780,1690,.5],[-2720,2230,2.7],[4010,1730,1.2],[4260,2160,-.5]])landmark('trawler',x,y,0,300,a);
 // A few small inland blocks give the north streets a useful loop.
 wall(-2470,-2130,650,370,'ferry','FERRY PARKING');
 wall(-1480,-2130,680,370,'arcade','NORTH ARCADE');
 wall(-420,-2130,860,370,'arcade','MARQUEE');
 wall(880,-2130,760,370,'ferry','NORTH TERMINAL');
 wall(2090,-2130,730,370,'arcade','GAME HALL');
 wall(3220,-2130,750,370,'ferry','COAST DEPOT');
 supply('HSFBR',-2560,465,-1600,465,-520,465,750,465,2900,465);
 supply('BMHLFO',-2700,-1100,-1300,-650,200,-1450,2010,-650,3450,-1450,4300,-650);
 supply('RSHFBM',-1300,1250,1700,1260,3450,1260,-1300,2320,1700,2300,3450,2300);
 supply('HBSRLO',-2100,2640,-1200,2640,300,2640,1500,2640,2500,2640,3950,2640);
 supply('NHBFRN',-2200,-1450,-1600,-1450,1150,-1450,2180,-1450,2800,-1450,3950,-1450);
 supply('SBHNFR',-2200,-550,-1300,-550,-400,-550,200,-550,2850,-550,3850,-550);
 supply('HNFBSR',-2700,-1850,-1700,-1850,650,-1850,1850,-1850,3050,-1850,4250,-1850);
 supply('BFRHNS',-1000,465,200,465,1600,465,2350,465,3900,465,4300,465);
 supply('NHSRBF',-2650,100,-1300,100,1150,100,2180,100,3450,100,4300,100);
 supply('RB',650,-1450,-1300,150);
 supply('CJ',-700,-1450,3450,2640);
 supply('DD',-1300,925,2180,-550);
 hazard({kind:'crest',x:200,y:2640,r:110,route:'The Crest',tip:'Hit the raised coaster crest at speed for boost and a Breaker.',color:'#5fffe5'});
 caches(-2600,820,-1700,-710,-1080,1130,440,-760,250,880,2560,760,3710,1080,-2300,2640,600,2640,2350,2640);
 barrels(-1580,370,-1580,550,200,370,200,550,3120,370,3120,550,-1300,1680,3450,1680);
 pad(-2100,465,1);pad(-1300,-1450,1);pad(2000,-1450,-1);pad(3500,465,-1);pad(3100,1260,-1);pad(-500,1260,1);pad(500,2640,1);pad(-2100,2640,-1);
 link(-2820,-2200,4380,1240);
 setpiece(1080,850,'arcBurst','MIDWAY GENERATOR','cloak');
 start([-1935,465,0],[-250,465,Math.PI],[3180,-1450,Math.PI],[1700,2490,-1.57]);
 start([4020,465,Math.PI],[1600,465,0],[-1300,-1450,0],[3450,2210,1.57]);
 // Only one car starts on the west pier. A second one there met it head-on, and
 // the deck is so narrow that somebody was in the sea within four seconds.
 start([-1300,2400,-1.57],[-1100,-550,0],[3340,2640,Math.PI],[1700,-1450,0]);
}
// Redeye Airport. Everything north of the terminal is for passengers, and all
// that lies south of it belongs to the planes.
function airport({wall,marker,road,landmark,shortcut,bridge,supply,caches,barrels,pad,link,start,hazard,plateau,slope,setpiece,airliner,apron}){
 marker(-2450,-1950,'CARGO ROW');marker(300,-1950,'LONG STAY');marker(3300,-1950,'HOTEL STRIP');
 marker(-2450,-250,'AIR MAIL');marker(-700,300,'DEPARTURES');marker(1300,300,'TERMINAL C');marker(3350,-250,'CONTROL TOWER');
 marker(-2450,1150,'HANGAR 9');marker(-600,1300,'GATES B1 TO B9');marker(1300,1300,'GATES C1 TO C9');marker(3350,1150,'FUEL FARM');
 marker(-700,2250,'TAXIWAY ALPHA');marker(1300,2800,'RUNWAY 31');marker(-2560,2800,'HOLDING POINT');marker(3560,2800,'RUNWAY 13');
 road(280,-3100,300,4300,300);
 road(220,-3100,-900,4300,-900);road(220,-3100,-1950,4300,-1950);
 road(260,-3100,1980,4300,1980);road(380,-3100,2800,4300,2800);
 for(const x of [-3100,4300])road(220,x,-1950,x,2800);
 for(const x of [-1800,300,2300])road(200,x,-1950,x,2800);
 for(const x of [-2560,3560])road(230,x,1980,x,2800);
 apron(-1700,950,3900,900);apron(-3000,440,1100,1410);apron(2400,440,1800,1410);apron(-3000,-1840,1100,830);
 bridge(300,-900,false,'Cargo Flyover');bridge(2300,300,true,'Arrivals Flyover');
 // The top deck of the long-stay car park is one long jump from the street.
 slope(480,-1660,380,460,'x',0,70);plateau(860,-1660,760,460,70,'terrace','LONG STAY');slope(1620,-1660,380,460,'x',70,0);
 // Bags leave the terminal by two tunnels. So can you. Hangar 9 and the
 // freight shed open the same way.
 shortcut(-1560,570,1710,380,'station','TERMINAL B',true,'overdrive');
 shortcut(450,570,1640,380,'station','TERMINAL C',true,'rail');
 shortcut(-2960,640,1010,400,'depot','HANGAR 9',true,'mortar');
 shortcut(-2950,-1600,1010,360,'depot','FREIGHT 4',true,'cloak');
 wall(-1560,-1770,640,330,'depot','SKY FREIGHT');wall(-1560,-1320,640,230,'service','CUSTOMS');
 wall(-790,-1770,850,320,'garage','CAR HIRE');wall(-790,-1330,380,240,'service','CAB OFFICE');wall(-310,-1330,370,200,'shop','LOST LUGGAGE');
 wall(2550,-1770,730,330,'motel','REDEYE INN');wall(2550,-1320,730,230,'diner','JET LAG DINER');
 wall(3430,-1770,630,300,'gas','AIRSIDE GAS');wall(3430,-1310,630,220,'shop','TRAVEL SHOP');
 wall(-2560,-2420,640,290,'depot','AIR MAIL DEPOT');wall(-1460,-2420,820,290,'depot','BONDED STORE');wall(-160,-2420,760,290,'garage','VALET');
 wall(1040,-2420,820,290,'motel','LAYOVER LODGE');wall(2600,-2420,760,290,'food','CATERING');
 wall(-2900,-690,860,290,'depot','AIR MAIL');wall(-2900,-290,860,260,'garage','CREW ROOM');
 wall(-1560,-690,620,300,'station','ARRIVALS');wall(-1560,-280,620,250,'shop','DUTY FREE');
 wall(-800,-690,340,660,'arcade','TRANSIT LOUNGE');wall(-330,-690,500,660,'food','FOOD HALL');
 wall(440,-690,640,300,'cinema','IN FLIGHT MOVIES');wall(440,-280,640,250,'record','SKY CLUB');
 wall(1220,-690,840,300,'station','RAIL LINK');wall(1220,-280,840,250,'shop','GATE GIFTS');
 wall(2560,-690,440,660,'service','FIRE STATION');wall(3640,-690,460,290,'radio','TOWER RADIO');wall(3640,-280,460,250,'depot','STAFF ONLY');
 wall(3190,-500,260,260,'plinth','CONTROL TOWER',18);landmark('tower',3320,-370,18,760,0,'Control Tower');
 // Four jets wait at their gates, one stands outside its hangar, and an old
 // one never left. The wings pass over a car, the engines do not.
 airliner(-1240,1320,-Math.PI/2,'GATE B2');airliner(-190,1320,-Math.PI/2,'GATE B7');
 airliner(760,1320,-Math.PI/2,'GATE C3');airliner(1810,1320,-Math.PI/2,'GATE C8');
 airliner(-2240,1450,-Math.PI/2,'HANGAR 9');airliner(-560,2360,0,'OLD 31');
 wall(-2980,1330,400,380,'depot','ENGINE SHOP');
 for(const [x,y] of [[3000,760],[3270,760],[3000,1030],[3270,1030]]){wall(x-96,y-96,192,192,'plinth','FUEL FARM',10);landmark('fueltank',x,y,10,200,0,'Fuel Farm');}
 wall(2540,600,260,520,'service','FUEL OFFICE');wall(2540,1330,620,330,'depot','GROUND CREW');
 wall(1330,2290,150,150,'plinth','RADAR',14);landmark('radar',1405,2365,14,330,0,'Radar');
 wall(-1500,3090,600,190,'service','FIRE TRAINING');wall(900,3090,660,190,'depot','SNOW PLOWS');wall(2900,3090,520,190,'depot','RUNWAY STORES');
 supply('HSFBRH',-2700,300,-1330,300,-420,300,1020,300,3000,300,4000,300);
 supply('RBSHOB',-2900,2800,-1200,2800,0,2800,1250,2800,2700,2800,4060,2800);
 // The radar mast stands beside the east road until somebody shoots its winch.
 wall(3930,1455,90,90,'plinth','',12);landmark('mast',3975,1500,12,480,0,'Radar Mast');
 supply('HFSNHM',-2900,1980,-1180,1980,-100,1980,1300,1980,2800,1980,4080,1980);
 supply('BSFRB',-2600,-900,-1330,-900,1560,-900,2800,-900,3850,-900);
 supply('SHNBFR',-2650,-1950,-980,-1950,860,-1950,1560,-1950,3000,-1950,4060,-1950);
 supply('FBHS',-3100,-1420,-3100,-330,-3100,1180,-3100,2420);supply('NBRF',4300,-1420,4300,-330,4300,1180,4300,2420);
 supply('RHBN',-1800,-1420,-1800,-430,-1800,1230,-1800,2400);supply('BSHL',300,-1430,300,-330,300,1400,300,2400);supply('FRBS',2300,-1420,2300,-640,2300,1400,2300,2400);
 supply('RB',1240,-1430,-700,1560);supply('CJ',-2560,2400,3560,2400);supply('DD',-1000,1080,1280,1080);
 caches(-2480,-1760,-860,-1210,2180,-1160,3360,-1180,-1980,-200,3080,-160,-2060,620,120,1090,2480,1220,3420,1600,-1300,2360,2500,2360);
 barrels(-2470,-1110,2500,-1390,-1650,545,2170,1500,3450,880,3450,960,2860,1180,-2480,1780,420,2320);
 pad(-1250,-900,1);pad(1500,-900,1);pad(3500,-1950,-1);pad(-500,-1950,1);pad(3600,300,-1);pad(-2500,300,1);pad(1700,300,-1);pad(700,2690,1);
 link(-3360,-2260,4570,1500);
 setpiece(1080,1690,'arcBurst','GROUND POWER UNIT','cloak');
 hazard({kind:'jet',phase:0,x:0,y:0,route:'Under the Wing',tip:'Drive under a moving wing for boost and a Breaker. Stay out of the jet blast.',color:'#8fd8ff'});
 hazard({kind:'jet',phase:.5,x:0,y:0});
 start([-2100,300,0],[-420,300,Math.PI],[3780,-1950,Math.PI],[300,1650,-1.57]);
 start([3900,300,Math.PI],[1330,300,0],[-1800,-1500,1.57],[2300,1600,-1.57]);
 start([-1800,2350,-1.57],[-1800,900,1.57],[2900,-900,Math.PI],[300,-1500,1.57]);
}
function ironworks({wall,marker,road,landmark,shortcut,bridge,supply,caches,barrels,pad,link,start,hazard,setpiece}){
 marker(-2320,-1600,'SLAG BASIN');marker(800,-1600,'BLAST FURNACE');marker(3450,-1600,'SMOKESTACK ROW');
 marker(-1000,0,'CRUSHER YARD');marker(770,465,'THE FOUNDRY');marker(3450,-340,'GANTRY BAY');
 marker(-2320,1200,'SCRAP PILES');marker(820,1400,'IRON MONUMENT');marker(820,2470,'RAIL SPUR');
 // Orthogonal wide industrial grid + core bypasses around the central blast furnace.
 road(240,-3000,465,200,465);road(240,1340,465,5000,465);
 road(118,200,465,585,465,630,320,910,320,955,465,1340,465);
 road(118,585,465,630,610,910,610,955,465);
 road(134,-350,142,1950,142);road(134,-350,788,1950,788);
 road(240,-3000,-2100,5000,-2100);road(240,-3000,-1100,5000,-1100);
 road(240,-3000,1950,5000,1950);road(240,-3000,3000,5000,3000);
 road(240,-3000,-2100,-3000,3000);road(240,-1650,-2100,-1650,3000);
 road(240,-350,-2100,-350,3000);road(240,1950,-2100,1950,3000);
 road(240,3450,-2100,3450,3000);road(240,5000,-2100,5000,3000);
 bridge(-1650,-1100,true,'Slag Overpass');bridge(3450,1950,false,'Gantry Span');
 // Row A: north industrial strip
 wall(-2810,-1910,970,620,'slag','SLAG BASIN');
 wall(-1460,-1910,460,620,'foundry','FOUNDRY A');wall(-940,-1910,400,620,'scrap');
 wall(-160,-1900,590,600,'scrap');
 wall(520,-1840,560,480,'plinth','BLAST FURNACE',22);landmark('furnace',800,-1600,22,420,0,'Blast Furnace');
 wall(1180,-1900,580,600,'smelter','SMELTER 2');
 wall(2130,-1900,210,600,'scrap');
 wall(2400,-1840,540,480,'plinth','SMOKESTACKS',22);landmark('stacks',2670,-1600,22,420,0,'Smokestacks');
 wall(3000,-1900,270,600,'foundry');
 wall(3640,-1900,560,600,'smelter','SMELTER 4');wall(4270,-1900,380,600,'slag');
 // Row B: central north yards
 wall(-2810,-900,970,500,'foundry','PLANT 1');wall(-2810,-280,970,560,'scrap');
 wall(-1460,-880,920,480,'smelter','FORGE NORTH');
 wall(-1250,-260,500,520,'plinth','CRUSHER YARD',22);landmark('crusher',-1000,0,22,430,0,'Hydraulic Crusher');
 wall(-160,-880,660,540,'foundry','CORE LAB');wall(620,-880,500,540,'scrap');wall(1240,-880,520,540,'smelter');
 wall(2130,-900,210,820,'scrap');
 wall(2400,-620,560,560,'plinth','GANTRY BAY',22);landmark('crane',2680,-340,22,460,.4,'Gantry Crane');
 wall(3640,-900,1160,520,'foundry','GANTRY BAY');wall(3640,-240,1160,520,'scrap');
 // East-west service lanes. A gate spans the lane, with enough room on
 // either side to build up ramming speed. Its braces meet the two yards.
 function bay(x,w,from,to,upper,lower,style,name,sign,reward){
  const mid=x+w/2;
  wall(x,660,w,364,upper,sign);
  wall(x,1376,w,384,lower,upper==='scrap'?'SHRED YARD':'');
  road(160,from,1200,to,1200);
  shortcut(mid-38,1024,76,352,style,name);
  // The pad is the reason to break into the bay.
  supply(reward,mid+198,1200).routeReward=true;
 }
 bay(-2810,970,-3000,-1650,'scrap','foundry','foundry','SHRED BAY','','L');
 wall(-1460,660,920,480,'smelter','MILL 3');wall(-1460,1260,920,500,'slag');
 wall(-160,1040,620,720,'foundry','PRESS HALL');
 wall(580,1160,480,480,'plinth','IRON MONUMENT',22);landmark('monument',820,1400,22,420,0,'Iron Monument');
 wall(1180,1040,580,720,'scrap');
 bay(2140,1120,1950,3450,'smelter','foundry','smelter','MILL BAY','ROLLING MILL','O');
 bay(3640,1160,3450,5000,'slag','scrap','foundry','SLAG BAY','','M');
 // Row D: south rail spur
 wall(-2810,2140,970,560,'foundry','SCRAP GATE');
 wall(-1460,2140,920,670,'scrap');
 wall(-160,2140,860,670,'smelter','RAIL SPUR');wall(860,2140,900,670,'foundry');
 wall(2140,2140,1120,670,'scrap');
 wall(3640,2140,1160,670,'smelter','SLAG DOCK');
 // Supply rows across all districts (including Railgun L and Overdrive O)
 supply('LBFSHN',-2980,-1580,-1500,-2100,250,-2100,1550,-2100,3200,-2100,4650,-2100);
 supply('SRBMHO',-2450,-1100,-850,-1100,300,-1100,1450,-1100,2650,-1100,4250,-1100);
 supply('FNRLBH',-2500,465,-1150,465,-350,1000,-350,1500,1950,980,1950,1500);
 supply('HBSMLR',2100,465,3050,465,3800,465,4650,465,3450,120,3450,-1550);
 supply('ROFHBS',-3000,1200,-3000,2350,-2600,1950,-950,1950,400,1950,1300,1950);
 supply('BFLHMO',-2500,3000,-1050,3000,200,3000,1950,3000,2900,3000,3950,3000);
 supply('SHRFBN',5000,-1550,5000,-350,5000,1150,5000,2450,3450,-700,-1650,1250);
 supply('LRMHSB',-1650,2450,-350,-1550,-350,2450,1950,-1550,1950,2450,3450,950);
 supply('BFNOH',-3000,-350,-3000,150,5000,-1100,5000,1950,5000,465);
 supply('CJ',-350,-1800,3450,1550);
 supply('DD',1950,100,-1650,100);
 setpiece(800,-1310,'slagWave','FURNACE VALVE','juggernaut');
 landmark('celltower',-1000,-640,156,390,0,'Forge Mast');
 caches(-2960,-1820,-1600,1520,-310,-620,1910,-620,3490,-450,4960,-620,-1690,2240,1990,2240,4960,1580,-2960,1620,150,-1100,4400,-2100);
 barrels(-1820,380,-1820,550,2220,380,2220,550,350,1870,1550,1870,-350,-1000,4550,2900);
 pad(-2500,-2100,1);pad(1000,-2100,-1);pad(4100,-2100,-1);pad(-1050,465,1);pad(2700,465,-1);pad(850,3000,1);
 link(-3050,2950,5050,-2150);
 hazard({kind:'slagVent',x:-350,y:1950,r:68,period:7.5,phase:0});
 hazard({kind:'slagVent',x:1950,y:-1100,r:68,period:7.5,phase:1.8});
 hazard({kind:'slagVent',x:-2300,y:1950,r:68,period:7.5,phase:3.2});
 hazard({kind:'slagVent',x:4250,y:3000,r:68,period:7.5,phase:4.4});
 start([-1980,465,0],[-250,465,Math.PI],[2950,-1100,Math.PI],[1200,3000,-1.57]);
 start([4200,465,Math.PI],[2500,465,0],[200,-2100,0],[-1650,1950,0]);
 start([-1650,2600,-1.57],[-1650,1050,1.57],[4200,3000,Math.PI],[450,-1100,0]);
}
function suburbs({wall,marker,road,landmark,shortcut,bridge,supply,caches,barrels,pad,link,start,hazard,setpiece}){
 // Asymmetrical multi-tier neighborhood valley carved out of wooded ridges and ravines.
 marker(-1650,-1350,'ELMWOOD TERRACE');marker(2550,-1500,'HILLCREST OVERLOOK');marker(1620,-1850,'CHAPEL RIDGE');
 marker(-1950,465,'MAPLE STRIP');marker(650,465,'GAS ROW');marker(3150,465,'EAST VALLEY');
 marker(-2050,2250,'CARNIVAL BLUFF');marker(900,1480,'SUNKEN BELTWAY');marker(2950,1480,'STORM RAVINE');
 marker(1850,2480,'CULVERT RUN');
 // The hills are in land.js: Elmwood, the Overlook and Carnival Bluff stand
 // over the valley, with a crest or two on every street between them.
 // Valley roads, clear of compact pads (310,148) & (1230,782) and both bridge spans.
 road(260,-2550,465,240,465);road(260,1290,465,4200,465);
 road(118,240,465,585,465,630,320,910,320,955,465,1290,465);
 road(118,585,465,630,610,910,610,955,465);
 road(118,250,148,1100,148);
 road(118,620,782,1400,782);
 road(250,-2550,1480,4150,1480);
 road(240,-500,2550,3250,2550);
 road(240,-2350,465,-2350,1850);
 road(240,-200,465,-200,2550);
 road(240,1700,465,1700,2550);
 road(240,3200,465,3200,2550);
 road(240,4150,-750,4150,1480);
 road(240,200,-1350,200,465);
 road(240,3650,-980,3650,465);
 // The hill roads up to the three neighborhoods.
 road(240,-1950,-900,-1950,465);road(240,-700,-1350,1350,-1350);road(240,-1380,2350,-200,2350);
 // The neighborhood loops on top.
 road(220,-2450,-1850,-700,-1850,-700,-900,-2450,-900,-2450,-1850);
 road(220,1350,-1950,3750,-1950,3750,-980,1350,-980,1350,-1950);
 road(210,-2600,1850,-1380,1850,-1380,2620,-2600,2620,-2600,1850);
 // Two viaduct bridges with clear ramps both ways and open cross-roads underneath.
 bridge(-200,1480,true,'Beltway Overpass');
 bridge(3200,1480,false,'Ravine Span');
 // Asymmetrical outer ridge/ravine cliffs carving the square bounds into an organic valley.
 wall(-3380,-2580,580,1620,'forest');wall(-3380,-2580,1750,460,'pine');
 wall(4220,-2580,760,1150,'cliff');wall(4350,-1430,630,3150,'forest');
 wall(3450,1750,1530,1630,'cliff','STORM RAVINE');wall(2400,2760,2580,620,'pine');
 wall(-3380,1750,480,1630,'forest');wall(-3380,2950,2750,430,'cliff');
 wall(-1100,2750,1400,630,'forest');
 // Elmwood Terrace suburban houses & yards
 wall(-1690,-1670,480,440,'plinth','ELMWOOD HOUSE',16);landmark('subhouse',-1450,-1450,16,480,0,'Elmwood House');
 wall(-2320,-1620,420,420,'suburb','PORCH LOT');
 wall(-1140,-1620,310,360,'lawn','OAK YARD');
 // Hillcrest Overlook summit landmarks
 wall(2310,-1790,480,480,'plinth','WATER TOWER',16);landmark('watertower',2550,-1550,16,460,0,'Water Tower');
 wall(1520,-1800,380,340,'plinth','CHAPEL RIDGE',16);landmark('steeple',1710,-1630,16,420,0,'Chapel Ridge');
 wall(2950,-1720,450,430,'suburb','CUL-DE-SAC');
 // Carnival Bluff abandoned Ferris wheel
 wall(-2290,2020,480,460,'plinth','CARNIVAL BLUFF',16);landmark('ferris',-2050,2250,16,470,.2,'Carnival Bluff');
 // Valley strip buildings, carefully kept clear of roads, pads & bridge approaches.
 wall(340,940,420,360,'suburb','STAR MART');
 wall(1900,820,420,440,'suburb','MAPLE SHOPS');
 wall(3460,690,480,520,'suburb','EAST GARAGE');
 wall(-1950,690,420,480,'suburb','WEST YARD');
 wall(-1420,860,360,380,'lawn');
 // Leave a continuous westbound exit from the Bus Barn to the overpass.
 wall(350,2000,560,340,'suburb','BELTWAY MOTEL');
 wall(1940,1760,460,520,'suburb','SOUTH BLOCK');
 wall(-1050,-380,540,480,'suburb','CREEK LOT');
 wall(600,-450,460,450,'depot','SERVICE BAY');
 // Three ram-through destructible shutter shortcuts with one-time weapon drops.
 shortcut(-1050,100,282,230,'suburb','SUBURB GARAGE',false,'rail');
 shortcut(1020,1680,480,550,'depot','CULVERT BAY',false,'mortar',{offset:74,label:'BUS BARN'});
 shortcut(1950,-420,1070,460,'suburb','MIDWAY SHED',true,'overdrive',{offset:450,label:'RIDGE STORE',farStyle:'lawn'});
 // Deliberate supply rows, uphill and down.
 supply('SFBNHR',-2200,465,-1450,465,-700,465,650,465,1650,465,2850,465);
 supply('LOMHBS',3600,465,4050,465,4150,100,4150,950,4150,1380,3200,900);
 supply('RFBSHN',-2350,1480,-1650,1480,-950,1480,550,1480,1250,1480,2100,1480);
 supply('HBSMFR',200,2550,950,2550,1700,2550,2550,2550,1700,2050,-200,2350);
 supply('ORHFMN',-2450,-1350,-1950,-1850,-1150,-1850,-700,-1350,-1150,-900,-1950,-900);
 supply('LOMSHR',1350,-1350,1850,-1950,2600,-1950,3550,-1950,3750,-1350,3200,-980);
 supply('BFLSRH',2200,-980,1450,-980,2880,-1180,2550,-1100,1950,-1500,3650,-320);
 supply('HBSFNR',-2600,2220,-2050,2620,-1380,2220,-1750,1850,-2350,1850,-1450,2620);
 supply('FRMBSH',200,-220,200,180,200,-780,680,-1350,-120,-1350,-1950,-320);
 supply('NSBRHF',-2350,1150,-850,2350,1250,180,520,782,980,782,3650,240);
 supply('CJ',-200,90,3200,2200);
 supply('DD',-600,1920,1700,1200);
 setpiece(-2050,1960,'wheel','FERRIS STRUT','overdrive');
 landmark('celltower',3175,-1505,112,420,0,'Hillcrest Relay');
 landmark('billboard',550,1120,112,340,0,'Star Mart Sign');
 landmark('monolith',1260,1985,110,360,0,'Summit Arch');
 landmark('bunker',-1740,930,112,330,0,'West Vault');
 caches(-2480,310,-1200,610,1080,600,2650,600,1150,1620,2550,1620,-2220,-1050,-820,-1050,1520,-1150,3550,-1150,-2450,2460,-1550,2020);
 barrels(-1020,380,-1020,550,620,380,680,380,740,380,2080,550,1620,1640,3120,2460);
 // 6 full-map jump pads (+ 2 from lanes['hillcrest'] = 8 total).
 pad(-1580,465,1);pad(1950,465,1);pad(850,1480,1);pad(2450,2550,-1);pad(-1450,-900,1);pad(2600,-1950,-1);
 // Paired storm drains from the southwest ravine up to the Overlook.
 link(-920,1480,3940,-1480);
 // Route hazard + ridge lightning.
 hazard({kind:'spotlight',x:650,y:1480,r:82,orbit:220,speed:.52,phase:.4,route:'Beltway Sweep',tip:'Slip past the sweeping spotlight across the Sunken Beltway.',color:'#ffe080'});
 hazard({kind:'lightning',x:2550,y:-1250,r:74,period:8.0,phase:0});
 hazard({kind:'lightning',x:-1450,y:-1080,r:72,period:8.5,phase:2.4});
 hazard({kind:'lightning',x:-1750,y:2100,r:72,period:8.5,phase:4.8});
 // Three rotating start grids — starts[0][0] faces east with long clear Maple Strip runway.
 start([-1900,465,0],[1200,465,Math.PI],[2250,1480,Math.PI],[200,2550,0]);
 start([3500,465,Math.PI],[-1400,1480,0],[2600,-1950,Math.PI],[-2050,-1850,0]);
 start([-1950,-900,0],[3650,-1950,Math.PI],[-1380,2620,-1.57],[1700,2350,-1.57]);
}

// The ramps are part of the street. Cars entering from either end climb,
// while cross traffic in the middle remains on the road underneath.
function bridgeUV(p,b){
 return b.vertical?[p.y-b.y,p.x-b.x]:[p.x-b.x,p.y-b.y];
}
function elevation(b,u){
 return clamp((b.reach-Math.abs(u))/(b.reach-b.half),0,1)*b.rise;
}
// Every roof a car can drive under: x and y from, x and y to, and its height.
// Rain and snow stop there. The ramps of a bridge are solid, so only its middle
// span counts, and the old mall is open where its skylight is broken.
const covers=new WeakMap();
function roofs(s){
 const fell=s.night?.sites?.[0]?.fellAt;
 let out=covers.get(s.props);
 if(out)return fell==null?out:out.filter(r=>!r[5]);
 out=[];
 for(const p of s.props)if(p.feature==='shutter')out.push([p.x,p.y,p.x+p.w,p.y+p.h,(p.baseZ||0)+87]);
 for(const b of s.bridges||[])out.push(b.vertical?[b.x-b.r,b.y-b.half,b.x+b.r,b.y+b.half,b.rise-13]:[b.x-b.half,b.y-b.r,b.x+b.half,b.y+b.r,b.rise-13]);
 if((s.arena||'mall')==='mall')out.push([0,0,1540,270,149],[0,438,1540,930,149],[0,270,454,438,149],[1110,270,1540,438,149]);
 // The glass roof of the Orbit Gallery, until somebody drops it.
 if(s.full&&(s.arena||'mall')==='mall')out.push([-1184,292,-796,638,200,true]);
 covers.set(s.props,out);return roofs(s);
}
const sheltered=(s,x,y,z)=>roofs(s).some(r=>x>r[0]&&y>r[1]&&x<r[2]&&y<r[3]&&z<r[4]);
// Ground that rolls: heights on a grid, made by tools/build95-land.cjs. Each
// cell is two flat triangles, cut from its first corner to its last, and the
// drawn surface uses the same two, so nothing floats or sinks. The slope runs
// smoothly from corner to corner, so a car does not rock over the grid.
const grounds=new Map();
// Subdivide each row and column using a cubic B-spline. Keep the ends
// of level stretches fixed so pads and bridge abutments stay flat.
function refine(z,nx,ny){
 const w=nx*2-1,h=ny*2-1,out=new Float32Array(w*h);
 function fill(start,step,n){
  let prev=0;
  for(let j=0,k=start;j<n;j++,k+=2*step){
   const a=out[k],next=j+1<n?out[k+2*step]-a:0;
   if(prev&&next)out[k]+=(next-prev)/8;
   if(j+1<n){
    // Ease the midpoint towards the level end of a transition.
    const startFlat=prev===0,endFlat=j+2===n||out[k+4*step]===out[k+2*step];
    out[k+step]=a+next*(startFlat===endFlat?.5:startFlat?.375:.625);
   }
   prev=next;
  }
 }
 for(let j=0;j<ny;j++){
  for(let i=0;i<nx;i++)out[2*j*w+i*2]=z[j*nx+i];
  fill(2*j*w,1,nx);
 }
 for(let i=0;i<w;i++)fill(i,w,ny);
 return out;
}
function ground(arena){
 if(grounds.has(arena))return grounds.get(arena);
 const q=Land?.[arena];let land=null;
 if(q){
  const raw=atob(q.data),z0=new Float32Array(q.nx*q.ny);
  for(let i=0;i<z0.length;i++)z0[i]=(raw.charCodeAt(2*i)+256*raw.charCodeAt(2*i+1))*q.unit;
  const nx=q.nx*2-1,ny=q.ny*2-1,cell=q.cell/2,z=refine(z0,q.nx,q.ny);
  // Keep the original five metres on either side for measuring slopes.
  const gx=new Float32Array(nx*ny),gy=new Float32Array(nx*ny);
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
   const k=j*nx+i,l=k-Math.min(i,2),r=k+Math.min(nx-1-i,2),t=k-nx*Math.min(j,2),b=k+nx*Math.min(ny-1-j,2);
   gx[k]=(z[r]-z[l])/(cell*(r-l));gy[k]=(z[b]-z[t])/(cell*(b-t)/nx);
  }
  land={x:q.x,y:q.y,w:(nx-1)*cell,h:(ny-1)*cell,cell,nx,ny,z,gx,gy};
 }
 grounds.set(arena,land);return land;
}
function landHeight(q,x,y){
 const u=(x-q.x)/q.cell,v=(y-q.y)/q.cell,i=Math.min(q.nx-2,Math.floor(u)),j=Math.min(q.ny-2,Math.floor(v)),a=u-i,b=v-j,k=j*q.nx+i,z=q.z;
 return a>b?z[k]+a*(z[k+1]-z[k])+b*(z[k+q.nx+1]-z[k+1]):z[k]+b*(z[k+q.nx]-z[k])+a*(z[k+q.nx+1]-z[k+q.nx]);
}
function landSlope(q,f,x,y){
 const u=(x-q.x)/q.cell,v=(y-q.y)/q.cell,i=Math.min(q.nx-2,Math.floor(u)),j=Math.min(q.ny-2,Math.floor(v)),a=u-i,b=v-j,k=j*q.nx+i;
 return (f[k]*(1-a)+f[k+1]*a)*(1-b)+(f[k+q.nx]*(1-a)+f[k+q.nx+1]*a)*b;
}
// Collision checks need the height many times per step. Only the suspension
// needs the slope and the hill record.
function terrainAt(s,x,y){return sampleGround(s,x,y,true);}
function groundZ(s,x,y){return sampleGround(s,x,y,false);}
function sampleGround(s,x,y,full){
 if(!s.hills?.length)return full?{z:0,gx:0,gy:0,hill:null}:0;
 let bestZ=0,bestGx=0,bestGy=0,bestHill=null;
 for(const h of s.hills){
  if(x<h.x||x>h.x+h.w||y<h.y||y>h.y+h.h)continue;
  let z=0,gx=0,gy=0;
  if(h.kind==='land'){
   z=landHeight(h.land,x,y);
   if(full){gx=landSlope(h.land,h.land.gx,x,y);gy=landSlope(h.land,h.land.gy,x,y);}
  }
  else if(h.kind==='plateau'){z=h.z;}
  else if(h.kind==='slope'){
   const t=clamp(h.axis==='x'?(x-h.x)/h.w:(y-h.y)/h.h,0,1);
   z=h.z0+(h.z1-h.z0)*t;
   gx=h.axis==='x'?(h.z1-h.z0)/h.w:0;
   gy=h.axis==='y'?(h.z1-h.z0)/h.h:0;
  }
  if(z>bestZ||(z===bestZ&&h.kind==='slope'&&bestHill?.kind!=='slope')){
   bestZ=z;bestGx=gx;bestGy=gy;bestHill=h;
  }
 }
 return full?{z:bestZ,gx:bestGx,gy:bestGy,hill:bestHill}:bestZ;
}
function roadHeight(s,c,ox,oy,dt=1/60){
 if(c.flight)return;
 if(c.deck<0)for(let i=0;i<s.bridges.length;i++){
  const b=s.bridges[i],[u,v]=bridgeUV(c,b);
  if(Math.abs(v)>b.r-21||Math.abs(u)>b.reach+24)continue;
  const old=(b.vertical?oy-b.y:ox-b.x);
  if(Math.abs(old)>=b.reach+19&&Math.abs(u)<b.reach+19&&Math.sign(u)===Math.sign(old)){
   c.deck=i;break;
  }
 }
 if(c.deck>=0){
  const b=s.bridges[c.deck],[u,v]=bridgeUV(c,b);
  if(Math.abs(u)>b.reach+24){
   c.deck=-1;
   const tz=s.hills?.length?terrainAt(s,c.x,c.y).z:0;
   c.z=c.roadZ=tz;c.grade=0;return;
  }
  const side=clamp(v,21-b.r,b.r-21);
  if(side!==v){
   if(b.vertical){c.x=b.x+side;c.vx*=-.18;}
   else{c.y=b.y+side;c.vy*=-.18;}
  }
  c.z=c.roadZ=elevation(b,u);c.airVz=0;
  c.grade=c.z>0&&c.z<b.rise?-Math.sign(u)*b.rise/(b.reach-b.half)*(b.vertical?Math.sin(c.a):Math.cos(c.a)):0;
  return;
 }
 if(!s.hills?.length)return;
 const prev=terrainAt(s,ox,oy);
 let curr=terrainAt(s,c.x,c.y);
 if(rolling(s)){rideLand(s,c,prev,curr,dt);return;}
 if(curr.z>(c.z||0)+22){
  const tx=terrainAt(s,c.x,oy).z<=(c.z||0)+22;
  const ty=terrainAt(s,ox,c.y).z<=(c.z||0)+22;
  if(tx&&!ty){c.y=oy;c.vy*=-.22;curr=terrainAt(s,c.x,c.y);}
  else if(ty&&!tx){c.x=ox;c.vx*=-.22;curr=terrainAt(s,c.x,c.y);}
  else{c.x=ox;c.y=oy;c.vx*=-.22;c.vy*=-.22;curr=prev;}
 }
 if((c.airVz||0)!==0||(c.z||0)>curr.z+12){
  if(!(c.airVz)){
   c.airVz=Math.max(45,(prev.gx*c.vx+prev.gy*c.vy)*.45);
   if(prev.z-curr.z>20)s.events.push({type:'launch',car:c.id,x:c.x,y:c.y});
  }
  c.airVz-=520*dt;
  c.z=(c.z||0)+c.airVz*dt;
  c.roadZ=curr.z;c.grade=0;
  if(c.z<=curr.z){
   const impactVz=c.airVz;
   c.z=c.roadZ=curr.z;c.airVz=0;
   if(impactVz<-160)s.events.push({type:'land',car:c.id,x:c.x,y:c.y});
   if(impactVz<-245)c.bigAir=true;
  }
 }else{
  c.z=c.roadZ=curr.z;
  c.grade=curr.gx*Math.cos(c.a)+curr.gy*Math.sin(c.a);
  if(c.hp>0){c.vx-=curr.gx*165*dt;c.vy-=curr.gy*165*dt;}
 }
}
// Real hills. The wheels stay on the ground until it falls away faster than
// the car can, which takes speed and a crest. Rolling down pays back what the
// climb cost, along the way the wheels point.
const FALL=300,PULL=300;
const rolling=s=>s.hills?.[0]?.kind==='land';
function rideLand(s,c,prev,curr,dt){
 const z=c.z||0,rise=prev.gx*c.vx+prev.gy*c.vy;
 if((c.airVz||0)!==0||z>curr.z+14){
  if(!c.airVz)c.airVz=Math.min(0,rise)||-1e-3;
  c.air=(c.air||0)+dt;
  c.airVz-=(c.leap?FALL:520)*dt;c.z=z+c.airVz*dt;c.roadZ=curr.z;c.grade=0;
  if(c.z<=curr.z&&c.leap&&c.air<.12)c.z=curr.z;
  else if(c.z<=curr.z){
   // How hard it lands depends on the slope that meets it.
   const fall=c.airVz,hit=fall-(curr.gx*c.vx+curr.gy*c.vy),long=c.air;
   if(c.leap?long>.75&&hit<-120:fall<-245)c.bigAir=true;
   c.z=curr.z;c.airVz=0;c.air=0;delete c.leap;
   if(hit<-70||long>.3)s.events.push({type:'land',car:c.id,x:c.x,y:c.y,force:Math.max(0,Math.min(1,(-hit-60)/220))});
  }
  return;
 }
 const speed=Math.hypot(c.vx,c.vy);
 if(speed>210&&c.hp>0){
  // Where would the car be a moment from now if it left the road here?
  const over=t=>prev.z+rise*t-FALL*.5*t*t-terrainAt(s,c.x+c.vx*t,c.y+c.vy*t).z;
  if(over(.14)>1.1&&over(.3)>5){
   c.airVz=rise||1e-3;c.air=0;c.leap=true;c.z=Math.max(curr.z,z+rise*dt);c.roadZ=curr.z;
   if(over(.45)>11)s.events.push({type:'launch',car:c.id,x:c.x,y:c.y});
   return;
  }
 }
 c.z=c.roadZ=curr.z;c.air=0;
 const ux=Math.cos(c.a),uy=Math.sin(c.a);
 c.grade=curr.gx*ux+curr.gy*uy;
 // Tyres hold a parked car, and most of a slope that runs across it.
 if(c.hp>0&&speed>14){const along=c.grade*PULL*dt;c.vx-=ux*along;c.vy-=uy*along;}
}
// Does the ground come up between two points? Heights are at the bumper.
function crest(s,x,y,z,u,v,w,lift=20){
 if(!rolling(s))return false;
 const n=Math.ceil(Math.hypot(u-x,v-y)/40);
 for(let i=1;i<n;i++){const t=i/n;if(groundZ(s,x+(u-x)*t,y+(v-y)*t)>z+(w-z)*t+lift)return true;}
 return false;
}
// How far something sits above the ground right under it, so that two cars on
// one slope count as level with each other.
const above=(s,q)=>(q.z||0)-(q.deck>=0?0:groundZ(s,q.x,q.y));
const apart=(s,a,b)=>rolling(s)?Math.abs(above(s,a)-above(s,b)):Math.abs((a.z||0)-(b.z||0));
// Rounds fired along a grade follow the deck. A round fired sideways
// can leave the railing and descend, without hitting a car underneath it.
function trackShot(s,q,ox,oy){
 if(!(q.deck>=0)&&!q.z)for(let i=0;i<s.bridges.length;i++){
  const b=s.bridges[i],[u,v]=bridgeUV(q,b),old=(b.vertical?oy-b.y:ox-b.x);
  if(Math.abs(v)<=b.r&&Math.abs(old)>=b.reach+3&&Math.abs(u)<b.reach+3){
   q.deck=i;break;
  }
 }
 if(q.deck>=0){
  const b=s.bridges[q.deck],[u,v]=bridgeUV(q,b);
  if(Math.abs(u)>b.reach+3||Math.abs(v)>b.r){delete q.deck;return;}
  q.z=elevation(b,u);
  return;
 }
 if(!s.hills?.length)return;
 const tz=groundZ(s,q.x,q.y),oz=groundZ(s,ox,oy),qz=q.z||0;
 if(rolling(s)){if(q.lob)q.z=tz;else if(tz>qz+18){q.z=tz;q.life=0;q.dug=true;}return;}
 if(tz>qz+24){q.life=0;return;}
 if(Math.abs(tz-oz)<=22&&Math.abs(qz-oz)<=18)q.z=tz;
}
function linkRide(s,c){
 if(c.hp<=0||c.flight||c.deck>=0||c.warp>s.time)return;
 for(const p of s.portals){
  if(Math.abs((c.z||0)-(p.z||0))>24)continue;
  if(Math.abs(p.x-c.x)>48||Math.hypot(p.x-c.x,p.y-c.y)>48)continue;
  const to=s.portals[p.other];
  const angle=Math.atan2(465-to.y,770-to.x),speed=Math.max(165,Math.hypot(c.vx,c.vy));
  c.a=angle;c.vx=speed*Math.cos(angle);c.vy=speed*Math.sin(angle);
  c.x=to.x+Math.cos(angle)*58;c.y=to.y+Math.sin(angle)*58;c.warp=s.time+1.6;
  const tz=s.hills?.length?terrainAt(s,c.x,c.y).z:0;
  c.z=c.roadZ=tz;c.airVz=0;
  c.stuck=0;c.way=null;c.exit=null;c.tow=null;c.windup=null;
  s.events.push({type:'transfer',car:c.id,x:c.x,y:c.y});
  return;
 }
}
function district(s,x,y){
 let best=Infinity,name=s.mapName;
 for(const q of s.districts){
  const d=(q.x-x)**2+(q.y-y)**2;
  if(d<best){best=d;name=q.name;}
 }
 return name;
}
// A short-range visibility query for the driving graph. Gates and crates
// are intentional shortcuts. Test a clearance box against the whole line.
function passable(s,a,b,r=31){
 const dx=b.x-a.x,dy=b.y-a.y,hasHills=!!s.hills?.length&&!rolling(s);
 if(hasHills){
  const len=Math.hypot(dx,dy),steps=Math.max(1,Math.ceil(len/45));
  let prevZ=terrainAt(s,a.x,a.y).z;
  for(let k=1;k<=steps;k++){
   const t=k/steps,z=terrainAt(s,a.x+dx*t,a.y+dy*t).z;
   if(Math.abs(z-prevZ)>22)return false;
   prevZ=z;
  }
 }
 for(const p of grid(s).obstacles){
  if(a.deck===p.bridge&&a.deck>=0)continue;
  const l=p.x-r,t=p.y-r,u=p.x+p.w+r,v=p.y+p.h+r;
  if((a.x<=l&&b.x<=l)||(a.x>=u&&b.x>=u)||(a.y<=t&&b.y<=t)||(a.y>=v&&b.y>=v))continue;
  let lo=0,hi=1;
  if(dx){lo=Math.max(lo,((dx>0?l:u)-a.x)/dx);hi=Math.min(hi,((dx>0?u:l)-a.x)/dx);}
  if(dy){lo=Math.max(lo,((dy>0?t:v)-a.y)/dy);hi=Math.min(hi,((dy>0?v:t)-a.y)/dy);}
  if(lo>=hi)continue;
  // A long route can climb several grades before it reaches this wall.
  const mid=(lo+hi)*.5;
  if(hasHills&&Math.abs((p.baseZ||0)-terrainAt(s,a.x+dx*mid,a.y+dy*mid).z)>60)continue;
  return false;
 }
 return true;
}
// One local grid per bout, independent of screen resolution and camera.
// Use a sparse set of blocked cells, then smooth the path with line of sight.
const grids=new WeakMap();
function grid(s){
 let g=grids.get(s);if(g)return g;
 const {left,top,width,height}=s.bounds,step=70;
 const cols=Math.floor(width/step),rows=Math.floor(height/step),n=cols*rows;
 const ox=left+(width-(cols-1)*step)/2,oy=top+(height-(rows-1)*step)/2;
 const pos=i=>({x:ox+i%cols*step,y:oy+Math.floor(i/cols)*step});
 // Rolling ground can be driven anywhere, so only walls close it.
 const hasHills=!!s.hills?.length&&!rolling(s);
 const zGrid=hasHills?new Float32Array(n):null;
 if(hasHills)for(let i=0;i<n;i++){const pt=pos(i);zGrid[i]=terrainAt(s,pt.x,pt.y).z;}
 const obstacles=s.props.filter(p=>p.kind==='wall'||p.kind==='fountain');
 const open=new Uint8Array(n);open.fill(1);
 for(const p of obstacles){
  const l=Math.max(0,Math.ceil((p.x-43-ox)/step)),r=Math.min(cols-1,Math.floor((p.x+p.w+43-ox)/step));
  const t=Math.max(0,Math.ceil((p.y-43-oy)/step)),b=Math.min(rows-1,Math.floor((p.y+p.h+43-oy)/step));
  if(!hasHills)for(let y=t;y<=b;y++)open.fill(0,y*cols+l,y*cols+r+1);
  else for(let y=t;y<=b;y++)for(let x=l;x<=r;x++){
   const k=y*cols+x;
   if(Math.abs(zGrid[k]-(p.baseZ||0))<=45)open[k]=0;
  }
 }
 const nearest=p=>{
  const x=clamp(Math.round((p.x-ox)/step),0,cols-1),y=clamp(Math.round((p.y-oy)/step),0,rows-1);
  if(open[x+y*cols])return x+y*cols;
  let result=-1,d=Infinity;
  for(let j=Math.max(0,y-4);j<=Math.min(rows-1,y+4);j++)for(let i=Math.max(0,x-4);i<=Math.min(cols-1,x+4);i++){
   const k=j*cols+i;
   if(!open[k])continue;
   const v=pos(k),cost=(v.x-p.x)**2+(v.y-p.y)**2;
   if(cost<d&&passable(s,p,v,17)){d=cost;result=k;}
  }
  return result;
 };
 const links=new Map(),hops=[];
 g={open,zGrid,obstacles,cols,rows,n,pos,nearest,links,hops,cost:new Float64Array(n),previous:new Int32Array(n),closed:new Uint8Array(n)};
 grids.set(s,g);
 function connect(a,b,travel,portal){
  const from=nearest(a),to=nearest(b);
  if(from<0||to<0)return;
  const edge={from,to,a,b,travel,portal};
  links.set(from,edge);
  if(portal)hops.push(edge);
 }
 for(const [index,b] of s.bridges.entries()){
  const end=d=>({x:b.x+(b.vertical?0:d*(b.reach+120)),y:b.y+(b.vertical?d*(b.reach+120):0)});
  for(const d of [-1,1])connect({...end(-d),approach:index},{...end(d),crossing:index},(2*b.reach+215)/step,false);
 }
 for(const q of s.portals){
  const dest=s.portals[q.other];
  connect({x:q.x,y:q.y,entrance:true},{x:dest.x,y:dest.y,transfer:true},4.6,true);
 }
 return g;
}
function path(s,from,to){
 if(to.deck>=0){
  if(from.deck===to.deck)return [to];
  const b=s.bridges[to.deck];
  let best=null,bestCost=Infinity;
  for(const side of [-1,1]){
   const u=side*(b.reach+120);
   const entry={x:b.x+(b.vertical?0:u),y:b.y+(b.vertical?u:0),approach:to.deck};
   const road=path(s,from,entry);
   if(!road.length)continue;
   let cost=0,a=from;
   for(const q of road){cost+=q.transfer?320:Math.hypot(q.x-a.x,q.y-a.y);a=q;}
   cost+=Math.hypot(a.x-to.x,a.y-to.y);
   if(cost<bestCost){bestCost=cost;best=road;}
  }
  return best?[...best,to]:[];
 }
 const direct=Math.hypot(from.x-to.x,from.y-to.y);
 const canWarp=!(from.warp>s.time)&&s.portals.some(q=>{
  const end=s.portals[q.other];
  return Math.hypot(from.x-q.x,from.y-q.y)+Math.hypot(end.x-to.x,end.y-to.y)+180<direct;
 });
 if(!canWarp&&passable(s,from,to,30))return [to];
 const {open,zGrid,cols,rows,pos,nearest,links,hops,cost,previous,closed}=grid(s);
 const source=nearest(from),goal=nearest(to);
 if(source<0||goal<0)return [];
 // Lower bound includes the paired shortcut when it could save a trip.
 const metric=(i,j)=>{
  const a=Math.abs(i%cols-j%cols),b=Math.abs(Math.floor(i/cols)-Math.floor(j/cols));
  return Math.max(a,b)+.4142*Math.min(a,b);
 };
 const estimate=i=>{
  let d=metric(i,goal);
  if(canWarp)for(const e of hops)d=Math.min(d,metric(i,e.from)+e.travel+metric(e.to,goal));
  return d;
 };
 cost.fill(Infinity);closed.fill(0);cost[source]=0;
 const heap=[];
 const add=(i,priority)=>{
  let k=heap.length;
  while(k){
   const j=(k-1)>>1;
   if(heap[j].priority<=priority)break;
   heap[k]=heap[j];k=j;
  }
  heap[k]={i,priority};
 };
 add(source,0);
 while(heap.length){
  const i=heap[0].i,last=heap.pop();
  if(heap.length){
   let a=0;
   for(;;){
    let b=a*2+1;if(b>=heap.length)break;
    if(b+1<heap.length&&heap[b+1].priority<heap[b].priority)b++;
    if(heap[b].priority>=last.priority)break;
    heap[a]=heap[b];a=b;
   }
   heap[a]=last;
  }
  if(closed[i])continue;
  if(i===goal)break;
  closed[i]=1;
  const edge=links.get(i);
  if(edge&&(!edge.portal||canWarp)&&cost[i]+edge.travel<cost[edge.to]){
   cost[edge.to]=cost[i]+edge.travel;previous[edge.to]=i;
   add(edge.to,cost[edge.to]+estimate(edge.to));
  }
  const x=i%cols,y=Math.floor(i/cols);
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
   const u=x+dx,v=y+dy,j=i+dy*cols+dx;
   if(u<0||u>=cols||v<0||v>=rows||!open[j]||closed[j])continue;
   if(dx&&dy&&(!open[i+dx]||!open[i+dy*cols]))continue;
   if(zGrid){
    if(Math.abs(zGrid[j]-zGrid[i])>22)continue;
    if(dx&&dy&&(Math.abs(zGrid[i+dx]-zGrid[i])>22||Math.abs(zGrid[i+dy*cols]-zGrid[i])>22))continue;
   }
   const d=cost[i]+(dx&&dy?Math.SQRT2:1);
   if(d>=cost[j])continue;
   cost[j]=d;previous[j]=i;
   add(j,d+estimate(j));
  }
 }
 if(!Number.isFinite(cost[goal]))return [];
 // Smooth each road section independently. Never cut a corner past
 // a bridge entrance or draw a straight road through a transfer.
 const raw=[to];
 for(let i=goal;i!==source;i=previous[i]){
  const e=links.get(previous[i]);
  if(e?.to===i)raw.push(e.b,e.a);
  else raw.push(pos(i));
 }
 raw.push(pos(source));
 const way=[];
 let start=from;
 while(raw.length){
  let k=raw.length-1;
  while(k>0&&raw[k].approach===undefined&&!raw[k].entrance)k--;
  while(k<raw.length-1&&!passable(s,start,raw[k],way.length?29:18.5))k++;
  start=raw[k];way.push(start);raw.length=k;
  if((start.approach!==undefined||start.entrance)&&raw.length){
   start=raw.pop();way.push(start);
  }
 }
 return way;
}
function route(s,c,target){
 // No last-second U-turn on the elevated stretch. Take the nearest
 // sensible exit, then rejoin the lower street network.
 if(c.deck>=0){
  const b=s.bridges[c.deck],dir=(b.vertical?Math.sin(c.a):Math.cos(c.a))>0?1:-1;
  return {x:b.x+(b.vertical?0:dir*(b.reach+105)),y:b.y+(b.vertical?dir*(b.reach+105):0)};
 }
 if(c.way?.approach!==undefined&&c.wayId===target.id&&s.time<c.routeUntil+.55){
  const b=s.bridges[c.way.approach],[u,v]=bridgeUV(c,b);
  if(Math.abs(u)<b.reach+186&&Math.abs(v)<80)return {x:b.x,y:b.y};
 }
 if(c.way&&c.wayId===target.id&&s.time<c.routeUntil&&Math.hypot(c.way.x-c.x,c.way.y-c.y)>65)return c.way;
 if(!(target.deck>=0)&&Math.hypot(c.x-target.x,c.y-target.y)<3000&&passable(s,c,target,22)){c.way=null;return target;}
 const via=path(s,c,target);
 if(!via.length){c.way=null;return target;}
 const p=via.find(q=>Math.hypot(c.x-q.x,c.y-q.y)>47)||via[0];
 c.way={x:p.x,y:p.y,approach:p.approach};c.wayId=target.id;c.routeUntil=s.time+.42;
 return c.way;
}
return {setup,layouts,roofs,sheltered,terrainAt,heightOf:landHeight,rolling,crest,above,apart,roadHeight,trackShot,linkRide,district,path,route,passable,boxDistance,bridgeUV,elevation};
});
