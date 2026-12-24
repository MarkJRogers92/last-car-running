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
test('first visit saves each song that started, even if the player was retuned before install',async()=>{
 let activate;
 const messages=[],ready=new Promise(resolve=>{activate=resolve;});
 const box={navigator:{serviceWorker:{ready,controller:null}},Audio:class{
  constructor(src){this.src=src;}
  play(){return Promise.resolve();}
  pause(){this.src='';}
 }};
 vm.runInNewContext(source('sound.js'),box);
 const a=box.LCRAudio.create();
 a.setStation('signal-deciding');a.toggleMusic();
 a.setStation('night-overtime');a.highlight();a.setStation('night-press');
 a.setStation('signal-deciding');a.toggleMusic();
 await new Promise(setImmediate);
 assert.equal(messages.length,0);
 activate({active:{postMessage(m){messages.push([m.type,m.url]);}}});
 await new Promise(setImmediate);
 assert.deepEqual(messages,[
  ['save-song','signal/deciding.mp3?v=76'],
  ['save-song','night/overtime.mp3?v=77'],
  ['save-song','night/press.mp3?v=77']
 ]);
});
test('an upgrade hands tracks to the new worker and skips a song that failed to start',async()=>{
 const posted=[],old={postMessage(){throw Error('already controlled');}};
 let changed;
 const sw={controller:old,ready:Promise.resolve({active:old}),addEventListener(k,f){if(k==='controllerchange')changed=f;}};
 const box={navigator:{serviceWorker:sw},Audio:class{
  constructor(src){this.src=src;}
  play(){return this.src.includes('overtime')?Promise.reject(Error('unavailable')):Promise.resolve();}
  pause(){this.src='';}
 }};
 vm.runInNewContext(source('sound.js'),box);
 const a=box.LCRAudio.create();
 a.setStation('night-overtime');a.toggleMusic();a.setStation('night-press');
 await new Promise(setImmediate);
 sw.controller={postMessage(m){posted.push(m.url);}};
 changed();assert.deepEqual(posted,['night/press.mp3?v=77']);
});
function mediaWorker(replies){
 const hooks={},scope='https://example.test/game/',url=scope+'signal/deciding.mp3?v=76',requests=[];
 let saved;
 const cache={async match(key){assert.equal(key,url);return saved?.clone();},async put(key,response){
  assert.equal(key,url);assert.equal(response.status,200);saved=response;
 }};
 const box={self:{registration:{scope},addEventListener:(key,callback)=>hooks[key]=callback},Request,Response,URL,
  caches:{open:async()=>cache},fetch:async(key,options)=>{
   assert.equal(key,url);requests.push(options?.cache);const reply=replies.shift();
   if(!reply)throw Error('offline');
   return reply;
  }};
 vm.runInNewContext(source('sw.js'),box);
 return {requests,cached:()=>saved?.clone(),
  save(){
   let pending;hooks.message({data:{type:'save-song',url},waitUntil:p=>pending=p});return pending;
  },
  read(range){
   let result;hooks.fetch({request:new Request(url,{headers:{range}}),respondWith:p=>result=p});return result;
  }};
}
const partial=(bytes,range)=>new Response(bytes,{status:206,headers:{'Content-Range':range,'Content-Type':'audio/mpeg'}});
test('a complete first-play media range is stored once and can be sought after disconnecting',async()=>{
 const media=mediaWorker([partial('abcdefgh','bytes 0-7/8')]);
 await media.save();const cached=media.cached();
 assert.equal(cached?.status,200);assert.equal(cached.headers.get('Content-Range'),null);
 assert.equal(cached.headers.get('Content-Length'),'8');assert.equal(await cached.text(),'abcdefgh');
 const r=await media.read('bytes=2-4');
 assert.equal(r.status,206);assert.equal(r.headers.get('Content-Range'),'bytes 2-4/8');
 assert.equal(await r.text(),'cde');assert.equal(media.requests.length,1);
});
test('a genuine fragment, a missing range or a truncated body retries without poisoning offline audio',async()=>{
 for(const broken of [partial('efgh','bytes 4-7/8'),partial('abc','bytes 0-2/8'),partial('abc','bytes 0-7/8'),new Response('abc',{status:206})]){
  const media=mediaWorker([broken,new Response('abcdefgh')]);
  await media.save();assert.equal(media.requests.length,2);assert.equal(media.requests[1],'reload');
  assert.equal(await media.cached().text(),'abcdefgh');assert.equal(await (await media.read('bytes=-3')).text(),'fgh');
 }
 const short=mediaWorker([partial('abc','bytes 0-2/8'),partial('abc','bytes 0-7/8')]);
 await short.save();assert.equal(short.requests.length,2);assert.equal(short.cached(),undefined);
});
