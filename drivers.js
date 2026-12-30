// The portraits are two-frame strips. The right-hand illustration is the driver's second outfit.
(function(root){
'use strict';
const cast=[
 {id:'frankie',rematch:"I taped your wipeout. Wanna hear it again?",name:'Frankie Rewind',role:'Street racer',outfit:'Silver Replay',title:'Side B',
  bio:'Frankie won her first pink slip racing the mall clock. She still tapes every run. Last week, a voice on a blank cassette called the turns six seconds before she took them.',
  motive:'Win the key to the lost property cage and find the matching tape.',
  chapter:'Behind a wall of lost lunch boxes, Frankie finds a cassette marked BUS 13. Side A is a race she ran last Friday. Side B starts with the starter pistol for tomorrow.',
  ending:'Frankie lets the tape run past the finish. A child says, “Take the service lane.” She rewinds once, then turns the wheel.',
  crown:'Catch me on the rewind.',returning:'Good hit. I kept a copy.',duel:'One take. No rewinds.',win:'That one goes on the mixtape.'},
 {id:'calder',rematch:"I towed you out once. Next one costs double.",name:'Calder Vale',role:'Repo man',outfit:'Paid in Full',title:'The carbon copy',
  bio:'Calder repossessed his first car at sixteen. Thirty years ago he towed a bus from Fossil Falls to the mall. He still collects a check every month for keeping its doors shut.',
  motive:'Buy back the tow slip before June reads his signature on the air.',
  chapter:'The cashier slides Calder the tow slip. There are two signatures. The second one belongs to the little boy who held the flashlight while Calder hooked up the chain.',
  ending:'Calder mails June the original. He leaves the carbon copy under his windshield wiper and drives straight to her booth.',
  crown:'Everything here is collateral.',returning:'You owe me a bumper.',duel:'Hand over the keys.',win:'Account settled.'},
 {id:'june',rematch:"Back on the line? Tell them how you lost.",name:'June Static',role:'Pirate broadcaster',outfit:'Ringmaster',title:'Open line',
  bio:'June used to pull coins from kids’ ears at the drive-in. The night her son vanished she took over the projection booth. Every midnight she opens the phone lines on 87.3 FM.',
  motive:'Keep the transmitter on long enough for her boy to call back.',
  chapter:'The prize buys a new antenna. June swings it toward the old park. The first sound through the static is a coin rolling across the floor of a bus.',
  ending:'“Check behind your ear, Mom.” June finds a warm quarter. For the first time in thirty years she lets somebody else take the mic.',
  crown:'You’re live on 87.3.',returning:'Back from a short break.',duel:'Last caller. You’re on.',win:'That’s our show, sweetheart.'},
 {id:'surveyor',rematch:"Same road. Same ditch. Your call.",name:'The Surveyor',role:'Park cartographer',outfit:'Search Party',title:'The missing inch',
  bio:'He measured every inch of Fossil Falls before the park shut down. His daughter used to draw a small cross on his maps wherever he promised to meet her. One cross is still there.',
  motive:'Recover the original plans and trace the road erased from the park.',
  chapter:'He lays the winning map over his own. One inch of paper is folded beneath the legend. Inside the crease, a road runs under the dinosaur’s feet.',
  ending:'At sunrise he drives the missing mile. Beside the last chalk cross, a second set of tire tracks leads out of the park.',
  crown:'Right where I marked it.',returning:'I mapped your escape.',duel:'End of the survey.',win:'Every inch accounted for.'},
 {id:'marrow',rematch:"I kept your parking space. Six feet down.",name:'Marrow',role:'Hillcrest undertaker',outfit:'White Wake',title:'The empty procession',
  bio:'Marrow keeps a velvet ledger of every funeral on Maple Strip. Thirty years ago, eleven empty hearses rolled past her door. Someone had booked the procession in her handwriting.',
  motive:'Get inside the Hillcrest registry before the next procession leaves.',
  chapter:'Marrow opens the registry to tomorrow’s page. The eleven drivers are listed in finishing order. Her fountain pen is still wet.',
  ending:'She crosses out the destination and writes HOME. All along Maple Strip, porch lights blink on in pairs.',
  crown:'I have a lovely plot for you.',returning:'The service ran short.',duel:'Just one appointment left.',win:'Flowers by the door, please.'},
 {id:'kiln',rematch:"You came back for the rest of the dent?",name:'Kiln',role:'Foundry boss',outfit:'Flashpoint',title:'Heat number thirteen',
  bio:'Kiln could tell a carburetor from a wedding ring by the color it burned. Then a brass passenger manifest came through Ironworks. Six shifts in the furnace never put a mark on it.',
  motive:'Win the deed to the foundry and shut down the night shift.',
  chapter:'With the deed in his pocket, Kiln kills the burners. A line of tiny brass letters rises out of the cooling slag. The final name is his.',
  ending:'Kiln rolls up the blast door and hangs the manifest outside. The day crew arrive carrying identical copies.',
  crown:'Still red hot.',returning:'You just warmed me up.',duel:'Room for one more in the pit.',win:'Clock out. We’re done.'},
 {id:'rosie',rematch:"I threw you a rope. You took the anchor.",name:'Riptide Rosie',role:'Salvage diver',outfit:'Deep Brass',title:'Three knocks',
  bio:'Rosie lost her rescue license diving under Blackwater Pier after the all-clear. She swore she heard three knocks on the hull of a sunken bus. The board called it a loose chain.',
  motive:'Pay for one last descent before the pier gets sealed in concrete.',
  chapter:'Rosie cuts every chain beneath the pier. In the still water something knocks three times. She taps twice against the bus window. Two knocks come back.',
  ending:'She surfaces with a timetable wrapped in oilcloth. One stop is circled in blue. She takes it straight to June.',
  crown:'Come on in. Water’s fine.',returning:'I can hold my breath all night.',duel:'Last one to the surface.',win:'Still got air to spare.'},
 {id:'johnny',rematch:"That was your getaway? Show me a better one.",name:'Johnny Fuse',role:'Getaway driver',outfit:'Violet Vice',title:'The spare key',
  bio:'Johnny never asks what’s in the trunk. His last client paid him to deliver a little brass key and disappear. The key fits every ignition in the valley except his own.',
  motive:'Catch the client who left him holding the key to the missing bus.',
  chapter:'The winner’s envelope contains a second key. Johnny touches the two together. Every car radio in the lot starts counting down from ten.',
  ending:'At zero, a dead battery turns over beneath the pier. Johnny laughs until he hears the bus doors open.',
  crown:'Keep the motor running.',returning:'Miss me already?',duel:'First one out keeps the keys.',win:'Clean getaway.'},
 {id:'mona',rematch:"Back already? I left the meter running.",name:'Mona Miles',role:'Night dispatcher',outfit:'Black Car',title:'Meter running',
  bio:'Mona knows every shortcut between the mall and the pier. Her cab has been empty since midnight, but the meter keeps climbing. The fare on the radio knows her old dispatch code.',
  motive:'Win back the dispatch logs and put a name to the passenger in cab 87.',
  chapter:'The night book lists a pickup at Fossil Falls, thirty years overdue. The passenger asked for a driver who would wait, however long it took.',
  ending:'Mona switches off the meter. A small hand draws a route through the mist on the back window. She puts the cab in gear.',
  crown:'You’re paying for the wait.',returning:'I know a shortcut.',duel:'Last fare of the night.',win:'Keep the change.'},
 {id:'kit',rematch:"You brought another quarter. Cute.",name:'Kit Voltage',role:'Pinball champion',outfit:'Perfect Game',title:'Extra ball',
  bio:'Kit grew up hustling quarters at the Orbit Galleria. Every machine in the arcade shares a high score now. The initials are BUS. The score goes up by one every midnight.',
  motive:'Take home the last pinball table before the mall sells it for parts.',
  chapter:'Kit pries up the playfield. Underneath the flippers is a miniature street grid wired to the real traffic lights outside. A single yellow bulb is stuck on red.',
  ending:'Kit banks a shot off the left rail. The light turns green. Far below the arcade, a motor starts.',
  crown:'Put my initials up there.',returning:'Free play!',duel:'One ball left. Make it count.',win:'New high score.'},
 {id:'knox',rematch:"I see you signed up for summer school.",name:'Principal Knox',role:'Retired principal',outfit:'Homecoming',title:'Roll call',
  bio:'Knox filled in on the Hillcrest bus route for twenty years. On his last day he found a dusty clipboard in spare bus 13. Someone had marked an entire class absent three decades early.',
  motive:'Open the school archive and account for every missing passenger.',
  chapter:'The attendance book is blank until Knox blows his whistle. Eleven names appear in blue pencil, each beside a different address in the valley.',
  ending:'Knox flips the board to LAST STOP and calls roll. Eleven voices answer. He waits for the last seat belt to click.',
  crown:'Eyes on the road.',returning:'Class is back in session.',duel:'Stay after the bell.',win:'You’re dismissed.'}
];
function create($,garage,career,pick,save){
 const files=$('driverFiles'),tiles=$('fileTiles'),list=$('rivalGrid'),count=Math.min(cast.length,garage.length);
 let invite,preview=null,at=0,chapter=0,player=0,until=0,roll=false,lastRadio=-10,ticked=0,bulletin=false;
 const wins=i=>career.driverWins[i]||0;
 const alt=i=>wins(i)>0&&career.driverOutfits[i]===1;
 function portrait(el,i,second=alt(i)){
  if(!el)return;
  const d=cast[i];el.hidden=!d;if(!d)return;
  el.style.setProperty('--face','url("drivers/'+d.id+'.webp?v=73")');
  el.setAttribute('data-alt',String(second));
  el.setAttribute('aria-label',d.name+(second?' in '+d.outfit:''));
 }
 // The Warden shares the hearse, but never Marrow's identity or outfit.
 function opponent(el,c){
  if(c?.bossKind!=='warden')return portrait(el,c?.type,false);
  if(!el)return;
  el.hidden=false;
  el.style.setProperty('--face','url("drivers/warden.webp?v=85")');
  el.setAttribute('data-alt',String(!!c.enraged));
  el.setAttribute('aria-label',c.enraged?'The Warden, enraged':'The Warden');
 }
 function badge(i){
  const d=cast[i];player=i;
  $('meetDriver').hidden=!d;if(!d)return;
  portrait($('driverBadge'),i);
  $('badgeName').textContent=d.name;
  $('meetDriver').setAttribute('aria-label','Bad Blood. '+d.name+', rivalries and Bus 13 tapes.');
 }
 function ticket(i){
  invite=i;
  const btn=$('rematchTicket'),d=cast[i];
  btn.hidden=!d;
  if(!d)return;
  portrait($('ticketArt'),i,false);
  $('ticketName').textContent=d.name+'  ›';
  btn.setAttribute('aria-label','Rematch against '+d.name+' for 400 points. Open driver record');
 }
 function report(collected,eliminator,missed){
  const i=eliminator??collected??missed,d=cast[i],slip=$('scoreSlip');
  slip.hidden=!d;if(!d)return;
  const r=career.records[i],next=eliminator!=null;
  portrait($('slipArt'),i,false);
  $('slipTitle').textContent=next?'Next rematch':collected!=null?'Score settled   +400':'Rematch missed';
  $('slipName').textContent=d.name+'  •  '+garage[i].name;
  $('slipCount').textContent='You  '+r.you+'–'+r.them+'  Rival';
  $('slipNote').textContent=next?(collected!=null?'Got even with '+cast[collected].name+' (+400). ':'')+'Run it back. Wreck '+garage[i].name+' for +400.':
   collected==null?'You needed a direct wreck against '+garage[i].name+'.':
   (r.settled===1?'First payback against '+d.name+'.':r.settled+' scores settled with '+d.name+'.');
 }
 // A deliberate preview never changes the saved game mix.
 const voice=$('fileVoice');
 let loudness=1;
 function setVoice(v){loudness=v;if(preview)preview.volume=v;}
 function stopPreview(){
  if(preview){preview.pause();preview=null;}
  voice.textContent='▶ Voice';
 }
 voice.onclick=()=>{
  if(preview)return stopPreview();
  const cue=chapter===0&&at===invite?'rematch':['grudge','duel','win'][chapter];
  if(!root.Audio)return;
  const clip=preview=new root.Audio(cue==='rematch'?'radio/vo-rematch'+at+'.mp3?v=74':'drivers/vo-'+cue+at+'.mp3?v=73');
  clip.volume=loudness;
  clip.onended=()=>{if(preview===clip)stopPreview();};
  voice.textContent='■ Stop';
  clip.play().catch(()=>{if(preview===clip){stopPreview();voice.textContent='Retry';}});
 };
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stopPreview();});
 function render(){
  stopPreview();
  const d=cast[at],n=wins(at);
  const texts=[d.bio,d.chapter,d.ending];
  const titles=['Behind the wheel',d.title,'Last stop'];
  portrait($('fileArt'),at);
  $('fileNumber').textContent=(at+1)+'/'+count;
  $('fileDriver').textContent=d.name;
  $('fileRole').textContent=d.role;
  $('fileRide').textContent=garage[at].name+'  •  '+garage[at].special;
  $('fileChapter').textContent=titles[chapter];
  $('fileText').textContent=texts[chapter];
  $('fileMotive').textContent=chapter===0?d.motive:'“'+(chapter===1?d.duel:d.win)+'”';
  $('fileWins').textContent=n+' '+(n===1?'win':'wins');
  $('filePrize').textContent=n===0?'Win a regular match to unlock a chapter and the '+d.outfit+' outfit.':
    n===1?'One more win unlocks the ending.':'All chapters unlocked.';
  const r=career.records[at];
  $('recordYou').textContent=r.you;
  $('recordThem').textContent=r.them;
  $('fileRecord').setAttribute('data-open',String(at===invite));
  $('recordStatus').textContent=at===invite?'Rematch here. Wreck '+garage[at].name+' for +400.':r.settled?'Scores settled  × '+r.settled:'';
  $('recordStatus').hidden=!$('recordStatus').textContent;
  const look=$('fileOutfit');look.disabled=!n;
  look.textContent=n?(alt(at)?'Wear original':'Wear '+d.outfit):d.outfit+' locked';
  $('fileDrive').textContent='Drive '+garage[at].name;
  for(let i=0;i<count;i++){
   const tile=tiles.children[i];tile.setAttribute('aria-pressed',String(i===at));
   portrait(tile,i);
  }
  for(let i=0;i<3;i++){
   const b=$('fileTab'+i);b.disabled=n<i;b.setAttribute('aria-pressed',String(i===chapter));
  }
 }
 function browse(i){
  at=(i+count)%count;chapter=0;render();
  $('airDesk').scrollTop=0;
 }
 for(let i=0;i<count;i++){
  const tile=document.createElement('button');tile.type='button';tile.className='portrait';
  tile.title=cast[i].name;tile.onclick=()=>browse(i);tiles.append(tile);
 }
 for(let i=0;i<3;i++)$('fileTab'+i).onclick=()=>{if(wins(at)>=i){chapter=i;render();}};
 $('fileOutfit').onclick=()=>{
  if($('fileOutfit').hidden||!wins(at))return;
  career.driverOutfits[at]=alt(at)?0:1;render();badge(player);
  if(!save())$('filePrize').textContent='Outfit changed for this session. Storage is unavailable.';
 };
 function key(k){
  if(k==='arrowright'||k==='arrowleft')browse(at+(k==='arrowright'?1:-1));
 }
 function pad(press){
  if(press(14)||press(15))browse(at+(press(14)?-1:1));
  if(press(12)||press(13)){const pages=Math.min(2,wins(at))+1;chapter=(chapter+(press(12)?-1:1)+pages)%pages;render();}
  if(press(2))voice.click();
  if(press(3))$('fileOutfit').click();
  if(press(0))$('fileDrive').click();
 }
 function start(s){
  until=0;lastRadio=-10;roll=!!s.matchRules;bulletin=false;
  $('driverCall').hidden=true;$('victoryCard').hidden=true;
  opponent($('radioArt'),s.cars[s.rematch||s.vendetta||(s.chapter?1:-1)]);
  list.hidden=!roll||!!s.campaign;
  if(!roll)return;
  list.setAttribute('data-crowded',String(s.cars.length>6));
  while(list.children.length<s.cars.length-1){
   const row=document.createElement('div'),pic=document.createElement('i');pic.className='portrait';
   row.append(pic,document.createElement('b'),document.createElement('small'));list.append(row);
  }
  for(let i=0;i<list.children.length;i++){
   const c=s.cars[i+1],row=list.children[i];row.hidden=!c;if(!c)continue;
   const [pic,name,car]=row.children;opponent(pic,c);
   name.textContent=c.rivalName||cast[c.type]?.name||c.spec.name;
   car.textContent=c.id===s.rematch?'REMATCH +400':s.air?.lead.id===c.id&&s.air.tied?'TIED 1–1':c.id===s.invited?(s.air?.called?'CALLED OUT':'UNFINISHED'):c.spec.name;
   row.setAttribute('data-rematch',String(c.id===s.rematch));
   row.setAttribute('data-grudge',String(!!c.vendetta));
  }
 }
 function call(s,id,kind){
  const c=s.cars[id],d=cast[c?.type],duel=kind==='duel';
  if(!s.matchRules||!id||!d||c.boss||(!duel&&(s.time-lastRadio<6||c.cloak>0||!c.hp)))return;
  lastRadio=s.time;roll=false;until=s.time+(duel?3:2.5);bulletin=false;
  $('driverCall').setAttribute('data-air','false');
  $('driverCall').setAttribute('data-duel',String(duel));
  portrait($('callerArt'),c.type,false);portrait($('versusArt'),duel?s.cars[0].type:undefined);
  $('callerName').textContent=duel?'Final two   •   '+d.name:d.name;
  $('callerLine').textContent='“'+d[kind]+'”';
  return kind+c.type;
 }
 function broadcast(s,key,urgent=false,take){
  const line=take||root.LCRSignal?.lines[key];
  if(!line||!(s.air||s.campaign)||!career.signal?.tuned||(!urgent&&(s.time<until+.42||s.cars[0].backAt||s.duel)))return false;
  const d=cast[line.who],leak=key.startsWith('leak'),host=/^(news|dial|feud|pa)/.test(key);
  roll=false;bulletin=true;lastRadio=s.time;
  until=s.time+(take?Math.max(1.35,take.seconds+.25):Math.max(2.25,Math.min(5.1,line.text.length/15+.55)));
  const box=$('driverCall');
  box.setAttribute('data-air',leak?'leak':host?'host':'rival');box.setAttribute('data-duel','false');
  portrait($('callerArt'),line.who,false);$('versusArt').hidden=true;
  $('callerName').textContent=(leak?'13   /   ':host?'87.3 FM   /   ':'')+d.name;
  $('callerLine').textContent='“'+line.text+'”';
  box.hidden=false;
  return true;
 }
 function endBulletin(){
  if(bulletin){until=0;bulletin=false;$('driverCall').hidden=true;}
 }
 function tick(s,driving,intro,finale,busy){
  if(!s.matchRules)return;
  // A line that waits for a notice still gets its full time.
  const step=Math.max(0,s.time-ticked);ticked=s.time;
  if(busy&&s.time<until&&s.time<lastRadio+4)until+=step;
  if(driving||s.time>=3||finale)roll=false;
  if(list.hidden!==(!roll||!!intro))list.hidden=!roll||!!intro;
  const hide=!!(busy||intro||s.time>=until||!bulletin&&(finale||s.cars[0].backAt)||bulletin&&!career.signal?.tuned);
  if($('driverCall').hidden!==hide)$('driverCall').hidden=hide;
 }
 function finish(i){
  const d=cast[i];if(!d)return;
  const n=career.driverWins[i]=Math.min(999999,wins(i)+1);
  badge(i);portrait($('victoryArt'),i,true);
  if(root.LCRSignal){
   const art=$('victoryArt');
   art.style.setProperty('--face','url("signal/'+d.id+'.webp?v=76")');
   art.setAttribute('aria-label',d.name+' celebrating');
  }
  $('victoryName').textContent=d.name+'   •   “'+d.win+'”';
  $('victoryText').textContent=n===1?d.chapter:d.ending;
  $('victoryUnlock').textContent=n===1?'New chapter and '+d.outfit+' outfit in Bad Blood':n===2?'Ending unlocked in Bad Blood':'Win '+n+' with '+garage[i].name;
  $('victoryCard').hidden=false;
 }
 return {setVoice,ticket,report,badge,portrait,opponent,broadcast,endBulletin,browse,stopPreview,key,pad,start,call,tick,finish,
  drive:()=>pick(at),get invite(){return invite;},get selected(){return at;},get open(){return !files.hidden;}};
}
root.LCRDrivers={cast,create};
})(typeof window==='object'?window:globalThis);
