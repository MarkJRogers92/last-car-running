'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {W,source}=require('./game-harness.cjs');
const dist=process.env.LCR_DIST||path.resolve(__dirname,'../dist');
const Night=require(path.join(dist,'night.js'));

test('all eleven motors, driver takes, impacts, hazards and both songs have separate offline addresses',()=>{
 const scope='https://example.com/lcr/',sandbox={self:{registration:{scope},addEventListener(){}},Request};
 vm.runInNewContext(source('sw.js')+';this.fileList=audioFiles;this.music=Array.from(songs);this.shell=shellFiles;',sandbox);
 const files=new Set(sandbox.fileList),unique=new Set();
 const check=(name,song=false)=>{
  const file='night/'+name+'.mp3',request=file+'?v=77';
  assert.ok(song?sandbox.music.includes(scope+request):files.has(request),request);
  assert.equal(files.has(request),!song);
  const bytes=fs.readFileSync(path.join(dist,file));
  assert.ok(bytes.length>(song?1000000:2500),file);
  const data=bytes.toString('base64');assert.ok(!unique.has(data),file);unique.add(data);
 };
 for(let id=0;id<W.GARAGE.length;id++){
  check('engine'+id);
  for(const role of ['challenge','answer','offer','join','turn','name','versus','feud']){
   const take=Night.lines[role+id];
   assert.equal(take.who,['name','versus','feud'].includes(role)?2:id,role+id);
  }
 }
 for(const [key,q] of Object.entries(Night.lines)){
  assert.ok(q.text&&q.seconds>.5&&q.seconds<6,key);check('vo-'+key);
 }
 assert.equal(Object.keys(Night.lines).length,96);
 for(const name of Night.effects)check('fx-'+name);
 for(const {id} of W.ARENAS)assert.ok(Night.effects.includes(id));
 for(const name of ['overtime','press'])check(name,true);
 assert.equal(unique.size,128);
 for(const artwork of ['wheel','sleeve'])assert.ok(sandbox.shell.includes('night/'+artwork+'.webp?v=77'));
});
function radio(){
 const media=[],box={Audio:class{
  constructor(url){this.url=url;media.push(this);}
  play(){this.on=true;}
  pause(){this.on=false;}
 }};
 vm.runInNewContext(source('sound.js'),box);
 const a=box.LCRAudio.create(),audible=()=>media.filter(el=>el.on);
 // A garage with no pinned station selects Auto on startup.
 a.setStation('auto');
 const expect=(name)=>{
  const active=audible();assert.equal(active.length,1,name);
  assert.equal(active[0].url.split('?')[0],name+'.mp3');
 };
 return {a,expect,audible};
}
test('the deciding song and award obey existing station choices, story unlocks, music mute and reset',()=>{
 const {a,expect,audible}=radio();
 a.setArena('mall');a.setDuel(true);assert.equal(audible().length,0);
 a.toggleMusic();expect('night/overtime');
 a.highlight();expect('night/press');a.setArena('pier');expect('fm/pier');
 a.setDuel(false);expect('radio/bgm-duel');a.setArena('mall','laststop');a.highlight();expect('signal/laststop');
 a.setStation('fm-ironworks');a.setDuel(true);a.highlight();expect('fm/ironworks');
 a.setStation('classic');a.setDuel(true);a.highlight();expect('radio/bgm-duel');
 a.setStation('night-overtime');a.setArena('suburbs');a.highlight();expect('night/overtime');
 a.toggleMusic();a.setArena('mall');a.setDuel();a.highlight();assert.equal(audible().length,0);
 a.toggleMusic();expect('night/overtime');a.setHidden(true);assert.equal(audible().length,0);
 a.setHidden(false);expect('night/overtime');
});
test('a stale song error cannot interrupt a new winner, and a missing replay song falls back',()=>{
 const {a,expect,audible}=radio();a.setArena('suburbs');a.toggleMusic();
 a.setDuel(true);const old=audible()[0];a.highlight();old.onerror();expect('night/press');
 const song=audible()[0];song.on=false;song.onerror();expect('audio/bgm-suburbs');
 a.setArena('suburbs');a.highlight();expect('night/press');
});
test('the local bank can play every night cue when a recording is unavailable',()=>{
 const bank=require(path.join(dist,'sound.js'));
 for(const key of Night.effects){
  assert.ok(bank.cues[key],key+' has a backup');
  assert.ok(bank.voices[key]||bank.loud[key],key+' has a local effect');
 }
});
