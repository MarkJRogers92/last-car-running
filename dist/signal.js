// Bus 13 is part of a regular match. Everything that can change a career
// stays on the match until results, including the contents of the tape deck.
(function(root,factory){
 const api=factory();
 if(typeof module==='object')module.exports=api;else root.LCRSignal=api;
})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
const stations=['mall','fossil','drivein','ironworks','suburbs','pier'];
// Bus 13 stops at the airport too, but it lost its last tape before the airport
// was built. The set stays six, so nobody's finished shelf gains a gap.
const indexOf=arena=>arena==='airport'?stations.length:stations.indexOf(arena);
const tapes=[
 ['Free play','Orbit Galleria',9,'Three in the morning, every game in the arcade spits out the same prize. A yellow bus ticket. On the back of mine, somebody wrote, “Keep the lights green.”'],
 ['The fold','Fossil Falls',3,'There’s a service road under the park. I drew it myself. Today I unfolded the map and found my daughter’s handwriting. “Dad, we’re still on it.”'],
 ['Open line','Dead Air Drive-In',2,'I lost my boy thirty years ago tonight. Six minutes ago he called the station. He asked why I was late picking him up. Then I heard the school bell.'],
 ['Hot type','Ironworks Scrapyard',5,'We melted down that old bus sign three times. Let the brass cool and there it is again. Number thirteen. Tonight the letters underneath it changed to “Out of service.”'],
 ['A substitute','Hillcrest Suburbs',10,'The children were all here at roll call. I counted twice. The only empty seat on that bus was the driver’s. So who shut the doors?'],
 ['Three taps','Blackwater Pier',6,'I tapped on the glass. Something tapped back. I wiped the silt away, and there was my own hand. Dry as a bone, waving from the other side.'],
 ['The return trip','87.3 FM  •  Listeners only',2,'For thirty years I’ve been telling you which way that bus went. I never told you how to bring it home. Six green lights. Eleven drivers. And one last thing. Hey, kiddo. Check behind your ear.']
];
// The transcript is also the take sheet. Keys stay stable for offline installs.
const lines={};
function take(key,who,text){lines[key]={who,text};}
function set(prefix,script,host){script.forEach((line,i)=>take(prefix+i,host??i,line));}
tapes.forEach((t,i)=>take('tape'+i,t[2],t[3]));
set('call',[
 'Flip the tape. I want another shot.',
 'Best of three. Put your title on it.',
 'Hold my calls. This one’s personal.',
 'I’ve marked a finish line. Meet me there.',
 'Shall we make it a double feature?',
 'Lunch break’s over. Back in the ring.',
 'Double or nothing. You in?',
 'One more run. Just you and me.',
 'Same pickup. Different ending.',
 'Player two wants a rematch.',
 'We’re settling this after school.'
]);
// A lead and a deficit get different challenges. At 1–1 June calls the
// score, leaving the rival a clean slot to challenge the player.
set('ahead',[
 'Side A was mine. Ready for side B?',
 'One more dent and I own that car.',
 'I’m up one, sweetheart. Shall we go live?',
 'I’ve plotted two wrecks. You’re halfway there.',
 'One space left in the family plot.',
 'One down. One more for the furnace.',
 'One more and I’m naming a reef after you.',
 'I’ve got one key. Hand over the spare.',
 'One trip down. Round trip costs double.',
 'Match ball. Try to stay out of the gutter.',
 'One more strike and I’m calling home.'
]);
set('behind',[
 'I taped that last hit. Found your blind spot.',
 'You got the first one. Now I’m collecting.',
 'You got me once. Let’s take a second caller.',
 'I’ve redrawn the route since you beat me.',
 'You’re one up. I’ve ordered fresh flowers.',
 'You dented it. I hammered it back out.',
 'One down? I’ve come back from deeper.',
 'You got me once. I changed the plates.',
 'You got the first ride free. Meter’s on.',
 'You’re up one. I’ve still got a multiball.',
 'You passed the first test. Here’s the final.'
]);
[
 [0,'June? The tape is playing. I took the batteries out.'],
 [1,'Dispatch, this tow slip is dated tomorrow.'],
 [8,'Cab eighty-seven. There’s a kid in the mirror. My back seat’s empty.'],
 [7,'That little brass key? It just turned by itself.'],
 [4,'Eleven porch lights. They’re blinking in pairs.'],
 [10,'Route thirteen. I can see the pier. We’re under it.']
].forEach(([who,text],i)=>take('leak'+i,who,text));
set('down',[
 'Aw, that was my good side!',
 'Who tows the tow truck?',
 'Cut to commercial!',
 'That road wasn’t there.',
 'I just waxed that hearse.',
 'There goes the company truck.',
 'I’m taking on water!',
 'Hey! My getaway car!',
 'That comes out of my tips!',
 'Oh, come on! I hit the flipper!',
 'That’s going on your record!'
]);
set('up',[
 'Hear that crunch? That’s stereo.',
 'I’ll send you the bill.',
 'You heard it here first.',
 'End of the road, just as drawn.',
 'I saved you a seat up front.',
 'Straight into the crusher.',
 'That one’s going to the bottom.',
 'And that’s how you lose a tail.',
 'This is your stop, honey.',
 'Bonus round, baby!',
 'One more tardy slip.'
]);
set('news',[
 'Last time out, Frankie Rewind caught your wreck on tape.',
 'Calder Vale hauled you off the road last time.',
 'That last wreck of yours? Guilty as charged, sweetheart.',
 'The Surveyor put you on the map last time. In pieces.',
 'Marrow sent you home in the back of a hearse last time.',
 'Last match, Kiln turned your ride into scrap.',
 'Riptide Rosie sank your last run.',
 'Johnny Fuse got away clean last time. You didn’t.',
 'Mona Miles ended your last ride a little early.',
 'Kit Voltage put your last wreck on the high score board.',
 'Principal Knox sent you straight to detention last time.'
],2);
set('dial',[
 'June Static here. You’re on eighty-seven point three. Who’s on the line?',
 'Your last run was a win. Now everybody wants a piece.',
 'Somebody stole your payback last time. That score’s still open.',
 'One wreck each. Next one takes the series.',
 'The lights are going out. Watch for a yellow bus.',
 'I’m picking up a signal. Look for the bus marked thirteen.',
 'That’s another tape. Get it back to the garage.',
 'The switch is live. Shoot the stripes to open the shortcut.',
 'We’ve got all six. Rewind the last tape. There’s something after the click.',
 'That’s two. The trophy and the paint are yours.',
 'Wrong place, wrong time. Somebody else took your rival.',
 'Last time, you took the series. Good luck keeping that paint clean.'
],2);
take('after',10,'Route thirteen to dispatch. I’ve got eleven aboard. Leave the porch lights on, June. We’re coming home.');
const effects=['tuner','rewind','gridDown','gridUp','gate','arc','magnet','water','steam','bell','metal','award','dialIn'];
const wraps=[
 ['Tape Loop','#d92350','#64fcff'],['Tow Stripe','#f2a327','#231b26'],['Dead Air','#5b2ab6','#ff8ced'],
 ['Contour','#42974d','#ffea76'],['Last Rites','#462375','#f5f1d5'],['Hot Metal','#c73313','#ffcb22'],
 ['Undercurrent','#008489','#adffdd'],['Live Fuse','#8d2447','#ff8624'],['Night Shift','#f8c534','#171522'],
 ['Jackpot','#f0338f','#53ffcb'],['Hall Pass','#980f19','#f5e5a0']
];
const home=['Homebound','#191d39','#ffcb39'];
const counter={ram:'Feints away from a charge',fire:'Shields sooner under fire',trap:'Swings wide behind you'};
const valid=i=>Number.isInteger(i)&&i>=0&&i<wraps.length;
const count=n=>Number.isSafeInteger(n)&&n>0?Math.min(n,999999):0;
function read(data){
 const record=wraps.map((_,i)=>{
  const q=data?.record?.[i];
  return {you:q?.you===1?1:0,them:q?.them===1?1:0,wins:count(q?.wins),losses:count(q?.losses),
    method:typeof q?.method==='string'&&Object.hasOwn(counter,q.method)?q.method:'',open:q?.open===true};
 });
 const last=data?.last,wrap=data?.wrap;
 return {record,wrap:wrap===11&&stations.every((_,i)=>data?.found?.[i]===true)?11:valid(wrap)&&record[wrap].wins?wrap:null,invite:valid(data?.invite)?data.invite:null,
  // Matches finished where there is no tape to find.
  away:count(data?.away),
  plays:stations.map((_,i)=>count(data?.plays?.[i])),found:stations.map((_,i)=>data?.found?.[i]===true),
  last:valid(last)?last:['win','stolen','trophy'].includes(last)?last:null,
  tuned:data?.tuned!==false};
}
const total=book=>book.found.filter(Boolean).length;
const method=kind=>['ram','slam','overkill'].includes(kind)?'ram':
 ['remote','mine','decoy','barrel','burn','napalm','mortar','crossfire','setpiece'].includes(kind)?'trap':'fire';
