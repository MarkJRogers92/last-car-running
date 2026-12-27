// Archive and trophy case. Listening is a deliberate preview, independent
// of the two saved sound switches. Pause the soundtrack only for the take.
(function(root){
'use strict';
const S=root.LCRSignal;
function create($,cast,drivers,book,audio,save,current,fit,pin){
 const desk=$('airDesk');
 if(!desk||!S||!drivers)return;
 const towns=['Mall','Fossil','Drive-In','Iron','Hillcrest','Pier','Finale'];
 let tab=0,tape=0,rival=0,driver=0,up=false,origin,clip,hiddenSide=false;
 const tabs=['airTapes','airRivals','airDrivers'];
 $('driverFiles').hidden=true;
 const text=(id,str)=>$(id).textContent=String(str);
 const pressed=(el,on)=>el.setAttribute('aria-pressed',String(on));
 const recovered=i=>i===6?S.total(book)===6:book.found[i];
 const scores=()=>book.record.filter(q=>q.wins).length;
 const number=i=>String(i+1).padStart(2,'0');
 const picked=()=>current().state.air?.points||[];
 function counts(){
  const n=S.total(book),i=book.invite;
  text('tapeCount',i!=null&&i!==current().choice?'Call-out ›':n+'/6 tapes ›');
  text('airCount',n+'/6');text('airWins',scores()+'/11');
  text('airTuned',book.tuned?'FM reports on':'FM reports off');pressed($('airTuned'),book.tuned);
 }
 function write(note){
  text('airSave',save()?note:'Storage unavailable. Changes apply to this session.');
  counts();
 }
 function stop(){
  if(clip){clip.pause();clip.onended=clip.onerror=null;clip=null;audio?.preview?.(false);}
  desk.setAttribute('data-playing','false');
  text('playTape',recovered(tape)?'▶ Play tape':'▶ Radio tip');
 }
 let loudness=1;
 function setVoice(v){loudness=v;if(clip)clip.volume=v;}
 function listen(key){
  if(!root.Audio)return;
  audio?.preview?.(true);
  const media=clip=new root.Audio('signal/vo-'+key+'.mp3?v=76');media.volume=loudness;
  desk.setAttribute('data-playing','true');text('playTape','■ Stop');
  const failed=()=>{if(clip===media){stop();text('airSave','Couldn’t load this recording. The transcript is still here.');}};
  media.onended=()=>{
   if(clip!==media)return;
   if(key==='tape6'){
    hiddenSide=true;
    text('airWho',cast[10].name+'  /  Dispatch');text('airQuote','“'+S.lines.after.text+'”');
    drivers.portrait($('airFace'),10,false);listen('after');
   }else stop();
  };
  media.onerror=failed;media.play()?.catch(failed);
 }
 function play(){
  if(clip)return stop();
  const found=recovered(tape);
  if(hiddenSide)showTape(tape);
  listen(found?'tape'+tape:tape===6?'dial5':tape%2?'dial7':'dial5');
 }
 function showTape(index){
  tape=(index+7)%7;stop();hiddenSide=false;
  const {mode,state,arena,full}=current(),a=state.air,[title,place,who,quote]=S.tapes[tape],found=recovered(tape);
  const pending=mode==='paused'&&a?.index===tape&&a.collected&&!a.repeat;
  const canPin=mode==='paused'&&a?.bus&&!a.collected&&a.index===tape;
  const go=mode==='garage'&&tape<6;
  for(const [i,b] of Array.from($('airRows').children).entries()){
   pressed(b,i===tape);b.setAttribute('data-have',String(recovered(i)));
   b.setAttribute('aria-label',towns[i]+(recovered(i)?', recovered':', missing'));
  }
  $('tapePanel').setAttribute('data-have',String(found));
  text('sleeveNo','Tape '+number(tape)+'  /  '+(found?'Recorded':pending?'On board':'Missing'));
  text('airPlace',place);text('airName',title);
  drivers.portrait($('airFace'),found?who:2,false);
  text('airWho',found?cast[who].name:pending?'Signal recorded':tape===6?'Six tapes open the line':'Find the yellow bus');
  text('airQuote',found?'“'+quote+'”':pending?'Finish this match to keep the recording, even if you lose.':tape===6?
   'Find the six arena recordings to hear June’s final broadcast and unlock the Homebound livery.':
   'Drive through the glowing cassette beside Bus 13 in a full match. Finish the match to keep your tape. The bus changes stops after each match.');
  const track=$('airPin');track.hidden=!canPin&&!go;
  text('airPin',go?(arena===tape&&full?'Back to garage':'Select '+towns[tape]):'Pin bus');
  if(canPin&&root.LCRAtlas?.view?.(state).target===a.bus)text('airPin','Clear route');
  track.onclick=()=>{close();if(go)pin(tape);else if(canPin)pin();};
  const final=found&&tape===6;
  $('wearHome').hidden=!final;$('wearHome').disabled=mode==='paused';
  if(final)text('wearHome',book.wrap===11?'Remove Homebound':'Wear Homebound');
  text('airHint',final?'Stay on the line.':found?'Tape '+number(tape):'Map  /  Bus 13');
 }
 function showRival(index){
  rival=(index+cast.length)%cast.length;stop();
  const i=rival,r=book.record[i],d=cast[i],w=S.wraps[i],{mode,state,choice}=current();
  const taking=mode==='paused'&&picked().find(v=>v.type===i);
  const last=mode==='ended'&&picked().find(v=>v.type===i);
  const active=taking||r,equipped=book.wrap===i,invited=book.invite===i;
  const currentWin=last?.won||last?.lost;
  const score=currentWin?last:active;
  drivers.portrait($('rivalFace'),i,false);
  if(r.wins)$('rivalFace').style.setProperty('--face','url("signal/'+d.id+'.webp?v=76")');
  $('rivalPoster').setAttribute('data-won',String(!!r.wins));
  text('trophyCount',r.wins?'Series wins  ×  '+r.wins:'Trophy locked');
  text('rivalRide','No. '+number(i)+'  /  '+root.Wreck.GARAGE[i].name+'  /  '+d.role);
  text('airRival',d.name);text('airYou',score.you);text('airThem',score.them);
  const next=r.open?'Unfinished business':r.you&&r.them?'Next wreck takes the series':r.you?'One more wreck to win':r.them?'Rival on match point':'New series';
  text('seriesState',(taking?'Provisional':currentWin?(last.won?'Series won':'Rival wins this series'):next)+'  ·  '+r.wins+' series won, '+r.losses+' lost');
  text('counterNote',r.method?'Remembers your last finish. '+S.counter[r.method]+'.':invited?'Reserved for your next regular match.':'Call out a driver to put them on your next grid.');
  text('wrapTitle',w[0]);text('wrapInfo',r.wins?equipped?'Fitted to your car':'Livery unlocked':'Beat '+d.name+' in a series');
  $('swatchLine').style.setProperty('--one',w[1]);$('swatchLine').style.setProperty('--two',w[2]);
  $('makeInvite').disabled=mode==='paused'||i===choice&&!invited;
  text('makeInvite',invited?'Cancel call-out':i===choice?'Your driver':'Call out');
  $('wearWrap').disabled=!r.wins||mode==='paused';text('wearWrap',equipped?'Remove livery':r.wins?'Wear livery':'Livery locked');
  for(const [n,b] of Array.from($('airCast').children).entries()){
   pressed(b,i===n);b.setAttribute('data-gold',String(!!book.record[n].wins));
  }
 }
 function page(n,index){
  if(tab===2){driver=drivers.selected;drivers.stopPreview();}
  stop();tab=n;
  $('rivalPanel').hidden=tab!==1;$('tapePanel').hidden=tab!==0;$('driverFiles').hidden=tab!==2;
  tabs.forEach((id,i)=>pressed($(id),tab===i));
  text('airSave','');desk.scrollTop=0;
  if(tab===2)drivers.browse(index??driver);
  else if(tab===1)showRival(index??rival);else showTape(index??tape);
 }
 function show(n=0,from=$('meetDriver'),index){
  const {arena,mode,state,choice}=current();
  if(up||!['garage','ended','paused'].includes(mode))return;
  origin=from;up=true;counts();desk.hidden=false;desk.showModal?.();
  driver=choice;
  $('fileNumber').textContent=(choice+1)+'/'+cast.length;
  $('fileDrive').hidden=$('fileOutfit').hidden=mode!=='garage';
  tape=mode==='garage'?arena:state.air?.index??arena;
  rival=book.invite??(mode==='garage'?null:state.air?.lead.type)??Math.max(0,S.guest(book,choice));
  if(rival===choice)rival=(choice+1)%cast.length;
  page(n,index);desk.scrollTop=0;$('airClose').focus({preventScroll:true});
 }
 function close(){
  if(!up)return;
  stop();drivers.stopPreview();$('driverFiles').hidden=true;
  tab=0;up=false;desk.close?.();desk.hidden=true;origin?.focus({preventScroll:true});
 }
 function strip(s,mode){
  counts();
  const a=s.air,post=mode==='ended',pause=mode==='paused';
  $('airPause').hidden=!pause||!a;$('airResult').hidden=!post||!a;
  if(!a||!post&&!pause)return;
  const id=post?'airResult':'airPause',line=$(id),p=a.points.find(v=>v.won)||a.points.find(v=>v.lost)||a.points.find(v=>v.id===a.lead.id)||a.points[0];
  const r=p||a.rivals.find(v=>a.stolen.includes(v.type))||a.lead,driver=cast[r.type],found=a.collected&&!a.repeat;
  const unlocked=found&&S.total(book)===6&&post;
  const action=found||pause&&a.bus&&!a.collected?'tape':'rival';
  const label=p?.won?'Series won':p?.lost?'Series lost':a.stolen.includes(r.type)?'Unfinished':r.you&&r.them?'Decider':'Series';
  const score=label+'  ·  '+driver.name+'  '+r.you+'–'+r.them;
  const extra=a.points.length>1?'  +'+(a.points.length-1):'';
  text(id+'Head',score+extra);
  text(id+'Text',found?(unlocked?'All six tapes  /  Hear the final broadcast':(post?'Tape saved  /  ':'Finish to keep  /  ')+S.tapes[a.index][0]):
   p?.won?(post?S.wraps[p.type][0]+' livery unlocked':'Finish to claim your livery'):
   pause&&a.bus&&!a.collected?'Pin Bus 13  /  '+S.hardware[a.index][1]:
   a.stolen.includes(r.type)?'Another driver got there first. Call them back.':'View rivalries and call-outs');
  line.setAttribute('data-art',found?'tape':p?.won?'cup':action);
  line.onclick=()=>{
   show(action==='tape'?0:1,line,action==='tape'?(unlocked?6:a.index):r.type);
   // When one result earns both a tape and a trophy, the adjacent
   // Rivalries tab should open on the driver who just lost the series.
   if(action==='tape'&&p)rival=p.type;
  };
 }
 function key(k){
  if(k==='escape')return close();
  if(k==='arrowup'||k==='arrowdown'){
   page((tab+(k==='arrowup'?1:2))%3);
   $(tabs[tab]).focus({preventScroll:true});return;
  }
  if(tab===2)return drivers.key(k);
  if(k==='arrowleft'||k==='arrowright'){
   const dir=k==='arrowright'?1:-1;
   if(tab)showRival(rival+dir);else showTape(tape+dir);
   $(tab?'airCast':'airRows').children[tab?rival:tape].focus({preventScroll:true});
  }
 }
 function pad(press){
  if(press(1)||press(9))return close();
  if(press(4)||press(5))return key(press(4)?'arrowup':'arrowdown');
  if(tab===2)return drivers.pad(press);
  if(press(12)||press(13))page(1-tab);
  if(press(14)||press(15))key(press(14)?'arrowleft':'arrowright');
  if(press(0))$(tab?'makeInvite':'playTape').click();
  if(press(2)){
   const action=$(tab?'wearWrap':$('wearHome').hidden?'airPin':'wearHome');
   if(!action.hidden)action.click();
  }
  if(press(3))$('airTuned').click();
 }
 function wear(i){
  if(current().mode==='paused'||(i===11?!recovered(6):!book.record[i]?.wins))return;
  book.wrap=book.wrap===i?null:i;fit();
  write(book.wrap===null?'Original paint restored.':'Livery fitted.');
  if(tab)showRival(rival);else showTape(tape);
 }
 for(const [i,town] of towns.entries()){
  const b=document.createElement('button'),n=document.createElement('b'),l=document.createElement('small');
  n.textContent=number(i);l.textContent=town;b.type='button';b.append(n,l);b.onclick=()=>showTape(i);$('airRows').append(b);
 }
 for(const [i,d] of cast.entries()){
  const b=document.createElement('button');b.type='button';b.className='portrait';b.title=d.name;
  b.setAttribute('aria-label',d.name);b.onclick=()=>showRival(i);drivers.portrait(b,i,false);$('airCast').append(b);
 }
 $('meetDriver').onclick=()=>show(2);
 $('rematchTicket').onclick=()=>show(2,$('rematchTicket'),drivers.invite);
 $('fileDrive').onclick=()=>{if(current().mode==='garage'){close();drivers.drive();}};
 tabs.forEach((id,i)=>$(id).onclick=()=>page(i));
 $('airDone').onclick=$('airClose').onclick=close;
 $('playTape').onclick=play;$('wearWrap').onclick=()=>wear(rival);$('wearHome').onclick=()=>wear(11);
 $('airTuned').onclick=()=>{book.tuned=!book.tuned;write(book.tuned?'87.3 FM is on air.':'87.3 FM reports muted.');if(!book.tuned)audio?.cancelDialogue?.();};
 $('makeInvite').onclick=()=>{
  if($('makeInvite').disabled)return;
  book.invite=book.invite===rival?null:rival;
  write(book.invite===null?'Call-out cancelled.':cast[rival].name+' is on your next grid.');showRival(rival);
 };
 desk.oncancel=e=>{e.preventDefault();close();};
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&up)stop();});
 return {setVoice,counts,show,close,key,pad,strip,get open(){return up;}};
}
root.LCRTapes={create};
})(typeof window==='object'?window:globalThis);
