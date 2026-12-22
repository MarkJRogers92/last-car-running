(function(root){
'use strict';
// The portable HTML carries the same opt-in samples as data URLs.
const trackUrl=key=>root.LCRTracks?.[key]||'audio/'+key+'.mp3?v=34';
// Start Hz, end Hz, length, waveform, level. Mechanical transients use
// the same short filtered noise buffer, created only after Sound is pressed.
const cues={
 tear:[480,83,.38,'sawtooth',.09],scrape:[1190,740,.15,'triangle',.048],
 airdrop:[510,1050,.48,'sine',.16],smash:[168,39,.28,'triangle',.17],landed:[170,64,.3,'triangle',.16],
 fire:[167,55,.105,'triangle',.105],ram:[106,28,.25,'triangle',.22],wreck:[94,27,.61,'triangle',.26],
 hit:[487,172,.105,'triangle',.095],finish:[232,512,.185,'sine',.12],incoming:[131,58,.16,'triangle',.105],
 route:[132,33,.33,'triangle',.175],cover:[142,55,.21,'triangle',.15],supply:[192,67,.16,'triangle',.1],
 repair:[380,670,.24,'sine',.11],weapon:[288,575,.16,'triangle',.102],special:[275,126,.25,'triangle',.095],
 change:[420,610,.065,'triangle',.09],launch:[105,345,.35,'triangle',.12],land:[88,27,.18,'triangle',.2],
 seeker:[320,982,.23,'sine',.11],scatter:[540,735,.14,'triangle',.11],boost:[130,545,.18,'triangle',.11],
 charged:[462,932,.21,'triangle',.11],breaker:[293,38,.32,'sawtooth',.079],lock:[716,878,.1,'sine',.077],
 seekerFire:[360,76,.38,'triangle',.13],scatterFire:[133,44,.24,'triangle',.2],backdrop:[234,58,.24,'triangle',.115],
 freezeFire:[920,340,.22,'sine',.12],freezeHit:[1180,220,.36,'triangle',.14],
 shield:[210,560,.26,'sine',.12],shieldHit:[510,280,.14,'triangle',.11],
 napalmFire:[220,62,.34,'sawtooth',.09],burn:[165,95,.22,'sawtooth',.05],
 mortarFire:[142,38,.40,'triangle',.19],blast:[84,22,.56,'triangle',.27],
 mineDrop:[260,115,.16,'triangle',.11],ko:[180,46,.52,'triangle',.22],
 rail:[420,1080,.2,'sine',.12],railFire:[1480,190,.3,'sawtooth',.14],
 overdrive:[310,980,.42,'triangle',.15],emp:[680,82,.38,'sine',.18],
 afterburn:[120,380,.44,'sawtooth',.14],slag:[155,48,.34,'sawtooth',.1],
 lightning:[2100,120,.32,'sawtooth',.16],doubleKill:[440,880,.36,'sine',.15],
 hop:[180,490,.19,'triangle',.13],rearFire:[210,72,.16,'sawtooth',.12],
 cloak:[520,210,.32,'sine',.12],juggernaut:[95,290,.38,'sawtooth',.14],
 ambush:[280,960,.28,'triangle',.15],boss:[110,48,.52,'sawtooth',.16],
 remote:[380,690,.16,'triangle',.11],remotePlant:[220,340,.14,'square',.1],remoteDet:[96,24,.58,'sawtooth',.26],
 slam:[88,26,.34,'triangle',.24],setpiece:[150,36,.62,'sawtooth',.25],
 bossMark:[1240,620,.3,'sine',.1],bossStoke:[70,210,.7,'sawtooth',.12],furnace:[120,30,.6,'sawtooth',.2],bossRage:[90,320,.6,'sawtooth',.17],bossBroken:[900,240,.4,'triangle',.13],
 nova:[240,60,.5,'triangle',.22],livewire:[1900,240,.24,'sawtooth',.12],wingman:[620,240,.08,'triangle',.05],rare:[440,1320,.6,'sine',.14],rewind:[900,140,.45,'sawtooth',.06],
 waveClear:[330,780,.42,'sine',.15],waveStart:[180,440,.28,'triangle',.13]
};
const texture={
 tear:[5700,340,.52,.29],scrape:[4800,1600,.26,.18],
 smash:[4100,520,.33,.25],landed:[1200,145,.27,.17],
 fire:[1850,480,.093,.155],scatterFire:[3250,450,.22,.235],seekerFire:[5200,750,.39,.157],
 breaker:[3290,164,.34,.21],wreck:[1680,165,.83,.35],ram:[2390,234,.28,.30],land:[935,180,.19,.21],
 cover:[3340,671,.24,.21],route:[5620,530,.41,.27],backdrop:[4210,890,.31,.19],
 supply:[2980,975,.15,.15],incoming:[1660,328,.17,.125],launch:[145,1700,.29,.125],special:[2410,465,.26,.093],
 freezeFire:[4200,1100,.24,.15],freezeHit:[5400,1600,.34,.18],shield:[2600,900,.28,.12],
 napalmFire:[2400,320,.38,.23],mortarFire:[1400,190,.42,.29],blast:[1250,120,.68,.36],ko:[1900,180,.55,.26],
 railFire:[5600,640,.34,.24],emp:[3800,320,.44,.28],afterburn:[2200,260,.45,.24],lightning:[6200,480,.36,.28],slag:[1100,220,.36,.22],
 hop:[1400,420,.2,.14],rearFire:[2600,480,.18,.18],cloak:[1800,600,.32,.14],juggernaut:[980,220,.38,.22],ambush:[3400,720,.26,.22],
 furnace:[2600,140,.7,.34],nova:[3200,240,.5,.3],livewire:[5800,900,.24,.2],bossRage:[900,160,.6,.24],
 remoteDet:[1600,110,.64,.36],slam:[1100,130,.36,.28],setpiece:[2200,160,.7,.34]
};
const sampleMap={blast:'sfx-explode',wreck:'sfx-explode',ram:'sfx-ram',railFire:'sfx-rail',emp:'sfx-emp',freezeHit:'sfx-freeze',smash:'sfx-smash',land:'sfx-drop',landed:'sfx-drop',bossMark:'sfx-mark',bossStoke:'sfx-stoke',furnace:'sfx-furnace',rare:'sfx-rare',rewind:'sfx-rewind'};
const voList=['start','wreck','double','overdrive','frozen','win','hillcrest','airtime','warden','warden2','surveyor','surveyor2','kiln','kiln2','grudge0','grudge1','grudge2','grudge3','grudge4','grudge5'];
function create(Context){
 let ac,mix,gain,motor,tread,filter,noise,on=false,ticket=0,last=Object.create(null),lastEngine=-1;
 let buffers=Object.create(null),samplesRequested=false,lastVoice=-10,bgm=null,musicOn=false,bgmTrack='bgm',home='bgm',bossOn=false;
 function loadSamples(){
  if(samplesRequested||!ac||typeof fetch!=='function'||typeof ac.decodeAudioData!=='function')return;
  samplesRequested=true;
  const all=[...new Set([...Object.values(sampleMap),...voList.map(k=>'vo-'+k)])];
  for(const key of all){
   fetch(trackUrl(key)).then(r=>r.ok?r.arrayBuffer():null).then(buf=>buf&&ac.decodeAudioData(buf)).then(decoded=>{if(decoded)buffers[key]=decoded;}).catch(()=>{});
  }
 }
 function playBuffer(key,output,vol=.75){
  const buf=buffers[key];
  if(!buf||!ac||ac.state!=='running')return false;
  try{
   const src=ac.createBufferSource(),g=ac.createGain();
   src.buffer=buf;g.gain.value=vol;
   src.connect(g);g.connect(output);src.start(ac.currentTime);
   return true;
  }catch(_){return false;}
 }
 function flush(){
  if(!gain)return;
  for(const channel of [gain,tread])if(channel){
   channel.gain.cancelScheduledValues(ac.currentTime);
   channel.gain.setTargetAtTime(0,ac.currentTime,.029);
  }
  lastEngine=-1;
 }
 function buildEngine(){
  gain=ac.createGain();gain.gain.value=0;gain.connect(mix);
  motor=ac.createOscillator();motor.type='triangle';motor.frequency.value=35;
  if(ac.createPeriodicWave){
   const harmonics=Float32Array.from([0,.82,.32,.14,.36,.06,.125,.07,.08,.036,.061,.022,.037]);
   motor.setPeriodicWave(ac.createPeriodicWave(new Float32Array(harmonics.length),harmonics));
  }
  motor.connect(gain);motor.start();
  if(!ac.createBuffer||!ac.createBiquadFilter)return;
  noise=ac.createBuffer(1,ac.sampleRate,ac.sampleRate);
  const sample=noise.getChannelData(0);
  let seed=723;
  for(let i=0;i<sample.length;i++){
   seed=(Math.imul(1664525,seed)+1013904223)>>>0;
   sample[i]=seed/2147483648-1;
  }
  const loop=ac.createBufferSource();loop.buffer=noise;loop.loop=true;
  filter=ac.createBiquadFilter();filter.type='bandpass';filter.Q.value=2.4;
  tread=ac.createGain();tread.gain.value=0;
  loop.connect(filter);filter.connect(tread);tread.connect(mix);loop.start();
 }
 async function toggle(){
  const id=++ticket;on=!on;
  if(!on){
   flush();
   mix?.gain.setTargetAtTime(0,ac.currentTime,.015);
   return false;
  }
  try{
   if(!Context)throw new Error('No audio');
   if(!ac){
    ac=new Context();mix=ac.createGain();mix.gain.value=.52;mix.connect(ac.destination);
    buildEngine();
   }
   mix.gain.setTargetAtTime(.52,ac.currentTime,.015);
   await ac.resume();
   loadSamples();
  }catch(_){if(id===ticket){on=false;flush();}}
  return on;
 }
 function engine(speed,running,type=0,boost=false,slide=0,air=false){
  if(!on||!ac)return;
  if(!running){flush();return;}
  if(ac.state!=='running'||ac.currentTime-lastEngine<.032)return;
  const t=ac.currentTime,v=Math.min(1,Math.max(0,speed/380));
  const gear=Number(v>.34)+Number(v>.67)+Number(v>.92);
  lastEngine=t;
  motor.frequency.setTargetAtTime(([43,31,36,49,34,26][type]??40)+v*110-gear*13+(boost?21:air?14:0),t,.058);
  gain.gain.setTargetAtTime(.05+v*.087+(boost?.033:0),t,.049);
  if(tread){
   const slip=air?0:Math.min(1,Math.max(0,(Math.abs(slide)-52)/108));
   filter.frequency.setTargetAtTime(370+slip*1720+v*280,t,.041);
   filter.Q.setTargetAtTime(1.3+slip*4,t,.04);
   tread.gain.setTargetAtTime((air?0:.033*v)+(boost?.099:0)+slip*.32,t,.04);
  }
 }
 function effect(name,pan=0,level=1){
  if(!on||ac?.state!=='running'||!cues[name])return;
  const t=ac.currentTime;
  if(t-(last[name]??-1)<.058)return;
  last[name]=t;
  let output=mix;
  if(pan&&ac.createStereoPanner){
   output=ac.createStereoPanner();output.pan.value=Math.max(-1,Math.min(1,pan));output.connect(mix);
  }
  function envelope(source,start,length,volume){
   const g=ac.createGain();
   g.gain.setValueAtTime(volume*level,start);
   g.gain.exponentialRampToValueAtTime(.0001,start+length);
   source.connect(g);g.connect(output);
  }
  const [from,to,time,wave,vol]=cues[name],o=ac.createOscillator();
  o.type=wave;o.frequency.setValueAtTime(from,t);o.frequency.exponentialRampToValueAtTime(to,t+time);
  envelope(o,t,time,vol);o.start(t);o.stop(t+time);
  if(sampleMap[name])playBuffer(sampleMap[name],output,.68*level);
  if(noise&&texture[name]){
   const [hz,end,duration,volume]=texture[name],burst=ac.createBufferSource(),band=ac.createBiquadFilter();
   burst.buffer=noise;band.type='lowpass';band.Q.value=.7;
   band.frequency.setValueAtTime(hz,t);band.frequency.exponentialRampToValueAtTime(end,t+duration);
   burst.connect(band);envelope(band,t,duration,volume);burst.start(t);burst.stop(t+duration);
  }
 }
 function voice(name){
  if(!on||ac?.state!=='running')return false;
  const t=ac.currentTime;
  if(t-lastVoice<1.1)return false;
  if(!buffers['vo-'+name])return false;
  lastVoice=t;
  if(bgm&&musicOn){
   bgm.volume=.10;
   if(typeof setTimeout==='function')setTimeout(()=>{if(bgm&&musicOn)bgm.volume=.28;},1400);
  }
  return playBuffer('vo-'+name,mix,.92);
 }
 function setArena(id){home=id==='suburbs'?'bgm-suburbs':'bgm';track();}
 // Boss waves have their own music, then the arena's track returns.
 function setBoss(v){bossOn=!!v;track();}
 function track(){
  const next=bossOn?'bgm-boss':home;
  if(next===bgmTrack)return;
  bgmTrack=next;
  if(!bgm)return;
  const playing=musicOn;
  try{bgm.pause();}catch(_){}
  bgm=null;
  if(playing&&typeof root.Audio==='function'){
   try{bgm=new root.Audio(trackUrl(bgmTrack));bgm.loop=true;bgm.volume=.28;const p=bgm.play();if(p?.catch)p.catch(()=>{musicOn=false;});}catch(_){musicOn=false;}
  }
 }
 function toggleMusic(){
  if(typeof root.Audio!=='function')return false;
  if(!bgm){
   try{bgm=new root.Audio(trackUrl(bgmTrack));bgm.loop=true;bgm.volume=.28;}
   catch(_){return false;}
  }
  musicOn=!musicOn;
  if(musicOn){try{const p=bgm.play();if(p?.catch)p.catch(()=>{musicOn=false;});}catch(_){musicOn=false;}}
  else{try{bgm.pause();}catch(_){}}
  return musicOn;
 }
 return {toggle,toggleMusic,setArena,setBoss,voice,engine,effect,get enabled(){return on;},get musicEnabled(){return musicOn;}};
}
const api={create};
if(typeof module==='object')module.exports=api;else root.LCRAudio=api;
})(typeof globalThis==='object'?globalThis:this);