function inPlay(c,r){
 if(!r)return;
 c.counter=r.method;
 if(r.you&&r.them&&!c.vendetta){c.wrap=c.type;c.paint=wraps[c.type][1];}
}
function begin(s,book,round=0){
 if(!s.matchRules||s.air)return;
 const index=indexOf(s.arena||'mall');
 const rivals=s.cars.slice(1).filter(c=>!c.house).map(c=>{
  const r=book.record[c.type];
  inPlay(c,r);
  if(s.matchRules.fresh)inPlay(s.matchRules.fresh[c.id],r);
  // A call-out or an existing tie deserves the marquee, even when another
  // driver has the separate 400-point rematch bounty.
  const rank=(c.id===s.invited?64:0)+(r.you&&r.them?32:0)+(c.id===s.rematch?16:0)+(r.open?8:0)+
   (c.id===s.vendetta?4:0)+r.you+r.them;
  return {id:c.id,type:c.type,rank,you:r.you,them:r.them,open:r.open};
 });
 if(!rivals.length)return;
 const lead=rivals.reduce((a,b)=>b.rank>a.rank?b:a),tied=!!(lead.you&&lead.them);
 const recap=tied?'dial3':valid(book.last)?'news'+book.last:({win:'dial1',stolen:'dial2',trophy:'dial11'})[book.last]||'dial0';
 const challenge=(tied?'call':lead.you?'behind':lead.them?'ahead':'call')+lead.type;
 const called=lead.type===book.invite&&lead.id===s.invited;
 const air=s.air={index,lead,tied,called,recap,rivals,points:[],stolen:[],settled:false,dim:0,cut:0,
   calls:[{key:recap,at:3.2,expires:9},{key:challenge,at:8.7,expires:15,id:lead.id}]};
 if(s.full&&index>=0){
  install(s,air,book,round);
  // One calmer opening per career, across all arenas. An explicit call-out
  // or a returning rival keeps its introduction. A shot can still trip the relay.
  if(!book.away&&!book.plays.some(Boolean)&&!lead.rank&&book.last==null){
   air.first=true;
   air.calls=[air.calls[0],{key:'dial5',at:16,expires:22}];
   air.darkAt+=26;
  }
 }
}
// Use the same live target on the map, overhead label and chase HUD.
// A scored first life retires the series marker until the next match.
function focus(s){
 const a=s.air;
 if(!a||a.settled||!(a.tied||a.called||a.lead.open))return;
 const c=s.cars[a.lead.id];
 if(!c?.hp||c.cloak>0||c.safeUntil>s.time||a.points.some(p=>p.type===c.type))return;
 return c;
}
// Count the first direct wreck once for each opponent. Even if three lives
// are in play, another race is required to close a series.
function wreck(s,q){
 const a=s.air;
 if(!a||a.settled||!q.credited||q.by===q.target||!s.cars[q.by]||!s.cars[q.target])return;
 const own=q.by===0,r=a.rivals.find(v=>v.id===(own?q.target:q.target===0?q.by:q.target));
 if(!r||a.points.some(v=>v.type===r.type))return;
 if(!own&&q.target!==0){
  if(s.cars[q.target].backAt||!r.rank||a.stolen.includes(r.type))return;
  a.stolen.push(r.type);
  return {type:r.type,stolen:true};
 }
 const you=r.you+Number(own),them=r.them+Number(!own);
 const row={type:r.type,id:r.id,you,them,own,method:own?method(q.kind):'',won:you===2,lost:them===2};
 a.points.push(row);
 return row;
}
function finish(s,book,won,eliminator){
 const a=s.air;if(!a||a.settled)return;
 a.settled=true;
 for(const type of a.stolen)book.record[type].open=true;
 for(const p of a.points){
  const r=book.record[p.type];
  r.you=p.won||p.lost?0:p.you;
  r.them=p.won||p.lost?0:p.them;
  if(p.won)r.wins=count(r.wins+1);
  if(p.lost)r.losses=count(r.losses+1);
  r.open=false;
  if(p.method)r.method=p.method;
 }
 if(s.full&&a.index>=0&&a.index<stations.length){
  if(a.collected)book.found[a.index]=true;
  book.plays[a.index]=count(book.plays[a.index]+1);
 }else if(s.full&&a.index>=0)book.away=count((book.away||0)+1);
 if(s.invited&&book.invite===s.cars[s.invited]?.type)book.invite=null;
 book.last=a.points.some(p=>p.won)?'trophy':valid(eliminator)?eliminator:a.stolen.length?'stolen':won?'win':null;
}
// Reserve a free guest slot for an unfinished series. No driver is added
// twice. Story characters and either kind of personal debt keep their seat.
function guest(book,choice){
 if(valid(book.invite)&&book.invite!==choice)return book.invite;
 const first=predicate=>book.record.findIndex((r,i)=>i!==choice&&predicate(r));
 const open=first(r=>r.open);
 return open>=0?open:first(r=>r.you&&r.them);
}
function paint(c,book){
 if(book?.wrap===11&&total(book)===6){c.wrap=11;c.paint=home[1];}
 else if(valid(book?.wrap)&&book.record[book.wrap].wins){c.wrap=book.wrap;c.paint=wraps[c.wrap][1];}
 else delete c.wrap;
}

