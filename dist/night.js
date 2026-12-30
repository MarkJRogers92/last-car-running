// Wreck of the Night. Keep the take sheet and the captions in one place.
(function(root,factory){
 const api=factory();
 if(typeof module==='object')module.exports=api;else root.LCRNight=api;
})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
// Timings of the actual takes, so a caption never races a voice.
const duration={
 answer:[1.89,1.8,2.21,1.17,2.22,3.02,1.44,1.64,1.09,1.52,2.29],
 challenge:[2.58,1.48,2.19,2.18,2.5,2.46,2.57,2.55,1.5,2.0,2.62],
 feud:[3.66,3.27,3.26,3.38,3.19,3.12,3.48,3.53,3.61,2.99,3.14],
 join:[1.3,1.89,2.11,1.32,1.38,1.82,1.47,1.78,1.54,1.28,1.01],
 name:[1.69,1.17,1.8,1.23,0.95,0.84,1.63,1.54,1.41,1.41,1.31],
 offer:[2.27,2.01,1.74,2.24,2.22,1.85,2.19,2.11,2.4,1.67,2.3],
 pa:[2.63,2.44,2.96,3.11,3.44,3.42,2.53,3.97],
 turn:[2.05,1.51,2.04,1.23,1.36,1.37,1.78,2.06,1.37,1.74,1.53],
 versus:[2.24,1.79,2.35,1.72,1.47,1.46,2.23,2.04,1.91,1.93,2.05]
};
const lines={};
function cast(slot,takes,host){
 takes.forEach((text,i)=>{lines[slot+i]={who:host??i,text,seconds:duration[slot][i]};});
}
cast('challenge',[
 'I saved the best crash for last.',
 'You can walk home from here.',
 'Last caller. What’s your emergency?',
 'I know exactly where you’ll stop.',
 'I have the flowers. Say a few words.',
 'Hear that? The press is closing.',
 'One good hit and we both go under.',
 'Only one way out. I’ve got the key.',
 'This is where I drop you off.',
 'Let’s see you beat my high score.',
 'I’m calling roll. Where is everyone?'
]);
cast('answer',[
 'Hang on. I’m recording this.',
 'I brought a chain. Hop on.',
 'Keep talking. Ratings are up.',
 'I’ll mark the spot.',
 'I’ll have that carved in stone.',
 'Save your breath. Here comes the hammer.',
 'Better hold your breath.',
 'Watch the taillights, sweetheart.',
 'Put it on my tab.',
 'Watch this bank shot.',
 'You’ll stay until I ring the bell.'
]);
cast('offer',[
 'I’ll take the outside. Cut ’em off.',
 'Box ’em in. I’ll do the towing.',
 'How about a little duet?',
 'You take the left fork. I’ll meet you.',
 'Room for two in this procession.',
 'Hold that car still for me.',
 'Drive ’em to the water. I’ll be there.',
 'I’ll cut ’em off. You hit the gas.',
 'You block the exit. I know a shortcut.',
 'Two-player game. You in?',
 'Form a line. Right behind me.'
]);
cast('join',[
 'I’m on your bumper.',
 'Deal. I keep the scrap.',
 'We’re live. Make it good.',
 'Already in position.',
 'Just this once.',
 'On my way. Duck.',
 'Right in your wake.',
 'Deal. Don’t look back.',
 'Copy that. En route.',
 'I get the next turn.',
 'I’ll allow it.'
]);
cast('turn',[
 'Changed my mind. Rewind!',
 'Read the fine print.',
 'Sorry, had to cut you off.',
 'Change of plans.',
 'Your name just came up.',
 'I work alone.',
 'Every shark for herself.',
 'You trusted me? Really?',
 'End of the line, pal.',
 'Oops! Friendly fire.',
 'No more group work.'
]);
cast('name',[
 'Frankie Rewind!', 'Calder Vale!', 'June Static!', 'The Surveyor!', 'Marrow!', 'Kiln!',
 'Riptide Rosie!', 'Johnny Fuse!', 'Mona Miles!', 'Kit Voltage!', 'Principal Knox!'
],2);
cast('versus',[
 'Against Frankie Rewind!', 'Against Calder Vale!', 'Up against me, June Static!',
 'Against the Surveyor!', 'Against Marrow!', 'Against Kiln!', 'Against Riptide Rosie!',
 'Against Johnny Fuse!', 'Against Mona Miles!', 'Against Kit Voltage!', 'Against Principal Knox!'
],2);
cast('feud',[
 'They’re coming for Frankie. Let’s see her rewind this one.',
 'That’s two on Calder. Who’s going to tow who?',
 'They’re ganging up on your host! I’ll call you back.',
 'They’ve got the Surveyor surrounded. Find me a shortcut.',
 'They’re closing in on Marrow. Somebody call a hearse.',
 'They’re after Kiln! Somebody turn up the heat.',
 'Two on Rosie. That’s blood in the water.',
 'Two cars on Johnny’s tail. This ought to be good.',
 'Mona’s got company! I hope they can split the fare.',
 'Kit’s got two challengers. Place your bets.',
 'They’re after Principal Knox. School’s out!'
],2);
cast('pa',[
 'First meeting. Two cars left!',
 'You’re ahead on wrecks. Finish it!',
 'They lead on wrecks. Get even!',
 'Dead even on wrecks. Last car takes it!',
 'One wreck each. This decides the series!',
 'So much for the truce. Get a load of this!',
 'Look who came back to settle a score!',
 'Eighty-seven point three presents the Wreck of the Night!'
],2);
const effects=['head','side','shear','air','wall','roof','glass','drag','roll','mall','fossil','drivein','ironworks','suburbs','pier','airport','strain','camera','arena','chain'];

