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
 waveClear:[330,780,.42,'sine',.15],waveStart:[180,440,.28,'triangle',.13],
 showWarn:[330,520,.8,'triangle',.16],showStart:[70,30,.9,'triangle',.2],quake:[52,34,.9,'triangle',.12],hum:[150,190,.8,'sine',.1],
 container:[110,30,.6,'triangle',.25],bowled:[190,48,.4,'triangle',.24],beamed:[240,900,.5,'sine',.14],twisted:[420,90,.5,'triangle',.18]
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
// The big sounds are composed once, when Sound is first turned on, and then
// played back like recordings: layers of noise, a falling thump and ringing
// metal. Two channels of samples each, at a rate every browser accepts.
const RATE=32000;
// Browsers turn a limited signal back up; this undoes it for ordinary sounds.
const TRIM=.6;
const sheets=[['boom',1],['wreck',5],['crunch',9],['boom2',3],['crunch2',14],['blaze',21],['siren',31],['quake',33],['hum',35],['pins',37]];
const loud={blast:'boom',remoteDet:'boom',furnace:'boom',wreck:'wreck',setpiece:'wreck',ram:'crunch',slam:'crunch',showWarn:'siren',quake:'quake',showStart:'quake',hum:'hum',beamed:'hum',container:'wreck',bowled:'pins',twisted:'crunch'};
// How far off each can still be heard; everything else fades out by 790.
const reach={blast:2100,remoteDet:2100,furnace:1700,wreck:2400,setpiece:2400,slam:1300,ram:900,quake:2600,showStart:4000,hum:1500,container:1900,bowled:1300,beamed:900,twisted:900};
function paint(kind,seed){
 const base=kind.replace(/\d$/,''),length={boom:2.5,wreck:3.3,crunch:.8,blaze:4.4,siren:2.9,quake:3.4,hum:2.7,pins:1.5}[base],n=Math.round(length*RATE);
 const L=new Float32Array(n),R=new Float32Array(n),TAU=2*Math.PI;
 let q=(seed*2654435761)>>>0;
 const rnd=()=>{q=(Math.imul(1664525,q)+1013904223)>>>0;return q/4294967296;},hiss=()=>rnd()*2-1;
 const low=hz=>1-Math.exp(-TAU*hz/RATE);
 // Struck metal: a handful of unrelated tones, each dying at its own speed.
 function clang(at,size,level,side=0){
  const start=Math.round(at*RATE),tones=Array.from({length:7},()=>[(260+rnd()*2300)/size,.02+rnd()*.13*size,.4+rnd()*.6,rnd()*TAU]);
  const end=Math.min(n,start+Math.round(.7*size*RATE)),l=level*(1-.45*side),rr=level*(1+.45*side);
  let smooth=0;const k=low(3800/size);
  for(let i=start;i<end;i++){
   const t=(i-start)/RATE;let v=0;
   for(const [hz,fade,a,ph] of tones)v+=a*Math.sin(TAU*hz*t+ph)*Math.exp(-t/fade);
   smooth+=(hiss()-smooth)*k;v=(v*.2+smooth*1.5*Math.exp(-t/(.022*size)))*Math.min(1,t*1800);
   L[i]+=v*l;R[i]+=v*rr;
  }
 }
 function burst(power,tail){
  for(const [out,shift] of [[L,0],[R,1]]){
   q=((seed+shift*77)*2654435761)>>>0;
   let a=0,b=0,c=0,d=0,e=0,f=0,sway=0,ph=0;const kr=low(210),ks=low(5);
   for(let i=0;i<n;i++){
    const t=i/RATE,w=hiss();
    // Crack, then a body whose brightness collapses as the fireball cools.
    f+=(w-f)*.35;
    const kb=low(170+3600*Math.exp(-t/.11)+520*Math.exp(-t/.5));
    a+=(w-a)*kb;b+=(a-b)*kb;
    c+=(w-c)*kr;d+=(c-d)*kr;e+=(w-e)*ks;sway=e*22;
    ph+=TAU*(38+92*Math.exp(-t/.085))/RATE;
    const v=(w-f)*.62*Math.exp(-t/.011)
     +b*3.1*Math.min(1,t*420)*(.80*Math.exp(-t/.17)+.20*Math.exp(-t/.62))
     +Math.sin(ph)*.95*Math.min(1,t*260)*Math.exp(-t/.31)
     +d*3.4*tail*(1-Math.exp(-t/.10))*Math.exp(-t/.72)*(1+.6*Math.max(-1,Math.min(1,sway)));
    out[i]+=Math.tanh(v*1.75*power)*.86;
   }
  }
 }
 if(base==='boom')burst(1,1);
 if(base==='wreck'){
  burst(1.05,.85);
  clang(.012,1.5,.42);clang(.05,1.1,.30,-.6);clang(.11,.8,.26,.6);
  // Glass, then the pieces come down: fewer and quieter each time.
  for(let i=0;i<16;i++)clang(.07+rnd()*.6,.2+rnd()*.1,.075*(1-i/24),hiss());
  for(let i=0,t=.5;i<9;i++,t+=.09+rnd()*.26)clang(t,.55+rnd()*.7,.30*Math.pow(.84,i),hiss());
 }
 if(base==='crunch'){
  let ph=0;
  for(let i=0;i<n;i++){const t=i/RATE;ph+=TAU*(52+95*Math.exp(-t/.03))/RATE;const v=Math.sin(ph)*.8*Math.min(1,t*400)*Math.exp(-t/.085);L[i]+=v;R[i]+=v;}
  for(let i=0,t=0;i<7;i++,t+=.008+rnd()*.032)clang(t,.55+rnd()*.95,.5*Math.pow(.86,i),hiss()*.6);
  for(let i=0;i<n;i++){L[i]=Math.tanh(L[i]*1.5)*.85;R[i]=Math.tanh(R[i]*1.5)*.85;}
 }
 if(base==='blaze'){
  for(const out of [L,R]){
   let a=0,b=0,sway=0,pop=0,snap=0,k=.3;const kr=low(330),ks=low(3);
   for(let i=0;i<n;i++){
    const w=hiss();a+=(w-a)*kr;b+=(a-b)*kr;sway+=(w-sway)*ks;
    if(rnd()<11/RATE){pop=.25+rnd()*rnd()*1.1;k=.12+rnd()*.5;}
    pop*=.9935;snap+=(w*pop-snap)*k;
    out[i]=b*1.7*(1+Math.max(-.7,Math.min(.9,sway*26)))+snap*.75;
   }
  }
 }
 // Two horns a fifth apart wind up and down, with an echo off the buildings.
 if(base==='siren'){
  let p1=0,p2=0;const echo=Math.round(.19*RATE);
  for(let i=0;i<n;i++){
   const t=i/RATE,hz=235+175*Math.sin(Math.min(1,t/1.15)*Math.PI*.5)*(t<1.7?1:Math.exp(-(t-1.7)*1.5)),k=Math.min(1,t*7)*Math.min(1,Math.max(0,2.6-t)*2);
   p1+=TAU*hz/RATE;p2+=TAU*hz*1.498/RATE;
   const v=(Math.tanh(2.2*Math.sin(p1))+.6*Math.tanh(2*Math.sin(p2)))*.2*k;
   L[i]+=v+(i>echo?R[i-echo]*.3:0);R[i]+=v*.92+(i>echo*1.4?L[Math.round(i-echo*1.4)]*.3:0);
  }
 }
 // Ground rumble: two layers of slow noise that swell and die away.
 if(base==='quake')for(const out of [L,R]){
  let a=0,b=0,c=0,sway=0;const k1=low(95),k2=low(420),ks=low(6);
  for(let i=0;i<n;i++){
   const t=i/RATE,w=hiss();a+=(w-a)*k1;b+=(a-b)*k1;c+=(w-c)*k2;sway+=(w-sway)*ks;
   out[i]=Math.tanh((b*15+c*.55*(1+Math.max(-1,Math.min(1,sway*30))))*Math.min(1,t*3)*Math.pow(Math.sin(Math.PI*Math.min(1,t/3.4)),.6))*.72;
  }
 }
 // A wavering chord for the saucer.
 if(base==='hum')for(const [out,side] of [[L,-1],[R,1]]){
  const ph=[0,0,0];
  for(let i=0;i<n;i++){
   const t=i/RATE,k=Math.pow(Math.sin(Math.PI*Math.min(1,t/2.7)),.7);let v=0;
   [[112,.5],[224.8,.26],[449,.17]].forEach(([hz,a],j)=>{ph[j]+=TAU*hz*(1+.035*Math.sin(TAU*(5.2+j*.7)*t+side*.6))/RATE;v+=a*Math.sin(ph[j]);});
   out[i]=v*k*.62*(.72+.28*Math.sin(TAU*9*t+side));
  }
 }
 // A heavy knock, then wood scattering in every direction.
 if(base==='pins'){
  let ph=0;
  for(let i=0;i<n;i++){const t=i/RATE;ph+=TAU*(60+120*Math.exp(-t/.025))/RATE;const v=Math.sin(ph)*.9*Math.min(1,t*500)*Math.exp(-t/.11);L[i]+=v;R[i]+=v;}
  for(let k=0;k<15;k++){
   const at=Math.round((.01+rnd()*rnd()*.75)*RATE),hz=620+rnd()*900,side=hiss(),a=.5*(1-k/22);
   for(let i=at;i<Math.min(n,at+.14*RATE);i++){const t=(i-at)/RATE,v=a*(Math.sin(TAU*hz*t)+.6*Math.sin(TAU*hz*2.71*t)+.5*hiss()*Math.exp(-t/.004))*Math.exp(-t/.022);L[i]+=v*(1-.6*side);R[i]+=v*(1+.6*side);}
  }
  for(let i=0;i<n;i++){L[i]=Math.tanh(L[i]*1.2)*.88;R[i]=Math.tanh(R[i]*1.2)*.88;}
 }
 // Loops join up; everything else ends in silence.
 const join=Math.round((base==='blaze'?.4:.12)*RATE);
 if(base==='blaze'){
  const keep=n-join,out=[L,R].map(x=>{for(let i=0;i<join;i++){const u=i/join;x[i]=x[i]*Math.sqrt(u)+x[keep+i]*Math.sqrt(1-u);}return x.subarray(0,keep);});
  return out;
 }
 if(base==='wreck')for(const x of [L,R])for(let i=0;i<n;i++)x[i]=Math.tanh(x[i]*1.15)*.95;
 for(let i=0;i<join;i++){const u=i/join;L[n-1-i]*=u;R[n-1-i]*=u;}
 return [L,R];
}
function create(Context){
 let bed,flame,flameSide,lastFlame=-1,busy=[],painted=Object.create(null);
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
 // One sheet at a time, so turning Sound on never holds up a frame for long.
 function compose(list=sheets.slice()){
  const next=list.shift();
  if(!next||typeof setTimeout!=='function'||!ac.createBuffer||!ac.createBufferSource)return;
  setTimeout(()=>{
   try{
    const data=paint(...next),b=ac.createBuffer(2,data[0].length,RATE);
    data.forEach((x,i)=>b.getChannelData(i).set(x));painted[next[0]]=b;
   }catch(_){return;}
   compose(list);
  },30);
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
  for(const channel of [gain,tread,flame])if(channel){
   channel.gain.cancelScheduledValues(ac.currentTime);
   channel.gain.setTargetAtTime(0,ac.currentTime,.029);
  }
  lastEngine=lastFlame=-1;
 }
 function buildEngine(){
  // Engine and tires share a channel that dips under a nearby explosion.
  bed=ac.createGain();bed.gain.value=1;bed.connect(mix);
  gain=ac.createGain();gain.gain.value=0;gain.connect(bed);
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
  loop.connect(filter);filter.connect(tread);tread.connect(bed);loop.start();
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
    ac=new Context();mix=ac.createGain();mix.gain.value=.52;
    // Several explosions at once are held just under full volume.
    if(ac.createDynamicsCompressor){
     const limit=ac.createDynamicsCompressor(),out=ac.createGain();
     limit.threshold.value=-9;limit.knee.value=6;limit.ratio.value=12;limit.attack.value=.003;limit.release.value=.18;
     out.gain.value=TRIM;mix.connect(limit);limit.connect(out);out.connect(ac.destination);
    }else mix.connect(ac.destination);
    buildEngine();compose();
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
 // `far` runs from 0 beside the car to 1 at the edge of hearing.
 function effect(name,pan=0,level=1,far=0){
  if(!on||ac?.state!=='running'||!cues[name])return;
  const t=ac.currentTime;
  // A distant bang must not swallow a close one a moment later.
  const before=last[name];
  if(before&&t-before[0]<.058&&level<=before[1]*1.5)return;
  last[name]=[t,level];
  let output=mix;
  if(pan&&ac.createStereoPanner){
   output=ac.createStereoPanner();output.pan.value=Math.max(-1,Math.min(1,pan));output.connect(mix);
  }
  if(far>.02&&ac.createBiquadFilter){
   const air=ac.createBiquadFilter();air.type='lowpass';air.Q.value=.4;
   air.frequency.value=260+15000*Math.pow(1-Math.min(1,far),3);air.connect(output);output=air;
  }
  if(blow(name,output,level))return;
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
 // Plays a composed sound, slightly different each time. False until ready.
 function blow(name,output,level){
  const kind=loud[name];
  if(!kind)return false;
  const choice=painted[kind+'2']&&Math.random()<.5?kind+'2':kind,b=painted[choice];
  if(!b)return false;
  const t=ac.currentTime;busy=busy.filter(q=>q>t);
  if(busy.length>6&&level<.5)return true;
  busy.push(t+1.1);
  const src=ac.createBufferSource(),g=ac.createGain(),crash=kind==='crunch';
  src.buffer=b;src.playbackRate.value=(name==='furnace'?.8:name==='slam'?.78:1)*(.9+Math.random()*.2);
  g.gain.value=(crash?.9:.95)*level;src.connect(g);g.connect(output);src.start(t);
  if(sampleMap[name])playBuffer(sampleMap[name],output,.3*level);
  if(!crash&&level>.3&&bed){
   bed.gain.cancelScheduledValues(t);
   bed.gain.setTargetAtTime(1-.6*Math.min(1,level),t,.012);bed.gain.setTargetAtTime(1,t+.3,.3);
  }
  return true;
 }
 // The crackle of whatever burns nearby, as one quiet loop.
 function fire(level,pan=0){
  if(!on||ac?.state!=='running'||!painted.blaze)return;
  const t=ac.currentTime;
  if(t-lastFlame<.05||!flame&&level<.01)return;
  lastFlame=t;
  if(!flame){
   const loop=ac.createBufferSource();loop.buffer=painted.blaze;loop.loop=true;
   flame=ac.createGain();flame.gain.value=0;loop.connect(flame);
   if(ac.createStereoPanner){flameSide=ac.createStereoPanner();flame.connect(flameSide);flameSide.connect(mix);}else flame.connect(mix);
   loop.start();
  }
  flame.gain.setTargetAtTime(.5*Math.min(1,Math.max(0,level)),t,.12);
  flameSide?.pan.setTargetAtTime(Math.max(-1,Math.min(1,pan)),t,.12);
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
 return {toggle,toggleMusic,setArena,setBoss,voice,engine,effect,fire,get enabled(){return on;},get musicEnabled(){return musicOn;}};
}
const api={create,paint,sheets,reach,RATE};
if(typeof module==='object')module.exports=api;else root.LCRAudio=api;
})(typeof globalThis==='object'?globalThis:this);
