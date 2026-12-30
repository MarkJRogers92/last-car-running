'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const Sound=require('../dist/sound.js');

const power=(x,from,to)=>{let sum=0;const a=Math.floor(from*Sound.RATE),b=Math.floor(to*Sound.RATE);for(let i=a;i<b;i++)sum+=x[i]*x[i];return Math.sqrt(sum/(b-a));};

test('composed explosions, wrecks and fire are clean, stereo and end in silence',()=>{
 for(const [kind,seed] of Sound.sheets){
  const [L,R]=Sound.paint(kind,seed);let peak=0,differ=0;
  assert.equal(L.length,R.length);
  for(let i=0;i<L.length;i++){assert.ok(Number.isFinite(L[i])&&Number.isFinite(R[i]),kind);peak=Math.max(peak,Math.abs(L[i]),Math.abs(R[i]));if(L[i]!==R[i])differ++;}
  assert.ok(peak>.4&&peak<=1,kind+' '+peak);assert.ok(differ>L.length/3,kind+' is stereo');
  // Everything ends in silence; the explosions also hit hard and then fade.
  if(kind!=='blaze'&&!kind.endsWith('Bed'))assert.ok(Math.abs(L[L.length-1])<1e-3,kind);
  if(/^(boom|wreck|crunch|pins)/.test(kind)){const end=L.length/Sound.RATE;assert.ok(power(L,0,.1)>5*power(L,end*.75,end),kind+' hits, then fades');}
 }
});

test('the fire loop joins up without a click or a dip',()=>{
 const [L]=Sound.paint('blaze',21),end=L.length/Sound.RATE;
 assert.ok(Math.abs(L[0]-L[L.length-1])<.2);
 const ratio=power(L,0,.4)/power(L,end-.4,end);
 assert.ok(ratio>.5&&ratio<2,String(ratio));
});

// Stands in for a browser with every sound feature, and notes what was built.
function browser(){
 const made=[];let clock=1,composed=0;
 const param=()=>({value:0,setValueAtTime(){},setTargetAtTime(v){this.value=v;},exponentialRampToValueAtTime(){},cancelScheduledValues(){}});
 const node=(kind,extra={})=>{const n={kind,connect(to){n.to=to;},...extra};made.push(n);return n;};
 class Context{
  constructor(){this.state='running';this.sampleRate=48000;this.destination={kind:'out'};}
  get currentTime(){return clock;}
  resume(){return Promise.resolve();}
  createGain(){return node('gain',{gain:param()});}
  createOscillator(){return node('tone',{frequency:param(),start(){},stop(){}});}
  createStereoPanner(){return node('pan',{pan:param()});}
  createBiquadFilter(){return node('filter',{frequency:param(),Q:param()});}
  createDynamicsCompressor(){return node('limit',{threshold:param(),knee:param(),ratio:param(),attack:param(),release:param()});}
  createBuffer(channels,length){if(channels===2)composed++;const data=Array.from({length:channels},()=>new Float32Array(length));return {length,channels,getChannelData:i=>data[i]};}
  createBufferSource(){return node('clip',{playbackRate:param(),start(){this.on=true;},stop(){}});}
 }
 return {Context,made,later:s=>{clock+=s;},composed:()=>composed};
}
// Waits for the sounds themselves, however busy the computer is.
const ready=async(audio,b)=>{
 await audio.toggle();
 for(let i=0;i<1500&&b.composed()<Sound.sheets.length;i++)await new Promise(r=>setTimeout(r,20));
 assert.equal(b.composed(),Sound.sheets.length);
};

test('distant explosions are muffled, close ones are not, and fire is one quiet loop',async()=>{
 const b=browser(),audio=Sound.create(b.Context);await ready(audio,b);
 let from=b.made.length;audio.effect('blast',0,1,0);
 let fresh=b.made.slice(from);
 assert.equal(fresh.filter(n=>n.kind==='clip'&&n.buffer.channels===2).length,1);
 assert.equal(fresh.filter(n=>n.kind==='filter').length,0);
 assert.equal(fresh.filter(n=>n.kind==='tone').length,0,'the old beep is replaced, not doubled');
 b.later(1);from=b.made.length;audio.effect('wreck',.3,.2,.7);
 fresh=b.made.slice(from);
 const air=fresh.find(n=>n.kind==='filter');
 assert.ok(air.frequency.value<1500);
 from=b.made.length;
 for(let i=0;i<20;i++){b.later(.1);audio.fire(.5,.2);}
 fresh=b.made.slice(from);
 assert.equal(fresh.filter(n=>n.kind==='clip').length,1);assert.equal(fresh.find(n=>n.kind==='clip').loop,true);
 const level=fresh.find(n=>n.kind==='gain').gain;assert.ok(level.value>0&&level.value<=.5);
 b.later(.1);audio.engine(0,false);assert.equal(level.value,0,'pausing silences the fire');
});

test('a close bang is heard even right after a distant one',async()=>{
 const b=browser(),audio=Sound.create(b.Context);await ready(audio,b);
 audio.effect('wreck',0,.1,.8);b.later(.02);
 const from=b.made.length;audio.effect('wreck',0,.95,0);
 assert.equal(b.made.slice(from).filter(n=>n.kind==='clip').length,1);
 const again=b.made.length;audio.effect('wreck',0,.95,0);
 assert.equal(b.made.length,again,'the same bang twice plays once');
});
