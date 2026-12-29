'use strict';
// Build 64: Roadside Sign — every way to play is a line on the sign, and the fonts travel with the game.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {setup,source}=require('./game-harness.cjs');
const headlines=['start','onslaught','dailyRun','shortFuse','campaign','friends'],extra=['bossRush','sprint','explore','circuit','combatRace','rivalRace','convoy','raid'];
const modes=[...headlines,...extra],lines=[...headlines,'moreModes',...extra];
const freshPad=()=>({axes:[0,0,0,0],buttons:Array.from({length:16},()=>({pressed:false,value:0}))});
const lit=q=>q.run('modeIds[modeIds.map($).indexOf(document.activeElement)]')||'';

test('all thirteen modes are on the same sign once, with a description and an inline expansion',()=>{
 const html=source('index.html'),bill=html.slice(html.indexOf('id="bill"'),html.indexOf('<section id="looks"'));
 for(const id of modes){
  assert.equal(html.split('id="'+id+'"').length,2,id+' appears once');
  const line=bill.match(new RegExp('<button[^>]*id="'+id+'"[^]*?</button>'))?.[0];
  assert.ok(line,id+' is on the sign');
  assert.match(line,/<strong[^>]*>[^<]{5,}<\/strong>/,id);assert.match(line,/<small[^>]*>[^<]{10,}<\/small>/,id+' says what it is');
 }
 assert.doesNotMatch(html,/More ways to play|modesOpen/);
 // Night Sprint's line waits for its script, so ask the running game which lines show.
 const q=setup();q.go();assert.equal(q.run('modeButtons().length'),7);
 assert.equal(q.id('extraModes').hidden,true);assert.equal(q.id('moreModes').attrs['aria-expanded'],'false');
 q.id('moreModes').click();assert.equal(q.run('modeButtons().length'),15);
 assert.equal(q.id('extraModes').hidden,false);assert.equal(q.id('moreModes').attrs['aria-expanded'],'true');
 assert.equal(q.run('modeButtons().filter(b=>b!==$("moreModes")).length'),14);
});

test('every mode starts from the sign and comes back to its line',()=>{
 const started={start:'!state.onslaught&&!state.explore&&!state.daily&&!runList',onslaught:'state.onslaught&&!state.rush&&!state.daily',bossRush:'!!state.rush',shortFuse:'!!state.fuse',sprint:'!!state.sprint',explore:'state.explore&&!state.sprint',circuit:'runList!==campaign&&runList.length===4',campaign:'runList===campaign',dailyRun:'!!state.daily',combatRace:'!!state.race&&state.cars.length===4',rivalRace:'!!state.race&&state.cars.length===2',convoy:'!!state.convoy&&!state.convoy.attack',raid:'!!state.convoy&&state.convoy.attack'};
 for(const id of modes){
  const q=setup({focus:true});q.go();if(extra.includes(id))q.id('moreModes').click();q.id(id).onclick();
  if(id==='friends'){
   assert.equal(q.run('mode'),'garage',id);assert.equal(q.id('roomPanel').hidden,false,id);
   q.run('closeRoomPanel()');assert.equal(q.id('roomPanel').hidden,true,id);assert.equal(lit(q),id);
   continue;
  }
  assert.equal(q.run('mode'),'playing',id);assert.equal(q.run(started[id]),true,id);
  q.run('returnToGarage()');assert.equal(q.run('mode'),'garage');assert.equal(lit(q),id);
  assert.equal(q.id('extraModes').hidden,!extra.includes(id));
 }
});

