'use strict';
// Build 66: Click and Buzz — the roadside sign makes its own small sounds.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {setup,source}=require('./game-harness.cjs');
const Sound=require('../dist/sound.js');
const sheets=new Map(Sound.sheets),mine=['countFlip','signOn','signLine','signPress'];
// The game with a stand-in for sound that writes down what it is asked to play.
const listen=more=>{
 const heard=[],audio={enabled:true,musicEnabled:false,effect(name){heard.push(name);},engine(){},fire(){}},q=setup({focus:true,audio,...more});
 q.go();return {q,take:()=>heard.splice(0).filter(n=>mine.includes(n))};
};

test('the count clacks once for each change, and a new match starts quietly',()=>{
 const {q,take}=listen();q.id('start').onclick();q.run('skipIntro()');q.go(5);
 assert.deepEqual(take(),['signPress']);
 q.run('state.cars[2].hp=0');q.go(20);assert.deepEqual(take(),['countFlip']);
 q.key('Escape');q.key('Escape');q.go(20);assert.deepEqual(take(),[],'coming back from Pause is silent');
 q.run('state.cars[3].hp=0');q.go(3);assert.deepEqual(take(),['countFlip']);
 q.run('returnToGarage()');assert.deepEqual(take(),['signOn']);
});

test('the clack is timed to the number landing on screen',()=>{
 const css=source('style.css'),length=+css.match(/animation:landA (\.\d+)s/)[1],lands=+css.match(/@keyframes landA\{.*?(\d+)%\{transform:rotateX\(0\)\}/)[1]/100*length;
 const [L]=Sound.paint('flap',sheets.get('flap'));let at=0;
 L.forEach((v,i)=>{if(Math.abs(v)>Math.abs(L[at]))at=i;});
 assert.ok(Math.abs(at/Sound.RATE-lands)<.02,at/Sound.RATE+' against '+lands);
});

test('bulbs buzz as files arrive, and a level that is ready makes no fuss',()=>{
 const {q,take}=listen({render:true});let done=0;
 q.run('window').LCRRoad={waiting:()=>done<4,progress:()=>[done,4]};
 q.id('start').onclick();q.go(10);assert.deepEqual(take(),['signPress'],'nothing has arrived yet');
 done=1;q.go(10);assert.deepEqual(take(),['signOn']);
 done=3;q.go(10);assert.deepEqual(take(),['signOn'],'two at once is one buzz');
 done=4;q.go(5);take();q.run('returnToGarage()');take();
 q.id('start').onclick();q.go(5);assert.deepEqual(take(),['signPress']);
 q.run('returnToGarage()');take();done=0;q.id('start').onclick();q.go(3);done=1;q.go(3);
 assert.deepEqual(take(),['signPress','signOn'],'the next sign starts dark');
});

test('moving along the sign taps for arrows, a stick and a mouse, but not a finger',()=>{
 const pad={axes:[0,0,0,0],buttons:Array.from({length:16},()=>({pressed:false,value:0}))},{q,take}=listen({pad});
 q.key('ArrowDown');q.key('ArrowDown');assert.deepEqual(take(),['signLine','signLine']);
 pad.axes[1]=1;q.go(8);pad.axes[1]=0;q.go();assert.deepEqual(take(),['signLine'],'one tap for each push');
 q.id('sprint').onpointerenter({pointerType:'mouse'});assert.deepEqual(take(),['signLine']);
 q.id('sprint').onpointerenter({pointerType:'touch'});assert.deepEqual(take(),[]);
});

test('the sign stays under the fight: softer than your gun, and pointing is softest',()=>{
 const loud=(kind,volume)=>{const [L,R]=Sound.paint(kind,sheets.get(kind)),w=Sound.RATE/10;let best=0;
  for(let a=0;a<L.length;a+=w/4){let sum=0;for(let i=a;i<Math.min(L.length,a+w);i++)sum+=L[i]**2+R[i]**2;best=Math.max(best,sum/w);}
  return 10*Math.log10(best)+20*Math.log10(volume);};
 const of=name=>loud(Sound.voices[name][0],Sound.voices[name][2]);
 for(const name of mine){assert.ok(of(name)<of('fire')-2,name);assert.ok(of(name)>=of('signLine'),name);}
 assert.ok(of('signLine')<of('change')-3,'you pass over lines all the time, so they are the quietest');
});
