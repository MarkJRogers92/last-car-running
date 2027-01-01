'use strict';
const TYPE='"Barlow Small","Arial Narrow",Arial,sans-serif';
const $=x=>document.getElementById(x), W=window.Wreck, cv=$('view'), g=cv.getContext('2d'), PI=Math.PI;
let state=W.create(), mode='garage', choice=0, arena=0, cx=770,cy=470,pw=1,ph=1,dash=1,dpr=1,radarInset=0,zoom=1,acc=0,last=0,toastUntil=0,gpLast=[],dirty=true,helpReturn='garage',rivalMatch=false;
const Signal=window.LCRSignal,Night=window.LCRNight;
const Race=window.LCRRace,Traffic=window.LCRTraffic,Panels=window.LCRPanels,Airwaves=window.LCRAirwaves,Routes=window.LCRRoutes;
const routeBook=Routes?.library({getItem:k=>window.localStorage.getItem(k),setItem:(k,v)=>window.localStorage.setItem(k,v)},W.GARAGE.length);
const audio=window.LCRAudio?.create(window.AudioContext||window.webkitAudioContext);
const clips=window.LCRHighlight?.create($,audio);
const keys=new Set(),mouse=new Set(),held=new Map(),touch=$('touch'),garage=$('garage'),desc=document.createElement('p');
desc.id='carDesc';garage.after(desc);
const limit=(x,a,b)=>Math.max(a,Math.min(b,x));
const BUILD_NUM=Number(($('buildLabel')?.textContent||'').match(/\d+/)?.[0]||113);
const MP_NAME_KEY='lcr_mp_name',MP_ROOM_KEY='lcr_mp_room',MP_CODE_RE=/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}$/,MP_BUF_CAP=64;
const mpTokenKey=code=>'lcr_mp_token_'+String(code||'').toUpperCase();
const mp={
 active:false,role:null,localId:0,viewCar:0,roomCode:null,players:[],names:{},
 settings:{arena:'mall',size:'full',grid:6,lives:1,skill:'normal',sky:0,weather:false},
 gridWait:null,loadDeadline:0,goAt:0,confirmStart:false,reconnecting:false,awaitSnap:false,
 session:null,lastSeenEid:0,evBuf:[],impBuf:[],snapAcc:0,tick:0,
 spectating:false,paused:false,wasActiveLocal:false,ended:false,endSent:false,standings:null,
 hostLeft:false,lost:null,quiet:0,waiting:false,mismatch:false,lobbyOpen:false,ready:false,savedArena:null,
 wantWeapon:null,weaponRev:0,lastWeaponRev:{},specPrev:{fire:false,left:false,right:false},roundId:0,rounds:0,hornAt:{},waits:0,lineAt:0
};
const myCarId=()=>mp.active?mp.localId:0;
const viewCarId=()=>mp.active?(state?.cars?.[mp.viewCar]?mp.viewCar:(state?.cars?.[mp.localId]?mp.localId:0)):0;
const myCar=(s=state)=>s?.cars?.[myCarId()]||s?.cars?.[0];
const viewCar=(s=state)=>s?.cars?.[viewCarId()]||s?.cars?.[0];
const isAliveCar=c=>!!c&&c.hp>0;
const isLocalEliminated=c=>!!c&&c.hp<=0&&!c.backAt&&!(c.returns>0);
function mpAliveIds(s,excludeId){
 const out=[];
 if(!s||!Array.isArray(s.cars))return out;
 for(let i=0;i<s.cars.length;i++){
  const c=s.cars[i];
  if(c&&i!==excludeId&&isAliveCar(c))out.push(i);
 }
 return out;
}
function pickSpectateTarget(s,current,humans,excludeId){
 if(!s||!Array.isArray(s.cars))return Number.isInteger(excludeId)?excludeId:0;
 const humanSet=Array.isArray(humans)?humans:[];
 const alive=mpAliveIds(s,excludeId);
 if(!alive.length)return Number.isInteger(current)&&s.cars[current]?current:(Number.isInteger(excludeId)&&s.cars[excludeId]?excludeId:0);
 if(Number.isInteger(current)&&current!==excludeId&&isAliveCar(s.cars[current])&&(humanSet.includes(current)||!alive.some(id=>humanSet.includes(id))))return current;
 const humanAlive=alive.filter(id=>humanSet.includes(id));
 return humanAlive.length?humanAlive[0]:alive[0];
}
// The Circuit draws four different arenas each time. These are the story
// drivers who wait at each one, in the order of W.ARENAS.
const arenaChapters=['lost-property','last-admission','dead-air','meltdown','hillcrest','three-knocks','last-fare'];
function drawCircuit(){
 const pool=W.ARENAS.map((_,i)=>i),draw=[];
 while(draw.length<4)draw.push(pool.splice(Math.floor(Math.random()*pool.length),1)[0]);
 return draw.map((arena,i)=>({arena,chapter:arenaChapters[arena],next:W.ARENAS[draw[i+1]]?.name}));
}
// The story in order. `clue` is what a win turns up, and it names the next
// stop. A chapter with an `event` is a race or a convoy in place of a fight.
const campaign=[
 {arena:1,sky:3,time:'7:40 PM',chapter:'last-admission',next:'Dead Air Drive-In',
  clue:'Under the Surveyor’s last mark, a strip of film. A boy holds up a sign. TUNE TO 87.3.'},
 {arena:2,sky:0,time:'8:30 PM',chapter:'dead-air',next:'Mall After Midnight',
  clue:'June freezes the film. Her son is knocking on a bus window. In the glass you see the mall clock.'},
 {arena:0,sky:0,time:'11:45 PM',chapter:'lost-property',event:'combatRace',next:'Ironworks Scrapyard',
  line:'“The cage locks when the mall clock strikes. Beat me through six gates and you can look inside.”',
  loss:'The clock strikes. Calder turns the key and tags your name under the boy’s.',
  clue:'Behind Calder’s tow log is a smelter receipt. Every missing car was hauled to the Ironworks.'},
 {arena:3,sky:1,time:'1:50 AM',chapter:'meltdown',next:'Blackwater Pier',
  clue:'The foundry cools. Beneath the blast core sits a brass manifest with every missing driver’s name. The last stop reads BLACKWATER PIER.'},
 {arena:5,sky:0,time:'3:30 AM',chapter:'three-knocks',next:'Redeye Airport',
  clue:'Rosie surfaces with a driver’s logbook, bone dry. The last page is stamped REDEYE AIRPORT. HOLD FOR PICKUP.'},
 {arena:6,sky:0,time:'5:10 AM',chapter:'last-fare',event:'convoy',next:'Hillcrest Showdown',
  line:'“That logbook has my old dispatch code on every page. My drivers can’t let your truck leave the field.”',
  loss:'Mona tears the page with her code on it out of the logbook. The meter keeps running.',
  clue:'The truck clears the field with the logbook aboard. Every page is signed by the Warden. His address is in Hillcrest.'},
 {arena:4,sky:3,time:'6:20 AM',chapter:'boss'}
];
// Each car keeps its own place in the story, because each has its own ending.
// The place is saved by name, so adding a chapter later moves nobody.
const storyMarks=data=>W.GARAGE.map((_,i)=>campaign.some((q,n)=>n&&q.chapter===data?.[i])?data[i]:null);
const storyAt=(car=choice)=>Math.max(0,campaign.findIndex(q=>q.chapter===career.story[car]));
let bout=-1,runList=null,won=false,round=0;
const CAREER_KEY='lcr-career-v29',Sprint=window.LCRSprint;
// One unfinished score per arena. Store the vehicle, never its rotating grid slot.
const taunts=[
 "Rewind that wreck. You’re next.",
 "I kept your bumper. Now I want the rest.",
 "Special delivery. It’s payback time.",
 "Same corner. Different ending.",
 "I saved you a seat in the back.",
 "You dented my rig. I’m crushing yours.",
 "High tide’s in. Let’s see if you float.",
 "Stole my line. Now I’m burning yours.",
 "You ran up a debt. Meter’s still running.",
 "You got lucky. I get another ball.",
 "I remember you. Straight to detention."
];
function loadGrudges(saved){
 const out={};
 for(const {id} of W.ARENAS){
  const type=saved?.[id];
  if(Number.isInteger(type)&&W.GARAGE[type])out[id]=type;
 }
 return out;
}
// Car IDs remain stable across builds. Only completed matches advance mastery.
const MASTERY=[
 {name:'Laser Rose',color:'#fb397f',goal:6,task:'Land hits within 2s of Sidecut',hit:(q,c)=>c.alt>=5&&q.kind!=='ram'},
 {name:'Brass Knuckles',color:'#d88732',goal:4,task:'Hook rivals with Tow Line',hit:q=>q.kind==='special'},
 {name:'Sugar Rush',color:'#a792ff',goal:3,task:'Catch rivals with Confetti',hit:q=>q.kind==='decoy'},
 {name:'Rally Ice',color:'#70dbff',goal:5,task:'Land shots within 3s of Hairpin',hit:(q,c)=>c.alt>=4&&['shot','weapon','breaker'].includes(q.kind)},
 {name:'Plasma',color:'#bd4bff',goal:5,task:'Stall rivals with EMP Pulse',hit:q=>q.kind==='special'},
 {name:'Blast Furnace',color:'#ff571a',goal:3,task:'Ram during Afterburner',hit:(q,c)=>q.kind==='ram'&&c.ramBoost>0},
 {name:'Sea Glass',color:'#64ffe4',goal:5,task:'Push rivals with Riptide',hit:q=>q.kind==='riptide'},
 {name:'Ember',color:'#ff851c',goal:4,task:'Hit rivals with Crossfire',hit:q=>q.kind==='crossfire'},
 {name:'Midnight Cab',color:'#262b53',goal:4,task:'Charge and use Rush Hour',event:'fareRush'},
 {name:'High Score',color:'#c2fff5',goal:4,task:'Rebound off walls with Kickback',event:'tiltRebound'},
 {name:'Permanent Record',color:'#a31330',goal:4,task:'Brake rivals with Crossing Guard',event:'crossingBrake'}
];
const carCounts=data=>W.GARAGE.map((_,i)=>Number.isSafeInteger(data?.[i])&&data[i]>0?data[i]:0);
// Wrecks are a player record against each driver, even after changing cars.
function recordBook(data){
 const count=n=>Number.isSafeInteger(n)&&n>0?Math.min(n,999999):0;
 return W.GARAGE.map((_,i)=>{
  const q=data?.[i];
  return {you:count(q?.you),them:count(q?.them),settled:count(q?.settled)};
 });
}
function loadRivals(data){
 const valid=type=>Number.isInteger(type)&&type>=0&&type<W.GARAGE.length;
 const order=[],feuds={};
 if(Array.isArray(data?.order))for(const type of data.order){
  if(valid(type)&&!order.includes(type))order.push(type);
 }
 for(const type of W.GARAGE.keys()){
  const foe=data?.feuds?.[type];
  if(valid(foe)&&foe!==type)feuds[type]=foe;
 }
 return {order,feuds};
}
const eventNames={combatRace:'Combat race',rivalRace:'Rival duel',convoy:'Escort convoy',raid:'Raid convoy'};
function meetRecord(raw){
 const count=n=>Number.isSafeInteger(n)&&n>0&&n<1e7?n:0;
 const wins={},times={};
 for(const name of Object.keys(eventNames))wins[name]=count(raw?.wins?.[name]);
 for(const {id} of W.ARENAS)for(const race of ['combatRace','rivalRace'])for(const dir of ['forward','reverse']){
  const key=[id,race,dir].join('-'),t=count(raw?.times?.[key]);if(t)times[key]=t;
 }
 return {wins,times,radio:count(raw?.radio)};
}
const GROUND=97,goldRun=(id,r)=>!!Sprint&&[r,r?.rev].some(q=>q?.splits&&Sprint.medal(id,q.splits.at(-1))==='Gold');
function pastRuns(raw){
 const list=a=>Array.isArray(a)?[...new Set(a.filter(id=>W.ARENAS.some(q=>q.id===id)))]:[];
 return {sprint:list(raw?.sprint),gold:list(raw?.gold)};
}
function loadCareer(){
 try{const raw=window.localStorage?.getItem(CAREER_KEY);if(raw){const d=JSON.parse(raw);if(d&&typeof d==='object')return {signal:Signal?Signal.read(d.signal):d.signal,crowns:Number.isSafeInteger(d.crowns)&&d.crowns>0?d.crowns:0,fuseWins:Number.isSafeInteger(d.fuseWins)&&d.fuseWins>0?d.fuseWins:0,sprints:Sprint?Sprint.records(d.sprints,W.GARAGE.length):(d.sprints&&typeof d.sprints==='object'&&!Array.isArray(d.sprints)?d.sprints:{}),driverWins:carCounts(d.driverWins),driverOutfits:carCounts(d.driverOutfits),mastery:carCounts(d.mastery),signatures:carCounts(d.signatures),meets:meetRecord(d.meets),defeats:carCounts(d.defeats),rushBest:Number.isSafeInteger(d.rushBest)?limit(d.rushBest,0,3):0,mutWins:Number.isSafeInteger(d.mutWins)&&d.mutWins>0?d.mutWins:0,bestScore:d.bestScore||0,totalWrecks:d.totalWrecks||0,bestWave:d.bestWave||0,clearedCars:Array.isArray(d.clearedCars)?d.clearedCars:[],story:storyMarks(d.story),arenaRanks:d.arenaRanks||{},lesson:d.lesson===true,grudges:loadGrudges(d.grudges),rematches:loadGrudges(d.rematches),records:recordBook(d.records),rivals:loadRivals(d.rivals),daily:d.daily&&typeof d.daily==='object'?d.daily:null,ground:d.ground===GROUND?GROUND:0,past:pastRuns(d.past)};}}catch(_){}
 return {signal:Signal?.read(),crowns:0,fuseWins:0,sprints:{},driverWins:carCounts(),driverOutfits:carCounts(),mastery:carCounts(),signatures:carCounts(),meets:meetRecord(),defeats:carCounts(),rushBest:0,mutWins:0,bestScore:0,totalWrecks:0,bestWave:0,clearedCars:[],story:storyMarks(),arenaRanks:{},lesson:false,grudges:{},rematches:{},records:recordBook(),rivals:loadRivals(),daily:null,ground:GROUND,past:pastRuns()};
}
// The hills changed in Builds 95 and 97. Keep the unlocks from earlier
// courses in `past` when starting a fresh set of times.
function resetGround(c){
 if(c.ground===GROUND)return c;
 for(const id of ['fossil','drivein','suburbs','ironworks']){
  const old=c.sprints[id];
  if(old){
   if(!c.past.sprint.includes(id))c.past.sprint.push(id);
   if(goldRun(id,old)&&!c.past.gold.includes(id))c.past.gold.push(id);
   delete c.sprints[id];
  }
  for(const key of Object.keys(c.meets.times))if(key.startsWith(id+'-'))delete c.meets.times[key];
 }
 c.ground=GROUND;return c;
}
let career=resetGround(loadCareer());
const drivers=window.LCRDrivers?.create($,W.GARAGE,career,pick,saveCareer);
const archive=window.LCRTapes?.create($,window.LCRDrivers?.cast,drivers,career.signal,audio,saveCareer,
 ()=>({arena,choice,state,mode,full:full&&!rivalMatch}),
 ()=>{if(mode==='garage'){applyLook(state);dirty=true;}},
 index=>{
  if(mode==='garage'&&Number.isInteger(index)){
   if(!full)toggleSize();
   rivalMatch=false;setArena(index);
  }else if(mode==='paused'&&state.air?.bus){pause();toggleBus();}
 });
function dailyKey(date=new Date()){
 return date.getUTCFullYear()+'-'+String(date.getUTCMonth()+1).padStart(2,'0')+'-'+String(date.getUTCDate()).padStart(2,'0');
}
function hashStr(str){
 let h=2166136261>>>0;
 for(let i=0;i<str.length;i++){h^=str.charCodeAt(i);h=Math.imul(h,16777619)>>>0;}
 return h>>>0;
}
// The airport joins the Daily on a fixed date, so no earlier day ever changes
// its arena under somebody's saved result.
const AIRPORT_DAILY='2027-01-11';
function dailyPlan(key=dailyKey()){
 const h=hashStr('lcr-daily:'+key),step=x=>((Math.imul(x,1664525)+1013904223)>>>0);
 const s1=step(h),s2=step(s1),s3=step(s2),s4=step(s3);
 const line=Object.keys(W.BOSSES),first=s4%line.length;
 return {date:key,seed:s1,skill:'normal',arena:h%(key<AIRPORT_DAILY?6:W.ARENAS.length),perkSeed:s2,showSeed:s3,bossLine:line.map((_,i)=>line[(first+i)%line.length])};
}
// Older daily scores may come from any difficulty or map size.
const dailyRules='normal-full';
const dailyBest=date=>career.daily?.date===date&&career.daily.rules===dailyRules?career.daily:null;
function saveCareer(){try{window.localStorage.setItem(CAREER_KEY,JSON.stringify(career));return true;}catch(_){return false;}}
function showMastery(){
 const m=MASTERY[choice],row=$('mastery');
 if(!m||!row)return;
 const n=Math.min(m.goal,career.mastery[choice]),done=n===m.goal;
 row.style.setProperty('--earned',100*n/m.goal+'%');
 row.style.setProperty('--prize',m.color);
 hudText('masteryTask',done?m.name+' paint unlocked':m.task);
 hudText('masteryCount',done?'★':n+'/'+m.goal);
 row.setAttribute('title',m.task+' to unlock '+m.name+' paint');
 const trick=Airwaves?.tricks[choice],line=$('signatureTask');
 if(line&&trick){
  const count=career.signatures[choice];line.hidden=false;
  hudText('signatureTask',(count?'★ '+count+'  ':'')+trick.name+' — '+trick.task);
 }
}
// The campaign's line on the sign says where this car left off.
function refreshStory(){
 const at=storyAt(),stop=campaign[at];
 hudText('campaignName',at?'Continue campaign':'Night Shift Campaign');
 hudText('campaignTag',at?(at+1)+' of '+campaign.length:'Story');
 hudText('campaignBrief',at?'Chapter '+(at+1)+', '+W.ARENAS[stop.arena].name+'. Each car keeps its own place.':'Seven chapters from sundown to sunrise: fights, a race, a convoy and a boss.');
 if($('campaignOver'))$('campaignOver').hidden=!at;
}
function refreshCareer(){
 showMastery();refreshSprint();refreshStory();
 hudText('fuseBest',career.fuseWins?career.fuseWins+(career.fuseWins===1?' win':' wins'):'Tag');
 hudText('rushBest',career.rushBest===3?'Cleared':career.rushBest?career.rushBest+' of 3':'3 duels');
 const strip=$('careerStrip');
 if(strip)strip.textContent='Trophies '+career.clearedCars.length+' of '+W.GARAGE.length+'. Best wave '+career.bestWave+'. Best score '+career.bestScore+'.';
 hudText('waveBest',career.bestWave?'Best wave '+career.bestWave:'Endless');
 const dStrip=$('dailyStrip'),dTag=$('dailyTag');
 if(dStrip){
  const plan=dailyPlan(),aName=W.ARENAS[plan.arena].name,rec=dailyBest(plan.date);
  dStrip.textContent='Today’s Onslaught: '+aName+(rec?'. Best: wave '+rec.wave+', '+rec.score+' points':'');
  if(dTag)dTag.textContent=plan.date.slice(5);
 }
 for(const [i,id] of ['mallArena','fossilArena','driveArena','ironArena','suburbsArena','pierArena','airportArena'].entries()){
  const b=$(id),rank=career.arenaRanks[W.ARENAS[i].id];
  if(b)hudAttr(b,'data-rank',['S','A','B','C'].includes(rank)?rank:'');
 }
 for(const b of garage.children)hudAttr(b,'data-trophy',String(career.clearedCars.includes(+b.dataset.car)));
 refreshLooks();
 const fresh=!career.lesson&&!career.totalWrecks&&!career.bestScore,b=$('lesson');
 if(b){hudText('lesson',fresh?'New? 60-second lesson':'Driving lesson');hudAttr(b,'data-new',String(fresh));}
}
// Looks are earned, never bought, and change nothing about how a car drives.
// Each unlock is worked out from the career record, so old progress counts.
const ranked=(c,set)=>Object.values(c.arenaRanks).filter(r=>set.includes(r)).length;
const feats={
 even:{have:c=>c.records?.filter(q=>q.settled>0).length||0,text:n=>n===1?'Get even in a rematch':'Get even with '+n+' different rematch rivals'},
 crown:{have:c=>c.crowns,text:n=>n===1?'Win a crown bounty':'Win '+n+' crown bounties'},
 sprint:{have:c=>new Set([...Object.keys(c.sprints||{}),...c.past?.sprint||[]]).size,text:n=>n===1?'Finish a Night Sprint':'Finish Night Sprint in '+(n===6?'six':n)+' arenas'},
 sprintGold:{have:c=>!Sprint?0:new Set([...Object.keys(c.sprints||{}).filter(id=>goldRun(id,c.sprints[id])),...c.past?.gold||[]]).size,text:n=>n>1?'Earn Sprint Gold in '+n+' arenas':'Earn Gold in a Night Sprint'},
 rush:{have:c=>c.rushBest||0,text:()=>'Clear Boss Rush'},
 mutWin:{have:c=>c.mutWins||0,text:()=>'Win a match with any mutator'},
 lesson:{have:c=>Number(c.lesson),text:()=>'Finish the driving lesson'},
 wrecks:{have:c=>c.totalWrecks,text:n=>'Wreck '+n+' rivals'},
 wave:{have:c=>c.bestWave,text:n=>'Reach Onslaught wave '+n},
 score:{have:c=>c.bestScore,text:n=>'Score '+n+' in one match'},
 aRank:{have:c=>ranked(c,'SA'),text:()=>'Earn an A or S rank'},
 sRank:{have:c=>ranked(c,'S'),text:n=>n>1?'S rank in '+n+' arenas':'Earn an S rank'},
 campaign:{have:c=>c.clearedCars.length,text:n=>n>1?'Clear the campaign with '+n+' cars':'Clear the campaign'}
};
feats.redeye={have:c=>Number(!!c.arenaRanks.airport),text:()=>'Earn a rank at Redeye Airport'};
feats.signature={have:c=>c.signatures?.filter(n=>n>0).length||0,text:()=> 'Land signature moves with 3 different cars'};
const LOOKS={
 paint:[
  {id:'factory',name:'Factory'},
  {id:'bone',name:'Bone',color:'#d8cfb8',feat:'wrecks',goal:5},
  {id:'teal',name:'Arcade Teal',color:'#1fa394',feat:'aRank',goal:1},
  {id:'lime',name:'Toxic Lime',color:'#93c02c',feat:'wave',goal:5},
  {id:'midnight',name:'Midnight',color:'#2c3b78',feat:'wrecks',goal:50},
  {id:'steel',name:'Gunmetal',color:'#66717f',feat:'score',goal:4000},
  {id:'pink',name:'Hot Pink',color:'#e0479f',feat:'campaign',goal:1},
  {id:'gold',name:'Last Car Gold',color:'#dca32a',feat:'sRank',goal:5},
  {id:'chrome',name:'Chrome Finish',color:'#dde8f2',feat:'sprintGold',goal:6}
 ],
 glow:[
  {id:'none',name:'No glow'},
  {id:'aqua',name:'Aqua',color:'#2ee6ff',feat:'wave',goal:3},
  {id:'ember',name:'Ember',color:'#ff6a2a',feat:'wrecks',goal:25},
  {id:'mint',name:'Mint',color:'#4dffa6',feat:'sRank',goal:1},
  {id:'violet',name:'Violet',color:'#a64dff',feat:'wave',goal:7},
  {id:'sun',name:'Sunset',color:'#ffcf3a',feat:'wave',goal:10},
  {id:'tide',name:'High Tide',color:'#25d5de',feat:'campaign',goal:8},
  {id:'echo',name:'Afterimage',color:'#ff4baf',feat:'sprint',goal:6}
 ],
 plate:[
  {id:'factory',name:'Factory'},
  {id:'ROOKIE',name:'ROOKIE',feat:'lesson',goal:1},
  {id:'HUNTER',name:'HUNTER',feat:'wrecks',goal:100},
  {id:'S-RANK',name:'S-RANK',feat:'sRank',goal:1},
  {id:'NIGHT',name:'NIGHT',feat:'campaign',goal:1},
  {id:'ENDLESS',name:'ENDLESS',feat:'wave',goal:8},
  {id:'LEGEND',name:'LEGEND',feat:'campaign',goal:6},
  {id:'APEX-1',name:'APEX-1',feat:'sprintGold',goal:1},
  {id:'GOLD-6',name:'GOLD-6',feat:'sprintGold',goal:6},
  {id:'CHAMP',name:'CHAMP',feat:'rush',goal:3},
  {id:'MAYHEM',name:'MAYHEM',feat:'mutWin',goal:1},
  {id:'CROWN',name:'CROWN',feat:'crown',goal:3},
  {id:'EVEN',name:'EVEN',feat:'even',goal:3},
  {id:'STUNT',name:'STUNT',feat:'signature',goal:3}
 ],
 flame:[
  {id:'factory',name:'Factory'},
  {id:'cyan',name:'Neon Cyan',color:'#2ee6ff',feat:'wrecks',goal:10},
  {id:'solar',name:'Solar Gold',color:'#ffd447',feat:'aRank',goal:1},
  {id:'magenta',name:'Hot Magenta',color:'#ff42a8',feat:'wave',goal:4},
  {id:'toxic',name:'Toxic Green',color:'#5bff4a',feat:'sprint',goal:3},
  {id:'violet',name:'Plasma Violet',color:'#b55cff',feat:'rush',goal:3},
  {id:'crimson',name:'Afterburn Red',color:'#ff3b28',feat:'mutWin',goal:1}
 ],
 horn:[
  {id:'factory',name:'Standard'},
  {id:'air',name:'Air Horn',cue:'hornAir',feat:'wrecks',goal:5},
  {id:'klaxon',name:'Klaxon',cue:'hornKlaxon',feat:'lesson',goal:1},
  {id:'muscle',name:'Dual Tone',cue:'hornMuscle',feat:'aRank',goal:1},
  {id:'organ',name:'Hearse Chord',cue:'hornOrgan',feat:'wave',goal:5},
  {id:'surf',name:'Surf Chime',cue:'hornSurf',feat:'sprint',goal:1}
 ],
 // Bolt-on parts. fittings.js holds the shapes, and a hard crash takes them off.
 ram:[
  {id:'none',name:'No ram bar'},
  {id:'bull',name:'Bull Bar',feat:'wrecks',goal:15},
  {id:'spikes',name:'Spike Rail',feat:'wave',goal:6},
  {id:'plow',name:'Street Plow',feat:'wrecks',goal:75}
 ],
 wing:[
  {id:'none',name:'No spoiler'},
  {id:'duck',name:'Ducktail',feat:'aRank',goal:1},
  {id:'gt',name:'Big Wing',feat:'sprint',goal:2},
  {id:'twin',name:'Biplane',feat:'score',goal:5000}
 ],
 wheels:[
  {id:'none',name:'Factory wheels'},
  {id:'steel',name:'Whitewalls',feat:'wrecks',goal:20},
  {id:'dish',name:'Deep Dish',feat:'crown',goal:1},
  {id:'mesh',name:'Gold Mesh',feat:'sprintGold',goal:2},
  {id:'blade',name:'Turbines',feat:'wave',goal:8}
 ],
 lamps:[
  {id:'none',name:'No roof lights'},
  {id:'pods',name:'Rally Pods',feat:'sprint',goal:1},
  {id:'bar',name:'Light Bar',feat:'wave',goal:4},
  {id:'beacon',name:'Ramp Beacons',feat:'redeye',goal:1}
 ],
 pipes:[
  {id:'none',name:'Factory exhaust'},
  {id:'side',name:'Side Pipes',feat:'wrecks',goal:30},
  {id:'quad',name:'Quad Tips',feat:'even',goal:1},
  {id:'stacks',name:'Twin Stacks',feat:'mutWin',goal:1}
 ]
};
const partKinds=['ram','wing','wheels','lamps','pipes'];
for(const [i,m] of MASTERY.entries()){
 const id='master'+i;
 feats[id]={have:c=>c.mastery[i],text:()=>W.GARAGE[i].name+' · '+m.task};
 LOOKS.paint.push({id,name:m.name,color:m.color,goal:m.goal,feat:id});
}
const kindNames={paint:'paint',glow:'underglow',plate:'plate',flame:'boost flame',horn:'horn',ram:'ram bar',wing:'spoiler',wheels:'wheels',lamps:'roof lights',pipes:'exhaust'};
const earned=(q,c=career)=>!q.feat||feats[q.feat].have(c)>=q.goal;
// A part's own name already says what it is.
const lookName=(q,kind)=>q.name+(partKinds.includes(kind)||kind==='horn'&&q.name.endsWith('Horn')?'':' '+kindNames[kind]);
const earnedList=()=>Object.keys(LOOKS).flatMap(kind=>LOOKS[kind].filter(q=>q.feat&&earned(q)).map(q=>lookName(q,kind)));
function nextUnlock(record){
 let best=null;
 for(const [kind,items] of Object.entries(LOOKS))for(const q of items){
  if(!q.feat)continue;
  const feat=feats[q.feat],have=feat.have(record),ratio=have/q.goal;
  // A score starts from nothing every match, so a low best is no progress.
  // On a tie the first look in the list wins, and that is the easiest one.
  const near=q.feat==='score'&&ratio<.5?0:ratio;
  if(!(ratio<1)||best&&near<=best.near)continue;
  const left=q.goal-have;
  const task=q.feat==='wrecks'?'Wreck '+left+' more '+(left===1?'rival':'rivals'):
   q.feat==='crown'?'Win '+left+' more crown '+(left===1?'bounty':'bounties'):feat.text(q.goal).replace(' · ',' — ');
  best={name:lookName(q,kind),have,goal:q.goal,ratio,near,task};
 }
 return best;
}
function showNextUnlock(){
 const strip=$('nextUnlock');if(!strip)return;
 const goal=mode==='ended'&&!state.sprint&&!state.explore&&!lesson&&nextUnlock(career);
 strip.hidden=!goal;if(!goal)return;
 hudText('unlockName',goal.name);hudText('unlockTask',goal.task);
 hudText('unlockCount',goal.have+' of '+goal.goal);
 $('unlockFill').style.setProperty('--level',goal.ratio*100+'%');
}
const LOOK_KEY='lcr-look-v32';
let look={paint:'factory',glow:'none',plate:'factory',flame:'factory',horn:'factory',ram:'none',wing:'none',wheels:'none',lamps:'none',pipes:'none'};
try{const d=JSON.parse(window.localStorage?.getItem(LOOK_KEY)||'null');if(d&&typeof d==='object')for(const k of Object.keys(LOOKS))if(LOOKS[k].some(q=>q.id===d[k]&&earned(q)))look[k]=d[k];}catch(_){}
// In Customize the car wears whatever is pointed at, earned or not. It is only
// for looking at: nothing is saved, and closing the panel takes it off again.
let trying=null;
function applyLook(s){
 const worn=trying?{...look,[trying.kind]:trying.q.id}:look,get=k=>LOOKS[k].find(q=>q.id===worn[k]),c=s.cars[0];
 for(const [k,v] of [['paint',get('paint')?.color],['glow',get('glow')?.color],['plate',worn.plate==='factory'?undefined:worn.plate],['flame',get('flame')?.color],['horn',worn.horn==='factory'?undefined:worn.horn]])if(v)c[k]=v;else delete c[k];
 const fit={};let some=false;
 for(const kind of partKinds)if(worn[kind]!=='none'){fit[kind]=worn[kind];some=true;}
 if(some)c.fit=fit;else delete c.fit;
 if(trying?.kind==='paint')delete c.wrap;else Signal?.paint(c,career.signal);
}
function honkHorn(previewCue){
 const [cue,level]=previewCue?[previewCue,1]:hornSound(trying?.kind==='horn'?trying.q.id:look.horn);
 audio?.effect?.(cue,0,level);
 if(previewCue||!mp.active||mp.ended||mp.paused||mode!=='playing')return;
 if(mp.role==='host')hornFrom(mp.localId);else mp.session?.sendHorn?.();
}
function hornSound(id){
 const cue=LOOKS.horn.find(h=>h.id===id)?.cue;
 return [cue||'hornAir',cue?1:.55];
}
// The host puts each horn in the match, where everybody hears it from the car.
function hornFrom(id){
 const c=state.cars[id];
 if(!mp.active||mp.ended||mp.gridWait||!isAliveCar(c)||last<(mp.hornAt[id]||0))return;
 mp.hornAt[id]=last+900;
 state.events.push({type:'horn',x:c.x,y:c.y,car:id});
}
function hearHorn(e){
 if(!audio?.enabled||e.car===myCarId())return;
 const p=ear(),dx=e.x-p.x,dy=e.y-p.y,d=Math.max(1,Math.hypot(dx,dy)),far=d/1500;
 const [cue,level]=hornSound(state.cars[e.car]?.horn),volume=level*Math.max(0,1-far);
 if(volume>.035)audio.effect(cue,(dy*Math.cos(p.a)-dx*Math.sin(p.a))/d*.83,volume,Math.min(1,far));
}
const lookHint='Preview any finish, flame or bolt-on part. Pick a horn to hear it with sound on.';
const partHint=' Looks only. A hard crash tears it off until the next match.';
const isMany=q=>/s$/.test(q.name)&&partKinds.some(kind=>LOOKS[kind].includes(q));
function tryLook(item){
 if(!looksOpen&&item||trying===item)return;
 trying=item;applyLook(state);dirty=true;
 const q=item?.q;
 hudText('lookNote',!q?lookHint:!q.feat&&partKinds.includes(item.kind)?q.name+'.':earned(q)?lookName(q,item.kind)+(isMany(q)?look[item.kind]===q.id?' are fitted.':' are yours. Pick them to fit them.':look[item.kind]===q.id?' is fitted.':' is yours. Pick it to fit it.')+(q.id==='bull'||q.id==='gt'?partHint:''):'Trying on '+lookName(q,item.kind)+'. To earn '+(isMany(q)?'them: ':'it: ')+feats[q.feat].text(q.goal)+'.');
}
const lookButtons=[];
function chooseLook(kind,q){
 if(kind==='horn')honkHorn(q.cue||'hornAir');
 if(!earned(q)){hudText('lookNote','Not yours yet. To earn '+q.name+': '+feats[q.feat].text(q.goal)+'.');return;}
 if(kind==='paint'&&career.signal?.wrap!=null){career.signal.wrap=null;saveCareer();}
 look[kind]=q.id;try{window.localStorage?.setItem(LOOK_KEY,JSON.stringify(look));}catch(_){}
 if(mp.session&&!mp.active)mp.session.sendProfile({looks:{...look}});
 hudText('lookNote',lookName(q,kind)+(q.id==='none'?'.':' fitted.')+(partKinds.includes(kind)&&q.id!=='none'?partHint.replace('it off',isMany(q)?'them off':'it off'):''));
 applyLook(state);dirty=true;refreshLooks();
}
function buildLooks(){
 for(const kind of Object.keys(LOOKS)){
  const box=$('look-'+kind);if(!box)continue;
  for(const q of LOOKS[kind]){
   const b=document.createElement('button'),n=document.createElement('strong'),p=document.createElement('small');
   b.type='button';b.className='look';n.textContent=q.name;b.append(n,p);
   b.style.setProperty('--swatch',q.color||'#4a4654');
   if(partKinds.includes(kind)){const icon=document.createElement('canvas');icon.width=132;icon.height=72;icon.className='partIcon';b.append(icon);window.LCRFittings?.icon(icon,kind,q.id);}b.onclick=()=>chooseLook(kind,q);
   const item={b,p,q,kind};
   b.onfocus=()=>{lookAt=lookButtons.indexOf(item);tryLook(item);};
   b.onpointerenter=()=>tryLook(item);
   // Moving the mouse away goes back to the look the keyboard or controller is on.
   b.onpointerleave=()=>tryLook(lookButtons.find(o=>o.b===document.activeElement)||null);
   b.onblur=()=>tryLook(null);
   box.append(b);lookButtons.push(item);
  }
 }
}
function refreshLooks(){
 let open=0,total=0;
 for(const {b,p,q,kind} of lookButtons){
  const ok=earned(q),on=look[kind]===q.id;
  if(q.feat){total++;open+=Number(ok);}
  b.setAttribute('aria-pressed',String(on));b.setAttribute('data-locked',String(!ok));
  p.textContent=on?'Fitted':ok?'Unlocked':feats[q.feat].text(q.goal)+(q.goal>1?' ('+Math.min(q.goal,feats[q.feat].have(career))+'/'+q.goal+')':'');
 }
 if($('looksOpen'))hudText('looksOpen','Customize '+open+'/'+total);
}
// Highlight one of a list of buttons for keyboards and controllers.
let looksOpen=false,lookAt=0,lookKind='paint',orbitAim=null;
// Turn the car so the part you are choosing faces you.
const lookViews={ram:3.25,wing:.8,wheels:2.1,lamps:3.05,pipes:1.15};
const lookKinds=Object.keys(LOOKS);
function showLooks(kind){
 tryLook(null);lookKind=kind;orbitAim=looksOpen?lookViews[kind]??null:null;
 for(const k of lookKinds){
  const box=$('look-'+k),btn=$('tab-'+k);
  if(box){box.hidden=k!==kind;box.scrollTop=0;}
  if(btn)hudAttr(btn,'aria-pressed',String(k===kind));
 }
 lookAt=lookButtons.findIndex(o=>o.kind===kind);
}
for(const kind of lookKinds)if($('tab-'+kind))$('tab-'+kind).onclick=()=>showLooks(kind);
function aimLook(i){
 const index=(i+lookButtons.length)%lookButtons.length,item=lookButtons[index];
 if(item.kind!==lookKind)showLooks(item.kind);
 lookAt=index;item.b.focus();item.b.scrollIntoView?.({block:'nearest'});
}
function changeCategory(step){
 showLooks(lookKinds[(lookKinds.indexOf(lookKind)+step+lookKinds.length)%lookKinds.length]);
 aimLook(lookAt);
}
let looksReturn;
function toggleLooks(open=!looksOpen,trigger=$('looksOpen')){
 if(!$('looks')||open&&mode!=='garage')return;
 if(!open)tryLook(null);
 looksOpen=open;hudAttr($('menu'),'data-view',open?'looks':'');
 $('looks').hidden=!open;
 if(open){looksReturn=trigger;hudText('lookNote',lookHint);refreshLooks();showLooks('paint');$('looksClose').focus({preventScroll:true});$('menu').scrollTop=0;}
 else if(mode==='garage')(looksReturn?.offsetWidth?looksReturn:$('looksOpen'))?.focus();
 dirty=true;
}
if($('looksOpen'))$('looksOpen').onclick=()=>toggleLooks(true);
if($('looksClose'))$('looksClose').onclick=()=>toggleLooks(false);
// The sign lists every way to play. Sticks and arrow keys move one highlight.
const extraIds=['bossRush','sprint','explore','circuit',...Object.keys(eventNames)];
const modeIds=['start','onslaught','dailyRun','shortFuse','campaign','campaignOver','friends','moreModes',...extraIds];
const modeButtons=()=>modeIds.filter(id=>!$('extraModes')?.hidden||!extraIds.includes(id)).map($).filter(q=>q&&!q.hidden);
const litMode=()=>modeButtons().indexOf(document.activeElement);
function expandModes(open){
 const extra=$('extraModes'),more=$('moreModes');
 if(!extra||!more)return;
 extra.hidden=!open;
 hudAttr(more,'aria-expanded',String(open));
}
if($('moreModes')){
 expandModes(false);
 $('moreModes').onclick=()=>{
  expandModes($('extraModes').hidden);
  $('moreModes').focus({preventScroll:true});
 };
}
function aimMode(step){const list=modeButtons(),at=litMode();list[at<0?(step>0?0:list.length-1):(at+step+list.length)%list.length].focus();audio?.effect('signLine');}
for(const q of modeIds.map($))if(q)q.onpointerenter=e=>{if(e.pointerType==='mouse')audio?.effect('signLine');};
buildLooks();
// Choices worth keeping between visits. Sound still waits for a match to start,
// so nothing plays and no audio is created until the player acts.
const PREFS_KEY='lcr-prefs-v31',skillNames=['easy','normal','hard'];
const mutKeys=['mayhem','glass','heavy','blackout','bumper','lowgrav','vampire','hardcore'];
const mutButtons=[['mutMayhem','mayhem','Mayhem'],['mutGlass','glass','Glass'],['mutHeavy','heavy','Heavy'],['mutBlackout','blackout','Blackout'],['mutBumper','bumper','Bumper'],['mutLowgrav','lowgrav','Gravity'],['mutVampire','vampire','Vampire'],['mutHardcore','hardcore','Hardcore']];
const gridSizes=[4,6,8,10,12];
let prefs={volume:{music:100,effects:100,voices:100},look:{on:false,speed:50},highBeam:false,grid:6,returns:null,bounties:true,elements:false,skill:'normal',sound:null,music:null,energyHud:'essential',camera:'chase',mirror:false,shake:true,fx:'full',steer:'buttons',sprintDir:'forward',sprintGhost:'best',sprintHazards:false,mutators:{mayhem:false,glass:false,heavy:false,blackout:false,bumper:false,lowgrav:false,vampire:false,hardcore:false}},audioRestored=false,settingsReturn='garage',overlayAt=0;
const fmTracks=window.LCRAudio?.station||[];
const padLock=new Set();
try{
 const d=JSON.parse(window.localStorage?.getItem(PREFS_KEY)||'null');
 if(d&&typeof d==='object'){
  if(d.station==='classic'||fmTracks.some(t=>t.key===d.station))prefs.station=d.station;
  if(gridSizes.includes(d.grid))prefs.grid=d.grid;
  if(d.highBeam===true)prefs.highBeam=true;
  for(const k in prefs.volume)if(Number.isInteger(d.volume?.[k])&&d.volume[k]>=0&&d.volume[k]<=100)prefs.volume[k]=d.volume[k];
  if(d.look?.on===true)prefs.look.on=true;
  if(Number.isInteger(d.look?.speed)&&d.look.speed>=10&&d.look.speed<=100)prefs.look.speed=d.look.speed;
  if(d.returns===2||d.returns===0)prefs.returns=d.returns;
  if(d.bounties===false)prefs.bounties=false;
  if(skillNames.includes(d.skill))prefs.skill=d.skill;
  if(typeof d.sound==='boolean')prefs.sound=d.sound;
  if(typeof d.music==='boolean')prefs.music=d.music;
  if(d.energyHud==='all')prefs.energyHud='all';
  if(['chase','tactical','hood'].includes(d.camera))prefs.camera=d.camera;
  if(typeof d.mirror==='boolean')prefs.mirror=d.mirror;
  if(typeof d.shake==='boolean')prefs.shake=d.shake;
  if(d.fx==='full'||d.fx==='calm')prefs.fx=d.fx;
  if(d.steer==='buttons'||d.steer==='pad')prefs.steer=d.steer;
  if(d.sprintDir==='forward'||d.sprintDir==='reverse')prefs.sprintDir=d.sprintDir;
  if(d.sprintGhost==='best'||d.sprintGhost==='car')prefs.sprintGhost=d.sprintGhost;
  if(typeof d.sprintHazards==='boolean')prefs.sprintHazards=d.sprintHazards;
  if(typeof d.elements==='boolean')prefs.elements=d.elements;
  if(d.mutators&&typeof d.mutators==='object')for(const k of mutKeys)prefs.mutators[k]=!!d.mutators[k];
  if(d.keys&&typeof d.keys==='object')prefs.keys=d.keys;
  if(d.skies&&typeof d.skies==='object'){prefs.skies={};for(const k in d.skies)if(d.skies[k]===1||d.skies[k]===2)prefs.skies[k]=d.skies[k];}
 }
}catch(_){}
audio?.setStation?.(prefs.station||'auto');
if(audio?.setStation)audio.onTrack=labelRadio;
function syncSteerMode(){
 const padMode=prefs.steer==='pad';
 if($('steerLeft'))$('steerLeft').hidden=padMode;
 if($('steerRight'))$('steerRight').hidden=padMode;
 if($('steerPad'))$('steerPad').hidden=!padMode;
}
// Until a driver has won, they get three lives against rivals with one. Picking
// a rule in the garage settles it, and so does a save that already has one.
const hasWon=()=>career.driverWins.some(Boolean)||career.clearedCars.length>0||career.mutWins>0||Object.values(career.arenaRanks).some(r=>r==='S'||r==='A');
const rookie=()=>prefs.returns===null&&!hasWon();
function savePrefs(){try{window.localStorage?.setItem(PREFS_KEY,JSON.stringify(prefs));}catch(_){}}
// Every move with a key of its own: its name, the keys the rest of this file
// listens for, and any second key it starts with. Only keyOf() knows what the
// player really pressed. Escape, 1 to 8 and Enter are never given away.
const MOVES=[
 ['Driving'],['gas','Drive',['w','arrowup']],['brake','Brake, reverse',['s','arrowdown']],['left','Steer left',['a','arrowleft']],['right','Steer right',['d','arrowright']],
 ['boost','Boost',['shift'],'tab'],['drift','Drift',['x']],['behind','Look behind',['z']],['camera','Camera',['c']],
 ['Fighting'],['fire','Fire',[' ']],['special','Car special',['e']],['weapon','Next weapon',['q']],['loadout','Loadout',['i']],
 ['freeze','Freeze bolt',['f']],['shield','Shield, restart',['r']],['mine','Rear mine',['g']],['hop','Energy hop',['j']],['rear','Rear-fire',['b']],
 ['Everything else'],['pause','Pause',['p']],['map','Full map',['m']],['route','Special route',['v']],['hunt','Hunt rival',['h']],['bus','Pin Bus 13',['n']],
 ['beams','High beams',['l']],['horn','Horn',['k']],['photo','Photo mode',['o']]
].map(([id,name,own,extra])=>name?{id,name,own,usual:extra?[...own,extra]:own}:{head:id});
const moves=MOVES.filter(m=>m.own),ownKeys=new Map(moves.flatMap(m=>m.own.map(k=>[k,m])));
const keyNames={' ':'Space',arrowup:'↑',arrowdown:'↓',arrowleft:'←',arrowright:'→',backspace:'Bksp',delete:'Del',insert:'Ins',pageup:'PgUp',pagedown:'PgDn'};
// A letter or a named key goes by what is printed on it. Anything else changes
// with Shift, so it goes by its place, and keeps its character for the label.
const keyId=e=>/^Numpad/.test(e.code||'')?e.code+'|'+(e.code==='NumpadEnter'?'Num ↵':'Num '+e.key):
 e.key.length>1||e.key===' '||/^\p{L}$/u.test(e.key)||!e.code?e.key.toLowerCase():e.code+'|'+e.key;
const labelKey=k=>k.indexOf('|')>0?k.slice(k.indexOf('|')+1):keyNames[k]||(k.length>1?k[0].toUpperCase()+k.slice(1):k.toUpperCase());
const keptKey=k=>/^(Digit[1-8]\||[1-8]$)/.test(k)?'1 to 8 pick a weapon.':/^(escape|enter|alt|altgraph|control|meta|os|contextmenu|capslock|fn|dead|process|unidentified|printscreen|f\d+)$/.test(k)?'That key can’t be used. The browser or the menus need it.':'';
const keysOf=id=>prefs.keys?.[id]||moves.find(m=>m.id===id).usual;
let keyOwner;
function readKeys(){
 const taken=new Map();
 for(const m of moves)for(const k of keysOf(m.id)){
  const id=k.indexOf('|')>0?k.slice(0,k.indexOf('|')):k;
  if(taken.has(id))return false;
  taken.set(id,m);
 }
 keyOwner=taken;return true;
}
// Ignore a saved set that is damaged, or that gives one key two jobs.
if(prefs.keys&&!(Object.entries(prefs.keys).every(([id,list])=>moves.some(m=>m.id===id)&&Array.isArray(list)&&list.length<3&&
 list.every(k=>typeof k==='string'&&k&&k.length<24&&!keptKey(k)))&&readKeys()))delete prefs.keys;
readKeys();
// What a key means right now, in the letters this file has always used. Menus
// keep their usual keys and also take the player's own Pause, Map and Loadout.
function keyOf(e){
 const key=e.key.toLowerCase(),m=keyOwner.get(e.code)||keyOwner.get(key);
 if(mode!=='playing'||photoOn)return m&&(m.id==='pause'&&mode!=='garage'&&mode!=='map'||m.id==='map'&&mode==='map'||m.id==='loadout'&&mode==='paused'||m.id==='photo'&&(mode==='garage'&&looksOpen||['paused','photo','replay'].includes(mode)))?m.own[0]:key;
 if(!m)return ownKeys.has(key)?'':key;
 return m.own.includes(key)?key:m.own[0];
}
const keyName=(id,all)=>{const list=keysOf(id).map(labelKey);return (all?list.join(' / '):list[0])||'—';};
const goKeys=()=>'Press '+(keysOf('gas').map(labelKey).join(' or ')||'—');
const keyed=text=>text.replace(/\{(\w+)\}/g,(_,id)=>keyName(id));
function restoreAudio(){
 if(audioRestored||!audio)return;
 // A saved false is a decision, including on browsers with an older profile.
 setAudio(onStart('sound'),onStart('music'));
}
function isGarageEditable(){return mode==='garage'||(mode==='settings'&&settingsReturn==='garage');}
function refreshSettings(){
 for(const id of ['keysRow','keysButton'])if($(id))$(id).hidden=touchMode();
 for(const id of ['lookRow','lookToggle'])if($(id))$(id).hidden=!canLook;
 for(const id of ['lookSpeedRow','lookSpeed'])if($(id))$(id).hidden=!canLook||!prefs.look.on;
 if($('lookToggle')){hudText('lookToggle',prefs.look.on?'On':'Off');hudAttr($('lookToggle'),'aria-pressed',String(prefs.look.on));}
 if($('beamToggle')){hudText('beamToggle',prefs.highBeam?'High':'Low');hudAttr($('beamToggle'),'aria-pressed',String(prefs.highBeam));}
 const cam=$('camera');
 if(cam){hudText('camera',cameraName());hudAttr(cam,'aria-pressed',String(tactical||hood));}
 labelSound();
 const all=prefs.energyHud==='all';
 hudText('energyToggle',all?'All 5':'Essential');
 hudAttr($('energyToggle'),'aria-pressed',String(all));
 if($('mirrorToggle')){hudText('mirrorToggle',prefs.mirror?'On':'Off');hudAttr($('mirrorToggle'),'aria-pressed',String(prefs.mirror));}
 if($('shakeToggle')){hudText('shakeToggle',prefs.shake?'On':'Off');hudAttr($('shakeToggle'),'aria-pressed',String(prefs.shake));}
 if($('fxToggle')){hudText('fxToggle',prefs.fx==='calm'?'Calm':'Full');hudAttr($('fxToggle'),'aria-pressed',String(prefs.fx==='calm'));}
 if($('steerToggle')){hudText('steerToggle',prefs.steer==='pad'?'Pad':'Buttons');hudAttr($('steerToggle'),'aria-pressed',String(prefs.steer==='pad'));}
 if($('sprintDirToggle')){hudText('sprintDirToggle',prefs.sprintDir==='reverse'?'Reverse':'Forward');hudAttr($('sprintDirToggle'),'aria-pressed',String(prefs.sprintDir==='reverse'));}
 if($('sprintGhostToggle')){hudText('sprintGhostToggle',prefs.sprintGhost==='car'?'This car':'Best');hudAttr($('sprintGhostToggle'),'aria-pressed',String(prefs.sprintGhost==='car'));}
 if($('sprintHazToggle')){hudText('sprintHazToggle',prefs.sprintHazards?'On':'Off');hudAttr($('sprintHazToggle'),'aria-pressed',String(prefs.sprintHazards));}
 for(const [id,k] of mutButtons){
  const el=$(id),enabled=isGarageEditable()?prefs.mutators[k]:!!state.mutators?.[k];if(el){hudText(id,enabled?'On':'Off');hudAttr(el,'aria-pressed',String(enabled));}
 }
 syncSteerMode();
 labelSkill();
 const large=!!activeDaily||full&&(!state.fuse||isGarageEditable());
 if(sizeButton){hudAttr(sizeButton,'aria-pressed',String(large));hudText('sizeButton',large?'Full':'Compact');}
 const editable=isGarageEditable();
 if(skillButton)skillButton.disabled=!editable;
 if(sizeButton)sizeButton.disabled=!editable;
 for(const [id] of mutButtons)if($(id))$(id).disabled=!editable;
 if($('sprintDirToggle'))$('sprintDirToggle').disabled=!editable;
 if($('sprintGhostToggle'))$('sprintGhostToggle').disabled=!editable;
 if($('sprintHazToggle'))$('sprintHazToggle').disabled=!editable;
 if($('settingsNote')){
  $('settingsNote').hidden=editable;
  hudText('settingsNote',state.fuse?'Short Fuse uses four cars on compact streets.':state.sprint?'Night Sprint runs solo on the full map with mutators off.':activeDaily?'Daily Run uses Normal rivals, a full map and no mutators.':'Difficulty and map size can be changed from the garage.');
 }
 refreshRulesStrip();
}
function refreshMatchRules(){
 const editable=isGarageEditable();
 const count=editable?(full&&!rivalMatch?prefs.grid:4):state.cars.length;
 const eased=editable?!rivalMatch&&rookie():!!state.matchRules?.rookie;
 const extra=!eased&&(editable?!rivalMatch&&prefs.returns===2:!!state.matchRules?.returns);
 const toggle=$('bountyToggle');
 if(toggle){
  const on=editable?!rivalMatch&&prefs.bounties:!!state.matchRules?.bounties;
  toggle.disabled=!editable||rivalMatch;
  hudText('bountyToggle',on?'On':'Off');hudAttr(toggle,'aria-pressed',String(on));
 }
 const skyRule=W.Weather.ELEMENTS[W.Weather.element(arenaMeta().id,full?skyChoice(arenaMeta().id):0)],windy=editable?full&&!rivalMatch&&prefs.elements:!!state.element;
 for(const id of ['matchWeather','weatherToggle']){
  const b=$(id);if(!b)continue;
  b.disabled=!editable||!full||rivalMatch;hudAttr(b,'aria-pressed',String(windy));
  hudText(id,(id==='matchWeather'?'Weather ':'')+(windy?id==='matchWeather'?'on':'On':id==='matchWeather'?'off':'Off'));
  hudAttr(b,'aria-label','Weather that matters: '+(windy?'on. '+skyRule.rule:'off'));
 }
 hudText('weatherRule',(windy?'':'Off. With it on, this sky brings: ')+skyRule.rule+' For Start match, Onslaught and Explore.');
 const description=({4:'Four',6:'Six',8:'Eight',10:'Ten',12:'Twelve'}[count]||count)+' cars, '+(eased?'one life each and three for you. ':(extra?'two respawns':'one life')+' each. ')+(windy?skyRule.brief:'Last one running wins.');
 for(const id of ['matchBrief','signBrief'])hudText(id,description);
 if(Night)hudAttr($('start'),'data-night',String(!rivalMatch));
 for(const id of ['matchCars','gridToggle']){
  if(!$(id))continue;
  $(id).disabled=!isGarageEditable()||!full||rivalMatch;
  hudText(id,!editable&&!state.matchRules&&!state.fuse?'—':count+' cars');
  hudAttr($(id),'aria-label',count+' cars. '+(id==='gridToggle'?'Change grid size':'Quick switch. Larger grids in Settings'));
 }
 if($('matchSky')&&Sky){
  // In a match, name the sky overhead: a chapter brings its own, and so does a host.
  const hour=!editable?Sky.hour(state):full?skyChoice(arenaMeta().id):0,name=Sky.mood(W.ARENAS.indexOf(arenaMeta()),hour).name;
  $('matchSky').disabled=!isGarageEditable()||!full;
  // The simple picture knows one sky per arena, so it offers no other.
  $('matchSky').hidden=!!window.LCR3D&&(!window.LCRRoad||!!window.LCRRoad.plain?.());
  hudText('matchSky',name);hudAttr($('matchSky'),'aria-label','Sky: '+name+'. Changes the light and weather'+(prefs.elements?', and the rule that comes with it':', not the rules'));
 }
 for(const id of ['matchLives','returnToggle']){
  if(!$(id))continue;
  $(id).disabled=!isGarageEditable()||rivalMatch;
  hudText(id,id==='returnToggle'?(eased?'Only you':extra?'2':'Off'):(eased?'3 lives':extra?'2 respawns':'1 life'));
  hudAttr($(id),'aria-pressed',String(eased||extra));
 }
}
if($('bountyToggle'))$('bountyToggle').onclick=()=>{
 if(!isGarageEditable()||rivalMatch)return;
 prefs.bounties=!prefs.bounties;savePrefs();refreshMatchRules();
};
for(const id of ['matchWeather','weatherToggle'])if($(id))$(id).onclick=()=>{
 if(!isGarageEditable()||!full||rivalMatch)return;
 prefs.elements=!prefs.elements;savePrefs();refreshMatchRules();
};
function changeMatchRules(grid,all=false){
 if(!isGarageEditable()||rivalMatch||grid&&!full)return;
 if(grid)prefs.grid=all?gridSizes[(gridSizes.indexOf(prefs.grid)+1)%gridSizes.length]:prefs.grid===4?6:4;
 else prefs.returns=prefs.returns===2?0:prefs.returns===0&&!hasWon()?null:2;
 savePrefs();refreshMatchRules();
}
for(const id of ['matchCars','gridToggle'])if($(id))$(id).onclick=()=>changeMatchRules(true,id==='gridToggle');
for(const id of ['matchLives','returnToggle'])if($(id))$(id).onclick=()=>changeMatchRules(false);
// Each arena remembers the sky it was last given.
function setHour(hour){
 if(!isGarageEditable()||!full||!Sky)return;
 const id=arenaMeta().id;
 (prefs.skies??={})[id]=hour>0&&hour<Sky.skies(id)?hour:0;savePrefs();
 state=newBoard();dirty=true;refreshMatchRules();
}
if($('matchSky'))$('matchSky').onclick=()=>setHour(skyChoice(arenaMeta().id)+1);
function refreshRulesStrip(){
 refreshMatchRules();
 const el=$('rulesStrip');if(!el)return;
 const muts=mutButtons.filter(([,k])=>prefs.mutators[k]).map(([,,n])=>n);
 const parts=[(W.SKILLS[prefs.skill]?.label||'Normal')+' rivals',full?'Full map':'Compact map'];
 if(muts.length)parts.push(muts.length+' mutator'+(muts.length===1?'':'s'));
 el.setAttribute('title',muts.length?'Active rules • '+muts.join(', '):'Change match rules');
 hudText('rulesStrip',parts.join('. '));
 hudAttr(el,'data-mut',String(muts.length>0));
}
if($('rulesStrip'))$('rulesStrip').onclick=()=>{if(mode==='garage')toggleSettings(true);};
const settingsIds=['fillToggle','keysButton','lookToggle','lookSpeed','camera','music','musicVolume','mute','effectsVolume','voicesVolume','skillButton','sizeButton','mirrorToggle','beamToggle','shakeToggle','fxToggle','steerToggle','energyToggle','sprintDirToggle','sprintGhostToggle','sprintHazToggle','gridToggle','returnToggle','bountyToggle','weatherToggle',...mutButtons.map(([id])=>id),'fmPrev','fmPlay','fmNext','fmAuto','fmClassic','settingsControls','settingsClose'];
const endIds=['again','nextSprint','watchWreck','saveWreck','shareWreck','watchFinish','watchReplay','copySummary','airResult','airPause','restartSprint','photoMode','pauseLoadout','pauseSettings','pauseControls','copyLine','back'];
function overlayButtons(){
 if(mode==='settings')return (keysOpen?keyButtons():settingsIds.map($)).filter(q=>q&&!q.hidden&&!q.disabled);
 if(inventoryOpen&&(mode==='paused'||mode==='playing'))return [...fusionButtons,...(canPractice()?practiceButtons:[]),...inventoryKeys.map((_,i)=>$('slot'+i))].filter(q=>q&&!q.hidden&&!q.disabled);
 if(mode==='paused'||mp.active&&mp.paused||mode==='ended')return endIds.map($).filter(q=>q&&!q.hidden&&!q.disabled);
 return [];
}
function clearOverlayFocus(){
 for(const q of [...settingsIds.map($),...endIds.map($),...bindButtons.values()])if(q)hudAttr(q,'data-on','false');
 for(let i=0;i<inventoryKeys.length;i++){const q=$('slot'+i);if(q)hudAttr(q,'data-on','false');}
 for(const q of [...fusionButtons,...practiceButtons])if(q)hudAttr(q,'data-on','false');
}
function aimOverlay(i){
 const list=overlayButtons();
 if(!list.length)return;
 clearOverlayFocus();
 overlayAt=(i%list.length+list.length)%list.length;
 hudAttr(list[overlayAt],'data-on','true');
 list[overlayAt].focus({preventScroll:true});
 list[overlayAt].scrollIntoView?.({block:'nearest'});
}
function lockHeldPad(p){
 if(!p?.buttons)return;
 for(let i=0;i<16;i++)if(p.buttons[i]?.pressed)padLock.add(i);
}
// The keys have a page of their own inside Settings.
let keysOpen=false,binding=null;
const bindButtons=new Map(),bindButton=(id,slot)=>bindButtons.get(id+slot);
const keyButtons=()=>[...bindButtons.values(),$('keysReset'),$('settingsControls'),$('settingsClose')];
function openKeys(open,say=''){
 if(!$('keysPage'))return;
 const was=keysOpen;keysOpen=open;binding=null;
 $('keysPage').hidden=!open;$('settingsMain').hidden=open;
 hudText('settingsTitle',open?'Keys':'Settings');hudText('settingsClose',open?'Back':'Done');
 if(open){
  if(!bindButtons.size)buildKeys();
  clearOverlayFocus();showKeys(say);aimOverlay(0);
 }else if(was&&mode==='settings'){clearOverlayFocus();aimOverlay(Math.max(0,overlayButtons().indexOf($('keysButton'))));}
}
function buildKeys(){
 let box;
 for(const m of MOVES){
  if(m.head){
   const h=document.createElement('h3');h.textContent=m.head;
   box=document.createElement('section');box.append(h);$('keysList').append(box);continue;
  }
  const row=document.createElement('div'),name=document.createElement('span');
  row.className='settingsRow keyRow';name.textContent=m.name;row.append(name);
  for(const slot of [0,1]){
   const b=document.createElement('button');b.type='button';
   b.onclick=()=>{binding={id:m.id,slot};showKeys('Press the new key for '+m.name+'. Escape cancels.');};
   row.append(b);bindButtons.set(m.id+slot,b);
  }
  box.append(row);
 }
}
function showKeys(say){
 for(const m of moves)for(const slot of [0,1]){
  const b=bindButton(m.id,slot),k=keysOf(m.id)[slot],live=binding?.id===m.id&&binding.slot===slot;
  b.textContent=live?'Press':k?labelKey(k):slot?'Add':'Set';
  hudAttr(b,'data-empty',String(!k&&!slot));hudAttr(b,'data-spare',String(!k&&!!slot));hudAttr(b,'data-live',String(live));
  hudAttr(b,'aria-label',m.name+(slot?', second key: ':', key: ')+b.textContent);
 }
 if(say!==undefined)$('keysNote').textContent=say||'Pick a key to change it. Escape always pauses, and 1 to 8 pick a weapon.';
 if($('keysReset'))$('keysReset').disabled=!prefs.keys;
}
// One key, one job. The move that had it takes the key it replaces.
function bindKey(id,slot,key){
 const all=Object.fromEntries(moves.map(m=>[m.id,[...keysOf(m.id)]])),same=k=>k.split('|')[0]===key.split('|')[0]||k===key;
 const mine=all[id],old=mine[slot],from=moves.find(m=>all[m.id].some(same)),name=moves.find(m=>m.id===id).name;
 let say=name+' uses '+labelKey(key)+' now.';
 if(from?.id===id){const at=mine.findIndex(same);if(old)mine[at]=old;else mine.splice(at,1);}
 else if(from){
  const list=all[from.id],at=list.findIndex(same);
  if(old)list[at]=old;else list.splice(at,1);
  say+=old?' '+from.name+' takes '+labelKey(old)+'.':list.length?' '+from.name+' keeps '+labelKey(list[0])+'.':' '+from.name+' has no key.';
 }
 if(slot<mine.length)mine[slot]=key;else mine.push(key);
 prefs.keys={};
 for(const m of moves)if(all[m.id].join()!==m.usual.join())prefs.keys[m.id]=all[m.id];
 if(!Object.keys(prefs.keys).length)delete prefs.keys;
 return say;
}
function keepKeys(say){readKeys();savePrefs();showKeys(say);labelKeys();hud='';dirty=true;}
// The next key pressed is the new one, so nothing else on the page may hear it.
window.addEventListener('keydown',e=>{
 if(!binding||mode!=='settings')return;
 e.preventDefault();e.stopImmediatePropagation?.();
 if(e.repeat)return;
 if(e.key==='Escape'){binding=null;showKeys('');return;}
 const key=keyId(e),kept=keptKey(key);
 if(kept){$('keysNote').textContent=kept;return;}
 const say=bindKey(binding.id,binding.slot,key);binding=null;keepKeys(say);
},true);
if($('keysButton'))$('keysButton').onclick=()=>openKeys(true);
if($('keysReset'))$('keysReset').onclick=()=>{delete prefs.keys;binding=null;keepKeys('Back to the usual keys.');aimOverlay(0);};
// The Controls page names the keys in use, not the ones the game came with.
function labelKeys(){
 for(const m of moves)if($('helpKey-'+m.id))$('helpKey-'+m.id).textContent=keyName(m.id,true);
 const wheel=['gas','left','brake','right'],usual=wheel.every(id=>!prefs.keys?.[id]);
 for(const id of ['helpDrive','quickDrive'])if($(id))$(id).textContent=usual?'WASD':wheel.map(k=>keyName(k)).join(' ');
 for(const id of ['helpArrows','quickArrows'])if($(id))$(id).textContent=usual?' or arrows':'';
 if($('quickFire'))$('quickFire').textContent=keyName('fire');
 if($('sprintRestartKey'))$('sprintRestartKey').textContent=keyName('shield');
 if($('beamKey'))$('beamKey').textContent=keyed('Press {beams} while driving to switch beams.');
}
labelKeys();
function toggleSettings(open){
 if(!$('settings'))return;
 if(open===undefined)open=mode!=='settings';
 openKeys(false);
 if(open){
  if(mode==='settings')return;
  settingsReturn=mode==='help'?helpReturn:mode;
  clearInput();show('settings');refreshSettings();aimOverlay(0);
  if($('settingsMain')?.parentElement)$('settingsMain').parentElement.scrollTop=0;
 }else if(mode==='settings'){
  clearOverlayFocus();
  const dest=settingsReturn;
  if(dest==='playing'&&!(mp.active&&mp.paused))lockHeldPad(activePad);
  show(dest);
  if(dest==='paused'||dest==='playing'&&mp.active&&mp.paused)$('pauseSettings')?.focus();
  else if(dest==='playing')cv.focus();
  else $('settingsOpen')?.focus();
 }
}
if($('settingsOpen'))$('settingsOpen').onclick=()=>toggleSettings(mode!=='settings');
if($('settingsClose'))$('settingsClose').onclick=()=>keysOpen?openKeys(false):toggleSettings(false);
if($('settingsControls'))$('settingsControls').onclick=()=>{
 openKeys(false);
 helpReturn='settings';
 clearOverlayFocus();clearInput();show('help');
 $('helpClose').textContent='Back to settings';
 $('helpClose').focus({preventScroll:true});
 $('help').scrollTop=0;
};
function toggleBeams(){
 prefs.highBeam=!prefs.highBeam;savePrefs();
 const mc=myCar();if(mc)mc.highBeam=prefs.highBeam;
 if(mode==='settings')refreshSettings();
 if(mode==='playing')toast(prefs.highBeam?'HIGH BEAMS':'LOW BEAMS',1);
 dirty=true;
}
if($('beamToggle'))$('beamToggle').onclick=toggleBeams;
if($('lookToggle'))$('lookToggle').onclick=()=>{prefs.look.on=!prefs.look.on;savePrefs();refreshSettings();};
if($('mirrorToggle'))$('mirrorToggle').onclick=()=>{prefs.mirror=!prefs.mirror;savePrefs();refreshSettings();syncMirror();dirty=true;};
if($('shakeToggle'))$('shakeToggle').onclick=()=>{prefs.shake=!prefs.shake;if(!prefs.shake)shake=0;savePrefs();refreshSettings();};
if($('fxToggle'))$('fxToggle').onclick=()=>{prefs.fx=prefs.fx==='calm'?'full':'calm';savePrefs();refreshSettings();dirty=true;};
if($('energyToggle'))$('energyToggle').onclick=()=>{
 prefs.energyHud=prefs.energyHud==='all'?'essential':'all';
 savePrefs();refreshSettings();energyHud(viewCar());
};
if($('steerToggle'))$('steerToggle').onclick=()=>{prefs.steer=prefs.steer==='pad'?'buttons':'pad';analogSteer=0;savePrefs();refreshSettings();};
if($('sprintDirToggle'))$('sprintDirToggle').onclick=()=>{if(!isGarageEditable())return;prefs.sprintDir=prefs.sprintDir==='reverse'?'forward':'reverse';savePrefs();refreshSettings();refreshSprint();};
if($('sprintGhostToggle'))$('sprintGhostToggle').onclick=()=>{if(!isGarageEditable())return;prefs.sprintGhost=prefs.sprintGhost==='car'?'best':'car';savePrefs();refreshSettings();refreshSprint();};
if($('sprintHazToggle'))$('sprintHazToggle').onclick=()=>{if(!isGarageEditable())return;prefs.sprintHazards=!prefs.sprintHazards;savePrefs();refreshSettings();};
for(const [id,k] of mutButtons){
 if($(id))$(id).onclick=()=>{if(!isGarageEditable())return;prefs.mutators[k]=!prefs.mutators[k];savePrefs();refreshSettings();};
}
const activeRun=()=>runList||[];
// The race or convoy this chapter is played as, when the rules for it are there.
const stageEvent=()=>{const id=activeRun()[bout]?.event;return id&&(id.endsWith('Race')?Race:Traffic)?id:null;};
const visited=new Set();
const sizeButton=$('sizeButton');
let full=!!window.LCRArenas&&sizeButton?.getAttribute?.('aria-pressed')==='true';
// Daily rules never overwrite the garage selection or preferences.
let activeDaily=null;
const arenaMeta=()=>W.ARENAS[activeDaily?.arena??activeRun()[bout]?.arena??arena];
const Sky=window.LCRSky;
const skyChoice=id=>{const n=prefs.skies?.[id];return Sky&&n>0&&n<Sky.skies(id)?n:0;};
// The campaign is one long night, so each chapter keeps its own hour of it.
// Everywhere else the sky is the one picked in the garage.
const skyOver=(s,id)=>s.campaign?activeRun()[bout]?.sky||0:skyChoice(id);
function newBoard(racing=false,exploring=false,onslaught=false,fuse=false){
 const stage=activeRun()[bout],id=arenaMeta().id;
 const match=fuse?'fuse':onslaught?'onslaught':exploring?'explore':stage?.chapter??(rivalMatch?'last-admission':'classic');
 const single=racing&&match==='classic'&&!stage;
 const large=!fuse&&(!!activeDaily||full);
 const s=W.create(choice,id,match,large?'full':'compact',activeDaily?0:round,single?career.grudges[id]:null);
 if(single)s.grudgeArena=id;
 if(s.vendetta){
  const rival=s.cars[s.vendetta];
  rival.heat=career.defeats[rival.type]||1;
  if(rival.heat>=2){rival.glow='#ff401d';rival.paint=rival.heat>=3?'#791934':'#cf402f';}
 }
 if(!exploring)s.skill=activeDaily?.skill??prefs.skill;
 applyLook(s);
 if(single){
  const eased=rookie();
  W.setupMatch(s,prefs.grid,eased?2:prefs.returns||0,prefs.bounties,career.rivals,career.rematches[id],Signal?.guest(career.signal,choice));
  if(eased){s.matchRules.rookie=true;for(const c of s.cars)if(c.id)c.returns=0;}
  if(Signal){
   Signal.begin(s,career.signal,round);
   Signal.elevate(s,(s,x,y)=>s.hills?.length?window.LCRArenas.terrainAt(s,x,y).z:0);
  }
 }else if(racing&&stage&&runList===campaign){
  // The chapter owns its grid, lives and featured rival. The same contest
  // ledger drives crowns, rival pacts, the last pair and the wreck report.
  s.campaign=true;
  W.setupMatch(s,s.cars.length,0,prefs.bounties);
 }
 if(s.matchRules&&Night){
  s.night={};
  if(s.full)window.LCRCollapse?.begin(s);
 }
 s.cars[0].highBeam=prefs.highBeam;
 // Which of the arena's skies to draw. Only the picture reads it.
 if(large&&skyOver(s,id))s.hour=skyOver(s,id);
 if(large)window.LCR3D?.prepare?.(s);
 if(full&&!racing){
  // Pose the selected car by the real entrance, before the countdown.
  const [x,y,a]={mall:[-1790,491,.37],fossil:[-1820,451,.36],drivein:[-1720,449,.45],ironworks:[-1920,465,.38],suburbs:[-1850,465,.35],pier:[1280,465,1.33],airport:[-560,330,1.18]}[id];
  const tz=s.hills?.length&&window.LCRArenas?.terrainAt?window.LCRArenas.terrainAt(s,x,y).z:0;
  Object.assign(s.cars[0],{x,y,a,z:tz,roadZ:tz});
 }
 return s;
}
function toggleSize(){
 if(!isGarageEditable()||!window.LCRArenas)return;
 full=!full;round=0;
 sizeButton.setAttribute('aria-pressed',String(full));
 sizeButton.textContent=full?'Full':'Compact';
 $('explore').hidden=!full;if($('modesNote'))$('modesNote').hidden=full;refreshRival();refreshRulesStrip();
 state=newBoard();dirty=true;
}
if(sizeButton)sizeButton.onclick=toggleSize;
const skillButton=$('skillButton');
function labelSkill(){if(skillButton)skillButton.textContent=W.SKILLS[activeDaily?.skill??prefs.skill].label;}
function cycleSkill(){
 if(!isGarageEditable())return;
 prefs.skill=skillNames[(skillNames.indexOf(prefs.skill)+1)%skillNames.length];
 state.skill=prefs.skill;savePrefs();labelSkill();refreshRulesStrip();
}
if(skillButton)skillButton.onclick=cycleSkill;
labelSkill();
function labelArena(){
 const name=arenaMeta().name;
 $('arenaLabel').textContent=(bout<0?'':(bout+1)+'/'+activeRun().length+'  ·  ')+name.toUpperCase();
 $('stage').setAttribute('aria-label',name+' arena');
}
const rivalButton=$('fossilRival'),rivalBrief=$('rivalBrief');
function refreshRival(){
 archive?.counts();
 drivers?.ticket(rivalMatch?undefined:career.rematches[W.ARENAS[arena].id]);
 refreshMatchRules();refreshSprint();
 rivalButton.hidden=arena!==1;
 rivalButton.setAttribute('aria-pressed',String(rivalMatch));
 rivalBrief.hidden=!rivalMatch;
 $('driveBrief').hidden=arena!==2;
 if($('ironBrief'))$('ironBrief').hidden=arena!==3;
 if($('suburbsBrief'))$('suburbsBrief').hidden=arena!==4;
 if($('pierBrief'))$('pierBrief').hidden=arena!==5||!full;
 if($('airportBrief'))$('airportBrief').hidden=arena!==6||!full;
}
function toggleRival(){
 if(mode!=='garage'||arena!==1)return;
 rivalMatch=!rivalMatch;state=newBoard();dirty=true;refreshRival();
}
rivalButton.onclick=toggleRival;refreshRival();
function setArena(index){
 if(mode!=='garage')return;
 selectArena(index);audio?.setArena?.(arenaMeta().id);state=newBoard();dirty=true;
}
function selectArena(index){
 arena=index;if(arena!==1)rivalMatch=false;refreshRival();
 for(const [i,id] of ['mallArena','fossilArena','driveArena','ironArena','suburbsArena','pierArena','airportArena'].entries())if($(id))$(id).setAttribute('aria-pressed',String(arena===i));
 $('arenaName').textContent=arenaMeta().name;labelArena();
}
$('mallArena').onclick=()=>setArena(0);$('fossilArena').onclick=()=>setArena(1);$('driveArena').onclick=()=>setArena(2);if($('ironArena'))$('ironArena').onclick=()=>setArena(3);if($('suburbsArena'))$('suburbsArena').onclick=()=>setArena(4);if($('pierArena'))$('pierArena').onclick=()=>setArena(5);if($('airportArena'))$('airportArena').onclick=()=>setArena(6);
function pick(i){choice=i;drivers?.badge(i);archive?.counts();showMastery();refreshSprint();refreshStory();dirty=true; for(const b of garage.children)b.setAttribute('aria-pressed',String(+b.dataset.car===i));const car=W.GARAGE[i];$('rideName').textContent=car.name;hudText('turnName',car.name);
 $('rideHP').textContent=String(car.hp);
 for(const [id,stat] of [['speedBar','max'],['turnBar','turn']]){
  const ratio=car[stat]/Math.max(...W.GARAGE.map(v=>v[stat]));
  $(id).style.setProperty('--rating',Math.round(100*ratio)+'%');
 }
 desc.textContent=car.special+'. '+car.desc;if(mode==='garage')state=newBoard();
 if(mp.session&&!mp.active)mp.session.sendProfile({car:choice});
}
W.GARAGE.forEach((car,i)=>{const b=document.createElement('button');b.className='vehicle';b.type='button';b.dataset.car=i;b.style.setProperty('--paint',car.color);const n=document.createElement('strong'),p=document.createElement('small');n.textContent=car.name;p.textContent=car.shape;b.append(n,p);b.onclick=()=>pick(i);garage.append(b);});
for(const [id,step] of [['prevRide',-1],['nextRide',1]])if($(id))$(id).onclick=()=>pick((choice+step+W.GARAGE.length)%W.GARAGE.length);
if($('fitHere'))$('fitHere').onclick=()=>toggleLooks(true,$('fitHere'));
pick(0);refreshCareer();
const chapters={
 'last-admission':{
  speaker:'THE SURVEYOR, LAST ADMISSION',
  line:'“They shut the gates before I finished the survey. You’re standing on my last mark.”',
  win:'The Surveyor left a cross on the asphalt. Under it, in a child’s hand, someone wrote DAD.',
  loss:'The Surveyor circles your wreck in chalk. He writes a date from thirty years ago.',
  route:'SHOP OPEN. ← COVER, FAST →',special:'HAIRPIN SPENT, 7s'
 },
 'dead-air':{
  speaker:'JUNE STATIC, DEAD AIR DRIVE-IN',
  line:'“You’re on 87.3, the last voice in the valley. I keep the reels turning in case my boy calls back.”',
  win:'The film runs out. In the sudden quiet June hears a phone ringing inside the projection booth.',
  loss:'June reads your plate on the air. She waits for a caller to claim you.',
  route:'SCREEN TORN. BACK LOT OPEN',special:'VIOLET DECOY. SWERVE'
 },
 'lost-property':{
  speaker:'CALDER VALE, LOST PROPERTY',
  line:'“I towed that bus here the night the park shut down. I still get paid to keep the doors locked.”',
  loss:'Calder tags your keys. Your name goes on the list under the boy’s.',
  route:'SERVICE LANE OPEN',special:'TOW SPENT, 7s'
 },
 'meltdown':{
  speaker:'KILN, IRONWORKS SCRAPYARD',
  line:'“Every car that leaves the mall ends up in my furnace. I’m just finishing the paperwork.”',
  win:'The foundry cools. Beneath the blast core sits a stamped brass manifest bearing every missing driver’s name.',
  loss:'Kiln shoves your chassis into the slag chute. Nothing leaves Ironworks unmelted.',
  route:'BLAST DOOR OPEN',special:'AFTERBURNER SPENT, 7s'
 },
 'hillcrest':{
  speaker:'MARROW, HILLCREST SUBURBS',
  line:'“Every porch light on the ridge goes dark at midnight. Take the high road if you want to keep your headlights.”',
  win:'Silence settles over Carnival Bluff. Under the water tower you find a rusted route map pinned to a child’s rain jacket.',
  loss:'Marrow coasts past your burning wreck down Maple Strip. Another quiet night in Hillcrest.',
  route:'SUBURB GARAGE OPEN',special:'EMP SPENT, 7s'
 },
 'three-knocks':{
  speaker:'RIPTIDE ROSIE, BLACKWATER PIER',
  line:'“Something under these boards knocks three times every night. Win, and I’ll take you down to meet it.”',
  win:'The lights go out along the midway. Under the boards something knocks twice, then waits.',
  loss:'Rosie winches your wreck off the rail. The tide comes in over the tire marks.',
  special:'RIPTIDE. HOLD YOUR LINE'
 },
 'last-fare':{
  speaker:'MONA MILES, REDEYE AIRPORT',
  line:'“I’ve been holding one fare for this airport for thirty years. Nobody gets to the curb before me.”',
  win:'The last flight is canceled. In the empty pickup lane, a taxi meter is still counting.',
  loss:'Mona drives round your wreck and turns her roof light back on.',
  special:'RUSH HOUR. GET OUT OF THE LANE'
 },
 'boss':{
  speaker:'THE WARDEN, FINAL SHOWDOWN',
  line:'“You broke my valley open. Now climb Hillcrest and see what’s left at the end of the line.”',
  win:'The Warden’s hearse rolls dead into Storm Ravine. Dawn hits the water tower—the missing drivers finally have a road home.',
  loss:'The Warden seals every ramp out of Hillcrest. The siren fades down the ridge.',
  route:'SUBURB GARAGE OPEN',special:'BOSS EMP. DODGE'
 }
};
const endings=[
 'Tape Deck plays the tape from the bus. June hears her son count the exits. Then a man welds the first one shut.',
 'Your tow line rips the doors off the bus. Inside are thirty years of birthday cards, every one signed Dad.',
 'You patch your van into June’s transmitter. Across the valley, dead radios read the names on the passenger list.',
 'You turn back to the park. At first light the Surveyor draws a new line, from the bus to the man who signed the order.',
 'Flatliner’s pulse kills the furnace alarm. Every dead headlight in the scrapyard flickers on at once, pointing home.',
 'Ironclad punches clean through the slag gate. Dawn breaks over the valley as the last war rig drags the manifest to town.',
 'Undertow pulls the bus from the water. A salt-stained timetable gives June the address of the last stop.',
 'Hotwire jumps the bus battery. For the first time in thirty years its sign lights up. HOME.',
 'Mona stops the meter at the last address in her log. June’s son is on the curb, counting out the exact fare in quarters.',
 'Kit knocks the glass out of the high score board. The initials behind it match every name on the missing passenger list.',
 'Knox flips the sign from LAST STOP to HILLCREST. Thirty years late, the school bus rolls home with every seat full.'
];
const radio=$('radio'),tell=$('tell'),arsenal=$('arsenal'),toastEl=$('toast'),headsEl=$('heads');
const tactics=$('tactics'),killfeed=$('killfeed'),kfSlots=[$('kf0'),$('kf1'),$('kf2')];
let feed=[],shake=0,hitStop=0,tapFreeze=false,tapShield=false,tapMine=false,tapHop=false,tapRear=false,lastKoTime=-99,streak=0;
function pushFeed(text,tone='ko',seconds=3.8){
 feed.unshift({text,tone,at:state.time,until:state.time+seconds});
 if(feed.length>2)feed.length=2;
 renderFeed();
}
// In a solo match one message shows at a time: a notice to the driver, then a
// voice on the radio, then the news. Whatever waits keeps its time on screen.
// Warnings never wait, and the objective stays up once it is there.
const solo=()=>mode==='playing'&&!mp.active&&!!state.matchRules;
const noticed=()=>solo()&&state.time<=toastUntil&&!!$('toast').textContent;
const voiced=()=>solo()&&!!drivers&&!$('driverCall').hidden;
let turnAt=0;
function takeTurns(){
 const step=Math.max(0,state.time-turnAt);turnAt=state.time;
 if(!feed.length)return;
 const wait=noticed()||voiced();
 if(wait)for(const e of feed)if(state.time<e.at+12)e.until+=step;
 if(killfeed&&killfeed.hidden!==wait)renderFeed();
}
function renderFeed(){
 if(!killfeed)return;
 feed=feed.filter(e=>e.until>state.time);
 killfeed.hidden=mode!=='playing'&&!watching()||!feed.length||noticed()||voiced();
 for(let i=0;i<3;i++){
  const el=kfSlots[i];if(!el)continue;
  const item=i<2?feed[i]:null;el.hidden=!item;
  if(item){el.textContent=item.text;el.setAttribute('data-tone',item.tone);}
 }
}
function addShake(n){
 if(!reduceMotion?.matches&&prefs.shake)shake=Math.min(1,Math.max(shake,n));
 if(!reduceMotion?.matches)rumble(n);
}
let activePad=null,rumbleAt=-1;
function rumble(n){
 if(!activePad?.vibrationActuator?.playEffect||mode!=='playing'||state.time<rumbleAt&&rumbleAt-state.time<1)return;
 rumbleAt=state.time+.09;
 try{activePad.vibrationActuator.playEffect('dual-rumble',{duration:90+n*190,strongMagnitude:Math.min(1,n),weakMagnitude:Math.min(1,n*.7)})?.catch?.(()=>{});}catch(_){}
}
const carLabel=id=>{const c=state.cars[id];if(!c)return 'HAZARD';if(mp.active)return id===mp.localId?'YOU':(mp.names[id]||c.rivalName||c.spec?.name||'RIVAL '+id).toUpperCase();return id===0?'YOU':c.rivalName?c.rivalName.toUpperCase():c.spec?.name?.toUpperCase()||'RIVAL '+id;};
// A second finger gets a pointerdown but may never get a click. Fire on
// contact and discard only its matching click, keeping mouse and keyboard.
function drivingButton(btn,press){
 if(!btn)return;
 let touched=false;
 btn.onpointerdown=e=>{
  touched=e.pointerType==='touch'||e.pointerType==='pen';
  if(touched){e.preventDefault();if(!btn.disabled)press();}
 };
 btn.onclick=e=>{if(!touched||!e?.detail)press();touched=false;};
}
for(const [action,tap] of Object.entries({Freeze:()=>tapFreeze=true,Shield:()=>tapShield=true,
 Mine:()=>tapMine=true,Hop:()=>tapHop=true,Rear:()=>tapRear=true})){
 drivingButton($('act'+action),()=>{
  if(mode==='playing'&&!holdUntil&&!finale&&!mp.paused&&!mp.spectating){tap();cv.focus();}
 });
}
const tips={
 'last-admission':'Get close for a five-shot Scatter burst. Hit blue arrows at speed to jump.',
 'dead-air':'Wait for the orange Seeker lock before firing. Duck behind cover to break a rival’s lock.',
 'lost-property':'Hold Drift through a fast turn. A charged Breaker blasts through shutters.',
 'meltdown':'Watch the vents for a glow. Turn across Kiln’s charge and fire into his side.',
 'hillcrest':'Climb the winding ramps to Hillcrest Overlook. Launch off cliff edges for big air and a charged Breaker.',
 'three-knocks':'Rosie’s wave shoves you sideways. Fight her away from the rail.',
 'last-fare':'Mona needs a clear lane to charge Rush Hour. Cross in front of her and she loses it.',
 'boss':'Use Energy Hop to clear mines and Rear-Fire when The Warden gives chase. Save Shield for the hit.'
};
function gunsOff(){return !!(state.fuse||state.sprint||state.mutators?.bumper);}
function changeWeapon(step=1){
 if(mode!=='playing'||intro||gunsOff()||arsenal.disabled||mp.active&&(mp.paused||mp.spectating))return;
 const c=myCar(),key=W.cycle(c,step);
 if(mp.active){mp.wantWeapon=key;mp.weaponRev++;}
 const label=W.supplies[key]?.label.toUpperCase()||'STANDARD';
 toast(c.breaker?'AFTER BREAKER: '+label:key==='standard'?'STANDARD. UNLIMITED':label+' EQUIPPED',.88);
 audio?.effect('change');
 cv.focus();
}
drivingButton(arsenal,()=>changeWeapon());
// Speed and boost change almost every frame. Preserve the other HUD nodes
// until their own readout changes, including controller hints and cooldowns.
function hudText(id,text){
 const el=$(id);
 if(el&&el.textContent!==text)el.textContent=text;
}
function hudAttr(el,name,value){
 if(el.getAttribute?.(name)!==value)el.setAttribute(name,value);
}
// The number of cars still running hangs on a small lit letter board. When it
// changes, the new number drops in like the flaps on an old station clock.
let counted=null,flips=0;
function tally(cars){
 const [n,label]=state.race?[state.race.rank,'OF '+state.cars.length+' DRIVERS']:state.convoy?[Math.ceil(state.convoy.carrierHP),'CARRIER HP']:state.matchRules?.returns?[cars,'DRIVERS LEFT']:state.rush?[state.wave,'OF 3 BOSSES']:state.onslaught?[cars-Number(state.cars[0].hp>0),'LEFT IN WAVE '+state.wave]:
  state.explore?[visited.size,'OF '+state.districts.length+' DISTRICTS']:[cars,cars===1?'CAR RUNNING':'CARS RUNNING'];
 const tile=$('tile'),was=$('alive').textContent||'',now=String(n);
 hudText('countLabel',label);
 if(was===now&&counted===state)return;
 hudText('alive',now);hudAttr(tile,'data-wide',String(now.length>1||was.length>1));
 // A new match simply starts with its own number.
 if(counted===state){tile.setAttribute('data-was',was);$('flap').setAttribute('data-now',now);tile.setAttribute('data-flip',++flips%2?'a':'b');audio?.effect('countFlip');}
 counted=state;
}
// A silhouette beside the readout keeps weapons distinct without color.
// The charge and its detonator share the slot but have different marks.
const weaponMarks={
 standard:'M5 16V8l3-5 3 5v8zM14 16V8l3-5 3 5v8zM5 20h6m3 0h6',
 weapon:'M3 18 10 5l4 13 7-10M15 9l6-1 1 6M5 5h9M10 1v1',
 seeker:'M8 12C10 7 15 4 21 3c0 6-4 11-9 13zM8 12H4l3-5 6-1m-1 10v4l5-3 1-6M3 21l4-4m-4 0 2-2m2 6 2-2',
 scatter:'M5 20h14M12 14V3M8 15 4 5m12 10 4-10M5 16l-3-4m17 4 3-4',
 napalm:'M10 21C3 19 4 12 5 10l3 3c3-4 4-8 2-11 9 4 13 16 4 19 2-5-1-6-2-8 0 4-4 5-2 8z',
 mortar:'M3 18C5 5 13 1 19 13m-4-2 5 3 1-6M3 21h18M15 18h7',
 rail:'M2 8h13l5 4-5 4H2m4-4h16M6 5v3m0 8v3M11 5v3m0 8v3',
 remote:'M4 13h16v8H4zM9 17h6M12 13V9m-4-2q4-4 8 0M5 4q7-6 14 0',
 trigger:'M5 3h14v18H5zM8 7l8 8m0-8-8 8M10 18h4',
 breaker:'M13 2 5 14h6l-1 8 9-13h-6zM3 7l3-4m12 18 3-4',
 locked:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
 jam:'M3 3l18 18M3 21 21 3'
};
function updateWeapon(c){
 syncInventoryToggle(c);
 updateInventory(c);
 const key=W.equipped(c),item=W.supplies[key],recipe=W.fusionFor(c);
 const describe=k=>k==='standard'?'STANDARD':W.supplies[k].label.toUpperCase()+' ×'+c[W.supplies[k].field];
 const ready=W.triggerWeapon(c)==='breaker',charge=gunsOff()?0:Math.floor((c.charge||0)*100);
 const closed=W.attackLock(state,c);
 hudAttr(touch,'data-locked',String(!!closed));
 const jam=Panels?.jammed(c),mark=$('weaponMark');
 hudAttr(touch,'data-jammed',String(!!jam));
 const icon=closed?'locked':jam?'jam':ready?'breaker':key==='remote'&&c.armedRemote?'trigger':key;
 if(mark)hudAttr(mark,'d',weaponMarks[icon]||weaponMarks.standard);
 const armed=recipe?fusionLabel(c,recipe).toUpperCase():describe(key);
 const readout=closed?'GUNS LOCKED':jam?'GUN JAM':ready?'BREAKER ×1':key==='remote'&&c.armedRemote?(W.remoteDanger(state,c)?'GET CLEAR':'DETONATE!'):armed;
 const next=W.nextWeapon(c),swap=next!==key;
 const button=padHint.hidden?(touchMode()?'TAP':keyName('weapon').toUpperCase()):'RB';
 const auto=c.overdrive>0&&key==='weapon'?'DOUBLE BANK':c.juggernaut>0&&key==='scatter'?'HEAVY SHOT':
  c.cloak>0&&key==='rail'?'FORKED ARC':c.overdrive>0&&c.juggernaut>0?'BOOST + RAM':'';
 const note=closed==='protected'?'PROTECTED':closed?'UNTIL GATE 1':ready?'THEN '+armed:
  recipe?fusionPair(recipe):auto|| (swap?button+' ↻ '+describe(next):item?'AUTO EQUIP':'∞ AMMO');
 if(arsenal.disabled!==!swap)arsenal.disabled=!swap;
 arsenal.style.setProperty('--weapon',ready?'#65efff':recipe?.color||item?.color||'#eff4eb');
 hudAttr(arsenal,'data-fused',String(!!recipe&&!ready&&!closed&&!jam));
 hudAttr(arsenal,'aria-label',readout+(ready?'. Then '+armed:recipe?'. '+recipe.effect:'')+(swap?'. Switch to '+describe(next):''));
 hudText('ammo',readout);hudText('reserve',note);
 const drafting=state.race?.drafting?.[c.id]>=0;
 hudText('charge',c.flight?'AIRBORNE':ready?'BREAKER':charge?'DRIFT '+charge+'%':drafting?'DRAFTING':'BOOST');
 hudAttr($('charge'),'data-active',String(!!(c.flight||ready||charge||drafting)));
}
const touchMode=()=>typeof matchMedia==='function'&&matchMedia('(pointer: coarse)').matches;
let intro=0;
function syncMirror(){
 if(!rearView)return;
 const hide=!prefs.mirror||mode!=='playing'||!!intro||tactical||!!lesson||mp.active&&(mp.spectating||mp.paused);
 if(rearView.hidden!==hide)rearView.hidden=hide;
 // Keep its place on the dash while you look behind, so nothing else moves.
 hudAttr(rearView,'data-back',String(looksBack()));
}
function isSlotSelectable(c,slot){
 if(!c)return false;
 if(slot==='standard')return true;
 const item=W.supplies[slot];
 if(!item)return false;
 return (c[item.field]||0)>0||(slot==='remote'&&!!c.armedRemote);
}
function selectableCount(c){
 let n=0;
 for(const slot of inventoryKeys)if(isSlotSelectable(c,slot))n++;
 return n;
}
function syncInventoryToggle(c){
 if(!inventoryToggle)return;
 const showBtn=mode==='playing'&&!(mp.active&&(mp.paused||mp.spectating))&&!intro&&!gunsOff()&&c?.seeker!==undefined&&(canPractice()||selectableCount(c)>=3);
 if(inventoryToggle.hidden!==!showBtn)inventoryToggle.hidden=!showBtn;
 const count=showBtn?W.FUSIONS.reduce((n,r)=>n+Number(W.canFuse(c,r)),0):0;
 const tag=$('fusionCount');
 if(tag){if(tag.hidden!==!count)tag.hidden=!count;if(count)hudText('fusionCount','Fuse · '+count);}
}
function skipIntro(){if(holdUntil)return;intro=0;syncInventoryToggle(viewCar());syncMirror();if(window.LCRAtlas)$('openMap').hidden=mode!=='playing'||!state.full;radio.hidden=true;arsenal.hidden=mode!=='playing'||gunsOff();if($('weaponBar'))$('weaponBar').hidden=mode!=='playing'||gunsOff();if(tactics)tactics.hidden=mode!=='playing'||!!state.sprint||!(state.chapter||state.full);}
radio.onclick=()=>{skipIntro();cv.focus();};
// Use the garage's side views to identify each driver while the fight is paused.
const tacticsGuide={Bruiser:'Boosts into rams',Ambusher:'Waits at crossings',Finisher:'Hunts weak cars',Survivor:'Repairs early',Chaser:'Charges in pursuit',Ricochet:'Banks off walls',Roadblock:'Brakes pursuers'};
function driverBoard(){
 const board=$('driverBoard');if(!board)return;
 board.hidden=mode!=='paused'||!state.matchRules||mp.active;
 hudAttr($('result'),'data-rivals',String(!board.hidden));
 if(board.hidden)return;
 while(board.children.length<state.cars.length){
  const row=document.createElement('li');
  row.append(document.createElement('i'),document.createElement('strong'),document.createElement('small'),document.createElement('span'));
  board.append(row);
 }
 for(let i=0;i<board.children.length;i++){
  const c=state.cars[i],row=board.children[i];
  row.hidden=!c;if(!c)continue;
  const [icon,name,status,style]=row.children;
  icon.style.setProperty('--row',String(c.type));
  if(drivers){
   icon.className='portrait';
   if(i)drivers.opponent(icon,c);else drivers.portrait(icon,c.type);
   row.title=driverName(i)+' · '+c.spec.name;
  }
  hudAttr(row,'data-state',c.backAt?'waiting':!c.hp?'out':i?'active':'player');
  const mark=state.crown?.id===i?'Crown':state.matchRules.drivers[0].foe===i?'Payback':state.rematch===i?'Rematch':'';
  hudAttr(row,'data-mark',mark);
  name.textContent=(i?c.rivalName||c.spec.name:'You · '+c.spec.name)+(mark?' · '+mark:'');
  const lives=(c.returns||0)+1;
  status.textContent=c.backAt?'Back in '+Math.max(0,c.backAt-state.time).toFixed(1)+'s':!c.hp?'Out':Math.ceil(c.hp)+' HP'+
   (state.matchRules.returns?' · '+lives+(lives===1?' life':' lives'):'');
  style.hidden=!c.tactic;
  if(c.tactic){
   const foe=state.matchRules.rivals.feuds[c.type];
   const rival=state.cars.find(q=>q.id&&q.type===foe&&(q.hp>0||q.backAt));
   style.textContent=c.tactic+(rival?' vs '+(rival.rivalName||rival.spec.name):' · '+tacticsGuide[c.tactic]);
   if(!rival&&c.counter)style.textContent=c.tactic+' · '+Signal.counter[c.counter];
   hudAttr(style,'data-feud',String(!!rival));
  }
 }
}
// Solo and Friends reuse these rows. A room can be the first result of the night.
function reportRows(count){
 const list=$('statsList');
 while(list.children.length<count){
  const row=document.createElement('tr'),name=document.createElement('th');
  name.setAttribute('scope','row');name.append(document.createElement('i'),document.createElement('span'));
  const cell=document.createElement('td'),button=document.createElement('button');
  button.type='button';button.className='seriesLink';button.setAttribute('aria-haspopup','dialog');
  cell.append(button);
  row.append(name,document.createElement('td'),document.createElement('td'),document.createElement('td'),cell);list.append(row);
 }
 return list;
}
// The result still goes to the last survivor. Compare firepower separately.
function wreckReport(){
 const panel=$('standings'),rules=state.matchRules,r=state.race,q=state.convoy;
 if(!panel)return;
 if(mp.active){
  panel.hidden=mode!=='ended'||!state.matchRules;
  if(panel.hidden)return;
  const rows=mp.standings||computeMpStandings(state),list=reportRows(rows.length);
  if($('reportSeries'))$('reportSeries').hidden=true;
  ['reportTitle','reportFirst','reportSecond','reportThird'].forEach((id,i)=>hudText(id,['Wreck report','Wrecks','Damage','Crowns'][i]));
  for(let i=0;i<list.children.length;i++){
   const info=rows[i],row=list.children[i];
   row.hidden=!info;if(!info)continue;
   const [name,kos,dealt,crowns,cell]=row.children;
   cell.hidden=true;
   hudAttr(row,'data-you',String(info.id===mp.localId));
   name.children[0].style.setProperty('--row',String(info.type));
   name.children[1].textContent=info.place+'. '+(info.id===mp.localId?'You':info.name);
   kos.textContent=String(info.kos);dealt.textContent=String(Math.round(info.dealt));crowns.textContent=rules?.bounties?String(info.crowns):'—';
  }
  $('crownProgress').hidden=$('scoreSlip').hidden=$('payout').hidden=true;
  return;
 }
 panel.hidden=mode!=='ended'||!(rules||r||q);
 if(panel.hidden)return;
 const series=!!state.air&&!!archive;
 if($('reportSeries'))$('reportSeries').hidden=!series;
 const labels=r?['Race order','Gates','Last split','Returns']:q?['Convoy crews','Side','In ring','Cargo dmg']:['Wreck report','Wrecks','Damage','Crowns'];
 ['reportTitle','reportFirst','reportSecond','reportThird'].forEach((id,i)=>hudText(id,labels[i]));
 const field=r?r.standings.map(id=>state.cars[id]):state.cars.slice().sort((a,b)=>{
  if(q)return q.team[a.id]-q.team[b.id]||q.ringTime[b.id]-q.ringTime[a.id];
  const x=rules.drivers[a.id],y=rules.drivers[b.id];
  return y.kos-x.kos||y.dealt-x.dealt;
 });
 const list=reportRows(field.length);
 for(let i=0;i<list.children.length;i++){
  const c=field[i],row=list.children[i];
  row.hidden=!c;if(!c)continue;
  const [name,kos,dealt,crowns,cell]=row.children;
  cell.hidden=!series;
  if(series){
   const type=c.type,b=cell.children[0],point=state.air.points.find(p=>p.type===type);
   const nr=point||career.signal.record[type],driver=window.LCRDrivers.cast[type].name;
   b.disabled=!c.id||!!c.house;
   b.textContent=c.house?'—':!c.id?'YOU':nr.you+'–'+nr.them+' ›';
   b.setAttribute('data-score',point?.won?'won':point?.lost?'lost':point?.own?'up':point?'down':nr.open?'open':'');
   b.setAttribute('aria-label',c.id?driver+' rivalry. You '+nr.you+', rival '+nr.them+'. Open record.':'Your series scores');
   b.title=c.id?driver+(point?.won?' · Trophy won':point?.lost?' · Series lost':nr.open?' · Unfinished business':' · Open record'):'Your score appears first';
   if(c.house){b.title='Pace Car has no series';b.setAttribute('aria-label',b.title);}
   b.onclick=b.disabled?null:()=>archive.show(1,b,type);
  }
  hudAttr(row,'data-you',String(!c.id));
  name.children[0].style.setProperty('--row',String(c.type));
  name.children[1].textContent=(r?(i+1)+'. ':'')+(c.id?c.rivalName||c.spec.name:'You');
  if(r){
   kos.textContent=r.progress[c.id]+'/'+r.gates.length;
   dealt.textContent=r.progress[c.id]?Sprint.clock(r.splits[c.id].at(-1)):'—';
   crowns.textContent=String(r.respawns[c.id]);
  }else if(q){
   kos.textContent=q.team[c.id]?'Raid':'Escort';
   dealt.textContent=Math.floor(q.ringTime[c.id])+'s';
   crowns.textContent=q.team[c.id]?q.damageBy[c.id].toFixed(1):'—';
  }else{
   const d=rules.drivers[c.id];
   kos.textContent=String(d.kos);dealt.textContent=String(Math.round(d.dealt));crowns.textContent=rules.bounties?String(d.crowns):'—';
  }
 }
 if(r||q){
  $('crownProgress').hidden=$('scoreSlip').hidden=$('payout').hidden=true;
  return;
 }
 drivers?.report(match.collected,match.eliminator,state.cars[state.rematch]?.type);
 const p=rules.drivers[0],note=[];
 if(p.crowns)note.push(p.crowns+(p.crowns===1?' crown':' crowns'));
 if(p.paybacks)note.push(p.paybacks+(p.paybacks===1?' payback':' paybacks'));
 hudText('payout',note.length?note.join(' and ')+'. +'+bountyScore(p)+' points.':'');
 if(state.broadcast?.points[0]){
  const bonus='87.3 FM earned you '+state.broadcast.points[0]+' points.';
  hudText('payout',[$('payout').textContent,bonus].filter(Boolean).join(' '));
 }
 $('payout').hidden=!$('payout').textContent;
 const meter=$('crownProgress');
 meter.hidden=!rules.bounties;
 if(rules.bounties){
  hudText('crownCaption',career.crowns>=3?'Plate unlocked. '+career.crowns+' career crowns.':'Win '+(3-career.crowns)+' more to unlock this plate.');
  for(let i=2;i<meter.children.length;i++)hudAttr(meter.children[i],'data-won',String(career.crowns>i-2));
 }
}
const bountyScore=d=>300*d.crowns+200*d.paybacks;
function show(newMode){
 const wasLive=mode==='playing'||mode==='replay',nowLive=newMode==='playing'||newMode==='replay';
 mode=newMode;const mpPaused=mode==='playing'&&mp.active&&mp.paused;driverBoard();wreckReport();showNextUnlock();
 hudAttr($('shell'),'data-mode',mode);
 // A Tactical garage never draws a new 3D frame to displace the last arena.
 if(mode==='garage'){counted=mirrorState=null;window.LCR3D?.release?.();}
 hudAttr($('tile'),'data-flip','');
 hudAttr($('shell'),'data-sprint',String(!!state.sprint));
 hudAttr($('shell'),'data-fuse',String(!!state.fuse));
 if($('battle'))$('battle').hidden=true;
 if($('nowPlaying'))$('nowPlaying').hidden=true;
 if($('returns'))$('returns').hidden=!state.matchRules?.returns;
 hudAttr($('shell'),'data-bumper',String(!!state.mutators?.bumper));
 if(newMode!=='paused'&&!mpPaused)closeInventory();
 syncInventoryToggle(viewCar());
 syncMirror();
 if(window.LCRAtlas){
  $('openMap').hidden=mode!=='playing'||mpPaused||!state.full||!!intro;
  $('mapPanel').hidden=mode!=='map';
 }
 $('controls').textContent=mode==='help'?'Close':'Controls';
 arsenal.hidden=mode!=='playing'||mpPaused||!!intro||gunsOff();
 if(tactics)tactics.hidden=mode!=='playing'||mpPaused||!!intro||!!state.sprint||!(state.chapter||state.full);
 if($('weaponBar'))$('weaponBar').hidden=mode!=='playing'||mpPaused||!!intro||gunsOff();
 if($('sprintDelta'))$('sprintDelta').hidden=mode!=='playing'||mpPaused||!state.sprint;
 if(killfeed)killfeed.hidden=mode!=='playing'&&!watching()||mpPaused||!feed.length;
 radio.hidden=mode!=='playing'||mpPaused||!intro;
 tell.hidden=mode!=='playing'||mpPaused||!tell.textContent;
 const bossBar=$('bossBar');if(bossBar)bossBar.hidden=mode!=='playing'||mpPaused||!!intro||!state.boss||!(state.cars[1]?.hp>0);
 if($('hudScore'))$('hudScore').hidden=!state.onslaught;
 if($('perks'))$('perks').hidden=mode!=='perk';
 if($('coach'))$('coach').hidden=mode!=='playing'||mpPaused||!lesson;
 hudAttr($('heads'),'data-lesson',String(!!lesson));
 hudAttr($('heads'),'data-cargo',String(!!state.convoy));
 $('toast').hidden=mode!=='playing'||mpPaused;dirty=true;if(mode!=='playing')audio?.engine(0,false);
 $('menu').hidden=mode!=='garage';
 if($('loading'))$('loading').hidden=mode!=='playing'||!holdUntil;
 $('heads').hidden=mode!=='playing'||mpPaused;
 if($('replay'))$('replay').hidden=mode!=='replay';
 if(Night)showNight();
 $('help').hidden=mode!=='help';
 if($('settings'))$('settings').hidden=mode!=='settings';
 if($('settingsOpen'))$('settingsOpen').setAttribute('aria-expanded',String(mode==='settings'));
 $('controls').setAttribute('aria-expanded',String(mode==='help'));
 touch.hidden=mode!=='playing'||mpPaused||!!holdUntil;
 $('result').hidden=!['paused','ended'].includes(mode)&&!mpPaused;
 $('recap').hidden=mode!=='ended'||!!state.sprint||!!state.fuse;
 if($('splits'))$('splits').hidden=mode!=='ended'||!state.sprint;
 if($('medalStamp'))$('medalStamp').hidden=mode!=='ended'||!state.sprint;
 if($('restartSprint'))$('restartSprint').hidden=mode!=='paused'||!state.sprint;
 if($('nextSprint'))$('nextSprint').hidden=mode!=='ended'||!state.sprint||!!state.sprint.custom;
 if($('sprintReady'))$('sprintReady').hidden=mode!=='playing'||mpPaused||(state.eventId?!!state.time:!state.sprint||!!state.sprint.ticks);
 hudAttr(headsEl,'data-sprint',String(!!state.sprint));
 if($('copySummary'))$('copySummary').hidden=mp.active||mode!=='ended'||!!lesson||!(state.onslaught||won||state.sprint||state.fuse||state.eventId);
 if($('watchReplay')){$('watchReplay').hidden=mp.active||mode!=='ended'||!!state.sprint||!!lesson||tactical||!!reduceMotion?.matches||tape.length<10;$('watchReplay').textContent=moments.length?'Watch your highlights':'Watch replay';}
 if($('watchFinish'))$('watchFinish').hidden=!canWatch();
 if($('photoMode'))$('photoMode').hidden=mode!=='paused'||!canTakePhoto();
 if($('replayPhoto'))$('replayPhoto').hidden=mode!=='replay'||!canTakePhoto();
 if($('copyStatus')){$('copyStatus').hidden=true;$('copyStatus').textContent='';}
 if($('pauseTools'))$('pauseTools').hidden=mode!=='paused'&&!mpPaused;
 if($('copyLine'))$('copyLine').hidden=!mpPaused;
 if($('pauseLoadout'))$('pauseLoadout').hidden=mp.active||mode!=='paused'||gunsOff()||state.cars[0].seeker===undefined;
 if($('mpBackRoom'))$('mpBackRoom').hidden=!(mode==='ended'&&mp.active&&!mp.hostLeft);
 if($('runAgain'))$('runAgain').hidden=mode==='ended'&&mp.active;
 if(mp.active&&$('nextUnlock'))$('nextUnlock').hidden=true;
 if(mp.active&&$('nightCard'))$('nightCard').hidden=true;
 if(mp.active&&$('victoryCard'))$('victoryCard').hidden=true;
 updateSpectatePlate();
 photoOn=mode==='photo';
 hudAttr($('shell'),'data-photo',String(photoOn));
 if($('photoTools'))$('photoTools').hidden=!photoOn;
 if(!mp.active)archive?.strip(state,mode);
 if(wasLive!==nowLive)resize();
 if(mode==='garage'||mode==='ended')viewX=viewY=0;
 syncPointer();
}
const reduceMotion=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null;
const blankMatch=()=>({dealt:0,taken:0,kos:0,rams:0,score:0});
let match=blankMatch(),impact={out:null,in:null},flashes=[],finale=null,lastBlow=null;
// The deciding wreck plays out in slow motion before the results on full maps.
function beginFinale(which){
 const calm=!!reduceMotion?.matches;
 finale={which,left:calm?.8:1.7,rate:calm?1:.22,curve:!calm&&prefs.fx!=='calm'};
 if(!calm&&!finale.curve)finale.rate=.3;
 clearInput();closeInventory();
 toast(which==='win'?'LAST CAR RUNNING':which==='draw'?'NO SURVIVORS':'WRECKED',3);
}
const blowKind=q=>Number.isFinite(q.returnedAt)?'returnSeeker':q.kind;
const blowNames={returnSeeker:'PERFECT RETURN',water:'DEEP WATER',electric:'ELECTROCUTION',crusher:'CRUSHER',tram:'TRAM',wreckBlast:'WRECK BLAST',intercept:'INTERCEPT',wall:'WALL',overtime:'OVERTIME',collapse:'COLLAPSE',runaway:'RUNAWAY BOAT',ram:'RAM',overkill:'OVERKILL',slam:'AIR-SLAM',shot:'GUNFIRE',rearFire:'REAR-FIRE',weapon:'RICOCHET',rail:'RAILGUN',burn:'FIRE',decoy:'DECOY',special:'SPECIAL',barrel:'FUEL BARREL',remote:'REMOTE BOMB',setpiece:'SET PIECE',survey:'SURVEY STRIKE',furnace:'FURNACE BLAST',slagshot:'FALLING SLAG',nova:'NOVA SHIELD',demolition:'DEMOLITION',livewire:'LIVE WIRE',wheel:'WHEEL',riptide:'RIPTIDE',crossfire:'CROSSFIRE',slag:'SLAG VENT',eruption:'FALLING ROCK',landing:'EMERGENCY LANDING',jet:'AIRLINER',jetblast:'JET BLAST',crane:'FALLING CONTAINER',saucer:'TRACTOR BEAM',bowl:'BOWLING BALL',twister:'TWISTER',tide:'TIDAL WAVE',shatter:'THERMAL SHOCK'};
const blowTips={
 wall:'Brake before a wall or let the car slide along it.',collapse:'Leave the striped area before it falls.',runaway:'Dodge the boat’s path.',
 ram:'Raise Shield before contact. It absorbs most of a ram.',slam:'Raise Shield when a rival leaves a ramp above you.',
 burn:'Shield puts out a fire.',napalm:'Shield puts out a fire.',slag:'Steer wide when a vent starts to glow.',
 seeker:'Duck behind cover or tap Shield when the warning turns green to send the Seeker back.',
 returnSeeker:'A Seeker can turn back only once. Get behind cover or use Shield to cut the damage.',mine:'Hop clears a mine.',decoy:'Hop clears a decoy.',
 barrel:'Keep your distance from red fuel barrels.',remote:'Keep moving. A planted bomb needs you close.',mortar:'Keep moving. A mortar lands where you were.',
 freeze:'Shield breaks you out of ice.',special:'Keep your distance. Specials only reach nearby cars.',
 survey:'Drive off the painted cross before it fills.',furnace:'Back away while the ring under Kiln fills.',slagshot:'Drive out of the orange circles.',
 rail:'Buildings stop the bolt.',lightning:'Move when the ground lights up.',wheel:'Get off its line and let it roll past.',
 eruption:'Keep moving and drive out of the orange circles.',landing:'Leave the road with the blue marks. The plane cannot turn.',
 jet:'Give way to a taxiing jet. Pass under a wing, between the engine and the body.',jetblast:'Stay out from behind a jet’s engines.',crane:'Watch for the shadow and drive out from under it.',saucer:'The beam turns slowly. Swerve across its path.',
 bowl:'Leave the lane with the pink arrows. The ball comes back.',twister:'Drive straight away from it before it pulls you in.',
 tide:'Stay out of the teal ring before Tidebreaker surges.'
};
// Say what finished the player, plus one thing that counters it.
function lossNote(){
 if(!lastBlow?.ko||lastBlow.kind==='overtime')return state.time>300&&!state.onslaught?'Overtime wore your armor down.':'';
 const {by,kind}=lastBlow,tram=by<0&&kind==='ram';
 const what=tram?'TRAM':blowNames[kind]||(kind||'shot').toUpperCase();
 const tip=!(state.full||state.chapter)?'':tram?'Clear the rails when the tram warning shows.':blowTips[kind]||'Solid walls stop incoming fire.';
 return (by>0?'Taken out by '+carLabel(by)+' · '+what:by===0?'Taken out by your own '+what:'Taken out by the '+what)+'.'+(tip?' '+tip:'');
}
const incomingSectors=[];
function flash(type,x,y,z,life,color,r,car){
 const e={type,x,y,z,life,color,time:state.time,...(r?{r}:{}),...(car===undefined?{}:{car})};
 flashes.push(e);if(!watching())reel.push(e);
 if(flashes.length>36)flashes.shift();
 if(reel.length>160)reel.shift();
}
// The last few seconds stay on tape, so a full-map match can end on a replay
// of the deciding hit. The tape is a copy: playing it never touches the match.
let tape=[],reel=[],tapeSkip=false,knock=null,replay=null,tapePool=[],moments=[],capturing=null;
let jury=null,winner=null,banter=null;
const filmed=['hulks','shots','crumbs','mines','remotes','fires','arcs','strikes','hazards','stopLines'];
const canFilm=()=>!!((state.full||state.night)&&window.LCR3D&&!lesson&&!mp.active&&!reduceMotion?.matches);
const canReplay=()=>!state.explore&&canFilm();
function clearTape(){
 tape=[];reel=[];knock=null;replay=null;tapePool.length=0;moments=[];capturing=null;
 tapeSkip=false;jury=null;winner=null;banter=null;clips?.reset();
}
function copyList(dst,src){
 const out=dst||[];out.length=src.length;
 for(let i=0;i<src.length;i++){
  const o=src[i];
  if(out[i]){const target=out[i];for(const k in target)if(!(k in o))delete target[k];Object.assign(target,o);}
  else out[i]={...o};
 }
 return out;
}
function film(force=false){
 if(!canFilm()||!force&&(tapeSkip=!tapeSkip))return;
 if(force)tapeSkip=false;
 const q=tape.length&&tape[0].time<state.time-3?tape.shift():tapePool.pop()||{time:0,cars:[]};
 q.looseFrame=window.LCRProps?.capture?.(state)??null;
 q.weather=state.weather;q.time=state.time;q.crown=state.crown?{...state.crown}:null;
 q.duel=state.duel||null;
 // Copy moving targets at film time. A replay may start minutes later.
 q.objectives={};
 if(state.race)q.objectives.race={...state.race,progress:state.race.progress.slice(),standings:state.race.standings.slice(),drafting:state.race.drafting?.slice()};
 if(state.sprint){
  const {gate,gates,echo}=state.sprint;
  q.objectives.sprint={gate,gates,echo};
 }
 for(const key of ['broadcast','convoy']){
  const item=state[key];
  if(item)q.objectives[key]={...item,target:{...item.target},zone:{...item.zone},points:item.points?.slice?.()??item.points};
 }
 q.cars=copyList(q.cars,state.cars);
 for(const k of filmed){
  if(state[k])q[k]=copyList(q[k],state[k]);
  else delete q[k];
 }
 if(state.shows){
  if(state.show){
   const marks=state.show.marks?copyList(q.show?.marks,state.show.marks):undefined;
   q.show=q.show?Object.assign(q.show,state.show):{...state.show};
   if(marks)q.show.marks=marks;else delete q.show.marks;
  }else q.show=null;
 }else delete q.show;
 tape.push(q);
 while(tape.length>1&&tape[0].time<state.time-3)tapePool.push(tape.shift());
 finishMomentCapture();
}
function savedFrame(src){
 const frame={looseFrame:src.looseFrame,weather:src.weather,time:src.time,crown:src.crown,duel:src.duel,objectives:src.objectives,cars:src.cars.map(c=>({...c}))};
 for(const k of filmed)if(src[k])frame[k]=src[k].map(o=>({...o}));
 if(src.show)frame.show={...src.show,...(src.show.marks?{marks:src.show.marks.map(o=>({...o}))}:{})};
 frame.flashes=src.flashes?src.flashes.map(e=>({...e})):reel.filter(e=>e.time<=src.time&&src.time-e.time<e.life).slice(-12).map(e=>({...e}));
 return frame;
}
function preserveMoment(by,target,kind,at,victim){
 if(by!==0||target===0&&kind!=='signature'||!canReplay()||capturing||moments.some(m=>Math.abs(m.hit-at)<9))return;
 const start=Math.max(tape[0]?.time??at-1.2,at-1.2),frames=[];
 for(const f of tape)if(f.time>=start&&f.time<=at+.001&&(!frames.length||f.time-frames.at(-1).time>=.17))frames.push(savedFrame(f));
 if(frames.length<4)return;
 const rank=(kind==='signature'?4:victim?.boss?4:0)+Math.min(3,streak||1)+Math.min(2,Math.max(0,Math.hypot(victim?.vx||0,victim?.vy||0)/180));
 capturing={by,target,kind,hit:at,until:at+.62,next:at,rank,frames};
}
function finishMomentCapture(){
 const m=capturing;if(!m)return;
 // Effects enter the reel at the end of the physics tick. Save the first
 // post-hit frame on the next sample so its actual explosion is included.
 if(tape.length>1){
  const f=tape.at(-2);
  if(f.time>=m.next&&f.time<=m.until+.001){m.frames.push(savedFrame(f));m.next=f.time+.15;}
 }
 if(state.time>=m.until){
  capturing=null;
  if(m.frames.length>=5){moments.push(m);moments.sort((a,b)=>b.rank-a.rank);moments.length=Math.min(2,moments.length);}
 }
}
// Keep one winning cut, even if it was an AI-on-AI hit in the first
// seconds. Capture after eventFX has staged the actual flashes. Copy
// only the winner, just before its lead-in leaves the three-second tape.
function archiveWinner(finish=false){
 if(!winner||winner.frames||!canReplay()||!tape.length||!finish&&state.time<winner.hit+.95)return;
 const frames=[],start=winner.hit-1.87;
 for(const f of tape){
  if(f.time<start||f.time>winner.hit+.96)continue;
  if(frames.length&&f.time-frames.at(-1).time<.06&&Math.abs(f.time-winner.hit)>.26)continue;
  frames.push(savedFrame(f));
 }
 if(frames.length>=2)winner.frames=frames;
}
const driverName=id=>mp.active?(mp.names[id]||state.cars[id]?.rivalName||state.cars[id]?.spec?.name||carLabel(id)):id===0&&state.campaign&&!state.boss&&state.cars[0].type===state.cars[1].type?'You':
 state.cars[id]?.rivalName||window.LCRDrivers?.cast[state.cars[id]?.type]?.name||carLabel(id);
function nameWreck(q){
 const victim=driverName(q.target);
 if(q.by<0)return victim+'  •  '+(q.kind==='ram'?'Wrecked':blowNames[q.kind]||'Arena');
 return driverName(q.by)+'  ×  '+victim+(q.victims.length>1?' +'+(q.victims.length-1):'');
}
function showNight(){
 const item=mode==='ended'&&state.night&&winner,playing=mode==='replay'&&replay?.winner;
 const watch=!!(item?.frames?.length&&!tactical&&canReplay());
 $('nightCard').hidden=!item;
 $('watchWreck').hidden=!watch;
 $('saveWreck').hidden=!watch||!clips?.supported();
 if(item){
  hudText('wreckAward',item.title);hudText('wreckNames',nameWreck(item));
  hudText('wreckDetail',item.detail);
 }
 $('nightSlate').hidden=!playing;$('clipLine').hidden=!playing;
 hudAttr($('replay'),'data-night',String(!!playing));
 if(mode!=='playing')$('faceoff').hidden=true;
}
function playWinner(which,again=false,save=false){
 if(!winner?.frames?.length||tactical||!canReplay()||again&&mode!=='ended')return false;
 if(save&&clips?.ready){clips.download();return true;}
 const {frames,hit,by,target,kind,title,detail}=winner,names=nameWreck(winner);
 const film=save?clips?.record({title,detail,names,venue:arenaMeta().name},pw<ph):null;
 if(save&&!film)return false;
 const start=frames[0].time;
 // Track the striking car into a ram, including the first car in a
 // pileup. Keep the victim in focus for shots and concealed attacks.
 const follow=by>=0&&(kind==='ram'||kind==='slam'||Number.isFinite(winner.returnedAt))&&frames.every(f=>f.time>=hit||f.cars[by].hp>0&&!(f.cars[by].cloak>0));
 const lead=winner.lead?.filter(e=>e.at>=start)||[];
 finale=null;
 replay={which,again,winner,film,frames,target,by,kind,hit,start,now:start,to:frames.at(-1).time,
  approach:follow?by:target,lead,nextCue:0,
  rang:false,ready:last+(save?380:590),cars:state.cars.map(c=>({...c})),...placeLens(target,by,hit,frames)};
 replay.view=replayView(replay);
 hudText('nightAward',title);hudText('nightCaption','Wreck of the Night');
 hudText('replayProgress',save?'SAVING VIDEO':'87.3 FM   •   '+arenaMeta().name.toUpperCase());
 hudText('replayWho',names+'   •   '+detail);
 hudText('replaySkip',save?'Cancel':again?'Results ›':'Skip ›');
 clearInput();show('replay');audio?.cancelDialogue?.();audio?.highlight?.();
 audio?.nightFx?.('camera',.51);
 if(career.signal?.tuned)audio?.dialogue?.('night-pa7');
 $('replaySkip').focus?.({preventScroll:true});return true;
}
if(Night){
 $('watchWreck').onclick=()=>playWinner(won?'win':'loss',true);
 $('saveWreck').onclick=()=>playWinner(won?'win':'loss',true,true);
}
function replayView(r){
 // Most objects never change. Only doors and objects that actually broke
 // need a replay copy and an individual timestamp, across all clips.
 r.changes=[];
 const props=state.props.map(p=>{
  if(!p.broken||!Number.isFinite(p.brokenAt))return p;
  const copy={...p};r.changes.push(copy);return copy;
 });
 return {...state,props,air:state.air?{...state.air}:undefined,cars:r.cars,events:[]};
}
function endFinale(which){
 archiveWinner(true);
 if(state.night&&tactical){result(which);return;}
 if(playWinner(which))return;
 if(!knock||!canReplay()||state.time-knock.at>1||tape.length<20||tape[0].time>knock.at-.5){result(which);return;}
 const {target,by,kind,at}=knock;
 finale=null;
 replay={which,target,hit:at,now:Math.max(tape[0].time,at-1.5),to:Math.min(tape[tape.length-1].time,at+.5),rang:false,ready:last+800,
  cars:state.cars.map(c=>({...c})),...placeLens(target,by,at)};
 replay.view=replayView(replay);
 hudText('replayProgress','REPLAY');hudText('replaySkip','Skip ›');
 hudText('replayWho',carLabel(by)+' ✕ '+carLabel(target)+' · '+(by<0&&kind==='ram'?'TRAM':blowNames[kind]||(kind||'shot').toUpperCase()));
 clearInput();show('replay');audio?.effect('rewind');
}
// Find a low roadside spot that can see the victim before and after the hit.
function frameAt(frames,t){let i=frames.length-1;while(i>0&&frames[i].time>t+1e-7)i--;return i;}
function placeLens(target,by,at,frames=tape){
 const spots=[at-1,at-.4,at,at+.4].map(t=>frames[frameAt(frames,t)].cars[target]),v=spots[2],rival=by>=0&&by!==target?frames[frameAt(frames,at)].cars[by]:null;
 const face=rival?Math.atan2(rival.y-v.y,rival.x-v.x):v.a,b=W.bounds(state);
 // A short barrel or control box close to a low camera can fill the
 // whole frame. Only ignore objects already destroyed at the impact.
 const walls=state.props.filter(p=>(!p.broken||p.brokenAt>at)&&
  Math.abs(p.x+p.w/2-v.x)<p.w/2+420&&Math.abs(p.y+p.h/2-v.y)<p.h/2+420);
 const hidden=(x,y,c)=>{
  for(let i=0;i<12;i++){
   const u=i/12,X=x+(c.x-x)*u,Y=y+(c.y-y)*u;
   if(walls.some(p=>X>p.x-10&&X<p.x+p.w+10&&Y>p.y-10&&Y<p.y+p.h+10))return 1;
  }
  return 0;
 };
 let best=null;
 for(const dist of [165,125,95])for(let i=0;i<16;i++){
  const angle=i*PI/8,x=v.x+Math.cos(angle)*dist,y=v.y+Math.sin(angle)*dist;
  const off=Math.abs(Math.atan2(Math.sin(angle-face),Math.cos(angle-face)));
  const outside=x<b.left+20||x>b.right-20||y<b.top+20||y>b.bottom-20?4:0;
  const blocked=spots.reduce((n,c,j)=>n+hidden(x,y,c)*(j===2?3:1),0);
  const score=outside+blocked+(rival?hidden(x,y,rival)*1.5:0)+Math.abs(off-1)*.35+(165-dist)*.004;
  if(!best||score<best.score)best={score,angle,dist,turn:Math.sin(angle-face)<0?-1:1,anchor:{x:v.x,y:v.y}};
 }
 return best;
}
function setReplaySegment(r,segment,index){
 r.frames=segment.frames;r.hit=segment.hit;r.now=segment.frames[0].time;r.to=segment.frames.at(-1).time;r.rang=false;r.segment=index;
 r.target=segment.target;r.by=segment.by;r.kind=segment.kind;
 Object.assign(r,placeLens(r.target,r.by,r.hit,r.frames));
 hudText('replaySkip','Results ›');
 const name=id=>id>0?window.LCRDrivers?.cast[state.cars[id]?.type]?.name.toUpperCase()||carLabel(id):carLabel(id);
 const credit=r.kind==='signature'?Airwaves.tricks[choice].name.toUpperCase():r.kind==='run'?'FINAL SECONDS':name(r.by)+' ✕ '+name(r.target)+' · '+(r.by<0&&r.kind==='ram'?'TRAM':blowNames[r.kind]||(r.kind||'shot').toUpperCase());
 hudText('replayWho',credit+' · '+(index+1)+' / '+r.segments.length);
 hudText('replayProgress','HIGHLIGHTS '+(index+1)+' / '+r.segments.length);
}
function stepReplay(dt){
 if(watching()){stepWatch(dt);return;}
 const r=replay,d=r.now-r.hit;
 if(r.winner&&r.hold!=null){
  r.hold-=dt;
  if(r.hold<=0)closeReplay(true);else dirty=true;
  return;
 }
 const edge=limit((Math.abs(d)-.047)/.39,0,1);
 const speed=.18+edge*edge*(3-2*edge)*(d<0?.87:.65);
 const feature=r.winner?.victims.length>1;
 const nightSpeed=.135+edge*edge*(3-2*edge)*(d<0?.87:feature?.36:.46);
 let rate=r.kind==='run'?.84:prefs.fx==='calm'?.53:r.winner?nightSpeed:speed;
 if(r.lead?.length&&prefs.fx!=='calm'){
  let gap=.22;
  for(const e of r.lead)gap=Math.min(gap,Math.abs(r.now-e.at));
  rate*=.57+.43*(gap/.22)**2;
 }
 r.now+=dt*rate;
 while(r.lead&&r.nextCue<r.lead.length&&r.now>=r.lead[r.nextCue].at){
  const cue=r.lead[r.nextCue++];
  if(cue.sound==='returnSeeker')audio?.effect?.(cue.sound);else audio?.nightFx?.(cue.sound,.61);
 }
 if(r.kind!=='run'&&!r.rang&&r.now>=r.hit){
  r.rang=true;
  if(r.winner?.sound)audio?.nightFx?.(r.winner.sound,.83);
  audio?.effect('wreck');audio?.effect('finish');
 }
 if(r.winner&&r.now>=r.to){r.now=r.to;r.hold=.57;dirty=true;return;}
 if(r.now>=r.to){if(r.segments&&r.segment+1<r.segments.length)setReplaySegment(r,r.segments[r.segment+1],r.segment+1);else closeReplay();}else dirty=true;
}
function closeReplay(complete=false){
 if(!replay)return;
 if(replay.live){closeWatch();return;}
 const {which,again,film,winner:featured}=replay;replay=null;
 if(featured)audio?.cancelDialogue?.();
 film?.stop(complete);
 if(again){show('ended');$(featured?'watchWreck':'again').focus({preventScroll:true});return;}
 result(which);
}
function replayAgain(){
 if(mode!=='ended'||tape.length<10||tactical||reduceMotion?.matches||state.sprint)return;
 const lastHit=knock&&knock.at>=tape[0].time&&(match.closed??state.time)-knock.at<=1?knock:null;
 const target=lastHit?.target??0,by=lastHit?.by??0,kind=lastHit?.kind||'run',at=lastHit?.at??tape.at(-1).time;
 const segments=moments.filter(m=>m.hit!==at||m.target!==target).sort((a,b)=>a.hit-b.hit).map(m=>({...m,frames:m.frames.map(savedFrame)}));
 const end=Math.max(tape[0].time,Math.min(tape.at(-1).time,at));
 const finish=tape.filter(f=>f.time>=end-1.5&&f.time<=end+.5).map(savedFrame);
 segments.push({target,by,kind,hit:end,frames:finish});
 replay={which:won?'win':'loss',again:true,ready:last+400,segments,cars:state.cars.map(c=>({...c}))};
 setReplaySegment(replay,segments[0],0);
 replay.view=replayView(replay);
 clearInput();show('replay');audio?.effect('rewind');
}
if($('watchReplay'))$('watchReplay').onclick=replayAgain;
// Out of the fight, but the fight goes on. The same match keeps running with
// nobody at your wheel, and the chase camera rides with whoever is left.
// Your score, records and the driver table closed when you went out.
const watching=()=>mode==='replay'&&!!replay?.live;
const inFight=c=>c.hp>0||!!c.backAt,fighters=()=>state.cars.filter(inFight);
const canWatch=()=>mode==='ended'&&!mp.active&&!won&&!!state.matchRules?.done&&!state.eventId&&!state.campaign&&!lesson&&!!window.LCR3D&&fighters().length>1;
// Sounds are heard from the seat you are in.
const ear=()=>watching()?state.cars[replay.id]:viewCar();
function watchFinish(){
 if(!canWatch())return;
 const by=state.cars[lastBlow?.by],p=state.cars[0];
 const near=fighters().sort((a,b)=>Number(!a.hp)-Number(!b.hp)||Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(b.x-p.x,b.y-p.y))[0];
 state.watching=true;delete state.crown;state.events.length=0;feed=[];acc=0;shake=0;
 replay={live:true,again:true,id:by?.id&&inFight(by)?by.id:near.id,ready:last+400,lost:0,over:0};
 hudAttr($('replay'),'data-live','true');hudAttr($('replay'),'data-night','false');
 if($('nightSlate'))$('nightSlate').hidden=true;if($('clipLine'))$('clipLine').hidden=true;
 hudText('replaySkip','Results ›');
 clearInput();show('replay');audio?.cancelDialogue?.();labelWatch();
}
function labelWatch(){
 const left=fighters(),c=state.cars[replay.id],alone=left.length<2;
 hudText('replayProgress',alone?'THAT’S IT':'LIVE   •   '+left.length+' LEFT');
 hudText('replayWho',alone?(left[0]?carLabel(left[0].id)+' IS THE LAST CAR RUNNING':'NOBODY MADE IT OUT'):
  carLabel(c.id)+(c.hp>0?'':c.backAt?'   •   COMING BACK':'   •   WRECKED'));
 const hint=$('watchHint');if(!hint)return;
 hint.hidden=alone;hudText('watchHint',touchMode()?'Tap for the next car':padHint.hidden?'← → or click for another car. Esc for results':'LB RB for another car. B for results');
}
function rideWith(step){
 const left=fighters();if(left.length<2)return;
 const at=left.findIndex(c=>c.id===replay.id);
 replay.id=left[at<0?0:(at+step+left.length)%left.length].id;replay.lost=0;
 audio?.effect?.('change');labelWatch();dirty=true;
}
// Rivals still make sparks, noise and headlines. Nothing here reaches the score.
function watchImpact(q){
 const c=state.cars[q.target];
 if(q.ko){
  const credited=q.credited&&q.by!==q.target&&q.by>=0;
  pushFeed((credited?carLabel(q.by)+' ✕ '+carLabel(q.target):carLabel(q.target)+' WRECKED')+' · '+(blowNames[blowKind(q)]||(q.kind||'shot').toUpperCase()),'ko',4.6);
  if(q.target===replay.id)replay.next=credited?q.by:null;
 }else if(c&&q.kind!=='ram'&&q.kind!=='burn'){
  const a=Math.atan2(q.dy,q.dx);
  flash('spark',c.x+Math.cos(a)*18,c.y+Math.sin(a)*18,13+(c.z||0),.23,'#ffe3a1');
 }
}
function stepWatch(dt){
 const r=replay;
 fastFrames=limit(fastFrames+(dt>0&&dt<.014?1:-2),0,8);acc+=dt;
 while(acc>=1/60){
  if((fastFrames>=4||motionFrames.has(state))&&acc<2/60)rememberMotion(state);
  W.step(state,{},1/60,watchImpact);acc-=1/60;
 }
 for(const k of state.events.splice(0)){
  eventFX(k);
  if(k.type==='respawn'){const c=state.cars[k.car];flash('shock',c.x,c.y,9+(c.z||0),.65,'#7dffd2',86);pushFeed(carLabel(k.car)+' IS BACK','ice',2);}
  if((k.type==='fire'||k.type.endsWith('Fire')||k.type==='remotePlant')&&state.cars[k.car])aimFlash(k);
  playEvent(k);
 }
 shake=0;fireSound();jetSound();worldSound();renderFeed();dirty=true;
 // Stay a moment with a wreck, then join whoever did it.
 if(!inFight(state.cars[r.id])){
  r.lost+=dt;
  if(r.lost>1.7&&fighters().length>1){
   const by=state.cars[r.next],p=state.cars[r.id];
   r.id=(by?.id&&inFight(by)?by:fighters().sort((a,b)=>Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(b.x-p.x,b.y-p.y))[0]).id;r.lost=0;
  }
 }
 if(fighters().length<2){
  const c=fighters()[0];
  if(!r.over){audio?.effect?.('finish');if(c&&r.id!==c.id&&inFight(state.cars[r.id]))r.id=c.id;}
  r.over+=dt;
  if(c&&r.over>1.4)r.id=c.id;
  if(r.over>4.2){closeWatch();return;}
 }
 labelWatch();
}
function drawWatch(delta){
 const view=motionFrames.has(state)?motionFrame(state,fastFrames>=4?limit(acc*60,0,1):1):state;
 window.LCR3D.draw(g,view,{w:pw,h:ph,dt:delta,guest:replay.id,mode:'replay',flashes,dash,calm:prefs.fx==='calm',reduce:!!reduceMotion?.matches});
}
function closeWatch(){
 const left=fighters();replay=null;feed=[];flashes=[];audio?.fire?.(0,0);
 hudAttr($('replay'),'data-live','false');if($('watchHint'))$('watchHint').hidden=true;
 if(left.length<2)$('endText').textContent=$('endText').textContent.replace(/( left\.)(?: .* was the last car running\.| Nobody made it out\.)?/,'$1 '+(left[0]?(state.cars[left[0].id].rivalName||state.cars[left[0].id].spec.name)+' was the last car running.':'Nobody made it out.'));
 show('ended');($('watchFinish')&&!$('watchFinish').hidden?$('watchFinish'):$('again')).focus({preventScroll:true});
}
if($('watchFinish'))$('watchFinish').onclick=watchFinish;
// Both the movie and a still use the same interpolation and break times.
// A still has its own view, so scrubbing never seeks the running movie.
function sampleReplay(r){
 const frames=r.frames||tape,i=frameAt(frames,r.now),a=frames[i],b=frames[i+1]||a,gap=Math.max(0,r.now-a.time),k=b===a?0:limit(gap/(b.time-a.time),0,1);
 for(const q of filmed)r.view[q]=a[q]&&(q==='shots'||q==='crumbs'?a[q].map(o=>({...o,
  x:o.x+(o.vx||0)*gap,y:o.y+(o.vy||0)*gap,z:q==='shots'?W.shotHeight(r.view,o,gap):o.z})):a[q]);
 // A scrub can move back before the warning or objective appeared.
 r.view.show=a.show;
 r.view.looseFrame=a.looseFrame??null;
 r.view.weather=a.weather;
 r.view.time=r.now;r.view.crown=a.crown;r.view.duel=a.duel;
 if(a.objectives)for(const key of ['race','broadcast','convoy','sprint'])r.view[key]=a.objectives[key];
 for(const p of r.changes)p.broken=r.now>=p.brokenAt;
 if(r.view.air?.bus){
  const air=r.view.air;air.collected=r.now>=air.takenAt;
  air.dim=state.mutators?.blackout?0:Signal.powerAt(air,r.now);
 }
 r.cars.forEach((c,j)=>{
  const from=a.cars[j],to=b.cars[j];
  for(const q of Object.keys(c))if(!(q in from))delete c[q];
  Object.assign(c,from);
  if(Math.hypot(to.x-from.x,to.y-from.y)>90)return;
  for(const q of ['x','y','z','roadZ'])c[q]=(from[q]||0)+((to[q]||0)-(from[q]||0))*k;
  c.a=from.a+Math.atan2(Math.sin(to.a-from.a),Math.cos(to.a-from.a))*k;
 });
 return a.flashes||reel.filter(e=>e.time<=r.now&&r.now-e.time<e.life);
}
// Keep the replay and its camera roll on the same car either side of the cut.
function replayApproach(r,now){
 if(!r.winner||prefs.fx==='calm'||r.hit-r.start<=1)return false;
 const cut=Number.isFinite(r.winner.returnedAt)?Math.min(r.hit-.24,r.winner.returnedAt+.16):r.hit-.58;
 return now<cut;
}
function drawReplay(delta){
 if(watching()){drawWatch(delta);return;}
 const r=replay,fx=sampleReplay(r);
 const v=r.cars[r.target],p=limit((r.now-r.hit+1.5)/2,0,1),calm=prefs.fx==='calm';
 const punch=calm||r.kind==='run'?0:Math.exp(-Math.pow((r.now-r.hit+.037)/.29,2));
 const wide=r.winner?.victims.length>1;
 const approach=replayApproach(r,r.now);
 const span=r.winner&&!calm?.79:calm?.12:.55;
 const angle=r.angle+r.turn*(p-.75)*span,dist=r.dist*(1.08-.2*p-.045*punch)*(wide?1.24:1);
 // The lens drifts with the victim but stays mostly planted, so the car sweeps by.
 let x=v.x*.55+r.anchor.x*.45+Math.cos(angle)*dist,y=v.y*.55+r.anchor.y*.45+Math.sin(angle)*dist;
 const focus=approach?r.cars[r.approach]:v,vz=focus.z||0;
 let tx=focus.x,ty=focus.y;
 if(approach){
  const heading=focus!==v?Math.atan2(v.y-focus.y,v.x-focus.x):Math.hypot(v.vx,v.vy)>36?Math.atan2(v.vy,v.vx):v.a;
  const ca=Math.cos(heading),sa=Math.sin(heading);
  x=focus.x-ca*141-sa*89*r.turn;
  y=focus.y-sa*141+ca*89*r.turn;
  const look=focus===v?0:Math.min(57,Math.hypot(v.x-tx,v.y-ty)*.32);
  tx+=ca*look;ty+=sa*look;
 }
 const ground=state.hills?.length?window.LCRArenas.terrainAt(state,x,y).z||0:0,z=Math.max(ground+22,vz+(approach?119:wide?67:24)+p*16);
 const dx=tx-x,dy=ty-y,away=Math.max(1,Math.hypot(dx,dy));
 window.LCR3D.draw(g,r.view,{w:pw,h:ph,dt:delta,calm,flashes:fx,mode:'replay',
  lens:{a:Math.atan2(dy,dx),x,y,z,back:away,tx,ty,deck:focus.deck,pitch:Math.atan2(z-vz-13,away),zoom:(pw<ph?.95:1.18)*(1+.09*punch)}});
 if(r.winner){
  const progress=limit((r.now-r.start)/Math.max(.001,r.to-r.start),0,1);
  $('clipLine').style.setProperty('--progress',progress*100+'%');
  r.film?.frame($('road'),cv,progress,last);
 }
}
if($('replay'))$('replay').onclick=()=>{if(mode==='replay'&&last>=replay.ready)watching()?rideWith(1):closeReplay();};
if($('replayPhoto'))$('replayPhoto').onclick=e=>{e?.stopPropagation?.();if(mode==='replay')togglePhoto(true);};
if($('replaySkip'))$('replaySkip').onclick=e=>{e?.stopPropagation?.();if(mode==='replay'&&last>=replay.ready)closeReplay();};
// Alt and Enter is the usual way to fill the screen on a computer. Nothing
// else on the page should hear that Enter.
window.addEventListener('keydown',e=>{
 if(!e.altKey||e.key!=='Enter'||e.repeat)return;
 e.preventDefault();e.stopImmediatePropagation?.();toggleFill();
},true);
window.addEventListener('keydown',e=>{
 const key=keyOf(e);
 if(mode==='map'&&e.target&&e.target===$('routeCode')){
  e.stopImmediatePropagation?.();
  if(key==='enter'){$('routeImport').click();e.preventDefault();}
  if(key==='escape'){$('mapClose').focus();e.preventDefault();}
  return;
 }
 if(archive?.open){
  e.stopImmediatePropagation?.();
  if(key==='escape'||key.startsWith('arrow'))e.preventDefault();
  if(!e.repeat)archive.key(key);
  return;
 }
 if(archive&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
  if((key==='b'||key==='d')&&mode==='garage'&&!looksOpen){
   e.preventDefault();e.stopImmediatePropagation?.();if(!e.repeat)archive.show(key==='d'?2:0);return;
  }
  if(mode==='map'&&key==='c'&&state.night?.sites){
   e.preventDefault();e.stopImmediatePropagation?.();if(!e.repeat)toggleCollapse();return;
  }
  if((mode==='map'&&key==='b'||mode==='playing'&&key==='n')&&state.air?.bus){
   e.preventDefault();e.stopImmediatePropagation?.();if(!e.repeat)toggleBus();return;
  }
 }
 if(mode!=='replay'||e.ctrlKey||e.metaKey||e.altKey||e.key==='Tab')return;
 // The fight only just ended, so a fire key still being tapped must not skip.
 e.preventDefault();e.stopImmediatePropagation?.();
 if(watching()){
  if(e.repeat||last<replay.ready)return;
  if(key==='escape'||key==='enter')closeWatch();
  else if(key==='arrowleft'||key==='a')rideWith(-1);
  else if(key==='arrowright'||key==='d'||key===' ')rideWith(1);
  return;
 }
 if(key==='o'&&canTakePhoto()||key==='enter'&&e.target===$('replayPhoto')){if(!e.repeat)togglePhoto(true);return;}
 if(!e.repeat&&last>=replay.ready)closeReplay();
});
function playEvent(e){
 if(!audio?.enabled)return;
 if(e.type==='airdrop'){audio.effect('airdrop');return;}
 if(e.type==='special'){
  const car=state.cars[e.car];
  // The other specials already emit their own event alongside the generic one.
  if(car?.type>=4&&car.type!==9)return;
  const name=window.LCRAudio.specials?.[car?.type];
  if(name&&!(car.type===1&&car.alt<=1))e={...e,type:name};
 }
 if(e.type==='fareCharge'){
  if(e.car===viewCarId()&&viewCar().fareCharge>=1)audio.effect('charged');
  return;
 }
 if(e.type==='crossingBrake'){
  if(e.car===viewCarId()||e.target===viewCarId())audio.effect('scrape');
  return;
 }
 // Gunfire can already have hit a wall by the time this frame is mixed.
 // Breaker and rear-fired specials have their own launch event.
 if(e.type==='fire'&&e.gun==='breaker'||e.type==='rearFire'&&e.gun&&e.gun!=='standard'&&e.gun!=='weapon')return;
 if((e.type==='fire'||e.type==='rearFire')&&(e.gun==='weapon'||!e.gun&&state.shots.some(q=>q.owner===e.car&&q.power&&q.life>1.35)))e={...e,type:'bank'};
 const vid=viewCarId();
 if(e.car===vid&&e.type!=='bankHit'){audio.effect(e.type==='transfer'||e.type==='beam'?'launch':e.type==='spray'?'boost':e.type);return;}
 const p=ear(),dx=e.x-p.x,dy=e.y-p.y,d=Math.max(1,Math.hypot(dx,dy));
 if(e.car!==undefined&&!window.LCRAudio.specials?.includes(e.type)&&!['fareRush','tiltRebound','crossingGuard','fire','rearFire','bank','bankHit','remotePlant','remoteDet','bowled','beamed','twisted','wreck','blast','ram','seekerFire','scatterFire','napalmFire','mortarFire','railFire','emp','afterburn','riptide','crossfire','freezeFire','freezeHit','shield','returnSeeker','breaker','land','slag','lightning','jetblast','bossMark','bossStoke','bossRage','bossBroken','furnace','tide','shatter'].includes(e.type))return;
 const pan=(dy*Math.cos(p.a)-dx*Math.sin(p.a))/d;
 // Explosions carry much further than gunfire, but arrive quiet and dull.
 const far=d/(window.LCRAudio.reach?.[e.type]||790),near=Math.max(0,1-far);
 const volume=(e.type==='wreck'?.95:e.type==='fire'?.5:e.car===vid?1:.7)*(window.LCRAudio.reach?.[e.type]?near*near:near);
 const cue=e.type==='showStart'&&state.show?.kind?state.show.kind:e.type;
 if(volume>.035)audio.effect(cue,pan*.83,volume,Math.min(1,far));
}
// Light the muzzle that just fired.
function aimFlash(k){
 const c=state.cars[k.car];
 c.visualFire=state.time+.065;
 c.visualGun=k.gun||(k.type==='remotePlant'?'remote':k.type==='fire'?'standard':k.type.slice(0,-4));
 c.visualRear=k.type==='rearFire'||!!k.rear;
}
// The nearest taxiing jet, or the one coming in to land.
function jetSound(){
 if(!audio?.enabled||!audio.turbine||state.arena!=='airport')return;
 const p=ear();let best=0,side=0,power=0;
 const add=(q,force,range)=>{
  const dx=q.x-p.x,dy=q.y-p.y,d=Math.hypot(dx,dy,q.z||0),k=Math.max(0,1-d/range),v=k*k*(.45+.55*force);
  if(v>best){best=v;power=force;side=(dy*Math.cos(p.a)-dx*Math.sin(p.a))/Math.max(90,d);}
 };
 for(const h of state.hazards||[])if(h.kind==='jet')add(h,h.power||0,1500);
 if(state.show?.kind==='landing'&&state.show.on)add(state.show,.9,2200);
 audio.turbine(best,side*.8,power);
}
// How much fire is burning around the player, and on which side.
function fireSound(){
 if(!audio?.enabled||!audio.fire)return;
 const p=ear(),fx=Math.cos(p.a),fy=Math.sin(p.a);let level=0,side=0;
 const add=(q,size)=>{
  const dx=q.x-p.x,dy=q.y-p.y,d=Math.hypot(dx,dy),k=Math.max(0,1-d/520),v=size*k*k;
  level+=v;side+=v*(dy*fx-dx*fy)/Math.max(60,d);
 };
 for(const f of state.fires||[])add(f,Math.min(1,f.life));
 for(const c of state.cars)if(c.hp<=0)add(c,.8);else if(c.burning>0)add(c,.6);
 audio.fire(level,level?side/level*.8:0);
}
// Start the rush just before two cars pass. Relative speed keeps a
// drafting pair quiet, and the closest point gives the side you hear.
function passSound(s,p){
 for(const r of s.cars){
  if(r===p||r.id===p.id||!r.hp||r.cloak>0)continue;
  const x=r.x-p.x,y=r.y-p.y;if(x*x+y*y>180**2)continue;
  const u=r.vx-p.vx,v=r.vy-p.vy,v2=u*u+v*v;if(v2<190**2)continue;
  const t=-(x*u+y*v)/v2;if(t<0||t>.15)continue;
  const dx=x+t*u,dy=y+t*v,d=Math.hypot(dx,dy);
  if(d<35||d>125||(window.LCRArenas?.apart?.(s,p,r)??0)>35||W.coverBetween(s,p,r))continue;
  const pan=(dy*Math.cos(p.a)-dx*Math.sin(p.a))/d;
  audio.effect('whoosh',pan*.9,(1-d/170)*Math.min(1,Math.sqrt(v2)/430),d/240);
  nextWhoosh=s.time+.7;return;
 }
}
// Continuous wind, rain, surf, insects and hum, plus flocks and distant calls.
function worldSound(){
 if(!audio?.enabled||!state)return;
 const p=ear(),arenaId=state.arena||'mall',venueIdx=Math.max(0,W.ARENAS.findIndex(a=>a.id===arenaMeta().id));
 const hour=window.LCRSky?window.LCRSky.hour(state):0;
 const mood=window.LCRSky?.mood?.(venueIdx,hour);
 const wx=window.LCRSky?.weather?.(state,venueIdx)||state.weather||{};
 const air=window.LCRWild?.wind?.(state,wx,prefs.fx==='calm')||{k:.6};
 const sheltered=state.full&&window.LCRArenas?.sheltered?.(state,p.x,p.y,(p.z||0)+12)?1:0;
 const sunny=!!mood?.day;
 const wind=state.full?Math.min(1,air.k/1.8):.22;
 const rain=Math.min(1,Math.max(wx.rain||0,(wx.storm||0)*.85));
 const surf=arenaId==='pier'?Math.max(.18,Math.min(1,(p.y-200)/1200)):0;
 const surfPan=Math.cos(p.a)*.65;
 const night=!sunny&&rain<.25&&['suburbs','drivein','fossil'].includes(arenaId)?(state.full?.85:.4):0;
 const hum=arenaId==='ironworks'?.75:arenaId==='mall'?.45:0;
 audio.ambient?.({wind,rain,surf,surfPan,night,hum,shelter:sheltered});
 if(reduceMotion?.matches)return;
 const bursts=window.LCRWild?.scatters?.(state)||[];
 for(const {x,y,kind} of bursts){
  const dx=x-p.x,dy=y-p.y,d=Math.hypot(dx,dy);
  if(d<720){
   const pan=(dy*Math.cos(p.a)-dx*Math.sin(p.a))/Math.max(90,d);
   const att=(1-d/720)**2,far=d/720;
   audio.effect?.('wings',pan*.85,.58*att,far);
   const call=kind==='gull'?'gull':kind==='crow'?'crow':'bird';
   audio.effect?.(call,pan*.85,.44*att,far);
  }
 }
 if(state.full&&!sheltered&&rain<.35&&state.time>=nextWildCall){
  if(nextWildCall===0){nextWildCall=state.time+8+((state.time*7.3)%7);return;}
  nextWildCall=state.time+13+Math.random()*11;
  let call=null;
  if(arenaId==='pier'||arenaId==='airport')call=sunny?'gull':null;
  else if(arenaId==='fossil'||arenaId==='drivein'||arenaId==='suburbs')call=sunny?(Math.random()<.5?'hawk':'crow'):'crow';
  else if(arenaId==='ironworks')call=!sunny?'crow':null;
  if(call)audio.effect?.(call,(Math.random()*2-1)*.75,.22,.60);
 }
}
// How high the ground, or the car it happened to, stands at an event.
function footing(e){
 const c=state.cars[e.car];
 const near=c&&Math.hypot(c.x-e.x,c.y-e.y)<60;
 if(near&&(c.deck>=0||!window.LCRArenas?.rolling?.(state)))return c.z||0;
 const low=state.hills?.length?window.LCRArenas.terrainAt(state,e.x,e.y).z:0;
 return near?low+Math.max(0,(c.z||0)-(c.roadZ||0)):low;
}
function eventFX(e){
 const {x,y,type}=e,base=footing(e),vid=viewCarId(),vp=viewCar();
 if(type==='intercept'&&e.car===myCarId())pushFeed('INTERCEPT · ORDNANCE DESTROYED','win',1.6);
 if(type==='ram'){flash('spark',x,y,13+(state.cars[e.car]?.roadZ||0),.36,'#ffbe63');if(e.car===vid||Math.hypot(x-vp.x,y-vp.y)<260)addShake(.42);}
 if(type==='showStart')addShake(.55);
 if(type==='bankHit')flash('spark',x,y,13+(e.z||0),.28,W.gunColor('weapon'));
 if(type==='blast'&&e.gun)flash('shock',x,y,14+(e.z||0),.44,W.gunColor(e.gun),e.radius);
 if(type==='container'){
  const near=1-Math.hypot(x-vp.x,y-vp.y)/900,z=state.hills?.length?window.LCRArenas.terrainAt(state,x,y).z:0;
  flash('spark',x,y,8+z,.36,'#ffcf8a');if(near>0)addShake(.35+.6*near);
 }
 if(type==='bowled'||type==='beamed'||type==='twisted'){flash('spark',x,y,16+(state.cars[e.car]?.roadZ||0),.36,type==='beamed'?'#8affc9':'#ffd6ec');if(e.car===vid)addShake(.8);}
 if(type==='blast'&&e.ring){if(Math.hypot(x-vp.x,y-vp.y)<560)addShake(.5);}
 else if(type==='blast'){flash('blast',x,y,16+(e.z||0),.72,'#ff7f32');if(Math.hypot(x-vp.x,y-vp.y)<560)addShake(.72);}
 if(type==='landed')flash('dust',x,y,2+(state.hills?.length?window.LCRArenas.terrainAt(state,x,y).z:0),.65,'#ffb83e');
 if(type==='smash'||type==='route'||type==='cover'||type==='supply'||type==='backdrop')flash('break',x,y,21+(e.z??(state.hills?.length?window.LCRArenas.terrainAt(state,x,y).z:0)),.57,'#ffd78a');
 if(type==='wreck'){flash('wreck',x,y,18+(state.cars[e.car]?.z||0),.98,'#ff7738',0,e.car);if(e.car===vid||Math.hypot(x-vp.x,y-vp.y)<620)addShake(e.car===vid?1:.68);}
 if(type==='freezeHit')flash('collect',x,y,15+base,.46,'#79f3ff');
 if(type==='shield')flash('collect',x,y,14+base,.42,'#70f8ff');
 if(type==='returnSeeker')flash('spark',x,y,14+base,.30,'#85fff5');
 if(type==='shieldHit')flash('spark',x,y,14+base,.25,'#86f8ff');
 if(type==='breaker'&&e.car===vid)addShake(.32);
 if(type==='mortarFire'&&e.car===vid)addShake(.28);
 if(type==='railFire'&&e.car===vid)addShake(.36);
 if(type==='emp'){flash('collect',x,y,18+base,.58,'#64f6ff');if(Math.hypot(x-vp.x,y-vp.y)<360)addShake(.55);}
 if(type==='riptide'){flash('collect',x,y,15+base,.64,'#5fffe5');if(e.car===vid)addShake(.22);}
 if(type==='crossfire'){flash('blast',x,y,12+base,.32,'#ff762f');if(e.car===vid)addShake(.33);}
 if(type==='afterburn'){flash('blast',x,y,14+base,.42,'#ffae42');if(e.car===vid)addShake(.44);}
 if(type==='lightning'){flash('spark',x,y,24+(state.hills?.length?window.LCRArenas.terrainAt(state,x,y).z:0),.44,'#8ceeff');if(Math.hypot(x-vp.x,y-vp.y)<520)addShake(.5);}
 if(type==='nova')flash('shock',x,y,14+(vp.z||0),.6,'#7ff6ff',175);
 if(type==='furnace'){flash('shock',x,y,14+(state.cars[e.car]?.z||0),.75,'#ff7a1f',W.BOSSES.kiln.r);addShake(.6);}
 if(type==='tide'){flash('shock',x,y,14+(state.cars[e.car]?.z||0),.72,'#36f5e6',e.radius||W.BOSSES.tide.r);addShake(.6);}
 if(type==='shatter'){flash('shock',x,y,16+(state.cars[e.car]?.z||0),.55,'#9ff8ff',135);addShake(.45);}
 if(type==='bossRage'){flash('shock',x,y,14+(state.cars[e.car]?.z||0),.6,'#ff4058',130);addShake(.45);}
 if(type==='bossBroken')flash('collect',x,y,20+base,.6,'#9ff4ff');
 if(type==='livewire')flash('spark',x,y,18+(state.cars[1]?.roadZ||0),.4,'#ffe66b');
 if(type==='slag'&&Math.hypot(x-vp.x,y-vp.y)<420)addShake(.35);
 if(W.supplies[type])flash('collect',x,y,2+(state.cars[e.car]?.roadZ||0),.48,W.supplies[type].color);
 if(type==='land'||type==='launch'){
  flash('dust',x,y,1+base,.36,'#89e6f1');
  // Coming down off a crest: the harder it lands, the more it throws up.
  if(e.force>0){
   const c=state.cars[e.car],ca=Math.cos(c.a),sa=Math.sin(c.a);
   for(const side of [-1,1])flash('plume',x-ca*14-sa*17*side,y-sa*14+ca*17*side,2+base,.5+.3*e.force,'#c9b48e');
   if(e.force>.45)flash('spark',x+ca*20,y+sa*20,5+base,.34,'#ffc777');
   if(e.car===0)addShake(.2+.5*e.force);
  }
 }
 if(type==='charged')flash('collect',x,y,2+base,.48,'#55f8ff');
 if(type==='transfer')flash('collect',x,y,16+base,.64,'#c290ff');
}
// Only a credited wreck during live play counts. Settle the old score
// before nominating another driver, even if the finale keeps simulating.
function rememberWreck(q){
 if(state.cars[q.by]?.house||state.cars[q.target]?.house)return;
 if(!state.grudgeArena||finale||!q.credited||q.by===q.target||!state.cars[q.by]||!state.cars[q.target])return;
 // Each credited life counts in the ledger. Pay only once per rematch,
 // even if a rival returns twice. The last life alone sets the next grid.
 const point=Signal?.wreck(state,q);
 if(point)seriesPoint(point);
 const other=q.by===0?q.target:q.target===0?q.by:null;
 if(other){
  const type=state.cars[other].type,book=match.records??=recordBook();
  if(q.by===0){
   book[type].you++;
   if(other===state.rematch){
    book[type].settled++;match.collected=type;delete state.rematch;
    match.score+=400;
    pushFeed('SCORE SETTLED! +400 POINTS','gold',4.5);
    audio?.effect?.('payback');
   }
  }else{
   book[type].them++;
   if(!state.cars[0].backAt)match.eliminator=type;
  }
 }
 if(state.cars[q.target].backAt)return;
 if(state.vendetta&&q.target===0&&q.by===state.vendetta)match.payback=true;
 if(q.by===0&&q.target>0)(match.defeated??=new Set()).add(state.cars[q.target].type);
 if(q.by===0&&q.target>0){
  if(q.target===state.vendetta)match.settled=true;
  else match.challenger=q.target;
 }
}
function settleGrudge(){
 const id=state.grudgeArena;
 if(!id)return '';
 if(match.records)match.records.forEach((q,i)=>{
  const row=career.records[i];
  for(const key of ['you','them','settled'])row[key]=Math.min(999999,row[key]+q[key]);
 });
 if(match.eliminator!=null)career.rematches[id]=match.eliminator;
 else delete career.rematches[id];
 let note='';
 for(const type of match.defeated||[])career.defeats[type]=Math.min(99,career.defeats[type]+1);
 if(match.payback)career.defeats[state.cars[state.vendetta].type]=0;
 if(match.payback||match.settled){
  delete career.grudges[id];
  note=match.payback?carLabel(state.vendetta)+' got even.':'Grudge settled with '+carLabel(state.vendetta)+'.';
 }
 if(match.challenger){
  const c=state.cars[match.challenger];
  career.grudges[id]=c.type;
  note+=(note?' ':'')+carLabel(c.id)+' wants revenge.'+(career.defeats[c.type]>=2?' Watch for the red charge.':'');
 }
 return note;
}
function markImpact(q){
 if(finale&&state.matchRules)return;
 const me=myCarId(),vp=viewCar();
 const t=state.time,ram=q.kind==='ram';
 // Fire already has a continuous sound, flames and a status readout.
 // Keep scoring every tick without repeating the hit cue or camera kick.
 const burning=q.kind==='burn'&&!q.ko;
 const victim=state.cars[q.target];
 const gun=q.gun||(q.kind==='ricochet'?'weapon':q.kind),item=W.supplies[gun];
 const label=item?.field?item.label.toUpperCase():gun==='breaker'||gun==='freeze'?gun.toUpperCase():'';
 const cause=blowKind(q),color=cause==='returnSeeker'?'#87ffe9':label?W.gunColor(gun):null;
 if(!mp.active&&!state.sprint&&!finale&&!lesson&&!reduceMotion?.matches&&prefs.fx!=='calm'&&(q.by===me||q.target===me)&&(q.ko||q.kind==='breaker'||q.kind==='rail'||(ram&&q.amount>=18))){
  hitStop=Math.max(hitStop,q.ko?.055:.038);
 }
 if(victim&&!ram&&!q.ko&&!burning){
  const a=Math.atan2(q.dy,q.dx);
  flash('spark',victim.x+Math.cos(a)*18,victim.y+Math.sin(a)*18,13+(victim.z||0),.23,color||'#ffe3a1');
 }
 if(q.ko){
  if(victim&&vp&&Math.hypot(victim.x-vp.x,victim.y-vp.y)<430)audio?.signalFx?.('metal',.38);
  if(!mp.active){
   if(!finale)jury?.nominate(state,q);
   rememberWreck(q);
   // If the player goes down in the same moment, that is the hit to show.
   if(!finale&&(q.target===0||!(knock?.target===0)||state.time-knock.at>1))knock={target:q.target,by:q.by,kind:cause,at:state.time};
  }
  const kindLabel=blowNames[cause]||(cause||'shot').toUpperCase();
  const credited=q.credited&&q.by!==q.target&&q.by>=0;
  const wreck=credited?carLabel(q.by)+' ✕ '+carLabel(q.target):carLabel(q.target)+' WRECKED';
  pushFeed(wreck+' · '+kindLabel,credited&&q.by===me?'win':'ko',4.6);
  if(credited&&q.by===me){
   streak=state.time-lastKoTime<=6?streak+1:1;
   const bossBonus=victim?.boss?1000:0;
   match.score+=500*Math.min(3,streak)+bossBonus;
   if(victim?.boss){toast('BOSS DEFEATED!',2.6);audio?.effect('boss');audio?.voice?.('win');}
   else if(streak>=2){
    toast(streak>=3?'TRIPLE KILL!':'DOUBLE KILL!',2.1);
    audio?.effect('doubleKill');
    if(!mp.active)audio?.voice?.('double');
   }else{
    audio?.effect('ko');
    if(!mp.active&&(!state.air||!career.signal?.tuned))audio?.voice?.('wreck');
   }
   lastKoTime=state.time;
   if(!mp.active)preserveMoment(q.by,q.target,cause,state.time,victim);
  }
 }
 if(q.by===me&&q.target!==me&&q.credited){
  if(!mp.active&&!finale&&!state.explore&&MASTERY[choice]?.hit?.(q,state.cars[0]))match.mastery=(match.mastery||0)+1;
  match.dealt+=q.amount;match.kos+=Number(q.ko);match.rams+=Number(ram);
  if(ram)match.score+=150;
  if(q.kind==='ambush')match.score+=200;
  if(q.kind==='rearFire')match.score+=150;
  // Keep a wreck or a ram readable instead of immediately replacing it
  // with a less important confirmation from the next fixed step.
  if(!burning&&!mp.spectating){
   if(q.ko||!impact.out||t>=impact.out.until||!impact.out.ko&&(ram||impact.out.kind!=='ram'))
    impact.out={until:t+(q.ko?.49:ram?.37:.24),kind:q.kind,ko:q.ko,color};
   if(!ram)audio?.effect(q.ko?'finish':'hit');
  }
 }
 if(q.target===me)lastBlow={by:q.by,kind:cause,ko:q.ko};
 if(q.target===me&&q.by!==me){
  match.taken+=q.amount;
  if(burning||mp.spectating)return;
  addShake(ram?.62:.28);
  if(q.credited&&Math.hypot(q.dx,q.dy)>1e-5){
   const bearing=Math.atan2(q.dy,q.dx);
   impact.in={until:t+(label?.78:ram?.54:.45),kind:q.kind,bearing,label,color};
   const old=incomingSectors.find(v=>Math.abs(Math.atan2(Math.sin(v.bearing-bearing),Math.cos(v.bearing-bearing)))<.38);
   if(old)Object.assign(old,impact.in);else{incomingSectors.push({...impact.in});if(incomingSectors.length>4)incomingSectors.shift();}
  }
  if(!ram)audio?.effect('incoming');
 }
}
function matchRank(wonFlag){
 if(state.rush)return wonFlag?'S':state.wave===3?'A':state.wave===2?'B':'C';
 if(state.onslaught)return state.wave>=10?'S':state.wave>=7?'A':state.wave>=4?'B':'C';
 if(wonFlag&&match.score>=2500)return 'S';
 if(wonFlag&&match.score>=1600)return 'A';
 if(wonFlag||match.score>=900)return 'B';
 return 'C';
}
function matchCard(wonFlag=won){
 const d=Math.floor((state.matchRules?.finishedAt??state.time)+1e-6);
 $('recapTime').textContent=Math.floor(d/60)+':'+String(d%60).padStart(2,'0');
 $('recapDamage').textContent=String(Math.round(match.dealt));
 $('recapRams').textContent=String(match.rams);
 $('recapWrecks').textContent=String(match.kos);
 const r=state.race,q=state.convoy;
 hudText('recapScoreLabel',r?'Gates':q?'Delivered':'Score');
 hudText('recapScore',r?r.progress[0]+'/'+r.gates.length:q?Math.floor(q.progress)+'%':String(Math.round(match.score)));
 hudText('recapRankLabel',r?'Place':q?'Carrier HP':'Rank');
 hudText('recapRank',r?r.rank+'/'+state.cars.length:q?String(Math.ceil(q.carrierHP)):matchRank(wonFlag));
}
const cruiseButton=$('cruise');let cruise=false;
function setCruise(on){cruise=on;cruiseButton.setAttribute('aria-pressed',String(on));}
drivingButton(cruiseButton,()=>{if(mode==='playing'&&!holdUntil&&!mp.paused&&!mp.spectating)setCruise(!cruise);});
// A press and release can both arrive before the next simulation step.
let tapFire=false,tapSpecial=false,tapDrift=false;
function queueTap(action){
 if(mode!=='playing')return;
 if(action==='drift')tapDrift=true;
 if(action==='fire')tapFire=true;
 if(action==='special')tapSpecial=true;
}
function clearInput(){tapFire=tapSpecial=tapDrift=tapFreeze=tapShield=tapMine=tapHop=tapRear=false;analogSteer=0;if($('steerPad'))$('steerPad').style.setProperty('--steer','0');setCruise(false);keys.clear();pressed.clear();mouse.clear();held.clear();for(const b of touch.querySelectorAll('button'))b.classList.remove('active');}
const atlas=window.LCRAtlas;
function editRoute(slot=0){
 if(!Routes||mode!=='map'||!state.routeStart)return;
 const e=Routes.edit(state,routeBook,slot);
 atlas.clear(state);$('routeCode').value='';
 routeUI(e);
}
function routeUI(e,message=''){
 if(!e||!e.active)return;
 const n=e.points.length,ready=n===Routes.count;
 e.message=message;
 hudText('routeSlot',Routes.title(e)+' ⇄');
 hudText('routeCount',n+' of 6 gates');
 hudText('routeBest',e.route?.best?'Best '+Sprint.clock(e.route.best.splits.at(-1)):e.route?'Saved layout':'Empty slot');
 $('routeUndo').disabled=$('routeClear').disabled=!n;
 $('routeHere').disabled=ready;
 $('routeRace').disabled=$('routeCopy').disabled=!ready;
 hudText('routeRace',e.replace?'Replace & race':'Save & race');
 atlas.chart(state);
}
function routeAdd(x,y,deck){
 const e=state.editor;if(!e?.active||mode!=='map')return;
 const error=Routes.add(state,x,y,deck);
 if(!error)$('routeCode').value='';
 routeUI(e,error);
}
function routeSave(){
 const e=state.editor;
 if(!e?.active||mode!=='map'||e.points.length!==Routes.count)return;
 const code=Routes.encode(arenaMeta().id,e.points);
 if(e.route&&code!==e.route.code&&!e.replace){
  e.replace=true;routeUI(e,'This replaces '+Routes.title(e)+' and its best. Press again to confirm.');return;
 }
 const saved=routeBook.save(state,e);
 if(!saved)return routeUI(e,'Check that every gate is on a road.');
 startRoute(saved.route);
 if(!saved.stored)hudText('sprintTarget','Storage full. Copy the route code before leaving.');
}
function startRoute(route){
 round=0;bout=-1;runList=null;start(true,false,null,false,true,false,{route});
}
if(Routes&&$('mapMake')){
 $('mapMake').onclick=()=>{
  if(mode!=='map'||!state.routeStart)return;
  const e=state.editor;
  if(!e)return editRoute();
  e.active=!e.active;e.replace=false;
  if(e.active){atlas.clear(state);routeUI(e);}else atlas.chart(state);
 };
 $('routeHere').onclick=()=>{const p=state.cars[0];routeAdd(p.x,p.y,p.deck);};
 $('routeUndo').onclick=()=>{const e=state.editor;if(!e?.active)return;e.replace=false;e.points.pop();$('routeCode').value='';routeUI(e);};
 $('routeClear').onclick=()=>{const e=state.editor;if(!e?.active)return;e.replace=false;e.points=[];$('routeCode').value='';routeUI(e,'Draft cleared. The saved route is unchanged.');};
 $('routeSlot').onclick=()=>{
  const e=state.editor;if(!e?.active)return;
  const drafts=state.drafts??=[];
  drafts[e.slot]=e;
  const slot=(e.slot+1)%Routes.slots;
  if(!drafts[slot])return editRoute(slot);
  state.editor=drafts[slot];state.editor.replace=false;$('routeCode').value='';routeUI(state.editor);
 };
 $('routeRace').onclick=routeSave;
 $('routeImport').onclick=()=>{
  const e=state.editor;if(!e?.active)return;
  // A player can paste either a bare code or the shared finish summary.
  const raw=String($('routeCode').value).trim(),code=raw.startsWith('Last Car Running · ')?raw.split(' · ').at(-1):raw;
  const points=Routes.decode(state,e.start,code);
  if(!points)return routeUI(e,'Invalid for this arena. Check the code and the map.');
  e.points=points;e.replace=false;routeUI(e,'Preview loaded. Save & race keeps it in '+Routes.title(e)+'.');
 };
 $('routeCopy').onclick=async()=>{
  const e=state.editor;if(!e?.active||e.points.length!==Routes.count)return;
  const field=$('routeCode'),code=Routes.encode(arenaMeta().id,e.points);
  field.value=code;let copied=false;
  try{if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(code);copied=true;}}catch(_){}
  if(state.editor!==e||mode!=='map'||!e.active)return;
  if(!copied){field.focus();field.select?.();}
  routeUI(e,copied?'Route code copied.':'Copy the selected route code.');
 };
}
function toggleMap(){
 if(!atlas||!state.full||holdUntil)return;
 if(mode==='map'){
  show('playing');
  if(mp.active&&mp.paused)$('again')?.focus();
  else cv.focus();
  return;
 }
 if(mode!=='playing')return;
 skipIntro();clearInput();show('map');atlas.chart(state,viewCarId());$('mapClose').focus({preventScroll:true});
}
function toggleAttraction(){
 if(!atlas||state.sprint||state.race||state.editor?.active||!state.attraction||holdUntil||intro||mode!=='map'&&mode!=='playing')return;
 const q=atlas.attraction(state);
 if(mode==='map')atlas.chart(state,viewCarId());
 else toast(q?q.tip:'ROUTE CLEARED',3);
}
function toggleCollapse(){
 if(!atlas||mode!=='map'||!state.night?.sites)return;
 atlas.collapse(state);atlas.chart(state,viewCarId());
}
function toggleBus(){
 const a=state.air;if(!atlas||!a?.bus||a.collected||holdUntil||intro||!['map','playing'].includes(mode))return;
 const q=atlas.bus(state);
 if(mode==='map')atlas.chart(state,viewCarId());else toast(q?'BUS 13 PINNED  •  FOLLOW THE GOLD LINE':'ROUTE CLEARED',2);
}
function toggleHunt(){
 if(!atlas||!state.full||state.race||state.explore||holdUntil||intro||mode!=='map'&&mode!=='playing')return;
 const car=atlas.hunt(state,viewCarId());
 if(mode==='map')atlas.chart(state,viewCarId());
 else toast(car?'TRACKING: '+(car.rivalName||car.spec.name).toUpperCase():'TRACKING OFF',1.4);
}
function nextPin(step){
 if(state.sprint||state.race||state.editor?.active)return;
 const choices=Array.from($('mapKey').children).filter(q=>!q.disabled&&!q.hidden);
 if(!choices.length)return;
 const i=choices.findIndex(q=>q.getAttribute('aria-pressed')==='true');
 const btn=choices[(i<0?(step>0?0:choices.length-1):i+step+choices.length)%choices.length];
 btn.click();btn.focus({preventScroll:true});
}
if(atlas){
 $('openMap').onclick=$('mapClose').onclick=toggleMap;
 $('mapHunt').onclick=toggleHunt;
 if($('mapObjective'))$('mapObjective').onclick=()=>{atlas.pinObjective(state);atlas.chart(state,viewCarId());};
 if($('mapBus'))$('mapBus').onclick=toggleBus;
 if($('mapCollapse'))$('mapCollapse').onclick=toggleCollapse;
 $('mapRoute').onclick=toggleAttraction;
 $('mapClear').onclick=()=>{atlas.clear(state);atlas.chart(state,viewCarId());};
 for(const btn of $('mapKey').children)btn.onclick=()=>{atlas.choose(state,btn.dataset.kind,viewCarId());atlas.chart(state,viewCarId());};
 const chart=$('chart');
 let drag=null,moved=false;
 $('mapZoom').onclick=()=>{
  const v=atlas.view(state);v.zoom=!v.zoom;v.center=null;atlas.chart(state,viewCarId());
 };
 chart.onpointerdown=e=>{
  if(!e.isPrimary)return;
  moved=false;const v=atlas.view(state);
  if(!v.zoom)return;
  const r=chart.getBoundingClientRect();
  drag={x:e.clientX,y:e.clientY,u:(r.width/2-v.ox)/v.k,w:(r.height/2-v.oy)/v.k};
  chart.setPointerCapture(e.pointerId);
 };
 chart.onpointermove=e=>{
  if(!e.isPrimary||!drag)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(!moved&&Math.hypot(dx,dy)<5)return;
  const v=atlas.view(state);
  moved=true;v.center={x:drag.u-dx/v.k,y:drag.w-dy/v.k};atlas.chart(state,viewCarId());
 };
 chart.onpointerup=chart.onpointercancel=chart.onlostpointercapture=()=>{drag=null;};
 chart.onclick=e=>{
  if(moved||state.sprint||state.race){moved=false;return;}
  const b=$('chart').getBoundingClientRect();
  if(state.editor?.active){
   const v=atlas.view(state);
   return routeAdd((e.clientX-b.left-v.ox)/v.k,(e.clientY-b.top-v.oy)/v.k);
  }
  atlas.mark(state,e.clientX-b.left,e.clientY-b.top,viewCarId());atlas.chart(state,viewCarId());
 };
 window.addEventListener('keydown',e=>{
  if(e.repeat||e.ctrlKey||e.metaKey||e.altKey)return;
  const k=keyOf(e);
  if(k==='v')toggleAttraction();
  if(k==='h')toggleHunt();
  if(mode==='map'&&e.key.toLowerCase()==='o'&&!$('mapObjective')?.hidden)$('mapObjective')?.click();
  if(k==='m'&&state.full&&(mode==='playing'||mode==='map')){e.preventDefault();toggleMap();}
  if(mode==='map'&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();nextPin(e.key==='ArrowLeft'?-1:1);}
 });
}
function helpTab(which){
 for(const [id,panel] of [['helpTabControls','helpControls'],['helpTabKit','helpKit'],['helpTabModes','helpModes']]){
  if($(id))$(id).setAttribute('aria-pressed',String(panel===which));
  if($(panel))$(panel).hidden=panel!==which;
 }
}
for(const [id,panel] of [['helpTabControls','helpControls'],['helpTabKit','helpKit'],['helpTabModes','helpModes']]){
 if($(id))$(id).onclick=()=>helpTab(panel);
}
function toggleHelp(){
 if(mode==='help'){
  const dest=helpReturn;
  if(dest==='playing'&&!(mp.active&&mp.paused))lockHeldPad(activePad);
  show(dest);
  if(dest==='paused'||dest==='playing'&&mp.active&&mp.paused)$('pauseControls')?.focus();
  else if(dest==='playing')$('view').focus();
  else if(dest==='settings'){refreshSettings();aimOverlay(0);}
  else $('controls').focus();
  return;
 }
 helpReturn=mode;
 helpTab('helpControls');
 $('helpClose').textContent=(mode==='paused'||mode==='playing'&&mp.active&&mp.paused)?'Back to pause menu':mode==='playing'?'Resume match':mode==='garage'?'Back to garage':mode==='settings'?'Back to settings':mode==='perk'?'Back to upgrades':'Back to results';
 clearInput();show('help');$('helpClose').focus({preventScroll:true});$('help').scrollTop=0;
}
$('controls').setAttribute('aria-controls','help');$('controls').setAttribute('aria-expanded','false');
$('controls').onclick=toggleHelp;$('helpClose').onclick=toggleHelp;
// The next rumble from an arena event that is under way.
let nextQuake=0;
// A level waits behind a cover until its finished models have arrived, so the
// plain stand-ins never show. `holdUntil` is when it gives up on a stalled line.
let holdUntil=0;
// The line on the garage sign that started this match.
const billLine=()=>bout>=0?(runList===campaign?'campaign':'circuit'):state.eventId?state.eventId:state.sprint?.custom?'explore':state.fuse?'shortFuse':state.rush?'bossRush':state.daily?'dailyRun':state.onslaught?'onslaught':state.sprint?'sprint':state.explore?'explore':'start';
let bulbs=0;
function loadingSign(done,total){
 // Each batch of bulbs buzzes as it comes on. A new sign starts at none.
 if(done>bulbs)audio?.effect?.('signOn');bulbs=done;
 hudText('loadCount',done+' of '+total+' ready');
 // 73 bulbs, 17.09 apart along the arrow. Stop between two of them.
 $('loading').style.setProperty('--lit',String(Math.round(73*(done+1)/(total+1))*17.09-18));
}
function nameLoading(){
 if(mp.active){
  hudText('loadArena',arenaMeta().name);
  hudText('loadMode','Friends match');
  hudText('loadRule','Private room code derby.');
  loadingSign(0,state.full?4:3);
  return;
 }
 const line=$(lesson?'lesson':billLine()),name=line.firstElementChild?.textContent;
 hudText('loadArena',arenaMeta().name);
 hudText('loadMode',lesson?'Driving lesson':state.campaign?'Night Shift, chapter '+(bout+1)+' of '+campaign.length:state.night?'Wreck of the Night':bout>=0?name+', bout '+(bout+1)+' of '+activeRun().length:billLine()!=='start'&&name||'');
 const skyRule=W.Weather.ELEMENTS[state.element];
 hudText('loadRule',lesson?'Learn to drive, shoot and shield in about a minute.':skyRule?skyRule.rule:state.campaign&&state.full&&activeRun()[bout]?.time?'It is '+activeRun()[bout].time+'.':bout<0&&line.lastElementChild?.textContent||'');
 loadingSign(0,state.full?4:3);
}
const stillLoading=()=>!tactical&&!!window.LCR3D&&!!window.LCRRoad?.waiting?.(state,viewCarId());
// Two arenas have their own welcome. The rest share the referee's.
const greetings={suburbs:'hillcrest',airport:'redeye'};
function greet(){if(!state.vendetta&&!state.rematch)audio?.voice?.(state.rush||state.campaign&&state.boss?'warden':greetings[arenaMeta().id]||'start');}
// Keys held through the wait still count, but taps and cruise made at the cover do not.
function release(){holdUntil=0;setCruise(false);tapFire=tapSpecial=tapDrift=tapFreeze=tapShield=tapMine=tapHop=tapRear=false;
 if(mp.active&&mp.role==='guest'&&mp.gridWait)mp.session.sendLoaded();
 show(mode);greet();
}
if($('loadingSkip'))$('loadingSkip').onclick=()=>{if(holdUntil){release();$('view').focus();}};
function eventBoard(eventId){
 const stage=activeRun()[bout],id=arenaMeta().id,s=W.create(choice,id,stage?.chapter||'classic','full',0);
 s.skill=prefs.skill;s.eventId=eventId;applyLook(s);
 if(stage)s.campaign=true;
 if(eventId==='combatRace'||eventId==='rivalRace'){
  if(eventId==='rivalRace'){
   const rival=career.rematches[id]??career.grudges[id]??(id==='fossil'?1:s.cars[1].type);
   const type=rival===choice?(choice+1)%W.GARAGE.length:rival,spec=W.GARAGE[type];
   s.cars.length=2;Object.assign(s.cars[1],{type,spec,maxHp:spec.hp,hp:spec.hp,rivalName:window.LCRDrivers?.cast[type]?.name||spec.name});
  }
  Race.start(s,id,{reverse:!stage&&prefs.sprintDir==='reverse'});
 }else{
  W.setupMatch(s,6,0,false,stage?undefined:career.rivals);
  delete s.matchRules;
  Traffic.beginConvoy(s,id,{attack:eventId==='raid'});
 }
 if(skyOver(s,id))s.hour=skyOver(s,id);
 window.LCR3D?.prepare?.(s);return s;
}
function startEvent(id){
 if(!full||looksOpen||!eventNames[id]||!(id.endsWith('Race')?Race:Traffic))return;
 bout=-1;runList=null;round=0;start(false,false,null,false,false,false,{eventId:id});
}
for(const id of Object.keys(eventNames))if($(id))$(id).onclick=()=>{if(mode==='garage')startEvent(id);};
function start(explore=false,onslaught=false,daily=null,rush=false,sprint=false,fuse=false,options={}){
 // Driving alone means leaving the room, or the host could pull this run into a match.
 if(!mp.active&&(mp.session||mp.lobbyOpen)){mp.savedArena=null;leaveMpRoom();}
 if(looksOpen)toggleLooks(false);lesson=nextLesson;nextLesson=null;perkDue=0;won=false;finale=null;lastBlow=null;garageOrbit=0;orbitVel=0;
 const plan=daily?dailyPlan(daily):null;
 activeDaily=plan;
 if(plan){onslaught=true;explore=false;bout=-1;runList=null;}
 const eventId=options.eventId||stageEvent();
 labelArena();state=eventId?eventBoard(eventId):newBoard(true,explore===true&&full&&bout<0&&!onslaught,onslaught===true&&bout<0,fuse);acc=0;
 if(!sprint&&!fuse&&!lesson)W.stockArena(state);
 lastContact=0;
 if(!sprint&&!state.explore)state.assist=true;
 if(!state.explore&&!fuse){
  state.panels=!!Panels;
  if(Airwaves&&!plan)Airwaves.begin(state);
 }
 if(explore&&!sprint&&!lesson&&Routes){
  const {x,y,deck}=state.cars[0];state.routeStart={x,y,deck};
 }
 if(state.matchRules&&state.full&&!eventId){
  Traffic?.beginRadio(state,arenaMeta().id);
  if(bout<0&&!career.totalWrecks&&!career.bestScore)W.easeIn(state);
 }
 if(fuse)W.startFuse(state);
 else if(sprint)setupSprint(options.route);
 else if(rush)W.startRush(state);
 else if(plan){state.daily=plan.date;state.seed=plan.seed;}
 else if(!eventId&&!lesson&&!explore&&bout<0&&mutKeys.some(k=>prefs.mutators[k])){
  state.mutators={...prefs.mutators};
  if(state.mutators.heavy)for(const c of state.cars)c.hp=Math.max(1,Math.round(c.maxHp*.65));
  if(state.mutators.bumper)state.pickups=state.pickups.filter(q=>!W.supplies[q.kind]?.field);
 }
 if(state.full&&!eventId&&!lesson&&!sprint&&window.LCRShows)state.shows=window.LCRShows.setup(plan?plan.showSeed:Math.floor(Math.random()*4294967296),state.mutators);
 // The sky brings its own rule when the driver asked for that. The Daily, races,
 // records and story matches always play by the same rules for everybody.
 const plays=prefs.elements&&state.full&&bout<0&&!plan&&!sprint&&!fuse&&!rush&&!lesson&&!eventId&&!state.campaign;
 const skyRule=plays?W.Weather.ELEMENTS[state.element=W.Weather.element(arenaMeta().id,state.hour)]:null;
 nextQuake=boostHeld=nextWhoosh=nextLowArmor=nextWildCall=lastStorm=hitStop=0;thunderAt=-1;boosting=wasBoosting=false;
 if(state.onslaught){
  state.perkSeed=plan?plan.perkSeed:Math.floor(Math.random()*4294967296);
  // The bosses take turns. Any of them can open the run.
  const line=Object.keys(W.BOSSES),first=Math.floor(Math.random()*line.length);
  if(!rush)state.bossLine=plan?plan.bossLine:line.map((_,i)=>line[(first+i)%line.length]);
 }
 visited.clear();if(state.explore)visited.add(window.LCRArenas.district(state,state.cars[0].x,state.cars[0].y));
 intro=state.chapter&&!state.onslaught?6:0;
 if(state.rematch){
  const c=state.cars[state.rematch],d=window.LCRDrivers?.cast[c.type],r=career.records[c.type];
  intro=4;
  $('speaker').textContent='REMATCH • '+(d?.name||c.spec.name).toUpperCase();
  $('line').textContent='“'+(d?.rematch||taunts[c.type])+'”';
  $('tip').textContent='Wrecks  '+r.you+'–'+r.them+'  •  Wreck '+c.spec.name+' for +400.'+
   (state.vendetta&&state.vendetta!==c.id?' Watch for '+carLabel(state.vendetta)+' too.':'');
 }else if(state.vendetta){
  const rival=state.cars[state.vendetta];
  intro=3.6;
  $('speaker').textContent='GRUDGE MATCH: '+carLabel(rival.id);
  $('line').textContent=taunts[rival.type];
  $('tip').textContent='You wrecked them here. Watch for the orange ×.';
  if(rival.heat>=2){
   $('speaker').textContent+=', '+rival.heat+' DEFEATS';
   $('tip').textContent='Red underglow means a revenge charge. Dodge sideways when the warning appears.';
  }
 }else if(state.chapter){
  const story=chapters[state.chapter];
  $('tip').textContent=state.attraction&&!stageEvent()?state.attraction.title+'. '+state.attraction.tip+' '+(touchMode()?'Pin it on the map.':keyed('Press {route} to pin it.')):tips[state.chapter];
  $('speaker').textContent=(bout<0?'':(bout+1)+'/'+activeRun().length+'. ')+story.speaker;$('line').textContent=activeRun()[bout]?.line||story.line;
 }
 drivers?.start(state);
 audio?.cancelDialogue?.();
 const theme=sprint||state.race?'sprint':state.air?.tied?'deciding':state.air?.called?'callout':state.rematch||state.vendetta?'grudge':null;
 audio?.setArena?.(arenaMeta().id,theme);
 audio?.setBoss?.(rush||!!(state.campaign&&state.boss));
 restoreAudio();audio?.effect?.('signPress');
 fmRemaining=3;
 tell.textContent='';$('toast').textContent='';protectedUntil=0;toastUntil=0;match=blankMatch();impact={out:null,in:null};incomingSectors.length=0;flashes=[];clearTape();if(state.night)jury=Night.judge();feed=[];shake=0;lastKoTime=-99;streak=0;renderFeed();cx=state.cars[0].x;cy=state.cars[0].y;holdUntil=stillLoading()?last+60000:0;nameLoading();show('playing');clearInput();$('view').focus();if(lesson)openStep(0);else if(state.eventId)meetReady();
 else if(!intro&&!sprint&&!fuse)toast(rush?'BOSS RUSH. THE WARDEN':state.daily?'DAILY RUN. NORMAL RIVALS, FULL MAP':state.onslaught?'ONSLAUGHT. SURVIVE THE WAVES':state.explore?'FREE DRIVE. OPEN THE MAP TO MAKE A RUN':(state.matchRules?.rookie?'THREE LIVES. ':'')+'LAST CAR RUNNING WINS',2.8);
 if(skyRule){pushFeed(skyRule.name.toUpperCase()+' • '+skyRule.brief.slice(0,-1).toUpperCase(),'warn',9);if(!intro)toast(skyRule.call,3.4);}
 if(state.night)audio?.warmNight?.(['engine'+choice,'fx-camera','fx-head','fx-side','fx-wall','fx-glass','fx-'+arenaMeta().id,'vo-pa7']);
 if(!holdUntil)greet();
}
// Keep the course record separate from the car the driver chooses to race.
function courseBest(id,reverse){
 const r=career.sprints[id];
 return reverse?r?.rev:r?.splits?r:null;
}
function sprintPace(best){
 if(!best)return null;
 if(prefs.sprintGhost!=='car'||best.car===choice)return {car:best.car,end:best.splits.at(-1),splits:best.splits};
 const end=best.byCar?.[choice];
 return end?{car:choice,end,splits:best.carSplits?.[choice]}:null;
}
function refreshSprint(){
 for(const id of Object.keys(eventNames)){
  const el=$(id);if(!el)continue;
  el.hidden=!full||!(id.endsWith('Race')?Race:Traffic);
  const wins=career.meets.wins[id],race=id.endsWith('Race');
  const time=race&&career.meets.times[[W.ARENAS[arena].id,id,prefs.sprintDir].join('-')];
  const format=id==='combatRace'?'4 cars':race?'1 vs 1':'3 vs 3',unit=wins===1?' win':' wins';
  hudText(id+'Record',time?Sprint.clock(time):wins?(wins>99?'99+':wins)+unit:format);
  hudAttr(el,'title',eventNames[id]+(race?' • '+(prefs.sprintDir==='reverse'?'Reverse':'Forward'):'')+' • '+wins+unit+(time?' • Best '+Sprint.clock(time):''));
 }
 const b=$('sprint');
 if(!b)return;
 b.hidden=!full||!Sprint;
 if(b.hidden)return;
 const id=W.ARENAS[arena].id,reverse=prefs.sprintDir==='reverse',pace=sprintPace(courseBest(id,reverse));
 const best=pace?.end;
 hudText('sprintBest',(reverse?'Rev  ':'')+(best?Sprint.clock(best):'6 gates'));
 const info='Night Sprint · '+Sprint.courses[id].name+(reverse?' Reverse':'')+(best?' · '+Sprint.medal(id,best)+' · Best '+Sprint.clock(best):' · 6 gates');
 b.setAttribute('title',info+' · T');b.setAttribute('aria-label',info);
}
function startSprint(){
 if(!Sprint||!full||looksOpen||mode!=='garage'&&!((mode==='paused'||mode==='ended'||mode==='playing')&&state.sprint&&!holdUntil))return;
 if(state.sprint?.custom&&mode!=='garage')return startRoute(state.sprint.custom);
 round=0;start(true,false,null,false,true);
}
const sprintNav=new WeakMap();
const sprintGhostKey=(id,rev,car)=>'lcr-sprint-v1-'+id+(rev?'-rev':'')+(car===undefined?'':'-c'+car);
function setupSprint(route){
 if($('medalTimes'))$('medalTimes').hidden=!!route;
 if(route){
  const r=Sprint.start(state,arenaMeta().id,route.best,route.line,{custom:route});
  hudText('sprintVenue','Make your run • '+arenaMeta().name);
  hudText('sprintName',Routes.title(route));
  hudText('sprintTarget',r.best?(r.ghost?'Race the ghost. ':'Best time ')+Sprint.clock(r.best.splits.at(-1)):'Six gates. Set your first time.');
  hudText('sprintGo',touchMode()?'Hold Gas to start.':padHint.hidden?goKeys()+keyed(' to start, {shield} to restart.'):'Press RT to start.');
  return;
 }
 const id=arenaMeta().id,reverse=prefs.sprintDir==='reverse',record=courseBest(id,reverse),pace=sprintPace(record);
 let ghost=null;
 if(pace){
  const read=car=>{
   try{
    const data=JSON.parse(window.localStorage?.getItem(sprintGhostKey(id,reverse,car))||'null');
    return Sprint.readLine({car:pace.car,splits:[pace.end]},data);
   }catch(_){return null;}
  };
  ghost=pace.car===record.car?read()||read(pace.car):read(pace.car);
 }
 // The HUD and ghost follow the same car. Saving always compares against
 // the overall record, even if there is no recording for this car yet.
 const best=pace?.splits?(pace.car===record.car?record:pace):null;
 const r=Sprint.start(state,id,best,ghost,{reverse,hazards:prefs.sprintHazards});
 r.ghostEnd=pace?.end;r.ghostCar=pace?.car;
 hudText('sprintVenue','Night Sprint, '+arenaMeta().name+(r.hazards?' • Hazards on':''));
 hudText('sprintName',Sprint.courses[id].name+(reverse?' Reverse':''));
 for(const [i,key] of ['goldTime','silverTime','bronzeTime'].entries())hudText(key,Sprint.clock(r.targets[i]));
 hudText('sprintTarget',pace?Sprint.medal(id,pace.end)+' in '+W.GARAGE[pace.car].name+'. Each gate refills boost.':'Six gates. Each one refills boost.');
 const goal=pace?(r.ghost?'The pink ghost ran ':'Your best is ')+Sprint.clock(pace.end)+'. ':'';
 hudText('sprintGo',goal+(touchMode()||pw<=660?'Hold Gas to start.':padHint.hidden?goKeys()+keyed(' to start, {shield} to restart.'):'Press RT to start.'));
}
function sprintPause(){
 const r=state.sprint;
 return (r.custom?Routes.title(r.custom):Sprint.courses[r.id].name)+(r.reverse?' Reverse':'')+' · '+r.splits.length+' of '+r.gates.length+' gates · '+Sprint.clock(r.ticks)+'. Follow the gold arrows. Each gate refills boost. '+keyed('Press {shield} during play to restart.');
}
function sprintHud(r){
 const g=r.gate;if(!g)return;
 const p=state.cars[0],d=Math.round(Math.hypot(g.x-p.x,g.y-p.y)/10);
 // Throttle A* route lookup to 10 Hz instead of every rendered frame.
 let nav=sprintNav.get(r);
 if(!nav||nav.gate!==g||nav.deck!==p.deck||r.ticks-nav.tick>=6){
  nav={gate:g,deck:p.deck,tick:r.ticks,path:atlas?.navigate(state).path||[],approach:Sprint.approach(state,p,g),
   ramp:Sprint.missedRamp(state,p,g),delta:Sprint.paceGap(r,p)};
  sprintNav.set(r,nav);
 }
 const next=!nav.ramp&&nav.approach||nav.path.find(q=>Math.hypot(q.x-p.x,q.y-p.y)>58)||g;
 const a=Math.atan2(next.y-p.y,next.x-p.x)-p.a;
 const offset=Math.atan2(Math.sin(a),Math.cos(a));
 const turn=side=>side<0?'↰ LEFT':'↱ RIGHT';
 const flip=g.cue==='Turn';
 const cue=nav.ramp?(Math.abs(offset)>2.35?'↶ BACK TO RAMP':Math.abs(offset)>.34?turn(offset)+' TO RAMP':'↑ TAKE RAMP'):nav.approach?.stuck?'REVERSE. LINE UP':nav.approach&&!nav.approach.clear?
  (Math.abs(offset)>.18?turn(offset)+' TO CENTER':'RAM AT 50 MPH'):p.stuck>.85?'BACK UP. RETRY':Math.abs(offset)>2.35?'↶ TURN BACK':Math.abs(offset)>.77?turn(offset)+' NOW':
  (flip?'↶ U-TURN':g.turn?turn(g.turn):g.cue==='Finish'?'FINISH':'↑ AHEAD')+' '+(d<=23&&(g.turn||flip)?'NOW':d+'m');
 hudText('countLabel','GATE '+g.checkpoint+' OF '+r.gates.length);
 hudText('alive',Sprint.clock(r.ticks));
 const lights=$('gateLights'),lit=r.splits.length;
 if(lights&&lights.getAttribute('data-lit')!==String(lit)){
  hudAttr(lights,'data-lit',String(lit));
  for(let i=0;i<lights.children.length;i++)hudAttr(lights.children[i],'data-step',i<lit?'done':i===lit?'next':'waiting');
 }
 const rank=r.targets.findIndex(t=>r.ticks<=t);
 const pace=['GOLD','SILVER','BRONZE'][rank];
 hudText('medalPace',r.custom?Routes.title(r.custom):!r.ticks?'':pace?pace+' '+Math.ceil((r.targets[rank]-r.ticks)/60)+'s':'FINISH');
 if($('medalPace'))hudAttr($('medalPace'),'data-medal',pace||'');
 hudText('time',cue);
 hudAttr(headsEl,'data-turn',String(cue.endsWith('NOW')||cue.endsWith('BACK')));
 const deltaEl=$('sprintDelta');
 if(deltaEl){
  const n=r.splits.length;
  if(nav.delta!=null){
   deltaEl.hidden=false;
   hudText('sprintDelta','LIVE '+splitGap(nav.delta,0));
   hudAttr(deltaEl,'data-ahead',String(nav.delta<=0));
  }else if(r.best&&n>0&&r.ticks>0){
   // Hold the actual split at the gate or when the routes diverge.
   deltaEl.hidden=false;
   hudText('sprintDelta',splitGap(r.splits[n-1],r.best.splits[n-1]));
   hudAttr(deltaEl,'data-ahead',String(r.splits[n-1]<=r.best.splits[n-1]));
  }else if(r.best&&r.ticks>0){
   deltaEl.hidden=false;
   const target=r.best.splits[0];
   hudText('sprintDelta',r.ticks>target?'+'+((r.ticks-target)/60).toFixed(2)+'s':Sprint.clock(target-r.ticks)+' to G1');
   hudAttr(deltaEl,'data-ahead',String(r.ticks<=target));
  }else deltaEl.hidden=true;
 }
}
function splitGap(now,then){
 const delta=now-then;
 return delta?(delta<0?'−':'+')+(Math.abs(delta)/60).toFixed(2)+'s':'EVEN';
}
function checkpoint(){
 const r=state.sprint;
 if(!r.gate){finishSprint(r);return true;}
 const n=r.splits.length,ahead=!r.best||r.ticks<=r.best.splits[n-1];
 const split=r.best?splitGap(r.ticks,r.best.splits[n-1]):Sprint.clock(r.ticks);
 pushFeed('GATE '+n+': '+split,ahead?'mint':'coral',2.1);
 audio?.effect(ahead?'gateAhead':'gateBehind')||audio?.effect('boost');return false;
}
const splitRows=[];
if($('splits')&&Sprint){
 for(let i=0;i<6;i++){
  const row=document.createElement('li'),gate=document.createElement('small'),time=document.createElement('strong'),gap=document.createElement('span');
  gate.textContent=i===5?'Finish':'Gate '+(i+1);
  row.append(gate,time,gap);$('splits').append(row);splitRows.push({time,gap});
 }
}
// Offer the next unfinished course, then loop in garage order.
function nextCourse(){
 const n=W.ARENAS.length;
 for(let i=1;i<n;i++){
  const index=(arena+i)%n;
  if(!courseBest(W.ARENAS[index].id,prefs.sprintDir==='reverse'))return index;
 }
 return (arena+1)%n;
}
function finishCustom(r){
 const {record,last,stored}=routeBook.finish(state,r);
 hudText('endTag','MAKE YOUR RUN • '+arenaMeta().name.toUpperCase());
 hudText('endTitle',Sprint.clock(r.ticks));hudText('medalStamp',record?'Best':'Finish');
 hudAttr($('medalStamp'),'data-medal',record?'Gold':'Finished');
 hudText('endText',Routes.title(r.custom)+' in '+W.GARAGE[choice].name+'. '+(!last?'First finish.':record?'New best by '+((last-r.ticks)/60).toFixed(2)+'s.':'Best '+Sprint.clock(last)+'.'));
 for(const [i,t] of r.splits.entries()){
  const {time,gap}=splitRows[i],prev=r.best?.splits[i];
  time.textContent=Sprint.clock(t);
  gap.textContent=prev?splitGap(t,prev):((t-(r.splits[i-1]||0))/60).toFixed(2)+'s';
  gap.setAttribute('data-ahead',!prev||prev===t?'even':String(t<prev));
 }
 hudText('endNote',!stored?'Storage full. Copy the code to keep this route.':r.ticks>Sprint.limit?'Runs over three minutes keep splits only.':'Your custom records are separate from Night Sprint.');
 $('endNote').hidden=false;hudText('again','Race again');hudText('back','Garage');
 show('ended');clearInput();overlayAt=0;$('again').focus();if(record)audio?.effect?.('medalGold');
}
function finishSprint(r){
 if(r.custom)return finishCustom(r);
 const prev=courseBest(r.id,r.reverse),last=prev?.splits.at(-1),record=!last||r.ticks<last,had=earnedList();
 const byCar={...prev?.byCar},carSplits={...prev?.carSplits};
 // Backfill pre-car records before a different car takes the top spot.
 if(prev){byCar[prev.car]=last;carSplits[prev.car]=prev.splits;}
 const carRecord=!byCar[choice]||r.ticks<byCar[choice];
 if(carRecord){byCar[choice]=r.ticks;carSplits[choice]=r.splits;}
 let stored=true;
 if(record||carRecord){
  const nextRec={car:record?choice:prev.car,splits:record?r.splits:prev.splits,byCar,carSplits};
  const cur=career.sprints[r.id];
  career.sprints[r.id]=r.reverse?{...cur,rev:nextRec}:cur?.rev?{...nextRec,rev:cur.rev}:nextRec;
  stored=saveCareer();refreshCareer();
  if(stored&&r.ticks<=Sprint.limit){
   const payload=JSON.stringify({end:r.ticks,car:choice,line:r.line});
   const write=car=>{try{window.localStorage.setItem(sprintGhostKey(r.id,r.reverse,car),payload);}catch(_){}};
   if(record)write();
   if(carRecord)write(choice);
  }
 }
 const medal=Sprint.medal(r.id,r.ticks),target=Sprint.goals(r.id).reverse().find(t=>t<r.ticks);
 hudText('endTag','NIGHT SPRINT, '+Sprint.courses[r.id].name.toUpperCase()+(r.reverse?' REVERSE':''));
 hudText('endTitle',Sprint.clock(r.ticks));
 hudText('medalStamp',medal);
 if($('medalStamp'))hudAttr($('medalStamp'),'data-medal',medal);
 const carNote=!record&&carRecord?' · Car best':'';
 hudText('endText',W.GARAGE[choice].name+carNote+' · '+(!last?'First finish':record?'New best by '+((last-r.ticks)/60).toFixed(2)+'s':'Course best '+Sprint.clock(last)));
 for(const [i,t] of r.splits.entries()){
  const {time,gap}=splitRows[i];
  time.textContent=Sprint.clock(t);
  const previous=r.best?.splits[i];
  gap.textContent=previous?splitGap(t,previous):((t-(r.splits[i-1]||0))/60).toFixed(2)+'s';
  gap.setAttribute('data-ahead',!previous||t===previous?'even':String(t<previous));
 }
 const goal=target?Sprint.medal(r.id,target)+' at '+Sprint.clock(target)+'.':'';
 const progress=Object.keys(career.sprints).length;
 hudText('endNote',[r.best?prefs.sprintGhost==='car'?'Splits vs. this car’s best.':'Splits vs. previous best.':'Splits show each leg.',goal,unlockNote(had)||(progress<6?progress+'/6 courses for Afterimage glow.':''),stored?'':'Storage unavailable. This best lasts until you reload.'].filter(Boolean).join(' '));
 hudText('nextName',Sprint.courses[W.ARENAS[nextCourse()].id].name);
 $('endNote').hidden=false;hudText('again','Race again');hudText('back','Garage');
 show('ended');clearInput();overlayAt=0;$('again').focus();
 if(medal==='Gold'||record)audio?.effect?.('medalGold');
 else audio?.voice?.('win');
}
if($('sprint'))$('sprint').onclick=startSprint;
if($('restartSprint'))$('restartSprint').onclick=startSprint;
if($('nextSprint'))$('nextSprint').onclick=()=>{
 if(mode!=='ended'||!state.sprint)return;
 selectArena(nextCourse());startSprint();
};
function finishFuse(){
 const f=state.fuse;
 if(won){career.fuseWins++;saveCareer();refreshCareer();}
 hudText('endTag','SHORT FUSE, '+arenaMeta().name.toUpperCase());
 hudText('endTitle',won?'Out of the fire':'Time’s up');
 hudText('endText',won?'Last car running. You survived all three charges.':'You had the charge when it blew in round '+f.heat+'.');
 const closest=f.closest===null?'Hit another driver to pass the charge.':'Closest escape with '+f.closest.toFixed(2)+'s left.';
 hudText('endNote',f.passes+(f.passes===1?' pass. ':' passes. ')+closest);
 $('endNote').hidden=false;hudText('again','Play again');hudText('back','Garage');
 show('ended');clearInput();overlayAt=0;$('again').focus();
}
function meetReady(){
 const r=state.race,c=state.convoy;
 $('medalTimes').hidden=true;
 const opponents=r?(state.cars.length===2?'vs '+carLabel(1):'4 drivers'):'3 vs 3';
 hudText('sprintVenue',(state.campaign?'Chapter '+(bout+1)+' of '+campaign.length+' • ':'')+arenaMeta().name+' • '+opponents);
 hudText('sprintName',eventNames[state.eventId]+(r?.reverse?' • Reverse':''));
 hudText('sprintTarget',r?'First through six gates wins. Guns go live at gate one. Draft behind a fast car for boost.':
  c.attack?'Wreck the carrier or stall it for '+Math.ceil(c.clock)+'s. Clear escorts for double damage. Get a run-up to ram.':
  'Stay in the gold ring to halve damage. Watch the brake lights on turns. Clear raiders for speed.');
 hudText('sprintGo',touchMode()?'Hold Gas to start.':padHint.hidden?goKeys()+' to start.':'Press RT to start.');
}
function eventPause(){
 const r=state.race,c=state.convoy;
 if(r){
  const order=r.standings.map((id,i)=>(i+1)+'. '+carLabel(id)+' ('+r.progress[id]+'/6)').join('   ');
  return eventNames[state.eventId]+(r.reverse?' Reverse':'')+'. '+order+'. Wrecks earn boost. First through six gates wins.';
 }
 const team=state.cars.filter(q=>q.id&&W.allies(state,0,q.id)).map(q=>carLabel(q.id)).join(' and ');
 return (c.attack?'Break the escort to double damage. Wreck the carrier or run out its clock.':'Drive in the ring to speed up the carrier and halve damage.')+' Your teammates are '+team+'.';
}
function signatureResult(){
 const t=state.tricks;if(!t?.count)return '';
 career.signatures[choice]+=t.count;
 return t.last.name+' ×'+t.count+'.';
}
function finishEvent(){
 // A chapter keeps the story moving. Event wins and best times are for the
 // races and convoys picked from the sign.
 const stage=activeRun()[bout];
 const id=state.eventId,r=state.race,c=state.convoy,meets=career.meets,had=earnedList();
 if(won&&!stage)meets.wins[id]++;
 career.totalWrecks+=match.kos;
 career.mastery[choice]=Math.min(MASTERY[choice].goal,career.mastery[choice]+(match.mastery||0));
 const detail=signatureResult(),wins=meets.wins[id];
 let note=stage?'':wins+(wins===1?' win':' wins')+' in '+eventNames[id]+'.';
 if(r){
  const key=[r.id,id,r.reverse?'reverse':'forward'].join('-'),best=meets.times[key];
  const record=!stage&&won&&r.finishAt&&(!best||r.finishAt<best);
  if(record)meets.times[key]=r.finishAt;
  const time=r.winner===null?'':Sprint.clock(r.splits[r.winner].at(-1));
  const close=r.progress[r.standings[1]]===r.gates.length;
  hudText('endTitle',close?(won?'Won by a nose':'Photo finish'):won?'First over the line':r.winner===null?'Time’s up':'Beaten to the line');
  hudText('endText',r.winner===null?'Nobody finished. You cleared '+r.progress[0]+' gates.':won?time+' in '+W.GARAGE[choice].name+'.':carLabel(r.winner)+' won in '+time+'. You cleared '+r.progress[0]+' gates.');
  if(!stage&&meets.times[key])note=(record?'New best ':'Best ')+Sprint.clock(meets.times[key])+'. '+note;
 }else{
  hudText('endTitle',c.winner===0?'Cargo delivered':c.carrierHP<=0?'Carrier wrecked':'Convoy stopped');
  hudText('endText',(won?'Your team won. ':'Your team lost. ')+Math.floor(c.progress)+'% delivered. '+Math.ceil(c.carrierHP)+' armor left.');
 }
 const kept=stage&&markStory(stage),stored=saveCareer();refreshCareer();
 if(stage){
  if(won)hudText('endText',$('endText').textContent+' '+stage.clue);
  else hudText('endText',$('endText').textContent+' '+stage.loss);
  if(kept&&stored)note=kept;
 }
 hudText('endTag',(stage?'CAMPAIGN '+(bout+1)+'/'+campaign.length+' • ':'')+eventNames[id].toUpperCase()+(r?.reverse?' REVERSE':'')+' • '+arenaMeta().name.toUpperCase());
 hudText('endNote',[note,detail,unlockNote(had),stored?'':'Storage full. Progress lasts until reload.'].filter(Boolean).join(' '));
 $('endNote').hidden=!$('endNote').textContent;
 if(stage)runButtons(stage);
 else{hudText('again',r?'Race again':'Run it back');hudText('back','Garage');}
 matchCard(won);show('ended');clearInput();overlayAt=0;$('again').focus();
 if(won)audio?.voice?.('win');
}
// Move this car's bookmark on after a win. The last chapter clears it.
function markStory(stage){
 if(!won)return '';
 const next=campaign[campaign.indexOf(stage)+1];
 career.story[choice]=next?.chapter||null;
 return next?'Chapter '+(campaign.indexOf(next)+1)+' saved for '+W.GARAGE[choice].name+'.':'';
}
function runButtons(stage){
 const isCamp=runList===campaign,final=won&&!stage.next;
 $('again').textContent=final?(isCamp?'Finish campaign':'Finish circuit'):won?'Next · '+stage.next:'Retry '+(isCamp?'chapter ':'bout ')+(bout+1);
 $('back').textContent=final||isCamp?'Garage':'Leave circuit';
}
function result(which){
 finale=null;photoOn=false;won=which==='win';match.closed=state.time;audio?.setBoss?.(false);
 if(state.fuse)return finishFuse();
 if(state.eventId)return finishEvent();
 archiveWinner(true);
 const list=activeRun(),isCamp=runList===campaign;
 const stage=list[bout],draw=which==='draw',final=won&&stage&&!stage.next;
 if(won){
  match.score+=400+Math.round(state.cars[0].hp*3);
  if(state.mutators&&Object.values(state.mutators).some(Boolean))career.mutWins=(career.mutWins||0)+1;
  if(state.grudgeArena&&drivers){
   drivers.finish(choice);
   audio?.dialogue?.('win'+choice);
  }else if(state.campaign&&drivers)audio?.dialogue?.('win'+choice);
  else audio?.voice?.('win');
 }
 const rk=matchRank(won),had=earnedList(),signature=signatureResult();
 if(state.broadcast?.winner===0)career.meets.radio++;
 career.totalWrecks+=match.kos;
 if(state.matchRules)career.crowns+=state.matchRules.drivers[0].crowns;
 const m=MASTERY[choice],old=career.mastery[choice];
 career.mastery[choice]=Math.min(m.goal,old+(match.mastery||0));
 const progress=career.mastery[choice]>old&&career.mastery[choice]<m.goal?m.name+' mastery '+career.mastery[choice]+'/'+m.goal+'.':'';
 if(state.rush)career.rushBest=Math.max(career.rushBest,won?3:state.wave-1);
 // The first best score takes a wreck or a win. Jump points in a lost match
 // are nothing to beat, and they would end the gentle opening too soon.
 const bestWave=state.onslaught&&!state.rush&&state.wave>career.bestWave,bestScore=Math.round(match.score)>career.bestScore&&!!(career.bestScore||career.totalWrecks||won);
 if(bestWave)career.bestWave=state.wave;
 if(bestScore)career.bestScore=Math.round(match.score);
 if(state.daily){
  const prev=dailyBest(state.daily);
  if(!prev||state.wave>prev.wave||state.wave===prev.wave&&Math.round(match.score)>prev.score){
   const legacy=prev?prev.legacy:career.daily?.date===state.daily?career.daily:undefined;
   career.daily={date:state.daily,rules:dailyRules,wave:state.wave,score:Math.round(match.score),car:W.GARAGE[choice].name,legacy};
  }
 }
 const aId=arenaMeta().id,prevRk=career.arenaRanks[aId];
 if(!state.onslaught&&(!prevRk||'SABC'.indexOf(rk)<'SABC'.indexOf(prevRk)))career.arenaRanks[aId]=rk;
 if(final&&isCamp&&!career.clearedCars.includes(choice))career.clearedCars.push(choice);
 const grudgeNote=settleGrudge();
 if(state.air){
  Signal.finish(state,career.signal,won,match.eliminator);
  if(state.air.collected&&!state.air.repeat&&Signal.total(career.signal)===6){
   audio?.setArena?.(arenaMeta().id,'laststop');
   if(career.signal.tuned&&!won)audio?.dialogue?.('air-dial8');
  }
 }
 if(state.matchRules?.rivals)career.rivals=state.matchRules.rivals;
 const kept=isCamp&&stage?markStory(stage):'',stored=saveCareer();refreshCareer();
 const label=isCamp?'CAMPAIGN ':'CIRCUIT ';
 $('endTag').textContent=(stage?label+(bout+1)+'/'+list.length+'  ·  ':'')+arenaMeta().name.toUpperCase()+' / RESULTS';
 $('endTitle').textContent=final?(isCamp?'Night Shift clear':'Circuit clear'):won?'Last Car Running':state.onslaught?'Wave '+state.wave:draw?'No Survivors':'Wrecked';
 const winCopy={
  mall:'Mall’s closed. You’re the only one driving out.',
  fossil:'The park is closed. You’re the only one driving out.',
  drivein:'The last reel runs silent. You own Dead Air.',
  ironworks:'The foundry cools. Ironworks belongs to you.',
  suburbs:'The ridge goes quiet. You rule Hillcrest Suburbs.',
  pier:'The midway falls silent. Blackwater Pier is yours.',
  airport:'The last flight is canceled. Redeye Airport is yours.'
 };
 const left=state.matchRules?.left??state.cars.filter(c=>c.hp>0||c.backAt).length;
 let text=won?(winCopy[aId]||'Last car running.'):
  draw?'Nobody made it out.':'You were eliminated with '+left+(left===1?' rival':' rivals')+' left.';
 if(stage&&won)text=!final?stage.clue||chapters[state.chapter]?.win||text:
  isCamp?endings[choice]:'Four arenas, four wins for '+W.GARAGE[choice].name+'.'+(window.LCRDrivers?' “'+window.LCRDrivers.cast[choice].win+'”':'');
 else if(state.onslaught)text='You cleared '+(state.wave-1)+(state.wave===2?' wave':' waves')+' before they stopped you. Your best run reached wave '+career.bestWave+'.'+(state.perks?' Upgrades: '+perkSummary()+'.':'');
 else if(state.chapter&&!draw)text=chapters[state.chapter][which]||text;
 if(state.matchRules?.returns)text+=' You used '+(state.matchRules.returns-state.cars[0].returns)+' of 2 respawns.';
 if(state.rush){
  $('endTag').textContent='BOSS RUSH, '+arenaMeta().name.toUpperCase();
  $('endTitle').textContent=won?'Boss Rush clear':'Run ended';
  text=won?'All three bosses down. You own the night.':(state.wave-1)+' of 3 defeated. '+W.BOSSES[state.cars[1].bossKind].name+' stopped you.';
  if(state.perks)text+=' Upgrades: '+perkSummary()+'.';
 }
 $('endText').textContent=text;
 const radioWin=state.broadcast?.winner;
 const radioNote=radioWin!=null?(radioWin===0?'You took 87.3 FM.':carLabel(radioWin)+' took 87.3 FM.'):'';
 const note=[stored?kept:kept&&'Storage is unavailable. Your place lasts until you reload.',grudgeNote,progress,signature,radioNote,bestWave?'★ New best wave.':'',bestScore?'★ New best score.':'',won&&state.matchRules?.rookie?'That was your first win, so you get one life from now on.':'',unlockNote(had),won||draw?'':lossNote()].filter(Boolean).join(' ');
 if($('endNote')){$('endNote').textContent=note;$('endNote').hidden=!note;}
 if(stage)runButtons(stage);
 else{$('again').textContent='Run it back';$('back').textContent='Garage';}
 matchCard(won);show('ended');clearInput();$('again').focus();
}
function returnToGarage(){
 if(mp.active||mp.session){leaveMpRoom();return;}
 audio?.cancelDialogue?.();drivers?.badge(choice);
 flashes=[];finale=null;photoOn=false;clearTape();audio?.setBoss?.(false);const taught=!!lesson;leaveLesson();
 const focus=taught&&$('lesson')?'lesson':billLine();
 activeDaily=null;holdUntil=0;bout=-1;runList=null;won=false;round=0;skipIntro();labelArena();refreshCareer();
 audio?.setArena?.(arenaMeta().id);state=newBoard();cx=770;cy=470;
 show('garage');refreshRival();clearInput();$('toast').textContent='';
 expandModes(extraIds.includes(focus));$(focus).focus();
 // The bulbs run round the arrow again as the sign comes back.
 audio?.effect?.('signOn');
}
function continueRun(){
 if(mp.active){if(mp.paused)pause();return;}
 if(mode==='paused')return pause();
 if(mode!=='ended')return;
 if(state.eventId&&bout<0){startEvent(state.eventId);return;}
 if(state.fuse){startFuse();return;}
 if(state.sprint){startSprint();return;}
 if(lesson){leaveLesson();start();return;}
 if(state.onslaught){start(false,true,state.daily,!!state.rush);return;}
 const list=activeRun();
 if(bout>=0&&won){
  if(!list[bout].next)return returnToGarage();
  bout++;round=0;
 }else if(full)round++;
 start();
}
function startCircuit(){if(mode==='garage'){runList=drawCircuit();bout=0;start();}}
// Starting over leaves the bookmark alone until chapter one is won again.
function startCampaign(over=false){if(mode==='garage'){runList=campaign;bout=over===true?0:storyAt();start();}}
// Photo mode has its own input and no simulation steps. The two canvases
// contain only the picture. Framing guides and buttons stay in the page.
let photoOn=false,photoOrbit=0,photoDrag=null,photoTilt=0,photoZoom=1,photoFrom='playing',photoClip=null,photoFocus=false;
function canTakePhoto(){
 if(mp.active||lesson||holdUntil)return false;
 if(mode==='garage')return looksOpen&&!mp.lobbyOpen&&!mp.session;
 if(mode==='replay')return !!replay&&!replay.live&&!replay.film;
 return (mode==='playing'||mode==='paused')&&!finale;
}
function seekPhoto(tick,instant){
 const r=photoClip;if(!r)return;
 r.tick=limit(Math.round(tick),0,r.ticks);
 // Snap the marked tick to its actual physics time, even after minutes of accumulated steps.
 // An opening shot can be between ticks, even a few milliseconds before a hit.
 r.now=instant!==undefined?limit(instant,r.start,r.end):
  r.tick===Math.round((r.anchor-r.start)*60)?r.anchor:r.tick===r.ticks?r.end:r.start+r.tick/60;
 if(photoFrom==='replay')r.target=replayApproach(replay,r.now)?replay.approach:replay.target;
 $('photoSeek').value=String(r.tick);
 const offset=r.now-r.anchor;
 const label=Math.abs(offset)<.009?'0.00s':(offset<0?'−':'+')+Math.abs(offset).toFixed(2)+'s';
 hudText('photoOffset',label);hudAttr($('photoSeek'),'aria-valuetext',label);
 dirty=true;
}
function openFilmstrip(){
 const movie=photoFrom==='replay'?replay:null,frames=movie?.frames||tape;
 const enabled=photoFrom!=='garage'&&frames.length>1&&!reduceMotion?.matches;
 if($('photoTime'))$('photoTime').hidden=!enabled;
 if(!enabled)return;
 const start=frames[0].time,end=movie?frames.at(-1).time:state.time;
 const r=photoClip={start,end,frames,ticks:Math.round((end-start)*60),anchor:movie?.hit??end,
  target:0,cars:state.cars.map(c=>({...c}))};
 r.view=replayView(r);
 $('photoSeek').max=String(r.ticks);
 hudText('photoMoment',movie&&movie.kind!=='run'?'Impact':movie?'End':'Now');
 seekPhoto(movie?(movie.now-start)*60:r.ticks,movie?.now);
}
if($('photoSeek'))$('photoSeek').oninput=()=>seekPhoto(Number($('photoSeek').value));
if($('photoMoment'))$('photoMoment').onclick=()=>{if(photoClip)seekPhoto((photoClip.anchor-photoClip.start)*60);};
function setPhotoZoom(z){
 photoZoom=limit(Math.round(z*10)/10,.7,1.6);dirty=true;
 hudText('photoScale',photoZoom.toFixed(1)+'×');
 $('photoIn').disabled=photoZoom>=1.6;$('photoOut').disabled=photoZoom<=.7;
}
function focusPhoto(on){
 photoFocus=on;dirty=true;
 if($('photoFocus'))hudAttr($('photoFocus'),'aria-pressed',String(on));
}
function resetPhoto(){photoOrbit=photoTilt=0;setPhotoZoom(1);focusPhoto(false);}
function orbitPhoto(dx,dy){
 photoOrbit+=dx;photoTilt=limit(photoTilt+dy,-25,68);dirty=true;
}
function togglePhoto(open=!photoOn){
 if(open){
  if(!canTakePhoto())return;
  photoFrom=mode;resetPhoto();openFilmstrip();
  const lens=!!window.LCRRoad?.quality?.()?.focus;
  if($('photoFocus'))$('photoFocus').hidden=!lens;
  if(photoFrom==='garage'){
   // Photograph the fitted car. A hovered sample is only a preview.
   tryLook(null);photoOrbit=garageOrbit;photoTilt=-10;focusPhoto(lens);
  }
  hudAttr($('photoGrid'),'aria-pressed','false');
  hudText('photoHint',padHint.hidden?photoClip?'Drag to orbit. Slide to rewind.':'Drag to orbit and tilt':photoClip?'Hold LB/RB to scrub. A saves. B returns.':'Left stick to orbit. D-pad to zoom. B to exit.');
  show('photo');cv.focus();
 }else if(photoOn){
  photoClip=null;
  if(photoFrom==='garage'){show('garage');$('looksPhoto').focus({preventScroll:true});}
  else if(photoFrom==='replay'){show('replay');$('replayPhoto').focus();}
  else if(photoFrom==='paused'){show('paused');$('photoMode').focus();}
  else{show('playing');cv.focus();}
 }
 photoDrag=null;clearInput();lockHeldPad(activePad);resize();
}
function savePhoto(){
 if(!photoOn)return;
 const shot=document.createElement('canvas'),road=$('road');
 try{
  // WebGL may discard the back buffer after presenting. Copy it in the
  // same turn as the repaint, without retaining it during regular play.
  draw(0,true);
  shot.width=cv.width;shot.height=cv.height;
  const ctx=shot.getContext('2d');
  if(road&&!road.hidden)ctx.drawImage(road,0,0,shot.width,shot.height);
  ctx.drawImage(cv,0,0);
  const link=document.createElement('a');
  link.download='Last-Car-Running-'+arenaMeta().id+'-'+W.GARAGE[photoClip?.view.cars[photoClip.target]?.type??choice].name.replaceAll(' ','-')+'.png';
  link.href=shot.toDataURL('image/png');
  if(link.href==='data:,')throw Error('Empty picture');
  link.click();hudText('photoHint','Photo ready. Check your downloads.');
 }catch(_){hudText('photoHint','Could not save the picture. Try a smaller window.');}
 finally{dirty=true;}
}
if($('looksPhoto'))$('looksPhoto').onclick=()=>togglePhoto(true);
if($('photoMode'))$('photoMode').onclick=()=>togglePhoto(true);
if($('photoTools')){
 $('photoIn').onclick=()=>setPhotoZoom(photoZoom+.1);
 $('photoOut').onclick=()=>setPhotoZoom(photoZoom-.1);
 $('photoGrid').onclick=()=>hudAttr($('photoGrid'),'aria-pressed',String($('photoGrid').getAttribute('aria-pressed')!=='true'));
 if($('photoFocus'))$('photoFocus').onclick=()=>focusPhoto(!photoFocus);
 $('photoReset').onclick=resetPhoto;
 $('photoSave').onclick=savePhoto;
 $('photoExit').onclick=()=>togglePhoto(false);
}
function matchFormat(){
 const q=state.matchRules;
 return q.count+' cars, '+(q.rookie?'one life each and three for you':(q.returns?'two respawns':'one life')+' each');
}
function pause(){if(photoOn){togglePhoto(false);return;}if(mode==='map'){toggleMap();return;}if(mode==='settings'){if(keysOpen)openKeys(false);else toggleSettings(false);return;}if(mode==='help'){toggleHelp();return;}if(mp.active&&!mp.ended&&mode==='playing'){mp.paused=!mp.paused;if(mp.paused){$('endTag').textContent=arenaMeta().name.toUpperCase()+' / PAUSE';$('endTitle').textContent='Pit Stop';$('endText').textContent='The match continues while this menu is open.';showLine();$('back').textContent='Leave room';$('again').textContent='Resume match';if($('standings'))$('standings').hidden=true;if($('runAgain'))$('runAgain').hidden=false;show('playing');clearInput();overlayAt=0;$('again').focus();}else{show('playing');lockHeldPad(activePad);$('view').focus();}dirty=true;return;}if(mode==='paused'){if(inventoryOpen){closeInventory();return;}lockHeldPad(activePad);show('playing');$('view').focus();return;}if(mode!=='playing')return;const isCamp=runList===campaign;$('endTag').textContent=arenaMeta().name.toUpperCase()+' / PAUSE';$('endTitle').textContent='Pit Stop';$('endText').textContent=state.eventId?eventPause():state.fuse?'Pass the charge by contact. You have unlimited boost while carrying it. Stay clear at zero.':state.sprint?sprintPause():lesson?'The lesson is paused. Leave any time and restart it from the garage.':state.explore?'You’ve visited '+visited.size+' of '+state.districts.length+' districts. Open the map to plan your next route.':state.rush?'Boss Rush · '+state.wave+' of 3 · '+W.BOSSES[state.cars[1].bossKind].name:bout<0?(state.matchRules?matchFormat()+'. Last one running wins.':'The match is paused.'):(isCamp?'Chapter '+(bout+1)+' of '+campaign.length+'. Leave now and you '+(storyAt()===bout?'start this chapter again.':'continue from chapter '+(storyAt()+1)+'.'):'Bout '+(bout+1)+' of '+activeRun().length+'. Returning to the garage ends this run.');if($('endNote')){$('endNote').hidden=!state.perks;if(state.perks)$('endNote').textContent='Upgrades: '+perkSummary();}$('back').textContent=bout<0||isCamp?'Garage':'Leave circuit';$('again').textContent=state.explore?'Keep driving':'Resume match';show('paused');clearInput();overlayAt=0;$('again').focus();}
$('start').onclick=()=>start();
const unlockNote=had=>{const now=earnedList().filter(n=>!had.includes(n));return now.length?'★ Unlocked: '+now.join(', ')+'.':'';};
// Onslaught pauses after each wave so the player can take one upgrade.
let perkDue=0,offer=[],perkAt=0,perkReady=0;
const perkSummary=()=>[...W.PERKS,...W.RARES].filter(p=>state.perks?.[p.id]).map(p=>p.name+(state.perks[p.id]>1?' ×'+state.perks[p.id]:'')).join(', ')||'none left';
function aimPerk(i){
 perkAt=(i+offer.length)%offer.length;
 for(let j=0;j<3;j++)if($('perk'+j))hudAttr($('perk'+j),'data-on',String(j===perkAt));
}
function openPerks(){
 perkDue=0;offer=W.perkOffer(state);clearInput();
 // A thumb or key still down from the fight must not choose for the player.
 perkReady=last+450;
 const next=W.BOSSES[W.bossForWave(state,state.wave+1)];
 hudText('perkTag',next?'NEXT UP   '+next.name.toUpperCase():'WAVE '+state.wave+' CLEARED');
 const rare=offer.some(p=>p.rare);
 hudText('perkTitle',rare?'Choose a rare upgrade':'Choose an upgrade');
 if($('perks'))hudAttr($('perks'),'data-rare',String(rare));
 if(rare)audio?.effect('rare');
 for(let j=0;j<3;j++){
  const p=offer[j],b=$('perk'+j);if(!b)continue;
  b.hidden=!p;if(!p)continue;
  const n=state.perks?.[p.id]||0;
  hudText('perkName'+j,p.name);hudText('perkDesc'+j,p.desc);
  hudAttr(b,'data-rare',String(!!p.rare));
  hudText('perkCount'+j,p.rare?'★ RARE':Number.isFinite(p.max)&&p.max>1?'Level '+(n+1)+' of '+p.max:'');
 }
 aimPerk(0);show('perk');$('perkList')?.focus();
}
function choosePerk(i){
 if(mode!=='perk'||last<perkReady||!offer[i]||!W.takePerk(state,offer[i].id))return;
 audio?.effect('charged');hud='';
 show('playing');cv.focus();toast('UPGRADE: '+offer[i].name.toUpperCase(),1.6);
}
for(let j=0;j<3;j++)if($('perk'+j)){$('perk'+j).onclick=()=>choosePerk(j);$('perk'+j).onpointerenter=()=>{if(offer[j])aimPerk(j);};}
window.addEventListener('keydown',e=>{
 if(mode!=='perk'||e.repeat||e.ctrlKey||e.metaKey||e.altKey)return;
 const k=e.key.toLowerCase(),back=['arrowleft','arrowup','a','w'].includes(k),on=['arrowright','arrowdown','d','s'].includes(k),number=Number(/^Digit([1-3])$/.exec(e.code||'')?.[1]||(/^[1-3]$/.test(k)?k:0)),slot=number>0;
 if(!back&&!on&&!slot&&k!=='enter'&&k!==' ')return;
 // Choosing resumes the fight. The same key press must not also swap a weapon
 // or fire, so the driving controls never see it.
 e.preventDefault();e.stopImmediatePropagation?.();
 if(back)aimPerk(perkAt-1);
 else if(on)aimPerk(perkAt+1);
 else choosePerk(slot?number-1:perkAt);
});
// The first drive: six short steps on the full mall map, with nothing to lose.
// Words come in threes: keyboard, touch, controller.
let lesson=null,nextLesson=null;
const LESSON=[
 {title:'Drive',say:['Hold {gas} to drive. Steer with {left} and {right}.','Tap Cruise to drive. Steer with ◀ and ▶.','Hold RT to drive. Steer with the left stick.'],
  part:q=>Math.min(1,q.far/450)*.6+Math.min(1,q.turned/.5)*.4},
 {title:'Boost',say:['Hold {boost} while you drive. The orange bar is your boost.','Hold Boost while you drive. The orange bar is your boost.','Hold B while you drive. The orange bar is your boost.'],
  part:q=>q.boosted/.8},
 {title:'Shoot',say:['Point the car at the glowing crate and hold {fire}.','Point the car at the glowing crate and hold Fire.','Point the car at the glowing crate and hold A.'],
  begin:()=>placeCrate(),part:q=>Number(!!q.crate?.broken)},
 {title:'Drift',say:['Get up to speed, then hold {drift} and steer. That charges a Breaker.','Get up to speed, then hold Drift and steer. That charges a Breaker.','Get up to speed, then hold X and steer. That charges a Breaker.'],
  begin:()=>{const c=state.cars[0];c.breaker=false;c.charge=0;},part:q=>q.charged?1:state.cars[0].charge||0},
 {title:'Breaker',say:['Press {fire}. A Breaker shot smashes straight through cover.','Tap Fire. A Breaker shot smashes straight through cover.','Press A. A Breaker shot smashes straight through cover.'],
  begin:()=>{state.cars[0].breaker=true;},part:q=>Number(!!q.breaker)},
 {title:'Shield',say:['You’re on fire! Press {shield} to raise Shield and put it out.','You’re on fire! Tap Shield to put it out.','You’re on fire! Press D-pad ↑ to raise Shield and put it out.'],
  begin:()=>{const c=state.cars[0];c.boost=100;c.energyCool=c.shieldCool=c.shield=0;},part:q=>Number(!!q.shield)}
];
function placeCrate(){
 const p=state.cars[0],b=W.bounds(state),clear=(x,y,r)=>!state.props.some(q=>!q.broken&&x>q.x-r&&x<q.x+q.w+r&&y>q.y-r&&y<q.y+q.h+r);
 if(p.deck>=0||p.flight)return;
 if(lesson.crate){const i=state.props.indexOf(lesson.crate);if(i>=0)state.props.splice(i,1);}
 lesson.crate=null;
 for(const turn of [0,.25,-.25,.5,-.5,.9,-.9,1.4,-1.4,2.1,-2.1,PI])for(const far of [290,220,360]){
  const dx=Math.cos(p.a+turn),dy=Math.sin(p.a+turn),x=p.x+dx*far,y=p.y+dy*far;
  if(x<b.left+80||x>b.right-80||y<b.top+80||y>b.bottom-80||!clear(x,y,40))continue;
  let open=true;for(let d=40;d<far&&open;d+=30)open=clear(p.x+dx*d,p.y+dy*d,14);
  // A pickup in the way would hide the crate.
  if(state.pickups.some(q=>{const u=(q.x-p.x)*dx+(q.y-p.y)*dy;return u>0&&u<far+90&&Math.abs((q.y-p.y)*dx-(q.x-p.x)*dy)<62;}))open=false;
  if(!open)continue;
  lesson.crate={x:x-18,y:y-18,w:36,h:36,kind:'crate',feature:'target',drop:'weapon',hp:14,broken:false};
  state.props.push(lesson.crate);return;
 }
}
function openStep(i){
 Object.assign(lesson,{step:i,far:0,turned:0,boosted:0,charged:false,breaker:false,shield:false,wait:0,lost:0});
 LESSON[i].begin?.();coach();
}
function coach(){
 const q=lesson,at=LESSON[q.step],way=!padHint.hidden?2:touchMode()?1:0;
 let text=q.wait?'Nice.':way?at.say[way]:keyed(at.say[0]);
 if(!q.wait&&at.title==='Shoot'){
  if(!q.crate)text='Drive to open ground and a crate will appear.';
  else{
   const p=state.cars[0],a=Math.atan2(q.crate.y+18-p.y,q.crate.x+18-p.x)-p.a,off=Math.atan2(Math.sin(a),Math.cos(a));
   if(Math.abs(off)>.7)text='The crate is '+(Math.abs(off)>2.3?'behind you':off>0?'to your right':'to your left')+'. Turn toward it.';
  }
 }
 hudText('coachStep','Step '+(q.step+1)+' of '+LESSON.length);hudText('coachTitle',at.title);hudText('coachText',text);
 const bar=$('coachBar');if(bar)bar.style.setProperty('--part',Math.round(100*(q.wait?1:limit(at.part(q),0,1)))+'%');
}
function teach(dt,actions,events){
 const q=lesson,p=state.cars[0],at=LESSON[q.step];
 for(const k of events)if(k.car===0){if(k.type==='charged')q.charged=true;if(k.type==='breaker')q.breaker=true;if(k.type==='shield')q.shield=true;}
 if(q.wait){
  if((q.wait-=dt)<=0){if(q.step+1<LESSON.length)openStep(q.step+1);else return finishLesson();}
  return coach();
 }
 q.far+=Math.hypot(p.vx,p.vy)*dt;
 if(Math.abs(actions.steer)>.3)q.turned+=dt;
 if(actions.boost&&actions.gas>0&&p.boost>2)q.boosted+=dt;
 if(at.title==='Shoot'){
  const c=q.crate;
  if(!c)placeCrate();
  else if(!c.broken&&Math.hypot(c.x-p.x,c.y-p.y)>700)placeCrate();
 }
 // The fire is only for show. Free Drive never costs armor.
 if(at.title==='Shield'&&!q.shield){p.burning=3;p.burnBy=0;p.boost=Math.max(p.boost,60);}
 if(at.part(q)>=1){q.wait=.9;audio?.effect('collect');}
 coach();
}
function startLesson(){
 if(mode!=='garage'||!window.LCRArenas)return;
 nextLesson={full,arena};full=true;arena=0;runList=null;start(true);
}
function leaveLesson(){
 if(!lesson)return;
 full=lesson.full;arena=lesson.arena;lesson=null;
 if($('coach'))$('coach').hidden=true;
}
function finishLesson(){
 const had=earnedList();career.lesson=true;saveCareer();refreshCareer();
 $('endTag').textContent='DRIVING LESSON / DONE';$('endTitle').textContent='Ready to Race';
 $('endText').textContent='Tap Shield when a Seeker warning turns green to send it back. Shield, Freeze, Mine, Hop and Rear-Fire spend boost. Grab lit rings for bigger weapons.';
 const note=unlockNote(had);if($('endNote')){$('endNote').textContent=note;$('endNote').hidden=!note;}
 $('again').textContent='Start a match';$('back').textContent='Garage';
 show('ended');$('recap').hidden=true;clearInput();$('again').focus();
}
if($('lesson')){$('lesson').hidden=!window.LCRArenas;$('lesson').onclick=startLesson;}
if($('coachSkip'))$('coachSkip').onclick=()=>{if(mode==='playing'&&lesson&&!lesson.wait){lesson.wait=.01;cv.focus();}};
function startFuse(){start(false,false,null,false,false,true);}
if($('shortFuse'))$('shortFuse').onclick=()=>{if(mode==='garage')startFuse();};
if($('bossRush'))$('bossRush').onclick=()=>{if(mode==='garage')start(false,true,null,true);};
if($('onslaught'))$('onslaught').onclick=()=>{if(mode==='garage')start(false,true);};
if($('dailyRun'))$('dailyRun').onclick=()=>{if(mode==='garage')start(false,true,dailyKey());};
if($('copySummary'))$('copySummary').onclick=async()=>{
 if(mode!=='ended'||$('copySummary').hidden)return;
 const run=state,status=$('copyStatus');
 let text;
 if(run.eventId){
  const r=run.race,q=run.convoy;
  const contribution=r?'Place '+r.rank+'/'+run.cars.length:Math.floor(q.ringTime[0])+'s in ring'+(q.attack?' • '+q.damageBy[0].toFixed(1)+' cargo damage':'');
  text=['Last Car Running',...(run.campaign?['Campaign chapter '+(bout+1)]:[]),eventNames[run.eventId]+(r?.reverse?' Reverse':''),arenaMeta().name,W.GARAGE[choice].name,$('endTitle').textContent,$('endText').textContent,contribution,match.kos+(match.kos===1?' wreck':' wrecks')].join(' · ');
 }else if(run.fuse){
  text=['Last Car Running','Short Fuse',arenaMeta().name,W.GARAGE[choice].name,won?'Winner':'Out in round '+run.fuse.heat,'Passes '+run.fuse.passes].join(' · ');
 }else if(run.sprint){
  const r=run.sprint;
  text=r.custom?['Last Car Running',arenaMeta().name,Routes.title(r.custom),Sprint.clock(r.ticks),r.custom.code].join(' · '):['Last Car Running','Night Sprint'+(r.reverse?' Reverse':'')+(r.hazards?' with hazards':''),arenaMeta().name,W.GARAGE[choice].name,Sprint.clock(r.ticks),Sprint.medal(r.id,r.ticks)].join(' · ');
 }else{
  const rk=matchRank(won);
  const tag=state.rush?'Boss Rush':state.daily?'Daily '+state.daily:state.onslaught?'Onslaught':'Single match';
  const prog=state.rush?(won?3:state.wave-1)+'/3 bosses':state.onslaught?'Wave '+state.wave+' ('+rk+')':'Rank '+rk;
  const rules=W.SKILLS[state.skill].label+' · '+(state.full?'Full':'Compact')+(state.matchRules?' · '+matchFormat():'');
  if(run.matchRules){
   const p=run.matchRules.drivers[0];
   text=['Last Car Running',...(run.campaign?['Campaign chapter '+(bout+1)]:[]),arenaMeta().name,W.GARAGE[choice].name,rules,prog,p.kos+' wrecks',Math.round(p.dealt)+' damage',p.crowns+' crowns',p.paybacks+' paybacks',Math.round(match.score)+' PTS'].join(' · ');
   if(run.night&&winner)text+=' · Wreck of the Night — '+winner.title+' ('+nameWreck(winner)+')';
   if(run.air){
    const cups=run.air.points.filter(q=>q.won).map(q=>window.LCRDrivers?.cast[q.type]?.name||W.GARAGE[q.type].name);
    if(cups.length)text+=' · Series won against '+cups.join(', ');
    if(run.air.collected&&!run.air.repeat)text+=' · Bus 13 tape '+Signal.total(career.signal)+'/6';
   }
  }else text=['Last Car Running',bout>=0?(runList===campaign?'Campaign':'Circuit'):tag,arenaMeta().name,W.GARAGE[choice].name,rules,prog,Math.round(match.score)+' PTS'].join(' · ');
 }
 if(run.broadcast?.points[0])text+=' · 87.3 FM '+run.broadcast.points[0]+' pts'+(run.broadcast.winner===0?' (won)':'');
 if(run.tricks?.count)text+=' · '+run.tricks.last.name+' ×'+run.tricks.count;
 let copied=false;
 try{if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(text);copied=true;}}catch(_){}
 if(mode!=='ended'||state!==run||!status)return;
 status.textContent=copied?'Summary copied.':text;
 status.hidden=false;
 status.scrollIntoView?.({block:'nearest'});
};
if($('explore'))$('explore').onclick=()=>{if(full&&mode==='garage')start(true);};
$('circuit').onclick=startCircuit;
if($('campaign'))$('campaign').onclick=()=>startCampaign();
if($('campaignOver'))$('campaignOver').onclick=()=>startCampaign(true);
$('again').onclick=continueRun;$('back').onclick=returnToGarage;$('pause').onclick=pause;
// Inventory is updated with the rest of the HUD, only when the loadout changes.
const inventoryKeys=W.rack;
const inventoryToggle=$('inventoryToggle'),inventoryPanel=$('inventoryPanel'),rearView=$('rearView');
let mirrorAt=-1,mirrorState=null,mirrorContext=null,inventoryOpen=false;
const fusionPair=r=>W.supplies[r.gun].label+' + '+W.supplies[r.mix].label;
const fusionLabel=(c,r)=>r.label+' ×'+W.fusionAmmo(c,r);
function canPractice(){return state.explore&&!state.sprint&&!lesson&&!mp.active;}
const practiceButtons=['Ammo','Overdrive','Cloak','Juggernaut'].map(name=>{
 const button=$('practice'+name);
 if(button)button.onclick=()=>{
  if(!inventoryOpen||!canPractice())return;
  const c=myCar();
  if(name==='Ammo'){
   for(const key of W.rack.slice(1)){
    const item=W.supplies[key];c[item.field]=item.cap;
   }
  }else W.pickup(c,name.toLowerCase());
  audio?.effect('change');updateWeapon(c);
  aimOverlay(0);
 };
 return button;
});
const fusionButtons=W.FUSIONS.map(r=>{
 const b=document.createElement('button'),title=document.createElement('strong'),pair=document.createElement('span'),effect=document.createElement('small');
 b.type='button';b.hidden=true;b.dataset.fusion=r.id;b.style.setProperty('--mix',r.color);
 pair.textContent=fusionPair(r);effect.textContent=r.effect;
 b.append(title,pair,effect);$('fusionList')?.append(b);
 b.onclick=()=>selectLoadout(r.id);
 return b;
});
function closeInventory(){
 inventoryOpen=false;
 if(!inventoryPanel)return;
 inventoryPanel.hidden=true;
 inventoryToggle?.setAttribute('aria-expanded','false');
 if(mode==='paused')$('pauseLoadout')?.focus();
}
function toggleInventory(){
 if(mode!=='playing'&&mode!=='paused'||intro||gunsOff()||!inventoryPanel||myCar().seeker===undefined||mp.active&&(mp.paused||mp.spectating))return;
 const open=!inventoryOpen;
 inventoryOpen=open;
 inventoryPanel.hidden=!open;
 inventoryToggle?.setAttribute('aria-expanded',String(open));
 if(open){
  updateInventory(myCar());
  inventoryPanel.scrollTop=0;
  aimOverlay(0);
 }else if(mode==='playing')cv.focus();
 else $('pauseLoadout')?.focus();
 if(mode==='playing')syncPointer();
}
function selectSlot(i){selectLoadout(inventoryKeys[i]);}
function browseLoadout(step){
 // A pickup can insert a new pair before the one you're looking at.
 const list=overlayButtons(),focus=list.indexOf(document.activeElement);
 const at=focus<0?overlayAt:focus;
 if(step)aimOverlay(at+step);
 else list[at]?.click?.();
}
function selectLoadout(key){
 if(mode!=='playing'&&mode!=='paused'||intro||gunsOff()||!W.selectWeapon||mp.active&&(mp.paused||mp.spectating))return;
 const c=myCar();
 if(!key||!W.selectWeapon(c,key))return;
 const recipe=W.fusionFor(c);
 if(mp.active){mp.wantWeapon=key;mp.weaponRev++;}
 const label=(recipe||W.supplies[key])?.label.toUpperCase()||'STANDARD';
 if(mode==='playing')toast(c.breaker?'AFTER BREAKER: '+label:recipe?label+' · '+recipe.effect.toUpperCase():label+' EQUIPPED',recipe?1.5:.88);
 audio?.effect('change');
 closeInventory();
 updateWeapon(c);
 if(mode==='playing'){cv.focus();syncPointer();}
 else $('pauseLoadout')?.focus();
}
function updateInventory(c){
 if(!inventoryPanel||!inventoryOpen)return;
 const key=W.equipped(c),active=W.fusionFor(c);
 const practice=$('practiceKit');
 if(practice&&practice.hidden!==!canPractice())practice.hidden=!canPractice();
 let count=0;
 for(const [i,r] of W.FUSIONS.entries()){
  const b=fusionButtons[i],can=W.canFuse(c,r);
  if(b.hidden===can)b.hidden=!can;
  if(can){
   count++;
   const title=b.children[0],label=fusionLabel(c,r);
   if(title.textContent!==label)title.textContent=label;
   hudAttr(b,'aria-pressed',String(r===active));
  }
 }
 const group=$('fusionPanel');
 if(group&&group.hidden!==!count)group.hidden=!count;
 hudAttr($('fusionList'),'data-count',String(count));
 hudText('fusionHelp',!padHint.hidden?'D-pad to choose · A to arm · B to close':touchMode()?'Tap a pair to arm it':'[ ] to choose · Enter to arm · Esc to close');
 for(let i=0;i<inventoryKeys.length;i++){
  const slot=inventoryKeys[i],item=W.supplies[slot],selectable=isSlotSelectable(c,slot);
  const count=i===0?'∞':slot==='remote'&&!(c[item.field]>0)&&c.armedRemote?'ARMED':String(c[item.field]||0);
  const b=$('slot'+i),n=$('stock'+i);
  if(!b||!n)continue;
  if(b.disabled!==!selectable)b.disabled=!selectable;
  hudAttr(b,'aria-pressed',String(!active&&slot===key));
  if(n.textContent!==count)n.textContent=count;
 }
}
if(inventoryToggle)inventoryToggle.onclick=toggleInventory;
if($('pauseSettings'))$('pauseSettings').onclick=()=>toggleSettings(true);
if($('pauseControls'))$('pauseControls').onclick=toggleHelp;
if($('pauseLoadout'))$('pauseLoadout').onclick=toggleInventory;
for(let i=0;i<inventoryKeys.length;i++){
 const b=$('slot'+i);
 if(b){
  b.style?.setProperty('--slot',W.supplies[inventoryKeys[i]]?.color||'#e1e4ed');
  b.onclick=()=>selectSlot(i);
 }
}
window.addEventListener('keydown',e=>{
 if(roomInputFocused())return;
 if(photoOn&&photoClip&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
  if(e.key==='['||e.key===']'){e.preventDefault();seekPhoto(photoClip.tick+(e.key==='['?-1:1));return;}
  if(e.target===$('photoSeek')&&e.key.startsWith('Arrow'))return;
 }
 if(e.repeat&&!litSlider()||e.ctrlKey||e.metaKey||e.altKey)return;
 const kl=keyOf(e);
 if(photoOn){
  if(['escape','p','o'].includes(kl)){e.preventDefault();e.stopImmediatePropagation?.();togglePhoto(false);}
  else if(['a','d','w','s','arrowleft','arrowright','arrowup','arrowdown'].includes(kl)){e.preventDefault();keys.add(kl);}
  else if(['+','=','-'].includes(kl)){e.preventDefault();setPhotoZoom(photoZoom+(kl==='-'?-.1:.1));}
  return;
 }
 if(kl==='l'&&mode==='playing'&&!mp.paused){e.preventDefault();toggleBeams();return;}
 if(kl==='k'&&mode!=='settings'&&mode!=='help'){honkHorn();return;}
 if(kl==='o'&&canTakePhoto()){e.preventDefault();togglePhoto();return;}
 if(mode==='settings'){
  const bar=/^Arrow(Left|Right)$/.test(e.key)&&litSlider();
  if(bar){e.preventDefault();nudgeSlider(bar,e.key==='ArrowRight'?1:-1);return;}
  if(e.key==='ArrowUp'||e.key==='ArrowLeft'){e.preventDefault();aimOverlay(overlayAt-1);return;}
  if(e.key==='ArrowDown'||e.key==='ArrowRight'){e.preventDefault();aimOverlay(overlayAt+1);return;}
 }
 if(mode==='garage'&&mp.lobbyOpen){
  if(e.key==='Escape'){e.preventDefault();closeRoomPanel();}
  return;
 }
 if(mode==='garage'&&looksOpen&&kl.startsWith('arrow')){
  e.preventDefault();
  const step={arrowleft:-1,arrowright:1,arrowup:-3,arrowdown:3}[kl];
  if(document.activeElement===$('tab-'+lookKind)&&Math.abs(step)===1)changeCategory(step);
  else aimLook(lookButtons[lookAt]?.b===document.activeElement?lookAt+step:lookAt);
  return;
 }
 if(mode==='garage'&&looksOpen&&e.key==='Escape'){e.preventDefault();toggleLooks(false);return;}
 if(mode==='garage'&&e.key==='Escape'&&$('extraModes')&&!$('extraModes').hidden){e.preventDefault();$('moreModes').click();return;}
 if(mode==='garage'&&!looksOpen&&(e.key==='ArrowUp'||e.key==='ArrowDown')){e.preventDefault();aimMode(e.key==='ArrowUp'?-1:1);return;}
 if(mode==='garage'&&!looksOpen&&kl==='enter'){
  const lit=litMode();
  if(lit>=0||!document.activeElement||document.activeElement===document.body){
   e.preventDefault();e.stopImmediatePropagation?.();(modeButtons()[lit]||$('start')).click();return;
  }
 }
 if(mode==='garage'&&!looksOpen&&kl==='t'){startSprint();return;}
 if(mode!=='playing'&&mode!=='paused'||intro||mode==='playing'&&holdUntil)return;
 const browse=kl==='['||kl==='{'||kl===']'||kl==='}'||mode==='paused'&&kl.startsWith('arrow');
 if(inventoryOpen&&(kl==='enter'||browse)){
  e.preventDefault();e.stopImmediatePropagation?.();
  browseLoadout(kl==='enter'?0:['[','{','arrowleft','arrowup'].includes(kl)?-1:1);
  return;
 }
 // Shift is Boost, and it turns 3 into #. Go by the key's place on the top row.
 const k=kl,digit=Number(/^Digit([1-8])$/.exec(e.code||'')?.[1]||(/^[1-8]$/.test(k)?k:0));
 if(k==='i'){e.preventDefault();toggleInventory();}
 else if(digit&&(mode==='playing'||inventoryOpen)){e.preventDefault();selectSlot(digit-1);}
 else if(k==='escape'&&inventoryOpen){e.preventDefault();e.stopImmediatePropagation?.();closeInventory();}
});

// Render a small perspective view from behind the car. The mirror has its own
// low update rate and uses live footprints, roads and cars from the simulation.
function drawRearView(s,heading,vid=0){
 const p=s.cars?.[vid]||s.cars?.[0];
 if(heading===undefined)heading=p?.a;
 if(!rearView||rearView.hidden||!p)return;
 if(mirrorState===s&&s.time>=mirrorAt&&s.time-mirrorAt<.06)return;
 const canvas=$('rearCanvas');
 if(!canvas?.getContext)return;
 if(!mirrorContext)mirrorContext=canvas.getContext('2d');
 const m=mirrorContext;if(!m)return;
 mirrorAt=s.time;mirrorState=s;
 // The glass is always 224 by 78 here. A bigger dash gives it finer pixels.
 const fine=(canvas.width||224)/224;m.setTransform?.(fine,0,0,fine,0,0);
 // The mirror can also draw a plain board without the arena or sky modules.
 const {LCRSky:skies,LCRArenas:track,Wreck:sim}=globalThis;
 const physics=globalThis.LCRDynamics||sim?.Dynamics;
 const venue=Math.max(0,sim?.ARENAS?.findIndex(a=>a.id===(s.arena||'mall'))??0);
 const sky=skies?.mood(venue,skies.hour(s)),day=sky?.day,snow=sky?.snow,haze=skies?.weather(s,venue)?.fog||0;
 const F=Math.cos(heading),G=Math.sin(heading),eyeZ=(p.z??p.roadZ??0)+40,w=224,h=78,f=108,near=8,far=850/(1+haze);
 const local=(x,y,z)=>[(y-p.y)*F-(x-p.x)*G,-((x-p.x)*F+(y-p.y)*G),z];
 // Clip the near plane before projecting, including structures that cross it.
 function poly(points,color){
  const clipped=[];
  for(let i=0;i<points.length;i++){
   const a=points[i],b=points[(i+1)%points.length],ain=a[1]>=near,bin=b[1]>=near;
   if(ain)clipped.push(a);
   if(ain!==bin){const t=(near-a[1])/(b[1]-a[1]);clipped.push([a[0]+(b[0]-a[0])*t,near,a[2]+(b[2]-a[2])*t]);}
  }
  if(clipped.length<3)return;
  m.beginPath();
  for(let i=0;i<clipped.length;i++){
   const q=clipped[i],x=w/2+f*q[0]/q[1],y=h*.38+f*(eyeZ-q[2])/q[1];
   if(i)m.lineTo(x,y);else m.moveTo(x,y);
  }
  m.closePath();m.fillStyle=color;m.fill();
 }
 const grad=m.createLinearGradient?.(0,0,0,h);
 if(!grad)return;
 const park=s.arena==='fossil',mall=!s.arena||s.arena==='mall',iron=s.arena==='ironworks',sub=s.arena==='suburbs',pier=s.arena==='pier',air=s.arena==='airport';
 grad.addColorStop(0,day?'#4788c5':snow?'#484e73':sky?.ink?'#54446b':air?'#0b1024':pier?'#10172d':sub?'#0c1228':iron?'#241112':park?'#112842':mall?'#1b1637':'#4a1b31');
 grad.addColorStop(.38,day?'#fff8d6':snow?'#c9d5e2':sky?.ink|| (air?'#3a3560':pier?'#42516d':sub?'#2b334f':iron?'#8a3b20':park?'#749aaa':mall?'#925da5':'#e26b50'));
 grad.addColorStop(.4,day?'#b3afa3':snow?'#b4bccd':'#3b3942');grad.addColorStop(1,day?'#615c5c':'#191d2c');
 m.fillStyle=grad;m.fillRect(0,0,w,h);
 // Road strips are projected from the same paths as the main scene.
 const roadZ=(a,b)=>s.hills?.length&&track?.terrainAt?track.terrainAt(s,a,b).z:0;
 for(const r of s.roads||[]){
  for(let i=2;i<r.pts.length;i+=2){
   const x=r.pts[i-2],y=r.pts[i-1],xx=r.pts[i],yy=r.pts[i+1],dx=xx-x,dy=yy-y,len=Math.hypot(dx,dy);
   if(!len)continue;
   const nx=-dy/len*r.width/2,ny=dx/len*r.width/2;
   if(Math.hypot(x-p.x,y-p.y)>far+len&&Math.hypot(xx-p.x,yy-p.y)>far+len)continue;
   const q=(a,b)=>local(a,b,roadZ(a,b));
   poly([q(x+nx,y+ny),q(xx+nx,yy+ny),q(xx-nx,yy-ny),q(x-nx,y-ny)],day?'#88868c':snow?'#727787':'#3b3a49');
   for(const side of [-1,1]){
    const a=.95*side,b=.925*side;
    poly([q(x+a*nx,y+a*ny),q(xx+a*nx,yy+a*ny),q(xx+b*nx,yy+b*ny),q(x+b*nx,y+b*ny)],'#b18566');
   }
  }
 }
 const faces=[];
 const pane=(pts,color,bias=0)=>faces.push({pts,color,depth:pts.reduce((v,q)=>v+q[1],0)/pts.length-bias});
 // The ramps and deck use the same elevations as the road under the tires.
 for(const b of s.bridges||[]){
  if(!track?.elevation||Math.hypot(b.x-p.x,b.y-p.y)>far+b.reach+b.r)continue;
  const edge=(u,v,h=0)=>local(b.x+(b.vertical?v:u),b.y+(b.vertical?u:v),track.elevation(b,u)+h);
  const ends=[-b.reach,-b.half,b.half,b.reach];
  for(let i=1;i<ends.length;i++){
   const u=ends[i-1],v=ends[i];
   pane([edge(u,-b.r),edge(v,-b.r),edge(v,b.r),edge(u,b.r)],day?'#797782':'#47485a');
   for(const y of [-b.r,b.r])pane([edge(u,y),edge(v,y),edge(v,y,7),edge(u,y,7)],'#efb857',1);
  }
 }
 function box(x,y,bw,bh,z,angle,colors,base=0){
  const c=Math.cos(angle),s=Math.sin(angle);
  const at=(u,v,zz)=>local(x+u*c-v*s,y+u*s+v*c,zz);
  const corners=[at(-bw/2,-bh/2,base),at(bw/2,-bh/2,base),at(bw/2,bh/2,base),at(-bw/2,bh/2,base)];
  const top=[at(-bw/2,-bh/2,base+z),at(bw/2,-bh/2,base+z),at(bw/2,bh/2,base+z),at(-bw/2,bh/2,base+z)];
  for(let i=0;i<4;i++){
   const j=(i+1)%4,pts=[corners[i],corners[j],top[j],top[i]];
   faces.push({pts,depth:(corners[i][1]+corners[j][1])/2,color:colors[i%2]});
  }
  faces.push({pts:top,depth:top.reduce((v,q)=>v+q[1],0)/4,color:colors[2]});
 }
 for(const q of s.props||[]){
  if(q.broken)continue;
  const x=q.x+q.w/2,y=q.y+q.h/2,d=local(x,y,0)[1],r=Math.hypot(q.w,q.h)/2;
  if(d+r<near||d-r>far||Math.hypot(x-p.x,y-p.y)>far+r)continue;
  if(Math.abs(local(x,y,0)[0])>Math.max(0,d)*1.25+r*1.6+40)continue;
  const height=q.height||((q.kind==='crate'||q.kind==='gate')?24:Math.min(110,Math.max(28,Math.min(q.w,q.h)*.55)));
  box(x,y,q.w,q.h,height,0,q.feature==='barrel'||q.feature==='pump'?['#bf4332','#a12a29','#ffc543']:q.kind==='gate'?['#b76d50','#a65651','#edba88']:day?['#866550','#b08c64','#e2c18e']:['#312d45','#423d53','#655a70'],q.baseZ||0);
  if(q.style&&height>45&&q.style!=='ramp'&&d>near&&d<640){
   const u=x-Math.sign(x-p.x)*q.w/2,v=y-Math.sign(y-p.y)*q.h/2;
   const [x1,x2,y1,y2]=[x-q.w/2,x+q.w/2,y-q.h/2,y+q.h/2];
   const h=height*.87+(q.baseZ||0);
   for(const [a,b,c,e] of [[u,y1,u,y2],[x1,v,x2,v]]){
    const pts=[local(a,b,h),local(c,e,h),local(c,e,h+3),local(a,b,h+3)];
    faces.push({pts,depth:(pts[0][1]+pts[1][1])*.5-.2,color:mall?'#d88bd4':'#e7ab70'});
   }
  }
 }
 function ride(c,ghost=false){
  const q=local(c.x,c.y,0);if(q[1]<-40||q[1]>far||Math.abs(q[0])>q[1]*w/(2*f)+65)return;
  const t=ghost?s.sprint.ghostCar??s.sprint.best?.car??0:c.type;
  // Body size and livery follow the car in the main view. Keep the tiny
  // silhouette legible while its packed model is still loading.
  const z=c.z??c.roadZ??0,ca=Math.cos(c.a),sa=Math.sin(c.a);
  const [l,b]=physics?.dimensions?.(t)||[29,15],model=globalThis.LCRCars?.[t];
  const paint=ghost?'#ff459f88':c.paint||c.spec.color,van=t===2||t===10,truck=t===1||t===5,long=van||t===4||t===6;
  const roof=Math.min(37,model?.hi?.[2]||(van||truck?35:t===9?21:26)),belt=(model?.head?.[2]||13)+2;
  const nose=l*(van ? .72 : truck ? .6 : t===7 ? .13 : .44),tail=-l*(long ? .94 : truck ? .28 : .62);
  const front=nose-l*(van||truck ? .1 : .28),back=tail+l*(long||truck ? .05 : .19);
  const along=(p.x-c.x)*ca+(p.y-c.y)*sa,across=(p.y-c.y)*ca-(p.x-c.x)*sa;
  const dir=along>=0?1:-1,rim=across>=0?b:-b,end=dir*l;
  // Keep wheels and glass together when turned sideways to the mirror.
  const at=(u,v,h)=>local(c.x+u*ca-v*sa,c.y+u*sa+v*ca,z+h+u*(c.grade||0));
  const part=(pts,color)=>faces.push({pts,color:ghost&&color!==paint?'#ffc5eeaa':color,depth:q[1]});
  const band=(a,u,h,d,v,k,ink)=>part([at(a,-u,h),at(a,u,h),at(d,v,k),at(d,-v,k)],ink);
  const flank=(a,d,h,k,y,ink)=>part([at(a,y,h),at(d,y,h),at(d,y,k),at(a,y,k)],ink);
  const floor=(c.roadZ??z)-z,nearby=!ghost&&q[1]<405;
  if(!ghost)band(-l-2,b+2,floor,l+2,b+2,floor,'#120d2280');
  if(c.boosting)for(const v of [-b*.69,b*.69])part([at(-l,v-4,7),at(-l-23,v,7),at(-l,v+4,7)],'#67f2ff');
  if(Math.abs(across)>b){
   flank(-l,l,3,belt,rim,paint);
   if(nearby)flank(-l,l,3,belt,rim,'#23152c54');
   if(nearby)for(let j=0;j<2;j++){
    const axle=model?.axles?.[j]??l*(j ? .61 : -.63),r=model?.radius||6;
    const tire=(a,h)=>at(axle+a*r,rim,r*(1+h));
    part([tire(-1,-.4),tire(-.4,-1),tire(.4,-1),tire(1,-.4),tire(1,.4),tire(.4,1),tire(-.4,1),tire(-1,.4)],'#151525');
    flank(axle-r*.42,axle+r*.42,r*.56,r*1.44,rim,'#9294a0');
   }
  }
  band(-l,b,belt,l,b,belt,paint);
  if(Math.abs(along)>l){
   band(end,b*.93,3,end,b,belt,paint);
   if(nearby){
    band(end,b*.93,3,end,b,6,'#272234');
    band(end,b*.48,belt-8,end,b*.5,belt-3,dir>0?'#271f36':'#791f35');
    if(dir<0)band(end,b*.24,6,end,b*.24,10,'#ffe5a1');
    band(end,b,belt-1,end,b,belt,'#ffffff7a');
   }
   const broken=physics?.brokenLamps?.(c)??c.metal?.lamps??0;
   if(!ghost)for(const sign of [-1,1]){
    if(dir>0&&(broken&(sign<0?1:2)))continue;
    const v=sign*b*.69;
    if(dir>0&&!day&&nearby)part([at(l,v-4,belt-6),at(l,v+4,belt-6),at(l+24,v+8,1),at(l+24,v-8,1)],'#ffdc8136');
    part([at(end,v-3,belt-7),at(end,v+3,belt-7),at(end,v+3,belt-2),at(end,v-3,belt-2)],dir>0?'#fff2b0':'#ff956c');
   }
  }
  const sill=dir>0?nose:tail,cap=dir>0?front:back;
  if(Math.abs(across)>b*.76)part([at(tail,rim*.89,belt),at(nose,rim*.89,belt),at(front,rim*.76,roof),at(back,rim*.76,roof)],'#283f55');
  band(sill,b*.89,belt,cap,b*.76,roof,paint);
  band(sill,b*.8,belt+1,cap,b*.68,roof-2,dir>0?'#47708c':'#2b4660');
  if(nearby&&dir>0)band((sill+cap)/2,b*.73,(belt+roof)/2,cap,b*.68,roof-2,'#8abcc9');
  band(back,b*.76,roof,front,b*.76,roof,van&&!ghost?c.spec.accent:paint);
  if(t===8||t===10)band(cap,b*.4,roof-2,cap,b*.39,roof+1,'#ffcb41');
 }
 for(const c of s.cars)if(c.id!==vid&&c.hp>0&&!(c.cloak>0)&&!c.sunk)ride(c);
 if(s.sprint?.echo)ride(s.sprint.echo,true);
 // Sort the missile and its wake with the scenery so a wall still blocks the view.
 for(const b of s.shots||[]){
  if(b.life<=0)continue;
  const gun=sim?.shotGun(b);if(!gun||gun==='standard')continue;
  const z=(b.z||0)+13,[x,d]=local(b.x,b.y,z);if(d<near||d>far||Math.abs(x)>d*1.1)continue;
  const r=Math.max(3,d*(b.lock===vid?.037:.017)),t=Math.min(.083,sim.shotAge(b));
  const ink=b.returned?'#87ffe9':sim.gunColor(gun);
  pane([[x-r,d,z],local(b.x-b.vx*t,b.y-b.vy*t,z),[x+r,d,z]],ink);
  pane([[x-r,d,z],[x,d,z+r],[x+r,d,z],[x,d,z-r]],ink,.2);
  pane([[x-r*.53,d,z],[x,d,z+r*.55],[x+r*.53,d,z],[x,d,z-r*.55]],'#fffbd5',.3);
 }
 faces.sort((a,b)=>b.depth-a.depth);
 for(const face of faces)poly(face.pts,face.color);
}

// A newly acquired weapon or a deliberate swap gets a moment on screen
// even when rivals break scenery elsewhere in the same simulation step.
let protectedUntil=0;
function toast(s,seconds=1.8,ambient=false){
 if(ambient&&state.time<protectedUntil)return;
 if(!ambient)protectedUntil=state.time+Math.min(seconds,1);
 $('toast').textContent=s;toastUntil=state.time+seconds;
}
function coverName(p){
 if(p.feature==='slag-desk')return 'CONSOLE';
 if(p.feature==='ticket-booth')return 'TICKETS';
 if(p.feature==='display-stand')return 'FOSSIL';
 if(p.feature==='speakers')return 'SPEAKERS';
 return 'KIOSK';
}
function coverNotice(e){
 const p=viewCar();
 if(!p||Math.hypot(p.x-e.x,p.y-e.y)>390)return;
 const prop=state.props.find(q=>q.broken&&q.x+q.w/2===e.x&&q.y+q.h/2===e.y);
 if(prop&&!voiced())toast(coverName(prop)+' DOWN. DEBRIS',1.2,true);
}
const EMPTY_SET=new Set();
const control=new Set(['arrowup','arrowdown','arrowleft','arrowright','w','a','s','d',' ','shift','x','e','q','f','r','g','j','b','z','escape','p']);
// A key can be bound to anything, so remember what each one was pressed as.
const pressed=new Map();
window.addEventListener('keydown',e=>{if(roomInputFocused())return;const k=keyOf(e);if(k==='enter'&&mode==='playing'&&intro&&e.target!==$('loadingSkip')){e.preventDefault();skipIntro();return;}if(k===' '&&mode==='playing'&&holdUntil&&e.target===$('loadingSkip'))return;if(e.key==='Tab'&&(mode!=='playing'||holdUntil)||!control.has(k))return;if(k==='escape'&&(e.timeStamp||last)-freedAt<400){freedAt=-1e4;e.preventDefault();return;}if((k==='escape'||k==='p')&&!e.repeat&&mode!=='garage'){e.preventDefault();pause();return;}if(mode!=='playing'||mp.active&&mp.paused){if(['settings','help','paused','ended'].includes(mode)&&k!=='enter')e.preventDefault();return;}e.preventDefault();if(k==='q'){if(!e.repeat&&!holdUntil&&!state.sprint)changeWeapon();return;}if(k==='r'&&state.sprint&&!holdUntil){if(!e.repeat)startSprint();return;}keys.add(k);pressed.set(e.code||k,k);if(!e.repeat){if(k!=='escape'&&k!=='p')syncPointer();if(k===' ')queueTap('fire');else if(k==='e')queueTap('special');else if(k==='x')queueTap('drift');else if(!state.sprint){if(k==='f')tapFreeze=true;else if(k==='r')tapShield=true;else if(k==='g')tapMine=true;else if(k==='j')tapHop=true;else if(k==='b')tapRear=true;}}});
window.addEventListener('keyup',e=>{
 const key=e.key.toLowerCase(),id=pressed.has(e.code)?e.code:key,k=pressed.get(id)??key;
 pressed.delete(id);
 for(const other of pressed.values())if(other===k)return;
 keys.delete(k);
});
// The mouse works the car but never aims it. Pointer events report a second
// button as a movement, so play listens to the plain mouse ones.
const mouseJobs=['fire','rear','special'];
let pointerKind='mouse',pointerX=0,pointerY=0,pointerAt=0,wheelSum=0,wheelAt=-1000,wheelTurn=-1000,wheelStep=0,wheelSpent=false;
const mouseDrives=e=>mode==='playing'&&!mp.paused&&!photoOn&&pointerKind==='mouse'&&!e.target?.closest?.('button,input,a');
// A tap sends a pretend click afterwards. Remember what really touched the page.
window.addEventListener('pointerdown',e=>{pointerKind=e.pointerType||'mouse';},true);
window.addEventListener('mousedown',e=>{
 const job=mouseJobs[e.button];
 if(!job||!mouseDrives(e))return;
 // The arrow is hidden, so a click anywhere is a click on Skip.
 if(caught()&&holdUntil&&$('loadingSkip')&&!$('loadingSkip').hidden)$('loadingSkip').click();
 syncPointer();
 e.preventDefault();mouse.add(job);queueTap(job);
});
window.addEventListener('mouseup',e=>mouse.delete(mouseJobs[e.button]));
window.addEventListener('mousemove',e=>{
 if(mouse.size&&e.buttons===0)mouse.clear();
 if(caught()){turnView(e.movementX,e.movementY);return;}
 if(e.clientX===pointerX&&e.clientY===pointerY)return;
 pointerX=e.clientX;pointerY=e.clientY;pointerAt=last;
});
window.addEventListener('contextmenu',e=>{if(mouseDrives(e))e.preventDefault();});
// A notched wheel repeats one large step. A trackpad sends a long tail of
// changing ones, and the whole flick should move a single weapon along.
window.addEventListener('wheel',e=>{
 if(mode!=='playing'||mp.paused||photoOn||e.ctrlKey||!e.deltaY)return;
 e.preventDefault();
 if(holdUntil||state.sprint)return;
 const turn=e.deltaY*(e.deltaMode===1?33:e.deltaMode===2?400:1),rested=last-wheelAt>=80,notch=Math.abs(turn)>=50&&turn===wheelStep&&last-wheelTurn>=60;
 if(rested||notch||turn*wheelSum<0){wheelSum=0;wheelSpent=false;}
 wheelAt=last;wheelStep=turn;wheelSum+=turn;
 if(wheelSpent||Math.abs(wheelSum)<40)return;
 wheelSpent=true;wheelTurn=last;changeWeapon(Math.sign(turn));
},{passive:false});
// Mouse look. It turns the head, never the gun. The browser hands over the
// pointer while driving, so the view can keep turning past the window's edge.
const canLook=!!cv.requestPointerLock&&!!document.exitPointerLock&&!!window.LCR3D&&!touchMode();
let viewX=0,viewY=0,viewMoved=0,viewHeld=false,letGo=false,freedAt=-1e4;
const caught=()=>canLook&&document.pointerLockElement===cv;
const canTurn=()=>canLook&&prefs.look.on&&mode==='playing'&&!mp.paused&&!photoOn&&!inventoryOpen&&!tactical;
function syncPointer(){
 if(!canLook)return;
 if(!canTurn()){if(caught()){letGo=true;document.exitPointerLock();}return;}
 if(caught())return;
 // A refusal is no trouble. The next key or click in the match asks again.
 try{cv.requestPointerLock()?.catch?.(()=>{});}catch(_){}
}
document.addEventListener?.('pointerlockchange',e=>{
 if(caught()){letGo=false;if(!canTurn())syncPointer();return;}
 const mine=letGo;letGo=false;
 if(mine||!prefs.look.on)return;
 // Escape took the pointer. Some browsers also send that key to the page.
 freedAt=e?.timeStamp||last;if(mode==='playing'&&!mp.paused)pause();
});
function turnView(dx,dy){
 if(!canTurn()||viewHeld||looksBack())return;
 // Some systems report one wild jump as the pointer is captured.
 const step=v=>limit(v||0,-150,150)*prefs.look.speed*.000056,far=hood?1.9:2.6;
 viewX=limit(viewX+step(dx),-far,far);viewY=limit(viewY+step(dy)*.5,-.2,.17);viewMoved=last;
}
function stepView(dt,fire){
 viewHeld=!!fire;
 if(!viewX&&!viewY)return;
 if(looksBack()){viewX=viewY=0;return;}
 // A shot brings the view home and it stays home. Otherwise it waits a second.
 if(fire)viewMoved=-1e4;
 if(last-viewMoved<1000)return;
 const k=Math.exp(-dt*(fire?16:4.2));viewX*=k;viewY*=k;
 if(Math.abs(viewX)<.004&&Math.abs(viewY)<.004)viewX=viewY=0;
}
function setLookSpeed(value){
 const level=limit(Math.round(value)||0,10,100),bar=$('lookSpeed');prefs.look.speed=level;
 if(bar){bar.value=String(level);bar.style?.setProperty('--full',(level-10)/.9+'%');}
 hudText('lookSpeedValue',String(level));
}
function restPointer(){hudAttr($('shell'),'data-idle',String(mode==='playing'&&!mp.paused&&last-pointerAt>2000));}
// Full screen. Escape leaves it before the page hears the key, so a match
// pauses by itself instead of driving on.
const page=document.documentElement,filled=()=>!!(document.fullscreenElement||document.webkitFullscreenElement);
const canFill=!!(page?.requestFullscreen||page?.webkitRequestFullscreen)&&(document.fullscreenEnabled??document.webkitFullscreenEnabled??true)&&!touchMode();
function labelFill(){
 for(const id of ['fillScreen','fillRow','fillToggle'])if($(id))$(id).hidden=!canFill;
 const on=filled();
 if($('fillScreen'))hudAttr($('fillScreen'),'aria-pressed',String(on));
 if($('fillToggle')){hudText('fillToggle',on?'On':'Off');hudAttr($('fillToggle'),'aria-pressed',String(on));}
}
function toggleFill(){
 if(!canFill)return;
 try{
  const done=filled()?(document.exitFullscreen||document.webkitExitFullscreen).call(document):(page.requestFullscreen||page.webkitRequestFullscreen).call(page);
  done?.catch?.(()=>{});
 }catch(_){}
}
if($('fillScreen'))$('fillScreen').onclick=toggleFill;
if($('fillToggle'))$('fillToggle').onclick=toggleFill;
for(const name of ['fullscreenchange','webkitfullscreenchange'])document.addEventListener?.(name,()=>{
 labelFill();
 if(!filled()&&mode==='playing'&&!mp.paused)pause();
});
labelFill();
// The offline copy is 50 MB. A friend on a first visit needs their line for the
// match, so theirs waits until they are out of the room. A copy that is already
// here only fetches what changed, and an old one could not join anyway.
let pageLoaded=false,offlineAsked=false;
function saveOffline(){
 if(!pageLoaded||offlineAsked||!navigator.serviceWorker.controller&&(mp.session||mp.lobbyOpen||mp.active))return;
 offlineAsked=true;
 navigator.serviceWorker.register('sw.js').catch(()=>{});
}
window.addEventListener('blur',()=>{clearInput();photoDrag=null;if(mode==='playing'&&!mp.active)pause();});
window.addEventListener('offline',()=>{mp.session?.recover?.();});
// Frames stop in a hidden tab, which is just where a host goes to send the invite.
window.setInterval?.(()=>{if(document.hidden)mp.session?.tick?.();},1000);
window.addEventListener('pagehide',()=>{if(mp.role==='host')mp.session?.close('refresh');});
document.addEventListener?.('visibilitychange',()=>{
 const hid=!!document.hidden;
 if(hid){clearInput();if(mode==='playing'&&!mp.active)pause();else if(mode==='replay'&&replay?.film)closeReplay();}
 if(hid&&mp.active&&mp.role==='guest'&&!mp.ended&&!mp.reconnecting){
  mp.wasActiveLocal=false;
  mp.session.sendInput(idleActions());
  mp.session.flushInput();
  mp.session.sendAway();
 }
 audio?.setHidden?.(hid);
});
if(typeof location==='object'&&/^https?:$/.test(location.protocol)&&navigator.serviceWorker?.register){
 // Install the base game first. The radio caches individual songs on demand.
 const save=()=>{pageLoaded=true;saveOffline();};
 if(document.readyState==='complete')save();else window.addEventListener('load',save,{once:true});
}
for(const b of touch.querySelectorAll('[data-input]')){
 const stop=e=>{held.delete(e.pointerId);if(![...held.values()].includes(b.dataset.input))b.classList.remove('active');};
 b.addEventListener('pointerdown',e=>{e.preventDefault();if(b.dataset.input==='reverse')setCruise(false);b.setPointerCapture(e.pointerId);held.set(e.pointerId,b.dataset.input);queueTap(b.dataset.input);b.classList.add('active');});
 for(const t of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(t,stop);
}
// Keep the two preferences independent. A master mute remembers an
// effects-only mix, even when it happens before the first match.
let tunes=!prefs.sound||!!prefs.music;
function onStart(key){return !!prefs[key]||prefs.sound===null&&prefs.music===null;}
function soundOn(){return audioRestored?!!audio?.enabled:!!prefs.sound;}
function musicOn(){return audioRestored?!!audio?.musicEnabled:!!prefs.music;}
let fmRemaining=0;
// Share the space below the gauges with the objective. Combat cues win.
function songCard(dt){
 const card=$('nowPlaying');
 if(!card||!fmRemaining||intro||holdUntil)return;
 fmRemaining=Math.max(0,fmRemaining-dt);
 const song=audio?.musicEnabled&&fmTracks.find(t=>t.key===audio.trackKey);
 const hide=!song||!fmRemaining||lesson||finale||!$('battle').hidden||!tell.hidden||!$('driverCall').hidden||state.eventId&&!state.time;
 if(card.hidden!==!!hide)card.hidden=!!hide;
 if(!hide)hudText('nowTitle',song.title);
}
if($('nowPlaying'))$('nowPlaying').onclick=()=>{
 if(mode!=='playing'||!audio?.musicEnabled||!fmTracks.length)return;
 const i=fmTracks.findIndex(t=>t.key===audio.trackKey);
 audio.setStation(fmTracks[(i+1)%fmTracks.length].key,true);
 fmRemaining=3;cv.focus({preventScroll:true});
};
function labelRadio(){
 const panel=$('fmPanel');
 if(!panel||!fmTracks.length)return;
 const i=fmTracks.findIndex(t=>t.key===audio.trackKey),song=fmTracks[i];
 const classic=prefs.station==='classic',playing=!!audio.musicEnabled;
 const status=audio.skipping?'Skipped':classic?'Classic':!song?'Fallback':prefs.station?'Pinned':'Auto';
 if(Night&&$('nightSleeve'))$('nightSleeve').hidden=!song?.key.startsWith('night-');
 hudText('fmTitle',song?.title||'Original score');
 hudText('fmDetail',song?song.style+' / '+song.place:'Original arena music');
 hudText('fmStatus',status+(song?'  ·  '+String(i+1).padStart(2,'0')+' / '+fmTracks.length:''));
 hudText('fmPlay',playing?'Pause':'Play');
 hudAttr($('fmPlay'),'aria-label',playing?'Pause music':'Play music now');
 hudAttr($('fmAuto'),'aria-pressed',String(!prefs.station));
 hudAttr($('fmClassic'),'aria-pressed',String(classic));
 hudAttr(panel,'data-playing',String(playing));
 panel.style.setProperty('--dial',Math.max(0,i)*100/(fmTracks.length-1)+'%');
}
function tuneRadio(key){
 if(key==='auto')delete prefs.station;else prefs.station=key;
 audio?.setStation?.(key);savePrefs();labelRadio();
}
function stepRadio(dir){
 if(!fmTracks.length)return;
 const i=fmTracks.findIndex(t=>t.key===audio.trackKey);
 tuneRadio(fmTracks[i<0?(dir>0?0:fmTracks.length-1):(i+dir+fmTracks.length)%fmTracks.length].key);
}
if($('fmPlay')){
 $('fmPlay').onclick=()=>{tunes=!audio?.musicEnabled;return setAudio(audioRestored?soundOn():onStart('sound'),tunes);};
 $('fmPrev').onclick=()=>stepRadio(-1);
 $('fmNext').onclick=()=>stepRadio(1);
 $('fmAuto').onclick=()=>tuneRadio('auto');
 $('fmClassic').onclick=()=>tuneRadio('classic');
}
function labelSound(){
 labelRadio();
 const sound=soundOn(),music=musicOn(),on=sound||music;
 hudText('soundWord',on?'Sound on':'Sound off');hudAttr($('soundAll'),'aria-pressed',String(on));
 for(const [id,key,enabled] of [['mute','sound',sound],['music','music',music]]){
  const pending=!audioRestored&&onStart(key);
  hudText(id,pending?'On start':enabled?'On':'Off');hudAttr($(id),'aria-pressed',String(pending||enabled));
 }
}
// One slider each for music, effects and voices, in whole percent.
const volumeBars=['music','effects','voices'];
function setVolume(kind,value){
 const level=limit(Math.round(value)||0,0,100);
 prefs.volume[kind]=level;audio?.setVolume?.(kind,level/100);
 if(kind==='voices'){drivers?.setVoice?.(level/100);archive?.setVoice?.(level/100);}
 const bar=$(kind+'Volume');
 if(bar){bar.value=String(level);bar.style?.setProperty('--full',level+'%');}
 hudText(kind+'VolumeValue',String(level));
}
// The bar a key or a controller is on, if the lit row is one.
const sliders=[...volumeBars.map(k=>k+'Volume'),'lookSpeed'];
const litSlider=()=>mode==='settings'?sliders.find(id=>$(id)&&$(id)===overlayButtons()[overlayAt]):undefined;
function nudgeSlider(id,step){
 const kind=id.slice(0,-6);
 if(id==='lookSpeed')setLookSpeed(prefs.look.speed+step*10);else setVolume(kind,prefs.volume[kind]+step*10);
 savePrefs();
}
for(const id of sliders)if($(id))$(id).onfocus=()=>{const i=overlayButtons().indexOf($(id));if(i>=0)overlayAt=i;};
setLookSpeed(prefs.look.speed);
if($('lookSpeed'))$('lookSpeed').oninput=()=>{setLookSpeed(Number($('lookSpeed').value));savePrefs();};
for(const kind of volumeBars){
 setVolume(kind,prefs.volume[kind]);
 const bar=$(kind+'Volume');if(!bar)continue;
 bar.oninput=()=>{setVolume(kind,Number(bar.value));savePrefs();};
 // Let go and hear where it landed. Music is already playing.
 bar.onchange=()=>{if(kind==='effects')audio?.effect?.('change');if(kind==='voices')audio?.voice?.('start');};
}
function setAudio(sound,music){
 // Start both inside the gesture, music first, even if resume takes time.
 if(!!audio?.musicEnabled!==music)audio?.toggleMusic?.();
 const pending=!!audio?.enabled!==sound?audio?.toggle?.():null;
 audioRestored=true;
 if(prefs.sound!==sound||prefs.music!==music){
  prefs.sound=sound;prefs.music=music;savePrefs();
 }
 labelSound();
 // A failed browser unlock can turn effects back off. Read the current
 // switches again so a late resume can never reverse a newer mute.
 return pending?.then?.(labelSound,labelSound);
}
function toggleChannel(key){
 // Allow a quiet first launch. Turning one pending channel off in Settings
 // must not start the other one as a side effect.
 if(!audioRestored&&onStart(key)){
  const sound=key!=='sound'&&onStart('sound'),music=key!=='music'&&onStart('music');
  prefs.sound=sound;prefs.music=tunes=music;savePrefs();labelSound();return;
 }
 if(key==='music')tunes=!musicOn();
 return setAudio(key==='sound'?!soundOn():soundOn(),key==='music'?tunes:musicOn());
}
$('mute').onclick=()=>toggleChannel('sound');
if($('music'))$('music').onclick=()=>toggleChannel('music');
$('soundAll').onclick=()=>{
 const on=!soundOn()&&!musicOn();
 return setAudio(on,on&&tunes);
};
labelSound();
let analogSteer=0,steerPadPtr=null;
const steerPadEl=$('steerPad');
if(steerPadEl?.addEventListener){
 const setSteer=clientX=>{
  const r=steerPadEl.getBoundingClientRect(),rel=limit((clientX-(r.left+r.width/2))/(r.width*.42),-1,1);
  analogSteer=Math.abs(rel)<.08?0:rel;
  steerPadEl.style.setProperty('--steer',String(analogSteer));
  steerPadEl.setAttribute('aria-valuenow',String(Math.round(analogSteer*100)));
 };
 const endSteer=e=>{if(steerPadPtr!==e.pointerId)return;steerPadPtr=null;analogSteer=0;steerPadEl.style.setProperty('--steer','0');steerPadEl.setAttribute('aria-valuenow','0');};
 steerPadEl.addEventListener('pointerdown',e=>{e.preventDefault();steerPadPtr=e.pointerId;steerPadEl.setPointerCapture?.(e.pointerId);setSteer(e.clientX);});
 steerPadEl.addEventListener('pointermove',e=>{if(steerPadPtr===e.pointerId)setSteer(e.clientX);});
 for(const ev of ['pointerup','pointercancel','lostpointercapture'])steerPadEl.addEventListener(ev,endSteer);
}
let garageOrbit=0,orbitVel=0,orbitDrag=null;
// The menu covers the canvas. Only its exposed backdrop should catch rotation drags.
const orbitSurface=$('menu');
if(orbitSurface?.addEventListener){
 orbitSurface.addEventListener('pointerdown',e=>{
  if(mode!=='garage'||!e.isPrimary||e.button!==0||e.target!==orbitSurface)return;
  orbitDrag={id:e.pointerId,x:e.clientX};orbitVel=0;orbitSurface.setPointerCapture?.(e.pointerId);
 });
 orbitSurface.addEventListener('pointermove',e=>{
  if(!orbitDrag||orbitDrag.id!==e.pointerId||mode!=='garage')return;
  const dx=e.clientX-orbitDrag.x;orbitDrag.x=e.clientX;
  const delta=dx*.009;orbitAim=null;garageOrbit+=delta;orbitVel=delta*50;dirty=true;
 });
 const endOrbit=e=>{if(e.pointerId===orbitDrag?.id)orbitDrag=null;};
 for(const ev of ['pointerup','pointercancel','lostpointercapture'])orbitSurface.addEventListener(ev,endOrbit);
}
if(cv?.addEventListener){
 const span=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
 cv.addEventListener('pointerdown',e=>{
  if(!photoOn||photoDrag?.other)return;
  const point={id:e.pointerId,x:e.clientX,y:e.clientY};
  if(!photoDrag)photoDrag=point;
  else if(e.pointerType==='touch'){
   photoDrag.other=point;photoDrag.ratio=photoZoom/Math.max(10,span(photoDrag,point));
  }else return;
  cv.setPointerCapture?.(e.pointerId);
 });
 cv.addEventListener('pointermove',e=>{
  const a=photoDrag,b=a?.other,p=e.pointerId===a?.id?a:e.pointerId===b?.id?b:null;
  if(!photoOn||!p)return;
  if(!b)orbitPhoto((e.clientX-p.x)*.009,(e.clientY-p.y)*.24);
  p.x=e.clientX;p.y=e.clientY;
  if(b)setPhotoZoom(span(a,b)*a.ratio);
 });
 cv.addEventListener('wheel',e=>{if(photoOn&&!e.ctrlKey){e.preventDefault();setPhotoZoom(photoZoom-Math.sign(e.deltaY)*.1);}},{passive:false});
 const endPhoto=e=>{
  if(e.pointerId===photoDrag?.id)photoDrag=photoDrag.other||null;
  else if(e.pointerId===photoDrag?.other?.id)photoDrag.other=null;
 };
 for(const ev of ['pointerup','pointercancel','lostpointercapture'])cv.addEventListener(ev,endPhoto);
}
let padSlot=-1,l3Hold=0,r3Hold=0,l3Fired=false,r3Fired=false;
const padHint=$('padHint');
const idleActions=()=>({steer:0,gas:0,fire:false,boost:false,drift:false,special:false,freeze:false,shield:false,mine:false,hop:false,rear:false});
let exploreHeld=false,fireLock=false;
function pickGamepad(){
 try{
  const list=navigator.getGamepads?.();if(!list)return null;
  let fallback=null;
  for(let i=0;i<list.length;i++){
   const q=list[i];if(!q)continue;
   if(!fallback)fallback=q;
   const active=q.buttons?.some(x=>x?.pressed)||q.axes?.some(a=>Math.abs(a)>.25);
   if(active){padSlot=i;return q;}
  }
  if(padSlot>=0&&list[padSlot])return list[padSlot];
  return fallback;
 }catch(_){return null;}
}
function input(){const h=held.size?new Set(held.values()):EMPTY_SET,k=(...a)=>a.some(x=>keys.has(x)); let p=pickGamepad();
 const b=i=>!!p?.buttons?.[i]?.pressed,v=i=>p?.buttons?.[i]?.value||0,axis=p?.axes?.[0]||0;
 activePad=p||null;
 const noPad=!p;if(padHint.hidden!==noPad)padHint.hidden=noPad;
 for(const idx of padLock)if(!b(idx))padLock.delete(idx);
 const live=i=>b(i)&&!padLock.has(i);
 // Menu and radio buttons must be released before they can spend boost.
 if(!b(3))exploreHeld=false;
 const press=i=>b(i)&&!gpLast[i],lt=v(6)>.6;
 const syncPad=()=>{for(let i=0;i<16;i++)gpLast[i]=b(i);gpLast.lt=lt;};
 const filesHeld=Math.abs(p?.axes?.[2]||0)>.75,openFiles=filesHeld&&!gpLast.files;
 gpLast.files=filesHeld;
 if(archive?.open){archive.pad(press);syncPad();return idleActions();}
 if(archive&&mode==='garage'&&!looksOpen&&(press(5)||openFiles)){archive.show(openFiles?2:0);syncPad();return idleActions();}
 if(photoOn){
  if(press(1)||press(9))togglePhoto(false);
  else if(press(0))savePhoto();
  else if(press(3)&&!$('photoFocus')?.hidden)focusPhoto(!photoFocus);
  else if(photoClip&&(press(4)||press(5)))seekPhoto(photoClip.tick+(press(4)?-1:1));
  else if(press(12)||press(13))setPhotoZoom(photoZoom+(press(12)?.1:-.1));
  syncPad();return idleActions();
 }
 if(mode==='settings'){
  const bar=(press(14)||press(15))&&litSlider();
  if(bar){nudgeSlider(bar,press(15)?1:-1);syncPad();return idleActions();}
  const step=Number(press(13)||press(15))-Number(press(12)||press(14));
  if(step)aimOverlay(overlayAt+step);
  if(press(0))overlayButtons()[overlayAt]?.click?.();
  if((press(1)||press(8)||press(9))&&binding){binding=null;showKeys('');}
  else if(press(1)||press(8)||press(9))keysOpen?openKeys(false):toggleSettings(false);
  syncPad();return idleActions();
 }
 if(mode==='help'){
  const sc=$('help');
  if(sc&&typeof sc.scrollTop==='number'){
   if(b(13))sc.scrollTop+=18;
   else if(b(12))sc.scrollTop=Math.max(0,sc.scrollTop-18);
  }
  if(press(0)||press(1)||press(8)||press(9))toggleHelp();
  syncPad();return idleActions();
 }
 if(mode==='garage'&&mp.lobbyOpen){
  if(press(1))closeRoomPanel();
  syncPad();return idleActions();
 }
 if(mode==='playing'&&!mp.paused&&openFiles&&Math.abs(p.axes[3]||0)<.55&&!inventoryOpen)toggleInventory();
 if((mode==='paused'||mode==='playing'&&!mp.paused)&&inventoryOpen&&p){
  const step=Number(press(13)||press(15))-Number(press(12)||press(14));
  if(step)browseLoadout(step);
  if(press(0)){browseLoadout(0);fireLock=true;}
  else if(press(1)||press(8)||press(9))closeInventory();
  if(!inventoryOpen)lockHeldPad(p);
  syncPad();
  if(mode==='paused')return idleActions();
  return driveInput(true);
 }
 if(mode==='paused'||mp.active&&mp.paused||mode==='ended'){
  const step=Number(press(13)||press(15))-Number(press(12)||press(14));
  if(step)aimOverlay(overlayAt+step);
  if(press(0)){overlayButtons()[overlayAt]?.click?.();if(mode==='playing'){lockHeldPad(p);fireLock=true;}}
  else if(press(1)&&(mode==='paused'||mp.active&&mp.paused))pause();
  else if(press(8))returnToGarage();
  else if(press(9)){if(mode==='ended')continueRun();else pause();}
  syncPad();return idleActions();
 }
 if(mode==='playing'&&!intro){
  if(live(4)&&!gpLast[4])tapFreeze=true;
  if(live(12)&&!gpLast[12])tapShield=true;
  if(live(13)&&!gpLast[13])tapMine=true;
 }
 // Flick the right stick. It has to come back to the middle between moves.
 const flick=p?.axes?.[3]||0,way=flick<-.7?-1:flick>.7?1:Math.abs(flick)<.35?0:gpLast.flick||0;
 const wasGarage=mode==='garage';
 if(wasGarage&&!looksOpen){
  const tilt=p?.axes?.[1]||0,go=tilt<-.7?-1:tilt>.7?1:Math.abs(tilt)<.35?0:gpLast.tilt||0;
  if(go&&!gpLast.tilt)aimMode(go);
  gpLast.tilt=go;
  // Up on the right stick was always Night Sprint, so it stays that way until a line is lit.
  if(way&&!gpLast.flick){if(way<0&&litMode()<0)startSprint();else aimMode(way);}
 }
 if(way&&!gpLast.flick&&mode==='playing'&&!intro&&!wasGarage){if(way<0)tapHop=true;else tapRear=true;}
 gpLast.flick=way;
 if(mode==='replay'){
  if(press(2)&&canTakePhoto())togglePhoto(true);
  else if(watching()&&last>=replay.ready&&(press(0)||press(4)||press(5)||press(14)||press(15)))rideWith(press(4)||press(14)?-1:1);
  else if((press(0)||press(1)||press(9))&&last>=replay.ready)closeReplay();
  syncPad();fireLock=true;return idleActions();
 }
 if(mode==='perk'){
  const n=Number(press(15)||press(13))-Number(press(14)||press(12));
  if(n)aimPerk(perkAt+n);
  if(press(0)){choosePerk(perkAt);lockHeldPad(p);fireLock=mode==='playing';}
 }else if(mode==='garage'&&looksOpen){
  const n=Number(press(15))-Number(press(14))+3*(Number(press(13))-Number(press(12)));
  if(press(4)||press(5))changeCategory(press(4)?-1:1);
  else if(n)aimLook(lookAt+n);
  if(press(0))lookButtons[lookAt].b.click();
  if(press(1))toggleLooks(false);
  else if(press(2))togglePhoto(true);
  syncPad();return idleActions();
 }else if(mode==='garage'){
  const lit=litMode();
  if(press(1)&&$('extraModes')&&!$('extraModes').hidden){$('moreModes').click();syncPad();return idleActions();}
  if(press(0)&&lit>=0){modeButtons()[lit].click();lockHeldPad(p);fireLock=true;}
  else if(press(0))toggleLooks(true);
  else if(v(7)>.6&&!gpLast.rt){start(false,true,null,true);gpLast.rt=true;}
  else if(lt&&!gpLast.lt)startLesson();
 }
 if(v(7)<=.6)gpLast.rt=false;
 if(!b(0))fireLock=false;
 gpLast.lt=lt;
 if(mode==='playing'){
  if(b(10)){if(!l3Fired&&(l3Hold+=1/60)>=.28){l3Fired=true;toggleAttraction();}}else{l3Hold=0;l3Fired=false;}
  if(b(11)){if(!r3Fired&&(r3Hold+=1/60)>=.28){r3Fired=true;toggleHunt();}}else{r3Hold=0;r3Fired=false;}
 }else{
  if(b(10)&&!gpLast[10]){if(mode==='garage')startCampaign();else toggleAttraction();}
  if(b(11)&&!gpLast[11]){if(mode==='garage')start(false,true);else toggleHunt();}
 }
 gpLast[10]=b(10);gpLast[11]=b(11);
 if(mode==='garage'&&full&&b(3)&&!gpLast[3]){exploreHeld=true;start(true);}
 if(mode==='garage'){if(b(2)&&!gpLast[2])toggleSize();const step=Number(b(15)&&!gpLast[15])-Number(b(14)&&!gpLast[14]);if(step)pick((choice+step+W.GARAGE.length)%W.GARAGE.length);if(b(12)&&!gpLast[12])setArena((arena+W.ARENAS.length-1)%W.ARENAS.length);if(b(13)&&!gpLast[13])setArena((arena+1)%W.ARENAS.length);if(b(1)&&!gpLast[1]){if(litMode()>=0)document.activeElement.blur();else cycleSkill();}if(b(5)&&!gpLast[5])toggleRival();}
 if(b(4)&&!gpLast[4]){
  if(mode==='garage')startCircuit();
  else if(mode==='playing')skipIntro();
 }
 if(b(8)&&!gpLast[8]){
  if(mode==='garage')toggleSettings(true);
  else if(mode==='playing'||mode==='map')toggleMap();
 }
 if(mode==='map'){
  if(state.routeStart&&press(3))$('mapMake').click();
  if(state.editor?.active){
   if(press(0))$('routeHere').click();
   if(press(2))$('routeRace').click();
   if(press(1))$('routeUndo').click();
   if(press(5))$('routeSlot').click();
  }else if(press(5))toggleBus();
  if(press(4)&&!$('mapObjective')?.hidden)$('mapObjective')?.click();
  const n=Number(b(15)&&!gpLast[15])-Number(b(14)&&!gpLast[14]);
  if(n)nextPin(n);
  if(b(1)&&!gpLast[1]&&!state.sprint&&!state.race&&!state.editor?.active)$('mapClear').click();
 }
 if(mode==='playing'&&!holdUntil&&live(2)&&press(2))queueTap('drift');
 gpLast[0]=b(0);gpLast[1]=b(1);
 gpLast[2]=b(2);gpLast[3]=b(3);gpLast[8]=b(8);
 gpLast[4]=b(4);
 if(mode==='playing'&&!holdUntil&&!state.sprint&&live(5)&&!gpLast[5])changeWeapon();
 gpLast[5]=b(5);
 gpLast[12]=b(12);gpLast[13]=b(13);gpLast[14]=b(14);gpLast[15]=b(15);
 if(b(9)&&!gpLast[9]){if(mode==='garage')start();else pause();}
 gpLast[9]=b(9);
 return driveInput(false);

 function driveInput(browsing){
  // Loadout uses the D-pad and face buttons. Keep the wheel, pedals and other devices live.
  const button=i=>!browsing&&live(i);
  const steer=(k('d','arrowright')||h.has('right')||button(15)?1:0)-(k('a','arrowleft')||h.has('left')||button(14)?1:0);
  // Brake wins an overlapping press. Release the accelerator to back up.
  const throttle=k('w','arrowup')||h.has('gas')?1:v(7);
  const brake=k('s','arrowdown')||h.has('reverse')?1:v(6);
  if(cruise&&brake>.05)setCruise(false);
  return {steer:steer||analogSteer||(Math.abs(axis)>.17?axis:0),analog:!steer,
   gas:brake>.05?-brake:throttle||(cruise?1:0),holdBrake:brake>.05&&throttle>.05,
   fire:k(' ')||mouse.has('fire')||h.has('fire')||button(0)&&!fireLock,boost:k('shift')||h.has('boost')||button(1),
   drift:k('x')||h.has('drift')||button(2),special:k('e')||mouse.has('special')||h.has('special')||button(3)&&!exploreHeld,
   freeze:k('f'),shield:k('r'),mine:k('g'),hop:k('j'),rear:k('b')};
 }
}
const floor=document.createElement('canvas');floor.width=W.WIDTH;floor.height=W.HEIGHT;const fg=floor.getContext('2d');fg.fillStyle='#2f323e';fg.fillRect(0,0,floor.width,floor.height);
let noise=5;const rnd=()=>{noise=(noise*1664525+1013904223)>>>0;return noise/4294967296;};
for(let y=0;y<930;y+=52)for(let x=0;x<1540;x+=52){const c=40+Math.floor(rnd()*19);fg.fillStyle='rgb('+c+','+(c+2)+','+(c+10)+')';fg.fillRect(x,y,50,50);}
for(let i=0;i<17000;i++){fg.fillStyle=i%2?'#0002':'#ccc1';fg.fillRect(rnd()*1540,rnd()*930,2+rnd()*3,1+rnd()*3);}
function stripes(x,y,w,h){fg.fillStyle='#101723';fg.fillRect(x,y,w,h);fg.fillStyle='#c67e63';fg.fillRect(x+5,y+5,w-10,2);fg.fillRect(x+5,y+h-7,w-10,2);fg.strokeStyle='#dcb08b50';fg.setLineDash([27,19]);fg.beginPath();fg.moveTo(x+8,y+h/2);fg.lineTo(x+w-8,y+h/2);fg.stroke();fg.setLineDash([]);}
stripes(22,103,1496,72);stripes(22,752,1496,72);
for(const [x,y,c] of [[245,440,'#6f52bd'],[578,458,'#6c234d'],[785,446,'#2c5877'],[1297,434,'#80394f'],[1350,253,'#436f5e'],[970,680,'#544c87']]){
 const glow=fg.createRadialGradient(x,y,10,x,y,190);glow.addColorStop(0,c+'d8');glow.addColorStop(1,c+'00');fg.fillStyle=glow;fg.fillRect(x-190,y-190,380,380);
 fg.save();fg.translate(x,y);fg.rotate(-.24);fg.fillStyle=c+'37';fg.fillRect(-123,-16,216,32);fg.restore();
}
function zoneLabel(x,y,name,color='#9da4ae'){fg.fillStyle=color;fg.font='800 15px '+TYPE;fg.textAlign='center';fg.fillText(name,x,y);}
zoneLabel(205,331,'NORTH ARCADE','#e884c4');zoneLabel(1334,313,'SERVICE / REPAIR','#8ce2bf');zoneLabel(789,363,'FOOD COURT');zoneLabel(205,720,'VIDEO WORLD','#9fa3c8');zoneLabel(1344,684,'CLOSED FOREVER','#ee7997');
fg.strokeStyle='#d1b17670';fg.lineWidth=4;fg.strokeRect(20,20,1500,890);fg.strokeStyle='#181c26';fg.lineWidth=17;fg.strokeRect(8,8,1524,914);
for(let i=0;i<80;i++){const x=rnd()*1540,y=rnd()*930;fg.save();fg.translate(x,y);fg.rotate(rnd()*PI);fg.strokeStyle='#03051048';fg.lineWidth=2;fg.beginPath();fg.moveTo(-8,0);fg.lineTo(19+rnd()*27,0);fg.stroke();fg.restore();}
function resize(){
 dirty=true;
 const b=cv.getBoundingClientRect();
 pw=Math.max(1,b.width);ph=Math.max(1,b.height);dpr=Math.min(window.devicePixelRatio||1,1.7);
 dash=dashScale(pw,ph,touchMode());
 // The radar is drawn on the full-width canvas. Follow its inset tap target.
 const map=$('openMap');
 radarInset=map&&parseFloat(window.getComputedStyle?.(map)?.marginRight)||0;
 $('stage')?.style?.setProperty('--dash',String(dash));
 const glass=$('rearCanvas'),across=Math.round(224*Math.min(3,dash*dpr));
 if(glass&&glass.width!==across){glass.width=across;glass.height=Math.round(across*78/224);mirrorState=null;}
}
// The dash was drawn for a 1280 by 720 window. Grow it with a bigger one, and
// never shrink it: small windows have their own layout.
function dashScale(w,h,touch){return touch?1:Math.round(limit(Math.min(w/1280,h/720),1,2.5)*20)/20;}
// The round speedometer needs a computer's room. Phones keep the number.
const roomForDial=()=>!!(state.full&&atlas?.dial)&&!touchMode()&&pw>=900&&ph>=480;
window.addEventListener('lcr-redraw',()=>{dirty=true});
new ResizeObserver(resize).observe(cv);resize();
function block(x,y,w,h,z,front,top){g.fillStyle='#06070b90';g.fillRect(x+6,y+6,w+9,h+9);g.fillStyle=front;g.fillRect(x,y-z+3,w,h+z);g.fillStyle=top;g.fillRect(x,y-z,w,h);g.fillStyle='#ffffff28';g.fillRect(x+1,y-z,w-2,2);g.strokeStyle='#0009';g.strokeRect(x+.5,y-z+.5,w-1,h-1);}
function circle(x,y,r,c){g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,PI*2);g.fill();}
function prop(p){const {x,y,w,h}=p;if(p.broken){g.fillStyle=p.kind==='gate'?'#e4789650':'#d7a26a55';for(let j=0;j<7;j++)g.fillRect(x+(j*19)%w,y+(j*23)%h,7,3);return;}
 if(p.collapse){
  block(x,y,w,h,10,'#40242c','#ff743b');
  g.fillStyle='#17141d';g.font='900 25px '+TYPE;g.textAlign='center';
  g.fillText('!',x+w/2,y+h*.5-1);
  const action=mode==='playing'&&window.LCRCollapse?.prompt(state,viewCarId());
  if(action){
   g.font='900 21px '+TYPE;g.strokeStyle='#17141d';g.lineWidth=5;g.fillStyle='#ffc947';
   g.strokeText(action,x+w/2,y-17);g.fillText(action,x+w/2,y-17);
  }
  return;
 }
 if(p.feature==='signal'){
  const van=p.model==='van',bus=p.model==='bus',gate=p.model==='roadblock',stop=p.model==='shelter';
  const paint=van?'#aa6bea':bus?'#ffc835':gate?'#db3421':stop?'#61b6c5':p.model==='relay'?'#ffaf35':Signal.hardware[state.air.index][3];
  block(x,y,w,h,10,'#191729',paint);
  if(gate){
   g.fillStyle='#fff1d5';
   const vertical=h>w;
   for(let i=4;i<Math.max(w,h)-5;i+=15)g.fillRect(x+(vertical?0:i),y-10+(vertical?i:0),vertical?w:6,vertical?6:h);
  }else{
   g.fillStyle='#15111f';g.textAlign='center';g.font='900 '+(bus?23:van?15:19)+'px '+TYPE;
   g.fillText(bus||stop?'13':van?'FM':'ϟ',x+w*.5,y+h*.5-4);
  }
  return;
 }
 if(p.kind==='wall'){block(x,y,w,h,24,'#181a2c','#555166');for(let j=7;j<h-8;j+=31){g.fillStyle='#8e82a140';g.fillRect(x+4,y+j-23,w-8,2);}return;}
 if(p.feature==='breakable'){block(x,y,w,h,9,'#883e25','#ffad57');return;}
 if(p.kind==='gate'){block(x,y,w,h,13,'#592850','#ac5c90');g.fillStyle='#e894b8';for(let j=4;j<h;j+=11)g.fillRect(x+3,y+j-11,w-6,1);g.font='800 10px '+TYPE;g.textAlign='center';g.fillStyle='#fff0de';g.fillText('RAM',x+w/2,y+h/2);return;}
 if(p.feature==='volcano'){g.fillStyle='#665448';g.fillRect(x,y,w,h);g.strokeStyle='#8b7967';g.strokeRect(x+1,y+1,w-2,h-2);return;}
 if(p.kind==='fountain'){block(x,y,w,h,7,'#334051','#798088');g.fillStyle='#587989';g.fillRect(x+7,y-1,w-14,h-14);g.fillStyle='#a9dde15e';g.fillRect(x+10,y+5,w-20,3);return;}
 if(p.feature==='barrel'||p.feature==='pump')return g.fillStyle='#d13b30',circle(x+w/2,y+h/2,13,'#d13b30'),void circle(x+w/2,y+h/2,6,'#ffdc55');
 if(p.feature==='backdrop'){block(x,y,w,h,8,'#744031','#ffb86c');return;}
 const repair=p.drop==='repair';block(x,y,w,h,p.kind==='kiosk'?10:7,p.kind==='kiosk'?'#514135':'#33453a',p.kind==='kiosk'?'#836a4a':repair?'#5d987a':'#876898');g.fillStyle=repair?'#c7ffdf':'#ffe5b7';g.textAlign='center';g.font='800 13px '+TYPE;g.fillText(p.kind==='kiosk'?coverName(p):repair?'+':'◇',x+w/2,y+h/2);
}
function supplyIcon(kind,x,y,r){
 const color=W.supplies[kind].color;
 g.save();g.translate(x,y);g.scale(r,r);g.fillStyle=color;g.strokeStyle=color;g.lineWidth=.38;g.lineJoin='round';
 if(kind==='repair'){
  g.fillRect(-1,-.27,2,.54);g.fillRect(-.27,-1,.54,2);
 }else if(kind==='seeker'){
  g.beginPath();g.moveTo(0,-1.25);g.lineTo(1,1);g.lineTo(0,.54);g.lineTo(-1,1);g.closePath();g.fill();
 }else if(kind==='scatter'){
  for(const i of [-1,0,1]){g.beginPath();g.moveTo(.19*i,.92);g.lineTo(.91*i,-.89);g.stroke();}
 }else if(kind==='boost'){
  g.beginPath();g.moveTo(-.7,-1);g.lineTo(.6,0);g.lineTo(-.7,1);g.stroke();
 }else if(kind==='napalm'){
  g.beginPath();g.moveTo(0,-1.1);g.quadraticCurveTo(1,.1,0,1.1);g.quadraticCurveTo(-1,.1,0,-1.1);g.fill();
 }else if(kind==='mortar'){
  g.beginPath();g.arc(0,0,.85,0,PI*2);g.stroke();g.beginPath();g.arc(0,0,.32,0,PI*2);g.fill();
 }else if(kind==='rail'){
  g.beginPath();g.moveTo(.3,-1.1);g.lineTo(-.35,-.05);g.lineTo(.2,.05);g.lineTo(-.3,1.1);g.stroke();
 }else if(kind==='overdrive'){
  g.beginPath();
  for(let i=0;i<5;i++){const a=-PI/2+i*PI*2/5,b=a+PI/5;g.lineTo(Math.cos(a),Math.sin(a));g.lineTo(Math.cos(b)*.45,Math.sin(b)*.45);}
  g.closePath();g.fill();
 }else{
  g.beginPath();g.moveTo(0,-1);g.lineTo(1,0);g.lineTo(0,1);g.lineTo(-1,0);g.closePath();g.stroke();
 }
 g.restore();
}
function pickDraw(p,t){
 if(p.ready===Infinity)return;
 const item=W.supplies[p.kind],live=p.ready<=t,color=item.color;
 if(p.cargo)circle(p.x,p.y,28,'#ffb83e');
 circle(p.x,p.y,23,'#080e1dd9');
 g.strokeStyle=live?color:'#a2b3cf';g.lineWidth=3;
 g.beginPath();g.arc(p.x,p.y,19,-PI*.5,PI*(1.5-2*limit((p.ready-t)/W.refillTime(state,p.kind),0,1)));g.stroke();
 g.globalAlpha=live?1:.28;supplyIcon(p.kind,p.x,p.y,12);g.globalAlpha=1;
 if(live){
  g.font='800 12px '+TYPE;g.textAlign='center';g.strokeStyle='#0a0c15';
  g.strokeText(item.label.toUpperCase(),p.x,p.y-26);g.fillStyle=color;g.fillText(item.label.toUpperCase(),p.x,p.y-26);
 }
}
function laneArrows(p,scale=1){
 const small=scale!==1;
 g.save();g.translate((p.x-p.dir*39)*scale,p.y*scale);g.scale(p.dir,1);
 if(!small){g.fillStyle='#11273f';g.fillRect(-39,-42,78,84);}
 g.strokeStyle='#60e7ff';g.lineWidth=small?1.3:6;
 for(const d of (small?[-2,1]:[-27,-4,19])){
  g.beginPath();g.moveTo(d,small?-3:-29);g.lineTo(d+(small?2.6:14),0);g.lineTo(d,small?3:29);g.stroke();
 }
 g.restore();
}
function car(c){
 const p=c.spec,j=c.type,speed=Math.hypot(c.vx,c.vy),hp=c.hp/c.maxHp;g.save();g.translate(c.x,c.y);g.rotate(c.a);
 const size=W.Dynamics?.dimensions(j);
 const len=size?size[0]*2:51,wide=size?size[1]*2:29;
 g.fillStyle='#03050a8d';g.fillRect(-len/2+3,-wide/2+5,len+10,wide+7);
 if(c.glow&&c.hp>0){g.fillStyle=c.glow+'50';g.fillRect(-len/2-7,-wide/2-7,len+14,wide+14);}
 // Height above this road, not altitude. A hill must not separate a car from its hit box.
 const lift=Math.max(0,(c.z||0)-(c.roadZ||0));
 if(lift){const scale=1+lift*.004;g.translate(-Math.sin(c.a)*lift*.48,-Math.cos(c.a)*lift*.48);g.scale(scale,scale);}
 if(c.hp<=0){g.fillStyle='#180f17';g.fillRect(-len/2,-wide/2,len,wide);g.fillStyle='#be604660';g.fillRect(-len/5,-wide/3,len*.32,wide*.65);g.restore();return;}
 const range=c.highBeam?230:130,broken=W.Dynamics.brokenLamps(c);
 const lum=g.createLinearGradient(15,0,range,0);lum.addColorStop(0,'#ffedb982');lum.addColorStop(1,'#fff3db00');
 g.fillStyle=lum;
 for(const side of [-1,1])if(!(broken&(side<0?1:2))){
  const y=side*wide*.33;
  g.beginPath();g.moveTo(len*.41,y-4);g.lineTo(range,y-36);g.lineTo(range,y+36);g.lineTo(len*.41,y+4);g.fill();
 }
 for(const x of [-len*.29,len*.28])for(const y of [-wide*.47,wide*.47]){g.fillStyle='#0a0b12';g.fillRect(x-7,y-4,14,8);g.fillStyle='#454853';g.fillRect(x-4,y-2,8,4);}
 g.fillStyle=hp<.36?'#584546':c.hit?'#fff0d4':c.paint||p.color;g.beginPath();g.moveTo(-len/2+4,-wide/2);g.lineTo(len/2-7,-wide/2);g.lineTo(len/2,-wide/2+5);g.lineTo(len/2,wide/2-5);g.lineTo(len/2-7,wide/2);g.lineTo(-len/2+4,wide/2);g.lineTo(-len/2,-wide/2+5);g.closePath();g.fill();
 g.fillStyle='#1a1f31';if(j===1){g.fillRect(-24,-11,21,22);g.fillStyle='#c4a66a';g.fillRect(-19,-3,16,6);}else if(j===2){g.fillStyle='#b2beda';g.fillRect(-25,-12,25,24);}
 if(c.rivalName&&j===3){
  g.fillStyle='#ffefc5';g.fillRect(-19,-10,35,4);g.fillRect(-19,6,35,4);
  if(c.windup){g.rotate(c.windup.side*1.92);g.fillStyle='#ffb642';g.fillRect(26,-3,68,6);g.rotate(-c.windup.side*1.92);}
 }
 if(j===3){g.fillStyle='#303b32';g.fillRect(-len/2+2,-wide*.41,3,wide*.82);g.fillStyle='#d7a957';g.fillRect(9,-3,12,6);}
 const cab=j===0?-10:j===3?-13:0;g.fillStyle='#22394b';g.fillRect(cab,-wide*.38,17,wide*.76);g.fillStyle='#a4cedb';g.fillRect(cab+12,-wide*.34,6,wide*.68);g.fillStyle='#f9ebd14d';g.fillRect(-len/2+3,-wide/2+2,len-9,2);
 // Keep the chase-view roof markings and silhouettes legible on the tactical map.
 if(j===0){
  g.fillStyle='#331f36';g.fillRect(-23,1,45,3);
  g.fillStyle='#ffdf9c';g.fillRect(-23,5,45,1);
  g.fillStyle='#191b2a';for(let x=-14;x<-6;x+=2)g.fillRect(x,-9,1,18);
 }else if(j===1){
  g.fillStyle='#352638';g.fillRect(-2,-12,4,24);
  g.fillStyle='#ffbc48';for(const y of [-11,5])g.fillRect(-2,y,4,6);
 }else if(j===2){
  g.fillStyle='#50495d';for(let x=-21;x<-9;x+=3)g.fillRect(x,-6,1.5,12);
 }else if(j===3&&!c.rivalName){
  g.fillStyle='#f4bf60';for(const y of [-5,-2])g.fillRect(-17,y,15,1.6);
 }else if(j===4){
  g.fillStyle='#291c40';g.fillRect(-29,-12,37,24);
  g.fillStyle='#436380';g.fillRect(-30,-11,4,22);
  g.fillStyle=c.alt>0?'#735a88':'#6bfafa';
  for(const x of [-19,-5])g.fillRect(x,-4,7,8);
 }else if(j===5){
  g.fillStyle='#392d36';g.fillRect(-33,-16,24,32);
  for(const y of [-13,3]){
   g.fillStyle='#974932';g.fillRect(-32,y,20,10);
   g.fillStyle='#c5aa85';for(const x of [-29,-16])g.fillRect(x,y,2,10);
  }
  g.fillStyle='#665a52';g.fillRect(31,-20,6,40);
  g.fillStyle='#ffcd62';for(let y=-19;y<19;y+=7)g.fillRect(33,y,4,3);
 }else if(j===6){
  g.fillStyle='#96ffe6';g.fillRect(-26,-4,28,8);
  g.fillStyle='#1f6d68';g.fillRect(-22,-2,20,4);
  g.fillStyle='#ffd86b';g.fillRect(4,-9,5,18);
 }else if(j===7){
  g.fillStyle='#2a2730';g.fillRect(8,-7,13,14);
  g.fillStyle='#ffbf54';g.fillRect(10,-5,9,10);
  g.fillStyle='#d5d4d8';for(const y of [-15,12])g.fillRect(-14,y,24,3);
 }else if(j===8){
  g.fillStyle='#1c1823';g.fillRect(-20,-13,5,26);g.fillRect(-10,-8,8,16);
  for(let i=0;i<12;i++)for(const y of [-18,14])g.fillRect(i*5-29,y+(i&1)*2,5,2);
  g.fillStyle=c.fareRush>0?'#95ffec':'#ffe16f';g.fillRect(-9,-6,6,12);
 }else if(j===9){
  g.fillStyle='#232032';g.fillRect(-34,-17,4,34);
  for(let x=-24;x<-9;x+=4)g.fillRect(x,-12,3,24);
  g.fillStyle=c.tiltWindow>0?'#ffe568':'#50ffe3';
  for(const side of [-1,1]){g.fillRect(-7,side*15-1,25,2);g.fillRect(13,side*13-1,13,2);}
 }else if(j===10){
  g.fillStyle='#253348';g.fillRect(13,-18,11,36);g.fillRect(-36,-18,45,36);
  g.fillStyle='#f3e6b5';g.fillRect(-34,-17,49,34);
  g.fillStyle='#bba981';for(let x=-28;x<10;x+=6)g.fillRect(x,-15,1.5,30);
  for(const y of [-12,-7,7,12])circle(13,y,2,'#ff982a');
  if(c.stopPaddle>0){circle(3,-29,9,'#fff');circle(3,-29,7,'#d31e24');g.fillStyle='#fff';g.fillRect(-2,-30,10,2);}
 }
 if(hp<.75){g.strokeStyle='#20141caa';g.lineWidth=2;g.beginPath();g.moveTo(-len*.3,8);g.lineTo(-3,12);g.lineTo(8,3);g.lineTo(15,7);g.stroke();}
 if(hp<.5){g.fillStyle='#18171e';g.fillRect(len*.27,-wide*.34,10,wide*.59);g.fillStyle='#a7adb4';for(let i=0;i<3;i++)g.fillRect(len*.29+i*3,-wide*.27,1.4,wide*.45);}
 g.fillStyle=p.accent;g.fillRect(len/2-2,-wide/2+4,4,4);g.fillRect(len/2-2,wide/2-8,4,4);g.fillStyle='#ff4965';g.fillRect(-len/2,-wide/2+4,3,4);g.fillRect(-len/2,wide/2-8,3,4);
 if(hp<.35){
  const side=c.doorSide||-1;
  g.fillStyle='#0e0d18';g.fillRect(cab+1,side*wide*.42-3,14,6);
  g.strokeStyle='#c2a896';g.lineWidth=2;g.beginPath();
  g.moveTo(-len/2-7,-wide*.43);g.lineTo(-len/2-1,wide*.43);g.stroke();
  if(hp<.2){
   g.strokeStyle='#b9a491';g.lineWidth=3;g.beginPath();g.moveTo(-len/2,6);g.lineTo(-len/2-14,10);g.stroke();
   if(!c.flight&&speed>42&&prefs.fx!=='calm'&&!reduceMotion?.matches){
    g.fillStyle='#ffc466';g.fillRect(-len/2-14-state.time*55%13,10,4,2);
   }
  }
 }
 if(speed>355){g.fillStyle='#ffb84e';g.fillRect(-len/2-9,-3,8,6);}g.restore();
 if(hp<.32){circle(c.x-8,c.y-3,8+Math.sin(state.time*10+c.id)*3,'#7a718153');circle(c.x-14,c.y-7,6,'#333b4a95');}
 const carrying=state.fuse?.holder===c.id&&!state.fuse.done;
 if(carrying){g.beginPath();g.arc(c.x,c.y,37,0,2*PI);g.strokeStyle='#ff6741';g.lineWidth=4;g.stroke();}
 if(c.id&&(state.matchRules||state.eventId)&&c.cloak>0)return;
 const marked=state.crown?.id===c.id&&!(c.cloak>0);
 if(marked){
  g.beginPath();g.arc(c.x,c.y,43,-PI/2,2*PI*(state.crown.end-state.time)/state.crown.span-PI/2);
  g.strokeStyle='#ffca35';g.lineWidth=4;g.stroke();
 }
 const ally=W.allies?.(state,viewCarId(),c.id),place=state.race?.standings.indexOf(c.id)+1;
 const pal=c.id!==viewCarId()&&!!state.humans?.includes(c.id);
 const text=carrying?'FUSE':marked?'CROWN  '+carLabel(c.id):c.safeUntil>state.time?'PROTECTED':state.rematch===c.id?'REMATCH  '+carLabel(c.id):c.vendetta?'× '+carLabel(c.id):ally?'ALLY · '+carLabel(c.id):place?place+'. '+carLabel(c.id):carLabel(c.id);
 const label=pal&&text.includes(carLabel(c.id))?'◆ '+text:text;
 if(mode!=='garage'){g.font='800 12px '+TYPE;g.textAlign='center';g.strokeStyle='#050710';g.lineWidth=3;g.strokeText(label,c.x,c.y-28-lift*.48);g.fillStyle=ally?'#62f1d7':pal?'#6cb4ff':marked?'#ffca35':state.rematch===c.id?'#6efff4':c.vendetta?'#ff9c45':c.id!==myCarId()&&!ally?'#ffe6e1':'#9fffe4';g.fillText(label,c.x,c.y-28-lift*.48);g.fillStyle='#151722';g.fillRect(c.x-16,c.y-24,32,3);g.fillStyle=c.id!==myCarId()&&!ally?'#ee7e91':'#79f3cb';g.fillRect(c.x-16,c.y-24,32*hp,3);}
}
const fossilFloor=document.createElement('canvas');fossilFloor.width=W.WIDTH;fossilFloor.height=W.HEIGHT;
{
 const f=fossilFloor.getContext('2d');
 f.fillStyle='#34322d';f.fillRect(0,0,W.WIDTH,W.HEIGHT);
 f.fillStyle='#3f474c';f.fillRect(170,96,1190,727);
 f.fillStyle='#55564d';f.fillRect(558,252,485,426);
 f.fillStyle='#353d40';f.fillRect(105,393,1300,128);
 f.strokeStyle='#b4a470';f.lineWidth=3;f.strokeRect(173,99,1184,721);
 f.setLineDash([17,13]);f.strokeRect(207,136,1113,646);f.setLineDash([]);
 f.fillStyle='#e5bd79';f.font='800 18px '+TYPE;f.textAlign='center';
 f.fillText('GIFT SHOP',452,341);f.fillText('VOLCANO',781,314);f.fillText('PARK LOOP',752,774);
}
function lotPaint(){
 g.fillStyle='#392c37';g.fillRect(0,0,W.WIDTH,W.HEIGHT);
 g.fillStyle='#79413c';g.fillRect(0,394,W.WIDTH,142);
 g.fillStyle='#deac73';
 for(let x=130;x<1500;x+=165)for(let y=150;y<860;y+=105){
  if(y<390||y>540)g.fillRect(x,y,105,3);
 }
 g.font='800 18px '+TYPE;g.textAlign='center';
 g.fillText('PROJECTION',599,217);g.fillText('BACK LOT',1230,331);
 g.fillText('↑ BYPASS',926,86);g.fillText('↓ BYPASS',926,850);
}
// Only high-refresh displays need intermediate poses. The world, replay,
// hit tests and input all stay on the same 60 Hz clock. Share static map
// data and keep render identities stable so tire marks and springs persist.
const motionFrames=new WeakMap();
let fastFrames=0;
function rememberMotion(s){
 if(!window.LCRMotion)return;
 let m=motionFrames.get(s);
 if(!m){m=window.LCRMotion.create();motionFrames.set(s,m);}
 m.capture(s);
}
function motionFrame(s,alpha){return motionFrames.get(s)?.view(s,alpha)||s;}
function tacticalAim(s,p){
 if(!p.hp||mode!=='playing'||intro||finale||gunsOff()||W.attackLock(s,p)||Panels?.jammed(p))return;
 const gun=W.triggerWeapon(p),ink=W.gunColor(gun),a=W.shotHeading(s,p,gun);
 if(gun==='seeker'){
  const lock=W.lockOn(s,p);
  if(lock){g.strokeStyle=ink;g.lineWidth=3;g.strokeRect(lock.x-33,lock.y-33,66,66);}
 }
 if(gun==='remote')return;
 const spread=gun==='scatter'?2:0;
 g.save();g.lineWidth=2.5;g.strokeStyle=ink;g.lineCap='round';
 for(let i=-spread;i<=spread;i++){
  const heading=a+i*W.spreadStep,x=p.x+31*Math.cos(a),y=p.y+31*Math.sin(a);
  const u=Math.cos(heading),v=Math.sin(heading);
  g.beginPath();g.moveTo(x+u*87,y+v*87);g.lineTo(x+u*102,y+v*102);
  if(!i){g.moveTo(x+u*94-v*6,y+v*94+u*6);g.lineTo(x+u*94+v*6,y+v*94-u*6);}
  g.stroke();
 }
 g.restore();
}
// Keep the selected car clear of the sign without starting the 3D renderer.
function tacticalPreview(player,preview){
 const x=preview?pw*.5:pw*.715,y=preview?(preview+106)*.5:ph*.41;
 const radius=preview?(preview-106)*.47:Math.min(pw*.19,ph*.205);
 g.save();g.fillStyle='#0a0c19a1';g.fillRect(0,0,pw,ph);g.translate(x,y);g.scale(radius/52,radius/52);
 circle(0,1,52,'#090c14');circle(0,0,51,'#ffbf39');circle(0,0,50,'#141825');
 const face=g.createLinearGradient(-32,-46,31,47);
 face.addColorStop(0,'#5d6573');face.addColorStop(.48,'#303748');face.addColorStop(1,'#171927');
 circle(0,0,45,face);
 g.save();g.fillStyle='#ffcf69';
 for(let i=0;i<48;i++){g.fillRect(-.5,46,1,i%4?1.5:3.5);g.rotate(PI/24);}
 g.restore();
 car({...player,x:0,y:0,z:0,roadZ:0,a:-.24-garageOrbit});
 g.restore();return {x,y};
}
function drawTactical(delta,state,preview){
 const vid=viewCarId(),player=state.cars[vid]||state.cars[0];g.setTransform(dpr,0,0,dpr,0,0);g.fillStyle='#0a0c15';g.fillRect(0,0,pw,ph);
 const base=mode==='garage'?Math.max(pw/1540,ph/930)*1.04:Math.max(Math.min(pw/1190,ph/685),pw<600?.66:.46);
 zoom=base;const tx=mode==='garage'?820:player.x+player.vx*.19,ty=mode==='garage'?460:player.y+player.vy*.19;if(mode==='garage'||mode==='help'&&helpReturn==='garage'){cx=state.full?player.x:820;cy=state.full?player.y:460;}else{cx+=(tx-cx)*Math.min(1,delta*7);cy+=(ty-cy)*Math.min(1,delta*7);}
 const range=(val,span,max)=>span>=max/2?max/2:limit(val,span,max-span);
 const b=W.bounds(state);
 const mx=b.left+range(cx-b.left,pw/(2*zoom),b.width),my=b.top+range(cy-b.top,ph/(2*zoom),b.height);
 g.save();g.translate(pw/2-mx*zoom,ph/2-my*zoom);g.scale(zoom,zoom);
 if(state.full)atlas.tactical(g,state,vid);
 else if(state.arena==='drivein')lotPaint();else g.drawImage(state.arena==='fossil'?fossilFloor:floor,0,0);
 if(mode==='garage'){g.restore();return tacticalPreview(player,preview);}
 if(state.air?.bus&&!state.air.collected){
  const b=state.air.bus,ink=state.air.repeat?'#8cffee':'#ffce3f';
  circle(b.x,b.y,58,ink+'44');
  g.save();g.setLineDash([15,6]);g.lineWidth=7;g.strokeStyle=ink;
  g.beginPath();g.arc(b.x,b.y,54,0,PI*2);g.stroke();g.restore();
  g.fillStyle='#201829';g.fillRect(b.x-22,b.y-16,44,32);
  g.fillStyle=ink;g.font='900 22px '+TYPE;g.textAlign='center';g.fillText('13',b.x,b.y+7);
 }
 for(const pad of state.pads||[])laneArrows(pad);
 for(const q of state.props)if(!q.style)prop(q);
 if(state.night?.sites)atlas?.danger?.(g,state,x=>x,y=>y,1,true);
 for(const z of state.zones){g.fillStyle='#211b2190';g.fillRect(z.x-20,z.y-16,40,31);for(let i=0;i<6;i++)g.fillStyle=i%2?'#886252':'#b6875c',g.fillRect(z.x-22+i*8,z.y-10+(i%3)*8,9,10);}
 for(const p of state.pickups)pickDraw(p,state.time);
 for(const f of state.fires||[]){
  circle(f.x,f.y,f.r,'#ff5d2855');circle(f.x,f.y,f.r*.6,'#ffc64088');
 }
 for(const k of state.strikes||[]){const u=limit((state.time-k.from)/(k.at-k.from),0,1),col=k.kind==='survey'?'#ffb22f':'#ff5a1f';circle(k.x,k.y,k.r,col+'33');circle(k.x,k.y,k.r*u,col+'77');}
 for(const c of state.cars)if(c.hp>0&&c.bossAct&&c.bossKind!=='surveyor'){const q=c.bossAct,u=limit((state.time-q.from)/(q.until-q.from),0,1),col=c.bossKind==='kiln'?'#ff5a1f':c.bossKind==='tide'?'#26f0dd':'#5c7dff';circle(c.x,c.y,q.r,col+'2e');circle(c.x,c.y,q.r*u,col+'66');}
 for(const m of state.mines){
  if(m.kind==='mine'){circle(m.x,m.y,18,'#ff4a3333');circle(m.x,m.y,10,'#3b2a2d');circle(m.x,m.y,5,'#ff6638');}
  else{circle(m.x,m.y,16,'#e266ff33');circle(m.x,m.y,9,'#dc8df3');circle(m.x,m.y,4,'#2c113b');}
 }
 for(const b of state.remotes||[]){
  const ink=W.supplies.remote.color;
  if(b.owner===vid&&W.triggerWeapon(player)==='remote'){
   g.save();g.setLineDash([9,9]);g.lineWidth=2.6;g.strokeStyle=ink;
   g.beginPath();g.arc(b.x,b.y,b.radius??W.supplies.remote.blastR,0,PI*2);g.stroke();g.restore();
   circle(b.x,b.y,W.supplies.remote.selfR,ink+'26');
  }
  circle(b.x,b.y,12,ink);circle(b.x,b.y,8,'#251424');circle(b.x,b.y,4,'#fff0c6');
 }
 for(const h of state.hulks||[])car(h);
 for(const c of state.cars){
  if(!c.hp&&state.hulks)continue;
  if(c.hp&&c.tow){
   const t=state.cars[c.tow.id];g.strokeStyle='#ffc365';g.lineWidth=4;
   g.beginPath();g.moveTo(c.x,c.y);g.lineTo(t.x,t.y);g.stroke();
  }
  if(!c.z)car(c);
 }
 for(const c of state.cars)if(c.z&&(c.hp||!state.hulks))car(c);
 tacticalAim(state,player);
 for(const h of state.hazards||[]){
  if(h.kind==='slagVent'){circle(h.x,h.y,h.r||68,h.state==='active'?'#ff5a22bb':h.state==='warn'?'#ffae4277':'#4a241c55');}
  else if(h.kind==='lightning'){circle(h.x,h.y,h.r||72,h.state==='active'?'#8ceeffbb':h.state==='warn'?'#66d8ff66':'#284b6844');}
  else if(h.kind==='spotlight'&&h.cx!==undefined){circle(h.cx,h.cy,h.r||82,'#fff2a644');}
  else if(h.kind==='tram'&&h.cx!==undefined){g.fillStyle='#ffb642';g.fillRect(h.cx-56,h.y-22,112,44);}
  else if(h.kind==='jet')atlas?.jet?.(g,h.x,h.y,h.a||0,1,h.power);
 }
 window.LCRShows?.mark(state,circle);
 for(const a of state.arcs||[]){
  g.strokeStyle=a.color||'#66e3ff';g.lineWidth=3.5;g.beginPath();g.moveTo(a.x1,a.y1);g.lineTo(a.x2,a.y2);g.stroke();
 }
 for(const b of state.shots){
  const gun=W.shotGun(b),standard=gun==='standard';
  const age=W.shotAge(b);
  const len=standard?.021:limit(age,0,gun==='rail'?.15:gun==='scatter'?.055:.085);
  g.lineWidth=gun==='rail'?6:standard?2.5:4;g.strokeStyle=W.shotColor(b);
  g.beginPath();g.moveTo(b.x-b.vx*len,b.y-b.vy*len);g.lineTo(b.x,b.y);g.stroke();
  if(!standard){circle(b.x,b.y,gun==='mortar'?8:5,g.strokeStyle);circle(b.x,b.y,2.6,'#fff5da');}
 }
 for(const e of flashes){
  const t=(state.time-e.time)/e.life,r=(e.type==='shock'?e.r*.78:e.type==='wreck'?58:e.type==='spark'?18:35)*(t+.28);
  g.globalAlpha=(1-t)*.85;g.strokeStyle=e.color;g.lineWidth=3;g.beginPath();g.arc(e.x,e.y,r,0,PI*2);g.stroke();
  if(e.type==='wreck'||e.type==='spark')circle(e.x,e.y,r*.8,e.color+'77');
 }
 g.globalAlpha=1;
 for(const p of state.crumbs){g.globalAlpha=Math.min(1,p.life*2);g.fillStyle=p.color;g.fillRect(p.x,p.y,p.k,p.k*.77);}g.globalAlpha=1;g.restore();
 const vg=g.createRadialGradient(pw*.5,ph*.44,Math.min(pw,ph)*.2,pw*.5,ph*.48,Math.hypot(pw,ph)*.56);vg.addColorStop(0,'#05071400');vg.addColorStop(.65,'#0407111a');vg.addColorStop(1,'#03040ccc');g.fillStyle=vg;g.fillRect(0,0,pw,ph);
 mapDraw();
 return {x:pw/2+(player.x-mx)*zoom,y:ph/2+(player.y-my)*zoom-19};
}
const mphOf=c=>Math.round(Math.hypot(c.vx,c.vy)*.28);
function mapDraw(){
 if(mode==='garage'||mode==='help'||pw<260||ph<150||intro)return;
 const vid=viewCarId();
 const round=roomForDial();
 hudAttr($('heads'),'data-dial',String(round));
 if(state.full){
  if(mode!=='playing')return;
  const w=(pw-radarInset)/dash,h=ph/dash;
  g.save();g.scale(dash,dash);
  if(round)atlas.dial(g,w,h,{mph:mphOf(viewCar()),boosting});
  atlas.radar(g,state,w,h,padHint.hidden?touchMode()?'MAP':w<600||keyName('map').length>3?keyName('map').toUpperCase():keyName('map').toUpperCase()+' MAP':'VIEW',tactical,round?atlas.DIAL*2+12:0,vid);
  g.restore();
  return;
 }
 const width=pw<600||ph<320?99:158,height=width*W.HEIGHT/W.WIDTH;
 const scale=width/W.WIDTH;
 g.save();g.scale(dash,dash);g.translate((pw-radarInset)/dash-width-10,ph/dash-height-10);
 g.fillStyle='#17140fee';g.fillRect(0,0,width,height);
 g.strokeStyle='#f2b21b';g.lineWidth=2;g.strokeRect(0,0,width,height);
 for(const p of state.props){
  if(p.broken||!['wall','gate','fountain','scenery'].includes(p.kind))continue;
  g.fillStyle=p.kind==='gate'?'#ff829c':'#77716a';
  g.fillRect(p.x*scale,p.y*scale,Math.max(1,p.w*scale),Math.max(1,p.h*scale));
 }
 for(const p of state.pads||[])laneArrows(p,scale);
 for(const p of state.pickups)if(p.ready<=state.time)supplyIcon(p.kind,p.x*scale,p.y*scale,width>110?3.65:2.9);
 for(const m of state.mines)circle(m.x*scale,m.y*scale,2,'#d272ff');
 for(const c of state.cars)if(c.id!==vid&&c.hp>0){
  if(state.matchRules&&c.cloak>0)continue;
  if(state.rematch===c.id&&!(c.safeUntil>state.time)){
   const x=c.x*scale,y=c.y*scale;
   g.fillStyle='#6efff4';g.beginPath();g.moveTo(x-6,y);g.lineTo(x,y-6);g.lineTo(x+6,y);g.lineTo(x,y+6);g.closePath();g.fill();
  }
  if(state.crown?.id===c.id)circle(c.x*scale,c.y*scale,6,'#ffca35');
  if(state.fuse?.holder===c.id)circle(c.x*scale,c.y*scale,6,'#ff4b21');
  circle(c.x*scale,c.y*scale,c.rivalName?3:2.2,state.fuse?'#fff9c9':c.rivalName?'#ffc054':'#ff6482');
 }
 const car=state.cars[vid]||state.cars[0];
 g.translate(car.x*scale,car.y*scale);g.rotate(car.a);
 g.beginPath();g.moveTo(6,0);g.lineTo(-4,4);g.lineTo(-2,0);g.lineTo(-4,-4);g.closePath();
 g.lineWidth=2.5;g.strokeStyle='#07141a';g.stroke();g.fillStyle='#fff8dd';g.fill();g.restore();
}
let tactical=prefs.camera==='tactical',hood=prefs.camera==='hood',hud='',boosting=false;
const hudPrev=[],drawOpts={w:0,h:0,dt:0,preview:0,flashes:null,shake:0,boosting:false,reduce:false,calm:false,orbit:0,mode:'garage',rear:false,hood:false,lookX:0,lookY:0,dash:1,viewCar:0};
const camToggle=$('camera');
const cameraName=()=>tactical?'Tactical':hood?'Hood':'Chase';
// Tactical stays one press from Chase, where it has always been.
function toggleCamera(){
 prefs.camera=tactical?'hood':hood?'chase':'tactical';tactical=prefs.camera==='tactical';hood=prefs.camera==='hood';
 savePrefs();dirty=true;const p=viewCar();cx=p.x;cy=p.y;
 hudText('camera',cameraName());camToggle.setAttribute('aria-pressed',String(tactical||hood));syncMirror();
 viewX=viewY=0;syncPointer();
 if(mode==='playing')toast(cameraName().toUpperCase()+' CAMERA',.9);
}
const looksBack=()=>mode==='playing'&&!photoOn&&!tactical&&!finale&&(keys.has('z')||mouse.has('rear'));
camToggle.onclick=toggleCamera;
refreshSettings();
window.addEventListener('keydown',e=>{if(roomInputFocused())return;if(!photoOn&&mode!=='help'&&mode!=='settings'&&!holdUntil&&!e.repeat&&keyOf(e)==='c'){e.preventDefault();toggleCamera();}});
function draw(delta,capture=false){
 const vid=viewCarId();
 if(mode==='map'){atlas.chart(state,vid);return;}
 // Assigning either canvas dimension clears its pixels. Resize only as part
 // of the repaint, so opening the touch controls never blanks the HUD.
 dpr=Math.min(window.devicePixelRatio||1,1.7)*(window.LCRRoad?.sharpness?.()??1);
 // Spend the extra pixels only on the export, with a ceiling for small devices.
 if(capture)dpr=Math.max(dpr,Math.min(3,1920/Math.max(pw,ph)));
 const width=Math.round(pw*dpr),height=Math.round(ph*dpr);
 if(cv.width!==width)cv.width=width;if(cv.height!==height)cv.height=height;
 if(flashes.length){let n=0;for(let i=0;i<flashes.length;i++)if(state.time-flashes[i].time<flashes[i].life)flashes[n++]=flashes[i];flashes.length=n;}
 if(mode==='replay'){g.setTransform(dpr,0,0,dpr,0,0);drawReplay(delta);return;}
 const overhead=tactical&&!photoOn||!window.LCR3D;let aim;
 const smooth=fastFrames>=4&&mode==='playing'&&!photoOn&&!hitStop&&!holdUntil&&!finale&&!mp.active;
 const still=photoOn&&photoClip&&(photoFrom==='replay'||photoClip.tick<photoClip.ticks)?photoClip:null;
 const frameFX=still?sampleReplay(still):flashes;
 const baseView=still?still.view:motionFrames.has(state)?motionFrame(state,smooth?limit(acc*60,0,1):1):state;
 const view=mp.active&&mp.role==='guest'?mpRenderView(baseView):baseView;
 const card=mode==='garage'&&pw<=820&&ph>=pw?(!looksOpen&&$('turnPick')||$('menu').firstElementChild):null;
 const preview=card?.offsetTop||0;
 if(overhead)aim=drawTactical(delta,view,preview);
 else {
  g.setTransform(dpr,0,0,dpr,0,0);
  drawOpts.w=pw;drawOpts.h=ph;drawOpts.dt=delta;drawOpts.preview=preview;drawOpts.flashes=frameFX;drawOpts.shake=shake;
  drawOpts.boosting=boosting&&mode==='playing'||mode==='garage'&&trying?.kind==='flame';drawOpts.reduce=!!reduceMotion?.matches;drawOpts.calm=prefs.fx==='calm';
  drawOpts.orbit=photoOn?photoOrbit:mode==='garage'?garageOrbit:0;
  drawOpts.dash=dash;drawOpts.rear=looksBack();drawOpts.lookX=viewX;drawOpts.lookY=viewY;drawOpts.hood=hood&&!photoOn&&!finale&&viewCar().hp>0&&mode!=='garage';
  drawOpts.photo=photoOn;drawOpts.capture=capture;drawOpts.focus=photoOn&&photoFocus;drawOpts.photoZoom=photoZoom;drawOpts.photoTilt=photoTilt;
  drawOpts.intro=!!intro||!!holdUntil||!!finale;
  drawOpts.viewCar=still?still.target:vid;
  drawOpts.mode=photoOn&&photoFrom==='garage'||mode==='help'&&helpReturn==='garage'||mode==='settings'&&settingsReturn==='garage'?'garage':mode;
  aim=window.LCR3D.draw(g,view,drawOpts);
  if(!photoOn)mapDraw();
 }
 syncMirror();
 const vc=view.cars[vid]||view.cars[0];
 if(mode==='playing'&&prefs.mirror&&!tactical&&!intro&&!(mp.active&&mp.spectating))drawRearView(view,aim?.nose??aim?.heading??vc.a,vid);
 if(mode==='playing'&&!mp.spectating&&(impact.out||impact.in)){
  const h=impact.in;
  const incoming=h?{...h,angle:overhead?h.bearing+PI*.5:h.bearing-(aim?.heading??vc.a)}:null;
  const panels=h?.until>state.time?impactPanels():null;
  drawImpactOverlay(g,pw,ph,{out:impact.out,in:incoming,aim,panels},state.time,!!reduceMotion?.matches);
  const extra=incoming?incomingSectors.filter(q=>Math.abs(Math.atan2(Math.sin(q.bearing-h.bearing),Math.cos(q.bearing-h.bearing)))>.35):incomingSectors;
  if(extra.length)drawDamageEdges(g,pw,ph,extra,overhead?-PI*.5:(aim?.heading??vc.a),state.time,!!reduceMotion?.matches);
 }
}

// What the current boss is about to do, if it would reach the player.
function bossCue(s){
 const p=viewCar(s),b=s.cars[1];
 for(const k of s.strikes||[]){
  const t=k.at-s.time;
  if(t<0||Math.abs((p.z||0)-(k.z||0))>28)continue;
  if(Math.min(Math.hypot(p.x-k.x,p.y-k.y),Math.hypot(p.x+p.vx*t-k.x,p.y+p.vy*t-k.y))<k.r+12)return k.kind==='survey'?'MARKED. MOVE':'FALLING SLAG. MOVE';
 }
 if(b?.hp>0&&b.bossAct&&b.bossKind!=='surveyor'){
  const t=b.bossAct.until-s.time,dx=p.x-b.x,dy=p.y-b.y;
  // A driver boosting into the ring needs a warning before crossing its rim.
  if(t>=0&&(Math.hypot(dx,dy)<b.bossAct.r+30||Math.hypot(dx+p.vx*t,dy+p.vy*t)<b.bossAct.r+12))
   return b.bossKind==='kiln'?'FURNACE. BACK AWAY':b.bossKind==='tide'?'TIDAL WAVE. BACK AWAY':'LOCKDOWN. BACK AWAY';
 }
 return '';
}
// A side or rear strike can start out of sight. Project first contact
// with the same 38-unit radius as the collision resolver. Only call a
// hard hit that the other driver is delivering, never our own reverse.
function ramCue(s){
 const vid=viewCarId(),p=s.cars[vid]||s.cars[0];
 if(!(s.matchRules||s.onslaught&&!s.rush)||!p.hp||p.flight||p.backAt||p.frozen>0)return '';
 const ca=Math.cos(p.a),sa=Math.sin(p.a);
 let soon=.62,warning='';
 for(const r of s.cars){
  if(r.id===vid||!r.hp||r.cloak>0||r.flight||(window.LCRArenas?.apart?.(s,r,p)??Math.abs((r.z||0)-(p.z||0)))>35)continue;
  const x=r.x-p.x,y=r.y-p.y,d2=x*x+y*y;
  if(d2>520**2||d2<=38**2||x*ca+y*sa>.36*Math.sqrt(d2))continue;
  const vx=r.vx-p.vx,vy=r.vy-p.vy,closing=-x*vx-y*vy;
  if(closing<=0)continue;
  const gap=d2-38**2,disc=closing*closing-(vx*vx+vy*vy)*gap;
  if(disc<(38*155)**2)continue;
  const hit=Math.sqrt(disc),t=gap/(closing+hit);
  if(t>=soon||p.ram>t||r.ram>t||p.shield>t||p.safeUntil>s.time+t||r.safeUntil>s.time+t)continue;
  if(-r.vx*(x+vx*t)-r.vy*(y+vy*t)<hit*.5||W.coverBetween(s,p,r))continue;
  const side=y*ca-x*sa;
  warning=Math.abs(side)<.58*Math.sqrt(d2)?'RAM FROM BEHIND':side>0?'RAM FROM RIGHT':'RAM FROM LEFT';
  soon=t;
 }
 return warning;
}
// Predict the closest approach over the next fraction of a second.
function hazardCue(s){
 const p=viewCar(s);
 for(const h of s.hazards||[]){
  if(h.kind==='jet'){
   const say=window.LCRAirfield?.cue(h,p);
   if(say)return say;
   continue;
  }
  const tram=h.kind==='tram',bolt=h.kind==='lightning';
  if(tram?h.cx===undefined:bolt?h.state!=='warn':h.kind!=='slagVent'||h.state==='idle'||!h.state)continue;
  if(Math.abs((p.z||0)-(h.baseZ||0))>=(tram?28:bolt?45:30))continue;
  const dx=p.x-(tram?h.cx:h.x),dy=p.y-h.y;
  const vx=p.vx-(tram?h.dir*(h.speed||220):0),vy=p.vy;
  const t=limit(-(dx*vx+dy*vy)/Math.max(1,vx*vx+vy*vy),0,.76);
  if(tram){
   if(p.draft>0&&p.draft<.45&&!p.breaker&&!(p.routeReady>s.time))return 'DRAFT. HOLD THE LINE';
   if(Math.abs(dx+vx*t)<75&&Math.abs(dy+vy*t)<45)return 'TRAM. CLEAR THE TRACK';
  }else if(Math.hypot(dx+vx*t,dy+vy*t)<(h.r||72)+15)return bolt?'LIGHTNING. MOVE':'SLAG VENT. VEER AWAY';
 }
 return '';
}
const tacticsKeys=[['Freeze',45,'freeze','LB'],['Shield',40,'shield','↑'],['Mine',30,'mine','↓'],['Hop',25,'hop','RS↑'],['Rear',20,'rear','RS↓']];
function returnReady(p,shot){
 if(!shot||shot.kind!=='seeker'||shot.returned||mp.active&&(mp.paused||mp.spectating||mp.waiting||mp.reconnecting))return false;
 const lead=mp.active&&mp.role==='guest'?mp.predictedLead||0:0;
 return shot.eta<shot.life&&shot.eta+lead<=W.RETURN_WINDOW&&W.shieldReady(state,p);
}
const shieldThaw=c=>c.frozen>0&&W.shieldReady(state,c);
function energyHud(v){
 const wait=Math.max(v.energyCool||0,v.empStall||0),lock=W.attackLock(state,v);
 for(const [action,base,key,pad] of tacticsKeys){
  const cost=W.energyCost?.(state,v,action.toLowerCase())??base;
  const btn=$('act'+action);
  if(!btn)continue;
  const hide=prefs.energyHud!=='all'&&action!=='Freeze'&&action!=='Shield';
  if(btn.hidden!==hide)btn.hidden=hide;
  const shield=action==='Shield',detonate=shield&&W.canPopShield(state,v);
  const delay=detonate?0:shield?W.shieldWait(v):Math.max(wait,v.frozen||0);
  const blocked=!v.hp?'wrecked':action==='Hop'?(W.hopGround(v)?'':'needs solid road'):
   lock==='gate'?'locked until gate 1':lock?'locked while protected':action==='Rear'&&Panels?.jammed(v)?'gun jammed':'';
  const ready=!blocked&&(detonate||!delay&&v.boost>=cost),cooling=delay>0;
  // Repeat the clock only when Shield has a different time left.
  hudAttr(btn,'data-shared',String(cooling&&action!=='Freeze'&&delay===Math.max(wait,v.frozen||0)));
  hudAttr(btn,'data-ready',String(ready));
  hudAttr(btn,'data-cooling',String(cooling));
  hudAttr(btn,'data-urgent',String(shield&&shieldThaw(v)));
  hudAttr(btn,'aria-label',blocked?action+', '+blocked:detonate?'Detonate Nova Shield':action+', '+cost+' boost, '+(cooling?(Math.ceil(delay*10)/10).toFixed(1)+'s cooldown':ready?'ready':'not enough boost'));
  btn.style.setProperty('--fill',(detonate?100:Math.min(100,v.boost/cost*100))+'%');
  hudText('key'+action,padHint.hidden?keyName(key):pad);
  hudText('cost'+action,detonate?'0':cooling?(Math.ceil(delay*10)/10).toFixed(1)+'s':String(cost));
 }
}
// Book the next frame first, so one bad frame can never stop the game.
let boostHeld=0,wasBoosting=false,nextWhoosh=0,nextLowArmor=0,nextWildCall=0,lastStorm=0,thunderAt=-1;
// One plate for the decisive information. A return countdown takes priority
// over the last opponent so the driver never misses the restart.
// Use match time so pause, load screens and replays can't age this hint.
let lastContact=0;
function findFight(p,now){
 if(!state.full||state.explore||state.sprint||state.fuse||state.rush||finale||!(state.matchRules||state.onslaught))return;
 if(!p.hp||p.backAt){lastContact=now;return;}
 let boss,nearest,range=Infinity;
 for(const c of state.cars){
  if(!c.id||c.hp<=0||c.backAt)continue;
  const d=Math.hypot(c.x-p.x,c.y-p.y);
  if(d<=650){lastContact=now;return;}
  if(c.cloak>0)continue;
  if(c.boss)boss=c;
  if(d<range){range=d;nearest=c;}
 }
 if(now-lastContact<=3.5)return;
 const drop=state.drop;
 return drop&&(drop.expires==null||drop.expires>now)?drop:boss||nearest;
}
// A brief exchange owns the radio until it ends or is cut off. It uses
// simulation time, including in a paused game. Never stack stale lines.
function exchange(kind,script,delay=0){
 if(!career.signal?.tuned||finale||state.duel&&kind!=='final')return;
 if(kind==='pact'&&banter)return;
 banter={kind,script,index:0,at:state.time+delay};
 audio?.warmNight?.(script.map(key=>'vo-'+key));
}
function finalPair(){
 const q=state.duel;
 if(!q?.script)return;
 const box=$('faceoff');
 audio?.cancelDialogue?.();banter=null;
 audio?.nightFx?.('arena',q.tied?.83:.56);
 audio?.setDuel?.(q.tied);
 drivers?.portrait($('faceYou'),q.mirror?undefined:q.player);drivers?.opponent($('faceThem'),state.cars[q.id]);
 hudAttr(box,'data-tied',String(q.tied));
 hudAttr(box,'data-side','');hudAttr(box,'data-small','false');
 hudText('faceLeft',driverName(0));hudText('faceRight',driverName(q.id));
 hudText('faceCount',state.campaign?'Chapter '+(bout+1)+'    •    Final two':(q.tied?'Series tied 1–1':'Final two')+'    •    Wrecks '+q.you+'–'+q.them);
 hudText('faceReply',q.tied?'Deciding wreck':'Last car running wins');
 if(q.boss){
  if(career.signal?.tuned&&!state.cars[q.id].enraged)match.wardenTaunt=audio?.voice?.('warden2');
 }
 else exchange('final',q.script,.31);
}
function nightTalk(){
 const now=state.time,q=state.duel,p=state.cars[0],box=$('faceoff');
 if(finale||intro){
  if(banter){audio?.cancelDialogue?.();banter=null;}
  box.hidden=true;return;
 }
 const radio=career.signal?.tuned;
 if(banter&&(!radio||!q&&p.backAt)){
  audio?.cancelDialogue?.();banter=null;
 }
 if(q){
  const hide=!!p.backAt||now-q.at>(banter?15:radio?5:4);
  if(box.hidden!==hide)box.hidden=hide;
  if(!hide)hudAttr(box,'data-small',String(now-q.at>3.6));
 }
 const b=banter;
 if(!b||now<b.at)return;
 if(b.index===b.script.length){banter=null;return;}
 if(b.kind==='pact'&&!state.night.pact){banter=null;return;}
 const key=b.script[b.index++],line=Night.lines[key];
 if(b.kind==='final'){
  const host=/^(name|versus|pa)/.test(key);
  hudAttr(box,'data-side',host?'':line.who===q.player?'you':'them');
  hudText('faceReply',host?line.text:'“'+line.text+'”');
 }else if(!drivers?.broadcast(state,key,true,line))return;
 audio?.cancelDialogue?.();
 audio?.dialogue?.('night-'+key);
 // The accepting driver jumps in on the radio tail. A betrayal interrupts
 // the conversation immediately, even before the response is due.
 const cut=b.kind==='pact'&&key.startsWith('offer');
 b.at=now+Math.max(1.07,line.seconds+(cut?-.13:.14));
}
function nightEvent(e){
 const n=state.night,vid=viewCarId(),p=viewCar(),type=e.type;
 if(type==='metalImpact'||type==='metalWall'||type==='roofSlide'||type==='collapseWarn'||type==='collapse'||type==='runaway'){
  const dx=e.x-p.x,dy=e.y-p.y,d=Math.max(1,Math.hypot(dx,dy)),pan=(dy*Math.cos(p.a)-dx*Math.sin(p.a))/d;
  const effect=(name,power,range=700)=>{
   if(d<range)audio?.nightFx?.(name,power*(1-d/range),pan*Math.min(1,d/160));
  };
  if(type==='metalImpact'||type==='metalWall'){
   const level=limit(e.speed/380,.43,1);
   effect(Night.crashSounds[e.kind],level);
   if(e.roll)effect('roll',.82);
   if(e.speed>305)effect('glass',.72,470);
   if(d<135&&e.kind==='t-bone')addShake(.26*level);
  }else if(type==='roofSlide'){
   effect('roof',.83);
   flash('spark',e.x,e.y,(e.z||0)+5,.48,'#ffb457');
   if(e.car===vid)addShake(.41);
  }else if(type==='collapseWarn'){
   effect('strain',.88,1300);
   audio?.warmNight?.(['fx-'+arenaMeta().id]);
   if(d<420||e.car===vid)toast(e.name.toUpperCase()+'! CLEAR THE STRIPES',1.48);
   else pushFeed(e.name.toUpperCase()+' IS COMING DOWN','gold',2.45);
  }else if(type==='collapse'){
   effect(arenaMeta().id,1,1500);
   if(d<620)addShake(.78*(1-d/740));
   flash('dust',e.x,e.y,(e.z||0)+3,.94,'#ebb36a');
   flash('spark',e.x,e.y,(e.z||0)+33,.45,'#ffbb46');
   if(e.explosive)flash('blast',e.x,e.y,(e.z||0)+18,.8,'#ff8d32');
  }else effect('wall',.81);
  return;
 }
 if(finale||state.duel)return;
 if(type==='pactFormed'&&n.pact){
  const a=state.cars[e.car].type,b=state.cars[e.ally].type;
  pushFeed(driverName(e.car)+' + '+driverName(e.ally)+' vs '+(e.target?driverName(e.target):'YOU'),'gold',3.45);
  if(!(n.radioAt>state.time)){
   n.radioAt=state.time+17;
   // Alternate commentary with a live conversation. The host also
   // reports every time the player is the one they have cornered.
   const report=!e.target||n.interview;
   n.interview=!report;
   exchange('pact',report?['feud'+state.cars[e.target].type]:['offer'+a,'join'+b],.14);
  }
 }else if(type==='pactBroken'&&banter?.kind==='pact'){
  banter=null;audio?.cancelDialogue?.();drivers?.endBulletin?.();
 }else if(type==='betrayal'){
  pushFeed(driverName(e.car)+' turned on '+driverName(e.target),'red',3.5);
  exchange('betrayal',['turn'+state.cars[e.car].type,'pa5']);
 }else if(type==='payback'&&e.car>0){
  pushFeed(driverName(e.car)+' got even with '+driverName(e.target),'gold',3);
  if(!banter&&!(n.revengeAt>state.time)){n.revengeAt=state.time+16;exchange('revenge',['pa6']);}
 }
}
// Keep the radio on the same game clock as the fight. A higher priority
// wreck can interrupt a report. Expired chatter never queues behind a duel.
function airCall(key,urgent=false){
 if(banter?.kind==='final'||banter&&!urgent)return false;
 if(urgent)banter=null;
 if(!drivers?.broadcast?.(state,key,urgent))return false;
 if(urgent)audio?.cancelDialogue?.();
 if(/^(call|behind|ahead)/.test(key))audio?.signalFx?.('dialIn',.32);
 else if(/^(news|leak)/.test(key)||key==='dial0')audio?.signalFx?.('tuner',.28);
 audio?.dialogue?.('air-'+key);return true;
}
function tickStation(){
 if(state.campaign&&state.night&&!state.boss&&!intro&&!finale&&!state.duel&&!match.spoken&&state.time>=3){
  const lead=state.cars[1];
  if(!banter&&lead.hp&&!(lead.cloak>0)&&career.signal?.tuned&&state.time<11){
   const script=['challenge'+lead.type];
   if(lead.type!==choice)script.push('answer'+choice);
   exchange('chapter',script);match.spoken=true;
  }
 }
 const a=state.air;
 if(!a||!career.signal.tuned||finale||intro||state.duel)return;
 const q=a.calls[0];if(!q||state.time<q.at)return;
 const driver=state.cars[q.id];
 if(state.time>q.expires||q.key==='dial5'&&a.collected||driver&&(!driver.hp||driver.cloak>0)||airCall(q.key))a.calls.shift();
}
function seriesPoint(p){
 const a=state.air,d=window.LCRDrivers?.cast[p.type];
 if(!d)return;
 if(p.stolen){
  pushFeed(d.name+' • UNFINISHED BUSINESS','warn',3);
  if(!a.points.length)a.calls.unshift({key:'dial10',at:state.time+.3,expires:state.time+4.5});
  return;
 }
 const label=p.won?'TROPHY WON':p.lost?'SERIES LOST':p.you&&p.them?'TIED':'SERIES';
 pushFeed(label+'  '+p.you+'–'+p.them+'  •  '+d.name,'gold',4);
 if(p.won){
  audio?.signalFx?.('award',.39);
  a.calls.unshift({key:'dial9',at:state.time+3.3,expires:state.time+7});
 }
 airCall((p.own?'down':'up')+p.type,true);
}
function airEvent(k){
 const a=state.air;if(!a)return;
 const close=Math.hypot(state.cars[0].x-k.x,state.cars[0].y-k.y)<640;
 if(k.type==='busTape'){
  if(atlas?.view(state).target===a.bus)atlas.clear(state);
  audio?.signalFx?.('rewind',.79);flash('collect',k.x,k.y,k.z+17,.75,'#fadc55',95);
  toast(a.repeat?'BUS 13  •  REPAIR + FULL BOOST':'TAPE FOUND  •  FINISH TO KEEP IT',2.7);
  if(!a.repeat)airCall('dial6',true);
 }else if(k.type==='signalWarn'){
  if(!a.collected)airCall('dial4');
  toast('POWER CUT IN 3  •  FOLLOW THE RED LIGHTS',2.8);audio?.signalFx?.('bell',.47);
 }else if(k.type==='gridDown'||k.type==='gridUp'){
  audio?.signalFx?.(k.type,.75);
  if(k.type==='gridDown'&&(a.intercept||a.site===1)&&Signal.lines['leak'+a.index]){
   a.calls.push({key:'leak'+a.index,at:state.time+1.8,expires:state.time+6.5});
   a.calls.sort((x,y)=>x.at-y.at);
  }
  pushFeed(k.type==='gridDown'?'EMERGENCY LIGHTS  •  10 SECONDS':'POWER RESTORED','ice',2.5);
 }else if(k.type==='laneOpen'||k.type==='switchOff'||k.type==='signalTrap'){
  const gear=Signal.hardware[a.index],lane=k.type==='laneOpen',relay=k.type==='switchOff';
  if(close){
   flash(lane?'break':'shock',k.x,k.y,k.z+12,lane?.71:.9,lane||relay?'#ffad3e':gear[3],lane?70:relay?92:312);
   audio?.signalFx?.(lane?'gate':relay?'arc':gear[2],.76);
  }
  if(k.car===0&&!finale){
   if(!lane&&!relay){match.score+=150;toast(gear[1].toUpperCase()+'  +150'+(k.opened?'  •  '+k.opened+' OPEN':''),2.5);}
   else if(lane)pushFeed('EXPRESS LANE OPEN','gold',2.2);
  }else if(k.hit?.includes(0))toast(gear[1].toUpperCase()+'!',1.6);
 }
}
function rivalCall(id,kind){
 if(finale||intro||state.cars[0].backAt||banter||state.night&&state.duel)return;
 const line=drivers?.call(state,id,kind);
 if(line)audio?.dialogue?.(line);
}
function bearing(p,c){
 const dx=c.x-p.x,dy=c.y-p.y,a=Math.atan2(dy,dx)-p.a;
 const arrow=['↑','↗','→','↘','↓','↙','←','↖'][(Math.round(a*4/PI)%8+8)%8];
 return arrow+' '+Math.round(Math.hypot(dx,dy)/10)+'m';
}
function armorGuide(p){
 if(!(state.matchRules||state.onslaught&&!state.rush)||!p.hp||p.hp>=p.maxHp*.35)return p.spec.name;
 const repair=atlas?.nearestPickup?.(state,'repair',viewCarId());
 return repair?'REPAIR '+bearing(p,repair):'LOW ARMOR';
}
let battleLevel='',loadedLevel='';
function battleHud(){
 const box=$('battle');if(!box)return;
 if(mp.active&&mp.spectating){box.hidden=true;return;}
 const vid=viewCarId(),p=viewCar(),f=state.fuse,now=state.time;
 const r=state.duel?(state.humans?state.cars.find(c=>c&&c.id!==vid&&(c.hp>0||c.backAt)):state.cars[state.duel.id]):null;
 if(state.eventId&&!now){box.hidden=true;return;}
 const saved=state.matchRules?.returns,crown=state.crown,foe=state.cars[state.matchRules?.drivers[vid]?.foe];
 const hunted=state.cars[crown?.id];
 const locate=c=>{
  if(c.backAt)return 'RETURNING';
  if(c.cloak>0)return 'CLOAKED';
  return bearing(p,c);
 };
 if(saved)hudText('returns',p.safeUntil>now?'PROTECTED':p.returns?p.returns+(p.returns===1?' RETURN':' RETURNS'):'LAST LIFE');
 const target=state.cars[state.rematch];
 const rematch=target?.hp>0&&!(target.cloak>0||target.safeUntil>now)?target:null;
 const action=findFight(p,now),series=Signal?.focus(state);
 const race=state.race,cargo=state.convoy,air=state.broadcast;
 const fm=air?.warned&&!air.done&&!r&&(!hunted&&!foe&&!rematch&&!series||air.owner===0||air.contest.includes(0)||now<air.starts+4||atlas?.view(state).target===air.zone);
 if(finale||!f&&!p.backAt&&!r&&!hunted&&!foe&&!rematch&&!series&&!action&&!cargo&&!race&&!fm){box.hidden=true;return;}
 let kind,label,value,line,frac;
 if((race||cargo)&&!p.hp){
  kind='return';label='WRECKED';const back=p.raceBackAt||p.trafficReturn||now;
  value=Math.max(0,back-now).toFixed(1)+'s';frac=1-(back-now)/(race?1.55:1.45);line=race?'Rejoining at checkpoint':'Rejoining the convoy';
 }else if(race){
  const gate=race.gate,open=Race.weaponsOpen(state),approach=Sprint.approach(state,p,gate);
  kind='airwaves';label=gate.checkpoint===6?'FINISH':'GATE '+gate.checkpoint+' OF 6';
  const ramp=Sprint.missedRamp(state,p,gate);
  const entry=ramp&&atlas?.navigate(state).path.find(q=>Math.hypot(q.x-p.x,q.y-p.y)>58);
  value=bearing(p,entry||gate);frac=race.progress[0]/6;
  const dir=gate.cue==='Straight'?'Straight ahead':gate.cue==='Finish'?'Cross the line':gate.cue+' at gate';
  line=!now?'Accelerate to start':p.safeUntil>now?'PROTECTED':ramp?'Gate above. Take the ramp':approach?.stuck?'Back up. Aim for the center':approach&&!approach.clear?(open?'Fire to break the shutter':'Ram at 50 mph'):p.stuck>.8?'Reverse and try again':!open?'Guns live after gate one':dir+'  •  '+Math.ceil(race.limit-race.matchTime)+'s';
 }else if(cargo){
  kind=cargo.attack?'raid':'escort';label=cargo.attack?'RAID':'ESCORT';value=Math.min(100,Math.floor(cargo.progress))+'%';
  const near=Traffic.present(state,p,cargo);
  frac=cargo.progress/100;
  line=!now?'Accelerate to start':p.safeUntil>now?'Your car is protected':!near?'Carrier  '+bearing(p,cargo.target):cargo.attack?(cargo.defenders?'Half damage • clear escorts':'Hit the exposed carrier'):cargo.attackers?'Contested • clear the ring':'In formation • cargo shielded';
 }else if(fm&&!p.backAt){
  kind='airwaves';label=air.owner===0?'ON AIR':air.owner===-2?'CONTESTED':'87.3 FM';
  value=air.owner===0?air.points[0]+' PTS':bearing(p,air.target);
  frac=air.owner===0?air.scoreClock/2.5:Math.max(0,Math.min(1,1-(now-air.starts)/(air.end-air.starts)));
  line=now<air.starts?'Signal in '+Math.ceil(air.starts-now)+'s':air.owner===0?'Hold alone for +10 points':air.owner>0?carLabel(air.owner)+' on air':air.owner===-2?'Clear the ring':'Stay alone in the gold ring';
 }else if(f){
  const remain=Math.max(0,f.end-now),mine=!f.holder;
  kind=mine?'hot':'cool';label=mine?'YOU HAVE IT':carLabel(f.holder);
  value=remain.toFixed(1)+'s';frac=remain/f.span;
  line=!now?(touchMode()?'Hold Gas':padHint.hidden?goKeys():'Press RT')+' to start. Tag any car.':mine?'Hit a rival. Unlimited boost!':'Dodge the car marked FUSE.';
 }else if(p.backAt){
  kind='return';label='WRECKED';value=Math.max(0,p.backAt-now).toFixed(1)+'s';frac=1-(p.backAt-now)/2.5;
  line=foe?'Wrecked by '+carLabel(foe.id):p.returns?'Rejoining the fight':'Last life coming up';
 }else if(r){
  kind='duel';label='FINAL TWO';value=r.backAt?'RETURNING':Math.ceil(r.hp)+' HP';frac=r.hp/r.maxHp;
  line=carLabel(r.id)+(r.backAt?'':'  '+locate(r))+(r.returns?'  •  '+(r.returns+1)+' lives':'');
  if(state.night&&now-state.duel.at<16)hudText('faceStatus',value+'   •   '+line);
 }else if(hunted){
  kind='crown';label=hunted.id!==vid?'HUNT THE CROWN':'DEFEND THE CROWN';
  const left=Math.max(0,crown.end-now);value=left.toFixed(1)+'s';frac=left/crown.span;
  line=hunted.id!==vid?carLabel(hunted.id)+'  '+locate(hunted):'Survive for +300 points';
 }else if(foe){
  kind='payback';label='PAYBACK';value='+200';frac=foe.hp/foe.maxHp;
  line=carLabel(foe.id)+'  '+locate(foe);
 }else if(rematch){
  kind='rematch';label='REMATCH';value='+400';frac=rematch.hp/rematch.maxHp;
  line=carLabel(rematch.id)+'  '+locate(rematch);
 }else if(series){
  const a=state.air;
  kind='series';label=a.tied?'DECIDER':a.called?'CALL-OUT':'UNFINISHED';
  value=a.lead.you+'–'+a.lead.them;frac=series.hp/series.maxHp;
  line=(window.LCRDrivers?.cast[series.type]?.name.toUpperCase()||carLabel(series.id))+'  '+locate(series);
 }else{
  kind='find';label='FIND THE FIGHT';value=locate(action);frac=0;
  line=action===state.drop?'SUPPLY DROP':W.BOSSES[action.bossKind]?.name.toUpperCase()||carLabel(action.id);
 }
 box.hidden=box.hidden&&kind!=='return'&&kind!=='duel'&&noticed();hudAttr(box,'data-kind',kind);
 hudText('battleLabel',label);hudText('battleValue',value);hudText('battleLine',line);
 const level=Math.round(frac*100)+'%';
 if(level!==battleLevel)$('battleBar').style.setProperty('--level',battleLevel=level);
}
const pickupHints={weapon:'RICOCHET. BANK A SHOT',seeker:'SEEKER. TRACK A RIVAL',scatter:'SCATTER. GET CLOSE',
 napalm:'NAPALM. LEAVE FIRE',mortar:'MORTAR. SPLASH BLAST',rail:'RAILGUN. PIERCE + CHAIN',remote:'REMOTE BOMB. TAP FIRE TO PLANT'};
function handleMatchEvent(k,actions){
 if(k.type==='horn'){hearHorn(k);return;}
 const me=myCarId(),mine=k.car===me,showMine=mine&&!mp.spectating;
 eventFX(k);
 if(k.type==='raceGate'){
  if(!match.raceOpen){match.raceOpen=true;toast('WEAPONS LIVE',1.3);audio?.effect?.('change');}
  if(!k.car){pushFeed('GATE '+k.gate+'   '+(k.supply==='seeker'?'+2 SEEKERS':k.supply==='weapon'?'+3 RICOCHETS':Sprint.clock(state.race.ticks)),'mint',1.6);audio?.effect?.('gateAhead');}
 }
 if(k.type==='returnSeeker'&&showMine){
  pushFeed('SEEKER RETURNED','mint',1.65);if(!reduceMotion?.matches)rumble(.21);
 }
 if(k.type==='raceRespawn'&&!k.car)toast('BACK ON THE GRID',1.2);
 if(k.type==='signatureReady')pushFeed(k.hint,'gold',k.duration);
 if(k.type==='signature'){
  pushFeed(k.name.toUpperCase()+'  +15 BOOST','mint',3.2);
  audio?.effect?.('gateAhead');
 }
 if(k.type==='broadcastWarn')toast('87.3 FM INBOUND. WATCH FOR THE GOLD RING',3);
 if(k.type==='broadcastStart')toast('TAKE THE AIR. DRIVE ALONE IN THE RING',2.5);
 if(k.type==='broadcastPoint'&&k.car===0&&k.points>0)pushFeed('ON AIR   +10 PTS','gold',1.3);
 if(k.type==='broadcastTakeover'){
  audio?.signalFx?.('dialIn',.4);
  if(career.signal?.tuned)airCall('ahead'+state.cars[k.car].type,true);
  toast(k.car===0?'YOU’RE LIVE ON 87.3':carLabel(k.car)+' ON 87.3',1.7);
 }
 if(k.type==='broadcastFinal'&&k.winner!=null)pushFeed((k.winner===0?'YOU':carLabel(k.winner))+' TOOK THE STATION','gold',3.5);
 if(k.type==='convoySabotage'&&!k.car)flash('spark',k.x,k.y,(state.convoy.target.z||0)+17,.23,'#ffb549');
 if(k.type==='convoyRespawn'&&!k.car)toast('BACK IN THE FIGHT',1.1);
 if((k.type==='convoyRespawn'||k.type==='raceRespawn')&&!k.car){
  cx=k.x;cy=k.y;knock=lastBlow=null;incomingSectors.length=0;impact={out:null,in:null};
 }
 if(state.air)airEvent(k);
 if(state.night&&!mp.active)nightEvent(k);
 else if(state.night&&mp.active&&['metalImpact','metalWall','roofSlide','collapseWarn','collapse','runaway'].includes(k.type))nightEvent(k);
 if(state.campaign&&k.type==='wreck'&&state.cars[k.car]?.boss)audio?.setBoss?.(false);
 if(k.type==='fareRush'||k.type==='tiltRebound'||k.type==='crossingBrake'){
  if(showMine&&!state.explore&&!finale){
   toast(k.type==='fareRush'?'RUSH HOUR! +BOOST':k.type==='tiltRebound'?'KICKBACK! +BOOST':'CROSSING GUARD! RIVAL SLOWED',1.25);
  }else if(k.type==='crossingBrake'&&k.target===me&&!mp.spectating)toast('STOP LINE! BRAKING',1.1);
 }
 if(k.type==='crowned'||k.type==='defended'||k.type==='claimedCrown'){
  const c=state.cars[k.car],start=k.type==='crowned';
  if(!start&&c&&c.hp&&!(c.cloak>0))flash('shock',k.x,k.y,9+(c.z||0),.55,'#ffc332',142);
  if(start&&!mp.active)rivalCall(k.car,'crown');
  if(start)toast(!mine?'WRECK '+carLabel(k.car)+' FOR +300 AND FULL BOOST':'HOLD ON FOR FULL BOOST AND A FRESH SPECIAL',2.4);
  else if(showMine){audio?.effect?.('crownWon');toast('CROWN WON! +300. BOOST AND SPECIAL READY',2.5);}
  else pushFeed(carLabel(k.car)+(k.type==='defended'?' KEPT THE CROWN':' TOOK THE CROWN'),'gold',2.6);
  return;
 }
 if(k.type==='payback'){
  if(showMine){audio?.effect?.('payback');pushFeed('PAYBACK! +200 POINTS','gold',3.5);}
  return;
 }
 if(k.type==='respawn'){
  const c=state.cars[k.car];
  if(c)flash('shock',c.x,c.y,9+(c.z||0),.65,'#7dffd2',86);
  if(mine){
   audio?.effect?.('respawn');if(c){cx=c.x;cy=c.y;}lastBlow=null;knock=null;impact={out:null,in:null};incomingSectors.length=0;
   if(mp.active&&mp.spectating){mp.spectating=false;mp.viewCar=mp.localId;updateSpectatePlate();}
   toast(c?.returns?'BACK IN. ONE RESPAWN LEFT':'BACK IN. LAST LIFE',1.8);
  }else{if(!mp.active)rivalCall(k.car,'returning');pushFeed(carLabel(k.car)+' IS BACK','ice',2);}
  return;
 }
 if(k.type==='showdown'&&!finale){
  if(mp.active){audio?.effect?.('showdown');toast('FINAL TWO',2.1);}
  else if(state.night)finalPair();
  else{audio?.setDuel?.();audio?.effect?.('showdown');rivalCall(k.car,'duel');toast('FINAL TWO. YOU AGAINST '+carLabel(k.car),2.1);}
  return;
 }
 if(k.type==='tagged'||k.type==='lit'){
  flash('shock',k.x,k.y,13+footing(k),.47,'#ffad27',85);
  toast(k.type==='lit'?'ROUND '+state.fuse.heat+'. '+state.fuse.span+' SECONDS':!k.car?'YOU HAVE IT!':state.fuse.previous===0?'PASSED! GET CLEAR':carLabel(k.car)+' HAS IT',1.15);
  return;
 }
 if(k.type==='airdrop'&&state.drop){
  const area=window.LCRArenas.district(state,k.x,k.y);
  toast(W.supplies[state.drop.kind].label.toUpperCase()+' DROP: '+area,3.2);
 }
 if(k.type==='claimed')pushFeed(carLabel(k.car)+' CLAIMED THE DROP','gold',3);
 if((k.type==='fire'||k.type.endsWith('Fire')||k.type==='remotePlant')&&state.cars[k.car])aimFlash(k);
 if(showMine&&k.type==='transfer'){cx=k.x;cy=k.y;const v=atlas?.view(state);if(v){v.updated=-1;if(v.target?.other!==undefined)atlas.clear(state);}toast('SHORTCUT: '+window.LCRArenas.district(state,k.x,k.y));}
 if(showMine&&k.type==='breaker')toast('BREAKER FIRED',.85);
 if(showMine&&k.type==='charged')toast(W.attackLock(state,myCar())?'BREAKER CHARGED':'BREAKER READY. FIRE THROUGH COVER',1.35);
 if(showMine&&k.type==='spray')toast('BONE RUN. BOOST FULL',1.4);
 if(showMine&&k.type==='cooled')toast('FIRE OUT',1.2);
 if(showMine&&k.type==='beam')toast('LIFT BEAM. AIRBORNE',.82);
 if(showMine&&k.type==='draft'){
  if(atlas&&atlas.view(state).target===state.attraction)atlas.clear(state);
  toast('TRAM DRAFT. BREAKER + BOOST',1.8);
 }
 if(mine&&k.type==='launch')match.score+=100;
 if(mine&&k.type==='bigair'){match.score+=250;if(!mp.spectating)toast('BIG AIR. BREAKER CHARGED',1.7);if(!mp.active)audio?.voice?.('airtime');}
 if(showMine&&k.type==='ambush')toast('AMBUSH! +35% DMG',1.2);
 if(showMine&&k.type==='cloak')toast('CLOAK. 6.5s STEALTH',1.5);
 if(showMine&&k.type==='juggernaut')toast('JUGGERNAUT. HEAVY ARMOR',1.5);
 if(mine&&actions.fire&&(k.type==='remote'||k.type==='remotePlant'||k.type==='remoteDet'))match.remoteHeld=true;
 if(showMine&&pickupHints[k.type]){
  const c=myCar(),stored=W.attackLock(state,c)||W.fusionFor(c)||c.armedRemote&&W.equipped(c)==='remote';
  toast(stored?W.supplies[k.type].label.toUpperCase()+' STORED':pickupHints[k.type],k.type==='remote'?1.6:1.8);
 }
 if(showMine&&k.type==='remotePlant')toast('C4 ARMED. TAP FIRE AGAIN TO DETONATE',1.4);
 if(showMine&&k.type==='remoteDet'){toast('BOOM!',1.0);addShake(.65);}
 if(mine&&k.type==='slam'){match.score+=150;if(!mp.spectating){toast('AIR-SLAM!',1.1);addShake(.52);}}
 if(k.type==='gust'){
  const g=W.Weather.gust(state),turn=g?g.a-viewCar().a:0,over=Math.sin(turn);
  toast(Math.abs(over)<.4?(Math.cos(turn)>0?'GUST FROM BEHIND':'GUST AHEAD'):'GUST FROM THE '+(over>0?'LEFT':'RIGHT'),1.7);
 }
 if(k.type==='showWarn'){const plan=window.LCRShows.planOf(state);toast(plan.call,3);pushFeed(plan.name,'warn',4);addShake(.3);if(plan.kind==='landing'&&!mp.active)audio?.voice?.('mayday');}
 if(showMine&&k.type==='jetblast'&&!match.blasted&&!mp.active)match.blasted=audio?.voice?.('engines')!==false;
 if(k.type==='showEnd'&&k.clean&&!state.explore&&!mp.active){match.score+=200;toast(state.perks?.showman?'SHOWSTOPPER. +200, REPAIR AND OVERDRIVE':'UNTOUCHED. +200 AND FULL BOOST',1.8);}
 if(k.type==='setpiece'){if(k.by===me)match.score+=300;toast(k.name+' TRIGGERED!',2.2);addShake(.82);}
 if(k.type==='waveClear'){match.score+=600*k.wave;toast((state.rush?'BOSS ':'WAVE ')+k.wave+' CLEAR. +35 HP',1.8);if(W.perkOffer)perkDue=state.time+.9;}
 if(showMine&&k.type==='revive'){toast('SECOND WIND. +35 HP',2);addShake(.6);}
 if(k.type==='waveStart'){
  const kind=state.boss&&state.cars[1].bossKind,who=kind?W.BOSSES[kind].name.toUpperCase():'';
  toast(state.rush?who+', '+k.wave+' OF 3':who?who+', BOSS WAVE '+k.wave:state.boss?'BOSS WAVE '+k.wave:'WAVE '+k.wave,who?2.6:1.8);
  audio?.setBoss?.(state.boss);if(kind==='tide')audio?.effect?.('boss');else if(kind)audio?.voice?.(kind);
 }
 if(k.type==='bossRage'){
  const c=state.cars[k.car];
  if(state.campaign&&state.duel?.id===c.id)drivers?.opponent($('faceThem'),c);
  pushFeed(W.BOSSES[c.bossKind].name.toUpperCase()+' IS FURIOUS','warn',3);
  if(c.bossKind!=='warden'||!match.wardenTaunt)audio?.voice?.(c.bossKind+'2');
 }
 if(k.type==='bossBroken'){match.score+=150;pushFeed('ATTACK BROKEN! +150','ice',2.6);}
 if(showMine&&k.type==='overdrive'){toast('OVERDRIVE. 7s SURGE');if(!mp.active)audio?.voice?.('overdrive');}
 if(showMine&&k.type==='emp')toast('EMP. SHIELDS DOWN');
 if(showMine&&k.type==='riptide')toast('RIPTIDE');
 if(showMine&&k.type==='crossfire')toast('CROSSFIRE');
 if(showMine&&k.type==='afterburn')toast('AFTERBURNER RAM');
 if(k.type==='freezeHit'){if(k.car!==viewCarId())pushFeed(carLabel(k.car)+' FROZEN!','ice',2.4);else if(!mp.active)audio?.voice?.('frozen');}
 playEvent(k);
 if(k.type==='shutterHint'&&(!mp.active||showMine))toast(gunsOff()||W.attackLock(state,viewCar())?'BACK UP. RAM THE CENTER AT 50 MPH':'SHOOT THE SHUTTER. OR RAM AT 50 MPH',2.5);
 if(k.type==='route'){
  const vp=viewCar();
  const gate=state.full&&state.props.find(p=>p.kind==='gate'&&p.x+p.w/2===k.x&&p.y+p.h/2===k.y);
  if(!state.full||Math.hypot(k.x-vp.x,k.y-vp.y)<945)toast(gate?.name?gate.name+' OPEN':chapters[state.chapter]?.route||'SHORTCUT OPEN',1.8,true);
 }
 if(k.type==='backdrop')toast('PHOTO SET DOWN. NORTH EXPOSED',1.8,true);
 if(k.type==='special'&&k.car===1&&state.chapter)toast(chapters[state.chapter].special,1.8,true);
 if(k.type==='boost'&&showMine)toast(state.full?'BOOST FULL':'BACK LOT OPEN. BOOST FULL');
 if(k.type==='cover')coverNotice(k);
 if(showMine&&k.type==='repair')toast('ARMOR RESTORED');
 if(showMine&&k.type==='special'&&myCar().type<4)toast(myCar().spec.special.toUpperCase());
}
function frame(t){requestAnimationFrame(frame);const dt=Math.min(.065,Math.max(0,(t-last)/1000));last=t;restPointer();const actions=input();if(mode==='playing')stepView(dt,actions.fire||tapFire);
 if(mp.session&&(!mp.active||mp.ended))mp.session.tick?.();
 if(photoOn){
  const axis=i=>{const v=activePad?.axes?.[i]||0;return Math.abs(v)>.17?v:0;};
  const x=Number(keys.has('d')||keys.has('arrowright'))-Number(keys.has('a')||keys.has('arrowleft'))+axis(0);
  const y=Number(keys.has('w')||keys.has('arrowup'))-Number(keys.has('s')||keys.has('arrowdown'))-axis(1);
  if(x||y)orbitPhoto(x*dt*1.6,y*dt*48);
  if(photoClip){
   const r=photoClip,held=i=>activePad?.buttons?.[i]?.pressed&&!padLock.has(i);
   const step=Number(!!held(5))-Number(!!held(4));
   r.hold=step&&step===r.dir?r.hold+dt:0;r.dir=step;
   if(r.hold>.28){
    r.travel=(r.travel||0)+dt*60;
    if(r.travel>=1){seekPhoto(r.tick+step*Math.floor(r.travel));r.travel%=1;}
   }else r.travel=0;
  }
  if(dirty){dirty=false;draw(dt);}
  return;
 }
 if(mode==='garage'){
  if(!orbitDrag&&!reduceMotion?.matches&&Math.abs(orbitVel)>.005){garageOrbit+=orbitVel*dt;orbitVel*=Math.exp(-dt*6);dirty=true;}
  else if(looksOpen&&!orbitDrag&&orbitAim!=null){
   // The short way round, then the turntable carries on by itself.
   const left=Math.atan2(Math.sin(orbitAim-garageOrbit),Math.cos(orbitAim-garageOrbit));
   garageOrbit+=reduceMotion?.matches?left:left*(1-Math.exp(-dt*4.5));
   if(Math.abs(left)<.03||reduceMotion?.matches)orbitAim=null;dirty=true;
  }else if(looksOpen&&!orbitDrag&&!reduceMotion?.matches){garageOrbit+=dt*(partKinds.includes(lookKind)?.16:.38);dirty=true;}
 }
 // Keep drawing behind the cover: that is what brings the pictures in.
 if(mode==='playing'&&holdUntil){
  if(t<holdUntil&&stillLoading()){
   const pg=window.LCRRoad?.progress?.(state);
   if(pg)loadingSign(pg[0],pg[1]);
   // Shader compilation and asset uploads are not a measure of driving speed.
   if(mp.active)stepMpMatch(dt,actions);
   draw(0);return;
  }
  release();
 }
 if(mp.active&&!mp.ended&&!holdUntil&&mode!=='garage'){
  stepMpMatch(dt,actions);
 }else if(mode==='playing'){
  if(intro||(state.sprint&&!state.sprint.ticks||state.eventId&&!state.time)&&actions.gas<=.1){
   tapDrift=tapFreeze=tapShield=tapMine=tapHop=tapRear=false;
   if(state.sprint&&!state.sprint.ticks||state.eventId&&!state.time)tapFire=tapSpecial=false;
  }
  // Holding Fire through a pickup must never plant and set off a charge
  // in one press. A fresh tap also works between two simulation steps.
  if(!actions.fire||tapFire)match.remoteHeld=false;
  if(match.remoteHeld&&W.triggerWeapon(state.cars[0])==='remote')actions.fire=false;
  const driftPulse=tapDrift&&!actions.drift;
  actions.drift||=tapDrift;actions.fire||=tapFire;actions.special||=tapSpecial;actions.freeze||=tapFreeze;actions.shield||=tapShield;actions.mine||=tapMine;actions.hop||=tapHop;actions.rear||=tapRear;
  // When sound was restored on Start, decoding can trail the radio card.
  if((state.rematch||state.vendetta)&&intro&&!match.spoken&&state.time<1.2&&audio?.enabled)
   match.spoken=audio.voice?.((state.rematch?'rematch':'grudge')+state.cars[state.rematch||state.vendetta].type);
  if(intro){
   // A race or convoy chapter keeps its card up beside the ready plate.
   intro=Math.max(0,intro-(state.campaign&&state.eventId&&!state.time?0:dt));
   if(!intro||actions.gas||actions.steer||actions.fire||actions.special||actions.boost||actions.drift)skipIntro();
  }
  if(finale?.curve){
   // Linger on the first crumple, then let the wreck pick up speed as
   // the last pieces fall. The outcome was fixed before this clock began.
   const progress=limit(1-finale.left/1.7,0,1);
   finale.rate=.22+.20*progress*progress*(3-2*progress);
  }
  if(hitStop>0){hitStop=Math.max(0,hitStop-dt);}
  // No countdown to miss. A sprint starts on the first deliberate throttle input.
  else if(!intro&&(!state.sprint||state.sprint.ticks||actions.gas>.1)&&(!(state.fuse||state.eventId)||state.time||actions.gas>.1))acc+=dt*(finale?.rate??1);
  if(shake>0)shake=Math.max(0,shake-dt*2.8);
  fastFrames=limit(fastFrames+(dt>0&&dt<.014?1:-2),0,8);
  while(acc>=1/60){
   tapFire=tapSpecial=tapDrift=tapFreeze=tapShield=tapMine=tapHop=tapRear=false;
   const firstEvent=state.events.length;
   if(state.eventId&&!state.time)$('sprintReady').hidden=true;
   if((fastFrames>=4||motionFrames.has(state))&&acc<2/60)rememberMotion(state);
   W.step(state,finale?{}:actions,1/60,markImpact);
   if(driftPulse)actions.drift=false;
   state.cars[0].highBeam=prefs.highBeam;
   if(state.night&&state.duel&&!state.duel.script)state.duel=Night.faceoff(state,state.duel.id,career,match);
   const best=!finale&&jury?.finish(state,firstEvent);
   if(best)winner=best;
   film(!!best);acc-=1/60;
   if(!finale&&state.tricks?.last?.at===state.time){
    const q=state.tricks.last;
    if(capturing?.hit===state.time){capturing.kind='signature';capturing.rank+=4;}
    else preserveMoment(0,q.target,'signature',state.time,state.cars[q.target]);
   }
   if(state.broadcast&&!finale){
    const points=state.broadcast.points[0];
    match.score+=points-(match.radio||0);match.radio=points;
   }
   // Count before the result. A special can end a compact match on this very tick.
   const goal=MASTERY[choice].event;
   if(goal&&!finale&&!state.explore){
    for(let i=firstEvent;i<state.events.length;i++){
     const e=state.events[i];
     if(e.car===0&&e.type===goal)match.mastery=(match.mastery||0)+1;
    }
   }
   if(state.matchRules&&!finale){
    const bonus=bountyScore(state.matchRules.drivers[0]);
    match.score+=bonus-(match.bonus||0);match.bonus=bonus;
   }
   if(state.sprint){
    if(!state.sprint.ticks){$('sprintReady').hidden=true;audio?.effect?.('sprintGo');}
    if(Sprint.tick(state)&&checkpoint())break;
   }
   const o=finale?null:W.outcome(state);
   if(o){
    if(state.eventId){result(o);break;}
    if(state.full||state.fuse){beginFinale(o);break;}
    // Compact runs finish immediately. Stage the actual last flash before
    // saving the cut so the final frame contains the impact too.
    if(state.night)for(const e of state.events)eventFX(e);
    result(o);break;
   }
  }
  if(mode==='playing'&&finale&&(finale.left-=dt)<=0)endFinale(finale.which);
  const news=mode==='playing'?state.events.splice(0):[];
  for(const k of news)handleMatchEvent(k,actions);
  const driver=state.cars[0],torn=driver.hp>0&&driver.hp<driver.maxHp*.35;
  if(torn&&!match.torn)audio?.effect('tear',.5*(driver.doorSide||-1));
  if(state.night&&driver.hp&&driver.metal?.bumper>.7&&!driver.flight&&Math.hypot(driver.vx,driver.vy)>118&&!(match.dragAt>state.time)){
   match.dragAt=state.time+1.35;audio?.nightFx?.('drag',.35,-.22);
  }
  match.torn=torn;
  if(torn&&driver.hp<driver.maxHp*.2&&!driver.flight&&state.time>=(match.nextScrape||0)){
   const speed=Math.hypot(driver.vx,driver.vy);
   if(speed>42){
    audio?.effect('scrape',.25,Math.min(.58,speed/480));
    match.nextScrape=state.time+.8+Math.min(.8,90/speed);
   }
  }
  if(lesson)teach(dt,actions,news);
  if(perkDue&&mode==='playing'&&state.time>=perkDue&&state.cars[0].hp>0)openPerks();
 }else if(mode==='replay')stepReplay(dt);
 if(mode==='playing'&&state.explore&&!lesson&&!state.sprint){
  const p=state.cars[0],area=window.LCRArenas.district(state,p.x,p.y);
  if(!visited.has(area)){
   visited.add(area);
   toast(visited.size===state.districts.length?'ALL DISTRICTS VISITED':area+', '+visited.size+' OF '+state.districts.length,1.6,true);
  }
 }
 if(mode==='playing'&&(state.chapter||state.full||state.boss)&&!state.explore){
  const p=viewCar(),vid=viewCarId();
  const thaw=shieldThaw(p);
  const rival=state.cars[state.vendetta];
  const bossWarn=window.LCRCollapse?.cue(state,vid)||(rival?.hp&&rival.reckoning>state.time?'REVENGE CHARGE. DODGE SIDEWAYS':'')||bossCue(state)||window.LCRShows?.cue(state,vid)||'';
  const incoming=Airwaves?Airwaves.incoming(state,vid,W.coverBetween,returnReady):state.shots.find(b=>b.lock===vid&&b.life>0);
  const jam=Panels?.jammed(p),drag=Panels&&Panels.drag(p)<.98;
  const lock=!intro&&!finale&&p.hp&&!jam&&!gunsOff()&&!W.attackLock(state,p)&&W.triggerWeapon(p)==='seeker'&&W.lockOn(state,p);
  if(lock&&match.lock!==lock.id&&state.time>=(match.nextLock||0)){
   audio?.effect('acquired');match.nextLock=state.time+.85;
  }
  match.lock=lock?.id;
  const mechanic=jam?'GUN JAM. '+Math.ceil(p.panels.jamUntil-state.time)+'s':drag?'TIRE DRAG. FIND A REPAIR':'';
  const canReturn=returnReady(p,incoming);
  const counter=canReturn?(!padHint.hidden?'↑ TO RETURN':touchMode()?'TAP SHIELD':keyed('{shield} TO RETURN')):'';
  const danger=incoming?.direction?(incoming.kind==='freeze'?'FREEZE ':'SEEKER ')+incoming.direction+'. '+(counter||'DODGE'):'';
  const threat=state.cars.find(r=>r.id!==vid&&r.hp&&(r.tow?.id===vid||r.chargeUp?.id===vid||r.windup));
  const cue=bossWarn||danger||(incoming?(incoming.kind==='freeze'?'FREEZE. DODGE':'SEEKER. TAKE COVER'):threat?.tow?.id===vid?'TOW LOCK. FIND COVER':threat?.chargeUp?.id===vid?'KILN CHARGE. DODGE':threat?.windup?(threat.windup.side<0?'↶ HAIRPIN LEFT':'HAIRPIN RIGHT ↷'):hazardCue(state))||(!finale&&!intro&&ramCue(state))||mechanic||(thaw?(touchMode()?'TAP SHIELD TO THAW':padHint.hidden?keyed('{shield}: SHIELD TO THAW'):'↑: SHIELD TO THAW'):'');
  const prompt=String(!!canReturn&&!bossWarn);
  hudAttr(tell,'data-return',prompt);
  if($('actShield'))hudAttr($('actShield'),'data-return',prompt);
  if(tell.textContent!==cue){
   if(incoming&&!bossWarn&&!/^(?:FREEZE|SEEKER)\b/.test(tell.textContent))audio?.effect('lock',Math.sin(incoming.angle||0)*.65);
   tell.textContent=cue;
  }
  const hide=!cue||mp.paused;
  if(tell.hidden!==hide)tell.hidden=hide;
 }
 if(mode==='playing'){const p=viewCar();boosting=!intro&&!!p.boosting&&p.hp>0&&!mp.paused&&!(mp.spectating&&p.cloak>0);audio?.engine(Math.hypot(p.vx,p.vy),p.hp>0&&!intro,p.type,boosting,p.vy*Math.cos(p.a)-p.vx*Math.sin(p.a),!!p.flight||(p.z||0)-(p.roadZ||0)>10,!!state.night,p.deck>=0?0:p.grade||0);fireSound();jetSound();worldSound();
  if(boosting)boostHeld+=dt;else{if(wasBoosting&&boostHeld>=.4)audio?.effect?.('blowoff');boostHeld=0;}
  wasBoosting=boosting;
  if(p.hp>0&&!state.explore&&!mp.spectating&&p.hp<p.maxHp*.2&&state.time>=nextLowArmor){nextLowArmor=state.time+2.2;audio?.effect?.('lowArmor');}
  if(audio?.enabled&&p.hp>0&&state.time>=nextWhoosh)passSound(state,p);
  if(!reduceMotion?.matches&&prefs.fx!=='calm'&&state.arena!=='drivein'){
   const period=state.arena==='pier'?13.4:state.arena==='fossil'?15.1:state.arena==='suburbs'?19.3:state.arena==='ironworks'?21.5:state.arena==='airport'?24.7:16.7;
   const st=state.weather?state.hour&&Sky?Sky.weather(state,Math.max(0,W.ARENAS.findIndex(q=>q.id===state.arena))).lightning:state.weather.lightning:state.time%period;
   if(st>.12&&(state.weather||st<.22)&&lastStorm<=.12&&thunderAt<0)thunderAt=state.time+.55;
   lastStorm=st;
   if(thunderAt>=0&&state.time>=thunderAt){thunderAt=-1;audio?.effect?.('lightning',Math.sin(state.time)*.6,.28,.65);}
  }
  const q=state.show;
  if(q&&state.time>=q.at&&state.time<q.until-.8&&state.time>nextQuake){nextQuake=state.time+2.6;playEvent({type:q.kind==='saucer'?'hum':'quake',x:q.x,y:q.y});}
 }
 if(state.sprint&&mode==='playing')sprintHud(state.sprint);
 if(mode==='playing'){
  if(!mp.active){
   archiveWinner();
   battleHud();
   if(state.night)nightTalk();
   tickStation();
   drivers?.tick(state,actions.gas||actions.steer||actions.fire||actions.special||actions.boost,intro,finale,noticed());
   takeTurns();
  }else battleHud();
  songCard(dt);
 }
 if(mode!=='garage'){const v=viewCar(),boss=state.boss&&state.cars[1];let a=0;for(let i=0;i<state.cars.length;i++)if(state.cars[i].hp>0||state.cars[i].backAt)a++;const left=Math.ceil(Math.max(0,300-state.time)),spd=mphOf(v);
 let changed=hud===''||hudPrev.length===0;
 const set=(i,val)=>{if(hudPrev[i]!==val){hudPrev[i]=val;changed=true;}};
 set(0,Math.ceil(v.hp));set(1,Math.round(v.boost));set(2,v.ammo);set(3,Math.ceil(v.alt));set(4,a);set(5,left);set(6,v.spec.name);
 set(7,v.seeker);set(8,v.scatter);set(9,v.napalm);set(10,v.mortar);set(11,v.rail);set(12,v.remote);set(13,v.armedRemote);
 set(14,v.equipped);set(15,v.breaker);set(16,!!v.flight);set(17,Math.floor((v.charge||0)*100));set(18,Math.ceil(v.frozen||0));
 set(19,Math.ceil(v.burning||0));set(20,Math.ceil((v.shield||0)*10));set(21,Math.ceil(v.overdrive||0));set(22,Math.ceil(v.cloak||0));
 set(23,Math.ceil(v.juggernaut||0));set(24,Math.ceil(v.empStall||0));set(25,Math.ceil(v.ramBoost||0));
 set(26,Math.ceil(Math.max(v.energyCool||0,v.empStall||0)*10));set(27,Math.ceil((v.frozen||0)*10));set(28,Math.floor(v.boost));
 set(29,v.spotted>0);set(30,spd);set(31,Math.round(v.roadZ||0));set(32,Math.round(match.score));set(33,boss?Math.ceil(boss.hp):0);
 set(34,state.wave||0);set(35,padHint.hidden);set(36,state.chapter);set(37,visited.size);set(38,mode);
 set(39,Math.floor((v.fareCharge||0)*3));set(40,v.tiltWindow>0);set(41,v.stopPaddle>0);set(42,v.fareRush>0);
 set(43,Math.ceil((v.shieldCool||0)*10));set(44,W.canPopShield(state,v));set(45,W.remoteDanger(state,v));set(46,state.race?.drafting?.[v.id]);
 const locked=W.attackLock(state,v);set(47,locked);set(48,W.hopGround(v));set(49,Panels?.jammed(v));
 set(50,v.fusion);
 hudText('carName',armorGuide(v));
 if(changed){
  hud='1';
  hudAttr(headsEl,'data-low',String(v.hp<v.maxHp*.35));
  const armor=$('armor'),boost=$('boost'),health=v.hp/v.maxHp*100;
  if(armor.value!==health)armor.value=health;
  if(boost.value!==v.boost)boost.value=v.boost;
  hudText('hp',Math.ceil(v.hp)+' HP');
  updateWeapon(v);
  hudText('sp',locked?'SPECIAL LOCKED':v.fareRush>0?'RUSH HOUR':v.tiltWindow>0?'HIT A WALL!':v.stopPaddle>0?'STOP LINE':v.alt?'SPECIAL '+Math.ceil(v.alt)+'s':
   v.type===8?(v.fareCharge>=1?'RUSH READY':'CHASE '+Math.floor((v.fareCharge||0)*3)+'/3'):'SPECIAL READY');
  if(!state.sprint)tally(a);
  if(!state.sprint)hudText('time',state.race?Sprint.clock(state.race.ticks):state.convoy?Math.ceil(state.convoy.clock)+'s LEFT':state.fuse?'ROUND '+state.fuse.heat+' OF 3':state.rush?'BOSS RUSH':state.onslaught?'ENDLESS':state.explore?'FREE DRIVE':left===0?'OVERTIME':Math.floor(left/60)+':'+String(left%60).padStart(2,'0'));
  hudText('mph',state.hills?.length?spd+' MPH, '+Math.round(v.roadZ||0)+'ft':spd+' MPH');
  hudText('hudScore',Math.round(match.score)+' PTS');
  const bossBar=$('bossBar');if(bossBar){
   const showBoss=!!(boss&&boss.hp>0&&!intro&&mode==='playing');
   if(bossBar.hidden!==!showBoss)bossBar.hidden=!showBoss;
   if(showBoss){hudText('bossName',(boss.rivalName||'BOSS').toUpperCase());const bm=$('bossArmor');if(bm)bm.value=boss.hp/boss.maxHp*100;}
  }
  const badge=$('statusBadge');if(badge){
   const st=v.frozen>0?'frozen':v.empStall>0?'emp':v.burning>0?'burn':v.juggernaut>0?'juggernaut':v.cloak>0?'cloak':v.overdrive>0?'overdrive':v.shield>0?'shield':v.spotted>0?'spotted':'';
   const clocks=$('powerClocks'),stack=clocks&&!v.frozen&&!v.empStall&&!v.burning&&
    Number(v.overdrive>0)+Number(v.cloak>0)+Number(v.juggernaut>0)>1;
   if(clocks&&clocks.hidden!==!stack)clocks.hidden=!stack;
   if(stack){
    hudText('powerOverdrive',v.overdrive>0?'OD '+Math.ceil(v.overdrive):'');
    hudText('powerCloak',v.cloak>0?'CL '+Math.ceil(v.cloak):'');
    hudText('powerJuggernaut',v.juggernaut>0?'JG '+Math.ceil(v.juggernaut):'');
    hudAttr(clocks,'aria-label',['overdrive','cloak','juggernaut'].filter(k=>v[k]>0).map(k=>W.supplies[k].label+' '+Math.ceil(v[k])+'s').join(', '));
   }
   if(badge.hidden!==(!st||stack))badge.hidden=!st||stack;
   const canThaw=shieldThaw(v);
   if(st){hudAttr(badge,'data-status',st);hudText('statusBadge',st==='frozen'?'FROZEN '+Math.ceil(v.frozen)+'s'+(canThaw?', SHIELD':''):st==='emp'?'EMP STALL':st==='burn'?'BURNING':st==='juggernaut'?'JUGGER '+Math.ceil(v.juggernaut)+'s':st==='cloak'?'CLOAK '+Math.ceil(v.cloak)+'s':st==='spotted'?'SPOTTED':st==='overdrive'?'OVERDRIVE '+Math.ceil(v.overdrive)+'s':('SHIELD '+Math.ceil(v.shield)+'s'));}
  }
  if(state.chapter||state.full)energyHud(v);
 }}
 if(mode==='playing'){
  const p=viewCar();
  const level=p.reload?100*(1-p.cool/p.reload)+'%':'100%';
  if(level!==loadedLevel)arsenal.style.setProperty('--loaded',loadedLevel=level);
 }
 if(feed.length&&feed.some(item=>item.until<=state.time))renderFeed();
 if(state.time>toastUntil&&toastEl.textContent)toastEl.textContent='';if(mode==='playing'||dirty){dirty=false;draw(dt);}
}
// --- Multiplayer room lobby, session lifecycle, host/guest stepping & spectator ---
function roomInputFocused(){
 const a=document.activeElement;
 return !!a&&(a===$('roomName')||a===$('roomCodeInput'));
}
function cleanMpName(raw){
 return String(raw??'').trim().slice(0,12);
}
function loadMpName(){
 try{return cleanMpName(window.localStorage?.getItem(MP_NAME_KEY)||'');}catch(_){return '';}
}
function saveMpName(raw){
 const name=cleanMpName(raw);
 try{window.localStorage?.setItem(MP_NAME_KEY,name);}catch(_){}
 return name;
}
function loadMpToken(code){
 try{return window.sessionStorage?.getItem(mpTokenKey(code))||'';}catch(_){return '';}
}
function saveMpToken(code,tok){
 if(!code||!tok)return;
 try{window.sessionStorage?.setItem(mpTokenKey(code),String(tok));}catch(_){}
}
function clampMpSettings(raw){
 const arenas=W.ARENAS.map(a=>a.id);
 const arenaId=arenas.includes(raw?.arena)?raw.arena:'mall';
 const size=raw?.size==='compact'?'compact':'full';
 const rawGrid=Number(raw?.grid);
 const grid=size==='compact'?4:([4,6,8].includes(rawGrid)?rawGrid:6);
 const lives=Number(raw?.lives)===3?3:1;
 const skill=skillNames.includes(raw?.skill)?raw.skill:'normal';
 // The sky and its rule belong to the full map, as they do alone.
 const pick=Number(raw?.sky),sky=size==='full'&&(pick===1||pick===2&&Sky?.skies(arenaId)>2)?pick:0,weather=size==='full'&&(raw?.weather===true||raw?.weather==='on');
 return {arena:arenaId,size,grid,lives,skill,sky,weather};
}
function clampRoomGrid(){
 const sizeEl=$('roomSize'),gridEl=$('roomGrid');
 if(!sizeEl||!gridEl)return;
 const compact=sizeEl.value==='compact';
 if(compact)gridEl.value='4';
 const opts=gridEl.options||[];
 for(let i=0;i<opts.length;i++){
  const opt=opts[i];
  if(opt&&opt.value!=='4')opt.disabled=compact;
 }
 for(const id of ['roomSky','roomWeather'])if($(id))$(id).disabled=compact;
 const at=Math.max(0,W.ARENAS.findIndex(a=>a.id===$('roomArena')?.value));
 if(Sky)for(const [id,hour] of [['roomSkyFirst',0],['roomSkySecond',1],['roomSkyThird',2]])if($(id)){
  const sky=Sky.mood(at,hour);
  // An arena without a third sky falls back to the first.
  if(sky)hudText(id,sky.name);
  if(hour>1){$(id).hidden=$(id).disabled=!sky;if(!sky&&$('roomSky')?.value===String(hour))$('roomSky').value='0';}
 }
}
function readRoomControls(){
 clampRoomGrid();
 return clampMpSettings({
  arena:$('roomArena')?.value||'mall',
  size:$('roomSize')?.value||'full',
  grid:$('roomGrid')?.value||6,
  lives:$('roomLives')?.value||1,
  skill:$('roomSkill')?.value||'normal',
  sky:$('roomSky')?.value,
  weather:$('roomWeather')?.value
 });
}
function writeRoomControls(cfg){
 if($('roomArena'))$('roomArena').value=cfg.arena;
 if($('roomSize'))$('roomSize').value=cfg.size;
 if($('roomGrid'))$('roomGrid').value=String(cfg.grid);
 if($('roomLives'))$('roomLives').value=String(cfg.lives);
 if($('roomSkill'))$('roomSkill').value=cfg.skill;
 if($('roomSky'))$('roomSky').value=String(cfg.sky);
 if($('roomWeather'))$('roomWeather').value=cfg.weather?'on':'off';
 clampRoomGrid();
}
function applyCosmeticLook(car,chosen){
 if(!car)return;
 const src=chosen&&typeof chosen==='object'?chosen:{};
 const get=k=>LOOKS[k].find(q=>q.id===src[k]);
 for(const [k,v] of [
  ['paint',get('paint')?.color],
  ['glow',get('glow')?.color],
  ['plate',src.plate!=='factory'&&get('plate')?.id],
  ['flame',get('flame')?.color],
  ['horn',src.horn!=='factory'&&get('horn')?.id]
 ]){
  if(v)car[k]=v;
  else delete car[k];
 }
 // An empty set means no parts. Without one the car would wear a rival's.
 car.fit={};
 for(const kind of partKinds){const q=get(kind);if(q&&q.id!=='none')car.fit[kind]=q.id;}
 delete car.wrap;
}
function buildMpBoard(rawSettings,players,seed,showSeed){
 const cfg=clampMpSettings(rawSettings);
 const isFull=cfg.size==='full',returns=cfg.lives===3?2:0;
 const list=Array.isArray(players)&&players.length?players:[{seatId:0,name:'Host',car:choice,looks:look}];
 const hostP=list.find(p=>p.seatId===0)||list[0];
 const s=W.create(Number.isInteger(hostP.car)?hostP.car:0,cfg.arena,'classic',cfg.size,0);
 delete s.chapter;delete s.boss;
 s.humans=list.map(p=>p.seatId);
 s.skill=cfg.skill;
 s.seed=(seed!==undefined?seed:s.seed)>>>0;
 if(cfg.sky)s.hour=cfg.sky;
 if(cfg.weather)s.element=W.Weather.element(cfg.arena,s.hour);
 for(const p of list){
  const idx=p.seatId,spec=W.GARAGE[p.car]||W.GARAGE[0];
  if(s.cars[idx]){
   Object.assign(s.cars[idx],{type:W.GARAGE[p.car]?p.car:0,spec,maxHp:spec.hp,hp:spec.hp,rivalName:p.name||spec.name});
   applyCosmeticLook(s.cars[idx],p.looks);
  }
 }
 W.stockArena(s);
 W.setupMatch(s,cfg.grid,returns,isFull);
 if(isFull&&Night){
  s.night={};
  window.LCRCollapse?.begin(s);
 }
 s.panels=!!Panels;
 if(isFull&&window.LCRShows)s.shows=window.LCRShows.setup((showSeed!==undefined?showSeed:Math.floor(Math.random()*4294967296))>>>0);
 if(isFull)window.LCR3D?.prepare?.(s);
 delete s.broadcast;delete s.air;delete s.mutators;delete s.perks;delete s.tricks;delete s.assist;
 return {s,cfg};
}
function updateSpectatePlate(){
 const el=$('spectatePlate');if(!el)return;
 const showPlate=mp.active&&(mp.spectating||mp.waiting||mp.gridWait||mp.reconnecting)&&mode==='playing'&&!mp.paused;
 el.hidden=!showPlate;
 if(!showPlate)return;
 const count=typeof mp.gridWait==='number'&&!mp.waiting&&!mp.reconnecting;
 hudAttr(el,'data-count',String(count));
 if(mp.reconnecting){hudText('spectatePlate','Reconnecting.');return;}
 if(mp.waiting){hudText('spectatePlate','Waiting for the host.');return;}
 if(mp.gridWait){hudText('spectatePlate',count?String(mp.gridWait):mp.gridWait);return;}
 const target=state.cars[mp.viewCar];
 const name=target?(mp.names[mp.viewCar]||target.rivalName||target.spec?.name||('Driver '+mp.viewCar)):'Driver';
 hudText('spectatePlate','Wrecked. Watching '+name+'.');
}
// How the line has been for the last minute. A friend's number is the time from a
// press to the host's answer. The host hears no answer, only how steady people are.
function lineNote(){
 const q=mp.session?.lineReport?.();
 if(!q)return '';
 if(mp.reconnecting)return 'Reconnecting.';
 if(!q.gap)return mp.role==='guest'?'Checking the connection.':'';
 const trip=q.rtt?.mid||0,gap=q.gap.high;
 return 'Connection '+(trip<=120&&gap<=120?'good':trip<=220&&gap<=250?'fair':'poor')+'.'+(q.rtt?' '+Math.round(trip)+' ms.':'');
}
function showLine(){
 mp.lineAt=last+1000;
 if(!$('endNote'))return;
 const text=lineNote();
 $('endNote').hidden=!text;hudText('endNote',text);
}
function browserName(ua=navigator.userAgent||''){
 // Every browser also claims to be older ones, so the order matters.
 const [name,key]=[['Edge','Edg'],['Opera','OPR'],['Firefox','Firefox'],['Chrome','Chrome'],['Safari','Version']].find(q=>ua.includes(q[1]+'/'))||['Unknown browser'];
 const system=[['iPhone','iPhone'],['iPad','iPad'],['Android','Android'],['Windows','Windows'],['Mac','Macintosh'],['Linux','Linux']].find(q=>ua.includes(q[1]))?.[0];
 return name+(key?' '+parseInt(ua.split(key+'/')[1]):'')+(system?' on '+system:'');
}
// No names, room code or key, so it is safe to paste anywhere.
function lineReportText(){
 const q=mp.session?.lineReport?.();
 if(!q)return '';
 const row=(label,v,unit)=>v&&label+': middle '+Math.round(v.mid)+unit+', 95% within '+Math.round(v.high)+unit+', worst '+Math.round(v.worst)+unit;
 const times=n=>n+(n===1?' time':' times'),people=mp.players.length,host=mp.role==='host';
 return ['Last Car Running connection report','Build '+BUILD_NUM+', '+browserName(),
  (host?'Host':'Friend')+', '+people+(people===1?' player':' players')+', '+arenaMeta().name,'Last 60 seconds:',
  row('Round trip',q.rtt,' ms'),row(host?'Between friends’ controls':'Between updates',q.gap,' ms'),row('Corrections',q.fix,' units'),
  (host?'Reconnected ':'Waited for the host '+times(mp.waits)+', reconnected ')+times(q.reconnects)
 ].filter(Boolean).join('\n');
}
if($('copyLine'))$('copyLine').onclick=async()=>{
 const text=lineReportText(),status=$('copyStatus');
 if(!text)return;
 let copied=false;
 try{if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(text);copied=true;}}catch(_){}
 if(!mp.active||!mp.paused||!status)return;
 status.textContent=copied?'Connection report copied.':text;
 status.hidden=false;
 status.scrollIntoView?.({block:'nearest'});
};
function cycleSpectate(dir){
 if(!mp.active||!mp.spectating||!state?.cars?.length)return mp.viewCar;
 const alive=mpAliveIds(state,mp.localId);
 if(!alive.length)return mp.viewCar;
 const step=dir<0?-1:1,at=alive.indexOf(mp.viewCar);
 mp.viewCar=at<0?alive[0]:alive[(at+step+alive.length)%alive.length];
 updateSpectatePlate();dirty=true;
 return mp.viewCar;
}
// Rounds won by each person, once this page or the room has finished a round.
function mpScore(){
 if(mp.players.length<2||!mp.rounds&&!mp.players.some(p=>p.wins))return '';
 return 'Rounds won: '+mp.players.map(p=>(p.name||'Driver '+p.seatId)+' '+(p.wins||0)).join(', ')+'.';
}
function showMpScore(){
 const id=mp.ended?'endNote':'roomScore',el=$(id);
 if(!el)return;
 const text=[mp.ended&&mp.reconnecting?'Reconnecting.':'',mpScore()].filter(Boolean).join(' ');
 el.hidden=!text;hudText(id,text);
}
function syncRoomRoster(){
 showMpScore();
 const roster=$('roomRoster');
 if(roster){
  const nodes=mp.players.map(p=>{
   const li=document.createElement('li');
   const carName=(W.GARAGE[p.car]||W.GARAGE[0]).name;
   const roleTag=p.seatId===0?' (Host)':'';
   const statusTag=!p.connected?' Reconnecting':p.aiTakeover?' Bot':p.seatId!==0&&p.ready?' Ready':'';
   li.textContent=(p.name||('Driver '+p.seatId))+roleTag+' '+carName+statusTag;
   li.setAttribute('data-seat',String(p.seatId));
   li.setAttribute('data-ready',String(!!p.ready));
   return li;
  });
  if(roster.replaceChildren)roster.replaceChildren(...nodes);
  else{roster.children.length=0;roster.append(...nodes);}
 }
 const cfg=clampMpSettings(mp.settings),humans=mp.players.length,bots=Math.max(0,cfg.grid-humans);
 const arenaObj=W.ARENAS.find(a=>a.id===cfg.arena)||W.ARENAS[0];
 const fill=mp.role==='host'?
  (bots?bots+(bots===1?' AI bot':' AI bots')+' will fill the remaining seats.':cfg.grid+' human slots ready.'):
  arenaObj.name+'. '+(cfg.size==='compact'?'Compact':'Full')+' map. '+cfg.grid+' cars with '+bots+(bots===1?' bot.':' bots.')+' '+(W.SKILLS[cfg.skill]?.label||'Normal')+' skill. '+(cfg.lives===3?'3 lives.':'1 life.')+
   (cfg.weather?' '+W.Weather.ELEMENTS[W.Weather.element(cfg.arena,cfg.sky)].rule:'');
 hudText('roomAiFill',fill);
 if($('roomHostControls'))$('roomHostControls').hidden=mp.role!=='host';
 if($('roomStart')){$('roomStart').hidden=mp.role!=='host';$('roomStart').disabled=mp.role!=='host'||mp.reconnecting;}
 if($('roomReady'))$('roomReady').hidden=mp.role==='host';
}
function openRoomPanel(prefill=''){
 if(!$('roomPanel'))return;
 if(looksOpen)toggleLooks(false);
 mp.lobbyOpen=true;
 $('roomPanel').hidden=false;
 if($('roomName'))$('roomName').value=loadMpName();
 if($('roomCodeInput')&&prefill)$('roomCodeInput').value=prefill;
 if(!mp.session){
  if($('roomLobby'))$('roomLobby').hidden=true;
  if($('roomRefresh'))$('roomRefresh').hidden=true;
  hudText('roomStatus',prefill?'Enter your name and join room '+prefill+'.':'Create a room or enter a friend’s code.');
 }
 clampRoomGrid();
 if(prefill&&$('roomJoin'))$('roomJoin').focus?.({preventScroll:true});
 else if($('roomName'))$('roomName').focus?.({preventScroll:true});
}
function closeRoomPanel(){
 if(mp.session&&!mp.active)leaveMpRoom();
 mp.lobbyOpen=false;
 if($('roomPanel'))$('roomPanel').hidden=true;
 if(mode==='garage')$('friends')?.focus?.({preventScroll:true});
 saveOffline();
}
function mpMarkImpact(q){
 if(mp.active&&mp.role==='host'&&q&&typeof q.eid==='number'){
  if(mp.impBuf.length>=MP_BUF_CAP)mp.impBuf.shift();
  mp.impBuf.push({eid:q.eid,by:q.by,target:q.target,amount:q.amount,kind:q.kind,ko:!!q.ko,credited:!!q.credited,dx:q.dx||0,dy:q.dy||0,gun:q.gun});
 }
 markImpact(q);
}
// What a guest sees: the same match, with everybody else eased between the last
// two updates. The view and its cars stay the same objects from frame to frame,
// so the camera, skid marks and suspension carry on. It never writes to the match.
const mpViews=new WeakMap();
function mpRenderView(base){
 if(!mp.session)return base;
 const interp=mp.session.getInterpolatedCars?.(),err=mp.session.advanceBlend?.();
 let v=mpViews.get(base);
 if(!v)mpViews.set(base,v={s:Object.create(base),cars:[],from:-1,at:0});
 v.cars.length=base.cars.length;
 base.cars.forEach((c,i)=>{
  let q=v.cars[i];
  if(!q||Object.getPrototypeOf(q)!==c)q=v.cars[i]=Object.create(c);
  const own=i===mp.localId&&!mp.spectating?(err?.remainMs>0&&(err.x||err.y)?{x:c.x+err.x,y:c.y+err.y}:{}):interp?.[i]||{};
  for(const k of Object.keys(q))if(!(k in own))delete q[k];
  Object.assign(q,own);
 });
 v.s.cars=v.cars;
 // Nobody predicts for a wrecked driver, so the clock only moves with each
 // update. Fill in between, and never let the picture run backwards.
 if(v.from!==base.time){v.from=base.time;v.at=last;}
 const now=base.time+(mp.spectating?Math.min(.1,Math.max(0,last-v.at)/1000):0),shown=v.time??now;
 v.s.time=v.time=now<shown&&shown-now<1?shown:now;
 return v.s;
}
function computeMpStandings(s){
 const drivers=s.matchRules?.drivers||[],winnerId=s.mpWinner;
 return s.cars.map((c,i)=>{
  const d=drivers[i]||{kos:0,dealt:0,crowns:0};
  const alive=c.hp>0||!!c.backAt;
  return {
   id:i,name:mp.names[i]||c.rivalName||c.spec?.name||('Driver '+i),type:c.type,
   hp:Math.max(0,Math.ceil(c.hp||0)),alive,isWinner:winnerId===i,
   kos:d.kos||0,dealt:Math.round(d.dealt||0),crowns:d.crowns||0,human:!!(s.humans&&s.humans.includes(i))
  };
 }).sort((a,b)=>Number(b.isWinner)-Number(a.isWinner)||Number(b.alive)-Number(a.alive)||b.hp-a.hp||b.kos-a.kos||b.dealt-a.dealt||a.id-b.id)
  .map((row,idx)=>({...row,place:idx+1}));
}
function enterMpState(s,cfg,players,localId,reconnected=false){
 if(mp.savedArena===null)mp.savedArena=arena;
 const idx=W.ARENAS.findIndex(a=>a.id===cfg.arena);
 if(idx>=0)selectArena(idx);
 mp.reconnecting=false;mp.awaitSnap=reconnected;
 mp.gridWait=reconnected?null:'Waiting for the grid.';
 mp.goAt=0;mp.loadDeadline=last+20000;
 mp.active=true;mp.localId=localId;mp.viewCar=localId;mp.players=players;mp.settings=cfg;
 mp.names={};for(const p of players)mp.names[p.seatId]=p.name;
 mp.spectating=false;mp.paused=false;mp.wasActiveLocal=false;mp.ended=false;mp.endSent=false;mp.standings=null;
 mp.evBuf=[];mp.impBuf=[];mp.snapAcc=0;mp.tick=0;mp.wantWeapon=null;mp.weaponRev=0;mp.lastWeaponRev={};mp.hornAt={};
 mp.specPrev={fire:false,left:false,right:false};mp.lobbyOpen=false;mp.quiet=mp.predictedLead=0;mp.waiting=false;
 if($('roomPanel'))$('roomPanel').hidden=true;
 state=s;acc=0;intro=0;finale=null;lastBlow=null;hitStop=0;shake=0;nextWildCall=0;
 feed=[];flashes=[];match=blankMatch();impact={out:null,in:null};incomingSectors.length=0;
 protectedUntil=0;toastUntil=0;clearTape();jury=null;winner=null;banter=null;hud='';
 const vp=viewCar();cx=vp.x;cy=vp.y;
 audio?.setArena?.(cfg.arena);audio?.setBoss?.(false);restoreAudio();audio?.effect?.('signPress');
 holdUntil=!reconnected&&stillLoading()?mp.loadDeadline:0;
 nameLoading();show('playing');clearInput();$('view').focus?.();
 if(!holdUntil&&!reconnected&&mp.role==='guest')mp.session.sendLoaded();
 const skyRule=W.Weather.ELEMENTS[s.element];
 if(skyRule){pushFeed(skyRule.name.toUpperCase()+' • '+skyRule.brief.slice(0,-1).toUpperCase(),'warn',9);toast(skyRule.call,3.4);}
}
function finishMpMatch(msg){
 if(mp.ended)return;
 mp.ended=true;mp.paused=false;mp.spectating=false;mp.reconnecting=false;holdUntil=0;
 if(!mp.lost)mp.rounds++;
 const winnerId=msg&&msg.winner!==undefined?msg.winner:(state.mpWinner??null);
 mp.standings=msg?.standings||computeMpStandings(state);
 won=winnerId===mp.localId;
 const d=state.matchRules?.drivers?.[mp.localId];
 if(d){match.kos=d.kos||0;match.dealt=d.dealt||0;match.score=(d.kos||0)*500+(d.crowns||0)*300;}
 const myRow=mp.standings.find(r=>r.id===mp.localId);
 const winRow=mp.standings.find(r=>r.id===winnerId);
 hudText('endTag',arenaMeta().name.toUpperCase()+' / FRIENDS');
 hudText('endTitle',mp.lost?mp.lost[0]:winnerId===null?'No Survivors':won?'Last Car Running':'Finished #'+(myRow?.place||'?'));
 hudText('endText',mp.lost?mp.lost[1]:winnerId===null?'Nobody made it out.':won?'You won the room derby.':(winRow?.name||'A rival')+' won the room derby.');
 showMpScore();
 $('back').textContent=mp.hostLeft?'Garage':'Leave room';
 matchCard(won);show('ended');clearInput();
 if(!mp.hostLeft&&$('mpBackRoom'))$('mpBackRoom').focus?.({preventScroll:true});
 else $('back')?.focus?.({preventScroll:true});
}
function backToMpRoom(){
 if(!mp.session||mp.hostLeft){leaveMpRoom();return;}
 mp.active=false;mp.paused=false;mp.wasActiveLocal=false;mp.spectating=false;mp.ended=false;mp.endSent=false;mp.standings=null;
 mp.lobbyOpen=true;mp.ready=false;
 if($('roomReady'))$('roomReady').setAttribute('aria-pressed','false');
 if($('roomPanel'))$('roomPanel').hidden=false;
 if($('roomLobby'))$('roomLobby').hidden=false;
 show('garage');syncRoomRoster();
 hudText('roomStatus',mp.reconnecting?roomNote():mp.role==='host'?'Back in the room. Ready for the next round.':'Back in the room. Press Ready for the next round.');
}
function leaveMpRoom(){
 if(mp.session){try{mp.session.close();}catch(_){}mp.session=null;}
 const prevArena=mp.savedArena;
 holdUntil=0;mp.gridWait=null;mp.confirmStart=false;mp.reconnecting=false;mp.awaitSnap=false;
 mp.active=false;mp.role=null;mp.localId=0;mp.viewCar=0;mp.roomCode=null;mp.players=[];mp.names={};
 mp.spectating=false;mp.paused=false;mp.wasActiveLocal=false;mp.ended=false;mp.endSent=false;mp.standings=null;
 mp.hostLeft=false;mp.lost=null;mp.mismatch=false;mp.lobbyOpen=false;mp.ready=false;mp.savedArena=null;mp.rounds=0;mp.waits=0;
 mp.evBuf=[];mp.impBuf=[];mp.snapAcc=0;mp.tick=0;mp.wantWeapon=null;mp.weaponRev=0;mp.lastWeaponRev={};
 if($('roomLobby'))$('roomLobby').hidden=true;
 if($('roomPanel'))$('roomPanel').hidden=true;
 if($('roomRefresh'))$('roomRefresh').hidden=true;
 if($('spectatePlate'))$('spectatePlate').hidden=true;
 if($('mpBackRoom'))$('mpBackRoom').hidden=true;
 if(prevArena!==null)selectArena(prevArena);
 state=newBoard();cx=770;cy=470;show('garage');clearInput();$('friends')?.focus?.({preventScroll:true});
 saveOffline();
}
// The room is gone, because the host left or this player's own line dropped.
function loseRoom(title,text,status){
 mp.hostLeft=true;mp.lost=[title,text];mp.reconnecting=false;
 if(mp.session){try{mp.session.close();}catch(_){}mp.session=null;}
 if(mp.active&&!mp.ended){
  finishMpMatch({winner:null,standings:computeMpStandings(state)});
  return;
 }
 if($('roomLobby'))$('roomLobby').hidden=true;
 if($('mpBackRoom'))$('mpBackRoom').hidden=true;
 hudText('roomStatus',status);
 // The room panel is out of sight behind the results.
 if(mp.ended&&$('endNote')){$('endNote').hidden=false;hudText('endNote',[status,mpScore()].filter(Boolean).join(' '));}
}
const roomNote=()=>mp.reconnecting?'Reconnecting.':mp.role==='host'?'Share the room code or invite link.':'Waiting for the host to start.';
function makeMpCallbacks(){
 return {
  onLobby({code,role,localId,players,settings}){
   mp.confirmStart=false;
   if(code)mp.roomCode=code;
   if(role)mp.role=role;
   if(Number.isInteger(localId))mp.localId=localId;
   if(Array.isArray(players))mp.players=players;
   mp.names={};for(const p of mp.players)mp.names[p.seatId]=p.name;
   if(settings&&mp.role==='guest')mp.settings=clampMpSettings(settings);
   if(mp.role==='guest'&&mp.roomCode)saveMpToken(mp.roomCode,mp.session?.getToken?.());
   if($('roomCodeDisplay')&&mp.roomCode)hudText('roomCodeDisplay',mp.roomCode);
   if($('roomLobby'))$('roomLobby').hidden=false;
   syncRoomRoster();
   if(!mp.active)hudText('roomStatus',roomNote());
  },
  onReconnecting(){
   mp.reconnecting=true;mp.wasActiveLocal=false;mp.lostAt=last;mp.lineAt=0;
   clearInput();acc=0;
   updateSpectatePlate();
   if(mp.role==='host')mp.players=mp.session.getPlayers();
   if(!mp.active){hudText('roomStatus',roomNote());syncRoomRoster();}
   else if(mp.ended)showMpScore();
  },
  onReconnected({inMatch}){
   mp.reconnecting=false;mp.quiet=0;mp.waiting=false;mp.lineAt=0;
   if(!inMatch){
    // The round ended while this page was offline. Results stay up until Back to room.
    if(mp.active&&!mp.ended)backToMpRoom();
    else if(!mp.active){hudText('roomStatus',roomNote());syncRoomRoster();}
    else showMpScore();
    return;
   }
   if(mp.goAt)mp.goAt+=last-mp.lostAt;
   updateSpectatePlate();
  },
  onMatchInit(msg){
   if(document.hidden)mp.session.sendAway();
   if(msg.reconnected&&mp.active&&!mp.ended&&msg.roundId===mp.roundId){
    // Keep the same car and camera until the first full update catches us up.
    mp.awaitSnap=true;
    return;
   }
   mp.roundId=msg.roundId;
   const players=(Array.isArray(msg.players)?msg.players:[]).filter(p=>[0,1,2,3].includes(p?.seatId));
   const {s,cfg}=buildMpBoard(msg.settings,players,msg.seed,msg.showSeed);
   mp.session?.attachState?.(s);
   const localId=Number.isInteger(msg.localId)?msg.localId:(mp.session?.getLocalId?.()??0);
   enterMpState(s,cfg,players,localId,msg.reconnected);
   mp.lastSeenEid=mp.session?.getLastSeenEid?.()||0;
  },
  onSnap(snap,info){
   mp.quiet=0;mp.awaitSnap=false;
   // Guest physics has already played these pending inputs beyond the host snapshot.
   // Bound the estimate to two snapshots so a slow connection keeps a usable cue.
   mp.predictedLead=Math.min(.1,(info?.replayed||0)/60);
   if(mp.gridWait!==(snap.gridWait||null)){
    mp.gridWait=snap.gridWait||null;
    if(holdUntil&&(!mp.gridWait||typeof mp.gridWait==='number'))release();
    updateSpectatePlate();
   }
   if(mp.session)mp.lastSeenEid=mp.session.getLastSeenEid?.()||mp.lastSeenEid;
   if(info?.applied)dirty=true;
  },
  onEvents(events){
   if(!mp.active||!Array.isArray(events))return;
   const a=idleActions();
   for(const k of events)handleMatchEvent(k,a);
  },
  onImpacts(impacts){
   if(!mp.active||!Array.isArray(impacts))return;
   for(const q of impacts)markImpact(q);
  },
  onMatchEnd(msg){
   if(mp.active)finishMpMatch(msg);
  },
  onMismatch(){
   mp.mismatch=true;
   if(mp.active){loseRoom('Update available','Refresh to join.','Update available.');return;}
   if(mp.session){try{mp.session.close();}catch(_){}mp.session=null;}
   if($('roomLobby'))$('roomLobby').hidden=true;
   if($('roomRefresh'))$('roomRefresh').hidden=false;
   hudText('roomStatus','Update available. Refresh to join.');
  },
  onHostLeft(info){
   loseRoom('Host disconnected',info?.refresh?'The host closed or refreshed the page. The match ended.':'The host left the room.','Host disconnected.');
  },
  onClose(info){
   if(!mp.session)return;
   const joined=mp.active||!$('roomLobby')?.hidden;
   loseRoom('Connection lost',
    info?.code===4001?'Room is full.':mp.role==='host'?'Your connection dropped, so the room closed.':'Could not reconnect to the match.',
    info?.code===4004?'No room has that code.':info?.code===4001?'Room is full.':joined?'Could not reconnect to the room.':'Could not connect to room.');
  },
  onPeerStatus({seatId,status,players,player}){
   if(Array.isArray(players))mp.players=players;
   mp.names={};for(const p of mp.players)mp.names[p.seatId]=p.name;
   if(mp.role==='host'&&status==='reconnected'&&Number.isInteger(seatId))delete mp.lastWeaponRev[seatId];
   if(!mp.active)syncRoomRoster();
   else if(player?.name){
    if(status==='ai_takeover')pushFeed(player.name+' disconnected. Bot driving.','warn',3.5);
    else if(status==='reconnected')pushFeed(player.name+' reconnected.','mint',3);
    else if(status==='expired')pushFeed(player.name+' slot closed. Bot driving.','warn',3.5);
   }
  },
  onHorn:hornFrom,
  onQueued(){
   $('roomLobby').hidden=true;
   hudText('roomStatus',"Match in progress. You're in the next round.");
  },
  onError(err){
   if(err?.type==='room_full')hudText('roomStatus','Room is full.');
   else if(!mp.active)hudText('roomStatus','Could not connect to room.');
  }
 };
}
async function createMpRoom(){
 if(!window.LCRNet){hudText('roomStatus','Multiplayer is unavailable.');return;}
 if(mp.session){try{mp.session.close();}catch(_){}mp.session=null;}
 const name=saveMpName($('roomName')?.value||'Host')||'Host';
 const cfg=readRoomControls();
 mp.role='host';mp.settings=cfg;mp.hostLeft=false;mp.lost=null;mp.mismatch=false;mp.rounds=mp.waits=0;
 if($('roomRefresh'))$('roomRefresh').hidden=true;
 mp.session=window.LCRNet.createSession({build:BUILD_NUM,role:'host',name,car:choice,looks:{...look},settings:cfg,...makeMpCallbacks()});
 hudText('roomStatus','Creating room...');
 try{
  const res=await mp.session.createRoom();
  mp.roomCode=res.code;mp.localId=0;
  mp.players=mp.session.getPlayers();
  mp.names={};for(const p of mp.players)mp.names[p.seatId]=p.name;
  if($('roomCodeDisplay'))hudText('roomCodeDisplay',mp.roomCode);
  if($('roomLobby'))$('roomLobby').hidden=false;
  syncRoomRoster();
  hudText('roomStatus','Share the room code or invite link.');
 }catch(_){
  if(mp.session){try{mp.session.close();}catch(_){}mp.session=null;}
  hudText('roomStatus','Could not reach the room server.');
 }
}
async function joinMpRoom(){
 if(!window.LCRNet){hudText('roomStatus','Multiplayer is unavailable.');return;}
 const code=String($('roomCodeInput')?.value||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,4);
 if($('roomCodeInput'))$('roomCodeInput').value=code;
 if(!MP_CODE_RE.test(code)){hudText('roomStatus','Enter a 4-character room code.');return;}
 if(mp.session){try{mp.session.close();}catch(_){}mp.session=null;}
 const name=saveMpName($('roomName')?.value||'Driver')||'Driver';
 const savedToken=loadMpToken(code);
 mp.role='guest';mp.roomCode=code;mp.hostLeft=false;mp.lost=null;mp.mismatch=false;mp.ready=false;mp.rounds=mp.waits=0;
 if($('roomRefresh'))$('roomRefresh').hidden=true;
 if($('roomReady'))$('roomReady').setAttribute('aria-pressed','false');
 mp.session=window.LCRNet.createSession({build:BUILD_NUM,role:'guest',code,token:savedToken||undefined,name,car:choice,looks:{...look},...makeMpCallbacks()});
 hudText('roomStatus','Joining room...');
 try{
  await mp.session.joinRoom(code,{token:savedToken||undefined,name,car:choice,looks:{...look}});
  saveMpToken(code,mp.session.getToken?.());
 }catch(_){
  if(mp.session){try{mp.session.close();}catch(_){}mp.session=null;}
  hudText('roomStatus','Could not connect to room.');
 }
}
function startMpHost(){
 if(mp.role!=='host'||!mp.session||mp.active||mp.reconnecting)return;
 const unready=mp.session.getPlayers().find(p=>p.seatId&&p.connected&&!p.ready);
 if(unready&&!mp.confirmStart){
  mp.confirmStart=true;
  hudText('roomStatus',unready.name+" isn't ready. Press Start again to go anyway.");
  return;
 }
 mp.confirmStart=false;
 const name=saveMpName($('roomName')?.value||'Host')||'Host';
 mp.session.updateHostProfile({name,car:choice,looks:{...look}});
 const cfg=readRoomControls();
 mp.settings=cfg;
 mp.session.updateSettings(cfg);
 const players=mp.session.getPlayers();
 const seed=Math.floor(Math.random()*4294967296)>>>0;
 const showSeed=Math.floor(Math.random()*4294967296)>>>0;
 const {s,cfg:finalCfg}=buildMpBoard(cfg,players,seed,showSeed);
 const initPayload={settings:finalCfg,players:players.map(p=>({seatId:p.seatId,name:p.name,car:p.car,looks:p.looks})),seed,showSeed};
 mp.session.startMatch(initPayload);
 enterMpState(s,finalCfg,players,0);
 holdMpGrid(0,true);
}
// The host's existing updates carry the wait, the count, then the released grid.
// Neither the host nor a predicting guest runs the world during this interval.
function holdMpGrid(dt,first=false){
 if(mp.role!=='host')return;
 const loading=holdUntil?mp.names[0]:mp.session.loadingName();
 if(!mp.goAt&&(!loading||last>=mp.loadDeadline))mp.goAt=last+3000;
 const count=Math.max(0,Math.ceil((mp.goAt-last)/1000));
 const next=mp.goAt?count||null:'Waiting for '+loading+'.';
 if(next!==mp.gridWait){mp.gridWait=next;updateSpectatePlate();}
 mp.snapAcc+=dt;
 if(first||mp.snapAcc>=1/20||!next){
  mp.snapAcc=first||!next?0:mp.snapAcc-1/20;
  mp.session.broadcastSnap(state,{ev:[],imp:[],tick:0,gridWait:next});
 }
}
function stepMpMatch(dt,rawActions){
 mp.session?.tick?.();
 if(mp.paused&&!mp.ended&&last>=mp.lineAt)showLine();
 if(mp.reconnecting||mp.ended||!mp.active)return;
 const meCar=myCar();
 // The host's page stops when its tab is hidden, and so must everybody else's
 // match. Driving on alone would only end in a jump back.
 mp.quiet+=dt;
 const waiting=mp.role==='guest'&&mp.quiet>.6;
 if(waiting!==mp.waiting){mp.waiting=waiting;if(waiting)mp.waits++;updateSpectatePlate();}
 if(mp.awaitSnap)return;
 if(mp.gridWait){
  holdMpGrid(dt);
  tapFire=tapSpecial=tapDrift=tapFreeze=tapShield=tapMine=tapHop=tapRear=false;
  return;
 }
 if(isLocalEliminated(meCar)){
  if(!mp.spectating||!isAliveCar(state.cars[mp.viewCar])){
   mp.spectating=true;
   mp.viewCar=pickSpectateTarget(state,mp.viewCar,state.humans,mp.localId);
   updateSpectatePlate();
  }
 }else if(mp.spectating&&isLocalAliveCheck(meCar)){
  mp.spectating=false;mp.viewCar=mp.localId;updateSpectatePlate();
 }
 if(mp.spectating&&!mp.paused&&mode==='playing'){
  const fire=!!rawActions.fire,right=rawActions.steer>.4,left=rawActions.steer<-.4;
  if(fire&&!mp.specPrev.fire||right&&!mp.specPrev.right)cycleSpectate(1);
  else if(left&&!mp.specPrev.left)cycleSpectate(-1);
  mp.specPrev={fire,left,right};
 }else{
  mp.specPrev={fire:!!rawActions.fire,left:rawActions.steer<-.4,right:rawActions.steer>.4};
 }
 const activeLocal=!mp.paused&&mode==='playing'&&!mp.spectating&&!mp.waiting&&!document.hidden;
 if(mp.role==='guest'&&mp.wasActiveLocal&&!activeLocal){
  mp.session?.sendInput?.(idleActions());
  mp.session?.flushInput?.();
 }
 mp.wasActiveLocal=activeLocal;
 const localActions=activeLocal?{...rawActions}:idleActions();
 const tapOnly={drift:false,fire:false,special:false,freeze:false,shield:false,mine:false,hop:false,rear:false};
 if(activeLocal){
  if(!localActions.fire||tapFire)match.remoteHeld=false;
  if(match.remoteHeld&&W.triggerWeapon(meCar)==='remote')localActions.fire=false;
  tapOnly.drift=tapDrift&&!localActions.drift;tapOnly.fire=tapFire&&!localActions.fire;
  tapOnly.special=tapSpecial&&!localActions.special;tapOnly.freeze=tapFreeze&&!localActions.freeze;
  tapOnly.shield=tapShield&&!localActions.shield;tapOnly.mine=tapMine&&!localActions.mine;
  tapOnly.hop=tapHop&&!localActions.hop;tapOnly.rear=tapRear&&!localActions.rear;
  localActions.drift||=tapDrift;localActions.fire||=tapFire;localActions.special||=tapSpecial;
  localActions.freeze||=tapFreeze;localActions.shield||=tapShield;localActions.mine||=tapMine;
  localActions.hop||=tapHop;localActions.rear||=tapRear;
  if(mp.wantWeapon){localActions.weapon=mp.wantWeapon;localActions.weaponRev=mp.weaponRev;}
 }
 if(shake>0)shake=Math.max(0,shake-dt*2.8);
 acc+=dt;
 while(acc>=1/60){
  tapFire=tapSpecial=tapDrift=tapFreeze=tapShield=tapMine=tapHop=tapRear=false;
  if(mp.role==='host'){
   const inputsById=mp.session.getGuestInputs();
   for(const [k,inp] of Object.entries(inputsById)){
    const sid=Number(k);
    if(inp&&inp.weapon&&inp.weaponRev!==mp.lastWeaponRev[sid]&&state.cars[sid]){
     mp.lastWeaponRev[sid]=inp.weaponRev;
     W.selectWeapon?.(state.cars[sid],inp.weapon);
    }
   }
   if(isAliveCar(meCar))inputsById[mp.localId]=localActions;
   W.step(state,inputsById,1/60,mpMarkImpact);
   if(meCar&&!mp.paused)meCar.highBeam=prefs.highBeam;
   for(let i=0;i<state.events.length;i++){
    const ev=state.events[i];
    if(ev&&typeof ev.eid==='number'){
     if(mp.evBuf.length>=MP_BUF_CAP)mp.evBuf.shift();
     mp.evBuf.push(ev);
    }
   }
   const news=state.events.splice(0);
   for(const k of news)handleMatchEvent(k,localActions);
   mp.tick++;mp.snapAcc+=1/60;
   if(mp.snapAcc>=1/20){
    mp.snapAcc=Math.min(mp.snapAcc-1/20,1/20);
    mp.session.broadcastSnap(state,{ev:mp.evBuf,imp:mp.impBuf,tick:mp.tick});
    mp.evBuf.length=0;mp.impBuf.length=0;
   }
   const o=W.outcome(state);
   if(o&&!mp.endSent){
    mp.endSent=true;
    const standings=computeMpStandings(state);
    mp.session.broadcastSnap(state,{ev:mp.evBuf,imp:mp.impBuf,tick:mp.tick});
    mp.evBuf.length=0;mp.impBuf.length=0;
    const endMsg={winner:state.mpWinner??null,outcome:o,standings};
    mp.session.endMatch(endMsg);
    finishMpMatch(endMsg);
    break;
   }
  }else if(mp.role==='guest'){
   if(activeLocal&&isAliveCar(meCar)){
    mp.session.predictStep(state,localActions,1/60,{send:true});
   }else if(!mp.waiting)W.settle(state,1/60);
   if(state.events.length)state.events.length=0;
  }
  for(const k of ['drift','fire','special','freeze','shield','mine','hop','rear']){
   if(tapOnly[k])localActions[k]=false;
  }
  acc-=1/60;
 }
 const d=state.matchRules?.drivers?.[mp.localId];
 if(d){match.kos=d.kos||0;match.dealt=d.dealt||0;match.score=(d.kos||0)*500+(d.crowns||0)*300;}
}
const isLocalAliveCheck=isAliveCar;
if($('friends'))$('friends').onclick=()=>{if(mode==='garage')openRoomPanel();};
if($('roomClose'))$('roomClose').onclick=closeRoomPanel;
if($('roomCreate'))$('roomCreate').onclick=createMpRoom;
if($('roomJoin'))$('roomJoin').onclick=joinMpRoom;
if($('roomStart'))$('roomStart').onclick=startMpHost;
if($('roomLeave'))$('roomLeave').onclick=leaveMpRoom;
if($('mpBackRoom'))$('mpBackRoom').onclick=backToMpRoom;
if($('roomRefresh'))$('roomRefresh').onclick=()=>{try{location?.reload?.();}catch(_){}};
if($('roomReady'))$('roomReady').onclick=()=>{
 if(!mp.session||mp.role==='host')return;
 mp.ready=!mp.ready;
 $('roomReady').setAttribute('aria-pressed',String(mp.ready));
 mp.session.sendProfile({ready:mp.ready});
};
if($('roomCopy'))$('roomCopy').onclick=async()=>{
 if(!mp.roomCode)return;
 const base=typeof location==='object'?(location.origin||'')+(location.pathname||''):'';
 const url=base+'?room='+mp.roomCode;
 try{
  if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(url);hudText('roomStatus','Invite link copied.');return;}
 }catch(_){}
 hudText('roomStatus','Share code '+mp.roomCode+'.');
};
if($('roomName'))$('roomName').addEventListener?.('change',()=>{
 const name=saveMpName($('roomName').value);
 $('roomName').value=name;
 if(mp.session&&!mp.active)mp.session.sendProfile({name:name||'Driver'});
});
if($('roomCodeInput'))$('roomCodeInput').addEventListener?.('input',()=>{
 $('roomCodeInput').value=String($('roomCodeInput').value||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,4);
});
for(const id of ['roomArena','roomSize','roomGrid','roomLives','roomSkill','roomSky','roomWeather']){
 const el=$(id);
 if(el?.addEventListener)el.addEventListener('change',()=>{
  const cfg=readRoomControls();
  mp.settings=cfg;
  try{window.localStorage?.setItem(MP_ROOM_KEY,JSON.stringify(cfg));}catch(_){}
  if(mp.role==='host')mp.session?.updateSettings?.(cfg);
  syncRoomRoster();
 });
}
try{
 const saved=JSON.parse(window.localStorage?.getItem(MP_ROOM_KEY)||'null');
 if(saved)writeRoomControls(clampMpSettings(saved));
}catch(_){}
try{
 const bootRoom=typeof URLSearchParams==='function'&&typeof location==='object'&&location.search?
  String(new URLSearchParams(location.search).get('room')||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,4):'';
 if(MP_CODE_RE.test(bootRoom))openRoomPanel(bootRoom);
}catch(_){}
requestAnimationFrame(frame);
// Each active impact leaves a short edge marker. Separate bearings remain
// visible when several rivals hit at once.
// The map, gauges and energy row move with device size and control settings.
// Read their bounds together, only while taking damage, never on every frame.
function impactPanels(){
 if(impact.layout?.until>state.time&&impact.layout.w===pw&&impact.layout.h===ph)return impact.layout.panels;
 const origin=cv.getBoundingClientRect(),panels=[];
 const selector='#heads>*,#bossBar,#tactics button,#costFreeze,#arsenal,#inventoryToggle,#openMap,#faceoff,#rearView,#tell,#driverCall,#killfeed,#toast';
 for(const el of document.querySelectorAll?.(selector)||[]){
  if(el.hidden)continue;
  const b=el.getBoundingClientRect();
  if(b.width&&b.height)panels.push({l:b.left-origin.left,r:b.right-origin.left,t:b.top-origin.top,b:b.bottom-origin.top});
 }
 impact.layout={w:pw,h:ph,until:state.time+.24,panels};
 return panels;
}
function drawDamageEdges(ctx,w,h,sectors,heading,t,reduce){
 if(!sectors.length||w<100||h<100)return;
 ctx.save();
 try{
  for(const q of sectors){
   if(q.until<=t)continue;
   const a=q.bearing-heading,dx=Math.sin(a),dy=-Math.cos(a),cx=w/2,cy=h*.52;
   const edge=10,top=Math.min(74,h*.3),bottom=h-edge;
   const tx=Math.abs(dx)>1e-6?((dx>0?w-edge:edge)-cx)/dx:Infinity;
   const ty=Math.abs(dy)>1e-6?((dy>0?bottom:top)-cy)/dy:Infinity;
   const d=Math.min(tx,ty),x=cx+dx*d,y=cy+dy*d;
   // Keep the minimap and top controls clear on narrow layouts.
   if(!Number.isFinite(x+y))continue;
   const radius=Math.min(25,w*.035,h*.06);
   ctx.globalAlpha=reduce?1:Math.min(1,Math.max(.15,(q.until-t)/.12));
   ctx.beginPath();ctx.moveTo(x-dy*radius,y+dx*radius);ctx.lineTo(x+dy*radius,y-dx*radius);
   ctx.lineCap='round';ctx.lineWidth=6;ctx.strokeStyle='#2a1119';ctx.stroke();
   ctx.lineWidth=3;ctx.strokeStyle=q.kind==='ram'?'#ffd06e':'#ff826e';ctx.stroke();
  }
 }finally{ctx.restore();}
}
// Screen-space cue only. Simulation time freezes the cues with Help/Pause.
// Optional feedback.aim = {x,y} uses the exact projected reticle/vehicle anchor.
function drawImpactOverlay(g,w,h,feedback,t,reduce){
 if(!feedback||!Number.isFinite(t)||!Number.isFinite(w)||!Number.isFinite(h)||Math.min(w,h)<64)return;
 const out=feedback.out,incoming=feedback.in;
 const active=q=>q&&Number.isFinite(q.until)&&q.until>t;
 const hit=active(out),warn=active(incoming)&&Number.isFinite(incoming.angle);
 if(!hit&&!warn)return;
 const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
 const size=clamp(Math.min(w,h)/420,.8,1.15);
 function ink(color,line){
  g.strokeStyle='#120d18';g.lineWidth=(line+3)*size;g.stroke();
  g.strokeStyle=color;g.lineWidth=line*size;g.stroke();
 }
 function opacity(q){return reduce?1:clamp((q.until-t)/.085,.25,1);}
 g.save();
 try{
  g.lineCap='round';g.lineJoin='round';
  if(hit){
   const ox=feedback.aim?.x,oy=feedback.aim?.y;
   const x=clamp(Number.isFinite(ox)?ox:w*.5,23,w-23);
   const y=clamp(Number.isFinite(oy)?oy:h*.45-Math.min(w*.95,h)*.066,23,h-23);
   g.globalAlpha=opacity(out);
   g.beginPath();
   if(out.kind==='ram'&&!out.ko){
    // Distinct paired impact brackets, open so they never hide aim.
    for(const s of [-1,1]){
     g.moveTo(x+s*15*size,y-8*size);g.lineTo(x+s*8*size,y);g.lineTo(x+s*15*size,y+8*size);
    }
   }else{
    for(const i of [-1,1])for(const j of [-1,1]){
     g.moveTo(x+i*7*size,y+j*7*size);g.lineTo(x+i*14*size,y+j*14*size);
     if(out.ko){
      g.moveTo(x+i*19*size,y+j*13*size);
      g.lineTo(x+i*19*size,y+j*19*size);g.lineTo(x+i*13*size,y+j*19*size);
     }
    }
   }
   ink(out.ko?'#ffdaa0':out.kind==='ram'?'#f6ba84':out.color||'#fbf6d8',out.ko?2.8:2.3);
  }
  if(warn){
   // The visible tip points toward the source; the upper HUD and bottom-right
   // minimap remain clear. A ram adds a second, shorter notch.
   const dx=Math.sin(incoming.angle),dy=-Math.cos(incoming.angle),cx=w*.5,cy=h*.52;
   const near=18,top=Math.min(70,h*.28),low=h-near,rx=dx>0?w-near:near,ry=dy>0?low:top;
   const d=Math.min(Math.abs(dx)>.000001?(rx-cx)/dx:Infinity,Math.abs(dy)>.000001?(ry-cy)/dy:Infinity);
   let x=cx+dx*d,y=cy+dy*d;
   const compact=w<600||h<320,aboveMap=h-(compact?72:98);
   if(w>=260&&h>=150&&x>w-(compact?108:148)&&y>aboveMap&&dx>.25)y=aboveMap;
   const label=incoming.label&&w>=260&&h>=180&&g.fillText&&g.strokeText;
   const tx=-dx*46,ty=-dy*25;
   if(label)g.font='900 '+(compact?12:14)+'px "Barlow Small",Arial,sans-serif';
   // Preserve the bearing, sliding the arrow and its name together to
   // the nearest clear panel edge if the HUD would cover either one.
   if(feedback.panels?.length){
    const half=label?(g.measureText?.(incoming.label)?.width||64)/2+6:0;
    const l=label?Math.max(14,half-tx):14,r=label?Math.max(14,half+tx):14;
    const u=label?Math.max(14,12-ty):14,v=label?Math.max(14,12+ty):14;
    x=clamp(x,l,w-r);y=clamp(y,u,h-v);
    const clear=(a,b)=>!feedback.panels.some(p=>a+r>p.l&&a-l<p.r&&b+v>p.t&&b-u<p.b);
    if(!clear(x,y)){
     const xs=[x],ys=[y];
     for(const p of feedback.panels){xs.push(p.l-r,p.r+l);ys.push(p.t-v,p.b+u);}
     let best=Infinity,X=x,Y=y;
     for(const a of xs)for(const b of ys){
      if(a<l||a>w-r||b<u||b>h-v)continue;
      const cost=(a-x)**2+(b-y)**2;
      if(cost<best&&clear(a,b)){best=cost;X=a;Y=b;}
     }
     x=X;y=Y;
    }
   }
   g.globalAlpha=opacity(incoming);
   g.beginPath();
   const chevron=(back,half,reach)=>{
    const u=(back+reach)*size,v=half*size,b=back*size;
    g.moveTo(x-dx*u-dy*v,y-dy*u+dx*v);
    g.lineTo(x-dx*b,y-dy*b);
    g.lineTo(x-dx*u+dy*v,y-dy*u-dx*v);
   };
   chevron(0,8.5,9);
   if(incoming.kind==='ram')chevron(11,5.5,6.5);
   ink('#ff9d89',3);
   // Identify the most recent hit on the existing bearing pointer.
   // Keep the other edges free of names during a pileup.
   if(label){
    const ax=clamp(x+tx,40,w-40),ay=clamp(y+ty,15,h-15);
    g.textAlign='center';g.textBaseline='middle';g.lineWidth=3.7;
    g.strokeStyle='#150e16';g.strokeText(incoming.label,ax,ay);
    g.fillStyle=incoming.color||'#ffb08e';g.fillText(incoming.label,ax,ay);
   }
  }
 }finally{g.restore();}
}
