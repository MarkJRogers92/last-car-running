(function(root){
'use strict';
const cues={
 fire:[165,70,.085,'triangle',.060], ram:[101,37,.19,'triangle',.13], wreck:[78,29,.43,'sawtooth',.095],
 hit:[430,230,.11,'triangle',.088], finish:[246,480,.16,'sine',.105], incoming:[131,76,.13,'triangle',.080],
 route:[116,42,.31,'sawtooth',.076], cover:[121,67,.16,'triangle',.075], supply:[188,102,.13,'triangle',.065],
 repair:[380,670,.21,'sine',.10], weapon:[330,520,.14,'triangle',.055], special:[280,132,.22,'triangle',.082]
};
function create(Context){
 let ac,mix,gain,motor,on=false,ticket=0,last=Object.create(null),lastEngine=-1;
 function flush(){if(gain){gain.gain.cancelScheduledValues(ac.currentTime);gain.gain.setTargetAtTime(0,ac.currentTime,.035);}}
 async function toggle(){
  const id=++ticket;on=!on;if(!on){flush();return false;}
  try{
   if(!Context)throw new Error('No audio');
   if(!ac){
    ac=new Context();mix=ac.createGain();mix.gain.value=.48;mix.connect(ac.destination);
    gain=ac.createGain();gain.gain.value=0;gain.connect(mix);
    motor=ac.createOscillator();motor.type='triangle';motor.frequency.value=35;motor.connect(gain);motor.start();
   }
   await ac.resume();
  }catch(_){if(id===ticket){on=false;flush();}}
  return on;
 }
 function engine(speed,running,type=0,boost=false){
  if(!on||!ac)return;
  if(!running){flush();lastEngine=-1;return;}
  if(ac.state!=='running'||ac.currentTime-lastEngine<.032)return;
  lastEngine=ac.currentTime;const v=Math.min(1,Math.max(0,speed/380));
  motor.frequency.setTargetAtTime(([44,33,38,49][type]??40)+v*74+(boost?19:0),ac.currentTime,.045);
  gain.gain.setTargetAtTime(.025+v*.039+(boost?.018:0),ac.currentTime,.055);
 }
 function effect(name){
  if(!on||ac?.state!=='running'||!cues[name])return;
  const t=ac.currentTime;if(t-(last[name]??-1)<.058)return;last[name]=t;
  const [from,to,time,wave,vol]=cues[name],o=ac.createOscillator(),a=ac.createGain();
  o.type=wave;o.frequency.setValueAtTime(from,t);o.frequency.exponentialRampToValueAtTime(to,t+time);
  a.gain.setValueAtTime(vol,t);a.gain.exponentialRampToValueAtTime(.001,t+time);
  o.connect(a);a.connect(mix);o.start(t);o.stop(t+time);
 }
 return {toggle,engine,effect,get enabled(){return on;}};
}
const api={create};
if(typeof module==='object')module.exports=api;else root.LCRAudio=api;
})(typeof globalThis==='object'?globalThis:this);
