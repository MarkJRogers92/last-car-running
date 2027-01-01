(function(root, factory){const node=typeof module==='object',api=factory(node?require('./arenas.js'):root.LCRArenas,node?require('./shows.js'):root.LCRShows,node?require('./signal.js'):root.LCRSignal,node?require('./collapse.js'):root.LCRCollapse,
 node?{LCRDynamics:require('./dynamics.js'),LCRAirwaves:require('./airwaves.js'),LCRRace:require('./race.js'),LCRTraffic:require('./traffic.js'),LCRPanels:require('./panel-damage.js')}:root);if(typeof module==='object')module.exports=api;else root.Wreck=api;})(typeof globalThis==='undefined'?this:globalThis, function(Arenas,Shows,Signal,Collapse,ext){
'use strict';
const Dynamics=ext.LCRDynamics;
const Impact=typeof module==='object'?require('./impact.js'):globalThis.LCRImpact,Airfield=typeof module==='object'?require('./airfield.js'):globalThis.LCRAirfield;
const WIDTH=1540,HEIGHT=930,TAU=2*Math.PI,HAIRPIN=1.92,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),gap=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b)),dir=a=>[Math.cos(a),Math.sin(a)];
const block={left:0,top:0,right:WIDTH,bottom:HEIGHT,width:WIDTH,height:HEIGHT};
const bounds=s=>s.bounds||block, advanced=s=>!!(s.chapter||s.full||s.arena==='pier'||s.arena==='airport');
const floorAt=(s,x,y)=>s.hills?.length?Arenas.terrainAt(s,x,y).z:0;
// Height between two things. On rolling ground it is measured from the ground
// under each, so a slope never puts neighbours out of each other's reach.
const apart=(s,a,b)=>s.full&&Arenas.apart?Arenas.apart(s,a,b):Math.abs((a.z||0)-(b.z||0));
const onDeck=(c,p)=>c.deck>=0&&c.deck===p.bridge;
const sameStreet=(a,b)=>a.deck===b.deck||Math.abs((a.roadZ||0)-(b.roadZ||0))<18;
const allies=(s,a,b)=>!!s.convoy&&ext.LCRTraffic.allied(s,a,b);
const protectedCar=(s,c)=>(s.convoy||s.race)&&c.safeUntil>s.time;
const inAir=c=>c.flight>0||c.airVz>0||(c.z||0)-(c.roadZ||0)>14;
const hopGround=(c,air=inAir(c))=>!air&&!(c.deck>=0);
// The same interlock drives the controls and the hints. Movement and hopping still work.
const attackLock=(s,c)=>protectedCar(s,c)?'protected':s.race&&!ext.LCRRace.weaponsOpen(s)?'gate':'';
const immune=(s,c,owner)=>allies(s,c.id,owner)||protectedCar(s,c);
const isHuman=(s,id)=>s.humans?s.humans.includes(id):id===0;
const nextEid=s=>(s.nextEventId=(s.nextEventId||0)+1);
const pushEvent=(s,ev)=>{s.events.push(s.humans?{...ev,eid:nextEid(s)}:ev);};
const GARAGE=[
 {name:'Tape Deck',shape:'COUPE',color:'#e15568',accent:'#6bf9f3',turn:3.65,max:355,mass:.78,hp:110,acc:530,special:'Sidecut',desc:'Highest top speed. Snap sideways to dodge a hit.'},
 {name:'Repo Truck',shape:'TOW TRUCK',color:'#efb851',accent:'#edfa93',turn:2.76,max:290,mass:1.55,hp:135,acc:430,special:'Tow Line',desc:'Heavy hitter. Tug a nearby rival off their line.'},
 {name:'Free Sample',shape:'DELIVERY VAN',color:'#79a1f4',accent:'#f1a7f8',turn:3.08,max:329,mass:1.15,hp:112,acc:470,special:'Confetti',desc:'Stable at speed. Drop a disruptive decoy.'},
 {name:'Switchback',shape:'RALLY HATCH',color:'#83bc78',accent:'#ffce79',turn:3.38,max:315,mass:.93,hp:112,acc:489,special:'Hairpin',desc:'Hard brakes. Steer + Special to pivot sharply and shed speed. Defaults right.'},
 {name:'Flatliner',shape:'HEARSE',color:'#9d5cf6',accent:'#64f6ff',turn:2.96,max:324,mass:1.24,hp:106,acc:462,special:'EMP Pulse',desc:'Long chassis. Blast a shockwave that wipes incoming missiles and stalls nearby rivals.'},
 {name:'Ironclad',shape:'WAR RIG',color:'#d96b38',accent:'#ffe169',turn:2.58,max:298,mass:1.82,hp:154,acc:420,special:'Afterburner Ram',desc:'Armored bruiser. Ignite a heavy jet surge that crushes cover and slams rivals.'},
 {name:'Undertow',shape:'SURF WAGON',color:'#21b9ae',accent:'#96ffe6',turn:3.14,max:307,mass:1.38,hp:116,acc:458,special:'Riptide',desc:'Douse fire and push nearby rivals away with a wave.'},
 {name:'Hotwire',shape:'HOT ROD',color:'#f55938',accent:'#ffbf54',turn:3.49,max:349,mass:.88,hp:96,acc:518,special:'Crossfire',desc:'Pull alongside a rival and fire twin jets of flame from your doors.'},
 {name:'Last Fare',shape:'TAXI SEDAN',color:'#e8b522',accent:'#f5d755',turn:3.02,max:332,mass:1.19,hp:114,acc:450,special:'Rush Hour',desc:'Hold a clear pursuit line to charge the roof lights, then slingshot into the fight.'},
 {name:'Tilt',shape:'ARCADE WEDGE',color:'#fb438b',accent:'#52ffe4',turn:3.76,max:352,mass:.82,hp:114,acc:522,special:'Kickback',desc:'Arm a timed wall rebound, ricochet off a barrier and ram harder for a moment.'},
 {name:'Detention',shape:'SCHOOL BUS',color:'#cf2630',accent:'#f3e6b5',turn:2.64,max:296,mass:1.76,hp:153,acc:424,special:'Crossing Guard',desc:'Swing out the stop sign to lay a braking line across the road behind you.'}
];
// How hard the field leans on the player. 'hunters' caps how many rivals may
// chase the player at once; the rest fight each other. A state without a skill
// (or on Hard) has no cap, which is how every build before 31 played.
// 'calm' is how many seconds of a full-map match pass before anybody comes
// for the player unprovoked. Only one may until three times that has passed.
const SKILLS={
 easy:{label:'Easy',hunters:1,hurt:.6,think:.18,spread:.14,calm:8},
 normal:{label:'Normal',hunters:2,hurt:.8,think:.09,spread:.06,calm:5},
 hard:{label:'Hard',hunters:3,hurt:1,think:0,spread:0}
};
const MUTATORS=[
 {id:'mayhem',name:'Mayhem',desc:'Main Events hit twice as often.'},
 {id:'glass',name:'Glass Cannon',desc:'All weapons and rams deal 50% more damage.'},
 {id:'heavy',name:'Heavy Metal',desc:'Every car starts battered at 65% armor.'},
 {id:'blackout',name:'Blackout',desc:'Street lights fail. Fight by headlights and muzzle flash.'},
 {id:'bumper',name:'Bumper Cars',desc:'No weapon pickups. Rams, specials and energy moves only.'},
 {id:'lowgrav',name:'Moon Gravity',desc:'Higher jumps and hops, with massive Air-Slams.'},
 {id:'vampire',name:'Vampire',desc:'Armor drains slowly. Every wreck restores 35 armor.'},
 {id:'hardcore',name:'Hardcore',desc:'Heavy damage can drag a tire or jam your gun. Repair pickups clear both.'}
];
const aiPlans=new WeakMap();
// Onslaught upgrades, chosen between waves. They belong to the player's car and
// last for the run. 'energy' perks need the full rules (not a classic compact map).
const PERKS=[
 {id:'reload',name:'Quick Hands',desc:'Every weapon reloads 15% faster.',max:3},
 {id:'plating',name:'Extra Plating',desc:'+25 maximum armor, filled right away.',max:4},
 {id:'bumper',name:'Battering Ram',desc:'Your rams hit 35% harder.',max:3},
 {id:'scrap',name:'Scrap Feast',desc:'Each rival you wreck repairs 12 armor.',max:3},
 {id:'tank',name:'Big Tank',desc:'Boost energy refills 40% faster.',max:2},
 {id:'overkill',name:'Overkill',desc:'Rivals you wreck explode and hurt their neighbors.',max:1},
 {id:'revive',name:'Second Wind',desc:'Survive one deadly hit with 35 armor. One use.',max:1},
 {id:'hotrod',name:'Hot Bumper',desc:'Your rams set rivals on fire.',max:1,energy:true},
 {id:'battery',name:'Spare Battery',desc:'Energy moves cost 25% less.',max:2,energy:true},
 {id:'shell',name:'Long Shield',desc:'Shield lasts 1.5 seconds longer.',max:2,energy:true},
 {id:'frost',name:'Frost Ring',desc:'Raising Shield freezes rivals close to you.',max:1,energy:true},
 {id:'encore',name:'Encore',desc:'Each rival you wreck gives you a Breaker shot.',max:1,energy:true},
 {id:'crate',name:'Supply Line',desc:'Start each wave with a free weapon pack.',max:2},
 {id:'stunt',name:'Airborne',desc:'Higher hops and ramps, and bigger Air-Slam shockwaves.',max:2,energy:true},
 {id:'drift',name:'Hot Tires',desc:'Drifting charges Breaker 50% faster.',max:2,energy:true},
 {id:'showman',name:'Showstopper',desc:'Dodging a Main Event clean heals 25 armor and grants Overdrive.',max:1,energy:true}
];
// Stronger upgrades, offered once a boss is down. One of each per run.
const RARES=[
 {id:'nova',name:'Nova Shield',desc:'When your Shield runs out, it explodes around you.',max:1,energy:true,rare:true},
 {id:'twin',name:'Twin Guns',desc:'Your standard gun and Ricochet fire two shots side by side.',max:1,rare:true},
 {id:'demolition',name:'Demolition Breaker',desc:'Your Breaker shots explode where they stop.',max:1,energy:true,rare:true},
 {id:'comet',name:'Comet Trail',desc:'Boosting leaves fire behind you. It never burns you.',max:1,energy:true,rare:true},
 {id:'leech',name:'Leech Bumper',desc:'Your rams repair you for half the damage they deal.',max:1,rare:true},
 {id:'livewire',name:'Live Wire',desc:'Rivals that ram you are shocked and stall.',max:1,rare:true},
 {id:'warpath',name:'Warpath',desc:'Each rival you wreck gives you 4 seconds of Overdrive.',max:1,energy:true,rare:true},
 {id:'wingman',name:'Wingman',desc:'A drone flies with you and shoots the nearest rival.',max:1,rare:true},
 {id:'overclock',name:'Special Overclock',desc:'Your car’s Special recharges faster and hits harder.',max:1,rare:true},
 {id:'thermal',name:'Thermal Shock',desc:'Fire on frozen rivals or ice on burning ones triggers a shatter blast.',max:1,energy:true,rare:true}
];
// Onslaught bosses take turns when the state carries a 'bossLine'. Each drives
// their own car and has one signature attack, drawn on the road before it lands.
// Without a bossLine every boss wave is the Warden, as it was before build 34.
const BOSSES={
 warden:{name:'The Warden',type:4,tough:1.781,warn:1.05,rest:7,start:165,r:220},
 surveyor:{name:'The Surveyor',type:3,tough:1.668,warn:1.35,rest:5,start:900,r:92},
 kiln:{name:'Kiln',type:5,tough:1.4,warn:1.15,rest:6.2,start:180,r:210},
 tide:{name:'Tidebreaker',type:6,tough:1.684,warn:1.2,rest:6.4,start:230,r:240}
};
// The perk screen and wave director read the same rotating boss line.
function bossForWave(s,wave){
 if(!s.bossLine?.length||!s.rush&&wave%3)return;
 return s.bossLine[(s.rush?wave-1:wave/3-1)%s.bossLine.length];
}
const PATCH={id:'patch',name:'Patch-Up',desc:'Repair to full armor.',max:Infinity};
const perk=(s,c,id)=>!s.humans&&c.id===0&&s.perks?.[id]||0;
// Three different choices the player can still use. The roll has its own seed,
// so choosing perks never changes how the arena or the rivals behave.
// Clearing a boss wave rolls the rare list first.
const gunPerks=new Set(['reload','crate','encore','drift','twin','demolition','wingman']);
function usablePerk(s,p){
 return (!p.energy||advanced(s))&&(!s.mutators?.bumper||!gunPerks.has(p.id))&&(p.id!=='showman'||!!s.full);
}
const starters=new Set(['overkill','hotrod','frost','stunt','encore']);
function perkOffer(s,count=3){
 const left=list=>list.filter(p=>usablePerk(s,p)&&perk(s,s.cars[0],p.id)<p.max);
 let n=(s.perkSeed??7)>>>0;
 const picks=[],regular=left(PERKS);
 function draw(pool){
  n=(Math.imul(n,1664525)+1013904223)>>>0;
  picks.push(pool.splice(Math.floor(n/4294967296*pool.length),1)[0]);
 }
 if(s.bossLine&&s.boss){
  const rare=left(RARES);
  while(rare.length&&picks.length<count)draw(rare);
 }else if(s.bossLine&&s.wave===1&&count>0){
  // The offer opens before the wave number advances. Reserve one slot
  // for a mechanic the player can use now, then roll two ordinary perks.
  const special=regular.filter(p=>starters.has(p.id));
  if(special.length){
   draw(special);
   const ordinary=regular.filter(p=>!starters.has(p.id));
   while(ordinary.length&&picks.length<count)draw(ordinary);
  }
 }
 const rest=regular.filter(p=>!picks.includes(p));
 while(rest.length&&picks.length<count)draw(rest);
 s.perkSeed=n;
 if(picks.length<count)picks.push(PATCH);
 return picks;
}
function takePerk(s,id){
 const p=[...PERKS,...RARES,PATCH].find(q=>q.id===id),c=s.cars[0];
 if(!s.onslaught||!p||!c.hp||perk(s,c,id)>=p.max||!usablePerk(s,p))return false;
 if(id==='patch'){c.hp=c.maxHp;return true;}
 s.perks={...s.perks,[id]:perk(s,c,id)+1};
 if(id==='plating'){c.maxHp+=25;c.hp=Math.min(c.maxHp,c.hp+25);}
 return true;
}
const ENERGY={freeze:45,shield:40,mine:30,hop:25,rear:20};
const energyCost=(s,c,move)=>Math.round(ENERGY[move]*Math.pow(.75,perk(s,c,'battery')));
// A shield uses the shared energy lock once. Its longer recharge doesn't
// take the driver's other moves away, even if EMP strips the shield early.
const SHIELD_RECHARGE=12,RETURN_WINDOW=.34,SHOT_FALL=140;
const shieldWait=c=>Math.max(c.shieldCool||0,c.shield||0,c.energyCool||0,c.empStall||0);
const shieldReady=(s,c)=>advanced(s)&&!s.sprint&&c.hp>0&&!attackLock(s,c)&&!shieldWait(c)&&c.boost>=energyCost(s,c,'shield');
const canPopShield=(s,c)=>!!(perk(s,c,'nova')&&c.shield>0&&!c.empStall&&c.shield<2.3+1.5*perk(s,c,'shell')-.35);
const rect=(x,y,w,h,kind,drop)=>({x,y,w,h,kind,drop,hp:kind==='gate'?32:kind==='kiosk'?26:14,broken:false});
const ARENAS=[
 {id:'mall',name:'Mall After Midnight'},
 {id:'fossil',name:'Exit 96: Fossil Falls'},
 {id:'drivein',name:'Dead Air Drive-In'},
 {id:'ironworks',name:'Ironworks Scrapyard'},
 {id:'suburbs',name:'Hillcrest Suburbs'},
 {id:'pier',name:'Blackwater Pier'},
 {id:'airport',name:'Redeye Airport'}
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
const ironRoad=[[200,142],[530,142],[770,142],[1010,142],[1340,142],
 [1340,788],[1010,788],[770,788],[530,788],[200,788],
 [240,465],[585,465],[955,465],[1300,465],[770,320],[770,610]];
function ironFields(){
 const prop=(feature,...args)=>({...rect(...args),feature});
 return {
  spots:[[190,465,0],[1330,465,Math.PI],[770,765,-Math.PI/2],[770,165,Math.PI/2]],
  props:[
   prop('smelter-west',435,215,52,165,'wall'),
   prop('smelter-west-s',435,550,52,165,'wall'),
   prop('blast-door-w',435,380,52,170,'gate','boost'),
   prop('smelter-east',1055,215,52,165,'wall'),
   prop('smelter-east-s',1055,550,52,165,'wall'),
   prop('blast-door-e',1055,380,52,170,'gate','weapon'),
   prop('furnace-core',712,395,116,140,'fountain'),
   prop('slag-desk',588,242,96,42,'kiosk'),
   prop('slag-desk',856,646,96,42,'kiosk'),
   prop('scrap-crate',590,545,36,36,'crate','repair'),
   prop('scrap-crate',920,340,36,36,'crate','weapon'),
   prop('scrap-crate',240,215,36,36,'crate','repair'),
   prop('scrap-crate',1270,695,36,36,'crate','weapon')
  ],
  pickups:[[770,118,'repair'],[770,812,'weapon'],[125,465,'weapon'],[1415,465,'repair']].map(([x,y,kind])=>({x,y,kind,ready:0,permanent:true}))
 };
}
const suburbsRoad=[[200,150],[520,150],[770,150],[1020,150],[1340,150],
 [1340,780],[1020,780],[770,780],[520,780],[200,780],
 [240,465],[540,465],[980,465],[1300,465],[770,300],[770,630]];
function suburbsFields(){
 const prop=(feature,...args)=>({...rect(...args),feature});
 return {
  spots:[[210,465,0],[1320,465,Math.PI],[770,760,-Math.PI/2],[770,170,Math.PI/2]],
  props:[
   prop('house-nw',420,220,56,155,'wall'),
   prop('house-sw',420,555,56,155,'wall'),
   prop('garage-w',420,375,56,180,'gate','weapon'),
   prop('house-ne',1060,220,56,155,'wall'),
   prop('house-se',1060,555,56,155,'wall'),
   prop('garage-e',1060,375,56,180,'gate','boost'),
   prop('culdesac',710,395,120,140,'fountain'),
   prop('mailbox',600,260,92,40,'kiosk'),
   prop('bus-stop',845,630,96,40,'kiosk'),
   prop('lawn-crate',590,545,36,36,'crate','repair'),
   prop('lawn-crate',910,340,36,36,'crate','weapon'),
   prop('lawn-crate',240,210,36,36,'crate','repair'),
   prop('lawn-crate',1270,700,36,36,'crate','weapon')
  ],
  pickups:[[770,118,'repair'],[770,812,'weapon'],[125,465,'weapon'],[1415,465,'repair']].map(([x,y,kind])=>({x,y,kind,ready:0,permanent:true}))
 };
}
// Arrows point along X. The launch lip is at x, the painted approach
// extends back 78 units. Classic variants keep their original road.
const lanes={
 'last-admission':[[492,744,1],[1008,146,-1]],
 'dead-air':[[320,646,1],[1240,84,-1]],
 'lost-property':[[340,136,1],[1200,790,-1]],
 'meltdown':[[310,142,1],[1230,788,-1]],
 'hillcrest':[[310,148,1],[1230,782,-1]],
 'boss':[[310,148,1],[1230,782,-1]],
 'pier':[[330,130,1],[1210,790,-1]],
 'airport':[[330,130,1],[1210,800,-1]]
};
// Lighter vehicles have faster standard guns. Heavy cars still win a ram.
const hangTime=.86,driftGrip=[.32,.13,.17,.26,.20,.11,.16,.28,.19,.32,.10],gunDelay=[.185,.28,.235,.2,.24,.32,.275,.185,.24,.18,.34];
function charge(s,c){
 c.charge=0;
 if(s.mutators?.bumper||s.sprint||s.fuse)return;
 if(!c.breaker){
  c.breaker=true;
  event(s,'charged',c.x,c.y,c.id);
 }
}
// A button tap trims the line at speed. Sticks already supply a ramp.
// Changing direction to catch a slide gets instant steering authority.
function turnInput(c,q,speed,dt,air,analog,forward,human=!c.id){
 const steer=q.steer||0,sign=Math.sign(steer);
 const corner=!air&&forward>75&&Math.abs(steer)>.22;
 // Tap Drift to tuck the nose in. Hold to let the rear tires slide.
 // Steering out of the turn immediately cancels the extra rotation.
 if(!corner||!(c.flick*sign>0))c.flick=0;
 if(corner&&q.drift&&!c.drifting&&!c.flick)c.flick=sign*.115;
 c.drifting=corner&&!!q.drift;
 const flick=!!c.flick;
 if(flick)c.flick=sign*Math.max(0,Math.abs(c.flick)-dt);
 const digital=human&&!analog&&Math.abs(steer)===1&&corner;
 const age=digital&&c.turnHeld*sign>0?Math.abs(c.turnHeld):0;
 c.turnHeld=digital?sign*Math.min(.1,age+dt):0;
 const slide=c.vy*Math.cos(c.a)-c.vx*Math.sin(c.a);
 const trim=digital&&!q.drift&&!flick&&slide*sign<54 ? .6*(1-age*10)*clamp((speed-125)/143,0,1) : 0;
 const bite=air?1:1+(c.load||0)*.07;
 return steer*(1-trim)*bite*(flick?1.34:q.drift?1.22:1);
}
function stunt(s,c,q,ox,dt){
 if(c.flight>0){
  c.flight=Math.max(0,c.flight-dt);
  const span=c.fling?.span||(c.hopArc?.48:hangTime);
  const t=c.flight/span;
  const ground=s.full&&Arenas.rolling?.(s)?floorAt(s,c.x,c.y):null;
  const base=ground===null?c.flightBaseZ||0:ground+((c.flightBaseZ||0)-ground)*t;
  const airMult=s.mutators?.lowgrav?1.45:1;
  const extra=perk(s,c,'stunt')*(c.hopArc?14:16);
  c.z=base+4*((c.fling?.rise||(c.hopArc?42:63))*airMult+extra)*t*(1-t);
  if(ground!==null){c.z=Math.max(c.z,ground);c.roadZ=ground;}
  if(!c.flight){
   const wasHop=!!c.hopArc;
   delete c.hopArc;delete c.fling;
   const floor=s.hills?.length?Arenas.terrainAt(s,c.x,c.y).z:0;
   c.z=c.roadZ=floor;c.flightBaseZ=0;c.airVz=0;
   event(s,'land',c.x,c.y,c.id);
   if(!wasHop){charge(s,c);c.slamDue=true;}
  }
  return;
 }
 for(const pad of s.pads){
  const dir=pad.dir;
  if(Math.abs((c.z||0)-(pad.z||0))>=22)continue;
  if((ox-pad.x)*dir>=0||(c.x-pad.x)*dir<0||Math.abs(c.y-pad.y)>42)continue;
  if(c.vx*dir<165||Math.cos(c.a)*dir<.55)continue;
  c.flight=hangTime;c.flightBaseZ=pad.z||0;c.airVz=0;c.charge=0;
  // The launch rails funnel a diagonal approach back into the width
  // of the lane. The driver can still turn the nose to aim in the air.
  // Keep enough space to yaw the longest vehicle between the rails.
  const [length,width]=Dynamics.dimensions(c.type),room=Math.min(40,67-Math.hypot(length*.75,width));
  c.y=pad.y+clamp(c.y-pad.y,-room,room);
  const landing=pad.y+clamp(c.vy*hangTime*.23,-room,room);
  c.vy=(landing-c.y)/hangTime;
  c.vx=dir*Math.max(385,Math.abs(c.vx));
  event(s,'launch',c.x,c.y,c.id);
  return;
 }
 // A real sideways slide builds charge. Let go or straighten and it bleeds away.
 const sideways=Math.abs(c.vy*Math.cos(c.a)-c.vx*Math.sin(c.a));
 const sliding=q.drift&&Math.abs(q.steer)>.22&&sideways>54&&Math.hypot(c.vx,c.vy)>130;
 if(sliding&&!s.humans&&!c.id&&s.tricks)ext.LCRAirwaves.slide(s);
 if(!c.breaker&&!s.mutators?.bumper&&!s.sprint&&!s.fuse){
  const chargeRate=(sliding?dt/.43:-dt*1.3)*(sliding?1+.5*perk(s,c,'drift'):1);
  c.charge=clamp(c.charge+chargeRate,0,1);
  if(c.charge>=1)charge(s,c);
 }
}
function create(choice=0,arena='mall',match='classic',size='compact',round=0,rematch=null){const full=size==='full';const s={time:0,cars:[],shots:[],crumbs:[],props:[
 rect(360,207,50,168,'wall'),rect(360,553,50,169,'wall'),rect(360,375,50,178,'gate'),
 rect(1128,207,50,168,'wall'),rect(1128,553,50,169,'wall'),rect(1128,375,50,178,'gate'),
 rect(575,254,115,54,'kiosk'),rect(850,624,115,54,'kiosk'),rect(535,509,35,35,'crate','repair'),rect(1000,386,35,35,'crate','weapon'),
 rect(1320,244,36,36,'crate','repair'),rect(190,651,36,36,'crate','weapon'),
 rect(755,402,69,113,'fountain'),rect(726,433,127,52,'fountain')
 ],pickups:[
 {x:768,y:115,kind:'repair',ready:0,permanent:true},{x:768,y:808,kind:'weapon',ready:0,permanent:true},
 {x:115,y:465,kind:'weapon',ready:0,permanent:true},{x:1410,y:465,kind:'repair',ready:0,permanent:true}
 ],mines:[],remotes:[],fires:[],arcs:[],hazards:[],events:[],zones:[],seed:413}; let spots=[[170,435,0],[1345,500,Math.PI],[767,750,-Math.PI/2],[767,175,Math.PI/2]];
 const drive=arena==='drivein',iron=arena==='ironworks',suburbs=arena==='suburbs';
 const boss=match==='boss'&&arena==='suburbs';
 if(arena==='pier'){
  s.arena=arena;s.seed=5221;
  if(full){s.props=[];s.pickups=[];}
  else s.props=[
   rect(356,236,68,146,'wall'),rect(356,382,68,166,'gate'),rect(356,548,68,146,'wall'),
   rect(1116,236,68,146,'wall'),rect(1116,382,68,166,'gate'),rect(1116,548,68,146,'wall'),
   rect(702,382,136,166,'wall'),rect(555,237,120,54,'kiosk'),rect(865,639,120,54,'kiosk'),
   rect(520,611,36,36,'crate','weapon'),rect(984,283,36,36,'crate','repair'),
   rect(191,213,36,36,'crate','repair'),rect(1313,681,36,36,'crate','weapon')
  ];
 }
 // A small airport is one gate: a jet at its stand, with bag rooms either side.
 if(arena==='airport'){
  s.arena=arena;s.seed=3131;
  if(full){s.props=[];s.pickups=[];}
  else s.props=[
   rect(566,432,408,66,'wall'),rect(716,330,46,46,'wall'),rect(716,554,46,46,'wall'),
   rect(330,226,62,156,'wall'),rect(330,382,62,166,'gate','boost'),rect(330,548,62,156,'wall'),
   rect(1148,226,62,156,'wall'),rect(1148,382,62,166,'gate','weapon'),rect(1148,548,62,156,'wall'),
   rect(520,236,118,48,'kiosk'),rect(900,646,118,48,'kiosk'),
   rect(500,620,36,36,'crate','weapon'),rect(1004,276,36,36,'crate','repair'),
   rect(196,214,36,36,'crate','repair'),rect(1310,680,36,36,'crate','weapon')
  ];
 }
 if(drive||iron||suburbs||arena==='fossil'){
  const f=suburbs?suburbsFields():iron?ironFields():drive?driveFields():fossilFields();
  s.arena=arena;s.props=f.props;s.pickups=f.pickups;s.seed=suburbs?2626:iron?1907:drive?8730:9617;spots=f.spots;
  if(drive)s.chapter='dead-air';
  if(iron)s.chapter='meltdown';
  if(suburbs)s.chapter=boss?'boss':'hillcrest';
  if(boss)s.boss=true;
 }
 // Keep the original matchups intact. Switchback runs against all three originals.
 const admission=arena==='fossil'&&match==='last-admission';
 const finale=arena==='mall'&&match==='lost-property';
 if(finale)s.chapter=match;
 // The two newest arenas have a story rival only in their own chapter.
 const diver=arena==='pier'&&match==='three-knocks',dispatcher=arena==='airport'&&match==='last-fare';
 if(diver||dispatcher)s.chapter=match;
 const namedRival=admission||arena==='fossil'&&match==='fossil-rival';
 if(admission||full&&arena==='fossil'){
  if(admission)s.chapter=match;
  spots[1]=[411,519,-.5];spots[2]=[1115,725,-Math.PI/2];spots[3]=[870,180,Math.PI/2];
  // Leave turning room behind the repair. The photo set guards the long
  // north detour and can be punched out for a shorter firing lane.
  for(const p of s.props)if(p.feature==='volcano')p.x+=78;
  s.props.push({...rect(773,210,24,144,'scenery'),feature:'backdrop'});
 }
 if(!Number.isInteger(choice)||choice<0||choice>=GARAGE.length)choice=0;
 const featured=finale?1:drive?2:namedRival?3:iron?5:suburbs?4:diver?6:dispatcher?8:null;
 // Rotate guest drivers with the starting grid. The story rival keeps
 // their own car, even if the player has chosen that same model.
 const guests=GARAGE.map((_,i)=>i).filter(k=>k!==choice&&k!==featured);
 if(full){
  const offset=({mall:0,fossil:1,drivein:2,ironworks:3,suburbs:4,pier:5,airport:6}[arena]+2*round)%guests.length;
  guests.push(...guests.splice(0,offset));
 }
 // Keep the featured driver and rotate only the guest needed for a rematch.
 const returning=match==='classic'&&Number.isInteger(rematch)&&rematch>=0&&rematch<GARAGE.length;
 if(returning&&rematch!==featured){
  const slot=featured===null?2:1;
  if(rematch===choice||guests.indexOf(rematch)>slot)guests[slot]=rematch;
 }
 const lineup=featured!==null?[choice,featured,...guests.slice(0,2)]:
  returning||full||choice>=4?[choice,...guests.slice(0,3)]:null;
 s.cars=spots.map(([x,y,a],i)=>{const k=lineup?lineup[i]:i===0?choice:(choice+i-Number(choice===3))%3,spec=GARAGE[k];return {id:i,x,y,a,vx:0,vy:0,hp:spec.hp,maxHp:spec.hp,spec,type:k,boost:100,cool:0,alt:0,ammo:0,hit:0,ram:0,stuck:0,route:0,lap:0};});
 if(returning){
  const rival=s.cars.find(c=>c.id&&c.type===rematch);
  s.vendetta=rival.id;
  rival.vendetta=true;
 }
 const coast=arena==='pier'||arena==='airport';
 if(s.chapter||full||coast){
  const set=coast?arena:s.chapter||(arena==='mall'?'lost-property':arena==='ironworks'?'meltdown':arena==='suburbs'?'hillcrest':arena==='drivein'?'dead-air':'last-admission');
  s.pads=coast&&full?[]:lanes[set].map(([x,y,dir])=>({x,y,dir}));
  for(const [x,y,kind] of coast&&full?[]:caches[set])s.pickups.push({x,y,kind,ready:0,permanent:true});
  for(const c of s.cars)Object.assign(c,{z:0,flight:0,charge:0,breaker:false,seeker:0,scatter:0,napalm:0,mortar:0,rail:0,remote:0,armedRemote:0,overdrive:0,cloak:0,juggernaut:0,empStall:0,ramBoost:0,spotted:0,burning:0,frozen:0,shield:0,shieldCool:0,burnTick:0,energyCool:0});
 }
 if(match==='onslaught'){s.onslaught=true;s.wave=1;s.waveTimer=0;}
 if(finale)s.cars[1].rivalName='Calder Vale';
 if(drive)Object.assign(s.cars[1],{rivalName:'June Static',vx:115});
 if(iron)s.cars[1].rivalName='Kiln';
 if(diver)s.cars[1].rivalName='Riptide Rosie';
 if(dispatcher)s.cars[1].rivalName='Mona Miles';
 if(suburbs&&!boss)s.cars[1].rivalName='Marrow';
 if(boss){
  const w=s.cars[1],hp=Math.round(w.spec.hp*1.837);
  Object.assign(w,{rivalName:'The Warden',boss:true,bossKind:'warden',bossNext:4,maxHp:hp,hp});
 }
 if(namedRival)s.cars[1].rivalName='The Surveyor';
 if(admission){
  const rival=s.cars[1];
  rival.vx=75*Math.cos(rival.a);rival.vy=75*Math.sin(rival.a);
 }
 if(full){
  Arenas.setup(s,arena,round);
  if(s.onslaught){
   const line=arrivals(s,s.cars.length-1);
   for(const c of s.cars.slice(1)){
    const [x,y,a]=line[c.id-1],z=floorAt(s,x,y);
    Object.assign(c,{x,y,a,z,roadZ:z});
   }
  }
  if(match!=='explore')Object.assign(s,{nextDrop:12,delivery:round%3,nextCleanup:0,drop:null});
  if(match==='explore'){
   s.explore=true;s.cars.length=1;delete s.chapter;
  }
 }
 return s;}
function rand(s){s.seed=(s.seed*1664525+1013904223)>>>0;return s.seed/4294967296;}
function event(s,type,x,y,car,z){pushEvent(s,{type,x,y,car,...(z!==undefined?{z}:{})});if(s.events.length>Math.max(50,s.cars.length*24))s.events.shift();}
// Each supply has a silhouette, ammunition limit and refill interval.
// 'weapon' remains the original ricochet slot, including classic saves.
const WEAPONS={
 standard:{speed:680,life:.85},weapon:{speed:620,life:1.45},
 breaker:{speed:680,life:.85},freeze:{speed:740,life:.95},
 scatter:{cool:.49,aiAdd:.19,bossAdd:.12,speed:610,life:.395,dmg:3.5},
 seeker:{cool:.62,aiAdd:.19,bossAdd:.12,speed:445,life:1.55,dmg:14},
 napalm:{cool:.58,aiAdd:.26,bossAdd:.12,speed:510,life:.92,dmg:10},
 mortar:{cool:.68,aiAdd:.34,bossAdd:.12,speed:480,life:1.05,dmg:22,blastR:112},
 rail:{cool:.86,aiAdd:.42,bossAdd:.12,speed:1250,life:.65,dmg:30}
};
const supplies={
 weapon:{label:'Ricochet',color:'#ffd16a',field:'ammo',pack:5,cap:12,refill:11},
 seeker:{label:'Seeker',color:'#ff8956',field:'seeker',pack:3,cap:6,refill:14},
 scatter:{label:'Scatter',color:'#79acff',field:'scatter',pack:4,cap:8,refill:10},
 napalm:{label:'Napalm',color:'#ff5d38',field:'napalm',pack:3,cap:6,refill:13},
 mortar:{label:'Mortar',color:'#e3ff52',field:'mortar',pack:2,cap:4,refill:12},
 rail:{label:'Railgun',color:'#66e3ff',field:'rail',pack:2,cap:4,refill:16},
 remote:{label:'Remote',color:'#ff4d79',field:'remote',pack:3,cap:6,refill:15,blastR:145,selfR:60},
 overdrive:{label:'Overdrive',color:'#ffd84d',refill:24},
 cloak:{label:'Cloak',color:'#b68cff',refill:26},
 juggernaut:{label:'Juggernaut',color:'#ff9b38',refill:28},
 repair:{label:'Armor',color:'#63ffc1',refill:22},
 boost:{label:'Boost',color:'#63efff',refill:12}
};
const caches={
 'last-admission':[[361,304,'seeker'],[391,591,'scatter'],[1082,464,'scatter'],[1275,681,'seeker']],
 'dead-air':[[404,343,'seeker'],[528,521,'scatter'],[1210,752,'seeker'],[1094,464,'scatter']],
 'lost-property':[[245,280,'seeker'],[472,482,'scatter'],[1040,752,'seeker'],[1270,417,'scatter']],
 'meltdown':[[250,300,'seeker'],[545,660,'scatter'],[1000,260,'scatter'],[1280,620,'seeker']],
 'hillcrest':[[250,295,'seeker'],[540,660,'scatter'],[995,260,'scatter'],[1280,630,'seeker']],
 'boss':[[250,295,'seeker'],[540,660,'scatter'],[995,260,'scatter'],[1280,630,'seeker']],
 'pier':[[260,330,'seeker'],[490,690,'scatter'],[1045,230,'scatter'],[1265,580,'seeker']],
 'airport':[[256,330,'seeker'],[470,700,'scatter'],[1070,226,'scatter'],[1276,585,'seeker']]
};
function refillTime(s,kind){return advanced(s)?supplies[kind].refill:19;}
// The arena supplies the possible sites. Stock only a spread of them for
// play, before anyone can target a pad. Repairs, bridge and gate rewards
// stay put. Keep rarities first, then fill the widest gaps with common guns.
function stockArena(s){
 if(!advanced(s))return;
 const groups=new Map(),keep=new Set(),grid=s.starts?.flat()||[];
 for(const p of s.pickups){
  if(!p.permanent||p.kind==='repair'||p.deck>=0||p.routeReward){keep.add(p);continue;}
  if(grid.some(([x,y])=>Math.hypot(p.x-x,p.y-y)<40))continue;
  if(!groups.has(p.kind))groups.set(p.kind,[]);
  groups.get(p.kind).push(p);
 }
 // Preserve one approach to a weapon on each opening straight where possible.
 for(const [[x,y,a]] of s.starts||[]){
  let first,range=680;
  for(const [kind,sites] of groups)if(supplies[kind].field)for(const p of sites){
   const dx=p.x-x,dy=p.y-y,d=Math.hypot(dx,dy);
   if(d<range&&dx*Math.cos(a)+dy*Math.sin(a)>.9*d){range=d;first=p;}
  }
  if(first)keep.add(first);
 }
 for(const sites of [...groups.values()].sort((a,b)=>a.length-b.length)){
  const kind=sites[0].kind;
  const count=s.full?Math.max(2,Math.round(sites.length*(kind==='boost'?.7:.6))):kind==='weapon'?2:1;
  for(let n=sites.filter(p=>keep.has(p)).length;n<count&&n<sites.length;n++){
   let best=0,space=-1;
   for(let i=0;i<sites.length;i++){
    const p=sites[i];
    if(keep.has(p))continue;
    let nearest=Infinity;
    for(const q of keep){
     const d=((q.x-p.x)**2+(q.y-p.y)**2)*(q.kind===kind?.35:1);
     nearest=Math.min(nearest,d);
    }
    if(nearest>space){space=nearest;best=i;}
   }
   keep.add(sites[best]);
  }
 }
 s.pickups=s.pickups.filter(p=>keep.has(p));
}
const rack=['standard','weapon','seeker','scatter','napalm','mortar','rail','remote'];
// A fusion draws from both weapons at launch. Both reserves stay available
// for switching guns, and refills extend the combo while it's equipped.
const FUSIONS=[
 {id:'bankshot',label:'Bankshot',gun:'scatter',mix:'weapon',effect:'Five bouncing pellets',color:'#ffdc83',life:.76},
 {id:'swarm',label:'Swarm',gun:'seeker',mix:'scatter',effect:'Three small missiles',color:'#ffae7b'},
 {id:'outrider',label:'Outrider',gun:'seeker',mix:'weapon',effect:'Missile with two bank shots',color:'#ffca65'},
 {id:'firebird',label:'Firebird',gun:'seeker',mix:'napalm',effect:'Missile leaves fire',color:'#ff7048'},
 {id:'firestorm',label:'Firestorm',gun:'mortar',mix:'napalm',effect:'Blast leaves a wide fire',color:'#ff8c44'},
 {id:'bankrail',label:'Bank Rail',gun:'rail',mix:'weapon',effect:'Piercing bolt rebounds',color:'#83ffda'},
 {id:'wideload',label:'Wide Load',gun:'remote',mix:'mortar',effect:'Wider remote blast',color:'#ff83a9',radius:185}
];
const recipes=new Map(FUSIONS.map(r=>[r.id,r]));
function fusionAmmo(c,r){
 return Math.min(c[supplies[r.gun].field]||0,c[supplies[r.mix].field]||0);
}
function canFuse(c,r){
 return c.hp>0&&c.seeker!==undefined&&!c.armedRemote&&fusionAmmo(c,r)>0;
}
function fusionFor(c){
 const r=c.fusion&&recipes.get(c.fusion);
 return r&&c.equipped===r.gun&&canFuse(c,r)?r:null;
}
function spendRound(c,gun){
 const r=fusionFor(c);
 c[supplies[gun].field]--;
 if(!r||gun!==r.gun)return;
 c[supplies[r.mix].field]--;
 if(!fusionAmmo(c,r))delete c.fusion;
 return r;
}
const shotColor=q=>q.returned?'#87ffe9':recipes.get(q.fusion)?.color||gunColor(shotGun(q));
const bankCount=c=>c.overdrive>0?2:1;
function impactDamage(s,shot){
 if(shot.fusion==='swarm')return 8;
 if(shot.fusion==='bankshot')return 4.5;
 if(shot.fusion==='outrider'&&shot.power)return 6;
 if(shot.breaker)return 20;
 if(shot.power)return advanced(s)?11:15;
 return WEAPONS[shot.kind]?.dmg??(advanced(s)?4:6.5);
}
function loaded(c,key){return key==='standard'||c[supplies[key].field]>0||(key==='remote'&&!!c.armedRemote);}
function equipped(c){
 if(c.equipped&&loaded(c,c.equipped))return c.equipped;
 for(let i=1;i<rack.length;i++)if(loaded(c,rack[i]))return rack[i];
 return 'standard';
}
// An already armed charge gets the trigger before a newly earned Breaker.
function triggerWeapon(c){
 const gun=equipped(c);
 return c.breaker&&!(gun==='remote'&&c.armedRemote)?'breaker':gun;
}
function remoteDanger(s,c){
 return !!(c.armedRemote&&s.remotes?.some(b=>b.owner===c.id&&apart(s,c,b)<=28&&Math.hypot(c.x-b.x,c.y-b.y)<=supplies.remote.selfR));
}
const shotGun=q=>q.kind||(q.breaker?'breaker':q.power?'weapon':'standard');
// Measure from the last bank so the line never continues through a wall.
// A still frame may include a pose with no projectile clock.
function shotAge(q){
 const elapsed=(q.bankLife??recipes.get(q.fusion)?.life??WEAPONS[shotGun(q)]?.life)-q.life;
 return Number.isFinite(elapsed)?Math.max(0,elapsed):0;
}
// Sample the same grade for the trail, missile nose and in-between frames of a replay.
function shotHeight(s,q,t){
 const b=s.bridges?.[q.deck];
 if(!b)return (q.z||0)+(q.vz||0)*t;
 return Arenas.elevation(b,b.vertical?q.y-b.y+q.vy*t:q.x-b.x+q.vx*t);
}
const gunColor=key=>supplies[key==='ricochet'?'weapon':key]?.color||(key==='breaker'||key==='freeze'?'#68f5ff':'#ffdc9f');
function nextWeapon(c,step=1){
 if(c.seeker===undefined)return equipped(c);
 const i=rack.indexOf(equipped(c));
 for(let j=1;j<=rack.length;j++){
  const key=rack[(i+step*j+rack.length)%rack.length];
  if(loaded(c,key))return key;
 }
}
function selectWeapon(c,key){
 const r=recipes.get(key);
 if(r){
  if(!canFuse(c,r))return false;
  c.equipped=r.gun;c.fusion=r.id;return true;
 }
 if(c.seeker===undefined||!rack.includes(key)||!loaded(c,key))return false;
 delete c.fusion;
 c.equipped=key;return true;
}
function cycle(c,step=1){
 const key=nextWeapon(c,step);
 selectWeapon(c,key);
 return key;
}
function pickup(c,key,amount){
 if(key==='boost')c.boost=100;
 else if(key==='repair')c.hp=Math.min(c.maxHp,c.hp+(amount??36));
 else if(key==='overdrive'){c.overdrive=7;c.boost=100;}
 else if(key==='cloak'){c.cloak=6.5;}
 else if(key==='juggernaut'){c.juggernaut=7.5;c.burning=0;c.frozen=0;}
 else{
  const {field,pack,cap}=supplies[key];
  c[field]=Math.min(cap,(c[field]||0)+(amount??pack));
  if(c.seeker!==undefined&&!fusionFor(c)&&!(c.equipped==='remote'&&c.armedRemote))c.equipped=key;
 }
}
const spreadStep=.128;
const PROP_CELL=240,propGrids=new WeakMap();
let propStamp=0;
function getPropGrid(s){
 const props=s.props,last=props[props.length-1];
 let g=propGrids.get(props);
 if(g&&g.len===props.length&&g.last===last&&g.lastX===last?.x&&g.lastY===last?.y)return g;
 const cells=new Map(),pad=24;
 for(let i=0;i<props.length;i++){
  const p=props[i];
  const x0=Math.floor((p.x-pad)/PROP_CELL),x1=Math.floor((p.x+p.w+pad)/PROP_CELL);
  const y0=Math.floor((p.y-pad)/PROP_CELL),y1=Math.floor((p.y+p.h+pad)/PROP_CELL);
  for(let cx=x0;cx<=x1;cx++)for(let cy=y0;cy<=y1;cy++){
   const k=cx*4096+cy;
   let bucket=cells.get(k);
   if(!bucket){bucket=[];cells.set(k,bucket);}
   bucket.push(p);
  }
 }
 g={len:props.length,last,lastX:last?.x,lastY:last?.y,cells,seen:new Map()};
 propGrids.set(props,g);
 return g;
}
function queryProps(s,x1,y1,x2,y2,pad=24){
 if(s.props.length<=24)return s.props;
 const g=getPropGrid(s),stamp=(propStamp=(propStamp+1)&0x7fffffff)||1;
 const cx0=Math.floor((Math.min(x1,x2)-pad)/PROP_CELL),cx1=Math.floor((Math.max(x1,x2)+pad)/PROP_CELL);
 const cy0=Math.floor((Math.min(y1,y2)-pad)/PROP_CELL),cy1=Math.floor((Math.max(y1,y2)+pad)/PROP_CELL);
 const out=[];
 for(let cx=cx0;cx<=cx1;cx++)for(let cy=cy0;cy<=cy1;cy++){
  const bucket=g.cells.get(cx*4096+cy);
  if(!bucket)continue;
  for(let i=0;i<bucket.length;i++){
   const p=bucket[i];
   if(g.seen.get(p)===stamp)continue;
   g.seen.set(p,stamp);out.push(p);
  }
 }
 return out;
}
// Rocket locks require actual projectile clearance, even for wooden crates
// that navigation can choose to drive through.
// On rolling ground a round flies straight and a hillside stops it, so the gun
// tilts by itself: at whatever stands in the line of fire and can be seen, or
// else just clear of the ground ahead. Mortars and napalm are lobbed, and
// follow the land over any crest.
function pitch(s,c,shot){
 if(!s.full||!Arenas.rolling?.(s)||shot.deck>=0)return shot;
 const z=shot.z=shot.z||0;
 if(shot.kind==='mortar'||shot.kind==='napalm'){shot.lob=true;return shot;}
 const speed=Math.hypot(shot.vx,shot.vy)||1,u=shot.vx/speed,v=shot.vy/speed;
 let reach=Math.min(760,speed*shot.life+40),climb=null;
 const mark=(t,wide)=>{
  const dx=t.x-shot.x,dy=t.y-shot.y,along=dx*u+dy*v;
  if(along<14||along>reach||Math.abs(dx*v-dy*u)>wide+along*.14||Arenas.crest(s,shot.x,shot.y,z,t.x,t.y,t.z||0,16))return false;
  reach=along;climb=((t.z||0)-z)/along;return true;
 };
 for(const t of s.cars)if(t.id!==c.id&&t.hp>0&&!allies(s,c.id,t.id)&&mark(t,30))shot.aim=t.id;
 if(s.convoy?.target&&mark(s.convoy.target,48))delete shot.aim;
 if(climb===null)for(const p of queryProps(s,shot.x,shot.y,shot.x+u*420,shot.y+v*420,10))
  if(!p.broken&&p.kind!=='wall'&&p.kind!=='fountain'&&p.bridge===undefined)mark({x:p.x+p.w/2,y:p.y+p.h/2,z:(p.baseZ||0)+4},Math.max(p.w,p.h)/2);
 if(climb===null){climb=-.5;for(const d of [50,100,160,230])climb=Math.max(climb,(floorAt(s,shot.x+u*d,shot.y+v*d)-z)/d);climb=Math.min(climb,.5);}
 shot.vz=clamp(climb,-.9,.9)*speed;
 return shot;
}
function climbShot(s,shot,dt){
 const t=shot.aim===undefined?null:s.cars[shot.lock??shot.aim],speed=Math.hypot(shot.vx,shot.vy)||1;
 if(t?.hp>0){
  const along=((t.x-shot.x)*shot.vx+(t.y-shot.y)*shot.vy)/speed;
  if(along>10)shot.vz=clamp(((t.z||0)-shot.z)/along,-.9,.9)*speed;else delete shot.aim;
 }
 shot.z+=shot.vz*dt;
}
function coverBetween(s,source,target){
 if(s.full&&Arenas.crest?.(s,source.x,source.y,source.z||0,target.x,target.y,target.z||0))return true;
 const dx=target.x-source.x,dy=target.y-source.y;
 const z0=source.z||0,lift=s.full&&Arenas.rolling?.(s)?(target.z||0)-z0:0;
 if(s.hulks?.some(h=>Impact.through(h,source.x,source.y,target.x,target.y,z0+(lift?lift*clamp(((h.x-source.x)*dx+(h.y-source.y)*dy)/(dx*dx+dy*dy||1),0,1):0))))return true;
 for(const p of queryProps(s,source.x,source.y,target.x,target.y,3)){
  if(p.broken||onDeck(source,p))continue;
  let lo=0,hi=1;
  for(const [x,v,a,b] of [[source.x,dx,p.x-3,p.x+p.w+3],[source.y,dy,p.y-3,p.y+p.h+3]]){
   if(!v){if(x<a||x>b){lo=2;break;}}
   else{
    const start=(a-x)/v,end=(b-x)/v;
    lo=Math.max(lo,Math.min(start,end));hi=Math.min(hi,Math.max(start,end));
   }
  }
  if(lo>hi)continue;
  if(p.kind==='kiosk'||p.kind==='crate'){
   // Acquiring a lock starts at the muzzle. For a round in flight, use its own path.
   const d=Math.hypot(dx,dy);
   let low=z0-180*Math.max(0,hi*d-31)/445;
   if(source.lock!==undefined){
    const vz=source.deck>=0?0:source.vz??-SHOT_FALL;
    low=z0+vz*(vz<0?hi:lo)*d/(Math.hypot(source.vx,source.vy)||1);
   }
   if(low-(p.baseZ||0)>20)continue;
  }
  return true;
 }
 return false;
}
// A lock is acquired once, inside a forward cone. It never switches targets
// after launch, and a turn outside the cone or a wall can defeat a missile.
function lockOn(s,c){
 return forwardTarget(s,c,610,.54);
}
function forwardTarget(s,c,range,cone,bullet=false){
 let best=null,cost=Infinity;
 for(const t of s.cars){
  if(c===t||!t.hp||allies(s,c.id,t.id)||protectedCar(s,t)||!sameStreet(c,t))continue;
  if(bullet&&(t.backAt||apart(s,t,c)>18))continue;
  const dx=t.x-c.x,dy=t.y-c.y,dist=Math.hypot(dx,dy);
  if(hidden(s,t,dist))continue;
  const angle=Math.abs(gap(Math.atan2(dy,dx),c.a));
  if(dist>range||angle>cone||angle*325+dist>=cost||coverBetween(s,c,t))continue;
  cost=angle*325+dist;best=t;
 }
 return best;
}
// Preview and launch use the same correction, including its angular limit.
function shotHeading(s,c,gun){
 const target=s.assist&&isHuman(s,c.id)&&(gun==='standard'||gun==='weapon')&&forwardTarget(s,c,520,.11,true);
 return c.a+(target?clamp(gap(Math.atan2(target.y-c.y,target.x-c.x),c.a),-.08,.08):0);
}
function firePack(s,c,key,angle=c.a){
 const spread=key==='scatter',seeker=key==='seeker',rail=key==='rail',spec=WEAPONS[key];
 const recipe=spendRound(c,key),fusion=recipe?.id;
 const fan=spread?2:fusion==='swarm'||fusion==='outrider'?1:0;
 const lock=seeker&&angle===c.a?lockOn(s,c):null;
 const od=c.overdrive>0?.68:1;
 const ambush=advanced(s)&&c.cloak>0;
 if(ambush)c.cloak=0;
 if(!c[key])delete c.equipped;
 c.cool=(spec.cool+(isHuman(s,c.id)?0:(c.boss?spec.bossAdd:spec.aiAdd)))*od;
 for(let i=-fan;i<=fan;i++){
  const wing=fusion==='outrider'&&i!==0;
  const a=angle+i*(spread?spreadStep:wing?.145:.24),round=wing?WEAPONS.weapon:spec,v=round.speed;
  const shot={x:c.x+Math.cos(angle)*31,y:c.y+Math.sin(angle)*31,vx:Math.cos(a)*v,vy:Math.sin(a)*v,
   life:recipe?.life??round.life,owner:c.id,power:wing,bounces:wing||fusion==='bankshot'||fusion==='bankrail'?bankCount(c):0,z:c.z||0};
  if(!wing)shot.kind=key;
  if(fusion)shot.fusion=fusion;
  if(spread&&c.juggernaut>0)shot.shove=true;
  if(rail){shot.pierce=true;shot.hitIds=[];}
  if(ambush)shot.ambush=true;
  if(c.deck>=0)shot.deck=c.deck;
  if(lock&&!wing)shot.lock=lock.id;
  s.shots.push(pitch(s,c,shot));
 }
 if(ambush)event(s,'ambush',c.x,c.y,c.id);
 event(s,key+'Fire',c.x,c.y,c.id);
 if(fusion)s.events.at(-1).fusion=fusion;
 if(angle!==c.a)s.events.at(-1).rear=true;
}
function plantRemote(s,c,ux,uy,rear=false){
 const recipe=spendRound(c,'remote'),offset=rear?-32:26;
 const b={x:c.x+ux*offset,y:c.y+uy*offset,vx:rear?-ux*140:c.vx*.55+ux*210,vy:rear?-uy*140:c.vy*.55+uy*210,
  z:c.z||0,deck:c.deck??-1,owner:c.id,life:22};
 if(recipe)b.radius=recipe.radius;
 c.armedRemote=1;
 (s.remotes??=[]).push(b);
 event(s,'remotePlant',c.x,c.y,c.id);
 if(recipe)s.events.at(-1).fusion=recipe.id;
}
// A clean catch turns this missile around in place. It still has to
// travel back through traffic, over hills and past any intervening cover.
function returnSeeker(s,c,shot){
 const from=s.cars[shot.owner];
 const lock=from?.hp>0&&!(from.cloak>0)&&!(from.safeUntil>s.time);
 const a=lock?Math.atan2(from.y-shot.y,from.x-shot.x):Math.atan2(-shot.vy,-shot.vx);
 const {speed,life}=WEAPONS.seeker;
 delete c.returnUntil;
 delete shot.aim;delete shot.vz;delete shot.ambush;delete shot.lock;
 if(lock)shot.lock=from.id;
 Object.assign(shot,{owner:c.id,returned:true,vx:Math.cos(a)*speed,vy:Math.sin(a)*speed,life,firedAt:s.time});
 pitch(s,c,shot);
 burst(s,shot.x,shot.y,'#b6fff6',10,shot.z||0);
 event(s,'returnSeeker',shot.x,shot.y,c.id,shot.z||0);
}
function guide(s,shot,dt){
 const t=s.cars[shot.lock];
 if(!t?.hp){delete shot.lock;return;}
 const heading=Math.atan2(shot.vy,shot.vx);
 const delta=gap(Math.atan2(t.y-shot.y,t.x-shot.x),heading);
 if(Math.abs(delta)>1.32){delete shot.lock;return;}
 const rate=shot.freezeGuide?1.15:2.55,spd=(shot.freezeGuide?WEAPONS.freeze:WEAPONS.seeker).speed;
 const a=heading+clamp(delta,-dt*rate,dt*rate);
 shot.vx=Math.cos(a)*spd;shot.vy=Math.sin(a)*spd;
}
function spawnFire(s,x,y,z,owner,extra){
 if(!s.fires)s.fires=[];
 // Nothing burns inside a hill.
 if(s.full&&Arenas.rolling?.(s))z=Math.max(z||0,floorAt(s,x,y));
 s.fires.push({x,y,z:z||0,r:52,life:5.5,born:s.time,owner,...extra});
 if(s.fires.length>12)s.fires.shift();
}
function nearbySupply(s,c,d){
 if(d<165||c.flight||c.exit||c.stuck>.17||equipped(c)!=='standard')return null;
 let best=null,cost=260;
 for(const p of s.pickups){
  if(p.deck>=0||p.ready>s.time||!supplies[p.kind].field)continue;
  const dx=p.x-c.x,dy=p.y-c.y,range=Math.hypot(dx,dy);
  if(range>cost)continue;
  const angle=Math.abs(gap(Math.atan2(dy,dx),c.a));
  if(angle>.84||range+angle*70>=cost||!clearLane(s,c.x,c.y,p.x,p.y))continue;
  best=p;cost=range+angle*70;
 }
 return best;
}
// Debris physics stays relative to its landing surface. Keep the surface
// height and material for the renderer, without consuming extra random draws.
// Bodywork remembers whose car it came from, so it can wear that paint.
function burst(s,x,y,color,count=12,baseZ=0,material,from){
 // On a hill the pieces start from the ground and bounce along it.
 const land=s.full&&Arenas.rolling?.(s)?floorAt(s,x,y):0,lies=land&&(!baseZ||Math.abs(baseZ-land)<8);if(lies&&!baseZ)baseZ=land;
 for(let i=0;i<count;i++){const a=rand(s)*TAU,v=35+rand(s)*225;const bit={x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,life:.35+rand(s)*.7,color,k:2+rand(s)*5};
 if(advanced(s))Object.assign(bit,{z:9,vz:v*.67+16,spin:a});
 if(baseZ)bit.baseZ=baseZ;
 if(lies)bit.lies=true;
 if(material){bit.material=material;bit.piece=i;}
 if(from)bit.from=from[i%from.length];
 s.crumbs.push(bit);}if(s.crumbs.length>220)s.crumbs.splice(0,s.crumbs.length-220);}
// Loose pieces fly, bounce and fade. A friend's screen calls this by itself while
// it is not stepping the match.
function settle(s,dt){
 for(const c of s.crumbs){c.life-=dt;c.x+=c.vx*dt;c.y+=c.vy*dt;c.vx*=Math.pow(.05,dt);c.vy*=Math.pow(.05,dt);
  if(c.z!==undefined){
   c.vz-=480*dt;c.z+=c.vz*dt;c.spin+=c.k*dt*2.8;
   const low=1+(c.lies?floorAt(s,c.x,c.y)-c.baseZ:0);
   if(c.z<low){c.z=low;c.vz=Math.abs(c.vz)*.31;c.vx*=.64;c.vy*=.64;}
  }
 }s.crumbs=s.crumbs.filter(c=>c.life>0);
}
// A wreck leaves one small repair and at most one partial clip. Keep both
// on the road the car occupied, even if it was jumping when it was hit.
function salvage(s,c){
 const gun=equipped(c),weapon=gun==='standard'?rack.slice(1).find(k=>loaded(c,k)):gun;
 const bridge=s.bridges[c.deck],b=s.bounds;
 const place=(kind,side)=>{
  const angle=bridge?(bridge.vertical?Math.PI/2:0):c.a+Math.PI/2;
  let x=c.x,y=c.y,z=c.roadZ||0;
  for(const turn of [0,.8,-.8,1.6,-1.6,Math.PI]){
   const u=c.x+side*48*Math.cos(angle+turn),v=c.y+side*48*Math.sin(angle+turn);
   if(u<b.left+24||u>b.right-24||v<b.top+24||v>b.bottom-24)continue;
   if(bridge){
    const [along,across]=Arenas.bridgeUV({x:u,y:v},bridge);
    if(Math.abs(across)>bridge.r-24||Math.abs(along)>bridge.reach)continue;
    z=Arenas.elevation(bridge,along);
   }else if(s.props.some(p=>!p.broken&&intersects(u,v,p,24)))continue;
   x=u;y=v;if(!bridge)z=floorAt(s,x,y);break;
  }
  const item=supplies[kind],amount=item.field?Math.min(item.pack,Math.ceil(c[item.field]/2)):18;
  s.pickups.push({x,y,z,deck:c.deck,kind,amount,salvage:true,permanent:false,ready:s.time+.45,expires:s.time+24});
 };
 place('repair',1);
 if(weapon&&!s.mutators?.bumper)place(weapon,-1);
}
// Sample painted roads only when a supply drop or a new wave needs a site.
function* roadSites(s,spacing=380){
 for(const {pts} of s.roads)for(let i=2;i<pts.length;i+=2){
  const dx=pts[i]-pts[i-2],dy=pts[i+1]-pts[i-1],n=Math.ceil(Math.hypot(dx,dy)/spacing);
  for(let j=0;j<n;j++)yield [pts[i-2]+dx*(j+.5)/n,pts[i-1]+dy*(j+.5)/n];
 }
}
// Favor a race both drivers can reach without landing a crate on either car.
function dispatch(s){
 const alive=s.humans?s.cars.filter(c=>c.hp>0):null;
 const player=s.cars[0],rivals=s.humans?null:s.cars.filter(c=>c.id&&c.hp);
 if(s.humans?alive.length<2:(!player.hp||!rivals.length))return;
 const distance=(a,x,y)=>Math.hypot(a.x-x,a.y-y);
 let best=Infinity,site;
 for(const [x,y] of roadSites(s)){
  let me,them;
  if(s.humans){
   const dists=alive.map(c=>distance(c,x,y)).sort((a,b)=>a-b);
   me=dists[0];them=dists[1];
  }else{
   me=distance(player,x,y);them=Math.min(...rivals.map(c=>distance(c,x,y)));
  }
  if(Math.min(me,them)<230)continue;
  const cost=Math.abs(me-920)+Math.abs(them-1020)*.68+(s.lastSite&&distance(s.lastSite,x,y)<900?1400:0);
  if(cost>=best||s.props.some(p=>!p.broken&&intersects(x,y,p,80))||
     s.pickups.some(p=>distance(p,x,y)<110)||s.portals.some(p=>distance(p,x,y)<170)||
     s.pads.some(p=>distance(p,x,y)<170)||s.bridges.some(b=>{
      const [u,v]=Arenas.bridgeUV({x,y},b);return Math.abs(u)<b.reach+90&&Math.abs(v)<b.r+60;
     }))continue;
  site={x,y};best=cost;
 }
 if(!site)return;
 const kind=s.mutators?.bumper?['overdrive','cloak','juggernaut'][s.delivery%3]:s.delivery<3?['rail','overdrive','mortar'][s.delivery]:['cloak','juggernaut','rail','overdrive','mortar'][(s.delivery-3)%5];
 s.lastSite=site;
 s.drop={...site,z:floorAt(s,site.x,site.y),id:'cargo'+s.delivery,kind,cargo:true,permanent:false,ready:s.time+6,expires:s.time+31,
  title:'Drop · '+supplies[kind].label};
 s.pickups.push(s.drop);
 event(s,'airdrop',site.x,site.y);
}
function deliveries(s){
 if(s.time>=s.nextDrop){
  s.nextDrop=s.time+40*(Impact.rules(s).drop||1);dispatch(s);s.delivery++;
 }
 const q=s.drop;
 if(q&&!q.landed&&s.time>=q.ready){
  q.landed=true;event(s,'landed',q.x,q.y);
 }
 // Remove only temporary loot. Permanent stands use ready for their countdown.
 if(s.time>=s.nextCleanup||s.drop?.expires<=s.time){
  s.nextCleanup=s.time+.5;
  for(let i=s.pickups.length-1;i>=0;i--){
   const p=s.pickups[i];
   if(p.expires&&(s.time>=p.expires||p.ready===Infinity)){
    if(p===s.drop)s.drop=null;
    p.ready=Infinity;s.pickups.splice(i,1);
   }
  }
 }
}
function damage(s,c,n,sx=c.x,sy=c.y){
 if(s.explore||s.fuse||c.safeUntil>s.time||c.hp<=0||n<=0)return;
 const hp=c.hp;
 c.hp=Math.max(0,c.hp-n);c.hit=.15;
 // Freeze the impact side at the tear, also for final-hit replays.
 if(hp>=c.maxHp*.35&&c.hp<c.maxHp*.35){
  const loose=c.metal?.door>.21&&c.metal.doorSide;
  c.doorSide=loose||((sy-c.y)*Math.cos(c.a)-(sx-c.x)*Math.sin(c.a)>0?1:-1);
 }
 if(c.hp===0&&perk(s,c,'revive')){
  s.perks={...s.perks,revive:0};c.hp=Math.min(35,c.maxHp);c.burning=0;
  if(advanced(s)){c.shield=2.3;c.frozen=0;}
  burst(s,c.x,c.y,'#88f7ff',24);event(s,'revive',c.x,c.y,c.id);return;
 }
 if(c.hp===0){
  if(s.night&&!c.sunk){
   // Match the missing wheel, the settling shell and the tire that rolls clear.
   // A centered blast or a fire can finish a previously damaged corner.
   const dx=sx-c.x,dy=sy-c.y,cs=Math.cos(c.a),sn=Math.sin(c.a);
   const nose=dx*cs+dy*sn,side=dy*cs-dx*sn;
   const front=Math.abs(nose)>1?nose>0:c.metal?.end===1;
   const left=Math.abs(side)>1?side<0:c.metal?.doorSide===-1;
   c.lostWheel=(front?2:0)+(left?1:0);
   const pile=s.night.wrecks||(s.night.wrecks=[]);
   pile.push({id:c.id,type:c.type,t:s.time,x:c.x,y:c.y,z:c.z||0,floor:c.roadZ||0,deck:c.deck??-1,
    a:c.a,vx:c.vx,vy:c.vy,paint:c.paint,lost:c.lostWheel,...(c.fit?{fit:c.fit}:{})});
  }
  Impact.leave(s,c);
  if(c.returns>0){
   c.returns--;c.backAt=s.time+2.5;
   // A hazard or self-inflicted wreck has no payback target. An attacker
   // gets recorded below only if this impact earned them the knockout.
   s.matchRules.drivers[c.id].foe=null;
  }
  if(s.full&&(s.humans||c.id)&&!c.sunk)salvage(s,c);
  burst(s,c.x,c.y,'#ff8a44',32,0,'panel',[c.id]);event(s,'wreck',c.x,c.y,c.id);
 }
}
function hitProp(s,p,n,vx,vy,onDetonate){if(p.broken||p.kind==='wall'||p.kind==='fountain')return;p.hp-=n;
 if(s.humans){const idx=s.props.indexOf(p);if(idx>=0){const list=s.dirtyProps||(s.dirtyProps=[]);if(!list.includes(idx))list.push(idx);}}
 if(p.hp>0)return;p.broken=true;p.brokenAt=s.time;const x=p.x+p.w/2,y=p.y+p.h/2;
 if(p.collapse&&s.night)Collapse?.trigger(s,onDetonate?.by);
 if(p.feature==='nightCollapse'){burst(s,x,y,'#ffc34c',16,p.baseZ,'barrier');return;}
 if(p.feature==='barrel'||p.feature==='pump'){burst(s,x,y,'#ff6d30',24,p.baseZ,'fuel');event(s,'blast',x,y,undefined,p.baseZ);if(onDetonate)onDetonate(x,y,p);return;}
 const drop=p.drop&&!s.fuse&&(!s.sprint||p.drop==='overdrive'||p.drop==='boost')&&(!s.mutators?.bumper||!supplies[p.drop]?.field);
 if(drop)s.pickups.push({x,y,kind:p.drop,permanent:false,ready:0,...(p.baseZ?{z:p.baseZ}:{})});
 if(p.feature==='signal'&&s.air){
  const a=s.air,by=onDetonate?.by,z=p.baseZ||0;
  if(p.model==='roadblock'){
   burst(s,x,y,'#ffb132',22,z,'barrier');
   pushEvent(s,{type:'laneOpen',car:by,x,y,z});
  }else if(p.model==='relay'){
   burst(s,x,y,'#ffca53',16,z,'sign');
   // Only you can cut the lights early. A rival who clips the relay just
   // knocks it down, and the blackout keeps its time.
   if(!(by>0)&&!s.mutators?.blackout&&!a.cut){a.intercept=true;a.darkAt=Math.min(a.darkAt,s.time+3.5);}
   pushEvent(s,{type:'switchOff',car:by,x,y,z});
  }else{
   // Let hitProp award a shutter's ordinary supply and mark its true
   // collision footprint as broken. A blast and a ram cannot pay twice.
   const door=s.props[a.shutter],gate=s.props[a.barrier];
   const opened=door&&!door.broken,unlatched=gate&&!gate.broken;
   if(unlatched)hitProp(s,gate,gate.hp,vx,vy,onDetonate);
   if(opened)hitProp(s,door,door.hp,vx,vy,onDetonate);
   burst(s,x,y,Signal.hardware[a.index][3],22,z,'sign');
   const hit=[];
   for(const c of s.cars){
    if(!c.hp||c.id===by||c.shield>0||c.juggernaut>0||c.safeUntil>s.time||apart(s,c,{x,y,z})>34)continue;
    const dx=c.x-x,dy=c.y-y,d=Math.hypot(dx,dy);
    if(d>315||lineBlocked(s,x,y,c.x,c.y))continue;
    const force=(1-d/420)/c.spec.mass,impulse=(p.model==='magnet'?-246:p.model==='hydrant'?228:145)*force/Math.max(1,d);
    c.vx+=dx*impulse;c.vy+=dy*impulse;
    if(p.model==='arcade')c.empStall=Math.max(c.empStall||0,1.35);
    if(p.model==='fossil')c.boost=Math.max(0,c.boost-38);
    if(p.model==='cinema'){c.cloak=0;c.spotted=3.5;c.cool=Math.max(c.cool,1.8);}
    if(p.model==='buoy'){c.vx*=.34;c.vy*=.34;c.stopBrake=.56;}
    if(p.model==='hydrant')c.burning=0;
    hit.push(c.id);
   }
   pushEvent(s,{type:'signalTrap',car:by,x,y,z,hit,opened:opened?door.name:''});
  }
  return;
 }
 if(p.feature==='setpiece'){
  burst(s,x,y,'#ffaa38',34);
  if(!s.sprint)s.pickups.push({x:x+38,y,kind:'repair',permanent:false,ready:0,...(p.baseZ?{z:p.baseZ}:{})});
  pushEvent(s,{type:'setpiece',x,y,trigger:p.trigger,name:p.name,by:onDetonate?.by});
  if(p.trigger==='wheel'&&!s.sprint)s.hazards.push({kind:'wheel',x,y,z:p.baseZ||0,vx:210,vy:115,r:58,life:14,trail:0});
  return;
 }
 burst(s,x,y,p.kind==='gate'?'#df638a':'#e0b46a',p.kind==='gate'?24:13,p.baseZ,p.visual||p.kind);
 if(p.kind==='kiosk'){const {left,right,top,bottom}=bounds(s),m=Math.max(1,Math.hypot(vx,vy));s.zones.push({x:clamp(x+46*vx/m,left+65,right-65),y:clamp(y+46*vy/m,top+65,bottom-65),r:35});}
 event(s,p.feature==='breakable'?'smash':p.kind==='gate'?'route':p.feature==='backdrop'?'backdrop':drop?'supply':'cover',x,y,undefined,p.baseZ);
}
// Contact-local damage. Store small, immutable poses so a replay can keep
// the earlier bend even if another car hits the same panel a second later.
function metalImpact(s,c,other,speed,kind,canRoll,ux,uy,pointX=c.x+ux*20,pointY=c.y+uy*20){
 if(speed<130||c.safeUntil>s.time||c.shield>0||c.juggernaut>0)return false;
 const m=c.metal||{hood:0,glass:0,door:0,bumper:0,wheel:0,impacts:0,dents:[],lamps:0,roof:0};
 const x=Math.cos(c.a),y=Math.sin(c.a),nose=x*ux+y*uy,cross=x*uy-y*ux;
 const front=Math.abs(nose),side=Math.abs(cross),mass=Math.sqrt((other?.spec.mass||1)/c.spec.mass);
 const k=clamp((speed-112)/610*mass,0,.52);
 const along=(pointX-c.x)*Math.cos(c.a)+(pointY-c.y)*Math.sin(c.a),
  across=-(pointX-c.x)*Math.sin(c.a)+(pointY-c.y)*Math.cos(c.a),
  localX=clamp(along/(Dynamics?.dimensions?.(c.type)?.[0]||32),-1,1),
  localY=clamp(across/(Dynamics?.dimensions?.(c.type)?.[1]||17),-1,1),
  dents=(m.dents||[]).slice();
 if(speed>145){
  const slot=dents.findIndex(d=>(d.x-localX)**2+(d.y-localY)**2<.09);
  const depth=clamp((dents[slot]?.depth||0)+k*(.55+side*.7),.035,1);
  if(slot>=0)dents[slot]={...dents[slot],depth};
  else{
   if(dents.length>=8)dents.splice(dents.reduce((j,d,i)=>d.depth<dents[j].depth?i:j,0),1);
   dents.push({x:localX,y:localY,depth});
  }
 }
 const q={...m,dents,impacts:m.impacts+1,
  hood:Math.min(1,m.hood+k*Math.max(0,nose)*1.2),
  glass:Math.min(1,m.glass+k*(.24+.68*front)),
  door:Math.min(1,m.door+k*side*1.4),
  bumper:Math.min(1,m.bumper+k*(front+.32*side)),
  wheel:Math.min(1,m.wheel+k*(.5*side+.12*front)),
  lamps:(m.lamps||0)|(nose>.5&&speed>165?(Math.abs(localY)<.16&&speed>320?3:localY<0?1:2):0)};
 if(side>.58&&(!m.doorSide||m.door<.25))q.doorSide=cross<0?-1:1;
 if(front>.58&&(!m.end||m.bumper<.25))q.end=nose<0?-1:1;
 if(nose>.45&&side>.09&&!m.lampSide)q.lampSide=cross<0?-1:1;
 if(canRoll&&side>.72&&speed*mass>(kind==='airborne'?380:330)&&!(m.rollUntil>s.time)){
  Object.assign(q,{rollAngle:Math.sign(cross)*TAU,rollStarted:s.time,rollDuration:1.25,
   rollRoofAt:.43,rollRoofDuration:.24,rollUntil:s.time+1.32});
  q.roof=clamp((m.roof||0)+k*.72,0,1);
  c.roofAt=s.time+q.rollRoofAt;
 }else if(other&&side>.45&&!(m.rollUntil>s.time)){
  // Off-centre clips yaw the struck car. A square front hit stays straight.
  c.spinOut=clamp((c.spinOut||0)-cross*(nose<0?-1:1)*k*(kind==='sideswipe'?2.5:1.65),-1.3,1.3);
 }
 c.metal=q;
 // Resting parts are scenery. Save their launch only, then solve the
 // bounce from the match clock, including when scrubbing a replay.
 if(speed>=185){
  const parts=s.metalDebris||(s.metalDebris=[]),count=Math.min(4,Math.floor(speed/86));
  for(let i=0;i<count&&parts.length<64;i++){
   const a=Math.atan2(uy,ux)+(i%2?-1:1)*(1.08+.31*i),v=31+(i*31+c.id*17)%76;
   parts.push({x:c.x+ux*15,y:c.y+uy*15,z:(c.z||0)+7+i*3,vx:Math.cos(a)*v+c.vx*.17,
    vy:Math.sin(a)*v+c.vy*.17,vz:44+i%3*18,size:1.5+(i%3)*.85,a,t:s.time,car:c.id,
    deck:c.deck??-1,floor:c.roadZ||0,paint:i%2?'#443d3a':c.paint});
  }
 }
 return true;
}
function metalWall(s,c,speed,nx,ny){
 if(!s.night||speed<130||c.metalWallAt>s.time-.45||!metalImpact(s,c,null,speed,'wall',false,-nx,-ny))return;
 c.metalWallAt=s.time;
 if(speed>=180)pushEvent(s,{type:'metalWall',kind:'wall',at:s.time,car:c.id,wall:'wall',
  speed,x:c.x,y:c.y,air:c.flight>0||(c.z||0)-(c.roadZ||0)>14});
}
function metalPair(s,a,b,v,share,nx,ny,pointX,pointY,sideA,sideB){
 sideA??=Math.abs(-Math.sin(a.a)*nx+Math.cos(a.a)*ny);
 sideB??=Math.abs(-Math.sin(b.a)*nx+Math.cos(b.a)*ny);
 const air=c=>c.flight>0||c.airVz>34||(c.z||0)-(c.roadZ||0)>14;
 const airborne=air(a)||air(b),cx=b.x-a.x,cy=b.y-a.y,dist=Math.hypot(cx,cy)||1,
  faceA=Math.abs(-Math.sin(a.a)*cx/dist+Math.cos(a.a)*cy/dist),
  faceB=Math.abs(-Math.sin(b.a)*cx/dist+Math.cos(b.a)*cy/dist),
  kind=airborne?'airborne':Math.cos(a.a-b.a)<-.62?'head-on':(faceA>.72)!==(faceB>.72)?'t-bone':
  faceA<.64&&faceB<.64?'head-on':'sideswipe';
 const roll=v>245&&(kind==='t-bone'||airborne);
 const hitA=metalImpact(s,a,b,v,kind,roll&&share<.42,nx,ny,pointX,pointY);
 const hitB=metalImpact(s,b,a,v,kind,roll&&share>.58,-nx,-ny,pointX,pointY);
 if(v>=180&&(hitA||hitB))pushEvent(s,{type:'metalImpact',at:s.time,a:a.id,b:b.id,speed:v,kind,air:airborne,
  x:(a.x+b.x)*.5,y:(a.y+b.y)*.5,roll:a.metal?.rollStarted===s.time||b.metal?.rollStarted===s.time});
}

// Wave arrivals use the painted grids, clear of the player and each other but
// close enough that the next fight starts promptly.
function arrivals(s,n){
 const p=s.cars[0],spots=s.starts?.length?s.starts.flat():[[170,435,0],[1345,500,Math.PI],[767,750,-Math.PI/2],[767,175,Math.PI/2]];
 const far=([x,y])=>Math.hypot(x-p.x,y-p.y),room=s.full?700:320,picked=[];
 const order=spots.slice().sort((a,b)=>(far(a)<room)-(far(b)<room)||(far(a)<room?far(b)-far(a):far(a)-far(b)));
 if(s.full&&s.onslaught&&!s.rush){
  // The starting grids are several districts apart. Fill gaps with clear
  // road centres, avoiding portals, jumps, bridges and lingering hazards.
  const {left,right,top,bottom}=bounds(s);
  const available=([x,y])=>{
   const d=Math.hypot(x-p.x,y-p.y),near=(q,r)=>Math.hypot(q.x-x,q.y-y)<r;
   return d>=550&&d<=1400&&x>left+50&&x<right-50&&y>top+50&&y<bottom-50&&
    !s.props.some(o=>!o.broken&&intersects(x,y,o,o.feature==='barrel'||o.feature==='pump'?125:46))&&
    !spawnRisk(s,x,y)&&!s.pickups.some(q=>near(q,75))&&
    !s.portals.some(q=>near(q,140))&&!s.pads.some(q=>near(q,120))&&
    !s.bridges.some(b=>{const [u,v]=Arenas.bridgeUV({x,y},b);return Math.abs(u)<b.reach+50&&Math.abs(v)<b.r+35;});
  };
  const nearby=order.filter(available);
  for(const [x,y] of roadSites(s,190))if(available([x,y]))nearby.push([x,y,Math.atan2(p.y-y,p.x-x)]);
  // Aim for about four seconds of driving at normal speed. Prefer a
  // clear approach ahead so the first rival isn't behind a building.
  const approach=([x,y])=>Math.abs(Math.hypot(x-p.x,y-p.y)-1150)+
   140*Math.abs(gap(Math.atan2(y-p.y,x-p.x),p.a))+(lineBlocked(s,p.x,p.y,x,y)?700:0);
  let lead,best=Infinity;
  for(const q of nearby){
   const cost=approach(q);
   if(cost<best){lead=q;best=cost;}
  }
  if(lead){picked.push(lead);if(n===1)return picked;}
  // The other drivers need room to flank without starting so close
  // behind that they can land a hit before the player can turn.
  nearby.sort((a,b)=>Math.abs(far(a)-1150)-Math.abs(far(b)-1150));
  for(const apart of [520,90])for(const q of nearby){
   if(picked.every(k=>Math.hypot(k[0]-q[0],k[1]-q[1])>=apart))picked.push(q);
   if(picked.length===n)return picked;
  }
 }
 for(const apart of [90,0])for(const q of order){
  if(picked.length===n)return picked;
  if(!picked.includes(q)&&picked.every(k=>Math.hypot(k[0]-q[0],k[1]-q[1])>=apart))picked.push(q);
 }
 return picked;
}
// Everything a wreck was in the middle of doing. A new arrival starts clean.
function refit(c){
 for(const k of ['exit','way','wayId','pursuit','detour','chargeUp','windup','tow','hopArc','fling','slamDue','equipped','fusion','grudge','doorSide','burnBy','bossKind','bossAct','bossNext','enraged','fareCharge','fareReady','fareRush','tiltWindow','stopPaddle','stopBrake'])delete c[k];
 for(const k of ['stuck','recoveryUntil','routeUntil','retry','rethink','nextPass','flight','flightBaseZ','charge','burnTick','energyCool','shieldCool','overdrive','ramBoost','spotted','ammo','seeker','scatter','napalm','mortar','rail','remote','armedRemote','hit','ram','warp','grade'])c[k]=0;
 c.breaker=false;c.boost=100;
}
// Boss Rush reuses the wave director. The final knockout ends the bout immediately.
function startRush(s){
 s.rush=true;s.boss=true;s.bossLine=['warden','surveyor','kiln'];
 s.cars.length=2;
 const kind=s.bossLine[0],b=BOSSES[kind],spec=GARAGE[b.type],hp=Math.round(spec.hp*b.tough);
 const car=s.cars[1],[x,y,a]=arrivals(s,1)[0],z=floorAt(s,x,y);
 Object.assign(car,{x,y,a,z,roadZ:z,deck:-1,vx:0,vy:0,spec,type:b.type,hp,maxHp:hp,boss:true,bossKind:kind,bossNext:4,rivalName:b.name});
}
function spawnRisk(s,x,y){
 return s.fires.some(f=>Math.hypot(x-f.x,y-f.y)<f.r+75)||s.mines.some(m=>Math.hypot(x-m.x,y-m.y)<105);
}
// A grid slot belongs to the same driver for the whole match. A fresh copy
// of their starting car discards damage, weapon timers and stale AI plans.
function gridSpot(s,spots){
 let best=-Infinity,point;
 for(const q of spots){
  const [x,y]=q;
  let room=Infinity;
  for(const c of s.cars)if(c.hp>0)room=Math.min(room,Math.hypot(c.x-x,c.y-y));
  if(room<85||s.hulks?.some(w=>Math.hypot(w.x-x,w.y-y)<86)||s.props.some(p=>!p.broken&&intersects(x,y,p,24)))continue;
  const risk=spawnRisk(s,x,y);
  // Leave room to accelerate but stay within reach of the fight.
  const score=(Number.isFinite(room)?Math.min(room,820)-Math.max(0,room-820)*.23:820)-(risk?2000:0);
  if(!point||score>best){best=score;point=q;}
 }
 return point;
}
// Full grids rotate the cast. Use car IDs for persistent
// history and grid slots for this match's stats, crowns and respawns.
function rivalStyle(spec){
 if(spec.special==='Rush Hour')return 'Chaser';
 if(spec.special==='Kickback')return 'Ricochet';
 if(spec.special==='Crossing Guard')return 'Roadblock';
 if(spec.mass>=1.5)return 'Bruiser';
 if(spec.max>=340)return 'Finisher';
 if(spec.turn>=3.3||spec.shape==='DELIVERY VAN')return 'Ambusher';
 return 'Survivor';
}
function fillGrid(s,spots,history,count){
 const fixed=c=>isHuman(s,c.id)||c.rivalName||(!s.humans&&(c.vendetta||c.id===s.rematch||c.id===s.invited));
 const pinned=s.cars.filter(fixed),reserved=new Set(pinned.map(c=>c.type));
 // Start at the arena's rotating guest. Stable sorting keeps its order for
 // unseen cars, including any new arrivals since the last save.
 const start=s.cars.find(c=>!fixed(c))?.type??0,order=history?.order||[];
 const guests=GARAGE.map((_,i)=>(start+i)%GARAGE.length).filter(type=>!reserved.has(type));
 guests.sort((a,b)=>order.indexOf(a)-order.indexOf(b));
 // Ten guests in five seats would alternate the same two teams forever.
 // Once everyone has appeared, trade one seat with the following group.
 // Rotate the other guests behind the first so the trade passes to a new
 // driver each time. The most overdue guest still always gets a seat.
 const seats=count-pinned.length;
 if(guests.length>seats&&guests.length%seats===0&&guests.every(t=>order.includes(t))){
  [guests[seats-1],guests[seats]]=[guests[seats],guests[seats-1]];
  const [next]=guests.splice(1,1);
  guests.splice(seats-1,0,next);
 }
 for(const c of s.cars){
  if(fixed(c))continue;
  const type=guests.shift(),spec=GARAGE[type];
  Object.assign(c,{type,spec,hp:spec.hp,maxHp:spec.hp});
 }
 // A twelfth entry is the house car. It shares a chassis, never a
 // career record. Named drivers always get their seats first.
 while(s.cars.length<count){
  const spot=gridSpot(s,spots);if(!spot)break;
  const house=!guests.length,type=house?s.cars[0].type:guests.shift(),[x,y,a]=spot,spec=GARAGE[type],z=floorAt(s,x,y);
  const c={...s.cars[0],id:s.cars.length,type,spec,x,y,a,z,roadZ:z,hp:spec.hp,maxHp:spec.hp};
  for(const key of ['paint','plate','glow','flame','horn','wrap','fit'])delete c[key];
  delete c.rivalName;
  if(house)Object.assign(c,{house:true,rivalName:'Pace Car',paint:'#eef2ec',glow:'#ff9028',plate:'PACE'});
  s.cars.push(c);
 }
 const seen=[...new Set(s.cars.slice(1).filter(c=>!c.house).map(c=>c.type))];
 for(const c of s.cars)if(c.id)c.tactic=rivalStyle(c.spec);
 // This is a pending result. Abandoning the fight must leave the save alone.
 return {order:order.filter(type=>!seen.includes(type)).concat(seen),feuds:{...history?.feuds}};
}
function setupMatch(s,count,returns,bounties=true,history,rematch,guest){
 // Hold a seat for the driver who ended the player's last run here. They
 // keep their normal tactics. Only a grudge takes up a hunter slot.
 if(!s.humans&&Number.isInteger(rematch)&&GARAGE[rematch]){
  let rival=s.cars.find(c=>c.id&&c.type===rematch);
  if(!rival){
   rival=s.cars.slice().reverse().find(c=>c.id&&!c.vendetta&&!c.rivalName);
   const spec=GARAGE[rematch];
   if(rival)Object.assign(rival,{type:rematch,spec,hp:spec.hp,maxHp:spec.hp});
  }
  if(rival)s.rematch=rival.id;
 }
 if(!s.humans&&Number.isInteger(guest)&&GARAGE[guest]&&guest!==s.cars[0].type){
  let seat=s.cars.find(c=>c.id&&c.type===guest);
  if(!seat){
   seat=s.cars.slice().reverse().find(c=>c.id&&!c.vendetta&&!c.rivalName&&c.id!==s.rematch);
   const spec=GARAGE[guest];
   if(seat)Object.assign(seat,{type:guest,spec,hp:spec.hp,maxHp:spec.hp});
  }
  if(seat)s.invited=seat.id;
 }
 const spots=s.starts?.flat()||s.cars.map(c=>[c.x,c.y,c.a]);
 const rivals=s.full&&[6,8,10,12].includes(count)?fillGrid(s,spots,history,count):null;
 s.hulks=[];
 s.weather=Impact.weather(s);
 // Extra clear road positions keep a fully occupied starting grid usable
 // as a respawn pool even if its original slots are covered by wrecks.
 if(!s.full)for(let x=95;x<WIDTH-75;x+=155)for(let y=95;y<HEIGHT-75;y+=155){
  if(!s.props.some(p=>intersects(x,y,p,48)))spots.push([x,y,Math.atan2(HEIGHT/2-y,WIDTH/2-x)]);
 }
 if(s.full)for(const {pts} of s.roads){
  for(let i=2;i<pts.length;i+=2){
   const [x,y,u,v]=pts.slice(i-2,i+2),len=Math.hypot(u-x,v-y);
   if(len<350)continue;
   const a=Math.atan2(v-y,u-x);
   for(let d=165;d<len-80;d+=450){
    const px=x+(u-x)*d/len,py=y+(v-y)*d/len;
    if(px<s.bounds.left+70||px>s.bounds.right-70||py<s.bounds.top+70||py>s.bounds.bottom-70)continue;
    if(!s.props.some(p=>intersects(px,py,p,52)))spots.push([px,py,a]);
   }
  }
 }
 if(!s.humans&&rivals&&Number.isInteger(guest)&&GARAGE[guest]&&!s.invited&&guest!==s.cars[0].type){
  const seat=s.cars.find(c=>c.id&&c.type===guest)||s.cars[5];
  if(seat){
   const spec=GARAGE[guest];
   if(seat.type!==guest){
    const seen=s.cars.slice(1,-1).map(c=>c.type).concat(guest);
    rivals.order=(history?.order||[]).filter(t=>!seen.includes(t)).concat(seen);
    Object.assign(seat,{type:guest,spec,hp:spec.hp,maxHp:spec.hp,tactic:rivalStyle(spec)});
   }
   s.invited=seat.id;
  }
 }
 // Statistics belong to drivers. A wreck replaces the car, never the driver.
 const drivers=s.cars.map(()=>({dealt:0,kos:0,crowns:0,paybacks:0,heat:0,foe:null}));
 s.matchRules={count:s.cars.length,returns,spots,drivers,bounties,nextCrown:7};
 if(rivals&&!s.humans)s.matchRules.rivals=rivals;
 if(returns){
  for(const c of s.cars)c.returns=returns;
  s.matchRules.fresh=s.cars.map(c=>({...c}));
 }
}
const contender=c=>c.hp>0||!!c.backAt;
// Only actual armor loss from a credited attack counts toward the next bounty.
function contestHit(s,victim,by,loss,kind){
 const rules=s.matchRules,driver=rules.drivers[by];
 if(!driver||rules.done||by===victim.id)return;
 if(s.night&&!s.humans&&loss>0&&by>0&&victim.id>0&&kind!=='burn'){
  const pair=s.night.pact;
  if(pair&&pair.until>s.time&&!pair.broken&&
     (pair.car===by&&pair.ally===victim.id||pair.ally===by&&pair.car===victim.id))
   turnCoat(s,s.cars[by],victim,'hit');
 }
 driver.dealt+=loss;driver.heat+=loss;
 if(victim.hp)return;
 driver.kos++;
 // Only another rival can start a feud. Player grudges are tracked separately.
 if(rules.rivals&&!s.humans&&by>0&&victim.id&&!victim.house&&!s.cars[by].house){
  const feuds=rules.rivals.feuds,winner=s.cars[by].type;
  if(feuds[winner]===victim.type)delete feuds[winner];
  feuds[victim.type]=winner;
 }
 if(s.crown?.id===victim.id)rules.claim=by;
 if(driver.foe===victim.id&&s.cars[by].hp>0){
  driver.foe=null;driver.paybacks++;
  event(s,'payback',victim.x,victim.y,by);
  if(s.night)s.events.at(-1).target=victim.id;
 }
 if(victim.backAt)rules.drivers[victim.id].foe=by;
}
// Settle after all strikes in the tick. A mutual wreck has no surviving
// claimant. A crown on a wrecked car never follows it through a respawn.
function crownTick(s,field){
 const rules=s.matchRules,drivers=rules.drivers;
 const active=s.humans?field>2:contender(s.cars[0]);
 if(s.crown){
  const marked=s.cars[s.crown.id],held=marked.hp>0&&s.time>=s.crown.end;
  if(marked.hp&&!held&&field>2&&active)return;
  const winner=held?marked:s.cars[rules.claim];
  if(winner?.hp>0){
   drivers[winner.id].crowns++;
   winner.boost=100;winner.alt=0;
   if(winner.type===8){winner.fareCharge=1;winner.fareReady=s.time+3;}
   event(s,held?'defended':'claimedCrown',winner.x,winner.y,winner.id);
  }
  rules.lastCrown=marked.id;rules.nextCrown=s.time+9;
  delete rules.claim;delete s.crown;
 }
 if(field<=2||!active||s.time<rules.nextCrown)return;
 // Give a new driver the spotlight each time. Don't mark a protected
 // respawn or expose a cloaked car. Wait for a hit in a quiet opening.
 const eligible=s.cars.filter(c=>c.hp>0&&!(c.safeUntil>s.time||c.cloak>0)&&drivers[c.id].heat>0);
 if(!eligible.length){rules.nextCrown=s.time+.5;return;}
 // Leave out anybody too far off to reach in time, as long as a nearer rival
 // could wear it. Across the map a crown is only a timer on the dash.
 const people=s.humans?s.cars.filter(c=>c.hp>0&&isHuman(s,c.id)):[s.cars[0]];
 const near=eligible.filter(c=>people.some(p=>Math.hypot(c.x-p.x,c.y-p.y)<3500)),pool=near.some(c=>s.humans||c.id)?near:eligible;
 pool.sort((a,b)=>Number(a.id===rules.lastCrown)-Number(b.id===rules.lastCrown)||drivers[b.id].heat-drivers[a.id].heat);
 const c=pool[0];
 for(const d of drivers)d.heat=0;
 s.crown={id:c.id,span:15,end:s.time+15};
 event(s,'crowned',c.x,c.y,c.id);
}
// A first match is plain driving and shooting for a while. The crown, the pacts
// between rivals and the radio contest all wait their turn.
function easeIn(s,until=30){
 const rules=s.matchRules,air=s.broadcast,wait=air?Math.max(0,s.time+until-air.starts):0;
 if(rules)rules.nextCrown=Math.max(rules.nextCrown,s.time+until);
 if(s.night)s.night.nextPact=Math.max(s.night.nextPact||0,s.time+until);
 if(air){air.starts+=wait;air.end+=wait;}
}
function advanceMatch(s){
 const rules=s.matchRules;
 // Somebody who is out can stay and watch. Rivals still come back from a
 // respawn, but the crown, the duel and the result are settled.
 if(rules.done&&!s.watching)return;
 for(const c of s.cars)if(c.backAt&&s.time>=c.backAt){
  const spot=gridSpot(s,rules.spots);if(!spot)continue;
  const [x,y,heading]=spot,b=bounds(s);
  const cx=s.humans?(b.left+b.right)/2:s.cars[0].x,cy=s.humans?(b.top+b.bottom)/2:s.cars[0].y;
  const a=Number.isFinite(heading)?heading:Math.atan2(cy-y,cx-x),z=floorAt(s,x,y);
  s.cars[c.id]={...rules.fresh[c.id],x,y,a,z,roadZ:z,vx:0,vy:0,returns:c.returns,safeUntil:s.time+2};
  if(s.stopLines)s.stopLines=s.stopLines.filter(line=>line.owner!==c.id);
  s.remotes=s.remotes.filter(m=>m.owner!==c.id);
  for(const r of s.cars)if(r.tow?.id===c.id)delete r.tow;
  s.checkHunters=s.checkChase=0;
  event(s,'respawn',x,y,c.id);
 }
 if(rules.done)return;
 const field=s.cars.filter(contender);
 if(rules.bounties)crownTick(s,field.length);
 for(const d of rules.drivers)if(d.foe!==null&&!contender(s.cars[d.foe]))d.foe=null;
 if(!s.duel&&field.length===2&&(s.humans||contender(s.cars[0]))){
  s.duel={id:field[1].id,at:s.time};
  event(s,'showdown',field[1].x,field[1].y,field[1].id);
 }
 if(s.humans?field.length<=1:(!contender(s.cars[0])||field.length===1&&s.cars[0].hp>0)){
  rules.done=true;rules.finishedAt=s.time;rules.left=field.length;
 }
}
function outcome(s){if(s.explore)return null;
 if(s.race)return s.race.done?(s.race.winner===null?'draw':s.race.winner===0?'win':'loss'):null;
 if(s.convoy)return s.convoy.done?(s.convoy.winner===s.convoy.team[0]?'win':'loss'):null;
 if(s.rush)return !s.cars[0].hp?'loss':s.wave===s.bossLine.length&&!s.cars[1].hp?'win':null;
 if(s.onslaught)return s.cars[0].hp<=0?'loss':null;
 const alive=s.cars.filter(contender);
 if(s.humans){
  if(alive.length>1)return null;
  if(!alive.length){s.mpWinner=null;return 'draw';}
  if(alive[0].backAt)return null;
  s.mpWinner=alive[0].id;
  return 'done';
 }
 if(!alive.length)return 'draw';
 if(!contender(s.cars[0]))return 'loss';
 if(s.cars[0].backAt)return null;
 return alive.length===1?'win':null;
}
function intersects(x,y,p,r=19){const px=clamp(x,p.x,p.x+p.w),py=clamp(y,p.y,p.y+p.h);return (x-px)**2+(y-py)**2<r*r;}
function lineBlocked(s,x,y,tx,ty){if(s.full&&Arenas.rolling?.(s)&&Arenas.crest(s,x,y,floorAt(s,x,y),tx,ty,floorAt(s,tx,ty)))return true;const list=queryProps(s,x,y,tx,ty,22);const n=Math.ceil(Math.hypot(tx-x,ty-y)/47);for(let i=1;i<n;i++){const p=i/n,qx=x+(tx-x)*p,qy=y+(ty-y)*p;for(let j=0;j<list.length;j++){const q=list[j];if(!q.broken&&q.kind!=='crate'&&intersects(qx,qy,q,22))return true;}}return false;}
// Routing treats shutters and boxes as break-through options, not dead ends.
const mallRoad=[[285,150],[480,150],[1060,150],[1240,150],[1240,785],[1060,785],[480,785],[285,785],[290,465],[475,465],[1060,465],[1240,465],[665,340],[900,340],[680,574],[920,574]];
function clearLane(s,x,y,u,v){
 const dx=u-x,dy=v-y;
 for(const p of queryProps(s,x,y,u,v,23)){if(p.kind!=='wall'&&p.kind!=='fountain')continue;
  let lo=0,hi=1;
  for(const [pos,d,min,max] of [[x,dx,p.x-23,p.x+p.w+23],[y,dy,p.y-23,p.y+p.h+23]]){
   if(Math.abs(d)<1e-6){if(pos<min||pos>max){lo=2;break;}}
   else{const a=(min-pos)/d,b=(max-pos)/d;lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));}
  }
  if(lo<=hi){
   if(!s.arena&&!advanced(s))return false;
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
// Backing away from the same wreck twice means the line past it is closed,
// often by a wall behind it. Go round by whichever side has room.
function roundWreck(s,c,goal){
 const last=c.jam;c.jam={x:c.x,y:c.y,t:s.time};
 if(!last||s.time-last.t>5||Math.hypot(c.x-last.x,c.y-last.y)>80)return;
 let h=null,best=115;
 for(const q of s.hulks){const d=Math.hypot(q.x-c.x,q.y-c.y);if(d<best){best=d;h=q;}}
 if(!h)return;
 const a=Math.atan2(h.y-c.y,h.x-c.x),lean=gap(Math.atan2(goal.y-c.y,goal.x-c.x),a)<0?-1:1;
 for(const side of [lean,-lean]){
  const x=h.x-Math.sin(a)*side*96,y=h.y+Math.cos(a)*side*96;
  if(!Arenas.passable(s,c,{x,y},24)||s.hulks.some(q=>q!==h&&Math.hypot(q.x-x,q.y-y)<70))continue;
  c.around={x,y,until:s.time+2.4};return;
 }
}
function waypoint(s,c,target){
 if(s.full)return Arenas.route(s,c,target);
 if(clearLane(s,c.x,c.y,target.x,target.y)){c.way=null;return target;}
 if(c.way&&c.wayId===target.id&&s.time<c.routeUntil&&Math.hypot(c.way.x-c.x,c.way.y-c.y)>48)return c.way;
 const paths=s.arena==='suburbs'?suburbsRoad:s.arena==='ironworks'?ironRoad:s.arena==='drivein'?driveRoad:s.chapter==='last-admission'?admissionRoad:s.arena==='fossil'?fossilRoad:mallRoad;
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
function wallContact(s,c,p,x=c.x,y=c.y){
 if(p.bridge>=0){
  // The end of a ramp is an open approach, not a wall. roadHeight
  // changes decks when the axle, rather than the bumper, reaches it.
  const b=s.bridges[p.bridge],[u,v]=Arenas.bridgeUV({x,y},b);
  if(Math.abs(u)>=b.reach&&Math.abs(v)<=b.r-21)return null;
 }
 return Dynamics.wall(c,p,x,y);
}
function safePush(s,c,x,y){
 const {left,right,top,bottom}=bounds(s);
 x=clamp(x,left+22,right-22);y=clamp(y,top+22,bottom-22);
 if(c.deck>=0){const b=s.bridges[c.deck];if(Math.abs(Arenas.bridgeUV({x,y},b)[1])>b.r-21)return false;}
 for(const p of queryProps(s,x,y,x,y,46)){
  if(!p.broken&&!onDeck(c,p)&&wallContact(s,c,p,x,y))return false;
 }
 c.x=x;c.y=y;return true;
}
// A pushed wreck follows the same ramp entrances and exits as a driver.
// Preserve its height above the road while the shell is still falling.
function moveWreck(s,h,x,y){
 const ox=h.x,oy=h.y;
 if(!safePush(s,h,x,y))return false;
 if(!s.full||h.hp>0)return true;
 const air=Math.max(0,h.z-h.roadZ);
 if(h.deck<0)for(const [i,b] of s.bridges.entries()){
  const [u,v]=Arenas.bridgeUV(h,b),old=b.vertical?oy-b.y:ox-b.x;
  if(Math.abs(v)<=b.r-21&&Math.abs(old)>=b.reach+19&&Math.abs(u)<b.reach+19){h.deck=i;break;}
 }
 const b=s.bridges[h.deck],u=b?Arenas.bridgeUV(h,b)[0]:0;
 if(b&&Math.abs(u)>b.reach+24)h.deck=-1;
 h.roadZ=h.deck>=0?Arenas.elevation(b,u):floorAt(s,h.x,h.y);
 h.z=h.roadZ+air;
 return true;
}
function hairpinExit(s,c,a){
 const [ux,uy]=dir(a),{left,right,top,bottom}=bounds(s);
 for(let d=12;d<=96;d+=12){
  const x=c.x+ux*d,y=c.y+uy*d;
  if(x<left+24||y<top+24||x>right-24||y>bottom-24||s.props.some(p=>!p.broken&&intersects(x,y,p,23)))return false;
 }
 return true;
}
// Give a driver time to follow a line. Drop it for a much closer threat
// or a clear shot when the original target ducks behind a solid wall.
// A full-map match opens gently on Easy and Normal. Rivals start on each other,
// and only a car the player has just hit, or one with a grudge, comes for them.
function welcome(s){
 const calm=!s.humans&&s.full&&!s.onslaught&&SKILLS[s.skill]?.calm;
 return !calm||s.time>=calm*3?3:s.time<calm?0:1;
}
// Keep one rival in pursuit when a long run separates the field.
// Pick the best intercept each second. The others can finish their own
// fights. Cars still use the same top speeds and boost costs as the player.
function assignChase(s){
 if(s.humans)return;
 const p=s.cars[0];
 if(!p.hp||s.time<s.checkChase)return;
 if(!welcome(s)){s.chaser=-1;return;}
 let closest=Infinity,best=Infinity;
 let id=-1;
 const moving=Math.hypot(p.vx,p.vy)>120;
 for(const c of s.cars){
  if(!c.id||!c.hp)continue;
  const d=Math.hypot(p.x-c.x,p.y-c.y);
  closest=Math.min(closest,d);
  const t=moving?Math.min(2.65,d/432):0;
  const score=Math.hypot(p.x+t*p.vx-c.x,p.y+t*p.vy-c.y)+d*.25-(c.id===s.chaser?210:0);
  if(score<best){best=score;id=c.id;}
 }
 s.checkChase=s.time+.85;
 s.chaser=closest>665?id:-1;
}
function intercept(s,c,t){
 if(c.deck>=0||t.deck>=0||Math.hypot(t.vx,t.vy)<95)return t;
 const range=Math.hypot(t.x-c.x,t.y-c.y);
 if(range<350)return t;
 // A pursuer already beside the target cuts ahead into its lane. A car
 // trailing directly behind closes the gap instead of overshooting.
 const speed=Math.hypot(t.vx,t.vy);
 const side=((c.x-t.x)*t.vy-(c.y-t.y)*t.vx)/(speed*range);
 const dt=Math.abs(side)>.52?Math.min(2.35,range/355):Math.min(1.45,(range-330)/570),b=s.bounds;
 const x=clamp(t.x+t.vx*dt,b.left+40,b.right-40),y=clamp(t.y+t.vy*dt,b.top+40,b.bottom-40);
 const ahead={x,y,id:t.id};
 return Arenas.passable(s,t,ahead,28)&&Math.hypot(ahead.x-c.x,ahead.y-c.y)<range*1.32?ahead:t;
}
// Choose who may hunt the player. Favor cars already in the chase, the pursuer
// assigned above and anyone the player has just hit, so a fight never goes cold.
function assignHunters(s){
 if(s.humans)return;
 const base=SKILLS[s.skill]?.hunters??3;
 const cap=s.onslaught?(s.skill==='easy'?(s.wave>=7?3:s.wave>=4?2:1):s.skill==='normal'?(s.wave>=7?3:2):base):base;
 if(cap>=3){s.hunters=null;return;}
 if(s.hunters&&s.time<s.checkHunters)return;
 s.checkHunters=s.time+.6;
 const some=welcome(s);
 if(!some){s.hunters=s.cars.filter(c=>c.id&&c.hp>0&&(c.vendetta||c.grudge>s.time)).slice(0,cap).map(c=>c.id);return;}
 const p=s.cars[0],old=s.hunters||[];
 const cost=c=>c.vendetta?-Infinity:Math.hypot(c.x-p.x,c.y-p.y)-(old.includes(c.id)?170:0)-(c.id===s.chaser?400:0)-(c.grudge>s.time?600:0);
 s.hunters=s.cars.filter(c=>c.id&&c.hp>0).sort((a,b)=>cost(a)-cost(b)).slice(0,Math.min(cap,some)).map(c=>c.id);
}
// The pact is local to one match. Revenge uses the existing payback
// ledger, so it works through a replacement car just like any other feud.
function breakPact(s,reason){
 const n=s.night,p=n?.pact;
 if(!p)return;
 p.broken=true;p.until=s.time;n.pact=null;
 const c=s.cars[p.car];
 event(s,'pactBroken',c.x,c.y,p.car);
 Object.assign(s.events.at(-1),{target:p.target,ally:p.ally,reason});
}
function turnCoat(s,c,partner,reason){
 breakPact(s,'betrayal');
 partner.nightRevenge={id:c.id,until:s.time+12};
 s.matchRules.drivers[partner.id].foe=c.id;
 c.pursuit={id:partner.id,until:s.time+1.4};delete partner.pursuit;
 event(s,'betrayal',c.x,c.y,c.id);
 Object.assign(s.events.at(-1),{target:partner.id,ally:partner.id,reason});
}
function nightField(s){
 const n=s.night;
 if(!n||!s.matchRules||s.matchRules.done||s.onslaught||s.rush||s.fuse||s.explore)return;
 const legal=c=>c?.hp>0&&!(c.safeUntil>s.time||c.cloak>0);
 const p=n.pact;
 if(s.humans&&p)breakPact(s,'out');
 else if(p&&(p.until<=s.time||![p.car,p.ally,p.target].every(i=>legal(s.cars[i]))))breakPact(s,p.until<=s.time?'time':'out');
 if(n.until>s.time)return;
 n.until=s.time+1.2;
 const drivers=s.matchRules.drivers;
 const score=c=>{
  const d=drivers[c.id];
  return d.kos*210+d.dealt*.52+d.crowns*105;
 };
 const field=s.cars.filter(legal).sort((a,b)=>score(b)-score(a)||a.id-b.id);
 // No pile-on at the starting line. Require a real lead, not a tie
 // broken by slot order, or a comparison between different armor caps.
 const leader=field[0],next=leader&&score(leader)>=35&&score(leader)-score(field[1]||leader)>=12?leader.id:-1;
 if(n.leader!==next){
  const previous=n.leader;n.leader=next;
  if(next>=0){
   event(s,'nightFocus',leader.x,leader.y,next);
   Object.assign(s.events.at(-1),{target:next,previous,reason:previous==null?'lead':'shift'});
  }
  if(n.pact&&n.pact.target!==next)breakPact(s,'lead');
 }
 if(s.humans||next<0||field.length<4||n.pact||s.boss||s.time<(n.nextPact||0))return;
 // No new hunter slots. Respect an active vendetta, cloak and opening grace.
 const eligible=c=>c.id&&c.id!==next&&!(c.nightRevenge?.until>s.time)&&
  (next?!(c.vendetta||c.id===s.chaser):s.skill!=='easy'&&(!s.hunters||s.hunters.includes(c.id)));
 const distance=c=>Math.hypot(c.x-leader.x,c.y-leader.y);
 // A truce lasts eight seconds. Don't announce one from another district.
 // One car should already be engaging, with its ally a few seconds away.
 const rivals=field.filter(eligible).sort((a,b)=>distance(a)-distance(b));
 if(rivals.length<2||distance(rivals[0])>760||distance(rivals[1])>1280)return;
 const a=rivals[0],b=rivals[1];
 n.nextPact=s.time+15;n.pact={car:a.id,ally:b.id,target:next,since:s.time,until:s.time+8.2,broken:false};
 n.pacts={[a.id]:n.pact,[b.id]:n.pact};
 delete a.pursuit;delete b.pursuit;
 event(s,'pactFormed',a.x,a.y,a.id);
 Object.assign(s.events.at(-1),{target:next,ally:b.id,reason:'leader'});
}
// Target lead in seconds, flank offset, steering gain, power slide angle,
// willingness to hunt the leader. No free boost, health, aim or speed.
const driving=[
 [.09,-42,2.09,.87,54],    // Frankie slips past on the inside.
 [0,0,1.6,1.36,70],        // Calder stays in line for the hook.
 [-.09,63,1.95,1.14,48],   // June swings wide for a rear decoy.
 [.38,0,2.12,.88,58],      // The Surveyor cuts across the next turn.
 [.03,0,1.61,1.24,43],     // Marrow looks for the weakest car.
 [.14,0,1.56,1.48,100],    // Kiln commits to a straight charge.
 [.19,-60,1.87,1.07,49],   // Rosie sweeps in for the wave.
 [.07,76,2.08,.81,80],     // Johnny comes alongside to fire.
 [-.23,0,1.78,1.04,61],    // Mona follows the slipstream.
 [.18,-51,2.28,.73,64],    // Kit takes sharp banks.
 [.32,0,1.48,1.53,85]      // Knox blocks the crossing.
];
function cutIn(s,c,t,style,d){
 if(d<105||d>355||!sameStreet(c,t)||Math.abs(t.vx)+Math.abs(t.vy)<40)return;
 const [lead,offset]=style,side=offset*clamp((d-105)/90,0,1)/d;
 const q={x:t.x+t.vx*lead-(t.y-c.y)*side,y:t.y+t.vy*lead+(t.x-c.x)*side};
 if(Arenas.passable(s,c,q,28)&&clearLane(s,c.x,c.y,q.x,q.y))return q;
}
// A cloak hides a car from anybody who is not beside it. Fog hides every car
// that keeps quiet, and rivals then search where they last had it.
const hidden=(s,q,d)=>{
 if(advanced(s)&&q.cloak>0&&d>95)return true;
 const sight=s.element&&Impact.rules(s).sight;
 return !!sight&&d>sight&&!(q.seenUntil>s.time);
};
function lastSeen(s,c,q){
 const old=c.lost;
 if(!old||old.id!==q.id||s.time>old.until||Math.hypot(old.x-c.x,old.y-c.y)<130)c.lost={id:q.id,x:q.x,y:q.y,until:s.time+5};
 return {...q,x:c.lost.x,y:c.lost.y,vx:0,vy:0};
}
function opponent(s,c){
 // A grudge uses one of the allowed hunter slots, even at long range.
 const eligible=s.humans||!s.hunters||s.hunters.includes(c.id);
 if(!s.humans&&!allies(s,0,c.id)&&!protectedCar(s,s.cars[0])&&(c.vendetta||s.full&&c.id===s.chaser)&&(!s.vendetta||eligible)&&s.cars[0].hp&&!(s.cars[0].cloak>0&&Math.hypot(s.cars[0].x-c.x,s.cars[0].y-c.y)>95)&&!(s.element&&hidden(s,s.cars[0],Math.hypot(s.cars[0].x-c.x,s.cars[0].y-c.y))))return s.cars[0];
 const distance=q=>Math.hypot(q.x-c.x,q.y-c.y);
 const enemy=q=>q.id!==c.id&&q.hp>0&&!allies(s,c.id,q.id)&&!protectedCar(s,q);
 const visible=s.cars.filter(q=>enemy(q)&&!hidden(s,q,distance(q)));
 let pool=visible.length?visible:s.cars.filter(enemy);
 if(!s.humans&&!eligible&&(pool.length>1||s.vendetta))pool=pool.filter(q=>q.id);
 if(!s.humans&&s.vendetta&&advanced(s)&&s.cars[0].cloak>0&&distance(s.cars[0])>95)pool=pool.filter(q=>q.id);
 // Pursue a nearby bounty when both choices are viable. Keep hunter
 // limits, the opening grace period and a grudge's priority intact.
 const nemesis=s.humans?undefined:s.matchRules?.rivals?.feuds[c.type];
 const night=s.night,pact=s.humans?null:night?.pacts?.[c.id];
 const pactLive=pact&&!pact.broken&&pact.until>s.time;
 const partner=pact?.car===c.id?s.cars[pact.ally]:pact?.ally===c.id?s.cars[pact.car]:null;
 const leader=night&&s.cars[night.leader];
 // Voltage, Fuse and Mona will turn on a pact when its target is almost out
 // and the former teammate is close. This is a deliberate, visible choice.
 if(pactLive&&partner?.hp>0&&leader?.hp>0&&!(partner.safeUntil>s.time)&&!(leader.safeUntil>s.time)&&
    !(advanced(s)&&partner.cloak>0&&distance(partner)>95)&&[7,8,9].includes(c.type)&&
    s.time-pact.since>3.4&&leader.hp/leader.maxHp<.3&&distance(partner)<430&&
    distance(leader)>distance(partner)*1.25){
  turnCoat(s,c,partner,'finish');
  return partner;
 }
 const cost=q=>{
  const range=distance(q);
  if(q.cloak>0)return range;
  const crown=s.crown?.id===q.id?185:0;
  // A preferred target still has to be in the legal pool. Never mistake a
  // player driving the same model for the rival who earned the feud.
  const revenge=q.id&&q.type===nemesis?155:0;
  const finish=c.tactic==='Finisher'&&range<510&&q.hp<q.maxHp*.35?110:0;
  const leadBias=night&&q.id===night.leader?driving[c.type][4]:0;
  const focusBias=pactLive&&q.id===pact.target?620:0;
  const ally=pact?.car===c.id?pact.ally:pact?.ally===c.id?pact.car:-1;
  const allyBias=pactLive&&q.id===ally?640:0;
  const revengeBetrayed=c.nightRevenge?.until>s.time&&q.id===c.nightRevenge.id?165:0;
  const weaken=night&&c.type===4&&q.hp<q.maxHp*.3?45:0;
  return range+allyBias-Math.max(crown,q.safeUntil>s.time?0:Math.max(revenge,finish,weaken,leadBias+focusBias,revengeBetrayed));
 };
 const nearest=pool.sort((a,b)=>cost(a)-cost(b))[0];
 if(!advanced(s)||!nearest)return nearest;
 const current=s.cars[c.pursuit?.id];
 if(current?.hp&&pool.includes(current)&&s.time<c.pursuit.until&&!(pactLive&&current===partner)){
  if(current===nearest)return current;
  const open=q=>clearLane(s,c.x,c.y,q.x,q.y);
  if(distance(current)<distance(nearest)+110&&(open(current)||!open(nearest)))return current;
 }
 c.pursuit={id:nearest.id,until:s.time+1.1};
 return nearest;
}
// Separate normal speed (impact) from tangential speed (scrape). On a
// rounded corner the contact normal can point along both axes.
// Bias a glancing hit down the wall. At a corner, leave on the inward diagonal.
function kickback(s,c,speed,nx,ny,x,y){
 if(c.type!==9||!(c.tiltWindow>0)||c.empStall>0||c.frozen>0||speed<=48||c.vx*nx+c.vy*ny>=0)return false;
 const sign=c.vy*nx-c.vx*ny<0?-1:1,mag=Math.min(430,speed*1.08);
 const corner=nx&&ny,normal=corner?Math.SQRT1_2:.35,tangent=corner?0:sign*Math.sqrt(1-normal*normal);
 c.vx=(nx*normal-ny*tangent)*mag;c.vy=(ny*normal+nx*tangent)*mag;
 c.a=Math.atan2(c.vy,c.vx);c.x=x;c.y=y;c.tiltWindow=0;
 if(!s.humans&&!c.id&&s.tricks&&!s.mutators?.bumper){charge(s,c);ext.LCRAirwaves.rebound(s);}
 c.boost=Math.min(100,c.boost+18);c.ramBoost=Math.max(c.ramBoost||0,1.2);event(s,'tiltRebound',x,y,c.id);
 Object.assign(s.events.at(-1),{nx,ny,angle:c.a,tangent:sign,magnitude:mag});
 return true;
}
function wallResponse(s,c,p,ox,oy,speed,dt,report,contact){
 // Resolve penetration along the struck face, including a corner that
 // turned into a wall while the centre of the car barely moved.
 const {nx,ny,depth}=contact;
 const x=c.x+nx*(depth+.03),y=c.y+ny*(depth+.03);
 c.x=ox;c.y=oy;
 safePush(s,c,x,y);
 let hit=speed;
 if(advanced(s)||s.night){
  // At an outside corner, the shortest separation can be perpendicular
  // to the incoming motion. Measure the blow on the approach bearing.
  const dx=ox-clamp(ox,p.x,p.x+p.w),dy=oy-clamp(oy,p.y,p.y+p.h),d=Math.hypot(dx,dy);
  const hx=dx&&dy?dx/d:nx,hy=dx&&dy?dy/d:ny;
  const normal=Math.max(0,-(hx*c.vx+hy*c.vy));
  if(p.kind==='wall')metalWall(s,c,normal,hx,hy);
  if(advanced(s)){
   hit=normal;
   c.vx+=1.28*hit*hx;c.vy+=1.28*hit*hy;
  }
 }
 if(!advanced(s)){c.vx*= -.28;c.vy*= -.28;}
 if(hit>230&&!c.ram){
  report(c,Math.round((hit-210)*.055),'wall',hit,clamp(ox,p.x,p.x+p.w),clamp(oy,p.y,p.y+p.h));c.ram=.25;burst(s,c.x,c.y,'#e88f56',5,0,'panel',[c.id]);
 }
}
// Break contact before taking another run. Pick an open side of the
// fight, avoiding solid scenery and the ends of the lot.
function passExit(s,c,target,d){
 if(c.exit){
  if(s.time<c.exit.until && Math.hypot(c.x-c.exit.x,c.y-c.exit.y)>54)return c.exit;
  c.exit=null;
 }
 if(d>83||s.time<c.nextPass||c.stuck>.2)return null;
 const {left,right,top,bottom}=bounds(s);
 const side=(c.id%2?1:-1),cross=gap(Math.atan2(target.y-c.y,target.x-c.x),c.a);
 let score=0;
 for(const turn of [0,side*.83,-side*.83,side*1.44,-side*1.44,side*2.15,-side*2.15]){
  const a=c.a+turn,x=clamp(c.x+Math.cos(a)*250,left+50,right-50),y=clamp(c.y+Math.sin(a)*250,top+50,bottom-50);
  const away=Math.cos(gap(cross,turn));
  if(away>.66||!clearLane(s,c.x,c.y,x,y))continue;
  const cost=Math.hypot(x-c.x,y-c.y)-Math.abs(turn)*42-away*45;
  if(cost>score){score=cost;c.exit={x,y,until:s.time+1.42};}
 }
 c.nextPass=s.time+2.5;
 return c.exit;
}
// Reconsider longer detours a few times a second. Follow the normal route
// graph between decisions, including its shortcuts around solid buildings.
function detour(s,c,d){
 const current=c.detour;
 if(current&&(current.ready===Infinity||current.expires<=s.time))c.detour=null;
 if(s.time<c.rethink)return c.detour;
 c.rethink=s.time+.38+c.id*.034;
 let pick=null,best=Infinity;
 const hurt=c.hp<c.maxHp*(c.tactic==='Survivor'?.56:.48);
 for(const p of s.pickups){
  // The radio gives the player a head start. Nearby rivals can still
  // take the drop immediately if they drive through after touchdown.
  if(p.deck>=0||p.ready>s.time+(p.cargo?3.1:0)||p.expires<=s.time)continue;
  const repair=hurt&&p.kind==='repair',gun=supplies[p.kind];
  if(!repair&&!(p.cargo||p.salvage&&gun.field&&d>180))continue;
  if(gun.field&&c[gun.field]>=gun.cap)continue;
  const dx=p.x-c.x,dy=p.y-c.y,r=Math.hypot(dx,dy);
  if(r>(repair?1250:p.cargo?2400:470))continue;
  if(!repair&&d<165&&r>240)continue;
  const score=r+Math.abs(gap(Math.atan2(dy,dx),c.a))*85-(repair?1050:p.cargo?360:0)-(current===p?180:0);
  if(score>=best)continue;
  best=score;pick=p;
 }
 c.detour=pick;
 return pick;
}
// A boss warns first, then strikes. Ice or an EMP during the warning cancels it.
function bossMove(s,c){
 const b=BOSSES[c.bossKind],p=s.cars[0];
 if(!c.enraged&&c.hp<=c.maxHp*.5){
  c.enraged=true;c.boost=100;c.bossNext=Math.min(c.bossNext,s.time+.9);event(s,'bossRage',c.x,c.y,c.id);
 }
 if(c.empStall>0||c.frozen>0){
  if(c.bossAct){c.bossAct=null;c.bossNext=s.time+2.4;event(s,'bossBroken',c.x,c.y,c.id);}
  return null;
 }
 if(c.bossAct){
  // The Surveyor keeps driving; the other two hold still while they charge.
  if(s.time<c.bossAct.until)return c.bossKind==='surveyor'?null:{gas:0,steer:0};
  c.bossAct=null;c.bossNext=s.time+b.rest*(c.enraged?.62:1);
  if(c.bossKind==='warden'){c.alt=0;return {special:true};}
  if(c.bossKind==='tide')return {tidal:true};
  return c.bossKind==='kiln'?{furnace:true}:null;
 }
 const d=Math.hypot(p.x-c.x,p.y-c.y);
 if(s.time<c.bossNext||!p.hp||d>b.start||p.cloak>0&&d>95||c.tow||c.windup||c.chargeUp)return null;
 if(c.bossKind!=='surveyor'&&!sameStreet(c,p))return null;
 c.bossAct={from:s.time,until:s.time+b.warn,r:(c.bossKind==='warden'||c.bossKind==='tide')&&c.enraged?(c.bossKind==='tide'?310:300):b.r};
 event(s,c.bossKind==='surveyor'?'bossMark':'bossStoke',c.x,c.y,c.id);
 if(c.bossKind==='surveyor'){
  // One cross where you are and one where you are heading. Half beaten, the
  // Surveyor also covers both sides, which leaves braking as the way out.
  const v=Math.hypot(p.vx,p.vy),a=v>60?Math.atan2(p.vy,p.vx):p.a,lead=clamp(v*b.warn*.92,185,430);
  const spots=[[0,0],[lead,0]];if(c.enraged)spots.push([lead,-200],[lead,200]);
  spots.forEach(([on,side],i)=>addStrike(s,c,p.x+Math.cos(a)*on-Math.sin(a)*side,p.y+Math.sin(a)*on+Math.cos(a)*side,
   {z:p.deck>=0?p.z||0:null,at:s.time+b.warn+i*.09,r:b.r,dmg:24,kind:'survey'}));
 }
 return null;
}
function addStrike(s,c,x,y,q){
 const {left,right,top,bottom}=bounds(s);
 x=clamp(x,left+40,right-40);y=clamp(y,top+40,bottom-40);
 (s.strikes??=[]).push({x,y,owner:c.id,from:s.time,...q,z:q.z??floorAt(s,x,y)});
}
// Short Fuse. Cars trade one charge by contact. Its deadline never resets
// on a pass, and the previous driver has to break away before a return tag.
function startFuse(s){
 s.fuse={holder:0,heat:1,end:20,span:20,passes:0,closest:null,lock:0,previous:-1};
 s.pickups=[];s.hazards=[];delete s.chapter;
 for(const c of s.cars){c.vx=c.vy=0;delete c.rivalName;}
}
function passFuse(s,a,b){
 const f=s.fuse;
 if(f.done||s.time<f.lock||a.id!==f.holder&&b.id!==f.holder)return;
 const old=s.cars[f.holder],next=old===a?b:a;
 if(next.id===f.previous)return;
 if(!old.id){
  f.passes++;
  f.closest=Math.min(f.closest??Infinity,Math.max(0,f.end-s.time));
 }
 f.previous=old.id;f.holder=next.id;f.lock=s.time+.28;f.until=s.time+1.15;
 old.boost=next.boost=100;
 for(const c of s.cars){delete c.evade;delete c.way;}
 event(s,'tagged',next.x,next.y,next.id);
}
function tickFuse(s){
 const f=s.fuse;if(f.done)return;
 const c=s.cars[f.holder],last=s.cars[f.previous];
 if(last&&s.time>=f.until&&Math.hypot(c.x-last.x,c.y-last.y)>62)f.previous=-1;
 c.boost=100;
 if(s.time+1e-8<f.end)return;
 c.hp=0;burst(s,c.x,c.y,'#ff8a44',36,0,'panel',[c.id]);event(s,'wreck',c.x,c.y,c.id);
 const alive=s.cars.filter(r=>r.hp>0);
 if(!s.cars[0].hp||alive.length===1){f.done=true;return;}
 const d=r=>Math.hypot(r.x-c.x,r.y-c.y);
 f.holder=alive.sort((a,b)=>d(a)-d(b))[0].id;
 f.span-=4;f.end=s.time+f.span;f.heat++;f.previous=-1;f.lock=s.time+.4;
 for(const r of alive){r.boost=100;delete r.evade;delete r.way;}
 event(s,'lit',c.x,c.y,f.holder);
}
function fuseDriver(s,c){
 const f=s.fuse,hot=s.cars[f.holder],chase=c===hot;
 let goal;
 if(chase){
  let best=Infinity;
  for(const q of s.cars)if(q.hp&&q!==c){
   const d=Math.hypot(q.x-c.x,q.y-c.y)+(q.id===f.previous?600:0);
   if(d<best){goal=q;best=d;}
  }
  if(!goal)return {};
  goal=waypoint(s,c,goal);
  if(goal.id!==undefined){
   const lead=Math.min(.48,best/640);
   goal={x:goal.x+goal.vx*lead,y:goal.y+goal.vy*lead};
  }
 }else{
  // Choose a clear exit with room to keep rolling, not just a point
  // directly opposite the charge (often a wall or a corner).
  if(!c.evade||s.time>=c.evade.until||Math.hypot(c.evade.x-c.x,c.evade.y-c.y)<55){
   let best=-Infinity;
   for(let i=0;i<12;i++){
    const a=i*TAU/12,x=clamp(c.x+330*Math.cos(a),60,WIDTH-60),y=clamp(c.y+330*Math.sin(a),60,HEIGHT-60);
    if(!clearLane(s,c.x,c.y,x,y))continue;
    const score=Math.hypot(x-hot.x,y-hot.y)+Math.hypot(x-c.x,y-c.y)*.7+Math.cos(a-c.a)*130;
    if(score>best){best=score;c.evade={x,y,until:s.time+.42};}
   }
  }
  goal=c.evade||{x:WIDTH/2,y:HEIGHT/2};
 }
 const e=gap(Math.atan2(goal.y-c.y,goal.x-c.x),c.a);
 if(c.stuck>.38){c.stuck=0;c.reverseUntil=s.time+.48;}
 const back=s.time<c.reverseUntil;
 const steer=clamp(e*2.4,-1,1);
 const danger=Math.hypot(c.x-hot.x,c.y-hot.y);
 return {gas:back?-1:Math.abs(e)>1.2?.35:chase||danger<430?1:.6,steer:back?-steer:steer,
  boost:!back&&Math.abs(e)<.32&&(chase||danger<240&&s.skill==='hard')};
}
// The driver and the collision resolver use the same split of strike and
// recoil damage. The preview projects acceleration only as far as contact.
function ramLoss(s,from,to,v,share,ambush){
 const boost=Math.min(1.85,(from.ramBoost>0?1.5:1)*(from.juggernaut>0?1.5:1)*(from.overdrive>0?1.35:1));
 // Armor and momentum already favor the heavier chassis. Compress just the
 // damage advantage, leaving the full mass ratio in the contact impulse.
 const modern=advanced(s),weight=Math.pow(from.spec.mass/to.spec.mass,modern?.27:.8);
 const hit=modern?Math.min(42,(v-75)*.062*weight)*boost*(ambush?1.35:1):Math.min(38,(v-75)*.09*weight);
 const cost=modern?Math.min(15,(v-80)*.018*weight)*(to.ramBoost>0||to.juggernaut>0?.65:1):Math.min(23,(v-80)*.035*weight);
 return share*hit+(1-share)*cost;
}
// Keep both crews on the same steering cadence. Convoy rivals change
// their firing pace with difficulty, so Easy drivers don't ram by accident.
function eventDriver(s,c){
 const delay=s.convoy?SKILLS.normal.think:SKILLS[s.skill]?.think||0;
 let plan=aiPlans.get(c);
 if(delay&&plan?.controls&&plan.until>s.time&&plan.from<=s.time)return plan.controls;
 const controls=s.race?ext.LCRRace.ai(s,c):ext.LCRTraffic.ai(s,c);
 if(delay)aiPlans.set(c,{controls,until:s.time+delay,from:s.time});
 return controls;
}
function ramForecast(s,c,t){
 const dx=t.x-c.x,dy=t.y-c.y,d=Math.max(1,Math.hypot(dx,dy)),nx=dx/d,ny=dy/d;
 const approach=c.vx*nx+c.vy*ny,other=-(t.vx*nx+t.vy*ny);
 const run=Math.min(.5,Math.max(0,d-38)/Math.max(140,approach+other));
 const impact=Math.max(approach,Math.min(c.spec.max*(c.boost>30?1.48:1),approach+c.spec.acc*run*(c.boost>30?1.68:1)));
 const v=impact+other,share=Math.max(0,impact)/(Math.max(0,impact)+Math.max(0,other)||1);
 if(v<=105||!sameStreet(c,t)||t.safeUntil>s.time+run||allies(s,c.id,t.id))return {dealt:0,taken:0,commit:false};
 const mod=(p,q)=>(advanced(s)&&p.shield>run?.25:1)*(advanced(s)&&p.juggernaut>run?.55:1)*
  (advanced(s)&&p.spotted>run?1.25:1)*(s.mutators?.glass?1.5:1)*(s.race?.5:1)*
  (!s.humans&&p.id===0?(SKILLS[s.skill]?.hurt??1):1)*(1+.35*perk(s,q,'bumper'));
 const dealt=ramLoss(s,c,t,v,share,c.cloak>run)*mod(t,c);
 const taken=ramLoss(s,t,c,v,1-share,t.cloak>run)*mod(c,t);
 const finish=dealt>=t.hp,commit=taken<c.hp&&share>=.42&&(finish||
  dealt/Math.max(t.hp,t.maxHp*.23)>taken/c.hp*(c.type===5?.72:c.type===1?.92:1.12));
 return {dealt,taken,commit,finish};
}
function ai(s,c){
 const nearest=opponent(s,c);if(!nearest){delete c.reckoning;return {};}
 if(c.bossKind){const act=bossMove(s,c);if(act)return act;}
 const dx=nearest.x-c.x,dy=nearest.y-c.y,d=Math.hypot(dx,dy),face=Math.atan2(dy,dx);
 const read=s.full&&s.night&&d<355&&sameStreet(c,nearest)?ramForecast(s,c,nearest):null;
 const canRam=!read||read.commit;
 const aligned=Math.abs(gap(face,c.a));
 if(c.type===8&&c.fareCharge>=1&&!c.alt&&(!s.night||aligned<.28&&canRam)&&d>75&&d<350&&sameStreet(c,nearest)&&!lineBlocked(s,c.x,c.y,nearest.x,nearest.y))return {gas:1,boost:true,special:true};
 if(c.type===9&&!c.alt&&d>85&&Math.hypot(c.vx,c.vy)>85){
  const ahead=queryProps(s,c.x+Math.cos(c.a)*82,c.y+Math.sin(c.a)*82,c.x+Math.cos(c.a)*112,c.y+Math.sin(c.a)*112,25)
   .some(p=>!p.broken&&!onDeck(c,p)&&intersects(c.x+Math.cos(c.a)*106,c.y+Math.sin(c.a)*106,p,23));
  if(ahead)return {gas:.65,special:true};
 }
 if(c.type===10&&s.night&&nearest.stopBrake>0&&aligned>2.69&&d<164&&c.hp>15&&sameStreet(c,nearest))return {gas:-1,steer:clamp(-gap(face,c.a+Math.PI)*1.7,-1,1),rear:true};
 if(c.type===10&&!c.alt&&!c.stopPaddle&&d>90&&d<330&&aligned>2.4&&sameStreet(c,nearest)&&(!s.night||d>153&&dx*nearest.vx+dy*nearest.vy<-40*d))return {gas:1,special:true};
 // A twice-beaten rival telegraphs a committed straight charge. Sidestep it
 // or duck behind cover during the windup. It uses the existing hunter slot.
 if(c.reckoning){
  if(c.frozen>0||c.empStall>0||nearest.id!==0||!sameStreet(c,nearest)||lineBlocked(s,c.x,c.y,nearest.x,nearest.y))delete c.reckoning;
  else if(s.time<c.reckoning)return {gas:0,steer:0};
  else if(s.time<c.reckoning+.68)return {gas:1,boost:true,steer:0};
  else delete c.reckoning;
 }else if(!s.humans&&c.vendetta&&c.heat>=2&&!nearest.id&&s.time>=(c.nextCharge||2)&&!c.empStall&&!c.frozen&&
    !c.tow&&!c.windup&&!c.chargeUp&&d>142&&d<397&&Math.abs(gap(face,c.a))<.15&&
    sameStreet(c,nearest)&&!lineBlocked(s,c.x,c.y,nearest.x,nearest.y)){
  c.reckoning=s.time+1.05;c.nextCharge=s.time+(c.heat>=3?6:9);
  return {gas:0,steer:0};
 }
 // Calder can only pull the car he illuminated. Cover or distance breaks the lock.
 if(c.tow){
  const target=s.cars[c.tow.id];
  if(!target?.hp||!sameStreet(c,target)||Math.hypot(target.x-c.x,target.y-c.y)>=205||lineBlocked(s,c.x,c.y,target.x,target.y)){
   c.tow=null;c.retry=s.time+1;
  }else if(s.time<c.tow.until)return {};
  else {c.tow=null;return {special:true,towId:target.id};}
 }
 if((c.rivalName||s.night&&aligned<.34)&&canRam&&c.type===1&&!c.alt&&!(s.time<c.retry)&&d<183&&sameStreet(c,nearest)&&!lineBlocked(s,c.x,c.y,nearest.x,nearest.y)){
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
 if(c.chargeUp){
  const marked=s.cars[c.chargeUp.id];
  if(!marked?.hp||!sameStreet(c,marked)||s.night&&!ramForecast(s,c,marked).commit||c.empStall>0||c.frozen>0||lineBlocked(s,c.x,c.y,marked.x,marked.y)){
   c.chargeUp=null;c.retry=s.time+.9;return {};
  }
  const heading=Math.atan2(marked.y-c.y,marked.x-c.x);
  if(s.time<c.chargeUp.until)return {gas:.45,steer:clamp(gap(heading,c.a)*1.4,-1,1)};
  c.chargeUp=null;
  return {gas:1,boost:true,special:true};
 }
 if((c.rivalName||s.night)&&canRam&&c.type===5&&!c.alt&&!(c.empStall>0)&&!(s.time<c.retry)&&d>90&&d<340&&Math.abs(gap(face,c.a))<.32&&sameStreet(c,nearest)&&!lineBlocked(s,c.x,c.y,nearest.x,nearest.y)){
  c.chargeUp={id:nearest.id,until:s.time+.62};
  return {gas:.35};
 }
 const veiled=!!s.element&&hidden(s,nearest,d);
 let goal=nearest;
 const diversion=s.full?detour(s,c,d):c.hp<c.maxHp*(advanced(s)?.43:.47)&&s.pickups.find(p=>!(p.deck>=0)&&p.kind==='repair'&&p.ready<=s.time&&Math.hypot(p.x-c.x,p.y-c.y)<440&&!lineBlocked(s,c.x,c.y,p.x,p.y));
 if(c.deck>=0)goal=Arenas.route(s,c,nearest);
 else if(diversion)goal=s.full?Arenas.route(s,c,diversion):diversion;
 else goal=(advanced(s)&&(passExit(s,c,nearest,d)||nearbySupply(s,c,d)))||waypoint(s,c,veiled?lastSeen(s,c,nearest):s.full?intercept(s,c,nearest):nearest);
 const style=s.night&&s.full&&!veiled?driving[c.type]:null;
 if(style&&!diversion&&!c.exit&&c.deck<0&&nearest.deck<0&&s.time>2.5&&d<355){
  goal=cutIn(s,c,nearest,style,d)||goal;
 }
 // Hold a clear cross street for an approaching driver, aim ahead of
 // their nose, and resume pursuit the moment they turn or pass the opening.
 let ambush=false;
 const trap=c.tactic==='Ambusher';
 if(!s.mutators?.bumper&&s.full&&!veiled&&!diversion&&!c.exit&&c.deck<0&&nearest.deck<0&&d>185&&d<510&&
    dx*nearest.vx+dy*nearest.vy < (trap?-85:-115)*d&&Math.abs(dx*nearest.vy-dy*nearest.vx)>(trap?32:52)*d){
  const lead=d/700;
  const point={x:nearest.x+nearest.vx*lead,y:nearest.y+nearest.vy*lead};
  if(Arenas.passable(s,nearest,point,20)&&!coverBetween(s,c,point)){
   goal=point;ambush=true;
  }
 }
 // Remember the last player finisher. These are steering choices, never
 // bonus armor, aim or extra hunters. Don't dodge into a wall or off a deck.
 const counter=!nearest.id&&!diversion&&!c.exit&&c.deck<0&&nearest.deck<0&&s.air?c.counter:'';
 if(counter&&d>87&&d<325){
  const closing=(nearest.vx*dx+nearest.vy*dy)/d;
  const tail=Math.abs(gap(face,nearest.a))<.6;
  const dodge=counter==='ram'&&closing<-95&&Math.abs(dx*nearest.vy-dy*nearest.vx)<d*100;
  if(dodge||counter==='trap'&&tail&&d<250){
   const side=(c.id%2?1:-1)*(dodge?112:88)/d;
   const point={x:nearest.x-dy*side,y:nearest.y+dx*side};
   if(!s.full?!lineBlocked(s,c.x,c.y,point.x,point.y):Arenas.passable(s,c,point,27)){
    goal=point;ambush=false;
   }
  }
 }
 // Avoid a losing head-on trade. Only take a shoulder that is clear all
 // the way through. A driver who cannot dodge can still shield and fire.
 const avoid=read&&!read.commit&&aligned<.36&&d>80&&d<258&&(read.taken>=c.hp*.18||nearest.shield>.35||nearest.juggernaut>.35);
 if(avoid&&!diversion&&!c.exit&&!counter&&c.deck<0){
  for(const side of [c.id%2?1:-1,c.id%2?-1:1]){
   const q={x:nearest.x-dy*side*111/d,y:nearest.y+dx*side*111/d};
   if(Arenas.passable(s,c,q,26)&&clearLane(s,c.x,c.y,q.x,q.y)){goal=q;ambush=false;break;}
  }
 }
 // An arena event matters more than the chase, but a rival who is right on
 // somebody's bumper looks up late, so the player can lead them into it.
 const danger=s.show?Shows?.flee(s,c,({easy:.7,normal:.85}[s.skill]||1)*(d<270?.5:1)):null;
 if(danger){goal=danger;ambush=false;}
 if(c.around){
  if(s.time>c.around.until||danger||Math.hypot(c.around.x-c.x,c.around.y-c.y)<34)c.around=null;
  else{goal=c.around;ambush=false;}
 }
 const aim=gap(Math.atan2(goal.y-c.y,goal.x-c.x),c.a);
 // Reverse for a finite interval, then reacquire the route. Reverse steering
 // must compensate for the sign change in the vehicle's own steering model.
 if(c.stuck>.5&&!(s.time<(c.recoveryUntil||0))){c.stuck=0;c.recoveryUntil=s.time+.58;if(s.full&&s.hulks?.length)roundWreck(s,c,goal);}
 const escape=s.time<(c.recoveryUntil||0);
 // The van punishes a tailgater with the existing Confetti decoy.
 if(c.rivalName&&c.type===2&&!escape&&!c.exit&&d<215&&Math.abs(gap(face,c.a))>2.72&&
    !lineBlocked(s,c.x,c.y,nearest.x,nearest.y))return {gas:1,special:!c.alt};
 if(c.rivalName&&c.type===3&&!escape&&!(s.time<c.retry)&&c.alt<=0&&Math.hypot(c.vx,c.vy)>24&&d>68&&d<420){
  // A boosted hatch can arrive too fast to brake behind a pack. If a
  // collision is imminent, turn out of the line towards the open side.
  const closing=((c.vx-nearest.vx)*dx+(c.vy-nearest.vy)*dy)/d;
  const evade=closing>c.spec.max&&d<closing*.4&&Math.abs(gap(face,c.a))<.23;
  let steer=aim<0?-1:1;
  if(evade&&hairpinExit(s,c,c.a-steer*HAIRPIN))steer=-steer;
  const exitHeading=c.a+steer*HAIRPIN;
  if((evade||Math.abs(aim)>1.16&&Math.abs(gap(aim,steer*HAIRPIN))<.78)&&hairpinExit(s,c,exitHeading)){
   if(s.chapter==='last-admission'){
    c.windup={side:steer,until:s.time+.65};
    return {};
   }
   return {gas:0,steer,special:true,fire:Math.abs(gap(face,exitHeading))<.24&&!lineBlocked(s,c.x,c.y,nearest.x,nearest.y)};
  }
 }
 const gas=escape?-.85:danger?1:ambush?0:goal===c.exit?(Math.abs(aim)>1.2?.35:1):goal===nearest&&d<125&&Math.abs(aim)>.32?0:(Math.abs(aim)>2.05||d<175&&Math.abs(aim)>.65)?0:Math.abs(aim)>1.1?.55:1;
 const backing=gas<-.1&&c.vx*Math.cos(c.a)+c.vy*Math.sin(c.a)<22;
 const laneProp=queryProps(s,c.x+Math.cos(c.a)*54,c.y+Math.sin(c.a)*54,c.x+Math.cos(c.a)*54,c.y+Math.sin(c.a)*54,20).find(p=>!p.broken&&p.kind!=='wall'&&p.kind!=='fountain'&&
  intersects(c.x+Math.cos(c.a)*54,c.y+Math.sin(c.a)*54,p,13));
 const gun=advanced(s)?equipped(c):'standard',range=gun==='remote'?260:gun==='rail'?760:gun==='scatter'?242:gun==='napalm'?430:gun==='mortar'?470:515;
 // Easy and Normal rivals react slightly slower and carry a mild aim wobble so
 // duels feel more readable. Hard and unset states stay identical to Build 47.
 const skill=s.skill?SKILLS[s.skill]:null;
 const spread=skill&&skill.spread&&!c.bossKind?Math.sin(s.time*4.1+c.id*2.7)*skill.spread:0;
 const aimFace=gap(face+spread,c.a);
 // A planted charge waits for somebody to drive near it.
 const armed=gun==='remote'&&c.armedRemote&&s.remotes?.some(b=>b.owner===c.id);
 let trigger=armed?s.remotes.some(b=>b.owner===c.id&&s.cars.some(q=>q.id!==c.id&&q.hp>0&&!immune(s,q,c.id)&&apart(s,q,b)<=28&&Math.hypot(q.x-b.x,q.y-b.y)<105)):!!laneProp||(!veiled&&d<range&&(ambush?Math.abs(aim)<.15:Math.abs(aimFace)<(gun==='seeker'?.50:.31)));
 const canEnergy=s.full&&c.hp>0&&!(c.frozen>0)&&!(c.empStall>0)&&!(c.energyCool>0);
 const canShield=canEnergy&&c.boost>=45&&!shieldWait(c);
 let wantShield=canShield&&(avoid&&read.taken>c.hp*.25||s.shots.some(b=>b.lock===c.id)||(c.hit>0&&c.hp<c.maxHp*(counter==='fire'?.86:.55)));
 let wantFreeze=canEnergy&&!wantShield&&c.boost>=60&&d>110&&d<390&&Math.abs(aimFace)<.22&&!lineBlocked(s,c.x,c.y,nearest.x,nearest.y)&&!(nearest.frozen>0)&&Math.sin(s.time*2.3+c.id*4)>.92;
 let wantMine=canEnergy&&!wantShield&&!wantFreeze&&c.boost>=45&&!(c.rivalName&&c.type===2&&!c.alt)&&d<175&&Math.abs(gap(face,c.a))>2.65&&Math.sin(s.time*1.9+c.id*3)>.9;
 if(skill&&skill.think>0&&!c.bossKind){
  let plan=aiPlans.get(c);
  if(!plan||s.time<plan.from||s.time>=plan.until){
   plan={from:s.time,until:s.time+skill.think,trigger,wantShield,wantFreeze,wantMine};
   aiPlans.set(c,plan);
  }else if(!armed&&!laneProp){
   trigger=plan.trigger;wantShield=plan.wantShield&&canShield;
   wantFreeze=plan.wantFreeze&&canEnergy&&!wantShield&&c.boost>=60;
   wantMine=plan.wantMine&&canEnergy&&!wantShield&&!wantFreeze&&c.boost>=45;
  }
 }
 // The Flatliner's pulse beats about every two seconds. Fired the moment
 // anybody came close, it made her outlive the rest of the field.
 const useSpecial=c.type===6?c.burning>0||d<190&&sameStreet(c,nearest)&&!lineBlocked(s,c.x,c.y,nearest.x,nearest.y):
  c.type===7?d<220&&Math.abs(dx*Math.cos(c.a)+dy*Math.sin(c.a))<60&&sameStreet(c,nearest)&&!lineBlocked(s,c.x,c.y,nearest.x,nearest.y):
  c.type===4&&!c.bossKind?!c.alt&&d<205&&Math.sin(s.time*3+c.id*5)>.98&&sameStreet(c,nearest)&&!lineBlocked(s,c.x,c.y,nearest.x,nearest.y):
  !c.rivalName&&(!s.night||![1,5,8,10].includes(c.type))&&d<170&&Math.abs(aim)<.58&&Math.sin(s.time*3+c.id*5)>.94;
 const ram=canRam&&counter!=='ram'&&(c.tactic==='Bruiser'||read?.finish||s.night&&c.type===1)&&!escape&&!danger&&!diversion&&!ambush&&!c.exit&&
  d>65&&d<245&&Math.abs(aim)<.18&&Math.abs(gap(face,c.a))<.18&&c.boost>30&&
  sameStreet(c,nearest)&&!lineBlocked(s,c.x,c.y,nearest.x,nearest.y);
 return {gas,steer:(backing?-1:1)*clamp(aim*(style?style[2]:1.8),-1,1),fire:trigger,boost:!avoid&&(ram||d>150&&d<345&&Math.abs(aim)<.19&&c.boost>55||s.full&&(d>425||diversion)&&Math.abs(aim)<.13&&c.boost>(diversion?28:39)&&Math.hypot(goal.x-c.x,goal.y-c.y)>325),drift:Math.abs(aim)>(style?style[3]:1)&&d>175,special:useSpecial,shield:wantShield,freeze:wantFreeze,mine:wantMine};
}
// A named route is optional and works in free drive as well as combat.
// Keep recovery per car so a rival using a route cannot disable it for the player.
function routeBonus(s,h,dt){
 for(const c of s.cars){
  if(!c.hp||c.flight||c.deck>=0){
   if(c.draft)c.draft=0;
   continue;
  }
  if(h.kind==='spotlight'){
   const dist=Math.hypot(c.x-h.cx,c.y-h.cy);
   if(dist>h.r&&dist<h.r+75&&Math.hypot(c.vx,c.vy)>160&&!(c.routeReady>s.time)){
    c.routeReady=s.time+5;c.boost=Math.min(100,c.boost+30);event(s,'draft',c.x,c.y,c.id);
   }
  }else if(h.kind==='tram'){
   const gap=(h.cx-c.x)*h.dir;
   const following=gap>=79&&gap<=315&&Math.abs(c.y-h.y)<46&&c.vx*h.dir>125;
   c.draft=following?(c.draft||0)+dt:0;
   if(c.draft<.45||c.routeReady>s.time||c.breaker)continue;
   c.routeReady=s.time+6;
   charge(s,c);
   c.boost=Math.min(100,c.boost+30);
   event(s,'draft',c.x,c.y,c.id);
  }else if(Math.hypot(c.x-h.x,c.y-h.y)<=h.r){
   if(h.kind==='crest'){
    if((c.z||0)>=80&&Math.hypot(c.vx,c.vy)>200&&!(c.routeReady>s.time)){
     c.routeReady=s.time+6;c.boost=100;charge(s,c);event(s,'spray',c.x,c.y,c.id);
    }
   }else if(h.kind==='spray'){
    const burning=c.burning>0;
    c.burning=0;c.burnTick=0;
    if(!(c.routeReady>s.time)&&(burning||c.boost<99)){
     c.boost=100;c.routeReady=s.time+6;
     event(s,'spray',c.x,c.y,c.id);
    }else if(burning)event(s,'cooled',c.x,c.y,c.id);
   }else if(h.kind==='beam'&&!(c.routeReady>s.time)&&Math.abs(c.vx)>=165&&
      Math.sign(c.vx)*Math.cos(c.a)>.8&&!c.frozen&&!c.empStall){
    c.routeReady=s.time+3;c.flight=hangTime;c.flightBaseZ=c.roadZ||0;c.charge=0;
    c.vx=Math.sign(c.vx)*Math.max(385,Math.abs(c.vx));
    c.vy=(h.y-c.y)/hangTime;
    event(s,'beam',c.x,c.y,c.id);
   }
  }
 }
}
function stepHazards(s,dt,strike,jets){
 if(!s.hazards?.length)return;
 for(const h of s.hazards){
  if(h.kind==='wheel'){
   h.life-=dt;
   const {left,right,top,bottom}=bounds(s);
   const ox=h.x,oy=h.y;
   h.x+=h.vx*dt;h.y+=h.vy*dt;
   if(h.x<left+70||h.x>right-70){h.vx*=-1;h.x=clamp(h.x,left+70,right-70);}
   if(h.y<top+70||h.y>bottom-70){h.vy*=-1;h.y=clamp(h.y,top+70,bottom-70);}
   for(const p of queryProps(s,h.x,h.y,h.x,h.y,h.r)){
    if(p.broken||(p.kind!=='wall'&&p.kind!=='fountain'))continue;
    if(!intersects(h.x,h.y,p,h.r*.7))continue;
    if(Math.abs((h.z||0)-(p.baseZ||0))>(p.height||80))continue;
    const cx=p.x+p.w/2,cy=p.y+p.h/2;
    if(Math.abs((ox-cx)/p.w)>Math.abs((oy-cy)/p.h))h.vx*=-1;else h.vy*=-1;
    h.x=ox;h.y=oy;break;
   }
   h.z=floorAt(s,h.x,h.y);
   h.trail=(h.trail||0)-dt;
   if(h.trail<=0){h.trail=.45;spawnFire(s,h.x,h.y,h.z,-1);}
   if(!s.explore)for(const c of s.cars){
    if(!c.hp||c.ram>0||apart(s,c,h)>36||Math.hypot(c.x-h.x,c.y-h.y)>h.r+4)continue;
    const dx=c.x-h.x,dy=c.y-h.y,n=Math.max(1,Math.hypot(dx,dy));
    c.vx+=dx/n*280/c.spec.mass;c.vy+=dy/n*280/c.spec.mass;c.ram=.65;
    strike(c,22,-1,h.x,h.y,'wheel',false);
    burst(s,c.x,c.y,'#ff7728',16);
   }
  }
  if(h.kind==='slagVent'){
   const period=h.period||7.5,phase=(s.time+(h.phase||0))%period;
   const prev=h.state||'idle';
   h.state=phase>period-1.2?'active':phase>period-2.4?'warn':'idle';
   if(h.state==='active'&&prev!=='active')event(s,'slag',h.x,h.y);
   if(h.state==='active'&&!s.explore){
    for(const c of s.cars){
     if(!c.hp||apart(s,c,{x:h.x,y:h.y,z:h.baseZ})>=30||Math.hypot(c.x-h.x,c.y-h.y)>(h.r||68))continue;
     if(Impact.hazard(s,c,'crusher',h.x,h.y,strike))continue;
     strike(c,18*dt,-1,h.x,h.y,'slag',false);
     if(!(c.shield>0)){c.burning=Math.max(c.burning||0,2.4);c.burnBy=-1;}
    }
   }
  }else if(h.kind==='lightning'){
   const period=h.period||8.5,phase=(s.time+(h.phase||0))%period;
   const prev=h.state||'idle';
   h.state=phase>period-.45?'active':phase>period-1.55?'warn':'idle';
   if(h.state==='active'&&prev!=='active'){
    if(!s.arcs)s.arcs=[];
    const floor=h.baseZ||0;
    s.arcs.push({x1:h.x,y1:h.y,z1:floor+290,x2:h.x,y2:h.y,z2:floor+2,color:'#8ceeff',life:.38});
    event(s,'lightning',h.x,h.y);
    if(!s.explore)for(const c of s.cars){
     if(!c.hp||apart(s,c,{x:h.x,y:h.y,z:floor})>=45||Math.hypot(c.x-h.x,c.y-h.y)>(h.r||72))continue;
     if(Impact.hazard(s,c,'electric',h.x,h.y,strike))continue;
     strike(c,14,-1,h.x,h.y,'lightning',false);
     if(!(c.shield>0))c.empStall=Math.max(c.empStall||0,.9);
    }
   }
  }else if(h.kind==='spotlight'){
   const orbit=h.orbit||220,spd=h.speed||.55,ang=s.time*spd+(h.phase||0);
   h.cx=h.x+Math.cos(ang)*orbit;h.cy=h.y+Math.sin(ang)*orbit;
   // The pool of light climbs and dips with the ground.
   if(Arenas.rolling?.(s))h.baseZ=floorAt(s,h.cx,h.cy);
   if(!s.explore)for(const c of s.cars){
    if(!c.hp||apart(s,c,{x:h.cx,y:h.cy,z:h.baseZ})>=35||Math.hypot(c.x-h.cx,c.y-h.cy)>(h.r||82))continue;
    c.spotted=.4;if(c.cloak>0)c.cloak=0;
   }
   }else if(h.kind==='tram'){
   const speed=h.speed||220;
   if(h.cx===undefined)h.cx=h.x1;
   if(!h.dir)h.dir=1;
   h.cx+=h.dir*speed*dt;
   if(h.cx>=h.x2){h.cx=h.x2;h.dir=-1;}
   if(h.cx<=h.x1){h.cx=h.x1;h.dir=1;}
   if(!s.explore)for(const c of s.cars){
    if(!c.hp||(c.z||0)>=28||c.ram>0&&!(c.shoveUntil>s.time))continue;
    if(Math.abs(c.x-h.cx)<58&&Math.abs(c.y-h.y)<26){
     if(Impact.hazard(s,c,'tram',h.cx,h.y,strike))continue;
     const pushDir=c.y<h.y?-1:1;
     c.vy+=pushDir*260/c.spec.mass;
     c.ram=.55;
     strike(c,12,-1,h.cx,h.y,'ram',false);
     burst(s,c.x,c.y,'#ffba5c',10);
     event(s,'ram',h.cx,h.y);
    }
   }
  }
  else if(h.kind==='jet'){Airfield?.step(s,h,dt,jets);continue;}
  if(h.route)routeBonus(s,h,dt);
 }
}
// The drone hovers over the player's shoulder and needs a clear line to fire.
function wingman(s,c,dt){
 c.wing=(c.wing??1)-dt;
 if(c.wing>0||s.shots.length>=130)return;
 let mark=null,best=430;
 for(const r of s.cars){
  const d=Math.hypot(r.x-c.x,r.y-c.y);
  if(r.id&&r.hp>0&&d<best&&!(r.cloak>0)&&sameStreet(c,r)&&!coverBetween(s,c,r)){best=d;mark=r;}
 }
 if(!mark){c.wing=.2;return;}
 c.wing=.42;
 const t=best/700,dx=mark.x+mark.vx*t-c.x,dy=mark.y+mark.vy*t-c.y,n=Math.max(1,Math.hypot(dx,dy));
 s.shots.push(pitch(s,c,{x:c.x+dx/n*26,y:c.y+dy/n*26,vx:dx/n*700,vy:dy/n*700,life:.75,owner:c.id,power:false,bounces:0,drone:true,...(c.z?{z:c.z}:{}),...(c.deck>=0?{deck:c.deck}:{})}));
 event(s,'wingman',c.x,c.y,c.id);
}
function layMine(s,c,ux,uy,offset,life,kind){
 const x=c.x-ux*offset,y=c.y-uy*offset,z=c.deck>=0?c.z:floorAt(s,x,y);
 s.mines.push({x,y,owner:c.id,life,...(kind?{kind}:{}),...(z?{z}:{})});
}
function step(s,inputs,dt,onImpact){
 if(s.humans&&onImpact){const raw=onImpact;onImpact=rec=>raw({...rec,eid:nextEid(s)});}
 const {left,right,top,bottom}=bounds(s);
 // Stop lines are brief, single-use hazards. Drivers cross each one once,
 // on its deck, and a jump passes over it.
 if(s.stopLines?.length){
  for(let i=s.stopLines.length-1;i>=0;i--)s.stopLines[i].life-=dt;
  s.stopLines=s.stopLines.filter(line=>line.life>0);
 }
 // An optional observer, never part of simulation state. Take actual armor
 // loss, so overkill cannot inflate a result. The three arena damage paths
 // below retain their original numeric inputs and ordering.
 // Wall and overtime damage bypass weapons, mutators and attack rewards.
 // Only a fatal impact needs to enter the match's replay ledger.
 let reverseRam=false,projectile=null;
 function aftermath(c,hp,by,sx,sy,kind,credited){
  if(hp<=c.hp)return;
  if(s.panels&&kind!=='burn'&&kind!=='overtime'&&kind!=='slag')ext.LCRPanels.hit(s,c,sx,sy,hp-c.hp,kind);
  if(!c.hp){
   if(!s.humans&&c.id===0&&s.tricks)s.tricks.armed=null;
   if(s.race)ext.LCRRace.wreck(s,c,credited?by:-1);
   if(s.convoy)ext.LCRTraffic.wreck(s,c,credited?by:-1);
  }
  if(!s.humans&&by===0&&credited&&s.tricks)ext.LCRAirwaves.hit(s,c,kind,reverseRam,projectile);
 }
 function environment(c,n,kind,speed,sx=c.x,sy=c.y){
  const hp=c.hp;
  damage(s,c,s.race?n*.5:n,sx,sy);
  aftermath(c,hp,-1,sx,sy,kind,false);
  if(s.night&&hp>0&&!c.hp)onImpact?.({target:c.id,by:-1,kind,credited:false,x:c.x,y:c.y,dx:0,dy:0,amount:hp,ko:true,speed});
 }
 const strike=(victim,amount,by,sx,sy,kind,credited=true,group)=>{
  if(allies(s,victim.id,by)||protectedCar(s,victim))return;
  if(s.race)amount*=.5;
  if(advanced(s)&&victim.shield>0&&kind!=='burn'&&amount>0){
   amount*=.25;
   event(s,'shieldHit',victim.x,victim.y,victim.id);
  }
  if(advanced(s)&&victim.juggernaut>0&&kind!=='burn'&&amount>0){
   amount*=.55;
  }
  if(advanced(s)&&victim.spotted>0&&amount>0){
   amount*=1.25;
  }
  if(s.skill&&!s.humans&&by>=0&&by!==victim.id){
   if(victim.id===0)amount*=(SKILLS[s.skill]?.hurt??1)*(s.perks?1+Math.min(.5,.06*Math.max(0,s.wave-6)):1);
   else if(by===0)victim.grudge=s.time+4;
  }
  if(s.mutators?.glass&&amount>0)amount*=1.5;
  if(!s.humans&&by===0&&victim.id&&kind==='ram'&&s.perks){
   amount*=1+.35*perk(s,s.cars[0],'bumper');
   if(perk(s,s.cars[0],'hotrod')&&!(victim.shield>0)&&!(victim.juggernaut>0)){
    if(victim.frozen>0&&perk(s,s.cars[0],'thermal'))thermalShock(victim);
    else{victim.burning=3.2;victim.burnBy=0;}
   }
  }
  if(s.matchRules&&credited&&by>=0&&by!==victim.id&&amount>=2&&!(victim.safeUntil>s.time)&&!(victim.shield>0)&&!(victim.juggernaut>0)&&
     ['ram','slam','riptide','rush','mine','barrel','remote','mortar','wreckBlast'].includes(kind)){
   victim.shovedBy=by;victim.shoveUntil=s.time+1.65;
  }
  const hp=victim.hp;
  damage(s,victim,amount,sx,sy);
  aftermath(victim,hp,by,sx,sy,kind,credited);
  if(s.mutators?.vampire&&by>=0&&by!==victim.id&&hp>0&&victim.hp===0){
   const killer=s.cars[by];if(killer?.hp>0)killer.hp=Math.min(killer.maxHp,killer.hp+35);
  }
  if(s.perks&&!s.humans){
   const me=s.cars[0];
   if(by===0&&victim.id&&kind==='ram'&&me.hp>0&&perk(s,me,'leech'))me.hp=Math.min(me.maxHp,me.hp+.5*(hp-victim.hp));
   if(by===0&&victim.id&&hp>0&&victim.hp===0)spoils(victim);
  }
  if(s.matchRules&&!s.convoy&&!s.race&&credited&&victim.hp<hp)contestHit(s,victim,by,hp-victim.hp,kind);
  if(!onImpact||victim.hp>=hp)return;
  // Keep the scoring method and the weapon distinct on ambush and rear hits.
  const gun=projectile&&(kind==='ambush'||kind==='rearFire')?shotGun(projectile):null;
  onImpact({target:victim.id,by,kind,credited,x:victim.x,y:victim.y,dx:sx-victim.x,dy:sy-victim.y,amount:hp-victim.hp,ko:victim.hp===0,...(group?{group}:{}),...(gun?{gun}:{}),
   ...(kind==='seeker'&&projectile?.returned?{returnedAt:projectile.firedAt}:{})});
 };
 const thermalShock=v=>{
  v.frozen=0;v.burning=0;v.burnTick=0;
  blasts.push({x:v.x,y:v.y,z:v.z||0,r:135,maxDmg:28,owner:0,kind:'shatter',ignite:false});
  event(s,'shatter',v.x,v.y,0);
 };
 // Live Wire answers a rival's ram once the collision itself is settled.
 const shock=(r,credited)=>{
  const p=s.cars[0];
  if(!credited||!r.hp||!p.hp||!perk(s,p,'livewire'))return;
  r.empStall=Math.max(r.empStall||0,1.3);
  (s.arcs??=[]).push({x1:p.x,y1:p.y,z1:20+(p.z||0),x2:r.x,y2:r.y,z2:20+(r.z||0),color:'#ffe66b',life:.35});
  event(s,'livewire',r.x,r.y,0);strike(r,12,0,p.x,p.y,'livewire');
 };
 const blasts=[];
 function resolveBlasts(){
  while(blasts.length){const b=blasts.shift();explode(b.x,b.y,b.z,b.r,b.maxDmg,b.owner,b.kind,b.ignite,b.group);}
 }
 // What the player's perks pay out for a wreck.
 const spoils=v=>{
  const c=s.cars[0];
  if(c.hp>0){
   c.hp=Math.min(c.maxHp,c.hp+12*perk(s,c,'scrap'));
   if(perk(s,c,'encore'))charge(s,c);
   if(perk(s,c,'warpath'))c.overdrive=Math.max(c.overdrive||0,4);
  }
  if(perk(s,c,'overkill'))blasts.push({x:v.x,y:v.y,z:v.z||0,r:150,maxDmg:26,owner:0,kind:'overkill',ignite:false});
 };
 // A barrel ignited by a blast shares its parent's token. A second
 // independent detonation in this tick always starts a new family.
 const queueBlast=(by,group)=>Object.assign((x,y)=>blasts.push({x,y,z:floorAt(s,x,y),r:115,maxDmg:22,owner:by,kind:'barrel',ignite:true,group}),{by});
 const explode=(x,y,z,radius,maxDmg,owner,kind,ignite,group)=>{
  if(s.night&&!group)group={};
  event(s,'blast',x,y,owner,z);
  if(kind==='remote'||kind==='mortar'||kind==='ambush'&&projectile?.kind==='mortar')
   Object.assign(s.events.at(-1),{gun:kind==='remote'?kind:'mortar',radius});
  if(kind==='nova'||kind==='furnace')s.events[s.events.length-1].ring=true;
  burst(s,x,y,ignite?'#ff6430':'#ffcf56',24,z);
  const onDet=queueBlast(owner,group);
  if(s.convoy&&s.convoy.team[owner]===1){
   const t=s.convoy.target,d=Math.hypot(t.x-x,t.y-y);
   if(d<radius&&apart(s,t,{x,y,z})<35)ext.LCRTraffic.hitConvoy(s,owner,maxDmg*(1-d/(radius*1.25)));
  }
  if(s.hulks)for(const h of s.hulks)if(apart(s,h,{x,y,z})<=26){
   const d=Math.hypot(h.x-x,h.y-y);
   if(d<radius)Impact.hulkHit(s,h,maxDmg*(1-d/radius),owner,blasts,group);
  }
  for(const c of s.cars){
   if(!c.hp||immune(s,c,owner)||apart(s,c,{x,y,z})>28)continue;
   const dx=c.x-x,dy=c.y-y,d=Math.hypot(dx,dy);
   if(d>radius)continue;
   const amt=Math.max(4,maxDmg*(1-d/(radius*1.25)));
   const push=(1-d/radius)*210/c.spec.mass,nx=d>1e-3?dx/d:1,ny=d>1e-3?dy/d:0;
   if(c.id!==owner||kind==='barrel'||kind==='wreckBlast'){c.vx+=nx*push;c.vy+=ny*push;}
   if(c.id!==owner||kind==='barrel'||kind==='wreckBlast')strike(c,amt,owner,x,y,kind,c.id!==owner,group);
   else if(kind==='remote'&&d<=supplies.remote.selfR){c.vx+=nx*push*.5;c.vy+=ny*push*.5;strike(c,amt*.5,owner,x,y,kind,false,group);}
   if(ignite&&advanced(s)&&!(c.shield>0)&&!(c.juggernaut>0)&&c.id!==owner){
    if(owner===0&&c.frozen>0&&perk(s,s.cars[0],'thermal'))thermalShock(c);
    else{c.burning=3.2;c.burnBy=owner;event(s,'burn',c.x,c.y,c.id);}
   }
  }
  for(const p of queryProps(s,x-radius,y-radius,x+radius,y+radius,radius*.72)){
   if(p.broken||p.kind==='wall'||p.kind==='fountain')continue;
   if(intersects(x,y,p,radius*.72))hitProp(s,p,maxDmg*1.4,p.x+p.w/2-x,p.y+p.h/2-y,onDet);
  }
 };
 dt=clamp(dt,0,.04);s.time+=dt;
 if(s.weather||s.element||s.explore&&!s.sprint)s.weather=Impact.weather(s);
 const sky=Impact.rules(s),wind=sky.gust?Impact.gust(s):null,shotsBefore=s.shots.length;
 if(wind&&wind.n!==s.gusts){s.gusts=wind.n;event(s,'gust',s.cars[0].x,s.cars[0].y,0);}
 if(s.air)Signal?.tick(s);
 if(s.full&&!s.explore&&!s.convoy&&!s.race){deliveries(s);if(!s.humans)assignChase(s);}
 if(s.skill&&!s.humans&&!s.explore&&!s.fuse&&!s.convoy&&!s.race)assignHunters(s);
 if(s.night)nightField(s);
 for(const c of s.cars){
  // Carry actual engine thrust through the existing replay and room snapshots.
  if(c.boosting)c.boosting=undefined;
  if(c.hp<=0){
   c.turnHeld=c.flick=c.load=0;c.drifting=false;
   if(c.z){c.z=Math.max(c.roadZ||0,c.z-225*dt);c.flight=0;}
   continue;
  }
  if(s.mutators?.vampire&&!s.explore&&c.hp>1)c.hp=Math.max(1,c.hp-1.6*dt);
  const rolling=c.metal?.rollUntil>s.time;
  if(rolling){
   const drag=Math.exp(-dt*(s.time<c.metal.rollStarted+c.metal.rollRoofAt?1.15:3.2));
   c.vx*=drag;c.vy*=drag;
   if(c.roofAt<=s.time){delete c.roofAt;event(s,'roofSlide',c.x,c.y,c.id,c.z||0);}
  }else if(c.spinOut){c.a+=c.spinOut*dt;c.spinOut*=Math.exp(-dt*3.5);if(Math.abs(c.spinOut)<.02)delete c.spinOut;}
  if(s.panels)ext.LCRPanels.tick(s,c,dt);
  // Only the host sends null for a bot takeover. Missing controls still mean idle.
  const human=isHuman(s,c.id)&&!(s.humans&&inputs?.[c.id]===null),carIn=s.humans?(inputs&&inputs[c.id]||{}):(c.id===0?(inputs||{}):{});
  let q=rolling?{gas:0,steer:0}:s.fuse?(human?{gas:carIn.gas,steer:carIn.steer,boost:carIn.boost,drift:carIn.drift}:fuseDriver(s,c)):human?carIn:(s.race||s.convoy?eventDriver(s,c):s.broadcast?ext.LCRTraffic.ai(s,c,ai(s,c)):ai(s,c));
  if(attackLock(s,c))q={gas:q.gas,steer:q.steer,boost:q.boost,drift:q.drift,hop:q.hop};
  else if(s.panels&&ext.LCRPanels.jammed(c))q={...q,fire:false,rear:false};
  // A guest sends a held trigger. The host and the guest's prediction
  // both need the release edge before another Remote action is possible.
  if(c.remoteHeld){
   if(!human||!carIn.fire)delete c.remoteHeld;
   else if(triggerWeapon(c)==='remote')q={...q,fire:false};
  }
  if(c.safeUntil&&(s.time>=c.safeUntil||q.fire||q.special||q.mine||q.freeze||q.rear))delete c.safeUntil;
  const spec=c.spec,speed=Math.hypot(c.vx,c.vy);
  c.cool=Math.max(0,c.cool-dt);c.alt=Math.max(0,c.alt-dt);c.hit=Math.max(0,c.hit-dt);c.ram=Math.max(0,c.ram-dt);
  c.fareRush=Math.max(0,(c.fareRush||0)-dt);
  c.stopPaddle=Math.max(0,(c.stopPaddle||0)-dt);
  c.tiltWindow=Math.max(0,(c.tiltWindow||0)-dt);
  c.stopBrake=Math.max(0,(c.stopBrake||0)-dt);
  if(c.stopBrake>0){c.vx*=Math.pow(.15,dt);c.vy*=Math.pow(.15,dt);}
  if(c.type===8&&!s.sprint&&!s.fuse&&!s.explore){
   // A passing car or a rival on the overpass cannot fill the taxi meter.
   const target=speed>45&&!c.flight&&s.cars.some(r=>{
    if(r===c||!r.hp||immune(s,r,c.id)||r.cloak>0||r.safeUntil>s.time||r.flight||!sameStreet(c,r))return false;
    const dx=r.x-c.x,dy=r.y-c.y,d=Math.hypot(dx,dy);
    return d<335&&d>72&&dx*c.vx+dy*c.vy>.72*d*speed&&Math.hypot(r.vx,r.vy)>70&&!lineBlocked(s,c.x,c.y,r.x,r.y);
   });
   const previous=c.fareCharge||0;
   const charge=target?clamp(previous+dt/2.4,0,1):c.fareReady>s.time?1:Math.max(0,previous-dt*.55);
   // Give the driver time to react when a fully charged cab pulls alongside.
   if(target&&charge===1)c.fareReady=Math.max(c.fareReady||0,s.time+.75);
   if(Math.floor(charge*3)!==Math.floor(previous*3)||charge===0&&previous>0)event(s,'fareCharge',c.x,c.y,c.id);
   c.fareCharge=charge;
  }
  c.empStall=Math.max(0,(c.empStall||0)-dt);
  c.ramBoost=Math.max(0,(c.ramBoost||0)-dt);
  if(advanced(s)){
   const guarded=c.shield>0;
   c.shield=Math.max(0,(c.shield||0)-dt);
   if(c.returnUntil!==undefined&&(!c.shield||c.returnUntil<s.time))delete c.returnUntil;
   if(guarded&&!c.shield&&perk(s,c,'nova')){
    blasts.push({x:c.x,y:c.y,z:c.z||0,r:175,maxDmg:32,owner:0,kind:'nova',ignite:false});event(s,'nova',c.x,c.y,0);
   }
   c.frozen=Math.max(0,(c.frozen||0)-dt);
   c.overdrive=Math.max(0,(c.overdrive||0)-(s.waveTimer>0&&perk(s,c,'warpath')?0:dt));
   c.cloak=Math.max(0,(c.cloak||0)-dt*(sky.cloak||1));
   c.juggernaut=Math.max(0,(c.juggernaut||0)-dt);
   c.spotted=Math.max(0,(c.spotted||0)-dt);
   c.energyCool=Math.max(0,(c.energyCool||0)-dt);
   if(c.shieldCool>0)c.shieldCool=Math.max(0,c.shieldCool-dt);
   if(c.juggernaut>0){c.burning=0;c.frozen=0;}
   if(c.cloak>0){
    for(const r of s.cars)if(r.tow?.id===c.id)r.tow=null;
    for(const sh of s.shots)if(sh.lock===c.id)delete sh.lock;
   }
   if(c.burning>0){
    c.fireAge=(c.fireAge||0)+dt;
    c.burning=Math.max(0,c.burning-dt);
    c.burnTick=(c.burnTick||0)+dt;
    if(c.burnTick>=.4){
     c.burnTick-=.4;
     strike(c,2.5,c.burnBy??c.id,c.x,c.y,'burn',c.burnBy!==undefined&&c.burnBy!==c.id);
    }
   }else c.fireAge=c.burnTick=0;
  }
  if(c.hp<=0)continue;
  const frozen=advanced(s)&&c.frozen>0,stalled=c.empStall>0,od=advanced(s)&&c.overdrive>0,ramb=c.ramBoost>0;
  const mq=frozen?{...q,gas:0,steer:0,boost:false,drift:false}:stalled?{...q,boost:false,special:false,freeze:false,shield:false,mine:false}:q;
  const air=inAir(c);
  const boosting=!air&&mq.boost&&(od||c.boost>2)&&mq.gas>0;
  if(boosting)c.boosting=true;
  if(boosting&&perk(s,c,'comet')&&!(c.deck>=0)){
   c.comet=(c.comet||0)-dt;
   if(c.comet<=0){c.comet=.24;spawnFire(s,c.x-Math.cos(c.a)*34,c.y-Math.sin(c.a)*34,c.z||0,0,{r:44,life:2.6,safe:true});}
  }
  if(!s.mutators?.bumper&&perk(s,c,'wingman'))wingman(s,c,dt);
  const regenRate=(c.spotted>0?8.5:17)*(1+.4*perk(s,c,'tank'))*(sky.boost||1);
  if(sky.sight&&boosting)c.seenUntil=s.time+1.2;
  c.boost=clamp(c.boost+dt*(boosting?(od?0:-43):regenRate),0,100);
  const holding=human&&carIn.holdBrake&&mq.gas<0;
  const travel=c.vx*Math.cos(c.a)+c.vy*Math.sin(c.a);
  const reverse=!holding&&mq.gas<-.1&&travel<22?-1:1;
  const steer=mq.steer||0,handbrake=mq.drift&&!air&&!frozen,entry=handbrake&&!c.handbrake;
  c.handbrake=handbrake;
  // A deliberate reverse handbrake turn pivots around the front tires.
  // Hold the existing world velocity through the pivot so the exit is
  // forward. Releasing the brake early lets the driver catch it partway.
  if(entry&&!holding&&travel< -66&&Math.abs(steer)>.45&&human&&!rolling){
   c.pivot={start:s.time,from:c.a,sign:-Math.sign(steer),duration:.45+.13*spec.mass};
  }
  if(c.pivot&&(!handbrake||rolling||c.empStall>0))delete c.pivot;
  const pivot=c.pivot;
  if(pivot){
   const t=clamp((s.time-pivot.start+dt)/pivot.duration,0,1);
   c.a=pivot.from+Math.PI*pivot.sign*t*t*(3-2*t);
   if(t===1)delete c.pivot;
  }else{
   c.a+=turnInput(c,mq,speed,dt,air,carIn.analog,travel,human)*spec.turn*(.46+Math.min(speed/160,.54))*dt*reverse*(air?1.05:1);
  }
  const [ux,uy]=dir(c.a),forward=c.vx*ux+c.vy*uy;
  const hardBrake=c.type===3&&mq.gas<0&&forward>22;
  const accMult=(ramb?1.55:od?1.22:stalled?.45:1)*(boosting?1.68:hardBrake?1.82:1);
  const maxMult=Math.max(c.fareRush>0?1.6:1,ramb?1.42:1,od&&!boosting?1.22:1,boosting?(od?1.66:1.48):1);
  const drive=(mq.gas||0)*spec.acc*dt*accMult;
  const f=holding?Math.sign(forward)*Math.max(0,Math.abs(forward)+drive):forward+drive;
  const maxSpeed=(spec.max+(c.type===1&&advanced(s)?15:0))*(s.mutators?.hardcore?ext.LCRPanels.drag(c):1)*(c.grade&&!(c.deck>=0)&&Arenas.rolling?.(s)?1-c.grade*(forward<0?-1:1)*(c.grade*forward>0?.42:.6):1);
  const fw=clamp(f*Math.pow(mq.gas?.52:.10,dt),-maxSpeed*.39,maxSpeed*maxMult);
  const surface=Dynamics.surface(s,c.x,c.y,s.weather),lateralSpeed=-c.vx*uy+c.vy*ux;c.surface=surface;
  const counter=handbrake&&forward>50&&lateralSpeed*steer>30?Math.abs(steer):0;
  if(pivot){const drag=Math.exp(-dt*.43);c.vx*=drag;c.vy*=drag;}
  else if(air)c.load=0;
  else{
   // Braking loads the front axle, leaving less lateral grip at the rear.
   // Heavy chassis settle more slowly and resist sliding on ordinary turns.
   const shift=dt&&forward>35?clamp((forward-fw)/(dt*650),-1,1):0;
   c.load=(c.load||0)+(shift-(c.load||0))*(1-Math.exp(-dt*11/Math.sqrt(spec.mass)));
   const grip=(1+.16*(spec.mass-1))*(1-.17*c.load)*Dynamics.grip(surface,s.weather)*(sky.grip||1)*(1+counter*1.55);
   const slip=mq.drift?(advanced(s)?driftGrip[c.type]:.22):.004;
   const lateral=lateralSpeed*Math.pow(slip,dt*grip);
   c.vx=fw*ux-lateral*uy;c.vy=fw*uy+lateral*ux;
   if(frozen&&!(c.deck>=0)){c.vx*=Math.pow(.08,dt);c.vy*=Math.pow(.08,dt);}
  }
  c.skid=clamp(Math.abs(lateralSpeed)/Math.max(100,Math.abs(forward)*.56),0,1);
  if(air){
   c.airPitch=clamp((c.airPitch||0)+(mq.gas||0)*dt*.58,-.72,.72);
  }else c.airPitch=(c.airPitch||0)*Math.exp(-dt*5.5);
  if(!air&&!(c.deck>=0))for(const z of s.zones)if(Math.hypot(c.x-z.x,c.y-z.y)<z.r+18){c.vx*=Math.pow(.14,dt);c.vy*=Math.pow(.14,dt);}
  if(!s.humans&&!c.id&&s.tricks)ext.LCRAirwaves.drive(s,boosting);
  if(wind?.force&&!(c.safeUntil>s.time)&&!(c.deck>=0)){
   // Mostly sideways. Along the road it is only a stiff breeze.
   const push=wind.force*300*dt*(air?.45:1)/Math.sqrt(spec.mass),side=(Math.sin(wind.a)*ux-Math.cos(wind.a)*uy)*push,along=(Math.cos(wind.a)*ux+Math.sin(wind.a)*uy)*push*.22;
   c.vx+=along*ux-side*uy;c.vy+=along*uy+side*ux;
  }
  const ox=c.x,oy=c.y; c.x=clamp(c.x+c.vx*dt,left+22,right-22);c.y=clamp(c.y+c.vy*dt,top+22,bottom-22);
  if(s.full)Arenas.roadHeight(s,c,ox,oy,dt);
  if(c.bigAir){delete c.bigAir;charge(s,c);c.slamDue=true;event(s,'bigair',c.x,c.y,c.id);}
  if(c.slamDue){
   delete c.slamDue;
   const stunL=perk(s,c,'stunt'),slamR=(64+stunL*35)*(s.mutators?.lowgrav?1.4:1),slamD=(20+stunL*8)*(s.mutators?.lowgrav?1.35:1);
   burst(s,c.x,c.y,'#ffcf64',18);
   for(const r of s.cars){
    if(r.id===c.id||!r.hp||immune(s,r,c.id)||apart(s,r,c)>=28)continue;
    const dx=r.x-c.x,dy=r.y-c.y,dist=Math.hypot(dx,dy);
    if(dist>slamR)continue;
    const n=Math.max(1,dist);
    r.vx+=dx/n*210/r.spec.mass;r.vy+=dy/n*210/r.spec.mass;
    strike(r,slamD,c.id,c.x,c.y,'slam');
   }
   event(s,'slam',c.x,c.y,c.id);
  }
  if(s.stopLines?.length&&!air&&!(c.safeUntil>s.time)){
   for(const line of s.stopLines){
    if(line.owner===c.id||immune(s,c,line.owner)||line.hit.includes(c.id)||line.deck!==(c.deck??-1)||apart(s,c,{x:(line.x1+line.x2)/2,y:(line.y1+line.y2)/2,z:line.z,deck:line.deck})>28)continue;
    const vx=line.x2-line.x1,vy=line.y2-line.y1,n=vx*vx+vy*vy||1;
    const dist=(x,y)=>{const t=clamp(((x-line.x1)*vx+(y-line.y1)*vy)/n,0,1);return Math.hypot(x-(line.x1+t*vx),y-(line.y1+t*vy));};
    const before=dist(ox,oy),after=dist(c.x,c.y);
    if(after>24||before<=24)continue;
    line.hit.push(c.id);
    const protectedCar=c.shield>0||c.juggernaut>0;
    if(!protectedCar){c.vx*=.34;c.vy*=.34;c.stopBrake=.48;}
    strike(c,14,line.owner,line.x1,line.y1,'crossingGuard');
    if(protectedCar)continue;
    event(s,'crossingBrake',c.x,c.y,line.owner);
    Object.assign(s.events.at(-1),{target:c.id,deck:line.deck});
    burst(s,c.x,c.y,'#f4df9c',7);
   }
  }
  let blocked=false;
  const det=queueBlast(c.id);
  for(const p of queryProps(s,Math.min(ox,c.x),Math.min(oy,c.y),Math.max(ox,c.x),Math.max(oy,c.y),46)){
   if(p.broken||onDeck(c,p))continue;
   const contact=wallContact(s,c,p);if(!contact)continue;
   if(p.kind==='scenery'&&c.z-(p.baseZ||0)>(p.height||34))continue;
   // A jump can clear low cover. Permanent walls still bound the road
   // while falling, or the first grounded step can start inside a wall.
   if(s.hills?.length&&p.kind!=='wall'&&p.kind!=='fountain'&&Math.abs((c.z||0)-(p.baseZ||0))>(p.height||80))continue;
   if(p.kind==='kiosk'||p.kind==='crate'){
    if(c.z-(p.baseZ||0)>34)continue;
    // If an impact changed an airborne car's trajectory, crush low
    // cover on landing instead of leaving the car embedded in it.
    if((c.airVz<0||air&&c.flight<hangTime*.5)&&intersects(ox,oy,p))hitProp(s,p,p.hp,c.vx,c.vy,det);
   }
   if(Impact.barrier(s,c,p,strike))break;
   // A square hit at 50 mph opens a marked shutter for any chassis.
   const shutter=p.feature==='shutter';
   if(shutter&&Math.abs(p.across?c.vy:c.vx)>=178)hitProp(s,p,p.hp,c.vx,c.vy,det);
   else if(speed>95)hitProp(s,p,(speed-75)*.24*spec.mass*(ramb?2.2:c.juggernaut>0?1.5:1),c.vx,c.vy,det);
   if(shutter&&!p.broken&&human&&!(p.hintUntil>s.time)){
    event(s,'shutterHint',c.x,c.y,c.id);p.hintUntil=s.time+4;
   }
   if(!p.broken){
    if(c.type===9&&c.tiltWindow>0&&!(c.empStall>0)&&!(c.frozen>0)){
     const left=Math.abs(c.x-(p.x-24)),right=Math.abs(c.x-(p.x+p.w+24));
     const top=Math.abs(c.y-(p.y-24)),bottom=Math.abs(c.y-(p.y+p.h+24));
     const edge=Math.min(left,right,top,bottom),nx=edge===left?-1:edge===right?1:0,ny=edge===top?-1:edge===bottom?1:0;
     if(kickback(s,c,speed,nx,ny,ox,oy))break;
    }
    blocked=true;wallResponse(s,c,p,ox,oy,speed,dt,environment,contact);break;
   }
   c.vx*=.79;c.vy*=.79;
  }
  if(!c.hp)continue;
  let edgeHit=0;
  const edgeX=c.x===left+22||c.x===right-22,edgeY=c.y===top+22||c.y===bottom-22;
  if(edgeX||edgeY){
   const nx=c.x===left+22?1:c.x===right-22?-1:0,ny=c.y===top+22?1:c.y===bottom-22?-1:0;
   if(!kickback(s,c,speed,nx,ny,c.x,c.y)){
    edgeHit=Math.max(Math.abs(c.vx*nx),Math.abs(c.vy*ny));
    if(edgeHit>130)metalWall(s,c,edgeHit,nx&&ny?nx*Math.SQRT1_2:nx,nx&&ny?ny*Math.SQRT1_2:ny);
    if(nx)c.vx*=-.26;if(ny)c.vy*=-.26;
   }
  }
  if(edgeHit>200&&!c.ram){environment(c,(edgeHit-180)*.026,'wall',edgeHit,edgeX?(c.x===left+22?left:right):c.x,edgeY?(c.y===top+22?top:bottom):c.y);c.ram=.25;}
  if(advanced(s)&&!s.fuse&&c.hp&&!(c.deck>=0))stunt(s,c,mq,ox,dt);
  c.stuck=(blocked||speed<25)&&mq.gas>.2?c.stuck+dt:Math.max(0,c.stuck-dt);
  // A same-frame shot follows the hatch's new nose; other specials keep their existing order.
  const hairpin=!s.sprint&&c.type===3&&mq.special&&!c.alt&&c.hp&&!frozen;
  if(hairpin){c.a+=(q.steer<0?-1:1)*HAIRPIN;c.vx*=.17;c.vy*=.17;if(advanced(s)){c.boost=Math.min(100,c.boost+30);c.charge=clamp((c.charge||0)+.4,0,1);if(c.charge>=1)charge(s,c);}}
  let usedTrigger=false;
  if(q.fire&&!s.mutators?.bumper&&!s.sprint&&!c.cool&&s.shots.length<130&&c.hp&&!frozen){
   const gun=triggerWeapon(c),breaker=gun==='breaker';
   // One simultaneous button press must not plant and detonate a bomb,
   // or spend the next round behind a fused shot.
   usedTrigger=gun==='remote'||!!c.fusion;
   if(s.humans&&human&&gun==='remote')c.remoteHeld=true;
   if(gun==='remote'&&c.armedRemote){
    s.remotes=s.remotes||[];
    for(let i=s.remotes.length-1;i>=0;i--){
     const b=s.remotes[i];if(b.owner!==c.id)continue;
     s.remotes.splice(i,1);
     const radius=b.radius??supplies.remote.blastR;
     explode(b.x,b.y,b.z||0,radius,34,c.id,'remote',false);
     for(const r of s.cars)if(r.id!==c.id&&r.hp&&!immune(s,r,c.id)&&Math.hypot(r.x-b.x,r.y-b.y)<radius&&s.hills?.length&&apart(s,r,b)<=28)r.airVz=Math.max(r.airVz||0,180);
    }
    c.armedRemote=0;c.cool=.35;if(!c.remote)delete c.equipped;
    event(s,'remoteDet',c.x,c.y,c.id);
   }else if(!breaker&&gun==='remote'&&c.remote>0){
    plantRemote(s,c,ux,uy);c.cool=.42;
   }else if(!breaker&&(gun==='scatter'||gun==='seeker'||gun==='napalm'||gun==='mortar'||gun==='rail'))firePack(s,c,gun);
   else{
   const ambush=advanced(s)&&c.cloak>0;
   if(ambush)c.cloak=0;
   const power=!breaker&&gun==='weapon';if(power)c.ammo--;
   let botDelay=c.boss ? .22 : .4;
   if(s.convoy&&c.id){
    const skill=allies(s,0,c.id)?'normal':s.skill;
    botDelay=skill==='hard' ? .25 : skill==='easy' ? .35 : .30;
   }
   c.cool=(advanced(s)?(power?.37:gunDelay[c.type])+(isHuman(s,c.id)?0:botDelay):power?.32:.26+(isHuman(s,c.id)?0:.23))*(od?.68:1);
   // Only the player's forward bullets get a small correction at launch.
   // The car keeps its heading, and rear fire and Breakers stay manual.
   const heading=shotHeading(s,c,breaker?'breaker':gun);
   const [sx,sy]=heading!==c.a||hairpin?dir(heading):[ux,uy];
   const {speed,life}=WEAPONS[gun];
   s.shots.push({x:c.x+sx*31,y:c.y+sy*31,vx:sx*speed,vy:sy*speed,life,owner:c.id,power,bounces:power?bankCount(c):0});
   const shot=s.shots.at(-1);
   if(ambush)shot.ambush=true;
   if(c.z)shot.z=c.z;
   if(c.deck>=0)shot.deck=c.deck;
   pitch(s,c,shot);
   if(breaker){
    c.breaker=false;shot.breaker=true;
    event(s,'breaker',c.x,c.y,c.id);
   }
   else if(perk(s,c,'twin')){
    shot.twin=true;
    s.shots.push({...shot,x:shot.x-sy*9,y:shot.y+sx*9,twin:true});
    shot.x+=sy*9;shot.y-=sx*9;
   }
   if(ambush)event(s,'ambush',c.x,c.y,c.id);
   event(s,'fire',c.x,c.y,c.id);
   s.events.at(-1).gun=gun;
   }
   c.cool*=Math.pow(.85,perk(s,c,'reload'));
   c.reload=c.cool;
  }
  if(q.furnace&&c.hp){
   blasts.push({x:c.x,y:c.y,z:c.z||0,r:BOSSES.kiln.r,maxDmg:24,owner:c.id,kind:'furnace',ignite:false});
   event(s,'furnace',c.x,c.y,c.id);
   if(!(c.deck>=0))for(let i=0;i<5;i++){
    const a=c.a+(i+.5)*TAU/5,x=c.x+Math.cos(a)*140,y=c.y+Math.sin(a)*140;
    spawnFire(s,x,y,floorAt(s,x,y),c.id,{r:44,safe:true,life:3.4});
   }
   // Half beaten, the furnace also throws slag past the ring.
   if(c.enraged)for(let i=0;i<4;i++){
    const a=c.a+i*TAU/4;
    addStrike(s,c,c.x+Math.cos(a)*330,c.y+Math.sin(a)*330,{at:s.time+.95+i*.08,r:78,dmg:18,kind:'slagshot',fire:true});
   }
  }
  if(q.tidal&&c.hp){
   const tr=c.enraged?310:BOSSES.tide.r;
   if(s.fires?.length)s.fires=s.fires.filter(f=>Math.hypot(f.x-c.x,f.y-c.y)>tr);
   for(const r of s.cars){
    if(r.id===c.id||!r.hp||immune(s,r,c.id)||!sameStreet(c,r))continue;
    const dx=r.x-c.x,dy=r.y-c.y,d=Math.hypot(dx,dy);
    if(d>tr)continue;
    const n=Math.max(1,d),force=(r.shield>0?110:360)/r.spec.mass;
    r.vx+=dx/n*force;r.vy+=dy/n*force;
    strike(r,c.enraged?24:18,c.id,c.x,c.y,'tide');
   }
   const count=c.enraged?5:3;
   for(let i=0;i<count;i++){
    const a=c.a+i*TAU/count,mx=c.x+Math.cos(a)*155,my=c.y+Math.sin(a)*155;
    s.mines.push({x:mx,y:my,owner:c.id,life:10,kind:'mine',z:floorAt(s,mx,my)});
   }
   burst(s,c.x,c.y,'#36f5e6',26);event(s,'tide',c.x,c.y,c.id);s.events.at(-1).radius=tr;
  }
  if(q.special&&!s.sprint&&!s.fuse&&!s.explore&&!c.alt&&c.hp&&!frozen&&!stalled&&(c.type!==8||c.fareCharge>=1)){
   const oc=perk(s,c,'overclock');
   c.alt=oc?4.55:7;
   if(!s.humans&&!c.id&&s.tricks&&c.type!==5)ext.LCRAirwaves.special(s,speed);
   if(c.type===0){if(advanced(s)){const nx=ox-uy*(q.steer<0?-16:16),ny=oy+ux*(q.steer<0?-16:16);if(!safePush(s,c,nx,ny)){c.x=ox;c.y=oy;}c.boost=Math.min(100,c.boost+20);if(oc)c.shield=Math.max(c.shield||0,1.2);}else{c.x=ox;c.y=oy;}c.a+=(q.steer<0?-1:1)*.52;c.vx+=-uy*(q.steer<0?-205:205);c.vy+=ux*(q.steer<0?-205:205);}
   if(c.type===1){const range=(advanced(s)?245:205)+(oc?60:0);const rivals=s.cars.filter(r=>(q.towId===undefined||q.towId===r.id)&&r.id!==c.id&&r.hp>0&&!immune(s,r,c.id)&&sameStreet(c,r)&&Math.hypot(r.x-c.x,r.y-c.y)<range&&!lineBlocked(s,c.x,c.y,r.x,r.y));const t=rivals.sort((a,b)=>Math.hypot(a.x-c.x,a.y-c.y)-Math.hypot(b.x-c.x,b.y-c.y))[0];if(t){const g=Math.max(1,Math.hypot(t.x-c.x,t.y-c.y));const pull=oc?460:350;t.vx+=(c.x-t.x)/g*pull;t.vy+=(c.y-t.y)/g*pull;strike(t,oc?24:12,c.id,c.x,c.y,'special');}else if(advanced(s))c.alt=1;}
   if(c.type===2){
    if(s.full)for(const lat of oc?[-52,-26,0,26,52]:[-26,0,26]){
     const x=c.x-ux*48-uy*lat,y=c.y-uy*48+ux*lat,z=c.deck>=0?c.z:floorAt(s,x,y);
     s.mines.push({x,y,owner:c.id,life:8,...(z?{z}:{})});
    }
    else{layMine(s,c,ux,uy,48,8);if(oc)layMine(s,c,ux,uy,80,8);}
   }
   if(c.type===4){
    const empR=(c.bossKind==='warden'&&c.enraged?300:220)+(oc?80:0),empDmg=c.bossKind==='warden'?c.enraged?20:10:oc?18:8;
    for(const b of s.shots)if(b.owner!==c.id&&!allies(s,b.owner,c.id)&&Math.hypot(b.x-c.x,b.y-c.y)<=empR)b.life=0;
    for(const m of s.mines)if(m.owner!==c.id&&!allies(s,m.owner,c.id)&&Math.hypot(m.x-c.x,m.y-c.y)<=empR)m.life=0;
    if(s.remotes?.length)for(const b of s.remotes)if(b.owner!==c.id&&!allies(s,b.owner,c.id)&&Math.hypot(b.x-c.x,b.y-c.y)<=empR){b.life=0;const ow=s.cars[b.owner];if(ow)ow.armedRemote=0;}
    if(!s.arcs)s.arcs=[];
    for(const r of s.cars){
     if(r.id===c.id||!r.hp||immune(s,r,c.id)||apart(s,r,c)>32)continue;
     const dx=r.x-c.x,dy=r.y-c.y,dist=Math.hypot(dx,dy);
     if(dist>empR)continue;
     const n=Math.max(1,dist);
     r.shield=0;r.empStall=1.1;r.chargeUp=null;r.tow=null;r.windup=null;
     r.vx+=dx/n*175/r.spec.mass;r.vy+=dy/n*175/r.spec.mass;
     strike(r,empDmg,c.id,c.x,c.y,'special');
     s.arcs.push({x1:c.x,y1:c.y,z1:18+(c.z||0),x2:r.x,y2:r.y,z2:18+(r.z||0),color:'#70f0ff',life:.35});
    }
    burst(s,c.x,c.y,'#64f6ff',16);event(s,'emp',c.x,c.y,c.id);
   }
   if(c.type===5){
    c.ramBoost=oc?1.7:1.15;
    if(!s.humans&&!c.id&&s.tricks)ext.LCRAirwaves.special(s,speed);
    c.vx+=ux*(oc?380:280);c.vy+=uy*(oc?380:280);
    burst(s,c.x,c.y,'#ffae42',16);event(s,'afterburn',c.x,c.y,c.id);
   }
   if(c.type===6){
    const ripR=oc?310:245;
    const reaches=r=>apart(s,r,c)<32&&Math.hypot(r.x-c.x,r.y-c.y)<=ripR&&!lineBlocked(s,c.x,c.y,r.x,r.y);
    c.burning=c.burnTick=0;
    if(oc)c.hp=Math.min(c.maxHp,c.hp+18);
    s.fires=s.fires.filter(f=>!reaches(f));
    for(const r of s.cars){
     if(!r.hp||r===c||immune(s,r,c.id)||!sameStreet(c,r)||!reaches(r))continue;
     const dx=r.x-c.x,dy=r.y-c.y,force=(r.shield>0?85:340)/r.spec.mass/Math.max(1,Math.hypot(dx,dy));
     r.vx+=dx*force;r.vy+=dy*force;
     strike(r,oc?18:c.bossKind?12:7,c.id,c.x,c.y,'riptide');
    }
    burst(s,c.x,c.y,'#5fffe5',22);event(s,'riptide',c.x,c.y,c.id);
   }
   if(c.type===7){
    const cfR=oc?320:240,rolls=!(c.deck>=0)&&Arenas.rolling?.(s),along=(x,y)=>rolls?floorAt(s,x,y):c.z||0;
    for(const side of [-1,1]){
     let x=c.x,y=c.y;
     for(let d=40;d<=cfR;d+=40){
      const tx=c.x-uy*d*side,ty=c.y+ux*d*side;
      if(lineBlocked(s,c.x,c.y,tx,ty)||queryProps(s,tx,ty,tx,ty,8).some(p=>!p.broken&&intersects(tx,ty,p,8)))break;
      x=tx;y=ty;
      if(advanced(s)&&d%80===0)spawnFire(s,x,y,along(x,y),c.id,{safe:true,life:2.4,r:39});
      burst(s,x,y,'#ff8b39',3);
     }
     s.arcs.push({x1:c.x,y1:c.y,z1:14+(c.z||0),x2:x,y2:y,z2:14+along(x,y),color:'#ff762f',life:.34});
    }
    for(const r of s.cars){
     if(!r.hp||r===c||immune(s,r,c.id)||!sameStreet(c,r)||apart(s,r,c)>32)continue;
     const dx=r.x-c.x,dy=r.y-c.y;
     if(Math.abs(dx*ux+dy*uy)>72||Math.abs(dy*ux-dx*uy)>cfR||lineBlocked(s,c.x,c.y,r.x,r.y))continue;
     strike(r,oc?30:17,c.id,c.x,c.y,'crossfire');
     if(advanced(s)&&!(r.shield>0)&&!(r.juggernaut>0)){
      if(c.id===0&&r.frozen>0&&perk(s,c,'thermal'))thermalShock(r);
      else{r.burning=Math.max(r.burning||0,3.2);r.burnBy=c.id;}
     }
    }
    event(s,'crossfire',c.x,c.y,c.id);
   }
   if(c.type===8){
    const d=Math.hypot(c.vx,c.vy),ux=d>1?c.vx/d:Math.cos(c.a),uy=d>1?c.vy/d:Math.sin(c.a);
    c.fareCharge=c.fareReady=0;c.fareRush=oc?2.05:1.5;
    c.vx+=ux*(oc?345:265);c.vy+=uy*(oc?345:265);
    c.boost=Math.min(100,c.boost+(oc?32:20));
    for(const r of s.cars){
     if(r===c||!r.hp||immune(s,r,c.id)||!sameStreet(c,r))continue;
     const dx=r.x-c.x,dy=r.y-c.y,forward=dx*ux+dy*uy,side=Math.abs(dx*uy-dy*ux);
     if(forward<0||forward>(oc?155:112)||side>47||r.safeUntil>s.time||lineBlocked(s,c.x,c.y,r.x,r.y))continue;
     if(!(r.shield>0||r.juggernaut>0)){r.vx+=ux*(oc?205:145)/r.spec.mass;r.vy+=uy*(oc?205:145)/r.spec.mass;}
     strike(r,oc?26:17,c.id,c.x,c.y,'fareRush');
    }
    burst(s,c.x,c.y,'#f4d14b',18);event(s,'fareRush',c.x,c.y,c.id);
   }
   if(c.type===9){
    c.tiltWindow=oc?1.6:1.12;
    event(s,'tiltArm',c.x,c.y,c.id);
   }
   if(c.type===10){
    c.stopPaddle=oc?3.8:2.9;
    const ux=Math.cos(c.a),uy=Math.sin(c.a),cx=c.x-ux*154,cy=c.y-uy*154,lateral=oc?94:80;
    const deck=c.deck??-1,z=deck<0&&s.full&&Arenas.rolling?.(s)?floorAt(s,cx,cy):c.z||0;
    const line={x1:cx-uy*lateral,y1:cy+ux*lateral,x2:cx+uy*lateral,y2:cy-ux*lateral,life:oc?4.4:3.2,owner:c.id,deck,z,a:c.a,hit:[c.id]};
    (s.stopLines||(s.stopLines=[])).push(line);
    if(s.stopLines.length>12)s.stopLines.shift();
    burst(s,c.x,c.y,'#f4dd98',10);event(s,'crossingGuard',c.x,c.y,c.id);
   }
   burst(s,c.x,c.y,c.spec.accent,8);event(s,'special',c.x,c.y,c.id);
  }
  // Shield is the defensive escape from ice. EMP still blocks every energy move.
  if(advanced(s)&&c.hp&&q.shield&&canPopShield(s,c)){
   c.shield=0;
   blasts.push({x:c.x,y:c.y,z:c.z||0,r:175,maxDmg:32,owner:0,kind:'nova',ignite:false});
   event(s,'nova',c.x,c.y,0);
  }
  if(advanced(s)&&!s.sprint&&c.hp&&!stalled&&!(c.energyCool>0)){
   if(!frozen&&q.freeze&&c.boost>=energyCost(s,c,'freeze')){
    c.boost=clamp(c.boost-energyCost(s,c,'freeze'),0,100);c.energyCool=3.2;
    const t=lockOn(s,c);
    const guideTarget=t&&Math.abs(gap(Math.atan2(t.y-c.y,t.x-c.x),c.a))<.28?t:null;
    const {speed,life}=WEAPONS.freeze;
    const bolt={x:c.x+ux*31,y:c.y+uy*31,vx:ux*speed,vy:uy*speed,life,owner:c.id,power:false,bounces:0,kind:'freeze',z:c.z||0};
    if(c.deck>=0)bolt.deck=c.deck;
    if(guideTarget){bolt.lock=guideTarget.id;bolt.freezeGuide=true;}
    s.shots.push(pitch(s,c,bolt));event(s,'freezeFire',c.x,c.y,c.id);
   }else if(q.shield&&shieldReady(s,c)){
    c.boost=clamp(c.boost-energyCost(s,c,'shield'),0,100);c.shield=2.3+1.5*perk(s,c,'shell');c.energyCool=4.5;c.shieldCool=SHIELD_RECHARGE;c.burning=0;c.frozen=0;
    c.returnUntil=s.time+RETURN_WINDOW;
    if(perk(s,c,'frost'))for(const r of s.cars){
     if(!r.id||!r.hp||r.shield>0||r.juggernaut>0||apart(s,r,c)>28||Math.hypot(r.x-c.x,r.y-c.y)>150)continue;
     if(r.burning>0&&perk(s,c,'thermal'))thermalShock(r);
     else{r.frozen=2.2;r.grudge=s.time+4;event(s,'freezeHit',r.x,r.y,r.id);}
    }
    burst(s,c.x,c.y,'#88f7ff',10);event(s,'shield',c.x,c.y,c.id);
   }else if(!frozen&&q.mine&&c.boost>=energyCost(s,c,'mine')){
    c.boost=clamp(c.boost-energyCost(s,c,'mine'),0,100);c.energyCool=2.8;
    layMine(s,c,ux,uy,46,12,'mine');
    event(s,'mineDrop',c.x,c.y,c.id);
   }else if(!frozen&&q.hop&&hopGround(c,air)&&c.boost>=energyCost(s,c,'hop')){
    c.boost=clamp(c.boost-energyCost(s,c,'hop'),0,100);c.energyCool=1.6;
    const hopMult=(1+.25*perk(s,c,'stunt'))*(s.mutators?.lowgrav?1.35:1);
    if(s.hills?.length){c.airVz=235*hopMult;}
    else{c.flight=.48;c.flightBaseZ=c.roadZ||0;c.hopArc=true;}
    event(s,'hop',c.x,c.y,c.id);
   }else if(!frozen&&q.rear&&!usedTrigger&&c.boost>=energyCost(s,c,'rear')){
    c.boost=clamp(c.boost-energyCost(s,c,'rear'),0,100);c.energyCool=1.2;
    const gun=equipped(c),back=c.a+Math.PI;
    if(gun==='remote'){
     if(c.armedRemote){
      s.remotes=s.remotes||[];
      for(let i=s.remotes.length-1;i>=0;i--){
       const b=s.remotes[i];if(b.owner!==c.id)continue;
       s.remotes.splice(i,1);explode(b.x,b.y,b.z||0,b.radius??supplies.remote.blastR,34,c.id,'remote',false);
      }
      c.armedRemote=0;if(!c.remote)delete c.equipped;event(s,'remoteDet',c.x,c.y,c.id);
     }else if(c.remote>0){
      plantRemote(s,c,ux,uy,true);
     }
    }else if(gun==='scatter'||gun==='seeker'||gun==='napalm'||gun==='mortar'||gun==='rail'){
     firePack(s,c,gun,back);c.cool*=Math.pow(.85,perk(s,c,'reload'));
    }else{
     const ambush=advanced(s)&&c.cloak>0;if(ambush)c.cloak=0;
     const power=gun==='weapon';if(power)c.ammo--;
     const {speed,life}=WEAPONS[gun];
     const shot={x:c.x-ux*31,y:c.y-uy*31,vx:-ux*speed,vy:-uy*speed,life,owner:c.id,power,bounces:power?bankCount(c):0,rear:true,...(ambush?{ambush:true}:{}),...(c.z?{z:c.z}:{}),...(c.deck>=0?{deck:c.deck}:{})};
     pitch(s,c,shot);
     if(perk(s,c,'twin')){
      shot.twin=true;s.shots.push({...shot,x:shot.x+uy*9,y:shot.y-ux*9,twin:true});shot.x-=uy*9;shot.y+=ux*9;
     }
     s.shots.push(shot);
    }
    event(s,'rearFire',c.x,c.y,c.id);
    s.events.at(-1).gun=gun;
   }
  }
  for(const p of s.pickups){
   if(p.expires<=s.time||apart(s,c,p)>16||p.ready>s.time||Math.hypot(c.x-p.x,c.y-p.y)>35||c.hp<=0)continue;
   const item=supplies[p.kind];
   if(s.mutators?.bumper&&item.field)continue;
   if(p.kind==='repair'&&c.hp>=c.maxHp-2||s.full&&p.kind==='boost'&&c.boost>=98)continue;
   if(p.kind==='overdrive'&&c.overdrive>5.5)continue;
   if(p.kind==='cloak'&&c.cloak>5)continue;
   if(p.kind==='juggernaut'&&c.juggernaut>6)continue;
   if(advanced(s)?item.field&&c[item.field]>=item.cap:p.kind==='weapon'&&c.ammo>=9)continue;
   pickup(c,p.kind,p.amount);
   if(s.humans&&human&&p.kind==='remote'&&carIn.fire)c.remoteHeld=true;
   if(s.panels&&p.kind==='repair')ext.LCRPanels.repair(c);
   if(c.metal&&p.kind==='repair'){
    const m=c.metal,k=c.hp===c.maxHp?0:.46;
    c.metal={...m,hood:m.hood*k,door:m.door*k,glass:m.glass*k,bumper:m.bumper*k,wheel:m.wheel*k,
     dents:(m.dents||[]).map(d=>({...d,depth:d.depth*k})).filter(d=>d.depth>.025),lamps:k<.5?0:(m.lamps||0),roof:(m.roof||0)*k};
   }
   if(p.cargo){
    c.boost=100;s.drop=null;event(s,'claimed',p.x,p.y,c.id);
   }
   if(p.salvage)event(s,'salvaged',p.x,p.y,c.id);
   p.ready=p.permanent?s.time+refillTime(s,p.kind):Infinity;
   event(s,p.kind,p.x,p.y,c.id);
  }
  if(s.convoy){
   const contact=ext.LCRTraffic.ramConvoy(s,c);
   if(contact)burst(s,contact.x,contact.y,'#ffc478',10,s.convoy.target.z);
  }
  if(s.full)Arenas.linkRide(s,c);
 }
 for(let i=0;i<s.cars.length;i++)for(let j=i+1;j<s.cars.length;j++){
  const a=s.cars[i],b=s.cars[j];if(!a.hp||!b.hp||apart(s,a,b)>35)continue;
  const hitbox=Dynamics?.contact?.(a,b);if(!hitbox)continue;
  const {nx,ny,depth,pointX,pointY,sideA,sideB}=hitbox;
  if(s.fuse)passFuse(s,a,b);
  const sep=Math.min(depth+.02,80),massA=a.spec.mass,massB=b.spec.mass,total=massA+massB;
  const ax=a.x,ay=a.y,bx=b.x,by=b.y;
  const aMoved=safePush(s,a,ax-nx*sep*(massB/total),ay-ny*sep*(massB/total));
  const bMoved=safePush(s,b,bx+nx*sep*(massA/total),by+ny*sep*(massA/total));
  if(!bMoved&&aMoved)safePush(s,a,ax-nx*sep,ay-ny*sep);
  if(!aMoved&&bMoved)safePush(s,b,bx+nx*sep,by+ny*sep);
  const v=(a.vx-b.vx)*nx+(a.vy-b.vy)*ny;
  const tangentX=-ny,tangentY=nx,slide=(a.vx-b.vx)*tangentX+(a.vy-b.vy)*tangentY;
  if(v<8){
   if(Math.abs(slide)>55){const scrape=Math.min(Math.abs(slide)*.055,18),sg=Math.sign(slide),impulse=sg*scrape;
    a.vx-=tangentX*impulse/massA;a.vy-=tangentY*impulse/massA;
    b.vx+=tangentX*impulse/massB;b.vy+=tangentY*impulse/massB;
    if(s.night&&Math.abs(slide)>115)metalPair(s,a,b,Math.abs(slide),.5,nx,ny,pointX,pointY,sideA,sideB);
   }
   continue;
  }
  // Determine the striking side before applying the impulse. Car IDs do not
  // decide who initiated a collision; a head-on hit can have two attackers.
  const da=Math.max(0,a.vx*nx+a.vy*ny),db=Math.max(0,-b.vx*nx-b.vy*ny);
  const share=da/(da+db);
  if(s.night&&v>=130&&!a.ram&&!b.ram)metalPair(s,a,b,v,share,nx,ny,pointX,pointY,sideA,sideB);
  const mA=a.spec.mass*(a.juggernaut>0?1.6:1),mB=b.spec.mass*(b.juggernaut>0?1.6:1);
  // A shared impulse accounts for both masses. A truck carries more
  // speed through a light coupe. Cap the initial kick at extreme speeds.
  const contactImpulse=Math.min(v*1.16,280)/(1/mA+1/mB);
  a.vx-=nx*contactImpulse/mA;a.vy-=ny*contactImpulse/mA;
  b.vx+=nx*contactImpulse/mB;b.vy+=ny*contactImpulse/mB;
  // Tangential friction turns a glancing blow into a scrape. The contact
  // point also applies yaw, so rear quarter hits spin more than square hits.
  const ia=1/Math.max(.01,mA*(Dynamics.dimensions(a.type)[0]**2+Dynamics.dimensions(a.type)[1]**2)/3);
  const ib=1/Math.max(.01,mB*(Dynamics.dimensions(b.type)[0]**2+Dynamics.dimensions(b.type)[1]**2)/3);
  const armAx=pointX-a.x,armAy=pointY-a.y,armBx=pointX-b.x,armBy=pointY-b.y;
  const ra=armAx*ny-armAy*nx,rb=armBx*ny-armBy*nx;
  // Afterburner's thrust holds the attacker's heading. The angled bumper
  // pushes a glancing target out of the line of travel, with equal recoil.
  a.spinOut=clamp((a.spinOut||0)-ra*contactImpulse*ia*(a.ramBoost>0?.04:1),-1.8,1.8);
  b.spinOut=clamp((b.spinOut||0)+rb*contactImpulse*ib*(b.ramBoost>0?.04:1),-1.8,1.8);
  let jt=clamp(slide/(1/mA+1/mB),-contactImpulse*.46,contactImpulse*.46);
  if(a.ramBoost>0&&da>db||b.ramBoost>0&&db>da){
   const offset=(bx-ax)*tangentX+(by-ay)*tangentY;
   const width=Dynamics.dimensions(a.type)[1]+Dynamics.dimensions(b.type)[1];
   jt+=contactImpulse*.58*clamp(offset/width,-1,1);
  }
  a.vx-=tangentX*jt/mA;a.vy-=tangentY*jt/mA;
  b.vx+=tangentX*jt/mB;b.vy+=tangentY*jt/mB;
  if(v>105&&!a.ram&&!b.ram){const ambA=advanced(s)&&a.cloak>0,ambB=advanced(s)&&b.cloak>0;
   if(ambA){a.cloak=0;event(s,'ambush',a.x,a.y,a.id);}
   if(ambB){b.cloak=0;event(s,'ambush',b.x,b.y,b.id);}
   reverseRam=!s.humans&&s.tricks&&!a.id&&a.type===10&&(a.vx+nx*contactImpulse/mA)*Math.cos(a.a)+(a.vy+ny*contactImpulse/mA)*Math.sin(a.a)<-50;
   strike(b,ramLoss(s,a,b,v,share,ambA),a.id,a.x,a.y,'ram',share>=.5);
   reverseRam=false;
   const driver=share>=.5?a:b;
   if(driver.overdrive>0&&driver.juggernaut>0&&driver.boosting&&!allies(s,a.id,b.id))charge(s,driver);
   strike(a,ramLoss(s,b,a,v,1-share,ambB),b.id,b.x,b.y,'ram',share<.5);a.ram=b.ram=advanced(s)?.55:.3;if(!a.id)shock(b,share<.5);burst(s,(a.x+b.x)*.5,(a.y+b.y)*.5,'#faca70',12,0,'panel',[a.id,b.id]);event(s,'ram',(a.x+b.x)*.5,(a.y+b.y)*.5,share>=.5?a.id:b.id);}
 }
 Impact.pushHulks(s,dt,moveWreck,Dynamics.contact,blasts,apart);
 if(!s.explore&&!s.fuse)Impact.intercept(s,dt,blasts,coverBetween,allies);
 for(const m of s.mines){if(m.life<=0)continue;m.life-=dt;for(const c of s.cars)if(c.hp&&apart(s,c,m)<=14&&c.id!==m.owner&&!immune(s,c,m.owner)&&m.life>0&&Math.hypot(c.x-m.x,c.y-m.y)<(m.kind==='mine'?42:39)){
  if(m.kind==='mine'){
   const dx=c.x-m.x,dy=c.y-m.y,d=Math.max(1,Math.hypot(dx,dy));
   c.vx+=dx/d*180/c.spec.mass;c.vy+=dy/d*180/c.spec.mass;
   c.empStall=Math.max(c.empStall||0,1.0);
   strike(c,22,m.owner,m.x,m.y,'mine');
   burst(s,m.x,m.y,'#ff7d47',22,m.z,'mine');event(s,'blast',m.x,m.y,m.owner,m.z);
  }else{
   strike(c,17,m.owner,m.x,m.y,'decoy');c.vx*=.28;c.vy*=.28;burst(s,m.x,m.y,'#b082f8',20,m.z,'confetti');
  }
  m.life=0;
 }}
 s.mines=s.mines.filter(m=>m.life>0);
 if(s.remotes?.length){
  for(const b of s.remotes){
   if(b.life<=0)continue;
   b.life-=dt;
   b.x=clamp(b.x+b.vx*dt,left+16,right-16);b.y=clamp(b.y+b.vy*dt,top+16,bottom-16);
   b.vx*=Math.pow(.015,dt);b.vy*=Math.pow(.015,dt);
   if(!(b.deck>=0))b.z=floorAt(s,b.x,b.y);
  }
  s.remotes=s.remotes.filter(b=>b.life>0);
  for(const c of s.cars)if(c.armedRemote&&!s.remotes.some(b=>b.owner===c.id))c.armedRemote=0;
 }
 for(const shot of s.shots){
  // EMP neutralizes explosives before they move or detonate.
  if(shot.life<=0)continue;
  projectile=shot;
  if(!s.humans&&!shot.owner&&s.tricks)shot.firedAt??=s.time;
  if(shot.lock!==undefined)guide(s,shot,dt);
  const floorZ=s.full&&Arenas.terrainAt?Arenas.terrainAt(s,shot.x,shot.y).z:0;
  if(shot.vz!==undefined&&!(shot.deck>=0))climbShot(s,shot,dt);
  else if((shot.z||0)>floorZ&&!(shot.deck>=0)&&!shot.lob)shot.z=Math.max(floorZ,shot.z-SHOT_FALL*dt);
  shot.life-=dt;const x=shot.x,y=shot.y;shot.x+=shot.vx*dt;shot.y+=shot.vy*dt;
  if(s.full)Arenas.trackShot(s,shot,x,y);
  if(shot.dug)burst(s,shot.x,shot.y,'#8d7a58',4,shot.z);
  const det=queueBlast(shot.owner);
  const banks=shot.bounces;
  if(shot.x<left+3||shot.x>right-3||shot.y<top+3||shot.y>bottom-3){if(shot.bounces-->0){if(shot.x<left+3||shot.x>right-3)shot.vx*=-1;if(shot.y<top+3||shot.y>bottom-3)shot.vy*=-1;shot.x=x;shot.y=y;}else shot.life=0;}
  for(const p of queryProps(s,x,y,shot.x,shot.y,4)){
   if(shot.life<=0||p.broken||onDeck(shot,p)||!intersects(shot.x,shot.y,p,3))continue;
   if(shot.z-(p.baseZ||0)>20&&(p.kind==='kiosk'||p.kind==='crate'))continue;
   hitProp(s,p,shot.breaker||shot.kind==='mortar'||shot.kind==='rail'?40:shot.kind==='seeker'?18:shot.kind==='napalm'?14:shot.power?15:5,shot.vx,shot.vy,det);
   if((shot.breaker||shot.kind==='mortar'||shot.kind==='rail')&&p.broken){if(shot.kind==='mortar')shot.life=0;continue;}
   if(shot.bounces-->0&&!p.broken){
    if(x<p.x||x>p.x+p.w)shot.vx*=-1;else shot.vy*=-1;
    shot.x=x;shot.y=y;
   }else shot.life=0;
   break;
  }
  if(banks>0&&shot.bounces<banks&&shot.life>0){
   shot.bankLife=shot.life;
   event(s,'bankHit',shot.x,shot.y,shot.owner,shot.z||0);
  }
  if(shot.life>0&&s.convoy&&s.convoy.team[shot.owner]===1){
   const t=s.convoy.target,dx=shot.x-t.x,dy=shot.y-t.y;
   const u=Math.cos(t.a),v=Math.sin(t.a);
   if(Math.abs(dx*u+dy*v)<48&&Math.abs(dy*u-dx*v)<23&&Math.abs((shot.z||0)-(t.z||0))<=30){
    if(shot.kind!=='mortar')ext.LCRTraffic.hitConvoy(s,shot.owner,impactDamage(s,shot),shot);
    shot.life=0;burst(s,shot.x,shot.y,'#ffbf56',5);
   }
  }
  if(shot.life>0)Impact.cover(s,shot,x,y,blasts);
  for(const c of s.cars){
   if(shot.life<=0||c.hp<=0||c.id===shot.owner||immune(s,c,shot.owner)||(shot.lob?apart(s,shot,c)>18:Math.abs((shot.z||0)-(c.z||0))>(shot.vz===undefined?18:23))||Math.abs(c.x-shot.x)>84||Math.abs(c.y-shot.y)>84||!Impact.through(c,x,y,shot.x,shot.y,shot.z||0))continue;
   if(shot.kind==='seeker'&&!shot.returned&&shot.lock===c.id&&c.shield>0&&c.returnUntil>=s.time){
    returnSeeker(s,c,shot);break;
   }
   if(shot.kind==='rail'){
    if(shot.hitIds?.includes(c.id))continue;
    if(!shot.hitIds)shot.hitIds=[];
    shot.hitIds.push(c.id);
    const mult=shot.ambush?1.35:1;
    strike(c,WEAPONS.rail.dmg*mult,shot.owner,c.x-shot.vx,c.y-shot.vy,shot.ambush?'ambush':'rail');
    if(!s.arcs)s.arcs=[];
    s.arcs.push({x1:x,y1:y,z1:15+(shot.z||0),x2:c.x,y2:c.y,z2:15+(c.z||0),color:'#66e3ff',life:.28});
    // Only the first impact out of Cloak forks. One extra arc, even if
    // a banked bolt goes on to pierce several cars in the same group.
    const forks=shot.ambush&&shot.hitIds.length===1?2:1;
    let previous;
    for(let i=0;i<forks;i++){
     let chain=null,bestD=190;
     for(const n of s.cars){
      if(n===previous||n.id===shot.owner||n===c||!n.hp||immune(s,n,shot.owner)||apart(s,n,c)>28)continue;
      const nd=Math.hypot(n.x-c.x,n.y-c.y);
      if(nd<=bestD&&!coverBetween(s,c,n)){bestD=nd;chain=n;}
     }
     if(!chain)break;
     strike(chain,10*mult,shot.owner,c.x,c.y,'rail');
     s.arcs.push({x1:c.x,y1:c.y,z1:16+(c.z||0),x2:chain.x,y2:chain.y,z2:16+(chain.z||0),color:i?'#c497ff':'#9cf9ff',life:.4});
     previous=chain;
    }
    burst(s,shot.x,shot.y,'#66e3ff',12);continue;
   }
   if(shot.kind==='freeze'){
    if(!(c.shield>0)&&!(c.juggernaut>0)){
     if(shot.owner===0&&c.burning>0&&perk(s,s.cars[0],'thermal'))thermalShock(c);
     else{c.frozen=2.2;event(s,'freezeHit',c.x,c.y,c.id);}
    }
    strike(c,4*(shot.ambush?1.35:1),shot.owner,c.x-shot.vx,c.y-shot.vy,shot.ambush?'ambush':'freeze');
    shot.life=0;burst(s,shot.x,shot.y,'#72efff',10);continue;
   }
   if(shot.kind==='napalm'){
    strike(c,10*(shot.ambush?1.35:1),shot.owner,c.x-shot.vx,c.y-shot.vy,shot.ambush?'ambush':'napalm');
    if(!(c.shield>0)&&!(c.juggernaut>0)){
     if(shot.owner===0&&c.frozen>0&&perk(s,s.cars[0],'thermal'))thermalShock(c);
     else{c.burning=3.2;c.burnBy=shot.owner;event(s,'burn',c.x,c.y,c.id);}
    }
    shot.life=0;burst(s,shot.x,shot.y,'#ff5d30',14);continue;
   }
   if(shot.kind==='mortar'){shot.life=0;break;}
   const amount=impactDamage(s,shot)*(shot.ambush?1.35:1)*(shot.twin?.72:1);
   if(shot.shove&&!(c.shield>0||c.juggernaut>0||c.safeUntil>s.time)){
    const k=34/(WEAPONS.scatter.speed*c.spec.mass);
    c.vx+=k*shot.vx;c.vy+=k*shot.vy;
    if(s.matchRules){c.shovedBy=shot.owner;c.shoveUntil=s.time+1.65;}
   }
   strike(c,amount,shot.owner,c.x-shot.vx,c.y-shot.vy,shot.ambush?'ambush':shot.rear?'rearFire':shot.kind||(shot.breaker?'breaker':shot.power?'ricochet':'shot'));
   shot.life=0;
   burst(s,shot.x,shot.y,gunColor(shotGun(shot)),shot.breaker?14:5,shot.z||0);
  }
  if(shot.life<=0){
   if(shot.kind==='napalm'||shot.fusion==='firebird'||shot.fusion==='firestorm')
    spawnFire(s,shot.x,shot.y,shot.z,shot.owner,shot.fusion==='firestorm'?{r:94}:undefined);
   if(shot.breaker&&shot.owner===0&&perk(s,s.cars[0],'demolition'))blasts.push({x:shot.x,y:shot.y,z:shot.z||0,r:130,maxDmg:24,owner:0,kind:'demolition',ignite:false});
   if(shot.kind==='mortar')explode(shot.x,shot.y,shot.z||0,WEAPONS.mortar.blastR,shot.ambush?WEAPONS.mortar.dmg*1.35:WEAPONS.mortar.dmg,shot.owner,shot.ambush?'ambush':'mortar',false);
  }
 }
 projectile=null;
 if(s.strikes?.length){
  // Marks fade if the boss who placed them is wrecked first.
  for(const k of s.strikes)if(s.time>=k.at&&s.cars[k.owner].hp>0){
   blasts.push({x:k.x,y:k.y,z:k.z,r:k.r,maxDmg:k.dmg,owner:k.owner,kind:k.kind,ignite:!!k.fire});
   if(k.fire)spawnFire(s,k.x,k.y,k.z,k.owner,{safe:true});
   event(s,'strike',k.x,k.y,k.owner);
  }
  s.strikes=s.strikes.filter(k=>s.time<k.at&&s.cars[k.owner].hp>0);
 }
 if(s.shows){
  const activeShow=s.show;
  Shows?.step(s,dt,{
   strike:(c,n,x,y,kind)=>strike(c,n,-1,x,y,kind,false),blast:b=>blasts.push(b),
   event:(type,x,y,id)=>event(s,type,x,y,id),floor:(x,y)=>floorAt(s,x,y),
   fire:(x,y,z)=>spawnFire(s,x,y,z,-1),
   smash:(p,x,y)=>hitProp(s,p,p.hp,x,y,queueBlast(-1)),
   // Hills already have falling; flat maps borrow the arc of a hop.
   fling:(c,rise,span)=>{
    if(c.deck>=0)return;
    if(s.hills?.length)c.airVz=Math.max(c.airVz||0,Math.sqrt(1040*rise));
    else{c.fling={rise,span};c.flight=span;c.flightBaseZ=c.roadZ||0;c.hopArc=true;}
   },
   // Move cars off the spot where something solid has just come to rest.
   clear:p=>{
    const X=p.x+p.w/2,Y=p.y+p.h/2;
    for(const c of s.cars){
     if(!intersects(c.x,c.y,p)||Math.abs((c.z||0)-(p.baseZ||0))>34)continue;
     const a=Math.atan2(c.y-Y,c.x-X);let out=false;
     for(let i=0;i<8&&!out;i++)for(let d=40;d<130&&!out;d+=15){const t=a+(i%2?-1:1)*Math.ceil(i/2)*.7;out=safePush(s,c,X+Math.cos(t)*d,Y+Math.sin(t)*d);}
     if(!out)hitProp(s,p,p.hp,0,0);
    }
   }
  });
  if(s.perks&&!s.humans&&!s.explore&&activeShow&&!s.show){
   const ev=s.events[s.events.length-1];
   if(ev?.type==='showEnd'&&ev.clean&&s.cars[0].hp>0&&perk(s,s.cars[0],'showman')){
    s.cars[0].hp=Math.min(s.cars[0].maxHp,s.cars[0].hp+25);
    s.cars[0].overdrive=Math.max(s.cars[0].overdrive||0,5);
   }
  }
 }
 if(sky.sight)for(let i=shotsBefore;i<s.shots.length;i++){const c=s.cars[s.shots[i].owner];if(c)c.seenUntil=s.time+2.5;}
 resolveBlasts();
 s.shots=s.shots.filter(b=>b.life>0);
 if(s.fires?.length){
  for(const f of s.fires){
   f.life-=dt*(sky.burn||1);
   if(f.life<=0)continue;
   for(const c of s.cars){
    if(!c.hp||apart(s,c,f)>16||Math.hypot(c.x-f.x,c.y-f.y)>f.r+14)continue;
    if(immune(s,c,f.owner)||c.id===f.owner&&(f.safe||f.life>4.9))continue;
    if(c.shield>0||c.juggernaut>0)continue;
    if(f.owner===0&&c.id&&c.frozen>0&&perk(s,s.cars[0],'thermal')){thermalShock(c);continue;}
    c.burning=Math.max(c.burning||0,2.4);c.burnBy=f.owner;
    if(!s.explore&&f.born!==undefined&&f.born!==s.time)strike(c,6*dt,f.owner,f.x,f.y,'burn',f.owner!==c.id);
   }
  }
  s.fires=s.fires.filter(f=>f.life>0);
 }
 if(s.arcs?.length){
  for(const a of s.arcs)a.life-=dt;
  s.arcs=s.arcs.filter(a=>a.life>0);
 }
 if(s.night?.sites)Collapse?.tick(s,strike);
 stepHazards(s,dt,strike,s.arena==='airport'&&{
  strike:(c,n,x,y,kind)=>strike(c,n,-1,x,y,kind,false),event:(type,x,y,id)=>event(s,type,x,y,id),
  fling:(c,rise)=>{c.airVz=Math.max(c.airVz||0,Math.sqrt(1040*rise));},charge:c=>charge(s,c),
  shoved:(c,x,y)=>Impact.hazard(s,c,'tram',x,y,strike),spark:(x,y)=>burst(s,x,y,'#cfe2f4',5)
 });
 if(s.hazards?.length)s.hazards=s.hazards.filter(h=>h.kind!=='wheel'||h.life>0);
 // Resolve set-piece map effects queued in this step
 for(let i=s.events.length-1;i>=0;i--){
  const ev=s.events[i];if(ev.type!=='setpiece'||ev.done)continue;
  ev.done=true;
  if(ev.trigger==='empBlast'||ev.trigger==='arcBurst'){
   if(!s.arcs)s.arcs=[];
   for(const r of s.cars){
    if(!r.hp||Math.hypot(r.x-ev.x,r.y-ev.y)>480)continue;
    if(r.id||ev.by!==0){r.empStall=2.6;r.shield=0;strike(r,14,-1,ev.x,ev.y,'setpiece',false);}
    s.arcs.push({x1:ev.x,y1:ev.y,z1:40+floorAt(s,ev.x,ev.y),x2:r.x,y2:r.y,z2:18+(r.z||0),color:'#72efff',life:.55});
   }
  }else if(ev.trigger==='slagWave'){
   for(let k=0;k<4;k++){const a=k*TAU/4,x=ev.x+Math.cos(a)*85,y=ev.y+Math.sin(a)*85;spawnFire(s,x,y,floorAt(s,x,y),-1);}
   explode(ev.x,ev.y,floorAt(s,ev.x,ev.y),260,26,-1,'setpiece',true);
  }else if(ev.trigger==='flood'){
   for(const r of s.cars){
    if(!r.hp||Math.hypot(r.x-ev.x,r.y-ev.y)>380)continue;
    r.burning=0;r.boost=100;
    if(r.id){const dx=r.x-ev.x,dy=r.y-ev.y,n=Math.max(1,Math.hypot(dx,dy));r.vx+=dx/n*240;r.vy+=dy/n*240;}
   }
  }
 }
 // Fire pools and set pieces can trigger shatters and chain reactions late in the step.
 resolveBlasts();
 // Onslaught endless escalating wave director
 if(s.onslaught&&s.cars[0].hp>0){
  let aliveRivals=0;for(let i=1;i<s.cars.length;i++)if(s.cars[i].hp>0)aliveRivals++;
  if(aliveRivals===0&&(!s.rush||s.wave<s.bossLine.length)){
   if(!(s.waveTimer>0)){
    s.waveTimer=2.4;
    s.cars[0].hp=Math.min(s.cars[0].maxHp,s.cars[0].hp+35);
    s.cars[0].boost=100;
    pushEvent(s,{type:'waveClear',car:0,x:s.cars[0].x,y:s.cars[0].y,wave:s.wave});
   }else{
    s.waveTimer-=dt;
    if(s.waveTimer<=0){
     s.wave++;s.waveTimer=0;
     const scale=1+Math.min(.6,(s.wave-1)*.08)+Math.min(.45,Math.max(0,s.wave-9)*.025),isBoss=s.rush||s.wave%3===0;
     s.boss=isBoss;
     const line=arrivals(s,s.cars.length-1);
     s.remotes=(s.remotes||[]).filter(b=>!b.owner);
     const kind=bossForWave(s,s.wave),lead=BOSSES[kind];
     if(s.strikes)s.strikes=[];
     if(s.stopLines)s.stopLines=[];
     if(s.rush){
      // Stray fire from a defeated boss must not be credited to its replacement.
      for(const k of ['shots','mines','fires'])s[k]=s[k].filter(q=>q.owner!==1);
     }
     for(let i=1;i<s.cars.length;i++){
      const c=s.cars[i],[rx,ry,ra]=line[(i-1)%line.length],tz=floorAt(s,rx,ry);
      // A boss brings their own car; the regular driver gets theirs back after.
      if(i===1&&s.bossLine){
       c.homeCar??={spec:c.spec,type:c.type};
       Object.assign(c,lead?{spec:GARAGE[lead.type],type:lead.type}:c.homeCar);
      }
      const hp=Math.round(c.spec.hp*scale*(isBoss&&i===1?lead?.tough||1.5:1));
      refit(c);
      if(lead&&i===1)Object.assign(c,{bossKind:kind,bossNext:s.time+4});
      Object.assign(c,{x:rx,y:ry,a:ra,vx:0,vy:0,z:tz,roadZ:tz,airVz:0,deck:-1,hp,maxHp:hp,boss:isBoss&&i===1,burning:0,frozen:0,empStall:0,shield:0,cloak:0,juggernaut:0,alt:0,cool:0});
      if(i===1){
       c.homeName??=c.rivalName||'';
       if(isBoss)c.rivalName=s.rush?lead.name:(lead?.name||'The Warden')+' · W'+s.wave;
       else if(c.homeName)c.rivalName=c.homeName;
       else delete c.rivalName;
      }
     }
     // Supply Line packs rotate, so a long run sees every weapon.
     const packs=['rail','mortar','remote','seeker','napalm','scatter','weapon'].filter(k=>advanced(s)&&s.cars[0].seeker!==undefined||k==='weapon');
     for(let i=perk(s,s.cars[0],'crate');i>0&&!s.mutators?.bumper;i--){pickup(s.cars[0],packs[(s.wave+i*2)%packs.length]);s.cars[0].boost=100;}
     pushEvent(s,{type:'waveStart',car:0,x:s.cars[0].x,y:s.cars[0].y,wave:s.wave});
    }
   }
  }
 }
 settle(s,dt);
 if(s.time>300&&!s.onslaught){for(const c of s.cars)if(c.hp>0)environment(c,dt*4,'overtime',0);}
 if(s.fuse)tickFuse(s);
 if(s.race)ext.LCRRace.tick(s,dt,coverBetween);
 if(s.convoy||s.broadcast)ext.LCRTraffic.tick(s,dt);
 if(s.matchRules&&!s.convoy&&!s.race)advanceMatch(s);
 if(s.broadcast&&!s.broadcast.done&&s.matchRules.done)ext.LCRTraffic.finishRadio(s);
 // The road and the armor report jumps, landings and saves on their own.
 // Number those too, or a friend's game never hears of them.
 if(s.humans)for(const e of s.events)if(e.eid===undefined)e.eid=nextEid(s);
}
return {WIDTH,HEIGHT,bounds,easeIn,GARAGE,ARENAS,SKILLS,MUTATORS,WEAPONS,PERKS,RARES,BOSSES,bossForWave,perkOffer,takePerk,energyCost,attackLock,hopGround,shieldWait,shieldReady,RETURN_WINDOW,canPopShield,create,stockArena,startRush,startFuse,setupMatch,step,settle,hitProp,pickup,damage,outcome,supplies,refillTime,equipped,triggerWeapon,remoteDanger,shotGun,shotAge,shotHeight,gunColor,nextWeapon,rack,selectWeapon,cycle,lockOn,spreadStep,shotHeading,coverBetween,allies,ramForecast,Dynamics,Weather:Impact,FUSIONS,canFuse,fusionFor,fusionAmmo,shotColor};
});
