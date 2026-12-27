'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const fs=require('node:fs'),path=require('node:path');
const {setup,source,W}=require('./game-harness.cjs');

function radio(){
 const media=[],box={Audio:class {
  constructor(src){this.src=src;media.push(this);}
  play(){this.playing=true;}
  pause(){this.playing=false;}
 }};
 vm.runInNewContext(source('sound.js'),box);
 const a=box.LCRAudio.create();
 const active=()=>media.filter(m=>m.playing);
 function song(name){
  assert.equal(active().length,1);
  assert.ok(active()[0].src.startsWith(name+'.mp3?'),active()[0].src);
  return active()[0];
 }
 return {a,media,active,song};
}
test('Auto plays seven arena songs, gives rematches one pass and follows the fight',()=>{
 const {a,song,media}=radio();
 a.setStation('auto');a.setArena('mall');
 assert.equal(media.length,0);
 a.toggleMusic();
 for(const arena of W.ARENAS){a.setArena(arena.id);song('fm/'+arena.id);}
 a.setArena('drivein','grudge');
 const intro=song('radio/bgm-grudge');assert.equal(intro.loop,false);
 intro.playing=false;intro.onended();song('fm/drivein');
 a.setDuel();song('radio/bgm-duel');
 a.setBoss(true);song('fm/boss');
 a.setBoss(false);song('radio/bgm-duel');
 a.setArena('pier','sprint');song('fm/sprint');
 a.setArena('pier');song('fm/pier');
});
test('pins survive mode changes, muting and stale callbacks, unavailable songs fall back and can be retried',()=>{
 const {a,song,active}=radio();
 a.setStation('auto');a.setArena('mall','grudge');a.toggleMusic();
 const intro=song('radio/bgm-grudge');
 a.setStation('bgm-grudge');assert.equal(intro.loop,true);
 a.setStation('fm-ironworks');a.setArena('suburbs');a.setDuel();a.setBoss(true);
 intro.onended();intro.onerror();song('fm/ironworks');
 a.setHidden(true);assert.equal(active().length,0);a.setHidden(false);
 const missing=song('fm/ironworks');missing.playing=false;missing.onerror();
 song('audio/bgm-boss');
 a.toggleMusic();a.setBoss(false);assert.equal(active().length,0);
 a.toggleMusic();song('fm/ironworks');a.setStation('classic');a.setArena('suburbs');song('audio/bgm-suburbs');
});
test('the original four specials and seven arena events route to their own cues without doubling other vehicles',()=>{
 const heard=[],q=setup({audio:{enabled:true,effect:name=>heard.push(name)}});
 q.run("window.LCRAudio.specials="+JSON.stringify(require('../dist/sound.js').specials));
 q.run(`const carForSound=state.cars[0];
  for(let n=0;n<11;n++){
   carForSound.type=n;carForSound.alt=7;
   playEvent({type:'special',car:0});
  }
  carForSound.type=1;carForSound.alt=1;playEvent({type:'special',car:0});
  for(const kind of ['eruption','crane','saucer','bowl','twister','wheel','landing']){
   state.show={kind};playEvent({type:'showStart',x:carForSound.x,y:carForSound.y});
  }`);
 assert.deepEqual(heard,['sidecut','tow','confetti','hairpin','special','special','eruption','crane','saucer','bowl','twister','wheel','landing']);
});
test('each new recording has a single asset and the optional songs stay out of the install manifest',()=>{
 const scope='https://example.test/game/',box={self:{registration:{scope},addEventListener(){}},Request};
 vm.runInNewContext(source('sw.js')+';this.fm=audioFiles.filter(f=>f.startsWith("fm/"));this.urls=[...songs];',box);
 assert.equal(box.fm.length,29);assert.equal(box.urls.length,14);
 const files=[...box.fm,...box.urls.map(url=>url.slice(scope.length))];
 const venue=files.filter(f=>f.startsWith('fm/'));
 assert.equal(venue.length,38);
 assert.deepEqual(files.filter(f=>f.startsWith('signal/')).sort(),['signal/callout.mp3?v=76','signal/deciding.mp3?v=76','signal/laststop.mp3?v=76']);
 const dir=path.join(__dirname,'../dist/fm');
 assert.deepEqual(venue.map(f=>f.slice(3).split('?')[0]).sort(),fs.readdirSync(dir).filter(f=>f.endsWith('.mp3')).sort());
 const content=new Set();
 for(const file of files){
  const mp3=fs.readFileSync(path.join(__dirname,'../dist',file.split('?')[0]));
  assert.ok(mp3.length>(file.startsWith('fm/sfx-')?4000:1000000));content.add(mp3.toString('base64'));
 }
 assert.deepEqual(files.filter(f=>f.startsWith('night/')).sort(),['night/overtime.mp3?v=77','night/press.mp3?v=77']);
 assert.equal(content.size,43);
});
test('overlapping media ranges share one complete download and replay offline',async()=>{
 const hooks={},scope='https://example.test/game/',url=scope+'fm/pier.mp3?v=75';
 let count=0,saved;
 const cache={async match(key){assert.equal(key,url);return saved?.clone();},async put(key,r){assert.equal(key,url);saved=r;}};
 const box={self:{registration:{scope},addEventListener:(k,f)=>hooks[k]=f},Request,Response,URL,
  caches:{open:async()=>cache},fetch:async key=>{assert.equal(key,url);count++;return new Response('abcdefghijklmnop');}};
 vm.runInNewContext(source('sw.js'),box);
 async function read(range){
  let job;hooks.fetch({request:new Request(url,{headers:{range}}),respondWith:p=>{job=p;}});
  const r=await job;assert.equal(r.status,206);return r.text();
 }
 assert.deepEqual(await Promise.all([read('bytes=0-1'),read('bytes=4-')]),['ab','efghijklmnop']);
 assert.equal(saved.status,200);assert.equal(count,1);
 box.fetch=async()=>{throw Error('offline')};
 assert.equal(await read('bytes=-4'),'mnop');
});

test('rivalry themes follow the match in Auto, yield to a tape and respect pinned stations',()=>{
 const {a,song,active}=radio();
 a.setStation('auto');a.toggleMusic();
 for(const name of ['callout','deciding','laststop']){
  a.setArena('pier',name);song('signal/'+name);
  a.preview(true);assert.equal(active().length,0);a.preview(false);song('signal/'+name);
 }
 a.setDuel();song('radio/bgm-duel');
 a.setStation('signal-callout');a.setArena('mall','laststop');a.setDuel();song('signal/callout');
 a.setStation('auto');a.setArena('pier');song('fm/pier');
});
