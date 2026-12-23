'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {source}=require('./game-harness.cjs');

const scope='https://example.test/last-car-running/';
function worker({fail=false,prewarmAudio=false}={}){
 const hooks={},keys=['lcr-v58','lcr-v59','lcr-v60','lcr-v60-else','lcr-assets-v58','lcr-assets-v59','lcr-assets-v60','lcr-audio-v33','lcr-audio-v34','another-app-v10'],deleted=[];
 const buckets=new Map([['lcr-v59',[]],['lcr-assets-v59',[]],['lcr-audio-v34',[]]]);
 const addedByBucket=new Map([['lcr-v59',[]],['lcr-assets-v59',[]],['lcr-audio-v34',[]]]);
 if(prewarmAudio){
  const audio=fs.readdirSync(path.resolve(__dirname,'../dist/audio')).filter(f=>f.endsWith('.mp3')).map(f=>'audio/'+f+'?v=34');
  buckets.get('lcr-audio-v34').push(...audio);
 }
 let claimed=false,skipped=false;
 const self={registration:{scope},clients:{claim(){claimed=true;}},skipWaiting(){skipped=true;},addEventListener:(k,f)=>hooks[k]=f};
 const makeCache=name=>({
  async addAll(list){
   if(fail)throw Error('short download');
   const store=buckets.get(name),added=addedByBucket.get(name);
   if(name==='lcr-v59'){
    assert.equal(list[0].url,scope);assert.equal(list[0].cache,'reload');
    store.push('./',...list.slice(1));added.push('./',...list.slice(1));
   }else{
    store.push(...list);added.push(...list);
   }
  },
  async match(req){
   const key=typeof req==='string'?req:req.url.slice(scope.length);
   if(buckets.get(name).includes(key))return new Response(key.endsWith('v=34')?'0123456789':'snapshot');
  }
 });
 const caches={
  keys:async()=>keys,
  open:async k=>{assert.ok(buckets.has(k),'unexpected cache '+k);return makeCache(k);},
  delete:async k=>deleted.push(k)
 };
 vm.runInNewContext(source('sw.js'),{self,caches,fetch:async()=>{throw Error('offline');},URL,Response,Request});
 async function emit(name,request){
  let job;hooks[name]({request,waitUntil:p=>{job=p;},respondWith:p=>{job=p;}});
  return await job;
 }
 return {emit,buckets,addedByBucket,files:()=>[...buckets.values()].flat(),deleted,skipped:()=>skipped,claimed:()=>claimed};
}

test('first install splits shell, heavy assets, and audio across three caches before taking control',async()=>{
 const w=worker();await w.emit('install');assert.equal(w.skipped(),true);
 const all=w.files();
 assert.equal(all.length,new Set(all).size);
 const root=path.resolve(__dirname,'../dist');
 for(const url of all)assert.ok(fs.existsSync(path.join(root,url.split('?')[0])),url);
 for(const [,url] of source('index.html').matchAll(/(?:src|href)="([^"]+)"/g))assert.ok(all.includes(url),url);
 for(const [,url] of source('style.css').matchAll(/url\(([^)]+)\)/g))assert.ok(all.includes(url),url);
 for(const file of fs.readdirSync(path.join(root,'audio')).filter(f=>f.endsWith('.mp3'))){
  assert.ok(w.buckets.get('lcr-audio-v34').includes('audio/'+file+'?v=34'),file);
 }
 for(const heavy of ['materials','effects','car-meshes','prop-models','yard-models','landmark-meshes']){
  assert.ok(w.buckets.get('lcr-assets-v59').includes(heavy+'.js?v=59'),heavy);
 }
 assert.ok(!w.buckets.get('lcr-v59').some(u=>u.endsWith('.mp3?v=34')),'shell cache excludes mp3s');
 await w.emit('activate');
 assert.deepEqual(w.deleted.sort(),['lcr-assets-v58','lcr-audio-v33','lcr-v58']);
 assert.equal(w.claimed(),true);
 for(const route of ['','?via=home','index.html','index.html?test']){
  const res=await w.emit('fetch',{url:scope+route,mode:'navigate',method:'GET'});
  assert.equal(await res.text(),'snapshot');
 }
 assert.equal(await w.emit('fetch',new Request('https://example.test/other/game.js')),undefined);
});
test('upgrade reuses prewarmed audio cache without re-downloading MP3s',async()=>{
 const w=worker({prewarmAudio:true});
 await w.emit('install');
 assert.equal(w.addedByBucket.get('lcr-audio-v34').length,0);
 assert.ok(w.addedByBucket.get('lcr-v59').length>0);
 assert.ok(w.addedByBucket.get('lcr-assets-v59').length>0);
});
test('failed install leaves the previous version active',async()=>{
 const w=worker({fail:true});
 await assert.rejects(w.emit('install'),/short download/);
 assert.equal(w.skipped(),false);assert.equal(w.claimed(),false);assert.deepEqual(w.deleted,[]);
});
test('offline music satisfies browser byte ranges without caching partial tracks',async()=>{
 const w=worker();await w.emit('install');
 for(const [range,data,status] of [['bytes=0-1','01',206],['bytes=5-','56789',206],['bytes=-3','789',206],['bytes=11-','',416]]){
  const res=await w.emit('fetch',new Request(scope+'audio/bgm.mp3?v=34',{headers:{Range:range}}));
  assert.equal(res.status,status);
  assert.match(res.headers.get('Content-Range'),/\/10$/);
  assert.equal(await res.text(),data);
 }
});
