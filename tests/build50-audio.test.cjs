'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const code=fs.readFileSync(require.resolve('../dist/sound.js'),'utf8');
const settle=async()=>{for(let i=0;i<5;i++)await Promise.resolve();};

function audioRig({delayResume=false,delayPlay=false,noContext=false,failResume=false}={}){
 const contexts=[],media=[],nodes=[],resumes=[],plays=[];
 const param=()=>({value:0,setTargetAtTime(v){this.value=v;},setValueAtTime(v){this.value=v;},
  cancelScheduledValues(){},exponentialRampToValueAtTime(){}});
 const node=()=>({connections:[],connect(to){this.connections.push(to);}});
 class Context{
  constructor(){this.state='suspended';this.currentTime=1;this.sampleRate=100;this.destination={};this.gains=[];contexts.push(this);}
  createGain(){const g={...node(),gain:param()};this.gains.push(g);return g;}
  createOscillator(){return {...node(),frequency:param(),start(){},stop(){}};}
  createMediaElementSource(el){const n=node();el.source=n;return n;}
  createBuffer(ch,len){const data=Array.from({length:ch},()=>new Float32Array(len));return {getChannelData:i=>data[i]};}
  createBufferSource(){
   const n={...node(),start(){n.started=true;},stop(){n.stopped=true;}};
   nodes.push(n);return n;
  }
  resume(){
   if(failResume)return Promise.reject(new Error('audio unavailable'));
   if(delayResume)return new Promise(resolve=>resumes.push(()=>{this.state='running';resolve();}));
   this.state='running';return Promise.resolve();
  }
  suspend(){this.state='suspended';return Promise.resolve();}
 }
 class Audio{
  constructor(url){this.url=url;this.paused=true;media.push(this);}
  play(){
   this.paused=false;
   if(delayPlay)return new Promise((resolve,reject)=>plays.push({resolve,reject}));
   return Promise.resolve();
  }
  pause(){this.paused=true;}
  set src(value){this.url=value;}
  removeAttribute(k){if(k==='src')this.url=null;}
  load(){this.loads=(this.loads||0)+1;}
 }
 const root={Audio};
 vm.runInNewContext(code,root);
 return {sound:root.LCRAudio.create(noContext?undefined:Context),contexts,media,nodes,resumes,plays};
}

test('arena music starts one synth and survives effects mute',async()=>{
 const r=audioRig(),s=r.sound;
 s.setArena('fossil');
 assert.equal(r.contexts.length,0,'selecting an arena does not unlock audio');
 // The garage sound button enables music first, then effects.
 assert.equal(s.toggleMusic(),true);
 assert.equal(await s.toggle(),true);await settle();
 const c=r.contexts[0],fx=c.gains[0],music=c.gains[1];
 assert.equal(r.media.filter(m=>!m.paused).length,0);
 assert.equal(r.nodes.filter(n=>n.loop&&n.started&&!n.stopped).length,1);
 assert.notEqual(fx,music);
 assert.equal(await s.toggle(),false);
 assert.equal(fx.gain.value,0);
 assert.equal(music.gain.value,.28*.52,'music retains its previous level on a separate bus');
 assert.equal(s.musicEnabled,true);
 assert.equal(r.nodes.filter(n=>n.loop&&n.started&&!n.stopped).length,1);
 s.setBoss(true);
 assert.equal(r.nodes.filter(n=>n.loop&&n.started&&!n.stopped).length,0);
 assert.equal(r.media.filter(m=>!m.paused).length,1);
 s.setBoss(false);await settle();
 assert.equal(r.media.filter(m=>!m.paused).length,0);
 assert.equal(r.nodes.filter(n=>n.loop&&n.started&&!n.stopped).length,1);
 assert.equal(s.toggleMusic(),false);
 assert.equal(r.nodes.filter(n=>n.loop&&n.started&&!n.stopped).length,0);
});

