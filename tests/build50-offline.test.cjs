'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {source}=require('./game-harness.cjs');

const scope='https://example.test/last-car-running/';
function worker({fail=false,failPath=null,prewarmAudio=false,prewarmAssets=[]}={}){
 const hooks={},keys=['lcr-v109','lcr-v110','lcr-v111','lcr-v111-else','lcr-assets-v58','lcr-assets-v59','lcr-assets-v60','lcr-audio-v33','lcr-audio-v34','another-app-v10'],deleted=[];
 const buckets=new Map([['lcr-v110',[]],['lcr-assets-v59',[]],['lcr-audio-v34',[]]]);
 const addedByBucket=new Map([['lcr-v110',[]],['lcr-assets-v59',[]],['lcr-audio-v34',[]]]);
 if(prewarmAudio){
  const audio=fs.readdirSync(path.resolve(__dirname,'../dist/audio')).filter(f=>f.endsWith('.mp3')).map(f=>'audio/'+f+'?v=34');
  buckets.get('lcr-audio-v34').push(...audio);
 }
 buckets.get('lcr-assets-v59').push(...prewarmAssets);
 let claimed=false,skipped=false,active=0,peak=0;const batches=[];
 const self={registration:{scope},clients:{claim(){claimed=true;}},skipWaiting(){skipped=true;},addEventListener:(k,f)=>hooks[k]=f};
 const makeCache=name=>({
  async addAll(list){
   batches.push([...list]);
   active+=list.length;peak=Math.max(peak,active);await Promise.resolve();active-=list.length;
   if(fail||list.includes(failPath))throw Error('short download');
   const store=buckets.get(name),added=addedByBucket.get(name);
   if(name==='lcr-v110'&&!store.length){
    assert.equal(list[0].url,scope);assert.equal(list[0].cache,'reload');
    store.push('./',...list.slice(1));added.push('./',...list.slice(1));
   }else{
    store.push(...list);added.push(...list);
   }
  },
  async keys(){return buckets.get(name).map(url=>new Request(scope+url));},
  async delete(req){const store=buckets.get(name),i=store.indexOf(req.url.slice(scope.length));if(i>=0)store.splice(i,1);return i>=0;},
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
 return {emit,batches,peak:()=>peak,buckets,addedByBucket,files:()=>[...buckets.values()].flat(),deleted,skipped:()=>skipped,claimed:()=>claimed};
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
 for(const heavy of ['materials','effects','prop-models','yard-models','combat-models','signal-models','landmark-models','landmark-meshes','car-0','car-7','car-8','car-9','car-10']){
  assert.ok(w.buckets.get('lcr-assets-v59').some(u=>u.startsWith(heavy+'.js?v=')),heavy);
 }
 assert.ok(!w.buckets.get('lcr-v110').some(u=>u.endsWith('.mp3?v=34')),'shell cache excludes mp3s');
 await w.emit('activate');
 assert.deepEqual(w.deleted.sort(),['lcr-assets-v58','lcr-audio-v33','lcr-v109']);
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
 const added=w.addedByBucket.get('lcr-audio-v34');
 const previous=added.filter(path=>path.startsWith('drivers/vo-')&&path.endsWith('.mp3?v=73'));
 assert.equal(previous.length,55);
 const radio=fs.readdirSync(path.resolve(__dirname,'../dist/radio')).filter(f=>f.endsWith('.mp3')).map(f=>'radio/'+f+'?v=74');
 assert.equal(radio.length,20);
 const fx=fs.readdirSync(path.resolve(__dirname,'../dist/fm')).filter(f=>f.startsWith('sfx-')).map(f=>'fm/'+f+'?v=75');
 assert.equal(fx.length,29);
 const signal=fs.readdirSync(path.resolve(__dirname,'../dist/signal')).filter(f=>/^(vo|fx)-.+\.mp3$/.test(f)).map(f=>'signal/'+f+'?v=76');
 assert.equal(signal.length,105);
 const night=fs.readdirSync(path.resolve(__dirname,'../dist/night')).filter(f=>/^(vo-|fx-|engine).+\.mp3$/.test(f)).map(f=>'night/'+f+'?v=77');
 assert.equal(night.length,127);
 assert.deepEqual(added.sort(),[...previous,...radio,...fx,...signal,...night].sort());
 assert.ok(w.addedByBucket.get('lcr-v110').length>0);
 assert.ok(w.addedByBucket.get('lcr-assets-v59').length>0);
});
test('an update downloads only the big files that changed, and drops the ones they replace',async()=>{
 const kept=[...[0,1,5,7].map(i=>'car-'+i+'.js?v=60'),'car-2.js?v=80','car-6.js?v=80','car-9.js?v=80'];
 const gone=['materials.js?v=59','car-3.js?v=79','car-4.js?v=80','car-8.js?v=80','car-10.js?v=79','prop-models.js?v=61','yard-models.js?v=92','effects.js?v=59','landmark-meshes.js?v=94'];
 const w=worker({prewarmAudio:true,prewarmAssets:[...kept,...gone]});
 await w.emit('install');
 assert.deepEqual(w.addedByBucket.get('lcr-assets-v59').sort(),['airport-models.js?v=96','car-10.js?v=81','car-3.js?v=81','car-4.js?v=81','car-8.js?v=81','combat-models.js?v=71.1','effects.js?v=93','landmark-meshes.js?v=96','landmark-models.js?v=96','materials.js?v=107','prop-models.js?v=92','signal-models.js?v=76','yard-models.js?v=93']);
 for(const f of gone)assert.ok(w.buckets.get('lcr-assets-v59').includes(f),'the old copy stays until the new version takes over');
 await w.emit('activate');
 for(const f of gone)assert.ok(!w.buckets.get('lcr-assets-v59').includes(f),f);
 for(const f of kept)assert.ok(w.buckets.get('lcr-assets-v59').includes(f),f);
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

test('offline downloads are bounded across buckets and start with the page and core sounds',async()=>{
 const w=worker();await w.emit('install');
 const order=w.batches.flat();
 assert.ok(w.peak()<=4&&w.peak()>0);
 assert.equal(order[0].url,scope);
 const index=prefix=>{const i=order.findIndex(p=>typeof p==='string'&&p.startsWith(prefix));assert.ok(i>0,prefix);return i;};
 assert.ok(index('game.js')<index('audio/sfx-ram'));
 assert.ok(index('audio/sfx-ram')<index('car-0.js'));
 assert.ok(index('car-10.js')<index('drivers/vo-'));
 assert.ok(index('car-10.js')<index('night/vo-'));
 assert.equal(w.skipped(),true);
});
test('failure in the last background batch does not replace a working offline copy',async()=>{
 const w=worker({failPath:'drivers/vo-win10.mp3?v=73'});
 await assert.rejects(w.emit('install'),/short download/);
 assert.ok(w.files().includes('game.js?v=110'));
 assert.ok(w.files().includes('car-10.js?v=81'));
 assert.equal(w.skipped(),false);assert.equal(w.claimed(),false);assert.deepEqual(w.deleted,[]);
});