// Three marked approaches per arena. Bus stops rotate on a *completed*
// match. A remote switch and broadcast van sit near the current start.
// Each row gives two axes, then coordinates and side of bus, van and gate.
const routes={
 mall:[
  [1,0,-775,667,1,-1315,318,-1,-1075,588,1],
  [-1,0,2385,-1430,1,2985,-1093,-1,2685,-1339,1],
  [0,-1,3212,1980,1,2863,2655,-1,3097,2415,1]],
 fossil:[
  [1,0,-950,667,1,-1490,318,-1,-1250,552,1],
  [-1,0,3295,263,1,3895,612,-1,3655,378,1],
  [0,-1,-1526,1575,1,-1887,2115,-1,-1863,1875,-1]],
 drivein:[
  [1,0,-860,265,-1,-1430,320,-1,-1265,380,-1],
  [-1,0,3505,667,-1,4045,612,-1,3880,378,1],
  [-1,0,515,-1248,-1,1025,-1303,-1,815,-1537,1]],
 ironworks:[
  [1,0,-1355,263,-1,-1580,318,-1,-1595,552,1],
  [-1,0,3215,263,1,3755,600,-1,3515,378,1],
  [0,-1,-1412,1870,1,-1785,2155,-1,-1563,1690,1]],
 suburbs:[
  [1,0,-885,667,1,-1455,318,-1,-1215,378,1],
  [-1,0,2515,263,1,3055,612,-1,2815,342,1],
  [1,0,-965,-698,1,-1505,-1047,-1,-1295,-813,1]],
 pier:[
  [1,0,-950,263,-1,-1490,318,-1,-1250,552,1],
  [-1,0,3035,263,1,3560,612,-1,3335,378,1],
  [0,-1,-1002,1220,1,-1447,1955,-1,-1213,1880,1]],
 airport:[
  [1,0,-1115,98,-1,-1640,447,1,-1415,213,-1],
  [-1,0,2915,98,1,3440,447,-1,3215,213,1],
  [0,-1,-1634,1300,1,-1911,1725,-1,-1720,1560,1]]
};
const hardware=[
 ['arcade','Arcade surge','arc','#6fffee'],
 ['fossil','Pressure vent','steam','#ffb649'],
 ['cinema','Projector flash','arc','#fc80d3'],
 ['magnet','Magnetic pull','magnet','#ff9556'],
 ['hydrant','Water jet','water','#7ce5ff'],
 ['buoy','Tidal surge','water','#4fecff'],
 ['hydrant','Foam cannon','water','#d9f6ff']
];
function install(s,a,book,round){
 const list=routes[s.arena||'mall'],visit=book.plays[a.index]??book.away??round,attempt=round%list.length;
 const [u,v,bx,by,side]=list[visit%list.length];
 const [c,d,,,,vx,vy,vs,gx,gy,gs]=list[attempt];
 const dir=Math.atan2(v,u),heading=Math.atan2(d,c),found=book.found[a.index]??true;
 a.site=visit%list.length;
 a.bus={x:bx+v*side*76,y:by-u*side*76,title:'Bus 13',tip:found?'Drive through the ring for a repair.':'Drive through the ring, then finish the match to keep the tape.'};
 a.repeat=found;a.darkAt=18+(a.index*3+visit)%9;a.active=[];
 const put=(model,x,y,w,h,angle,solid=true,drop)=>{
  const vertical=Math.abs(Math.sin(angle))>.7,b=vertical?h:w,l=vertical?w:h;
  const p={x:x-b/2,y:y-l/2,w:b,h:l,kind:solid?'wall':model==='roadblock'?'gate':'crate',
   model,feature:'signal',a:angle,broken:false,hp:solid?0:model==='roadblock'?21:11,drop};
  a.active.push(s.props.length);s.props.push(p);return p;
 };
 put('bus',bx,by,149,49,dir);
 put('shelter',bx-133*u,by-133*v,84,43,side>0?dir:dir+Math.PI);
 put('van',vx,vy,88,45,heading);
 a.sign={x:vx,y:vy,a:heading,side:vs};
 // The transformer sits just before the van. A hit brings the outage forward.
 const rx=vx-c*74,ry=vy-d*74;
 if(!s.props.some(p=>rx+18>p.x&&ry+18>p.y&&rx-18<p.x+p.w&&ry-18<p.y+p.h)&&
    ![...s.pickups,...s.pads,...s.portals].some(p=>Math.hypot(p.x-rx,p.y-ry)<57)){
  put('relay',rx,ry,28,28,heading-Math.PI/2,false);
 }
 const gates=s.props.map((p,i)=>p.feature==='shutter'?{i,d:Math.hypot(p.x-gx,p.y-gy)}:null).filter(Boolean).sort((l,r)=>l.d-r.d);
 a.shutter=gates[0]?.i;
 a.barrier=s.props.length;
 put('roadblock',gx,gy,87,36,heading-Math.PI/2,false,'overdrive');
 const tx=gx-c*72-d*gs*63,ty=gy-d*72+c*gs*63;
 a.switch=s.props.length;
 put(hardware[a.index][0],tx,ty,32,32,heading-Math.PI/2+gs*.32,false);
 a.trigger={x:tx,y:ty,title:hardware[a.index][1],tip:'Shoot the striped switch to open '+(s.props[a.shutter]?.name||'the gate')+' and trip the trap.'};
 a.calls.push({key:visit%2?'dial7':'dial5',at:13.1,expires:17.3});
}
function elevate(s,floor){
 const a=s.air;if(!a?.bus)return;
 a.bus.z=floor(s,a.bus.x,a.bus.y);a.sign.z=floor(s,a.sign.x,a.sign.y);a.trigger.z=floor(s,a.trigger.x,a.trigger.y);
 for(const i of a.active){
  const p=s.props[i];p.baseZ=floor(s,p.x+p.w/2,p.y+p.h/2);
 }
}
// One short failure in a regular full match. Calm reduces the depth of
// the fade in the renderer. It never changes collision or the lighting rule.
function powerAt(a,time){
 const age=time-a.darkAt;
 return Math.max(0,Math.min(1,age*1.65,(10-age)*.9));
}
function tick(s){
 const a=s.air;
 if(!a?.bus||a.settled||s.matchRules.done)return;
 const t=s.time,c=s.cars[0],b=a.bus;
 if(!a.collected&&c.hp>0&&c.deck<0&&Math.abs((c.z||0)-b.z)<32&&Math.hypot(c.x-b.x,c.y-b.y)<65){
  a.collected=true;a.takenAt=t;
  c.hp=Math.min(c.maxHp,c.hp+18);c.boost=100;
  s.events.push({type:'busTape',x:b.x,y:b.y,z:b.z,car:0});
 }
 if(s.mutators?.blackout)return;
 if(!a.warned&&t>=a.darkAt-3.5){a.warned=true;s.events.push({type:'signalWarn',x:c.x,y:c.y});}
 if(t<a.darkAt)return;
 const age=t-a.darkAt;
 if(!a.cut){a.cut=1;s.events.push({type:'gridDown',x:c.x,y:c.y});}
 a.dim=powerAt(a,t);
 if(a.cut===1&&age>=10){a.cut=2;s.events.push({type:'gridUp',x:c.x,y:c.y});}
}
return {stations,indexOf,tapes,lines,effects,wraps,home,counter,hardware,read,total,begin,focus,finish,wreck,guest,paint,powerAt,tick,elevate};
});