test('synth resumes after a hidden tab even when only music is enabled',async()=>{
 const r=audioRig({delayResume:true}),s=r.sound;
 s.setArena('ironworks');s.toggleMusic();
 assert.equal(r.resumes.length,1);
 s.setHidden(true);
 r.resumes.shift()();await settle();
 assert.equal(r.contexts[0].state,'suspended','late unlock respects hidden state');
 assert.equal(r.nodes.filter(n=>n.started&&!n.stopped).length,0);
 s.setHidden(false);
 assert.ok(r.resumes.length>=1);
 while(r.resumes.length)r.resumes.shift()();
 await settle();
 assert.equal(r.contexts[0].state,'running');
 assert.equal(r.nodes.filter(n=>n.loop&&n.started&&!n.stopped).length,1);
 s.setHidden(true);
 assert.equal(r.nodes.filter(n=>n.loop&&n.started&&!n.stopped).length,0);
});

test('changing tracks pauses old media and ignores stale play rejections',async()=>{
 const r=audioRig({noContext:true,delayPlay:true}),s=r.sound;
 s.toggleMusic();const old=r.media[0];
 s.setBoss(true);
 assert.equal(old.paused,true);
 assert.equal(r.media.length,2);
 r.plays[0].reject(new Error('interrupted'));await settle();
 assert.equal(s.musicEnabled,true);
 s.toggleMusic();
 assert.equal(r.media[1].paused,true);
 r.plays[1].reject(new Error('interrupted'));await settle();
 assert.equal(s.musicEnabled,false);
});

test('media resumes after hiding and is stopped when music is off',async()=>{
 const r=audioRig(),s=r.sound;
 s.toggleMusic();await s.toggle();await settle();
 const el=r.media[0],c=r.contexts[0];
 assert.ok(el.source,'media is routed to the independent music bus');
 s.toggle();assert.equal(c.gains[0].gain.value,0);
 assert.equal(el.paused,false);
 s.setHidden(true);assert.equal(el.paused,true);
 s.setHidden(false);await settle();
 assert.equal(el.paused,false);
 assert.equal(c.state,'running');
 s.toggleMusic();assert.equal(el.paused,true);
});

test('a blocked audio context falls back to media and still stops on mute',async()=>{
 const r=audioRig({failResume:true}),s=r.sound;
 s.setArena('drivein');assert.equal(s.toggleMusic(),true);await settle();
 assert.equal(s.musicEnabled,true);
 assert.equal(r.media.length,1);
 assert.equal(r.media[0].paused,false);
 assert.equal(s.toggleMusic(),false);
 assert.equal(r.media[0].paused,true);
});


test('re-enabling music alone restarts a previously wired MP3 after returning muted',async()=>{
 const r=audioRig(),s=r.sound;
 s.toggleMusic();await s.toggle();await settle();
 s.toggleMusic();await s.toggle();
 s.setHidden(true);s.setHidden(false);await settle();
 assert.equal(r.contexts[0].state,'suspended');
 s.toggleMusic();await settle();
 assert.equal(r.contexts[0].state,'running');
 assert.equal(s.enabled,false);
 assert.equal(r.media.length,1);assert.equal(r.media[0].paused,false);
});


test('FM keeps one wired player across track changes and restores its position after a tape preview',async()=>{
 const r=audioRig(),s=r.sound;
 s.setStation('auto');s.setArena('pier','deciding');s.toggleMusic();await s.toggle();await settle();
 const current=r.media[0],source=current.source,lateError=current.onerror;
 assert.equal(source.connections.length,1);current.currentTime=14;
 s.preview(true);assert.ok(current.paused);assert.equal(source.connections.length,1);
 s.preview(false);assert.equal(r.media.length,1);assert.ok(!current.paused);
 assert.equal(current.currentTime,14);assert.equal(current.loads,undefined);
 for(let i=0;i<12;i++){
  s.setArena('mall',i%2?'deciding':'callout');await settle();
  assert.equal(current.source,source);assert.equal(source.connections.length,1);
  assert.equal(current.loads,i+1);assert.match(current.url,i%2?/deciding/:/callout/);
  assert.equal(r.media.length,1);assert.equal(current.paused,false);
 }
 lateError();assert.equal(s.trackKey,'signal-deciding');
 s.setHidden(true);s.setHidden(false);await settle();assert.equal(current.source,source);
 s.setDuel();await settle();assert.match(current.url,/bgm-duel/);assert.equal(r.media.length,1);
});