// Work on car IDs throughout the fight. Two drivers of the same model
// must never contribute to one another's chain.
const air=c=>c&&(c.flight>0||(c.z||0)-(c.roadZ||0)>12);
const mph=n=>Math.round(n*.28);
const collisionNames={'t-bone':'T-bone','head-on':'Head-on',sideswipe:'Sideswipe',airborne:'Airborne',wall:'Wall impact'};
const crashSounds={'t-bone':'side','head-on':'head',sideswipe:'shear',airborne:'air',wall:'wall'};
const striker=(e,id)=>e.a===id||e.b===id;
const maxContacts=18;
function judge(){
 const contacts=[],pending=[];
 let best=null,count=0;
 function nominate(s,q){
  if(!q.ko||!s.night)return;
  const v=s.cars[q.target],a=s.cars[q.by];if(!v)return;
  const own=!!(q.credited&&a&&a!==v);
  const id=own?a.id:-1;
  pending.push({
   by:id,target:v.id,hit:s.time,kind:q.kind,group:q.group,returnedAt:q.returnedAt,
   speed:Math.max(q.speed||0,Math.hypot(v.vx,v.vy)),
   air:!!(air(v)||q.kind==='slam'||own&&air(a)),
   roll:v.metal?.rollUntil>s.time,
   distance:own?Math.hypot(v.x-a.x,v.y-a.y):0,
   revenge:own&&s.matchRules?.drivers?.[id]?.foe===v.id,
   weapon:q.kind==='rail'||q.kind==='breaker',x:v.x,y:v.y
  });
 }
 function contact(e,now){
  const wall=e.type==='metalWall'||e.kind==='wall';
  const a=wall?(e.car??e.a):e.a,b=wall?-1:e.b;
  if(!(e.speed>=80&&a>=0&&b!==a))return;
  const at=e.at??now;
  // Both sheet-metal panels belong to one contact. Leaning against a
  // wall also counts as one hit, however many physics ticks it lasts.
  for(let i=contacts.length-1;i>=0;i--){
   const p=contacts[i];if(at-p.at>.28)break;
   if(p.a===a&&p.b===b||p.b===a&&p.a===b)return;
  }
  contacts.push({a,b,kind:wall?'wall':e.kind,speed:e.speed,at,air:e.air});
  if(contacts.length>maxContacts)contacts.shift();
 }
 function rate(s,k){
  const recent=contacts.filter(e=>e.at<=k.hit+.001&&e.at>=k.hit-2.35);
  const own=recent.filter(e=>striker(e,k.target)),other=k.by<0?[]:recent.filter(e=>striker(e,k.by));
  // A nearby dent and a fatal shot on the same tick are separate events.
  const last=own.findLast(e=>k.kind==='wall'?e.kind==='wall':
   k.kind==='ram'&&e.kind!=='wall'&&(k.by<0||striker(e,k.by)));
  const closing=last&&k.hit-last.at<.16?last:null;
  const involved=own.length>=other.length?own:other;
  let bus=-1;
  for(const id of [k.by,k.target]){
   if(s.cars[id]?.type!==10)continue;
   const others=new Set();
   for(const e of recent)if(e.b>=0&&striker(e,id))others.add(e.a===id?e.b:e.a);
   if(others.size>=2&&recent.some(e=>striker(e,id)&&k.hit-e.at<.55))bus=id;
  }
  const chain=k.group?pending.filter(p=>p.group===k.group):null;
  const multi=chain?.length>1,airborne=k.air||closing?.air;
  const speed=Math.max(closing?.speed||0,k.speed);
  const impact=closing?.kind||(k.kind==='wall'?'wall':'');
  const speedLine=(collisionNames[impact]||'Impact')+' at '+mph(speed)+' mph';
  const combo=involved.length>=3&&k.hit-involved.at(-1).at<.65;
  const collapse=k.kind==='collapse'||k.kind==='runaway';
  const long=k.distance>470&&['shot','rearFire','rail','weapon','seeker','mortar','scatter'].includes(k.kind);
  const [title,detail,bonus]=multi?['Chain Reaction',chain.length+' cars in one blast',180]:
   bus>=0?['Back to School','Detention in a three-car pileup',170]:
   Number.isFinite(k.returnedAt)?['Perfect Return','A knockout with a reflected Seeker',144]:
   combo?['Pinball Wizard',involved.length+' impacts in one run',140]:
   airborne?['Air Mail',k.kind==='slam'?'A knockout on landing':'An airborne knockout',120]:
   k.kind==='wall'?['Roadkill',speedLine,104]:
   collapse?['House Down',s.night.sites?.[0]?.name||'Caught in a collapse',102]:
   k.roll?['Bottoms Up','Wrecked in a rollover',90]:
   impact==='t-bone'?['Broadside',speedLine,76]:
   impact==='head-on'?['Head On',speedLine,68]:
   impact==='sideswipe'?['Paint Trade',speedLine,60]:
   long?['Long Shot',Math.round(k.distance/10)+' m across the arena',56]:
   k.kind==='overtime'?['Last Breath','Overtime took the last armor',0]:
   k.kind==='burn'||k.kind==='napalm'||k.kind==='crossfire'?['Slow Burn','Caught in the fire',23]:
   k.kind==='barrel'||k.kind==='remote'||k.kind==='mine'?['Short Fuse','An explosive finish',42]:
   k.kind==='rail'||k.kind==='breaker'?['Exit Wound','Through the armor',34]:
   k.kind==='rearFire'?['Parting Shot','A rear-fire knockout',33]:
   k.kind==='ram'?['Fender Bender',speedLine,31]:
   ['Under the Gun',k.by>=0?'A clean finish':'Caught by the arena',9];
  const score=bonus+Math.min(speed,650)*.073+(k.roll?24:0)+(k.revenge?18:0)+(k.weapon?8:0)+
   (multi?Math.min(4,chain.length)*21:0)+Math.min(12,involved.length*3);
  const victims=multi?chain.map(p=>p.target):[k.target];
  // Preserve the contacts leading into a pileup so the replay can
  // follow the approach and play each hit at its actual time.
  const path=bus>=0?recent.filter(e=>striker(e,bus)):combo?involved:[];
  const lead=path.filter(e=>k.hit-e.at>.24&&k.hit-e.at<1.86).slice(-3).map(e=>({at:e.at,sound:crashSounds[e.kind]}));
  if(Number.isFinite(k.returnedAt)&&k.hit-k.returnedAt>.24)lead.push({at:k.returnedAt,sound:'returnSeeker'});
  return {by:k.by,target:k.target,kind:k.kind,hit:k.hit,score,title,detail,impact,victims,
   lead:lead.sort((a,b)=>a.at-b.at),returnedAt:k.returnedAt,
   sound:multi?'chain':collapse?(s.arena||'mall'):k.roll?'roll':crashSounds[impact],speed};
 }
 function finish(s,first=0){
  while(contacts.length&&contacts[0].at<s.time-2.35)contacts.shift();
  for(let i=first;i<s.events.length;i++){
   const e=s.events[i];
   if(e.type==='metalImpact'||e.type==='metalWall')contact(e,s.time);
   if(e.type==='payback')for(const q of pending)if(q.by===e.car&&q.target===e.target)q.revenge=true;
   if(e.type==='respawn')for(let j=contacts.length-1;j>=0;j--)if(striker(contacts[j],e.car))contacts.splice(j,1);
  }
  let changed=false;
  for(const q of pending){
   const entry=rate(s,q);count++;
   if(!best||entry.score>best.score){best=entry;changed=true;}
  }
  pending.length=0;
  return changed?best:null;
 }
 return {nominate,finish,get count(){return count;},get best(){return best;}};
}
// Announce the record including any points already earned in this match.
// A 1-1 invitation gets its own call only while still undecided.
function faceoff(s,id,career,match){
 const rival=s.cars[id],type=rival.type,row=career.records[type],current=match.records?.[type];
 // Chapters don't settle a player's separate series. The Warden shares
 // Marrow's chassis but has his own voice and no Marrow portrait.
 if(s.campaign){
  const player=s.cars[0].type,boss=!!rival.boss,mirror=!boss&&player===type;
  const field=s.matchRules.drivers,you=field[0].kos,them=field[id].kos;
  const script=boss||mirror?[]:['name'+player,'versus'+type];
  if(!boss)script.push(you===them?'pa3':you>them?'pa1':'pa2');
  if(!boss&&!mirror&&(id!==1||!match.spoken))script.push('challenge'+type,'answer'+player);
  return {id,player,type,boss,mirror,you,them,at:s.time,tied:false,script};
 }
 const you=row.you+(current?.you||0),them=row.them+(current?.them||0);
 const series=career.signal?.record[type];
 const tied=series?.you===1&&series.them===1&&!s.air?.points?.some(p=>p.type===type);
 const key=tied?4:you===0&&them===0?0:you>them?1:them>you?2:3;
 return {id,player:s.cars[0].type,type,you,them,tied,at:s.time,
  script:['name'+s.cars[0].type,'versus'+type,'pa'+key,'challenge'+type,'answer'+s.cars[0].type]};
}
return {lines,effects,judge,crashSounds,faceoff};
});
