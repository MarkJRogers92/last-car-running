'use strict';
// The sound pass: a composed sound for every event, sensible volumes and one button to hear them.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {setup,source,W}=require('./game-harness.cjs');
const Sound=require('../dist/sound.js');
const sheets=new Map(Sound.sheets);

test('every event has a composed sound and a simple tone to fall back on',()=>{
 for(const name of Object.keys(Sound.cues))assert.ok(Sound.loud[name]||Sound.voices[name],name+' is only a beep');
 for(const [name,[kind,speed,volume]] of Object.entries(Sound.voices)){
  assert.ok(sheets.has(kind),name+' plays '+kind);assert.ok(Sound.cues[name],name+' has no backup');
  assert.ok(speed>.5&&speed<2&&volume>.1&&volume<1,name);
 }
 // Every pickup and every weapon in the rack can be heard, in the hand and in the air.
 for(const kind of ['repair','boost','overdrive','cloak','juggernaut','emp','weapon','seeker','scatter','napalm','mortar','rail','remote'])assert.ok(Sound.voices[kind],kind);
 for(const key of ['seeker','scatter','napalm','mortar','rail'])assert.ok(Sound.voices[key+'Fire'],key);
 // Every name the game asks for exists.
 for(const [,name] of source('game.js').matchAll(/effect\('(\w+)'/g))assert.ok(Sound.cues[name],name+' would be silent');
});

// Energy of the loudest tenth of a second, as heard: sheet times its volume.
const heard=(kind,volume)=>{
 const [L,R]=Sound.paint(kind,sheets.get(kind)),w=Sound.RATE/10;let best=0;
 for(let a=0;a<L.length;a+=w/4){let sum=0;for(let i=a;i<Math.min(L.length,a+w);i++)sum+=L[i]**2+R[i]**2;best=Math.max(best,sum/w);}
 return 10*Math.log10(best)+20*Math.log10(volume);
};
test('guns are clearly heard but explosions stay on top',()=>{
 const blast=heard('boom',.95),of=name=>heard(Sound.voices[name][0],Sound.voices[name][2])-blast;
 for(const name of ['fire','bank','seekerFire','scatterFire','napalmFire','mortarFire','railFire','breaker']){const q=of(name);assert.ok(q<-2&&q>-20,name+' '+q.toFixed(1));}
 for(const name of ['change','lock','hit'])assert.ok(of(name)<of('scatterFire'),name+' is quieter than a big gun');
});

test('one garage button turns sound and music on together, and remembers music left off',async()=>{
 const calls=[],audio={enabled:false,musicEnabled:false,async toggle(){calls.push('sound');return this.enabled=!this.enabled;},toggleMusic(){calls.push('music');return this.musicEnabled=!this.musicEnabled;}};
 const q=setup({audio}),press=()=>q.id('soundAll').onclick(),state=()=>[q.id('soundWord').textContent,q.id('soundAll').attrs['aria-pressed'],audio.enabled,audio.musicEnabled];
 assert.deepEqual(state(),['Sound off','false',false,false]);assert.deepEqual(calls,[],'nothing plays until it is pressed');
 await press();assert.deepEqual(state(),['Sound on','true',true,true]);
 assert.equal(calls[0],'music','music has to start inside the click');
 assert.equal(q.id('mute').textContent,'On');assert.equal(q.id('music').textContent,'On');
 q.id('music').onclick();assert.deepEqual(state(),['Sound on','true',true,false]);
 await press();assert.deepEqual(state(),['Sound off','false',false,false]);
 await press();assert.deepEqual(state(),['Sound on','true',true,false]);
 assert.deepEqual(JSON.parse(q.storage.get('lcr-prefs-v31')).sound,true);
});

test('a returning player can switch sound off before a match has started it',async()=>{
 const audio={enabled:false,musicEnabled:false,engine(){},fire(){},effect(){},async toggle(){return this.enabled=!this.enabled;},toggleMusic(){return this.musicEnabled=!this.musicEnabled;}};
 const q=setup({audio,saved:{'lcr-prefs-v31':JSON.stringify({sound:true,music:true})}});
 assert.equal(q.id('soundWord').textContent,'Sound on');
 await q.id('soundAll').onclick();
 assert.equal(q.id('soundWord').textContent,'Sound off');
 q.go();q.id('start').onclick();q.go(2);
 assert.equal(audio.enabled,false);assert.equal(audio.musicEnabled,false);
});

test('a Ricochet shot has its own sound, and rival guns arrive quieter',()=>{
 const heard=[],audio={enabled:true,musicEnabled:false,effect(...a){heard.push(a);},engine(){},fire(){}};
 const q=setup({audio});q.go();q.id('start').onclick();q.go(2);heard.length=0;
 q.run("state.shots=[];playEvent({type:'fire',car:0,x:0,y:0})");
 q.run("state.shots=[{owner:0,power:true,life:1.44}];playEvent({type:'fire',car:0,x:0,y:0})");
 assert.deepEqual(heard.map(a=>a[0]),['fire','bank']);
 heard.length=0;q.run("window.LCRAudio.reach={fire:560};{const p=state.cars[0];playEvent({type:'fire',car:1,x:p.x+150,y:p.y});playEvent({type:'fire',car:1,x:p.x+700,y:p.y});}");
 assert.equal(heard.length,1,'only the near one');assert.ok(heard[0][2]<.4);
});