test('the up and down arrows walk the sign, wrap round, and skip what compact maps cannot play',()=>{
 const q=setup({focus:true});q.go();q.run('document.activeElement=null');
 const walk=(key,n)=>Array.from({length:n},()=>{q.key(key);return lit(q);});
 assert.deepEqual(walk('ArrowDown',8),[...headlines,'moreModes','start']);
 assert.deepEqual(walk('ArrowUp',1),['moreModes']);q.key('Enter');
 assert.deepEqual(walk('ArrowDown',9),[...extra,'start']);
 assert.deepEqual(walk('ArrowDown',15),[...lines.slice(1),'start']);
 assert.deepEqual(walk('ArrowUp',6),['raid','convoy','rivalRace','combatRace','circuit','explore']);
 q.id('sizeButton').onclick();q.id('start').focus();
 assert.deepEqual(walk('ArrowDown',9),['onslaught','dailyRun','shortFuse','campaign','friends','moreModes','bossRush','circuit','start']);
 q.key('Escape');assert.equal(lit(q),'moreModes');assert.equal(q.id('extraModes').hidden,true);
 q.id('looksOpen').onclick();const before=lit(q);q.key('ArrowDown');assert.equal(lit(q),before,'the sign keeps still behind Customize');
 q.key('Escape');assert.equal(q.run('looksOpen'),false,'Escape leaves Customize');
});

test('a controller walks the sign with either stick, plays with A and steps away with B',()=>{
 const pad=freshPad(),q=setup({focus:true,pad});q.go();q.run('document.activeElement=null');
 const press=i=>{pad.buttons[i].pressed=true;q.go(2);pad.buttons[i].pressed=false;q.go();};
 const flick=(axis,way)=>{pad.axes[axis]=way;q.go(8);pad.axes[axis]=0;q.go();};
 flick(1,1);assert.equal(lit(q),'start','one step for each push');
 flick(1,1);flick(3,1);assert.equal(lit(q),'dailyRun');
 flick(3,-1);assert.equal(lit(q),'onslaught');assert.equal(q.run('mode'),'garage','a lit line stops the sprint shortcut');
 press(1);assert.equal(lit(q),'');assert.equal(q.run('prefs.skill'),'normal','B only stepped away');
 flick(1,-1);assert.equal(lit(q),'moreModes');press(0);flick(1,1);assert.equal(lit(q),'bossRush');
 press(1);assert.equal(lit(q),'moreModes');assert.equal(q.id('extraModes').hidden,true);
 assert.equal(q.run('prefs.skill'),'normal');
 flick(1,-1);flick(1,-1);flick(1,-1);flick(1,-1);assert.equal(lit(q),'dailyRun');
 pad.buttons[0].pressed=true;q.go(4);
 assert.equal(q.run('!!state.daily&&mode==="playing"'),true);assert.equal(q.run('input().fire'),false,'the press that chose it does not fire');
});

test('with nothing lit, A opens Customize and the right stick still starts Night Sprint',()=>{
 const pad=freshPad(),q=setup({focus:true,pad});q.go();q.run('document.activeElement=null');
 pad.buttons[0].pressed=true;q.go(2);pad.buttons[0].pressed=false;q.go();
 assert.equal(q.run('mode'),'garage');assert.equal(q.run('looksOpen'),true);q.key('Escape');q.run('document.activeElement=null');
 pad.axes[3]=-1;q.go(2);assert.equal(q.run('!!state.sprint&&mode==="playing"'),true);
});

test('the lettering is stored with the game, works offline and carries its licence',()=>{
 const dist=path.resolve(__dirname,'../dist'),css=source('style.css'),sw=source('sw.js');
 const used=[...new Set([...css.matchAll(/url\(([\w-]+\.woff2)/g)].map(m=>m[1]))];
 assert.equal(used.length,3);
 for(const f of used){
  assert.equal(fs.readFileSync(path.join(dist,f)).subarray(0,4).toString(),'wOF2',f);
  assert.ok(sw.includes(f),f+' is kept for offline play');
 }
 assert.doesNotMatch(css+source('index.html'),/fonts\.(googleapis|gstatic)|@import/);
 const licence=fs.readFileSync(path.join(dist,'fonts-license.txt'),'utf8');
 assert.match(licence,/SIL Open Font License/i);assert.match(licence,/Bungee/);assert.match(licence,/Barlow/);
});

test('the sign holds still for anyone who asks for less motion',()=>{
 const css=source('style.css'),calm=[...css.matchAll(/@media\(prefers-reduced-motion:\s*(\w[\w-]*)\)\{([^]*?\})\s*\}/g)];
 assert.ok(calm.some(([,want,body])=>want==='no-preference'?/chase/.test(body):/bulbs[^}]*animation:none/.test(body)),'the chasing bulbs stop');
});
