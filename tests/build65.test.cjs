'use strict';
// Build 65: Lit Up — the match, loading, cards and map take the sign's look, and locked looks can be tried on.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {setup,source}=require('./game-harness.cjs');
const live=(id,more)=>{const q=setup({focus:true,...more});q.run('prefs.returns=0');q.go();q.id(id).onclick();q.run('skipIntro()');q.go(3);return q;};
const flip=q=>q.id('tile').getAttribute('data-flip')||'';

test('the count drops a flap for each wreck, and only then',()=>{
 const q=live('start');
 assert.equal(q.id('alive').textContent,'6');assert.equal(q.id('countLabel').textContent,'CARS RUNNING');assert.equal(flip(q),'','a new match just shows its number');
 q.run('state.cars[2].hp=0');q.go(3);
 assert.equal(q.id('alive').textContent,'5');assert.equal(q.id('tile').getAttribute('data-was'),'6');assert.equal(q.id('flap').getAttribute('data-now'),'5');
 const first=flip(q);assert.ok(first);q.go(20);assert.equal(flip(q),first,'nothing moves until the next wreck');
 q.run('state.cars[3].hp=0');q.go(3);assert.equal(q.id('alive').textContent,'4');assert.ok(flip(q)&&flip(q)!==first,'the browser sees a new move');
 q.key('Escape');assert.equal(flip(q),'','coming back from Pause does not play it again');
 q.key('Escape');q.go(3);assert.equal(flip(q),'');assert.equal(q.id('alive').textContent,'4');
 q.run('returnToGarage()');q.id('start').onclick();q.run('skipIntro()');q.go(3);
 assert.equal(q.id('alive').textContent,'6');assert.equal(flip(q),'','the next match starts still');
});

test('each mode counts what matters there',()=>{
 const read=id=>{const q=live(id);return q.id('alive').textContent+' '+q.id('countLabel').textContent;};
 assert.match(read('onslaught'),/^\d LEFT IN WAVE 1$/);
 assert.equal(read('bossRush'),'1 OF 3 BOSSES');
 assert.match(read('explore'),/^1 OF \d+ DISTRICTS$/);
 const q=live('onslaught'),rivals=q.run('state.cars.filter(c=>c.id&&c.hp>0).length');
 assert.equal(q.id('alive').textContent,String(rivals),'your own car is not one of those left');
});

test('the flaps keep still for anyone who asked for less motion',()=>{
 const css=source('style.css'),start=css.indexOf('@media(prefers-reduced-motion:no-preference){\n #tile');
 assert.ok(start>0);const rest=css.slice(0,start)+css.slice(css.indexOf('\n}',start));
 assert.doesNotMatch(rest,/#tile[^{}]*\{[^}]*animation/);assert.doesNotMatch(rest,/#flap[^{}]*\{[^}]*animation/);
});

test('loading names the arena and the mode, and lights more bulbs as files arrive',()=>{
 const q=setup({render:true});let done=0;const lit=[];
 q.run('window').LCRRoad={waiting:()=>done<4,progress:()=>[done,4]};
 q.id('onslaught').firstElementChild={textContent:'Onslaught'};q.id('onslaught').lastElementChild={textContent:'Endless waves.'};
 q.id('loading').style.setProperty=(k,v)=>{if(k==='--lit')lit.push(+v);};
 q.go();q.id('onslaught').onclick();
 assert.equal(q.id('loading').hidden,false);assert.equal(q.id('loadArena').textContent,'Mall After Midnight');
 assert.equal(q.id('loadMode').textContent,'Onslaught');assert.equal(q.id('loadRule').textContent,'Endless waves.');
 for(done=0;done<4;done++){q.go();assert.equal(q.id('loadCount').textContent,done+' of 4 ready');}
 const steps=[...new Set(lit)];assert.equal(steps.length,4);assert.ok(steps.every((n,i)=>n>0&&n<1248&&(!i||n>steps[i-1])),String(steps));
 q.go(2);assert.equal(q.id('loading').hidden,true);
});

test('the sprint card says how to start, and messages read as sentences',()=>{
 const card=live('sprint');
 assert.deepEqual(['goldTime','silverTime','bronzeTime'].map(k=>card.id(k).textContent),['0:21.00','0:26.00','0:34.00']);
 assert.equal(card.id('sprintGo').textContent,'Press W or ↑ to start, R to restart.');
 assert.match(live('sprint',{coarse:true}).id('sprintGo').textContent,/Hold Gas to start\.$/);
 for(const f of ['game.js','shows.js','atlas.js'])assert.doesNotMatch(source(f),/  \/  /,f);
});

test('pointing at a locked look puts it on the car, and nothing keeps it',()=>{
 const q=setup({focus:true});q.go();q.run('document.activeElement=null');q.id('looksOpen').onclick();
 const at=(kind,id)=>q.run("lookButtons.find(o=>o.kind==='"+kind+"'&&o.q.id==='"+id+"').b"),paint=()=>q.run('state.cars[0].paint');
 const gold=q.run("LOOKS.paint.find(p=>p.id==='gold').color");
 at('paint','gold').onpointerenter();
 assert.equal(paint(),gold);assert.match(q.id('lookNote').textContent,/^Trying on Last Car Gold paint\. To earn it: S rank in 5 arenas\.$/);
 at('paint','gold').onclick();assert.equal(q.run('look.paint'),'factory');assert.equal(q.storage.get('lcr-look-v32'),undefined);
 at('paint','gold').onpointerleave();assert.equal(paint(),undefined,'taken off again');
 at('glow','ember').onfocus();assert.equal(q.run('state.cars[0].glow'),'#ff6a2a','the keyboard and controller can try things on too');
 q.id('looksClose').onclick();assert.equal(q.run('state.cars[0].glow'),undefined);
 q.id('looksOpen').onclick();at('plate','LEGEND').onpointerenter();assert.equal(q.run('state.cars[0].plate'),'LEGEND');
 q.run('start()');q.go(3);
 assert.ok(q.run('!state.cars[0].plate&&!state.cars[0].paint&&!state.cars[0].glow'),'a match starts in what you own');
});
